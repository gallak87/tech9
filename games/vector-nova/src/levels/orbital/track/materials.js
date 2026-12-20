import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import * as THREE from 'three';

export function roadNeonSections(lattice) {
  const treatments = [
    { name: 'Ion cyan / cradle', color: '#087b91' },
    { name: 'Electric blue / horizon descent', color: '#135ad0' },
    { name: 'Violet magenta / return', color: '#981591' },
  ];
  return lattice.spans.map((span, index) => ({
    start: span.start - 24,
    end: span.end + 24,
    ...treatments[index],
  }));
}

export function applyRoadNeon(geometry, sections, uvScale = 16) {
  const uv = geometry.getAttribute('uv');
  const attribute = new Float32Array(uv.count * 4);
  const colors = sections.map((section) => new THREE.Color(section.color));
  for (let vertex = 0; vertex < uv.count; vertex += 1) {
    const distance = uv.getY(vertex) * uvScale;
    const index = sections.findIndex(
      (section) => distance >= section.start && distance <= section.end,
    );
    if (index < 0) continue;
    const section = sections[index];
    const mask =
      THREE.MathUtils.smoothstep(distance, section.start, section.start + 8) *
      (1 - THREE.MathUtils.smoothstep(distance, section.end - 8, section.end));
    attribute.set([...colors[index].toArray(), mask], vertex * 4);
  }
  geometry.setAttribute('roadNeon', new THREE.BufferAttribute(attribute, 4));
  return geometry;
}

export function fullRoadNeonMaterial(base) {
  const material = base.clone();
  const deck = base.userData.orbitalDeck === true;
  const lens = base.emissive.getHex() !== 0;
  material.name = `${base.name || 'Orbital alloy'} / full-color magnetic coating`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = replaceShader(
      `attribute vec4 roadNeon; varying vec4 vRoadNeon;\n${shader.vertexShader}`,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vRoadNeon = roadNeon;',
    );
    shader.fragmentShader = replaceShader(
      replaceShader(
        replaceShader(
          `varying vec4 vRoadNeon;\n${shader.fragmentShader}`,
          '#include <color_fragment>',
          `#include <color_fragment>
        float cassetteFinish = 1.0;
        #ifdef USE_MAP
          cassetteFinish = clamp(sampledDiffuseColor.r * ${deck ? '4.8' : '3.3'}, ${deck ? '0.03' : '0.18'}, 1.0);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vRoadNeon.rgb * cassetteFinish, vRoadNeon.a * ${deck ? '.78' : lens ? '1.0' : '.34'});`,
        ),
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${deck ? '// Preserve the authored gasket, coating and metal roughness.' : 'roughnessFactor = mix(roughnessFactor, 0.48, vRoadNeon.a);'}`,
      ),
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
        // Broad saturated light-emitting coating, kept below the white bloom
        // threshold. Directional PBR shading still describes its real framing.
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vRoadNeon.rgb * ${deck ? '0.28' : lens ? '2.55' : '0.018'} * cassetteFinish, vRoadNeon.a);`,
    );
  };
  material.customProgramCacheKey = () =>
    `orbital-induction-cassette-neon-v4-${deck ? 'pbr-deck' : lens ? 'lens' : 'structure'}`;
  return material;
}

// Both types of aperture expose the same stack of insulated conductor,
// recessed sockets and retaining shoes. UV.x runs down the beam face.
export function bindRunnerWall(material) {
  appendShaderPatch(material, '-orbital-runner-wall', (shader) => {
    shader.vertexShader = replaceShader(
      `varying vec2 vRunner;\n${shader.vertexShader}`,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vRunner = vec2(uv.x, uv.y * 2.);',
    );
    shader.fragmentShader = replaceShader(
      `varying vec2 vRunner;\n${shader.fragmentShader}`,
      '#include <lights_physical_fragment>',
      `vec2 footprint = max(fwidth(vRunner) * .55, vec2(.005));
       float slot = abs(vRunner.x - .465);
       float shoe = abs(fract(vRunner.y) - .5);
       float recess = 1.-smoothstep(.295-footprint.x,.295+footprint.x,slot);
       float metal = smoothstep(.456-footprint.y,.456+footprint.y,shoe);
       float wire = 1.-smoothstep(.055-footprint.x,.055+footprint.x,slot);
       diffuseColor.rgb *= 1.-.89*recess*(1.-metal);
       totalEmissiveRadiance = totalEmissiveRadiance * .25
          + mix(vec3(.015,.08,.13),vec3(.07,.82,1.27),wire)*recess*(1.-metal)
          + vec3(.28,.112,.025)*metal*recess;
       #include <lights_physical_fragment>`,
    );
  });
}

