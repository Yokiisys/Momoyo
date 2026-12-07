/* Landing page behaviour: slideshow, nav, log in / sign up pop-up, contact form */
(function () {
  'use strict';
  var DB = MomoyoDB, Auth = MomoyoAuth, UI = MomoyoUI, $ = UI.$, $$ = UI.$$;
  var S = UI.applyBrand();

  /* ---------- who is looking? swap the buttons if already logged in ---------- */
  function paintAuth() {
    var s = Auth.valid() ? Auth.session() : null, html;
    if (s) {
      var label = s.role === 'admin' ? 'Admin Panel' : 'My Dashboard';
      html = '<a class="pill out" href="' + Auth.home(s.role) + '" data-go>' + label + '</a><button class="pill fill" type="button" data-logout>Log Out</button>';
    } else {
      html = '<button class="pill out" type="button" data-auth="login">Log In</button><button class="pill fill" type="button" data-auth="signup">Sign Up</button>';
    }
    $('#authArea').innerHTML = html; $('#mAuth').innerHTML = html;
  }
  paintAuth();
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-auth]');
    if (a) { closeMenu(); return UI.openAuth({ mode: a.dataset.auth }); }
    if (e.target.closest('[data-logout]')) { Auth.logout(false); paintAuth(); closeMenu(); UI.toast('You have been logged out. See you soon! 👋'); return; }
    var g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); UI.go(g.getAttribute('href')); }
  });

  /* Get Started → pop-up (or straight to your dashboard if already signed in) */
  $('#getStarted').onclick = function () {
    var s = Auth.valid() ? Auth.session() : null;
    if (s) return UI.go(Auth.home(s.role));
    UI.openAuth({ mode: 'login' });
  };

  /* ---------- nav: smooth scroll, scroll-spy, mobile menu ---------- */
  var burger = $('#burger'), links = $('#links');
  function closeMenu() { links.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.onclick = function () { var o = links.classList.toggle('open'); burger.setAttribute('aria-expanded', o); };
  $$('#links a, .flinks a, .brandlink').forEach(function (a) { a.addEventListener('click', closeMenu); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  var spy = $$('[data-spy]'), secs = spy.map(function (a) { return $('#' + a.dataset.spy); });
  function onScroll() {
    $('#top').classList.toggle('stuck', scrollY > 8);
    var y = scrollY + 140, cur = null;
    secs.forEach(function (s, i) { if (s && s.offsetTop <= y) cur = i; });
    spy.forEach(function (a, i) { a.classList.toggle('on', i === cur); });
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- slideshow (images + captions are managed in Admin → Settings) ---------- */
  (function () {
    var box = $('#show'), cap = $('#cap'), items = [], cur = 0, paused = false, timer;
    function show() {
      items.forEach(function (it, k) { it.im.classList.toggle('on', k === cur); });
      cap.textContent = items.length ? items[cur].name : '';
      cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap');
    }
    (S.slides || []).forEach(function (p, idx) {
      var im = new Image(); im.className = 'slide'; im.alt = ''; im.decoding = 'async';
      var it = { im: im, name: p.caption || '' };
      im.onerror = function () {
        var k = items.indexOf(it);
        if (k > -1) { items.splice(k, 1); if (cur >= items.length) cur = 0; }
        im.remove(); show();
      };
      im.src = p.img; items.push(it); box.insertBefore(im, cap);
    });
    show();
    function tick() { if (paused || items.length < 2 || document.hidden) return; cur = (cur + 1) % items.length; show(); }
    timer = setInterval(tick, 2600);
    box.addEventListener('mouseenter', function () { paused = true; });
    box.addEventListener('mouseleave', function () { paused = false; });
  })();

  /* ---------- contact form → goes to the admin's notifications ---------- */
  var cf = $('#cf');
  cf.addEventListener('submit', function (e) {
    e.preventDefault();
    var el = cf.elements, v = { name: el.name.value.trim(), email: el.email.value.trim(), message: el.message.value.trim() };
    var er = {
      name: v.name ? '' : 'Please enter your name.',
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? '' : 'Please enter a valid email.',
      message: v.message.length >= 5 ? '' : 'Please write a short message.'
    }, ok = true;
    Object.keys(er).forEach(function (k) {
      var f = $('[data-f="' + k + '"]', cf); f.classList.toggle('bad', !!er[k]); $('.e', f).textContent = er[k]; if (er[k]) ok = false;
    });
    if (!ok) return;
    DB.addNotif({ type: 'message', title: 'Message from ' + v.name, text: v.message.slice(0, 140), detail: v.message, from: v.name, email: v.email });
    cf.reset(); UI.toast('Message sent! We’ll get back to you soon 💌');
  });

  UI.reveal();
  /* if the admin edits settings in another tab, refresh the brand bits */
  DB.on(function (k, remote) { if (remote && k === 'settings') UI.applyBrand(); });
})();
