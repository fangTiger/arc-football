# -*- coding: utf-8 -*-
"""把试音结果拼成一个可点听的网页片段（音频转 mp3 后内嵌），供作者在浏览器里挑选每个角色的音色。

用法：python3 video/after-class/tools/audition_page.py <输出 html 路径>
"""
import base64
import json
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
AUD = os.path.join(ROOT, 'assets/audition')
REF = os.path.join(ROOT, 'assets/voice-src/aishell3/ref')

ROLES = [
    ('bot402', '小 402 · AI 跑腿机器人', '只会喊“到！”，已做升调和一点电子颗粒感'),
    ('vendo', '贩卖机 · 死脑筋售货机', '要平、要像办事窗口，最后那声“……到？”是全片最大笑点'),
    ('uncleb', '橙叔 · 比特币大爷', '爱吹牛的老大爷'),
    ('zap', '闪电 · 快递小哥', '急性子，一句“叮！盖章，算数！”'),
    ('moonie', '窜天猴 · 网红小火箭', '尖细亢奋，已做升调'),
]
INFO = {  # AISHELL-3 说话人信息：年龄段与性别
    'SSB0393': '14 岁以下 · 女', 'SSB0043': '14–25 岁 · 女', 'SSB0623': '14–25 岁 · 男',
    'SSB0407': '26–40 岁 · 男', 'SSB0261': '26–40 岁 · 男', 'SSB0354': '41 岁以上 · 女',
    'SSB0434': '41 岁以上 · 男', 'SSB0710': '26–40 岁 · 男',
    'SSB0394': '14–25 岁 · 男', 'SSB0316': '14–25 岁 · 男', 'SSB0544': '14–25 岁 · 男',
    'SSB0018': '14–25 岁 · 女', 'SSB0193': '14–25 岁 · 女',
}


def mp3_b64(path):
    """转成 64k mp3 并编码成 data URI，网页不依赖本地文件路径"""
    data = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-b:a', '64k', '-f', 'mp3', '-'])
    return 'data:audio/mpeg;base64,' + base64.b64encode(data).decode()


def btn(src, label):
    return (f'<button onclick="event.stopPropagation();var a=this.nextElementSibling;a.currentTime=0;a.play()" '
            f'style="margin:3px 4px 3px 0;padding:5px 10px;border-radius:8px;border:1px solid #ccc;background:#fff;cursor:pointer;font-size:13px">▶ {label}</button>'
            f'<audio src="{src}" preload="none"></audio>')


def main():
    man = json.load(open(os.path.join(AUD, 'manifest.json'), encoding='utf-8'))
    html = ['<h2>角色试音：每个角色挑一个声音</h2>',
            '<p class="subtitle">声音样本来自公开授权的普通话语音数据集 AISHELL-3（Apache-2.0），用你本机的复刻模型说第 1 集的真实台词。'
            '每个角色点选一个最合适的（可以不选，说“都不行”也行）。“原声样本”是复刻用的那段原始录音。</p>']
    for role, title, note in ROLES:
        items = [m for m in man if m['role'] == role]
        spks = list(dict.fromkeys(m['spk'] for m in items))
        if not spks:
            continue
        html.append(f'<h3 style="margin-top:28px">{title}</h3><p style="color:#777;margin:0 0 8px">{note}</p><div class="options">')
        for k, spk in enumerate(spks, 1):
            body = [f'<div style="color:#888;font-size:12px;margin-bottom:4px">候选 {k} · {INFO.get(spk, "")} · 样本 {spk}</div>']
            body.append(btn(mp3_b64(os.path.join(REF, spk + '.wav')), '原声样本'))
            for lang, tag in (('zh', '中'), ('en', '英')):
                row = [btn(mp3_b64(os.path.join(AUD, m['file'])), f'{tag}：{m["text"]}')
                       for m in items if m['spk'] == spk and m['lang'] == lang]
                body.append('<div>' + ''.join(row) + '</div>')
            html.append(f'<div class="option" data-choice="{role}:{spk}" onclick="toggleSelect(this)">'
                        f'<div class="letter">{k}</div><div class="content">{"".join(body)}</div></div>')
        html.append('</div>')
    open(sys.argv[1], 'w', encoding='utf-8').write('\n'.join(html))
    print('写出', sys.argv[1])


if __name__ == '__main__':
    main()
