# 地图介绍卡文案（2026-12-06）

**用途**：地图上点击建筑后，右侧介绍卡和悬停卡用这份文案。

**写法要求**：
- 用普通人能懂的话，每句不超过约 40 个汉字（英文约 90 字符）；
- 不出现 tx、哈希、0x 地址、x402、Gateway、CCTP、合约名、“#编号 @ 价格”这类技术写法；
- “此刻”只放一个实时数字，配中文标签。

**i18n key**：`cityWhat_<id>`（这是什么）、`citySee_<id>`（进去能看到）、`cityNow_<id>`（“此刻”的模板，可选；不写时沿用现有数字，但要换成下表的叫法）。

## 场所

### 中央体育场 `stadium`
- **这是什么**：Arc 上每一笔 USDC 转账，都被演成场上的一次传球、抢断或射门。
- **进去能看到**：一场不停的夜场足球，比分和每一脚球背后的真实转账。
- **此刻**：近 10 分钟转账 {n} 笔
- **What it is**: Every USDC transfer on Arc becomes a pass, a tackle or a shot on the pitch.
- **Inside**: A non-stop night match, with the real transfer behind every kick.
- **Now**: {n} transfers in the last 10 min

### 造币厂 `mint`
- **这是什么**：新的 USDC 和 EURC 在这里“印出来”，收回的在这里“熔掉”。
- **进去能看到**：每铸造一笔，压印机压出一摞硬币；每销毁一笔，硬币被投进熔炉。
- **此刻**：铸造 {a} 笔/分 · 销毁 {b} 笔/分
- **What it is**: Where new USDC and EURC are "printed", and returned coins are melted down.
- **Inside**: Each mint stamps out a stack of coins; each burn drops coins into the furnace.
- **Now**: {a} mints/min · {b} burns/min

### 跨链桥 `bridge`
- **这是什么**：资金在 Arc 和其他区块链之间来往的关口。
- **进去能看到**：每一笔跨链转账是一辆过收费站的车，金额越大，车越大。
- **此刻**：跨链 {n} 笔/分
- **What it is**: The crossing where money moves between Arc and other blockchains.
- **Inside**: Each cross-chain transfer is a vehicle at the toll gate — bigger amount, bigger truck.
- **Now**: {n} crossings/min

### 夜间汇兑所 `fx`
- **这是什么**：用美元稳定币 USDC 和欧元稳定币 EURC 互相兑换的交易大厅。
- **进去能看到**：每笔成交在柜台办理，大屏翻出最新汇率。
- **此刻**：1 EURC ≈ {rate} USDC · {ago}
- **What it is**: A trading hall where the dollar coin USDC and the euro coin EURC are exchanged.
- **Inside**: Every trade is handled at a counter, and the big board flips to the latest rate.
- **Now**: 1 EURC ≈ {rate} USDC · {ago}

### 灯塔 `lighthouse`
- **这是什么**：盯着全城大额转账的瞭望塔。
- **进去能看到**：每一笔大额转账出现，光束就扫向它的去处，金额越大光越亮。
- **此刻**：大额转账 {n} 笔/分
- **What it is**: A watchtower that keeps an eye on large transfers across the city.
- **Inside**: Whenever a big transfer happens, the beam sweeps toward where it went — the bigger, the brighter.
- **Now**: {n} large transfers/min

### 售货机巷 `vending`
- **这是什么**：一条卖“按次付费”的小巷：程序之间自动付几分钱买一次服务。
- **进去能看到**：每有一笔小额自动付款，售货机就出一次货。
- **此刻**：小额付款 {n} 笔/分
- **What it is**: An alley of pay-per-use: programs automatically pay a few cents for each request.
- **Inside**: Every tiny automatic payment makes a vending machine drop an item.
- **Now**: {n} micropayments/min

