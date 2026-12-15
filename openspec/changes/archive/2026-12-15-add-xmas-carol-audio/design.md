# 链上颂歌音频设计

## 加载与混音

节日分块调用 `startCarol({ audio, initialState })`。初始快照可选，缺省时等候第一条 `season:state`。阶段决定歌单，日期判断属于季节控制器。返回值提供 `prepareCeremony(mode)` 和 `dispose()` 以衔接开场及卸载，并提供 `setMode()` 和 `setWeather()` 以接入经典编曲菜单及雪势。

音频主控只提供城市背景乐资格通知和输出工厂。节日通道复用现有 WebAudio 上下文、主混音与混响脉冲，使用独立的干声和湿声返回。城市背景乐标称电平为体育场背景乐的 0.501 倍（−6 dB）。进入场所、页面隐藏、放映开始、关闭节日或声音偏好时，切断两个返回并取消待播音符。季外保持现有体育场歌单及城市环境声。

## 曲谱与版权

曲谱按小节保存 MIDI 音高和时值，时值以十六分音符计，休止用空音高。包含设计白名单中的可循环乐段。伴奏用项目原创的和声、低音、合成元音和轻铃，曲库使用旋律声部，节日模块无音频文件或人声歌词。

《The Twelve Days of Christmas》采用 Frederic Austin 的 1909 年 Novello 首版曲调（版号 13056），包含第五日的标志性乐句。1909 年在美国出版并登记，保护期已届满。Austin 于 1952 年去世，按英国保护期规定计算，自 2023 年 1 月 1 日起进入公有领域。[Novello 首版目录](https://imslp.org/wiki/12_Days_of_Christmas_(Austin,_Frederic))、[多伦多大学馆藏 1909 年谱本，第 4 页](https://archive.org/details/twelvedaysofchri00aust/page/n5/mode/1up)、[1909 年美国版权登记册，第 982 页](https://archive.org/details/catalogofcopyrig43libr)、[美国版权办公室](https://www.copyright.gov/what-is-copyright/index.html)、[Austin 生卒资料](https://imslp.org/wiki/Category:Austin,_Frederic)、[英国法第 12 条](https://www.legislation.gov.uk/ukpga/1988/48/section/12)。

《The Holly and the Ivy》采用 Cecil Sharp 于 1911 年刊印的旋律。《Leise rieselt der Schnee》采用 1909 年《Der Türmer》的谱本，保留第五小节的升 G。[罗切斯特大学 Sibley 音乐图书馆馆藏](https://urresearch.rochester.edu/institutionalPublicationPublicView.action?institutionalItemId=22232&versionNumber=1)、[《Der Türmer》谱页](https://archive.org/download/der-turmer-12-1i/page/n604.jpg)。

## 时间与事件

伴奏使用音频时钟运行。默认小雪为 84 BPM，接入雪势后按霜夜 72、小雪 84、中雪 96、暴风雪 108 BPM 在小节边界调整。同一交易的原始与复合事件归并，优先选大额转账、跨链、铸造及 x402 的专属音色。回填、回放和原因更新不参与。每个八分格最多推进一个旋律音和一个高八度装饰音，谱面时值保留长音。连续两拍缺少事件时以极轻的幽灵音续接。经典模式按谱面演奏。调试快照统计最近两小节内进入调度的事件，并呈现当前曲目、发声数和静音状态。

所有节日声部共用 24 声上限，包括已排入 WebAudio 的音符。稠密事件只保留一个装饰音。树灯最多约每 650 毫秒发出一声，采用当前和声的钟琴音，大额提高亮度。开场准备与演出期间暂停城市背景乐及树灯点音，结束或跳过后恢复。浏览器尚未解锁音频时，仅在还处于等待点灯阶段的情况下补一次八音盒开头。

## 阶段边界

本阶段实现鸟瞰、开场和树灯声音。体育场节日插曲、镜头距离衰减、其它场所或漫游的节日音效及跨午夜演出由对应功能接线，现有场所声音继续优先。
