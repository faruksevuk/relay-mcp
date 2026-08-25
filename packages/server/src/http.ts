import fs from "node:fs";
import path from "node:path";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  CreateProjectInput,
  CreateTaskInput,
  PlanInputSchema,
  PlanStatus,
  TaskStatus,
  TransitionInput,
  UpdatePlanInput,
  type IStore,
} from "@relay/shared";
import { buildMcpServer } from "./mcp.js";
import { StoreError } from "./store.js";
import { ConfigStore } from "./config.js";
import { parseSchedule } from "./schedule.js";
import { getUserFromRequest } from "./auth.js";

export interface ServerInfo {
  dataDir: string;
  serverRoot: string;
  port: number;
  authRequired: boolean;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseServiceKey?: string;
}

// IP rate-limiter with automatic cleanup to prevent memory leaks
const attempts = new Map<string, { count: number; reset: number }>();
const rateMap = new Map<string, { count: number; reset: number }>();

/** ACAO yildiza kapatildi: yalnizca RELAY_CORS_ORIGINS listesindeki origin'ler aciklanir. */
function allowedOrigin(req: Request): string | null {
  const list = (process.env.RELAY_CORS_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) return null;
  const origin = req.headers.origin;
  return typeof origin === "string" && list.includes(origin) ? origin : null;
}

function cleanupExpiredMaps() {
  const now = Date.now();
  for (const [k, v] of attempts.entries()) {
    if (now > v.reset) attempts.delete(k);
  }
  for (const [k, v] of rateMap.entries()) {
    if (now > v.reset) rateMap.delete(k);
  }
}
setInterval(cleanupExpiredMaps, 60_000).unref();

function tooManyAttempts(ip: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const e = attempts.get(ip);
  if (!e || now > e.reset) {
    attempts.set(ip, { count: 1, reset: now + windowMs });
    return false;
  }
  e.count++;
  return e.count > max;
}

function securityHeaders(req: Request, res: Response) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  // CORS: yalnizca allowlist doluysa ve origin eslesirse
  const corsOrigin = allowedOrigin(req);
  if (corsOrigin) {
    res.setHeader("Access-Control-Allow-Origin", corsOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-hook-secret");
  }
}

/**
 * DNS rebinding korumasi: localhost'a gelen ve Origin basligi tasiyan isteklerin
 * ayni host'u hedefledigini dogrular. Uretimde (relay-mcp.com) tarayici ayni-origin
 * oldugundan etkisizdir; yalnizca sapmalari engeller.
 */
function isCrossOriginLocal(req: Request): boolean {
  const host = String(req.headers.host ?? "");
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  if (!isLocal) return false;
  const origin = req.headers.origin;
  if (typeof origin !== "string" || origin === "null") return false;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

function parseBody(schema: z.ZodTypeAny, body: unknown) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new StoreError(`Gecersiz istek: ${parsed.error.message}`, 400);
  return parsed.data;
}

const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };

function idOf(req: Request): string {
  const v = req.params.id;
  return Array.isArray(v) ? String(v[0]) : String(v);
}

function idOf2(req: Request, name: string): string {
  const v = (req.params as Record<string, string | string[]>)[name];
  return Array.isArray(v) ? String(v[0]) : String(v);
}

async function verifyAuth(req: Request, store: IStore): Promise<boolean> {
  const bearer = String(req.headers["authorization"] ?? "");
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
  if (!token) return false;

  if (token.startsWith("rk_")) {
    const pat = await store.findByApiKey(token);
    if (!pat) return false;
    (req as unknown as { relayActor?: { kind: "pat"; keyId: string; label: string; ownerId?: string } }).relayActor = {
      kind: "pat",
      keyId: pat.id,
      label: pat.label,
      ownerId: pat.ownerId,
    };
    return true;
  }

  const user = await getUserFromRequest(req);
  if (user) {
    (req as unknown as { authUser?: typeof user }).authUser = user;
    return true;
  }
  return false;
}

