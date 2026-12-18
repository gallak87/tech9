import { RACE_OPPONENTS } from '../race/roster.js';

export const GRID_SIZE = 4;

// Append AI after the human slots. Every client can rebuild the results
// order without inventing Steam members or reserving seats in the lobby.
export function raceGrid(pilots, fill) {
  if (!fill || pilots.length === GRID_SIZE) return pilots;
  const grid = pilots.slice();
  while (grid.length < GRID_SIZE) {
    const spec = RACE_OPPONENTS[grid.length - 1];
    grid.push({
      id: 'ai-' + spec.id,
      name: spec.name,
      ship: spec.shipId,
      bot: true,
    });
  }
  return grid;
}
