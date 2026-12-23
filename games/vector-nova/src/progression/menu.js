import { licenseName, licenseMark, licenseTier } from './saga.js';
import { licenseBadgeImage } from './license-badge.js';
import { loadSettings } from './index.js';
import { buttonName } from '../input/bindings.js';
import { IS_DEMO } from './edition.js';
import { careerView, escapeHTML } from './view.js';
import { careerNameIcons } from './career-name.js';
import { careerUnlockProgress } from './completion.js';
import './style.css';
export function createProgressionMenu({
  store,
  maxSaveBytes,
  signal,
  onChange = () => {},
  onCareerBack = () => {},
  onRenameCareer = null,
  careerName = 'Career',
  sandbox = false,
  catalog = [],
  renderCareer,
}) {
  const career = document.createElement('section');
  career.className = 'career-page';
  career.dataset.progressionCareer = '';
  let careerMounted = false,
    renaming = false,
    renameDraft = '';
  const isActive = (root) =>
    root === career && careerMounted && career.isConnected;
  let imported = null,
    message = '',
    importSequence = 0;
  const profile = () => store.snapshot().state;
  function close() {
    importSequence++;
    if (careerMounted) {
      unmountCareer();
      onCareerBack();
    }
  }
  function render(focus) {
    const state = profile();
    const rulesOpen = career.querySelector('.career-rules')?.open;
    const openBrief = career.querySelector('.saga-brief details[open]')?.id;
    const title = escapeHTML(careerName);
    const incoming = imported ? careerUnlockProgress(imported.profile) : null;
    const collection = IS_DEMO
      ? null
      : () =>
          `<div class="career-transfer"><button data-export>Export save</button><button data-import>Import save</button><button data-backup aria-label="Export previous backup">Export backup</button><input type="file" accept=".json,application/json" hidden data-save-file><span>Includes rewards, courses, equipment, cups, records and ghosts.</span></div>${careerView(state, { catalog })}`;
    const campaign = renderCareer(state, collection);
    const ask =
      !IS_DEMO && imported
        ? `<dialog class="progression-confirm" role="alertdialog" aria-labelledby="career-import-title" aria-describedby="career-import-description"><h3 id="career-import-title">Replace this career?</h3><p id="career-import-description">Incoming save: ${imported.profile.wins} wins · ${incoming.collected} / ${incoming.total} unlocks · ${imported.profile.cups.length} cup wins. A backup of your current career will be kept on this device.</p><button data-cancel autofocus>Cancel</button><button data-confirm-import>Import career</button></dialog>`
        : '';
    const notice = `<p class="progression-notice" id="career-page-notice" role="status">${escapeHTML(message || store.snapshot().notice || '')}</p>`;
    const rename =
      onRenameCareer && !sandbox && !ask
        ? renaming
          ? `<div class="career-name-editor"><input data-career-name aria-label="Career name" aria-describedby="career-page-notice" maxlength="32" value="${escapeHTML(renameDraft)}" autocomplete="off" spellcheck="false"><div class="career-name-actions" role="group" aria-label="Career name actions"><button type="button" data-career-save aria-label="Save career name" title="Save career name">${careerNameIcons.check}</button><button type="button" data-career-cancel aria-label="Cancel career rename" title="Cancel career rename">${careerNameIcons.cancel}</button></div></div>`
          : `<button type="button" data-career-rename data-controller-skip aria-label="Rename ${title}" title="Rename career · Controller ${buttonName(3, loadSettings())}">${careerNameIcons.pencil}</button>`
        : '';
    const heading = licenseName(state);
    const tier = licenseTier(state);
    const badge = IS_DEMO
      ? `<span class="saga-number">${licenseMark(state)}</span>`
      : `<button class="license-open" data-action="saga-license" aria-label="View pilot license, ${heading}">
          ${licenseBadgeImage(tier)}
          <span>Pilot<br>license</span>
        </button>`;
    const header = `<header class="progression-header"><div class="saga-id" data-license-tier="${tier}">${badge}<div><span class="kicker">${sandbox ? 'UNSAVED' : 'VECTOR//NOVA'} · ${heading.toUpperCase()}</span><div class="career-name-heading"><h1 id="career-page-title" ${renaming ? 'class="sr-only"' : ''}>${title}</h1>${rename}</div></div></div>${campaign.header}</header>`;
    career.innerHTML = `${header}${ask}<div class="progression-body">${notice}${campaign.content}</div>`;
    const rules = career.querySelector('.career-rules');
    if (rules && rulesOpen) rules.open = true;
    const brief = career.querySelector('.saga-brief details');
    if (openBrief && brief?.id === openBrief) brief.open = true;
    career.setAttribute('aria-labelledby', 'career-page-title');
    if (ask) career.querySelector('.progression-confirm').showModal();
    else if (focus !== false)
      career.querySelector(focus ?? '.saga-nav [aria-pressed=true]')?.focus();
  }
  function cancelImport() {
    imported = null;
    render('[data-import]');
  }
  function renameCareer() {
    if (
      !careerMounted ||
      !career.isConnected ||
      imported ||
      !onRenameCareer ||
      sandbox
    )
      return false;
    if (renaming) {
      career
        .querySelector('[data-career-name]')
        ?.focus({ preventScroll: true });
      return true;
    }
    renaming = true;
    renameDraft = careerName;
    message = '';
    render('[data-career-name]');
    career.querySelector('[data-career-name]')?.select();
    return true;
  }
  function finishRename(save) {
    if (!renaming) return;
    if (save) {
      const input = career.querySelector('[data-career-name]');
      try {
        careerName = onRenameCareer(input.value);
      } catch (error) {
        message = error.message;
        career.querySelector('.progression-notice').textContent = message;
        input.setAttribute('aria-invalid', 'true');
        input.focus({ preventScroll: true });
        return;
      }
    }
    renaming = false;
    renameDraft = '';
    message = '';
    render(career.querySelector('[data-export]') ? '[data-export]' : undefined);
  }
  const navigationControls = 'button, summary, [tabindex="0"]';
  career.addEventListener(
    'keydown',
    (event) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const dialog = event.target.closest('.progression-confirm');
      if (dialog && event.key === 'Tab') {
        const buttons = [...dialog.querySelectorAll('button')];
        const first = buttons[0];
        const last = buttons.at(-1);
        if (
          (event.shiftKey && event.target === first) ||
          (!event.shiftKey && event.target === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
        return;
      }
      if (renaming && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finishRename(false);
        return;
      }
      if (
        renaming &&
        event.target.matches('[data-career-name]') &&
        event.key === 'Enter' &&
        !event.isComposing
      ) {
        event.preventDefault();
        event.stopPropagation();
        finishRename(true);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (imported) cancelImport();
        else close();
        return;
      }
      if (
        !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          event.key,
        ) ||
        !event.target.matches(navigationControls)
      )
        return;
      const root = dialog ?? event.currentTarget;
      // The shell owns horizontal choice and invitation navigation.
      if (
        (event.target.dataset.difficulty || event.target.dataset.invitation) &&
        ['ArrowLeft', 'ArrowRight'].includes(event.key)
      )
        return;
      const controls = [...root.querySelectorAll(navigationControls)].filter(
        (control) =>
          !control.disabled &&
          control.tabIndex >= 0 &&
          !control.hasAttribute('data-controller-skip') &&
          !control.closest('[inert]') &&
          control.getClientRects().length,
      );
      const direction = ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1;
      const grid = event.target.closest('.equipment-grid');
      const columns = grid
        ? getComputedStyle(grid).gridTemplateColumns.split(' ').length
        : 1;
      const step =
        grid && ['ArrowUp', 'ArrowDown'].includes(event.key)
          ? direction * columns
          : direction;
      const next = controls.indexOf(event.target) + step;
      // Inline pages allow controller navigation to continue into the top tabs.
      if (!dialog && (next < 0 || next >= controls.length)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = controls[(next + controls.length) % controls.length];
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    { signal },
  );
  career.addEventListener(
    'click',
    async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-career-rename')) return void renameCareer();
      if (button.hasAttribute('data-career-save')) return finishRename(true);
      if (button.hasAttribute('data-career-cancel')) return finishRename(false);
      if (IS_DEMO) return;
      if (button.hasAttribute('data-cancel')) return cancelImport();
      if (
        button.hasAttribute('data-export') ||
        button.hasAttribute('data-backup')
      ) {
        const backup = button.hasAttribute('data-backup');
        const sequence = importSequence;
        try {
          const content = backup ? store.exportBackup() : store.export();
          if (!content) {
            message = 'No previous import backup on this device yet.';
          } else if (import.meta.env?.VN_DESKTOP) {
            const saved = await window.vectorNovaDesktop.exportCareer(
              content,
              backup,
            );
            if (!saved || sequence !== importSequence || !careerMounted) return;
            message = 'Save exported.';
          } else {
            const url = URL.createObjectURL(
              new Blob([content], { type: 'application/json' }),
            );
            const link = document.createElement('a');
            link.href = url;
            link.download = `vector-nova-${new Date().toISOString().slice(0, 10)}.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            message = 'Save exported.';
          }
        } catch (error) {
          if (sequence !== importSequence || !careerMounted) return;
          message = error.message;
        }
        render(backup ? '[data-backup]' : '[data-export]');
      }
      if (button.hasAttribute('data-import'))
        event.currentTarget.querySelector('[data-save-file]').click();
      if (button.hasAttribute('data-confirm-import')) {
        try {
          store.replace(imported);
          imported = null;
          message =
            'Save imported. Your previous save is available with Export previous backup.';
          onChange({ imported: true });
          if (!careerMounted) return;
        } catch (error) {
          message = error.message;
          imported = null;
        }
        render('[data-import]');
      }
    },
    { signal },
  );
  career.addEventListener(
    'input',
    (event) => {
      if (!event.target.matches('[data-career-name]')) return;
      renameDraft = event.target.value;
      event.target.removeAttribute('aria-invalid');
      message = '';
      career.querySelector('.progression-notice').textContent = '';
    },
    { signal },
  );
  if (!IS_DEMO)
    career.addEventListener(
      'change',
      async (event) => {
        if (!event.target.matches('[data-save-file]')) return;
        const root = event.currentTarget;
        const file = event.target.files?.[0],
          sequence = ++importSequence;
        if (!file) return;
        try {
          if (file.size > maxSaveBytes)
            throw new Error('Choose a save under 16 MB.');
          const text = await file.text();
          if (sequence !== importSequence || !isActive(root)) return;
          imported = store.parse(text);
          renaming = false;
          renameDraft = '';
          message = '';
          render();
        } catch (error) {
          if (sequence === importSequence && isActive(root)) {
            message = error.message;
            render('[data-import]');
          }
        }
      },
      { signal },
    );
  signal?.addEventListener(
    'abort',
    () => {
      importSequence++;
      career.remove();
    },
    { once: true },
  );
  return {
    mountCareer,
    unmountCareer,
    openCareer: mountCareer,
    renameCareer,
    close,
  };
  function mountCareer(container) {
    if (!container) return;
    if (!careerMounted) {
      importSequence++;
      imported = null;
      message = '';
      renaming = false;
      renameDraft = '';
      careerMounted = true;
    }
    if (career.parentElement !== container) container.replaceChildren(career);
    render(false);
  }
  function unmountCareer() {
    if (!careerMounted) return;
    importSequence++;
    careerMounted = false;
    imported = null;
    message = '';
    renaming = false;
    renameDraft = '';
    career.remove();
  }
}
