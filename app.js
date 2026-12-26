var sb = window.sb || null;
var currentUser = null;
var rawTrades = [];
var isDemo = false;
var viewDate = new Date();
var activeDrawerTrade = null;
var isEditDash = false;
var draggedWidgetId = null;
var ffEventsCache = [];
var clockInterval = null;

var cumChartInst = null;
var radarChartInst = null;
var dailyBarChartInst = null;
var gaugeWinInst = null;
var gaugePfInst = null;

const WIDGET_CATALOG = [
  { id: 'kpi_pnl', title: 'Net P&L', desc: 'Чистый финансовый результат за период', defaultSpan: 'span-2' },
  { id: 'kpi_winrate', title: 'Trade Win %', desc: 'Процент прибыльных сделок и счётчик W/BE/L', defaultSpan: 'span-2' },
  { id: 'kpi_avg', title: 'Avg Win / Loss', desc: 'Соотношение средней прибыли к среднему убытку', defaultSpan: 'span-3' },
  { id: 'kpi_pf', title: 'Profit Factor', desc: 'Фактор прибыли с круговым индикатором', defaultSpan: 'span-2' },
  { id: 'kpi_streak', title: 'Current Streak', desc: 'Текущая серия прибыльных дней и сделок', defaultSpan: 'span-3' },
  { id: 'chart_cum', title: 'Daily Net Cumulative P&L', desc: 'График кривой доходности депозита', defaultSpan: 'span-4' },
  { id: 'cal_main', title: 'Календарь доходности', desc: 'Сетка дней с P&L, неделями и кликом по дню', defaultSpan: 'span-8' },
  { id: 'chart_radar', title: 'Zella Score', desc: 'Радар эффективности по 5 метрикам', defaultSpan: 'span-4' },
  { id: 'table_recent', title: 'Recent Trades', desc: 'Последние сделки с быстрым переходом в карточку', defaultSpan: 'span-4' },
  { id: 'chart_daily', title: 'Net Daily P&L', desc: 'Столбчатый график прибыли и убытков по дням', defaultSpan: 'span-4' },
  { id: 'extra_sessions', title: 'Статистика по сессиям', desc: 'Прибыль и Win Rate по Asia, London и New York', defaultSpan: 'span-6' },
  { id: 'extra_setups', title: 'Топ сетапов', desc: 'Рейтинг торговых моделей по чистой прибыли', defaultSpan: 'span-6' },
  { id: 'extra_bestworst', title: 'Лучший / Худший трейд', desc: 'Максимальный профит, максимальный убыток и средний R:R', defaultSpan: 'span-4' }
];

const DEFAULT_LAYOUT = [
  { id: 'kpi_pnl', span: 'span-2' },
  { id: 'kpi_winrate', span: 'span-2' },
  { id: 'kpi_avg', span: 'span-3' },
  { id: 'kpi_pf', span: 'span-2' },
  { id: 'kpi_streak', span: 'span-3' },
  { id: 'chart_cum', span: 'span-4' },
  { id: 'cal_main', span: 'span-8' },
  { id: 'chart_radar', span: 'span-4' },
  { id: 'table_recent', span: 'span-4' },
  { id: 'chart_daily', span: 'span-4' }
];

const SPAN_STEPS = ['span-2', 'span-3', 'span-4', 'span-6', 'span-8', 'span-12'];

function getProfileData() {
  const saved = localStorage.getItem('ice_user_profile');
  if (saved) {
    try { return JSON.parse(saved); } catch (e) {}
  }
  const emailName = currentUser && currentUser.email ? currentUser.email.split('@')[0] : 'Ice';
  return { fullName: emailName, handle: 'ice', customHandle: false };
}

function getInitials(name) {
  const parts = (name || 'IC').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name || 'IC').slice(0, 2).toUpperCase();
}

function renderUserProfile() {
  const p = getProfileData();
  const initials = getInitials(p.fullName);
  const handleStr = '@' + p.handle.replace(/^@+/, '');

  [
    ['sbAvatar', initials],
    ['ppAvatar', initials],
    ['sbUserName', p.fullName],
    ['ppUserName', p.fullName],
    ['sbUserHandle', handleStr],
    ['ppUserHandle', handleStr]
  ].forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });

  const banner = document.getElementById('ppHandleBanner');
  const desc = document.getElementById('ppHandleDesc');
  if (banner) banner.style.display = p.customHandle ? 'none' : 'flex';
  if (desc) desc.textContent = "You're " + handleStr + " for now. Pick the handle people use to find and mention you.";
}

function toggleProfileMenu(e) {
  if (e) e.stopPropagation();
  const pop = document.getElementById('profilePopover');
  if (pop) pop.classList.toggle('open');
}

function closeProfileMenu() {
  const pop = document.getElementById('profilePopover');
  if (pop) pop.classList.remove('open');
}

document.addEventListener('click', function(e) {
  const pop = document.getElementById('profilePopover');
  if (pop && pop.classList.contains('open') && !pop.contains(e.target)) {
    pop.classList.remove('open');
  }
});

function openProfileSettings() {
  closeProfileMenu();
  const p = getProfileData();
  document.getElementById('setFullName').value = p.fullName;
  document.getElementById('setHandle').value = p.handle.replace(/^@+/, '');
  document.getElementById('setEmailReadonly').value = currentUser ? currentUser.email : 'Demo Guest';
  document.getElementById('profileSettingsModal').classList.add('open');
}

function closeProfileSettings() {
  document.getElementById('profileSettingsModal').classList.remove('open');
}

function saveProfileSettings(e) {
  e.preventDefault();
  const fullName = document.getElementById('setFullName').value.trim() || 'Ice';
  const rawHandle = document.getElementById('setHandle').value.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
  const handle = rawHandle || 'ice';

  localStorage.setItem('ice_user_profile', JSON.stringify({
    fullName: fullName,
    handle: handle,
    customHandle: true
  }));
  renderUserProfile();
  closeProfileSettings();
}

function cycleAccentTheme() {
  const themes = ['', 'theme-blue', 'theme-emerald'];
  const cur = localStorage.getItem('ice_accent_theme') || '';
  const next = themes[(themes.indexOf(cur) + 1) % themes.length];
  document.body.classList.remove('theme-blue', 'theme-emerald');
  if (next) document.body.classList.add(next);
  localStorage.setItem('ice_accent_theme', next);
}

function applySavedTheme() {
  const saved = localStorage.getItem('ice_accent_theme');
  if (saved) document.body.classList.add(saved);
}

function toggleFullScreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

function openHelpModal() { closeProfileMenu(); document.getElementById('helpModal').classList.add('open'); }
function closeHelpModal() { document.getElementById('helpModal').classList.remove('open'); }
function openPlanModal() { closeProfileMenu(); document.getElementById('planModal').classList.add('open'); }
function closePlanModal() { document.getElementById('planModal').classList.remove('open'); }

// --- NEWS & SESSIONS ---
function startSessionClock() {
  updateSessionClock();
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = setInterval(updateSessionClock, 1000);
}

function updateSessionClock() {
  const utcEl = document.getElementById('scUtcTime');
  if (!utcEl) return;

  const now = new Date();
  const utcH = now.getUTCHours();
  const utcM = String(now.getUTCMinutes()).padStart(2, '0');
  const utcS = String(now.getUTCSeconds()).padStart(2, '0');
  utcEl.textContent = String(utcH).padStart(2, '0') + ':' + utcM + ':' + utcS + ' UTC';

  const localEl = document.getElementById('scLocalTime');
  if (localEl) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    localEl.textContent = 'Local: ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' (' + tz + ')';
  }

  const day = now.getUTCDay();
  const isWeekend = (day === 6) || (day === 0 && utcH < 21) || (day === 5 && utcH >= 22);

  const badge = document.getElementById('scMarketBadge');
  if (badge) {
    badge.textContent = isWeekend ? 'WEEKEND CLOSED' : 'MARKETS OPEN';
    badge.style.color = isWeekend ? '#f87171' : '#34d399';
  }

  const markets = [
    { id: 'tok', name: 'Tokyo', tz: 'Asia/Tokyo', open: !isWeekend && utcH >= 0 && utcH < 9 },
    { id: 'syd', name: 'Sydney', tz: 'Australia/Sydney', open: !isWeekend && (utcH >= 22 || utcH < 7) },
    { id: 'lon', name: 'London', tz: 'Europe/London', open: !isWeekend && utcH >= 8 && utcH < 17 },
    { id: 'ny',  name: 'New York', tz: 'America/New_York', open: !isWeekend && utcH >= 13 && utcH < 22 }
  ];

  const listBox = document.getElementById('marketsListBox');
  if (listBox) {
    listBox.innerHTML = markets.map(m => {
      const pin = document.getElementById('pin-' + m.id);
      if (pin) pin.classList.toggle('open', m.open);

      let cityTime = '--:--';
      try {
        cityTime = now.toLocaleTimeString('en-GB', { timeZone: m.tz, hour: '2-digit', minute: '2-digit' });
      } catch (e) {}

      return '<div class="market-row">' +
        '<div class="market-name-row"><span>' + m.name + '</span><span class="market-dot ' + (m.open ? 'open' : '') + '"></span></div>' +
        '<div class="market-time">' + cityTime + ' · ' + (m.open ? '<span class="c-green">Open</span>' : 'Closed') + '</div>' +
      '</div>';
    }).join('');
  }
}

function renderSessionPerformance(trades) {
  const barsBox = document.getElementById('sessionBarsBox');
  const tbody = document.getElementById('sessionPerfTableBody');
  const bestEl = document.getElementById('bestSessionTitle');
  if (!barsBox || !tbody) return;

  const sessions = ['Sydney', 'New York', 'London', 'Asia'];
  const stats = sessions.map(name => {
    const list = trades.filter(t => (t.session || '').toLowerCase() === name.toLowerCase());
    const pnl = list.reduce((s, t) => s + Number(t.ret || 0), 0);
    const wins = list.filter(t => Number(t.ret) > 0).length;
    const wr = list.length ? ((wins / list.length) * 100).toFixed(1) + '%' : '—';
    return { name, pnl, count: list.length, wr };
  });

  const sorted = [...stats].sort((a, b) => b.pnl - a.pnl);
  const best = sorted[0];
  if (bestEl) {
    bestEl.innerHTML = best && best.count > 0
      ? 'Best: ' + best.name + ' · <span class="' + (best.pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(best.pnl) + '</span>'
      : 'Best: Нет данных';
  }

  const maxAbs = Math.max(1, ...sorted.map(s => Math.abs(s.pnl)));
  barsBox.innerHTML = sorted.map(s => {
    const pct = Math.round((Math.abs(s.pnl) / maxAbs) * 100);
    const cls = s.pnl >= 0 ? 'pos' : 'neg';
    const txtCls = s.pnl >= 0 ? 'c-blue' : 'c-red';
    return '<div class="sess-bar-row">' +
      '<span style="color:var(--text-muted);">' + s.name + '</span>' +
      '<div class="sess-bar-track"><div class="sess-bar-fill ' + cls + '" style="width:' + pct + '%;"></div></div>' +
      '<b class="' + txtCls + '" style="text-align:right;">' + fmtMoney(s.pnl) + '</b>' +
    '</div>';
  }).join('');

  tbody.innerHTML = sorted.map(s => {
    const cls = s.pnl > 0 ? 'c-blue' : (s.pnl < 0 ? 'c-red' : '');
    return '<tr><td><b>' + s.name + '</b></td><td class="' + cls + '"><b>' + fmtMoney(s.pnl) + '</b></td><td>' + s.wr + '</td><td>' + s.count + '</td></tr>';
  }).join('');
}

function getFallbackMacroCalendar() {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = (day === 0 ? -6 : 1 - day);
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);

  function isoAt(dayOffset, hour, min) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + dayOffset);
    d.setHours(hour, min, 0, 0);
    return d.toISOString();
  }

  return [
    { title: 'German Ifo Business Climate', country: 'EUR', date: isoAt(0, 9, 0), impact: 'Medium', forecast: '85.4', previous: '85.7' },
    { title: 'CB Consumer Confidence', country: 'USD', date: isoAt(0, 15, 0), impact: 'High', forecast: '112.9', previous: '111.7' },
    { title: 'RBA Monetary Policy Meeting Minutes', country: 'AUD', date: isoAt(1, 0, 30), impact: 'Medium', forecast: '', previous: '' },
    { title: 'Core Durable Goods Orders m/m', country: 'USD', date: isoAt(1, 13, 30), impact: 'Medium', forecast: '0.3%', previous: '0.2%' },
    { title: 'New Home Sales', country: 'USD', date: isoAt(1, 15, 0), impact: 'Medium', forecast: '660K', previous: '610K' },
    { title: 'BOJ Core CPI y/y', country: 'JPY', date: isoAt(2, 5, 0), impact: 'Low', forecast: '1.6%', previous: '1.5%' },
    { title: 'Crude Oil Inventories', country: 'USD', date: isoAt(2, 15, 30), impact: 'Low', forecast: '-1.9M', previous: '-0.9M' },
    { title: 'Unemployment Claims', country: 'USD', date: isoAt(3, 13, 30), impact: 'High', forecast: '223K', previous: '220K' },
    { title: 'Final GDP q/q', country: 'USD', date: isoAt(3, 13, 30), impact: 'High', forecast: '3.1%', previous: '2.8%' },
    { title: 'Tokyo Core CPI y/y', country: 'JPY', date: isoAt(4, 23, 30), impact: 'High', forecast: '2.5%', previous: '2.2%' },
    { title: 'Core PCE Price Index m/m', country: 'USD', date: isoAt(4, 13, 30), impact: 'High', forecast: '0.2%', previous: '0.3%' },
    { title: 'Revised UoM Consumer Sentiment', country: 'USD', date: isoAt(4, 15, 0), impact: 'Medium', forecast: '74.0', previous: '74.0' }
  ];
}

async function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

