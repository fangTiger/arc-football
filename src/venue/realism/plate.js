// 离线渲染底图：把 Blender 路径追踪的画面从场所机位投射回真实几何。光照和反射都在底图里，运行时只补人物的影子。
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DepthTexture, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, NoColorSpace, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, UniformsLib, UniformsUtils, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three';
import { meshKey } from './mesh-key.js';
import { fetchPack } from '../../world/unpack.js';

// 混合方式写数值 0（NoBlending）：three 随首包加载，少引一个名字就少占首包
const DEPTH = 2048, GLARE = '1.8', WIDE = '1.35'; // WIDE：背景图视野相对底图的倍数

export async function loadPlate(id, base, textures) {
  const at = `${base}venue/plate/${id}`;
  const fetched = async (name, read) => { const answer = await fetch(at + name); if (!answer.ok) throw new Error(`${id} 底图缺少 ${name}`); return answer[read](); };
  const about = fetched('.json', 'json');
  const [info, bytes, map, back, side, { MeshoptDecoder }] = await Promise.all([about, fetchPack(at + '.pack'), textures.loadAsync(at + '.webp'),
    about.then(({ back }) => back ? textures.loadAsync(at + '-back.webp') : null), about.then(({ sides }) => sides ? textures.loadAsync(at + '-side.webp') : null), import('three/addons/libs/meshopt_decoder.module.js')]);
  await MeshoptDecoder.ready;
  const position = new Uint16Array(info.vertices * 4), index = new Uint32Array(info.indices);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(position.buffer), info.vertices, 8, new Uint8Array(bytes, 0, info.split));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), info.indices, 4, new Uint8Array(bytes, info.split));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  for (const image of [map, back, side]) if (image) Object.assign(image, { colorSpace: NoColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 });
  return { info, geometry, map, back, side };
}

const vertexShader = `
  uniform float step_; uniform vec3 low;
  varying vec3 vPlace;
  #include <common>
  #include <shadowmap_pars_vertex>
  void main() {
    vec3 transformed = SKY == 1 ? position : position * step_ + low;
    vec4 worldPosition = modelMatrix * vec4( transformed, 1. );
    vPlace = worldPosition.xyz;
    vec3 objectNormal = vec3( 0., 1., 0. ), transformedNormal = normalMatrix * objectNormal;
    #if NUM_DIR_LIGHT_SHADOWS > 0
      #include <shadowmap_vertex>
    #endif
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
    if ( SKY == 1 ) gl_Position.z = gl_Position.w * .999999;
  }`;
