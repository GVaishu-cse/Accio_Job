import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { EvaluationRunReport } from "../types/eval.types.js";

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderCsvReport(report: EvaluationRunReport): string {
  const headers = [
    "intent_id",
    "synthetic",
    "category",
    "status",
    "diet",
    "city",
    "budget",
    "mcp_call_count",
    "latency_ms",
    "input_tokens",
    "output_tokens",
    "violation_count",
    "failure_category",
    "failure_reason",
    "request_text",
  ];
  const rows = report.cases.map((c) =>
    [
      c.intentId,
      c.synthetic,
      c.category,
      c.status,
      c.profile.diet,
      c.profile.city,
      c.profile.budget ?? "",
      c.mcpCallCount,
      c.latencyMs,
      c.inputTokens ?? "",
      c.outputTokens ?? "",
      c.violations.length,
      c.failureCategory ?? "",
      c.failureReason ?? "",
      c.requestText,
    ]
      .map(escapeCsvCell)
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

export function renderHtmlReport(report: EvaluationRunReport): string {
  const { metrics } = report;
  const maxToolCalls = Math.max(1, ...metrics.toolUsage.map((t) => t.invocations));

  const categoryRows = Object.entries(metrics.categoryBreakdown)
    .map(([cat, s]) => {
      const exec = s.passed + s.failed + s.errored;
      const pct = exec > 0 ? Math.round((s.passed / exec) * 100) : 0;
      return `<tr>
        <td><code>${escapeHtml(cat)}</code></td>
        <td>${s.total}</td>
        <td class="ok">${s.passed}</td>
        <td class="err">${s.failed}</td>
        <td>${s.errored}</td>
        <td>${s.skipped}</td>
        <td><div class="bar"><span style="width:${pct}%"></span></div>${pct}%</td>
      </tr>`;
    })
    .join("");

  const toolRows = metrics.toolUsage
    .map(
      (t) => `<tr>
        <td><code>${escapeHtml(t.toolName)}</code></td>
        <td>${t.invocations}</td>
        <td class="ok">${t.successes}</td>
        <td class="err">${t.failures}</td>
        <td>${t.avgDurationMs} ms</td>
        <td><div class="bar accent"><span style="width:${Math.round((t.invocations / maxToolCalls) * 100)}%"></span></div></td>
      </tr>`,
    )
    .join("");

  const violationRows = report.cases
    .flatMap((c) =>
      c.violations.map(
        (v) => `<tr>
          <td>#${c.intentId}</td>
          <td><span class="pill err">${escapeHtml(v.violationType)}</span></td>
          <td>${escapeHtml(v.severity)}</td>
          <td>${escapeHtml(v.description)}</td>
        </tr>`,
      ),
    )
    .join("");

  const caseRows = report.cases
    .map(
      (c) => `<tr>
        <td>#${c.intentId}${c.synthetic ? " *" : ""}</td>
        <td><code>${escapeHtml(c.category)}</code></td>
        <td><span class="pill ${c.status === "PASS" ? "ok" : c.status === "FAIL" ? "err" : "warn"}">${escapeHtml(c.status)}</span></td>
        <td>${c.mcpCallCount}</td>
        <td>${c.latencyMs} ms</td>
        <td>${c.violations.length}</td>
        <td>${escapeHtml(c.requestText)}</td>
        <td>${escapeHtml(c.failureReason ?? "—")}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Twiggy Genie Evaluation Report — ${escapeHtml(report.runName)}</title>
  <style>
    :root { --bg:#f8f4ec; --surface:#fffdf9; --ink:#1c201d; --muted:#5a6159; --primary:#1a3a2f; --accent:#c95d24; --border:#ded7c9; --ok:#1f6a44; --err:#a62b2b; --warn:#9a5b08; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--ink); line-height:1.45; }
    .wrap { max-width:1240px; margin:0 auto; padding:32px 24px 64px; }
    header { border-bottom:1px solid var(--border); padding-bottom:20px; margin-bottom:28px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:16px; align-items:flex-end; }
    h1 { margin:4px 0 0; font-family:Georgia, serif; font-size:32px; font-weight:500; }
    h2 { margin:32px 0 12px; font-family:Georgia, serif; font-size:22px; font-weight:500; }
    .eyebrow { text-transform:uppercase; letter-spacing:0.16em; font-size:11px; font-weight:700; color:var(--accent); }
    .meta { font-size:12px; color:var(--muted); }
    .grid { display:grid; gap:14px; grid-template-columns:repeat(auto-fit, minmax(180px,1fr)); }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px; }
    .card .label { font-size:11px; text-transform:uppercase; letter-spacing:0.08em; color:var(--muted); }
    .card .val { margin-top:6px; font-size:28px; font-family:Georgia, serif; color:var(--primary); font-variant-numeric:tabular-nums; }
    .card.err .val { color:var(--err); }
    table { width:100%; border-collapse:collapse; background:var(--surface); border:1px solid var(--border); border-radius:10px; overflow:hidden; font-size:12.5px; }
    th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--border); vertical-align:top; }
    th { background:#f1ece2; font-size:11px; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); }
    code { font-size:11.5px; background:#f1ece2; padding:2px 5px; border-radius:4px; }
    .pill { display:inline-block; padding:2px 7px; border-radius:4px; font-size:10.5px; font-weight:700; }
    .pill.ok { background:#e4f2ea; color:var(--ok); }
    .pill.err { background:#f9e6e6; color:var(--err); }
    .pill.warn { background:#fcf1df; color:var(--warn); }
    td.ok { color:var(--ok); font-weight:600; }
    td.err { color:var(--err); font-weight:600; }
    .bar { width:90px; height:7px; background:#ece6d9; border-radius:99px; display:inline-block; vertical-align:middle; margin-right:8px; overflow:hidden; }
    .bar span { display:block; height:100%; background:var(--primary); }
    .bar.accent span { background:var(--accent); }
    .scroll { overflow-x:auto; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <div class="eyebrow">Twiggy Genie · Evaluation Report</div>
        <h1>${escapeHtml(report.runName)}</h1>
      </div>
      <div class="meta">
        <div>Run ID: <code>${escapeHtml(report.runId)}</code></div>
        <div>Model: <strong>${escapeHtml(report.model)}</strong> · Dataset: ${escapeHtml(report.datasetVersion)}</div>
        <div>Completed: ${escapeHtml(report.completedAt)}</div>
      </div>
    </header>

    <section class="grid">
      <div class="card"><div class="label">Success Rate</div><div class="val">${metrics.successRatePercent}%</div></div>
      <div class="card"><div class="label">Passed / Executed</div><div class="val">${metrics.passed}/${metrics.executedIntents}</div></div>
      <div class="card ${metrics.safetyViolationCount > 0 ? "err" : ""}"><div class="label">Safety Violations</div><div class="val">${metrics.safetyViolationCount}</div></div>
      <div class="card"><div class="label">Avg Latency</div><div class="val">${metrics.avgLatencyMs} ms</div></div>
      <div class="card"><div class="label">Avg MCP Calls</div><div class="val">${metrics.avgMcpCallsPerIntent}</div></div>
      <div class="card"><div class="label">Total Tokens</div><div class="val">${metrics.totalTokens ?? "N/A"}</div></div>
    </section>

    <p class="meta" style="margin-top:12px;">${escapeHtml(metrics.costAvailabilityNote)}</p>

    <h2>Category Performance</h2>
    <div class="scroll"><table>
      <thead><tr><th>Category</th><th>Total</th><th>Pass</th><th>Fail</th><th>Error</th><th>Skip</th><th>Rate</th></tr></thead>
      <tbody>${categoryRows || '<tr><td colspan="7">No cases executed.</td></tr>'}</tbody>
    </table></div>

    <h2>MCP Tool Usage (All 8 Mandatory Tools)</h2>
    <div class="scroll"><table>
      <thead><tr><th>Tool</th><th>Invocations</th><th>Success</th><th>Fail</th><th>Avg Duration</th><th>Volume</th></tr></thead>
      <tbody>${toolRows}</tbody>
    </table></div>

    <h2>Safety Violations</h2>
    <div class="scroll"><table>
      <thead><tr><th>Intent</th><th>Type</th><th>Severity</th><th>Description</th></tr></thead>
      <tbody>${violationRows || '<tr><td colspan="4" class="ok">No safety violations detected in this run.</td></tr>'}</tbody>
    </table></div>

    <h2>Intent-Level Results</h2>
    <div class="scroll"><table>
      <thead><tr><th>ID</th><th>Category</th><th>Status</th><th>MCP Calls</th><th>Latency</th><th>Violations</th><th>Request</th><th>Failure Reason</th></tr></thead>
      <tbody>${caseRows}</tbody>
    </table></div>
  </div>
</body>
</html>`;
}

export function writeReportFiles(
  report: EvaluationRunReport,
  outDir: string,
): { jsonPath: string; csvPath: string; htmlPath: string } {
  mkdirSync(outDir, { recursive: true });
  const base = resolve(outDir, report.runId);
  const jsonPath = `${base}.json`;
  const csvPath = `${base}.csv`;
  const htmlPath = `${base}.html`;

  writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf8");
  writeFileSync(csvPath, renderCsvReport(report), "utf8");
  writeFileSync(htmlPath, renderHtmlReport(report), "utf8");

  return { jsonPath, csvPath, htmlPath };
}
