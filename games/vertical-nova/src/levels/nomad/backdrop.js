import { NOMAD_MOTION_RULES } from './motion.js';
import * as T from 'three';
import {
  saltSkyURL,
  createBasinSkyMaterial,
} from '@worldkit/environment/industrial';

const SUN = new T.Vector3(-0.62, 0.39, -0.67).normalize();
const OVERLAP = 0.04;

// Longitude follows the generated image's warm quarter. The physical sun and
// reflections therefore illuminate the same side of the carrier construction.
export function nomadPanoramaYaw(sourceSunU = 0.74) {
  const longitude = Math.atan2(SUN.z, SUN.x) / (Math.PI * 2);
  const raw = sourceSunU / (1 - OVERLAP) - longitude;
  return raw - Math.floor(raw);
}

/** Cloud radiance only: every nearby carrier and the salt basin remain geometry. */
export async function createNomadBackdrop({
  shape = false,
  sourceSunU = 0.74,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  let texture;
  try {
    texture = shape
      ? new T.DataTexture(new Uint8Array([132, 156, 178, 255]), 1, 1)
      : await loadTexture(saltSkyURL);
    texture.needsUpdate = true;
  } catch (cause) {
    throw new Error(
      'The Nomad daylight sky could not load. Reload to try again.',
      { cause },
    );
  }
  texture.name = 'Nomad / generated salt-basin cloud radiance';
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  const group = new T.Group();
  group.name = 'Nomad / low salt-basin daylight';
  group.userData.aoExclude = true;
  let geometry, material;
  try {
    geometry = new T.SphereGeometry(24000, 48, 24);
    material = createBasinSkyMaterial({
      texture,
      shape,
      grade: NOMAD_MOTION_RULES.groundGrade,
      yaw: nomadPanoramaYaw(sourceSunU),
    });
    const sky = new T.Mesh(geometry, material);
    sky.name = 'Nomad / cloud-only sky sphere';
    sky.frustumCulled = false;
    sky.renderOrder = 1000;
    group.add(sky);
  } catch (error) {
    geometry?.dispose();
    material?.dispose();
    texture.dispose();
    throw error;
  }
  let disposed = false;
  return {
    group,
    sunDirection: SUN.clone(),
    sunColor: '#ffdab0',
    sunIntensity: 2.86,
    ambientSky: '#bfd4ed',
    ambientGround: '#8f9697',
    ambientIntensity: 0.64,
    fillColor: '#b8d0ee',
    fillIntensity: 0.38,
    environmentIntensity: 0.75,
    far: 30000,
    ownedTextures: [texture],
    update({ camera } = {}) {
      if (!disposed && camera) group.position.copy(camera.position);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
