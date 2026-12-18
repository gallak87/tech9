// Start the sound and the key cue with the advance chevrons on the road.
export const panelLead = 125;

export function panelCue(track, { mode, reviewing, state, motion }) {
  const polarity = motion?.polarity;
  if (
    mode !== 'racing' ||
    reviewing ||
    state.speed <= 1 ||
    motion?.mode !== 'magnetic' ||
    !polarity ||
    polarity.shift
  )
    return null;

  const s = track.wrap(state.distance);
  const panel = track.panels.find(
    (p) =>
      (!p.returnOnly || polarity.upper) &&
      p.id !== polarity.last &&
      s >= p.start - panelLead &&
      s <= p.end,
  );
  return panel
    ? {
        panel,
        ahead: panel.start - s,
        upper: polarity.upper,
        held: polarity.held,
      }
    : null;
}
