/**
 * Public API surface for @ghostcheck/core.
 * Additional exports (checks, scorer, parsers) will be added as specs are implemented.
 */

export type {
  FetchResult,
  SiteInputs,
  Evidence,
  CheckResult,
  HauntingScore,
  CheckFn,
  AiCrawler,
} from "./types.js";

export { AI_CRAWLERS } from "./crawlers.js";

export {
  parseRobotsTxt,
  isAllowed,
} from "./parsers/robots.js";

export type {
  RobotsTxtDocument,
  RobotsGroup,
  RobotsRule,
  RobotsVerdict,
} from "./parsers/robots.js";

export { evaluateRobots } from "./check.js";
export type { CheckOutput, CrawlerRow } from "./check.js";

export { isBlockedHost } from "./ssrf.js";
