'use strict';

const APP_NAME       = 'SpendSmart';
const CURRENCY       = '₹';
const STORAGE_KEY    = 'sea_expenses';
const BUDGET_KEY     = 'sea_budget';
const CAT_BUDGET_KEY = 'sea_cat_budgets';
const THEME_KEY      = 'sea_theme';
const SIDEBAR_KEY    = 'sea_sidebar';
const SPLIT_KEY      = 'sea_split';

let currentPage       = 'dashboard';
let selectedCategory  = 'Food';
let activeFilterCat   = 'all';
let activeFilterMonth = 'all';
let activeSortOrder   = 'date-desc';
let calYear, calMonth;
let sidebarCollapsed  = false;

let expenses        = [];
let monthlyBudget   = 0;
let categoryBudgets = {};
let customSplit     = { needs: 50, wants: 30, save: 20 };

const CATEGORIES = {
  Food:          { icon: '🍔', color: '#ef4444', bg: '#fef2f2', darkBg: '#3b1111' },
  Travel:        { icon: '🚌', color: '#f59e0b', bg: '#fffbeb', darkBg: '#2d1a00' },
  Study:         { icon: '📚', color: '#3b82f6', bg: '#eff6ff', darkBg: '#0c1a3a' },
  Health:        { icon: '💊', color: '#10b981', bg: '#ecfdf5', darkBg: '#002d1a' },
  Entertainment: { icon: '🎮', color: '#8b5cf6', bg: '#f5f3ff', darkBg: '#1a0c3b' },
  Shopping:      { icon: '🛍️', color: '#ec4899', bg: '#fdf2f8', darkBg: '#2d001a' },
  Other:         { icon: '📦', color: '#6b7280', bg: '#f9fafb', darkBg: '#1a1d2e' },
};

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* ── UTILS ── */
const isDark       = () => document.documentElement.getAttribute('data-theme') === 'dark';
const safeAmt      = (v) => (typeof v === 'number' && v > 0) ? v : 0;
const fmt          = (n) => `${CURRENCY}${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const getMonthKey  = (d) => d ? d.slice(0, 7) : '';
const getMonthLbl  = (key) => { if (!key) return ''; const [y,m] = key.split('-'); return `${MONTH_NAMES[parseInt(m,10)-1]} ${y}`; };
const getCurrentMonth = () => new Date().toISOString().slice(0, 7);
const esc          = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const generateId   = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const getGreeting  = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function formatDate(ds) {
  if (!ds) return 'Unknown';
  return new Date(ds + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function createExpense(desc, amount, category = 'Other', date = new Date().toISOString().slice(0,10), note = '') {
  return { id: generateId(), desc: String(desc).trim(), amount: Number(amount), category, date, note: String(note).trim(), createdAt: Date.now() };
}

/* ── HOF ── */
const filterByCat   = (arr, c) => c === 'all' ? arr : arr.filter(e => e.category === c);
const filterByMonth = (arr, m) => m === 'all' ? arr : arr.filter(e => getMonthKey(e.date) === m);
const totalAmt      = (arr) => arr.reduce((s, e) => s + safeAmt(e.amount), 0);
const groupByCat    = (arr) => arr.reduce((a, e) => { a[e.category] = (a[e.category] || 0) + safeAmt(e.amount); return a; }, {});
const groupByMonth  = (arr) => arr.reduce((a, e) => { const k = getMonthKey(e.date); a[k] = (a[k] || 0) + safeAmt(e.amount); return a; }, {});
const groupByDate   = (arr) => arr.reduce((a, e) => { a[e.date] = (a[e.date] || 0) + safeAmt(e.amount); return a; }, {});

const catPcts = (arr) => {
  const tot = totalAmt(arr);
  return Object.entries(groupByCat(arr))
    .map(([cat, amt]) => ({ cat, amt, pct: tot > 0 ? Math.round((amt / tot) * 100) : 0 }))
    .filter(i => i.amt > 0).sort((a, b) => b.amt - a.amt);
};

const sortExp = (arr, o) => {
  const c = [...arr];
  if (o === 'date-desc') return c.sort((a, b) => new Date(b.date) - new Date(a.date));
  if (o === 'date-asc')  return c.sort((a, b) => new Date(a.date) - new Date(b.date));
  if (o === 'amt-desc')  return c.sort((a, b) => b.amount - a.amount);
  if (o === 'amt-asc')   return c.sort((a, b) => a.amount - b.amount);
  return c;
};

const getUniqMonths = () => [...new Set(expenses.map(e => getMonthKey(e.date)).filter(Boolean))].sort().reverse();

/* ── PERSISTENCE ── */
const saveExpenses    = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses)); } catch(e){} };
const saveBudget      = () => { try { localStorage.setItem(BUDGET_KEY, JSON.stringify({ monthly: monthlyBudget })); localStorage.setItem(CAT_BUDGET_KEY, JSON.stringify(categoryBudgets)); } catch(e){} };
const saveSplit       = () => { try { localStorage.setItem(SPLIT_KEY, JSON.stringify(customSplit)); } catch(e){} };
const saveSidebarPref = () => { try { localStorage.setItem(SIDEBAR_KEY, JSON.stringify(sidebarCollapsed)); } catch(e){} };

function loadAll() {
  try { const r = localStorage.getItem(STORAGE_KEY); expenses = r ? JSON.parse(r) : []; } catch(e) { expenses = []; }
  try {
    const r = localStorage.getItem(BUDGET_KEY); const c = localStorage.getItem(CAT_BUDGET_KEY);
    monthlyBudget = r ? JSON.parse(r).monthly : 0;
    categoryBudgets = c ? JSON.parse(c) : {};
  } catch(e) { monthlyBudget = 0; categoryBudgets = {}; }
  try { const r = localStorage.getItem(SPLIT_KEY); if (r) customSplit = JSON.parse(r); } catch(e) {}
  try { const r = localStorage.getItem(SIDEBAR_KEY); if (r !== null) sidebarCollapsed = JSON.parse(r); } catch(e) {}
}

/* ── THEME ── */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
  const icon = theme === 'dark' ? '🌙' : '☀️';
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  ['themeToggleDesktop','themeToggleMobile'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.textContent = icon; el.setAttribute('aria-label', label); }
  });
}
const toggleTheme = () => applyTheme(isDark() ? 'light' : 'dark');
const loadTheme   = () => applyTheme(localStorage.getItem(THEME_KEY) || 'dark');

/* ── SIDEBAR COLLAPSE ── */
function applySidebarState() {
  const sb  = document.getElementById('sidebar');
  const btn = document.getElementById('sidebarToggle');
  sb.classList.toggle('collapsed', sidebarCollapsed);
  btn.setAttribute('aria-expanded', String(!sidebarCollapsed));
}

function toggleSidebar() {
  if (window.innerWidth <= 768) { openMobileMenu(); return; }
  sidebarCollapsed = !sidebarCollapsed;
  saveSidebarPref();
  applySidebarState();
}

/* ── BUDGET TRACKER (Closure) ── */
function makeBudgetTracker(limit) {
  let spent = 0;
  return {
    add: (a) => { spent += a; },
    getSpent: () => spent,
    getLeft: () => limit - spent,
    getPercent: () => limit > 0 ? Math.min((spent / limit) * 100, 100) : 0,
    isOver: () => spent > limit && limit > 0,
    reset: () => { spent = 0; },
    setLimit: (l) => { limit = l; },
  };
}
const budgetTracker = makeBudgetTracker(0);

function syncTracker() {
  budgetTracker.setLimit(monthlyBudget);
  budgetTracker.reset();
  const cm = getCurrentMonth();
  for (const e of expenses) { if (getMonthKey(e.date) === cm) budgetTracker.add(safeAmt(e.amount)); }
}

/* ── INSIGHTS ── */
function genInsights(arr) {
  const ins = [];
  if (!arr.length) return ins;
  const byCat   = catPcts(arr);
  const byMonth = groupByMonth(arr);
  const keys    = Object.keys(byMonth).sort();
  if (byCat.length) {
    const t = byCat[0];
    ins.push({ type: t.pct > 40 ? 'warn' : 'info', msg: `Top category: <strong>${t.cat}</strong> at ${t.pct}% (${fmt(t.amt)}).` });
  }
  const avg = keys.length ? totalAmt(arr) / keys.length : 0;
  for (const k of keys) {
    if (byMonth[k] > avg * 1.3) ins.push({ type: 'warn', msg: `<strong>${getMonthLbl(k)}</strong> was a high-spend month — ${fmt(byMonth[k])} vs avg ${fmt(avg)}.` });
  }
  if (arr.length >= 5) ins.push({ type: 'good', msg: `You've recorded <strong>${arr.length} expenses</strong>. Keep tracking!` });
  if (byCat.length) {
    const tips = { Food: 'Meal prep to cut food costs.', Travel: 'Try monthly passes.', Entertainment: 'Check student discounts!', Shopping: 'Use the 24-hour rule.' };
    ins.push({ type: 'info', msg: `💡 ${tips[byCat[0].cat] || 'Review spending weekly.'}` });
  }
  let maxK = '', maxV = 0;
  for (const k in byMonth) { if (byMonth[k] > maxV) { maxV = byMonth[k]; maxK = k; } }
  if (maxK) ins.push({ type: 'warn', msg: `Highest month: <strong>${getMonthLbl(maxK)}</strong> — ${fmt(maxV)}.` });
  return ins;
}

