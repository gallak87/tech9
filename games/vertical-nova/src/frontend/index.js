import { captureBinding, updateBindingButtons } from './rebind.js';
import {
  appearancePanel,
  liveryPanel,
  paintChange,
} from './garage-customization.js';
import { mountTuning } from './garage-tuning.js';
import { TUNING_KEYS } from '../ships/tuning.js';
import {
  emptyGarageView,
  garageFooter,
  garageView,
  navigateGarage,
  pilotsView,
  showGarageEquipment,
} from './garage.js';
import {
  createSessionNavigation,
  createMenuHistory,
} from './session-navigation.js';
import { TRICKS } from '../freestyle/rules.js';
import { eliminatorResultsView } from '../events/eliminator-view.js';
import { interceptorResultsView } from '../events/interceptor-view.js';
import { interceptorBoss } from '../events/interceptor-bosses.js';
import { PURSUIT_EQUIPMENT } from '../events/interceptor-loadout.js';
import {
  createProfileStore,
  equippedItems,
  hasFleet,
  shipUnlocked,
  starterShip,
  sessionBuild,
  sessionRivalSetup,
} from '../progression/profile.js';
import { rewardsView, courseResultsView } from '../progression/view.js';
import { bindRewardDetails } from '../progression/reward-details.js';
import {
  rewardGoals,
  rewardBadgesView,
  raceProgressView,
} from '../progression/goals.js';
import { createProgressionMenu } from '../progression/menu.js';
import { equipmentById, equipmentLabel } from '../progression/catalog.js';
import { collectionTarget } from '../progression/collection-target.js';
import {
  isCareerComplete,
  remainingModeUnlocks,
} from '../progression/completion.js';
import {
  settleRaceResult,
  settleTrialRecord,
} from '../progression/result-coordinator.js';
import { bindDesktopControls } from '../ui/desktop-controls.js';
import { actionLabel, usingPad } from '../input/bindings.js';
import { escapeHTML as escape } from '../ui/html.js';
import {
  campaignResultsView,
  heading,
  layoutResults,
  renderStandings,
} from './results.js';
import { settingsView, bindSettingsPanel } from './settings-panel.js';
import {
  CUPS,
  availableCups,
  createCupStore,
  cupDefinition,
  cupGridOrder,
  cupComplete,
} from '../race/cup.js';
import { createCupCollection } from '../progression/cup-collection.js';
import { cupArt, cupHero, cupVictoryView } from './cup-art.js';
import {
  cupView,
  cupWaitingView,
  updateCupWaitingView,
  cupLaunch,
  cupPositionText,
} from './cup.js';
import {
  courseSources,
  customLevelPanel,
  supportsCustomLevels,
} from './custom-levels.js';
import '../online/lobby.css';
import { createLobby } from '../online/lobby.js';
import { createPlatform } from '../online/platform.js';
import { boardPanel, createBoards } from '../online/boards.js';
import { recordsView } from './records.js';
import {
  difficultyBonusDescription,
  difficultyButtons,
  difficultyLabel,
  difficultyDescriptionView,
} from './difficulty.js';
import { readTrialRecords } from '../race/time-trial.js';
import { formatTime, formatDelta } from '../race/timing.js';
import { discoverLevels } from '../levels/catalog.js';
import './saga.css';
import { specialAvailable } from '../progression/specials.js';
import { campaignChapter, sagaView, sagaDebrief, tourEvent } from './saga.js';
import { openPilotLicense } from './pilot-license.js';
import {
  nextEvent,
  licenseTier,
  pendingChampionship,
  CONTRACTS,
  apexOpen,
  tourOpen,
  invitationFor,
  nextInvitationEvent,
  heatLength,
  eventAvailable,
  SAGA,
  eventObjective,
  eventPassed,
  eventGrid,
} from '../progression/saga.js';
import { DEFAULT_LEVEL, IS_DEMO } from '../progression/edition.js';
import { canonicalLevelId } from '../levels/aliases.js';
import {
  SPECIAL_MODES,
  filterAvailableLevels,
  levelAvailable,
  modeAvailable,
  specialistMode,
  lockedLevelMessage,
  previewSelectable,
} from '../levels/access.js';
import { RACE_FIELD_SIZE, RACE_OPPONENTS } from '../race/roster.js';
import {
  SHIPS,
  loadShipSelection,
  saveShipSelection,
} from '../ships/catalog.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';
import {
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '../progression/index.js';
import { createMusicPlayer } from '../audio/player.js';
import { createMenuBackdrop } from './menu-backdrop.js';
import { simulationLoadStages, waitForLoadPaint } from '../core/load-yield.js';
import { createCompletionOverlay } from './completion-overlay.js';
import { assetURL } from '../assets/url.js';
import { TRACK_CHALLENGES, trackChallenge } from './track-challenge.js';
import {
  artViewParameters,
  runtimeEntryParameters,
  readArtView,
} from '../core/art-pass.js';
import '../ui/style.css';
import '../ui/hud.css';
import './style.css';
import '../freestyle/style.css';
import './menu.css';
import './cup-art.css';
import './completion-cinematic.css';
import './menu-theme.css';

const stamp = formatTime;
const pursuitLabels = PURSUIT_EQUIPMENT.map(equipmentLabel);
const button = (action, label, primary = false) =>
  `<button data-action="${action}" class="${primary ? 'primary' : ''}">${label}</button>`;
function routeArt(route) {
  return route?.path
    ? `<svg viewBox="0 0 300 190" aria-label="Circuit outline"><path d="${route.path}"/><circle cx="${route.start[0]}" cy="${route.start[1]}" r="3.5"/></svg>`
    : '';
}
function picture(route, { hero = false } = {}) {
  const large = hero && route?.heroPreview;
  const file = large || route?.preview;
  if (!file) return '';
  // The visible card can paint immediately while the larger still decodes.
  const placeholder =
    large && route.preview
      ? ` style="background: center / cover url('${assetURL(route.preview)}')"`
      : '';
  return `<img src="${assetURL(file)}"${placeholder} alt="" loading="eager">`;
}

export async function createFrontend(
  host,
  {
    backdrop = null,
    storage,
    music: sharedMusic = null,
    career = null,
    playtest = false,
    onSwitchCareer = null,
    onRenameCareer = null,
    configureMusicNavigation = () => {},
  } = {},
) {
  if (!storage || typeof storage.getItem !== 'function')
    throw new TypeError('A selected career storage adapter is required.');
  let disposed = false;
  const catalog = discoverLevels().list;
  const parameters = new URLSearchParams(
    !import.meta.env?.VN_DESKTOP ? location.search : '',
  );
  const developer =
    !import.meta.env?.VN_DESKTOP && ['1', '2'].includes(parameters.get('dev'))
      ? (await import('../progression/developer.js')).createDeveloperSession(
          parameters,
          storage,
        )
      : null;
  const sandbox = !!developer || playtest;
  const local =
    import.meta.env.DEV && parameters.has('online')
      ? (await import('../online/local.js')).localPlatform(
          parameters.get('online') || 'Pilot',
          {
            channel: parameters.get('channel') || undefined,
            lag: Number(parameters.get('lag')),
            loss: Number(parameters.get('loss')),
            jitter: Number(parameters.get('jitter')),
          },
        )
      : undefined;
  const platform = createPlatform(local);
  await platform.refresh();
  const boards = createBoards(platform);
  const board = { scope: 'personal', start: 'standing', page: 0 };
  const hasBoards = () =>
    platform.status.online && platform.status.appId !== 480;
  const careerStorage = () => developer?.storage?.() ?? storage;
  const profileStore =
    developer?.profileStore ?? createProfileStore(careerStorage);
  const profile = () => profileStore.snapshot().state;
  const fleetAvailable = (state = profile()) => hasFleet(state, !!developer);
  // Campaign uses the saved course images. Only race setup needs every
  // outline, distance and split count. Start once Quick Race unlocks.
  const routes = [];
  let routesPending = false;
  let routesFailed = false;
  async function loadRoutes() {
    if (routesPending || routes.length) return;
    routesPending = true;
    routesFailed = false;
    try {
      const { default: entries } = await import('virtual:menu-catalog');
      routes.push(...entries);
    } catch {
      routesFailed = true;
    } finally {
      routesPending = false;
    }
    if (
      !disposed &&
      choosingSession() &&
      shell.querySelector('[data-preparing-circuits]')
    )
      setScreen(screen);
  }
  const ownsShip = (id, state = profile()) =>
    shipUnlocked(state, id, !!developer);
  const contentAccess = () => ({
    complete: isCareerComplete(profile()),
    developer: !!developer,
  });
  const circuits = () => filterAvailableLevels(catalog, contentAccess());
  const previewCircuits = () =>
    catalog.filter((entry) => previewSelectable(entry.id, contentAccess()));
  const cups = () => availableCups(contentAccess());
  let customCourses = new Map();
  let customSource = false;
  let libraryError = '';
  let libraryLoading = false;
  let libraryGeneration = 0;
  let raceLibraryPromise;
  let workshopReturn = null;
  let lastCustom = null;
  let loadedCustom = null;
  let loadedWorldKey = null;
  const libraryEnabled = () =>
    import.meta.env?.VN_EDITION !== 'demo' &&
    !tool &&
    !special &&
    supportsCustomLevels(intent);
  const raceLibrary = () => {
    if (import.meta.env?.VN_EDITION === 'demo')
      throw new Error('Track Workshop requires the full edition.');
    return (raceLibraryPromise ??= import('../editor/race-library.js')
      .then(({ createRaceLibrary }) => createRaceLibrary())
      .catch((error) => {
        raceLibraryPromise = null;
        throw error;
      }));
  };
  const circuitAvailable = (id, exhibition = false) =>
    customCourses.has(id)
      ? !customCourses.get(id).reason && customCourses.get(id).checked
      : catalog.some((level) => level.id === id) &&
        levelAvailable(id, { ...contentAccess(), exhibition });
  const circuitSelectable = (id) =>
    customCourses.has(id) ||
    (catalog.some((level) => level.id === id) &&
      previewSelectable(id, contentAccess()));
  const cupAvailable = (id) => cups().some((cup) => cup.id === id);
  const cupStore = createCupStore(careerStorage);
  const cupCollection = createCupCollection(careerStorage);
  const resultStores = { profileStore, cupStore, cupCollection };
  if (
    cupStore.snapshot().state &&
    !cupAvailable(cupStore.snapshot().state.cupId)
  )
    cupStore.abandon();
  cupCollection.award(cupStore.snapshot().state);
  for (const id of Object.keys(cupCollection.snapshot().cups))
    profileStore.recordCup(
      id,
      cupStore.snapshot().state?.cupId === id
        ? cupStore.snapshot().state.shipId
        : undefined,
    );
  let cupCelebration = null,
    pendingCupCelebration = null;
  let selectedCup = cupStore.snapshot().state?.cupId ?? CUPS[0].id;
  const currentCup = () =>
    cupDefinition(cupStore.snapshot().state?.cupId ?? selectedCup);
  let collectionLink = null,
    cupFromTour = false,
    sessionCup = false,
    cupLaunchPage = 'cup',
    cupConfirm = null,
    cupResultsKey = null;
  const artPass =
    !import.meta.env?.VN_DESKTOP && parameters.get('artPass') === '1';
  const inspectShip =
    !import.meta.env?.VN_DESKTOP &&
    !artPass &&
    parameters.get('inspect') === '1';
  let special = artPass || inspectShip;
  const tool =
    !import.meta.env?.VN_DESKTOP &&
    (!career || fleetAvailable()) &&
    ['shape', 'jump'].includes(parameters.get('tool'))
      ? parameters.get('tool')
      : null;
  // A standalone art or track tool can run without opening any career.
  const standaloneTool = !career && (special || !!tool);
  // Retired launcher links return to setup; maintained tools use the current menu.
  for (const flag of ['capture', 'review', 'test']) parameters.delete(flag);
  const menuHistory = createMenuHistory();
  const previousLevel = parameters.get('level');
  const alias = canonicalLevelId(previousLevel);
  const requested = catalog.some((entry) => entry.id === alias)
    ? alias
    : previousLevel;
  if (requested !== previousLevel) {
    parameters.set('level', requested);
    const url = new URL(location.href);
    url.searchParams.set('level', requested);
    history.replaceState(history.state, '', url);
  }
  let invalidLevel = requested && !circuitSelectable(requested);
  let selected = requested || (tool === 'jump' ? 'saffron' : null);
  if (!selected) {
    try {
      selected = canonicalLevelId(
        careerStorage().getItem('vertical-nova.circuit'),
      );
    } catch {
      /* Optional storage. */
    }
  }
  if (!circuitSelectable(selected)) selected = DEFAULT_LEVEL;
  const eventTypeFor = (id) => {
    const entry = catalog.find((item) => item.id === id);
    return entry?.freestyle ? 'freestyle' : entry?.eventType;
  };
  let screen = 'home',
    intent = eventTypeFor(selected) ?? 'race';
  let historyKey = screen;
  let racingTrack = eventTypeFor(selected)
    ? catalog.find((entry) => !entry.freestyle && !entry.eventType).id
    : selected;
  const eventSelections = new Map();
  if (eventTypeFor(selected))
    eventSelections.set(eventTypeFor(selected), selected);
  const encounterBoss = (id = selected) =>
    interceptorBoss(
      catalog.find((entry) => entry.id === id)?.bossId ?? 'goliath',
    );
  let sessionIntent = 'race',
    recordsBack = 'home',
    recordsFocus = null;
  let recordShip = 'all',
    recordTrack = 'all';
  let previewLevelId = selected;
  let garageBack = 'home',
    garageSection = 'equipment',
    paintChannel = 'primary',
    lookSlot = 0,
    bestsPage = 0,
    garageFocus = null,
    directPilot = false,
    garageNotice = '';
  let shipId =
      (
        (inspectShip || developer) &&
        SHIPS.find((s) => s.id === parameters.get('ship'))
      )?.id ?? loadShipSelection(careerStorage(), starterShip()).id,
    settings = loadSettings();
  if (!ownsShip(shipId)) shipId = starterShip();
  let firstPilot = false,
    selectedFinish = null,
    previewFinish = null;
  const garageChoice = () =>
    previewFinish
      ? 'button[data-finish][aria-pressed="true"]'
      : fleetAvailable()
        ? '.garage-fleet [aria-pressed="true"]'
        : '[data-action="pilots"]';
  let sagaTab = 'story',
    sagaChapter = null;
  // Browsing another chapter should not discard the selected heat, or affect saves.
  const chapterHeats = new Map();
  // Apex rounds and Specials courses use their own selections.
  const sagaPreview = () =>
    ['apex', 'specials'].includes(sagaChapter)
      ? null
      : (chapterHeats.get(sagaChapter) ?? null);
  // Keep the selected Quick Race chassis and circuit independent of loaner flights.
  let sessionEvent = null,
    pendingEvent = null,
    pendingSpecialId = null,
    sessionSpecialId = null,
    heatSetup = null,
    quickSetup = null;
  function stageHeat(event, hull) {
    quickSetup = { shipId, selected, intent };
    pendingEvent = event;
    selected = event.track;
    shipId = hull;
    intent = 'race';
  }
  function stageSpecial(id) {
    quickSetup = { shipId, selected, intent };
    pendingSpecialId = selected = id;
    intent = eventTypeFor(id);
  }
  function restoreSetup() {
    if (!quickSetup) return;
    ({ shipId, selected, intent } = quickSetup);
    quickSetup = null;
    pendingEvent = null;
    pendingSpecialId = null;
  }
  let sessionRewardId = '',
    earnedRewards = [],
    rewardStart = null,
    rewardContext = null;
  const goalContext = (trackId = selected, cupId) => ({
    mode: intent,
    trackId,
    cupId: intent === 'cup' ? (cupId ?? currentCup().id) : null,
  });
  const goalBadges = (trackId = selected, cupId) =>
    customCourses.has(trackId)
      ? ''
      : rewardBadgesView(
          rewardGoals(profile(), goalContext(trackId, cupId)),
          profile(),
        );
  function beginRewardAttempt() {
    pendingCupCelebration = null;
    if (lastResults?.mode === 'cup' && !lastResults.final) lastResults = null;
    sessionRewardId = crypto.randomUUID();
    earnedRewards = [];
    rewardStart = profile();
    rewardContext = {
      mode: sessionIntent,
      trackId: loadedId ?? selected,
      cupId: sessionIntent === 'cup' ? cupStore.snapshot().state?.cupId : null,
    };
  }

  let game = null,
    loadedId = null,
    pending = null,
    controller = null,
    generation = 0;
  const sessionNavigation = createSessionNavigation({
    getGame: () => game,
    getSession: () => ({
      cup: sessionCup,
      cupState: cupStore.snapshot().state,
      intent: sessionIntent,
    }),
    setScreen,
    onResume() {
      if (!sessionEvent && !sessionSpecialId) intent = sessionIntent;
    },
  });
  // A paused cup keeps its launch page even while browsing the other tab.
  const campaignCup = () => sessionCup && cupLaunchPage === 'career';
  let progress = '',
    error = '',
    launching = false,
    launchGeneration = 0,
    resultsKey = '',
    lastResults = null;
  const campaignHome = { screen: 'home', focus: '[data-action="career"]' };
  let campaignOrigin = campaignHome,
    settingsBack = 'home',
    settingsFocus = null,
    launchBack = 'home',
    launchFocus = null,
    launchTarget = 'race',
    inspectionBack = null;
  let inspector = null,
    inspectorController = null,
    inspectorPending = null;
  let workshop = null,
    workshopPending = null,
    workshopLoad = null,
    workshopGeneration = 0,
    workshopDraft = null,
    workshopClosing = null;
  let completion = null,
    completionPending = null,
    completionController = null,
    completionGeneration = 0;
  let cacheModule,
    unsubscribeCache,
    preloadController,
    preloadedShipIds = [],
    unsubscribeSettings,
    disposeControllerSettings;
  const unlockedShipIds = (progress = profile()) =>
    SHIPS.filter(({ id }) => ownsShip(id, progress)).map(({ id }) => id);
  let preload = {
    ready: 0,
    total: unlockedShipIds().length,
    fraction: 0,
    label: 'Preparing fleet',
  };
  let loadStep = 0;
  const loadStages = [
    'Reading circuit',
    'Preparing route',
    ...Object.values(simulationLoadStages),
    'Preparing graphics',
    'Building world',
    'Building road',
    'Building environment',
    'Preparing ships',
    'Warming graphics',
    'Ready',
  ];
  let shipPreview = null,
    previewStarting = false,
    previewGeneration = 0;
  const life = new AbortController();
  void import('../input/menu-gamepad.js').then(({ bindMenuGamepad }) => {
    if (!life.signal.aborted)
      bindMenuGamepad(life.signal, {
        toggleMusic: () => music?.togglePlayback(),
        onSecondaryAction(root) {
          if (root === shell && screen === 'career')
            progressionMenu.renameCareer();
        },
        onShoulder(root, step) {
          if (root !== shell) return false;
          const active = activeChallenge();
          if (!active) return false;
          const inGrid = document.activeElement.closest('.circuit-grid');
          moveChallenge(active, step);
          if (inGrid) focusPicker();
          return true;
        },
      });
  });
  // Match CSS: one picker at a time beside the menu, separate pages below.
  const wideMenu = matchMedia('(min-width: 900px)');
  const choosingSession = () =>
    ['home', 'circuits', 'setup', 'cup', 'records', 'online'].includes(screen);
  const utilityPage = () => ['settings', 'career'].includes(screen);
  const menuVisible = () =>
    choosingSession() || utilityPage() || screen === 'loading';
  const showingShip = () => screen === 'setup';
  const lockedCup = () =>
    intent === 'cup' &&
    screen !== 'career' &&
    !(showingShip() && garageBack === 'career')
      ? cupStore.snapshot().state
      : null;
  host.innerHTML =
    '<div id="game-host"></div><div id="front-shell"></div><aside class="transfer-status" aria-label="Loading status"><span role="status"></span><progress max="1" value="0"></progress><button type="button" class="retry-fleet" hidden>Retry fleet preload</button></aside>';
  const transfer = host.querySelector('.transfer-status');
  const gameHost = host.querySelector('#game-host');
  const shell = host.querySelector('#front-shell');
  const menuBackdrop = backdrop ?? createMenuBackdrop(life.signal);
  const inspectorHost = document.createElement('div');
  inspectorHost.id = 'inspector-host';
  const workshopHost = document.createElement('div');
  workshopHost.id = 'workshop-host';
  const desktopControls = import.meta.env?.VN_DESKTOP
    ? bindDesktopControls(host, life.signal)
    : null;
  const musicNavigation = {
    clearInput: () => game?.clearInput(),
    isMenuVisible: () =>
      !shell.hidden || (screen === 'editor' && !workshop?.isTestDriving()),
  };
  const music =
    artPass || inspectShip || parameters.get('music') === '0'
      ? null
      : (sharedMusic ?? createMusicPlayer(host, musicNavigation));
  workshopHost.toggleAttribute('data-has-tunes', !!music);
  music?.configureNavigation?.(musicNavigation);
  configureMusicNavigation(musicNavigation);
  let sounds = null;
  async function mountSounds() {
    if (import.meta.env.VN_DESKTOP || !developer) return;
    const dock = inspectorHost.querySelector('#inspection-auditions');
    if (!dock) return;
    if (!sounds) {
      const { createSoundPanel } = await import('../audio/sound-panel.js');
      if (life.signal.aborted || !dock.isConnected) return;
      sounds = createSoundPanel({
        clearInput: () => game?.clearInput(),
        getSettings: () => settings,
      });
    }
    sounds.mount(dock);
  }
  const sagaFocus =
    '.saga-cta .primary, [data-tour-focus], [data-action="saga-apex"]';
  const pausedEvent = () =>
    sessionEvent && sessionNavigation.canResume() ? sessionEvent : null;
  const selectedEvent = () =>
    SAGA[sagaPreview()] ??
    (campaignChapter(profile(), null, sagaChapter) === 'tour'
      ? tourEvent(profile(), pausedEvent())
      : nextEvent(profile(), cupStore.snapshot().state));
  const transfers =
    import.meta.env?.VN_EDITION === 'demo'
      ? null
      : await import('../progression/save-transfer.js');
  const progressionMenu = createProgressionMenu({
    store: transfers
      ? transfers.createSaveTransfer({
          profileStore,
          cupStore,
          cupCollection,
          storage: careerStorage,
        })
      : profileStore,
    maxSaveBytes: transfers?.MAX_SAVE_BYTES,
    signal: life.signal,
    sandbox,
    catalog,
    careerName: career?.name ?? (playtest ? 'Campaign preview' : 'Campaign'),
    renderCareer(state, collection) {
      const resume = pausedEvent();
      const pausedSpecial =
        sessionSpecialId && sessionNavigation.canResume()
          ? sessionSpecialId
          : null;
      const view = sagaView({
        pausedSpecial,
        specialId: chapterHeats.get('specials'),
        profile: state,
        tab: sagaTab,
        chapter: sagaChapter,
        preview: sagaPreview(),
        apexRound: chapterHeats.get('apex'),
        collection,
        cups: cups(),
        awards: cupCollection.snapshot().cups,
        savedCup: cupStore.snapshot().state,
        cupPaused: sessionCup && sessionNavigation.canResume(),
        cupFinishing: cupFinishPending(),
        catalog,
        shipId,
        hasShip: fleetAvailable(state),
        difficulty: settings.difficulty,
        resume,
        resumeSnapshot: resume || pausedSpecial ? game.getSnapshot() : null,
        binding: (action) => actionLabel(settings, usingPad(), action),
      });
      if (view.specialId) chapterHeats.set('specials', view.specialId);
      return view;
    },
    onRenameCareer:
      career && onRenameCareer
        ? (name) => {
            if (disposed) throw new Error('This career is closed.');
            career = onRenameCareer(name);
            return career.name;
          }
        : null,
    onCareerBack: careerBack,
    onChange({ imported = false } = {}) {
      if (disposed) return;
      garageNotice = '';
      if (imported) {
        sessionEvent = null;
        sessionSpecialId = null;
        sagaChapter = null;
        chapterHeats.clear();
        stopCompletion();
        generation++;
        launchGeneration++;
        controller?.abort();
        game?.dispose();
        game = null;
        loadedId = null;
        sessionCup = false;
        pendingCupCelebration = null;
        lastResults = null;
        if (['race', 'results'].includes(settingsBack)) {
          settingsBack = 'home';
          settingsFocus = null;
        }
        selectedCup = cupStore.snapshot().state?.cupId ?? CUPS[0].id;
        if (!cupAvailable(selectedCup)) {
          cupStore.abandon();
          selectedCup = CUPS[0].id;
        }
        if (intent === 'cup' && cupStore.snapshot().state) {
          shipId = cupStore.snapshot().state.shipId;
          selected = currentCup().tracks[cupStore.snapshot().state.eventIndex];
        }
      }
      if (!ownsShip(shipId) && !lockedCup()) shipId = starterShip();
      if (!circuitSelectable(selected)) {
        selected = DEFAULT_LEVEL;
        intent = 'race';
        racingTrack = selected;
        previewLevelId = selected;
      }
      inspector?.refreshProgression?.();
      if (imported && profile().pilotStyle === null)
        return startPilotSelection();
      render();
      void showCompletion();
    },
  });
  const level = () =>
    customCourses.get(selected) ?? catalog.find((l) => l.id === selected);
  const route = (id = selected) =>
    (customCourses.get(id) ?? (loadedCustom?.id === id ? loadedCustom : null))
      ?.route ?? routes.find((r) => r.id === id);
  const hasCustomSelection = () =>
    customSource &&
    customCourses.has(selected) &&
    !libraryLoading &&
    !libraryError;
  const activeChallenge = () =>
    shell.querySelector('[data-track-challenge][aria-pressed="true"]');
  const courseFocus = () =>
    customSource && !hasCustomSelection()
      ? shell.querySelector('[data-action="create-level"]')
        ? '[data-action="create-level"]'
        : '[data-action="custom-levels"]'
      : activeChallenge() && !shell.querySelector('.track-browser .selected')
        ? '.track-browser [data-level]'
        : `[data-level="${selected}"]`;
  const transferCount = (id = selected) => route(id)?.transfers ?? 0;
  const selectedShip = () => SHIPS.find((s) => s.id === shipId);
  // The model, pilot suit and edits share one confirmed hull. A running cup
  // can own a different hull from the saved Quick Race selection.
  const garageShip = (career = profile()) => {
    const id = fleetAvailable(career)
      ? (lockedCup()?.shipId ?? shipId)
      : SAGA[0].ship;
    return SHIPS.find((craft) => craft.id === id);
  };
  const isSprint = (id = selected) => route(id)?.closed === false;
  const sessionName = (id = selected, practice = intent === 'practice') =>
    eventTypeFor(id) === 'freestyle'
      ? 'Freestyle'
      : catalog.find((entry) => entry.id === id)?.eventType === 'eliminator'
        ? 'Eliminator'
        : catalog.find((entry) => entry.id === id)?.eventType === 'interceptor'
          ? 'Interceptor'
          : (
                screen === 'results'
                  ? lastResults?.mode === 'time-trial'
                  : intent === 'time-trial'
              )
            ? 'Time Trial'
            : intent === 'cup'
              ? currentCup().name
              : isSprint(id)
                ? practice
                  ? 'Solo Descent'
                  : 'Downhill Sprint'
                : practice
                  ? 'Practice'
                  : 'Quick Race';
  const loadedLevel = () =>
    loadedCustom ?? catalog.find((l) => l.id === loadedId) ?? level();
  const difficultyControls = () => {
    const encounter = intent === 'interceptor';
    const legend = encounter ? 'Encounter difficulty' : 'Opponent difficulty';
    return `<fieldset class="race-difficulty"${encounter ? '' : ' aria-describedby="race-difficulty-description"'}>
      <legend${encounter || intent === 'race' ? '' : ' class="sr-only"'}>${legend}</legend>
      ${difficultyButtons(settings.difficulty)}
    </fieldset>${encounter ? '' : difficultyDescriptionView(settings.difficulty, 'race-difficulty-description')}`;
  };
  const facts = () =>
    `<span>${route() ? (route().length / 1000).toFixed(2) + ' KM' : 'CIRCUIT'}</span> <span>${intent === 'freestyle' ? `${transferCount()} TRANSFERS` : intent === 'eliminator' ? 'SURVIVE THE CUT' : intent === 'interceptor' ? '2-LAP PURSUIT' : route()?.closed === false ? 'POINT TO POINT' : intent === 'practice' ? 'OPEN PRACTICE' : intent === 'time-trial' ? 'UNLIMITED LAPS' : '2 LAPS'}</span> <span>${intent === 'interceptor' ? '4 HUNTERS · 1 TARGET' : ['race', 'cup', 'eliminator'].includes(intent) ? `${RACE_FIELD_SIZE} PILOTS` : 'SOLO'}</span>`;
  function remember() {
    if (playtest) return;
    // A device-local file is never a campaign deep link.
    if (customCourses.has(selected)) return;
    try {
      careerStorage().setItem('vertical-nova.circuit', selected);
    } catch {
      /* Optional storage. */
    }
    const url = new URL(location.href);
    url.searchParams.set('level', selected);
    if (!special)
      for (const flag of [
        ...runtimeEntryParameters,
        'artPass',
        ...artViewParameters,
      ])
        if (!(tool && ['tool', 'case'].includes(flag)))
          url.searchParams.delete(flag);
    history.replaceState(null, '', url);
  }
  function focusSelector(element = document.activeElement) {
    if (!shell.contains(element)) return null;
    for (const attribute of [
      'data-export',
      'data-import',
      'data-backup',
      'data-career-name',
    ])
      if (element.hasAttribute(attribute)) return `[${attribute}]`;
    if (element.matches('summary')) {
      const details = element.closest('details');
      if (details?.id) return `#${CSS.escape(details.id)} > summary`;
      if (details?.classList.length)
        return `details.${[...details.classList].map((name) => CSS.escape(name)).join('.')} > summary`;
    }
    if (element.dataset.setting)
      return `[data-setting="${element.dataset.setting}"]`;
    if (element.dataset.recordFilter)
      return `[data-record-filter="${element.dataset.recordFilter}"]`;
    if (element.dataset.recordKey)
      return `[data-record-key="${element.dataset.recordKey}"]`;
    if (element.matches('.results-list')) return '.results-list';
    if (element.dataset.trophy)
      return `[data-trophy="${element.dataset.trophy}"]`;
    if (element.dataset.rewardGroup)
      return `[data-reward-group="${element.dataset.rewardGroup}"]`;
    for (const key of [
      'chapter',
      'apexRound',
      'special',
      'beat',
      'collectionItem',
      'rewardInfo',
      'trackChallenge',
      'level',
      'ship',
      'finish',
      'equip',
      'difficulty',
      'cup',
      'action',
    ]) {
      if (!element.dataset[key]) continue;
      const scope = element.closest(
        '.menu-selection, .picker-tabs, .picker-header',
      );
      const prefix = scope?.classList.contains('menu-selection')
        ? '.race-menu '
        : scope?.classList.contains('picker-tabs')
          ? '.picker-tabs '
          : scope
            ? '.picker-header '
            : '';
      return `${prefix}button[data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}="${element.dataset[key]}"]`;
    }
    return element.matches('.ship-preview canvas')
      ? '.ship-preview canvas'
      : null;
  }
  function focusMenu(target) {
    const element =
      typeof target === 'string' ? shell.querySelector(target) : target;
    if (!element || element.disabled) return;
    for (
      let details = element.closest('details');
      details;
      details = details.parentElement?.closest('details')
    )
      if (element.parentElement !== details || element.tagName !== 'SUMMARY')
        details.open = true;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function focusPicker() {
    if (screen === 'online')
      return focusMenu(
        shell.querySelector('.online-header button[aria-pressed="true"]') ??
          shell.querySelector('.online-controls button:enabled'),
      );
    focusMenu(
      screen === 'records'
        ? '[data-record-filter="track"]'
        : showingShip()
          ? garageChoice()
          : intent === 'cup'
            ? (shell.querySelector('.cup-picker [aria-pressed="true"]') ??
              shell.querySelector('.cup-scores > summary') ??
              shell.querySelector('.race-actions > .primary'))
            : courseFocus(),
    );
  }
  function focusPageStart() {
    if (showingShip() || ['records', 'circuits'].includes(screen)) {
      focusPicker();
      return;
    }
    if (!utilityPage()) {
      focusMenu(
        shell.querySelector(
          '.mode-picker button[aria-pressed="true"], .cups-setup [data-action="circuits"], .picker-header button, .picker-tabs button',
        ) ?? shell.querySelector('.mode-picker button'),
      );
      return;
    }
    focusMenu(
      [
        ...shell.querySelectorAll(
          'main button, main input, main select, main [data-choice]',
        ),
      ].find(
        (control) =>
          !control.disabled &&
          control.tabIndex >= 0 &&
          !control.hasAttribute('data-controller-skip') &&
          control.getClientRects().length &&
          !control.closest('[hidden], .hidden, [inert]'),
      ),
    );
  }
  function resultsFocusSelector() {
    return cupCelebration
      ? '[data-action="cup-standings"]'
      : '.front-content .primary:not(:disabled)';
  }
  function focusPickerHeader() {
    focusMenu(
      shell.querySelector('.course-sources [aria-pressed="true"]') ??
        shell.querySelector('.picker-header button:last-child') ??
        shell.querySelector('.menu-top-tabs [aria-pressed="true"]'),
    );
  }
  function setScreen(next) {
    if (disposed) return;
    // Back, cancelled loads and direct links all share the same career gate.
    if (
      ['home', 'circuits', 'cup', 'records', 'online'].includes(next) &&
      !standaloneTool &&
      !fleetAvailable()
    )
      next = 'career';
    if (next === 'career' && profile().pilotStyle === null)
      return startPilotSelection();
    if (screen === 'loading' && next !== 'race' && next !== 'loading')
      restoreSetup();
    if (['home', 'cup', 'circuits', 'setup', 'loading'].includes(next))
      clearCompletedCup();
    const navigating = screen !== next;
    if (['race', 'online', 'editor'].includes(next)) collectionLink = null;
    if (screen === 'online' && navigating) lobby.hide();
    const loadingWorkshop = next === 'loading' && workshopLoad;
    if (workshop && next !== 'editor' && !loadingWorkshop) workshop.suspend();
    workshopHost.hidden = next !== 'editor';
    if (next === 'editor' || loadingWorkshop) gameHost.remove();
    else if (!gameHost.isConnected) host.prepend(gameHost);
    // Compact Cups and Quick Race both render on "home". Keep their scroll
    // and focus independent even when the tab change reuses that screen.
    const nextKey = next === 'home' && intent === 'cup' ? 'cup-setup' : next;
    const pageChanged = nextKey !== historyKey;
    if (!shell.hidden)
      menuHistory.remember(historyKey, {
        scroll: shell.scrollTop,
        focus: document.activeElement.closest?.('.menu-top-tabs')
          ? null
          : focusSelector(),
      });
    const savedPage =
      next === 'settings' && settingsBack === 'race'
        ? null
        : menuHistory.recall(nextKey);
    if (navigating) music?.close();
    if (screen === 'career' && next !== 'career')
      progressionMenu.unmountCareer();
    if (next !== 'results') cupCelebration = null;
    screen = next;
    historyKey = nextKey;
    previewLevelId = selected;
    if (!showingShip()) disposeShipPreview();
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    shell.hidden = ['race', 'inspection', 'review', 'editor'].includes(next);
    document.body.classList.toggle('developer-entry', special);
    gameHost.inert = !shell.hidden || !!inspector || next === 'editor';
    sessionNavigation.sync(next, { inspector: !!inspector });
    document.body.dataset.screen = next;
    music?.setDriving(next === 'race');
    render();
    desktopControls?.mount(
      next === 'inspection'
        ? inspectorHost
        : next === 'editor'
          ? workshopHost
          : shell.hidden
            ? null
            : shell,
    );
    if (pageChanged) shell.scrollTop = savedPage?.scroll ?? 0;
    const focus =
      next === 'records'
        ? '[data-record-filter="track"]'
        : next === 'circuits'
          ? courseFocus()
          : next === 'setup'
            ? garageChoice()
            : next === 'home' || next === 'cup'
              ? '.cup-picker [aria-pressed="true"], .race-actions > .primary'
              : next === 'settings'
                ? '[data-action="settings-back"]'
                : next === 'career'
                  ? sagaTab === 'story'
                    ? sagaFocus
                    : '.saga-nav [aria-pressed="true"]'
                  : next === 'loading'
                    ? '[data-action="cancel"]'
                    : cupCelebration
                      ? '[data-action="cup-standings"]'
                      : next === 'results'
                        ? resultsFocusSelector()
                        : 'h1';
    const focusedControl =
      (savedPage?.focus ? shell.querySelector(savedPage.focus) : null) ??
      shell.querySelector(focus) ??
      (next === 'results' ? shell.querySelector('h1') : null);
    if (
      next === 'settings' &&
      focusedControl?.closest('[data-panel][hidden]')
    ) {
      const panel = focusedControl.closest('[data-panel]').dataset.panel;
      shell.querySelector(`[data-tab="${panel}"]`)?.click();
    }
    const focusTarget = focusedControl?.disabled
      ? (shell.querySelector('.mode-picker button[aria-pressed="true"]') ??
        shell.querySelector('.mode-picker button'))
      : focusedControl;
    if (savedPage?.focus && focusTarget) focusMenu(focusTarget);
    else focusTarget?.focus({ preventScroll: true });
    if (next === 'results')
      focusTarget?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (next === 'circuits')
      shell.querySelector(focus)?.scrollIntoView({ block: 'nearest' });
    updateStatus();
  }
  function stopCompletion() {
    completionGeneration++;
    // Release the covered shell before the overlay restores its invoking focus.
    shell.inert = false;
    completionController?.abort();
    completionController = null;
    completion?.dispose();
    completion = null;
    completionPending = null;
    music?.setSuspended(false);
    syncMenuBackdrop();
  }
  function closeCompletion() {
    if (disposed) return;
    profileStore.acknowledgeCompletion();
    stopCompletion();
    clearCompletedCup();
    if (!cupStore.snapshot().state) {
      selectedCup = 'encore';
      cupFromTour = false;
      intent = 'cup';
    }
    setScreen(wideMenu.matches && intent === 'cup' ? 'cup' : 'home');
    focusMenu(
      shell.querySelector('[data-cup="encore"]') ?? '[data-action="cup-hub"]',
    );
  }
  let licenseOpen = false;
  function pilotLicense(celebrate = false) {
    if (IS_DEMO || licenseOpen) return;
    const state = profile();
    const first = celebrate && pendingChampionship(state);
    const collectionNext =
      first && state.completion && !state.completion.acknowledged;
    const standings =
      first && screen === 'results' && lastResults?.mode === 'cup';
    music?.close();
    licenseOpen = true;
    openPilotLicense({
      host,
      profile: state,
      shipId: fleetAvailable(state) ? shipId : SAGA[0].ship,
      name: career?.name ?? (playtest ? 'Campaign preview' : 'Campaign'),
      trophy: cupCollection.snapshot().cups.apex,
      ceremony: celebrate,
      label: !first
        ? 'Close'
        : collectionNext
          ? 'View Encore →'
          : standings
            ? 'View standings →'
            : 'Continue →',
      signal: life.signal,
      settings,
      onFanfare: (playing) => music?.setSuspended(playing),
      onClose() {
        licenseOpen = false;
        if (!first || disposed) return;
        profileStore.acknowledgeChampionship();
        if (collectionNext) void showCompletion();
        else if (screen === 'results') focusMenu(resultsFocusSelector());
      },
    });
  }
  function showCompletion() {
    // Keep the full-edition finale and its fleet models out of demo bundles.
    if (import.meta.env?.VN_EDITION === 'demo') return;
    if (
      disposed ||
      special ||
      (developer && parameters.get('showcase') !== '1') ||
      completion ||
      completionPending ||
      licenseOpen
    )
      return completionPending;
    const current = profile();
    if (pendingChampionship(current)) return pilotLicense(true);
    if (
      !current.completion ||
      current.completion.acknowledged ||
      !isCareerComplete(current)
    )
      return;
    const token = ++completionGeneration;
    completionController = new AbortController();
    const signal = completionController.signal;
    const overlay = createCompletionOverlay({
      host,
      shipId: profile().completion.shipId,
      settings: () => settings,
      signal,
      onClose: closeCompletion,
    });
    completion = overlay;
    menuBackdrop.configure({
      active: false,
      reducedMotion: settings.reducedMotion,
    });
    game?.clearInput();
    game?.setSuspended(true);
    gameHost.inert = true;
    shell.inert = true;
    music?.close();
    music?.setSuspended(true);
    music?.setDriving(false);
    desktopControls?.mount(null);
    completionPending = import('./completion-cinematic.js')
      .then(({ createCompletionCinematic }) => {
        if (disposed || signal.aborted || token !== completionGeneration)
          return;
        // Credits may already be open from Skip/Escape while the chunk loaded.
        // In that case the eager shell is complete and needs no heavy scene.
        if (overlay.phase === 'credits') return;
        return createCompletionCinematic({
          overlay,
          licenseTier: licenseTier(current),
          appearance: current.appearances?.[overlay.shipId],
          settings: () => settings,
        }).ready;
      })
      .catch((failure) => {
        if (disposed || signal.aborted || token !== completionGeneration)
          return;
        // Chunk and stage failures use the same dialog and acknowledgement path.
        overlay.showCredits({ error: failure });
      })
      .finally(() => {
        if (token === completionGeneration) completionPending = null;
      });
    return completionPending;
  }
  const trackBadge = (id) => {
    const type = eventTypeFor(id) ?? (isSprint(id) ? 'sprint' : 'circuit');
    const label =
      specialistMode(type)?.label ?? (isSprint(id) ? 'Sprint' : 'Circuit');
    return `<span class="track-type-badge" data-type="${type}">${label}</span>`;
  };
  const trackCard = (l, { featured = false, focusId = selected } = {}) => {
    if (l.fileId) {
      const active = selected === l.id;
      return `<button class="circuit-card ${active ? 'selected' : ''}" data-level="${l.id}" tabindex="${active ? 0 : -1}" aria-pressed="${active}"><span class="track-icon">${picture(l)}${routeArt(l.route)}</span><span class="card-name"><span class="card-title">${escape(l.name)}</span><small>${l.reason ? 'Draft' : l.closed ? 'Circuit' : 'Downhill'}</small></span></button>`;
    }
    const completed = profile().finishedCourses?.includes(l.id);
    const challenge = trackChallenge(l.id);
    const r = route(l.id);
    const distance = featured && r ? `${(r.length / 1000).toFixed(2)} km` : '';
    const facts = featured
      ? `<span class="track-facts">${trackBadge(l.id)}<span>${distance}</span></span>`
      : '';
    return `<button class="circuit-card ${l.id === selected ? 'selected' : ''}" data-level="${l.id}" tabindex="${l.id === focusId ? 0 : -1}" aria-pressed="${l.id === selected}" title="${escape(l.name)}" aria-label="${escape(l.name)}, ${challenge}, ${eventTypeFor(l.id) ?? (isSprint(l.id) ? 'downhill sprint' : 'circuit')}${distance ? ', ' + distance : ''}.${completed ? ' Completed.' : ''}"><span class="track-icon">${picture(r)}${routeArt(r)}</span><span class="card-name"><span class="card-title">${escape(l.name)}</span>${completed ? '<small class="course-card-status">Completed</small>' : ''}${facts}</span>${featured ? '' : trackBadge(l.id)}<span class="track-selected" aria-hidden="true">${l.id === selected ? '✓' : ''}</span></button>`;
  };
  function circuitGroups(online = false) {
    const mode = online ? 'race' : intent;
    const groups = new Map();
    for (const track of previewCircuits()
      .filter(
        (entry) =>
          (!online || circuitAvailable(entry.id)) &&
          (eventTypeFor(entry.id) ?? 'race') ===
            (['freestyle', 'eliminator', 'interceptor'].includes(mode)
              ? mode
              : 'race'),
      )
      .toSorted(
        (a, b) =>
          TRACK_CHALLENGES.indexOf(trackChallenge(a.id)) -
            TRACK_CHALLENGES.indexOf(trackChallenge(b.id)) || a.order - b.order,
      )) {
      const group = trackChallenge(track.id);
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(track);
    }
    return groups;
  }
  function trackGroup(challenge, tracks, featured = false) {
    const focusId =
      featured && !tracks.some((t) => t.id === selected)
        ? tracks[0].id
        : selected;
    const label = featured
      ? ''
      : `<span class="track-group-label" aria-hidden="true">${challenge}</span>`;
    return `<div class="track-group" data-challenge="${challenge.toLowerCase()}" role="group" aria-label="${challenge} tracks">${label}${tracks.map((track) => trackCard(track, { featured, focusId })).join('')}</div>`;
  }
  function trackLibrary(online) {
    const groups = circuitGroups(online);
    const entries = [...groups];
    if (online || specialistMode(intent) || IS_DEMO || groups.size < 2)
      return `<div class="circuit-grid" role="group" aria-label="Tracks">${entries.map(([name, tracks]) => trackGroup(name, tracks)).join('')}</div>`;

    const current = trackChallenge(selected);
    const active = groups.has(current) ? current : entries[0][0];
    const controls = entries
      .map(
        ([name, tracks]) =>
          `<button data-track-challenge="${name}" aria-label="${name}, ${tracks.length} tracks" aria-pressed="${name === active}" tabindex="${name === active ? 0 : -1}">${name}<span>${tracks.length}</span></button>`,
      )
      .join('');
    // Reserve the tallest group so switching difficulty never moves the controls.
    const largest = Math.max(...entries.map(([, tracks]) => tracks.length));
    return `<div class="track-challenges" role="group" aria-label="Track difficulty"><span>Track difficulty</span>${controls}</div>
      <div class="circuit-grid track-browser" role="group" aria-label="Tracks" style="--track-rows:${Math.ceil(largest / 3)};--narrow-rows:${Math.ceil(largest / 2)}">${trackGroup(active, groups.get(active), true)}</div>`;
  }
  function selectChallenge(button) {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const name = button.dataset.trackChallenge;
    const tracks = circuitGroups().get(name);
    for (const item of button.parentElement.querySelectorAll('button')) {
      item.setAttribute('aria-pressed', String(item === button));
      item.tabIndex = item === button ? 0 : -1;
    }
    const grid = shell.querySelector('.track-browser');
    grid.innerHTML = trackGroup(name, tracks, true);
    showDetail(grid.querySelector('[tabindex="0"]').dataset.level);
  }
  function moveChallenge(from, step) {
    const buttons = [...from.parentElement.querySelectorAll('button')];
    const next =
      step === 'Home'
        ? buttons[0]
        : step === 'End'
          ? buttons.at(-1)
          : buttons[
              (buttons.indexOf(from) + step + buttons.length) % buttons.length
            ];
    focusMenu(next);
    next.click();
  }
  const circuitPanel = (online = false) => {
    const mode = online ? 'race' : intent;
    const key = (...actions) =>
      `<b data-hint="${actions.join(' ')}">${hintText(actions)}</b>`;
    const guide =
      mode === 'freestyle'
        ? `<aside class="freestyle-guide" aria-label="Freestyle controls"><p>${key('throttle', 'brake')} drive · ${key('pitchDown', 'pitchUp')} pitch · ${key('rollLeft', 'rollRight')} roll · ${key('spinLeft', 'spinRight')} spin · ${key('airbrake')} brake · ${key('boost')} boost</p><p class="mode-build-status">Stock ship · equipment disabled</p></aside>`
        : mode === 'eliminator'
          ? `<aside class="event-guide" aria-label="Eliminator rules and controls"><p>Last place is eliminated after <b>22 seconds</b>, then every <b class="cut-interval">${level()?.cutInterval ?? 10} seconds</b>.<span class="eliminator-finish-rule">${isSprint() ? ' First to the lead deck also wins.' : ''}</span></p><p>${key('equipment1')} Equipment 1 · ${key('equipment2')} Equipment 2 · ${key('boost')} Boost</p><p class="mode-build-status">Equipped build · track weapons</p></aside>`
          : mode === 'interceptor'
            ? `<aside class="event-guide" aria-label="Interceptor objective and controls"><h3 class="event-boss"><span>Boss:</span> <strong class="event-boss-name">${escape(encounterBoss().name)}</strong></h3><p>Stop the boss within <b>2 laps</b>.</p><p>Hold ${key('equipment1')} ${pursuitLabels[0]} · ${key('equipment2')} ${pursuitLabels[1]} · ${key('boost')} Boost</p><p class="mode-build-status">Stock ship · issued ${pursuitLabels.join(' + ')}</p></aside>`
            : '';
    return `<section class="circuit-picker-panel" aria-label="Choose a track"><div class="circuit-hero" aria-live="polite"></div>${guide}${online ? '<div class="online-content"></div>' : ''}${trackLibrary(online)}<div class="transfer-slot track-transfer"></div></section>`;
  };
  function hintText(actions) {
    const pad = usingPad(),
      flight = screen !== 'career' && intent === 'freestyle';
    if (pad && flight && ['pitchDown', 'rollLeft'].includes(actions[0]))
      return (
        actionLabel(settings, true, 'attitude', true) +
        (actions[0] === 'pitchDown' ? ' ↑↓' : ' ←→')
      );
    return actions
      .map((action) => actionLabel(settings, pad, action, flight))
      .join(' / ');
  }
  window.addEventListener(
    'vn-input-device',
    () => {
      if (showingShip()) updateBindingButtons(shell, settings);
      for (const node of shell.querySelectorAll('[data-hint]'))
        node.textContent = hintText(node.dataset.hint.split(' '));
    },
    { signal: life.signal },
  );
  function canRestartWithLoadout(career) {
    if (
      !developer ||
      parameters.get('dev') !== '2' ||
      tool ||
      garageShip(career).id !== shipId ||
      intent !== sessionIntent ||
      selected !== loadedId ||
      !['race', 'practice', 'cup', 'eliminator'].includes(intent) ||
      !sessionNavigation.canResume()
    )
      return false;
    const vehicle = game.getSnapshot().vehicle;
    const saved = equippedItems(career, shipId);
    const running = vehicle.equipment ?? [];
    return (
      vehicle.shipId !== shipId ||
      TUNING_KEYS.some(
        (key) =>
          (vehicle.tuning?.[key] ?? 0) !==
          (career.tuning?.[shipId]?.[key] ?? 0),
      ) ||
      saved.length !== running.length ||
      saved.some((item, i) => item !== running[i])
    );
  }
  const shipPanel = () => {
    const career = profile();
    const loan = !fleetAvailable(career);
    let helmets;
    if (previewFinish) {
      helmets = pilotsView(garageShip(career), {
        profile: career,
        selected: selectedFinish,
        preview: previewFinish,
        directPilot,
        firstPilot,
        loan,
      });
      if (firstPilot || directPilot || loan) return helmets;
    }
    if (loan) return emptyGarageView();
    return garageView({
      helmets,
      section: garageSection,
      channel: paintChannel,
      lookSlot,
      page: bestsPage,
      tracks: catalog,
      raceRule:
        garageBack === 'career'
          ? ''
          : {
              'time-trial': 'Time Trial uses stock ships',
              freestyle: 'Freestyle uses stock ships',
              interceptor: 'Interceptor uses issued gear',
            }[intent],
      profile: career,
      developer: !!developer,
      craft: garageShip(career),
      lockedShip: lockedCup()?.shipId,
      notice: garageNotice,
      restart: canRestartWithLoadout(career),
    });
  };
  const lobby =
    platform.status.online && import.meta.env.VN_EDITION !== 'demo'
      ? createLobby({
          platform,
          tracks: () => circuits().filter((t) => !eventTypeFor(t.id)),
          sprint: isSprint,
          preview: (id) => picture(route(id)),
          updatePicker: updateOnlinePicker,
          selected: () => selected,
          focus: focusMenu,
          show: () => {
            if (choosingSession()) actions.online();
          },
          close: () => {
            setScreen('home');
            focusMenu('[data-action="online"]');
          },
          onRace: runOnline,
          shipId: () => shipId,
        })
      : null;
  async function runOnline(session) {
    const { drive } = await import('../online/drive.js');
    generation++;
    controller?.abort();
    await pending?.promise.catch(() => {});
    game?.dispose();
    game = null;
    sessionCup = false;
    loadedId = null;
    gameHost.replaceChildren();
    setScreen('race');
    try {
      return await drive({
        session,
        platform,
        host: gameHost,
        contentAccess: contentAccess(),
        signal: life.signal,
      });
    } finally {
      gameHost.replaceChildren();
      setScreen('online');
    }
  }
  const modePicker = () => {
    const remaining = remainingModeUnlocks(profile());
    return `<nav class="mode-picker" aria-label="Game mode">${[
      ['quick-race', 'race', 'Quick Race'],
      ['time-trial', 'time-trial', 'Time Trial'],
      ['practice', 'practice', 'Practice'],
      ...(lobby ? [['online', 'online', 'Online']] : []),
      ...SPECIAL_MODES.filter(
        ({ mode }) =>
          modeAvailable(mode) &&
          catalog.some((entry) => eventTypeFor(entry.id) === mode),
      ).map(({ mode, label }) => [mode, mode, label]),
    ]
      .map(([action, mode, label]) => {
        const specialist = specialistMode(mode);
        const badgeText = remaining[mode]
          ? specialist
            ? `${remaining[mode]} course${remaining[mode] === 1 ? '' : 's'} left to collect`
            : `${remaining[mode]} unlocks remaining`
          : '';
        return `<button data-action="${action}" aria-pressed="${(screen === 'online' ? 'online' : intent) === mode}" aria-label="${label}${badgeText ? `, ${badgeText}` : ''}"${specialist && badgeText ? ` title="${badgeText}"` : ''}><span class="mode-label">${label}</span>${remaining[mode] ? `<span class="mode-unlock-badge" aria-hidden="true">${remaining[mode]}</span>` : ''}</button>`;
      })
      .join('')}</nav>`;
  };
  const launchLabel = () =>
    intent === 'freestyle'
      ? 'Start Freestyle →'
      : intent === 'eliminator'
        ? 'Start Eliminator →'
        : intent === 'interceptor'
          ? 'Start Interceptor →'
          : intent === 'time-trial'
            ? 'Start Time Trial →'
            : intent === 'practice'
              ? 'Start Practice →'
              : isSprint()
                ? 'Start Sprint →'
                : 'Start race →';
  const cupFinishPending = () =>
    sessionCup &&
    lastResults?.mode === 'cup' &&
    !lastResults.final &&
    game?.hasSession();
  const raceActions = () => {
    if (intent === 'cup') {
      const state = cupStore.snapshot().state;
      const requested = collectionLink?.cupId ?? (cupFromTour ? 'apex' : null);
      const blocked = requested && state && state.cupId !== requested;
      const message = blocked
        ? `<p class="cup-blocked" role="status">Finish or abandon ${currentCup().name} to enter ${cupDefinition(requested).name}.</p>`
        : '';
      const next = cupFinishPending()
        ? {
            action: 'cup-finish',
            label: 'View race finish →',
            detail: 'Finalizing standings',
          }
        : cupLaunch(state, selectedCup, sessionCup && game?.hasSession());
      return `<div class="race-actions"><button class="primary" data-action="${next.action}" ${cupConfirm ? 'disabled' : ''}><strong>${next.label}</strong><small>${next.detail}</small></button>${message}${state ? '' : difficultyControls()}</div>`;
    }
    if (customSource && !hasCustomSelection()) return '';
    const locked = !circuitAvailable(selected);
    const custom = customCourses.get(selected);
    const requirement = locked
      ? custom
        ? custom.reason || 'Checking this level…'
        : lockedLevelMessage(selected)
      : '';
    return `<div class="race-actions"><button class="primary" data-action="launch"${locked ? ' disabled aria-describedby="course-start-requirement"' : ''}><strong>${launchLabel()}</strong><small>${intent === 'freestyle' ? `${transferCount()} transfers · solo` : intent === 'interceptor' ? '3 allies · one target' : intent === 'eliminator' ? (isSprint() ? '10 racers · moving convoy' : '10 racers · last survivor') : intent === 'race' ? `${isSprint() ? '1 descent' : '2 laps'} · ${RACE_OPPONENTS.length} rivals` : isSprint() ? '1 descent' : intent === 'practice' ? 'Open laps' : 'Unlimited laps'}</small></button>${requirement ? `<p id="course-start-requirement" class="course-requirement" role="status">${escape(requirement)}</p>` : ''}${['race', 'eliminator', 'interceptor'].includes(intent) ? difficultyControls() : ''}</div>`;
  };
  const hasResumableSession = sessionNavigation.canResume;
  const sessionReturn = () => {
    if (
      (screen === 'settings' && settingsBack === 'editor') ||
      !hasResumableSession()
    )
      return '';
    const name =
      sessionEvent || sessionSpecialId || campaignCup()
        ? 'Campaign'
        : sessionCup
          ? 'Cup Race'
          : sessionIntent === 'freestyle'
            ? 'Freestyle'
            : sessionIntent === 'eliminator'
              ? 'Eliminator'
              : sessionIntent === 'interceptor'
                ? 'Interceptor'
                : sessionIntent === 'time-trial'
                  ? 'Time Trial'
                  : sessionIntent === 'practice'
                    ? 'Practice'
                    : 'Quick Race';
    const course = escape(loadedLevel().name);
    const label = `Resume ${name} · ${course}`;
    return `<button type="button" class="session-return" data-action="resume-session" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4-5 5 5 5M4 9h10a6 6 0 0 1 0 12h-2"/></svg><span class="session-return-copy"><strong>Resume ${name}</strong><small>${course}</small></span><span class="session-return-short" aria-hidden="true">Resume</span></button>`;
  };
  const toolMenu = () =>
    !tool
      ? ''
      : `<section class="developer-tools" aria-label="Level tools"><strong>${tool === 'jump' ? 'Contact test' : 'Route study'}</strong><p>${tool === 'jump' ? 'Start Practice to run the selected contact case. Pause to choose another case; R repeats it.' : 'View the complete route without scenery. Start a race or practice using the controls below.'}</p>${tool === 'shape' ? button('tool-view', 'View route') : ''}</section>`;
  function menuSelection(
    action,
    label,
    title,
    detail,
    disabled = false,
    marker = '›',
  ) {
    return `<button class="menu-selection" data-action="${action}"${disabled ? ' disabled' : ''}><span>${label}</span><div><strong>${escape(title)}</strong><small>${escape(detail)}</small></div><b aria-hidden="true">${marker}</b></button>`;
  }
  function updateOnlinePicker({
    track,
    craft,
    random,
    locked,
    showMaps,
    view,
  }) {
    const picker = shell.querySelector('.menu-track-picker');
    const grid = picker.querySelector('.circuit-grid');
    const detail = random
      ? 'Random map'
      : `${trackChallenge(track.id)} · ${isSprint(track.id) ? 'Downhill sprint' : 'Circuit'}`;
    shell.querySelector('.online-controls').innerHTML =
      menuSelection(
        'circuits',
        'Track',
        track.name,
        detail,
        locked,
        locked ? '' : '›',
      ) +
      menuSelection(
        'ship-step',
        'Ship',
        craft.name,
        craft.role + ' · Stock',
        locked,
        locked ? '' : '›',
      ) +
      view.actions;
    picker.querySelector('.online-header').innerHTML = view.header;
    picker.querySelector('.online-content').innerHTML = view.content;
    grid.hidden = !showMaps;
    if (showMaps) {
      for (const item of grid.querySelectorAll('[data-level]')) {
        const active = item.dataset.level === track.id;
        item.classList.toggle('selected', active);
        item.setAttribute('aria-pressed', String(active));
        item.tabIndex = active ? 0 : -1;
        item.querySelector('.track-selected').textContent = active ? '✓' : '';
      }
    }
    if (previewLevelId !== track.id || !picker.querySelector('.detail-image'))
      showDetail(track.id);
  }
  const usesStockShip = () =>
    ['time-trial', 'freestyle', 'interceptor'].includes(intent);
  const setupControls = (savedCup, cup) => {
    if (screen === 'online') return '<div class="online-controls"></div>';
    const selectedCraft = lockedCup()
      ? SHIPS.find((entry) => entry.id === savedCup.shipId)
      : selectedShip();
    const custom = customSource && !cup;
    let shipDetail = lockedCup() ? 'Locked for this cup' : selectedCraft.role;
    if (!usesStockShip() && profile().tuning[selectedCraft.id])
      shipDetail += ' · Tuned';
    if (cup?.id === 'apex' && !savedCup) {
      const fitted = equippedItems(profile(), selectedCraft.id).filter(Boolean);
      shipDetail =
        fitted.map((id) => equipmentById(id).name).join(' · ') ||
        'No equipment fitted';
    }
    const selectionName = cup
      ? cup.name
      : custom && !hasCustomSelection()
        ? 'Custom levels'
        : level().name;
    const selectionDetail = cup
      ? savedCup
        ? `${savedCup.results.length ? cupPositionText(savedCup) : 'Race 1'} · ${difficultyLabel(savedCup.difficulty)}`
        : `Starts at ${catalog.find((entry) => entry.id === cup.tracks[0]).name}`
      : custom
        ? hasCustomSelection()
          ? `${customCourses.get(selected).biome} · ${isSprint() ? 'Downhill' : 'Custom circuit'}`
          : 'Track library'
        : `${trackChallenge(selected)} · ${specialistMode(intent)?.label ?? (isSprint() ? 'Downhill sprint' : 'Circuit')}`;
    return (
      menuSelection(
        'circuits',
        cup ? 'Cup' : 'Track',
        selectionName,
        selectionDetail,
      ) +
      menuSelection(
        'ship-step',
        'Ship',
        selectedCraft.name,
        shipDetail,
        false,
        lockedCup() ? '—' : '›',
      ) +
      raceActions()
    );
  };
  const homeMenu = () => {
    const savedCup = cupStore.snapshot().state;
    const cup = intent === 'cup' && screen !== 'online' ? currentCup() : null;
    const back = collectionLink
      ? button('return-collection', '← Collection')
      : '';
    const trophyNotice = cupCollection.snapshot().notice;
    const notice = trophyNotice
      ? `<p class="cup-save" role="status">${escape(trophyNotice)}</p>`
      : '';
    if (cup) {
      const available = cups();
      const awards = cupCollection.snapshot().cups;
      const wins = available.filter(({ id }) => awards[id]).length;
      const remaining = remainingModeUnlocks(profile()).cup;
      return `<section class="race-menu cups-setup" aria-label="Cup setup">
        <header class="cups-heading"><h1>Cups</h1><span>${wins} / ${available.length} won${remaining ? `<small>${remaining} unlock${remaining === 1 ? '' : 's'} left</small>` : ''}</span>${back || (cupFromTour ? button('return-tour', '← Campaign') : '')}</header>
        ${setupControls(savedCup, cup)}${notice}
      </section>${!wideMenu.matches && cup.id === 'apex' ? cupPanel({ overview: true }) : ''}`;
    }
    return `<section class="race-menu" aria-label="Session setup">${back}${import.meta.env?.VN_EDITION === 'demo' ? '<p class="demo-edition">DEMO · Kestrel · 2 courses · Unlimited play</p>' : ''}${toolMenu()}${modePicker()}${setupControls(null, null)}<div class="menu-extras"><button data-action="records" aria-pressed="${screen === 'records'}">Time Trial records</button>${developer ? button('inspect', 'Ship inspector') : ''}</div>${notice}${import.meta.env?.VN_DESKTOP === true ? `<nav class="menu-links" aria-label="Application">${button('desktop-quit', 'Quit game')}</nav>` : ''}<div class="transfer-slot menu-transfer"></div></section>`;
  };
  function cupPanel({ withActions = false, overview = false }) {
    const cup = currentCup();
    return cupView({
      ...cupStore.snapshot(),
      collection: cupCollection.snapshot().cups,
      routes,
      catalog: circuits(),
      cups: cups(),
      cupId: selectedCup,
      shipId,
      difficulty: settings.difficulty,
      live: sessionCup && game?.hasSession(),
      confirm: cupConfirm,
      menu: {
        overview,
        eventArt: (id) => picture(route(id)) + routeArt(route(id)),
        hero: (title) =>
          cupHero(
            cup,
            title,
            cupCollection.snapshot().cups,
            overview ? '' : goalBadges(),
            {
              shipId,
              pilotStyle: profile().pilotStyle,
              state: cupStore.snapshot().state,
            },
          ),
        actions: withActions ? raceActions() : '',
      },
    });
  }
  const topNavigation = () => {
    const wordmark =
      '<span class="menu-wordmark">VERTICAL<span>//</span>NOVA</span>';
    if (firstPilot) return `<header class="menu-topbar">${wordmark}</header>`;
    const unlocked = fleetAvailable();
    const active = showingShip()
      ? 'garage-tab'
      : utilityPage()
        ? screen
        : intent === 'cup' && screen !== 'online'
          ? 'cup-hub'
          : 'race-tab';
    const saved = cupStore.snapshot().state;
    const status =
      saved && !cupComplete(saved)
        ? `${escape(cupDefinition(saved.cupId).name)} in progress`
        : '';
    const tabs = [
      ['career', 'Campaign'],
      ...(unlocked
        ? [
            ['race-tab', 'Quick Race'],
            ['cup-hub', 'Cups'],
          ]
        : []),
      ['garage-tab', 'Garage'],
      ...(unlocked && import.meta.env?.VN_EDITION !== 'demo'
        ? [['track-editor', 'Editor']]
        : []),
      ['settings', 'Settings'],
      ...(music ? [['tunes', 'Tunes']] : []),
    ];
    const switchCareer =
      career && onSwitchCareer
        ? '<button class="menu-switch-career" data-action="switch-career" aria-label="Switch career"><span>Switch<span class="menu-switch-career-suffix"> career</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 14-5-5 5-5M4 9h10a6 6 0 0 1 6 6v5"/></svg></button>'
        : '';
    const navigation = tabs
      .map(([action, label]) => {
        const pressed =
          action === 'tunes'
            ? 'aria-expanded="false" aria-controls="music-panel"'
            : `aria-pressed="${active === action}"`;
        const description =
          action === 'cup-hub' && status
            ? ` aria-describedby="active-cup-description" title="${status}"`
            : '';
        return `<button data-action="${action}" ${pressed}${description}>${label}${action === 'garage-tab' ? '<span class="garage-loading-line" aria-hidden="true" hidden></span>' : ''}</button>`;
      })
      .join('');
    return `<header class="menu-topbar">${wordmark}${sessionReturn()}<nav class="menu-top-tabs" aria-label="Main navigation">${navigation}${switchCareer}${unlocked && status ? `<span id="active-cup-description" class="sr-only">${status}</span>` : ''}</nav></header>`;
  };
  const headerObserver = new ResizeObserver(updateHeaderClearance);
  life.signal.addEventListener('abort', () => headerObserver.disconnect(), {
    once: true,
  });
  function updateHeaderClearance() {
    const header = shell.querySelector('.menu-topbar');
    if (header)
      shell.style.setProperty(
        '--menu-header-clearance',
        `${Math.ceil(header.getBoundingClientRect().bottom + 20)}px`,
      );
    // Size the preview from the viewport and fleet rail, independent of
    // console content, notices, and the outer page's current scroll offset.
    const studio = shell.querySelector('.garage-studio');
    if (studio)
      studio.style.setProperty(
        '--studio-top',
        `${Math.round(studio.getBoundingClientRect().top + shell.scrollTop)}px`,
      );
  }
  function mountMenuHeader() {
    headerObserver.disconnect();
    const header = shell.querySelector('.menu-topbar');
    if (header) {
      music?.setCompactMenu(true);
      updateHeaderClearance();
      headerObserver.observe(header);
      for (const row of shell.querySelectorAll('.garage-top, .garage-cup-lock'))
        headerObserver.observe(row);
    }
  }
  function renderMenu() {
    if (showingShip()) {
      const previousRail = shell.querySelector('.garage-side');
      shell.className = 'cinematic-menu garage-page';
      shell.innerHTML = `${topNavigation()}<main class="front-content dedicated-garage" aria-label="${previewFinish ? 'Pilots' : 'Ship garage'}">${shipPanel()}</main>`;
      menuBackdrop.mount(shell);
      const rail = shell.querySelector('.garage-side');
      if (
        previousRail &&
        rail &&
        previousRail.inert !== rail.inert &&
        !settings.reducedMotion &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        rail.animate(
          { opacity: rail.inert ? [1, 0] : [0, 1] },
          { duration: 160, easing: 'ease-out' },
        );
      mountMenuHeader();
      updateBindingButtons(shell, settings);
      mountShipPreview();
      mountTuning(shell, profileStore, () => {
        const footer = shell.querySelector('.garage-footer');
        const restart = canRestartWithLoadout(profile());
        if (
          restart !== !!footer.querySelector('[data-action="restart-loadout"]')
        )
          footer.innerHTML = garageFooter(garageNotice, restart);
      });
      shell.querySelector('.ship-transfer')?.append(transfer);
      updateStatus();
      desktopControls?.mount(shell);
      return;
    }
    if (!routes.length) {
      shell.className = 'cinematic-menu';
      shell.innerHTML = `${topNavigation()}<main class="front-content" data-preparing-circuits>
        <div role="status">${routesFailed ? 'Circuits could not load. ' + button('retry-circuits', 'Try again', true) : 'Preparing circuits…<span class="garage-loading-line" aria-hidden="true"></span>'}</div>
      </main>`;
      menuBackdrop.mount(shell);
      mountMenuHeader();
      desktopControls?.mount(shell);
      if (!routesFailed) void loadRoutes();
      else focusMenu('[data-action="retry-circuits"]');
      return;
    }
    const wide = wideMenu.matches;
    const online = screen === 'online';
    const picking = wide || screen !== 'home';
    const cup = !online && intent === 'cup';
    const records = screen === 'records';
    const backAction = records ? 'records-back' : 'home';
    const backLabel =
      records && recordsBack === 'results'
        ? '← Back to results'
        : !cup && !records && libraryEnabled()
          ? '← Back'
          : '← Back to setup';
    const pickerHeader = online
      ? '<div class="online-header"></div>'
      : wide
        ? records
          ? `<header class="picker-tabs"><h2 class="records-heading">Records</h2>${button('records-back', recordsBack === 'results' ? '← Results' : '← Back')}</header>`
          : ''
        : `<header class="picker-header">${button(backAction, backLabel)}</header>`;
    let pickerContent = !picking
      ? ''
      : records
        ? recordsView({
            records: readTrialRecords(careerStorage()),
            catalog: [
              ...circuits().filter((entry) => !eventTypeFor(entry.id)),
              ...customCourses.values(),
            ].filter((course) => !course.fileId || course.route),
            routes: [
              ...routes,
              ...[...customCourses.values()]
                .map((course) => course.route)
                .filter(Boolean),
            ],
            shipId: recordShip,
            trackId: recordTrack,
            heading: !wide,
            trackArt: (id) => picture(route(id)) + routeArt(route(id)),
          })
        : online
          ? circuitPanel(true)
          : cup
            ? cupPanel({ withActions: !wide })
            : (libraryEnabled() ? courseSources(customSource) : '') +
              (customSource
                ? customLevelPanel({
                    courses: customCourses,
                    selected,
                    loading: libraryLoading,
                    error: libraryError,
                    trackCard,
                  })
                : circuitPanel());
    if (records && hasBoards()) {
      const tracks = circuits().filter((t) => !eventTypeFor(t.id));
      const known = (id) => tracks.some((t) => t.id === id);
      board.track = known(recordTrack)
        ? recordTrack
        : known(selected)
          ? selected
          : tracks[0].id;
      board.ship = recordShip;
      board.start = isSprint(board.track)
        ? 'sprint'
        : board.start === 'flying'
          ? 'flying'
          : 'standing';
      pickerContent = boardPanel(
        board,
        tracks,
        platform.status.sample,
        pickerContent,
      );
    }
    shell.className = 'cinematic-menu';
    shell.innerHTML = `${topNavigation()}<main class="front-content menu-layout ${wide ? 'menu-wide' : 'menu-narrow'}${online ? ' online-layout' : ''}" data-page="${screen}">${wide || !picking || online ? homeMenu() : ''}${picking ? `<section class="menu-picker ${records ? 'menu-records-picker' : cup ? 'menu-cup-picker' : 'menu-track-picker'}" aria-label="${online ? 'Online racing' : records ? 'Time Trial records' : cup ? 'Cup selection' : 'Track selection'}">${pickerHeader}${pickerContent}</section>` : ''}</main>`;
    menuBackdrop.mount(shell);
    mountMenuHeader();
    if (records && hasBoards())
      void boards.load(shell.querySelector('.board-data'), board);
    if (online)
      lobby.mount(
        shell.querySelector('.online-controls'),
        shell.querySelector('.menu-track-picker'),
      );
    else if (
      !cup &&
      !records &&
      picking &&
      (!customSource || hasCustomSelection())
    )
      showDetail(selected);
    shell
      .querySelector('.menu-transfer, .track-transfer, .records-transfer')
      ?.append(transfer);
    updateLaunchSummary();
    updateStatus();
    desktopControls?.mount(shell);
  }
  function syncMenuBackdrop() {
    menuBackdrop.configure({
      active:
        !disposed &&
        !completion &&
        !completionPending &&
        !shell.hidden &&
        menuVisible(),
      paused: screen === 'loading',
      reducedMotion: settings.reducedMotion,
    });
  }
  function render() {
    if (disposed) return;
    if (shell.hidden || !(choosingSession() || utilityPage()))
      music?.setCompactMenu(false);
    headerObserver.disconnect();
    disposeControllerSettings?.();
    disposeControllerSettings = null;
    syncMenuBackdrop();
    if (shell.hidden) {
      if (screen === 'editor') shell.querySelector('.session-return')?.remove();
      return;
    }
    if (choosingSession()) {
      renderMenu();
      return;
    }
    if (screen === 'career') {
      shell.className = 'cinematic-menu utility-shell';
      shell.innerHTML = `${topNavigation()}<main class="front-content utility-page" data-page="career"><section class="utility-content" aria-label="Campaign and saves"></section></main>`;
      menuBackdrop.mount(shell);
      const slot = shell.querySelector('.utility-content');
      progressionMenu.mountCareer(slot);
      mountMenuHeader();
      desktopControls?.mount(shell);
      return;
    }
    shell.className =
      screen === 'settings'
        ? 'cinematic-menu utility-shell settings-page'
        : screen === 'loading'
          ? 'loading-page'
          : '';
    const title = {
      circuits: wideMenu.matches ? 'RACE SETUP' : 'SELECT CIRCUIT',
      setup: wideMenu.matches ? 'RACE SETUP' : 'CHOOSE SHIP',
      loading: workshopLoad
        ? 'TRACK WORKSHOP'
        : launchTarget === 'inspection'
          ? 'SHIP INSPECTOR'
          : 'PREPARING SESSION',
      settings: 'SETTINGS',
      results: 'SESSION COMPLETE',
      cup: 'CUP',
      records: 'TIME TRIAL RECORDS',
    }[screen];
    const headerAction =
      screen === 'settings'
        ? button('settings-back', '← Back')
        : screen !== 'loading'
          ? button('settings', 'Settings')
          : '';
    const headerLabel =
      screen === 'settings'
        ? `<h1 class="header-label">${title}</h1>`
        : `<span class="header-label">${title}</span>`;
    shell.innerHTML = `<header class="front-header"><button class="front-brand" data-action="home" aria-label="Vertical Nova setup">VERTICAL<span>//</span>NOVA</button>${headerLabel}${headerAction}</header><main class="front-content" data-page="${screen}"></main><footer class="front-footer"><span>${screen === 'circuits' ? 'ARROWS · BROWSE <i>/</i> ENTER · SELECT <i>/</i> TAB · CONTROLS' : `${sessionName(screen === 'results' ? loadedId : selected, screen !== 'results' && intent === 'practice').toUpperCase()} <i>/</i> ${escape((screen === 'results' ? loadedLevel() : level()).name.toUpperCase())}`}</span></footer>`;
    if (screen === 'loading' && (workshopLoad || launchTarget === 'inspection'))
      shell.querySelector('.front-footer span').textContent =
        workshopLoad?.kicker ?? 'SHIP INSPECTOR';
    if (screen === 'loading') menuBackdrop.mount(shell);
    const storyRun =
      screen === 'loading'
        ? pendingEvent
        : screen === 'results'
          ? sessionEvent
          : null;
    if (storyRun)
      shell.querySelector('.front-footer span').textContent =
        `Career · ${storyRun.name}`;
    if (screen === 'settings') {
      shell.innerHTML = `${topNavigation()}<main class="front-content utility-page" data-page="settings"><header class="utility-heading"><div><span class="kicker">PREFERENCES</span><h1>Settings</h1></div>${button('settings-back', '← Back')}</header><section class="utility-content"></section></main>`;
      menuBackdrop.mount(shell);
      mountMenuHeader();
    }
    const main = shell.querySelector('.front-content');
    let content =
      screen === 'settings' ? main.querySelector('.utility-content') : main;
    if (screen === 'loading') {
      const inspecting = launchTarget === 'inspection';
      const circuit = !inspecting && !workshopLoad;
      const loadingRoute = circuit
        ? (route() ??
          (pendingEvent && {
            preview: `assets/menu/${pendingEvent.track}.webp`,
          }))
        : workshopLoad?.route;
      const kicker =
        pendingEvent?.name ??
        workshopLoad?.kicker ??
        (inspecting ? 'PREPARING STUDIO' : 'LOADING CIRCUIT');
      const title =
        workshopLoad?.title ?? (inspecting ? 'Ship inspector' : level().name);
      content.innerHTML = `<section class="loading-copy menu-card">${loadingRoute ? `<div class="loading-card">${picture(loadingRoute, { hero: true })}${routeArt(loadingRoute)}</div>` : ''}<div class="transfer-slot loading-transfer"></div>${heading(kicker, escape(title))}${circuit ? `<div class="session-facts">${pendingEvent ? `${heatLength(pendingEvent).toUpperCase()} · 10 PILOTS · ${selectedShip().name}` : facts()}</div><div class="loading-rewards">${pendingEvent ? '' : goalBadges()}</div>` : ''}<div class="front-actions">${button('cancel', 'Cancel')}${button('retry', 'Try again', true)}</div></section>`;
    } else if (screen === 'settings') {
      content.innerHTML = `${settingsView(settings, {
        loadout: equippedItems(profile(), shipId),
        developer: parameters.get('dev') === '1',
        artPass,
        freestyle: intent === 'freestyle',
      })}`;
      disposeControllerSettings = bindSettingsPanel(content, {
        getSettings: () => settings,
        signal: life.signal,
      });
    } else if (screen === 'results' && lastResults?.mode === 'cup') {
      content.innerHTML = cupCelebration
        ? cupVictoryView(cupStore.snapshot().state, {
            ...cupCelebration,
            notice: cupCollection.snapshot().notice,
          })
        : !lastResults.final
          ? cupWaitingView(lastResults, resultShipId(lastResults))
          : cupView({
              ...cupStore.snapshot(),
              collection: cupCollection.snapshot().cups,
              routes,
              catalog,
              cupId: selectedCup,
              shipId,
              difficulty: settings.difficulty,
              live: sessionCup && game?.hasSession(),
              confirm: cupConfirm,
            });
      shell.querySelector('.front-footer span').textContent =
        `${currentCup().name} · ${currentCup()
          .tracks.map((id) => catalog.find((entry) => entry.id === id).name)
          .join(' → ')}`;
      const complete = cupComplete(cupStore.snapshot().state);
      if (campaignCup() || (IS_DEMO && complete && rewardStart)) {
        const back = content.querySelector(
          '[data-action="cup-hub"], [data-action="home"]',
        );
        if (back) {
          back.dataset.action = complete ? 'saga-back' : 'home';
          back.textContent = IS_DEMO
            ? 'Continue campaign →'
            : 'Back to Campaign';
        }
      }
    } else if (screen === 'results' && sessionEvent) {
      const passed = eventPassed(sessionEvent, lastResults);
      const rank = lastResults.standings.find(
        (row) => row.id === 'player',
      )?.position;
      const message = passed
        ? sagaDebrief(sessionEvent, rewardStart, profile(), rank)
        : `<p>${escape(eventObjective(sessionEvent))} to advance.</p>`;
      content.innerHTML = campaignResultsView({
        event: sessionEvent,
        courseName: loadedLevel().name,
        results: lastResults,
        message,
        actions: passed
          ? button('saga-back', 'Continue campaign →', true)
          : button('retry-race', 'Retry event', true) +
            button('saga-back', 'Back to campaign'),
      });
      updateResults(lastResults);
    } else if (screen === 'results' && lastResults?.mode === 'freestyle') {
      const r = lastResults;
      content.innerHTML = `<section class="result-panel freestyle-results">${heading('FREESTYLE / ' + escape(loadedLevel().name.toUpperCase()), r.playerValid ? `${r.medal}${r.improved ? ' · Personal best' : ''}` : 'Practice score · unranked')}<div class="fs-result-score">${r.score.toLocaleString()}</div><div class="fs-result-summary"><span><b>${r.bestChain}</b>best chain</span><span><b>${r.landed ?? r.legs.filter((leg) => leg.landed || leg.clean).length} / ${transferCount(loadedId)}</b>landed · ${r.clean} clean</span><span><b>${r.best?.toLocaleString() ?? '—'}</b>personal best</span></div><ol aria-label="Transfer scores">${r.legs.map((leg, i) => `<li><b>TRANSFER ${i + 1}</b><span>${escape(leg.reason)}${leg.tricks.length ? ' · ' + leg.tricks.map((k) => TRICKS[k].name).join(' + ') : ''}</span><span>${leg.bank ? '+' : ''}${leg.bank.toLocaleString()}</span></li>`).join('')}</ol><p class="results-note">${r.playerValid ? (r.improved ? (r.saved ? 'Personal best saved on this device.' : 'Best retained for this session; storage unavailable.') : 'Personal best unchanged.') : 'An incomplete route or manual recovery invalidated this record. Retry from the start for a ranked score.'}</p><div class="front-actions results-actions">${button('change', 'Race setup →', true)}${button('retry-race', 'Retry Freestyle')}</div></section>`;
    } else if (screen === 'results' && lastResults?.mode === 'eliminator') {
      content.innerHTML = eliminatorResultsView(lastResults, {
        courseName: loadedLevel().name,
        shipId: resultShipId(lastResults),
      });
    } else if (screen === 'results' && lastResults?.mode === 'interceptor') {
      content.innerHTML = interceptorResultsView(lastResults, {
        courseName: loadedLevel().name,
      });
    } else if (screen === 'results') {
      const sprint = isSprint(loadedId);
      const trial = lastResults?.mode === 'time-trial';
      const player = lastResults?.standings.find(
        (entry) => entry.id === 'player',
      );
      const title = trial
        ? !lastResults.playerValid
          ? 'Trial complete · unranked'
          : lastResults.improved
            ? lastResults.previousBest == null
              ? 'First personal best.'
              : 'New personal best.'
            : 'Time Trial complete.'
        : player?.position === 1
          ? 'Winner.'
          : 'Race finished.';
      content.innerHTML = `<section class="result-panel">${heading('FINISH / ' + escape(loadedLevel().name.toUpperCase()), title)}<div class="front-actions results-actions">${button('change', 'Race setup →', true)}${button('continue', 'Continue driving')}${button('retry-race', 'Retry Quick Race')}</div><div class="results-layout"><section class="result-personal"><span class="kicker">RACE TIME</span><strong>${stamp(lastResults?.playerTotalTime)}</strong><p>${sprint ? 'One descent' : `${lastResults.laps ?? 2} laps`} · ${escape(lastResults.difficulty ?? settings.difficulty)}</p><div class="lap-splits">${(lastResults?.playerLapTimes ?? []).map((t, i) => `<span>${sprint ? 'DESCENT' : `LAP ${i + 1}`}<b>${stamp(t)}</b></span>`).join('')}</div></section><section><ol class="results-list" aria-label="Race classification" tabindex="0"></ol><p class="results-note" role="status"></p></section></div></section>`;
      if (trial) {
        const r = lastResults;
        const signed = formatDelta;
        content.querySelector('.result-personal .kicker').textContent =
          r.playerValid ? 'TOTAL TIME' : 'UNRANKED RUN';
        content.querySelector('.result-personal > p').textContent =
          r.playerValid
            ? `${escape(SHIPS.find((ship) => ship.id === r.shipId)?.name ?? 'Selected ship')} · ${sprint ? 'One descent' : `${r.laps} lap${r.laps === 1 ? '' : 's'}`} · ${r.delta == null ? 'First completed trial' : `${signed(r.delta)} against previous best`}`
            : 'This run missed a required checkpoint. Retry for a ranked time.';
        const detail = content.querySelector('.results-list').parentElement;
        detail.innerHTML = `<p class="trial-best">PERSONAL BEST <b>${stamp(r.bestTime)}</b></p><h2 class="trial-split-title">Cumulative splits</h2><p class="trial-split-key">Elapsed time at each sector · − ahead / + behind previous best</p><ol class="trial-splits" aria-label="Cumulative splits against previous best">${r.splits.map((t, i) => `<li><span>${sprint ? '' : `L${Math.floor(i / 3) + 1} · `}S${(i % 3) + 1}</span><b>${stamp(t)}</b><span>${signed(r.splitDeltas[i])}</span></li>`).join('')}</ol><p class="results-note" role="status">${!r.playerValid ? 'Best and ghost unchanged.' : r.improved ? (r.saved.saved ? (r.saved.ghostSaved ? 'Best and personal ghost saved on this device.' : 'Best saved. Ghost could not be saved; storage may be full or the run exceeded 20 minutes.') : 'Storage unavailable. Best and ghost are kept for this page session only.') : r.ghostAvailable ? 'Personal best unchanged.' : 'Personal best unchanged. No compatible ghost is saved for this best.'}</p>`;
        const retry = content.querySelector('[data-action="retry-race"]');
        retry.textContent = 'Retry Time Trial';
        const records = content.querySelector('[data-action="continue"]');
        records.dataset.action = 'records';
        records.textContent = 'Time Trial records';
      } else updateResults(lastResults);
    }
    const resultPanel =
      screen === 'results'
        ? content.querySelector('.result-panel, .cup-results-panel')
        : null;
    if (resultPanel) {
      if (sessionSpecialId) {
        const back = resultPanel.querySelector('[data-action="change"]');
        const cleared = profile().specials.includes(sessionSpecialId);
        back.dataset.action = 'saga-back';
        back.textContent = cleared ? 'Continue Specials →' : 'Back to Specials';
        if (!cleared) {
          const retry = resultPanel.querySelector('[data-action="retry-race"]');
          retry.classList.add('primary');
          back.classList.remove('primary');
          back.before(retry);
        }
      }
      const showProgression =
        !IS_DEMO &&
        !loadedCustom &&
        (lastResults?.mode !== 'cup' || lastResults.final);
      let progression = '';
      if (showProgression) {
        if (!sessionEvent)
          progression += raceProgressView(
            rewardStart,
            profile(),
            rewardContext ?? {},
            lastResults,
          );
        progression += courseResultsView(
          rewardStart,
          profile(),
          catalog,
          sessionSpecialId,
        );
        progression += rewardsView(earnedRewards);
      }
      const actions = layoutResults(resultPanel, progression);
      if (showProgression && lastResults?.mode === 'cup') {
        const equipmentActions = actions?.matches('.front-actions')
          ? actions
          : actions?.querySelector('.front-actions');
        equipmentActions?.insertAdjacentHTML(
          'beforeend',
          button('equipment', 'Change equipment'),
        );
      }
    }
    const statusSlot = shell.querySelector('.transfer-slot');
    if (statusSlot) statusSlot.append(transfer);
    updateLaunchSummary();
    updateStatus();
    desktopControls?.mount(shell);
  }
  function updateGarageLoading() {
    const line = shell.querySelector('.garage-loading-line');
    if (!line) return;
    const busy =
      showingShip() && (previewStarting || shipPreview?.getState().loading);
    line.hidden = !busy;
    if (busy) line.parentElement.setAttribute('aria-busy', 'true');
    else line.parentElement.removeAttribute('aria-busy');
  }
  function disposeShipPreview() {
    previewGeneration++;
    previewStarting = false;
    shipPreview?.dispose();
    shipPreview = null;
  }
  // A deliberate pause on a cockpit control prepares just the selected hull.
  let seatTimer;
  function warmSeat(target) {
    if (!showingShip() || previewFinish) return;
    const button = target.closest(
      '.garage-layout .garage-pilots, [data-paint="channel"]:is([data-value="jacket"], [data-value="gloves"])',
    );
    if (!button) return;
    clearTimeout(seatTimer);
    seatTimer = setTimeout(() => {
      if (button.isConnected && button.matches(':hover, :focus-visible'))
        void shipPreview?.prepareSeat();
    }, 140);
  }
  function mountShipPreview() {
    const slot = shell.querySelector('.ship-preview-slot');
    if (!slot) return disposeShipPreview();
    if (shipPreview) {
      if (slot.firstElementChild !== shipPreview.element)
        slot.replaceChildren(shipPreview.element);
      const career = profile();
      const { id } = garageShip(career);
      if (
        previewFinish &&
        (firstPilot || directPilot || !fleetAvailable(career))
      ) {
        void shipPreview.setPilot(id, previewFinish, career.appearances?.[id]);
      } else
        void shipPreview.setShip(id, {
          licenseTier: licenseTier(career),
          appearance: career.appearances?.[id],
          pilotStyle:
            previewFinish ?? career.pilotStyle ?? PILOT_FINISHES[0].id,
          inspectingPilot: !!previewFinish,
          reducedMotion: settings.reducedMotion,
          channel: garageSection === 'appearance' ? paintChannel : null,
        });
      updateGarageLoading();
      return;
    }
    if (previewStarting) {
      updateGarageLoading();
      return;
    }
    previewStarting = true;
    updateGarageLoading();
    const token = ++previewGeneration;
    void import('./ship-preview.js')
      .then(async ({ createShipPreview }) => {
        // Let the Garage controls paint before the new studio bakes its lights.
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        if (
          token !== previewGeneration ||
          !showingShip() ||
          life.signal.aborted
        )
          return;
        shipPreview = createShipPreview({
          onLoadingChange: updateGarageLoading,
        });
        previewStarting = false;
        mountShipPreview();
      })
      .catch(() => {
        if (token !== previewGeneration || !showingShip()) return;
        previewStarting = false;
        updateGarageLoading();
        shell.querySelector('.ship-preview-slot').innerHTML =
          `<p role="status">Preview unavailable.</p>${button('retry-preview', 'Retry preview')}`;
      });
  }
  function showFinish(id) {
    if (!id || id === previewFinish) return;
    previewFinish = id;
    for (const item of shell.querySelectorAll('[data-finish]')) {
      item.dataset.preview = String(item.dataset.finish === id);
      if (item.dataset.finish === id)
        shell
          .querySelector('.ship-preview-slot')
          .style.setProperty(
            '--pilot-still',
            `url("${item.querySelector('.finish-swatch img').src}")`,
          );
    }
    mountShipPreview();
  }
  function changeGarageSection(section) {
    if (garageSection === section) return;
    paintChannel = 'primary';
    garageSection = section;
    garageNotice = '';
    render();
  }
  function paintShip(key, value) {
    const craft = garageShip();
    if (key === 'channel') {
      paintChannel = value;
    } else {
      const appearance = paintChange(
        profile(),
        craft.id,
        paintChannel,
        key,
        value,
      );
      if (!profileStore.setAppearance(craft.id, appearance)) return;
      if (key !== 'color' && ['jacket', 'gloves'].includes(paintChannel))
        paintChannel = 'primary';
    }
    refreshPaint(
      key === 'number'
        ? 'select[data-number]'
        : `[data-paint="${key}"][data-value="${value}"]`,
    );
  }
  function refreshPaint(focus, message) {
    mountShipPreview();
    const panel = shell.querySelector('.garage-pane');
    const career = profile();
    const craft = garageShip(career);
    shell.querySelector('.garage-liveries').innerHTML = liveryPanel(
      career,
      craft,
    );
    panel.innerHTML = appearancePanel(career, craft, paintChannel, lookSlot);
    focusMenu(focus);
    const status = profileStore.snapshot().notice || message;
    if (status) panel.querySelector('.paint-status').textContent = status;
  }
  function handleLook(action, value) {
    const { id, name } = garageShip();
    let message;
    if (action === 'slot') {
      lookSlot = Number(value);
      return refreshPaint(`[data-look="slot"][data-value="${lookSlot}"]`);
    }
    if (action === 'save') {
      if (!profileStore.saveLook(id, lookSlot)) return;
      message = `Saved ${name} look ${lookSlot + 1}.`;
    } else if (action === 'load') {
      if (!profileStore.loadLook(id, lookSlot)) return;
      message = `Loaded ${name} look ${lookSlot + 1}.`;
    } else if (action === 'reset') {
      if (!profileStore.setAppearance(id, null)) return;
      message = 'Factory colors restored. Saved looks kept.';
    }
    refreshPaint(`[data-look="${action}"]`, message);
  }
  function showDetail(id) {
    if (!circuitSelectable(id)) return;
    const l = customCourses.get(id) ?? catalog.find((l) => l.id === id),
      r = route(id),
      node = shell.querySelector('.circuit-hero');
    if (!node) return;
    previewLevelId = id;
    const preview =
      id !== selected && activeChallenge() ? '<strong>Preview</strong> · ' : '';
    node.innerHTML = `<div class="detail-image">${picture(l.fileId ? l : r, { hero: true })}${routeArt(r)}${screen === 'online' ? '' : goalBadges(id)}${trackBadge(id)}<div class="track-caption"><h2>${escape(l.name)}</h2><p>${preview}${l.fileId ? escape(l.biome) : trackChallenge(id)}${r ? ' · ' + (r.length / 1000).toFixed(2) + ' km' : ''}</p></div></div>`;
    const bossName = shell.querySelector('.event-boss-name');
    if (bossName) bossName.textContent = encounterBoss(id).name;
    const cadence = shell.querySelector('.cut-interval');
    if (cadence) cadence.textContent = `${l.cutInterval ?? 10} seconds`;
    const finishRule = shell.querySelector('.eliminator-finish-rule');
    if (finishRule)
      finishRule.textContent = isSprint(id)
        ? ' First to the lead deck also wins.'
        : '';
  }
  function showCupDetail(id) {
    const preview = shell.querySelector('.cup-card[data-preview]');
    if ((preview?.dataset.cup ?? selectedCup) === id) return;
    const cup = cupDefinition(id),
      node = shell.querySelector('.cup-menu-panel .cup-hero');
    if (!cup || !cupAvailable(id) || !node || cupStore.snapshot().state) return;
    preview?.removeAttribute('data-preview');
    if (id !== selectedCup)
      shell
        .querySelector(`.cup-card[data-cup="${id}"]`)
        ?.setAttribute('data-preview', '');
    node.outerHTML = cupHero(
      cup,
      escape(cup.name),
      cupCollection.snapshot().cups,
      goalBadges(selected, cup.id),
      { shipId, pilotStyle: profile().pilotStyle },
    );
  }
  async function checkSelection(course) {
    if (course.checked) return;
    const library = await raceLibrary();
    await library.check(course);
    if (
      !disposed &&
      selected === course.id &&
      customSource &&
      choosingSession()
    ) {
      const focus = focusSelector();
      render();
      focusMenu(focus);
    }
  }
  async function refreshCustomCourses({ preferred = lastCustom, focus } = {}) {
    const token = ++libraryGeneration;
    libraryLoading = true;
    libraryError = '';
    if (customSource) {
      render();
      focusMenu(focus);
    }
    try {
      const library = await raceLibrary();
      const entries = await library.list();
      if (disposed || token !== libraryGeneration) return;
      customCourses = entries;
      if (customSource) {
        const course =
          entries.get(preferred) ??
          [...entries.values()].find((entry) => !entry.reason) ??
          entries.values().next().value;
        if (course) {
          selected = lastCustom = course.id;
          await library.check(course);
        } else selected = racingTrack;
      }
    } catch (failure) {
      if (disposed || token !== libraryGeneration) return;
      libraryError = failure.message;
    } finally {
      if (!disposed && token === libraryGeneration) {
        libraryLoading = false;
        if (choosingSession()) {
          const restore = focusSelector() ?? focus;
          render();
          focusMenu(restore);
        }
      }
    }
  }
  function useGameTracks() {
    if (!customSource) return;
    ++libraryGeneration;
    libraryLoading = false;
    customSource = false;
    selected = racingTrack;
  }
  function returnFromWorkshop(toHome) {
    const destination = toHome ? null : workshopReturn;
    workshopReturn = null;
    if (destination) {
      customSource = true;
      setScreen(destination);
      void refreshCustomCourses({
        preferred: workshopDraft ? 'custom-' + workshopDraft.id : lastCustom,
        focus: '[data-action="custom-levels"]',
      });
    } else {
      setScreen('home');
      const focus = '[data-action="track-editor"]';
      if (customSource) void refreshCustomCourses({ focus });
      else focusMenu(focus);
    }
  }
  function selectCircuit(id) {
    if (screen === 'online') return lobby.selectTrack(id);
    if (!circuitSelectable(id)) return;
    invalidLevel = false;
    selected = id;
    const custom = customCourses.get(id);
    if (custom) {
      lastCustom = id;
      void checkSelection(custom);
    } else if (!eventTypeFor(id)) racingTrack = id;
    remember();
    render();
    shell
      .querySelector(`[data-level="${selected}"]`)
      ?.focus({ preventScroll: true });
  }
  function updateLaunchSummary() {
    const launch = shell.querySelector('[data-action="launch"]');
    if (launch)
      launch.setAttribute(
        'aria-label',
        `${launchLabel()} ${level().name}, ${selectedShip().name}${intent === 'race' ? `, ${settings.difficulty} opponents` : ''}`,
      );
  }
  function updateStatus() {
    if (disposed) return;
    const loading = screen === 'loading';
    const label = loading
      ? error ||
        (workshopLoad
          ? progress
          : `${launchTarget === 'inspection' ? 'Ship inspector' : level().name} · ${progress || 'Preparing session'}`)
      : preload.loading
        ? 'Preparing ships'
        : preload.failed?.length
          ? 'Ship preload incomplete'
          : preload.label;
    const fraction = loading
      ? workshopLoad
        ? workshopLoad.stages.indexOf(progress) /
          (workshopLoad.stages.length - 1)
        : launchTarget === 'inspection'
          ? [
              'Preparing studio',
              'Preparing ships',
              'Warming studio',
              'Ready',
            ].indexOf(progress) / 3
          : loadStep / (loadStages.length - 1)
      : preload.fraction;
    transfer.hidden = !(
      loading ||
      (choosingSession() &&
        (preload.ready < preload.total || preload.failed?.length))
    );
    transfer.querySelector('span').textContent = label;
    const meter = transfer.querySelector('progress');
    meter.value = fraction;
    meter.setAttribute('aria-label', label);
    meter.setAttribute(
      'aria-valuetext',
      loading ? progress : `${preload.ready} of ${preload.total} ships ready`,
    );
    transfer.classList.toggle(
      'failed',
      loading ? !!error : !!preload.failed?.length,
    );
    transfer.querySelector('.retry-fleet').hidden =
      loading || preload.loading || !preload.failed?.length;
    const retry = shell.querySelector('[data-action="retry"]');
    if (retry) retry.hidden = !error || !!invalidLevel;
  }
  function preloadUnlockedShips(ids, { retry = false } = {}) {
    if (!cacheModule || (!retry && ids.join() === preloadedShipIds.join()))
      return;
    preloadController?.abort();
    preloadController = new AbortController();
    preloadedShipIds = ids;
    unsubscribeCache?.();
    unsubscribeCache = cacheModule.subscribeShipCache((state) => {
      preload = state;
      updateStatus();
    }, ids);
    const first = selectedShip().id;
    const ordered = ids.includes(first)
      ? [first, ...ids.filter((id) => id !== first)]
      : ids;
    void cacheModule.preloadShips(ordered, preloadController.signal);
  }
  function resultShipId(data) {
    return data.shipId ?? game?.getSnapshot().vehicle?.shipId ?? shipId;
  }
  function updateResults(data) {
    if (disposed || !data) return;
    lastResults = data;
    if (
      ['time-trial', 'freestyle', 'eliminator', 'interceptor'].includes(
        data.mode,
      )
    )
      return;
    if (data.mode === 'cup') {
      if (cupCelebration && shell.querySelector('.cup-victory')) return;
      const key = JSON.stringify([
        data.final,
        data.standings.map((r) => [
          r.id,
          r.position,
          r.finished,
          r.valid,
          r.totalTime,
        ]),
      ]);
      if (key !== cupResultsKey) {
        const waiting = shell.querySelector('.cup-waiting');
        cupResultsKey = key;
        if (!data.final && waiting) {
          updateCupWaitingView(waiting, data, resultShipId(data));
          return;
        }
        const focused = focusSelector();
        render();
        if (data.final && waiting) {
          shell.scrollTop = 0;
          focusMenu(resultsFocusSelector());
        } else focusMenu(focused);
      }
      return;
    }
    const key = JSON.stringify(
      data.standings.map((e) => [
        e.id,
        e.position,
        e.finished,
        e.valid,
        e.totalTime,
      ]),
    );
    const list = shell.querySelector('.results-list');
    if (!list || (key === resultsKey && list.children.length)) return;
    resultsKey = key;
    renderStandings(shell, data, resultShipId(data));
  }
  // Serialize world creation/disposal. A cancelled factory must finish unwinding
  // before the next renderer can acquire GPU resources; music is never disposed here.
  async function prepare() {
    if (disposed) throw new DOMException('Disposed', 'AbortError');
    if (!circuitAvailable(selected, pendingEvent?.tutorial))
      throw new Error(lockedLevelMessage(selected));
    const custom = customCourses.get(selected);
    const worldKey = custom
      ? JSON.stringify([
          selected,
          custom.updatedAt,
          custom.route?.trackId,
          intent === 'race' ? 'field' : 'solo',
        ])
      : pendingEvent?.pickupPreset
        ? [selected, pendingEvent.pickupPreset].join('/')
        : selected;
    if (game && loadedWorldKey === worldKey && loadedId === selected)
      return game;
    if (pending?.worldKey === worldKey && !pending.signal.aborted)
      return pending.promise;
    const token = ++generation,
      id = selected,
      previous = pending?.promise;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    error = '';
    progress = 'Reading circuit';
    loadStep = 0;
    updateStatus();
    const promise = (async () => {
      await previous?.catch(() => {});
      await workshopClosing;
      await waitForLoadPaint(signal);
      game?.dispose();
      game = null;
      sessionCup = false;
      loadedId = null;
      gameHost.replaceChildren();
      loadedCustom = null;
      if (special && artPass) readArtView(parameters);
      const { createGame } = await import('../core/game.js');
      signal.throwIfAborted();
      const params =
        special || developer || tool
          ? new URLSearchParams(parameters)
          : new URLSearchParams();
      params.set('level', id);
      // An art pass inspects the finished environment, never a route study or
      // jump-test scene accidentally retained in a copied URL.
      if (artPass || inspectShip)
        for (const flag of runtimeEntryParameters) params.delete(flag);
      if (tool === 'jump') params.set('test', 'jump');
      if (tool === 'shape') params.set('review', 'shape');
      const gameOptions = {
        pickupPreset: pendingEvent?.pickupPreset,
        host: gameHost,
        shipId,
        licenseTier: artPass ? undefined : licenseTier(profile()),
        appearance: artPass ? undefined : profile().appearances?.[shipId],
        onShipStats:
          special || tool || custom ? undefined : profileStore.recordShipStats,
        contentAccess: contentAccess(),
        parameters: params,
        trialStorage: careerStorage(),
        ...(custom
          ? {
              customCourse: await (await raceLibrary()).read(custom),
              customMode: intent,
            }
          : {}),
        onAttempt() {
          if (platform.status.online)
            void platform.bridge
              .presence(
                'Racing · ' +
                  (catalog.find((c) => c.id === id)?.name ?? 'Practice'),
              )
              .catch(() => {});
          if (disposed || signal.aborted || token !== generation) return;
          beginRewardAttempt();
        },
        onTrialFinish(data) {
          if (
            !custom &&
            !sandbox &&
            !special &&
            !tool &&
            !disposed &&
            !signal.aborted &&
            token === generation
          )
            void boards.submit(id, data);
        },
        onTrialRecord(data) {
          if (custom || disposed || signal.aborted || token !== generation)
            return;
          const outcome = settleTrialRecord(profileStore, data, {
            trackId: id,
            getShipId: () => game?.getSnapshot().vehicle?.shipId ?? shipId,
          });
          earnedRewards.push(...outcome.rewards);
          // Circuit trials continue into the next lap and never enter results.
          // Their clean personal best is the completion event in its own right.
          const afterReward = outcome.completionEligible
            ? () => {
                if (screen === 'race' || screen === 'results')
                  void showCompletion();
              }
            : undefined;
          if (
            !game?.announceRewards?.(outcome.rewards, {
              onDismiss: afterReward,
            })
          )
            afterReward?.();
        },
        signal,
        onProgress(stage) {
          if (token === generation) {
            progress = stage;
            loadStep = Math.max(loadStep, loadStages.indexOf(stage));
            updateStatus();
          }
        },
        onHome(info) {
          if (disposed || signal.aborted || token !== generation) return;
          if (info?.error) {
            // After launch the menu owns Quick Race's selection again. Rebuild
            // the interrupted entry before rendering the retry prompt.
            if (screen === 'race' && sessionSpecialId) {
              stageSpecial(sessionSpecialId);
              launchBack = 'career';
              launchTarget = 'race';
            } else if (screen === 'race' && sessionEvent && heatSetup) {
              heatSetup.difficulty = game.getSnapshot().competition.difficulty;
              stageHeat(sessionEvent, heatSetup.shipId);
              launchBack = 'career';
              launchTarget = 'race';
            }
            controller?.abort();
            game?.dispose();
            game = null;
            loadedId = null;
            error = info.error.message;
            setScreen('loading');
          } else {
            if (
              (sessionEvent || sessionSpecialId || campaignCup()) &&
              screen === 'race'
            ) {
              if (sessionSpecialId) showSpecials(sessionSpecialId);
              else showSaga(sessionEvent);
              return;
            }
            if (['race', 'review'].includes(screen) && game?.hasSession()) {
              intent = sessionIntent;
              customSource = Boolean(custom);
              selected =
                custom && !customCourses.has(loadedId) ? racingTrack : loadedId;
              if (custom && selected !== loadedId) customSource = false;
              shipId = game.getSnapshot().ship.id;
            }
            const destination =
              inspectionBack ?? (screen === 'inspection' ? 'setup' : 'home');
            const fromInspector = inspectionBack !== null;
            inspectionBack = null;
            if (fromInspector && game && !game.hasSession())
              shipId = game.getSnapshot().ship.id;
            if (screen !== 'inspection' || inspectShip) leaveReview();
            setScreen(
              destination === 'home' && intent === 'cup' && wideMenu.matches
                ? 'cup'
                : destination,
            );
            if (fromInspector)
              shell
                .querySelector('[data-action="inspect"]')
                ?.focus({ preventScroll: true });
          }
        },
        onTunes: music
          ? () => {
              if (!disposed && !signal.aborted && token === generation)
                music.open(gameHost.querySelector('#pause-tunes'));
            }
          : null,
        onSettings() {
          if (disposed || signal.aborted || token !== generation) return;
          settingsBack = 'race';
          settingsFocus = null;
          setScreen('settings');
        },
        onCircuit(next) {
          if (disposed || signal.aborted || token !== generation) return;
          if (!circuitSelectable(next)) return;
          leaveReview();
          selected = next;
          const eventType = eventTypeFor(next);
          intent =
            eventType ??
            (['freestyle', 'eliminator', 'interceptor'].includes(intent)
              ? 'race'
              : intent);
          if (!eventType) racingTrack = next;
          previewLevelId = next;
          remember();
          setScreen('circuits');
        },
        onMode(mode) {
          if (disposed || signal.aborted || token !== generation) return;
          if (screen === 'loading') return;
          if (special && ['title', 'overview'].includes(mode)) {
            setScreen('review');
            return;
          }
          if (['racing', 'countdown', 'paused', 'fly'].includes(mode)) {
            game?.setSuspended(false);
            music?.setDriving(['racing', 'countdown'].includes(mode));
            if (screen !== 'results') {
              screen = 'race';
              shell.hidden = true;
              menuBackdrop.configure({
                active: false,
                reducedMotion: settings.reducedMotion,
              });
              gameHost.inert = false;
              document.body.dataset.screen = screen;
              updateStatus();
            }
          }
        },
        onCupRetry() {
          if (disposed || signal.aborted || token !== generation) return;
          if (sessionCup) cupStore.retry();
        },
        onResults(data, { present = true } = {}) {
          if (disposed || signal.aborted || token !== generation) return;
          if (present || data.mode !== 'cup' || !data.final) lastResults = data;
          if (!present && data.mode === 'cup' && !data.final) return;
          const settlingCup =
            data.mode === 'cup' &&
            data.final &&
            sessionCup &&
            !cupComplete(cupStore.snapshot().state);
          if (
            !custom &&
            !sandbox &&
            !special &&
            !tool &&
            ['race', 'cup'].includes(sessionIntent) &&
            data.standings?.some((row) => row.id === 'player' && row.finished)
          )
            void boards.award('VN_FINISH');
          const courseEvent = [
            'freestyle',
            'eliminator',
            'interceptor',
          ].includes(sessionIntent);
          const previous = courseEvent && !custom ? profile() : null;
          const outcome = custom
            ? { rewards: [] }
            : settleRaceResult(resultStores, data, {
                sessionIntent,
                sagaEvent: sessionEvent,
                specialId: sessionSpecialId,
                sessionCup,
                attemptId: sessionRewardId,
                courseId: id,
                getShipId: () => game?.getSnapshot().vehicle?.shipId ?? shipId,
              });
          earnedRewards.push(...outcome.rewards);
          const notices = [...outcome.rewards];
          const championship = settlingCup && cupStore.snapshot().state;
          if (cupComplete(championship)) {
            const cup = cupDefinition(championship.cupId);
            const fresh = outcome.celebration?.fresh;
            const won = Boolean(outcome.celebration);
            if (won && !sandbox && !special && !tool)
              void boards.award('VN_CUP');
            notices.unshift({
              id: `${won ? 'trophy' : 'championship'}-${cup.id}`,
              kind: 'trophy',
              label: fresh ? 'Trophy earned' : won ? 'Cup won' : 'Cup complete',
              rarity: won ? 3 : 1,
              name: cup.name,
              description: fresh
                ? 'Added to your Trophy Room.'
                : 'Final standings are ready.',
              iconURL: won ? cupArt(cup.id).trophy : undefined,
            });
          }
          if (previous) {
            const key = sessionSpecialId ? 'specials' : 'finishedCourses';
            const current = profile();
            if (!previous[key].includes(id) && current[key].includes(id)) {
              const mode = specialistMode(sessionIntent);
              const count = mode.levelIds.filter((course) =>
                current[key].includes(course),
              ).length;
              notices.push({
                id: `course-${id}`,
                kind: 'course',
                label: sessionSpecialId
                  ? 'Special complete'
                  : 'Course complete',
                rarity: 2,
                name: catalog.find((entry) => entry.id === id)?.name ?? id,
                description: `${mode.label} · ${count} / ${mode.levelIds.length} complete`,
              });
            }
          }
          if (notices.length) game?.announceRewards?.(notices);
          if (outcome.celebration) pendingCupCelebration = outcome.celebration;
          if (!present) {
            // Classification may finish while the race is paused in a menu.
            // Save its rewards immediately without replacing the current view.
            if (
              screen === 'home' ||
              screen === 'cup' ||
              (screen === 'career' && settlingCup)
            ) {
              const focused = document.activeElement?.matches(
                '[data-action="cup-finish"]',
              )
                ? '.race-actions > .primary'
                : focusSelector();
              render();
              focusMenu(focused);
            }
            return;
          }
          if (
            pendingCupCelebration &&
            data.final &&
            sessionCup &&
            cupStore.snapshot().state?.runId === pendingCupCelebration.runId
          ) {
            // The first eligible Apex win gets a single reveal. Defenses
            // and pre-qualification Cups wins keep the ordinary trophy.
            cupCelebration =
              !developer && pendingChampionship(profile())
                ? null
                : {
                    fresh: pendingCupCelebration.fresh,
                    delay: game?.celebrateCup() ?? 0.6,
                  };
            pendingCupCelebration = null;
          }
          if (screen === 'race' || screen === 'review') setScreen('results');
          else if (screen === 'results') updateResults(data);
          if (
            (outcome.completionEligible && !game?.rewardsPending) ||
            pendingChampionship(profile())
          )
            void showCompletion();
        },
      };
      let created;
      const startedHigh = settings.quality === 'high';
      try {
        created = await createGame(gameOptions);
      } catch (failure) {
        // Failed factories have finished releasing their world/context here.
        // Retry only once, and never turn a cancelled load into another race.
        if (
          failure.name !== 'GraphicsContextLostError' ||
          !startedHigh ||
          signal.aborted ||
          token !== generation
        )
          throw failure;
        saveSettings({ quality: 'low' });
        progress = 'Retrying with Low graphics';
        loadStep = 0;
        updateStatus();
        await waitForLoadPaint(signal);
        created = await createGame(gameOptions);
      }
      if (signal.aborted || token !== generation) {
        created.dispose();
        throw new DOMException('Cancelled', 'AbortError');
      }
      game = created;
      loadedCustom = custom;
      loadedWorldKey = worldKey;
      loadedId = id;
      sessionNavigation.sync(screen, { inspector: !!inspector });
      updateStatus();
      return game;
    })()
      .catch((cause) => {
        if (cause?.name === 'AbortError') throw cause;
        // Three's image loader can reject with a DOM event. The loading
        // screen needs a message to expose Retry after the renderer closes.
        const failure = cause?.message
          ? cause
          : new Error('A circuit asset could not be loaded. Try again.', {
              cause,
            });
        if (token === generation) {
          error = failure.message;
          updateStatus();
        }
        throw failure;
      })
      .finally(() => {
        if (pending?.token === token) pending = null;
      });
    pending = { worldKey, promise, signal, token };
    return promise;
  }
  async function loadView(target, enter) {
    if (launching || !circuitAvailable(selected, pendingEvent?.tutorial))
      return;
    // A retry from Loading keeps the original menu view as its destination.
    if (
      choosingSession() ||
      screen === 'career' ||
      screen === 'cup' ||
      screen === 'results'
    ) {
      launchBack =
        screen === 'career'
          ? 'career'
          : intent === 'cup'
            ? cupLaunchPage
            : screen;
      launchFocus = focusSelector();
    }
    launching = true;
    launchTarget = target;
    const attempt = ++launchGeneration;
    if (target === 'race') music?.startWithGame();
    error = '';
    progress = 'Reading circuit';
    loadStep = 0;
    setScreen('loading');
    try {
      const current = await prepare();
      if (attempt !== launchGeneration || screen !== 'loading') return;
      current.configure(settings);
      if (target === 'race') {
        sessionCup = false;
        sessionEvent = null;
        sessionSpecialId = null;
        current.prepareSession();
      }
      if (
        !current.hasSession() &&
        !(await current.selectShip(
          shipId,
          licenseTier(profile()),
          profile().appearances?.[shipId],
        ))
      )
        throw new Error('Ship could not be loaded. Try again.');
      if (attempt !== launchGeneration || screen !== 'loading') return;
      enter(current);
    } catch (e) {
      if (attempt === launchGeneration && e.name !== 'AbortError') {
        error = e.message;
        updateStatus();
      }
    } finally {
      if (attempt === launchGeneration) launching = false;
    }
  }
  function showWorkshopLoad(load) {
    workshopLoad = load;
    error = '';
    progress = load.stages[0];
    setScreen('loading');
  }
  function failWorkshopLoad(failure) {
    if (!workshopLoad) return;
    const reason = failure?.message || 'Loading could not finish.';
    error = /webgl|graphics context/i.test(reason)
      ? 'The 3D renderer could not start. Check graphics acceleration, then try again.'
      : /failed to fetch|networkerror|load failed/i.test(reason)
        ? 'The game assets could not load. Check your connection and try again.'
        : reason;
    updateStatus();
    focusMenu('[data-action="retry"]');
  }
  function finishWorkshopLoad() {
    if (!workshopLoad) return;
    workshopLoad = null;
    error = '';
    setScreen('editor');
  }
  function releaseWorkshop() {
    workshopGeneration++;
    workshopPending = null;
    // Returning from the recovery prompt must preserve the choice at next entry.
    if (workshop && !workshop.getState().recoveryAvailable)
      workshopDraft = workshop.getDocument();
    const closing = workshop?.dispose();
    if (closing) {
      const settled = Promise.resolve(closing).finally(() => {
        if (workshopClosing === settled) workshopClosing = null;
      });
      workshopClosing = settled;
    }
    workshop = null;
    workshopHost.remove();
  }
  function closeWorkshop(_document, { toHome = false } = {}) {
    releaseWorkshop();
    workshopLoad = null;
    error = '';
    returnFromWorkshop(toHome);
  }
  async function openWorkshop() {
    if (
      import.meta.env?.VN_EDITION === 'demo' ||
      !fleetAvailable() ||
      workshopPending
    )
      return;
    game?.setSuspended(true);
    host.prepend(workshopHost);
    if (workshop) {
      setScreen('editor');
      workshop.resume();
      return;
    }
    const token = ++workshopGeneration;
    showWorkshopLoad({
      title: 'Track Workshop',
      kicker: 'OPENING WORKSHOP',
      stages: ['Opening editor', 'Building world', 'Ready'],
      cancel: closeWorkshop,
      retry() {
        releaseWorkshop();
        void openWorkshop();
      },
    });
    const promise = (async () => {
      await waitForLoadPaint(life.signal);
      if (token !== workshopGeneration) return;
      const { createWorkshop } = await import('../editor/workshop.js');
      await workshopClosing;
      if (disposed || token !== workshopGeneration) return;
      workshopHost.replaceChildren();
      progress = 'Building world';
      updateStatus();
      workshop = createWorkshop(workshopHost, {
        document: workshopDraft,
        shipId,
        licenseTier: licenseTier(profile()),
        appearance: profile().appearances?.[shipId],
        onExit: closeWorkshop,
        onDriving: (driving) => music?.setDriving(driving),
        onTunes: music ? (opener) => music.open(opener) : null,
        onTestLoading(options) {
          showWorkshopLoad({
            ...options,
            kicker: 'TEST DRIVE',
            stages: loadStages,
          });
        },
        onTestProgress(stage) {
          progress = stage;
          updateStatus();
        },
        onTestLoaded: finishWorkshopLoad,
        onTestFailure: failWorkshopLoad,
        onSettings() {
          settingsBack = 'editor';
          settingsFocus = null;
          setScreen('settings');
        },
      });
      await workshop.ready;
      if (disposed || token !== workshopGeneration) return;
      finishWorkshopLoad();
      workshop.focusWorkspace();
    })()
      .catch((failure) => {
        if (disposed || token !== workshopGeneration) return;
        failWorkshopLoad(failure);
      })
      .finally(() => {
        if (workshopPending === promise) workshopPending = null;
      });
    workshopPending = promise;
    await promise;
  }
  function setInspectorURL(active) {
    if (import.meta.env?.VN_DESKTOP) return;
    const url = new URL(location.href);
    if (active) url.searchParams.set('inspect', '1');
    else url.searchParams.delete('inspect');
    history.replaceState(history.state, '', url);
  }
  function closeInspector() {
    const destination = inspectionBack ?? launchBack;
    if (inspector) shipId = inspector.getSnapshot().ship.id;
    sounds?.unmount();
    inspectorController?.abort();
    inspector?.dispose();
    inspector = null;
    inspectionBack = null;
    setInspectorURL(false);
    inspectorHost.remove();
    host.prepend(gameHost);
    if (special) leaveReview();
    setScreen(destination);
    shell
      .querySelector('[data-action="inspect"]')
      ?.focus({ preventScroll: true });
  }
  async function openInspector() {
    if (launching) return;
    if (choosingSession()) {
      launchBack = screen;
      launchFocus = focusSelector();
    }
    launching = true;
    launchTarget = 'inspection';
    setInspectorURL(true);
    const attempt = ++launchGeneration;
    const previous = inspectorPending;
    inspectorController?.abort();
    inspectorController = new AbortController();
    const signal = inspectorController.signal;
    error = '';
    progress = 'Preparing studio';
    setScreen('loading');
    // Keep a retained race suspended and detached while the independent studio
    // owns the visible UI. It is restored, unchanged, when the studio closes.
    gameHost.remove();
    host.prepend(inspectorHost);
    inspectorHost.inert = true;
    const promise = (async () => {
      await previous?.catch(() => {});
      await waitForLoadPaint(signal);
      const { createInspector } = await import('../ships/inspector.js');
      signal.throwIfAborted();
      return createInspector({
        host: inspectorHost,
        getProfile: profile,
        ownsShip,
        shipId,
        licenseTier: licenseTier(profile()),
        settings,
        signal,
        onProgress(stage) {
          if (attempt !== launchGeneration) return;
          progress = stage;
          updateStatus();
        },
        onBack: closeInspector,
      });
    })();
    inspectorPending = promise;
    try {
      const current = await promise;
      if (attempt !== launchGeneration || screen !== 'loading') {
        current.dispose();
        return;
      }
      inspector = current;
      inspectionBack = launchBack;
      inspectorHost.inert = false;
      setScreen('inspection');
      void mountSounds();
      inspectorHost
        .querySelector('#inspect-back')
        ?.focus({ preventScroll: true });
    } catch (cause) {
      if (attempt === launchGeneration && cause.name !== 'AbortError') {
        error = cause.message;
        updateStatus();
      }
    } finally {
      if (inspectorPending === promise) inspectorPending = null;
      if (attempt === launchGeneration) launching = false;
    }
  }
  function launch() {
    return loadView('race', (current) => {
      sessionIntent = intent;
      sessionEvent = pendingEvent;
      sessionSpecialId = pendingSpecialId;
      beginRewardAttempt();
      const career = profile();
      if (sessionEvent) {
        heatSetup ??= {
          shipId,
          build: sessionBuild(career, shipId, { event: sessionEvent }),
          rivals: ['delivery', 'debut', 'canopy', 'pursuit'].includes(
            sessionEvent.id,
          )
            ? { equipmentPool: [] }
            : sessionRivalSetup(career, shipId),
        };
        current.setBuild?.(heatSetup.build, { rivals: heatSetup.rivals });
      } else {
        heatSetup = null;
        current.setBuild?.(
          sessionBuild(career, shipId, {
            stock: usesStockShip(),
          }),
          {
            rivals: ['race', 'cup', 'eliminator'].includes(intent)
              ? sessionRivalSetup(career, shipId)
              : null,
          },
        );
      }
      if (tool === 'jump' && parameters.has('case'))
        current.selectPlaytestCase(parameters.get('case'));
      setScreen('race');
      if (sessionEvent) {
        current.startHeat({
          gridOrder: eventGrid(sessionEvent),
          difficulty: heatSetup.difficulty,
        });
        restoreSetup();
        return;
      }
      if (tool === 'jump') {
        sessionIntent = 'practice';
        current.start();
        return;
      }
      if (intent === 'cup') {
        const state = cupStore.snapshot().state;
        const cup = cupDefinition(state.cupId);
        sessionCup = true;
        current.startCup({
          cupId: cup.id,
          fromCampaign: campaignCup(),
          difficulty: state.difficulty,
          eventIndex: state.eventIndex,
          eventCount: cup.tracks.length,
          gridOrder: cupGridOrder(state),
        });
      } else if (intent === 'time-trial') current.timeTrial();
      else if (intent === 'practice') current.practice();
      else current.start({ fromCampaign: !!sessionSpecialId });
      if (sessionSpecialId) restoreSetup();
    });
  }
  function cancel(destination = invalidLevel ? 'home' : launchBack) {
    if (workshopLoad) return workshopLoad.cancel();
    restoreSetup();
    if (launchTarget === 'inspection') setInspectorURL(false);
    generation++;
    launchGeneration++;
    launching = false;
    controller?.abort();
    inspectorController?.abort();
    inspectorHost.remove();
    host.prepend(gameHost);
    error = '';
    progress = '';
    if (special) leaveReview();
    setScreen(destination);
    focusMenu(launchFocus);
  }
  function leaveReview() {
    if (!special) return;
    special = false;
    generation++;
    launchGeneration++;
    controller?.abort();
    game?.dispose();
    game = null;
    loadedId = null;
    remember();
  }
  async function launchSpecial() {
    if (inspectShip) return openInspector();
    const attempt = ++launchGeneration;
    setScreen('loading');
    try {
      const current = await prepare();
      if (attempt !== launchGeneration || screen !== 'loading') return;
      setScreen('review');
      if (!import.meta.env?.VN_DESKTOP && artPass) {
        current.setFlyView(readArtView(parameters));
        current.openDevTools();
      }
    } catch (cause) {
      if (attempt === launchGeneration && cause.name !== 'AbortError') {
        error = cause.message;
        setScreen('loading');
      }
    }
  }
  function startPilotSelection() {
    firstPilot = true;
    directPilot = false;
    selectedFinish = previewFinish = PILOT_FINISHES[0].id;
    setScreen('setup');
    focusMenu(garageChoice());
  }
  function openGarage({ pilots = false } = {}) {
    if (showingShip()) {
      if (previewFinish) return showGaragePilots(false);
      focusPicker();
      return;
    }
    garageBack = ['home', 'circuits', 'cup', 'records', 'career'].includes(
      screen,
    )
      ? screen
      : intent === 'cup'
        ? 'cup'
        : 'home';
    garageFocus = focusSelector();
    garageNotice = '';
    garageSection = 'equipment';
    lookSlot = 0;
    paintChannel = 'primary';
    bestsPage = 0;
    directPilot = pilots;
    selectedFinish = previewFinish = pilots ? profile().pilotStyle : null;
    setScreen('setup');
    if (pilots || !fleetAvailable()) shell.scrollTop = 0;
    focusMenu(garageChoice());
  }
  function showGaragePilots(open) {
    directPilot = false;
    selectedFinish = previewFinish = open ? profile().pilotStyle : null;
    render();
    shell.scrollTop = 0;
    focusMenu(open ? garageChoice() : '[data-action="pilots"]');
  }
  function closeGarage() {
    setScreen(garageBack);
    focusMenu(garageFocus ?? '.menu-selection[data-action="ship-step"]');
  }
  function goHome() {
    if (showingShip()) {
      if (firstPilot) return focusMenu('[data-action="pilots-finish"]');
      if (previewFinish && !directPilot) return showGaragePilots(false);
      closeGarage();
      return;
    }
    const previous = screen;
    if (screen === 'loading') {
      cancel('home');
      return;
    }
    if (previous === 'results' && lastResults?.mode === 'cup')
      return campaignCup() ? actions['saga-back']() : openCup();
    if (game) game.returnToSetup();
    else leaveReview();
    setScreen('home');
    if (['circuits', 'setup', 'cup'].includes(previous))
      focusMenu(
        `.menu-selection[data-action="${previous === 'setup' ? 'ship-step' : 'circuits'}"]`,
      );
  }
  function openCup(fromTour = false) {
    if (fromTour || intent !== 'cup' || screen === 'career')
      cupFromTour = fromTour;
    useGameTracks();
    intent = 'cup';
    if (game?.hasSession()) game.returnToSetup();
    cupConfirm = null;
    setScreen(wideMenu.matches ? 'cup' : 'home');
    focusMenu('[data-action="cup-hub"]');
  }
  function launchCup() {
    const state = cupStore.snapshot().state;
    if (!state) return;
    // Next race, retry and a loadout restart keep the original launch page.
    if (screen !== 'results' && screen !== 'setup')
      cupLaunchPage =
        screen === 'career' && state.cupId === 'apex' ? 'career' : 'cup';
    useGameTracks();
    selected = cupDefinition(state.cupId).tracks[state.eventIndex];
    shipId = state.shipId;
    intent = 'cup';
    if (cupLaunchPage === 'cup') remember();
    void launch();
  }
  function clearCupSession() {
    if (sessionCup) {
      sessionCup = false;
      pendingCupCelebration = null;
      game?.prepareSession();
    }
  }
  function abandonCup(state) {
    clearCupSession();
    selectedCup = state.cupId;
    cupStore.abandon();
  }
  function clearCompletedCup() {
    const state = cupStore.snapshot().state;
    if (!cupComplete(state)) return;
    abandonCup(state);
    lastResults = null;
    cupConfirm = null;
  }
  function chooseMode(mode, preferred) {
    if (!supportsCustomLevels(mode)) useGameTracks();
    else if (customCourses.has(selected)) customSource = true;
    if (eventTypeFor(selected))
      eventSelections.set(eventTypeFor(selected), selected);
    if (['freestyle', 'eliminator', 'interceptor'].includes(mode)) {
      const available = previewCircuits().filter(
        (entry) => eventTypeFor(entry.id) === mode,
      );
      if (!available.length) return;
      if (!eventTypeFor(selected)) racingTrack = selected;
      const remembered = preferred ?? eventSelections.get(mode);
      selected =
        available.find((entry) => entry.id === remembered)?.id ??
        available[0].id;
    } else if (preferred) selected = preferred;
    else if (eventTypeFor(selected))
      selected = circuitAvailable(racingTrack)
        ? racingTrack
        : circuits().find((entry) => !eventTypeFor(entry.id)).id;
    previewLevelId = selected;
    intent = mode;
    remember();
    cupConfirm = null;
    if (!choosingSession()) game?.returnToSetup();
    setScreen('home');
    focusMenu(`[data-action="${mode === 'race' ? 'quick-race' : mode}"]`);
  }
  function careerBack() {
    if (collectionLink) return returnToCollection();
    if (
      sagaTab === 'story' &&
      sagaChapter === 'apex' &&
      chapterHeats.get('apex') != null
    )
      return sagaSection(
        'story',
        null,
        '[data-apex-round][aria-current]',
        'apex',
      );
    if (
      sagaTab === 'story' &&
      document.activeElement?.closest('.saga-tour .saga-cta')
    )
      return focusMenu('.saga-tour .gallery-heat[aria-pressed="true"]');
    if (
      sagaTab === 'story' &&
      sagaChapter !== 'tour' &&
      sagaPreview() !== null
    ) {
      if (tourOpen(profile()))
        return sagaSection('story', null, '[data-chapter="trials"]', 'tour');
      if (!IS_DEMO && !eventAvailable(selectedEvent(), profile()))
        return actions['saga-current']();
    }
    closeUtility(campaignOrigin.screen, campaignOrigin.focus);
  }
  function focusCampaign(target = sagaFocus) {
    focusMenu(target);
    // On touch, open at the chapter heading instead of scrolling past it
    // to the first unsigned contract or the start button.
    if (
      target === sagaFocus &&
      shell.scrollTop > 0 &&
      matchMedia('(pointer: coarse)').matches &&
      !usingPad()
    )
      (
        shell.querySelector('[data-chapter][aria-expanded="true"]') ??
        shell.querySelector('.saga-heading')
      )?.scrollIntoView({ block: 'start' });
  }
  function selectStory(preview = null, chapter = null) {
    sagaTab = 'story';
    sagaChapter = IS_DEMO
      ? null
      : campaignChapter(
          profile(),
          ['apex', 'specials'].includes(chapter) ? null : preview,
          chapter,
        );
    chapterHeats.set(sagaChapter, preview);
  }
  function showSaga(event) {
    collectionLink = null;
    campaignOrigin = campaignHome;
    selectStory(event ? SAGA.indexOf(event) : null);
    setScreen('career');
    focusCampaign();
  }
  function showSpecials(id) {
    collectionLink = null;
    campaignOrigin = campaignHome;
    selectStory(id, 'specials');
    setScreen('career');
    focusCampaign();
  }
  function toggleChapter(id) {
    const chapter = sagaChapter === id ? 'closed' : id;
    const preview =
      chapterHeats.get(chapter) ??
      (chapter === 'trials' && tourOpen(profile()) ? 0 : null);
    sagaSection('story', preview, `[data-chapter="${id}"]`, chapter);
  }
  function sagaSection(tab, preview = null, focus, chapter = null) {
    const galleries = new Map();
    if (
      !IS_DEMO &&
      tab === 'story' &&
      !settings.reducedMotion &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      // The menu is replaced on selection, so CSS transitions alone cannot
      // interpolate the widths of the same gallery's cards.
      for (const selector of ['.saga-trials', '.tour-rounds', '.apex-rounds']) {
        const grid = shell.querySelector(selector);
        if (grid)
          galleries.set(selector, getComputedStyle(grid).gridTemplateColumns);
      }
    }
    collectionLink = null;
    if (tab === 'story') selectStory(preview, chapter);
    else sagaTab = tab;
    render();
    const target =
      preview !== null
        ? `[data-beat="${preview}"]`
        : tab === 'story'
          ? sagaFocus
          : `[data-action="saga-${tab}"]`;
    focusCampaign(focus ?? target);
    for (const [selector, before] of galleries) {
      const grid = shell.querySelector(selector);
      if (!grid) continue;
      const style = getComputedStyle(grid);
      const after = style.gridTemplateColumns;
      if (before === after) continue;
      // Keep the row steady while a newly revealed brief wraps mid-expansion.
      const rows = style.gridTemplateRows;
      grid.animate(
        {
          gridTemplateColumns: [before, after],
          gridTemplateRows: [rows, rows],
        },
        { duration: 240, easing: 'cubic-bezier(.2,.72,.22,1)' },
      );
    }
  }
  function returnToCollection() {
    const item = collectionLink?.id;
    collectionLink = null;
    sagaTab = 'collection';
    setScreen('career');
    focusMenu(
      shell.querySelector(`[data-collection-item="${item}"]`) ??
        '[data-action="saga-collection"]',
    );
  }
  function openLinkedCup(id, fromTour) {
    clearCompletedCup();
    // Shortcuts must never replace an active series.
    selectedCup = cupStore.snapshot().state?.cupId ?? id;
    openCup(fromTour);
    if (selectedCup !== id && !wideMenu.matches) setScreen('cup');
    focusMenu('.race-actions > .primary');
  }
  function openCollectionGoal(id) {
    const state = profile();
    const target = collectionTarget(state, id);
    if (!target) return;
    if (target.mode === 'campaign') {
      sagaSection(
        'story',
        target.event ? SAGA.indexOf(target.event) : null,
        sagaFocus,
      );
      collectionLink = { id };
      return;
    }
    collectionLink = { id, cupId: target.cupId };
    if (target.mode === 'cup') return openLinkedCup(target.cupId, false);
    useGameTracks();
    let preferred = target.levelId;
    if (
      target.mode === 'time-trial' &&
      (eventTypeFor(selected) || state.trialTracks.includes(selected))
    )
      preferred = circuits().find(
        ({ id }) => !eventTypeFor(id) && !state.trialTracks.includes(id),
      )?.id;
    chooseMode(target.mode, preferred);
  }
  function playCampaignCup(id) {
    if (!cupAvailable(id)) return;
    const saved = cupStore.snapshot().state;
    if (saved && saved.cupId !== id && !cupComplete(saved))
      return openLinkedCup(id, true);
    if (cupFinishPending() && saved?.cupId === id)
      return actions['cup-finish']();
    clearCompletedCup();
    cupFromTour = false;
    cupConfirm = null;
    selectedCup = id;
    const next = cupLaunch(cupStore.snapshot().state, id);
    return actions[next.action]();
  }
  function startOutsideCup(start) {
    if (
      !sessionCup ||
      !sessionNavigation.canResume() ||
      currentCup().id !== 'apex'
    )
      return start();
    // Ask before staging a loaner or changing the selected circuit. Cancelling
    // must leave the suspended simulation and both menu selections untouched.
    const dialog = document.createElement('dialog');
    dialog.className = 'cup-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'leave-apex-title');
    dialog.setAttribute('aria-describedby', 'leave-apex-description');
    dialog.innerHTML = `<div class="menu-card cup-dialog-card">
      <h2 id="leave-apex-title">Leave this Apex round?</h2>
      <p id="leave-apex-description">When you return, ${escape(loadedLevel().name)} will restart from the grid. You’ll keep your completed rounds and points.</p>
      <form method="dialog" class="front-actions"><button autofocus>Cancel</button><button class="primary" value="leave">Leave round</button></form>
    </div>`;
    dialog.onclose = () => {
      if (!dialog.isConnected || disposed) return;
      dialog.remove();
      if (dialog.returnValue === 'leave') start();
    };
    shell.append(dialog);
    dialog.showModal();
  }
  function playSpecial() {
    if (screen !== 'career' || sagaChapter !== 'specials' || launching) return;
    const id = chapterHeats.get('specials');
    if (!specialAvailable(profile(), id) || !circuitAvailable(id)) return;
    if (sessionSpecialId === id && sessionNavigation.canResume())
      return actions['resume-session']();
    clearCompletedCup();
    startOutsideCup(() => {
      stageSpecial(id);
      void launch();
    });
  }
  function playEvent() {
    if (screen !== 'career' || launching) return;
    const event = selectedEvent();
    if (!event) {
      if (IS_DEMO) chooseMode('race');
      return;
    }
    if (!eventAvailable(event, profile())) return;
    if (event.cup) return playCampaignCup(event.cup);
    clearCompletedCup();
    if (sessionEvent === event && sessionNavigation.canResume())
      return actions['resume-session']();
    startOutsideCup(() => {
      heatSetup = null;
      stageHeat(event, event.ship ?? shipId);
      void launch();
    });
  }
  function closeUtility(origin, focus) {
    if (!fleetAvailable() && origin === 'home') {
      showSaga();
      focusMenu('.menu-top-tabs [data-action="career"]');
      return;
    }
    const destination =
      ['race', 'results'].includes(origin) && !game?.hasSession()
        ? 'home'
        : origin;
    setScreen(destination);
    if (destination === 'editor') workshop?.resume();
    if (destination === 'race') {
      game?.resumeSession();
      gameHost.querySelector('#pause-settings')?.focus();
    } else focusMenu(focus);
    if (destination === 'results') game?.showResults();
  }
  const actions = {
    online() {
      if (!lobby || !fleetAvailable()) return;
      if (screen !== 'online') setScreen('online');
      focusMenu(
        '[data-room="accept"], [data-room="find"], [data-room="create"], [data-room="leave"]',
      );
    },
    'game-levels'() {
      useGameTracks();
      render();
      focusMenu('[data-action="game-levels"]');
    },
    'custom-levels'() {
      if (!libraryEnabled()) return;
      if (!customSource && !eventTypeFor(selected)) racingTrack = selected;
      customSource = true;
      void refreshCustomCourses({ focus: '[data-action="custom-levels"]' });
    },
    'create-level'() {
      workshopReturn = screen;
      workshopDraft = null;
      void openWorkshop();
    },
    async 'edit-level'() {
      const course = customCourses.get(selected);
      if (!course) return;
      const currentScreen = screen;
      try {
        const document = await (await raceLibrary()).read(course);
        if (
          disposed ||
          selected !== course.id ||
          screen !== currentScreen ||
          !customSource
        )
          return;
        workshopReturn = screen;
        workshopDraft = document;
        void openWorkshop();
      } catch (error) {
        if (disposed || screen !== currentScreen || selected !== course.id)
          return;
        libraryError = error.message;
        render();
        focusMenu('[data-action="custom-levels"]');
      }
    },
    'track-editor'() {
      void openWorkshop();
    },
    eliminator() {
      chooseMode('eliminator');
    },
    interceptor() {
      chooseMode('interceptor');
    },
    equipment() {
      openGarage();
    },
    'race-tab'() {
      collectionLink = null;
      if (intent === 'cup') chooseMode('race');
      else if (showingShip() && garageBack === 'career') setScreen('home');
      else if (showingShip()) closeGarage();
      else if (utilityPage() || screen !== 'home') goHome();
      focusMenu('[data-action="race-tab"]');
    },
    'garage-tab'() {
      openGarage();
      focusMenu('[data-action="garage-tab"]');
    },
    pilots() {
      showGaragePilots(!previewFinish);
    },
    'pilots-back': goHome,
    'pilots-finish'() {
      if (!firstPilot) return;
      profileStore.setPilotStyle(selectedFinish);
      firstPilot = false;
      previewFinish = null;
      showSaga();
    },
    'restart-loadout'() {
      if (!canRestartWithLoadout(profile())) return;
      if (sessionCup) launchCup();
      else actions.launch();
    },
    'garage-cup-abandon'() {
      focusMenu('[data-action="garage-cup-abandon"]');
      shell.querySelector('#garage-cup-confirm')?.showModal();
    },
    'garage-cup-confirm'() {
      const state = lockedCup();
      if (!showingShip() || !state) return;
      abandonCup(state);
      garageNotice = 'Cup abandoned.';
      render();
      focusMenu(garageChoice());
    },
    'toggle-exotic'() {
      const { id, name } = garageShip();
      const fitted = profile().exoticShip === id;
      const changed = fitted
        ? profileStore.removeExotic()
        : profileStore.chooseExotic(id);
      if (!changed) return;
      garageNotice = fitted
        ? 'Quad Core removed. Extra equipment slots unequipped.'
        : `Quad Core equipped on ${name}.`;
      render();
      focusMenu('[data-action="toggle-exotic"]');
    },
    'saga-apex'() {
      if (screen !== 'career' || launching || !apexOpen(profile())) return;
      collectionLink = null;
      playCampaignCup('apex');
    },
    'return-tour'() {
      showSaga();
      focusCampaign('[data-action="saga-apex"]');
    },
    'saga-current'() {
      const branch = invitationFor(selectedEvent());
      const current = branch && nextInvitationEvent(branch, profile());
      sagaSection(
        'story',
        current ? SAGA.indexOf(current) : null,
        branch ? '.saga-cta .primary' : sagaFocus,
      );
    },
    'saga-accept'() {
      const branch = invitationFor(selectedEvent());
      if (branch && profileStore.acceptInvitation(branch.id))
        actions['saga-current']();
    },
    'saga-story'() {
      sagaSection('story');
    },
    'saga-collection'() {
      if (collectionLink) return returnToCollection();
      sagaSection('collection');
    },
    'return-collection': returnToCollection,
    'saga-trophies'() {
      sagaSection('trophies');
    },
    'saga-pilot'() {
      openGarage({ pilots: true });
    },
    'saga-license'() {
      pilotLicense();
    },
    'saga-ceremony'() {
      pilotLicense(true);
    },
    'saga-ship'() {
      openGarage();
    },
    'saga-play': playEvent,
    'saga-special': playSpecial,
    'saga-replay'() {
      sagaSection(
        'story',
        SAGA.findIndex((event) => event.cup === 'demo'),
        sagaFocus,
      );
    },
    'saga-back'() {
      clearCompletedCup();
      if (sessionEvent || sessionSpecialId) game?.prepareSession();
      if (sessionSpecialId) {
        const id = sessionSpecialId;
        sessionSpecialId = null;
        const courses = specialistMode(sessionIntent).levelIds;
        const firstClear =
          profile().specials.includes(id) && !rewardStart.specials.includes(id);
        return showSpecials(
          firstClear ? (courses[courses.indexOf(id) + 1] ?? id) : id,
        );
      }
      const branch = invitationFor(sessionEvent);
      if (branch || CONTRACTS.includes(sessionEvent))
        chapterHeats.delete('tour');
      sessionEvent = null;
      showSaga(branch && nextInvitationEvent(branch, profile()));
    },
    career() {
      if (screen === 'settings' && settingsBack === 'career')
        return actions['settings-back']();
      if (collectionLink) return returnToCollection();
      if (showingShip() && garageBack === 'career' && fleetAvailable())
        return closeGarage();
      if (screen === 'career') return sagaSection('story');
      if (!fleetAvailable()) return showSaga();
      selectStory();
      earnedRewards = [];
      // Opening Settings inside Campaign must not overwrite Campaign's own return.
      campaignOrigin =
        screen === 'settings'
          ? { screen: settingsBack, focus: settingsFocus }
          : { screen, focus: focusSelector() };
      setScreen('career');
      focusCampaign();
    },
    'switch-career'() {
      if (!disposed && career) {
        clearCompletedCup();
        void onSwitchCareer?.();
      }
    },
    'quick-race'() {
      chooseMode('race');
    },
    freestyle() {
      chooseMode('freestyle');
    },
    records() {
      if (screen === 'records') {
        focusPicker();
        return;
      }
      recordsBack = screen;
      recordsFocus = focusSelector();
      setScreen('records');
      if (
        import.meta.env?.VN_EDITION !== 'demo' &&
        readTrialRecords(careerStorage()).some((record) =>
          record.identity.track.startsWith('custom-'),
        )
      )
        void refreshCustomCourses({ focus: '[data-record-filter="track"]' });
    },
    'board-prev'() {
      board.page = Math.max(0, board.page - 1);
      render();
      focusMenu('[data-record-filter="scope"]');
    },
    'board-next'() {
      board.page++;
      render();
      focusMenu('[data-record-filter="scope"]');
    },
    'record-trial'() {
      if (board.scope !== 'personal' && hasBoards()) recordTrack = board.track;
      if (
        recordTrack !== 'all' &&
        (customCourses.has(recordTrack) || circuitAvailable(recordTrack))
      )
        selected = recordTrack;
      customSource = customCourses.has(selected);
      if (recordShip !== 'all' && ownsShip(recordShip)) shipId = recordShip;
      saveShipSelection(shipId, careerStorage());
      remember();
      chooseMode('time-trial');
      if (customSource) void checkSelection(customCourses.get(selected));
      focusMenu('[data-action="launch"]');
    },
    'records-back'() {
      setScreen(recordsBack);
      focusMenu(recordsFocus);
      if (recordsBack === 'results') game?.showResults();
    },
    home: goHome,
    'cup-hub'() {
      collectionLink = null;
      openCup();
    },
    'cup-standings'() {
      cupCelebration = null;
      render();
      focusMenu(resultsFocusSelector());
    },
    'cup-start'() {
      if (cupStore.snapshot().state || !cupAvailable(selectedCup)) return;
      cupStore.start(selectedCup, shipId, settings.difficulty);
      launchCup();
    },
    'cup-finish'() {
      if (!cupFinishPending()) return;
      setScreen('results');
      game.showResults();
    },
    'cup-resume'() {
      if (sessionCup && game?.hasSession()) {
        actions['resume-session']();
      } else launchCup();
    },
    'cup-next'() {
      if (!cupStore.next()) return;
      clearCupSession();
      launchCup();
    },
    'cup-retry'() {
      if (!cupStore.retry()) return;
      clearCupSession();
      launchCup();
    },
    'cup-restart'() {
      cupConfirm = 'restart';
      render();
      focusMenu('[data-action="cup-cancel"]');
    },
    'cup-abandon'() {
      if (cupComplete(cupStore.snapshot().state)) {
        openCup();
        return;
      }
      cupConfirm = 'abandon';
      render();
      focusMenu('[data-action="cup-cancel"]');
    },
    'cup-cancel'() {
      const action = cupConfirm;
      cupConfirm = null;
      render();
      const opener = shell.querySelector(`[data-action="cup-${action}"]`);
      focusMenu(opener);
    },
    'cup-confirm'() {
      const state = cupStore.snapshot().state;
      if (!state || !cupConfirm) return;
      const action = cupConfirm;
      cupConfirm = null;
      if (action === 'restart') {
        clearCupSession();
        cupStore.start(state.cupId, state.shipId, state.difficulty);
        launchCup();
      } else {
        abandonCup(state);
        if (collectionLink?.cupId) selectedCup = collectionLink.cupId;
        else if (cupFromTour) selectedCup = 'apex';
        setScreen('cup');
      }
    },
    'resume-session'() {
      if (!sessionNavigation.resume()) return;
      gameHost.querySelector('#pause-panel:not(.hidden) #resume')?.focus();
    },
    'time-trial'() {
      chooseMode('time-trial');
    },
    practice() {
      chooseMode('practice');
    },
    circuits() {
      setScreen(intent === 'cup' ? 'cup' : 'circuits');
      if (intent === 'cup') focusPicker();
    },
    'ship-step'() {
      remember();
      openGarage();
    },
    tunes() {
      music?.open(shell.querySelector('[data-action="tunes"]'));
    },
    settings() {
      if (screen === 'settings') return;
      settingsBack = screen;
      settingsFocus = focusSelector();
      setScreen('settings');
    },
    'desktop-quit'() {
      window.verticalNovaDesktop?.quit();
    },
    'settings-back'() {
      closeUtility(settingsBack, settingsFocus);
    },
    launch() {
      startOutsideCup(() => {
        remember();
        void launch();
      });
    },
    inspect() {
      void openInspector();
    },
    'tool-view'() {
      void loadView('tool', (current) => {
        setScreen('review');
        current.overview('perspective');
      });
    },
    'retry-preview'() {
      mountShipPreview();
    },
    'retry-circuits'() {
      void loadRoutes();
      render();
    },
    cancel,
    retry() {
      if (workshopLoad) return workshopLoad.retry();
      if (special) void launchSpecial();
      else if (launchTarget === 'inspection') void openInspector();
      else void launch();
    },
    'retry-race'() {
      setScreen('race');
      game.restartRace();
    },
    change() {
      if (sessionEvent || sessionSpecialId) return actions['saga-back']();
      intent = sessionIntent;
      selected = loadedId;
      shipId = game.getSnapshot().ship.id;
      game?.returnToSetup();
      setScreen('home');
    },
    continue() {
      setScreen('race');
      game.continueDriving();
    },
  };
  shell.addEventListener(
    'click',
    (e) => {
      const el = e.target.closest('button');
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true')
        return;
      // An early Continue reveals the earned batch immediately. A second
      // press advances right away, and leaving this view cancels the action.
      if (
        screen === 'results' &&
        el.closest('.results-actions, .cup-result-actions') &&
        game?.rewardsPending
      ) {
        const advance = () => {
          if (!el.isConnected || shell.inert) return;
          // The final unlock still leads into the collection ceremony.
          void showCompletion();
          if (!shell.inert && !licenseOpen) actions[el.dataset.action]?.();
        };
        if (!game.revealRewards(advance)) advance();
        return;
      }
      if (screen === 'online') {
        if (el.dataset.room) return lobby.click(el.dataset.room);
        if (el.dataset.action === 'circuits') return lobby.click('select');
        if (el.dataset.action === 'ship-step') return lobby.click('ships');
      }
      if (el.dataset.trackChallenge) return selectChallenge(el);
      if (el.dataset.collectionItem)
        return openCollectionGoal(el.dataset.collectionItem);
      if (el.dataset.chapter) return toggleChapter(el.dataset.chapter);
      if (el.dataset.special)
        return sagaSection(
          'story',
          el.dataset.special,
          '.saga-cta .primary',
          'specials',
        );
      if (el.dataset.apexRound !== undefined) {
        const round = el.hasAttribute('aria-current')
          ? null
          : Number(el.dataset.apexRound);
        return sagaSection('story', round, focusSelector(el), 'apex');
      }
      if (el.dataset.beat !== undefined) {
        const beat = Number(el.dataset.beat);
        return sagaSection(
          'story',
          beat,
          el.closest('.saga-tour') ? '.saga-cta .primary' : undefined,
        );
      }
      if (el.dataset.bind && showingShip()) return captureBinding(el);
      if (showingShip() && el.closest('.garage-layout')) {
        if (el.dataset.section) {
          changeGarageSection(el.dataset.section);
          return focusMenu(`button[data-section="${garageSection}"]`);
        }
        if (el.dataset.bests !== undefined) {
          bestsPage = Number(el.dataset.bests);
          render();
          return focusMenu(`[data-dir="${el.dataset.dir}"]`);
        }
        if (el.dataset.locked) {
          shell.querySelector('.paint-status').textContent =
            el.dataset.locked + ' to unlock this livery.';
          return;
        }
        if (el.dataset.look)
          return handleLook(el.dataset.look, el.dataset.value);
        if (el.dataset.paint)
          return paintShip(el.dataset.paint, el.dataset.value);
      }
      if (el.dataset.finish) {
        const id = el.dataset.finish;
        showFinish(id);
        if (firstPilot || profileStore.setPilotStyle(id)) {
          selectedFinish = id;
          for (const item of shell.querySelectorAll('[data-finish]'))
            item.setAttribute('aria-pressed', String(item === el));
          shell.querySelector('.garage-notice').textContent =
            profileStore.snapshot().notice;
        }
        focusMenu(el);
        return;
      }
      if (el.dataset.slot !== undefined) {
        changeGarageSection('equipment');
        for (const slot of shell.querySelectorAll('[data-slot]'))
          slot.setAttribute(
            'aria-pressed',
            String(slot.dataset.slot === el.dataset.slot),
          );
        focusMenu(
          shell.querySelector('.garage-equipment-card:not(:disabled)') ??
            shell.querySelector('button[data-section="equipment"]'),
        );
        return;
      }
      if (el.dataset.recordTrack) {
        if (
          !customCourses.has(el.dataset.recordTrack) &&
          !circuitAvailable(el.dataset.recordTrack)
        )
          return;
        selected = el.dataset.recordTrack;
        shipId = ownsShip(el.dataset.recordShip)
          ? el.dataset.recordShip
          : starterShip();
        saveShipSelection(shipId, careerStorage());
        remember();
        customSource = customCourses.has(selected);
        chooseMode('time-trial');
        if (customSource) void checkSelection(customCourses.get(selected));
        focusMenu('[data-action="launch"]');
      } else if (el.dataset.cup) {
        if (cupStore.snapshot().state || !cupAvailable(el.dataset.cup)) return;
        selectedCup = el.dataset.cup;
        render();
        focusMenu(`[data-cup="${selectedCup}"]`);
      } else if (el.dataset.level) {
        selectCircuit(el.dataset.level);
      } else if (el.dataset.equip) {
        const { id } = garageShip();
        const selectedSlot = shell.querySelector(
          '[data-slot][aria-pressed=true]',
        );
        const item = el.dataset.equip;
        const loadout = equippedItems(profile(), id);
        const slot = selectedSlot
          ? Number(selectedSlot.dataset.slot)
          : loadout.indexOf(loadout.includes(item) ? item : null);
        if (slot < 0) {
          shell.querySelector('.garage-notice').textContent =
            `${loadout.length} equipped. Select a slot to replace an item.`;
          return;
        }
        if (
          !profileStore.equip(id, slot, loadout[slot] === item ? null : item, {
            swap: true,
          })
        )
          return;
        garageNotice = '';
        render();
        focusMenu(`[data-equip="${el.dataset.equip}"]`);
      } else if (el.dataset.ship) {
        const id = el.dataset.ship;
        const activeCup = lockedCup();
        if (!ownsShip(id) || (activeCup && activeCup.shipId !== id)) return;
        if (shipId !== id) {
          lookSlot = 0;
          bestsPage = 0;
        }
        shipId = id;
        saveShipSelection(id, careerStorage());
        remember();
        garageNotice = '';
        render();
        focusMenu(`[data-ship="${id}"]`);
      } else if (el.dataset.difficulty) {
        if (screen !== 'career' && lockedCup()) return;
        settings.difficulty = el.dataset.difficulty;
        saveSettings(settings);
        // The settings subscription updates the buttons and launch summary in
        // place. Keep the track group being browsed when changing opponents.
        if (screen === 'career' || activeChallenge())
          return el.focus({ preventScroll: true });
        render();
        shell
          .querySelector(`[data-difficulty="${settings.difficulty}"]`)
          ?.focus();
      } else actions[el.dataset.action]?.();
    },
    { signal: life.signal },
  );
  shell.addEventListener(
    'pointerover',
    (e) => {
      if (previewFinish && e.pointerType !== 'touch')
        showFinish(
          e.target.closest('[data-action="pilots-finish"]')
            ? selectedFinish
            : e.target.closest('[data-finish]')?.dataset.finish,
        );
      if (e.pointerType !== 'touch') {
        warmSeat(e.target);
        showGarageEquipment(shell, e.target.closest('[data-equip]'));
      }
    },
    { signal: life.signal },
  );
  // Opening setup can put a different card under the stationary cursor.
  // Only intentional movement should replace the chosen cup or track.
  shell.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest('button[data-level], button[data-cup]');
      if (!card) return;
      if (card.dataset.cup) showCupDetail(card.dataset.cup);
      else if (card.dataset.level !== previewLevelId)
        showDetail(card.dataset.level);
    },
    { signal: life.signal },
  );
  shell.addEventListener(
    'focusin',
    (e) => {
      warmSeat(e.target);
      if (previewFinish)
        showFinish(
          e.target.dataset.action === 'pilots-finish'
            ? selectedFinish
            : e.target.dataset.finish,
        );
      if (e.target.closest('.front-content')) {
        const focus = focusSelector(e.target);
        if (focus) menuHistory.remember(historyKey, { focus });
      }
      showGarageEquipment(shell, e.target.closest('[data-equip]'));
      const cup = e.target.closest('button[data-cup]');
      if (cup) {
        showCupDetail(cup.dataset.cup);
        return;
      }
      const card = e.target.closest('button[data-level], button[data-ship]');
      if (!card) return;
      const selector = card.dataset.level
        ? '[data-level]'
        : 'button[data-ship]';
      if (!showingShip())
        for (const item of shell.querySelectorAll(selector))
          item.tabIndex = item === card ? 0 : -1;
      if (card.dataset.level) showDetail(card.dataset.level);
    },
    { signal: life.signal },
  );
  bindRewardDetails(shell, life.signal);
  function restoreSelection(e) {
    const circuitList = e.target.closest('.circuit-grid');
    if (
      circuitList &&
      !circuitList.contains(e.relatedTarget) &&
      !e.relatedTarget?.closest?.('.reward-badges')
    )
      showDetail(
        screen === 'online'
          ? lobby.track
          : (shell.querySelector(courseFocus())?.dataset.level ?? selected),
      );
    const cupList = e.target.closest('.cup-picker');
    if (
      cupList &&
      !cupList.contains(e.relatedTarget) &&
      !e.relatedTarget?.closest?.('.reward-badges')
    )
      showCupDetail(currentCup().id);
  }
  shell.addEventListener('focusout', restoreSelection, { signal: life.signal });
  shell.addEventListener('pointerout', restoreSelection, {
    signal: life.signal,
  });
  shell.addEventListener(
    'change',
    (e) => {
      if (e.target.matches('select[data-number]') && showingShip())
        return paintShip('number', e.target.value);
      if (e.target.dataset.recordFilter) {
        const key = e.target.dataset.recordFilter;
        board.page = 0;
        if (key === 'scope' || key === 'start') board[key] = e.target.value;
        else if (key === 'ship') recordShip = e.target.value;
        else recordTrack = e.target.value;
        render();
        shell.querySelector(`[data-record-filter="${key}"]`).focus();
        return;
      }
    },
    { signal: life.signal },
  );
  shell.addEventListener(
    'keydown',
    (e) => {
      if (
        e.defaultPrevented ||
        e.target.closest('dialog:modal') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      const recordFilter = e.target.closest(
        'select[data-record-filter], select[data-number]',
      );
      if (
        recordFilter?.hasAttribute('data-number') &&
        ['ArrowUp', 'ArrowDown'].includes(e.code)
      ) {
        e.preventDefault();
        focusMenu(
          e.code === 'ArrowDown'
            ? '[data-look="reset"]'
            : '[data-paint="decal"][aria-pressed=true]',
        );
        return;
      }
      if (
        recordFilter &&
        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)
      ) {
        e.preventDefault();
        const last = recordFilter.options.length - 1;
        const direction = e.code === 'ArrowLeft' ? -1 : 1;
        const next =
          e.code === 'Home'
            ? 0
            : e.code === 'End'
              ? last
              : Math.max(
                  0,
                  Math.min(last, recordFilter.selectedIndex + direction),
                );
        if (next !== recordFilter.selectedIndex) {
          recordFilter.selectedIndex = next;
          recordFilter.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      if (
        e.target.closest('.menu-top-tabs') &&
        [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Home',
          'End',
        ].includes(e.code)
      ) {
        e.preventDefault();
        if (e.code === 'ArrowDown') {
          if (shell.querySelector('[data-action="resume-session"]'))
            focusMenu('[data-action="resume-session"]');
          else focusPageStart();
        } else {
          const tabs = [...shell.querySelectorAll('.menu-top-tabs button')];
          const index = tabs.indexOf(e.target.closest('button'));
          const next =
            e.code === 'Home'
              ? 0
              : e.code === 'End'
                ? tabs.length - 1
                : (index +
                    (e.code === 'ArrowLeft'
                      ? -1
                      : e.code === 'ArrowRight'
                        ? 1
                        : 0) +
                    tabs.length) %
                  tabs.length;
          focusMenu(tabs[next]);
        }
        return;
      }
      if (
        e.target.closest('[data-action="resume-session"]') &&
        ['ArrowUp', 'ArrowDown'].includes(e.code)
      ) {
        e.preventDefault();
        if (e.code === 'ArrowUp')
          focusMenu('.menu-top-tabs [aria-pressed="true"]');
        else focusPageStart();
        return;
      }
      if (showingShip() && navigateGarage(e, shell)) return;
      const control = e.target.closest('button');
      const vertical = ['ArrowUp', 'ArrowDown'].includes(e.code);
      const edge = ['Home', 'End'].includes(e.code);
      const horizontal = ['ArrowLeft', 'ArrowRight'].includes(e.code);
      if (!control || (!vertical && !edge && !horizontal)) return;

      if (screen === 'online' && control.dataset.room) {
        e.preventDefault();
        const inside = control.closest('.menu-track-picker');
        const scope = inside ?? control.closest('.online-controls');
        const group = control.closest(
          '.race-difficulty, .course-sources, .online-ships',
        );
        if (horizontal && !group) {
          if (inside) focusMenu('.mode-picker [data-action="online"]');
          else focusPicker();
          return;
        }
        const buttons = [
          ...(horizontal ? group : scope).querySelectorAll('button:enabled'),
        ].filter((el) => el.tabIndex >= 0 && !el.closest('[hidden]'));
        const from = buttons.indexOf(control);
        const delta = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
        const next =
          e.code === 'Home'
            ? 0
            : e.code === 'End'
              ? buttons.length - 1
              : from + delta;
        if (next < 0 || (horizontal && next >= buttons.length)) {
          if (inside) focusMenu('.online-controls button:enabled');
          else if (horizontal) focusPicker();
          else focusMenu('[data-action="online"]');
        } else focusMenu(buttons[Math.min(next, buttons.length - 1)]);
        return;
      }
      if (control.dataset.rewardInfo) {
        e.preventDefault();
        const chips = [
          ...control.closest('.reward-badges').querySelectorAll('button'),
        ];
        if (e.code === 'ArrowDown') {
          if (activeChallenge()) focusMenu(activeChallenge());
          else focusPicker();
        } else if (e.code === 'ArrowUp') focusPickerHeader();
        else
          focusMenu(
            chips[
              e.code === 'Home'
                ? 0
                : e.code === 'End'
                  ? chips.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        chips.length - 1,
                        chips.indexOf(control) +
                          (e.code === 'ArrowRight' ? 1 : -1),
                      ),
                    )
            ],
          );
        return;
      }
      if (control.closest('.mode-picker')) {
        e.preventDefault();
        const items = [
          ...control.closest('.mode-picker').querySelectorAll('button'),
        ].filter((item) => !item.disabled && item.getClientRects().length);
        if (vertical) {
          // Mode buttons span different numbers of CSS grid tracks. Follow
          // their rendered rows instead of treating each track as a button.
          const origin = control.getBoundingClientRect();
          const direction = e.code === 'ArrowDown' ? 1 : -1;
          const candidates = items
            .map((item) => ({ item, rect: item.getBoundingClientRect() }))
            .filter(({ rect }) => (rect.top - origin.top) * direction > 1);
          const row = candidates.length
            ? (direction > 0 ? Math.min : Math.max)(
                ...candidates.map(({ rect }) => rect.top),
              )
            : null;
          const center = origin.left + origin.width / 2;
          const next = candidates
            .filter(({ rect }) => Math.abs(rect.top - row) < 1)
            .toSorted(
              (a, b) =>
                Math.abs(a.rect.left + a.rect.width / 2 - center) -
                Math.abs(b.rect.left + b.rect.width / 2 - center),
            )[0]?.item;
          focusMenu(
            next ??
              (direction > 0
                ? screen === 'online'
                  ? '.online-controls button:enabled'
                  : '.menu-selection[data-action="circuits"]'
                : (shell.querySelector('[data-action="resume-session"]') ??
                  '[data-action="race-tab"]')),
          );
          return;
        }
        const step = e.code === 'ArrowRight' ? 1 : -1;
        const index =
          e.code === 'Home'
            ? 0
            : e.code === 'End'
              ? items.length - 1
              : Math.max(
                  0,
                  Math.min(items.length - 1, items.indexOf(control) + step),
                );
        focusMenu(items[index]);
        return;
      }
      const menu = control.closest('.race-menu, .front-actions');
      if (menu && (vertical || (edge && !control.dataset.difficulty))) {
        e.preventDefault();
        const items = [...menu.querySelectorAll('button')].filter(
          (item) =>
            !item.disabled &&
            item.tabIndex >= 0 &&
            item.getClientRects().length,
        );
        if (
          menu.classList.contains('cups-setup') &&
          e.code === 'ArrowUp' &&
          control === items[0]
        )
          return focusMenu('[data-action="cup-hub"]');
        const index =
          e.code === 'Home'
            ? 0
            : e.code === 'End'
              ? items.length - 1
              : Math.max(
                  0,
                  Math.min(
                    items.length - 1,
                    items.indexOf(control) + (e.code === 'ArrowDown' ? 1 : -1),
                  ),
                );
        focusMenu(items[index]);
        return;
      }
      if (
        control.closest('.race-menu') &&
        e.code === 'ArrowRight' &&
        !control.dataset.difficulty &&
        wideMenu.matches
      ) {
        e.preventDefault();
        focusPicker();
        return;
      }
      if (control.dataset.action === 'records-back') {
        if (vertical) {
          e.preventDefault();
          if (e.code === 'ArrowDown') focusPicker();
          else focusMenu('.race-menu [data-action="records"]');
        }
        return;
      }
      if (control.closest('.custom-library-empty, .custom-library-actions')) {
        e.preventDefault();
        if (e.code === 'ArrowUp') {
          focusMenu(
            shell.querySelector('[data-level][aria-pressed="true"]') ??
              shell.querySelector('.course-sources [aria-pressed="true"]'),
          );
        } else if (horizontal) {
          const adjacent =
            e.code === 'ArrowRight'
              ? control.nextElementSibling
              : control.previousElementSibling;
          focusMenu(
            adjacent?.matches('button')
              ? adjacent
              : '.menu-selection[data-action="circuits"]',
          );
        }
        return;
      }
      if (control.dataset.trackChallenge) {
        e.preventDefault();
        if (horizontal) moveChallenge(control, e.code === 'ArrowLeft' ? -1 : 1);
        else if (edge) moveChallenge(control, e.code);
        else if (e.code === 'ArrowDown') focusPicker();
        else {
          const reward = shell.querySelector('.detail-image .reward-chip');
          if (reward) focusMenu(reward);
          else focusPickerHeader();
        }
        return;
      }
      if (control.closest('.course-sources')) {
        if (['ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
          focusMenu(
            `[data-action="${e.code === 'ArrowLeft' ? 'game-levels' : 'custom-levels'}"]`,
          );
        } else if (vertical) {
          e.preventDefault();
          if (e.code === 'ArrowUp') focusMenu('[data-action="race-tab"]');
          else
            focusMenu(
              activeChallenge() ??
                shell.querySelector('[data-level][aria-pressed="true"]') ??
                shell.querySelector('[data-action="create-level"]'),
            );
        }
        return;
      }
      if (control.closest('.picker-header') && vertical) {
        e.preventDefault();
        if (e.code === 'ArrowDown') focusPicker();
        else focusMenu('.picker-header button:last-child');
        return;
      }
      const card = e.target.closest(
        'button[data-level], button[data-ship], button[data-difficulty], button[data-cup]',
      );
      if (
        !card ||
        ![
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Home',
          'End',
        ].includes(e.code)
      )
        return;
      const selector = card.dataset.level
        ? '[data-level]'
        : card.dataset.ship
          ? 'button[data-ship]'
          : card.dataset.cup
            ? '[data-cup]'
            : '[data-difficulty]';
      const items = [...shell.querySelectorAll(selector)];
      const step = e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1;
      const index =
        e.code === 'Home'
          ? 0
          : e.code === 'End'
            ? items.length - 1
            : Math.max(
                0,
                Math.min(items.length - 1, items.indexOf(card) + step),
              );
      e.preventDefault();
      let next = items[index];
      if (card.dataset.cup) {
        const bounds = card.getBoundingClientRect();
        if (vertical) {
          const direction = e.code === 'ArrowDown' ? 1 : -1;
          const candidates = items
            .map((item) => ({ item, bounds: item.getBoundingClientRect() }))
            .filter((entry) => (entry.bounds.top - bounds.top) * direction > 1)
            .sort(
              (a, b) =>
                (a.bounds.top - b.bounds.top) * direction ||
                Math.abs(a.bounds.left - bounds.left) -
                  Math.abs(b.bounds.left - bounds.left),
            );
          next = candidates[0]?.item ?? card;
        }
        if (e.code === 'ArrowUp' && next === card) {
          const reward = shell.querySelector('.cup-hero .reward-chip');
          if (reward) focusMenu(reward);
          else focusPickerHeader();
          return;
        }
        if (e.code === 'ArrowDown' && next === card) {
          focusMenu('[data-action="cup-start"]');
          return;
        }
      }
      if (card.dataset.level && ['ArrowUp', 'ArrowDown'].includes(e.code)) {
        // Difficulty row breaks leave empty cells; follow the visible rows.
        const current = card.getBoundingClientRect();
        const direction = e.code === 'ArrowDown' ? 1 : -1;
        const candidates = items
          .map((item) => ({ item, bounds: item.getBoundingClientRect() }))
          .filter(({ bounds }) => (bounds.top - current.top) * direction > 1)
          .sort(
            (a, b) =>
              (a.bounds.top - b.bounds.top) * direction ||
              Math.abs(a.bounds.left - current.left) -
                Math.abs(b.bounds.left - current.left),
          );
        next = candidates[0]?.item ?? card;
        if (
          next === card &&
          e.code === 'ArrowDown' &&
          customSource &&
          screen !== 'online'
        ) {
          focusMenu('[data-action="edit-level"]');
          return;
        }
        if (next === card && e.code === 'ArrowUp') {
          if (screen === 'online')
            return focusMenu('.map-preset [aria-pressed="true"]');
          if (activeChallenge()) return focusMenu(activeChallenge());
          const reward = shell.querySelector('.detail-image .reward-chip');
          if (reward) focusMenu(reward);
          else focusPickerHeader();
          return;
        }
      }
      if (card.dataset.ship && vertical) {
        if (e.code === 'ArrowUp') focusPickerHeader();
        else focusMenu('.ship-preview canvas');
        return;
      }
      // A full-width championship or a difficulty break starts a new row
      // independently of the item's index in the picker.
      if (
        (card.dataset.level || card.dataset.cup) &&
        e.code === 'ArrowLeft' &&
        wideMenu.matches
      ) {
        const bounds = card.getBoundingClientRect();
        const firstInRow = !items.some((item) => {
          const other = item.getBoundingClientRect();
          return (
            Math.abs(other.top - bounds.top) < 1 && other.left < bounds.left - 1
          );
        });
        if (firstInRow) {
          focusMenu('.menu-selection[data-action="circuits"]');
          return;
        }
      }
      if (next.dataset.level || next.dataset.ship) {
        focusMenu(next);
      } else {
        next.click();
        shell
          .querySelector(`${selector}[aria-pressed="true"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }
    },
    { signal: life.signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        shell.hidden ||
        completion ||
        completionPending ||
        e.defaultPrevented ||
        e.target.closest('dialog:modal') ||
        e.target.closest('[data-music-player]') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (
        e.code === 'KeyR' &&
        screen === 'results' &&
        ['time-trial', 'freestyle', 'eliminator', 'interceptor'].includes(
          lastResults?.mode,
        )
      ) {
        e.preventDefault();
        actions['retry-race']();
        return;
      }
      if (
        e.code === 'KeyS' &&
        !firstPilot &&
        screen !== 'loading' &&
        !e.target.matches('input, select, textarea')
      ) {
        e.preventDefault();
        actions.settings();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        if (screen === 'loading') cancel();
        else if (screen === 'career') careerBack();
        else if (utilityPage()) actions['settings-back']();
        else if (screen === 'online') lobby.back();
        else if (screen === 'records') actions['records-back']();
        else if (cupConfirm) actions['cup-cancel']();
        else if (screen === 'results') {
          if (cupCelebration) actions['cup-standings']();
          else if (lastResults?.mode === 'cup') goHome();
          else actions.change();
        } else if (
          (collectionLink || (intent === 'cup' && cupFromTour)) &&
          (screen === 'home' || (screen === 'cup' && wideMenu.matches))
        ) {
          if (collectionLink) returnToCollection();
          else actions['return-tour']();
        } else if (
          screen === 'cup' ||
          screen === 'setup' ||
          screen === 'circuits'
        )
          goHome();
        else if (screen === 'home' && e.target.closest('.menu-picker'))
          focusMenu('.menu-selection[data-action="circuits"]');
      }
    },
    { signal: life.signal },
  );
  wideMenu.addEventListener(
    'change',
    () => {
      if (!choosingSession()) return;
      const focused = document.activeElement;
      const selector = focusSelector(focused);
      setScreen(screen);
      if (selector) focusMenu(selector);
      else if (focused !== document.body && focused.isConnected)
        focused.focus({ preventScroll: true });
    },
    { signal: life.signal },
  );
  let disposal;
  function dispose() {
    if (disposal) return disposal;
    disposed = true;
    lobby?.dispose();
    platform.dispose();
    generation++;
    launchGeneration++;
    previewGeneration++;
    controller?.abort();
    inspectorController?.abort();
    workshopGeneration++;
    const workshopDisposal = workshop?.dispose();
    workshop = null;
    stopCompletion();
    life.abort();
    game?.dispose();
    game = null;
    inspector?.dispose();
    inspector = null;
    music?.setCompactMenu(false);
    music?.close();
    if (!sharedMusic) music?.dispose();
    sounds?.dispose();
    shipPreview?.dispose();
    preloadController?.abort();
    unsubscribeCache?.();
    unsubscribeSettings?.();
    disposeControllerSettings?.();
    progressionMenu.unmountCareer();
    disposal = Promise.allSettled([
      pending?.promise,
      inspectorPending,
      workshopPending,
      workshopDisposal,
      workshopClosing,
    ]).then(() => {
      // Parsed fleet sources and their decoder belong to the page session.
      // Career switches dispose instances above; pagehide releases the cache.
      if (!import.meta.env?.VN_DESKTOP) delete window.__VN_FRONTEND;
      host.replaceChildren();
    });
    return disposal;
  }
  window.addEventListener('pagehide', () => void dispose(), {
    once: true,
    signal: life.signal,
  });
  unsubscribeSettings = subscribeSettings((next) => {
    settings = { ...next };
    if (showingShip()) updateBindingButtons(shell, settings);
    syncMenuBackdrop();
    sounds?.configure();
    inspector?.configure(settings);
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    for (const control of shell.querySelectorAll('[data-difficulty]')) {
      const active = control.dataset.difficulty === settings.difficulty;
      control.setAttribute('aria-pressed', active);
      control.tabIndex = active ? 0 : -1;
    }
    for (const description of shell.querySelectorAll(
      '[data-rival-bonus-description]',
    ))
      description.textContent = difficultyBonusDescription(settings.difficulty);
    updateLaunchSummary();
  });
  transfer.querySelector('.retry-fleet').addEventListener(
    'click',
    () => {
      preloadUnlockedShips(unlockedShipIds(), { retry: true });
    },
    { signal: life.signal },
  );
  // Direct setup and standalone tools use route details immediately.
  // Opening an unlocked Campaign can prepare the picker in the background.
  if (special || standaloneTool || fleetAvailable()) {
    const preparing = loadRoutes();
    if (special || tool || requested || parameters.get('tab') === 'race')
      await preparing;
  }
  // Small read-only shell diagnostics used by the preview capture and smoke tools.
  if (!import.meta.env?.VN_DESKTOP)
    window.__VN_FRONTEND = {
      getState: () => ({
        screen,
        selected,
        previewLevelId,
        loadedId,
        loading:
          !!pending || !!inspectorPending || Boolean(workshopLoad && !error),
        inspector: inspector?.getSnapshot() ?? null,
        editor: workshop?.getState() ?? null,
        error,
        intent,
        cup: cupStore.snapshot(),
        cupCollection: cupCollection.snapshot(),
        cupCelebration: !!cupCelebration,
        completion:
          completion?.snapshot() ??
          (completionPending ? { phase: 'loading' } : null),
        selectedCup,
        sessionCup,
        shipId,
        career: profileStore.snapshot(),
        careerSlot: career ? { id: career.id, name: career.name } : null,
        developer: !!developer,
        preview: shipPreview?.getState() ?? null,
        preload,
      }),
      routes,
    };
  if (
    !special &&
    !standaloneTool &&
    (!fleetAvailable() || profile().pilotStyle === null)
  ) {
    invalidLevel = false;
    showSaga();
  } else if (invalidLevel) {
    error = catalog.some((level) => level.id === requested)
      ? lockedLevelMessage(requested)
      : `Unknown circuit: ${requested}. Choose another circuit to continue.`;
    setScreen('loading');
  } else if (special) {
    void launchSpecial();
  } else {
    if (
      !requested &&
      !tool &&
      parameters.get('editor') !== '1' &&
      parameters.get('tab') !== 'race'
    )
      showSaga();
    else setScreen('home');
    if (
      parameters.get('editor') === '1' &&
      import.meta.env?.VN_EDITION !== 'demo'
    )
      void openWorkshop();
    else void showCompletion();
  }
  if (!special) {
    const unsubscribe = profileStore.subscribe((progress) => {
      if (fleetAvailable(progress) && !routesFailed) void loadRoutes();
      preloadUnlockedShips(unlockedShipIds(progress));
    });
    life.signal.addEventListener('abort', unsubscribe, { once: true });
    // Let the menu paint before starting any background model work.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (life.signal.aborted) return;
        void import('../ships/model-cache.js')
          .then((module) => {
            if (life.signal.aborted) return;
            cacheModule = module;
            preloadUnlockedShips(unlockedShipIds());
          })
          .catch(() => {
            if (disposed) return;
            preload.label = 'Fleet preload unavailable';
            updateStatus();
          });
      });
    });
  }
  return {
    dispose,
    clearInput: () => game?.clearInput(),
  };
}
