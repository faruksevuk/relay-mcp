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
import { StoreError, Store } from "./store.js";
import { ConfigStore } from "./config.js";
import { parseSchedule } from "./schedule.js";
import { getUserFromRequest } from "./auth.js";
import { PgStore } from "./store.pg.js";
import {
  makeOauthBackend,
  oauthServerMetadata,
  jwksDocument,
  verifyRelayJwt,
  validRedirectUri,
  s256,
  issueAccessToken,
  SCOPE,
} from "./oauth.js";
import { broadcastRelayEvent, subscribeRelayEvents } from "./events.js";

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

  // 2) Relay OAuth access JWT (ES256, aud=<origin>/mcp)
  const jwt = verifyRelayJwt(token);
  if (jwt) {
    (req as unknown as { relayActor?: { kind: "oauth"; ownerId?: string } }).relayActor = {
      kind: "oauth",
      ownerId: jwt.accountId,
    };
    (req as unknown as { authUser?: { id: string } }).authUser = { id: jwt.accountId };
    return true;
  }

  // 3) Supabase oturum JWT'si (tarayıcı)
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

    // Herkese acik rotalar: portal, health, meta, auth, hooks, oauth(register/token/client)
    const isPublic =
      req.path.startsWith("/portal") ||
      req.path === "/health" ||
      req.path === "/meta" ||
      req.path === "/events" ||
      req.path.startsWith("/auth") ||
      req.path.startsWith("/hooks") ||
      req.path.startsWith("/oauth");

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

  // ---- Server-Sent Events (SSE) Live Sync ----
  app.get("/api/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: "ping", summary: "connected", ts: new Date().toISOString() })}\n\n`);

    const unsubscribe = subscribeRelayEvents((event) => {
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch {}
    });

    const pingInterval = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(pingInterval);
      }
    }, 15000);

    req.on("close", () => {
      clearInterval(pingInterval);
      unsubscribe();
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
      const project = await store.createProject(input, { actorId: actorOf(req) });
      broadcastRelayEvent({ type: "change", entity: "project", action: "create", id: project.id, summary: project.name });
      res.status(201).json(project);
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
      const updated = await store.updateProject(idOf(req), input);
      broadcastRelayEvent({ type: "change", entity: "project", action: "update", id: idOf(req) });
      res.json(updated);
    })
  );

  app.delete(
    "/api/projects/:id",
    asyncRoute(async (req, res) => {
      await store.deleteProject(idOf(req));
      broadcastRelayEvent({ type: "change", entity: "project", action: "delete", id: idOf(req) });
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
      const task = await store.createTask(input, { actorId: actorOf(req) });
      broadcastRelayEvent({ type: "change", entity: "task", action: "create", id: task.id, projectId: task.projectId, summary: task.title });
      res.status(201).json(task);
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
      const updated = await store.updateTask(idOf(req), input);
      broadcastRelayEvent({ type: "change", entity: "task", action: "update", id: idOf(req) });
      res.json(updated);
    })
  );

  app.delete(
    "/api/tasks/:id",
    asyncRoute(async (req, res) => {
      await store.deleteTask(idOf(req));
      broadcastRelayEvent({ type: "change", entity: "task", action: "delete", id: idOf(req) });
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
      const att = await store.addAttachment(idOf(req), { name, mime, dataBase64 });
      broadcastRelayEvent({ type: "change", entity: "task", action: "update", id: idOf(req) });
      res.status(201).json(att);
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
      const result = await store.removeAttachment(idOf(req), idOf2(req, "aid"));
      broadcastRelayEvent({ type: "change", entity: "task", action: "update", id: idOf(req) });
      res.json(result);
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
      const result = await store.kbWrite(idOf(req), key, content);
      broadcastRelayEvent({ type: "change", entity: "kb", action: "update", projectId: idOf(req), summary: key });
      res.json(result);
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
      const plan = await store.createPlan(input, { actorId: actorOf(req) });
      broadcastRelayEvent({
        type: "change",
        entity: "plan",
        action: "create",
        id: plan.id,
        taskId: plan.taskId,
        projectId: plan.projectId,
        summary: plan.title,
      });
      res.status(201).json(plan);
    })
  );

  app.patch(
    "/api/plans/:id",
    asyncRoute(async (req, res) => {
      const input = parseBody(UpdatePlanInput, req.body);
      const updated = await store.updatePlan(idOf(req), input);
      broadcastRelayEvent({ type: "change", entity: "plan", action: "update", id: idOf(req) });
      res.json(updated);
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
      const updated = await store.transitionPlan(idOf(req), input.to, input.reason);
      broadcastRelayEvent({
        type: "change",
        entity: "plan",
        action: "update",
        id: idOf(req),
        taskId: updated.taskId,
        projectId: updated.projectId,
        summary: `Plan ${input.to}: ${updated.title}`,
      });
      res.json(updated);
    })
  );

  app.delete(
    "/api/plans/:id",
    asyncRoute(async (req, res) => {
      await store.deletePlan(idOf(req));
      broadcastRelayEvent({ type: "change", entity: "plan", action: "delete", id: idOf(req) });
      res.status(204).end();
    })
  );

  // ---- OAuth 2.1 Protected Resource Metadata — keşif protokolü uyumu ----
  app.get("/.well-known/oauth-protected-resource", (req, res) => {
    res.json({
      resource: `${req.protocol}://${req.get("host")}/mcp`,
      authorization_servers: [process.env.RELAY_PUBLIC_ORIGIN ?? `${req.protocol}://${req.get("host")}`],
      scopes_supported: ["relay:use"],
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

  // ---- OAuth 2.1 authorization server (Faz B) ----
  const oauth = makeOauthBackend(store instanceof PgStore ? store.sqlHandle : null);

  app.get("/.well-known/oauth-authorization-server", (_req, res) => {
    res.json(oauthServerMetadata());
  });
  app.get("/.well-known/jwks.json", (_req, res) => res.json(jwksDocument()));

  // DCR: herkese açık, redirect_uri kısıtlı (https veya localhost loopback)
  app.post(
    "/api/oauth/register",
    express.urlencoded({ extended: false }),
    asyncRoute(async (req, res) => {
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
      if (tooManyAttempts(`dcr:${ip}`, 20, 60 * 60_000)) throw new StoreError("Cok fazla istek", 429);
      const body = typeof req.body === "object" && req.body ? req.body : {};
      const name = String(body.client_name ?? "").trim().slice(0, 80);
      let uris: string[] = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
      if (!name || uris.length === 0 || uris.some((u) => !validRedirectUri(u))) {
        throw new StoreError("client_name ve gecerli redirect_uris zorunlu (https veya localhost)", 400);
      }
      uris = [...new Set(uris)].slice(0, 10);
      res.status(201).json({
        ...(await oauth.registerClient(name, uris)),
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: SCOPE,
      });
    })
  );

  // Consent ekranının client adını göstermesi için (public, yalnızca ad)
  app.get("/api/oauth/client", asyncRoute(async (req, res) => {
    const c = await oauth.getClient(String(req.query.client_id ?? ""));
    res.json({ client_name: c?.client_name ?? null });
  }));

  // Onay → tek kullanımlık code üret ve redirect hazırla. Onaylayıcı: tarayıcı oturumu
  // VEYA hesaba bağlı PAT (programatik onay / E2E).
  app.post(
    "/api/oauth/authorize/approve",
    asyncRoute(async (req, res) => {
      const authed = await verifyAuth(req, store);
      if (!authed) throw new StoreError("Giris gerekli", 401);
      const r = (req as unknown as {
        authUser?: { id: string };
        relayActor?: { kind: string; keyId?: string; ownerId?: string };
      });
      // Supabase kullanıcısı veya PAT sahibi; sahipsiz yerel PAT için sözde-hesap
      const accountId =
        r.authUser?.id ?? r.relayActor?.ownerId ?? (r.relayActor?.kind === "pat" ? `pat:${r.relayActor.keyId}` : undefined);
      if (!accountId) throw new StoreError("Hesap kimligi cozulemedi", 401);
      const { client_id, redirect_uri, code_challenge, state } = req.body ?? {};
      const client = await oauth.getClient(String(client_id ?? ""));
      if (!client) throw new StoreError("Bilinmeyen client", 400);
      const uri = String(redirect_uri ?? "");
      if (!client.redirect_uris.includes(uri)) throw new StoreError("redirect_uri eslesmiyor", 400);
      const challenge = String(code_challenge ?? "");
      if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) throw new StoreError("Gecersiz code_challenge (S256)", 400);
      const code = await oauth.createCode({
        client_id: client.client_id,
        account_id: accountId,
        redirect_uri: uri,
        code_challenge: challenge,
      });
      const joiner = uri.includes("?") ? "&" : "?";
      const target = `${uri}${joiner}code=${encodeURIComponent(code)}${state ? `&state=${encodeURIComponent(String(state))}` : ""}`;
      res.json({ redirect: target });
    })
  );

  // Token endpoint — urlencoded form bekler
  app.post(
    "/api/oauth/token",
    express.urlencoded({ extended: false }),
    asyncRoute(async (req, res) => {
      const b = (typeof req.body === "object" && req.body) ?? {};
      const grantType = String(b.grant_type ?? "");
      try {
        if (grantType === "authorization_code") {
          const taken = await oauth.takeCode(String(b.code ?? ""), String(b.client_id ?? ""));
          if (!taken) return res.status(400).json({ error: "invalid_grant" });
          if (taken.expired)
            return res.status(400).json({ error: "invalid_grant", error_description: "code expired" });
          if (String(b.redirect_uri ?? "") !== taken.redirect_uri)
            return res.status(400).json({ error: "invalid_grant", error_description: "redirect mismatch" });
          if (!b.code_verifier || s256(String(b.code_verifier)) !== taken.code_challenge)
            return res.status(400).json({ error: "invalid_grant", error_description: "pkce mismatch" });
          const { access, expiresIn } = issueAccessToken(taken.account_id);
          const rt = await oauth.issueRefresh(taken.account_id, taken.client_id);
          return res.json({
            access_token: access,
            token_type: "Bearer",
            expires_in: expiresIn,
            refresh_token: rt.refresh,
            scope: SCOPE,
          });
        }
        if (grantType === "refresh_token") {
          const rot = await oauth.rotateRefresh(String(b.refresh_token ?? ""), String(b.client_id ?? ""));
          const { access, expiresIn } = issueAccessToken(rot.accountId);
          return res.json({
            access_token: access,
            token_type: "Bearer",
            expires_in: expiresIn,
            refresh_token: rot.refresh,
            scope: SCOPE,
          });
        }
        return res.status(400).json({ error: "unsupported_grant_type" });
      } catch (e) {
        return res
          .status(400)
          .json({ error: e instanceof Error && e.message === "invalid_grant" ? "invalid_grant" : "server_error" });
      }
    })
  );

  // Bağlı uygulamalar (oturum veya PAT şartlı)
  app.get("/api/auth/connections", asyncRoute(async (req, res) => {
    const authed = await verifyAuth(req, store);
    const user = authed ? actorOf(req) : null;
    if (!user) throw new StoreError("Oturum yok", 401);
    res.json(await oauth.listConnections(user));
  }));

  app.delete("/api/auth/connections/:clientId", asyncRoute(async (req, res) => {
    const authed = await verifyAuth(req, store);
    const user = authed ? actorOf(req) : null;
    if (!user) throw new StoreError("Oturum yok", 401);
    res.json({ revoked: await oauth.revokeClientTokens(user, idOf2(req, "clientId")) });
  }));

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

      // Bearer varsa kimliği her zaman çözmeye çalış (lokal modda da bağlamsız kalmasın)
      let authed = false;
      if (req.headers.authorization) authed = await verifyAuth(req, store);

      if (info.authRequired && !isDiscovery) {
        const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "?";
        if (tooManyAttempts(`mcp:${ip}`, 240, 60_000)) {
          res.status(429).json({ error: "Cok fazla istek" });
          return;
        }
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
                "Authentication required. If you already configured the server but have no key, call the auth_login tool: it gives you a browser approval URL, then auth_poll returns the apiKey to put in the Authorization header as 'Bearer <apiKey>'. Alternative: create an rk_ key on the Settings page.",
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
