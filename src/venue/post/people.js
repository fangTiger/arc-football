import { MathUtils } from 'three';
import { createAmbient } from '../ambient.js';
import { DOOR, SLOTS } from './hall.js';

const { lerp } = MathUtils;
const portal = [DOOR[0], 0, -5.2];
const corridor = [DOOR[0] - .27, 0, -3.50];
const wall = [SLOTS[0] - .67, 0, SLOTS[2] + .54];
const faceWall = Math.PI / 2;

function poseBetween(from, to, fraction, stopYaw) {
  return {
    at: from.map((value, i) => lerp(value, to[i], fraction)),
    yaw: stopYaw ?? Math.atan2(from[2] - to[2], to[0] - from[0]),
    action: stopYaw == null ? 'walk' : 'sort',
  };
}

function itinerary(route, time) {
  let start = 0;
  for (let i = 1; i < route.length; i++) {
    const [end, next, yaw] = route[i];
    if (time <= end) {
      const from = route[i - 1][1], duration = end - start;
      const pose = poseBetween(from, next, (time - start) / duration, yaw);
      pose.speed = Math.min(4.8, Math.hypot(next[0] - from[0], next[2] - from[2]) * 2.15 / duration);
      return pose;
    }
    start = end;
  }
  return poseBetween(route.at(-1)[1], route.at(-1)[1], 1, faceWall);
}

// 顾客沿同一路径错开一轮的五分之一，寄件、离开和补位连续发生。
const customerRoute = [
  [0, DOOR], [.8, portal], [1.65, corridor], [5.45, [4.76, 0, -3.27]], [8.1, [5.12, 0, 2.90]], [9.2, [5.24, 0, 4.04]],
  [19.1, [5.04, 0, 3.40]], [29.9, [4.89, 0, 2.60]], [40.2, [4.72, 0, 1.72]],
  [42.8, [4.72, 0, 1.72], faceWall], [45.5, [6.03, 0, 1.22]],
  [49.15, [5.92, 0, -5.23]], [53.6, portal], [55, DOOR],
];

const courierRoute = [
  [0, DOOR], [.59, portal], [1.21, corridor], [2.03, wall], [2.65, wall, faceWall], [3.52, corridor], [4.10, portal], [4.54, DOOR],
];

function courierPose(time) {
  return itinerary(courierRoute, time);
}

export function createPostPeople(scene, recent, incomingAge, onCourierPose) {
  const skin = ['#be937e', '#96664b', '#deaa83', '#7c5547', '#c4986c', '#aa785c', '#d6a897', '#725144'];
  const uniform = (id, clothing) => ({
    uniform: true, scale: .99, appearance: { clothing, helmet: '#254b3b', skinColor: skin[id], hairStyle: id === 7 ? 2 : id, capBrim: true, faceDetails: true },
  });
  return createAmbient({ scene, seed: 184, minimum: 8, recent, baseline: 12, blockPicking: true, actors: [
    ...[[-3.58, 0, .57], [-2.34, 0, .55]].map((at, i) => ({
      ...uniform(i, ['#355b45', '#2d5546'][i]), mail: 'sort',
      pose: clock => ({ at, yaw: -Math.PI / 2 + .2 * Math.sin(clock * 2.2 + i), action: 'sort' }),
    })),
    ...['#8c5443', '#567284', '#8c7856', '#60576b', '#68755e'].map((clothing, i) => ({
      scale: [.93, 1.01, .94, 1.06, .91][i], mail: i % 2 === 0,
      appearance: { clothing, skinColor: skin[i + 2], hairStyle: i, faceDetails: true },
      pose: clock => itinerary(customerRoute, (clock * .86 + 10.2 + i * 11) % 55),
    })),
    {
      ...uniform(7, '#325748'), prop: 'satchel', carrying: () => incomingAge() != null && incomingAge() < 2.65,
      pose: clock => courierPose(incomingAge() ?? ((clock * .46 + 1.25) % 4.54)), onPose: onCourierPose,
    },
  ] });
}
