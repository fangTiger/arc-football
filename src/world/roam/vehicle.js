import { Box3, MeshPhysicalMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fetchPack } from '../unpack.js';

export async function loadRoamVehicle() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.parseAsync(await fetchPack(import.meta.env.BASE_URL + 'assets/roam/roadster-2020.pack'), '');
  const geometries = new Set(), materials = new Set(), textures = new Set(), replacements = new Map();
  let brake = null;

  const paint = new MeshPhysicalMaterial({
    color: '#8d949c', metalness: .31, roughness: .265, clearcoat: 1, clearcoatRoughness: .095,
    emissive: '#aeb6c5', emissiveIntensity: .06,
  });
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      // 低机位用暖金轮廓光强调折边，阴面仍保留深蓝。
      vec3 rimNormal = inverseTransformDirection(normal, viewMatrix);
      float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.4);
      float warmSide = smoothstep(-.8, .65, dot(rimNormal, normalize(vec3(-.55, .42, -.65))));
      float aboveGround = smoothstep(-.68, .28, rimNormal.y);
      outgoingLight += mix(vec3(.055, .085, .14), vec3(.31, .19, .095), warmSide) * rim * aboveGround;
      #include <opaque_fragment>`);
  };
  const glass = new MeshPhysicalMaterial({
    color: '#151e2b', metalness: .48, roughness: .17, clearcoat: .88, clearcoatRoughness: .13,
  });

  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const source = mesh.material, name = source.name;
    geometries.add(mesh.geometry);
    materials.add(source);
    for (const value of Object.values(source)) if (value?.isTexture) textures.add(value);
    // 车窗在夜景用深色反射材质。座舱和座椅留在模型里，漫游只绘制车窗外能看到的部件。
    if (name === 'interior' || name === 'seats') mesh.visible = false;
    if (!replacements.has(source)) {
      let material = source;
      if (name === 'car_main_paint') material = paint;
      else if (/Glass_(Tint_max|mid_tint)/.test(name)) material = glass;
      else if (/headlights|Glass_Clear|rear_lights/.test(name)) {
        material = source.clone();
        material.transmission = 0;
        material.transparent = false;
        material.opacity = 1;
        material.depthWrite = true;
        const rear = name.includes('rear_lights');
        material.color.set(rear ? '#591014' : '#8ea0a8');
        material.emissive.set(rear ? '#ff242d' : '#ffe6c7');
        material.emissiveIntensity = rear ? 2.25 : name === 'Glass_Clear' ? .58 : 2.35;
        if (name === 'Glass_rear_lights_main') brake = material;
      }
      replacements.set(source, material);
      materials.add(material);
    }
    mesh.material = replacements.get(source);
  });

  // 原始车头朝 +Z，与路网驾驶一致。按实车轴向尺寸居中，轮胎底部对齐路面。
  model.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(model);
  const center = bounds.getCenter(new Vector3());
  const scale = 4.72 / (bounds.max.z - bounds.min.z);
  model.scale.multiplyScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.name = 'roam-roadster';

  return {
    model,
    weather(wetness) {
      const wet = Math.max(0, wetness);
      paint.roughness = .265 - .095 * wet;
      paint.clearcoatRoughness = .095 - .052 * wet;
    },
    update(slowing) { if (brake) brake.emissiveIntensity = slowing ? 3.5 : 2.25; },
    dispose() {
      model.removeFromParent();
      const bitmaps = new Set();
      for (const texture of textures) {
        texture.dispose();
        const data = texture.source.data;
        if (typeof data?.close === 'function') bitmaps.add(data);
      }
      for (const bitmap of bitmaps) bitmap.close();
      for (const resource of [...geometries, ...materials]) resource.dispose();
    },
  };
}
