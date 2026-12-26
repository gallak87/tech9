import { Group } from 'three';
import { fadeSunShadowEdges } from '../../../../renderer/sun-shadow-edge.js';
import { townMaterial } from './masonry.js';
import { townBlock } from './blocks.js';
import { deck, villa } from './houses.js';
import { hotel, basilica } from './landmarks.js';
import { townLots } from './lots.js';

const buildings = { house: villa, church: basilica, hotel };

export function createTown({ track, land }) {
  const group = new Group();
  group.name = 'Costa / cliff towns and hill villages';
  const material = townMaterial();
  const districts = new Map();
  for (const lot of townLots(track, land)) {
    const key =
      Math.floor((lot.x + 340) / 470) + ':' + Math.floor((lot.z + 510) / 470);
    if (!districts.has(key)) districts.set(key, []);
    districts.get(key).push(lot);
  }
  for (const [key, homes] of districts) {
    const b = townBlock();
    for (const house of homes) {
      b.place(house);
      deck(b, house);
      buildings[house.kind](b, house);
    }
    group.add(b.mesh(material, 'Costa / terraces ' + key));
  }
  fadeSunShadowEdges(group);
  return { group, material };
}
