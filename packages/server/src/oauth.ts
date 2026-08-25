// OAuth 2.1 yetkilendirme sunucusu çekirdeği (Faz B).
// Access tokenlar ES256 JWT (stateless, aud = <origin>/mcp); refresh zincirleri DB'de.
// JSON modda (yerel) bellek-içi backend ile çalışır; OAuth yalnızca bulutta anlamlıdır.
import crypto from "node:crypto";
import type { Sql } from "postgres";

const ISSUER = process.env.RELAY_PUBLIC_ORIGIN ?? "https://relay-mcp.com";
export const MCP_AUDIENCE = `${ISSUER}/mcp`;
export const SCOPE = "relay:use";
const ACCESS_TTL_S = 60 * 60;
const REFRESH_TTL_S = 30 * 24 * 3600;

type EcJwk = { kty: "EC"; crv: "P-256"; x: string; y: string };

let cachedKeys: { priv: crypto.KeyObject; pub: crypto.KeyObject; jwk: EcJwk; kid: string } | null = null;

function loadKeys() {
  if (cachedKeys) return cachedKeys;
  const envPem = process.env.RELAY_JWT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const priv = envPem
    ? crypto.createPrivateKey(envPem)
    : crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey;
  if (priv.asymmetricKeyType !== "ec") throw new Error("RELAY_JWT_PRIVATE_KEY EC (P-256) olmali");
  const pub = crypto.createPublicKey(priv);
  const jwk = pub.export({ format: "jwk" }) as unknown as EcJwk;
  const kid = crypto.createHash("sha256").update(`${jwk.x}${jwk.y}`).digest("hex").slice(0, 16);
  cachedKeys = { priv, pub, jwk, kid };
  if (!envPem) console.warn("[oauth] RELAY_JWT_PRIVATE_KEY yok — gecici anahtar uretildi (yalnizca dev icin)");
  return cachedKeys;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function signJwt(payload: Record<string, unknown>): string {
  const { priv, kid } = loadKeys();
  const head = b64u(JSON.stringify({ alg: "ES256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.sign(null, Buffer.from(`${head}.${body}`), { key: priv, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${sig.toString("base64url")}`;
}

/** imza + exp + audience kontrolü; geçerliyse sub (account id) döner */
export function verifyRelayJwt(token: string): { accountId: string } | null {
  try {
    const [h, p, s] = token.split(".");
    if (!h || !p || !s) return null;
    const { pub, kid } = loadKeys();
    const parsedHead = JSON.parse(Buffer.from(h, "base64url").toString()) as { kid?: string; alg?: string };
    if (parsedHead.alg !== "ES256" || (parsedHead.kid && parsedHead.kid !== kid)) return null;
    const ok = crypto.verify(
      null,
      Buffer.from(`${h}.${p}`),
      { key: pub, dsaEncoding: "ieee-p1363" },
      Buffer.from(s, "base64url")
    );
    if (!ok) return null;
    const payload = JSON.parse(Buffer.from(p, "base64url").toString()) as {
      iss?: string; aud?: string | string[]; exp?: number; sub?: string;
    };
    if (payload.iss !== ISSUER) return null;
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!payload.sub || payload.exp === undefined || !auds.includes(MCP_AUDIENCE)) return null;
    if (Date.now() / 1000 >= payload.exp) return null;
    return { accountId: payload.sub };
  } catch {
    return null;
  }
}

export function jwksDocument() {
  const { jwk, kid } = loadKeys();
  return { keys: [{ ...jwk, kid, alg: "ES256", use: "sig" }] };
}

export function oauthServerMetadata() {
  return {
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/oauth/authorize`,
    token_endpoint: `${ISSUER}/api/oauth/token`,
    registration_endpoint: `${ISSUER}/api/oauth/register`,
    response_types: ["code"],
    grant_types: ["authorization_code", "refresh_token"],
    code_challenge_methods: ["S256"],
    token_endpoint_auth_methods: ["none"],
    scopes_supported: [SCOPE],
  };
}

const sha256hex = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const randToken = () => crypto.randomBytes(32).toString("base64url");
const s256 = (verifier: string) => crypto.createHash("sha256").update(verifier).digest("base64url");

interface ClientRow { client_id: string; client_name: string; redirect_uris: string[] }
interface CodeRow { client_id: string; account_id: string; redirect_uri: string; code_challenge: string }

/** URI kuralı: https veya localhost loopback; exact match zorunlu. */
function validRedirectUri(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)) return true;
    return false;
  } catch {
    return false;
  }
}

export interface OauthBackend {
  registerClient(name: string, redirectUris: string[]): Promise<ClientRow>;
  getClient(clientId: string): Promise<ClientRow | null>;
  createCode(input: CodeRow): Promise<string>;
  takeCode(code: string, clientId: string): Promise<(CodeRow & { expired: boolean }) | null>;
  issueRefresh(accountId: string, clientId: string): Promise<{ refresh: string; family: string }>;
  rotateRefresh(refresh: string, clientId: string): Promise<{ accountId: string; refresh: string; family: string }>;
  revokeFamily(familyId: string): Promise<void>;
  listConnections(accountId: string): Promise<Array<{ client_id: string; client_name: string; created_at: string }>>;
  revokeClientTokens(accountId: string, clientId: string): Promise<number>;
}

class PgOauth implements OauthBackend {
  constructor(private sql: Sql) {}

  async registerClient(name: string, redirectUris: string[]) {
    const client_id = `rc_${randToken().slice(0, 22)}`;
    const rows = await this.sql`insert into oauth_clients (client_id, client_name, redirect_uris)
      values (${client_id}, ${name}, ${this.sql.json(redirectUris)}) returning client_id, client_name, redirect_uris, created_at`;
    const r = rows[0];
    return { client_id: String(r.client_id), client_name: String(r.client_name), redirect_uris: r.redirect_uris as string[] };
  }

  async getClient(clientId: string) {
    const rows = await this.sql`select client_id, client_name, redirect_uris from oauth_clients where client_id = ${clientId}`;
    if (!rows[0]) return null;
    const r = rows[0];
    return { client_id: String(r.client_id), client_name: String(r.client_name), redirect_uris: r.redirect_uris as string[] };
  }

  async createCode(input: CodeRow) {
    const code = randToken();
    await this.sql`insert into oauth_codes (code, client_id, account_id, redirect_uri, code_challenge, expires_at)
      values (${code}, ${input.client_id}, ${input.account_id}, ${input.redirect_uri}, ${input.code_challenge}, now() + interval '60 seconds')`;
    return code;
  }

  async takeCode(code: string, clientId: string) {
    const rows = await this.sql`delete from oauth_codes where code = ${code} and client_id = ${clientId} returning account_id, redirect_uri, code_challenge, expires_at`;
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      client_id: clientId,
      account_id: String(r.account_id),
      redirect_uri: String(r.redirect_uri),
      code_challenge: String(r.code_challenge),
      expired: new Date(r.expires_at as Date).getTime() <= Date.now(),
    };
  }

  async issueRefresh(accountId: string, clientId: string) {
    const refresh = randToken();
    const family = crypto.randomUUID();
    await this.sql`insert into oauth_tokens (refresh_hash, account_id, client_id, family_id, expires_at)
      values (${sha256hex(refresh)}, ${accountId}, ${clientId}, ${family}, now() + interval '${this.sql(String(REFRESH_TTL_S))} seconds')`;
    return { refresh, family };
  }

  /** Rotasyon: eskiyi iptal et, aileden yenisi ver. Aynı refresh ikinci kez gelirse aile tamamen düşer. */
  async rotateRefresh(refresh: string, clientId: string) {
    const hash = sha256hex(refresh);
    const rows = await this.sql`select account_id, family_id, revoked, expires_at from oauth_tokens where refresh_hash = ${hash}`;
    if (!rows[0]) throw new Error("invalid_grant");
    const row = rows[0];
    if (row.revoked || new Date(row.expires_at as Date).getTime() <= Date.now()) {
      await this.sql`update oauth_tokens set revoked = true where family_id = ${row.family_id}`;
      throw new Error("invalid_grant");
    }
    await this.sql`update oauth_tokens set revoked = true where refresh_hash = ${hash}`;
    const next = randToken();
    await this.sql`insert into oauth_tokens (refresh_hash, account_id, client_id, family_id, expires_at)
      values (${sha256hex(next)}, ${row.account_id}, ${clientId}, ${row.family_id}, now() + interval '${this.sql(String(REFRESH_TTL_S))} seconds')`;
    return { accountId: String(row.account_id), refresh: next, family: String(row.family_id) };
  }

  async revokeFamily(familyId: string) {
    await this.sql`update oauth_tokens set revoked = true where family_id = ${familyId}`;
  }

  async listConnections(accountId: string) {
    const rows = await this.sql`
      select distinct on (t.client_id) t.client_id, c.client_name, t.created_at
      from oauth_tokens t join oauth_clients c on c.client_id = t.client_id
      where t.account_id = ${accountId}
      order by t.client_id, t.created_at desc`;
    return rows.map((r) => ({
      client_id: String(r.client_id),
      client_name: String(r.client_name),
      created_at: new Date(r.created_at as Date).toISOString(),
    }));
  }

  async revokeClientTokens(accountId: string, clientId: string) {
    const rows = await this.sql`update oauth_tokens set revoked = true where account_id = ${accountId} and client_id = ${clientId} returning refresh_hash`;
    return rows.length;
  }
}

class MemoryOauth implements OauthBackend {
  clients = new Map<string, ClientRow>();
  codes = new Map<string, CodeRow & { expiresAt: number }>();
  tokens = new Map<string, { accountId: string; clientId: string; family: string; revoked: boolean; expiresAt: number }>();

  async registerClient(name: string, redirectUris: string[]) {
    const client_id = `rc_${randToken().slice(0, 22)}`;
    this.clients.set(client_id, { client_id, client_name: name, redirect_uris: redirectUris });
    return this.clients.get(client_id)!;
  }
  async getClient(clientId: string) {
    return this.clients.get(clientId) ?? null;
  }
  async createCode(input: CodeRow) {
    const code = randToken();
    this.codes.set(code, { ...input, expiresAt: Date.now() + 60_000 });
    return code;
  }
  async takeCode(code: string, clientId: string) {
    const c = this.codes.get(code);
    if (!c || c.client_id !== clientId) return null;
    this.codes.delete(code);
    return { ...c, expired: Date.now() > c.expiresAt };
  }
  async issueRefresh(accountId: string, clientId: string) {
    const refresh = randToken();
    const family = crypto.randomUUID();
    this.tokens.set(sha256hex(refresh), { accountId, clientId, family, revoked: false, expiresAt: Date.now() + REFRESH_TTL_S * 1000 });
    return { refresh, family };
  }
  async rotateRefresh(refresh: string, clientId: string) {
    const row = this.tokens.get(sha256hex(refresh));
    if (!row || row.revoked || Date.now() > row.expiresAt) {
      for (const t of this.tokens.values()) if (t.family === row?.family) t.revoked = true;
      throw new Error("invalid_grant");
    }
    row.revoked = true;
    const next = randToken();
    this.tokens.set(sha256hex(next), { accountId: row.accountId, clientId, family: row.family, revoked: false, expiresAt: Date.now() + REFRESH_TTL_S * 1000 });
    return { accountId: row.accountId, refresh: next, family: row.family };
  }
  async revokeFamily(familyId: string) {
    for (const t of this.tokens.values()) if (t.family === familyId) t.revoked = true;
  }
  async listConnections(accountId: string) {
    const out = new Map<string, { client_id: string; client_name: string; created_at: string }>();
    for (const t of this.tokens.values()) {
      if (t.accountId !== accountId) continue;
      out.set(t.clientId, { client_id: t.clientId, client_name: t.clientId, created_at: new Date().toISOString() });
    }
    return [...out.values()];
  }
  async revokeClientTokens(accountId: string, clientId: string) {
    let n = 0;
    for (const t of this.tokens.values()) if (t.accountId === accountId && t.clientId === clientId) { t.revoked = true; n++; }
    return n;
  }
}

export function makeOauthBackend(sql: Sql | null): OauthBackend {
  return sql ? new PgOauth(sql) : new MemoryOauth();
}

export function issueAccessToken(accountId: string): { access: string; expiresIn: number } {
  const now = Math.floor(Date.now() / 1000);
  const access = signJwt({ iss: ISSUER, sub: accountId, aud: MCP_AUDIENCE, scope: SCOPE, iat: now, exp: now + ACCESS_TTL_S, jti: crypto.randomUUID() });
  return { access, expiresIn: ACCESS_TTL_S };
}

export { validRedirectUri, s256 };
