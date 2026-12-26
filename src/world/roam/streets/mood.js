// 街景氛围：车在街区里时压暗天空、加贴地暖雾，并让车漆和玻璃映出这条街。离开或升空后逐渐还原。
import {
  AdditiveBlending, BoxGeometry, Color, CubeCamera, CylinderGeometry, DoubleSide, HalfFloatType, Mesh, PMREMGenerator,
  Scene, ShaderMaterial, WebGLCubeRenderTarget,
} from 'three';
import { fogDensity, lightPoints } from '../../atmos.js';
import { FACADE_U } from '../../facade.js';
import { BASE } from './placement.js';

// 数值取自样景：近地暖褐，高处深蓝。
const DUSK = { hor: [.098, .060, .062], mid: [.026, .025, .048], top: [.005, .007, .017], warm: [.16, .085, .055] };
// 玻璃幕墙反射的天空：原值偏蓝，街区里换成近黑的夜空和暖色地平线
const GLASS = { uSkyAmb: [.075, .072, .085], uSkyHor: [.085, .062, .055], uSkyTop: [.010, .012, .022] };
const FOG = new Color(.066, .050, .066), FOG_AMOUNT = .0036;
const smooth = (value, from, to) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * 环境图的清洗罩：去掉坏值并封顶。主画面有同样的处理，环境图若不做，
 * 几个极亮的像素经过预模糊会把整条街照白，直到退出漫游。
 */
const PEAK = 48;
function cleanBox(texture) {
  const scene = new Scene(), material = new ShaderMaterial({
    side: DoubleSide, depthTest: false, depthWrite: false, uniforms: { tCube: { value: texture } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); }',
    fragmentShader: `uniform samplerCube tCube; varying vec3 vDir;
      float clean(float v) { return v == v ? clamp(v, 0., ${PEAK.toFixed(1)}) : 0.; }
      void main() { vec3 c = textureCube(tCube, vDir).rgb; gl_FragColor = vec4(clean(c.r), clean(c.g), clean(c.b), 1.); }`,
  }), box = new Mesh(new BoxGeometry(10, 10, 10), material);
  box.frustumCulled = false;
  scene.add(box);
  return { scene, dispose() { box.geometry.dispose(); material.dispose(); } };
}

