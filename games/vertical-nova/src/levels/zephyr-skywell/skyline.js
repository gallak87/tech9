import * as T from 'three';
import {
  createAbbeyUndercroft,
  createAisleShoe,
} from '@worldkit/environment/basilica';
import { finishZephyrMaterial } from '../zephyr/environment/materials.js';

// The arcade shares its plinths with Basilica. Install them on our private
// kit before copying any of the approach buildings.
export function seatArcades(library, stoneTexture) {
  const material = new T.MeshStandardMaterial({
    name: 'Skywell / cut limestone footings',
    vertexColors: true,
    roughness: 0.68,
  });
  finishZephyrMaterial(material, { stoneTexture });
  const crypt = new T.Mesh(createAbbeyUndercroft(), material);
  crypt.name = 'Zephyr / abbey undercroft';
  library['abbey-quarter'].add(crypt);
  const shoe = new T.Mesh(createAisleShoe(), material);
  shoe.name = 'Zephyr / fluted aisle abutment';
  for (const x of [-42.92, 42.92]) {
    for (const z of [-36, 36]) {
      const foot = shoe.clone();
      foot.position.set(x, 0, z);
      library['nave-bay'].add(foot);
    }
    for (const z of [-67, 67]) {
      const foot = shoe.clone();
      foot.position.set(x / 0.74, 0, z);
      library.chapel.add(foot);
    }
  }
}

// A high procession above the original receiving gardens. At each lip the
// player looks along the launch tangent, well above the next landing shelf.
// Crown and Last Light bracket that sightline at two different depths.
export function buildSkywellSkyline({ track, place }) {
  const objects = [];
  function island(asset, s, lateral, height, scale, yaw = 0) {
    const building = place(asset, s, { lateral, height, scale, yaw });
    const [foot, width, depth, sill] = {
      'cloudspire-needle': ['island-shard', 1.3, 1.55, 0],
      'falling-tower': ['island-shard', 0.92, 1.1, 0],
      'abbey-quarter': ['island-terrace', 1.1, 1.48, -19],
      chapel: ['island-grand', 1.05, 1.1, -24],
      'cathedral-facade': ['island-grand', 1.23, 0.91, -63],
    }[asset];
    const foundation = place(foot, s, {
      lateral,
      height: height + sill * scale,
      scale: [width * scale, scale, depth * scale],
      yaw,
    });
    objects.push(building, foundation);
  }
  function crossing(asset, s, scale) {
    const gateway = place(asset, s, { scale });
    gateway.quaternion.copy(track.sample(s).quaternion);
    objects.push(gateway);
  }

  // The road enters through the shattered rose and leaves under a real vault.
  // The two levels of the rock plinth meet below the roadway.
  crossing('cathedral-facade', 155, 1.35);
  crossing('nave-bay', 223, [1.32, 1.32, 1.08]);
  place('island-grand', 155, { height: -86, scale: [1.68, 1.15, 1.28] });
  place('island-terrace', 224, { height: -45, scale: [1.05, 0.84, 0.94] });
  island('abbey-quarter', 468, -162, -60, 0.91, 0.58);
  island('cloudspire-needle', 870, 173, -64, 1.1, -0.45);
  island('chapel', 1140, -300, 22, 1.34, 0.36);
  island('falling-tower', 1505, -500, -36, 1.9, 0.27);
  island('abbey-quarter', 1830, 310, -56, 1.42, -0.5);

  // Bell Dive drops below the belfries and turns up into the water district.
  island('falling-tower', 2780, -112, -78, 1.18, 0.35);
  island('cloudspire-needle', 3075, 210, -118, 1.68, -0.24);
  island('abbey-quarter', 3400, -315, 72, 1.62, 0.73);
  island('chapel', 3940, 212, -60, 1.28, -0.68);
  // Aim the distant campanile at the tangent before the climbing hairpin.
  island('cloudspire-needle', 4070, 375, -105, 1.32, 0.27);
  island('abbey-quarter', 4350, 610, -35, 1.82, 0.88);
  island('abbey-quarter', 4670, -208, -68, 1.14, 0.49);
  island('falling-tower', 4990, 270, 16, 1.2, -0.11);

  // The collector opens into a second, much lower rose beside the rapids.
  island('cathedral-facade', 5850, -398, 14, 1.43, 0.79);
  island('abbey-quarter', 6260, 218, -95, 1.1, -0.52);
  island('cloudspire-needle', 6590, -168, -34, 1.16, 0.54);
  island('chapel', 6890, 307, 108, 1.45, -0.22);
  place('broken-halo', 7020, {
    height: 310,
    lateral: 180,
    scale: 1.34,
    yaw: 0.22,
  });
  island('falling-tower', 7530, -185, -68, 1.24, 0.57);

  // Split the high skyline at Last Light so the descent reveals the finish
  // court through the central gap, then race under its roof to the flag.
  island('cloudspire-needle', 8510, -152, -96, 1.28, 0.4);
  island('abbey-quarter', 8730, 305, 146, 1.68, -0.27);
  island('falling-tower', 9080, -360, 150, 1.74, -0.05);
  island('chapel', 9440, 310, 32, 1.43, -0.28);
  island('falling-tower', 9550, -334, -85, 1.04, 0.47);
  island('cloudspire-needle', 9770, -206, -37, 1.33, -0.58);
  crossing('chapel', 10045, 1.22);
  place('island-grand', 10045, { height: -49, scale: [1.4, 1.2, 1.28] });
  island('abbey-quarter', 10185, 245, -36, 1.32, -0.68);
  return objects;
}