export function bindContainmentLens(material) {
  appendShaderPatch(material, '-containment-lens', (shader) => {
    shader.vertexShader = replaceShader(
      `varying float lensCoord;\n${shader.vertexShader}`,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n lensCoord = uv.x;',
    );
    shader.fragmentShader = replaceShader(
      `varying float lensCoord;\n${shader.fragmentShader}`,
      '#include <lights_physical_fragment>',
      `// Integrate the luminous strip over a pixel and retain its mean at distance.
      float footprint = max(.001, fwidth(lensCoord));
      float leftEdge = max(.31, lensCoord - footprint * .5);
      float rightEdge = min(.69, lensCoord + footprint * .5);
      float strip = mix(clamp((rightEdge-leftEdge)/footprint,0.,1.),.38,smoothstep(.5,1.,footprint));
      diffuseColor.rgb = mix(vec3(.018,.031,.05),diffuseColor.rgb,strip);
      totalEmissiveRadiance *= strip;
      #include <lights_physical_fragment>`,
    );
  });
}

function canvasTexture(width, height, paint) {
  // Pure geometry/clearance tests also build the group without a DOM.
  if (typeof document === 'undefined') {
    const texture = new THREE.DataTexture(
      new Uint8Array([150, 157, 159, 255]),
      1,
      1,
    );
    texture.needsUpdate = true;
    return texture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function orbitalSignsTexture(sections) {
  return canvasTexture(2048, 2048, (context, width, height) => {
    context.fillStyle = '#172a35';
    context.fillRect(0, 0, width, height);
    const rowHeight = height / sections.length;
    context.scale(1, rowHeight / 224);
    sections.forEach((section, index) => {
      const y = index * 224;
      context.fillStyle = '#e9e6d7';
      context.font = '600 78px sans-serif';
      context.fillText(section.name.toUpperCase(), 152, y + 109, 1710);
      context.fillStyle = '#b5c2c5';
      context.font = '500 34px monospace';
      context.fillText(
        `ASTERION  /  ${String(index + 1).padStart(2, '0')}   ·   ${section.id === 'dive' ? 'MAGNETIC DESCENT' : section.id === 'wallride' ? '98° BANK / MAINTAIN LINE' : section.id === 'return' ? 'DOUBLE RIGHT' : 'ORBITAL TRANSIT RING'}`,
        158,
        y + 168,
      );
      context.fillStyle = '#d3a263';
      context.fillRect(45, y + 44, 38, 136);
      context.fillRect(1960, y + 56, 14, 112);
    });
  });
}

export function orbitalGuidanceTexture() {
  const entries = [
    ['DOCKING', 'DOUBLE RIGHT · EASE OFF', 'right'],
    ['98° BANK', 'WALL RIDE AHEAD', 'right'],
    ['HORIZON', 'MAGNETIC DIVE', 'down'],
    ['', '', 'right'],
  ];
  return canvasTexture(1024, 1536, (context, width, height) => {
    const rowHeight = height / entries.length;
    entries.forEach(([title, subtitle, direction], index) => {
      const y = index * rowHeight;
      context.fillStyle = index === 0 || index === 3 ? '#d1ab70' : '#142d38';
      context.fillRect(0, y, width, rowHeight);
      context.strokeStyle = index === 0 || index === 3 ? '#182a31' : '#d7af70';
      context.lineWidth = 8;
      context.strokeRect(19, y + 19, width - 38, rowHeight - 38);
      context.fillStyle = index === 0 ? '#182a31' : '#e8e5d6';
      context.font = '700 119px sans-serif';
      context.fillText(title, 70, y + 157, 845);
      context.font = '600 39px sans-serif';
      context.fillText(subtitle, 73, y + 218, 890);
      context.strokeStyle = index === 0 || index === 3 ? '#182a31' : '#d7af70';
      context.lineWidth = index === 3 ? 31 : 21;
      context.lineJoin = 'miter';
      for (const x of index === 3 ? [100, 380, 660] : [320, 490, 660]) {
        const mid = y + (index === 3 ? 192 : 295);
        const breadth = index === 3 ? 175 : 95;
        const halfHeight = index === 3 ? 116 : 43;
        context.beginPath();
        if (direction === 'left') {
          context.moveTo(x + breadth, mid - halfHeight);
          context.lineTo(x, mid);
          context.lineTo(x + breadth, mid + halfHeight);
        } else if (direction === 'right') {
          context.moveTo(x, mid - halfHeight);
          context.lineTo(x + breadth, mid);
          context.lineTo(x, mid + halfHeight);
        } else {
          context.moveTo(x, mid - halfHeight);
          context.lineTo(x + breadth / 2, mid + halfHeight);
          context.lineTo(x + breadth, mid - halfHeight);
        }
        context.stroke();
      }
    });
  });
}
