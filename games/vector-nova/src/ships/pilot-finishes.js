// Each stable career ID selects a shell, aperture and optical coating.
// The jacket and gloves always take their dye from the ship.
export const PILOT_FINISHES = Object.freeze([
  {
    id: 'carbon',
    name: 'Carbon',
    description: 'Satin black · Smoke',
    shell: '#28292c',
    visor: '#777477',
  },
  {
    id: 'blaze',
    name: 'Blaze',
    description: 'Crimson · Silver mirror',
    shell: '#c80f20',
    visor: '#c5bfba',
  },
  {
    id: 'flux',
    name: 'Flux',
    description: 'Turquoise · Teal and gold',
    shell: '#05b8c7',
    visor: '#04a9c8',
  },
  {
    id: 'solar',
    name: 'Solar',
    description: 'Racing yellow · Cobalt',
    shell: '#ffca00',
    visor: '#1160f8',
  },
]);

export const pilotPortrait = (helmet, ship) =>
  `assets/menu/pilots/${helmet}-${ship}.webp`;
