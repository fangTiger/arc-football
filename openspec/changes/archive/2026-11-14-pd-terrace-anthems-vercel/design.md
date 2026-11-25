# 设计
- `HTMLAudioElement` + `MediaElementSource` 接入 bgm 总线（与观众底噪、混响同一条链路）；`ended` 切下一首，`error` 跳过，全部失败回退合成音乐。
- 来源与授权记录在 README；页面帮助面板写明曲目与演奏者。
