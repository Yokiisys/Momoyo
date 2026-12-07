/* =====================================================================
   MOMOYO shared UI helpers: toast, page transitions, scroll reveal,
   ripple, the log-in / sign-up pop-up, confirm dialog, image helpers.
   ===================================================================== */
(function (w, d) {
  'use strict';
  var DB = w.MomoyoDB, Auth = w.MomoyoAuth;

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var peso = function (n) { return '₱' + Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 }); };
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  var PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="100%" height="100%" fill="#ffd3e2"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#7a2346" font-family="Trebuchet MS,sans-serif" font-weight="800" font-size="22">MOMOYO</text></svg>');
  /* any <img> that fails to load gets a pink placeholder instead of a broken icon */
  d.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.src !== PLACEHOLDER && !t.dataset.logo) t.src = PLACEHOLDER; }, true);

  /* ---------- toast ---------- */
  var tt;
  function toast(msg) {
    var t = $('#toast');
    if (!t) { t = d.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); d.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 2800);
  }

  /* ---------- page-to-page transition ---------- */
  function go(url) {
    d.body.classList.add('leaving');
    setTimeout(function () { location.href = url; }, 200);
  }
  w.addEventListener('pageshow', function (e) { if (e.persisted) d.body.classList.remove('leaving'); });

  /* ---------- scroll reveal ---------- */
  var io;
  function reveal(root) {
    var els = $$('.reveal:not(.in)', root);
    if (!('IntersectionObserver' in w)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    io = io || new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { threshold: .12, rootMargin: '0px 0px -30px 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- ripple on every .btn ---------- */
  d.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn');
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), sp = d.createElement('span');
    sp.className = 'ripple'; sp.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
    b.appendChild(sp); setTimeout(function () { sp.remove(); }, 650);
  });

  /* ---------- number count-up ---------- */
  function countUp(el, to, fmt) {
    fmt = fmt || function (n) { return Math.round(n).toLocaleString('en-US'); };
    var from = parseFloat(el.dataset.v || '0') || 0; el.dataset.v = to;
    if (from === to || matchMedia('(prefers-reduced-motion:reduce)').matches) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 650;
    (function step(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- relative time ---------- */
  function ago(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' hr ago';
    if (s < 604800) return Math.round(s / 86400) + ' d ago';
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  /* ---------- brand (logo, name, social links come from Admin → Settings) ---------- */
  function applyBrand() {
    var s = DB.settings();
    $$('img[data-logo]').forEach(function (i) { i.src = s.logo; i.onerror = function () { i.style.display = 'none'; }; });
    $$('[data-brand]').forEach(function (e) { e.textContent = s.name; });
    $$('[data-tagline]').forEach(function (e) { e.textContent = s.tagline; });
    $$('[data-social]').forEach(function (a) { var u = s.social[a.dataset.social]; a.href = u || '#'; a.target = '_blank'; a.rel = 'noopener'; a.hidden = !u; });
    $$('[data-s]').forEach(function (e) {
      var k = e.dataset.s, v = s[k];
      if (k === 'hours') v = fmtTime(s.open) + ' – ' + fmtTime(s.close);
      e.textContent = v;
    });
    return s;
  }
  function fmtTime(hhmm) {
    var p = String(hhmm || '00:00').split(':'), h = +p[0], m = p[1] || '00';
    return ((h % 12) || 12) + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  /* ---------- image helpers ---------- */
  function resizeImage(file, max) {
    return new Promise(function (ok, no) {
      if (!file || !/^image\//.test(file.type)) return no(new Error('Please choose an image file.'));
      var r = new FileReader();
      r.onerror = function () { no(new Error('Could not read that file.')); };
      r.onload = function () {
        var im = new Image();
        im.onerror = function () { no(new Error('That image could not be opened.')); };
        im.onload = function () {
          var k = Math.min(1, max / Math.max(im.width, im.height)), c = d.createElement('canvas');
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/webp', .82);
          if (out.indexOf('image/webp') < 0) out = c.toDataURL('image/jpeg', .85);
          ok(out);
        };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* ---------- generic dialog (used by admin + confirm) ---------- */
  function dialog(html, opts) {
    opts = opts || {};
    var ov = d.createElement('div'); ov.className = 'ov';
    ov.innerHTML = '<div class="modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    d.body.appendChild(ov);
    var prev = d.activeElement;
    function close(v) {
      ov.classList.remove('on');
      d.removeEventListener('keydown', key);
      setTimeout(function () { ov.remove(); }, 300);
      if (prev && prev.focus) try { prev.focus(); } catch (e) {}
      if (opts.onClose) opts.onClose(v);
    }
    function key(e) { if (e.key === 'Escape' && opts.esc !== false) close(); }
    ov.addEventListener('mousedown', function (e) { if (e.target === ov && opts.esc !== false) close(); });
    d.addEventListener('keydown', key);
    requestAnimationFrame(function () { ov.classList.add('on'); var f = $('[autofocus],input,select,textarea,button', ov); if (f && opts.focus !== false) f.focus(); });
    return { el: ov, box: ov.firstChild, close: close };
  }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(function (res) {
      var dl = dialog('<h2>' + esc(title) + '</h2><p class="sub" style="margin:8px 0 0">' + esc(text) + '</p><div class="row-btns"><button class="btn ghost" data-x="0">Cancel</button><button class="btn ' + (danger ? 'danger' : '') + '" data-x="1">' + esc(okLabel || 'OK') + '</button></div>', { onClose: function (v) { res(!!v); } });
      dl.box.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b) dl.close(b.dataset.x === '1'); });
    });
  }

  /* =====================================================================
     LOG IN / SIGN UP POP-UP
     openAuth({mode:'login'|'signup', reason:'text', onSuccess:fn(session)})
     ===================================================================== */
  var authOv, authMode = 'login', authOpts = {};
  function buildAuth() {
    if (authOv) return;
    authOv = d.createElement('div'); authOv.className = 'ov'; authOv.id = 'authOv';
    authOv.innerHTML =
    '<div class="modal auth" role="dialog" aria-modal="true" aria-labelledby="auTitle">' +
     '<form id="auForm" novalidate autocomplete="on">' +
      '<h2 id="auTitle"></h2><p class="sub" id="auSub"></p><p class="note" id="auNote" hidden></p>' +
      '<div class="fld su" data-f="name"><label for="auName">Full name</label><input id="auName" name="name" autocomplete="name" maxlength="60"><span class="e"></span></div>' +
      '<div class="fld" data-f="username"><label for="auUser" id="auUserLb">Username</label><input id="auUser" name="username" autocomplete="username" maxlength="60" autocapitalize="none" spellcheck="false"><span class="e"></span></div>' +
      '<div class="fld su" data-f="email"><label for="auEmail">Email</label><input id="auEmail" name="email" type="email" autocomplete="email" maxlength="80"><span class="e"></span></div>' +
      '<div class="fld" data-f="password"><label for="auPass">Password</label><div class="pw"><input id="auPass" name="password" type="password" autocomplete="current-password" maxlength="64"><button type="button" class="eye" aria-label="Show password" data-for="auPass">👁</button></div><span class="e"></span>' +
       '<div class="su" id="auStrength"><div class="meter" data-l="0"><i></i><i></i><i></i></div><div class="mlabel"><span>Password strength</span><b data-l="0" id="auLabel"></b></div><ul class="rules" id="auRules"></ul></div></div>' +
      '<div class="fld su" data-f="confirm"><label for="auConf">Confirm password</label><div class="pw"><input id="auConf" name="confirm" type="password" autocomplete="new-password" maxlength="64"><button type="button" class="eye" aria-label="Show password" data-for="auConf">👁</button></div><span class="e"></span></div>' +
      '<p class="msg" id="auMsg" role="alert"></p>' +
      '<div class="row-btns"><button class="btn ghost" type="button" id="auCancel">Cancel</button><button class="btn" type="submit" id="auGo">Log In</button></div>' +
      '<p class="switch" id="auSwitch"></p>' +
     '</form></div>';
    d.body.appendChild(authOv);
    var f = $('#auForm', authOv);
    $('#auCancel', authOv).onclick = closeAuth;
    authOv.addEventListener('mousedown', function (e) { if (e.target === authOv) closeAuth(); });
    d.addEventListener('keydown', function (e) {
      if (!authOv.classList.contains('on')) return;
      if (e.key === 'Escape') closeAuth();
      if (e.key === 'Tab') {                                                  // keep focus inside the pop-up
        var els = $$('input:not([hidden]),button', authOv).filter(function (x) { return x.offsetParent !== null; });
        if (!els.length) return;
        var a = els[0], z = els[els.length - 1];
        if (e.shiftKey && d.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && d.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    $$('.eye', authOv).forEach(function (b) {
      b.onclick = function () { var i = d.getElementById(b.dataset.for), show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? '🙈' : '👁'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); };
    });
    $('#auPass', authOv).addEventListener('input', function () { if (authMode === 'signup') paintStrength(false); });
    f.addEventListener('submit', submitAuth);
  }

  function paintStrength(showMissing) {
    var pw = $('#auPass').value, c = Auth.checkPassword(pw), ul = $('#auRules');
    ul.innerHTML = c.rules.map(function (r) { return '<li class="' + (c.met[r.id] ? 'ok' : '') + '">' + esc(r.text) + '</li>'; }).join('');
    ul.classList.toggle('show', !!showMissing);
    $('.meter', authOv).dataset.l = c.level;
    var l = $('#auLabel'); l.dataset.l = c.level; l.textContent = pw ? c.label : '';
    return c;
  }

  function setAuthMode(m) {
    authMode = m; var s = m === 'signup', f = $('#auForm', authOv);
    $('#auTitle').textContent = s ? 'Join MOMOYO!' : 'Welcome back!';
    $('#auSub').textContent = s ? 'Create your customer account in a minute.' : 'Log in to your MOMOYO account.';
    $('#auGo').textContent = s ? 'Sign Up' : 'Log In';
    $('#auUserLb').textContent = s ? 'Username' : 'Username or email';
    $$('.su', authOv).forEach(function (e) { e.hidden = !s; });
    $('#auPass').autocomplete = s ? 'new-password' : 'current-password';
    $('#auSwitch').innerHTML = s ? 'Already have an account? <button type="button" id="auSw">Log in</button>' : 'New here? <button type="button" id="auSw">Sign up</button>';
    $('#auSw').onclick = function () { setAuthMode(s ? 'login' : 'signup'); fieldFocus(); };
    $$('.fld', authOv).forEach(function (x) { x.classList.remove('bad'); $('.e', x).textContent = ''; });
    $('#auMsg').textContent = '';
    if (s) paintStrength(false);
    var n = $('#auNote'); n.hidden = !authOpts.reason; n.textContent = authOpts.reason || '';
    f.classList.remove('swap'); void f.offsetWidth; f.classList.add('swap');
  }
  function fieldFocus() { setTimeout(function () { var el = authMode === 'signup' ? $('#auName') : $('#auUser'); if (el) el.focus(); }, 30); }

  function fieldErr(name, msg) {
    var x = $('[data-f="' + name + '"]', authOv); if (!x) return;
    x.classList.toggle('bad', !!msg); $('.e', x).textContent = msg || '';
  }

  function submitAuth(e) {
    e.preventDefault();
    var f = e.target, box = $('.modal', authOv), msg = $('#auMsg');
    msg.textContent = '';
    ['name', 'username', 'email', 'password', 'confirm'].forEach(function (k) { fieldErr(k, ''); });
    var el = f.elements, vals = { name: el.name.value, username: el.username.value, email: el.email.value, password: el.password.value, confirm: el.confirm.value };
    function fail() { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }

    if (authMode === 'signup') {
      var r = Auth.signup(vals);
      if (!r.ok) {
        Object.keys(r.errors).forEach(function (k) { if (k === '_') msg.textContent = r.errors[k]; else fieldErr(k, r.errors[k]); });
        if (r.errors.password) paintStrength(true);
        fail(); var bad = $('.fld.bad input', authOv); if (bad) bad.focus(); return;
      }
    }
    var res = Auth.login(vals.username, vals.password);
    if (!res.ok) { msg.textContent = res.msg; el.password.value = ''; el.password.focus(); fail(); return; }
    var s = res.session, o = authOpts;
    closeAuth(true);
    toast(authMode === 'signup' ? 'Welcome to MOMOYO, ' + s.name.split(' ')[0] + '! 🎉' : 'Welcome back, ' + s.name.split(' ')[0] + '! 💕');
    if (s.role === 'admin') return go(Auth.home('admin'));
    if (o.onSuccess) o.onSuccess(s); else go(Auth.home('customer'));
  }

  function openAuth(opts) {
    buildAuth(); authOpts = opts || {};
    var f = $('#auForm', authOv); f.reset();
    $$('.eye', authOv).forEach(function (b) { var i = d.getElementById(b.dataset.for); i.type = 'password'; b.textContent = '👁'; });
    setAuthMode(authOpts.mode === 'signup' ? 'signup' : 'login');
    authOv.classList.add('on'); fieldFocus();
  }
  function closeAuth(keep) {
    if (!authOv) return;
    authOv.classList.remove('on');
    if (keep !== true && authOpts.onCancel) authOpts.onCancel();
  }

  w.MomoyoUI = {
    $: $, $$: $$, esc: esc, peso: peso, toast: toast, go: go, reveal: reveal, countUp: countUp, ago: ago, applyBrand: applyBrand,
    fmtTime: fmtTime, resizeImage: resizeImage, dialog: dialog, confirm: confirmBox, openAuth: openAuth, closeAuth: closeAuth, PLACEHOLDER: PLACEHOLDER
  };

  /* a full browser/localStorage is the one thing that can silently lose data, so say so */
  DB.on(function (k) { if (k === 'quota') toast('Storage is full — try a smaller image or clear old data in Settings.'); });
  d.documentElement.classList.remove('no-js');
})(window, document);
