import { CanvasTexture } from 'three';

// Both marks share one alpha mask. Ink and surface finish stay live in the
// paint shader, so changing a swatch never repaints or uploads the stencil.
const symbols = {
  wing: 'M12 53H180L144 86H92L119 105H182L145 136H113L143 160H104Z',
  bolt: 'M104 15H163L112 80H162L44 179L78 113H34Z',
  star: 'M96 15L117 70H176L130 107L147 166L96 132L45 166L62 107L16 70H75Z',
};

export function raceStencil(previous, number, decal) {
  if (number == null && decal === 'none') return null;
  const canvas = previous?.image ?? document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  if (number != null) {
    context.font = 'italic 900 158px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText(String(number).padStart(2, '0'), 93, 152, 169);
  }
  if (decal !== 'none') {
    context.translate(192, 0);
    context.fill(new Path2D(symbols[decal]));
  }
  const texture = previous ?? new CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
