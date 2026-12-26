import { RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2 } from 'three';

const SURFACE_HOOK = '// ROAM_ROAD_SURFACE';

const wetSurface = road => `
  ${road?.head ?? ''}
  uniform sampler2D uR4Asphalt, uR4AsphaltNormal, uR4AsphaltRough;
  uniform sampler2D uRoamMirror;
  uniform mat4 uRoamMirrorMatrix;
  uniform float uRoamMirrorReady, uRoamMirrorHeight, uRoamMirrorMood;
  uniform vec2 uR4RoadCenter, uR4Forward;

  vec3 roamLampSpill(vec2 p) {
    vec2 delta = p - uR4RoadCenter;
    float along = dot(delta, uR4Forward);
    float lateral = abs(dot(delta, vec2(uR4Forward.y, -uR4Forward.x))) - .78;
    vec2 tail = vec2((along + 4.1) / 1.7, lateral / .46);
    vec2 front = vec2((along - 9.4) / 8.5, lateral / 1.12);
    return vec3(.062, .009, .005) * exp(-dot(tail, tail)) * (1. - smoothstep(-2.95, -1.9, along))
      + vec3(.127, .094, .059) * exp(-dot(front, front)) * smoothstep(1.7, 3.2, along);
  }

  vec3 roamWetSurface(vec3 cityColor, vec3 worldPoint, vec3 pool) {
    vec2 p = worldPoint.xz;
    float range = length(p - uR4RoadCenter);
    if (range >= 188.) return cityColor;
    vec2 asphaltUv = vec2(p.x, -p.y) / 5.2;
    vec3 albedo = texture2D(uR4Asphalt, asphaltUv).rgb;
    float roughness = texture2D(uR4AsphaltRough, asphaltUv).g;
    vec2 ripple = texture2D(uR4AsphaltNormal, asphaltUv).xy * 2. - 1.;
    vec2 wetUv = p * .046;
    float water = .48 + .19 * sin(wetUv.x + wetUv.y * .72) + .17 * sin(wetUv.y * 1.27 - wetUv.x * .8);
    float wet = smoothstep(.23, .76, water);
    float grit = 1. - smoothstep(.48, 1.7, max(fwidth(p.x), fwidth(p.y)));
    vec3 paved = cityColor * mix(.56, .73, roughness) + albedo * (vec3(.27, .31, .37) + 1.12 * pool);
    ${road?.light ?? ''}
    paved += roamLampSpill(p) * (.35 + 5.5 * albedo.g)${road ? ' * vec3(1., .12, .12)' : ''};
    if (uRoamMirrorReady > .5 && range < 91. && abs(worldPoint.y - uRoamMirrorHeight) < .32) {
      // 用同一次镜像渲染的投影矩阵。仅在基准路面取样，避免跨层路段串色。
      vec4 projected = uRoamMirrorMatrix * vec4(worldPoint.x, uRoamMirrorHeight, worldPoint.z, 1.);
      if (projected.w > .01) {
        vec2 uv = projected.xy / projected.w;
        uv += ripple * (.002 + roughness * .0022) * grit;
        vec2 limits = min(uv, 1. - uv);
        float edge = smoothstep(.012, .082, min(limits.x, limits.y));
        if (edge > 0.) {
          ${road?.mirror ?? 'vec3 mirror = texture2D(uRoamMirror, uv).rgb;'}
          float grazing = 1. - abs(normalize(cameraPosition - worldPoint).y);
          float fresnel = mix(.33, .81, pow(grazing, 3.));
          float amount = edge * (1. - smoothstep(50., 91., range)) * mix(.31, .92, wet)
            * mix(.98, .56, roughness) * fresnel * uRoamMirrorMood;
          paved += min(mirror, vec3(2.1)) * amount;
        }
      }
    }
    return mix(cityColor, paved, 1. - smoothstep(104., 188., range));
  }
`;

export async function loadRoamAsphalt() {
  const loader = new TextureLoader();
  const base = import.meta.env?.BASE_URL ?? './';
  const settled = await Promise.allSettled(['diff', 'nor', 'rough'].map(kind =>
    loader.loadAsync(base + 'assets/roam/asphalt_02_' + kind + '.webp')));
  const failed = settled.find(item => item.status === 'rejected');
  if (failed) {
    for (const item of settled) if (item.status === 'fulfilled') item.value.dispose();
    throw failed.reason;
  }
  const [map, normalMap, roughnessMap] = settled.map(item => item.value);
  map.colorSpace = SRGBColorSpace;
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 4;
  }

  const point = new Vector2(), forward = new Vector2();
  let restore;
  return {
    mount(roadMesh, mirror, streets) {
      const material = roadMesh.material;
      const prepare = material.onBeforeCompile, cacheKey = material.customProgramCacheKey;
      const priorKey = cacheKey.call(material);
      const uniforms = {
        uR4Asphalt: { value: map }, uR4AsphaltNormal: { value: normalMap }, uR4AsphaltRough: { value: roughnessMap },
        uR4RoadCenter: { value: point }, uR4Forward: { value: forward }, ...mirror, ...streets?.uniforms,
      };
      material.onBeforeCompile = function(shader, renderer) {
        prepare.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = wetSurface(streets?.road) + shader.fragmentShader.replace(SURFACE_HOOK,
          (streets?.road.mask ?? '') + 'if (deck < .5 && surface > .02) c = mix(c, roamWetSurface(c, vW, pool), surface);');
        if (streets) shader.fragmentShader = shader.fragmentShader.replace('gl_FragColor = vec4(c * vD, 1.);', () => streets.road.fog);
      };
      material.customProgramCacheKey = () => priorKey + ':roam-wet-r12' + (streets ? '-streets' : '');
      material.needsUpdate = true;
      restore = () => {
        material.onBeforeCompile = prepare;
        material.customProgramCacheKey = cacheKey;
        material.needsUpdate = true;
      };
    },
    update(position, heading) {
      point.set(...position);
      forward.set(Math.sin(heading), Math.cos(heading));
    },
    dispose() {
      restore?.();
      restore = null;
      for (const texture of [map, normalMap, roughnessMap]) texture.dispose();
    },
  };
}