async function loadForexFactoryNews(forceRefresh) {
  const container = document.getElementById('ffNewsContainer');
  const subEl = document.getElementById('ffSourceSub');
  if (!container) return;

  if (!forceRefresh && ffEventsCache.length > 0) {
    renderForexFactoryNews();
    return;
  }

  container.innerHTML = '<div class="sub-hint" style="padding:24px;text-align:center;">Загрузка календаря событий...</div>';

  const ffUrl = 'https://' + 'nfs.faireconomy.media/ff_calendar_thisweek.json';
  const endpoints = [
    'https://' + 'codetabs.com' + encodeURIComponent(ffUrl),
    'https://' + 'api.allorigins.win/raw?url=' + encodeURIComponent(ffUrl)
  ];

  let loaded = null;
  for (const url of endpoints) {
    try {
      const resp = await fetchWithTimeout(url, 4500);
      if (!resp.ok) continue;
      const json = await resp.json();
      if (Array.isArray(json) && json.length > 0) {
        loaded = json;
        break;
      }
    } catch (e) {}
  }

  if (loaded) {
    ffEventsCache = loaded;
    if (subEl) subEl.textContent = 'Forex Factory Live · This Week Schedule';
  } else {
    ffEventsCache = getFallbackMacroCalendar();
    if (subEl) subEl.textContent = 'Macro Calendar · Weekly Key Releases';
  }
  renderForexFactoryNews();
}

function resetNewsFilters() {
  document.getElementById('ffDayFilter').value = 'ALL';
  document.getElementById('ffCurrencyFilter').value = 'ALL';
  document.getElementById('ffImpactFilter').value = 'ALL';
  renderForexFactoryNews();
}

function renderForexFactoryNews() {
  const container = document.getElementById('ffNewsContainer');
  if (!container) return;

  const dayFilter = document.getElementById('ffDayFilter')?.value || 'ALL';
  const currFilter = document.getElementById('ffCurrencyFilter')?.value || 'ALL';
  const impFilter = document.getElementById('ffImpactFilter')?.value || 'ALL';

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  const filtered = ffEventsCache.filter(ev => {
    const evDateStr = ev.date ? ev.date.slice(0, 10) : '';
    if (dayFilter === 'TODAY' && evDateStr !== todayStr) return false;
    if (currFilter !== 'ALL' && ev.country !== currFilter) return false;
    if (impFilter !== 'ALL' && ev.impact !== impFilter) return false;
    return true;
  });

  const highCount = filtered.filter(e => e.impact === 'High').length;
  const currencies = new Set(filtered.map(e => e.country).filter(Boolean));
  const upcoming = filtered.filter(e => e.date && new Date(e.date) > now).length;

  document.getElementById('ffTotalCount').textContent = filtered.length;
  document.getElementById('ffHighCount').textContent = highCount;
  document.getElementById('ffCurrCount').textContent = currencies.size;
  document.getElementById('ffUpcomingCount').textContent = upcoming;

  if (filtered.length === 0) {
    container.innerHTML = '<div class="sub-hint" style="padding:24px;text-align:center;">Нет событий по выбранным фильтрам. Нажмите Reset.</div>';
    return;
  }

  let html = '';
  let lastDayLabel = '';

  filtered.forEach(ev => {
    const dObj = ev.date ? new Date(ev.date) : null;
    const dayLabel = dObj && !isNaN(dObj)
      ? dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()
      : 'SCHEDULED';

    if (dayLabel !== lastDayLabel) {
      lastDayLabel = dayLabel;
      html += '<div class="ff-day-divider">' + dayLabel + '</div>';
    }

    const timeStr = dObj && !isNaN(dObj)
      ? dObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'All Day';

    const imp = ev.impact || 'Low';
    html += '<div class="ff-event-row">' +
      '<span class="ff-time">' + timeStr + '</span>' +
      '<span class="ff-curr">' + (ev.country || '—') + '</span>' +
      '<span class="ff-title" title="' + (ev.title || '') + '">' + (ev.title || 'Event') + '</span>' +
      '<span class="ff-impact ' + imp + '">' + imp + '</span>' +
      '<span class="ff-num">' + (ev.forecast || '—') + '</span>' +
      '<span class="ff-num">' + (ev.previous || '—') + '</span>' +
    '</div>';
  });

  container.innerHTML = html;
}
// --- Конструктор плиток Dashboard ---
function getDashLayout() {
  const saved = localStorage.getItem('ice_dash_layout');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
  }
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
}

function saveDashLayout(layout) { localStorage.setItem('ice_dash_layout', JSON.stringify(layout)); }

function toggleEditDashboard() {
  isEditDash = !isEditDash;
  const bar = document.getElementById('dashEditBar');
  const btn = document.getElementById('btnEditDash');
  if (bar) bar.classList.toggle('open', isEditDash);
  if (btn) btn.classList.toggle('active-demo', isEditDash);
  renderAll();
}

function resetDashLayout() {
  if (!confirm('Вернуть расположение плиток по умолчанию?')) return;
  localStorage.removeItem('ice_dash_layout');
  renderAll();
}

function removeWidget(id) {
  saveDashLayout(getDashLayout().filter(w => w.id !== id));
  renderAll();
}

function addWidget(id) {
  const layout = getDashLayout();
  if (layout.some(w => w.id === id)) return;
  const meta = WIDGET_CATALOG.find(c => c.id === id);
  layout.push({ id: id, span: meta ? meta.defaultSpan : 'span-4' });
  saveDashLayout(layout);
  renderCatalogList();
  renderAll();
}

function cycleWidgetSpan(id) {
  const layout = getDashLayout();
  const item = layout.find(w => w.id === id);
  if (!item) return;
  item.span = SPAN_STEPS[(SPAN_STEPS.indexOf(item.span) + 1) % SPAN_STEPS.length];
  saveDashLayout(layout);
  renderAll();
}

function openWidgetCatalog() { renderCatalogList(); document.getElementById('widgetCatalogModal').classList.add('open'); }
function closeWidgetCatalog() { document.getElementById('widgetCatalogModal').classList.remove('open'); }

function renderCatalogList() {
  const box = document.getElementById('catalogList');
  if (!box) return;
  const activeIds = new Set(getDashLayout().map(w => w.id));
  box.innerHTML = WIDGET_CATALOG.map(w => {
    const isAdded = activeIds.has(w.id);
    return '<div class="catalog-item"><div><div style="font-weight:600;">' + w.title + '</div><div class="sub-hint">' + w.desc + '</div></div>' +
      (isAdded ? '<button class="pill-btn" style="opacity:0.55;cursor:default;">✓ Добавлен</button>' : '<button class="btn-add-trade btn-inline" onclick="addWidget(\'' + w.id + '\')">+ Добавить</button>') +
    '</div>';
  }).join('');
}

function handleDragStart(e, id) { draggedWidgetId = id; e.dataTransfer.effectAllowed = 'move'; }
function handleDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }
function handleDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
function handleDrop(e, targetId) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if (!draggedWidgetId || draggedWidgetId === targetId) return;
  const layout = getDashLayout();
  const fromIdx = layout.findIndex(w => w.id === draggedWidgetId);
  const toIdx = layout.findIndex(w => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return;
  const [moved] = layout.splice(fromIdx, 1);
  layout.splice(toIdx, 0, moved);
  draggedWidgetId = null;
  saveDashLayout(layout);
  renderAll();
}

function buildWidgetInnerHtml(id) {
  const cur = String.fromCharCode(36);
  switch (id) {
    case 'kpi_pnl':
      return '<div class="kpi-card"><div><div class="kpi-label">Net P&L ⓘ</div><div class="kpi-value" id="kpiNetPnl">' + cur + '0.00</div></div><div class="kpi-icon-box">$</div></div>';
    case 'kpi_winrate':
      return '<div class="kpi-card"><div><div class="kpi-label">Trade win % ⓘ</div><div class="kpi-value" id="kpiWinRate">0.00%</div></div><div class="gauge-col"><canvas id="gaugeWinRate" width="84" height="48"></canvas><div class="gauge-counts"><span class="c-green" id="kpiWinsCount">0</span> · <span class="c-blue" id="kpiBeCount">0</span> · <span class="c-red" id="kpiLossCount">0</span></div></div></div>';
    case 'kpi_avg':
      return '<div class="kpi-card"><div><div class="kpi-label">Avg win/loss trade ⓘ</div><div class="kpi-value" id="kpiAvgWinLoss">0.00</div></div><div class="winloss-bar-wrap"><div class="winloss-bar"><div class="winloss-bar-fill" id="avgBarFill" style="width:50%"></div></div><div class="winloss-nums"><span class="c-green" id="kpiAvgWin">' + cur + '0</span><span class="c-red" id="kpiAvgLoss">-' + cur + '0</span></div></div></div>';
    case 'kpi_pf':
      return '<div class="kpi-card"><div><div class="kpi-label">Profit factor ⓘ</div><div class="kpi-value" id="kpiProfitFactor">0.00</div></div><div class="pf-gauge-box"><canvas id="gaugePf"></canvas></div></div>';
    case 'kpi_streak':
      return '<div class="kpi-card"><div><div class="kpi-label">Current streak ⓘ</div><div class="streak-wrap"><div><div class="streak-caption">DAYS</div><div class="streak-badge" id="streakDays">0</div></div><div class="streak-sub"><div class="c-green" id="bestDayStreak">0 best</div><div class="c-red" id="worstDayStreak">0 worst</div></div><div><div class="streak-caption">TRADES</div><div class="streak-badge" id="streakTrades">0</div></div></div></div></div>';
    case 'chart_cum':
      return '<div class="card-header"><span>Daily net cumulative P&L ⓘ</span></div><div class="chart-box"><canvas id="cumChart"></canvas></div>';
    case 'chart_radar':
      return '<div class="card-header"><span>Zella score ⓘ</span></div><div class="radar-box"><canvas id="radarChart"></canvas></div><div class="zella-footer"><div><div class="zella-caption">Your Zella Score</div><div class="zella-score-num" id="zellaScoreVal">0.00</div></div><div class="zella-bar-wrap"><div class="zella-gradient"><div class="zella-marker" id="zellaMarker" style="left:0%;"></div></div><div class="zella-ticks"><span>0</span><span>20</span><span>40</span><span>60</span><span>80</span><span>100</span></div></div></div>';
    case 'cal_main':
      return '<div class="cal-topbar"><div class="cal-nav"><button class="pill-btn" onclick="changeMonth(-1)">‹</button><div class="cal-month" id="calMonthLabel">Month Year</div><button class="pill-btn" onclick="changeMonth(1)">›</button><button class="pill-btn" onclick="changeMonth(0)">This month</button></div><div class="monthly-stats"><span>Monthly stats:</span><span class="stat-pill" id="monthPnlPill">' + cur + '0</span><span class="stat-pill" id="monthDaysPill">0 days</span></div></div><div class="cal-layout"><div><div class="cal-weekdays"><div class="cal-wd">Sun</div><div class="cal-wd">Mon</div><div class="cal-wd">Tue</div><div class="cal-wd">Wed</div><div class="cal-wd">Thu</div><div class="cal-wd">Fri</div><div class="cal-wd">Sat</div></div><div class="cal-days" id="calDaysGrid"></div></div><div class="weeks-col" id="weeksSummaryCol"></div></div>';
    case 'table_recent':
      return '<div class="card-header"><span>Recent trades</span><button class="pill-btn" onclick="openTradeModal()">+ Add</button></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Pair</th><th>Side</th><th>Setup</th><th>R:R</th><th>Net P&L</th><th></th></tr></thead><tbody id="recentTradesBody"></tbody></table></div>';
    case 'chart_daily':
      return '<div class="card-header"><span>Net daily P&L ⓘ</span></div><div class="chart-box"><canvas id="dailyBarChart"></canvas></div>';
    case 'extra_sessions':
      return '<div class="card-header"><span>Статистика по торговым сессиям</span></div><div id="sessionStatsBox" class="notes-list"></div>';
    case 'extra_setups':
      return '<div class="card-header"><span>Эффективность сетапов</span></div><div id="setupStatsBox" class="notes-list"></div>';
    case 'extra_bestworst':
      return '<div class="card-header"><span>Экстремумы и средний R:R</span></div><div id="bestWorstBox" class="dw-pair-stats"></div>';
    default:
      return '';
  }
}

function renderDashboardGrid(trades) {
  const grid = document.getElementById('dashGrid');
  if (!grid) return;
  grid.classList.toggle('editing', isEditDash);
  const layout = getDashLayout();

  grid.innerHTML = layout.map(item => {
    const meta = WIDGET_CATALOG.find(c => c.id === item.id);
    const label = meta ? meta.title : item.id;
    const spanNum = item.span.replace('span-', '');
    const dragAttrs = isEditDash ? 'draggable="true" ondragstart="handleDragStart(event, \'' + item.id + '\')" ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleDrop(event, \'' + item.id + '\')"' : '';
    return '<div class="card dash-widget ' + item.span + '" ' + dragAttrs + '>' +
      '<div class="widget-toolbar"><span>⠿ ' + label + '</span><div class="wt-btns"><button class="wt-btn" onclick="cycleWidgetSpan(\'' + item.id + '\')">↔ ' + spanNum + '/12</button><button class="wt-btn del" onclick="removeWidget(\'' + item.id + '\')">✕</button></div></div>' +
      buildWidgetInnerHtml(item.id) +
    '</div>';
  }).join('');

  renderKPIs(trades);
  renderCharts(trades);
  renderCalendar(trades);
  renderRecentOnly(trades);
  renderExtraWidgets(trades);
}

