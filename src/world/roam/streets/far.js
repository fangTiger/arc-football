// 远景楼面：200 米外的楼每栋只画一个盒子，窗格、首层店面和洗墙灯在着色器里算，全城一次绘制。
// 城区以外的普通楼没有近景零件，任何距离都用它；靠近时窗内和店内按视线求交，画出有纵深的房间。
import { BoxGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Vector4 } from 'three';
import { NIGHT_GLSL } from '../../night-windows.js';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';
import { WALL_GLSL } from '../../skyline/walls.js';
import { FADE_GLSL, STREET_GLSL } from './materials.js';
import { BASE, BAY, CAP, FLOOR, GROUND_FLOOR, SHOPS, SHOP_WIDTH, WALLS } from './placement.js';
import { FADE, NEAR } from './tiles.js';

const KINDS = ['punched', 'balcony', 'curtain', 'podium'];

function farMaterial(uniforms, { wallMap }) {
  const material = new MeshBasicMaterial();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, snowUniforms(), { uWallMap: { value: wallMap }, uFloors: { value: new Vector4(...KINDS.map(kind => FLOOR[kind])) },
      uShopWall: { value: SHOPS.map(({ wall }) => new Color(wall)) }, uShopTint: { value: SHOPS.map(({ light }) => new Color(light)) } });
    shader.vertexShader = `attribute vec4 aSize, aFar; varying vec3 vFarAt, vFarN; varying vec2 vFace; flat varying vec4 vSize, vFar; flat varying float vWide, vSide;
      ` + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vFarAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
      vFarN = normalize(mat3(instanceMatrix) * (normal / vec3(aSize.x * aSize.x, aSize.y * aSize.y, aSize.z * aSize.z)));
      vSize = aSize; vFar = aFar;
      bool across = abs(normal.x) > .5; vWide = across ? aSize.z : aSize.x;
      vSide = normal.z > .5 ? 0. : normal.x > .5 ? 1. : normal.z < -.5 ? 2. : 3.;
      vFace = vec2(((across ? -position.z * sign(normal.x) : position.x * sign(normal.z)) + .5) * vWide, position.y * aSize.y);`);
    shader.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uWallMap; uniform vec4 uFloors; uniform vec3 uShopWall[14], uShopTint[14]; uniform float uStreetOcc[5];
      varying vec3 vFarAt, vFarN; varying vec2 vFace; flat varying vec4 vSize, vFar; flat varying float vWide, vSide;
      ${STREET_GLSL} ${snowGLSL} ${FADE_GLSL} ${NIGHT_GLSL} vec3 nightGlow = vec3(0.);
      #define skyHash nightHash
      float skyNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(nightHash(i), nightHash(i + vec2(1., 0.)), f.x), mix(nightHash(i + vec2(0., 1.)), nightHash(i + 1.), f.x), f.y); }
      ${WALL_GLSL}
      #define NIGHT_GLOW nightGlow
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      // 按像素宽度柔化的窗洞，远到不足一格时收敛为平均值
      float pane(vec2 cell, vec2 half_, vec2 soft) { vec2 d = smoothstep(half_ + soft, half_ - soft, abs(cell - .5)); return d.x * d.y; }
      // 视线穿过窗洞后落在房间的哪个面上。at 是窗口上的位置，size 是房间宽、高、深，均为米；ray 的第三分量指向室内
      vec3 roomAt(vec2 at, vec3 size, vec3 ray, out int side) {
        vec3 inv = 1. / max(abs(ray), vec3(1e-4)), edge = vec3(ray.x > 0. ? size.x - at.x : at.x, ray.y > 0. ? size.y - at.y : at.y, size.z) * inv;
        float reach = min(edge.x, min(edge.y, edge.z));
        side = reach == edge.z ? 0 : reach == edge.x ? 1 : ray.y > 0. ? 2 : 3;
        return vec3(at, 0.) + ray * reach;
      }
      // 住户房间：吊灯、后墙挂画、柜子，部分拉着窗帘
      vec3 homeAt(vec2 cell, vec3 size, vec3 ray, float roll) {
        int side; vec3 hit = roomAt(cell * size.xy, size, ray, side); vec2 q = hit.xy / size.xy;
        float lamp = exp(-dot(hit - vec3(size.x * .5, size.y * .82, size.z * .5), hit - vec3(size.x * .5, size.y * .82, size.z * .5)) * .22);
        vec3 paint = mix(vec3(.62, .54, .44), vec3(.50, .56, .58), fract(roll * 7.3)), c = paint * (side == 0 ? 1. : side == 1 ? .72 : side == 2 ? 1.15 : .34);
        if (side == 0) {
          float art = step(abs(q.x - .34 - .3 * fract(roll * 5.1)), .13) * step(abs(q.y - .6), .13), shelf = step(q.y, .30 + .12 * fract(roll * 9.7)) * step(abs(q.x - .5), .36);
          c = mix(c, vec3(.16, .12, .10) + .3 * fract(roll * vec3(3.1, 5.7, 7.9)), art); c = mix(c, vec3(.17, .11, .07), shelf);
        }
        if (side == 2) c += 2.2 * exp(-length((hit.xz - size.xz * .5) * 1.7));
        return c * (.35 + 1.25 * lamp);
      }
      // 店内：后墙成排层板、长吧台和两道灯带
      vec3 storeAt(vec2 cell, vec3 size, vec3 ray, vec3 paint, vec3 light, float roll) {
        int side; vec3 hit = roomAt(cell * size.xy, size, ray, side); vec2 q = hit.xy / size.xy;
        vec3 wall = mix(paint, vec3(.8), .25), c = wall * (side == 0 ? .95 : side == 1 ? .7 : side == 2 ? .8 : .28);
        if (side == 0) {
          float row = fract(q.y * 5.), board = step(row, .1) * step(.3, q.y) * step(q.y, .86) * step(abs(q.x - .5), .40);
          c = mix(c, light * 1.5, board * step(.45, fract(roll * 3.7)));
          c = mix(c, paint * .3, step(q.y, .25) * step(abs(q.x - .5), .33)); c += light * .5 * step(abs(q.y - .255), .012) * step(abs(q.x - .5), .33);
        }
        if (side == 2) c += light * 3. * step(abs(abs(q.x - .5) - .2), .025);
        return c * light * mix(1.15, .62, clamp(hit.z / size.z, 0., 1.)) * (side == 3 ? .7 + .6 * exp(-hit.z * .5) : 1.);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 look = vFarAt - cameraPosition, tangent = vec3(vFarN.z, 0., -vFarN.x), ray = normalize(vec3(dot(look, tangent), look.y, max(.02, -dot(look, vFarN))));
        float close = 1. - smoothstep(110., 190., length(look));
        if (vFar.w < 31.5 && streetFade(vFarAt) < streetDither()) discard;
        int kind = int(vFar.x + .5), layer = int(vFar.y + .5);
        float floorHigh = uFloors[kind], seed = vFar.z, first = ${GROUND_FLOOR.toFixed(1)}, top = vSize.y - ${CAP.toFixed(1)};
        vec2 wallAt = vec2(vFace.x + seed, vFarAt.y);
        vec3 wall = texture(uWallMap, vec3(wallAt / 3.2, float(layer))).rgb * mix(vec3(.78, .74, .7), vec3(1.05), fract(seed * .37));
        vec3 bounce = streetAt(vFarAt.xz + vFarN.xz * 1.6), color;
        // 朝向不同明暗不同，楼的体积才分得出来；高处留一点城市夜光
        vec3 ambient = (bounce * .68 * exp(-vFace.y * .085) + vec3(.044, .037, .043) + bounce * .06) * mix(.72, 1.25, .5 + .5 * dot(vFarN.xz, vec2(.36, .93)));
        if (vFarN.y > .5) {
          color = vec3(.034, .030, .030) * (.7 + .5 * hash21(floor(vFarAt.xz / vec2(3., 7.)))) + bounce * .03;
          if (uSnow > 0.) color = mix(color, snowTint(vec3(.12)), uSnow * .8 * snowPatch(vFarAt.xz));
        } else if (vFace.y < first) {
          // 首层：临街的一面亮着店，其余是实墙
          bool street = mod(floor(vFar.w / pow(2., vSide)), 2.) > .5;
          float count = max(1., floor(vWide / ${SHOP_WIDTH.toFixed(1)} + .5)), at = vFace.x / vWide * count, roll = hash21(vec2(floor(at) + vSide * 7., seed));
          color = wall * ambient;
          if (street && roll > .12) {
            int shop = int(roll * 991.) % 14; vec2 cell = vec2(fract(at), vFace.y / first), soft = fwidth(vec2(at, cell.y)) * .5 + .01;
            vec3 room = mix(uShopWall[shop], vec3(1.), .3) * uShopTint[shop] * (.32 + .34 * cell.y);
            float open = pane(vec2(cell.x, cell.y * 1.28 + .02), vec2(.44, .46), soft);
            if (close > 0.) {
              room = mix(room, storeAt(cell, vec3(vWide / count, first, 6.5), ray, uShopWall[shop], uShopTint[shop], roll) * .72, close);
              // 门框和窗框：两道竖梃、一道横梃
              float bar = max(max(1. - smoothstep(.006, .006 + soft.x, abs(cell.x - .36)), 1. - smoothstep(.006, .006 + soft.x, abs(cell.x - .64))), 1. - smoothstep(.008, .008 + soft.y, abs(cell.y - .60)));
              room = mix(room, vec3(.015), bar * close);
            }
            color = mix(uShopWall[shop] * .05, room, open);
            color += uShopTint[shop] * 1.1 * pane(vec2(cell.x, (cell.y - .885) * 5. + .5), vec2(.26, .22), soft * vec2(1., 5.));
          }
        } else {
          float floors = max(1., floor((top - first) / floorHigh + .5)), bays = max(1., floor(vWide / ${BAY.toFixed(1)} + .5));
          vec2 grid = vec2(vFace.x / vWide * bays, (vFace.y - first) / (top - first) * floors), id = floor(grid), cell = fract(grid), soft = fwidth(grid) * .5 + .004;
          vec2 opening = kind == 2 ? vec2(.47, .43) : kind == 3 ? vec2(.42, .33) : kind == 1 ? vec2(.38, .38) : vec2(.24, .28);
          float glass = vFace.y > top ? 0. : pane(cell, opening, soft);
          float roll = hash21(vec2(id.x + vSide * 17., id.y + seed)), dim = .22 + 1.15 * pow(hash21(vec2(roll, seed)), 2.2);
          // 雨夜入住率再高也有近六成窗黑着，每层、每三开间疏密不同
          float chance = clamp(uStreetOcc[1] * 1.05, .12, .42) * (.35 + 1.3 * hash21(vec2(id.y * 1.9, seed))) * (.5 + hash21(vec2(floor(id.x / 3.) + vSide * 7., id.y + seed * 1.7)));
          vec3 tint = hash21(vec2(roll, 3.7)) < .72 ? vec3(1., .74, .46) : vec3(.86, .93, 1.);
          vec3 lit = vec3(.5, .45, .38) * (.65 + .6 * cell.y) * mix(vec3(.012, .016, .026), tint * dim, step(roll, chance));
          if (close > 0. && glass > 0.) {
            vec3 size = vec3(vWide / bays, (top - first) / floors, 4.2); vec2 inner = (cell - .5) / opening;
            bool on = roll < chance;
            vec3 night = mix(vec3(.010, .013, .022), vec3(.050, .044, .058), pow(1. - ray.z, 3.)) + bounce * .10 * exp(-vFace.y * .06), view = night;
            if (on) {
              view = homeAt(cell, size, ray, roll + seed) * tint * dim * .95;
              // 拉到两侧或合拢的窗帘，带竖向褶皱
              float drawn = fract(roll * 41.7), cover = drawn < .22 ? 0. : drawn > .84 ? 1. : .30 + .25 * drawn;
              float cloth = smoothstep(1. - cover - .02, 1. - cover + .02, abs(inner.x)), fold = .72 + .28 * sin(inner.x * 34. + seed);
              view = mix(view, tint * dim * vec3(.46, .39, .31) * fold * (.75 + .25 * inner.y), cloth) + night * .5;
            }
            // 窗框与中梃，上沿和一侧是窗洞投下的阴影
            float frame = max(smoothstep(.90 - soft.x * 2., .93, abs(inner.x)), smoothstep(.93 - soft.y * 2., .95, abs(inner.y)));
            if (kind < 2) frame = max(frame, 1. - smoothstep(.03, .04 + soft.x * 3., abs(inner.x)));
            view = mix(view, wall * ambient * .55 + .012, frame) * (1. - .55 * smoothstep(.62, 1., inner.y));
            lit = mix(lit, view, close);
          }
          if (close > 0. && kind != 2) {
            // 楼层线脚、窗台和墙面在窗洞周围的明暗
            float ledge = smoothstep(.055, .035, cell.y) - .8 * smoothstep(.90, .985, cell.y), sill = step(abs(cell.x - .5), opening.x + .05) * smoothstep(.035, .02, abs(cell.y - (.5 - opening.y) + .03));
            wall *= 1. + close * (.55 * ledge + 1.1 * sill) * (1. - smoothstep(.02, .2, soft.y));
          }
          // 窗洞小于几个像素后换成夜窗，与俯瞰画面一致；窗洞面积已计入，所以直接叠在墙面上
          vec3 shell = kind == 2 ? vec3(.07) : wall;
          float pit = 0., distant = max(smoothstep(.045, .13, max(soft.x, soft.y)), smoothstep(150., 230., length(look)));
          if (distant > 0. && vFace.y < top) {
            float busy = nightHash(vec2(seed * 3.11, 2.7)); bool office = kind == 2;
            vec2 foot = vec2(fwidth(vFace.x), fwidth(vFace.y)); float along = vFace.x + vSide * 97., self = fract(seed * .1373), dark;
            // 熄灯的窗也要看得见：玻璃比墙暗，再带上窗台、壁柱和雨渍
            if (office) {
              vec2 grid2 = vec2(along, vFace.y) / vec2(1.5, 4.), soft2 = max(foot / vec2(1.5, 4.), vec2(.01)); vec2 in2 = abs(fract(grid2) - vec2(.5, .6));
              float crisp = 1. - smoothstep(.3, .9, max(soft2.x, soft2.y));
              // 楼板和六米一根的立柱比玻璃亮
              float rib = 1. - smoothstep(.24, .24 + foot.x, abs(mod(along, 6.) - 3.));
              shell = mix(shell, mix(vec3(.30, .28, .27), vec3(.24, .27, .31), self) * (1. + .7 * rib), distant);
              dark = mix(.6, clamp((.45 - in2.x) / soft2.x + .5, 0., 1.) * clamp((.33 - in2.y) / soft2.y + .5, 0., 1.), crisp);
            } else {
              vec4 detail = wallDetail(vec2(along, vFace.y - ROW_SHIFT), foot, min(vFace.x, vWide - vFace.x), vSize.y - vFace.y, self);
              shell *= mix(vec3(1.), detail.rgb, distant); dark = detail.a;
            }
            pit = dark * distant;
            shell *= 1. + (1.7 + 3.4 * smoothstep(200., 420., length(look))) * distant; // 隔着夜雾，墙面要亮一些才和暗窗分得开
            nightGlow = nightWindows(vec2(along, vFace.y - (office ? 0. : ROW_SHIFT)), vec2(fwidth(vFace.x), fwidth(vFace.y)), self, office ? mix(.06, .42, busy * busy) : mix(.12, .42, busy), office) * (office ? 1. : rowKept(vFace.y, vSize.y)) * .62 * distant;
            glass *= 1. - distant;
          }
          // 首层上沿的洗墙灯，合成一条柔和的亮带
          float wash = mod(vFar.w, 32.) > 15.5 ? exp(-(vFace.y - first) * .42) * (.55 + .45 * cos(vFace.x * 1.745)) : 0.;
          color = mix(shell * (ambient + vec3(1., .68, .42) * wash * 1.1), lit, glass);
          color = mix(color, vec3(.012, .014, .022) + bounce * .035 * exp(-vFace.y * .05), pit) + nightGlow;
        }
        diffuseColor.rgb = color;`);
  };
  material.customProgramCacheKey = () => 'street-far-9';
  return material;
}

