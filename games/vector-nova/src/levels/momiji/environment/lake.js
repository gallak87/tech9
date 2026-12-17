import * as T from 'three';
import { Water } from '@worldkit/environment/water';
import { createOceanNormals } from '@worldkit/environment/ocean';
import { sunlight, mountainNoise } from '../sky.js';
import { landscape, extent, lakeBed } from './land.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

function hillside(grain, shade) {
  return appendShaderPatch(
    new T.MeshStandardMaterial({ roughness: 0.94 }),
    '/momiji-bank',
    (shader) => {
      shader.uniforms.grain = { value: grain };
      shader.uniforms.shadeMap = { value: shade };
      shader.vertexShader =
        'varying vec3 hill,grade;\n' +
        replaceShader(
          shader.vertexShader,
          '#include <uv_vertex>',
          '#include <uv_vertex>\nhill=position;grade=normal;',
        );
      shader.fragmentShader =
        'uniform sampler2D grain,shadeMap; varying vec3 hill,grade;\n' +
        replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `
      vec2 st=hill.xz+hill.y*vec2(.04,.22);
      vec4 a=texture2D(grain,st*.003);
      vec4 b=texture2D(grain,st*.019+a.gb*.043);
      vec4 grit=texture2D(grain,st*.113);
      float undergrowth=smoothstep(.54,.96,normalize(grade).y+.32*(a.g-.4)+.21*(grit.g-.52));
      vec3 moss=mix(vec3(.03,.038,.012),vec3(.195,.088,.019),a.r*.7+.3*b.r);
      vec3 floorColor=mix(moss,vec3(.28,.037,.01),smoothstep(.5,.88,a.g*.4+b.b*.3+grit.g*.3));
      vec3 shale=mix(vec3(.048,.032,.046),vec3(.26,.154,.102),a.g*.42+b.g*.58);
      float crack=abs(fract(hill.y*.21+a.b*.92+.4*b.r)-.5);
      shale*=1.-.36*(1.-smoothstep(.0,.1,crack));
      diffuseColor.rgb=mix(shale,floorColor,undergrowth)*(.43+.42*b.r+.63*grit.b+.36*b.b);
      diffuseColor.rgb*=1.-.84*texture2D(shadeMap,hill.xz/${2 * extent}.+.5).r;
      diffuseColor.rgb*=.51+.49*smoothstep(.0,7.,hill.y);
      `,
        );
    },
  );
}

export function createValley({ track }) {
  const group = new T.Group(),
    grain = mountainNoise(),
    land = landscape(track);
  const shade = new T.DataTexture(
    new Uint8Array(1024 ** 2),
    1024,
    1024,
    T.RedFormat,
  );
  shade.magFilter = shade.minFilter = T.LinearFilter;
  shade.needsUpdate = true;
  const slopes = new T.Mesh(land.terrain(), hillside(grain, shade));
  slopes.receiveShadow = true;
  group.add(slopes);
  const normals = createOceanNormals();
  // Confine the reflection pass to the flooded part of the basin.
  const lake = new Water(new T.PlaneGeometry(lakeBed.width, lakeBed.depth), {
    waterNormals: normals,
    distortionScale: 5.5,
    sunColor: '#ffb353',
    sunDirection: sunlight,
    waterColor: '#26374a',
    surface: {
      declarations: '',
      normal: 'vec3 surfaceNormal=normalize(noise.xzy*vec3(.24,1.,.24));',
      shading: `
        float glare=max(0.,dot(reflect(-eyeDirection,surfaceNormal),sunDirection));
        vec3 reflection=mix(vec3(.43,.19,.17),reflectionSample,reflectionValid);
        vec3 deep=vec3(.018,.042,.052)*(.87+.15*noise.g);
        albedo=mix(deep,reflection,.46+.4*reflectance);
        albedo+=vec3(1.,.5,.18)*(.11*pow(glare,18.)+.74*pow(glare,380.)+4.*pow(glare,1920.));
      `,
    },
  });
  lake.name = 'Momiji / caldera lake';
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(lakeBed.x, land.water, lakeBed.z);
  lake.material.uniforms.size.value = 1.49;
  group.add(lake);
  const eye = new T.Vector3();
  let quality;
  return {
    group,
    shade,
    update({ settings, camera, reset }, seconds) {
      if (settings?.quality !== quality) {
        quality = settings?.quality;
        const low = quality === 'low',
          res = low ? 384 : 768;
        lake.renderTarget.setSize(res, res);
        lake.reflectionStride = low ? 8 : 4;
        lake.invalidateReflection();
      }
      if (camera) {
        if (reset || camera.position.distanceToSquared(eye) > 6400)
          lake.invalidateReflection();
        eye.copy(camera.position);
      }
      lake.material.uniforms.time.value = seconds * 0.32;
    },
    dispose() {
      lake.dispose();
      lake.geometry.dispose();
      normals.dispose();
      slopes.geometry.dispose();
      slopes.material.dispose();
      grain.dispose();
      shade.dispose();
      group.clear();
    },
  };
}
