# 给 AI 助手的约定

## 测试与运行安全（必须遵守）

曾因测试失败时内存失控导致整机死机（130G），以下规则不可省略：

- 不要用 `assert.equal` / `deepEqual` 等直接比较 three.js 对象（Object3D、Material、BufferGeometry、Texture，或含它们的数组/对象）。断言失败时 Node 会展开整棵场景生成差异文本，内存爆炸。
  - 比较引用用 `tests/helpers/same.mjs` 的 `same(actual, expected, '说明')`，判断射线未命中用 `noHits(hits)`，或写成 `assert.ok(a === b, '说明')`。
- macOS 没有 `timeout` 命令。测试和构建都要限时限内存，例如：
  `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 tests/某文件.test.mjs`
  全量 `npm test`、构建用 300 秒，E2E 用 600 秒。
- 新写或改过的测试先单独跑一个文件，确认能正常结束再跑全量。
- 命令超时、无输出或异常时，先杀掉进程查原因；不要在旧进程还在时重开同一命令。结束前用 `ps` 确认没有残留的 node / 浏览器进程。
