import {
  host,
  useValue,
  useQuery,
  ROUTES_AREA,
  SIDEBAR_NAV_AREA,
  PALETTE_AREA,
} from '@hermes/plugin-sdk'
import { createElement, useRef, useLayoutEffect, useState } from 'react'

// Renderer shared by the plugin and the standalone fictional city.
const labs = [
  ['Local', '#f26398', /^local[.: -]/i],
  ['Anthropic', '#9795ff', /^claude/i],
  ['OpenAI', '#65edf2', /^(gpt|chatgpt|codex|o[134](?:-|$))/i],
  ['xAI', '#ffc05b', /^grok/i],
  ['Google', '#54f2af', /^(gemini|gemma)/i],
  ['Mistral', '#ff977c', /^(mi[ns]tral|mixtral|codestral|devstral)/i],
  ['DeepSeek', '#65a3ff', /^deepseek/i],
  ['Qwen', '#cf9fff', /^qwen/i],
  ['Meta', '#7bf59f', /^llama/i],
  ['NVIDIA', '#cded79', /^(nemotron|nvidia)/i],
  ['Z.ai', '#fa92da', /^glm/i],
  ['Other', '#aac0d8', /.*/],
]
const labOf = (name) => labs.find((l) => l[2].test(name))[0]
const ink = (name) => labs.find((l) => l[0] === name)?.[1] || '#6cedee'
const fmt = (n) =>
  Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 }).format(n)
const exact = (n) => n.toLocaleString('en-US')
const pct = (n, total) =>
  !n || !total ? '0%' : n / total < 0.001 ? '<0.1%' : ((100 * n) / total).toFixed(1) + '%'
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const dateLabel = (t, hour = false) =>
  new Date(t * 1000).toLocaleString(
    'en-US',
    hour
      ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  )
const sum = (list) => list.reduce((a, b) => a + b, 0)
const metrics = ['Traffic', 'Fresh', 'Output', 'Calls']
const explain = [
  'Input + cache reads + writes + output',
  'Traffic minus cache reads',
  'Generated tokens, including reported reasoning',
  'Recorded model requests',
]
function measure(r, lens) {
  return [r[2] + r[3] + r[4] + r[5], r[2] + r[4] + r[5], r[5], r[6]][lens]
}
function midnight(t, offset = 0) {
  const d = new Date(t * 1000)
  d.setDate(d.getDate() + offset)
  d.setHours(0, 0, 0, 0)
  return d.getTime() / 1000
}
function demoData() {
  const now = Date.UTC(2026, 5, 30, 18) / 1000,
    rows = []
  for (let d = 0; d < 125; d++)
    for (let k = 0; k < 6; k++) {
      const t = now - (124 - d) * 86400 - (5 - k) * 14400
      function add(name, w, cache) {
        if (w <= 0) return
        const n = Math.round(
          w * (1200 + 720 * Math.sin(d * 0.49 + k * 2) ** 2) * (1 + 0.38 * Math.cos(d * 0.79)),
        )
        rows.push([
          t,
          name,
          n,
          Math.round(n * cache),
          Math.round(n * 0.18),
          Math.round(n * 0.66),
          Math.ceil(n / 8000),
          t,
        ])
      }
      add('local-orbit', d < 105 ? 10 : 0, 1.5)
      add('claude-sable', d < 93 ? 26 : 3, 6)
      if (d >= 66) add('claude-iris', d < 114 ? 32 : 18, 4)
      if (d > 18) add('gpt-dawn', d < 74 ? 12 : 5, 9)
      if (d > 82) add('gpt-zenith', d > 110 ? 55 : 28, 14)
      if (d < 87) add('grok-sun', d < 45 ? 34 : 7, 3)
      if (d > 93) add('grok-ember', 6, 2)
      if (d > 100) add('gemini-tide', d > 115 ? 44 : 15, 4)
    }
  return { now, rows, skipped: 0, demo: true }
}
// A frame is an inclusive snapshot over half-open intervals. No model roster from the future.
function timeline(data, s) {
  const end = data.now + 1,
    hour = s.period === '24H',
    all = s.period === 'All',
    days = parseInt(s.period)
  const first = data.rows.reduce((t, r) => Math.min(t, r[0]), data.now)
  const start = all ? midnight(first) : hour ? end - 86400 : midnight(data.now, 1 - days)
  const prior = hour ? start - 86400 : all ? start : midnight(start, -days)
  const cuts = [start]
  let t = start
  while (t < end) {
    t = Math.min(end, hour ? t + 3600 : midnight(t, 1))
    cuts.push(t)
  }
  const frames = cuts.length - 1
  const step = Math.min(frames, s.step ?? frames)
  const until = cuts[step],
    rolling = s.mode === 'Rise & Fade',
    low = rolling ? cuts[Math.max(0, step - (hour ? 4 : 7))] : start
  const bins = cuts.slice(1).map(() => new Map()),
    current = new Map(),
    previous = new Map(),
    seen = new Set(),
    debut = new Map()
  const add = (map, k, n) => map.set(k, (map.get(k) || 0) + n)
  let cache = 0,
    traffic = 0,
    approx = 0,
    requests = 0
  for (const r of data.rows) {
    const [time, name] = r,
      lab = labOf(name),
      v = measure(r, s.lens)
    if (time >= until || (s.filter && s.filter !== lab)) continue
    if (time >= prior && time < start && v) add(previous, name, v)
    if (v) {
      seen.add(lab)
      debut.set(name, Math.min(time, debut.get(name) ?? time))
    }
    if (time >= start && v) {
      let a = 0,
        b = step
      while (a + 1 < b) {
        const j = (a + b) >> 1
        if (cuts[j] <= time) a = j
        else b = j
      }
      add(bins[a], s.filter ? name : lab, v)
    }
    if (time < low) continue
    cache += r[3]
    traffic += measure(r, 0)
    requests += r[6]
    if (r[7] < time) approx += v
    if (v) add(current, name, v)
  }
  const echo = s.echo && !all && step === frames && !rolling && !s.playing
  const groups = labs
    .filter(([name]) => seen.has(name))
    .map(([name, color]) => {
      const models = [...new Set([...current.keys(), ...(echo ? previous.keys() : [])])]
        .filter((m) => labOf(m) === name)
        .sort((a, b) => debut.get(a) - debut.get(b) || a.localeCompare(b))
      const parts = models.map((m, i) => ({
        name: m,
        lab: name,
        color,
        n: current.get(m) || 0,
        old: echo ? previous.get(m) || 0 : 0,
        tint: 0.47 + (0.51 * (i + 1)) / models.length,
      }))
      return {
        name,
        color,
        lab: name,
        parts,
        n: sum(parts.map((x) => x.n)),
        old: sum(parts.map((x) => x.old)),
      }
    })
  const total = sum([...current.values()])
  return {
    step,
    frames,
    cuts,
    bins,
    groups,
    current,
    total,
    low,
    until,
    hour,
    cache,
    traffic,
    requests,
    approx,
    echo,
  }
}
const hex = (x, y, w, h) =>
  `${x - w},${y} ${x - w * 0.72},${y - h} ${x + w * 0.72},${y - h} ${x + w},${y} ${x + w * 0.72},${y + h} ${x - w * 0.72},${y + h}`
