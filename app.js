(() => {
  'use strict';

  const STORAGE_KEY = 'dziennik_treningowy_v1';
  const LAST_QUOTE_KEY = 'dziennik_treningowy_last_quote';

  const FOOTER_QUOTES = [
    'Co robimy dzisiaj, Siłaczu?',
    'Dwie fabryki tirów Scania na klate',
    'I pamiętajcie.',
    'Moc, energia, kreatyna',
    'Kurczak, ryż i kreatyna zrobią z ciebie skyrwysyna.',
    'Klata, plecy, barki',
    'Paradoksalnie to głównie dieta, proszę Pani.',
    'Jak boli to rośnie.',
    'Ból barku to normalna sprawa.',
    'Nogi się robi jak się chodzi.',
    'Zwycięzcy mają czuć mróz. Chłód zwycięstwa.',
    'Kto będzie nosił łodzie, synu?',
    'Nie chcesz to wypierdalaj, przyjdzie młodszy.',
    'Light weight, baby!',
    'YEAH BUDDY!',
  ];

  // --- Clean initial data (blank plan to customize yourself) ---
  function createEmptyData(weightStep = 2.5, theme = 'light') {
    return {
      version: 1,
      settings: {
        weightStep,
        theme,
      },
      days: [],
    };
  }

  // --- Helpers ---
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function roundWeight(val) {
    return Math.max(0, Math.round(val * 100) / 100);
  }

  function parseWeight(raw) {
    if (typeof raw === 'number' && !Number.isNaN(raw)) return roundWeight(raw);
    const cleaned = String(raw || '')
      .trim()
      .replace(',', '.')
      .replace(/[^0-9.]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? roundWeight(parsed) : 0;
  }

  function formatWeight(num) {
    const val = roundWeight(Number(num) || 0);
    return val.toString().replace('.', ',');
  }

  function pluralize(count, one, few, many) {
    const n = Math.abs(count);
    const lastTwo = n % 100;
    const lastOne = n % 10;
    if (n === 1) return `${count} ${one}`;
    if (lastTwo >= 12 && lastTwo <= 14) return `${count} ${many}`;
    if (lastOne >= 2 && lastOne <= 4) return `${count} ${few}`;
    return `${count} ${many}`;
  }

  function formatSetsLabel(sets, reps) {
    const s = String(sets || '').trim();
    const r = String(reps || '').trim();
    if (!s && !r) return '';
    if (s && r) return `${s} × ${r}`;
    if (s) {
      const asNum = Number(s);
      if (Number.isInteger(asNum) && asNum > 0) {
        return pluralize(asNum, 'seria', 'serie', 'serii');
      }
      return `Serie: ${s}`;
    }
    return `${r} powt.`;
  }

  function formatShortDate(isoDate) {
    if (!isoDate) return '';
    try {
      const d = new Date(isoDate);
      if (Number.isNaN(d.getTime())) return '';
      const today = new Date();
      const sameDay =
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate();
      if (sameDay) return 'Dzisiaj';
      return d.toLocaleDateString('pl-PL', {
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return '';
    }
  }

  function formatLastTrained(isoDate) {
    return formatShortDate(isoDate);
  }

  function dateDayKey(isoDate) {
    try {
      const d = new Date(isoDate);
      if (Number.isNaN(d.getTime())) return '';
      return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    } catch {
      return '';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Persistence ---
  function loadState() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createEmptyData();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.days)) {
        throw new Error('Invalid state');
      }
      return normalizeData(parsed);
    } catch (err) {
      // Never overwrite existing saved data if a read/parse error occurs
      console.error('Błąd odczytu danych:', err);
      if (raw) {
        try {
          localStorage.setItem(`${STORAGE_KEY}_backup_raw`, raw);
        } catch {
          // Ignore backup write failure
        }
      }
      return createEmptyData();
    }
  }

  function normalizeData(data) {
    const step = Number(data?.settings?.weightStep);
    const weightStep = [1.25, 2.5, 5].includes(step) ? step : 2.5;
    const theme = data?.settings?.theme === 'dark' ? 'dark' : 'light';
    const days = (Array.isArray(data.days) ? data.days : []).map((day) => ({
      id: day.id || uid(),
      name: String(day.name || 'Dzień treningowy').trim(),
      subtitle: String(day.subtitle || '').trim(),
      lastTrained: day.lastTrained || null,
      exercises: (Array.isArray(day.exercises) ? day.exercises : []).map((ex) => {
        const w = parseWeight(ex.weight);
        const startW =
          typeof ex.sessionStartWeight === 'number' && !Number.isNaN(ex.sessionStartWeight)
            ? roundWeight(ex.sessionStartWeight)
            : w;
        const history = Array.isArray(ex.history)
          ? ex.history
              .filter((h) => h && h.date && Number.isFinite(Number(h.weight)))
              .map((h) => ({
                date: String(h.date),
                weight: roundWeight(Number(h.weight)),
              }))
              .slice(0, 20)
          : [];
        return {
          id: ex.id || uid(),
          name: String(ex.name || 'Ćwiczenie').trim(),
          weight: w,
          sessionStartWeight: startW,
          sets: String(ex.sets ?? '').trim(),
          reps: String(ex.reps ?? '').trim(),
          notes: String(ex.notes ?? '').trim(),
          done: Boolean(ex.done),
          history,
        };
      }),
    }));
    return {
      version: 1,
      settings: { weightStep, theme },
      days,
    };
  }

  function saveState(nextData) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextData));
    } catch (err) {
      showToast('Nie udało się zapisać danych w pamięci telefonu.');
      console.error(err);
    }
  }

  // --- App State ---
  let data = loadState();
  let currentDayId = null; // null = Home view
  let editMode = false;
  let toastTimer = null;
  let pendingConfirmAction = null;
  let pendingUndoAction = null;

  // --- DOM Elements ---
  const el = {
    btnBack: document.getElementById('btn-back'),
    headerLogo: document.getElementById('header-logo'),
    headerTitle: document.getElementById('header-title'),
    headerSubtitle: document.getElementById('header-subtitle'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnEditMode: document.getElementById('btn-edit-mode'),
    btnTheme: document.getElementById('btn-theme'),
    iconMoon: document.getElementById('icon-moon'),
    iconSun: document.getElementById('icon-sun'),
    metaThemeColor: document.getElementById('meta-theme-color'),
    btnSettings: document.getElementById('btn-settings'),

    viewHome: document.getElementById('view-home'),
    daysList: document.getElementById('days-list'),
    btnAddDay: document.getElementById('btn-add-day'),
    footerQuote: document.getElementById('footer-quote'),

    viewDay: document.getElementById('view-day'),
    progressBarCard: document.getElementById('workout-progress-bar'),
    progressLabel: document.getElementById('progress-label'),
    progressFill: document.getElementById('progress-fill'),
    btnFinishWorkout: document.getElementById('btn-finish-workout'),
    dayEditBanner: document.getElementById('day-edit-banner'),
    btnEditCurrentDay: document.getElementById('btn-edit-current-day'),
    exercisesList: document.getElementById('exercises-list'),
    btnAddExercise: document.getElementById('btn-add-exercise'),

    modalDay: document.getElementById('modal-day'),
    modalDayTitle: document.getElementById('modal-day-title'),
    formDay: document.getElementById('form-day'),
    dayIdInput: document.getElementById('day-id'),
    dayNameInput: document.getElementById('day-name'),
    daySubtitleInput: document.getElementById('day-subtitle'),

    modalExercise: document.getElementById('modal-exercise'),
    modalExerciseTitle: document.getElementById('modal-exercise-title'),
    formExercise: document.getElementById('form-exercise'),
    exIdInput: document.getElementById('ex-id'),
    exNameInput: document.getElementById('ex-name'),
    exWeightInput: document.getElementById('ex-weight'),
    exSetsInput: document.getElementById('ex-sets'),
    exRepsInput: document.getElementById('ex-reps'),
    exNotesInput: document.getElementById('ex-notes'),
    exHistorySection: document.getElementById('ex-history-section'),
    exHistoryPr: document.getElementById('ex-history-pr'),
    exHistoryList: document.getElementById('ex-history-list'),

    modalWeight: document.getElementById('modal-weight'),
    formWeight: document.getElementById('form-weight'),
    quickWeightExId: document.getElementById('quick-weight-ex-id'),
    quickWeightExName: document.getElementById('quick-weight-ex-name'),
    quickWeightInput: document.getElementById('quick-weight-input'),

    modalSettings: document.getElementById('modal-settings'),
    stepSegmented: document.getElementById('step-segmented'),
    btnExport: document.getElementById('btn-export'),
    btnImport: document.getElementById('btn-import'),
    inputImportFile: document.getElementById('input-import-file'),
    btnClearAll: document.getElementById('btn-clear-all'),

    modalConfirm: document.getElementById('modal-confirm'),
    modalConfirmTitle: document.getElementById('modal-confirm-title'),
    modalConfirmMessage: document.getElementById('modal-confirm-message'),
    btnConfirmOk: document.getElementById('btn-confirm-ok'),

    toast: document.getElementById('toast'),
    toastText: document.getElementById('toast-text'),
    toastUndo: document.getElementById('toast-undo'),

    timerDock: document.getElementById('timer-dock'),
    timerClock: document.getElementById('timer-clock'),
    timerProgressFill: document.getElementById('timer-progress-fill'),
    btnTimerAdd15: document.getElementById('btn-timer-add15'),
    btnTimerClose: document.getElementById('btn-timer-close'),
  };

  function showToast(msg, onUndo = null) {
    el.toastText.textContent = msg;
    pendingUndoAction = typeof onUndo === 'function' ? onUndo : null;
    el.toastUndo.classList.toggle('hidden', !pendingUndoAction);
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
      pendingUndoAction = null;
    }, pendingUndoAction ? 4500 : 2400);
  }

  function openConfirmModal({ title, message, confirmLabel = 'Usuń', onConfirm }) {
    el.modalConfirmTitle.textContent = title;
    el.modalConfirmMessage.textContent = message;
    el.btnConfirmOk.textContent = confirmLabel;
    pendingConfirmAction = onConfirm;
    openModal(el.modalConfirm);
  }

  function getCurrentDay() {
    return data.days.find((d) => d.id === currentDayId) || null;
  }

  function commit() {
    saveState(data);
    render();
  }

  function applyTheme() {
    const isDark = data.settings.theme === 'dark';
    if (isDark) {
      document.documentElement.dataset.theme = 'dark';
    } else {
      delete document.documentElement.dataset.theme;
    }
    el.iconMoon.classList.toggle('hidden', isDark);
    el.iconSun.classList.toggle('hidden', !isDark);
    el.btnTheme.setAttribute(
      'aria-label',
      isDark ? 'Przełącz na tryb jasny' : 'Przełącz na tryb ciemny'
    );
    if (el.metaThemeColor) {
      el.metaThemeColor.setAttribute('content', isDark ? '#1c1d1f' : '#f1f2f4');
    }
  }

  // --- Rendering ---
  function render() {
    applyTheme();
    const activeDay = getCurrentDay();
    if (currentDayId && !activeDay) {
      currentDayId = null;
    }

    if (!currentDayId) {
      renderHome();
    } else {
      renderDay(activeDay);
    }
    renderSettingsControls();
  }

  function renderHome() {
    el.viewHome.classList.remove('hidden');
    el.viewDay.classList.add('hidden');
    el.btnBack.classList.add('hidden');
    el.btnTimerToggle.classList.add('hidden');
    el.btnSettings.classList.remove('hidden');
    el.headerLogo.classList.remove('hidden');

    el.headerTitle.textContent = 'MY MUSKLES';
    el.headerTitle.classList.add('is-brand');
    el.headerSubtitle.textContent = '';
    el.headerSubtitle.classList.add('hidden');
    el.btnEditMode.textContent = editMode ? 'Gotowe' : 'Edytuj';
    el.btnEditMode.classList.toggle('active', editMode);

    if (data.days.length === 0) {
      el.daysList.innerHTML = `
        <div class="empty-state">
          <h3>Brak dni treningowych</h3>
        </div>
      `;
      return;
    }

    el.daysList.innerHTML = data.days
      .map((day, index) => {
        const total = day.exercises.length;
        const doneCount = day.exercises.filter((e) => e.done).length;
        const exLabel = pluralize(total, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń');
        const hasProgress = doneCount > 0;
        const progressBadge = hasProgress
          ? `<span class="badge badge-accent">${doneCount}/${total}</span>`
          : '';
        const lastTrainedText = formatLastTrained(day.lastTrained);
        const lastBadge = lastTrainedText
          ? `<span class="badge">${escapeHtml(lastTrainedText)}</span>`
          : '';

        const editControls = editMode
          ? `
            <div class="edit-controls">
              <div class="edit-controls-group">
                <button class="ctrl-btn" type="button" data-action="move-day-up" data-id="${day.id}" ${index === 0 ? 'disabled' : ''} aria-label="Przesuń w górę">↑</button>
                <button class="ctrl-btn" type="button" data-action="move-day-down" data-id="${day.id}" ${index === data.days.length - 1 ? 'disabled' : ''} aria-label="Przesuń w dół">↓</button>
                <button class="ctrl-btn" type="button" data-action="edit-day" data-id="${day.id}">Zmień</button>
                <button class="ctrl-btn" type="button" data-action="duplicate-day" data-id="${day.id}">Kopiuj</button>
              </div>
              <button class="ctrl-btn ctrl-btn-danger" type="button" data-action="delete-day" data-id="${day.id}">Usuń</button>
            </div>
          `
          : '';

        return `
          <article class="day-card ${editMode ? '' : 'clickable'}" ${editMode ? '' : `data-action="open-day" data-id="${day.id}"`}>
            <div class="day-card-top">
              <div class="day-card-info">
                <h2 class="day-card-title">${escapeHtml(day.name)}</h2>
                ${day.subtitle ? `<p class="day-card-subtitle">${escapeHtml(day.subtitle)}</p>` : ''}
              </div>
              ${
                editMode
                  ? ''
                  : `<svg class="day-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>`
              }
            </div>
            <div class="day-meta-row">
              <span class="badge">${escapeHtml(exLabel)}</span>
              ${progressBadge}
              ${lastBadge}
            </div>
            ${editControls}
          </article>
        `;
      })
      .join('');
  }

  function renderDay(day) {
    el.viewHome.classList.add('hidden');
    el.viewDay.classList.remove('hidden');
    el.btnBack.classList.remove('hidden');
    el.btnTimerToggle.classList.remove('hidden');
    el.btnSettings.classList.add('hidden');
    el.headerLogo.classList.add('hidden');

    el.headerTitle.textContent = day.name;
    el.headerTitle.classList.remove('is-brand');
    const subText = day.subtitle || formatLastTrained(day.lastTrained);
    el.headerSubtitle.textContent = subText;
    el.headerSubtitle.classList.toggle('hidden', !subText);
    el.btnEditMode.textContent = editMode ? 'Gotowe' : 'Edytuj';
    el.btnEditMode.classList.toggle('active', editMode);

    el.dayEditBanner.classList.toggle('hidden', !editMode);

    const total = day.exercises.length;
    const doneCount = day.exercises.filter((e) => e.done).length;
    const anyWeightChanged = day.exercises.some(
      (e) => roundWeight(e.weight) !== roundWeight(e.sessionStartWeight)
    );
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    el.progressBarCard.classList.toggle('hidden', total === 0 || editMode);
    el.progressLabel.textContent = `${doneCount} / ${total} wykonane`;
    el.progressFill.style.width = `${percent}%`;
    el.btnFinishWorkout.classList.toggle('hidden', doneCount === 0 && !anyWeightChanged);

    el.exercisesList.classList.toggle('is-empty', total === 0);

    if (total === 0) {
      el.exercisesList.innerHTML = `
        <div class="empty-state">
          <h3>Brak ćwiczeń</h3>
        </div>
      `;
      return;
    }

    const step = data.settings.weightStep;
    const stepLabel = formatWeight(step);

    el.exercisesList.innerHTML = day.exercises
      .map((ex, index) => {
        const setsText = formatSetsLabel(ex.sets, ex.reps);
        const delta = roundWeight(ex.weight - ex.sessionStartWeight);
        let deltaMarkup = '';
        if (delta > 0) {
          deltaMarkup = `<span class="weight-delta">+${formatWeight(delta)}</span>`;
        } else if (delta < 0) {
          deltaMarkup = `<span class="weight-delta down">${formatWeight(delta)}</span>`;
        }

        const metaParts = [];
        if (setsText) metaParts.push(`<span>${escapeHtml(setsText)}</span>`);
        if (editMode) {
          metaParts.push(`<span>${formatWeight(ex.weight)} kg</span>`);
        } else if (deltaMarkup) {
          metaParts.push(deltaMarkup);
        }
        const sublineHtml =
          metaParts.length > 0
            ? `<div class="exercise-subline">${metaParts.join('<span>·</span>')}</div>`
            : '';

        const editControls = editMode
          ? `
            <div class="edit-controls">
              <div class="edit-controls-group">
                <button class="ctrl-btn" type="button" data-action="move-ex-up" data-id="${ex.id}" ${index === 0 ? 'disabled' : ''} aria-label="Przesuń w górę">↑</button>
                <button class="ctrl-btn" type="button" data-action="move-ex-down" data-id="${ex.id}" ${index === total - 1 ? 'disabled' : ''} aria-label="Przesuń w dół">↓</button>
                <button class="ctrl-btn" type="button" data-action="edit-ex" data-id="${ex.id}">Edytuj</button>
              </div>
              <button class="ctrl-btn ctrl-btn-danger" type="button" data-action="delete-ex" data-id="${ex.id}">Usuń</button>
            </div>
          `
          : '';

        const stepperHtml = editMode
          ? ''
          : `
            <div class="weight-stepper">
              <button class="step-btn" type="button" data-action="step-weight" data-id="${ex.id}" data-delta="${-step}" aria-label="Zmniejsz ciężar o ${stepLabel} kg">−</button>
              <button class="weight-display-btn" type="button" data-action="open-weight-modal" data-id="${ex.id}" aria-label="Edytuj ciężar ${escapeHtml(ex.name)}">
                <span class="weight-value">${formatWeight(ex.weight)}</span>
                <span class="weight-unit">kg</span>
              </button>
              <button class="step-btn step-btn-plus" type="button" data-action="step-weight" data-id="${ex.id}" data-delta="${step}" aria-label="Zwiększ ciężar o ${stepLabel} kg">+</button>
            </div>
          `;

        return `
          <article class="exercise-row ${ex.done && !editMode ? 'is-done' : ''}">
            <div class="exercise-row-main">
              ${
                editMode
                  ? ''
                  : `
                    <button class="check-btn" type="button" data-action="toggle-done" data-id="${ex.id}" aria-pressed="${ex.done}" aria-label="Oznacz ćwiczenie jako wykonane">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </button>
                  `
              }
              <button class="exercise-info-btn" type="button" data-action="edit-ex" data-id="${ex.id}">
                <span class="exercise-name">${escapeHtml(ex.name)}</span>
                ${sublineHtml}
                ${ex.notes ? `<span class="exercise-note-inline">${escapeHtml(ex.notes)}</span>` : ''}
              </button>
              ${stepperHtml}
            </div>
            ${editControls}
          </article>
        `;
      })
      .join('');
  }

  function renderSettingsControls() {
    const buttons = el.stepSegmented.querySelectorAll('.seg-btn');
    buttons.forEach((btn) => {
      const val = parseFloat(btn.dataset.step);
      btn.classList.toggle('active', val === data.settings.weightStep);
    });
  }

  // --- Modals ---
  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
  }

  function openDayModal(day = null) {
    el.modalDayTitle.textContent = day ? 'Edytuj dzień' : 'Nowy dzień';
    el.dayIdInput.value = day ? day.id : '';
    el.dayNameInput.value = day ? day.name : '';
    el.daySubtitleInput.value = day ? day.subtitle : '';
    openModal(el.modalDay);
    setTimeout(() => el.dayNameInput.focus(), 60);
  }

  function openExerciseModal(ex = null) {
    el.modalExerciseTitle.textContent = ex ? 'Edytuj ćwiczenie' : 'Nowe ćwiczenie';
    el.exIdInput.value = ex ? ex.id : '';
    el.exNameInput.value = ex ? ex.name : '';
    el.exWeightInput.value = ex ? formatWeight(ex.weight) : '';
    el.exSetsInput.value = ex ? ex.sets : '';
    el.exRepsInput.value = ex ? ex.reps : '';
    el.exNotesInput.value = ex ? ex.notes : '';

    const hist = ex && Array.isArray(ex.history) ? ex.history : [];
    if (hist.length > 0) {
      const maxWeight = Math.max(ex.weight, ...hist.map((h) => h.weight));
      el.exHistoryPr.textContent = `Rekord: ${formatWeight(maxWeight)} kg`;
      el.exHistoryList.innerHTML = hist
        .slice(0, 8)
        .map((entry, i) => {
          const isPr =
            roundWeight(entry.weight) === roundWeight(maxWeight) &&
            hist.findIndex((h) => roundWeight(h.weight) === roundWeight(maxWeight)) === i;
          return `
            <div class="ex-history-row">
              <span class="ex-history-date">${escapeHtml(formatShortDate(entry.date))}</span>
              <span class="ex-history-weight">
                ${formatWeight(entry.weight)} kg
                ${isPr ? '<span class="pr-tag">PR</span>' : ''}
              </span>
            </div>
          `;
        })
        .join('');
      el.exHistorySection.classList.remove('hidden');
    } else {
      el.exHistorySection.classList.add('hidden');
      el.exHistoryList.innerHTML = '';
    }

    openModal(el.modalExercise);
    setTimeout(() => el.exNameInput.focus(), 60);
  }

  function openQuickWeightModal(ex) {
    el.quickWeightExId.value = ex.id;
    el.quickWeightExName.textContent = ex.name;
    el.quickWeightInput.value = formatWeight(ex.weight);
    openModal(el.modalWeight);
    setTimeout(() => {
      el.quickWeightInput.focus();
      el.quickWeightInput.select();
    }, 60);
  }

  // --- Event Handlers ---
  el.btnBack.addEventListener('click', () => {
    currentDayId = null;
    editMode = false;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  el.btnEditMode.addEventListener('click', () => {
    editMode = !editMode;
    render();
  });

  el.btnTheme.addEventListener('click', () => {
    data.settings.theme = data.settings.theme === 'dark' ? 'light' : 'dark';
    commit();
  });

  el.btnSettings.addEventListener('click', () => {
    openModal(el.modalSettings);
  });

  el.btnAddDay.addEventListener('click', () => openDayModal(null));
  el.btnAddExercise.addEventListener('click', () => openExerciseModal(null));
  el.btnEditCurrentDay.addEventListener('click', () => {
    const day = getCurrentDay();
    if (day) openDayModal(day);
  });

  el.btnFinishWorkout.addEventListener('click', () => {
    const day = getCurrentDay();
    if (!day) return;
    const nowIso = new Date().toISOString();
    const todayKey = dateDayKey(nowIso);
    day.lastTrained = nowIso;
    day.exercises.forEach((ex) => {
      const weightChanged = roundWeight(ex.weight) !== roundWeight(ex.sessionStartWeight);
      if ((ex.done || weightChanged) && ex.weight > 0) {
        if (!Array.isArray(ex.history)) ex.history = [];
        if (ex.history.length > 0 && dateDayKey(ex.history[0].date) === todayKey) {
          ex.history[0] = { date: nowIso, weight: roundWeight(ex.weight) };
        } else {
          ex.history.unshift({ date: nowIso, weight: roundWeight(ex.weight) });
          if (ex.history.length > 20) ex.history.length = 20;
        }
      }
      ex.done = false;
      ex.sessionStartWeight = ex.weight;
    });
    commit();
    showToast('Trening zapisany');
  });

  el.btnConfirmOk.addEventListener('click', () => {
    const action = pendingConfirmAction;
    pendingConfirmAction = null;
    closeModal(el.modalConfirm);
    if (typeof action === 'function') action();
  });

  el.toastUndo.addEventListener('click', () => {
    const undo = pendingUndoAction;
    pendingUndoAction = null;
    clearTimeout(toastTimer);
    el.toast.classList.add('hidden');
    if (typeof undo === 'function') undo();
  });

  // Delegated clicks on Days List
  el.daysList.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    const idx = data.days.findIndex((d) => d.id === id);
    if (idx === -1) return;

    if (action === 'open-day') {
      currentDayId = id;
      editMode = false;
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (action === 'edit-day') {
      openDayModal(data.days[idx]);
    } else if (action === 'duplicate-day') {
      const src = data.days[idx];
      const copy = {
        id: uid(),
        name: `${src.name} (kopia)`,
        subtitle: src.subtitle,
        lastTrained: null,
        exercises: src.exercises.map((ex) => ({
          id: uid(),
          name: ex.name,
          weight: ex.weight,
          sessionStartWeight: ex.weight,
          sets: ex.sets,
          reps: ex.reps,
          notes: ex.notes,
          done: false,
          history: [],
        })),
      };
      data.days.splice(idx + 1, 0, copy);
      commit();
      showToast('Skopiowano dzień');
    } else if (action === 'move-day-up' && idx > 0) {
      [data.days[idx - 1], data.days[idx]] = [data.days[idx], data.days[idx - 1]];
      commit();
    } else if (action === 'move-day-down' && idx < data.days.length - 1) {
      [data.days[idx + 1], data.days[idx]] = [data.days[idx], data.days[idx + 1]];
      commit();
    } else if (action === 'delete-day') {
      const removedDay = data.days[idx];
      openConfirmModal({
        title: 'Usuń dzień',
        message: `Usunąć „${removedDay.name}” wraz z ćwiczeniami?`,
        confirmLabel: 'Usuń',
        onConfirm: () => {
          const currentIdx = data.days.findIndex((d) => d.id === removedDay.id);
          if (currentIdx === -1) return;
          data.days.splice(currentIdx, 1);
          commit();
          showToast(`Usunięto ${removedDay.name}`, () => {
            data.days.splice(Math.min(currentIdx, data.days.length), 0, removedDay);
            commit();
            showToast('Przywrócono');
          });
        },
      });
    }
  });

  // Delegated clicks on Exercises List
  el.exercisesList.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const day = getCurrentDay();
    if (!day) return;

    const action = target.dataset.action;
    const id = target.dataset.id;
    const idx = day.exercises.findIndex((ex) => ex.id === id);
    if (idx === -1) return;
    const ex = day.exercises[idx];

    if (action === 'toggle-done') {
      ex.done = !ex.done;
      commit();
    } else if (action === 'step-weight') {
      const delta = parseFloat(target.dataset.delta) || 0;
      ex.weight = roundWeight(ex.weight + delta);
      commit();
    } else if (action === 'open-weight-modal') {
      openQuickWeightModal(ex);
    } else if (action === 'edit-ex') {
      openExerciseModal(ex);
    } else if (action === 'move-ex-up' && idx > 0) {
      [day.exercises[idx - 1], day.exercises[idx]] = [day.exercises[idx], day.exercises[idx - 1]];
      commit();
    } else if (action === 'move-ex-down' && idx < day.exercises.length - 1) {
      [day.exercises[idx + 1], day.exercises[idx]] = [day.exercises[idx], day.exercises[idx + 1]];
      commit();
    } else if (action === 'delete-ex') {
      const removedEx = day.exercises[idx];
      openConfirmModal({
        title: 'Usuń ćwiczenie',
        message: `Usunąć „${removedEx.name}”?`,
        confirmLabel: 'Usuń',
        onConfirm: () => {
          const targetDay = data.days.find((d) => d.id === day.id);
          if (!targetDay) return;
          const currentIdx = targetDay.exercises.findIndex((item) => item.id === removedEx.id);
          if (currentIdx === -1) return;
          targetDay.exercises.splice(currentIdx, 1);
          commit();
          showToast('Usunięto ćwiczenie', () => {
            const restoreDay = data.days.find((d) => d.id === day.id);
            if (!restoreDay) return;
            restoreDay.exercises.splice(
              Math.min(currentIdx, restoreDay.exercises.length),
              0,
              removedEx
            );
            commit();
            showToast('Przywrócono');
          });
        },
      });
    }
  });

  // Form: Save Day
  el.formDay.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = el.dayIdInput.value;
    const name = el.dayNameInput.value.trim();
    const subtitle = el.daySubtitleInput.value.trim();
    if (!name) return;

    if (id) {
      const day = data.days.find((d) => d.id === id);
      if (day) {
        day.name = name;
        day.subtitle = subtitle;
      }
      showToast('Zapisano zmiany');
    } else {
      const newDay = {
        id: uid(),
        name,
        subtitle,
        lastTrained: null,
        exercises: [],
      };
      data.days.push(newDay);
      showToast('Dodano nowy dzień');
    }

    closeModal(el.modalDay);
    commit();
  });

  // Form: Save Exercise
  el.formExercise.addEventListener('submit', (e) => {
    e.preventDefault();
    const day = getCurrentDay();
    if (!day) return;

    const id = el.exIdInput.value;
    const name = el.exNameInput.value.trim();
    if (!name) return;

    const weight = parseWeight(el.exWeightInput.value);
    const sets = el.exSetsInput.value.trim();
    const reps = el.exRepsInput.value.trim();
    const notes = el.exNotesInput.value.trim();

    if (id) {
      const ex = day.exercises.find((item) => item.id === id);
      if (ex) {
        ex.name = name;
        ex.weight = weight;
        if (editMode) {
          ex.sessionStartWeight = weight;
        }
        ex.sets = sets;
        ex.reps = reps;
        ex.notes = notes;
      }
      showToast('Zaktualizowano ćwiczenie');
    } else {
      day.exercises.push({
        id: uid(),
        name,
        weight,
        sessionStartWeight: weight,
        sets,
        reps,
        notes,
        done: false,
        history: [],
      });
      showToast('Dodano ćwiczenie');
    }

    closeModal(el.modalExercise);
    commit();
  });

  // Form: Quick Weight
  el.formWeight.addEventListener('submit', (e) => {
    e.preventDefault();
    const day = getCurrentDay();
    if (!day) return;
    const ex = day.exercises.find((item) => item.id === el.quickWeightExId.value);
    if (!ex) return;

    ex.weight = parseWeight(el.quickWeightInput.value);
    closeModal(el.modalWeight);
    commit();
    showToast(`Zapisano: ${formatWeight(ex.weight)} kg`);
  });

  // Settings: Weight Step
  el.stepSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const step = parseFloat(btn.dataset.step);
    if ([1.25, 2.5, 5].includes(step)) {
      data.settings.weightStep = step;
      commit();
      showToast(`Skok ustawiony na ${formatWeight(step)} kg`);
    }
  });

  // Settings: Export JSON
  el.btnExport.addEventListener('click', () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const datePart = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `dziennik-treningowy-${datePart}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Wyeksportowano kopię zapasową');
  });

  // Settings: Import JSON
  el.btnImport.addEventListener('click', () => {
    el.inputImportFile.value = '';
    el.inputImportFile.click();
  });

  el.inputImportFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.days)) {
          throw new Error('Nieprawidłowy format pliku');
        }
        data = normalizeData(parsed);
        currentDayId = null;
        editMode = false;
        closeModal(el.modalSettings);
        commit();
        showToast('Zaimportowano dane z kopii');
      } catch {
        showToast('Błąd: nieprawidłowy plik kopii JSON');
      }
    };
    reader.readAsText(file);
  });

  // Settings: Clear All
  el.btnClearAll.addEventListener('click', () => {
    closeModal(el.modalSettings);
    openConfirmModal({
      title: 'Wyczyść wszystko',
      message: 'Usunąć wszystkie dni i zapisane ciężary?',
      confirmLabel: 'Wyczyść',
      onConfirm: () => {
        const snapshot = JSON.parse(JSON.stringify(data));
        data = createEmptyData(data.settings.weightStep, data.settings.theme);
        currentDayId = null;
        editMode = false;
        commit();
        showToast('Wyczyszczono dane', () => {
          data = snapshot;
          commit();
          showToast('Przywrócono dane');
        });
      },
    });
  });

  // Close modals via [data-close] buttons or clicking backdrop
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.close;
      const modal = document.getElementById(targetId);
      if (modal) closeModal(modal);
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(closeModal);
    }
  });

  // --- Rest Timer (60s / 90s / 3 min, wall-clock accurate, vibrate + gentle chime) ---
  let timerTotalSec = 90;
  let timerEndAt = 0;
  let timerTickId = null;
  let timerFinished = false;
  let timerAudioCtx = null;

  function unlockAudio() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!timerAudioCtx) timerAudioCtx = new Ctx();
      if (timerAudioCtx.state === 'suspended') timerAudioCtx.resume();
    } catch {
      // Ignore audio errors
    }
  }

  function playTimerChime() {
    try {
      if (!timerAudioCtx) unlockAudio();
      if (!timerAudioCtx) return;
      const now = timerAudioCtx.currentTime;
      [880, 1174.66].forEach((freq, i) => {
        const osc = timerAudioCtx.createOscillator();
        const gain = timerAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.16);
        gain.gain.setValueAtTime(0.001, now + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.16 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.14);
        osc.connect(gain);
        gain.connect(timerAudioCtx.destination);
        osc.start(now + i * 0.16);
        osc.stop(now + i * 0.16 + 0.15);
      });
    } catch {
      // Ignore audio errors
    }
  }

  function formatTimerClock(sec) {
    const clamped = Math.max(0, Math.ceil(sec));
    const m = String(Math.floor(clamped / 60)).padStart(2, '0');
    const s = String(clamped % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function highlightPreset(sec) {
    document.querySelectorAll('.timer-preset').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.seconds) === sec);
    });
  }

  function updateTimerDisplay() {
    if (!timerEndAt) return;
    const remMs = timerEndAt - Date.now();
    const remSec = Math.max(0, remMs / 1000);
    el.timerClock.textContent = formatTimerClock(remSec);
    const pct = timerTotalSec > 0 ? Math.max(0, Math.min(100, (remSec / timerTotalSec) * 100)) : 0;
    el.timerProgressFill.style.width = `${pct}%`;

    if (remMs <= 0 && !timerFinished) {
      timerFinished = true;
      clearInterval(timerTickId);
      timerTickId = null;
      el.timerDock.classList.remove('is-finished');
      void el.timerDock.offsetWidth;
      el.timerDock.classList.add('is-finished');
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate([220, 100, 220]);
      }
      playTimerChime();
    }
  }

  function startRestTimer(seconds) {
    unlockAudio();
    timerTotalSec = seconds;
    timerEndAt = Date.now() + seconds * 1000;
    timerFinished = false;
    el.timerDock.classList.remove('hidden', 'is-finished');
    document.body.classList.add('has-timer');
    el.btnTimerToggle.classList.add('is-active');
    highlightPreset(seconds);
    updateTimerDisplay();
    clearInterval(timerTickId);
    timerTickId = setInterval(updateTimerDisplay, 250);
  }

  function stopRestTimer() {
    clearInterval(timerTickId);
    timerTickId = null;
    timerEndAt = 0;
    timerFinished = false;
    el.timerDock.classList.add('hidden');
    el.timerDock.classList.remove('is-finished');
    document.body.classList.remove('has-timer');
    el.btnTimerToggle.classList.remove('is-active');
  }

  el.btnTimerToggle.addEventListener('click', () => {
    if (el.timerDock.classList.contains('hidden')) {
      startRestTimer(90);
    } else {
      stopRestTimer();
    }
  });

  document.querySelectorAll('.timer-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      startRestTimer(Number(btn.dataset.seconds) || 90);
    });
  });

  el.btnTimerAdd15.addEventListener('click', () => {
    unlockAudio();
    if (!timerEndAt || timerFinished) {
      startRestTimer(15);
      highlightPreset(0);
      return;
    }
    timerEndAt += 15000;
    const newRem = Math.ceil((timerEndAt - Date.now()) / 1000);
    if (newRem > timerTotalSec) timerTotalSec = newRem;
    timerFinished = false;
    el.timerDock.classList.remove('is-finished');
    updateTimerDisplay();
  });

  el.btnTimerClose.addEventListener('click', stopRestTimer);

  function pickRandomQuote() {
    if (!el.footerQuote || FOOTER_QUOTES.length === 0) return;
    let lastIdx = -1;
    try {
      const saved = localStorage.getItem(LAST_QUOTE_KEY);
      if (saved !== null) lastIdx = parseInt(saved, 10);
    } catch {
      // Ignore storage error
    }
    let nextIdx = Math.floor(Math.random() * FOOTER_QUOTES.length);
    if (FOOTER_QUOTES.length > 1 && nextIdx === lastIdx) {
      nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (FOOTER_QUOTES.length - 1))) % FOOTER_QUOTES.length;
    }
    try {
      localStorage.setItem(LAST_QUOTE_KEY, String(nextIdx));
    } catch {
      // Ignore storage error
    }
    el.footerQuote.textContent = FOOTER_QUOTES[nextIdx];
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      pickRandomQuote();
      if (timerEndAt && !timerFinished) {
        updateTimerDisplay();
      }
    }
  });

  // --- Subtle header divider only when scrolled ---
  const topbarEl = document.querySelector('.topbar');
  if (topbarEl) {
    const syncScrollBorder = () => {
      topbarEl.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', syncScrollBorder, { passive: true });
    syncScrollBorder();
  }

  // --- Clean up splash screen after curtain animation completes ---
  const splashEl = document.getElementById('splash-screen');
  if (splashEl) {
    const removeSplash = () => {
      if (splashEl.parentNode) splashEl.remove();
    };
    splashEl.addEventListener('animationend', (e) => {
      if (e.target === splashEl) removeSplash();
    });
    setTimeout(removeSplash, 1450);
  }

  // --- Register Service Worker for Offline PWA Support ---
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Rejestracja Service Workera nie powiodła się:', err);
      });
    });
  }

  // Initial render
  pickRandomQuote();
  render();
})();
