import * as T from 'three';

export function createAirborneAsh() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, exposure: { value: 1 } },
    vertexShader: `uniform float time;uniform float exposure;attribute vec2 receiving;varying float opacity;
      void main(){vec3 p=position;p.x+=sin(time*.16+position.y)*3.;p.y=receiving.x+mod(position.y-receiving.x-time*1.3+600.,60.);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(210./max(1.,-v.z),1.,3.);
      opacity=receiving.y*.26*(1.-smoothstep(160.,650.,-v.z))*mix(exposure,1.,smoothstep(100.,220.,-v.z));}`,
    fragmentShader: `varying float opacity;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(.56,.62,.70,opacity*(1.-r));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>}`,
  });
}

export function createVentEmbers() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, eruption: { value: 0 } },
    vertexShader: `uniform float time;uniform float eruption;varying float opacity;void main(){float age=fract(position.y+time*.19);float angle=sign(position.x-.5)*1.571+.62*sin(position.x*23.+age*.4);
      vec3 p=vec3(cos(angle),0.,sin(angle))*(5.+age*(53.+position.z*38.));p.y=4.*age*(1.-age)*(278.+position.z*65.);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(203./max(1.,-v.z),1.,5.);opacity=eruption*(1.-age)*1.28;}`,
    fragmentShader: `varying float opacity;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(1.,.27,.035,opacity*(1.-r));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>}`,
  });
}

export function createHeatVeil() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { time: { value: 0 }, eruption: { value: 0 } },
    vertexShader: `varying vec2 heatUv;void main(){heatUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 heatUv;uniform float time;uniform float eruption;void main(){vec2 p=heatUv;float envelope=sin(p.x*3.14159)*sin(p.y*3.14159);
      float wave=sin(p.y*54.-time*1.5+sin(p.x*32.+time)*2.);float alpha=pow(max(0.,wave),8.)*envelope*.028*eruption;
      gl_FragColor=vec4(.62,.65,.69,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>}`,
  });
}

export function createContactGlow(pulse) {
  return new T.ShaderMaterial({
    name: 'Cindercoil / soft contact heat glow',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    toneMapped: false,
    uniforms: { spillPulse: pulse },
    vertexShader: `attribute float spillEdge; varying float heatEdge;
      void main(){heatEdge=spillEdge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float heatEdge;uniform float spillPulse;
      void main(){float alpha=(1.-smoothstep(.1,1.,abs(heatEdge)))*.24*spillPulse;
      gl_FragColor=vec4(1.,.16,.012,alpha);
      #include <colorspace_fragment>}`,
  });
}

export function createKilnWarning() {
  return new T.MeshStandardMaterial({
    color: '#edac4e',
    emissive: '#e37d1c',
    emissiveIntensity: 0.22,
    roughness: 0.52,
    side: T.DoubleSide,
  });
}
