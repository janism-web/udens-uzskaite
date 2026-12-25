(function () {
  'use strict';

  const STORAGE_KEY = 'udens_uzskaite_readings_v2';
  const TARIFF_KEY = 'udens_uzskaite_tariff_v1';
  const DEFAULT_TARIFF = 3.24;
  const MAX_READING = 999999;
  const MAX_TARIFF = 1000;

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
  let snackbarTimer = null;
  let undoCallback = null;
  let chartBars = [];
  let selectedBarIndex = -1;
  let activeSheetEntry = null;

  const elTopAppBar = document.getElementById('topAppBar');
  const elNavEntryBtn = document.getElementById('navEntryBtn');
  const elNavOverviewBtn = document.getElementById('navOverviewBtn');
  const elPanelEntry = document.getElementById('panelEntry');
  const elPanelOverview = document.getElementById('panelOverview');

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

  const elHistoryList = document.getElementById('historyList');
  const elEmptyState = document.getElementById('emptyState');
  const elInputTariff = document.getElementById('inputTariff');
  const elBtnSaveTariff = document.getElementById('btnSaveTariff');
  const elBtnNotify = document.getElementById('btnNotify');
  const elIconBell = document.getElementById('iconBell');
  const elCanvas = document.getElementById('consumptionChart');

  const elSheetBackdrop = document.getElementById('sheetBackdrop');
  const elEntrySheet = document.getElementById('entrySheet');
  const elSheetTitle = document.getElementById('sheetTitle');
  const elSheetSubtitle = document.getElementById('sheetSubtitle');
  const elBtnSheetEdit = document.getElementById('btnSheetEdit');
  const elBtnSheetDelete = document.getElementById('btnSheetDelete');

  const elSnackbar = document.getElementById('snackbar');
  const elSnackbarText = document.getElementById('snackbarText');
  const elSnackbarAction = document.getElementById('snackbarAction');

  function haptic(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms || 10);
    } catch (err) {}
  }

  // Dynamic M3 Top App Bar scroll tonal elevation
  window.addEventListener('scroll', () => {
    elTopAppBar.classList.toggle('scrolled', window.scrollY > 4);
  }, { passive: true });

  // Hide Bottom Navigation Bar when mobile virtual keyboard opens
  function setupKeyboardHandling() {
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (!isTouch) return;

    document.addEventListener('focusin', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type !== 'date') {
        document.body.classList.add('keyboard-open');
      }
    });

    document.addEventListener('focusout', () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!active || active.tagName !== 'INPUT' || active.type === 'date') {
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
    elBtnNotify.setAttribute(
      'aria-label',
      enabled ? 'Atgādinājuma paziņojumi ieslēgti' : 'Ieslēgt atgādinājuma paziņojumus'
    );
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
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          readings = parsed
            .filter((item) =>
              item &&
              typeof item.date === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
              typeof item.reading === 'number' &&
              Number.isFinite(item.reading) &&
              item.reading >= 0 &&
              item.reading <= MAX_READING
            )
            .map((item) => {
              const clean = {
                date: item.date,
                reading: Math.round(item.reading),
                tariff: (typeof item.tariff === 'number' && Number.isFinite(item.tariff) && item.tariff >= 0 && item.tariff <= MAX_TARIFF)
                  ? item.tariff
                  : currentTariff
              };
              if (typeof item.initialUsage === 'number' && Number.isFinite(item.initialUsage) && item.initialUsage >= 0 && item.initialUsage <= MAX_READING) {
                clean.initialUsage = Math.round(item.initialUsage);
              }
              return clean;
            });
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

  // Open native picker smoothly when clicking date wrapper
  elDateFieldWrap.addEventListener('click', (e) => {
    if (e.target !== elInputDate && typeof elInputDate.showPicker === 'function') {
      try {
        elInputDate.showPicker();
      } catch (err) {}
    }
  });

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
    }, actionLabel ? 4800 : 2800);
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

    if (!dateVal) {
      setFieldError(false, '');
      return;
    }

    const sortedPrev = readings.filter((r) => r.date < dateVal);
    if (sortedPrev.length === 0) {
      setFieldError(false, 'Pirmais rādījums: ' + readingVal + ' m³ (tarifs ' + currentTariff.toFixed(2) + ' €)');
      return;
    }

    const last = sortedPrev[sortedPrev.length - 1];
    const diff = readingVal - last.reading;
    if (diff < 0) {
      setFieldError(true, 'Mazāks par iepriekšējo rādījumu (' + last.reading + ' m³)');
      return;
    }

    const existing = readings.find((r) => r.date === dateVal);
    const activeTariff = existing && typeof existing.tariff === 'number' ? existing.tariff : currentTariff;
    const cost = diff * activeTariff;
    setFieldError(false, 'Patēriņš: ' + diff + ' m³ × ' + activeTariff.toFixed(2) + ' € = ' + cost.toFixed(2) + ' €');
  }

  // Modal Bottom Sheet logic for History items
  function openEntrySheet(entry) {
    activeSheetEntry = entry;
    elSheetTitle.textContent = formatDateLV(entry.date) + ' • ' + entry.reading + ' m³';
    const usagePart = entry.usage !== null ? ('Patēriņš: ' + entry.usage + ' m³ • ') : '';
    elSheetSubtitle.textContent = usagePart + 'Tarifs: ' + entry.tariff.toFixed(2) + ' €';
    elSheetBackdrop.hidden = false;
    elEntrySheet.hidden = false;
    haptic(8);
  }

  function closeEntrySheet() {
    elSheetBackdrop.hidden = true;
    elEntrySheet.hidden = true;
    activeSheetEntry = null;
  }

  elSheetBackdrop.addEventListener('click', closeEntrySheet);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !elEntrySheet.hidden) closeEntrySheet();
  });

  elBtnSheetEdit.addEventListener('click', () => {
    if (!activeSheetEntry) return;
    const entry = activeSheetEntry;
    closeEntrySheet();
    switchView('entry');
    elInputDate.value = entry.date;
    elInputReading.value = String(entry.reading);
    updatePreview();
    elInputReading.focus();
  });

  elBtnSheetDelete.addEventListener('click', () => {
    if (!activeSheetEntry) return;
    const backup = activeSheetEntry.raw;
    const delDate = activeSheetEntry.date;
    closeEntrySheet();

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

  function renderList(computed) {
    elInputTariff.value = currentTariff.toFixed(2);

    if (computed.length === 0) {
      elEntryLastReading.textContent = 'Nav datu';
      elEntryLastDate.textContent = '—';
    } else {
      const last = computed[computed.length - 1];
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

  // Draw rounded rect helper on Canvas (zero inline styles needed for tooltip!)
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

    chartBars = [];
    const dataPoints = computed.filter((c) => c.usage !== null && c.usage >= 0);
    if (dataPoints.length === 0) {
      ctx.fillStyle = colorMuted;
      ctx.font = '14px Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Pievienojiet rādījumus, lai redzētu grafiku.', width / 2, height / 2);
      return;
    }

    const padTop = 36;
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
    ctx.font = '12px Roboto, sans-serif';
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

    const gap = Math.max(6, Math.min(18, chartW / dataPoints.length * 0.25));
    const barW = Math.max(12, (chartW - gap * (dataPoints.length + 1)) / dataPoints.length);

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

      ctx.fillStyle = colorText;
      ctx.font = '500 12px Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(d.usage), x + barW / 2, y - 6);

      ctx.fillStyle = colorMuted;
      ctx.font = '11px Roboto, sans-serif';
      ctx.fillText(formatMonthShort(d.date), x + barW / 2, height - 12);
    });

    // Render crisp M3 canvas tooltip if a bar is tapped
    if (selectedBarIndex >= 0 && selectedBarIndex < chartBars.length) {
      const b = chartBars[selectedBarIndex];
      const d = b.data;
      const line1 = formatDateLV(d.date);
      const line2 = d.usage + ' m³ × ' + d.tariff.toFixed(2) + ' € = ' + (d.cost !== null ? d.cost.toFixed(2) : '—') + ' €';

      ctx.font = '500 12px Roboto, sans-serif';
      const tw = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 20;
      const th = 40;
      let tx = b.x + b.w / 2 - tw / 2;
      tx = Math.max(4, Math.min(width - tw - 4, tx));
      const ty = Math.max(2, b.y - th - 18);

      ctx.fillStyle = colorInvBg;
      fillRoundRect(ctx, tx, ty, tw, th, 8);

      ctx.fillStyle = colorInvText;
      ctx.textAlign = 'left';
      ctx.font = '400 11px Roboto, sans-serif';
      ctx.fillText(line1, tx + 10, ty + 16);
      ctx.font = '500 12px Roboto, sans-serif';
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
    const computed = getComputedReadings();
    renderList(computed);
    renderChart(computed);
    checkReminder();
    updatePreview();
  }

  elForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const dateVal = elInputDate.value;
    const readingVal = parseInt(elInputReading.value, 10);

    if (!dateVal || !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      showSnackbar('Lūdzu, norādiet derīgu datumu.');
      return;
    }
    if (!Number.isFinite(readingVal) || readingVal < 0 || readingVal > MAX_READING) {
      setFieldError(true, 'Ievadiet skaitli no 0 līdz ' + MAX_READING + ' m³');
      elInputReading.focus();
      return;
    }

    const sortedPrev = readings.filter((r) => r.date < dateVal);
    if (sortedPrev.length > 0) {
      const last = sortedPrev[sortedPrev.length - 1];
      if (readingVal < last.reading) {
        setFieldError(true, 'Mazāks par iepriekšējo rādījumu (' + last.reading + ' m³)');
        elInputReading.focus();
        return;
      }
    }

    const existingIdx = readings.findIndex((r) => r.date === dateVal);
    if (existingIdx !== -1) {
      readings[existingIdx].reading = readingVal;
      showSnackbar('Rādījums par ' + formatDateLV(dateVal) + ' atjaunināts');
    } else {
      readings.push({ date: dateVal, reading: readingVal, tariff: currentTariff });
      showSnackbar('Rādījums saglabāts');
    }

    haptic(12);
    sortReadings();
    saveReadings();
    elInputReading.value = '';
    elInputReading.blur();
    renderAll();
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
    currentTariff = val;
    saveTariff();
    haptic(10);
    renderAll();
    showSnackbar('Jaunais tarifs ' + currentTariff.toFixed(2) + ' € saglabāts');
  });

  elBtnNotify.addEventListener('click', () => {
    if (!('Notification' in window)) {
      showSnackbar('Pārlūkprogramma neatbalsta paziņojumus.');
      return;
    }
    if (Notification.permission === 'granted') {
      showSnackbar('Paziņojumi jau ir ieslēgti');
      return;
    }
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') {
        setBellState(true);
        haptic(10);
        showSnackbar('Paziņojumi ieslēgti');
      } else {
        showSnackbar('Atļauja paziņojumiem tika liegta.');
      }
    });
  });

  window.addEventListener('resize', () => renderChart(getComputedReadings()));

  const today = new Date();
  elInputDate.value = today.getFullYear() + '-' +
    String(today.getMonth() + 1).padStart(2, '0') + '-' +
    String(today.getDate()).padStart(2, '0');
  syncDateDisplay();

  if ('Notification' in window && Notification.permission === 'granted') {
    setBellState(true);
  }

  setupKeyboardHandling();
  setupServiceWorker();
  loadData();
  renderAll();
})();
