/**
 * Self-contained HTML page and pure renderResult function.
 * No external assets, no external scripts, no external fonts.
 * All HTML output is escaped.
 */

import type { CheckOutput, CrawlerRow } from "@ghostcheck/core";

// ---------------------------------------------------------------------------
// HTML escaping
// ---------------------------------------------------------------------------

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// renderResult – pure function used in tests and inlined into the page script
// ---------------------------------------------------------------------------

/**
 * Render the JSON check result as an HTML fragment string.
 * Returns empty string when json is null/undefined.
 */
export function renderResult(json: CheckOutput | null | undefined): string {
  if (!json) return "";

  const statusBadge = json.ghost
    ? `<span class="verdict ghost">👻 GHOST</span>`
    : `<span class="verdict visible">✅ VISIBLE</span>`;

  const rows = json.crawlers
    .map((c: CrawlerRow) => {
      const statusCell = c.allowed
        ? `<td class="allowed">ALLOWED</td>`
        : `<td class="blocked">BLOCKED</td>`;
      const rule = c.matchedRule
        ? esc(c.matchedRule)
        : "no matching rule (default allow)";
      return `<tr>
        <td><a href="${esc(c.docUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(c.name)} documentation">${esc(c.name)}</a></td>
        ${statusCell}
        <td class="rule">${rule}</td>
      </tr>`;
    })
    .join("\n");

  const statusText =
    typeof json.robotsTxtStatus === "number"
      ? String(json.robotsTxtStatus)
      : esc(json.robotsTxtStatus);

  return `
<div class="result-block" aria-live="polite">
  <p class="robots-info">
    robots.txt: <a href="${esc(json.robotsTxtUrl)}" target="_blank" rel="noopener noreferrer">${esc(json.robotsTxtUrl)}</a>
    &nbsp;(status: <strong>${statusText}</strong>)
  </p>
  <div class="verdict-row">${statusBadge}</div>
  <table aria-label="Crawler access results">
    <thead>
      <tr>
        <th scope="col">Crawler</th>
        <th scope="col">Status</th>
        <th scope="col">Matched rule</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
</div>`;
}

// ---------------------------------------------------------------------------
// Inline script – duplicated minimal logic so the page works without a build step
// ---------------------------------------------------------------------------

const inlineScript = `
(function() {
  'use strict';

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderResult(json) {
    if (!json) return '';
    var statusBadge = json.ghost
      ? '<span class="verdict ghost">&#x1F47B; GHOST</span>'
      : '<span class="verdict visible">&#x2705; VISIBLE</span>';
    var rows = json.crawlers.map(function(c) {
      var statusCell = c.allowed
        ? '<td class="allowed">ALLOWED</td>'
        : '<td class="blocked">BLOCKED</td>';
      var rule = c.matchedRule ? esc(c.matchedRule) : 'no matching rule (default allow)';
      return '<tr>'
        + '<td><a href="' + esc(c.docUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(c.name) + ' documentation">' + esc(c.name) + '</a></td>'
        + statusCell
        + '<td class="rule">' + rule + '</td>'
        + '</tr>';
    }).join('');
    var statusText = typeof json.robotsTxtStatus === 'number'
      ? String(json.robotsTxtStatus)
      : esc(json.robotsTxtStatus);
    return '<div class="result-block" aria-live="polite">'
      + '<p class="robots-info">robots.txt: <a href="' + esc(json.robotsTxtUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(json.robotsTxtUrl) + '</a>&nbsp;(status: <strong>' + statusText + '</strong>)</p>'
      + '<div class="verdict-row">' + statusBadge + '</div>'
      + '<table aria-label="Crawler access results"><thead><tr><th scope="col">Crawler</th><th scope="col">Status</th><th scope="col">Matched rule</th></tr></thead>'
      + '<tbody>' + rows + '</tbody></table>'
      + '</div>';
  }

  var form = document.getElementById('check-form');
  var input = document.getElementById('url-input');
  var output = document.getElementById('output');
  var spinner = document.getElementById('spinner');

  form.addEventListener('submit', function(e) {
    e.preventDefault();
    var rawUrl = input.value.trim();
    if (!rawUrl) return;
    output.innerHTML = '';
    spinner.hidden = false;
    spinner.setAttribute('aria-busy', 'true');
    fetch('/api/check?url=' + encodeURIComponent(rawUrl))
      .then(function(res) { return res.json(); })
      .then(function(data) {
        spinner.hidden = true;
        spinner.removeAttribute('aria-busy');
        if (data.error) {
          output.innerHTML = '<p class="error-msg" role="alert">' + esc(data.error) + '</p>';
        } else {
          output.innerHTML = renderResult(data);
        }
      })
      .catch(function(err) {
        spinner.hidden = true;
        spinner.removeAttribute('aria-busy');
        output.innerHTML = '<p class="error-msg" role="alert">Network error: ' + esc(err.message || String(err)) + '</p>';
      });
  });
})();
`;

// ---------------------------------------------------------------------------
// PAGE_HTML
// ---------------------------------------------------------------------------

