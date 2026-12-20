import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Bend both versions of each tree in one continuous local field. This keeps
// bark seams closed and the fork origins seated when detail changes.
function growBole(geometry) {
  const { position } = geometry.attributes;
  const { sin, cos, atan2 } = Math;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const foot = 1 - T.MathUtils.smoothstep(y, 0, 22);
    const lobe = sin(atan2(x, z) * 3 + y * 0.056);
    const flare = 1 + foot * foot * (0.36 + 0.35 * lobe);
    const flex = T.MathUtils.smoothstep(y, 4, 25);
    position.setXYZ(
      i,
      x * flare + flex * sin(0.125 * y + 0.141 * z + 0.087 * x) * 1.65,
      y + flex * sin(0.137 * z - 0.151 * x) * 1.33,
      z * flare + flex * cos(0.129 * x - 0.16 * y + 0.07 * z) * 1.52,
    );
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Sapling closes each new bough with a disc. Its normals face down into
// the parent limb, which can leave a very dark ring across a sunlit fork.
// The centre of a start cap has UV (.5,.5) beside the first ring at V=0.
function blendForks(geometry) {
  const { position, normal, uv } = geometry.attributes;
  const { index } = geometry;
  const forks = new Map();
  const p = new T.Vector3(),
    n = new T.Vector3();
  for (let i = 0; i < index.count; i++) {
    const k = index.getX(i);
    if (uv.getX(k) !== 0.5 || uv.getY(k) !== 0.5 || forks.has(k)) continue;
    const rim = index.getX(i % 3 === 2 ? i - 2 : i + 1);
    if (uv.getY(rim) !== 0 || position.getY(k) < 1) continue;
    const origin = new T.Vector3().fromBufferAttribute(position, k);
    const radius = p.fromBufferAttribute(position, rim).distanceTo(origin);
    if (radius > 1.8) forks.set(k, { origin, radius });
  }

  // Both pieces pick up a common radial normal and continuous grain at
  // the weld. Keep the original lengthwise UVs as the limbs separate.
  const weight = new T.Uint8BufferAttribute(
    new Uint8Array(position.count),
    1,
    true,
  );
  for (const { origin, radius } of forks.values()) {
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).sub(origin);
      const w = 1 - T.MathUtils.smoothstep(p.length() / radius, 1.3, 2.1);
      if (w <= weight.getX(i)) continue;
      weight.setX(i, w);
      if (p.lengthSq() < 1e-6) continue;
      p.y *= 0.16;
      n.fromBufferAttribute(normal, i).lerp(p.normalize(), w).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  geometry.setAttribute('vesperFork', weight);
}

// The Sapling bake omits fine stems in its distant mesh. Re-seat each spray
// on wood that survives both LODs, so crossing the detail threshold does not
// shift its bearing. The loader supplies private geometries for this level.
export function seatVesperCanopy(form) {
  for (const parts of [form.farParts, form.treeParts]) {
    const { geometry } = parts.find((part) => part.kind === 'wood');
    growBole(geometry);
    blendForks(geometry);
  }
  const wood = form.farParts.find((part) => part.kind === 'wood').geometry;
  const bark = wood.attributes.position;
  const bearings = new Map();
  const v = new T.Vector3();
  const origin = new T.Vector3();
  function nearest(anchor) {
    const key = anchor.toArray().join(',');
    if (bearings.has(key)) return bearings.get(key);
    const point = new T.Vector3();
    let distance = Infinity;
    for (let i = 0; i < bark.count; i++) {
      const d = v.fromBufferAttribute(bark, i).distanceToSquared(anchor);
      if (d < distance) {
        distance = d;
        point.copy(v);
      }
    }
    bearings.set(key, point);
    return point;
  }

  for (const parts of [form.farParts, form.treeParts]) {
    const { geometry } = parts.find((part) => part.kind === 'leaf');
    const { position, uv, windAnchor, windGradient } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      origin.fromBufferAttribute(windAnchor, i);
      const root = nearest(origin);
      // Push the broad leaves out to their old reach while keeping the base
      // fixed. Inverse scaling preserves the wind weight along the blade.
      const scale = 1.19 + Math.min(0.29, root.distanceTo(origin) * 0.05);
      v.fromBufferAttribute(position, i)
        .sub(origin)
        .multiplyScalar(scale)
        .add(root);
      position.setXYZ(i, v.x, v.y, v.z);
      windAnchor.setXYZ(i, root.x, root.y, root.z);
      v.fromBufferAttribute(windGradient, i).divideScalar(scale);
      windGradient.setXYZ(i, v.x, v.y, v.z);
      // Centre the foot of the stem on its true three-dimensional anchor.
      const t = uv.getY(i);
      uv.setXY(i, uv.getX(i) - 0.054 * (1 - t), 0.1 + 0.9 * t);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    form.bounds.union(geometry.boundingBox);
  }
}

// Derive one smooth light field from retained branch tips for both LODs.
// Light reaches the tops and outer flanks first. The layers beneath pick
// up reflected river light. Bake once per form, never per tree or frame.
function shadeCrown(form) {
  const leaves = [form.farParts, form.treeParts].map(
    (parts) => parts.find((part) => part.kind === 'leaf').geometry.attributes,
  );
  const anchors = new Map();
  const { windAnchor } = leaves[0];
  for (let i = 0; i < windAnchor.count; i++) {
    const root = new T.Vector3().fromBufferAttribute(windAnchor, i);
    anchors.set(root.toArray().join(','), root);
  }
  const tips = Array.from(anchors.values());
  const p = new T.Vector3(),
    outward = new T.Vector3();
  for (const { position, color, uv, normal } of leaves) {
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      outward.set(0, 3, 0);
      let roof = 0;
      for (const tip of tips) {
        const d = p.distanceToSquared(tip);
        if (d >= 34 * 34) continue;
        const falloff = 1 - d / (34 * 34);
        const w = falloff * falloff * falloff;
        roof += w * T.MathUtils.smoothstep(tip.y - p.y, -7, 7);
        outward.x += w * (p.x - tip.x);
        outward.y += w * (p.y - tip.y);
        outward.z += w * (p.z - tip.z);
      }
      outward.normalize();
      normal.setXYZ(i, outward.x, outward.y, outward.z);
      const sky = 0.78 / (1 + 0.33 * roof) + 0.22 * uv.getY(i);
      color.setXYZ(i, 0.1 + 0.9 * sky, 0.27 + 0.73 * sky, 0.74 - 0.13 * sky);
    }
  }
}

