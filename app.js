(() => {
  'use strict';

  // === Версия приложения ===
  const APP_VERSION = 'v1.8';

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
  const CARDIO_GROUP = 'Кардио';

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

  const MONTH_SHORT_NAMES = [
    'Янв',
    'Фев',
    'Мар',
    'Апр',
    'Май',
    'Июн',
    'Июл',
    'Авг',
    'Сен',
    'Окт',
    'Ноя',
    'Дек',
  ];

  const NUMPAD_FIELD_META = {
    weight: { label: 'Вес (кг)', allowDecimal: true },
    reps: { label: 'Повторения', allowDecimal: false },
    duration: { label: 'Время (мин)', allowDecimal: true },
    incline: { label: 'Наклон (%)', allowDecimal: true },
    speed: { label: 'Скорость (км/ч)', allowDecimal: true },
  };
  const NUMPAD_MAX_LENGTH = 8;
  const BACKSPACE_HOLD_DELAY_MS = 350;
  const BACKSPACE_REPEAT_MS = 75;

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
    SETTINGS: 'gym_tracker_settings_v1',
    ENTRY_STATS: 'gym_tracker_entry_stats_v1',
  };

  // === Строгие слоты картинок для входного экрана ===
  const ENTRY_SLOTS = {
    alt: ['assets/alt_1.jpg', 'assets/alt_2.jpg'],
    gryaz: ['assets/gryaz_1.jpg', 'assets/gryaz_2.jpg'],
  };

  const DEFAULT_SETTINGS = {
    showTonnage: true,
    showSets: true,
    showEntryScreen: true,
    altImage: ENTRY_SLOTS.alt[0],
    gryazImage: ENTRY_SLOTS.gryaz[0],
  };

  // === Пороги свайпов ===
  const SWIPE_MIN_DISTANCE = 60;
  const SWIPE_HORIZONTAL_RATIO = 1.5;
  const MONTH_SWIPE_MIN_DISTANCE = 45;
  const MONTH_SWIPE_RATIO = 1.3;
  const MODAL_CLOSE_ANIM_MS = 180;

  // === Инициализация Telegram WebApp SDK ===
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const isTelegramEnv = Boolean(tg && tg.initData && tg.initData.length > 0);

  const nowInit = new Date();

  // === Состояние приложения ===
  const state = {
    screen: 'calendar', // 'calendar' | 'detail' | 'exercises' | 'editor' | 'settings'
    previousScreen: 'calendar',
    selectedWorkoutId: null,
    exercises: [],
    workouts: [],
    settings: { ...DEFAULT_SETTINGS },
    entryStats: { alt: 0, gryaz: 0 },
    entryScreenVisible: false,
    timePicker: {
      field: 'start', // 'start' | 'end'
      hour: 12,
      minute: 0,
    },
    exerciseSearch: '',
    pickerSearch: '',
    pickerCreateGroup: DEFAULT_MUSCLE_GROUP,
    dialogSelectedGroup: DEFAULT_MUSCLE_GROUP,
    summaryYear: nowInit.getFullYear(),
    summaryMonth: nowInit.getMonth(), // 0-11
    datePickerYear: nowInit.getFullYear(),
    datePickerMonth: nowInit.getMonth(),
    datePickerSelected: getTodayISO(),
    monthPicker: {
      target: 'summary', // 'summary' | 'datePicker'
      year: nowInit.getFullYear(),
      selectedYear: nowInit.getFullYear(),
      selectedMonth: nowInit.getMonth(),
    },
    numpad: null, // { uid, setIndex, field, allowDecimal, inputEl }
    editor: null, // { id, date, title, exercises: [{ uid, exerciseId, exerciseName, muscleGroup, sets: [...] }] }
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
  let lastSwipeTimestamp = 0;
  let backspaceDelayTimer = null;
  let backspaceRepeatTimer = null;

  // === Кэш DOM-элементов ===
  const dom = {
    app: document.getElementById('app'),
    topbarBack: document.getElementById('topbar-back'),
    topbarTitle: document.getElementById('topbar-title'),
    topbarVersion: document.getElementById('topbar-version'),
    topbarRight: document.getElementById('topbar-right'),
    bottomNav: document.getElementById('bottom-nav'),
    navItems: document.querySelectorAll('.nav-item'),
    versionEls: document.querySelectorAll('[data-app-version]'),
    screens: {
      calendar: document.getElementById('screen-calendar'),
      detail: document.getElementById('screen-detail'),
      exercises: document.getElementById('screen-exercises'),
      editor: document.getElementById('screen-editor'),
      settings: document.getElementById('screen-settings'),
    },

    // Календарь и итоги месяца
    draftBanner: document.getElementById('draft-banner'),
    draftBannerText: document.getElementById('draft-banner-text'),
    draftResumeBtn: document.getElementById('draft-resume-btn'),
    draftDiscardBtn: document.getElementById('draft-discard-btn'),
    monthSummaryCard: document.getElementById('month-summary-card'),
    summaryPrevMonth: document.getElementById('summary-prev-month'),
    summaryNextMonth: document.getElementById('summary-next-month'),
    summaryMonthLabel: document.getElementById('summary-month-label'),
    monthStatsGrid: document.getElementById('month-stats-grid'),
    summaryWorkoutsBtn: document.getElementById('summary-workouts-btn'),
    summarySetsBtn: document.getElementById('summary-sets-btn'),
    summaryTonnageBtn: document.getElementById('summary-tonnage-btn'),
    summaryWorkoutsCount: document.getElementById('summary-workouts-count'),
    summarySetsCount: document.getElementById('summary-sets-count'),
    summaryTonnageValue: document.getElementById('summary-tonnage-value'),
    workoutsList: document.getElementById('workouts-list'),
    calendarEmpty: document.getElementById('calendar-empty'),
    emptyCreateBtn: document.getElementById('empty-create-btn'),

    // Модалка детализации итогов месяца
    modalSummaryDetail: document.getElementById('modal-summary-detail'),
    summaryDetailTitle: document.getElementById('summary-detail-title'),
    summaryDetailSubtitle: document.getElementById('summary-detail-subtitle'),
    summaryDetailBody: document.getElementById('summary-detail-body'),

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
    editorStartTimeBtn: document.getElementById('editor-start-time-btn'),
    editorStartTimeValue: document.getElementById('editor-start-time-value'),
    editorEndTimeBtn: document.getElementById('editor-end-time-btn'),
    editorEndTimeValue: document.getElementById('editor-end-time-value'),
    editorDurationValue: document.getElementById('editor-duration-value'),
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
    calendarModalBox: document.getElementById('calendar-modal-box'),
    calSwipeArea: document.getElementById('cal-swipe-area'),
    calPrevMonth: document.getElementById('cal-prev-month'),
    calNextMonth: document.getElementById('cal-next-month'),
    calMonthLabel: document.getElementById('cal-month-label'),
    calDaysGrid: document.getElementById('cal-days-grid'),
    calTodayBtn: document.getElementById('cal-today-btn'),

    // Быстрый выбор месяца и года
    modalMonthPicker: document.getElementById('modal-month-picker'),
    mpPrevYear: document.getElementById('mp-prev-year'),
    mpNextYear: document.getElementById('mp-next-year'),
    mpYearLabel: document.getElementById('mp-year-label'),
    mpMonthsGrid: document.getElementById('mp-months-grid'),

    // Кастомный нумпад
    modalNumpad: document.getElementById('modal-numpad'),
    numpadFieldLabel: document.getElementById('numpad-field-label'),
    numpadContextLabel: document.getElementById('numpad-context-label'),
    numpadValue: document.getElementById('numpad-value'),
    numpadGrid: document.getElementById('numpad-grid'),
    numpadDotBtn: document.getElementById('numpad-dot-btn'),
    numpadBackspaceBtn: document.getElementById('numpad-backspace-btn'),
    numpadDoneBtn: document.getElementById('numpad-done-btn'),

    // Кастомный пикер времени
    modalTimePicker: document.getElementById('modal-time-picker'),
    timePickerTitle: document.getElementById('time-picker-title'),
    timePickerNowBtn: document.getElementById('time-picker-now-btn'),
    tpPreviewHour: document.getElementById('tp-preview-hour'),
    tpPreviewMinute: document.getElementById('tp-preview-minute'),
    tpHoursList: document.getElementById('tp-hours-list'),
    tpMinutesList: document.getElementById('tp-minutes-list'),
    timePickerClearBtn: document.getElementById('time-picker-clear-btn'),
    timePickerApplyBtn: document.getElementById('time-picker-apply-btn'),

    // Входной экран выбора
    entryScreen: document.getElementById('entry-screen'),
    entryCardAlt: document.getElementById('entry-card-alt'),
    entryCardGryaz: document.getElementById('entry-card-gryaz'),
    entryBgAlt: document.getElementById('entry-bg-alt'),
    entryBgGryaz: document.getElementById('entry-bg-gryaz'),
    entryImgAlt: document.getElementById('entry-img-alt'),
    entryImgGryaz: document.getElementById('entry-img-gryaz'),
    entryFallbackPathAlt: document.getElementById('entry-fallback-path-alt'),
    entryFallbackPathGryaz: document.getElementById('entry-fallback-path-gryaz'),

    // Настройки
    settingShowTonnage: document.getElementById('setting-show-tonnage'),
    settingShowSets: document.getElementById('setting-show-sets'),
    settingShowEntry: document.getElementById('setting-show-entry'),
    settingsEntryBlock: document.getElementById('settings-entry-block'),
    settingsStatThumbAlt: document.getElementById('settings-stat-thumb-alt'),
    settingsStatImgAlt: document.getElementById('settings-stat-img-alt'),
    settingsCountAlt: document.getElementById('settings-count-alt'),
    settingsStatThumbGryaz: document.getElementById('settings-stat-thumb-gryaz'),
    settingsStatImgGryaz: document.getElementById('settings-stat-img-gryaz'),
    settingsCountGryaz: document.getElementById('settings-count-gryaz'),
    slotGridAlt: document.getElementById('slot-grid-alt'),
    slotGridGryaz: document.getElementById('slot-grid-gryaz'),
    shareEntryStatsBtn: document.getElementById('share-entry-stats-btn'),
    resetEntryStatsBtn: document.getElementById('reset-entry-stats-btn'),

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

  function pluralize(count, one, few, many) {
    const abs = Math.abs(count) % 100;
    const mod10 = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (mod10 > 1 && mod10 < 5) return few;
    if (mod10 === 1) return one;
    return many;
  }

  function normalizeDecimalInput(val) {
    const raw = String(val ?? '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
    const firstDot = raw.indexOf('.');
    if (firstDot === -1) return raw;
    return raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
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

  function isCardioGroup(group) {
    return normalizeMuscleGroup(group) === CARDIO_GROUP;
  }

  function hasCardioSetFields(set) {
    if (!set || typeof set !== 'object') return false;
    return (
      (set.duration !== undefined && set.duration !== null && String(set.duration) !== '') ||
      (set.incline !== undefined && set.incline !== null && String(set.incline) !== '') ||
      (set.speed !== undefined && set.speed !== null && String(set.speed) !== '')
    );
  }

  function hasStrengthSetFields(set) {
    if (!set || typeof set !== 'object') return false;
    return (
      (set.weight !== undefined && set.weight !== null && String(set.weight) !== '') ||
      (set.reps !== undefined && set.reps !== null && String(set.reps) !== '')
    );
  }

  function createEmptySet(isCardio) {
    return isCardio
      ? { duration: '', incline: '', speed: '' }
      : { weight: '', reps: '' };
  }

  function formatNumber(val) {
    if (val === '' || val === null || val === undefined) return '—';
    const num = Number(val);
    if (Number.isNaN(num)) return String(val);
    return String(num);
  }

  function formatCardioSetText(set) {
    const parts = [];
    if (set.duration !== '' && set.duration !== null && set.duration !== undefined) {
      parts.push(`${formatNumber(set.duration)} мин`);
    }
    if (set.incline !== '' && set.incline !== null && set.incline !== undefined) {
      parts.push(`${formatNumber(set.incline)}%`);
    }
    if (set.speed !== '' && set.speed !== null && set.speed !== undefined) {
      parts.push(`${formatNumber(set.speed)} км/ч`);
    }
    return parts.join(' · ');
  }

  function parseTimeHHMM(val) {
    if (typeof val !== 'string' || !/^\d{2}:\d{2}$/.test(val)) return null;
    const [h, m] = val.split(':').map(Number);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return { hour: h, minute: m };
  }

  function formatTimeHHMM(hour, minute) {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  function calculateDurationMinutes(startTime, endTime) {
    const start = parseTimeHHMM(startTime);
    const end = parseTimeHHMM(endTime);
    if (!start || !end) return null;
    const startTotal = start.hour * 60 + start.minute;
    const endTotal = end.hour * 60 + end.minute;
    if (endTotal < startTotal) {
      return (24 * 60 - startTotal) + endTotal;
    }
    return endTotal - startTotal;
  }

  function formatDuration(minutes) {
    if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes)) || Number(minutes) < 0) {
      return '—';
    }
    const total = Math.round(Number(minutes));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h > 0 && m > 0) return `${h} ч ${m} мин`;
    if (h > 0) return `${h} ч`;
    return `${m} мин`;
  }

  function getWorkoutDurationMinutes(workout) {
    if (!workout || typeof workout !== 'object') return null;
    const calc = calculateDurationMinutes(workout.startTime || '', workout.endTime || '');
    if (calc !== null) return calc;
    if (typeof workout.durationMinutes === 'number' && Number.isFinite(workout.durationMinutes) && workout.durationMinutes >= 0) {
      return workout.durationMinutes;
    }
    return null;
  }

  function formatWorkoutTimeMeta(workout) {
    if (!workout || typeof workout !== 'object') return '';
    const start = parseTimeHHMM(workout.startTime || '') ? workout.startTime : '';
    const end = parseTimeHHMM(workout.endTime || '') ? workout.endTime : '';
    const duration = getWorkoutDurationMinutes(workout);

    if (start && end) {
      return `${start}–${end} · ${formatDuration(duration)}`;
    }
    if (start) {
      return `начало ${start}`;
    }
    if (end) {
      return `конец ${end}`;
    }
    if (duration !== null) {
      return formatDuration(duration);
    }
    return '';
  }

  function formatRuNumber(val) {
    const rounded = Math.round(Number(val) * 10) / 10;
    const parts = String(rounded).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.length > 1 ? `${parts[0]},${parts[1]}` : parts[0];
  }

  function formatTonnageCompact(kg) {
    const num = Number(kg) || 0;
    if (num <= 0) return '0 кг';
    if (num >= 10000) {
      const tons = (num / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
      return `${tons} т`;
    }
    return `${formatRuNumber(num)} кг`;
  }

  function formatTonnageFull(kg) {
    const num = Number(kg) || 0;
    if (num <= 0) return '0 кг';
    return `${formatRuNumber(num)} кг`;
  }

  function calculateSetTonnage(set) {
    if (!set || typeof set !== 'object') return 0;
    const w = Number(String(set.weight ?? '').replace(',', '.'));
    const r = Number(String(set.reps ?? '').replace(',', '.'));
    if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) return 0;
    return w * r;
  }

  function bindImageFallback(imgEl, containerEl, src) {
    if (!imgEl || !containerEl) return;
    containerEl.classList.remove('is-loaded', 'is-broken');

    imgEl.onload = () => {
      if (imgEl.naturalWidth > 0) {
        containerEl.classList.add('is-loaded');
        containerEl.classList.remove('is-broken');
      } else {
        containerEl.classList.add('is-broken');
        containerEl.classList.remove('is-loaded');
      }
    };

    imgEl.onerror = () => {
      containerEl.classList.add('is-broken');
      containerEl.classList.remove('is-loaded');
    };

    if (imgEl.getAttribute('src') !== src) {
      imgEl.setAttribute('src', src);
    }

    if (imgEl.complete) {
      if (imgEl.naturalWidth > 0) {
        containerEl.classList.add('is-loaded');
        containerEl.classList.remove('is-broken');
      } else {
        containerEl.classList.add('is-broken');
        containerEl.classList.remove('is-loaded');
      }
    }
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
    if (!tg) {
      if (dom.editorSaveWrap) {
        dom.editorSaveWrap.classList.toggle('hidden', state.screen !== 'editor');
      }
      return;
    }

    if (state.entryScreenVisible) {
      try {
        tg.BackButton.hide();
        tg.MainButton.hide();
      } catch (_) {}
      return;
    }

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

    loadSettings();
    loadEntryStats();
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        state.settings = {
          showTonnage: typeof parsed.showTonnage === 'boolean' ? parsed.showTonnage : DEFAULT_SETTINGS.showTonnage,
          showSets: typeof parsed.showSets === 'boolean' ? parsed.showSets : DEFAULT_SETTINGS.showSets,
          showEntryScreen: typeof parsed.showEntryScreen === 'boolean' ? parsed.showEntryScreen : DEFAULT_SETTINGS.showEntryScreen,
          altImage: ENTRY_SLOTS.alt.includes(parsed.altImage) ? parsed.altImage : DEFAULT_SETTINGS.altImage,
          gryazImage: ENTRY_SLOTS.gryaz.includes(parsed.gryazImage) ? parsed.gryazImage : DEFAULT_SETTINGS.gryazImage,
        };
      } else {
        state.settings = { ...DEFAULT_SETTINGS };
      }
    } catch (_) {
      state.settings = { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  }

  function loadEntryStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ENTRY_STATS);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        state.entryStats = {
          alt: Number.isFinite(Number(parsed.alt)) && Number(parsed.alt) >= 0 ? Math.floor(Number(parsed.alt)) : 0,
          gryaz: Number.isFinite(Number(parsed.gryaz)) && Number(parsed.gryaz) >= 0 ? Math.floor(Number(parsed.gryaz)) : 0,
        };
      } else {
        state.entryStats = { alt: 0, gryaz: 0 };
      }
    } catch (_) {
      state.entryStats = { alt: 0, gryaz: 0 };
    }
  }

  function saveEntryStats() {
    localStorage.setItem(STORAGE_KEYS.ENTRY_STATS, JSON.stringify(state.entryStats));
  }

  function saveExercises() {
    localStorage.setItem(STORAGE_KEYS.EXERCISES, JSON.stringify(state.exercises));
  }

  function saveWorkouts() {
    localStorage.setItem(STORAGE_KEYS.WORKOUTS, JSON.stringify(state.workouts));
  }

  function isDraftMeaningful(draft) {
    if (!draft || typeof draft !== 'object') return false;
    const hasExercises = Array.isArray(draft.exercises) && draft.exercises.length > 0;
    const hasTitle = typeof draft.title === 'string' && draft.title.trim().length > 0;
    const hasCustomDate = typeof draft.date === 'string' && draft.date.length > 0 && draft.date !== getTodayISO();
    const hasTime = Boolean((draft.startTime && draft.startTime.length > 0) || (draft.endTime && draft.endTime.length > 0));
    return hasExercises || hasTitle || hasCustomDate || hasTime;
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.id) return null; // черновик относится к новой тренировке
      return isDraftMeaningful(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function serializeSetForStorage(set, isCardio) {
    if (isCardio) {
      const out = {
        duration: set.duration ?? '',
        incline: set.incline ?? '',
        speed: set.speed ?? '',
      };
      if (!hasCardioSetFields(out) && hasStrengthSetFields(set)) {
        out.weight = set.weight ?? '';
        out.reps = set.reps ?? '';
      }
      return out;
    }
    return {
      weight: set.weight ?? '',
      reps: set.reps ?? '',
    };
  }

  function saveDraft() {
    // Автосохранение черновика выполняется для новой тренировки
    if (!state.editor || state.editor.id) return;

    if (!isDraftMeaningful(state.editor)) {
      clearDraft();
      updateEditorTopbarActions();
      return;
    }

    const startTime = state.editor.startTime || '';
    const endTime = state.editor.endTime || '';
    const payload = {
      id: null,
      date: state.editor.date || getTodayISO(),
      startTime,
      endTime,
      durationMinutes: calculateDurationMinutes(startTime, endTime),
      title: state.editor.title || '',
      exercises: state.editor.exercises.map((item) => {
        const info = resolveExerciseInfo(item);
        const isCardio = isCardioGroup(info.muscleGroup);
        return {
          exerciseId: item.exerciseId,
          exerciseName: info.name,
          muscleGroup: info.muscleGroup,
          sets: (item.sets || []).map((s) => serializeSetForStorage(s, isCardio)),
        };
      }),
      updatedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(payload));
    updateEditorTopbarActions();
  }

  function clearDraft() {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
  }

  function syncEditorInputsToState() {
    if (!state.editor) return;
    if (dom.editorTitle) {
      state.editor.title = dom.editorTitle.value;
    }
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
    const inferredGroup = workoutExercise.muscleGroup
      ? normalizeMuscleGroup(workoutExercise.muscleGroup)
      : ((workoutExercise.sets || []).some(hasCardioSetFields) ? CARDIO_GROUP : DEFAULT_MUSCLE_GROUP);
    return {
      name: workoutExercise.exerciseName || 'Удалённое упражнение',
      muscleGroup: inferredGroup,
      isDeleted: true,
    };
  }

  function getSortedWorkouts() {
    return [...state.workouts].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function getWorkoutsForMonth(year, monthIndex) {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
    return getSortedWorkouts().filter((w) => w && typeof w.date === 'string' && w.date.startsWith(prefix));
  }

  function getMonthStats(year, monthIndex) {
    const monthWorkouts = getWorkoutsForMonth(year, monthIndex);
    let setsCount = 0;
    let tonnageKg = 0;

    for (const w of monthWorkouts) {
      for (const ex of w.exercises || []) {
        const sets = ex.sets || [];
        setsCount += sets.length;

        const info = resolveExerciseInfo(ex);
        if (!isCardioGroup(info.muscleGroup)) {
          for (const set of sets) {
            tonnageKg += calculateSetTonnage(set);
          }
        }
      }
    }

    return {
      workoutsCount: monthWorkouts.length,
      setsCount,
      tonnageKg,
    };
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

  function getPreviousSetHint(exerciseId, setIndex, excludeWorkoutId = null, isCardio = false) {
    const history = getExerciseHistory(exerciseId, excludeWorkoutId);
    if (history.length === 0) return null;
    const latest = history[0];
    const prevSet = latest.sets[setIndex];
    if (!prevSet) return null;

    if (isCardio) {
      if (!hasCardioSetFields(prevSet)) return null;
      return {
        isCardio: true,
        duration: prevSet.duration ?? '',
        incline: prevSet.incline ?? '',
        speed: prevSet.speed ?? '',
      };
    }

    if (!hasStrengthSetFields(prevSet)) return null;
    return {
      isCardio: false,
      weight: prevSet.weight ?? '',
      reps: prevSet.reps ?? '',
    };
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

    if (nameChanged || groupChanged) {
      let workoutsChanged = false;
      for (const w of state.workouts) {
        for (const item of w.exercises || []) {
          if (item.exerciseId === id) {
            if (nameChanged) item.exerciseName = trimmed;
            if (groupChanged) item.muscleGroup = normalizedGroup;
            workoutsChanged = true;
          }
        }
      }
      if (workoutsChanged) saveWorkouts();

      if (state.editor) {
        for (const item of state.editor.exercises) {
          if (item.exerciseId === id) {
            if (nameChanged) item.exerciseName = trimmed;
            if (groupChanged) item.muscleGroup = normalizedGroup;
          }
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
        if (item.exerciseId === id) {
          if (!item.exerciseName) {
            item.exerciseName = ex.name;
            workoutsChanged = true;
          }
          if (!item.muscleGroup) {
            item.muscleGroup = normalizeMuscleGroup(ex.muscleGroup);
            workoutsChanged = true;
          }
        }
      }
    }
    if (workoutsChanged) saveWorkouts();

    state.exercises = state.exercises.filter((e) => e.id !== id);
    saveExercises();
  }

  function cloneExercisesForEditor(rawExercises) {
    return (rawExercises || []).map((ex) => {
      const info = resolveExerciseInfo(ex);
      const isCardio = isCardioGroup(info.muscleGroup);
      const sourceSets = ex.sets && ex.sets.length > 0 ? ex.sets : [createEmptySet(isCardio)];
      return {
        uid: generateId('we'),
        exerciseId: ex.exerciseId,
        exerciseName: info.name,
        muscleGroup: info.muscleGroup,
        sets: sourceSets.map((s) => {
          if (isCardio) {
            const setObj = {
              duration: s.duration ?? '',
              incline: s.incline ?? '',
              speed: s.speed ?? '',
            };
            if (hasStrengthSetFields(s)) {
              setObj.weight = s.weight ?? '';
              setObj.reps = s.reps ?? '';
            }
            return setObj;
          }
          return {
            weight: s.weight ?? '',
            reps: s.reps ?? '',
          };
        }),
      };
    });
  }

  // === Навигация ===
  function updateEditorTopbarActions() {
    if (state.screen !== 'editor') return;
    if (state.editor && !state.editor.id && isDraftMeaningful(state.editor)) {
      if (!document.getElementById('editor-reset-draft-btn')) {
        dom.topbarRight.innerHTML = '<button id="editor-reset-draft-btn" class="topbar-action-btn" type="button">Сбросить</button>';
        const btn = document.getElementById('editor-reset-draft-btn');
        btn.addEventListener('click', async () => {
          haptic('warning');
          const confirmed = await openConfirmDialog({
            title: 'Очистить черновик?',
            message: 'Введённые упражнения и подходы будут сброшены.',
            confirmText: 'Очистить',
            danger: true,
          });
          if (!confirmed) return;
          clearDraft();
          state.editor = {
            id: null,
            date: getTodayISO(),
            startTime: '',
            endTime: '',
            title: '',
            exercises: [],
          };
          state.expandedUids = new Set();
          renderEditor();
          updateEditorTopbarActions();
          haptic('success');
          showToast('Черновик очищен');
        });
      }
    } else {
      dom.topbarRight.innerHTML = '';
    }
  }

  function navigate(targetScreen) {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    if (state.screen !== targetScreen) {
      if (state.screen === 'calendar' || state.screen === 'exercises' || state.screen === 'settings') {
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
    if (dom.topbarVersion) {
      dom.topbarVersion.classList.toggle('hidden', targetScreen !== 'calendar');
    }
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
    } else if (targetScreen === 'settings') {
      dom.topbarTitle.textContent = 'Настройки';
      document.title = 'Настройки';
      renderSettings();
    } else if (targetScreen === 'detail') {
      dom.topbarTitle.textContent = 'Тренировка';
      document.title = 'Тренировка';
      renderWorkoutDetail();
    } else if (targetScreen === 'editor') {
      const editorHeading = state.editor && state.editor.id ? 'Редактирование' : 'Тренировка';
      dom.topbarTitle.textContent = editorHeading;
      document.title = editorHeading;
      renderEditor();
      updateEditorTopbarActions();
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
      if (state.editor && !state.editor.id) {
        syncEditorInputsToState();
        saveDraft();
      }
      const returnTab = ['calendar', 'exercises', 'settings'].includes(state.previousScreen)
        ? state.previousScreen
        : 'calendar';
      navigate(returnTab);
    }
  }

  // === Вспомогательный рендер карточки тренировки ===
  function renderWorkoutCardHtml(workout, dataAttrName) {
    const exCount = (workout.exercises || []).length;
    const setsCount = (workout.exercises || []).reduce((sum, ex) => sum + (ex.sets ? ex.sets.length : 0), 0);
    const previewNames = (workout.exercises || [])
      .map((ex) => resolveExerciseInfo(ex).name)
      .join(', ');

    const timeMeta = formatWorkoutTimeMeta(workout);

    return `
      <button class="workout-card" type="button" ${dataAttrName}="${escapeHtml(workout.id)}">
        <div class="workout-card-top">
          <span class="workout-date-chip">${escapeHtml(formatWorkoutDate(workout.date))}</span>
          <span class="workout-stats">${exCount} упр. · ${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}</span>
        </div>
        <h3 class="workout-title">${escapeHtml(workout.title || 'Тренировка')}</h3>
        ${timeMeta ? `
          <div class="workout-time-meta">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9"></circle>
              <polyline points="12 7 12 12 15 14"></polyline>
            </svg>
            <span>${escapeHtml(timeMeta)}</span>
          </div>
        ` : ''}
        ${previewNames ? `<p class="workout-preview">${escapeHtml(previewNames)}</p>` : ''}
      </button>
    `;
  }

  // === Переключение и рендер итогов месяца ===
  function changeSummaryMonth(delta) {
    state.summaryMonth += delta;
    if (state.summaryMonth < 0) {
      state.summaryMonth = 11;
      state.summaryYear -= 1;
    } else if (state.summaryMonth > 11) {
      state.summaryMonth = 0;
      state.summaryYear += 1;
    }
    haptic('selection');
    renderMonthSummary();
  }

  function renderMonthSummary() {
    const stats = getMonthStats(state.summaryYear, state.summaryMonth);
    dom.summaryMonthLabel.textContent = `${MONTH_NAMES[state.summaryMonth]} ${state.summaryYear}`;
    dom.summaryWorkoutsCount.textContent = String(stats.workoutsCount);
    dom.summarySetsCount.textContent = String(stats.setsCount);
    dom.summaryTonnageValue.textContent = formatTonnageCompact(stats.tonnageKg);

    const showSets = Boolean(state.settings.showSets);
    const showTonnage = Boolean(state.settings.showTonnage);
    dom.summarySetsBtn.classList.toggle('hidden', !showSets);
    dom.summaryTonnageBtn.classList.toggle('hidden', !showTonnage);

    const visibleCount = 1 + (showSets ? 1 : 0) + (showTonnage ? 1 : 0);
    dom.monthStatsGrid.classList.remove('cols-1', 'cols-2', 'cols-3');
    dom.monthStatsGrid.classList.add(`cols-${visibleCount}`);
  }

  // Детализация: тоннаж за месяц (по не-кардио подходам)
  function openMonthTonnageBreakdown() {
    const monthWorkouts = getWorkoutsForMonth(state.summaryYear, state.summaryMonth);
    const monthTitle = `${MONTH_NAMES[state.summaryMonth]} ${state.summaryYear}`;

    const groupMap = new Map();
    let totalTonnage = 0;

    for (const w of monthWorkouts) {
      for (const ex of w.exercises || []) {
        const info = resolveExerciseInfo(ex);
        if (isCardioGroup(info.muscleGroup)) continue;

        let exTonnage = 0;
        for (const set of ex.sets || []) {
          exTonnage += calculateSetTonnage(set);
        }
        if (exTonnage <= 0) continue;

        const group = info.muscleGroup;
        const exKey = ex.exerciseId || `name:${info.name.toLowerCase()}`;
        totalTonnage += exTonnage;

        if (!groupMap.has(group)) {
          groupMap.set(group, { group, totalTonnage: 0, exercises: new Map() });
        }
        const gEntry = groupMap.get(group);
        gEntry.totalTonnage += exTonnage;

        if (!gEntry.exercises.has(exKey)) {
          gEntry.exercises.set(exKey, { name: info.name, tonnage: 0 });
        }
        gEntry.exercises.get(exKey).tonnage += exTonnage;
      }
    }

    dom.summaryDetailTitle.textContent = 'Тоннаж';
    dom.summaryDetailSubtitle.textContent = `${monthTitle} · ${formatTonnageFull(totalTonnage)}`;

    if (totalTonnage <= 0) {
      dom.summaryDetailBody.innerHTML = '<div class="picker-empty">В этом месяце пока нет подходов с весом и повторениями.</div>';
      openModal('modal-summary-detail');
      return;
    }

    const groups = Array.from(groupMap.values()).sort((a, b) => {
      if (b.totalTonnage !== a.totalTonnage) return b.totalTonnage - a.totalTonnage;
      return MUSCLE_GROUPS.indexOf(a.group) - MUSCLE_GROUPS.indexOf(b.group);
    });

    dom.summaryDetailBody.innerHTML = groups
      .map((g, idx) => {
        const exRows = Array.from(g.exercises.values())
          .sort((a, b) => (b.tonnage !== a.tonnage ? b.tonnage - a.tonnage : a.name.localeCompare(b.name, 'ru')))
          .map(
            (ex) => `
              <div class="summary-set-row">
                <span class="summary-set-row-name">${escapeHtml(ex.name)}</span>
                <span class="summary-set-row-badge">${escapeHtml(formatTonnageFull(ex.tonnage))}</span>
              </div>
            `
          )
          .join('');

        return `
          <div class="group-accordion ${idx === 0 ? 'open' : ''}">
            <button class="group-accordion-header" type="button" data-toggle-summary-group>
              <div class="group-accordion-left">
                <svg class="group-accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <span class="group-accordion-title">${escapeHtml(g.group)}</span>
              </div>
              <span class="group-accordion-count">${escapeHtml(formatTonnageCompact(g.totalTonnage))}</span>
            </button>
            <div class="group-accordion-body">
              ${exRows}
            </div>
          </div>
        `;
      })
      .join('');

    openModal('modal-summary-detail');
  }

  // Детализация: тренировки за месяц (сгруппированы по названию с переходом к тренировке)
  function openMonthWorkoutsBreakdown() {
    const monthWorkouts = getWorkoutsForMonth(state.summaryYear, state.summaryMonth);
    const monthTitle = `${MONTH_NAMES[state.summaryMonth]} ${state.summaryYear}`;
    dom.summaryDetailTitle.textContent = 'Тренировки';
    dom.summaryDetailSubtitle.textContent = `${monthTitle} · ${monthWorkouts.length} ${pluralize(monthWorkouts.length, 'тренировка', 'тренировки', 'тренировок')}`;

    if (monthWorkouts.length === 0) {
      dom.summaryDetailBody.innerHTML = '<div class="picker-empty">В этом месяце пока нет сохранённых тренировок.</div>';
      openModal('modal-summary-detail');
      return;
    }

    const byTitle = new Map();
    for (const w of monthWorkouts) {
      const displayTitle = (w.title || 'Тренировка').trim() || 'Тренировка';
      const key = displayTitle.toLowerCase();
      if (!byTitle.has(key)) {
        byTitle.set(key, { title: displayTitle, items: [] });
      }
      byTitle.get(key).items.push(w);
    }

    const groups = Array.from(byTitle.values()).sort((a, b) => {
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      return b.items[0].date.localeCompare(a.items[0].date);
    });

    dom.summaryDetailBody.innerHTML = groups
      .map((grp) => {
        const rowsHtml = grp.items
          .map((w) => {
            const exCount = (w.exercises || []).length;
            const setsCount = (w.exercises || []).reduce((sum, ex) => sum + (ex.sets ? ex.sets.length : 0), 0);
            const dur = getWorkoutDurationMinutes(w);
            const durSuffix = dur !== null ? ` · ${formatDuration(dur)}` : '';
            return `
              <button class="summary-workout-row" type="button" data-summary-open-workout="${escapeHtml(w.id)}">
                <div class="summary-workout-row-info">
                  <span class="summary-workout-row-date">${escapeHtml(formatWorkoutDate(w.date))}</span>
                  <span class="summary-workout-row-meta">${exCount} упр. · ${setsCount} ${pluralize(setsCount, 'подход', 'подхода', 'подходов')}${escapeHtml(durSuffix)}</span>
                </div>
                <svg class="picker-trigger-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            `;
          })
          .join('');

        return `
          <div class="group-accordion open">
            <button class="group-accordion-header" type="button" data-toggle-summary-group>
              <div class="group-accordion-left">
                <svg class="group-accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <span class="group-accordion-title">${escapeHtml(grp.title)}</span>
              </div>
              <span class="group-accordion-count">(${grp.items.length})</span>
            </button>
            <div class="group-accordion-body">
              ${rowsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    openModal('modal-summary-detail');
  }

  // Детализация: подходы за месяц (сгруппированы по мышечным группам и упражнениям)
  function openMonthSetsBreakdown() {
    const monthWorkouts = getWorkoutsForMonth(state.summaryYear, state.summaryMonth);
    const monthTitle = `${MONTH_NAMES[state.summaryMonth]} ${state.summaryYear}`;

    const groupMap = new Map();
    let totalSets = 0;

    for (const w of monthWorkouts) {
      for (const ex of w.exercises || []) {
        const setsLen = (ex.sets || []).length;
        if (setsLen <= 0) continue;

        const info = resolveExerciseInfo(ex);
        const group = info.muscleGroup;
        const exKey = ex.exerciseId || `name:${info.name.toLowerCase()}`;

        totalSets += setsLen;
        if (!groupMap.has(group)) {
          groupMap.set(group, { group, totalSets: 0, exercises: new Map() });
        }
        const gEntry = groupMap.get(group);
        gEntry.totalSets += setsLen;

        if (!gEntry.exercises.has(exKey)) {
          gEntry.exercises.set(exKey, { name: info.name, sets: 0 });
        }
        gEntry.exercises.get(exKey).sets += setsLen;
      }
    }

    dom.summaryDetailTitle.textContent = 'Подходы';
    dom.summaryDetailSubtitle.textContent = `${monthTitle} · ${totalSets} ${pluralize(totalSets, 'подход', 'подхода', 'подходов')}`;

    if (totalSets === 0) {
      dom.summaryDetailBody.innerHTML = '<div class="picker-empty">В этом месяце пока нет выполненных подходов.</div>';
      openModal('modal-summary-detail');
      return;
    }

    const groups = Array.from(groupMap.values()).sort((a, b) => {
      if (b.totalSets !== a.totalSets) return b.totalSets - a.totalSets;
      return MUSCLE_GROUPS.indexOf(a.group) - MUSCLE_GROUPS.indexOf(b.group);
    });

    dom.summaryDetailBody.innerHTML = groups
      .map((g, idx) => {
        const exRows = Array.from(g.exercises.values())
          .sort((a, b) => (b.sets !== a.sets ? b.sets - a.sets : a.name.localeCompare(b.name, 'ru')))
          .map(
            (ex) => `
              <div class="summary-set-row">
                <span class="summary-set-row-name">${escapeHtml(ex.name)}</span>
                <span class="summary-set-row-badge">${ex.sets} ${pluralize(ex.sets, 'подход', 'подхода', 'подходов')}</span>
              </div>
            `
          )
          .join('');

        return `
          <div class="group-accordion ${idx === 0 ? 'open' : ''}">
            <button class="group-accordion-header" type="button" data-toggle-summary-group>
              <div class="group-accordion-left">
                <svg class="group-accordion-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <span class="group-accordion-title">${escapeHtml(g.group)}</span>
              </div>
              <span class="group-accordion-count">${g.totalSets} ${pluralize(g.totalSets, 'подход', 'подхода', 'подходов')}</span>
            </button>
            <div class="group-accordion-body">
              ${exRows}
            </div>
          </div>
        `;
      })
      .join('');

    openModal('modal-summary-detail');
  }

  // === Рендер 1: Календарь ===
  function renderCalendar() {
    const draft = loadDraft();
    if (draft) {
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
    const timeMeta = formatWorkoutTimeMeta(workout);

    const exercisesHtml = (workout.exercises || [])
      .map((ex) => {
        const info = resolveExerciseInfo(ex);
        const sets = ex.sets || [];
        const isCardio = isCardioGroup(info.muscleGroup);
        const useCardioTable = isCardio && (sets.some(hasCardioSetFields) || !sets.some(hasStrengthSetFields));

        if (useCardioTable) {
          const rowsHtml = sets
            .map(
              (set, idx) => `
                <tr>
                  <td class="set-num-col">${idx + 1}</td>
                  <td>${set.duration !== '' && set.duration !== undefined ? `${escapeHtml(formatNumber(set.duration))} мин` : '—'}</td>
                  <td>${set.incline !== '' && set.incline !== undefined ? `${escapeHtml(formatNumber(set.incline))}%` : '—'}</td>
                  <td>${set.speed !== '' && set.speed !== undefined ? `${escapeHtml(formatNumber(set.speed))} км/ч` : '—'}</td>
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
                    <th>Время</th>
                    <th>Наклон</th>
                    <th>Скорость</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml || '<tr><td colspan="4" style="color:var(--hint)">Нет подходов</td></tr>'}
                </tbody>
              </table>
            </div>
          `;
        }

        const rowsHtml = sets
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
        ${timeMeta ? `
          <div class="detail-time-row">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9"></circle>
              <polyline points="12 7 12 12 15 14"></polyline>
            </svg>
            <span>${escapeHtml(timeMeta)}</span>
          </div>
        ` : ''}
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
      startTime: '',
      endTime: '',
      title: '',
      exercises: [],
    };
    state.expandedUids = new Set();
    navigate('editor');
  }

  function openEditorForWorkout(workout) {
    state.editor = hydrateEditorState({
      id: workout.id,
      date: workout.date,
      startTime: workout.startTime || '',
      endTime: workout.endTime || '',
      title: workout.title,
      exercises: workout.exercises || [],
    });
    state.expandedUids = new Set(state.editor.exercises.length > 0 ? [state.editor.exercises[0].uid] : []);
    navigate('editor');
  }

  function openEditorWithCopiedWorkout(workout) {
    const clonedExercises = cloneExercisesForEditor(workout.exercises);
    state.editor = {
      id: null,
      date: getTodayISO(),
      startTime: '',
      endTime: '',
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
    state.editor.startTime = state.editor.startTime || '';
    state.editor.endTime = state.editor.endTime || '';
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
      startTime: parseTimeHHMM(source.startTime || '') ? source.startTime : '',
      endTime: parseTimeHHMM(source.endTime || '') ? source.endTime : '',
      title: source.title || '',
      exercises: cloneExercisesForEditor(source.exercises),
    };
  }

  function updateEditorDateDisplay() {
    if (!state.editor) return;
    dom.editorDateValue.textContent = formatWorkoutDateFull(state.editor.date);
  }

  function updateEditorTimeDisplay() {
    if (!state.editor) return;
    const start = state.editor.startTime || '';
    const end = state.editor.endTime || '';

    if (start) {
      dom.editorStartTimeValue.textContent = start;
      dom.editorStartTimeValue.classList.remove('is-placeholder');
    } else {
      dom.editorStartTimeValue.textContent = '— : —';
      dom.editorStartTimeValue.classList.add('is-placeholder');
    }

    if (end) {
      dom.editorEndTimeValue.textContent = end;
      dom.editorEndTimeValue.classList.remove('is-placeholder');
    } else {
      dom.editorEndTimeValue.textContent = '— : —';
      dom.editorEndTimeValue.classList.add('is-placeholder');
    }

    const duration = calculateDurationMinutes(start, end);
    if (duration !== null) {
      dom.editorDurationValue.textContent = formatDuration(duration);
      dom.editorDurationValue.classList.add('has-value');
    } else {
      dom.editorDurationValue.textContent = '—';
      dom.editorDurationValue.classList.remove('has-value');
    }
  }

  function renderEditor() {
    if (!state.editor) return;
    updateEditorDateDisplay();
    updateEditorTimeDisplay();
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
        const isCardio = isCardioGroup(info.muscleGroup);
        const setsCount = item.sets.length;

        const setsHtml = item.sets
          .map((set, sIdx) => {
            const prev = getPreviousSetHint(item.exerciseId, sIdx, state.editor.id, isCardio);

            if (isCardio) {
              const prevText = prev ? formatCardioSetText(prev) : '';
              const prevBtnHtml = prev && prevText
                ? `
                  <div class="prev-hint-row prev-hint-cardio">
                    <button
                      class="prev-hint-btn"
                      type="button"
                      data-apply-prev="${escapeHtml(item.uid)}"
                      data-set-index="${sIdx}"
                      data-prev-cardio="1"
                      data-prev-duration="${escapeHtml(prev.duration)}"
                      data-prev-incline="${escapeHtml(prev.incline)}"
                      data-prev-speed="${escapeHtml(prev.speed)}"
                    >
                      <span>Пред: ${escapeHtml(prevText)}</span>
                    </button>
                  </div>
                `
                : '';

              return `
                <div class="set-item">
                  <div class="set-row set-row-cardio">
                    <div class="set-index">${sIdx + 1}</div>
                    <input
                      class="input set-input"
                      type="text"
                      inputmode="none"
                      readonly
                      placeholder="мин"
                      value="${escapeHtml(set.duration ?? '')}"
                      data-set-field="duration"
                      data-uid="${escapeHtml(item.uid)}"
                      data-set-index="${sIdx}"
                      aria-label="Время подхода ${sIdx + 1} (мин)"
                    />
                    <input
                      class="input set-input"
                      type="text"
                      inputmode="none"
                      readonly
                      placeholder="%"
                      value="${escapeHtml(set.incline ?? '')}"
                      data-set-field="incline"
                      data-uid="${escapeHtml(item.uid)}"
                      data-set-index="${sIdx}"
                      aria-label="Наклон подхода ${sIdx + 1} (%)"
                    />
                    <input
                      class="input set-input"
                      type="text"
                      inputmode="none"
                      readonly
                      placeholder="км/ч"
                      value="${escapeHtml(set.speed ?? '')}"
                      data-set-field="speed"
                      data-uid="${escapeHtml(item.uid)}"
                      data-set-index="${sIdx}"
                      aria-label="Скорость подхода ${sIdx + 1} (км/ч)"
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
            }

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
                    inputmode="none"
                    readonly
                    placeholder="кг"
                    value="${escapeHtml(set.weight ?? '')}"
                    data-set-field="weight"
                    data-uid="${escapeHtml(item.uid)}"
                    data-set-index="${sIdx}"
                    aria-label="Вес подхода ${sIdx + 1}"
                  />
                  <input
                    class="input set-input"
                    type="text"
                    inputmode="none"
                    readonly
                    placeholder="повт."
                    value="${escapeHtml(set.reps ?? '')}"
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

        const setsHeaderHtml = isCardio
          ? `
              <div class="sets-header-row sets-header-cardio">
                <span>#</span>
                <span>Время (мин)</span>
                <span>Наклон (%)</span>
                <span>Скор. (км/ч)</span>
                <span></span>
              </div>
            `
          : `
              <div class="sets-header-row">
                <span>#</span>
                <span>Вес (кг)</span>
                <span>Повт.</span>
                <span></span>
              </div>
            `;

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
              ${setsHeaderHtml}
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
    const group = normalizeMuscleGroup(exercise.muscleGroup);
    const isCardio = isCardioGroup(group);
    state.editor.exercises.push({
      uid,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: group,
      sets: [createEmptySet(isCardio)],
    });
    state.expandedUids.add(uid);
    saveDraft();
    renderEditor();
    haptic('light');
  }

  function saveCurrentWorkout() {
    if (!state.editor) return;
    syncEditorInputsToState();

    if (state.editor.exercises.length === 0) {
      haptic('error');
      showToast('Добавьте хотя бы одно упражнение');
      return;
    }

    const cleanedExercises = state.editor.exercises.map((item) => {
      const info = resolveExerciseInfo(item);
      const isCardio = isCardioGroup(info.muscleGroup);

      if (isCardio) {
        const validSets = item.sets
          .map((s) => {
            const cleaned = {
              duration: normalizeDecimalInput(s.duration),
              incline: normalizeDecimalInput(s.incline),
              speed: normalizeDecimalInput(s.speed),
            };
            if (!hasCardioSetFields(cleaned) && hasStrengthSetFields(s)) {
              return {
                ...cleaned,
                weight: normalizeDecimalInput(s.weight),
                reps: normalizeRepsInput(s.reps),
              };
            }
            return cleaned;
          })
          .filter((s) => hasCardioSetFields(s) || hasStrengthSetFields(s));

        return {
          exerciseId: item.exerciseId,
          exerciseName: info.name,
          muscleGroup: info.muscleGroup,
          sets: validSets.length > 0 ? validSets : [createEmptySet(true)],
        };
      }

      const validSets = item.sets
        .map((s) => ({
          weight: normalizeDecimalInput(s.weight),
          reps: normalizeRepsInput(s.reps),
        }))
        .filter((s) => s.weight !== '' || s.reps !== '');

      return {
        exerciseId: item.exerciseId,
        exerciseName: info.name,
        muscleGroup: info.muscleGroup,
        sets: validSets.length > 0 ? validSets : [createEmptySet(false)],
      };
    });

    const title = state.editor.title.trim() || 'Тренировка';
    const date = state.editor.date || getTodayISO();
    const startTime = parseTimeHHMM(state.editor.startTime || '') ? state.editor.startTime : '';
    const endTime = parseTimeHHMM(state.editor.endTime || '') ? state.editor.endTime : '';
    const durationMinutes = calculateDurationMinutes(startTime, endTime);

    if (state.editor.id) {
      const idx = state.workouts.findIndex((w) => w.id === state.editor.id);
      if (idx !== -1) {
        state.workouts[idx] = {
          ...state.workouts[idx],
          date,
          startTime,
          endTime,
          durationMinutes,
          title,
          exercises: cleanedExercises,
        };
      }
      state.selectedWorkoutId = state.editor.id;
    } else {
      const newWorkout = {
        id: generateId('w'),
        date,
        startTime,
        endTime,
        durationMinutes,
        title,
        exercises: cleanedExercises,
        createdAt: Date.now(),
      };
      state.workouts.push(newWorkout);
      state.selectedWorkoutId = newWorkout.id;
      clearDraft();
    }

    saveWorkouts();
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

    if (modalId === 'modal-numpad') {
      stopBackspaceHold();
      if (state.numpad && state.numpad.inputEl) {
        state.numpad.inputEl.classList.remove('numpad-active');
      }
      state.numpad = null;
    }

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

  // === Кастомная экранная клавиатура (нумпад) ===
  function stopBackspaceHold() {
    if (backspaceDelayTimer) {
      clearTimeout(backspaceDelayTimer);
      backspaceDelayTimer = null;
    }
    if (backspaceRepeatTimer) {
      clearInterval(backspaceRepeatTimer);
      backspaceRepeatTimer = null;
    }
    if (dom.numpadBackspaceBtn) {
      dom.numpadBackspaceBtn.classList.remove('is-holding');
    }
  }

  function getNumpadCurrentValue() {
    if (!state.numpad || !state.editor) return '';
    const exItem = state.editor.exercises.find((ex) => ex.uid === state.numpad.uid);
    if (!exItem || !exItem.sets[state.numpad.setIndex]) return '';
    return String(exItem.sets[state.numpad.setIndex][state.numpad.field] ?? '');
  }

  function setNumpadCurrentValue(newVal) {
    if (!state.numpad || !state.editor) return;
    const exItem = state.editor.exercises.find((ex) => ex.uid === state.numpad.uid);
    if (!exItem || !exItem.sets[state.numpad.setIndex]) return;

    exItem.sets[state.numpad.setIndex][state.numpad.field] = newVal;
    if (state.numpad.inputEl) {
      state.numpad.inputEl.value = newVal;
    }
    updateNumpadDisplay(newVal);
    saveDraft();
  }

  function updateNumpadDisplay(val) {
    const str = String(val ?? '');
    if (str.length === 0) {
      dom.numpadValue.textContent = '0';
      dom.numpadValue.classList.add('is-empty');
    } else {
      dom.numpadValue.textContent = str;
      dom.numpadValue.classList.remove('is-empty');
    }
  }

  function openNumpadForInput(inputEl) {
    if (!state.editor || !inputEl) return;
    inputEl.blur();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    const uid = inputEl.dataset.uid;
    const setIndex = Number(inputEl.dataset.setIndex);
    const field = inputEl.dataset.setField;
    const meta = NUMPAD_FIELD_META[field];
    if (!meta) return;

    const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
    if (!exItem || !exItem.sets[setIndex]) return;

    if (state.numpad && state.numpad.inputEl) {
      state.numpad.inputEl.classList.remove('numpad-active');
    }
    stopBackspaceHold();

    const info = resolveExerciseInfo(exItem);
    state.numpad = {
      uid,
      setIndex,
      field,
      allowDecimal: meta.allowDecimal,
      inputEl,
    };

    inputEl.classList.add('numpad-active');
    dom.numpadFieldLabel.textContent = meta.label;
    dom.numpadContextLabel.textContent = `${info.name} · Подход ${setIndex + 1}`;
    dom.numpadDotBtn.disabled = !meta.allowDecimal;
    dom.numpadDotBtn.classList.toggle('is-disabled', !meta.allowDecimal);

    updateNumpadDisplay(exItem.sets[setIndex][field] ?? '');
    haptic('light');
    openModal('modal-numpad');
  }

  function appendNumpadDigit(digit) {
    if (!state.numpad) return;
    const current = getNumpadCurrentValue();
    if (current.length >= NUMPAD_MAX_LENGTH) return;
    setNumpadCurrentValue(current + digit);
    haptic('light');
  }

  function appendNumpadDot() {
    if (!state.numpad || !state.numpad.allowDecimal) return;
    const current = getNumpadCurrentValue();
    if (current.includes('.') || current.length >= NUMPAD_MAX_LENGTH) return;
    const nextVal = current.length === 0 ? '0.' : `${current}.`;
    setNumpadCurrentValue(nextVal);
    haptic('light');
  }

  function applyNumpadBackspace(isRepeat = false) {
    if (!state.numpad) {
      stopBackspaceHold();
      return;
    }
    const current = getNumpadCurrentValue();
    if (current.length === 0) {
      if (isRepeat) stopBackspaceHold();
      return;
    }
    setNumpadCurrentValue(current.slice(0, -1));
    haptic(isRepeat ? 'selection' : 'light');
  }

  // === Быстрый выбор месяца и года ===
  function renderMonthPickerGrid() {
    const mp = state.monthPicker;
    dom.mpYearLabel.textContent = String(mp.year);

    dom.mpMonthsGrid.innerHTML = MONTH_SHORT_NAMES
      .map((shortName, idx) => {
        const isActive = mp.year === mp.selectedYear && idx === mp.selectedMonth;
        return `
          <button
            class="mp-month-btn ${isActive ? 'active' : ''}"
            type="button"
            data-mp-month="${idx}"
            aria-label="${MONTH_NAMES[idx]} ${mp.year}"
            aria-pressed="${isActive ? 'true' : 'false'}"
          >
            ${shortName}
          </button>
        `;
      })
      .join('');
  }

  function openMonthPickerModal(target) {
    const year = target === 'datePicker' ? state.datePickerYear : state.summaryYear;
    const month = target === 'datePicker' ? state.datePickerMonth : state.summaryMonth;
    state.monthPicker = {
      target,
      year,
      selectedYear: year,
      selectedMonth: month,
    };
    renderMonthPickerGrid();
    openModal('modal-month-picker');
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
  function changeDatePickerMonth(delta) {
    state.datePickerMonth += delta;
    if (state.datePickerMonth < 0) {
      state.datePickerMonth = 11;
      state.datePickerYear -= 1;
    } else if (state.datePickerMonth > 11) {
      state.datePickerMonth = 0;
      state.datePickerYear += 1;
    }
    haptic('selection');
    renderDatePickerGrid();
  }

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

  // === Кастомный bottom sheet выбора времени ===
  function buildTimePickerLists() {
    const hoursHtml = [];
    for (let h = 0; h < 24; h++) {
      const label = String(h).padStart(2, '0');
      hoursHtml.push(
        `<button class="tp-option-btn" type="button" role="option" data-tp-hour="${h}">${label}</button>`
      );
    }
    dom.tpHoursList.innerHTML = hoursHtml.join('');

    const minutesHtml = [];
    for (let m = 0; m < 60; m++) {
      const label = String(m).padStart(2, '0');
      minutesHtml.push(
        `<button class="tp-option-btn" type="button" role="option" data-tp-minute="${m}">${label}</button>`
      );
    }
    dom.tpMinutesList.innerHTML = minutesHtml.join('');
  }

  function updateTimePickerUI(shouldScroll = false) {
    const { hour, minute } = state.timePicker;
    dom.tpPreviewHour.textContent = String(hour).padStart(2, '0');
    dom.tpPreviewMinute.textContent = String(minute).padStart(2, '0');

    let activeHourBtn = null;
    dom.tpHoursList.querySelectorAll('[data-tp-hour]').forEach((btn) => {
      const isActive = Number(btn.dataset.tpHour) === hour;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) activeHourBtn = btn;
    });

    let activeMinBtn = null;
    dom.tpMinutesList.querySelectorAll('[data-tp-minute]').forEach((btn) => {
      const isActive = Number(btn.dataset.tpMinute) === minute;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) activeMinBtn = btn;
    });

    if (shouldScroll) {
      requestAnimationFrame(() => {
        if (activeHourBtn) {
          dom.tpHoursList.scrollTop = Math.max(
            0,
            activeHourBtn.offsetTop - dom.tpHoursList.clientHeight / 2 + activeHourBtn.clientHeight / 2
          );
        }
        if (activeMinBtn) {
          dom.tpMinutesList.scrollTop = Math.max(
            0,
            activeMinBtn.offsetTop - dom.tpMinutesList.clientHeight / 2 + activeMinBtn.clientHeight / 2
          );
        }
      });
    }
  }

  function openTimePickerModal(field) {
    if (!state.editor) return;
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    const currentStr = field === 'end' ? state.editor.endTime : state.editor.startTime;
    const parsed = parseTimeHHMM(currentStr);
    const now = new Date();

    state.timePicker = {
      field,
      hour: parsed ? parsed.hour : now.getHours(),
      minute: parsed ? parsed.minute : now.getMinutes(),
    };

    dom.timePickerTitle.textContent = field === 'end' ? 'Время конца' : 'Время начала';
    openModal('modal-time-picker');
    updateTimePickerUI(true);
  }

  function applySelectedEditorTime(timeStr) {
    if (!state.editor) return;
    if (state.timePicker.field === 'end') {
      state.editor.endTime = timeStr;
    } else {
      state.editor.startTime = timeStr;
    }
    updateEditorTimeDisplay();
    saveDraft();
    haptic('light');
    closeModal('modal-time-picker');
  }

  // === Входной экран выбора и экран «Настройки» ===
  function updateEntryScreenImages() {
    const altSrc = ENTRY_SLOTS.alt.includes(state.settings.altImage)
      ? state.settings.altImage
      : ENTRY_SLOTS.alt[0];
    const gryazSrc = ENTRY_SLOTS.gryaz.includes(state.settings.gryazImage)
      ? state.settings.gryazImage
      : ENTRY_SLOTS.gryaz[0];

    dom.entryFallbackPathAlt.textContent = altSrc;
    dom.entryFallbackPathGryaz.textContent = gryazSrc;
    if (dom.entryBgAlt && dom.entryBgAlt.getAttribute('src') !== altSrc) {
      dom.entryBgAlt.setAttribute('src', altSrc);
    }
    if (dom.entryBgGryaz && dom.entryBgGryaz.getAttribute('src') !== gryazSrc) {
      dom.entryBgGryaz.setAttribute('src', gryazSrc);
    }
    bindImageFallback(dom.entryImgAlt, dom.entryCardAlt, altSrc);
    bindImageFallback(dom.entryImgGryaz, dom.entryCardGryaz, gryazSrc);
  }

  function showEntryScreen() {
    updateEntryScreenImages();
    state.entryScreenVisible = true;
    dom.entryScreen.classList.remove('closing');
    dom.entryScreen.classList.remove('hidden');
    syncTelegramButtons();
  }

  function handleEntryChoice(choice) {
    if (choice !== 'alt' && choice !== 'gryaz') return;
    if (!state.entryScreenVisible || dom.entryScreen.classList.contains('closing')) return;

    state.entryStats[choice] = (state.entryStats[choice] || 0) + 1;
    saveEntryStats();
    haptic('medium');

    dom.entryScreen.classList.add('closing');
    setTimeout(() => {
      dom.entryScreen.classList.add('hidden');
      dom.entryScreen.classList.remove('closing');
      state.entryScreenVisible = false;
      navigate('calendar');
    }, 240);
  }

  function renderSettings() {
    dom.settingShowTonnage.checked = Boolean(state.settings.showTonnage);
    dom.settingShowSets.checked = Boolean(state.settings.showSets);
    dom.settingShowEntry.checked = Boolean(state.settings.showEntryScreen);

    const showEntryBlock = Boolean(state.settings.showEntryScreen);
    dom.settingsEntryBlock.classList.toggle('hidden', !showEntryBlock);

    dom.settingsCountAlt.textContent = String(state.entryStats.alt || 0);
    dom.settingsCountGryaz.textContent = String(state.entryStats.gryaz || 0);

    const activeAlt = ENTRY_SLOTS.alt.includes(state.settings.altImage)
      ? state.settings.altImage
      : ENTRY_SLOTS.alt[0];
    const activeGryaz = ENTRY_SLOTS.gryaz.includes(state.settings.gryazImage)
      ? state.settings.gryazImage
      : ENTRY_SLOTS.gryaz[0];

    bindImageFallback(dom.settingsStatImgAlt, dom.settingsStatThumbAlt, activeAlt);
    bindImageFallback(dom.settingsStatImgGryaz, dom.settingsStatThumbGryaz, activeGryaz);

    const syncSlotGrid = (gridEl, allowedPaths, activeSrc) => {
      if (!gridEl) return;
      gridEl.querySelectorAll('[data-slot-src]').forEach((btn) => {
        const src = btn.dataset.slotSrc;
        if (!allowedPaths.includes(src)) return;
        const isActive = src === activeSrc;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        const thumbWrap = btn.querySelector('[data-slot-thumb]');
        const img = thumbWrap ? thumbWrap.querySelector('img') : null;
        if (img && thumbWrap) {
          bindImageFallback(img, thumbWrap, src);
        }
      });
    };

    syncSlotGrid(dom.slotGridAlt, ENTRY_SLOTS.alt, activeAlt);
    syncSlotGrid(dom.slotGridGryaz, ENTRY_SLOTS.gryaz, activeGryaz);
  }

  function selectSlotImage(slotKey, src) {
    const allowed = ENTRY_SLOTS[slotKey];
    if (!allowed || !allowed.includes(src)) return;

    if (slotKey === 'alt') {
      state.settings.altImage = src;
    } else if (slotKey === 'gryaz') {
      state.settings.gryazImage = src;
    } else {
      return;
    }

    saveSettings();
    updateEntryScreenImages();
    renderSettings();
    haptic('selection');
  }

  function fallbackCopyText(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (_) {
      copied = false;
    }
    document.body.removeChild(textarea);
    return copied;
  }

  async function shareEntryStats() {
    const altCount = state.entryStats.alt || 0;
    const gryazCount = state.entryStats.gryaz || 0;
    const total = altCount + gryazCount;
    const text = `Статистика выбора:\n• Альтушка: ${altCount}\n• Грязнулька: ${gryazCount}\nВсего выборов: ${total}`;

    if (navigator.share && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Статистика выбора',
          text,
        });
        haptic('success');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        haptic('success');
        showToast('Статистика скопирована');
        return;
      } catch (_) {}
    }

    if (fallbackCopyText(text)) {
      haptic('success');
      showToast('Статистика скопирована');
    } else {
      haptic('error');
      showToast('Не удалось скопировать статистику');
    }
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
    const isCardio = ex ? isCardioGroup(ex.muscleGroup) : false;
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
              if (isCardio || hasCardioSetFields(s)) {
                if (hasCardioSetFields(s)) {
                  return `<span class="history-set-chip">${idx + 1}: ${escapeHtml(formatCardioSetText(s))}</span>`;
                }
                if (hasStrengthSetFields(s)) {
                  const w = s.weight !== '' && s.weight !== undefined ? formatNumber(s.weight) : '0';
                  const r = s.reps !== '' && s.reps !== undefined ? formatNumber(s.reps) : '0';
                  return `<span class="history-set-chip">${idx + 1}: ${escapeHtml(w)} кг × ${escapeHtml(r)}</span>`;
                }
                return `<span class="history-set-chip">${idx + 1}: —</span>`;
              }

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

  // === Свайп-навигация и изолированные свайпы месяцев ===
  function bindHorizontalElementSwipe(element, { onSwipeLeft, onSwipeRight, isAllowed }) {
    if (!element) return;
    let localSwipe = null;

    element.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) {
        localSwipe = null;
        return;
      }
      if (isAllowed && !isAllowed()) {
        localSwipe = null;
        return;
      }
      e.stopPropagation();
      const touch = e.touches[0];
      localSwipe = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
      };
    }, { passive: true });

    element.addEventListener('touchmove', (e) => {
      if (!localSwipe || e.touches.length !== 1) return;
      e.stopPropagation();
      const touch = e.touches[0];
      localSwipe.lastX = touch.clientX;
      localSwipe.lastY = touch.clientY;
    }, { passive: true });

    element.addEventListener('touchcancel', (e) => {
      e.stopPropagation();
      localSwipe = null;
    }, { passive: true });

    element.addEventListener('touchend', (e) => {
      if (!localSwipe) return;
      e.stopPropagation();

      const ctx = localSwipe;
      localSwipe = null;

      if (isAllowed && !isAllowed()) return;

      const touch = e.changedTouches && e.changedTouches.length > 0 ? e.changedTouches[0] : null;
      const endX = touch ? touch.clientX : ctx.lastX;
      const endY = touch ? touch.clientY : ctx.lastY;
      const dx = endX - ctx.startX;
      const dy = endY - ctx.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx <= MONTH_SWIPE_MIN_DISTANCE || absDx <= absDy * MONTH_SWIPE_RATIO) {
        return;
      }

      lastSwipeTimestamp = Date.now();
      if (dx < 0 && onSwipeLeft) {
        onSwipeLeft();
      } else if (dx > 0 && onSwipeRight) {
        onSwipeRight();
      }
    }, { passive: true });
  }

  function isInsideHorizontalScrollable(el) {
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.nodeType === 1) {
        if (
          cur.classList.contains('app') ||
          cur.classList.contains('main-content') ||
          cur.classList.contains('screen') ||
          cur.classList.contains('modal-body') ||
          cur.classList.contains('modal-sheet') ||
          cur.classList.contains('card') ||
          cur.classList.contains('month-summary-card') ||
          cur.classList.contains('workouts-list') ||
          cur.classList.contains('group-list')
        ) {
          cur = cur.parentElement;
          continue;
        }
        const style = window.getComputedStyle(cur);
        const overflowX = style.overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 8) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function bindSwipeNavigation() {
    // Гасим случайный клик сразу после завершения горизонтального свайпа
    document.addEventListener('click', (e) => {
      if (Date.now() - lastSwipeTimestamp < 320) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    // Изолированный свайп месяцев по карточке «Итоги месяца»
    bindHorizontalElementSwipe(dom.monthSummaryCard, {
      isAllowed: () => state.screen === 'calendar' && !getTopModal(),
      onSwipeLeft: () => changeSummaryMonth(1),
      onSwipeRight: () => changeSummaryMonth(-1),
    });

    // Изолированный свайп месяцев внутри кастомной модалки выбора даты
    bindHorizontalElementSwipe(dom.calSwipeArea, {
      isAllowed: () => getTopModal() === 'modal-date-picker',
      onSwipeLeft: () => changeDatePickerMonth(1),
      onSwipeRight: () => changeDatePickerMonth(-1),
    });

    document.addEventListener('touchstart', (e) => {
      if (state.entryScreenVisible || e.touches.length !== 1) {
        swipeState = null;
        return;
      }

      const target = e.target;
      if (!target || typeof target.closest !== 'function') {
        swipeState = null;
        return;
      }

      // Не перехватываем свайп внутри блока «Итоги месяца» и модалки календаря
      if (target.closest('#month-summary-card, #cal-swipe-area')) {
        swipeState = null;
        return;
      }

      // Игнорируем свайп, начавшийся внутри полей ввода или горизонтально прокручиваемых элементов
      if (target.closest('input, textarea, [contenteditable="true"]') || isInsideHorizontalScrollable(target)) {
        swipeState = null;
        return;
      }

      const topModal = getTopModal();
      // Внутри открытых модалок свайп разрешаем только для возврата из истории упражнения
      if (topModal && topModal !== 'modal-history') {
        swipeState = null;
        return;
      }

      const touch = e.touches[0];
      swipeState = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        startScreen: state.screen,
        startTopModal: topModal,
      };
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!swipeState || e.touches.length !== 1) return;
      const touch = e.touches[0];
      swipeState.lastX = touch.clientX;
      swipeState.lastY = touch.clientY;
    }, { passive: true });

    document.addEventListener('touchcancel', () => {
      swipeState = null;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (!swipeState) return;

      const ctx = swipeState;
      swipeState = null;

      if (getTopModal() !== ctx.startTopModal || state.screen !== ctx.startScreen) {
        return;
      }

      const touch = e.changedTouches && e.changedTouches.length > 0 ? e.changedTouches[0] : null;
      const endX = touch ? touch.clientX : ctx.lastX;
      const endY = touch ? touch.clientY : ctx.lastY;
      const dx = endX - ctx.startX;
      const dy = endY - ctx.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx <= SWIPE_MIN_DISTANCE || absDx <= absDy * SWIPE_HORIZONTAL_RATIO) {
        return;
      }

      // Жест «Назад» для истории упражнения (горизонтальный свайп вправо)
      if (ctx.startTopModal === 'modal-history') {
        if (dx > SWIPE_MIN_DISTANCE) {
          lastSwipeTimestamp = Date.now();
          haptic('light');
          closeModal('modal-history');
        }
        return;
      }

      // Жест «Назад» на внутренних экранах (просмотр и создание/редактирование тренировки)
      if (ctx.startScreen === 'detail' || ctx.startScreen === 'editor') {
        if (dx > SWIPE_MIN_DISTANCE) {
          lastSwipeTimestamp = Date.now();
          haptic('light');
          handleBackAction();
        }
        return;
      }

      // Свайп между вкладками «Календарь», «Упражнения» и «Настройки»
      if (ctx.startScreen === 'calendar' && dx < -SWIPE_MIN_DISTANCE) {
        lastSwipeTimestamp = Date.now();
        haptic('selection');
        navigate('exercises');
      } else if (ctx.startScreen === 'exercises' && dx > SWIPE_MIN_DISTANCE) {
        lastSwipeTimestamp = Date.now();
        haptic('selection');
        navigate('calendar');
      } else if (ctx.startScreen === 'exercises' && dx < -SWIPE_MIN_DISTANCE) {
        lastSwipeTimestamp = Date.now();
        haptic('selection');
        navigate('settings');
      } else if (ctx.startScreen === 'settings' && dx > SWIPE_MIN_DISTANCE) {
        lastSwipeTimestamp = Date.now();
        haptic('selection');
        navigate('exercises');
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

    // Автосохранение черновика при сворачивании / закрытии Mini App
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        stopBackspaceHold();
        if (state.screen === 'editor' && state.editor && !state.editor.id) {
          syncEditorInputsToState();
          saveDraft();
        }
      }
    });

    window.addEventListener('pagehide', () => {
      stopBackspaceHold();
      if (state.screen === 'editor' && state.editor && !state.editor.id) {
        syncEditorInputsToState();
        saveDraft();
      }
    });

    window.addEventListener('blur', stopBackspaceHold);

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

    // Итоги месяца: переключение месяцев, быстрый выбор месяца и детализация
    dom.summaryPrevMonth.addEventListener('click', () => changeSummaryMonth(-1));
    dom.summaryNextMonth.addEventListener('click', () => changeSummaryMonth(1));
    dom.summaryMonthLabel.addEventListener('click', () => {
      haptic('light');
      openMonthPickerModal('summary');
    });

    dom.summaryWorkoutsBtn.addEventListener('click', () => {
      haptic('light');
      openMonthWorkoutsBreakdown();
    });

    dom.summarySetsBtn.addEventListener('click', () => {
      haptic('light');
      openMonthSetsBreakdown();
    });

    dom.summaryTonnageBtn.addEventListener('click', () => {
      haptic('light');
      openMonthTonnageBreakdown();
    });

    // Модалка детализации итогов: аккордеоны и переход к тренировке
    dom.summaryDetailBody.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-toggle-summary-group]');
      if (toggleBtn) {
        const acc = toggleBtn.closest('.group-accordion');
        if (acc) acc.classList.toggle('open');
        haptic('selection');
        return;
      }

      const workoutRow = e.target.closest('[data-summary-open-workout]');
      if (workoutRow) {
        const workoutId = workoutRow.dataset.summaryOpenWorkout;
        haptic('light');
        closeModal('modal-summary-detail');
        state.selectedWorkoutId = workoutId;
        navigate('detail');
      }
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

    // Редактор: шапка (кастомная дата, время начала/конца, название, копирование)
    dom.editorDateBtn.addEventListener('click', () => {
      haptic('light');
      openDatePickerModal();
    });

    dom.editorStartTimeBtn.addEventListener('click', () => {
      haptic('light');
      openTimePickerModal('start');
    });

    dom.editorEndTimeBtn.addEventListener('click', () => {
      haptic('light');
      openTimePickerModal('end');
    });

    // Кастомный пикер времени
    dom.tpHoursList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tp-hour]');
      if (!btn) return;
      state.timePicker.hour = Number(btn.dataset.tpHour);
      haptic('selection');
      updateTimePickerUI(false);
    });

    dom.tpMinutesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tp-minute]');
      if (!btn) return;
      state.timePicker.minute = Number(btn.dataset.tpMinute);
      haptic('selection');
      updateTimePickerUI(false);
    });

    dom.timePickerNowBtn.addEventListener('click', () => {
      const now = new Date();
      state.timePicker.hour = now.getHours();
      state.timePicker.minute = now.getMinutes();
      haptic('selection');
      updateTimePickerUI(true);
    });

    dom.timePickerClearBtn.addEventListener('click', () => {
      applySelectedEditorTime('');
    });

    dom.timePickerApplyBtn.addEventListener('click', () => {
      const formatted = formatTimeHHMM(state.timePicker.hour, state.timePicker.minute);
      applySelectedEditorTime(formatted);
    });

    // Входной экран выбора
    dom.entryScreen.addEventListener('click', (e) => {
      const card = e.target.closest('[data-entry-choice]');
      if (!card) return;
      handleEntryChoice(card.dataset.entryChoice);
    });

    // Настройки: тумблеры, выбор фото строго по слотам и кнопка поделиться
    dom.settingShowTonnage.addEventListener('change', (e) => {
      state.settings.showTonnage = Boolean(e.target.checked);
      saveSettings();
      renderMonthSummary();
      haptic('selection');
    });

    dom.settingShowSets.addEventListener('change', (e) => {
      state.settings.showSets = Boolean(e.target.checked);
      saveSettings();
      renderMonthSummary();
      haptic('selection');
    });

    dom.settingShowEntry.addEventListener('change', (e) => {
      state.settings.showEntryScreen = Boolean(e.target.checked);
      saveSettings();
      renderSettings();
      haptic('selection');
    });

    [dom.slotGridAlt, dom.slotGridGryaz].forEach((grid) => {
      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-slot-key][data-slot-src]');
        if (!btn) return;
        selectSlotImage(btn.dataset.slotKey, btn.dataset.slotSrc);
      });
    });

    dom.shareEntryStatsBtn.addEventListener('click', () => {
      haptic('light');
      shareEntryStats();
    });

    dom.resetEntryStatsBtn.addEventListener('click', async () => {
      haptic('warning');
      const confirmed = await openConfirmDialog({
        title: 'Сбросить статистику?',
        message: 'Счётчики выборов «Альтушка» и «Грязнулька» будут обнулены.',
        confirmText: 'Сбросить',
        danger: true,
      });
      if (!confirmed) return;

      state.entryStats = { alt: 0, gryaz: 0 };
      saveEntryStats();
      renderSettings();
      haptic('success');
      showToast('Статистика сброшена');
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
    dom.calPrevMonth.addEventListener('click', () => changeDatePickerMonth(-1));
    dom.calNextMonth.addEventListener('click', () => changeDatePickerMonth(1));
    dom.calMonthLabel.addEventListener('click', () => {
      haptic('light');
      openMonthPickerModal('datePicker');
    });

    dom.calDaysGrid.addEventListener('click', (e) => {
      const dayBtn = e.target.closest('[data-pick-date]');
      if (!dayBtn) return;
      applySelectedEditorDate(dayBtn.dataset.pickDate);
    });

    dom.calTodayBtn.addEventListener('click', () => {
      applySelectedEditorDate(getTodayISO());
    });

    // Быстрый выбор месяца и года
    dom.mpPrevYear.addEventListener('click', () => {
      state.monthPicker.year -= 1;
      haptic('selection');
      renderMonthPickerGrid();
    });

    dom.mpNextYear.addEventListener('click', () => {
      state.monthPicker.year += 1;
      haptic('selection');
      renderMonthPickerGrid();
    });

    dom.mpMonthsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mp-month]');
      if (!btn) return;
      const monthIdx = Number(btn.dataset.mpMonth);
      const year = state.monthPicker.year;

      if (state.monthPicker.target === 'datePicker') {
        state.datePickerYear = year;
        state.datePickerMonth = monthIdx;
        renderDatePickerGrid();
      } else {
        state.summaryYear = year;
        state.summaryMonth = monthIdx;
        renderMonthSummary();
      }

      haptic('selection');
      closeModal('modal-month-picker');
    });

    // Кастомный нумпад: цифры, точка, Готово
    dom.numpadGrid.addEventListener('click', (e) => {
      const digitBtn = e.target.closest('[data-numpad-digit]');
      if (digitBtn) {
        appendNumpadDigit(digitBtn.dataset.numpadDigit);
        return;
      }

      if (e.target.closest('[data-numpad-dot]')) {
        appendNumpadDot();
      }
    });

    // Backspace: одиночный тап + удержание (~350 мс) с непрерывным стиранием (~75 мс)
    dom.numpadBackspaceBtn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    dom.numpadBackspaceBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stopBackspaceHold();
      dom.numpadBackspaceBtn.classList.add('is-holding');
      applyNumpadBackspace(false);
      backspaceDelayTimer = setTimeout(() => {
        backspaceDelayTimer = null;
        backspaceRepeatTimer = setInterval(() => {
          applyNumpadBackspace(true);
        }, BACKSPACE_REPEAT_MS);
      }, BACKSPACE_HOLD_DELAY_MS);
    });

    ['pointerup', 'pointercancel', 'pointerleave', 'touchend', 'touchcancel'].forEach((evtName) => {
      dom.numpadBackspaceBtn.addEventListener(evtName, stopBackspaceHold, { passive: true });
    });

    window.addEventListener('pointerup', stopBackspaceHold, { passive: true });
    window.addEventListener('pointercancel', stopBackspaceHold, { passive: true });
    window.addEventListener('touchend', stopBackspaceHold, { passive: true });
    window.addEventListener('touchcancel', stopBackspaceHold, { passive: true });

    dom.numpadDoneBtn.addEventListener('click', () => {
      haptic('light');
      closeModal('modal-numpad');
    });

    // Поддержка физической клавиатуры на ПК, когда открыт кастомный нумпад
    document.addEventListener('keydown', (e) => {
      if (getTopModal() !== 'modal-numpad' || !state.numpad) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendNumpadDigit(e.key);
      } else if (e.key === '.' || e.key === ',') {
        e.preventDefault();
        appendNumpadDot();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        applyNumpadBackspace(false);
      } else if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        closeModal('modal-numpad');
      }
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

    // Блокируем появление нативной клавиатуры на числовых полях подходов
    dom.editorExercises.addEventListener('focusin', (e) => {
      const input = e.target.closest('[data-set-field]');
      if (input) {
        input.blur();
      }
    });

    // Редактор: делегирование кликов внутри списка упражнений
    dom.editorExercises.addEventListener('click', (e) => {
      if (!state.editor) return;

      const setInput = e.target.closest('[data-set-field]');
      if (setInput) {
        e.preventDefault();
        openNumpadForInput(setInput);
        return;
      }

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

        if (prevBtn.dataset.prevCardio === '1') {
          exItem.sets[sIdx].duration = prevBtn.dataset.prevDuration ?? '';
          exItem.sets[sIdx].incline = prevBtn.dataset.prevIncline ?? '';
          exItem.sets[sIdx].speed = prevBtn.dataset.prevSpeed ?? '';
          saveDraft();
          renderEditor();
          haptic('light');
          showToast(`Подставлено: ${formatCardioSetText(exItem.sets[sIdx])}`);
        } else {
          exItem.sets[sIdx].weight = prevBtn.dataset.prevWeight ?? '';
          exItem.sets[sIdx].reps = prevBtn.dataset.prevReps ?? '';
          saveDraft();
          renderEditor();
          haptic('light');
          showToast(`Подставлено: ${prevBtn.dataset.prevWeight || '0'} × ${prevBtn.dataset.prevReps || '0'}`);
        }
        return;
      }

      const addSetBtn = e.target.closest('[data-add-set]');
      if (addSetBtn) {
        const uid = addSetBtn.dataset.addSet;
        const exItem = state.editor.exercises.find((ex) => ex.uid === uid);
        if (!exItem) return;

        const isCardio = isCardioGroup(resolveExerciseInfo(exItem).muscleGroup);
        const lastSet = exItem.sets[exItem.sets.length - 1];
        if (isCardio) {
          exItem.sets.push({
            duration: lastSet ? (lastSet.duration ?? '') : '',
            incline: lastSet ? (lastSet.incline ?? '') : '',
            speed: lastSet ? (lastSet.speed ?? '') : '',
          });
        } else {
          exItem.sets.push({
            weight: lastSet ? (lastSet.weight ?? '') : '',
            reps: lastSet ? (lastSet.reps ?? '') : '',
          });
        }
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

        const isCardio = isCardioGroup(resolveExerciseInfo(exItem).muscleGroup);
        exItem.sets.splice(sIdx, 1);
        if (exItem.sets.length === 0) {
          exItem.sets.push(createEmptySet(isCardio));
        }
        saveDraft();
        renderEditor();
        haptic('light');
      }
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
      dom.modalSummaryDetail,
      dom.modalCopyWorkout,
      dom.modalPicker,
      dom.modalHistory,
      dom.modalDialog,
      dom.modalGroupPicker,
      dom.modalDatePicker,
      dom.modalTimePicker,
      dom.modalMonthPicker,
      dom.modalNumpad,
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

  // === Регистрация Service Worker (PWA оффлайн-режим) ===
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (
      window.location.protocol !== 'https:' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      return;
    }

    window.addEventListener('load', () => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let isRefreshing = false;

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || isRefreshing) return;
        if (state.screen === 'editor' || state.entryScreenVisible) return;
        isRefreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((registration) => {
          const activateWaiting = (worker) => {
            if (!worker) return;
            try {
              worker.postMessage({ type: 'SKIP_WAITING' });
            } catch (_) {}
          };

          if (registration.waiting) {
            activateWaiting(registration.waiting);
          }

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                activateWaiting(newWorker);
              }
            });
          });

          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              registration.update().catch(() => {});
            }
          });
        })
        .catch(() => {
          // Игнорируем в средах без поддержки Service Worker
        });
    });
  }

  // === Запуск ===
  function init() {
    initTelegram();
    renderAppVersion();
    loadStorage();
    buildTimePickerLists();
    bindEvents();
    navigate('calendar');
    if (state.settings.showEntryScreen) {
      showEntryScreen();
    }
    registerServiceWorker();
  }

  init();
})();
