import { useState } from 'react'
import type { SessionAnalysis, ToolReadEvent } from '../../core/types'
import { Icon, short, type Translate } from '../ui'
export function TimelineSvg({ s, t }: { s: SessionAnalysis; t: Translate }) {
  const [selected, select] = useState<ToolReadEvent>()
  const [changed, show] = useState(true)
  const reads = s.intervals.flatMap((v) => v.reads)
  const matches = s.intervals.flatMap((v) => v.matches)
  const paths = [...new Set(reads.map((r) => r.path))]
  const rows = new Map(paths.map((p, i) => [p, i]))
  const byRead = new Map(matches.map((m) => [m.after, m]))
  const first = new Map<string, ToolReadEvent>()
  for (const r of reads) if (!first.has(r.path)) first.set(r.path, r)
  for (const m of matches.slice().reverse()) first.set(m.after.path, m.after)
  // Insert space only where closely spaced compactions would collide.
  const stride = Math.max(21, 905 / (s.turns + 1))
  const positions: number[] = []
  const starts: number[] = []
  let cursor = 240,
    boundaryIndex = 0
  for (let turn = 0; turn <= s.turns; turn++) {
    positions.push(cursor)
    while (s.boundaries[boundaryIndex]?.turn === turn) {
      cursor = Math.max(cursor, (starts.at(-1) ?? 165) + 115 - stride / 2)
      starts.push(cursor + stride / 2)
      boundaryIndex++
    }
    cursor += stride
  }
  const width = Math.max(cursor + 25, (starts.at(-1) ?? 0) + 65)
  const x = (turn: number) => positions[turn]
  const y = (i: number) => 103 + i * 52
  const height = 79 + 52 * paths.length
  const match =
    matches.find((m) => m.after === selected) ??
    matches.find((m) => m.before === selected)
  const event = match?.after ?? selected
  const colors = {
    exact_echo: 'var(--red)',
    overlapping_echo: 'var(--amber)',
    modified_reread: 'var(--teal)',
  }
  const labels = {
    exact_echo: t('Exact echo', '完全重复'),
    overlapping_echo: t('Overlapping echo', '部分重复'),
    modified_reread: t('Modified re-read', '修改后重读'),
  }
  return (
    <section className="panel timeline">
      <div className="panelhead">
        <h2>
          <Icon name="timeline" size={21} />
          {t('Compaction timeline', '压缩时间线')}
        </h2>
        <div className="legend">
          <span>
            <i />
            {t('Read', '读取')}
          </span>
          {Object.entries(labels).map(([key, value], i) => (
            <span key={key}>
              <b
                style={{ borderColor: colors[key as keyof typeof colors] }}
                className={i === 2 ? 'dash' : ''}
              />
              {value}
              {i === 2 && (
                <input
                  type="checkbox"
                  aria-label={value}
                  checked={changed}
                  onChange={(e) => show(e.target.checked)}
                />
              )}
            </span>
          ))}
          <span>
            <i className="zone" />
            {t('Recovery zone', '恢复区')}
          </span>
        </div>
      </div>
      <div className="scroll">
        <svg
          className="plot"
          viewBox={'0 0 ' + width + ' ' + height}
          style={{ minWidth: width * 0.86 }}
          aria-label={t('File reads by tool call', '各次调用读取的文件')}
        >
          <text x="23" y="50" className="axis">
            {t('FILE PATH', '文件路径')}
          </text>
          {Array.from({ length: s.turns }, (_, i) => i + 1).map((n) => (
            <g key={n}>
              <path
                d={'M' + x(n) + ' 60V' + height}
                stroke="var(--grid)"
                strokeDasharray="2 5"
              />
              {(n === 1 || n % 5 === 0) && (
                <text className="axis" x={x(n)} y={52} textAnchor="middle">
                  {n}
                </text>
              )}
            </g>
          ))}
          {paths.map((path, i) => {
            const choose = () => select(first.get(path))
            return (
              <g
                className="lane"
                key={path}
                tabIndex={0}
                role="button"
                onKeyDown={(e) => e.key === 'Enter' && choose()}
                onClick={choose}
              >
                <title>{path}</title>
                <rect
                  x="0"
                  width={width}
                  height="52"
                  y={y(i) - 33}
                  fill={selected?.path === path ? 'var(--zone)' : 'transparent'}
                />
                <path
                  d={'M0 ' + (y(i) - 33) + 'H' + width}
                  stroke="var(--line)"
                />
                <g
                  transform={'translate(21 ' + (y(i) - 12) + ')'}
                  color="var(--muted)"
                >
                  <Icon name="file" size={16} />
                </g>
                <text x="45" y={y(i)}>
                  {short(path, 22)}
                </text>
                <path
                  d={'M240 ' + y(i) + 'H' + (width - 18)}
                  stroke="var(--grid)"
                />
              </g>
            )
          })}
          <path d={'M230 0V' + height} stroke="var(--line)" />
          {s.boundaries.map((b, i) => {
            const start = starts[i]
            const count = Math.min(
              5,
              (s.boundaries[i + 1]?.turn ?? s.turns) - b.turn,
            )
            return (
              <g key={i} pointerEvents="none">
                <rect
                  x={start}
                  y={32}
                  width={stride * count}
                  height={height}
                  fill="var(--zone)"
                />
                <path
                  d={'M' + start + ' 29V' + height}
                  stroke="var(--green)"
                  strokeWidth="1.6"
                  strokeDasharray="5 5"
                />
                <rect
                  x={start - 48}
                  y={5}
                  width="96"
                  height="25"
                  rx="5"
                  fill="var(--tag)"
                />
                <text
                  x={start}
                  y="22"
                  textAnchor="middle"
                  style={{ fill: 'var(--green)', fontWeight: 600 }}
                >
                  /compact #{i + 1}
                </text>
              </g>
            )
          })}
          {matches.map(({ before, after, kind }, i) => {
            if (kind === 'modified_reread' && !changed) return null
            const a = x(before.turn),
              b = x(after.turn),
              base = y(rows.get(after.path)!)
            const d =
              'M' +
              a +
              ' ' +
              base +
              ' C' +
              (a + (b - a) * 0.19) +
              ' ' +
              (base - 37) +
              ' ' +
              (b - (b - a) * 0.19) +
              ' ' +
              (base - 37) +
              ' ' +
              b +
              ' ' +
              base
            return (
              <g
                key={i}
                className="arc"
                onClick={() => select(after)}
                fill="none"
              >
                <title>
                  {labels[kind]} · {after.path} · +{after.callOffset}
                </title>
                <path d={d} stroke="transparent" strokeWidth="13" />
                <path
                  d={d}
                  stroke={colors[kind]}
                  strokeDasharray={kind === 'modified_reread' ? '6 4' : ''}
                  strokeWidth={match?.after === after ? 3 : 2}
                />
              </g>
            )
          })}
          {reads.map((r, i) => {
            const m = byRead.get(r)
            const color =
              m && (changed || m.kind !== 'modified_reread')
                ? colors[m.kind]
                : 'var(--read)'
            return (
              <g
                key={i}
                className="marker"
                onClick={() => select(r)}
                transform={
                  'translate(' + x(r.turn) + ' ' + y(rows.get(r.path)!) + ')'
                }
              >
                <title>
                  {r.path} · {r.bytes} B · +{r.callOffset}
                </title>
                <rect
                  x="-10"
                  y="-11"
                  width="20"
                  height="22"
                  rx="6"
                  fill={color}
                  opacity=".14"
                />
                <rect
                  x="-6"
                  y="-7"
                  width="12"
                  height="14"
                  rx="3"
                  fill={color}
                />
              </g>
            )
          })}
        </svg>
      </div>
      <div className="hint">
        {t(
          'Select a file or arc to inspect a read',
          '点选文件或弧线查看读取详情',
        )}
        <span>
          {t('Recovery zone = calls +1 to +5', '恢复区为第 +1 至 +5 次调用')}
        </span>
      </div>
      {event && (
        <div className="inspector">
          <button
            onClick={() => select(undefined)}
            aria-label={t('Close', '关闭')}
          >
            <Icon name="close" />
          </button>
          <strong>{event.path}</strong>
          <p>
            {event.bytes} B · SHA-256 {event.digest.slice(0, 8)} · L
            {event.startLine}–{event.endLine} · {t('Turn', '轮次')}{' '}
            {match ? match.before.turn + ' → ' : ''}
            {event.turn}{' '}
            {event.interval > 0 && t('Call +', '调用 +') + event.callOffset}
          </p>
          {match
            ? labels[match.kind] +
              ' · ' +
              (match.kind === 'exact_echo'
                ? t('Same range and SHA-256', '行范围和摘要相同')
                : match.kind === 'overlapping_echo'
                  ? t('Identical lines in common range', '重叠行内容一致')
                  : t('Content changed, excluded', '内容有变，已排除')) +
              ' · ' +
              match.echoBytes +
              ' B'
            : t('No matching prior read', '无匹配的先前读取')}
        </div>
      )}
    </section>
  )
}
