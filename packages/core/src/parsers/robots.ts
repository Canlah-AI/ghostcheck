/**
 * robots.txt parser and matcher following RFC 9309.
 *
 * Key rules implemented:
 *  - User-agent group matching is case-insensitive.
 *  - Longest matching path rule wins.
 *  - On equal-length match, Allow beats Disallow.
 *  - If no specific UA group exists, fall back to the "*" group.
 *  - If no group matches at all, the path is allowed.
 *  - Empty / missing robots.txt → all paths allowed.
 */

export interface RobotsRule {
  /** "allow" | "disallow" */
  type: "allow" | "disallow";
  /** Raw path pattern from the file, e.g. "/api/" */
  path: string;
  /** Exact original line from the raw text (trimmed). */
  rawLine: string;
}

export interface RobotsGroup {
  /** Lower-cased user-agent tokens, e.g. ["gptbot", "*"]. */
  userAgents: string[];
  rules: RobotsRule[];
}

export interface RobotsTxtDocument {
  groups: RobotsGroup[];
  /** The original raw text (used for round-trip evidence). */
  raw: string;
}

export interface RobotsVerdict {
  allowed: boolean;
  /** Exact line from raw text, or null if decision is the default allow. */
  matchedRule: string | null;
  /** Lower-cased user-agent token that produced the match. */
  matchedGroup: string;
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

/**
 * Parse a robots.txt string into a structured document.
 * Lines that cannot be understood are silently skipped (RFC 9309 §2.2).
 */
export function parseRobotsTxt(raw: string): RobotsTxtDocument {
  const groups: RobotsGroup[] = [];
  let currentAgents: string[] = [];
  let currentRules: RobotsRule[] = [];
  let inGroup = false;

  const lines = raw.split(/\r?\n/);

  const flushGroup = (): void => {
    if (currentAgents.length > 0) {
      groups.push({ userAgents: currentAgents, rules: currentRules });
    }
    currentAgents = [];
    currentRules = [];
    inGroup = false;
  };

  for (const rawLine of lines) {
    // Strip inline comments and trim whitespace.
    const commentIdx = rawLine.indexOf("#");
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();

    if (line === "") {
      // A blank line ends the current group (RFC 9309 §2.1).
      flushGroup();
      continue;
    }

    const colonIdx = line.indexOf(":");
    if (colonIdx < 0) continue; // Malformed line; skip.

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === "user-agent") {
      if (inGroup) {
        // Starting a new UA without a blank line separator – flush first.
        // RFC 9309 §2.1: a new User-agent line after rules starts a new group.
        flushGroup();
      }
      currentAgents.push(value.toLowerCase());
      // We're in a header; don't set inGroup until we see a rule.
    } else if (field === "allow" || field === "disallow") {
      if (currentAgents.length === 0) continue; // Rule without an agent; skip.
      inGroup = true;
      currentRules.push({
        type: field,
        path: value,
        rawLine: line,
      });
    }
    // All other directives (Sitemap, Crawl-delay, …) are ignored here.
  }

  // Flush any trailing group.
  flushGroup();

  return { groups, raw };
}

// ---------------------------------------------------------------------------
// Matcher
// ---------------------------------------------------------------------------

/**
 * Decide whether `userAgent` is allowed to access `path` according to `doc`.
 *
 * RFC 9309 matching algorithm:
 *  1. Collect all groups whose User-agent lines match `userAgent`
 *     (case-insensitive) or "*".
 *  2. Among the matching groups, collect all rules whose path is a prefix of
 *     the request path (after URL-decoding for length comparison).
 *  3. The rule with the longest path pattern wins.
 *  4. If two rules have the same length, Allow wins.
 *  5. If no rule matches, the path is allowed.
 */
