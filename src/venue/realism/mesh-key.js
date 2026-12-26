/** 按几何、位置和颜色给网格编号。导出工具与页面用同一算法，因此与遍历顺序无关。函数须自成一体，导出时会整段送进页面。 */
export function meshKey(mesh) {
  const material = [mesh.material].flat()[0], count = mesh.isInstancedMesh ? mesh.count : 0, e = mesh.matrixWorld.elements;
  const place = count ? mesh.instanceMatrix.array.slice(0, 16) : [];
  const text = [mesh.geometry.type, mesh.geometry.attributes.position.count, material?.type, material?.color?.getHexString(), ...[...e, ...place].map(v => Math.round(v * 50) || 0), count].join();
  let code = 2166136261;
  for (let i = 0; i < text.length; i++) code = Math.imul(code ^ text.charCodeAt(i), 16777619);
  return (code >>> 0).toString(36);
}
