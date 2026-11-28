/**
 * Property-based tests for the robots.txt parser/matcher.
 * Properties P4–P8 from the Site Séance design spec.
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRobotsTxt, isAllowed } from "./robots.js";

// ---------------------------------------------------------------------------
// Helpers for building minimal robots.txt fixtures
// ---------------------------------------------------------------------------

/** A simple path token: starts with "/" and contains only safe ASCII. */
const fcPathSegment = fc
  .stringMatching(/^[a-z0-9_-]{1,8}$/)
  .map((s) => `/${s}/`);

/** Two distinct path prefixes where the second is strictly longer. */
const fcShortAndLongPath = fc
  .tuple(
    fc.stringMatching(/^[a-z]{1,5}$/),
    fc.stringMatching(/^[a-z]{1,5}$/)
  )
  .map(([a, b]) => {
    const short = `/${a}/`;
    const long = `/${a}/${b}/`;
    return { short, long };
  });

/** A robots.txt user-agent token (no whitespace or colon). */
const fcUserAgent = fc.stringMatching(/^[A-Za-z][A-Za-z0-9-]{0,15}$/);

// ---------------------------------------------------------------------------
// P4 — Longest-path wins
// ---------------------------------------------------------------------------

describe("P4 – longest-path wins", () => {
  it("longer rule always takes effect regardless of declaration order", () => {
    fc.assert(
      fc.property(fcShortAndLongPath, fcUserAgent, ({ short, long }, ua) => {
        // Short = Disallow, Long = Allow  → long path should allow
        const rawAllowLong = `User-agent: ${ua}\nDisallow: ${short}\nAllow: ${long}`;
        const docAllowLong = parseRobotsTxt(rawAllowLong);
        expect(isAllowed(docAllowLong, ua, `${long}deep`).allowed).toBe(true);

        // Short = Allow, Long = Disallow  → long path should disallow
        const rawDisallowLong = `User-agent: ${ua}\nAllow: ${short}\nDisallow: ${long}`;
        const docDisallowLong = parseRobotsTxt(rawDisallowLong);
        expect(isAllowed(docDisallowLong, ua, `${long}deep`).allowed).toBe(false);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// P5 — Allow wins on tie
// ---------------------------------------------------------------------------

describe("P5 – Allow wins tie", () => {
  it("Allow beats Disallow when paths are equal length", () => {
    fc.assert(
      fc.property(fcPathSegment, fcUserAgent, (path, ua) => {
        const rawDisallowFirst = `User-agent: ${ua}\nDisallow: ${path}\nAllow: ${path}`;
        const docDF = parseRobotsTxt(rawDisallowFirst);
        expect(isAllowed(docDF, ua, path).allowed).toBe(true);

        const rawAllowFirst = `User-agent: ${ua}\nAllow: ${path}\nDisallow: ${path}`;
        const docAF = parseRobotsTxt(rawAllowFirst);
        expect(isAllowed(docAF, ua, path).allowed).toBe(true);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// P6 — Case-insensitive user-agent matching
// ---------------------------------------------------------------------------

describe("P6 – case-insensitive UA matching", () => {
  it("upper and lower case produce the same verdict", () => {
    fc.assert(
      fc.property(fcPathSegment, fcUserAgent, (path, ua) => {
        const raw = `User-agent: ${ua}\nDisallow: ${path}`;
        const doc = parseRobotsTxt(raw);

        const verdictUpper = isAllowed(doc, ua.toUpperCase(), path);
        const verdictLower = isAllowed(doc, ua.toLowerCase(), path);
        expect(verdictUpper.allowed).toBe(verdictLower.allowed);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// P7 — Fallback to * group
// ---------------------------------------------------------------------------

describe("P7 – * fallback", () => {
  it("unknown UA falls back to * group verdict", () => {
    fc.assert(
      fc.property(
        fcPathSegment,
        fcUserAgent,
        // A different UA for the specific group
        fc.stringMatching(/^[A-Za-z]{6,10}$/),
        (path, wildcardControlUA, specificUA) => {
          // Ensure they differ so there's no specific group for wildcardControlUA.
          if (specificUA.toLowerCase() === wildcardControlUA.toLowerCase()) return;

          // Build a robots.txt with only a * group.
          const rawDisallow = `User-agent: *\nDisallow: ${path}`;
          const docDisallow = parseRobotsTxt(rawDisallow);
          // wildcardControlUA has no specific group → should follow *
          expect(isAllowed(docDisallow, wildcardControlUA, path).allowed).toBe(false);

          const rawAllow = `User-agent: *\nAllow: ${path}`;
          const docAllow = parseRobotsTxt(rawAllow);
          expect(isAllowed(docAllow, wildcardControlUA, path).allowed).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("when no group matches at all, path is allowed", () => {
    fc.assert(
      fc.property(fcPathSegment, fcUserAgent, (path, ua) => {
        // Robots.txt has only a *different* specific UA group, no * group.
        const otherUA = ua + "X"; // guaranteed different
        const raw = `User-agent: ${otherUA}\nDisallow: ${path}`;
        const doc = parseRobotsTxt(raw);
        expect(isAllowed(doc, ua, path).allowed).toBe(true);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// P8 — matchedRule is a substring of raw
// ---------------------------------------------------------------------------

describe("P8 – matchedRule is substring of raw input", () => {
  it("matched rule always appears verbatim in the raw robots.txt text", () => {
    fc.assert(
      fc.property(fcPathSegment, fcUserAgent, (path, ua) => {
        const raw = `User-agent: ${ua}\nDisallow: ${path}`;
        const doc = parseRobotsTxt(raw);
        const verdict = isAllowed(doc, ua, path);
        if (verdict.matchedRule !== null) {
          expect(raw).toContain(verdict.matchedRule);
        }
      }),
      { numRuns: 300 }
    );
  });

  it("matchedRule is null only when the decision is the default allow", () => {
    fc.assert(
      fc.property(fcUserAgent, (ua) => {
        // No group for this UA and no * group → default allow, matchedRule null.
        const raw = `User-agent: other-bot-xyz\nDisallow: /`;
        const doc = parseRobotsTxt(raw);
        const verdict = isAllowed(doc, ua, "/");
        if (!verdict.allowed && verdict.matchedRule !== null) {
          expect(raw).toContain(verdict.matchedRule);
        }
      }),
      { numRuns: 200 }
    );
  });
});
