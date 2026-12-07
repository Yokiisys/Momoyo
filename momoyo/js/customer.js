/* =====================================================================
   MOMOYO customer site: home dashboard, menu, cart, checkout, orders
   ===================================================================== */
(() => {
'use strict';
const DB = MomoyoDB, Auth = MomoyoAuth, UI = MomoyoUI;
const { $, $$, esc, peso, toast } = UI;

/* ---------- state ---------- */
let S = UI.applyBrand();
if (!Auth.valid()) Auth.logout(false);
let sess = Auth.session();
let MENU = DB.menu();
let cart = [];
let cat = 'all', query = '', sort = '';
let curPage = 'home', firstRender = true;
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = s => new Date(s + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const isCust = () => !!sess && sess.role === 'customer';
const ckey = () => (isCust() ? sess.username : 'guest');
const byId = id => MENU.find(m => m.id === id);
const me = () => (isCust() ? DB.users().find(u => u.username === sess.username) : null);
const CO = { type: 'pickup', name: '', phone: '', date: iso(new Date()), time: '', note: '', pay: 'cash', street: '', barangay: '', city: 'Davao City', landmark: '', lat: null, lng: null, payref: '', proof: '' };

cart = DB.cart(ckey());

/* =====================================================================
   HEADER: announcement, user menu, notifications
   ===================================================================== */
function paintAnnounce() {
  const a = $('#announce');
  a.hidden = !S.announce; a.textContent = S.announce || '';
}
function paintUser() {
  const dd = $('#userDD'), bell = $('#bellDD');
  if (!sess) {
    dd.innerHTML = '<button class="btn sm loginbtn" id="lbtn" type="button">Log In</button>';
    bell.hidden = true;
  } else {
    const nm = sess.name || sess.username;
    dd.innerHTML = `<button class="me" id="meBtn" aria-haspopup="true" aria-label="Account menu"><span class="av">${esc(nm.charAt(0).toUpperCase())}</span><span aria-hidden="true">▾</span></button>
      <div class="pop menu" id="mePop"><div class="who"><b>${esc(nm)}</b>${sess.role === 'admin' ? 'Administrator' : '@' + esc(sess.username)}</div>
      ${sess.role === 'admin' ? '<a class="mi" href="admin.html">Admin Panel</a>' : '<a class="mi" href="#orders">📦 My Orders</a>'}
      <button class="mi" id="outBtn">Log Out</button></div>`;
    bell.hidden = !isCust();
  }
  paintBell();
}
function paintBell() {
  if (!isCust()) return;
  const list = DB.cnotifs(sess.username), un = list.filter(n => !n.read).length;
  const c = $('#bcnt'); c.hidden = !un; c.textContent = un;
  $('#bellPop').innerHTML = `<h4>Notifications ${un ? '<button id="markRead">Mark all read</button>' : ''}</h4><div class="nl">` +
    (list.length ? list.slice(0, 20).map(n => `<div class="ni ${n.read ? '' : 'un'}"><b>${esc(n.title)}</b><span>${esc(n.text)}</span><small>${UI.ago(n.at)}</small></div>`).join('') : '<div class="nempty">No notifications yet.<br>Order updates will show up here 💕</div>') + '</div>';
}
function closePops(except) { $$('.pop.on').forEach(p => { if (p !== except) p.classList.remove('on'); }); }
function togglePop(p) { const o = !p.classList.contains('on'); closePops(); p.classList.toggle('on', o); }

document.addEventListener('click', e => {
  if (e.target.closest('#lbtn')) return UI.openAuth({ mode: 'login', onSuccess: s => afterLogin(s) });
  if (e.target.closest('#meBtn')) { e.stopPropagation(); return togglePop($('#mePop')); }
  if (e.target.closest('#bell')) { e.stopPropagation(); togglePop($('#bellPop')); if (isCust()) setTimeout(() => { DB.markCRead(sess.username); }, 1200); return; }
  if (e.target.closest('#markRead')) { DB.markCRead(sess.username); return; }
  if (e.target.closest('#outBtn')) { Auth.logout(false); sess = null; cart = DB.cart('guest'); paintUser(); drawCart(); closePops(); toast('You have been logged out. See you soon! 👋'); if (['orders', 'checkout', 'confirmed'].includes(curPage)) location.hash = '#home'; else renderCurrent(); return; }
  if (!e.target.closest('.pop')) closePops();
});
addEventListener('keydown', e => { if (e.key === 'Escape') { closePops(); openCart(false); } });
addEventListener('scroll', () => $('#top').classList.toggle('stuck', scrollY > 8), { passive: true });

/* log in / sign up finished on this page (guest → customer) */
function afterLogin(s) {
  sess = s;
  const g = DB.cart('guest');
  if (s.role === 'customer' && g.length) {                       // bring the guest cart along
    const uc = DB.cart(s.username);
    g.forEach(l => { const x = uc.find(y => y.id === l.id); if (x) x.qty = Math.min(20, x.qty + l.qty); else uc.push(l); });
    DB.saveCart(s.username, uc); DB.saveCart('guest', []);
  }
  cart = DB.cart(ckey()); lastN = Date.now();
  paintUser(); drawCart(); renderCurrent();
}

/* =====================================================================
   CART
   ===================================================================== */
const saveCart = () => DB.saveCart(ckey(), cart);
function lines() {
  return cart.map(l => { const it = byId(l.id); return { id: l.id, qty: l.qty, it, ok: !!it && it.available, price: it ? DB.price(it) : 0 }; });
}
const total = () => lines().filter(l => l.ok).reduce((s, l) => s + l.price * l.qty, 0);
const count = () => cart.reduce((s, l) => s + l.qty, 0);
const fee = () => (CO.type === 'delivery' && S.deliveryEnabled ? Number(S.deliveryFee) || 0 : 0);
const payLabel = o => DB.PAY[o.pay] || 'Cash';
const PAYTXT = { unpaid: 'Unpaid', verifying: 'Payment to verify', paid: 'Paid', rejected: 'Rejected' };
const payTag = o => { const st = DB.payState(o); return `<span class="tagS pp-${st}">${PAYTXT[st]}</span>`; };

function add(id, btn) {
  const it = byId(id);
  if (!it || !it.available) return toast('Sorry, that item is sold out right now.');
  if (sess && sess.role === 'admin') return toast('You’re logged in as admin. Log out to shop as a customer.');
  const l = cart.find(x => x.id === id);
  if (l) l.qty = Math.min(20, l.qty + 1); else cart.push({ id, qty: 1 });
  saveCart(); drawCart(); fly(btn); toast(`${it.name} added 💕`);
}
function fly(btn) {
  const img = btn && btn.closest('.prod') && btn.closest('.prod').querySelector('img');
  const target = $('#cbtn');
  const done = () => { const c = $('#cnt'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); };
  if (!img || !img.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return done();
  const r = img.getBoundingClientRect(), t = target.getBoundingClientRect(), g = img.cloneNode();
  g.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:16px;z-index:90;pointer-events:none;object-fit:cover;box-shadow:0 10px 24px rgba(224,51,109,.35)`;
  document.body.appendChild(g);
  const a = g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${t.left + t.width / 2 - r.left - r.width / 2}px,${t.top + t.height / 2 - r.top - r.height / 2}px) scale(.1)`, opacity: .3 }], { duration: 750, easing: 'cubic-bezier(.55,-.2,.75,.45)' });
  a.onfinish = () => { g.remove(); done(); };
}
function change(id, d) {
  const i = cart.findIndex(x => x.id === id); if (i < 0) return;
  cart[i].qty = Math.min(20, cart[i].qty + d);
  if (cart[i].qty < 1) cart.splice(i, 1);
  saveCart(); drawCart(); if (curPage === 'checkout') { syncCO(); renderCheckout(); }
}
function drawCart() {
  $('#cnt').textContent = count(); $('#tot').textContent = peso(total());
  $('#items').innerHTML = cart.length ? lines().map(l => l.it ? `
    <div class="li ${l.ok ? '' : 'gone'}"><img src="${esc(l.it.img)}" alt=""><div><b>${esc(l.it.name)}</b>${l.ok ? '' : '<br><small>No longer available</small>'}</div><b>${l.ok ? peso(l.price * l.qty) : ''}</b>
    <div class="q">${l.ok ? `<button data-i="${l.id}" data-d="-1" aria-label="Less">−</button>${l.qty}<button data-i="${l.id}" data-d="1" aria-label="More">+</button>` : ''}<button class="rm" data-rm="${l.id}">Remove</button></div></div>` :
    `<div class="li gone"><div></div><div><b>Removed item</b></div><div></div><div class="q"><button class="rm" data-rm="${l.id}">Remove</button></div></div>`).join('')
    : '<p style="text-align:center;padding:50px 0;color:var(--mut)">Your cart is empty.<br>Add something yummy! 🧋</p>';
  $('#co').disabled = !lines().some(l => l.ok);
  updateBar();
}
/* floating "Checkout" bar: always visible while the cart has items */
function updateBar() {
  const bar = $('#cbar'); if (!bar) return;
  const n = count(), show = n > 0 && !['checkout', 'confirmed'].includes(curPage);
  bar.classList.toggle('on', show); bar.setAttribute('aria-hidden', !show);
  $('#cbarTxt').innerHTML = `<b>${n} item${n === 1 ? '' : 's'}</b> · ${peso(total())}`;
}
$('#items').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.d) change(b.dataset.i, +b.dataset.d);
  if (b.dataset.rm) { cart = cart.filter(l => l.id !== b.dataset.rm); saveCart(); drawCart(); if (curPage === 'checkout') { syncCO(); renderCheckout(); } }
});
function openCart(o) { $('#drawer').classList.toggle('on', o); $('#shade').classList.toggle('on', o); $('#drawer').setAttribute('aria-hidden', !o); }
$('#cbtn').onclick = () => openCart(true); $('#cbarCart').onclick = () => openCart(true); $('#cbarGo').onclick = () => $('#co').onclick(); $('#cx').onclick = () => openCart(false); $('#shade').onclick = () => openCart(false);

