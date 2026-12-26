import { actionLabel } from '../../input/bindings.js';
import { createActionHint } from '../../ui/action-hint.js';
import { panelCue, panelLead } from './panels.js';
import { hazardAtPanel, hazardRules } from './hazards.js';

const jade = '#64ffd6',
  pink = '#ff80bc',
  amber = '#ffbc52';

function lineHint(track, frame) {
  const { state, mode, motion, reviewing } = frame;
  const polarity = motion?.polarity;
  if (
    mode !== 'racing' ||
    reviewing ||
    !polarity ||
    polarity.shift ||
    state.speed <= 1 ||
    motion.mode !== 'magnetic'
  )
    return null;
  const { arcAt, draft, upper = false } = polarity;
  if (arcAt != null && state.time - arcAt < 0.68)
    return { phase: 'miss', detail: 'Arc contact', action: 'Speed lost' };

  const s = track.wrap(state.distance);
  for (const rule of hazardRules) {
    const gap = track.landmarks[rule.landmark] + rule.offset - s;
    if (gap < 0 || gap > 330) continue;
    const gate = hazardAtPanel(track, rule.panelId, state.distance);
    if (gate.upper === upper)
      return {
        phase: 'avoid',
        detail: 'Electric arc',
        action: gate.side > 0 ? 'Keep right' : 'Keep left',
        accent: amber,
      };
  }
  if (upper && s < track.landmarks.viaduct) {
    if (draft > 0)
      return {
        phase: 'draft',
        detail: 'Kowloon Express',
        action: 'Slipstream',
        progress: draft,
        accent: amber,
      };
    if (s < track.landmarks.cut + 120)
      return {
        phase: 'align',
        detail: 'Train slipstream',
        action: 'Follow gold',
        accent: amber,
      };
  }
  return null;
}

export function polarityHint(track, frame) {
  const cue = panelCue(track, frame);
  if (!cue) return lineHint(track, frame);
  const { panel, upper = false, ahead, held } = cue;
  const deck = upper ? 'floor' : 'ceiling';
  const accent = upper ? jade : pink;
  const key = actionLabel(
    frame.settings,
    frame.gamepad,
    'airbrake',
  ).toUpperCase();
  const gate = hazardAtPanel(track, panel.id, frame.state.distance);
  const progress =
    ahead > 0 ? 1 - ahead / panelLead : 1 + ahead / (panel.end - panel.start);

  // Keep a safe line quiet. A bright tap prompt means a clear route or
  // a draft is available. The other road is always reachable on the panel.
  if (gate && gate.upper !== upper)
    return {
      phase: 'clear',
      action: 'Stay on ' + (upper ? 'ceiling' : 'floor'),
      detail: (held ? 'Release ' : '') + key + ' · ' + deck + ' arc',
      accent: upper ? pink : jade,
      progress,
    };
  if (held)
    return {
      phase: 'rearm',
      action: 'Release ' + key,
      detail: panel.returnOnly ? 'Auto-return ahead' : 'Rearm transfer',
      accent,
    };
  const tap = ahead <= 0;
  if (gate)
    return {
      phase: tap ? 'tap' : 'prepare',
      action: (tap ? 'Tap ' : '') + key + ' for ' + deck,
      detail: (upper ? 'Ceiling' : 'Floor') + ' arc ahead',
      accent,
      progress,
    };
  if (panel.returnOnly)
    return {
      phase: tap ? 'tap' : 'prepare',
      action: tap ? 'Tap ' + key + ' or wait' : key + ' on panel',
      detail: tap ? 'Return to floor' : 'Auto-return ahead',
      accent,
      progress,
    };
  return {
    phase: tap ? 'tap' : 'prepare',
    action: tap ? 'Tap ' + key + ' now' : key + ' on panel',
    detail: 'Ceiling · Train draft',
    accent,
    progress,
  };
}

export function createNarrowsOverlay(context) {
  return createActionHint(context, polarityHint, 'banner');
}
