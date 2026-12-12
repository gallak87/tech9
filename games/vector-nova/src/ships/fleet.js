import { Group } from 'three';
import { createShip } from './index.js';
import { getShip } from './catalog.js';

// Keep the root stable: level effects and the renderer borrow this same object
// for the whole session. Only one loaded chassis owns resources at a time.
export async function createFleetShip({ id = 'kestrel', ...options } = {}) {
  const group = new Group();
  // The chassis and its surface effects travel together between cameras.
  // Keep the attachment stable across selection, as with the pose root.
  const airframe = new Group();
  airframe.name = 'Player airframe';
  let current = await createShip({ ...options, id });
  let selected = getShip(id);
  let generation = 0;
  let disposed = false;
  function mount() {
    group.add(current.group);
    current.exterior.add(airframe);
    airframe.add(current.hull);
    group.userData = airframe.userData = current.group.userData;
  }
  mount();
  return {
    group,
    airframe,
    get hull() {
      return current.hull;
    },
    get selected() {
      return selected;
    },
    update(frame) {
      if (!disposed) current.update(frame);
    },
    async select(id, fitHull) {
      const next = getShip(id);
      const request = ++generation;
      if (disposed) return false;
      if (next.id === selected.id) return true;
      const loaded = await createShip({ ...options, id: next.id });
      if (disposed || request !== generation) {
        loaded.dispose();
        return false;
      }
      // Validate the incoming pair before retiring the current chassis.
      // The airframe stays in the world until a pilot draw borrows it.
      try {
        fitHull?.({ group: loaded.group, hull: loaded.hull, airframe });
      } catch (error) {
        loaded.dispose();
        throw error;
      }
      current.dispose();
      current = loaded;
      selected = next;
      mount();
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      current.dispose();
      airframe.removeFromParent();
      airframe.clear();
      group.removeFromParent();
      group.clear();
    },
  };
}
