// 画面风格（默认 look=2）：AI 远景图 + 视差 + 接触阴影 + 角色轮廓光 + 暗角；?look=1 回到旧版平面背景
// 远景图由 RunningHub 上的 Qwen-Image（Apache-2.0）生成，放在 assets/bg/<场所>-far.jpg（不进仓库，备份在 R2）
import { Q, h, frag, pose, clamp } from './core.js'

export const LOOK2 = (Q.get('look') || '2') === '2'

// 每个场所远景图的竖直位置：让图里的地平线落在角色脚下附近（图宽 2304、高 1285，比画面大一圈留给视差）
const FAR = { launch: { top: -60 }, alley: { top: -150 }, keys: { top: -170 }, clock: { top: -60 } }
const PARALLAX = .3, ZOOM = .35

/** 在 root 里搭好远景层和暗角；返回 ground（登记站在地上的角色）、camera（每帧跟镜头）、update（每帧画阴影） */
export function setupLook(root, world, ui, kind) {
  const actors = []
  if (!LOOK2) return { ground() {}, camera() {}, update() {} }
  root.classList.add('look2')
  const far = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '50% 50%' } },
    h('img', { src: `assets/bg/${kind}-far.jpg`, style: { position: 'absolute', left: '-192px', top: (FAR[kind]?.top ?? -110) + 'px', width: '2304px', height: '1285px', filter: 'blur(1.4px) brightness(.8) saturate(.9)' } }))
  root.prepend(far)
  const vig = h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(ellipse 75% 70% at 50% 45%, transparent 60%, rgba(5,3,15,.55) 100%)' } })
  vig.classList.add('p'); vig.style.zIndex = 18; ui.append(vig)
  return {
    /** 登记一个站在地上的角色：ground 为地面高度，w 为阴影相对宽度 */
    ground(actor, ground, w = 1) {
      const sh = frag(`<svg width="260" height="60" viewBox="-130 -30 260 60"><defs><filter id="sh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter></defs><ellipse rx="100" ry="14" fill="#05030c" opacity=".55" filter="url(#sh)"/></svg>`)
      sh.classList.add('p'); sh.style.zIndex = Math.max(0, (+actor.el.style.zIndex || 1) - 1)
      world.append(sh); actors.push({ actor, ground, w: w * actor.size / 240, sh })
    },
    camera(cx, cy, s, quake = 0) {
      far.style.transform = `translate(${(-(cx - 960) * PARALLAX + quake * PARALLAX).toFixed(2)}px,${(-(cy - 540) * PARALLAX).toFixed(2)}px) scale(${(1 + (s - 1) * ZOOM).toFixed(4)})`
    },
    /** 每帧在所有角色更新之后调用：阴影跟着脚，离地越高越小越淡 */
    update() {
      for (const { actor, ground, w, sh } of actors) {
        const p = actor.last
        if (!p) continue
        const lift = Math.max(0, ground - p.y), vis = actor.el.style.visibility === 'hidden' ? 0 : (+actor.el.style.opacity || 0)
        pose(sh, { x: p.x, y: ground + 4, s: w * (1 - clamp(lift / 400) * .6), o: vis * (1 - clamp(lift / 500) * .7) }, 'c')
      }
    },
  }
}
