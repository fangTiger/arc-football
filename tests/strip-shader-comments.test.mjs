// 构建时去掉着色器里的整行注释：代码、行号和行尾内容不变。
import assert from 'node:assert/strict';
import test from 'node:test';
import { stripShaderComments } from '../vite.config.js';

const { transform } = stripShaderComments(), run = (code, id = '/site/src/world/a.js') => transform(code, id)?.code ?? code;

test('只清空整行注释，行数与其余内容不变', () => {
  const code = 'const a = `\\n  // 说明\\n  float k = 1.; // 行尾\\n`;\\nconst u = "https://a.b";\\n'.replaceAll('\\n', '\n');
  const out = run(code);
  assert.equal(out, code.replace('  // 说明', ''));
  assert.equal(out.split('\n').length, code.split('\n').length);
});

test('依赖包、样式和没有模板字符串的文件不处理', () => {
  const code = 'const a = `\n// 保留\n`;';
  assert.equal(run(code, '/site/node_modules/three/build/three.js'), code);
  assert.equal(run(code, '/site/src/ui/hud.css'), code);
  assert.equal(run('// 说明\nlet a;'), '// 说明\nlet a;');
});
