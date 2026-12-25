import { TUNING_KEYS, TUNING_LIMIT } from '../ships/tuning.js';
import { getShip } from '../ships/catalog.js';
import { performanceRows } from '../progression/view.js';
import './garage-tuning.css';

const axes = {
  power: { name: 'Power', low: 'Acceleration', high: 'Top speed' },
  grip: { name: 'Turn', low: 'Stability', high: 'Rotation' },
  boost: { name: 'Boost', low: 'Intensity', high: 'Duration' },
  airbrake: { name: 'Airbrake', low: 'Progressive', high: 'Aggressive' },
  air: { name: 'Flight', low: 'Steady', high: 'Agile' },
};
const radius = 58,
  step = 11;
const distance = (value) => radius + step * value;
const spokes = TUNING_KEYS.map((key, i) => {
  const angle = (360 / TUNING_KEYS.length) * i;
  const radians = (angle * Math.PI) / 180;
  return { key, angle, x: Math.sin(radians), y: -Math.cos(radians) };
});
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function dial() {
  const ticks = Array.from({ length: TUNING_LIMIT * 2 + 1 }, (_, i) => {
    const value = i - TUNING_LIMIT,
      r = -distance(value);
    const w = value === 0 ? 5 : 2.5;
    return `M-${w} ${r}H${w}`;
  }).join('');
  return `<svg class="tune-dial" viewBox="-180 -119 360 238" aria-hidden="true">
    <circle r="98" fill="#0c0d10" stroke="#ffffff25"/>
    <polygon fill="#ed322c36" stroke="#ff554f" stroke-width="1.8"/>
    <path d="M-4 0H4M0 -4V4" stroke="#fff9"/>
    ${spokes
      .map(
        ({ key, angle, x, y }) =>
          `<g data-spoke="${key}">
        <g transform="rotate(${angle})">
          <path d="M0 -14V-91" stroke="currentColor" opacity=".4"/>
          <path d="${ticks}" stroke="currentColor" stroke-width="1.5"/>
          <circle class="tune-knob" r="5"/>
          <path d="M0 -15V-99" stroke="transparent" stroke-width="30"/>
        </g>
        <text x="${x * 113}" y="${y * 110 + 5}" text-anchor="${x === 0 ? 'middle' : x > 0 ? 'start' : 'end'}">${axes[key].name} <tspan/></text>
      </g>`,
      )
      .join('')}
  </svg>`;
}

export function tuningPanel(craft, raceRule) {
  return `<section class="garage-tuning" data-tuning-ship="${craft.id}" aria-label="Ship tuning">
    <div class="garage-heading"><h2>${craft.name} tuning</h2><button type="button" data-reset-tuning>Reset defaults</button></div>
    ${dial()}
    ${TUNING_KEYS.map((key) => {
      const { name, low, high } = axes[key];
      return `<label class="tune-row"><span>${low}</span>
        <input type="range" min="-${TUNING_LIMIT}" max="${TUNING_LIMIT}" step="1" data-tune="${key}" aria-label="${name}, ${low} to ${high}" data-controller-keyboard="ArrowUp ArrowDown">
        <span>${high}</span></label>`;
    }).join('')}
    <p>${raceRule ? raceRule + '.' : 'Applies next race. Time Trials stay stock.'}</p>
  </section>`;
}

export function mountTuning(shell, store, onChange) {
  const panel = shell.querySelector('.garage-tuning');
  if (!panel) return;
  const id = panel.dataset.tuningShip;
  const svg = panel.querySelector('svg');
  const controls = spokes.map((axis) => ({
    ...axis,
    group: svg.querySelector(`[data-spoke="${axis.key}"]`),
    input: panel.querySelector(`[data-tune="${axis.key}"]`),
  }));
  let active = controls[0];
  const ship = getShip(id);
  const profile = store.snapshot().state;
  let values = profile.tuning[id] ?? {};
  const meters = new Map(
    [...shell.querySelectorAll('.garage-performance [data-stat]')].map(
      (row) => [row.dataset.stat, row],
    ),
  );

  // Patch the endpoints in place. The stock and fleet bands stay fixed while
  // the same dial, pointer capture and controller focus survive every notch.
  function updateMeters() {
    const changes = [];
    for (const stat of performanceRows(ship, profile, { tuning: values })) {
      if (!stat.axis) continue;
      const row = meters.get(stat.id);
      const related = active?.key === stat.axis;
      row.classList.toggle('is-tuning', related);
      if (related) changes.push(stat.label);
      const meter = row.querySelector('[role="meter"]');
      if (meter.getAttribute('aria-valuetext') === stat.label) continue;
      row.querySelector('.stat-total').textContent = stat.total;
      row.querySelector('.tune-value').textContent = stat.delta;
      const marker = row.querySelector('.stat-tuning');
      marker.className = 'stat-tuning ' + stat.direction;
      marker.style.left = stat.left;
      marker.style.width = stat.width;
      meter.setAttribute('aria-valuenow', stat.total);
      meter.setAttribute('aria-valuemax', stat.max);
      meter.setAttribute('aria-label', stat.label);
      meter.setAttribute('aria-valuetext', stat.label);
    }
    if (active)
      active.input.setAttribute(
        'aria-valuetext',
        [active.input.getAttribute('aria-valuetext'), ...changes].join('. '),
      );
  }

  function draw() {
    const points = controls.map((axis) => {
      const { key, group, input, x, y } = axis;
      const value = values[key] ?? 0;
      const r = distance(value);
      group.classList.toggle('active', active === axis);
      group.querySelector('circle').setAttribute('cy', -r);
      group.querySelector('tspan').textContent = signed(value);
      input.parentElement.classList.toggle('active', active === axis);
      input.value = value;
      input.setAttribute(
        'aria-valuetext',
        value
          ? `${Math.abs(value)} toward ${value > 0 ? axes[key].high : axes[key].low}`
          : 'Factory',
      );
      return `${x * r},${y * r}`;
    });
    svg.querySelector('polygon').setAttribute('points', points.join(' '));
    updateMeters();
  }
  function save(next) {
    if (store.setTuning(id, next)) {
      values = next;
      onChange();
    }
    draw();
  }
  function setNotch(axis, value) {
    if ((values[axis.key] ?? 0) === value) return;
    active = axis;
    save({ ...values, [axis.key]: value });
  }
  for (const axis of controls) {
    axis.input.addEventListener('focus', () => {
      active = axis;
      draw();
    });
    axis.input.addEventListener('input', () =>
      setNotch(axis, Number(axis.input.value)),
    );
  }
  panel.querySelector('[data-reset-tuning]').addEventListener('click', () => {
    active = controls[0];
    save({});
  });

  // Project onto the grabbed spoke so drifting sideways never changes axes.
  let drag;
  function move(event) {
    if (drag?.pointer !== event.pointerId) return;
    const { axis } = drag;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    const notch = Math.round((x * axis.x + y * axis.y - radius) / step);
    setNotch(axis, Math.min(TUNING_LIMIT, Math.max(-TUNING_LIMIT, notch)));
  }
  svg.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return;
    const axis = controls.find(({ group }) => group.contains(event.target));
    if (!axis) return;
    event.preventDefault();
    axis.input.focus({ preventScroll: true });
    if (event.target.closest('text')) return;
    drag = { pointer: event.pointerId, axis };
    svg.setPointerCapture(event.pointerId);
    move(event);
  });
  svg.addEventListener('pointermove', move);
  svg.addEventListener('lostpointercapture', () => {
    drag = null;
  });
  draw();
}
