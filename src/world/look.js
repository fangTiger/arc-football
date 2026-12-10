import * as THREE from 'three';
import { rng } from './kit.js';
import { SKY } from './atmos.js';

export const CITY_FOG_SCALE = .94;

// 体育场、金融核心、港边、对岸的灯光共同决定街道与窗灯的亮度。
const districts = [
  { center: [0, 0], radius: [470, 410], level: .78 },
  { center: [-940, -430], radius: [700, 420], level: 1 },
  { center: [730, -840], radius: [1050, 280], level: .77 },
  { center: [-260, -3200], radius: [1550, 580], level: .70 },
];

const closeLights = [
  [0, 215, 0, 760, 70, 1],
  [-940, 375, -430, 990, 96, 1],
];
const overviewLights = [
  [0, 71, 0, 670, 290, 1],
  [-890, 170, -385, 1080, 460, .61],
  [810, 35, -875, 1250, 320, .66],
  [-253, 63, -1512, 645, 385, .55],
];

const regionShader = `
  float lookZone(vec2 p, vec2 center, vec2 radius, float weight) {
    vec2 q = (p - center) / radius;
    return weight * exp(-dot(q, q) * 1.45);
  }
  float lookLevel(vec2 p, vec3 levels) {
    float mainLight = max(
      ${districts.slice(0, 2).map(({ center, radius, level }) => `lookZone(p, vec2(${center.join(', ')}), vec2(${radius.join(', ')}), ${level.toFixed(2)})`).join(', ')});
    float rimLight = max(
      ${districts.slice(2).map(({ center, radius, level }) => `lookZone(p, vec2(${center.join(', ')}), vec2(${radius.join(', ')}), ${level.toFixed(2)})`).join(', ')});
    float core = 1. - smoothstep(.35, 1.25, length(p / vec2(2450., 1800.)));
    return mix(mix(levels.x, levels.y, core), levels.z, max(mainLight, rimLight));
  }
`;
const color = hex => new THREE.Color(hex);
const luma = 'vec3(.2126, .7152, .0722)';
// 按世界高度渐入，低空保留街区与海面的近景光照。
const overviewShader = `
  float overviewLight() { return smoothstep(630., 1430., cameraPosition.y); }
`;
const shadowShader = `
  uniform vec3 uShadowChroma;
  vec3 cleanShadow(vec3 base, float mask) {
    float brightness = dot(base, ${luma});
    vec3 cool = base * uShadowChroma;
    cool *= brightness / max(dot(cool, ${luma}), 1e-5);
    return mix(base, cool, mask * (1. - smoothstep(.022, .095, brightness)));
  }
`;

function nightEnvironment(renderer) {
  const width = 512, height = 256;
  const data = new Float32Array(width * height * 4);
  const { top, mid, hor, warm } = SKY;
  const zenith = color(top), blue = color(mid), horizon = color(hor), band = color(warm);
  const below = color(SKY.water).multiplyScalar(.35), sample = new THREE.Color();
  for (let y = 0; y < height; y++) {
    const elevation = (y / (height - 1) - .5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const azimuth = x / width * Math.PI * 2;
      const city = .46 + .36 * Math.cos(azimuth + 1.3) + .13 * Math.cos(azimuth * 3 - .7);
      sample.copy(horizon).lerp(blue, THREE.MathUtils.smoothstep(elevation, 0, .46))
        .lerp(zenith, THREE.MathUtils.smoothstep(elevation, .24, 1.32))
        .lerp(below, THREE.MathUtils.smoothstep(-elevation, 0, .48));
      sample.multiplyScalar(1.8);
      const glow = Math.exp(-((elevation + .025) ** 2) / .009) * city;
      const i = (y * width + x) * 4;
      data.set([sample.r + band.r * glow, sample.g + band.g * glow, sample.b + band.b * glow, 1], i);
    }
  }
  const random = rng(850), lamp = color('#ffd5a0');
  for (let i = 0; i < 450; i++) {
    const x = Math.floor(random() * width), y = Math.floor(height * (.44 + random() * .064));
    const power = .25 + random() ** 3 * 5;
    const p = (y * width + x) * 4;
    data[p] += lamp.r * power;
    data[p + 1] += lamp.g * power;
    data[p + 2] += lamp.b * power;
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(texture);
  } finally {
    pmrem.dispose();
    texture.dispose();
  }
}

