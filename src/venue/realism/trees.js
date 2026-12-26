// 室外场所的树：圆球树冠换成街景同款的真实树木，位置不变。
import { Color, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { fetchPack } from '../../world/unpack.js';

export async function loadTrees(base, textures) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const [{ scene }, map] = await Promise.all([fetchPack(base + 'venue/trees.pack').then(data => new GLTFLoader().parseAsync(data, '')), textures.loadAsync(base + 'street/leaf.webp')]);
  Object.assign(map, { colorSpace: SRGBColorSpace, flipY: false, anisotropy: 4 });
  return { models: scene, map, dispose() { map.dispose(); scene.traverse(({ geometry }) => geometry?.dispose()); } };
}

/**
 * @param {import('three').Scene} scene
 * @param {{hide: string[], at: number[][], height: number}} plan hide 为原有树干、树冠的颜色，at 为树的位置
 */
export function plantTrees(scene, { models, map }, { hide, at, height }) {
  const hidden = [], meshes = [], up = new Vector3(0, 1, 0), place = new Matrix4(), turn = new Quaternion(), size = new Vector3();
  scene.traverse(mesh => {
    if (mesh.isMesh && mesh.visible && hide.includes([mesh.material].flat()[0].color?.getHexString())) hidden.push(mesh);
  });
  for (const mesh of hidden) mesh.visible = false;
  const bark = new MeshStandardMaterial({ color: '#4a3f36', roughness: .95 });
  const leaf = new MeshStandardMaterial({ map, alphaTest: .45, side: DoubleSide, roughness: .8, color: new Color('#a9ad8c') });
  bark.userData.real = leaf.userData.real = true;
  for (const kind of [0, 1]) {
    const spots = at.filter((_, i) => i % 2 === kind);
    models.getObjectByName('tree_' + kind).traverse(part => {
      if (!part.isMesh || !spots.length) return;
      const leafy = part.material.name === 'leaf', mesh = new InstancedMesh(part.geometry, leafy ? leaf : bark, spots.length);
      spots.forEach(([x, z, y = 0], i) => mesh.setMatrixAt(i, place.compose(new Vector3(x, y, z), turn.setFromAxisAngle(up, i * 2.4 + kind), size.setScalar(height * (.92 + i % 3 * .08)))));
      Object.assign(mesh, { name: 'venue-tree', castShadow: true, receiveShadow: true, raycast() {} });
      scene.add(mesh);
      meshes.push(mesh);
    });
  }
  return () => {
    for (const mesh of meshes) { mesh.removeFromParent(); mesh.dispose(); }
    for (const mesh of hidden) mesh.visible = true;
    bark.dispose();
    leaf.dispose();
  };
}