/** 城区以外的普通楼：只有位置和尺寸，楼型、墙面和窗灯由位置决定，每次相同。 */
export const plainBuildings = lots => lots.map(({ x, z, w, d, h, rot = 0 }) => {
  const seed = Math.abs(Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663)) % 4096, pick = seed % 100;
  return { x, z, w, d, h, rot, seed, plain: true, kind: h > 60 ? 'curtain' : pick < 50 ? 'punched' : pick < 78 ? 'balcony' : 'podium', wall: seed % WALLS.length, wash: seed % 3, faces: Array(4).fill({ street: true }) };
});

/** @param {object[]} buildings 街景计划里的全部楼体，plain 表示没有近景零件 */
export function createFar(buildings, uniforms, maps) {
  const geometry = new BoxGeometry().translate(0, .5, 0), material = farMaterial(uniforms, maps), count = buildings.length;
  const size = new InstancedBufferAttribute(new Float32Array(count * 4), 4), info = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const mesh = new InstancedMesh(geometry, material, count), place = new Matrix4(), items = buildings.map(({ x, z, w, d, h, rot, kind, wall, wash, seed, faces, plain }) => ({
    x, z, h, plain, reach: Math.hypot(w, d) / 2, matrix: new Matrix4().makeRotationY(rot).multiply(place.makeScale(w, h - BASE, d)).setPosition(x, BASE, z),
    size: [w, h - BASE, d, 0], info: [KINDS.indexOf(kind), wall, seed % 997, faces.reduce((sum, face, i) => sum + (face.street && !face.hidden ? 2 ** i : 0), 0) + (wash && kind !== 'curtain' ? 16 : 0) + (plain ? 32 : 0)],
  }));
  geometry.setAttribute('aSize', size);
  geometry.setAttribute('aFar', info);
  mesh.name = 'street-far';
  mesh.frustumCulled = false;
  mesh.count = 0;
  let atX = Infinity, atY = 0, atZ = 0;
  return {
    mesh, material,
    /** 只提交有一部分在近景范围外的楼。镜头每移动 4 米重排一次。 */
    update({ x, y, z }) {
      if (Math.hypot(x - atX, y - atY, z - atZ) < 4) return;
      atX = x; atY = y; atZ = z;
      let slot = 0;
      for (const item of items) {
        const far = Math.hypot(Math.hypot(item.x - x, item.z - z) + item.reach, Math.max(y, item.h - y));
        if (!item.plain && far < NEAR - FADE - 5) continue;
        mesh.setMatrixAt(slot, item.matrix);
        size.setXYZW(slot, ...item.size);
        info.setXYZW(slot++, ...item.info);
      }
      mesh.count = slot;
      mesh.instanceMatrix.needsUpdate = size.needsUpdate = info.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}
