import { localRooms } from './local-rooms.js';
// Vite development only. Demo standings live in memory and never enter a save.
export function localPlatform(name = 'Pilot', options) {
  const id = crypto.randomUUID();
  const achievements = new Set(),
    boards = new Map();
  function entries(board) {
    if (!boards.has(board))
      boards.set(
        board,
        Array.from({ length: 36 }, (_, i) => ({
          name: ['Nova', 'Vertical', 'Flux', 'Apex'][i % 4] + ' ' + (i + 1),
          id: String(i),
          ms: 46371 + i * 996,
          ship:
            ['shrike', 'kestrel', 'needle', 'bastion'].indexOf(
              board.split('_').at(-1),
            ) < 0
              ? i % 4
              : ['shrike', 'kestrel', 'needle', 'bastion'].indexOf(
                  board.split('_').at(-1),
                ),
        })),
      );
    return boards
      .get(board)
      .sort((a, b) => a.ms - b.ms)
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }
  return {
    status: async () => ({ id, name, online: true, sample: true }),
    subscribe: () => () => {},
    ...(options ? localRooms(id, name, options) : {}),
    presence: async () => true,
    award: async (key) => {
      achievements.add(key);
      return true;
    },
    achievements,
    async scores(board, scope, page) {
      const rows = entries(board);
      if (scope === 'friends')
        return rows.filter((r) => r.id === id || r.rank % 3 === 0);
      if (scope === 'near') {
        const i = rows.findIndex((r) => r.id === id);
        return i < 0 ? [] : rows.slice(Math.max(0, i - 5), i + 6);
      }
      return rows.slice(page * 10, page * 10 + 11);
    },
    async submit(board, ms, ship) {
      const old = entries(board).find((r) => r.id === id);
      if (old && old.ms <= ms) return { improved: false };
      boards.set(board, [
        ...boards.get(board).filter((r) => r.id !== id),
        { id, name, ms, ship },
      ]);
      return {
        improved: true,
        rank: entries(board).find((r) => r.id === id).rank,
      };
    },
  };
}
