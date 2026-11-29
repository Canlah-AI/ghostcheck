/**
 * Cloudflare Worker request handler.
 * Accepts a fetchImpl parameter so tests can inject a mock.
 * Does NOT log, store, or forward submitted URLs.
 */

import { evaluateRobots, isBlockedHost } from "@ghostcheck/core";

const USER_AGENT =
  "GhostCheck/0.1 (+https://github.com/Canlah-AI/ghostcheck)";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_REDIRECTS = 3;

function jsonError(message: string, status = 400): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/**
 * Fetch a single URL without following redirects, enforcing SSRF rules.
 * Returns the response or throws on network error.
 */
async function safeFetchOne(
  url: URL,
  fetchImpl: typeof fetch,
  controller: AbortController,
): Promise<Response> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError(`Unsupported protocol: ${url.protocol}`);
  }
  if (isBlockedHost(url.hostname)) {
    throw new SsrfError(`Blocked host: ${url.hostname}`);
  }
  return fetchImpl(url.toString(), {
    method: "GET",
    headers: { "User-Agent": USER_AGENT },
    signal: controller.signal,
    redirect: "manual",
  });
}

/**
 * Fetch a URL following redirects manually (max MAX_REDIRECTS hops),
 * checking SSRF on every hop, with a shared AbortController.
 * Returns { status, body } or throws SsrfError / NetworkError.
 */
async function fetchWithSsrfGuard(
  startUrl: URL,
  fetchImpl: typeof fetch,
): Promise<{ status: number; body: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = startUrl;
    let hops = 0;

    while (true) {
      const response = await safeFetchOne(currentUrl, fetchImpl, controller);

      // Follow 3xx redirects manually.
      if (
        response.status >= 300 &&
        response.status < 400 &&
        hops < MAX_REDIRECTS
      ) {
        const location = response.headers.get("location");
        if (!location) break; // No Location header; treat as final response.
        hops++;
        try {
          currentUrl = new URL(location, currentUrl.toString());
        } catch {
          break; // Malformed Location; treat as final response.
        }
        continue;
      }

      // We have a final response. Read the body.
      const reader = response.body?.getReader();
      if (!reader) return { status: response.status, body: null };

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BODY_BYTES) {
            reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }

      const safeBytes = Math.min(totalBytes, MAX_BODY_BYTES);
      const combined = new Uint8Array(safeBytes);
      let offset = 0;
      for (const chunk of chunks) {
        const slice = chunk.slice(0, safeBytes - offset);
        combined.set(slice, offset);
        offset += slice.byteLength;
        if (offset >= safeBytes) break;
      }

      return { status: response.status, body: new TextDecoder().decode(combined) };
    }

    // Fell through (too many redirects or no Location).
    return { status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

/**
 * Handle a single Worker request.
 *
 * @param request   The incoming Request.
 * @param fetchImpl Injectable fetch (use real `fetch` in production, mock in tests).
 */
export async function handleRequest(
  request: Request,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const url = new URL(request.url);

  // -------------------------------------------------------------------------
  // GET /  → HTML page
  // -------------------------------------------------------------------------
  if (url.pathname === "/" && request.method === "GET") {
    const { PAGE_HTML } = await import("./page.js");
    return new Response(PAGE_HTML, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  // -------------------------------------------------------------------------
  // GET /api/check?url=…
  // -------------------------------------------------------------------------
  if (url.pathname === "/api/check" && request.method === "GET") {
    const rawParam = url.searchParams.get("url");

    if (!rawParam) {
      return jsonError("Missing required query parameter: url");
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(rawParam);
    } catch {
      return jsonError(`"${rawParam}" is not a valid URL`);
    }

    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
      return jsonError("Only http and https URLs are supported");
    }

    // SSRF guard on the initial host.
    if (isBlockedHost(targetUrl.hostname)) {
      return jsonError(`Blocked: host "${targetUrl.hostname}" is not allowed`);
    }

    const origin = targetUrl.origin;
    const robotsUrl = new URL("/robots.txt", origin);

    let robotsTxtBody: string | null = null;
    let robotsTxtStatus: number | "missing" | "error" = "error";

    try {
      const result = await fetchWithSsrfGuard(robotsUrl, fetchImpl);
      if (result.status === 0) {
        // Redirect loop or no Location.
        robotsTxtStatus = "error";
      } else {
        robotsTxtStatus = result.status === 404 ? "missing" : result.status;
        if (result.status !== 404) {
          robotsTxtBody = result.body;
        }
      }
    } catch (err) {
      if (err instanceof SsrfError) {
        return jsonError(`Blocked: ${err.message}`);
      }
      // Network error / timeout.
      robotsTxtStatus = "error";
    }

    const output = evaluateRobots(
      robotsTxtBody,
      robotsTxtStatus,
      origin,
      robotsUrl.toString(),
    );

    return new Response(JSON.stringify(output), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  // -------------------------------------------------------------------------
  // Everything else → 404
  // -------------------------------------------------------------------------
  return new Response("Not found", { status: 404 });
}
