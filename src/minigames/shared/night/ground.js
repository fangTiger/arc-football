// 地面：真实沥青与铺砖、路缘、标线和积水。俯视游戏用灯图算反光，平视的大道和江面用镜面倒影。
import { Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { COMMON } from './kit.js';

const vertexShader = `varying vec3 vAt; uniform mat4 textureMatrix; varying vec4 vMirror;
  void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vMirror = textureMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * w; }`;

const SURFACE = `${COMMON}
  uniform float uMetre, uSnow, uTime, uPulse, uPaveTone; uniform vec3 uBounce; uniform vec4 uArea; uniform vec2 uShift;
  uniform sampler2D uLamps, uSources, uRoad, uRoadN, uPave, uPaveN; varying vec3 vAt; varying vec4 vMirror;
  float line1(float d, float half_) { float w = max(fwidth(d), .002); return 1. - smoothstep(half_ - w * .5, half_ + w, abs(d)); }
  float box1(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
`;

/**
 * layout 是一段 GLSL：void layout_(vec2 p, inout float walk, inout float kerb, inout vec4 paint, inout float wet)。
 * p 为场景坐标；walk 为 1 时是人行铺砖，kerb 为路缘石，paint 为标线颜色和覆盖度，wet 为积水多少。
 */
export function groundMaterial(mood, textures, layout, { mirror = false, tile = 1 } = {}) {
  const { dispose, ...maps } = textures;
  return new ShaderMaterial({
    uniforms: { ...mood, ...maps, uShift: { value: new Vector2() }, textureMatrix: { value: new Matrix4() }, tDiffuse: { value: null }, color: { value: null } }, vertexShader,
    fragmentShader: `${SURFACE} ${mirror ? 'uniform sampler2D tDiffuse;' : ''} ${layout}
      void main() {
        vec2 p = vAt.xz + uShift, m = p * uMetre * ${tile.toFixed(2)}; float away = distance(cameraPosition, vAt);
        float walk = 0., kerb = 0., wet = smoothstep(.46, .66, cloud1(m * .09 + 4.)); vec4 paint = vec4(0.);
        layout_(p, walk, kerb, paint, wet);
        vec2 turned = mat2(.8, -.6, .6, .8) * m; float far = smoothstep(18., 60., away * uMetre);
        vec3 road = mix(texture2D(uRoad, m / 3.1).rgb, texture2D(uRoad, turned / 8.7).rgb, .30 + .4 * far), slab = texture2D(uPave, m / 2.4).rgb;
        vec3 bumpR = texture2D(uRoadN, m / 3.1).xyz * 2. - 1., bumpP = texture2D(uPaveN, m / 2.4).xyz * 2. - 1.;
        float stain = cloud1(m * .16), crack = smoothstep(.012, .0, abs(noise1(m * .32 + noise1(m * 1.1) * .8) - .5)) * step(.62, noise1(m * .05 + 9.));
        vec3 base = mix(mix(road, vec3(dot(road, vec3(.333))), .7) * vec3(.90, .96, 1.08) * mix(.34, .58, stain) * (1. - crack * .3), slab * mix(.52, .80, stain) * uPaveTone, walk);
        base = mix(base, vec3(.30, .29, .28) * (.7 + .5 * noise1(m * 6.)), kerb);
        paint.a *= mix(.62, 1., noise1(m * 3.7)) * (1. - crack); base = mix(base, paint.rgb, paint.a * .82);
        wet *= mix(1., .55, walk) * (1. - kerb);
        vec2 bump = mix(bumpR.xy, bumpP.xy, walk) * mix(.9, .12, wet) * (1. - far * .8);
        vec3 n = normalize(vec3(bump.x, 1., -bump.y)), e = normalize(cameraPosition - vAt), r = reflect(-e, n);
        vec2 at = (vAt.xz - uArea.xy) * uArea.zw; vec3 pool = texture2D(uLamps, at).rgb;
        base *= mix(1., .55, wet * .8);
        // 雪只积在人行道和路缘，车道上只剩薄薄一层霜
        float snow = uSnow * max(smoothstep(.40, .62, cloud1(m * .31) + .24) * walk, max(kerb * .9, .16 * smoothstep(.5, .8, cloud1(m * .5)) * (1. - walk))); base = mix(base, vec3(.40, .45, .53), snow); wet *= 1. - snow;
        vec3 light = pool * (.72 + .3 * n.x) + uBounce * .10 + vec3(.046, .054, .084);
        float fresnel = .03 + .97 * pow(1. - max(dot(n, e), 0.), 5.), gloss = mix(.16, 1., wet);
        ${mirror ? `
        // 镜面倒影随粗糙度竖向拉长
        vec2 uv = vMirror.xy / vMirror.w; vec3 seen = vec3(0.); float stretch = mix(.075, .018, wet);
        for (int i = 0; i < 6; i++) { float k = (float(i) + hash1(gl_FragCoord.xy + float(i))) / 6. - .3; seen += texture2D(tDiffuse, uv + bump * .05 + vec2((hash1(gl_FragCoord.yx + float(i) * 3.) - .5) * .008, k * stretch)).rgb; }
        vec3 shine = seen / 6. * mix(.34, .92, wet) * (.22 + .78 * fresnel) * 1.5;` : `
        // 光源在湿地上拉出朝向镜头的光带
        vec3 shine = vec3(0.); vec2 step_ = r.xz / max(r.y, .18) / uMetre;
        for (int i = 0; i < 5; i++) { float h = 1.4 + float(i) * 1.5 + hash1(gl_FragCoord.xy + float(i)) * 1.5; shine += texture2D(uSources, at + step_ * h * uArea.zw).rgb; }
        shine = shine / 5. * gloss * (.16 + fresnel) * 1.5 + mix(uHaze, vec3(.02, .026, .05), .5) * gloss * (.10 + fresnel);`}
        vec3 c = hazed(base * light + shine * (1. - walk * .35) * (1. + .25 * uPulse), away);
        c += (hash1(gl_FragCoord.xy + 5.) - .5) * .003;
        gl_FragColor = vec4(film(c), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** 俯视街面。 */
export function createGround(mood, textures, layout, { width, depth, x = 0, y = 0, z = 0, tile } = {}) {
  const mesh = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), groundMaterial(mood, textures, layout, { tile }));
  mesh.position.set(x, y, z); mesh.name = 'night-ground';
  return mesh;
}

/** 带镜面倒影的平面。倒影只画第 1 层里的背景，不重复画角色和特效。 */
export function createMirror(material, { width, depth, x = 0, y = 0, z = 0, size = [960, 540] }) {
  const shader = { name: 'night-mirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: material.vertexShader, fragmentShader: material.fragmentShader };
  const mesh = new Reflector(new PlaneGeometry(width, depth), { shader, textureWidth: size[0], textureHeight: size[1], clipBias: .003, multisample: 0 });
  // Reflector 会复制一份 uniforms，这里换回共用的那份，倒影贴图和矩阵沿用它自己的
  const own = mesh.material.uniforms;
  mesh.material.uniforms = { ...material.uniforms, color: own.color, tDiffuse: own.tDiffuse, textureMatrix: own.textureMatrix };
  material.dispose();
  mesh.camera.layers.set(1);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.name = 'night-mirror';
  return mesh;
}

/** 江面：多层波纹扰动的倒影。 */
export function waterMaterial(mood) {
  return new ShaderMaterial({
    uniforms: { ...mood, textureMatrix: { value: new Matrix4() }, tDiffuse: { value: null }, color: { value: null } }, vertexShader,
    fragmentShader: `${COMMON} uniform sampler2D tDiffuse; uniform float uTime, uSnow; uniform vec3 uBounce; varying vec3 vAt; varying vec4 vMirror;
      float wave(vec2 p) { return noise1(p * .5 + vec2(uTime * .22, uTime * .1)) * .5 + noise1(p * 1.3 - vec2(uTime * .30, -uTime * .16)) * .3 + noise1(p * 3.1 + vec2(uTime * .4, uTime * .5)) * .2; }
      void main() {
        vec2 p = vAt.xz; float away = distance(cameraPosition, vAt), d = .25, h = wave(p);
        vec2 slope = vec2(wave(p + vec2(d, 0.)) - h, wave(p + vec2(0., d)) - h) / d * mix(.55, .12, smoothstep(20., 160., away));
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y)), e = normalize(cameraPosition - vAt); vec2 uv = vMirror.xy / vMirror.w; vec3 seen = vec3(0.);
        for (int i = 0; i < 7; i++) { float k = (float(i) + hash1(gl_FragCoord.xy + float(i))) / 7. - .35; seen += texture2D(tDiffuse, uv + vec2(slope.x * .05, slope.y * .10 + k * .11)).rgb; }
        float fresnel = .06 + .94 * pow(1. - max(dot(n, e), 0.), 4.);
        vec3 c = vec3(.006, .013, .022) + uBounce * .012 + seen / 7. * (.16 + .84 * fresnel) * 1.05;
        gl_FragColor = vec4(film(hazed(c, away)), 1.);
        #include <colorspace_fragment>
      }`,
  });
}
