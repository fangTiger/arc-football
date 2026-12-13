import {
  AdditiveBlending, Color, ConeGeometry, DoubleSide, Euler, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, Quaternion, ShaderMaterial, Vector3, Vector4,
} from 'three';

const ZERO_RCS = [0, 0, 0, 0];
const NO_CLIP = 1000000;
const clamp = value => Math.min(1, Math.max(0, value));

function flameGeometry(car) {
  const model = car.getObjectByName('roam-roadster');
  const unit = model?.scale.x ?? 1;
  const modelX = model?.position.x ?? 0;
  const modelZ = model?.position.z ?? 0;
  const reverse = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  const direction = new Quaternion(), rotation = new Euler();
  const spots = [], quats = [], profiles = [];

  // Mars Roadster 的附件在车头 -Z 的车身下，本地车头 +Z。两边都以车底为高度零点。
  function nozzle(x, y, z, pitch, roll, powerIndex, outer, core) {
    direction.setFromEuler(rotation.set(pitch, 0, roll)).premultiply(reverse);
    for (const [i, [radius, length]] of [outer, core].entries()) {
      spots.push(modelX - x * unit, y * unit, modelZ - z * unit);
      quats.push(direction.x, direction.y, direction.z, direction.w);
      profiles.push(radius * unit, length * unit, powerIndex, i);
    }
  }
  for (const x of [-.5, -.17, .17, .5]) nozzle(x, .38, 2.2, Math.PI / 2, 0, 0, [.065, 1.4], [.03, .55]);
  // 源坐标位于 GLB 的轮胎内。出口移到相邻底板下方，低空裁短时仍露出喷焰。
  for (const [y, z] of [[.11, -1.45], [.13, 1.3]]) for (const x of [-.52, .52]) {
    nozzle(x, y, z, Math.PI, 0, 1, [.1, 2.6], [.045, 1]);
  }
  // 顺序与原版一致，前左、前右、后左、后右。
  for (const [i, [x, z]] of [[-.97, -1.2], [.97, -1.2], [-.97, 1.35], [.97, 1.35]].entries()) {
    nozzle(x, .58, z, 0, -Math.sign(x) * Math.PI / 2, i + 2, [.08, 1.3], [.034, .55]);
  }

  const cone = new ConeGeometry(1, 1, 20, 1, true);
  const geometry = new InstancedBufferGeometry().copy(cone);
  cone.dispose();
  geometry.instanceCount = spots.length / 3;
  geometry.setAttribute('aNozzle', new InstancedBufferAttribute(new Float32Array(spots), 3));
  geometry.setAttribute('aOrientation', new InstancedBufferAttribute(new Float32Array(quats), 4));
  geometry.setAttribute('aPlume', new InstancedBufferAttribute(new Float32Array(profiles), 4));
  return geometry;
}

function flameMaterial() {
  return new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, forceSinglePass: true,
    uniforms: {
      uBlue: { value: new Color('#9fdcff') }, uTime: { value: 0 },
      uTail: { value: 0 }, uLift: { value: 0 }, uClip: { value: NO_CLIP },
      uRcs: { value: new Vector4() },
    },
    vertexShader: `
      attribute vec3 aNozzle;
      attribute vec4 aOrientation, aPlume;
      uniform float uTail, uLift, uClip;
      uniform vec4 uRcs;
      varying vec2 vUv;
      varying vec3 vN, vV;
      varying float vPower, vCore;
      vec3 rotateVector(vec3 v, vec4 q) {
        return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v);
      }
      void main() {
        int port = int(aPlume.z + .5);
        vPower = port == 0 ? uTail : port == 1 ? uLift : uRcs[port - 2];
        if (vPower <= .01) {
          gl_Position = vec4(2., 2., 2., 1.);
          return;
        }
        float reach = 1000000.;
        if (port == 1) {
          vec3 axis = rotateVector(vec3(0., 1., 0.), aOrientation);
          float down = max(.12, -(modelMatrix * vec4(axis, 0.)).y);
          float nozzleHeight = uClip - .16 + (modelMatrix * vec4(aNozzle, 0.)).y;
          reach = max(0., nozzleHeight / down);
        }
        float stretch = min(.4 + .6 * vPower, max(.12, (reach + .15) / aPlume.y));
        vec3 shape = vec3(aPlume.x, aPlume.y * stretch, aPlume.x);
        vec3 local = rotateVector((position + vec3(0., .5, 0.)) * shape, aOrientation);
        vec4 mv = modelViewMatrix * vec4(aNozzle + local, 1.);
        vN = normalize(normalMatrix * rotateVector(normal / shape, aOrientation));
        vV = normalize(-mv.xyz);
        vUv = uv;
        vCore = aPlume.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uBlue;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vN, vV;
      varying float vPower, vCore;
      void main() {
        float along = clamp(1. - vUv.y, 0., 1.);
        vec3 n = vN / max(length(vN), 1e-4), v = vV / max(length(vV), 1e-4);
        float rim = pow(clamp(abs(dot(n, v)), 1e-4, 1.), 1.4);
        float flick = .85 + .15 * sin(uTime * 90. + vUv.y * 30.) * sin(uTime * 53.);
        float a = pow(max(along, 1e-4), 1.6) * rim * vPower * flick;
        vec3 col = mix(uBlue, vec3(1.), max(vCore, pow(max(along, 1e-4), 5.)));
        gl_FragColor = vec4(clamp(col * a * 1.4, 0., 8.), 1.);
      }`,
  });
}

export function createThrust({ car }) {
  const geometry = flameGeometry(car), material = flameMaterial();
  const flame = new Mesh(geometry, material);
  flame.name = 'roam-thrust';
  flame.frustumCulled = false;
  flame.renderOrder = 10;
  car.add(flame);

  const { uTime, uTail, uLift, uClip, uRcs } = material.uniforms;
  let warmed = false;
  flame.onBeforeRender = () => { warmed = true; };
  function update({ thrust = 0, lift = 0, rcs = ZERO_RCS, liftClip = Infinity, time = 0 } = {}) {
    uTime.value = time;
    uTail.value = clamp(thrust);
    uLift.value = clamp(lift);
    uClip.value = Math.min(NO_CLIP, liftClip);
    uRcs.value.set(clamp(rcs[0]), clamp(rcs[1]), clamp(rcs[2]), clamp(rcs[3]));
    flame.visible = !warmed || Math.max(uTail.value, uLift.value, uRcs.value.x, uRcs.value.y, uRcs.value.z, uRcs.value.w) > .01;
  }
  return {
    update,
    reset() { update(); },
    dispose() {
      flame.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
