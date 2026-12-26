import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignPreview } from '../progression/campaign-preview.js';
import { createProfileStore } from '../progression/profile.js';
import { createCupStore, cupDefinition } from '../race/cup.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  SAGA,
  licenseName,
} from '../progression/saga.js';
import { campaignChapter, sagaDebrief, sagaView } from './saga.js';
import { COURSE_IDS, SPECIAL_MODES } from '../levels/access.js';

function career(stage) {
  const memory = campaignPreview(stage);
  const store = createProfileStore(() => memory);
  const profile = () => store.snapshot().state;
  const finish = (event, place = 4) => {
    const before = profile();
    store.completeEvent(event.id, place);
    return sagaDebrief(event, before, profile(), place);
  };
  return { store, profile, finish, memory };
}

test('Vesper replays show the same newly earned Injector as Jackpot', () => {
  const { profile, finish } = career(2);
  const brief = (trial) =>
    sagaView({
      profile: profile(),
      chapter: 'trials',
      preview: trial,
      awards: {},
      catalog: OPENING.map((event) => ({ id: event.track, name: event.name })),
      shipId: 'shrike',
      hasShip: true,
      difficulty: 'hard',
      binding: (key) => key,
    }).content;
  finish(OPENING[1]);
  assert.match(brief(1), /No equipment fitted/);
  finish(OPENING[2], 9);
  const replay = brief(2);
  assert.match(replay, /Replay heat/);
  for (const entry of [replay, brief(3)])
    assert.match(entry, /data-hint="equipment1">[^<]*<\/b>Reserve Injector/);
});

