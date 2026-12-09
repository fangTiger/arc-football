// 由 <EP>/script.json 生成口播稿文档 docs/video/<EP>-script.md（给作者和评审看；script.json 是唯一来源）
// 句子编号：U 老师旁白 U1、U2……；小 402 气泡 402-A、402-B……
import fs from 'node:fs'
const ROOT = new URL('..', import.meta.url).pathname
const EP = process.env.EP || process.argv[2]
const d = JSON.parse(fs.readFileSync(`${ROOT}${EP}/script.json`, 'utf8'))
const words = d.scenes.flatMap(s => s.lines).filter(l => !l.bot).reduce((n, l) => n + (l.say || l.text).split(/\s+/).length, 0)
let u = 0, b = 0
const out = []
out.push(`# 第 ${d.lesson} 集 · ${d.title} · 口播稿与字幕稿（${d.version || '第 1 版'}）`, '')
out.push(`> 依据：\`docs/plans/2026-12-09-arc-explainer-videos-design.md\` §4 第 ${d.lesson} 集。本文件由 \`video/night-school/${EP}/script.json\` 生成，改稿请改 script.json。`)
out.push('> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。')
out.push(`> 篇幅：旁白约 ${words} 词。`, '')
if (d.notes?.length) { out.push('## 说明', ''); for (const n of d.notes) out.push(`- ${n}`); out.push('') }
if (d.must?.length) { out.push('## 必讲要点对照', '', '| 要点 | 出现在 |', '|---|---|'); for (const [p, w] of d.must) out.push(`| ${p} | ${w} |`); out.push('') }
const zhCell = z => z.split('|').map(x => x.trim()).join('<br>')
for (const s of d.scenes) {
  out.push(`## ${s.name || s.id}`, '')
  if (s.visual) out.push(`画面：${s.visual}`, '')
  out.push('| # | 英文（画面字幕） | 中文字幕 |', '|---|---|---|')
  for (const l of s.lines) {
    const id = l.bot ? `402-${'ABCDEFGHIJ'[b++]}` : `U${++u}`
    out.push(`| ${id} | ${l.bot ? '[402] ' : ''}${l.text} | ${l.bot ? '[402] ' : ''}${zhCell(l.zh)} |`)
  }
  if (s.boxes) { out.push('', '数据框：', ''); s.boxes.forEach((x, i) => out.push(`${i + 1}. ${x}`)) }
  out.push('')
}
if (d.quiz) out.push('## 小测验', '', `${d.quiz.q}：${d.quiz.options.map((o, i) => 'ABC'[i] + '. ' + o).join(' / ')}。答案 ${d.quiz.answer}，放进下一集开头 3 秒。`, '')
const says = d.scenes.flatMap(s => s.lines).filter(l => l.say && !l.bot)
if (says.length) { out.push('## 配音读法（say 与字幕不同的句子）', '', '| 字幕 | 读法 |', '|---|---|'); for (const l of says) out.push(`| ${l.text} | ${l.say} |`); out.push('') }
if (d.sources?.length) { out.push('## 出处与日期', '', '| 数字 / 说法 | 出处 | 日期 |', '|---|---|---|'); for (const [a, s, t] of d.sources) out.push(`| ${a} | ${s} | ${t} |`); out.push('') }
if (d.changes?.length) { out.push('## 修改记录', '', '| 来源 | 改动 |', '|---|---|'); for (const [a, c] of d.changes) out.push(`| ${a} | ${c} |`); out.push('') }
fs.writeFileSync(`${ROOT}../../docs/video/${EP}-script.md`, out.join('\n'))
console.log('口播稿已生成', `docs/video/${EP}-script.md`, '约', words, '词')
