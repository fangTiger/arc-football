import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import * as mint from '../src/venue/mint/scene.js';

test('造币厂遮挡检查区分新布景、设备与不可见物件', () => {
  const scene = new Scene();
  const props = new Group();
  const nested = new Group();
  props.name = 'mint-props';
  props.add(nested);
  scene.add(props);
  const geometry = new BoxGeometry(2, 2, 1);
  const device = new Mesh(geometry, new MeshBasicMaterial());
  const obstacle = new Mesh(geometry, new MeshBasicMaterial());
  scene.add(device);
  nested.add(obstacle);

  const check = () => mint.isMintPropOccluded(scene, new Vector3(0, 0, 8), device.position);
  obstacle.position.z = 4;
  assert.equal(check(), true);
  nested.visible = false;
  assert.equal(check(), false);
  nested.visible = true;
  obstacle.material.depthWrite = false;
  assert.equal(check(), false);
  obstacle.material.depthWrite = true;
  obstacle.position.z = -4;
  assert.equal(check(), false);
});
