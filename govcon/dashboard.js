/* SBIR Lendability Book — page logic. Credit arithmetic lives in sim.js (v4's own
   simulator, unchanged): BANDS, bandFor, lossProbability, expectedCreditLoss,
   scoreBorrower, simulate, normalizeWeights. */
(function () {
  'use strict';
  var root = document.documentElement;
  var NS = 'http://www.w3.org/2000/svg';
  var SHORT = { 'Office For Chemical And Biological Defense': 'Chem-Bio Defense', 'Defense Logistics Agency': 'DLA', 'Arpa-E': 'ARPA-E',
    'Defense Health Agency': 'DHA', 'Missile Defense Agency': 'MDA', 'Defense Advanced Research Projects Agency': 'DARPA',
    'Defense Threat Reduction Agency': 'DTRA', 'Special Operations Command': 'SOCOM' };
  var BAND_C = { Strong: 'var(--b-strong)', Adequate: 'var(--b-adequate)', Watch: 'var(--b-watch)', Decline: 'var(--b-decline)' };

  document.querySelector('.theme-toggle').addEventListener('click', function () {
    var dark = root.dataset.theme ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
  });
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------- helpers ----------
  function pct(x, d) { return (100 * x).toFixed(d == null ? 1 : d) + '%'; }
  function num(x) { return Math.round(x).toLocaleString('en-US'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, s, attrs) {
    var a = { x: x, y: y }; for (var k in attrs) a[k] = attrs[k];
    var t = el('text', a, parent); t.textContent = s; return t;
  }
  function svgFor(W, H, label) {
    return el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': label });
  }
  function widthOf(node) {
    var cs = getComputedStyle(node);
    var w = node.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(280, Math.min(w || 700, 1100));
  }
  function colPath(x, y, w, h) {   // 4px rounded data-end, square at the baseline
    var r = Math.min(4, w / 2, h);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }
  function rowPath(x, y, w, h) {
    var r = Math.min(4, h / 2, w);
    return 'M' + x + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) +
      'V' + (y + h - r) + 'Q' + (x + w) + ',' + (y + h) + ' ' + (x + w - r) + ',' + (y + h) + 'H' + x + 'Z';
  }

  // ---------- tooltip ----------
  var tip = document.getElementById('tip');
  function place(e) {
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = e.clientX + 14, y = e.clientY - h - 12;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y < 8) y = e.clientY + 16;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = y + 'px';
  }
  function bindTip(node, html) {
    function show(e) { node.classList.add('on'); tip.innerHTML = typeof html === 'function' ? html() : html; tip.hidden = false; place(e); }
    node.addEventListener('pointerenter', show);
    node.addEventListener('pointermove', place);
    node.addEventListener('pointerleave', function () { node.classList.remove('on'); tip.hidden = true; });
  }
  document.addEventListener('scroll', function () { tip.hidden = true; }, { passive: true });
  function row(color, s) { return '<span class="row">' + (color ? '<i class="sw" style="background:' + color + '"></i>' : '') + s + '</span>'; }

  // ---------- generic charts ----------
  // groups: [{label, values:[..], colors?:[..], tip}] ; series: [{name, color}]
  function columns(node, groups, series, o) {
    var W = widthOf(node), narrow = W < 620;
    var rotate = o.rotate && W < (o.rotateAt || 620);
    var m = { t: 22, r: 8, b: rotate ? (narrow ? 110 : 92) : (o.xLabel ? 48 : 32), l: rotate ? 84 : 46 };
    var H = (o.height || 300) + (rotate ? 50 : 0), iw = W - m.l - m.r, ih = H - m.t - m.b;
    var s = svgFor(W, H, o.label);
    var Y = function (v) { return m.t + ih - (v / o.yMax) * ih; };
    o.yTicks.forEach(function (v) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'base' : 'grid' }, s);
      text(s, m.l - 8, Y(v) + 4, o.yFmt(v), { 'text-anchor': 'end' });
    });
    var slot = iw / groups.length, k = Math.max(1, groups[0] ? groups[0].values.length : series.length);
    var bw = Math.max(2, Math.min(o.maxBar || 56, (slot * (o.fill || 0.78) - 2 * (k - 1)) / k));
    groups.forEach(function (g, i) {
      var cx = m.l + slot * i + slot / 2, x0 = cx - (bw * k + 2 * (k - 1)) / 2;
      var hit = el('rect', { x: m.l + slot * i, y: m.t, width: slot, height: ih, class: 'hit' }, s);
      g.values.forEach(function (v, j) {
        var h = Y(0) - Y(Math.min(v, o.yMax));
        if (h > 0.5) el('path', { d: colPath(x0 + j * (bw + 2), Y(Math.min(v, o.yMax)), bw, h), fill: g.colors ? g.colors[j] : series[j].color, 'pointer-events': 'none' }, s);
        if (o.valueLabels && (!narrow || k === 1)) text(s, x0 + j * (bw + 2) + bw / 2, Y(v) - 6, o.valueFmt(v), { 'text-anchor': 'middle', class: 'val' });
      });
      if (g.label) {
        if (rotate) {
          var ty = Y(0) + 14;
          text(s, cx, ty, g.label, { 'text-anchor': 'end', class: 'lbl', transform: 'rotate(-35 ' + cx + ' ' + ty + ')' });
        } else {
          text(s, cx, Y(0) + 20, g.label, { 'text-anchor': 'middle', class: 'lbl' });
        }
      }
      if (g.tip) bindTip(hit, g.tip);
    });
    if (o.xLabel) text(s, m.l + iw / 2, H - 6, o.xLabel, { 'text-anchor': 'middle' });
    node.replaceChildren(s);
    return { svg: s, Y: Y, m: m, W: W, H: H };
  }

  function hbars(node, items, o) {
    var W = widthOf(node), left = Math.min(o.left || 160, W * 0.45), right = 92, rowH = 42;
    var H = items.length * rowH + 8;
    var s = svgFor(W, H, o.label);
    var max = o.max || Math.max.apply(null, items.map(function (d) { return d.value; })) || 1;
    el('line', { x1: left, x2: left, y1: 0, y2: H, class: 'base' }, s);
    items.forEach(function (d, i) {
      var y = 4 + i * rowH, bh = 22, by = y + (rowH - bh) / 2;
      text(s, left - 10, by + bh / 2 + 4, d.label, { 'text-anchor': 'end', class: 'lbl' });
      var w = Math.max(0, (W - left - right) * d.value / max);
      if (w > 0.5) el('path', { d: rowPath(left, by, w, bh), fill: d.color }, s);
      text(s, left + w + 8, by + bh / 2 + 4, d.text, { class: 'val' });
      var hit = el('rect', { x: 0, y: y, width: W, height: rowH, class: 'hit' }, s);
      bindTip(hit, d.tip);
    });
    node.replaceChildren(s);
  }

  // ---------- data ----------
  fetch('data.json').then(function (r) { return r.json(); }).then(init).catch(function (err) {
    document.getElementById('overview').insertAdjacentHTML('afterbegin', '<p class="foot">The dashboard data could not be loaded. Please refresh the page.</p>');
    if (window.console) console.error(err);
  });

  function init(D) {
    var H = D.headline;
    var F = ['company', 'uei', 'p1', 'p1Lab', 'conv', 'p2Lab', 'grad', 'agencies', 'topics', 'firstYear', 'lastYear', 'pConv', 'pGrad', 'pConc', 'pExec'];
    var BOOK = D.borrowers.map(function (r) {
      var o = {}; F.forEach(function (k, i) { o[k] = r[i]; });
      o.pillars = { conversion: o.pConv, graduation: o.pGrad, concentration: o.pConc, execution: o.pExec };
      return o;
    });
    var DEFAULTS = JSON.parse(JSON.stringify(D.params));
    var params = JSON.parse(JSON.stringify(DEFAULTS));
    var result;

    document.getElementById('prov').innerHTML = 'Model v4 &middot; built ' + esc(D.provenance.built) +
      ' &middot; commit <span class="mono">' + esc(D.provenance.commit) + '</span> &middot; SBIR file SHA-256 <span class="mono">' + esc(D.provenance.sbir_sha256) + '</span>';
    document.querySelectorAll('[data-n="borrowers"]').forEach(function (n) { n.textContent = num(BOOK.length); });
    document.querySelectorAll('[data-n="tier12"]').forEach(function (n) { n.textContent = pct(H.tier12Share); });

    function kpis(id, items) {
      document.getElementById(id).innerHTML = items.map(function (t) {
        return '<div class="kpi"><span class="l">' + t[0] + '</span><span class="v' + (t[3] ? ' text' : '') + '">' + t[1] + '</span><span class="n">' + (t[2] || '') + '</span></div>';
      }).join('');
    }

    // ----- static sections -----
    kpis('kpi-conversion', [
      ['Phase I awards labeled', num(H.phase1Labelable), 'of ' + num(H.phase1Total) + ' in the universe'],
      ['Conversion rate', pct(H.conversionRate), 'Phase I &rarr; matched Phase II'],
      ['Matched by tracking number', pct(H.tier12Share), 'lineage tiers 1&ndash;2'],
      ['Holdout AUC', H.auc.toFixed(3), 'PR-AUC ' + H.prAuc.toFixed(3) + ' &middot; F1 ' + H.f1.toFixed(3)]
    ]);
    kpis('kpi-graduation', [
      ['Phase II awards labeled', num(H.phase2Labelable), 'five-year window inside FY2008+ contract data'],
      ['Graduation rate', pct(H.graduationRate), 'new non-SBIR contract &ge; $1M'],
      ['Explicit Phase III', num(H.explicitPhase3), 'FPDS research code SR3 or ST3']
    ]);
    document.getElementById('gate3').innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z"/></svg>' +
      '<div><b>Gate 3 failed, so grades are for firms, not segments.</b> The conversion model orders branches at Spearman &rho; ' + H.gate3Rho.toFixed(2) +
      ' against a ' + H.gate3Threshold.toFixed(2) + ' bar, and branch order is unstable even in the raw history. Don&rsquo;t price or allocate by agency, branch or topic from these grades.</div>';
    document.getElementById('seg-sub').textContent = '30% holdout, branches with at least 30 awards, sorted by realized rate. Spearman ρ = ' +
      H.gate3Rho.toFixed(2) + ' against the ' + H.gate3Threshold.toFixed(2) + ' release gate.';
    document.getElementById('model-sub').textContent = 'Logistic regression on ' + num(H.phase1Labelable) +
      ' labeled awards, 70/30 split. Regime indicators (COVID, Ukraine, election year) are fitted, then zeroed for every prediction.';
    (function () {
      var rows = D.coefficients, max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.coef); }));
      function name(f) {
        return f.replace(/^num__/, '').replace(/^cat__topic_family_bucket_/, 'solicitation round ').replace(/^cat__/, '').replace(/_/g, ' ')
          .replace(/^(branch|agency) (.+)$/, function (m0, k, v) { return k + ' ' + (v.length > 4 ? v.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/\bOf\b/g, 'of').replace(/\bThe\b/g, 'the') : v); });
      }
      document.getElementById('coef-table').innerHTML = '<thead><tr><th>Feature</th><th class="num">Coefficient</th><th class="bar-col"><span class="sr">Direction</span></th></tr></thead><tbody>' +
        rows.map(function (r) {
          var w = 50 * Math.abs(r.coef) / max, pos = r.coef >= 0;
          return '<tr><td>' + esc(name(r.feature)) + '</td><td class="num">' + (pos ? '+' : '−') + Math.abs(r.coef).toFixed(2) +
            '</td><td><div class="coef-bar"><i style="background:' + (pos ? 'var(--s-a)' : 'var(--s-b)') + ';' + (pos ? 'left:50%' : 'right:50%') + ';width:' + w + '%"></i><b></b></div></td></tr>';
        }).join('') + '</tbody>';
    })();

    function drawStatic() {
      var cNode = document.getElementById('chart-cohorts'), cNarrow = widthOf(cNode) < 620;
      columns(cNode, D.cohorts.filter(function (c) { return c.n >= 30; }).map(function (c) {
        return { label: (c.year % (cNarrow ? 5 : 2)) ? '' : String(c.year), values: [c.rate],
          tip: '<b>FY' + c.year + ' cohort</b>' + row('var(--s-a)', pct(c.rate) + ' converted') + row('', num(c.n) + ' labeled awards') };
      }), [{ name: 'Conversion', color: 'var(--s-a)' }], {
        label: 'Conversion rate by Phase I award year', yMax: 0.6, yTicks: [0, 0.2, 0.4, 0.6],
        yFmt: function (v) { return pct(v, 0); }, maxBar: 28, height: 260
      });

      var segs = D.segments.slice().sort(function (a, b) { return b.realized - a.realized; });
      columns(document.getElementById('chart-segments'), segs.map(function (g) {
        return { label: SHORT[g.name] || g.name, values: [g.realized, g.predicted],
          tip: '<b>' + esc(g.name) + '</b>' + row('var(--s-a)', 'Realized ' + pct(g.realized)) + row('var(--s-b)', 'Predicted ' + pct(g.predicted)) + row('', num(g.n) + ' holdout awards') };
      }), [{ name: 'Realized', color: 'var(--s-a)' }, { name: 'Predicted', color: 'var(--s-b)' }], {
        label: 'Predicted and realized conversion rate by branch, sorted by realized rate', yMax: 0.8, yTicks: [0, 0.2, 0.4, 0.6, 0.8],
        yFmt: function (v) { return pct(v, 0); }, rotate: true, rotateAt: 900, height: 300
      });

      hbars(document.getElementById('chart-tiers'), D.tiers.map(function (t) {
        return { label: 'Tier ' + t.tier + ' · ' + t.evidence, value: t.matches, color: t.accepted ? 'var(--s-b)' : 'var(--muted-bar)',
          text: t.accepted ? num(t.matches) : 'rejected',
          tip: '<b>Tier ' + t.tier + ': ' + esc(t.evidence) + '</b>' + row('', num(t.matches) + ' matches') + row('', t.accepted ? 'Counts as a conversion' : 'Rejected: no evidence it is the same project') };
      }), { label: 'Matches by lineage evidence tier', left: 170 });

      columns(document.getElementById('chart-grad'), D.graduationBySize.map(function (g) {
        return { label: g.bucket, values: [g.rate, g.phase3],
          tip: '<b>' + g.bucket + ' Phase II per firm</b>' + row('var(--s-a)', pct(g.rate) + ' graduated') + row('var(--s-b)', pct(g.phase3) + ' explicit Phase III') + row('', num(g.n) + ' Phase II awards') };
      }), [{ name: 'Graduated', color: 'var(--s-a)' }, { name: 'Explicit Phase III', color: 'var(--s-b)' }], {
        label: 'Graduation rate by number of Phase II awards the firm holds', yMax: 1, yTicks: [0, 0.25, 0.5, 0.75, 1],
        yFmt: function (v) { return pct(v, 0); }, valueLabels: true, valueFmt: function (v) { return pct(v, 0); },
        xLabel: 'Phase II awards held by the firm', height: 300
      });
    }

    // ----- simulator controls (same fields and ranges as the v4 dashboard) -----
    var FIELDS = [
      ['Pillar weights (normalized to 100%)', [
        ['w-conv', 'Conversion', ['weights', 'conversion'], 0, 1, 0.01, 'w'],
        ['w-grad', 'Graduation', ['weights', 'graduation'], 0, 1, 0.01, 'w'],
        ['w-conc', 'Concentration', ['weights', 'concentration'], 0, 1, 0.01, 'w'],
        ['w-exec', 'Execution', ['weights', 'execution'], 0, 1, 0.01, 'w']]],
      ['Band thresholds (grade)', [
        ['b-strong', 'Strong at or above', ['bandStrong'], 1, 5, 0.05, 'g'],
        ['b-adequate', 'Adequate at or above', ['bandAdequate'], 1, 5, 0.05, 'g'],
        ['b-watch', 'Watch at or above', ['bandWatch'], 1, 5, 0.05, 'g']]],
      ['Loss probability', [
        ['p-base', 'Baseline P(loss)', ['baselineLoss'], 0, 0.3, 0.001, 'p'],
        ['m-strong', 'Strong multiplier', ['multipliers', 'Strong'], 0, 5, 0.1, 'x'],
        ['m-adequate', 'Adequate multiplier', ['multipliers', 'Adequate'], 0, 5, 0.1, 'x'],
        ['m-watch', 'Watch multiplier', ['multipliers', 'Watch'], 0, 5, 0.1, 'x'],
        ['m-decline', 'Decline multiplier', ['multipliers', 'Decline'], 0, 5, 0.1, 'x'],
        ['m-down', 'Downside multiplier', ['downsideMultiplier'], 1, 4, 0.1, 'x']]],
      ['Recovery and pricing', [
        ['h-base', 'Settlement haircut', ['haircut'], 0, 1, 0.01, 'p'],
        ['h-pess', 'Downside haircut', ['haircutPessimistic'], 0, 1, 0.01, 'p'],
        ['es', 'Expected shortfall', ['shortfall'], 0, 0.2, 0.001, 'p'],
        ['spread', 'Lending spread', ['spread'], 0, 0.3, 0.0025, 'p']]]
    ];
    function getP(path, obj) { return path.length === 1 ? obj[path[0]] : obj[path[0]][path[1]]; }
    function setP(path, v) { if (path.length === 1) params[path[0]] = v; else params[path[0]][path[1]] = v; }
    function fmtField(kind, v) { return kind === 'p' ? pct(v, v < 0.1 ? 1 : 0) : kind === 'x' ? v.toFixed(1) + '×' : kind === 'w' ? pct(v, 0) : v.toFixed(2); }
    document.getElementById('fields').innerHTML = FIELDS.map(function (grp) {
      return '<fieldset><legend>' + esc(grp[0]) + '</legend>' + grp[1].map(function (f) {
        return '<div class="field"><label for="' + f[0] + '">' + esc(f[1]) + '</label><output id="' + f[0] + '-o" for="' + f[0] + '"></output>' +
          '<input type="range" id="' + f[0] + '" min="' + f[3] + '" max="' + f[4] + '" step="' + f[5] + '"></div>';
      }).join('') + '</fieldset>';
    }).join('');
    function syncInputs() { FIELDS.forEach(function (g) { g[1].forEach(function (f) { document.getElementById(f[0]).value = getP(f[2], params); }); }); }
    FIELDS.forEach(function (g) { g[1].forEach(function (f) {
      document.getElementById(f[0]).addEventListener('input', function (e) { setP(f[2], parseFloat(e.target.value)); recompute(); });
    }); });
    document.getElementById('reset').addEventListener('click', function () { params = JSON.parse(JSON.stringify(DEFAULTS)); syncInputs(); recompute(); });
    function effective() { var p = JSON.parse(JSON.stringify(params)); p.weights = normalizeWeights(p.weights); return p; }
    function modified() { return JSON.stringify(params) !== JSON.stringify(DEFAULTS); }

    // Self-check: v4's simulator at the model defaults must reproduce every published band.
    var check0 = simulate(BOOK.map(function (b) { return b.pillars; }), effective());
    var agree = check0.rows.filter(function (r, i) { return r.band === D.publishedBands[i]; }).length;

    function scenarioRows(p) {
      return BANDS.map(function (b) {
        var pl = lossProbability(b, p), pd = Math.min(pl * p.downsideMultiplier, p.maxLoss);
        var be = expectedCreditLoss(pl, p.shortfall, p.haircut), de = expectedCreditLoss(pd, p.shortfall, p.haircutPessimistic);
        return { band: b, pLoss: pl, baseEcl: be, baseNet: p.spread - be, downNet: p.spread - de, breakeven: de };
      });
    }
    function pill(b) { return '<span class="pill" style="--c:' + BAND_C[b] + '">' + b + '</span>'; }
    function scenarioTable(id, p) {
      document.getElementById(id).innerHTML = '<thead><tr><th>Band</th><th class="num">P(loss)</th><th class="num">Expected loss</th><th class="num">Net, base</th><th class="num">Net, downside</th><th class="num">Break-even</th></tr></thead><tbody>' +
        scenarioRows(p).map(function (r) {
          return '<tr><td>' + pill(r.band) + '</td><td class="num">' + pct(r.pLoss) + '</td><td class="num">' + pct(r.baseEcl) +
            '</td><td class="num">' + pct(r.baseNet) + '</td><td class="num">' + pct(r.downNet) + '</td><td class="num">' + pct(r.breakeven) + '</td></tr>';
        }).join('') + '</tbody>';
    }

    // ----- borrower book: aggregates over the current grades -----
    var bookSort = { key: 'bandIdx', dir: 1 };
    var fAg = document.getElementById('f-ag'), fP1 = document.getElementById('f-p1'), fYr = document.getElementById('f-yr');
    [fAg, fP1, fYr].forEach(function (n) { n.addEventListener('input', renderBook); });
    document.querySelectorAll('#book-table th').forEach(function (th) {
      th.tabIndex = 0;
      function go() {
        var k = th.dataset.key;
        if (bookSort.key === k) bookSort.dir = -bookSort.dir; else { bookSort.key = k; bookSort.dir = k === 'bandIdx' ? 1 : -1; }
        renderBook();
      }
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    function filtered() {
      var ag = +fAg.value, p1 = +fP1.value, yr = +fYr.value;
      return BOOK.filter(function (b) {
        return b.p1 >= p1 && b.lastYear >= yr && (ag === 0 || (ag === 1 ? b.agencies === 1 : b.agencies >= ag));
      });
    }
    function mean(a, f) { return a.length ? a.reduce(function (s, x) { return s + f(x); }, 0) / a.length : NaN; }
    function median(a) { if (!a.length) return NaN; var s = a.slice().sort(function (x, y) { return x - y; }), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
    function renderBook() {
      document.getElementById('f-p1-o').textContent = fP1.value === '1' ? 'Any' : fP1.value + '+';
      document.getElementById('f-yr-o').textContent = 'FY' + fYr.value;
      var rows = filtered();
      var sa = rows.filter(function (b) { return b.r.band === 'Strong' || b.r.band === 'Adequate'; }).length;
      kpis('kpi-book', [
        ['Borrowers', num(rows.length), rows.length === BOOK.length ? 'active since FY' + H.activeSince : 'of ' + num(BOOK.length) + ' match the filters'],
        ['Average grade', rows.length ? mean(rows, function (b) { return b.r.grade; }).toFixed(2) : '—', 'on the 1.0&ndash;5.0 scale'],
        ['Strong + Adequate', rows.length ? pct(sa / rows.length) : '—', num(sa) + ' borrowers'],
        ['Median break-even spread', rows.length ? pct(median(rows.map(function (b) { return b.r.breakeven; }))) : '—', 'downside case, per borrower']
      ]);
      var agg = BANDS.map(function (band, i) {
        var g = rows.filter(function (b) { return b.r.band === band; });
        return { band: band, bandIdx: i, n: g.length, grade: mean(g, function (b) { return b.r.grade; }),
          conv: mean(g, function (b) { return b.conv; }), grad: mean(g, function (b) { return b.grad; }),
          p1: mean(g, function (b) { return b.p1; }), agencies: mean(g, function (b) { return b.agencies; }),
          breakeven: mean(g, function (b) { return b.r.breakeven; }),
          pillars: ['pConv', 'pGrad', 'pConc', 'pExec'].map(function (k) { return mean(g, function (b) { return b[k]; }); }) };
      });
      var sorted = agg.slice().sort(function (a, b) {
        var x = a[bookSort.key], y = b[bookSort.key];
        x = isNaN(x) ? -Infinity : x; y = isNaN(y) ? -Infinity : y;
        return (x - y) * bookSort.dir;
      });
      function f(v, fmt) { return isNaN(v) ? '—' : fmt(v); }
      document.querySelector('#book-table tbody').innerHTML = sorted.map(function (a) {
        return '<tr><td>' + pill(a.band) + '</td><td class="num">' + num(a.n) + '</td><td class="num">' + f(a.grade, function (v) { return v.toFixed(2); }) +
          '</td><td class="num">' + f(a.conv, pct) + '</td><td class="num">' + f(a.grad, pct) + '</td><td class="num">' + f(a.p1, function (v) { return v.toFixed(1); }) +
          '</td><td class="num">' + f(a.agencies, function (v) { return v.toFixed(1); }) + '</td><td class="num">' + f(a.breakeven, pct) + '</td></tr>';
      }).join('');
      document.querySelectorAll('#book-table th').forEach(function (th) {
        th.removeAttribute('aria-sort');
        if (th.dataset.key === bookSort.key) th.setAttribute('aria-sort', bookSort.dir > 0 ? 'ascending' : 'descending');
      });

      var present = agg.filter(function (a) { return a.n > 0; });
      var node = document.getElementById('chart-pillars');
      if (!present.length) { node.innerHTML = '<p class="foot">No borrowers match the filters.</p>'; return; }
      var names = ['Conversion', 'Graduation', 'Concentration', 'Execution'];
      var holder = document.createElement('div');
      node.replaceChildren(holder);
      holder.style.minHeight = '1px';
      columns(holder, names.map(function (nm, i) {
        return { label: widthOf(node) < 560 ? nm.slice(0, 4) + '.' : nm, values: present.map(function (a) { return a.pillars[i]; }), colors: present.map(function (a) { return BAND_C[a.band]; }),
          tip: '<b>' + nm + ' pillar</b>' + present.map(function (a) { return row(BAND_C[a.band], a.band + ' ' + a.pillars[i].toFixed(2) + ' (n=' + num(a.n) + ')'); }).join('') };
      }), present.map(function (a) { return { name: a.band, color: BAND_C[a.band] }; }), {
        label: 'Average pillar score by band', yMax: 5, yTicks: [0, 1, 2, 3, 4, 5], yFmt: function (v) { return v.toFixed(0); }, maxBar: 34, height: 260
      });
      node.insertAdjacentHTML('afterbegin', '<div class="legend">' + present.map(function (a) {
        return '<span><i class="sw" style="background:' + BAND_C[a.band] + '"></i>' + a.band + ' (' + num(a.n) + ')</span>';
      }).join('') + '</div>');
    }

    // ----- named borrower table -----
    var gState = { q: '', band: 'All', sort: 'grade', dir: -1, limit: 25 };
    var GCOLS = [
      ['company', 'Contractor', 0, 'co'], ['band', 'Band', 0], ['grade', 'Grade', 1],
      ['p1', 'Phase I', 1], ['conv', 'Conversion', 1], ['grad', 'Graduation', 1],
      ['agencies', 'Agencies', 1], ['lastYear', 'Last award', 1], ['breakeven', 'Break-even', 1]];
    var gHead = document.querySelector('#grades-table thead');
    gHead.innerHTML = '<tr>' + GCOLS.map(function (c) { return '<th data-key="' + c[0] + '"' + (c[2] ? ' class="num"' : '') + '>' + c[1] + '</th>'; }).join('') + '</tr>';
    gHead.querySelectorAll('th').forEach(function (th) {
      th.tabIndex = 0;
      function go() {
        var k = th.dataset.key;
        if (gState.sort === k) gState.dir = -gState.dir; else { gState.sort = k; gState.dir = (k === 'company' || k === 'band') ? 1 : -1; }
        renderGrades(true);
      }
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    var bandBox = document.getElementById('band-filter');
    bandBox.innerHTML = ['All'].concat(BANDS).map(function (b) { return '<button type="button" aria-pressed="' + (b === 'All') + '" data-band="' + b + '">' + b + '</button>'; }).join('');
    bandBox.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      gState.band = b.dataset.band;
      bandBox.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderGrades(true);
    });
    document.getElementById('q').addEventListener('input', function (e) { gState.q = e.target.value.trim().toUpperCase(); renderGrades(true); });
    document.getElementById('more').addEventListener('click', function () { gState.limit += 25; renderGrades(false); });
    function gVal(b, k) { return k === 'grade' ? b.r.grade : k === 'band' ? BANDS.indexOf(b.r.band) : k === 'breakeven' ? b.r.breakeven : b[k]; }
    function renderGrades(reset) {
      if (reset) gState.limit = 25;
      var rows = BOOK.filter(function (b) {
        return (gState.band === 'All' || b.r.band === gState.band) &&
          (!gState.q || b.company.toUpperCase().indexOf(gState.q) >= 0 || String(b.uei).toUpperCase().indexOf(gState.q) >= 0);
      });
      rows.sort(function (a, b) {
        var x = gVal(a, gState.sort), y = gVal(b, gState.sort);
        return (typeof x === 'string' ? x.localeCompare(y) : x - y) * gState.dir;
      });
      var shown = rows.slice(0, gState.limit);
      document.querySelector('#grades-table tbody').innerHTML = shown.length ? shown.map(function (b) {
        return '<tr><td class="co">' + esc(b.company) + '<span class="uei">' + esc(b.uei) + '</span></td><td>' + pill(b.r.band) +
          '</td><td class="num"><b>' + b.r.grade.toFixed(2) + '</b></td><td class="num">' + num(b.p1) + '</td><td class="num">' + (b.p1Lab ? pct(b.conv) : '\u2014') +
          '</td><td class="num">' + (b.p2Lab ? pct(b.grad) : '\u2014') + '</td><td class="num">' + b.agencies +
          '</td><td class="num">' + b.lastYear + '</td><td class="num">' + pct(b.r.breakeven) + '</td></tr>';
      }).join('') : '<tr><td class="empty" colspan="' + GCOLS.length + '">No borrowers match.</td></tr>';
      gHead.querySelectorAll('th').forEach(function (th) {
        th.removeAttribute('aria-sort');
        if (th.dataset.key === gState.sort) th.setAttribute('aria-sort', gState.dir > 0 ? 'ascending' : 'descending');
      });
      document.getElementById('grades-count').textContent = 'Showing ' + num(shown.length) + ' of ' + num(rows.length) + ' borrowers';
      document.getElementById('more').hidden = shown.length >= rows.length;
    }

    function histogram(node, grades, p) {
      var bins = []; for (var i = 0; i < 40; i++) bins.push(0);
      grades.forEach(function (g) { bins[Math.min(39, Math.max(0, Math.floor((g - 1) / 0.1)))]++; });
      var max = Math.max.apply(null, bins) || 1, yMax = Math.ceil(max / 100) * 100 || 10;
      var c = columns(node, bins.map(function (n, i) {
        var g0 = 1 + i * 0.1, band = bandFor(g0 + 0.05, p);
        return { label: '', values: [n], colors: [BAND_C[band]],
          tip: '<b>Grade ' + g0.toFixed(1) + '&ndash;' + (g0 + 0.1).toFixed(1) + '</b>' + row(BAND_C[band], band) + row('', num(n) + ' borrowers') };
      }), [{ name: 'Borrowers', color: 'var(--b-watch)' }], {
        label: 'Distribution of Lendability Grades', yMax: yMax, yTicks: [0, yMax / 2, yMax], yFmt: num, maxBar: 40, fill: 0.92, height: 260
      });
      var X = function (g) { return c.m.l + (g - 1) / 4 * (c.W - c.m.l - c.m.r); };
      [1, 2, 3, 4, 5].forEach(function (g) { text(c.svg, X(g), c.Y(0) + 20, g.toFixed(1), { 'text-anchor': g === 1 ? 'start' : g === 5 ? 'end' : 'middle' }); });
      [['Watch', p.bandWatch], ['Adequate', p.bandAdequate], ['Strong', p.bandStrong]].forEach(function (b) {
        el('line', { x1: X(b[1]), x2: X(b[1]), y1: c.m.t - 8, y2: c.Y(0), class: 'thr' }, c.svg);
        text(c.svg, X(b[1]) + 4, c.m.t - 2, c.W < 560 ? b[0].charAt(0) : b[0] + ' ' + b[1].toFixed(1), { class: 'lbl' });
      });
    }

    function recompute() {
      var p = effective();
      result = simulate(BOOK.map(function (b) { return b.pillars; }), p);
      BOOK.forEach(function (b, i) { b.r = result.rows[i]; });
      FIELDS.forEach(function (g) { g[1].forEach(function (f) {
        document.getElementById(f[0] + '-o').textContent = fmtField(f[6], getP(f[2], f[6] === 'w' ? p : params));
      }); });
      var mod = modified();
      var chk = document.getElementById('check');
      chk.className = 'check' + (mod ? ' mod' : '');
      chk.innerHTML = '<i class="dot"></i>' + (mod
        ? 'Custom settings: grades, bands and scenarios across this page reflect your inputs.'
        : 'Model defaults: reproduce ' + num(agree) + ' of ' + num(BOOK.length) + ' published grades.');
      var tag = mod ? ' Simulator settings changed.' : '';
      var sa = result.counts.Strong + result.counts.Adequate;
      kpis('kpi-overview', [
        ['Active borrowers', num(BOOK.length), 'firms with an SBIR award since FY' + H.activeSince],
        ['Strong + Adequate', pct(sa / BOOK.length), num(sa) + ' borrowers at current settings'],
        ['Conversion rate', pct(H.conversionRate), 'Phase I &rarr; Phase II, ' + num(H.phase1Labelable) + ' labeled'],
        ['Graduation rate', pct(H.graduationRate), 'Phase II &rarr; contract &ge; $1M']
      ]);
      document.getElementById('bands-sub').textContent = 'Lendability Grade bands at the current settings.' + tag;
      document.getElementById('scen-sub').textContent = 'Per borrower, at a ' + pct(p.spread) + ' lending spread.' + tag;
      hbars(document.getElementById('chart-bands'), BANDS.map(function (b) {
        var n = result.counts[b];
        return { label: b, value: n, color: BAND_C[b], text: num(n) + ' · ' + pct(n / BOOK.length, 0),
          tip: '<b>' + b + '</b>' + row(BAND_C[b], num(n) + ' borrowers') + row('', pct(n / BOOK.length) + ' of the book') + row('', 'P(loss) ' + pct(lossProbability(b, p))) };
      }), { label: 'Borrowers by band', left: 90 });
      scenarioTable('scen-table', p);
      scenarioTable('sim-scen', p);
      kpis('kpi-sim', [
        ['Strong + Adequate', pct(sa / BOOK.length), num(sa) + ' borrowers'],
        ['Mean net return, base', pct(result.meanBaseNet, 2), 'equal weight per borrower'],
        ['Mean net return, downside', pct(result.meanDownNet, 2), 'stressed P(loss), pessimistic haircut'],
        ['Negative in downside', pct(result.shareNegativeDownside), 'borrowers below zero net']
      ]);
      histogram(document.getElementById('chart-hist'), result.rows.map(function (r) { return r.grade; }), p);
      renderBook();
      renderGrades(true);
    }

    syncInputs();
    drawStatic();
    recompute();
    var rt, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(rt); rt = setTimeout(function () { drawStatic(); recompute(); }, 150);
    });
  }
})();