const diamond = (x, y, w, h) => `${x - w},${y} ${x},${y - h} ${x + w},${y} ${x},${y + h}`
function text(x, y, label, color = '#e9f1ff', size = 12, bold = 600) {
  return `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${size}" font-weight="${bold}">${esc(label)}</text>`
}
function pipe(d, color, active, pulse) {
  return `<g fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="${color}"><path d="${d}" stroke-width="13" opacity=".08"/><path d="${d}" stroke-width="6" opacity=".23"/><path d="${d}" stroke-width="2" opacity=".84"/>${active ? `<path class="flow" d="${d}" stroke="white" stroke-width="2" stroke-dasharray="12 41"/>` : ''}${pulse ? `<path class="burst" d="${d}" stroke="white" stroke-width="6" pathLength="100" stroke-dasharray="16 120"/>` : ''}</g>`
}
function backdrop(w, h, y) {
  let svg = `<defs><radialGradient id="sky" cx="50%" cy="60%" r="65%"><stop stop-color="#252955"/><stop offset="1" stop-color="#06071a"/></radialGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#111532" stop-opacity=".48"/><stop offset="1" stop-color="#05061a"/></linearGradient><pattern id="stripe" width="2" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H2" stroke="#ffffff" opacity=".16"/></pattern></defs><rect width="100%" height="100%" fill="url(#sky)"/>`
  for (let i = 1; i <= 92; i++) {
    let b = 8 + Math.abs(Math.sin(i * 611) * Math.cos(i * 0.5)) * 52
    svg += `<circle cx="${(i * 177.13) % w}" cy="${(i * 793) % (y - 16)}" r="${i % 3 === 0 ? 1 : 0.6}" fill="#95bfff" opacity=".55"/><rect x="${((i - 1) * w) / 92}" y="${y - b}" width="${w / 95}" height="${b}" fill="#080b24" opacity=".42"/>`
  }
  svg += `<rect y="${y}" width="100%" height="${h - y}" fill="url(#floor)"/><path d="M0 ${y}H${w}" stroke="#6cedee" stroke-width="5" opacity=".17"/><path d="M0 ${y}H${w}" stroke="#6cedee" opacity=".54"/>`
  for (let i = -17; i <= 17; i++)
    svg += `<path d="M${w / 2 + (i * w) / 32} ${y}L${w / 2 + (i * w) / 11} ${h}" stroke="#485482" opacity=".26"/>`
  for (let j = 1; j <= 12; j++)
    svg += `<path d="M0 ${y + (h - y) * (j / 12) ** 1.7}H${w}" stroke="#626b9a" opacity=".21"/>`
  return svg
}
function tower(g, x, base, width, height, max, small, share, privateMode) {
  const w = width,
    z = w * 0.3,
    c = g.color,
    scale = height / max,
    top = base - g.n * scale
  let svg = `<g><polygon points="${diamond(x, base + 5, w * 1.32, z * 1.45)}" stroke="${c}" fill="${c}" fill-opacity=".09" opacity=".64"/><polygon points="${diamond(x, base, w + 4, z + 2)}" fill="#121329" stroke="${c}"/>`
  let y = base
  for (const p of g.parts || [g]) {
    if (!p.n) continue
    const b = y
    y -= p.n * scale
    const pts = `${x - w},${y} ${x},${y + z} ${x + w},${y} ${x + w},${b} ${x},${b + z} ${x - w},${b}`
    svg += `<g>${privateMode ? '' : `<title>${esc(p.name)} · ${exact(p.n)}</title>`}<polygon points="${pts}" fill="${p.color}"/><polygon points="${pts}" fill="#050621" opacity="${1 - (p.tint || 1)}"/><polygon points="${x},${y + z} ${x + w},${y} ${x + w},${b} ${x},${b + z}" fill="#08102a" opacity=".28"/><polygon points="${pts}" fill="url(#stripe)"/><path d="M${x - w} ${y}l${w} ${z} ${w} ${-z}" fill="none" stroke="#fff" opacity=".55"/>`
    if (!small && !privateMode && g.parts?.length > 1 && b - y > 27 && w > 36) {
      const id = p.name.replace(/^(claude-|gpt-|gemini-|grok-)/i, '')
      svg += text(
        x - w * 0.48,
        (y + b + z) / 2 + 3,
        id.slice(0, Math.floor(w / 5.8)),
        p.tint < 0.73 ? 'white' : '#050922',
        9,
      )
    }
    svg += '</g>'
  }
  if (g.n)
    svg += `<polygon points="${diamond(x, top, w, z)}" fill="${c}" stroke="#e8faff"/><polygon points="${diamond(x, top, w, z)}" fill="white" opacity=".32"/>`
  if (g.old) {
    const o = base - g.old * scale
    svg += `<g fill="none" stroke="${c}" stroke-dasharray="4 4"><polygon points="${diamond(x, o, w + 4, z + 2)}"/><path d="M${x - w - 4} ${base}V${o}M${x + w + 4} ${base}V${o}"/></g>`
  }
  const label = base - Math.max(g.n, g.old) * scale - z - 36
  svg += `<path d="M${x} ${top - z}V${label + 20}" stroke="${c}" opacity=".6"/><circle cx="${x}" cy="${label + 20}" r="2" fill="${c}"/>`
  return (
    svg +
    text(
      x,
      label - 4,
      g.name.length > (small ? 11 : 15) ? g.name.slice(0, small ? 10 : 13) + '…' : g.name,
      c,
      small ? 12 : 14,
      700,
    ) +
    text(
      x,
      label + 11,
      g.n ? (privateMode ? share : fmt(g.n)) : g.old ? 'Previous' : 'Faded',
      '#ecf6ff',
      small ? 11 : 12,
    ) +
    '</g>'
  )
}
function skyline(f, s, width, card = false) {
  const small = width < 640,
    w = small ? Math.max(294, width) : Math.max(730, Math.min(width, 1170)),
    h = small ? 356 : 486
  const mid = w / 2,
    core = h - 57,
    base = core - (small ? 85 : 99),
    height = base - (small ? 74 : 88)
  const mode = card ? 'By Lab' : s.view,
    shareOnly = card && !s.amounts
  let entries = f.groups
  if (card) entries = entries.filter((g) => g.n > 0 || (f.echo && g.old > 0))
  if (mode === 'By Model') entries = f.groups.flatMap((g) => g.parts).sort((a, b) => b.n - a.n)
  if (mode === 'Hermes Direct')
    entries = [
      {
        name: metrics[s.lens],
        n: f.total,
        old: sum(f.groups.map((g) => g.old)),
        color: '#6cedee',
        parts: f.groups,
      },
    ]
  const capacity = card ? 6 : Math.max(2, Math.floor(w / (small ? 103 : 121)))
  if (entries.length > capacity) {
    const sorted = entries.slice().sort((a, b) => b.n - a.n),
      tail = sorted.slice(capacity - 1)
    entries = [
      ...sorted.slice(0, capacity - 1),
      {
        name: 'Rest',
        color: '#aac0d8',
        n: sum(tail.map((x) => x.n)),
        old: sum(tail.map((x) => x.old)),
      },
    ]
  }
  const max = Math.max(1, ...entries.map((x) => Math.max(x.n, x.old))),
    gap = w / Math.max(1, entries.length),
    size = Math.min(gap * 0.244, small ? 35 : mode === 'Hermes Direct' ? 86 : 52)
  let back = '',
    front = ''
  entries.forEach((g, i) => {
    const x = (i + 0.5) * gap,
      lineY = core - Math.min(55, Math.max(0, 55 - (125 * Math.abs(mid - x)) / w))
    const delta = Math.sign(x - mid) * Math.min(19, Math.abs(mid - x) / 3)
    back += pipe(
      `M${mid} ${core}L${mid + delta} ${lineY}H${x - delta}L${x} ${base + size * 0.44}`,
      g.color,
      g.n,
      s.pulse?.has(g.lab) || (mode === 'Hermes Direct' && s.pulse?.size),
    )
    front += tower(
      g,
      x,
      base,
      size,
      height,
      max,
      small,
      card && !shareOnly ? fmt(g.n) : pct(g.n, f.total),
      card,
    )
  })
  const total = shareOnly ? (f.total ? '100%' : '0%') : fmt(f.total)
  const caption = card
    ? `${s.demo ? 'DEMO · ' : ''}TOKEN GRID / HERMES · ${metrics[s.lens].toUpperCase()} · ${s.period}${f.step !== f.frames ? ' REPLAY' : ''}`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Token Grid • ${total} • ${mode}" viewBox="0 0 ${w} ${h}" width="100%" style="display:block">${backdrop(w, h, Math.round(base * 0.69))}${back}${front}${pipe(`M6 ${h - 21}H${mid - (small ? 74 : 102)}L${mid} ${core}`, '#6cedee', f.total > 0, s.pulse?.size)}
 <polygon points="${hex(mid, core, small ? 57 : 76, 19)}" fill="#080c21" stroke="#6cedee" stroke-width="2"/><polygon points="${hex(mid, core, small ? 52 : 70, 15)}" fill="#10263b" stroke="#326275"/>${text(mid, core - 2, 'HERMES CORE', '#b7fbff', 10)}${text(mid, core + 11, total, '#6cedee', 12)}
 ${!f.total ? text(mid, base - 90, 'No activity in this frame', '#b6cee9', 13) : ''}${card ? text(w * 0.75, h - 17, caption, '#cee6fb', 13) : !small ? text(w * 0.79, h - 19, 'TOKEN GRID   /   ' + metrics[s.lens].toUpperCase(), '#8498ba', 10) : ''}</svg>`
}
// One band per lab (or per model when a lab is selected). Do not paint future bins.
function river(f, s, big = false) {
  const w = 1000,
    h = big ? 286 : 112,
    dx = w / f.frames,
    cumulative = big && s.run === 'Cumulative',
    share = !big && s.era === 'Share'
  const keys = [...new Set(f.bins.flatMap((b) => [...b.keys()]))].sort()
  const acc = new Map()
  const stacks = f.bins.slice(0, f.step).map((bin) =>
    keys.map((k) => {
      const n = (bin.get(k) || 0) + (cumulative ? acc.get(k) || 0 : 0)
      acc.set(k, n)
      return n
    }),
  )
  const totals = stacks.map(sum),
    peak = Math.max(1, ...totals)
  let paths = ''
  const y = totals.map(() => h)
  keys.forEach((key, i) => {
    const color = s.filter ? ink(s.filter) : ink(key),
      upper = [],
      lower = []
    stacks.forEach((v, j) => {
      const foot = y[j]
      y[j] -= (h * v[i]) / (share ? totals[j] || 1 : peak)
      const x = j * dx
      if (big) {
        if (v[i])
          paths += `<rect x="${x}" width="${dx * 0.89}" y="${y[j]}" height="${foot - y[j]}" fill="${color}" opacity="${s.filter ? 0.45 + (0.55 * (i + 1)) / keys.length : 0.94}"><title>${esc(key)} · ${exact(v[i])}</title></rect>`
      } else {
        upper.push(`${x},${y[j]} ${x + dx},${y[j]}`)
        lower.unshift(`${x + dx},${foot} ${x},${foot}`)
      }
    })
    if (!big)
      paths += `<polygon points="${upper.join(' ')} ${lower.join(' ')}" fill="${color}" opacity="${s.filter ? 0.4 + (0.6 * (i + 1)) / keys.length : 0.9}"><title>${esc(key)}</title></polygon>`
  })
  return `<svg class="river" aria-label="Select time on chart" viewBox="0 0 1000 ${h}" width="100%" height="${big ? 260 : 88}" preserveAspectRatio="none"><path d="M0 ${h / 2}H1000" stroke="#333a59"/>${paths}<path d="M${f.step * dx - 1} 0V${h}" stroke="#fff" stroke-width="2"/></svg>`
}
const styles = `
.tg{--a:var(--portal-text-brand,var(--theme-primary,#6cedee));--line:var(--ui-stroke-secondary,#303453);--dim:var(--ui-text-secondary,#a8b4d2);color:var(--ui-text-primary,#eff2ff);font:14px/1.5 system-ui,sans-serif;max-width:1260px;margin:auto;padding:18px;box-sizing:border-box;container-type:inline-size;font-variant-numeric:tabular-nums}

.tg *{box-sizing:border-box}
.tg h1{font:750 22px system-ui;letter-spacing:.035em;margin:0}
.tg h1 span{color:var(--a)}
.tg small,.tg .tag{font:11px/1.55 ui-monospace,monospace;letter-spacing:.035em;color:var(--dim)}
.tg .tag{text-transform:uppercase}
.tg .bar,.tg .group,.tg .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tg .bar{justify-content:space-between;margin:10px 0}
.tg .group{gap:2px;border:1px solid var(--line);border-radius:8px;padding:3px}
.tg button,.tg select,.tg summary{cursor:pointer;font:600 12px/1.4 ui-monospace,monospace;letter-spacing:.01em;color:inherit}
.tg button,.tg select{background:transparent;border:1px solid var(--line);padding:6px 11px;border-radius:5px}
.tg option{color:CanvasText;background:Canvas}
.tg .group button{border:none}
.tg button:hover,.tg summary:hover{color:var(--a)}
.tg button[aria-pressed=true],.tg button.main{background:var(--portal-surface-brand,var(--theme-primary,#6cedee));color:var(--portal-text-on-brand,#071121)}
.tg button.play{background:#9996ff;color:#080b27}
.tg :focus-visible{outline:2px solid var(--a);outline-offset:2px}
.tg button:disabled{opacity:.4;cursor:default}
.tg .stage{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#06071a;color:#e7efff}
.tg .tag.on,.tg .num{color:var(--a)}
.tg .track{flex:1;min-width:90px;accent-color:var(--a);cursor:pointer}
.tg .river{background:#0c0f29;display:block;cursor:crosshair;border-radius:5px}
.tg .stats,.tg .cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}
.tg .cards{grid-template-columns:1fr 1fr}
.tg article,.tg details{border:1px solid var(--line);border-radius:10px;padding:12px;min-width:0}
.tg .num{font:650 22px/1.5 ui-monospace,monospace}
.tg .cards article{border-left:3px solid var(--c)}
.tg .cards button{color:var(--c);padding:3px 5px}
.tg .cards .bar{margin:0 0 6px}
.tg .line{display:flex;gap:12px;justify-content:space-between;font:12px/1.85 ui-monospace,monospace}
.tg .line span:first-child{overflow-wrap:anywhere}
.tg .line span:last-child{white-space:nowrap}
.tg .band{height:6px;display:flex;gap:1px;overflow:hidden;margin:10px 0}
.tg .note{border-top:1px solid var(--line);padding-top:10px}
.tg .flow{animation:tgmove 2.2s linear infinite}
.tg .burst{animation:tgmove .75s linear 1 both}
.tg .muted{color:var(--dim)}
.tg .still *{animation:none!important}
.tg .off{display:none}
.tg .notice{font:12px ui-monospace,monospace;color:var(--a)}
.tg .banner{padding:12px 0}
.tg .run{padding:18px}
.tg .badge{border-radius:5px;border:1px solid var(--line);padding:2px 7px}
.tg .check{font-size:12px}
.tg input{accent-color:var(--a)}

@keyframes tgmove{to{stroke-dashoffset:-106}
}

@media(prefers-reduced-motion:reduce){.tg *{animation:none!important}
}

@container (max-width:700px){.tg .stats{grid-template-columns:1fr 1fr}
.tg .cards{grid-template-columns:1fr}
.tg button,.tg select{padding:6px 7px;font-size:11px}
.tg .group{flex-wrap:wrap}
.tg .num{font-size:19px}
.tg article{padding:9px}
.tg .bar{gap:6px}
.tg h1{font-size:19px}
}

`
function saveCard(f, s) {
  const svg = skyline(f, { ...s, pulse: null }, 1100, true)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'token-grid.svg'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function ledger(f, s) {
  return f.groups
    .map(
      (
        g,
      ) => `<article style="--c:${g.color}"><div class="bar"><button data-filter="${g.name}" aria-label="Focus ${g.name}">${g.name} ${s.filter ? '×' : '↗'}</button><b title="${exact(g.n)}">${fmt(g.n)} · ${pct(g.n, f.total)}</b></div>
 ${f.echo ? `<small>Previous ${fmt(g.old)} · ${g.old ? ((g.n / g.old - 1) * 100).toFixed(1) + '%' : g.n ? 'New' : '—'}</small>` : ''}
 <div class="band">${g.parts.map((p) => `<i style="flex:${p.n};background:${p.color};opacity:${p.tint}"></i>`).join('')}</div>
 ${g.parts.map((p) => `<div class="line"><span>${esc(p.name)}</span><span>${exact(p.n)}${f.echo ? ' / ' + exact(p.old) : ''}</span></div>`).join('') || '<small>Faded · no activity</small>'}</article>`,
    )
    .join('')
}
function emptyState(live, status) {
  if (live?.skipped > 0) {
    const n = Number(live.skipped)
    return `<h2>No valid usage to display</h2><p>${n} invalid ${n === 1 ? 'row' : 'rows'} omitted. Usage may be missing.</p>`
  }
  if (live) return '<h2>No recorded usage yet</h2><p>Start a conversation or explore the fictional city.</p>'
  return `<h2>${status === 'Connecting' ? 'Reading usage…' : 'Usage unavailable'}</h2><p>Check the active connection and that Token Grid is enabled for this profile.</p>`
}
function mount(root, offline = false) {
  const $ = (sel) => root.querySelector(sel)
  const s = {
    view: 'By Lab',
    period: 'All',
    lens: 0,
    mode: 'Cumulative',
    speed: 2,
    step: null,
    filter: '',
    playing: false,
    echo: false,
    era: 'Share',
    run: 'Daily',
    demo: offline,
    amounts: false,
    still: false,
    pulse: null,
  }
  const demo = demoData()
  let pending = null,
    live = null,
    status = 'Connecting',
    width = 0,
    timer,
    paused = false,
    frame,
    pulseTimer
  const btn = (name, label, on = false, attrs = '') =>
    `<button type="button" data-key="${name}" aria-pressed="${on}" ${attrs}>${label}</button>`
  const buttons = (name, values, selected) =>
    `<div class="group" role="group" aria-label="${name}">${values.map((v) => btn(name, v, v === selected)).join('')}</div>`
  root.innerHTML = `<style>${styles}</style><main class="tg"><div class="bar"><div class="row"><h1><span>⬡</span> TOKEN GRID</h1><small class="tag badge" id="status"></small></div><div class="row" id="actions"></div></div><div id="banner"></div><section id="body"><div id="controls"></div><div id="stage" class="stage"></div>
 <div class="bar"><div class="row" id="transport"></div><input class="track" type="range" min="1" aria-label="Replay position"><small id="stamp"></small></div>
 <div id="stats" class="stats"></div><details open id="eras"><summary>Eras · select a point to replay</summary><div id="stream"></div></details><div id="legend"></div><div class="cards"></div><details><summary>How to read this city</summary><p>Traffic = input + cache reads + cache writes + output. Fresh excludes cache reads. Reasoning is not added again. These are counts, not charges. Labs are inferred from model names, not billing routes. Other includes unknowns. Local means an explicit local model label, not a verified server location.</p><p>Usage is placed at the last recorded time of each observed increment. Historical timing is approximate, especially for long sessions or when the page was closed. The first import does not reconstruct individual calls. Empty periods mean no recorded usage, not proof of inactivity.</p><p>24H rolls by the hour; day windows include today in your viewer timezone. Rise & Fade shows the trailing seven displayed days or four hours. Echo outlines the preceding window on the same scale at the end of cumulative playback. Eras shows the path to the selected time.</p><p>Ambient lines are decorative. Only measured increases trigger a bright pulse. The highest towers fit the available space; compare within one frame. Smaller categories roll into Rest on narrow screens. Select a lab below to isolate it.</p></details><div class="bar note"><label class="check"><input type="checkbox" id="amounts"> Include counts in postcard</label><small>SVG · no model names or profile · lab shares by default</small></div></section></main>`
  const stop = () => {
    s.playing = false
    clearTimeout(timer)
  }
  const reset = () => {
    stop()
    s.step = null
    s.pulse = null
  }
  function render(chrome = true) {
    if (!s.demo && s.step === null && pending) {
      live = pending
      pending = null
    }
    const data = s.demo ? demo : live,
      ok = !!data?.rows.length
    const oldFocus = root.activeElement,
      focusKey = oldFocus?.dataset?.key,
      focusText = oldFocus?.textContent
    $('#status').textContent = s.demo ? 'Fictional demo' : status
    $('#body').hidden = !ok
    $('#actions').innerHTML =
      (offline ? '' : btn('demo', s.demo ? 'Profile' : 'Demo', s.demo)) +
      (ok
        ? btn('still', s.still ? 'Motion off' : 'Motion', !s.still) +
          `<button data-key="postcard">↓ Postcard</button>`
        : '')
    $('#banner').innerHTML = ok
      ? ''
      : `<div class="banner">${emptyState(live, status)}${btn('demo', 'Explore demo')}</div>`
    if (!ok) {
      for (const id of ['#controls', '#stage', '#stream', '#stats', '#legend', '.cards', '#stamp'])
        $(id).replaceChildren()
      return
    }
    const f = (frame = timeline(data, s)),
      run = s.view === '30-Day Run',
      atEnd = f.step === f.frames
    const motion = !s.still && !paused
    const echoAllowed = s.period !== 'All' && atEnd && s.mode === 'Cumulative' && !s.playing
    const replay = s.playing || !atEnd
    $('#status').textContent = (s.demo ? 'Fictional demo' : status) + (replay ? ' · Replay' : '')
    if (chrome) {
      $('#controls').innerHTML =
        `<div class="bar">${buttons('view', ['Hermes Direct', 'By Lab', 'By Model', '30-Day Run'], s.view)}${buttons('period', run ? ['30D'] : ['24H', '7D', '30D', '90D', 'All'], s.period)}</div><div class="bar"><div class="row">${buttons('lens', metrics, metrics[s.lens])}${s.filter ? btn('clear', s.filter + ' ×', true) : ''}</div><div class="row">${run ? buttons('run', ['Daily', 'Cumulative'], s.run) : ''}${s.period === 'All' || s.mode !== 'Cumulative' || run ? '' : btn('echo', 'Echo', s.echo, echoAllowed ? '' : 'disabled')}</div></div>`
      $('#transport').innerHTML =
        `<button data-key="play" class="play">${s.playing ? 'Ⅱ Pause' : '▶ Play'}</button><select aria-label="Playback mode" id="mode">${['Cumulative', 'Rise & Fade'].map((v) => `<option ${s.mode === v ? 'selected' : ''}>${v}</option>`).join('')}</select>${buttons('speed', ['1×', '2×', '4×'], s.speed + '×')}`
    }
    const echoButton = $('[data-key="echo"]')
    if (echoButton) echoButton.disabled = !echoAllowed
    const stage = $('#stage')
    stage.classList.toggle('still', !motion)
    stage.innerHTML = run
      ? `<div class="run"><div class="bar"><b>30-Day Run · ${s.run}</b><small>${fmt(f.total)} ${metrics[s.lens]}</small></div>${river(f, s, true)}</div>`
      : skyline(f, s, width)
    const scrub = $('.track')
    scrub.max = f.frames
    scrub.value = f.step
    const stamp = dateLabel(f.until - 1, f.hour)
    scrub.setAttribute('aria-valuetext', stamp)
    $('#stamp').textContent = stamp
    const items = [
      [metrics[s.lens], fmt(f.total), explain[s.lens]],
      ['Active labs', f.groups.filter((g) => g.n).length, `${f.current.size} models`],
      ['Cache share', pct(f.cache, f.traffic), 'Of all traffic'],
      ['Requests', fmt(f.requests), dateLabel(f.low, f.hour) + ' →'],
    ]
    $('#stats').innerHTML = items
      .map(
        ([k, n, sub], i) =>
          `<article><div class="tag">${k}</div><div class="num" ${i === 0 ? `title="${exact(f.total)}"` : ''}>${n}</div><small>${sub}</small></article>`,
      )
      .join('')
    $('#stream').innerHTML =
      `<div class="bar">${buttons('era', ['Share', 'Volume'], s.era)}<small>${dateLabel(f.cuts[0], f.hour)} — ${stamp}</small></div>${river(f, s)}<div class="bar">${(s.filter
        ? f.groups.flatMap((g) => g.parts)
        : f.groups
      )
        .filter((g) => g.n)
        .map((g) => `<small style="color:${g.color}">● ${esc(g.name)}</small>`)
        .join('')}</div>`
    $('#legend').innerHTML =
      `<div class="bar"><b>${s.filter ? 'Models' : 'Lab breakdown'}</b><small>${f.echo ? 'Now / previous · dashed outline' : s.demo ? 'Synthetic usage' : `As of ${dateLabel(data.now, true)}`}</small></div><small>${s.demo ? 'Illustrative data only.' : `Timing approximate · assigned at last observation · ${pct(f.approx, f.total)} in multi-second records. ${data.skipped ? Number(data.skipped) + ' invalid rows omitted.' : ''} ${data.sampling ? '' : 'Sampling unavailable.'}`}</small>`
    $('.cards').innerHTML = ledger(f, s)
    if (focusKey && oldFocus !== root.activeElement) {
      const targets = [...root.querySelectorAll('[data-key]')].filter(
        (b) => b.dataset.key === focusKey,
      )
      ;(targets.find((b) => b.textContent === focusText) || targets[0])?.focus({
        preventScroll: true,
      })
    }
  }
  function tick() {
    clearTimeout(timer)
    if (!s.playing || paused) return
    timer = setTimeout(
      () => {
        s.step = Math.min(frame.frames, frame.step + 1)
        const done = s.step === frame.frames
        if (done) reset()
        render(done)
        if (!done) tick()
      },
      Math.max(60, Math.min(1000, 32000 / frame.frames) / s.speed),
    )
  }
  function jump(n) {
    stop()
    s.pulse = null
    s.step = n === frame.frames ? null : n
    render()
  }
  $('.tg').onclick = (e) => {
    const r = e.target.closest('.river')
    if (r) {
      const box = r.getBoundingClientRect()
      jump(
        Math.min(frame.frames, 1 + Math.floor(((e.clientX - box.left) / box.width) * frame.frames)),
      )
      return
    }
    const b = e.target.closest('button')
    if (!b) return
    const key = b.dataset.key,
      v = b.textContent
    if (b.dataset.filter) {
      s.filter = s.filter ? '' : b.dataset.filter
      if (s.view === 'By Lab' && s.filter) s.view = 'By Model'
    }
    if (key === 'demo') {
      reset()
      s.demo = !s.demo
      s.filter = ''
      s.amounts = false
      $('#amounts').checked = false
    }
    if (key === 'clear') s.filter = ''
    if (key === 'period') {
      reset()
      s.period = v
    }
    if (key === 'view') {
      s.view = v
      if (v === '30-Day Run') {
        reset()
        s.period = '30D'
        s.mode = 'Cumulative'
        s.echo = false
      }
    }
    if (key === 'lens') s.lens = metrics.indexOf(v)
    if (key === 'echo' || key === 'still') s[key] = !s[key]
    if (key === 'speed') s.speed = parseInt(v)
    if (key === 'run' || key === 'era') s[key] = v
    if (key === 'postcard') {
      saveCard(frame, s)
      return
    }
    if (key === 'play') {
      if (s.playing) stop()
      else {
        s.pulse = null
        s.playing = true
        if (s.step === null) s.step = 1
      }
    }
    render()
    tick()
  }
  $('.tg').oninput = (e) => {
    if (e.target.classList.contains('track')) jump(+e.target.value)
  }
  $('.tg').onchange = (e) => {
    if (e.target.id === 'amounts') s.amounts = e.target.checked
    if (e.target.id === 'mode') {
      s.mode = e.target.value
      if (s.view === '30-Day Run' && s.mode === 'Rise & Fade') s.view = 'By Lab'
      render()
    }
  }
  const resize = new ResizeObserver(([e]) => {
    width = e.contentRect.width
    if (width > 0) render()
  })
  resize.observe($('.tg'))
  function update(next, state) {
    const previous = live
    status = state
    live = next
    pending = null
    if (s.demo) return
    if (!live) {
      reset()
      s.filter = ''
      $('.cards').replaceChildren()
      $('#stage').replaceChildren()
      $('#stream').replaceChildren()
      $('#stats').replaceChildren()
      $('#legend').replaceChildren()
      render()
      return
    }
    if (s.step !== null && previous && next.rows.length) {
      pending = next
      live = previous
      return
    }
    if (!next.rows.length) {
      reset()
      s.filter = ''
    }
    if (previous && next.now > previous.now) {
      const totals = (d) => {
        const map = new Map()
        for (const row of d.rows) {
          const name = labOf(row[1])
          map.set(name, (map.get(name) || 0) + measure(row, s.lens))
        }
        return map
      }
      const a = totals(previous),
        changed = [...totals(next)].filter(([k, n]) => n > (a.get(k) || 0))
      s.pulse = new Set(changed.map(([k]) => k))
      clearTimeout(pulseTimer)
      pulseTimer = setTimeout(() => {
        s.pulse = null
      }, 850)
    }
    render()
  }
  render()
  return {
    update,
    hide(v) {
      paused = v
      $('.stage').classList.toggle('still', v || s.still)
      tick()
    },
    destroy() {
      stop()
      clearTimeout(pulseTimer)
      resize.disconnect()
      $('.tg').onclick = $('.tg').onchange = $('.tg').oninput = null
      root.replaceChildren()
    },
  }
}
// Desktop adapter
function Page({ ctx }) {
  const connection = useValue(host.state.connectionId),
    profile = useValue(host.state.profile)
  return createElement(Surface, {
    key: JSON.stringify([connection, profile]),
    connection,
    profile,
    ctx,
  })
}
function Surface({ connection, profile, ctx }) {
  const node = useRef(null),
    app = useRef(null),
    [visible, setVisible] = useState(false)
  const query = useQuery({
    queryKey: ['token-grid', connection, profile, 'usage'],
    enabled: visible,
    retry: false,
    gcTime: 0,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const valid = () =>
        host.state.connectionId.get() === connection && host.state.profile.get() === profile
      if (!valid()) throw Error('Scope changed')
      const data = await ctx.rest('/usage', { timeoutMs: 8000 })
      if (
        !valid() ||
        !Number.isSafeInteger(data?.now) ||
        data.now < 1 ||
        data.now > 4102444800 ||
        data?.version !== '0.1.0' ||
        !Array.isArray(data.rows)
      )
        throw Error('Incompatible profile')
      if (
        data.rows.some(
          (row) =>
            !Array.isArray(row) ||
            row.length !== 8 ||
            typeof row[1] !== 'string' ||
            row[1].length > 96 ||
            row.some((x, i) => i !== 1 && (!Number.isSafeInteger(x) || x < 0)) ||
            row[0] > data.now ||
            row[0] < 1 ||
            row[7] > row[0],
        )
      )
        throw Error('Invalid usage')
      return data
    },
  })
  useLayoutEffect(() => {
    const el = node.current
    app.current = mount(el.shadowRoot || el.attachShadow({ mode: 'open' }))
    let onScreen = false
    const check = () => {
      const show = onScreen && !document.hidden
      setVisible(show)
      app.current?.hide(!show)
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      check()
    })
    observer.observe(el)
    document.addEventListener('visibilitychange', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      observer.disconnect()
      app.current.destroy()
      app.current = null
    }
  }, [])
  useLayoutEffect(() => {
    app.current.update(
      query.isError ? null : query.data,
      query.isError ? 'Disconnected' : query.data ? 'Live · 10s' : 'Connecting',
    )
  }, [query.data, query.isError])
  return createElement('div', {
    ref: node,
    style: { height: '100%', width: '100%', overflow: 'auto', minHeight: 0 },
  })
}
export default {
  id: 'token-grid',
  name: 'Token Grid',
  register(ctx) {
    const path = '/token-grid',
      label = 'Token Grid',
      render = () => createElement(Page, { ctx })
    ctx.register({ id: 'page', area: ROUTES_AREA, data: { path }, render })
    ctx.register({ id: 'nav', area: SIDEBAR_NAV_AREA, data: { path, label, codicon: 'graph' } })
    ctx.register({
      id: 'open',
      area: PALETTE_AREA,
      data: {
        id: 'token-grid.open',
        label: 'Open Token Grid',
        keywords: ['tokens', 'usage', 'skyline'],
        run: () => host.navigate(path),
      },
    })
    ctx.register({
      id: 'compact',
      area: 'panes',
      title: label,
      data: { placement: 'right', width: '380px', collapsible: true, hideOnly: true },
      render,
    })
  },
}
