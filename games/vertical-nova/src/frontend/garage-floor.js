import * as THREE from 'three';
import { wakeProfileGLSL } from '../renderer/wake-profile.js';

// Capture the actual painted silhouette once per finish. Project its mip levels
// into the deck, sharing one small texture for soft occlusion and the reflection.
// A rotating camera still draws the full hull just once per frame.
export function createGarageFloor(renderer, scene) {
  const imprint = new THREE.WebGLRenderTarget(256, 256, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const above = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  above.up.set(0, 0, -1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      footprint: { value: imprint.texture },
      extent: { value: 1 },
      height: { value: 1 },
      wake: { value: new THREE.Color() },
      width: { value: 0 },
      showWake: { value: false },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 deck;
      varying vec3 sight;
      varying vec4 clip;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        sight = world.xyz - cameraPosition;
        deck = (uv - .5) * 1.75 + .5;
        clip = projectionMatrix * viewMatrix * world;
        gl_Position = clip;
      }`,
    fragmentShader: `
      uniform sampler2D footprint;
      uniform float extent;
      uniform float height;
      uniform vec3 wake;
      uniform float width;
      uniform bool showWake;
      ${wakeProfileGLSL}
      varying vec2 deck;
      varying vec3 sight;
      varying vec4 clip;
      void main() {
        float eye = -sight.y;
        float fade = smoothstep(.035, .17, eye / length(sight));
        vec2 edge = abs(clip.xy / clip.w);
        fade *= 1. - smoothstep(.78, 1., max(edge.x, edge.y));
        float nearShadow = textureLod(footprint, deck, 2.8).a;
        float farShadow = textureLod(footprint, deck, 4.1).a;
        float shadow = nearShadow * .56 + farShadow * .22;
        // Parallax approximates a reflection just beneath the deck. A rough
        // surface stretches its footprint along the viewing direction.
        vec2 ray = vec2(sight.x, -sight.z) * height / (extent * max(eye, .01));
        vec4 gloss = textureLod(footprint, deck + ray * .72, .85) * .55
                   + textureLod(footprint, deck + ray, 2.) * .45;
        vec3 reflected = sqrt(clamp(gloss.rgb, 0., 1.)) * gloss.a;
        float shine = .34 * (1. - .7 * shadow);
        gl_FragColor = vec4(reflected * shine,
            shadow + (1. - shadow) * gloss.a * shine) * fade;
        // Short, stationary swatch of the race shader on the real deck.
        if (showWake) {
          vec4 profile = wakeProfile(wake, (deck.x - .5) * extent / width);
          float light = smoothstep(.49,.63,deck.y) * (1. - smoothstep(.84,1.11,deck.y));
          gl_FragColor.rgb += sqrt(profile.rgb) * min(1., profile.a * light) * fade;
        }
      }`,
  });
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(geometry, material);
  deck.name = 'Hangar / hull footprint';
  deck.renderOrder = -1;
  deck.visible = false;
  scene.add(deck);

  return {
    previewWake(active, accent) {
      material.uniforms.showWake.value = active;
      material.uniforms.wake.value.set(accent);
    },
    capture(center, size, base) {
      const extent = Math.max(size.x, size.z) * 1.45;
      above.zoom = 2 / extent;
      above.position.copy(center);
      above.position.y += 20;
      above.lookAt(center);
      above.updateProjectionMatrix();
      deck.visible = false;
      renderer.setRenderTarget(imprint);
      try {
        renderer.render(scene, above);
      } finally {
        renderer.setRenderTarget(null);
      }
      deck.position.set(center.x, base - 0.32, center.z);
      deck.scale.setScalar(extent * 1.75);
      material.uniforms.extent.value = extent;
      material.uniforms.width.value = size.x * 0.26;
      material.uniforms.height.value = 0.32 + size.y * 0.13;
      deck.visible = true;
    },
    hide() {
      deck.visible = false;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      imprint.dispose();
      deck.removeFromParent();
    },
  };
}
