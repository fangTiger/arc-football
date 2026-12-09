// 第 2 集共用：交易快递单卡片（寄件/收件、运单号、班次、邮费、内容栏），label 与 logs 两个场景共用
import { h } from '../../src/core.js'
import { card, ic, C } from '../../src/ui.js'

export const ROWS = [
  ['from', 'FROM', '0x4020…0402', 'mail', C.chalk],
  ['to', 'TO', '0xF00D…CAFE', 'mail', C.chalk],
  ['hash', 'TX HASH', '0x8f3a…e91c', 'hash', C.pink],
  ['block', 'BLOCK', '#35,492,531 · 01:12:07 UTC', 'bus', C.yellow],
  ['fee', 'FEE', 'paid in USDC', 'coin', C.usdc],
  ['contents', 'CONTENTS', 'Transfer · 0x4020…0402 → 0xF00D…CAFE · 5 USDC', 'list', C.cyan],
]

/** 生成快递单；dim 中列出的行变淡（上一场景讲过的行） */
export function labelCard(x = 890, y = 520, dim = []) {
  const rows = {}, tags = {}
  const kids = ROWS.map(([id, k, v, icon, col]) => {
    const keyCol = col === C.chalk ? '#6b6577' : col === C.yellow ? '#c99a12' : col === C.cyan ? '#14a89a' : col
    const tag = h('span', { style: { marginLeft: 'auto', padding: '6px 20px', borderRadius: '999px', background: keyCol, color: '#fff', font: 'italic 700 26px var(--num)', whiteSpace: 'nowrap', display: 'none' } })
    tags[id] = tag
    const inner = h('div', { style: { display: 'flex', alignItems: 'center', gap: '20px', width: '100%', opacity: dim.includes(id) ? .42 : 1 } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', width: '210px', font: 'italic 700 28px var(--num)', color: keyCol, letterSpacing: '2px' } }, ic(icon, 30, keyCol, 2.4), k),
      h('div', { style: { font: `600 ${id === 'contents' ? 25 : 31}px Menlo, monospace`, color: '#1d1a26', whiteSpace: 'nowrap' } }, v), tag)
    const row = h('div', { style: { display: 'flex', alignItems: 'center', height: '74px', borderBottom: '2px dashed #e3dfd5' } }, inner)
    rows[id] = row
    return row
  })
  const head = h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '18px', marginBottom: '8px' } },
    h('div.lab', {}, 'TRANSACTION'), h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26' } }, 'the shipping label on the back'))
  const el = card(x, y, 1040, 600, [h('div', { style: { padding: '30px 44px' } }, head, ...kids)], { tab: C.yellow })
  /** 给某行加右侧小标签 */
  const tag = (id, text) => { tags[id].textContent = text; tags[id].style.display = 'inline-block'; return tags[id] }
  return { el, rows, tags, tag }
}
