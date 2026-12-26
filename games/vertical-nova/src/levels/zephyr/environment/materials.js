import { finishBasilicaStone } from '@worldkit/environment/basilica';
import { valueNoise3DGLSL } from '../../../renderer/material-noise.js';

export const zephyrNoiseGLSL = valueNoise3DGLSL('zephyrHash', 'zephyrNoise');
export function finishZephyrMaterial(material, { stoneTexture } = {}) {
  finishBasilicaStone(material, { stoneTexture, zephyrNoiseGLSL });
}