test('Cindercoil promotes Independent pilots to World Tour and awards the first podium once', () => {
  const { profile, finish } = career(3);
  const trial = OPENING.at(-1);
  const { content } = sagaView({
    profile: profile(),
    awards: {},
    catalog: [{ id: trial.track, name: 'Cindercoil' }],
    shipId: 'shrike',
    hasShip: true,
    difficulty: 'easy',
    binding: (key) => key,
  });
  assert.match(content, /Independent +\/ +Cindercoil/);
  assert.doesNotMatch(content, /World Tour/);
  assert.match(content, /First podium · \+2 race points/);
  const result = finish(trial, 3);
  assert.match(result, /saga-promotion" data-license-tier="tour"/);
  assert.match(result, /First podium · \+2 race points/);
  assert.doesNotMatch(finish(trial, 1), /First podium|saga-promotion/);
});

test('invitations and contracts announce the next unlock without reissuing the Tour badge', () => {
  const { store, profile, finish } = career(4);
  const results = INVITATIONS.map((branch) => {
    store.acceptInvitation(branch.id);
    finish(branch.events[0]);
    return finish(branch.events[1]);
  });
  assert.match(results[1], /Factory contracts are open/);
  assert.doesNotMatch(results[2], /contracts are open/);
  assert.doesNotMatch(results.join(''), /saga-promotion/);
  assert.equal(licenseName(profile()), 'World Tour');
  assert.doesNotMatch(finish(CONTRACTS[1]), /Apex Cup|saga-promotion/);
  const last = finish(CONTRACTS[0]);
  assert.match(last, /Apex Cup/);
  assert.doesNotMatch(last, /saga-promotion/);
  assert.equal(licenseName(profile()), 'World Tour');
  assert.doesNotMatch(finish(CONTRACTS[0], 1), /Apex Cup|saga-promotion/);
});

test('an earlier Apex win promotes the pilot immediately on the last contract', () => {
  const { store, finish } = career(5);
  store.recordCup('apex', 'shrike');
  finish(CONTRACTS[0]);
  const result = finish(CONTRACTS[1]);
  assert.match(result, /saga-promotion" data-license-tier="champion"/);
  assert.doesNotMatch(result, /Enter the Apex Cup/);
});

test('World Tour pairs its maps above one race brief and reveals the factory ships together', () => {
  const { profile, store, finish } = career(3);
  const view = (chapter, selected) =>
    sagaView({
      profile: profile(),
      tab: 'story',
      chapter,
      preview: selected ? SAGA.indexOf(selected) : null,
      awards: {},
      catalog: SAGA.map((event) => ({ id: event.track, name: event.name })),
      shipId: 'shrike',
      hasShip: true,
      difficulty: 'easy',
      binding: (key) => key,
    });
  const pilot = view();
  assert.match(pilot.header, /Road to Apex/);
  assert.match(pilot.content, /Pilot Trials/);
  assert.doesNotMatch(
    pilot.content,
    /data-chapter="tour"|data-invitation|Factory contracts|data-chapter="apex"/,
  );
  finish(OPENING.at(-1));
  assert.match(view().content, /data-chapter="tour" aria-expanded="true"/);
  assert.equal(view().content.match(/data-invitation=/g).length, 3);
  assert.match(view().content, /0 \/ 2 <span>invitations/);
  assert.match(view().content, /Finish any two invitations/);
  assert.match(view().content, /<h2>Shatterline<\/h2>/);
  for (const branch of INVITATIONS.slice(0, 2)) {
    const opened = view('tour', branch.events[0]).content;
    assert.equal(opened.match(/data-invitation=/g).length, 3);
    assert.equal(opened.match(/data-beat=/g).length, 6);
    assert.equal(opened.match(/class="saga-brief"/g).length, 1);
    assert.doesNotMatch(opened, /<details|data-action="saga-tour"/);
    assert.match(opened, /saga-accept/);
    assert.doesNotMatch(opened, /Factory contracts|data-chapter="apex"/);
    const locked = view('tour', branch.events[1]).content;
    assert.match(locked, /saga-current/);
    assert.doesNotMatch(locked, /saga-accept|saga-play/);
    store.acceptInvitation(branch.id);
    finish(branch.events[0]);
    assert.ok(
      view().content.includes('<h2>' + branch.events[1].name + '</h2>'),
    );
    finish(branch.events[1]);
  }
  const qualified = view().content;
  assert.equal(qualified.match(/data-beat=/g).length, 8);
  assert.equal(qualified.match(/class="tour-pair"/g).length, 4);
  assert.match(qualified, /<small>Needle<\/small>/);
  assert.match(qualified, /<small>Kestrel<\/small>/);
  assert.match(qualified, /<h2>Needle contract<\/h2>/);
  assert.ok(
    qualified.indexOf('saga-brief') > qualified.lastIndexOf('data-beat='),
  );
  assert.match(qualified, /Factory contracts/);
  assert.match(qualified, /4 \/ 6 <span>required races/);
  assert.match(qualified, /Optional/);
  assert.doesNotMatch(qualified, /data-chapter="apex"/);
  finish(CONTRACTS[1]);
  assert.doesNotMatch(view().content, /data-chapter="apex"/);
  finish(CONTRACTS[0]);
  assert.equal(campaignChapter(profile(), null, null), 'apex');
  const replay = view('trials', OPENING[1]).content;
  assert.match(replay, /First Heat/);
  assert.match(replay, /Replay heat/);
  assert.equal(replay.match(/data-beat=/g).length, 7);
  assert.match(replay, /data-chapter="apex" aria-expanded="false"/);
  assert.doesNotMatch(replay, /data-invitation=/);
});

test('Campaign launches only the first unscored Apex round and shows its actual race state', () => {
  const { profile, memory } = career(7);
  const savedCup = createCupStore(() => memory).snapshot().state;
  const view = (extra) =>
    sagaView({
      profile: profile(),
      tab: 'story',
      awards: {},
      catalog: cupDefinition('apex').tracks.map((id) => ({ id, name: id })),
      shipId: 'shrike',
      hasShip: true,
      difficulty: 'easy',
      savedCup,
      ...extra,
    });
  const { header, content } = view();
  assert.match(header, /Medium opponents/);
  assert.match(
    content,
    /Round 5 \/ 5 · glasswake · Joint P1 · 86 pts · Kestrel/,
  );
  assert.equal(content.match(/data-apex-round=/g).length, 5);
  const cues = {
    helion: /sunshield/i,
    worldspire: /Hollow Mountain/i,
    umbra: /gravity/i,
    colossus: /presses/i,
    glasswake: /currents/i,
  };
  for (const [apexRound, track] of cupDefinition('apex').tracks.entries()) {
    const round = view({ apexRound }).content;
    assert.match(round, cues[track], track);
  }
  assert.match(
    content,
    /data-apex-round="4" aria-pressed="true" aria-current="step"/,
  );
  assert.match(content, /7 \/ 7 <span>✓ Complete/);
  assert.match(content, /6 \/ 6 <span>✓ Complete/);
  const earlier = view({ apexRound: 0 }).content;
  assert.match(earlier, /Round 1 \/ 5 · helion · P1 · \+25 pts/);
  assert.match(earlier, /Start round 5/);
  assert.match(
    view({ apexRound: 1, cupPaused: true }).content,
    /Resume round 5/,
  );
  assert.match(
    view({
      apexRound: 2,
      savedCup: null,
      awards: { apex: { points: 111, difficulty: 'medium' } },
    }).content,
    /Replay from round 1/,
  );
  assert.match(content, /Start final race/);
  assert.match(view({ cupPaused: true }).content, /Resume final race/);
  assert.match(view({ cupFinishing: true }).content, /View race finish/);
  const blocked = view({
    savedCup: { ...savedCup, cupId: 'founders', results: [], eventIndex: 0 },
  });
  assert.match(blocked.content, /Manage saved cup/);
  assert.doesNotMatch(blocked.content, /Start cup|Start final race/);
});

async function specialsView(run) {
  const catalog = await Promise.all(
    COURSE_IDS.map(
      async (id) => (await import(`../levels/${id}/metadata.js`)).default,
    ),
  );
  return (specialId, extra = {}) =>
    sagaView({
      profile: run.profile(),
      tab: 'story',
      chapter: 'specials',
      awards: {},
      catalog,
      specialId,
      shipId: 'kestrel',
      hasShip: true,
      difficulty: 'medium',
      binding: (key) => key,
      ...extra,
    });
}

test('Specials follows a completed Apex run and previews three independent sequences above one brief', async () => {
  const run = career(6);
  assert.equal(campaignChapter(run.profile(), null, 'specials'), 'apex');
  run.store.finishApex();
  assert.equal(campaignChapter(run.profile(), null, null), 'apex');
  assert.equal(licenseName(run.profile()), 'World Tour');
  const view = await specialsView(run);
  const { specialId, content, header } = view();
  assert.equal(specialId, 'zephyr-skywell');
  assert.match(content, /data-chapter="specials" aria-expanded="true"/);
  assert.match(content, /Finished <span>· Win for title/);
  assert.match(content, /<small>04<\/small><strong>Specials<\/strong>/);
  assert.match(content, /0 \/ 9 <span>races/);
  assert.equal(content.match(/data-special-mode=/g).length, 3);
  assert.equal(content.match(/class="gallery-heat" data-special=/g).length, 9);
  assert.equal(content.match(/Locked preview/g).length, 6);
  assert.equal(content.match(/class="saga-brief"/g).length, 1);
  assert.ok(
    content.indexOf('saga-brief') > content.lastIndexOf('data-special='),
  );
  assert.match(content, /Stock ship/);
  assert.doesNotMatch(header, /data-difficulty=/);
  for (const { levelIds } of SPECIAL_MODES) {
    const [first, second, third] = levelIds;
    assert.match(view(first).content, /data-action="saga-special"/);
    const locked = view(third).content;
    assert.doesNotMatch(locked, /data-action="saga-special"/);
    assert.ok(locked.includes(`class="primary" data-special="${first}"`));
    run.store.recordSpecial(first, 1);
    assert.match(view(second).content, /data-action="saga-special"/);
    assert.ok(
      view(third).content.includes(`class="primary" data-special="${second}"`),
    );
  }
  assert.equal(view().specialId, 'freestyle-oriel');
  assert.equal(licenseName(run.profile()), 'World Tour');
});

test('Specials displays the mode kit, paused ship, records and earned helmet independently of the title', async () => {
  const run = career(9);
  const view = await specialsView(run);
  const elim = 'eliminator-glasswake';
  const paused = view(null, {
    pausedSpecial: elim,
    resumeSnapshot: {
      competition: { difficulty: 'hard' },
      ship: { id: 'needle' },
      vehicle: { equipment: ['jump'] },
    },
  });
  assert.equal(paused.specialId, elim);
  assert.match(paused.header, /Hard opponents/);
  assert.match(paused.content, /Needle[\s\S]*Jump Drive[\s\S]*Resume/);
  run.store.recordSpecial(elim, 4);
  assert.match(view(elim).content, /Best finish · P4/);
  assert.match(
    view('eliminator-saffron').content,
    /Win Glasswake Fracture first/,
  );
  for (const { mode, levelIds } of SPECIAL_MODES)
    for (const id of levelIds)
      run.store.recordSpecial(
        id,
        { freestyle: 0, eliminator: 1, interceptor: 66.501 }[mode],
      );
  const { header, content } = view('interceptor');
  assert.match(header, /Encounter difficulty/);
  assert.match(content, /Stop Goliath/);
  assert.match(content, /Lance[\s\S]*Reserve Injector/);
  assert.match(content, /Best victory time · 1:06.501/);
  assert.match(content, /9 \/ 9 <span>✓ Complete/);
  assert.match(content, /Badge earned/);
  assert.match(content, /Helmet unlocked/);
  assert.match(content, /Triple Crown helmet/);
  assert.equal(view().specialId, 'zephyr-skywell');
  assert.match(view().content, /Best score · 0/);
  assert.match(view().content, /Replay →/);
  assert.equal(licenseName(run.profile()), 'World Champion');
});
