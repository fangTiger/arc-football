// 城市表面：在原材质的最终着色处叠加受光的墙面、屋顶、地面和路面。强度为 0 时输出与原画面一致。
import { LAMP_U } from '../facade.js';
import { NIGHT_GLSL } from '../night-windows.js';
import { GLOW_GLSL } from './glow.js';
import { SKY_GLSL } from './sky.js';
import { PAINT_GLSL, WALL_GLSL } from './walls.js';

export const ANCHORS = {
  surface: '#include <opaque_fragment>', ground: 'gl_FragColor = vec4(col, 1.);', road: 'gl_FragColor = vec4(c * vD, 1.);',
  site: 'gl_FragColor = vec4((tint + wash * (.58 + tint * 2.)) * vFog, 1.);',
  sky: 'c *= 1. + uSkyMood * .88;',
  panes: 'if (st == 2 || st == 4) {',
};

const RIVER = 0x03050a, LEAF = 0x274632; // 以底色认出河面和树冠材质
const HEAD = `uniform float uSkyline; ${GLOW_GLSL}
  float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float skyNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1., 0.)), f.x), mix(skyHash(i + vec2(0., 1.)), skyHash(i + 1.), f.x), f.y); }
`;

// 灯图压缩：抬起小街的弱灯，收住主干道的强灯
const LIFT = `vec3 lampLift(vec3 p) { return p * (.78 / (max(p.r, max(p.g, p.b)) + .115)); }
`;