// 四个面对镜头的高斯散射区合成一次绘制，使用场景深度遮挡。
function districtAir(scene, lights, tint, strength, overview = false) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const atlas = [], amounts = [];
  for (const [x, y, z, width, thickness, amount] of lights) {
    atlas.push(x, y, z, width);
    amounts.push(thickness, amount);
  }
  geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(atlas), 4));
  geometry.setAttribute('aAir', new THREE.InstancedBufferAttribute(new Float32Array(amounts), 2));
  const material = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { tint: { value: color(tint).multiplyScalar(strength) } },
    vertexShader: `attribute vec4 aCenter; attribute vec2 aAir;
      ${overview ? overviewShader : ''}
      varying vec2 vAir; varying float vWeight;
      void main() {
        vec4 center = viewMatrix * vec4(aCenter.xyz, 1.);
        float distance = -center.z;
        vWeight = aAir.y * smoothstep(260., 950., distance)${overview ? ' * overviewLight()' : ''};
        center.xy += position.xy * vec2(aCenter.w, aAir.x);
        vAir = position.xy * 2.;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `uniform vec3 tint; varying vec2 vAir; varying float vWeight;
      void main() {
        float r = dot(vAir, vAir);
        float opacity = exp(-r * 3.8) * (1. - smoothstep(.48, 1., r));
        gl_FragColor = vec4(tint, opacity * vWeight);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, lights.length);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
  return mesh;
}

