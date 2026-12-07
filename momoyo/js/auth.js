/* =====================================================================
   MOMOYO sign-up / log-in
   - Customers create their own accounts (sign up).
   - The admin account is set in ADMIN below (change it before you go live!).
   - Passwords are stored as salted SHA-256 hashes, never as plain text.
   NOTE: this all runs in the browser, so it is a demo-grade login. A real
   shop needs a server for secure accounts and payments.
   ===================================================================== */
(function (w) {
  'use strict';
  var DB = w.MomoyoDB;
  var SKEY = 'momoyo.session';                      // sessionStorage: one login per browser tab

  /* >>> CHANGE THIS PASSWORD (or change it later in Admin → Settings) <<< */
  var ADMIN = { username: 'admin', password: 'MomoyoAdmin@2026', name: 'Admin' };

  var HOME = { admin: 'admin.html', customer: 'home.html' };

  /* ---------- SHA-256 (small, dependency-free) ---------- */
  function sha256(msg) {
    var utf = unescape(encodeURIComponent(msg));
    var K = sha256.k = sha256.k || [], H = sha256.h = sha256.h || [];
    if (!K.length) {
      var c = 0, p, isP = {};
      for (var n = 2; c < 64; n++) {
        if (!isP[n]) {
          for (p = n * n; p < 313; p += n) isP[p] = 1;
          H[c] = (Math.pow(n, .5) * 4294967296) | 0;
          K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0;
        }
      }
      H = sha256.h = H.slice(0, 8);
    }
    var h = H.slice(0), words = [], bits = utf.length * 8, i, j;
    utf += '\x80';
    while (utf.length % 64 - 56) utf += '\x00';
    for (i = 0; i < utf.length; i++) { j = utf.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = (bits / 4294967296) | 0; words[words.length] = bits;
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    for (j = 0; j < words.length;) {
      var wd = words.slice(j, j += 16), old = h.slice(0);
      h = h.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = wd[i - 15], w2 = wd[i - 2], a = h[0], e = h[4];
        var t1 = h[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & h[5]) ^ (~e & h[6])) + K[i] +
          (wd[i] = i < 16 ? wd[i] : (wd[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + wd[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
        h = [(t1 + t2) | 0].concat(h); h[4] = (h[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) h[i] = (h[i] + old[i]) | 0;
    }
    var out = '';
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (h[i] >> (j * 8)) & 255; out += (b < 16 ? '0' : '') + b.toString(16); }
    return out;
  }
  function hashPw(pw, salt) { return sha256(salt + ':' + pw); }

  /* ---------- password strength ---------- */
  var RULES = [
    { id: 'len',     text: 'At least 8 characters',            test: function (p) { return p.length >= 8; } },
    { id: 'letter',  text: 'At least one letter (a–z)',        test: function (p) { return /[A-Za-z]/.test(p); } },
    { id: 'number',  text: 'At least one number (0–9)',        test: function (p) { return /[0-9]/.test(p); } },
    { id: 'special', text: 'At least one special character (! @ # $ % …)', test: function (p) { return /[^A-Za-z0-9\s]/.test(p); } }
  ];
  function checkPassword(pw) {
    pw = String(pw || '');
    var met = {}, n = 0;
    RULES.forEach(function (r) { met[r.id] = r.test(pw); if (met[r.id]) n++; });
    var ok = n === RULES.length, level = 0, label = 'Too weak';
    if (pw.length) {
      if (!ok) { level = 1; label = 'Weak'; }
      else if (pw.length >= 12 && /[a-z]/.test(pw) && /[A-Z]/.test(pw)) { level = 3; label = 'Strong'; }
      else { level = 2; label = 'Good'; }
    }
    return { met: met, ok: ok, level: level, label: label, rules: RULES };
  }

  /* ---------- session ---------- */
  function session() { try { return JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) { return null; } }
  function setSession(s) { try { sessionStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) {} return s; }

  function adminRecord() { return DB.read('admin', null); }

  /* ---------- sign up (customers only) ---------- */
  function signup(f) {
    var name = String(f.name || '').trim(), un = String(f.username || '').trim(), email = String(f.email || '').trim().toLowerCase();
    var errors = {};
    if (name.length < 2) errors.name = 'Please enter your full name.';
    if (!/^[A-Za-z0-9._]{3,20}$/.test(un)) errors.username = 'Username: 3–20 letters, numbers, dot or underscore.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Please enter a valid email address.';
    var pc = checkPassword(f.password);
    if (!pc.ok) errors.password = 'Password is too weak. Please meet every requirement below.';
    else if (f.password !== f.confirm) errors.confirm = 'Passwords do not match.';
    var all = DB.users();
    if (!errors.username && (un.toLowerCase() === ADMIN.username || all.some(function (u) { return u.username.toLowerCase() === un.toLowerCase(); })))
      errors.username = 'That username is already taken.';
    if (!errors.email && all.some(function (u) { return (u.email || '').toLowerCase() === email; }))
      errors.email = 'That email is already registered.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    var salt = DB.uid();
    all.push({ id: DB.uid(), username: un, name: name, email: email, phone: String(f.phone || '').trim(), salt: salt, hash: hashPw(f.password, salt), joined: Date.now(), blocked: false });
    if (!DB.saveUsers(all)) return { ok: false, errors: { _: 'Could not save your account (browser storage is full or blocked).' } };
    DB.addNotif({ type: 'user', title: 'New customer', text: name + ' (@' + un + ') just created an account.' });
    return { ok: true, username: un };
  }

  /* ---------- log in (the matching account decides the role) ---------- */
  function login(id, password) {
    var u = String(id || '').trim().toLowerCase();
    if (!u || !password) return { ok: false, msg: 'Enter your username and password.' };

    if (u === ADMIN.username) {
      var rec = adminRecord();
      var okAdmin = rec ? hashPw(password, rec.salt) === rec.hash : password === ADMIN.password;
      if (!okAdmin) return { ok: false, msg: 'Wrong username or password.' };
      return { ok: true, session: setSession({ username: ADMIN.username, name: ADMIN.name, role: 'admin', at: Date.now() }) };
    }
    var user = DB.users().filter(function (x) { return x.username.toLowerCase() === u || (x.email || '').toLowerCase() === u; })[0];
    if (!user || user.demo || hashPw(password, user.salt) !== user.hash) return { ok: false, msg: 'Wrong username or password.' };
    if (user.blocked) return { ok: false, msg: 'This account has been blocked. Please contact MOMOYO.' };
    return { ok: true, session: setSession({ username: user.username, name: user.name, role: 'customer', at: Date.now() }) };
  }

  function changeAdminPassword(current, next) {
    var rec = adminRecord();
    var ok = rec ? hashPw(current, rec.salt) === rec.hash : current === ADMIN.password;
    if (!ok) return { ok: false, msg: 'Current password is incorrect.' };
    if (!checkPassword(next).ok) return { ok: false, msg: 'New password is too weak.' };
    var salt = DB.uid();
    DB.write('admin', { salt: salt, hash: hashPw(next, salt) });
    return { ok: true };
  }

  /* is the stored session still a real, un-blocked account? */
  function valid() {
    var s = session();
    if (!s) return false;
    if (s.role === 'admin') return true;
    var u = DB.users().filter(function (x) { return x.username === s.username; })[0];
    return !!u && !u.blocked;
  }

  function logout(to) {
    try { sessionStorage.removeItem(SKEY); } catch (e) {}
    if (to !== false) location.href = to || 'index.html';
  }

  function requireRole(role) {
    var s = session();
    if (!s || s.role !== role) { location.replace('index.html'); return null; }
    return s;
  }

  w.MomoyoAuth = {
    login: login, signup: signup, session: session, logout: logout, requireRole: requireRole, valid: valid,
    checkPassword: checkPassword, changeAdminPassword: changeAdminPassword, sha256: sha256,
    home: function (role) { return HOME[role] || 'index.html'; }
  };
})(window);
