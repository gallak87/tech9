import * as T from 'three';

// Root patches are cached in world space. Only the patches that could
// break the field silhouette reach the GPU, in a single instance stream.
const tile = 45,
  rows = 15,
  reach = 239;
function heads() {
  const p = [],
    shade = [];
  let seed = 14940;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 13; i++) {
    const x = rand() * 3.5 - 1.75,
      z = rand() * 3.5 - 1.75,
      h = 1.27 + 0.81 * rand();
    const a = i * 2.4,
      u = 0.21 * Math.cos(a),
      v = 0.21 * Math.sin(a);
    const dx = 0.41 * rand(),
      dz = 0.36 * (rand() - 0.5);
    const tip = [x + dx, h, z + dz],
      l = [x - u, -0.55, z - v],
      r = [x + u, -0.55, z + v];
    p.push(...l, ...r, ...tip);
    shade.push(0.19, 0.32, 0.92 + rand() * 0.45);
    // Wider seed heads and a finer awn slant together above the leaf.
    const b = [x + 0.82 * dx, h * 0.69, z + 0.82 * dz];
    p.push(
      b[0] - u * 0.66,
      b[1],
      b[2] - v * 0.66,
      b[0] + u * 0.66,
      b[1],
      b[2] + v * 0.66,
      x + dx + 0.14,
      h + 0.26,
      z + dz,
    );
    shade.push(0.72, 0.88, 1.23);
  }
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('tint', new T.Float32BufferAttribute(shade, 1));
  geo.setAttribute(
    'base',
    new T.InstancedBufferAttribute(
      new Float32Array(4 * rows * rows * 196),
      4,
    ).setUsage(T.DynamicDrawUsage),
  );
  geo.instanceCount = 0;
  return geo;
}

export function createGrain({ land, plots }) {
  const geometry = heads(),
    { base } = geometry.attributes;
  const clock = { value: 0 },
    extent = { value: reach };
  const material = new T.ShaderMaterial({
    uniforms: { clock, extent },
    side: T.DoubleSide,
    vertexShader: `
    attribute vec4 base;
    attribute float tint;
    uniform float clock,extent;
    varying vec3 grain;
    void main(){
      float dist=length(base.xyz-cameraPosition);
      float weight=1.-smoothstep(extent*.4,extent,dist);
      float light=floor(base.w)*.01;
      float size=fract(base.w);
      float sway=sin(dot(base.xz,vec2(.148,.181))+clock*3.+sin(base.z*.052+clock));
      float angle=size*41.;
      vec2 d=vec2(cos(angle),sin(angle));
      vec3 p=base.xyz;
      p.xz+=mat2(d.x,-d.y,d.y,d.x)*position.xz;
      float h=position.y;
      p.y+=h*(.81+size*.33)*weight-1.7*(1.-weight);
      // Fold the ears over with the gust. Flatten the entire clump, including
      // its horizontal spread, before its tile leaves the active radius.
      p.xz=mix(base.xz,p.xz,weight);
      p.xz+=vec2(.31+.085*sway,.14+.057*sway)*h*h*weight;
      float k=.5+.5*sin(p.x*.017+p.z*.014+sin(p.z*.04));
      grain=mix(vec3(.19,.075,.013),vec3(.47,.222,.034),k)
       *(.71+.57*size)*tint*(1.+.17*sway)*light;
      grain*=.66+.34*weight;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
   `,
    fragmentShader: `
     varying vec3 grain;
     void main(){
       gl_FragColor=vec4(grain,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }
   `,
  });
  const group = new T.Mesh(geometry, material),
    cells = new Map();
  group.name = 'Tornado Alley / wind-driven seed heads';
  group.frustumCulled = false;
  const sphere = new T.Sphere(),
    frustum = new T.Frustum(),
    vp = new T.Matrix4();
  function seedCell(u, v) {
    const key = u * 1024 + v;
    if (cells.has(key)) return cells.get(key);
    const stems = [],
      x0 = u * tile,
      z0 = v * tile,
      step = tile / rows;
    const nearby = plots.filter(
      ({ x, z, r }) =>
        Math.abs(x0 + tile / 2 - x) < r + tile &&
        Math.abs(z0 + tile / 2 - z) < r + tile,
    );
    let s = (key * 1193) >>> 0;
    const rand = () =>
      (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < rows; j++) {
        const x = x0 + step * (i + rand()),
          z = z0 + step * (j + rand());
        if (
          land.roadDistance(x, z) < 28 ||
          nearby.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r)
        )
          continue;
        const gy = z + 0.095 * x,
          gx = x + 4 * Math.sin(z * 0.008) + 62 * Math.floor(gy / 267);
        if (
          Math.abs(gy - 267 * Math.round(gy / 267)) < 3 ||
          Math.abs(gx - 386 * Math.round(gx / 386)) < 3
        )
          continue;
        const y = land.heightAt(x, z);
        const rise = (land.heightAt(x + 2, z) - y) * 0.5;
        const exposure =
          0.67 + 0.57 * T.MathUtils.smoothstep(rise, -0.28, 0.49);
        const wave =
          0.89 + 0.19 * Math.sin(x * 0.058 + Math.cos(z * 0.06) + z * 0.025);
        stems.push(x, y, z, Math.floor(100 * exposure * wave) + rand() * 0.99);
      }
    const data = new Float32Array(stems);
    cells.set(key, data);
    return data;
  }
  return {
    group,
    update({ time, camera, reducedMotion, quality }) {
      if (!camera) return;
      clock.value = reducedMotion ? 0 : time;
      const p = camera.position,
        r = (extent.value = quality === 'low' ? 176 : reach);
      frustum.setFromProjectionMatrix(
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      let n = 0;
      for (
        let i = Math.floor((p.x - r) / tile);
        i <= Math.floor((p.x + r) / tile);
        i++
      )
        for (
          let j = Math.floor((p.z - r) / tile);
          j <= Math.floor((p.z + r) / tile);
          j++
        ) {
          const x = (i + 0.5) * tile,
            z = (j + 0.5) * tile;
          sphere.center.set(x, land.heightAt(x, z) + 1, z);
          sphere.radius = 48;
          if (
            sphere.center.distanceToSquared(p) > (r + 48) ** 2 ||
            !frustum.intersectsSphere(sphere)
          )
            continue;
          const data = seedCell(i, j);
          base.array.set(data, n);
          n += data.length;
        }
      geometry.instanceCount = n / 4;
      if (n) {
        base.clearUpdateRanges();
        base.addUpdateRange(0, n);
        base.needsUpdate = true;
      }
      // A long free-camera session can leave the race corridor.
      if (cells.size > 1300)
        for (const key of cells.keys()) {
          cells.delete(key);
          if (cells.size <= 1000) break;
        }
    },
    dispose() {
      cells.clear();
      geometry.dispose();
      material.dispose();
    },
  };
}
