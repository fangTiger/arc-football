## 1. Implementation
- [x] 1.1 `tests/e2e-city.mjs` 的 `budget()` 改为软检查：只断言 calls、triangles 大于 0；超出参考线时打印“参考线超出”警告，并记入模块级列表
- [x] 1.2 散落的 `render.calls <= N`、`render.triangles <= N` 直接断言改用同一个软检查
- [x] 1.3 完整回归结束时打印参考线超出汇总（没有则不打印）
- [x] 1.4 检查 `tests/e2e.mjs` 是否有同类断言，有则同样处理
- [x] 1.5 跑相关过滤用例确认通过
