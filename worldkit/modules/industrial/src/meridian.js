// A damaged observatory gallery. The ledge is at y=0, the open face at +Z.
// emit(finish, centre, dimensions, XYZ rotation) describes fitted unit boxes.
// Spans share a load-bearing lower course and split into irregular upper bays.
export function buildMeridianGallery(emit, heights) {
  const width = heights.length * 46;
  const block = (finish, x, y, z, w, h, d, tilt = 0) =>
    emit(finish, [x, y, z], [w, h, d], [tilt, 0, 0]);
  block('iron', 0, -28, -6, width + 3, 44, 35);
  block('stone', 0, -46, 0, width + 5, 14, 52);
  block('iron', 0, -55, 0, width - 9, 5, 40);
  block('iron', 0, -6, 12, width + 10, 9, 59);
  block('alloy', 0, -3, 42, width + 13, 2.6, 3);
  block('warm', 0, -6, 41.6, width + 6, 0.85, 1);
  // Behind each flying buttress is a recessed lamp well. Long rails end
  // against the next buttress, leaving the upper fractures in silhouette.
  heights.forEach((height, i) => {
    const x = (i + 0.5) * 46 - width * 0.5;
    block('stone', x, -0.6, 10, 45.9, 3, 61);
    block('stone', x, -27, 16, 41, 25, 10);
    for (const side of [-1, 1]) {
      block('stone', x + side * 19, -27, 26, 7, 41, 10, -0.45);
      block('alloy', x + side * 13, -22, 23, 2.8, 33, 5);
    }
    block('iron', x, -26, 22, 21, 22, 5);
    for (let j = -2; j <= 2; j++)
      block(
        j === -2 || j === 2 ? 'warm' : 'alloy',
        x + 4 * j,
        -26,
        25,
        1.7,
        15,
        2,
      );
    block('stone', x, -75 + (i % 3) * 6, -2, 32, 50 - (i % 3) * 12, 31);
    block('iron', x, -94 + (i % 3) * 12, -1, 34, 7, 34);
    block('alloy', x, -75 + (i % 3) * 6, 15, 5, 46 - (i % 3) * 12, 5);

    block('iron', x, height * 0.44, -8, 45.8, height * 0.92, 25);
    for (const side of [-1, 1]) {
      const cx = x + side * 15;
      const top = height * (side < 0 ? 0.89 : 1);
      // Stagger individual stone courses and weld a strap over the joint
      // carrying the diagonal member. A clipped top leaves the core exposed.
      const courses = Math.ceil(top / 18);
      const step = top / courses;
      for (let k = 0; k < courses; k++) {
        const setback = (k + 2 * i + (side < 0 ? 1 : 0)) % 4;
        block(
          'stone',
          cx,
          (k + 0.5) * step,
          1 - setback * 0.34,
          15.86,
          step - 0.13,
          26,
        );
      }
      block('iron', cx, top * 0.66, 13.5, 16, 5, 3.5);
      block('iron', cx, top - 1, -1, 14, 7, 20);
      block('alloy', cx, top * 0.66, 15, 11, 3.5, 3);
      block('stone', cx, top + 1, 0, 13, 9, 19, side * 0.15);
      block('warm', x + side * 6, height * 0.34, 5, 1.5, height * 0.46, 2);
    }
    // The incline seats against the stone pier and lands on the apron.
    const rise = height * 0.78,
      pitch = -Math.atan2(24, rise);
    const length = Math.hypot(24, rise);
    for (let n = 0; n < 4; n++) {
      const t = (n + 0.5) / 4;
      block(
        'stone',
        x - 14,
        rise * t,
        35 - 24 * t,
        13,
        length / 4 - 0.15,
        11,
        pitch,
      );
    }
    block('iron', x - 14, rise * 0.37, 26.12, 14, 4, 12, pitch);
    block('alloy', x - 14, rise * 0.5, 29, 4, Math.hypot(24, rise), 2, pitch);
    block('iron', x - 14, 3, 33, 17, 7, 16);
    block('alloy', x, height * 0.72, 8, 37, 3, 8);
    block('stone', x, 9, 14, 24, 4, 20);
    block('iron', x, 7, 23, 23, 2, 4);
    for (const dx of [-6, 0, 6]) block('warm', x + dx, 7, 25.2, 4, 1, 1);
  });
}

// Split outer bearing around an optic in the XY plane. A missing sector
// exposes the concentric tracks and the radial tie plates underneath.
export function buildMeridianBearing(emit) {
  for (let i = 0; i < 27; i++) {
    const angle = 0.09 + (i * Math.PI) / 16;
    const polar = (r, z) => [r * Math.cos(angle), r * Math.sin(angle), z];
    const segment = (finish, r, z, w, l, d) =>
      emit(finish, polar(r, z), [w, l, d], [0, 0, angle]);
    segment('iron', 87, -4, 11, 17.25, 17);
    if (i % 7 !== 0) segment('stone', 89, 7, 10, 16.1, 9);
    segment('alloy', 81, 8, 3.3, 15.7, 4);
    segment('warm', 81, 10.2, 1.15, 13, 1);
    if (i % 3 === 1) {
      segment('iron', 74, 12, 42, 6, 5);
      segment('alloy', 73, 15, 37, 3, 2);
      segment('warm', 90, 17, 4, 2, 2);
    }
    segment('alloy', 42, 17, 3, 8.3, 6);
    segment('warm', 40, 19, 1, 8, 2);
  }
  for (const side of [-1, 1]) {
    emit('iron', [side * 62, -67, -5], [12, 111, 19], [0, 0, -side * 0.33]);
    emit('stone', [side * 43, -115, -5], [22, 38, 39]);
  }
}
