import { AuthStandardClientScopes } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Cookies from "effect/http/Cookies";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import * as SessionStore from "../auth/SessionStore.ts";
import { deriveAuthClientMetadata } from "../auth/utils.ts";
import { requestUrl } from "../requestUrl.ts";
import {
  allowedAppRedirect,
  allowedIdentity,
  type AppCode,
  googleAuthorizeUrl,
  googleSubject,
  newAppCodeExpiry,
  newFlowExpiry,
  OneTimeStore,
  type PendingFlow,
  RateLimiter,
  randomToken,
  readGoogleSignInConfig,
  s256,
  safeEqual,
  staleGoogleSessions,
} from "./googleSignIn.ts";

const GOOGLE_START_PATH = "/api/auth/google/start";
const CALLBACK_PATH = "/api/auth/google/callback";
const EXCHANGE_PATH = "/api/auth/google/exchange";
const METHODS_PATH = "/api/auth/google/available";
const STATE_COOKIE = "t3_google_state";

// Read once at startup; a half-configured sign-in throws here and stops the server.
const config = readGoogleSignInConfig(process.env);
const flows = new OneTimeStore<PendingFlow>();
const appCodes = new OneTimeStore<AppCode>();
const limiter = new RateLimiter(20, 10 * 60 * 1000);

const text = (body: string, status: number) => HttpServerResponse.text(body, { status });
const clientKey = (request: HttpServerRequest.HttpServerRequest) =>
  deriveAuthClientMetadata({ request }).ipAddress ?? "unknown";
const secureFor = (request: HttpServerRequest.HttpServerRequest) =>
  Option.exists(requestUrl(request), (url) => url.protocol === "https:");

async function exchangeWithGoogle(code: string, verifier: string) {
  if (config === null) return null;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { id_token?: unknown };
  const payload = typeof body.id_token === "string" ? body.id_token.split(".")[1] : undefined;
  if (!payload) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
}

const routeAvailable = HttpRouter.add(
  "GET",
  METHODS_PATH,
  Effect.succeed(HttpServerResponse.jsonUnsafe({ google: config !== null })),
);

const routeStart = HttpRouter.add(
  "GET",
  GOOGLE_START_PATH,
  Effect.gen(function* () {
    if (config === null) return text("Not Found", 404);
    const request = yield* HttpServerRequest.HttpServerRequest;
    if (!limiter.allow(clientKey(request), Date.now())) return text("Too many attempts.", 429);
    const url = Option.getOrUndefined(requestUrl(request));
    const redirect = url?.searchParams.get("redirect") ?? null;
    const codeChallenge = url?.searchParams.get("code_challenge") ?? null;
    let client: PendingFlow["client"] = { kind: "browser" };
    if (redirect !== null) {
      if (
        !allowedAppRedirect(config, redirect) ||
        codeChallenge === null ||
        codeChallenge.length < 43
      ) {
        return text("This app isn't allowed to sign in here.", 400);
      }
      client = { kind: "app", redirect, codeChallenge };
    }
    const state = randomToken();
    const googleVerifier = randomToken();
    flows.put(state, { googleVerifier, client, expiresAt: newFlowExpiry(Date.now()) });
    const cookies = yield* Effect.orDie(
      Effect.fromResult(
        Cookies.set(Cookies.empty, STATE_COOKIE, state, {
          httpOnly: true,
          path: "/api/auth/google",
          sameSite: "lax",
          secure: secureFor(request),
          maxAge: "10 minutes",
        }),
      ),
    );
    return HttpServerResponse.mergeCookies(
      HttpServerResponse.redirect(googleAuthorizeUrl(config, state, googleVerifier)),
      cookies,
    );
  }),
);

