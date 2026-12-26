// 写实球场：真实草皮、喷漆场线、塑胶跑道、混凝土看台、座椅、包厢和补齐的四角。
import { BoxGeometry, BufferAttribute, Color, Matrix4, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEAM } from '../../config.js';
import { BASE, cornerReach, ROW_D, ROW_H, ROWS, STANDS } from './crowd.js';

const NOISE = `
  float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + 1.), f.x), f.y); }
  float cloud(vec2 p) { return noise2(p) * .5 + noise2(p * 2.13 + 7.) * .27 + noise2(p * 4.31 + 3.) * .15 + noise2(p * 9.1) * .08; }`;

/** 草皮：照片纹理换成球场草色，割草条纹随视线方向明暗互换，场线按距离场画出。 */
export function pitchMaterial({ grass, grassNormal }) {
  const material = new MeshStandardMaterial({ map: grass, normalMap: grassNormal, normalScale: new Vector2(.7, .7), roughness: .86, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 vSpot; ${NOISE}
      float stroke(float d) { float w = max(fwidth(d), .004); return 1. - smoothstep(.06 - w * .5, .06 + w, abs(d)); }
      float frame(vec2 p, vec2 middle, vec2 half_) { vec2 d = abs(p - middle) - half_; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
      float lines(vec2 p) {
        vec2 q = abs(p);
        float inside = step(q.x, 52.58) * step(q.y, 34.08);
        float paint = stroke(frame(p, vec2(0.), vec2(52.5, 34.)));
        paint = max(paint, stroke(p.x) * step(q.y, 34.));
        paint = max(paint, stroke(length(p) - 9.15));
        paint = max(paint, 1. - smoothstep(.2, .24, length(p)));
        paint = max(paint, stroke(frame(q, vec2(44.25, 0.), vec2(8.25, 20.16))));
        paint = max(paint, stroke(frame(q, vec2(49.75, 0.), vec2(2.75, 9.16))));
        paint = max(paint, 1. - smoothstep(.16, .2, length(q - vec2(41.5, 0.))));
        paint = max(paint, stroke(length(q - vec2(41.5, 0.)) - 9.15) * step(q.x, 36.));
        paint = max(paint, stroke(length(q - vec2(52.5, 34.)) - 1.));
        return paint * inside;
      }
      float wear(vec2 p) {
        vec2 q = abs(p);
        float worn = exp(-dot((q - vec2(50.5, 0.)) / vec2(2.6, 4.6), (q - vec2(50.5, 0.)) / vec2(2.6, 4.6))) * .9;
        worn += exp(-dot(q - vec2(41.5, 0.), q - vec2(41.5, 0.)) * .5) * .5 + exp(-dot(p, p) * .06) * .3;
        worn += exp(-pow((q.y - 34.6) / .8, 2.)) * .35;
        return clamp(worn * (.35 + 1.1 * cloud(p * 1.7)), 0., 1.);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 spot = vSpot.xz;
        float away = distance(cameraPosition, vSpot);
        // 两层不同尺度、不同角度的纹理叠加，看不出重复
        vec3 near_ = texture2D(map, spot / 2.1).rgb, wide = texture2D(map, mat2(.8, -.6, .6, .8) * spot / 7.3).rgb;
        float blade = dot(mix(near_, wide, smoothstep(14., 60., away) * .7), vec3(.33)) / .145;
        float patch_ = cloud(spot * .11), fine = cloud(spot * .9);
        // 割草机来回碾压，草叶倒向不同，迎着镜头的一侧更暗
        float band = spot.x / 5.25 + 10.; float lay = smoothstep(-.5, .5, (abs(fract(band * .5) - .5) - .25) * 40.) * 2. - 1.;
        vec2 toEye = normalize(cameraPosition.xz - spot + 1e-3);
        float nap = lay * (.035 + .055 * toEye.y) * step(abs(spot.y), 36.) * step(abs(spot.x), 54.) * (.8 + .4 * fine);
        vec3 turf = mix(vec3(.037, .098, .019), vec3(.064, .134, .026), patch_ * .8 + fine * .25);
        turf *= mix(1., blade, .62) * (1. + nap * 2.1);
        float bare = wear(spot);
        turf = mix(turf, vec3(.105, .088, .046) * (.55 + .5 * blade), bare * .62);
        float paint = lines(spot) * clamp(.95 - bare * .55 - (1. - smoothstep(.55, 1.15, blade)) * .28, 0., 1.);
        diffuseColor.rgb = mix(turf, vec3(.52, .55, .52) * (.8 + .2 * blade), paint);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 bump = texture2D(normalMap, spot / 2.1).xyz * 2. - 1.;
        bump.xy *= normalScale * (1. - smoothstep(16., 70., away));
        normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., -bump.y, 0.)).xyz);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.82, .95, bare);');
  };
  material.customProgramCacheKey = () => 'match-pitch';
  return material;
}

