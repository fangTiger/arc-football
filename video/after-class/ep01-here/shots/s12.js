// 镜号 12 回忆：泛黄的候诊室。叫号屏一闪，200 蹦蹦跳跳进门；404 的椅子是空的；402 一直坐着，
// 墙上日历从 1997 哗哗翻到 2025，身上结满蜘蛛网。橙叔画外：“就它，坐了 28 年冷板凳。”
import { pose, prog, bump, easeIn, h, L, frag } from '../../src/core.js'
import { prop, P } from './kit.js'

export function build(S) {
  S.add(P.bg('flash'))
  const bench = prop(S, h('div', { style: { width: '1300px', height: '26px', background: '#7a5a36', borderRadius: '10px', boxShadow: '0 30px 0 -10px #5a4020' } }), 2)
  const doorEl = prop(S, h('div', { style: { width: '220px', height: '420px', background: '#5a4020', borderRadius: '14px 14px 0 0', border: '10px solid #3f2c14' } }), 1)
  const screen = prop(S, h('div', { style: { width: '380px', height: '130px', background: '#2a2016', borderRadius: '16px', color: '#ffcf6b', font: '900 84px/130px var(--num)', textAlign: 'center' } }, '—'), 3)
  const g200 = prop(S, P.numGuy('200', L('好嘞', 'OK!'), '#3ccf6e'), 5)
  const empty = prop(S, h('div', { style: { textAlign: 'center' } }, h('div', { style: { width: '190px', height: '190px', border: '8px dashed #7a5a36', borderRadius: '46px' } }), h('div.ng-l', {}, L('404 找不着', '404 Not Found'))), 5)
  const g402 = prop(S, P.numGuy('402', L('先给钱（暂时用不上）', 'Pay First (not used yet)'), '#8a8f9e'), 5)
  const cal = prop(S, P.calendar(), 4)
  const webs = [prop(S, P.web(170), 7), prop(S, P.web(130), 7), prop(S, P.web(110), 7)]
  const dust = prop(S, frag('<div style="font-size:60px">💤</div>'), 8)
  const calY = cal.querySelector('.cal-y')
  return lt => {
    pose(doorEl, { x: 190, y: 880, o: 1 }, 'bc')
    pose(bench, { x: 1060, y: 860, o: 1 }, 'c')
    pose(screen, { x: 960, y: 170, o: 1 }, 'c')
    // 叫号：0.6 叫 200，1.5 叫 404，之后一直没有叫 402
    screen.textContent = lt < .6 ? '—' : lt < 1.5 ? '200' : lt < 2.6 ? '404' : '…'
    screen.style.color = (lt > .6 && lt < .9) || (lt > 1.5 && lt < 1.8) ? '#fff' : '#ffcf6b'
    // 200 蹦蹦跳跳进门
    const go = prog(lt, .75, 1.1)
    pose(g200, { x: 600 - go * 420, y: 740 - Math.abs(Math.sin(go * Math.PI * 3)) * 90, r: -8 * go, o: 1 - prog(lt, 1.75, .2) }, 'c')
    // 404 的空椅子：叫到它时晃一下
    pose(empty, { x: 1020, y: 740, r: Math.sin(Math.max(0, lt - 1.5) * 20) * 4 * (1 - prog(lt, 1.5, .8)), o: 1 }, 'c')
    // 402 一直坐着；日历越翻越快
    const k = easeIn(prog(lt, 2.6, 4.6))
    const year = Math.min(2025, Math.floor(1997 + k * 28))
    calY.textContent = year
    pose(cal, { x: 1640, y: 240, r: Math.sin(lt * 30) * 2 * (k > 0 && k < 1 ? 1 : 0), o: 1 }, 'c')
    pose(g402, { x: 1420, y: 740, sy: 1 - k * .06, o: 1 }, 'c')
    const wk = prog(lt, 3.2, 3.5)
    ;[[1340, 640, 0], [1510, 660, 90], [1430, 790, 200]].forEach(([x, y, r], i) => pose(webs[i], { x, y, r, s: wk * (1 - i * .1), o: wk }, 'c'))
    pose(dust, { x: 1560, y: 600 - bump(lt % 1.2, .2, 1) * 20, o: prog(lt, 4, .5) }, 'c')
  }
}
