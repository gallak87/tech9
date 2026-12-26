import * as T from 'three';

// Balcony partitions and portholes are small enough to shimmer in motion.
// Integrate them towards their mean transmission as they shrink below a pixel.
export function harbourPaint() {
  return new T.ShaderMaterial({
    name: 'Costa Aurea / Riviera enamel, marine glass and teak',
    side: T.DoubleSide,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      dissolve: { value: 1 },
    },
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec4 finish;
      varying vec4 vFinish;
      varying vec3 vNormal, vPoint;
      varying vec2 vUv;
      void main(){
        vFinish=finish;
        vNormal=normalize(mat3(modelMatrix)*normal);
        vPoint=(modelMatrix*vec4(position,1.)).xyz;
        vUv=uv;
        vec4 mvPosition=viewMatrix*vec4(vPoint,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float dissolve;
      varying vec4 vFinish;
      varying vec3 vNormal, vPoint;
      varying vec2 vUv;
      void main(){
        if(dissolve < 1.){
          float pixel=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          if(pixel>=dissolve) discard;
        }
        vec3 n = gl_FrontFacing ? vNormal : -vNormal;
        vec3 light=normalize(vec3(-.8,1.,-.38));
        vec3 eye=normalize(cameraPosition-vPoint);
        vec3 r = reflect(-eye,n);
        vec3 paint=vFinish.rgb;
        float sun=max(dot(n,light),0.);
        float rough=.35;
        float spec=.034;
        float kind=vFinish.a;
        vec2 aa=fwidth(vUv);
        vec3 c=paint;
        vec3 sea=vec3(.02,.29,.32)*(1.-smoothstep(-1.,7.,vPoint.y));
        vec3 ambient=vec3(.28,.39,.58)+.10*n.y + sea;
        if(kind>.5 && kind<2.5 || kind>3.5) {
          if(kind<1.5 || kind>3.5) {
            float balcony=step(3.5,kind);
            float bay=mix(1.6,3.1,balcony);
            float pixel=max(aa.x/bay,.001);
            float x=abs(fract(vUv.x/bay)-.5);
            float level=abs(vUv.y-.52);
            float darkness=.73+.13*sin(floor(vUv.x/bay)*41.7);
            float ribs=smoothstep(.457-pixel*.5,.457+pixel*.5,x);
            float rail=smoothstep(.29-aa.y*.5,.29+aa.y*.5,level)*balcony;
            float frame=mix(max(rail,ribs),.15+.35*balcony,
                            smoothstep(.25,1.2,max(pixel,aa.y)));
            float horizon=smoothstep(-.32,.52,r.y);
            c=mix(paint*darkness+vec3(.032,.074,.13)*horizon,vec3(.75,.84,.93),frame);
            rough=.14;
            spec=.18;
          } else {
            vec2 p=vec2(fract(vUv.x*.48)-.5,fract(vUv.y*2.)-.5);
            vec2 dx=max(vec2(aa.x*.48,aa.y*2.),.001);
            float edge=length(p*vec2(.88,1.2));
            float df=length(dx)*.56;
            float dark=1.-smoothstep(.17-df,.17+df,edge);
            dark=mix(dark,.1,smoothstep(.22,.82,df));
            c=mix(paint,vec3(.012,.04,.09),dark);
          }
        } else if(kind>2.5) {
          float seam=abs(fract(vUv.x*2.6)-.5);
          float pixel=max(aa.x*1.3,.001);
          float line=smoothstep(.438-pixel,.438+pixel,seam);
          c*=1.-.26*mix(line,.124,smoothstep(.26,.82,pixel));
        }
        c*=ambient+vec3(1.21,1.04,.86)*sun;
        float fresnel=pow(1.-clamp(dot(eye,n),0.,1.),4.);
        c+=vec3(.37,.65,.94)*fresnel*spec;
        c+=vec3(1.,.91,.82)*spec*9.*pow(max(dot(light,r),0.),16./rough);
        // The moving ships turn into distant haze before their route resets.
        float d=length(cameraPosition-vPoint);
        #ifdef USE_FOG
          c=mix(c, fogColor, smoothstep(1170.,1500.,d));
        #endif
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