const FACADE = `
  if (max(uSkyline, uNightFar) > .001) {
    vec3 upN = normalize((vec4(normalize(normal), 0.) * viewMatrix).xyz);
    vec3 wide = glowAt(vWP.xz, 3.), street = glowAt(vWP.xz + upN.xz * 24., .6);
    float pickA = skyHash(vec2(vSeed * 917., 3.1)), pickB = skyHash(vec2(vSeed * 531., 8.7));
    vec3 moon = vec3(.020, .030, .056) * (.55 + .45 * max(0., dot(upN, normalize(vec3(-.45, .75, -.5)))));
    vec3 lit; vec4 shop = vec4(1., 1., 1., 0.); float shopAt = 0.;
    if (upN.y > .5) {
      vec3 base = pickA < .38 ? vec3(.30, .285, .27) : pickA < .66 ? vec3(.15, .155, .17) : pickA < .84 ? vec3(.34, .27, .22) : vec3(.20, .235, .25);
      vec2 q = vLoc.xz, room = min(q, vSz.xz - q);
      float edge = min(room.x, room.y), px = max(fwidth(q.x), fwidth(q.y));
      float fine = 1. - smoothstep(1.2, 5., px);
      vec2 slab = floor(q / 7.);
      float patchy = .78 + .44 * skyNoise(q * .11 + vSeed * 50.) + (skyHash(slab + vSeed * 9.) - .5) * .22 * fine;
      float wall = 1. - smoothstep(.5, .9 + px, edge), gutter = smoothstep(.7, 1.1, edge) * (1. - smoothstep(1.2, 3.4 + px, edge));
      lit = base * patchy * (moon * 2.1 + wide * .026 + street * .030);
      lit *= 1. + .9 * wall - .38 * gutter * fine;
      // 少数屋顶有露台灯或泳池
      if (pickB > .90 && vWP.y < 60.) {
        vec2 c = abs(q - vSz.xz * vec2(.34, .5)) - min(vSz.xz * .16, vec2(6., 4.));
        float pool = 1. - smoothstep(0., .5 + px, max(c.x, c.y));
        float halo = exp(-max(0., max(c.x, c.y)) * .35);
        lit += pickB > .965 ? vec3(.02, .30, .36) * pool + vec3(.004, .05, .06) * halo : vec3(.16, .085, .035) * halo;
      }
    } else {
      bool glassy = vInf.x == 1. || vInf.x == 6.;
      vec3 base = wallPaint(pickA, glassy);
      float low = exp(-vWP.y / 20.), mid = exp(-vWP.y / 130.);
      // 墙脚由街灯打亮，往上过渡到整片街区的漫射光
      vec3 bounce = lampLift(lampAt(vWP.xz + upN.xz * 4.)) * (.62 * exp(-vWP.y / 9.)) + street * (.10 * low + .020) + wide * (.030 * mid + .006);
      float px = max(length(fwidth(vLoc.xz)), fwidth(vLoc.y));
      // 朝向不同，明暗不同，楼的体积才分得出来
      vec3 light = (bounce + moon * (glassy ? 1.5 : 1.05)) * mix(.66, 1.22, .5 + .5 * dot(upN.xz, vec2(.36, .93)));
      if (glassy || vInf.x > 9.5 || abs(vInf.x - 5.) < .5 || abs(vInf.x - 7.) < .5) lit = base * (1. - .16 * (1. - smoothstep(.12, .24, abs(fract(vLoc.y / 3.6) - .5))) * (1. - smoothstep(.7, 1.8, px))) * light;
      else {
        bool front = abs(vNl.z) > abs(vNl.x);
        float run = front ? vLoc.x : vLoc.z, wide_ = front ? vSz.x : vSz.z;
        vec4 detail = wallDetail(vec2((front ? vLoc.x : vLoc.z + 200.) + 64., vLoc.y + vInf.z - ROW_SHIFT), vec2(front ? fwidth(vLoc.x) : fwidth(vLoc.z), fwidth(vLoc.y)), min(run, wide_ - run), vSz.y - vLoc.y, vSeed);
        float skim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 3.);
        if (vInf.z < .5 && vLoc.y < 5. && px < 1.6) {
          vec2 run2 = normalize(vec2(-vNl.z, vNl.x) + 1e-5);
          shop = shopFront(vec2(dot(vLoc.xz, run2) + 4096., vLoc.y), vec2(front ? fwidth(vLoc.x) : fwidth(vLoc.z), fwidth(vLoc.y)), 5. + 3. * hh(vec2(vSeed, 9.)), vSeed);
          shopAt = (1. - smoothstep(4.5, 4.8, vLoc.y)) * (1. - smoothstep(.9, 1.6, px));
          detail.rgb *= mix(1., .62, shopAt * step(vLoc.y, 3.4));
        }
        lit = mix(base * detail.rgb * light, vec3(.010, .013, .021) * (1. + 3. * skim) + light * .035, detail.a);
      }
      if (glassy) lit += wide * .006 * mid;
    }
    float lum = dot(outgoingLight, vec3(.2126, .7152, .0722));
    // 每栋楼的灯色和亮度各不相同：暖黄为主，少数冷白，个别几乎熄灯
    vec3 tone = pickB < .58 ? vec3(1.18, .93, .62) : pickB < .84 ? vec3(1.08, .98, .84) : vec3(.86, 1., 1.16);
    float power = mix(.45, 1.65, pickA * pickA * .4 + .6 * skyHash(vec2(vSeed * 77., 5.5)));
    vec3 windows = outgoingLight * mix(vec3(upN.y > .5 ? .8 : 1.1), upN.y > .5 ? vec3(.8) : tone * power * (vInf.x == 1. || vInf.x == 6. || vInf.x > 9.5 ? 2.9 : 4.6), smoothstep(.010, .075, lum));
    windows /= 1. + max(0., dot(windows, vec3(.2126, .7152, .0722)) - .34) * 1.7;
    windows *= mix(vec3(1.), shop.rgb * (1. - shop.a), shopAt * step(vLoc.y, 3.4));
    // 离得稍远就换成真实尺寸的窗灯；楼冠、机房、首层店面和近处的室内仍用原来的灯
    bool wall = upN.y < .5 && abs(vInf.x - 5.) > .5 && abs(vInf.x - 7.) > .5 && abs(vInf.x - 2.) > .5 && abs(vInf.x - 4.) > .5;
    float metre = max(length(fwidth(vLoc.xz)), fwidth(vLoc.y)), swap = wall ? smoothstep(mix(.09, .025, uSkyline), mix(.17, .05, uSkyline), metre) * smoothstep(3.6, 5.2, vLoc.y + vInf.z) : 0.;
    if (swap > 0.) {
      bool office = vInf.x == 1. || vInf.x == 6. || vInf.x > 9.5;
      float along = vShp.z > .5 ? (atan(vLoc.z - vSz.z * .5, vLoc.x - vSz.x * .5) + 3.1416) * (vSz.x + vSz.z) * .25 : abs(vNl.x) > abs(vNl.z) ? vLoc.z + 200. : vLoc.x;
      float across = vShp.z > .5 ? length(fwidth(vLoc.xz)) : max(fwidth(vLoc.x), fwidth(vLoc.z)), head = vSz.y - vLoc.y;
      // 入住率逐栋不同：少数整栋漆黑，少数灯火通明
      float busy = skyHash(vec2(vSeed * 311., 2.7)), full = office ? mix(.05, .42, busy * busy) : mix(.10, .40, busy);
      vec3 night = nightWindows(vec2(along + 64., vLoc.y + vInf.z - (office ? 0. : ROW_SHIFT)), vec2(across, fwidth(vLoc.y)), vSeed, full, office) * (office ? smoothstep(1.2, 2.6, head) : rowKept(vLoc.y + vInf.z, vSz.y + vInf.z));
      night *= mix(vec3(1.), tone, .45) * (office ? .80 : .95) * mix(.75, 1.25, pickB);
      #ifdef HARBOUR_WINDOWS
        // 隔着海面看，颜色收淡、越往坡上越暗；明暗起伏也压小，免得一格格跳出来
        float hush = dot(night, vec3(.2126, .7152, .0722));
        night = mix(night, vec3(1., .80, .58) * hush, .45) * (office ? 1.05 : 1.2) * (1. - .45 * clamp(vShp.w, 0., 1.));
        // 四座地标：竖向灯带由下往上渐亮，只勾出塔身
        if (vInf.x > 9.5) { float rib = abs(fract(along / 12.) - .5) * 12.; night += vec3(1., .78, .52) * (1. - smoothstep(.7, .7 + across, 6. - rib)) * mix(.01, .20, pow(vLoc.y / vSz.y, 1.6)); }
      #endif
      night /= 1. + max(0., dot(night, vec3(.2126, .7152, .0722)) - .7) * .7;
      // 幕墙映着暗下来的天色，越高越冷，贴近街面偏暖
      vec3 facing = normalize(vViewPosition); float grazing = pow(1. - abs(dot(normalize(normal), facing)), 3.);
      vec3 mirror = office ? mix(wide * .012, vec3(.020, .027, .044), smoothstep(10., 130., vWP.y)) * (.55 + 1.6 * grazing) : vec3(0.);
      windows = mix(windows, night + mirror, swap);
      // 漫游贴地时俯瞰着色关闭，只把远处的窗灯换掉，并记下来穿透雾气
      float ground = swap * uNightFar * (1. - uSkyline);
      if (ground > 0.) {
        // 贴地远看的墙面：住宅带暗窗、窗台和雨渍，写字楼带楼层和立柱
        vec3 body = lit * 1.35;
        if (office) {
          float rib = 1. - smoothstep(.22, .22 + across, abs(mod(along + 64., 6.) - 3.)), slab = 1. - smoothstep(.45, .45 + across, abs(mod(vLoc.y + vInf.z, 4.) - .2));
          body *= mix(.95, .48 + .95 * max(rib, slab * .7), 1. - smoothstep(.8, 2.2, across));
        }
        outgoingLight = mix(outgoingLight, body + night + mirror * .8, ground);
      }
      nightGlow = night * ground;
    }
    outgoingLight = mix(outgoingLight, windows + lit, uSkyline);
  }
`;

