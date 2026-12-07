# 《合成大牛马》网页双语版：设计与交接（2026-12-07）

> 用途：交给新会话独立开发。仓库 `git@github.com:fangTiger/niuma.git`，在新分支 `feat/web-bilingual` 上做，不动原 B 站 Toy 版本（main）。
> 完成并部署后，在 arc-football 游戏厅加一台街机，链接到它。

## 1. 一句话

玩法和数值原样保留，做成独立的网页版：**默认英文，英文版按西方职场文化原生设计**；中文版保留原来的牛马梗，可以切换。桌面优先，触屏照常可玩，不读链上数据。

## 2. 决定（12-07 用户确认）

- 保留“职级晋升 + 职场自嘲”的核心梗：这是最大的吸引力，不换成 Arc 或城市主题。
- **以西方职场风格为主**：英文版的公司、事件、梗、场景小物都按西方职场重新设计；中文版保留原版牛马梗。
- 中英双语，默认英文，页面上可以切换；支持 `?lang=zh|en`，游戏厅打开时传入当前语言。
- 不贴合 Arc 也可以：游戏厅本来就是作者作品集，Mars Roadster 同样不讲 Arc。

## 3. 原项目现状（提交 c8a862d）

- **技术栈**：Vite 7、TypeScript strict、three@0.180.0；DOM/CSS 做 UI；测试用 node --test（tsx）和 Playwright。
- **规范**：`openspec/specs/` 下有 merge-gameplay、stage-campaign、office-render、game-ui-flow、toy-platform-integration、build-release。
- **玩法**：
  - 撞同级合成升职，撞低级把对方撞飞，撞高级被 PUA 降级；
  - AI 会追、会逃，也会互相合成；
  - 60 Hz 确定性模拟；
  - 6 关，每关一种“企业文化”事件。
- **平台层**：`src/platform/`（约 850 行）是 B 站 Toy 接入，包括 toy-bridge、cloud-save、api、queue、container、mock、storage。
- **文案**：中文写死在 `src/game/ranks.ts`、`stages.ts`、`src/ui/*.ts`、`src/ui/result-copy.ts` 等处。

## 4. 要做的事

### 4.1 以西方职场为主的双语设计
**原则**：默认英文，**英文版按西方职场文化原生设计**（梗、公司、事件、场景小物），不是中文直译。中文版保留原来的牛马梗（现有文案）。两种语言各自地道，玩法和数值完全一致。

- 所有界面文案抽成 `src/i18n/{zh,en}.ts`，键值对照；`t(key, params)`。语言来源的优先级：URL 参数、本机记住的选择、默认 en。
- 新增单测：zh 和 en 的键集合一致；英文不出现中文字符。

**职级（英文为主，中文对照原版）**

| 级 | English | 英文梗文案 | 中文（原版） | 配饰（沿用） |
|---|---|---|---|---|
| 1 | Intern | Unpaid, but "great exposure" | 实习生 | 工牌 |
| 2 | New Hire | Still reads every all-hands email | 试用期 | 衬衫 |
| 3 | Corporate Cog | Living for the weekend | 打工人 | 双肩包 |
| 4 | Office Drone | Coffee is my personality | 社畜 | 黑眼圈 |
| 5 | Workhorse | Works like a horse, paid in hay | 牛马 | 牛角 + 马耳 |
| 6 | Grindset Guy | Rise and grind. Sleep is for the weak | 卷王 | 爆炸卷发 |
| 7 | Rockstar Ninja | The "rockstar ninja" from the job post | 骨干 | 耳机麦 |
| 8 | Team Lead | Squeezed from above and below | 小组长 | 领带 |
| 9 | Manager | This meeting could've been an email | 经理 | 西装外套 |
| 10 | Director | Let's circle back and align | 总监 | 眼镜 |
| 11 | VP of Synergy | Move the needle. Close the loop. | VP | 金表 |
| 12 | CEO | We're a family here | CEO | 墨镜 |
| 13 | Chairman | Back in my day, we did 80-hour weeks | 董事长 | 金链子 |
| 14 | FIRE'd | Financially independent, retired early. Work? Just for the vibes | 财务自由 | 花衬衫 |
| 15 | Retired | Finally, off the clock | 退休 | 草帽、钓竿、躺椅 |

**关卡与事件（英文为主）**

