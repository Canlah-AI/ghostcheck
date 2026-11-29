import { describe, it, expect } from "vitest";
import { evaluateRobots } from "./check.js";

const ROBOTS_URL = "https://example.com/robots.txt";
const URL = "https://example.com";

describe("evaluateRobots", () => {
  it("returns VISIBLE when all crawlers are allowed", () => {
    const body = "User-agent: *\nAllow: /\n";
    const result = evaluateRobots(body, 200, URL, ROBOTS_URL);
    expect(result.verdict).toBe("✅ VISIBLE");
    expect(result.ghost).toBe(false);
    expect(result.crawlers).toHaveLength(3);
    expect(result.crawlers.every((c) => c.allowed)).toBe(true);
  });

  it("returns GHOST when GPTBot is blocked", () => {
    const body =
      "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n";
    const result = evaluateRobots(body, 200, URL, ROBOTS_URL);
    expect(result.verdict).toBe("👻 GHOST");
    expect(result.ghost).toBe(true);
    const gpt = result.crawlers.find((c) => c.userAgent === "GPTBot");
    expect(gpt?.allowed).toBe(false);
    expect(gpt?.matchedRule).toContain("Disallow");
  });

  it("sets robotsTxtStatus to 'missing' and allows all when status is 'missing'", () => {
    const result = evaluateRobots(null, "missing", URL, ROBOTS_URL);
    expect(result.robotsTxtStatus).toBe("missing");
    expect(result.crawlers.every((c) => c.allowed)).toBe(true);
    expect(result.verdict).toBe("✅ VISIBLE");
  });

  it("sets robotsTxtStatus to 'error' and allows all when status is 'error'", () => {
    const result = evaluateRobots(null, "error", URL, ROBOTS_URL);
    expect(result.robotsTxtStatus).toBe("error");
    expect(result.crawlers.every((c) => c.allowed)).toBe(true);
    expect(result.verdict).toBe("✅ VISIBLE");
  });

  it("propagates the numeric status when robots.txt is fetched successfully", () => {
    const result = evaluateRobots("", 200, URL, ROBOTS_URL);
    expect(result.robotsTxtStatus).toBe(200);
  });

  it("includes url and robotsTxtUrl in the output", () => {
    const result = evaluateRobots("", 200, URL, ROBOTS_URL);
    expect(result.url).toBe(URL);
    expect(result.robotsTxtUrl).toBe(ROBOTS_URL);
  });

  it("returns GHOST when any crawler is blocked (ChatGPT-User)", () => {
    const body =
      "User-agent: ChatGPT-User\nDisallow: /\n";
    const result = evaluateRobots(body, 200, URL, ROBOTS_URL);
    expect(result.ghost).toBe(true);
  });

  it("returns GHOST when OAI-SearchBot is blocked", () => {
    const body = "User-agent: OAI-SearchBot\nDisallow: /\n";
    const result = evaluateRobots(body, 200, URL, ROBOTS_URL);
    expect(result.ghost).toBe(true);
  });

  it("includes per-crawler matchedRule when no rule matches (default allow)", () => {
    const body = "User-agent: SomeOtherBot\nDisallow: /\n";
    const result = evaluateRobots(body, 200, URL, ROBOTS_URL);
    expect(result.crawlers.every((c) => c.allowed)).toBe(true);
    expect(result.crawlers.every((c) => c.matchedRule === null)).toBe(true);
  });
});
