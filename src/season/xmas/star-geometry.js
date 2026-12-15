import { BufferAttribute, BufferGeometry } from 'three';

export function starGeometry(radius) {
  const vertices = [0, 0, 0], faces = [];
  for (let i = 0; i < 10; i++) {
    const theta = Math.PI / 2 + i * Math.PI / 5, size = radius * (i % 2 ? .45 : 1);
    vertices.push(Math.cos(theta) * size, Math.sin(theta) * size, 0);
    faces.push(0, i + 1, (i + 1) % 10 + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setIndex(faces);
  return geometry;
}