function getDemoTrades() {
  const y = viewDate.getFullYear();
  const m = String(viewDate.getMonth() + 1).padStart(2, '0');
  return [
    { id: 'd1', date: y + '-' + m + '-05', pair: 'BTCUSDT', dir: 'Long', risk: 300, rr: 3.5, ret: 1050, session: 'New York', setup: 'FVG Reclaim', account: 'Funded 100K', note: 'Чистый вход от имбаланса', photos: [] },
    { id: 'd2', date: y + '-' + m + '-10', pair: 'EURUSD', dir: 'Long', risk: 300, rr: 2.0, ret: 600, session: 'London', setup: 'Sweep + MSS', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd3', date: y + '-' + m + '-11', pair: 'NQ1!', dir: 'Short', risk: 350, rr: 3.1, ret: 1090, session: 'New York', setup: 'OB Rejection', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd4', date: y + '-' + m + '-13', pair: 'ETHUSDT', dir: 'Long', risk: 320, rr: -1.0, ret: -320, session: 'Asia', setup: 'Breakout', account: 'Funded 100K', note: 'Поспешил до открытия Лондона', photos: [] },
    { id: 'd5', date: y + '-' + m + '-13', pair: 'ETHUSDT', dir: 'Long', risk: 318, rr: -1.0, ret: -318, session: 'London', setup: 'Breakout', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd6', date: y + '-' + m + '-14', pair: 'XAUUSD', dir: 'Short', risk: 280, rr: 2.0, ret: 556, session: 'New York', setup: 'Liquidity Grab', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd7', date: y + '-' + m + '-17', pair: 'BTCUSDT', dir: 'Short', risk: 394, rr: -2.0, ret: -788, session: 'New York', setup: 'FVG', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd8', date: y + '-' + m + '-18', pair: 'SOLUSDT', dir: 'Long', risk: 300, rr: 2.9, ret: 875, session: 'New York', setup: 'BOS', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd9', date: y + '-' + m + '-19', pair: 'EURUSD', dir: 'Long', risk: 300, rr: 2.0, ret: 608, session: 'London', setup: 'MSS', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd10', date: y + '-' + m + '-20', pair: 'NQ1!', dir: 'Long', risk: 400, rr: 2.95, ret: 1180, session: 'New York', setup: 'Silver Bullet', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd11', date: y + '-' + m + '-21', pair: 'GBPUSD', dir: 'Short', risk: 250, rr: 0.45, ret: 113, session: 'London', setup: 'OB', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd12', date: y + '-' + m + '-24', pair: 'BTCUSDT', dir: 'Long', risk: 225, rr: 1.0, ret: 225, session: 'New York', setup: 'FVG', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd13', date: y + '-' + m + '-25', pair: 'XAUUSD', dir: 'Long', risk: 300, rr: 1.0, ret: 300, session: 'Sydney', setup: 'BOS', account: 'Funded 100K', note: '', photos: [] },
    { id: 'd14', date: y + '-' + m + '-26', pair: 'SOLUSDT', dir: 'Short', risk: 150, rr: -0.25, ret: -37.5, session: 'Asia', setup: 'Scalp', account: 'Funded 100K', note: '', photos: [] }
  ];
}

async function initApp() {
  applySavedTheme();
  startSessionClock();
  const cfg = window.CONFIG || {};
  if (!window.supabase || !window.Chart) { setTimeout(initApp, 150); return; }

  const isGuestDemo = sessionStorage.getItem('ice_demo_guest') === '1';
  if (!cfg.url || !cfg.key) {
    if (!isGuestDemo) { window.location.href = './login.html'; return; }
    isDemo = true;
    const demoBtn = document.getElementById('btnDemo');
    if (demoBtn) demoBtn.classList.add('active-demo');
    renderUserProfile();
    await loadTrades();
    return;
  }

  sb = window.supabase.createClient(cfg.url, cfg.key);
  const { data } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    currentUser = data.session.user;
    renderUserProfile();
    await loadTrades();
  } else if (isGuestDemo) {
    isDemo = true;
    const demoBtn = document.getElementById('btnDemo');
    if (demoBtn) demoBtn.classList.add('active-demo');
    renderUserProfile();
    await loadTrades();
  } else {
    window.location.href = './login.html';
  }
}

async function handleLogout() {
  sessionStorage.removeItem('ice_demo_guest');
  if (sb) await sb.auth.signOut();
  window.location.href = './login.html';
}

async function loadTrades() {
  hideError();
  if (isDemo) { rawTrades = getDemoTrades(); updateFilters(); renderAll(); return; }
  if (!sb || !currentUser) return;
  const { data, error } = await sb.from('trades').select('*').order('date', { ascending: true }).order('created_at', { ascending: true });
  if (error) { showError('Ошибка загрузки: ' + error.message); return; }
  rawTrades = data || [];
  document.getElementById('lastSyncTime').textContent = new Date().toLocaleTimeString();
  updateFilters();
  renderAll();
}

async function saveTrade(e) {
  e.preventDefault();
  if (isDemo) { alert('Выключите режим Demo Data и войдите в аккаунт.'); return; }
  const retVal = parseFloat(document.getElementById('fRet').value);
  const outcome = retVal > 0 ? 'Win' : (retVal < 0 ? 'Loss' : 'BE');
  const fileInput = document.getElementById('fPhoto');
  let photos = [];
  if (fileInput.files.length > 0 && currentUser) {
    const file = fileInput.files[0];
    const path = currentUser.id + '/' + Date.now() + '_' + file.name;
    const { error: upErr } = await sb.storage.from('shots').upload(path, file);
    if (!upErr) photos.push(path);
  }
  const payload = {
    date: document.getElementById('fDate').value,
    pair: document.getElementById('fPair').value.toUpperCase().trim(),
    dir: document.getElementById('fDir').value,
    ret: retVal,
    outcome: outcome,
    risk: parseFloat(document.getElementById('fRisk').value) || null,
    rr: parseFloat(document.getElementById('fRr').value) || null,
    session: document.getElementById('fSession').value,
    setup: document.getElementById('fSetup').value.trim(),
    account: document.getElementById('fAccount').value.trim() || 'Main',
    note: document.getElementById('fNote').value.trim(),
    photos: photos
  };
  const { error } = await sb.from('trades').insert([payload]);
  if (error) { alert('Ошибка сохранения: ' + error.message); return; }
  closeTradeModal();
  document.getElementById('tradeForm').reset();
  await loadTrades();
}

async function deleteTrade(id) {
  if (isDemo) return;
  if (!confirm('Удалить сделку?')) return;
  const { error } = await sb.from('trades').delete().eq('id', id);
  if (!error) await loadTrades();
}

function updateFilters() {
  const cur = String.fromCharCode(36);
  const accSel = document.getElementById('filterAccount');
  const pairSel = document.getElementById('filterPair');
  const curAcc = accSel.value;
  const curPair = pairSel.value;
  const accounts = [...new Set([...getPropAccounts().map(a => a.name), ...rawTrades.map(t => t.account).filter(Boolean)])];
  const pairs = [...new Set(rawTrades.map(t => t.pair).filter(Boolean))];
  accSel.innerHTML = '<option value="ALL">All Accounts (' + cur + ')</option>' + accounts.map(a => '<option value="' + a + '">' + a + '</option>').join('');
  pairSel.innerHTML = '<option value="ALL">▽ Filters (All Pairs)</option>' + pairs.map(p => '<option value="' + p + '">' + p + '</option>').join('');
  if (accounts.includes(curAcc)) accSel.value = curAcc;
  if (pairs.includes(curPair)) pairSel.value = curPair;
}

function getFilteredTrades() {
  const acc = document.getElementById('filterAccount').value;
  const pair = document.getElementById('filterPair').value;
  return rawTrades.filter(t => (acc === 'ALL' || t.account === acc) && (pair === 'ALL' || t.pair === pair));
}

function fmtMoney(n) {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const cur = String.fromCharCode(36);
  return abs >= 1000 ? sign + cur + (abs / 1000).toFixed(2) + 'K' : sign + cur + abs.toFixed(2);
}

function renderAll() {
  const trades = getFilteredTrades();
  renderDashboardGrid(trades);
  renderTables(trades);
  renderSessionPerformance(trades);
  renderPropAccounts();
  initDayPlan();
  renderRules();
}

function renderKPIs(trades) {
  const cur = String.fromCharCode(36);
  const totalPnl = trades.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wins = trades.filter(t => Number(t.ret) > 0);
  const losses = trades.filter(t => Number(t.ret) < 0);
  const bes = trades.filter(t => Number(t.ret) === 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const grossProfit = wins.reduce((s, t) => s + Number(t.ret), 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + Number(t.ret), 0));
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;
  const avgRatio = avgLoss > 0 ? (avgWin / avgLoss) : (avgWin > 0 ? 9.99 : 0);
  const pf = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 9.99 : 0);

  const pnlEl = document.getElementById('kpiNetPnl');
  if (pnlEl) {
    pnlEl.textContent = (totalPnl >= 0 ? cur : '-' + cur) + Math.abs(totalPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    pnlEl.className = 'kpi-value ' + (totalPnl >= 0 ? 'pos' : 'neg');
  }
  const wrEl = document.getElementById('kpiWinRate');
  if (wrEl) {
    wrEl.textContent = winRate.toFixed(2) + '%';
    document.getElementById('kpiWinsCount').textContent = wins.length;
    document.getElementById('kpiBeCount').textContent = bes.length;
    document.getElementById('kpiLossCount').textContent = losses.length;
  }
  const avgEl = document.getElementById('kpiAvgWinLoss');
  if (avgEl) {
    avgEl.textContent = avgRatio.toFixed(2);
    document.getElementById('kpiAvgWin').textContent = cur + Math.round(avgWin);
    document.getElementById('kpiAvgLoss').textContent = '-' + cur + Math.round(avgLoss);
    document.getElementById('avgBarFill').style.width = ((avgWin + avgLoss) > 0 ? (avgWin / (avgWin + avgLoss)) * 100 : 50) + '%';
  }
  const pfEl = document.getElementById('kpiProfitFactor');
  if (pfEl) pfEl.textContent = pf.toFixed(2);

  let curTradeStreak = 0;
  for (let i = trades.length - 1; i >= 0; i--) { if (Number(trades[i].ret) > 0) curTradeStreak++; else break; }
  const stTrEl = document.getElementById('streakTrades');
  if (stTrEl) stTrEl.textContent = curTradeStreak;

  const byDay = {};
  trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.ret); });
  const sortedDays = Object.keys(byDay).sort();
  let curDayStreak = 0, bestDay = 0, worstDay = 0, tmpWin = 0, tmpLoss = 0;
  sortedDays.forEach(d => {
    if (byDay[d] > 0) { tmpWin++; tmpLoss = 0; bestDay = Math.max(bestDay, tmpWin); }
    else if (byDay[d] < 0) { tmpLoss++; tmpWin = 0; worstDay = Math.max(worstDay, tmpLoss); }
  });
  for (let i = sortedDays.length - 1; i >= 0; i--) { if (byDay[sortedDays[i]] > 0) curDayStreak++; else break; }
  const stDayEl = document.getElementById('streakDays');
  if (stDayEl) {
    stDayEl.textContent = curDayStreak;
    document.getElementById('bestDayStreak').textContent = bestDay + ' best';
    document.getElementById('worstDayStreak').textContent = worstDay + ' worst';
  }

  drawMiniGauges(winRate, pf);

  const sWin = Math.min(100, winRate * 1.4);
  const sPf = Math.min(100, pf * 32);
  const sAvg = Math.min(100, avgRatio * 30);
  const sRec = totalPnl > 0 ? Math.min(100, 65 + (totalPnl / (grossLoss || 1)) * 15) : 20;
  const sCons = sortedDays.length > 0 ? Math.min(100, (sortedDays.filter(d => byDay[d] > 0).length / sortedDays.length) * 100) : 0;
  const zella = trades.length ? ((sWin + sPf + sAvg + sRec + sCons) / 5) : 0;

  const zValEl = document.getElementById('zellaScoreVal');
  if (zValEl) {
    zValEl.textContent = zella.toFixed(2);
    document.getElementById('zellaMarker').style.left = Math.min(98, Math.max(0, zella)) + '%';
  }
  drawRadar([sWin, sPf, sAvg, sRec, sCons]);
}

