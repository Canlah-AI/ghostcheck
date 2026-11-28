/**
 * Core shared types for GhostCheck / Site Séance.
 * Pure data – no network, no DOM.
 */

/** Raw result from fetching a single URL resource. */
export interface FetchResult {
  /** HTTP status, or null if the fetch failed / timed out. */
  status: number | null;
  /** Raw text body, or null on failure / 404. */
  body: string | null;
  /** Final URL after any redirects. */
  finalUrl: string;
}

/** All inputs a check function may read. */
export interface SiteInputs {
  /** Normalized origin (scheme + host, no trailing slash). */
  url: string;
  homepageHtml: FetchResult;
  robotsTxt: FetchResult;
  llmsTxt: FetchResult;
  sitemapXml: FetchResult;
}

/** A single piece of raw evidence linking a finding to its source. */
export interface Evidence {
  label: string;
  excerpt: string;
  sourceUrl: string;
}

/** Result produced by one check function. */
export interface CheckResult {
  id: string;
  label: string;
  passed: boolean;
  score: number;
  weight: number;
  evidence: Evidence[];
}

/** Aggregated Haunting Score (0–100). */
export interface HauntingScore {
  total: number;
  maxPossible: number;
  breakdown: CheckResult[];
}

/** Signature every check module exports. */
export type CheckFn = (inputs: SiteInputs) => CheckResult;

/** An AI crawler tracked by GhostCheck. */
export interface AiCrawler {
  /** Token matched against User-agent lines in robots.txt. */
  userAgent: string;
  /** Human-readable display name. */
  name: string;
  /** Link to the operator's public documentation. */
  docUrl: string;
}
