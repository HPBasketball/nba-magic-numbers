// NBA tiebreaker explainer. Port of standings.py (order_group / _criteria). Pure functions, no page code.
// D = the standings.json payload.
(function (root) {
  function ctx(D) {
    const idx = {}; D.names.forEach((n, i) => idx[n] = i);
    const meta = {}; D.teams.forEach(t => meta[t.name] = t);
    return { D, idx, meta };
  }
  function rec(C, t, opps) {               // [wins, losses] of t against the list of opponents
    let w = 0, l = 0; const i = C.idx[t];
    for (const u of opps) { if (u === t) continue; const j = C.idx[u]; w += C.D.h2h[i][j]; l += C.D.h2h[j][i]; }
    return [w, l];
  }
  const pctOf = ([w, l]) => (w + l) ? w / (w + l) : 0.5;
  const fmtRec = ([w, l]) => (w + l) ? `${w}-${l}` : "no games";
  function confTeams(C, conf) { return C.D.names.filter((n, i) => C.D.confOf[i] === conf); }
  function eligibleSet(C, conf) { return new Set(C.D.names.filter((n, i) => C.D.confOf[i] === conf && C.D.eligible[i])); }

  function criteria(C, S) {                // ordered criteria for this tied set; each has per-team numeric value + display text
    const two = S.length === 2, conf = C.D.confOf[C.idx[S[0]]];
    const other = conf === "East" ? "West" : "East";
    const sameDiv = new Set(S.map(t => C.D.divOf[C.idx[t]])).size === 1;
    const out = [];
    const mk = (name, why, f, show) => { const v = {}, d = {}; S.forEach(t => { const r = f(t); v[t] = r.v; d[t] = r.d; }); out.push({ name, why, v, d }); };
    const recCrit = (name, why, opps) => mk(name, why, t => { const r = rec(C, t, opps(t)); return { v: pctOf(r), d: `${fmtRec(r)} (${r[0] + r[1] ? pctOf(r).toFixed(3).replace(/^0/, "") : "—"})` }; });
    if (two) recCrit("Head-to-head", "Win % in games between the two teams.", () => S);
    mk("Division winner", "A team that won its division beats a team that did not.", t => { const w = C.meta[t].divWinner; return { v: w ? 1 : 0, d: w ? "Yes" : "No" }; });
    if (!two) recCrit("Record among tied teams", "Win % in games among all the tied teams.", () => S);
    if (sameDiv) { const dv = C.D.divOf[C.idx[S[0]]]; recCrit("Division record", "Win % against teams in their own division.", () => C.D.names.filter((n, i) => C.D.divOf[i] === dv)); }
    recCrit("Conference record", "Win % against teams in their own conference.", () => confTeams(C, conf));
    const eOwn = eligibleSet(C, conf);
    recCrit("Record vs playoff teams (own conference)", "Win % against own-conference teams currently inside the top 10 by record (playoff / play-in eligible).", () => [...eOwn]);
    if (two) { const eOth = eligibleSet(C, other); recCrit("Record vs playoff teams (other conference)", "Win % against other-conference teams currently inside the top 10 of their conference.", () => [...eOth]); }
    mk("Point differential", "Total points scored minus points allowed, all games.", t => { const i = C.idx[t]; const dd = C.D.pf[i] - C.D.pa[i]; return { v: dd, d: (dd > 0 ? "+" : "") + dd }; });
    return out;
  }

  // Returns {order:[team...], rounds:[{teams, restart, evaluated:[{name,why,d,best:[teams],separates}], decidedBy, groups:[[team..]..], unresolved}]}
  function explain(C, teams) {
    const rounds = [];
    function run(S, restart) {
      S = [...S].sort();
      if (S.length === 1) return S;
      const crits = criteria(C, S), evaluated = [];
      for (const c of crits) {
        const vals = [...new Set(S.map(t => c.v[t]))].sort((a, b) => b - a);
        const best = S.filter(t => c.v[t] === vals[0]);
        evaluated.push({ name: c.name, why: c.why, d: c.d, best: vals.length > 1 ? best : [], separates: vals.length > 1 });
        if (vals.length > 1) {
          const groups = vals.map(v => S.filter(t => c.v[t] === v));
          const round = { teams: S, restart, evaluated, decidedBy: c.name, groups, unresolved: false };
          rounds.push(round);
          let order = [];
          for (const g of groups) order = order.concat(run(g, true));
          return order;
        }
      }
      rounds.push({ teams: S, restart, evaluated, decidedBy: null, groups: [S], unresolved: true });
      return S;
    }
    const order = run(teams, false);
    return { order, rounds };
  }

  const api = { ctx, explain, criteria, rec, pctOf, fmtRec };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TB = api;
})(typeof window !== "undefined" ? window : globalThis);
