(function () {
  var root = document.documentElement;
  var NS = 'http://www.w3.org/2000/svg';

  // Theme toggle (same behavior as the main site)
  document.querySelector('.theme-toggle').addEventListener('click', function () {
    var dark = root.dataset.theme ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
  });
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------- formatting ----------
  function pct(v, d) { return (v * 100).toFixed(d == null ? 1 : d) + '%'; }
  function money(v) {
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + v.toFixed(0);
  }
  function int(v) { return Math.round(v).toLocaleString('en-US'); }
  function date(s) {
    var d = new Date(s + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- tooltip ----------
  var tip = document.getElementById('tip');
  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(x + 14, window.innerWidth - w - 8);
    var top = y - h - 12 < 8 ? y + 16 : y - h - 12;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = top + 'px';
  }
  function hideTip() { tip.hidden = true; }
  function bindTip(target, htmlFn) {
    function move(e) { target.classList.add('on'); showTip(htmlFn(), e.clientX, e.clientY); }
    target.addEventListener('mousemove', move);
    target.addEventListener('mouseleave', function () { target.classList.remove('on'); hideTip(); });
    target.addEventListener('touchstart', function (e) {
      var t = e.touches[0]; move({ clientX: t.clientX, clientY: t.clientY });
    }, { passive: true });
  }
  document.addEventListener('scroll', hideTip, { passive: true });

  // ---------- tiles ----------
  function tiles(id, list) {
    document.getElementById(id).innerHTML = list.map(function (t) {
      return '<div class="tile"><p class="t-label">' + t[0] + '</p><p class="t-val' + (t[3] ? ' text' : '') + '">' +
        t[1] + '</p><p class="t-sub">' + t[2] + '</p></div>';
    }).join('');
  }

  // ---------- sortable table ----------
  function sortable(table, rows, cols, defaultKey) {
    var tbody = table.querySelector('tbody');
    var ths = table.querySelectorAll('th');
    var state = { key: defaultKey, dir: -1 };
    function render() {
      var r = rows.slice().sort(function (a, b) {
        var x = a[state.key], y = b[state.key];
        if (typeof x === 'string') return state.dir * x.localeCompare(y);
        return state.dir * (x - y);
      });
      tbody.innerHTML = r.map(function (row) {
        return '<tr>' + cols.map(function (c) {
          return '<td' + (c.r ? ' class="r"' : '') + '>' + c.f(row[c.k]) + '</td>';
        }).join('') + '</tr>';
      }).join('');
      ths.forEach(function (th) {
        th.removeAttribute('aria-sort');
        if (th.dataset.key === state.key) th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending');
      });
    }
    ths.forEach(function (th) {
      th.tabIndex = 0;
      function go() {
        var k = th.dataset.key;
        if (state.key === k) state.dir = -state.dir;
        else { state.key = k; state.dir = th.dataset.type === 'text' ? 1 : -1; }
        render();
      }
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    render();
  }

  // ---------- charts ----------
  function niceMax(v, step) { return Math.ceil(v / step) * step; }
  function chartWidth(node) { return Math.max(node.clientWidth || 640, 320); }

  function domainChart(node, domains) {
    var data = domains.slice().sort(function (a, b) { return b.hist_t4c - a.hist_t4c; });
    var W = chartWidth(node), narrow = W < 560;
    var m = { t: 18, r: 8, b: narrow ? 70 : 44, l: narrow ? 52 : 40 };
    var H = narrow ? 300 : 330, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var max = niceMax(Math.max.apply(null, data.map(function (d) { return Math.max(d.hist_t4c, d.pred_t4c); })), 0.05);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Grouped bar chart of historical versus predicted T4C rate for each mission domain' });
    var y = function (v) { return m.t + ih - (v / max) * ih; };
    for (var t = 0; t <= max + 1e-9; t += 0.05) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: t === 0 ? 'axis' : 'gridline' }, svg);
      el('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = Math.round(t * 100) + '%';
    }
    var band = iw / data.length, bw = Math.min(30, band * 0.32), gap = 2;
    data.forEach(function (d, i) {
      var cx = m.l + band * i + band / 2;
      var hit = el('rect', { x: m.l + band * i, y: m.t, width: band, height: ih, class: 'hit' }, svg);
      [['hist_t4c', 'm-hist', -1], ['pred_t4c', 'm-pred', 1]].forEach(function (s) {
        var v = d[s[0]], h = Math.max(0, y(0) - y(v));
        var x = s[2] < 0 ? cx - gap / 2 - bw : cx + gap / 2;
        if (h > 0) el('path', { d: topRounded(x, y(v), bw, h, 4), class: s[1], 'pointer-events': 'none' }, svg);
      });
      var lab = el('text', { x: cx, y: y(0) + 16, 'text-anchor': narrow ? 'end' : 'middle' }, svg);
      lab.textContent = shortLabel(d.label);
      if (narrow) lab.setAttribute('transform', 'rotate(-40 ' + cx + ' ' + (y(0) + 12) + ')');
      bindTip(hit, function () {
        return '<b>' + esc(d.label) + '</b>' +
          '<span class="row"><i class="sw s-hist"></i>Historical ' + pct(d.hist_t4c) + '</span>' +
          '<span class="row"><i class="sw s-pred"></i>Predicted ' + pct(d.pred_t4c) + '</span>' +
          '<span class="row">' + int(d.contracts) + ' contracts</span>';
      });
    });
    node.innerHTML = ''; node.appendChild(svg);
  }
  function shortLabel(s) {
    return { 'Advanced Manufacturing': 'Adv. Mfg.', 'Space Domain Awareness': 'Space Domain' }[s] || s;
  }
  function topRounded(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }

  function histChart(node, hist, unitLabel) {
    var W = chartWidth(node), H = 250, m = { t: 22, r: 8, b: 40, l: 36 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var max = niceMax(Math.max.apply(null, hist.counts), 25);
    var step = max <= 100 ? 25 : 50;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Histogram of borrowers by expected credit loss' });
    var y = function (v) { return m.t + ih - (v / max) * ih; };
    for (var t = 0; t <= max; t += step) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: t === 0 ? 'axis' : 'gridline' }, svg);
      el('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t;
    }
    var n = hist.counts.length, band = iw / n;
    var peak = hist.counts.indexOf(Math.max.apply(null, hist.counts));
    hist.counts.forEach(function (c, i) {
      var x = m.l + band * i;
      var hit = el('rect', { x: x, y: m.t, width: band, height: ih, class: 'hit' }, svg);
      var h = y(0) - y(c);
      if (h > 0) el('path', { d: topRounded(x + 1, y(c), band - 2, h, 4), class: 'm-bar', 'pointer-events': 'none' }, svg);
      if (i === peak) el('text', { x: x + band / 2, y: y(c) - 6, 'text-anchor': 'middle', class: 'val' }, svg).textContent = c;
      if (i % 2 === 0 || n <= 6) el('text', { x: x, y: y(0) + 16, 'text-anchor': 'middle' }, svg).textContent = pct(hist.edges[i], 0);
      var lo = hist.edges[i], hi = hist.edges[i + 1];
      bindTip(hit, function () {
        return '<b>' + pct(lo, 0) + '&ndash;' + pct(hi, 0) + ' ' + unitLabel + '</b><span class="row">' + c + ' borrowers</span>';
      });
    });
    el('text', { x: W - m.r, y: y(0) + 16, 'text-anchor': 'end' }, svg).textContent = pct(hist.edges[n], 0);
    node.innerHTML = ''; node.appendChild(svg);
  }

  function foldChart(node, folds) {
    var W = chartWidth(node), H = 280, m = { t: 18, r: 8, b: 40, l: 40 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var all = [];
    folds.forEach(function (f) { all.push(f.p10, f.p90, f.net_return); });
    var max = niceMax(Math.max.apply(null, all), 0.02);
    var min = Math.max(0, Math.floor(Math.min.apply(null, all) / 0.02) * 0.02 - 0.02);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Realized net return by fold against Monte Carlo p10 to p90 range' });
    var y = function (v) { return m.t + ih - ((v - min) / (max - min)) * ih; };
    for (var t = min; t <= max + 1e-9; t += 0.02) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: Math.abs(t - min) < 1e-9 ? 'axis' : 'gridline' }, svg);
      el('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = Math.round(t * 100) + '%';
    }
    var band = iw / folds.length, bw = Math.min(18, band * 0.3);
    folds.forEach(function (f, i) {
      var cx = m.l + band * i + band / 2;
      var hit = el('rect', { x: m.l + band * i, y: m.t, width: band, height: ih, class: 'hit' }, svg);
      var top = y(f.p90), bot = y(f.p10);
      el('rect', { x: cx - bw / 2, y: top, width: bw, height: Math.max(4, bot - top), rx: 3, class: 'm-band', 'pointer-events': 'none' }, svg);
      el('line', { x1: cx - bw / 2 - 3, x2: cx + bw / 2 + 3, y1: y(f.p50), y2: y(f.p50), class: 'm-p50', 'pointer-events': 'none' }, svg);
      el('circle', { cx: cx, cy: y(f.net_return), r: 5.5, class: 'm-dot', 'pointer-events': 'none' }, svg);
      el('text', { x: cx, y: y(min) + 16, 'text-anchor': 'middle' }, svg).textContent = 'F' + f.fold;
      el('text', { x: cx, y: y(min) + 30, 'text-anchor': 'middle' }, svg).textContent = "'" + f.val_start.slice(2, 4);
      bindTip(hit, function () {
        return '<b>Fold ' + f.fold + ' &middot; ' + date(f.val_start) + '&ndash;' + date(f.val_end) + '</b>' +
          '<span class="row"><i class="sw s-pred"></i>Net return ' + pct(f.net_return) + '</span>' +
          '<span class="row"><i class="sw s-band"></i>MC ' + pct(f.p10) + ' / ' + pct(f.p50) + ' / ' + pct(f.p90) + '</span>' +
          '<span class="row">Loss: pred. ' + pct(f.pred_loss) + ', realized ' + pct(f.real_loss) + '</span>';
      });
    });
    node.innerHTML = ''; node.appendChild(svg);
  }

  // ---------- scorer ----------
  var SUB_LABELS = { OTHER: 'Other / not listed' };
  var DOMAIN_LABELS;
  function scorer(w, domains, model) {
    var form = document.getElementById('score-form');
    var dSel = document.getElementById('f-domain'), sSel = document.getElementById('f-sub');
    w.ohe_categories.mission_domain.forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = DOMAIN_LABELS[k] || k; dSel.appendChild(o);
    });
    w.ohe_categories.sub_agency_bucket.forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = SUB_LABELS[k] || k; sSel.appendChild(o);
    });
    dSel.value = 'KINETICS'; sSel.value = 'OTHER';
    var nNum = w.numeric_features.length;
    function score() {
      var f = form.elements;
      var obligated = Math.max(0, parseFloat(f.obligated.value) || 0);
      var feats = {
        log_obligated: Math.log1p(obligated),
        pop_days: Math.max(0, parseFloat(f.pop_days.value) || 0),
        mods_per_year: Math.max(0, parseFloat(f.mods_per_year.value) || 0),
        deob_fraction: Math.min(1, Math.max(0, parseFloat(f.deob_fraction.value) || 0))
      };
      var z = w.intercept, off = nNum;
      w.numeric_features.forEach(function (k, i) {
        z += w.coefficients[i] * (feats[k] - w.scaler_mean[i]) / w.scaler_scale[i];
      });
      var cats = { mission_domain: dSel.value, sub_agency_bucket: sSel.value };
      w.categorical_features.forEach(function (c) {
        w.ohe_categories[c].forEach(function (v, i) { if (cats[c] === v) z += w.coefficients[off + i]; });
        off += w.ohe_categories[c].length;
      });
      var p = 1 / (1 + Math.exp(-(w.calibration_slope * z + w.calibration_intercept)));
      document.getElementById('score-val').textContent = pct(p);
      document.getElementById('score-bar').style.width = (p * 100).toFixed(1) + '%';
      var dom = domains.filter(function (d) { return d.key === dSel.value; })[0];
      document.getElementById('score-base').style.left = 'calc(' + (dom.hist_t4c * 100).toFixed(1) + '% - 1px)';
      document.getElementById('score-ctx').textContent =
        'The marker shows the historical T4C rate for ' + dom.label + ' (' + pct(dom.hist_t4c) + ', n=' + dom.contracts + ').';
    }
    form.addEventListener('input', score);
    form.addEventListener('change', score);
    form.addEventListener('submit', function (e) { e.preventDefault(); score(); });
    score();
  }

  // ---------- load ----------
  fetch('data.json').then(function (r) { return r.json(); }).then(function (D) {
    var M = D.model;
    DOMAIN_LABELS = {};
    D.domains.forEach(function (d) { DOMAIN_LABELS[d.key] = d.label; });
    document.querySelectorAll('[data-k]').forEach(function (n) {
      var k = n.dataset.k;
      if (k === 'n_contracts') n.textContent = int(M.n_contracts);
      if (k === 'version') n.textContent = M.version;
      if (k === 'haircut') n.textContent = pct(M.haircut_placeholder, 0);
      if (k === 'spread') n.textContent = pct(M.spread_placeholder, 0);
    });

    tiles('model-tiles', [
      ['Contracts scored', int(M.n_contracts), M.n_t4c + ' terminated for convenience (' + pct(M.t4c_rate) + ')'],
      ['Borrowers', int(M.n_borrowers), 'unique contractors (UEIs)'],
      ['T4C model AUC', M.auc_logistic.toFixed(3), '5-fold cross-validated'],
      ['Avg. backtest net return', pct(M.mean_net_return), 'across 8 walk-forward folds']
    ]);

    var ratio = D.eta.domain / D.eta.agency;
    tiles('eta-tiles', [
      ['Domain η²', D.eta.domain.toFixed(3), 'T4C variance explained by mission domain'],
      ['Agency η²', D.eta.agency.toFixed(3), 'T4C variance explained by awarding agency'],
      ['Framing advantage', 'Domain framing explains ' + ratio.toFixed(1) + '× more T4C variance than agency',
        'n=' + int(M.n_contracts) + ' contracts, ' + M.n_t4c + ' T4C events', true]
    ]);

    var B = D.borrower_book;
    tiles('book-tiles', [
      ['Total borrowers', int(B.total), 'unique UEIs'],
      ['Total obligated', money(B.obligated), 'sum across borrowers'],
      ['Avg. expected credit loss', pct(B.avg_loss), 'across all borrowers'],
      ['Single-domain borrowers', pct(B.single_domain_share, 0), 'domain HHI = 1.0 (fully concentrated)']
    ]);

    var P = function (v) { return pct(v); };
    sortable(document.getElementById('domain-table'), D.domains, [
      { k: 'label', f: esc }, { k: 'contracts', f: int, r: 1 }, { k: 'obligated', f: money, r: 1 },
      { k: 'hist_t4c', f: P, r: 1 }, { k: 'pred_t4c', f: P, r: 1 }, { k: 'exp_loss', f: P, r: 1 }
    ], 'exp_loss');
    sortable(document.getElementById('book-table'), B.by_domain, [
      { k: 'label', f: esc }, { k: 'borrowers', f: int, r: 1 }, { k: 'obligated', f: money, r: 1 },
      { k: 'avg_t4c', f: P, r: 1 }, { k: 'avg_loss', f: P, r: 1 }, { k: 'avg_hhi', f: function (v) { return v.toFixed(2); }, r: 1 }
    ], 'avg_loss');

    document.querySelector('#fold-table tbody').innerHTML = D.folds.map(function (f) {
      var warn = f.real_loss > f.pred_loss;
      return '<tr' + (warn ? ' class="warn"' : '') + '><td>' + (warn ? '<span class="flag" title="Realized loss above predicted">&#9888;</span>' : '') + f.fold + '</td>' +
        '<td>' + date(f.val_start) + '</td><td>' + date(f.val_end) + '</td>' +
        '<td class="r">' + f.n_val_borrowers + '</td><td class="r">' + f.n_approved + '</td>' +
        '<td class="r">' + pct(f.capital) + '</td><td class="r">' + pct(f.pred_loss) + '</td>' +
        '<td class="r">' + pct(f.real_loss) + '</td><td class="r">' + pct(f.net_return) + '</td>' +
        '<td class="r">' + pct(f.p10) + ' / ' + pct(f.p50) + ' / ' + pct(f.p90) + '</td></tr>';
    }).join('');

    function drawCharts() {
      domainChart(document.getElementById('domain-chart'), D.domains);
      histChart(document.getElementById('loss-hist'), B.loss_hist, 'expected loss');
      foldChart(document.getElementById('fold-chart'), D.folds);
    }
    drawCharts();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(drawCharts, 150); });

    scorer(D.weights, D.domains, M);
  }).catch(function () {
    document.querySelector('#domains .wrap').insertAdjacentHTML('afterbegin',
      '<p class="note">The dashboard data could not be loaded. Please refresh the page.</p>');
  });
})();
