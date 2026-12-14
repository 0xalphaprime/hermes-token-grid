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
// 2×: rank changes fit inside the same clock as growth. Never compress a stall into a burst.
for (const speed of [1, 2, 4]) {
  const beat = replayInterval(125, speed)
  assert.equal(beat, 256 / speed)
  assert.equal(nextBeat(1000, 1008, beat), 1000 + beat)
  assert.equal(nextBeat(1000, 2000, beat), 2000 + beat)
}
assert.equal(replayInterval(7, 2), 500)
assert.equal(replayInterval(1000, 2), 60)
// A single full-scale ruler must fit every frame, even while the leader changes.
for (const view of ['By Lab','By Model','Hermes Direct']) {
  for (const mode of ['Cumulative','Rise & Fade']) {
    const opts = {...state,view,mode}
    const ceiling = fixedRuler(sample, opts, end.cuts)
    const all = end.cuts.slice(1).map((_,i) => timeline(sample,{...opts,step:i+1}))
    const peaks = all.map(f => view==='By Lab' ? Math.max(0,...f.groups.map(g=>g.n)) : view==='By Model' ? Math.max(0,...f.current.values()) : f.total)
    assert.ok(ceiling >= Math.max(...peaks))
    assert.ok(ceiling < 1.5 * Math.max(...peaks))
  }
}
// Portrait shows each lab and uses the same vertical ruler as the wide skyline.
for (const width of [284, 354, 394, 638]) {
  for (const mode of ['Cumulative', 'Rise & Fade']) {
    const opts = { ...state, mode }
    const narrow = fixedRuler(sample, opts, end.cuts)
    for (const step of [1, 20, 100, end.frames]) {
      const f = timeline(sample, { ...opts, step })
      const chart = skyline(f, opts, width, false, narrow)
      assert.doesNotMatch(chart, />Rest<|min-width:/)
      assert.equal((chart.match(/data-city=/g) || []).length, f.groups.filter(g => g.parts.length).length)
    }
  }
  const models = { ...state, view: 'By Model' }
  const spires = skyline(end, models, width, false, fixedRuler(sample, models, end.cuts))
  assert.equal((spires.match(/data-assign=/g) || []).length, end.current.size)
  assert.match(spires, /min-width:/)
}
const early = timeline(sample, { ...state, step: 20 })
assert.doesNotMatch(
  skyline(early, state, 900) + ledger(early, state) + river(early, { ...state, era: 'Share' }),
  /gemini-tide|Google|gpt-zenith|claude-iris/,
)
// Model labels sit on the tower face, including during replay, never on a badge.
for (const frame of [end, timeline(sample, { ...state, step: 100 })]) {
  const city = skyline(frame, state, 1100)
  assert.match(city, /data-band=/)
  assert.match(city, /data-city="Anthropic"/)
  assert.match(city, /data-band="claude-sable"/)
  assert.doesNotMatch(city, /<animate/) // seeks and stills land on exact geometry
  assert.match(city, />sable[^<]*<\/text>/)
  assert.doesNotMatch(city, /<rect[^>]*\srx=/)
}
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
// One retry for transport failures, no retry for permission or data failures.
for (const error of [{name:'TimeoutError'}, Error('Request timed out after 8000ms'), {status:503}, Error('Failed to fetch')]) {
  assert.equal(retryUsage(0,error),true)
  assert.equal(retryUsage(1,error),false)
}
for (const error of [Error('403: denied'), {status:401,message:'Failed to fetch'}, Error('Scope changed'), Error('Invalid usage')])
  assert.equal(retryUsage(0,error),false)
