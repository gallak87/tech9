// Author the three projections in model metres, never on a screenshot. The
// paint channels are weights for the original finish, porcelain and livery.
// Alpha carries the ambient visibility baked from the same mesh.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { launchVerificationBrowser } from './verification-browser.mjs';
import { getBossHull } from '../src/ships/boss-hulls.js';

const id = process.argv[2];
const { min, max } = getBossHull(id).bounds;
const dir = resolve('.experiments/boss-finish', id);
await mkdir(dir, { recursive: true });
const source = resolve(dir, 'visibility.png');
execFileSync(process.execPath, ['tools/bake-boss-occlusion.mjs', id, source], {
  stdio: 'inherit',
});
const ao = (await readFile(source)).toString('base64');
const browser = await launchVerificationBrowser();
try {
  const page = await browser.newPage();
  for (const size of [2048, 1024]) {
    const png = await page.evaluate(paint, { id, min, max, size, ao });
    await writeFile(
      'assets/ships/bosses/' + id + (size === 1024 ? '-low' : '') + '.png',
      Buffer.from(png.split(',')[1], 'base64'),
    );
  }
} finally {
  await browser.close();
}

async function paint({ id, min, max, size, ao }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const W = max[0] - min[0],
    H = max[1] - min[1],
    L = max[2] - min[2];
  const base = '#ff0000',
    ink = '#000600',
    white = '#00d500',
    silver = '#005300',
    slate = '#001800',
    color = '#0000ff',
    shade = '#950000',
    edge = '#00a400';
  const path = (points, style, width = 0) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    if (width) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fillStyle = style;
      ctx.fill();
    }
  };
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const seam = (points, w = 0.025) => {
    ctx.save();
    ctx.translate(w * 0.54, -w * 0.76);
    path(points, edge, w * 1.15);
    ctx.restore();
    path(points, ink, w);
  };
  function stud(x, y, r = 0.06) {
    for (const [scale, dy, c] of [
      [1.28, -0.22, edge],
      [1, 0, ink],
      [0.64, 0.1, silver],
      [0.29, 0.06, ink],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y + dy * r, r * scale, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  function hatch(x, y, w, h, r, c, stroke = 0.024) {
    const p = [
      [x, y],
      [x + w - r, y],
      [x + w, y + r],
      [x + w, y + h],
      [x + r, y + h],
      [x, y + h - r],
      [x, y],
    ];
    path(p, c);
    seam(p, stroke);
    stud(x + r, y + r, r * 0.25);
    stud(x + w - r, y + h - r, r * 0.25);
  }
  function mark(x, y, text, h, c, angle = 0, direction = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale((direction * h) / 74, -h / 74);
    ctx.fillStyle = c;
    ctx.font = '900 100px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  function hazard(x, y, h, n, c) {
    for (let i = 0; i < n; i++) {
      const u = x + i * 0.68 * h;
      path(
        [
          [u, y],
          [u + h * 0.38, y],
          [u + h * 0.92, y + h],
          [u + h * 0.54, y + h],
        ],
        c,
      );
    }
  }
  function paired(draw) {
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.scale(sign, 1);
      draw(sign);
      ctx.restore();
    }
  }
  function plan() {
    if (id === 'bulwark') {
      paired(() => {
        // Traverse the three shield plates with an inset black-and-gold chevron.
        path(
          [
            [0.21, 3.92],
            [1.83, 3.92],
            [2.13, 6.28],
            [2.88, 7.32],
            [2.64, 8.93],
            [1.4, 8.95],
            [1.17, 7.28],
          ],
          slate,
        );
        path(
          [
            [0.82, 3.82],
            [1.36, 3.82],
            [1.98, 6.41],
            [2.74, 7.56],
            [2.55, 8.35],
            [1.55, 6.62],
          ],
          white,
        );
        path(
          [
            [0.4, 3.8],
            [0.62, 3.8],
            [1.46, 6.91],
            [1.24, 6.65],
          ],
          color,
        );
        seam(
          [
            [0, 4.19],
            [1.28, 4.19],
            [1.9, 4.75],
            [2.2, 4.75],
          ],
          0.022,
        );
        seam(
          [
            [0, 6.19],
            [1.32, 6.19],
            [2.3, 5.91],
            [4.16, 5.43],
            [5.59, 4.95],
          ],
          0.022,
        );
        for (const z of [4.04, 4.32, 5.91, 6.35, 8.95]) stud(1.79, z, 0.055);
        for (const z of [4.21, 5.13]) stud(4.86, z, 0.053);
        path(
          [
            [0.03, 7.44],
            [0.73, 7.77],
            [0.73, 8.14],
            [0.03, 7.81],
          ],
          color,
        );
        path(
          [
            [0.03, 7.99],
            [0.73, 8.32],
            [0.73, 8.69],
            [0.03, 8.36],
          ],
          white,
        );
        path(
          [
            [0, 9.38],
            [1.62, 9.08],
            [3.53, 8.14],
            [5.98, 6.16],
          ],
          ink,
          0.13,
        );
        path(
          [
            [0, 9.65],
            [1.67, 9.31],
            [3.57, 8.42],
            [5.99, 6.43],
          ],
          white,
          0.09,
        );
        // Ceramic mantle with overlapping graphite skirts.
        path(
          [
            [4.79, 4.1],
            [4.79, 1.94],
            [3.92, 0.91],
            [3.92, -1.61],
            [4.57, -1.04],
            [4.57, 0.61],
            [5.38, 1.65],
            [5.38, 4.1],
          ],
          slate,
        );
        path(
          [
            [4.12, -5.98],
            [4.32, -3.54],
            [5.15, -2.47],
            [5.15, 0.57],
            [5.99, 1.62],
            [5.99, -3.67],
            [4.96, -4.44],
            [4.96, -5.98],
          ],
          color,
        );
        for (const z of [-4.81, -2.24, 0.52, 1.96]) {
          seam(
            [
              [3.2, z - 0.37],
              [4.37, z - 0.37],
              [4.86, z],
              [6, z],
            ],
            0.022,
          );
          stud(4.37, z - 0.52, 0.044);
          stud(5.46, z - 0.14, 0.044);
        }
        hatch(3.77, 2.08, 0.84, 1.02, 0.14, shade, 0.019);
        hatch(4.02, -3.98, 0.75, 0.94, 0.09, shade, 0.019);
        path(
          [
            [5.65, -5.52],
            [5.74, -8.41],
            [5.23, -9.93],
            [3.86, -9.88],
            [4.72, -8.01],
            [4.72, -5.5],
          ],
          slate,
        );
        path(
          [
            [5.06, -5.6],
            [5.06, -8.05],
            [4.34, -9.7],
          ],
          color,
          0.156,
        );
        hazard(4.47, -6.32, 0.245, 6, white);
        seam([
          [2.57, -8.61],
          [3.1, -8.28],
          [4.51, -8.28],
          [5.54, -8.67],
        ]);
        for (const z of [-9.32, -8.54, -7.66, -5.84]) stud(5.31, z, 0.051);
        for (const z of [-8.43, -5.7]) stud(4.32, z, 0.052);
        rect(0.28, -5.97, 0.092, 2.08, slate);
      });
      for (const x of [-3.77, 3.77]) {
        mark(x, -9.32, '03', 0.73, ink);
        mark(x, -9.55, 'BULWARK', 0.132, white);
      }
      mark(0, 5.15, '03', 0.58, slate);
      mark(0, -5.63, '03', 0.31, slate);
      hazard(-0.2, -4.47, 0.113, 5, ink);
    }
    if (id === 'wraith') {
      paired(() => {
        path(
          [
            [1.1, -7.28],
            [2.4, -7.28],
            [3.56, -5.59],
            [3.91, -5.27],
            [3.39, -4.42],
            [2.53, -5.14],
            [2, -5.94],
          ],
          slate,
        );
        path(
          [
            [1.41, -7.28],
            [1.89, -7.28],
            [3.65, -5.16],
            [3.21, -5.07],
          ],
          color,
        );
        path(
          [
            [2.99, -7.28],
            [3.18, -7.28],
            [3.93, -6.15],
            [3.65, -6.11],
          ],
          color,
        );
        rect(1.64, -8.57, 0.23, 1.25, color);
        rect(2.92, -8.57, 0.09, 1.25, ink);
        hatch(1.99, -8.45, 0.82, 0.97, 0.096, slate, 0.013);
        hazard(2.3, -8.35, 0.091, 6, color);
        for (const x of [1.93, 2.86])
          for (const z of [-8.4, -7.48, -7.07]) stud(x, z, 0.033);
        for (const z of [-6.95, -5.75, -2.85, -1.18, 0.93]) {
          seam(
            [
              [1.44, z - 0.25],
              [2, z - 0.25],
              [2.41, z],
              [3.67, z],
              [3.91, z + 0.13],
            ],
            0.014,
          );
          stud(2.09, z - 0.126, 0.029);
        }
        path(
          [
            [1.85, -5.5],
            [2.2, -4.6],
            [2.1, -2.12],
            [1.78, 0.63],
            [1.97, 0.35],
            [2.36, -2.36],
            [2.53, -4.53],
          ],
          color,
        );
        path(
          [
            [3.91, -5.11],
            [3.76, -3.79],
            [3.25, -0.92],
            [2.76, 2.1],
            [2.48, 5.47],
            [2.99, 2.8],
            [3.7, -0.67],
            [4, -3.08],
          ],
          slate,
        );
        path(
          [
            [3.89, -4.54],
            [3.79, -3.19],
            [3.19, 0.43],
            [3.16, -0.1],
            [3.52, -2.66],
          ],
          color,
        );
        for (const z of [2.23, 2.38, 5.51, 7.95]) {
          const x = 2.5 - z * 0.034;
          path(
            [
              [x - 0.55, z - 0.29],
              [x + 0.57, z + 0.28],
            ],
            slate,
            z === 2.23 ? 0.088 : 0.026,
          );
        }
        path(
          [
            [2.21, 8.49],
            [2.45, 8.19],
            [2.42, 9],
            [1.96, 9],
            [1.99, 8.12],
          ],
          slate,
        );
        path(
          [
            [2.03, 8.21],
            [2.44, 8.51],
          ],
          color,
          0.088,
        );
        rect(0.37, -5.57, 0.094, 1.14, color);
      });
      for (const x of [-2.4, 2.4]) mark(x, -8.16, '02', 0.398, white);
      path(
        [
          [-0.25, -4.84],
          [0, -4.63],
          [0.25, -4.84],
          [0, -4.76],
        ],
        white,
      );
      for (const sign of [-1, 1])
        mark(sign * 2.92, -6.48, 'WRAITH', 0.128, ink, Math.PI / 2);
    }
    if (id === 'goliath') {
      paired(() => {
        // The bevel at the canopy seat carries the full-length courier sash.
        path(
          [
            [1.09, 18.92],
            [1.36, 16.4],
            [2.28, 13.77],
            [2.52, 10.6],
            [2.48, 4.9],
            [3.07, 3.77],
            [4.92, 3.77],
            [4.8, 8.75],
            [4.19, 11.6],
            [3.14, 14.5],
          ],
          silver,
        );
        path(
          [
            [1.09, 18.92],
            [2.42, 14.15],
            [2.94, 11.16],
            [3.04, 4.37],
            [4.14, 4.37],
            [4.08, 9.46],
            [3.46, 12.44],
          ],
          color,
        );
        seam([
          [1.25, 16.2],
          [2.13, 14.45],
          [4.3, 13.89],
          [5.1, 13.32],
        ]);
        seam([
          [2, 7.84],
          [4.57, 7.84],
          [5.12, 8.44],
          [5.9, 8.44],
        ]);
        seam([
          [2, 4.18],
          [4.8, 4.18],
          [5.18, 4.8],
          [6, 4.8],
        ]);
        for (const z of [5.02, 7.5, 8.17, 10.3, 11.61])
          stud(z > 10 ? 4.08 : 4.53, z);
        hatch(4.56, 5.18, 0.72, 1.62, 0.17, shade);
        for (const z of [-18.43, -11.5, -8.44]) {
          seam([
            [2.88, z],
            [3.5, z],
            [3.83, z + 0.36],
            [6.98, z + 0.36],
            [7.47, z],
            [8, z],
          ]);
          for (const x of [3.55, 7.31]) stud(x, z + 0.42);
        }
        path(
          [
            [3.11, -10.89],
            [3.97, -10.45],
            [5.02, -7.72],
            [7.81, -6.56],
            [8, -8.28],
            [6.34, -9.11],
            [5.97, -11],
          ],
          slate,
        );
        path(
          [
            [6.13, -10.81],
            [7.93, -10.81],
            [8, -8.52],
            [6.41, -9.34],
          ],
          color,
        );
        path(
          [
            [7.1, -18.16],
            [7.38, -18.16],
            [7.38, -12.49],
            [7.1, -12.04],
          ],
          color,
        );
        for (const z of [-18.54, -13.7, -10.03]) hazard(3.34, z, 0.24, 4, ink);
        for (const z of [-19.19, -16.8, -14.2, -12.27]) {
          stud(3.37, z);
          stud(7.56, z);
        }
        for (const z of [-8, -3, 2]) {
          seam([
            [0, z - 1.17],
            [1.99, z - 1.17],
            [2.22, z - 0.86],
            [2.22, z + 0.86],
            [1.99, z + 1.17],
            [0, z + 1.17],
          ]);
          rect(2.38, z - 0.58, 0.29, 1.16, color);
          hazard(1.04, z - 0.98, 0.15, 6, slate);
        }
      });
      for (const [z, num] of [
        [-8, '03'],
        [-3, '02'],
        [2, '01'],
      ]) {
        mark(-1.33, z - 0.59, num, 1.16, slate);
        mark(0.89, z + 0.26, 'CARGO', 0.28, ink);
        rect(0.09, z - 0.02, 1.59, 0.107, color);
        mark(0.88, z - 0.44, 'LOCK', 0.2, ink);
      }
      for (const x of [-5.4, 5.4]) {
        rect(x - 1.25, -17.96, 2.5, 1.6, slate);
        mark(x, -17.68, '04', 1.04, white);
        mark(x + 0.98 * Math.sign(x), -15, 'GOLIATH', 0.29, ink, Math.PI / 2);
      }
      mark(0, -11.42, 'CAUTION', 0.21, ink);
      for (const x of [-3.57, 3.57]) mark(x, 4.78, '04', 0.67, white);
    }
  }
  function flank(sign) {
    // Both elevations run from bow to stern, as in the visibility bake.
    // Reverse only the type on +X so the fittings still line up on both sides.
    const label = (x, y, text, h, c) => mark(x, y, text, h, c, 0, -sign);
    if (id === 'bulwark') {
      path(
        [
          [-9.33, 0.09],
          [-9.33, 2.6],
          [-8.6, 2.6],
          [-7.52, 0.92],
          [-5.01, 0.92],
          [-4.65, 0.4],
          [-7.77, 0.4],
          [-8.46, 1.27],
          [-8.46, 0.08],
        ],
        ink,
      );
      label(-7.2, 1.18, 'B3', 0.48, ink);
      hazard(-6.62, 1.75, 0.146, 5, white);
      path(
        [
          [-4.28, 2.6],
          [-3.57, 1.37],
          [-2.46, 1.38],
          [-1.93, 2.64],
          [-0.19, 2.61],
          [-0.77, 0.39],
          [-3.61, 0.39],
          [-4.91, 2.6],
        ],
        slate,
      );
      path(
        [
          [-4.25, 2.51],
          [-3.51, 1.46],
          [-2.11, 1.46],
          [-1.6, 2.42],
          [-1.13, 2.57],
          [-1.94, 1.13],
          [-3.67, 1.13],
          [-4.57, 2.54],
        ],
        color,
      );
      for (const z of [-8.77, -6.1, -4.44, -2.87, 0.8, 3.59]) {
        seam(
          [
            [z, 0.47],
            [z, 1.79],
            [z + 0.5, 2.25],
            [z + 0.5, 2.66],
          ],
          0.021,
        );
        stud(z + 0.17, 1.82, 0.048);
      }
      label(1.61, 1.47, 'BULWARK', 0.237, ink);
      hazard(3.39, 1.45, 0.27, 6, slate);
    }
    if (id === 'wraith') {
      path(
        [
          [-8.36, 0.235],
          [-7.53, 0.24],
          [-7.52, 1.11],
          [-7.62, 1.11],
          [-7.95, 0.5],
          [-8.36, 0.5],
        ],
        color,
      );
      label(-7.99, 0.82, 'WR', 0.192, white);
      hazard(-8.14, 0.68, 0.056, 7, silver);
      for (const z of [-8.21, -7.31, -6.72]) stud(z, 1.18, 0.035);
    }
    if (id === 'goliath') {
      path(
        [
          [-19.65, 0.08],
          [-10.64, 0.08],
          [-7.14, 1.27],
          [-8, 1.79],
          [-10.54, 0.72],
          [-18.24, 0.72],
          [-19, 1.67],
          [-19.65, 1.67],
        ],
        slate,
      );
      path(
        [
          [-17.52, 4.75],
          [-17.52, 3.94],
          [-13.03, 3.94],
          [-10.96, 3.67],
          [-9.34, 1.08],
          [-8.11, 1.18],
          [-9.98, 4.65],
        ],
        color,
      );
      for (const z of [-18.67, -11.28, -8.34, 4.17, 14.77]) {
        seam([
          [z, 0],
          [z, 0.96],
          [z + 0.54, 1.55],
          [z + 0.54, 3.64],
          [z, 4.3],
          [z, 5.1],
        ]);
        stud(z - 0.22, 0.8);
        stud(z - 0.22, 4.08);
      }
      label(-7.44, 1.61, '04', 1.03, slate);
      label(-15.32, 0.84, 'GOLIATH', 0.28, ink);
      path(
        [
          [3.1, 2.02],
          [5.91, 3.56],
          [5.91, 5.3],
          [4.92, 5.3],
          [3.1, 4.1],
        ],
        color,
      );
      label(4.83, 3.65, '04', 0.71, white);
      hatch(14.69, 1.24, 1.86, 0.89, 0.21, shade);
      hazard(16.14, 0.8, 0.22, 6, slate);
      seam([
        [6, 4.68],
        [7.11, 4.17],
        [10.68, 4.17],
        [12.28, 3.55],
        [13.94, 3.4],
      ]);
      for (const z of [7.45, 9.61, 10.47]) stud(z, 4.41);
    }
  }
  rect(0, 0, size, size, base);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Atlas X grows toward ship +X, which is left in the overhead view.
  function tile(x, w, project, draw) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x * size, 0, w * size, size);
    ctx.clip();
    ctx.setTransform(...project);
    draw();
    ctx.restore();
  }
  tile(
    0,
    0.5,
    [(-size * 0.5) / W, 0, 0, -size / L, size * 0.25, size * 0.5],
    plan,
  );
  for (const sign of [-1, 1]) {
    const start = sign === 1 ? 0.5 : 0.75;
    tile(
      start,
      0.25,
      [
        0,
        -size / L,
        (size * 0.25) / H,
        0,
        size * (start - (0.25 * min[1]) / H),
        size * 0.5,
      ],
      () => flank(sign),
    );
  }
  const paint = ctx.getImageData(0, 0, size, size);
  const image = new Image();
  image.src = 'data:image/png;base64,' + ao;
  await image.decode();
  ctx.drawImage(image, 0, 0, size, size);
  const occlusion = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < occlusion.length; i += 4)
    paint.data[i + 3] = occlusion[i];
  ctx.putImageData(paint, 0, 0);
  return canvas.toDataURL('image/png');
}
