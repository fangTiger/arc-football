# 邮差淘汰赛技术决策

完整玩法与数值见 `docs/plans/2026-12-13-mail-rush-elimination-design.md`。

- **规则层仍是固定步长纯函数**：`createRun({ seed, best, pool })` / `advance(state, input) → { state, events }`，带种子 PRNG；新增 `shift`、`shiftLeft`、每车 `shiftScore`、`eliminated`、`stun`、`grudge`、`streak`。
- **淘汰**：班次时长表 [45, 40, 40, 40, 45]；收班时按本班业绩升序、平分比车尾短、再平分比编号大淘汰一辆；车尾信不计入本班业绩，带入下一班。
- **碰撞**：保留车头切尾 `scatter()`；新增车身对撞 `bump()`，吨位 = 车尾格数 + 冲刺中 4 + 吨位加成等级 × 3，同一对车接触期间只结算一次（沿用 contacts 掩码）。
- **AI**：`ai.js` 导出 `PERSONALITIES` 参数表，优先级状态机每 0.25 秒决策；全局约束同时以玩家为目标的 AI ≤2 辆；班次增强 aggression、aimError、冲刺冷却。
- **车辆**：删除 AI 的 0.6 倍速等硬编码，改读 `car.traits`；玩家 traits 全 1。
- **验收**：机器人模拟（被动 / 躲避 / 进攻三种）在 20 个固定种子上统计淘汰与胜率、交战频率、AI 盯玩家频率、佛系大叔首个下岗率等。
