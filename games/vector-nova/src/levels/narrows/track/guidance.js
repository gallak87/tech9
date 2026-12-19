import * as T from 'three';
import { hazardAtPanel } from '../hazards.js';
import { framePoint } from '../../../track/frames.js';

// Read each sign from its own deck. Put both options in the same order
// as the roads in the driver's view, including while inverted.
function enamel(track, panel, upper) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const g = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  function draw(distance) {
    const gate = hazardAtPanel(track, panel.id, distance);
    g.fillStyle = '#04101f';
    g.fillRect(0, 0, 1024, 160);
    g.textBaseline = 'middle';
    for (const [i, ceiling] of [!upper, upper].entries()) {
      const y = 40 + i * 80;
      const arc = gate?.upper === ceiling;
      let label = 'CLEAR';
      if (panel.returnOnly) label = ceiling ? 'AUTO RETURN' : 'MERGE';
      else if (ceiling && panel.id === 'train') label = 'TRAIN DRAFT';
      else if (ceiling && panel.id === 'junction')
        label = arc ? 'BOOST + ARC' : 'BOOST';
      else if (arc) label = 'ARC';
      const colour = ceiling ? '#ff5399' : '#50ffcf';
      g.fillStyle = colour;
      g.fillRect(0, y - 36, 18, 72);
      g.fillRect(482, y - 26, 5, 52);
      g.textAlign = 'left';
      g.font = '900 65px Arial, sans-serif';
      g.fillText(ceiling ? 'CEILING' : 'FLOOR', 54, y + 2);
      g.fillStyle = arc ? '#ffac26' : '#ffffff';
      g.textAlign = 'center';
      g.fillText(label, 747, y + 2, 478);
    }
    map.needsUpdate = true;
  }
  draw(0);
  return { map, draw };
}
export function guidance(track, shape) {
  const group = new T.Group(),
    matrices = [],
    colours = [],
    signs = [];
  const block = (f, x, y, z, w, h, d, color) => {
    matrices.push(
      new T.Matrix4().compose(
        framePoint(f, x, y, z),
        f.quaternion,
        new T.Vector3(w, h, d),
      ),
    );
    colours.push(new T.Color(color));
  };
  const pink = new T.Color(3.8, 0.025, 0.81),
    jade = new T.Color(0.052, 2.1, 1.54),
    amber = new T.Color(3.8, 1.17, 0.056);
  const metal = '#384261';
  function board(s, upper, panel) {
    const f = upper ? track.upper(s) : track.sample(s);
    if (!f) return;
    for (const side of [-1, 1]) {
      block(f, side * 20.56, 7, 0, 0.76, 15.3, 1.32, metal);
      block(f, side * 20.56, 7.6, -0.71, 0.41, 12, 0.18, upper ? pink : jade);
      block(f, side * 15.3, 14.34, 0, 10, 1.02, 1.29, metal);
      block(f, side * 15.3, 14.34, -0.71, 10, 0.23, 0.12, upper ? jade : pink);
    }
    block(f, 0, 14.34, 0, 21.8, 3.74, 1.25, metal);
    if (shape || typeof document === 'undefined') return;
    const { map, draw } = enamel(track, panel, upper);
    const mat = new T.MeshBasicMaterial({
      map,
      color: new T.Color(1.6, 1.6, 1.6),
    });
    const face = new T.Mesh(new T.PlaneGeometry(21.28, 3.325), mat);
    face.position.copy(framePoint(f, 0, 14.34, -0.637));
    face.quaternion.copy(f.quaternion);
    face.rotateY(Math.PI);
    signs.push({ face, draw });
    group.add(face);
  }
  for (const p of track.panels) {
    if (!p.returnOnly) board(p.start - 92, false, p);
    if (p.id !== 'train') board(p.start - 50, true, p);
    for (const s of [p.start, p.end]) {
      const f = track.sample(s);
      const height = track.upper(s).position.y - f.position.y;
      for (const side of [-1, 1]) {
        const x = 21.63 * side;
        block(f, x, height / 2, 0, 2, height + 3, 3, metal);
        block(f, x, height / 2, -1.55, 1.25, height, 0.21, '#101625');
        for (let i = 0; i < 11; i++) {
          const light = i > 5 ? pink : jade;
          block(f, x, i * 4 + 2, -1.7, 0.8, 2.76, 0.21, light);
          block(f, x - side * 0.97, i * 4 + 2, 0, 0.18, 2.76, 1.7, light);
        }
      }
    }
  }
  const { leap, quay } = track.landmarks;
  for (const s of [
    leap - 117,
    leap - 77,
    leap - 37,
    leap - 3,
    quay + 2,
    quay + 50,
    quay + 103,
    quay + 160,
  ]) {
    const f = track.sample(s);
    for (const side of [-1, 1]) {
      const x = side * 20.28;
      block(f, x, 3.2, 0, 0.62, 8.3, 1.08, metal);
      block(f, x, 4.39, -0.57, 0.46, 5.6, 0.18, amber);
      block(f, x, 6.81, 0, 0.87, 0.9, 1.27, amber);
    }
  }
  const blocks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    matrices.length,
  );
  matrices.forEach((m, i) => {
    blocks.setMatrixAt(i, m);
    blocks.setColorAt(i, colours[i]);
  });
  group.add(blocks);
  let lap = 0;
  return {
    group,
    update(distance) {
      const next = Math.max(0, Math.floor(distance / track.length));
      if (lap === next) return;
      lap = next;
      for (const { draw } of signs) draw(distance);
    },
    dispose() {
      for (const { face: o } of signs) {
        o.material.map.dispose();
        o.geometry.dispose();
        o.material.dispose();
      }
      blocks.geometry.dispose();
      blocks.material.dispose();
      blocks.dispose();
      group.clear();
    },
  };
}
