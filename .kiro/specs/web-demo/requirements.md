# Requirements: Web Demo (minimal)

## Introduction
A one-page web version of the existing CLI slice of Site Séance. The visitor pastes a URL and sees, for OpenAI's three crawlers (GPTBot, ChatGPT-User, OAI-SearchBot), whether the site's `robots.txt` allows them to fetch `/`. It runs as a single Cloudflare Worker on the free `workers.dev` plan. It needs no API key, no sign-in, no database and stores nothing.

Out of scope for this spec: llms.txt, schema, the Haunting Score, AI Séance, Haunted UI animations, custom domain, analytics.

## Requirements

### Requirement 1: One page
**User story:** As a site owner, I want to paste my URL on a web page and get the answer there, so that I do not need to install a CLI.

#### Acceptance criteria
1. WHEN a visitor opens `/` THEN the Worker SHALL return one self-contained HTML page (inline CSS and JS, no external scripts or fonts) with a URL input and a Check button.
2. WHEN the visitor submits a URL THEN the page SHALL call `GET /api/check?url=<url>` and render exactly three rows: GPTBot, ChatGPT-User, OAI-SearchBot.
3. Each row SHALL show ALLOWED or BLOCKED and the exact robots.txt rule line that decided it, or "no matching rule (default allow)".
4. The page SHALL show the robots.txt URL and HTTP status it read, and an overall verdict: `👻 GHOST` if any of the three is blocked from `/`, otherwise `✅ VISIBLE`.
5. Each crawler name SHALL link to OpenAI's documentation (https://platform.openai.com/docs/bots).
6. IF the API returns an error THEN the page SHALL show the error message in plain language and no rows.

### Requirement 2: Check API
**User story:** As a developer, I want a JSON endpoint with the same result as `ghostcheck --json`, so that the web page and CLI agree.

#### Acceptance criteria
1. `GET /api/check?url=<url>` SHALL return JSON with `url`, `robotsTxtUrl`, `robotsTxtStatus`, `crawlers[]` (`userAgent`, `docUrl`, `allowed`, `matchedRule`), `ghost` and `verdict`.
2. The decision logic SHALL be the existing `parseRobotsTxt` / `isAllowed` / `AI_CRAWLERS` from `packages/core`, through one shared pure function that both the CLI and the Worker call. The Worker SHALL NOT re-implement the matcher.
3. WHEN robots.txt returns 404 THEN `robotsTxtStatus` SHALL be `"missing"` and all three crawlers SHALL be allowed.
4. WHEN the robots.txt fetch fails or times out THEN `robotsTxtStatus` SHALL be `"error"` and all three crawlers SHALL be reported allowed with `matchedRule: null`, same as the CLI.
5. IF `url` is missing or not a valid `http`/`https` URL THEN the API SHALL return HTTP 400 with `{ "error": "<plain message>" }`.

### Requirement 3: Safe fetching
1. The Worker SHALL fetch only `<origin>/robots.txt` of the submitted URL, with GET, an 8-second timeout, a 2 MB body cap and at most 3 redirects.
2. IF the host is `localhost`, ends in `.local` or `.internal`, or is an IP literal in a private, loopback, link-local, CGNAT, cloud-metadata or unspecified range THEN the API SHALL refuse with HTTP 400. The same rule SHALL apply to every redirect target.
3. The Worker SHALL send a `User-Agent` that names GhostCheck and links to the repository.
4. The Worker SHALL NOT log, store or forward submitted URLs or fetched content.

### Requirement 4: Repo hygiene
1. No API keys, tokens or account IDs SHALL be committed. `wrangler.toml` SHALL contain only the Worker name, entry point and compatibility date.
2. Unit tests SHALL cover the shared pure function, the API handler (with `fetch` mocked: 200, 404, network error, bad URL, private host, redirect to private host) and the HTML page (three rows rendered from a sample response).
3. `npm test` at the repo root SHALL run the core and web tests, and all SHALL pass before pushing to `main`.
