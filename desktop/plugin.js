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
// A display family, not a claim about where inference ran. Check open variants first.
const LOCAL = 'Local & Open'
const labs = [
  [
    LOCAL,
    '#f26398',
    /^(?:(?:local|ollama)(?:$|[.: _-])|(?:gpt-oss|gemma|qwen|nemotron|nvidia|llama|meta-llama|deepseek|glm|mi[ns]tral|mixtral|codestral|devstral)(?:$|[\d.: _-])|phi-\d)|:\d+(?:\.\d+)?b(?:$|[-_.:])/i,
  ],
  ['Anthropic', '#9795ff', /^claude/i],
  ['OpenAI', '#65edf2', /^(gpt|chatgpt|codex|o[134](?:-|$))/i],
  ['xAI', '#ffc05b', /^grok/i],
  ['Google', '#54f2af', /^gemini/i],
  ['Collective', '#ff8040', /^(?:collective|ensemble)(?:$|[.: _-])/i],
  ['Other', '#aac0d8', /.*/],
]
const labOf = (name, overrides) => overrides?.get(name) ?? labs.find((l) => l[2].test(name))[0]
const validCity = (city) => labs.some(([name]) => name === city)
// Share updates between the main page and compact pane, never between profiles or demos.
const cityListeners = new Set()
function cityStore(storage, connection, profile, active) {
  const key = 'cities.v1.' + JSON.stringify([connection, profile])
  function read() {
    if (!active() || !storage) throw Error('Unavailable')
    const entries = storage.get(key, [])
    if (!Array.isArray(entries) || !entries.every(e => Array.isArray(e) && e.length === 2 &&
        typeof e[0] === 'string' && e[0].length <= 96 && validCity(e[1]))) throw Error('Invalid cities')
    return new Map(entries)
  }
  return {
    introduced() {
      try { return active() && storage.get('welcome.v2.' + key, false) === true } catch { return false }
    },
    introduce() {
      try { if (active()) storage.set('welcome.v2.' + key, true) } catch { /* Optional preference. */ }
    },
    load() { try { return read() } catch { return new Map() } },
    save(model, city) {
      if (!model || model.length > 96 || (city !== '' && !validCity(city))) return false
      let next
      try {
        next = read()
        if (city) next.set(model, city)
        else next.delete(model)
        const entries = [...next]
        storage.set(key, entries)
        // SDK storage is best effort. An unavailable read must not look like a successful reset.
        const saved = storage.get(key, null)
        if (!active() || JSON.stringify(saved) !== JSON.stringify(entries)) return false
      } catch { return false }
      for (const listener of cityListeners) listener(key, next)
      return true
    },
    subscribe(fn) {
      const listener = (scope, next) => { if (scope === key && active()) fn(next) }
      cityListeners.add(listener)
      return () => cityListeners.delete(listener)
    },
  }
}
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
      add('local-orbit', d < 36 ? 10 : 0, 1.5)
      if (d >= 36 && d < 70) add('qwen-bloom', 10, 1.5)
      if (d >= 70 && d < 105) add('nemotron-spark', 10, 1.5)
      add(d < 20 ? 'claude-sable' : d < 51 ? 'claude-sable-2' : 'claude-sable-3', d < 93 ? 26 : 3, 6)
      if (d >= 66) add('claude-iris', d < 114 ? 32 : 18, 4)
      if (d > 18) add('gpt-dawn', d < 74 ? 12 : 5, 9)
      if (d > 82) add('gpt-zenith', d > 110 ? 55 : 28, 14)
      if (d < 87) add('grok-sun', d < 45 ? 34 : 7, 3)
      if (d > 93) add('grok-ember', 6, 2)
      if (d > 100) add('gemini-tide', d > 115 ? 44 : 15, 4)
      if (d > 90) add('ensemble-orbit', 6, 3)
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
      lab = labOf(name, s.overrides),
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
        .filter((m) => labOf(m, s.overrides) === name)
        .sort((a, b) => debut.get(a) - debut.get(b) || a.localeCompare(b))
      const parts = models.map((m, i) => ({
        name: m,
        lab: name,
        color,
        n: current.get(m) || 0,
        old: echo ? previous.get(m) || 0 : 0,
        tint: 0.47 + (0.51 * (i + 1)) / models.length,
      }))
      // Rank inside this lab only. Stable ties keep the earlier debut first.
      parts.sort((a, b) => b.n - a.n)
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
function text(x, y, label, color = '#e9f1ff', size = 12, bold = 600, room = Infinity) {
  const fit = String(label).length * size * 0.62 > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : ''
  return `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${size}" font-weight="${bold}"${fit}>${esc(label)}</text>`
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
function shortModel(name) {
  return name.replace(/^claude-(opus|sonnet|haiku|fable)-(\d+)(?:[-.](\d{1,2})(?=-|$))?/i,
    (_, family, major, minor) => family[0].toUpperCase() + family.slice(1) + ' ' + major + (minor ? '.' + minor : ''))
}
function tower(g, x, base, width, height, max, small, share, privateMode, place = 0, room = Infinity) {
  const w = width,
    z = w * 0.3,
    c = g.color,
    scale = height / max,
    top = base - g.n * scale
  let svg = `<g><polygon points="${diamond(x, base + 5, w * 1.32, z * 1.45)}" stroke="${c}" fill="${c}" fill-opacity=".09" opacity=".64"/><polygon points="${diamond(x, base, w + 4, z + 2)}" fill="#121329" stroke="${c}"/>`
  let y = base
  // Lab bands are drawn from the foundation up. The leader belongs at the roof.
  const layers = privateMode ? [g] : g.parts && g.lab ? g.parts.slice().reverse() : g.parts || [g]
  for (const p of layers) {
    if (!p.n) continue
    const b = y
    y -= p.n * scale
    const pts = `${x - w},${y} ${x},${y + z} ${x + w},${y} ${x + w},${b} ${x},${b + z} ${x - w},${b}`
    const band = !privateMode && g.parts && g.lab
      ? ` data-band="${esc(p.name)}" data-y="${b}" data-base="${base}" data-rank="${g.parts.indexOf(p) + 1}"`
      : ''
    svg += `<g${band}>${privateMode ? '' : `<title>${esc(p.name)} · ${exact(p.n)}</title>`}<polygon points="${pts}" fill="${p.color}"/><polygon points="${pts}" fill="#050621" opacity="${1 - (p.tint || 1)}"/><polygon points="${x},${y + z} ${x + w},${y} ${x + w},${b} ${x},${b + z}" fill="#08102a" opacity=".28"/><polygon points="${pts}" fill="url(#stripe)"/><path d="M${x - w} ${y}l${w} ${z} ${w} ${-z}" fill="none" stroke="#fff" opacity=".55"/>`
    if (band && g.parts.length > 1 && b - y > 25 && w >= 28) {
      const id = shortModel(p.name).replace(/^(claude-|gpt-|gemini-|grok-)/i, '')
      const limit = Math.floor((2 * w - 6) / 6.1)
      const label = id.length <= limit ? id : id.slice(0, limit - 1) + '…'
      const cy = (y + b) / 2 + z * 0.62
      svg += text(x, cy + 3, label, '#ecf6ff', 10)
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
  const name = place ? shortModel(g.name).replace(/^claude-/i, '') : g.name === LOCAL && room < 87 ? 'Local' : g.name
  svg += `<path d="M${x} ${top - z}V${label + 20}" stroke="${c}" opacity=".6"/><circle cx="${x}" cy="${label + 20}" r="2" fill="${c}"/>`
  return (
    svg +
    text(
      x,
      label - 4,
      name !== LOCAL && name.length > (small ? 11 : 15)
        ? name.slice(0, small ? 10 : 13) + '…'
        : name,
      c,
      room < 76 ? 11 : small ? 12 : 14,
      700,
      room,
    ) +
    text(
      x,
      label + 11,
      g.n ? (privateMode ? share : (place ? '#' + place + ' · ' : '') + fmt(g.n)) : g.old ? 'Previous' : 'Faded',
      '#ecf6ff',
      small ? 11 : 12,
      600,
      room,
    ) +
    '</g>'
  )
}
// Choose one vertical unit for the selection, not a new winner-relative one per day.
// Only this rounded scalar survives. The displayed rows still come from timeline().
function fixedRuler(data, s, cuts) {
  const models = s.view === 'By Model', direct = s.view === 'Hermes Direct'
  const buckets = cuts.slice(1).map(() => new Map())
  for (const r of data.rows) {
    const t = r[0], amount = measure(r, s.lens)
    if (!amount || t < cuts[0] || t >= cuts.at(-1)) continue
    const lab = labOf(r[1], s.overrides)
    if (s.filter && s.filter !== lab) continue
    let lo = 0, hi = buckets.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (cuts[mid] <= t) lo = mid
      else hi = mid
    }
    const bin = buckets[lo], key = direct ? '*' : models ? r[1] : lab
    bin.set(key, (bin.get(key) || 0) + amount)
  }
  const span = s.mode !== 'Rise & Fade' ? Infinity : s.period === '24H' ? 4 : 7
  const counts = new Map()
  let peak = 0
  for (const [i, bin] of buckets.entries()) {
    if (i >= span) for (const [key, n] of buckets[i-span]) {
      const left = counts.get(key) - n
      if (left) counts.set(key, left)
      else counts.delete(key)
    }
    for (const [key, n] of bin) counts.set(key, (counts.get(key) || 0) + n)
    if (span === Infinity && i !== buckets.length-1) continue
    for (const n of counts.values()) peak = Math.max(peak, n)
  }
  const step = Math.max(1, 10 ** (Math.floor(Math.log10(peak || 1)) - 1))
  return (Math.floor(peak / step) + 1) * step
}
function skyline(f, s, width, card = false, ruler = 0) {
  const focused = !card && s.view === 'By Model' && !!s.filter
  const small = width < 640,
    slot = small ? 103 : 121,
    visibleWidth = small ? Math.max(294, width) : Math.max(730, Math.min(width, 1170)),
    // Labs fit one screen. For individual models preserve readable tap targets.
    scrollModels = !card && s.view === 'By Model',
    nModels = scrollModels ? sum(f.groups.map(g => g.parts.length)) : 0,
    w = Math.max(visibleWidth, nModels * slot),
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
  const max = Math.max(1, card ? 0 : ruler, ...entries.map((x) => Math.max(x.n, x.old))),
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
    const drill = !card && mode === 'By Lab' && g.parts?.length && !s.filter
    if (drill) {
      front += `<g data-city="${esc(g.lab)}" role="button" tabindex="0" aria-label="Explore ${esc(g.lab)} models"><rect x="${x - gap * 0.47}" y="${base - (g.n * height) / max - 68}" width="${gap * 0.94}" height="${(g.n * height) / max + 88}" fill="transparent"/>`
    }
    const assign = mode === 'By Model' && !!g.lab && !card
    if (assign) {
      const rank = focused && g.n ? ` data-spire="${esc(g.name)}" data-x="${x}" data-rank="${i + 1}"` : ''
      front += `<g data-assign="${esc(g.name)}" tabindex="0" role="button" aria-label="Choose city for ${esc(g.name)}"${rank}><rect x="${x-gap*.47}" y="${base - g.n * height / max - 65}" width="${gap*.94}" height="${g.n * height / max + 88}" fill="transparent"/>`
    }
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
      focused ? i + 1 : 0,
      !card && mode === 'By Lab' ? gap - 6 : Infinity,
    )
    if (drill || assign) front += '</g>'
  })
  const total = shareOnly ? (f.total ? '100%' : '0%') : fmt(f.total)
  const caption = card
    ? `${s.demo ? 'DEMO · ' : ''}TOKEN GRID / HERMES · ${metrics[s.lens].toUpperCase()} · ${s.period}${s.mode === 'Rise & Fade' ? ' · FADING' : ''}${s.filter ? ' · LAB' : ''}${f.step !== f.frames ? ' REPLAY' : ''}`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" role="${!card && (mode === 'By Lab' || mode === 'By Model') ? 'group' : 'img'}" aria-label="Token Grid • ${total} • ${mode}" viewBox="0 0 ${w} ${h}" width="100%"${scrollModels ? ` data-towers="${nModels}"` : ''} style="display:block${w > visibleWidth ? `;min-width:${w}px` : ''}">${backdrop(w, h, Math.round(base * 0.69))}${back}${front}${pipe(`M6 ${h - 21}H${mid - (small ? 74 : 102)}L${mid} ${core}`, '#6cedee', f.total > 0, s.pulse?.size)}
 <polygon points="${hex(mid, core, small ? 57 : 76, 19)}" fill="#080c21" stroke="#6cedee" stroke-width="2"/><polygon points="${hex(mid, core, small ? 52 : 70, 15)}" fill="#10263b" stroke="#326275"/>${text(mid, core - 2, 'HERMES CORE', '#b7fbff', 10)}${text(mid, core + 11, total, '#6cedee', 12)}
 ${!f.total ? text(mid, base - 90, 'No recorded activity in this frame', '#b6cee9', 13) : ''}${card ? text(w * 0.71, h - 17, caption, '#cee6fb', 11) : !small ? text(w * 0.79, h - 19, 'TOKEN GRID   /   ' + metrics[s.lens].toUpperCase(), '#8498ba', 10) : ''}</svg>`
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
.tg{background:var(--ui-background,var(--background,#090a1f));--a:var(--portal-text-brand,var(--theme-primary,#6cedee));--line:var(--ui-stroke-secondary,#303453);--dim:var(--ui-text-secondary,#a8b4d2);color:var(--ui-text-primary,#eff2ff);font:14px/1.5 system-ui,sans-serif;max-width:1260px;margin:auto;padding:18px;box-sizing:border-box;font-variant-numeric:tabular-nums}
.tg #welcome{container-type:inline-size}

.tg *{box-sizing:border-box}
.tg h1{font:750 22px system-ui;letter-spacing:.035em;margin:0}
.tg h1 span{color:var(--a)}
.tg small,.tg .tag{font:11px/1.55 ui-monospace,monospace;letter-spacing:.035em;color:var(--dim)}
.tg .tag{text-transform:uppercase}
.tg .bar,.tg .group,.tg .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tg .bar{justify-content:space-between;margin:10px 0}
.tg #welcome:not([hidden]){margin:18px 0 0;padding:clamp(18px,4%,44px);border:1px solid var(--line);border-radius:16px;background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--a) 11%,transparent),transparent 75%)}
.tg #welcome h2{margin:7px 0 12px;font:750 clamp(26px,4.6cqw,46px)/1.1 system-ui;letter-spacing:-.04em}
.tg #welcome .tag{color:var(--a);letter-spacing:.12em}
.tg #welcome p{margin:0 0 20px;max-width:62ch;color:var(--dim);font-size:15px}
.tg #welcome button{padding:10px 14px}
.tg #welcome .row{margin-bottom:12px}
.tg #body[inert] > :not(#stage){display:none}
.tg #body[inert] #stage{margin-top:12px;pointer-events:none}
.tg.narrow #welcome button{width:100%}
.tg #meaning{display:block;margin:2px 0 10px}
.tg #moments{border-left:2px solid var(--a);padding-left:10px;margin:10px 0;overflow-wrap:anywhere}
.tg #moments b{color:var(--a)}
.tg .pins{height:12px;position:relative;margin:0 7px 6px}
.tg .pins i{position:absolute;top:4px;width:5px;height:5px;border-radius:50%;background:var(--a);transform:translateX(-50%)}
.tg .rail{flex:1;min-width:94px}
.tg .rail input{width:100%;margin:0}
.tg .pin-list{max-height:180px;overflow:auto}
.tg .pin-list button{display:block;width:100%;text-align:left;margin:4px 0;overflow-wrap:anywhere}
.tg #share{border:1px solid var(--line);background:var(--ui-background,var(--background,#101328));color:var(--ui-text-primary,#eff2ff);width:min(430px,95%);border-radius:14px}
.tg #share::backdrop{background:#050619bb}
.tg #share h2{margin:0 0 8px}
.tg #share label{display:block;margin:12px 0}
.tg #share select{margin-left:10px}
.tg.demo-page.compact select{color-scheme:dark;background:#10132b;color:#eff2ff}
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
.tg [data-city],.tg [data-assign]{cursor:pointer}
.tg .rank button.name{display:block;width:100%;text-align:left;font:inherit;color:inherit;padding:3px 0;border:0}
.tg .rank .assigned:after{content:' ◆';color:var(--c)}
.tg .rank .choose:after{content:' ↗';color:var(--c)}
.tg .rank button.name:hover{color:var(--c);text-decoration:underline}
.tg #pick{width:min(365px,92vw);border-radius:14px;border:1px solid #49537e;background:#10132b;color:#f4f6ff;padding:20px;overflow-wrap:anywhere}
.tg #pick::backdrop{background:#030514bb}
.tg #pick select{width:100%;padding:10px;margin:8px 0;border-color:#5b668e;background:#111736}
.tg #pick h2{font:700 18px ui-monospace,monospace;margin:0 0 10px}
.tg #pick p{font-size:13px;color:#d1d9ef}
.tg #pick .bar{justify-content:flex-end;margin-bottom:0}
.tg #pick [role=alert]{color:#ffad97}
.tg #feedback:not(:empty){display:block;padding:6px 0;color:var(--a)}
.tg [data-city]:hover > rect,.tg [data-city]:focus-visible > rect{fill:#989bff12}
.tg .stage{border:1px solid var(--line);border-radius:14px;overflow-x:auto;overflow-y:hidden;background:#06071a;color:#e7efff}
.tg .tag.on,.tg .num{color:var(--a)}
.tg .track{flex:1;min-width:90px;accent-color:var(--a);cursor:pointer;touch-action:pan-y pinch-zoom}
.tg #tower-nav:not([hidden]){display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:5px}
.tg #tower-nav button{font-size:18px;min-width:44px;min-height:40px;color:var(--a)}
.tg #tower-nav small{text-align:center;color:var(--a)}
.tg .river{background:#0c0f29;display:block;cursor:crosshair;border-radius:5px}
.tg .stats,.tg .cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}
.tg .cards{grid-template-columns:1fr 1fr}
.tg article,.tg details{border:1px solid var(--line);border-radius:10px;padding:12px;min-width:0}
.tg .num{font:650 22px/1.5 ui-monospace,monospace}
.tg .cards article{border-left:3px solid var(--c)}
.tg .cards button{color:var(--c);padding:3px 5px}
.tg .cards .bar{margin:0 0 6px}
.tg .ranks{position:relative;overflow:hidden;list-style:none;padding:0;margin:4px 0 0}
.tg .rank{display:grid;grid-template-columns:30px minmax(0,1fr) auto;align-items:center;gap:5px;position:relative;height:29px;font:12px ui-monospace,monospace}
.tg .rank b{color:var(--c)}
.tg .rank .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tg .rank:first-child .name{font-weight:700}
.tg .rank i{position:absolute;left:0;bottom:0;height:2px;background:var(--c)}
.tg #race:not(:empty){margin:8px 0}
.tg #race article{border-left:3px solid var(--c);padding:6px 12px}
.tg #race .bar{margin:0 0 4px}
.tg #race button{color:var(--c)}
.tg .climb{animation:tgclimb var(--duration) cubic-bezier(.24,.73,.22,1) both}
.tg .enter{animation-name:tgenter}
.tg [data-band].enter{transform-box:fill-box;transform-origin:bottom;animation-name:tgrise}
@keyframes tgrise{from{transform:translateY(var(--dy)) scaleY(.02)}to{transform:translateY(0) scaleY(1)}}
@keyframes tgclimb{from{transform:translate(var(--dx),var(--dy))}to{transform:translate(0,0)}}
@keyframes tgenter{from{opacity:.28;transform:translate(var(--dx),var(--dy))}to{opacity:1;transform:translate(0,0)}}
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

.tg.compact .stats{grid-template-columns:1fr 1fr}
.tg.compact .cards{grid-template-columns:1fr}
.tg.compact button,.tg.compact select{padding:6px 7px;font-size:11px}
.tg.compact .group{flex-wrap:wrap}
.tg.compact .num{font-size:19px}
.tg.compact article{padding:9px}
.tg.compact .bar{gap:6px}
.tg.compact h1{font-size:19px}

`
// Milestones use only bins already reached, never the unplayed model roster.
function milestones(f, s) {
  const totals = new Map(), seen = new Set(), points = []
  let leader = '', crossed = false
  const span = f.hour ? 4 : 7
  for (let i = 0; i < f.step; i++) {
    const notes = []
    if (s.mode === 'Rise & Fade' && i >= span) {
      for (const [name, n] of f.bins[i - span]) {
        const left = totals.get(name) - n
        if (left) totals.set(name, left)
        else totals.delete(name)
      }
    }
    for (const [name, n] of f.bins[i]) {
      if (!seen.has(name)) notes.push(`${name} enters this period`)
      seen.add(name)
      totals.set(name, (totals.get(name) || 0) + n)
    }
    let top = '', best = 0
    for (const [name, n] of totals) {
      if (n > best) { top = name; best = n }
      else if (n === best) top = ''
    }
    if (!best) leader = ''
    if (top && leader && top !== leader) notes.unshift(`${top} takes the lead from ${leader}`)
    if (top) leader = top
    if (!s.filter && !crossed && best && (totals.get(LOCAL) || 0) >= sum([...totals.values()]) / 10) {
      notes.push(`${LOCAL} reaches at least 10%`)
      crossed = true
    }
    if (notes.length) points.push({ step: i + 1, note: notes.join(' · ') })
  }
  return points
}
function postcard(f, s) {
  if (!s.wrapped) return skyline(f, { ...s, pulse: null }, 1100, true)
  const ranked = f.groups.filter(g => g.n).sort((a,b) => b.n - a.n)
  const title = `${s.demo ? 'DEMO   /   ' : ''}${metrics[s.lens].toUpperCase()}   /   ${s.period}${f.step !== f.frames ? '   /   REPLAY' : ''}`
  const bars = ranked.map(({name, n, color}, i) => {
    const y = 340 + i * 84
    return text(230, y, name, color, 25) + text(825, y, s.amounts ? fmt(n) : pct(n, f.total), '#eff2ff', 25) +
      `<rect x="110" y="${y+18}" width="860" height="10" rx="5" fill="#292e50"/><rect x="110" y="${y+18}" width="${860*n/f.total}" height="10" rx="5" fill="${color}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">${backdrop(1080,1080,920)}${text(540,98,title,'#6cedee',22)}${text(540,196,s.amounts ? fmt(f.total) : 'My model mix','#f1f5ff',64)}${text(540,252,`${s.filter ? 'Single lab · ' : ''}${s.mode} · ${s.amounts ? 'Counts' : 'Shares'}`,'#acb5dc',22)}${bars || text(540,540,'No recorded activity','#ffffff',28)}${text(540,1012,'TOKEN GRID   /   HERMES','#6cedee',23)}</svg>`
}
function saveCard(f, s) {
  const svg = postcard(f, s)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = s.wrapped ? 'token-grid-wrapped.svg' : 'token-grid.svg'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function ranking(g, echo, overrides) {
  if (!g.parts.length) return '<small>Faded · no activity</small>'
  return `<ol class="ranks" aria-label="${esc(g.name)} model rankings">${g.parts.map((p, i) =>
    `<li class="rank" data-model="${esc(p.name)}" data-rank="${i + 1}"><b>${p.n ? '#' + (i + 1) : '—'}</b><button type="button" class="name" data-assign="${esc(p.name)}" title="Choose city for ${esc(p.name)}" aria-label="Choose city for ${esc(p.name)}">${esc(shortModel(p.name))}<span aria-hidden="true" class="${overrides?.has(p.name) ? 'assigned' : 'choose'}"></span></button><span>${exact(p.n)}${echo ? ' / ' + exact(p.old) : ''}</span><i style="width:${100 * p.n / (g.n || 1)}%;opacity:${p.tint}"></i></li>`
  ).join('')}</ol>`
}
// One clock for all days, including debuts and overtakes. Never skip a recorded step.
function replayInterval(frames, speed) {
  return Math.max(60, Math.min(1000, 32000 / frames) / speed)
}
function nextBeat(due, now, interval) {
  return (now - due > interval / 2 ? now : due) + interval
}
// Only advance adjacent playback frames. A seek, profile change or lens switch snaps to data.
function rankOrigins(root) {
  const before = new Map()
  for (const el of root.querySelectorAll('[data-rank]')) {
    const d = el.dataset
    if (d.band) before.set('band:' + d.band, [+d.rank, +d.y])
    if (d.spire) before.set('spire:' + d.spire, [+d.rank, +d.x])
    if (d.model) before.set('row:' + d.model, [+d.rank, el.offsetTop])
  }
  return before
}
function climb(root, before, duration) {
  let changed = false
  for (const el of root.querySelectorAll('[data-rank]')) {
    const d = el.dataset
    const key = d.band ? 'band:' + d.band : d.spire ? 'spire:' + d.spire : 'row:' + d.model
    const old = before.get(key)
    if (old && old[0] === +d.rank) continue
    let dx = 0, dy = 0
    if (d.band) dy = (old?.[1] ?? +d.base) - +d.y
    else if (d.spire) {
      if (old) dx = old[1] - +d.x
      else dy = 30
    } else dy = (old?.[1] ?? el.parentElement.offsetHeight) - el.offsetTop
    el.style.setProperty('--dx', dx + 'px')
    el.style.setProperty('--dy', dy + 'px')
    el.style.setProperty('--duration', duration + 'ms')
    el.classList.add('climb')
    if (!old) el.classList.add('enter')
    changed = true
  }
  return changed
}
function ledger(f, s) {
  return f.groups
    .map(
      (
        g,
      ) => `<article style="--c:${g.color}"><div class="bar"><button data-filter="${esc(g.name)}" aria-label="Focus ${esc(g.name)}">${esc(g.name)} ${s.filter ? '×' : '↗'}</button><b title="${exact(g.n)}">${fmt(g.n)} · ${pct(g.n, f.total)}</b></div>
 ${f.echo ? `<small>Now / previous · Previous ${fmt(g.old)} · ${g.old ? ((g.n / g.old - 1) * 100).toFixed(1) + '%' : g.n ? 'New' : '—'}</small>` : ''}
 <div class="band">${g.parts.map((p) => `<i style="flex:${p.n};background:${p.color};opacity:${p.tint}"></i>`).join('')}</div>
 ${ranking(g, f.echo, s.overrides)}</article>`,
    )
    .join('')
}
// Only retry known transport failures. Never retry invalid data, changed scope or access denials.
function retryUsage(attempt, error) {
  if (attempt !== 0) return false
  const code = Number(error?.status || error?.statusCode)
  if (code) return [408, 502, 503, 504].includes(code)
  return error?.name === 'TimeoutError' ||
    /^(?:(?:request )?timed out\b|failed to fetch$|fetch failed$|networkerror\b|(?:408|502|503|504):)/i.test(error?.message || '')
}
function resumeStep(f, until) {
  // Match the historical cutoff, not an index that may move when older rows appear.
  if (until <= f.cuts[0] || until >= f.cuts[f.frames]) return null
  // Rolling hour boundaries drift between requests. Keep the closest replay frame.
  const right = f.cuts.findIndex(t => t >= until)
  if (right === 1) return f.frames > 1 ? 1 : null
  if (right === f.frames) return right - 1
  return f.cuts[right] - until < until - f.cuts[right - 1] ? right : right - 1
}
function restoreReplay(data, s, bookmark) {
  s.step = resumeStep(timeline(data, s), bookmark.until)
  s.playing = bookmark.playing && s.step !== null
  // Validate focus at the restored cutoff: the lab may have faded since then.
  if (s.filter && !timeline(data, s).groups.some(g => g.parts.length)) s.filter = ''
}
function emptyState(live, status) {
  if (live?.skipped > 0) {
    const n = Number(live.skipped)
    return `<h2>No valid usage to display</h2><p>${n} invalid ${n === 1 ? 'row' : 'rows'} omitted. Usage may be missing.</p>`
  }
  if (live)
    return '<h2>No recorded usage yet</h2><p>Start a conversation or explore the fictional city.</p>'
  if (status === 'Reconnecting') return '<h2>Replay paused</h2><p>Waiting for fresh usage. Your place is saved in this view. Switching to Demo ends this replay.</p>'
  if (status === 'Version mismatch') return '<h2>Version mismatch</h2><p>Use the same Token Grid release on the host and Desktop, then reload plugins.</p>'
  return `<h2>${status === 'Connecting' ? 'Reading usage…' : 'Usage unavailable'}</h2><p>Check the active connection and that Token Grid is enabled for this profile.</p>`
}
function setPlaybackMode(s, mode) {
  s.mode = mode
  if (s.view === '30-Day Run' && mode === 'Rise & Fade') {
    s.view = 'By Lab'
    s.filter = ''
  }
}
function mount(root, offline = false, store = null) {
  let saved = store?.load() ?? new Map()
  let welcome = !offline && !store?.introduced?.()
  const sandbox = new Map()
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
    overrides: offline ? sandbox : saved,
    amounts: false,
    wrapped: false,
    still: false,
    pulse: null,
  }
  const demo = demoData()
  let bookmark = null,
    pending = null,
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
  root.innerHTML = `<style>${styles}</style><main class="tg${offline ? ' demo-page' : ''}"><div class="bar"><div class="row"><h1><span>⬡</span> TOKEN GRID</h1><small class="tag badge" id="status"></small></div><div class="row" id="actions"></div></div><div id="banner"></div>
 <section id="welcome" hidden aria-labelledby="intro-title">
  <small class="tag">Your AI usage, as a living city</small>
  <h2 id="intro-title">Welcome to Token Grid</h2>
  <p>Each tower is a model family. Height shows usage. The layers are individual models. Play your history to see them change rank, then select a tower to explore it.</p>
  <div class="row"><button class="main" data-key="start">Play your history</button><button data-key="tour">Explore a demo</button><button data-key="skip">Show my city</button></div>
  <small>Replay this introduction anytime with Welcome. No extra model calls.</small>
 </section>
 <dialog id="share" aria-labelledby="share-title"><h2 id="share-title">Save a postcard</h2><small>Lab mix is visible. Model names and profile are omitted. Nothing is posted.</small>
 <label>Format <select id="format"><option>Skyline</option><option>Wrapped</option></select></label>
 <label><input type="checkbox" id="amounts"> Include counts instead of shares</label><small>Skyline includes Echo when active. Wrapped shows the current frame only.</small><div class="bar"><button data-key="back">Cancel</button><button class="main" data-key="download">Download SVG</button></div></dialog><small role="status" id="feedback"></small>
 <dialog id="pick" aria-labelledby="pick-title"><h2 id="pick-title">Choose city</h2><b id="pick-name"></b>
 <p id="pick-note"></p><label>City<select id="target"></select></label><div role="alert"></div>
 <div class="bar"><button data-key="cancel">Cancel</button><button data-key="save" class="main">Save</button></div></dialog>
 <section id="body"><div id="controls"></div><small id="meaning"></small><div id="stage" class="stage"></div>
 <div id="tower-nav" hidden><button type="button" aria-label="Previous towers" aria-controls="stage">←</button><small></small><button type="button" aria-label="Next towers" aria-controls="stage">→</button></div>
 <div class="bar"><div class="row" id="transport"></div><div class="rail"><input class="track" type="range" min="1" aria-label="Replay position"><div class="pins" aria-hidden="true"></div></div><small id="stamp"></small></div>
 <div id="moments"><div id="latest"></div><details id="history"><summary>Milestones</summary><div class="pin-list"></div></details></div>
 <div id="race"></div><div id="stats" class="stats"></div><details open id="eras"><summary>Eras · select a point to replay</summary><div id="stream"></div></details><div id="legend"></div><div class="cards"></div><details><summary>How to read this city</summary><p>Traffic = input + cache reads + cache writes + output. Fresh excludes cache reads. Reasoning is not added again. These are counts, not charges. Labs are inferred from model names, not billing routes. Other includes unknowns. Local &amp; Open groups local labels and recognized open model families, including hosted ones. It does not verify hardware location. Collective groups ensemble and collective labels. Assign your own presets from the rankings. Select a model spire or a name on the leaderboard to choose its city. ◆ means a custom choice. Choose Automatic to undo. Select the pink tower to explore individual models. The leading model sits at the roof of each lab. Select a lab to watch models enter from below and climb by the selected metric. Ties favor earlier recorded use, then name. In By Model, swipe sideways or use the arrows to see more towers.</p><p>Usage is placed at the last recorded time of each observed increment. Historical timing is approximate, especially for long sessions or when the page was closed. The first import does not reconstruct individual calls. Empty periods mean no recorded usage, not proof of inactivity.</p><p>24H rolls by the hour; day windows include today in your viewer timezone. Rise & Fade shows the trailing seven displayed days or four hours. Echo outlines the preceding window on the same scale at the end of cumulative playback. Eras shows the path to the selected time.</p><p>Ambient lines are decorative. Only measured increases trigger a bright pulse. Cumulative playback uses a fixed height per token or call for the selected view and period. A quiet interval adds nothing. Rise &amp; Fade subtracts activity as it leaves the window. By Lab fits every city on one screen. Local is short for Local &amp; Open. Select a lab below to isolate it.</p></details></section></main>`
  const stop = () => {
    s.playing = false
    cancelAnimationFrame(timer)
  }
  const reset = () => {
    stop()
    s.step = null
    s.pulse = null
  }
  const picker = $('#pick'), share = $('#share')
  let exportFrame = null
  share.onclose = () => { exportFrame = null; $('#amounts').checked = false; if (pending && !s.demo && s.step === null) render() }
  let editing = ''
  function dismiss() {
    if (picker.open) picker.close()
    editing = ''
    $('#pick-name').textContent = ''
    $('#target').replaceChildren()
    $('#pick [role=alert]').textContent = ''
  }
  function choose(model) {
    if (!frame?.groups.some(g => g.parts.some(p => p.name === model))) return
    stop()
    render()
    editing = model
    $('#pick-name').textContent = model
    $('#pick-note').textContent = s.demo
      ? 'Try a move across the fictional history. Demo choices last only until you close this view.'
      : 'Applies to this exact model label across all dates on this device and profile. Usage totals stay the same.'
    $('#target').innerHTML = `<option value="">Automatic · ${esc(labOf(model))}</option>` +
      labs.map(([city]) => `<option value="${esc(city)}">${esc(city)}</option>`).join('')
    $('#target').value = s.overrides.get(model) ?? ''
    picker.showModal()
    $('#target').focus()
  }
  picker.oncancel = e => { e.preventDefault(); dismiss() }
  const unsubscribe = store?.subscribe(next => {
    saved = next
    if (s.demo) return
    s.overrides = saved
    s.pulse = null
    if (s.filter && frame?.groups[0]?.parts.length &&
        !frame.groups[0].parts.some(p => labOf(p.name, saved) === s.filter)) s.filter = ''
    render()
  })
  function applyChoice() {
    const name = editing, city = $('#target').value, focused = s.filter
    if (!picker.open || !name || (city && !validCity(city))) return
    if (s.demo) {
      if (city) sandbox.set(name, city)
      else sandbox.delete(name)
    } else if (!store?.save(name, city)) {
      $('#pick [role=alert]').textContent = 'Could not verify local storage. Cancel and reopen Token Grid to check.'
      return
    }
    dismiss()
    const dest = labOf(name, s.overrides)
    if (focused) s.filter = dest
    s.pulse = null
    render()
    $('#feedback').textContent = `${s.demo ? 'Demo' : city ? 'Saved' : 'Automatic'} · ${dest} · All dates`
    const moved = [...root.querySelectorAll('.rank [data-assign]')].find(el => el.dataset.assign === name)
    moved?.focus({preventScroll:true})
  }
  const stage = $('#stage'), nav = $('#tower-nav')
  const [prev, next] = nav.querySelectorAll('button')
  function showRange() {
    const count = Number(stage.firstElementChild?.dataset.towers || 0)
    const span = count ? stage.clientWidth : 0, full = count ? stage.scrollWidth : 0
    nav.hidden = !count || !span || full <= span + 1
    if (nav.hidden) {
      nav.querySelector('small').textContent = ''
      return
    }
    const x = Math.max(0, Math.min(stage.scrollLeft, full - span))
    const pitch = full / count
    const first = Math.min(count, Math.floor(x / pitch + 0.5) + 1)
    const last = Math.max(first, Math.min(count, Math.floor((x + span) / pitch + 0.5)))
    nav.querySelector('small').textContent = `Swipe · ${first}–${last} of ${count}`
    prev.disabled = x < 1
    next.disabled = x + span >= full - 1
  }
  stage.onscroll = showRange
  prev.onclick = () => { stage.scrollLeft -= stage.clientWidth * 0.8 }
  next.onclick = () => { stage.scrollLeft += stage.clientWidth * 0.8 }
  let rulerCache
  function rulerFor(data, f) {
    const key = JSON.stringify([s.view, s.lens, s.period, s.filter, s.mode, [...s.overrides]])
    if (!rulerCache || rulerCache.key !== key || rulerCache.source !== data) {
      rulerCache = { source:data, key, limit:fixedRuler(data, s, f.cuts) }
    }
    return rulerCache.limit
  }
  function render(chrome = true) {
    $('#feedback').textContent = ''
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
    // Limit onboarding to this surface, not a modal over unrelated Desktop panes.
    const introducing = welcome && !s.demo && !!live
    $('#welcome').hidden = !introducing
    $('#welcome [data-key=start]').disabled = !ok
    $('#body').inert = introducing
    $('#actions').innerHTML = introducing ? '' :
      (!s.demo && live ? btn('welcome', 'Welcome') : '') +
      (offline ? '' : btn('demo', s.demo ? 'Profile' : 'Demo', s.demo)) +
      (ok
        ? btn('still', s.still ? 'Motion off' : 'Motion', !s.still) +
          `<button data-key="postcard">↓ Postcard</button>`
        : '')
    $('#banner').innerHTML = ok
      ? ''
      : `<div class="banner">${emptyState(live, status)}${introducing ? '' : btn('demo', 'Explore demo')}</div>`
    if (!ok) {
      dismiss()
      frame = null
      rulerCache = null
      exportFrame = null
      $('.track').removeAttribute('aria-valuetext')
      $('.track').max = 1
      $('.track').value = 1
      $('#history summary').textContent = 'Milestones'
      if (share.open) share.close()
      $('#moments').hidden = true
      $('.pins').replaceChildren()
      $('.pin-list').replaceChildren()
      $('#latest').textContent = ''
      $('#meaning').textContent = ''
      for (const id of ['#controls', '#stage', '#stream', '#stats', '#legend', '.cards', '#stamp', '#race'])
        $(id).replaceChildren()
      showRange()
      return
    }
    const priorFocusVisible = !!frame?.groups.length
    const f = (frame = timeline(data, s)),
      run = s.view === '30-Day Run',
      atEnd = f.step === f.frames
    const motion = !s.still && !paused
    const echoAllowed = s.period !== 'All' && atEnd && s.mode === 'Cumulative' && !s.playing
    const replay = s.playing || !atEnd
    $('#status').textContent = (s.demo ? 'Fictional demo' : status) + (replay ? ' · Replay' : '')
    if (chrome || (s.filter && priorFocusVisible !== !!f.groups.length)) {
      $('#controls').innerHTML =
        `<div class="bar">${buttons('view', ['Hermes Direct', 'By Lab', 'By Model', '30-Day Run'], s.view)}${buttons('period', run ? ['30D'] : ['24H', '7D', '30D', '90D', 'All'], s.period)}</div><div class="bar"><div class="row">${buttons('lens', metrics, metrics[s.lens])}${s.filter ? btn('clear', (f.groups.length ? esc(s.filter) : 'Focus') + ' ×', true) : ''}</div><div class="row">${run ? buttons('run', ['Daily', 'Cumulative'], s.run) : ''}${s.period === 'All' || s.mode !== 'Cumulative' || run ? '' : btn('echo', 'Echo', s.echo, echoAllowed ? '' : 'disabled')}</div></div>`
      $('#transport').innerHTML =
        `<button data-key="play" class="play">${s.playing ? 'Ⅱ Pause' : '▶ Play'}</button><select aria-label="Playback mode" id="mode">${['Cumulative', 'Rise & Fade'].map((v) => `<option ${s.mode === v ? 'selected' : ''}>${v}</option>`).join('')}</select>${buttons('speed', ['1×', '2×', '4×'], s.speed + '×')}`
    }
    const echoButton = $('[data-key="echo"]')
    if (echoButton) echoButton.disabled = !echoAllowed
    stage.classList.toggle('still', !motion)
    stage.innerHTML = run
      ? `<div class="run"><div class="bar"><b>30-Day Run · ${s.run}</b><small>${fmt(f.total)} ${metrics[s.lens]}</small></div>${river(f, s, true)}</div>`
      : skyline(f, s, width, false, rulerFor(data, f))
    showRange()
    const scrub = $('.track')
    scrub.max = f.frames
    scrub.value = f.step
    const stamp = dateLabel(f.until - 1, f.hour)
    scrub.setAttribute('aria-valuetext', stamp)
    $('#stamp').textContent = stamp
    const points = milestones(f, s), last = points.at(-1)
    const describe = p => `${dateLabel(f.cuts[p.step] - 1, f.hour)} · ${p.note}`
    $('#meaning').textContent = [explain[s.lens], s.demo ? 'Fictional data' : 'Timing approximate · last observation',
      !s.demo && data.skipped ? `Partial data · ${Number(data.skipped)} invalid rows omitted` : '',
      !s.demo && !data.sampling ? 'Sampling unavailable' : '',
      !f.total ? 'No recorded activity for this selection' : ''].filter(Boolean).join('  /  ')
    $('#moments').hidden = !last
    $('#latest').innerHTML = last ? `<small>◆ ${metrics[s.lens].toUpperCase()} · ${dateLabel(f.cuts[last.step]-1, f.hour)}</small> <b>${esc(last.note)}</b>` : ''
    $('.pins').innerHTML = points.map(p => `<i style="left:${100*(p.step-1)/Math.max(1,f.frames-1)}%"></i>`).join('')
    $('#history summary').textContent = `Milestones · ${points.length} frames · approximate timing`
    $('.pin-list').innerHTML = points.reverse().map(p => `<button data-jump="${p.step}">${esc(describe(p))}</button>`).join('')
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
    const focused = s.filter && s.view === 'By Model'
    $('#legend').innerHTML =
      `<div class="bar"><b>${focused ? 'Source' : s.filter ? 'Models' : 'Lab breakdown'}</b><small>${f.echo ? 'Now / previous · dashed outline' : s.demo ? 'Synthetic usage' : `As of ${dateLabel(data.now, true)}`}</small></div><small>${s.demo ? 'Illustrative data only.' : `Timing approximate · assigned at last observation · ${pct(f.approx, f.total)} in multi-second records. ${data.skipped ? Number(data.skipped) + ' invalid rows omitted.' : ''} ${data.sampling ? '' : 'Sampling unavailable.'}`}</small>`
    $('#race').innerHTML = focused ? ledger(f, s) : ''
    $('.cards').innerHTML = focused ? '' : ledger(f, s)
    $('#legend').hidden = !!focused && s.demo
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
    cancelAnimationFrame(timer)
    if (!s.playing || paused) return
    const interval = replayInterval(frame.frames, s.speed)
    let due = performance.now() + interval
    function advance(now) {
      if (now >= due) {
        due = nextBeat(due, now, interval)
        const animate = !s.still && !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
          (s.view === 'By Lab' || (s.view === 'By Model' && s.filter))
        const before = animate ? rankOrigins(root) : null
        s.step = Math.min(frame.frames, frame.step + 1)
        const done = s.step === frame.frames
        if (done) reset()
        render(done)
        if (before) climb(root, before, Math.min(interval, 640 / s.speed))
        if (done) return
      }
      timer = requestAnimationFrame(advance)
    }
    timer = requestAnimationFrame(advance)
  }
  function jump(n) {
    stop()
    s.pulse = null
    s.step = n === frame.frames ? null : n
    render()
  }
  function focusCity(lab) {
    s.filter = s.filter ? '' : lab
    if (s.view === 'By Lab' || s.view === 'By Model') s.view = s.filter ? 'By Model' : 'By Lab'
    $('#stage').scrollLeft = 0
    render()
    tick()
  }
  $('.tg').onkeydown = (e) => {
    const model = e.target.closest('g[data-assign]')
    if (model && ['Enter',' '].includes(e.key)) {
      e.preventDefault()
      return choose(model.dataset.assign)
    }
    const city = e.target.closest('[data-city]')
    if (!city || !['Enter', ' '].includes(e.key)) return
    e.preventDefault()
    focusCity(city.dataset.city)
    $('[data-key=clear]')?.focus({ preventScroll: true })
  }
  $('.tg').onclick = (e) => {
    const model = e.target.closest('[data-assign]')
    if (model) return choose(model.dataset.assign)
    const city = e.target.closest('[data-city]')
    if (city) return focusCity(city.dataset.city)
    const r = e.target.closest('.river')
    if (r) {
      const box = r.getBoundingClientRect()
      jump(
        Math.min(frame.frames, 1 + Math.floor(((e.clientX - box.left) / box.width) * frame.frames)),
      )
      return
    }
    const b = e.target.closest('button')
    if (!b || nav.contains(b)) return
    const key = b.dataset.key,
      v = b.textContent
    if (b.dataset.jump) return jump(Number(b.dataset.jump))
    if (key === 'back') return share.close()
    if (key === 'download' && share.open && exportFrame) {
      saveCard(exportFrame, { ...s, wrapped: $('#format').value === 'Wrapped', amounts: $('#amounts').checked })
      share.close()
      return
    }
    if (key === 'cancel') return dismiss()
    if (key === 'save') return applyChoice()
    if (b.dataset.filter) return focusCity(b.dataset.filter)
    if (key === 'welcome') {
      stop()
      welcome = true
      render()
      $('#welcome button:not(:disabled)')?.focus({preventScroll:true})
      return
    }
    // An ordinary Play or Demo click must never acknowledge the introduction.
    if (b.closest('#welcome') && !$('#welcome').hidden && ['start', 'tour', 'skip'].includes(key)) {
      welcome = false
      store?.introduce?.()
    }
    if (key === 'start') {
      reset()
      Object.assign(s, { view: 'By Lab', filter: '', period: 'All', mode: 'Cumulative', echo: false, playing: true, step: 1 })
    }
    if (key === 'demo' || key === 'tour') {
      bookmark = null
      reset()
      s.demo = !s.demo
      s.overrides = s.demo ? sandbox : saved
      s.filter = ''
      s.amounts = false
      $('#amounts').checked = false
    }
    if (key === 'clear') return focusCity('')
    if (key === 'period') {
      reset()
      s.period = v
    }
    if (key === 'view') {
      s.view = v
      if (v === 'By Lab') s.filter = ''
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
      stop()
      render()
      exportFrame = frame
      $('#amounts').checked = false
      share.showModal()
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
    if (e.target.id === 'mode') {
      setPlaybackMode(s, e.target.value)
      render()
    }
  }
  let layoutFrame
  const resize = new ResizeObserver(([e]) => {
    // A model debut adds a row. Height-only changes must not erase its animation.
    if (width === e.contentRect.width) return
    width = e.contentRect.width
    // Size the pane without making the moving skyline a CSS query container:
    // WebKit can reset vertical scroll on every redraw of that container.
    cancelAnimationFrame(layoutFrame)
    if (width > 0) layoutFrame = requestAnimationFrame(() => {
      $('.tg').classList.toggle('compact', width <= 700)
      $('.tg').classList.toggle('narrow', width <= 450)
      render()
    })
  })
  resize.observe($('.tg'))
  function update(next, state) {
    const previous = live
    status = state
    live = next
    pending = null
    if (s.demo) return
    if (!live) {
      // Drop all displayed usage. Only a time and playback intent survive a missed read
      // in this mount; Page remounts on a connection or profile change.
      if (state !== 'Disconnected') bookmark = null
      else if (frame && s.step !== null) bookmark = { until: frame.until, playing: s.playing }
      if (bookmark) status = 'Reconnecting'
      reset()
      if (!bookmark) s.filter = ''
      render()
      return
    }
    if (bookmark) {
      const savedPosition = bookmark
      bookmark = null
      if (next.rows.length) {
        restoreReplay(next, s, savedPosition)
        render()
        tick()
        return
      }
    }
    if ((s.step !== null || share.open) && previous && next.rows.length) {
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
          const name = labOf(row[1], s.overrides)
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
      share.onclose = null
      if (share.open) share.close()
      unsubscribe?.()
      dismiss()
      resize.disconnect()
      cancelAnimationFrame(layoutFrame)
      stage.onscroll = prev.onclick = next.onclick = null
      $('.tg').onkeydown = $('.tg').onclick = $('.tg').onchange = $('.tg').oninput = null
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
    retry: retryUsage,
    retryDelay: 900,
    gcTime: 0,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const valid = () =>
        host.state.connectionId.get() === connection && host.state.profile.get() === profile
      if (!valid()) throw Error('Scope changed')
      const data = await ctx.rest('/usage', { timeoutMs: 8000 })
      if (valid() && data?.version && data.version !== '0.1.0') throw Error('Version mismatch')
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
    const store = cityStore(ctx.storage, connection, profile, () =>
      host.state.connectionId.get() === connection && host.state.profile.get() === profile)
    app.current = mount(el.shadowRoot || el.attachShadow({ mode: 'open' }), false, store)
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
    const error = query.error, reason = error?.message || ''
    const blocked = ['Scope changed', 'Invalid usage', 'Incompatible profile'].includes(reason) ||
      [401, 403, 404].includes(Number(error?.status || error?.statusCode)) || /^(401|403|404):/.test(reason)
    const failure = reason === 'Version mismatch' ? reason : blocked ? 'Unavailable' : 'Disconnected'
    app.current.update(query.isError ? null : query.data,
      query.isError ? failure : query.data ? 'Live · 10s' : 'Connecting')
  }, [query.data, query.isError, query.error])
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