const routeCallback = HttpRouter.add(
  "GET",
  CALLBACK_PATH,
  Effect.gen(function* () {
    if (config === null) return text("Not Found", 404);
    const request = yield* HttpServerRequest.HttpServerRequest;
    if (!limiter.allow(clientKey(request), Date.now())) return text("Too many attempts.", 429);
    const url = Option.getOrUndefined(requestUrl(request));
    const state = url?.searchParams.get("state") ?? "";
    const code = url?.searchParams.get("code") ?? "";
    const cookieState = request.cookies[STATE_COOKIE] ?? "";
    const flow = state === "" ? undefined : flows.take(state, Date.now());
    if (flow === undefined || code === "" || !safeEqual(state, cookieState)) {
      return text("This sign-in link expired. Start again.", 400);
    }
    const claims = yield* Effect.promise(() =>
      exchangeWithGoogle(code, flow.googleVerifier).catch(() => null),
    );
    const email = claims === null ? null : allowedIdentity(claims, config);
    if (email === null) {
      yield* Effect.logWarning("Google sign-in refused", { outcome: "identity_not_allowed" });
      return text("This Google account can't sign in here.", 403);
    }
    if (flow.client.kind === "app") {
      const appCode = randomToken();
      appCodes.put(appCode, {
        email,
        codeChallenge: flow.client.codeChallenge,
        expiresAt: newAppCodeExpiry(Date.now()),
      });
      const target = new URL(flow.client.redirect);
      target.searchParams.set("code", appCode);
      return HttpServerResponse.redirect(target.toString());
    }
    const sessions = yield* SessionStore.SessionStore;
    const issued = yield* Effect.orDie(
      sessions.issue({
        method: "browser-session-cookie",
        subject: googleSubject(email),
        scopes: AuthStandardClientScopes,
        client: deriveAuthClientMetadata({ request }),
      }),
    );
    yield* Effect.logInfo("Google sign-in", { outcome: "browser_session" });
    const cookies = yield* Effect.orDie(
      Effect.fromResult(
        Cookies.set(Cookies.empty, sessions.cookieName, issued.token, {
          httpOnly: true,
          path: "/",
          sameSite: "lax",
          secure: secureFor(request),
          expires: DateTime.toDate(issued.expiresAt),
        }),
      ),
    );
    return HttpServerResponse.mergeCookies(HttpServerResponse.redirect("/"), cookies);
  }),
);

const routeExchange = HttpRouter.add(
  "POST",
  EXCHANGE_PATH,
  Effect.gen(function* () {
    if (config === null) return text("Not Found", 404);
    const request = yield* HttpServerRequest.HttpServerRequest;
    if (!limiter.allow(clientKey(request), Date.now())) return text("Too many attempts.", 429);
    const body = (yield* Effect.orElseSucceed(request.json, () => ({}))) as {
      code?: unknown;
      code_verifier?: unknown;
    };
    const code = typeof body.code === "string" ? body.code : "";
    const verifier = typeof body.code_verifier === "string" ? body.code_verifier : "";
    const pending = code === "" ? undefined : appCodes.take(code, Date.now());
    if (
      pending === undefined ||
      verifier === "" ||
      !safeEqual(s256(verifier), pending.codeChallenge)
    ) {
      return text("This sign-in code is invalid or expired.", 400);
    }
    const sessions = yield* SessionStore.SessionStore;
    const issued = yield* Effect.orDie(
      sessions.issue({
        method: "bearer-access-token",
        subject: googleSubject(pending.email),
        scopes: AuthStandardClientScopes,
        client: deriveAuthClientMetadata({ request }),
      }),
    );
    yield* Effect.logInfo("Google sign-in", { outcome: "app_session" });
    return HttpServerResponse.jsonUnsafe({
      token: issued.token,
      expiresAt: DateTime.formatIso(issued.expiresAt),
    });
  }),
);

// Changing the allowed email takes a restart, so one sweep at startup ends every old session.
const revokeStaleSessions = Layer.effectDiscard(
  Effect.gen(function* () {
    if (config === null) return;
    const sessions = yield* SessionStore.SessionStore;
    const active = yield* Effect.orElseSucceed(sessions.listActive(), () => []);
    for (const session of staleGoogleSessions(active, config.allowedEmail)) {
      yield* Effect.ignore(sessions.revoke(session.sessionId));
    }
  }),
);

export const layerGoogleSignIn = Layer.mergeAll(
  routeAvailable,
  routeStart,
  routeCallback,
  routeExchange,
  revokeStaleSessions,
);
