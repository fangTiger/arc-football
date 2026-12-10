// 分镜草图工具：在定稿角色 SVG 上叠加屏幕字、确认章、冒烟等效果，并拼成 16:9 分镜格
// 依赖 chars.js（coinSVG、botSVG）与 proto-cast.js（euroSVG、btcSVG、vendSVG、phishSVG、zapSVG、memeSVG）

/** 角色外包一层相对定位容器，overlays 里的元素按百分比定位到角色身上 */
function charBox(svg, { x = 50, y = 92, rot = 0, flip = false, overlays = '', z = 2 } = {}) {
  const tf = `translate(-50%,-100%)${rot ? ` rotate(${rot}deg)` : ''}${flip ? ' scaleX(-1)' : ''}`
  return `<div style="position:absolute;left:${x}%;top:${y}%;transform:${tf};transform-origin:50% 100%;z-index:${z}"><div style="position:relative;line-height:0">${svg}${overlays}</div></div>`
}
const ov = (l, t, w, h, inner, extra = '') => `<div style="position:absolute;left:${l}%;top:${t}%;width:${w}%;height:${h}%;display:flex;align-items:center;justify-content:center;${extra}">${inner}</div>`

// 小 402 屏幕脸区域（botSVG：viewBox 0 -20 260 340，屏幕 x62 y104 w136 h104）
const BOT_FACE = [23.8, 36.5, 52.3, 30.6]
// 贩卖机屏幕脸区域（vendSVG：viewBox 0 -20 300 340，屏幕 x78 y38 w144 h70）
const VEND_FACE = [26, 17.1, 48, 20.6]

/** 在屏幕脸上盖一层内容（如红色 402） */
function screen(area, inner, bg = '#10152e') {
  const [l, t, w, h] = area
  return ov(l, t, w, h, inner, `background:${bg};border-radius:14%;font-family:Avenir Next,sans-serif;font-weight:800`)
}
const red402 = (area, fs) => screen(area, `<span style="color:#ff3b4f;font-size:${fs}px;text-shadow:0 0 10px #ff3b4f">402</span>`)

/** 绿色确认章 */
const stamp = (l, t, s = 26, r = -12) => `<div style="position:absolute;left:${l}%;top:${t}%;width:${s}px;height:${s}px;border-radius:50%;background:#3ccf6e;transform:rotate(${r}deg);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:${s * .62}px;box-shadow:0 0 0 2px #fff6">✓</div>`
/** 冒烟 */
const smoke = (l, t, s = 1) => `<div style="position:absolute;left:${l}%;top:${t}%;transform:scale(${s})"><svg width="70" height="60" viewBox="0 0 70 60"><g fill="#aab1bf"><circle cx="18" cy="44" r="10" opacity=".75"/><circle cx="32" cy="28" r="13" opacity=".6"/><circle cx="52" cy="14" r="14" opacity=".45"/></g></svg></div>`

/** 对白气泡 */
function bubble(x, y, text, { w = 'auto', tail = 'left', color = '#fff', ink = '#1d1a26', fs = 15 } = {}) {
  const t = tail === 'left' ? 'left:18px' : tail === 'right' ? 'right:18px' : 'left:50%'
  return `<div style="position:absolute;left:${x}%;top:${y}%;z-index:5;background:${color};color:${ink};font-weight:700;font-size:${fs}px;padding:7px 12px;border-radius:14px;max-width:46%;width:${w};line-height:1.3;box-shadow:0 3px 10px #0005">${text}<div style="position:absolute;bottom:-8px;${t};width:0;height:0;border:8px solid transparent;border-top-color:${color};border-bottom:0"></div></div>`
}
/** 角落小字 / 名牌 */
const tag = (x, y, html, extra = '') => `<div style="position:absolute;left:${x}%;top:${y}%;z-index:6;${extra}">${html}</div>`
function nameCard(name, line, pos = 'left:3%;bottom:6%') {
  return `<div style="position:absolute;${pos};z-index:7;background:#ffd23f;color:#2b2340;padding:6px 12px 7px;border-radius:6px;transform:rotate(-2deg);box-shadow:3px 3px 0 #2b2340"><div style="font-weight:900;font-size:15px">${name}</div><div style="font-size:12px;font-weight:600">${line}</div></div>`
}

/** 背景 */
const BG = {
  alley: `background:radial-gradient(500px 260px at 80% 0%,rgba(255,79,163,.28),transparent 60%),radial-gradient(400px 220px at 10% 10%,rgba(58,214,255,.18),transparent 60%),linear-gradient(#1b2236,#141a29 70%,#2a2f45 70.5%,#232838)`,
  flash: `background:linear-gradient(#d9c7a0,#c8b182 70%,#a88f62 70.5%,#9c8458);filter:sepia(.25)`,
  night: `background:linear-gradient(#101528,#1b2236)`,
  door: `background:linear-gradient(#20294a,#151b30 72%,#2a2f45 72.5%,#232838)`,
}

/** 一格分镜：num 镜号，bg 背景键，items 画面元素 HTML，cap 说明（画面 / 中文 / 英文 / 音效） */
function panel(num, bg, items, cap) {
  return `<div class="sb-panel"><div class="sb-frame" style="${BG[bg] || bg}">${items}<div class="sb-num">${num}</div></div>
  <div class="sb-cap"><div class="sb-act">${cap.act || ''}</div>${cap.zh ? `<div class="sb-zh">${cap.zh}</div>` : ''}${cap.en ? `<div class="sb-en">${cap.en}</div>` : ''}${cap.sfx ? `<div class="sb-sfx">♪ ${cap.sfx}</div>` : ''}</div></div>`
}

const SB_CSS = `<style>
.sb-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:22px}
.sb-panel{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 4px 18px #0002}
.sb-frame{position:relative;aspect-ratio:16/9;overflow:hidden}
.sb-num{position:absolute;left:8px;top:6px;background:#0009;color:#fff;font:700 12px/1 Avenir Next,sans-serif;padding:4px 7px;border-radius:6px;z-index:9}
.sb-cap{padding:10px 14px 12px;font-size:14px;line-height:1.5;color:#222}
.sb-act{color:#666;font-size:13px}
.sb-zh{font-weight:700;margin-top:3px}
.sb-en{color:#2a5fb8;font-style:italic}
.sb-sfx{color:#b0607a;font-size:12px;margin-top:2px}
</style>`
