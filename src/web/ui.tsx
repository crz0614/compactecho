const paths = {
  shield: 'M12 2 3.5 5v6q0 7 8.5 11 8.5-4 8.5-11V5Z M8 11l3 3 5-5',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  upload: 'M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6',
  demo: 'M5 3v18l15-9Z',
  download: 'M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5',
  share: 'M9 8H4v13h16V8h-5M12 15V2M8 6l4-4 4 4',
  echo: 'M3 12h3l3-9 5 18 3-9h4',
  stack: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  compact: 'M3 5h18M3 19h18M3 12h7m-3-3 3 3-3 3m14-3h-7m3-3-3 3 3 3',
  timeline: 'M2 18h20M4 16Q12 -6 20 16M4 15v6m16-6v6',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h6',
  close: 'M5 5l14 14M5 19 19 5',
  chart: 'M4 4v16h17M9 15V9m5 6V4m5 11v-3',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v1',
  github:
    'M9 22v-4c-4 1-4-2-6-2m12 6v-4q0-2-1-2c6-1 8-6 5-10l-.2-4-4 2q-3-1-6 0L5 2v4q-5 8 5 10l-1 2',
}
export function Icon({
  name,
  size = 17,
}: {
  name: keyof typeof paths
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  )
}
export const kb = (b: number) =>
  b >= 1000 ? (b / 1000).toFixed(1) + ' KB' : b + ' B'
export const short = (p: string, n = 26) =>
  p.length <= n ? p : p.slice(0, 6) + '…' + p.slice(7 - n)
export type Translate = (en: string, zh: string) => string
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