export const PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GhostCheck — Is your brand a ghost to AI?</title>
  <style>
    /* ---- Reset & base ---- */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #0d0d0d;
      --surface: #1a1a2e;
      --surface2: #16213e;
      --accent: #e94560;
      --accent2: #f5a623;
      --text: #e0e0e0;
      --muted: #888;
      --allowed: #4caf50;
      --blocked: #e94560;
      --radius: 8px;
      --max-w: 760px;
    }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 2rem 1rem;
      line-height: 1.6;
    }
    a { color: var(--accent2); }
    a:focus-visible { outline: 2px solid var(--accent2); outline-offset: 2px; }

    /* ---- Header ---- */
    header { text-align: center; margin-bottom: 2.5rem; }
    .ghost-icon { font-size: 4rem; display: block; margin-bottom: .5rem; }
    h1 { font-size: 2rem; color: var(--accent); letter-spacing: .02em; }
    .tagline { color: var(--muted); margin-top: .5rem; font-size: 1rem; }

    /* ---- Form ---- */
    main { width: 100%; max-width: var(--max-w); }
    form { display: flex; gap: .75rem; flex-wrap: wrap; }
    label { display: block; margin-bottom: .5rem; font-weight: 600; font-size: .95rem; }
    .input-wrap { flex: 1 1 300px; }
    input[type="url"] {
      width: 100%;
      padding: .6rem 1rem;
      border: 2px solid #333;
      border-radius: var(--radius);
      background: var(--surface2);
      color: var(--text);
      font-size: 1rem;
      transition: border-color .2s;
    }
    input[type="url"]:focus { outline: none; border-color: var(--accent2); }
    button[type="submit"] {
      padding: .6rem 1.5rem;
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: var(--radius);
      font-size: 1rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: background .2s;
      align-self: flex-end;
    }
    button[type="submit"]:hover { background: #c73652; }
    button[type="submit"]:focus-visible { outline: 2px solid var(--accent2); outline-offset: 2px; }

    /* ---- Spinner ---- */
    #spinner {
      text-align: center;
      margin: 1.5rem 0;
      color: var(--accent2);
      font-size: 1.1rem;
      letter-spacing: .05em;
    }
    @media (prefers-reduced-motion: no-preference) {
      .spin { display: inline-block; animation: rotate 1s linear infinite; }
    }
    @keyframes rotate { to { transform: rotate(360deg); } }

    /* ---- Results ---- */
    #output { margin-top: 2rem; }
    .result-block {}
    .robots-info { font-size: .88rem; color: var(--muted); margin-bottom: 1rem; word-break: break-all; }
    .verdict-row { margin-bottom: 1.25rem; }
    .verdict {
      display: inline-block;
      padding: .4rem 1.2rem;
      border-radius: 999px;
      font-size: 1.3rem;
      font-weight: 800;
      letter-spacing: .04em;
    }
    .verdict.ghost { background: #3a0a0a; color: var(--blocked); border: 2px solid var(--blocked); }
    .verdict.visible { background: #0a2a0a; color: var(--allowed); border: 2px solid var(--allowed); }

    /* ---- Table ---- */
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: .93rem;
      background: var(--surface);
      border-radius: var(--radius);
      overflow: hidden;
    }
    th {
      background: var(--surface2);
      color: var(--muted);
      text-align: left;
      padding: .6rem .9rem;
      font-size: .82rem;
      text-transform: uppercase;
      letter-spacing: .05em;
    }
    td { padding: .6rem .9rem; border-top: 1px solid #222; vertical-align: top; }
    .allowed { color: var(--allowed); font-weight: 700; }
    .blocked  { color: var(--blocked); font-weight: 700; }
    .rule { font-family: monospace; font-size: .85rem; color: var(--muted); word-break: break-all; }

    /* ---- Errors ---- */
    .error-msg {
      padding: .9rem 1.2rem;
      background: #2a0a0a;
      border-left: 4px solid var(--blocked);
      border-radius: var(--radius);
      color: #f88;
    }

    /* ---- Footer ---- */
    footer {
      margin-top: 3rem;
      text-align: center;
      font-size: .8rem;
      color: var(--muted);
    }

    /* ---- Mobile tweaks ---- */
    @media (max-width: 540px) {
      h1 { font-size: 1.5rem; }
      table { font-size: .82rem; }
      td, th { padding: .5rem .6rem; }
    }
  </style>
</head>
<body>
  <header>
    <span class="ghost-icon" aria-hidden="true">👻</span>
    <h1>GhostCheck</h1>
    <p class="tagline">Is your brand a ghost to AI assistants? Paste a URL and find out.</p>
  </header>
  <main>
    <form id="check-form" novalidate>
      <div class="input-wrap">
        <label for="url-input">Website URL</label>
        <input
          type="url"
          id="url-input"
          name="url"
          placeholder="https://example.com"
          autocomplete="url"
          aria-label="Website URL to check"
          required
        />
      </div>
      <button type="submit">Check 🔍</button>
    </form>
    <div id="spinner" hidden aria-live="polite" aria-label="Checking…">
      <span class="spin" aria-hidden="true">🔮</span> Checking&hellip;
    </div>
    <div id="output" aria-live="polite" aria-atomic="true"></div>
  </main>
  <footer>
    <p>GhostCheck checks <strong>robots.txt</strong> for GPTBot, ChatGPT-User &amp; OAI-SearchBot.
      <br>An AI answer is not the same as what a person sees in a consumer chat app.</p>
    <p style="margin-top:.5rem">
      <a href="https://github.com/Canlah-AI/ghostcheck" target="_blank" rel="noopener noreferrer">Source on GitHub</a>
    </p>
  </footer>
  <script>${inlineScript}</script>
</body>
</html>`;
