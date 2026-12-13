import * as T from 'three';
export const saltSkyURL = new URL('../assets/nomad-sky-v1.png', import.meta.url)
  .href;
export function createBasinSkyMaterial({
  texture,
  shape = false,
  yaw,
  grade = 0,
}) {
  return new T.ShaderMaterial({
    name: 'Industrial / wrapped daylight panorama',
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      groundGrade: { value: grade },
      cloudSky: { value: texture },
      neutral: { value: shape ? 1 : 0 },
      panoramaYaw: { value: yaw },
      radianceScale: { value: 0.86 },
    },
    vertexShader: `varying vec3 ray;
        void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 ray;
        uniform sampler2D cloudSky;
        uniform float neutral,panoramaYaw,radianceScale,groundGrade;
        const float PI=3.141592653589793;
        float ridgeHash(float p){return fract(sin(p*47.7)*827.47);}
        float peaks(float x){
          float i=floor(x);float t=fract(x);
          return mix(ridgeHash(i),ridgeHash(i+1.),t);
        }
        void main(){
          vec3 direction=normalize(ray);
          vec3 radiance;
          if(neutral>.5){
            radiance=mix(vec3(.56,.58,.56),vec3(.22,.34,.48),smoothstep(-.08,.85,direction.y));
          }else{
            float overlap=.04;
            float u=fract(atan(direction.z,direction.x)/(2.*PI)+panoramaYaw);
            float v=asin(clamp(direction.y,-1.,1.))/PI+.5;
            float panoramaU=u*(1.-overlap);
            // Differentiate the unwrapped direction, not fract(longitude), so
            // the seam keeps the same mip level as its neighboring sky pixels.
            vec3 dx=dFdx(direction),dy=dFdy(direction);
            float longitudeScale=(1.-overlap)/(2.*PI*max(dot(direction.xz,direction.xz),.000001));
            float latitudeScale=1./(PI*sqrt(max(1.-direction.y*direction.y,.000001)));
            vec2 uvDx=vec2((direction.x*dx.z-direction.z*dx.x)*longitudeScale,dx.y*latitudeScale);
            vec2 uvDy=vec2((direction.x*dy.z-direction.z*dy.x)*longitudeScale,dy.y*latitudeScale);
            radiance=textureGrad(cloudSky,vec2(panoramaU,v),uvDx,uvDy).rgb;
            if(panoramaU<overlap){
              vec3 opposite=textureGrad(cloudSky,vec2(panoramaU+1.-overlap,v),uvDx,uvDy).rgb;
              radiance=mix(opposite,radiance,smoothstep(0.,overlap,panoramaU));
            }
            float poleV=direction.y>0.?.99:.01;
            vec3 pole=(textureLod(cloudSky,vec2(.125,poleV),3.).rgb+
              textureLod(cloudSky,vec2(.375,poleV),3.).rgb+
              textureLod(cloudSky,vec2(.625,poleV),3.).rgb+
              textureLod(cloudSky,vec2(.875,poleV),3.).rgb)*.25;
            radiance=mix(radiance,pole,smoothstep(.93,.995,abs(direction.y)));
            radiance*=radianceScale;
            float warmth=pow(max(0.,dot(direction,normalize(vec3(-.62,.39,-.67)))),8.);
            radiance*=mix(vec3(1.08,.96,.88),vec3(.65,.83,1.08),smoothstep(.02,.42,direction.y));
            radiance+=vec3(.25,.14,.07)*warmth;
            // Remote ridgelines sit on the basin's vanishing plane.
            float h=direction.y+direction.z*groundGrade;
            float x=direction.x*23.+direction.z*12.;
            float summit=peaks(x)*.048+peaks(x*4.)*.012+peaks(x*15.)*.004;
            float foothill=peaks(x*1.9)*.024+peaks(x*5.3)*.013+peaks(x*17.)*.004;
            float haze=1.-smoothstep(-.025,.13,h);
            radiance=mix(radiance,vec3(.88,.79,.69),.72*haze);
            radiance=mix(radiance,vec3(.53,.455,.433),.54*(1.-smoothstep(summit,summit+.004,h)));
            radiance=mix(radiance,vec3(.43,.374,.365),.56*(1.-smoothstep(foothill,foothill+.003,h)));
            radiance=mix(vec3(.81,.75,.68),radiance,smoothstep(-.035,.016,h));
          }
          gl_FragColor=vec4(radiance,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
  });
}
