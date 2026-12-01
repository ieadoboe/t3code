import { describe, expect, it } from "vite-plus/test";

import {
  authorizeUrl,
  idTokenAllowed,
  readGoogleGateConfig,
  signSession,
  verifySession,
} from "./googleGate.ts";

const env = {
  T3CODE_GOOGLE_GATE: "1",
  T3CODE_GOOGLE_CLIENT_ID: "client-id",
  T3CODE_GOOGLE_CLIENT_SECRET: "client-secret",
  T3CODE_GOOGLE_ALLOWED_EMAIL: "Owner@Example.com",
  T3CODE_GOOGLE_REDIRECT_URI: "https://fork.example.com/fork/google/callback",
  T3CODE_GOOGLE_GATE_SECRET: "cookie-secret",
};

describe("readGoogleGateConfig", () => {
  it("is off unless the flag is set, leaving pairing unchanged", () => {
    expect(readGoogleGateConfig({})).toBeNull();
    expect(readGoogleGateConfig({ ...env, T3CODE_GOOGLE_GATE: "0" })).toBeNull();
  });

  it("refuses to start half-configured", () => {
    expect(() => readGoogleGateConfig({ ...env, T3CODE_GOOGLE_ALLOWED_EMAIL: "" })).toThrow(
      /T3CODE_GOOGLE_ALLOWED_EMAIL|allowedEmail/,
    );
  });

  it("normalises the allowed email", () => {
    expect(readGoogleGateConfig(env)?.allowedEmail).toBe("owner@example.com");
  });
});

describe("gate session", () => {
  const config = readGoogleGateConfig(env)!;
  const now = 1_000_000;

  it("accepts a fresh session for the allowed account", () => {
    expect(
      verifySession(signSession(config.allowedEmail, now + 1000, config.cookieSecret), config, now),
    ).toBe(true);
  });

  it("refuses no session, an expired one, another account or a forged signature", () => {
    expect(verifySession(undefined, config, now)).toBe(false);
    expect(
      verifySession(signSession(config.allowedEmail, now - 1, config.cookieSecret), config, now),
    ).toBe(false);
    expect(
      verifySession(
        signSession("someone@example.com", now + 1000, config.cookieSecret),
        config,
        now,
      ),
    ).toBe(false);
    expect(
      verifySession(signSession(config.allowedEmail, now + 1000, "other-secret"), config, now),
    ).toBe(false);
  });
});

describe("idTokenAllowed", () => {
  const config = readGoogleGateConfig(env)!;
  const claims = {
    iss: "https://accounts.google.com",
    aud: "client-id",
    email: "owner@example.com",
    email_verified: true,
  };

  it("accepts the allowed account", () => {
    expect(idTokenAllowed(claims, config)).toBe(true);
  });

  it("refuses the wrong account, an unverified email or another client", () => {
    expect(idTokenAllowed({ ...claims, email: "someone@example.com" }, config)).toBe(false);
    expect(idTokenAllowed({ ...claims, email_verified: false }, config)).toBe(false);
    expect(idTokenAllowed({ ...claims, aud: "other-client" }, config)).toBe(false);
  });
});

it("asks Google for sign-in scopes only", () => {
  const url = new URL(authorizeUrl(readGoogleGateConfig(env)!, "state-1"));
  expect(url.searchParams.get("scope")).toBe("openid email");
});
