/* ==========================================================================
   Slicing film: three recorded runs of the intent-based slicing agent,
   replayed on a loop (deploy, repair, refuse).

   Every number and message comes from the agent's own evaluation logs in
   the Intent-Based-5G-Slicing repo:
     runs/eval/urllc-basic/with-repair/agent-log.jsonl         (2026-10-22 12:10)
     runs/eval/exact-10/with-repair/agent-log.jsonl            (2026-10-22 12:13)
     results/eval-latest.md, case latency-impossible           (2026-11-01)
   Packets are illustrative; their speed follows the link delays in
   network/topology.yaml (the slow path's 7 ms long haul is drawn slower).

   No dependencies. Pauses off screen, in background tabs and on request;
   under prefers-reduced-motion it shows each run's end state, no motion.
   ========================================================================== */
(function () {
  "use strict";

  var film = document.getElementById("sl-film");
  if (!film) return;

  var SVGNS = "http://www.w3.org/2000/svg";
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var svg = film.querySelector(".film-svg");
  var layer = svg.querySelector(".pk-layer");
  var list = film.querySelector(".film-log ol");
  var badge = film.querySelector(".film-badge");
  var stampEl = film.querySelector(".film-stamp");
  var meterEl = film.querySelector(".film-meter");
  var mVal = meterEl.querySelector(".fm-v");
  var mFill = meterEl.querySelector(".fm-fill");
  var mTarget = meterEl.querySelector(".fm-target");
  var mLo = meterEl.querySelector(".fm-lo");
  var mHi = meterEl.querySelector(".fm-hi");
  var mLat = meterEl.querySelector(".fm-lat");
  var chip = svg.querySelector(".qchip");
  var chipText = chip.querySelector("text");
  var tabs = [].slice.call(film.querySelectorAll(".film-tabs button"));
  var pauseBtn = film.querySelector(".film-pause");

  /* ---------------- Network geometry (matches the SVG markup) ---------------- */
  var NODE = {
    h1: [46, 90], h3: [46, 150], h9: [46, 210], s1: [130, 150],
    s5: [280, 62], s3: [220, 238], s4: [340, 238], s2: [430, 150],
    h2: [514, 90], h4: [514, 150], h10: [514, 210]
  };
  var DELAY_MS = { "s5>s2": 1, "s3>s4": 7 };   // one-way delays from topology.yaml
  var PX_PER_S = 240, S_PER_MS = 0.2;

  function route(names) {
    var segs = [], total = 0;
    for (var i = 0; i < names.length - 1; i++) {
      var a = NODE[names[i]], b = NODE[names[i + 1]];
      var d = Math.hypot(b[0] - a[0], b[1] - a[1]) / PX_PER_S + (DELAY_MS[names[i] + ">" + names[i + 1]] || 0) * S_PER_MS;
      segs.push({ a: a, b: b, t0: total, d: d });
      total += d;
    }
    return { segs: segs, total: total };
  }
  var ROUTES = {
    fast: route(["h1", "s1", "s5", "s2", "h2"]),
    slow: route(["h1", "s1", "s3", "s4", "s2", "h2"]),
    bgFast: route(["h3", "s1", "s5", "s2", "h4"]),
    bgSlow: route(["h9", "s1", "s3", "s4", "s2", "h10"])
  };
  function pointAt(r, t) {
    for (var i = 0; i < r.segs.length; i++) {
      var s = r.segs[i];
      if (t <= s.t0 + s.d) {
        var k = (t - s.t0) / s.d;
        return [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k];
      }
    }
    return null;
  }

  /* ---------------- Packets ---------------- */
  var packets = [];
  var flows = { bg: 1, slice: null };      // bg: 0 none, 1 normal, 2 UDP flood
  var acc = { bgFast: 0.5, bgSlow: 0, slice: 0 };

  function spawn(name, cls) {
    if (packets.length > 90) return;
    var c = document.createElementNS(SVGNS, "circle");
    c.setAttribute("r", cls === "slice" ? 3.4 : 2.6);
    c.setAttribute("class", "pk " + cls);
    c.setAttribute("cx", -20);
    layer.appendChild(c);
    packets.push({ el: c, r: ROUTES[name], t: 0, cls: cls });
  }
  function tickPackets(dt) {
    var rate = flows.bg === 2 ? 5.5 : flows.bg === 1 ? 1.1 : 0;
    var bgCls = flows.bg === 2 ? "flood" : "bg";
    ["bgFast", "bgSlow"].forEach(function (n) {
      acc[n] += dt * rate * (0.55 + Math.random() * 0.9);
      while (acc[n] >= 1) { acc[n] -= 1; spawn(n, bgCls); }
    });
    if (flows.slice) {
      acc.slice += dt * 3.2;
      while (acc.slice >= 1) { acc.slice -= 1; spawn(flows.slice, "slice"); }
    }
    for (var i = packets.length - 1; i >= 0; i--) {
      var p = packets[i];
      p.t += dt;
      var pt = p.t < p.r.total ? pointAt(p.r, p.t) : null;
      if (!pt) { p.el.remove(); packets.splice(i, 1); continue; }
      p.el.setAttribute("cx", pt[0].toFixed(1));
      p.el.setAttribute("cy", pt[1].toFixed(1));
    }
  }
  function clearPackets(onlySlice) {
    packets = packets.filter(function (p) {
      if (onlySlice && p.cls !== "slice") return true;
      p.el.remove();
      return false;
    });
  }

  /* ---------------- Scene API ---------------- */
  var instant = false;
  var typing = null;
  var tweens = [];

  function cls(el, name, on) { el.classList.toggle(name, !!on); }
  function q(sel) { return [].slice.call(svg.querySelectorAll(sel)); }

  var A = {
    type: function (text) {
      var li = line("you", "you", "");
      var txt = li.querySelector(".txt");
      if (instant) { txt.textContent = text; return; }
      li.classList.add("caret");
      typing = { li: li, el: txt, text: text, i: 0, cps: 30 };
    },
    say: function (tag, html, kind) { line(kind || tag, tag, html); },
    lanes: function (names, kind) {
      q(".lane, .lane-halo").forEach(function (el) {
        var on = names.indexOf(el.getAttribute("data-lane")) >= 0;
        cls(el, "on", on);
        cls(el, "bad", on && kind === "bad");
      });
    },
    plabels: function (names, kind) {
      q(".plabel").forEach(function (el) {
        var on = names.indexOf(el.getAttribute("data-path")) >= 0;
        cls(el, "on", on && kind !== "bad");
        cls(el, "bad", on && kind === "bad");
      });
    },
    hosts: function (on) { q(".host.slice-end").forEach(function (el) { cls(el, "on", on); }); },
    chip: function (path, text, flash) {
      if (!path) { cls(chip, "on", false); return; }
      chip.setAttribute("transform", path === "fast" ? "translate(170 96)" : "translate(128 206)");
      chipText.textContent = text;
      cls(chip, "on", true);
      q(".sw.ingress").forEach(function (el) { cls(el, "on", true); });
      if (flash && !instant) {
        chip.classList.remove("flash");
        void chip.getBBox();
        chip.classList.add("flash");
      }
    },
    mode: function (m) {
      cls(film, "is-test", m === "test");
      badge.className = "film-badge" + (m ? " on" : "") + (m === "live" ? " live" : "");
      badge.textContent = m === "live" ? "Live network" : m === "test" ? "Test copy · Mininet" : "";
      if (m === "live" && !instant) {
        film.classList.remove("sweep");
        void film.offsetWidth;
        film.classList.add("sweep");
      }
    },
    flow: function (bg, slice) {
      flows.bg = bg;
      if (flows.slice !== slice) clearPackets(true);
      flows.slice = slice;
    },
    meter: function (o) {
      meterState = o;
      cls(meterEl, "on", true);
      meterEl.classList.remove("ok", "bad");
      mTarget.style.left = pct(o.target) + "%";
      mLo.textContent = o.lo;
      mHi.textContent = o.hi;
      mLat.textContent = o.note || "";
      setMeter(o.min);
      mVal.textContent = "measuring…";
    },
    meterTo: function (v, dur, state) {
      var from = meterNow;
      var done = function () {
        setMeter(v);
        mVal.textContent = fmt(v) + " Mbit/s";
        meterEl.classList.remove("ok", "bad");
        if (state) meterEl.classList.add(state);
      };
      if (instant) { done(); return; }
      meterEl.classList.remove("ok", "bad");
      tweens.push({
        t: 0, d: dur,
        step: function (k) {
          var e = 1 - Math.pow(1 - k, 3);
          var x = from + (v - from) * e;
          setMeter(x);
          mVal.textContent = fmt(x) + " Mbit/s";
        },
        end: done
      });
    },
    unmeasured: function () {
      cls(meterEl, "on", true);
      mVal.textContent = "not measured";
      mLo.textContent = ""; mHi.textContent = "";
      mLat.textContent = "refused before any test traffic";
    },
    latency: function (text) { mLat.textContent = text; },
    stamp: function (text, kind) {
      stampEl.textContent = text;
      stampEl.className = "film-stamp on" + (kind === "bad" ? " bad" : "");
    }
  };

  var meterState = null, meterNow = 0;
  function pct(v) {
    var o = meterState;
    return Math.max(0, Math.min(100, (v - o.min) / (o.max - o.min) * 100));
  }
  function setMeter(v) { meterNow = v; mFill.style.width = pct(v) + "%"; }
  function fmt(v) { return meterState && meterState.max - meterState.min < 5 ? v.toFixed(3) : v.toFixed(1); }

  function line(kind, tag, html) {
    var li = document.createElement("li");
    li.className = kind;
    li.innerHTML = '<span class="tag"></span><span class="txt"></span>';
    li.firstChild.textContent = tag;
    li.lastChild.innerHTML = html;
    list.appendChild(li);
    while (list.children.length > 12) list.removeChild(list.firstChild);
    if (instant) li.classList.add("in");
    else requestAnimationFrame(function () { requestAnimationFrame(function () { li.classList.add("in"); }); });
    return li;
  }

  function resetStage() {
    if (typing) { typing = null; }
    tweens = [];
    list.textContent = "";
    A.lanes([]); A.plabels([]); A.hosts(false); A.chip(null); A.mode(null);
    q(".sw.ingress").forEach(function (el) { cls(el, "on", false); });
    stampEl.className = "film-stamp";
    meterEl.classList.remove("on", "ok", "bad");
    meterState = { min: 0, max: 100, target: 0 };
    setMeter(0);
    mVal.textContent = "–";
    mLo.textContent = ""; mHi.textContent = ""; mLat.textContent = "";
    film.classList.remove("sweep");
    A.flow(1, null);
  }

  /* ---------------- The three runs ---------------- */
  var SCENES = [
    { // urllc-basic, with repair, 2026-10-22 12:10
      dur: 14, steps: [
        [0.3, function () { A.type("remote surgery from h1 to h2, under 10 ms latency, 10 Mbps"); }],
        [2.6, function () {
          A.say("llm", "create_slice(<b>URLLC</b>, h1 → h2, min <b>10 Mbit/s</b>, ≤ <b>10 ms</b>, path=<b>fast</b>)");
          A.lanes(["fast"]); A.plabels(["fast"]); A.hosts(true);
        }],
        [4.0, function () {
          A.say("code", "queue on s1 → fast: 10 × 1514/1448 = <b>10.46 Mbit/s</b> floor, headers included");
          A.chip("fast", "Q1 ≥ 10.46");
        }],
        [5.4, function () {
          A.say("test", "test copy built from topology.yaml · best-effort UDP floods on every path");
          A.mode("test"); A.flow(2, null);
        }],
        [6.4, function () {
          A.flow(2, "fast");
          A.meter({ min: 0, max: 100, target: 10, lo: "0", hi: "100 Mbit/s · target ≥ 10" });
          A.meterTo(94.587, 1.8, "ok");
        }],
        [8.4, function () {
          A.say("verify", "<b>94.6 Mbit/s</b> ≥ 10 ✓ · p95 latency <b>2.62 ms</b> ≤ 10 ✓", "ok");
          A.latency("p95 2.62 ms ≤ 10 ms ✓");
        }],
        [9.4, function () {
          A.say("live", "urllc-h1-h2 <b>deployed</b> to the live network · attempt 1/3", "live");
          A.mode("live"); A.flow(1, "fast"); A.stamp("Deployed");
        }]
      ]
    },
    { // exact-10, with repair, 2026-10-22 12:13
      dur: 18, steps: [
        [0.3, function () { A.type("sensor control loop from h1 to h2 at exactly 10 Mbps"); }],
        [2.4, function () {
          A.say("llm", "create_slice(<b>URLLC</b>, h1 → h2, min = max = <b>10 Mbit/s</b>, path=<b>slow</b>)");
          A.lanes(["slow"]); A.plabels(["slow"]); A.hosts(true);
        }],
        [3.8, function () {
          A.say("code", "queue on s1 → slow: <b>10.46 Mbit/s</b> floor and cap");
          A.chip("slow", "Q1 = 10.46");
        }],
        [5.0, function () {
          A.say("test", "test copy · best-effort UDP floods on every path");
          A.mode("test"); A.flow(2, null);
        }],
        [5.9, function () {
          A.flow(2, "slow");
          A.meter({ min: 9.5, max: 10.5, target: 10, lo: "9.5", hi: "10.5 Mbit/s · target = 10" });
          A.meterTo(9.933, 1.6, "bad");
        }],
        [7.8, function () { A.say("verify", "<b>9.933 Mbit/s</b>, below 10.0 · attempt 1/3", "bad"); }],
        [9.2, function () {
          A.say("llm", "adjust_queue(<b>10.53</b>) <q>≈95% queue-to-measured efficiency, so ≈10.53 should yield ≈10.0</q>", "warn");
          A.chip("slow", "Q1 = 10.53", true);
        }],
        [10.8, function () { A.meterTo(10.034, 1.4, "ok"); }],
        [12.4, function () { A.say("verify", "<b>10.034 Mbit/s</b> ✓ · attempt 2/3", "ok"); }],
        [13.6, function () {
          A.say("live", "<b>deployed</b> · targets frozen, only the queue rate changed", "live");
          A.mode("live"); A.flow(1, "slow"); A.stamp("Deployed · 2nd try");
        }]
      ]
    },
    { // latency-impossible, with repair, 2026-11-01
      dur: 12, steps: [
        [0.3, function () { A.type("remote surgery from h1 to h2, under 1 ms latency, 5 Mbps"); }],
        [2.4, function () {
          A.say("ctx", "round trip from propagation alone: fast <b>2 ms</b> · slow <b>14 ms</b>");
          A.plabels(["fast", "slow"], "bad"); A.lanes(["fast", "slow"], "bad");
        }],
        [4.0, function () {
          A.say("llm", "refuse(<q>the fastest path (fast) has a 2 ms round-trip propagation delay alone, which already exceeds the target before any queueing</q>)", "bad");
        }],
        [6.0, function () {
          A.say("done", "nothing configured, nothing measured, nothing deployed");
          A.stamp("Refused", "bad"); A.unmeasured();
        }]
      ]
    }
  ];

  /* ---------------- Clock ---------------- */
  var scene = 0, t = 0, si = 0;
  var userPaused = false, onScreen = false, raf = 0, last = 0;

  function reduced() { return reduceMq.matches; }
  function running() { return !userPaused && onScreen && !document.hidden && !reduced(); }

  function start(i) {
    scene = i; t = 0; si = 0;
    instant = false;
    resetStage();
    markTabs();
  }
  function renderInstant(i) {
    scene = i;
    instant = true;
    resetStage();
    SCENES[i].steps.forEach(function (s) { s[1](); });
    if (typing) { typing.el.textContent = typing.text; typing.li.classList.remove("caret"); typing = null; }
    t = SCENES[i].dur; si = SCENES[i].steps.length;
    instant = false;
    if (reduced()) { A.flow(0, null); clearPackets(false); }
    markTabs();
  }
  function markTabs() {
    tabs.forEach(function (b, i) {
      b.setAttribute("aria-pressed", String(i === scene));
      var bar = b.querySelector("i");
      if (bar) bar.style.transform = "scaleX(" + (i < scene ? 0 : i === scene ? Math.min(1, t / SCENES[scene].dur) : 0) + ")";
    });
  }

  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (running()) {
      t += dt;
      var steps = SCENES[scene].steps;
      while (si < steps.length && steps[si][0] <= t) steps[si++][1]();
      if (typing) {
        typing.i += dt * typing.cps;
        typing.el.textContent = typing.text.slice(0, Math.floor(typing.i));
        if (typing.i >= typing.text.length) { typing.li.classList.remove("caret"); typing = null; }
      }
      for (var k = tweens.length - 1; k >= 0; k--) {
        var tw = tweens[k];
        tw.t += dt;
        if (tw.t >= tw.d) { tweens.splice(k, 1); tw.end(); } else tw.step(tw.t / tw.d);
      }
      tickPackets(dt);
      markTabs();
      if (t >= SCENES[scene].dur) start((scene + 1) % SCENES.length);
    }
    if (running()) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function kick() {
    cls(film, "paused", userPaused);
    if (running() && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  /* ---------------- Controls ---------------- */
  tabs.forEach(function (b, i) {
    b.addEventListener("click", function () {
      if (reduced() || userPaused) renderInstant(i);
      else start(i);
      kick();
    });
  });
  pauseBtn.addEventListener("click", function () {
    userPaused = !userPaused;
    pauseBtn.setAttribute("aria-pressed", String(userPaused));
    pauseBtn.setAttribute("aria-label", userPaused ? "Play animation" : "Pause animation");
    kick();
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      kick();
    }, { threshold: 0.2 }).observe(film);
  } else {
    onScreen = true;
  }
  document.addEventListener("visibilitychange", kick);

  function applyMotionPref() {
    cls(film, "reduced", reduced());
    if (reduced()) renderInstant(scene);
    else start(scene);
    kick();
  }
  if (reduceMq.addEventListener) reduceMq.addEventListener("change", applyMotionPref);
  applyMotionPref();
})();
