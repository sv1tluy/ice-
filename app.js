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
var displayMode = localStorage.getItem('ice_display_mode') || 'USD';
var currentFormOutcome = 'Win';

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

// --- Форматирование $ / % и капитал ---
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

function getAccountCapitalByName(accName) {
  const props = getPropAccounts();
  if (accName && accName !== 'ALL') {
    const found = props.find(a => a.name.toLowerCase() === accName.trim().toLowerCase());
    if (found && found.size > 0) return Number(found.size);
  }
  return getBaseCapital();
}

function fmtVal(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') {
    return sign + ((abs / getBaseCapital()) * 100).toFixed(2) + '%';
  }
  const cur = String.fromCharCode(36);
  return abs >= 1000 ? sign + cur + (abs / 1000).toFixed(2) + 'K' : sign + cur + abs.toFixed(2);
}

function fmtExact(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') {
    return sign + ((abs / getBaseCapital()) * 100).toFixed(2) + '%';
  }
  const cur = String.fromCharCode(36);
  return sign + cur + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMoney(n) { return fmtVal(n, false); }

function toggleDisplayMode() {
  displayMode = displayMode === 'USD' ? 'PCT' : 'USD';
  localStorage.setItem('ice_display_mode', displayMode);
  updateDisplayModeBtn();
  renderAll();
}

function updateDisplayModeBtn() {
  const btn = document.getElementById('btnDisplayMode');
  if (btn) {
    btn.textContent = displayMode === 'PCT' ? 'Режим: %' : 'Режим: $';
    btn.classList.toggle('active-demo', displayMode === 'PCT');
  }
  const mBtn = document.getElementById('mobModeCircleBtn');
  if (mBtn) {
    mBtn.textContent = displayMode === 'PCT' ? '%' : '$';
    mBtn.classList.toggle('active', displayMode === 'PCT');
  }
}

// --- Профиль пользователя ---
function getProfileData() {
  const saved = localStorage.getItem('ice_user_profile');
  if (saved) { try { return JSON.parse(saved); } catch (e) {} }
  const emailName = currentUser && currentUser.email ? currentUser.email.split('@')[0] : 'Ice';
  return { fullName: emailName, handle: 'ice', customHandle: false };
}

function getInitials(name) {
  const parts = (name || 'IC').trim().split(/\s+/);
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : (name || 'IC').slice(0, 2).toUpperCase();
}

function renderUserProfile() {
  const p = getProfileData();
  const initials = getInitials(p.fullName);
  const handleStr = '@' + p.handle.replace(/^@+/, '');
  [['sbAvatar', initials], ['ppAvatar', initials], ['sbUserName', p.fullName], ['ppUserName', p.fullName], ['sbUserHandle', handleStr], ['ppUserHandle', handleStr]].forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });
  const banner = document.getElementById('ppHandleBanner');
  const desc = document.getElementById('ppHandleDesc');
  if (banner) banner.style.display = p.customHandle ? 'none' : 'flex';
  if (desc) desc.textContent = "You're " + handleStr + " for now. Pick the handle people use to find and mention you.";
}

function toggleProfileMenu(e) { if (e) e.stopPropagation(); document.getElementById('profilePopover')?.classList.toggle('open'); }
function closeProfileMenu() { document.getElementById('profilePopover')?.classList.remove('open'); }
document.addEventListener('click', function(e) {
  const pop = document.getElementById('profilePopover');
  if (pop && pop.classList.contains('open') && !pop.contains(e.target)) pop.classList.remove('open');
  document.querySelectorAll('.cselect-wrap.open').forEach(w => w.classList.remove('open'));
});

function openProfileSettings() {
  closeProfileMenu();
  const p = getProfileData();
  document.getElementById('setFullName').value = p.fullName;
  document.getElementById('setHandle').value = p.handle.replace(/^@+/, '');
  document.getElementById('setEmailReadonly').value = currentUser ? currentUser.email : 'Demo Guest';
  document.getElementById('profileSettingsModal').classList.add('open');
}
function closeProfileSettings() { document.getElementById('profileSettingsModal').classList.remove('open'); }
function saveProfileSettings(e) {
  e.preventDefault();
  const fullName = document.getElementById('setFullName').value.trim() || 'Ice';
  const handle = document.getElementById('setHandle').value.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';
  localStorage.setItem('ice_user_profile', JSON.stringify({ fullName, handle, customHandle: true }));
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
function applySavedTheme() { const s = localStorage.getItem('ice_accent_theme'); if (s) document.body.classList.add(s); }
function toggleFullScreen() { !document.fullscreenElement ? document.documentElement.requestFullscreen().catch(() => {}) : document.exitFullscreen().catch(() => {}); }
function openHelpModal() { closeProfileMenu(); document.getElementById('helpModal').classList.add('open'); }
function closeHelpModal() { document.getElementById('helpModal').classList.remove('open'); }
function openPlanModal() { closeProfileMenu(); document.getElementById('planModal').classList.add('open'); }
function closePlanModal() { document.getElementById('planModal').classList.remove('open'); }

// --- News & Sessions ---
function startSessionClock() { updateSessionClock(); if (clockInterval) clearInterval(clockInterval); clockInterval = setInterval(updateSessionClock, 1000); }
function updateSessionClock() {
  const utcEl = document.getElementById('scUtcTime');
  if (!utcEl) return;
  const now = new Date();
  const utcH = now.getUTCHours();
  utcEl.textContent = String(utcH).padStart(2, '0') + ':' + String(now.getUTCMinutes()).padStart(2, '0') + ':' + String(now.getUTCSeconds()).padStart(2, '0') + ' UTC';
  const localEl = document.getElementById('scLocalTime');
  if (localEl) localEl.textContent = 'Local: ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const day = now.getUTCDay();
  const isWeekend = (day === 6) || (day === 0 && utcH < 21) || (day === 5 && utcH >= 22);
  const badge = document.getElementById('scMarketBadge');
  if (badge) { badge.textContent = isWeekend ? 'WEEKEND CLOSED' : 'MARKETS OPEN'; badge.style.color = isWeekend ? '#f87171' : '#34d399'; }

  const markets = [
    { id: 'tok', name: 'Tokyo', tz: 'Asia/Tokyo', open: !isWeekend && utcH >= 0 && utcH < 9 },
    { id: 'syd', name: 'Sydney', tz: 'Australia/Sydney', open: !isWeekend && (utcH >= 22 || utcH < 7) },
    { id: 'lon', name: 'London', tz: 'Europe/London', open: !isWeekend && utcH >= 8 && utcH < 17 },
    { id: 'ny',  name: 'New York', tz: 'America/New_York', open: !isWeekend && utcH >= 13 && utcH < 22 }
  ];
  const listBox = document.getElementById('marketsListBox');
  if (listBox) {
    listBox.innerHTML = markets.map(m => {
      document.getElementById('pin-' + m.id)?.classList.toggle('open', m.open);
      let cityTime = '--:--';
      try { cityTime = now.toLocaleTimeString('en-GB', { timeZone: m.tz, hour: '2-digit', minute: '2-digit' }); } catch (e) {}
      return '<div class="market-row"><div class="market-name-row"><span>' + m.name + '</span><span class="market-dot ' + (m.open ? 'open' : '') + '"></span></div><div class="market-time">' + cityTime + ' · ' + (m.open ? '<span class="c-green">Open</span>' : 'Closed') + '</div></div>';
    }).join('');
  }
}

function renderSessionPerformance(trades) {
  const barsBox = document.getElementById('sessionBarsBox');
  const tbody = document.getElementById('sessionPerfTableBody');
  const bestEl = document.getElementById('bestSessionTitle');
  if (!barsBox || !tbody) return;
  const stats = ['Sydney', 'New York', 'London', 'Asia'].map(name => {
    const list = trades.filter(t => (t.session || '').toLowerCase() === name.toLowerCase());
    const pnl = list.reduce((s, t) => s + Number(t.ret || 0), 0);
    const wr = list.length ? ((list.filter(t => Number(t.ret) > 0).length / list.length) * 100).toFixed(1) + '%' : '—';
    return { name, pnl, count: list.length, wr };
  });
  const sorted = [...stats].sort((a, b) => b.pnl - a.pnl);
  const best = sorted[0];
  if (bestEl) bestEl.innerHTML = best && best.count > 0 ? 'Best: ' + best.name + ' · <span class="' + (best.pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(best.pnl) + '</span>' : 'Best: Нет данных';
  const maxAbs = Math.max(1, ...sorted.map(s => Math.abs(s.pnl)));
  barsBox.innerHTML = sorted.map(s => '<div class="sess-bar-row"><span style="color:var(--text-muted);">' + s.name + '</span><div class="sess-bar-track"><div class="sess-bar-fill ' + (s.pnl >= 0 ? 'pos' : 'neg') + '" style="width:' + Math.round((Math.abs(s.pnl) / maxAbs) * 100) + '%;"></div></div><b class="' + (s.pnl >= 0 ? 'c-blue' : 'c-red') + '" style="text-align:right;">' + fmtMoney(s.pnl) + '</b></div>').join('');
  tbody.innerHTML = sorted.map(s => '<tr><td><b>' + s.name + '</b></td><td class="' + (s.pnl > 0 ? 'c-blue' : (s.pnl < 0 ? 'c-red' : '')) + '"><b>' + fmtMoney(s.pnl) + '</b></td><td>' + s.wr + '</td><td>' + s.count + '</td></tr>').join('');
}

function getFallbackMacroCalendar() {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() + (now.getDay() === 0 ? -6 : 1 - now.getDay()));
  const isoAt = (dOff, h, m) => { const d = new Date(monday); d.setDate(monday.getDate() + dOff); d.setHours(h, m, 0, 0); return d.toISOString(); };
  return [
    { title: 'German Ifo Business Climate', country: 'EUR', date: isoAt(0, 9, 0), impact: 'Medium', forecast: '85.4', previous: '85.7' },
    { title: 'CB Consumer Confidence', country: 'USD', date: isoAt(0, 15, 0), impact: 'High', forecast: '112.9', previous: '111.7' },
    { title: 'Core Durable Goods Orders m/m', country: 'USD', date: isoAt(1, 13, 30), impact: 'Medium', forecast: '0.3%', previous: '0.2%' },
    { title: 'Unemployment Claims', country: 'USD', date: isoAt(3, 13, 30), impact: 'High', forecast: '223K', previous: '220K' },
    { title: 'Core PCE Price Index m/m', country: 'USD', date: isoAt(4, 13, 30), impact: 'High', forecast: '0.2%', previous: '0.3%' }
  ];
}

async function fetchWithTimeout(url, ms) {
  const c = new AbortController();
  const id = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); clearTimeout(id); return r; } catch (e) { clearTimeout(id); throw e; }
}

async function loadForexFactoryNews(forceRefresh) {
  const container = document.getElementById('ffNewsContainer');
  const subEl = document.getElementById('ffSourceSub');
  if (!container) return;
  if (!forceRefresh && ffEventsCache.length > 0) { renderForexFactoryNews(); return; }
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
      if (Array.isArray(json) && json.length > 0) { loaded = json; break; }
    } catch (e) {}
  }
  ffEventsCache = loaded || getFallbackMacroCalendar();
  if (subEl) subEl.textContent = loaded ? 'Forex Factory Live · This Week Schedule' : 'Macro Calendar · Weekly Key Releases';
  renderForexFactoryNews();
}

function resetNewsFilters() {
  document.getElementById('ffDayFilter').value = 'ALL';
  document.getElementById('ffCurrencyFilter').value = 'ALL';
  document.getElementById('ffImpactFilter').value = 'ALL';
  initCustomSelects();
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
  document.getElementById('ffTotalCount').textContent = filtered.length;
  document.getElementById('ffHighCount').textContent = filtered.filter(e => e.impact === 'High').length;
  document.getElementById('ffCurrCount').textContent = new Set(filtered.map(e => e.country).filter(Boolean)).size;
  document.getElementById('ffUpcomingCount').textContent = filtered.filter(e => e.date && new Date(e.date) > now).length;
  if (!filtered.length) { container.innerHTML = '<div class="sub-hint" style="padding:24px;text-align:center;">Нет событий. Нажмите Reset.</div>'; return; }
  let html = '', lastDayLabel = '';
  filtered.forEach(ev => {
    const dObj = ev.date ? new Date(ev.date) : null;
    const dayLabel = dObj && !isNaN(dObj) ? dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase() : 'SCHEDULED';
    if (dayLabel !== lastDayLabel) { lastDayLabel = dayLabel; html += '<div class="ff-day-divider">' + dayLabel + '</div>'; }
    const timeStr = dObj && !isNaN(dObj) ? dObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'All Day';
    const imp = ev.impact || 'Low';
    html += '<div class="ff-event-row"><span class="ff-time">' + timeStr + '</span><span class="ff-curr">' + (ev.country || '—') + '</span><span class="ff-title">' + (ev.title || 'Event') + '</span><span class="ff-impact ' + imp + '">' + imp + '</span><span class="ff-num">' + (ev.forecast || '—') + '</span><span class="ff-num">' + (ev.previous || '—') + '</span></div>';
  });
  container.innerHTML = html;
}
// --- Конструктор плиток Dashboard ---
function getDashLayout() {
  const saved = localStorage.getItem('ice_dash_layout');
  if (saved) { try { const p = JSON.parse(saved); if (Array.isArray(p) && p.length > 0) return p; } catch (e) {} }
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
}
function saveDashLayout(l) { localStorage.setItem('ice_dash_layout', JSON.stringify(l)); }

function toggleEditDashboard() {
  isEditDash = !isEditDash;
  document.getElementById('dashEditBar')?.classList.toggle('open', isEditDash);
  document.getElementById('btnEditDash')?.classList.toggle('active-demo', isEditDash);
  document.getElementById('mobEditWidgetBtn')?.classList.toggle('active', isEditDash);
  renderAll();
}
function resetDashLayout() { if (confirm('Вернуть расположение плиток по умолчанию?')) { localStorage.removeItem('ice_dash_layout'); renderAll(); } }
function removeWidget(id) { saveDashLayout(getDashLayout().filter(w => w.id !== id)); renderAll(); }
function addWidget(id) {
  const l = getDashLayout();
  if (l.some(w => w.id === id)) return;
  const m = WIDGET_CATALOG.find(c => c.id === id);
  l.push({ id, span: m ? m.defaultSpan : 'span-4' });
  saveDashLayout(l); renderCatalogList(); renderAll();
}
function moveWidgetStep(id, dir) {
  const l = getDashLayout();
  const idx = l.findIndex(w => w.id === id);
  const next = idx + dir;
  if (idx === -1 || next < 0 || next >= l.length) return;
  [l[idx], l[next]] = [l[next], l[idx]];
  saveDashLayout(l); renderAll();
}
function toggleMobileWidgetSpan(id) {
  const l = getDashLayout();
  const item = l.find(w => w.id === id);
  if (!item) return;
  if (window.innerWidth <= 820) item.mSpan = item.mSpan === 'm-span-1' ? 'm-span-2' : 'm-span-1';
  else item.span = SPAN_STEPS[(SPAN_STEPS.indexOf(item.span) + 1) % SPAN_STEPS.length];
  saveDashLayout(l); renderAll();
}
function openWidgetCatalog() { renderCatalogList(); document.getElementById('widgetCatalogModal').classList.add('open'); }
function closeWidgetCatalog() { document.getElementById('widgetCatalogModal').classList.remove('open'); }
function renderCatalogList() {
  const box = document.getElementById('catalogList');
  if (!box) return;
  const activeIds = new Set(getDashLayout().map(w => w.id));
  box.innerHTML = WIDGET_CATALOG.map(w => '<div class="catalog-item"><div><div style="font-weight:600;">' + w.title + '</div><div class="sub-hint">' + w.desc + '</div></div>' + (activeIds.has(w.id) ? '<button class="pill-btn" style="opacity:0.55;cursor:default;">✓ Добавлен</button>' : '<button class="btn-add-trade btn-inline" onclick="addWidget(\'' + w.id + '\')">+ Добавить</button>') + '</div>').join('');
}
function handleDragStart(e, id) { draggedWidgetId = id; e.dataTransfer.effectAllowed = 'move'; }
function handleDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }
function handleDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
function handleDrop(e, targetId) {
  e.preventDefault(); e.currentTarget.classList.remove('drag-over');
  if (!draggedWidgetId || draggedWidgetId === targetId) return;
  const l = getDashLayout();
  const fromIdx = l.findIndex(w => w.id === draggedWidgetId);
  const toIdx = l.findIndex(w => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return;
  const [moved] = l.splice(fromIdx, 1);
  l.splice(toIdx, 0, moved);
  draggedWidgetId = null; saveDashLayout(l); renderAll();
}

function buildWidgetInnerHtml(id) {
  const cur = String.fromCharCode(36);
  switch (id) {
    case 'kpi_pnl': return '<div class="kpi-card"><div><div class="kpi-label">Net P&L ⓘ</div><div class="kpi-value" id="kpiNetPnl">' + cur + '0.00</div></div><div class="kpi-icon-box">$</div></div>';
    case 'kpi_winrate': return '<div class="kpi-card"><div><div class="kpi-label">Trade win % ⓘ</div><div class="kpi-value" id="kpiWinRate">0.00%</div></div><div class="gauge-col"><canvas id="gaugeWinRate" width="84" height="48"></canvas><div class="gauge-counts"><span class="c-green" id="kpiWinsCount">0</span> · <span class="c-blue" id="kpiBeCount">0</span> · <span class="c-red" id="kpiLossCount">0</span></div></div></div>';
    case 'kpi_avg': return '<div class="kpi-card"><div><div class="kpi-label">Avg win/loss trade ⓘ</div><div class="kpi-value" id="kpiAvgWinLoss">0.00</div></div><div class="winloss-bar-wrap"><div class="winloss-bar"><div class="winloss-bar-fill" id="avgBarFill" style="width:50%"></div></div><div class="winloss-nums"><span class="c-green" id="kpiAvgWin">' + cur + '0</span><span class="c-red" id="kpiAvgLoss">-' + cur + '0</span></div></div></div>';
    case 'kpi_pf': return '<div class="kpi-card"><div><div class="kpi-label">Profit factor ⓘ</div><div class="kpi-value" id="kpiProfitFactor">0.00</div></div><div class="pf-gauge-box"><canvas id="gaugePf"></canvas></div></div>';
    case 'kpi_streak': return '<div class="kpi-card"><div><div class="kpi-label">Current streak ⓘ</div><div class="streak-wrap"><div><div class="streak-caption">DAYS</div><div class="streak-badge" id="streakDays">0</div></div><div class="streak-sub"><div class="c-green" id="bestDayStreak">0 best</div><div class="c-red" id="worstDayStreak">0 worst</div></div><div><div class="streak-caption">TRADES</div><div class="streak-badge" id="streakTrades">0</div></div></div></div></div>';
    case 'chart_cum': return '<div class="card-header"><span>Daily net cumulative P&L ⓘ</span></div><div class="chart-box"><canvas id="cumChart"></canvas></div>';
    case 'chart_radar': return '<div class="card-header"><span>Zella score ⓘ</span></div><div class="radar-box"><canvas id="radarChart"></canvas></div><div class="zella-footer"><div><div class="zella-caption">Your Zella Score</div><div class="zella-score-num" id="zellaScoreVal">0.00</div></div><div class="zella-bar-wrap"><div class="zella-gradient"><div class="zella-marker" id="zellaMarker" style="left:0%;"></div></div><div class="zella-ticks"><span>0</span><span>20</span><span>40</span><span>60</span><span>80</span><span>100</span></div></div></div>';
    case 'cal_main': return '<div class="cal-topbar"><div class="cal-nav"><button class="pill-btn" onclick="changeMonth(-1)">‹</button><div class="cal-month" id="calMonthLabel">Month Year</div><button class="pill-btn" onclick="changeMonth(1)">›</button><button class="pill-btn" onclick="changeMonth(0)">This month</button></div><div class="monthly-stats"><span>Monthly stats:</span><span class="stat-pill" id="monthPnlPill">' + cur + '0</span><span class="stat-pill" id="monthDaysPill">0 days</span></div></div><div class="cal-layout"><div><div class="cal-weekdays"><div class="cal-wd">Sun</div><div class="cal-wd">Mon</div><div class="cal-wd">Tue</div><div class="cal-wd">Wed</div><div class="cal-wd">Thu</div><div class="cal-wd">Fri</div><div class="cal-wd">Sat</div></div><div class="cal-days" id="calDaysGrid"></div></div><div class="weeks-col" id="weeksSummaryCol"></div></div>';
    case 'table_recent': return '<div class="card-header"><span>Recent trades</span><button class="pill-btn" onclick="openTradeModal()">+ Add</button></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Pair</th><th>Side</th><th>Setup</th><th>R:R</th><th>Net P&L</th><th></th></tr></thead><tbody id="recentTradesBody"></tbody></table></div>';
    case 'chart_daily': return '<div class="card-header"><span>Net daily P&L ⓘ</span></div><div class="chart-box"><canvas id="dailyBarChart"></canvas></div>';
    case 'extra_sessions': return '<div class="card-header"><span>Статистика по торговым сессиям</span></div><div id="sessionStatsBox" class="notes-list"></div>';
    case 'extra_setups': return '<div class="card-header"><span>Эффективность сетапов</span></div><div id="setupStatsBox" class="notes-list"></div>';
    case 'extra_bestworst': return '<div class="card-header"><span>Экстремумы и средний R:R</span></div><div id="bestWorstBox" class="dw-pair-stats"></div>';
    default: return '';
  }
}

function renderDashboardGrid(trades) {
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
      '<div class="widget-toolbar"><span>' + label + '</span><div class="wt-btns"><button type="button" class="wt-btn" onclick="moveWidgetStep(\'' + item.id + '\', -1)" ' + (idx === 0 ? 'disabled style="opacity:0.35"' : '') + '>↑</button><button type="button" class="wt-btn" onclick="moveWidgetStep(\'' + item.id + '\', 1)" ' + (idx === layout.length - 1 ? 'disabled style="opacity:0.35"' : '') + '>↓</button><button type="button" class="wt-btn" onclick="toggleMobileWidgetSpan(\'' + item.id + '\')">↔ ' + sizeLabel + '</button><button type="button" class="wt-btn del" onclick="removeWidget(\'' + item.id + '\')">✕</button></div></div>' +
      buildWidgetInnerHtml(item.id) + '</div>';
  }).join('');
  renderKPIs(trades); renderCharts(trades); renderCalendar(trades); renderRecentOnly(trades); renderExtraWidgets(trades);
}

// --- KPIs, Zella Score и графики ---
function renderKPIs(trades) {
  const totalPnl = trades.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wins = trades.filter(t => Number(t.ret) > 0);
  const losses = trades.filter(t => Number(t.ret) < 0);
  const bes = trades.filter(t => Number(t.ret) === 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const grossProfit = wins.reduce((s, t) => s + Number(t.ret), 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + Number(t.ret), 0));
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;
  const avgRatio = avgLoss > 0 ? (avgWin / avgLoss) : (avgWin > 0 ? 3.5 : 0);
  const pf = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 3.5 : 0);

  const pnlEl = document.getElementById('kpiNetPnl');
  if (pnlEl) { pnlEl.textContent = fmtExact(totalPnl, false); pnlEl.className = 'kpi-value ' + (totalPnl >= 0 ? 'pos' : 'neg'); }
  const wrEl = document.getElementById('kpiWinRate');
  if (wrEl) { wrEl.textContent = winRate.toFixed(2) + '%'; document.getElementById('kpiWinsCount').textContent = wins.length; document.getElementById('kpiBeCount').textContent = bes.length; document.getElementById('kpiLossCount').textContent = losses.length; }
  const avgEl = document.getElementById('kpiAvgWinLoss');
  if (avgEl) { avgEl.textContent = avgRatio.toFixed(2); document.getElementById('kpiAvgWin').textContent = fmtVal(avgWin, false); document.getElementById('kpiAvgLoss').textContent = '-' + fmtVal(avgLoss, false); document.getElementById('avgBarFill').style.width = ((avgWin + avgLoss) > 0 ? (avgWin / (avgWin + avgLoss)) * 100 : 50) + '%'; }
  const pfEl = document.getElementById('kpiProfitFactor');
  if (pfEl) pfEl.textContent = pf.toFixed(2);

  let curTradeStreak = 0;
  for (let i = trades.length - 1; i >= 0; i--) { if (Number(trades[i].ret) > 0) curTradeStreak++; else break; }
  if (document.getElementById('streakTrades')) document.getElementById('streakTrades').textContent = curTradeStreak;

  const byDay = {};
  trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.ret); });
  const days = Object.keys(byDay).sort();
  let curDayStreak = 0, bestDay = 0, worstDay = 0, tmpWin = 0, tmpLoss = 0, peak = 0, run = 0, maxDd = 0;
  days.forEach(d => {
    run += byDay[d]; if (run > peak) peak = run; if (peak - run > maxDd) maxDd = peak - run;
    if (byDay[d] > 0) { tmpWin++; tmpLoss = 0; bestDay = Math.max(bestDay, tmpWin); }
    else if (byDay[d] < 0) { tmpLoss++; tmpWin = 0; worstDay = Math.max(worstDay, tmpLoss); }
  });
  for (let i = days.length - 1; i >= 0; i--) { if (byDay[days[i]] > 0) curDayStreak++; else break; }
  if (document.getElementById('streakDays')) { document.getElementById('streakDays').textContent = curDayStreak; document.getElementById('bestDayStreak').textContent = bestDay + ' best'; document.getElementById('worstDayStreak').textContent = worstDay + ' worst'; }

  drawMiniGauges(winRate, pf);

  const sWin = Math.min(100, Math.max(0, (winRate / 75) * 100));
  const sPf = Math.min(100, Math.max(0, (Math.min(pf, 3.5) / 3.5) * 100));
  const sAvg = Math.min(100, Math.max(0, (Math.min(avgRatio, 3.0) / 3.0) * 100));
  const recRatio = maxDd > 0 ? Math.max(0, totalPnl / maxDd) : (totalPnl > 0 ? 2.5 : 0);
  const sRec = Math.min(100, Math.max(0, (Math.min(recRatio, 3.0) / 3.0) * 100));
  const sCons = days.length > 0 ? Math.min(100, (days.filter(d => byDay[d] > 0).length / days.length) * 100) : 0;
  const zella = trades.length ? ((sWin + sPf + sAvg + sRec + sCons) / 5) : 0;

  if (document.getElementById('zellaScoreVal')) {
    document.getElementById('zellaScoreVal').textContent = zella.toFixed(2);
    document.getElementById('zellaMarker').style.left = Math.min(98, Math.max(0, zella)) + '%';
  }
  drawRadar([sWin, sPf, sAvg, sRec, sCons]);
}

