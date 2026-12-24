import { createShutterAudio } from '../levels/helion/audio.js';
import { createSailAudio } from '../levels/ravel/audio.js';
import { createConvoyAudio } from '../levels/nomad/audio.js';
import { createHabitatAudio } from '../levels/oriel/audio.js';
import { createDriverAudio } from '../levels/shatterline/audio.js';
import { createTidalAudio, umbraSamples } from '../levels/umbra/audio.js';
import { createWorksAudio } from '../levels/colossus/audio.js';
import { createCindercoilAudio } from '../levels/cindercoil/audio.js';
import { createVesperAudio } from '../levels/vesper-forest/audio.js';
import { createOrbitalAudio } from '../levels/orbital/audio.js';
import { createSaffronAudio } from '../levels/saffron/sound.js';
import { createNacreAudio } from '../levels/nacre/sound.js';
import { createZephyrAudio } from '../levels/zephyr/sound.js';
import { createWorldspireAudio } from '../levels/worldspire/sound.js';
import { createNightweirAudio } from '../levels/nightweir/sound.js';
import { createGlasswakeAudio } from '../levels/glasswake/audio.js';
import { createAlpineAudio } from '../levels/alpine/audio.js';
import { createMomijiAudio } from '../levels/momiji/audio.js';
import { createCostaAudio } from '../levels/costa/audio.js';
import { createJackpotAudio, jackpotSamples } from '../levels/jackpot/audio.js';
import { createTornadoAudio, tornadoSamples } from '../levels/tornado/audio.js';
import { createNarrowsAudio, narrowsSamples } from '../levels/narrows/audio.js';
import { createFlightAudio } from './flight.js';
import { SPEED_CUE_MAX_KMH } from '../presentation/speed.js';
import { createSampleBank } from './sample-bank.js';

// Auditions have their own owners. No synthetic race events are injected
// into the active level and no track or renderer needs to be instantiated.
function group(prefix, group, createOwner, samples, cues) {
  return cues.map(([id, label, seconds, ...keys]) => ({
    id: prefix + '-' + id,
    label,
    group,
    seconds,
    bus: 'race',
    event: { type: 'circuit-audition' },
    circuit(context, bus, { fetchAudio }) {
      const files = Object.fromEntries(keys.map((key) => [key, samples[key]]));
      const bank = createSampleBank(context, files, { fetchAudio });
      const owner = createOwner(context, bus, { sample: bank.get });
      return {
        prepare: bank.prepare,
        trigger: (event) =>
          event.type === 'circuit-audition' && owner.audition(id),
        getPresentation: () => ({ loaded: bank.missing().length === 0 }),
        stop: owner.stop,
        dispose() {
          owner.dispose();
          bank.dispose();
        },
      };
    },
  }));
}

