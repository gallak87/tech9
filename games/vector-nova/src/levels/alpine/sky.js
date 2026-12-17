import * as T from 'three';
import { assetURL } from '../../assets/url.js';

export const sunlight = new T.Vector3(-0.68, 0.42, -0.72).normalize();

const mountains = `
  varying vec3 ray;
  uniform sampler2D matterhorn;
  uniform sampler2D aiguilles;
  uniform vec3 sun;
  uniform vec3 eye;
  uniform vec3 haze;
  void main() {
    vec3 d = normalize(ray);
    // Intersect one world-fixed ring of peaks. Their elevation increases as
    // we descend into the valley, and the horn grows as we approach it.
    float along = dot(d, eye);
    vec3 p = eye + d * (sqrt(1. + along * along - dot(eye, eye)) - along);
    // Place the horn just right of the ski-jump line, between the landing
    // flags and the church. The two skies overlap in the lower saddles.
    vec2 meridian = vec2(.98723, .15932);
    float x = dot(p.xz, meridian);
    float z = dot(p.xz, vec2(-meridian.y, meridian.x));
    float v = .566 + asin(clamp(p.y, -1., 1.)) * 1.16;
    float u = .5 + atan(x * 1.17, -z) / 3.24;
    float back = .5 + atan(-x, z) / 3.24;
    vec3 col = mix(
      texture2D(matterhorn, vec2(u, v)).rgb,
      texture2D(aiguilles, vec2(back, v + .032)).rgb,
      smoothstep(-.031, .031, z));
    // Blue light in the valleys and thin air over sunlit ice.
    col *= vec3(1.24, 1.16, 1.05);
    col = mix(haze, col, .96 * smoothstep(.15, .635, v));
    vec3 blue = mix(vec3(.006,.033,.14), vec3(.077,.305,.655), exp(-3.7*max(0.,d.y)));
    float azure = (1. - smoothstep(.03,.085,col.r)) * smoothstep(.09,.20,col.b-col.g);
    col = mix(col, blue, max(smoothstep(.84,.96,v), azure*smoothstep(.62,.72,v)));

    // A soft circumsolar halo and diffraction spikes oriented in world
    // space so they stay with the sun during the two corkscrews.
    float k = max(dot(d, sun), 0.);
    vec3 east = normalize(cross(sun, vec3(0.,1.,0.)));
    float a = atan(dot(d, cross(east, sun)), dot(d, east));
    float star = pow(abs(cos(6. * a)), 12.);
    vec3 key = vec3(1., .75, .43);
    col += key * (.21 * pow(k, 8.) + 1.15 * pow(k, 113.) +
        (1.14 + star * 2.8) * pow(k, 520.));
    col += vec3(9., 7.5, 5.) * smoothstep(.99987, .99994, k);
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function createAlpineSky({
  shape = false,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  const group = new T.Group();
  group.name = 'Alpine Rush / Matterhorn and Aiguilles';
  const maps = [];
  const eye = new T.Vector3();
  if (!shape) {
    const tasks = ['matterhorn', 'aiguilles'].map((name) =>
      loadTexture(assetURL(`assets/levels/alpine/${name}.png`)),
    );
    const loaded = await Promise.allSettled(tasks);
    for (const result of loaded) {
      if (result.status !== 'fulfilled') continue;
      // Preserve the peak's silhouette on Low using the existing panoramic
      // background budget. Each texture spans a full half of the horizon.
      result.value.userData.editorPanorama = true;
      result.value.colorSpace = T.SRGBColorSpace;
      result.value.needsUpdate = true;
      maps.push(result.value);
    }
    const failed = loaded.find(({ status }) => status === 'rejected');
    if (failed) {
      for (const map of maps) map.dispose();
      throw failed.reason;
    }
    const sky = new T.Mesh(
      new T.SphereGeometry(12000, 32, 20),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: {
          sun: { value: sunlight },
          eye: { value: eye },
          haze: { value: new T.Color('#b8d4eb') },
          matterhorn: { value: maps[0] },
          aiguilles: { value: maps[1] },
        },
        vertexShader: `
          varying vec3 ray;
          void main() {
            ray = position;
            gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
          }
        `,
        fragmentShader: mountains,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = 100;
    group.add(sky);
  }
  // Keep the view inside the projected basin in overview and free camera.
  const basin = new T.Vector3(-1100, 1420, -5450);
  return {
    group,
    ownedTextures: maps,
    far: 18000,
    sunDirection: sunlight.clone(),
    sunColor: '#ffe6cb',
    sunIntensity: 5.1,
    ambientSky: '#97bff7',
    ambientGround: '#bcccea',
    ambientIntensity: 0.78,
    fillColor: '#c4d8ff',
    fillIntensity: 0.46,
    environmentIntensity: 0.31,
    update({ camera }) {
      if (!camera) return;
      group.position.copy(camera.position);
      eye
        .subVectors(camera.position, basin)
        .divideScalar(29600)
        .clampLength(0, 0.72);
    },
    dispose() {
      for (const map of maps) map.dispose();
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      group.clear();
    },
  };
}