function finishSprays(material, canopy) {
  material.alphaTest = 0.44;
  material.color.setRGB(canopy ? 1.29 : 0.89, canopy ? 1.33 : 0.98, 1.18);
  appendShaderPatch(material, canopy ? ':crown' : ':sprays', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <map_fragment>',
      `
      // Take a slightly broader mip footprint as the individual leaves
      // become subpixel. Keep the cutout opaque on the single-sample pass.
      vec2 pixel = fwidth(vMapUv);
      float smallLeaves = smoothstep(.009,.048,min(pixel.x,pixel.y));
      vec4 spray = texture2D(map,vMapUv,.14+.36*smallLeaves);
      spray.rgb *= 1. + .54 * (1. - spray.a);
      spray.rgb = mix(spray.rgb,vec3(.092,.142,.051),smallLeaves*.36);
      // Narrow edge-on leaves can smear into opaque parallel bars.
      float edgeOn = smoothstep(.08,.31,max(pixel.x,pixel.y));
      spray.a *= 1. - .76*edgeOn*(1.-smallLeaves);
      diffuseColor *= spray;`,
    );
    if (!canopy) return;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <alphatest_fragment>',
      `
      // Retain the fine woody stem when minification removes it from
      // the alpha mip. Only the base between the bearer and fork is wood.
      float radius = clamp(.65*pixel.x,.013,.043);
      float toStem = abs(vMapUv.x-(.446+.10*(vMapUv.y-.10)));
      float stem = (1.-smoothstep(radius*.7,radius*1.32,toStem)) *
                   (1.-smoothstep(.29,.42,vMapUv.y));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.047,.041,.023),stem*(1.-spray.a));
      diffuseColor.a = max(diffuseColor.a,stem);
      #include <alphatest_fragment>`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      // Both sides belong to the same mass. A card flipping edge-on
      // must not flip the lighting of an entire branch.
      normal = normalize(vNormal + viewMatrix[1].xyz*.13);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `
      vec3 sun = normalize(vec3(.76,.52,.42));
      float bright = smoothstep(.12,.88,dot(normal,mat3(viewMatrix)*sun));
      float glow = pow(max(0.,dot(normalize(groveP-cameraPosition),sun)),4.);
      totalEmissiveRadiance *= .8;
      totalEmissiveRadiance += vec3(.52,.40,.081) * diffuseColor.g *
          (.19 + .81*bright) * (.20 + .83*glow) * (.38 + .62*vMapUv.y);
      #include <lights_physical_fragment>`,
    );
  });
}

