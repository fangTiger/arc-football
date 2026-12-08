# Change: 查地址改为“先查最近一批、按批加载更早”

## Why
热门地址现在要先读满 20 页（约 2 万笔、约 6 MB）才停下来确认，确认后最多读 200 页（约 20 万笔），和内存明细上限 5 万笔不一致；每次完整查询还要占 20 次索引调用，每个 IP 每天只能完整查约 15 个地址。用户感觉“每次都扫很久”。

## What Changes
- 索引数据源：第一批自动读 5 页（约 5,000 笔）；之后停在“等待加载”，显示“已显示最近 n 笔（日期起）”，点“加载更早”再读 5 页。
- 单次查询硬上限从 200 页改为 50 页（约 5 万笔），与明细上限对齐；到上限后结束并提示“只统计最近 5 万笔”，**不再**降级到 RPC 继续扫。
- RPC 后备：去掉“预计超过 50 MB 或 10 分钟才确认”，改为按批：每批约 5 MB 或 60 秒扫描耗时（先到为准）后停下，点“加载更早”继续下一批；累计 5 万笔时同样结束。
- 进度区在未读完时明确说明统计范围（最近 n 笔、从哪天起）。
- **BREAKING**（行为）：原“前 20 页自动 / 200 页上限后降级 RPC / 50 MB·10 分钟确认”规则被替换。

## Impact
- Affected specs: address-lookup
- Affected code: src/config.js、src/chain/index-source.js、src/chain/scan.js、src/ui/lookup.js、src/i18n.js、tests/index-source.test.mjs、tests/scan.test.mjs、tests/lookup.test.mjs
