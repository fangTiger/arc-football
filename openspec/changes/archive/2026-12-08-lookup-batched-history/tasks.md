## 1. Implementation
- [x] 1.1 config.js：新增批次常量（索引每批 5 页、硬上限 50 页；RPC 每批 5 MB / 60 秒；总上限 50,000 笔），移除不再使用的 SCAN_CONFIRM_MB / SCAN_CONFIRM_MIN
- [x] 1.2 index-source.js：按批停在 confirm；confirm() 只放行下一批；50 页到上限结束为 done 并带 limited 标记，不降级
- [x] 1.3 scan.js：去掉终点估算确认，改为按批（字节或扫描耗时）停在 confirm；累计 5 万笔时结束为 done 并带 limited 标记
- [x] 1.4 lookup.js 与 i18n.js：confirm 状态文案改为“已显示最近 n 笔（日期起）”+“加载更早”按钮；limited 完成文案“只统计最近 5 万笔（日期起）”；中英文
- [x] 1.5 更新 index-source / scan / lookup 单测，覆盖分批、上限、缓存刷新后回到等待加载
- [x] 1.6 更新 address-lookup 的 design.md 对应段落
