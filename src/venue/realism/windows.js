// 窗户：原先是纯色发光块。外窗改成透出夜景灯火的玻璃，民居窗改成帘后有灯的样子。
const GLASS = new Set(['52696b', '537378', '374e53', '456b79', 'ae7e4c']);

/** 场所里作玻璃用的材质，按原有发光色识别。 */
export const isGlass = material => Boolean(material?.isMeshStandardMaterial && !material.emissiveMap && material.emissiveIntensity > 0 && GLASS.has(material.emissive.getHexString()));

const VARY = 'varying vec3 vPaneAt, vPaneN, vPaneUnit;\n';
const VERTEX = `#include <project_vertex>
  mat4 paneWorld = modelMatrix;
  #ifdef USE_INSTANCING
    paneWorld = modelMatrix * instanceMatrix;
  #endif
  vPaneAt = (paneWorld * vec4(transformed, 1.)).xyz; vPaneN = mat3(paneWorld) * normal; vPaneUnit = position;`;
const HEAD = VARY + `
  float paneHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  // 窗外的夜景：上深下亮的天色，加上失焦的远处灯火。随视角平移，看起来在窗外很远处
  vec3 paneNight() {
    vec3 look = normalize(vPaneAt - cameraPosition); vec3 n = abs(normalize(vPaneN));
    vec2 at = (n.x > n.z ? vPaneAt.zy : vPaneAt.xy) * .55 + (n.x > n.z ? look.zy : look.xy) * 5.;
    float rise = clamp(vPaneAt.y * .07, 0., 1.);
    vec3 sky = mix(vec3(.075, .070, .085), vec3(.010, .017, .038), rise);
    vec3 glow = vec3(0.);
    // 两层大小不同的光斑，越高越稀
    for (float layer = 0.; layer < 2.; layer++) {
      vec2 grid = at * (2.1 + layer * 2.3) + layer * 17.; vec2 cell = floor(grid), f = fract(grid) - .5;
      float r = paneHash(cell), wide = mix(.10, .30, paneHash(cell + 1.7));
      vec2 off = (vec2(paneHash(cell + 3.1), paneHash(cell + 8.7)) - .5) * (1. - wide * 2.);
      vec3 tint = r > .93 ? vec3(.45, .62, 1.) : r > .86 ? vec3(1., .36, .22) : vec3(1., .64, .30);
      glow += tint * (1. - smoothstep(wide * .45, wide, length(f - off))) * step(.58 + .3 * rise, r) * (.04 + .26 * paneHash(cell + 5.3));
    }
    return sky + glow * (1. - .6 * rise);
  }
  // 帘后的灯：中间亮、四周暗
  float paneLamp() { vec2 p = abs(vPaneUnit.x) > .49 ? vPaneUnit.zy : vPaneUnit.xy; return .22 + 1.15 * exp(-dot(p * vec2(1.5, 1.2), p * vec2(1.5, 1.2)) * 5.); }
`;

/** 改写一种窗户材质，返回还原函数。 */
export function glaze(material) {
  const { onBeforeCompile, customProgramCacheKey, roughness } = material, key = customProgramCacheKey.call(material), basic = material.isMeshBasicMaterial;
  material.userData.real = true;
  if (!basic) material.roughness = .12;
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    shader.vertexShader = VARY + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = HEAD + (basic
      // 民居窗：帘后有灯，十字窗棂
      ? shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 paneBar = abs(vPaneUnit.zy); float paneFrame = step(.47, max(paneBar.x, paneBar.y)) + step(paneBar.x, .025);
        diffuseColor.rgb *= paneLamp() * mix(.75 + .25 * sin(vPaneUnit.z * 46.), .12, min(1., paneFrame));`)
      : shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        diffuseColor.rgb *= .12; totalEmissiveRadiance = paneNight();`));
  };
  material.customProgramCacheKey = () => key + 'venue-pane-1';
  material.needsUpdate = true;
  return () => {
    Object.assign(material, { onBeforeCompile, customProgramCacheKey, roughness });
    delete material.userData.real;
    material.needsUpdate = true;
  };
}
