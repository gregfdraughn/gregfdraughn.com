// Lendability simulator: the credit layer's arithmetic, in the browser.
//
// Mirrors src/govcon/credit/grade.py (compute_grade, band_for, loss_probability,
// scenarios_for_band). Pillar scores are taken as given; the simulator varies the
// policy inputs layered on top of them. tests/test_simulator.py runs this file
// under JavaScriptCore and compares it with the Python model on varied inputs.
//
// Plain script, no modules: the dashboard inlines it and jsc loads it as-is.

var BANDS = ["Strong", "Adequate", "Watch", "Decline"];

function bandFor(grade, p) {
  if (grade >= p.bandStrong) return "Strong";
  if (grade >= p.bandAdequate) return "Adequate";
  if (grade >= p.bandWatch) return "Watch";
  return "Decline";
}

function lossProbability(band, p) {
  return Math.min(p.baselineLoss * p.multipliers[band], p.maxLoss);
}

function expectedCreditLoss(pLoss, shortfall, haircut) {
  return pLoss * haircut + (1 - pLoss) * shortfall;
}

// One borrower. b = {conversion, graduation, concentration, execution} pillar scores.
function scoreBorrower(b, p) {
  var w = p.weights;
  var grade = w.conversion * b.conversion + w.graduation * b.graduation
    + w.concentration * b.concentration + w.execution * b.execution;
  var band = bandFor(grade, p);
  var pBase = lossProbability(band, p);
  var pDown = Math.min(pBase * p.downsideMultiplier, p.maxLoss);
  var baseEcl = expectedCreditLoss(pBase, p.shortfall, p.haircut);
  var downEcl = expectedCreditLoss(pDown, p.shortfall, p.haircutPessimistic);
  return {
    grade: grade, band: band, pLoss: pBase,
    baseEcl: baseEcl, baseNet: p.spread - baseEcl,
    downEcl: downEcl, downNet: p.spread - downEcl,
    breakeven: downEcl,
  };
}

// Whole book, equal weight per borrower.
function simulate(borrowers, p) {
  var rows = borrowers.map(function (b) { return scoreBorrower(b, p); });
  var counts = { Strong: 0, Adequate: 0, Watch: 0, Decline: 0 };
  var sumBaseNet = 0, sumDownNet = 0, negDown = 0;
  rows.forEach(function (r) {
    counts[r.band] += 1;
    sumBaseNet += r.baseNet;
    sumDownNet += r.downNet;
    if (r.downNet < 0) negDown += 1;
  });
  var n = rows.length || 1;
  return {
    rows: rows,
    counts: counts,
    meanBaseNet: sumBaseNet / n,
    meanDownNet: sumDownNet / n,
    shareNegativeDownside: negDown / n,
  };
}

// Pillar weights must sum to one; the UI edits them freely and normalizes here.
function normalizeWeights(w) {
  var total = w.conversion + w.graduation + w.concentration + w.execution;
  if (!(total > 0)) throw new Error("Pillar weights must sum to more than zero");
  return {
    conversion: w.conversion / total, graduation: w.graduation / total,
    concentration: w.concentration / total, execution: w.execution / total,
  };
}
