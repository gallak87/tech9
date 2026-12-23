import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cupView, cupWaitingView, cupLaunch } from './cup.js';
import { createCupStore, availableCups, cupDefinition } from '../race/cup.js';
import { cupCard, cupArt, cupHero, cupVictoryView } from './cup-art.js';
import { assetURL } from '../assets/url.js';
import { raceHudColors, RACE_OPPONENTS } from '../race/roster.js';
import { getShip } from '../ships/catalog.js';

function stateAt(
  position,
  { complete = false, finished = true, valid = true, cupId = 'founders' } = {},
) {
  const ids = RACE_OPPONENTS.map((row) => row.id);
  ids.splice(position - 1, 0, 'player');
  const store = createCupStore(() => ({ getItem: () => null, setItem() {} }));
  store.start(cupId, 'kestrel', 'easy');
  const events = complete ? cupDefinition(cupId).tracks.length : 1;
  for (let event = 0; event < events; event++) {
    store.finish({
      standings: ids.map((id, i) => ({
        id,
        finished: id !== 'player' || finished,
        valid: id !== 'player' || valid,
        totalTime: 100 + i,
      })),
    });
    if (event < events - 1) store.next();
  }
  return store.snapshot().state;
}
function resultAt(position, options = {}) {
  return cupView({
    state: stateAt(position, options),
    notice: options.notice ?? '',
    catalog: [],
    routes: [],
  });
}

