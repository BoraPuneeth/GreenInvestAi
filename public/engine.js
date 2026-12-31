/* GreenInvest AI: the two agent tools. Runs on the server (Node) and, as a fallback, in the browser. */
(function (root) {
  const FEASIBILITY_SHARE = 0.2;

  /* KNOWLEDGE BASE: illustrative planning assumptions (fictional, not measured data).
     savings = lakh saved per year for each lakh invested; co2 = tonnes per year for each lakh invested. */
  const KNOWLEDGE = {
    'Rooftop Solar': { savings: 0.20, co2: 4.3, effort: 4 },
    'LED Lighting': { savings: 0.40, co2: 5.6, effort: 2 },
    'Solar Water Heater': { savings: 0.30, co2: 4.0, effort: 2 },
    'Efficient Cooling (HVAC)': { savings: 0.25, co2: 3.0, effort: 3 },
    'Rainwater Harvesting': { savings: 0.125, co2: 0.5, effort: 3 },
    'Greywater Recycling': { savings: 0.14, co2: 0.55, effort: 4 },
    'Smart Irrigation': { savings: 0.22, co2: 0.8, effort: 2 },
    'Waste Management': { savings: 0.20, co2: 3.3, effort: 3 },
    'Biogas Plant': { savings: 0.18, co2: 3.5, effort: 4 },
    'EV Shuttle': { savings: 0.12, co2: 1.9, effort: 4 },
    'Tree Plantation': { savings: 0, co2: 4.5, effort: 1 }
  };
  const PRIORITY = { balanced: { co2: 50, fin: 50 }, co2: { co2: 80, fin: 20 }, savings: { co2: 20, fin: 80 } };
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const isNum = v => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v));

  function validate(input) {
    if (!input || !Array.isArray(input.projects) || !input.projects.length) return ['Add at least one project.'];
    const errors = [];
    if (input.projects.length > 50) errors.push('The limit is 50 projects.');
    if (!isNum(input.budget) || Number(input.budget) <= 0) errors.push('Enter a total budget greater than 0.');
    input.projects.forEach((p, i) => {
      if (!p || !Object.prototype.hasOwnProperty.call(KNOWLEDGE, p.type)) errors.push('Project ' + (i + 1) + ': choose a project type.');
      if (!p || !isNum(p.cost) || Number(p.cost) <= 0) errors.push('Project ' + (i + 1) + ': enter a budget greater than 0.');
    });
    return errors;
  }

  /* agent step: estimate benefits from the knowledge base */
  function estimateBenefits(projects) {
    const total = {}, seen = {};
    projects.forEach(p => { total[p.type] = (total[p.type] || 0) + 1; });
    return projects.map(p => {
      const k = KNOWLEDGE[p.type], cost = Number(p.cost);
      seen[p.type] = (seen[p.type] || 0) + 1;
      return { name: total[p.type] > 1 ? p.type + ' ' + seen[p.type] : p.type, type: p.type, cost, savings: +(cost * k.savings).toFixed(2), co2: +(cost * k.co2).toFixed(1), effort: k.effort };
    });
  }

  /* TOOL 1: score and rank every project */
  function benefitToCostEvaluator(projects, priority) {
    const list = projects.map((p, id) => ({ id, name: p.name, type: p.type, cost: +p.cost, savings: +p.savings, co2: +p.co2, effort: +p.effort }));
    const max = f => Math.max(0, ...list.map(f));
    const maxCO2 = max(p => p.co2), maxSave = max(p => p.savings), maxRoi = max(p => p.savings / p.cost);
    const total = priority.co2 + priority.fin;
    const wc = total ? priority.co2 / total : 0.5, wf = 1 - wc;
    list.forEach(p => {
      p.co2Score = maxCO2 ? 100 * p.co2 / maxCO2 : 0;
      p.finScore = 50 * (maxSave ? p.savings / maxSave : 0) + 50 * (maxRoi ? p.savings / p.cost / maxRoi : 0);
      p.easeScore = 100 * (5 - p.effort) / 4;
      p.score = (1 - FEASIBILITY_SHARE) * (wc * p.co2Score + wf * p.finScore) + FEASIBILITY_SHARE * p.easeScore;
      p.payback = p.savings > 0 ? p.cost / p.savings : null;
      p.roi = 100 * p.savings / p.cost;
      p.benefitPerCost = p.score / p.cost;
    });
    [...list].sort((a, b) => b.score - a.score || a.cost - b.cost).forEach((p, i) => { p.rank = i + 1; });
    return { projects: list, weights: { co2: wc * (1 - FEASIBILITY_SHARE), fin: wf * (1 - FEASIBILITY_SHARE), ease: FEASIBILITY_SHARE } };
  }

  /* exact 0/1 knapsack by branch and bound */
  function solve(items, budget, forced, limit) {
    const must = forced === undefined ? [] : items.filter(p => p.id === forced);
    const c0 = sum(must, p => p.cost), v0 = sum(must, p => p.score);
    if (c0 > budget + 1e-9) return null;
    const free = items.filter(p => p.id !== forced && p.cost <= budget).sort((a, b) => b.score / b.cost - a.score / a.cost);
    let best = { value: v0, cost: c0, picks: [] }, nodes = 0, proven = true;
    const picks = [];
    (function go(i, cost, value) {
      if (++nodes > limit) { proven = false; return; }
      if (value > best.value + 1e-9 || (Math.abs(value - best.value) <= 1e-9 && cost < best.cost)) best = { value, cost, picks: picks.slice() };
      let room = budget - cost, bound = value;
      for (let j = i; j < free.length && room > 0; j++) {
        const take = Math.min(1, room / free[j].cost);
        bound += take * free[j].score; room -= take * free[j].cost;
      }
      if (i >= free.length || bound < best.value - 1e-9) return;
      const p = free[i];
      if (cost + p.cost <= budget + 1e-9) { picks.push(p); go(i + 1, cost + p.cost, value + p.score); picks.pop(); }
      go(i + 1, cost, value);
    })(0, c0, v0);
    return { set: must.concat(best.picks), value: best.value, cost: best.cost, proven };
  }

  /* TOOL 2: pick the best set of projects within the budget */
  function budgetConstrainedPortfolioSelector(evaluated, budget) {
    const best = solve(evaluated, budget, undefined, 2e6);
    const chosen = new Set(best.set.map(p => p.id));
    const selected = evaluated.filter(p => chosen.has(p.id)).sort((a, b) => a.rank - b.rank);
    const used = sum(selected, p => p.cost);

    const rows = evaluated.map(p => {
      const inSet = chosen.has(p.id);
      let reason;
      if (inSet) reason = 'Part of the highest-scoring combination that fits the budget.';
      else if (p.cost > budget) reason = 'Costs more than your whole budget.';
      else {
        const alt = solve(evaluated, budget, p.id, 3e5);
        const dropped = selected.filter(s => !alt.set.some(a => a.id === s.id)).map(s => s.name);
        reason = 'Including it would lower the portfolio score by ' + Math.max(0, best.value - alt.value).toFixed(1) + (dropped.length ? ' (it would replace ' + dropped.join(', ') + ').' : '.');
      }
      return Object.assign({}, p, { selected: inSet, reason });
    }).sort((a, b) => b.selected - a.selected || a.rank - b.rank);

    return { rows, proven: best.proven, totals: { budget, used, remaining: budget - used, utilization: 100 * used / budget, co2: sum(selected, p => p.co2), savings: sum(selected, p => p.savings), score: sum(selected, p => p.score), count: selected.length } };
  }

  /* agent: validate, call tool 1, call tool 2, explain, log */
  function runAgent(input) {
    const log = [];
    const add = (step, detail, status) => log.push({ time: new Date().toISOString(), step, detail, status: status || 'success' });
    add('Task received', ((input && input.projects) || []).length + ' projects, budget ' + (input && input.budget) + ' lakh');
    const errors = validate(input);
    if (errors.length) { add('Validation', errors.join(' '), 'failure'); return { ok: false, errors, log }; }
    add('Validation', 'All inputs are valid');
    const projects = estimateBenefits(input.projects);
    add('Knowledge base lookup', 'Estimated savings, CO2 and effort for ' + projects.length + ' projects from illustrative assumptions');
    const key = Object.prototype.hasOwnProperty.call(PRIORITY, input.priority) ? input.priority : 'balanced';
    const ev = benefitToCostEvaluator(projects, PRIORITY[key]);
    const pct = v => Math.round(v * 100) + '%';
    add('Tool 1: benefitToCostEvaluator()', 'Scored and ranked. Weights: CO2 ' + pct(ev.weights.co2) + ', financial ' + pct(ev.weights.fin) + ', ease ' + pct(ev.weights.ease));
    const pf = budgetConstrainedPortfolioSelector(ev.projects, +input.budget);
    add('Tool 2: budgetConstrainedPortfolioSelector()', pf.totals.count + ' selected, ' + (projects.length - pf.totals.count) + ' deferred, used ' + +pf.totals.used.toFixed(2) + ' of ' + pf.totals.budget + ' lakh', pf.proven ? 'success' : 'warning');
    const names = pf.rows.filter(r => r.selected).map(r => r.name);
    const summary = names.length
      ? 'Fund ' + names.join(', ') + '. Together they cut ' + +pf.totals.co2.toFixed(1) + ' t of CO2 a year and have the highest combined score that fits the budget' + (pf.proven ? '.' : ' found within the search limit.')
      : 'No project fits the budget. Increase the total budget.';
    add('Recommendation', summary);
    return { ok: true, summary, weights: ev.weights, rows: pf.rows, totals: pf.totals, proven: pf.proven, log };
  }

  const api = { KNOWLEDGE, estimateBenefits, validate, benefitToCostEvaluator, budgetConstrainedPortfolioSelector, runAgent, solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GreenInvest = api;
})(this);
