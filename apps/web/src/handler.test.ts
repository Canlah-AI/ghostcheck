/**
 * Tests for apps/web/src/handler.ts
 * fetch is fully mocked; no real network calls.
 */
import { describe, it, expect, vi } from "vitest";
import { handleRequest } from "./handler.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(path: string, method = "GET"): Request {
  return new Request(`https://worker.example.com${path}`, { method });
}

/** Build a mock fetchImpl that returns a fixed response for every call. */
function mockFetch(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): typeof fetch {
  return vi.fn().mockResolvedValue(
    new Response(body, { status, headers }),
  ) as unknown as typeof fetch;
}

/** Build a mock fetchImpl that throws a network error. */
function mockFetchError(message = "Network error"): typeof fetch {
  return vi.fn().mockRejectedValue(new Error(message)) as unknown as typeof fetch;
}

/** Build a mock fetchImpl that redirects once then returns a final response. */
function mockFetchRedirect(redirectTarget: string, finalStatus = 200, finalBody = ""): typeof fetch {
  let calls = 0;
  return vi.fn().mockImplementation((_url: string, opts: RequestInit) => {
    calls++;
    if (calls === 1) {
      // First call: return a 301 redirect.
      return Promise.resolve(
        new Response(null, {
          status: 301,
          headers: { location: redirectTarget },
        }),
      );
    }
    // Second call: final response.
    return Promise.resolve(new Response(finalBody, { status: finalStatus }));
  }) as unknown as typeof fetch;
}

// ---------------------------------------------------------------------------
// GET / → HTML page
// ---------------------------------------------------------------------------

describe("GET /", () => {
  it("returns text/html with status 200", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(makeRequest("/"), fetchImpl);
    expect(res.status).toBe(200);
    const ct = res.headers.get("content-type") ?? "";
    expect(ct).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("GhostCheck");
  });
});

// ---------------------------------------------------------------------------
// GET /api/check – validation
// ---------------------------------------------------------------------------

describe("GET /api/check – bad input", () => {
  it("returns 400 when url param is missing", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(makeRequest("/api/check"), fetchImpl);
    expect(res.status).toBe(400);
    const json = await res.json() as { error: string };
    expect(json.error).toMatch(/url/i);
  });

  it("returns 400 when url is not valid", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(makeRequest("/api/check?url=not-a-url"), fetchImpl);
    expect(res.status).toBe(400);
    const json = await res.json() as { error: string };
    expect(typeof json.error).toBe("string");
  });

  it("returns 400 for ftp:// scheme", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(makeRequest("/api/check?url=ftp://example.com"), fetchImpl);
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// GET /api/check – private / blocked hosts
// ---------------------------------------------------------------------------

describe("GET /api/check – SSRF protection", () => {
  it("returns 400 for 127.0.0.1 (loopback IPv4)", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(
      makeRequest("/api/check?url=http://127.0.0.1/"),
      fetchImpl,
    );
    expect(res.status).toBe(400);
    const json = await res.json() as { error: string };
    expect(json.error).toMatch(/blocked/i);
  });

  it("returns 400 for 192.168.1.1 (private range)", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(
      makeRequest("/api/check?url=http://192.168.1.1/"),
      fetchImpl,
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for localhost", async () => {
    const fetchImpl = mockFetch(200, "");
    const res = await handleRequest(
      makeRequest("/api/check?url=http://localhost/"),
      fetchImpl,
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when a redirect target resolves to 127.0.0.1", async () => {
    // First fetch returns 301 to a loopback address.
    const fetchImpl = mockFetchRedirect("http://127.0.0.1/robots.txt");
    const res = await handleRequest(
      makeRequest("/api/check?url=https://example.com/"),
      fetchImpl,
    );
    expect(res.status).toBe(400);
    const json = await res.json() as { error: string };
    expect(json.error).toMatch(/blocked/i);
  });
});

// ---------------------------------------------------------------------------
// GET /api/check – happy paths
// ---------------------------------------------------------------------------

describe("GET /api/check – normal responses", () => {
  it("returns JSON with verdict GHOST when GPTBot is blocked", async () => {
    const robotsBody =
      "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n";
    const fetchImpl = mockFetch(200, robotsBody, {
      "content-type": "text/plain",
    });
    const res = await handleRequest(
      makeRequest("/api/check?url=https://example.com/"),
      fetchImpl,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { ghost: boolean; verdict: string; crawlers: Array<{ userAgent: string; allowed: boolean }> };
    expect(json.ghost).toBe(true);
    expect(json.verdict).toBe("👻 GHOST");
    const gpt = json.crawlers.find((c) => c.userAgent === "GPTBot");
    expect(gpt?.allowed).toBe(false);
  });

  it("returns JSON with verdict VISIBLE when all crawlers are allowed", async () => {
    const fetchImpl = mockFetch(200, "User-agent: *\nAllow: /\n");
    const res = await handleRequest(
      makeRequest("/api/check?url=https://example.com/"),
      fetchImpl,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { ghost: boolean; verdict: string };
    expect(json.ghost).toBe(false);
    expect(json.verdict).toBe("✅ VISIBLE");
  });

  it("sets robotsTxtStatus='missing' and allows all when robots.txt returns 404", async () => {
    const fetchImpl = mockFetch(404, "Not Found");
    const res = await handleRequest(
      makeRequest("/api/check?url=https://example.com/"),
      fetchImpl,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { robotsTxtStatus: string; crawlers: Array<{ allowed: boolean }> };
    expect(json.robotsTxtStatus).toBe("missing");
    expect(json.crawlers.every((c) => c.allowed)).toBe(true);
  });

  it("sets robotsTxtStatus='error' and allows all on network error", async () => {
    const fetchImpl = mockFetchError("ECONNREFUSED");
    const res = await handleRequest(
      makeRequest("/api/check?url=https://example.com/"),
      fetchImpl,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { robotsTxtStatus: string; crawlers: Array<{ allowed: boolean }> };
    expect(json.robotsTxtStatus).toBe("error");
    expect(json.crawlers.every((c) => c.allowed)).toBe(true);
  });
});
