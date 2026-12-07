/* =====================================================================
   MOMOYO admin panel — Menu Management, Users, Settings
   ===================================================================== */
(() => {
'use strict';
const { views: V, DB, UI, esc, peso, toast, $, $$, state } = ADM;
const Auth = MomoyoAuth;
const mf = { cat: 'all' };

/* ---------- image picker (built-in photos + upload) ---------- */
function pickImage() {
  return new Promise(res => {
    const custom = DB.menu().filter(m => m.img.startsWith('data:')).map(m => ({ img: m.img, name: m.name }));
    const lib = custom.concat(DB.LIBRARY);
    const dl = UI.dialog(`<h2>Choose an image</h2><p class="sub">Pick one of the MOMOYO photos or upload your own (JPG / PNG / WebP).</p>
      <div class="pickgrid">${lib.map((l, i) => `<button type="button" data-i="${i}" title="${esc(l.name)}"><img loading="lazy" src="${esc(l.img)}" alt="${esc(l.name)}"></button>`).join('')}</div>
      <div class="row-btns" style="justify-content:space-between"><label class="btn ghost" style="cursor:pointer">⬆ Upload from computer<input type="file" accept="image/*" hidden id="pf"></label><button class="btn ghost" data-x="c">Cancel</button></div>`, { cls: 'wide', onClose: v => res(v || null) });
    dl.box.addEventListener('click', e => {
      const b = e.target.closest('[data-i]'); if (b) return dl.close(lib[+b.dataset.i].img);
      if (e.target.closest('[data-x]')) dl.close(null);
    });
    $('#pf', dl.box).addEventListener('change', async e => {
      try { const d = await UI.resizeImage(e.target.files[0], 520); dl.close(d); } catch (err) { toast(err.message); }
    });
  });
}

/* =====================================================================
   MENU MANAGEMENT
   ===================================================================== */
V.menu = root => {
  const all = DB.menu(), q = state.menuQ.toLowerCase();
  const list = all.filter(m => (mf.cat === 'all' || m.cat === mf.cat) && (!q || m.name.toLowerCase().includes(q)));
  const sw = (on, attr) => `<label class="sw"><input type="checkbox" ${on ? 'checked' : ''} ${attr}><i></i></label>`;
  root.innerHTML = `<div class="hero"><div><h1>Menu Management</h1><p>Add, edit, remove items and change prices. Changes show on the customer site right away.</p></div><button class="btn" id="addItem">+ Add Item</button></div>
  <div class="mini"><div class="card"><small>Menu items</small><b>${all.length}</b></div><div class="card"><small>Available</small><b>${all.filter(m => m.available).length}</b></div><div class="card"><small>On deal</small><b>${all.filter(m => m.discount > 0).length}</b></div><div class="card"><small>Limited edition</small><b>${all.filter(m => m.limited).length}</b></div></div>
  <div class="tools"><input class="inp" id="mq" type="search" placeholder="Search menu…" value="${esc(state.menuQ)}" aria-label="Search menu"><select class="sel" id="mcat" aria-label="Category"><option value="all">All categories</option>${DB.CATS.map(c => `<option value="${c.id}" ${mf.cat === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}</select><span class="grow"></span><small class="mut">${list.length} shown</small></div>
  <div class="card panel">${list.length ? `<div class="tw"><table><thead><tr><th>Item</th><th>Category</th><th>Price (₱)</th><th>Deal %</th><th>Final</th><th>Limited</th><th>Available</th><th></th></tr></thead><tbody>
   ${list.map(m => `<tr><td><div class="cellrow"><img class="thumb" src="${esc(m.img)}" alt=""><b>${esc(m.name)}</b></div></td><td>${DB.cat(m.cat).emoji} ${esc(DB.cat(m.cat).name)}</td>
   <td><input class="num" type="number" min="1" max="9999" step="1" value="${m.price}" data-f="price" data-id="${esc(m.id)}" aria-label="Price of ${esc(m.name)}"></td>
   <td><input class="num" type="number" min="0" max="90" step="1" value="${m.discount || 0}" data-f="discount" data-id="${esc(m.id)}" style="width:64px" aria-label="Discount of ${esc(m.name)}"></td>
   <td class="nw"><b>${peso(DB.price(m))}</b></td><td>${sw(m.limited, `data-f="limited" data-id="${esc(m.id)}" aria-label="Limited edition"`)}</td><td>${sw(m.available, `data-f="available" data-id="${esc(m.id)}" aria-label="Available"`)}</td>
   <td><div class="acts"><button class="ibtn" data-edit="${esc(m.id)}">Edit</button><button class="ibtn red" data-del="${esc(m.id)}">Remove</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>No items found</b>Try another search, or add a new item.</div>'}</div>`;
};
function openItem(id) {
  const old = id ? DB.item(id) : null;
  const m = Object.assign({ name: '', cat: 'milk', price: 99, discount: 0, img: '', available: true, limited: false }, old || {});
  let img = m.img;
  const dl = UI.dialog(`<h2>${old ? 'Edit item' : 'Add new item'}</h2>
   <form id="itf" novalidate><div class="imgrow" style="margin:8px 0"><img id="itImg" src="${esc(img || UI.PLACEHOLDER)}" alt=""><div><button type="button" class="btn sm ghost" id="itPick">Choose image</button><p class="note" style="margin:6px 0 0">Square photos look best.</p></div></div>
   <div class="fld" data-f="name"><label>Item name</label><input name="name" maxlength="60" value="${esc(m.name)}"><span class="e"></span></div>
   <div class="f2"><div class="fld"><label>Category</label><select name="cat">${DB.CATS.map(c => `<option value="${c.id}" ${m.cat === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}</select></div>
   <div class="fld" data-f="price"><label>Price (₱)</label><input name="price" type="number" min="1" max="9999" value="${m.price}"><span class="e"></span></div>
   <div class="fld"><label>Deal discount (%)</label><input name="discount" type="number" min="0" max="90" value="${m.discount || 0}"></div><div></div></div>
   <div class="swrow"><div><b>Available</b><small>Turn off to show “Sold out” to customers.</small></div><label class="sw"><input type="checkbox" name="available" ${m.available ? 'checked' : ''}><i></i></label></div>
   <div class="swrow"><div><b>Limited edition</b><small>Shows in the “Limited Edition” section of the home page.</small></div><label class="sw"><input type="checkbox" name="limited" ${m.limited ? 'checked' : ''}><i></i></label></div>
   <div class="row-btns"><button type="button" class="btn ghost" data-x="c">Cancel</button><button class="btn" type="submit">${old ? 'Save changes' : 'Add item'}</button></div></form>`, { cls: 'wide' });
  const f = $('#itf', dl.box);
  $('#itPick', dl.box).onclick = async () => { const p = await pickImage(); if (p) { img = p; $('#itImg', dl.box).src = p; } };
  dl.box.addEventListener('click', e => { if (e.target.closest('[data-x]')) dl.close(); });
  f.addEventListener('submit', e => {
    e.preventDefault(); const el = f.elements, name = el.name.value.trim(), price = Math.round(+el.price.value);
    const err = { name: name ? '' : 'Please enter a name.', price: price >= 1 && price <= 9999 ? '' : 'Enter a price from 1 to 9999.' };
    Object.keys(err).forEach(k => { const fl = f.querySelector(`[data-f="${k}"]`); fl.classList.toggle('bad', !!err[k]); fl.querySelector('.e').textContent = err[k]; });
    if (err.name || err.price) return;
    const list = DB.menu(), rec = { name, cat: el.cat.value, price, discount: Math.max(0, Math.min(90, Math.round(+el.discount.value || 0))), img: img || UI.PLACEHOLDER, available: el.available.checked, limited: el.limited.checked };
    if (old) Object.assign(list.find(x => x.id === old.id), rec);
    else { let nid = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; if (list.some(x => x.id === nid)) nid += '-' + Math.random().toString(36).slice(2, 5); list.unshift(Object.assign({ id: nid, pick: false }, rec)); }
    if (DB.saveMenu(list)) { toast(old ? 'Item updated ✓' : 'Item added ✓'); dl.close(); }
  });
}

/* =====================================================================
   USERS
   ===================================================================== */
V.users = root => {
  const us = DB.users(), os = DB.orders().filter(o => o.status !== 'Cancelled'), q = state.userQ.toLowerCase();
  const stat = u => { const mine = os.filter(o => o.user === u.username); return { n: mine.length, spent: mine.reduce((s, o) => s + o.total, 0) }; };
  const list = us.filter(u => !q || (u.name + u.username + (u.email || '') + (u.phone || '')).toLowerCase().includes(q)).sort((a, b) => b.joined - a.joined);
  const week = us.filter(u => u.joined > Date.now() - 7 * 864e5).length;
  root.innerHTML = `<div class="hero"><div><h1>Users</h1><p>All customer accounts and their activity.</p></div></div>
  <div class="mini"><div class="card"><small>Total customers</small><b>${us.length}</b></div><div class="card"><small>New this week</small><b>${week}</b></div><div class="card"><small>Have ordered</small><b>${new Set(os.map(o => o.user)).size}</b></div><div class="card"><small>Blocked</small><b>${us.filter(u => u.blocked).length}</b></div></div>
  <div class="tools"><input class="inp" id="uq" type="search" placeholder="Search name, username, email…" value="${esc(state.userQ)}" aria-label="Search users"></div>
  <div class="card panel">${list.length ? `<div class="tw"><table><thead><tr><th>Customer</th><th>Username</th><th>Email</th><th>Phone</th><th>Joined</th><th>Orders</th><th>Spent</th><th>Status</th><th></th></tr></thead><tbody>
   ${list.map(u => { const s = stat(u); return `<tr><td><div class="cellrow"><span class="av" style="width:36px;height:36px;font-size:16px">${esc(u.name.charAt(0).toUpperCase())}</span><b>${esc(u.name)}</b>${u.demo ? '<small>demo</small>' : ''}</div></td><td>@${esc(u.username)}</td><td>${esc(u.email || '—')}</td><td class="nw">${esc(u.phone || '—')}</td><td class="nw">${new Date(u.joined).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${s.n}</td><td class="nw">${peso(s.spent)}</td><td><span class="tag t-${u.blocked ? 'Blocked' : 'Active'}">${u.blocked ? 'Blocked' : 'Active'}</span></td>
   <td><div class="acts"><button class="ibtn" data-uview="${esc(u.username)}">View</button><button class="ibtn" data-ublock="${esc(u.username)}">${u.blocked ? 'Unblock' : 'Block'}</button><button class="ibtn red" data-udel="${esc(u.username)}">Delete</button></div></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty"><b>${us.length ? 'No matching users' : 'No customers yet'}</b>${us.length ? '' : 'Accounts appear here when customers sign up.'}</div>`}</div>`;
};
function openUser(un) {
  const u = DB.users().find(x => x.username === un); if (!u) return;
  const os = DB.orders().filter(o => o.user === un), ok = os.filter(o => o.status !== 'Cancelled');
  const dl = UI.dialog(`<h2>${esc(u.name)}</h2><p class="sub">@${esc(u.username)} · <span class="tag t-${u.blocked ? 'Blocked' : 'Active'}">${u.blocked ? 'Blocked' : 'Active'}</span></p>
   <div class="kv"><div><small>Email</small><b>${esc(u.email || '—')}</b></div><div><small>Phone</small><b>${esc(u.phone || '—')}</b></div><div><small>Joined</small><b>${new Date(u.joined).toLocaleDateString('en-US', { dateStyle: 'medium' })}</b></div><div><small>Saved address</small><b>${u.address ? esc(DB.addrText(u.address)) : '—'}</b></div><div><small>Orders / spent</small><b>${ok.length} · ${peso(ok.reduce((s, o) => s + o.total, 0))}</b></div></div>
   <h3 style="font:800 17px var(--head);color:var(--ink);margin:10px 0 4px">Order history</h3>
   ${os.length ? `<table class="itbl"><tbody>${os.slice(0, 8).map(o => `<tr><td>#${esc(o.id)}</td><td><span class="tag t-${o.status}">${o.status}</span></td><td>${peso(o.total)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">No orders yet.</p>'}
   <div class="row-btns"><button class="btn ghost" data-x="c">Close</button></div>`, { cls: 'wide' });
  dl.box.addEventListener('click', e => { if (e.target.closest('[data-x]')) dl.close(); });
}

/* =====================================================================
   SETTINGS
   ===================================================================== */
let slides = null;
function paintSlides() {
  $('#slist').innerHTML = slides.length ? slides.map((s, i) => `<div class="srow"><img src="${esc(s.img)}" alt=""><input value="${esc(s.caption)}" maxlength="40" data-cap="${i}" aria-label="Caption ${i + 1}"><button class="ibtn" data-sup="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="ibtn" data-sdn="${i}" ${i < slides.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="ibtn red" data-sdel="${i}" aria-label="Remove">✕</button></div>`).join('') : '<p class="note">No slides — the landing page will show an empty frame.</p>';
}
V.settings = root => {
  const S = DB.settings(); if (!slides) slides = S.slides.map(s => Object.assign({}, s));
  const sw = (k, on) => `<label class="sw"><input type="checkbox" data-sw="${k}" ${on ? 'checked' : ''}><i></i></label>`;
  const fl = (k, label, v, extra) => `<div class="fld"><label for="s_${k}">${label}</label><input id="s_${k}" name="${k}" value="${esc(v)}" ${extra || ''}></div>`;
  root.innerHTML = `<div class="hero"><div><h1>Settings</h1><p>Edit your store details, links, images and how ordering works.</p></div></div>
  <div class="grid2" style="align-items:start"><div>
   <form class="card setc" data-save="info"><h2>🏪 Store information</h2><p>Shown on the contact page, footer and checkout.</p>
    <div class="f2">${fl('name', 'Store name', S.name, 'maxlength="30"')}${fl('tagline', 'Tagline', S.tagline, 'maxlength="50"')}${fl('phone', 'Phone', S.phone, 'maxlength="30"')}${fl('email', 'Email', S.email, 'type="email" maxlength="60"')}${fl('open', 'Opens', S.open, 'type="time"')}${fl('close', 'Closes', S.close, 'type="time"')}</div>
    <div class="fld"><label for="s_address">Address</label><input id="s_address" name="address" value="${esc(S.address)}" maxlength="120"></div><button class="btn sm" style="margin-top:12px">Save information</button></form>
   <form class="card setc" data-save="social"><h2>🔗 Links</h2><p>Social media buttons on the site. Leave empty to hide one.</p>
    <div class="f2">${['facebook', 'instagram', 'tiktok', 'youtube'].map(k => fl(k, k[0].toUpperCase() + k.slice(1), S.social[k] || '', 'type="url" placeholder="https://"')).join('')}</div><button class="btn sm" style="margin-top:12px">Save links</button></form>
   <div class="card setc"><h2>🛒 Ordering</h2><p>Control how customers can order.</p>
    <div class="swrow"><div><b>Accepting orders</b><small>Turn off to pause all new orders (e.g. when closing early).</small></div>${sw('acceptOrders', S.acceptOrders)}</div>
    <div class="swrow"><div><b>New-order sound</b><small>Play a chime in this panel when an order arrives.</small></div>${sw('sound', S.sound)}</div>
    <form data-save="order"><div class="f2" style="margin-top:8px">${fl('prepMinutes', 'Pickup prep time (minutes)', S.prepMinutes, 'type="number" min="5" max="120"')}</div>
    <div class="fld"><label for="s_announce">Announcement bar (top of the customer site)</label><input id="s_announce" name="announce" value="${esc(S.announce)}" maxlength="120" placeholder="Leave empty to hide"></div><button class="btn sm" style="margin-top:12px">Save</button></form></div>
  </div><div>
   <form class="card setc" data-save="pay" autocomplete="off"><h2>🛵 Delivery &amp; Payments</h2><p>Cash on delivery is always on. GCash/Maya appear at checkout once you enter a number; customers send the money and type their reference number, which you verify in Orders.</p>
    <div class="swrow"><div><b>Offer delivery</b><small>Customers can choose delivery and enter their address.</small></div>${sw('deliveryEnabled', S.deliveryEnabled)}</div>
    <div class="f2">${fl('deliveryFee', 'Delivery fee (₱)', S.deliveryFee, 'type="number" min="0" max="1000"')}</div>
    <div class="f2">${fl('gcashNumber', 'GCash number', (S.payments.gcash || {}).number || '', 'maxlength="20" placeholder="09XX XXX XXXX"')}${fl('gcashName', 'GCash account name', (S.payments.gcash || {}).name || '', 'maxlength="40"')}${fl('mayaNumber', 'Maya number', (S.payments.maya || {}).number || '', 'maxlength="20" placeholder="09XX XXX XXXX"')}${fl('mayaName', 'Maya account name', (S.payments.maya || {}).name || '', 'maxlength="40"')}</div>
    <button class="btn sm" style="margin-top:12px">Save delivery &amp; payments</button></form>
   <div class="card setc"><h2>🖼 Images</h2><p>Change the logo and the big picture on the customer home page.</p>
    <div class="imgrow" style="margin-bottom:14px"><img src="${esc(S.logo)}" alt="" id="logoImg"><div><b>Logo</b><br><button class="btn sm ghost" data-pick="logo">Change logo</button></div></div>
    <div class="imgrow"><img src="${esc(S.homeHero)}" alt="" id="heroImg"><div><b>Home page hero image</b><br><button class="btn sm ghost" data-pick="homeHero">Change image</button></div></div></div>
   <div class="card setc"><h2>🎞 Landing page slideshow</h2><p>The rotating pictures on the first page. Edit captions, reorder, add or remove.</p>
    <div class="slist" id="slist"></div><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sm ghost" id="sAdd">+ Add image</button><button class="btn sm" id="sSave">Save slideshow</button></div></div>
   <form class="card setc" data-save="pw" autocomplete="off"><h2>🔒 Admin password</h2><p>Use at least 8 characters with a letter, a number and a special character.</p>
    <div class="fld"><label for="p0">Current password</label><input id="p0" name="cur" type="password" autocomplete="current-password"></div><div class="f2"><div class="fld"><label for="p1">New password</label><input id="p1" name="n1" type="password" autocomplete="new-password"></div><div class="fld"><label for="p2">Confirm new</label><input id="p2" name="n2" type="password" autocomplete="new-password"></div></div><p class="err" id="pwErr" role="alert"></p><button class="btn sm" style="margin-top:6px">Change password</button></form>
   <div class="card setc"><h2>🧪 Data</h2><p>Preview the admin charts with sample orders, or start fresh.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sm ghost" id="dSeed">Load sample data</button><button class="btn sm ghost" id="dUnseed">Remove sample data</button><button class="btn sm danger" id="dReset">Reset everything…</button></div>
    <p class="note">Sample data is clearly marked “demo” and never mixes with real customers.</p></div>
  </div></div>`;
  paintSlides();
};

/* ---------- event delegation for these three views ---------- */
document.addEventListener('click', async e => {
  const t = e.target, bn = s => t.closest(s);
  if (bn('#addItem')) return openItem();
  let b;
  if ((b = bn('[data-edit]'))) return openItem(b.dataset.edit);
  if ((b = bn('[data-del]'))) { const m = DB.item(b.dataset.del); if (m && await UI.confirm('Remove “' + m.name + '”?', 'It will disappear from the menu. Past orders keep their records.', 'Remove', true)) { DB.saveMenu(DB.menu().filter(x => x.id !== m.id)); toast('Item removed'); } return; }
  if ((b = bn('[data-uview]'))) return openUser(b.dataset.uview);
  if ((b = bn('[data-ublock]'))) { const l = DB.users(), u = l.find(x => x.username === b.dataset.ublock); u.blocked = !u.blocked; DB.saveUsers(l); toast(u.blocked ? u.name + ' blocked' : u.name + ' unblocked'); return; }
  if ((b = bn('[data-udel]'))) { const u = DB.users().find(x => x.username === b.dataset.udel); if (u && await UI.confirm('Delete ' + u.name + '?', 'Their account will be removed. Past orders stay in your records.', 'Delete', true)) { DB.saveUsers(DB.users().filter(x => x.username !== u.username)); toast('Account deleted'); } return; }
  /* settings */
  if ((b = bn('[data-pick]'))) { const k = b.dataset.pick, p = await pickImage(); if (p && DB.saveSettings({ [k]: p })) toast('Image updated ✓'); return; }
  if (bn('#sAdd')) { const p = await pickImage(); if (p) { slides.push({ img: p, caption: '' }); paintSlides(); } return; }
  if ((b = bn('[data-sup]'))) { const i = +b.dataset.sup; [slides[i - 1], slides[i]] = [slides[i], slides[i - 1]]; return paintSlides(); }
  if ((b = bn('[data-sdn]'))) { const i = +b.dataset.sdn; [slides[i + 1], slides[i]] = [slides[i], slides[i + 1]]; return paintSlides(); }
  if ((b = bn('[data-sdel]'))) { slides.splice(+b.dataset.sdel, 1); return paintSlides(); }
  if (bn('#sSave')) { if (DB.saveSettings({ slides })) { toast('Slideshow saved ✓'); } return; }
  if (bn('#dSeed')) { const n = DB.seedDemo(); return toast(n ? `Loaded ${n} sample orders` : 'Add menu items first'); }
  if (bn('#dUnseed')) { DB.clearDemo(); return toast('Sample data removed'); }
  if (bn('#dReset')) {
    const dl = UI.dialog('<h2>Reset everything?</h2><p class="sub">This deletes ALL orders, customers, notifications, menu changes and settings on this browser. Type <b>RESET</b> to confirm.</p><div class="fld"><input id="rc" autocomplete="off"></div><div class="row-btns"><button class="btn ghost" data-x="c">Cancel</button><button class="btn danger" data-x="go">Reset</button></div>');
    dl.box.addEventListener('click', ev => { const x = ev.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'go') { if ($('#rc', dl.box).value.trim() !== 'RESET') return toast('Type RESET to confirm'); DB.resetAll(); } else dl.close(); });
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'mcat') { mf.cat = t.value; ADM.refresh(); }
  if (t.dataset && t.dataset.f && t.dataset.id) {                         // inline edits in the menu table
    const list = DB.menu(), m = list.find(x => x.id === t.dataset.id); if (!m) return;
    if (t.dataset.f === 'price') { const v = Math.round(+t.value); if (!(v >= 1 && v <= 9999)) { t.value = m.price; return toast('Price must be 1–9999'); } m.price = v; }
    else if (t.dataset.f === 'discount') m.discount = Math.max(0, Math.min(90, Math.round(+t.value || 0)));
    else m[t.dataset.f] = t.checked;
    if (DB.saveMenu(list)) toast(t.dataset.f === 'price' ? `${m.name} is now ${peso(m.price)}` : 'Saved ✓');
  }
  if (t.dataset && t.dataset.sw) { DB.saveSettings({ [t.dataset.sw]: t.checked }); toast(t.dataset.sw === 'acceptOrders' ? (t.checked ? 'Now accepting orders' : 'New orders paused') : 'Saved ✓'); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'mq' || t.id === 'uq') { const k = t.id === 'mq' ? 'menuQ' : 'userQ'; state[k] = t.value; const p = t.selectionStart; ADM.refresh(); const i = $('#' + t.id); if (i) { i.focus(); i.setSelectionRange(p, p); } }
  if (t.dataset && t.dataset.cap != null && slides) slides[+t.dataset.cap].caption = t.value;
});
document.addEventListener('submit', e => {
  const f = e.target, k = f.dataset && f.dataset.save; if (!k) return; e.preventDefault();
  const el = f.elements, g = n => el[n].value.trim();
  if (k === 'info') { if (!g('name')) return toast('Store name is required'); if (DB.saveSettings({ name: g('name'), tagline: g('tagline'), phone: g('phone'), email: g('email'), open: g('open') || '10:00', close: g('close') || '21:00', address: g('address') })) toast('Store information saved ✓'); }
  if (k === 'social') { const so = {}; ['facebook', 'instagram', 'tiktok', 'youtube'].forEach(n => { const v = g(n); so[n] = v && !/^https?:\/\//i.test(v) ? 'https://' + v : v; }); if (DB.saveSettings({ social: so })) toast('Links saved ✓'); }
  if (k === 'pay') { const fee = Math.max(0, Math.min(1000, Math.round(+g('deliveryFee') || 0))); if (DB.saveSettings({ deliveryFee: fee, payments: { gcash: { number: g('gcashNumber'), name: g('gcashName') }, maya: { number: g('mayaNumber'), name: g('mayaName') } } })) toast('Delivery & payments saved ✓'); }
  if (k === 'order') { const m = Math.max(5, Math.min(120, Math.round(+g('prepMinutes') || 15))); if (DB.saveSettings({ prepMinutes: m, announce: g('announce') })) toast('Ordering settings saved ✓'); }
  if (k === 'pw') {
    const err = $('#pwErr'); err.textContent = '';
    if (el.n1.value !== el.n2.value) return err.textContent = 'New passwords do not match.';
    const r = Auth.changeAdminPassword(el.cur.value, el.n1.value);
    if (!r.ok) return err.textContent = r.msg + (r.msg.includes('weak') ? ' Needs 8+ characters, a letter, a number and a special character.' : '');
    f.reset(); toast('Password changed ✓');
  }
});
})();
