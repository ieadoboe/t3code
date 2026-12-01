import { describe, expect, it } from "vite-plus/test";

import {
  allowedAppRedirect,
  allowedIdentity,
  googleAuthorizeUrl,
  googleSubject,
  OneTimeStore,
  RateLimiter,
  readGoogleSignInConfig,
  s256,
  staleGoogleSessions,
} from "./googleSignIn.ts";

const env = {
  T3CODE_GOOGLE_SIGN_IN: "1",
  T3CODE_GOOGLE_CLIENT_ID: "client-id",
  T3CODE_GOOGLE_CLIENT_SECRET: "client-secret",
  T3CODE_GOOGLE_ALLOWED_EMAIL: "Owner@Example.com",
  T3CODE_GOOGLE_SIGN_IN_REDIRECT_URI: "https://fork.example.com/api/auth/google/callback",
  T3CODE_GOOGLE_SIGN_IN_APP_REDIRECTS: "t3fork://auth, https://evil.example.com/?x, not a url",
};
const config = readGoogleSignInConfig(env)!;

describe("configuration", () => {
  it("is off unless switched on, leaving pairing as the only way in", () => {
    expect(readGoogleSignInConfig({})).toBeNull();
  });

  it("refuses to start half-configured", () => {
    expect(() => readGoogleSignInConfig({ ...env, T3CODE_GOOGLE_CLIENT_SECRET: "" })).toThrow(
      /clientSecret/,
    );
  });

  it("normalises the email and keeps only well-formed app redirects", () => {
    expect(config.allowedEmail).toBe("owner@example.com");
    expect(config.appRedirects).toEqual(["t3fork://auth"]);
    expect(allowedAppRedirect(config, "t3fork://auth")).toBe(true);
    expect(allowedAppRedirect(config, "t3fork://auth/../steal")).toBe(false);
  });
});

describe("identity", () => {
  const claims = {
    iss: "https://accounts.google.com",
    aud: "client-id",
    email: "Owner@Example.com",
    email_verified: true,
  };

  it("accepts only the allowed, verified account for this client", () => {
    expect(allowedIdentity(claims, config)).toBe("owner@example.com");
    expect(allowedIdentity({ ...claims, email: "someone@example.com" }, config)).toBeNull();
    expect(allowedIdentity({ ...claims, email_verified: false }, config)).toBeNull();
    expect(allowedIdentity({ ...claims, aud: "other" }, config)).toBeNull();
    expect(allowedIdentity({ ...claims, iss: "https://evil.example.com" }, config)).toBeNull();
  });

  it("ends sessions of an email that is no longer allowed and leaves others alone", () => {
    const sessions = [
      { subject: googleSubject("owner@example.com") },
      { subject: googleSubject("old@example.com") },
      { subject: "paired-device" },
    ];
    expect(staleGoogleSessions(sessions, "owner@example.com")).toEqual([
      { subject: googleSubject("old@example.com") },
    ]);
  });
});

describe("flow", () => {
  it("asks Google for sign-in scopes only, with PKCE", () => {
    const url = new URL(googleAuthorizeUrl(config, "state-1", "verifier-1"));
    expect(url.searchParams.get("scope")).toBe("openid email");
    expect(url.searchParams.get("code_challenge")).toBe(s256("verifier-1"));
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
  });

  it("redeems a code once and never after it expires", () => {
    const store = new OneTimeStore<{ expiresAt: number }>();
    store.put("a", { expiresAt: 100 });
    store.put("b", { expiresAt: 100 });
    expect(store.take("a", 50)).toEqual({ expiresAt: 100 });
    expect(store.take("a", 50)).toBeUndefined();
    expect(store.take("b", 150)).toBeUndefined();
  });

  it("limits attempts per address within a window", () => {
    const limiter = new RateLimiter(2, 1000);
    expect([limiter.allow("ip", 0), limiter.allow("ip", 1), limiter.allow("ip", 2)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.allow("other", 2)).toBe(true);
    expect(limiter.allow("ip", 1001)).toBe(true);
  });
});