export function installCityLook(renderer, scene, { low, surroundings, sky, haze, dome, ground, road, lamps, water }) {
  const air = low ? [] : [
    districtAir(scene, closeLights, '#91aed7', .008),
    districtAir(scene, overviewLights, '#ffc68d', .072, true),
  ];
  for (const mesh of air) mesh.visible = false;

  // 灯室借用地图场景时，恢复借景原有光照及材质。
  const active = { value: 0 };
  const uniforms = {
    uLook: active,
    uShadowChroma: { value: new THREE.Vector3(.74, 1.015, 1.39) },
    uWindowLevels: { value: new THREE.Vector3(.98, 1.02, 1.14) },
    uStreetLevels: { value: new THREE.Vector3(1, 1.06, 1.14) },
  };
  function patch(material, edit, variant = '') {
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      edit(shader);
    };
    material.customProgramCacheKey = () => key + ':city-look' + variant;
  }

  patch(sky.material, shader => {
    shader.fragmentShader = `uniform float uLook;
      ${overviewShader}
    ` + shader.fragmentShader.replace('gl_FragColor = vec4(c, 1.);', `
      float horizon = exp(-pow((h + .085) / .106, 2.));
      float citySide = .45 + .55 * smoothstep(.22, .96, dot(normalize(vp.xz + 1e-5), vec2(-.45, -.893)));
      c += vec3(.105, .039, .014) * horizon * citySide * uLook * overviewLight();
      gl_FragColor = vec4(c, 1.);`);
  });
  patch(road, shader => {
    shader.vertexShader = 'attribute float aRoadClass; varying float vRoadClass;\n' +
      shader.vertexShader.replace('vUV = aUV;', 'vUV = aUV; vRoadClass = aRoadClass;');
    shader.fragmentShader = `uniform float uLook;
      varying float vRoadClass;
      ${overviewShader}
      ${regionShader}
    ` + shader.fragmentShader.replace('gl_FragColor = vec4(c * vD, 1.);', `
      float lift = uLook * overviewLight();
      if (lift > 0.) {
        float tier = lookLevel(vW.xz, vec3(.55, .84, 1.2));
        float artery = 1. - step(.5, vRoadClass);
        float major = 1. - step(1.5, vRoadClass);
        float secondary = 1. - step(2.5, vRoadClass);
        float bank = 1. - smoothstep(.58, 1., av);
        float falloff = exp(-2.8 * av * av) * bank;
        float rhythm = .87 + .09 * cos(vUV.x * .049) + .04 * cos(vUV.x * .157);
        vec3 gold = vec3(1., .48, .18);
        float band = .004 + .061 * secondary + .070 * major + .095 * artery;
        float lampRetention = mix(.30, .71, min(1., tier * .77)) + .28 * major + .10 * (secondary - major);
        vec3 wash = gold * (band * falloff + .021 * artery * bank) * rhythm * tier;
        c = mix(c, c * lampRetention + wash * (1. - ao * .54), lift);
      }
      gl_FragColor = vec4(c * vD, 1.);`);
  });

  const reflective = new Map();
  const facades = new Set();
  for (const root of surroundings) root.traverse(object => {
    for (const material of [].concat(object.material ?? [])) {
      if (!material.isMeshStandardMaterial || reflective.has(material) || facades.has(material)) continue;
      const isWater = material === water;
      const isFacade = material.userData.cityFacade;
      const farFacade = Boolean(material.defines?.HARBOUR_WINDOWS);
      const neutralBlock = material.userData.streetBlock;
      const streetRoof = material.userData.streetRoof;
      const neutralRoof = neutralBlock ? 'vNl.y > .5' : 'vNl.y > .5 && (vInf.x != 1. || vInf.y != 1.)';
      if (!low && !farFacade && !neutralBlock && (isWater || isFacade || material.metalness >= .24)) {
        reflective.set(material, {
          map: material.envMap, intensity: material.envMapIntensity, roughness: material.roughness,
          normalScale: isWater ? material.normalScale.clone() : null,
          strength: isWater ? .52 : isFacade ? 1.06 : .72,
        });
      }
      if (!isFacade) continue;
      facades.add(material);
      const accent = material.userData.facadeAccent;
      patch(material, shader => {
        if (accent) shader.uniforms.uFacadeAccent = { value: color(accent).multiplyScalar(.52) };
        shader.fragmentShader = `uniform float uLook; uniform vec3 uWindowLevels;
          ${accent ? 'uniform vec3 uFacadeAccent;' : ''}
          ${regionShader}
          ${shadowShader}
          ${overviewShader}
        ` + shader.fragmentShader.replace('mix(avgE, litE + mechE, sRow) * uGlow * 1.05', farFacade ?
          'mix(avgE, litE + mechE, sRow) * uGlow * 1.05' : `
            mix(avgE, litE + mechE, sRow) * uGlow * (1.05 +
              vec3(1.55, 1.05, .58) * uLook * overviewLight() * lookZone(vWP.xz, vec2(-900., -430.), vec2(640., 450.), 1.))
          `).replace('#include <lights_physical_fragment>', `
            if (uLook > .5) {
              ${accent ? `vec3 facadeFootprint = fwidth(vLoc);
              if (abs(vNl.y) < .5) {
                // 窄灯带嵌在幕墙竖梃上，次像素处按覆盖面积衰减。
                bool front = abs(vNl.z) > .58;
                float along = front ? vLoc.x - .5 * vSz.x : vLoc.z - .5 * vSz.z;
                float edge = min(abs(along - 5.0), abs(along + 5.0));
                float aa = max(.2, (front ? facadeFootprint.x : facadeFootprint.z) * .55);
                float strip = clamp((1.2 - edge) / aa + .5, 0., 1.) * min(1., 2.4 / (aa * 2.));
                float ends = box1(4., vSz.y - 4., vLoc.y, max(1., facadeFootprint.y));
                totalEmissiveRadiance += uFacadeAccent * strip * ends;
              }` : ''}
              float lit = smoothstep(.025, .12, dot(totalEmissiveRadiance, ${luma}));
              totalEmissiveRadiance *= mix(1., lookLevel(vWP.xz, uWindowLevels), lit);
              ${farFacade ? '' : `
                float lift = overviewLight();
                float window = smoothstep(.004, .06, dot(totalEmissiveRadiance, ${luma}));
                totalEmissiveRadiance *= mix(1., lookLevel(vWP.xz, vec3(.48, .83, 1.24)), lift * window * (1. - step(.5, vNl.y)));
                ${neutralBlock ? '' : `if (lift > 0. && vNl.y > .5 && vInf.x != 5. ${streetRoof ? `&& !(${neutralRoof})` : ''}) {
                  vec2 inset = min(vLoc.xz, vSz.xz - vLoc.xz);
                  float edge = min(inset.x, inset.y);
                  float aa = max(fwidth(edge), .25);
                  float rim = 1. - smoothstep(.28, .76 + aa, max(edge, 0.));
                  rim *= min(1., 1.25 / aa);
                  float skySide = .62 + .38 * smoothstep(-.8, .8, (vLoc.z - vSz.z * .5) / max(vSz.z * .5, 1.));
                  float edgeLight = lookLevel(vWP.xz, vec3(.66, .86, 1.1));
                  totalEmissiveRadiance += vec3(.022, .036, .066) * rim * lift * skySide * edgeLight;
                }`}
              `}
            }
            #include <lights_physical_fragment>`);
        if (streetRoof) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          if (uLook > .5 && ${neutralRoof}) {
            vec2 inset = min(vLoc.xz, vSz.xz - vLoc.xz);
            float edge = min(inset.x, inset.y);
            float footprint = max(fwidth(vLoc.x), fwidth(vLoc.z));
            float detail = ${low ? '.65' : '1.'} * (1. - smoothstep(1., 7., footprint));
            float parapet = (1. - smoothstep(.55, 1.1 + footprint, edge)) * detail;
            float shadow = box1(1.15, 2.8, edge, max(.1, footprint)) * detail;
            float panel = step(.48, hh(floor(vLoc.xz / 8.) + vSeed)) * detail;
            outgoingLight = vec3(.009, .0071, .0055) * (.86 + .30 * parapet - .23 * shadow + .16 * panel);
          }
          #include <opaque_fragment>`);
        if (!neutralBlock) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          if (uLook > .5 ${streetRoof ? `&& !(${neutralRoof})` : ''}) outgoingLight = cleanShadow(outgoingLight, ${farFacade ? '.55' : '1.'});
          #include <opaque_fragment>`);
      }, streetRoof ? `:${neutralBlock ? 'street-block' : 'street-tower'}:${low}` : accent ? ':accent' : '');
    }
  });

  const reflectionsOn = { value: 0 };
  if (!low) patch(water, shader => {
    shader.uniforms.uNightReflection = reflectionsOn;
    shader.fragmentShader = 'uniform float uNightReflection;\n' + shader.fragmentShader
      .replace('reflectedLight.indirectSpecular *= .08;', 'reflectedLight.indirectSpecular *= mix(.08, .42, uNightReflection);');
  });

  const traffic = scene.getObjectByName('ambient-traffic-lights').material;
  patch(traffic, shader => {
    shader.vertexShader = 'uniform float uLook;\n' + shader.vertexShader
      .replace('vReflection = reflection ? 1. : 0.;', `
        vReflection = reflection ? 1. : 0.;
        vEmissive *= mix(1., .60 * (front ? 1. : .60), uLook * far);
        radius *= mix(1., front ? .88 : .63, uLook * far);
      `);
  });
  for (const object of lamps) {
    patch(object.material, shader => {
      shader.vertexShader = `uniform float uLook; uniform vec3 uStreetLevels;
        ${regionShader}
        ${overviewShader}
      ` + shader.vertexShader.replace('vec3 c = color * a * T;', `
        vec3 c = color * a * T;
        if (uLook > .5) {
          c *= mix(1., lookLevel(position.xz, vec3(.69, .94, 1.16)), overviewLight());
          c *= lookLevel(position.xz, uStreetLevels);
        }`);
    });
  }
  patch(ground, shader => {
    shader.fragmentShader = `uniform float uLook;
      ${shadowShader}
      ${overviewShader}
      ${regionShader}
    ` + shader.fragmentShader.replace('col += vec3(.017, .0105, .006) * spill',
      'col += cleanShadow(vec3(.017, .0105, .006), uLook * .82) * spill')
      .replace('gl_FragColor = vec4(col, 1.);', `
        col *= mix(1., lookLevel(vW.xz, vec3(.66, .83, 1.)), uLook * overviewLight());
        gl_FragColor = vec4(col, 1.);`);
  });

  let effects = !low, environment;
  function syncEffects() {
    const enabled = effects && Boolean(active.value);
    for (const mesh of air) mesh.visible = enabled;
    if (Boolean(reflectionsOn.value) === enabled) return;
    if (enabled) environment ??= nightEnvironment(renderer);
    reflectionsOn.value = Number(enabled);
    for (const [material, base] of reflective) {
      material.envMap = enabled ? environment.texture : base.map;
      material.envMapIntensity = enabled ? base.strength : base.intensity;
      material.roughness = enabled && material.userData.cityFacade ? Math.min(.43, base.roughness) : base.roughness;
      if (base.normalScale) {
        if (enabled) material.normalScale.setScalar(.21);
        else material.normalScale.copy(base.normalScale);
      }
      material.needsUpdate = true;
    }
  }

  function setEnabled(enabled) {
    if (Boolean(active.value) === enabled) return;
    active.value = Number(enabled);
    dome.visible = haze.visible = !enabled;
    syncEffects();
  }

  return {
    setEnabled,
    disableEffects() {
      effects = false;
      syncEffects();
    },
    dispose() {
      setEnabled(false);
      environment?.dispose();
    },
  };
}
