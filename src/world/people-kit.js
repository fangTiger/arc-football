// 写实人物的素材读取与骨骼姿势贴图，街景行人和场所室内共用。
import { DataTexture, FloatType, NearestFilter, RGBAFormat, SRGBColorSpace } from 'three';

const SPAN = 2;                          // 顶点坐标的量化范围（米）

/** 按人物自身的骨骼长度还原动作，得到每帧每根骨骼的蒙皮矩阵。每行一帧，每根骨骼占三个像素。 */
export function bakePoses({ bones, parents }, { inverse, offsets, hips }, clips) {
  const rows = clips.reduce((sum, clip) => sum + clip.frames, 0), width = bones * 3;
  const data = new Float32Array(width * rows * 4), world = new Float32Array(bones * 12);
  let row = 0;
  for (const { frames, turns, places, height, heading } of clips) {
    const scale = hips / height, ch = Math.cos(-heading), sh = Math.sin(-heading);
    for (let frame = 0; frame < frames; frame++, row++) for (let bone = 0; bone < bones; bone++) {
      const q = (frame * bones + bone) * 4;
      let x = turns[q], y = turns[q + 1], z = turns[q + 2], w = turns[q + 3];
      const norm = Math.hypot(x, y, z, w) || 1;
      x /= norm; y /= norm; z /= norm; w /= norm;
      const local = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), offsets[bone * 3],
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), offsets[bone * 3 + 1],
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), offsets[bone * 3 + 2]];
      const at = bone * 12, parent = parents[bone] * 12;
      if (bone === 0) {
        for (let k = 0; k < 3; k++) local[k * 4 + 3] = places[frame * 3 + k] * scale;
        // 走路动作按位移方向转正，统一面朝 +z
        for (let c = 0; c < 4; c++) {
          world[c] = ch * local[c] + sh * local[8 + c];
          world[4 + c] = local[4 + c];
          world[8 + c] = -sh * local[c] + ch * local[8 + c];
        }
      } else for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        world[at + r * 4 + c] = world[parent + r * 4] * local[c] + world[parent + r * 4 + 1] * local[4 + c]
          + world[parent + r * 4 + 2] * local[8 + c] + (c === 3 ? world[parent + r * 4 + 3] : 0);
      }
      const out = (row * width + bone * 3) * 4;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        data[out + r * 4 + c] = world[at + r * 4] * inverse[bone * 12 + c] + world[at + r * 4 + 1] * inverse[bone * 12 + 4 + c]
          + world[at + r * 4 + 2] * inverse[bone * 12 + 8 + c] + (c === 3 ? world[at + r * 4 + 3] : 0);
      }
    }
  }
  return { data, width, rows };
}

/** 把素材文件拆成人物网格和动作。 */
export function readPeople(info, buffer, heights = {}) {
  const { bones } = info, clips = info.clips.map(clip => {
    const places = new Float32Array(buffer, clip.places, clip.frames * 3);
    return { ...clip, turns: new Int16Array(buffer, clip.turns, clip.frames * bones * 4), places };
  });
  // 站立时根节点的高度，用来按身高缩放起伏
  for (const sex of ['f', 'm']) {
    const group = clips.filter(clip => clip.sex === sex), stand = group.find(({ use }) => use === 'stand');
    // 没有站姿的动作组（室内坐姿等）沿用另一组量出的高度
    const height = heights[sex] ?? stand.places.reduce((sum, value, i) => i % 3 === 1 ? sum + value : sum, 0) / stand.frames;
    let start = 0;
    for (const clip of group) { Object.assign(clip, { height, start }); start += clip.frames; }
  }
  const people = info.people.map(person => ({ ...person,
    inverse: new Float32Array(buffer, person.inverse, bones * 12), offsets: new Float32Array(buffer, person.offsets, bones * 3),
    levels: person.levels.map(({ at: [position, normal, uv, bone, weight, index], vertices, indices }) => ({
      position: new Int16Array(buffer, position, vertices * 4), normal: new Int8Array(buffer, normal, vertices * 4),
      uv: new Uint16Array(buffer, uv, vertices * 2), bone: new Uint8Array(buffer, bone, vertices * 4),
      weight: new Uint8Array(buffer, weight, vertices * 4), index: new Uint16Array(buffer, index, indices),
    })) }));
  return { ...info, clips, people };
}

/** 把一个人用到的动作烘成姿势贴图。 */
export function poseTexture(set, person, clips) {
  const { data, width, rows } = bakePoses(set, person, clips);
  const texture = new DataTexture(data, width, rows, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export const pause = () => new Promise(done => setTimeout(done));

/** 读取一组人物的网格与动作数据。 */
export async function fetchPeople(path, stand) {
  const [info, buffer] = await Promise.all(['.json', '.bin'].map(async (tail, i) => {
    const reply = await fetch(path + tail);
    if (!reply.ok) throw new Error('行人素材读取失败：' + path + tail);
    return i ? reply.arrayBuffer() : reply.json();
  }));
  const set = readPeople(info, buffer, stand);
  set.people.forEach((person, i) => { person.file = path + '-' + String(i).padStart(2, '0'); });
  return set;
}

export async function dressPerson(person, textures) {
  [person.map, person.normalMap] = await Promise.all(['.webp', '-n.webp'].map(tail => textures.loadAsync(person.file + tail)));
  person.map.colorSpace = SRGBColorSpace;
  for (const texture of [person.map, person.normalMap]) { texture.flipY = false; texture.anisotropy = 4; }
}

/** 加载人物。任何文件缺失都会抛错，由街景决定沿用原有行人。 */
export async function loadPeople(base, textures) {
  const set = await fetchPeople(base + 'people');
  await Promise.all(set.people.map(person => dressPerson(person, textures)));
  for (const person of set.people) {
    person.pose = poseTexture(set, person, set.clips.filter(({ sex }) => sex === person.sex));
    await pause(); // 每人约十毫秒，分开算以免卡住画面
  }
  return { ...set, dispose() { for (const { map, normalMap, pose } of set.people) for (const texture of [map, normalMap, pose]) texture.dispose(); } };
}

/** 由姿势贴图还原骨骼矩阵。每个顶点最多四根骨骼。 */
export const SKIN_GLSL = `#define SPAN ${SPAN.toFixed(2)}
      uniform highp sampler2D uPose; attribute vec4 aBone, aWeight, aPose;
      mat4 boneAt(float bone, float row) {
        ivec2 at = ivec2(int(bone + .5) * 3, int(row + .5));
        return transpose(mat4(texelFetch(uPose, at, 0), texelFetch(uPose, at + ivec2(1, 0), 0), texelFetch(uPose, at + ivec2(2, 0), 0), vec4(0., 0., 0., 1.)));
      }
      mat4 skinAt(float row) {
        mat4 skin = boneAt(aBone.x, row) * aWeight.x + boneAt(aBone.y, row) * aWeight.y;
        #ifdef SKIN_FAR
          return skin / (aWeight.x + aWeight.y);
        #else
          return skin + boneAt(aBone.z, row) * aWeight.z + boneAt(aBone.w, row) * aWeight.w;
        #endif
      }
`;