/* ── RENDER HELPERS ── */
function renderSidebar() {
  const el = document.getElementById('sidebarMonth');
  if (el) el.textContent = getMonthLbl(getCurrentMonth());
  const tot = document.getElementById('sidebarTotal');
  if (tot) tot.textContent = fmt(totalAmt(filterByMonth(expenses, getCurrentMonth())));
}

function renderExpRow(exp, showDel = true) {
  const m  = CATEGORIES[exp.category] || CATEGORIES.Other;
  const bg = isDark() ? m.darkBg : m.bg;
  const del = showDel ? `<button class="expense-row__del" data-id="${exp.id}" aria-label="Delete: ${esc(exp.desc)}">🗑</button>` : '';
  return `<div class="expense-row" id="row-${exp.id}" role="listitem">
    <div class="expense-row__icon" style="background:${bg};color:${m.color}" aria-hidden="true">${m.icon}</div>
    <div class="expense-row__info">
      <div class="expense-row__desc" title="${esc(exp.desc)}">${esc(exp.desc)}</div>
      <div class="expense-row__meta">${exp.category} · ${formatDate(exp.date)}${exp.note ? ` · ${esc(exp.note)}` : ''}</div>
    </div>
    <div class="expense-row__amt">${fmt(exp.amount)}</div>
    ${del}
  </div>`;
}

