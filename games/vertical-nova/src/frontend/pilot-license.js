import { assetURL } from '../assets/url.js';
import { licenseMark, licenseTier } from '../progression/saga.js';
import { licenseBadgeImage } from '../progression/license-badge.js';
import { SPECIAL_MODES } from '../levels/access.js';
import { specialist, specialsOpen } from '../progression/specials.js';
import { getShip } from '../ships/catalog.js';
import { pilotPortrait } from '../ships/pilot-finishes.js';
import { escapeHTML as esc } from '../ui/html.js';
import { cupArt } from './cup-art.js';
import { createChampionAudio } from './champion-audio.js';
import { championConfetti } from './champion-confetti.js';
import './pilot-license.css';

const classes = {
  factory: ['Factory test', 'Asterion Orbital'],
  reserve: ['Reserve', 'Asterion Orbital'],
  independent: ['Independent', 'Glasswake Comet'],
  tour: ['World Tour', 'Cindercoil'],
  champion: ['World Champion', 'Apex Cup'],
};

// Fine interlocking lines under the type, like the print on the credential.
function engraving() {
  return `<svg viewBox="0 0 600 380" aria-hidden="true">${Array.from(
    { length: 24 },
    (_, i) =>
      `<path d="M160 ${300 + i} C320 ${410 - 5 * i} 420 ${150 + 8 * i} 620 ${290 - i * 2} M280 ${85 + i} C450 ${-65 + 9 * i} 420 ${200 - i * 8} 635 ${12 + i * 3}"/>`,
  ).join('')}</svg>`;
}

function specialistBadges(profile) {
  if (!specialsOpen(profile)) return '';
  const badges = SPECIAL_MODES.map(({ mode, label }) => {
    const earned = specialist(profile, mode);
    const name = label + ' Specialist · ' + (earned ? 'Earned' : 'Locked');
    return `<img data-specialist="${mode}" data-earned="${earned}"
      src="${assetURL('assets/menu/specials/' + mode + '.svg')}" alt="${name}" title="${name}">`;
  }).join('');
  return `<div class="license-specialists" role="group" aria-label="Specialist badges">${badges}</div>`;
}

export function licenseCard(profile, name, ship) {
  const mark = licenseMark(profile);
  const tier = licenseTier(profile);
  const [rank, issued] = classes[tier];
  const portrait = assetURL(pilotPortrait(profile.pilotStyle, ship));
  return `<section class="pilot-license" data-license="${mark}" data-license-tier="${tier}" aria-label="Pilot license, grade ${mark}">
    ${engraving()}
    <header>VERTICAL<span>//</span>NOVA<small>Pilot license</small></header>
    <strong>${mark}</strong>
    <img class="license-portrait" src="${portrait}" alt="">
    <dl><dt>Name</dt><dd class="license-name" style="--letters:${Math.max(9, Array.from(name).length)}">${esc(name)}</dd>
      <dt>Class</dt><dd>${rank}</dd>
      <dt>Issued at</dt><dd>${issued}</dd></dl>
    ${licenseBadgeImage(tier)}
    ${specialistBadges(profile)}
    <footer aria-hidden="true"><i>//</i><span></span></footer>
  </section>`;
}

function podium(trophy, ship, card) {
  const points = trophy ? ` · ${trophy.points} pts · ${trophy.difficulty}` : '';
  return `<img class="champion-sky" src="${assetURL('assets/menu/glasswake.webp')}" alt="">
    <div class="champion-layout">
      <section class="champion-copy">
        <div class="champion-series">Apex Cup${points}</div>
        <h1><span>World</span> <br><em>Champion</em></h1>
        <div class="champion-license">${card}</div>
      </section>
      <div class="champion-stage">
        <div class="champion-halo" aria-hidden="true"></div>
        <img class="champion-trophy" src="${cupArt('apex').trophy}" alt="Apex trophy">
        <div class="champion-ship"><img src="${assetURL('assets/menu/ships/' + ship + '.jpg')}" alt="${esc(getShip(ship).name)}"></div>
        <div class="champion-badge">${licenseBadgeImage('champion')}</div>
      </div>
    </div>`;
}

// Only dismissing the modal acknowledges the title. Replay restarts just
// the presentation, keeping the winning ship and the next award intact.
export function openPilotLicense({
  host,
  profile,
  name,
  shipId,
  trophy,
  ceremony = false,
  settings,
  onFanfare,
  label,
  signal,
  onClose,
}) {
  const ship = ceremony ? profile.championship.shipId : shipId;
  const card = licenseCard(profile, name, ship);
  const reduced =
    settings.reducedMotion ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'pilot-dialog' + (ceremony ? ' champion-dialog' : '');
  dialog.setAttribute(
    'aria-label',
    ceremony ? 'World Champion' : 'Pilot license',
  );
  dialog.dataset.motion = reduced ? 'off' : 'on';
  const dismiss = `<button type="button" autofocus>${esc(label)}</button>`;
  dialog.innerHTML = ceremony
    ? `${podium(trophy, ship, card)}
    <div class="champion-actions">${dismiss}
      <button type="button" data-celebrate>Replay</button>
    </div>`
    : card + dismiss;
  let preview, audio, confetti;
  function silence() {
    if (document.hidden) audio?.stop();
  }
  function dispose() {
    signal.removeEventListener('abort', dispose);
    document.removeEventListener('visibilitychange', silence);
    audio?.dispose();
    confetti?.dispose();
    preview?.dispose();
    dialog.remove();
  }
  function close() {
    if (!dialog.open || !dialog.isConnected) return;
    dialog.close();
    dispose();
    onClose();
  }
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.querySelector('[autofocus]').addEventListener('click', close);
  signal.addEventListener('abort', dispose, { once: true });
  host.append(dialog);
  dialog.showModal();
  if (ceremony) {
    const replay = dialog.querySelector('[data-celebrate]');
    audio = createChampionAudio(settings, onFanfare, (blocked) => {
      replay.textContent = blocked ? 'Play with sound' : 'Replay';
    });
    if (!reduced) confetti = championConfetti(dialog);
    replay.hidden = reduced && !audio;
    replay.addEventListener('click', () => {
      for (const animation of dialog.getAnimations({ subtree: true })) {
        animation.currentTime = 0;
        animation.play();
      }
      confetti?.burst();
      audio?.play();
    });
    document.addEventListener('visibilitychange', silence);
    confetti?.burst();
    if (!document.hidden) audio?.play();
    // Keep the matching ship still visible during the lazy studio load.
    void import('./ship-preview.js')
      .then(({ createShipPreview }) => {
        if (!dialog.open || !dialog.isConnected) return;
        preview = createShipPreview({
          presentation: true,
          autoRotate: !reduced,
        });
        dialog.querySelector('.champion-ship').append(preview.element);
        return preview.setShip(ship, {
          licenseTier: licenseTier(profile),
          appearance: profile.appearances?.[ship],
        });
      })
      .catch(() => preview?.dispose());
  }
}
