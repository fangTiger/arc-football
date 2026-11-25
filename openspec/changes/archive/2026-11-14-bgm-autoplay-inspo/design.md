# 设计

- 音乐调度仍用 lookahead（每 50ms 调度未来 250ms），一步 = 八分音符 = 60/132/2 秒，128 步一循环（约 29 秒）。B 段主旋律用两层锯齿波（原音 + 低八度）提高厚度；"嘿！"用 "eh" 元音共振峰（620/1850Hz）并在 0.2 秒内下滑音高。
- 默认开声：偏好为开时，页面加载即 `new AudioContext()` + `resume()`；用 `onstatechange` 监听，一旦进入 running 就走正常开声流程。浏览器拦截时上下文停在 suspended，`#soundHint` 显示，首次 pointerdown/keydown（捕获阶段）调用 `enable(true)`。
- 合作说明是固定字典文本 + 固定官方链接，不是外部数据；手机端为节省空间只放在帮助面板里。
