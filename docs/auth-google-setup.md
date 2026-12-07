# Google OAuth setup

> Since v0.3.0 sign-in is handled by the **NestJS API** (`api/src/modules/auth.controller.ts`, using `openid-client`).
> The web app proxies `/api/*` to the API, so the browser-facing redirect URI is unchanged: credentials created for
> v0.2.0 keep working without any change in Google Cloud.

Google is the only real sign-in provider. This guide uses **only free Google Cloud features**:
no billing account, no payment method, and no paid APIs are needed for "Sign in with Google".

You need: a Google account, about 10 minutes, and access to the project's `.env` file.

---

## 1. Create a Google Cloud project

1. Open <https://console.cloud.google.com/> and sign in.
2. Use the project picker at the top → **New project**.
3. Name it `Internship and Job Board` (any name works). Leave *Organization* as is → **Create**.
4. Make sure the new project is selected in the project picker.

> If Google asks you to enable billing for anything below, stop: OAuth sign-in does not need it.

## 2. Configure the OAuth consent screen (Google Auth Platform)

1. Go to **APIs & Services → OAuth consent screen**. In the current console this opens **Google Auth Platform → Branding**. Click **Get started** if prompted.
2. **App information**: App name `Internship & Job Board`; user support email = your email.
3. **Audience**: choose **External** (lets any Google account sign in, including students' personal accounts).
4. **Contact information**: your email → accept the user-data policy → **Create**.
5. **Data access → Add or remove scopes**: select only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are non-sensitive scopes, so no verification is needed.
6. **Audience → Test users**: while the app is in **Testing** mode, only listed test users can sign in. Add every account that will sign in during development and the demo (your own account, teammates, and the accounts you will authorize as Owner, recruiter and Career Office). You can add up to 100.
   - To let anyone sign in later, use **Publish app** to move it to **In production**. With only the basic scopes above, Google shows an unverified-app notice to new users until you complete brand verification (optional, free).

## 3. Create the OAuth client (Web application)

1. Go to **Google Auth Platform → Clients** (or **APIs & Services → Credentials → Create credentials → OAuth client ID**).
2. **Application type**: *Web application*. **Name**: `IJB web (local)`.
3. **Authorized JavaScript origins**
   - `http://localhost:3000`
4. **Authorized redirect URIs**: must match exactly, including the path:
   - `http://localhost:3000/api/auth/callback/google`
5. **Create**. Copy the **Client ID** and **Client secret**.
   Google shows the secret only once in the new console; download the JSON or copy it immediately.

For production add (do not replace) the real domain, for example:

| Field | Value |
|---|---|
| Authorized JavaScript origins | `https://internships.example.com` |
| Authorized redirect URIs | `https://internships.example.com/api/auth/callback/google` |

## 4. Configure the project

Edit the **repository-root** `.env` (never commit it):

```dotenv
AUTH_GOOGLE_ID=<client id>.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=<client secret>
AUTH_SECRET=<already generated; keep it>      # node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
WEB_URL=http://localhost:3000                  # the API builds the redirect URI from this (AUTH_URL is accepted too)
INITIAL_OWNER_EMAIL=<the Google email that should become the first Owner>
```

Restart the API (`npm run dev:api`, or `npm run dev` for everything) after changing `.env`. Only the API reads these values.

## 5. Test the flow

1. Open <http://localhost:3000/login> → **Continue with Google** → choose an account listed as a test user.
2. Expected results:
   - The `INITIAL_OWNER_EMAIL` account lands on `/owner` (it becomes Owner only if Google reports the email as verified).
   - Any other account lands on `/student`.
   - An account whose email the Owner authorized for a company becomes a recruiter (`/recruiter`), and the same for Career Office admins.
3. Check **Owner → Audit log** for `USER_SIGNED_IN` / `OWNER_BOOTSTRAPPED` entries.

### Common errors

| Message | Cause | Fix |
|---|---|---|
| `Error 400: redirect_uri_mismatch` | The redirect URI in Google differs from the app's | Add exactly `http://localhost:3000/api/auth/callback/google` |
| `Error 403: access_denied` / "app is being tested" | Account is not a test user | Add it under **Audience → Test users** |
| Login page shows "Google sign-in is not configured" | `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` empty | Fill `.env` and restart |
| "This email is already linked to a different sign-in" | Another identity already owns that email | By design: accounts are never auto-linked by email |
| `?error=Configuration` | Google credentials missing on the API, or Google discovery unreachable | Check `.env` and restart the API |
| `?error=OAuthCallbackError` | The sign-in transaction cookie expired (10 minutes) or was missing | Start sign-in again from `/login` |

## Security notes

- Checks: PKCE, `state` and `nonce` (kept in an encrypted, 10-minute, httpOnly cookie); `openid-client` verifies the ID token signature, `iss`, `aud`, `exp` and `nonce`, and the API re-checks `iss`, `aud`, `exp`, `sub`, `email` and `email_verified`.
- The session is an httpOnly, `SameSite=Lax` cookie holding only the user id and session version; the user is reloaded from MongoDB on every request.
- The identity key is Google's immutable `sub` claim. Email addresses are never used to link accounts.
- Privileged roles require `email_verified: true`, and come only from `INITIAL_OWNER_EMAIL`, company or office allowlists, or an explicit Owner grant.
- `@ecu.edu.eg` (or any domain configured in Owner → Settings) only adds a university badge. It never grants a role.
- The test-only credentials sign-in (`ENABLE_TEST_AUTH=true`) accepts only `@ijb.test` addresses, exists only outside production, and the API refuses to start in production if it is enabled.