export function isAllowed(
  doc: RobotsTxtDocument,
  userAgent: string,
  path: string
): RobotsVerdict {
  const uaLower = userAgent.toLowerCase();

  // Collect the best-matching rule across all relevant groups.
  let bestAllowRule: RobotsRule | null = null;
  let bestDisallowRule: RobotsRule | null = null;
  let matchedGroupToken = "";

  // We want to prefer a specific UA match over "*"; we'll track both and pick.
  const specificGroups: RobotsGroup[] = [];
  const wildcardGroups: RobotsGroup[] = [];

  for (const group of doc.groups) {
    const hasSpecific = group.userAgents.includes(uaLower);
    const hasWildcard = group.userAgents.includes("*");
    if (hasSpecific) specificGroups.push(group);
    else if (hasWildcard) wildcardGroups.push(group);
  }

  // RFC 9309 §2.2.1: specific groups take precedence over "*".
  const relevantGroups = specificGroups.length > 0 ? specificGroups : wildcardGroups;
  const groupToken =
    specificGroups.length > 0 ? uaLower : wildcardGroups.length > 0 ? "*" : "";

  if (relevantGroups.length === 0) {
    return { allowed: true, matchedRule: null, matchedGroup: "" };
  }

  for (const group of relevantGroups) {
    for (const rule of group.rules) {
      if (!pathMatches(rule.path, path)) continue;

      // Compare length to find longest match.
      if (rule.type === "allow") {
        if (
          bestAllowRule === null ||
          rule.path.length > bestAllowRule.path.length
        ) {
          bestAllowRule = rule;
          matchedGroupToken = groupToken;
        }
      } else {
        if (
          bestDisallowRule === null ||
          rule.path.length > bestDisallowRule.path.length
        ) {
          bestDisallowRule = rule;
          matchedGroupToken = groupToken;
        }
      }
    }
  }

  // No rule matched → allowed.
  if (bestAllowRule === null && bestDisallowRule === null) {
    return { allowed: true, matchedRule: null, matchedGroup: groupToken };
  }

  // Determine winner.
  if (bestAllowRule !== null && bestDisallowRule !== null) {
    const allowLen = bestAllowRule.path.length;
    const disallowLen = bestDisallowRule.path.length;
    if (allowLen > disallowLen) {
      return { allowed: true, matchedRule: bestAllowRule.rawLine, matchedGroup: matchedGroupToken };
    } else if (disallowLen > allowLen) {
      return { allowed: false, matchedRule: bestDisallowRule.rawLine, matchedGroup: matchedGroupToken };
    } else {
      // Tie → Allow wins (RFC 9309 §2.2.2).
      return { allowed: true, matchedRule: bestAllowRule.rawLine, matchedGroup: matchedGroupToken };
    }
  }

  if (bestAllowRule !== null) {
    return { allowed: true, matchedRule: bestAllowRule.rawLine, matchedGroup: matchedGroupToken };
  }

  // Only a Disallow rule matched.
  // A Disallow with an empty path means "allow all" (RFC 9309 §2.2.2).
  if (bestDisallowRule!.path === "") {
    return { allowed: true, matchedRule: bestDisallowRule!.rawLine, matchedGroup: matchedGroupToken };
  }

  return { allowed: false, matchedRule: bestDisallowRule!.rawLine, matchedGroup: matchedGroupToken };
}

// ---------------------------------------------------------------------------
// Path matching helpers
// ---------------------------------------------------------------------------

/**
 * Returns true if `pattern` matches the beginning of `requestPath`.
 * Supports the "$" end-of-string anchor and "*" wildcard per RFC 9309 §2.2.2.
 */
function pathMatches(pattern: string, requestPath: string): boolean {
  if (pattern === "") return true; // empty path matches everything

  // Expand wildcards into a simple regex.
  const endsWithDollar = pattern.endsWith("$");
  const base = endsWithDollar ? pattern.slice(0, -1) : pattern;

  // Build regex: escape regex meta-chars except "*", then replace "*" with ".*"
  const escaped = base.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const regexStr = endsWithDollar ? `^${escaped}$` : `^${escaped}`;

  try {
    return new RegExp(regexStr).test(requestPath);
  } catch {
    return false;
  }
}
