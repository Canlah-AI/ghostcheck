# Kiro build log

| Date (SGT) | What happened | Produced by |
|---|---|---|
| 2026-11-05 | Repo created. Steering (product, tech, structure, security) and requirements for three specs written. | Team |
| 2026-11-05 | Kiro IDE 1.4.86 installed on macOS. | Team |
| 2026-11-05 | Kiro CLI 3.0.0 installed and signed in (AWS Builder ID, free tier). Kiro generated `design.md` and `tasks.md` for site-seance, ai-seance and haunted-ui from the requirements. Not hand-edited. | Kiro |
| 2026-11-05 | Kiro CLI created three agent hooks in `.kiro/hooks/` and finalized the three `tasks.md` files to MVP scope (216 → 97 checkbox items; CI and coverage-threshold tasks removed; no-secrets check moved to the `secret-scan` hook). Team wrote the instruction prompt; files not hand-edited. | Kiro |
| 2026-11-28 | Kiro CLI 3.0.0 (non-interactive, from the site-seance spec) generated the monorepo scaffold, `AI_CRAWLERS` (3 OpenAI bots), RFC 9309 robots parser, 29 unit + 7 property tests, and `cli.ts` with SSRF guard. Team wrote the prompt, ran tests (36/36) and 3 live URLs, wrote README. Only tasks 1–3 + CLI done; other tasks open. | Kiro |
