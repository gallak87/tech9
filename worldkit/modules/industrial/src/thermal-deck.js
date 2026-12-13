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
