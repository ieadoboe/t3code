# Fork on Railway: steps only Isaac does

These steps involve credentials, so Isaac does them himself. Nothing here has been run yet.

## 1. Google sign-in client

1. In Google Cloud Console, create a project for the fork, or reuse one you own.
2. Configure the OAuth consent screen: user type **External**, with your own address as the only test user.
3. Create an **OAuth client ID** of type **Web application**. Add the Railway service's address as an authorized redirect URI; the exact callback path is set when the sign-in gate is built.
4. Request only the `openid` and `email` scopes for sign-in.
5. Copy the client ID and client secret straight into Railway (step 3). Don't paste them into chat.

## 2. Gmail read-only for the master chat

Gmail access is a separate consent with the `gmail.readonly` scope, which Google classes as restricted.

- **Verified** in Google's OAuth 2.0 documentation: while the consent screen is in **Testing** with an external user type, refresh tokens expire after 7 days unless the only scopes are name, email address and profile. Sign-in alone is unaffected, but Gmail access in Testing needs re-consent about once a week.
- **Assumed, to check before building:** moving the app to **In production** avoids the 7-day expiry, but a restricted scope then requires Google's verification, which may include a paid security assessment. An existing Gmail connector for the master chat may avoid both.

## 3. Railway

1. In the Railway project where Coach runs, add a service from `ieadoboe/t3code`, branch `fork/life-factory-shell`, with the config file `infra/fork-railway/railway.json`.
2. Add a **volume** to that service, mounted at `/data`.
3. Add the secrets as service variables: the Google client ID and secret, the allowed email address, and the Claude token from step 4. The exact variable names are set when the sign-in gate is built.
4. Generate a public domain only after the sign-in gate is in place.

## 4. Claude subscription token

1. On your Mac, run `claude setup-token` and sign in.
2. Paste the printed token into Railway as `CLAUDE_CODE_OAUTH_TOKEN`. Don't paste it into chat or a file.

## 5. Connect the Mac as the second machine

After the Railway server is up and you've paired once from the browser, add the Railway server in **Settings → Environments** on the Mac. Coding agents keep running on the Mac.
