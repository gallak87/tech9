import { sunDirection } from '../environment/horizon.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
export async function createWorldspireBackdrop({
  shape = false,
  loadTexture = (u) => new T.TextureLoader().loadAsync(u),
} = {}) {
  let texture;
  try {
    texture = shape
      ? new T.DataTexture(new Uint8Array([160, 180, 198, 255]), 1, 1)
      : await loadTexture(assetURL('assets/levels/worldspire/sky-v1.png'));
  } catch (cause) {
    throw new Error('The Worldspire sky could not load. Reload to try again.', {
      cause,
    });
  }
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const group = new T.Group();
  group.name = 'Worldspire / peach cloud ocean';
  group.userData.aoExclude = true;
  const material = new T.ShaderMaterial({
    name: 'Worldspire / distant sky radiance',
    side: T.BackSide,
    depthWrite: false,
    uniforms: { panorama: { value: texture } },
    vertexShader:
      'varying vec3 ray; void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 ray;uniform sampler2D panorama;
      void main(){vec3 d=normalize(ray);float u=fract(atan(d.z,d.x)/6.2831853+.15);float v=asin(clamp(d.y,-1.,1.))/3.14159265+.5;
      // Evaluate gradients on the ray, before wrapping longitude. The two
      // copies of the painted horizon need the same mip along the join.
      vec3 dx=dFdx(d),dy=dFdy(d);
      float r2=max(.000001,dot(d.xz,d.xz));
      vec2 slope=vec2(.96/(6.2831853*r2),inversesqrt(r2)/3.14159265);
      vec2 gx=vec2(d.x*dx.z-d.z*dx.x,dx.y)*slope;
      vec2 gy=vec2(d.x*dy.z-d.z*dy.x,dy.y)*slope;
      vec2 uv=vec2(u*.96,v);
      vec3 color=textureGrad(panorama,uv,gx,gy).rgb;
      if(u<.042)color=mix(textureGrad(panorama,uv+vec2(.96,0.),gx,gy).rgb,color,smoothstep(0.,.042,u));
      vec3 pole=vec3(.12,.26,.36);if(d.y<0.)pole=vec3(.38,.48,.56);
      color=mix(color,pole,smoothstep(.95,1.,abs(d.y)));
      // The summit sees the peach cloud tops. Below the two wind fronts
      // grazing light gives way to cool transmission through the lower sea.
      float mantle=1.-smoothstep(2650.,6210.,cameraPosition.y);
      float roots=1.-smoothstep(540.,2990.,cameraPosition.y);
      float luminance=dot(color,vec3(.2126,.7152,.0722));
      float shade=1.-smoothstep(-.28,.48,d.y);
      vec3 blueAir=mix(vec3(.075,.26,.32),vec3(.27,.53,.62),smoothstep(-.44,.16,d.y));
      color=mix(color,mix(color*vec3(.61,.96,1.18),blueAir*(.26+luminance),.56),mantle*shade);
      color=mix(color,vec3(.019,.071,.102)+luminance*vec3(.17,.43,.56),roots*(.43+shade*.54));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const geometry = new T.SphereGeometry(20000, 48, 32),
    sky = new T.Mesh(geometry, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    ownedTextures: [texture],
    sunDirection: sunDirection.clone(),
    sunColor: '#ffdaad',
    sunIntensity: 2.7,
    ambientSky: '#c5dbe7',
    ambientGround: '#6e7580',
    ambientIntensity: 0.92,
    fillColor: '#b8dadc',
    fillIntensity: 0.4,
    environmentIntensity: 0.8,
    far: 26000,
    update({ camera } = {}) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture.dispose();
      geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
