import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// The kit finishes the central 32 metres. Two extra ten-metre shoulders
// carry the rib motif from the rose and a pair of fine bronze expansion joints.
// Evaluate them on the same metre grid as the fabric, including at the seam.
export function inlayShoulders(material) {
  appendShaderPatch(material, ':zephyr-ribbed-shoulders-v2', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      `
      // Leave a broad, satin reflection on the sunward banking. The outer
      // five metres carry the most polished strips and a darker runoff.
      roughnessFactor=max(roughnessFactor,mix(.4,.16,wet));
      float border=bridgeBand(lateral-23.35,.18,pixel.y);
      float frame=bridgeBand(lateral-15.9,.16,pixel.y);
      float outer=bridgeBand(lateral-19.6,3.45,pixel.y);
      float foot=abs(along)*.39;
      float line=abs(lateral-19.6);
      float arch=bridgeBand(line+foot-3.5,.085,pixel.y+.39*pixel.x)*outer;
      float pinJoint=bridgeBand(length(vec2(along,line-2.12))-.65,.085,span)*outer;
      float bevel=clamp(max(max(frame,border),max(arch,pinJoint)),0.,1.);
      float shade=smoothstep(22.8,25.5,lateral);
      float highlight=bridgeBand(lateral-22.8,.062,pixel.y);
      diffuseColor.rgb*=1.-.68*shade;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.197,.089)*(.87+.11*patina),bevel);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.5,.24),highlight);
      metalnessFactor=mix(metalnessFactor,.67,bevel);
      roughnessFactor=mix(roughnessFactor,.31,bevel);
      height+=bevel*.006;

      // Leaded glass inside the shoulder ribs carries the colour of the
      // inverted basin. Keep the light off the device lanes and the lips.
      float basin=smoothstep(3160.,3550.,station)*(1.-smoothstep(4270.,4710.,station));
      if (basin>0.) {
        float pane=bridgeBand(line+foot,3.13,pixel.y+.39*pixel.x)*outer;
        float reveal=bridgeBand(line+foot-2.85,.23,pixel.y+.39*pixel.x);
        vec3 glass=mix(vec3(.014,.076,.108),vec3(.042,.24,.22),smoothstep(-.4,.8,patina));
        totalEmissiveRadiance+=basin*(pane*glass+vec3(.19,.51,.46)*reveal+bevel*vec3(.16,.085,.036));
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(.08,.21,.29)*basin;
        metalnessFactor=mix(metalnessFactor,.16,basin*pane);
        roughnessFactor=mix(roughnessFactor,.19,basin*pane);
      }
      #include <normal_fragment_begin>`,
    );
  });
}
