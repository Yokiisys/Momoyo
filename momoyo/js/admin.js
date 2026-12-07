/* =====================================================================
   MOMOYO admin panel — core, dashboard, orders, reports, notifications
   Every number comes from the real orders / users / menu stored by the
   customer site, and the screen updates live when a new order arrives.
   ===================================================================== */
(() => {
'use strict';
const DB = MomoyoDB, Auth = MomoyoAuth, UI = MomoyoUI, C = MomoyoCharts;
const { $, $$, esc, peso, toast } = UI;
const DAY = 864e5;
const ADM = window.ADM = { views: {}, DB, UI, esc, peso, toast, $, $$, state: { orderQ: '', menuQ: '', userQ: '' } };
const V = ADM.views;
let view = 'dashboard', range = '30', first = true, lastTick = Date.now();

/* ---------- date ranges and number crunching ---------- */
const RANGES = { today: ['Today', 8], 7: ['Last 7 Days', 7], 30: ['Last 30 Days', 4], 90: ['Last 90 Days', 3] };
const NAMES = { today: ['Today', 'Yesterday'], 7: ['This week', 'Last week'], 30: ['This month', 'Last month'], 90: ['Last 90 days', 'Previous 90'] };
function periods(r) {
  const s = new Date(); s.setHours(0, 0, 0, 0);
  const end = s.getTime() + DAY, len = r === 'today' ? DAY : +r * DAY;
  return { cur: { start: end - len, end }, prev: { start: end - 2 * len, end: end - len } };
}
function labelsFor(r, per, n) {
  return Array.from({ length: n }, (_, i) => {
    const t = new Date(per.start + i * (per.end - per.start) / n);
    if (r === 'today') return UI.fmtTime(t.getHours() + ':00').replace(':00', '');
    if (r === '7') return t.toLocaleDateString('en-US', { weekday: 'short' });
    return (r === '30' ? 'Week ' : 'Month ') + (i + 1);
  });
}
const valid = o => o.status !== 'Cancelled';
const inP = (o, p) => o.createdAt >= p.start && o.createdAt < p.end;
function series(orders, per, n, fn) {
  const a = Array(n).fill(0), span = (per.end - per.start) / n;
  orders.forEach(o => { if (inP(o, per)) a[Math.min(n - 1, Math.floor((o.createdAt - per.start) / span))] += fn(o); });
  return a;
}
function topItems(orders) {
  const m = {};
  orders.forEach(o => o.items.forEach(l => { const e = m[l.id] || (m[l.id] = { id: l.id, name: l.name, cat: l.cat, qty: 0, rev: 0 }); e.qty += l.qty; e.rev += l.price * l.qty; }));
  return Object.values(m).sort((a, b) => b.qty - a.qty || b.rev - a.rev);
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
function delta(c, p) {
  if (!p) return c ? { t: 'New', c: 'up' } : { t: '—', c: 'mut' };
  const d = (c - p) / p * 100; return { t: (d >= 0 ? '↑ +' : '↓ ') + Math.abs(d).toFixed(0) + '%', c: d >= 0 ? 'up' : 'dn' };
}
const imgOf = id => { const m = DB.item(id); return m ? m.img : UI.PLACEHOLDER; };
const dt = ts => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const kindFmt = { m: v => peso(Math.round(v)), i: v => Math.round(v).toLocaleString('en-US') };
const cu = (v, k, f) => `<strong data-cu="${v}" data-k="${k}">${f ? '0' : kindFmt[k](v)}</strong>`;
const rangeSelect = () => `<select class="range" id="rangeSel" aria-label="Date range">${Object.keys(RANGES).map(k => `<option value="${k}" ${k === range ? 'selected' : ''}>${RANGES[k][0]}</option>`).join('')}</select>`;
Object.assign(ADM, { periods, valid, inP, topItems, sum, imgOf, dt, rangeSelect });

/* =====================================================================
   DASHBOARD
   ===================================================================== */
V.dashboard = (root, f) => {
  const all = DB.orders(), P = periods(range), n = RANGES[range][1], ok = all.filter(valid);
  const cur = ok.filter(o => inP(o, P.cur)), prev = ok.filter(o => inP(o, P.prev));
  const users = DB.users(), joined = (p) => users.filter(u => u.joined >= p.start && u.joined < p.end).length;
  const ti = topItems(cur), pop = ti[0], pend = all.filter(o => o.status === 'Pending').length;
  const rev = sum(cur, o => o.total), revP = sum(prev, o => o.total);
  const dO = delta(cur.length, prev.length), dR = delta(rev, revP), dC = delta(joined(P.cur), joined(P.prev));
  const sO = series(ok, P.cur, n, () => 1), sR = series(ok, P.cur, n, o => o.total), sC = series(DB.users().map(u => ({ createdAt: u.joined })), P.cur, n, () => 1);
  const pk = cur.filter(o => o.type === 'pickup').length, dv = cur.filter(o => o.type === 'delivery').length, pr = cur.length - pk - dv, pv = all.filter(o => DB.payState(o) === 'verifying' && o.status !== 'Cancelled').length, items = sum(ti, x => x.qty);
  const popPct = pop ? Math.round(cur.filter(o => o.items.some(l => l.id === pop.id)).length / cur.length * 100) : 0;
  const tops = ti.slice(0, 3), recent = all.slice(0, 5);
  root.innerHTML = `
  <div class="hero"><div><h1>Welcome back, Admin! 👋</h1><p>Here’s what’s happening with <span data-brand>MOMOYO</span> today. <span class="live" id="liveTag">Live</span></p></div>
   <img class="mascot" src="${esc(DB.settings().logo)}" alt="">${rangeSelect()}</div>
  ${pend ? `<div class="alert">🔔 ${pend} order${pend > 1 ? 's are' : ' is'} waiting to be accepted.<button class="btn sm" data-go="orders" data-st="Pending">View pending</button></div>` : ''}
  ${pv ? `<div class="alert">💳 ${pv} online payment${pv > 1 ? 's need' : ' needs'} verifying.<button class="btn sm" data-go="orders" data-st="All" data-pay="verifying">Verify payments</button></div>` : ''}
  <div class="stats">
   <div class="card stat"><div class="ico"><svg viewBox="0 0 24 24"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 11.5a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6"/></svg></div><div><small>Total Orders</small>${cu(cur.length, 'i', f)}<span class="${dO.c}">${dO.t}</span></div>${C.spark(sO)}</div>
   <div class="card stat"><div class="ico"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.3c2.2.7 3.5 2.6 3.5 5.7"/></svg></div><div><small>Total Customers</small>${cu(users.length, 'i', f)}<span class="${dC.c}">${dC.t === 'New' ? '+' + joined(P.cur) + ' new' : dC.t}</span></div>${C.spark(sC)}</div>
   <div class="card stat"><div class="ico">₱</div><div><small>Total Revenue</small>${cu(rev, 'm', f)}<span class="${dR.c}">${dR.t}</span></div>${C.spark(sR)}</div>
   <div class="card stat"><div class="ico"><svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></div><div style="min-width:0"><small>Popular Item</small><strong style="font-size:20px">${pop ? esc(pop.name) : '—'}</strong><span class="heart">${pop ? '♥ ' + popPct + '% of orders' : 'No sales yet'}</span></div></div>
  </div>
  <div class="row2">
   <div class="card panel"><div class="ph"><h2>📊 Sales Overview</h2><div class="leg"><span><i style="background:#e0336d"></i>${NAMES[range][0]}</span><span><i style="background:#f7a3c0"></i>${NAMES[range][1]}</span></div></div><div id="cSales"></div></div>
   <div class="card panel"><div class="ph"><h2>🍩 Order Type Distribution</h2></div><div class="donutwrap" id="cDonut"></div></div>
  </div>
  <div class="row3">
   <div class="card panel"><div class="ph"><h2>🏆 Top Selling Menu</h2><a href="#reports">View all →</a></div>
    ${tops.length ? `<div class="tops">${tops.map(t => `<div class="top1"><img src="${esc(imgOf(t.id))}" alt=""><div><b>${esc(t.name)}</b><small>${t.qty} sold</small><span class="pc">${Math.round(t.qty / items * 100)}%</span><div class="bar2"><i style="width:${Math.round(t.qty / tops[0].qty * 100)}%"></i></div></div></div>`).join('')}</div>` : '<div class="empty"><b>No sales yet</b>Top sellers appear here once customers order.</div>'}</div>
   <div class="card panel"><div class="ph"><h2>🧾 Recent Orders</h2><a href="#orders">View all →</a></div>
    ${recent.length ? `<div class="tw"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Item(s)</th><th>Total</th><th>Status</th></tr></thead><tbody>${recent.map(o => `<tr class="clk ${Date.now() - o.createdAt < 6e4 && !f ? 'fresh' : ''}" data-open="${esc(o.id)}"><td class="nw"><b>#${esc(o.id)}</b></td><td>${esc(o.name)}</td><td>${esc(itemsText(o))}</td><td class="nw">${peso(o.total)}</td><td><span class="tag t-${o.status}">${o.status}</span></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>No orders yet</b>New orders will pop up here the moment customers place them.</div>'}</div>
  </div>`;
  C.line($('#cSales'), labelsFor(range, P.cur, n), [
    { name: NAMES[range][0], color: '#e0336d', values: sR, fill: true },
    { name: NAMES[range][1], color: '#f7a3c0', values: series(ok, P.prev, n, o => o.total), fill: true }], { fmt: v => peso(v), anim: f, label: 'Sales overview' });
  C.donut($('#cDonut'), [{ label: 'Pickup', value: pk, color: '#ee4a86' }, { label: 'Pre-Order', value: pr, color: '#ff9bbd' }, { label: 'Delivery', value: dv, color: '#ffc2d8' }], cur.length, 'Total Orders');
  if (f) $$('[data-cu]', root).forEach(e => UI.countUp(e, +e.dataset.cu, kindFmt[e.dataset.k]));
  $$('.spark', root).forEach(s => s.classList.toggle('anim', f));
};
const itemsText = o => `${o.items[0].qty}× ${o.items[0].name}${o.items.length > 1 ? ` +${o.items.length - 1} more` : ''}`;

/* =====================================================================
   ORDERS
   ===================================================================== */
const of = { st: 'All', type: 'all', pay: 'all' };
const PAYTXT = { unpaid: 'Unpaid', verifying: 'To verify', paid: 'Paid', rejected: 'Rejected' };
const payTag = o => { const st = DB.payState(o); return `<span class="tag p-${st}">${PAYTXT[st]}</span>`; };
const typeTxt = o => o.type === 'delivery' ? '🛵 Delivery' : o.type === 'preorder' ? '📅 Pre-order' : '🏃 Pickup';
const stOpts = o => { const l = DB.flowFor(o).concat(['Cancelled']); if (!l.includes(o.status)) l.splice(l.length - 1, 0, o.status); return l; };
const payOk = o => of.pay === 'all' || DB.payState(o) === of.pay || (of.pay === 'online' && DB.isOnline(o.pay)) || (of.pay === 'cod' && o.pay === 'cod');
V.orders = (root) => {
  const all = DB.orders(), q = ADM.state.orderQ.toLowerCase();
  const cnt = s => s === 'All' ? all.length : all.filter(o => o.status === s).length;
  const list = all.filter(o => (of.st === 'All' || o.status === of.st) && (of.type === 'all' || o.type === of.type) && payOk(o) &&
    (!q || o.id.toLowerCase().includes(q) || o.name.toLowerCase().includes(q) || (o.phone || '').includes(q) || o.items.some(l => l.name.toLowerCase().includes(q))));
  root.innerHTML = `<div class="hero"><div><h1>Orders</h1><p>Everything your customers ordered. Change a status and the customer is notified instantly. <span class="live">Live</span></p></div></div>
  <div class="tabs" role="tablist">${['All'].concat(DB.STATUSES).map(s => `<button class="${of.st === s ? 'on' : ''}" data-ost="${s}">${s}<span>${cnt(s)}</span></button>`).join('')}</div>
  <div class="tools"><input class="inp" id="oq" type="search" placeholder="Search order ID, customer, item…" value="${esc(ADM.state.orderQ)}" aria-label="Search orders"><select class="sel" id="otype" aria-label="Order type"><option value="all">All types</option><option value="pickup" ${of.type === 'pickup' ? 'selected' : ''}>Pickup</option><option value="preorder" ${of.type === 'preorder' ? 'selected' : ''}>Pre-Order</option><option value="delivery" ${of.type === 'delivery' ? 'selected' : ''}>Delivery</option></select><select class="sel" id="opay" aria-label="Payment filter"><option value="all">All payments</option>${[['verifying', 'To verify'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['cod', 'Cash on Delivery'], ['online', 'Online (GCash/Maya)']].map(x => `<option value="${x[0]}" ${of.pay === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select><span class="grow"></span><button class="btn sm ghost" id="csvO">⬇ Export CSV</button></div>
  <div class="card panel">${list.length ? `<div class="tw"><table><thead><tr><th>Order ID</th><th>Placed</th><th>Customer</th><th>Item(s)</th><th>Type / Pickup</th><th>Payment</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
   ${list.map(o => `<tr class="${Date.now() - o.createdAt < 6e4 ? 'fresh' : ''}"><td class="nw"><b>#${esc(o.id)}</b>${o.demo ? '<small>demo</small>' : ''}</td><td class="nw">${dt(o.createdAt)}</td><td>${esc(o.name)}<small>${esc(o.phone || '')}</small></td><td>${esc(itemsText(o))}</td>
   <td>${typeTxt(o)}<small>${o.type === 'delivery' ? esc(DB.addrText(o.delivery)) : (o.type === 'preorder' ? esc(o.date) + ' · ' : '') + esc(o.time)}</small></td><td class="nw">${esc(DB.PAY[o.pay] || 'Cash')}<small>${payTag(o)}</small></td><td class="nw"><b>${peso(o.total)}</b></td>
   <td><select class="tag t-${o.status}" data-st="${esc(o.id)}" aria-label="Status of ${esc(o.id)}">${stOpts(o).map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
   <td><button class="ibtn" data-open="${esc(o.id)}">View</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty"><b>${all.length ? 'No orders match' : 'No orders yet'}</b>${all.length ? 'Try a different filter.' : 'When a customer places an order it appears here instantly. You can load sample data in Settings to preview.'}</div>`}</div>`;
};
function openOrder(id) {
  const o = DB.orders().find(x => x.id === id); if (!o) return;
  const nxt = DB.flowFor(o)[DB.flowFor(o).indexOf(o.status) + 1], dlv = o.type === 'delivery', on = DB.isOnline(o.pay), ps = DB.payState(o), d = o.delivery;
  const dl = UI.dialog(`<h2>Order #${esc(o.id)}</h2><p class="sub"><span class="tag t-${o.status}">${o.status}</span> · placed ${dt(o.createdAt)}</p>
   <div class="kv"><div><small>Customer</small><b>${esc(o.name)}</b></div><div><small>Phone</small><b>${esc(o.phone || '—')}</b></div><div><small>Account</small><b>${o.user ? '@' + esc(o.user) : '—'}</b></div><div><small>Type</small><b>${o.type === 'preorder' ? 'Pre-order · ' + esc(o.date) : dlv ? 'Delivery' : 'Pickup'} · ${esc(o.time)}</b></div><div><small>Note</small><b>${esc(o.note || '—')}</b></div></div>
   ${dlv ? `<div class="addrbox"><h3>📍 Deliver to</h3><b>${esc(DB.addrText(d))}</b>${d && d.landmark ? `<small>Landmark: ${esc(d.landmark)}</small>` : ''}<div class="acts"><a class="btn sm" href="${esc(DB.mapUrl(d))}" target="_blank" rel="noopener">🗺 Open in Google Maps</a><button class="btn sm ghost" data-x="copy">Copy address</button></div>${d && d.lat != null ? `<small>GPS pin: ${d.lat}, ${d.lng}</small>` : '<small>No GPS pin — customer typed the address only.</small>'}</div>` : ''}
   <div class="paybox"><h3>💳 Payment</h3><div class="kv"><div><small>Method</small><b>${esc(DB.PAY[o.pay] || 'Cash')}</b></div><div><small>Status</small><b>${payTag(o)}</b></div>${on ? `<div><small>Reference no.</small><b>${esc(o.payref || '—')}</b></div>` : ''}</div>
    ${on && o.proof ? `<a href="${o.proof}" target="_blank" rel="noopener"><img class="proof" src="${o.proof}" alt="Payment screenshot"></a>` : ''}
    ${ps === 'verifying' ? '<div class="acts"><button class="btn sm" data-x="paid">✓ Mark as paid</button><button class="btn sm danger" data-x="reject">Reject payment</button></div>' : ''}${ps === 'unpaid' && on ? '<div class="acts"><button class="btn sm" data-x="paid">✓ Mark as paid</button></div>' : ''}${ps === 'unpaid' && !on && o.status !== 'Cancelled' ? '<small>Collect ' + peso(o.total) + ' in cash ' + (dlv ? 'on delivery' : 'at pickup') + '. It is marked paid when the order is Completed.</small>' : ''}</div>
   <table class="itbl"><thead><tr><th>Item</th><th>Qty</th><th>Price</th></tr></thead><tbody>${o.items.map(l => `<tr><td>${esc(l.name)}</td><td>${l.qty}</td><td>${peso(l.price * l.qty)}</td></tr>`).join('')}${o.fee ? `<tr><td colspan="2">Delivery fee</td><td>${peso(o.fee)}</td></tr>` : ''}<tr><td colspan="2"><b>Total</b></td><td><b>${peso(o.total)}</b></td></tr></tbody></table>
   <ul class="hist">${(o.history || []).map(h => `<li>${h.s} — ${dt(h.at)}</li>`).join('')}</ul>
   <div class="row-btns">${o.status === 'Pending' || o.status === 'Preparing' || o.status === 'Ready' || o.status === 'Delivering' ? '<button class="btn danger" data-x="cancel">Cancel order</button>' : ''}<button class="btn ghost" data-x="close">Close</button>${nxt ? `<button class="btn" data-x="next">Mark ${nxt}</button>` : ''}</div>`, { cls: 'wide' });
  dl.box.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'next') { DB.setStatus(o.id, nxt); toast(`Order ${o.id} → ${nxt}`); dl.close(); }
    if (b.dataset.x === 'paid') { DB.setPayStatus(o.id, 'paid'); toast('Payment marked as paid'); dl.close(); }
    if (b.dataset.x === 'reject') { if (await UI.confirm('Reject this payment?', 'The customer will be notified that the payment could not be verified.', 'Reject', true)) { DB.setPayStatus(o.id, 'rejected'); dl.close(); } }
    if (b.dataset.x === 'copy') { const t = DB.addrText(d) + (d && d.landmark ? ' (' + d.landmark + ')' : ''); try { navigator.clipboard.writeText(t); toast('Address copied'); } catch (er) { toast(t); } }
    if (b.dataset.x === 'cancel') { if (await UI.confirm('Cancel this order?', 'The customer will be notified.', 'Cancel order', true)) { DB.setStatus(o.id, 'Cancelled'); dl.close(); } }
    if (b.dataset.x === 'close') dl.close();
  });
}
ADM.openOrder = openOrder;

function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function csvOrders(list, name) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Order ID', 'Placed', 'Customer', 'Phone', 'Type', 'Pickup date', 'Pickup time', 'Items', 'Total (PHP)', 'Status', 'Payment method', 'Payment status', 'Payment ref', 'Delivery address', 'Landmark', 'GPS']].concat(list.map(o => [o.id, new Date(o.createdAt).toISOString(), o.name, o.phone, o.type, o.date, o.time, o.items.map(l => l.qty + 'x ' + l.name).join('; '), o.total, o.status, DB.PAY[o.pay] || 'Cash', PAYTXT[DB.payState(o)], o.payref || '', o.type === 'delivery' ? DB.addrText(o.delivery) : '', o.delivery && o.delivery.landmark || '', o.delivery && o.delivery.lat != null ? o.delivery.lat + ',' + o.delivery.lng : '']));
  download(name, rows.map(r => r.map(q).join(',')).join('\n')); toast('CSV downloaded');
}

/* =====================================================================
   REPORTS
   ===================================================================== */
function groupBars(list, key) {
  const g = {}; list.forEach(o => { const k = key(o); (g[k] = g[k] || { n: 0, v: 0 }); g[k].n++; g[k].v += o.total; });
  const rows = Object.keys(g).map(k => ({ k, n: g[k].n, v: g[k].v })).sort((a, b) => b.v - a.v), m = rows[0] ? rows[0].v : 1;
  return rows.length ? `<div class="bars">${rows.map(r => `<div class="brow"><span class="bn">${esc(r.k)} <small>(${r.n})</small></span><span class="t"><i style="width:${Math.round(r.v / m * 100)}%"></i></span><span>${peso(r.v)}</span></div>`).join('')}</div>` : '<div class="empty"><b>No data</b></div>';
}
V.reports = (root, f) => {
  const all = DB.orders(), P = periods(range), n = RANGES[range][1];
  const inR = all.filter(o => inP(o, P.cur)), ok = inR.filter(valid), okP = all.filter(o => valid(o) && inP(o, P.prev));
  const rev = sum(ok, o => o.total), ti = topItems(ok), qty = sum(ti, x => x.qty), avg = ok.length ? rev / ok.length : 0;
  const done = inR.filter(o => o.status === 'Completed').length, canc = inR.filter(o => o.status === 'Cancelled').length;
  const byCat = {}; ok.forEach(o => o.items.forEach(l => { byCat[l.cat] = (byCat[l.cat] || 0) + l.price * l.qty; }));
  const cats = Object.keys(byCat).map(k => ({ n: DB.cat(k).emoji + ' ' + DB.cat(k).name, v: byCat[k] })).sort((a, b) => b.v - a.v), cmax = cats[0] ? cats[0].v : 1;
  const hrs = Array(24).fill(0); ok.forEach(o => { hrs[new Date(o.createdAt).getHours()]++; });
  const h0 = Math.min(10, ...hrs.map((v, i) => v ? i : 24)), hs = [...Array(24).keys()].filter(h => h >= Math.min(h0, 10) && h <= 21);
  const dO = delta(ok.length, okP.length), dR = delta(rev, sum(okP, o => o.total));
  root.innerHTML = `<div class="hero"><div><h1>Reports</h1><p>Sales and performance, calculated from real orders (cancelled orders are excluded from sales).</p></div><div style="display:flex;gap:10px;flex-wrap:wrap">${rangeSelect()}<button class="btn sm ghost" id="csvR">⬇ Export CSV</button><button class="btn sm ghost" onclick="print()">🖨 Print</button></div></div>
  <div class="mini"><div class="card"><small>Revenue</small>${cu(rev, 'm', f).replace('<strong', '<b').replace('</strong>', '</b>')}<span class="${dR.c}">${dR.t} vs previous</span></div><div class="card"><small>Orders</small>${cu(ok.length, 'i', f).replace('<strong', '<b').replace('</strong>', '</b>')}<span class="${dO.c}">${dO.t} vs previous</span></div><div class="card"><small>Average order</small><b>${peso(Math.round(avg))}</b><span class="mut">${qty} items sold</span></div><div class="card"><small>Completed / Cancelled</small><b>${done} / ${canc}</b><span class="mut">${inR.length ? Math.round(done / inR.length * 100) : 0}% completed</span></div></div>
  <div class="card panel" style="margin-bottom:16px"><div class="ph"><h2>📈 Revenue</h2><div class="leg"><span><i style="background:#e0336d"></i>${NAMES[range][0]}</span><span><i style="background:#f7a3c0"></i>${NAMES[range][1]}</span></div></div><div id="rSales"></div></div>
  <div class="grid2" style="margin-bottom:16px">
   <div class="card panel"><div class="ph"><h2>🍰 Revenue by Category</h2></div>${cats.length ? `<div class="bars">${cats.map(c => `<div class="brow"><span class="bn">${esc(c.n)}</span><span class="t"><i style="width:${Math.round(c.v / cmax * 100)}%"></i></span><span>${peso(c.v)}</span></div>`).join('')}</div>` : '<div class="empty"><b>No data</b></div>'}</div>
   <div class="card panel"><div class="ph"><h2>🕒 Orders by Hour</h2></div><div id="rHours"></div><p class="note">Shows when customers order most — useful for scheduling staff.</p></div>
  </div>
  <div class="grid2" style="margin-bottom:16px">
   <div class="card panel"><div class="ph"><h2>💳 Payment Methods</h2></div>${groupBars(ok, o => DB.PAY[o.pay] || 'Cash')}</div>
   <div class="card panel"><div class="ph"><h2>🛵 Order Types</h2></div>${groupBars(ok, o => DB.TYPES[o.type] || o.type)}</div></div>
  <div class="card panel"><div class="ph"><h2>🏆 Top Selling Items</h2></div>${ti.length ? `<div class="tw"><table><thead><tr><th>#</th><th>Item</th><th>Category</th><th>Sold</th><th>Revenue</th><th style="width:28%">Share</th></tr></thead><tbody>${ti.slice(0, 10).map((t, i) => `<tr><td>${i + 1}</td><td><div class="cellrow"><img class="thumb" src="${esc(imgOf(t.id))}" alt=""><b>${esc(t.name)}</b></div></td><td>${esc(DB.cat(t.cat).name)}</td><td>${t.qty}</td><td>${peso(t.rev)}</td><td><div class="bar2"><i style="width:${Math.round(t.qty / ti[0].qty * 100)}%"></i></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>No sales in this period</b>Try a longer range, or load sample data in Settings.</div>'}</div>`;
  C.line($('#rSales'), labelsFor(range, P.cur, n), [{ name: NAMES[range][0], color: '#e0336d', values: series(ok, P.cur, n, o => o.total), fill: true }, { name: NAMES[range][1], color: '#f7a3c0', values: series(okP, P.prev, n, o => o.total), fill: true }], { fmt: v => peso(v), anim: f, label: 'Revenue' });
  C.bars($('#rHours'), hs.map(h => UI.fmtTime(h + ':00').replace(':00', '')), hs.map(h => hrs[h]), { anim: f, label: 'Orders by hour' });
  if (f) $$('[data-cu]', root).forEach(e => UI.countUp(e, +e.dataset.cu, kindFmt[e.dataset.k]));
  $('#csvR').onclick = () => csvOrders(inR, `momoyo-orders-${range}.csv`);
};

/* =====================================================================
   NOTIFICATIONS
   ===================================================================== */
const ICON = { order: '🛒', user: '👤', message: '💌' };
V.notifications = (root) => {
  const l = DB.notifs(), un = l.filter(n => !n.read).length;
  root.innerHTML = `<div class="hero"><div><h1>Notifications</h1><p>${un ? un + ' unread' : 'You’re all caught up'} · new orders, sign-ups and messages appear here instantly. <span class="live">Live</span></p></div><div style="display:flex;gap:10px"><button class="btn sm ghost" id="nRead">Mark all read</button><button class="btn sm ghost" id="nClear">Clear all</button></div></div>
  ${l.length ? `<div class="nlist">${l.map(n => `<div class="card nrow ${n.read ? '' : 'un'}" data-n="${n.id}" tabindex="0"><div class="ni">${ICON[n.type] || '🔔'}</div><div><b>${esc(n.title)}</b><p>${esc(n.text)}</p></div><small>${UI.ago(n.at)}</small></div>`).join('')}</div>` : '<div class="card panel"><div class="empty"><b>No notifications yet</b>You’ll be told here the moment someone places an order.</div></div>'}`;
};
function openNotif(id) {
  const l = DB.notifs(), n = l.find(x => x.id === id); if (!n) return;
  if (!n.read) { n.read = true; DB.saveNotifs(l); }
  if (n.ref && DB.orders().some(o => o.id === n.ref)) return openOrder(n.ref);
  if (n.type === 'message') {
    const dl = UI.dialog(`<h2>${esc(n.title)}</h2><p class="sub">${esc(n.from || '')} · ${esc(n.email || '')} · ${dt(n.at)}</p><p style="white-space:pre-wrap">${esc(n.detail || n.text)}</p><div class="row-btns"><button class="btn ghost" data-x="c">Close</button>${n.email ? `<a class="btn" href="mailto:${esc(n.email)}">Reply by email</a>` : ''}</div>`);
    dl.box.addEventListener('click', e => { if (e.target.closest('[data-x]')) dl.close(); });
  }
}
function paintBell() {
  const l = DB.notifs(), un = l.filter(n => !n.read).length;
  $('#bellN').dataset.n = un; $('#bellN').textContent = un > 99 ? '99+' : un;
  $('#bNotif').dataset.n = un; $('#bNotif').textContent = un;
  $('#bOrders').textContent = DB.orders().filter(o => o.status === 'Pending').length;
  $('#bOrders').dataset.n = $('#bOrders').textContent;
  document.title = (un ? `(${un}) ` : '') + 'MOMOYO · Admin Panel';
  $('#bellPop').innerHTML = `<h4>Notifications ${un ? '<button id="bRead">Mark all read</button>' : ''}</h4>` +
    (l.length ? l.slice(0, 6).map(n => `<div class="pn ${n.read ? '' : 'un'}" data-n="${n.id}"><b>${ICON[n.type] || '🔔'} ${esc(n.title)}</b><span>${esc(n.text)}</span><small>${UI.ago(n.at)}</small></div>`).join('') + '<button class="mi" data-go="notifications" style="text-align:center;color:var(--deep)">View all</button>' : '<div class="empty" style="padding:20px">Nothing new yet</div>');
}
let seen = new Set(DB.notifs().map(n => n.id)), audio;
function beep() {
  if (!DB.settings().sound) return;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.setValueAtTime(.18, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .4); o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + .4); setTimeout(() => { const o2 = audio.createOscillator(); o2.frequency.value = 1175; o2.connect(g); o2.start(); o2.stop(audio.currentTime + .25); }, 140); } catch (e) {}
}
function checkNew() {
  const fresh = DB.notifs().filter(n => !seen.has(n.id)); fresh.forEach(n => seen.add(n.id));
  fresh.filter(n => !n.read).slice(0, 1).forEach(n => { toast(`${ICON[n.type] || '🔔'} ${n.title}`); beep(); const b = $('#bell'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); });
}

/* =====================================================================
   ROUTER / SHELL / LIVE UPDATES
   ===================================================================== */
const VIEWS = ['dashboard', 'orders', 'menu', 'users', 'reports', 'notifications', 'settings'];
function render(f) {
  const root = $('#view'); (V[view] || V.dashboard)(root, !!f);
  $$('#nav button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  paintBell();
  const lt = $('#liveTag'); if (lt) lt.textContent = 'Live · ' + new Date(lastTick).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  UI.applyBrand();
}
function route() {
  const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'dashboard';
  $('#side').classList.remove('open'); closePops(); scrollTo({ top: 0, behavior: 'instant' });
  render(true);
}
function go(v) { if (location.hash === '#' + v) route(); else location.hash = '#' + v; }
function closePops(except) { $$('.pop.on').forEach(p => { if (p !== except) p.classList.remove('on'); }); $('#sres').classList.remove('on'); }
const typing = () => { const a = document.activeElement; return a && /input|textarea|select/i.test(a.tagName) && $('#view').contains(a) && (view === 'menu' || view === 'settings' || view === 'users'); };
let tm, pending = false;
ADM.refresh = () => { if (typing()) { pending = true; return; } render(false); };
addEventListener('focusout', () => { if (pending) setTimeout(() => { if (!typing()) { pending = false; render(false); } }, 50); });

ADM.start = () => {
  const s = Auth.session(); $('#meAv').textContent = (s.name || 'A').charAt(0).toUpperCase();
  $('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'logout') return Auth.logout(); if (b.dataset.v) go(b.dataset.v); });
  $('#meOut').onclick = () => Auth.logout();
  $('#burger').onclick = () => $('#side').classList.toggle('open');
  $('#bell').onclick = e => { e.stopPropagation(); const p = $('#bellPop'), o = !p.classList.contains('on'); closePops(); p.classList.toggle('on', o); };
  $('#meBtn').onclick = e => { e.stopPropagation(); const p = $('#mePop'), o = !p.classList.contains('on'); closePops(); p.classList.toggle('on', o); };
  addEventListener('hashchange', route);

  document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest('.pop') && !t.closest('.search')) closePops();
    if (t.closest('#bRead')) { const l = DB.notifs(); l.forEach(n => n.read = true); DB.saveNotifs(l); return; }
    const pn = t.closest('.pn,.nrow'); if (pn && pn.dataset.n) { closePops(); return openNotif(pn.dataset.n); }
    const g = t.closest('[data-go]'); if (g) { if (g.dataset.st) of.st = g.dataset.st; if (g.dataset.pay) of.pay = g.dataset.pay; closePops(); return go(g.dataset.go); }
    const op = t.closest('[data-open]'); if (op && !t.closest('select')) return openOrder(op.dataset.open);
    const ot = t.closest('[data-ost]'); if (ot) { of.st = ot.dataset.ost; return render(false); }
    if (t.closest('#csvO')) { const q = ADM.state.orderQ.toLowerCase(); csvOrders(DB.orders().filter(o => (of.st === 'All' || o.status === of.st) && (of.type === 'all' || o.type === of.type) && payOk(o) && (!q || (o.id + o.name).toLowerCase().includes(q))), 'momoyo-orders.csv'); }
    if (t.closest('#nRead')) { const l = DB.notifs(); l.forEach(n => n.read = true); DB.saveNotifs(l); }
    if (t.closest('#nClear')) UI.confirm('Clear all notifications?', 'This removes every notification from the list.', 'Clear all', true).then(y => { if (y) DB.saveNotifs([]); });
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'rangeSel') { range = t.value; render(true); }
    if (t.id === 'otype') { of.type = t.value; render(false); }
    if (t.id === 'opay') { of.pay = t.value; render(false); }
    if (t.dataset && t.dataset.st) { DB.setStatus(t.dataset.st, t.value); toast(`Order ${t.dataset.st} → ${t.value}`); }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'oq') { ADM.state.orderQ = e.target.value; const pos = e.target.selectionStart; render(false); const i = $('#oq'); i.focus(); i.setSelectionRange(pos, pos); }
  });

  /* global search */
  const gq = $('#gq'), sres = $('#sres');
  gq.addEventListener('input', () => {
    const q = gq.value.trim().toLowerCase(); if (q.length < 2) return sres.classList.remove('on');
    const os = DB.orders().filter(o => (o.id + ' ' + o.name).toLowerCase().includes(q)).slice(0, 4);
    const ms = DB.menu().filter(m => m.name.toLowerCase().includes(q)).slice(0, 4);
    const us = DB.users().filter(u => (u.name + ' ' + u.username + ' ' + (u.email || '')).toLowerCase().includes(q)).slice(0, 4);
    sres.innerHTML = (os.length ? '<h5>Orders</h5>' + os.map(o => `<button data-sr="o:${esc(o.id)}">🧾 #${esc(o.id)} <small>${esc(o.name)}</small></button>`).join('') : '') +
      (ms.length ? '<h5>Menu</h5>' + ms.map(m => `<button data-sr="m:${esc(m.name)}">🧋 ${esc(m.name)} <small>${peso(m.price)}</small></button>`).join('') : '') +
      (us.length ? '<h5>Customers</h5>' + us.map(u => `<button data-sr="u:${esc(u.username)}">👤 ${esc(u.name)} <small>@${esc(u.username)}</small></button>`).join('') : '') || '<div class="empty" style="padding:16px">No results</div>';
    sres.classList.add('on');
  });
  sres.addEventListener('click', e => {
    const b = e.target.closest('[data-sr]'); if (!b) return; const [k, ...r] = b.dataset.sr.split(':'), v = r.join(':');
    sres.classList.remove('on'); gq.value = '';
    if (k === 'o') { openOrder(v); } if (k === 'm') { ADM.state.menuQ = v; go('menu'); } if (k === 'u') { ADM.state.userQ = v; go('users'); }
  });

  const dirty = new Set();
  DB.on((k, remote) => {
    if (k === 'reset') return location.reload();
    if (k === 'quota') return;
    lastTick = Date.now(); dirty.add(k);
    clearTimeout(tm);
    tm = setTimeout(() => {
      const ks = Array.from(dirty); dirty.clear();
      if (ks.includes('notifs')) checkNew();
      if (ks.some(x => ['orders', 'users', 'menu', 'notifs', 'settings'].includes(x))) ADM.refresh();
      paintBell();
    }, 80);
  });
  setInterval(paintBell, 30000);                       // keeps "x min ago" fresh
  route();
};
ADM.go = go;
})();
