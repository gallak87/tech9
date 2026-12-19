import * as T from 'three';

// Small repeating material details on the helmet fittings.
export function helmetMaterials(life, panorama) {
  function tile(sample) {
    const data = new Uint8Array(128 * 128 * 4);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const k = T.MathUtils.clamp(
          Math.round(sample(x / 32, y / 32) * 255),
          0,
          255,
        );
        data.set([k, k, k, 255], (128 * y + x) * 4);
      }
    const map = life.own(new T.DataTexture(data, 128, 128));
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 8;
    map.needsUpdate = true;
    return map;
  }
  const brushed = tile(
    (x, y) =>
      0.88 +
      0.042 * Math.sin(95 * y + Math.sin(132 * y + 0.5 * x)) +
      0.025 * Math.cos(212 * y),
  );
  const honeycomb = tile((x, y) => {
    const row = Math.floor(y);
    const r = Math.hypot(((x + 0.5 * (row % 2)) % 1) - 0.5, (y % 1) - 0.5);
    return r < 0.36 ? 0.015 : 0.7 - 0.4 * (y % 1);
  });
  function finish(color, roughness, metalness, options = {}) {
    return life.own(
      new T.MeshPhysicalMaterial({
        color,
        roughness,
        metalness,
        side: T.DoubleSide,
        ...options,
      }),
    );
  }
  return {
    rubber: finish(0x101115, 0.61, 0.04),
    satin: finish(0x282830, 0.29, 0.72),
    chrome: finish(0xc9c4bb, 0.29, 0.86, { roughnessMap: brushed }),
    copper: finish(0xe6a183, 0.32, 0.79, {
      map: brushed,
      roughnessMap: brushed,
    }),
    grille: finish(0x55575a, 0.47, 0.64, { map: honeycomb }),
    carbon() {
      // 2×2 twill. A tow passes over two perpendicular bundles then under
      // two. Offset adjacent rows by one bundle to get the diagonal rib.
      const weave = tile((x, y) => {
        const phase = (Math.floor(x) - Math.floor(y) + 4) % 4;
        const warp = phase < 2;
        const across = (warp ? y : x) % 1;
        const along = (warp ? phase + (x % 1) : 3 - phase + (y % 1)) / 2;
        const crown = Math.sin(Math.PI * along) ** 0.45;
        const yarn = Math.sin(Math.PI * across) ** 0.34;
        const strands = 0.91 + 0.09 * Math.cos(16 * Math.PI * across);
        return 0.09 + (warp ? 0.91 : 0.32) * crown * yarn * strands;
      });
      return finish(0x484b51, 0.37, 0.56, {
        name: 'Carbon twill',
        map: weave,
        bumpMap: weave,
        bumpScale: 0.00019,
        clearcoat: 0.64,
        clearcoatRoughness: 0.19,
      });
    },
    lacquer(style) {
      const paint = finish(
        style.shell,
        style.id === 'carbon' ? 0.35 : 0.22,
        { blaze: 0.68, flux: 0.78, solar: 0.22, carbon: 0.62 }[style.id],
        {
          clearcoat: style.id === 'carbon' ? 0.4 : 0.91,
          clearcoatRoughness: style.id === 'carbon' ? 0.25 : 0.13,
        },
      );
      paint.name = 'Helmet shell';
      return paint;
    },
    // Preserve the sharp reflections of the service bay in the curved
    // dielectric visor. Thin film on Flux shifts hue at grazing angles.
    visor(style) {
      const glass = life.own(
        new T.ShaderMaterial({
          name: 'Mirrored visor',
          uniforms: {
            bay: { value: panorama },
            tint: { value: new T.Color(style.visor) },
            film: { value: style.id === 'flux' },
          },
          vertexShader: `
          varying vec3 eyeRay, outward;
          void main(){
            vec4 point = modelMatrix * vec4(position,1.);
            eyeRay = point.xyz-cameraPosition;
            outward = mat3(modelMatrix)*normal;
            gl_Position = projectionMatrix * viewMatrix * point;
          }`,
          fragmentShader: `
          varying vec3 eyeRay, outward;
          uniform sampler2D bay;
          uniform vec3 tint;
          uniform bool film;
          void main(){
            vec3 incident = normalize(eyeRay);
            vec3 n = normalize(outward);
            vec3 r = reflect(incident,n);
            vec2 uv = vec2(0.344 + atan(r.x,r.z)*0.159155 - 0.062*r.x,
              0.608+asin(clamp(0.935*r.y+0.355*r.x,-1.,1.))*0.255);
            vec3 room = textureLod(bay, uv, 0.85).rgb;
            room *= mix(.055,1.,smoothstep(.33,.5,uv.y));
            float grazing = pow(1. - abs(dot(incident,n)),3.);
            vec3 coat = tint;
            if(film){
              float hue = r.x * 0.65 - r.y*0.52 + 0.3*grazing;
              coat = mix(vec3(.008,.48,.60),vec3(.99,.55,.028),smoothstep(-.04,.48,hue));
            }
            vec3 metal = mix(coat,vec3(.78),grazing);
            vec3 reflection = room*(metal*2.95 + vec3(.004)) + pow(room,vec3(4.))*metal*2.15;
            gl_FragColor = vec4(reflection + coat*(.025+.028*max(0.,r.y)),1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        }),
      );
      return glass;
    },
  };
}
