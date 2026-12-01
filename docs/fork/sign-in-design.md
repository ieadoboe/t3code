# Sign-in design: Google for people, links for machines

People sign in with Google, the same way in the browser, the desktop app and the phone app. Machines (the Mac joining the Railway server) use T3's own link credentials. T3's session store is the only session model; nothing sits in front of it.

## Clients and how they authenticate

| Client                | In this repository               | Authenticates by                                                              | Distribution                                                                                                                             |
| --------------------- | -------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Web app               | `apps/web`, served by the server | Pairing token exchanged for a browser session cookie                          | Served by each server                                                                                                                    |
| Desktop app           | `apps/desktop` (Electron)        | Pairing link, including `t3code://` deep links                                | T3's signed builds; a fork build needs Isaac's own Apple signing and notarization                                                        |
| Phone app             | `apps/mobile` (Expo, EAS)        | Pairing link or QR, `t3code://pair`; token held on the device                 | T3's App Store app (team `ARK85ZXQ4Z`); a fork build needs Isaac's Apple Developer account, his own bundle ID and scheme, and TestFlight |
| Mac as second machine | `apps/server` peer links         | OAuth client on the target's `/mcp`, listed and revocable in Sharing & access | Not applicable                                                                                                                           |

## The flow, for every client

1. The client opens `GET /api/auth/google/start` with a PKCE challenge and a random state. Browsers open it directly; apps open it in the system browser.
2. The server redirects to Google with its own state and PKCE, scopes `openid email` only.
3. Google returns to `GET /api/auth/google/callback`. The server exchanges the code over TLS, checks issuer, audience, `email_verified` and the allowed email, then:
   - **Browser:** issues a T3 browser session through `EnvironmentAuth.issueSession` and sets T3's own session cookie. No extra cookie.
   - **App:** redirects to the app's scheme with a one-time code that lives 60 seconds. The app posts the code and its PKCE verifier to `POST /api/auth/google/exchange` and receives the same credential a pairing exchange returns. A long-lived token never appears in a URL.
4. Every session records its Google subject and email.

## Rules

- **Who is allowed:** one setting, the allowed email, read in one place. Changing it revokes every Google session whose email no longer matches, checked at each authentication, not only at sign-in.
- **Lifetime:** T3's existing 30-day sessions with in-place renewal for browsers. Sign out, remove a device and sign out everywhere use T3's existing Sharing & access controls.
- **CSRF:** state and PKCE on every flow; the state is bound to a short-lived, `SameSite=Lax`, `Secure` cookie; the exchange requires a matching `Origin` for browsers and the verifier for apps.
- **Rate limits:** per-IP limits on start, callback and exchange.
- **Behind Railway's proxy:** the redirect address comes from configuration, never from the `Host` header; cookie security must not depend on the server seeing HTTPS itself (to verify against `sessionCookieOptions`).
- **Public:** the web app shell, `manifest.webmanifest` and icons. Every API and socket stays behind T3's own authentication, as on any remote T3 server.
- **Logging:** outcomes and email domains only; never codes, tokens or full emails.
- **Machines:** the Mac links with T3's peer links, which are already revocable OAuth credentials. A pairing grant is only the one-time bootstrap for that link.

## Where it touches upstream

The new routes and the identity check live in `apps/server/src/fork/`. The seams are one route registration in `server.ts`, the session metadata for the Google subject, a "Sign in with Google" screen in place of the pairing screen when the server offers Google, and the phone and desktop apps' scheme handlers. The contracts gain one optional field advertising the sign-in methods.

## Migration from the live gate

1. Deploy the new routes while the gate stays on, and add the new callback address to the Google client.
2. Sign in through the new flow and confirm that T3's session works.
3. Turn the gate off (`T3CODE_GOOGLE_GATE=0`), confirm, then delete the gate code and its settings.

## Build order and size

| Step                                                                                             | Size |
| ------------------------------------------------------------------------------------------------ | ---- |
| Server: Google method in T3 auth, browser sessions, allowed-email revocation, rate limits, tests | L    |
| Web: Sign in with Google screen                                                                  | S    |
| Migration and gate removal                                                                       | S    |
| Desktop: system browser and deep-link exchange, own signed build                                 | M    |
| Phone: system browser and deep-link exchange, own build, Apple account, TestFlight               | L    |
