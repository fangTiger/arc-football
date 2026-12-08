import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { canvasTexture } from '../scene-kit.js';

export function asphaltMaterial() {
  const size = 256;
  const random = rng(55);
  const noise = Float32Array.from({ length: size * size }, () => random());
  const sample = (x, y) => noise[((y + size) % size) * size + (x + size) % size];
  const patch = Float32Array.from({ length: 64 }, () => random());
  function puddle(x, y) {
    const u = x / 32, v = y / 32;
    const ix = Math.floor(u), iy = Math.floor(v);
    const at = (dx, dy) => patch[((iy + dy) % 8) * 8 + (ix + dx) % 8];
    const smooth = n => n * n * (3 - 2 * n);
    const a = smooth(u - ix), b = smooth(v - iy);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(0, 0), at(1, 0), a),
      THREE.MathUtils.lerp(at(0, 1), at(1, 1), a), b);
  }
  function tile(paint, color = false) {
    const { texture } = canvasTexture(size, size, (ctx, w, h) => {
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        image.data.set([...paint(x, y), 255], 4 * (y * w + x));
      }
      ctx.putImageData(image, 0, 0);
    });
    if (!color) texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }
  const material = new THREE.MeshStandardMaterial({
    map: tile((x, y) => {
      const v = 48 + sample(x, y) * 26 + 7 * puddle(x, y);
      return [v, v + 4, v + 7];
    }, true),
    normalMap: tile((x, y) => [
      128 + 19 * (sample(x - 1, y) - sample(x + 1, y)),
      128 + 19 * (sample(x, y - 1) - sample(x, y + 1)), 252,
    ]),
    roughnessMap: tile((x, y) => {
      const v = 103 + 113 * puddle(x, y) + sample(x, y) * 20;
      return [v, v, v];
    }),
    roughness: .73, metalness: .21,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec4 roadPos = vec4(position, 1.);
      #ifdef USE_INSTANCING
        roadPos = instanceMatrix * roadPos;
      #endif
      vec2 groundUv = (modelMatrix * roadPos).xz * .31;
      vMapUv = groundUv;
      vNormalMapUv = groundUv;
      vRoughnessMapUv = groundUv;
    `);
  };
  return material;
}

// 车头沿局部 +Z。光斑从前保险杠延伸，始终贴在路面上。
export function headlightMatrix(x, z, yaw, length, width, scale = 1) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const beamWidth = width * 1.34 * scale, beamLength = 8.2 * scale;
  const ahead = length * .5 * scale + beamLength * .48;
  return new THREE.Matrix4().set(
    cos * beamWidth, 0, sin * beamLength, x + sin * ahead,
    0, 1, 0, .037,
    -sin * beamWidth, 0, cos * beamLength, z + cos * ahead,
    0, 0, 0, 1,
  );
}

// 同一张透明贴图批量绘制灯下光斑和贴地反光，车身仍由场景灯照明。
export function lightDecals(scene, capacity) {
  const { texture } = canvasTexture(64, 128, (ctx, w, h) => {
    ctx.scale(w / 2, h / 2);
    const gradient = ctx.createRadialGradient(1, 1, 0, 1, 1, 1);
    gradient.addColorStop(0, 'rgba(255,255,255,.85)');
    gradient.addColorStop(.36, 'rgba(255,255,255,.37)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 2, 2);
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    capacity);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  scene.add(mesh);
  const actor = new THREE.Object3D(), color = new THREE.Color();
  function addMatrix(matrix, tint, intensity) {
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, color.set(tint).multiplyScalar(intensity));
  }
  return {
    get count() { return mesh.count; },
    begin() { mesh.count = 0; },
    addMatrix,
    add(x, y, z, width, length, yaw, tint, intensity = 1) {
      actor.position.set(x, y, z);
      actor.rotation.y = yaw;
      actor.scale.set(width, 1, length);
      actor.updateMatrix();
      addMatrix(actor.matrix, tint, intensity);
    },
    end() {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
