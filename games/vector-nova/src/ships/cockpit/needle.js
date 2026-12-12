// 10 — a central spine between two rolled deck skins. Each side runs
// aft from the single spear tip, disappearing beneath the instrument hood.
export function needle(frame, dash, yoke) {
  const deck = [
    [0.014, -0.238, 2.837],
    [0.056, -0.252, 2.61],
    [0.143, -0.281, 2.323],
    [0.273, -0.329, 1.991],
    [0.398, -0.39, 1.686],
    [0.622, -0.511, 1.293],
    [0.95, -0.701, 0.923],
  ];
  for (const s of [-1, 1]) {
    const mirror = (path) => path.map(([x, y, d]) => [s * x, y, d]);
    const deckSkin = (key, profile) =>
      frame.loft(
        key,
        deck.map(([w, y, d]) =>
          profile.map(([u, h, c]) => [s * u * w, y + h * w, d, c]),
        ),
      );
    deckSkin('enamel', [
      [0, -0.39, 0.24],
      [0, 0.01, 0.62],
      [0.17, 0.042],
      [0.245, 0.047],
      [0.33, 0.037],
      [0.64, -0.027],
      [0.79, -0.074],
      [0.97, -0.161, 0.78],
      [1, -0.27, 0.28],
      [0.94, -0.45, 0.14],
    ]);
    deckSkin('graphite', [
      [0, -0.039],
      [0, 0.062],
      [0.065, 0.055],
      [0.137, 0.024],
      [0.137, -0.073],
    ]);
    deckSkin('ceramic', [
      [0.556, -0.053],
      [0.56, -0.004],
      [0.72, -0.04],
      [0.727, -0.089],
    ]);
    deckSkin('silver', [
      [0.128, -0.036],
      [0.13, 0.039],
      [0.166, 0.045],
      [0.174, -0.02],
    ]);

    // Narrow roof flanges and raked side posts form a hexagonal aperture.
    const brow = mirror([
      [0.21, 1.228, 0.294],
      [0.624, 1.081, 0.363],
      [1.106, 0.951, 0.451],
      [1.436, 0.873, 0.494],
      [1.926, 0.773, 0.53],
    ]);
    frame.rail('carbon', brow, (t) => 0.05 + 0.033 * t);
    frame.rail('steel', brow, 0.012, { lift: 0.016, shift: -s * 0.054 });
    frame.rail('enamel', brow, 0.016, { lift: 0.014, shift: s * 0.022 });
    const strut = mirror([
      [1.531, 0.857, 0.455],
      [1.688, 0.609, 0.415],
      [1.805, 0.379, 0.42],
      [1.566, -0.036, 0.544],
      [1.419, -0.254, 0.618],
      [1.143, -0.446, 0.654],
      [0.843, -0.58, 0.694],
    ]);
    frame.rail('seal', strut, 0.089);
    frame.rail('carbon', strut, 0.075, { lift: 0.014 });
    frame.rail('silver', strut, 0.017, { shift: -s * 0.049, lift: 0.029 });
    frame.rail('enamel', strut, 0.024, { shift: s * 0.041, lift: 0.026 });
    frame.panel(
      'steel',
      mirror([
        [1.486, 0.0],
        [1.588, -0.059],
        [1.48, -0.312],
        [1.243, -0.456],
        [1.167, -0.357],
        [1.341, -0.207],
      ]),
      0.483,
      0.014,
    );
    frame.panel(
      'graphite',
      mirror([
        [1.496, -0.031],
        [1.557, -0.071],
        [1.447, -0.293],
        [1.253, -0.427],
        [1.202, -0.36],
        [1.365, -0.193],
      ]),
      0.468,
      0.009,
    );
    frame.bolt(s * 1.491, -0.101, 0.456, 0.017);
    frame.bolt(s * 1.28, -0.349, 0.456, 0.017);
    for (let i = 0; i < 3; i++) {
      const x = 1.336 + i * 0.029,
        y = -0.287 + i * 0.039;
      frame.rail(
        'seal',
        mirror([
          [x, y, 0.453],
          [x + 0.064, y + 0.024, 0.453],
        ]),
        0.009,
      );
    }
    frame.bolt(s * 1.504, 0.856, 0.441);
    frame.bolt(s * 1.567, 0.844, 0.441);
    frame.bolt(s * 1.657, 0.649, 0.376);
    frame.bolt(s * 1.68, 0.139, 0.411);

    // The upper edge of each sill descends into the nose. A recessed
    // graduated light bar follows the inner edge of the polished return.
    const sill = mirror([
      [0.297, -0.648, 0.72],
      [0.67, -0.618, 0.699],
      [1.097, -0.514, 0.579],
      [1.595, -0.36, 0.438],
      [2.05, -0.225, 0.337],
    ]);
    frame.panel(
      'carbon',
      mirror([
        [-0.014, -0.551],
        [0.801, -0.548],
        [1.866, -0.251],
        [2.09, -1.24],
        [-0.014, -1.24],
      ]),
      0.694,
      0.028,
    );
    frame.rail('graphite', sill, 0.094);
    frame.rail('enamel', sill, 0.058, { shift: s * 0.014, lift: 0.018 });
    frame.rail('steel', sill, 0.01, { shift: s * 0.076, lift: 0.021 });
    frame.rail('ceramic', sill, 0.014, { shift: -s * 0.031, lift: 0.029 });
    const strip = mirror([
      [0.506, -0.737, 0.465],
      [0.927, -0.67, 0.423],
      [1.42, -0.54, 0.386],
      [1.99, -0.372, 0.301],
    ]);
    frame.rail('graphite', strip, 0.05);
    frame.rail('seal', strip, 0.029, { lift: 0.013 });
    for (let i = 0; i < 16; i++) {
      const x = 0.83 + i * 0.054,
        y = -0.699 + 0.263 * (x - 0.83),
        d = 0.399 - 0.107 * (x - 0.83);
      frame.lamp(
        i / 15,
        mirror([
          [x, y, d],
          [x + 0.039, y + 0.01, d - 0.005],
        ]),
        0.01,
      );
    }

    // Staggered selector panel, with guarded switch and two thumbwheels.
    frame.panel(
      'steel',
      mirror([
        [1.053, -0.93],
        [1.217, -0.698],
        [1.738, -0.567],
        [1.834, -0.647],
        [1.76, -0.845],
        [1.266, -1.014],
      ]),
      0.337,
      0.017,
    );
    frame.panel(
      'graphite',
      mirror([
        [1.096, -0.925],
        [1.237, -0.719],
        [1.731, -0.596],
        [1.807, -0.655],
        [1.738, -0.824],
        [1.266, -0.984],
      ]),
      0.315,
      0.018,
    );
    frame.toggle(s * 1.626, -0.746, 0.297);
    frame.rotary(s * 1.445, -0.798, 0.288, 0.076);
    frame.rotary(s * 1.271, -0.851, 0.292, 0.053);
    frame.bolt(s * 1.719, -0.683, 0.303);
    frame.bolt(s * 1.18, -0.91, 0.304);
    for (let i = 0; i < 6; i++)
      frame.dial(
        i === 2 ? 'accent' : 'seal',
        s * (1.368 + i * 0.044),
        -0.897 + i * 0.012,
        0.01,
        0.304,
        12,
      );
    frame.rail(
      'enamel',
      mirror([
        [1.283, -1.094, 0.323],
        [1.659, -0.938, 0.301],
        [1.99, -0.821, 0.272],
      ]),
      0.028,
    );

    // Twin thin-walled steering horns, with the thumb switches inset in
    // milled paddles and a strip of exposed alloy at the leading edge.
    const arm = mirror([
      [1.061, -1.175, 0.322],
      [0.923, -0.88, 0.332],
      [0.857, -0.719, 0.351],
      [0.82, -0.604, 0.377],
      [0.745, -0.552, 0.388],
    ]);
    yoke.grip('rubber', arm, 0.077);
    yoke.rail('silver', arm, 0.017, { shift: -s * 0.06, lift: 0.018 });
    yoke.rail('enamel', arm, 0.015, { shift: -s * 0.029, lift: 0.025 });
    const paddle = mirror([
      [0.562, -1.129],
      [0.612, -0.797],
      [0.681, -0.596],
      [0.779, -0.523],
      [0.845, -0.586],
      [0.802, -0.814],
      [0.718, -1.144],
    ]);
    yoke.panel('steel', paddle, 0.309, 0.014);
    yoke.panel(
      'carbon',
      mirror([
        [0.591, -1.098],
        [0.634, -0.809],
        [0.702, -0.605],
        [0.778, -0.551],
        [0.82, -0.594],
        [0.777, -0.815],
        [0.697, -1.107],
      ]),
      0.295,
      0.01,
    );
    yoke.rotary(s * 0.723, -0.765, 0.274, 0.051);
    yoke.dial('seal', s * 0.766, -0.628, 0.042, 0.284);
    yoke.dial('silver', s * 0.766, -0.628, 0.035, 0.278);
    yoke.dial('enamel', s * 0.766, -0.628, 0.028, 0.27);
    yoke.bolt(s * 0.667, -0.914, 0.284);
  }
  dash.plate('graphite', 0, -0.9, 1.089, 0.805, 0.492, 0.154, -0.15, 0.026);
  dash.plate('enamel', 0, -0.899, 1.034, 0.748, 0.466, 0.154, -0.13, 0.019);
  dash.plate('steel', 0, -0.913, 1.001, 0.737, 0.45, 0.151, -0.13, 0.012);
  dash.plate('carbon', 0, -0.914, 0.969, 0.713, 0.44, 0.144, -0.152, 0.018);
  dash.plate('seal', 0, -0.818, 0.995, 0.398, 0.418, 0.053, -0.054, 0.01);
  for (const s of [-1, 1]) {
    dash.bolt(s * 0.314, -0.591, 0.425, 0.013);
    dash.bolt(s * 0.556, -0.924, 0.418, 0.014);
  }
  return { number: '10', width: 0.917, height: 0.304, y: -0.819, d: 0.412 };
}
