'use strict';
const TFS = ['Вход', 'Выход', 'D1', 'H4', 'H1', 'M15', 'M5', 'M1', 'Другое'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const pct = v => (v > 0 ? '+' : '') + v.toFixed(2) + '%';
const cls = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
let db, user = null, trades = [], started = false;

if (!window.CONFIG || !CONFIG.url || CONFIG.url.startsWith('ВАШ')) {
  document.body.innerHTML = '<p class="pad">Заполните config.js (см. README.md).</p>';
} else {
  db = supabase.createClient(CONFIG.url, CONFIG.key);
  db.auth.onAuthStateChange((_e, s) => {
    const u = s?.user || null;
    if (started && (u?.id || null) === (user?.id || null)) return;
    started = true; user = u; start();
  });
  window.onhashchange = route;
}

async function start() {
  $('#tabs').hidden = !user;
  if (!user) return authView();
  $('#app').innerHTML = '<p class="mute pad">Загрузка…</p>';
  const { data, error } = await db.from('trades').select('*').order('date', { ascending: false }).order('created_at', { ascending: false });
  if (error) { $('#app').innerHTML = `<p class="pad down">Ошибка загрузки: ${esc(error.message)}. Проверьте, что schema.sql выполнен.</p>`; return; }
  trades = data; route();
}

function authView() {
  $('#app').innerHTML = `<h1>❄ ICE CLUB Journal</h1><div class="card"><label>Почта<input id="em" type="email" autocomplete="email"></label><label>Пароль (от 6 символов)<input id="pw" type="password" autocomplete="current-password"></label><p class="err" id="er"></p><div class="two"><button class="main" id="in" style="width:100%">Войти</button><button id="up" style="width:100%">Регистрация</button></div></div>`;
  const go = async mode => {
    $('#er').textContent = '';
    const cred = { email: $('#em').value.trim(), password: $('#pw').value };
    const { data, error } = mode === 'in' ? await db.auth.signInWithPassword(cred) : await db.auth.signUp(cred);
    if (error) $('#er').textContent = error.message;
    else if (mode === 'up' && !data.session) $('#er').textContent = 'Проверьте почту: нужно подтвердить адрес, потом войдите.';
  };
  $('#in').onclick = () => go('in'); $('#up').onclick = () => go('up');
}

function stats(a) {
  const w = a.filter(t => t.ret > 0), l = a.filter(t => t.ret < 0);
  const gw = w.reduce((s, t) => s + +t.ret, 0), gl = -l.reduce((s, t) => s + +t.ret, 0);
  return { n: a.length, net: a.reduce((s, t) => s + +t.ret, 0), wr: a.length ? Math.round(w.length / a.length * 100) : null, pf: gl ? (gw / gl).toFixed(2) : gw ? '∞' : 'N/A' };
}

function rows(a) {
  return a.length ? a.map(t => `<div class="row" data-id="${t.id}"><div class="n"><b>${esc(t.pair)}</b> <small>${esc([t.dir, t.account, t.setup].filter(Boolean).join(' · '))}</small></div><span class="tag ${cls(+t.ret)}">${pct(+t.ret)}</span><small>${esc(t.date)}</small></div>`).join('') : '<p class="mute">Сделок пока нет.</p>';
}

function route() {
  if (!user) return;
  const page = location.hash.slice(1) || 'home';
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.hash === '#' + page));
  const s = stats(trades);
  if (page === 'home') {
    let c = 0; const pts = [0, ...[...trades].reverse().map(t => (c += +t.ret))];
    const min = Math.min(...pts), rg = Math.max(...pts) - min || 1;
    const xy = pts.map((v, i) => `${i * 300 / Math.max(pts.length - 1, 1)},${140 - (v - min) / rg * 130}`).join(' ');
    $('#app').innerHTML = `<h1>Главная</h1><div class="grid"><div class="card"><div class="k">NET P&amp;L</div><div class="v ${cls(s.net)}">${s.n ? pct(s.net) : 'N/A'}</div></div><div class="card"><div class="k">WIN RATE</div><div class="v">${s.wr === null ? 'N/A' : s.wr + '%'}</div></div><div class="card"><div class="k">PROFIT FACTOR</div><div class="v">${s.pf}</div></div><div class="card"><div class="k">СДЕЛОК</div><div class="v">${s.n}</div></div></div><h2>Накопленный результат</h2><div class="card"><svg class="curve" viewBox="0 0 300 150" preserveAspectRatio="none"><polyline points="${xy}" fill="none" stroke="var(--up)" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg></div><h2>Последние сделки</h2><div class="card" id="list">${rows(trades.slice(0, 5))}</div><button class="main" id="add">+ Сделка</button>`;
  } else if (page === 'journal') {
    $('#app').innerHTML = `<h1>Сделки</h1><button class="main" id="add">+ Сделка</button><div class="card" id="list" style="margin-top:12px">${rows(trades)}</div>`;
  } else {
    $('#app').innerHTML = `<h1>Ещё</h1><div class="card"><div class="k">ВЫ ВОШЛИ КАК</div><p>${esc(user.email)}</p><button id="out">Выйти</button></div><h2>Перенос из старого журнала</h2><div class="card"><p class="mute">В старом журнале: ⚙ → скопируйте текст резервной копии и вставьте сюда. Повторный перенос не создаёт дубликатов.</p><textarea id="bk" rows="5"></textarea><p class="err" id="er"></p><button class="main" id="imp">Перенести сделки</button></div>`;
    $('#out').onclick = () => db.auth.signOut();
    $('#imp').onclick = importBackup;
  }
  $('#add')?.addEventListener('click', () => openTrade());
  $('#list')?.addEventListener('click', e => { const r = e.target.closest('.row'); if (r) openTrade(r.dataset.id); });
}

