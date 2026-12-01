import * as NodeCrypto from "node:crypto";

import * as Effect from "effect/Effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

/**
 * Fork-only gate: when T3CODE_GOOGLE_GATE=1, every request needs a Google sign-in by the one
 * allowed account before T3's own pairing and sessions see it. Requests that already carry an
 * Authorization header pass through, because T3 validates those tokens itself.
 */
export interface GoogleGateConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly allowedEmail: string;
  readonly redirectUri: string;
  readonly cookieSecret: string;
}

const GATE_START_PATH = "/fork/google/start";
const GATE_CALLBACK_PATH = "/fork/google/callback";
const SESSION_COOKIE = "t3_google_gate";
const STATE_COOKIE = "t3_google_gate_state";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export function readGoogleGateConfig(
  env: Record<string, string | undefined>,
): GoogleGateConfig | null {
  if (env.T3CODE_GOOGLE_GATE !== "1") return null;
  const config = {
    clientId: env.T3CODE_GOOGLE_CLIENT_ID ?? "",
    clientSecret: env.T3CODE_GOOGLE_CLIENT_SECRET ?? "",
    allowedEmail: (env.T3CODE_GOOGLE_ALLOWED_EMAIL ?? "").trim().toLowerCase(),
    redirectUri: env.T3CODE_GOOGLE_REDIRECT_URI ?? "",
    cookieSecret: env.T3CODE_GOOGLE_GATE_SECRET ?? "",
  };
  const missing = Object.entries(config)
    .filter(([, value]) => value === "")
    .map(([key]) => key);
  // Fail closed: a half-configured gate must stop the server, not run without the gate.
  if (missing.length > 0) {
    throw new Error(`T3CODE_GOOGLE_GATE=1 but these settings are empty: ${missing.join(", ")}`);
  }
  return config;
}

const sign = (payload: string, secret: string) =>
  NodeCrypto.createHmac("sha256", secret).update(payload).digest("base64url");

export function signSession(email: string, expiresAtMs: number, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ email, exp: expiresAtMs })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySession(
  token: string | undefined,
  config: Pick<GoogleGateConfig, "allowedEmail" | "cookieSecret">,
  nowMs: number,
): boolean {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload, config.cookieSecret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !NodeCrypto.timingSafeEqual(expected, actual))
    return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      email?: unknown;
      exp?: unknown;
    };
    return (
      typeof parsed.email === "string" &&
      parsed.email === config.allowedEmail &&
      typeof parsed.exp === "number" &&
      parsed.exp > nowMs
    );
  } catch {
    return false;
  }
}

/** Claims from an ID token fetched straight from Google's token endpoint over TLS. */
export function idTokenAllowed(
  claims: Record<string, unknown>,
  config: Pick<GoogleGateConfig, "clientId" | "allowedEmail">,
): boolean {
  return (
    (claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com") &&
    claims.aud === config.clientId &&
    claims.email_verified === true &&
    typeof claims.email === "string" &&
    claims.email.toLowerCase() === config.allowedEmail
  );
}

export function authorizeUrl(config: GoogleGateConfig, state: string): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

const cookie = (name: string, value: string, maxAgeSeconds: number) =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;

const denied = () =>
  HttpServerResponse.text("Sign in with the allowed Google account first.", { status: 401 });

async function exchangeCode(config: GoogleGateConfig, code: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { id_token?: unknown };
  if (typeof body.id_token !== "string") return null;
  const payload = body.id_token.split(".")[1];
  if (!payload) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
}

// Read once at startup; a half-configured gate throws here and stops the server.
const gateConfig = readGoogleGateConfig(process.env);

/** The gate; a pass-through when T3CODE_GOOGLE_GATE is unset. */
export const layerGoogleGate = HttpRouter.middleware(
  (httpEffect) =>
    Effect.gen(function* () {
      const config = gateConfig;
      if (config === null) return yield* httpEffect;
      const request = yield* HttpServerRequest.HttpServerRequest;
      const url = new URL(request.url, "http://gate.invalid");
      if (url.pathname === GATE_START_PATH) {
        const state = NodeCrypto.randomBytes(16).toString("base64url");
        return HttpServerResponse.redirect(authorizeUrl(config, state), {
          headers: { "set-cookie": cookie(STATE_COOKIE, state, 600) },
        });
      }
      if (url.pathname === GATE_CALLBACK_PATH) {
        const state = url.searchParams.get("state");
        const code = url.searchParams.get("code");
        if (!state || !code || state !== request.cookies[STATE_COOKIE]) return denied();
        const claims = yield* Effect.promise(() => exchangeCode(config, code).catch(() => null));
        if (!claims || !idTokenAllowed(claims, config)) return denied();
        const session = signSession(
          config.allowedEmail,
          Date.now() + SESSION_MS,
          config.cookieSecret,
        );
        return HttpServerResponse.redirect("/", {
          headers: { "set-cookie": cookie(SESSION_COOKIE, session, SESSION_MS / 1000) },
        });
      }
      if (request.headers.authorization !== undefined) return yield* httpEffect;
      if (verifySession(request.cookies[SESSION_COOKIE], config, Date.now())) {
        return yield* httpEffect;
      }
      const wantsPage =
        request.method === "GET" && (request.headers.accept ?? "").includes("text/html");
      return wantsPage ? HttpServerResponse.redirect(GATE_START_PATH) : denied();
    }),
  { global: true },
);
