import * as T from 'three';

/** Two overlapping, torn plumes ride outside each tire row. The base plane
 * follows the axle grade. Salt grains ride the same clock as the ground. */
export function createSaltWakes({ fleet, texture, grade }) {
  const geometry = new T.PlaneGeometry(1, 1, 14, 4);
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      turbulence: { value: texture },
      time,
      grade: { value: grade },
    },
    vertexShader: `
    varying vec2 st;
    varying float seed;
    varying float fade;
    uniform float grade;
    #include <fog_pars_vertex>
    void main(){
      float layer=mod(float(gl_InstanceID),2.);
      seed=float(gl_InstanceID)*.714;
      float rear=1.-uv.x;
      float z=instanceMatrix[2].z*(1.06-rear*3.56);
      float height=(.37+rear*.7)*instanceMatrix[1].y;
      float edge=(mod(float(gl_InstanceID),4.)<2.?-1.:1.)*instanceMatrix[0].x*(1.095+rear*rear*.58+layer*.08+uv.y*.26);
      vec3 point=instanceMatrix[3].xyz+vec3(edge,uv.y*height-1.3-z*grade,z);
      st=vec2(z,uv.y);
      vec4 mvPosition=modelViewMatrix*vec4(point,1.);
      fade=smoothstep(.0,.18,rear)*(1.-smoothstep(.55,1.,rear))*
        (1.-smoothstep(1800.,4600.,-mvPosition.z));
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
    fragmentShader: `
    uniform float time;
    uniform sampler2D turbulence;
    varying vec2 st;
    varying float seed;
    varying float fade;
    #include <fog_pars_fragment>
    void main(){
       vec2 coord=vec2(st.x*.0061+time*1.19+seed,st.y*.42+seed+time*.21);
       vec3 n=texture2D(turbulence,coord).rgb;
       float height=st.y+.46*(n.x-.5)+.23*(n.y-.5)+.11*(n.z-.5);
       float alpha=fade*(1.-smoothstep(.05,.83,height))*(1.-smoothstep(.77,1.,st.y))*smoothstep(.0,.085,st.y);
       alpha*=.29+.32*n.x+.18*n.y;
       if(alpha<.004)discard;
       vec3 light=mix(vec3(.38,.33,.27),vec3(1.34,1.19,.99),smoothstep(.06,.69,height+.18*n.y));
       gl_FragColor=vec4(light,alpha);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
       #include <fog_fragment>
    }`,
  });
  const mesh = new T.InstancedMesh(geometry, material, 4 * fleet.length);
  mesh.name = 'Industrial / salt blown off the wheel rows';
  mesh.frustumCulled = false;
  mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Matrix4();
  let disposed = false;
  function update(positions, seconds) {
    if (disposed) return;
    time.value = seconds;
    let n = 0;
    for (const [i, p] of positions.entries()) {
      const spec = fleet[i];
      for (let layer = 0; layer < 4; layer++) {
        m.makeScale(
          spec.z,
          spec.z * (layer % 2 ? 0.5 : 0.82),
          spec.w,
        ).setPosition(p);
        mesh.setMatrixAt(n++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    mesh,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