function attachDel(container) {
  container.querySelectorAll('.expense-row__del').forEach(btn => btn.addEventListener('click', () => deleteExpense(btn.dataset.id)));
}

function populateMonthSelect(el, currentVal) {
  const months = getUniqMonths();
  el.innerHTML = `<option value="all">${el.id === 'analysisMonth' ? 'All Time' : 'All Months'}</option>`;
  months.forEach(m => {
    const o = document.createElement('option');
    o.value = m; o.textContent = getMonthLbl(m);
    if (m === currentVal) o.selected = true;
    el.appendChild(o);
  });
}

/* ── DASHBOARD ── */
function renderDashboard() {
  const cm    = getCurrentMonth();
  const month = filterByMonth(expenses, cm);
  const total = totalAmt(month);
  const days  = Math.max(new Date().getDate(), 1);

  document.getElementById('dashGreeting').textContent = `${getGreeting()}, Student! 👋`;
  document.getElementById('dashMonth').textContent    = getMonthLbl(cm);
  document.getElementById('dashTotal').textContent    = fmt(total);
  document.getElementById('dashCount').textContent    = `${month.length} expense${month.length !== 1 ? 's' : ''}`;
  document.getElementById('dashAvg').textContent      = fmt(total / days);

  syncTracker();
  if (monthlyBudget > 0) {
    const left = budgetTracker.getLeft();
    document.getElementById('dashLeft').textContent       = fmt(Math.max(left, 0));
    document.getElementById('dashBudgetSub').textContent  = left < 0 ? `Over by ${fmt(Math.abs(left))}` : 'remaining this month';
  } else {
    document.getElementById('dashLeft').textContent       = '₹—';
    document.getElementById('dashBudgetSub').textContent  = 'Set a budget →';
  }

  const byCat = catPcts(month);
  if (byCat.length) {
    const m0 = CATEGORIES[byCat[0].cat] || CATEGORIES.Other;
    document.getElementById('dashTopCat').textContent = `${m0.icon} ${byCat[0].cat}`;
    document.getElementById('dashTopAmt').textContent = `${fmt(byCat[0].amt)} · ${byCat[0].pct}%`;
  } else {
    document.getElementById('dashTopCat').textContent = '—';
    document.getElementById('dashTopAmt').textContent = 'No data yet';
  }

  const ab = document.getElementById('alertBanner');
  if (monthlyBudget > 0 && budgetTracker.isOver()) {
    document.getElementById('alertMsg').textContent = `Budget exceeded! Over by ${fmt(total - monthlyBudget)}.`;
    ab.style.display = 'flex';
    document.getElementById('topbarBudgetBadge').style.display = 'inline';
  } else {
    ab.style.display = 'none';
    document.getElementById('topbarBudgetBadge').style.display = 'none';
  }

  const catBarsEl = document.getElementById('catBars');
  catBarsEl.innerHTML = byCat.length ? byCat.map(item => {
    const m = CATEGORIES[item.cat] || CATEGORIES.Other;
    return `<div class="cat-bar-row" role="listitem">
      <span class="cat-bar-label">${m.icon} ${item.cat}</span>
      <div class="cat-bar-track" role="progressbar" aria-label="${item.cat} ${item.pct}%" aria-valuenow="${item.pct}" aria-valuemin="0" aria-valuemax="100">
        <div class="cat-bar-fill" style="width:${item.pct}%;background:${m.color}"></div>
      </div>
      <span class="cat-bar-amt">${fmt(item.amt)}</span>
    </div>`;
  }).join('') : '<div class="empty-state">No expenses yet. Add your first one!</div>';

  const recent   = sortExp(month, 'date-desc').slice(0, 5);
  const recentEl = document.getElementById('recentList');
  recentEl.innerHTML = recent.length ? recent.map(e => renderExpRow(e, false)).join('') : '<div class="empty-state">No expenses recorded yet.</div>';
}