async function importBackup() {
  const er = $('#er'); er.textContent = '';
  let d; try { d = JSON.parse($('#bk').value); } catch (e) { er.textContent = 'Это не похоже на копию журнала.'; return; }
  const src = Array.isArray(d.trades) ? d.trades : [];
  const out = src.map(t => {
    const ret = num(t.ret);
    if (ret === null || !/^\d{4}-\d\d-\d\d$/.test(t.date || '')) return null;
    return { user_id: user.id, legacy_id: String(t.id), date: t.date, pair: t.pair || '—', dir: ({ Buy: 'Long', Sell: 'Short' })[t.dir] || t.dir || null, risk: num(t.risk), rr: num(t.rr), outcome: t.outcome || null, ret, session: t.session || null, setup: t.setup || null, account: t.account || null, note: t.note || null };
  }).filter(Boolean);
  for (let i = 0; i < out.length; i += 200) {
    const { error } = await db.from('trades').upsert(out.slice(i, i + 200), { onConflict: 'user_id,legacy_id' });
    if (error) { er.textContent = 'Ошибка: ' + error.message; return; }
  }
  er.className = 'err up'; er.textContent = `Перенесено сделок: ${out.length}. Пропущено: ${src.length - out.length}.`;
  const r = await db.from('trades').select('*').order('date', { ascending: false }); if (r.data) trades = r.data;
}

async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = b.width * k; c.height = b.height * k;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
}

