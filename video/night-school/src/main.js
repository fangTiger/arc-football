// 入口：?ep=集目录 加载时间轴 → 构建场景与角色 → 暴露 window.seek(t) 供逐帧渲染；?t=秒 可直接预览某一时刻
import { setTimeline, TL } from './core.js'
import { Teacher, Bot } from './cast.js'

const q = new URLSearchParams(location.search)
const EP = q.get('ep') || 'ep01-arc-basics'

async function boot() {
  const tl = await (await fetch(`out/${EP}/timeline.json`)).json()
  setTimeline(tl)
  document.getElementById('lesson-k').textContent = tl.label || ''
  const layer = document.getElementById('cast-layer')
  const cast = { U: new Teacher(layer, 230), B: new Bot(layer, 180) }
  const host = document.getElementById('scenes')
  const scenes = []
  for (const sc of tl.scenes) {
    let mod
    try { mod = await import(`../${EP}/scenes/${sc.id}.js`) } catch (e) { console.warn('场景缺失', sc.id, e.message); continue }
    const root = document.createElement('div')
    root.className = 'scene'; root.dataset.id = sc.id
    host.append(root)
    scenes.push(mod.build(root, cast))
  }
  const sub = document.getElementById('sub')
  // 作者署名：沿画面底边从右向左缓慢滚动，循环不停，颜色很淡（作者要求不要太起眼）
  const author = document.getElementById('author')
  const aw = author.offsetWidth + 160
  const media = [...document.querySelectorAll('video')]
  window.seek = async (t) => {
    for (const s of scenes) s.update(t)
    cast.U.update(t); cast.B.update(t)
    author.style.transform = `translateX(${(1920 - (t * 48) % (1920 + aw)).toFixed(1)}px)`
    const cur = TL.subs.find(s => !s.bot && t >= s.start && t < s.end + .1)
    sub.textContent = cur ? cur.text : ''
    // 视频素材按全局时间定位（data-at 全局开始秒，data-from 素材内偏移）
    const waits = []
    for (const v of media) {
      if (v.dataset.at == null || !(v.duration > 0) || v.closest('.scene').style.display === 'none') continue
      const want = Math.max(0, Math.min(v.duration - .05, (t - +v.dataset.at) + (+v.dataset.from || 0)))
      if (Math.abs(v.currentTime - want) > 1 / 240) waits.push(new Promise(r => { v.addEventListener('seeked', r, { once: true }); v.currentTime = want }))
    }
    await Promise.all(waits)
    await document.fonts.ready
  }
  await Promise.all([...document.images].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r })))
  await Promise.all(media.map(v => v.readyState >= 2 ? 0 : new Promise(r => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', r, { once: true }); v.load() })))
  window.DURATION = TL.duration
  await window.seek(q.get('t') ? +q.get('t') : 0)
  window.READY = true
}
boot()
