# Change: 室内窗外换成真实透视的夜城，灯塔补顶棚和雨衣

## Why
十一处室内的窗玻璃贴着一张按墙面平铺的平图，窗格又大又齐，像格子布。灯塔的灯室顶一片死黑，墙上的油布雨衣像玩具熊。

## What Changes
- 窗玻璃按视线方向取一张 360° 夜城全景，相邻的窗看到同一座远处的城市；俯视的窗能看到街道、路灯和车灯
- 重出十一处底图：画廊、钥匙铺、金店、铸币厂、借贷行、工坊、事务所、邮局、交易所、议事厅、发射台
- 交易所落地窗外的楼群拉远，窗格变细
- 铸币厂、售货机巷、邮局成交时镜头会推近，原来的底图在近处有拉丝；这三处按推近机位各加一组侧图
- 灯塔灯室加木质顶内衬，重做挂着的雨衣

## Impact
- Affected specs: venue-kit、venue-lighthouse
- Affected code: `tools/venue-plate/`、`public/assets/venue/plate/`、`src/venue/lighthouse/{props,scene}.js`
