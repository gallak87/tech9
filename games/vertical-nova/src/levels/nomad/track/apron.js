import { Float32BufferAttribute, MathUtils, Vector3 } from 'three';

// Evaluate the roof footprint on the actual bent road. Storing the falloff
// on the driving surface keeps the shade under its own moving hull on Low too.
export function bakeHoldShade(geometry, matrix) {
  const inverse = matrix.clone().invert();
  const p = new Vector3(),
    { position } = geometry.attributes;
  const cover = new Float32BufferAttribute(position.count, 1);
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(inverse);
    const roof =
      (1 - MathUtils.smoothstep(p.y, 85, 125)) *
      (1 - MathUtils.smoothstep(Math.abs(p.z), 318, 378));
    cover.setX(i, roof * (1 - MathUtils.smoothstep(Math.abs(p.x), 47, 103)));
  }
  geometry.setAttribute('holdCover', cover);
}

// The broad receiving roof doubles as a freight transfer floor. Recessed
// loading tracks and transverse latches give a lateral scale all the way from
// the receiver through the narrow departures. Use carrier coordinates.
export function bindApron(steel) {
  const compile = steel.onBeforeCompile,
    key = steel.customProgramCacheKey();
  steel.onBeforeCompile = (shader, renderer) => {
    compile.call(steel, shader, renderer);
    const vertex = '#include <begin_vertex>';
    shader.vertexShader =
      'attribute float holdCover; varying float vHoldCover;\n' +
      shader.vertexShader.replace(vertex, vertex + '\n vHoldCover=holdCover;');
    const anchor = '#include <normal_fragment_maps>';
    const finalLight = '#include <opaque_fragment>';
    shader.fragmentShader =
      'varying float vHoldCover;\n' +
      shader.fragmentShader
        .replace(
          anchor,
          `
      float lane=abs(deckP.y);
      float apron=smoothstep(26.,41.,lane+vMetric);
      float rail=lane-mix(14.,17.,apron);
      float bayEnd=abs(mod(deckP.x,60.)-30.);
      float railEdge=deckBand(rail-1.65,2.6,pixel.y);
      float inset=deckBand(rail-1.65,2.25,pixel.y);
      float grip=deckBand(abs(mod(deckP.x+lane*.78,12.)-6.),3.,pixel.x+pixel.y);
      float pin=deckBand(bayEnd-4.,1.45,pixel.x);
      float saltStain=clamp(.88+.59*scoring-.74*joint,.24,1.11);
      float bed=smoothstep(-4.,-.5,rail)*(1.-smoothstep(4.3,7.4,rail));
      vec3 enamel=mix(diffuseColor.rgb*vec3(.82,.95,1.1),vec3(.038,.084,.119)*saltStain,.89*bed);
      enamel*=1.+.42*railEdge-.8*inset;
      float tray=deckBand(rail-1.65,1.8,pixel.y)*(1.-deckBand(bayEnd,6.,pixel.x));
      enamel=mix(enamel,vec3(.059,.135,.195)*saltStain,tray);
      float latch=pin*deckBand(rail-1.65,2.04,pixel.y);
      float outer=deckBand(rail-6.,.35,pixel.y)*(1.-deckBand(bayEnd,6.,pixel.x));
      float brace=deckBand(bayEnd-8.,2.,pixel.x)*deckBand(rail-11.,4.,pixel.y);
      float edgePaint=deckBand(rail+1.,.33,pixel.y)*(1.-deckBand(bayEnd,3.,pixel.x));
      float hashPaint=deckBand(rail+.1,.29,pixel.y)*grip;
      float enamelWhite=max(edgePaint,max(hashPaint,outer*apron));
      float orange=max(latch,apron*brace);
      enamel=mix(enamel,vec3(1.,.275,.037)*saltStain,orange);
      diffuseColor.rgb=mix(enamel,vec3(.93,.89,.76)*saltStain,enamelWhite);
      roughnessFactor=mix(roughnessFactor,.34,inset);
      metalnessFactor=mix(metalnessFactor,.08,max(enamelWhite,orange));
      deckHeight+=.052*(railEdge-inset)-.07*inset+.065*orange;
      ${anchor}
    `,
        )
        .replace(
          finalLight,
          `
      // The baked soffit channels come from the installed fixtures. Leave
      // soft blue skylight between their warm pools, even without shadows.
      outgoingLight*=mix(vec3(1.),vec3(.15,.22,.32),vHoldCover);
      outgoingLight+=vWorkLight*vWorkLight.x*(.15+3.8*diffuseColor.rgb)*vHoldCover;
      outgoingLight+=vec3(1.,.46,.09)*latch*vHoldCover*.53;
      ${finalLight}
    `,
        );
  };
  steel.customProgramCacheKey = () => key + '-nomad-freight-apron';
}