const fragmentShader = `
  uniform sampler2D map, back, depth; uniform mat4 home; uniform vec2 fold; uniform float shade, near, far, level;
  #if SIDES > 0
    uniform sampler2D side, sideDepth; uniform mat4 sideHome[ SIDES ]; uniform float lean[ SIDES ];
  #endif
  varying vec3 vPlace;
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  // 底图按 x/(1+x) 压缩再转 sRGB，这里还原成线性高动态范围。灯泡一类限到 GLARE，免得泛光盖住周围
  vec3 decode( vec3 c ) { c = mix( c / 12.92, pow( ( c + .055 ) / 1.055, vec3( 2.4 ) ), step( .04045, c ) ); c /= max( 1. - c, .03 ); return c / max( 1., max( c.r, max( c.g, c.b ) ) / GLARE ); }
  vec3 behind( vec2 at ) { return decode( texture2D( back, clamp( ( at - .5 ) / WIDE + .5, .001, .999 ) ).rgb ); }
  float distanceAt( vec2 at ) { return -perspectiveDepthToViewZ( texture2D( depth, at ).r, near, far ); }
  void main() {
    // 高楼超出底图的楼层与下面同样，按层高折回去取色
    vec3 place = vPlace;
    if ( SKY == 0 && fold.y > 0. && place.y > fold.x ) place.y = fold.x - fold.y + mod( place.y - fold.x, fold.y );
    vec4 vHome = home * vec4( place, 1. );
    vec2 at = vHome.xy / vHome.w * .5 + .5;
    vec3 colour;
    if ( SKY == 1 ) colour = BACK == 1 ? behind( at ) : decode( texture2D( map, clamp( at, .001, .999 ) ).rgb );
    else {
      // 镜头离开原机位后，原来被挡住的地方在底图里是别的物体，改取附近深度相符的颜色
      // 轮廓线上相邻一格深度相符也算对得上，否则边缘会出现断续的噪点
      float own = vHome.w, slack = .03 + own * .008 + fwidth( own ) * 2.5; vec2 best = at, grid = 1.2 / vec2( textureSize( depth, 0 ) );
      float error = abs( distanceAt( at ) - own );
      for ( int i = 0; i < 4 && error > slack; i ++ ) error = min( error, abs( distanceAt( at + grid * vec2( i < 2 ? i * 2 - 1 : 0, i < 2 ? 0 : i * 2 - 5 ) ) - own ) );
      float first = error;
      // 水面被前景挡住的地方和轮廓边上，取背景图里没有遮挡的水面
      float rim = error;
      if ( BACK == 1 && place.y < -5. ) for ( int i = 0; i < 8; i ++ ) rim = max( rim, abs( distanceAt( at + grid * 2.5 * vec2( cos( float( i ) * .785 ), sin( float( i ) * .785 ) ) ) - own ) - own * .03 );
      bool open = BACK == 1 && place.y < -5. && ( rim > slack || abs( at.x - .5 ) > .497 );
      if ( error > slack && ! open ) for ( int i = 0; i < 24; i ++ ) {
        float a = float( i ) * 2.4, r = .0012 * pow( 1.21, float( i ) ); vec2 near_ = at + r * vec2( cos( a ), sin( a ) * 1.9 ); float e = abs( distanceAt( near_ ) - own );
        if ( e < error * .6 ) { error = e; best = near_; if ( e < slack ) break; }
      }
      #if SIDES > 0
        // 推近机位另有侧图：主图里被挡住的面改从侧图取色，镜头越靠近侧图机位越以侧图为准
        vec3 aside = vec3( 0. ); float trust = -1.;
        for ( int i = 0; i < SIDES; i ++ ) {
          vec4 q = sideHome[ i ] * vec4( place, 1. ); vec2 on = q.xy / q.w * .5 + .5;
          if ( q.w < .1 || max( abs( on.x - .5 ), abs( on.y - .5 ) ) > .495 || lean[ i ] < trust ) continue;
          vec2 cell = vec2( on.x, ( on.y + float( i ) ) / float( SIDES ) );
          if ( abs( -perspectiveDepthToViewZ( textureLod( sideDepth, cell, 0. ).r, near, far ) - q.w ) < slack ) { trust = lean[ i ]; aside = decode( textureLod( side, cell, 0. ).rgb ); }
        }
      #endif
      colour = open ? behind( at ) : decode( best == at ? texture2D( map, at ).rgb : textureLod( map, best, 2. ).rgb );
      #if SIDES > 0
        if ( trust >= 0. ) colour = mix( colour, aside, first > slack ? 1. : trust );
      #endif
      colour *= mix( shade, 1., getShadowMask() );
    }
    gl_FragColor = vec4( colour * level, 1. );
  }`;

/** 镜头离侧图机位多近才以侧图为准：走完大半路程开始过渡，到位时为 1。 */
export const lean = share => { const k = Math.min(1, Math.max(0, (.6 - share) / .5)); return k * k * (3 - 2 * k); };

/** 隐藏已被底图取代的原网格。仍留在场景里，点选和悬停照常命中。 */
export function hideOriginals(scene, keys) {
  const known = new Set(keys), blank = new MeshBasicMaterial({ visible: false }), changed = [];
  scene.updateMatrixWorld(true);
  scene.traverse(mesh => {
    // 数量为零的批次会随数据出现，底图里没有它们
    if (!mesh.isMesh || (mesh.isInstancedMesh && !mesh.count) || !known.has(meshKey(mesh))) return;
    changed.push([mesh, mesh.material, mesh.castShadow]);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => blank) : blank;
    mesh.castShadow = false;
  });
  // 原来的灯色仍由场所控制，拿最亮的一种和进场时相比，得出当前明暗
  const lamp = changed.map(([, material]) => material).filter(material => material.isMeshBasicMaterial).sort((a, b) => b.color.r - a.color.r)[0], bright = lamp?.color.r;
  return { count: changed.length, level: () => bright ? lamp.color.r / bright : 1, restore() { for (const [mesh, material, cast] of changed) if ([mesh.material].flat()[0] === blank) { mesh.material = material; mesh.castShadow = cast; } blank.dispose(); } };
}

