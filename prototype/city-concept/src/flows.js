// 数据流：场所之间的发光弧线，脉冲沿线移动表示跨场所事件；全部合并成一个网格（一次绘制）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** links: [{ from: Vector3, to: Vector3, a: color, b: color, speed, width, lift }] */
export function buildFlows(links, { radial = 6, step = 3 } = {}) {
  const geos = links.map((l) => {
    const d = l.from.distanceTo(l.to), mid = l.from.clone().lerp(l.to, .5); mid.y += l.lift ?? (d * .22 + 18);
    const curve = new THREE.QuadraticBezierCurve3(l.from, mid, l.to);
    const g = new THREE.TubeGeometry(curve, Math.max(24, Math.round(d / step)), l.width ?? 1, radial, false);
    const n = g.attributes.position.count, A = new THREE.Color(l.a), B = new THREE.Color(l.b ?? l.a);
    const fill = (c) => new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3);
    g.setAttribute('aA', fill(A)); g.setAttribute('aB', fill(B));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(n).fill(l.speed ?? .35), 1));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(n).fill(l.intensity ?? 1), 1));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(n).fill(d), 1));
    return g;
  });
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 } },
    vertexShader: `attribute vec3 aA; attribute vec3 aB; attribute float aS; attribute float aK; attribute float aL;
      varying vec3 vC; varying float vU; varying float vS; varying float vK; varying float vL;
      void main(){ vC=mix(aA,aB,uv.x); vU=uv.x; vS=aS; vK=aK; vL=aL; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float t; varying vec3 vC; varying float vU; varying float vS; varying float vK; varying float vL;
      void main(){
        float p = fract(vU * vL / 110. - t * vS);
        float head = smoothstep(.86, .99, p) * (1. - smoothstep(.99, 1., p));
        float ends = smoothstep(0., .05, vU) * smoothstep(1., .9, vU);
        float a = (.22 + head * 1.25) * ends * vK;
        gl_FragColor = vec4(vC * a * 1.25 + vec3(head * ends * vK * .18), a); }` });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, update(t) { mat.uniforms.t.value = t; } };
}
