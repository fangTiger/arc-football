// 读快递单（上）：寄件/收件 = 地址（无名字但全公开）→ 运单号 = 交易哈希（唯一、可查）→ 班次 = 区块（黄色大巴）
import { h, Scene, prog, easeInOut, lerp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, busSVG } from '../../src/ui.js'
import { labelCard } from './label-card.js'

export function build(root, { U, B }) {
  const s = new Scene('label', root)
  sectionTitle(s, 'Read the label', s.start + .2)
  const L = labelCard(890, 520)
  s.add(L.el, s.cue(0, -.1), { anim: 'pop' })
  const R = L.rows
  // 邮费、内容栏留到下一场景再讲，这里先空着
  R.fee.style.visibility = 'hidden'; R.contents.style.visibility = 'hidden'
  s.fx(R.from, s.word(1, 'sent', -.2), { anim: 'left' })
  s.fx(R.to, s.word(1, 'gets', -.2), { anim: 'left' })
  s.fx(L.tag('from', 'address'), s.word(1, 'addresses', -.2), { anim: 'pop' })
  s.fx(L.tag('to', 'address'), s.word(1, 'addresses', -.1), { anim: 'pop' })
  s.fx(R.hash, s.word(3, 'hash', -.25), { anim: 'left' })
  s.fx(L.tag('hash', 'tracking number'), s.word(3, 'tracking', -.15), { anim: 'pop' })
  s.add(pill(960, 868, 'block explorer  ·  0x8f3a…e91c', 'dark', [ic('search', 30, C.cyan, 2.6)]), s.word(4, 'Paste', -.2), { out: s.cue(5, -.2), anim: 'pop' })
  s.fx(R.block, s.word(5, 'block', -.2), { anim: 'left' })
  s.fx(L.tag('block', 'which bus · when'), s.word(5, 'when', -.2), { anim: 'pop' })
  const TN = s.word(2, 'name', -.2)
  const note = pill(1600, 360, 'no name · but all public', 'ghost', [ic('eye', 28, '#4a4558', 2.4)])
  s.add(note, TN, { out: s.cue(3, -.2), anim: 'pop' })
  s.add(pill(1630, 300, 'unique', 'cyan', [ic('check', 28, '#0f2b2a', 3)]), s.word(4, 'unique', -.2), { out: s.cue(5, -.2), anim: 'pop' })

  // 黄色大巴：从右边开进来停在标题右侧，402 认出来后再开走
  const bus = busSVG(230, '#35,492,531')
  bus.style.left = '0px'; bus.style.top = '96px'
  const TB = s.word(5, 'bus', -.6), TL = s.cueEnd(6, -.2)
  s.add(bus, TB, { anim: 'fade' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(4, 'unique'), 1730, 930, { mood: 'idle', hop: true })
  B.key(s.cue(6, -.1), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      const x = t < TL ? lerp(1960, 1080, easeInOut(prog(t, TB, 1.3))) : lerp(1080, -300, easeInOut(prog(t, TL, 1.6)))
      const bob = Math.abs(Math.sin(t * 9)) * 3
      bus.dataset.tf = ` translate(${x.toFixed(1)}px, ${(-bob).toFixed(1)}px)`
      s.update(t)
    },
  }
}
