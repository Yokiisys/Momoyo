/* =====================================================================
   MOMOYO data layer
   Everything is kept in the browser's localStorage, so the customer site
   and the admin panel read and write the SAME data. When a customer places
   an order in one tab, the admin panel in another tab sees it instantly.
   (A real shop would replace this file with calls to a server/database.)
   ===================================================================== */
(function (w) {
  'use strict';
  var P = 'momoyo.';
  var listeners = [];

  /* ---------- tiny event bus (local changes + changes from other tabs) ---------- */
  function emit(key, remote) {
    listeners.slice().forEach(function (f) { try { f(key, !!remote); } catch (e) { console.error(e); } });
  }
  function on(fn) { listeners.push(fn); }
  w.addEventListener('storage', function (e) {
    if (e.key && e.key.indexOf(P) === 0) emit(e.key.slice(P.length), true);
  });

  function read(k, d) {
    try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function write(k, v) {
    try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { emit('quota'); return false; }
    emit(k); return true;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- fixed lists ---------- */
  var CATS = [
    { id: 'ice',    name: 'Ice Cream',            emoji: '🍦', type: 'dessert' },
    { id: 'milk',   name: 'Milk Tea',             emoji: '🧋', type: 'drink' },
    { id: 'fruit',  name: 'Fruit Tea',            emoji: '🍹', type: 'drink' },
    { id: 'coffee', name: 'Coffee',               emoji: '☕', type: 'drink' },
    { id: 'jumbo',  name: 'Jumbo Series',         emoji: '🥤', type: 'drink' },
    { id: 'waffle', name: 'Egg Waffle',           emoji: '🧇', type: 'dessert' },
    { id: 'yo',     name: 'Yo!Flip Series',       emoji: '🍧', type: 'dessert' },
    { id: 'baby',   name: 'Baby Yo!Flip Series',  emoji: '🍨', type: 'dessert' },
    { id: 'sundae', name: 'Sundae Series',        emoji: '🍒', type: 'dessert' },
    { id: 'choco',  name: 'Choco Bestie Series',  emoji: '🍫', type: 'drink' },
    { id: 'water',  name: 'Watermelon Series',    emoji: '🍉', type: 'drink' },
    { id: 'pud',    name: 'Pudding Series',       emoji: '🍮', type: 'dessert' },
    { id: 'pas',    name: 'MOMOYO Pastries',      emoji: '🥟', type: 'dessert' }
  ];
  var STATUSES = ['Pending', 'Preparing', 'Ready', 'Delivering', 'Completed', 'Cancelled'];
  var FLOW = ['Pending', 'Preparing', 'Ready', 'Completed'];
  var FLOW_DELIVERY = ['Pending', 'Preparing', 'Delivering', 'Completed'];
  /* delivery orders skip "Ready" and go through "Delivering" instead */
  function flowFor(o) { return o && o.type === 'delivery' ? FLOW_DELIVERY : FLOW; }
  var PAY = { cash: 'Cash on Pickup', cod: 'Cash on Delivery', gcash: 'GCash', maya: 'Maya' };
  var TYPES = { pickup: 'Pickup', preorder: 'Pre-Order', delivery: 'Delivery' };
  var isOnline = function (m) { return m === 'gcash' || m === 'maya'; };
  /* unpaid | verifying (online, waiting for the admin) | paid | rejected */
  function payState(o) {
    if (o.payStatus) return o.payStatus;
    if (isOnline(o.pay)) return 'verifying';
    return o.status === 'Completed' ? 'paid' : 'unpaid';
  }
  function addrText(a) {
    if (!a) return '';
    return [a.street, a.barangay, a.city].filter(Boolean).join(', ') + (a.landmark ? ' (' + a.landmark + ')' : '');
  }
  function mapUrl(a) {
    if (!a) return '';
    if (a.lat != null && a.lng != null) return 'https://www.google.com/maps?q=' + a.lat + ',' + a.lng;
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addrText(a));
  }

  function im(name) { return 'images/' + name + '.webp'; }

  /* name, price, category, image file — the starting menu (editable later in Admin → Menu Management) */
  var SEED = [
    ['MOMO Ice Cream Original', 79, 'ice', 'momo-ice-cream-original'],
    ['Choco Ice Cream Cone', 79, 'ice', 'choco-ice-cream-cone'],
    ['Matcha Ice Cream Cone', 79, 'ice', 'matcha-ice-cream-cone'],
    ['Choco Mix Ice Cream Cone', 89, 'ice', 'choco-mix-ice-cream-cone'],
    ['Super Milk Tea', 99, 'milk', 'super-milk-tea'],
    ['Brown Sugar Boba Milk Tea', 109, 'milk', 'brown-sugar-boba-milk-tea'],
    ['Oreo Milk Tea', 109, 'milk', 'oreo-milk-tea'],
    ['Choco Ice Cream Milk Tea', 119, 'milk', 'choco-ice-cream-milk-tea'],
    ['Pudding Boba Milk Tea', 109, 'milk', 'pudding-boba-milk-tea'],
    ['Fresh Lemon Black Tea', 89, 'fruit', 'fresh-lemon-black-tea'],
    ['Fresh Lemon Green Tea', 89, 'fruit', 'fresh-lemon-green-tea'],
    ['Fresh Squeezed Lemonade', 89, 'fruit', 'fresh-squeezed-lemonade'],
    ['Mango Juice', 89, 'fruit', 'mango-juice'],
    ['Mango Passion Boom', 119, 'fruit', 'mango-passion-boom'],
    ['Passion Crystal Boom', 119, 'fruit', 'passion-crystal-boom'],
    ['Iced Americano', 89, 'coffee', 'iced-americano'],
    ['Iced Coconut Latte', 109, 'coffee', 'iced-coconut-latte'],
    ['Iced Oreo Latte', 119, 'coffee', 'iced-oreo-latte'],
    ['Iced Coffee Float', 129, 'coffee', 'iced-coffee-float'],
    ['Iced Mocha Smoothie', 129, 'coffee', 'iced-mocha-smoothie'],
    ['Affogato', 129, 'coffee', 'affogato'],
    ['Jumbo Milk Tea', 129, 'jumbo', 'jumbo-milk-tea'],
    ['Jumbo Fruit Tea', 129, 'jumbo', 'jumbo-fruit-tea'],
    ['Jumbo Pudding Milk Tea', 139, 'jumbo', 'jumbo-pudding-milk-tea'],
    ['Egg Waffle Original', 109, 'waffle', 'egg-waffle-original'],
    ['Egg Waffle Chocolate', 119, 'waffle', 'egg-waffle-chocolate'],
    ['Egg Waffle Strawberry', 119, 'waffle', 'egg-waffle-strawberry'],
    ['Egg Waffle Mango', 119, 'waffle', 'egg-waffle-mango'],
    ['Egg Waffle Oreo', 129, 'waffle', 'egg-waffle-oreo'],
    ['Yo!Flip Mango', 99, 'yo', 'yoflip-mango'],
    ['Yo!Flip Peach', 99, 'yo', 'yoflip-peach'],
    ['Yo!Flip Strawberry', 99, 'yo', 'yoflip-strawberry'],
    ['Yo!Flip Oreo', 109, 'yo', 'yoflip-oreo'],
    ['Baby Yo!Flip Chocolate', 89, 'baby', 'baby-yoflip-chocolate'],
    ['Baby Yo!Flip Mango', 89, 'baby', 'baby-yoflip-mango'],
    ['Baby Yo!Flip Oreo', 99, 'baby', 'baby-yoflip-oreo'],
    ['Baby Yo!Flip Strawberry', 89, 'baby', 'baby-yoflip-strawberry'],
    ['Strawberry Sundae', 99, 'sundae', 'strawberry-sundae'],
    ['Chocolate Sundae', 99, 'sundae', 'chocolate-sundae'],
    ['Mango Sundae', 99, 'sundae', 'mango-sundae'],
    ['Oreo Sundae', 109, 'sundae', 'oreo-sundae'],
    ['Vanilla Fruit Sundae', 109, 'sundae', 'vanilla-fruit-sundae'],
    ['Choco Fruit Sundae', 119, 'sundae', 'choco-fruit-sundae'],
    ['Matcha Fruit Sundae', 119, 'sundae', 'matcha-fruit-sundae'],
    ['Choco Mix Sundae', 119, 'sundae', 'choco-mix-sundae'],
    ['Brown Sugar Boba Sundae', 129, 'sundae', 'brown-sugar-boba-sundae'],
    ['Matcha Boba Sundae', 129, 'sundae', 'matcha-boba-sundae'],
    ['Chocobara', 109, 'choco', 'chocobara'],
    ['Watermelon Juice', 99, 'water', 'watermelon-juice'],
    ['Watermelon Milk', 109, 'water', 'watermelon-milk'],
    ['Watermelon Smoothie', 119, 'water', 'watermelon-smoothie'],
    ['Milky Mango Pudding', 89, 'pud', 'milky-mango-pudding'],
    ['Pudding Sundae', 99, 'pud', 'pudding-sundae'],
    ['Choco Pudding Sundae', 109, 'pud', 'choco-pudding-sundae'],
    ['Egg Tart', 79, 'pas', 'egg-tart'],
    ['Donut Sugar Glaze', 69, 'pas', 'donut-sugar-glaze'],
    ['Donut Chocolate Sprinkles', 79, 'pas', 'donut-chocolate-sprinkles'],
    ['Donut Strawberry', 79, 'pas', 'donut-strawberry'],
    ['Donut Oreo', 89, 'pas', 'donut-oreo'],
    ['Donut Matcha', 89, 'pas', 'donut-matcha'],
    ['Donut Peanut Butter', 89, 'pas', 'donut-peanut-butter'],
    ['Donut Rainbow', 89, 'pas', 'donut-rainbow'],
    ['Donut Almond', 89, 'pas', 'donut-almond'],
    ['Donut Magnum', 99, 'pas', 'donut-magnum'],
    ['Donut White Oreo', 99, 'pas', 'donut-white-oreo'],
    ['Donut Chocolate Crunch', 99, 'pas', 'donut-chocolate-crunch'],
    ['Donut Chocolate Dirty', 99, 'pas', 'donut-chocolate-dirty']
  ];
  /* a few starting deals / limited items / favourites so the home page is not empty on day one */
  var LIMITED = ['matcha-boba-sundae', 'mango-passion-boom', 'passion-crystal-boom', 'brown-sugar-boba-sundae'];
  var DEALS = { 'super-milk-tea': 15, 'egg-tart': 10, 'yoflip-mango': 10, 'donut-sugar-glaze': 20 };
  var PICKS = ['brown-sugar-boba-milk-tea', 'momo-ice-cream-original', 'oreo-milk-tea', 'egg-waffle-original', 'donut-strawberry', 'watermelon-smoothie'];

  function defaultMenu() {
    return SEED.map(function (r) {
      return { id: r[3], name: r[0], price: r[1], cat: r[2], img: im(r[3]), available: true,
               limited: LIMITED.indexOf(r[3]) > -1, discount: DEALS[r[3]] || 0, pick: PICKS.indexOf(r[3]) > -1 };
    });
  }

  /* every image shipped in /images, for the image picker in the admin panel */
  var LIBRARY = SEED.map(function (r) { return { img: im(r[3]), name: r[0] }; });

  function defaultSettings() {
    return {
      name: 'MOMOYO',
      tagline: 'Japanese Milk Tea & Desserts',
      logo: 'images/momoyo_logo.jpg',
      phone: '+63 918 345 6789',
      email: 'hello@momoyo.ph',
      address: 'Sandawa Branch, Davao City, Davao del Sur, Philippines',
      open: '10:00', close: '21:00',
      social: { facebook: 'https://facebook.com', instagram: 'https://instagram.com', tiktok: 'https://tiktok.com', youtube: 'https://youtube.com' },
      acceptOrders: true, prepMinutes: 15, sound: true,
      deliveryEnabled: true, deliveryFee: 0,
      payments: { gcash: { number: '', name: '' }, maya: { number: '', name: '' } },
      announce: '🌸 Pre-order ahead and skip the line. Pick up at our Sandawa Branch!',
      homeHero: im('momo-ice-cream-original'),
      slides: [
        ['momo-ice-cream-original', 'Momo Ice Cream'], ['super-milk-tea', 'Super Milk Tea'], ['yoflip-mango', 'YoFlip Mango'],
        ['egg-waffle-original', 'Egg Waffle'], ['donut-strawberry', 'Strawberry Donut'], ['brown-sugar-boba-milk-tea', 'Brown Sugar Boba'],
        ['strawberry-sundae', 'Strawberry Sundae'], ['mango-passion-boom', 'Mango Passion Boom'], ['matcha-boba-sundae', 'Matcha Boba Sundae'],
        ['watermelon-smoothie', 'Watermelon Smoothie'], ['donut-rainbow', 'Rainbow Donut'], ['egg-tart', 'Egg Tart']
      ].map(function (s) { return { img: im(s[0]), caption: s[1] }; })
    };
  }

  /* ---------- menu ---------- */
  function menu() { return read('menu', null) || defaultMenu(); }
  function saveMenu(list) { return write('menu', list); }
  function item(id) { return menu().filter(function (m) { return m.id === id; })[0] || null; }
  function price(it) { return Math.max(0, Math.round(it.price * (1 - (it.discount || 0) / 100))); }

  /* ---------- settings ---------- */
  function settings() {
    var d = defaultSettings(), s = read('settings', {}) || {};
    var out = Object.assign({}, d, s);
    out.social = Object.assign({}, d.social, s.social || {});
    var sp = s.payments || {};
    out.payments = { gcash: Object.assign({}, d.payments.gcash, sp.gcash), maya: Object.assign({}, d.payments.maya, sp.maya) };
    return out;
  }
  function saveSettings(patch) {
    var cur = read('settings', {}) || {};
    var next = Object.assign({}, cur, patch);
    if (patch.social) next.social = Object.assign({}, cur.social || {}, patch.social);
    if (patch.payments) { var cp = cur.payments || {}; next.payments = { gcash: Object.assign({}, cp.gcash, patch.payments.gcash), maya: Object.assign({}, cp.maya, patch.payments.maya) }; }
    return write('settings', next);
  }

  /* ---------- users (customers) ---------- */
  function users() { return read('users', []); }
  function saveUsers(l) { return write('users', l); }

  /* ---------- orders ---------- */
  function orders() { return read('orders', []); }
  function saveOrders(l) { return write('orders', l); }

  function pad(n, l) { return String(n).padStart(l || 2, '0'); }
  function ymd(d) { return d.getFullYear() + '' + pad(d.getMonth() + 1) + pad(d.getDate()); }

  /* o: {user,name,phone,type,date,time,note,pay,items:[{id,name,price,orig,qty,cat}]} */
  function placeOrder(o) {
    var list = orders(), now = new Date(), day = ymd(now);
    var seq = list.filter(function (x) { return x.id.indexOf('MYO-' + day) === 0; }).length + 1;
    var subtotal = o.items.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
    var fee = Number(o.fee) || 0;
    var order = Object.assign({}, o, {
      id: 'MYO-' + day + '-' + pad(seq, 3), subtotal: subtotal, fee: fee, total: subtotal + fee,
      payStatus: isOnline(o.pay) ? 'verifying' : 'unpaid',
      status: 'Pending', createdAt: now.getTime(), history: [{ s: 'Pending', at: now.getTime() }]
    });
    list.unshift(order);
    if (!saveOrders(list)) return null;
    var count = order.items.reduce(function (s, l) { return s + l.qty; }, 0);
    addNotif({ type: 'order', title: 'New order ' + order.id, text: order.name + ' ordered ' + count + ' item' + (count > 1 ? 's' : '') + ' · ₱' + order.total.toLocaleString('en-PH') + ' · ' + TYPES[order.type] + ' · ' + PAY[order.pay], ref: order.id });
    if (isOnline(order.pay)) addNotif({ type: 'order', title: 'Payment to verify · ' + order.id, text: PAY[order.pay] + ' ref ' + (order.payref || '—') + ' · ₱' + order.total.toLocaleString('en-PH'), ref: order.id });
    return order;
  }

  function setStatus(id, status) {
    var list = orders(), o = list.filter(function (x) { return x.id === id; })[0];
    if (!o || o.status === status) return o;
    o.status = status;
    if (status === 'Completed' && (o.pay === 'cash' || o.pay === 'cod')) o.payStatus = 'paid';
    (o.history = o.history || []).push({ s: status, at: Date.now() });
    saveOrders(list);
    if (o.user) {
      var msg = {
        Preparing: 'We are preparing your order now. 🧋',
        Ready: o.type === 'preorder' ? 'Your pre-order is ready for pickup! 🎉' : 'Your order is ready for pickup! 🎉',
        Delivering: 'Your order is out for delivery! 🛵',
        Completed: 'Order completed. Thank you for choosing MOMOYO! 💕',
        Cancelled: 'Your order was cancelled. Contact us if you have questions.',
        Pending: 'Your order is back in the queue.'
      }[status];
      addCNotif({ user: o.user, title: o.id + ' · ' + status, text: msg, ref: o.id });
    }
    return o;
  }

  /* admin confirms (or rejects) an online payment */
  function setPayStatus(id, st) {
    var list = orders(), o = list.filter(function (x) { return x.id === id; })[0];
    if (!o || o.payStatus === st) return o;
    o.payStatus = st; saveOrders(list);
    if (o.user) addCNotif({ user: o.user, title: o.id + ' · payment ' + (st === 'paid' ? 'confirmed' : st), text: st === 'paid' ? 'We received your ' + PAY[o.pay] + ' payment. Thank you! ✅' : 'We could not verify your payment. Please contact us.', ref: o.id });
    return o;
  }

  /* ---------- notifications ---------- */
  function notifs() { return read('notifs', []); }
  function addNotif(n) {
    var l = notifs();
    l.unshift(Object.assign({ id: uid(), at: Date.now(), read: false }, n));
    write('notifs', l.slice(0, 200));
  }
  function saveNotifs(l) { return write('notifs', l); }
  function cnotifs(user) { return read('cnotifs', []).filter(function (n) { return n.user === user; }); }
  function addCNotif(n) {
    var l = read('cnotifs', []);
    l.unshift(Object.assign({ id: uid(), at: Date.now(), read: false }, n));
    write('cnotifs', l.slice(0, 300));
  }
  function markCRead(user) {
    var l = read('cnotifs', []), ch = false;
    l.forEach(function (n) { if (n.user === user && !n.read) { n.read = true; ch = true; } });
    if (ch) write('cnotifs', l);
  }

  /* ---------- carts (one per signed-in customer, plus a guest cart) ---------- */
  function cart(key) { return read('cart.' + key, []); }
  function saveCart(key, c) { return write('cart.' + key, c); }

  /* ---------- demo data (so the admin charts can be previewed) ---------- */
  var DEMO_ADDR = [
    { street: 'Blk 4 Lot 12, Sampaguita St.', barangay: 'Buhangin', city: 'Davao City', landmark: 'Near the basketball court' },
    { street: '23 Rizal Ave.', barangay: 'Poblacion', city: 'Davao City', landmark: 'Green gate' },
    { street: 'Unit 5B, Bayview Residences', barangay: 'Matina', city: 'Davao City', landmark: '' },
    { street: '88 Mabini St.', barangay: 'Talomo', city: 'Davao City', landmark: 'Beside the sari-sari store' }
  ];
  var DEMO_NAMES = ['Juan Dela Cruz', 'Maria Santos', 'Kim Tan', 'Angela Reyes', 'Paolo Garcia', 'Bea Villanueva', 'Mark Lim', 'Sofia Cruz', 'Carlo Mendoza', 'Nina Flores', 'Jules Bautista', 'Ria Navarro'];
  function rnd(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
  function seedDemo() {
    clearDemo();
    var us = users(), os = orders(), m = menu().filter(function (x) { return x.available; });
    if (!m.length) return 0;
    var demoUsers = DEMO_NAMES.map(function (n, i) {
      var un = 'demo.' + n.toLowerCase().replace(/[^a-z]+/g, '.');
      return { id: uid() + i, username: un, name: n, email: un + '@example.com', phone: '09' + rnd(100000000, 999999999), hash: 'demo', salt: 'demo',
               joined: Date.now() - rnd(1, 60) * 864e5, blocked: false, demo: true };
    });
    us = us.concat(demoUsers); saveUsers(us);
    var DAY = 864e5, made = [], perDay = {};
    for (var i = 0; i < 150; i++) {
      var back = Math.min(59, Math.floor(Math.pow(Math.random(), 1.35) * 60));          // more recent days busier
      var t = new Date(Date.now() - back * DAY); t.setHours(rnd(10, 20), rnd(0, 59), rnd(0, 59), 0);
      if (t.getTime() > Date.now()) t = new Date(Date.now() - rnd(1, 90) * 6e4);
      var u = demoUsers[rnd(0, demoUsers.length - 1)], lines = [], n = rnd(1, 3);
      for (var j = 0; j < n; j++) {
        var it = m[Math.floor(Math.pow(Math.random(), 1.6) * m.length)];
        var ex = lines.filter(function (l) { return l.id === it.id; })[0];
        if (ex) ex.qty++; else lines.push({ id: it.id, name: it.name, price: price(it), orig: it.price, qty: rnd(1, 2), cat: it.cat });
      }
      var sub = lines.reduce(function (s, l) { return s + l.price * l.qty; }, 0), d = ymd(t);
      perDay[d] = (perDay[d] || 0) + 1;
      var old = back > 0, r = Math.random();
      var status = old ? (r < .93 ? 'Completed' : 'Cancelled') : ['Pending', 'Preparing', 'Ready', 'Completed'][rnd(0, 3)];
      var rr = Math.random(), kind = rr < .3 ? 'preorder' : rr < .55 ? 'delivery' : 'pickup', pre = kind === 'preorder', dlv = kind === 'delivery';
      var payk = dlv ? (Math.random() < .35 ? ['gcash', 'maya'][rnd(0, 1)] : 'cod') : (Math.random() < .2 ? 'gcash' : 'cash'), online = isOnline(payk);
      if (dlv && status === 'Ready') status = 'Delivering';
      made.push({ id: 'MYO-' + d + '-D' + pad(perDay[d], 3), user: u.username, name: u.name, phone: u.phone, type: kind,
        date: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()), time: pre ? '2:00 PM - 3:00 PM' : 'ASAP', note: '', pay: payk, payref: online ? String(rnd(1000000000, 9999999999)) : '', payStatus: online ? (status === 'Cancelled' ? 'rejected' : (status === 'Completed' ? 'paid' : 'verifying')) : (status === 'Completed' ? 'paid' : 'unpaid'), delivery: dlv ? DEMO_ADDR[rnd(0, DEMO_ADDR.length - 1)] : null, fee: 0,
        items: lines, subtotal: sub, total: sub, status: status, createdAt: t.getTime(), history: [{ s: 'Pending', at: t.getTime() }, { s: status, at: t.getTime() + 9e5 }], demo: true });
    }
    write('orders', made.concat(os).sort(function (a, b) { return b.createdAt - a.createdAt; }));
    return made.length;
  }
  function clearDemo() {
    saveUsers(users().filter(function (u) { return !u.demo; }));
    saveOrders(orders().filter(function (o) { return !o.demo; }));
  }
  function resetAll() {
    Object.keys(localStorage).filter(function (k) { return k.indexOf(P) === 0; }).forEach(function (k) { localStorage.removeItem(k); });
    emit('reset');
  }

  w.MomoyoDB = {
    on: on, read: read, write: write, uid: uid, CATS: CATS, STATUSES: STATUSES, FLOW: FLOW, flowFor: flowFor, PAY: PAY, TYPES: TYPES, isOnline: isOnline, payState: payState, addrText: addrText, mapUrl: mapUrl, setPayStatus: setPayStatus, LIBRARY: LIBRARY,
    menu: menu, saveMenu: saveMenu, item: item, price: price,
    settings: settings, saveSettings: saveSettings,
    users: users, saveUsers: saveUsers, orders: orders, saveOrders: saveOrders, placeOrder: placeOrder, setStatus: setStatus,
    notifs: notifs, addNotif: addNotif, saveNotifs: saveNotifs, cnotifs: cnotifs, addCNotif: addCNotif, markCRead: markCRead,
    cart: cart, saveCart: saveCart, seedDemo: seedDemo, clearDemo: clearDemo, resetAll: resetAll,
    cat: function (id) { return CATS.filter(function (c) { return c.id === id; })[0] || { id: id, name: 'Other', emoji: '🍴', type: 'dessert' }; }
  };
})(window);
