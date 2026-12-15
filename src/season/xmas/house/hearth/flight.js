import { AdditiveBlending, Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { CITY_GRADE } from '../../../../place/transition.js';

// 临时使用城市原场景和独立摄影机，不改变路由、城市镜头或室内站点。
export function watchFlight({ city, engine, camera, scene, grade }) {
  const shot = city.camera.clone(), chimney = city.scene.getObjectByName('house-chimney-smoke');
  const base = new Vector3(-4.63, 12.3, -1.22);
  chimney.parent.localToWorld(base);
  const sparks = new InstancedMesh(new IcosahedronGeometry(1), new MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  }), 80);
  sparks.name = 'letter-sparks';
  sparks.frustumCulled = false;
  const m = new Matrix4(), look = new Vector3();
  for (let i = 0; i < sparks.count; i++) sparks.setColorAt(i, new Color(5, 1.5 + i % 6 * .27, .29));
  city.scene.add(sparks);
  shot.near = .3;
  shot.fov = 42;
  engine.setView(city.scene, shot);
  engine.setGrade(CITY_GRADE);
  const start = performance.now();
  function update(now) {
    const t = Math.max(0, (now - start) / 8000);
    if (t >= 1) return false;
    // 城市北方为负 Z。先沿烟道升高，再顺风掠向天际。
    for (let i = 0; i < sparks.count; i++) {
      const age = Math.max(0, (t - i * .0038) / .7);
      const r = age > 0 ? (.045 + i % 7 * .022) * Math.min(1, age * 25, Math.max(0, 5 * (1 - age))) : 0;
      const spiral = i * 2.4 + age * 17;
      m.makeScale(r, r * 1.55, r);
      m.setPosition(base.x - 27 * age ** 2 + Math.sin(spiral) * (.4 + age * 2.4),
        base.y + 42 * age, base.z - 61 * age ** 2 + Math.cos(spiral) * age * 3);
      sparks.setMatrixAt(i, m);
    }
    sparks.instanceMatrix.needsUpdate = true;
    const follow = Math.max(0, (t - .1) / .9);
    shot.position.set(base.x + 15 - follow * 26, base.y + 6 + 29 * follow, base.z + 30 - 39 * follow ** 2);
    shot.lookAt(look.set(base.x - 24 * follow ** 2, base.y + 1 + follow * 43, base.z - 60 * follow ** 2));
    city.aimCamera(shot);
    return true;
  }
  update(start);
  return { update, dispose() {
    sparks.removeFromParent();
    sparks.geometry.dispose();
    sparks.material.dispose();
    sparks.dispose();
    city.aimCamera(city.camera);
    engine.setView(scene, camera);
    engine.setGrade(grade);
  } };
}
