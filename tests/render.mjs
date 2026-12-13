// Run together with the pure renderer (see tests/check.py). No React or account required.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const sample = demoData(),
  state = { period: 'All', mode: 'Cumulative', lens: 0, view: 'By Lab', demo: true }
const end = timeline(sample, state)
for (const period of ['All', '24H', '7D', '30D', '90D']) {
  for (const lens of [0, 1, 2, 3]) {
    const s = { ...state, lens, period },
      full = timeline(sample, s)
    const relevant = sample.rows.filter((r) => r[0] >= full.low && r[0] <= sample.now)
    assert.equal(full.total, sum(relevant.map((r) => measure(r, lens))))
    assert.equal(full.total, sum(full.groups.map((g) => g.n)))
    assert.equal(full.total, sum(full.bins.flatMap((bin) => [...bin.values()])))
    for (const step of [1, Math.ceil(full.frames / 2), full.frames]) {
      const f = timeline(sample, { ...s, step })
      const present = relevant.filter((r) => r[0] < f.until)
      assert.deepEqual(new Set(f.current.keys()), new Set(present.map((r) => r[1])))
      assert.equal(f.total, sum(present.map((r) => measure(r, lens))))
      const fading = timeline(sample, { ...s, step, mode: 'Rise & Fade' })
      assert.equal(
        fading.total,
        sum(present.filter((r) => r[0] >= fading.low).map((r) => measure(r, lens))),
      )
    }
  }
}
const early = timeline(sample, { ...state, step: 20 })
assert.doesNotMatch(
  skyline(early, state, 900) + ledger(early, state) + river(early, { ...state, era: 'Share' }),
  /gemini-tide|Google|gpt-zenith|claude-iris/,
)
const card = skyline(end, state, 1100, true)
assert.doesNotMatch(card, /zenith|sable|tide|<title>|<script|unknown|NaN/)
assert.ok(!card.includes(fmt(end.total)))
assert.equal(timeline({ now: sample.now, rows: [] }, state).total, 0)
const fixture = {
  now: sample.now,
  rows: [
    [sample.now - 172800, 'gemini-x', 1, 0, 0, 0, 1, sample.now - 172800],
    [sample.now - 86400, 'gpt-x', 1, 2, 3, 4, 1, sample.now - 86400],
    [sample.now, 'claude-x', 2, 3, 4, 5, 1, sample.now],
  ],
}
const f = timeline(fixture, { ...state, period: '24H', echo: true })
assert.equal(f.total, 14)
assert.equal(sum(f.groups.map((g) => g.old)), 10)
const day = { ...state, period: '24H' }
const current = timeline(fixture, day)
assert.match(skyline(current, day, 1100), /Google/)
assert.match(skyline(current, day, 1100), /Faded/)
for (const amounts of [false, true]) {
  const today = skyline(current, { ...day, amounts }, 1100, true)
  assert.match(today, /Anthropic/)
  assert.doesNotMatch(today, /OpenAI|Google|Faded/)
  const comparison = skyline(f, { ...day, echo: true, amounts }, 1100, true)
  assert.match(comparison, /OpenAI/)
  assert.doesNotMatch(comparison, /Google|Faded/)
}
const warning = emptyState({ rows: [], skipped: 3 }, 'Live')
assert.match(warning, /3 invalid rows omitted/)
assert.doesNotMatch(warning, /No recorded usage yet/)
assert.match(emptyState({ rows: [], skipped: 0 }, 'Live'), /No recorded usage yet/)
assert.equal(labOf('not-yet-known'), 'Other')
if (process.argv[2]) {
  const tabs = ['Traffic', 'Fresh', 'Output', 'Calls']
    .map((label, lens) => {
      const s = { ...state, lens },
        f = timeline(sample, s)
      return `<input type="radio" name="lens" id="lens${lens}" ${lens ? '' : 'checked'}><label for="lens${lens}">${label}</label><section><div class="stage">${skyline(f, s, 800)}</div><div class="bar"><h2>${fmt(f.total)} · ${label}</h2><small>${explain[lens]}</small></div>${river(f, { ...s, era: 'Share' })}<div class="cards">${ledger(f, s).replace(/<button[^>]*>(.*?) ↗<\/button>/g, '<strong>$1</strong>')}</div></section>`
    })
    .join('')
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Token Grid · Fictional demo</title><style>body{background:#090a1f;margin:0} ${styles} .fallback{display:flex;flex-wrap:wrap;gap:8px}.fallback section{order:2;display:none;width:100%}.fallback input{position:absolute;opacity:0}.fallback label{border:1px solid #40486e;border-radius:6px;padding:6px 11px;cursor:pointer}.fallback input:checked+label{background:#6cedee;color:#06071a}.fallback input:checked+label+section{display:block}.fallback h1,.fallback p{width:100%}</style><body><div id="city"><main class="tg fallback"><h1>⬡ TOKEN GRID · <small>FICTIONAL DEMO</small></h1><p>Switch lenses below. Open the downloaded file in a browser for playback, Echo and postcards.</p>${tabs}</main></div><script>${process.env.GRID_RENDERER}\nmount(document.getElementById('city').attachShadow({mode:'open'}),true)</script></body></html>`
  writeFileSync(process.argv[2], html)
}
console.log('Renderer: totals, bounds, replay, rolling windows, Echo, private postcard and empty states passed')