const GROUND = `
  if (uSkyline > .001) {
    vec2 p = vW.xz;
    vec3 wide = glowAt(p, 2.), nearGlow = glowAt(p, 0.);
    float px = max(length(dFdx(p)), length(dFdy(p))), fine = 1. - smoothstep(.8, 4., px);
    // 地块：草坪、铺面、停车场交替，地块之间有浅色步道
    vec2 plot = p / vec2(37., 33.), cell = floor(plot), inner = min(fract(plot), 1. - fract(plot)) * vec2(37., 33.);
    float kind = skyHash(cell), town = smoothstep(.10, .62, dot(wide, vec3(.33))), rim = min(inner.x, inner.y);
    vec3 grass = vec3(.055, .090, .036), paving = vec3(.215, .20, .18), tar = vec3(.095, .095, .105);
    bool park = kind > .82;
    vec3 base = kind < mix(.70, .34, town) ? grass * (.62 + .85 * skyNoise(p * .55)) : park ? tar : paving * (.86 + .22 * skyHash(floor(p / 1.4)) * fine);
    base *= .74 + .5 * skyNoise(p * .13);
    base = mix(base, vec3(.27, .25, .225), (1. - smoothstep(1.1, 1.5 + px, rim)) * .8);
    if (park && rim > 2.5) {
      // 车位 2.6×5.2 米，两排车位共用一条车道
      float row = mod(p.y, 16.4), lane = step(row, 5.2) + step(11.2, row);
      vec2 bay = vec2(fract(p.x / 2.6) - .5, (row < 6. ? row : row - 11.2) / 5.2 - .5);
      float id = skyHash(vec2(floor(p.x / 2.6), floor(p.y / 16.4) * 2. + step(6., row)));
      base += lane * .20 * (1. - smoothstep(.02, .04 + px * .3, .5 - abs(bay.x))) * fine;
      vec2 body = abs(bay) - vec2(.35, .42);
      float car = lane * step(.34, id) * (1. - smoothstep(-.02, .02 + px * .12, max(body.x, body.y)));
      vec3 paint = id > .86 ? vec3(.36, .05, .04) : id > .74 ? vec3(.05, .09, .22) : vec3(.05) + vec3(.62) * fract(id * 9.7) * fract(id * 9.7);
      float glass = step(abs(bay.x), .28) * (step(.10, bay.y) * step(bay.y, .22) + step(-.32, bay.y) * step(bay.y, -.24));
      base = mix(base, mix(paint, vec3(.02, .025, .035), glass * fine), car * (1. - smoothstep(3., 7., px)));
    }
    float shade = 1. - .72 * ao;
    vec3 light = lampLift(streetLamp) * .85 + nearGlow * .050 + wide * .022 + vec3(.040, .046, .066);
    col = mix(col, col * .6 + base * light * shade, uSkyline);
  }
`;