export const circuitSounds = [
  ...group('orbital', 'Asterion Orbital', createOrbitalAudio, {}, [
    ['release', 'Departure · full clamp release', 1.95],
    ['latch', 'Departure · docking shoe', 0.82],
    ['vent', 'Departure · pressure relief', 1.72],
  ]),
  ...group('vesper', 'Vesper Forest', createVesperAudio, {}, [
    ['leaves', 'River · canopy rustle', 2.81],
    ['hollow', 'Heartwood · timber resonance', 3.23],
    ['sap', 'Resin · sticky sap contact', 1.61],
    ['bow', 'Rootfall · bough strain', 2.24],
    ['falls', 'Rootfall · falling water', 2.97],
    ['impact', 'Rootfall · river impact', 2.6],
    ['sequence', 'Rootfall · full spill', 5.95],
  ]),
  ...group('cindercoil', 'Cindercoil', createCindercoilAudio, {}, [
    ['breath', 'Pressure vent · single breath', 0.85],
    ['spill', 'Pressure vent · lava surge', 1.6],
    ['bank', 'Pressure vent · three breaths and surge', 4.6],
    ['intake', 'Launch · intake', 2.2],
    ['crack', 'Launch · rolling crack', 2.5],
    ['vent', 'Launch · full eruption', 4.7],
  ]),
  ...group('nacre', 'Nacre Tempest', createNacreAudio, {}, [
    ['pulse', 'Leviathan · double pressure pulse', 1.15],
    ['wall', 'Leviathan · displaced water', 3.8],
    ['breach', 'Leviathan · full breach', 4.65],
    ['plunge', 'Divided Sea · banked plunge', 1.7],
    ['swim', 'Trench · submerged wake', 2.8],
    ['return', 'Trench · full pass', 3.35],
    ['ascent', 'Whitewater · breaking the surface', 4.7],
  ]),
  ...group('saffron', 'Saffron Leviathan', createSaffronAudio, {}, [
    ['sand', 'Drift · hull scrape', 1.6],
    ['grazer', 'Grazer · ridge, breach and dive', 8.55],
  ]),
  ...group('nightweir', 'Nightweir', createNightweirAudio, {}, [
    ['breaker', 'Blackstart · main breaker', 1.08],
    ['water', 'Blackstart · tailrace surge', 3.5],
    ['rotor', 'Blackstart · turbine spin-up', 4.2],
    ['blackstart', 'Blackstart · full startup', 4.6],
    ['wheels', 'Central Station · rail wheels', 2.8],
    ['station', 'Central Station · overhead pass', 2.8],
    ['horn', 'Receiving Quay · ferry horn', 3.3],
  ]),
  ...group('worldspire', 'Worldspire', createWorldspireAudio, {}, [
    ['split', 'The Awakening · stone leaves', 1.88],
    ['pressure', 'The Awakening · chamber resonance', 3.64],
    ['awakening', 'The Awakening · full opening', 4.02],
    ['throat', 'Hollow Mountain · shaft wind', 4.6],
  ]),
  ...group('zephyr', 'Zephyr Basilica', createZephyrAudio, {}, [
    ['tower', 'Belfry · masonry giving way', 3.15],
    ['split', 'Belfry · aqueduct breaking', 1.92],
    ['cistern', 'Cistern · rolling water', 3.48],
    ['belfry', 'Belfry · complete collapse', 10.48],
    ['veil', 'Broken Rose · silver veil', 2.65],
    ['vane', 'Choir · bronze vane', 0.75],
    ['hit', 'Choir · heavy water strike', 3.2],
    ['spillway', 'Choir · full wet crossing', 5.48],
  ]),
  ...group('helion', 'Helion Flare', createShutterAudio, {}, [
    ['shutter', 'Sunshield · paired latches', 1.42],
    ['coolant', 'Cold rail · pressure release', 1.24],
  ]),
  ...group('ravel', 'Ravel', createSailAudio, {}, [
    ['strain', 'Sail · cable strain', 1.6],
    ['crest', 'Sail · loaded drum', 0.7],
    ['swell', 'Sail · complete swell', 1.6],
  ]),
  ...group('nomad', 'Nomad Procession', createConvoyAudio, {}, [
    ['wheel', 'Bogie · wheel impact and salt', 1.2],
    ['draw', 'Receiver · hydraulic intake', 1],
    ['settle', 'Receiver · deck engagement', 0.75],
    ['transfer', 'Convoy · complete transfer', 2.82],
  ]),
  ...group('oriel', 'Oriel', createHabitatAudio, {}, [
    ['collector', 'Solar collector · louvre rush', 1.95],
    ['garden', 'Garden island · leaves and water', 1.45],
    ['return', 'Landing · limestone echo', 0.95],
    ['sequence', 'Habitat · gallery to landing', 3.9],
  ]),
  ...group('shatterline', 'Shatterline', createDriverAudio, {}, [
    ['coil', 'Mass driver · single coil', 1.04],
    ['bank', 'Mass driver · four discharges', 2.6],
    ['sled', 'Severance · test sled flyby', 2.9],
    ['sequence', 'Severance · launch and crossing', 4.5],
  ]),
  ...group('umbra', 'Umbra Fold', createTidalAudio, umbraSamples, [
    ['reversal', 'Tidal pull · lensing and time dilation', 6.3, 'lensing'],
    ['collapse', 'Telescope · full collapse', 14.1],
    ['snap', 'Telescope · rib fracture', 1.4],
    ['rumble', 'Telescope · receding rumble', 6.1],
  ]),
  ...group('colossus', 'Colossus Works', createWorksAudio, {}, [
    ['valve', 'Hydraulics · stroke warning', 0.8],
    ['gear', 'Excavator · gear engagement', 1.8],
    ['rockfall', 'Rockfall · loose stones', 1.1],
  ]),
  ...group('glasswake', 'Glasswake Comet', createGlasswakeAudio, {}, [
    ['surf', 'Current · hull pressure', 1.8],
    ['vent', 'Jet · gas release', 2.2],
    ['drop', 'Launch · low wake', 1.35],
    ['sequence', 'Current to launch', 4],
  ]),
  ...group('narrows', 'Neon Narrows', createNarrowsAudio, narrowsSamples, [
    ['approach', 'Polarity · panel ahead', 0.5, 'approach'],
    ['rise', 'Polarity · rise to ceiling', 0.82, 'transfer'],
    ['fall', 'Polarity · fall to floor', 0.82, 'transfer'],
    ['lock', 'Polarity · magnetic lock', 0.6, 'lock'],
    [
      'sequence',
      'Polarity · transfer and draft',
      3.72,
      ...Object.keys(narrowsSamples),
    ],
    ['rail', 'Kowloon Express · electric train', 2.1],
    ['draft', 'Kowloon Express · slipstream', 1.42, 'draft'],
    ['shock', 'Broken feeder · arc contact', 0.5],
  ]),
  ...group('alpine', 'Alpine Rush', createAlpineAudio, {}, [
    ['ready', 'Ski jump · approach signal', 0.7],
    ['deploy', 'Glider · deploy', 0.5],
    ['tuck', 'Glider · tuck', 0.4],
    ['charge', 'Supercharge · turbine', 1],
    ['release', 'Supercharge · release signal', 0.54],
    ['landing', 'Supercharge · touchdown boost', 1.2],
    ['sequence', 'Ski jump · full sequence', 4.5],
    ['belfry', 'Belfry Bank · church bell', 3.5],
  ]),
  ...group('momiji', 'Momiji Pass', createMomijiAudio, {}, [
    ['capture', 'Sling · magnetic capture', 0.7],
    ['ichi', 'First bell · Ichi', 4],
    ['ni', 'Second bell · Ni', 3.4],
    ['san', 'Third bell · San', 2.7],
    ['accent', 'Sling · timed release', 1.1],
    ['sequence', 'Three bells · perfect releases', 7],
  ]),
  ...group('costa', 'Costa Aurea', createCostaAudio, {}, [
    ['hydraulics', 'Drawbridge · hydraulic lift', 1.9],
    ['bell', 'Drawbridge · amber warning bell', 1.6],
    ['horn', 'Regina · ocean liner horn', 2.2],
    ['gallery', 'Bypass · gallery rush', 1.9],
  ]),
  ...group('jackpot', 'Jackpot Boulevard', createJackpotAudio, jackpotSamples, [
    ['bumper', 'Bumper · full hit', 0.8],
    ['impact', 'Bumper · rubber and brass', 0.32],
    ['spring', 'Bumper · spring recoil', 0.45],
    ['kick', 'Bumper · propulsion kick', 0.48],
    ['spade', 'Chime · spade', 0.67],
    ['heart', 'Chime · heart', 0.67],
    ['club', 'Chime · club', 0.67],
    ['diamond', 'Chime · diamond', 0.67],
    ['combo', 'Chain · two hits', 1.3],
    ['flourish', 'Chain · three hits and payout', 1.85],
    ['accent', 'Chain · second hit accent', 1],
    ['coins', 'Chain · coin flourish', 1],
    ['roulette', 'Roulette · full wheel', 3],
    ['motor', 'Roulette · wheel motor', 3],
    ['ball', 'Roulette · ivory ball roll', 3],
    ['clicks', 'Roulette · pocket clicks', 3],
    ['parade', 'Fountains · Parade and Horseshoe', 3, 'fountain'],
    ['crown', 'Fountains · Crown Leap', 3, 'fountain'],
    ['chute', 'Fountains · Jackpot Drop', 3, 'fountain'],
  ]),
  ...group('tornado', 'Tornado Alley', createTornadoAudio, tornadoSamples, [
    ['tornado', 'Highline · full tornado', 3.5, 'funnel'],
    ['pressure', 'Highline · low pressure', 2.8],
    ['swirl', 'Highline · swirling air', 2.8],
    ['funnel', 'Highline · funnel roar', 2.8, 'funnel'],
    ['debris', 'Highline · flying debris', 1.3],
    ['thunder', 'Storm · thunder', 3.1],
    ['warning', 'Crosswind · early warning', 1.2],
    ['gust', 'Crosswind · gust', 2.8],
    ['train', 'Train · full pass', 3.5, 'diesel'],
    ['diesel', 'Train · diesel engine', 2.8, 'diesel'],
    ['clatter', 'Train · rail clatter', 2.8],
    ['horn', 'Train · horn', 2.2],
    ['roof', 'Barn · roof tearing off', 2.8, 'roof'],
    ['timber', 'Barn · panel strain', 2.6],
    ['roof-sample', 'Barn · roof recording', 2.7, 'roof'],
    ['pole', 'Power line · pole collapse', 2.8, 'pole'],
    ['pole-sample', 'Power line · timber snap', 1.1, 'pole'],
    ['wire', 'Power line · live wire', 2.5],
  ]),
  ...group('flight', 'Speed & flight', createFlightAudio, {}, [
    ['speed', `Air pressure · 400 to ${SPEED_CUE_MAX_KMH} km/h`, 3],
    ['cockpit', 'Air pressure · cockpit', 3],
    ['release', 'Jump · magnetic release', 0.56],
    ['turbulence', 'Jump · airborne turbulence', 3],
    ['compression', 'Landing · heavy compression', 0.55],
    ['pass', 'Flyby · trackside supports', 1.15],
  ]),
];
