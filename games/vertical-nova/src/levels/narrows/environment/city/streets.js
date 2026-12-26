import * as T from 'three';

// The box junction is centred beneath the split. Opposing flows alternate
// through each yellow box, with short light trails broken up by the tarmac.
export function createStreets(clock, grain) {
  const surface = new T.ShaderMaterial({
    name: 'Narrows / wet tarmac and crossing lights',
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      clock,
      grain: { value: grain },
    },
    vertexShader: `
   #include <fog_pars_vertex>
   varying vec2 vStreet;
   void main(){
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    vStreet=position.xz-vec2(-800.,810.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }
  `,
    fragmentShader: `
   #include <fog_pars_fragment>
   varying vec2 vStreet;
   uniform float clock;
   uniform sampler2D grain;
   const vec3 amber=vec3(1.,.42,.069);
   float line(float d,float w,float a){
    return (1.-smoothstep(w-a,w+a,abs(d)))*min(1.,w/a);
   }
   vec3 lane(vec2 p,vec2 px,float phase){
    float x=abs(p.x);
    float across=mod(x,4.)-2.;
    float lane=floor(x*.25);
    float period=phase>0.?150.:126.;
    float side=sign(p.x);
    float move=fract(clock*.06+phase);
    float progress=smoothstep(.0,.5,move)+floor(clock*.06+phase);
    float k=side*p.y-progress*period;
    float car=fract((k+lane*2.+phase)/17.);
    float along=(car-.5)*17.;
    float lamps=line(abs(across)-.88,.36,px.x);
    float cab=line(across,1.35,px.x)*line(along,2.4,px.y);
    float wash=exp2(-.55*across*across);
    float red=lamps*line(along+2.4,.47,px.y)*4.+wash*exp2(-.23*abs(along+2.6))*.21;
    float white=lamps*line(along-2.4,.53,px.y)*3.+wash*exp2(-.18*abs(along-3.7))*.26;
    vec3 body=mix(vec3(.024,.039,.052),vec3(.49,.058,.026),step(.3,fract(floor(k/17.)*.73)));
    vec3 lights=body*cab+red*vec3(1.,.012,.016)+white*vec3(.87,.79,1.);
    lights*=1.-smoothstep(10.,12.,x);
    float curb=line(x-12.,.39,px.x)+line(x,.09,px.x);
    float dash=line(abs(across)-2.,.08,px.x)*line(mod(p.y,6.)-3.,1.42,px.y)*(1.-step(12.,x));
    float zebra=line(abs(p.y)-16.,1.8,px.y)*line(mod(p.x,1.8)-.9,.53,px.x)*(1.-step(12.,x));
    return lights+amber*(curb*.45+dash*.2)+vec3(.41,.33,.19)*zebra;
   }
   void main(){
    vec2 px=max(vec2(.017),fwidth(vStreet)*.54);
    vec2 grid=mod(vStreet+vec2(63.,75.),vec2(126.,150.))-vec2(63.,75.);
    vec2 block=abs(grid);
    float crosswalk=max(block.x,block.y);
    float edge=min(block.x,block.y);
    float roughness=mix(1.,.61+.22*sin(vStreet.x*8.+vStreet.y*2.),1.-smoothstep(.1,.45,px.x));
    // Wet pavements pick up light from individual shop fronts and
    // apartment lobbies. Keep the yellow box and headlamps dominant.
    vec4 lot=texture2D(grain,vStreet*vec2(.000066,.000044));
    vec3 pane=texture2D(grain,vStreet*vec2(.00068,.00011)+lot.xy*.004).rgb;
    vec3 color=mix(vec3(.39,.005,.11),vec3(.006,.27,.3),smoothstep(.34,.7,lot.r));
    color=mix(color,amber,.35*smoothstep(.61,.78,lot.g));
    float pavement=smoothstep(11.,16.,edge);
    color=vec3(.006,.010,.023)+color*(.03+lot.b*pane.r*pane.b*.84)*(.4+.6*pavement);
    vec2 a=vec2(grid.x,vStreet.y),b=vec2(grid.y,vStreet.x);
    vec3 flow=lane(a,px,.5)+lane(b,px.yx,0.);
    float junction=1.-smoothstep(11.,13.,crosswalk);
    float crossline=line(mod(block.x-block.y,5.)-2.5,.21,px.x)+line(mod(block.x+block.y,5.)-2.5,.21,px.y);
    color+=(flow*(1.-junction*.56)+amber*(crossline*junction*.56+line(crosswalk-12.,.25,px.x)))*(1.-smoothstep(1.,8.,max(px.x,px.y)));
    gl_FragColor=vec4(color*roughness,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }
  `,
  });
  const ground = new T.Mesh(
    new T.PlaneGeometry(7500, 8400).rotateX(-Math.PI / 2),
    surface,
  );
  ground.name = 'Narrows / wet streets';
  return ground;
}
