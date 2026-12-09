// 本集共用图形：小楼（门面 + 门牌地址 + 屋内房间）、房产证
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
/** 小楼：返回元素，.rooms 为屋内房间层（可换色代表逻辑），.plate 为门牌 */
export function building(w = 320, addr = '0xA1…') {
  const el = h('div', { style: { position: 'relative', width: w + 'px', height: w * 1.05 + 'px' } })
  const roof = h('div', { style: { position: 'absolute', left: '-4%', top: 0, width: '108%', height: '22%', background: C.pink, clipPath: 'polygon(50% 0,100% 100%,0 100%)' } })
  const body = h('div', { style: { position: 'absolute', left: 0, top: '22%', width: '100%', height: '78%', background: '#2a3266', border: '5px solid #6f7aa8', boxSizing: 'border-box', borderRadius: '6px' } })
  const rooms = h('div', { style: { position: 'absolute', left: '10%', top: '30%', width: '80%', height: '36%', display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '8px' } },
    ...Array.from({ length: 6 }, () => h('div', { style: { borderRadius: '6px', background: C.yellow, opacity: .85 } })))
  const door = h('div', { style: { position: 'absolute', left: '36%', bottom: 0, width: '28%', height: '28%', background: '#1d1a26', borderRadius: '30px 30px 0 0', border: '4px solid #c99a12', boxSizing: 'border-box' } })
  const plate = h('div', { style: { position: 'absolute', left: '50%', bottom: '30%', transform: 'translateX(-50%)', padding: '4px 12px', borderRadius: '6px', background: '#fff6c9', font: `700 ${Math.round(w * .07)}px Menlo, monospace`, color: '#2b2340', whiteSpace: 'nowrap' } }, addr)
  el.append(roof, body, rooms, door, plate)
  el.rooms = rooms; el.plate = plate
  return el
}
export function deed(w = 240, who = 'OWNER') {
  return h('div', { style: { width: w + 'px', padding: '18px', background: '#fbfaf6', borderRadius: '8px', border: '4px double #c99a12', boxShadow: '0 10px 22px rgba(0,0,0,.35)', boxSizing: 'border-box', textAlign: 'center' } },
    h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26' } }, 'DEED'),
    h('div', { style: { font: '600 20px Menlo, monospace', color: '#6b6577', marginTop: '6px' } }, 'upgrade rights'),
    h('div', { style: { marginTop: '10px', padding: '4px 10px', borderRadius: '6px', background: C.cyan, display: 'inline-block', font: 'italic 700 22px var(--num)', color: '#0f2b2a' } }, who))
}
