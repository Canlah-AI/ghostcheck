# GhostCheck 👻

**Is your brand a ghost to AI assistants?** Paste a URL and GhostCheck shows how readable your site is to AI crawlers and AI answer engines, with a 0–100 Haunting Score where every point links to its evidence.

Built for [Kiroween 2026](https://kiroween.devpost.com/) — Costume Contest category — with [Kiro](https://kiro.dev/).

## Live demo
**https://ghostcheck.canlah.workers.dev**: paste a URL and get one row each for GPTBot, ChatGPT-User and OAI-SearchBot. It runs on a single Cloudflare Worker (free `workers.dev` plan) with no sign-in, no key and no storage. JSON API: `GET /api/check?url=https://example.com`.

The web demo and the CLI call the same pure function (`evaluateRobots` in `packages/core`), so they always give the same answer. Its spec is [`.kiro/specs/web-demo`](./.kiro/specs/web-demo).

```bash
npm install
npm test                 # core + web tests
npm run deploy:web       # wrangler deploy (needs your own Cloudflare login)
```

## Quick start (CLI demo)
Checks whether a site's `robots.txt` blocks OpenAI's three crawlers (GPTBot, ChatGPT-User, OAI-SearchBot; docs: https://platform.openai.com/docs/bots).

```bash
npm install
npm run ghostcheck -- https://www.nytimes.com   # add --json for machine output
npm test                                        # unit + property-based tests
```

Verdict: `👻 GHOST` if any of the three is blocked from `/`, else `✅ VISIBLE`. A missing robots.txt means everything is allowed. Private/loopback hosts are refused (SSRF guard). Exit code 2 on usage/network errors.

Sample output (run 2026-11-28):

```
GhostCheck — https://www.nytimes.com
robots.txt: https://www.nytimes.com/robots.txt (status: 200)
  GPTBot             🚫 BLOCKED   ↳ rule: "Disallow: /"
  ChatGPT-User       🚫 BLOCKED   ↳ rule: "Disallow: /"
  OAI-SearchBot      🚫 BLOCKED   ↳ rule: "Disallow: /"
👻 GHOST

GhostCheck — https://canlah.ai          → all ALLOWED (rule "Allow: /")  ✅ VISIBLE
GhostCheck — https://example.com        → robots.txt missing (no file)    ✅ VISIBLE
```

## Status
🚧 **Site Séance robots.txt check works as a CLI and as a live web demo on Cloudflare Workers. llms.txt, schema, the Haunting Score, AI Séance and Haunted UI are still to come.** Steering and requirements are in [`/.kiro`](./.kiro). Design, tasks and code are generated in Kiro from these specs. See [docs/KIRO_USAGE.md](./docs/KIRO_USAGE.md) for how Kiro is used and [KIRO_LOG.md](./KIRO_LOG.md) for the day-by-day log.

## Features (planned V1)
- **Site Séance** — no key, no sign-in: AI crawler rules in robots.txt (RFC 9309), `/llms.txt`, schema.org JSON-LD, text visible without JavaScript, basic meta tags.
- **AI Séance** — bring your own API key, or replay the committed demo sample: ask buying-intent questions and see whether your brand is mentioned.
- **Haunted UI** — the ghost becomes visible as your site becomes readable to AI.

## Principles
- No secrets in this repo or the deployed app. API keys stay in your browser tab.
- No customer data. Demo samples use canlah.ai or fictional brands.
- New project, started on 2026-11-05 during the Kiroween submission period. No pre-existing code is incorporated; only published open-source libraries listed in `package.json`.

## License
[MIT](./LICENSE)
