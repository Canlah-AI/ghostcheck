#!/usr/bin/env node
/**
 * GhostCheck CLI
 *
 * Usage:
 *   npx tsx packages/core/src/cli.ts <url> [--json]
 *   npm run ghostcheck -- <url> [--json]
 *
 * Fetches <origin>/robots.txt and checks whether each of the three tracked
 * AI crawlers is allowed to access "/".
 *
 * Exit codes:
 *   0  Normal result (GHOST or VISIBLE)
 *   2  Usage error or unrecoverable network/input error
 */

import { parseRobotsTxt, isAllowed } from "./parsers/robots.js";
import { AI_CRAWLERS } from "./crawlers.js";
import type { RobotsVerdict } from "./parsers/robots.js";
import type { AiCrawler } from "./types.js";
import { createConnection } from "net";
import dns from "dns/promises";

// ---------------------------------------------------------------------------
// SSRF guard
// ---------------------------------------------------------------------------

/**
 * Returns true if the IPv4 address falls in a private / reserved range.
 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return false;
  }
  const [a, b, c] = parts as [number, number, number, number];
  return (
    a === 10 ||                                        // 10.0.0.0/8
    (a === 172 && b >= 16 && b <= 31) ||               // 172.16.0.0/12
    (a === 192 && b === 168) ||                        // 192.168.0.0/16
    a === 127 ||                                       // loopback
    (a === 169 && b === 254) ||                        // link-local
    (a === 100 && b >= 64 && b <= 127) ||              // CGNAT 100.64.0.0/10
    (a === 169 && b === 254 && c === 169) ||            // 169.254.169.254 metadata
    (a === 0) ||                                       // 0.0.0.0/8
    (a === 255)                                        // broadcast
  );
}

/**
 * Returns true if the IPv6 address falls in a private / reserved range.
 * Checks loopback (::1) and ULA (fc00::/7) and link-local (fe80::/10).
 */
function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
  if (lower === "::1") return true; // loopback
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA
  if (lower.startsWith("fe8") || lower.startsWith("fe9") ||
      lower.startsWith("fea") || lower.startsWith("feb")) return true; // link-local fe80::/10
  return false;
}

/**
 * Throws if the hostname resolves to a private/loopback/link-local address.
 */
async function assertPublicHost(hostname: string): Promise<void> {
  let addresses: string[];
  try {
    const result = await dns.lookup(hostname, { all: true });
    addresses = result.map((r) => r.address);
  } catch {
    // DNS failure – let the fetch attempt fail naturally.
    return;
  }

  for (const addr of addresses) {
    if (addr.includes(":")) {
      if (isPrivateIPv6(addr)) {
        throw new SsrfError(`Blocked: ${hostname} resolves to private IPv6 ${addr}`);
      }
    } else {
      if (isPrivateIPv4(addr)) {
        throw new SsrfError(`Blocked: ${hostname} resolves to private IPv4 ${addr}`);
      }
    }
  }
}

class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB

async function fetchWithGuards(url: URL): Promise<{ status: number; body: string | null }> {
  // Only http/https.
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError(`Unsupported protocol: ${url.protocol}`);
  }

  await assertPublicHost(url.hostname);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
    });
  } finally {
    clearTimeout(timer);
  }

  // Read up to MAX_BODY_BYTES.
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

  const combined = new Uint8Array(totalBytes > MAX_BODY_BYTES ? MAX_BODY_BYTES : totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const body = new TextDecoder().decode(combined);
  return { status: response.status, body };
}

// ---------------------------------------------------------------------------
// Main logic
// ---------------------------------------------------------------------------

interface CrawlerResult {
  crawler: AiCrawler;
  verdict: RobotsVerdict;
}

interface CliOutput {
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

async function run(): Promise<void> {
  const args = process.argv.slice(2);
  const jsonFlag = args.includes("--json");
  const positional = args.filter((a) => !a.startsWith("--"));

  if (positional.length === 0) {
    console.error("Usage: ghostcheck <url> [--json]");
    process.exit(2);
  }

  const rawUrl = positional[0]!;

  let targetUrl: URL;
  try {
    targetUrl = new URL(rawUrl);
  } catch {
    console.error(`Error: "${rawUrl}" is not a valid URL.`);
    process.exit(2);
  }

  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    console.error(`Error: Only http and https URLs are supported.`);
    process.exit(2);
  }

  const origin = targetUrl.origin; // scheme + host + optional port
  const robotsUrl = new URL("/robots.txt", origin);

  let robotsTxtBody: string | null = null;
  let robotsTxtStatus: number | "missing" | "error" = "error";

  try {
    const result = await fetchWithGuards(robotsUrl);
    robotsTxtStatus = result.status === 404 ? "missing" : result.status;
    if (result.status !== 404) {
      robotsTxtBody = result.body;
    }
  } catch (err) {
    if (err instanceof SsrfError) {
      console.error(`Security error: ${err.message}`);
      process.exit(2);
    }
    // Network error – treat as missing (conservative: allow).
    robotsTxtStatus = "error";
  }

  // Parse the robots.txt (empty string = all allowed, matches 404 behaviour).
  const doc = parseRobotsTxt(robotsTxtBody ?? "");

  const crawlerResults: CrawlerResult[] = AI_CRAWLERS.map((crawler) => ({
    crawler,
    verdict: isAllowed(doc, crawler.userAgent, "/"),
  }));

  // Ghost if any crawler is blocked from "/".
  const anyBlocked = crawlerResults.some((r) => !r.verdict.allowed);
  const verdictLabel: "👻 GHOST" | "✅ VISIBLE" = anyBlocked ? "👻 GHOST" : "✅ VISIBLE";

  const output: CliOutput = {
    url: origin,
    robotsTxtUrl: robotsUrl.toString(),
    robotsTxtStatus,
    crawlers: crawlerResults.map(({ crawler, verdict }) => ({
      userAgent: crawler.userAgent,
      name: crawler.name,
      docUrl: crawler.docUrl,
      allowed: verdict.allowed,
      matchedRule: verdict.matchedRule,
    })),
    ghost: anyBlocked,
    verdict: verdictLabel,
  };

  if (jsonFlag) {
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  // Human-readable output.
  console.log(`\nGhostCheck — ${origin}`);
  console.log(`robots.txt: ${robotsUrl} (status: ${robotsTxtStatus})\n`);

  for (const { crawler, verdict } of crawlerResults) {
    const statusIcon = verdict.allowed ? "✅ ALLOWED" : "🚫 BLOCKED";
    const rule = verdict.matchedRule ? `  ↳ rule: "${verdict.matchedRule}"` : "";
    console.log(`  ${crawler.userAgent.padEnd(18)} ${statusIcon}${rule ? "\n" + rule : ""}`);
  }

  console.log(`\n${verdictLabel}\n`);
}

run().catch((err: unknown) => {
  console.error("Unexpected error:", err instanceof Error ? err.message : String(err));
  process.exit(2);
});
