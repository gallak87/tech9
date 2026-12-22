// The broken spires sit on a single apron. Both the near model and the
// secondary image beside the disk use these exact stepped heights and angles.
const spires = [
  [-78, 153, 0.17],
  [0, 241, -0.09],
  [78, 111, -0.245],
];

export function buildThreeTowers(emit, image = false) {
  for (const [x, height, angle] of spires) {
    const post = (finish, dx, y, z, w, h, d) =>
      emit(
        finish,
        [
          x + dx * Math.cos(angle) - y * Math.sin(angle),
          y * Math.cos(angle) + dx * Math.sin(angle),
          z,
        ],
        [w, h, d],
        [0, 0, angle],
      );
    post('iron', 0, height / 2, 0, 29, height, 30);
    post('warm', 0, height * 0.6, 15.8, 6, height * 0.72, 2);
    post('warm', 0, height * 0.6, -15.8, 6, height * 0.72, 2);
    for (const side of [-1, 1]) {
      const top = height + side * 12;
      const count = image ? 1 : Math.ceil(top / 25);
      for (let i = 0; i < count; i++)
        post(
          'stone',
          side * 14,
          ((i + 0.5) * top) / count,
          0,
          14 - (i / count) * 4,
          top / count - 0.4,
          39 - (i / count) * 6,
        );
      post('brass', side * 14, top - 1, 0, 11, 6, 34);
      if (!image) {
        post('alloy', side * 17, top / 2, 0, 7, top - 6, 41);
        post('iron', side * 17, top - 32, 0, 9, 9, 44);
        post('stone', side * 20, 13, 0, 19, 49, 52);
        for (const face of [-1, 1])
          post('cold', side * 17, top - 32, face * 22, 5, 2, 2);
      }
    }
    for (const t of [0.27, 0.67]) {
      post('iron', 0, height * t, 0, 53, 13, 53);
      post('brass', 0, height * t, 0, 55, 6, 55);
      if (!image) {
        post('alloy', 0, height * t + 7, 0, 56, 2, 56);
        for (const face of [-1, 1])
          for (const dx of [-17, 0, 17])
            post('warm', dx, height * t, face * 28, 10, 2, 1.8);
      }
    }
  }
  emit('stone', [0, -7, 0], [250, 21, 82]);
  emit('iron', [0, -22, 0], [259, 14, 89]);
  emit('cold', [0, -20, 45], [228, 2, 1]);
  if (!image) {
    for (const x of [-78, 0, 78]) {
      emit('stone', [x, -48, 0], [52, 44, 62]);
      emit('iron', [x, -70, 0], [41, 11, 51]);
      emit('alloy', [x, -77, 0], [23, 10, 34]);
    }
  }
}