function drawMiniGauges(winRate, pf) {
  if (gaugeWinInst) gaugeWinInst.destroy();
  const winCanvas = document.getElementById('gaugeWinRate');
  if (winCanvas) {
    gaugeWinInst = new Chart(winCanvas, { type: 'doughnut', data: { datasets: [{ data: [winRate, Math.max(0, 100 - winRate)], backgroundColor: ['#10b981', '#ef4444'], borderWidth: 0 }] }, options: { responsive: false, rotation: -90, circumference: 180, cutout: '74%', plugins: { legend: { display: false }, tooltip: { enabled: false } } } });
  }
  if (gaugePfInst) gaugePfInst.destroy();
  const pfCanvas = document.getElementById('gaugePf');
  if (pfCanvas) {
    const pfPct = Math.min(100, (pf / 3) * 100);
    gaugePfInst = new Chart(pfCanvas, { type: 'doughnut', data: { datasets: [{ data: [pfPct, 100 - pfPct], backgroundColor: ['#10b981', '#262a3a'], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '76%', plugins: { legend: { display: false }, tooltip: { enabled: false } } } });
  }
}

function drawRadar(scores) {
  if (radarChartInst) radarChartInst.destroy();
  const rCanvas = document.getElementById('radarChart');
  if (!rCanvas) return;
  radarChartInst = new Chart(rCanvas, { type: 'radar', data: { labels: ['Win %', 'Profit factor', 'Avg win/loss', 'Recovery factor', 'Consistency'], datasets: [{ data: scores, backgroundColor: 'rgba(108, 92, 231, 0.32)', borderColor: '#818cf8', borderWidth: 2, pointBackgroundColor: '#a29bfe', pointRadius: 3 }] }, options: { maintainAspectRatio: false, scales: { r: { min: 0, max: 100, ticks: { display: false }, grid: { color: '#262a3a' }, angleLines: { color: '#262a3a' }, pointLabels: { color: '#9ca3af', font: { size: 10 } } } }, plugins: { legend: { display: false } } } });
}

function renderCharts(trades) {
  const byDay = {};
  trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.ret); });
  const dates = Object.keys(byDay).sort();
  let running = 0;
  const cumData = dates.map(d => { running += byDay[d]; return running; });
  const dailyData = dates.map(d => byDay[d]);

  if (cumChartInst) cumChartInst.destroy();
  const cumCanvas = document.getElementById('cumChart');
  if (cumCanvas) {
    const ctxCum = cumCanvas.getContext('2d');
    const grad = ctxCum.createLinearGradient(0, 0, 0, 180);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
    cumChartInst = new Chart(ctxCum, { type: 'line', data: { labels: dates.map(d => d.slice(5)), datasets: [{ data: cumData, borderColor: '#10b981', backgroundColor: grad, fill: true, tension: 0.3, borderWidth: 2, pointRadius: 2 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#8a90a6', font: { size: 10 } } }, y: { grid: { color: '#202330' }, ticks: { color: '#8a90a6', font: { size: 10 } } } } } });
  }
  if (dailyBarChartInst) dailyBarChartInst.destroy();
  const barCanvas = document.getElementById('dailyBarChart');
  if (barCanvas) {
    dailyBarChartInst = new Chart(barCanvas, { type: 'bar', data: { labels: dates.map(d => d.slice(5)), datasets: [{ data: dailyData, backgroundColor: dailyData.map(v => v >= 0 ? '#10b981' : '#ef4444'), borderRadius: 4 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#8a90a6', font: { size: 10 } } }, y: { grid: { color: '#202330' }, ticks: { color: '#8a90a6', font: { size: 10 } } } } } });
  }
}

function renderExtraWidgets(trades) {
  const cur = String.fromCharCode(36);
  const sessBox = document.getElementById('sessionStatsBox');
  if (sessBox) {
    sessBox.innerHTML = ['Asia', 'London', 'New York', 'Sydney'].map(s => {
      const st = trades.filter(t => t.session === s);
      const pnl = st.reduce((sum, t) => sum + Number(t.ret || 0), 0);
      const wr = st.length ? Math.round((st.filter(t => Number(t.ret) > 0).length / st.length) * 100) : 0;
      return '<div class="note-card" style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + s + '</b> <span class="sub-hint">(' + st.length + ' сд. · WR ' + wr + '%)</span></div><b class="' + (pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(pnl) + '</b></div>';
    }).join('');
  }
  const setupBox = document.getElementById('setupStatsBox');
  if (setupBox) {
    const map = {};
    trades.forEach(t => { const k = t.setup || 'Без сетапа'; if (!map[k]) map[k] = { count: 0, wins: 0, pnl: 0 }; map[k].count += 1; if (Number(t.ret) > 0) map[k].wins += 1; map[k].pnl += Number(t.ret || 0); });
    const sorted = Object.entries(map).sort((a, b) => b[1].pnl - a[1].pnl).slice(0, 5);
    setupBox.innerHTML = sorted.length === 0 ? '<div class="sub-hint">Нет данных по сетапам</div>' : sorted.map(([name, info]) => '<div class="note-card" style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + name + '</b> <span class="sub-hint">(' + info.count + ' сд. · WR ' + Math.round((info.wins / info.count) * 100) + '%)</span></div><b class="' + (info.pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(info.pnl) + '</b></div>').join('');
  }
  const bwBox = document.getElementById('bestWorstBox');
  if (bwBox) {
    const rets = trades.map(t => Number(t.ret || 0));
    const best = rets.length ? Math.max(...rets) : 0;
    const worst = rets.length ? Math.min(...rets) : 0;
    const rrs = trades.filter(t => t.rr !== null && t.rr !== undefined).map(t => Number(t.rr));
    const avgRr = rrs.length ? (rrs.reduce((a, b) => a + b, 0) / rrs.length) : 0;
    bwBox.innerHTML = '<div class="dw-mini-stat"><div class="sub-hint">Лучший трейд</div><b class="c-green">+' + cur + Math.max(0, best).toFixed(2) + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Худший трейд</div><b class="c-red">-' + cur + Math.abs(Math.min(0, worst)).toFixed(2) + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Средний R:R</div><b>' + avgRr.toFixed(2) + 'R</b></div>';
  }
}

function changeMonth(delta) {
  viewDate = delta === 0 ? new Date() : new Date(viewDate.getFullYear(), viewDate.getMonth() + delta, 1);
  if (isDemo) rawTrades = getDemoTrades();
  renderAll();
}

function renderCalendar(trades) {
  const calLabel = document.getElementById('calMonthLabel');
  const grid = document.getElementById('calDaysGrid');
  const weeksCol = document.getElementById('weeksSummaryCol');
  if (!calLabel || !grid || !weeksCol) return;

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  calLabel.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dayMap = {};
  let monthPnl = 0;
  const activeDaysSet = new Set();

  trades.forEach(t => {
    if (!t.date) return;
    const parts = t.date.split('-').map(Number);
    if (parts[0] === year && parts[1] === month + 1) {
      if (!dayMap[t.date]) dayMap[t.date] = { pnl: 0, count: 0, wins: 0 };
      dayMap[t.date].pnl += Number(t.ret);
      dayMap[t.date].count += 1;
      if (Number(t.ret) > 0) dayMap[t.date].wins += 1;
      monthPnl += Number(t.ret);
      activeDaysSet.add(t.date);
    }
  });

  const mPill = document.getElementById('monthPnlPill');
  mPill.textContent = fmtMoney(monthPnl);
  mPill.className = 'stat-pill ' + (monthPnl >= 0 ? 'pos' : 'neg');
  document.getElementById('monthDaysPill').textContent = activeDaysSet.size + ' days';

  let gridHtml = '', weeksHtml = '';
  const numWeeks = Math.ceil((firstDay + daysInMonth) / 7);
  const mmStr = String(month + 1).padStart(2, '0');

  for (let w = 0; w < numWeeks; w++) {
    let weekPnl = 0, weekDays = 0;
    for (let d = 0; d < 7; d++) {
      const dayNum = w * 7 + d - firstDay + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        gridHtml += '<div class="cal-cell empty"></div>';
      } else {
        const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
        const info = dayMap[dateStr];
        if (info) {
          weekPnl += info.pnl;
          weekDays += 1;
          const cls = info.pnl > 0 ? 'win' : (info.pnl < 0 ? 'loss' : 'be');
          const wr = Math.round((info.wins / info.count) * 100);
          gridHtml += '<div class="cal-cell ' + cls + '" onclick="openDayDrawer(\'' + dateStr + '\')"><div class="cal-day-num">' + dayNum + '</div><div class="cal-day-info"><div class="cal-pnl">' + fmtMoney(info.pnl) + '</div><div class="cal-meta">' + info.count + (info.count > 1 ? ' trades' : ' trade') + '<br>' + wr + '.0%</div></div></div>';
        } else {
          gridHtml += '<div class="cal-cell" onclick="openDayDrawer(\'' + dateStr + '\')"><div class="cal-day-num">' + dayNum + '</div></div>';
        }
      }
    }
    const wCls = weekPnl > 0 ? 'pos' : (weekPnl < 0 ? 'neg' : '');
    weeksHtml += '<div class="week-box"><div class="week-title">Week ' + (w + 1) + '</div><div class="week-pnl ' + wCls + '">' + fmtMoney(weekPnl) + '</div><div class="week-days">' + weekDays + (weekDays === 1 ? ' day' : ' days') + '</div></div>';
  }
  grid.innerHTML = gridHtml;
  weeksCol.innerHTML = weeksHtml;
}

function renderRecentOnly(trades) {
  const cur = String.fromCharCode(36);
  const sorted = [...trades].reverse();
  const recentBody = document.getElementById('recentTradesBody');
  if (!recentBody) return;
  recentBody.innerHTML = sorted.length === 0
    ? '<tr><td colspan="7" style="color:var(--text-muted);text-align:center;">Нет сделок. Нажмите + Add Trade или Demo Data.</td></tr>'
    : sorted.slice(0, 7).map(t => {
        const ret = Number(t.ret);
        return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.setup || '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + (ret >= 0 ? '+' : '-') + cur + Math.abs(ret).toFixed(2) + '</b></td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>';
      }).join('');
}

function renderTables(trades) {
  const cur = String.fromCharCode(36);
  const sorted = [...trades].reverse();
  const allBody = document.getElementById('allTradesBody');
  const notesList = document.getElementById('notesList');
  if (allBody) {
    allBody.innerHTML = sorted.map(t => {
      const ret = Number(t.ret);
      return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.account || 'Main') + '</td><td>' + (t.session || '—') + '</td><td>' + (t.setup || '—') + '</td><td>' + (t.risk ? cur + t.risk : '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + (ret >= 0 ? '+' : '-') + cur + Math.abs(ret).toFixed(2) + '</b></td><td style="color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (t.note || '—') + '</td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>';
    }).join('');
  }
  if (notesList) {
    const withNotes = sorted.filter(t => t.note);
    notesList.innerHTML = withNotes.length === 0 ? '<div style="color:var(--text-muted);">Заметок пока нет.</div>' : withNotes.map(t => {
      const ret = Number(t.ret);
      return '<div class="note-card" style="cursor:pointer;" onclick="openTradeDrawer(\'' + t.id + '\')"><div class="note-head"><span>' + t.date + ' · <b>' + t.pair + '</b> (' + (t.setup || 'No setup') + ')</span><span class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + (ret >= 0 ? '+' : '-') + cur + Math.abs(ret).toFixed(2) + '</b></span></div><div>' + t.note + '</div></div>';
    }).join('');
  }
}

function switchTab(tab, el) {
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');
  document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + tab).classList.add('active');
  const titles = { dashboard: 'Dashboard', trades: 'Trade View', news: 'News & Sessions', prop: 'Счета и проп-лимиты', dayplan: 'План дня', rules: 'Правила', notebook: 'Заметки' };
  document.getElementById('pageHeading').textContent = titles[tab] || 'Dashboard';
  if (tab === 'news') { updateSessionClock(); renderSessionPerformance(getFilteredTrades()); loadForexFactoryNews(false); }
}

function toggleSidebar() {
  const sbEl = document.querySelector('.sidebar');
  const btn = document.getElementById('btnToggleSidebar');
  if (!sbEl) return;
  sbEl.classList.toggle('collapsed');
  if (btn) btn.textContent = sbEl.classList.contains('collapsed') ? '»' : '«';
}

function openTradeModal(presetDate) {
  document.getElementById('fDate').value = presetDate || new Date().toISOString().slice(0, 10);
  const activeAcc = document.getElementById('filterAccount')?.value;
  if (activeAcc && activeAcc !== 'ALL') document.getElementById('fAccount').value = activeAcc;
  document.getElementById('tradeModal').classList.add('open');
}
function closeTradeModal() { document.getElementById('tradeModal').classList.remove('open'); }
function toggleDemo() { isDemo = !isDemo; document.getElementById('btnDemo').classList.toggle('active-demo', isDemo); loadTrades(); }
function showError(msg) { const b = document.getElementById('errBanner'); b.textContent = msg; b.style.display = 'block'; }
function hideError() { document.getElementById('errBanner').style.display = 'none'; }

function getPropAccounts() { const s = localStorage.getItem('ice_prop_accounts'); return s ? JSON.parse(s) : []; }
function renderPropAccounts() {
  const cur = String.fromCharCode(36);
  const grid = document.getElementById('propAccountsGrid');
  if (!grid) return;
  const accs = getPropAccounts();
  if (accs.length === 0) {
    grid.innerHTML = '<div class="prop-empty-box"><div style="font-size:14px;font-weight:600;color:var(--text-main);margin-bottom:6px;">Счетов пока нет</div><div style="font-size:12px;margin-bottom:14px;">Нажмите «+ Добавить счёт», чтобы задать баланс, цель и лимиты просадки.</div><button class="btn-add-trade btn-inline" onclick="openPropModal()">+ Добавить первый счёт</button></div>';
    return;
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  grid.innerHTML = accs.map(acc => {
    const accTrades = rawTrades.filter(t => (t.account || 'Main') === acc.name);
    const pnl = accTrades.reduce((s, t) => s + Number(t.ret || 0), 0);
    const todayPnl = accTrades.filter(t => t.date === todayStr).reduce((s, t) => s + Number(t.ret || 0), 0);
    const targetUsd = acc.size * ((acc.targetPct || 0) / 100);
    const maxDdUsd = acc.size * ((acc.maxDdPct || 0) / 100);
    const dailyDdUsd = acc.size * ((acc.dailyDdPct || 0) / 100);
    const targetPctDone = targetUsd > 0 ? Math.min(100, Math.max(0, (pnl / targetUsd) * 100)) : 0;
    const ddUsed = (maxDdUsd > 0 && pnl < 0) ? Math.min(100, (Math.abs(pnl) / maxDdUsd) * 100) : 0;
    const dailyDdUsed = (dailyDdUsd > 0 && todayPnl < 0) ? Math.min(100, (Math.abs(todayPnl) / dailyDdUsd) * 100) : 0;
    return '<div class="prop-card"><div style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + acc.name + '</b> <span class="prop-badge">' + (acc.phase || 'Funded') + '</span></div><div><button class="btn-del" onclick="openPropModal(\'' + acc.id + '\')">Edit</button> <button class="btn-del" onclick="deletePropAccount(\'' + acc.id + '\')">✕</button></div></div>' +
      '<div class="prop-balance-row"><div><div class="sub-hint">Баланс (старт ' + cur + acc.size.toLocaleString() + ')</div><div style="font-size:17px;font-weight:700;">' + cur + (acc.size + pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</div></div><div style="text-align:right;"><div class="sub-hint">Net P&L</div><div style="font-size:15px;font-weight:700;" class="' + (pnl >= 0 ? 'c-green' : 'c-red') + '">' + (pnl >= 0 ? '+' + cur : '-' + cur) + Math.abs(pnl).toFixed(2) + '</div></div></div>' +
      (acc.targetPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Цель (' + acc.targetPct + '%)</span><span>' + targetPctDone.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + targetPctDone + '%;background:var(--green);"></div></div></div>' : '') +
      (acc.maxDdPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Общая просадка (' + acc.maxDdPct + '%)</span><span>' + ddUsed.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + ddUsed + '%;background:var(--red);"></div></div></div>' : '') +
      (acc.dailyDdPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Дневная просадка (' + acc.dailyDdPct + '%)</span><span>' + dailyDdUsed.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + dailyDdUsed + '%;background:#f59e0b;"></div></div></div>' : '') +
    '</div>';
  }).join('');
}

function openPropModal(editId) {
  const modal = document.getElementById('propModal');
  if (!modal) return;
  if (editId) {
    const acc = getPropAccounts().find(a => a.id === editId);
    if (acc) {
      document.getElementById('propModalTitle').textContent = 'Редактировать счёт';
      document.getElementById('pEditId').value = acc.id;
      document.getElementById('pName').value = acc.name;
      document.getElementById('pSize').value = acc.size;
      document.getElementById('pPhase').value = acc.phase || 'Funded';
      document.getElementById('pTargetPct').value = acc.targetPct ?? 8;
      document.getElementById('pMaxDdPct').value = acc.maxDdPct ?? 10;
      document.getElementById('pDailyDdPct').value = acc.dailyDdPct ?? 5;
    }
  } else {
    document.getElementById('propModalTitle').textContent = 'Новый проп-счёт';
    document.getElementById('propForm').reset();
    document.getElementById('pEditId').value = '';
  }
  modal.classList.add('open');
}
function closePropModal() { document.getElementById('propModal').classList.remove('open'); }
function savePropAccount(e) {
  e.preventDefault();
  const editId = document.getElementById('pEditId').value;
  const item = { id: editId || ('p' + Date.now()), name: document.getElementById('pName').value.trim(), size: parseFloat(document.getElementById('pSize').value) || 100000, phase: document.getElementById('pPhase').value, targetPct: parseFloat(document.getElementById('pTargetPct').value) || 0, maxDdPct: parseFloat(document.getElementById('pMaxDdPct').value) || 0, dailyDdPct: parseFloat(document.getElementById('pDailyDdPct').value) || 0 };
  let list = getPropAccounts();
  list = editId ? list.map(a => a.id === editId ? item : a) : [...list, item];
  localStorage.setItem('ice_prop_accounts', JSON.stringify(list));
  closePropModal(); updateFilters(); renderPropAccounts();
}
function deletePropAccount(id) {
  if (!confirm('Удалить этот счёт?')) return;
  localStorage.setItem('ice_prop_accounts', JSON.stringify(getPropAccounts().filter(a => a.id !== id)));
  updateFilters(); renderPropAccounts();
}

function initDayPlan() { const d = document.getElementById('planDate'); if (d && !d.value) d.value = new Date().toISOString().slice(0, 10); loadDayPlan(); }
function loadDayPlan() {
  const d = document.getElementById('planDate');
  if (!d || !d.value) return;
  const item = (JSON.parse(localStorage.getItem('ice_day_plans') || '{}'))[d.value] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' };
  document.getElementById('planBias').value = item.bias;
  document.getElementById('planPoi').value = item.poi;
  document.getElementById('planScenario').value = item.scenario;
}
function saveDayPlan() {
  const d = document.getElementById('planDate').value;
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  all[d] = { bias: document.getElementById('planBias').value, poi: document.getElementById('planPoi').value, scenario: document.getElementById('planScenario').value };
  localStorage.setItem('ice_day_plans', JSON.stringify(all));
  alert('План на ' + d + ' сохранён!');
}

function getRules() { const s = localStorage.getItem('ice_rules'); return s ? JSON.parse(s) : [{ id: 'r1', text: 'Не открывать сделку без подтверждения на M15 / M5', done: false }, { id: 'r2', text: 'Максимум 2 убыточные сделки в день — после этого стоп-торги', done: false }]; }
function renderRules() {
  const box = document.getElementById('rulesList');
  if (!box) return;
  box.innerHTML = getRules().map(r => '<div class="rule-row"><label class="rule-left" onclick="toggleRule(\'' + r.id + '\')"><input type="checkbox" ' + (r.done ? 'checked' : '') + ' /><span class="' + (r.done ? 'rule-done' : '') + '">' + r.text + '</span></label><button class="btn-del" onclick="deleteRule(\'' + r.id + '\')">✕</button></div>').join('');
}
function addRule() { const inp = document.getElementById('newRuleInput'); const txt = inp.value.trim(); if (!txt) return; const rules = getRules(); rules.push({ id: 'r' + Date.now(), text: txt, done: false }); localStorage.setItem('ice_rules', JSON.stringify(rules)); inp.value = ''; renderRules(); }
function toggleRule(id) { localStorage.setItem('ice_rules', JSON.stringify(getRules().map(r => r.id === id ? { ...r, done: !r.done } : r))); renderRules(); }
function deleteRule(id) { localStorage.setItem('ice_rules', JSON.stringify(getRules().filter(r => r.id !== id))); renderRules(); }

function openDayDrawer(dateStr) {
  const cur = String.fromCharCode(36);
  const trades = getFilteredTrades().filter(t => t.date === dateStr);
  const totalPnl = trades.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wr = trades.length ? Math.round((trades.filter(t => Number(t.ret) > 0).length / trades.length) * 100) : 0;
  document.getElementById('dayDwTitle').textContent = dateStr;
  document.getElementById('dayDwSub').textContent = 'Сделок за день: ' + trades.length;
  const badge = document.getElementById('dayDwPnlBadge');
  badge.textContent = (totalPnl >= 0 ? '+' + cur : '-' + cur) + Math.abs(totalPnl).toFixed(2);
  badge.className = 'tag-dir ' + (totalPnl >= 0 ? 'tag-long' : 'tag-short');
  document.getElementById('dayDwStats').innerHTML = '<div class="dw-mini-stat"><div class="sub-hint">Сделок</div><b>' + trades.length + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Win Rate</div><b>' + wr + '%</b></div><div class="dw-mini-stat"><div class="sub-hint">День P&L</div><b class="' + (totalPnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(totalPnl) + '</b></div>';
  document.getElementById('dayDwAddBtn').onclick = function() { closeDayDrawer(); openTradeModal(dateStr); };
  document.getElementById('dayDwTradesList').innerHTML = trades.length === 0 ? '<div class="sub-hint">В этот день сделок не было.</div>' : trades.map(t => {
    const r = Number(t.ret);
    return '<div class="note-card" style="cursor:pointer;" onclick="closeDayDrawer(); openTradeDrawer(\'' + t.id + '\')"><div class="note-head"><span><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span> <b>' + t.pair + '</b></span><span class="' + (r >= 0 ? 'c-green' : 'c-red') + '"><b>' + (r >= 0 ? '+' : '-') + cur + Math.abs(r).toFixed(2) + '</b></span></div></div>';
  }).join('');
  document.getElementById('dayDrawerBackdrop').classList.add('open');
}
function closeDayDrawer() { document.getElementById('dayDrawerBackdrop').classList.remove('open'); }

function openTradeDrawer(id) {
  const cur = String.fromCharCode(36);
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;
  activeDrawerTrade = trade;
  const ret = Number(trade.ret || 0);
  document.getElementById('dwPairTitle').textContent = trade.pair;
  document.getElementById('dwSubDate').textContent = trade.date + ' · ' + (trade.session || 'No session');
  const badge = document.getElementById('dwOutcomeBadge');
  badge.textContent = ret > 0 ? 'WIN +' + cur + ret.toFixed(2) : (ret < 0 ? 'LOSS -' + cur + Math.abs(ret).toFixed(2) : 'BE ' + cur + '0.00');
  badge.className = 'tag-dir ' + (ret >= 0 ? 'tag-long' : 'tag-short');
  document.getElementById('edId').value = trade.id;
  document.getElementById('edDate').value = trade.date || '';
  document.getElementById('edPair').value = trade.pair || '';
  document.getElementById('edDir').value = trade.dir || 'Long';
  document.getElementById('edRet').value = trade.ret;
  document.getElementById('edRisk').value = trade.risk || '';
  document.getElementById('edRr').value = trade.rr || '';
  document.getElementById('edSession').value = trade.session || 'New York';
  document.getElementById('edSetup').value = trade.setup || '';
  document.getElementById('edAccount').value = trade.account || 'Main';
  document.getElementById('edNote').value = trade.note || '';
  switchDrawerTab('edit', document.querySelector('.dw-tab'));
  document.getElementById('tradeDrawerBackdrop').classList.add('open');
}
function closeTradeDrawer() { document.getElementById('tradeDrawerBackdrop').classList.remove('open'); activeDrawerTrade = null; }
function switchDrawerTab(tabName, btnEl) {
  document.querySelectorAll('.dw-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  document.querySelectorAll('.dw-pane').forEach(p => p.classList.remove('active'));
  if (tabName === 'edit') document.getElementById('editTradeForm').classList.add('active');
  else document.getElementById('dw-pane-' + tabName).classList.add('active');
}
async function updateTrade(e) {
  e.preventDefault();
  const id = document.getElementById('edId').value;
  const retVal = parseFloat(document.getElementById('edRet').value);
  const updated = { date: document.getElementById('edDate').value, pair: document.getElementById('edPair').value.toUpperCase().trim(), dir: document.getElementById('edDir').value, ret: retVal, outcome: retVal > 0 ? 'Win' : (retVal < 0 ? 'Loss' : 'BE'), risk: parseFloat(document.getElementById('edRisk').value) || null, rr: parseFloat(document.getElementById('edRr').value) || null, session: document.getElementById('edSession').value, setup: document.getElementById('edSetup').value.trim(), account: document.getElementById('edAccount').value.trim() || 'Main', note: document.getElementById('edNote').value.trim() };
  if (isDemo) {
    const idx = rawTrades.findIndex(t => String(t.id) === String(id));
    if (idx !== -1) rawTrades[idx] = { ...rawTrades[idx], ...updated };
    updateFilters(); renderAll(); closeTradeDrawer(); return;
  }
  const { error } = await sb.from('trades').update(updated).eq('id', id);
  if (!error)
{ closeTradeDrawer(); await loadTrades(); }
}
async function deleteFromDrawer() {
if (!activeDrawerTrade) return;
const id = activeDrawerTrade.id;
if (isDemo) { rawTrades = rawTrades.filter(t => String(t.id) !== String(id)); renderAll(); closeTradeDrawer(); return; }
await deleteTrade(id); closeTradeDrawer();
}
// --- Кастомные выпадающие списки (Custom Select) ---
function initCustomSelects() {
  document.querySelectorAll('select').forEach(sel => {
    if (sel.dataset.csReady) {
      syncCustomSelect(sel);
      return;
    }
    sel.dataset.csReady = '1';
    sel.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'cselect-wrap';

    const trigger = document.createElement('div');
    trigger.className = (sel.className || '') + ' cselect-trigger';
    trigger.innerHTML = '<span class="cselect-val"></span>' +
      '<svg class="cselect-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

    const menu = document.createElement('div');
    menu.className = 'cselect-menu';

    trigger.addEventListener('click', function(e) {
      e.stopPropagation();
      const wasOpen = wrap.classList.contains('open');
      document.querySelectorAll('.cselect-wrap.open').forEach(w => w.classList.remove('open'));
      if (!wasOpen) {
        syncCustomSelect(sel);
        wrap.classList.add('open');
      }
    });

    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    wrap.appendChild(trigger);
    wrap.appendChild(menu);

    syncCustomSelect(sel);
  });
}

function syncCustomSelect(sel) {
  const wrap = sel.closest('.cselect-wrap');
  if (!wrap) return;
  const valSpan = wrap.querySelector('.cselect-val');
  const menu = wrap.querySelector('.cselect-menu');
  const selectedOpt = sel.options[sel.selectedIndex];
  if (valSpan) valSpan.textContent = selectedOpt ? selectedOpt.textContent : '';

  if (menu) {
    menu.innerHTML = Array.from(sel.options).map((opt, idx) =>
      '<div class="cselect-opt ' + (idx === sel.selectedIndex ? 'selected' : '') + '" data-idx="' + idx + '">' + opt.textContent + '</div>'
    ).join('');

    menu.querySelectorAll('.cselect-opt').forEach(item => {
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        sel.selectedIndex = Number(this.dataset.idx);
        wrap.classList.remove('open');
        syncCustomSelect(sel);
        sel.dispatchEvent(new Event('change'));
      });
    });
  }
}

document.addEventListener('click', function() {
  document.querySelectorAll('.cselect-wrap.open').forEach(w => w.classList.remove('open'));
});

const _origRenderAll = renderAll;
renderAll = function() {
  _origRenderAll();
  initCustomSelects();
};

const _origOpenTradeModal = openTradeModal;
openTradeModal = function(presetDate) {
  _origOpenTradeModal(presetDate);
  initCustomSelects();
};

const _origOpenPropModal = openPropModal;
openPropModal = function(editId) {
  _origOpenPropModal(editId);
  initCustomSelects();
};

const _origOpenTradeDrawer = openTradeDrawer;
openTradeDrawer = function(id) {
  _origOpenTradeDrawer(id);
  initCustomSelects();
};

setTimeout(initCustomSelects, 50);

// --- Мобильная навигация ---
function switchTabMobile(tab, btnEl) {
  document.querySelectorAll('.mnav-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const sideItem = document.querySelector('.nav-item[onclick*="\'' + tab + '\'"]');
  switchTab(tab, sideItem);
}

// --- Импорт и экспорт сделок со старого журнала ---
function normalizeImportedTrade(row) {
  const getVal = (keys) => {
    for (const k of keys) {
      for (const rk of Object.keys(row)) {
        if (rk.toLowerCase().trim() === k.toLowerCase()) {
          const v = row[rk];
          if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
        }
      }
    }
    return '';
  };

  let rawDate = getVal(['date', 'дата', 'open_date', 'close_date', 'time', 'created_at']);
  if (rawDate.includes('T')) rawDate = rawDate.split('T')[0];
  if (/^\d{2}\.\d{2}\.\d{4}/.test(rawDate)) {
    const p = rawDate.slice(0, 10).split('.');
    rawDate = p[2] + '-' + p[1] + '-' + p[0];
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    rawDate = new Date().toISOString().slice(0, 10);
  }

  const pair = (getVal(['pair', 'symbol', 'ticker', 'asset', 'инструмент', 'пара']) || 'UNKNOWN').toUpperCase();
  const dirRaw = getVal(['dir', 'direction', 'side', 'type', 'направление']).toLowerCase();
  const dir = (dirRaw.includes('short') || dirRaw.includes('sell') || dirRaw.includes('шорт')) ? 'Short' : 'Long';

  const retStr = getVal(['ret', 'pnl', 'net_pnl', 'profit', 'result', 'профит', 'прибыль', 'результат']).replace(/[^\d.-]/g, '');
  const ret = parseFloat(retStr) || 0;

  const riskStr = getVal(['risk', 'риск']).replace(/[^\d.-]/g, '');
  const rrStr = getVal(['rr', 'r:r', 'r_r', 'r']).replace(/[^\d.-]/g, '');

  return {
    date: rawDate,
    pair: pair,
    dir: dir,
    ret: ret,
    outcome: ret > 0 ? 'Win' : (ret < 0 ? 'Loss' : 'BE'),
    risk: riskStr ? parseFloat(riskStr) : null,
    rr: rrStr ? parseFloat(rrStr) : null,
    session: getVal(['session', 'сессия']) || 'New York',
    setup: getVal(['setup', 'strategy', 'model', 'сетап', 'стратегия']) || '',
    account: getVal(['account', 'счет', 'счёт']) || 'Main',
    note: getVal(['note', 'notes', 'comment', 'заметка', 'комментарий']) || '',
    photos: []
  };
}

function parseCsvRows(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map(h => h.replace(/^["']|["']$/g, '').trim());
  return lines.slice(1).map(line => {
    const cols = line.split(sep).map(c => c.replace(/^["']|["']$/g, '').trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] || ''; });
    return obj;
  });
}

async function handleImportTradesFile(e) {
  const file = e.target.files[0];
  const statusEl = document.getElementById('importStatusMsg');
  if (!file) return;

  try {
    const text = await file.text();
    let items = [];

    if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) items = parsed;
      else if (Array.isArray(parsed.trades)) items = parsed.trades;
      else if (Array.isArray(parsed.data)) items = parsed.data;
    } else {
      items = parseCsvRows(text);
    }

    if (!items.length) {
      statusEl.innerHTML = '<span class="c-red">Файл пуст или не удалось распознать сделки.</span>';
      return;
    }

    const normalized = items.map(normalizeImportedTrade);

    if (isDemo || !sb || !currentUser) {
      normalized.forEach((t, idx) => { t.id = 'imp_' + Date.now() + '_' + idx; });
      rawTrades = [...rawTrades, ...normalized];
      updateFilters();
      renderAll();
      statusEl.innerHTML = '<span class="c-green">Импортировано ' + normalized.length + ' сделок в текущий просмотр! (Для сохранения в облако войдите в аккаунт Supabase).</span>';
      return;
    }

    statusEl.textContent = 'Загрузка ' + normalized.length + ' сделок в Supabase...';
    const { error } = await sb.from('trades').insert(normalized);
    if (error) {
      statusEl.innerHTML = '<span class="c-red">Ошибка импорта в базу: ' + error.message + '</span>';
      return;
    }

    await loadTrades();
    statusEl.innerHTML = '<span class="c-green">Успешно перенесено ' + normalized.length + ' сделок в базу!</span>';
  } catch (err) {
    statusEl.innerHTML = '<span class="c-red">Ошибка чтения файла: ' + err.message + '</span>';
  } finally {
    e.target.value = '';
  }
}

function exportTradesBackup() {
  const dataStr = JSON.stringify(rawTrades, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ice_journal_backup_' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(url);
}
// --- 1. Режим отображения ($ или %) ---
var displayMode = localStorage.getItem('ice_display_mode') || 'USD';

function getBaseCapital() {
  const accVal = document.getElementById('filterAccount')?.value;
  const props = getPropAccounts();
  if (accVal && accVal !== 'ALL') {
    const found = props.find(a => a.name === accVal);
    if (found && found.size > 0) return Number(found.size);
  }
  if (props.length > 0) {
    const sum = props.reduce((s, a) => s + Number(a.size || 0), 0);
    if (sum > 0) return sum;
  }
  return 10000;
}

function fmtVal(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') {
    const pct = (abs / getBaseCapital()) * 100;
    return sign + pct.toFixed(2) + '%';
  }
  const cur = String.fromCharCode(36);
  if (abs >= 1000) return sign + cur + (abs / 1000).toFixed(2) + 'K';
  return sign + cur + abs.toFixed(2);
}

function fmtExact(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') {
    const pct = (abs / getBaseCapital()) * 100;
    return sign + pct.toFixed(2) + '%';
  }
  const cur = String.fromCharCode(36);
  return sign + cur + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toggleDisplayMode() {
  displayMode = displayMode === 'USD' ? 'PCT' : 'USD';
  localStorage.setItem('ice_display_mode', displayMode);
  updateDisplayModeBtn();
  renderAll();
}

function updateDisplayModeBtn() {
  const btn = document.getElementById('btnDisplayMode');
  if (!btn) return;
  btn.textContent = displayMode === 'PCT' ? 'Режим: %' : 'Режим: $';
  btn.classList.toggle('active-demo', displayMode === 'PCT');
}

// Переопределяем fmtMoney и таблицы, чтобы поддерживали % и $
fmtMoney = function(n) {
  return fmtVal(n, false);
};

// --- 2. Исправленный динамический Zella Score ---
const _baseRenderKPIs = renderKPIs;
renderKPIs = function(trades) {
  _baseRenderKPIs(trades);

  const totalPnl = trades.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wins = trades.filter(t => Number(t.ret) > 0);
  const losses = trades.filter(t => Number(t.ret) < 0);

  const pnlEl = document.getElementById('kpiNetPnl');
  if (pnlEl) {
    pnlEl.textContent = fmtExact(totalPnl, false);
    pnlEl.className = 'kpi-value ' + (totalPnl >= 0 ? 'pos' : 'neg');
  }

  const grossProfit = wins.reduce((s, t) => s + Number(t.ret), 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + Number(t.ret), 0));
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;
  const avgRatio = avgLoss > 0 ? (avgWin / avgLoss) : (avgWin > 0 ? 3.5 : 0);
  const pf = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 3.5 : 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;

  const avgWEl = document.getElementById('kpiAvgWin');
  const avgLEl = document.getElementById('kpiAvgLoss');
  if (avgWEl) avgWEl.textContent = fmtVal(avgWin, false);
  if (avgLEl) avgLEl.textContent = '-' + fmtVal(avgLoss, false);

  const byDay = {};
  trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.ret); });
  const days = Object.keys(byDay).sort();

  let peak = 0, run = 0, maxDd = 0;
  days.forEach(d => {
    run += byDay[d];
    if (run > peak) peak = run;
    if (peak - run > maxDd) maxDd = peak - run;
  });

  // Реалистичная шкала 0..100 по 5 метрикам
  const sWin = Math.min(100, Math.max(0, (winRate / 75) * 100));
  const sPf = Math.min(100, Math.max(0, (Math.min(pf, 3.5) / 3.5) * 100));
  const sAvg = Math.min(100, Math.max(0, (Math.min(avgRatio, 3.0) / 3.0) * 100));
  const recRatio = maxDd > 0 ? Math.max(0, totalPnl / maxDd) : (totalPnl > 0 ? 2.5 : 0);
  const sRec = Math.min(100, Math.max(0, (Math.min(recRatio, 3.0) / 3.0) * 100));
  const greenDays = days.filter(d => byDay[d] > 0).length;
  const sCons = days.length > 0 ? Math.min(100, (greenDays / days.length) * 100) : 0;

  const zella = trades.length ? ((sWin + sPf + sAvg + sRec + sCons) / 5) : 0;
  const zValEl = document.getElementById('zellaScoreVal');
  if (zValEl) {
    zValEl.textContent = zella.toFixed(2);
    const marker = document.getElementById('zellaMarker');
    if (marker) marker.style.left = Math.min(98, Math.max(0, zella)) + '%';
  }
  drawRadar([sWin, sPf, sAvg, sRec, sCons]);
};

// Пересчёт таблиц сделок в $ или %
const _baseRenderRecentOnly = renderRecentOnly;
renderRecentOnly = function(trades) {
  const sorted = [...trades].reverse();
  const recentBody = document.getElementById('recentTradesBody');
  if (!recentBody) return;
  recentBody.innerHTML = sorted.length === 0
    ? '<tr><td colspan="7" style="color:var(--text-muted);text-align:center;">Нет сделок.</td></tr>'
    : sorted.slice(0, 7).map(t => {
        const ret = Number(t.ret);
        return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.setup || '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>';
      }).join('');
};

const _baseRenderTables = renderTables;
renderTables = function(trades) {
  _baseRenderTables(trades);
  const sorted = [...trades].reverse();
  const allBody = document.getElementById('allTradesBody');
  if (allBody) {
    allBody.innerHTML = sorted.map(t => {
      const ret = Number(t.ret);
      return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.account || 'Main') + '</td><td>' + (t.session || '—') + '</td><td>' + (t.setup || '—') + '</td><td>' + (t.risk ? fmtVal(t.risk, false) : '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></td><td style="color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (t.note || '—') + '</td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>';
    }).join('');
  }
};

// --- 3. Перемещение и изменение размера виджетов на телефоне и ПК ---
function moveWidgetStep(id, dir) {
  const layout = getDashLayout();
  const idx = layout.findIndex(w => w.id === id);
  const nextIdx = idx + dir;
  if (idx === -1 || nextIdx < 0 || nextIdx >= layout.length) return;
  const tmp = layout[idx];
  layout[idx] = layout[nextIdx];
  layout[nextIdx] = tmp;
  saveDashLayout(layout);
  renderAll();
}

function toggleMobileWidgetSpan(id) {
  const layout = getDashLayout();
  const item = layout.find(w => w.id === id);
  if (!item) return;
  if (window.innerWidth <= 820) {
    item.mSpan = item.mSpan === 'm-span-1' ? 'm-span-2' : 'm-span-1';
  } else {
    item.span = SPAN_STEPS[(SPAN_STEPS.indexOf(item.span) + 1) % SPAN_STEPS.length];
  }
  saveDashLayout(layout);
  renderAll();
}

renderDashboardGrid = function(trades) {
  const grid = document.getElementById('dashGrid');
  if (!grid) return;
  grid.classList.toggle('editing', isEditDash);
  const layout = getDashLayout();
  const isMob = window.innerWidth <= 820;

  grid.innerHTML = layout.map((item, idx) => {
    const meta = WIDGET_CATALOG.find(c => c.id === item.id);
    const label = meta ? meta.title : item.id;
    const spanNum = item.span.replace('span-', '');
    const mCls = item.mSpan ? ' ' + item.mSpan : '';
    const sizeLabel = isMob ? (item.mSpan === 'm-span-1' ? '1/2' : '2/2') : (spanNum + '/12');
    const dragAttrs = isEditDash ? 'draggable="true" ondragstart="handleDragStart(event, \'' + item.id + '\')" ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleDrop(event, \'' + item.id + '\')"' : '';

    return '<div class="card dash-widget ' + item.span + mCls + '" ' + dragAttrs + '>' +
      '<div class="widget-toolbar">' +
        '<span>' + label + '</span>' +
        '<div class="wt-btns">' +
          '<button type="button" class="wt-btn" onclick="moveWidgetStep(\'' + item.id + '\', -1)" ' + (idx === 0 ? 'disabled style="opacity:0.35"' : '') + '>↑</button>' +
          '<button type="button" class="wt-btn" onclick="moveWidgetStep(\'' + item.id + '\', 1)" ' + (idx === layout.length - 1 ? 'disabled style="opacity:0.35"' : '') + '>↓</button>' +
          '<button type="button" class="wt-btn" onclick="toggleMobileWidgetSpan(\'' + item.id + '\')">↔ ' + sizeLabel + '</button>' +
          '<button type="button" class="wt-btn del" onclick="removeWidget(\'' + item.id + '\')">✕</button>' +
        '</div>' +
      '</div>' +
      buildWidgetInnerHtml(item.id) +
    '</div>';
  }).join('');

  renderKPIs(trades);
  renderCharts(trades);
  renderCalendar(trades);
  renderRecentOnly(trades);
  renderExtraWidgets(trades);
};

// --- 4. Постоянное запоминание пользователя в браузере (localStorage) ---
initApp = async function() {
  applySavedTheme();
  updateDisplayModeBtn();
  startSessionClock();
  const cfg = window.CONFIG || {};
  if (!window.supabase || !window.Chart) { setTimeout(initApp, 150); return; }

  const isGuestDemo = localStorage.getItem('ice_demo_guest') === '1' || sessionStorage.getItem('ice_demo_guest') === '1';

  if (!cfg.url || !cfg.key) {
    if (!isGuestDemo) { window.location.href = './login.html'; return; }
    localStorage.setItem('ice_demo_guest', '1');
    isDemo = true;
    const demoBtn = document.getElementById('btnDemo');
    if (demoBtn) demoBtn.classList.add('active-demo');
    renderUserProfile();
    await loadTrades();
    return;
  }

  sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  });

  const { data } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    currentUser = data.session.user;
    localStorage.setItem('ice_last_user_email', currentUser.email || '');
    renderUserProfile();
    await loadTrades();
  } else if (isGuestDemo) {
    localStorage.setItem('ice_demo_guest', '1');
    isDemo = true;
    const demoBtn = document.getElementById('btnDemo');
    if (demoBtn) demoBtn.classList.add('active-demo');
    renderUserProfile();
    await loadTrades();
  } else {
    window.location.href = './login.html';
  }
};

handleLogout = async function() {
  localStorage.removeItem('ice_demo_guest');
  sessionStorage.removeItem('ice_demo_guest');
  if (sb) await sb.auth.signOut();
  window.location.href = './login.html';
};
// --- Расчёт процентов в форме создания и редактирования сделки ---
var currentFormOutcome = 'Win';

function getAccountCapitalByName(accName) {
  const props = getPropAccounts();
  if (accName && accName !== 'ALL') {
    const found = props.find(a => a.name.toLowerCase() === accName.trim().toLowerCase());
    if (found && found.size > 0) return Number(found.size);
  }
  return getBaseCapital();
}

function setTradeOutcome(outcome, btnEl) {
  currentFormOutcome = outcome;
  document.querySelectorAll('.out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));
  if (btnEl) {
    btnEl.classList.add('active', outcome.toLowerCase());
  }
  recalcTradeForm('outcome');
}

function recalcTradeForm(source) {
  const cap = getAccountCapitalByName(document.getElementById('fAccount')?.value);
  const riskPctEl = document.getElementById('fRiskPct');
  const riskUsdEl = document.getElementById('fRisk');
  const rrEl = document.getElementById('fRr');
  const retPctEl = document.getElementById('fRetPct');
  const retUsdEl = document.getElementById('fRet');

  let riskPct = parseFloat(riskPctEl.value);
  let riskUsd = parseFloat(riskUsdEl.value);
  let rr = parseFloat(rrEl.value);
  let retPct = parseFloat(retPctEl.value);
  let retUsd = parseFloat(retUsdEl.value);

  if (source === 'riskPct' && !isNaN(riskPct)) {
    riskUsd = +(cap * (riskPct / 100)).toFixed(2);
    riskUsdEl.value = riskUsd;
  } else if (source === 'riskUsd' && !isNaN(riskUsd)) {
    riskPct = +((riskUsd / cap) * 100).toFixed(2);
    riskPctEl.value = riskPct;
  }

  if (source === 'retPct' && !isNaN(retPct)) {
    retUsd = +(cap * (retPct / 100)).toFixed(2);
    retUsdEl.value = retUsd;
    if (!isNaN(riskPct) && riskPct > 0) {
      rrEl.value = +(Math.abs(retPct) / riskPct).toFixed(2);
    }
    return;
  }

  if (source === 'retUsd' && !isNaN(retUsd)) {
    retPct = +((retUsd / cap) * 100).toFixed(2);
    retPctEl.value = retPct;
    if (!isNaN(riskUsd) && riskUsd > 0) {
      rrEl.value = +(Math.abs(retUsd) / riskUsd).toFixed(2);
    }
    return;
  }

  if (!isNaN(riskPct) && riskPct > 0) {
    if (currentFormOutcome === 'BE') {
      retPct = 0;
    } else if (currentFormOutcome === 'Loss') {
      retPct = -Math.abs(riskPct);
    } else if (!isNaN(rr)) {
      retPct = +(riskPct * rr).toFixed(2);
    }
    if (!isNaN(retPct)) {
      retPctEl.value = retPct;
      retUsdEl.value = +(cap * (retPct / 100)).toFixed(2);
    }
  }
}

function recalcEditForm(source) {
  const cap = getAccountCapitalByName(document.getElementById('edAccount')?.value);
  const riskPctEl = document.getElementById('edRiskPct');
  const riskUsdEl = document.getElementById('edRisk');
  const rrEl = document.getElementById('edRr');
  const retPctEl = document.getElementById('edRetPct');
  const retUsdEl = document.getElementById('edRet');

  let riskPct = parseFloat(riskPctEl.value);
  let riskUsd = parseFloat(riskUsdEl.value);
  let rr = parseFloat(rrEl.value);
  let retPct = parseFloat(retPctEl.value);
  let retUsd = parseFloat(retUsdEl.value);

  if (source === 'riskPct' && !isNaN(riskPct)) {
    riskUsd = +(cap * (riskPct / 100)).toFixed(2);
    riskUsdEl.value = riskUsd;
  } else if (source === 'riskUsd' && !isNaN(riskUsd)) {
    riskPct = +((riskUsd / cap) * 100).toFixed(2);
    riskPctEl.value = riskPct;
  }

  if (source === 'retPct' && !isNaN(retPct)) {
    retUsdEl.value = +(cap * (retPct / 100)).toFixed(2);
    return;
  }

  if (source === 'retUsd' && !isNaN(retUsd)) {
    retPctEl.value = +((retUsd / cap) * 100).toFixed(2);
    return;
  }

  if (!isNaN(riskPct) && riskPct > 0 && !isNaN(rr)) {
    const sign = (!isNaN(retUsd) && retUsd < 0) || (!isNaN(retPct) && retPct < 0) ? -1 : 1;
    const calcPct = +(sign * riskPct * Math.abs(rr)).toFixed(2);
    retPctEl.value = calcPct;
    retUsdEl.value = +(cap * (calcPct / 100)).toFixed(2);
  }
}

// Подставляем % при открытии карточки редактирования сделки
const _prevOpenTradeDrawer = openTradeDrawer;
openTradeDrawer = function(id) {
  _prevOpenTradeDrawer(id);
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;
  const cap = getAccountCapitalByName(trade.account);
  const ret = Number(trade.ret || 0);
  const risk = Number(trade.risk || 0);

  const edRetPct = document.getElementById('edRetPct');
  const edRiskPct = document.getElementById('edRiskPct');
  if (edRetPct) edRetPct.value = cap > 0 ? +((ret / cap) * 100).toFixed(2) : '';
  if (edRiskPct) edRiskPct.value = (cap > 0 && risk > 0) ? +((risk / cap) * 100).toFixed(2) : '';

  const badge = document.getElementById('dwOutcomeBadge');
  if (badge) badge.textContent = (ret >= 0 ? 'WIN ' : 'LOSS ') + fmtExact(ret, true);
};

// Умный импорт со старого дневника (распознаёт % и RR из полей и заметок)
normalizeImportedTrade = function(row) {
  const getVal = (keys) => {
    for (const k of keys) {
      for (const rk of Object.keys(row)) {
        if (rk.toLowerCase().trim() === k.toLowerCase()) {
          const v = row[rk];
          if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
        }
      }
    }
    return '';
  };

  let rawDate = getVal(['date', 'дата', 'open_date', 'close_date', 'time', 'created_at']);
  if (rawDate.includes('T')) rawDate = rawDate.split('T')[0];
  if (/^\d{2}\.\d{2}\.\d{4}/.test(rawDate)) {
    const p = rawDate.slice(0, 10).split('.');
    rawDate = p[2] + '-' + p[1] + '-' + p[0];
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) rawDate = new Date().toISOString().slice(0, 10);

  const pair = (getVal(['pair', 'symbol', 'ticker', 'asset', 'инструмент', 'пара']) || 'UNKNOWN').toUpperCase();
  const dirRaw = getVal(['dir', 'direction', 'side', 'type', 'направление']).toLowerCase();
  const dir = (dirRaw.includes('short') || dirRaw.includes('sell') || dirRaw.includes('шорт')) ? 'Short' : 'Long';
  const note = getVal(['note', 'notes', 'comment', 'заметка', 'комментарий']) || '';
  const account = getVal(['account', 'счет', 'счёт']) || 'Main';
  const cap = getAccountCapitalByName(account);

  // Достаём RR и Риск % из колонок или текста заметки (как на скриншоте "RR: 2", "Ризик, %: 1.0%")
  let rr = parseFloat(getVal(['rr', 'r:r', 'r_r', 'r']).replace(/[^\d.-]/g, ''));
  if (isNaN(rr)) {
    const mRr = note.match(/RR\s*:\s*([0-9.,-]+)/i);
    if (mRr) rr = parseFloat(mRr[1].replace(',', '.'));
  }

  let riskPct = parseFloat(getVal(['risk_pct', 'risk%', 'риск%']).replace(/[^\d.-]/g, ''));
  if (isNaN(riskPct)) {
    const mRisk = note.match(/Ри[зс]ик[^:]*:\s*([0-9.,]+)/i);
    if (mRisk) riskPct = parseFloat(mRisk[1].replace(',', '.'));
  }

  const rawRetField = getVal(['ret', 'pnl', 'net_pnl', 'profit', 'result', 'профит', 'прибыль', 'результат']);
  const isPercentValue = rawRetField.includes('%') || (!isNaN(riskPct) && !isNaN(rr) && Math.abs(parseFloat(rawRetField)) <= 25);
  const parsedNum = parseFloat(rawRetField.replace(/[^\d.-]/g, '')) || 0;

  let retUsd = parsedNum;
  if (isPercentValue && parsedNum !== 0) {
    retUsd = +(cap * (parsedNum / 100)).toFixed(2);
  }

  const riskUsdRaw = parseFloat(getVal(['risk', 'риск']).replace(/[^\d.-]/g, ''));
  const riskUsd = !isNaN(riskUsdRaw) ? riskUsdRaw : (!isNaN(riskPct) ? +(cap * (riskPct / 100)).toFixed(2) : null);

  return {
    date: rawDate,
    pair: pair,
    dir: dir,
    ret: retUsd,
    outcome: retUsd > 0 ? 'Win' : (retUsd < 0 ? 'Loss' : 'BE'),
    risk: riskUsd,
    rr: !isNaN(rr) ? rr : null,
    session: getVal(['session', 'сессия']) || 'New York',
    setup: getVal(['setup', 'strategy', 'model', 'сетап', 'стратегия']) || '',
    account: account,
    note: note,
    photos: []
  };
};
// --- Мобильная шапка с кнопкой профиля и доступа ко всем разделам ---
(function setupMobileHeader() {
  const topbar = document.querySelector('.topbar');
  const heading = document.getElementById('pageHeading');
  if (!topbar || !heading || document.getElementById('mobProfileBtn')) return;

  const headRow = document.createElement('div');
  headRow.className = 'topbar-head-row';
  topbar.insertBefore(headRow, heading);
  headRow.appendChild(heading);

  const profBtn = document.createElement('button');
  profBtn.type = 'button';
  profBtn.id = 'mobProfileBtn';
  profBtn.className = 'mobile-profile-btn';
  profBtn.textContent = getInitials(getProfileData().fullName);
  profBtn.title = 'Профиль, настройки и разделы';
  profBtn.onclick = function(e) { toggleProfileMenu(e); };
  headRow.appendChild(profBtn);

  // Добавляем в меню профиля быстрые ссылки на План дня, Правила и Заметки для телефона
  const menuList = document.querySelector('.pp-menu-list');
  if (menuList && !document.getElementById('ppMobSections')) {
    const extra = document.createElement('div');
    extra.id = 'ppMobSections';
    extra.style.borderBottom = '1px solid #1a2030';
    extra.style.paddingBottom = '6px';
    extra.style.marginBottom = '4px';
    extra.innerHTML =
      '<button type="button" class="pp-menu-item" onclick="closeProfileMenu(); switchTab(\'dayplan\')"><span>План дня</span></button>' +
      '<button type="button" class="pp-menu-item" onclick="closeProfileMenu(); switchTab(\'rules\')"><span>Правила</span></button>' +
      '<button type="button" class="pp-menu-item" onclick="closeProfileMenu(); switchTab(\'notebook\')"><span>Заметки</span></button>';
    menuList.insertBefore(extra, menuList.firstChild);
  }
})();
// --- Мобильный интерфейс в стиле TradeZella (шапка + Start my day + меню ≡) ---
(function buildTradeZellaMobileUI() {
  const topbar = document.querySelector('.topbar');
  const heading = document.getElementById('pageHeading');
  const mainEl = document.querySelector('.main');
  const subheader = document.querySelector('.subheader');
  const sidebar = document.querySelector('.sidebar');
  if (!topbar || !heading || !mainEl || document.getElementById('mobTopBarBuilt')) return;

  // Затемнение фона при открытом мобильном меню
  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  backdrop.id = 'mobSidebarBackdrop';
  backdrop.onclick = closeMobileSidebar;
  document.body.appendChild(backdrop);

  // Верхняя строка: ≡ Dashboard + круглые кнопки справа
  const headRow = document.createElement('div');
  headRow.className = 'topbar-head-row';
  headRow.id = 'mobTopBarBuilt';

  const leftBox = document.createElement('div');
  leftBox.className = 'mob-left-title';
  leftBox.innerHTML = '<button type="button" class="mob-burger-btn" onclick="toggleMobileSidebar()" title="Меню">' +
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>' +
  '</button>';
  leftBox.appendChild(heading);

  const rightBox = document.createElement('div');
  rightBox.className = 'mob-top-actions';
  rightBox.innerHTML =
    '<button type="button" class="mob-circle-btn" id="mobFilterToggleBtn" onclick="toggleMobileFilters()" title="Фильтры">' +
      '<svg viewBox="0 0 24 24"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>' +
    '</button>' +
    '<button type="button" class="mob-circle-btn" onclick="switchTab(\'prop\')" title="Счета и лимиты">' +
      '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>' +
    '</button>' +
    '<button type="button" class="mob-circle-btn" id="mobEditWidgetBtn" onclick="toggleEditDashboard()" title="Настроить виджеты">' +
      '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>' +
    '</button>';

  headRow.appendChild(leftBox);
  headRow.appendChild(rightBox);
  topbar.insertBefore(headRow, topbar.firstChild);

  // Фиолетовая кнопка "Start my day" + переключатель "$ / %" под шапкой
  const actionBar = document.createElement('div');
  actionBar.className = 'mob-action-bar';
  actionBar.innerHTML =
    '<button type="button" class="mob-start-day-btn" onclick="switchTab(\'dayplan\')">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/></svg>' +
      '<span>Start my day</span>' +
    '</button>' +
    '<button type="button" class="mob-mode-box" id="mobModeBoxBtn" onclick="toggleDisplayMode()" title="Переключить $ / %">' +
      (displayMode === 'PCT' ? '%' : '$') +
    '</button>';

  if (subheader) {
    mainEl.insertBefore(actionBar, subheader);
  }

  // Закрываем мобильное меню при клике на любой пункт навигации
  if (sidebar) {
    sidebar.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', closeMobileSidebar);
    });
  }
})();

function toggleMobileSidebar() {
  const sbEl = document.querySelector('.sidebar');
  const bd = document.getElementById('mobSidebarBackdrop');
  if (!sbEl) return;
  const open = sbEl.classList.toggle('mob-open');
  if (bd) bd.classList.toggle('open', open);
}

function closeMobileSidebar() {
  const sbEl = document.querySelector('.sidebar');
  const bd = document.getElementById('mobSidebarBackdrop');
  if (sbEl) sbEl.classList.remove('mob-open');
  if (bd) bd.classList.remove('open');
}

function toggleMobileFilters() {
  const ctrl = document.querySelector('.topbar-controls');
  const btn = document.getElementById('mobFilterToggleBtn');
  if (!ctrl) return;
  const isOpen = ctrl.classList.toggle('mob-filters-open');
  if (btn) btn.classList.toggle('active', isOpen);
}

const _prevUpdateDisplayModeBtn = updateDisplayModeBtn;
updateDisplayModeBtn = function() {
  _prevUpdateDisplayModeBtn();
  const mBox = document.getElementById('mobModeBoxBtn');
  if (mBox) {
    mBox.textContent = displayMode === 'PCT' ? '%' : '$';
    mBox.classList.toggle('active', displayMode === 'PCT');
  }
};
// --- Финальная полировка мобильной шапки и заголовков ---
(function polishMobileHeader() {
  const rightBox = document.querySelector('.mob-top-actions');
  const oldProfBtn = document.getElementById('mobProfileBtn');
  if (rightBox && oldProfBtn) {
    rightBox.appendChild(oldProfBtn);
  }
})();

const _prevSwitchTab = switchTab;
switchTab = function(tab, el) {
  _prevSwitchTab(tab, el);

  const titles = {
    dashboard: 'Dashboard',
    trades: 'Trade View',
    news: 'News & Sessions',
    prop: window.innerWidth <= 820 ? 'Счета и лимиты' : 'Счета и проп-лимиты',
    dayplan: 'План дня',
    rules: 'Правила',
    notebook: 'Заметки'
  };
  const h = document.getElementById('pageHeading');
  if (h) h.textContent = titles[tab] || 'Dashboard';

  // Показываем кнопку "Start my day" только на Dashboard
  const actionBar = document.querySelector('.mob-action-bar');
  if (actionBar) {
    actionBar.style.display = (window.innerWidth <= 820 && tab === 'dashboard') ? 'flex' : 'none';
  }
};
// --- Финальная чистка мобильной шапки: убрать IC и Start my day, добавить $ / % вправо ---
(function cleanMobileTopbar() {
  const oldProf = document.getElementById('mobProfileBtn');
  if (oldProf) oldProf.remove();

  const oldBar = document.querySelector('.mob-action-bar');
  if (oldBar) oldBar.remove();

  const rightBox = document.querySelector('.mob-top-actions');
  if (rightBox && !document.getElementById('mobModeCircleBtn')) {
    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.id = 'mobModeCircleBtn';
    modeBtn.className = 'mob-circle-btn' + (displayMode === 'PCT' ? ' active' : '');
    modeBtn.textContent = displayMode === 'PCT' ? '%' : '$';
    modeBtn.title = 'Переключить $ / %';
    modeBtn.onclick = toggleDisplayMode;
    rightBox.insertBefore(modeBtn, rightBox.firstChild);
  }
})();

const _finalUpdateDisplayModeBtn = updateDisplayModeBtn;
updateDisplayModeBtn = function() {
  _finalUpdateDisplayModeBtn();
  const btn = document.getElementById('mobModeCircleBtn');
  if (btn) {
    btn.textContent = displayMode === 'PCT' ? '%' : '$';
    btn.classList.toggle('active', displayMode === 'PCT');
  }
};
// --- Свайп слева направо для открытия сайдбара на телефоне ---
(function initSidebarSwipe() {
  let touchStartX = 0;
  let touchStartY = 0;

  document.addEventListener('touchstart', function(e) {
    if (window.innerWidth > 820 || e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchend', function(e) {
    if (window.innerWidth > 820 || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);

    // Игнорируем вертикальный скролл и горизонтальный скролл таблиц
    if (dy > 55) return;

    const sbEl = document.querySelector('.sidebar');
    if (!sbEl) return;

    // Свайп слева направо (старт из левой зоны экрана до 65px, длина свайпа > 55px) -> открыть меню
    if (!sbEl.classList.contains('mob-open') && touchStartX <= 65 && dx > 55) {
      toggleMobileSidebar();
    }
    // Свайп справа налево при открытом меню -> закрыть меню
    else if (sbEl.classList.contains('mob-open') && dx < -55) {
      closeMobileSidebar();
    }
  }, { passive: true });
})();
// --- Обновление карточки живого результата в окне новой сделки ---
function updateTradeHeroCard() {
  const pctEl = document.getElementById('tsHeroPct');
  const usdEl = document.getElementById('tsHeroUsd');
  const lineEl = document.getElementById('tsSparkLine');
  const areaEl = document.getElementById('tsSparkArea');
  if (!pctEl) return;

  const pct = parseFloat(document.getElementById('fRetPct')?.value) || 0;
  const usd = parseFloat(document.getElementById('fRet')?.value) || 0;
  const acc = document.getElementById('fAccount')?.value || 'Main';
  const cur = String.fromCharCode(36);

  const sign = pct > 0 ? '+' : (pct < 0 ? '-' : '+');
  pctEl.textContent = sign + Math.abs(pct).toFixed(2) + '%';

  const uSign = usd >= 0 ? '+' : '-';
  if (usdEl) usdEl.textContent = uSign + cur + Math.abs(usd).toFixed(2) + ' · Счёт: ' + acc;

  pctEl.classList.remove('pos', 'neg', 'be');
  if (pct > 0 || usd > 0) {
    pctEl.classList.add('pos');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8');
      lineEl.setAttribute('stroke', '#10b981');
    }
    if (areaEl) {
      areaEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8 L136,52 L4,52 Z');
      areaEl.setAttribute('fill', 'url(#tsGradGreen)');
    }
  } else if (pct < 0 || usd < 0) {
    pctEl.classList.add('neg');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46');
      lineEl.setAttribute('stroke', '#ef4444');
    }
    if (areaEl) {
      areaEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46 L136,52 L4,52 Z');
      areaEl.setAttribute('fill', 'url(#tsGradRed)');
    }
  } else {
    pctEl.classList.add('be');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,28 L136,28');
      lineEl.setAttribute('stroke', '#60a5fa');
    }
    if (areaEl) areaEl.setAttribute('d', '');
  }
}

function previewTradeSlot(e, labelSpanId) {
  const file = e.target.files[0];
  const span = document.getElementById(labelSpanId);
  if (!span) return;
  const slot = span.closest('.ts-shot-slot');
  if (file) {
    span.textContent = '✓ ' + file.name.slice(0, 12);
    if (slot) slot.classList.add('has-file');
  } else {
    span.textContent = labelSpanId.includes('Exit') ? 'Выход' : 'Вход';
    if (slot) slot.classList.remove('has-file');
  }
}

const _prevRecalcTradeForm = recalcTradeForm;
recalcTradeForm = function(source) {
  _prevRecalcTradeForm(source);
  updateTradeHeroCard();
};

const _prevOpenTradeModalHero = openTradeModal;
openTradeModal = function(presetDate) {
  _prevOpenTradeModalHero(presetDate);
  currentFormOutcome = 'Win';
  document.querySelectorAll('.out-pill').forEach(b => {
    b.classList.remove('active', 'win', 'loss', 'be');
    if (b.dataset.out === 'Win') b.classList.add('active', 'win');
  });
  const rPct = document.getElementById('fRiskPct');
  if (rPct && !rPct.value) rPct.value = '1';
  recalcTradeForm('riskPct');
  updateTradeHeroCard();
};
// --- Живая карточка результата в окне редактирования старых сделок ---
var currentEditOutcome = 'Win';

function updateEditHeroCard() {
  const pctEl = document.getElementById('edHeroPct');
  const usdEl = document.getElementById('edHeroUsd');
  const lineEl = document.getElementById('edSparkLine');
  const areaEl = document.getElementById('edSparkArea');
  if (!pctEl) return;

  const pct = parseFloat(document.getElementById('edRetPct')?.value) || 0;
  const usd = parseFloat(document.getElementById('edRet')?.value) || 0;
  const acc = document.getElementById('edAccount')?.value || 'Main';
  const cur = String.fromCharCode(36);

  const sign = pct > 0 ? '+' : (pct < 0 ? '-' : '+');
  pctEl.textContent = sign + Math.abs(pct).toFixed(2) + '%';

  const uSign = usd >= 0 ? '+' : '-';
  if (usdEl) usdEl.textContent = uSign + cur + Math.abs(usd).toFixed(2) + ' · Счёт: ' + acc;

  pctEl.classList.remove('pos', 'neg', 'be');
  document.querySelectorAll('.ed-out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));

  if (pct > 0 || usd > 0) {
    pctEl.classList.add('pos');
    document.querySelector('.ed-out-pill[data-out="Win"]')?.classList.add('active', 'win');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8');
      lineEl.setAttribute('stroke', '#10b981');
    }
    if (areaEl) {
      areaEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8 L136,52 L4,52 Z');
      areaEl.setAttribute('fill', 'url(#tsGradGreen)');
    }
  } else if (pct < 0 || usd < 0) {
    pctEl.classList.add('neg');
    document.querySelector('.ed-out-pill[data-out="Loss"]')?.classList.add('active', 'loss');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46');
      lineEl.setAttribute('stroke', '#ef4444');
    }
    if (areaEl) {
      areaEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46 L136,52 L4,52 Z');
      areaEl.setAttribute('fill', 'url(#tsGradRed)');
    }
  } else {
    pctEl.classList.add('be');
    document.querySelector('.ed-out-pill[data-out="BE"]')?.classList.add('active', 'be');
    if (lineEl) {
      lineEl.setAttribute('d', 'M4,28 L136,28');
      lineEl.setAttribute('stroke', '#60a5fa');
    }
    if (areaEl) areaEl.setAttribute('d', '');
  }
}

function setEditOutcome(outcome, btnEl) {
  currentEditOutcome = outcome;
  const cap = getAccountCapitalByName(document.getElementById('edAccount')?.value);
  const riskPct = parseFloat(document.getElementById('edRiskPct')?.value) || 1;
  const rr = Math.abs(parseFloat(document.getElementById('edRr')?.value) || 1);
  const retPctEl = document.getElementById('edRetPct');
  const retUsdEl = document.getElementById('edRet');

  let newPct = 0;
  if (outcome === 'Win') newPct = +(riskPct * rr).toFixed(2);
  else if (outcome === 'Loss') newPct = -Math.abs(riskPct);

  if (retPctEl) retPctEl.value = newPct;
  if (retUsdEl) retUsdEl.value = +(cap * (newPct / 100)).toFixed(2);
  updateEditHeroCard();
}

const _prevRecalcEditForm = recalcEditForm;
recalcEditForm = function(source) {
  _prevRecalcEditForm(source);
  updateEditHeroCard();
};

const _prevOpenTradeDrawerHero = openTradeDrawer;
openTradeDrawer = function(id) {
  _prevOpenTradeDrawerHero(id);
  renderDrawerShots(activeDrawerTrade);
  renderDrawerHistory(activeDrawerTrade);
  updateEditHeroCard();
};
// --- Безопасное открытие старой сделки в новом окне ---
openTradeDrawer = function(id) {
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;
  activeDrawerTrade = trade;

  const pairEl = document.getElementById('dwPairTitle');
  const subEl = document.getElementById('dwSubDate');
  if (pairEl) pairEl.textContent = trade.pair || 'TRADE';
  if (subEl) subEl.textContent = (trade.date || '') + ' · ' + (trade.session || 'No session');

  const setVal = (elId, val) => {
    const el = document.getElementById(elId);
    if (el) el.value = val;
  };

  setVal('edId', trade.id);
  setVal('edDate', trade.date || '');
  setVal('edPair', trade.pair || '');
  setVal('edDir', trade.dir || 'Long');
  setVal('edRet', trade.ret ?? 0);
  setVal('edRisk', trade.risk || '');
  setVal('edRr', trade.rr || '');
  setVal('edSession', trade.session || 'New York');
  setVal('edSetup', trade.setup || '');
  setVal('edAccount', trade.account || 'Main');
  setVal('edNote', trade.note || '');

  const cap = getAccountCapitalByName(trade.account);
  const ret = Number(trade.ret || 0);
  const risk = Number(trade.risk || 0);
  setVal('edRetPct', cap > 0 ? +((ret / cap) * 100).toFixed(2) : '');
  setVal('edRiskPct', (cap > 0 && risk > 0) ? +((risk / cap) * 100).toFixed(2) : '');

  switchDrawerTab('edit', document.querySelector('.dw-tab'));
  if (typeof initCustomSelects === 'function') initCustomSelects();
  if (typeof renderDrawerShots === 'function') renderDrawerShots(trade);
  if (typeof renderDrawerHistory === 'function') renderDrawerHistory(trade);
  if (typeof updateEditHeroCard === 'function') updateEditHeroCard();

  const backdrop = document.getElementById('tradeDrawerBackdrop');
  if (backdrop) backdrop.classList.add('open');
};


initApp();