# CampusConnect project status

Mocha Stages 1–4 are in draft PR #1 on `campusconnect-dashboard-improvements`. The release candidate is intended for review and an approved staging rollout. Production rollout requires deployment approval and environment verification.

## Release candidate

- Mocha dark and light modes are available across the public pages and the student, faculty, and administrator workspaces.
- The browser suite covers cross-role complaint and event workflows, attendance recording, analytics error recovery, session reload, authorized real-time messages and attachment downloads, keyboard navigation, and reduced motion.
- The event workflow uses isolated browser sessions and named steps for creation, approval, registration, and redemption. The previous run hit the overall test timeout while Playwright was waiting to click the validation button. That run did not establish an API error.
- No database schema, permission model, or deployment provider was changed during the Mocha verification pass.

## Verified in the release candidate

Both production builds passed. The local suites passed 2 frontend tests, 14 backend tests, and 10 Playwright tests against the built app. Five additional event workflow runs passed without changing the timeout. Chromium checks covered 120 page, viewport, and theme combinations with no detected axe violations, horizontal page overflow, or uncaught page errors.

The production startup guard rejected the seeded demo database when demo mode was off. The npm runtime-dependency audit reported zero known vulnerabilities for both packages at the time of review.

## Review artifacts

- [Release screenshots](docs/screenshots/release/README.md)
- [Verification and accessibility findings](docs/testing-and-erd.md#3-release-verification)
- [System architecture](docs/architecture.md)
- [Deployment requirements and staging gates](docs/deployment.md#release-gates)

## Remaining release gates

- Review draft PR #1 and its checks, then approve merging and any staging or production rollout separately.
- Configure the actual frontend and API HTTPS origins, Neon connection, JWT secrets, persistent attachment storage, and the initial administrator. Verify the real deployment’s secure cookies, Socket.IO, backups, and attachment persistence before public use.
- Complete screen-reader testing with a spoken assistive-technology session. Current evidence includes browser accessibility trees, axe, keyboard tests, and targeted manual contrast measurements.
- Live Gemini and password-reset email delivery are deferred. CampusAI can show authorized source excerpts and hosted password recovery directs users to an administrator.
