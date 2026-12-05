## MODIFIED Requirements

### Requirement: 场所状态与进入
系统 SHALL 给每个场所一个状态：`live`（已开放，可进入真实内容）、`open-soon`（首批未开放，可进入施工中室内）、`planned`（第二、三批，只能悬停查看简介）。当前 `live` 为体育场、钟楼、汇兑所、造币厂、跨链桥、灯塔、售货机巷、金库、夜市、钥匙铺、金店、公寓楼；`open-soon` 目前没有场所；邮局与跑腿码头为 `planned`，悬停卡 SHALL 标“数据核实中”，不显示任何从其合约读到的数字。点击 `live` 或 `open-soon` 的场所时，镜头先飞到取景机位并显示面板，面板上有“进入 →”按钮，点击后进入室内；体育场例外，点击体育场 SHALL 直接走两段式进场：飞到顶棚上方，然后俯冲到转播机位，交接真实比赛。

#### Scenario: 进入体育场
- **WHEN** 用户在地图点击体育场
- **THEN** 约 4 秒内完成两段式进场，最后一帧与直接打开 `/` 的比赛画面同一机位，`__debug.place().current` 为 `stadium`

#### Scenario: 进入金库
- **WHEN** 用户在金库面板点“进入 →”
- **THEN** 进入地下金库大厅，`__debug.venue('vault')` 可读

#### Scenario: 规划中的场所
- **WHEN** 用户点击状态为 `planned` 的场所（例如邮局）
- **THEN** 镜头飞到该场所，面板显示简介和“规划中”，不进入室内

#### Scenario: 核实中的场所
- **WHEN** 用户悬停邮局
- **THEN** 悬停卡显示“数据核实中”，没有任何链上数字

#### Scenario: 进入金店与公寓楼
- **WHEN** 用户分别在金店、公寓楼面板点“进入 →”
- **THEN** 依次进入金店柜台、公寓楼对街视角，`__debug.venue('gold')`、`__debug.venue('apartments')` 可读

#### Scenario: 进入夜市与钥匙铺
- **WHEN** 用户分别在夜市、钥匙铺面板点“进入 →”
- **THEN** 依次进入灯笼街、钥匙铺，`__debug.venue('bazaar')`、`__debug.venue('keys')` 可读

#### Scenario: 进入造币厂
- **WHEN** 用户在造币厂面板点“进入 →”
- **THEN** 进入造币车间室内（不是施工中室内），`__debug.venue('mint')` 可读

#### Scenario: 进入汇兑所
- **WHEN** 用户在汇兑所面板点“进入 →”
- **THEN** 进入交易大厅，`__debug.venue('fx')` 可读

#### Scenario: 进入售货机巷
- **WHEN** 用户在售货机巷面板点“进入 →”
- **THEN** 进入霓虹窄巷场景，`__debug.venue('vending')` 可读

#### Scenario: 进入灯塔
- **WHEN** 用户在灯塔面板点“进入 →”
- **THEN** 镜头进入灯室，窗外是真实的 3D 城市，`__debug.venue('lighthouse')` 可读

#### Scenario: 进入跨链桥
- **WHEN** 用户在跨链桥面板点“进入 →”
- **THEN** 进入桥头收费站场景，`__debug.venue('bridge')` 可读
