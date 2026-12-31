# GreenInvest AI

A tool-using agent that picks the best set of sustainability projects for a budget.

## Run on your computer
Needs Node.js 18 or newer. There is nothing to install.

    npm test
    npm start          # open http://localhost:3000

## Deploy a public URL (Render)
1. Create a GitHub repository and upload the contents of this folder (server.js must be at the top level).
2. On render.com choose New > Web Service and connect the repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`. Choose the free plan.
4. Open the URL Render shows. `/api/health` should return {"status":"ok"}.

Docker alternative: `docker build -t greeninvest .` then `docker run -p 3000:3000 greeninvest`.

## Files
- server.js: backend (web server and REST API)
- public/engine.js: the agent and its two tools
- public/index.html, style.css, app.js: frontend

## API
POST /api/optimize

    {"budget":50,"priority":"balanced",
     "projects":[{"type":"LED Lighting","cost":8},{"type":"Rooftop Solar","cost":28}]}

Amounts are in Rs lakh. priority is optional: balanced, co2 or savings.

## Method
- The user gives only the budget and each project's type and cost.
- Savings, CO2 reduction and effort are ESTIMATED from the knowledge base in public/engine.js.
  These are illustrative fictional assumptions, not measured data. Edit them to match your own sources.
- benefitToCostEvaluator(): weighted CO2, financial and ease scores (ease is 20%).
- budgetConstrainedPortfolioSelector(): exact 0/1 knapsack within the budget.
- Payback, ROI and five-year gain are simple, undiscounted figures.
