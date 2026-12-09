// 链上透明：402 那笔 0.006 USDC 的笑话谁都看得到（脸红打码）→ 永远留在链上（装上大巴车队）→ 有人专盯大额转账 → 巨鲸
import { h, Scene, place, svgLayer, prog, easeInOut, lerp } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, busSVG, whaleSVG } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('whales', root)
  const O2 = s.cue(2, -.3)
  const rc = card(900, 440, 520, 330, [h('div', { style: { padding: '28px 40px' } },
    h('div.lab', {}, 'RECEIPT · PUBLIC'),
    h('div', { style: { font: 'italic 700 92px/1.1 var(--num)', color: C.usdc, marginTop: '8px' } }, '0.006 USDC'),
    h('div.big', { style: { fontSize: '44px', color: '#1d1a26' } }, 'for 1 joke 😅'),
    h('div', { style: { font: '600 24px Menlo, monospace', color: '#6b6577', marginTop: '14px' } }, 'FROM 0x4020…0402'))], { tab: C.pink })
  const T0 = s.cue(0, .2), T1 = s.word(1, 'chain', -.3)
  s.add(rc, T0, { out: O2, anim: 'pop' })
  // 402 脸红：屏幕上打一层马赛克
  const mosaic = h('div', { style: { position: 'absolute', left: '1678px', top: '770px', width: '104px', height: '58px', display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', borderRadius: '6px', overflow: 'hidden', zIndex: 5 } },
    ...Array.from({ length: 18 }, (_, k) => h('div', { style: { background: ['#ff8fb1', '#ffb3c9', '#ff6f9c', '#ffc7d6'][(k * 5) % 4] } })))
  s.add(mosaic, s.cue(0, .5), { out: s.cue(1, .9), anim: 'pop' })
  s.add(pill(1660, 640, 'blushing', 'ghost'), s.cue(0, .7), { out: s.cue(1, .9), anim: 'pop' })
  // 车队：一串黄色大巴（区块），收据装上其中一辆
  const buses = [0, 1, 2, 3, 4].map(k => { const b = busSVG(220, ''); b.style.left = (300 + k * 250) + 'px'; b.style.top = '700px'; return b })
  buses.forEach((b, k) => s.add(b, T1 + k * .08, { out: O2, anim: 'up' }))
  s.add(pill(960, 640, 'on-chain · for good', '', [ic('loop', 30, '#fff', 2.4)]), s.word(1, 'good', -.2), { out: O2, anim: 'pop' })

  // 海面 + 巨鲸
  const T2 = s.cue(2, -.1), T3 = s.word(3, 'huge', -.3)
  const sea = svgLayer(1920, 1080, `<rect x="0" y="620" width="1920" height="460" fill="#16234a" opacity=".85"/><g class="wv"></g>`)
  s.add(sea, T2, { anim: 'fade' })
  s.add(pill(960, 300, 'people watch the big transfers', 'dark', [ic('eye', 30, C.cyan, 2.4)]), s.word(2, 'watch', -.2), { anim: 'pop' })
  const whale = whaleSVG(380)
  whale.style.left = '770px'; whale.style.top = '470px'
  s.add(whale, T3, { anim: 'fade' })
  s.add(pill(1300, 470, '≥ 100,000 USDC', 'cyan'), s.word(3, 'amounts', -.1), { anim: 'pop' })
  s.add(place(h('div.chalk', { style: { fontSize: '72px', color: C.usdc } }, 'whale'), 600, 470), s.word(3, 'nicknamed', -.1), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'confused', shake: true })
  B.key(T2, 1730, 930, { mood: 'idle' })
  B.key(s.word(3, 'whales'), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      // 收据缩小、落进第 4 辆大巴
      const k = easeInOut(prog(t, s.word(1, 'stays', -.2), 1.1))
      rc.dataset.tf = ` translate(${lerp(0, 160, k).toFixed(1)}px, ${lerp(0, 300, k).toFixed(1)}px) scale(${lerp(1, .28, k).toFixed(3)})`
      buses.forEach((b, i) => { b.dataset.tf = ` translateX(${(-prog(t, s.cue(1, 1.6), 3) * 120).toFixed(1)}px) translateY(${(-Math.abs(Math.sin(t * 8 + i)) * 3).toFixed(1)}px)` })
      let wv = ''
      for (let r = 0; r < 4; r++) {
        let d = `M0 ${660 + r * 90}`
        for (let x = 0; x <= 1920; x += 40) d += ` L${x} ${(660 + r * 90 + Math.sin(x / 90 + t * (1.4 + r * .3)) * 10).toFixed(1)}`
        wv += `<path d="${d}" stroke="#3ad6ff" stroke-width="3" fill="none" opacity="${(.5 - r * .1).toFixed(2)}"/>`
      }
      sea.querySelector('.wv').innerHTML = wv
      const rise = easeInOut(prog(t, T3, 1.2))
      whale.dataset.tf = ` translateY(${(lerp(160, 0, rise) + Math.sin(t * 1.8) * 8).toFixed(1)}px)`
      s.update(t)
    },
  }
}
