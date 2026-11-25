## 1. 双语
- [x] 1.1 新增 src/i18n.js（字典、t、lang、setLang、applyStatic），默认英文
- [x] 1.2 index.html 静态文字改为 data-i18n；右上角语言按钮
- [x] 1.3 hud/card/format/rules/stadium/main 中的界面文字改用 t()，监听 lang 事件即时重绘
## 2. 声音
- [x] 2.1 新增 src/audio/sound.js：总线、混响、观众底噪、音效、哨声
- [x] 2.2 原创合成背景音乐 + 外部 bgm.mp3 优先
- [x] 2.3 声音/音乐按钮、偏好保存、首次交互恢复、页面隐藏暂停；接入比赛事件
## 3. 标识位
- [x] 3.1 品牌区 USDC × 合作方标识位，public/brand 加载与回退，声明追加无关联说明
## 4. 验证
- [x] 4.1 单元测试：i18n 字典中英键一致、t 占位替换
- [x] 4.2 e2e：默认英文、切换中文不重置比分、开启声音后 running 且有电平、无页面错误
- [x] 4.3 openspec validate --strict、归档并同步 specs