/* ── RECORDS ── */
function renderRecords() {
  populateMonthSelect(document.getElementById('filterMonth'), activeFilterMonth);
  let filtered = filterByCat(expenses, activeFilterCat);
  filtered = filterByMonth(filtered, activeFilterMonth);
  filtered = sortExp(filtered, activeSortOrder);
  const total = totalAmt(filtered);

  document.getElementById('recordsSummary').innerHTML =
    `<span class="records-tag">📋 ${filtered.length} record${filtered.length !== 1 ? 's' : ''}</span>
     <span class="records-tag">💰 ${fmt(total)}</span>`;

  const listEl = document.getElementById('recordsList');
  if (!filtered.length) { listEl.innerHTML = '<div class="empty-state">No expenses match your filters.</div>'; return; }
  listEl.innerHTML = filtered.map(e => renderExpRow(e, true)).join('');
  attachDel(listEl);
}

/* ── CALENDAR ── */
function renderCalendar() {
  const now = new Date();
  if (calYear  === undefined) calYear  = now.getFullYear();
  if (calMonth === undefined) calMonth = now.getMonth();

  const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  document.getElementById('calMonthLabel').textContent = `${MONTH_NAMES[calMonth]} ${calYear}`;

  const byDate        = groupByDate(expenses);
  const thisMonthExp  = filterByMonth(expenses, key);
  const firstDay      = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth   = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr      = now.toISOString().slice(0, 10);

  // Stats for heatmap thresholds
  const dateMap    = groupByDate(thisMonthExp);
  const dayAmounts = Object.values(dateMap);
  const maxDayAmt  = dayAmounts.length ? Math.max(...dayAmounts) : 0;

  // Per-day budget for % calc
  const dailyBudget = monthlyBudget > 0 ? monthlyBudget / daysInMonth : 0;

  let html = '';
  for (let i = 0; i < firstDay; i++) html += '<div class="cal-cell empty" aria-hidden="true"></div>';

  for (let d = 1; d <= daysInMonth; d++) {
    const ds  = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const amt = byDate[ds] || 0;

    let heatClass = '';
    let innerTag  = '';

    if (amt > 0) {
      // Heatmap based on share of the month's max day spend
      const ratio = maxDayAmt > 0 ? amt / maxDayAmt : 0;
      heatClass = ratio < 0.33 ? 'heat-low' : ratio < 0.66 ? 'heat-mid' : 'heat-high';

      if (monthlyBudget > 0 && dailyBudget > 0) {
        // Show budget % used that day
        const pct = Math.round((amt / dailyBudget) * 100);
        innerTag = `<span class="cal-pct-tag">${pct}%</span>`;
      } else {
        // Show raw amount if no budget set
        innerTag = `<span class="cal-day-amt">${fmt(amt)}</span>`;
      }
    }

    const classes = ['cal-cell', ds === todayStr ? 'today' : '', heatClass].filter(Boolean).join(' ');
    html += `<div class="${classes}" data-date="${ds}" tabindex="0" role="gridcell"
      aria-label="${formatDate(ds)}${amt > 0 ? ', ' + fmt(amt) : ''}">
      <span class="cal-day-num">${d}</span>
      ${innerTag}
    </div>`;
  }

  const grid = document.getElementById('calGrid');
  grid.innerHTML = html;
  grid.querySelectorAll('.cal-cell:not(.empty)').forEach(cell => {
    cell.addEventListener('click',   ()  => showCalDay(cell.dataset.date));
    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showCalDay(cell.dataset.date); }
    });
  });

  // Stats strip
  const total      = totalAmt(thisMonthExp);
  const activeDays = Object.keys(dateMap).length;
  const avgDay     = activeDays > 0 ? total / activeDays : 0;
  const peakDay    = activeDays > 0 ? Math.max(...Object.values(dateMap)) : 0;

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setVal('csTotal', fmt(total));
  setVal('csTxn',   thisMonthExp.length);
  setVal('csDays',  activeDays);
  setVal('csAvg',   activeDays ? fmt(avgDay) : '—');
  setVal('csPeak',  activeDays ? fmt(peakDay) : '—');

  // Budget usage bar
  const budgetRow = document.getElementById('calBudgetRow');
  if (monthlyBudget > 0) {
    const pct  = Math.min((total / monthlyBudget) * 100, 100);
    const fill = document.getElementById('calBudgetFill');
    fill.style.width = `${pct}%`;
    fill.className   = 'cal-budget-fill' + (pct >= 100 ? ' danger' : pct >= 75 ? ' warning' : '');
    setVal('calBudgetPct',   `${Math.round(pct)}%`);
    setVal('calBudgetSpent', `Spent: ${fmt(total)}`);
    setVal('calBudgetOf',    `of ${fmt(monthlyBudget)}`);
    budgetRow.style.display = 'block';
  } else {
    budgetRow.style.display = 'none';
  }

  document.getElementById('calDayDetail').style.display = 'none';
}

