import type { AggregateAnalysis, SessionAnalysis } from './types'
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
function timeline(s: SessionAnalysis) {
  const reads = s.intervals.flatMap((v) => v.reads)
  const paths = [...new Set(reads.map((r) => r.path))]
  const x = (t: number) => 260 + (720 * t) / (s.turns + 1)
  const y = (p: string) => 65 + paths.indexOf(p) * 46
  const h = y(paths.at(-1) ?? '') + 30
  return `<svg viewBox="0 0 1000 ${h}" width="100%" xmlns="http://www.w3.org/2000/svg">
${s.boundaries.map((b) => `<path stroke="#53deba" stroke-dasharray="4" d="M${x(b.turn + 0.5)} 26V${h}"/><text x="${x(b.turn + 0.5)}" y="19">#${b.index}</text>`).join('')}
${paths.map((p) => `<text x="4" y="${y(p) + 5}"><title>${escape(p)}</title>${escape(p.slice(-28))}</text>`).join('')}
${s.intervals
  .flatMap((v) => v.matches)
  .map(
    (m) =>
      `<path fill="none" stroke="${m.echoBytes ? '#ff846c' : '#65bcb4'}" d="M${x(m.before.turn)} ${y(m.before.path)} q${(x(m.after.turn) - x(m.before.turn)) / 2} -60 ${x(m.after.turn) - x(m.before.turn)} 0"><title>${m.kind} · ${m.echoBytes} B</title></path>`,
  )
  .join('')}
${reads.map((r) => `<circle cx="${x(r.turn)}" cy="${y(r.path)}" r="5" fill="#eee"><title>${escape(r.path)} · turn ${r.turn} · ${r.bytes} B</title></circle>`).join('')}</svg>`
}
export function htmlReport(a: AggregateAnalysis) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>CompactEcho report</title>
<style>body{background:#131617;color:#efeee8;max-width:1040px;margin:5vw auto;padding:16px;font:16px/1.6 system-ui}strong{color:#61eac0;font-size:42px}details,table{background:#1d2123;margin:24px 0;padding:18px;border-radius:12px}table{width:100%;text-align:left}td,th{padding:10px;border-bottom:1px solid #444;overflow-wrap:anywhere}svg{min-width:780px;fill:#eee;font:14px monospace}summary{cursor:pointer}div{overflow:auto}</style>
<h1>CompactEcho</h1><strong>${a.recoveryEchoPct.toFixed(1)}%</strong> identical bytes in the first five tool calls after /compact
<p>${a.sessions.length} sessions · ${a.compactionCount} compactions · ${a.echoBytes} echo bytes overall · ${a.modifiedCount} changed reads excluded · ${a.warningCount} warnings</p>
<table><tr><th>Repeated file</th><th>Echoes</th><th>Bytes</th><th>Fastest</th></tr>${a.files.map((f) => `<tr><td>${escape(f.path)}</td><td>${f.repeatCount}</td><td>${f.echoBytes}</td><td>+${f.fastestReturn}</td></tr>`).join('')}</table>
${a.sessions
  .map(
    (s, i) =>
      `<details open><summary>Session ${i + 1} · ${s.turns} turns</summary><div>${timeline(s)}</div>${s.intervals
        .slice(1)
        .map(
          (v) =>
            `<details><summary>/compact #${v.index} · first five calls · ${v.recoveryEchoBytes} / ${v.recoveryTotalReadBytes} B echoed</summary>${v.matches.map((m) => `<p>${escape(m.after.path)} · +${m.after.callOffset} · ${m.kind} · ${m.echoBytes} B</p>`).join('')}</details>`,
        )
        .join('')}</details>`,
  )
  .join('')}</html>`
}