/** 场外：草皮外沿、深色塑胶跑道和水泥地。 */
function surroundMaterial(map) {
  const material = new MeshStandardMaterial({ map, roughness: .8, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 vSpot; ${NOISE}\n` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 spot = vSpot.xz; float speck = noise2(spot * 26.) * .5 + noise2(spot * 61.) * .5, stain = cloud(spot * .35);
      float grain = dot(texture2D(map, spot / 1.9).rgb, vec3(.33)) / .145;
      vec2 q = abs(spot) - vec2(56.6, 36.4);
      float out_ = max(q.x, q.y);
      vec3 rubber = vec3(.026, .029, .033) * (.75 + .5 * speck) * (.8 + .4 * stain);
      vec3 turf = vec3(.040, .086, .019) * grain;
      diffuseColor.rgb = mix(turf, rubber, smoothstep(-.02, .02, out_ - .02));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42), (1. - smoothstep(.04, .07, abs(out_ - .35))) * .7);`);
  };
  material.customProgramCacheKey = () => 'match-surround';
  return material;
}

/** 混凝土：浇筑接缝、流痕和台阶边缘的磨白。 */
function concreteMaterial(tint) {
  const material = new MeshStandardMaterial({ color: tint, roughness: .9 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSpot, vFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz; vFace = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = `varying vec3 vSpot, vFace; ${NOISE}\n` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 at = abs(vFace.y) > .5 ? vSpot.xz : vec2(abs(vFace.x) > .5 ? vSpot.z : vSpot.x, vSpot.y);
      float mottled = cloud(at * .8) * .6 + cloud(at * 5.) * .4;
      float drip = abs(vFace.y) > .5 ? 0. : noise2(vec2(at.x * 3.2, at.y * .25)) * noise2(vec2(at.x * .6, 3.));
      float joint = 1. - smoothstep(.01, .03, abs(fract(at.x / 5. + .5) - .5) * 5.);
      diffuseColor.rgb *= (.62 + .62 * mottled) * (1. - drip * .45) * (1. - joint * .5);`);
  };
  material.customProgramCacheKey = () => 'match-concrete';
  return material;
}

const tint = (geometry, color) => {
  const { count } = geometry.attributes.position, data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(data, i * 3);
  return geometry.setAttribute('color', new BufferAttribute(data, 3));
};

/** 看台台阶、四角和逐个座椅。 */
function stands() {
  const steps = [], seats = [], grid = new Matrix4(), local = new Matrix4(), color = new Color();
  const put = (list, w, h, d, x, y, z, shade) => { const box = new BoxGeometry(w, h, d).applyMatrix4(local.makeTranslation(x, y, z).premultiply(grid)); list.push(shade ? tint(box, shade) : box); };
  for (const stand of STANDS) {
    grid.makeRotationY(stand.yaw).setPosition(stand.x, 0, stand.z);
    for (let row = 0; row < ROWS; row++) {
      const more = cornerReach(stand, row), y = BASE + (row + 1) * ROW_H, z = -ROW_D * (row + .5), half = stand.len / 2 + more;
      put(steps, half * 2, y, ROW_D, 0, y / 2, z);
      // 座椅靠背按区块配色，过道处断开
      for (let from = -half; from < half; from += 15) {
        const left = Math.max(-half, Math.ceil((from + 300) / 15) * 15 - 300 - 7.5 + .7), right = Math.min(half, left + 13.6);
        if (right - left < .6) continue;
        const middle = (left + right) / 2, end = stand.side !== 0;
        color.set(end ? TEAM[stand.side < 0 ? 0 : 1].color : Math.floor((middle + 300) / 15) % 4 === 0 ? '#8fa0b8' : '#1d3054').multiplyScalar(end ? .5 : .8);
        put(seats, right - left, .34, .07, middle, y + .62, z - .27, color);
        put(seats, right - left, .06, .38, middle, y + .43, z - .06, color);
      }
    }
    // 前挡墙、扶手和直通四角的后墙
    const front = stand.len + cornerReach(stand, 0) * 2, whole = stand.len + cornerReach(stand, ROWS) * 2 + 2;
    put(steps, front, 2.1, .3, 0, 1.05, .15);
    put(steps, front, .1, .44, 0, 2.13, .15);
    put(steps, whole, 18, .6, 0, 9, -ROWS * ROW_D - 1.3);
  }
  return { steps: mergeGeometries(steps), seats: mergeGeometries(seats) };
}

/** 座椅条在着色器里切成一个个座位。 */
function seatMaterial() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .45 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vSpot;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      float along = abs(vSpot.x) > 65.9 && abs(vSpot.z) < abs(vSpot.x) - 18. ? vSpot.z : vSpot.x;
      float seat = abs(fract(along / .56) - .5) * 2.;
      diffuseColor.rgb *= mix(1., .12, smoothstep(.80, .90, seat)) * (1. - .35 * seat * seat);`);
  };
  material.customProgramCacheKey = () => 'match-seats';
  return material;
}

