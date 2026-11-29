/**
 * Pure evaluation function shared by the CLI and the Cloudflare Worker.
 * No network access, no DOM, no Node imports.
 */

import { parseRobotsTxt, isAllowed } from "./parsers/robots.js";
import { AI_CRAWLERS } from "./crawlers.js";

/** Per-crawler result row. */
export interface CrawlerRow {
  userAgent: string;
  name: string;
  docUrl: string;
  allowed: boolean;
  matchedRule: string | null;
}

/** JSON shape returned by /api/check and by the CLI --json flag. */
export interface CheckOutput {
  url: string;
  robotsTxtUrl: string;
  robotsTxtStatus: number | "missing" | "error";
  crawlers: CrawlerRow[];
  ghost: boolean;
  verdict: "👻 GHOST" | "✅ VISIBLE";
}

/**
 * Evaluate robots.txt for all tracked AI crawlers.
 *
 * @param robotsTxtBody  Raw text of robots.txt, or null when unavailable.
 * @param robotsTxtStatus  HTTP status, "missing" (404), or "error" (fetch failure).
 * @param url            Normalized origin of the target site.
 * @param robotsTxtUrl   Full URL of the robots.txt resource that was fetched.
 */
export function evaluateRobots(
  robotsTxtBody: string | null,
  robotsTxtStatus: number | "missing" | "error",
  url: string,
  robotsTxtUrl: string,
): CheckOutput {
  // When robots.txt is absent or unreadable, treat as empty → all allowed.
  const doc = parseRobotsTxt(robotsTxtBody ?? "");

  const crawlers: CrawlerRow[] = AI_CRAWLERS.map((crawler) => {
    const verdict = isAllowed(doc, crawler.userAgent, "/");
    return {
      userAgent: crawler.userAgent,
      name: crawler.name,
      docUrl: crawler.docUrl,
      allowed: verdict.allowed,
      matchedRule: verdict.matchedRule,
    };
  });

  const ghost = crawlers.some((c) => !c.allowed);
  const verdict: "👻 GHOST" | "✅ VISIBLE" = ghost ? "👻 GHOST" : "✅ VISIBLE";

  return {
    url,
    robotsTxtUrl,
    robotsTxtStatus,
    crawlers,
    ghost,
    verdict,
  };
}
