// FX 结算时，一条紧贴街区的抛物线光带把汇兑所连到体育场。
import { AdditiveBlending, DoubleSide, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';

export function buildFxFlow(from, to) {
  const vertices = [], uvs = [], indices = [];
  const steps = 64, length = from.distanceTo(to);
  const delta = to.clone().sub(from);
  const side = new Vector3(delta.z, 0, -delta.x).normalize().multiplyScalar(3.2);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, point = from.clone().lerp(to, u);
    point.y += 300 * u * (1 - u);
    vertices.push(...point.clone().sub(side).toArray(), ...point.add(side).toArray());
    uvs.push(u, -1, u, 1);
    if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const geometry = new BufferGeometry().setIndex(indices)
    .setAttribute('position', new Float32BufferAttribute(vertices, 3))
    .setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  const material = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { time: { value: 0 }, strength: { value: 0 }, lengthM: { value: length } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,strength,lengthM;varying vec2 vUv;
      void main(){
        float u=vUv.x, h=fract(u*lengthM/110.-time*.55);
        float a=(.24+1.4*smoothstep(.82,.99,h))*smoothstep(0.,.05,u)*(1.-smoothstep(.9,1.,u));
        a*=strength*(1.-smoothstep(.2,1.,abs(vUv.y)));
        gl_FragColor=vec4(mix(vec3(.35,.55,1.5),vec3(1.9,1.05,.35),u)*a,a);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.visible = false;
  return { mesh, update(time, strength) { mesh.visible = strength > 0; material.uniforms.time.value = time; material.uniforms.strength.value = strength; } };
}