function ranks(html) {
  const table = html.match(
    /<table class="cup-table cup-standings">(.*?)<\/table>/s,
  )[1];
  return [...table.matchAll(/<tr\b[^>]*><td>(\d+)<\/td>/g)].map((match) =>
    Number(match[1]),
  );
}
test('new cup difficulty controls describe the selected rival rules without adding a focus stop', () => {
  for (const [difficulty, description] of [
    ['easy', 'Rivals receive 50% of your stat upgrade bonuses.'],
    ['medium', 'Rivals receive 75% of your stat upgrade bonuses.'],
    ['hard', 'Rivals match your stat upgrade bonuses.'],
  ]) {
    const html = cupView({ catalog: [], routes: [], difficulty });
    assert.match(
      html,
      /<fieldset aria-describedby="cup-difficulty-description"><legend>Opponent difficulty<\/legend>/,
    );
    assert.ok(html.includes(description));
    assert.match(html, /id="cup-difficulty-description"/);
    assert.equal((html.match(/data-difficulty=/g) ?? []).length, 3);
    assert.doesNotMatch(
      html.match(/<p class="rival-difficulty-note".*?<\/p>/s)[0],
      /tabindex=|<button/,
    );
  }
  assert.doesNotMatch(resultAt(1), /rival-difficulty-note|data-difficulty=/);
});
test('the bonus cup enters the picker after collection completion and tracks its win', () => {
  const options = { catalog: [], routes: [], collection: {} };
  assert.doesNotMatch(cupView(options), /data-cup="encore"/);
  const unlocked = availableCups({ complete: true });
  const html = cupView({ ...options, cups: unlocked });
  assert.match(html, /class="cup-card is-bonus[^>]*data-cup="encore"/);
  assert.equal((html.match(/class="cup-bonus-badge"/g) ?? []).length, 1);
  assert.match(html, /Encore Cup, 3 races, not yet won/);
  assert.match(html, /Collection complete · 3 races/);
  assert.equal(
    cupArt('encore').trophy,
    assetURL('/assets/menu/cups/encore-trophy.webp'),
  );
  assert.notEqual(cupArt('encore').accent, cupArt('apex').accent);
  const won = { encore: { earnedAt: 1, points: 75, difficulty: 'hard' } };
  const encore = unlocked.at(-1);
  const earned = cupCard(encore, encore.id, won);
  assert.doesNotMatch(earned, /cup-bonus-badge/);
  assert.match(earned, /Encore Cup, 3 races, trophy earned/);
  assert.match(earned, /cup-earned-mark/);
});
test('Encore uses the same runtime trophy export in cards, hero and victory', () => {
  const encore = availableCups({ complete: true }).find(
    ({ id }) => id === 'encore',
  );
  const trophy = assetURL('/assets/menu/cups/encore-trophy.webp');
  const store = createCupStore(() => ({ getItem: () => null, setItem() {} }));
  store.start('encore', 'kestrel', 'easy');
  for (let event = 0; event < encore.tracks.length; event++) {
    store.finish({
      standings: ['player', ...RACE_OPPONENTS.map(({ id }) => id)].map(
        (id, index) => ({
          id,
          finished: true,
          valid: true,
          totalTime: 100 + index,
        }),
      ),
    });
    if (event < encore.tracks.length - 1) store.next();
  }
  for (const [surface, html] of [
    ['card', cupCard(encore, encore.id, {})],
    ['hero', cupHero(encore, encore.name, {})],
    ['victory', cupVictoryView(store.snapshot().state)],
  ])
    assert.ok(
      html.includes(`src="${trophy}"`),
      `${surface} uses the canonical raster icon`,
    );
  assert.match(cupArt('encore').background, /^data:image\/svg\+xml,/);
});

for (const [cupId, mode] of [
  ['founders', 'Freestyle'],
  ['frontier', 'Eliminator'],
  ['horizon', 'Interceptor'],
]) {
  test(`${cupId} setup and championship award explain the ${mode} unlock`, () => {
    const cup = cupDefinition(cupId);
    const card = cupCard(cup, cupId, {});
    assert.match(card, new RegExp(`class="cup-card-unlock">Unlocks ${mode}`));
    assert.match(card, new RegExp(`aria-label="[^"]*, Unlocks ${mode}"`));
    assert.match(card, /<button[^>]*data-cup=/);
    const setup = cupView({ cupId, catalog: [], routes: [] });
    assert.match(setup, new RegExp(`class="cup-mode-unlock">Unlocks ${mode}`));
    const collection = { [cupId]: { earnedAt: 1 } };
    assert.match(
      cupHero(cup, cup.name, collection),
      new RegExp(`class="cup-mode-unlock">${mode} unlocked`),
    );
    const state = stateAt(1, { cupId, complete: true });
    for (const fresh of [true, false]) {
      const victory = cupVictoryView(state, { fresh });
      assert.match(
        victory,
        new RegExp(`class="cup-victory-unlock">${mode} unlocked`),
      );
      assert.match(victory, /data-action="cup-standings"/);
      assert.match(victory, /data-action="cup-hub"/);
    }
  });
}

test('Demo uses Founders artwork and unknown cups have no fallback', () => {
  assert.deepEqual(cupArt('demo'), cupArt('founders'));
  assert.throws(() => cupArt('unknown'), /Unknown cup art/);
});

for (const cup of availableCups())
  test(`${cup.id} carries its artwork from selection through a championship win`, () => {
    const cupId = cup.id;
    const state = stateAt(1, { cupId, complete: true });
    const cups = { [cupId]: { earnedAt: 1 } };
    const art = cupArt(cupId);
    assert.equal(
      art.trophy,
      assetURL(`/assets/menu/cups/${cupId}-trophy.webp`),
    );
    assert.equal(
      art.background,
      assetURL(`/assets/menu/cups/${cupId}-background.webp`),
    );
    for (const view of [
      cupCard(cup, cupId, {}),
      cupHero(cup, cup.name, cups),
      cupVictoryView(state, { fresh: true }),
    ]) {
      assert.ok(view.includes(art.trophy));
      assert.ok(view.includes(art.background));
      assert.ok(view.includes(art.accent));
      assert.doesNotMatch(view, /cup-bonus-badge/);
      if (['high-stakes', 'velocity', 'apex'].includes(cupId))
        assert.doesNotMatch(view, /cup-victory-unlock/);
    }
  });
test('High Stakes, Apex and Encore presentation does not promise another event mode', () => {
  for (const cupId of ['high-stakes', 'apex', 'encore']) {
    const cup = cupDefinition(cupId);
    assert.doesNotMatch(cupCard(cup, cupId, {}), /cup-card-unlock/);
    assert.doesNotMatch(cupHero(cup, cup.name, {}), /cup-mode-unlock/);
  }
});
for (const [position, expected] of [
  [1, [1, 2, 3]],
  [2, [1, 2, 3, 4]],
  [5, [3, 4, 5, 6, 7]],
  [9, [7, 8, 9, 10]],
  [10, [8, 9, 10]],
]) {
  test(`intermediate standings retain real ranks around position ${position}`, () => {
    assert.deepEqual(ranks(resultAt(position)), expected);
  });
}
test('final standings include the complete field', () => {
  const state = stateAt(5, { complete: true });
  const html = cupView({ state, catalog: [], routes: [], shipId: 'shrike' });
  assert.deepEqual(ranks(html), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const standings = html.split('<details class="cup-race-details">')[0];
  const colors = raceHudColors(getShip(state.shipId).liveryAccent);
  for (const [id, color] of Object.entries(colors))
    assert.ok(
      standings.includes(`data-racer="${id}" style="--racer-color:${color}"`),
    );
  assert.match(html, /Final cup standings/);
  assert.doesNotMatch(html, /Next grid:/);
  assert.match(html, /data-action="cup-hub"[^>]*>Choose another cup/);
  assert.doesNotMatch(
    html,
    /data-action="cup-(?:abandon|retry|restart|confirm)"/,
  );
});
test('cup results keep the next race primary until the championship is complete', () => {
  for (const { id: cupId } of availableCups({ complete: true })) {
    for (const complete of [false, true]) {
      for (const valid of [false, true]) {
        const state = stateAt(5, { cupId, complete, valid });
        const html = cupView({ state, catalog: [], routes: [] });
        const action = complete ? 'cup-hub' : 'cup-next';
        assert.deepEqual(
          [
            ...html.matchAll(/<button data-action="([^"]+)" class="primary">/g),
          ].map((match) => match[1]),
          [action],
          `${cupId}: ${complete ? 'completed' : 'intermediate'} results`,
        );
        assert.equal(cupLaunch(state, cupId).action, action);
        if (!complete) {
          assert.match(html, /data-action="cup-retry" class="">Retry race/);
          assert.ok(
            html.indexOf('data-action="cup-next"') <
              html.indexOf('data-action="cup-retry"'),
          );
        }
      }
    }
  }
});
test('waiting for cup classification offers a return to Cups before a secondary retry', () => {
  for (const playerValid of [false, true]) {
    const html = cupWaitingView({
      playerValid,
      playerTotalTime: 120,
      courseFormat: 'circuit',
      standings: [
        {
          id: 'player',
          position: 1,
          finished: true,
          valid: playerValid,
          totalTime: 120,
        },
      ],
    });
    assert.match(
      html,
      /<div class="front-actions"><button data-action="cup-hub" class="primary">Back to Cups<\/button>/,
    );
    assert.match(html, /role="status">Finalizing race standings…<\/p>/);
    assert.match(html, /Race finished\./);
    assert.match(html, /<span>1<\/span><b>YOU<\/b><span>2:00\.000<\/span>/);
    assert.match(html, /data-action="cup-retry" class="">Retry this race/);
    assert.doesNotMatch(html, /data-action="cup-next"/);
  }
});
test('results explain the earned next grid instead of promising pole after a win', () => {
  assert.match(resultAt(1), /Next grid: P03 \/ 10/);
  assert.match(resultAt(5), /Next grid: P10 \/ 10/);
  assert.match(resultAt(1, { valid: false }), /Next grid: P03 \/ 10/);
});
test('a flagged lap still shows the earned place, time and points', () => {
  const html = resultAt(1, { valid: false });
  assert.deepEqual(ranks(html), [1, 2, 3]);
  assert.match(html, /<span class="cup-place-prefix">P<\/span>01<\/dd>/);
  assert.match(html, /<dd>\+25<\/dd>/);
  assert.match(html, /<dd class="cup-personal-time">1:40\.000<\/dd>/);
  assert.doesNotMatch(html, /invalid|unranked/i);
});
test('DNFs stay visible with zero points and storage warnings survive the compact view', () => {
  const html = resultAt(1, {
    finished: false,
    valid: false,
    notice: 'Could not save <progress>.',
  });
  assert.deepEqual(ranks(html), [8, 9, 10]);
  assert.match(html, /<dd>DNF<\/dd>/);
  assert.match(html, /<dd>\+0<\/dd>/);
  assert.match(html, /role="status">Could not save &lt;progress&gt;\.<\/p>/);
});
test('waiting classification keeps rival names as text', () => {
  const html = cupWaitingView({
    playerValid: true,
    playerTotalTime: 120,
    courseFormat: 'circuit',
    standings: [
      {
        id: 'player',
        position: 1,
        finished: true,
        valid: true,
        totalTime: 120,
      },
      { id: 'rook', name: `Rook & <"Nova"> 'II'`, finished: false },
    ],
  });
  assert.ok(
    html.includes('<b>Rook &amp; &lt;&quot;Nova&quot;&gt; &#39;II&#39;</b>'),
  );
  assert.doesNotMatch(html, /<"Nova">/);
  assert.match(html, /ON TRACK/);
});

test('Apex shows the chosen hull, pilot, rewards and all five rounds before launch', () => {
  const cup = cupDefinition('apex');
  const hero = (title) =>
    cupHero(cup, title, {}, '<mark>Lance</mark>', {
      shipId: 'needle',
      pilotStyle: 'flux',
    });
  const html = cupView({
    cupId: cup.id,
    catalog: [],
    routes: [],
    menu: { hero, eventArt: (id) => `<img src="${id}.webp">` },
  });
  assert.match(html, /data-apex="start"/);
  assert.match(html, /menu\/pilots\/flux-needle\.webp/);
  assert.match(html, /menu\/ships\/needle\.jpg/);
  assert.match(html, /Needle · Flux helmet/);
  assert.match(html, /<mark>Lance<\/mark>/);
  assert.match(html, /Starting grid: P10 \/ 10/);
  assert.deepEqual(
    [
      ...html.matchAll(/<span class="cup-event-art"><img src="(.*?)\.webp">/g),
    ].map((match) => match[1]),
    cup.tracks,
  );
  assert.doesNotMatch(
    cupHero(cupDefinition('founders'), 'Founders Cup', {}, '', {
      shipId: 'needle',
      pilotStyle: 'flux',
    }),
    /apex-crew/,
  );
});

test('intermediate points compare the player to the best rival, even outside the nearby standings', () => {
  assert.match(resultAt(1), /7 points ahead of Rook/);
  assert.match(resultAt(10), /24 points behind Rook/);
  assert.match(resultAt(4, { finished: false }), /25 points behind Rook/);
  assert.doesNotMatch(resultAt(1, { complete: true }), /cup-points-gap/);
});

test('Apex shows the Glasswake finale from round four results through saved setup', () => {
  const cup = cupDefinition('apex');
  const first = stateAt(1, { cupId: cup.id });
  const second = stateAt(2, { cupId: cup.id });
  const state = {
    ...first,
    eventIndex: 3,
    results: [
      ...first.results,
      ...second.results,
      ...structuredClone(first.results),
      ...structuredClone(second.results),
    ],
  };
  const options = { state, catalog: [], routes: [] };
  const results = cupView(options);
  assert.match(results, /Tied for the lead with Rook/);
  assert.match(results, /P2 · \+18 pts/);
  assert.match(results, /<h1 tabindex="-1">colossus<\/h1>/);
  assert.match(results, /Circuit · 2 laps · Final round/);
  assert.match(results, /data-action="cup-next" class="primary"/);
  const menu = {
    hero: (title) =>
      cupHero(cup, title, {}, '', {
        state,
        shipId: 'needle',
        pilotStyle: 'solar',
      }),
    eventArt: (id) => id,
  };
  for (const phase of ['results', 'racing']) {
    state.phase = phase;
    state.eventIndex = phase === 'results' ? 3 : 4;
    assert.equal(cupLaunch(state, 'apex').label, 'Start final race →');
    const html = cupView({ ...options, menu });
    if (phase === 'results') {
      assert.match(html, /Retry race 4/);
    } else {
      for (const layout of [menu, null]) {
        const setup = { ...options, menu: layout };
        assert.doesNotMatch(cupView(setup), /data-action="cup-retry"/);
        assert.match(cupView({ ...setup, live: true }), /Retry race 5/);
      }
      assert.equal(cupLaunch(state, 'apex', true).label, 'Resume final race →');
    }
    assert.match(html, /data-apex="final"/);
    const overview = cupView({ ...options, menu: { ...menu, overview: true } });
    assert.match(overview, /<strong>glasswake<\/strong>/);
    assert.match(overview, /Tied for the lead with Rook/);
    assert.doesNotMatch(overview, /<button/);
    assert.match(html, /menu\/glasswake\.webp/);
    assert.match(html, /FINAL ROUND/);
    assert.match(html, /menu\/pilots\/solar-kestrel\.webp/);
    assert.match(html, /aria-current="step">\s*<span>05<\/span>/);
    assert.match(html, /P2 · \+18 pts/);
    assert.match(html, /Tied for the lead with Rook/);
  }
  // Same wins and points, but one millisecond slower on aggregate.
  state.results[0].find((row) => row.id === 'player').timeMs++;
  assert.match(
    cupView({ ...options, menu }),
    /Level on points with Rook · P2 on tiebreak/,
  );
});
