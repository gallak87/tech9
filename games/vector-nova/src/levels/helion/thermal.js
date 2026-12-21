export const HELION_HEAT_RULES = Object.freeze({
  maximum: 100,
  passiveCooling: 5,
  stripCooling: 34,
  shelteredCooling: 12,
  flareHeating: 27,
  furnaceHeating: 25,
  powerThreshold: 62,
  minimumThrust: 0.56,
  maximumContactPenalty: 3,
  contactRearm: 0.5,
  penaltyRelease: 1,
  visualRelease: 5,
  pulsePeriod: 1.2,
  pulseMinimum: 0.65,
});
export const HELION_FLARE_TIMING = Object.freeze({
  period: 14,
  start: 3,
  end: 11,
  halfWidth: 8,
  excursion: 9,
  fade: 1.2,
});
export const HELION_ECLIPSE = Object.freeze({
  shelterEdge: -8,
  speed: 205,
  pitch: 360,
  opening: 206,
  slant: 5.25,
  toothEdge: 18,
  warning: 420,
});
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const cycle = (time, period, offset = 0) =>
  (((time + offset) % period) + period) % period;

// Broad, multi-second envelopes never depend on display quality or motion settings.
export function sampleHelionProminences(time = 0) {
  return [
    { id: 'crown', period: 26, offset: 4, rise: 8, hold: 12, fall: 20 },
    { id: 'ribbon', period: 33, offset: 19, rise: 10, hold: 15, fall: 26 },
  ].map(({ id, period, offset, rise, hold, fall }) => {
    const phase = cycle(time, period, offset);
    const strength =
      phase < rise
        ? smooth(phase / rise)
        : phase < hold
          ? 1
          : 1 - smooth((phase - hold) / (fall - hold));
    return { id, strength: 0.16 + 0.84 * strength, phase: phase / period };
  });
}

// Positive lateral is pilot-left. Keep every split and its receivers free of
// active fire. The whole right strip stays under the graphite eave at all times.
export function createHelionZones() {
  return [
    ['furnace-dawn', 'Dawn furnace', 'furnace', 800, 872],
    ['radiator-sweep', 'Radiator flare', 'flare', 950, 1190],
    ['cooling-radiator', 'Radiator cooling', 'cooling', 1200, 1520],
    ['radiator-shade', 'Radiator canopy', 'shelter', 1530, 2352],
    ['wall-shade', 'Shield rim', 'shelter', 3890, 4750],
    ['eclipse', 'Solar face', 'eclipse', 5460, 6060],
    ['cooling-umbrae', 'Solar cooling', 'cooling', 6061, 6401],
    ['umbrae-shade', 'Shield wall', 'shelter', 6680, 7640],
    ['prominence-shade', 'Prominence canopy', 'shelter', 8400, 9452],
    ['prominence-sweep', 'Prominence flare', 'flare', 9850, 10100, 6.3],
    ['furnace-coronal', 'Coronal furnace', 'furnace', 10620, 10710],
    ['afterglow-sweep', 'Afterglow flare', 'flare', 10800, 11080, 2.8],
    ['cooling-return', 'Return cooling', 'cooling', 11090, 11410],
    ['dock-shade', 'Dock shade', 'shelter', 11420, 11740],
  ].map(([id, label, kind, start, end, phase = 0]) => ({
    id,
    label,
    kind,
    start,
    end,
    phase,
    warning:
      kind === 'furnace' || kind === 'eclipse' || id === 'prominence-sweep',
    ...(kind === 'eclipse' && {
      furnaces: [
        [5530, 5580],
        [5730, 5790],
        [5940, 5990],
      ],
    }),
  }));
}

// The shutter projects a diagonal shadow onto the road. An opening spans
// more longitudinal metres than the slant across the exposed deck, so each
// row has at most one hot interval. The mesh and contact use those same edges.
export function sampleHelionFront(zone, time, width = 56) {
  const { shelterEdge, pitch, speed, opening, slant } = HELION_ECLIPSE;
  const edge = width / 2;
  if (zone.kind === 'eclipse') {
    const travel = cycle(time * speed, pitch, (zone.phase ?? 0) * speed);
    return {
      strength: 1,
      travel,
      band(s) {
        const advance = s - zone.start - travel - shelterEdge * slant;
        const tip = cycle(advance - opening / 2, pitch);
        // During the 17 m when the opening spans the full deck, collapse
        // onto the nearer endpoint. Only two zero-width rows ever join
        // across the wrap, so no spurious diagonal flame crosses the shade.
        if (tip > pitch - (opening - (edge - shelterEdge) * slant) / 2)
          return { min: shelterEdge, max: shelterEdge };
        const max = Math.min(edge, shelterEdge + tip / slant);
        const min = clamp(
          shelterEdge + (tip - (pitch - opening)) / slant,
          shelterEdge,
          max,
        );
        return { min, max };
      },
    };
  }
  let min = zone.kind === 'tooth' ? HELION_ECLIPSE.toothEdge : shelterEdge,
    max = edge,
    strength = 1;
  if (zone.kind === 'flare') {
    const { period, start, end, halfWidth, excursion, fade } =
      HELION_FLARE_TIMING;
    const phase = cycle(time, period, zone.phase);
    const center =
      excursion *
      (1 - Math.sin(((phase - start) / (end - start)) * Math.PI * 2));
    min = Math.max(shelterEdge, center - halfWidth);
    max = Math.min(edge, center + halfWidth);
    strength = Math.min(
      smooth((phase - start) / fade),
      smooth((end - phase) / fade),
    );
  } else if (zone.kind === 'cooling') min = -edge;
  const band = { min, max };
  return { strength, band: () => band };
}