const ROAD = `
  if (uSkyline > .001) {
    vec3 wide = glowAt(vW.xz, 1.);
    float artery = smoothstep(.55, .8, roadClass);
    vec3 tar = mix(vec3(.30, .28, .26), vec3(.185, .18, .18), surface) * (.85 + .3 * skyNoise(vW.xz * .35));
    vec3 lit = tar * (lampLift(pool + glowAt(vW.xz, 0.) * step(vW.z, -1800.) * .35) * mix(1.7, 2.6, artery) + wide * .08 + vec3(.010, .015, .028)) * (1. - .35 * ao);
    c = mix(c, c * .75 + lit, uSkyline);
  }
`;

// 对岸山体：月光下的林坡，山脚映着城市灯光
const HILL = `
  if (uSkyline > .001) {
    vec3 n = normalize(cross(dFdx(vHill), dFdy(vHill))); if (n.y < 0.) n = -n;
    float wood = skyNoise(vHill.xz * .035) * .6 + skyNoise(vHill.xz * .12) * .4;
    vec3 light = min(glowAt(vHill.xz, 2.), .5) * .16 * exp(-vHill.y / 70.) + glowAt(vHill.xz + vec2(0., 260.), 4.) * .035
      + vec3(.050, .070, .115) * (.35 + .65 * max(0., dot(n, normalize(vec3(-.6, .55, .3)))));
    vec3 land = vec3(.105, .130, .095) * (.5 + wood) * light * 2.2;
    // 坡脚以下是城区：铺面和院落由街灯照亮，与本岸的地面一致
    vec3 town = vec3(.20, .185, .165) * (.7 + .5 * skyNoise(vHill.xz * .09)) * (glowAt(vHill.xz, 0.) * .26 + glowAt(vHill.xz, 2.) * .05 + vec3(.040, .046, .066));
    outgoingLight = mix(outgoingLight, mix(town, land, smoothstep(44., 72., vHill.y)), uSkyline);
  }
`;

