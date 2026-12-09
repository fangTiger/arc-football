# -*- coding: utf-8 -*-
"""公共路径：EP 环境变量选择集数（默认第 1 集），输出放在 out/<EP>/"""
import os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EP = os.environ.get('EP', 'ep01-arc-basics')
EP_DIR = os.path.join(HERE, EP)
OUT = os.path.join(HERE, 'out', EP)
ASSETS = os.path.join(HERE, 'assets')


def first_existing(env, *paths):
    """按顺序取第一个存在的路径：环境变量 → 默认路径"""
    for p in [os.environ.get(env), *paths]:
        if p and os.path.exists(os.path.expanduser(p)):
            return os.path.expanduser(p)
    raise SystemExit(f'找不到 {env}：请设置环境变量 {env}')


def load_lines():
    """读取本集 script.json，返回 [(场景 id, 行)]"""
    import json
    script = json.load(open(os.path.join(EP_DIR, 'script.json'), encoding='utf-8'))
    return script, [(s['id'], l) for s in script['scenes'] for l in s['lines']]