export function createMood(scene, area) {
  const sky = scene.getObjectByName('city-sky'), lights = [];
  scene.traverse(object => { if (object.isHemisphereLight) lights.push(object); });
  const dusk = Object.fromEntries(Object.entries(DUSK).map(([name, value]) => [name, new Color(...value)]));
  const glass = Object.entries(GLASS).map(([name, value]) => [FACADE_U[name], new Color(...value)]);
  let environment = null, undo = null, amount = 0, coats;

  /** 返回当前位置的氛围强度：街区内贴地为 1，离开街区或升到高空为 0。 */
  function strength({ x, y, z }) {
    return (1 - smooth(Math.hypot(x - area.x, z - area.z), area.r - 20, area.r + 130)) * (1 - smooth(y, 34, 130));
  }
  /** 座驾的车漆和车窗：在街区里改为金属漆，映出两侧的灯和招牌。 */
  function polish(on) {
    if (!coats) {
      const car = scene.getObjectByName('roam-car');
      if (!car) return;
      const found = new Set();
      car.traverse(({ material }) => { if (material?.clearcoat > .5) found.add(material); });
      coats = [...found].map(material => ({ material, metalness: material.metalness, glow: material.emissiveIntensity, on: false }));
    }
    for (const coat of coats) {
      if (coat.on === on) continue;
      const { material } = coat;
      coat.on = on;
      material.envMap = on ? environment.texture : null;
      material.envMapIntensity = on ? 1.25 : 1;
      material.metalness = on ? Math.max(.72, coat.metalness) : coat.metalness;
      material.emissiveIntensity = on ? .015 : coat.glow;
    }
  }
  function leave() {
    undo?.();
    undo = null;
  }
  // 只在绘制期间改动，画完立即还原，天气和总览读到的始终是原值。
  function enter(position) {
    leave();
    amount = strength(position);
    if (environment) polish(amount > .5);
    if (amount < .002) return;
    const saved = { fog: scene.fog.density, height: fogDensity.value, tint: scene.fog.color.clone(),
      environment: scene.environment, power: scene.environmentIntensity, lights: lights.map(light => light.intensity) };
    const colors = Object.keys(dusk).map(name => [sky.material.uniforms[name].value, sky.material.uniforms[name].value.clone(), dusk[name]]);
    for (const [uniform, target] of glass) colors.push([uniform.value, uniform.value.clone(), target]);
    const extra = FOG_AMOUNT * amount * amount;
    scene.fog.density += extra;
    fogDensity.value += extra;
    scene.fog.color.lerp(FOG, amount);
    for (const [color, , target] of colors) color.lerp(target, amount);
    lights.forEach(light => { light.intensity *= 1 - .6 * amount; });
    if (environment && amount > .5) {
      scene.environment = environment.texture;
      scene.environmentIntensity = .3;
    }
    undo = () => {
      scene.fog.density = saved.fog;
      fogDensity.value = saved.height;
      scene.fog.color.copy(saved.tint);
      for (const [color, original] of colors) color.copy(original);
      lights.forEach((light, i) => { light.intensity = saved.lights[i]; });
      scene.environment = saved.environment;
      scene.environmentIntensity = saved.power;
    };
  }
  return {
    enter, leave,
    amount: () => amount,
    /** 让材质映出街区里的灯和招牌。 */
    dress(material) { material.envMap = environment.texture; },
    /** 在街心拍一张环境图。边长与城市夜空环境图一致，换用时不必重新编译材质。 */
    capture(renderer, [x, y, z]) {
      const [raw, target] = [0, 1].map(() => new WebGLCubeRenderTarget(128, { type: HalfFloatType }));
      const camera = new CubeCamera(.3, 1400, raw), washer = new CubeCamera(.1, 100, target), wash = cleanBox(raw.texture);
      const filter = new PMREMGenerator(renderer);
      camera.position.set(x, y, z);
      camera.updateMatrixWorld();
      try {
        camera.update(renderer, scene);
        washer.update(renderer, wash.scene);
        environment = filter.fromCubemap(target.texture);
      } finally {
        filter.dispose();
        wash.dispose();
        raw.dispose();
        target.dispose();
      }
    },
    dispose() {
      leave();
      if (coats) polish(false); // 降档收起街景时座驾还在，车漆要还原
      environment?.dispose();
    },
  };
}

/** 路灯的光晕和光锥，外加霓虹竖招的辉光。 */
export function streetGlow(lamps, neon) {
  const data = [], color = new Color();
  // 每盏灯两层：小而亮的核心，外加大而淡的雾晕
  for (const { x, z, yaw } of lamps) for (const [power, size] of [[.42, 3.2], [.17, 10]]) {
    data.push(x + Math.sin(yaw) * 2.65, BASE + 8.7, z + Math.cos(yaw) * 2.65, power, power * .6, power * .28, size);
  }
  for (const { x, y, z, hue } of neon) {
    color.set(hue).multiplyScalar(.1);
    data.push(x, y, z, color.r, color.g, color.b, 11);
  }
  const halo = lightPoints(data, { minPx: .6, maxPx: 420 });
  const cone = new CylinderGeometry(.3, 4.8, 8.6, 24, 1, true).translate(0, -4.3, 0), shaft = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: `varying float vDown, vFace, vFar;
      void main() {
        vec4 eye = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
        vDown = uv.y; vFace = abs(dot(normalize(normalMatrix * normal), normalize(-eye.xyz))); vFar = -eye.z;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `varying float vDown, vFace, vFar;
      void main() { gl_FragColor = vec4(vec3(1., .66, .36) * .05 * pow(clamp(vDown, 0., 1.), 2.2) * pow(clamp(vFace, 0., 1.), 1.6) * smoothstep(1., 9., vFar) * exp(-vFar * .008), 1.); }`,
  });
  return { halo, cone, shaft };
}
