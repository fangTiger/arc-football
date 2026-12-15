// FX 结算时，一条紧贴街区的抛物线光带把汇兑所连到体育场。
import { AdditiveBlending, DoubleSide, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';

import { BRIDGE_VEHICLE_LIMIT, createBridgeTraffic } from '../venue/bridge/traffic.js';
import { createVehicleMeshes } from '../venue/bridge/vehicles.js';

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

// 城市侧为桥面首点。地图使用居中的双向车辙，转弯只表现造币厂方向。
export function buildBridgeFlow(scene, bridge, mint) {
  const traffic = createBridgeTraffic(BRIDGE_VEHICLE_LIMIT);
  const display = createVehicleMeshes(scene, BRIDGE_VEHICLE_LIMIT);
  const path = bridge.pts.map(([x, z], index) => new Vector3(x, bridge.y[index] + .7, z));
  const bridgeStart = path[0], ramp = mint.clone().sub(bridgeStart).setY(0).normalize();
  const pos = new Vector3(), tangent = new Vector3();
  const speed = { truck: .11, sports: .15, van: .12 };
  let last = {}, started = -Infinity;
  const lead = {};

  return {
    add(events) {
      traffic.add(events.filter(event => event.kind === 'bridge' && !event.backfilled)
        .map(({ payload, animate }) => ({ ...payload, animate })));
    },
    lead: direction => lead[direction],
    clear() { delete lead.in; delete lead.out; traffic.clear(); last = {}; started = -Infinity; display.begin(); display.end(); },
    update(time, visible = true) {
      if (time - started > .22) {
        const entry = traffic.next();
        if (entry) {
          const { direction } = entry.action;
          started = time;
          entry.start = Math.max(time, (last[direction] ?? -Infinity) + .68);
          last[direction] = entry.start;
        }
      }
      display.begin();
      delete lead.in;
      delete lead.out;
      const active = traffic.active;
      for (let i = active.length - 1; i >= 0; i--) {
        const entry = active[i], { action } = entry;
        const phase = (time - entry.start) * speed[action.vehicle], incoming = action.direction === 'in';
        if (phase < 0) continue;
        if (phase > 1 + (action.supplyRef ? .12 : 0)) { active.splice(i, 1); continue; }
        if (!visible) continue;

        const along = Math.min(1, phase), u = (incoming ? 1 - along : along) * (path.length - 1);
        const index = Math.min(path.length - 2, Math.floor(u));
        pos.copy(path[index]).lerp(path[index + 1], u - index);
        tangent.copy(path[index + 1]).sub(path[index]).setY(0).normalize().multiplyScalar(incoming ? -1 : 1);
        const offset = bridge.w * .23;
        pos.x -= tangent.z * offset;
        pos.z += tangent.x * offset;
        // 配对出城车辆过桥后在对岸转向造币厂方位；入城车辆在城市桥头转向。
        if (phase > 1) {
          const turn = Math.min(1, (phase - 1) * 26);
          tangent.lerp(ramp, turn).normalize();
          pos.addScaledVector(tangent, (phase - 1) * 1300);
          pos.y = Math.max(.8, pos.y - (phase - 1) * 22);
        }
        lead[action.direction] ??= { position: pos.clone(), yaw: Math.atan2(tangent.x, tangent.z) };
        display.add(entry, pos.x, pos.y, pos.z, Math.atan2(tangent.x, tangent.z), 2.2);
      }
      display.end();
    },
  };
}
