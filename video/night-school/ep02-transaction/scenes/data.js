// 离谱真数据：USDC 每小时约 5,400 笔（≈ 每秒 1.5 笔）→ 10 万 USDC 以上每分钟约 1.6 笔（≈ 每 40 秒一笔），换算值标明算法
import { h, Scene, svgLayer, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox, whaleSVG } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const o1 = s.cue(3, -.35)
  const b1 = dataBox(960, 470, 1000, { n: '0', d: 'USDC transfers per hour on Arc', s: 'Arc mainnet · Nov 19, 2026' })
  const T1 = s.cue(1, -.1)
  s.add(b1, T1, { out: o1 })
  // 一串 USDC 小币，按每秒 1.5 个的节奏从右往左流过
  const flow = svgLayer(1920, 120, '<g class="d"></g>')
  flow.style.top = '700px'
  const TF = s.word(2, 'one and a half', -.3)
  s.add(flow, TF, { out: o1, anim: 'fade' })
  s.add(pill(960, 860, '≈ 1.5 per second on average  (5,400 ÷ 3,600)', 'cyan'), s.word(2, 'second', -.3), { out: o1, anim: 'pop' })
  const b2 = dataBox(960, 470, 1000, { n: '≈ 1.6 / min', d: 'transfers of 100,000 USDC or more', s: 'Arc mainnet · Dec 5, 2026' })
  s.add(b2, s.cue(3, .1))
  const whale = whaleSVG(200)
  whale.style.top = '690px'; whale.style.left = '0px'
  const TW = s.word(4, 'big', -.3)
  s.add(whale, TW, { anim: 'fade' })
  s.add(pill(960, 860, '≈ one every 40 seconds  (60 ÷ 1.6)', 'cyan'), s.word(4, 'forty', -.3), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(1, '5,400'), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(4, 'big'), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      countUp(b1.nEl, 0, 5400, t, T1 + .3, 1.6, v => '≈ ' + Math.round(v).toLocaleString('en-US'))
      // 小币：每 1/1.5 秒发出一枚，从 1500 流到 420
      let d = ''
      for (let k = 0; k < 12; k++) {
        const x = 1500 - (((t - TF) * 1.5 + k / 12 * 12) % 12) / 12 * 1080 * 1
        if (x > 420 && x < 1500) d += `<circle cx="${x.toFixed(1)}" cy="60" r="20" fill="${C.usdc}"/><text x="${x.toFixed(1)}" y="68" text-anchor="middle" font-family="Avenir Next" font-weight="800" font-size="22" fill="#fff">$</text>`
      }
      flow.querySelector('.d').innerHTML = d
      whale.dataset.tf = ` translate(${(1500 - (t - TW) * 110).toFixed(1)}px, ${(Math.sin(t * 2) * 8).toFixed(1)}px) scaleX(-1)`
      s.update(t)
    },
  }
}
