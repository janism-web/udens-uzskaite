(function () {
  'use strict';

  const STORAGE_KEY = 'udens_uzskaite_readings_v2';
  const TARIFF_KEY = 'udens_uzskaite_tariff_v1';
  const DEFAULT_TARIFF = 3.24;
  const MAX_READING = 999999;
  const MAX_TARIFF = 1000;
  const MAX_IMPORT_BYTES = 256 * 1024; // 256 KB strict cap against UI/memory DoS
  const MAX_IMPORT_RECORDS = 600;      // 50 years of monthly readings cap
  const MIN_VALID_YEAR = 2000;
  const HIGH_USAGE_THRESHOLD = 25;

  const INITIAL_READINGS = [
    { date: '2026-05-30', reading: 723, initialUsage: 8, tariff: 3.24 },
    { date: '2026-06-28', reading: 728, tariff: 3.24 },
    { date: '2026-07-29', reading: 735, tariff: 3.24 },
    { date: '2026-08-28', reading: 742, tariff: 3.24 },
    { date: '2026-09-30', reading: 749, tariff: 3.24 },
    { date: '2026-10-28', reading: 754, tariff: 3.24 },
    { date: '2026-11-29', reading: 760, tariff: 3.24 }
  ];

  let readings = [];
  let currentTariff = DEFAULT_TARIFF;
  let editingOriginalDate = null;
  let lastSavedValue = null;

  let chartRangeMode = '12';
  let chartWindowEndOffset = 0;
  let chartBars = [];
  let selectedBarIndex = -1;

  let activeSheetEntry = null;
  let dialogConfirmCallback = null;
  let snackbarTimer = null;
  let undoCallback = null;

  // Top bar & Navigation
  const elTopAppBar = document.getElementById('topAppBar');
  const elBtnNotify = document.getElementById('btnNotify');
  const elIconBell = document.getElementById('iconBell');
  const elBtnMenu = document.getElementById('btnMenu');
  const elNavEntryBtn = document.getElementById('navEntryBtn');
  const elNavOverviewBtn = document.getElementById('navOverviewBtn');
  const elPanelEntry = document.getElementById('panelEntry');
  const elPanelOverview = document.getElementById('panelOverview');

  // Entry form & Edit Mode
  const elEditBanner = document.getElementById('editBanner');
  const elEditBannerLabel = document.getElementById('editBannerLabel');
  const elBtnCancelEdit = document.getElementById('btnCancelEdit');
  const elDueChip = document.getElementById('dueChip');
  const elDueChipText = document.getElementById('dueChipText');
  const elEntryLastReading = document.getElementById('entryLastReading');
  const elEntryLastDate = document.getElementById('entryLastDate');
  const elForm = document.getElementById('readingForm');
  const elReadingFieldWrap = document.getElementById('readingFieldWrap');
  const elDateFieldWrap = document.getElementById('dateFieldWrap');
  const elDateDisplayValue = document.getElementById('dateDisplayValue');
  const elInputDate = document.getElementById('inputDate');
  const elInputReading = document.getElementById('inputReading');
  const elCalcPreview = document.getElementById('calcPreview');
  const elBtnSubmitReading = document.getElementById('btnSubmitReading');

  // Post-save Summary Card
  const elSavedSummaryCard = document.getElementById('savedSummaryCard');
  const elSavedCardTitle = document.getElementById('savedCardTitle');
  const elBtnDismissSaved = document.getElementById('btnDismissSaved');
  const elSavedMetricReading = document.getElementById('savedMetricReading');
  const elSavedMetricUsage = document.getElementById('savedMetricUsage');
  const elSavedMetricCost = document.getElementById('savedMetricCost');
  const elBtnCopyReading = document.getElementById('btnCopyReading');
  const elBtnCopyReadingText = document.getElementById('btnCopyReadingText');

  // Overview, Chart & Tariff
  const elHistoryList = document.getElementById('historyList');
  const elEmptyState = document.getElementById('emptyState');
  const elChartPager = document.getElementById('chartPager');
  const elBtnChartPrev = document.getElementById('btnChartPrev');
  const elBtnChartNext = document.getElementById('btnChartNext');
  const elBtnRange12 = document.getElementById('btnRange12');
  const elBtnRangeAll = document.getElementById('btnRangeAll');
  const elCanvas = document.getElementById('consumptionChart');
  const elInputTariff = document.getElementById('inputTariff');
  const elBtnSaveTariff = document.getElementById('btnSaveTariff');

  // Bottom Sheets
  const elSheetBackdrop = document.getElementById('sheetBackdrop');
  const elEntrySheet = document.getElementById('entrySheet');
  const elSheetTitle = document.getElementById('sheetTitle');
  const elSheetSubtitle = document.getElementById('sheetSubtitle');
  const elBtnSheetCopy = document.getElementById('btnSheetCopy');
  const elBtnSheetEdit = document.getElementById('btnSheetEdit');
  const elBtnSheetDelete = document.getElementById('btnSheetDelete');

  const elReminderSheet = document.getElementById('reminderSheet');
  const elBtnEnableBrowserNotif = document.getElementById('btnEnableBrowserNotif');
  const elBrowserNotifLabel = document.getElementById('browserNotifLabel');
  const elBtnDownloadIcs = document.getElementById('btnDownloadIcs');

  const elMenuSheet = document.getElementById('menuSheet');
  const elStorageStatusNote = document.getElementById('storageStatusNote');
  const elBtnExportJson = document.getElementById('btnExportJson');
  const elBtnImportJson = document.getElementById('btnImportJson');
  const elBtnExportCsv = document.getElementById('btnExportCsv');
  const elBtnClearAllData = document.getElementById('btnClearAllData');
  const elFileImportInput = document.getElementById('fileImportInput');

  // Modal Dialog & Snackbar
  const elDialogBackdrop = document.getElementById('dialogBackdrop');
  const elDialogTitle = document.getElementById('dialogTitle');
  const elDialogBody = document.getElementById('dialogBody');
  const elBtnDialogCancel = document.getElementById('btnDialogCancel');
  const elBtnDialogConfirm = document.getElementById('btnDialogConfirm');

  const elSnackbar = document.getElementById('snackbar');
  const elSnackbarText = document.getElementById('snackbarText');
  const elSnackbarAction = document.getElementById('snackbarAction');

  function getTodayIso() {
    const now = new Date();
    return now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
  }

  // Strict real calendar date validator (rejects e.g. 2026-02-31, 2026-99-99, or future dates)
  function isValidRealDate(isoDate, allowFuture) {
    if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return false;
    }
    const parts = isoDate.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);

    if (year < MIN_VALID_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() + 1 !== month ||
      dt.getUTCDate() !== day
    ) {
      return false;
    }
    if (!allowFuture && isoDate > getTodayIso()) {
      return false;
    }
    return true;
  }

  // Request Persistent Storage to protect localStorage from OS storage eviction between monthly uses
  function ensurePersistentStorage() {
    try {
      if (navigator.storage && typeof navigator.storage.persisted === 'function') {
        navigator.storage.persisted().then((alreadyPersisted) => {
          if (alreadyPersisted) {
            updateStorageNote(true);
            return;
          }
          if (typeof navigator.storage.persist === 'function') {
            navigator.storage.persist().then((granted) => {
              updateStorageNote(Boolean(granted));
            }).catch(() => {});
          }
        }).catch(() => {});
      }
    } catch (err) {}
  }

  function updateStorageNote(isProtected) {
    if (!elStorageStatusNote) return;
    if (isProtected) {
      elStorageStatusNote.textContent = 'Dati glabājas šajā ierīcē (aizsargātā krātuvē). Saglabājiet kopiju pirms tālruņa maiņas.';
    } else {
      elStorageStatusNote.textContent = 'Dati glabājas tikai šajā ierīcē. Saglabājiet kopiju pirms tālruņa maiņas.';
    }
  }

  function haptic(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms || 10);
    } catch (err) {}
  }

  window.addEventListener('scroll', () => {
    elTopAppBar.classList.toggle('scrolled', window.scrollY > 4);
  }, { passive: true });

  function setupKeyboardHandling() {
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (!isTouch) return;

    document.addEventListener('focusin', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type !== 'date' && e.target.type !== 'file') {
        document.body.classList.add('keyboard-open');
      }
    });

    document.addEventListener('focusout', () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!active || active.tagName !== 'INPUT' || active.type === 'date' || active.type === 'file') {
          document.body.classList.remove('keyboard-open');
        }
      }, 100);
    });

    if (window.visualViewport) {
      let maxHeight = window.visualViewport.height;
      window.visualViewport.addEventListener('resize', () => {
        if (window.visualViewport.height > maxHeight) {
          maxHeight = window.visualViewport.height;
        }
        const shrunk = maxHeight - window.visualViewport.height > 140;
        document.body.classList.toggle('keyboard-open', shrunk);
      });
    }
  }

  function switchView(view) {
    const isEntry = view === 'entry';
    elNavEntryBtn.setAttribute('aria-selected', String(isEntry));
    elNavOverviewBtn.setAttribute('aria-selected', String(!isEntry));
    elPanelEntry.hidden = !isEntry;
    elPanelOverview.hidden = isEntry;
    selectedBarIndex = -1;
    haptic(8);
    if (!isEntry) {
      requestAnimationFrame(() => renderChart(getComputedReadings()));
    }
  }

  elNavEntryBtn.addEventListener('click', () => switchView('entry'));
  elNavOverviewBtn.addEventListener('click', () => switchView('overview'));

  function setBellState(enabled) {
    elBtnNotify.classList.toggle('active', enabled);
    elBrowserNotifLabel.textContent = enabled
      ? 'Pārlūka paziņojumi ir ieslēgti ✓'
      : 'Ieslēgt pārlūka paziņojumus';
    const path = elIconBell.querySelector('path');
    if (enabled) {
      path.setAttribute('d', 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z');
    } else {
      path.setAttribute('d', 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z');
    }
  }

  function setupServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    }
  }

  // Strict schema, calendar, deduplication, record cap, and monotonicity validation
  function sanitizeReadingsArray(parsed, strictMonotonic) {
    if (!Array.isArray(parsed)) return null;
    if (parsed.length > MAX_IMPORT_RECORDS) return null;

    const byDate = new Map();
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      if (!isValidRealDate(item.date, false)) continue;
      if (typeof item.reading !== 'number' || !Number.isFinite(item.reading)) continue;
      if (item.reading < 0 || item.reading > MAX_READING) continue;

      const clean = {
        date: item.date,
        reading: Math.round(item.reading),
        tariff: (typeof item.tariff === 'number' && Number.isFinite(item.tariff) && item.tariff >= 0 && item.tariff <= MAX_TARIFF)
          ? Math.round(item.tariff * 10000) / 10000
          : currentTariff
      };
      if (typeof item.initialUsage === 'number' && Number.isFinite(item.initialUsage) && item.initialUsage >= 0 && item.initialUsage <= MAX_READING) {
        clean.initialUsage = Math.round(item.initialUsage);
      }
      byDate.set(clean.date, clean);
    }

    const deduped = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

    if (strictMonotonic) {
      for (let i = 1; i < deduped.length; i++) {
        if (deduped[i].reading < deduped[i - 1].reading) {
          return { error: 'decreasing_readings' };
        }
      }
    }

    return deduped;
  }

  function loadData() {
    try {
      const savedTariff = localStorage.getItem(TARIFF_KEY);
      if (savedTariff !== null) {
        const parsedTariff = parseFloat(savedTariff);
        if (Number.isFinite(parsedTariff) && parsedTariff >= 0 && parsedTariff <= MAX_TARIFF) {
          currentTariff = parsedTariff;
        }
      }
    } catch (err) {
      currentTariff = DEFAULT_TARIFF;
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null && raw.length <= MAX_IMPORT_BYTES) {
        const cleaned = sanitizeReadingsArray(JSON.parse(raw), false);
        if (Array.isArray(cleaned)) {
          readings = cleaned;
          sortReadings();
          return;
        }
      }
    } catch (err) {}

    readings = INITIAL_READINGS.map((r) => ({ ...r }));
    saveReadings();
  }

  function saveReadings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
      ensurePersistentStorage();
    } catch (err) {
      showSnackbar('Neizdevās saglabāt datus.');
    }
  }

  function saveTariff() {
    try {
      localStorage.setItem(TARIFF_KEY, String(currentTariff));
    } catch (err) {
      showSnackbar('Neizdevās saglabāt tarifu.');
    }
  }

  function sortReadings() {
    readings.sort((a, b) => a.date.localeCompare(b.date));
  }

  function formatDateLV(isoDate) {
    if (!isoDate) return '—';
    const p = isoDate.split('-');
    return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : isoDate;
  }

  function formatMonthShort(isoDate) {
    const p = isoDate.split('-');
    return p.length === 3 ? p[1] + '.' + p[0].slice(2) : isoDate;
  }

  function syncDateDisplay() {
    elDateDisplayValue.textContent = formatDateLV(elInputDate.value);
  }

  elDateFieldWrap.addEventListener('click', (e) => {
    if (e.target !== elInputDate && typeof elInputDate.showPicker === 'function') {
      try {
        elInputDate.showPicker();
      } catch (err) {}
    }
  });

  // Safe CSV cell sanitizer against spreadsheet formula injection (=, +, -, @, tab, CR)
  function sanitizeCsvCell(val) {
    const str = String(val === null || val === undefined ? '' : val);
    if (/^[=+\-@\t\r]/.test(str)) {
      return "'" + str;
    }
    return str;
  }

  // Modern Clipboard helper
  function copyTextToClipboard(text, successMsg) {
    const val = String(text).replace(/[^0-9.,-]/g, '');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(val).then(() => {
        haptic(10);
        showSnackbar(successMsg || ('Nokopēts: ' + val));
      }).catch(() => fallbackCopy(val, successMsg));
    } else {
      fallbackCopy(val, successMsg);
    }
  }

  function fallbackCopy(val, successMsg) {
    try {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', '');
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      haptic(10);
      showSnackbar(successMsg || ('Nokopēts: ' + val));
    } catch (err) {
      showSnackbar('Neizdevās nokopēt rādījumu.');
    }
  }

  function showSnackbar(message, actionLabel, onAction) {
    elSnackbarText.textContent = message;
    if (actionLabel && typeof onAction === 'function') {
      elSnackbarAction.textContent = actionLabel;
      elSnackbarAction.hidden = false;
      undoCallback = onAction;
    } else {
      elSnackbarAction.hidden = true;
      undoCallback = null;
    }
    elSnackbar.classList.add('show');
    if (snackbarTimer) clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => {
      elSnackbar.classList.remove('show');
      undoCallback = null;
    }, actionLabel ? 5500 : 2800);
  }

  elSnackbarAction.addEventListener('click', () => {
    if (typeof undoCallback === 'function') {
      const fn = undoCallback;
      undoCallback = null;
      elSnackbar.classList.remove('show');
      if (snackbarTimer) clearTimeout(snackbarTimer);
      haptic(12);
      fn();
    }
  });

  function openConfirmDialog(title, body, confirmLabel, onConfirm) {
    elDialogTitle.textContent = title;
    elDialogBody.textContent = body;
    elBtnDialogConfirm.textContent = confirmLabel || 'Apstiprināt';
    dialogConfirmCallback = onConfirm;
    elDialogBackdrop.hidden = false;
  }

  function closeConfirmDialog() {
    elDialogBackdrop.hidden = true;
    dialogConfirmCallback = null;
  }

  elBtnDialogCancel.addEventListener('click', closeConfirmDialog);
  elDialogBackdrop.addEventListener('click', (e) => {
    if (e.target === elDialogBackdrop) closeConfirmDialog();
  });

  elBtnDialogConfirm.addEventListener('click', () => {
    const fn = dialogConfirmCallback;
    closeConfirmDialog();
    if (typeof fn === 'function') fn();
  });

  function enterEditMode(entry) {
    editingOriginalDate = entry.date;
    elEditBanner.hidden = false;
    elEditBannerLabel.textContent = 'Labojat ierakstu (' + formatDateLV(entry.date) + ')';
    elBtnSubmitReading.textContent = 'Saglabāt izmaiņas';
    elSavedSummaryCard.hidden = true;
    switchView('entry');
    elInputDate.value = entry.date;
    elInputReading.value = String(entry.reading);
    updatePreview();
    elInputReading.focus();
  }

  function exitEditMode(resetDate) {
    editingOriginalDate = null;
    elEditBanner.hidden = true;
    elBtnSubmitReading.textContent = 'Saglabāt rādījumu';
    elInputReading.value = '';
    if (resetDate) {
      elInputDate.value = getTodayIso();
    }
    updatePreview();
  }

  elBtnCancelEdit.addEventListener('click', () => {
    haptic(8);
    exitEditMode(true);
    showSnackbar('Labošana atcelta');
  });

  function getBaselineReadings() {
    if (!editingOriginalDate) return readings;
    return readings.filter((r) => r.date !== editingOriginalDate);
  }

  function getComputedReadings() {
    return readings.map((item, idx) => {
      let usage = null;
      let prevReading = null;
      if (idx > 0) {
        prevReading = readings[idx - 1].reading;
        usage = item.reading - prevReading;
      } else if (typeof item.initialUsage === 'number') {
        usage = item.initialUsage;
      }
      const rowTariff = typeof item.tariff === 'number' ? item.tariff : currentTariff;
      const cost = usage !== null && usage >= 0 ? usage * rowTariff : null;
      return {
        index: idx,
        date: item.date,
        reading: item.reading,
        prevReading,
        usage,
        tariff: rowTariff,
        cost,
        raw: { ...item }
      };
    });
  }

  function setFieldError(isError, message) {
    elReadingFieldWrap.classList.toggle('has-error', isError);
    elCalcPreview.classList.toggle('error', isError);
    elCalcPreview.textContent = message || '';
  }

  function getActiveTariffForDate(dateVal) {
    if (editingOriginalDate) {
      const orig = readings.find((r) => r.date === editingOriginalDate);
      if (orig && typeof orig.tariff === 'number') return orig.tariff;
    }
    const existing = readings.find((r) => r.date === dateVal);
    if (existing && typeof existing.tariff === 'number') return existing.tariff;
    return currentTariff;
  }

  function updatePreview() {
    syncDateDisplay();
    const dateVal = elInputDate.value;
    const rawStr = elInputReading.value.trim();

    if (!rawStr) {
      setFieldError(false, '');
      return;
    }

    const readingVal = parseInt(rawStr, 10);
    if (!Number.isFinite(readingVal) || readingVal < 0 || readingVal > MAX_READING) {
      setFieldError(true, 'Ievadiet skaitli no 0 līdz ' + MAX_READING + ' m³');
      return;
    }

    if (!isValidRealDate(dateVal, false)) {
      setFieldError(false, '');
      return;
    }

    const pool = getBaselineReadings();
    const sortedPrev = pool.filter((r) => r.date < dateVal);
    const sortedNext = pool.filter((r) => r.date > dateVal);
    const activeTariff = getActiveTariffForDate(dateVal);

    if (sortedPrev.length > 0) {
      const prev = sortedPrev[sortedPrev.length - 1];
      const diff = readingVal - prev.reading;
      if (diff < 0) {
        setFieldError(true, 'Mazāks par iepriekšējo rādījumu (' + prev.reading + ' m³)');
        return;
      }
      if (sortedNext.length > 0 && readingVal > sortedNext[0].reading) {
        setFieldError(true, 'Lielāks par nākamo fiksēto rādījumu (' + sortedNext[0].reading + ' m³)');
        return;
      }
      const cost = diff * activeTariff;
      setFieldError(false, 'Patēriņš: ' + diff + ' m³ × ' + activeTariff.toFixed(2) + ' € = ' + cost.toFixed(2) + ' €');
      return;
    }

    if (sortedNext.length > 0 && readingVal > sortedNext[0].reading) {
      setFieldError(true, 'Lielāks par nākamo fiksēto rādījumu (' + sortedNext[0].reading + ' m³)');
      return;
    }

    setFieldError(false, 'Pirmais rādījums: ' + readingVal + ' m³ (tarifs ' + activeTariff.toFixed(2) + ' €)');
  }

  function showPostSaveCard(savedDate, isUpdate) {
    const computed = getComputedReadings();
    const entry = computed.find((c) => c.date === savedDate);
    if (!entry) return;

    lastSavedValue = entry.reading;
    elSavedCardTitle.textContent = isUpdate
      ? ('Atjaunināts (' + formatDateLV(entry.date) + ')')
      : ('Saglabāts (' + formatDateLV(entry.date) + ')');
    elSavedMetricReading.textContent = entry.reading + ' m³';
    elSavedMetricUsage.textContent = entry.usage !== null ? (entry.usage + ' m³') : '—';
    elSavedMetricCost.textContent = entry.cost !== null ? (entry.cost.toFixed(2) + ' €') : '—';
    elBtnCopyReadingText.textContent = 'Kopēt rādījumu (' + entry.reading + ')';
    elSavedSummaryCard.hidden = false;
  }

  elBtnDismissSaved.addEventListener('click', () => {
    elSavedSummaryCard.hidden = true;
  });

  elBtnCopyReading.addEventListener('click', () => {
    if (lastSavedValue !== null) {
      copyTextToClipboard(lastSavedValue, 'Rādījums ' + lastSavedValue + ' nokopēts starpliktuvē');
    }
  });

  function closeAllSheets() {
    elSheetBackdrop.hidden = true;
    elEntrySheet.hidden = true;
    elReminderSheet.hidden = true;
    elMenuSheet.hidden = true;
    activeSheetEntry = null;
  }

  function openSheet(sheetEl) {
    elEntrySheet.hidden = true;
    elReminderSheet.hidden = true;
    elMenuSheet.hidden = true;
    elSheetBackdrop.hidden = false;
    sheetEl.hidden = false;
    haptic(8);
  }

  elSheetBackdrop.addEventListener('click', closeAllSheets);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!elDialogBackdrop.hidden) closeConfirmDialog();
      else closeAllSheets();
    }
  });

  function openEntrySheet(entry) {
    activeSheetEntry = entry;
    elSheetTitle.textContent = formatDateLV(entry.date) + ' • ' + entry.reading + ' m³';
    const usagePart = entry.usage !== null ? ('Patēriņš: ' + entry.usage + ' m³ • ') : '';
    elSheetSubtitle.textContent = usagePart + 'Tarifs: ' + entry.tariff.toFixed(2) + ' €';
    openSheet(elEntrySheet);
  }

  elBtnSheetCopy.addEventListener('click', () => {
    if (!activeSheetEntry) return;
    const val = activeSheetEntry.reading;
    closeAllSheets();
    copyTextToClipboard(val, 'Rādījums ' + val + ' nokopēts');
  });

  elBtnSheetEdit.addEventListener('click', () => {
    if (!activeSheetEntry) return;
    const entry = activeSheetEntry;
    closeAllSheets();
    enterEditMode(entry);
  });

  elBtnSheetDelete.addEventListener('click', () => {
    if (!activeSheetEntry) return;
    const backup = activeSheetEntry.raw;
    const delDate = activeSheetEntry.date;
    closeAllSheets();

    if (editingOriginalDate === delDate) {
      exitEditMode(true);
    }

    const idx = readings.findIndex((r) => r.date === delDate);
    if (idx === -1) return;
    readings.splice(idx, 1);
    saveReadings();
    renderAll();
    haptic(15);

    showSnackbar('Rādījums dzēsts', 'Atcelt', () => {
      readings.push({ ...backup });
      sortReadings();
      saveReadings();
      renderAll();
      showSnackbar('Rādījums atjaunots');
    });
  });

  elBtnNotify.addEventListener('click', () => {
    openSheet(elReminderSheet);
  });

  elBtnEnableBrowserNotif.addEventListener('click', () => {
    closeAllSheets();
    if (!('Notification' in window)) {
      showSnackbar('Šī pārlūkprogramma neatbalsta paziņojumus. Izmantojiet kalendāra opciju.');
      return;
    }
    if (Notification.permission === 'granted') {
      showSnackbar('Pārlūka paziņojumi jau ir ieslēgti');
      return;
    }
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') {
        setBellState(true);
        haptic(10);
        showSnackbar('Pārlūka paziņojumi ieslēgti');
      } else {
        showSnackbar('Atļauja paziņojumiem tika liegta.');
      }
    });
  });

  elBtnDownloadIcs.addEventListener('click', () => {
    closeAllSheets();
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Udens Uzskaite//LV',
      'BEGIN:VEVENT',
      'UID:udens-uzskaite-27@local',
      'DTSTART:' + y + m + '27T090000',
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=27',
      'SUMMARY:Nodot ūdens skaitītāja rādījumu',
      'DESCRIPTION:Fiksēt aukstā ūdens patēriņu (m3) lietotnē Ūdens Uzskaite.',
      'BEGIN:VALARM',
      'TRIGGER:-PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Nodot ūdens skaitītāja rādījumu',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
    triggerDownload(ics, 'text/calendar;charset=utf-8;', 'udens_atgadinajums_27.ics');
    showSnackbar('Kalendāra fails lejupielādēts');
  });

  elBtnMenu.addEventListener('click', () => {
    ensurePersistentStorage();
    openSheet(elMenuSheet);
  });

  function triggerDownload(content, mimeType, filename) {
    const safeFilename = String(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFilename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  elBtnExportJson.addEventListener('click', () => {
    closeAllSheets();
    const payload = {
      app: 'udens-uzskaite',
      version: 3,
      exportedAt: getTodayIso(),
      currentTariff,
      readings
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;',
      'udens_dubljums_' + getTodayIso() + '.json'
    );
    showSnackbar('Dublējums (.json) saglabāts');
  });

  elBtnImportJson.addEventListener('click', () => {
    closeAllSheets();
    elFileImportInput.value = '';
    elFileImportInput.click();
  });

  // Hardened JSON Import: file size cap, record cap, real date & monotonic check, confirmation dialog + Undo
  elFileImportInput.addEventListener('change', () => {
    const file = elFileImportInput.files && elFileImportInput.files[0];
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      showSnackbar('Fails ir pārāk liels (maks. 256 KB).');
      return;
    }

    const nameLower = (file.name || '').toLowerCase();
    if (!nameLower.endsWith('.json') && file.type && file.type !== 'application/json' && file.type !== 'text/plain') {
      showSnackbar('Lūdzu, izvēlieties derīgu .json dublējuma failu.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      showSnackbar('Neizdevās nolasīt failu.');
    };
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        if (text.length > MAX_IMPORT_BYTES) {
          showSnackbar('Faila saturs pārsniedz atļauto apjomu.');
          return;
        }
        const parsed = JSON.parse(text);
        const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.readings) ? parsed.readings : null);

        if (!Array.isArray(arr)) {
          showSnackbar('Neatpazīta dublējuma faila struktūra.');
          return;
        }
        if (arr.length > MAX_IMPORT_RECORDS) {
          showSnackbar('Failā ir pārāk daudz ierakstu (maks. ' + MAX_IMPORT_RECORDS + ').');
          return;
        }

        const result = sanitizeReadingsArray(arr, true);
        if (result && result.error === 'decreasing_readings') {
          showSnackbar('Kļūda failā: skaitītāja rādījumi nav augošā secībā.');
          return;
        }
        if (!Array.isArray(result) || result.length === 0) {
          showSnackbar('Failā netika atrasti derīgi rādījumi.');
          return;
        }

        const importedTariff = (
          parsed &&
          !Array.isArray(parsed) &&
          typeof parsed.currentTariff === 'number' &&
          Number.isFinite(parsed.currentTariff) &&
          parsed.currentTariff >= 0 &&
          parsed.currentTariff <= MAX_TARIFF
        ) ? Math.round(parsed.currentTariff * 10000) / 10000 : null;

        const firstDate = formatDateLV(result[0].date);
        const lastDate = formatDateLV(result[result.length - 1].date);

        openConfirmDialog(
          'Atjaunot no dublējuma?',
          'Failā atrasti ' + result.length + ' derīgi rādījumi (' + firstDate + ' – ' + lastDate + '). Pašreizējie dati ierīcē tiks aizstāti.',
          'Atjaunot',
          () => {
            const prevReadingsBackup = readings.map((r) => ({ ...r }));
            const prevTariffBackup = currentTariff;

            if (importedTariff !== null) {
              currentTariff = importedTariff;
              saveTariff();
            }
            readings = result;
            sortReadings();
            saveReadings();
            exitEditMode(true);
            elSavedSummaryCard.hidden = true;
            chartWindowEndOffset = 0;
            renderAll();
            haptic(12);

            showSnackbar('Atjaunoti ' + readings.length + ' rādījumi', 'Atcelt', () => {
              readings = prevReadingsBackup;
              currentTariff = prevTariffBackup;
              sortReadings();
              saveReadings();
              saveTariff();
              renderAll();
              showSnackbar('Atjaunošana atcelta');
            });
          }
        );
      } catch (err) {
        showSnackbar('Neizdevās nolasīt JSON failu.');
      }
    };
    reader.readAsText(file);
  });

  elBtnExportCsv.addEventListener('click', () => {
    closeAllSheets();
    const computed = getComputedReadings();
    const header = 'Datums;Rādījums (m3);Patēriņš (m3);Tarifs (EUR);Summa (EUR)';
    const rows = computed.map((c) => [
      sanitizeCsvCell(formatDateLV(c.date)),
      sanitizeCsvCell(c.reading),
      sanitizeCsvCell(c.usage !== null ? c.usage : ''),
      sanitizeCsvCell(c.tariff.toFixed(2).replace('.', ',')),
      sanitizeCsvCell(c.cost !== null ? c.cost.toFixed(2).replace('.', ',') : '')
    ].join(';'));
    const csvContent = '\uFEFF' + [header].concat(rows).join('\r\n');
    triggerDownload(csvContent, 'text/csv;charset=utf-8;', 'udens_uzskaite_' + getTodayIso() + '.csv');
    showSnackbar('CSV tabula lejupielādēta');
  });

  elBtnClearAllData.addEventListener('click', () => {
    closeAllSheets();
    openConfirmDialog(
      'Notīrīt visus datus?',
      'Visi saglabātie skaitītāja rādījumi tiks dzēsti no šīs ierīces.',
      'Dzēst visu',
      () => {
        const backup = readings.map((r) => ({ ...r }));
        readings = [];
        saveReadings();
        exitEditMode(true);
        elSavedSummaryCard.hidden = true;
        renderAll();
        haptic(15);
        showSnackbar('Visi dati notīrīti', 'Atcelt', () => {
          readings = backup;
          sortReadings();
          saveReadings();
          renderAll();
          showSnackbar('Dati atjaunoti');
        });
      }
    );
  });

  function renderList(computed) {
    elInputTariff.value = currentTariff.toFixed(2);

    const pool = getBaselineReadings();
    if (pool.length === 0) {
      elEntryLastReading.textContent = 'Nav datu';
      elEntryLastDate.textContent = '—';
    } else {
      const last = pool[pool.length - 1];
      elEntryLastReading.textContent = last.reading + ' m³';
      elEntryLastDate.textContent = formatDateLV(last.date);
    }

    while (elHistoryList.firstChild) {
      elHistoryList.removeChild(elHistoryList.firstChild);
    }
    if (computed.length === 0) {
      elEmptyState.hidden = false;
      return;
    }
    elEmptyState.hidden = true;

    computed.slice().reverse().forEach((item) => {
      const li = document.createElement('li');
      li.className = 'm3-list-item';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm3-list-btn';
      btn.setAttribute('aria-label', formatDateLV(item.date) + ', rādījums ' + item.reading + ' kubikmetri. Pieskarieties darbībām.');
      btn.addEventListener('click', () => openEntrySheet(item));

      const content = document.createElement('div');
      content.className = 'list-item-content';

      const headline = document.createElement('span');
      headline.className = 'list-headline';
      headline.textContent = formatDateLV(item.date);

      const supporting = document.createElement('span');
      supporting.className = 'list-supporting';
      supporting.textContent = 'Rād: ' + item.reading + ' • Tarifs: ' + item.tariff.toFixed(2) + ' €';

      content.appendChild(headline);
      content.appendChild(supporting);

      const trailing = document.createElement('div');
      trailing.className = 'list-trailing';

      const usageEl = document.createElement('span');
      usageEl.className = 'list-usage';
      usageEl.textContent = item.usage !== null ? item.usage + ' m³' : '—';

      const costEl = document.createElement('span');
      costEl.className = 'list-cost';
      costEl.textContent = item.cost !== null ? item.cost.toFixed(2) + ' €' : '—';

      trailing.appendChild(usageEl);
      trailing.appendChild(costEl);

      btn.appendChild(content);
      btn.appendChild(trailing);
      li.appendChild(btn);
      elHistoryList.appendChild(li);
    });
  }

  function setChartRange(mode) {
    chartRangeMode = mode;
    chartWindowEndOffset = 0;
    selectedBarIndex = -1;
    const is12 = mode === '12';
    elBtnRange12.classList.toggle('active', is12);
    elBtnRange12.setAttribute('aria-pressed', String(is12));
    elBtnRangeAll.classList.toggle('active', !is12);
    elBtnRangeAll.setAttribute('aria-pressed', String(!is12));
    haptic(6);
    renderChart(getComputedReadings());
  }

  elBtnRange12.addEventListener('click', () => setChartRange('12'));
  elBtnRangeAll.addEventListener('click', () => setChartRange('all'));

  elBtnChartPrev.addEventListener('click', () => {
    chartWindowEndOffset += 6;
    selectedBarIndex = -1;
    haptic(6);
    renderChart(getComputedReadings());
  });

  elBtnChartNext.addEventListener('click', () => {
    chartWindowEndOffset = Math.max(0, chartWindowEndOffset - 6);
    selectedBarIndex = -1;
    haptic(6);
    renderChart(getComputedReadings());
  });

  function fillRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  function renderChart(computed) {
    if (elPanelOverview.hidden) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = elCanvas.parentElement.getBoundingClientRect();
    const width = Math.max(240, rect.width);
    const height = 230;

    elCanvas.width = width * dpr;
    elCanvas.height = height * dpr;

    const ctx = elCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const styles = getComputedStyle(document.documentElement);
    const colorPrimary = styles.getPropertyValue('--md-sys-color-primary').trim() || '#006494';
    const colorSecondary = styles.getPropertyValue('--md-sys-color-secondary-container').trim() || '#d3e5f5';
    const colorText = styles.getPropertyValue('--md-sys-color-on-surface').trim() || '#191c20';
    const colorMuted = styles.getPropertyValue('--md-sys-color-on-surface-variant').trim() || '#41474d';
    const colorGrid = styles.getPropertyValue('--md-sys-color-outline-variant').trim() || '#c1c7ce';
    const colorInvBg = styles.getPropertyValue('--md-sys-color-inverse-surface').trim() || '#2e3135';
    const colorInvText = styles.getPropertyValue('--md-sys-color-inverse-on-surface').trim() || '#f0f0f4';
    const fontStack = styles.getPropertyValue('--md-sys-typescale-font').trim() || 'system-ui, sans-serif';

    chartBars = [];
    const allValid = computed.filter((c) => c.usage !== null && c.usage >= 0);

    if (chartRangeMode === '12' && allValid.length > 12) {
      const maxOffset = allValid.length - 12;
      if (chartWindowEndOffset > maxOffset) chartWindowEndOffset = maxOffset;
      elChartPager.hidden = false;
      elBtnChartPrev.disabled = chartWindowEndOffset >= maxOffset;
      elBtnChartNext.disabled = chartWindowEndOffset <= 0;
    } else {
      chartWindowEndOffset = 0;
      elChartPager.hidden = true;
    }

    let dataPoints = allValid;
    if (chartRangeMode === '12' && allValid.length > 12) {
      const endIdx = allValid.length - chartWindowEndOffset;
      const startIdx = Math.max(0, endIdx - 12);
      dataPoints = allValid.slice(startIdx, endIdx);
    }

    if (dataPoints.length === 0) {
      ctx.fillStyle = colorMuted;
      ctx.font = '14px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.fillText('Pievienojiet rādījumus, lai redzētu grafiku.', width / 2, height / 2);
      return;
    }

    const padTop = 38;
    const padRight = 10;
    const padBottom = 34;
    const padLeft = 28;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxVal = Math.max(...dataPoints.map((d) => d.usage), 1);
    const yMax = Math.ceil(maxVal * 1.2);

    ctx.strokeStyle = colorGrid;
    ctx.lineWidth = 1;
    ctx.fillStyle = colorMuted;
    ctx.font = '12px ' + fontStack;
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const val = Math.round((yMax / 4) * i);
      const y = padTop + chartH - (val / yMax) * chartH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(String(val), padLeft - 6, y + 4);
    }

    const count = dataPoints.length;
    const gap = Math.max(3, Math.min(18, (chartW / count) * 0.22));
    const barW = Math.max(4, (chartW - gap * (count + 1)) / count);
    const labelStep = Math.max(1, Math.ceil((count * 38) / chartW));
    const showTopValues = count <= 16;

    dataPoints.forEach((d, i) => {
      const x = padLeft + gap + i * (barW + gap);
      const barH = Math.max(2, (d.usage / yMax) * chartH);
      const y = padTop + chartH - barH;
      const r = Math.min(8, barW / 2, barH);

      chartBars.push({ index: i, x, y, w: barW, h: barH, data: d });

      ctx.fillStyle = (selectedBarIndex !== -1 && selectedBarIndex !== i) ? colorSecondary : colorPrimary;
      ctx.beginPath();
      ctx.moveTo(x, y + barH);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.lineTo(x + barW - r, y);
      ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
      ctx.lineTo(x + barW, y + barH);
      ctx.closePath();
      ctx.fill();

      if (showTopValues) {
        ctx.fillStyle = colorText;
        ctx.font = '500 11px ' + fontStack;
        ctx.textAlign = 'center';
        ctx.fillText(String(d.usage), x + barW / 2, y - 6);
      }

      if (i % labelStep === 0 || i === count - 1) {
        ctx.fillStyle = colorMuted;
        ctx.font = '11px ' + fontStack;
        ctx.textAlign = 'center';
        ctx.fillText(formatMonthShort(d.date), x + barW / 2, height - 12);
      }
    });

    if (selectedBarIndex >= 0 && selectedBarIndex < chartBars.length) {
      const b = chartBars[selectedBarIndex];
      const d = b.data;
      const line1 = formatDateLV(d.date) + ' (rād. ' + d.reading + ')';
      const line2 = d.usage + ' m³ × ' + d.tariff.toFixed(2) + ' € = ' + (d.cost !== null ? d.cost.toFixed(2) : '—') + ' €';

      ctx.font = '500 12px ' + fontStack;
      const tw = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 20;
      const th = 40;
      let tx = b.x + b.w / 2 - tw / 2;
      tx = Math.max(4, Math.min(width - tw - 4, tx));
      const ty = Math.max(2, b.y - th - (showTopValues ? 18 : 6));

      ctx.fillStyle = colorInvBg;
      fillRoundRect(ctx, tx, ty, tw, th, 8);

      ctx.fillStyle = colorInvText;
      ctx.textAlign = 'left';
      ctx.font = '400 11px ' + fontStack;
      ctx.fillText(line1, tx + 10, ty + 16);
      ctx.font = '500 12px ' + fontStack;
      ctx.fillText(line2, tx + 10, ty + 32);
    }
  }

  elCanvas.addEventListener('click', (e) => {
    const rect = elCanvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const hit = chartBars.find((b) => cx >= b.x - 4 && cx <= b.x + b.w + 4);
    if (!hit || selectedBarIndex === hit.index) {
      selectedBarIndex = -1;
    } else {
      selectedBarIndex = hit.index;
      haptic(6);
    }
    renderChart(getComputedReadings());
  });

  function checkReminder() {
    if (editingOriginalDate) {
      elDueChip.classList.remove('visible');
      return;
    }
    const now = new Date();
    const yearMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    const hasThisMonth = readings.some((r) => r.date.startsWith(yearMonth));

    if (!hasThisMonth && now.getDate() >= 25) {
      elDueChip.classList.add('visible');
      elDueChipText.textContent = now.getDate() === 27
        ? 'Šodien ir 27. datums — nododiet rādījumu'
        : 'Termiņš: 27. dat. (vēl nav nodots)';

      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const notifKey = 'udens_notif_' + yearMonth + '_' + now.getDate();
          if (!sessionStorage.getItem(notifKey)) {
            new Notification('Ūdens Uzskaite', { body: elDueChipText.textContent });
            sessionStorage.setItem(notifKey, '1');
          }
        } catch (err) {}
      }
    } else {
      elDueChip.classList.remove('visible');
    }
  }

  function renderAll() {
    elInputDate.max = getTodayIso();
    const computed = getComputedReadings();
    renderList(computed);
    renderChart(computed);
    checkReminder();
    updatePreview();
  }

  function commitReading(dateVal, readingVal) {
    let isUpdate = false;

    if (editingOriginalDate) {
      const origIdx = readings.findIndex((r) => r.date === editingOriginalDate);
      const preservedTariff = (origIdx !== -1 && typeof readings[origIdx].tariff === 'number')
        ? readings[origIdx].tariff
        : currentTariff;
      const preservedInitial = (origIdx !== -1 && typeof readings[origIdx].initialUsage === 'number')
        ? readings[origIdx].initialUsage
        : undefined;

      readings = readings.filter((r) => r.date !== editingOriginalDate && r.date !== dateVal);
      const updatedEntry = { date: dateVal, reading: readingVal, tariff: preservedTariff };
      if (preservedInitial !== undefined) updatedEntry.initialUsage = preservedInitial;
      readings.push(updatedEntry);
      isUpdate = true;
      editingOriginalDate = null;
      elEditBanner.hidden = true;
      elBtnSubmitReading.textContent = 'Saglabāt rādījumu';
    } else {
      const existingIdx = readings.findIndex((r) => r.date === dateVal);
      if (existingIdx !== -1) {
        readings[existingIdx].reading = readingVal;
        isUpdate = true;
      } else {
        readings.push({ date: dateVal, reading: readingVal, tariff: currentTariff });
      }
    }

    haptic(12);
    sortReadings();
    saveReadings();
    elInputReading.value = '';
    elInputReading.blur();
    chartWindowEndOffset = 0;
    renderAll();
    showPostSaveCard(dateVal, isUpdate);
  }

  function checkUnusualUsageAndCommit(dateVal, readingVal) {
    const pool = getBaselineReadings();
    const sortedPrev = pool.filter((r) => r.date < dateVal);
    if (sortedPrev.length > 0) {
      const prev = sortedPrev[sortedPrev.length - 1];
      const diff = readingVal - prev.reading;
      const activeTariff = getActiveTariffForDate(dateVal);

      const computed = getComputedReadings().filter((c) => c.usage !== null && c.usage > 0);
      const avg = computed.length >= 3
        ? computed.reduce((s, c) => s + c.usage, 0) / computed.length
        : 7;
      const dynamicLimit = Math.max(HIGH_USAGE_THRESHOLD, Math.round(avg * 3.5));

      if (diff === 0) {
        openConfirmDialog(
          'Patēriņš ir 0 m³',
          'Rādījums (' + readingVal + ' m³) nav mainījies kopš ' + formatDateLV(prev.date) + '. Vai tiešām saglabāt?',
          'Saglabāt',
          () => commitReading(dateVal, readingVal)
        );
        return;
      }

      if (diff > dynamicLimit) {
        openConfirmDialog(
          'Neparasti liels patēriņš',
          'Aprēķinātais patēriņš ir ' + diff + ' m³ (' + (diff * activeTariff).toFixed(2) + ' €). Pārliecinieties, vai rādījums ' + readingVal + ' nav ievadīts ar kļūdu.',
          'Saglabāt ' + readingVal,
          () => commitReading(dateVal, readingVal)
        );
        return;
      }
    }

    commitReading(dateVal, readingVal);
  }

  elForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const dateVal = elInputDate.value;
    const readingVal = parseInt(elInputReading.value, 10);

    if (!isValidRealDate(dateVal, false)) {
      showSnackbar('Lūdzu, norādiet derīgu datumu (ne nākotnē un ne senāk par ' + MIN_VALID_YEAR + '. gadu).');
      return;
    }
    if (!Number.isFinite(readingVal) || readingVal < 0 || readingVal > MAX_READING) {
      setFieldError(true, 'Ievadiet skaitli no 0 līdz ' + MAX_READING + ' m³');
      elInputReading.focus();
      return;
    }

    const pool = getBaselineReadings();
    const sortedPrev = pool.filter((r) => r.date < dateVal);
    const sortedNext = pool.filter((r) => r.date > dateVal);

    if (sortedPrev.length > 0 && readingVal < sortedPrev[sortedPrev.length - 1].reading) {
      setFieldError(true, 'Mazāks par iepriekšējo rādījumu (' + sortedPrev[sortedPrev.length - 1].reading + ' m³)');
      elInputReading.focus();
      return;
    }

    if (sortedNext.length > 0 && readingVal > sortedNext[0].reading) {
      setFieldError(true, 'Lielāks par nākamo fiksēto rādījumu (' + sortedNext[0].reading + ' m³)');
      elInputReading.focus();
      return;
    }

    const collision = pool.find((r) => r.date === dateVal);
    if (collision) {
      openConfirmDialog(
        'Šajā datumā jau ir ieraksts',
        'Datumā ' + formatDateLV(dateVal) + ' jau ir saglabāts rādījums ' + collision.reading + ' m³. Vai aizstāt to ar ' + readingVal + ' m³?',
        'Aizstāt',
        () => checkUnusualUsageAndCommit(dateVal, readingVal)
      );
      return;
    }

    checkUnusualUsageAndCommit(dateVal, readingVal);
  });

  elInputDate.addEventListener('input', updatePreview);
  elInputDate.addEventListener('change', updatePreview);
  elInputReading.addEventListener('input', updatePreview);

  elBtnSaveTariff.addEventListener('click', () => {
    const val = parseFloat(elInputTariff.value);
    if (!Number.isFinite(val) || val < 0 || val > MAX_TARIFF) {
      showSnackbar('Lūdzu, ievadiet derīgu tarifu (0–' + MAX_TARIFF + ' €).');
      return;
    }
    currentTariff = Math.round(val * 10000) / 10000;
    saveTariff();
    elInputTariff.blur();
    haptic(10);
    renderAll();
    showSnackbar('Jaunais tarifs ' + currentTariff.toFixed(2) + ' € saglabāts');
  });

  window.addEventListener('resize', () => renderChart(getComputedReadings()));

  const todayIso = getTodayIso();
  elInputDate.min = MIN_VALID_YEAR + '-01-01';
  elInputDate.max = todayIso;
  elInputDate.value = todayIso;
  syncDateDisplay();

  if ('Notification' in window && Notification.permission === 'granted') {
    setBellState(true);
  }

  ensurePersistentStorage();
  setupKeyboardHandling();
  setupServiceWorker();
  loadData();
  renderAll();
})();
