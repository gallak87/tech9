import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeGroup } from '../../../pickups/geometry.js';
import { trains } from '../trains.js';
import { enamel } from './landmarks/assembly.js';
import { createDragon } from './landmarks/dragon.js';
import { createMarket } from './landmarks/street.js';
import { createArcade } from './landmarks/arcade.js';
import { createTrain } from './landmarks/train.js';

export function createLandmarks(track, atlas) {
  const group = new T.Group(),
    cars = [];
  group.name = 'Neon Narrows / the dragon and the street';
  const material = enamel(),
    faces = [];
  function sign(index, w, matrix) {
    const g = new T.PlaneGeometry(w, w * 3);
    g.applyMatrix4(matrix);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setXY(
        j,
        (uv.getX(j) + (index % 4)) * 0.25,
        (uv.getY(j) + Math.floor(index / 4)) * 0.25,
      );
    faces.push(g);
  }
  function dispose() {
    if (!group.children.length) return;
    if (trains.get(track) === cars) trains.delete(track);
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    disposeGroup(group);
    group.clear();
  }
  try {
    const tower = createDragon(material);
    const market = new T.Group(),
      arcade = new T.Group(),
      rail = new T.Group();
    group.add(tower, market, arcade, rail);
    createMarket(market, material, sign);
    createArcade(track, arcade, material, sign);
    const glass = new T.MeshBasicMaterial({
      map: atlas,
      color: new T.Color(2.76, 2.76, 2.76),
    });
    group.add(new T.Mesh(mergeGeometries(faces), glass));
    for (const face of faces) face.dispose();
    const run = createTrain(track, rail, material, cars);
    const regions = [tower, market, arcade, rail].map((part) => {
      const sphere = new T.Box3()
        .setFromObject(part)
        .getBoundingSphere(new T.Sphere());
      return {
        part,
        centre: sphere.center,
        range: (sphere.radius + (part === tower ? 1360 : 850)) ** 2,
      };
    });
    function update(seconds, frame) {
      // Train position controls grip. Reduced Motion still needs a truthful
      // moving tail, but suppresses the decorative flow on its wake.
      run(frame?.state?.time ?? seconds, frame?.settings?.reducedMotion);
      const eye = frame?.camera?.position;
      for (const { part, centre, range } of regions)
        part.visible = !eye || eye.distanceToSquared(centre) < range;
    }
    trains.set(track, cars);
    update(0);
    return { group, update, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
