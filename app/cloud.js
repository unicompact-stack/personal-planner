// Облако: вход по e-mail/паролю и синхронизация всего состояния в Supabase.
// Без внешних библиотек — только fetch и REST API Supabase.
(function () {
  'use strict';
  const URL = 'https://pdtuivcivssfgyhbyucb.supabase.co';
  const KEY = 'sb_publishable_1P5cXNPxxZDaeaIw4QXPkg_aY-PRuYf';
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

  // --- Синхронизация состояния ---
  async function pull(){
    if(!session) return null;
    const uid = currentUserId(); if(!uid) return null;
    const r = await fetch(URL + '/rest/v1/planner_state?select=data,updated_at&user_id=eq.' + uid, { headers: await authedHeaders() });
    if(r.status === 401){ signOut(); return null; }
    if(!r.ok) throw Error('pull ' + r.status);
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
    if(r.status === 401){ signOut(); return; }
    setStatus(r.ok ? 'Синхронизировано ✓' : 'Ошибка синхронизации ' + r.status);
  }

  // --- Вход / регистрация ---
  async function authenticate(grant, email, password){
    if(grant === 'signup'){
      const r = await fetch(URL + '/auth/v1/signup', { method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ email, password }) });
      const d = await r.json().catch(() => ({}));
      if(!r.ok) throw Error(d.msg || d.error_description || d.message || 'Ошибка регистрации (' + r.status + ')');
      if(!d.access_token) throw Error('Аккаунт создан. Проверьте почту для подтверждения, затем войдите.');
      saveSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
    } else {
      const r = await fetch(URL + '/auth/v1/token?grant_type=password', { method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ email, password }) });
      const d = await r.json().catch(() => ({}));
      if(!r.ok) throw Error(d.error_description || d.msg || d.message || 'Неверный e-mail или пароль');
      saveSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
    }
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
    const email = session && session.user ? session.user.email : '';
    const badge = $('cloud-badge'), btn = $('auth-button'), form = $('auth-form'), logged = $('auth-logged');
    if(badge) badge.textContent = on ? ('☁ ' + (email || 'вход выполнен')) : '☁ Войти';
    if(btn){ btn.textContent = on ? ('☁ ' + (email || 'Вход выполнен')) : '☁ Войти'; btn.classList.toggle('primary', !on); }
    if(btn) btn.title = on ? 'Синхронизировано с облаком' : 'Войти, чтобы синхронизировать с облаком';
    if(form) form.hidden = on;
    if(logged) logged.hidden = !on;
    if(logged && email) $('auth-email-label').textContent = email;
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
    const signin = $('do-signin'), signup = $('do-signup');
    const emailEl = $('auth-email'), passEl = $('auth-password'), errEl = $('auth-error'), msgEl = $('auth-message');
    const run = async (grant) => {
      const email = (emailEl.value || '').trim(), password = passEl.value || '';
      errEl.hidden = true; msgEl.hidden = true;
      if(!email || !password){ errEl.textContent = 'Введите e-mail и пароль (не короче 6 символов).'; errEl.hidden = false; return; }
      if(passEl && password.length < 6){ errEl.textContent = 'Пароль должен быть не короче 6 символов.'; errEl.hidden = false; return; }
      try {
        if(signin) signin.disabled = true; if(signup) signup.disabled = true;
        msgEl.textContent = 'Связываемся с облаком…'; msgEl.hidden = false;
        await authenticate(grant, email, password);
        $('auth-dialog').close();
      } catch (e) {
        errEl.textContent = e.message; errEl.hidden = false; msgEl.hidden = true;
      } finally { if(signin) signin.disabled = false; if(signup) signup.disabled = false; }
    };
    if(signin) signin.onclick = () => run('signin');
    if(signup) signup.onclick = () => run('signup');
    const out = $('do-signout'); if(out) out.onclick = () => { signOut(); $('auth-dialog').close(); };
    updateUI();
  }

  window.PlannerCloud = {
    init(opts){
      applyRemote = opts && opts.applyRemote;
      loadSession();
      wire();
      if(session) { updateUI(); afterAuth(); } else { updateUI(); setStatus('Данные хранятся в этом браузере. Войдите, чтобы синхронизировать.', 'off'); }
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