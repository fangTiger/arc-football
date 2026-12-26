// 打包素材的读取：.pack 是 gzip，内含一段 JSON 说明和若干数据段，还原后与原文件逐字节相同。
// 说明格式：{ size, parts: [[原长, 编码后长度, 步长, 列数]] }，步长 0 为原样存放，负数为索引序列，
// 正数为顶点编码；列数大于 1 时数据按列存放（动作逐帧变化小，同一根骨骼排在一起更省）。
// 由 tools/pack-assets.mjs 生成。
const LIMIT = 64 * 1024 * 1024;

export async function unpack(packed) {
  const plain = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const head = new DataView(plain.buffer).getUint32(0, true), { size, parts } = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + head)));
  if (!(size <= LIMIT) || parts.reduce((sum, [length]) => sum + length, 0) !== size) throw new Error('打包素材的说明有误');
  const out = new Uint8Array(size);
  const decoder = parts.some(([, , stride]) => stride) ? (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder : null;
  await decoder?.ready;
  let from = 4 + head, to = 0;
  for (const [length, coded, stride, columns = 1] of parts) {
    const source = plain.subarray(from, from + coded), target = out.subarray(to, to + length);
    if (!stride) target.set(source);
    else if (stride < 0) decoder.decodeIndexSequence(target, length / -stride, -stride, source);
    else if (columns === 1) decoder.decodeVertexBuffer(target, length / stride, stride, source);
    else {
      const turned = new Uint8Array(length), rows = length / stride / columns;
      decoder.decodeVertexBuffer(turned, length / stride, stride, source);
      for (let column = 0, at = 0; column < columns; column++) for (let row = 0; row < rows; row++, at += stride) {
        const goal = (row * columns + column) * stride;
        for (let i = 0; i < stride; i++) target[goal + i] = turned[at + i];
      }
    }
    from += coded;
    to += length;
  }
  return out.buffer;
}

/** 下载并还原一个打包素材。 */
export async function fetchPack(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error('素材读取失败：' + url);
  return unpack(await reply.arrayBuffer());
}
