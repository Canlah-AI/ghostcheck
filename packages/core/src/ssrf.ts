/**
 * Pure, runtime-agnostic SSRF hostname guard.
 * No Node imports. Works in browsers and Cloudflare Workers alike.
 *
 * Returns true (blocked) for:
 *  - "localhost" (exact, case-insensitive)
 *  - Hostnames ending in ".local" or ".internal"
 *  - IPv4 literals in private/loopback/link-local/CGNAT/metadata/unspecified ranges
 *  - Bracketed IPv6 literals: ::1, ::, fc00::/7 (ULA), fe80::/10 (link-local),
 *    ::ffff:0:0/96 where the mapped IPv4 is in a blocked range
 */

// ---------------------------------------------------------------------------
// IPv4 helpers
// ---------------------------------------------------------------------------

/** Parse "a.b.c.d" into [a, b, c, d] or null if invalid. */
function parseIPv4(s: string): [number, number, number, number] | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => {
    if (!/^\d{1,3}$/.test(p)) return NaN;
    return parseInt(p, 10);
  });
  if (nums.some((n) => isNaN(n) || n < 0 || n > 255)) return null;
  return nums as [number, number, number, number];
}

function isBlockedIPv4(a: number, b: number, _c: number, _d: number): boolean {
  return (
    a === 0 ||                              // 0.0.0.0/8  unspecified
    a === 10 ||                             // 10.0.0.0/8  private
    a === 127 ||                            // 127.0.0.0/8  loopback
    (a === 100 && b >= 64 && b <= 127) ||   // 100.64.0.0/10  CGNAT
    (a === 169 && b === 254) ||             // 169.254.0.0/16  link-local (includes 169.254.169.254 metadata)
    (a === 172 && b >= 16 && b <= 31) ||    // 172.16.0.0/12  private
    (a === 192 && b === 168) ||             // 192.168.0.0/16  private
    a === 255                               // 255.255.255.255  broadcast
  );
}

// ---------------------------------------------------------------------------
// IPv6 helpers
// ---------------------------------------------------------------------------

/**
 * Expand a potentially compressed IPv6 address into 8 groups of 16-bit numbers.
 * Returns null if parsing fails.
 */
function expandIPv6(raw: string): number[] | null {
  // Handle ::ffff:a.b.c.d (IPv4-mapped)
  const v4MappedMatch = raw.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i);
  if (v4MappedMatch) {
    const v4 = parseIPv4(v4MappedMatch[1]!);
    if (!v4) return null;
    const [a, b, c, d] = v4;
    return [0, 0, 0, 0, 0, 0xffff, (a! << 8) | b!, (c! << 8) | d!];
  }

  const halves = raw.split("::");
  if (halves.length > 2) return null;

  const parseHalf = (h: string): number[] | null => {
    if (h === "") return [];
    const groups = h.split(":");
    const nums = groups.map((g) => {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return NaN;
      return parseInt(g, 16);
    });
    if (nums.some(isNaN)) return null;
    return nums;
  };

  if (halves.length === 1) {
    const groups = parseHalf(halves[0]!);
    if (!groups || groups.length !== 8) return null;
    return groups;
  }

  // has ::
  const left = parseHalf(halves[0]!);
  const right = parseHalf(halves[1]!);
  if (!left || !right) return null;
  const fill = 8 - left.length - right.length;
  if (fill < 0) return null;
  return [...left, ...Array(fill).fill(0), ...right];
}

function isBlockedIPv6(raw: string): boolean {
  const lower = raw.toLowerCase();

  // Quick string checks first.
  if (lower === "::1") return true;      // loopback
  if (lower === "::") return true;       // unspecified

  const groups = expandIPv6(lower);
  if (!groups || groups.length !== 8) return false;

  const g0 = groups[0]!;

  // ULA fc00::/7 — high byte of first group starts with 0b1111110x
  if ((g0 & 0xfe00) === 0xfc00) return true;

  // Link-local fe80::/10 — high 10 bits = 1111111010
  if ((g0 & 0xffc0) === 0xfe80) return true;

  // IPv4-mapped ::ffff:0:0/96
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const a = (groups[6]! >> 8) & 0xff;
    const b = groups[6]! & 0xff;
    const c = (groups[7]! >> 8) & 0xff;
    const d = groups[7]! & 0xff;
    return isBlockedIPv4(a, b, c, d);
  }

  return false;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns true if `hostname` should be blocked to prevent SSRF.
 *
 * Accepts bare hostnames, IPv4 literals, and bracketed IPv6 literals
 * (as they appear in a URL after URL parsing: `[::1]`).
 */
export function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();

  // Exact match for localhost.
  if (lower === "localhost") return true;

  // Suffix checks.
  if (lower.endsWith(".local") || lower.endsWith(".internal")) return true;

  // Bracketed IPv6: strip [ and ]
  if (lower.startsWith("[") && lower.endsWith("]")) {
    const inner = lower.slice(1, -1);
    return isBlockedIPv6(inner);
  }

  // IPv4 literal.
  const v4 = parseIPv4(lower);
  if (v4 !== null) {
    return isBlockedIPv4(...v4);
  }

  // Plain IPv6 (no brackets, e.g. when caller strips them).
  if (lower.includes(":")) {
    return isBlockedIPv6(lower);
  }

  return false;
}