| 关 | English company · motto | 事件 | 中文（原版） |
|---|---|---|---|
| 1 | Pie-in-the-Sky Tech · "Equity will be worth millions!" | **Pizza Party**：地上出现披萨，吃到加 KPI 还能加速（“不涨薪，请吃披萨”） | 画饼科技 / 老板画饼 |
| 2 | Client-From-Hell Agency · "Just one tiny change" | **Scope Creep**：全场职级随机 ±1 | 甲方外包 / 需求变更 |
| 3 | Hustle Culture Corp · "Work hard, play never" | **PIP'd**：被圈中的人统统降一级 | 福报大厂 / 末位淘汰 |
| 4 | Nine-to-Five Inc. · "Work-life balance (terms apply)" | **Happy Hour**：吧台亮灯时进去摸鱼，KPI 翻倍，领导不追 | 准点外企 / 下午茶 |
| 5 | Nepo Baby Group · "We're all family here. Literally." | **Nepo Hire**：金色的老板亲戚总比你高两级，撞不得 | 太子爷集团 / 关系户 |
| 6 | MegaCorp HQ · "Five more years to retirement" | **Retirement Delayed**：退休年龄上调，退休证长腿逃跑 | 宇宙集团总部 / 延迟退休 |

**其他西方化细节**
- 被高级撞到降级：英文叫 **Gaslit**，中文保留“被 PUA”。**英文里不出现 PUA**，因为英语的 PUA 指搭讪艺术家。
- 加班：英文版的下班时间是 **5 PM**（nine to five），超时弹出 "Unpaid overtime?"；中文版保留 18:00。
- 场景小物（英文、中文共用，不分语言建模）：
  - 开放式工位、站立办公桌、懒人沙发、乒乓球桌、精酿和康普茶的饮料机；
  - 励志海报（HUSTLE、SYNERGY，用 Canvas 写字）；
  - 第 1 关的“饼”换成披萨造型（圆饼加意式腊肠点）；
  - 第 4 关的茶水间可以加一个吧台外观。
  - 这些小物沿用原来的程序化建模，不引入外部素材。
- **标题**：英文 **Workhorse Merge**，副标题 "Climb the corporate ladder — from Intern to Retired"；中文《合成大牛马》。
- 贴图上的字（Canvas 绘制的职级牌、结算卡、海报）跟随语言，检查字号和长英文溢出。
- 避开种族、性别、年龄歧视类的梗；英文定稿前请找英语母语者，或按上述原则自查一遍。

### 4.2 网页平台层
- 去掉 B 站 Toy 的接入（bridge、云存档、API、队列、容器），换成普通网页平台：
  - 进度和最好成绩存在本机 localStorage，不上传；
  - 没有登录和排行榜；
  - 依赖平台的功能（三连领头饰、关注奖励等）在网页版隐藏。
- 结算卡保留分享，二维码或文字链接换成部署后的游戏网址。
- 原 Toy 版本继续留在 main 分支可打包。网页版用独立入口或构建开关，由新会话决定，优先不破坏原来的 `package:toy`。

### 4.3 桌面体验
- 桌面优先：WASD、方向键和空格。开局提示改成键盘说明（触屏时显示原来的拖动说明）。
- 1440×900 下 UI 布局合理：原来以竖屏为主，横屏要检查 HUD、结算卡和关卡选择页。

### 4.4 合规
- 不涉及钱包和付费，没有博彩。
- 页脚写作者 Captain@mycndota。

## 5. 与 arc-football 的衔接（部署后在 arc-football 里做）
`src/venue/arcade/catalog.js` 加一项：
- id `niuma`
- 名称“合成大牛马” / "Workhorse Merge"
- 类型“合成闯关” / "Merge brawler"
- 一句话：中文“撞同级同事合成升职，从实习生一路干到退休。”，英文 "Bump into same-rank coworkers to get promoted — from Intern all the way to Retired."
- 钱包：中文“不需要钱包” / "No wallet needed"
- 作者 Captain@mycndota
- url：部署后的 https 地址，打开时带上 `?lang=` 参数

街机屏幕用 Canvas 画：两个 Q 版小人相撞，“升职！ / PROMOTED!”字样炸开，职级牌从 Intern 跳到 On Probation。

## 6. 新会话的验收标准
- 原有单测、e2e 和 typecheck 全部通过；新增 i18n 单测；e2e 覆盖默认英文、切换中文，以及 `?lang=zh`。
- 截图：标题页、6 关各 1 张、合成演出、结算卡；中英文各一套，1440×900，另加一张手机竖屏。
- `package:toy` 仍能打出原 Toy 包（如果选了构建开关方案）。
- 不部署，由用户验收后决定。

## 7. 新会话开场提示词（可直接粘贴）

```
在 ~/python/Claude/niuma（不存在就 git clone git@github.com:fangTiger/niuma.git）开新分支 feat/web-bilingual，
按 ~/python/Claude/arc-football/docs/plans/2026-12-07-niuma-web-design.md 做《合成大牛马》网页双语版：
玩法保留，默认英文且英文版按西方职场风格原生设计（见文档 4.1），中文保留原版梗，可切换，去掉 B 站 Toy 接入换成普通网页，桌面优先。
先读设计文档和 niuma 的 openspec/specs，写 OpenSpec 提案（新增 i18n、web-platform 能力，修改 game-ui-flow 等），校验后实现。
约束：全程中文沟通与文档；不部署；commit 结尾加 Co-Authored-By 行；只推 feat/web-bilingual 分支。
```
