/**
 * Tests for apps/web/src/page.ts
 * Verifies renderResult output for a sample CheckOutput.
 */
import { describe, it, expect } from "vitest";
import { renderResult } from "./page.js";
import type { CheckOutput } from "@ghostcheck/core";

const SAMPLE: CheckOutput = {
  url: "https://example.com",
  robotsTxtUrl: "https://example.com/robots.txt",
  robotsTxtStatus: 200,
  crawlers: [
    {
      userAgent: "GPTBot",
      name: "GPTBot",
      docUrl: "https://platform.openai.com/docs/bots",
      allowed: false,
      matchedRule: "Disallow: /",
    },
    {
      userAgent: "ChatGPT-User",
      name: "ChatGPT-User",
      docUrl: "https://platform.openai.com/docs/bots",
      allowed: true,
      matchedRule: null,
    },
    {
      userAgent: "OAI-SearchBot",
      name: "OAI-SearchBot",
      docUrl: "https://platform.openai.com/docs/bots",
      allowed: true,
      matchedRule: null,
    },
  ],
  ghost: true,
  verdict: "👻 GHOST",
};

describe("renderResult", () => {
  it("produces three rows", () => {
    const html = renderResult(SAMPLE);
    // Count <tr> elements in tbody (each crawler gets one row)
    const trMatches = html.match(/<tr>/g);
    // There should be at least 3 (one per crawler); there's also a thead tr but we look for td rows
    const tdRowMatches = html.match(/<tr>\s*<td/g);
    expect(tdRowMatches).toHaveLength(3);
  });

  it("includes the name of each crawler", () => {
    const html = renderResult(SAMPLE);
    expect(html).toContain("GPTBot");
    expect(html).toContain("ChatGPT-User");
    expect(html).toContain("OAI-SearchBot");
  });

  it("shows BLOCKED for GPTBot", () => {
    const html = renderResult(SAMPLE);
    // GPTBot row comes before the BLOCKED text
    const gptIdx = html.indexOf("GPTBot");
    const blockedIdx = html.indexOf("BLOCKED", gptIdx);
    expect(blockedIdx).toBeGreaterThan(gptIdx);
  });

  it("shows ALLOWED for ChatGPT-User", () => {
    const html = renderResult(SAMPLE);
    const chatIdx = html.indexOf("ChatGPT-User");
    const allowedIdx = html.indexOf("ALLOWED", chatIdx);
    expect(allowedIdx).toBeGreaterThan(chatIdx);
  });

  it("shows ALLOWED for OAI-SearchBot", () => {
    const html = renderResult(SAMPLE);
    const oaiIdx = html.indexOf("OAI-SearchBot");
    const allowedIdx = html.indexOf("ALLOWED", oaiIdx);
    expect(allowedIdx).toBeGreaterThan(oaiIdx);
  });

  it("includes the robotsTxtUrl", () => {
    const html = renderResult(SAMPLE);
    expect(html).toContain("https://example.com/robots.txt");
  });

  it("shows the matched rule text for GPTBot", () => {
    const html = renderResult(SAMPLE);
    expect(html).toContain("Disallow: /");
  });

  it("shows 'no matching rule (default allow)' for unmatched crawlers", () => {
    const html = renderResult(SAMPLE);
    expect(html).toContain("no matching rule (default allow)");
  });

  it("returns empty string for null input", () => {
    expect(renderResult(null)).toBe("");
  });

  it("escapes HTML in matchedRule", () => {
    const evil: CheckOutput = {
      ...SAMPLE,
      crawlers: [
        {
          ...SAMPLE.crawlers[0]!,
          matchedRule: "<script>alert(1)</script>",
        },
        ...SAMPLE.crawlers.slice(1),
      ],
    };
    const html = renderResult(evil);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
