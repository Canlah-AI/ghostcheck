import { describe, it, expect } from "vitest";
import { parseRobotsTxt, isAllowed } from "./robots.js";

// ---------------------------------------------------------------------------
// parseRobotsTxt
// ---------------------------------------------------------------------------

describe("parseRobotsTxt", () => {
  it("parses an empty string into zero groups", () => {
    const doc = parseRobotsTxt("");
    expect(doc.groups).toHaveLength(0);
  });

  it("parses comments-only file into zero groups", () => {
    const doc = parseRobotsTxt("# This is a comment\n# Another comment");
    expect(doc.groups).toHaveLength(0);
  });

  it("parses a single group with Allow and Disallow", () => {
    const raw = `User-agent: GPTBot\nAllow: /public/\nDisallow: /private/`;
    const doc = parseRobotsTxt(raw);
    expect(doc.groups).toHaveLength(1);
    expect(doc.groups[0]?.userAgents).toEqual(["gptbot"]);
    expect(doc.groups[0]?.rules).toHaveLength(2);
  });

  it("strips inline comments", () => {
    const raw = `User-agent: * # everyone\nDisallow: /admin/ # block admin`;
    const doc = parseRobotsTxt(raw);
    expect(doc.groups[0]?.rules[0]?.path).toBe("/admin/");
  });

  it("handles multiple User-agent lines in one group", () => {
    const raw = `User-agent: GPTBot\nUser-agent: ChatGPT-User\nDisallow: /`;
    const doc = parseRobotsTxt(raw);
    expect(doc.groups).toHaveLength(1);
    expect(doc.groups[0]?.userAgents).toContain("gptbot");
    expect(doc.groups[0]?.userAgents).toContain("chatgpt-user");
  });

  it("splits multiple groups on blank lines", () => {
    const raw = `User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /`;
    const doc = parseRobotsTxt(raw);
    expect(doc.groups).toHaveLength(2);
  });

  it("stores the raw text on the document", () => {
    const raw = "User-agent: *\nDisallow: /";
    const doc = parseRobotsTxt(raw);
    expect(doc.raw).toBe(raw);
  });

  it("handles Windows-style CRLF line endings", () => {
    const raw = "User-agent: GPTBot\r\nDisallow: /\r\n";
    const doc = parseRobotsTxt(raw);
    expect(doc.groups).toHaveLength(1);
    expect(doc.groups[0]?.rules[0]?.path).toBe("/");
  });

  it("handles UTF-8 paths", () => {
    const raw = "User-agent: GPTBot\nDisallow: /ünïcödé/";
    const doc = parseRobotsTxt(raw);
    expect(doc.groups[0]?.rules[0]?.path).toBe("/ünïcödé/");
  });
});

// ---------------------------------------------------------------------------
// isAllowed – basic allow / disallow
// ---------------------------------------------------------------------------

