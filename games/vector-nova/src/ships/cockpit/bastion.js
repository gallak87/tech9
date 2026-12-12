// 09 — a box-section bridge between twin cooling galleries. Heavy latches,
// bolted metal ribs and orange bands echo the endurance hull outside.
export function bastion(frame, dash, yoke) {
  const header = [
    [-1.93, 0.965, 0.422],
    [-1.18, 0.943, 0.52],
    [-0.61, 0.963, 0.565],
    [0, 0.976, 0.577],
    [0.61, 0.963, 0.565],
    [1.18, 0.943, 0.52],
    [1.93, 0.965, 0.422],
  ];
  frame.rail('carbon', header, 0.103);
  frame.rail('steel', header, 0.014, { shift: -0.087, lift: 0.014 });
  frame.rail('bronze', header, 0.017, { shift: -0.04, lift: 0.027 });
  frame.plate('graphite', 0, 0.986, 0.608, 0.162, 0.408, 0.035, 0.055);
  frame.plate('seal', 0, 0.97, 0.467, 0.073, 0.392, 0.019);
  for (let i = -4; i <= 4; i++) {
    frame.plate(
      i === 0 ? 'amber' : 'bronze',
      i * 0.047,
      0.973,
      0.028,
      0.037,
      0.38,
      0.004,
    );
  }
  for (const s of [-1, 1]) {
    const mirror = (path) => path.map(([x, y, d]) => [s * x, y, d]);
    const beam = mirror([
      [1.06, 1.09, 0.49],
      [1.204, 0.854, 0.535],
      [1.309, 0.605, 0.58],
      [1.405, 0.21, 0.618],
      [1.535, -0.49, 0.659],
    ]);
    frame.rail('seal', beam, 0.105);
    frame.rail('steel', beam, 0.084, { lift: 0.016 });
    frame.rail('graphite', beam, 0.067, { lift: 0.034 });
    frame.rail('bronze', beam, 0.011, { shift: s * 0.042, lift: 0.052 });
    frame.rail('seal', beam, 0.013, { shift: -s * 0.036, lift: 0.05 });
    frame.panel(
      'graphite',
      mirror([
        [1.013, 1.07],
        [1.218, 1.06],
        [1.314, 0.798],
        [1.155, 0.753],
        [1.028, 0.854],
      ]),
      0.392,
      0.021,
    );
    frame.bolt(s * 1.205, 0.831, 0.38, 0.023);
    frame.bolt(s * 1.143, 0.961, 0.38);
    frame.panel(
      'bronze',
      mirror([
        [1.325, 0.175],
        [1.491, 0.213],
        [1.57, -0.178],
        [1.39, -0.221],
      ]),
      0.492,
      0.018,
    );
    frame.panel(
      'graphite',
      mirror([
        [1.34, 0.158],
        [1.478, 0.189],
        [1.548, -0.149],
        [1.407, -0.197],
      ]),
      0.467,
      0.016,
    );
    frame.bolt(s * 1.419, 0.128, 0.451, 0.018);
    frame.bolt(s * 1.476, -0.135, 0.451, 0.018);
    for (let i = 0; i < 4; i++) {
      const x = 1.36 + i * 0.009,
        y = 0.04 - i * 0.033;
      frame.rail(
        i === 0 ? 'bronze' : 'enamel',
        mirror([
          [x, y, 0.452],
          [x + 0.124, y + 0.031, 0.452],
        ]),
        0.009,
        { steps: 1 },
      );
    }

    // Chisel noses project beyond the glass. Keep the dark channel between
    // them open all the way down to the centre console.
    frame.panel(
      'graphite',
      mirror([
        [0.674, -0.665],
        [0.814, -0.339],
        [0.932, -0.301],
        [1.416, -0.264],
        [1.949, -0.221],
        [2, -0.81],
      ]),
      1.17,
      0.015,
    );
    frame.rail(
      'steel',
      mirror([
        [0.804, -0.351, 1.119],
        [0.837, -0.314, 1.105],
        [0.923, -0.294, 1.095],
        [1.39, -0.26, 1.124],
        [1.85, -0.22, 1.156],
      ]),
      0.017,
    );
    frame.panel(
      'ceramic',
      mirror([
        [0.73, -0.64],
        [0.848, -0.346],
        [0.93, -0.308],
        [1.84, -0.241],
        [2.01, -0.482],
        [1.26, -0.742],
      ]),
      1.135,
      0.016,
    );
    frame.panel(
      'enamel',
      mirror([
        [0.841, -0.391],
        [0.864, -0.34],
        [1.84, -0.269],
        [1.887, -0.317],
      ]),
      1.124,
      0.004,
    );
    frame.panel(
      'seal',
      mirror([
        [0.927, -0.544],
        [0.982, -0.425],
        [1.28, -0.403],
        [1.388, -0.521],
      ]),
      1.102,
      0.008,
    );
    for (let i = 0; i < 4; i++) {
      const y = -0.439 - i * 0.028;
      frame.rail(
        'steel',
        mirror([
          [0.99 - i * 0.01, y, 1.082],
          [1.274 + i * 0.025, y + 0.022, 1.082],
        ]),
        0.007,
        { steps: 1 },
      );
    }
    frame.panel(
      'carbon',
      mirror([
        [-0.026, -0.633],
        [0.605, -0.623],
        [1.083, -0.508],
        [1.857, -0.374],
        [1.97, -1.22],
        [-0.03, -1.235],
      ]),
      0.655,
      0.026,
    );
    const sill = mirror([
      [0.33, -0.665, 0.677],
      [0.823, -0.588, 0.631],
      [1.362, -0.477, 0.573],
      [1.96, -0.357, 0.492],
    ]);
    frame.rail('graphite', sill, 0.078);
    frame.rail('bronze', sill, 0.019, { shift: s * 0.043, lift: 0.017 });
    frame.rail('silver', sill, 0.007, { shift: s * 0.061, lift: 0.012 });
    frame.panel(
      'steel',
      mirror([
        [0.906, -0.73],
        [1.005, -0.584],
        [1.744, -0.445],
        [1.915, -0.64],
        [1.74, -1.088],
        [1.186, -1.12],
      ]),
      0.433,
      0.025,
    );
    frame.panel(
      'graphite',
      mirror([
        [0.956, -0.739],
        [1.032, -0.601],
        [1.727, -0.468],
        [1.876, -0.661],
        [1.713, -1.05],
        [1.209, -1.082],
      ]),
      0.415,
      0.026,
    );
    frame.panel(
      'seal',
      mirror([
        [1.103, -0.694],
        [1.642, -0.58],
        [1.702, -0.616],
        [1.666, -0.732],
        [1.14, -0.847],
      ]),
      0.387,
      0.016,
    );
    for (let i = 0; i < 9; i++) {
      const x = 1.158 + i * 0.056,
        y = -0.79 + i * 0.012;
      frame.lamp(
        i / 8,
        mirror([
          [x, y, 0.362],
          [x + 0.019, y + 0.078, 0.363],
        ]),
        0.018,
      );
    }
    frame.bolt(s * 1.053, -0.669, 0.401, 0.023);
    frame.rail(
      'bronze',
      mirror([
        [1.205, -0.67, 0.38],
        [1.49, -0.61, 0.38],
      ]),
      0.006,
    );
    for (const x of [1.055, 1.095, 1.135])
      frame.dial('steel', s * x, -0.904 + (x - 1.055) * 0.32, 0.018, 0.33, 12);
    frame.bolt(s * 1.722, -0.544, 0.399, 0.022);
    frame.panel(
      'steel',
      mirror([
        [1.132, -0.931],
        [1.702, -0.781],
        [1.84, -0.836],
        [1.81, -1.169],
        [1.25, -1.11],
      ]),
      0.376,
      0.017,
    );
    for (let i = 0; i < 3; i++)
      frame.toggle(s * (1.435 + i * 0.11), -0.942 + 0.026 * i, 0.356);
    frame.rotary(s * 1.294, -0.958, 0.358, 0.069);
    frame.bolt(s * 1.731, -0.871, 0.362);
    frame.dial('amber', s * 1.725, -0.944, 0.016, 0.357);
    // Cast steering horns with a scalloped rubber return and thumb switches.
    yoke.grip(
      'rubber',
      mirror([
        [0.712, -1.135, 0.362],
        [0.86, -0.991, 0.384],
        [0.946, -0.781, 0.384],
        [0.989, -0.726, 0.396],
        [1.06, -0.803, 0.414],
        [1.085, -1.116, 0.423],
      ]),
      0.082,
    );
    yoke.panel(
      'steel',
      mirror([
        [0.577, -1.18],
        [0.692, -0.824],
        [0.826, -0.71],
        [0.966, -0.723],
        [0.91, -0.934],
        [0.78, -1.161],
      ]),
      0.317,
      0.024,
    );
    yoke.panel(
      'graphite',
      mirror([
        [0.616, -1.13],
        [0.721, -0.833],
        [0.836, -0.738],
        [0.924, -0.751],
        [0.879, -0.941],
        [0.765, -1.132],
      ]),
      0.299,
      0.012,
    );
    yoke.dial('bronze', s * 0.837, -0.844, 0.069, 0.278);
    yoke.dial('seal', s * 0.837, -0.844, 0.056, 0.272);
    yoke.rotary(s * 0.837, -0.844, 0.266, 0.044);
    yoke.rail(
      'bronze',
      mirror([
        [0.651, -1.045, 0.282],
        [0.744, -1.015, 0.282],
      ]),
      0.012,
    );
    yoke.bolt(s * 0.751, -0.968, 0.279, 0.018);
  }
  yoke.plate('graphite', 0, -1.188, 1.54, 0.154, 0.278, 0.04);
  yoke.plate('steel', 0, -1.178, 1.448, 0.111, 0.269, 0.032);
  dash.plate('graphite', 0, -0.866, 1.414, 0.614, 0.521, 0.137, 0.054, 0.024);
  dash.plate('bronze', 0, -0.86, 1.329, 0.567, 0.492, 0.123, 0.058, 0.016);
  dash.plate('steel', 0, -0.862, 1.294, 0.54, 0.478, 0.116, 0.059, 0.014);
  dash.plate('carbon', 0, -0.873, 1.257, 0.527, 0.463, 0.115, 0.053, 0.012);
  dash.plate('seal', 0, -0.824, 1.099, 0.373, 0.44, 0.049, 0.025, 0.01);
  for (const s of [-1, 1]) {
    dash.bolt(s * 0.577, -0.749, 0.44, 0.017);
    dash.bolt(s * 0.575, -0.919, 0.44, 0.017);
  }
  return { number: '09', width: 0.981, height: 0.312, y: -0.813, d: 0.434 };
}
