# Deploy CampusConnect

CampusConnect uses Vercel for the React frontend, Render for the Express and Socket.IO server, and Neon for PostgreSQL. Deploy the three services together after approving the release.

## Neon

1. Create a production project and database. Use a separate project or isolated database branch for testing and demos.
2. Store the production connection string as `DATABASE_URL` in Render. Use a direct Neon connection with TLS and migration privileges for `prisma migrate deploy`. It is also suitable for the initial single-instance API.
3. Apply the checked-in migrations. Keep the demo seed out of the production database.
4. Configure backups and recovery appropriate to the data. Verify restore access before using real campus records.

## Render

Use the root `render.yaml` Blueprint or create a Node web service with root directory `backend`. It installs locked dependencies, generates the Prisma client, compiles TypeScript, and applies migrations before starting. The health endpoint is `/api/v1/health`.

| Setting | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Direct Neon connection |
| `FRONTEND_URL` | Exact frontend HTTPS origin, without a trailing slash |
| `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` | Distinct, random secrets stored in Render |
| `GEMINI_API_KEY` | Optional server-side key |
| `GEMINI_MODEL` | Optional supported model available to the key |
| `DEMO_MODE` | Leave unset on production |

The API writes uploaded files to `backend/uploads` relative to the repository, or `uploads` relative to the API working directory. Use persistent storage mounted there for deployments that retain attachments. A single API instance shares in-memory Socket.IO presence and rooms. Coordinating multiple instances requires shared upload storage and a Socket.IO adapter.

After migration, run `npm run admin:bootstrap` from a private service shell with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_NAME`. The one-hour activation link grants the first administrator account. Keep it private and open it after the frontend is ready.

## Vercel

Import `frontend/` as a Vite project. Use `npm ci` and `npm run build`, and publish `dist`. The included `vercel.json` handles SPA routes. Use frontend and API custom domains on the same HTTPS site so the `SameSite=Lax` refresh cookie is sent reliably.

| Setting | Example |
| --- | --- |
| `VITE_API_URL` | `https://api.campus.example.edu/api/v1` |
| `VITE_SOCKET_URL` | `https://api.campus.example.edu` |
| `VITE_DEMO_MODE` | Leave unset on production |

Frontend variables are public build inputs. Keep provider keys and database credentials on the server. Custom domains also make the production refresh-cookie check meaningful. Vercel and Render default hostnames are on different sites.

## Demo isolation

Create a dedicated demo database, deployment, hostname, JWT secrets, and upload directory. Seed that database with the development seed command, then run the demo backend with `DEMO_MODE=true` and build the demo frontend with `VITE_DEMO_MODE=true`. Demo credentials are shared publicly and can access demo records. Use fictional records only and leave live provider keys unset unless you have put separate quotas and spending limits in place. The regular production API rejects databases marked by the demo seed.

## Gemini and password-reset email

The API sends authorized retrieved context to Gemini only when the backend key is configured and there is context to send. Allow outbound HTTPS to `generativelanguage.googleapis.com` and verify a generated reply and its citations using a permitted test account. CampusAI labels each generated or excerpt-based reply. Network, quota, and provider failures use the excerpt fallback.

Password-reset token issuance is available for local development. Hosted production currently tells users to contact an administrator. The `SMTP_*` entries are reserved configuration and do not activate a mail transport. To enable self-service delivery, connect a verified sending domain with SPF/DKIM, deliver a one-hour link to the requested campus email, keep the HTTP response account-neutral, and verify delivery and single-use consumption in staging. Keep reset tokens out of production responses and logs.

## Release verification

- Check `/api/v1/health` and migration status.
- Activate the first administrator, verify sign-in, and reload the app to exercise cookie rotation.
- Verify the frontend origin and the Socket.IO connection, then send a message between two users.
- Upload an attachment and confirm an authorized account can download it.
- Check the student, faculty, and administrator views and confirm production has no demo sign-in panel.

## Release gates

The configuration review is based on the checked-in files and local builds. Verify the real provider environment after an approved staging deployment.

| Gate | Evidence required before public rollout |
| --- | --- |
| Database and migrations | Direct Neon TLS connection, migration status up to date, tested recovery, and no fictional demo seed in the production database |
| Authentication origins | Exact frontend HTTPS origin in `FRONTEND_URL`. Frontend and API custom domains on the same site. Verify secure HTTP-only cookies and refresh rotation after a reload |
| Runtime and secrets | Node.js 20 or later matching CI. Separate strong JWT secrets. No database, Gemini, or JWT secrets in frontend environment variables |
| Upload durability | Persistent volume mounted at `uploads` relative to the Render backend working directory. Verify an authorized read after a restart |
| Realtime | Frontend uses the API origin in `VITE_SOCKET_URL`. Test two authenticated clients and keep the initial service single-instance until a shared adapter is configured |
| Operations | Bootstrap the first administrator privately. Review the approval state of PR #1 and the current CI checks. If using automatic provider deployments, ensure the selected deployment branch and approval settings match the intended rollout |

`GEMINI_API_KEY` is optional. Leave it empty for the excerpt fallback. The `SMTP_*` variables are reserved and do not enable email by themselves.
