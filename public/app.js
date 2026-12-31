/* GreenInvest AI frontend */
(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'greeninvest.v3';
  const G = window.GreenInvest;
  const PAGES = [['home', 'Home'], ['evaluator', 'Benefit-to-Cost Evaluator'], ['selector', 'Budget-Constrained Portfolio Selector'], ['agent', 'AI Investment Agent'], ['portfolio', 'Portfolio'], ['selected', 'Selected Projects'], ['deferred', 'Deferred Projects'], ['finance', 'Financial Analysis'], ['logs', 'Execution Logs']];
  const blank = () => ({ type: '', cost: '' });
  const fresh = () => ({ budget: '', priority: 'balanced', projects: [blank(), blank(), blank()] });
  let state = fresh(), result = null, logs = [], mode = '', chat = [], request = 0, timer;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.projects)) state = Object.assign(fresh(), s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 1) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: d });
  const money = v => (v < 0 ? '−' : '') + '₹' + num(Math.abs(v), 2) + ' L';
  const payback = r => r.payback === null ? 'Never' : num(r.payback) + ' yrs';
  const tag = r => `<span class="tag ${r.selected ? '' : 'off'}">${r.selected ? 'Selected' : 'Deferred'}</span>`;
  const table = (heads, rows) => `<div class="card scroll"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const bars = (title, rows, value, fmt) => { const max = Math.max(1e-9, ...rows.map(r => Math.abs(value(r)))); return `<div class="card"><h3>${title}</h3>${rows.map(r => `<div class="barline"><span>${esc(r.name)}</span><div class="track"><i style="width:${Math.abs(value(r)) / max * 100}%${value(r) < 0 ? ';background:#c4643c' : ''}"></i></div><span>${fmt(value(r))}</span></div>`).join('')}</div>`; };
  const cards = rows => rows.length ? `<div class="rowcards" tabindex="0">${rows.map(r => `<article class="card pcard">${tag(r)} <span class="muted">Rank #${Number(r.rank)}</span><h3>${esc(r.name)}</h3><dl>${[['Project budget', money(r.cost)], ['Score', num(r.score)], ['Savings / year (₹ lakh)', num(r.savings, 2)], ['CO₂ cut t / year', num(r.co2)], ['Payback', payback(r)], ['ROI / year', num(r.roi) + '%'], ['Effort (1–5)', num(r.effort)], ['Share of budget', num(100 * r.cost / result.totals.budget) + '%']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><p class="muted">${esc(r.reason)}</p></article>`).join('')}</div>` : '<div class="card">No projects in this group.</div>';

  function drawInputs() {
    $('budget').value = state.budget;
    $('projects').innerHTML = state.projects.map((p, i) => `<div class="prow"><select data-row="${i}" data-key="type" aria-label="Type of project ${i + 1}"><option value="">Choose project type…</option>${Object.keys(G.KNOWLEDGE).map(t => `<option ${t === p.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><input data-row="${i}" data-key="cost" type="number" min="0" step="any" placeholder="Budget ₹ lakh" aria-label="Budget of project ${i + 1} in lakh" value="${esc(p.cost)}"><button type="button" class="ghost" data-remove="${i}" aria-label="Remove project ${i + 1}">✕</button></div>`).join('');
  }

  const empty = title => `<h2>${title}</h2><div class="card"><p>No results yet. Enter your budget and projects on the Home page.</p><a href="#home">Go to Home</a></div>`;
  function draw() {
    const t = result && result.totals;
    const rows = result ? result.rows : [], sel = rows.filter(r => r.selected), def = rows.filter(r => !r.selected);
    const ranked = [...rows].sort((a, b) => a.rank - b.rank);
    $('best').textContent = !result ? 'Run the analysis' : sel.length ? [...sel].sort((a, b) => a.rank - b.rank)[0].name : 'Nothing fits yet';
    $('stats').innerHTML = [['Budget used', t ? money(t.used) : '—', t ? 'of ' + money(t.budget) : ''], ['Savings / year (₹ lakh)', t ? num(t.savings, 2) : '—', 'estimated'], ['CO₂ cut t / year', t ? num(t.co2) : '—', 'estimated'], ['Projects selected', t ? t.count : '—', t ? def.length + ' deferred' : '']].map(([a, b, c]) => `<div class="stat"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('');

    $('evaluator').innerHTML = !result ? empty('Benefit-to-Cost Evaluator') : `<h2>Benefit-to-Cost Evaluator</h2><p class="muted">Tool 1 scores each project. Savings, CO₂ and effort are estimates from the agent's illustrative knowledge base, not measured data.</p>` +
      table(['Rank', 'Project', 'Budget', 'Savings / year (₹ lakh)', 'CO₂ cut t / year', 'Effort', 'CO₂ score', 'Financial score', 'Ease score', 'Total score', 'Score per lakh'], ranked.map(r => `<tr><td>${r.rank}</td><td><b>${esc(r.name)}</b></td><td>${money(r.cost)}</td><td>${num(r.savings, 2)}</td><td>${num(r.co2)}</td><td>${num(r.effort)}</td><td>${num(r.co2Score)}</td><td>${num(r.finScore)}</td><td>${num(r.easeScore)}</td><td><b>${num(r.score)}</b></td><td>${num(r.benefitPerCost, 2)}</td></tr>`));

    $('selector').innerHTML = !result ? empty('Budget-Constrained Portfolio Selector') : `<h2>Budget-Constrained Portfolio Selector</h2><div class="head"><span class="muted">Priority (optional):</span><div>${[['balanced', 'Balanced'], ['co2', 'CO₂ first'], ['savings', 'Savings first']].map(([k, l]) => `<button type="button" class="${state.priority === k ? 'on' : 'ghost'}" data-priority="${k}">${l}</button>`).join(' ')}</div></div><div class="cols">${bars('Budget allocation', sel.concat(t.remaining > 1e-9 ? [{ name: 'Unused', cost: t.remaining }] : []), r => r.cost, money)}<div class="card"><h3>Result</h3><p>${esc(result.summary)}</p><p><b>${money(t.used)}</b> of ${money(t.budget)} used (${num(t.utilization)}%). Portfolio score <b>${num(t.score)}</b>.</p><p class="muted">Tool 2 compares combinations and keeps the one with the highest total score within your budget${result.proven ? '' : ' (search limit reached)'}.</p></div></div>`;

    $('portfolio').innerHTML = !result ? empty('Portfolio') : `<h2>Portfolio of each project</h2><p class="muted">Scroll sideways to see every project.</p>${cards(sel.concat(def))}`;
    $('selected').innerHTML = !result ? empty('Selected Projects') : `<h2>Selected Projects (${sel.length})</h2>${cards(sel)}`;
    $('deferred').innerHTML = !result ? empty('Deferred Projects') : `<h2>Deferred Projects (${def.length})</h2><p class="muted">Deferred does not mean bad: another combination scores higher within this budget.</p>${cards(def)}`;

    $('finance').innerHTML = !result ? empty('Financial Analysis') : `<h2>Financial Analysis</h2><div class="cols">${bars('Savings / year (₹ lakh)', rows, r => r.savings, v => num(v, 2))}${bars('CO₂ cut t / year', rows, r => r.co2, v => num(v))}</div><br>` +
      table(['Project', 'Status', 'Budget', 'Savings / year (₹ lakh)', 'Payback', 'ROI / year', '5-year net gain'], rows.map(r => `<tr><td>${esc(r.name)}</td><td>${tag(r)}</td><td>${money(r.cost)}</td><td>${num(r.savings, 2)}</td><td>${payback(r)}</td><td>${num(r.roi)}%</td><td>${money(r.savings * 5 - r.cost)}</td></tr>`).concat(`<tr><td><b>Selected portfolio</b></td><td></td><td><b>${money(t.used)}</b></td><td><b>${num(t.savings, 2)}</b></td><td>${t.savings ? num(t.used / t.savings) + ' yrs' : 'Never'}</td><td>${t.used ? num(100 * t.savings / t.used) : 0}%</td><td><b>${money(t.savings * 5 - t.used)}</b></td></tr>`)) + '<p class="muted">Simple figures with constant savings. No discounting, inflation or maintenance cost.</p>';

    $('logs').innerHTML = `<h2>Execution Logs</h2><p class="muted">${esc(mode)}</p>` + (logs.length ? table(['Time', 'Step', 'Status', 'Details'], logs.map(l => `<tr><td>${esc(new Date(l.time).toLocaleTimeString('en-GB'))}</td><td><b>${esc(l.step)}</b></td><td><span class="tag ${l.status === 'success' ? '' : 'off'}">${esc(l.status)}</span></td><td class="wrap">${esc(l.detail)}</td></tr>`)) : '<div class="card">No runs yet.</div>');
    $('steps').innerHTML = result ? result.log.map(l => `<li><b>${esc(l.step)}</b><br><span class="muted">${esc(l.detail)}</span></li>`).join('') : '<li>Waiting for your budget and projects.</li>';
    $('chat').innerHTML = chat.map(m => `<p class="${m.me ? 'me' : ''}">${esc(m.text)}</p>`).join('') || `<p>${esc(result ? result.summary : 'Run an analysis, then ask me about it.')}</p>`;
    $('chat').scrollTop = $('chat').scrollHeight;
  }

  function answer(q) {
    if (!result) return 'Please enter your budget and projects on the Home page and run the analysis first.';
    const low = q.toLowerCase(), rows = result.rows, sel = rows.filter(r => r.selected), t = result.totals;
    const named = [...rows].sort((a, b) => b.name.length - a.name.length).find(r => low.includes(r.name.toLowerCase()));
    if (named) return `${named.name} is ${named.selected ? 'selected' : 'deferred'}. ${named.reason} Estimated savings ${num(named.savings, 2)} lakh and ${num(named.co2)} t CO₂ a year; payback ${payback(named)}.`;
    if (/best|top/.test(low)) { const b = [...sel].sort((a, c) => a.rank - c.rank)[0]; return b ? `${b.name} has the highest score (${num(b.score)}) in your portfolio.` : 'No project fits the budget.'; }
    if (/sav|money|financ/.test(low)) return `The selected projects save an estimated ${money(t.savings)} a year.`;
    if (/co2|co₂|carbon|environment/.test(low)) return `The selected projects cut an estimated ${num(t.co2)} t of CO₂ a year.`;
    if (/defer|reject|not selected/.test(low)) return rows.filter(r => !r.selected).map(r => r.name + ': ' + r.reason).join(' ') || 'Nothing is deferred.';
    return result.summary;
  }

  /* use the backend; if there is none (preview or static hosting), run the same engine here */
  async function callAgent(input) {
    if (location.protocol.startsWith('http') && !window.claude) {
      try {
        const res = await fetch('api/optimize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
        const data = await res.json();
        if (data && typeof data.ok === 'boolean') return Object.assign(data, { mode: 'Computed by the backend API' });
      } catch (e) {}
    }
    return Object.assign(G.runAgent(input), { mode: 'Computed in your browser (no backend here)' });
  }
  async function analyze() {
    const mine = ++request;
    const data = await callAgent({ budget: state.budget, priority: state.priority, projects: state.projects.filter(p => p.type || p.cost !== '') });
    if (mine !== request) return false;
    mode = data.mode; logs = data.log.concat(logs).slice(0, 100);
    $('errors').innerHTML = data.ok ? '' : data.errors.map(esc).join('<br>');
    result = data.ok ? data : null; chat = []; draw(); return data.ok;
  }

  function show() {
    const id = PAGES.some(p => p[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'home';
    document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.id === id));
    $('nav').innerHTML = PAGES.map(([k, l]) => `<a href="#${k}" ${k === id ? 'aria-current="page"' : ''}>${l}</a>`).join('');
    const active = $('nav').querySelector('[aria-current]'); $('nav').scrollLeft = active.offsetLeft - $('nav').offsetLeft - 60;
    scrollTo(0, 0);
  }

  const changed = () => { save(); if (!result) return; clearTimeout(timer); timer = setTimeout(analyze, 400); };
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.key) state.projects[t.dataset.row][t.dataset.key] = t.value;
    else if (t.id === 'budget') state.budget = t.value;
    else return;
    changed();
  });
  document.addEventListener('click', e => {
    const remove = e.target.closest('[data-remove]'), pr = e.target.closest('[data-priority]');
    if (remove) { state.projects.splice(+remove.dataset.remove, 1); drawInputs(); changed(); }
    if (pr) { state.priority = pr.dataset.priority; save(); analyze(); }
  });
  $('add').onclick = () => { state.projects.push(blank()); drawInputs(); save(); };
  $('analyze').onclick = async () => { save(); if (await analyze()) location.hash = 'agent'; };
  $('clear').onclick = () => { state = fresh(); result = null; logs = []; chat = []; mode = ''; request++; save(); $('errors').textContent = ''; drawInputs(); draw(); };
  $('sample').onclick = () => {
    state = { budget: 50, priority: 'balanced', projects: [['Rooftop Solar', 28], ['LED Lighting', 8], ['Rainwater Harvesting', 12], ['Waste Management', 9], ['EV Shuttle', 35], ['Tree Plantation', 4]].map(([type, cost]) => ({ type, cost })) };
    save(); drawInputs(); analyze();
  };
  $('ask').onsubmit = e => { e.preventDefault(); const q = $('q').value.trim().slice(0, 300); if (!q) return; chat.push({ me: true, text: q }, { text: answer(q) }); $('q').value = ''; draw(); };
  window.addEventListener('hashchange', show);
  drawInputs(); draw(); show();
})();
