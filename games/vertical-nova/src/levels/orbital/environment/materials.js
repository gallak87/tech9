import { bindOrbitalHull } from '@worldkit/environment/industrial/orbital';
import * as THREE from 'three';

export function createOrbitalMaterials() {
  const width = 256;
  const normalBytes = new Uint8Array(width * width * 4);
  const roughBytes = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y += 1)
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const grain = ((x * 73 + y * 131 + x * y * 17) % 31) - 15;
      normalBytes.set([128 + grain, 128 + grain / 3, 255, 255], i);
      const roughness = 226 + grain + (y % 43 === 0 ? -20 : 0);
      roughBytes.set([roughness, roughness, roughness, 255], i);
    }
  const normalMap = new THREE.DataTexture(normalBytes, width, width);
  const roughnessMap = new THREE.DataTexture(roughBytes, width, width);
  for (const texture of [normalMap, roughnessMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
  }
  const standard = (color, roughness, metalness, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const alloy = (color, roughness, metalness, extra = {}) =>
    bindOrbitalHull(
      new THREE.MeshPhysicalMaterial({
        color,
        roughness,
        metalness,
        roughnessMap,
        normalMap,
        normalScale: new THREE.Vector2(0.12, 0.12),
        ...extra,
      }),
    );
  return {
    ceramic: alloy('#d4d6ce', 0.32, 0.055, {
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.62,
    }),
    ivory: alloy('#a3acae', 0.47, 0.57, { envMapIntensity: 0.58 }),
    titanium: alloy('#a0adb3', 0.49, 0.8, { envMapIntensity: 0.7 }),
    structure: standard('#7d8d95', 0.72, 0.48, {
      roughnessMap,
      normalMap,
      normalScale: new THREE.Vector2(0.08, 0.08),
      envMapIntensity: 0.3,
    }),
    // Large fabricated members carry a controlled factory coating. Broad
    // composite noise reads as stone on a six-metre girder face; its seams,
    // edge breaks and specular response carry the construction instead.
    enamel: new THREE.MeshPhysicalMaterial({
      color: '#5c707b',
      roughness: 0.58,
      metalness: 0.36,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
      normalMap,
      normalScale: new THREE.Vector2(0.065, 0.065),
      envMapIntensity: 0.45,
    }),
    edgeAlloy: new THREE.MeshPhysicalMaterial({
      color: '#b7bfc0',
      roughness: 0.38,
      metalness: 0.75,
      normalMap,
      normalScale: new THREE.Vector2(0.065, 0.065),
      envMapIntensity: 0.58,
    }),
    dark: alloy('#29343d', 0.69, 0.22, { envMapIntensity: 0.45 }),
    black: standard('#10171f', 0.83, 0.08, { envMapIntensity: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#31485c',
      emissive: '#427b98',
      emissiveIntensity: 0.3,
      roughness: 0.13,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.065,
      envMapIntensity: 0.85,
      transparent: true,
      opacity: 0.59,
      depthWrite: false,
    }),
    interior: standard('#b9c3b9', 0.82, 0.02, {
      emissive: '#c0bd9a',
      emissiveIntensity: 1.15,
      envMapIntensity: 0.3,
    }),
    solar: bindOrbitalHull(standard('#365995', 0.29, 0.58), {
      photovoltaic: true,
    }),
    amber: standard('#e5b45e', 0.32, 0.35, {
      emissive: '#ff9b3b',
      emissiveIntensity: 1.75,
    }),
    vermilion: standard('#995541', 0.48, 0.42),
    receiver: standard(0x0466b3, 0.36, 0, {
      emissive: 0x0583ff,
      emissiveIntensity: 2.7,
    }),
    induction: standard('#bddffd', 0.27, 0.18, {
      emissive: '#46cbff',
      emissiveIntensity: 3.6,
    }),
  };
}