export function sampleHelionThermal(
  track,
  distance,
  lateral,
  time,
  { airborne = false } = {},
) {
  const s = cycle(distance, track.length);
  const zone = (track.thermalZones ?? []).find(
    (entry) => s >= entry.start && s <= entry.end,
  );
  const result = {
    zone: zone?.id ?? null,
    exposure: 0,
    contactStrength: 0,
    cooling: HELION_HEAT_RULES.passiveCooling,
    sheltered: false,
    flareStrength: 0,
    laneCenter: 0,
    laneHalfWidth: 0,
    active: false,
  };
  const shelter = {
    sheltered: true,
    cooling: HELION_HEAT_RULES.shelteredCooling,
  };
  if (airborne || zone?.kind === 'shelter') return { ...result, ...shelter };
  if (!zone) return result;
  if (zone.kind === 'cooling') {
    return { ...result, cooling: HELION_HEAT_RULES.stripCooling };
  }
  const front = sampleHelionFront(zone, time, track.width);
  const { min, max } = front.band(s);
  const tooth =
    zone.furnaces?.some(([a, b]) => s >= a && s <= b) &&
    lateral > HELION_ECLIPSE.toothEdge;
  const furnace = zone.kind === 'furnace' || tooth;
  const burning =
    tooth || (front.strength > 0 && lateral > min && lateral <= max);
  const covered =
    lateral <= HELION_ECLIPSE.shelterEdge ||
    (zone.kind === 'eclipse' && !burning);
  const strength = burning ? front.strength : 0;
  return {
    ...result,
    ...(covered && shelter),
    ...(burning && { cooling: 0 }),
    exposure:
      strength *
      (furnace
        ? HELION_HEAT_RULES.furnaceHeating
        : HELION_HEAT_RULES.flareHeating),
    contactStrength: strength,
    laneCenter: (min + max) / 2,
    laneHalfWidth: Math.max(0, max - min) / 2,
    active: front.strength > 0 && (min < max || tooth),
    flareStrength: front.strength,
  };
}

export function integrateHelionHeat(heat, sample, dt) {
  return clamp(
    heat + (sample.exposure - sample.cooling) * dt,
    0,
    HELION_HEAT_RULES.maximum,
  );
}
export function helionThrustScale(heat) {
  return (
    1 -
    (1 - HELION_HEAT_RULES.minimumThrust) *
      clamp(
        (heat - HELION_HEAT_RULES.powerThreshold) /
          (100 - HELION_HEAT_RULES.powerThreshold),
      )
  );
}

// One simulation-time pulse drives power loss, hull effects and the viewport.
export function helionHeatPulse(time = 0) {
  return (
    HELION_HEAT_RULES.pulseMinimum +
    (1 - HELION_HEAT_RULES.pulseMinimum) *
      (0.5 +
        0.5 * Math.cos((time * Math.PI * 2) / HELION_HEAT_RULES.pulsePeriod))
  );
}
export function helionActiveThrustScale(heat, contactAge, time = 0) {
  const release = 1 - smooth(contactAge / HELION_HEAT_RULES.penaltyRelease);
  return 1 - (1 - helionThrustScale(heat)) * release * helionHeatPulse(time);
}

// Contact history belongs to the runtime, so even a cold, brief hit leaves a
// five-second tail. Presentation never advances timers or extends the penalty.
export function sampleHelionHeatFeedback(
  thermal = {},
  { time = thermal.heatTime ?? 0, reducedMotion = false } = {},
) {
  const contact = !thermal.sheltered && (thermal.exposure ?? 0) > 0;
  const age = contact
    ? 0
    : (thermal.contactAge ?? HELION_HEAT_RULES.visualRelease);
  const heat = clamp(
    contact ? (thermal.heat ?? 0) : (thermal.contactHeat ?? 0),
    0,
    100,
  );
  const envelope = Math.pow(
    1 - clamp(age / HELION_HEAT_RULES.visualRelease),
    0.75,
  );
  const pulse = reducedMotion ? 0.85 : helionHeatPulse(time);
  const cooling =
    thermal.sheltered || thermal.cooling === HELION_HEAT_RULES.stripCooling;
  return {
    contact,
    envelope,
    pulse,
    smoke: (0.85 + (heat / 100) * 0.15) * envelope * pulse,
    flame: (0.22 + (heat / 100) * 0.2) * Math.pow(envelope, 1.6) * pulse,
    severity: Math.max(0.75, heat / 100) * envelope * pulse,
    status: contact
      ? 'ON FIRE'
      : envelope > 0
        ? cooling
          ? 'COOLING'
          : 'SMOKING'
        : '',
  };
}
