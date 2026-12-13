import * as THREE from 'three';

// Fired tile panels for an exposed heat shield. The caller owns the base
// ceramic maps and uses metre coordinates along and across the deck.
export function bindThermalDeck(material, { halfWidth, pitch }) {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-heat-tile-v1';
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.uniforms.tileWidth = { value: halfWidth };
    shader.uniforms.clampPitch = { value: pitch };
    shader.vertexShader =
      'attribute vec2 roadCoord; varying vec2 tileCoord;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tileCoord=roadCoord;`,
      );
    shader.fragmentShader =
      `
      varying vec2 tileCoord;
      uniform float tileWidth;
      uniform float clampPitch;
      float tileLine(float d,float radius,float footprint){
        float w=max(.001,footprint);
        return (1.-smoothstep(max(0.,radius-w*.5),radius+w*.5,abs(d)))*min(1.,2.*radius/w);
      }
      ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=tileCoord;
      vec2 pixel=max(fwidth(p),vec2(.001));
      float edge=tileWidth-abs(p.y);
      float detail=1.-smoothstep(.12,.83,pixel.x);
      float slot=abs(mod(p.x,.58)-.29);
      float rail=tileLine(edge-.83,.32,pixel.y);
      float vents=tileLine(edge-.83,.207,pixel.y)*mix(.56,tileLine(slot,.159,pixel.x),detail);
      float trace=tileLine(edge-1.33,.066,pixel.y);
      float joint=abs(mod(p.y+2.5,5.)-2.5);
      float pin=length(vec2(joint-.36,abs(mod(p.x,3.5)-1.75)-1.21));
      float stud=tileLine(pin,.065,length(pixel))*detail;
      float lip=tileLine(joint-.29,.041,pixel.y);
      float socket=tileLine(edge-.31,.25,pixel.y);
      float heat=1.-smoothstep(0.,3.6,edge);
      float lane=exp(-pow(abs(joint-2.12)*.87,2.));
      float lightAt=abs(mod(p.x-10.+clampPitch*.5,clampPitch)-.5*clampPitch);
      float spill=exp(-.06*lightAt*lightAt-.62*edge*edge);
      vec3 glaze=diffuseColor.rgb*mix(vec3(1.02,.986,.94),vec3(.49,.407,.35),heat);
      glaze*=1.-.12*lane-.37*lip-.7*stud;
      glaze=mix(glaze,vec3(.075,.065,.061),max(socket,rail)*.96);
      glaze=mix(glaze,vec3(.009,.006,.004),vents);
      diffuseColor.rgb=mix(glaze,vec3(.8,.39,.095),trace*.94);
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-.19*lane+.12*heat+.21*vents,.34,.94);
      `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
      #include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.62,max(rail,socket));
      `,
      )
      .replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.82,.77,.21)*spill;
      `,
      );
  };
}

// Local +X extends outboard. The base is on the radiator hinge.
export function createRadiatorFeather(curveSegments = 6) {
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.75, 0.6, 2.2, 0.72);
  featherShape.quadraticCurveTo(3.5, 0.9, 4.45, 1.75);
  featherShape.lineTo(4.55, 1.52);
  featherShape.quadraticCurveTo(3.5, 0.61, 2.25, 0.44);
  featherShape.quadraticCurveTo(0.8, 0.35, 0, -0.15);
  featherShape.closePath();
  const feather = new THREE.ExtrudeGeometry(featherShape, {
    depth: 8.8,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.1,
    bevelSegments: 1,
    steps: 1,
    curveSegments,
  });
  feather.translate(0, 0, -4.4);
  return feather;
}

// Flow across the physical contact footprint. Keep the cool strip and the
// incandescent edge legible on pale tile as well as dark shield cassettes.
export function createThermalFootprint({ span, cooling }) {
  return new THREE.ShaderMaterial({
    name: cooling ? 'Coolant / vent discharge' : 'Thermal deck / active plasma',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      flow: { value: 0 },
      strength: { value: 0 },
      span: { value: span },
      cooling: { value: cooling },
    },
    vertexShader: `varying vec2 thermalUv;
      void main(){thermalUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 thermalUv;
      uniform float span,flow,strength;
      uniform bool cooling;
      float hotHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float hotNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hotHash(i),hotHash(i+vec2(1,0)),f.x),mix(hotHash(i+vec2(0,1)),hotHash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=thermalUv;
        float d=min(p.x,1.-p.x);
        float edge=1.-smoothstep(.006,.024+fwidth(d),d);
        vec2 m=vec2(p.x*11.,p.y*span);
        float blend=1.-smoothstep(.15,.8,fwidth(m.y));
        float vapour=hotNoise(m*vec2(.59,.32)-vec2(0.,flow*.38));
        float standing=hotNoise(m*vec2(1.36,.43)+vapour);
        float ripple=mix(.5,hotNoise(m*vec2(3.6,1.27)+standing-vec2(0.,flow*1.2)),blend);
        float contact=clamp(.51*standing+.37*vapour+.28*ripple,0.,1.);
        float seam=1.-smoothstep(.02,.14,abs(contact-.61));
        vec3 ember=mix(vec3(.115,.012,.009),vec3(1.25,.105,.006),smoothstep(.45,.89,contact));
        ember+=vec3(1.35,.33,.021)*seam*seam*blend;
        vec3 glow=ember+edge*vec3(1.3,.38,.033);
        float alpha=strength*(.54+.17*ripple+edge*.24);
        if(cooling){
          glow=vec3(.007,.31,.36)*(.6+.5*vapour)+vec3(.12,.87,.86)*edge;
          alpha=strength*(.36+.28*edge);
        }
        // Break up the leading and trailing fronts inside the contact zone.
        // The side markers still reach the exact start and end of the strip.
        float endDistance=min(p.y,1.-p.y)*span;
        float fringe=smoothstep(0.,min(span*.22,1.7+3.2*vapour),endDistance);
        alpha*=mix(fringe,1.,edge);
        gl_FragColor=vec4(glow,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
