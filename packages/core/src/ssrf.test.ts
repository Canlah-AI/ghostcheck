import { describe, it, expect } from "vitest";
import { isBlockedHost } from "./ssrf.js";

describe("isBlockedHost – allowed public hosts", () => {
  const allowed = [
    "example.com",
    "www.google.com",
    "1.1.1.1",
    "8.8.8.8",
    "2606:4700:4700::1111",   // Cloudflare public DNS (plain IPv6)
    "[2606:4700:4700::1111]", // bracketed
    "203.0.113.1",            // TEST-NET-3, public
  ];
  for (const h of allowed) {
    it(`allows ${h}`, () => {
      expect(isBlockedHost(h)).toBe(false);
    });
  }
});

describe("isBlockedHost – blocked hosts", () => {
  const blocked = [
    // localhost
    "localhost",
    "LOCALHOST",

    // *.local / *.internal
    "mybox.local",
    "api.internal",

    // IPv4 loopback
    "127.0.0.1",
    "127.1.2.3",

    // IPv4 private
    "10.0.0.1",
    "10.255.255.255",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "192.168.0.0",

    // IPv4 link-local
    "169.254.0.1",
    "169.254.169.254", // cloud metadata

    // IPv4 CGNAT
    "100.64.0.1",
    "100.127.255.255",

    // IPv4 unspecified
    "0.0.0.0",

    // IPv4 broadcast
    "255.255.255.255",

    // IPv6 loopback (bracketed)
    "[::1]",

    // IPv6 unspecified
    "[::]",

    // IPv6 ULA (fc00::/7)
    "[fc00::1]",
    "[fd12:3456:789a::1]",

    // IPv6 link-local (fe80::/10)
    "[fe80::1]",
    "[fe80::dead:beef]",
    "[fe9f::1]", // fe80::/10 covers fe80–febf

    // IPv6 mapped private IPv4 (::ffff:192.168.1.1)
    "[::ffff:192.168.1.1]",
    "[::ffff:127.0.0.1]",
    "[::ffff:10.0.0.1]",
  ];

  for (const h of blocked) {
    it(`blocks ${h}`, () => {
      expect(isBlockedHost(h)).toBe(true);
    });
  }
});
