import { useRef } from 'react'
import type { AggregateAnalysis } from '../../core/types'
import { redactHomePath } from '../../core/redactor'
import { Icon, kb, short, download, type Translate } from '../ui'
export function ShareCard({
  a,
  t,
  close,
}: {
  a: AggregateAnalysis
  t: Translate
  close: () => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const windows = a.sessions.flatMap((s) => s.intervals.slice(1))
  const step = 390 / Math.max(1, windows.length)
  function save(png: boolean) {
    const blob = new Blob(
      [new XMLSerializer().serializeToString(ref.current!)],
      { type: 'image/svg+xml;charset=utf-8' },
    )
    if (!png) return download(blob, 'compactecho.svg')
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 1200
      canvas.height = 630
      canvas.getContext('2d')!.drawImage(img, 0, 0)
      URL.revokeObjectURL(img.src)
      canvas.toBlob((b) => b && download(b, 'compactecho.png'))
    }
    img.src = URL.createObjectURL(blob)
  }
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={close}
    >
      <div className="panelhead">
        <h2>{t('Share card', '分享卡片')}</h2>
        <button onClick={close} aria-label={t('Close', '关闭')}>
          <Icon name="close" />
        </button>
      </div>
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width="1200"
        height="630"
        viewBox="0 0 1200 630"
        fontFamily="monospace"
        fontSize="24"
        fill="#f6f5ee"
      >
        <rect width="1200" height="630" fill="#141718" />
        <text x="60" y="85" fontSize="38" fontWeight="bold">
          CompactEcho
        </text>
        <text x="60" y="253" fill="#6ee6b4" fontSize="108">
          {a.recoveryEchoPct.toFixed(1)}%
        </text>
        <text x="60" y="305">
          {t('First-5-call echo rate', '前五次调用重复率')}
        </text>
        <text x="60" y="367">
          {kb(a.echoBytes)} · {a.echoCount} {t('echoes', '次重复')}
        </text>
        <path d="M60 490h390" stroke="#55615f" />
        {windows.map((v, i) => {
          const start = 60 + i * step
          return (
            <g key={i}>
              <path
                d={'M' + (start + step / 2) + ' 405v95'}
                stroke="#6ee6b4"
                strokeDasharray="6 4"
                strokeWidth={Math.min(step / 5, 3)}
              />
              {v.recoveryEchoBytes > 0 && (
                <path
                  d={
                    'M' +
                    start +
                    ' 490q' +
                    step / 2 +
                    ' ' +
                    -1.75 * v.recoveryEchoPct +
                    ' ' +
                    step +
                    ' 0'
                  }
                  stroke="#ff8068"
                  strokeWidth={Math.min(step / 4, 5)}
                  fill="none"
                />
              )}
            </g>
          )
        })}
        <text x="565" y="85" fill="#adb7b7">
          {t('Hottest repeated files', '重复读取最多的文件')}
        </text>
        {a.files.slice(0, 4).map((f, i) => (
          <g key={i} transform={'translate(565 ' + (166 + i * 98) + ')'}>
            <text fontSize="22">{short(redactHomePath(f.path), 26)}</text>
            <text x="575" textAnchor="end">
              {kb(f.echoBytes)}
            </text>
            <rect
              y="19"
              width={(565 * f.echoBytes) / (a.files[0].echoBytes || 1)}
              height="11"
              rx="4"
              fill="#ff8068"
            />
          </g>
        ))}
        <path d="M60 535h1080" stroke="#444" />
        <text x="60" y="588" fill="#6ee6b4">
          crz0614.github.io/compactecho
        </text>
      </svg>
      <div className="actions">
        <button onClick={() => save(false)}>
          {t('Download SVG', '下载 SVG')}
        </button>
        <button className="primary" onClick={() => save(true)}>
          {t('Download PNG', '下载 PNG')}
        </button>
      </div>
    </dialog>
  )
}