// 场所、体育场、桥塔和港口设备：按朝向补上街灯与城市漫射光
const MODEL = `
  if (uSkyline > .001) {
    vec3 skyAt = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
    vec3 upN = normalize((vec4(normalize(normal), 0.) * viewMatrix).xyz);
    vec3 street = glowAt(skyAt.xz + upN.xz * 18., .6), wide = glowAt(skyAt.xz, 3.);
    float low = exp(-max(skyAt.y, 0.) / 22.);
    vec3 light = street * (.34 * low + .05) + wide * .045 + vec3(.024, .035, .064) * (.55 + .45 * upN.y);
    vec3 paint = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))), diffuseColor.rgb, .72);
    outgoingLight = mix(outgoingLight, mix(vec3(dot(outgoingLight, vec3(.3, .55, .15))), outgoingLight, .82) + (paint * .85 + .03) * light, uSkyline);
  }
`;

/** 广场与公园原有的低面树，写实层启用时由树冠批次替换。 */
export function findGroves(scene) {
  const found = [];
  scene.traverse(object => {
    if (!object.isInstancedMesh) return;
    if (object.material.emissive?.getHex() === LEAF || (object.geometry.type === 'SphereGeometry' && /^site-furniture-/.test(object.parent?.name))) found.push(object);
  });
  return found;
}

const SITE = `
  if (uSkyline > .001) {
    vec3 paved = mix(vec3(dot(vTint, vec3(.33))), vTint, .45) * (.75 + .5 * skyNoise(vWorld.xz * .5)) * (1. + detail * pattern);
    vec3 light = lampLift(lampAt(vWorld.xz)) * 1.5 + glowAt(vWorld.xz, 1.) * .30 + vec3(.030, .042, .070);
    // 场地原有的亮度是下限，只会更亮
    vec3 kept = gl_FragColor.rgb * (.82 + .36 * skyNoise(vWorld.xz * .5));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, max(kept, (paved * .9 + .02) * light * 1.35 * vFog), uSkyline);
  }
`;

/** 在材质最外层再包一次改写，返回还原函数。 */
function patch(material, uniforms, tag, edit) {
  const compile = material.onBeforeCompile, cacheKey = material.customProgramCacheKey, key = cacheKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    edit(shader);
  };
  material.customProgramCacheKey = () => key + ':skyline-' + tag;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = cacheKey;
    material.needsUpdate = true;
  };
}

/** 在锚点前或后插入代码；锚点失效时给出明确提示，画面回到原样。 */
export function insert(source, anchor, code, after = false) {
  if (!source.includes(anchor)) {
    console.warn('俯瞰写实层找不到着色锚点：', anchor);
    return source;
  }
  return source.replace(anchor, () => after ? anchor + code : code + anchor);
}

// 原积雪疏密是两组正弦，俯瞰时会排成网点；这里换成不规则的疏密
const SNOW_GRID = 'return .72 + .17 * sin(p.x * .61 + sin(p.y * .34)) + .11 * sin(p.y * .87 + p.x * .24);';
const prepend = (shader, code) => {
  shader.fragmentShader = code + (code.includes('skyNoise') ? shader.fragmentShader.replace(SNOW_GRID,
    'return .42 + .62 * (skyNoise(p * .055) * .65 + skyNoise(p * .31) * .35);') : shader.fragmentShader);
};

