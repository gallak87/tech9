export const fragmentShader = `
  varying vec3 direction;
  uniform sampler2D rings, gas;
  uniform vec3 planet, pole, east, sun, galactic;
  uniform float radius, clock;

  float gaussian(float x) {
    return exp(-x*x);
  }

  float cloud(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f=f*f*(3.-2.*f);
    vec2 uv = i.xy + vec2(31.,59.)*i.z + f.xy;
    vec2 pair=texture2D(gas, (uv+.5)/256.).rg;
    return mix(pair.x,pair.y,f.z)-.5;
  }

  float vapor(vec3 p) {
    // At a grazing angle one fragment can cover many eddies, particularly
    // on the limb and at the distant ends of the two streaming tails.
    vec3 footprint = fwidth(p);
    float width = max(max(footprint.x,footprint.y),footprint.z);
    vec4 keep = 1. - smoothstep(.53,1.62,width*vec4(2.16,4.4,9.19,20.1));
    return (1.-smoothstep(.72,1.9,width))*cloud(p)
      + .59*keep.x*cloud(p.yzx*2.16)+.36*keep.y*cloud(p.zxy*4.4)
      + .23*keep.z*cloud(p*9.19)+.135*keep.w*cloud(p.zxy*20.1);
  }

  vec3 deepSpace(vec3 ray) {
    float sweep = vapor(ray*4.);
    float latitude = dot(ray,galactic)+.12*sweep;
    float warmth = max(0.,dot(ray,vec3(.51,.14,.83)));
    float veil = gaussian(latitude/.25);
    float spine = gaussian((latitude-.044)/.084);
    vec3 color = vec3(.006,.013,.039)*veil*(1.+sweep);
    // Outside the galactic band both the knots and the dust absorption
    // vanish. Skip their fine noise, especially under the comet's tail.
    if(abs(latitude)>.45) return color+vec3(.002,.003,.011);
    vec3 flow = ray+galactic*(.08*sweep+.028*cloud(ray*48.));
    float haze = vapor(flow*17.+6.8);
    float rift = smoothstep(-.45,.5,haze+.22)*gaussian((latitude+.02+.05*haze)/.082);
    float mottling = max(.02,.68+vapor(flow*31.));
    vec3 knots = mix(vec3(.034,.063,.144),vec3(.133,.095,.107),warmth);
    color += knots*mottling*spine;
    color *= exp(-vec3(3.,3.7,5.)*rift);
    return color+vec3(.002,.003,.011);
  }

  // Displace latitude around an elliptical pressure cell. Warp before
  // banding so the shear curls the same filaments through every eye wall.
  float spiral(inout vec2 p, vec2 at, vec2 size, float turn) {
    vec2 delta=(p-at)/size;
    float r = dot(delta,delta);
    float theta=turn*exp(-r*.78);
    float a=sin(theta), b=cos(theta);
    p=at+size*(mat2(b,-a,a,b)*delta);
    return sqrt(r);
  }

  vec3 gasGiant(vec3 n, vec3 ray) {
    vec2 p=vec2(dot(n,east)+.0018*clock, dot(n,pole));
    float eye=spiral(p, vec2(.21,-.09),vec2(.278,.146),4.8);
    spiral(p,vec2(-.12,.225),vec2(.153,.072),-3.7);
    spiral(p,vec2(.57,.276),vec2(.193,.117),4.);
    spiral(p,vec2(-.265,-.42),vec2(.18,.107),-3.9);
    // Stretch the bands horizontally while leaving the convective eddies
    // and finer folds isotropic. Different advective rates along the belts
    // shear the clouds gently as the planet moves across the sky.
    float lat=p.y;
    vec3 current=vec3(p*vec2(8.,11.),1.);
    float swell=vapor(current);
    p.x+=.038*swell+.012*sin(31.*lat+.023*clock);
    p.y+=.047*swell;
    float billow=vapor(vec3(p*vec2(26.,45.),.003*clock));
    p.y+=.025*billow;
    float streak=vapor(vec3(p*vec2(37.,236.),9.));
    float b=p.y+.004*streak;
    vec3 stripes = sin(b*vec3(83.,157.,346.)+vec3(1.,0.,0.));
    stripes *= 1.-smoothstep(1.3,3.1,fwidth(b)*vec3(83.,157.,346.));
    float belts=.5+.155*sin(b*19.+.4)+.125*sin(b*37.-1.6)
        +dot(stripes,vec3(.10,.066,.069));
    float tone=belts+.1*swell+.13*billow+.16*streak;
    eye+=.046*billow+.016*streak;
    float wall=gaussian((eye-.515)*9.)+.65*gaussian((eye-.745)*18.);
    tone=mix(tone,.20+.17*streak+.85*wall,1.-smoothstep(.46,.86,eye));
    vec3 metal=mix(vec3(.211,.042,.027),vec3(.69,.188,.057),smoothstep(.03,.57,tone));
    vec3 cream=mix(vec3(.99,.412,.163),vec3(1.36,.912,.608),smoothstep(.57,1.,tone));
    vec3 albedo=mix(metal,cream,smoothstep(.43,.8,tone));
    // Resolve the ring shadow on the cloud tops toward the subsolar point.
    float pitch=dot(sun,pole);
    float plane=abs(pitch)<.00001 ? 0. : -dot(n,pole)/pitch;
    float r=length(n+sun*plane);
    float depth=textureLod(rings,vec2((r-1.)/1.4,.5),4.).r;
    float shadow=plane>0. ? 1.-.65*depth : 1.;
    float cosine=dot(n,sun);
    float incidence=smoothstep(-.08,.34,cosine)*(.19+max(0.,cosine));
    float grazing=1.-clamp(dot(n,-ray),0.,1.);
    float limb=pow(grazing,2.2);
    float lava=gaussian((cosine-.045)*8.);
    vec3 night=vec3(.003,.005,.020)+vec3(.023,.026,.058)*max(tone,0.);
    vec3 planetLight=albedo*(vec3(.97,.90,.89)*incidence*shadow+
        lava*vec3(.096,.031,.006));
    vec3 air=mix(vec3(.043,.089,.275),vec3(.72,.386,.179),smoothstep(-.33,.48,cosine));
    return night+planetLight*(1.-.27*limb)+limb*air;
  }

  vec3 ringPlane(vec3 color,vec3 center,vec3 ray,float surfaceT) {
    float incidence=dot(ray,pole);
    float t=dot(center,pole)/(abs(incidence)<.00001 ? .00001 : incidence);
    vec3 p=ray*t-center;
    float r=length(p);
    float filterWidth=clamp(fwidth(r),.0001,.25);
    if(t<.001 || t>=surfaceT || r<1. || r>=2.4) return color;
    float mip=clamp(log2(4096.*filterWidth/1.4)-.6,0.,10.);
    vec2 band = textureLod(rings,vec2((r-1.)/1.4,.5),mip).rg;
    float angle = dot(p,sun);
    float shadow = angle > 0. ? 1. : smoothstep(.91,1.07,length(p-angle*sun));
    float ice = band.y;
    float warm = smoothstep(.29,.75,dot(ray,sun));
    vec3 grains = mix(vec3(.262,.113,.074),vec3(1.28,.967,.738),ice);
    float lit = incidence<0. ? 1. : .57;
    grains *= lit * mix(vec3(.18,.205,.305), vec3(1.+.6*warm,1.,1.), shadow);
    float groove=band.x*(.78+.22*ice);
    float alpha=1.-exp(-1.84*groove/max(.36,sqrt(abs(incidence))));
    alpha*=smoothstep(.055,.34,t)*(1.-smoothstep(2.18,2.334,r));
    return mix(color,grains,alpha);
  }

  // View through the streaming sheets. The two flows start above the
  // nucleus on different bearings, and have their own dispersion, speed
  // and curvature. The plane coordinates follow the real camera in flight.
  vec3 wake(vec3 ray) {
    float y=ray.y;
    if(y<.015) return vec3(0.);
    vec2 wind=dot(sun.xz,sun.xz)<.00001 ? vec2(-1.,0.) : -normalize(sun.xz);
    vec2 side=vec2(wind.y,-wind.x);
    float t=(1500.-cameraPosition.y)/y;
    if(t<0.)return vec3(0.);
    vec2 world=cameraPosition.xz+t*ray.xz;
    float s=dot(world,wind)*.001;
    float x=dot(world,side)*.001;
    float mask=smoothstep(-2.6,-.52,s)*smoothstep(.015,.082,y);
    if(mask<=0.) return vec3(0.);
    float speed=clock*.41;
    float lengthwise=s-speed;
    float deviation=cloud(vec3(lengthwise*.31,x*.22,.2))*.36;
    float radiusScale=1.+max(s,0.)*.094;
    float k=(x+.42+.11*s+deviation)/radiusScale;
    float braid=vapor(vec3(lengthwise*.34,k*6.,21.));
    float filament=vapor(vec3(lengthwise*.37,k*21.+braid,7.));
    float ion=gaussian(k/.45)+.48*gaussian((k+.67)/.19)+.2*gaussian((k-.76)/.2);
    ion*=max(0.,.63+.55*braid+.73*filament);
    vec3 gasLight=vec3(.008,.056,.309)*gaussian(k/1.07);
    gasLight+=ion*mix(vec3(.027,.148,.87),vec3(.16,.828,1.77),smoothstep(.39,1.,ion));
    float curl=s*(.13+.48*smoothstep(.3,12.,s));
    float dust=(x-1.38-curl-.13*deviation)/radiusScale;
    float wisps=vapor(vec3(dust*2.,(s-.4*speed)*.53,4.));
    float grainsFine=vapor(vec3(dust*13.,(s-.4*speed)*.8,5.));
    float amber=gaussian((dust+wisps*.2)/.81)*max(.075,.49+.63*wisps+.45*grainsFine);
    vec3 grains=vec3(.56,.26,.069)*amber+vec3(.111,.04,.014)*gaussian(dust/1.66);
    return mask*(gasLight+grains);
  }

  void main() {
    vec3 ray=normalize(direction);
    vec3 center=(planet-cameraPosition)/radius;
    float along=dot(center,ray);
    float axisDistance=length(cross(center,ray));
    float width=clamp(fwidth(axisDistance),.00002,.015);
    float surfaceT=100.;
    vec3 color=vec3(0.);
    if(along<=0. || axisDistance>1.-width){
      color=deepSpace(ray);
      float d=length(ray-sun);
      float disc=1.-smoothstep(.009,.011,d);
      float coronal=2.*exp(-d*42.)+.49*exp(-d*12.)+.082*exp(-d*3.);
      color+=vec3(1.,.864,.695)*(disc*8.+coronal);
    }
    if(along>0.){
      if(axisDistance<1.+width) {
        surfaceT=along-sqrt(max(0.,1.-axisDistance*axisDistance));
        vec3 n=normalize(ray*surfaceT-center);
        color=mix(gasGiant(n,ray),color,smoothstep(1.-width,1.+width,axisDistance));
      }
    }
    if(along>0. && axisDistance>.5) {
      vec3 tangent=normalize(ray*along-center);
      float day=smoothstep(-.55,.45,dot(tangent,sun));
      color+=mix(vec3(.045,.158,.42),vec3(.66,.41,.23),day)
        *(exp(-abs(axisDistance-1.)*135.)+.16*exp(-abs(axisDistance-1.)*31.));
    }
    color=ringPlane(color,center,ray,surfaceT);
    color+=wake(ray);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
