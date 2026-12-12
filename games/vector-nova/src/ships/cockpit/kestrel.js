// 07 — two red-edged ceramic shoulders, a continuous canopy bow and an
// open carbon yoke flanking a shallow, trapezoidal instrument binnacle.
export function kestrel(frame, dash, yoke) {
  for (const side of [-1, 1]) {
    const mirror = (path) => path.map(([x, y, d]) => [x * side, y, d]);
    const arch = mirror([
      [-0.01, 1.055, 0.41],
      [0.68, 0.99, 0.43],
      [1.19, 0.898, 0.47],
      [1.42, 0.72, 0.51],
      [1.54, 0.35, 0.57],
      [1.56, -0.06, 0.61],
      [1.37, -0.47, 0.66],
      [1.19, -0.65, 0.7],
    ]);
    frame.rail('carbon', arch, 0.089);
    frame.rail('steel', arch, 0.015, { shift: -side * 0.065, lift: 0.012 });
    frame.rail('seal', arch, 0.014, { shift: -side * 0.09 });
    frame.rail('lacquer', arch, 0.008, { shift: side * 0.041, lift: 0.022 });
    // The two front runners taper away from the cockpit. The inner
    // chine rolls over a raised rib into the split between the noses.
    const stations = [
      [0.59, -0.287, 0.043, 2.49],
      [0.653, -0.298, 0.103, 2.3],
      [0.767, -0.323, 0.214, 2.04],
      [0.956, -0.357, 0.34, 1.77],
      [1.264, -0.42, 0.523, 1.42],
      [1.711, -0.531, 0.712, 1.095],
      [2.22, -0.66, 1.049, 0.875],
    ];
    function prow(name, section) {
      frame.loft(
        name,
        stations.map(([x, y, w, d]) =>
          section.map(([u, v, c]) => [
            side * (x + u * w),
            y + v * w * 0.23,
            d,
            c,
          ]),
        ),
      );
    }
    prow('lacquer', [
      [-1, -1.52, 0.19],
      [-0.98, -0.93, 0.48],
      [-0.84, 0.113, 0.66],
      [-0.51, 0.628, 1],
      [-0.26, 0.753, 1],
      [-0.18, 0.751, 1],
      [0.02, 0.628, 0.88],
      [0.14, 0.53, 0.73],
      [0.56, 0.38, 0.93],
      [0.938, 0.22, 1],
      [1, -1.49, 0.22],
    ]);
    prow('ceramic', [
      [0.055, 0.41, 0.66],
      [0.048, 0.635, 1],
      [0.181, 0.562, 1],
      [0.191, 0.36, 0.74],
    ]);
    const wing = mirror([
      [0.265, -0.676, 0.759],
      [0.637, -0.567, 0.64],
      [0.876, -0.525, 0.61],
      [1.176, -0.501, 0.563],
      [1.474, -0.451, 0.51],
      [1.958, -0.37, 0.398],
    ]);
    frame.panel(
      'carbon',
      mirror([
        [-0.009, -0.592],
        [0.73, -0.503],
        [1.22, -0.44],
        [1.973, -0.32],
        [2.2, -1.4],
        [-0.026, -1.39],
      ]),
      0.636,
      0.029,
    );
    frame.rail('seal', wing, 0.135);
    frame.rail('lacquer', wing, 0.104, {
      lift: 0.013,
      profile: [
        [-1, -0.35, 0.11],
        [-0.97, 0.1, 0.38],
        [-0.92, 0.29, 0.69],
        [-0.78, 0.44, 0.97],
        [-0.59, 0.524, 1],
        [0.23, 0.565, 1],
        [0.47, 0.534, 1],
        [0.7, 0.477, 1],
        [0.83, 0.384, 0.94],
        [0.98, 0.159, 0.72],
        [1, -0.39, 0.24],
      ],
    });
    frame.rail('steel', wing, 0.008, { shift: side * 0.099, lift: 0.017 });
    frame.rail('graphite', wing, 0.015, { shift: -side * 0.094, lift: 0.014 });
    // Angled service banks flank the yoke. Retain the toggle travel below
    // each guard and recess the thumbwheels into a separate metal tray.
    frame.panel(
      'graphite',
      mirror([
        [0.936, -0.835],
        [1.067, -0.705],
        [1.614, -0.609],
        [1.759, -0.697],
        [1.712, -0.889],
        [1.101, -1.052],
      ]),
      0.408,
      0.019,
    );
    frame.panel(
      'steel',
      mirror([
        [1.004, -0.831],
        [1.088, -0.725],
        [1.608, -0.638],
        [1.721, -0.703],
        [1.674, -0.867],
        [1.12, -1.001],
      ]),
      0.39,
      0.013,
    );
    frame.panel(
      'seal',
      mirror([
        [1.071, -0.829],
        [1.103, -0.751],
        [1.593, -0.664],
        [1.678, -0.719],
        [1.646, -0.843],
        [1.125, -0.964],
      ]),
      0.38,
      0.009,
    );
    frame.toggle(side * 1.553, -0.768, 0.369);
    frame.toggle(side * 1.427, -0.793, 0.369);
    frame.rotary(side * 1.272, -0.811, 0.37, 0.062);
    frame.rotary(side * 1.148, -0.835, 0.369, 0.046);
    for (let i = 0; i < 4; i++)
      frame.dial(
        i === 1 ? 'ice' : 'steel',
        side * (1.134 + i * 0.047),
        -0.92 + i * 0.01,
        0.011,
        0.36,
        12,
      );
    frame.bolt(side * 1.668, -0.734, 0.375);
    frame.bolt(side * 1.085, -0.783, 0.373);
    frame.rail(
      'graphite',
      mirror([
        [1.134, -1.091, 0.33],
        [1.742, -0.937, 0.316],
        [1.967, -0.703, 0.297],
      ]),
      0.037,
    );
    // The foot of the bow terminates in a forged clamping shoe.
    frame.panel(
      'steel',
      mirror([
        [1.416, -0.397],
        [1.51, -0.151],
        [1.596, -0.132],
        [1.591, -0.27],
        [1.536, -0.444],
        [1.425, -0.485],
      ]),
      0.509,
      0.017,
    );
    frame.panel(
      'graphite',
      mirror([
        [1.445, -0.387],
        [1.517, -0.18],
        [1.57, -0.171],
        [1.565, -0.267],
        [1.517, -0.41],
        [1.449, -0.441],
      ]),
      0.49,
      0.014,
    );
    frame.bolt(side * 1.532, -0.232, 0.478, 0.018);
    frame.bolt(side * 1.476, -0.38, 0.478, 0.018);
    frame.rail(
      'accent',
      mirror([
        [1.534, -0.31, 0.477],
        [1.486, -0.319, 0.477],
      ]),
      0.005,
    );
    frame.bolt(side * 1.569, -0.048, 0.58, 0.016);
    frame.bolt(side * 1.495, 0.456, 0.514, 0.017);
    frame.bolt(side * 1.298, 0.84, 0.425, 0.013);
    frame.bolt(side * 1.33, 0.813, 0.425, 0.013);
    frame.bolt(side * 0.912, 0.972, 0.434, 0.014);
    // Recessed shift lamps on a milled rail above the dashboard.
    const array = mirror([
      [0.633, -0.562, 0.472],
      [0.831, -0.534, 0.453],
      [1.024, -0.513, 0.431],
    ]);
    frame.rail('steel', array, 0.035);
    frame.rail('seal', array, 0.03, { lift: 0.01 });
    for (let i = 0; i < 7; i++) {
      const x = 0.68 + i * 0.049,
        y = -0.555 + 0.128 * (x - 0.68),
        d = 0.444 - 0.103 * (x - 0.68);
      frame.dial('graphite', side * x, y, 0.021, d, 12);
      frame.lamp(
        i / 6,
        mirror([
          [x - 0.007, y, d - 0.004],
          [x + 0.007, y + 0.002, d - 0.004],
        ]),
        0.008,
      );
    }
    // Split shield and small annular grip controls.
    const arm = mirror([
      [0.581, -1.161, 0.408],
      [0.682, -0.924, 0.377],
      [0.75, -0.765, 0.394],
      [0.811, -0.724, 0.403],
      [0.853, -0.799, 0.405],
      [0.891, -1.14, 0.439],
    ]);
    yoke.grip('rubber', arm, 0.082);
    yoke.panel(
      'graphite',
      mirror([
        [0.496, -1.03],
        [0.519, -0.865],
        [0.695, -0.818],
        [0.765, -0.866],
        [0.727, -1.09],
      ]),
      0.373,
      0.024,
    );
    yoke.rail(
      'lacquer',
      mirror([
        [0.549, -0.89, 0.362],
        [0.597, -0.87, 0.363],
        [0.701, -0.854, 0.37],
      ]),
      0.014,
    );
    yoke.dial('seal', side * 0.657, -0.941, 0.067, 0.356);
    yoke.rotary(side * 0.657, -0.941, 0.346, 0.051);
    yoke.dial('steel', side * 0.739, -0.78, 0.044, 0.341);
    yoke.dial('seal', side * 0.739, -0.78, 0.034, 0.326);
    yoke.dial(
      side === 1 ? 'enamel' : 'graphite',
      side * 0.739,
      -0.78,
      0.025,
      0.312,
    );

    yoke.bolt(side * 0.555, -0.951, 0.356);
  }
  dash.plate('carbon', 0, -0.88, 1.39, 0.716, 0.574, 0.11, 0.196, 0.04);
  dash.plate('steel', 0, -0.87, 1.302, 0.63, 0.54, 0.094, 0.198, 0.019);
  dash.plate('graphite', 0, -0.872, 1.271, 0.61, 0.527, 0.092, 0.191, 0.019);
  dash.plate('seal', 0, -0.824, 1.055, 0.386, 0.504, 0.042, 0.047, 0.019);
  for (const s of [-1, 1]) {
    dash.bolt(s * 0.568, -0.673, 0.515);
    dash.bolt(s * 0.546, -0.829, 0.5);
    dash.bolt(s * 0.461, -0.591, 0.509, 0.012);
  }
  return { number: '07', width: 0.91, height: 0.302, y: -0.815, d: 0.498 };
}
