"""第 1 集分镜草图拼页：把角色 SVG、分镜工具和分镜数据拼成一个独立 HTML

用法：python3 docs/plans/assets/after-class/storyboard/build.py <输出 html 路径>
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../../..'))
PARTS = [
    'docs/plans/assets/arc-night-school/chars.js',      # 主角 U 老师、小 402
    'docs/plans/assets/after-class/cast.js',            # 六个配角
    'docs/plans/assets/after-class/storyboard/storyboard-lib.js',
    'docs/plans/assets/after-class/storyboard/storyboard-ep01.js',
]
js = ''.join(open(os.path.join(ROOT, p), encoding='utf-8').read() + '\n' for p in PARTS)
html = '''<!DOCTYPE html><html><head><meta charset="utf-8"><title>第 1 集《到！》分镜草图</title></head>
<body style="margin:0;background:#ecebe6;font-family:PingFang SC,sans-serif">
<div id="wrap" style="width:1320px;margin:0 auto;padding:24px 10px 60px">
<h1 style="margin:0 0 4px;font-size:28px">下课以后 · 第 1 集《到！》分镜草图</h1>
<p style="margin:0 0 6px;color:#555">按第四稿画的连环画，共 25 格，全片约 2 分 09 秒。</p>
<p style="margin:0 0 20px;color:#888;font-size:13px">道具暂用 emoji 代替，动作和镜头运动以文字为准。每格下方：灰字画面、黑字中文台词、蓝字英文台词、粉字音效。</p>
<div id="g" class="sb-grid"></div></div>
<script>''' + js + '''
document.head.insertAdjacentHTML('beforeend', SB_CSS)
document.getElementById('g').innerHTML = P.join('')
function fit() { document.getElementById('wrap').style.zoom = Math.min(1, (innerWidth - 10) / 1340) }
fit(); addEventListener('resize', fit)
</script></body></html>'''
open(sys.argv[1], 'w', encoding='utf-8').write(html)
