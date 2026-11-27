// Облако: вход по одному PIN и синхронизация состояния в Supabase.
// Под капотом — вход через служебную почту-заглушку; PIN на сервере хранится хешем.
// Без внешних библиотек — только fetch и REST API Supabase.
(function () {
  'use strict';
  const URL = 'https://pdtuivcivssfgyhbyucb.supabase.co';
  const KEY = 'sb_publishable_1P5cXNPxxZDaeaIw4QXPkg_aY-PRuYf';
  // Служебная почта-заглушка. Секретом не является: нужна, чтобы Supabase Auth работал.
  const OWNER_EMAIL = 'owner@planner.local';
  // Префикс доводит PIN до длины, которую принимает Supabase Auth.
  // В Dashboard при создании пользователя задайте пароль planner-XXXX (с этим префиксом).
  const PIN_PREFIX = 'planner-';
  const SKEY = 'planner-cloud-session';
  let session = null, applyRemote = null, pushTimer = null, wiring = false;

  const $ = id => document.getElementById(id);
  function readJSON(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function jwt(token){
    try { const p=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'); return JSON.parse(atob(p)); }
    catch(e){ return {}; }
  }
  function loadSession(){ const s=readJSON(SKEY); if(s && s.access_token) session=s; return session; }
  function saveSession(s){ session=s; if(s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); }
  function authHeaders(){ return { apikey: KEY, 'Content-Type': 'application/json' }; }
  async function authedHeaders(){
    await ensureFresh();
    return { apikey: KEY, 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token };
  }
  async function ensureFresh(){
    if(!session) return null;
    const exp = (jwt(session.access_token).exp || 0) * 1000;
    if(exp && Date.now() < exp - 60000) return session;
    if(!session.refresh_token) return session;
    try {
      const r = await fetch(URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if(!r.ok) throw 0;
      const d = await r.json();
      saveSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
    } catch (e) { /* оставляем как есть, следующий запрос вернёт 401 */ }
    return session;
  }
  function currentUserId(){ return session && session.user ? session.user.id : (session ? jwt(session.access_token).sub : null); }

  // Понятные сообщения вместо голых кодов ошибок Supabase.
  function explainAuthError(status, d){
    const code = String((d && (d.error_code || d.error_description || d.msg || d.error)) || '');
    if(/email_provider_disabled/i.test(code)) return 'В проекте Supabase выключен вход по Email. Включите: Dashboard → Authentication → Providers → Email (Save), затем повторите вход.';
    if(/email_not_confirmed/i.test(code)) return 'Почта пользователя не подтверждена. Dashboard → Authentication → Users → owner@planner.local → включите Auto Confirm User.';
    if(status === 400 || status === 401 || /invalid/i.test(code)) return 'Неверный PIN-код. Проверьте, что пользователь owner@planner.local создан с паролем planner-XXXX (где XXXX — ваш PIN).';
    return 'Не удалось войти (' + status + ').' + (code ? ' Ответ сервера: ' + code : '');
  }
  function explainRestError(status, body){
    const code = String((body && (body.code || body.message)) || '');
    if(status === 404) return 'Таблица planner_state не найдена. Выполните supabase/sync.sql в SQL Editor Supabase.';
    if(/42501/.test(code) || /permission denied/i.test(code)) return 'Нет прав на таблицу planner_state. Выполните supabase/sync.sql (он выдаёт grant для authenticated).';
    if(status === 401) return 'Сессия истекла — войдите заново.';
    return 'Ошибка сервера ' + status + (code ? ': ' + code : '');
  }

  // --- Синхронизация состояния ---
  async function pull(){
    if(!session) return null;
    const uid = currentUserId(); if(!uid) return null;
    const r = await fetch(URL + '/rest/v1/planner_state?select=data,updated_at&user_id=eq.' + uid, { headers: await authedHeaders() });
    if(r.status === 401){
      const b = await r.json().catch(() => ({}));
      if(b && b.code === '42501') throw Error(explainRestError(401, b));
      signOut(); return null;
    }
    if(!r.ok){ const b = await r.json().catch(() => ({})); throw Error(explainRestError(r.status, b)); }
    const rows = await r.json();
    return rows && rows[0] ? rows[0] : null;
  }
  async function push(data){
    if(!session) return;
    const uid = currentUserId(); if(!uid) return;
    const body = [{ user_id: uid, data: data, updated_at: new Date().toISOString() }];
    const h = await authedHeaders();
    h.Prefer = 'resolution=merge-duplicates,return=minimal';
    const r = await fetch(URL + '/rest/v1/planner_state', { method: 'POST', headers: h, body: JSON.stringify(body) });
    if(r.status === 401){
      const b = await r.json().catch(() => ({}));
      if(b && b.code === '42501'){ setStatus(explainRestError(401, b), 'err'); return; }
      signOut(); return;
    }
    if(!r.ok){ const b = await r.json().catch(() => ({})); setStatus(explainRestError(r.status, b), 'err'); return; }
    setStatus('Синхронизировано ✓');
  }

  // --- Вход по PIN ---
  async function signIn(pin){
    const password = PIN_PREFIX + pin;
    let r, d;
    try {
      r = await fetch(URL + '/auth/v1/token?grant_type=password', {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ email: OWNER_EMAIL, password })
      });
      d = await r.json().catch(() => ({}));
    } catch (e) {
      throw Error('Нет связи с облаком. Проверьте интернет.');
    }
    if(!r.ok){ throw Error(explainAuthError(r.status, d)); }
    saveSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
    await afterAuth();
  }
  async function signOut(){
    try { if(session) await fetch(URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token } }); } catch (e) {}
    saveSession(null);
    updateUI();
    setStatus('Вы вышли. Данные остаются в этом браузере.', 'off');
  }

  async function afterAuth(){
    updateUI();
    try {
      const remote = await pull();
      if(remote && remote.data && Object.keys(remote.data).length){
        if(applyRemote) applyRemote(remote.data);
        setStatus('Данные загружены из облака ✓');
      } else {
        setStatus('Облако пустое — отправляем данные из браузера…');
        if(applyRemote) applyRemote(null); // чтобы app отдал текущее состояние через push
      }
    } catch (e) { setStatus('Не удалось связаться с облаком: ' + e.message, 'off'); }
  }

  function updateUI(){
    const on = !!session;
    const btn = $('auth-button'), form = $('auth-form'), logged = $('auth-logged');
    if(btn){ btn.textContent = on ? '☁ Синхронизировано' : '☁ Войти'; btn.classList.toggle('primary', !on); }
    if(btn) btn.title = on ? 'Синхронизировано с облаком' : 'Войти по PIN, чтобы синхронизировать с облаком';
    if(form) form.hidden = on;
    if(logged) logged.hidden = !on;
  }
  function setStatus(text, cls){
    const el = $('cloud-status'); if(!el) return;
    el.textContent = text;
    el.dataset.state = cls || (text.indexOf('Ошиб')>=0 ? 'err' : 'ok');
  }

  function wire(){
    if(wiring) return; wiring = true;
    const btn = $('auth-button');
    if(btn) btn.onclick = () => { const d = $('auth-dialog'); if(d) d.showModal(); updateUI(); };
    const close = $('close-auth'); if(close) close.onclick = () => $('auth-dialog').close();
    const pinEl = $('auth-pin'), signin = $('do-signin'), errEl = $('auth-error'), msgEl = $('auth-message');
    const run = async () => {
      const pin = pinEl ? (pinEl.value || '').trim() : '';
      if(errEl) errEl.hidden = true;
      if(msgEl) msgEl.hidden = true;
      if(!pin){ if(errEl){ errEl.textContent = 'Введите PIN-код.'; errEl.hidden = false; } return; }
      try {
        if(signin) signin.disabled = true;
        if(msgEl){ msgEl.textContent = 'Связываемся с облаком…'; msgEl.hidden = false; }
        await signIn(pin);
        if(pinEl) pinEl.value = '';
        const d = $('auth-dialog'); if(d) d.close();
      } catch (e) {
        if(errEl){ errEl.textContent = e.message; errEl.hidden = false; }
        if(msgEl) msgEl.hidden = true;
      } finally { if(signin) signin.disabled = false; }
    };
    if(signin) signin.onclick = run;
    if(pinEl) pinEl.addEventListener('keydown', ev => { if(ev.key === 'Enter'){ ev.preventDefault(); run(); } });
    const out = $('do-signout');
    if(out) out.onclick = async () => { await signOut(); const d = $('auth-dialog'); if(d) d.close(); };
    updateUI();
  }

  window.PlannerCloud = {
    init(opts){
      applyRemote = opts && opts.applyRemote;
      loadSession();
      wire();
      if(session){ updateUI(); afterAuth(); }
      else { updateUI(); setStatus('Данные хранятся в этом браузере. Войдите по PIN, чтобы синхронизировать.', 'off'); }
    },
    push(state){ // вызывается при каждом изменении
      if(!session) return;
      setStatus('Сохраняем в облако…');
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => { push(state).catch(e => setStatus('Ошибка: ' + e.message, 'err')); }, 1200);
    },
    pull
  };
})();