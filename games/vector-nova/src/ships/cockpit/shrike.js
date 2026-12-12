// 08 — the wing's crescent continues across two white instrument pods.
// The swept windscreen mullions leave an open skylight above the nose.
export function shrike(frame, dash, yoke) {
  for (const s of [-1, 1]) {
    const mirror = (path) => path.map(([x, y, d]) => [s * x, y, d]);
    const rib = mirror([
      [0.46, 1.24, 0.32],
      [0.87, 0.993, 0.39],
      [1.163, 0.76, 0.47],
      [1.416, 0.403, 0.576],
      [1.582, -0.032, 0.64],
      [1.73, -0.44, 0.65],
    ]);
    frame.rail('carbon', rib, 0.068);
    frame.rail('silver', rib, 0.016, { shift: -s * 0.055, lift: 0.012 });
    frame.rail('enamel', rib, 0.029, { shift: s * 0.013, lift: 0.016 });
    frame.rail('seal', rib, 0.011, { shift: -s * 0.078 });
    const fork = mirror([
      [2.09, 1.049, 0.327],
      [1.63, 0.578, 0.391],
      [1.507, 0.387, 0.464],
      [1.464, 0.306, 0.52],
    ]);
    frame.rail('graphite', fork, (t) => 0.034 + t * 0.027);
    frame.rail('steel', fork, 0.009, { shift: s * 0.024, lift: 0.013 });
    frame.panel(
      'steel',
      mirror([
        [1.336, 0.498],
        [1.401, 0.53],
        [1.55, 0.329],
        [1.59, 0.164],
        [1.47, 0.123],
        [1.421, 0.278],
      ]),
      0.48,
      0.012,
    );
    frame.panel(
      'graphite',
      mirror([
        [1.363, 0.482],
        [1.397, 0.49],
        [1.527, 0.309],
        [1.556, 0.186],
        [1.483, 0.159],
        [1.443, 0.287],
      ]),
      0.459,
      0.012,
    );
    frame.bolt(s * 1.398, 0.443, 0.444, 0.013);
    frame.bolt(s * 1.509, 0.22, 0.444, 0.018);
    // Pearl fairing over the outer sill and a narrow bank of canted vanes.
    const shoulder = mirror([
      [0.58, -0.814, 0.83],
      [0.945, -0.668, 0.8],
      [1.231, -0.448, 0.745],
      [1.46, -0.268, 0.682],
      [1.722, -0.193, 0.57],
      [1.98, -0.249, 0.515],
    ]);
    frame.rail('seal', shoulder, 0.121);
    frame.rail('ceramic', shoulder, 0.098, { lift: 0.026 });
    frame.rail('enamel', shoulder, 0.019, { shift: s * 0.04, lift: 0.049 });
    frame.rail('silver', shoulder, 0.01, { shift: s * 0.083, lift: 0.04 });
    // Exposed fairing returns drape over the wing roots.
    const ridge = mirror([
      [0.858, -0.513, 1.94],
      [1.212, -0.352, 1.576],
      [1.548, -0.184, 1.213],
      [1.927, -0.089, 0.93],
    ]);
    frame.rail('enamel', ridge, (t) => 0.018 + 0.115 * t);
    frame.rail('silver', ridge, (t) => 0.004 + 0.007 * t, {
      lift: 0.042,
      shift: s * 0.009,
    });
    frame.panel(
      'carbon',
      mirror([
        [-0.03, -0.665],
        [0.783, -0.633],
        [1.26, -0.405],
        [1.913, -0.199],
        [1.93, -1.283],
        [-0.03, -1.27],
      ]),
      0.605,
      0.024,
    );
    const sweep = mirror([
      [0.413, -0.815, 0.619],
      [0.797, -0.698, 0.5],
      [1.015, -0.562, 0.49],
      [1.329, -0.434, 0.497],
      [1.628, -0.404, 0.464],
      [1.974, -0.495, 0.38],
    ]);
    frame.rail('graphite', sweep, (t) => 0.094 + 0.05 * Math.sin(t * Math.PI));
    frame.rail('ceramic', sweep, 0.059, { shift: s * 0.041, lift: 0.026 });
    frame.rail('enamel', sweep, 0.016, { shift: -s * 0.033, lift: 0.036 });
    frame.rail('seal', sweep, 0.028, { shift: -s * 0.08, lift: 0.034 });
    for (let i = 0; i < 12; i++) {
      const x = 1.019 + i * 0.05;
      const arc = (u) => -0.488 - 0.51 * (1.583 - u) ** 2;
      frame.lamp(
        i / 11,
        mirror([
          [x, arc(x), 0.413],
          [x + 0.04, arc(x + 0.04), 0.412],
        ]),
        0.009,
      );
    }
    frame.panel(
      'steel',
      mirror([
        [1.13, -0.802],
        [1.226, -0.675],
        [1.524, -0.598],
        [1.724, -0.646],
        [1.61, -0.812],
        [1.254, -0.946],
      ]),
      0.436,
      0.021,
    );
    frame.panel(
      'seal',
      mirror([
        [1.183, -0.793],
        [1.246, -0.694],
        [1.51, -0.635],
        [1.674, -0.664],
        [1.59, -0.779],
        [1.255, -0.893],
      ]),
      0.412,
      0.018,
    );
    for (let i = 0; i < 7; i++) {
      const x = 1.223 + i * 0.054;
      const vane = mirror([
        [x + 0.025, -0.727 + i * 0.008, 0.385],
        [x + 0.069, -0.827 + i * 0.014, 0.384],
      ]);
      frame.rail('graphite', vane, 0.015, { steps: 1 });
      frame.rail('steel', vane, 0.003, {
        steps: 1,
        lift: 0.004,
        shift: s * 0.011,
      });
    }
    frame.bolt(s * 1.048, -0.765, 0.421);
    frame.rail(
      'silver',
      mirror([
        [1.232, -1.08, 0.371],
        [1.64, -0.867, 0.358],
        [1.926, -0.876, 0.316],
      ]),
      0.022,
    );
    frame.panel(
      'graphite',
      mirror([
        [0.901, -1.021],
        [0.947, -0.858],
        [1.098, -0.794],
        [1.211, -0.922],
        [1.194, -1.122],
      ]),
      0.352,
      0.02,
    );
    frame.rotary(s * 1.086, -0.917, 0.331, 0.069);
    frame.toggle(s * 0.972, -0.975, 0.325);
    frame.bolt(s * 1.177, -0.964, 0.326);
    for (let i = 0; i < 4; i++)
      frame.dial(
        i === 0 ? 'ice' : 'seal',
        s * (1.301 + i * 0.052),
        -0.947 + i * 0.025,
        0.011,
        0.351,
        12,
      );
    // The head of each grip carries a recessed thumb wheel and trigger.
    const handle = mirror([
      [0.6, -1.11, 0.37],
      [0.789, -0.935, 0.389],
      [0.933, -0.734, 0.411],
      [0.957, -0.698, 0.417],
    ]);
    yoke.grip('rubber', handle, 0.079);
    yoke.rail('enamel', handle, 0.021, { shift: -s * 0.042, lift: 0.022 });
    yoke.panel(
      'steel',
      mirror([
        [0.591, -0.967],
        [0.69, -0.788],
        [0.83, -0.703],
        [0.9, -0.734],
        [0.773, -0.948],
        [0.642, -1.032],
      ]),
      0.341,
      0.014,
    );
    yoke.panel(
      'graphite',
      mirror([
        [0.611, -0.959],
        [0.713, -0.801],
        [0.818, -0.738],
        [0.863, -0.747],
        [0.755, -0.925],
        [0.647, -1.007],
      ]),
      0.329,
      0.012,
    );
    yoke.dial('enamel', s * 0.766, -0.832, 0.066, 0.316);
    yoke.rotary(s * 0.766, -0.832, 0.309, 0.047);
    yoke.bolt(s * 0.666, -0.939, 0.315);
    yoke.panel(
      'graphite',
      mirror([
        [0.843, -0.725],
        [0.907, -0.638],
        [0.992, -0.667],
        [1.02, -0.703],
        [0.975, -0.792],
        [0.905, -0.783],
      ]),
      0.344,
      0.016,
    );
    yoke.rail(
      'silver',
      mirror([
        [0.865, -0.725, 0.337],
        [0.924, -0.653, 0.338],
        [0.993, -0.674, 0.341],
        [0.991, -0.736, 0.342],
      ]),
      0.014,
    );
    yoke.dial('seal', s * 0.929, -0.708, 0.039, 0.317);
    yoke.dial('steel', s * 0.929, -0.708, 0.034, 0.311);
    yoke.dial('enamel', s * 0.929, -0.708, 0.025, 0.304);
  }
  dash.plate('carbon', 0, -0.894, 1.195, 0.72, 0.481, 0.181, -0.116, 0.023);
  dash.plate('enamel', 0, -0.898, 1.132, 0.682, 0.463, 0.147, -0.101, 0.018);
  dash.plate('graphite', 0, -0.91, 1.103, 0.664, 0.445, 0.134, -0.076, 0.015);
  dash.plate('seal', 0, -0.812, 1.046, 0.392, 0.428, 0.081, -0.03, 0.014);
  for (const s of [-1, 1]) dash.bolt(s * 0.553, -0.847, 0.43, 0.012);
  return { width: 0.939, height: 0.314, y: -0.81, d: 0.42, number: '08' };
}
