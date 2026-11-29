# Kiro build log

| Date (SGT) | What happened | Produced by |
|---|---|---|
| 2026-11-05 | Repo created. Steering (product, tech, structure, security) and requirements for three specs written. | Team |
| 2026-11-05 | Kiro IDE 1.4.86 installed on macOS. | Team |
| 2026-11-05 | Kiro CLI 3.0.0 installed and signed in (AWS Builder ID, free tier). Kiro generated `design.md` and `tasks.md` for site-seance, ai-seance and haunted-ui from the requirements. Not hand-edited. | Kiro |
| 2026-11-05 | Kiro CLI created three agent hooks in `.kiro/hooks/` and finalized the three `tasks.md` files to MVP scope (216 → 97 checkbox items; CI and coverage-threshold tasks removed; no-secrets check moved to the `secret-scan` hook). Team wrote the instruction prompt; files not hand-edited. | Kiro |
| 2026-11-28 | Kiro CLI 3.0.0 (non-interactive, from the site-seance spec) generated the monorepo scaffold, `AI_CRAWLERS` (3 OpenAI bots), RFC 9309 robots parser, 29 unit + 7 property tests, and `cli.ts` with SSRF guard. Team wrote the prompt, ran tests (36/36) and 3 live URLs, wrote README. Only tasks 1–3 + CLI done; other tasks open. | Kiro |
| 2026-11-29 | Team wrote `.kiro/specs/web-demo/requirements.md` (minimal one-page web demo). Kiro CLI 3.0.0 (non-interactive) generated `design.md` and `tasks.md` (22 tasks, all done), the shared `evaluateRobots` and runtime-agnostic `isBlockedHost` in `packages/core`, refactored the CLI to use them, and built `apps/web` (Cloudflare Worker, one self-contained page, `/api/check` with SSRF check on every redirect hop, 8 s timeout, 2 MB cap) plus 66 new tests (102/102 pass). Team ran tests, deployed with `wrangler deploy` to https://ghostcheck.canlah.workers.dev on the free plan, checked 3 live URLs and the private-host / bad-URL errors, and updated README. |
