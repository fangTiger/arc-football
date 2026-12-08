# Design: Multicall3 批量查询

## 编码
- 合约 `MULTICALL3 = 0xca11bde05977b3631167028862be2a173976ca11`，主网和测试网都有。
- 方法 `aggregate3((address target, bool allowFailure, bytes callData)[])`，选择器 `0x82ad56cb`；返回 `(bool success, bytes returnData)[]`。
- 手写 ABI 编解码（只支持本场景用到的动态数组 + 动态 bytes），不引入 viem 等运行时依赖。单测用 viem（devDependency）交叉校验编码结果。
- 单项结果：`success && returnData.length >= 2 + 64` 才算成功；EOA 地址会返回 `success=true` 但数据为空，按失败处理。

## 批量器
```
createCallBatcher({ net, rpc, bucket, windowMs = 30, maxCalls = 40, maxBytes = 64_000 })
  .call(target, data, { signal }) → Promise<string | null>   // null = 该项失败；抛错 = 整批暂时失败
```
- 第一项入队后等 30ms，或攒满 40 项立即发出。每批占用一次 `bucket.acquire('receipt')`。
- 同一批内 `(target, data)` 相同的项合并。
- 调用方的 signal 被取消时，该项从队列移除；已发出的批次照常完成，结果丢弃。
- 整批失败（网络、限流、返回格式不对）时，所有项 reject 一个可重试错误。若错误表明合约不存在（返回 `0x`），批量器标记不可用，此后 `call` 直接退回单项 `eth_call`。

## pairs.js
- `identify(v3)`：`token0()`、`token1()` 两项进同一批。
- `identify(v4)`：`poolKeys(bytes25)` 一项；查不到时仍退回读回执（回执不能批量，额度不变）。
- `resolveDecimals`：`decimals()` 一项。
- 额度：`reserveBatch()`，每 30 秒最多 8 次批量请求；批量器在发出前申请，额度不足时整批延后到额度恢复（不丢项）。退回单项模式时用原额度（识别 8 次、位数 12 次，每 30 秒）。
- 暂时失败不缓存（沿用 12-09 的修正），合约返回异常值才缓存为 null。

## 交易所进场
- 回填入账后，收集未知池子（按出现笔数降序）和已识别交易对里未知位数的代币（按成交额降序），一次性提交给批量器；批量器自动分批，每批 40 项。
- 预期：50 个以内的未知池子在 2–3 次请求内识别完，位数再 1–2 次。