/** 包厢：玻璃后面有纵深的暖色房间和站着的人影。 */
function boxMaterial() {
  const material = new MeshStandardMaterial({ color: '#0b0e14', roughness: .15, metalness: .2 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vPane; varying vec3 vRay;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ahead = normalize(mat3(modelMatrix) * normal), side = normalize(cross(vec3(0., 1., 0.), ahead));
      vec3 world = (modelMatrix * vec4(position, 1.)).xyz, ray = world - cameraPosition;
      vPane = vec2(dot(world, side), uv.y); vRay = vec3(dot(ray, side), ray.y, -dot(ray, ahead));`);
    shader.fragmentShader = `varying vec2 vPane; varying vec3 vRay; ${NOISE}\n` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      float room = floor(vPane.x / 5.), kind = hash2(vec2(room, 3.)), wide = 5., tall = 1.8, deep = 3.2;
      vec3 at = vec3(fract(vPane.x / 5.) * wide, vPane.y * tall, 0.), dir = normalize(vRay);
      vec3 far_ = vec3(dir.x > 0. ? wide - at.x : -at.x, dir.y > 0. ? tall - at.y : -at.y, deep) / (dir + 1e-5);
      float hit = min(min(far_.x, far_.y), far_.z); vec3 end = at + dir * hit;
      vec3 warm = mix(vec3(1., .62, .30), vec3(1., .82, .58), hash2(vec2(room, 9.)));
      vec3 wall = hit == far_.z ? vec3(.42, .34, .27) : hit == far_.y ? (dir.y > 0. ? vec3(.9, .84, .74) : vec3(.12, .09, .07)) : vec3(.34, .28, .23);
      float lampy = exp(-pow(abs(fract(end.x / 1.25) - .5) * 2.6, 2.)) * exp(-(tall - end.y) * 1.3);
      vec3 inside = wall * warm * (.22 + 1.5 * lampy) * (kind < .16 ? .06 : .55 + .5 * hash2(vec2(room, 5.)));
      // 靠窗站着看球的人
      vec3 stood = at + dir * (.7 / max(dir.z, .05));
      float who = floor(stood.x / .72), there = step(.52, hash2(vec2(who + room * 13., 1.)));
      vec2 body = vec2((fract(stood.x / .72) - .5) * .72, stood.y - (hash2(vec2(who, room)) * .16 - .25));
      float shape_ = max(1. - smoothstep(.10, .12, length((body - vec2(0., 1.45)) * vec2(1., .82))), (1. - smoothstep(.17, .20, abs(body.x))) * step(body.y, 1.32));
      inside *= 1. - shape_ * there * .86;
      float bar = max(smoothstep(.94, .97, abs(fract(vPane.x / 2.5) - .5) * 2.), smoothstep(.90, .94, abs(vPane.y - .5) * 2.));
      totalEmissiveRadiance += inside * 1.25 * (1. - bar);`);
  };
  material.customProgramCacheKey = () => 'match-boxes';
  return material;
}

export function createGround(scene, { grass, grassNormal }, parts) {
  for (const texture of [grass, grassNormal]) { texture.wrapS = texture.wrapT = RepeatWrapping; texture.anisotropy = 16; }
  grass.colorSpace = SRGBColorSpace;
  const pitch = pitchMaterial({ grass, grassNormal }), surround = surroundMaterial(grass), concrete = concreteMaterial('#6d747f');
  const glass = boxMaterial(), chairs = seatMaterial(), shapes = stands();
  // 草皮、场外地面和包厢沿用原来的几何，只换材质；原件由写实层统一隐藏
  const over = [pitch, surround, glass].map((material, i) => {
    const source = parts.surfaces[i];
    const mesh = new Mesh(source.geometry, material);
    mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion);
    mesh.receiveShadow = source.receiveShadow; mesh.raycast = () => {};
    return mesh;
  });
  const steps = new Mesh(shapes.steps, concrete), seats = new Mesh(shapes.seats, chairs);
  steps.name = 'match-stands'; seats.name = 'match-seats';
  for (const mesh of [steps, seats]) { mesh.receiveShadow = true; mesh.raycast = () => {}; }
  scene.add(...over, steps, seats);
  return {
    dispose() {
      for (const mesh of [...over, steps, seats]) mesh.removeFromParent();
      for (const mesh of [steps, seats]) mesh.geometry.dispose();
      for (const material of [pitch, surround, concrete, glass, chairs]) material.dispose();
    },
  };
}