function finishBark(material) {
  material.color.setRGB(0.72, 0.65, 0.52);
  appendShaderPatch(material, ':vesper-bark', (shader) => {
    shader.vertexShader =
      'attribute float vesperFork; varying float vFork;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vFork = vesperFork;`,
      );
    shader.fragmentShader = 'varying float vFork;\n' + shader.fragmentShader;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <map_fragment>',
      `
      // Keep the fine grain along the limb. Broader, offset fissures
      // interrupt the repeated rings of the underlying bark tile.
      vec3 ridges = texture2D(map,vMapUv*vec2(.43,.26)+vec2(.34,.53)).rgb;
      vec3 grain = texture2D(map,vMapUv+vec2(.17*(ridges.g-.2),.0)).rgb;
      vec3 axis = abs(vNormal * mat3(viewMatrix));
      vec3 stemP = groveP / vec3(15.,21.,15.);
      stemP.xz += .071*sin(stemP.y+stemP.zx);
      vec3 seam = mix(texture2D(map,stemP.zy).rgb,texture2D(map,stemP.xy).rgb,
          smoothstep(-.45,.45,axis.z-axis.x));
      float join = smoothstep(.22,.83,vFork);
      grain = mix(grain, seam, join);
      ridges = mix(ridges, seam*.58 + .088, join);
      float cleft = 1.-smoothstep(.05,.19,ridges.g);
      diffuseColor.rgb *= grain * (.66 + 1.98*ridges.g);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
      #ifdef USE_BUMPMAP
        float height = sqrt(grain.r);
        vec2 slope = vec2(dFdx(height),dFdy(height));
        normal = perturbNormalArb(-vViewPosition,normal,slope*bumpScale,faceDirection);
      #endif`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `
      float exposed = dot(normal,viewMatrix[1].xyz);
      float bloom = .6*cleft + .46*exposed + .49*grain.g + .38*lichen;
      float tuft = smoothstep(.57,.92,bloom);
      float ridge = clamp(.28+grain.g*2.2,.33,1.28);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.092,.159,.033)*ridge,tuft);
      totalEmissiveRadiance *= .4 + .38 * ridge;
      totalEmissiveRadiance += vec3(.009,.026,.007)*tuft*ridge;
      #include <lights_physical_fragment>`,
    );
  });
}

// The broad roots shrink into very narrow tips. Their sweep UVs retain
// the girth of the root, giving dark streaks across the small ends and
// joints. Sample finer bark by world metre on all sides of these limbs.
function finishRoots(material, bark, ancient) {
  appendShaderPatch(material, ':vesper-roots', (shader) => {
    shader.uniforms.silverGrain = { value: bark };
    shader.fragmentShader =
      'uniform sampler2D silverGrain;\n' + shader.fragmentShader;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `
      vec3 axis = normalize(vNormal * mat3(viewMatrix));
      vec3 w = axis * axis;
      w *= w;
      w /= w.x + w.y + w.z;
      vec3 p = groveP / vec3(14.,21.,14.);
      p.xz += .094*sin(p.y*.91+p.zx*1.5);
      vec3 flakes = texture2D(silverGrain,p.zy).rgb*w.x +
                    texture2D(silverGrain,p.xz).rgb*w.y +
                    texture2D(silverGrain,p.xy).rgb*w.z;
      float barkLight = clamp(.29 + 3.52*flakes.g,.27,1.63);
      diffuseColor.rgb = mix(diffuseColor.rgb*barkLight,
        diffuse*flakes, ${ancient ? '.21' : '.76'});
      #include <color_fragment>`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
      #ifdef USE_BUMPMAP
        vec2 slope = vec2(dFdx(barkLight),dFdy(barkLight));
        normal = perturbNormalArb(-vViewPosition,normal,slope*.21,faceDirection);
      #endif`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `
      float growth = smoothstep(.29,.56,.47*axis.y+.41*lichen-.23*(barkLight-1.));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.078,.13,.027)*barkLight,growth*.77);
      totalEmissiveRadiance *= .54+.42*barkLight;
      #include <lights_physical_fragment>`,
    );
  });
}

// Apply to the circuit's private Worldkit materials after the forest patina
// and before binding wind, so all the beauty and depth poses still agree.
export function finishVesperTrees(forestKit, kit, ancientBark) {
  forestKit.prototypes.forEach(shadeCrown);
  finishSprays(forestKit.materials.leaf, true);
  finishSprays(kit.materials.leaf, false);
  finishBark(forestKit.materials.wood);
  const bark = kit.materials.wood.map;
  finishRoots(kit.materials.wood, bark, false);
  finishRoots(ancientBark, bark, true);
}
