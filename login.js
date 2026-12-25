
let sb = null;
let authMode = 'login';

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
  document.getElementById('forgotBtn').style.display = mode === 'login' ? 'inline-block' : 'none';
  document.getElementById('submitBtn').textContent = mode === 'login' ? 'Войти в аккаунт →' : 'Создать аккаунт →';
  document.getElementById('passInput').setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
  showMsg('', '');
}

function togglePass() {
  const inp = document.getElementById('passInput');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function showMsg(text, type) {
  const el = document.getElementById('statusMsg');
  el.textContent = text;
  el.className = 'status-msg' + (type ? ' ' + type : '');
}

async function initLoginPage() {
  const cfg = window.CONFIG || {};
  if (!window.supabase) {
    setTimeout(initLoginPage, 150);
    return;
  }
  if (!cfg.url || !cfg.key) {
    showMsg('Не найден config.js с ключами Supabase. Доступен только демо-режим.', 'err');
    return;
  }

  sb = window.supabase.createClient(cfg.url, cfg.key);
  const { data } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    window.location.href = './index.html';
  }
}

async function submitAuth(e) {
  e.preventDefault();
  if (!sb) {
    showMsg('База данных не подключена (проверьте config.js).', 'err');
    return;
  }

  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passInput').value;
  const btn = document.getElementById('submitBtn');

  btn.disabled = true;
  showMsg('', '');

  if (authMode === 'login') {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    if (error) {
      showMsg('Ошибка входа: ' + error.message, 'err');
      return;
    }
    sessionStorage.removeItem('ice_demo_guest');
    window.location.href = './index.html';
  } else {
    const { data, error } = await sb.auth.signUp({ email, password });
    btn.disabled = false;
    if (error) {
      showMsg('Ошибка регистрации: ' + error.message, 'err');
      return;
    }
    if (data && data.session) {
      sessionStorage.removeItem('ice_demo_guest');
      window.location.href = './index.html';
    } else {
      showMsg('Аккаунт создан! Проверьте почту для подтверждения или переключитесь на «Вход».', 'ok');
      setAuthMode('login');
    }
  }
}

async function resetPassword() {
  if (!sb) return;
  const email = document.getElementById('emailInput').value.trim();
  if (!email) {
    showMsg('Введите ваш Email выше, чтобы получить ссылку для сброса пароля.', 'err');
    return;
  }
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/login.html'
  });
  if (error) {
    showMsg(error.message, 'err');
  } else {
    showMsg('Ссылка для сброса пароля отправлена на ' + email, 'ok');
  }
}

function openDemoMode() {
  sessionStorage.setItem('ice_demo_guest', '1');
  window.location.href = './index.html';
}

initLoginPage();
