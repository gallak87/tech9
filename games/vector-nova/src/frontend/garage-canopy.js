import {
  Box3,
  BufferAttribute,
  DoubleSide,
  MathUtils,
  Plane,
  Vector3,
} from 'three';

// Blender batches the bows and roof strips with unrelated parts by material.
// Recover connected pieces in position space (UV and hard-normal seams split
// vertices). The hull exports use chassis metres throughout, +Z forward.
function componentVertices(geometry, region, match) {
  const { position } = geometry.attributes;
  // All pieces touching the outside are stationary. Collapse them to a
  // single root so we only have to weld vertices in the cockpit itself.
  const outside = position.count;
  const links = new Int32Array(outside + 1);
  links[outside] = outside;
  const welded = new Map();
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    if (!region.containsPoint(point)) {
      links[i] = outside;
      continue;
    }
    const key = `${point.x},${point.y},${point.z}`;
    if (!welded.has(key)) welded.set(key, i);
    links[i] = welded.get(key);
  }
  if (!welded.size) return [];
  function root(i) {
    while (links[i] !== i) {
      links[i] = links[links[i]];
      i = links[i];
    }
    return i;
  }
  const indices = geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const first = root(indices[i]);
    links[root(indices[i + 1])] = first;
    links[root(indices[i + 2])] = first;
  }
  const pieces = new Map();
  const excluded = root(outside);
  for (let i = 0; i < position.count; i++) {
    const id = root(i);
    if (id === excluded) continue;
    if (!pieces.has(id)) pieces.set(id, new Box3());
    pieces.get(id).expandByPoint(point.fromBufferAttribute(position, i));
  }
  if (match) for (const [id, box] of pieces) if (!match(box)) pieces.delete(id);
  const moving = [];
  for (let i = 0; i < position.count; i++)
    if (pieces.has(root(i))) moving.push(i);
  return moving;
}

// The pilot rig supplies its own seat, restraints and wheel. Only remove
// whole parts inside the driver's space. The consoles and shroud extend
// beyond it, and the illuminated instruments use a separate material.
export function removeProxyInterior(hull) {
  const cabin = new Box3(
    new Vector3(-0.25, 0.1, -0.6),
    new Vector3(0.25, 0.88, 0.57),
  );
  // The exterior floor is a shallow tray behind the glazing. Recess only
  // the space under the lap, retaining the keel, side consoles and dash.
  // The garage chassis is stationary in world coordinates as the lens orbits.
  const footwell = [
    new Plane(new Vector3(1, 0, 0), -0.207),
    new Plane(new Vector3(-1, 0, 0), -0.207),
    new Plane(new Vector3(0, 1, 0), -0.545),
    new Plane(new Vector3(0, -1, 0), 0.19),
    new Plane(new Vector3(0, 0, 1), -0.51),
    new Plane(new Vector3(0, 0, -1), -0.33),
  ];
  hull.traverse(({ material, geometry }) => {
    if (/_(recess|vent|graphite|edge|carbon)$/i.test(material?.name)) {
      material.clippingPlanes = footwell;
      material.clipIntersection = true;
    }
    if (
      !/_(edge|graphite|carbon|vermilion|accent|mechanism|darkmetal|metal)$/i.test(
        material?.name,
      )
    )
      return;
    const hidden = new Set(componentVertices(geometry, cabin));
    if (hidden.size) {
      const kept = geometry.index.array.filter((i) => !hidden.has(i));
      geometry.setIndex(new BufferAttribute(kept, 1));
    }
  });
}

function roofBand({ min, max }) {
  // The hoops span the cabin outside the driver's opening. The longitudinal
  // strips sit above the fixed sill and stay on one side of the roof.
  const hoop = min.x < -0.2 && max.x > 0.2 && (max.z < -0.4 || min.z > 0.75);
  const rail =
    (min.x > 0 || max.x < 0) && min.z < -0.75 && max.z > 0.75 && max.y > 0.7;
  return hoop || rail;
}

// createShip owns independent vertex buffers. Move just the canopy vertices
// in those same draws, always starting from the original closed pose.
function movingPart(geometry, vertices, hingeY, hingeZ) {
  const { position, normal } = geometry.attributes;
  const start = vertices[0] * 3;
  const end = (vertices.at(-1) + 1) * 3;
  const rest = position.array.slice(start, end);
  const normals = normal.array.slice(start, end);
  const sphere = geometry.boundingSphere.clone();
  return (cos, sin) => {
    for (const i of vertices) {
      const j = i * 3 - start;
      const y = rest[j + 1] - hingeY,
        z = rest[j + 2] - hingeZ;
      position.setY(i, hingeY + y * cos + z * sin);
      position.setZ(i, hingeZ + z * cos - y * sin);
      normal.setY(i, normals[j + 1] * cos + normals[j + 2] * sin);
      normal.setZ(i, normals[j + 2] * cos - normals[j + 1] * sin);
    }
    for (const attribute of [position, normal]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(start, end - start);
      attribute.needsUpdate = true;
    }
    geometry.computeBoundingBox();
    if (sin) geometry.boundingBox.getBoundingSphere(geometry.boundingSphere);
    else geometry.boundingSphere.copy(sphere);
  };
}

function fitCanopy(geometry, trim) {
  const { position } = geometry.attributes;
  const bounds = geometry.boundingBox.clone();
  const hingeZ = bounds.min.z;
  let hingeY = Infinity;
  for (let i = 0; i < position.count; i++) {
    if (position.getZ(i) <= hingeZ + 0.001)
      hingeY = Math.min(hingeY, position.getY(i));
  }
  const parts = [
    movingPart(
      geometry,
      Array.from({ length: position.count }, (_, i) => i),
      hingeY,
      hingeZ,
    ),
  ];
  bounds.expandByScalar(0.025);
  for (const frame of trim) {
    const vertices = componentVertices(frame, bounds, roofBand);
    if (vertices.length)
      parts.push(movingPart(frame, vertices, hingeY, hingeZ));
  }
  return parts;
}

export function createGarageCanopy(ship) {
  let glass;
  const trim = [];
  ship.hull.traverse((mesh) => {
    if (mesh.material?.name.endsWith('_Glass')) glass = mesh;
    else if (/_(edge|graphite|carbon)$/i.test(mesh.material?.name))
      trim.push(mesh.geometry);
  });
  // Keep the inside of the lid visible in the same transparent pass. Choose
  // the shader once before warmup so opening never triggers a compilation.
  const { material } = glass;
  const { side, forceSinglePass } = material;
  material.side = DoubleSide;
  material.forceSinglePass = true;
  let parts,
    opened = 0;
  function setOpen(amount) {
    if (amount === opened) return;
    parts ??= fitCanopy(glass.geometry, trim);
    const angle = amount * MathUtils.degToRad(61);
    for (const move of parts) move(Math.cos(angle), Math.sin(angle));
    opened = amount;
  }
  return {
    setOpen,
    dispose() {
      setOpen(0);
      material.side = side;
      material.forceSinglePass = forceSinglePass;
      parts = null;
    },
  };
}
