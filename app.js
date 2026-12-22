(() => {
  'use strict';

  const STORAGE_KEY = 'dziennik_treningowy_v1';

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

  function formatLastTrained(isoDate) {
    if (!isoDate) return 'Jeszcze nie trenowano';
    try {
      const d = new Date(isoDate);
      if (Number.isNaN(d.getTime())) return 'Jeszcze nie trenowano';
      const today = new Date();
      const sameDay =
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate();
      if (sameDay) return 'Ostatnio: dzisiaj';
      const formatted = d.toLocaleDateString('pl-PL', {
        day: 'numeric',
        month: 'short',
      });
      return `Ostatnio: ${formatted}`;
    } catch {
      return 'Jeszcze nie trenowano';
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
        return {
          id: ex.id || uid(),
          name: String(ex.name || 'Ćwiczenie').trim(),
          weight: w,
          sessionStartWeight: startW,
          sets: String(ex.sets ?? '').trim(),
          reps: String(ex.reps ?? '').trim(),
          notes: String(ex.notes ?? '').trim(),
          done: Boolean(ex.done),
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

  // --- DOM Elements ---
  const el = {
    btnBack: document.getElementById('btn-back'),
    headerTitle: document.getElementById('header-title'),
    headerSubtitle: document.getElementById('header-subtitle'),
    btnEditMode: document.getElementById('btn-edit-mode'),
    btnTheme: document.getElementById('btn-theme'),
    iconMoon: document.getElementById('icon-moon'),
    iconSun: document.getElementById('icon-sun'),
    metaThemeColor: document.getElementById('meta-theme-color'),
    btnSettings: document.getElementById('btn-settings'),

    viewHome: document.getElementById('view-home'),
    daysList: document.getElementById('days-list'),
    btnAddDay: document.getElementById('btn-add-day'),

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

    toast: document.getElementById('toast'),
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2400);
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
      el.metaThemeColor.setAttribute('content', isDark ? '#282a2d' : '#ffffff');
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
    el.btnSettings.classList.remove('hidden');

    el.headerTitle.textContent = 'MY MUSKLES';
    el.headerSubtitle.textContent = editMode ? 'Edytujesz plan dni' : 'Wybierz dzień treningowy';
    el.btnEditMode.textContent = editMode ? 'Gotowe' : 'Edytuj plan';
    el.btnEditMode.classList.toggle('active', editMode);

    if (data.days.length === 0) {
      el.daysList.innerHTML = `
        <div class="empty-state">
          <h3>Twój plan jest pusty</h3>
          <p>Dodaj swój pierwszy dzień treningowy (np. Dzień 1), a potem wpisz ćwiczenia i ciężary.</p>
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
          ? `<span class="badge badge-accent">W trakcie: ${doneCount}/${total}</span>`
          : '';
        const lastBadge = `<span class="badge">${escapeHtml(formatLastTrained(day.lastTrained))}</span>`;

        const editControls = editMode
          ? `
            <div class="edit-controls">
              <div class="edit-controls-group">
                <button class="ctrl-btn" type="button" data-action="move-day-up" data-id="${day.id}" ${index === 0 ? 'disabled' : ''} aria-label="Przesuń w górę">↑</button>
                <button class="ctrl-btn" type="button" data-action="move-day-down" data-id="${day.id}" ${index === data.days.length - 1 ? 'disabled' : ''} aria-label="Przesuń w dół">↓</button>
                <button class="ctrl-btn" type="button" data-action="edit-day" data-id="${day.id}">Zmień</button>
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
              <span class="badge badge-blue">${escapeHtml(exLabel)}</span>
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
    el.btnSettings.classList.add('hidden');

    el.headerTitle.textContent = day.name;
    el.headerSubtitle.textContent = day.subtitle || formatLastTrained(day.lastTrained);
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
    el.progressLabel.textContent =
      doneCount === total && total > 0
        ? `Wszystko zaliczone! (${doneCount} / ${total})`
        : `Postęp treningu: ${doneCount} / ${total}`;
    el.progressFill.style.width = `${percent}%`;
    el.btnFinishWorkout.classList.toggle('hidden', doneCount === 0 && !anyWeightChanged);

    if (total === 0) {
      el.exercisesList.innerHTML = `
        <div class="empty-state">
          <h3>Brak ćwiczeń w tym dniu</h3>
          <p>Kliknij „Dodaj ćwiczenie” poniżej, aby dodać pierwszy wpis z ciężarem i seriami.</p>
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
        let deltaMarkup = `<span class="weight-sub">Kliknij, aby wpisać</span>`;
        if (delta > 0) {
          deltaMarkup = `<span class="weight-delta">+${formatWeight(delta)} kg (było ${formatWeight(ex.sessionStartWeight)} kg)</span>`;
        } else if (delta < 0) {
          deltaMarkup = `<span class="weight-delta down">${formatWeight(delta)} kg (było ${formatWeight(ex.sessionStartWeight)} kg)</span>`;
        }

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

        const weightBar = editMode
          ? ''
          : `
            <div class="weight-bar">
              <button class="step-btn" type="button" data-action="step-weight" data-id="${ex.id}" data-delta="${-step}" aria-label="Zmniejsz ciężar o ${stepLabel} kg">
                −${stepLabel}
              </button>
              <button class="weight-display-btn" type="button" data-action="open-weight-modal" data-id="${ex.id}" aria-label="Edytuj ciężar ${escapeHtml(ex.name)}">
                <span class="weight-value">${formatWeight(ex.weight)} kg</span>
                ${deltaMarkup}
              </button>
              <button class="step-btn step-btn-plus" type="button" data-action="step-weight" data-id="${ex.id}" data-delta="${step}" aria-label="Zwiększ ciężar o ${stepLabel} kg">
                +${stepLabel}
              </button>
            </div>
          `;

        return `
          <article class="exercise-card ${ex.done && !editMode ? 'is-done' : ''}">
            <div class="exercise-top">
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
              <div class="exercise-main">
                <div class="exercise-header-line">
                  <h3 class="exercise-name">${escapeHtml(ex.name)}</h3>
                  ${
                    editMode
                      ? ''
                      : `
                        <button class="mini-icon-btn" type="button" data-action="edit-ex" data-id="${ex.id}" aria-label="Edytuj ćwiczenie i notatkę">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                          </svg>
                        </button>
                      `
                  }
                </div>
                <div class="exercise-meta">
                  ${setsText ? `<span class="badge badge-blue">${escapeHtml(setsText)}</span>` : ''}
                  ${editMode ? `<span class="badge">${formatWeight(ex.weight)} kg</span>` : ''}
                </div>
                ${ex.notes ? `<p class="exercise-note">${escapeHtml(ex.notes)}</p>` : ''}
              </div>
            </div>
            ${weightBar}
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
    el.modalDayTitle.textContent = day ? 'Edytuj dzień' : 'Nowy dzień treningowy';
    el.dayIdInput.value = day ? day.id : '';
    el.dayNameInput.value = day ? day.name : `Dzień ${data.days.length + 1}`;
    el.daySubtitleInput.value = day ? day.subtitle : '';
    openModal(el.modalDay);
    setTimeout(() => el.dayNameInput.focus(), 60);
  }

  function openExerciseModal(ex = null) {
    el.modalExerciseTitle.textContent = ex ? 'Edytuj ćwiczenie' : 'Nowe ćwiczenie';
    el.exIdInput.value = ex ? ex.id : '';
    el.exNameInput.value = ex ? ex.name : '';
    el.exWeightInput.value = ex ? formatWeight(ex.weight) : '';
    el.exSetsInput.value = ex ? ex.sets : '3';
    el.exRepsInput.value = ex ? ex.reps : '';
    el.exNotesInput.value = ex ? ex.notes : '';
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
    day.lastTrained = new Date().toISOString();
    day.exercises.forEach((ex) => {
      ex.done = false;
      ex.sessionStartWeight = ex.weight;
    });
    commit();
    showToast('Trening zapisany! Nowe ciężary gotowe na kolejny raz.');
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
    } else if (action === 'move-day-up' && idx > 0) {
      [data.days[idx - 1], data.days[idx]] = [data.days[idx], data.days[idx - 1]];
      commit();
    } else if (action === 'move-day-down' && idx < data.days.length - 1) {
      [data.days[idx + 1], data.days[idx]] = [data.days[idx], data.days[idx + 1]];
      commit();
    } else if (action === 'delete-day') {
      const name = data.days[idx].name;
      if (confirm(`Usunąć „${name}” wraz ze wszystkimi ćwiczeniami?`)) {
        data.days.splice(idx, 1);
        commit();
        showToast(`Usunięto ${name}`);
      }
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
      if (confirm(`Usunąć ćwiczenie „${ex.name}”?`)) {
        day.exercises.splice(idx, 1);
        commit();
        showToast('Ćwiczenie usunięte');
      }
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
    if (confirm('Na pewno usunąć wszystkie dni i zapisane ciężary?')) {
      data = createEmptyData(data.settings.weightStep, data.settings.theme);
      currentDayId = null;
      editMode = false;
      closeModal(el.modalSettings);
      commit();
      showToast('Wyczyszczono wszystkie dane');
    }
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
  render();
})();
