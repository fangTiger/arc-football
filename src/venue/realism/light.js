// 室内灯光：一盏带投影的主光（亮度从原有的均匀环境光里分出）和一张环境反射贴图。
import { Box3, DirectionalLight, PMREMGenerator, Vector3 } from 'three';

const box = new Box3(), size = new Vector3();

/** 贴着地面和齐人高的物件参与投影；天花、灯具、透明件和巨大的外壳不挡光。 */
function markShadows(root, top) {
  const changed = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.name === 'venue-person' || mesh.isSprite) return;
    const material = [mesh.material].flat()[0];
    if (!material?.isMeshStandardMaterial || material.transparent) return;
    let low = true;
    if (!mesh.isInstancedMesh) {
      box.setFromObject(mesh);
      box.getSize(size);
      low = box.max.y < top && size.x * size.z < 150;
    }
    changed.push([mesh, mesh.castShadow, mesh.receiveShadow]);
    if (low && !mesh.isInstancedMesh) mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return () => { for (const [mesh, cast, receive] of changed) { mesh.castShadow = cast; mesh.receiveShadow = receive; } };
}

/**
 * @param {object} look
 * @param {number} look.key 主光亮度
 * @param {number} look.fill 原有环境光保留的比例
 * @param {number} look.ambient 场所自带投影灯时不加主光，只按此比例调原有环境光
 * @param {number} look.reach 主光照到的半径（米）
 * @param {number[]} look.centre 主光中心
 */
export function createLight(scene, renderer, { key = 2.3, tint = '#ffe0bd', fill = .8, ambient = 1, reach = 13, centre = [0, 0, 0], from = [.42, 1, .62], top = 4.6, reflect = .6 }) {
  const undo = [], dimmed = [];
  let hasShadow = false;
  scene.traverse(light => { if (light.isLight && light.castShadow) hasShadow = true; });
  if (key > 0 && !hasShadow) {
    const light = new DirectionalLight(tint, key), middle = new Vector3(...centre);
    light.name = 'venue-key-light';
    light.position.copy(middle).add(new Vector3(...from).normalize().multiplyScalar(30));
    light.target.position.copy(middle);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 4;
    light.shadow.bias = -.0004;
    light.shadow.normalBias = .035;
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
    scene.add(light, light.target);
    undo.push(markShadows(scene, top), () => { light.removeFromParent(); light.target.removeFromParent(); light.dispose(); });
  }
  const share = key > 0 && !hasShadow ? fill : ambient;
  scene.traverse(light => { if (light.name !== 'venue-key-light' && (light.isHemisphereLight || light.isDirectionalLight)) dimmed.push([light, light.intensity]); });
  for (const [light, intensity] of dimmed) light.intensity = intensity * share;
  undo.push(() => { for (const [light, intensity] of dimmed) light.intensity = intensity; });
  if (!scene.environment && reflect > 0) {
    const maker = new PMREMGenerator(renderer), before = scene.environmentIntensity;
    const map = maker.fromScene(scene, .03, .1, 120, { size: 128, position: new Vector3(centre[0], centre[1] + 2.4, centre[2]) });
    maker.dispose();
    scene.environment = map.texture;
    scene.environmentIntensity = reflect;
    undo.push(() => { scene.environment = null; scene.environmentIntensity = before; map.dispose(); });
  }
  return { dispose() { for (const step of undo.reverse()) step(); } };
}
