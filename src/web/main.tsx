import { useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { demoSession, demoJsonl } from '../core/demoData'
import { parseSession } from '../core/parser'
import { analyzeSessions } from '../core/analyzer'
import { TimelineSvg } from './components/TimelineSvg'
import { ShareCard } from './components/ShareCard'
import { Icon, kb, download, type Translate } from './ui'
import './style.css'

function App() {
  const [zh, language] = useState(false),
    [light, theme] = useState(false),
    [safe, redact] = useState(false),
    [card, share] = useState(false)
  const [revision, bump] = useState(0)
  const [data, setData] = useState(() => [demoSession()]),
    [demo, setDemo] = useState(true),
    [index, pick] = useState(0),
    [error, fail] = useState(false),
    [drag, hover] = useState(false)
  const a = useMemo(() => analyzeSessions(data, safe), [data, safe])
  const t: Translate = (en, cn) => (zh ? cn : en)
  const warning = {
    malformed: t('Malformed JSON skipped', '跳过格式错误的 JSON'),
    unknown: t('Unknown record', '未知记录'),
    missing: t('Missing tool result', '工具结果缺失'),
    error: t('Tool error', '工具错误'),
    unmatched: t('Unmatched result', '无法匹配的结果'),
    invalid: t('Invalid tool data', '无效工具数据'),
  }
  async function load(files?: FileList | null) {
    if (!files?.length) return
    try {
      if (
        Array.from(files).some((f) => !f.name.toLowerCase().endsWith('.jsonl'))
      )
        throw Error()
      const parsed = await Promise.all(
        Array.from(files, async (f) => parseSession(await f.text())),
      )
      bump((v) => v + 1)
      setData(parsed)
      pick(0)
      setDemo(false)
      fail(false)
    } catch {
      fail(true)
    }
  }
  const call = t('Call +', '调用 +')
  const sessions = t('Sessions', '会话')
  return (
    <div className={light ? 'app light' : 'app'} lang={zh ? 'zh-CN' : 'en'}>
      <header>
        <nav>
          <div className="brand">
            <svg
              width="33"
              height="33"
              viewBox="0 0 34 34"
              fill="none"
              stroke="var(--green)"
              strokeWidth="3.5"
              strokeLinecap="round"
            >
              <path d="M28 7a14 14 0 1 0 0 20M24 11a8.3 8.3 0 1 0 0 12M19 16h-3v2h3" />
            </svg>
            CompactEcho<small>v0.1</small>
          </div>
          <div className="privacy">
            <Icon name="shield" />
            {t(
              '100% Local in Browser — Transcripts Never Leave Your Device',
              '100% 浏览器本地处理，记录绝不离开设备',
            )}
          </div>
          <div className="tools">
            <button onClick={() => language(!zh)}>
              <span className={!zh ? 'active' : ''}>EN</span> /{' '}
              <span className={zh ? 'active' : ''}>中文</span>
            </button>
            <button
              aria-label={t('Toggle theme', '切换主题')}
              onClick={() => theme(!light)}
            >
              <Icon name={light ? 'moon' : 'sun'} size={19} />
            </button>
            <a
              href="https://github.com/crz0614/compactecho"
              aria-label="GitHub"
            >
              <Icon name="github" size={21} />
            </a>
          </div>
        </nav>
      </header>
      <main>
        <h1>
          {t('See what your agent reads ', '看看你的智能体重复读取了')}
          <em>{t('twice.', '什么。')}</em>
        </h1>
        <div className="controls">
          <label
            className={'drop ' + (drag ? 'over' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              hover(true)
            }}
            onDragLeave={() => hover(false)}
            onDrop={(e) => {
              e.preventDefault()
              hover(false)
              load(e.dataTransfer.files)
            }}
          >
            <Icon name="upload" size={19} />
            {t('Drop .jsonl files or', '拖入 .jsonl 文件或')}{' '}
            <u>{t('browse', '选择文件')}</u>
            <input
              type="file"
              accept=".jsonl"
              multiple
              onChange={(e) => {
                load(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          <button
            onClick={() => {
              setData([demoSession()])
              setDemo(true)
              pick(0)
              fail(false)
            }}
          >
            <Icon name="demo" size={15} />
            {t('Load Synthetic Demo', '加载模拟示例')}
          </button>
          <label className="safe">
            <input
              type="checkbox"
              checked={safe}
              onChange={() => redact(!safe)}
            />
            {t('Share-Safe Redact', '安全分享脱敏')}
          </label>
          <button
            onClick={() =>
              download(
                new Blob([JSON.stringify(a, null, 2)], {
                  type: 'application/json',
                }),
                'compactecho.json',
              )
            }
          >
            <Icon name="download" />
            {t('Export JSON', '导出 JSON')}
          </button>
          <button className="primary" onClick={() => share(true)}>
            <Icon name="share" />
            {t('Export Share Card', '导出分享卡片')}
          </button>
        </div>
        <div className="notice" role="status">
          <span className="dot" />
          <strong>
            {demo
              ? t('Synthetic Demo Loaded', '已加载模拟示例')
              : a.sessions.length + ' ' + sessions}
          </strong>
          <span>
            {demo
              ? t(
                  '— Drop your own ~/.claude/projects/*/*.jsonl file anytime',
                  '— 随时拖入你的 ~/.claude/projects/*/*.jsonl 文件',
                )
              : t('Analyzed locally', '已在本地分析')}
          </span>
          {demo && (
            <button
              title={t('Download demo', '下载示例')}
              aria-label={t('Download demo', '下载示例')}
              onClick={() => download(new Blob([demoJsonl()]), 'demo.jsonl')}
            >
              <Icon name="download" size={14} />
            </button>
          )}
        </div>
        {error && (
          <p role="alert">
            {t(
              'Could not read files. Choose .jsonl files.',
              '读取失败，请选择 .jsonl 文件。',
            )}
          </p>
        )}
        <div className="stats">
          <article>
            <h3>
              <Icon name="echo" />
              {t('First-5-Call Echo Rate', '前五次调用重复率')}
            </h3>
            <strong>{a.recoveryEchoPct.toFixed(1)}%</strong>
            <p>
              {kb(a.recoveryEchoBytes)} / {kb(a.recoveryTotalReadBytes)}{' '}
              {t('in recovery', '恢复区读取')}
            </p>
          </article>
          <article>
            <h3>
              <Icon name="stack" />
              {t('Total Identical Echo Bytes', '重复字节总量')}
            </h3>
            <strong title={a.echoBytes + ' B'}>{kb(a.echoBytes)}</strong>
            <p>
              ~{Math.round(a.echoBytes / 4).toLocaleString('en-US')}{' '}
              {t('tokens · ~chars/4 heuristic', '词元 · 字符数/4 估算')}
            </p>
          </article>
          <article>
            <h3>
              <Icon name="compact" />
              {t('Compaction Boundaries', '压缩边界')}
            </h3>
            <strong>{a.compactionCount}</strong>
            <p>
              {a.echoCount} {t('total echoes', '次重复读取')}
            </p>
          </article>
          <article>
            <h3>
              <Icon name="shield" />
              {t('Modified Re-reads', '修改后重读')}
            </h3>
            <strong>{a.modifiedCount}</strong>
            <p>{t('Legitimate changes excluded', '已排除合理的内容变更')}</p>
          </article>
        </div>
        {a.sessions.length > 1 && (
          <select
            aria-label={sessions}
            value={index}
            onChange={(e) => pick(+e.target.value)}
          >
            {a.sessions.map((s, i) => (
              <option key={i} value={i}>
                {sessions} #{i + 1} · {s.turns} {t('turns', '轮')}
              </option>
            ))}
          </select>
        )}
        {!a.sessions[index].intervals.some((v) => v.reads.length) && (
          <p>
            {t(
              'No usable file reads found. Check parse health below.',
              '未找到可用的文件读取，请查看解析状态。',
            )}
          </p>
        )}
        <TimelineSvg
          key={
            revision +
            '-' +
            index +
            '-' +
            safe +
            '-' +
            demo +
            '-' +
            a.sessions[index].turns
          }
          s={a.sessions[index]}
          t={t}
        />
        <div className="lower">
          <section className="panel">
            <h2>
              <Icon name="chart" />
              {t('Hottest repeated files', '重复读取最多的文件')}
            </h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t('File path', '文件路径'),
                      t('Echoes', '重复次数'),
                      t('Echo bytes', '重复字节'),
                      t('Fastest', '最快返回'),
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {a.files.map((f) => (
                    <tr key={f.path}>
                      <td>{f.path}</td>
                      <td>{f.repeatCount}</td>
                      <td>
                        <div className="bar">
                          <b
                            style={{
                              width:
                                (80 * f.echoBytes) /
                                (a.files[0].echoBytes || 1),
                            }}
                          />
                          {kb(f.echoBytes)}
                        </div>
                      </td>
                      <td>
                        {call}
                        {f.fastestReturn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>
              <Icon name="compact" />
              {t('Compaction breakdown', '各次压缩明细')}
            </h2>
            {a.sessions.map((s, i) =>
              s.intervals.slice(1).map((v) => (
                <details key={i + '-' + v.index}>
                  <summary>
                    {a.sessions.length > 1 ? 'S' + (i + 1) + ' · ' : ''}/compact
                    #{v.index}
                    <strong>{v.recoveryEchoPct.toFixed(1)}%</strong>
                    <p>
                      {kb(v.recoveryEchoBytes)} / {kb(v.recoveryTotalReadBytes)}{' '}
                      · {t('first 5 calls', '前五次调用')}
                    </p>
                  </summary>
                  {v.recoveryMatches.map((m, j) => (
                    <p key={j}>
                      {call}
                      {m.after.callOffset} · {m.after.path} · {m.echoBytes} B
                    </p>
                  ))}
                </details>
              )),
            )}
          </section>
        </div>
        <details className="panel health">
          <summary>
            {t('Parse health', '解析状态')} · {a.warningCount}{' '}
            {t('warnings', '条警告')}
          </summary>
          {a.sessions.map((s, i) =>
            s.warnings.map((w, j) => (
              <p key={i + '-' + j}>
                {sessions} #{i + 1} · {t('Line', '行')} {w.line} ·{' '}
                {warning[w.code]}
              </p>
            )),
          )}
        </details>
      </main>
      {card && <ShareCard t={t} a={a} close={() => share(false)} />}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
