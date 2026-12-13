// 入口：?ep=集目录&lang=zh|en → 读时间轴 → 构建镜头（或一镜到底的 stage）→ window.seek(t) 供逐帧渲染；?t=秒 可直接预览某一时刻
import { setTimeline, TL, Q, LANG, Shot } from './core.js'

const EP = Q.get('ep') || 'ep01-here'

async function boot() {
  setTimeline(await (await fetch(`out/${EP}/${LANG}/timeline.json`)).json())
  const host = document.getElementById('shots')
  const shots = []
  if (TL.stage) {   // 一镜到底：一个根节点、一个 update，段落（b1、b2…）只提供台词时间
    const root = document.createElement('div'); root.className = 'shot'; host.append(root)
    const beats = Object.fromEntries(TL.shots.map(sc => [sc.id, new Shot(sc.id, root)]))
    const mod = await import(`../${EP}/${TL.stage}`)
    const update = mod.build(root, beats)
    shots.push({ S: { t0: 0, t1: Infinity }, root, update: (lt, t) => update(t) })
  } else for (const sc of TL.shots) {
    const root = document.createElement('div'); root.className = 'shot'; root.dataset.id = sc.id; root.style.display = 'none'
    host.append(root)
    let mod
    try { mod = await import(`../${EP}/shots/${sc.id}.js`) } catch (e) { console.warn('镜头缺失', sc.id, e.message); continue }
    const S = new Shot(sc.id, root)
    shots.push({ S, root, update: mod.build(S) })
  }
  const sub = document.getElementById('sub'); sub.className = LANG
  if (Q.get('nosub')) sub.style.display = 'none'   // 放映厅版：不烧字幕
  const span = document.createElement('span'); sub.append(span)
  window.seek = async (t) => {
    for (const { S, root, update } of shots) {
      const vis = t >= S.t0 && t < S.t1
      root.style.display = vis ? 'block' : 'none'
      if (vis) update(t - S.t0, t)
    }
    const cur = TL.subs.find(s => !s.bubble && t >= s.start && t < s.end + .15)
    span.textContent = cur ? cur.text : ''
    sub.style.visibility = cur ? 'visible' : 'hidden'
    await document.fonts.ready
  }
  if (Q.get('cover')) {   // 封面：叠加系列名和集名
    const c = document.createElement('div'); c.id = 'cover'
    c.innerHTML = `<div class="cv-k">${LANG === 'en' ? 'AFTER CLASS · EP. 1' : '下课以后 · 第 1 集'}</div><div class="cv-t">${LANG === 'en' ? '"Here!"' : '《到！》'}</div><div class="cv-b">${LANG === 'en' ? '…Here?' : '……到？'}</div>`
    document.getElementById('stage').append(c); document.getElementById('stage').classList.add('cover'); sub.style.display = 'none'
  }
  window.DURATION = TL.duration
  await Promise.all([...document.images].map(img => img.decode().catch(() => {})))   // 背景图等解码完再开始截帧
  await window.seek(Q.get('t') ? +Q.get('t') : 0)
  window.READY = true
}
boot()