export function mountPlate({ info, geometry, map, back, side }, scene, renderer, { shade = .5, shine, dims } = {}) {
  const [half, tall] = info.half, group = new Group(), hidden = hideOriginals(scene, info.hide);
  group.name = 'venue-plate';
  const view = new PerspectiveCamera(Math.atan(tall) * 360 / Math.PI, half / tall, .1, 400);
  view.matrixAutoUpdate = false;
  view.matrix.fromArray(info.camera);
  view.updateMatrixWorld(true);
  const target = new WebGLRenderTarget(DEPTH, Math.round(DEPTH * tall / half), { minFilter: NearestFilter, magFilter: NearestFilter });
  target.depthTexture = new DepthTexture(target.width, target.height, UnsignedIntType);
  const uniforms = { ...UniformsUtils.clone(UniformsLib.lights), map: { value: map }, back: { value: back ?? map }, depth: { value: target.depthTexture }, home: { value: new Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse) }, step_: { value: info.step }, low: { value: info.low }, shade: { value: shade }, level: { value: 1 }, fold: { value: info.fold ?? [0, 0] }, near: { value: view.near }, far: { value: view.far } };
  const sides = side ? info.sides : [];
  const make = (sky, extra) => new ShaderMaterial({ uniforms, vertexShader, fragmentShader, defines: { SKY: sky, BACK: back ? 1 : 0, SIDES: sky ? 0 : sides.length, GLARE, WIDE }, lights: true, blending: 0, toneMapped: false, fog: false, ...extra });
  const eyes = sides.map(({ camera }) => new Vector3().fromArray(camera, 12)), home = new Vector3().fromArray(info.camera, 12), at = new Vector3();
  let aside;
  if (sides.length) {
    const tall_ = Math.round(1536 * sides[0].half[1] / sides[0].half[0]);
    aside = new WebGLRenderTarget(1536, tall_ * sides.length, { minFilter: NearestFilter, magFilter: NearestFilter });
    aside.depthTexture = new DepthTexture(aside.width, aside.height, UnsignedIntType);
    aside.scissorTest = true;
    Object.assign(uniforms, { side: { value: side }, sideDepth: { value: aside.depthTexture }, sideHome: { value: [] }, lean: { value: sides.map(() => 0) } });
  }
  const surface = make(0, { side: 2 }), backdrop = make(1, { side: BackSide, depthWrite: false });
  const body = new Mesh(geometry, surface), sky = new Mesh(new SphereGeometry(60, 48, 24), backdrop);
  body.receiveShadow = true;
  sky.position.fromArray(info.camera, 12);
  // 单独的背景图：默认远到不随镜头位置错开；写了米数就放在那个距离，与桥头等近处的件对齐
  if (back) sky.scale.setScalar(info.back > 1 ? info.back / 60 : 1e4);
  sky.renderOrder = -10;
  for (const mesh of [body, sky]) { mesh.frustumCulled = false; mesh.raycast = () => {}; }
  // 从原机位存一张深度，用来判断底图上的颜色属不属于当前表面
  const probe = new Scene(), plain = new ShaderMaterial({ uniforms: { step_: uniforms.step_, low: uniforms.low }, side: 2, vertexShader: 'uniform float step_; uniform vec3 low; void main() { gl_Position = projectionMatrix * viewMatrix * vec4( position * step_ + low, 1. ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' }), stand = new Mesh(geometry, plain);
  stand.frustumCulled = false;
  probe.add(stand);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(probe, view);
  for (const [i, { camera, half: [w, h] }] of sides.entries()) {
    const look = new PerspectiveCamera(Math.atan(h) * 360 / Math.PI, w / h, view.near, view.far), area = [0, i * aside.height / sides.length, aside.width, aside.height / sides.length];
    look.matrixAutoUpdate = false;
    look.matrix.fromArray(camera);
    look.updateMatrixWorld(true);
    uniforms.sideHome.value.push(new Matrix4().multiplyMatrices(look.projectionMatrix, look.matrixWorldInverse));
    aside.viewport.set(...area);
    aside.scissor.set(...area);
    renderer.setRenderTarget(aside);
    renderer.clear();
    renderer.render(probe, look);
  }
  renderer.setRenderTarget(before);
  plain.dispose();
  group.add(body, sky);
  scene.add(group);
  // 会随数据明暗的灯窗叠加在底图上，暗的时候露出底图里的玻璃
  const lit = [];
  if (shine) scene.traverse(mesh => { if (mesh.isMesh && shine(mesh)) { lit.push([mesh.material, mesh.material.blending, mesh.material.depthWrite]); Object.assign(mesh.material, { blending: AdditiveBlending, depthWrite: false, transparent: true, needsUpdate: true }); } });
  const { fog } = scene;
  return {
    hidden: hidden.count, triangles: info.indices / 3,
    /** 场所调暗灯光时底图跟着暗下来 */
    update(camera) {
      if (dims) uniforms.level.value = hidden.level();
      if (eyes.length && camera) { camera.getWorldPosition(at); eyes.forEach((eye, i) => { uniforms.lean.value[i] = lean(at.distanceTo(eye) / home.distanceTo(eye)); }); }
    },
    dispose() {
      group.removeFromParent();
      hidden.restore();
      scene.fog = fog;
      for (const [material, blending, depthWrite] of lit) Object.assign(material, { blending, depthWrite, transparent: false, needsUpdate: true });
      for (const extra of [back, side, aside, aside?.depthTexture]) extra?.dispose();
      for (const resource of [geometry, map, target, target.depthTexture, surface, backdrop, sky.geometry]) resource.dispose();
    },
  };
}