export function dressSurfaces({ scene, world, uniforms }) {
  const undo = [], seen = new Set();
  const road = world.roamRoads().roadMesh.material, pitch = new Set();
  world.places.stadium.group.traverse(object => pitch.add(object));
  scene.traverse(object => {
    for (const material of [].concat(object.material ?? [])) {
      if (seen.has(material)) continue;
      seen.add(material);
      if (material.userData.cityFacade) {
        undo.push(patch(material, uniforms, 'facade', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, FACADE);
          // 夜窗完全取代的像素不必再算原来的窗格、室内和招牌，结果相同
          shader.fragmentShader = shader.fragmentShader.replace(ANCHORS.panes, `if (uSkyline > .999 && vLoc.y + vInf.z > 5.2 && max(length(fwidth(vLoc.xz)), fwidth(vLoc.y)) > .05 && st != 2 && st != 4 && st != 5 && st != 7) {} else ${ANCHORS.panes}`);
          prepend(shader, HEAD + LIFT + PAINT_GLSL + WALL_GLSL + NIGHT_GLSL + 'uniform float uNightFar; vec3 nightGlow = vec3(0.);\n#define NIGHT_GLOW nightGlow\n');
        }));
      } else if (material.isMeshStandardMaterial && object.name !== 'harbour-water') {
        if (material.emissive.getHex() === LEAF) continue;
        undo.push(patch(material, uniforms, 'model', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, MODEL);
          prepend(shader, HEAD + LIFT);
        }));
      } else if (object.name === 'harbour-water' || material.isMeshBasicMaterial && material.color.getHex() === RIVER) {
        undo.push(patch(material, uniforms, 'water', shader => {
          // 透明通道写 0，后面的反射通道据此认出水面
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, '\nif (uSkyline > .001) gl_FragColor.a = 1. - uSkyline;\n', true);
          prepend(shader, 'uniform float uSkyline;\n');
        }));
      } else if (object.name === 'city-sky') {
        undo.push(patch(material, uniforms, 'sky', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.sky, 'c = mix(c, nightSky(vp, uSkyTimer) + moonDisc(vp), uSkyline);\n');
          prepend(shader, 'uniform float uSkyline, uSkyTimer;\n' + SKY_GLSL);
        }));
      } else if (object.name === 'harbour-mountain') {
        undo.push(patch(material, uniforms, 'hill', shader => {
          shader.vertexShader = insert('varying vec3 vHill;\n' + shader.vertexShader, '#include <project_vertex>',
            '\nvHill = (modelMatrix * vec4(transformed, 1.)).xyz;\n', true);
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, HILL);
          prepend(shader, HEAD + 'varying vec3 vHill;\n');
        }));
      } else if (material.isMeshBasicMaterial && material.polygonOffset && pitch.has(object)) {
        undo.push(patch(material, uniforms, 'pitch', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, 'outgoingLight *= mix(vec3(1.), vec3(.34, .46, .27), uSkyline);\n');
          prepend(shader, 'uniform float uSkyline;\n');
        }));
      } else if (object.renderOrder === -8) {
        undo.push(patch(material, uniforms, 'ridge', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.surface, 'outgoingLight = mix(outgoingLight, vec3(.016, .017, .026), uSkyline);\n');
          prepend(shader, 'uniform float uSkyline;\n');
        }));
      } else if (object.name === 'ambient-traffic-lights') {
        // 远处的合并光点由新车流接手，近处仍是带车身的环境车流
        undo.push(patch(material, uniforms, 'traffic', shader => {
          shader.vertexShader = 'uniform float uSkyline;\n' + insert(shader.vertexShader, 'vUv = position.xy * 2.;',
            'vEmissive *= 1. - uSkyline * smoothstep(380., 950., distanceToLamp);\n');
        }));
      } else if (material === road) {
        undo.push(patch(material, uniforms, 'road', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.road, ROAD);
          prepend(shader, HEAD + LIFT);
        }));
      } else if (material.uniforms?.uT && material.uniforms.uLampMap) {
        undo.push(patch(material, uniforms, 'ground', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.ground, GROUND);
          prepend(shader, HEAD + LIFT);
        }));
      } else if (material.uniforms?.uLampMap === LAMP_U.uLampMap && material.fragmentShader?.includes(ANCHORS.site)) {
        undo.push(patch(material, uniforms, 'site', shader => {
          shader.fragmentShader = insert(shader.fragmentShader, ANCHORS.site, SITE, true);
          prepend(shader, HEAD + LIFT);
        }));
      }
    }
  });
  return () => { for (const restore of undo) restore(); };
}