const cursor = { cuts:[0,10,20,30,40],frames:4 }
assert.equal(resumeStep(cursor,20),2)
assert.equal(resumeStep(cursor,21),2)
assert.equal(resumeStep(cursor,19),2)
assert.equal(resumeStep(cursor,39),3)
assert.equal(resumeStep({cuts:[-10,...cursor.cuts],frames:5},20),3)
for (const limit of [-5,0,40,50]) assert.equal(resumeStep(cursor,limit),null)
// Reconnect after reset: Local & Open was active at the bookmark but has faded by now.
const disconnected = { ...state, view: 'By Model', mode: 'Rise & Fade', filter: LOCAL, step: null, playing: false }
assert.equal(timeline(sample, disconnected).total, 0)
for (const playing of [false, true]) {
  const s = { ...disconnected }
  restoreReplay(sample, s, { until: early.until, playing })
  assert.equal(s.step, early.step)
  assert.equal(s.playing, playing)
  assert.equal(s.filter, LOCAL)
  assert.ok(timeline(sample, s).current.has('local-orbit'))
}
// A lab that only appears later must not keep focus at the restored frame.
const futureLab = { ...disconnected, filter: 'Google' }
restoreReplay(sample, futureLab, { until: early.until, playing: false })
assert.equal(futureLab.filter, '')
assert.match(emptyState(null,'Reconnecting'),/Replay paused/)
const warning = emptyState({ rows: [], skipped: 3 }, 'Live')
assert.match(warning, /3 invalid rows omitted/)
assert.doesNotMatch(warning, /No recorded usage yet/)
assert.match(emptyState({ rows: [], skipped: 0 }, 'Live'), /No recorded usage yet/)
assert.equal(labOf('not-yet-known'), 'Other')
for (const name of ['glmatrix', 'llamazing']) assert.equal(labOf(name), 'Other', name)
for (const name of ['qwen38', 'Qwen3.5', 'glm-5', 'nemotron-3', 'llama3', 'gpt-oss', 'gemma'])
  assert.equal(labOf(name), 'Local & Open', name)
// Known open families and multi-model presets are independent of private overrides.
for (const model of ['local-aurora', 'ollama', 'ollama:mini']) assert.equal(labOf(model), LOCAL)
for (const model of ['ensemble-orbit','collective-fast','ensemble']) assert.equal(labOf(model), 'Collective')
for (const model of ['locality','ensembles','collectively']) assert.equal(labOf(model), 'Other')
const custom = { ...day, echo: true, overrides: new Map([['claude-x', LOCAL], ['gpt-x', 'Collective']]) }
const assigned = timeline(fixture, custom)
assert.equal(assigned.total, f.total)
assert.equal(assigned.groups.find(g => g.name === LOCAL).n, f.total)
assert.equal(assigned.groups.find(g => g.name === 'Collective').old, 10)
assert.equal(timeline(fixture, {...custom,filter: LOCAL}).total, f.total)
assert.equal(timeline(fixture, {...custom,filter: 'Anthropic'}).total, 0)
assert.equal(sum(assigned.bins.map(b => b.get(LOCAL) || 0)), f.total)
for (const amounts of [true,false]) {
  const svg = skyline(assigned, {...custom,amounts}, 1100, true)
  assert.match(svg, /Collective/)
  assert.doesNotMatch(svg, /claude-x|gpt-x|data-assign|data-model|Anthropic/)
}
assert.equal(timeline(fixture, day).groups.some(g=>g.name===LOCAL),false)
// Local preferences must round-trip, respect connection/profile, and survive a second pane.
const memory = new Map()
const storage = { get: (key, fallback) => memory.get(key) ?? fallback,
  set: (key, data) => memory.set(key, JSON.parse(JSON.stringify(data))) }