function showCalDay(dateStr) {
  document.querySelectorAll('.cal-cell.selected').forEach(c => c.classList.remove('selected'));
  const cell = document.querySelector(`.cal-cell[data-date="${dateStr}"]`);
  if (cell) cell.classList.add('selected');

  const dayExp = expenses.filter(e => e.date === dateStr).sort((a,b) => b.amount - a.amount);
  const detail = document.getElementById('calDayDetail');
  document.getElementById('calDayTitle').textContent = `Expenses on ${formatDate(dateStr)}`;

  // Update the tag
  const tag = document.getElementById('calDayTag');
  if (tag) tag.textContent = dayExp.length ? `💰 ${fmt(totalAmt(dayExp))} · ${dayExp.length} item${dayExp.length !== 1 ? 's' : ''}` : '';

  const listEl = document.getElementById('calDayList');
  if (!dayExp.length) {
    listEl.innerHTML = '<div class="empty-state">No expenses on this day.</div>';
  } else {
    listEl.innerHTML = dayExp.map(e => renderExpRow(e, true)).join('');
    attachDel(listEl);
  }
  detail.style.display = 'block';
  detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ── ANALYSIS ── */
function renderAnalysis() {
  const ms = document.getElementById('analysisMonth');
  populateMonthSelect(ms, ms.value);
  const arr   = filterByMonth(expenses, ms.value || 'all');
  const total = totalAmt(arr);

  document.getElementById('analysisStats').innerHTML = [
    { l: 'Total Spent', v: fmt(total) },
    { l: 'Expenses',    v: arr.length },
    { l: 'Avg/Expense', v: arr.length ? fmt(total / arr.length) : '₹0' },
    { l: 'Categories',  v: new Set(arr.map(e => e.category)).size },
  ].map(s => `<div class="analysis-stat"><div class="analysis-stat__val">${s.v}</div><div class="analysis-stat__label">${s.l}</div></div>`).join('');

  const byCat = catPcts(arr);
  const bEl   = document.getElementById('breakdownTable');
  bEl.innerHTML = byCat.length ? byCat.map((item, i) => {
    const m = CATEGORIES[item.cat] || CATEGORIES.Other;
    return `<div class="breakdown-row">
      <span class="breakdown-row__rank">#${i+1}</span>
      <span class="breakdown-row__cat">${m.icon} ${item.cat}</span>
      <span class="breakdown-row__pct">${item.pct}%</span>
      <span class="breakdown-row__amt">${fmt(item.amt)}</span>
    </div>`;
  }).join('') : '<div class="empty-state">Add expenses to see analysis.</div>';

  const entries = Object.entries(groupByMonth(expenses)).sort((a, b) => a[0].localeCompare(b[0]));
  const tEl = document.getElementById('trendChart');
  if (!entries.length) { tEl.innerHTML = '<div class="empty-state">Need at least 1 month of data.</div>'; }
  else {
    const maxAmt = Math.max(...entries.map(([,v]) => v));
    tEl.innerHTML = `<div class="trend-bars" role="img" aria-label="Spending trend">` +
      entries.map(([key, amt]) => {
        const h = maxAmt > 0 ? Math.max((amt / maxAmt) * 100, 4) : 4;
        return `<div class="trend-bar-col">
          <div class="trend-bar-amt">${fmt(amt)}</div>
          <div class="trend-bar-fill" style="height:${h}%" aria-hidden="true"></div>
          <div class="trend-bar-label">${MONTH_NAMES[parseInt(key.split('-')[1],10)-1]}</div>
        </div>`;
      }).join('') + '</div>';
  }

  const ins  = genInsights(arr);
  const iEl  = document.getElementById('insightsList');
  iEl.innerHTML = ins.length ? ins.map(i => `<div class="insight-item ${i.type === 'warn' ? 'warn' : i.type === 'good' ? 'good' : ''}">
    <span aria-hidden="true">${i.type === 'warn' ? '⚠️' : i.type === 'good' ? '✅' : '💡'}</span>
    <span>${i.msg}</span></div>`).join('') : '<div class="empty-state">Insights will appear as you log expenses.</div>';

  ms.onchange = renderAnalysis;
}

/* ── BUDGET ── */
function renderBudget() {
  const cm = getCurrentMonth();
  document.getElementById('budgetMonthLabel').textContent = getMonthLbl(cm);
  syncTracker();

  const progWrap = document.getElementById('budgetProgressWrap');
  const setForm  = document.getElementById('budgetSetForm');
  const cancelBtn = document.getElementById('cancelBudgetBtn');
  const amtEl    = document.getElementById('budgetAmount');

  if (monthlyBudget > 0) {
    amtEl.textContent        = fmt(monthlyBudget);
    progWrap.style.display   = 'block';
    setForm.style.display    = 'none';
    cancelBtn.style.display  = 'none';
    const pct  = budgetTracker.getPercent();
    const fill = document.getElementById('budgetFill');
    fill.style.width  = `${pct}%`;
    fill.className    = 'budget-progress-fill' + (pct >= 100 ? ' danger' : pct >= 75 ? ' warning' : '');
    const pb = document.getElementById('budgetProgressWrap').querySelector('[role=progressbar]');
    if (pb) pb.setAttribute('aria-valuenow', Math.round(pct));
    document.getElementById('budgetSpentLabel').textContent = `Spent: ${fmt(budgetTracker.getSpent())}`;
    document.getElementById('budgetLeftLabel').textContent  = `Left: ${fmt(Math.max(budgetTracker.getLeft(), 0))}`;
  } else {
    amtEl.textContent       = 'Not Set';
    progWrap.style.display  = 'none';
    setForm.style.display   = 'block';
  }

  const cmExp = filterByMonth(expenses, cm);
  const spent = groupByCat(cmExp);
  document.getElementById('catBudgets').innerHTML = Object.keys(CATEGORIES).map(cat => {
    const m = CATEGORIES[cat];
    const s = spent[cat] || 0;
    const l = categoryBudgets[cat] || '';
    return `<div class="cat-budget-row">
      <span class="cat-budget-row__icon" aria-hidden="true">${m.icon}</span>
      <span class="cat-budget-row__name">${cat}</span>
      <span class="cat-budget-row__spent">Spent: ${fmt(s)}</span>
      <label for="clim-${cat}" class="sr-only">Limit for ${cat}</label>
      <input class="cat-budget-row__input" id="clim-${cat}" type="number" placeholder="Limit ₹" value="${l}" data-cat="${cat}" min="0" inputmode="numeric"/>
    </div>`;
  }).join('');

  document.getElementById('catBudgets').querySelectorAll('.cat-budget-row__input').forEach(inp => {
    inp.addEventListener('change', () => {
      const v = parseFloat(inp.value);
      if (!isNaN(v) && v > 0) categoryBudgets[inp.dataset.cat] = v;
      else delete categoryBudgets[inp.dataset.cat];
      saveBudget();
    });
  });

  renderSplitSliders();
}

/* ── SPLIT SLIDERS ── */
function renderSplitSliders() {
  document.getElementById('splitNeeds').value = customSplit.needs;
  document.getElementById('splitWants').value = customSplit.wants;
  document.getElementById('splitSave').value  = customSplit.save;
  updateSplitDisplay();
}

function updateSplitDisplay() {
  const needs = parseInt(document.getElementById('splitNeeds').value, 10);
  const wants = parseInt(document.getElementById('splitWants').value, 10);
  const save  = parseInt(document.getElementById('splitSave').value,  10);
  const total = needs + wants + save;

  document.getElementById('splitNeedsVal').textContent = `${needs}%`;
  document.getElementById('splitWantsVal').textContent = `${wants}%`;
  document.getElementById('splitSaveVal').textContent  = `${save}%`;

  // Update the visual fill overlays
  const nf = document.getElementById('splitNeedsFill');
  const wf = document.getElementById('splitWantsFill');
  const sf = document.getElementById('splitSaveFill');
  if (nf) nf.style.width = `${needs}%`;
  if (wf) wf.style.width = `${wants}%`;
  if (sf) sf.style.width = `${save}%`;

  const badge = document.getElementById('splitTotalBadge');
  badge.textContent  = `${total}%`;
  badge.className    = total === 100 ? 'split-badge' : 'split-badge error';

  const warn = document.getElementById('splitWarning');
  const spanEl = document.getElementById('splitCurrentTotal');
  if (spanEl) spanEl.textContent = total;
  warn.style.display = total !== 100 ? 'block' : 'none';

  // ALWAYS render rule cards so they update live as user drags
  const budget = monthlyBudget || 0;
  document.getElementById('ruleCards').innerHTML = [
    { cls: 'needs', label: 'Needs',   desc: 'Food, Transport, Study',    pct: needs, amt: budget * (needs / 100) },
    { cls: 'wants', label: 'Wants',   desc: 'Entertainment, Shopping',   pct: wants, amt: budget * (wants / 100) },
    { cls: 'save',  label: 'Savings', desc: 'Emergency fund, Goals',     pct: save,  amt: budget * (save  / 100) },
  ].map(r => `<div class="rule-card rule-card--${r.cls}">
    <div class="rule-card__pct">${r.pct}%</div>
    <div class="rule-card__label">${r.label}</div>
    <div class="rule-card__desc">${r.desc}</div>
    ${budget > 0 ? `<div class="rule-card__budget">${fmt(r.amt)}</div>` : ''}
  </div>`).join('');

  if (total === 100) { customSplit = { needs, wants, save }; saveSplit(); }
}

/* ── ADD / DELETE ── */
function addExpense() {
  const desc   = document.getElementById('expDesc').value.trim();
  const amount = parseFloat(document.getElementById('expAmount').value);
  const date   = document.getElementById('expDate').value;
  const note   = document.getElementById('expNote').value.trim();
  const fb     = document.getElementById('formFeedback');
  const setErr = (msg) => { fb.textContent = msg; fb.className = 'form-feedback error'; fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };

  if (!desc)                    return setErr('Please enter a description.');
  if (isNaN(amount) || amount <= 0) return setErr('Please enter a valid amount.');
  if (!date)                    return setErr('Please select a date.');

  expenses.push(createExpense(desc, amount, selectedCategory, date, note));
  saveExpenses();
  fb.textContent = `"${esc(desc)}" saved! ✅`; fb.className = 'form-feedback success';

  setTimeout(() => {
    ['expDesc','expAmount','expNote'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('expDate').value = new Date().toISOString().slice(0, 10);
    fb.textContent = '';
    renderAll();
  }, 1200);
}

function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  expenses = expenses.filter(e => e.id !== id);
  saveExpenses();
  renderAll();
}

function clearAllExpenses() {
  if (!confirm('Clear ALL expenses? This cannot be undone.')) return;
  expenses = []; saveExpenses(); renderAll();
}

/* ── NAVIGATION ── */
function navigateTo(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => { b.classList.remove('active'); b.removeAttribute('aria-current'); });
  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) pageEl.classList.add('active');
  const btn = document.querySelector(`.nav-btn[data-page="${page}"]`);
  if (btn) { btn.classList.add('active'); btn.setAttribute('aria-current', 'page'); }

  switch (page) {
    case 'dashboard': renderDashboard(); break;
    case 'records':   renderRecords();   break;
    case 'calendar':  renderCalendar();  break;
    case 'analysis':  renderAnalysis();  break;
    case 'budget':    renderBudget();    break;
  }
  renderSidebar();
  closeMobileMenu();
  const main = document.getElementById('main-content');
  if (main && document.activeElement !== main) main.focus();
}

