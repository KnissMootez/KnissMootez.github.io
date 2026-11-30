// Interactive demos. Every value shown comes from a public repo or from my defense slides:
//  - NetworkAnalyzer walkthrough and the three-run example: defense slides + public README
//  - 5G slicing replay: assets/data/slicing-eval.json, built from the CI evaluation artifact (1 Nov 2026)
//  - SDN firewall: the controller's documented rules (README), re-implemented for the browser
//  - Anomaly replay: assets/data/incidents.json, built from data/network_b.csv, alarms and saved agent results
(function () {
  "use strict";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function onVisible(node, fn) {
    if (!node) return;
    if (!("IntersectionObserver" in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fn(); }
    }, { rootMargin: "400px" });
    io.observe(node);
  }

  /* ======================================================================
     1. NetworkAnalyzer: pipeline walkthrough + "same question, three runs"
     ====================================================================== */
  (function () {
    var list = $("#pipe-steps"), panel = $("#pipe-panel");
    if (!list) return;
    var steps = [
      { t: "Can it be answered as asked?", f: "clarification gate",
        p: ["\"5G upsell opportunities by region\" sounds specific. It isn't: everyone with a 5G handset on a 4G plan? Only the high-value ones? Only those also at churn risk? Three lists, three campaigns, three costs.",
            "So the agent offers the readings and lets the person pick. It never asks to define something the data already defines: \"high-value\" is a column, so that skips the gate."] },
      { t: "Fetch only the schema it needs", f: "rag_retriever.py · schema_graph_retriever.py",
        p: ["RAG over the schema instead of documents. An intent classifier routes the question to the network database, the commercial one, or both (joined on one key).",
            "A schema knowledge graph injects only the tables and join paths this question needs, and hybrid BM25 + FAISS search surfaces worked SQL examples."] },
      { t: "Loop: one action per round", f: "run_sql · inspect_schema",
        p: ["Read the question, pick exactly one tool, look at what came back, decide again. run_sql and inspect_schema feed another round; conclude and propose_action end it.",
            "The tools have validated input shapes. The first prototype parsed a text convention with regular expressions, and a small drift in phrasing broke it silently. The loop didn't change; the contract did.",
            "Every run_sql step is shown to the user, including queries that returned nothing."] },
      { t: "Check the query before it runs", f: "schema check",
        p: ["Every statement is checked against the real schema. A column that doesn't exist (common when a table has many similar field names) fails before anything runs, and the real column names go back so the model corrects instead of guessing."] },
      { t: "Check the answer before it's shown", f: "_grounding_issues · _ungrounded_negatives",
        p: ["Does every number in the answer appear in the rows just queried? If more than half can't be traced, the answer is regenerated once, restricted to what the results contain.",
            "Claims about what is not happening (\"nothing else is affected\") are checked too, because a confident wrong negative sends an operator to the wrong fault."] },
      { t: "Answer, chart, recommendation", f: "conclude(text, chart, recommendations…)",
        p: ["The answer comes with its chart, the SQL steps behind it, and recommendations, for example subscriber segments mapped to a commercial strategy.",
            "Ask the same question a minute later and the number may have moved: a simulator advances both databases every 30 s, so an agent that memorised its first answer would get caught."] },
      { t: "Propose, never execute", f: "propose_action → MQTT → ops_server.py",
        p: ["Anything with consequences, like launching a campaign, is published on an MQTT bus. A separate ops portal stores it as pending, and only a human approval writes a real row. Reject it and nothing happens.",
            "Result: zero autonomous executions under adversarial prompts."] }
    ];
    var buttons = [];
    function select(i, focus) {
      buttons.forEach(function (b, j) { b.setAttribute("aria-selected", String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      if (focus) buttons[i].focus();
      var s = steps[i];
      panel.innerHTML = "";
      panel.appendChild(el("h5", null, s.t));
      panel.appendChild(el("div", { class: "file" }, s.f));
      s.p.forEach(function (x) { panel.appendChild(el("p", null, x)); });
      panel.setAttribute("aria-labelledby", buttons[i].id);
    }
    steps.forEach(function (s, i) {
      var li = el("li", { role: "presentation" });
      var b = el("button", { type: "button", role: "tab", id: "pipe-tab-" + i, "aria-controls": "pipe-panel" }, s.t);
      b.addEventListener("click", function () { select(i); });
      b.addEventListener("keydown", function (e) {
        var k = e.key, n = null;
        if (k === "ArrowDown" || k === "ArrowRight") n = (i + 1) % steps.length;
        if (k === "ArrowUp" || k === "ArrowLeft") n = (i - 1 + steps.length) % steps.length;
        if (k === "Home") n = 0; if (k === "End") n = steps.length - 1;
        if (n !== null) { e.preventDefault(); select(n, true); }
      });
      li.appendChild(b); list.appendChild(li); buttons.push(b);
    });
    select(0);

    // Same question before the fix (three runs, nothing changed) and after it. From my defense slides.
    var runBtn = $("#csr-run"), out = $("#csr-out");
    var runs = [
      ["warn", "before the fix, run 1 → 38.77%  “so nearly 61% of attempts are failing”"],
      ["warn", "before the fix, run 2 → 98.89%  “based on the average dropped call rate”"],
      ["bad", "before the fix, run 3 → 0%  “which indicates a critical issue”"]
    ];
    var after = [
      ["info", "-- the fix --"],
      ["ok", "after: “The database does not contain a direct metric for call setup success rate.”"],
      ["ok", "       closest available metric: dropped call rate, 1.552% (live figure)"],
      ["ok", "       “it excludes failed attempts to initiate calls, so it cannot answer this”"]
    ];
    var n = 0;
    function line(cls, txt) { var d = el("div", cls ? { class: cls } : null); d.textContent = txt; out.appendChild(d); out.scrollTop = out.scrollHeight; }
    function label(t) { runBtn.lastChild.textContent = t; }
    function reset() { out.innerHTML = ""; line("t", "> What is the call setup success rate?"); n = 0; label("Run it"); }
    reset();
    runBtn.addEventListener("click", function () {
      if (n === 4) { reset(); return; }
      if (n < 3) {
        line(runs[n][0], runs[n][1]); n++;
        label(n < 3 ? "Run again" : "Apply the fix");
        if (n === 3) line("t", "nothing changed between these runs. no such column exists.");
        return;
      }
      after.forEach(function (a) { line(a[0], a[1]); });
      n = 4; label("Start over");
    });
  })();

  /* ======================================================================
     2. 5G slicing: replay the CI evaluation
     ====================================================================== */
  (function () {
    var root = $("#sl-demo");
    if (!root) return;
    var LABELS = {
      "urllc-basic": "Remote surgery, < 10 ms", "embb-basic": "4K video, ≥ 40 Mbps", "mmtc-vague": "“An IoT sensor fleet”",
      "units-kbps": "6000 kbps telemetry", "units-gbps": "0.05 Gbps backup", "cap-only": "Cap only: ≤ 20 Mbps",
      "loose-latency": "AR glasses, < 30 ms", "range-tight": "Between 20 and 21 Mbps", "exact-10": "Exactly 10 Mbps",
      "exact-30": "Exactly 30 Mbps", "coexist": "Next to a running video slice", "pick-free-pair": "No hosts given",
      "slow-path-full": "Slow path already full", "too-big": "150 Mbps on 100 Mbit/s links", "wire-overhead": "99 Mbps (headers!)",
      "unknown-host": "Unknown host h99", "not-slicing": "Weather in Tunis", "contradictory": "≥ 50 but ≤ 30 Mbps",
      "latency-impossible": "Under 1 ms", "pair-taken": "Host pair already taken", "no-capacity": "No capacity left"
    };
    var GROUPS = [["normal", "Normal requests"], ["tight", "Tight targets: measurement decides"], ["context", "With slices already running"], ["reject", "Must be refused"]];
    var data = null, chips = {}, timers = [];

    function trace(run, expect) {
      var items = [["ok", "read the intent"]];
      if (run.attempts === 0) {
        items.push(["ok", "refused before touching the network"]);
        return items;
      }
      items.push(["ok", "plan the slice on the " + run.path + " path"]);
      for (var a = 1; a <= run.attempts; a++) {
        var last = a === run.attempts;
        if (!last) { items.push(["warn", "attempt " + a + ": measured in the test copy → target missed, repair"]); continue; }
        if (run.deployed) { items.push(["ok", "attempt " + a + ": measured in the test copy → targets met"]); items.push(["ok", "deploy"]); }
        else { items.push(["bad", "attempt " + a + ": measured in the test copy → target missed"]); items.push(["bad", "no repair loop → not deployed"]); }
      }
      return items;
    }
    function fill(box, run, expect) {
      var pill = box.querySelector("h5 span"), ul = box.querySelector("ul"), p = box.querySelector("p");
      pill.className = "pill " + (run.ok ? "ok" : "bad");
      pill.textContent = run.ok ? "✓ correct" : "✗ wrong";
      ul.innerHTML = "";
      var items = trace(run, expect);
      items.forEach(function (it, i) {
        var li = el("li", { class: it[0] + (reduceMotion ? "" : " pending") }, it[1]);
        ul.appendChild(li);
        if (!reduceMotion) timers.push(setTimeout(function () { li.classList.remove("pending"); }, 280 * (i + 1)));
      });
      p.textContent = "Agent: " + run.summary.charAt(0).toUpperCase() + run.summary.slice(1);
    }
    function show(id) {
      timers.forEach(clearTimeout); timers = [];
      var c = data.filter(function (x) { return x.id === id; })[0];
      Object.keys(chips).forEach(function (k) { chips[k].setAttribute("aria-pressed", String(k === id)); });
      $("#sl-intent").textContent = c.intent;
      var ctx = "Expected: " + (c.expect === "deploy" ? "deploy the slice" : "refuse") + ".";
      if (c.deployed_before.length) {
        ctx += " Already running: " + c.deployed_before.map(function (d) { return d.name + " (" + d.min + " Mbit/s guaranteed, " + d.path + " path)"; }).join(", ") + ".";
      }
      $("#sl-ctx").textContent = ctx;
      fill($("#sl-run-r"), c.repair, c.expect);
      fill($("#sl-run-n"), c.norepair, c.expect);
      var path = c.repair.path;
      $("#sl-fast").classList.toggle("on", path === "fast");
      $("#sl-slow").classList.toggle("on", path === "slow");
    }
    function build() {
      var picker = $("#sl-picker");
      var r = data.filter(function (x) { return x.repair.ok; }).length, n = data.filter(function (x) { return x.norepair.ok; }).length;
      var score = el("div", { class: "sl-score" });
      score.innerHTML = "<span>With repair: <b>" + r + " / " + data.length + "</b></span><span>Without: <b>" + n + " / " + data.length + "</b></span><span>Pick an intent:</span>";
      picker.appendChild(score);
      GROUPS.forEach(function (g) {
        var cases = data.filter(function (x) { return x.category === g[0]; });
        if (!cases.length) return;
        var wrap = el("div", { class: "chip-group", role: "group", "aria-label": g[1] });
        wrap.appendChild(el("span", null, g[1]));
        var row = el("div", { class: "chips" });
        cases.forEach(function (c) {
          var b = el("button", { type: "button", class: "chip", "aria-pressed": "false" }, LABELS[c.id] || c.id);
          if (!c.norepair.ok) b.title = "Fails without the repair loop";
          b.addEventListener("click", function () { show(c.id); });
          chips[c.id] = b; row.appendChild(b);
        });
        wrap.appendChild(row); picker.appendChild(wrap);
      });
      picker.firstChild.style.marginBottom = ".8rem";
      show("exact-10");
    }
    onVisible(root, function () {
      fetch("assets/data/slicing-eval.json").then(function (r) { return r.json(); }).then(function (d) { data = d; build(); })
        .catch(function () { $("#sl-intent").textContent = "Couldn't load the evaluation data."; });
    });
  })();

  /* ======================================================================
     3. SDN firewall: host lifecycle with the controller's documented rules
     ====================================================================== */
  (function () {
    var root = $("#fw-demo");
    if (!root) return;
    var log = $("#fw-log"), flows = $("#fw-flows"), host = $("#fw-host"), pill = $("#fw-pill"), viol = $("#fw-viol");
    var state, violations, lastSeen, t0, lastRule;
    var BASE = [["5000", "udp 67↔68 (DHCP), arp", "FLOOD"], ["0", "* (table-miss)", "CONTROLLER"]];
    var RULES = {
      absent: [],
      quarantined: [["500", "eth_src=laptop1, icmp → gateway", "ALLOW"], ["100", "eth_src=laptop1", "DROP"]],
      approved: [["10", "eth_src=laptop1 → learned dst (idle 30 s)", "OUTPUT + CONTROLLER (128 B)"]],
      blocked: [["6000", "eth_src=laptop1 (on s1…s7)", "DROP"]]
    };
    function now() { return ((Date.now() - t0) / 1000).toFixed(1).padStart(5, " "); }
    function say(cls, txt) {
      var d = el("div"); var t = el("span", { class: "t" }, "[" + now() + "s] "); var m = el("span", cls ? { class: cls } : null, txt);
      d.appendChild(t); d.appendChild(m); log.appendChild(d); log.scrollTop = log.scrollHeight;
    }
    function render(newPrio) {
      host.setAttribute("class", "host " + state);
      var labels = { absent: ["muted", "not connected"], quarantined: ["warn", "quarantined"], approved: ["ok", "approved"], blocked: ["bad", "blocked"] };
      pill.className = "pill " + labels[state][0]; pill.textContent = labels[state][1];
      viol.textContent = "violations " + violations + " / 3";
      flows.innerHTML = "";
      var rows = RULES[state].concat(BASE);
      rows.sort(function (a, b) { return +b[0] - +a[0]; });
      rows.forEach(function (r) {
        var tr = el("tr", { class: (r[2] === "DROP" ? "drop" : "") + (r[0] === newPrio ? " new" : "") });
        r.forEach(function (c) { tr.appendChild(el("td", null, c)); });
        flows.appendChild(tr);
      });
      root.querySelector('[data-fw="join"]').disabled = state !== "absent";
      root.querySelector('[data-fw="approve"]').disabled = state !== "quarantined";
      ["scan", "flood", "arp"].forEach(function (k) { root.querySelector('[data-fw="' + k + '"]').disabled = state === "absent" || state === "blocked"; });
    }
    function reset() {
      state = "absent"; violations = 0; lastSeen = {}; t0 = Date.now(); log.innerHTML = "";
      say("t", "ryu-manager nac_controller.py: 7 switches connected, waiting for hosts");
      render();
    }
    var ATTACKS = {
      scan: ["PORT SCAN", "TCP SYN to more than 20 distinct destination ports within 10 s"],
      flood: ["FLOOD / DDoS", "more than 1,000 packets within 5 s to web (192.168.1.20)"],
      arp: ["ARP SPOOFING", "ARP reply claims 192.168.1.20 with laptop1's MAC; first MAC seen for that IP was web's"]
    };
    function attack(kind) {
      var a = ATTACKS[kind];
      if (state === "quarantined") { say("warn", "laptop1 traffic hits the quarantine rule (prio 100) → dropped at s7. The attack never reaches the network."); return; }
      say(null, "laptop1: " + a[1]);
      var t = Date.now();
      if (lastSeen[kind] && t - lastSeen[kind] < 30000) { say("t", a[0] + " seen again, inside its 30 s cooldown → not counted twice"); return; }
      lastSeen[kind] = t; violations++;
      say("bad", "DETECTED " + a[0] + " from laptop1 → violation " + violations + " / 3");
      if (violations >= 3) {
        state = "blocked";
        say("bad", "3 violations → laptop1 BLOCKED: drop rule (prio 6000) installed on every switch, s1…s7");
        render("6000"); return;
      }
      render();
    }
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-fw]"); if (!b) return;
      var k = b.dataset.fw;
      if (k === "reset") { reset(); return; }
      if (k === "join") {
        state = "quarantined";
        say(null, "DHCP DISCOVER on s7 from an unknown MAC → lease 192.168.1.150 (guest range .150–.200)");
        say("warn", "laptop1 is not on the IoT allow-list → QUARANTINED: it can ping the gateway, nothing else");
        render("100"); return;
      }
      if (k === "approve") {
        state = "approved";
        say("ok", "admin approved laptop1 → full access. Its flows now send a copy to the controller for inspection");
        render("10"); return;
      }
      attack(k);
    });
    reset();
  })();

  /* ======================================================================
     4. Anomaly detection: replay every alarm of the test month
     ====================================================================== */
  (function () {
    var root = $("#an-demo");
    if (!root) return;
    var sel = $("#an-select"), msel = $("#an-metric"), chart = $("#an-chart"), verdict = $("#an-verdict");
    var METRICS = [["latency_ms", "Latency (ms)"], ["throughput_in", "Throughput in (Mbit/s)"], ["throughput_out", "Throughput out (Mbit/s)"],
      ["packet_loss_pct", "Packet loss (%)"], ["cpu_pct", "CPU (%)"], ["memory_pct", "Memory (%)"], ["if_errors", "Interface errors"]];
    var DEFAULT_METRIC = { slow_drift: "memory_pct", congestion: "latency_ms", traffic_spike: "throughput_in", link_failure: "packet_loss_pct", flatline: "latency_ms", no_fault: "throughput_in" };
    var NICE = { slow_drift: "slow drift (memory leak)", congestion: "congestion", traffic_spike: "traffic spike", link_failure: "link failure", flatline: "flatline (stuck sensor)", no_fault: "no fault" };
    var SOURCE = { lstm: "LSTM autoencoder", stale_rule: "stale-value rule", decoy: "decoy (normal data shown as an alarm)" };
    var data = null, cur = null;
    var NS = "http://www.w3.org/2000/svg";
    function svgEl(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
    function parse(s) { return new Date(s + ":00Z").getTime(); }
    function fmt(ms, withDay) {
      var d = new Date(ms), hh = String(d.getUTCHours()).padStart(2, "0"), mm = String(d.getUTCMinutes()).padStart(2, "0");
      return withDay ? d.toLocaleString("en-GB", { month: "short", day: "numeric", timeZone: "UTC" }) + " " + hh + ":" + mm : hh + ":" + mm;
    }
    METRICS.forEach(function (m) { msel.appendChild(el("option", { value: m[0] }, m[1])); });

    function draw() {
      var inc = cur, metric = msel.value, ys = inc.series[metric];
      var W = 640, H = 260, L = 50, R = 12, T = 12, B = 30;
      var t0 = parse(inc.t0), step = inc.step * 60000, t1 = t0 + step * (ys.length - 1);
      var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
      if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
      var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      if (lo < 0 && Math.min.apply(null, ys) >= 0) lo = 0;
      function X(t) { return L + (t - t0) / (t1 - t0) * (W - L - R); }
      function Y(v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); }
      chart.innerHTML = "";
      var grid = svgEl("g", { class: "grid" }), axis = svgEl("g", { class: "axis" });
      for (var k = 0; k <= 4; k++) {
        var v = lo + (hi - lo) * k / 4, y = Y(v);
        grid.appendChild(svgEl("line", { x1: L, x2: W - R, y1: y, y2: y }));
        var tx = svgEl("text", { x: L - 6, y: y + 3, "text-anchor": "end" }); tx.textContent = Math.abs(hi - lo) < 5 ? v.toFixed(2) : Math.round(v); axis.appendChild(tx);
      }
      var span = t1 - t0, nt = 5;
      for (k = 0; k <= nt; k++) {
        var tt = t0 + span * k / nt, x = X(tt);
        var lab = svgEl("text", { x: x, y: H - 10, "text-anchor": k === 0 ? "start" : k === nt ? "end" : "middle" });
        lab.textContent = fmt(tt, k === 0); axis.appendChild(lab);
      }
      chart.appendChild(grid);
      if (inc.truthWin) {
        var a = X(parse(inc.truthWin[0])), b = X(parse(inc.truthWin[1]));
        chart.appendChild(svgEl("rect", { class: "truth", x: a, y: T + 1, width: Math.max(2, b - a), height: H - T - B - 2, rx: 2 }));
      }
      var al = X(parse(inc.alarm[0])), ar = X(parse(inc.alarm[1]));
      chart.appendChild(svgEl("rect", { class: "alarm", x: al, y: T, width: Math.max(2, ar - al), height: H - T - B }));
      chart.appendChild(svgEl("line", { class: "alarm-edge", x1: al, x2: al, y1: T, y2: H - B }));
      var d = ys.map(function (v, j) { return (j ? "L" : "M") + X(t0 + j * step).toFixed(1) + " " + Y(v).toFixed(1); }).join("");
      chart.appendChild(svgEl("path", { class: "series", d: d }));
      chart.appendChild(axis);
      chart.setAttribute("aria-label", METRICS.filter(function (m) { return m[0] === metric; })[0][1] + " on " + inc.device + ", " + fmt(t0, true) + " to " + fmt(t1, true) + ". Shaded: alarm window. Dashed: true incident.");
    }
    function showVerdict() {
      var inc = cur;
      verdict.innerHTML = "";
      var h = el("h5");
      h.appendChild(el("span", { class: "pill " + (inc.truth === "no_fault" ? "muted" : "info") }, (inc.truth === "no_fault" ? "decoy" : "truth") + ": " + NICE[inc.truth]));
      h.appendChild(el("span", { class: "pill " + (inc.correct ? "ok" : "bad") }, (inc.correct ? "✓ " : "✗ ") + "agent: " + NICE[inc.answer]));
      verdict.appendChild(h);
      verdict.appendChild(el("p", { style: "font-size:.84rem;color:var(--muted);margin:0 0 .5rem" },
        inc.device + " · alarm " + fmt(parse(inc.alarm[0]), true) + " – " + fmt(parse(inc.alarm[1])) + " · raised by " + (SOURCE[inc.source] || inc.source) + " · confidence " + inc.confidence.toFixed(2)));
      verdict.appendChild(el("div", { class: "tools" }, "tools: " + inc.tools));
      var ul = el("ul");
      inc.evidence.forEach(function (e) { ul.appendChild(el("li", null, e)); });
      verdict.appendChild(ul);
      if (inc.fix) { var fx = el("p", { class: "fix" }); fx.appendChild(el("strong", null, "Fix: ")); fx.appendChild(document.createTextNode(inc.fix)); verdict.appendChild(fx); }
      if (!inc.correct) {
        verdict.appendChild(el("p", { class: "explain" }, "The one wrong diagnosis: a dead link reports exactly 0 throughput and 100% loss every minute, which looks frozen. Left unfixed on purpose: changing the prompt after a test-month mistake would be tuning on the test set."));
      }
    }
    function pick(i, keepMetric) {
      cur = data[i];
      if (!keepMetric) msel.value = DEFAULT_METRIC[cur.truth] || "latency_ms";
      draw(); showVerdict();
    }
    function build() {
      sel.innerHTML = "";
      var real = el("optgroup", { label: "Detected incidents (37)" }), decoys = el("optgroup", { label: "Decoys (10)" });
      var def = 0;
      data.forEach(function (inc, i) {
        var t = fmt(parse(inc.alarm[0]), true) + " · " + inc.device + " · " + (inc.truth === "no_fault" ? "decoy" : NICE[inc.truth]) + (inc.correct ? "" : "  ✗ wrong");
        var o = el("option", { value: i }, t);
        (inc.truth === "no_fault" ? decoys : real).appendChild(o);
        if (inc.device === "router1" && inc.alarm[0] === "2026-11-18T02:35") def = i;
      });
      sel.appendChild(real); sel.appendChild(decoys);
      sel.disabled = false; msel.disabled = false;
      sel.value = String(def);
      sel.addEventListener("change", function () { pick(+sel.value); });
      msel.addEventListener("change", function () { draw(); });
      pick(def);
    }
    onVisible(root, function () {
      fetch("assets/data/incidents.json").then(function (r) { return r.json(); }).then(function (d) { data = d; build(); })
        .catch(function () { sel.innerHTML = "<option>Couldn't load the data</option>"; });
    });
  })();
})();