### 金库 `vault`
- **这是什么**：存放“统一余额”的地下金库：把 USDC 存进来，就能在多条链上取用。
- **进去能看到**：存入、转出都会在金库大门和窗口留下记录。
- **此刻**：已记录 {n} 笔
- **What it is**: An underground vault for a unified balance: deposit USDC once, spend it on many chains.
- **Inside**: Every deposit and transfer out is logged at the vault door and windows.
- **Now**: {n} recorded

### 夜市 `bazaar`
- **这是什么**：链上自动兑换的夜市，每个摊位是一个可以换币的资金池。
- **进去能看到**：每一笔兑换是摊位前的一次买卖，成交越多，灯笼越亮。
- **此刻**：近 {blocks} 块 {n} 笔成交（抽样）
- **What it is**: A night market of on-chain swaps; each stall is a pool you can trade with.
- **Inside**: Every swap is a sale at a stall — the busier it gets, the brighter its lanterns.
- **Now**: {n} swaps in {blocks} blocks (sampled)

### 钥匙铺 `keys`
- **这是什么**：“配钥匙”的铺子：允许某个程序动用你的代币，就像给它一把钥匙。
- **进去能看到**：每次授权配出一把钥匙，撤销时钥匙被回收。
- **此刻**：近 {blocks} 块 {n} 次授权（抽样）
- **What it is**: A key cutter: letting an app spend your tokens is like handing it a key.
- **Inside**: Each approval cuts a new key; each revoke sends a key to the recycling bin.
- **Now**: {n} approvals in {blocks} blocks (sampled)

### 金店 `gold`
- **这是什么**：买卖链上比特币（cirBTC）的金店。
- **进去能看到**：价格牌显示最新成交价，柜台办理每一笔过户。
- **此刻**：近 {blocks} 块 {n} 笔（抽样）
- **What it is**: A gold shop for buying and selling on-chain bitcoin (cirBTC).
- **Inside**: The price board shows the latest trade, and every transfer is handled at the counter.
- **Now**: {n} in {blocks} blocks (sampled)

### 公寓楼 `apartments`
- **这是什么**：智能钱包住的公寓楼，每扇窗户是一个钱包。
- **进去能看到**：有人用钱包办事时窗户亮起，新住户入住时点亮一扇新窗。
- **此刻**：近 {blocks} 块 {n} 次操作（抽样）
- **What it is**: An apartment block of smart wallets — every window is a wallet.
- **Inside**: A window lights up when its wallet does something; new residents light up new windows.
- **Now**: {n} actions in {blocks} blocks (sampled)

### 钟楼 `clock`（不可进入）
- **这是什么**：全城的时钟，按区块一格一格地走。
- **进去能看到**：（不进入）点开看同步状态和技术细节。
- **此刻**：区块高度 {height}
- **What it is**: The city clock, ticking forward one block at a time.
- **Inside**: (not enterable) open it for sync status and technical details.
- **Now**: Block height {height}

### 邮局 `post`
- **这是什么**：一座处理刷卡与汇款的邮局：世界各地的银行卡消费在这里记账。
- **进去能看到**：每一笔消费是一封盖着币种邮戳的信，投进对应的邮袋。
- **此刻**：近 {blocks} 块 {n} 封信（抽样）
- **What it is**: A post office for card payments and transfers — card spending from around the world is logged here.
- **Inside**: Every payment is a letter stamped with its currency and dropped into the matching mailbag.
- **Now**: {n} letters in {blocks} blocks (sampled)

### 游戏厅 `arcade`
- **这是什么**：城里的游戏厅：作者做的小游戏和小应用都摆在这里。
- **进去能看到**：一排街机，点一台看介绍，再点‘去玩’在新标签页打开。
- **此刻**：{n} 台街机在营业
- **What it is**: The city arcade — small games and apps made by the author.
- **Inside**: A row of arcade cabinets — click one for details, then ‘Play’ opens it in a new tab.
- **Now**: {n} cabinets open
