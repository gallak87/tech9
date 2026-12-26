import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createNacreOceanNormals } from '../../nacre/environment/ocean-normals.js';
import { SPILLWAY } from '../spillway.js';
import { crossingFrame } from './crossing-frame.js';
import { createImpactFoam } from './fall-spray.js';
import { finishZephyrMaterial } from './materials.js';

// Lakes sit level in the world. Their rims carry the same radiating ribs
// and traceried petals as the window, seen here in plan from the upper deck.
export function createCisterns({ track, water, place, stoneTexture }) {
  const group = new T.Group();
  group.name = 'Zephyr / rain catchment courts';
  const trim = [];
  const stone = new T.MeshStandardMaterial({
    name: 'Zephyr / cistern ivory',
    color: '#c0af96',
    roughness: 0.82,
  });
  const bronze = new T.MeshStandardMaterial({
    name: 'Zephyr / cistern bronze',
    color: '#c09665',
    roughness: 0.35,
    metalness: 0.69,
  });
  finishZephyrMaterial(stone, { stoneTexture });
  finishZephyrMaterial(bronze);
  const lake = new T.MeshStandardMaterial({
    name: 'Zephyr / rooftop rainwater',
    color: '#275e61',
    roughness: 0.24,
    metalness: 0.57,
    envMapIntensity: 0.42,
    normalMap: createNacreOceanNormals(128),
    normalScale: new T.Vector2(0.4, 0.4),
  });
  lake.onBeforeCompile = (shader) => {
    shader.uniforms.rainClock = water.clock;
    shader.vertexShader =
      'uniform float rainClock;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvNormalMapUv=position.xz*.045+vec2(.03,.017)*rainClock;',
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=vec3(.016,.035,.039)+vec3(.06,.10,.13)*fresnel;`,
    );
  };
  // Keep one draw per building material per court. Angular breaks in the
  // parapet are the actual overflow mouths rather than cuts through walls.
  function court(
    p,
    radius,
    petals,
    yaw,
    overflow = [],
    base = 44,
    pinnacle = petals ? 34 : 17,
  ) {
    // Keep thin collars, arcades and gold leaf at the end of their
    // material's index buffer. Distant bowls keep their full silhouettes
    // without drawing subpixel trim or owning duplicate distant meshes.
    const chunks = [[], [], []];
    const details = [[], [], []];
    const detail = (g, role = 0) => details[role].push(g);
    const add = (g, role = 0) => chunks[role].push(g);
    const round = (r, h, y, role, taper = 1, n = 48) =>
      add(new T.CylinderGeometry(r, r * taper, h, n).translate(0, y, 0), role);
    round(radius, 10, -6, 0);
    round(radius * 0.99, base, -base / 2 - 10, 0, 0.82);
    round(radius * 0.98, 2, -12, 1);
    round(radius * 0.84, 3, -base - 8, 1);
    round(radius * 1.01, 1.4, -6, 1);
    round(radius * 0.99, 2.4, -13, 0);
    round(radius * 0.895, 4, -base * 0.7, 0);
    round(radius * 0.89, 1.6, -base * 0.7 - 2, 1);
    const surface = new T.CircleGeometry(radius, 128).rotateX(-Math.PI / 2);
    add(surface, 2);
    const rim = (r, w, y, a = 0, length = Math.PI * 2, role = 1) => {
      const torus = new T.TorusGeometry(
        r,
        w,
        6,
        Math.max(10, Math.floor(length * 18)),
        length,
      );
      add(
        torus
          .rotateX(-Math.PI / 2)
          .rotateY(Math.PI / 2 + a)
          .translate(0, y, 0),
        role,
      );
    };
    const count = petals ? petals * 4 : 36;
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step;
      const x = Math.sin(a) * radius,
        z = Math.cos(a) * radius;
      const rad = (y, shift = 0) => [
        Math.sin(a) * (radius + shift),
        y,
        Math.cos(a) * (radius + shift),
      ];
      if (
        !overflow.some(
          ([angle, span]) => Math.cos(a - angle) > Math.cos(span / 2),
        )
      ) {
        add(
          new T.BoxGeometry(radius * step * 1.06, 6, 6)
            .rotateY(a)
            .translate(x, 1, z),
        );
        add(
          new T.BoxGeometry(radius * step * 1.07, 1.3, 7.5)
            .rotateY(a)
            .translate(x, 4, z),
          1,
        );
      }
      const insidePour = overflow.some(
        ([angle, span]) =>
          Math.cos(a - angle) > Math.cos(span * 0.5 + step * 0.67),
      );
      if (!insidePour && i % (petals ? 4 : 3) === 1) {
        const tower = pinnacle;
        // Projecting turret bases taper into hanging bronze bosses.
        add(
          new T.CylinderGeometry(8.75, 8.75, 2.5, 8).translate(
            ...rad(-base, 2),
          ),
          1,
        );
        add(
          new T.CylinderGeometry(7.6, 0.8, 13, 8).translate(
            ...rad(-base - 7, 2),
          ),
          1,
        );
        add(
          new T.CylinderGeometry(4, 8, base + tower, 8).translate(
            ...rad((tower - base) / 2, 2),
          ),
        );
        add(
          new T.ConeGeometry(4.7, tower, 8).translate(...rad(tower * 1.5, 2)),
          1,
        );
        for (const y of [
          -base * 0.75,
          -base * 0.66,
          -base * 0.25,
          -12,
          0,
          tower - 4,
          tower,
        ])
          detail(
            new T.CylinderGeometry(6, 6, 1.3, 8).translate(...rad(y, 2)),
            1,
          );
      }
      if (!insidePour && radius <= 95 && i % 2 === 0) {
        const angle = a + step / 2;
        const pane = (height, shift, angularOffset = 0) => [
          Math.sin(angle + angularOffset) * (radius + shift),
          height,
          Math.cos(angle + angularOffset) * (radius + shift),
        ];
        detail(
          new T.CylinderGeometry(1.7, 2.3, 0.56 * base, 7).translate(
            ...pane(-base * 0.45, -0.8),
          ),
        );
        for (const h of [-base * 0.21, -base * 0.65])
          detail(
            new T.CylinderGeometry(2.6, 2.6, 2, 7).translate(...pane(h, -0.8)),
            1,
          );
        const line = [];
        for (let k = 0; k <= 8; k++)
          line.push(
            new T.Vector3(
              ...pane(
                -base * 0.37 + 9 * Math.sin((k * Math.PI) / 8),
                -0.15,
                (k / 4) * step,
              ),
            ),
          );
        detail(new T.TubeGeometry(new T.CatmullRomCurve3(line), 8, 0.85, 6));
      }
    }
    if (petals) {
      rim(radius * 0.235, 5, 1, 0, Math.PI * 2, 0);
      rim(radius * 0.235, 1.2, 5.5);
      rim(radius * 0.95, 1.8, 1);
      for (let i = 0; i < petals; i++) {
        const a = (i * Math.PI * 2) / petals;
        const pts = [];
        for (let j = 0; j < 36; j++) {
          const t = (j * Math.PI) / 18;
          const x = Math.sin(t) * radius * 0.124 * (1 - 0.24 * Math.cos(t));
          const z = (0.593 - 0.345 * Math.cos(t)) * radius;
          pts.push(
            new T.Vector3(x, 1.2, z).applyAxisAngle(new T.Vector3(0, 1, 0), a),
          );
        }
        const path = new T.CatmullRomCurve3(pts, true);
        add(new T.TubeGeometry(path, 40, 3.5, 6, true));
        for (const p of pts) p.y += 3.2;
        detail(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(pts, true),
            30,
            0.85,
            5,
            true,
          ),
          1,
        );
      }
    }
    chunks.forEach((parts, i) => {
      const main = parts.reduce((n, part) => n + part.index.count, 0);
      parts.push(...details[i]);
      const g = mergeGeometries(parts);
      if (details[i].length) {
        trim.push({ center: p.clone(), radius, geometry: g, main });
      }
      parts.forEach((part) => part.dispose());
      g.rotateY(yaw).translate(...p);
      const mesh = new T.Mesh(g, [stone, bronze, lake][i]);
      mesh.castShadow = i === 0;
      mesh.receiveShadow = true;
      mesh.name =
        i === 2
          ? 'Zephyr / accumulated rainwater'
          : 'Zephyr / suspended reservoir';
      group.add(mesh);
    });
    for (const [angle, span, height] of overflow) {
      const run = new T.Vector3(
        Math.sin(yaw + angle) * radius,
        0,
        Math.cos(yaw + angle) * radius,
      );
      place('waterfall', 0, {
        position: p.clone().add(run).toArray(),
        yaw: yaw + angle,
        scale: [(span * radius) / 68, height / 360, 1],
      });
    }
  }
  // Tie every raised bowl down to the cistern floor. The widening foot
  // and stacked collars stay visible from below as the road winds upward.
  function pedestal(p, drop, radius) {
    const h = drop - 42;
    const parts = [
      new T.CylinderGeometry(radius * 1.05, radius * 0.81, h, 12).translate(
        0,
        -h / 2 - 46,
        0,
      ),
      new T.CylinderGeometry(radius * 1.32, radius * 1.08, 13, 12).translate(
        0,
        -58,
        0,
      ),
      new T.CylinderGeometry(radius * 0.89, radius * 1.23, 14, 12).translate(
        0,
        -drop + 6,
        0,
      ),
    ];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      parts.push(
        new T.CylinderGeometry(3, 4, h, 8).translate(
          Math.sin(a) * radius,
          -h / 2 - 46,
          Math.cos(a) * radius,
        ),
      );
    }
    const geometry = mergeGeometries(parts).translate(...p);
    parts.forEach((g) => g.dispose());
    const mesh = new T.Mesh(geometry, stone);
    mesh.name = 'Zephyr / cistern fluted pier';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  function foam(p, yaw, width) {
    const mesh = createImpactFoam(water.clock);
    mesh.scale.set(width / 28, 1, width / 42);
    mesh.rotation.y = yaw;
    mesh.position.copy(p);
    mesh.position.y += 0.7;
    group.add(mesh);
  }
  const rose = crossingFrame(track, 0),
    choir = crossingFrame(track, 1);
  const lower = rose.point(0, -144, 130);
  court(lower, 162, 12, rose.yaw, [
    [Math.PI, 0.34, 360],
    [1.05, 0.29, 410],
    [-1.05, 0.29, 430],
  ]);
  foam(lower, rose.yaw, 62);
  const upper = choir.point(-10, SPILLWAY.bottom, 190);
  court(upper, 90, 8, choir.yaw, [[2.72, 0.53, 146]], 22, 12);
  foam(upper, choir.yaw, 44);
  const source = choir.point(-157, 58, 205);
  court(source, 53, 0, choir.yaw, [[-Math.PI / 2, 0.5, 380]], 60);
  place('island-shard', 0, {
    position: source
      .clone()
      .add(new T.Vector3(0, -67, 0))
      .toArray(),
    scale: [1.24, 0.94, 1.28],
  });
  return {
    group,
    court,
    foam,
    pedestal,
    update(eye) {
      for (const { center, radius, geometry, main } of trim) {
        const near = center.distanceTo(eye) - radius < 1050;
        geometry.setDrawRange(0, near ? geometry.index.count : main);
      }
    },
    setReflection(texture) {
      lake.envMap = texture;
      lake.needsUpdate = true;
    },
  };
}
