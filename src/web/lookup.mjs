import { maxBytes, parseReport } from '../../plugins/compact-tests/report.mjs'

import { pytestFields } from '../../plugins/compact-tests/answer.mjs'

const $ = id => document.getElementById(id)
const text = (id, value) => { $(id).textContent = value }
const query = $('query')
const perPage = 12
let en = false, page = 0, revision = 0, name = '', report, matches = [], problem = ''
const t = (zh, english) => en ? english : zh

const sample = Array.from({length: 100}, (_, i) => {
  const item = ['cart total','currency conversion','stock reservation','coupon eligibility','shipping zone'][i % 5]
  return ' ✓ tests/checkout.test.ts > ' + item + ' > sku-' + String(i).padStart(3,'0') + ' ' + (i === 49 ? 132 : 1 + (i*13%37)) + 'ms'
}).concat(' Test Files  1 passed (1)', ' Tests  100 passed (100)').join('\n')

function plot() {
  const canvas = document.querySelector('canvas')
  const w = canvas.clientWidth, h = canvas.clientHeight
  const scale = Math.min(3, devicePixelRatio || 1)
  canvas.width = w*scale
  canvas.height = h*scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale,scale)
  if (!report) return
  const n = Math.min(report.rows.length,Math.max(1,Math.floor(w/4)))
  const bins = new Float32Array(n), active = new Set()
  const bin = i => Math.floor(i * n / report.rows.length)
  for (const r of matches) active.add(bin(r.number-1))
  report.rows.forEach((r,i) => { bins[bin(i)] = Math.max(bins[bin(i)],r.ms) })
  const max = Math.max(1,...bins)
  bins.forEach((v,i) => {
    const height = report.vitest ? 5 + (h-6)*Math.sqrt(v/max) : h*0.72
    ctx.fillStyle = !active.has(i) ? '#3a5c52' : v>=100 ? '#f4bb62' : '#79e7b4'
    ctx.fillRect(i*w/n,h-height,Math.max(2,Math.min(10,w/n-1.5)),height)
  })
}

function render() {
  const needle = query.value.trim()
  const position = /^#[0-9]+$/.test(needle) ? Number(needle.slice(1)) : null
  const all = report?.rows ?? []
  matches = all.filter(r => position===null ? r.id.includes(needle) : r.number === position)
  text('source', name || t('示例日志 · 结算流程', 'Sample log · Checkout'))
  text('status', report ? (report.vitest ? 'Vitest' : 'pytest') + '  ✓ ' + all.length + t(' 项通过',' passed') : '')
  text('count', needle ? t('匹配 '+matches.length+' 项，共 '+all.length+' 项',matches.length+' of '+all.length+' matched') : t('按日志顺序 · '+all.length+' 项', all.length+' tests in report order'))
  $('reset').hidden = !name && !problem
  $('alert').hidden = !problem
  text('alert', !problem ? '' : problem==='large' ? t('文件超过 2 MiB，请选择较小的日志。','File exceeds 2 MiB. Choose a smaller report.') : t('无法验证通过记录。请检查日志是否完整、无颜色控制符且全部通过。','Could not verify this report. Choose a complete, uncolored, all-passing verbose log.'))
  const list = $('list')
  list.replaceChildren()
  const pages = Math.max(1, Math.ceil(matches.length/perPage))
  if (!matches.length) {
    const empty = document.createElement('p')
    empty.textContent = problem ? t('请重新选择文件。','Choose another file.') : t('没有匹配项。试试更短的关键词，或输入 #50。','No matches. Try a shorter keyword or #50.')
    list.append(empty)
  }
  for (const r of matches.slice(page*perPage, (page+1)*perPage)) {
    const detail=document.createElement('details'), summary=document.createElement('summary')
    const num=document.createElement('i'), label=document.createElement('span'), time=document.createElement('em')
    num.textContent='#'+r.number
    if (needle && position===null) {
      const index=r.id.indexOf(needle), hit=document.createElement('mark')
      hit.textContent=needle
      label.append(r.id.slice(0,index),hit,r.id.slice(index+needle.length))
    } else label.textContent=r.id
    time.textContent=report.vitest ? r.ms+' ms' : '✓'
    if (r.ms>=100) time.style.color='#965000'
    const raw=document.createElement('pre')
    raw.textContent=report.lines[r.i]
    summary.append(num,label,time)
    detail.append(summary)
    if (!report.vitest) {
      const values = pytestFields(r)
      if (values) {
        const fields = document.createElement('dl')
        for (const [key, label] of [['function',t('函数名','Function')],['parameter',t('参数','Parameter')]]) {
          if (values[key] === undefined) continue
          const term = document.createElement('dt'), value = document.createElement('dd')
          term.textContent = label
          value.textContent = values[key]
          fields.append(term,value)
        }
        detail.append(fields)
      }
    }
    detail.append(raw)
    list.append(detail)
  }
  $('prev').disabled = page === 0
  $('next').disabled = page + 1 >= pages
  text('page',(page+1)+' / '+pages)
  plot()
}
function ui() {
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  document.title='CompactEcho · '+t('离线测试查询','Offline test lookup')
  text('title', t('查找测试','Find a test'))
  text('openText',t('打开日志','Open log'))
  text('privacy',t('仅在本机读取 · 不上传文件','Local processing only · No uploads'))
  text('guide',t('拖入 pytest 或 Vitest 的完整通过日志。支持无颜色的详细输出，最大 2 MiB。','Drop a complete, all-passing pytest or Vitest log. Verbose, uncolored output up to 2 MiB.'))
  text('lang',t('English','中文'))
  text('drop',t('松开以打开日志','Drop to open log'))
  text('reset',t('清除文件并恢复示例','Clear file and restore sample'))
  text('note', report && !report.vitest
    ? t('展开查看函数名、参数和日志原文。点击字段即可选中。','Open a result to see the function, parameter and original line. Click a value to select it.')
    : t('点击测试展开原文。图中橙色表示耗时达到 100 ms。','Open any test to see its source line. Amber marks 100 ms or more.'))
  $('prev').ariaLabel=t('上一页','Previous page')
  $('next').ariaLabel=t('下一页','Next page')
  query.placeholder=t('按名称、参数搜索，或输入 #50 定位序号','Search by ID or parameter, or use #50')
  query.setAttribute('aria-label',query.placeholder)
  render()
}
async function load(file) {
  const version = ++revision
  let parsed, error=''
  try {
    if (file?.size > maxBytes) error='large'
    else {
      const raw = file ? new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()) : sample
      parsed = parseReport(raw.replaceAll('\r\n','\n'))
      if (!parsed) error='invalid'
    }
  } catch { error='invalid' }
  if (version !== revision) return
  report=parsed
  report?.rows.forEach((row,i)=> { row.number=i+1 })
  name=file?.name || ''
  problem=error
  page=0
  query.value=''
  query.disabled=!!error
  ui()
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{ if(e.target.files.length) load(e.target.files[0]); e.target.value='' }
$('lang').onclick=()=>{en=!en;ui()}
$('reset').onclick=()=>load()
$('prev').onclick=()=>{page--;render();query.focus()}
$('next').onclick=()=>{page++;render();query.focus()}
query.oninput=()=>{page=0;render()}
window.onresize=plot
window.ondragover=e=>{e.preventDefault();$('drop').hidden=false}
window.ondragleave=e=>{if (!e.relatedTarget) $('drop').hidden=true}
window.ondrop=e=>{e.preventDefault();$('drop').hidden=true;const file=e.dataTransfer.files[0];if(file)load(file)}
load()
