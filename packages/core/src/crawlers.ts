import type { AiCrawler } from "./types.js";

/**
 * The three OpenAI AI crawlers tracked by GhostCheck V1.
 * Scope is intentionally limited – add entries in future iterations.
 */
export const AI_CRAWLERS: AiCrawler[] = [
  {
    userAgent: "GPTBot",
    name: "GPTBot",
    docUrl: "https://platform.openai.com/docs/bots",
  },
  {
    userAgent: "ChatGPT-User",
    name: "ChatGPT-User",
    docUrl: "https://platform.openai.com/docs/bots",
  },
  {
    userAgent: "OAI-SearchBot",
    name: "OAI-SearchBot",
    docUrl: "https://platform.openai.com/docs/bots",
  },
];
