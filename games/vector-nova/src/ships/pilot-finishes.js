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
    description: 'Midnight blue · Ice mirror',
    shell: '#20416e',
    visor: '#839ebe',
  },
  {
    id: 'solar',
    name: 'Solar',
    description: 'Pearl white · Smoked gold',
    shell: '#e0dfda',
    visor: '#b18b5e',
  },
]);

export const pilotPortrait = (helmet, ship) =>
  `assets/menu/pilots/${helmet}-${ship}.webp`;