/** Istek sahibinin hesap kimligi: Supabase JWT kullanici'si ya da PAT sahibi. */
function actorOf(req: Request): string | undefined {
  const r = req as unknown as { authUser?: { id: string }; relayActor?: { ownerId?: string } };
  return r.authUser?.id ?? r.relayActor?.ownerId;
}

export function createApp(
  store: IStore,
  info: ServerInfo,
  config?: ConfigStore
): express.Express {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "15mb" }));

  // CORS preflight & guvenlik basliklari (+ localhost DNS-rebinding korumasi)
  app.use((req, res, next) => {
    securityHeaders(req, res);
    if (isCrossOriginLocal(req)) {
      res.status(403).json({ error: "Capraz origin istegi reddedildi" });
      return;
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  // AUTH_REQUIRED=true ise: /api rotalari korunur
  app.use("/api", async (req, res, next) => {
    if (!info.authRequired) return next();

    // Herkese acik rotalar: portal, health, meta, auth
    const isPublic =
      req.path.startsWith("/portal") ||
      req.path === "/health" ||
      req.path === "/meta" ||
      req.path.startsWith("/auth") ||
      req.path.startsWith("/hooks");

    if (isPublic) return next();

    const authed = await verifyAuth(req, store);
    if (!authed) {
      res.status(401).json({ error: "Giris gerekli (Bearer token veya API Key)" });
      return;
    }
    next();
  });

  // orkestrasyon komut dosyalari (UI Ayarlar sayfasi buradan okur)
  app.use("/commands", express.static(path.resolve(info.serverRoot, "commands")));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      store: store.constructor.name === "PgStore" ? "postgres" : "json",
      version: "0.4.0",
    });
  });

  app.get("/api/meta", (_req, res) => {
    res.json({
      name: "relay",
      version: "0.4.0",
      dataDir: info.dataDir,
      serverRoot: info.serverRoot,
      port: info.port,
      httpMcpUrl: `http://localhost:${info.port}/mcp`,
      authRequired: info.authRequired,
      supabaseUrl: info.supabaseUrl ?? null,
      supabaseAnonKey: info.supabaseAnonKey ?? null,
    });
  });

  // ---- projects ----
  app.get("/api/projects", asyncRoute(async (req, res) =>
    res.json(await store.listProjects({ actorId: actorOf(req) }))
  ));

  app.post(
    "/api/projects",
    asyncRoute(async (req, res) => {
      const input = parseBody(z.object(CreateProjectInput.shape), req.body);
      res.status(201).json(await store.createProject(input, { actorId: actorOf(req) }));
    })
  );

  app.patch(
    "/api/projects/:id",
    asyncRoute(async (req, res) => {
      const input = parseBody(
        z.object({
          name: z.string().min(1).optional(),
          description: z.string().optional(),
          repoPath: z.string().optional(),
          portalWelcome: z.string().optional(),
        }),
        req.body
      );
      res.json(await store.updateProject(idOf(req), input));
    })
  );

  app.delete(
    "/api/projects/:id",
    asyncRoute(async (req, res) => {
      await store.deleteProject(idOf(req));
      res.status(204).end();
    })
  );

  // ---- tasks ----
  app.get(
    "/api/tasks",
    asyncRoute(async (req, res) => {
      const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
      const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
      const status = statusRaw ? TaskStatus.parse(statusRaw) : undefined;
      res.json(await store.listTasks({ projectId, status }, { actorId: actorOf(req) }));
    })
  );

  app.post(
    "/api/tasks",
    asyncRoute(async (req, res) => {
      const input = parseBody(z.object(CreateTaskInput.shape), req.body);
      res.status(201).json(await store.createTask(input, { actorId: actorOf(req) }));
    })
  );

  app.patch(
    "/api/tasks/:id",
    asyncRoute(async (req, res) => {
      const input = parseBody(
        z.object({
          title: z.string().min(1).optional(),
          body: z.string().optional(),
          status: TaskStatus.optional(),
        }),
        req.body
      );
      res.json(await store.updateTask(idOf(req), input));
    })
  );

  app.delete(
    "/api/tasks/:id",
    asyncRoute(async (req, res) => {
      await store.deleteTask(idOf(req));
      res.status(204).end();
    })
  );

  // ---- ekler ----
  app.post(
    "/api/tasks/:id/attachments",
    express.raw({ type: "*/*", limit: "6mb" }),
    asyncRoute(async (req, res) => {
      const name = Array.isArray(req.query.name) ? String(req.query.name[0]) : String(req.query.name ?? "dosya");
      const mime = req.headers["content-type"] ?? "application/octet-stream";
      const dataBase64 = Buffer.isBuffer(req.body) ? req.body.toString("base64") : "";
      res.status(201).json(await store.addAttachment(idOf(req), { name, mime, dataBase64 }));
    })
  );

  app.get(
    "/api/tasks/:id/attachments/:aid",
    asyncRoute(async (req, res) => {
      const att = await store.getAttachmentFile(idOf(req), idOf2(req, "aid"));
      res.setHeader("Cache-Control", "private, max-age=60");
      if (att.bytes) res.type(att.mime).send(att.bytes);
      else if (att.file) res.type(att.mime).sendFile(att.file);
      else throw new StoreError("Ek icerigi yok", 404);
    })
  );

  app.delete(
    "/api/tasks/:id/attachments/:aid",
    asyncRoute(async (req, res) => {
      res.json(await store.removeAttachment(idOf(req), idOf2(req, "aid")));
    })
  );

  // ---- proje bilgi tabani (KB) ----
  app.get(
    "/api/projects/:id/kb",
    asyncRoute(async (req, res) => {
      res.json(await store.kbList(idOf(req)));
    })
  );

  app.put(
    "/api/projects/:id/kb/:key",
    asyncRoute(async (req, res) => {
      const key = idOf2(req, "key");
      const content = typeof req.body?.content === "string" ? req.body.content : "";
      res.json(await store.kbWrite(idOf(req), key, content));
    })
  );

  // ---- AI kesif manifestolari ----
  app.get("/.well-known/mcp-server.json", (_req, res) => {
    res.sendFile(path.resolve(info.serverRoot, "server.json"));
  });

  // ---- herkese acik feedback portali ----
  app.get(
    "/api/portal/:slug/meta",
    asyncRoute(async (req, res) => {
      const project = await store.findProjectBySlug(idOf2(req, "slug"));
      if (!project) throw new StoreError("Portal bulunamadi", 404);
      res.json({ name: project.name, description: project.description, portalWelcome: project.portalWelcome ?? null });
    })
  );

  // ---- genel webhook (Zapier/Make/WhatsApp kopruleri icin) ----
  app.post(
    "/api/hooks/:slug",
    asyncRoute(async (req, res) => {
      const slug = idOf2(req, "slug");
      const secret = process.env.HOOK_SECRET;
      if (!secret || req.headers["x-hook-secret"] !== secret) {
        throw new StoreError("Gecersiz veya yapilandirilmamis hook anahtari", 401);
      }
      const input = parseBody(
        z.object({
          title: z.string().min(3).max(200),
          detail: z.string().max(4000).optional(),
          email: z.string().email().optional(),
        }),
        req.body
      );
      const task = await store.createPortalTask(slug, {
        title: input.title,
        detail: [input.detail ?? "", input.email ? `iletisim: ${input.email}` : ""]
          .filter(Boolean)
          .join("\n"),
      });
      res.status(201).json({ ok: true, taskId: task.id });
    })
  );

  app.post(
    "/api/portal/:slug",
    asyncRoute(async (req, res) => {
      const slug = idOf2(req, "slug");
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
      const now = Date.now();
      const entry = rateMap.get(ip);
      if (entry && now < entry.reset && entry.count >= 5) {
        throw new StoreError("Cok fazla istek, birazdan tekrar dene", 429);
      }
      const input = parseBody(
        z.object({
          title: z.string().min(3).max(200),
          detail: z.string().max(4000).optional(),
        }),
        req.body
      );
      const task = await store.createPortalTask(slug, {
        title: input.title,
        detail: input.detail ?? "",
      });
      rateMap.set(ip, {
        count: (entry?.count ?? 0) + 1,
        reset: entry && now < entry.reset ? entry.reset : now + 10 * 60_000,
      });
      res.status(201).json({ ok: true, taskId: task.id });
    })
  );

  app.post(
    "/api/portal/:slug/tasks/:taskId/attachments",
    express.raw({ type: "*/*", limit: "6mb" }),
    asyncRoute(async (req, res) => {
      const name = Array.isArray(req.query.name) ? String(req.query.name[0]) : String(req.query.name ?? "ekran_goruntusu.png");
      const mime = req.headers["content-type"] ?? "image/png";
      const dataBase64 = Buffer.isBuffer(req.body) ? req.body.toString("base64") : "";
      res.status(201).json(await store.addAttachment(idOf2(req, "taskId"), { name, mime, dataBase64 }));
    })
  );

  // ---- portal yonetimi (insan) ----
  app.put(
    "/api/projects/:id/portal",
    asyncRoute(async (req, res) => {
      const enabled = req.body?.enabled === true;
      res.json(await store.setPortal(idOf(req), enabled));
    })
  );

  // ---- audit ----
  app.get(
    "/api/audit",
    asyncRoute(async (req, res) => {
      const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
      res.json(await store.listAudit(limit));
    })
  );

  // ---- auth (Supabase Auth) ----
  app.get("/api/auth/config", (_req, res) => {
    res.json({
      authRequired: info.authRequired,
      supabaseUrl: info.supabaseUrl ?? null,
      supabaseAnonKey: info.supabaseAnonKey ?? null,
    });
  });

  app.post(
    "/api/auth/register",
    asyncRoute(async (req, res) => {
      if (!info.supabaseUrl || !info.supabaseAnonKey) {
        throw new StoreError("Auth yapilandirilmadi", 503);
      }
      const url = info.supabaseUrl;
      const anon = info.supabaseAnonKey;

      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
      if (tooManyAttempts(`reg:${ip}`, 5, 60 * 60_000)) {
        throw new StoreError("Cok fazla deneme", 429);
      }
      const input = parseBody(
        z.object({ email: z.string().email(), password: z.string().min(8).max(72) }),
        req.body
      );
      const { createClient } = await import("@supabase/supabase-js");

      if (info.supabaseServiceKey) {
        const admin = createClient(url, info.supabaseServiceKey);
        const { error } = await admin.auth.admin.createUser({
          email: input.email.toLowerCase(),
          password: input.password,
          email_confirm: true,
        });
        if (error) {
          const dup = /already|duplicate|exists/i.test(error.message);
          throw new StoreError(dup ? "Bu e-posta zaten kayitli" : `Kayit basarisiz: ${error.message}`, dup ? 409 : 400);
        }
      } else {
        const client = createClient(url, anon);
        const { error } = await client.auth.signUp({
          email: input.email.toLowerCase(),
          password: input.password,
        });
        if (error) {
          const dup = /already|duplicate|exists/i.test(error.message);
          throw new StoreError(dup ? "Bu e-posta zaten kayitli" : `Kayit basarisiz: ${error.message}`, dup ? 409 : 400);
        }
      }
      res.status(201).json({ ok: true });
    })
  );

  app.post(
    "/api/auth/login",
    asyncRoute(async (req, res) => {
      if (!info.supabaseUrl || !info.supabaseAnonKey) {
        throw new StoreError("Auth yapilandirilmadi", 503);
      }
      const url = info.supabaseUrl;
      const anon = info.supabaseAnonKey;

      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
      if (tooManyAttempts(`login:${ip}`, 10, 10 * 60_000)) {
        throw new StoreError("Cok fazla deneme, sonra tekrar dene", 429);
      }
      const input = parseBody(
        z.object({ email: z.string().email(), password: z.string() }),
        req.body
      );
      const { createClient } = await import("@supabase/supabase-js");
      const client = createClient(url, anon);
      const { data, error } = await client.auth.signInWithPassword({
        email: input.email,
        password: input.password,
      });
      if (error || !data.session) {
        const isEmailConfirm = /confirm/i.test(error?.message ?? "");
        throw new StoreError(
          isEmailConfirm
            ? "E-posta adresinizi onaylamanız gerekiyor (gelen kutunuzu kontrol edin)."
            : "E-posta veya şifre hatalı",
          401
        );
      }
      securityHeaders(req, res);
      res.json({
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        },
        user: { id: data.user.id, email: data.user.email },
      });
    })
  );

  // Oturum tokenini sessiz yenileme — UI bu uca baglanir (I-001)
  app.post(
    "/api/auth/refresh",
    asyncRoute(async (req, res) => {
      if (!info.supabaseUrl || !info.supabaseAnonKey) {
        throw new StoreError("Auth yapilandirilmadi", 503);
      }
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
      if (tooManyAttempts(`refresh:${ip}`, 60, 10 * 60_000)) {
        throw new StoreError("Cok fazla deneme, sonra tekrar dene", 429);
      }
      const input = parseBody(z.object({ refresh_token: z.string().min(1) }), req.body);
      const { createClient } = await import("@supabase/supabase-js");
      const client = createClient(info.supabaseUrl, info.supabaseAnonKey);
      const { data, error } = await client.auth.refreshSession({ refresh_token: input.refresh_token });
      if (error || !data.session || !data.user) {
        throw new StoreError("Oturum yenilenemedi (tekrar giris yapin)", 401);
      }
      securityHeaders(req, res);
      res.json({
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        },
        user: { id: data.user.id, email: data.user.email },
      });
    })
  );

  // Hesap kalici silme (I-017): PAT'lar + Supabase kullanıcısı
  app.delete(
    "/api/auth/me",
    asyncRoute(async (req, res) => {
      const user = await getUserFromRequest(req);
      if (!user) throw new StoreError("Oturum yok", 401);
      // 1) Kullaniciya ait PAT'lar iptal edilir (ajansiz birakma)
      await store.deleteApiKeysByOwner(user.id);
      // 2) Supabase auth kullanicisi silinir; sahiplikleri RLS seviyesinde owner_id SET NULL ile serbest kalir
      const serviceKey = info.supabaseServiceKey;
      if (!serviceKey) {
        throw new StoreError("Hesap silme icin sunucu yapilandirmasi eksik (service key)", 503);
      }
      const { createClient } = await import("@supabase/supabase-js");
      const admin = createClient(info.supabaseUrl!, serviceKey);
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw new StoreError(`Hesap silinemedi: ${error.message}`, 500);
      res.json({ deleted: true });
    })
  );

  // ---- kisisel erisim anahtarlari ----
  app.get(
    "/api/keys",
    asyncRoute(async (_req, res) => {
      res.json(await store.listApiKeys());
    })
  );

  app.post(
    "/api/keys",
    asyncRoute(async (req, res) => {
      const input = parseBody(z.object({ label: z.string().max(60).optional() }), req.body ?? {});
      res.status(201).json(await store.createApiKey(input.label ?? "", actorOf(req)));
    })
  );

  app.delete(
    "/api/keys/:id",
    asyncRoute(async (req, res) => {
      res.json({ deleted: await store.deleteApiKey(idOf2(req, "id")) });
    })
  );

  app.get(
    "/api/auth/me",
    asyncRoute(async (req, res) => {
      const user = await getUserFromRequest(req);
      if (!user) throw new StoreError("Oturum yok", 401);
      res.json({ user });
    })
  );

  // ---- zamanlama + roller + kilitler ----
  app.get("/api/config", (_req, res) => {
    if (!config) return res.status(503).json({ error: "config yok" });
    res.json({ roles: config.get().roles, schedules: config.listSchedules(), triggers: config.get().triggers });
  });

  app.put(
    "/api/config/roles",
    asyncRoute(async (req, res) => {
      if (!config) throw new StoreError("config yok", 503);
      const input = parseBody(
        z.object({
          planner: z
            .object({ agentId: z.string(), extraArgs: z.array(z.string()).optional() })
            .optional(),
          apply: z
            .object({ agentId: z.string(), extraArgs: z.array(z.string()).optional() })
            .optional(),
        }),
        req.body
      );
      res.json(config.setRoles(input));
    })
  );

  app.put(
    "/api/config/triggers",
    asyncRoute(async (req, res) => {
      if (!config) throw new StoreError("config yok", 503);
      const input = parseBody(z.object({ feedbackAdded: z.boolean().optional() }), req.body);
      res.json(config.setTriggers(input));
    })
  );

  app.get("/api/schedules", (_req, res) => {
    if (!config) return res.status(503).json({ error: "config yok" });
    res.json(config.listSchedules());
  });

  app.post(
    "/api/schedules",
    asyncRoute(async (req, res) => {
      if (!config) throw new StoreError("config yok", 503);
      const raw = typeof req.body?.raw === "string" ? req.body.raw : "";
      const parsed = parseSchedule(raw);
      res.status(201).json(config.addSchedule(raw, parsed.days, parsed.times));
    })
  );

  app.delete(
    "/api/schedules/:id",
    asyncRoute(async (req, res) => {
      if (!config) throw new StoreError("config yok", 503);
      if (!config.removeSchedule(idOf2(req, "id"))) {
        throw new StoreError(`Zamanlama bulunamadi`, 404);
      }
      res.status(204).end();
    })
  );

  app.post(
    "/api/projects/:id/lock",
    asyncRoute(async (req, res) => {
      const minutes = typeof req.body?.minutes === "number" ? req.body.minutes : 90;
      res.json(await store.acquireLock(idOf(req), minutes));
    })
  );

  app.delete(
    "/api/projects/:id/lock",
    asyncRoute(async (req, res) => {
      const released = await store.releaseLock(idOf(req), String(req.body?.token ?? ""));
      res.json({ released });
    })
  );

  // ---- plans ----
  app.get(
    "/api/plans",
    asyncRoute(async (req, res) => {
      const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
      const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
      const status = statusRaw ? PlanStatus.parse(statusRaw) : undefined;
      res.json(await store.listPlans({ projectId, status }, { actorId: actorOf(req) }));
    })
  );

  app.post(
    "/api/plans",
    asyncRoute(async (req, res) => {
      const input = parseBody(PlanInputSchema, req.body);
      res.status(201).json(await store.createPlan(input, { actorId: actorOf(req) }));
    })
  );

  app.patch(
    "/api/plans/:id",
    asyncRoute(async (req, res) => {
      const input = parseBody(UpdatePlanInput, req.body);
      res.json(await store.updatePlan(idOf(req), input));
    })
  );

  app.post(
    "/api/plans/:id/transition",
    asyncRoute(async (req, res) => {
      const input = parseBody(TransitionInput, req.body);
      if (input.to === "in_progress") {
        // in_progress yalnizca MCP claim_task ile gecerli; insan onay kapisi disina cikamaz.
        throw new StoreError(
          "'in_progress' gecisini yalnizca bagli ajanin claim_task araci yapabilir"
        );
      }
      res.json(await store.transitionPlan(idOf(req), input.to, input.reason));
    })
  );

  app.delete(
    "/api/plans/:id",
    asyncRoute(async (req, res) => {
      await store.deletePlan(idOf(req));
      res.status(204).end();
    })
  );

  // ---- MCP Protected Resource Metadata (RFC 9728) — keşif protokolü uyumu ----
  app.get("/.well-known/oauth-protected-resource", (req, res) => {
    res.json({
      resource: `${req.protocol}://${req.get("host")}/mcp`,
      authorization_servers: [],
      scopes_supported: ["relay:read", "relay:write"],
      bearer_methods_supported: ["header"],
      resource_documentation: "https://relay-mcp.com/#/guide",
    });
  });

  // ---- cihaz-akisi login: handshake meta (herkese acik) + onay (yalnizca Supabase oturumu) ----
  app.get(
    "/api/auth/handshake/:code",
    asyncRoute(async (req, res) => {
      const status = await store.handshakeStatus(idOf2(req, "code"));
      res.json({ status });
    })
  );

  app.post(
    "/api/auth/handshake/:code/approve",
    asyncRoute(async (req, res) => {
      // Onay yalnizca etkileşimli tarayıcı oturumuyla (Supabase JWT) — PAT ile değil.
      const user = await getUserFromRequest(req);
      if (!user) throw new StoreError("Onay icin giris yapilmis oturum gerekli", 401);
      const ok = await store.completeHandshake(idOf2(req, "code"), user.id);
      if (!ok) throw new StoreError("Handshake bulunamadi veya suresi doldu", 404);
      res.json({ approved: true });
    })
  );

  // ---- stateless MCP over HTTP ----
  app.post(
    "/mcp",
    asyncRoute(async (req, res) => {
      // initialize/ping/tools/list IDE el sikismasidir; auth_login/auth_poll ise
      // kimliksiz cihaz-akisi girisidir — ikisi de her zaman acik.
      const toolName: string | undefined = req.body?.params?.name;
      const isDiscovery =
        req.body?.method === "initialize" ||
        req.body?.method === "tools/list" ||
        req.body?.method === "ping" ||
        (req.body?.method === "tools/call" && (toolName === "auth_login" || toolName === "auth_poll"));

      if (info.authRequired && !isDiscovery) {
        const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
        if (tooManyAttempts(`mcp:${ip}`, 240, 60_000)) {
          res.status(429).json({ error: "Cok fazla istek" });
          return;
        }
        const authed = await verifyAuth(req, store);
        if (!authed) {
          // RFC 6750/9728 challenge basliklari uyumlu istemciler icin;
          // mesaj metni desteklemeyen IDE/ajanlara kurulum rehberi tasir.
          res.setHeader(
            "WWW-Authenticate",
            `Bearer realm="mcp", resource_metadata="${req.protocol}://${req.get("host")}/.well-known/oauth-protected-resource"`
          );
          res.status(401).json({
            jsonrpc: "2.0",
            id: req.body?.id ?? null,
            error: {
              code: -32001,
              message:
                "Kimlik dogrulamasi gerekli. Yapiyi tamamladin ama anahtar yoksa auth_login aracini cagir: sana tarayicidan onaylayacagin bir baglanti verir, ardindan auth_poll ile apiKey alip Authorization basligina 'Bearer <apiKey>' olarak yazarsin. Alternatif: Ayarlar sayfasindan rk_ anahtari uret.",
            },
          });
          return;
        }
      }
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      const server: McpServer = buildMcpServer(store, {
        actorId: actorOf(req),
        publicOrigin: `${req.protocol}://${req.get("host")}`,
      });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    })
  );
  app.get("/mcp", (_req, res) => {
    res.status(405).json({ error: "Stateless MCP endpoint: yalnizca POST" });
  });
  app.delete("/mcp", (_req, res) => {
    res.status(405).json({ error: "Stateless MCP endpoint: yalnizca POST" });
  });

  // ---- statik UI ----
  const uiDist = path.resolve(import.meta.dirname, "../../ui/dist");
  if (fs.existsSync(uiDist)) {
    app.use(express.static(uiDist));
    app.use((req, res, next) => {
      if (
        req.method === "GET" &&
        !req.path.startsWith("/api") &&
        !req.path.startsWith("/mcp")
      ) {
        res.sendFile(path.join(uiDist, "index.html"));
        return;
      }
      next();
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof StoreError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Sunucu hatasi" });
  });

  return app;
}