describe("isAllowed – basic rules", () => {
  it("allows everything when doc has no groups", () => {
    const doc = parseRobotsTxt("");
    const v = isAllowed(doc, "GPTBot", "/");
    expect(v.allowed).toBe(true);
    expect(v.matchedRule).toBeNull();
  });

  it("blocks when Disallow: / is set for GPTBot", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /");
    const v = isAllowed(doc, "GPTBot", "/");
    expect(v.allowed).toBe(false);
    expect(v.matchedRule).toContain("Disallow: /");
  });

  it("allows when only Allow: / is set", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nAllow: /");
    const v = isAllowed(doc, "GPTBot", "/");
    expect(v.allowed).toBe(true);
  });

  it("allows a path not covered by any rule", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /private/");
    const v = isAllowed(doc, "GPTBot", "/public/page");
    expect(v.allowed).toBe(true);
  });

  it("blocks a path that matches a Disallow prefix", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /private/");
    const v = isAllowed(doc, "GPTBot", "/private/secret");
    expect(v.allowed).toBe(false);
  });

  it("treats Disallow with empty value as allow-all", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: ");
    const v = isAllowed(doc, "GPTBot", "/");
    expect(v.allowed).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isAllowed – longest-path wins
// ---------------------------------------------------------------------------

describe("isAllowed – longest-path wins (RFC 9309)", () => {
  it("longer Allow overrides shorter Disallow", () => {
    const raw = `User-agent: GPTBot\nDisallow: /api/\nAllow: /api/public/`;
    const doc = parseRobotsTxt(raw);
    expect(isAllowed(doc, "GPTBot", "/api/public/data").allowed).toBe(true);
  });

  it("longer Disallow overrides shorter Allow", () => {
    const raw = `User-agent: GPTBot\nAllow: /\nDisallow: /secret/area/`;
    const doc = parseRobotsTxt(raw);
    expect(isAllowed(doc, "GPTBot", "/secret/area/").allowed).toBe(false);
  });

  it("declaration order does not change outcome (disallow first, allow second)", () => {
    const raw = `User-agent: GPTBot\nDisallow: /api/public/\nAllow: /api/public/`;
    const doc = parseRobotsTxt(raw);
    // Same length → Allow wins
    expect(isAllowed(doc, "GPTBot", "/api/public/").allowed).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isAllowed – Allow wins on tie
// ---------------------------------------------------------------------------

describe("isAllowed – Allow wins tie (RFC 9309 §2.2.2)", () => {
  it("Allow beats Disallow at equal path length", () => {
    const raw = `User-agent: *\nDisallow: /page\nAllow: /page`;
    const doc = parseRobotsTxt(raw);
    expect(isAllowed(doc, "GPTBot", "/page").allowed).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isAllowed – case-insensitive UA matching
// ---------------------------------------------------------------------------

describe("isAllowed – case-insensitive user-agent", () => {
  const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /");

  it("matches uppercase UA", () => {
    expect(isAllowed(doc, "GPTBOT", "/").allowed).toBe(false);
  });

  it("matches lowercase UA", () => {
    expect(isAllowed(doc, "gptbot", "/").allowed).toBe(false);
  });

  it("matches mixed-case UA", () => {
    expect(isAllowed(doc, "GpTbOt", "/").allowed).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isAllowed – wildcard * fallback
// ---------------------------------------------------------------------------

describe("isAllowed – wildcard * fallback", () => {
  it("falls back to * when specific UA has no group", () => {
    const doc = parseRobotsTxt("User-agent: *\nDisallow: /");
    expect(isAllowed(doc, "GPTBot", "/").allowed).toBe(false);
  });

  it("specific UA group takes precedence over *", () => {
    const raw = `User-agent: GPTBot\nAllow: /\n\nUser-agent: *\nDisallow: /`;
    const doc = parseRobotsTxt(raw);
    expect(isAllowed(doc, "GPTBot", "/").allowed).toBe(true);
  });

  it("allows when no group exists and no * group exists", () => {
    const doc = parseRobotsTxt("User-agent: OtherBot\nDisallow: /");
    expect(isAllowed(doc, "GPTBot", "/").allowed).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// matchedRule is a substring of raw
// ---------------------------------------------------------------------------

describe("isAllowed – matchedRule round-trip evidence", () => {
  it("matchedRule is a substring of the original raw text", () => {
    const raw = "User-agent: GPTBot\nDisallow: /private/";
    const doc = parseRobotsTxt(raw);
    const v = isAllowed(doc, "GPTBot", "/private/page");
    expect(v.matchedRule).not.toBeNull();
    expect(raw).toContain(v.matchedRule!);
  });

  it("matchedRule is null when default allow applies", () => {
    const doc = parseRobotsTxt("");
    const v = isAllowed(doc, "GPTBot", "/");
    expect(v.matchedRule).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Wildcard * in path patterns
// ---------------------------------------------------------------------------

describe("isAllowed – path wildcard *", () => {
  it("matches wildcard in path", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /api/*.json");
    expect(isAllowed(doc, "GPTBot", "/api/data.json").allowed).toBe(false);
  });

  it("$ anchor requires exact end", () => {
    const doc = parseRobotsTxt("User-agent: GPTBot\nDisallow: /page$");
    expect(isAllowed(doc, "GPTBot", "/page").allowed).toBe(false);
    expect(isAllowed(doc, "GPTBot", "/page/extra").allowed).toBe(true);
  });
});