function drawMiniGauges(winRate, pf) {
  if (gaugeWinInst) gaugeWinInst.destroy();
  const winC = document.getElementById('gaugeWinRate');
  if (winC) gaugeWinInst = new Chart(winC, { type: 'doughnut', data: { datasets: [{ data: [winRate, Math.max(0, 100 - winRate)], backgroundColor: ['#10b981', '#ef4444'], borderWidth: 0 }] }, options: { responsive: false, rotation: -90, circumference: 180, cutout: '74%', plugins: { legend: { display: false }, tooltip: { enabled: false } } } });
  if (gaugePfInst) gaugePfInst.destroy();
  const pfC = document.getElementById('gaugePf');
  if (pfC) { const p = Math.min(100, (pf / 3) * 100); gaugePfInst = new Chart(pfC, { type: 'doughnut', data: { datasets: [{ data: [p, 100 - p], backgroundColor: ['#10b981', '#262a3a'], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '76%', plugins: { legend: { display: false }, tooltip: { enabled: false } } } }); }
}

function drawRadar(scores) {
  if (radarChartInst) radarChartInst.destroy();
  const rC = document.getElementById('radarChart');
  if (!rC) return;
  radarChartInst = new Chart(rC, { type: 'radar', data: { labels: ['Win %', 'Profit factor', 'Avg win/loss', 'Recovery factor', 'Consistency'], datasets: [{ data: scores, backgroundColor: 'rgba(108, 92, 231, 0.32)', borderColor: '#818cf8', borderWidth: 2, pointBackgroundColor: '#a29bfe', pointRadius: 3 }] }, options: { maintainAspectRatio: false, scales: { r: { min: 0, max: 100, ticks: { display: false }, grid: { color: '#262a3a' }, angleLines: { color: '#262a3a' }, pointLabels: { color: '#9ca3af', font: { size: 10 } } } }, plugins: { legend: { display: false } } } });
}

function renderCharts(trades) {
  const byDay = {};
  trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.ret); });
  const dates = Object.keys(byDay).sort();
  let running = 0;
  const cumData = dates.map(d => { running += byDay[d]; return running; });
  const dailyData = dates.map(d => byDay[d]);
  if (cumChartInst) cumChartInst.destroy();
  const cC = document.getElementById('cumChart');
  if (cC) {
    const ctx = cC.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 180);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0.35)'); grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
    cumChartInst = new Chart(ctx, { type: 'line', data: { labels: dates.map(d => d.slice(5)), datasets: [{ data: cumData, borderColor: '#10b981', backgroundColor: grad, fill: true, tension: 0.3, borderWidth: 2, pointRadius: 2 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#8a90a6', font: { size: 10 } } }, y: { grid: { color: '#202330' }, ticks: { color: '#8a90a6', font: { size: 10 } } } } } });
  }
  if (dailyBarChartInst) dailyBarChartInst.destroy();
  const bC = document.getElementById('dailyBarChart');
  if (bC) dailyBarChartInst = new Chart(bC, { type: 'bar', data: { labels: dates.map(d => d.slice(5)), datasets: [{ data: dailyData, backgroundColor: dailyData.map(v => v >= 0 ? '#10b981' : '#ef4444'), borderRadius: 4 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#8a90a6', font: { size: 10 } } }, y: { grid: { color: '#202330' }, ticks: { color: '#8a90a6', font: { size: 10 } } } } } });
}

function renderExtraWidgets(trades) {
  const sessBox = document.getElementById('sessionStatsBox');
  if (sessBox) sessBox.innerHTML = ['Asia', 'London', 'New York', 'Sydney'].map(s => { const st = trades.filter(t => t.session === s); const pnl = st.reduce((sum, t) => sum + Number(t.ret || 0), 0); const wr = st.length ? Math.round((st.filter(t => Number(t.ret) > 0).length / st.length) * 100) : 0; return '<div class="note-card" style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + s + '</b> <span class="sub-hint">(' + st.length + ' сд. · WR ' + wr + '%)</span></div><b class="' + (pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(pnl) + '</b></div>'; }).join('');
  const setupBox = document.getElementById('setupStatsBox');
  if (setupBox) {
    const map = {};
    trades.forEach(t => { const k = t.setup || 'Без сетапа'; if (!map[k]) map[k] = { count: 0, wins: 0, pnl: 0 }; map[k].count++; if (Number(t.ret) > 0) map[k].wins++; map[k].pnl += Number(t.ret || 0); });
    const sorted = Object.entries(map).sort((a, b) => b[1].pnl - a[1].pnl).slice(0, 5);
    setupBox.innerHTML = !sorted.length ? '<div class="sub-hint">Нет данных</div>' : sorted.map(([name, info]) => '<div class="note-card" style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + name + '</b> <span class="sub-hint">(' + info.count + ' сд. · WR ' + Math.round((info.wins / info.count) * 100) + '%)</span></div><b class="' + (info.pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(info.pnl) + '</b></div>').join('');
  }
  const bwBox = document.getElementById('bestWorstBox');
  if (bwBox) {
    const rets = trades.map(t => Number(t.ret || 0));
    const best = rets.length ? Math.max(...rets) : 0;
    const worst = rets.length ? Math.min(...rets) : 0;
    const rrs = trades.filter(t => t.rr !== null && t.rr !== undefined).map(t => Number(t.rr));
    const avgRr = rrs.length ? (rrs.reduce((a, b) => a + b, 0) / rrs.length) : 0;
    bwBox.innerHTML = '<div class="dw-mini-stat"><div class="sub-hint">Лучший трейд</div><b class="c-green">' + fmtVal(Math.max(0, best), true) + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Худший трейд</div><b class="c-red">-' + fmtVal(Math.abs(Math.min(0, worst)), false) + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Средний R:R</div><b>' + avgRr.toFixed(2) + 'R</b></div>';
  }
}

function changeMonth(delta) { viewDate = delta === 0 ? new Date() : new Date(viewDate.getFullYear(), viewDate.getMonth() + delta, 1); if (isDemo) rawTrades = getDemoTrades(); renderAll(); }

function renderCalendar(trades) {
  const calLabel = document.getElementById('calMonthLabel');
  const grid = document.getElementById('calDaysGrid');
  const weeksCol = document.getElementById('weeksSummaryCol');
  if (!calLabel || !grid || !weeksCol) return;
  const year = viewDate.getFullYear(), month = viewDate.getMonth();
  calLabel.textContent = ['January','February','March','April','May','June','July','August','September','October','November','December'][month] + ' ' + year;
  const firstDay = new Date(year, month, 1).getDay(), daysInMonth = new Date(year, month + 1, 0).getDate();
  const dayMap = {}, activeDaysSet = new Set();
  let monthPnl = 0;
  trades.forEach(t => {
    if (!t.date) return;
    const p = t.date.split('-').map(Number);
    if (p[0] === year && p[1] === month + 1) {
      if (!dayMap[t.date]) dayMap[t.date] = { pnl: 0, count: 0, wins: 0 };
      dayMap[t.date].pnl += Number(t.ret); dayMap[t.date].count++; if (Number(t.ret) > 0) dayMap[t.date].wins++;
      monthPnl += Number(t.ret); activeDaysSet.add(t.date);
    }
  });
  const mPill = document.getElementById('monthPnlPill');
  mPill.textContent = fmtMoney(monthPnl); mPill.className = 'stat-pill ' + (monthPnl >= 0 ? 'pos' : 'neg');
  document.getElementById('monthDaysPill').textContent = activeDaysSet.size + ' days';
  let gridHtml = '', weeksHtml = '';
  const numWeeks = Math.ceil((firstDay + daysInMonth) / 7);
  const mmStr = String(month + 1).padStart(2, '0');
  for (let w = 0; w < numWeeks; w++) {
    let weekPnl = 0, weekDays = 0;
    for (let d = 0; d < 7; d++) {
      const dayNum = w * 7 + d - firstDay + 1;
      if (dayNum < 1 || dayNum > daysInMonth) gridHtml += '<div class="cal-cell empty"></div>';
      else {
        const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
        const info = dayMap[dateStr];
        if (info) {
          weekPnl += info.pnl; weekDays++;
          gridHtml += '<div class="cal-cell ' + (info.pnl > 0 ? 'win' : (info.pnl < 0 ? 'loss' : 'be')) + '" onclick="openDayDrawer(\'' + dateStr + '\')"><div class="cal-day-num">' + dayNum + '</div><div class="cal-day-info"><div class="cal-pnl">' + fmtMoney(info.pnl) + '</div><div class="cal-meta">' + info.count + (info.count > 1 ? ' trades' : ' trade') + '<br>' + Math.round((info.wins / info.count) * 100) + '.0%</div></div></div>';
        } else gridHtml += '<div class="cal-cell" onclick="openDayDrawer(\'' + dateStr + '\')"><div class="cal-day-num">' + dayNum + '</div></div>';
      }
    }
    weeksHtml += '<div class="week-box"><div class="week-title">Week ' + (w + 1) + '</div><div class="week-pnl ' + (weekPnl > 0 ? 'pos' : (weekPnl < 0 ? 'neg' : '')) + '">' + fmtMoney(weekPnl) + '</div><div class="week-days">' + weekDays + (weekDays === 1 ? ' day' : ' days') + '</div></div>';
  }
  grid.innerHTML = gridHtml; weeksCol.innerHTML = weeksHtml;
}

function renderRecentOnly(trades) {
  const sorted = [...trades].reverse();
  const tbody = document.getElementById('recentTradesBody');
  if (!tbody) return;
  tbody.innerHTML = !sorted.length ? '<tr><td colspan="7" style="color:var(--text-muted);text-align:center;">Нет сделок.</td></tr>' : sorted.slice(0, 7).map(t => {
    const ret = Number(t.ret);
    return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.setup || '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>';
  }).join('');
}

function renderTables(trades) {
  const sorted = [...trades].reverse();
  const allBody = document.getElementById('allTradesBody');
  if (allBody) allBody.innerHTML = sorted.map(t => { const ret = Number(t.ret); return '<tr onclick="openTradeDrawer(\'' + t.id + '\')"><td>' + t.date + '</td><td><b>' + t.pair + '</b></td><td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td><td>' + (t.account || 'Main') + '</td><td>' + (t.session || '—') + '</td><td>' + (t.setup || '—') + '</td><td>' + (t.risk ? fmtVal(t.risk, false) : '—') + '</td><td>' + (t.rr ? t.rr + 'R' : '—') + '</td><td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></td><td style="color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (t.note || '—') + '</td><td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td></tr>'; }).join('');
  const notesList = document.getElementById('notesList');
  if (notesList) {
    const withNotes = sorted.filter(t => t.note);
    notesList.innerHTML = !withNotes.length ? '<div style="color:var(--text-muted);">Заметок пока нет.</div>' : withNotes.map(t => { const ret = Number(t.ret); return '<div class="note-card" style="cursor:pointer;" onclick="openTradeDrawer(\'' + t.id + '\')"><div class="note-head"><span>' + t.date + ' · <b>' + t.pair + '</b> (' + (t.setup || 'No setup') + ')</span><span class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></span></div><div>' + t.note + '</div></div>'; }).join('');
  }
}

// --- Карточка НОВОЙ сделки (расчёт %, график, сохранение) ---
function setTradeOutcome(outcome, btnEl) {
  currentFormOutcome = outcome;
  document.querySelectorAll('#tradeModal .out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));
  if (btnEl) btnEl.classList.add('active', outcome.toLowerCase());
  recalcTradeForm('outcome');
}

function recalcTradeForm(source) {
  const cap = getAccountCapitalByName(document.getElementById('fAccount')?.value);
  const riskPctEl = document.getElementById('fRiskPct');
  const riskUsdEl = document.getElementById('fRisk');
  const rrEl = document.getElementById('fRr');
  const retPctEl = document.getElementById('fRetPct');
  const retUsdEl = document.getElementById('fRet');
  if (!riskPctEl || !retUsdEl) return;

  let riskPct = parseFloat(riskPctEl.value);
  let rr = parseFloat(rrEl.value);
  let retPct = parseFloat(retPctEl.value);
  let retUsd = parseFloat(retUsdEl.value);

  if (!isNaN(riskPct) && riskUsdEl) riskUsdEl.value = +(cap * (riskPct / 100)).toFixed(2);

  if (source === 'retPct' && !isNaN(retPct)) {
    retUsdEl.value = +(cap * (retPct / 100)).toFixed(2);
    if (!isNaN(riskPct) && riskPct > 0) rrEl.value = +(Math.abs(retPct) / riskPct).toFixed(2);
    updateTradeHeroCard(); return;
  }
  if (source === 'retUsd' && !isNaN(retUsd)) {
    retPctEl.value = +((retUsd / cap) * 100).toFixed(2);
    if (!isNaN(riskPct) && riskPct > 0) rrEl.value = +(Math.abs(parseFloat(retPctEl.value)) / riskPct).toFixed(2);
    updateTradeHeroCard(); return;
  }
  if (!isNaN(riskPct) && riskPct > 0) {
    if (currentFormOutcome === 'BE') retPct = 0;
    else if (currentFormOutcome === 'Loss') retPct = -Math.abs(riskPct);
    else if (!isNaN(rr)) retPct = +(riskPct * rr).toFixed(2);
    if (!isNaN(retPct)) { retPctEl.value = retPct; retUsdEl.value = +(cap * (retPct / 100)).toFixed(2); }
  }
  updateTradeHeroCard();
}

function updateTradeHeroCard() {
  const pctEl = document.getElementById('tsHeroPct');
  if (!pctEl) return;
  const pct = parseFloat(document.getElementById('fRetPct')?.value) || 0;
  const usd = parseFloat(document.getElementById('fRet')?.value) || 0;
  const acc = document.getElementById('fAccount')?.value || 'Main';
  const cur = String.fromCharCode(36);
  pctEl.textContent = (pct >= 0 ? '+' : '-') + Math.abs(pct).toFixed(2) + '%';
  const usdEl = document.getElementById('tsHeroUsd');
  if (usdEl) usdEl.textContent = (usd >= 0 ? '+' : '-') + cur + Math.abs(usd).toFixed(2) + ' · Счёт: ' + acc;
  applySparkState(pctEl, document.getElementById('tsSparkLine'), document.getElementById('tsSparkArea'), pct, usd);
}

function applySparkState(pctEl, lineEl, areaEl, pct, usd) {
  pctEl.classList.remove('pos', 'neg', 'be');
  if (pct > 0 || usd > 0) {
    pctEl.classList.add('pos');
    if (lineEl) { lineEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8'); lineEl.setAttribute('stroke', '#10b981'); }
    if (areaEl) { areaEl.setAttribute('d', 'M4,46 L28,38 L52,41 L78,26 L104,22 L136,8 L136,52 L4,52 Z'); areaEl.setAttribute('fill', 'url(#tsGradGreen)'); }
  } else if (pct < 0 || usd < 0) {
    pctEl.classList.add('neg');
    if (lineEl) { lineEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46'); lineEl.setAttribute('stroke', '#ef4444'); }
    if (areaEl) { areaEl.setAttribute('d', 'M4,10 L28,18 L52,15 L78,30 L104,34 L136,46 L136,52 L4,52 Z'); areaEl.setAttribute('fill', 'url(#tsGradRed)'); }
  } else {
    pctEl.classList.add('be');
    if (lineEl) { lineEl.setAttribute('d', 'M4,28 L136,28'); lineEl.setAttribute('stroke', '#60a5fa'); }
    if (areaEl) areaEl.setAttribute('d', '');
  }
}

function previewTradeSlot(e, spanId) {
  const file = e.target.files[0];
  const span = document.getElementById(spanId);
  if (!span) return;
  const slot = span.closest('.ts-shot-slot');
  if (file) { span.textContent = '✓ ' + file.name.slice(0, 12); slot?.classList.add('has-file'); }
  else { span.textContent = spanId.includes('Exit') ? 'Выход' : 'Вход'; slot?.classList.remove('has-file'); }
}

function openTradeModal(presetDate) {
  document.getElementById('fDate').value = presetDate || new Date().toISOString().slice(0, 10);
  const activeAcc = document.getElementById('filterAccount')?.value;
  if (activeAcc && activeAcc !== 'ALL') document.getElementById('fAccount').value = activeAcc;
  currentFormOutcome = 'Win';
  document.querySelectorAll('#tradeModal .out-pill').forEach(b => { b.classList.remove('active', 'win', 'loss', 'be'); if (b.dataset.out === 'Win') b.classList.add('active', 'win'); });
  if (!document.getElementById('fRiskPct').value) document.getElementById('fRiskPct').value = '1';
  recalcTradeForm('riskPct');
  initCustomSelects();
  document.getElementById('tradeModal').classList.add('open');
}
function closeTradeModal() { document.getElementById('tradeModal').classList.remove('open'); }

async function saveTrade(e) {
  e.preventDefault();
  const retVal = parseFloat(document.getElementById('fRet').value);
  const payload = {
    date: document.getElementById('fDate').value,
    pair: document.getElementById('fPair').value.toUpperCase().trim(),
    dir: document.getElementById('fDir').value,
    ret: retVal,
    outcome: retVal > 0 ? 'Win' : (retVal < 0 ? 'Loss' : 'BE'),
    risk: parseFloat(document.getElementById('fRisk').value) || null,
    rr: parseFloat(document.getElementById('fRr').value) || null,
    session: document.getElementById('fSession').value,
    setup: document.getElementById('fSetup').value.trim(),
    account: document.getElementById('fAccount').value.trim() || 'Main',
    note: document.getElementById('fNote').value.trim(),
    photos: []
  };
  if (isDemo) { payload.id = 'd_' + Date.now(); rawTrades.push(payload); closeTradeModal(); document.getElementById('tradeForm').reset(); updateFilters(); renderAll(); return; }

  for (const inpId of ['fPhoto', 'fPhotoExit']) {
    const inp = document.getElementById(inpId);
    if (inp && inp.files && inp.files.length > 0 && currentUser) {
      const file = inp.files[0];
      const path = currentUser.id + '/' + Date.now() + '_' + file.name;
      const { error: upErr } = await sb.storage.from('shots').upload(path, file);
      if (!upErr) payload.photos.push(path);
    }
  }
  const { error } = await sb.from('trades').insert([payload]);
  if (error) { alert('Ошибка сохранения: ' + error.message); return; }
  closeTradeModal(); document.getElementById('tradeForm').reset(); await loadTrades();
}

async function deleteTrade(id) {
  if (!confirm('Удалить сделку?')) return;
  if (isDemo) { rawTrades = rawTrades.filter(t => String(t.id) !== String(id)); renderAll(); return; }
  const { error } = await sb.from('trades').delete().eq('id', id);
  if (!error) await loadTrades();
}

// --- Карточка РЕДАКТИРОВАНИЯ СТАРОЙ сделки (единый стиль) ---
function openTradeDrawer(id) {
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;
  activeDrawerTrade = trade;

  const pairEl = document.getElementById('dwPairTitle');
  const subEl = document.getElementById('dwSubDate');
  if (pairEl) pairEl.textContent = trade.pair || 'TRADE';
  if (subEl) subEl.textContent = (trade.date || '') + ' · ' + (trade.session || 'No session');

  const setV = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val; };
  setV('edId', trade.id);
  setV('edDate', trade.date || '');
  setV('edPair', trade.pair || '');
  setV('edDir', trade.dir || 'Long');
  setV('edRet', trade.ret ?? 0);
  setV('edRisk', trade.risk || '');
  setV('edRr', trade.rr || '');
  setV('edSession', trade.session || 'New York');
  setV('edSetup', trade.setup || '');
  setV('edAccount', trade.account || 'Main');
  setV('edNote', trade.note || '');

  const cap = getAccountCapitalByName(trade.account);
  const ret = Number(trade.ret || 0);
  const risk = Number(trade.risk || 0);
  setV('edRetPct', cap > 0 ? +((ret / cap) * 100).toFixed(2) : '');
  setV('edRiskPct', (cap > 0 && risk > 0) ? +((risk / cap) * 100).toFixed(2) : '');

  switchDrawerTab('edit', document.querySelector('.dw-tab'));
  initCustomSelects();
    syncCustomSelect(document.getElementById('edDir'));
  syncCustomSelect(document.getElementById('edSession'));

  renderDrawerShots(trade);
  renderDrawerHistory(trade);
  updateEditHeroCard();

  const backdrop = document.getElementById('tradeDrawerBackdrop');
  if (backdrop) { backdrop.style.display = 'flex'; backdrop.classList.add('open'); }
}

function closeTradeDrawer() {
  const backdrop = document.getElementById('tradeDrawerBackdrop');
  if (backdrop) { backdrop.classList.remove('open'); backdrop.style.display = 'none'; }
  activeDrawerTrade = null;
}

function switchDrawerTab(tabName, btnEl) {
  document.querySelectorAll('.dw-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  document.querySelectorAll('.dw-pane').forEach(p => p.classList.remove('active'));
  if (tabName === 'edit') document.getElementById('editTradeForm')?.classList.add('active');
  else document.getElementById('dw-pane-' + tabName)?.classList.add('active');
}

function recalcEditForm(source) {
  const cap = getAccountCapitalByName(document.getElementById('edAccount')?.value);
  const riskPctEl = document.getElementById('edRiskPct');
  const riskUsdEl = document.getElementById('edRisk');
  const rrEl = document.getElementById('edRr');
  const retPctEl = document.getElementById('edRetPct');
  const retUsdEl = document.getElementById('edRet');
  if (!riskPctEl || !retUsdEl) return;

  let riskPct = parseFloat(riskPctEl.value);
  let rr = parseFloat(rrEl.value);
  let retPct = parseFloat(retPctEl.value);
  let retUsd = parseFloat(retUsdEl.value);

  if (!isNaN(riskPct) && riskUsdEl) riskUsdEl.value = +(cap * (riskPct / 100)).toFixed(2);
  if (source === 'retPct' && !isNaN(retPct)) { retUsdEl.value = +(cap * (retPct / 100)).toFixed(2); updateEditHeroCard(); return; }
  if (source === 'retUsd' && !isNaN(retUsd)) { retPctEl.value = +((retUsd / cap) * 100).toFixed(2); updateEditHeroCard(); return; }
  if (!isNaN(riskPct) && riskPct > 0 && !isNaN(rr)) {
    const sign = (!isNaN(retUsd) && retUsd < 0) || (!isNaN(retPct) && retPct < 0) ? -1 : 1;
    const calcPct = +(sign * riskPct * Math.abs(rr)).toFixed(2);
    retPctEl.value = calcPct;
    retUsdEl.value = +(cap * (calcPct / 100)).toFixed(2);
  }
  updateEditHeroCard();
}

function setEditOutcome(outcome) {
  const cap = getAccountCapitalByName(document.getElementById('edAccount')?.value);
  const riskPct = parseFloat(document.getElementById('edRiskPct')?.value) || 1;
  const rr = Math.abs(parseFloat(document.getElementById('edRr')?.value) || 1);
  let newPct = 0;
  if (outcome === 'Win') newPct = +(riskPct * rr).toFixed(2);
  else if (outcome === 'Loss') newPct = -Math.abs(riskPct);
  document.getElementById('edRetPct').value = newPct;
  document.getElementById('edRet').value = +(cap * (newPct / 100)).toFixed(2);
  updateEditHeroCard();
}

function updateEditHeroCard() {
  const pctEl = document.getElementById('edHeroPct');
  if (!pctEl) return;
  const pct = parseFloat(document.getElementById('edRetPct')?.value) || 0;
  const usd = parseFloat(document.getElementById('edRet')?.value) || 0;
  const acc = document.getElementById('edAccount')?.value || 'Main';
  const cur = String.fromCharCode(36);
  pctEl.textContent = (pct >= 0 ? '+' : '-') + Math.abs(pct).toFixed(2) + '%';
  const usdEl = document.getElementById('edHeroUsd');
  if (usdEl) usdEl.textContent = (usd >= 0 ? '+' : '-') + cur + Math.abs(usd).toFixed(2) + ' · Счёт: ' + acc;
  document.querySelectorAll('.ed-out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));
  if (pct > 0 || usd > 0) document.querySelector('.ed-out-pill[data-out="Win"]')?.classList.add('active', 'win');
  else if (pct < 0 || usd < 0) document.querySelector('.ed-out-pill[data-out="Loss"]')?.classList.add('active', 'loss');
  else document.querySelector('.ed-out-pill[data-out="BE"]')?.classList.add('active', 'be');
  applySparkState(pctEl, document.getElementById('edSparkLine'), document.getElementById('edSparkArea'), pct, usd);
}

async function updateTrade(e) {
  e.preventDefault();
  const id = document.getElementById('edId').value;
  const retVal = parseFloat(document.getElementById('edRet').value);
  const updated = {
    date: document.getElementById('edDate').value,
    pair: document.getElementById('edPair').value.toUpperCase().trim(),
    dir: document.getElementById('edDir').value,
    ret: retVal,
    outcome: retVal > 0 ? 'Win' : (retVal < 0 ? 'Loss' : 'BE'),
    risk: parseFloat(document.getElementById('edRisk').value) || null,
    rr: parseFloat(document.getElementById('edRr').value) || null,
    session: document.getElementById('edSession').value,
    setup: document.getElementById('edSetup').value.trim(),
    account: document.getElementById('edAccount').value.trim() || 'Main',
    note: document.getElementById('edNote').value.trim()
  };
  if (isDemo) {
    const idx = rawTrades.findIndex(t => String(t.id) === String(id));
    if (idx !== -1) rawTrades[idx] = { ...rawTrades[idx], ...updated };
    updateFilters(); renderAll(); closeTradeDrawer(); return;
  }
  const { error } = await sb.from('trades').update(updated).eq('id', id);
  if (error) { alert('Ошибка: ' + error.message); return; }
  closeTradeDrawer(); await loadTrades();
}

async function deleteFromDrawer() {
  if (!activeDrawerTrade) return;
  const id = activeDrawerTrade.id;
  await deleteTrade(id);
  closeTradeDrawer();
}

async function renderDrawerShots(trade) {
  const photos = Array.isArray(trade?.photos) ? trade.photos : [];
  const cnt = document.getElementById('dwShotsCount');
  if (cnt) cnt.textContent = photos.length;
  const box = document.getElementById('dwShotsList');
  if (!box) return;
  if (!photos.length) {
    box.innerHTML = '<div class="sub-hint" style="text-align:center;padding:8px 0;">Скриншотов пока нет.</div>';
    return;
  }
  if (isDemo || !sb) {
    box.innerHTML = '<div class="sub-hint">Доступно в аккаунте Supabase.</div>';
    return;
  }
  let html = '';
  for (let i = 0; i < photos.length; i++) {
    const path = photos[i];
    const { data } = await sb.storage.from('shots').createSignedUrl(path, 3600);
    if (data?.signedUrl) {
      html +=
        '<div class="dw-shot-item">' +
          '<button type="button" class="shot-del-btn" onclick="deletePhotoFromTrade(' + i + ')" title="Удалить скриншот">✕</button>' +
          '<a href="' + data.signedUrl + '" target="_blank"><img src="' + data.signedUrl + '" /></a>' +
        '</div>';
    }
  }
  box.innerHTML = html || '<div class="sub-hint">Не удалось загрузить фото.</div>';
}

async function deletePhotoFromTrade(photoIndex) {
  if (!activeDrawerTrade || isDemo || !sb) return;
  if (!confirm('Удалить этот скриншот?')) return;

  const photos = Array.isArray(activeDrawerTrade.photos) ? [...activeDrawerTrade.photos] : [];
  const removedPath = photos[photoIndex];
  photos.splice(photoIndex, 1);

  if (removedPath) {
    await sb.storage.from('shots').remove([removedPath]).catch(() => {});
  }

  const { error } = await sb.from('trades').update({ photos: photos }).eq('id', activeDrawerTrade.id);
  if (error) {
    alert('Ошибка удаления: ' + error.message);
    return;
  }

  activeDrawerTrade.photos = photos;
  await renderDrawerShots(activeDrawerTrade);
  await loadTrades();
}


async function uploadPhotoToTrade(e) {
  const file = e.target.files[0];
  if (!file || !activeDrawerTrade || isDemo || !sb || !currentUser) return;
  const path = currentUser.id + '/' + Date.now() + '_' + file.name;
  const { error: upErr } = await sb.storage.from('shots').upload(path, file);
  if (upErr) return;
  const nextPhotos = [...(activeDrawerTrade.photos || []), path];
  const { error } = await sb.from('trades').update({ photos: nextPhotos }).eq('id', activeDrawerTrade.id);
  if (!error) { activeDrawerTrade.photos = nextPhotos; await renderDrawerShots(activeDrawerTrade); await loadTrades(); }
}

function renderDrawerHistory(trade) {
  const samePair = rawTrades.filter(t => t.pair === trade.pair).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const totalPnl = samePair.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wr = samePair.length ? Math.round((samePair.filter(t => Number(t.ret) > 0).length / samePair.length) * 100) : 0;
  const stBox = document.getElementById('dwPairStats');
  if (stBox) stBox.innerHTML = '<div class="dw-mini-stat"><div class="sub-hint">Сделок</div><b>' + samePair.length + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Win Rate</div><b>' + wr + '%</b></div><div class="dw-mini-stat"><div class="sub-hint">P&L</div><b class="' + (totalPnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(totalPnl) + '</b></div>';
  const hBox = document.getElementById('dwPairHistoryList');
  if (hBox) hBox.innerHTML = samePair.map(t => '<div class="note-card" style="cursor:pointer;" onclick="openTradeDrawer(\'' + t.id + '\')"><div class="note-head"><span>' + t.date + ' · ' + (t.dir || 'Long') + '</span><span class="' + (Number(t.ret) >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(Number(t.ret), true) + '</b></span></div></div>').join('');
}

// --- Day Drawer ---
function openDayDrawer(dateStr) {
  const trades = getFilteredTrades().filter(t => t.date === dateStr);
  const totalPnl = trades.reduce((s, t) => s + Number(t.ret || 0), 0);
  const wr = trades.length ? Math.round((trades.filter(t => Number(t.ret) > 0).length / trades.length) * 100) : 0;
  document.getElementById('dayDwTitle').textContent = dateStr;
  document.getElementById('dayDwSub').textContent = 'Сделок за день: ' + trades.length;
  const badge = document.getElementById('dayDwPnlBadge');
  badge.textContent = fmtExact(totalPnl, true); badge.className = 'tag-dir ' + (totalPnl >= 0 ? 'tag-long' : 'tag-short');
  document.getElementById('dayDwStats').innerHTML = '<div class="dw-mini-stat"><div class="sub-hint">Сделок</div><b>' + trades.length + '</b></div><div class="dw-mini-stat"><div class="sub-hint">Win Rate</div><b>' + wr + '%</b></div><div class="dw-mini-stat"><div class="sub-hint">День P&L</div><b class="' + (totalPnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtMoney(totalPnl) + '</b></div>';
  document.getElementById('dayDwAddBtn').onclick = () => { closeDayDrawer(); openTradeModal(dateStr); };
  document.getElementById('dayDwTradesList').innerHTML = !trades.length ? '<div class="sub-hint">Сделок нет.</div>' : trades.map(t => '<div class="note-card" style="cursor:pointer;" onclick="closeDayDrawer(); openTradeDrawer(\'' + t.id + '\')"><div class="note-head"><span><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span> <b>' + t.pair + '</b></span><span class="' + (Number(t.ret) >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(Number(t.ret), true) + '</b></span></div></div>').join('');
  document.getElementById('dayDrawerBackdrop').classList.add('open');
}
function closeDayDrawer() { document.getElementById('dayDrawerBackdrop').classList.remove('open'); }

// --- Prop Accounts, Day Plan, Rules ---
function getPropAccounts() { const s = localStorage.getItem('ice_prop_accounts'); return s ? JSON.parse(s) : []; }
function renderPropAccounts() {
  const cur = String.fromCharCode(36);
  const grid = document.getElementById('propAccountsGrid');
  if (!grid) return;
  const accs = getPropAccounts();
  if (!accs.length) { grid.innerHTML = '<div class="prop-empty-box"><div style="font-size:14px;font-weight:600;color:var(--text-main);margin-bottom:6px;">Счетов пока нет</div><div style="font-size:12px;margin-bottom:14px;">Нажмите «+ Добавить счёт», чтобы задать баланс, цель и лимиты просадки.</div><button class="btn-add-trade btn-inline" onclick="openPropModal()">+ Добавить первый счёт</button></div>'; return; }
  const todayStr = new Date().toISOString().slice(0, 10);
  grid.innerHTML = accs.map(acc => {
    const accTrades = rawTrades.filter(t => (t.account || 'Main') === acc.name);
    const pnl = accTrades.reduce((s, t) => s + Number(t.ret || 0), 0);
    const todayPnl = accTrades.filter(t => t.date === todayStr).reduce((s, t) => s + Number(t.ret || 0), 0);
    const targetUsd = acc.size * ((acc.targetPct || 0) / 100), maxDdUsd = acc.size * ((acc.maxDdPct || 0) / 100), dailyDdUsd = acc.size * ((acc.dailyDdPct || 0) / 100);
    const tDone = targetUsd > 0 ? Math.min(100, Math.max(0, (pnl / targetUsd) * 100)) : 0;
    const ddUsed = (maxDdUsd > 0 && pnl < 0) ? Math.min(100, (Math.abs(pnl) / maxDdUsd) * 100) : 0;
    const dDdUsed = (dailyDdUsd > 0 && todayPnl < 0) ? Math.min(100, (Math.abs(todayPnl) / dailyDdUsd) * 100) : 0;
    return '<div class="prop-card"><div style="display:flex;justify-content:space-between;align-items:center;"><div><b>' + acc.name + '</b> <span class="prop-badge">' + (acc.phase || 'Funded') + '</span></div><div><button class="btn-del" onclick="openPropModal(\'' + acc.id + '\')">Edit</button> <button class="btn-del" onclick="deletePropAccount(\'' + acc.id + '\')">✕</button></div></div><div class="prop-balance-row"><div><div class="sub-hint">Баланс (старт ' + cur + acc.size.toLocaleString() + ')</div><div style="font-size:17px;font-weight:700;">' + cur + (acc.size + pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</div></div><div style="text-align:right;"><div class="sub-hint">Net P&L</div><div style="font-size:15px;font-weight:700;" class="' + (pnl >= 0 ? 'c-green' : 'c-red') + '">' + fmtExact(pnl, true) + '</div></div></div>' + (acc.targetPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Цель (' + acc.targetPct + '%)</span><span>' + tDone.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + tDone + '%;background:var(--green);"></div></div></div>' : '') + (acc.maxDdPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Общая просадка (' + acc.maxDdPct + '%)</span><span>' + ddUsed.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + ddUsed + '%;background:var(--red);"></div></div></div>' : '') + (acc.dailyDdPct > 0 ? '<div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);"><span>Дневная просадка (' + acc.dailyDdPct + '%)</span><span>' + dDdUsed.toFixed(1) + '%</span></div><div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + dDdUsed + '%;background:#f59e0b;"></div></div></div>' : '') + '</div>';
  }).join('');
}
function openPropModal(editId) {
  const modal = document.getElementById('propModal');
  if (!modal) return;
  if (editId) {
    const acc = getPropAccounts().find(a => a.id === editId);
    if (acc) { document.getElementById('propModalTitle').textContent = 'Редактировать счёт'; document.getElementById('pEditId').value = acc.id; document.getElementById('pName').value = acc.name; document.getElementById('pSize').value = acc.size; document.getElementById('pPhase').value = acc.phase || 'Funded'; document.getElementById('pTargetPct').value = acc.targetPct ?? 8; document.getElementById('pMaxDdPct').value = acc.maxDdPct ?? 10; document.getElementById('pDailyDdPct').value = acc.daily
DdPct ?? 5; }
} else { document.getElementById('propModalTitle').textContent = 'Новый проп-счёт'; document.getElementById('propForm').reset(); document.getElementById('pEditId').value = ''; }
initCustomSelects(); modal.classList.add('open');
}
function closePropModal() { document.getElementById('propModal').classList.remove('open'); }
function savePropAccount(e) {
e.preventDefault();
const editId = document.getElementById('pEditId').value;
const item = { id: editId || ('p' + Date.now()), name: document.getElementById('pName').value.trim(), size: parseFloat(document.getElementById('pSize').value) || 100000, phase: document.getElementById('pPhase').value, targetPct: parseFloat(document.getElementById('pTargetPct').value) || 0, maxDdPct: parseFloat(document.getElementById('pMaxDdPct').value) || 0, dailyDdPct: parseFloat(document.getElementById('pDailyDdPct').value) || 0 };
let list = getPropAccounts();
list = editId ? list.map(a => a.id === editId ? item : a) : [...list, item];
localStorage.setItem('ice_prop_accounts', JSON.stringify(list)); closePropModal(); updateFilters(); renderAll();
}
function deletePropAccount(id) { if (confirm('Удалить этот счёт?')) { localStorage.setItem('ice_prop_accounts', JSON.stringify(getPropAccounts().filter(a => a.id !== id))); updateFilters(); renderAll(); } }
function initDayPlan() { const d = document.getElementById('planDate'); if (d && !d.value) d.value = new Date().toISOString().slice(0, 10); loadDayPlan(); }
function loadDayPlan() { const d = document.getElementById('planDate'); if (!d || !d.value) return; const item = (JSON.parse(localStorage.getItem('ice_day_plans') || '{}'))[d.value] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' }; document.getElementById('planBias').value = item.bias; document.getElementById('planPoi').value = item.poi; document.getElementById('planScenario').value = item.scenario; initCustomSelects(); }
function saveDayPlan() { const d = document.getElementById('planDate').value; const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}'); all[d] = { bias: document.getElementById('planBias').value, poi: document.getElementById('planPoi').value, scenario: document.getElementById('planScenario').value }; localStorage.setItem('ice_day_plans', JSON.stringify(all)); alert('План на ' + d + ' сохранён!'); }
function getRules() { const s = localStorage.getItem('ice_rules'); return s ? JSON.parse(s) : [{ id: 'r1', text: 'Не открывать сделку без подтверждения на M15 / M5', done: false }, { id: 'r2', text: 'Максимум 2 убыточные сделки в день — после этого стоп-торги', done: false }]; }
function renderRules() { const box = document.getElementById('rulesList'); if (box) box.innerHTML = getRules().map(r => '<input type="checkbox" ' + (r.done ? 'checked' : '') + ' />' + r.text + '✕').join(''); }
function addRule() { const inp = document.getElementById('newRuleInput'); const txt = inp.value.trim(); if (!txt) return; const r = getRules(); r.push({ id: 'r' + Date.now(), text: txt, done: false }); localStorage.setItem('ice_rules', JSON.stringify(r)); inp.value = ''; renderRules(); }
function toggleRule(id) { localStorage.setItem('ice_rules', JSON.stringify(getRules().map(r => r.id === id ? { ...r, done: !r.done } : r))); renderRules(); }
function deleteRule(id) { localStorage.setItem('ice_rules', JSON.stringify(getRules().filter(r => r.id !== id))); renderRules(); }
// --- Импорт / Экспорт старого журнала ---
function normalizeImportedTrade(row) {
const getVal = (keys) => {
for (const k of keys) { for (const rk of Object.keys(row)) { if (rk.toLowerCase().trim() === k.toLowerCase()) { const v = row[rk]; if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim(); } } }
return '';
};
let rawDate = getVal(['date', 'дата', 'open_date', 'close_date', 'time', 'created_at']);
if (rawDate.includes('T')) rawDate = rawDate.split('T') [0];
if (/^\d{2}.\d{2}.\d{4}/.test(rawDate)) { const p = rawDate.slice(0, 10).split('.'); rawDate = p [2] + '-' + p [1] + '-' + p [0]; }
if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) rawDate = new Date().toISOString().slice(0, 10);
const pair = (getVal(['pair', 'symbol', 'ticker', 'asset', 'инструмент', 'пара']) || 'UNKNOWN').toUpperCase();
const dirRaw = getVal(['dir', 'direction', 'side', 'type', 'направление']).toLowerCase();
const dir = (dirRaw.includes('short') || dirRaw.includes('sell') || dirRaw.includes('шорт')) ? 'Short' : 'Long';
const note = getVal(['note', 'notes', 'comment', 'заметка', 'комментарий']) || '';
const account = getVal(['account', 'счет', 'счёт']) || 'Main';
const cap = getAccountCapitalByName(account);
let rr = parseFloat(getVal(['rr', 'r:r', 'r_r', 'r']).replace(/[^\d.-]/g, ''));
if (isNaN(rr)) { const m = note.match(/RR\s*:\s*([0-9.,-]+)/i); if (m) rr = parseFloat(m [1].replace(',', '.')); }
let riskPct = parseFloat(getVal(['risk_pct', 'risk%', 'риск%']).replace(/[^\d.-]/g, ''));
if (isNaN(riskPct)) { const m = note.match(/Ри[зс]ик[^:]:\s([0-9.,]+)/i); if (m) riskPct = parseFloat(m [1].replace(',', '.')); }
const rawRet = getVal(['ret', 'pnl', 'net_pnl', 'profit', 'result', 'профит', 'прибыль', 'результат']);
const num = parseFloat(rawRet.replace(/[^\d.-]/g, '')) || 0;
const isPct = rawRet.includes('%') || (!isNaN(riskPct) && !isNaN(rr) && Math.abs(num) <= 25);
const retUsd = (isPct && num !== 0) ? +(cap * (num / 100)).toFixed(2) : num;
const riskUsdRaw = parseFloat(getVal(['risk', 'риск']).replace(/[^\d.-]/g, ''));
const riskUsd = !isNaN(riskUsdRaw) ? riskUsdRaw : (!isNaN(riskPct) ? +(cap * (riskPct / 100)).toFixed(2) : null);
return { date: rawDate, pair, dir, ret: retUsd, outcome: retUsd > 0 ? 'Win' : (retUsd < 0 ? 'Loss' : 'BE'), risk: riskUsd, rr: !isNaN(rr) ? rr : null, session: getVal(['session', 'сессия']) || 'New York', setup: getVal(['setup', 'strategy', 'model', 'сетап']) || '', account, note, photos: [] };
}
async function handleImportTradesFile(e) {
const file = e.target.files [0], st = document.getElementById('importStatusMsg');
if (!file) return;
try {
const text = await file.text();
let items = [];
if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
const p = JSON.parse(text);
items = Array.isArray(p) ? p : (Array.isArray(p.trades) ? p.trades : (Array.isArray(p.data) ? p.data : []));
} else {
const lines = text.split(/\r?\n/).filter(l => l.trim());
if (lines.length >= 2) {
const sep = lines [0].includes(';') ? ';' : ',';
const headers = lines [0].split(sep).map(h => h.replace(/^["']|["']$/g, '').trim());
items = lines.slice(1).map(l => { const cols = l.split(sep).map(c => c.replace(/^["']|["']$/g, '').trim()); const o = {}; headers.forEach((h, i) => o[h] = cols[i] || ''); return o; });
}
}
if (!items.length) { st.innerHTML = 'Файл пуст.'; return; }
const norm = items.map(normalizeImportedTrade);
if (isDemo || !sb || !currentUser) {
norm.forEach((t, i) => t.id = 'imp_' + Date.now() + '_' + i);
rawTrades = [...rawTrades, ...norm]; updateFilters(); renderAll();
st.innerHTML = 'Импортировано ' + norm.length + ' сделок!'; return;
}
const { error } = await sb.from('trades').insert(norm);
if (error) { st.innerHTML = 'Ошибка: ' + error.message + ''; return; }
await loadTrades(); st.innerHTML = 'Перенесено ' + norm.length + ' сделок в базу!';
} catch (err) { st.innerHTML = 'Ошибка: ' + err.message + ''; }
finally { e.target.value = ''; }
}
function exportTradesBackup() {
const blob = new Blob([JSON.stringify(rawTrades, null, 2)], { type: 'application/json' });
const url = URL.createObjectURL(blob), a = document.createElement('a');
a.href = url; a.download = 'ice_journal_backup_' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
URL.revokeObjectURL(url);
}
// --- Навигация, Фильтры, Custom Select и Мобильный UI ---
function switchTab(tab, el) {
document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
if (el) el.classList.add('active');
document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
document.getElementById('view-' + tab)?.classList.add('active');
const titles = { dashboard: 'Dashboard', trades: 'Trade View', news: 'News & Sessions', prop: window.innerWidth <= 820 ? 'Счета и лимиты' : 'Счета и проп-лимиты', dayplan: 'План дня', rules: 'Правила', notebook: 'Заметки' };
const h = document.getElementById('pageHeading');
if (h) h.textContent = titles[tab] || 'Dashboard';
if (tab === 'news') { updateSessionClock(); renderSessionPerformance(getFilteredTrades()); loadForexFactoryNews(false); }
}
function switchTabMobile(tab, btnEl) {
document.querySelectorAll('.mnav-btn').forEach(b => b.classList.remove('active'));
btnEl?.classList.add('active');
switchTab(tab, document.querySelector('.nav-item[onclick*=" + tab + "]'));
}
function toggleSidebar() {
const sbEl = document.querySelector('.sidebar'), btn = document.getElementById('btnToggleSidebar');
if (!sbEl) return;
sbEl.classList.toggle('collapsed');
if (btn) btn.textContent = sbEl.classList.contains('collapsed') ? '»' : '«';
}
function toggleMobileSidebar() {
const sbEl = document.querySelector('.sidebar'), bd = document.getElementById('mobSidebarBackdrop');
if (!sbEl) return;
const open = sbEl.classList.toggle('mob-open');
bd?.classList.toggle('open', open);
}
function closeMobileSidebar() { document.querySelector('.sidebar')?.classList.remove('mob-open'); document.getElementById('mobSidebarBackdrop')?.classList.remove('open'); }
function toggleMobileFilters() { const c = document.querySelector('.topbar-controls'), b = document.getElementById('mobFilterToggleBtn'); if (c) b?.classList.toggle('active', c.classList.toggle('mob-filters-open')); }
function toggleDemo() { isDemo = !isDemo; document.getElementById('btnDemo')?.classList.toggle('active-demo', isDemo); loadTrades(); }
function showError(m) { const b = document.getElementById('errBanner'); if (b) { b.textContent = m; b.style.display = 'block'; } }
function hideError() { const b = document.getElementById('errBanner'); if (b) b.style.display = 'none'; }
function updateFilters() {
const cur = String.fromCharCode(36);
const accSel = document.getElementById('filterAccount'), pairSel = document.getElementById('filterPair');
if (!accSel || !pairSel) return;
const curAcc = accSel.value, curPair = pairSel.value;
const accounts = [...new Set([...getPropAccounts().map(a => a.name), ...rawTrades.map(t => t.account).filter(Boolean)])];
const pairs = [...new Set(rawTrades.map(t => t.pair).filter(Boolean))];
accSel.innerHTML = 'All Accounts (' + cur + ')' + accounts.map(a => '' + a + '').join('');
pairSel.innerHTML = '▽ Filters (All Pairs)' + pairs.map(p => '' + p + '').join('');
if (accounts.includes(curAcc)) accSel.value = curAcc;
if (pairs.includes(curPair)) pairSel.value = curPair;
}
function getFilteredTrades() {
const acc = document.getElementById('filterAccount')?.value || 'ALL';
const pair = document.getElementById('filterPair')?.value || 'ALL';
return rawTrades.filter(t => (acc === 'ALL' || t.account === acc) && (pair === 'ALL' || t.pair === pair));
}
function renderAll() {
const trades = getFilteredTrades();
renderDashboardGrid(trades); renderTables(trades); renderSessionPerformance(trades); renderPropAccounts(); initDayPlan(); renderRules(); initCustomSelects();
}
function initCustomSelects() {
document.querySelectorAll('select').forEach(sel => {
if (sel.dataset.csReady) { syncCustomSelect(sel); return; }
sel.dataset.csReady = '1'; sel.style.display = 'none';
const wrap = document.createElement('div'); wrap.className = 'cselect-wrap';
const trigger = document.createElement('div'); trigger.className = (sel.className || '') + ' cselect-trigger';
trigger.innerHTML = '';
const menu = document.createElement('div'); menu.className = 'cselect-menu';
trigger.addEventListener('click', e => {
e.stopPropagation();
const wasOpen = wrap.classList.contains('open');
document.querySelectorAll('.cselect-wrap.open').forEach(w => w.classList.remove('open'));
if (!wasOpen) { syncCustomSelect(sel); wrap.classList.add('open'); }
});
sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel); wrap.appendChild(trigger); wrap.appendChild(menu);
syncCustomSelect(sel);
});
}
function syncCustomSelect(sel) {
const wrap = sel.closest('.cselect-wrap'); if (!wrap) return;
const valSpan = wrap.querySelector('.cselect-val'), menu = wrap.querySelector('.cselect-menu');
const opt = sel.options[sel.selectedIndex];
if (valSpan) valSpan.textContent = opt ? opt.textContent : '';
if (menu) {
menu.innerHTML = Array.from(sel.options).map((o, idx) => '' + o.textContent + '').join('');
menu.querySelectorAll('.cselect-opt').forEach(item => item.addEventListener('click', e => {
e.stopPropagation(); sel.selectedIndex = Number(item.dataset.idx); wrap.classList.remove('open'); syncCustomSelect(sel); sel.dispatchEvent(new Event('change'));
}));
}
}
(function setupMobileUIAndSwipe() {
const topbar = document.querySelector('.topbar'), heading = document.getElementById('pageHeading'), sidebar = document.querySelector('.sidebar');
if (topbar && heading && !document.getElementById('mobTopBarBuilt')) {
const bd = document.createElement('div'); bd.className = 'sidebar-backdrop'; bd.id = 'mobSidebarBackdrop'; bd.onclick = closeMobileSidebar; document.body.appendChild(bd);
const headRow = document.createElement('div'); headRow.className = 'topbar-head-row'; headRow.id = 'mobTopBarBuilt';
const leftBox = document.createElement('div'); leftBox.className = 'mob-left-title';
leftBox.innerHTML = '';
leftBox.appendChild(heading);
const rightBox = document.createElement('div'); rightBox.className = 'mob-top-actions';
rightBox.innerHTML =
'' + (displayMode === 'PCT' ? '%' : '$') + '' +
'' +
'' +
'';
headRow.appendChild(leftBox); headRow.appendChild(rightBox); topbar.insertBefore(headRow, topbar.firstChild);
sidebar?.querySelectorAll('.nav-item').forEach(i => i.addEventListener('click', closeMobileSidebar));
}
let sx = 0, sy = 0;
document.addEventListener('touchstart', e => { if (window.innerWidth <= 820 && e.touches.length === 1) { sx = e.touches [0].clientX; sy = e.touches [0].clientY; } }, { passive: true });
document.addEventListener('touchend', e => {
if (window.innerWidth > 820 || e.changedTouches.length !== 1) return;
const dx = e.changedTouches [0].clientX - sx, dy = Math.abs(e.changedTouches [0].clientY - sy);
if (dy > 55) return;
const sbEl = document.querySelector('.sidebar');
if (sbEl && !sbEl.classList.contains('mob-open') && sx <= 65 && dx > 55) toggleMobileSidebar();
else if (sbEl && sbEl.classList.contains('mob-open') && dx < -55) closeMobileSidebar();
}, { passive: true });
})();
function getDemoTrades() {
const y = viewDate.getFullYear(), m = String(viewDate.getMonth() + 1).padStart(2, '0');
return [
{ id: 'd1', date: y + '-' + m + '-05', pair: 'BTCUSDT', dir: 'Long', risk: 100, rr: 3.5, ret: 350, session: 'New York', setup: 'FVG Reclaim', account: 'Main', note: 'Чистый вход от имбаланса', photos: [] },
{ id: 'd2', date: y + '-' + m + '-10', pair: 'EURUSD', dir: 'Long', risk: 100, rr: 2.0, ret: 200, session: 'London', setup: 'Sweep + MSS', account: 'Main', note: '', photos: [] },
{ id: 'd3', date: y + '-' + m + '-13', pair: 'ETHUSDT', dir: 'Long', risk: 100, rr: -1.0, ret: -100, session: 'Asia', setup: 'Breakout', account: 'Main', note: '', photos: [] },
{ id: 'd4', date: y + '-' + m + '-18', pair: 'XAUUSD', dir: 'Short', risk: 100, rr: 2.5, ret: 250, session: 'New York', setup: 'OB Rejection', account: 'Main', note: '', photos: [] }
];
}
async function initApp() {
applySavedTheme(); updateDisplayModeBtn(); startSessionClock(); initCustomSelects();
const cfg = window.CONFIG || {};
if (!window.supabase || !window.Chart) { setTimeout(initApp, 150); return; }
const isGuestDemo = localStorage.getItem('ice_demo_guest') === '1' || sessionStorage.getItem('ice_demo_guest') === '1';
if (!cfg.url || !cfg.key) {
if (!isGuestDemo) { window.location.href = './login.html'; return; }
localStorage.setItem('ice_demo_guest', '1'); isDemo = true; document.getElementById('btnDemo')?.classList.add('active-demo');
renderUserProfile(); await loadTrades(); return;
}
sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage } });
const { data } = await sb.auth.getSession();
if (data?.session?.user) { currentUser = data.session.user; renderUserProfile(); await loadTrades(); }
else if (isGuestDemo) { localStorage.setItem('ice_demo_guest', '1'); isDemo = true; document.getElementById('btnDemo')?.classList.add('active-demo'); renderUserProfile(); await loadTrades(); }
else { window.location.href = './login.html'; }
}
async function handleLogout() { localStorage.removeItem('ice_demo_guest'); sessionStorage.removeItem('ice_demo_guest'); if (sb) await sb.auth.signOut(); window.location.href = './login.html'; }
async function loadTrades() {
hideError();
if (isDemo) { rawTrades = getDemoTrades(); updateFilters(); renderAll(); return; }
if (!sb || !currentUser) return;
const { data, error } = await sb.from('trades').select('*').order('date', { ascending: true }).order('created_at', { ascending: true });
if (error) { showError('Ошибка загрузки: ' + error.message); return; }
rawTrades = data || [];
const syncEl = document.getElementById('lastSyncTime');
if (syncEl) syncEl.textContent = new Date().toLocaleTimeString();
updateFilters(); renderAll();
}
switchDrawerTab = function(tabName, btnEl) {
  document.querySelectorAll('.dw-tab').forEach(function(b) { b.classList.remove('active'); });
  if (btnEl) btnEl.classList.add('active');
  document.querySelectorAll('.dw-pane').forEach(function(p) { p.classList.remove('active'); });
  var target = (tabName === 'edit')
    ? document.getElementById('editTradeForm')
    : document.getElementById('dw-pane-' + tabName);
  if (target) target.classList.add('active');
};
function ensureEditTradeModalExists() {
  if (document.getElementById('editTradeForm')) return;

  const old = document.getElementById('tradeDrawerBackdrop');
  if (old) old.remove();

  const wrap = document.createElement('div');
  wrap.className = 'overlay';
  wrap.id = 'tradeDrawerBackdrop';
  wrap.onclick = closeTradeDrawer;
  wrap.innerHTML =
    '<div class="modal trade-sheet-modal" onclick="event.stopPropagation()">' +
      '<div class="ts-topbar">' +
        '<button type="button" class="ts-circle-btn" onclick="closeTradeDrawer()">‹</button>' +
        '<div style="text-align:center;">' +
          '<h3 id="dwPairTitle">BTCUSDT</h3>' +
          '<div class="sub-hint" id="dwSubDate" style="font-size:10.5px;">2026-12-26 · New York</div>' +
        '</div>' +
        '<button type="button" class="ts-circle-btn" onclick="closeTradeDrawer()">✕</button>' +
      '</div>' +
      '<div style="padding:10px 14px 0;background:#0b0d13;">' +
        '<div class="drawer-tabs">' +
          '<button type="button" class="dw-tab active" onclick="switchDrawerTab(\'edit\', this)">Детали сделки</button>' +
          '<button type="button" class="dw-tab" onclick="switchDrawerTab(\'shots\', this)">Скриншоты (<span id="dwShotsCount">0</span>)</button>' +
        '</div>' +
      '</div>' +
      '<form id="editTradeForm" class="dw-pane active ts-body" onsubmit="updateTrade(event)">' +
        '<input type="hidden" id="edId" />' +
        '<div class="ts-card ts-hero-card">' +
          '<div class="ts-hero-top">' +
            '<div>' +
              '<div class="sub-hint">Результат сделки ⓘ</div>' +
              '<div class="ts-big-pct pos" id="edHeroPct">+0.00%</div>' +
              '<div class="sub-hint" id="edHeroUsd">+$0.00 · Счёт: Main</div>' +
            '</div>' +
            '<svg class="ts-sparkline" viewBox="0 0 140 54">' +
              '<path id="edSparkArea" d="M4,46 L28,38 L52,41 L78,26 L104,22 L136,8 L136,52 L4,52 Z" fill="url(#tsGradGreen)"/>' +
              '<path id="edSparkLine" d="M4,46 L28,38 L52,41 L78,26 L104,22 L136,8" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>' +
          '</div>' +
          '<div class="outcome-pills" style="margin-bottom:0;margin-top:12px;">' +
            '<button type="button" class="out-pill ed-out-pill win" data-out="Win" onclick="setEditOutcome(\'Win\')">↗ Прибыль</button>' +
            '<button type="button" class="out-pill ed-out-pill" data-out="Loss" onclick="setEditOutcome(\'Loss\')">↘ Убыток</button>' +
            '<button type="button" class="out-pill ed-out-pill" data-out="BE" onclick="setEditOutcome(\'BE\')">⊖ Б/у</button>' +
          '</div>' +
        '</div>' +
        '<div class="ts-two-cards">' +
          '<div class="ts-card ts-mini-card"><label>Инструмент *</label><input type="text" id="edPair" list="pairsDatalist" required /></div>' +
          '<div class="ts-card ts-mini-card"><label>Направление</label><select id="edDir"><option value="Long">Long (Покупка)</option><option value="Short">Short (Продажа)</option></select></div>' +
        '</div>' +
        '<div class="ts-card">' +
          '<div class="ts-sec-title">Параметры сделки</div>' +
          '<div class="form-grid">' +
            '<div class="form-group"><label>Риск (%)</label><input type="number" step="any" id="edRiskPct" oninput="recalcEditForm(\'riskPct\')" /></div>' +
            '<div class="form-group"><label>Risk / Reward (1 : X)</label><input type="number" step="any" id="edRr" oninput="recalcEditForm(\'rr\')" /></div>' +
            '<div class="form-group"><label>Дата *</label><input type="date" id="edDate" required /></div>' +
            '<div class="form-group"><label>Торговая сессия</label><select id="edSession"><option value="London">London</option><option value="New York">New York</option><option value="Asia">Asia</option><option value="Sydney">Sydney</option></select></div>' +
            '<div class="form-group"><label>Счёт (Account)</label><input type="text" id="edAccount" oninput="recalcEditForm(\'rr\')" /></div>' +
            '<div class="form-group"><label>Сетап</label><input type="text" id="edSetup" /></div>' +
            '<div class="form-group"><label>Результат (%)</label><input type="number" step="any" id="edRetPct" oninput="recalcEditForm(\'retPct\')" /></div>' +
            '<div class="form-group"><label>Net P&L ($) *</label><input type="number" step="any" id="edRet" required oninput="recalcEditForm(\'retUsd\')" /></div>' +
          '</div>' +
          '<input type="hidden" id="edRisk" />' +
        '</div>' +
        '<div class="ts-card"><div class="form-group full"><label>Заметка / Разбор сделки</label><textarea id="edNote" rows="3"></textarea></div></div>' +
        '<div class="ts-footer-btns">' +
          '<button type="button" class="ts-btn-cancel" style="color:#f87171;border-color:var(--red-border);" onclick="deleteFromDrawer()">Удалить</button>' +
          '<button type="submit" class="ts-btn-save">✓ Сохранить</button>' +
        '</div>' +
      '</form>' +
      '<div id="dw-pane-shots" class="dw-pane ts-body">' +
        '<div class="ts-card">' +
          '<div class="ts-sec-title">Графики и скриншоты</div>' +
          '<label class="shot-dropzone">' +
            '<input type="file" id="edAddPhoto" accept="image/*" style="display:none;" onchange="uploadPhotoToTrade(event)" />' +
            '<div class="shot-drop-icon">' +
              '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>' +
            '</div>' +
            '<div class="shot-drop-title">Добавить скриншот графика</div>' +
            '<div class="sub-hint">PNG, JPG или WebP · Нажмите для выбора</div>' +
          '</label>' +
          '<div id="dwShotsList" class="dw-shots-list" style="margin-top:14px;"></div>' +
        '</div>' +
      '</div>' +
    '</div>';

  document.body.appendChild(wrap);
}


openTradeDrawer = function(id) {
  ensureEditTradeModalExists();
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;
  activeDrawerTrade = trade;

  document.getElementById('dwPairTitle').textContent = trade.pair || 'TRADE';
  document.getElementById('dwSubDate').textContent = (trade.date || '') + ' · ' + (trade.session || 'No session');

  document.getElementById('edId').value = trade.id;
  document.getElementById('edDate').value = trade.date || '';
  document.getElementById('edPair').value = trade.pair || '';
  document.getElementById('edDir').value = trade.dir || 'Long';
  document.getElementById('edRet').value = trade.ret ?? 0;
  document.getElementById('edRisk').value = trade.risk || '';
  document.getElementById('edRr').value = trade.rr || '';
  document.getElementById('edSession').value = trade.session || 'New York';
  document.getElementById('edSetup').value = trade.setup || '';
  document.getElementById('edAccount').value = trade.account || 'Main';
  document.getElementById('edNote').value = trade.note || '';

  const cap = getAccountCapitalByName(trade.account);
  const ret = Number(trade.ret || 0);
  const risk = Number(trade.risk || 0);
  document.getElementById('edRetPct').value = cap > 0 ? +((ret / cap) * 100).toFixed(2) : '';
  document.getElementById('edRiskPct').value = (cap > 0 && risk > 0) ? +((risk / cap) * 100).toFixed(2) : '';

  switchDrawerTab('edit', document.querySelector('#tradeDrawerBackdrop .dw-tab'));
  initCustomSelects();
  renderDrawerShots(trade);
  renderDrawerHistory(trade);
  updateEditHeroCard();

  const backdrop = document.getElementById('tradeDrawerBackdrop');
  backdrop.style.display = 'flex';
  backdrop.classList.add('open');
};

const _prevInitCustomSelects = initCustomSelects;
initCustomSelects = function() {
  _prevInitCustomSelects();
  ['fDir', 'fSession', 'edDir', 'edSession'].forEach(function(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'block';
  });
};
// --- Гарантированное восстановление всех кнопок шапки (ПК + Телефон) ---
(function ensureAllTopbarButtons() {
  const controls = document.querySelector('.topbar-controls');
  if (controls) {
    // 1. Кнопка "$ / %" на ПК
    if (!document.getElementById('btnDisplayMode')) {
      const modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = 'pill-btn' + (displayMode === 'PCT' ? ' active-demo' : '');
      modeBtn.id = 'btnDisplayMode';
      modeBtn.textContent = displayMode === 'PCT' ? 'Режим: %' : 'Режим: $';
      modeBtn.onclick = toggleDisplayMode;
      const demoBtn = document.getElementById('btnDemo');
      controls.insertBefore(modeBtn, demoBtn || controls.firstChild);
    }
    // 2. Кнопка "Виджеты" на ПК
    if (!document.getElementById('btnEditDash')) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'pill-btn';
      editBtn.id = 'btnEditDash';
      editBtn.textContent = 'Виджеты';
      editBtn.onclick = toggleEditDashboard;
      const addBtn = controls.querySelector('.btn-ai');
      controls.insertBefore(editBtn, addBtn || null);
    }
  }

  // 3. Мобильные круглые кнопки в правом углу шапки
  const topbar = document.querySelector('.topbar');
  const heading = document.getElementById('pageHeading');
  if (topbar && heading) {
    let headRow = topbar.querySelector('.topbar-head-row');
    if (!headRow) {
      headRow = document.createElement('div');
      headRow.className = 'topbar-head-row';
      const leftBox = document.createElement('div');
      leftBox.className = 'mob-left-title';
      leftBox.innerHTML = '<button type="button" class="mob-burger-btn" onclick="toggleMobileSidebar()"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg></button>';
      leftBox.appendChild(heading);
      headRow.appendChild(leftBox);
      topbar.insertBefore(headRow, topbar.firstChild);
    }

    let rightBox = headRow.querySelector('.mob-top-actions');
    if (!rightBox) {
      rightBox = document.createElement('div');
      rightBox.className = 'mob-top-actions';
      headRow.appendChild(rightBox);
    }

    rightBox.innerHTML =
      '<button type="button" class="mob-circle-btn ' + (displayMode === 'PCT' ? 'active' : '') + '" id="mobModeCircleBtn" onclick="toggleDisplayMode()">' + (displayMode === 'PCT' ? '%' : '$') + '</button>' +
      '<button type="button" class="mob-circle-btn" id="mobFilterToggleBtn" onclick="toggleMobileFilters()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg></button>' +
      '<button type="button" class="mob-circle-btn" onclick="switchTab(\'prop\')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg></button>' +
      '<button type="button" class="mob-circle-btn" id="mobEditWidgetBtn" onclick="toggleEditDashboard()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></button>';
  }
})();
// --- Финальный фикс селектов и дублей кнопок в шапке ---
initCustomSelects = function() {
  document.querySelectorAll('select').forEach(function(sel) {
    sel.style.display = sel.closest('.form-group, .ts-mini-card') ? 'block' : 'inline-block';
  });
};

(function removeDuplicateTopbarBtns() {
  const controls = document.querySelector('.topbar-controls');
  if (!controls) return;
  let seenMonth = false;
  controls.querySelectorAll('button.pill-btn').forEach(function(btn) {
    if (btn.textContent.trim() === 'This Month') {
      if (seenMonth) btn.remove();
      else seenMonth = true;
    }
  });
})();
// --- Принудительное наполнение и отображение текста в select ---
(function fixSelectOptionsAndColor() {
  const accSel = document.getElementById('filterAccount');
  const pairSel = document.getElementById('filterPair');
  if (accSel && accSel.options.length === 0) {
    accSel.innerHTML = '<option value="ALL">All Accounts ($)</option>';
  }
  if (pairSel && pairSel.options.length === 0) {
    pairSel.innerHTML = '<option value="ALL">Filters (All Pairs)</option>';
  }
  document.querySelectorAll('select').forEach(function(sel) {
    if (sel.selectedIndex < 0 && sel.options.length > 0) sel.selectedIndex = 0;
    sel.style.color = '#f3f4f8';
    sel.style.webkitTextFillColor = '#f3f4f8';
  });
})();
function renderTopbarDropdownButtons() {
  const controls = document.querySelector('.topbar-controls');
  const accSel = document.getElementById('filterAccount');
  const pairSel = document.getElementById('filterPair');
  if (!controls || !accSel || !pairSel) return;

  const cur = String.fromCharCode(36);
  const accounts = [...new Set(['Main', ...getPropAccounts().map(a => a.name), ...rawTrades.map(t => t.account).filter(Boolean)])];
  const pairs = [...new Set(rawTrades.map(t => t.pair).filter(Boolean))];

  const curAccVal = accSel.value || 'ALL';
  accSel.innerHTML = '<option value="ALL">All Accounts (' + cur + ')</option>' + accounts.map(a => '<option value="' + a + '">' + a + '</option>').join('');
  accSel.value = accounts.includes(curAccVal) ? curAccVal : 'ALL';

  const curPairVal = pairSel.value || 'ALL';
  pairSel.innerHTML = '<option value="ALL">Filters (All Pairs)</option>' + pairs.map(p => '<option value="' + p + '">' + p + '</option>').join('');
  pairSel.value = pairs.includes(curPairVal) ? curPairVal : 'ALL';

  [
    { sel: accSel, btnId: 'btnFilterAccVisual', menuId: 'menuFilterAccVisual', fallback: 'All Accounts ($)' },
    { sel: pairSel, btnId: 'btnFilterPairVisual', menuId: 'menuFilterPairVisual', fallback: 'Filters (All Pairs)' }
  ].forEach(function(cfg) {
    let btn = document.getElementById(cfg.btnId);
    let menu = document.getElementById(cfg.menuId);

    if (!btn) {
      const wrap = document.createElement('div');
      wrap.style.position = 'relative';
      wrap.style.display = 'inline-block';

      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = cfg.btnId;
      btn.className = 'pill-btn';
      btn.style.minWidth = '145px';
      btn.style.justifyContent = 'space-between';

      menu = document.createElement('div');
      menu.id = cfg.menuId;
      menu.className = 'topbar-custom-menu';

      btn.onclick = function(e) {
        e.stopPropagation();
        const isOpen = menu.style.display === 'flex';
        document.querySelectorAll('.topbar-custom-menu').forEach(m => m.style.display = 'none');
        if (!isOpen) menu.style.display = 'flex';
      };

      wrap.appendChild(btn);
      wrap.appendChild(menu);
      controls.insertBefore(wrap, cfg.sel);
    }

    const curOpt = cfg.sel.options[cfg.sel.selectedIndex];
    const labelText = curOpt ? curOpt.textContent : cfg.fallback;
    btn.innerHTML = '<span>' + labelText + '</span><span style="opacity:0.7;font-size:10px;margin-left:8px;">▼</span>';

    menu.innerHTML = Array.from(cfg.sel.options).map(function(opt, idx) {
      const active = idx === cfg.sel.selectedIndex;
      return '<div class="cselect-opt ' + (active ? 'selected' : '') + '" onclick="selectTopbarOption(\'' + cfg.sel.id + '\',' + idx + ')">' + opt.textContent + '</div>';
    }).join('');
  });
}
// --- Кастомные выпадающие списки в карточках сделок ---
function buildSheetDropdowns() {
  const selectIds = ['fDir', 'fSession', 'edDir', 'edSession'];
  selectIds.forEach(function(id) {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.style.setProperty('display', 'none', 'important');

    let wrap = sel.parentElement.querySelector('.sheet-dd-wrap[data-for="' + id + '"]');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'sheet-dd-wrap';
      wrap.dataset.for = id;
      wrap.innerHTML =
        '<button type="button" class="sheet-dd-btn">' +
          '<span class="sheet-dd-val"></span>' +
          '<span class="sheet-dd-arrow">▼</span>' +
        '</button>' +
        '<div class="sheet-dd-list"></div>';

      wrap.querySelector('.sheet-dd-btn').addEventListener('click', function(e) {
        e.stopPropagation();
        const wasOpen = wrap.classList.contains('open');
        document.querySelectorAll('.sheet-dd-wrap.open').forEach(w => w.classList.remove('open'));
        if (!wasOpen) wrap.classList.add('open');
      });

      sel.parentElement.appendChild(wrap);
    }

    const curOpt = sel.options[sel.selectedIndex] || sel.options[0];
    wrap.querySelector('.sheet-dd-val').textContent = curOpt ? curOpt.textContent : '';

    const listEl = wrap.querySelector('.sheet-dd-list');
    listEl.innerHTML = Array.from(sel.options).map(function(opt, idx) {
      const isAct = idx === sel.selectedIndex;
      return '<div class="sheet-dd-item ' + (isAct ? 'active' : '') + '" data-idx="' + idx + '">' + opt.textContent + '</div>';
    }).join('');

    listEl.querySelectorAll('.sheet-dd-item').forEach(function(item) {
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        sel.selectedIndex = Number(this.dataset.idx);
        wrap.classList.remove('open');
        buildSheetDropdowns();
        sel.dispatchEvent(new Event('change'));
      });
    });
  });

  // Выпадающий список созданных счетов для полей fAccount и edAccount
  ['fAccount', 'edAccount'].forEach(function(inpId) {
    const inp = document.getElementById(inpId);
    if (!inp) return;
    const accNames = [...new Set(['Main', ...getPropAccounts().map(a => a.name)])];
    let wrap = inp.parentElement.querySelector('.sheet-dd-wrap[data-for="' + inpId + '"]');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'sheet-dd-wrap';
      wrap.dataset.for = inpId;
      wrap.innerHTML = '<div class="sheet-dd-list"></div>';
      inp.parentElement.appendChild(wrap);

      inp.addEventListener('focus', function() {
        document.querySelectorAll('.sheet-dd-wrap.open').forEach(w => w.classList.remove('open'));
        wrap.classList.add('open');
      });
    }
    const listEl = wrap.querySelector('.sheet-dd-list');
    listEl.innerHTML = accNames.map(function(name) {
      const isAct = inp.value.trim() === name;
      return '<div class="sheet-dd-item ' + (isAct ? 'active' : '') + '">' + name + '</div>';
    }).join('');
    listEl.querySelectorAll('.sheet-dd-item').forEach(function(item) {
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        inp.value = this.textContent;
        wrap.classList.remove('open');
        inp.dispatchEvent(new Event('input'));
      });
    });
  });
}

document.addEventListener('click', function() {
  document.querySelectorAll('.sheet-dd-wrap.open').forEach(w => w.classList.remove('open'));
});

const _ddOpenTradeModal = openTradeModal;
openTradeModal = function(presetDate) {
  _ddOpenTradeModal(presetDate);
  buildSheetDropdowns();
};

const _ddOpenTradeDrawer = openTradeDrawer;
openTradeDrawer = function(id) {
  _ddOpenTradeDrawer(id);
  buildSheetDropdowns();
};

// =========================================================
// НЕЗАВИСИМОЕ ХРАНЕНИЕ И РАСЧЁТ % И $ ПО КАЖДОЙ СДЕЛКЕ
// =========================================================
function getTradePct(t) {
  if (t.ret_pct !== undefined && t.ret_pct !== null && t.ret_pct !== '') {
    return Number(t.ret_pct);
  }
  const m = (t.note || '').match(/\[PCT:([+-]?\d+(?:\.\d+)?)\]/);
  if (m) return parseFloat(m[1]);
  return 0;
}

function getTradeUsd(t) {
  return Number(t.ret || 0);
}

// Форма новой и старой сделки: % и $ не перезаписывают друг друга
function syncTradeMath(prefix, changedField) {
  const riskPctEl = document.getElementById(prefix + 'RiskPct');
  const rrEl = document.getElementById(prefix + 'Rr');
  const retPctEl = document.getElementById(prefix + 'RetPct');
  const retUsdEl = document.getElementById(prefix + 'Ret');
  if (!retPctEl || !retUsdEl) return;

  const outcome = (prefix === 'f') ? currentFormOutcome : currentEditOutcome;
  let riskPct = parseFloat(riskPctEl?.value);
  let rr = parseFloat(rrEl?.value);
  let retPct = parseFloat(retPctEl.value);
  let retUsd = parseFloat(retUsdEl.value);

  // 1. Если пользователь вручную вписал Результат (%) — трогаем ТОЛЬКО %
  if (changedField === 'retPct') {
    if (!isNaN(retPct) && !isNaN(riskPct) && riskPct > 0) {
      rrEl.value = +(Math.abs(retPct) / riskPct).toFixed(2);
    }
    prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
    return;
  }

  // 2. Если пользователь вручную вписал Net P&L ($) — трогаем ТОЛЬКО $
  if (changedField === 'retUsd') {
    prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
    return;
  }

  // 3. Если изменился Риск (%), R:R или кнопка исхода — считаем ТОЛЬКО %
  if (!isNaN(riskPct) && riskPct > 0) {
    if (outcome === 'BE') {
      retPctEl.value = 0;
    } else if (outcome === 'Loss') {
      retPctEl.value = -Math.abs(riskPct);
    } else if (!isNaN(rr)) {
      retPctEl.value = +(riskPct * Math.abs(rr)).toFixed(2);
    }
  }

  prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
}

recalcTradeForm = function(source) { syncTradeMath('f', source); };
recalcEditForm = function(source) { syncTradeMath('ed', source); };

// Сохранение новой сделки: сохраняем % в [PCT:...] внутри note (не требует правки таблицы БД) и $ в ret
saveTrade = async function(e) {
  e.preventDefault();
  const retUsdVal = parseFloat(document.getElementById('fRet').value) || 0;
  const retPctRaw = document.getElementById('fRetPct').value.trim();
  const retPctVal = retPctRaw !== '' ? parseFloat(retPctRaw) : null;

  let rawNote = document.getElementById('fNote').value.trim();
  rawNote = rawNote.replace(/\s*\[PCT:[+-]?\d+(?:\.\d+)?\]/g, '').trim();
  if (retPctVal !== null && !isNaN(retPctVal)) {
    rawNote = (rawNote ? rawNote + '\n' : '') + '[PCT:' + retPctVal + ']';
  }

  const isWin = (retPctVal !== null ? retPctVal > 0 : retUsdVal > 0);
  const isLoss = (retPctVal !== null ? retPctVal < 0 : retUsdVal < 0);

  const payload = {
    date: document.getElementById('fDate').value,
    pair: document.getElementById('fPair').value.toUpperCase().trim(),
    dir: document.getElementById('fDir').value,
    ret: retUsdVal,
    outcome: isWin ? 'Win' : (isLoss ? 'Loss' : 'BE'),
    risk: parseFloat(document.getElementById('fRiskPct').value) || null,
    rr: parseFloat(document.getElementById('fRr').value) || null,
    session: document.getElementById('fSession').value,
    setup: document.getElementById('fSetup').value.trim(),
    account: document.getElementById('fAccount').value.trim() || 'Main',
    note: rawNote,
    photos: []
  };

  if (isDemo) {
    payload.id = 'd_' + Date.now();
    rawTrades.push(payload);
    closeTradeModal();
    document.getElementById('tradeForm').reset();
    updateFilters();
    renderAll();
    return;
  }

  for (const inpId of ['fPhoto', 'fPhotoExit']) {
    const inp = document.getElementById(inpId);
    if (inp && inp.files && inp.files.length > 0 && currentUser) {
      const file = inp.files[0];
      const path = currentUser.id + '/' + Date.now() + '_' + file.name;
      const { error: upErr } = await sb.storage.from('shots').upload(path, file);
      if (!upErr) payload.photos.push(path);
    }
  }

  const { error } = await sb.from('trades').insert([payload]);
  if (error) { alert('Ошибка сохранения: ' + error.message); return; }
  closeTradeModal();
  document.getElementById('tradeForm').reset();
  await loadTrades();
};

// Обновление старой сделки: также сохраняет % и $ раздельно
updateTrade = async function(e) {
  e.preventDefault();
  const id = document.getElementById('edId').value;
  const retUsdVal = parseFloat(document.getElementById('edRet').value) || 0;
  const retPctRaw = document.getElementById('edRetPct').value.trim();
  const retPctVal = retPctRaw !== '' ? parseFloat(retPctRaw) : null;

  let rawNote = document.getElementById('edNote').value.trim();
  rawNote = rawNote.replace(/\s*\[PCT:[+-]?\d+(?:\.\d+)?\]/g, '').trim();
  if (retPctVal !== null && !isNaN(retPctVal)) {
    rawNote = (rawNote ? rawNote + '\n' : '') + '[PCT:' + retPctVal + ']';
  }

  const isWin = (retPctVal !== null ? retPctVal > 0 : retUsdVal > 0);
  const isLoss = (retPctVal !== null ? retPctVal < 0 : retUsdVal < 0);

  const updated = {
    date: document.getElementById('edDate').value,
    pair: document.getElementById('edPair').value.toUpperCase().trim(),
    dir: document.getElementById('edDir').value,
    ret: retUsdVal,
    outcome: isWin ? 'Win' : (isLoss ? 'Loss' : 'BE'),
    risk: parseFloat(document.getElementById('edRiskPct').value) || null,
    rr: parseFloat(document.getElementById('edRr').value) || null,
    session: document.getElementById('edSession').value,
    setup: document.getElementById('edSetup').value.trim(),
    account: document.getElementById('edAccount').value.trim() || 'Main',
    note: rawNote
  };

  if (isDemo) {
    const idx = rawTrades.findIndex(t => String(t.id) === String(id));
    if (idx !== -1) rawTrades[idx] = { ...rawTrades[idx], ...updated };
    updateFilters();
    renderAll();
    closeTradeDrawer();
    return;
  }

  const { error } = await sb.from('trades').update(updated).eq('id', id);
  if (error) { alert('Ошибка: ' + error.message); return; }
  closeTradeDrawer();
  await loadTrades();
};

// При открытии старой сделки подставляем отдельно её % и отдельно её $
const _sepOpenTradeDrawer = openTradeDrawer;
openTradeDrawer = function(id) {
  _sepOpenTradeDrawer(id);
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (!trade) return;

  const pct = getTradePct(trade);
  const usd = getTradeUsd(trade);
  const cleanNote = (trade.note || '').replace(/\s*\[PCT:[+-]?\d+(?:\.\d+)?\]/g, '').trim();

  document.getElementById('edRetPct').value = pct !== 0 ? pct : '';
  document.getElementById('edRet').value = usd !== 0 ? usd : '';
  document.getElementById('edRiskPct').value = trade.risk || '';
  document.getElementById('edNote').value = cleanNote;
  updateEditHeroCard();
};

// На дашборде: в режиме "%" берём прямые % сделок, в режиме "$" — прямые $ сделок
const _sepGetFilteredTrades = getFilteredTrades;
getFilteredTrades = function() {
  const list = _sepGetFilteredTrades();
  return list.map(t => {
    const val = (displayMode === 'PCT') ? getTradePct(t) : getTradeUsd(t);
    return { ...t, _activeVal: val };
  });
};

fmtVal = function(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') return sign + abs.toFixed(2) + '%';
  const cur = String.fromCharCode(36);
  return abs >= 1000 ? sign + cur + (abs / 1000).toFixed(2) + 'K' : sign + cur + abs.toFixed(2);
};

fmtExact = function(n, withPlus) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : (withPlus && num > 0 ? '+' : '');
  const abs = Math.abs(num);
  if (displayMode === 'PCT') return sign + abs.toFixed(2) + '%';
  const cur = String.fromCharCode(36);
  return sign + cur + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// Переопределяем рендер KPI, календаря, графиков и таблиц на использование _activeVal (чистый % или чистый $)
const _sepRenderAll = renderAll;
renderAll = function() {
  const mapped = getFilteredTrades().map(t => ({ ...t, ret: t._activeVal }));
  renderDashboardGrid(mapped);
  renderTables(mapped);
  renderSessionPerformance(mapped);
  renderPropAccounts();
  initDayPlan();
  renderRules();
  initCustomSelects();
};
// =========================================================
// АВТОРАСЧЁТ ПРИБЫЛИ В % ПО ФОРМУЛЕ NOTION (РИСК % * RR)
// =========================================================
function calcNotionPercent(prefix, source) {
  const riskEl = document.getElementById(prefix + 'RiskPct');
  const rrEl = document.getElementById(prefix + 'Rr');
  const retPctEl = document.getElementById(prefix + 'RetPct');
  if (!riskEl || !rrEl || !retPctEl) return;

  const risk = parseFloat(String(riskEl.value).replace(',', '.'));
  const rr = parseFloat(String(rrEl.value).replace(',', '.'));
  const outcome = (prefix === 'f') ? currentFormOutcome : currentEditOutcome;

  // Если пользователь вручную вбил сам процент результата — обновляем только карточку сверху
  if (source === 'retPct') {
    prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
    return;
  }

  // Если пользователь вручную вбил доллары — тоже не трогаем проценты
  if (source === 'retUsd') {
    prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
    return;
  }

  // Формула Notion:
  // 1) Прибыль: Риск(%) * RR
  // 2) Убыток: -Риск(%)
  // 3) Б/у: 0
  if (!isNaN(risk) && risk > 0) {
    let resultPct = 0;
    if (outcome === 'BE') {
      resultPct = 0;
    } else if (outcome === 'Loss') {
      resultPct = -Math.abs(risk);
    } else {
      if (!isNaN(rr)) {
        resultPct = +(risk * Math.abs(rr)).toFixed(2);
      } else {
        prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
        return;
      }
    }
    retPctEl.value = resultPct;
  }

  prefix === 'f' ? updateTradeHeroCard() : updateEditHeroCard();
}

recalcTradeForm = function(source) { calcNotionPercent('f', source); };
recalcEditForm = function(source) { calcNotionPercent('ed', source); };

setTradeOutcome = function(outcome, btnEl) {
  currentFormOutcome = outcome;
  document.querySelectorAll('#tradeModal .out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));
  if (btnEl) btnEl.classList.add('active', outcome.toLowerCase());
  calcNotionPercent('f', 'outcome');
};

setEditOutcome = function(outcome) {
  currentEditOutcome = outcome;
  document.querySelectorAll('#tradeDrawerBackdrop .ed-out-pill').forEach(b => b.classList.remove('active', 'win', 'loss', 'be'));
  document.querySelector('#tradeDrawerBackdrop .ed-out-pill[data-out="' + outcome + '"]')?.classList.add('active', outcome.toLowerCase());
  calcNotionPercent('ed', 'outcome');
};

// Вешаем мгновенный пересчёт при каждом нажатии клавиши в полях Риск (%) и R:R
['f', 'ed'].forEach(function(p) {
  ['RiskPct', 'Rr'].forEach(function(field) {
    const el = document.getElementById(p + field);
    if (el) {
      el.addEventListener('input', function() { calcNotionPercent(p, field.toLowerCase()); });
      el.addEventListener('keyup', function() { calcNotionPercent(p, field.toLowerCase()); });
    }
  });
});

// Также подключаем слушатели при каждом открытии карточки старой сделки
const _notionOpenDrawer = openTradeDrawer;
openTradeDrawer = function(id) {
  _notionOpenDrawer(id);
  const trade = rawTrades.find(t => String(t.id) === String(id));
  if (trade) {
    const pct = getTradePct(trade);
    currentEditOutcome = pct > 0 ? 'Win' : (pct < 0 ? 'Loss' : (Number(trade.ret) > 0 ? 'Win' : (Number(trade.ret) < 0 ? 'Loss' : 'BE')));
  }
  ['RiskPct', 'Rr'].forEach(function(field) {
    const el = document.getElementById('ed' + field);
    if (el && !el.dataset.notionBound) {
      el.dataset.notionBound = '1';
      el.addEventListener('input', function() { calcNotionPercent('ed', field.toLowerCase()); });
    }
  });
};
// --- Импорт сделок вставкой JSON-кода текстом ---
async function handleImportTradesText() {
  const ta = document.getElementById('importJsonTextarea');
  const st = document.getElementById('importStatusMsg');
  if (!ta) return;

  const text = ta.value.trim();
  if (!text) {
    if (st) st.innerHTML = '<span class="c-red">Вставьте JSON-код в поле выше.</span>';
    return;
  }

  try {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed.trades) ? parsed.trades : (Array.isArray(parsed.data) ? parsed.data : []));

    if (!items.length) {
      if (st) st.innerHTML = '<span class="c-red">В коде не найдены сделки (массив trades пуст).</span>';
      return;
    }

    const norm = items.map(normalizeImportedTrade);

    if (isDemo || !sb || !currentUser) {
      norm.forEach((t, i) => { t.id = 'imp_' + Date.now() + '_' + i; });
      rawTrades = [...rawTrades, ...norm];
      updateFilters();
      renderAll();
      ta.value = '';
      if (st) st.innerHTML = '<span class="c-green">Импортировано ' + norm.length + ' сделок в текущий просмотр!</span>';
      return;
    }

    if (st) st.textContent = 'Загрузка ' + norm.length + ' сделок в базу...';
    const { error } = await sb.from('trades').insert(norm);
    if (error) {
      if (st) st.innerHTML = '<span class="c-red">Ошибка импорта: ' + error.message + '</span>';
      return;
    }

    ta.value = '';
    await loadTrades();
    if (st) st.innerHTML = '<span class="c-green">Успешно перенесено ' + norm.length + ' сделок в базу!</span>';
  } catch (err) {
    if (st) st.innerHTML = '<span class="c-red">Ошибка формата JSON: ' + err.message + '</span>';
  }
}
// =========================================================
// МАССОВОЕ ВЫДЕЛЕНИЕ И УДАЛЕНИЕ СДЕЛОК (ALL TRADES)
// =========================================================
var selectedTradeIds = new Set();

function updateBulkDeleteBar() {
  const btn = document.getElementById('btnBulkDeleteTrades');
  const cnt = document.getElementById('bulkSelectedCount');
  const masterChk = document.getElementById('selectAllTradesChk');
  const totalChks = document.querySelectorAll('.row-trade-chk').length;

  if (cnt) cnt.textContent = selectedTradeIds.size;
  if (btn) btn.style.display = selectedTradeIds.size > 0 ? 'inline-flex' : 'none';
  if (masterChk) {
    masterChk.checked = totalChks > 0 && selectedTradeIds.size === totalChks;
    masterChk.indeterminate = selectedTradeIds.size > 0 && selectedTradeIds.size < totalChks;
  }
}

function toggleRowTradeSelect(id, chkEl) {
  const strId = String(id);
  if (chkEl.checked) selectedTradeIds.add(strId);
  else selectedTradeIds.delete(strId);

  const tr = chkEl.closest('tr');
  if (tr) tr.classList.toggle('trade-row-selected', chkEl.checked);
  updateBulkDeleteBar();
}

function toggleSelectAllTrades(masterChk) {
  const chks = document.querySelectorAll('.row-trade-chk');
  selectedTradeIds.clear();
  chks.forEach(chk => {
    chk.checked = masterChk.checked;
    const tr = chk.closest('tr');
    if (tr) tr.classList.toggle('trade-row-selected', masterChk.checked);
    if (masterChk.checked) selectedTradeIds.add(String(chk.dataset.id));
  });
  updateBulkDeleteBar();
}

async function bulkDeleteSelectedTrades() {
  const count = selectedTradeIds.size;
  if (count === 0) return;
  if (!confirm('Удалить выбранные сделки (' + count + ' шт.)? Это действие нельзя отменить.')) return;

  const idsToDelete = Array.from(selectedTradeIds);

  if (isDemo || !sb || !currentUser) {
    rawTrades = rawTrades.filter(t => !selectedTradeIds.has(String(t.id)));
    selectedTradeIds.clear();
    updateFilters();
    renderAll();
    return;
  }

  const { error } = await sb.from('trades').delete().in('id', idsToDelete);
  if (error) {
    alert('Ошибка массового удаления: ' + error.message);
    return;
  }

  selectedTradeIds.clear();
  await loadTrades();
}

// Обновляем рендер таблицы All Trades, добавляя колонку с чекбоксами
const _bulkBaseRenderTables = renderTables;
renderTables = function(trades) {
  _bulkBaseRenderTables(trades);
  const sorted = [...trades].reverse();
  const allBody = document.getElementById('allTradesBody');
  if (!allBody) return;

  // Убираем из выделения ID, которых уже нет в текущем списке
  const validIds = new Set(sorted.map(t => String(t.id)));
  selectedTradeIds.forEach(id => { if (!validIds.has(id)) selectedTradeIds.delete(id); });

  allBody.innerHTML = sorted.map(t => {
    const ret = Number(t.ret);
    const isSel = selectedTradeIds.has(String(t.id));
    const cleanNote = (t.note || '').replace(/\s*\[PCT:[+-]?\d+(?:\.\d+)?\]/g, '').trim();
    return '<tr class="' + (isSel ? 'trade-row-selected' : '') + '" onclick="openTradeDrawer(\'' + t.id + '\')">' +
      '<td style="text-align:center;" onclick="event.stopPropagation();">' +
        '<input type="checkbox" class="trade-chk row-trade-chk" data-id="' + t.id + '" ' + (isSel ? 'checked' : '') + ' onchange="toggleRowTradeSelect(\'' + t.id + '\', this)" />' +
      '</td>' +
      '<td>' + t.date + '</td>' +
      '<td><b>' + t.pair + '</b></td>' +
      '<td><span class="tag-dir ' + (t.dir === 'Short' ? 'tag-short' : 'tag-long') + '">' + (t.dir || 'Long') + '</span></td>' +
      '<td>' + (t.account || 'Main') + '</td>' +
      '<td>' + (t.session || '—') + '</td>' +
      '<td>' + (t.setup || '—') + '</td>' +
      '<td>' + (t.risk ? t.risk + '%' : '—') + '</td>' +
      '<td>' + (t.rr ? t.rr + 'R' : '—') + '</td>' +
      '<td class="' + (ret >= 0 ? 'c-green' : 'c-red') + '"><b>' + fmtExact(ret, true) + '</b></td>' +
      '<td style="color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (cleanNote || '—') + '</td>' +
      '<td><button class="btn-del" onclick="event.stopPropagation(); deleteTrade(\'' + t.id + '\')">✕</button></td>' +
    '</tr>';
  }).join('');

  updateBulkDeleteBar();
};
// =========================================================
// ГАРАНТИРОВАННОЕ ОТОБРАЖЕНИЕ ПРОЦЕНТОВ И СУММ ПО ВСЕМ СДЕЛКАМ
// =========================================================
getTradePct = function(t) {
  if (!t) return 0;
  // 1. Ищем явный тег [PCT:...] в заметке
  const m = (t.note || '').match(/\[PCT:([+-]?\d+(?:[.,]\d+)?)\]/);
  if (m) return parseFloat(m[1].replace(',', '.'));

  // 2. Если есть отдельное поле ret_pct
  if (t.ret_pct !== undefined && t.ret_pct !== null && t.ret_pct !== '') {
    return parseFloat(String(t.ret_pct).replace(',', '.')) || 0;
  }

  // 3. Если ret === 0, но в сделке есть risk (%) и rr / outcome — восстанавливаем % автоматически
  const rawRet = Number(t.ret || 0);
  if (rawRet === 0) {
    const risk = parseFloat(String(t.risk || '').replace(',', '.'));
    const rr = parseFloat(String(t.rr || '').replace(',', '.'));
    const out = (t.outcome || '').toLowerCase();
    if (out === 'loss' || out === 'убыток') {
      return !isNaN(risk) && risk > 0 ? -Math.abs(risk) : 0;
    }
    if ((out === 'win' || out === 'прибыль') && !isNaN(risk) && !isNaN(rr)) {
      return +(risk * Math.abs(rr)).toFixed(2);
    }
    return 0;
  }

  // 4. Если ret не 0 (старые импортированные сделки, где процент лежал прямо в ret)
  return rawRet;
};

// Переопределяем финальный renderAll, чтобы он всегда подставлял правильное значение (ret или %)
renderAll = function() {
  const mapped = getFilteredTrades().map(function(t) {
    const val = (displayMode === 'PCT') ? getTradePct(t) : Number(t.ret || 0);
    return { ...t, ret: val };
  });

  renderDashboardGrid(mapped);
  renderTables(mapped);
  renderSessionPerformance(mapped);
  renderPropAccounts();
  initDayPlan();
  renderRules();
  initCustomSelects();
};

// При первом открытии автоматически включаем режим "%", если в базе только процентные сделки
(function autoSwitchToPctIfNeeded() {
  const _origLoadTrades = loadTrades;
  loadTrades = async function() {
    await _origLoadTrades();
    if (rawTrades.length > 0) {
      const hasUsd = rawTrades.some(t => Math.abs(Number(t.ret || 0)) >= 25);
      const hasPct = rawTrades.some(t => getTradePct(t) !== 0);
      if (!hasUsd && hasPct && displayMode !== 'PCT') {
        displayMode = 'PCT';
        localStorage.setItem('ice_display_mode', 'PCT');
        updateDisplayModeBtn();
        renderAll();
      }
    }
  };
})();
// Синхронизация подсветки активной вкладки в нижней мобильной капсуле
const _syncMobileDockSwitchTab = switchTab;
switchTab = function(tab, el) {
  _syncMobileDockSwitchTab(tab, el);
  document.querySelectorAll('.mnav-btn').forEach(function(btn) {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
};
// =========================================================
// ГАРАНТИРОВАННАЯ РАБОТА ОКНА ДОБАВЛЕНИЯ ПРОП-СЧЁТА
// =========================================================
function ensurePropModalExists() {
  if (document.getElementById('propModal')) return;

  const wrap = document.createElement('div');
  wrap.className = 'overlay';
  wrap.id = 'propModal';
  wrap.onclick = closePropModal;
  wrap.innerHTML =
    '<div class="modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
      '<div class="modal-head">' +
        '<h3 id="propModalTitle">Новый проп-счёт</h3>' +
        '<button type="button" class="btn-del close-x" onclick="closePropModal()">✕</button>' +
      '</div>' +
      '<form id="propForm" onsubmit="savePropAccount(event)">' +
        '<input type="hidden" id="pEditId" />' +
        '<div class="form-grid">' +
          '<div class="form-group full"><label>Название счёта (как в сделках) *</label><input type="text" id="pName" placeholder="Например: Funded 100K" required /></div>' +
          '<div class="form-group"><label>Стартовый баланс ($) *</label><input type="number" step="any" id="pSize" value="100000" required /></div>' +
          '<div class="form-group"><label>Тип / Этап</label><select id="pPhase"><option value="Phase 1">Phase 1</option><option value="Phase 2">Phase 2</option><option value="Funded">Funded</option><option value="Personal">Личный счёт</option></select></div>' +
          '<div class="form-group"><label>Цель прибыли (%)</label><input type="number" step="any" id="pTargetPct" value="8" /></div>' +
          '<div class="form-group"><label>Макс. общая просадка (%)</label><input type="number" step="any" id="pMaxDdPct" value="10" /></div>' +
          '<div class="form-group full"><label>Макс. дневная просадка (%)</label><input type="number" step="any" id="pDailyDdPct" value="5" /></div>' +
        '</div>' +
        '<div class="modal-actions">' +
          '<button type="button" class="pill-btn" onclick="closePropModal()">Отмена</button>' +
          '<button type="submit" class="btn-add-trade btn-inline">Сохранить счёт</button>' +
        '</div>' +
      '</form>' +
    '</div>';
  document.body.appendChild(wrap);
}

openPropModal = function(editId) {
  ensurePropModalExists();
  const modal = document.getElementById('propModal');
  if (!modal) return;

  if (editId) {
    const acc = getPropAccounts().find(a => String(a.id) === String(editId));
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
    document.getElementById('propForm')?.reset();
    document.getElementById('pEditId').value = '';
  }

  modal.style.display = 'flex';
  modal.classList.add('open');
};

closePropModal = function() {
  const modal = document.getElementById('propModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
};
// =========================================================
// ИНТЕРАКТИВНЫЕ ПРОП-СЧЕТА (АВТО-ПРОГРЕСС ОТ $ И % В СДЕЛКАХ)
// =========================================================
renderPropAccounts = function() {
  const cur = String.fromCharCode(36);
  const grid = document.getElementById('propAccountsGrid');
  if (!grid) return;
  const accs = getPropAccounts();

  if (!accs.length) {
    grid.innerHTML =
      '<div class="prop-empty-box">' +
        '<div style="font-size:14px;font-weight:600;color:var(--text-main);margin-bottom:6px;">Счетов пока нет</div>' +
        '<div style="font-size:12px;margin-bottom:14px;">Нажмите «+ Добавить счёт», чтобы задать баланс, цель и лимиты просадки.</div>' +
        '<button class="btn-add-trade btn-inline" onclick="openPropModal()">+ Добавить первый счёт</button>' +
      '</div>';
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  grid.innerHTML = accs.map(acc => {
    const targetName = (acc.name || '').trim().toLowerCase();
    const accTrades = rawTrades.filter(t => (t.account || 'Main').trim().toLowerCase() === targetName);
    const size = Number(acc.size) || 100000;

    // Считаем результат каждой сделки по счёту: если вписаны $ — берём $, если вписаны % — переводим % от размера счёта
    const calcTradeDollarImpact = (t) => {
      const usd = Number(t.ret || 0);
      if (usd !== 0) return usd;
      const pct = getTradePct(t);
      return size * (pct / 100);
    };

    const pnlUsd = accTrades.reduce((s, t) => s + calcTradeDollarImpact(t), 0);
    const pnlPct = (pnlUsd / size) * 100;

    const todayPnlUsd = accTrades
      .filter(t => t.date === todayStr)
      .reduce((s, t) => s + calcTradeDollarImpact(t), 0);
    const todayPnlPct = (todayPnlUsd / size) * 100;

    const targetPct = Number(acc.targetPct) || 0;
    const maxDdPct = Number(acc.maxDdPct) || 0;
    const dailyDdPct = Number(acc.dailyDdPct) || 0;

    // Прогресс цели (0..100%)
    const targetProgress = targetPct > 0 ? Math.min(100, Math.max(0, (pnlPct / targetPct) * 100)) : 0;
    const isPassed = targetPct > 0 && pnlPct >= targetPct;

    // Прогресс общей просадки (0..100% от лимита)
    const ddUsedPctOfLimit = (maxDdPct > 0 && pnlPct < 0) ? Math.min(100, (Math.abs(pnlPct) / maxDdPct) * 100) : 0;

    // Прогресс дневной просадки (0..100% от лимита)
    const dailyUsedPctOfLimit = (dailyDdPct > 0 && todayPnlPct < 0) ? Math.min(100, (Math.abs(todayPnlPct) / dailyDdPct) * 100) : 0;

    const curBalance = size + pnlUsd;
    const pnlFormatted = displayMode === 'PCT'
      ? (pnlPct >= 0 ? '+' : '-') + Math.abs(pnlPct).toFixed(2) + '%'
      : (pnlUsd >= 0 ? '+' + cur : '-' + cur) + Math.abs(pnlUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return '<div class="prop-card" style="' + (isPassed ? 'border-color:var(--green-border);' : '') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
          '<b>' + acc.name + '</b>' +
          '<span class="prop-badge">' + (acc.phase || 'Funded') + '</span>' +
          (isPassed ? '<span class="tag-dir tag-long">PASSED</span>' : '') +
        '</div>' +
        '<div>' +
          '<button class="btn-del" onclick="openPropModal(\'' + acc.id + '\')">Edit</button> ' +
          '<button class="btn-del" onclick="deletePropAccount(\'' + acc.id + '\')">✕</button>' +
        '</div>' +
      '</div>' +

      '<div class="prop-balance-row">' +
        '<div>' +
          '<div class="sub-hint">Баланс (старт ' + cur + size.toLocaleString() + ')</div>' +
          '<div style="font-size:17px;font-weight:700;">' + cur + curBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</div>' +
        '</div>' +
        '<div style="text-align:right;">' +
          '<div class="sub-hint">Net P&L (' + accTrades.length + ' сд.)</div>' +
          '<div style="font-size:15px;font-weight:700;" class="' + (pnlUsd >= 0 ? 'c-green' : 'c-red') + '">' + pnlFormatted + '</div>' +
        '</div>' +
      '</div>' +

      (targetPct > 0
        ? '<div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">' +
              '<span>Цель (' + targetPct + '% / ' + cur + (size * targetPct / 100).toLocaleString() + ')</span>' +
              '<span style="color:#e2e6f3;font-weight:600;">' + Math.max(0, pnlPct).toFixed(2) + '% из ' + targetPct + '% (' + targetProgress.toFixed(0) + '%)</span>' +
            '</div>' +
            '<div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + targetProgress + '%;background:var(--green);"></div></div>' +
          '</div>'
        : '') +

      (maxDdPct > 0
        ? '<div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">' +
              '<span>Общая просадка (' + maxDdPct + '% / ' + cur + (size * maxDdPct / 100).toLocaleString() + ')</span>' +
              '<span style="color:' + (ddUsedPctOfLimit > 75 ? '#f87171' : '#e2e6f3') + ';font-weight:600;">' + (pnlPct < 0 ? Math.abs(pnlPct).toFixed(2) : '0.00') + '% (' + ddUsedPctOfLimit.toFixed(0) + '%)</span>' +
            '</div>' +
            '<div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + ddUsedPctOfLimit + '%;background:var(--red);"></div></div>' +
          '</div>'
        : '') +

      (dailyDdPct > 0
        ? '<div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">' +
              '<span>Дневная просадка (' + dailyDdPct + '% / ' + cur + (size * dailyDdPct / 100).toLocaleString() + ')</span>' +
              '<span style="color:' + (dailyUsedPctOfLimit > 75 ? '#fbbf24' : '#e2e6f3') + ';font-weight:600;">' + (todayPnlPct < 0 ? Math.abs(todayPnlPct).toFixed(2) : '0.00') + '% (' + dailyUsedPctOfLimit.toFixed(0) + '%)</span>' +
            '</div>' +
            '<div class="prop-bar-bg"><div class="prop-bar-fill" style="width:' + dailyUsedPctOfLimit + '%;background:#f59e0b;"></div></div>' +
          '</div>'
        : '') +
    '</div>';
  }).join('');
};

// Делаем выбор счёта в форме новой и старой сделки удобным по клику (без необходимости печатать вручную)
['fAccount', 'edAccount'].forEach(function(inpId) {
  const inp = document.getElementById(inpId);
  if (!inp) return;
  inp.addEventListener('click', function(e) {
    e.stopPropagation();
    if (typeof buildSheetDropdowns === 'function') buildSheetDropdowns();
    const wrap = inp.parentElement.querySelector('.sheet-dd-wrap');
    if (wrap) {
      document.querySelectorAll('.sheet-dd-wrap.open').forEach(w => w.classList.remove('open'));
      wrap.classList.add('open');
    }
  });
});
renderDayPlanCalendar = function() {
  const label = document.getElementById('dpCalMonthLabel');
  const grid = document.getElementById('dpCalDaysGrid');
  if (!label || !grid) return;

  const year = planViewDate.getFullYear();
  const month = planViewDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  label.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mmStr = String(month + 1).padStart(2, '0');
  const selectedStr = document.getElementById('planDate')?.value || new Date().toISOString().slice(0, 10);

  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  let plannedCount = 0;
  let html = '';
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDay + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      html += '<div class="cal-cell empty"></div>';
    } else {
      const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
      const planObj = allPlans[dateStr];
      const hasPlan = Boolean(planObj);
      if (hasPlan) plannedCount++;

      const shortBias = hasPlan && planObj.bias
        ? planObj.bias.split(' ')[0]
        : '';

      const planCls = hasPlan ? ' has-day-plan' : '';
      const selCls = dateStr === selectedStr ? ' selected-plan-day' : '';

      html += '<div class="cal-cell' + planCls + selCls + '" onclick="selectDayPlanDate(\'' + dateStr + '\')">' +
        '<div class="cal-day-num">' + dayNum + '</div>' +
        '<div class="cal-day-info">' +
          (hasPlan ? '<div class="dp-bias-badge">' + (shortBias || 'План') + '</div>' : '') +
        '</div>' +
      '</div>';
    }
  }

  grid.innerHTML = html;

  const pnlPill = document.getElementById('dpMonthPnlPill');
  if (pnlPill) pnlPill.style.display = 'none';

  const cntPill = document.getElementById('dpPlannedDaysPill');
  if (cntPill) {
    cntPill.textContent = plannedCount + (plannedCount === 1 ? ' план' : (plannedCount >= 2 && plannedCount <= 4 ? ' плана' : ' планов'));
    cntPill.className = 'stat-pill ' + (plannedCount > 0 ? 'pos' : '');
  }
};
var planViewDate = new Date();

function changePlanMonth(delta) {
  planViewDate = delta === 0
    ? new Date()
    : new Date(planViewDate.getFullYear(), planViewDate.getMonth() + delta, 1);
  renderDayPlanCalendar();
}

function initDayPlan() {
  const d = document.getElementById('planDate');
  if (d && !d.value) d.value = new Date().toISOString().slice(0, 10);
  loadDayPlan();
  renderDayPlanCalendar();
}

function loadDayPlan() {
  const d = document.getElementById('planDate');
  if (!d || !d.value) return;
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const item = all[d.value] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' };
  document.getElementById('planBias').value = item.bias;
  document.getElementById('planPoi').value = item.poi;
  document.getElementById('planScenario').value = item.scenario;
}

function saveDayPlan() {
  const d = document.getElementById('planDate').value;
  if (!d) return;
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  all[d] = {
    bias: document.getElementById('planBias').value,
    poi: document.getElementById('planPoi').value.trim(),
    scenario: document.getElementById('planScenario').value.trim()
  };
  localStorage.setItem('ice_day_plans', JSON.stringify(all));
  renderDayPlanCalendar();
  alert('План на ' + d + ' сохранён!');
}

function openDayPlanPopup(dateStr) {
  let modal = document.getElementById('dayPlanPopupModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'dayPlanPopupModal';
    modal.onclick = closeDayPlanPopup;
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" onclick="closeDayPlanPopup()">‹</button>' +
          '<div style="text-align:center;">' +
            '<h3 id="dpModalTitle">План дня</h3>' +
            '<div class="sub-hint" id="dpModalSub" style="font-size:10.5px;"></div>' +
          '</div>' +
          '<button type="button" class="ts-circle-btn" onclick="closeDayPlanPopup()">✕</button>' +
        '</div>' +
        '<form class="ts-body" onsubmit="saveDayPlanFromPopup(event)">' +
          '<input type="hidden" id="dpModalDate" />' +
          '<div class="ts-card">' +
            '<div class="form-grid form-grid-1">' +
              '<div class="form-group">' +
                '<label>Daily Bias (Направление)</label>' +
                '<select id="dpModalBias" style="display:block !important;width:100%;height:38px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 10px;">' +
                  '<option value="Bullish (Лонг)">Bullish (Лонг)</option>' +
                  '<option value="Bearish (Шорт)">Bearish (Шорт)</option>' +
                  '<option value="Neutral / Range">Neutral / Range</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Ключевые зоны / POI</label>' +
                '<input type="text" id="dpModalPoi" placeholder="H4 FVG, BSL Лондона, PDL..." />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Основной сценарий и условия входа</label>' +
                '<textarea id="dpModalScenario" rows="5" placeholder="Жду снятие ликвидности Азии..."></textarea>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ts-footer-btns">' +
            '<button type="button" class="ts-btn-cancel" style="color:#f87171;border-color:var(--red-border);" onclick="deleteDayPlanFromPopup()">Удалить</button>' +
            '<button type="submit" class="ts-btn-save">✓ Сохранить план</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(modal);
  }

  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const item = allPlans[dateStr] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' };

  document.getElementById('dpModalDate').value = dateStr;
  document.getElementById('dpModalSub').textContent = dateStr;
  document.getElementById('dpModalTitle').textContent = allPlans[dateStr] ? 'План на день' : 'Новый план дня';
  document.getElementById('dpModalBias').value = item.bias || 'Bullish (Лонг)';
  document.getElementById('dpModalPoi').value = item.poi || '';
  document.getElementById('dpModalScenario').value = item.scenario || '';

  const mainDate = document.getElementById('planDate');
  if (mainDate) {
    mainDate.value = dateStr;
    loadDayPlan();
  }

  modal.style.display = 'flex';
  modal.classList.add('open');
}

function closeDayPlanPopup() {
  const modal = document.getElementById('dayPlanPopupModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

function saveDayPlanFromPopup(e) {
  e.preventDefault();
  const dateStr = document.getElementById('dpModalDate').value;
  if (!dateStr) return;
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  all[dateStr] = {
    bias: document.getElementById('dpModalBias').value,
    poi: document.getElementById('dpModalPoi').value.trim(),
    scenario: document.getElementById('dpModalScenario').value.trim()
  };
  localStorage.setItem('ice_day_plans', JSON.stringify(all));
  if (document.getElementById('planDate')?.value === dateStr) loadDayPlan();
  closeDayPlanPopup();
  renderDayPlanCalendar();
}

function deleteDayPlanFromPopup() {
  const dateStr = document.getElementById('dpModalDate').value;
  if (!dateStr || !confirm('Удалить план на ' + dateStr + '?')) return;
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  delete all[dateStr];
  localStorage.setItem('ice_day_plans', JSON.stringify(all));
  if (document.getElementById('planDate')?.value === dateStr) loadDayPlan();
  closeDayPlanPopup();
  renderDayPlanCalendar();
}

function renderDayPlanCalendar() {
  const label = document.getElementById('dpCalMonthLabel');
  const grid = document.getElementById('dpCalDaysGrid');
  if (!label || !grid) return;

  const year = planViewDate.getFullYear();
  const month = planViewDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  label.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mmStr = String(month + 1).padStart(2, '0');
  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');

  let plannedCount = 0;
  let html = '';
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDay + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      html += '<div class="cal-cell empty"></div>';
    } else {
      const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
      const hasPlan = Boolean(allPlans[dateStr]);
      if (hasPlan) plannedCount++;

      html += '<div class="cal-cell' + (hasPlan ? ' has-day-plan' : '') + '" onclick="openDayPlanPopup(\'' + dateStr + '\')">' +
        '<div class="cal-day-num">' + dayNum + '</div>' +
        '<div class="cal-day-info">' +
          (hasPlan ? '<div class="dp-plan-mark">План</div>' : '') +
        '</div>' +
      '</div>';
    }
  }

  grid.innerHTML = html;

  const cntPill = document.getElementById('dpPlannedDaysPill');
  if (cntPill) {
    cntPill.textContent = plannedCount + (plannedCount === 1 ? ' day' : ' days');
    cntPill.className = 'stat-pill ' + (plannedCount > 0 ? 'pos' : '');
  }
}


function openDayPlanPopup(dateStr) {
  ensureDayPlanModalExists();
  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const item = allPlans[dateStr] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' };

  document.getElementById('dpModalDate').value = dateStr;
  document.getElementById('dpModalSub').textContent = dateStr;
  document.getElementById('dpModalTitle').textContent = allPlans[dateStr] ? 'План на день' : 'Новый план дня';
  document.getElementById('dpModalBias').value = item.bias || 'Bullish (Лонг)';
  document.getElementById('dpModalPoi').value = item.poi || '';
  document.getElementById('dpModalScenario').value = item.scenario || '';

  // Синхронизируем также нижнюю форму
  const mainDate = document.getElementById('planDate');
  if (mainDate) {
    mainDate.value = dateStr;
    loadDayPlan();
  }

  const modal = document.getElementById('dayPlanPopupModal');
  modal.style.display = 'flex';
  modal.classList.add('open');
}

function closeDayPlanPopup() {
  const modal = document.getElementById('dayPlanPopupModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

function saveDayPlanFromPopup(e) {
  e.preventDefault();
  const dateStr = document.getElementById('dpModalDate').value;
  if (!dateStr) return;

  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  all[dateStr] = {
    bias: document.getElementById('dpModalBias').value,
    poi: document.getElementById('dpModalPoi').value.trim(),
    scenario: document.getElementById('dpModalScenario').value.trim()
  };
  localStorage.setItem('ice_day_plans', JSON.stringify(all));

  const mainDate = document.getElementById('planDate');
  if (mainDate && mainDate.value === dateStr) loadDayPlan();

  closeDayPlanPopup();
  renderDayPlanCalendar();
}

function deleteDayPlanFromPopup() {
  const dateStr = document.getElementById('dpModalDate').value;
  if (!dateStr || !confirm('Удалить план на ' + dateStr + '?')) return;

  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  delete all[dateStr];
  localStorage.setItem('ice_day_plans', JSON.stringify(all));

  const mainDate = document.getElementById('planDate');
  if (mainDate && mainDate.value === dateStr) loadDayPlan();

  closeDayPlanPopup();
  renderDayPlanCalendar();
}

// Клик по ячейке календаря открывает всплывающее окно с планом этого дня
selectDayPlanDate = function(dateStr) {
  openDayPlanPopup(dateStr);
};

// Отрисовка календаря планов без процентов (только подсветка дней с планами)
renderDayPlanCalendar = function() {
  const label = document.getElementById('dpCalMonthLabel');
  const grid = document.getElementById('dpCalDaysGrid');
  if (!label || !grid) return;

  const year = planViewDate.getFullYear();
  const month = planViewDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  label.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mmStr = String(month + 1).padStart(2, '0');

  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  let plannedCount = 0;
  let html = '';
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDay + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      html += '<div class="cal-cell empty"></div>';
    } else {
      const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
      const planObj = allPlans[dateStr];
      const hasPlan = Boolean(planObj);
      if (hasPlan) plannedCount++;

      html += '<div class="cal-cell' + (hasPlan ? ' has-day-plan' : '') + '" onclick="openDayPlanPopup(\'' + dateStr + '\')">' +
        '<div class="cal-day-num">' + dayNum + '</div>' +
        '<div class="cal-day-info">' +
          (hasPlan ? '<div class="dp-plan-mark">План</div>' : '') +
        '</div>' +
      '</div>';
    }
  }

  grid.innerHTML = html;

  const pnlPill = document.getElementById('dpMonthPnlPill');
  if (pnlPill) pnlPill.style.display = 'none';

  const cntPill = document.getElementById('dpPlannedDaysPill');
  if (cntPill) {
    cntPill.textContent = plannedCount + (plannedCount === 1 ? ' day' : ' days');
    cntPill.className = 'stat-pill ' + (plannedCount > 0 ? 'pos' : '');
  }
};

// Гарантированное открытие окна плана по клику на любую ячейку дня
(function bindDayPlanCalendarClicks() {
  document.addEventListener('click', function(e) {
    const cell = e.target.closest('#dpCalDaysGrid .cal-cell:not(.empty)');
    if (!cell) return;

    const dayNumEl = cell.querySelector('.cal-day-num');
    if (!dayNumEl) return;

    const dayNum = parseInt(dayNumEl.textContent.trim(), 10);
    if (isNaN(dayNum)) return;

    const year = planViewDate.getFullYear();
    const month = String(planViewDate.getMonth() + 1).padStart(2, '0');
    const day = String(dayNum).padStart(2, '0');
    const dateStr = year + '-' + month + '-' + day;

    if (typeof openDayPlanPopup === 'function') {
      openDayPlanPopup(dateStr);
    }
  });
})();

// =========================================================
// АВТОНОМНОЕ ОКНО ПЛАНА ДНЯ ПРИ НАЖАТИИ НА ЯЧЕЙКУ КАЛЕНДАРЯ
// =========================================================
function openDayPlanPopup(dateStr) {
  let modal = document.getElementById('dayPlanPopupModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'dayPlanPopupModal';
    modal.onclick = function() {
      modal.classList.remove('open');
      modal.style.display = 'none';
    };
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="dpBackBtn">‹</button>' +
          '<div style="text-align:center;">' +
            '<h3 id="dpModalTitle">План дня</h3>' +
            '<div class="sub-hint" id="dpModalSub" style="font-size:10.5px;"></div>' +
          '</div>' +
          '<button type="button" class="ts-circle-btn" id="dpCloseBtn">✕</button>' +
        '</div>' +
        '<form class="ts-body" id="dpPopupForm">' +
          '<input type="hidden" id="dpModalDate" />' +
          '<div class="ts-card">' +
            '<div class="form-grid form-grid-1">' +
              '<div class="form-group">' +
                '<label>Daily Bias (Направление)</label>' +
                '<select id="dpModalBias" style="display:block !important;width:100%;height:38px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 10px;">' +
                  '<option value="Bullish (Лонг)">Bullish (Лонг)</option>' +
                  '<option value="Bearish (Шорт)">Bearish (Шорт)</option>' +
                  '<option value="Neutral / Range">Neutral / Range</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Ключевые зоны / POI</label>' +
                '<input type="text" id="dpModalPoi" placeholder="H4 FVG, BSL Лондона, PDL..." />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Основной сценарий и условия входа</label>' +
                '<textarea id="dpModalScenario" rows="5" placeholder="Жду снятие ликвидности Азии..."></textarea>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ts-footer-btns">' +
            '<button type="button" class="ts-btn-cancel" id="dpDelBtn" style="color:#f87171;border-color:var(--red-border);">Удалить</button>' +
            '<button type="submit" class="ts-btn-save">✓ Сохранить план</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(modal);

    const closeFn = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    document.getElementById('dpBackBtn').onclick = closeFn;
    document.getElementById('dpCloseBtn').onclick = closeFn;

    document.getElementById('dpPopupForm').onsubmit = function(e) {
      e.preventDefault();
      const d = document.getElementById('dpModalDate').value;
      const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
      all[d] = {
        bias: document.getElementById('dpModalBias').value,
        poi: document.getElementById('dpModalPoi').value.trim(),
        scenario: document.getElementById('dpModalScenario').value.trim()
      };
      localStorage.setItem('ice_day_plans', JSON.stringify(all));
      if (document.getElementById('planDate')?.value === d) loadDayPlan();
      closeFn();
      if (typeof renderDayPlanCalendar === 'function') renderDayPlanCalendar();
    };

    document.getElementById('dpDelBtn').onclick = function() {
      const d = document.getElementById('dpModalDate').value;
      if (!confirm('Удалить план на ' + d + '?')) return;
      const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
      delete all[d];
      localStorage.setItem('ice_day_plans', JSON.stringify(all));
      if (document.getElementById('planDate')?.value === d) loadDayPlan();
      closeFn();
      if (typeof renderDayPlanCalendar === 'function') renderDayPlanCalendar();
    };
  }

  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const item = allPlans[dateStr] || { bias: 'Bullish (Лонг)', poi: '', scenario: '' };

  document.getElementById('dpModalDate').value = dateStr;
  document.getElementById('dpModalSub').textContent = dateStr;
  document.getElementById('dpModalTitle').textContent = allPlans[dateStr] ? 'План на день' : 'Новый план дня';
  document.getElementById('dpModalBias').value = item.bias || 'Bullish (Лонг)';
  document.getElementById('dpModalPoi').value = item.poi || '';
  document.getElementById('dpModalScenario').value = item.scenario || '';

  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3500', 'important');
  modal.classList.add('open');
}

document.addEventListener('click', function(e) {
  const cell = e.target.closest('#dpCalDaysGrid .cal-cell:not(.empty)');
  if (!cell) return;
  const numEl = cell.querySelector('.cal-day-num');
  if (!numEl) return;
  const dayNum = parseInt(numEl.textContent.trim(), 10);
  if (isNaN(dayNum)) return;
  const baseDate = (typeof planViewDate !== 'undefined') ? planViewDate : new Date();
  const dateStr = baseDate.getFullYear() + '-' + String(baseDate.getMonth() + 1).padStart(2, '0') + '-' + String(dayNum).padStart(2, '0');
  openDayPlanPopup(dateStr);
});
// =========================================================
// МНОЖЕСТВЕННЫЕ ПЛАНЫ НА ОДИН ДЕНЬ (СПИСОК + КАЛЕНДАРЬ + ПОПАП)
// =========================================================
function getDayPlansArray(dateStr) {
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const val = all[dateStr];
  if (!val) return [];
  if (Array.isArray(val)) return val;
  // Совместимость со старым одиночным планом
  if (val.bias || val.poi || val.scenario) {
    return [{ id: 'legacy_' + dateStr, pair: val.pair || 'Основной', bias: val.bias || 'Bullish (Лонг)', poi: val.poi || '', scenario: val.scenario || '' }];
  }
  return [];
}

function setDayPlansArray(dateStr, list) {
  const all = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  if (!list || list.length === 0) delete all[dateStr];
  else all[dateStr] = list;
  localStorage.setItem('ice_day_plans', JSON.stringify(all));
}

// Обновляем нижнюю форму на странице "План дня", чтобы она добавляла план в список дня
saveDayPlan = function() {
  const d = document.getElementById('planDate')?.value;
  if (!d) return;
  const list = getDayPlansArray(d);
  list.push({
    id: 'p_' + Date.now(),
    pair: 'План #' + (list.length + 1),
    bias: document.getElementById('planBias').value,
    poi: document.getElementById('planPoi').value.trim(),
    scenario: document.getElementById('planScenario').value.trim()
  });
  setDayPlansArray(d, list);
  document.getElementById('planPoi').value = '';
  document.getElementById('planScenario').value = '';
  renderDayPlanCalendar();
  openDayPlanPopup(d);
};

// Перерисовываем календарь с отображением количества планов за день
renderDayPlanCalendar = function() {
  const label = document.getElementById('dpCalMonthLabel');
  const grid = document.getElementById('dpCalDaysGrid');
  if (!label || !grid) return;

  const baseDate = (typeof planViewDate !== 'undefined') ? planViewDate : new Date();
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  label.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mmStr = String(month + 1).padStart(2, '0');

  let plannedDaysCount = 0;
  let html = '';
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDay + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      html += '<div class="cal-cell empty"></div>';
    } else {
      const dateStr = year + '-' + mmStr + '-' + String(dayNum).padStart(2, '0');
      const list = getDayPlansArray(dateStr);
      const count = list.length;
      if (count > 0) plannedDaysCount++;

      const badgeText = count === 1 ? '1 план' : (count >= 2 && count <= 4 ? count + ' плана' : count + ' планов');

      html += '<div class="cal-cell' + (count > 0 ? ' has-day-plan' : '') + '">' +
        '<div class="cal-day-num">' + dayNum + '</div>' +
        '<div class="cal-day-info">' +
          (count > 0 ? '<div class="dp-plan-mark">' + badgeText + '</div>' : '') +
        '</div>' +
      '</div>';
    }
  }

  grid.innerHTML = html;

  const cntPill = document.getElementById('dpPlannedDaysPill');
  if (cntPill) {
    cntPill.textContent = plannedDaysCount + (plannedDaysCount === 1 ? ' day' : ' days');
    cntPill.className = 'stat-pill ' + (plannedDaysCount > 0 ? 'pos' : '');
  }
};

// Всплывающее окно со списком всех планов за выбранный день + добавление нового
openDayPlanPopup = function(dateStr) {
  let modal = document.getElementById('dayPlanPopupModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'dayPlanPopupModal';
    modal.onclick = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:460px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="dpBackBtn">‹</button>' +
          '<div style="text-align:center;">' +
            '<h3 id="dpModalTitle">Планы на день</h3>' +
            '<div class="sub-hint" id="dpModalSub" style="font-size:10.5px;"></div>' +
          '</div>' +
          '<button type="button" class="ts-circle-btn" id="dpCloseBtn">✕</button>' +
        '</div>' +
        '<div class="ts-body">' +
          '<div id="dpExistingPlansList" style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;"></div>' +
          '<form id="dpPopupForm" class="ts-card">' +
            '<div class="ts-sec-title" id="dpFormHeading">+ Добавить план на этот день</div>' +
            '<input type="hidden" id="dpModalDate" />' +
            '<input type="hidden" id="dpEditPlanId" />' +
            '<div class="form-grid">' +
              '<div class="form-group">' +
                '<label>Инструмент / Сессия</label>' +
                '<input type="text" id="dpModalPair" placeholder="XAUUSD · London" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Daily Bias</label>' +
                '<select id="dpModalBias" style="display:block !important;width:100%;height:38px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 10px;">' +
                  '<option value="Bullish (Лонг)">Bullish (Лонг)</option>' +
                  '<option value="Bearish (Шорт)">Bearish (Шорт)</option>' +
                  '<option value="Neutral / Range">Neutral / Range</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-group full">' +
                '<label>Ключевые зоны / POI</label>' +
                '<input type="text" id="dpModalPoi" placeholder="H4 FVG, BSL Лондона, PDL..." />' +
              '</div>' +
              '<div class="form-group full">' +
                '<label>Сценарий и условия входа</label>' +
                '<textarea id="dpModalScenario" rows="3" placeholder="Жду снятие ликвидности Азии..."></textarea>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;margin-top:10px;">' +
              '<button type="button" class="ts-btn-cancel" id="dpCancelEditBtn" style="display:none;height:38px;" onclick="resetDayPlanPopupForm()">Отмена</button>' +
              '<button type="submit" class="ts-btn-save" style="height:38px;width:100%;">✓ Сохранить план</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    const closeFn = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    document.getElementById('dpBackBtn').onclick = closeFn;
    document.getElementById('dpCloseBtn').onclick = closeFn;

    document.getElementById('dpPopupForm').onsubmit = function(e) {
      e.preventDefault();
      const d = document.getElementById('dpModalDate').value;
      const editId = document.getElementById('dpEditPlanId').value;
      const list = getDayPlansArray(d);

      const item = {
        id: editId || ('p_' + Date.now()),
        pair: document.getElementById('dpModalPair').value.trim() || ('План #' + (list.length + 1)),
        bias: document.getElementById('dpModalBias').value,
        poi: document.getElementById('dpModalPoi').value.trim(),
        scenario: document.getElementById('dpModalScenario').value.trim()
      };

      const nextList = editId
        ? list.map(p => String(p.id) === String(editId) ? item : p)
        : [...list, item];

      setDayPlansArray(d, nextList);
      resetDayPlanPopupForm();
      renderDayPlanPopupList(d);
      renderDayPlanCalendar();
    };
  }

  document.getElementById('dpModalDate').value = dateStr;
  document.getElementById('dpModalSub').textContent = dateStr;
  resetDayPlanPopupForm();
  renderDayPlanPopupList(dateStr);

  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3500', 'important');
  modal.classList.add('open');
};

function resetDayPlanPopupForm() {
  document.getElementById('dpEditPlanId').value = '';
  document.getElementById('dpFormHeading').textContent = '+ Добавить план на этот день';
  document.getElementById('dpModalPair').value = '';
  document.getElementById('dpModalBias').value = 'Bullish (Лонг)';
  document.getElementById('dpModalPoi').value = '';
  document.getElementById('dpModalScenario').value = '';
  const cancelBtn = document.getElementById('dpCancelEditBtn');
  if (cancelBtn) cancelBtn.style.display = 'none';
}

function editSingleDayPlan(dateStr, planId) {
  const item = getDayPlansArray(dateStr).find(p => String(p.id) === String(planId));
  if (!item) return;
  document.getElementById('dpEditPlanId').value = item.id;
  document.getElementById('dpFormHeading').textContent = 'Редактировать план';
  document.getElementById('dpModalPair').value = item.pair || '';
  document.getElementById('dpModalBias').value = item.bias || 'Bullish (Лонг)';
  document.getElementById('dpModalPoi').value = item.poi || '';
  document.getElementById('dpModalScenario').value = item.scenario || '';
  const cancelBtn = document.getElementById('dpCancelEditBtn');
  if (cancelBtn) cancelBtn.style.display = 'block';
}

function deleteSingleDayPlan(dateStr, planId) {
  if (!confirm('Удалить этот план?')) return;
  const nextList = getDayPlansArray(dateStr).filter(p => String(p.id) !== String(planId));
  setDayPlansArray(dateStr, nextList);
  resetDayPlanPopupForm();
  renderDayPlanPopupList(dateStr);
  renderDayPlanCalendar();
}

function renderDayPlanPopupList(dateStr) {
  const box = document.getElementById('dpExistingPlansList');
  if (!box) return;
  const list = getDayPlansArray(dateStr);

  if (!list.length) {
    box.innerHTML = '<div class="sub-hint" style="text-align:center;padding:8px 0;">На этот день планов пока нет. Добавьте первый ниже.</div>';
    return;
  }

  box.innerHTML = list.map(p => {
    const isBull = (p.bias || '').toLowerCase().includes('bull');
    const isBear = (p.bias || '').toLowerCase().includes('bear');
    const tagCls = isBull ? 'tag-long' : (isBear ? 'tag-short' : '');
    return '<div class="ts-card" style="margin-bottom:0 !important;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
          '<b>' + (p.pair || 'План') + '</b>' +
          '<span class="tag-dir ' + tagCls + '">' + (p.bias || '') + '</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" class="btn-del" style="color:#a29bfe;" onclick="editSingleDayPlan(\'' + dateStr + '\',\'' + p.id + '\')">Edit</button>' +
          '<button type="button" class="btn-del" style="color:#f87171;" onclick="deleteSingleDayPlan(\'' + dateStr + '\',\'' + p.id + '\')">✕</button>' +
        '</div>' +
      '</div>' +
      (p.poi ? '<div class="sub-hint" style="margin-bottom:4px;"><b>POI:</b> ' + p.poi + '</div>' : '') +
      (p.scenario ? '<div style="font-size:12.5px;color:#e2e6f3;white-space:pre-line;">' + p.scenario + '</div>' : '') +
    '</div>';
  }).join('');
}

renderDayPlanCalendar();
// =========================================================
// ГАРАНТИРОВАННОЕ ВОССТАНОВЛЕНИЕ ВКЛАДОК "ПРАВИЛА" И "ЗАМЕТКИ"
// =========================================================
(function ensureRulesAndNotebookViews() {
  const mainEl = document.querySelector('.main');
  if (!mainEl) return;

  // 1. Проверяем/восстанавливаем секцию "Правила"
  let rulesView = document.getElementById('view-rules');
  if (!rulesView || rulesView.parentElement !== mainEl) {
    if (rulesView) rulesView.remove();
    rulesView = document.createElement('div');
    rulesView.className = 'content view-section';
    rulesView.id = 'view-rules';
    rulesView.innerHTML =
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div style="font-size:16px;font-weight:700;">Торговые правила</div>' +
            '<div class="sub-hint">Чек-лист дисциплины перед открытием каждой позиции</div>' +
          '</div>' +
        '</div>' +
        '<div class="rule-add-bar">' +
          '<input type="text" id="newRuleInput" placeholder="Добавить новое правило..." />' +
          '<button type="button" class="btn-add-trade btn-inline" onclick="addRule()">+ Добавить</button>' +
        '</div>' +
        '<div id="rulesList" class="notes-list"></div>' +
      '</div>';
    mainEl.appendChild(rulesView);
  }

  // 2. Проверяем/восстанавливаем секцию "Заметки"
  let notesView = document.getElementById('view-notebook');
  if (!notesView || notesView.parentElement !== mainEl) {
    if (notesView) notesView.remove();
    notesView = document.createElement('div');
    notesView.className = 'content view-section';
    notesView.id = 'view-notebook';
    notesView.innerHTML =
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div style="font-size:16px;font-weight:700;">Заметки по сделкам</div>' +
            '<div class="sub-hint">Разборы, наблюдения и выводы из торгового журнала</div>' +
          '</div>' +
        '</div>' +
        '<div id="notesList" class="notes-list"></div>' +
      '</div>';
    mainEl.appendChild(notesView);
  }

  if (typeof renderRules === 'function') renderRules();
})();
// =========================================================
// КРАСИВЫЕ КАРТОЧКИ ПРАВИЛ (БЕЗ ЧЕКБОКСОВ + ENTER)
// =========================================================
renderRules = function() {
  const box = document.getElementById('rulesList');
  if (!box) return;
  const list = getRules();

  if (!list.length) {
    box.innerHTML = '<div class="prop-empty-box">Правил пока нет. Добавьте свой первый торговый принцип выше.</div>';
    return;
  }

  box.innerHTML = list.map((r, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return '<div class="rule-card-item">' +
      '<div class="rule-card-left">' +
        '<div class="rule-num-badge">' + num + '</div>' +
        '<div class="rule-card-text">' + r.text + '</div>' +
      '</div>' +
      '<button type="button" class="rule-card-del" onclick="deleteRule(\'' + r.id + '\')" title="Удалить правило">✕</button>' +
    '</div>';
  }).join('');
};

// Добавление правила по нажатию Enter в поле ввода
document.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && document.activeElement && document.activeElement.id === 'newRuleInput') {
    e.preventDefault();
    addRule();
  }
});

renderRules();
// =========================================================
// ПАСПОРТ ТРЕЙДЕРА (ПРИ НАЖАТИИ НА ПРОФИЛЬ ICE @ICE)
// =========================================================
function getTraderAvatar() {
  return localStorage.getItem('ice_user_avatar') || '';
}

function handleAvatarUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    localStorage.setItem('ice_user_avatar', ev.target.result);
    renderTraderPassport();
    renderUserProfile();
  };
  reader.readAsDataURL(file);
}

const _baseRenderUserProfile = renderUserProfile;
renderUserProfile = function() {
  _baseRenderUserProfile();
  const av = getTraderAvatar();
  ['sbAvatar', 'ppAvatar'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (av) {
      el.innerHTML = '<img src="' + av + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />';
    }
  });
};

function switchProfileModalTab(tab, btnEl) {
  document.querySelectorAll('#traderPassportModal .dw-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  document.getElementById('tpPaneOverview').style.display = tab === 'overview' ? 'block' : 'none';
  document.getElementById('tpPaneSettings').style.display = tab === 'settings' ? 'block' : 'none';
}

function renderTraderPassport() {
  const p = getProfileData();
  const av = getTraderAvatar();
  const initials = getInitials(p.fullName);

  const avInner = document.getElementById('tpAvatarInner');
  if (avInner) {
    avInner.innerHTML = av ? '<img src="' + av + '" />' : initials;
  }

  document.getElementById('tpDisplayName').textContent = p.fullName;
  document.getElementById('tpDisplayHandle').textContent = '@' + p.handle.replace(/^@+/, '');

  // Считаем статистику для рекордов и достижений
  const totalTrades = rawTrades.length;
  const pctList = rawTrades.map(t => getTradePct(t));
  const wins = pctList.filter(v => v > 0);
  const winRate = totalTrades ? Math.round((wins.length / totalTrades) * 100) : 0;
  const bestTrade = pctList.length ? Math.max(0, ...pctList) : 0;
  const maxRr = rawTrades.reduce((m, t) => Math.max(m, Number(t.rr || 0)), 0);

  // Лучшая серия побед
  let bestStreak = 0, curS = 0;
  pctList.forEach(v => { if (v > 0) { curS++; bestStreak = Math.max(bestStreak, curS); } else if (v < 0) curS = 0; });

  // Считаем количество дней с планами и проп-счетов
  const plansObj = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const plannedDays = Object.keys(plansObj).length;
  const propCount = getPropAccounts().length;

  // Определяем ранг трейдера
  let rankTitle = 'Disciplined Trader';
  if (totalTrades >= 50 && winRate >= 55) rankTitle = 'Master Executor';
  else if (propCount > 0 && totalTrades >= 15) rankTitle = 'Funded Challenger';
  else if (totalTrades >= 10) rankTitle = 'Consistent Operator';
  document.getElementById('tpRankLabel').textContent = rankTitle;

  document.getElementById('tpStatsGrid').innerHTML =
    '<div class="tp-stat-tile"><div class="sub-hint">Всего сделок</div><div class="tp-stat-val">' + totalTrades + '</div></div>' +
    '<div class="tp-stat-tile"><div class="sub-hint">Общий Win Rate</div><div class="tp-stat-val c-green">' + winRate + '%</div></div>' +
    '<div class="tp-stat-tile"><div class="sub-hint">Лучший трейд</div><div class="tp-stat-val c-green">+' + bestTrade.toFixed(2) + '%</div></div>' +
    '<div class="tp-stat-tile"><div class="sub-hint">Макс. серия побед</div><div class="tp-stat-val">' + bestStreak + ' подряд</div></div>';

  const achievements = [
    { icon: '⚡', title: 'Первый профит', desc: 'Закрыта прибыльная сделка', ok: wins.length >= 1 },
    { icon: '🎯', title: 'Снайпер 1:3+', desc: 'Сделка с R:R от 3.0 и выше', ok: maxRr >= 3 },
    { icon: '🔥', title: 'Серия 3+ побед', desc: '3 прибыльные сделки подряд', ok: bestStreak >= 3 },
    { icon: '🧭', title: 'Стратег', desc: 'Записано 3+ плана дня', ok: plannedDays >= 3 },
    { icon: '🏦', title: 'Проп-аккаунт', desc: 'Добавлен торговый счёт', ok: propCount >= 1 },
    { icon: '💎', title: 'Опыт 25+ сделок', desc: '25 сделок в журнале', ok: totalTrades >= 25 }
  ];

  document.getElementById('tpBadgesGrid').innerHTML = achievements.map(a =>
    '<div class="tp-badge-card ' + (a.ok ? 'unlocked' : '') + '">' +
      '<div class="tp-badge-ico">' + a.icon + '</div>' +
      '<div style="min-width:0;">' +
        '<div style="font-size:12px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + a.title + '</div>' +
        '<div style="font-size:10.5px;color:var(--text-muted);line-height:1.25;">' + a.desc + '</div>' +
      '</div>' +
    '</div>'
  ).join('');
}

openProfileSettings = function(openSettingsTab) {
  closeProfileMenu();
  let modal = document.getElementById('traderPassportModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'traderPassportModal';
    modal.onclick = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:460px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="tpCloseLeft">‹</button>' +
          '<h3>Карточка трейдера</h3>' +
          '<button type="button" class="ts-circle-btn" id="tpCloseRight">✕</button>' +
        '</div>' +
        '<div style="padding:10px 14px 0;background:#0b0d13;">' +
          '<div class="drawer-tabs">' +
            '<button type="button" class="dw-tab active" id="tpTabBtnOverview" onclick="switchProfileModalTab(\'overview\', this)">Профиль и рекорды</button>' +
            '<button type="button" class="dw-tab" id="tpTabBtnSettings" onclick="switchProfileModalTab(\'settings\', this)">Настройки и импорт</button>' +
          '</div>' +
        '</div>' +
        '<div class="ts-body">' +
          '<!-- Вкладка 1: Паспорт трейдера -->' +
          '<div id="tpPaneOverview">' +
            '<div class="tp-banner" style="margin-bottom:10px;">' +
              '<label class="tp-avatar-wrap" title="Нажмите, чтобы загрузить фото">' +
                '<input type="file" accept="image/*" style="display:none;" onchange="handleAvatarUpload(event)" />' +
                '<div class="tp-avatar-inner" id="tpAvatarInner">IC</div>' +
              '</label>' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-size:18px;font-weight:800;color:#fff;" id="tpDisplayName">Ice</div>' +
                '<div class="sub-hint" id="tpDisplayHandle">@ice</div>' +
                '<div class="tp-rank-badge">★ <span id="tpRankLabel">Disciplined Trader</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="ts-card" style="margin-bottom:10px;">' +
              '<div class="ts-sec-title">Личные рекорды</div>' +
              '<div class="tp-stats-grid" id="tpStatsGrid"></div>' +
            '</div>' +
            '<div class="ts-card">' +
              '<div class="ts-sec-title">Достижения журнала</div>' +
              '<div class="tp-badges-grid" id="tpBadgesGrid"></div>' +
            '</div>' +
          '</div>' +

          '<!-- Вкладка 2: Настройки, импорт и бэкап -->' +
          '<div id="tpPaneSettings" style="display:none;">' +
            '<form id="tpSettingsForm" class="ts-card" style="margin-bottom:10px;">' +
              '<div class="ts-sec-title">Данные профиля</div>' +
              '<div class="form-grid form-grid-1">' +
                '<div class="form-group"><label>Имя трейдера</label><input type="text" id="tpInpName" required /></div>' +
                '<div class="form-group"><label>Handle (никнейм без @)</label><input type="text" id="tpInpHandle" required /></div>' +
              '</div>' +
              '<button type="submit" class="ts-btn-save" style="width:100%;height:38px;margin-top:12px;">✓ Сохранить профиль</button>' +
            '</form>' +
            '<div class="ts-card">' +
              '<div class="ts-sec-title">Перенос сделок со старого журнала</div>' +
              '<textarea id="importJsonTextarea" rows="3" placeholder=\'Вставьте JSON-код: {"name":"Ice","trades":[...]}\' style="width:100%;margin-bottom:8px;font-family:monospace;font-size:11.5px;"></textarea>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                '<button type="button" class="btn-add-trade btn-inline" onclick="handleImportTradesText()">Импортировать код</button>' +
                '<button type="button" class="pill-btn" onclick="exportTradesBackup()">Бэкап (.json)</button>' +
              '</div>' +
              '<div id="importStatusMsg" class="sub-hint" style="margin-top:8px;"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    const closeFn = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    document.getElementById('tpCloseLeft').onclick = closeFn;
    document.getElementById('tpCloseRight').onclick = closeFn;

    document.getElementById('tpSettingsForm').onsubmit = function(e) {
      e.preventDefault();
      const fullName = document.getElementById('tpInpName').value.trim() || 'Ice';
      const handle = document.getElementById('tpInpHandle').value.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';
      localStorage.setItem('ice_user_profile', JSON.stringify({ fullName, handle, customHandle: true }));
      renderUserProfile();
      renderTraderPassport();
      switchProfileModalTab('overview', document.getElementById('tpTabBtnOverview'));
    };
  }

  const p = getProfileData();
  document.getElementById('tpInpName').value = p.fullName;
  document.getElementById('tpInpHandle').value = p.handle.replace(/^@+/, '');

  renderTraderPassport();
  if (openSettingsTab === true) {
    switchProfileModalTab('settings', document.getElementById('tpTabBtnSettings'));
  } else {
    switchProfileModalTab('overview', document.getElementById('tpTabBtnOverview'));
  }

  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3500', 'important');
  modal.classList.add('open');
};

renderUserProfile();
// =========================================================
// КАРТОЧКА ТРЕЙДЕРА (БЕЗ НАСТРОЕК) + КРОППЕР АВАТАРА
// =========================================================
var cropState = { img: null, scale: 1, minScale: 1, x: 0, y: 0, dragging: false, startX: 0, startY: 0 };

function openAvatarCropper(imageSrc) {
  let cropModal = document.getElementById('avatarCropModal');
  if (!cropModal) {
    cropModal = document.createElement('div');
    cropModal.className = 'overlay';
    cropModal.id = 'avatarCropModal';
    cropModal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:360px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="cropCloseLeft">‹</button>' +
          '<h3>Обрезка аватара</h3>' +
          '<button type="button" class="ts-circle-btn" id="cropCloseRight">✕</button>' +
        '</div>' +
        '<div class="ts-body">' +
          '<div class="sub-hint" style="text-align:center;">Двигайте фото пальцем или мышкой и настройте масштаб</div>' +
          '<div class="crop-stage" id="cropStage"><canvas id="cropCanvas" width="240" height="240"></canvas></div>' +
          '<div class="crop-zoom-row">' +
            '<span class="sub-hint">−</span>' +
            '<input type="range" id="cropZoomRange" min="1" max="3" step="0.02" value="1" />' +
            '<span class="sub-hint">+</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1.3fr;gap:8px;margin-top:8px;">' +
            '<button type="button" class="ts-btn-cancel" id="cropCancelBtn" style="height:40px;">Отмена</button>' +
            '<button type="button" class="ts-btn-save" id="cropApplyBtn" style="height:40px;">✓ Применить</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(cropModal);

    const closeCrop = () => { cropModal.classList.remove('open'); cropModal.style.display = 'none'; };
    document.getElementById('cropCloseLeft').onclick = closeCrop;
    document.getElementById('cropCloseRight').onclick = closeCrop;
    document.getElementById('cropCancelBtn').onclick = closeCrop;

    const stage = document.getElementById('cropStage');
    const zoomInp = document.getElementById('cropZoomRange');

    zoomInp.addEventListener('input', function() {
      if (!cropState.img) return;
      cropState.scale = cropState.minScale * parseFloat(this.value);
      clampCropCoords();
      drawCropCanvas();
    });

    const onDown = (cx, cy) => {
      cropState.dragging = true;
      cropState.startX = cx - cropState.x;
      cropState.startY = cy - cropState.y;
    };
    const onMove = (cx, cy) => {
      if (!cropState.dragging) return;
      cropState.x = cx - cropState.startX;
      cropState.y = cy - cropState.startY;
      clampCropCoords();
      drawCropCanvas();
    };
    const onUp = () => { cropState.dragging = false; };

    stage.addEventListener('mousedown', e => onDown(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', onUp);

    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 1) onDown(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchend', onUp);

        document.getElementById('cropApplyBtn').onclick = function() {
      if (!cropState.img) return;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = 256;
      outCanvas.height = 256;
      const octx = outCanvas.getContext('2d');

      // В кроппере видимый круг имеет диаметр 224px (отступ 8px от краёв 240px)
      const zoomToCircle = 256 / 224;
      const drawX = (cropState.x - 8) * zoomToCircle;
      const drawY = (cropState.y - 8) * zoomToCircle;
      const drawW = cropState.img.width * cropState.scale * zoomToCircle;
      const drawH = cropState.img.height * cropState.scale * zoomToCircle;

      octx.drawImage(cropState.img, drawX, drawY, drawW, drawH);
      const croppedDataUrl = outCanvas.toDataURL('image/jpeg', 0.9);
      localStorage.setItem('ice_user_avatar', croppedDataUrl);
      renderUserProfile();
      renderTraderPassport();
      closeCrop();
    };

  }

  const img = new Image();
  img.onload = function() {
    cropState.img = img;
    cropState.minScale = Math.max(240 / img.width, 240 / img.height);
    cropState.scale = cropState.minScale;
    cropState.x = (240 - img.width * cropState.scale) / 2;
    cropState.y = (240 - img.height * cropState.scale) / 2;
    document.getElementById('cropZoomRange').value = '1';
    drawCropCanvas();

    cropModal.style.setProperty('display', 'flex', 'important');
    cropModal.style.setProperty('z-index', '3800', 'important');
    cropModal.classList.add('open');
  };
  img.src = imageSrc;
}

function clampCropCoords() {
  if (!cropState.img) return;
  const w = cropState.img.width * cropState.scale;
  const h = cropState.img.height * cropState.scale;
  if (cropState.x > 0) cropState.x = 0;
  if (cropState.y > 0) cropState.y = 0;
  if (cropState.x < 240 - w) cropState.x = 240 - w;
  if (cropState.y < 240 - h) cropState.y = 240 - h;
}

function drawCropCanvas() {
  const canvas = document.getElementById('cropCanvas');
  if (!canvas || !cropState.img) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 240, 240);

  ctx.drawImage(
    cropState.img,
    cropState.x,
    cropState.y,
    cropState.img.width * cropState.scale,
    cropState.img.height * cropState.scale
  );

  // Затемняем углы за пределами круга аватара
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 15, 0.62)';
  ctx.beginPath();
  ctx.rect(0, 0, 240, 240);
  ctx.arc(120, 120, 112, 0, Math.PI * 2, true);
  ctx.fill();

  // Тонкая фиолетовая рамка круга
  ctx.strokeStyle = '#8b5cf6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(120, 120, 112, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

handleAvatarUpload = function(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    openAvatarCropper(ev.target.result);
  };
  reader.readAsDataURL(file);
  e.target.value = '';
};

// Перестраиваем Карточку трейдера — только витрина (без вкладок и без настроек)
const oldPassport = document.getElementById('traderPassportModal');
if (oldPassport) oldPassport.remove();

openProfileSettings = function() {
  closeProfileMenu();
  let modal = document.getElementById('traderPassportModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'traderPassportModal';
    modal.onclick = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="tpCloseLeft">‹</button>' +
          '<h3>Карточка трейдера</h3>' +
          '<button type="button" class="ts-circle-btn" id="tpCloseRight">✕</button>' +
        '</div>' +
        '<div class="ts-body">' +
          '<div class="tp-banner" style="margin-bottom:10px;">' +
            '<label class="tp-avatar-wrap" title="Нажмите, чтобы загрузить и обрезать фото">' +
              '<input type="file" accept="image/*" style="display:none;" onchange="handleAvatarUpload(event)" />' +
              '<div class="tp-avatar-inner" id="tpAvatarInner">IC</div>' +
            '</label>' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:18px;font-weight:800;color:#fff;" id="tpDisplayName">Ice</div>' +
              '<div class="sub-hint" id="tpDisplayHandle">@ice</div>' +
              '<div class="tp-rank-badge">★ <span id="tpRankLabel">Disciplined Trader</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="ts-card" style="margin-bottom:10px;">' +
            '<div class="ts-sec-title">Личные рекорды</div>' +
            '<div class="tp-stats-grid" id="tpStatsGrid"></div>' +
          '</div>' +
          '<div class="ts-card">' +
            '<div class="ts-sec-title">Достижения журнала</div>' +
            '<div class="tp-badges-grid" id="tpBadgesGrid"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    const closeFn = function() { modal.classList.remove('open'); modal.style.display = 'none'; };
    document.getElementById('tpCloseLeft').onclick = closeFn;
    document.getElementById('tpCloseRight').onclick = closeFn;
  }

  renderTraderPassport();
  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3500', 'important');
  modal.classList.add('open');
};

// Возвращаем пункту меню "Settings" открытие стандартного окна настроек и импорта
const settingsMenuBtn = document.querySelector('.pp-menu-item[onclick*="openProfileSettings"]');
if (settingsMenuBtn) {
  settingsMenuBtn.onclick = function() {
    closeProfileMenu();
    const p = getProfileData();
    document.getElementById('setFullName').value = p.fullName;
    document.getElementById('setHandle').value = p.handle.replace(/^@+/, '');
    document.getElementById('setEmailReadonly').value = currentUser ? currentUser.email : 'Demo Guest';
    const sm = document.getElementById('profileSettingsModal');
    if (sm) {
      sm.style.setProperty('display', 'flex', 'important');
      sm.classList.add('open');
    }
  };
}
// =========================================================
// ОБНОВЛЁННОЕ ОКНО НАСТРОЕК (ТЕМЫ, ВСТАВКА ИЗ БУФЕРА, ЧИСТЫЙ UI)
// =========================================================
function selectAccentThemeDirect(themeName) {
  document.body.classList.remove('theme-blue', 'theme-emerald');
  if (themeName) document.body.classList.add(themeName);
  localStorage.setItem('ice_accent_theme', themeName);
  updateThemeChipsUI();
}

function updateThemeChipsUI() {
  const cur = localStorage.getItem('ice_accent_theme') || '';
  document.querySelectorAll('.theme-chip').forEach(btn => {
    btn.classList.toggle('active', (btn.dataset.theme || '') === cur);
  });
}

async function pasteJsonFromClipboard() {
  const ta = document.getElementById('importJsonTextarea');
  const st = document.getElementById('importStatusMsg');
  if (!ta) return;
  try {
    const clipText = await navigator.clipboard.readText();
    if (clipText) {
      ta.value = clipText;
      if (st) st.innerHTML = '<span class="c-green">Код вставлен из буфера обмена. Нажмите «Импортировать код».</span>';
    }
  } catch (e) {
    ta.focus();
    if (st) st.textContent = 'Нажмите на поле и выберите «Вставить».';
  }
}

function buildCleanSettingsModal() {
  const old = document.getElementById('profileSettingsModal');
  if (!old) return;

  old.innerHTML =
    '<div class="modal" onclick="event.stopPropagation()">' +
      '<div class="modal-head">' +
        '<h3>Настройки журнала</h3>' +
        '<button type="button" class="btn-del close-x" onclick="closeProfileSettings()">✕</button>' +
      '</div>' +
      '<form onsubmit="saveProfileSettings(event)">' +
        '<div class="settings-sec-card">' +
          '<div class="settings-sec-title">Профиль трейдера</div>' +
          '<div class="form-grid">' +
            '<div class="form-group">' +
              '<label>Имя трейдера</label>' +
              '<input type="text" id="setFullName" placeholder="Ice" required />' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Handle (без @)</label>' +
              '<input type="text" id="setHandle" placeholder="ice" required />' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="settings-sec-card">' +
          '<div class="settings-sec-title">Акцентный цвет интерфейса</div>' +
          '<div class="theme-pills-row">' +
            '<button type="button" class="theme-chip" data-theme="" onclick="selectAccentThemeDirect(\'\')">' +
              '<span class="theme-dot" style="background:#6c5ce7;"></span><span>Violet</span>' +
            '</button>' +
            '<button type="button" class="theme-chip" data-theme="theme-blue" onclick="selectAccentThemeDirect(\'theme-blue\')">' +
              '<span class="theme-dot" style="background:#2563eb;"></span><span>Blue</span>' +
            '</button>' +
            '<button type="button" class="theme-chip" data-theme="theme-emerald" onclick="selectAccentThemeDirect(\'theme-emerald\')">' +
              '<span class="theme-dot" style="background:#059669;"></span><span>Emerald</span>' +
            '</button>' +
          '</div>' +
        '</div>' +

        '<div class="settings-sec-card" style="margin-bottom:0;">' +
          '<div class="settings-sec-title">' +
            '<span>Перенос сделок (JSON)</span>' +
            '<button type="button" class="paste-mini-btn" onclick="pasteJsonFromClipboard()">Вставить код</button>' +
          '</div>' +
          '<textarea id="importJsonTextarea" rows="3" placeholder=\'{"name":"Ice","trades":[...]}\' style="width:100%;margin-bottom:10px;font-family:monospace;font-size:11.5px;"></textarea>' +
          '<div class="import-btn-grid">' +
            '<button type="button" class="btn-add-trade btn-inline" onclick="handleImportTradesText()">Импортировать</button>' +
            '<button type="button" class="pill-btn" onclick="exportTradesBackup()">Скачать бэкап</button>' +
          '</div>' +
          '<div id="importStatusMsg" class="sub-hint" style="margin-top:8px;"></div>' +
        '</div>' +

        '<div class="modal-actions">' +
          '<button type="button" class="pill-btn" onclick="closeProfileSettings()">Закрыть</button>' +
          '<button type="submit" class="btn-add-trade btn-inline">✓ Сохранить</button>' +
        '</div>' +
      '</form>' +
    '</div>';
}

buildCleanSettingsModal();

// Обновляем обработчик открытия Settings из меню профиля
const _cleanSettingsMenuBtn = document.querySelector('.pp-menu-item[onclick*="openProfileSettings"]');
if (_cleanSettingsMenuBtn) {
  _cleanSettingsMenuBtn.onclick = function() {
    closeProfileMenu();
    buildCleanSettingsModal();
    const p = getProfileData();
    document.getElementById('setFullName').value = p.fullName;
    document.getElementById('setHandle').value = p.handle.replace(/^@+/, '');
    updateThemeChipsUI();
    const sm = document.getElementById('profileSettingsModal');
    if (sm) {
      sm.style.setProperty('display', 'flex', 'important');
      sm.classList.add('open');
    }
  };
}
// =========================================================
// ГАРАНТИРОВАННАЯ РАБОТА ВСЕХ КНОПОК В ОКНЕ НАСТРОЕК
// =========================================================
closeProfileSettings = function() {
  const sm = document.getElementById('profileSettingsModal');
  if (sm) {
    sm.classList.remove('open');
    sm.style.display = 'none';
  }
};

saveProfileSettings = function(e) {
  if (e) e.preventDefault();
  const nameInp = document.getElementById('setFullName');
  const handleInp = document.getElementById('setHandle');
  const fullName = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : 'Ice';
  const rawHandle = (handleInp && handleInp.value.trim()) ? handleInp.value.trim() : 'ice';
  const handle = rawHandle.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';

  localStorage.setItem('ice_user_profile', JSON.stringify({
    fullName: fullName,
    handle: handle,
    customHandle: true
  }));

  if (typeof renderUserProfile === 'function') renderUserProfile();
  if (typeof renderTraderPassport === 'function') renderTraderPassport();
  closeProfileSettings();
};
// Прямая привязка кнопки "Сохранить" в окне настроек без зависимости от form submit
saveProfileSettings = function(e) {
  if (e && e.preventDefault) e.preventDefault();

  const nameInp = document.getElementById('setFullName');
  const handleInp = document.getElementById('setHandle');

  const fullName = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : 'Ice';
  const rawHandle = (handleInp && handleInp.value.trim()) ? handleInp.value.trim() : 'ice';
  const handle = rawHandle.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';

  localStorage.setItem('ice_user_profile', JSON.stringify({
    fullName: fullName,
    handle: handle,
    customHandle: true
  }));

  if (typeof renderUserProfile === 'function') renderUserProfile();
  if (typeof renderTraderPassport === 'function') renderTraderPassport();

  const sm = document.getElementById('profileSettingsModal');
  if (sm) {
    sm.classList.remove('open');
    sm.style.setProperty('display', 'none', 'important');
  }
};

document.addEventListener('click', function(e) {
  const saveBtn = e.target.closest('#profileSettingsModal .modal-actions .btn-add-trade');
  if (saveBtn) {
    e.preventDefault();
    saveProfileSettings();
  }
});
// Считываем Имя и Handle строго из открытого модального окна настроек
saveProfileSettings = function(e) {
  if (e && e.preventDefault) e.preventDefault();

  const sm = document.getElementById('profileSettingsModal');
  const nameInp = sm ? sm.querySelector('#setFullName') : document.getElementById('setFullName');
  const handleInp = sm ? sm.querySelector('#setHandle') : document.getElementById('setHandle');

  const fullName = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : 'Ice';
  const rawHandle = (handleInp && handleInp.value.trim()) ? handleInp.value.trim() : 'ice';
  const handle = rawHandle.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';

  localStorage.setItem('ice_user_profile', JSON.stringify({
    fullName: fullName,
    handle: handle,
    customHandle: true
  }));

  if (typeof renderUserProfile === 'function') renderUserProfile();
  if (typeof renderTraderPassport === 'function') renderTraderPassport();

  if (sm) {
    sm.classList.remove('open');
    sm.style.setProperty('display', 'none', 'important');
  }
};
// =========================================================
// НЕЗАВИСИМОЕ ОКНО НАСТРОЕК V2 (ГАРАНТИРОВАННОЕ СОХРАНЕНИЕ)
// =========================================================
function openCleanSettingsV2() {
  closeProfileMenu();

  let modal = document.getElementById('iceSettingsV2');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'iceSettingsV2';
    modal.onclick = closeCleanSettingsV2;
    modal.innerHTML =
      '<div class="modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
        '<div class="modal-head">' +
          '<h3>Настройки журнала</h3>' +
          '<button type="button" class="btn-del close-x" id="v2CloseX">✕</button>' +
        '</div>' +

        '<div class="settings-sec-card">' +
          '<div class="settings-sec-title">Профиль трейдера</div>' +
          '<div class="form-grid">' +
            '<div class="form-group">' +
              '<label>Имя трейдера</label>' +
              '<input type="text" id="v2Name" placeholder="Ice" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Handle (без @)</label>' +
              '<input type="text" id="v2Handle" placeholder="ice" />' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="settings-sec-card">' +
          '<div class="settings-sec-title">Акцентный цвет интерфейса</div>' +
          '<div class="theme-pills-row">' +
            '<button type="button" class="theme-chip" data-theme="" onclick="selectAccentThemeDirect(\'\')">' +
              '<span class="theme-dot" style="background:#6c5ce7;"></span><span>Violet</span>' +
            '</button>' +
            '<button type="button" class="theme-chip" data-theme="theme-blue" onclick="selectAccentThemeDirect(\'theme-blue\')">' +
              '<span class="theme-dot" style="background:#2563eb;"></span><span>Blue</span>' +
            '</button>' +
            '<button type="button" class="theme-chip" data-theme="theme-emerald" onclick="selectAccentThemeDirect(\'theme-emerald\')">' +
              '<span class="theme-dot" style="background:#059669;"></span><span>Emerald</span>' +
            '</button>' +
          '</div>' +
        '</div>' +

        '<div class="settings-sec-card" style="margin-bottom:0;">' +
          '<div class="settings-sec-title">' +
            '<span>Перенос сделок (JSON)</span>' +
            '<button type="button" class="paste-mini-btn" onclick="pasteJsonFromClipboard()">Вставить код</button>' +
          '</div>' +
          '<textarea id="importJsonTextarea" rows="3" placeholder=\'{"name":"Ice","trades":[...]}\' style="width:100%;margin-bottom:10px;font-family:monospace;font-size:11.5px;"></textarea>' +
          '<div class="import-btn-grid">' +
            '<button type="button" class="btn-add-trade btn-inline" onclick="handleImportTradesText()">Импортировать</button>' +
            '<button type="button" class="pill-btn" onclick="exportTradesBackup()">Скачать бэкап</button>' +
          '</div>' +
          '<div id="importStatusMsg" class="sub-hint" style="margin-top:8px;"></div>' +
        '</div>' +

        '<div class="modal-actions" style="display:grid;grid-template-columns:1fr 1.4fr;gap:10px;margin-top:14px;">' +
          '<button type="button" class="pill-btn" id="v2CancelBtn" style="height:42px;justify-content:center;width:100%;">Закрыть</button>' +
          '<button type="button" class="btn-add-trade btn-inline" id="v2SaveBtn" style="height:42px;justify-content:center;width:100%;">✓ Сохранить</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    document.getElementById('v2CloseX').onclick = closeCleanSettingsV2;
    document.getElementById('v2CancelBtn').onclick = closeCleanSettingsV2;

    document.getElementById('v2SaveBtn').onclick = function() {
      const fullName = document.getElementById('v2Name').value.trim() || 'Ice';
      const rawHandle = document.getElementById('v2Handle').value.trim() || 'ice';
      const handle = rawHandle.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'ice';

      localStorage.setItem('ice_user_profile', JSON.stringify({
        fullName: fullName,
        handle: handle,
        customHandle: true
      }));

      if (typeof renderUserProfile === 'function') renderUserProfile();
      if (typeof renderTraderPassport === 'function') renderTraderPassport();
      closeCleanSettingsV2();
    };
  }

  // Удаляем старое конфликтующее окно, если оно осталось в DOM
  const oldSm = document.getElementById('profileSettingsModal');
  if (oldSm) oldSm.remove();

  const p = getProfileData();
  document.getElementById('v2Name').value = p.fullName;
  document.getElementById('v2Handle').value = p.handle.replace(/^@+/, '');
  updateThemeChipsUI();

  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3900', 'important');
  modal.classList.add('open');
}

function closeCleanSettingsV2() {
  const modal = document.getElementById('iceSettingsV2');
  if (modal) {
    modal.classList.remove('open');
    modal.style.setProperty('display', 'none', 'important');
  }
}

// Перехватываем клик по пункту "Settings" в выпадающем меню профиля
document.addEventListener('click', function(e) {
  const btn = e.target.closest('.pp-menu-item');
  if (btn && btn.textContent.trim().includes('Settings')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    openCleanSettingsV2();
  }
}, true);
// =========================================================
// ОБНОВЛЁННОЕ ОКНО HELP & FEEDBACK (ГАЙД + ИДЕИ ПО УЛУЧШЕНИЮ)
// =========================================================
function getFeedbackIdeas() {
  try { return JSON.parse(localStorage.getItem('ice_feedback_ideas') || '[]'); } catch (e) { return []; }
}

function addFeedbackIdea() {
  const inp = document.getElementById('hfIdeaInput');
  if (!inp) return;
  const text = inp.value.trim();
  if (!text) return;
  const list = getFeedbackIdeas();
  list.unshift({ id: 'fb_' + Date.now(), text: text, date: new Date().toLocaleDateString() });
  localStorage.setItem('ice_feedback_ideas', JSON.stringify(list));
  inp.value = '';
  renderFeedbackIdeas();
}

function deleteFeedbackIdea(id) {
  const next = getFeedbackIdeas().filter(i => i.id !== id);
  localStorage.setItem('ice_feedback_ideas', JSON.stringify(next));
  renderFeedbackIdeas();
}

function renderFeedbackIdeas() {
  const box = document.getElementById('hfIdeasList');
  if (!box) return;
  const list = getFeedbackIdeas();
  if (!list.length) {
    box.innerHTML = '<div class="sub-hint" style="text-align:center;padding:6px 0;">Список идей пуст. Запишите сюда, что хотите улучшить в журнале.</div>';
    return;
  }
  box.innerHTML = list.map(item =>
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#0b0d14;border:1px solid #1e2333;border-radius:9px;">' +
      '<div style="min-width:0;flex:1;">' +
        '<div style="font-size:12px;color:#f3f4f8;">' + item.text + '</div>' +
        '<div style="font-size:10px;color:var(--text-muted);">' + item.date + '</div>' +
      '</div>' +
      '<button type="button" class="btn-del" onclick="deleteFeedbackIdea(\'' + item.id + '\')">✕</button>' +
    '</div>'
  ).join('');
}

openHelpModal = function() {
  closeProfileMenu();
  const hm = document.getElementById('helpModal');
  if (!hm) return;

  hm.innerHTML =
    '<div class="modal trade-sheet-modal" style="max-width:450px;" onclick="event.stopPropagation()">' +
      '<div class="ts-topbar">' +
        '<button type="button" class="ts-circle-btn" onclick="closeHelpModal()">‹</button>' +
        '<h3>Справка и идеи</h3>' +
        '<button type="button" class="ts-circle-btn" onclick="closeHelpModal()">✕</button>' +
      '</div>' +
      '<div class="ts-body">' +
        '<div class="ts-card" style="margin-bottom:10px;">' +
          '<div class="ts-sec-title">Быстрые возможности ICE JOURNAL</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;font-size:12px;color:#cbd5e1;">' +
            '<div><b style="color:#a29bfe;">• Формула Notion:</b> впишите <b>Риск (%)</b> и <b>R:R</b> — результат в % посчитается автоматически, отдельно от $.</div>' +
            '<div><b style="color:#34d399;">• Проп-лимиты:</b> выберите свой счёт в сделке, и шкалы цели и просадок обновятся сами.</div>' +
            '<div><b style="color:#60a5fa;">• Жесты на телефоне:</b> свайп от левого края экрана открывает меню, а кнопка <b>Виджеты</b> меняет порядок плиток.</div>' +
            '<div><b style="color:#fbbf24;">• Перенос базы:</b> в разделе <b>Settings</b> можно вставить JSON-код со сделками или скачать бэкап.</div>' +
          '</div>' +
        '</div>' +

        '<div class="ts-card">' +
          '<div class="ts-sec-title">Заметки по доработке журнала</div>' +
          '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
            '<input type="text" id="hfIdeaInput" placeholder="Записать идею или баг..." style="flex:1;height:38px;" onkeydown="if(event.key===\'Enter\'){event.preventDefault();addFeedbackIdea();}" />' +
            '<button type="button" class="btn-add-trade btn-inline" style="height:38px;padding:0 14px;" onclick="addFeedbackIdea()">+</button>' +
          '</div>' +
          '<div id="hfIdeasList" style="display:flex;flex-direction:column;gap:6px;max-height:160px;overflow-y:auto;"></div>' +
        '</div>' +
      '</div>' +
    '</div>';

  renderFeedbackIdeas();
  hm.style.setProperty('display', 'flex', 'important');
  hm.classList.add('open');
};

closeHelpModal = function() {
  const hm = document.getElementById('helpModal');
  if (hm) {
    hm.classList.remove('open');
    hm.style.setProperty('display', 'none', 'important');
  }
};
// =========================================================
// КЛУБНАЯ КАРТА РЕЗИДЕНТА ICE CLUB PRO (ВМЕСТО ЗАГЛУШКИ ТАРИФА)
// =========================================================
openPlanModal = function() {
  closeProfileMenu();
  const pm = document.getElementById('planModal');
  if (!pm) return;

  const p = getProfileData();
  const totalTrades = rawTrades.length;
  const totalShots = rawTrades.reduce((s, t) => s + (Array.isArray(t.photos) ? t.photos.length : 0), 0);
  const totalAccounts = getPropAccounts().length;
  const allPlans = JSON.parse(localStorage.getItem('ice_day_plans') || '{}');
  const totalPlans = Object.values(allPlans).reduce((s, v) => s + (Array.isArray(v) ? v.length : 1), 0);

  pm.innerHTML =
    '<div class="modal trade-sheet-modal" style="max-width:450px;" onclick="event.stopPropagation()">' +
      '<div class="ts-topbar">' +
        '<button type="button" class="ts-circle-btn" onclick="closePlanModal()">‹</button>' +
        '<h3>ICE CLUB PRO</h3>' +
        '<button type="button" class="ts-circle-btn" onclick="closePlanModal()">✕</button>' +
      '</div>' +
      '<div class="ts-body">' +
        '<!-- Клубная карта резидента -->' +
        '<div style="background:linear-gradient(135deg, #1d1538 0%, #111526 55%, #0d1926 100%);border:1px solid rgba(139,92,246,0.5);border-radius:16px;padding:18px;margin-bottom:10px;position:relative;overflow:hidden;box-shadow:0 12px 32px rgba(108,92,231,0.28);">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">' +
            '<span style="font-weight:800;font-size:13px;letter-spacing:1.2px;color:#c4b5fd;">ICE CLUB · MEMBER PASS</span>' +
            '<span class="tag-dir tag-long" style="font-size:10px;padding:3px 8px;">PRO UNLIMITED</span>' +
          '</div>' +
          '<div style="font-size:19px;font-weight:800;color:#fff;margin-bottom:2px;">' + p.fullName + '</div>' +
          '<div style="font-size:12px;color:#94a3b8;margin-bottom:14px;">@' + p.handle.replace(/^@+/, '') + ' · Lifetime Access</div>' +
          '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;background:rgba(8,10,16,0.55);border:1px solid rgba(255,255,255,0.06);border-radius:11px;padding:9px 6px;text-align:center;">' +
            '<div><div style="font-size:14px;font-weight:800;color:#fff;">' + totalTrades + '</div><div style="font-size:9.5px;color:var(--text-muted);">Сделок</div></div>' +
            '<div><div style="font-size:14px;font-weight:800;color:#fff;">' + totalAccounts + '</div><div style="font-size:9.5px;color:var(--text-muted);">Счетов</div></div>' +
            '<div><div style="font-size:14px;font-weight:800;color:#fff;">' + totalPlans + '</div><div style="font-size:9.5px;color:var(--text-muted);">Планов</div></div>' +
            '<div><div style="font-size:14px;font-weight:800;color:#fff;">' + totalShots + '</div><div style="font-size:9.5px;color:var(--text-muted);">Скринов</div></div>' +
          '</div>' +
        '</div>' +

        '<!-- Включённые PRO-инструменты -->' +
        '<div class="ts-card">' +
          '<div class="ts-sec-title">Активные модули платформы</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;font-size:12px;color:#e2e6f3;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span>✓ Облачная синхронизация Supabase</span><span class="c-green" style="font-size:11px;font-weight:600;">Включено</span></div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span>✓ Безлимит проп-счетов и лимитов</span><span class="c-green" style="font-size:11px;font-weight:600;">Включено</span></div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span>✓ Zella Score и конструктор виджетов</span><span class="c-green" style="font-size:11px;font-weight:600;">Включено</span></div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span>✓ Календарь сессий и макро-новости</span><span class="c-green" style="font-size:11px;font-weight:600;">Включено</span></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  pm.style.setProperty('display', 'flex', 'important');
  pm.classList.add('open');
};

closePlanModal = function() {
  const pm = document.getElementById('planModal');
  if (pm) {
    pm.classList.remove('open');
    pm.style.setProperty('display', 'none', 'important');
  }
};
// =========================================================
// ПОДКЛЮЧЕНИЕ MT5 (METAAPI AUTO-SYNC) В ПРОП-СЧЕТАХ
// =========================================================
function getMt5Configs() {
  try { return JSON.parse(localStorage.getItem('ice_mt5_configs') || '{}'); } catch (e) { return {}; }
}

function saveMt5ConfigForAccount(accId, cfg) {
  const all = getMt5Configs();
  if (!cfg || (!cfg.token && !cfg.accountId)) delete all[accId];
  else all[accId] = cfg;
  localStorage.setItem('ice_mt5_configs', JSON.stringify(all));
}

function openMt5Modal(accId) {
  const acc = getPropAccounts().find(a => String(a.id) === String(accId));
  if (!acc) return;

  let modal = document.getElementById('mt5ConnectModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'overlay';
    modal.id = 'mt5ConnectModal';
    modal.onclick = closeMt5Modal;
    modal.innerHTML =
      '<div class="modal trade-sheet-modal" style="max-width:440px;" onclick="event.stopPropagation()">' +
        '<div class="ts-topbar">' +
          '<button type="button" class="ts-circle-btn" id="mt5CloseLeft">‹</button>' +
          '<div style="text-align:center;">' +
            '<h3>MT5 Auto-Sync</h3>' +
            '<div class="sub-hint" id="mt5ModalAccName" style="font-size:10.5px;"></div>' +
          '</div>' +
          '<button type="button" class="ts-circle-btn" id="mt5CloseRight">✕</button>' +
        '</div>' +
        '<div class="ts-body">' +
          '<div class="ts-card" style="margin-bottom:10px;font-size:12px;color:#cbd5e1;line-height:1.45;">' +
            '<b>Как подключить счёт за 1 минуту:</b><br>' +
            '1. Зайдите на <a href="https://metaapi.cloud" target="_blank" style="color:#818cf8;">app.metaapi.cloud</a>, нажмите <b>New Account</b> и введите номер счёта MT5, сервер брокера и <b>Investor Password</b> (только чтение).<br>' +
            '2. Скопируйте <b>Account ID</b> и <b>API Token</b> и вставьте ниже.' +
          '</div>' +
          '<form id="mt5ConfigForm" class="ts-card">' +
            '<input type="hidden" id="mt5TargetAccId" />' +
            '<div class="form-grid form-grid-1">' +
              '<div class="form-group">' +
                '<label>MetaApi Account ID *</label>' +
                '<input type="text" id="mt5InpAccountId" placeholder="Например: 8f3a12b4-..." required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>MetaApi API Token *</label>' +
                '<input type="password" id="mt5InpToken" placeholder="Вставьте ваш JWT токен..." required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Регион сервера MetaApi</label>' +
                '<select id="mt5InpRegion" style="display:block !important;width:100%;height:38px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 10px;">' +
                  '<option value="new-york">New York (default)</option>' +
                  '<option value="london">London</option>' +
                  '<option value="singapore">Singapore</option>' +
                '</select>' +
              '</div>' +
            '</div>' +
            '<div id="mt5SyncStatusMsg" class="sub-hint" style="margin-top:10px;"></div>' +
            '<div style="display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-top:12px;">' +
              '<button type="button" class="ts-btn-cancel" style="height:40px;" onclick="disconnectMt5Account()">Отключить</button>' +
              '<button type="submit" class="ts-btn-save" style="height:40px;">↻ Сохранить и синк</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    document.getElementById('mt5CloseLeft').onclick = closeMt5Modal;
    document.getElementById('mt5CloseRight').onclick = closeMt5Modal;

    document.getElementById('mt5ConfigForm').onsubmit = async function(e) {
      e.preventDefault();
      const targetId = document.getElementById('mt5TargetAccId').value;
      const cfg = {
        accountId: document.getElementById('mt5InpAccountId').value.trim(),
        token: document.getElementById('mt5InpToken').value.trim(),
        region: document.getElementById('mt5InpRegion').value || 'new-york'
      };
      saveMt5ConfigForAccount(targetId, cfg);
      renderPropAccounts();
      await syncMt5Account(targetId, true);
    };
  }

  const saved = getMt5Configs()[accId] || {};
  document.getElementById('mt5TargetAccId').value = accId;
  document.getElementById('mt5ModalAccName').textContent = 'Счёт в журнале: ' + acc.name;
  document.getElementById('mt5InpAccountId').value = saved.accountId || '';
  document.getElementById('mt5InpToken').value = saved.token || '';
  document.getElementById('mt5InpRegion').value = saved.region || 'new-york';
  document.getElementById('mt5SyncStatusMsg').textContent = saved.lastSync ? ('Последний синк: ' + saved.lastSync) : '';

  modal.style.setProperty('display', 'flex', 'important');
  modal.style.setProperty('z-index', '3700', 'important');
  modal.classList.add('open');
}

function closeMt5Modal() {
  const modal = document.getElementById('mt5ConnectModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.setProperty('display', 'none', 'important');
  }
}

function disconnectMt5Account() {
  const targetId = document.getElementById('mt5TargetAccId').value;
  if (!confirm('Отключить автосинхронизацию MT5 от этого счёта?')) return;
  saveMt5ConfigForAccount(targetId, null);
  renderPropAccounts();
  closeMt5Modal();
}

// Определение торговой сессии по времени закрытия сделки (UTC)
function detectSessionByUtcHour(utcHour) {
  if (utcHour >= 0 && utcHour < 8) return 'Asia';
  if (utcHour >= 8 && utcHour < 13) return 'London';
  if (utcHour >= 13 && utcHour < 21) return 'New York';
  return 'Sydney';
}

// Загрузка закрытых сделок из MT5 через MetaApi REST API
async function syncMt5Account(accId, fromModal) {
  const acc = getPropAccounts().find(a => String(a.id) === String(accId));
  const cfg = getMt5Configs()[accId];
  const stEl = document.getElementById('mt5SyncStatusMsg');

  if (!acc || !cfg || !cfg.token || !cfg.accountId) {
    openMt5Modal(accId);
    return;
  }

  if (stEl) stEl.textContent = 'Подключение к серверу MT5...';

  try {
    // Запрашиваем историю сделок за последние 90 дней
    const endIso = new Date(Date.now() + 86400000).toISOString();
    const startIso = new Date(Date.now() - 90 * 86400000).toISOString();
    const baseUrl = 'https://mt-client-api-v1.' + (cfg.region || 'new-york') + '.agiliumtrade.ai';
    const url = baseUrl + '/users/current/accounts/' + encodeURIComponent(cfg.accountId) +
      '/history-deals/time/' + encodeURIComponent(startIso) + '/' + encodeURIComponent(endIso);

    const resp = await fetch(url, {
      headers: { 'auth-token': cfg.token, 'Accept': 'application/json' }
    });

    if (!resp.ok) {
      const errTxt = await resp.text();
      throw new Error('HTTP ' + resp.status + ': ' + errTxt.slice(0, 90));
    }

    const deals = await resp.json();
    if (!Array.isArray(deals)) throw new Error('Некорректный ответ от MetaApi');

    // Собираем уже загруженные MT5 тикеты, чтобы не создавать дубликаты
    const existingTickets = new Set();
    rawTrades.forEach(t => {
      const m = (t.note || '').match(/\[MT5:([^\]]+)\]/);
      if (m) existingTickets.add(m[1]);
    });

    const size = Number(acc.size) || 100000;
    const newTrades = [];

    deals.forEach(d => {
      // Берём только закрывающие сделки по позициям (DEAL_ENTRY_OUT / DEAL_ENTRY_INOUT)
      const entryType = d.entryType || '';
      const dealType = d.type || '';
      if (!entryType.includes('OUT')) return;
      if (!dealType.includes('BUY') && !dealType.includes('SELL')) return;

      const ticketId = String(d.positionId || d.id);
      if (existingTickets.has(ticketId)) return;
      existingTickets.add(ticketId);

      // Чистый финансовый результат = profit + swap + commission
      const netUsd = +((Number(d.profit || 0) + Number(d.swap || 0) + Number(d.commission || 0))).toFixed(2);
      const pctVal = +((netUsd / size) * 100).toFixed(2);

      const closeTime = d.time ? new Date(d.time) : new Date();
      const dateStr = !isNaN(closeTime) ? closeTime.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
      const session = !isNaN(closeTime) ? detectSessionByUtcHour(closeTime.getUTCHours()) : 'New York';

      // В MT5 закрывающая сделка типа SELL закрывает позицию BUY (Long)
      const dir = dealType.includes('SELL') ? 'Long' : 'Short';
      const pair = String(d.symbol || 'UNKNOWN').replace(/\.pro$|\.raw$|\.m$/i, '').toUpperCase();

      const note = 'MT5 Auto-Sync (Vol: ' + (d.volume || '-') + ')\n[PCT:' + pctVal + '] [MT5:' + ticketId + ']';

      newTrades.push({
        date: dateStr,
        pair: pair,
        dir: dir,
        ret: netUsd,
        outcome: netUsd > 0 ? 'Win' : (netUsd < 0 ? 'Loss' : 'BE'),
        risk: null,
        rr: null,
        session: session,
        setup: 'MT5 Sync',
        account: acc.name,
        note: note,
        photos: []
      });
    });

    cfg.lastSync = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    saveMt5ConfigForAccount(accId, cfg);

    if (newTrades.length === 0) {
      if (stEl) stEl.innerHTML = '<span class="c-green">Синхронизация завершена: новых сделок нет.</span>';
      renderPropAccounts();
      return;
    }

    if (isDemo || !sb || !currentUser) {
      newTrades.forEach((t, i) => { t.id = 'mt5_' + Date.now() + '_' + i; });
      rawTrades = [...rawTrades, ...newTrades];
      updateFilters();
      renderAll();
    } else {
      const { error } = await sb.from('trades').insert(newTrades);
      if (error) throw new Error(error.message);
      await loadTrades();
    }

    if (stEl) stEl.innerHTML = '<span class="c-green">Загружено ' + newTrades.length + ' новых сделок из MT5!</span>';
    if (fromModal) setTimeout(closeMt5Modal, 900);
  } catch (err) {
    if (stEl) stEl.innerHTML = '<span class="c-red">Ошибка MT5: ' + err.message + '</span>';
    else alert('Ошибка синхронизации MT5: ' + err.message);
  }
}

// Добавляем кнопки "MT5" и "↻ Синк" прямо в шапку каждой карточки проп-счёта
const _mt5PrevRenderPropAccounts = renderPropAccounts;
renderPropAccounts = function() {
  _mt5PrevRenderPropAccounts();
  const accs = getPropAccounts();
  const cfgs = getMt5Configs();
  const cards = document.querySelectorAll('#propAccountsGrid .prop-card');

  cards.forEach((card, idx) => {
    const acc = accs[idx];
    if (!acc) return;
    const headerRow = card.firstElementChild;
    if (!headerRow || headerRow.querySelector('.mt5-sync-pill')) return;

    const isLinked = Boolean(cfgs[acc.id] && cfgs[acc.id].token);
    const actionsBox = headerRow.lastElementChild;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mt5-sync-pill' + (isLinked ? ' connected' : '');
    btn.style.marginRight = '6px';
    btn.innerHTML = isLinked
      ? '<span class="mt5-dot"></span><span>↻ MT5</span>'
      : '<span>+ MT5</span>';
    btn.title = isLinked ? 'Синхронизировать сделки с MT5 (долгий клик / Edit — настройки)' : 'Подключить счёт MT5';

    btn.onclick = function() {
      if (isLinked) syncMt5Account(acc.id, false);
      else openMt5Modal(acc.id);
    };

    // Правый клик или двойной клик открывает настройки токена MT5
    btn.oncontextmenu = function(e) {
      e.preventDefault();
      openMt5Modal(acc.id);
    };

    if (actionsBox) actionsBox.insertBefore(btn, actionsBox.firstChild);
  });
};

renderPropAccounts();
// =========================================================
// ЛОГИКА РАЗДЕЛА "ПОДКЛЮЧЕНИЕ MT5" В САЙДБАРЕ
// =========================================================
function initMt5Page() {
  const sel = document.getElementById('mt5PageAccSelect');
  if (!sel) return;

  const accs = getPropAccounts();
  if (!accs.length) {
    sel.innerHTML = '<option value="">Сначала создайте счёт в разделе «Счета»</option>';
    document.getElementById('mt5PageMsg').innerHTML = '<span style="color:#fbbf24;">У вас пока нет созданных счетов. Перейдите в «Счета и проп-лимиты» и добавьте первый счёт.</span>';
    return;
  }

  const prevVal = sel.value;
  sel.innerHTML = accs.map(a => '<option value="' + a.id + '">' + a.name + ' ($' + Number(a.size).toLocaleString() + ')</option>').join('');
  if (prevVal && accs.some(a => String(a.id) === String(prevVal))) sel.value = prevVal;

  loadMt5PageFields();
}

function loadMt5PageFields() {
  const accId = document.getElementById('mt5PageAccSelect')?.value;
  const badge = document.getElementById('mt5PageStatusBadge');
  const msg = document.getElementById('mt5PageMsg');
  if (!accId) return;

  const cfg = getMt5Configs()[accId] || {};
  document.getElementById('mt5PageAccountId').value = cfg.accountId || '';
  document.getElementById('mt5PageToken').value = cfg.token || '';
  document.getElementById('mt5PageRegion').value = cfg.region || 'new-york';

  const isLinked = Boolean(cfg.accountId && cfg.token);
  if (badge) {
    badge.textContent = isLinked ? '● Подключено' : 'Не подключено';
    badge.className = 'stat-pill ' + (isLinked ? 'pos' : '');
  }
  if (msg) {
    msg.textContent = cfg.lastSync ? ('Последняя синхронизация: ' + cfg.lastSync) : '';
  }
}

async function saveAndSyncMt5Page() {
  const accId = document.getElementById('mt5PageAccSelect')?.value;
  const msg = document.getElementById('mt5PageMsg');
  if (!accId) {
    alert('Сначала создайте счёт в разделе «Счета и проп-лимиты»!');
    return;
  }

  const accountId = document.getElementById('mt5PageAccountId').value.trim();
  const token = document.getElementById('mt5PageToken').value.trim();
  const region = document.getElementById('mt5PageRegion').value || 'new-york';

  if (!accountId || !token) {
    if (msg) msg.innerHTML = '<span class="c-red">Укажите MetaApi Account ID и API Token.</span>';
    return;
  }

  saveMt5ConfigForAccount(accId, { accountId, token, region });
  loadMt5PageFields();
  renderPropAccounts();

  if (msg) msg.textContent = 'Синхронизация сделок с MT5...';
  await syncMt5Account(accId, false);
  loadMt5PageFields();
  if (msg) msg.innerHTML = '<span class="c-green">Готово! Синхронизация завершена (' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ').</span>';
}

function disconnectMt5Page() {
  const accId = document.getElementById('mt5PageAccSelect')?.value;
  if (!accId || !confirm('Отключить автосинхронизацию MT5 для выбранного счёта?')) return;
  saveMt5ConfigForAccount(accId, null);
  loadMt5PageFields();
  renderPropAccounts();
}

// Подключаем заголовок и инициализацию вкладки mt5 в switchTab
const _mt5PageSwitchTab = switchTab;
switchTab = function(tab, el) {
  _mt5PageSwitchTab(tab, el);
  if (tab === 'mt5') {
    const h = document.getElementById('pageHeading');
    if (h) h.textContent = 'Подключение MT5';
    initMt5Page();
  }
};
// Перенос раздела "Подключение MT5" в основную правую область .main
(function moveMt5ViewToMain() {
  const mt5View = document.getElementById('view-mt5');
  const mainEl = document.querySelector('.main');
  if (mt5View && mainEl && mt5View.parentElement !== mainEl) {
    mainEl.appendChild(mt5View);
  }
})();
// =========================================================
// ПОДКЛЮЧЕНИЕ MT5 ПО ЛОГИНУ, INVESTOR PASSWORD И СЕРВЕРУ
// =========================================================
loadMt5PageFields = function() {
  const accId = document.getElementById('mt5PageAccSelect')?.value;
  const badge = document.getElementById('mt5PageStatusBadge');
  const msg = document.getElementById('mt5PageMsg');
  if (!accId) return;

  const cfg = getMt5Configs()[accId] || {};
  const loginEl = document.getElementById('mt5PageLogin');
  const passEl = document.getElementById('mt5PagePass');
  const srvEl = document.getElementById('mt5PageServer');

  if (loginEl) loginEl.value = cfg.login || '';
  if (passEl) passEl.value = cfg.password || '';
  if (srvEl) srvEl.value = cfg.server || '';

  const isLinked = Boolean(cfg.accountId && cfg.token);
  if (badge) {
    badge.textContent = isLinked ? '● Подключено' : 'Не подключено';
    badge.className = 'stat-pill ' + (isLinked ? 'pos' : '');
  }
  if (msg) {
    msg.textContent = cfg.lastSync ? ('Последняя синхронизация: ' + cfg.lastSync) : '';
  }
};

async function connectAndSyncMt5ByLogin() {
  const accId = document.getElementById('mt5PageAccSelect')?.value;
  const msg = document.getElementById('mt5PageMsg');
  if (!accId) {
    alert('Сначала создайте счёт в разделе «Счета и проп-лимиты»!');
    return;
  }

  const acc = getPropAccounts().find(a => String(a.id) === String(accId));
  const login = document.getElementById('mt5PageLogin').value.trim();
  const password = document.getElementById('mt5PagePass').value.trim();
  const server = document.getElementById('mt5PageServer').value.trim();

  if (!login || !password || !server) {
    if (msg) msg.innerHTML = '<span class="c-red">Заполните Логин MT5, Investor Password и Сервер брокера.</span>';
    return;
  }

  const masterToken = (window.CONFIG && window.CONFIG.metaApiMasterToken) ? window.CONFIG.metaApiMasterToken.trim() : '';
  if (!masterToken) {
    if (msg) msg.innerHTML = '<span style="color:#fbbf24;">Добавьте <b>metaApiMasterToken</b> в файл <b>config.js</b>, чтобы автоматически регистрировать счета по логину и паролю.</span>';
    return;
  }

  try {
    const existingCfg = getMt5Configs()[accId] || {};
    let metaAccountId = existingCfg.accountId || '';
    let region = existingCfg.region || 'new-york';

    // Если этот счёт ещё не привязан к MetaApi — создаём и деплоим субаккаунт по логину и инвест-паролю
    if (!metaAccountId || existingCfg.login !== login || existingCfg.server !== server) {
      if (msg) msg.textContent = 'Регистрация счёта MT5 на сервере синхронизации...';

      const txId = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      const provResp = await fetch('https://agiliumtrade.ai', {
        method: 'POST',
        headers: {
          'auth-token': masterToken,
          'transaction-id': txId,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          name: (acc ? acc.name : 'ICE') + ' (' + login + ')',
          type: 'cloud',
          login: login,
          password: password,
          server: server,
          platform: 'mt5',
          magic: 0
        })
      });

      const provData = await provResp.json();
      if (!provResp.ok) {
        throw new Error(provData.message || ('HTTP ' + provResp.status));
      }

      metaAccountId = provData.id;
      if (provData.region) region = provData.region;

      // Запускаем терминал в облаке
      await fetch('https://agiliumtrade.ai' + encodeURIComponent(metaAccountId) + '/deploy', {
        method: 'POST',
        headers: { 'auth-token': masterToken }
      }).catch(() => {});

      if (msg) msg.textContent = 'Ожидание подключения терминала к брокеру (5 сек)...';
      await new Promise(r => setTimeout(r, 5000));
    }

    saveMt5ConfigForAccount(accId, {
      login: login,
      password: password,
      server: server,
      accountId: metaAccountId,
      token: masterToken,
      region: region
    });

    loadMt5PageFields();
    renderPropAccounts();

    if (msg) msg.textContent = 'Загрузка истории сделок из MT5...';
    await syncMt5Account(accId, false);
    loadMt5PageFields();
    if (msg) msg.innerHTML = '<span class="c-green">Счёт MT5 (' + login + ') подключён и синхронизирован!</span>';
  } catch (err) {
    if (msg) msg.innerHTML = '<span class="c-red">Ошибка подключения MT5: ' + err.message + '</span>';
  }
}
// =========================================================
// ОТДЕЛЬНАЯ ВКЛАДКА TRADINGVIEW
// =========================================================
function renderStandaloneTvChart(customSymbol) {
  const box = document.getElementById('standaloneTvContainer');
  if (!box) return;

  const symSel = document.getElementById('tvSymbolSelect');
  const intSel = document.getElementById('tvIntervalSelect');
  if (customSymbol && symSel) {
    const clean = customSymbol.toUpperCase();
    const match = Array.from(symSel.options).find(o => o.value.endsWith(clean));
    if (match) symSel.value = match.value;
  }

  const symbol = symSel ? symSel.value : 'OANDA:XAUUSD';
  const interval = intSel ? intSel.value : '15';

  // Полный терминал TradingView один в один: левая панель рисования, индикаторы, Watchlist справа, поиск пар
  const cfg = {
    autosize: true,
    symbol: symbol,
    interval: interval,
    timezone: 'Etc/UTC',
    theme: 'dark',
    style: '1',
    locale: 'ru',
    enable_publishing: false,
    withdateranges: true,
    hide_side_toolbar: false,
    hide_top_toolbar: false,
    hide_legend: false,
    allow_symbol_change: true,
    save_image: true,
    details: true,
    hotlist: true,
    calendar: false,
    watchlist: [
      'OANDA:XAUUSD',
      'BINANCE:BTCUSDT',
      'FX:EURUSD',
      'FX:GBPUSD',
      'CAPITALCOM:US100',
      'CAPITALCOM:US30',
      'BINANCE:ETHUSDT'
    ],
    backgroundColor: '#0b0d14',
    gridColor: 'rgba(30, 34, 48, 0.55)',
    support_host: 'https://' + 'tradingview.com'
  };

  box.innerHTML = '';
  const widgetDiv = document.createElement('div');
  widgetDiv.className = 'tradingview-widget-container';
  widgetDiv.style.height = '100%';
  widgetDiv.style.width = '100%';

  const innerDiv = document.createElement('div');
  innerDiv.className = 'tradingview-widget-container__widget';
  innerDiv.style.height = '100%';
  innerDiv.style.width = '100%';

  // Полный путь к скрипту Advanced Chart (разбит на части, чтобы не обрезался)
  const scriptUrl = 'https://' + 'tradingview.com' + '/external-embedding/' + 'embed-widget-advanced-chart.js';

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = scriptUrl;
  script.async = true;
  script.textContent = JSON.stringify(cfg);

  widgetDiv.appendChild(innerDiv);
  widgetDiv.appendChild(script);
  box.appendChild(widgetDiv);
}
// Переносим #view-tv в основную правую область .main и подключаем полный скрипт tradingview.com
renderStandaloneTvChart = function(customSymbol) {
  const tvView = document.getElementById('view-tv');
  const mainEl = document.querySelector('.main');
  if (tvView && mainEl && tvView.parentElement !== mainEl) {
    mainEl.appendChild(tvView);
  }

  const box = document.getElementById('standaloneTvContainer');
  if (!box) return;

  const symSel = document.getElementById('tvSymbolSelect');
  const intSel = document.getElementById('tvIntervalSelect');
  if (customSymbol && symSel) {
    const clean = customSymbol.toUpperCase();
    const match = Array.from(symSel.options).find(o => o.value.endsWith(clean));
    if (match) symSel.value = match.value;
  }

  const symbol = symSel ? symSel.value : 'OANDA:XAUUSD';
  const interval = intSel ? intSel.value : '15';

  const cfg = {
    autosize: true,
    symbol: symbol,
    interval: interval,
    timezone: 'Etc/UTC',
    theme: 'dark',
    style: '1',
    locale: 'ru',
    enable_publishing: false,
    withdateranges: true,
    hide_side_toolbar: false,
    hide_top_toolbar: false,
    hide_legend: false,
    allow_symbol_change: true,
    save_image: true,
    details: true,
    hotlist: true,
    calendar: false,
    watchlist: ['OANDA:XAUUSD', 'BINANCE:BTCUSDT', 'FX:EURUSD', 'FX:GBPUSD', 'CAPITALCOM:US100', 'CAPITALCOM:US30', 'BINANCE:ETHUSDT'],
    backgroundColor: '#0b0d14',
    gridColor: 'rgba(30, 34, 48, 0.55)',
    support_host: 'https://' + 'tradingview.com'
  };

  box.innerHTML = '';
  const widgetDiv = document.createElement('div');
  widgetDiv.className = 'tradingview-widget-container';
  widgetDiv.style.height = '100%';
  widgetDiv.style.width = '100%';

  const innerDiv = document.createElement('div');
  innerDiv.className = 'tradingview-widget-container__widget';
  innerDiv.style.height = '100%';
  innerDiv.style.width = '100%';

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://' + 'tradingview.com' + '/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify(cfg);

  widgetDiv.appendChild(innerDiv);
  widgetDiv.appendChild(script);
  box.appendChild(widgetDiv);
};
// =========================================================
// ГАРАНТИРОВАННЫЙ СОЗДАТЕЛЬ И ЗАПУСК ВКЛАДКИ TRADINGVIEW
// =========================================================
function ensureTradingViewTabReady() {
  const mainEl = document.querySelector('.main');
  if (!mainEl) return;

  let tvView = document.getElementById('view-tv');
  if (!tvView || tvView.parentElement !== mainEl) {
    if (tvView) tvView.remove();
    tvView = document.createElement('div');
    tvView.className = 'content view-section';
    tvView.id = 'view-tv';
    tvView.innerHTML =
      '<div class="card" style="padding:12px;">' +
        '<div class="card-header" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">' +
          '<div>' +
            '<div style="font-size:16px;font-weight:700;">График TradingView</div>' +
            '<div class="sub-hint">Анализ рынка, уровней ликвидности и сетапов в реальном времени</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<select id="tvSymbolSelect" onchange="renderStandaloneTvChart()" style="display:block !important;height:36px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 12px;font-size:12.5px;">' +
              '<option value="OANDA:XAUUSD">XAUUSD (Gold)</option>' +
              '<option value="BINANCE:BTCUSDT">BTCUSDT</option>' +
              '<option value="FX:EURUSD">EURUSD</option>' +
              '<option value="FX:GBPUSD">GBPUSD</option>' +
              '<option value="CAPITALCOM:US100">US100 (Nasdaq)</option>' +
              '<option value="CAPITALCOM:US30">US30 (Dow)</option>' +
              '<option value="BINANCE:ETHUSDT">ETHUSDT</option>' +
              '<option value="BINANCE:SOLUSDT">SOLUSDT</option>' +
            '</select>' +
            '<select id="tvIntervalSelect" onchange="renderStandaloneTvChart()" style="display:block !important;height:36px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 12px;font-size:12.5px;">' +
              '<option value="1">M1</option>' +
              '<option value="5">M5</option>' +
              '<option value="15" selected>M15</option>' +
              '<option value="60">H1</option>' +
              '<option value="240">H4</option>' +
              '<option value="D">D1</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div id="standaloneTvContainer" style="width:100%;height:calc(100vh - 165px);min-height:540px;border-radius:14px;overflow:hidden;border:1px solid #1e2333;background:#0b0d14;"></div>' +
      '</div>';
    mainEl.appendChild(tvView);
  }
}

renderStandaloneTvChart = function(customSymbol) {
  ensureTradingViewTabReady();
  const box = document.getElementById('standaloneTvContainer');
  if (!box) return;

  const symSel = document.getElementById('tvSymbolSelect');
  const intSel = document.getElementById('tvIntervalSelect');
  if (customSymbol && symSel) {
    const clean = customSymbol.toUpperCase();
    const match = Array.from(symSel.options).find(o => o.value.endsWith(clean));
    if (match) symSel.value = match.value;
  }

  const symbol = symSel ? symSel.value : 'OANDA:XAUUSD';
  const interval = intSel ? intSel.value : '15';

  const iframeUrl =
    'https://' + 'tradingview-widget.com' + '/embed-widget/advanced-chart/?locale=ru#' +
    encodeURIComponent(JSON.stringify({
      autosize: true,
      symbol: symbol,
      interval: interval,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'ru',
      withdateranges: true,
      hide_side_toolbar: false,
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      save_image: true,
      details: true,
      watchlist: ['OANDA:XAUUSD', 'BINANCE:BTCUSDT', 'FX:EURUSD', 'FX:GBPUSD', 'CAPITALCOM:US100', 'CAPITALCOM:US30', 'BINANCE:ETHUSDT'],
      backgroundColor: '#0b0d14',
      gridColor: 'rgba(30, 34, 48, 0.55)'
    }));

  box.innerHTML =
    '<iframe src="' + iframeUrl + '" ' +
      'style="width:100%;height:100%;border:0;display:block;" ' +
      'allowtransparency="true" allowfullscreen></iframe>';
};

// Перехватываем переключение на вкладку TradingView
const _tvForceSwitch = switchTab;
switchTab = function(tab, el) {
  ensureTradingViewTabReady();
  _tvForceSwitch(tab, el);
  if (tab === 'tv') {
    const h = document.getElementById('pageHeading');
    if (h) h.textContent = 'TradingView';
    document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
    const tvEl = document.getElementById('view-tv');
    if (tvEl) tvEl.classList.add('active');
    renderStandaloneTvChart();
  }
};
// Прямой перехват клика по пункту меню TradingView в сайдбаре
document.addEventListener('click', function(e) {
  const navItem = e.target.closest('.nav-item');
  if (!navItem) return;
  const onclickAttr = navItem.getAttribute('onclick') || '';
  if (!onclickAttr.includes("'tv'") && !navItem.textContent.includes('TradingView')) return;

  e.preventDefault();
  e.stopImmediatePropagation();

  // Подсвечиваем пункт в меню и меняем заголовок
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  navItem.classList.add('active');
  const h = document.getElementById('pageHeading');
  if (h) h.textContent = 'TradingView';

  // Удаляем все старые дубли #view-tv и создаём чистый контейнер в .main
  document.querySelectorAll('#view-tv').forEach(el => el.remove());
  const mainEl = document.querySelector('.main');
  if (!mainEl) return;

  document.querySelectorAll('.view-section').forEach(v => {
    v.classList.remove('active');
    v.style.display = 'none';
  });

  const tvView = document.createElement('div');
  tvView.className = 'content view-section active';
  tvView.id = 'view-tv';
  tvView.style.display = 'block';
  tvView.innerHTML =
    '<div class="card" style="padding:12px;">' +
      '<div class="card-header" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:700;">График TradingView</div>' +
          '<div class="sub-hint">Анализ рынка, уровней ликвидности и сетапов в реальном времени</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<select id="tvSymbolSelect" onchange="renderStandaloneTvChart()" style="display:block !important;height:36px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 12px;font-size:12.5px;">' +
            '<option value="OANDA:XAUUSD">XAUUSD (Gold)</option>' +
            '<option value="BINANCE:BTCUSDT">BTCUSDT</option>' +
            '<option value="FX:EURUSD">EURUSD</option>' +
            '<option value="FX:GBPUSD">GBPUSD</option>' +
            '<option value="CAPITALCOM:US100">US100 (Nasdaq)</option>' +
            '<option value="CAPITALCOM:US30">US30 (Dow)</option>' +
            '<option value="BINANCE:ETHUSDT">ETHUSDT</option>' +
            '<option value="BINANCE:SOLUSDT">SOLUSDT</option>' +
          '</select>' +
          '<select id="tvIntervalSelect" onchange="renderStandaloneTvChart()" style="display:block !important;height:36px;background:#0b0d14;border:1px solid #222638;border-radius:10px;color:#f3f4f8;padding:0 12px;font-size:12.5px;">' +
            '<option value="1">M1</option>' +
            '<option value="5">M5</option>' +
            '<option value="15" selected>M15</option>' +
            '<option value="60">H1</option>' +
            '<option value="240">H4</option>' +
            '<option value="D">D1</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div id="standaloneTvContainer" style="width:100%;height:calc(100vh - 165px);min-height:540px;border-radius:14px;overflow:hidden;border:1px solid #1e2333;background:#0b0d14;"></div>' +
    '</div>';

  mainEl.appendChild(tvView);
  if (typeof renderStandaloneTvChart === 'function') renderStandaloneTvChart();
}, true);

// При переходе на любую другую вкладку возвращаем нормальное отображение .view-section
document.addEventListener('click', function(e) {
  const navItem = e.target.closest('.nav-item');
  if (!navItem || navItem.textContent.includes('TradingView')) return;
  document.querySelectorAll('.view-section').forEach(v => { v.style.display = ''; });
  const tvEl = document.getElementById('view-tv');
  if (tvEl) tvEl.style.display = 'none';
}, true);
// =========================================================
// ОФИЦИАЛЬНЫЙ ТЕРМИНАЛ TRADINGVIEW ЧЕРЕЗ БИБЛИОТЕКУ TV.JS
// =========================================================
renderStandaloneTvChart = function(customSymbol) {
  const box = document.getElementById('standaloneTvContainer');
  if (!box) return;

  const symSel = document.getElementById('tvSymbolSelect');
  const intSel = document.getElementById('tvIntervalSelect');
  if (customSymbol && symSel) {
    const clean = customSymbol.toUpperCase();
    const match = Array.from(symSel.options).find(o => o.value.endsWith(clean));
    if (match) symSel.value = match.value;
  }

  const symbol = symSel ? symSel.value : 'OANDA:XAUUSD';
  const interval = intSel ? intSel.value : '15';
  const isMob = window.innerWidth <= 820;

  box.style.height = isMob ? '460px' : 'calc(100vh - 165px)';
  box.style.minHeight = isMob ? '460px' : '540px';
  box.innerHTML = '<div id="tv_chart_mount" style="width:100%;height:100%;"></div>';

  const createWidget = function() {
    if (!window.TradingView) return;
    new window.TradingView.widget({
      autosize: true,
      symbol: symbol,
      interval: interval,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'ru',
      toolbar_bg: '#0b0d14',
      enable_publishing: false,
      withdateranges: true,
      hide_side_toolbar: false,
      allow_symbol_change: true,
      details: !isMob,
      hotlist: false,
      calendar: false,
      watchlist: [
        'OANDA:XAUUSD',
        'BINANCE:BTCUSDT',
        'FX:EURUSD',
        'FX:GBPUSD',
        'CAPITALCOM:US100',
        'CAPITALCOM:US30',
        'BINANCE:ETHUSDT'
      ],
      container_id: 'tv_chart_mount'
    });
  };

  if (window.TradingView) {
    createWidget();
    return;
  }

  // Подгружаем официальный tv.js один раз
  if (!document.getElementById('tvOfficialScript')) {
    const s = document.createElement('script');
    s.id = 'tvOfficialScript';
    s.type = 'text/javascript';
    s.src = 'https://' + 'tradingview.com' + '/tv.js';
    s.onload = createWidget;
    document.head.appendChild(s);
  } else {
    setTimeout(createWidget, 250);
  }
};
// Точный адрес библиотеки tradingview.com без обрезания поддомена
renderStandaloneTvChart = function(customSymbol) {
  const box = document.getElementById('standaloneTvContainer');
  if (!box) return;

  const symSel = document.getElementById('tvSymbolSelect');
  const intSel = document.getElementById('tvIntervalSelect');
  if (customSymbol && symSel) {
    const clean = customSymbol.toUpperCase();
    const match = Array.from(symSel.options).find(o => o.value.endsWith(clean));
    if (match) symSel.value = match.value;
  }

  const symbol = symSel ? symSel.value : 'OANDA:XAUUSD';
  const interval = intSel ? intSel.value : '15';
  const isMob = window.innerWidth <= 820;

  box.style.height = isMob ? '460px' : 'calc(100vh - 165px)';
  box.style.minHeight = isMob ? '460px' : '540px';
  box.innerHTML = '<div id="tv_chart_mount" style="width:100%;height:100%;"></div>';

  const createWidget = function() {
    if (!window.TradingView || !window.TradingView.widget) return;
    new window.TradingView.widget({
      autosize: true,
      symbol: symbol,
      interval: interval,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'ru',
      toolbar_bg: '#0b0d14',
      enable_publishing: false,
      withdateranges: true,
      hide_side_toolbar: false,
      allow_symbol_change: true,
      details: !isMob,
      watchlist: ['OANDA:XAUUSD', 'BINANCE:BTCUSDT', 'FX:EURUSD', 'FX:GBPUSD', 'CAPITALCOM:US100', 'CAPITALCOM:US30', 'BINANCE:ETHUSDT'],
      container_id: 'tv_chart_mount'
    });
  };

  if (window.TradingView && window.TradingView.widget) {
    createWidget();
    return;
  }

  const oldScript = document.getElementById('tvOfficialScript');
  if (oldScript) oldScript.remove();

  const host = ['s3', 'tradingview', 'com'].join('.');
  const s = document.createElement('script');
  s.id = 'tvOfficialScript';
  s.type = 'text/javascript';
  s.src = 'https://' + host + '/tv.js';
  s.onload = createWidget;
  document.head.appendChild(s);
};




initApp();