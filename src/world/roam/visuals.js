import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { roadSurfaceHeight } from './drive.js';

const ROLL_PIVOT_HEIGHT = .62;

function boxCar() {
  const car = new Group(), box = new BoxGeometry();
  const paint = new MeshStandardMaterial({ color: '#556365', emissive: '#3e5863', emissiveIntensity: .52, metalness: .62, roughness: .29 });
  const rubber = new MeshStandardMaterial({ color: '#151519', roughness: .96 });
  const glass = new MeshStandardMaterial({ color: '#1a2838', emissive: '#12202e', emissiveIntensity: .45, metalness: .42, roughness: .24 });
  const trim = new MeshStandardMaterial({ color: '#ae9270', metalness: .7, roughness: .4 });
  const head = new MeshBasicMaterial({ color: '#ffd7a5' });
  const tail = new MeshBasicMaterial({ color: '#ff583f' });
  function part(material, x, y, z, width, height, length) {
    const mesh = new Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, length);
    if (material === rubber) mesh.userData.roamWheel = true;
    car.add(mesh);
    return mesh;
  }
  part(paint, 0, .66, 0, 2.3, .67, 4.76);
  part(glass, 0, 1.24, -.3, 1.94, .6, 2.44);
  part(paint, 0, 1.57, -.32, 1.98, .13, 1.96);
  part(paint, 0, .98, 1.41, 2.18, .14, 1.72);
  part(paint, 0, .99, -1.91, 2.23, .14, .79);
  part(trim, 0, .53, -2.406, 1.92, .065, .055);
  part(trim, 0, .7, -2.414, .47, .13, .055);
  for (const side of [-1, 1]) {
    for (const axle of [-1.45, 1.45]) part(rubber, side * 1.08, .41, axle, .37, .73, .72);
    part(head, side * .76, .82, 2.387, .57, .13, .055);
    part(tail, side * .77, .84, -2.391, .61, .12, .065);
    part(trim, side * 1.115, .89, -.49, .06, .055, 2.8);
  }
  return { model: car, update() {}, dispose() {
    for (const resource of [box, paint, rubber, glass, trim, head, tail]) resource.dispose();
  } };
}

function detachWheels(model, wheels) {
  // 沿用同一辆 Roadster 的 GLB 轴心，把轮圈、胎面、刹车盘和卡钳移到悬架之外。
  const axles = model.name === 'roam-roadster' ? [
    [.778, .313, 1.534], [-.778, .313, 1.534], [.804, .341, -1.387], [-.77, .341, -1.387],
  ].map(point => model.localToWorld(new Vector3(...point))) : [];
  const wheelParts = [], box = new Box3(), center = new Vector3();
  const radius = .3 * model.scale.x;
  model.traverse(object => {
    if (!object.isMesh) return;
    if (object.userData.roamWheel || (axles.length && axles.some(axle =>
      axle.distanceToSquared(box.setFromObject(object).getCenter(center)) < radius ** 2))) wheelParts.push(object);
  });
  for (const part of wheelParts) wheels.attach(part);
}

export function buildRoamCar(scene, loaded) {
  const vehicle = loaded ?? boxCar();
  const car = new Group(), attitude = new Group(), body = new Group(), wheels = new Group();
  const roller = new Group(), axleFrame = new Group();
  car.name = 'roam-car';
  body.name = 'roam-car-body';
  wheels.name = 'roam-car-wheels';
  car.add(attitude);
  roller.position.y = ROLL_PIVOT_HEIGHT;
  axleFrame.position.y = -ROLL_PIVOT_HEIGHT;
  attitude.add(roller);
  roller.add(axleFrame);
  axleFrame.add(body, wheels);
  body.add(vehicle.model);
  detachWheels(vehicle.model, wheels);
  const bounds = new Box3().setFromObject(vehicle.model);
  const belly = Math.max(0, bounds.min.y - .012);
  const nose = Math.max(.1, bounds.max.z);
  const shadowGeometry = new PlaneGeometry(5.2, 7.8).rotateX(-Math.PI / 2);
  const shadowMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 patchUv;
      void main() { patchUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 patchUv;
      void main() {
        vec2 p = abs(patchUv);
        float chassis = exp(-3.8 * dot(p, p)) * (1. - smoothstep(.64, 1., length(p)));
        vec2 wheel = (p - vec2(.31, .37)) * vec2(5.8, 7.);
        float tires = exp(-2. * dot(wheel, wheel));
        gl_FragColor = vec4(.004, .007, .013, min(.81, .66 * chassis + .5 * tires));
      }`,
  });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.name = 'roam-car-contact';
  shadow.position.y = .016;
  shadow.renderOrder = 4;
  car.add(shadow);
  let turn, speed = 0, compression = 0, velocity = 0, nod = 0;
  scene.add(car);
  return {
    group: body,
    get suspension() { return { compression, velocity }; },
    reset() { turn = undefined; speed = compression = velocity = nod = 0; },
    update(drive, dt = 0, air = null, impact = 0, rollAngle = 0) {
      const [x, z] = drive.point, y = air?.y ?? roadSurfaceHeight(drive);
      turn ??= drive.heading;
      const delta = drive.heading - turn;
      turn += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 15));
      car.position.set(x, y, z);
      car.rotation.y = turn;
      attitude.rotation.x = air ? -air.pitch : 0;
      attitude.rotation.z = air?.roll ?? 0;
      // 城市 Roadster 车头为 +Z，参考项目的 -Z 车头需要反向换算翻滚角。
      roller.rotation.z = -rollAngle;
      // Mars Roadster 的弹簧、阻尼和冲量按原常数积分，路面只约束轮胎和车体最低点。
      const step = Math.min(.05, dt), rest = air ? -.05 : 0;
      velocity += impact * .85;
      velocity += (-260 * (compression - rest) - 13 * velocity) * step;
      compression += velocity * step;
      const travel = air ? .12 : Math.min(.12, belly);
      if (compression > travel) { compression = travel; velocity = Math.min(0, velocity); }
      if (compression < -.07) { compression = -.07; velocity = Math.max(0, velocity); }
      nod = (nod + Math.min(.05, impact * .008)) * Math.exp(-8 * step);
      body.position.y = -compression;
      body.rotation.x = air ? nod : Math.min(nod, Math.atan(Math.max(0, belly - compression) / nose));
      shadow.visible = !air;
      vehicle.update(speed - Math.abs(drive.speed) > dt * 13);
      speed = Math.abs(drive.speed);
    },
    dispose() {
      car.removeFromParent();
      if (!loaded) vehicle.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
