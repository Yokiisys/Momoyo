/* Tiny SVG chart helpers for the admin panel (no external libraries) */
(function (w) {
  'use strict';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function niceMax(v) {
    if (v <= 0) return 100;
    var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function short(n) { return n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0).replace(/\.0$/, '') + 'k' : String(Math.round(n)); }

  /* line chart with two optional series + hover tooltip. series: [{name,color,values,fill}] */
  function line(el, labels, series, o) {
    o = o || {};
    var W = 640, H = 270, L = 46, R = 34, T = 14, B = 34, n = labels.length;
    var max = niceMax(Math.max.apply(null, [0].concat.apply([], series.map(function (s) { return s.values; }))));
    var x = function (i) { return n < 2 ? L + (W - L - R) / 2 : L + i * (W - L - R) / (n - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var g = '';
    for (var k = 0; k <= 4; k++) {
      var v = max * k / 4, yy = y(v);
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="#f7c6d8" stroke-opacity=".6"/><text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="12" fill="#a77089">' + (o.money ? '' : '') + short(v) + '</text>';
    }
    labels.forEach(function (l, i) { g += '<text x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="12" fill="#a77089">' + esc(l) + '</text>'; });
    var body = '';
    series.slice().reverse().forEach(function (s) {
      var pts = s.values.map(function (v, i) { return [x(i), y(v)]; });
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
      if (s.fill) body += '<path class="area" d="' + d + 'L' + x(n - 1) + ' ' + y(0) + 'L' + x(0) + ' ' + y(0) + 'Z" fill="' + s.color + '" fill-opacity=".14"/>';
      body += '<path class="ln" pathLength="1" d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"' + (s.dim ? ' stroke-opacity=".6"' : '') + '/>';
      pts.forEach(function (p) { body += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" fill="' + s.color + '" stroke="#fff" stroke-width="1.5"/>'; });
    });
    el.innerHTML = '<div class="chartbox ' + (o.anim ? 'anim' : '') + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Chart') + '">' + g + body + '<line class="cur" y1="' + T + '" y2="' + (H - B) + '" stroke="#e0336d" stroke-dasharray="4 4" opacity="0"/></svg><div class="tip"></div></div>';
    var box = el.firstChild, svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cur = svg.querySelector('.cur');
    function move(e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
      var i = n < 2 ? 0 : Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / (n - 1)))));
      cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('opacity', '.6');
      tip.innerHTML = '<b>' + esc(labels[i]) + '</b>' + series.map(function (s) { return '<i style="background:' + s.color + '"></i>' + esc(s.name) + ': <b style="display:inline">' + (o.fmt ? o.fmt(s.values[i]) : s.values[i]) + '</b>'; }).join('<br>');
      tip.style.left = (x(i) / W * r.width) + 'px';
      tip.style.top = (Math.min.apply(null, series.map(function (s) { return y(s.values[i]); })) / H * r.height) + 'px';
      tip.classList.add('on');
    }
    svg.addEventListener('mousemove', move); svg.addEventListener('touchstart', function (e) { move(e.touches[0]); }, { passive: true });
    svg.addEventListener('mouseleave', function () { tip.classList.remove('on'); cur.setAttribute('opacity', '0'); });
  }

  /* vertical bars (e.g. orders per hour) */
  function bars(el, labels, values, o) {
    o = o || {};
    var W = 640, H = 220, L = 34, R = 8, T = 10, B = 28, n = labels.length, max = niceMax(Math.max.apply(null, [0].concat(values)));
    var bw = (W - L - R) / n, g = '';
    for (var k = 0; k <= 3; k++) { var yy = T + (H - T - B) * (1 - k / 3); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="#f7c6d8" stroke-opacity=".6"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#a77089">' + short(max * k / 3) + '</text>'; }
    values.forEach(function (v, i) {
      var h = (H - T - B) * v / max, bx = L + i * bw + bw * .18;
      g += '<rect x="' + bx + '" y="' + (H - B - h) + '" width="' + bw * .64 + '" height="' + Math.max(h, 0) + '" rx="5" fill="#ff5d8f"' + (o.anim ? ' style="transform-origin:' + (bx + bw * .32) + 'px ' + (H - B) + 'px;animation:barup .7s ' + (i * 25) + 'ms both"' : '') + '><title>' + esc(labels[i]) + ': ' + (o.fmt ? o.fmt(v) : v) + '</title></rect>';
      if (n <= 16 || i % 2 === 0) g += '<text x="' + (bx + bw * .32) + '" y="' + (H - 9) + '" text-anchor="middle" font-size="11" fill="#a77089">' + esc(labels[i]) + '</text>';
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="' + esc(o.label || 'Bar chart') + '">' + g + '</svg>';
  }

  /* donut: segs [{label,value,color}], centre text */
  function donut(el, segs, centre, sub) {
    var tot = segs.reduce(function (s, x) { return s + x.value; }, 0), off = 0, c = '';
    if (!tot) c = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="#f4d8e3" stroke-width="7"/>';
    else segs.forEach(function (s) {
      var p = s.value / tot * 100;
      if (p > 0) c += '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + s.color + '" stroke-width="7" stroke-dasharray="' + p.toFixed(2) + ' ' + (100 - p).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"><title>' + esc(s.label) + ': ' + s.value + '</title></circle>';
      off += p;
    });
    el.innerHTML = '<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="Order type distribution">' + c + '</svg><div><b>' + centre + '</b><small>' + sub + '</small></div></div>' +
      '<div class="dl">' + segs.map(function (s) { return '<div><i style="background:' + s.color + '"></i><span>' + esc(s.label) + '</span><span>' + (tot ? Math.round(s.value / tot * 100) : 0) + '%</span></div>'; }).join('') + '</div>';
  }

  /* sparkline path in a 84x34 box */
  function spark(values, color) {
    var n = values.length, max = Math.max.apply(null, [1].concat(values)), W = 84, H = 34;
    var d = values.map(function (v, i) { return (i ? 'L' : 'M') + (n < 2 ? 0 : i * W / (n - 1)).toFixed(1) + ' ' + (H - 3 - (H - 6) * v / max).toFixed(1); }).join('');
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path pathLength="1" d="' + d + '" fill="none" stroke="' + (color || '#ff5d8f') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  w.MomoyoCharts = { line: line, bars: bars, donut: donut, spark: spark };
  var st = document.createElement('style'); st.textContent = '@keyframes barup{from{transform:scaleY(0)}}'; document.head.appendChild(st);
})(window);
