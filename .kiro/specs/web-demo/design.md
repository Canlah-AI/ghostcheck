# Design: Web Demo (minimal)

## Overview

A single Cloudflare Worker (`apps/web`) that serves a self-contained HTML page and a JSON check API. The page lets a visitor paste a URL and see whether the site's `robots.txt` allows the three tracked OpenAI crawlers to fetch `/`. All decision logic lives in `packages/core` and is shared with the existing CLI.

## Architecture

```
Browser
  │  GET /             → Worker serves HTML page (inline CSS + JS)
  │  GET /api/check?url=…  → Worker fetches <origin>/robots.txt, calls evaluateRobots(), returns JSON
  │
apps/web/src/
  worker.ts   – Cloudflare Worker entry (routes /  and /api/check)
  handler.ts  – exported handleRequest(request, fetchImpl) – testable, no side-effects
  page.ts     – HTML string + renderResult(json) pure function

packages/core/src/
  check.ts    – evaluateRobots() pure function (new)
  ssrf.ts     – isBlockedHost(hostname) pure, runtime-agnostic (new)
  index.ts    – re-exports both
```

The Worker never stores or logs URLs. All SSRF protection uses `isBlockedHost` on the initially parsed hostname and on every redirect target.

## Components and Interfaces

### `packages/core/src/check.ts`

```ts
export interface CheckOutput {
  url: string;
  robotsTxtUrl: string;
  robotsTxtStatus: number | "missing" | "error";
  crawlers: Array<{
    userAgent: string;
    name: string;
    docUrl: string;
    allowed: boolean;
    matchedRule: string | null;
  }>;
  ghost: boolean;
  verdict: "👻 GHOST" | "✅ VISIBLE";
}

export function evaluateRobots(
  robotsTxtBody: string | null,
  robotsTxtStatus: number | "missing" | "error",
  url: string,
  robotsTxtUrl: string
): CheckOutput
```

### `packages/core/src/ssrf.ts`

```ts
export function isBlockedHost(hostname: string): boolean
```

Covers: IPv4 private/loopback/link-local/CGNAT/metadata/unspecified, IPv6 loopback/ULA/link-local/mapped-private, `localhost`, `*.local`, `*.internal`. No Node imports.

### `apps/web/src/handler.ts`

```ts
export async function handleRequest(
  request: Request,
  fetchImpl: typeof fetch
): Promise<Response>
```

Routes:
- `GET /` → `page.ts` HTML, `Content-Type: text/html; charset=utf-8`
- `GET /api/check?url=…` → validates URL, runs SSRF check, fetches robots.txt (manual redirects, max 3, re-checks SSRF on each hop, 8 s timeout, 2 MB cap), calls `evaluateRobots`, returns JSON
- anything else → 404

### `apps/web/src/page.ts`

```ts
export const PAGE_HTML: string   // full self-contained HTML document
export function renderResult(json: CheckOutput): string  // returns HTML fragment string
```

`renderResult` escapes all HTML. It is called in tests and also inlined into the page's `<script>` block (duplicated minimal code).

## Data Models

`CheckOutput` (defined above) is the single data shape crossing the Worker boundary. It is a strict subset of the existing CLI `CliOutput` interface and is JSON-serializable.

## Error Handling

| Condition | Response |
|---|---|
| Missing or invalid `url` param | HTTP 400 `{"error":"…"}` |
| Non-http/https scheme | HTTP 400 |
| `isBlockedHost` → true (initial or redirect) | HTTP 400 |
| robots.txt fetch network error / timeout | `robotsTxtStatus: "error"`, all allowed, HTTP 200 |
| robots.txt 404 | `robotsTxtStatus: "missing"`, all allowed, HTTP 200 |
| >3 redirects | treat as network error, `robotsTxtStatus: "error"` |

The page shows any HTTP 4xx/5xx error body `error` field in plain text; no rows are rendered.

## Testing Strategy

- `packages/core/src/check.test.ts` – unit tests for `evaluateRobots` (200 body, 404→missing, null body→error, ghost vs visible verdict).
- `packages/core/src/ssrf.test.ts` – unit tests for `isBlockedHost` covering all blocked ranges and allowed public hosts.
- `apps/web/src/handler.test.ts` – handler tests with mock `fetchImpl`: 200 Disallow GPTBot, 404, network error, bad URL→400, private host→400, redirect to 127.0.0.1→400, `GET /` returns HTML.
- `apps/web/src/page.test.ts` – `renderResult` produces three rows with correct names and status text.
