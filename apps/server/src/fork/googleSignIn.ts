import * as NodeCrypto from "node:crypto";

/**
 * Sign in with Google as a T3 auth method. Pure pieces: configuration, pending flows with state
 * and PKCE, one-time app codes, the identity check and rate limiting. Routes live beside this.
 */
export interface GoogleSignInConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly allowedEmail: string;
  /** This server's callback, from configuration so a proxy's Host header can't change it. */
  readonly redirectUri: string;
  /** App deep-link prefixes a sign-in may return to, for example `t3code://auth`. */
  readonly appRedirects: ReadonlyArray<string>;
}

const GOOGLE_SUBJECT_PREFIX = "google:";
export const googleSubject = (email: string) => `${GOOGLE_SUBJECT_PREFIX}${email}`;

export function readGoogleSignInConfig(
  env: Record<string, string | undefined>,
): GoogleSignInConfig | null {
  if (env.T3CODE_GOOGLE_SIGN_IN !== "1") return null;
  const config = {
    clientId: env.T3CODE_GOOGLE_CLIENT_ID ?? "",
    clientSecret: env.T3CODE_GOOGLE_CLIENT_SECRET ?? "",
    allowedEmail: (env.T3CODE_GOOGLE_ALLOWED_EMAIL ?? "").trim().toLowerCase(),
    redirectUri: env.T3CODE_GOOGLE_SIGN_IN_REDIRECT_URI ?? "",
  };
  const missing = Object.entries(config)
    .filter(([, value]) => value === "")
    .map(([key]) => key);
  // Fail closed: a half-configured sign-in stops the server instead of running open.
  if (missing.length > 0) {
    throw new Error(`T3CODE_GOOGLE_SIGN_IN=1 but these settings are empty: ${missing.join(", ")}`);
  }
  const appRedirects = (env.T3CODE_GOOGLE_SIGN_IN_APP_REDIRECTS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => /^[a-z][a-z0-9+.-]*:\/\/[^\s?#]+$/i.test(value));
  return { ...config, appRedirects };
}

const base64url = (bytes: Buffer) => bytes.toString("base64url");
export const randomToken = () => base64url(NodeCrypto.randomBytes(32));
export const s256 = (verifier: string) =>
  base64url(NodeCrypto.createHash("sha256").update(verifier).digest());

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && NodeCrypto.timingSafeEqual(left, right);
}

/** A sign-in started here: who to return to and the PKCE verifier sent to Google. */
export interface PendingFlow {
  readonly googleVerifier: string;
  readonly expiresAt: number;
  readonly client:
    | { readonly kind: "browser" }
    | { readonly kind: "app"; readonly redirect: string; readonly codeChallenge: string };
}

/** A finished app sign-in waiting for the app to redeem it once. */
export interface AppCode {
  readonly email: string;
  readonly codeChallenge: string;
  readonly expiresAt: number;
}

const FLOW_MS = 10 * 60 * 1000;
const APP_CODE_MS = 60 * 1000;

/** Single-use entries that expire; taking one removes it. */
export class OneTimeStore<T extends { readonly expiresAt: number }> {
  readonly #entries = new Map<string, T>();
  put(key: string, value: T) {
    this.#entries.set(key, value);
  }
  take(key: string, now: number): T | undefined {
    const value = this.#entries.get(key);
    this.#entries.delete(key);
    for (const [other, entry] of this.#entries)
      if (entry.expiresAt <= now) this.#entries.delete(other);
    return value !== undefined && value.expiresAt > now ? value : undefined;
  }
}

export const newFlowExpiry = (now: number) => now + FLOW_MS;
export const newAppCodeExpiry = (now: number) => now + APP_CODE_MS;

export function allowedAppRedirect(config: GoogleSignInConfig, redirect: string): boolean {
  return config.appRedirects.some((prefix) => redirect === prefix);
}

export function googleAuthorizeUrl(
  config: GoogleSignInConfig,
  state: string,
  googleVerifier: string,
): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", s256(googleVerifier));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/** Claims from an ID token received straight from Google's token endpoint over TLS. */
export function allowedIdentity(
  claims: Record<string, unknown>,
  config: Pick<GoogleSignInConfig, "clientId" | "allowedEmail">,
): string | null {
  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : null;
  const ok =
    (claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com") &&
    claims.aud === config.clientId &&
    claims.email_verified === true &&
    email === config.allowedEmail;
  return ok ? email : null;
}

/** Sessions to end because their Google email is no longer the allowed one. */
export function staleGoogleSessions<T extends { readonly subject: string }>(
  sessions: ReadonlyArray<T>,
  allowedEmail: string,
): T[] {
  return sessions.filter(
    (session) =>
      session.subject.startsWith(GOOGLE_SUBJECT_PREFIX) &&
      session.subject !== googleSubject(allowedEmail),
  );
}

/** Fixed-window limit per client address. */
export class RateLimiter {
  readonly #hits = new Map<string, { count: number; windowStart: number }>();
  readonly limit: number;
  readonly windowMs: number;
  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }
  allow(key: string, now: number): boolean {
    const hit = this.#hits.get(key);
    if (hit === undefined || now - hit.windowStart >= this.windowMs) {
      this.#hits.set(key, { count: 1, windowStart: now });
      return true;
    }
    hit.count += 1;
    return hit.count <= this.limit;
  }
}
