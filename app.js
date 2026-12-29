(() => {
  'use strict';

  // === Версия приложения ===
  const APP_VERSION = 'v1.2';

  // === Базовые мышечные группы ===
  const MUSCLE_GROUPS = [
    'Грудь',
    'Спина',
    'Ноги',
    'Плечи',
    'Руки',
    'Пресс',
    'Кардио',
    'Другое',
  ];
  const DEFAULT_MUSCLE_GROUP = 'Другое';

  const MONTH_NAMES = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ];

  // === Фиксированные цвета для системной обвязки Telegram ===
  const THEME_COLORS = {
    BG: '#0a0a0c',
    HEADER: '#0f0f12',
    ACCENT: '#9e1b32',
    ACCENT_TEXT: '#f5f5f7',
  };

  // === Ключи localStorage ===
  const STORAGE_KEYS = {
    EXERCISES: 'gym_tracker_exercises_v1',
    WORKOUTS: 'gym_tracker_workouts_v1',
    DRAFT: 'gym_tracker_draft_v1',
  };

  // === Пороги свайпов ===
  const SWIPE_MIN_DISTANCE = 60;
  const SWIPE_HORIZONTAL_RATIO = 1.5;
  const EDGE_SWIPE_ZONE = 64;
  const MODAL_CLOSE_ANIM_MS = 180;

  // === Инициализация Telegram WebApp SDK ===
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const isTelegramEnv = Boolean(tg && tg.initData && tg.initData.length > 0);

  const nowInit = new Date();

  // === Состояние приложения ===
  const state = {
    screen: 'calendar', // 'calendar' | 'detail' | 'exercises' | 'editor'
    previousScreen: 'calendar',
    selectedWorkoutId: null,
    exercises: [],
    workouts: [],
    exerciseSearch: '',
    pickerSearch: '',
    pickerCreateGroup: DEFAULT_MUSCLE_GROUP,
    dialogSelectedGroup: DEFAULT_MUSCLE_GROUP,
    summaryYear: nowInit.getFullYear(),
    summaryMonth: nowInit.getMonth(), // 0-11
    datePickerYear: nowInit.getFullYear(),
    datePickerMonth: nowInit.getMonth(),
    datePickerSelected: getTodayISO(),
    editor: null, // { id, date, title, exercises: [{ uid, exerciseId, exerciseName, sets: [{ weight, reps }] }] }
    expandedUids: new Set(),
    expandedGroups: new Set(),
    expandedPickerGroups: new Set(),
    modalStack: [], // стек открытых модалок: ['modal-picker', 'modal-group-picker', ...]
    dialogResolve: null,
    dialogMode: 'confirm', // 'confirm' | 'prompt' | 'exercise'
    groupPickerResolve: null,
  };

  const modalCloseTimers = new Map();
  let swipeState = null;

  // === Кэш DOM-элементов ===
  const dom = {
    app: document.getElementById('app'),
    topbarBack: document.getElementById('topbar-back'),
    topbarTitle: document.getElementById('topbar-title'),
    topbarRight: document.getElementById('topbar-right'),
    bottomNav: document.getElementById('bottom-nav'),
    navItems: document.querySelectorAll('.nav-item'),
    versionEls: document.querySelectorAll('[data-app-version]'),
    screens: {
      calendar: document.getElementById('screen-calendar'),
      detail: document.getElementById('screen-detail'),
      exercises: document.getElementById('screen-exercises'),
      editor: document.getElementById('screen-editor'),
    },

    // Календарь и итоги месяца
    draftBanner: document.getElementById('draft-banner'),
    draftBannerText: document.getElementById('draft-banner-text'),
    draftResumeBtn: document.getElementById('draft-resume-btn'),
    draftDiscardBtn: document.getElementById('draft-discard-btn'),
    summaryPrevMonth: document.getElementById('summary-prev-month'),
    summaryNextMonth: document.getElementById('summary-next-month'),
    summaryMonthLabel: document.getElementById('summary-month-label'),
    summaryWorkoutsCount: document.getElementById('summary-workouts-count'),
    summarySetsCount: document.getElementById('summary-sets-count'),
    summaryTonnage: document.getElementById('summary-tonnage'),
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
    editorDateBtn: document.getElementById('editor-date-btn'),
    editorDateValue: document.getElementById('editor-date-value'),
    editorTitle: document.getElementById('editor-title'),
    copyWorkoutBtn: document.getElementById('copy-workout-btn'),
    editorExercises: document.getElementById('editor-exercises'),
    addWorkoutExerciseBtn: document.getElementById('add-workout-exercise-btn'),
    editorSaveWrap: document.getElementById('editor-save-wrap'),
    editorSaveBtn: document.getElementById('editor-save-btn'),

    // Модалка копирования прошлой тренировки
    modalCopyWorkout: document.getElementById('modal-copy-workout'),
    copyWorkoutList: document.getElementById('copy-workout-list'),

    // Модалка выбора упражнения
    modalPicker: document.getElementById('modal-picker'),
    pickerSearch: document.getElementById('picker-search'),
    pickerCreateWrap: document.getElementById('picker-create-wrap'),
    pickerCreateGroupBtn: document.getElementById('picker-create-group-btn'),
    pickerCreateGroupValue: document.getElementById('picker-create-group-value'),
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
    dialogInputLabel: document.getElementById('dialog-input-label'),
    dialogInput: document.getElementById('dialog-input'),
    dialogSelectWrap: document.getElementById('dialog-select-wrap'),
    dialogGroupBtn: document.getElementById('dialog-group-btn'),
    dialogGroupValue: document.getElementById('dialog-group-value'),
    dialogCancel: document.getElementById('dialog-cancel'),
    dialogConfirm: document.getElementById('dialog-confirm'),

    // Кастомный bottom sheet выбора группы мышц
    modalGroupPicker: document.getElementById('modal-group-picker'),
    groupPickerList: document.getElementById('group-picker-list'),

    // Кастомный календарь выбора даты
    modalDatePicker: document.getElementById('modal-date-picker'),
    calPrevMonth: document.getElementById('cal-prev-month'),
    calNextMonth: document.getElementById('cal-next-month'),
    calMonthLabel: document.getElementById('cal-month-label'),
    calDaysGrid: document.getElementById('cal-days-grid'),
    calTodayBtn: document.getElementById('cal-today-btn'),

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

  function toISODate(year, monthIndex, day) {
    const m = String(monthIndex + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${year}-${m}-${d}`;
  }

  function parseISODate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const [y, m, d] = isoDate.split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }

  function formatWorkoutDate(isoDate) {
    const parsed = parseISODate(isoDate);
    if (!parsed) return isoDate || '';
    const date = new Date(parsed.year, parsed.month, parsed.day);
    const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const currentYear = new Date().getFullYear();
    const yearSuffix = parsed.year !== currentYear ? ` ${parsed.year}` : '';
    return `${weekdays[date.getDay()]}, ${parsed.day} ${months[parsed.month]}${yearSuffix}`;
  }

  function formatWorkoutDateFull(isoDate) {
    const parsed = parseISODate(isoDate);
    if (!parsed) return isoDate || '';
    const date = new Date(parsed.year, parsed.month, parsed.day);
    const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    return `${weekdays[date.getDay()]}, ${parsed.day} ${months[parsed.month]} ${parsed.year}`;
  }

  function formatRuNumber(num, maxDecimals = 0) {
    const factor = Math.pow(10, maxDecimals);
    const rounded = Math.round(num * factor) / factor;
    const parts = rounded.toString().split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.length > 1 ? `${parts[0]},${parts[1]}` : parts[0];
  }

  function formatTonnage(kg) {
    if (!kg || kg <= 0) return '0 кг';
    if (kg >= 10000) {
      return `${formatRuNumber(kg / 1000, 1)} т`;
    }
    if (kg >= 1000) {
      return `${formatRuNumber(kg, 0)} кг`;
    }
    return `${formatRuNumber(kg, 1)} кг`;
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

  function normalizeMuscleGroup(group) {
    if (typeof group === 'string' && MUSCLE_GROUPS.includes(group)) {
      return group;
    }
    return DEFAULT_MUSCLE_GROUP;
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

  function renderAppVersion() {
    dom.versionEls.forEach((el) => {
      el.textContent = APP_VERSION;
    });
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

  function applyFixedTelegramChrome() {
    if (!tg) return;
    try {
      if (typeof tg.setHeaderColor === 'function') {
        tg.setHeaderColor(THEME_COLORS.HEADER);
      }
      if (typeof tg.setBackgroundColor === 'function') {
        tg.setBackgroundColor(THEME_COLORS.BG);
      }
      if (typeof tg.setBottomBarColor === 'function') {
        tg.setBottomBarColor(THEME_COLORS.HEADER);
      }
    } catch (_) {}
  }

  function initTelegram() {
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      applyFixedTelegramChrome();
      tg.BackButton.onClick(handleBackAction);
      tg.MainButton.onClick(saveCurrentWorkout);
    } catch (_) {}
  }

  function getTopModal() {
    return state.modalStack.length > 0 ? state.modalStack[state.modalStack.length - 1] : null;
  }

  function syncTelegramButtons() {
    if (!tg) return;

    const hasModal = state.modalStack.length > 0;
    const shouldShowBack = hasModal || state.screen === 'detail' || state.screen === 'editor';
    try {
      if (shouldShowBack) {
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }
    } catch (_) {}

    if (isTelegramEnv && state.screen === 'editor' && !hasModal) {
      dom.editorSaveWrap.classList.add('hidden');
      try {
        tg.MainButton.setParams({
          text: 'Сохранить тренировку',
          color: THEME_COLORS.ACCENT,
          text_color: THEME_COLORS.ACCENT_TEXT,
        });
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

    // Обратная совместимость: упражнения без muscleGroup автоматически получают «Другое»
    let exercisesMigrated = false;
    state.exercises = state.exercises.map((ex) => {
      if (!ex || typeof ex !== 'object') return ex;
      const normalized = normalizeMuscleGroup(ex.muscleGroup);
      if (ex.muscleGroup !== normalized) {
        exercisesMigrated = true;
        return { ...ex, muscleGroup: normalized };
      }
      return ex;
    }).filter((ex) => ex && typeof ex === 'object' && ex.id && ex.name);

    if (exercisesMigrated) {
      saveExercises();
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
      return {
        name: found.name,
        muscleGroup: normalizeMuscleGroup(found.muscleGroup),
        isDeleted: false,
      };
    }
    return {
      name: workoutExercise.exerciseName || 'Удалённое упражнение',
      muscleGroup: DEFAULT_MUSCLE_GROUP,
      isDeleted: true,
    };
  }

  function getSortedWorkouts() {
    return [...state.workouts].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function getMonthStats(year, monthIndex) {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
    let workoutsCount = 0;
    let setsCount = 0;
    let tonnage = 0;

    for (const w of state.workouts) {
      if (!w || typeof w.date !== 'string' || !w.date.startsWith(prefix)) continue;
      workoutsCount += 1;
      for (const ex of w.exercises || []) {
        const sets = ex.sets || [];
        setsCount += sets.length;
        for (const s of sets) {
          const weight = parseFloat(String(s.weight ?? '').replace(',', '.'));
          const reps = parseFloat(String(s.reps ?? ''));
          if (Number.isFinite(weight) && Number.isFinite(reps) && weight > 0 && reps > 0) {
            tonnage += weight * reps;
          }
        }
      }
    }

    return { workoutsCount, setsCount, tonnage };
  }

  function getExercisesGrouped(exercisesList) {
    const map = new Map();
    for (const group of MUSCLE_GROUPS) {
      map.set(group, []);
    }
    for (const ex of exercisesList) {
      const group = normalizeMuscleGroup(ex.muscleGroup);
      map.get(group).push(ex);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    }
    return map;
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

  function createExerciseInDirectory(name, muscleGroup = DEFAULT_MUSCLE_GROUP) {
    const trimmed = name.trim();
    if (!trimmed) return null;

    const existing = state.exercises.find((e) => e.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;

    const newEx = {
      id: generateId('ex'),
      name: trimmed,
      muscleGroup: normalizeMuscleGroup(muscleGroup),
      createdAt: Date.now(),
    };
    state.exercises.push(newEx);
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    saveExercises();
    return newEx;
  }

  function updateExerciseInDirectory(id, newName, newMuscleGroup) {
    const trimmed = newName.trim();
    if (!trimmed) return false;

    const ex = getExerciseById(id);
    if (!ex) return false;

    const normalizedGroup = normalizeMuscleGroup(newMuscleGroup);
    const nameChanged = ex.name !== trimmed;
    const groupChanged = normalizeMuscleGroup(ex.muscleGroup) !== normalizedGroup;

    if (!nameChanged && !groupChanged) return false;

    ex.name = trimmed;
    ex.muscleGroup = normalizedGroup;
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    saveExercises();

    if (nameChanged) {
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
    }
    return true;
  }

  function deleteExerciseFromDirectory(id) {
    const ex = getExerciseById(id);
    if (!ex) return;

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

  function cloneExercisesForEditor(rawExercises) {
    return (rawExercises || []).map((ex) => ({
      uid: generateId('we'),
      exerciseId: ex.exerciseId,
      exerciseName: resolveExerciseInfo(ex).name,
      sets: (ex.sets && ex.sets.length > 0 ? ex.sets : [{ weight: '', reps: '' }]).map((s) => ({
        weight: s.weight ?? '',
        reps: s.reps ?? '',
      })),
    }));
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
      dom.topbarTitle.textContent = 'Календарь';
      document.title = 'Календарь';
      renderCalendar();
    } else if (targetScreen === 'exercises') {
      dom.topbarTitle.textContent = 'Упражнения';
      document.title = 'Упражнения';
      renderExercises();
    } else if (targetScreen === 'detail') {
      dom.topbarTitle.textContent = 'Тренировка';
      document.title = 'Тренировка';
      renderWorkoutDetail();
    } else if (targetScreen === 'editor') {
      const editorHeading = state.editor && state.editor.id ? 'Редактирование' : 'Тренировка';
      dom.topbarTitle.textContent = editorHeading;
      document.title = editorHeading;
      renderEditor();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
    syncTelegramButtons();
  }

  function handleBackAction() {
    const topModal = getTopModal();
    if (topModal) {
      closeModal(topModal);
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

  // === Вспомогательный рендер карточки тренировки ===
  function renderWorkoutCardHtml(workout, dataAttrName) {
    const exCount = (workout.exercises || []).length;
    const setsCount = (workout.exercises || []).reduce((sum, ex) => sum + (ex.sets ? ex.sets.length : 0), 0);
    const previewNames = (workout.exercises || [])
      .map((ex) => resolveExerciseInfo(ex).name)
      .join(', ');

    return `
      <button class="workout-card" type="button" ${dataAttrName}="${escapeHtml(workout.id)}">
        <div class="workout-card-top">
          <span class="workout-date-chip">${escapeHtml(formatWorkoutDate(workout.date))}</span>
          <span class="workout-stats">${exCount} упр. · ${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}</span>
        </div>
        <h3 class="workout-title">${escapeHtml(workout.title || 'Тренировка')}</h3>
        ${previewNames ? `<p class="workout-preview">${escapeHtml(previewNames)}</p>` : ''}
      </button>
    `;
  }

  // === Рендер итогов месяца ===
  function renderMonthSummary() {
    const stats = getMonthStats(state.summaryYear, state.summaryMonth);
    dom.summaryMonthLabel.textContent = `${MONTH_NAMES[state.summaryMonth]} ${state.summaryYear}`;
    dom.summaryWorkoutsCount.textContent = String(stats.workoutsCount);
    dom.summarySetsCount.textContent = String(stats.setsCount);
    dom.summaryTonnage.textContent = formatTonnage(stats.tonnage);
  }

  // === Рендер 1: Календарь ===
  function renderCalendar() {
    const draft = loadDraft();
    if (draft && ((draft.exercises && draft.exercises.length > 0) || (draft.title && draft.title.trim()))) {
      const titleText = draft.title && draft.title.trim() ? draft.title.trim() : 'Без названия';
      const exCount = (draft.exercises || []).length;
      dom.draftBannerText.textContent = `${titleText} · ${exCount} упр.`;
      dom.draftBanner.classList.remove('hidden');
    } else {
      dom.draftBanner.classList.add('hidden');
    }

    renderMonthSummary();

    const sorted = getSortedWorkouts();
    if (sorted.length === 0) {
      dom.workoutsList.innerHTML = '';
      dom.calendarEmpty.classList.remove('hidden');
      return;
    }

    dom.calendarEmpty.classList.add('hidden');
    dom.workoutsList.innerHTML = sorted
      .map((w) => renderWorkoutCardHtml(w, 'data-open-workout'))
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
        <button id="detail-repeat-btn" class="btn btn-primary btn-block" type="button">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span>Повторить</span>
        </button>
        <div class="detail-actions-row">
          <button id="detail-edit-btn" class="btn btn-secondary" type="button">Редактировать</button>
          <button id="detail-delete-btn" class="btn btn-danger" type="button">Удалить</button>
        </div>
      </div>
    `;

    document.getElementById('detail-repeat-btn').addEventListener('click', () => {
      haptic('light');
      openEditorWithCopiedWorkout(workout);
    });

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

  // === Рендер 2: Справочник упражнений (аккордеон по мышечным группам) ===
  function renderExercises() {
    const query = state.exerciseSearch.trim().toLowerCase();
    const isSearching = query.length > 0;
    const sourceList = isSearching
      ? state.exercises.filter((ex) => ex.name.toLowerCase().includes(query))
      : state.exercises;

    if (isSearching && sourceList.length === 0) {
      dom.exercisesList.innerHTML = '';
      dom.exercisesEmpty.classList.remove('hidden');
      dom.exercisesEmptyDesc.textContent = 'По вашему запросу ничего не найдено.';
      return;
    }

    dom.exercisesEmpty.classList.add('hidden');
    const grouped = getExercisesGrouped(sourceList);
    const blocks = [];

    for (const group of MUSCLE_GROUPS) {
      const items = grouped.get(group) || [];
      if (isSearching && items.length === 0) continue;

      const isOpen = isSearching ? true : state.expandedGroups.has(group);

      const itemsHtml = items.length > 0
        ? items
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
                    <button class="icon-btn icon-btn-subtle" type="button" data-edit-exercise="${escapeHtml(ex.id)}" aria-label="Редактировать">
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
            .join('')
        : '<p class="group-empty-note">В этой группе пока нет упражнений</p>';

      blocks.push(`
        <div class="group-accordion ${isOpen ? 'open' : ''}" data-group-name="${escapeHtml(group)}">
          <button class="group-accordion-header" type="button" data-toggle-group="${escapeHtml(group)}">
            <div class="group-accordion-left">
              <svg class="group-accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
              <span class="group-accordion-title">${escapeHtml(group)}</span>
            </div>
            <span class="group-accordion-count">(${items.length})</span>
          </button>
          <div class="group-accordion-body">
            ${itemsHtml}
            <button class="btn group-add-btn btn-block" type="button" data-add-to-group="${escapeHtml(group)}">
              + Добавить в эту группу
            </button>
          </div>
        </div>
      `);
    }

    dom.exercisesList.innerHTML = blocks.join('');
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

  function openEditorWithCopiedWorkout(workout) {
    const clonedExercises = cloneExercisesForEditor(workout.exercises);
    state.editor = {
      id: null,
      date: getTodayISO(),
      title: workout.title || '',
      exercises: clonedExercises,
    };
    state.expandedUids = new Set(clonedExercises.length > 0 ? [clonedExercises[0].uid] : []);
    saveDraft();
    navigate('editor');
    showToast('Тренировка скопирована');
  }

  function applyCopiedWorkoutToCurrentEditor(workout) {
    if (!state.editor || !workout) return;
    const keepDate = state.editor.date || getTodayISO();
    const clonedExercises = cloneExercisesForEditor(workout.exercises);

    state.editor.id = null;
    state.editor.date = keepDate;
    state.editor.title = workout.title || '';
    state.editor.exercises = clonedExercises;
    state.expandedUids = new Set(clonedExercises.length > 0 ? [clonedExercises[0].uid] : []);

    saveDraft();
    renderEditor();
    haptic('success');
    showToast('Тренировка скопирована');
  }

  function hydrateEditorState(source) {
    return {
      id: source.id || null,
      date: source.date || getTodayISO(),
      title: source.title || '',
      exercises: cloneExercisesForEditor(source.exercises),
    };
  }

  function updateEditorDateDisplay() {
    if (!state.editor) return;
    dom.editorDateValue.textContent = formatWorkoutDateFull(state.editor.date);
  }

  function renderEditor() {
    if (!state.editor) return;
    updateEditorDateDisplay();
    dom.editorTitle.value = state.editor.title;

    // Кнопка копирования прошлой тренировки отображается при создании новой тренировки
    dom.copyWorkoutBtn.classList.toggle('hidden', Boolean(state.editor.id));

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

  // === Управление стеком модальных окон с плавной анимацией ===
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;

    const pendingTimer = modalCloseTimers.get(modalId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      modalCloseTimers.delete(modalId);
    }

    state.modalStack = state.modalStack.filter((id) => id !== modalId);
    state.modalStack.push(modalId);
    el.classList.remove('closing');
    el.classList.remove('hidden');
    syncTelegramButtons();
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    state.modalStack = state.modalStack.filter((id) => id !== modalId);

    if (modalId === 'modal-group-picker' && state.groupPickerResolve) {
      const resolve = state.groupPickerResolve;
      state.groupPickerResolve = null;
      resolve(null);
    }

    if (modalId === 'modal-dialog' && state.dialogResolve) {
      const resolve = state.dialogResolve;
      state.dialogResolve = null;
      resolve(state.dialogMode === 'confirm' ? false : null);
    }

    if (el && !el.classList.contains('hidden')) {
      const existingTimer = modalCloseTimers.get(modalId);
      if (existingTimer) clearTimeout(existingTimer);

      el.classList.add('closing');
      const timer = setTimeout(() => {
        el.classList.add('hidden');
        el.classList.remove('closing');
        modalCloseTimers.delete(modalId);
      }, MODAL_CLOSE_ANIM_MS);
      modalCloseTimers.set(modalId, timer);
    }

    syncTelegramButtons();
  }

  // === Кастомный bottom sheet выбора мышечной группы ===
  function openGroupPickerModal(selectedGroup = DEFAULT_MUSCLE_GROUP) {
    const current = normalizeMuscleGroup(selectedGroup);
    return new Promise((resolve) => {
      state.groupPickerResolve = resolve;
      dom.groupPickerList.innerHTML = MUSCLE_GROUPS
        .map((group) => {
          const isActive = group === current;
          return `
            <button
              class="group-picker-option ${isActive ? 'active' : ''}"
              type="button"
              role="option"
              aria-selected="${isActive ? 'true' : 'false'}"
              data-select-group="${escapeHtml(group)}"
            >
              <span>${escapeHtml(group)}</span>
              <span class="group-picker-radio" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </span>
            </button>
          `;
        })
        .join('');
      openModal('modal-group-picker');
    });
  }

  // === Кастомный календарь выбора даты ===
  function renderDatePickerGrid() {
    const year = state.datePickerYear;
    const month = state.datePickerMonth;
    const todayIso = getTodayISO();
    const selectedIso = state.datePickerSelected;

    dom.calMonthLabel.textContent = `${MONTH_NAMES[month]} ${year}`;

    const firstDayJs = new Date(year, month, 1).getDay();
    const startOffset = (firstDayJs + 6) % 7; // Пн = 0 ... Вс = 6
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push('<div class="cal-day-empty" aria-hidden="true"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toISODate(year, month, day);
      const isToday = iso === todayIso;
      const isSelected = iso === selectedIso;
      const classes = ['cal-day-btn'];
      if (isToday) classes.push('is-today');
      if (isSelected) classes.push('is-selected');

      cells.push(
        `<button class="${classes.join(' ')}" type="button" data-pick-date="${iso}" aria-label="${day} ${MONTH_NAMES[month]} ${year}" aria-pressed="${isSelected ? 'true' : 'false'}">${day}</button>`
      );
    }

    dom.calDaysGrid.innerHTML = cells.join('');
  }

  function openDatePickerModal() {
    if (!state.editor) return;
    const currentIso = state.editor.date || getTodayISO();
    const parsed = parseISODate(currentIso) || parseISODate(getTodayISO());
    state.datePickerYear = parsed.year;
    state.datePickerMonth = parsed.month;
    state.datePickerSelected = currentIso;
    renderDatePickerGrid();
    openModal('modal-date-picker');
  }

  function applySelectedEditorDate(isoDate) {
    if (!state.editor) return;
    state.editor.date = isoDate || getTodayISO();
    updateEditorDateDisplay();
    saveDraft();
    haptic('light');
    closeModal('modal-date-picker');
  }

  // Модалка копирования прошлой тренировки
  function openCopyWorkoutModal() {
    const sorted = getSortedWorkouts();
    if (sorted.length === 0) {
      dom.copyWorkoutList.innerHTML = '<div class="picker-empty">Сохранённых тренировок пока нет.</div>';
    } else {
      dom.copyWorkoutList.innerHTML = sorted
        .map((w) => renderWorkoutCardHtml(w, 'data-copy-workout-id'))
        .join('');
    }
    openModal('modal-copy-workout');
  }

  // Модалка выбора упражнения (сгруппировано по мышечным группам)
  function openExercisePicker() {
    state.pickerSearch = '';
    dom.pickerSearch.value = '';
    state.pickerCreateGroup = DEFAULT_MUSCLE_GROUP;
    dom.pickerCreateGroupValue.textContent = state.pickerCreateGroup;
    renderPickerList();
    openModal('modal-picker');
    setTimeout(() => {
      if (getTopModal() === 'modal-picker') dom.pickerSearch.focus();
    }, 120);
  }

  function renderPickerList() {
    const q = state.pickerSearch.trim();
    const qLower = q.toLowerCase();
    const isSearching = qLower.length > 0;
    const filtered = isSearching
      ? state.exercises.filter((ex) => ex.name.toLowerCase().includes(qLower))
      : state.exercises;
    const exactExists = state.exercises.some((ex) => ex.name.toLowerCase() === qLower);

    if (q && !exactExists) {
      dom.pickerCreateBtn.textContent = `+ Создать и добавить «${q}»`;
      dom.pickerCreateWrap.classList.remove('hidden');
    } else {
      dom.pickerCreateWrap.classList.add('hidden');
    }

    if (filtered.length === 0) {
      dom.pickerList.innerHTML = `<div class="picker-empty">${
        q ? 'Совпадений нет — выберите группу и нажмите кнопку выше.' : 'Справочник пуст. Введите название нового упражнения.'
      }</div>`;
      return;
    }

    const grouped = getExercisesGrouped(filtered);
    const blocks = [];

    for (const group of MUSCLE_GROUPS) {
      const items = grouped.get(group) || [];
      if (items.length === 0) continue;

      const isOpen = isSearching ? true : state.expandedPickerGroups.has(group);
      const itemsHtml = items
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

      blocks.push(`
        <div class="group-accordion ${isOpen ? 'open' : ''}" data-picker-group-name="${escapeHtml(group)}">
          <button class="group-accordion-header" type="button" data-toggle-picker-group="${escapeHtml(group)}">
            <div class="group-accordion-left">
              <svg class="group-accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
              <span class="group-accordion-title">${escapeHtml(group)}</span>
            </div>
            <span class="group-accordion-count">(${items.length})</span>
          </button>
          <div class="group-accordion-body">
            ${itemsHtml}
          </div>
        </div>
      `);
    }

    dom.pickerList.innerHTML = blocks.join('');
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

  // Универсальные диалоги
  function openConfirmDialog({ title, message = '', confirmText = 'ОК', danger = false }) {
    return new Promise((resolve) => {
      state.dialogMode = 'confirm';
      state.dialogResolve = resolve;
      dom.dialogTitle.textContent = title;
      dom.dialogMessage.textContent = message;
      dom.dialogMessage.classList.toggle('hidden', !message);
      dom.dialogInputWrap.classList.add('hidden');
      dom.dialogSelectWrap.classList.add('hidden');
      dom.dialogConfirm.textContent = confirmText;
      dom.dialogConfirm.className = `btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`;
      openModal('modal-dialog');
    });
  }

  function openExerciseDialog({
    title,
    placeholder = 'Например: Жим лёжа',
    defaultName = '',
    defaultGroup = DEFAULT_MUSCLE_GROUP,
    confirmText = 'Сохранить',
  }) {
    return new Promise((resolve) => {
      state.dialogMode = 'exercise';
      state.dialogResolve = resolve;
      state.dialogSelectedGroup = normalizeMuscleGroup(defaultGroup);
      dom.dialogTitle.textContent = title;
      dom.dialogMessage.classList.add('hidden');
      dom.dialogInputWrap.classList.remove('hidden');
      dom.dialogInputLabel.classList.remove('hidden');
      dom.dialogInput.placeholder = placeholder;
      dom.dialogInput.value = defaultName;
      dom.dialogSelectWrap.classList.remove('hidden');
      dom.dialogGroupValue.textContent = state.dialogSelectedGroup;
      dom.dialogConfirm.textContent = confirmText;
      dom.dialogConfirm.className = 'btn btn-primary';
      openModal('modal-dialog');
      setTimeout(() => {
        if (getTopModal() === 'modal-dialog') {
          dom.dialogInput.focus();
          if (defaultName) dom.dialogInput.select();
        }
      }, 80);
    });
  }

  // === Свайп-навигация ===
  function isInsideHorizontalScrollable(el) {
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.nodeType === 1) {
        const style = window.getComputedStyle(cur);
        const overflowX = style.overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function bindSwipeNavigation() {
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) {
        swipeState = null;
        return;
      }

      const target = e.target;
      if (!target || typeof target.closest !== 'function') {
        swipeState = null;
        return;
      }

      if (target.closest('input, textarea, [contenteditable="true"]') || isInsideHorizontalScrollable(target)) {
        swipeState = null;
        return;
      }

      const topModal = getTopModal();
      // Внутри модалок свайп разрешаем только для закрытия истории упражнения от левого края
      if (topModal && topModal !== 'modal-history') {
        swipeState = null;
        return;
      }

      const touch = e.touches[0];
      swipeState = {
        startX: touch.clientX,
        startY: touch.clientY,
        startScreen: state.screen,
        startTopModal: topModal,
      };
    }, { passive: true });

    document.addEventListener('touchcancel', () => {
      swipeState = null;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (!swipeState || e.changedTouches.length !== 1) {
        swipeState = null;
        return;
      }

      const ctx = swipeState;
      swipeState = null;

      if (getTopModal() !== ctx.startTopModal || state.screen !== ctx.startScreen) {
        return;
      }

      const touch = e.changedTouches[0];
      const dx = touch.clientX - ctx.startX;
      const dy = touch.clientY - ctx.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx <= SWIPE_MIN_DISTANCE || absDx <= absDy * SWIPE_HORIZONTAL_RATIO) {
        return;
      }

      // Жест «Назад» для истории упражнения (свайп вправо от левого края)
      if (ctx.startTopModal === 'modal-history') {
        if (dx > SWIPE_MIN_DISTANCE && ctx.startX <= EDGE_SWIPE_ZONE) {
          haptic('light');
          closeModal('modal-history');
        }
        return;
      }

      // Жест «Назад» на внутренних экранах (просмотр и редактор тренировки)
      if (ctx.startScreen === 'detail' || ctx.startScreen === 'editor') {
        if (dx > SWIPE_MIN_DISTANCE && ctx.startX <= EDGE_SWIPE_ZONE) {
          haptic('light');
          handleBackAction();
        }
        return;
      }

      // Свайп между вкладками «Календарь» и «Упражнения»
      if (ctx.startScreen === 'calendar' && dx < -SWIPE_MIN_DISTANCE) {
        haptic('selection');
        navigate('exercises');
      } else if (ctx.startScreen === 'exercises' && dx > SWIPE_MIN_DISTANCE) {
        haptic('selection');
        navigate('calendar');
      }
    }, { passive: true });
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

    // Итоги месяца: переключение месяцев
    dom.summaryPrevMonth.addEventListener('click', () => {
      state.summaryMonth -= 1;
      if (state.summaryMonth < 0) {
        state.summaryMonth = 11;
        state.summaryYear -= 1;
      }
      haptic('selection');
      renderMonthSummary();
    });

    dom.summaryNextMonth.addEventListener('click', () => {
      state.summaryMonth += 1;
      if (state.summaryMonth > 11) {
        state.summaryMonth = 0;
        state.summaryYear += 1;
      }
      haptic('selection');
      renderMonthSummary();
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

    // Упражнения: поиск и общее добавление
    dom.exerciseSearch.addEventListener('input', (e) => {
      state.exerciseSearch = e.target.value;
      renderExercises();
    });

    const handleAddExerciseClick = async (defaultGroup = DEFAULT_MUSCLE_GROUP) => {
      haptic('light');
      const result = await openExerciseDialog({
        title: 'Новое упражнение',
        placeholder: 'Например: Жим лёжа',
        defaultGroup,
        confirmText: 'Добавить',
      });
      if (!result || !result.name || !result.name.trim()) return;
      const created = createExerciseInDirectory(result.name, result.muscleGroup);
      if (created) {
        state.expandedGroups.add(normalizeMuscleGroup(created.muscleGroup));
      }
      renderExercises();
      haptic('success');
      showToast('Упражнение добавлено');
    };

    dom.addExerciseBtn.addEventListener('click', () => handleAddExerciseClick(DEFAULT_MUSCLE_GROUP));
    dom.emptyAddExerciseBtn.addEventListener('click', () => handleAddExerciseClick(DEFAULT_MUSCLE_GROUP));

    // Упражнения: аккордеоны групп, добавление в группу, история, редактирование, удаление
    dom.exercisesList.addEventListener('click', async (e) => {
      const toggleGroupBtn = e.target.closest('[data-toggle-group]');
      if (toggleGroupBtn) {
        if (state.exerciseSearch.trim().length > 0) return;
        const group = toggleGroupBtn.dataset.toggleGroup;
        if (state.expandedGroups.has(group)) {
          state.expandedGroups.delete(group);
        } else {
          state.expandedGroups.add(group);
        }
        const acc = toggleGroupBtn.closest('.group-accordion');
        if (acc) acc.classList.toggle('open', state.expandedGroups.has(group));
        haptic('selection');
        return;
      }

      const addToGroupBtn = e.target.closest('[data-add-to-group]');
      if (addToGroupBtn) {
        handleAddExerciseClick(addToGroupBtn.dataset.addToGroup);
        return;
      }

      const historyBtn = e.target.closest('[data-open-history]');
      if (historyBtn) {
        haptic('light');
        openExerciseHistory(historyBtn.dataset.openHistory);
        return;
      }

      const editBtn = e.target.closest('[data-edit-exercise]');
      if (editBtn) {
        const id = editBtn.dataset.editExercise;
        const ex = getExerciseById(id);
        if (!ex) return;
        haptic('light');
        const result = await openExerciseDialog({
          title: 'Редактировать упражнение',
          defaultName: ex.name,
          defaultGroup: ex.muscleGroup,
          confirmText: 'Сохранить',
        });
        if (!result || !result.name || !result.name.trim()) return;
        const updated = updateExerciseInDirectory(id, result.name, result.muscleGroup);
        if (!updated) return;
        state.expandedGroups.add(normalizeMuscleGroup(result.muscleGroup));
        renderExercises();
        haptic('success');
        showToast('Упражнение обновлено');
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

    // Редактор: шапка (кастомная дата, название, копирование прошлой тренировки)
    dom.editorDateBtn.addEventListener('click', () => {
      haptic('light');
      openDatePickerModal();
    });

    dom.editorTitle.addEventListener('input', (e) => {
      if (!state.editor) return;
      state.editor.title = e.target.value;
      saveDraft();
    });

    dom.copyWorkoutBtn.addEventListener('click', () => {
      haptic('light');
      openCopyWorkoutModal();
    });

    dom.addWorkoutExerciseBtn.addEventListener('click', () => {
      haptic('light');
      openExercisePicker();
    });

    dom.editorSaveBtn.addEventListener('click', saveCurrentWorkout);

    // Кастомный календарь выбора даты
    dom.calPrevMonth.addEventListener('click', () => {
      state.datePickerMonth -= 1;
      if (state.datePickerMonth < 0) {
        state.datePickerMonth = 11;
        state.datePickerYear -= 1;
      }
      haptic('selection');
      renderDatePickerGrid();
    });

    dom.calNextMonth.addEventListener('click', () => {
      state.datePickerMonth += 1;
      if (state.datePickerMonth > 11) {
        state.datePickerMonth = 0;
        state.datePickerYear += 1;
      }
      haptic('selection');
      renderDatePickerGrid();
    });

    dom.calDaysGrid.addEventListener('click', (e) => {
      const dayBtn = e.target.closest('[data-pick-date]');
      if (!dayBtn) return;
      applySelectedEditorDate(dayBtn.dataset.pickDate);
    });

    dom.calTodayBtn.addEventListener('click', () => {
      applySelectedEditorDate(getTodayISO());
    });

    // Кастомный bottom sheet выбора мышечной группы
    dom.groupPickerList.addEventListener('click', (e) => {
      const optionBtn = e.target.closest('[data-select-group]');
      if (!optionBtn) return;
      const chosen = normalizeMuscleGroup(optionBtn.dataset.selectGroup);
      haptic('selection');
      if (state.groupPickerResolve) {
        const resolve = state.groupPickerResolve;
        state.groupPickerResolve = null;
        resolve(chosen);
      }
      closeModal('modal-group-picker');
    });

    // Триггеры открытия выбора мышечной группы
    dom.dialogGroupBtn.addEventListener('click', async () => {
      dom.dialogInput.blur();
      haptic('light');
      const selected = await openGroupPickerModal(state.dialogSelectedGroup);
      if (selected) {
        state.dialogSelectedGroup = selected;
        dom.dialogGroupValue.textContent = selected;
      }
    });

    dom.pickerCreateGroupBtn.addEventListener('click', async () => {
      dom.pickerSearch.blur();
      haptic('light');
      const selected = await openGroupPickerModal(state.pickerCreateGroup);
      if (selected) {
        state.pickerCreateGroup = selected;
        dom.pickerCreateGroupValue.textContent = selected;
      }
    });

    // Модалка копирования: выбор прошлой тренировки
    dom.copyWorkoutList.addEventListener('click', async (e) => {
      const card = e.target.closest('[data-copy-workout-id]');
      if (!card || !state.editor) return;
      const sourceWorkout = state.workouts.find((w) => w.id === card.dataset.copyWorkoutId);
      if (!sourceWorkout) return;

      closeModal('modal-copy-workout');

      if (state.editor.exercises.length > 0) {
        const confirmed = await openConfirmDialog({
          title: 'Заменить текущую тренировку?',
          message: `Текущие упражнения будут заменены шаблоном «${sourceWorkout.title || 'Тренировка'}». Выбранная дата сохранится.`,
          confirmText: 'Заменить',
          danger: false,
        });
        if (!confirmed) return;
      }

      applyCopiedWorkoutToCurrentEditor(sourceWorkout);
    });

    // Редактор: делегирование кликов внутри списка упражнений
    dom.editorExercises.addEventListener('click', (e) => {
      if (!state.editor) return;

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

      const histBtn = e.target.closest('[data-editor-history]');
      if (histBtn) {
        haptic('light');
        openExerciseHistory(histBtn.dataset.editorHistory);
        return;
      }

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
      const group = normalizeMuscleGroup(state.pickerCreateGroup);
      const newEx = createExerciseInDirectory(name, group);
      if (newEx) {
        state.expandedPickerGroups.add(group);
        state.expandedGroups.add(group);
      }
      closeModal('modal-picker');
      addExerciseToEditor(newEx);
      showToast(`Создано «${newEx.name}»`);
    });

    dom.pickerList.addEventListener('click', (e) => {
      const toggleGroupBtn = e.target.closest('[data-toggle-picker-group]');
      if (toggleGroupBtn) {
        if (state.pickerSearch.trim().length > 0) return;
        const group = toggleGroupBtn.dataset.togglePickerGroup;
        if (state.expandedPickerGroups.has(group)) {
          state.expandedPickerGroups.delete(group);
        } else {
          state.expandedPickerGroups.add(group);
        }
        const acc = toggleGroupBtn.closest('.group-accordion');
        if (acc) acc.classList.toggle('open', state.expandedPickerGroups.has(group));
        haptic('selection');
        return;
      }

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

    [
      dom.modalCopyWorkout,
      dom.modalPicker,
      dom.modalHistory,
      dom.modalDialog,
      dom.modalGroupPicker,
      dom.modalDatePicker,
    ].forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          closeModal(overlay.id);
        }
      });
    });

    // Кнопки универсального диалога
    dom.dialogCancel.addEventListener('click', () => {
      closeModal('modal-dialog');
    });

    const submitDialog = () => {
      if (state.dialogResolve) {
        const resolve = state.dialogResolve;
        state.dialogResolve = null;
        if (state.dialogMode === 'exercise') {
          resolve({
            name: dom.dialogInput.value,
            muscleGroup: normalizeMuscleGroup(state.dialogSelectedGroup),
          });
        } else if (state.dialogMode === 'prompt') {
          resolve(dom.dialogInput.value);
        } else {
          resolve(true);
        }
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

    // Подключение жестов свайпов
    bindSwipeNavigation();
  }

  // === Запуск ===
  function init() {
    initTelegram();
    renderAppVersion();
    loadStorage();
    bindEvents();
    navigate('calendar');
  }

  init();
})();
