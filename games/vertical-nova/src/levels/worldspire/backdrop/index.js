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
  group.name = 'Worldspire / Hollow Mountain sunrise';
  group.userData.aoExclude = true;
  const material = new T.ShaderMaterial({
    name: 'Worldspire / distant sky radiance',
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      panorama: { value: texture },
      // The panorama's sun sits 10.6% of a turn from the left edge.
      longitude: {
        value:
          0.106 / 0.96 -
          Math.atan2(sunDirection.z, sunDirection.x) / (2 * Math.PI),
      },
      sunAxis: { value: sunDirection.clone() },
      // The reflection prefilter sees the middle sky before the first update.
      altitude: { value: 7350 },
    },
    vertexShader:
      'varying vec3 ray; void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 ray;uniform sampler2D panorama;
      uniform vec3 sunAxis;
      uniform float longitude,altitude;
      void main(){
      vec3 d=normalize(ray);
      float u=fract(atan(d.z,d.x)/6.2831853+longitude);
      float v=asin(clamp(d.y,-1.,1.))/3.14159265+.5;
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
      // Three real altitude transitions: dawn above the crown, cool reflected
      // light outside the shaft, then backlit haze under the final cloud sea.
      float descent=1.-smoothstep(4000.,10400.,altitude);
      float vault=1.-smoothstep(1500.,4050.,altitude);
      float salt=1.-smoothstep(660.,1630.,altitude);
      float luma=dot(color,vec3(.2126,.7152,.0722));
      float sunrise=pow(max(0.,dot(d,sunAxis)),6.);
      float toward=max(0.,dot(d.xz,normalize(sunAxis.xz)));
      vec3 bright=vec3(1.,.45,.16);
      color*=vec3(1.08,1.01,.99);
      color+=bright*(.52*pow(toward,26.)+3.8*pow(toward,980.));
      vec3 blueAir=mix(vec3(.095,.29,.39),vec3(.37,.72,.76),smoothstep(-.46,.2,d.y));
      color=mix(color,mix(color*vec3(.63,1.,1.26),blueAir*(.31+luma),.56),descent*(1.-.74*sunrise));
      color=mix(color,vec3(.021,.069,.107)+luma*vec3(.17,.43,.56),vault*(.84-.63*sunrise));
      vec3 horizon=vec3(.205,.37,.39)+vec3(.55,.20,.07)*sunrise;
      color=mix(color,horizon,salt*(1.-smoothstep(0.,.27,d.y)));
      color+=salt*bright*(.28*pow(toward,54.)+2.6*pow(toward,960.));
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
    sunColor: '#ffcfab',
    sunIntensity: 3.15,
    ambientSky: '#bedee9',
    ambientGround: '#647e87',
    ambientIntensity: 0.92,
    fillColor: '#acdce9',
    fillIntensity: 0.54,
    environmentIntensity: 0.8,
    far: 26000,
    update({ camera } = {}) {
      if (!camera) return;
      group.position.copy(camera.position);
      material.uniforms.altitude.value = camera.position.y;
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
