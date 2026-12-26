# Change: 场所室内写实化

## Why
街景已换成写实画法，但推门进去仍是方块人和平涂的墙面，落差很大。用户要求室内一并提升到接近 GTA 的观感，人物换成真人，陈设保持干净简约。

## What Changes
- 新增一层共用的室内写实改写，22 处场所进场时按需加载，离场后还原。各场所的布局、机位、信息牌、交互和数据规则不变。
- 方块人换成街景同一批真人模型，沿用原有的路线和动作（走动、坐下、打字、操作、搬运等）。
- 平涂的墙、木、石、布、金属表面加上真实纹理和凹凸。
- 增加接触阴影、环境反射和一盏投影主光；抛光地面有克制的倒影。
- 不新增陈设，不改动文字和配色方案。
- 圣诞小屋（12 月中旬刚改版）和体育场（规范禁止外部模型）不在本次范围。

## Impact
- Affected specs: venue-kit
- Affected code: `src/venue/realism/`（新增）、`src/venue/define.js`、`src/venue/ambient.js`、`src/world/people-kit.js`（由街景人物代码拆出）、`tools/street-kit/`、`tools/check-bundle.mjs`
