// 《下课以后》时间轴排程单测：镜头时长 = max(最短时长, 台词排下来的长度)，中英两版各自伸缩
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, LEAD, GAP, TAIL } from '../video/after-class/tools/timeline-lib.mjs'

const script = {
  shots: [
    { id: 's01', min: 3, lines: [] },
    { id: 's02', min: 2, lines: [
      { who: 'bot402', zh: '到！', en: 'Here!' },
      { who: 'vendo', zh: '不是叫你。', en: 'Not you.' },
    ] },
    { id: 's03', min: 6, lines: [
      { who: 'uncleb', zh: '早年间', en: 'Back in the day', at: 2 },
      { who: 'bot402', zh: '我……有工作了？', en: 'I… have a JOB?', bubble: true, dur: 1.5 },
    ] },
  ],
}
const durs = { 's02-0': 0.4, 's02-1': 1.0, 's03-0': 1.2 }

test('无台词镜头按最短时长', () => {
  const tl = buildTimeline(script, durs, 'zh')
  assert.equal(tl.shots[0].start, 0)
  assert.equal(tl.shots[0].end, 3)
})

test('台词顺排、句间留 GAP，镜头被台词撑长', () => {
  const tl = buildTimeline(script, durs, 'zh')
  const [a, b] = tl.lines.filter(l => l.shot === 's02')
  assert.equal(a.start, 3 + LEAD)
  assert.equal(b.start, +(a.end + GAP).toFixed(3))
  const s = tl.shots[1]
  assert.equal(s.end, +(b.end + TAIL).toFixed(3))
  assert.ok(s.end - s.start > 2)
})

test('at 把台词钉在镜头内固定秒数，气泡按 dur 占位且不需要配音', () => {
  const tl = buildTimeline(script, durs, 'en')
  const s = tl.shots[2]
  const [a, b] = tl.lines.filter(l => l.shot === 's03')
  assert.equal(a.start, +(s.start + 2).toFixed(3))
  assert.equal(b.bubble, true)
  assert.equal(+(b.end - b.start).toFixed(3), 1.5)
  assert.equal(b.wav, undefined)
  assert.equal(s.end, +Math.max(s.start + 6, b.end + TAIL).toFixed(3))
})

test('字幕取对应语言，镜头首尾相接', () => {
  const zh = buildTimeline(script, durs, 'zh'), en = buildTimeline(script, durs, 'en')
  assert.equal(zh.subs[0].text, '到！')
  assert.equal(en.subs[0].text, 'Here!')
  for (const tl of [zh, en]) {
    for (let i = 1; i < tl.shots.length; i++) assert.equal(tl.shots[i].start, tl.shots[i - 1].end)
    assert.equal(tl.duration, tl.shots.at(-1).end)
  }
})

test('缺配音时报错并指出是哪一句', () => {
  assert.throws(() => buildTimeline(script, { 's02-0': .4 }, 'zh'), /s02-1/)
})

test('英文台词更长时镜头跟着变长', () => {
  const long = { ...durs, 's02-1': 3.0 }
  const a = buildTimeline(script, durs, 'en'), b = buildTimeline(script, long, 'en')
  assert.ok(b.shots[1].end - b.shots[1].start > a.shots[1].end - a.shots[1].start)
})

test('音效时间点：数字为镜头内秒数，c/e 钉在台词开头/结尾，~ 取台词中间比例', () => {
  const sc = { shots: [{ id: 's01', min: 3, lines: [], sfx: [['hah', 0.5]] },
    { id: 's02', min: 2, lines: [{ who: 'bot402', zh: '到！', en: 'Here!' }, { who: 'vendo', zh: '不是叫你。', en: 'Not you.' }],
      sfx: [['beep', 'c0-0.1'], ['thud', 'e1+0.2'], ['coin', 'c1~0.5'], ['mute', 'c0', 1.5]] }] }
  const tl = buildTimeline(sc, durs, 'zh')
  const [a, b] = tl.lines
  const at = k => tl.sfx.find(x => x.kind === k)
  assert.equal(at('hah').at, 0.5)
  assert.equal(at('beep').at, +(a.start - .1).toFixed(3))
  assert.equal(at('thud').at, +(b.end + .2).toFixed(3))
  assert.equal(at('coin').at, +((b.start + b.end) / 2).toFixed(3))
  assert.equal(at('mute').dur, 1.5)
})

test('镜头可用 tail 覆盖段尾留白（一镜到底的段落之间不留空）', () => {
  const sc = { shots: [{ id: 'b1', min: 0, tail: 0.1, lines: [{ who: 'bot402', zh: '到！', en: 'Here!' }] },
    { id: 'b2', min: 0, lines: [{ who: 'bot402', zh: '到！', en: 'Here!' }] }] }
  const tl = buildTimeline(sc, { 'b1-0': 1, 'b2-0': 1 }, 'zh')
  assert.equal(tl.shots[0].end, +(LEAD + 1 + 0.1).toFixed(3))
  assert.equal(tl.shots[1].end - tl.shots[1].start, +(LEAD + 1 + TAIL).toFixed(3))
})