function renderAll() { navigateTo(currentPage); }

/* ── MOBILE MENU ── */
function openMobileMenu() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('drawerOverlay').classList.add('open');
  document.getElementById('drawerOverlay').removeAttribute('aria-hidden');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'true');
}
function closeMobileMenu() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('drawerOverlay').classList.remove('open');
  document.getElementById('drawerOverlay').setAttribute('aria-hidden', 'true');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'false');
}

/* ── INIT ── */
document.addEventListener('DOMContentLoaded', () => {
  loadAll();
  loadTheme();
  applySidebarState();

  document.getElementById('expDate').value = new Date().toISOString().slice(0, 10);

  // Sidebar toggle (logo click)
  document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);

  // Nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => navigateTo(btn.dataset.page)));
  document.querySelectorAll('.link-btn').forEach(btn => btn.addEventListener('click', () => navigateTo(btn.dataset.page)));

  // Theme
  document.getElementById('themeToggleDesktop').addEventListener('click', toggleTheme);
  document.getElementById('themeToggleMobile').addEventListener('click', toggleTheme);

  // Category picker
  document.getElementById('catPicker').addEventListener('click', (e) => {
    const btn = e.target.closest('.cat-btn');
    if (!btn) return;
    document.querySelectorAll('.cat-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
    btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
    selectedCategory = btn.dataset.cat;
  });

  // Add expense
  document.getElementById('addExpenseBtn').addEventListener('click', addExpense);
  document.getElementById('expDesc').addEventListener('keydown', (e) => { if (e.key === 'Enter') addExpense(); });
  document.getElementById('expAmount').addEventListener('keydown', (e) => { if (e.key === 'Enter') addExpense(); });

  // Clear form
  document.getElementById('clearForm').addEventListener('click', () => {
    ['expDesc','expAmount','expNote'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('expDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('formFeedback').textContent = '';
    selectedCategory = 'Food';
    document.querySelectorAll('.cat-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed','false'); });
    const food = document.querySelector('.cat-btn[data-cat="Food"]');
    food.classList.add('active'); food.setAttribute('aria-pressed','true');
  });

  // Records
  document.getElementById('filterCat').addEventListener('change', (e)  => { activeFilterCat   = e.target.value; renderRecords(); });
  document.getElementById('filterMonth').addEventListener('change', (e) => { activeFilterMonth  = e.target.value; renderRecords(); });
  document.getElementById('sortBy').addEventListener('change', (e)      => { activeSortOrder    = e.target.value; renderRecords(); });
  document.getElementById('clearAllBtn').addEventListener('click', clearAllExpenses);

  // Alert
  document.getElementById('alertClose').addEventListener('click', () => document.getElementById('alertBanner').style.display = 'none');

  // Calendar nav
  document.getElementById('calPrev').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
  document.getElementById('calNext').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });

  // Budget
  document.getElementById('saveBudgetBtn').addEventListener('click', () => {
    const v = parseFloat(document.getElementById('budgetInput').value);
    if (!isNaN(v) && v > 0) { monthlyBudget = v; saveBudget(); document.getElementById('budgetInput').value = ''; renderBudget(); renderSidebar(); }
    else { const inp = document.getElementById('budgetInput'); inp.focus(); inp.style.borderColor = 'var(--red)'; setTimeout(() => inp.style.borderColor = '', 1500); }
  });
  document.getElementById('editBudgetBtn').addEventListener('click', () => {
    document.getElementById('budgetSetForm').style.display = 'block';
    document.getElementById('budgetProgressWrap').style.display = 'none';
    document.getElementById('cancelBudgetBtn').style.display = 'inline-flex';
    document.getElementById('budgetInput').value = monthlyBudget || '';
    document.getElementById('budgetInput').focus();
  });
  document.getElementById('cancelBudgetBtn').addEventListener('click', renderBudget);

  // Split sliders
  ['splitNeeds','splitWants','splitSave'].forEach(id => document.getElementById(id).addEventListener('input', updateSplitDisplay));

  // Mobile menu
  document.getElementById('menuBtn').addEventListener('click', openMobileMenu);
  document.getElementById('drawerOverlay').addEventListener('click', closeMobileMenu);

  // Escape key
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMobileMenu(); });

  // Handle resize: show sidebar back if window grows
  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) closeMobileMenu();
  });

  navigateTo('dashboard');
});