async function openTrade(id) {
  const t = trades.find(x => x.id === id);
  const v = t || { date: new Date().toLocaleDateString('sv'), pair: trades[0]?.pair || 'XAUUSD', risk: trades[0]?.risk ?? '' };
  let pics = [], removed = [];
  if (t?.photos?.length) {
    const { data } = await db.storage.from('shots').createSignedUrls(t.photos.map(p => p.path), 3600);
    pics = t.photos.map((p, i) => ({ ...p, url: data?.[i]?.signedUrl }));
  }
  const dlg = $('#dlg');
  const sel = (n, opts, cur) => `<select name="${n}">${opts.map(o => `<option${o === (cur ?? '') ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
  dlg.innerHTML = `<h1>${t ? 'Сделка' : 'Новая сделка'}</h1><form>
  <div class="two"><div><label>Дата</label><input type="date" name="date" value="${esc(v.date)}" required></div><div><label>Инструмент</label><input name="pair" value="${esc(v.pair)}" required></div></div>
  <label>Позиция</label>${sel('dir', ['', 'Long', 'Short'], v.dir)}
  <div class="two"><div><label>Риск, %</label><input name="risk" type="number" step="any" inputmode="decimal" value="${esc(v.risk)}"></div><div><label>RR</label><input name="rr" type="number" step="any" inputmode="decimal" value="${esc(v.rr)}"></div></div>
  <label>Исход</label><div class="chips" id="oc">${['Прибыль', 'Убыток', 'Б/у'].map(o => `<button type="button" data-o="${o}">${o}</button>`).join('')}</div><input type="hidden" name="outcome" value="${esc(v.outcome)}">
  <label>Результат, % (считается сам, можно поправить)</label><input name="ret" type="number" step="any" inputmode="decimal" value="${esc(v.ret)}" required>
  <div class="two"><div><label>Сессия</label>${sel('session', ['', 'Asia', 'London', 'New York'], v.session)}</div><div><label>Счёт</label><input name="account" value="${esc(v.account)}"></div></div>
  <label>Сетап</label><input name="setup" value="${esc(v.setup)}"><label>Заметка</label><textarea name="note" rows="3">${esc(v.note)}</textarea>
  <h2>Скриншоты</h2><div class="tfs">${TFS.map(f => `<label class="tf"><b>${f}</b><input type="file" accept="image/*" multiple data-tf="${f}">+</label>`).join('')}</div><div id="shots"></div>
  <p class="err" id="fe"></p><div class="two"><button type="button" id="cx" style="width:100%">Отмена</button><button class="main" style="width:100%">Сохранить</button></div>${t ? '<p><button type="button" id="rm" class="down">Удалить сделку</button></p>' : ''}</form>`;
  const f = dlg.querySelector('form');
  const paint = () => {
    const o = f.outcome.value;
    dlg.querySelectorAll('#oc button').forEach(b => b.classList.toggle('on', b.dataset.o === o));
    dlg.querySelector('#shots').innerHTML = TFS.map(tf => pics.map((p, i) => [p, i]).filter(([p]) => p.tf === tf).map(([p, i]) => `<div class="shot"><b class="mute">${tf}</b><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="${tf}"></a><button type="button" data-rm="${i}">✕</button></div>`).join('')).join('');
  };
  const calc = () => {
    const r = num(f.risk.value), k = num(f.rr.value), o = f.outcome.value;
    if (o === 'Б/у') f.ret.value = 0; else if (r && (o === 'Убыток')) f.ret.value = -r; else if (r && k && o === 'Прибыль') f.ret.value = +(r * k).toFixed(2);
  };
  dlg.querySelector('#oc').onclick = e => { const o = e.target.dataset.o; if (o) { f.outcome.value = o; calc(); paint(); } };
  f.risk.oninput = f.rr.oninput = () => { calc(); };
  dlg.querySelector('.tfs').onchange = async e => {
    const tf = e.target.dataset.tf; if (!tf) return;
    for (const file of e.target.files) { const blob = await shrink(file); pics.push({ tf, blob, url: URL.createObjectURL(blob) }); }
    e.target.value = ''; paint();
  };
  dlg.querySelector('#shots').onclick = e => { const i = e.target.dataset.rm; if (i === undefined) return; const [p] = pics.splice(+i, 1); if (p.path) removed.push(p.path); paint(); };
  $('#cx').onclick = () => dlg.close();
  if (t) $('#rm').onclick = async e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Точно удалить?'; return; }
    const paths = (t.photos || []).map(p => p.path); if (paths.length) await db.storage.from('shots').remove(paths);
    const { error } = await db.from('trades').delete().eq('id', t.id);
    if (error) { $('#fe').textContent = error.message; return; }
    trades = trades.filter(x => x.id !== t.id); dlg.close(); route();
  };
  f.onsubmit = async e => {
    e.preventDefault(); $('#fe').textContent = '';
    const btn = f.querySelector('.main'); btn.disabled = true; btn.textContent = 'Сохраняю…';
    try {
      const tid = t?.id || crypto.randomUUID(), keep = [];
      for (const p of pics) {
        if (p.blob) {
          const path = `${user.id}/${tid}/${crypto.randomUUID()}.jpg`;
          const { error } = await db.storage.from('shots').upload(path, p.blob, { contentType: 'image/jpeg' });
          if (error) throw error; keep.push({ path, tf: p.tf });
        } else keep.push({ path: p.path, tf: p.tf });
      }
      const row = { id: tid, user_id: user.id, date: f.date.value, pair: f.pair.value.trim(), dir: f.dir.value || null, risk: num(f.risk.value), rr: num(f.rr.value), outcome: f.outcome.value || null, ret: num(f.ret.value), session: f.session.value || null, setup: f.setup.value || null, account: f.account.value || null, note: f.note.value || null, photos: keep };
      const { data, error } = await db.from('trades').upsert(row).select().single();
      if (error) throw error;
      if (removed.length) await db.storage.from('shots').remove(removed);
      trades = [data, ...trades.filter(x => x.id !== tid)].sort((a, b) => b.date.localeCompare(a.date));
      dlg.close(); route();
    } catch (err) { $('#fe').textContent = 'Ошибка: ' + (err.message || err); btn.disabled = false; btn.textContent = 'Сохранить'; }
  };
  paint(); dlg.showModal();
}