/* checkout button: guests must log in or sign up first */
$('#co').onclick = () => {
  openCart(false);
  if (isCust()) return goto('checkout');
  if (sess && sess.role === 'admin') return toast('Admins can’t place orders. Please log in with a customer account.');
  UI.openAuth({ mode: 'login', reason: 'Please log in or sign up to place your order. Your cart will be waiting for you! 🛒', onSuccess: s => { afterLogin(s); goto('checkout'); } });
};
function goto(p) { if (location.hash === '#' + p) route(); else location.hash = '#' + p; }

/* =====================================================================
   PRODUCT CARDS
   ===================================================================== */
function sales() {
  const m = {};
  DB.orders().forEach(o => { if (o.status !== 'Cancelled') o.items.forEach(l => { m[l.id] = (m[l.id] || 0) + l.qty; }); });
  return m;
}
function card(it, i, best) {
  const off = it.discount > 0, fp = DB.price(it);
  return `<article class="prod ${it.available ? '' : 'sold'}" style="--i:${i || 0}">
    <div class="pimg"><img loading="lazy" src="${esc(it.img)}" alt="${esc(it.name)}"><div class="bd">${off ? `<i class="off">-${it.discount}%</i>` : ''}${it.limited ? '<i class="ltd">Limited</i>' : ''}${best ? '<i class="best">🔥 Best seller</i>' : ''}</div></div>
    <h3>${esc(it.name)}</h3>
    <p class="pr">${off ? `<s>${peso(it.price)}</s>` : ''}${peso(fp)}</p>
    <button class="btn sm" data-add="${esc(it.id)}" ${it.available ? '' : 'disabled'}>${it.available ? 'Add to Cart' : 'Sold out'}</button></article>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) add(b.dataset.add, b); });

/* =====================================================================
   HOME (deals · limited edition · categories · favourites · drinks · desserts)
   ===================================================================== */
const activeOrder = () => isCust() ? DB.orders().find(o => o.user === sess.username && !['Completed', 'Cancelled'].includes(o.status)) : null;
function stepper(o) {
  const fl = DB.flowFor(o), idx = fl.indexOf(o.status);
  return `<div class="steps">${fl.map((s, i) => `<span class="${i <= idx ? 'd' : ''}">${s}</span>`).join('')}</div>`;
}
function renderHome() {
  const sl = sales(), av = MENU.filter(m => m.available);
  const deals = MENU.filter(m => m.discount > 0 && m.available);
  const ltd = MENU.filter(m => m.limited && m.available);
  const topIds = Object.keys(sl).sort((a, b) => sl[b] - sl[a]).slice(0, 3);
  let fav = Object.keys(sl).sort((a, b) => sl[b] - sl[a]).map(byId).filter(m => m && m.available).slice(0, 4);
  const hasSales = fav.length >= 4;
  if (!hasSales) fav = fav.concat(av.filter(m => m.pick && !fav.includes(m))).slice(0, 4);
  const drinks = av.filter(m => DB.cat(m.cat).type === 'drink').slice(0, 10);
  const desserts = av.filter(m => DB.cat(m.cat).type === 'dessert').slice(0, 10);
  const rail = (arr, base) => `<div class="rail">${arr.map((m, i) => card(m, i, topIds.includes(m.id))).join('')}</div>`;
  const catTile = c => `<a class="cat" href="#menu/${c.id}"><span class="e">${c.emoji}</span><b>${esc(c.name)}</b><small>${MENU.filter(m => m.cat === c.id && m.available).length} items</small></a>`;
  const ao = activeOrder(), first = isCust() ? (sess.name || '').split(' ')[0] : '';
  let welcome = '';
  if (isCust()) {
    welcome = ao ? `<div class="track reveal"><div class="tt"><b>Hi ${esc(first)}! 👋 Your order is on its way</b><br><small style="color:var(--mut)">${esc(ao.id)} · ${esc(ao.status)}${ao.type === 'preorder' ? ' · pickup ' + esc(ao.time) : ''}</small></div>${stepper(ao)}<a class="btn sm" href="#orders">Track order</a></div>`
      : `<div class="track reveal"><div class="tt"><b>Hi ${esc(first)}! 👋 Ready for something sweet?</b><br><small style="color:var(--mut)">Pick your favorites and order ahead for pickup.</small></div><a class="btn sm" href="#menu">Browse menu</a></div>`;
  } else if (!sess) {
    welcome = `<div class="track reveal"><div class="tt"><b>New here? 💕</b><br><small style="color:var(--mut)">Log in or sign up to place orders, track them live and get notified.</small></div><button class="btn sm" id="hLogin">Log In / Sign Up</button></div>`;
  }
  $('#homeDyn').innerHTML = welcome +
    (deals.length ? `<section class="blk reveal"><div class="bh"><div><h2>🔥 Today’s Deals</h2><p>Special prices picked by our team — grab them before they’re gone.</p></div><a href="#menu/deals">See all deals →</a></div>${rail(deals)}</section>` : '') +
    (ltd.length ? `<section class="blk reveal"><div class="limited"><div class="bh"><div><h2>✨ Limited Edition</h2><p>New and seasonal treats — available for a short time only.</p></div><a href="#menu/limited">See all →</a></div>${rail(ltd)}</div></section>` : '') +
    `<section class="blk reveal"><div class="bh"><div><h2>Shop by Category</h2><p>Find your next favorite drink or dessert.</p></div><a href="#menu">Full menu →</a></div>
      <h3 class="subh">🧋 Drinks</h3><div class="cats">${DB.CATS.filter(c => c.type === 'drink').map(catTile).join('')}</div>
      <h3 class="subh">🍰 Desserts</h3><div class="cats">${DB.CATS.filter(c => c.type === 'dessert').map(catTile).join('')}</div></section>` +
    (fav.length ? `<section class="blk reveal"><div class="bh"><div><h2>${hasSales ? '🏆 Best Sellers' : '💖 Customer Favorites'}</h2><p>${hasSales ? 'What everyone is ordering right now.' : 'Our team’s most-loved picks.'}</p></div></div><div class="pgrid">${fav.map((m, i) => card(m, i, hasSales && i < 3)).join('')}</div></section>` : '') +
    (drinks.length ? `<section class="blk reveal"><div class="bh"><div><h2>🥤 Fresh Drinks</h2><p>Milk teas, fruit teas, coffee and more.</p></div><a href="#menu/drink">See all drinks →</a></div>${rail(drinks)}</section>` : '') +
    (desserts.length ? `<section class="blk reveal"><div class="bh"><div><h2>🍨 Sweet Desserts</h2><p>Ice cream, waffles, sundaes and pastries.</p></div><a href="#menu/dessert">See all desserts →</a></div>${rail(desserts)}</section>` : '');
  if (firstRender || curPage !== 'home') UI.reveal($('#homeDyn')); else $$('#homeDyn .reveal').forEach(x => x.classList.add('in'));
}
document.addEventListener('click', e => { if (e.target.closest('#hLogin')) UI.openAuth({ mode: 'login', onSuccess: s => afterLogin(s) }); });

/* =====================================================================
   MENU
   ===================================================================== */
function menuFilters() {
  const n = f => MENU.filter(f).length;
  return [
    { id: 'all', e: '🍽️', n: 'All Items', c: MENU.length },
    { id: 'deals', e: '🔥', n: 'Deals', c: n(m => m.discount > 0) },
    { id: 'limited', e: '✨', n: 'Limited Edition', c: n(m => m.limited) },
    { sep: 1 },
    { id: 'drink', e: '🥤', n: 'All Drinks', c: n(m => DB.cat(m.cat).type === 'drink') },
    { id: 'dessert', e: '🍰', n: 'All Desserts', c: n(m => DB.cat(m.cat).type === 'dessert') },
    { sep: 1 }
  ].concat(DB.CATS.map(c => ({ id: c.id, e: c.emoji, n: c.name, c: n(m => m.cat === c.id) })));
}
function renderMenu() {
  const F = menuFilters();
  $('#side').innerHTML = F.map(f => f.sep ? '<hr>' : `<button data-c="${f.id}" class="${!query && f.id === cat ? 'on' : ''}"><span>${f.e}</span>${esc(f.n)}</button>`).join('');
  let list, title;
  if (query) { title = `Results for “${esc(query)}”`; list = MENU.filter(m => m.name.toLowerCase().includes(query.toLowerCase())); }
  else {
    const f = F.find(x => x.id === cat) || F[0]; title = f.n;
    list = MENU.filter(m => cat === 'all' ? true : cat === 'deals' ? m.discount > 0 : cat === 'limited' ? m.limited : cat === 'drink' || cat === 'dessert' ? DB.cat(m.cat).type === cat : m.cat === cat);
  }
  list = list.slice();
  if (sort === 'lo') list.sort((a, b) => DB.price(a) - DB.price(b));
  if (sort === 'hi') list.sort((a, b) => DB.price(b) - DB.price(a));
  if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
  const top = Object.keys(sales()).sort((a, b) => sales()[b] - sales()[a]).slice(0, 3);
  $('#mt').innerHTML = `${title}<small>${list.length} item${list.length === 1 ? '' : 's'}</small>`;
  $('#pg').innerHTML = list.length ? list.map((m, i) => card(m, Math.min(i, 14), top.includes(m.id))).join('') : '<div class="none">No matches. Try another word, or <a href="#menu" id="clr">see the full menu</a>.</div>';
}
$('#side').addEventListener('click', e => {
  const b = e.target.closest('[data-c]'); if (!b) return;
  query = ''; $('#q').value = ''; location.hash = '#menu/' + b.dataset.c;
});
$('#sort').onchange = e => { sort = e.target.value; renderMenu(); };
document.addEventListener('click', e => { if (e.target.closest('#clr')) { query = ''; $('#q').value = ''; } });

/* search bar */
const sbar = $('#sbar');
function toggleSearch(o) { sbar.classList.toggle('on', o); $('#sbtn').setAttribute('aria-expanded', o); if (o) setTimeout(() => $('#q').focus(), 200); }
$('#sbtn').onclick = () => toggleSearch(!sbar.classList.contains('on'));
$('#qx').onclick = () => { query = ''; $('#q').value = ''; toggleSearch(false); if (curPage === 'menu') renderMenu(); };
$('#q').addEventListener('input', e => {
  query = e.target.value.trim();
  if (curPage !== 'menu') { cat = 'all'; location.hash = '#menu'; } else renderMenu();
});
addEventListener('keydown', e => { if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); toggleSearch(true); } });

/* =====================================================================
   CHECKOUT
   ===================================================================== */
const toMin = hhmm => { const p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
const lab = m => { const h = Math.floor(m / 60); return `${(h % 12) || 12}:${pad(m % 60)} ${h < 12 ? 'AM' : 'PM'}`; };
function slotList(dateStr) {
  const o = toMin(S.open), c = toMin(S.close), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), today = dateStr === iso(now), out = [];
  for (let m = o; m + 60 <= c; m += 60) { if (today && m < nowMin + Number(S.prepMinutes || 15)) continue; out.push(`${lab(m)} - ${lab(m + 60)}`); }
  return out;
}
function storeOpenNow() { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return m >= toMin(S.open) && m < toMin(S.close); }

function renderCheckout() {
  const ls = lines().filter(l => l.ok);
  if (!ls.length) { $('#coBody').innerHTML = '<div class="panel" style="text-align:center;margin-top:20px"><p>Your cart is empty.</p><a class="btn" href="#menu">Browse the menu</a></div>'; return; }
  const u = me(); if (!CO.name && u) CO.name = u.name; if (!CO.phone && u && u.phone) CO.phone = u.phone;
  if (u && u.address && !CO.street && !CO.barangay) { const a = u.address; CO.street = a.street || ''; CO.barangay = a.barangay || ''; CO.city = a.city || CO.city; CO.landmark = a.landmark || ''; if (a.lat != null) { CO.lat = a.lat; CO.lng = a.lng; } }
  const open = storeOpenNow(), dOn = !!S.deliveryEnabled, canDeliver = open && dOn;
  if (!open && CO.type === 'pickup') CO.type = 'preorder';
  if (!canDeliver && CO.type === 'delivery') CO.type = open ? 'pickup' : 'preorder';
  const pre = CO.type === 'preorder', dlv = CO.type === 'delivery', n = ls.reduce((s, l) => s + l.qty, 0), slots = pre ? slotList(CO.date) : [];
  if (CO.time && !slots.includes(CO.time)) CO.time = '';
  /* payment choices depend on how the order is received */
  if (CO.pay === 'cash' && dlv) CO.pay = 'cod'; if (CO.pay === 'cod' && !dlv) CO.pay = 'cash';
  const PY = S.payments || {}, gOk = !!(PY.gcash && PY.gcash.number), mOk = !!(PY.maya && PY.maya.number);
  if (CO.pay === 'gcash' && !gOk) CO.pay = dlv ? 'cod' : 'cash'; if (CO.pay === 'maya' && !mOk) CO.pay = dlv ? 'cod' : 'cash';
  const online = CO.pay === 'gcash' || CO.pay === 'maya', acct = online ? PY[CO.pay] : null;
  const f = fee(), grand = total() + f, closed = !S.acceptOrders, cashVal = dlv ? 'cod' : 'cash';
  const pin = CO.lat != null ? `<div class="pin">✅ Location pinned <a href="${esc(DB.mapUrl({ lat: CO.lat, lng: CO.lng }))}" target="_blank" rel="noopener">View on map</a> · <button type="button" data-unpin>Remove</button></div>` : '';
  $('#coBody').innerHTML = `<form id="cof" class="cog" novalidate>
   <div class="col">
    <div class="panel"><h2>1. Order Summary</h2><small style="color:var(--mut)">${n} item${n > 1 ? 's' : ''}</small>
     ${ls.map(l => `<div class="sl"><img src="${esc(l.it.img)}" alt=""><div><b>${esc(l.it.name)}</b><small>${l.it.discount ? `<s>${peso(l.it.price)}</s> ` : ''}${peso(l.price)}</small></div><div class="q"><button type="button" data-i="${l.id}" data-d="-1" aria-label="Less">−</button>${l.qty}<button type="button" data-i="${l.id}" data-d="1" aria-label="More">+</button></div><b>${peso(l.price * l.qty)}</b></div>`).join('')}
     ${cart.length > ls.length ? '<div class="warn" style="margin-top:10px">Some items are no longer available and were left out of this order.</div>' : ''}
     <div class="row"><span>Subtotal</span><span>${peso(total())}</span></div><div class="row"><span>${dlv ? 'Delivery fee' : 'Pickup fee'}</span><span>${f ? peso(f) : (dlv ? 'Free' : '₱0')}</span></div><div class="row t"><span>Total</span><span>${peso(grand)}</span></div></div>
    <div class="panel"><h2>2. ${dlv ? 'Delivery' : 'Pickup'} Details</h2>
     <div class="seg three"><label><input type="radio" name="type" value="pickup" ${CO.type === 'pickup' ? 'checked' : ''} ${open ? '' : 'disabled'}><span>🏃 Pickup<small>${open ? `Ready in ~${S.prepMinutes} min` : 'Store is closed now'}</small></span></label><label><input type="radio" name="type" value="preorder" ${pre ? 'checked' : ''}><span>📅 Pre-Order<small>Schedule ahead</small></span></label><label><input type="radio" name="type" value="delivery" ${dlv ? 'checked' : ''} ${canDeliver ? '' : 'disabled'}><span>🛵 Delivery<small>${!dOn ? 'Not available' : !open ? 'Store is closed now' : (Number(S.deliveryFee) ? 'Fee ' + peso(S.deliveryFee) : 'Free delivery')}</small></span></label></div>
     <div class="fld" data-f="name"><label>Full Name *</label><input type="text" name="name" maxlength="60" value="${esc(CO.name)}" placeholder="Juan Dela Cruz" autocomplete="name"><span class="e"></span></div>
     <div class="fld" data-f="phone"><label>Contact Number *</label><input type="text" name="phone" maxlength="14" value="${esc(CO.phone)}" placeholder="09XX XXX XXXX" inputmode="tel" autocomplete="tel"><span class="e"></span></div>
     ${dlv ? `<div class="deliv"><h3>📍 Where should we deliver?</h3>
      <div class="fld" data-f="street"><label>House No. / Street *</label><input type="text" name="street" maxlength="80" value="${esc(CO.street)}" placeholder="Blk 4 Lot 12, Sampaguita St." autocomplete="address-line1"><span class="e"></span></div>
      <div class="f2c"><div class="fld" data-f="barangay"><label>Barangay *</label><input type="text" name="barangay" maxlength="50" value="${esc(CO.barangay)}" placeholder="Buhangin" autocomplete="address-level3"><span class="e"></span></div>
      <div class="fld" data-f="city"><label>City / Municipality *</label><input type="text" name="city" maxlength="50" value="${esc(CO.city)}" autocomplete="address-level2"><span class="e"></span></div></div>
      <div class="fld"><label>Landmark / delivery instructions (optional)</label><input type="text" name="landmark" maxlength="100" value="${esc(CO.landmark)}" placeholder="Green gate, beside the sari-sari store"></div>
      <button type="button" class="btn sm ghost" data-geo>📍 Use my current location</button>${pin}
      <small class="hint">Pinning your location helps the rider find you faster. Please still fill in your address.</small></div>`
     : `<div class="fld"><label>Store Location</label><input type="text" value="${esc(S.address)}" readonly style="background:#fff7fa"></div>`}
     ${pre ? `<div class="fld" data-f="date"><label>Pickup Date *</label><input type="date" name="date" min="${iso(new Date())}" value="${CO.date}"><span class="e"></span></div>
     <div class="fld" data-f="time"><label>Pickup Time *</label><select name="time"><option value="">${slots.length ? 'Choose a time' : 'No more slots this day'}</option>${slots.map(t => `<option ${CO.time === t ? 'selected' : ''}>${t}</option>`).join('')}</select><span class="e"></span></div>` : ''}
     <div class="fld"><label>Order Note (optional)</label><textarea name="note" maxlength="200" placeholder="E.g. Less ice, extra pearls">${esc(CO.note)}</textarea></div></div>
   </div>
   <div class="col">
    <div class="panel"><h2>3. Payment Method</h2>
     <label class="pay"><input type="radio" name="pay" value="${cashVal}" ${!online ? 'checked' : ''}><span><b>${dlv ? 'Cash on Delivery' : 'Cash on Pickup'}</b><small>${dlv ? 'Pay the rider in cash when your order arrives.' : 'Pay at the store when you collect your order.'}</small></span></label>
     <label class="pay ${gOk ? '' : 'off'}"><input type="radio" name="pay" value="gcash" ${gOk ? '' : 'disabled'} ${CO.pay === 'gcash' ? 'checked' : ''}><span><b>GCash ${gOk ? '' : '<em>Not set up yet</em>'}</b><small>Pay online now, then enter your reference number.</small></span></label>
     <label class="pay ${mOk ? '' : 'off'}"><input type="radio" name="pay" value="maya" ${mOk ? '' : 'disabled'} ${CO.pay === 'maya' ? 'checked' : ''}><span><b>Maya ${mOk ? '' : '<em>Not set up yet</em>'}</b><small>Pay online now, then enter your reference number.</small></span></label>
     <label class="pay off"><input type="radio" name="pay" value="card" disabled><span><b>Credit / Debit Card <em>Coming soon</em></b><small>Visa, Mastercard, JCB.</small></span></label>
     ${online ? `<div class="payinfo"><b>How to pay with ${DB.PAY[CO.pay]}</b>
       <ol><li>Send exactly <b>${peso(grand)}</b> to <b>${esc(acct.number)}</b>${acct.name ? ` (${esc(acct.name)})` : ''}.</li><li>Type the reference number from your receipt below.</li><li>We’ll check your payment and confirm your order.</li></ol>
       <div class="fld" data-f="payref"><label>Reference number *</label><input type="text" name="payref" maxlength="30" value="${esc(CO.payref)}" placeholder="e.g. 1234 567 890" autocomplete="off"><span class="e"></span></div>
       <div class="fld"><label>Screenshot of payment (optional)</label><input type="file" name="proof" accept="image/*">${CO.proof ? `<img class="proofimg" src="${CO.proof}" alt="Payment screenshot">` : ''}</div></div>` : ''}</div>
    <div class="panel sticky"><h2>Order Total</h2><div class="total">${peso(grand)}</div>
     <p class="mut2">${dlv ? '🛵 Delivery' : pre ? '📅 Pre-order' : '🏃 Pickup'} · ${online ? DB.PAY[CO.pay] + ' (online)' : DB.PAY[cashVal]}</p>
     ${closed ? '<div class="warn" role="alert">We’re not accepting new orders right now. Please try again later.</div>' : ''}
     <p style="font-size:13.5px;margin:6px 0 14px">${dlv ? 'We’ll deliver to your address as soon as it’s ready.' : pre ? 'We’ll have it ready at your chosen time.' : 'We’ll start preparing right away.'}</p>
     <button class="btn full" type="submit" ${closed ? 'disabled' : ''}>${online ? 'Place Order &amp; Submit Payment ➤' : 'Place Order ➤'}</button><div class="bubble">Thank<br>you!</div></div>
   </div></form>`;
}
function syncCO() {
  const f = $('#cof'); if (!f) return; const el = f.elements;
  ['name', 'phone', 'note', 'street', 'barangay', 'city', 'landmark', 'payref'].forEach(k => { if (el[k]) CO[k] = el[k].value; });
  if (el.date) CO.date = el.date.value || CO.date; if (el.time) CO.time = el.time.value;
  const t = f.querySelector('input[name=type]:checked'); if (t) CO.type = t.value;
  const py = f.querySelector('input[name=pay]:checked'); if (py) CO.pay = py.value;
}
function geo() {
  if (!navigator.geolocation) return toast('Location is not supported by this browser. Please type your address.');
  toast('Getting your location…');
  navigator.geolocation.getCurrentPosition(p => { syncCO(); CO.lat = +p.coords.latitude.toFixed(6); CO.lng = +p.coords.longitude.toFixed(6); renderCheckout(); toast('Location pinned ✓'); },
    err => toast(err.code === 1 ? 'Location permission was blocked. Please type your address instead.' : 'Could not get your location. Please type your address.'), { enableHighAccuracy: true, timeout: 10000 });
}
$('#coBody').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]'); if (b) { syncCO(); change(b.dataset.i, +b.dataset.d); return; }
  if (e.target.closest('[data-geo]')) return geo();
  if (e.target.closest('[data-unpin]')) { syncCO(); CO.lat = CO.lng = null; renderCheckout(); }
});
$('#coBody').addEventListener('change', async e => {
  if (e.target.name === 'proof') {
    try { syncCO(); CO.proof = await UI.resizeImage(e.target.files[0], 700); renderCheckout(); toast('Screenshot attached ✓'); } catch (err) { toast(err.message); }
    return;
  }
  syncCO(); if (['type', 'date', 'pay'].includes(e.target.name)) renderCheckout();
});
$('#coBody').addEventListener('submit', e => {
  e.preventDefault(); syncCO();
  if (!isCust()) return UI.openAuth({ mode: 'login', reason: 'Please log in or sign up to place your order.', onSuccess: s => { afterLogin(s); renderCheckout(); } });
  S = DB.settings();
  if (!S.acceptOrders) return toast('We’re not accepting new orders right now.');
  const f = e.target, pre = CO.type === 'preorder', dlv = CO.type === 'delivery', online = CO.pay === 'gcash' || CO.pay === 'maya', er = {};
  const ph = CO.phone.replace(/[\s-]/g, '').replace(/^(\+63|63)/, '0');
  if (CO.name.trim().length < 2) er.name = 'Please enter your full name.';
  if (!/^09\d{9}$/.test(ph)) er.phone = 'Enter an 11-digit number starting with 09.';
  if (pre) {
    if (!CO.date || CO.date < iso(new Date())) er.date = 'Choose today or a later date.';
    else if (!CO.time || !slotList(CO.date).includes(CO.time)) er.time = 'Choose a pickup time.';
  } else if (!storeOpenNow()) er.name = er.name || 'The store is closed right now. Please choose Pre-Order.';
  if (dlv) {
    if (!S.deliveryEnabled) er.street = 'Delivery is not available right now.';
    if (CO.street.trim().length < 3) er.street = er.street || 'Enter your house number and street.';
    if (CO.barangay.trim().length < 2) er.barangay = 'Enter your barangay.';
    if (CO.city.trim().length < 2) er.city = 'Enter your city or municipality.';
  }
  if (online && !/^[A-Za-z0-9 -]{6,30}$/.test(CO.payref.trim())) er.payref = 'Enter the reference number from your payment receipt.';
  ['name', 'phone', 'date', 'time', 'street', 'barangay', 'city', 'payref'].forEach(k => { const fl = f.querySelector(`[data-f="${k}"]`); if (fl) { fl.classList.toggle('bad', !!er[k]); fl.querySelector('.e').textContent = er[k] || ''; } });
  if (Object.keys(er).length) { toast('Please fix the highlighted fields.'); const b = f.querySelector('.fld.bad input,.fld.bad select'); if (b) b.focus(); return; }
  const items = lines().filter(l => l.ok).map(l => ({ id: l.id, name: l.it.name, price: l.price, orig: l.it.price, qty: l.qty, cat: l.it.cat }));
  const address = dlv ? { street: CO.street.trim(), barangay: CO.barangay.trim(), city: CO.city.trim(), landmark: CO.landmark.trim(), lat: CO.lat, lng: CO.lng } : null;
  const o = DB.placeOrder({ user: sess.username, name: CO.name.trim(), phone: ph, type: CO.type, date: pre ? CO.date : iso(new Date()), time: pre ? CO.time : dlv ? 'ASAP delivery' : `ASAP (~${S.prepMinutes} min)`, note: CO.note.trim(), pay: CO.pay, payref: online ? CO.payref.trim() : '', proof: online ? CO.proof : '', delivery: address, fee: fee(), items });
  if (!o) return toast('Could not save your order. Please try again.');
  const us = DB.users(), u = us.find(x => x.username === sess.username);
  if (u) { let ch = false; if (!u.phone) { u.phone = ph; ch = true; } if (address) { u.address = address; ch = true; } if (ch) DB.saveUsers(us); }
  cart = []; saveCart(); drawCart(); CO.note = ''; CO.time = ''; CO.phone = ph; CO.payref = ''; CO.proof = '';
  location.hash = '#confirmed/' + o.id;
});

/* ---------- confirmed ---------- */
function renderConfirmed(id) {
  const o = DB.orders().find(x => x.id === id && isCust() && x.user === sess.username);
  if (!o) { $('#confBody').innerHTML = '<div class="done"><p>No recent order found.</p><a class="btn" href="#menu">Order now</a></div>'; return; }
  const pre = o.type === 'preorder', dlv = o.type === 'delivery', on = DB.isOnline(o.pay);
  $('#confBody').innerHTML = `<div class="done"><div class="tick">✓</div><div class="ttl" style="padding:0"><h1>Order Confirmed!</h1></div>
   <p>Thank you for choosing MOMOYO! Your order has been received.${on ? ' We’ll verify your payment shortly.' : ''}</p>
   <div class="ref"><small>Order Reference No.</small><b>${esc(o.id)}</b></div>
   <div class="det"><div><small>${dlv ? '📍 Delivering to' : '📍 Pickup Location'}</small><b>${dlv ? esc(DB.addrText(o.delivery)) : esc(S.address)}</b></div><div><small>${pre ? '📅 Pickup Date' : dlv ? '🛵 Delivery' : '🏃 Pickup'}</small><b>${pre ? nice(o.date) : dlv ? 'As soon as possible' : 'Today'}</b></div><div><small>${dlv ? '🕙 Time' : '🕙 Pickup Time'}</small><b>${esc(o.time)}</b></div><div><small>💰 Total${on ? '' : dlv ? ' (pay on delivery)' : ' (pay at pickup)'}</small><b>${peso(o.total)}</b></div><div><small>💳 Payment</small><b>${esc(payLabel(o))}${on ? ' · ref ' + esc(o.payref) : ''}</b></div></div>
   <a class="btn full" href="#orders" style="margin-bottom:12px">Track My Order</a><a class="btn full ghost" href="#home">Back to Home</a></div>`;
}

/* =====================================================================
   MY ORDERS (updates live when the admin changes a status)
   ===================================================================== */
let seenStatus = {};
function renderOrders() {
  if (!isCust()) {
    $('#olist').innerHTML = `<div class="none"><p>Log in to see your orders.</p><button class="btn" id="oLogin">Log In / Sign Up</button></div>`;
    return;
  }
  const list = DB.orders().filter(o => o.user === sess.username);
  $('#olist').innerHTML = list.length ? list.map(o => {
    const changed = seenStatus[o.id] && seenStatus[o.id] !== o.status;
    seenStatus[o.id] = o.status;
    const pre = o.type === 'preorder', dlv = o.type === 'delivery';
    return `<div class="oc ${changed ? 'fresh' : ''}" data-id="${esc(o.id)}"><div class="h"><div><b>${esc(o.id)}</b><small>Placed ${new Date(o.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${dlv ? '🛵 Delivery' : pre ? '📅 Pre-order ' + nice(o.date) + ', ' + esc(o.time) : '🏃 Pickup · ' + esc(o.time)}</small></div><span class="tagS s-${o.status}">${o.status}</span></div>
     ${o.status === 'Cancelled' ? '' : stepper(o)}
     <ul>${o.items.map(i => `<li>${i.qty}× ${esc(i.name)}</li>`).join('')}</ul>${o.note ? `<small>📝 ${esc(o.note)}</small>` : ''}
     ${dlv ? `<small>📍 ${esc(DB.addrText(o.delivery))}</small>` : ''}<small>💳 ${esc(payLabel(o))} ${payTag(o)}</small>
     <div class="f"><b>${peso(o.total)}</b><div class="acts">${o.status === 'Pending' ? `<button class="btn sm ghost" data-cancel="${esc(o.id)}">Cancel order</button>` : ''}<button class="btn sm" data-again="${esc(o.id)}">Order again</button></div></div></div>`;
  }).join('') : '<div class="none">No orders yet. <a href="#menu">Start one →</a></div>';
}
document.addEventListener('click', async e => {
  if (e.target.closest('#oLogin')) return UI.openAuth({ mode: 'login', onSuccess: s => afterLogin(s) });
  const c = e.target.closest('[data-cancel]');
  if (c) {
    const o = DB.orders().find(x => x.id === c.dataset.cancel);
    if (o && o.status === 'Pending' && await UI.confirm('Cancel this order?', `${o.id} will be cancelled. This can’t be undone.`, 'Yes, cancel it', true)) {
      DB.setStatus(o.id, 'Cancelled');
      DB.addNotif({ type: 'order', title: 'Order cancelled ' + o.id, text: `${o.name} cancelled their order.`, ref: o.id });
      toast('Order cancelled.');
    }
  }
  const a = e.target.closest('[data-again]');
  if (a) {
    const o = DB.orders().find(x => x.id === a.dataset.again); if (!o) return;
    let n = 0; o.items.forEach(i => { const it = byId(i.id); if (it && it.available) { const l = cart.find(x => x.id === i.id); if (l) l.qty = Math.min(20, l.qty + i.qty); else cart.push({ id: i.id, qty: i.qty }); n++; } });
    saveCart(); drawCart(); if (n) { toast('Items added to your cart 💕'); openCart(true); } else toast('Those items are not available right now.');
  }
});

/* =====================================================================
   ABOUT / CONTACT
   ===================================================================== */
$('#cf').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, el = f.elements;
  const v = { name: el.name.value.trim(), email: el.email.value.trim(), subject: el.subject.value, message: el.message.value.trim() };
  const er = { name: v.name ? '' : 'Please enter your name.', email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? '' : 'Please enter a valid email.', subject: v.subject ? '' : 'Please choose a subject.', message: v.message.length >= 5 ? '' : 'Please write a short message.' };
  let ok = true;
  Object.keys(er).forEach(k => { const fl = f.querySelector(`[data-f="${k}"]`); fl.classList.toggle('bad', !!er[k]); fl.querySelector('.e').textContent = er[k]; if (er[k]) ok = false; });
  if (!ok) return;
  DB.addNotif({ type: 'message', title: `${v.subject} · ${v.name}`, text: v.message.slice(0, 140), detail: v.message, from: v.name, email: v.email });
  f.reset(); prefillContact(); toast('Message sent! We’ll get back to you soon 💌');
});
function prefillContact() { const u = me(); if (u) { $('#cfName').value = u.name; $('#cfEmail').value = u.email || ''; } }

/* =====================================================================
   ROUTER
   ===================================================================== */
const PAGES = ['home', 'menu', 'checkout', 'confirmed', 'orders', 'about', 'contact'];
function route() {
  closePops();
  const parts = location.hash.slice(1).split('/'); let p = PAGES.includes(parts[0]) ? parts[0] : 'home';
  if (p === 'menu') cat = parts[1] || 'all';
  if (p === 'confirmed' && !isCust()) p = 'home';
  if (p === 'checkout' && sess && sess.role === 'admin') { toast('Admins can’t place orders. Please log in with a customer account.'); p = 'menu'; }
  const changed = p !== curPage || firstRender;
  curPage = p; updateBar();
  $$('.page').forEach(s => { s.classList.toggle('on', s.id === p); if (s.id === p && changed) { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); } });
  $$('nav.main a').forEach(a => a.classList.toggle('on', a.dataset.p === p));
  renderCurrent(parts);
  if (changed) scrollTo({ top: 0, behavior: 'instant' });
  if (p === 'checkout' && !isCust()) {                              // guests can't place orders: show the pop-up
    UI.openAuth({ mode: 'login', reason: 'Please log in or sign up to place your order. Your cart will be waiting for you! 🛒',
      onSuccess: s => { afterLogin(s); renderCheckout(); }, onCancel: () => { location.hash = '#menu'; } });
  }
  firstRender = false;
}
function renderCurrent(parts) {
  parts = parts || location.hash.slice(1).split('/');
  if (curPage === 'home') renderHome();
  if (curPage === 'menu') renderMenu();
  if (curPage === 'checkout') { syncCO(); renderCheckout(); }
  if (curPage === 'confirmed') renderConfirmed(parts[1]);
  if (curPage === 'orders') renderOrders();
  if (curPage === 'contact') prefillContact();
}
addEventListener('hashchange', route);

/* =====================================================================
   LIVE UPDATES (admin changes menu / orders / settings in another tab)
   ===================================================================== */
let lastN = Date.now(), tm;
const dirty = new Map();
DB.on((k, remote) => {
  if (k === 'reset') return location.reload();
  dirty.set(k, (dirty.get(k) || false) || remote);
  clearTimeout(tm);
  tm = setTimeout(() => {
    const has = k2 => dirty.has(k2), ks = Array.from(dirty.keys()), cartKey = 'cart.' + ckey(), cartRemote = dirty.get(cartKey);
    dirty.clear();
    if (ks.includes('reset')) return;
    if (has('menu') || ks.includes('menu')) { MENU = DB.menu(); drawCart(); renderCurrent(); }
    if (ks.includes('settings')) { S = UI.applyBrand(); paintAnnounce(); $('#heroImg').src = S.homeHero; if (curPage === 'checkout') { syncCO(); renderCheckout(); } }
    if (ks.includes('orders') && (curPage === 'orders' || curPage === 'home')) renderCurrent();
    if (ks.includes('users') && sess && !Auth.valid()) { Auth.logout(false); sess = null; cart = DB.cart('guest'); paintUser(); drawCart(); toast('Your account is no longer active.'); renderCurrent(); }
    if (ks.includes('cnotifs') && isCust()) {
      paintBell();
      const fresh = DB.cnotifs(sess.username).filter(n => !n.read && n.at > lastN);
      if (fresh.length) { toast(`🔔 ${fresh[0].title}: ${fresh[0].text}`); lastN = Math.max(...fresh.map(n => n.at)); }
    }
    if (ks.includes(cartKey) && cartRemote) { cart = DB.cart(ckey()); drawCart(); }
  }, 60);
});

/* =====================================================================
   START
   ===================================================================== */
$('#heroImg').src = S.homeHero;
paintAnnounce(); paintUser(); drawCart(); prefillContact();
DB.orders().forEach(o => { seenStatus[o.id] = o.status; });
route();
setInterval(() => { if (isCust()) paintBell(); }, 60000);
})();
