(() => {
  'use strict';

  // === Ключи localStorage ===
  const STORAGE_KEYS = {
    EXERCISES: 'gym_tracker_exercises_v1',
    WORKOUTS: 'gym_tracker_workouts_v1',
    DRAFT: 'gym_tracker_draft_v1',
  };

  // === Инициализация Telegram WebApp SDK ===
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const isTelegramEnv = Boolean(tg && tg.initData && tg.initData.length > 0);

  // === Состояние приложения ===
  const state = {
    screen: 'calendar', // 'calendar' | 'detail' | 'exercises' | 'editor'
    previousScreen: 'calendar',
    selectedWorkoutId: null,
    exercises: [],
    workouts: [],
    exerciseSearch: '',
    pickerSearch: '',
    editor: null, // { id, date, title, exercises: [{ uid, exerciseId, exerciseName, sets: [{ weight, reps }] }] }
    expandedUids: new Set(),
    activeModal: null, // 'modal-picker' | 'modal-history' | 'modal-dialog' | null
    dialogResolve: null,
  };

  // === Кэш DOM-элементов ===
  const dom = {
    app: document.getElementById('app'),
    topbarBack: document.getElementById('topbar-back'),
    topbarTitle: document.getElementById('topbar-title'),
    topbarRight: document.getElementById('topbar-right'),
    bottomNav: document.getElementById('bottom-nav'),
    navItems: document.querySelectorAll('.nav-item'),
    screens: {
      calendar: document.getElementById('screen-calendar'),
      detail: document.getElementById('screen-detail'),
      exercises: document.getElementById('screen-exercises'),
      editor: document.getElementById('screen-editor'),
    },

    // Календарь
    draftBanner: document.getElementById('draft-banner'),
    draftBannerText: document.getElementById('draft-banner-text'),
    draftResumeBtn: document.getElementById('draft-resume-btn'),
    draftDiscardBtn: document.getElementById('draft-discard-btn'),
    workoutsList: document.getElementById('workouts-list'),
    calendarEmpty: document.getElementById('calendar-empty'),
    emptyCreateBtn: document.getElementById('empty-create-btn'),

    // Детали
    detailContent: document.getElementById('detail-content'),

    // Упражнения
    exerciseSearch: document.getElementById('exercise-search'),
    addExerciseBtn: document.getElementById('add-exercise-btn'),
    exercisesList: document.getElementById('exercises-list'),
    exercisesEmpty: document.getElementById('exercises-empty'),
    exercisesEmptyDesc: document.getElementById('exercises-empty-desc'),
    emptyAddExerciseBtn: document.getElementById('empty-add-exercise-btn'),

    // Редактор
    editorDate: document.getElementById('editor-date'),
    editorTitle: document.getElementById('editor-title'),
    editorExercises: document.getElementById('editor-exercises'),
    addWorkoutExerciseBtn: document.getElementById('add-workout-exercise-btn'),
    editorSaveWrap: document.getElementById('editor-save-wrap'),
    editorSaveBtn: document.getElementById('editor-save-btn'),

    // Модалка выбора упражнения
    modalPicker: document.getElementById('modal-picker'),
    pickerSearch: document.getElementById('picker-search'),
    pickerCreateBtn: document.getElementById('picker-create-btn'),
    pickerList: document.getElementById('picker-list'),

    // Модалка истории
    modalHistory: document.getElementById('modal-history'),
    historyTitle: document.getElementById('history-title'),
    historyList: document.getElementById('history-list'),

    // Универсальный диалог
    modalDialog: document.getElementById('modal-dialog'),
    dialogTitle: document.getElementById('dialog-title'),
    dialogMessage: document.getElementById('dialog-message'),
    dialogInputWrap: document.getElementById('dialog-input-wrap'),
    dialogInput: document.getElementById('dialog-input'),
    dialogCancel: document.getElementById('dialog-cancel'),
    dialogConfirm: document.getElementById('dialog-confirm'),

    toast: document.getElementById('toast'),
  };

  // === Утилиты ===
  function generateId(prefix = 'id') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatWorkoutDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const currentYear = new Date().getFullYear();
    const yearSuffix = y !== currentYear ? ` ${y}` : '';
    return `${weekdays[date.getDay()]}, ${d} ${months[m - 1]}${yearSuffix}`;
  }

  function pluralize(count, one, few, many) {
    const abs = Math.abs(count) % 100;
    const mod10 = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (mod10 > 1 && mod10 < 5) return few;
    if (mod10 === 1) return one;
    return many;
  }

  function normalizeWeightInput(val) {
    return String(val ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  }

  function normalizeRepsInput(val) {
    return String(val ?? '').replace(/[^0-9]/g, '');
  }

  function formatNumber(val) {
    if (val === '' || val === null || val === undefined) return '—';
    const num = Number(val);
    if (Number.isNaN(num)) return String(val);
    return String(num);
  }

  let toastTimer = null;
  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.add('hidden');
    }, 2200);
  }

  // === Telegram WebApp API ===
  function haptic(type = 'light') {
    if (!tg || !tg.HapticFeedback) return;
    try {
      if (type === 'success' || type === 'warning' || type === 'error') {
        tg.HapticFeedback.notificationOccurred(type);
      } else if (type === 'selection') {
        tg.HapticFeedback.selectionChanged();
      } else {
        tg.HapticFeedback.impactOccurred(type);
      }
    } catch (_) {
      // Игнорируем в неподдерживаемых клиентах
    }
  }

  function applyTelegramTheme() {
    if (!tg) return;
    const p = tg.themeParams || {};
    const root = document.documentElement.style;

    if (p.bg_color) root.setProperty('--bg', p.bg_color);
    if (p.secondary_bg_color) root.setProperty('--surface', p.secondary_bg_color);
    if (p.section_bg_color) root.setProperty('--surface', p.section_bg_color);
    if (p.text_color) root.setProperty('--text', p.text_color);
    if (p.hint_color) root.setProperty('--hint', p.hint_color);
    if (p.button_color) {
      root.setProperty('--accent', p.button_color);
      root.setProperty('--accent-soft', hexToRgba(p.button_color, 0.16));
    }
    if (p.button_text_color) root.setProperty('--accent-text', p.button_text_color);
    if (p.destructive_text_color) {
      root.setProperty('--destructive', p.destructive_text_color);
      root.setProperty('--destructive-soft', hexToRgba(p.destructive_text_color, 0.14));
    }

    // Подстраиваем elevated-поверхность и границы для светлой темы Telegram
    if (tg.colorScheme === 'light') {
      root.setProperty('--surface-elevated', '#eef1f6');
      root.setProperty('--border', 'rgba(0, 0, 0, 0.08)');
      if (!p.bg_color) root.setProperty('--bg', '#f5f6f8');
      if (!p.secondary_bg_color && !p.section_bg_color) root.setProperty('--surface', '#ffffff');
    }

    try {
      if (p.bg_color && tg.setHeaderColor) tg.setHeaderColor(p.bg_color);
      if (p.bg_color && tg.setBackgroundColor) tg.setBackgroundColor(p.bg_color);
    } catch (_) {}
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex).replace('#', '');
    if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function initTelegram() {
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      applyTelegramTheme();
      tg.onEvent('themeChanged', applyTelegramTheme);
      tg.BackButton.onClick(handleBackAction);
      tg.MainButton.onClick(saveCurrentWorkout);
    } catch (_) {}
  }

  function syncTelegramButtons() {
    if (!tg) return;

    // BackButton показываем при открытых модалках или вложенных экранах
    const shouldShowBack = Boolean(state.activeModal) || state.screen === 'detail' || state.screen === 'editor';
    try {
      if (shouldShowBack) {
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }
    } catch (_) {}

    // MainButton используем в редакторе внутри Telegram, в браузере оставляем обычную кнопку
    if (isTelegramEnv && state.screen === 'editor' && !state.activeModal) {
      dom.editorSaveWrap.classList.add('hidden');
      try {
        tg.MainButton.setText('Сохранить тренировку');
        tg.MainButton.show();
      } catch (_) {}
    } else {
      dom.editorSaveWrap.classList.toggle('hidden', state.screen !== 'editor');
      try {
        tg.MainButton.hide();
      } catch (_) {}
    }
  }

  // === Работа с localStorage ===
  function loadStorage() {
    try {
      const exRaw = localStorage.getItem(STORAGE_KEYS.EXERCISES);
      state.exercises = exRaw ? JSON.parse(exRaw) : [];
      if (!Array.isArray(state.exercises)) state.exercises = [];
    } catch (_) {
      state.exercises = [];
    }

    try {
      const wRaw = localStorage.getItem(STORAGE_KEYS.WORKOUTS);
      state.workouts = wRaw ? JSON.parse(wRaw) : [];
      if (!Array.isArray(state.workouts)) state.workouts = [];
    } catch (_) {
      state.workouts = [];
    }
  }

  function saveExercises() {
    localStorage.setItem(STORAGE_KEYS.EXERCISES, JSON.stringify(state.exercises));
  }

  function saveWorkouts() {
    localStorage.setItem(STORAGE_KEYS.WORKOUTS, JSON.stringify(state.workouts));
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function saveDraft() {
    if (!state.editor) return;
    const payload = {
      id: state.editor.id || null,
      date: state.editor.date,
      title: state.editor.title,
      exercises: state.editor.exercises.map((item) => ({
        exerciseId: item.exerciseId,
        exerciseName: item.exerciseName,
        sets: item.sets.map((s) => ({ weight: s.weight, reps: s.reps })),
      })),
      updatedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(payload));
  }

  function clearDraft() {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
  }

  // === Бизнес-логика данных ===
  function getExerciseById(id) {
    return state.exercises.find((e) => e.id === id) || null;
  }

  function resolveExerciseInfo(workoutExercise) {
    const found = getExerciseById(workoutExercise.exerciseId);
    if (found) {
      return { name: found.name, isDeleted: false };
    }
    return {
      name: workoutExercise.exerciseName || 'Удалённое упражнение',
      isDeleted: true,
    };
  }

  function getSortedWorkouts() {
    return [...state.workouts].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function getExerciseHistory(exerciseId, excludeWorkoutId = null) {
    const sorted = getSortedWorkouts();
    const entries = [];
    for (const workout of sorted) {
      if (excludeWorkoutId && workout.id === excludeWorkoutId) continue;
      const matched = (workout.exercises || []).filter((ex) => ex.exerciseId === exerciseId);
      for (const item of matched) {
        if (item.sets && item.sets.length > 0) {
          entries.push({
            workoutId: workout.id,
            date: workout.date,
            title: workout.title,
            sets: item.sets,
          });
        }
      }
    }
    return entries;
  }

  function getPreviousSetHint(exerciseId, setIndex, excludeWorkoutId = null) {
    const history = getExerciseHistory(exerciseId, excludeWorkoutId);
    if (history.length === 0) return null;
    const latest = history[0];
    const prevSet = latest.sets[setIndex];
    if (!prevSet) return null;
    const hasWeight = prevSet.weight !== '' && prevSet.weight !== null && prevSet.weight !== undefined;
    const hasReps = prevSet.reps !== '' && prevSet.reps !== null && prevSet.reps !== undefined;
    if (!hasWeight && !hasReps) return null;
    return { weight: prevSet.weight ?? '', reps: prevSet.reps ?? '' };
  }

  function createExerciseInDirectory(name) {
    const trimmed = name.trim();
    if (!trimmed) return null;

    const existing = state.exercises.find((e) => e.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;

    const newEx = {
      id: generateId('ex'),
      name: trimmed,
      createdAt: Date.now(),
    };
    state.exercises.push(newEx);
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    saveExercises();
    return newEx;
  }

  function renameExerciseInDirectory(id, newName) {
    const trimmed = newName.trim();
    if (!trimmed) return false;

    const ex = getExerciseById(id);
    if (!ex) return false;

    ex.name = trimmed;
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    saveExercises();

    // Обновляем fallback-имя в прошлых тренировках и в текущем черновике
    let workoutsChanged = false;
    for (const w of state.workouts) {
      for (const item of w.exercises || []) {
        if (item.exerciseId === id) {
          item.exerciseName = trimmed;
          workoutsChanged = true;
        }
      }
    }
    if (workoutsChanged) saveWorkouts();

    if (state.editor) {
      for (const item of state.editor.exercises) {
        if (item.exerciseId === id) item.exerciseName = trimmed;
      }
      saveDraft();
    }
    return true;
  }

  function deleteExerciseFromDirectory(id) {
    const ex = getExerciseById(id);
    if (!ex) return;

    // Фиксируем fallback-название во всех тренировках перед удалением из справочника
    let workoutsChanged = false;
    for (const w of state.workouts) {
      for (const item of w.exercises || []) {
        if (item.exerciseId === id && !item.exerciseName) {
          item.exerciseName = ex.name;
          workoutsChanged = true;
        }
      }
    }
    if (workoutsChanged) saveWorkouts();

    state.exercises = state.exercises.filter((e) => e.id !== id);
    saveExercises();
  }

  // === Навигация ===
  function navigate(targetScreen) {
    if (state.screen !== targetScreen) {
      if (state.screen === 'calendar' || state.screen === 'exercises') {
        state.previousScreen = state.screen;
      }
      state.screen = targetScreen;
    }

    Object.entries(dom.screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === targetScreen);
    });

    const isSubScreen = targetScreen === 'detail' || targetScreen === 'editor';
    dom.bottomNav.classList.toggle('hidden', isSubScreen);
    dom.app.classList.toggle('no-bottom-nav', isSubScreen);
    dom.topbarBack.classList.toggle('hidden', !isSubScreen);
    dom.topbarRight.innerHTML = '';

    dom.navItems.forEach((btn) => {
      const nav = btn.dataset.nav;
      btn.classList.toggle('active', nav === targetScreen);
    });

    if (targetScreen === 'calendar') {
      dom.topbarTitle.textContent = 'Тренировки';
      renderCalendar();
    } else if (targetScreen === 'exercises') {
      dom.topbarTitle.textContent = 'Упражнения';
      renderExercises();
    } else if (targetScreen === 'detail') {
      dom.topbarTitle.textContent = 'Тренировка';
      renderWorkoutDetail();
    } else if (targetScreen === 'editor') {
      dom.topbarTitle.textContent = state.editor && state.editor.id ? 'Редактирование' : 'Новая тренировка';
      renderEditor();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
    syncTelegramButtons();
  }

  function handleBackAction() {
    if (state.activeModal) {
      closeModal(state.activeModal);
      return;
    }
    if (state.screen === 'detail') {
      navigate('calendar');
      return;
    }
    if (state.screen === 'editor') {
      navigate(state.previousScreen === 'exercises' ? 'exercises' : 'calendar');
    }
  }

  // === Рендер 1: Календарь ===
  function renderCalendar() {
    const draft = loadDraft();
    if (draft && ((draft.exercises && draft.exercises.length > 0) || (draft.title && draft.title.trim()))) {
      const titleText = draft.title && draft.title.trim() ? draft.title.trim() : 'Без названия';
      const exCount = (draft.exercises || []).length;
      dom.draftBannerText.textContent = `${titleText} · ${exCount} ${pluralize(exCount, 'упр.', 'упр.', 'упр.')}`;
      dom.draftBanner.classList.remove('hidden');
    } else {
      dom.draftBanner.classList.add('hidden');
    }

    const sorted = getSortedWorkouts();
    if (sorted.length === 0) {
      dom.workoutsList.innerHTML = '';
      dom.calendarEmpty.classList.remove('hidden');
      return;
    }

    dom.calendarEmpty.classList.add('hidden');
    dom.workoutsList.innerHTML = sorted
      .map((w) => {
        const exCount = (w.exercises || []).length;
        const setsCount = (w.exercises || []).reduce((sum, ex) => sum + (ex.sets ? ex.sets.length : 0), 0);
        const previewNames = (w.exercises || [])
          .map((ex) => resolveExerciseInfo(ex).name)
          .join(', ');

        return `
          <button class="workout-card" type="button" data-open-workout="${escapeHtml(w.id)}">
            <div class="workout-card-top">
              <span class="workout-date-chip">${escapeHtml(formatWorkoutDate(w.date))}</span>
              <span class="workout-stats">${exCount} упр. · ${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}</span>
            </div>
            <h3 class="workout-title">${escapeHtml(w.title || 'Тренировка')}</h3>
            ${previewNames ? `<p class="workout-preview">${escapeHtml(previewNames)}</p>` : ''}
          </button>
        `;
      })
      .join('');
  }

  // === Рендер 1.1: Детали тренировки ===
  function renderWorkoutDetail() {
    const workout = state.workouts.find((w) => w.id === state.selectedWorkoutId);
    if (!workout) {
      navigate('calendar');
      return;
    }

    const exCount = (workout.exercises || []).length;
    const setsCount = (workout.exercises || []).reduce((sum, ex) => sum + (ex.sets ? ex.sets.length : 0), 0);

    const exercisesHtml = (workout.exercises || [])
      .map((ex) => {
        const info = resolveExerciseInfo(ex);
        const rowsHtml = (ex.sets || [])
          .map(
            (set, idx) => `
              <tr>
                <td class="set-num-col">${idx + 1}</td>
                <td>${set.weight !== '' && set.weight !== undefined ? `${escapeHtml(formatNumber(set.weight))} кг` : '—'}</td>
                <td>${set.reps !== '' && set.reps !== undefined ? escapeHtml(formatNumber(set.reps)) : '—'}</td>
              </tr>
            `
          )
          .join('');

        return `
          <div class="detail-exercise-card">
            <h3 class="detail-exercise-name">
              <span>${escapeHtml(info.name)}</span>
              ${info.isDeleted ? '<span class="deleted-tag">удалено</span>' : ''}
            </h3>
            <table class="sets-table">
              <thead>
                <tr>
                  <th class="set-num-col">#</th>
                  <th>Вес</th>
                  <th>Повторения</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="3" style="color:var(--hint)">Нет подходов</td></tr>'}
              </tbody>
            </table>
          </div>
        `;
      })
      .join('');

    dom.detailContent.innerHTML = `
      <div class="card detail-header-card">
        <div class="detail-date">${escapeHtml(formatWorkoutDate(workout.date))}</div>
        <h2 class="detail-title">${escapeHtml(workout.title || 'Тренировка')}</h2>
        <div class="detail-meta-row">
          <span>${exCount} ${pluralize(exCount, 'упражнение', 'упражнения', 'упражнений')}</span>
          <span>•</span>
          <span>${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}</span>
        </div>
      </div>

      <div class="detail-exercises">${exercisesHtml}</div>

      <div class="detail-actions">
        <button id="detail-edit-btn" class="btn btn-primary" type="button">Редактировать</button>
        <button id="detail-delete-btn" class="btn btn-danger" type="button">Удалить</button>
      </div>
    `;

    document.getElementById('detail-edit-btn').addEventListener('click', () => {
      haptic('light');
      openEditorForWorkout(workout);
    });

    document.getElementById('detail-delete-btn').addEventListener('click', async () => {
      haptic('warning');
      const confirmed = await openConfirmDialog({
        title: 'Удалить тренировку?',
        message: `Запись «${workout.title || 'Тренировка'}» от ${formatWorkoutDate(workout.date)} будет удалена безвозвратно.`,
        confirmText: 'Удалить',
        danger: true,
      });
      if (!confirmed) return;

      state.workouts = state.workouts.filter((w) => w.id !== workout.id);
      saveWorkouts();
      haptic('success');
      showToast('Тренировка удалена');
      navigate('calendar');
    });
  }

  // === Рендер 2: Справочник упражнений ===
  function renderExercises() {
    const query = state.exerciseSearch.trim().toLowerCase();
    const filtered = state.exercises.filter((ex) => ex.name.toLowerCase().includes(query));

    if (filtered.length === 0) {
      dom.exercisesList.innerHTML = '';
      dom.exercisesEmpty.classList.remove('hidden');
      dom.exercisesEmptyDesc.textContent = query
        ? 'По вашему запросу ничего не найдено.'
        : 'Добавьте свои упражнения — их можно будет быстро выбирать в тренировках.';
      return;
    }

    dom.exercisesEmpty.classList.add('hidden');
    dom.exercisesList.innerHTML = filtered
      .map((ex) => {
        const count = getExerciseHistory(ex.id).length;
        const subText = count > 0
          ? `${count} ${pluralize(count, 'тренировка', 'тренировки', 'тренировок')}`
          : 'Ещё не выполнялось';

        return `
          <div class="exercise-row">
            <button class="exercise-row-main" type="button" data-open-history="${escapeHtml(ex.id)}">
              <span class="exercise-row-name">${escapeHtml(ex.name)}</span>
              <span class="exercise-row-sub">${subText}</span>
            </button>
            <div class="exercise-row-actions">
              <button class="icon-btn icon-btn-subtle" type="button" data-rename-exercise="${escapeHtml(ex.id)}" aria-label="Переименовать">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </button>
              <button class="icon-btn icon-btn-danger" type="button" data-delete-exercise="${escapeHtml(ex.id)}" aria-label="Удалить">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                  <path d="M10 11v6"></path>
                  <path d="M14 11v6"></path>
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // === Рендер 3: Редактор тренировки ===
  function openNewWorkoutEditor(useDraftIfPresent = true) {
    if (useDraftIfPresent) {
      const draft = loadDraft();
      if (draft) {
        state.editor = hydrateEditorState(draft);
        state.expandedUids = new Set(
          state.editor.exercises.length > 0 ? [state.editor.exercises[state.editor.exercises.length - 1].uid] : []
        );
        navigate('editor');
        return;
      }
    }

    state.editor = {
      id: null,
      date: getTodayISO(),
      title: '',
      exercises: [],
    };
    state.expandedUids = new Set();
    saveDraft();
    navigate('editor');
  }

  function openEditorForWorkout(workout) {
    state.editor = hydrateEditorState({
      id: workout.id,
      date: workout.date,
      title: workout.title,
      exercises: workout.exercises || [],
    });
    state.expandedUids = new Set(state.editor.exercises.length > 0 ? [state.editor.exercises[0].uid] : []);
    saveDraft();
    navigate('editor');
  }

  function hydrateEditorState(source) {
    return {
      id: source.id || null,
      date: source.date || getTodayISO(),
      title: source.title || '',
      exercises: (source.exercises || []).map((ex) => ({
        uid: generateId('we'),
        exerciseId: ex.exerciseId,
        exerciseName: resolveExerciseInfo(ex).name,
        sets: (ex.sets || []).map((s) => ({
          weight: s.weight ?? '',
          reps: s.reps ?? '',
        })),
      })),
    };
  }

  function renderEditor() {
    if (!state.editor) return;
    dom.editorDate.value = state.editor.date;
    dom.editorTitle.value = state.editor.title;

    if (state.editor.exercises.length === 0) {
      dom.editorExercises.innerHTML = '';
      return;
    }

    dom.editorExercises.innerHTML = state.editor.exercises
      .map((item) => {
        const isOpen = state.expandedUids.has(item.uid);
        const info = resolveExerciseInfo(item);
        const setsCount = item.sets.length;

        const setsHtml = item.sets
          .map((set, sIdx) => {
            const prev = getPreviousSetHint(item.exerciseId, sIdx, state.editor.id);
            const prevBtnHtml = prev
              ? `
                <div class="prev-hint-row">
                  <button
                    class="prev-hint-btn"
                    type="button"
                    data-apply-prev="${escapeHtml(item.uid)}"
                    data-set-index="${sIdx}"
                    data-prev-weight="${escapeHtml(prev.weight)}"
                    data-prev-reps="${escapeHtml(prev.reps)}"
                  >
                    <span>Пред: ${escapeHtml(prev.weight || '0')} × ${escapeHtml(prev.reps || '0')}</span>
                  </button>
                </div>
              `
              : '';

            return `
              <div class="set-item">
                <div class="set-row">
                  <div class="set-index">${sIdx + 1}</div>
                  <input
                    class="input set-input"
                    type="text"
                    inputmode="decimal"
                    placeholder="кг"
                    value="${escapeHtml(set.weight)}"
                    data-set-field="weight"
                    data-uid="${escapeHtml(item.uid)}"
                    data-set-index="${sIdx}"
                    aria-label="Вес подхода ${sIdx + 1}"
                  />
                  <input
                    class="input set-input"
                    type="text"
                    inputmode="numeric"
                    placeholder="повт."
                    value="${escapeHtml(set.reps)}"
                    data-set-field="reps"
                    data-uid="${escapeHtml(item.uid)}"
                    data-set-index="${sIdx}"
                    aria-label="Повторения подхода ${sIdx + 1}"
                  />
                  <button
                    class="icon-btn icon-btn-subtle"
                    type="button"
                    data-remove-set="${escapeHtml(item.uid)}"
                    data-set-index="${sIdx}"
                    aria-label="Удалить подход"
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>
                ${prevBtnHtml}
              </div>
            `;
          })
          .join('');

        return `
          <div class="accordion ${isOpen ? 'open' : ''}" data-accordion-uid="${escapeHtml(item.uid)}">
            <div class="accordion-header">
              <button class="accordion-toggle" type="button" data-toggle-accordion="${escapeHtml(item.uid)}">
                <svg class="accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <div class="accordion-title-wrap">
                  <span class="accordion-title">${escapeHtml(info.name)}</span>
                  <span class="accordion-count">${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}</span>
                </div>
              </button>
              <div class="accordion-header-actions">
                <button class="history-pill-btn" type="button" data-editor-history="${escapeHtml(item.exerciseId)}">История</button>
                <button class="icon-btn icon-btn-danger" type="button" data-remove-workout-ex="${escapeHtml(item.uid)}" aria-label="Удалить упражнение">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                  </svg>
                </button>
              </div>
            </div>
            <div class="accordion-body">
              <div class="sets-header-row">
                <span>#</span>
                <span>Вес (кг)</span>
                <span>Повт.</span>
                <span></span>
              </div>
              ${setsHtml}
              <button class="btn btn-secondary btn-block add-set-btn" type="button" data-add-set="${escapeHtml(item.uid)}">
                + Добавить подход
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function addExerciseToEditor(exercise) {
    if (!state.editor || !exercise) return;
    const uid = generateId('we');
    state.editor.exercises.push({
      uid,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      sets: [{ weight: '', reps: '' }],
    });
    state.expandedUids.add(uid);
    saveDraft();
    renderEditor();
    haptic('light');
  }

  function saveCurrentWorkout() {
    if (!state.editor) return;

    if (state.editor.exercises.length === 0) {
      haptic('error');
      showToast('Добавьте хотя бы одно упражнение');
      return;
    }

    const cleanedExercises = state.editor.exercises.map((item) => {
      const info = resolveExerciseInfo(item);
      const validSets = item.sets
        .map((s) => ({
          weight: normalizeWeightInput(s.weight),
          reps: normalizeRepsInput(s.reps),
        }))
        .filter((s) => s.weight !== '' || s.reps !== '');

      return {
        exerciseId: item.exerciseId,
        exerciseName: info.name,
        sets: validSets.length > 0 ? validSets : [{ weight: '', reps: '' }],
      };
    });

    const title = state.editor.title.trim() || 'Тренировка';
    const date = state.editor.date || getTodayISO();

    if (state.editor.id) {
      const idx = state.workouts.findIndex((w) => w.id === state.editor.id);
      if (idx !== -1) {
        state.workouts[idx] = {
          ...state.workouts[idx],
          date,
          title,
          exercises: cleanedExercises,
        };
      }
      state.selectedWorkoutId = state.editor.id;
    } else {
      const newWorkout = {
        id: generateId('w'),
        date,
        title,
        exercises: cleanedExercises,
        createdAt: Date.now(),
      };
      state.workouts.push(newWorkout);
      state.selectedWorkoutId = newWorkout.id;
    }

    saveWorkouts();
    clearDraft();
    state.editor = null;
    haptic('success');
    showToast('Тренировка сохранена');
    navigate('calendar');
  }

  // === Модальные окна ===
  function openModal(modalId) {
    state.activeModal = modalId;
    document.getElementById(modalId).classList.remove('hidden');
    syncTelegramButtons();
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
    if (state.activeModal === modalId) {
      state.activeModal = null;
    }
    if (modalId === 'modal-dialog' && state.dialogResolve) {
      const resolve = state.dialogResolve;
      state.dialogResolve = null;
      resolve(null);
    }
    syncTelegramButtons();
  }

  // Модалка выбора упражнения
  function openExercisePicker() {
    state.pickerSearch = '';
    dom.pickerSearch.value = '';
    renderPickerList();
    openModal('modal-picker');
    setTimeout(() => dom.pickerSearch.focus(), 120);
  }

  function renderPickerList() {
    const q = state.pickerSearch.trim();
    const qLower = q.toLowerCase();
    const filtered = state.exercises.filter((ex) => ex.name.toLowerCase().includes(qLower));
    const exactExists = state.exercises.some((ex) => ex.name.toLowerCase() === qLower);

    if (q && !exactExists) {
      dom.pickerCreateBtn.textContent = `+ Создать и добавить «${q}»`;
      dom.pickerCreateBtn.classList.remove('hidden');
    } else {
      dom.pickerCreateBtn.classList.add('hidden');
    }

    if (filtered.length === 0) {
      dom.pickerList.innerHTML = `<div class="picker-empty">${
        q ? 'Совпадений нет — нажмите кнопку выше, чтобы создать.' : 'Справочник пуст. Введите название нового упражнения.'
      }</div>`;
      return;
    }

    dom.pickerList.innerHTML = filtered
      .map(
        (ex) => `
          <button class="picker-item" type="button" data-pick-exercise="${escapeHtml(ex.id)}">
            <span>${escapeHtml(ex.name)}</span>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
        `
      )
      .join('');
  }

  // Модалка истории упражнения
  function openExerciseHistory(exerciseId) {
    const ex = getExerciseById(exerciseId);
    const excludeId = state.screen === 'editor' && state.editor ? state.editor.id : null;
    const history = getExerciseHistory(exerciseId, excludeId);

    dom.historyTitle.textContent = ex ? ex.name : 'История упражнения';

    if (history.length === 0) {
      dom.historyList.innerHTML = '<div class="picker-empty">По этому упражнению ещё нет сохранённых тренировок.</div>';
    } else {
      dom.historyList.innerHTML = history
        .map((entry) => {
          const chips = entry.sets
            .map((s, idx) => {
              const w = s.weight !== '' && s.weight !== undefined ? formatNumber(s.weight) : '0';
              const r = s.reps !== '' && s.reps !== undefined ? formatNumber(s.reps) : '0';
              return `<span class="history-set-chip">${idx + 1}: ${escapeHtml(w)} кг × ${escapeHtml(r)}</span>`;
            })
            .join('');

          return `
            <div class="history-card">
              <div class="history-card-head">
                <span class="history-date">${escapeHtml(formatWorkoutDate(entry.date))}</span>
                <span class="history-workout-title">${escapeHtml(entry.title || 'Тренировка')}</span>
              </div>
              <div class="history-sets-chips">${chips}</div>
            </div>
          `;
        })
        .join('');
    }

    openModal('modal-history');
  }

  // Универсальный диалог (Confirm / Prompt)
  function openConfirmDialog({ title, message = '', confirmText = 'ОК', danger = false }) {
    return new Promise((resolve) => {
      state.dialogResolve = resolve;
      dom.dialogTitle.textContent = title;
      dom.dialogMessage.textContent = message;
      dom.dialogMessage.classList.toggle('hidden', !message);
      dom.dialogInputWrap.classList.add('hidden');
      dom.dialogConfirm.textContent = confirmText;
      dom.dialogConfirm.className = `btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`;
      openModal('modal-dialog');
    });
  }

  function openPromptDialog({ title, placeholder = '', defaultValue = '', confirmText = 'Сохранить' }) {
    return new Promise((resolve) => {
      state.dialogResolve = resolve;
      dom.dialogTitle.textContent = title;
      dom.dialogMessage.classList.add('hidden');
      dom.dialogInputWrap.classList.remove('hidden');
      dom.dialogInput.placeholder = placeholder;
      dom.dialogInput.value = defaultValue;
      dom.dialogConfirm.textContent = confirmText;
      dom.dialogConfirm.className = 'btn btn-primary';
      openModal('modal-dialog');
      setTimeout(() => {
        dom.dialogInput.focus();
        dom.dialogInput.select();
      }, 80);
    });
  }

  // === Обработчики событий ===
  function bindEvents() {
    // Назад в шапке
    dom.topbarBack.addEventListener('click', () => {
      haptic('light');
      handleBackAction();
    });

    // Нижняя навигация
    dom.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav;
        haptic('selection');
        if (nav === 'editor') {
          openNewWorkoutEditor(true);
        } else {
          navigate(nav);
        }
      });
    });

    // Календарь: пустое состояние и черновик
    dom.emptyCreateBtn.addEventListener('click', () => {
      haptic('light');
      openNewWorkoutEditor(false);
    });

    dom.draftResumeBtn.addEventListener('click', () => {
      haptic('light');
      openNewWorkoutEditor(true);
    });

    dom.draftDiscardBtn.addEventListener('click', async () => {
      haptic('warning');
      const ok = await openConfirmDialog({
        title: 'Удалить черновик?',
        message: 'Несохранённые подходы будут потеряны.',
        confirmText: 'Удалить',
        danger: true,
      });
      if (!ok) return;
      clearDraft();
      renderCalendar();
      showToast('Черновик удалён');
    });

    // Календарь: клик по карточке тренировки
    dom.workoutsList.addEventListener('click', (e) => {
      const card = e.target.closest('[data-open-workout]');
      if (!card) return;
      haptic('light');
      state.selectedWorkoutId = card.dataset.openWorkout;
      navigate('detail');
    });

    // Упражнения: поиск и добавление
    dom.exerciseSearch.addEventListener('input', (e) => {
      state.exerciseSearch = e.target.value;
      renderExercises();
    });

    const handleAddExerciseClick = async () => {
      haptic('light');
      const name = await openPromptDialog({
        title: 'Новое упражнение',
        placeholder: 'Например: Жим лёжа',
        confirmText: 'Добавить',
      });
      if (!name || !name.trim()) return;
      createExerciseInDirectory(name);
      renderExercises();
      haptic('success');
      showToast('Упражнение добавлено');
    };

    dom.addExerciseBtn.addEventListener('click', handleAddExerciseClick);
    dom.emptyAddExerciseBtn.addEventListener('click', handleAddExerciseClick);

    // Упражнения: история, переименование, удаление
    dom.exercisesList.addEventListener('click', async (e) => {
      const historyBtn = e.target.closest('[data-open-history]');
      if (historyBtn) {
        haptic('light');
        openExerciseHistory(historyBtn.dataset.openHistory);
        return;
      }

      const renameBtn = e.target.closest('[data-rename-exercise]');
      if (renameBtn) {
        const id = renameBtn.dataset.renameExercise;
        const ex = getExerciseById(id);
        if (!ex) return;
        haptic('light');
        const newName = await openPromptDialog({
          title: 'Переименовать',
          defaultValue: ex.name,
          confirmText: 'Сохранить',
        });
        if (!newName || !newName.trim() || newName.trim() === ex.name) return;
        renameExerciseInDirectory(id, newName);
        renderExercises();
        haptic('success');
        showToast('Название обновлено');
        return;
      }

      const deleteBtn = e.target.closest('[data-delete-exercise]');
      if (deleteBtn) {
        const id = deleteBtn.dataset.deleteExercise;
        const ex = getExerciseById(id);
        if (!ex) return;
        haptic('warning');
        const ok = await openConfirmDialog({
          title: 'Удалить упражнение?',
          message: `«${ex.name}» исчезнет из справочника. В прошлых тренировках запись сохранится.`,
          confirmText: 'Удалить',
          danger: true,
        });
        if (!ok) return;
        deleteExerciseFromDirectory(id);
        renderExercises();
        haptic('success');
        showToast('Упражнение удалено');
      }
    });

    // Редактор: шапка (дата, название)
    dom.editorDate.addEventListener('change', (e) => {
      if (!state.editor) return;
      state.editor.date = e.target.value || getTodayISO();
      saveDraft();
    });

    dom.editorTitle.addEventListener('input', (e) => {
      if (!state.editor) return;
      state.editor.title = e.target.value;
      saveDraft();
    });

    dom.addWorkoutExerciseBtn.addEventListener('click', () => {
      haptic('light');
      openExercisePicker();
    });

    dom.editorSaveBtn.addEventListener('click', saveCurrentWorkout);

    // Редактор: делегирование кликов внутри списка упражнений
    dom.editorExercises.addEventListener('click', (e) => {
      if (!state.editor) return;

      // Сворачивание / разворачивание аккордеона
      const toggleBtn = e.target.closest('[data-toggle-accordion]');
      if (toggleBtn) {
        const uid = toggleBtn.dataset.toggleAccordion;
        if (state.expandedUids.has(uid)) {
          state.expandedUids.delete(uid);
        } else {
          state.expandedUids.add(uid);
        }
        const acc = toggleBtn.closest('.accordion');
        if (acc) acc.classList.toggle('open', state.expandedUids.has(uid));
        haptic('selection');
        return;
      }

      // Кнопка «История» в шапке аккордеона
      const histBtn = e.target.closest('[data-editor-history]');
      if (histBtn) {
        haptic('light');
        openExerciseHistory(histBtn.dataset.editorHistory);
        return;
      }

      // Удаление упражнения из тренировки
      const removeExBtn = e.target.closest('[data-remove-workout-ex]');
      if (removeExBtn) {
        const uid = removeExBtn.dataset.removeWorkoutEx;
        state.editor.exercises = state.editor.exercises.filter((ex) => ex.uid !== uid);
        state.expandedUids.delete(uid);
        saveDraft();
        renderEditor();
        haptic('warning');
        return;
      }

      // Подстановка значений с прошлой тренировки
      const prevBtn = e.target.closest('[data-apply-prev]');
      if (prevBtn) {
        const uid = prevBtn.dataset.applyPrev;
        const sIdx = Number(prevBtn.dataset.setIndex);
        const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
        if (!exItem || !exItem.sets[sIdx]) return;

        exItem.sets[sIdx].weight = prevBtn.dataset.prevWeight;
        exItem.sets[sIdx].reps = prevBtn.dataset.prevReps;
        saveDraft();
        renderEditor();
        haptic('light');
        showToast(`Подставлено: ${prevBtn.dataset.prevWeight || '0'} × ${prevBtn.dataset.prevReps || '0'}`);
        return;
      }

      // Добавление подхода (копирует вес и повторения из предыдущего)
      const addSetBtn = e.target.closest('[data-add-set]');
      if (addSetBtn) {
        const uid = addSetBtn.dataset.addSet;
        const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
        if (!exItem) return;

        const lastSet = exItem.sets[exItem.sets.length - 1];
        exItem.sets.push({
          weight: lastSet ? lastSet.weight : '',
          reps: lastSet ? lastSet.reps : '',
        });
        saveDraft();
        renderEditor();
        haptic('light');
        return;
      }

      // Удаление подхода
      const removeSetBtn = e.target.closest('[data-remove-set]');
      if (removeSetBtn) {
        const uid = removeSetBtn.dataset.removeSet;
        const sIdx = Number(removeSetBtn.dataset.setIndex);
        const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
        if (!exItem) return;

        exItem.sets.splice(sIdx, 1);
        if (exItem.sets.length === 0) {
          exItem.sets.push({ weight: '', reps: '' });
        }
        saveDraft();
        renderEditor();
        haptic('light');
      }
    });

    // Редактор: ввод веса и повторений (без перерисовки DOM, чтобы не терять фокус)
    dom.editorExercises.addEventListener('input', (e) => {
      const input = e.target.closest('[data-set-field]');
      if (!input || !state.editor) return;

      const uid = input.dataset.uid;
      const sIdx = Number(input.dataset.setIndex);
      const field = input.dataset.setField;
      const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
      if (!exItem || !exItem.sets[sIdx]) return;

      if (field === 'weight') {
        const cleaned = normalizeWeightInput(input.value);
        if (input.value !== cleaned && !input.value.endsWith(',')) {
          input.value = cleaned;
        }
        exItem.sets[sIdx].weight = cleaned;
      } else if (field === 'reps') {
        const cleaned = normalizeRepsInput(input.value);
        if (input.value !== cleaned) input.value = cleaned;
        exItem.sets[sIdx].reps = cleaned;
      }
      saveDraft();
    });

    // Модалка выбора упражнения
    dom.pickerSearch.addEventListener('input', (e) => {
      state.pickerSearch = e.target.value;
      renderPickerList();
    });

    dom.pickerCreateBtn.addEventListener('click', () => {
      const name = state.pickerSearch.trim();
      if (!name) return;
      const newEx = createExerciseInDirectory(name);
      closeModal('modal-picker');
      addExerciseToEditor(newEx);
      showToast(`Создано «${newEx.name}»`);
    });

    dom.pickerList.addEventListener('click', (e) => {
      const item = e.target.closest('[data-pick-exercise]');
      if (!item) return;
      const ex = getExerciseById(item.dataset.pickExercise);
      if (!ex) return;
      closeModal('modal-picker');
      addExerciseToEditor(ex);
    });

    // Закрытие модалок по кнопке и клику на фон
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        haptic('light');
        closeModal(btn.dataset.closeModal);
      });
    });

    [dom.modalPicker, dom.modalHistory, dom.modalDialog].forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          closeModal(overlay.id);
        }
      });
    });

    // Кнопки универсального диалога
    dom.dialogCancel.addEventListener('click', () => {
      if (state.dialogResolve) {
        const resolve = state.dialogResolve;
        state.dialogResolve = null;
        resolve(dom.dialogInputWrap.classList.contains('hidden') ? false : null);
      }
      closeModal('modal-dialog');
    });

    const submitDialog = () => {
      if (state.dialogResolve) {
        const resolve = state.dialogResolve;
        state.dialogResolve = null;
        const isPrompt = !dom.dialogInputWrap.classList.contains('hidden');
        resolve(isPrompt ? dom.dialogInput.value : true);
      }
      closeModal('modal-dialog');
    };

    dom.dialogConfirm.addEventListener('click', submitDialog);
    dom.dialogInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitDialog();
      }
    });
  }

  // === Запуск ===
  function init() {
    initTelegram();
    loadStorage();
    bindEvents();
    navigate('calendar');
  }

  init();
})();
