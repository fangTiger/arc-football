# tx-presentation 技术设计

- **HUD**（`ui/hud.js` + `hud.css`）：磨砂玻璃面板（参考 Mars Roadster），链上文字一律用等宽字体。所有链上字符串都通过 `textContent` 写入；`setText` 只在值变化时才改 DOM。动作列表最多 12 条，新动作插在顶部；射门结果揭晓后，用 `refreshAction` 更新对应行的标签。
- **详情卡**（`ui/card.js`）：完整 6 位小数金额（`fmtRaw6`，基于 BigInt）、动作标签、区块、"约 N 秒前被读到 · 比最新区块早 K 个区块"（每秒刷新）、From/To 链接和复制按钮、按需读取的手续费、交易链接、映射原因。按 Esc 或点关闭按钮关闭，关闭时清除镜头聚焦和选中状态。
- **入口**：动作列表、看台闪光（点击或悬停提示）、点球（打开最近一个动作）。registry（id → 事件）保证从闪光点进来时也能拿到上场转账的动作信息。
- **LED 环屏**：一张 2048×64 的 canvas 贴图，只在有新动作时重画，滚动靠改 `texture.offset`；进球时整圈切到队色，闪烁 3.2 秒。
- **TV 模式**：用 `body.tv` 隐藏 brand、feed、统计条等，保留比分牌、LED 和声明；可用 T 键、TV 按钮或网址参数 `?tv` 进入。
- **响应式**（≤820px）：比分牌挪到标题下方；动作列表收进"动作"按钮的抽屉；统计条两列；详情卡改为底部弹层。e2e 在 390×844 下检查无横向滚动、面板不重叠。

## 双语与标识位（2026-11-14 增补）
### 双语（src/i18n.js）
- `t(key, vars)` 查字典，`{x}` 占位替换；`lang()`、`setLang(l)`；默认 `en`，优先级：URL `?lang` > localStorage > 默认英文。
- 静态 DOM 用 `data-i18n` / `data-i18n-title` / `data-i18n-html`（仅内置字典里的固定 HTML，不含链上数据）；切换时 `applyStatic()` 重写，并 `bus.emit('lang')`：HUD 重建统计标签、重绘动作列表标签、比分牌文字；详情卡若打开则用当前转账重新渲染；LED 新内容按新语言，旧内容自然滚走。
- 映射原因 `reasonText` 改为在详情卡打开时按当前语言现算（引擎只保存 `prevMax/histSize` 等原始参数），这样切换语言后原因也跟着变。

### 标识位
- `#partner`：USDC 文字徽标（内联 SVG 通用硬币 + "USDC" 文字）+ "×" + `<img>`。启动时分别尝试加载 `brand/usdc.(svg|png)` 与 `brand/partner.(svg|png)`，onload 才显示，onerror 回退：USDC 用内置硬币，合作方位隐藏并显示「Live USDC on Arc」。
- 有合作方图片时声明追加"与 Arc、Circle 及任何俱乐部无关联"。
- 详情卡 From/To 非零地址旁有"图谱"按钮（`[data-lookup]`），点击后通过 `onLookup` 回调打开查地址面板。Esc 不再由卡片自己监听，改由 `main.js` 统一分派：先关详情卡，再关查地址面板。
- TV 模式切换时发出 `tv` 事件，查地址面板据此暂停网络图模拟；`body.tv` 下隐藏 `#lookupBtn` 和 `#lookup`。

## 终场战报入口（2026-11-17，add-fulltime-report-card）
- 工具栏在查地址按钮之后新增战报按钮 `#reportBtn`；手机竖屏工具栏仍保持两行以内、不压比分牌。
- Esc 一次只关一层：战报弹窗 → 详情卡 → 查地址面板。
- TV 模式额外隐藏战报按钮、提示条和弹窗。战报文字和图片跟随中英切换。
