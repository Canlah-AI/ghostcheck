# Tasks: Web Demo (minimal)

## Task 1 – `evaluateRobots` pure function
- [x] Create `packages/core/src/check.ts` exporting `CheckOutput` type and `evaluateRobots(robotsTxtBody, robotsTxtStatus, url, robotsTxtUrl)`.
- [x] Export `evaluateRobots` and `CheckOutput` from `packages/core/src/index.ts`.
- [x] Refactor `packages/core/src/cli.ts` to call `evaluateRobots` instead of inline logic (keep output and exit codes unchanged).
- [x] Add `packages/core/src/check.test.ts` covering: 200 body with Disallow, 404→missing/allowed, null body→error/allowed, ghost vs visible verdict.

_Requirements: 2.1, 2.2, 2.3, 2.4, 4.2_

## Task 2 – `isBlockedHost` pure function
- [x] Create `packages/core/src/ssrf.ts` exporting `isBlockedHost(hostname: string): boolean`.
- [x] Cover: IPv4 private/loopback/link-local/CGNAT/metadata/unspecified, IPv6 loopback (`::1`), ULA (`fc00::/7`), link-local (`fe80::/10`), IPv4-mapped private (`::ffff:…`), `localhost`, `*.local`, `*.internal`.
- [x] No Node imports; pure and runtime-agnostic.
- [x] Export `isBlockedHost` from `packages/core/src/index.ts`.
- [x] Add `packages/core/src/ssrf.test.ts`.

_Requirements: 3.2, 4.2_

## Task 3 – `apps/web` package scaffold
- [x] Create `apps/web/package.json` with name `@ghostcheck/web`, scripts, and declared dependencies.
- [x] Create `apps/web/tsconfig.json`.
- [x] Create `apps/web/vitest.config.ts`.
- [x] Create `apps/web/wrangler.toml` (name, main, compatibility_date only — no account_id).

_Requirements: 4.1_

## Task 4 – Worker entry and handler
- [x] Create `apps/web/src/worker.ts` (default export `{ fetch }`).
- [x] Create `apps/web/src/handler.ts` exporting `handleRequest(request, fetchImpl)`: routes `GET /` and `GET /api/check`, SSRF guard on initial hostname and each redirect hop, 8 s timeout, 2 MB cap, max 3 redirects, correct `User-Agent` header, no URL logging.

_Requirements: 1.1, 2.1–2.5, 3.1–3.4_

## Task 5 – HTML page and `renderResult`
- [x] Create `apps/web/src/page.ts` exporting `PAGE_HTML` string and `renderResult(json)` pure function.
- [x] Dark Halloween look, inline CSS only, no external assets, accessible labels, mobile-friendly.
- [x] All HTML output from `renderResult` must be escaped.

_Requirements: 1.1–1.6_

## Task 6 – Web app tests
- [x] Create `apps/web/src/handler.test.ts`: mock fetchImpl covering 200/Disallow, 404, network error, bad URL→400, private host→400, redirect to 127.0.0.1→400, `GET /`→HTML.
- [x] Create `apps/web/src/page.test.ts`: `renderResult` produces three rows with correct names and ALLOWED/BLOCKED status.

_Requirements: 4.2_

## Task 7 – Root package.json wiring
- [x] Update root `package.json` `"test"` script to run both workspaces.
- [x] Add `"deploy:web"` script.

_Requirements: 4.3_