const home = cityStore(storage, 'x', 'a', () => true)
const peer = cityStore(storage, 'x', 'a', () => true)
let notified
const off = peer.subscribe(next => { notified = next })
assert.equal(home.save('custom-x', LOCAL), true)
assert.equal(notified.get('custom-x'), LOCAL)
assert.equal(peer.load().get('custom-x'), LOCAL)
assert.equal(cityStore(storage, 'x', 'b', () => true).load().size, 0)
assert.equal(cityStore(storage, 'y', 'a', () => true).load().size, 0)
assert.equal(cityStore(storage, 'x', 'a', () => false).save('custom-x', 'Google'), false)
assert.equal(home.save('custom-x', 'Invalid'), false)
assert.equal(cityStore({...storage, set() {}}, 'x', 'a', () => true).save('custom-x', ''), false)
assert.equal(home.save('custom-x', ''), true)
assert.equal(notified.size, 0)
assert.equal(peer.load().size, 0)
off()
// Local & Open is one city; its component models stay distinct at every zoom level.
const models = [
  'local-fox',
  'qwen3:8b',
  'nemotron-small',
  'deepseek-test',
  'llama-3',
  'glm-5',
  'mistral-test',
  'gemma-3',
  'gpt-oss-20b',
  'sparrow:30b',
]
const mixed = {
  now: sample.now,
  rows: [...models, 'gpt-dawn', 'gemini-cloud', 'claude-demo', 'grok-sun', 'unknown'].map(
    (name, i) => [sample.now, name, i + 1, 1, 2, 3, 1, sample.now],
  ),
}
for (let lens = 0; lens < 4; lens++) {
  const opts = { ...state, lens },
    all = timeline(mixed, opts)
  assert.deepEqual(
    all.groups.map((g) => g.name),
    ['Local & Open', 'Anthropic', 'OpenAI', 'xAI', 'Google', 'Other'],
  )
  const local = all.groups[0],
    focused = timeline(mixed, { ...opts, filter: local.name })
  assert.deepEqual(new Set(local.parts.map((p) => p.name)), new Set(models))
  assert.equal(focused.total, local.n)
  const inside = skyline(focused, { ...opts, view: 'By Model', filter: local.name }, 365)
  assert.doesNotMatch(inside, />Rest<|gpt-dawn/)
  for (const name of models) assert.ok(inside.includes(`<title>${name} ·`))
  assert.equal(local.n, sum(mixed.rows.slice(0, models.length).map((r) => measure(r, lens))))
  assert.equal(all.bins.at(-1).get(local.name), local.n)
  assert.equal(focused.bins.at(-1).size, models.length)
  assert.equal(sum(all.groups.map((g) => g.n)), all.total)
  assert.match(skyline(all, opts, 365), /data-city="Local &amp; Open"/)
  const exported = skyline(all, opts, 1100, true)
  assert.match(exported, /Local &amp; Open/)
  assert.doesNotMatch(exported, /data-city|qwen3|nemotron|sparrow/)
}
// Leaving a focused run via Rise & Fade restores drill-down across labs.
const run = { ...state, view: '30-Day Run', period: '30D', filter: 'Local & Open' }
setPlaybackMode(run, 'Rise & Fade')
assert.equal(run.mode, 'Rise & Fade')
assert.equal(run.view, 'By Lab')
assert.equal(run.filter, '')
const restored = skyline(timeline(mixed, run), run, 1100)
assert.match(restored, /data-city="Local &amp; Open"/)
assert.match(restored, /data-city="OpenAI"/)
// New models enter only when recorded. Ties keep the incumbent; a later burst can leapfrog it.
const raceState = { ...state, filter: 'Anthropic', view: 'By Model' }
const raceData = { now: sample.now, rows: [
  [4, 'claude-orchid', 90, 1], [4, 'claude-elm', 60, 2], [3, 'claude-iris', 10, 3],
  [2, 'claude-iris', 50, 6], [1, 'claude-iris', 15, 2], [0, 'claude-iris', 25, 1],
  [2, 'gpt-dawn', 700, 75],
].map(([age, model, n, calls]) => [sample.now - age * 86400, model, n, 0, 0, 0, calls, sample.now - age * 86400]) }
for (const [i, rank] of [0, 3, 3, 2, 1].entries()) {
  const snap = timeline(raceData, { ...raceState, step: i + 1 })
  const group = snap.groups[0]
  assert.equal(group.parts.findIndex(p => p.name === 'claude-iris') + 1, rank)
  const overview = skyline(snap, state, 1000), focus = skyline(snap, raceState, 365)
  const board = ledger(snap, raceState)
  assert.doesNotMatch(board + overview + focus, /gpt-dawn/)
  if (!rank) assert.doesNotMatch(board + overview + focus, /claude-iris/)
  else {
    assert.ok(board.includes(`data-model="claude-iris" data-rank="${rank}"`))
    assert.ok(focus.includes(`data-spire="claude-iris"`))
  }
  assert.deepEqual([...overview.matchAll(/data-band="([^"]+)"/g)].map(m => m[1]), group.parts.map(p => p.name).reverse())
  assert.doesNotMatch(skyline(snap, raceState, 1100, true), /data-rank|data-band|data-spire|data-tower|data-layer|<animate|claude-/)
}
assert.equal(timeline(raceData, { ...raceState, step: 2, lens: 3 }).groups[0].parts[0].name, 'claude-iris')
assert.equal(shortModel('claude-opus-5-5'), 'Opus 5.5')
assert.equal(shortModel('claude-fable-5-2'), 'Fable 5.2')
// Older releases could mark the guide as seen before it appeared.
memory.set('intro.cities.v1.' + JSON.stringify(['x','a']), true)
assert.equal(home.introduced(), false)
home.introduce()
assert.equal(peer.introduced(), true)
assert.equal(cityStore(storage,'x','b',()=>true).introduced(), false)
assert.match(emptyState(null, 'Version mismatch'), /Version mismatch/)
const moments = i => milestones(timeline(raceData, {...raceState, step:i}), raceState)
assert.doesNotMatch(JSON.stringify(moments(1)), /iris/)
assert.doesNotMatch(JSON.stringify(moments(4)), /takes the lead/)
assert.match(moments(5).at(-1).note, /iris takes the lead from claude-orchid/)
for (const lens of [0,1,2,3]) {
  const opts = {...state,lens}
  const hist = timeline(sample,opts)
  assert.deepEqual(milestones(hist,opts).filter(p=>p.step<=40), milestones(timeline(sample,{...opts,step:40}),opts))
  assert.equal(hist.total,sample.rows.reduce((n,r)=>n+[r[2]+r[3]+r[4]+r[5],r[2]+r[4]+r[5],r[5],r[6]][lens],0))
}
for (const wrapped of [false,true]) for (const amounts of [false,true]) {
  const svg = postcard(f,{...day,wrapped,amounts})
  assert.doesNotMatch(svg,/claude-x|gpt-x|gemini-x|Google|data-model|data-band|<script|<title>|NaN/)
  assert.match(svg,/Anthropic/)
  assert.equal(svg.includes('OpenAI'), !wrapped)
  assert.equal(svg.includes('>14<'), amounts)
  if(wrapped) assert.match(svg,/1080 1080/)
}
const spring = new Date(2026,2,9,12).getTime()/1000
const autumn = new Date(2026,10,2,12).getTime()/1000
for (const now of [spring,autumn]) {
  const start = midnight(now,-6), rows = [start-1,start,now].map(t=>[t,'gpt-x',1,0,0,0,1,t])
  const week = timeline({now,rows},{...state,period:'7D',echo:true})
  assert.equal(week.frames,7); assert.equal(week.total,2); assert.equal(week.groups[0].old,1)
  assert.equal(week.cuts[0], start)
}
if (process.argv[2]) {
  const tabs = ['Traffic', 'Fresh', 'Output', 'Calls']
    .map((label, lens) => {
      const s = { ...state, lens },
        f = timeline(sample, s)
      return `<input type="radio" name="lens" id="lens${lens}" ${lens ? '' : 'checked'}><label for="lens${lens}">${label}</label><section><div class="stage">${skyline(f, s, 800, false, fixedRuler(sample, s, f.cuts))}</div><div class="bar"><h2>${fmt(f.total)} · ${label}</h2><small>${explain[lens]}</small></div>${river(f, { ...s, era: 'Share' })}<div class="cards">${ledger(f, s).replace(/<button[^>]*>([^<]*?)(?: ↗|<span[^>]*><\/span>)?<\/button>/g, '<strong class="name">$1</strong>')}</div></section>`
    })
    .join('')
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Token Grid · Fixed scale · Fictional demo</title><style>body{background:#090a1f;margin:0} ${styles} @media(max-width:736px){.fallback .cards{grid-template-columns:1fr}} .fallback{display:flex;flex-wrap:wrap;gap:8px}.fallback section{order:2;display:none;width:100%}.fallback input{position:absolute;opacity:0}.fallback label{border:1px solid #40486e;border-radius:6px;padding:6px 11px;cursor:pointer}.fallback input:checked+label{background:#6cedee;color:#06071a}.fallback input:checked+label+section{display:block}.fallback h1,.fallback p{width:100%}.fallback .rank{display:grid;grid-template-columns:30px minmax(0,1fr) auto}.fallback .cards .bar{display:flex;justify-content:space-between}</style><body><div id="city"><main class="tg fallback"><h1>⬡ TOKEN GRID · <small>FICTIONAL DEMO</small></h1><p>Switch lenses below. Open the downloaded file in a browser for playback, Echo and postcards.</p>${tabs}</main></div><script>${process.env.GRID_RENDERER}\nmount(document.getElementById('city').attachShadow({mode:'open'}),true)</script></body></html>`
  writeFileSync(process.argv[2], html.replace(/[ \t]+$/gm, '') + '\n')
}
console.log(
  'Renderer: totals, bounds, replay, rolling windows, Echo, private postcard and empty states passed',
)
