import * as T from 'three';

// The turbine is at the near end of a hall, facing upstream. The spine,
// pipe racks and settling tanks sit along its outside wall. All dimensions
// use the unbanked housing frame, including on the far side of the river.
export function powerhouse({ box, place }, site) {
  const { depth, s } = site;
  const side = s === 11230 ? 1 : -1;
  const length = side > 0 ? 322 : 231;
  const solid = (kind, x, y, z, w, h, d) => box(kind, side * x, y, z, w, h, d);
  function pipe(points, radius) {
    const path = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => new T.Vector3(x * side, y, z)),
    );
    const main = new T.TubeGeometry(path, 24, radius, 12);
    place([{ kind: 'oxide', geometry: main.toNonIndexed() }]);
    main.dispose();
    for (let i = 1; i < 12; i++) {
      const p = path.getPointAt(i / 12);
      const band = new T.CylinderGeometry(radius + 1.5, radius + 1.5, 3.5, 12);
      band.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          path.getTangentAt(i / 12),
        ),
      );
      place([{ kind: 'iron', geometry: band.toNonIndexed() }], p.x, p.y, p.z);
      band.dispose();
    }
  }
  // Occupied generating hall with a recessed clerestory, cast end walls,
  // a deep steel eave and two casings for incoming high-head feeders.
  const center = 51 + length / 2;
  solid('stone', center, -depth / 2 + 22, 25, length, depth + 44, 136);
  solid('pressure', center, 63, 23, length + 6, 46, 139);
  solid('iron', center, 87, 20, length + 13, 5, 154);
  solid('gallery', center, 97, 23, length - 7, 15, 115);
  solid('iron', center, 106, 23, length + 7, 5, 123);
  for (let x = 68; x < length + 40; x += 32) {
    solid('stone', x, 16, -50, 7, 151, 17);
    solid('iron', x, 55, -59, 4, 50, 4);
    solid('workLight', x, 47, -62, 1.7, 27, 2);
    solid('gallery', x + 15, 60, -48, 24, 38, 10);
    solid('oxide', x + 14, 83, -56, 27, 2.6, 9);
    solid('iron', x, 110, 25, 5, 4, 121);
    solid('stone', x, -depth / 2 - 23, -59, 10, depth - 22, 43);
  }
  // Open tank edges terminate below the jet, leaving the physical outlet
  // and its ballistic path in front of the housing completely clear.
  solid('stone', 110, -depth / 2 - 49, -84, 138, depth - 98, 92);
  solid('pressure', 114, -100, -85, 140, 11, 92);
  for (const x of [52, 96, 140, 178]) {
    solid('stone', x, -depth / 2 - 40, -116, 9, depth - 80, 54);
    solid('workLight', x, -82, -141, 7, 3, 6);
  }
  for (const y of [-82, -150]) {
    solid('iron', 126, y, -97, 190, 5, 16);
    solid('oxide', 126, y + 5, -106, 190, 2.2, 3);
    for (let x = 37; x < 215; x += 19)
      solid('workLight', x, y, -106, 10, 1.5, 2);
  }
  for (const z of [8, 53]) {
    pipe(
      [
        [74, 99, z],
        [74, 142, z],
        [108, 177, z],
        [213, 184, z],
        [252, 207, z],
        [277, 262, z],
        [348, 291, z],
        [476, 291, z],
      ],
      15,
    );
  }
  // Anchor frames bridge both feeds, continuing right down into the bed.
  for (const [x, y] of [
    [126, 163],
    [211, 168],
    [307, 260],
    [395, 276],
  ]) {
    const top = y + 43;
    for (const z of [-19, 81]) {
      solid('stone', x, (top - depth) / 2, z, 18, depth + top, 16);
      solid('oxide', x, (top - 40) / 2, z - 9, 8, top + 42, 4);
    }
    solid('iron', x, top, 31, 24, 9, 125);
    solid('iron', x, y - 2, 31, 25, 12, 123);
    solid('workLight', x, top - 2, -33, 20, 3, 5);
    solid('signal', x, top + 6, -18, 4, 4, 4);
  }
}

// Great Spillway has stepped intake galleries on the banks. Short timber
// walks and iron gate guides separate its stonework from the open tailrace.
export function spillwayGallery(box, site) {
  const { s, depth } = site;

  const length = s === 3100 || s === 3360 ? 340 : 180;
  const z = length * 0.5 + 16;
  box('stone', 0, -depth / 2 - 28, z, 66, depth - 43, length);
  box('iron', 0, -43, z, 78, 7, length + 7);
  box('gallery', 0, -32, z, 61, 16, length);
  box('pressure', 0, -20, z, 70, 8, length + 8);
  for (let i = 31; i < length + 16; i += 32) {
    box('iron', 0, -15, i, 72, 1.7, 6);
    for (const side of [-1, 1]) {
      box('stone', side * 34, -depth / 2 - 9, i, 18, depth - 10, 10);
      box('stone', side * 42, -depth / 2 - 42, i, 13, depth - 87, 15);
      box('oxide', side * 44, -58, i, 4, 86, 5);
      box('workLight', side * 47, -49, i, 2, 14, 3);
      box('seal', side * 34, -84, i + 12, 4, 68, 16);
      box('iron', side * 37, -117, i + 12, 9, 4, 19);
    }
  }
  for (const y of [-130, -210, -290]) {
    if (-y > depth - 24) break;
    box('iron', 0, y, z, 99, 6, length);
    box('gallery', 0, y + 8, z, 87, 10, length);
  }
}

// Local fittings for the Worldkit hoist. The service cabin stands on
// the top deck and the raised gate rides between two cast guides.
export function liftGear(box, depth) {
  for (const side of [-1, 1]) {
    box('iron', 4 + side * 10.2, 86, -5, 2.5, 9, 6);
    box('iron', side * 19, 59, 12, 3, 50, 6);
    box('oxide', side * 17, 60, 8, 1, 43, 3);
    box('alloy', -6 + side * 10, 72, 11, 0.93, 23, 1.1);
    box('iron', -6 + side * 10, 82, 3, 3, 3, 20);
    box('alloy', side * 24, 65, -8, 2.2, 39, 3);
    box('stone', side * 32, -depth / 2, -26, 11, depth + 5, 30);
    box('pressure', side * 32, -32, -39, 8, 69, 8);
  }
  box('iron', 0, 82, 11, 42, 6, 6);
  box('pressure', -6, 52, 15, 29, 17, 2);
  box('oxide', -6, 45, 12, 29, 3, 7);
  box('gallery', 4, 97, -8, 22, 8, 2);
  box('iron', 4, 92, -8, 26, 2, 4);
}
