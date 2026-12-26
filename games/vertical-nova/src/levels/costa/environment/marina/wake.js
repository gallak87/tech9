import * as T from 'three';

// One translucent batch of waterline shadows per basin. Moving craft also
// carry two Kelvin arms, a breaking bow wave and a churned propeller trail.
// Units in the fragment pass are fractions of one ship length from its bow.
export function watermarks() {
  const positions = [],
    contacts = [],
    indices = [];
  function at(x, z, heading, length, width, run = 0) {
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const reach = (0.5 * width) / length;
    const base = positions.length / 3;
    const edge = reach + 0.11;
    function point(u, v) {
      positions.push(
        x + length * ((0.5 - u) * c - v * s),
        0.095,
        z + length * ((0.5 - u) * s + v * c),
      );
      contacts.push(u, v, reach, run);
    }
    point(-0.08, -edge);
    point(-0.08, edge);
    point(1.14 + run, edge + run * 0.29);
    point(1.14 + run, -edge - run * 0.29);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('waterline', new T.Float32BufferAttribute(contacts, 4));
    g.setIndex(indices);
    g.computeBoundingSphere();
    const object = new T.Mesh(g, material);
    object.name = 'Costa Aurea / boat shadows and spindrift';
    object.renderOrder = 3;
    return object;
  }
  return { at, mesh };
}

export function wakePaint() {
  return new T.ShaderMaterial({
    name: 'Costa Aurea / sea foam',
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms: { seconds: { value: 0 }, opacity: { value: 1 } },
    vertexShader: `
      attribute vec4 waterline;
      varying vec4 vHull;
      varying vec3 vPosition;
      void main(){
        vHull = waterline;
        vPosition = (modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vPosition,1.);
      }
    `,
    fragmentShader: `
      varying vec4 vHull;
      varying vec3 vPosition;
      uniform float seconds;
      uniform float opacity;
      float hash(vec2 uv){
        vec3 p=fract(uv.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float bubbles(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=vHull.xy;
        float u=p.x;
        float beam=vHull.z;
        float run=vHull.w;
        float v=abs(p.y);
        float along=smoothstep(-.056,.083,u)*(1.-smoothstep(.96,1.08,u));
        float rim=beam*(.15+.85*smoothstep(-.075,.28,u));
        float shadow=(1.-smoothstep(rim,rim+.068,v)) * along*.79;
        float crest=0.;
        float froth=0.;
        if(run>0.){
          float grain=bubbles(p*vec2(32.,107.)-vec2(seconds*3.,0.));
          float churn=bubbles(p*vec2(90.,260.)-vec2(seconds*8.,0.));
          float jitter=(grain-.5)*.042+(churn-.5)*.017;
          float bow=beam*(1.-pow(1.-clamp(u*3.6,0.,1.),1.3));
          float ribbon=abs(v-bow-.042*u+jitter);
          float start=smoothstep(.015,.157,u);
          float shoulders=1.-smoothstep(.14,1.26,u);
          crest=(1.-smoothstep(.002,.036,ribbon))*shoulders*start;
          float tail=max(0.,u-1.);
          float gate=1.-smoothstep(.15*run,run,tail);
          float drift=abs(v-.88*beam-.221*tail+jitter);
          float arms=(1.-smoothstep(.004,.043+tail*.035,drift));
          float prop=(1.-smoothstep(.005,beam+tail*.074,v+jitter));
          float streaks=.5+.5*sin(328.*(drift+.014*churn)+10.*u+seconds*5.);
          froth=max(arms*(.54+.46*streaks),prop)*smoothstep(.84,1.08,u)*gate;
          crest=(crest+froth)*(.39+.58*grain+.31*churn);
        }
        float a=max(shadow,crest);
        float range=length(cameraPosition-vPosition);
        a*=1.-smoothstep(495.,1160.,range);
        vec3 color=mix(vec3(.002,.038,.067),vec3(1.46,1.85,1.88),
                       clamp(crest*1.8,0.,1.));
        gl_FragColor=vec4(color,clamp(a,0.,1.)*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
