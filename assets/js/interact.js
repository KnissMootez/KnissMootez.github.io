/* ==========================================================================
   Small interactions: the hero console, "where I used this skill",
   pop-in on scroll and counting result tiles.
   Everything here is optional: without JS the page reads the same.
   Facts come from CLAUDE.md "Content" and the public repos.
   ========================================================================== */
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ------------------------------------------------------------------ */
  /* Projects, shared by the console and the skill map                   */
  /* ------------------------------------------------------------------ */
  var P = {
    networkanalyzer: { name: "NetworkAnalyzer", href: "#networkanalyzer", rtt: 15, line: "LLM copilot for operators · 15/16 golden set on run 3 · 0 autonomous executions" },
    slicing: { name: "5G slicing agent", href: "#slicing", rtt: 2, line: "intent → OpenFlow, measured before deploy · 21/21 test intents with repair" },
    firewall: { name: "SDN firewall", href: "#sdn", rtt: 7, line: "zero-trust NAC on Ryu / OpenFlow 1.3 · 7 switches · quarantine by default" },
    anomaly: { name: "Anomaly detection", href: "#anomaly", rtt: 4, line: "LSTM autoencoder + LLM diagnosis · 36/40 incidents found and explained" },
    smartair: { name: "Smart Air", href: "#smartair", rtt: 9, line: "ESP32 over GPRS · 28.8% (TVOC) and 26.8% (eCO2) lower MAE than naive" },
    aimldle: { name: "AIMLdle", href: "#aimldle", rtt: 3, line: "daily AI/ML guessing game · live at knissmootez.github.io/AIMLdle" },
    sdl: { name: "2D SDL game", href: "#sdl", rtt: 12, line: "C++ and SDL2 · game loop, sprites, menu, OOP" }
  };
  var ALIAS = { na: "networkanalyzer", analyzer: "networkanalyzer", "5g": "slicing", slice: "slicing", sdn: "firewall", nac: "firewall",
    aiops: "anomaly", air: "smartair", game: "aimldle", sdl2: "sdl" };

  /* ------------------------------------------------------------------ */
  /* Console                                                              */
  /* ------------------------------------------------------------------ */
  var term = document.getElementById("term");
  if (term) {
    var out = term.querySelector(".term-out");
    var form = term.querySelector("form");
    var input = term.querySelector("input");
    var hist = [], hi = 0;

    var CMDS = {
      help: function () {
        return [
          "<b>whoami</b>              who I am, in one line",
          "<b>ping</b> &lt;project&gt;       " + Object.keys(P).join(" · "),
          "<b>traceroute career</b>   every hop so far",
          "<b>skills</b> [ai|ml|net|iot]  what I work with",
          "<b>cv</b> · <b>contact</b> · <b>clear</b>"
        ];
      },
      whoami: function () {
        return [
          "<b>Mootez Kniss</b> · ICT engineer, ENIT 2026 · Tunis, Tunisia",
          "ex-Huawei AI &amp; Data intern · builds AI agents that understand and operate networks",
          '<span class="t-dim">languages: Arabic (native) · English C1 · French B2</span>'
        ];
      },
      ping: function (arg) {
        var key = ALIAS[arg] || arg;
        var p = P[key];
        if (!arg) return ['usage: ping &lt;project&gt;   try <b>ping slicing</b>'];
        if (!p) return ['ping: ' + esc(arg) + ': unknown host. Known: ' + Object.keys(P).join(", ")];
        return [
          "PING " + key + " (" + esc(p.name) + ")",
          '<span class="t-ok">reply from ' + key + ': ' + esc(p.line) + '</span>',
          '<span class="t-dim">1 packet transmitted, 1 received, 0% loss</span> · <a href="' + p.href + '">open the write-up →</a>'
        ];
      },
      traceroute: function () {
        return [
          "traceroute to <b>a-first-full-time-role</b>, 7 hops max",
          " 1  FST, physics/chemistry prep        2019–2023   ranked 167th nationally",
          " 2  ENIT, ICT engineering              2023–2026",
          " 3  CIMS, Ministry of Health           07/2024     network monitoring",
          " 4  DevNet Tunisie                     07–08/2025  server-health monitoring",
          " 5  Huawei, Sales &amp; Solutions          02–08/2026  LLM copilot (NetworkAnalyzer)",
          " 6  personal projects                  10–11/2026  5G slicing agent · anomaly detection",
          ' 7  <span class="t-warn">* * *  your team?</span>  <a href="#contact">get in touch →</a>'
        ];
      },
      skills: function (arg) {
        var groups = {
          ai: "agentic RAG · LLM agents with tool calling · LangGraph · AWS Bedrock · NVIDIA NIM · BM25 + FAISS · text-to-SQL",
          ml: "PyTorch · TensorFlow · scikit-learn · XGBoost · time series · anomaly detection",
          net: "TCP/IP · SDN/NFV · Ryu/OpenFlow · Mininet · Open vSwitch · 5G slicing concepts · Zabbix · Grafana",
          iot: "ESP32/STM32 · MQTT · CoAP · LoRa"
        };
        if (arg && groups[arg]) return [groups[arg]];
        return Object.keys(groups).map(function (k) { return "<b>" + k + "</b>  " + groups[k]; })
          .concat(['<span class="t-dim">click any skill further down to see where I used it</span>']);
      },
      cv: function () {
        return [
          '<a href="assets/cv/Mootez_Kniss_CV_AI.pdf" download>Mootez_Kniss_CV_AI.pdf</a>  for AI engineering roles',
          '<a href="assets/cv/Mootez_Kniss_CV_Network_Telecom.pdf" download>Mootez_Kniss_CV_Network_Telecom.pdf</a>  for network / telecom roles'
        ];
      },
      contact: function () {
        return [
          'email     <a href="mailto:knissmootez@gmail.com">knissmootez@gmail.com</a>',
          'linkedin  <a href="https://www.linkedin.com/in/mootez-kniss">in/mootez-kniss</a>',
          'github    <a href="https://github.com/KnissMootez">KnissMootez</a>'
        ];
      },
      sudo: function (arg) {
        if (/^hire\b/.test(arg)) return ['<span class="t-ok">[sudo] permission granted.</span> <a href="mailto:knissmootez@gmail.com?subject=Job%20opportunity%20(via%20your%20portfolio)&amp;body=Hi%20Mootez%2C%0A%0A">write the offer →</a>'];
        return ["sudo: nice try. Only <b>sudo hire mootez</b> is allowed here."];
      },
      ls: function () { return [Object.keys(P).join("   ")]; }
    };
    CMDS["?"] = CMDS.help;

    function print(cmd, lines) {
      var block = document.createElement("div");
      block.className = "term-block";
      block.innerHTML = '<div class="t-cmd"><span class="t-prompt">~$</span> ' + esc(cmd) + "</div>" +
        lines.map(function (l) { return '<div class="t-line">' + l + "</div>"; }).join("");
      out.appendChild(block);
      while (out.children.length > 6) out.removeChild(out.firstChild);
      out.scrollTop = out.scrollHeight;
    }
    function run(raw) {
      var cmd = raw.trim().replace(/\s+/g, " ");
      if (!cmd) return;
      hist.push(cmd); hi = hist.length;
      var parts = cmd.toLowerCase().split(" ");
      var name = parts[0], arg = parts.slice(1).join(" ");
      if (name === "clear") { out.textContent = ""; return; }
      var fn = CMDS[name];
      print(cmd, fn ? fn(arg) : ["command not found: " + esc(name) + ". Type <b>help</b>."]);
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value); input.value = ""; });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowUp" && hi > 0) { input.value = hist[--hi]; e.preventDefault(); }
      else if (e.key === "ArrowDown") { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ""; e.preventDefault(); }
      else if (e.key === "Tab" && input.value) {
        var words = Object.keys(CMDS).concat(Object.keys(P).map(function (k) { return "ping " + k; }), ["traceroute career", "sudo hire mootez"]);
        var m = words.filter(function (w) { return w.indexOf(input.value.toLowerCase()) === 0; });
        if (m.length === 1) { input.value = m[0]; e.preventDefault(); }
      }
    });
    term.querySelectorAll("[data-cmd]").forEach(function (b) {
      b.addEventListener("click", function () { run(b.getAttribute("data-cmd")); });
    });
    print("whoami", CMDS.whoami());
  }

  /* ------------------------------------------------------------------ */
  /* Skills: "where I used it"                                           */
  /* Only skills that a project on this page clearly uses are linked.     */
  /* ------------------------------------------------------------------ */
  var USED = {
    "Agentic RAG": ["networkanalyzer"],
    "LLM agents with tool calling": ["networkanalyzer", "slicing", "anomaly"],
    "AWS Bedrock": ["networkanalyzer"],
    "NVIDIA NIM": ["slicing", "anomaly"],
    "BM25 + FAISS": ["networkanalyzer"],
    "Knowledge graphs": ["networkanalyzer"],
    "Text-to-SQL": ["networkanalyzer"],
    "PyTorch": ["anomaly"],
    "scikit-learn": ["anomaly", "smartair"],
    "XGBoost": ["networkanalyzer"],
    "Time series": ["anomaly", "smartair"],
    "Anomaly detection": ["anomaly"],
    "Python": ["networkanalyzer", "slicing", "firewall", "anomaly", "smartair"],
    "SQL": ["networkanalyzer"],
    "FastAPI": ["networkanalyzer", "slicing"],
    "Flask": ["firewall", "smartair"],
    "WebSockets": ["networkanalyzer", "firewall"],
    "Docker": ["slicing", "anomaly"],
    "C / C++": ["sdl"],
    "SDN / NFV": ["firewall", "slicing"],
    "Ryu / OpenFlow": ["firewall", "slicing"],
    "Mininet": ["firewall", "slicing"],
    "Open vSwitch": ["slicing", "firewall"],
    "5G slicing concepts": ["slicing"],
    "Grafana": ["anomaly", "slicing"],
    "InfluxDB": ["anomaly"],
    "ESP32 / STM32": ["smartair"],
    "MQTT": ["networkanalyzer"]
  };
  document.querySelectorAll(".skill-group").forEach(function (group, gi) {
    var panel = document.createElement("p");
    panel.className = "used-in";
    panel.id = "used-in-" + gi;
    panel.setAttribute("aria-live", "polite");
    panel.hidden = true;
    group.appendChild(panel);
    group.querySelectorAll(".tags li").forEach(function (li) {
      var label = li.textContent.trim();
      var ids = USED[label];
      if (!ids) return;
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.setAttribute("aria-expanded", "false");
      b.setAttribute("aria-controls", panel.id);
      li.textContent = "";
      li.classList.add("has-use");
      li.appendChild(b);
      b.addEventListener("click", function () {
        var open = b.getAttribute("aria-expanded") === "true";
        group.querySelectorAll(".tags button").forEach(function (o) { o.setAttribute("aria-expanded", "false"); });
        if (open) { panel.hidden = true; return; }
        b.setAttribute("aria-expanded", "true");
        panel.hidden = false;
        panel.innerHTML = "<span>" + esc(label) + " → used in</span> " + ids.map(function (id) {
          return '<a href="' + P[id].href + '">' + esc(P[id].name) + "</a>";
        }).join("");
      });
    });
  });

  /* ------------------------------------------------------------------ */
  /* Pop-in on scroll + counting result tiles                            */
  /* ------------------------------------------------------------------ */
  if (reduce.matches || !("IntersectionObserver" in window)) return;

  var targets = document.querySelectorAll(
    ".steps .step, .metrics .metric, .story > li, .lead-grid > *, .cards > .card, .card.feature, .timeline > li, .skill-group, .now, .contact-list li, .diagram, .film"
  );
  document.documentElement.classList.add("reveal-on");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target;
      var sibs = el.parentElement ? [].indexOf.call(el.parentElement.children, el) : 0;
      el.style.transitionDelay = Math.min(sibs, 3) * 40 + "ms";
      el.classList.add("in");
      io.unobserve(el);
      if (el.classList.contains("metric")) countUp(el.querySelector("b"));
    });
  }, { rootMargin: "0px 0px 15% 0px", threshold: 0 });
  targets.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });

  function countUp(b) {
    if (!b) return;
    var text = b.textContent;
    var nums = text.match(/\d+(\.\d+)?/g);
    if (!nums || /[a-z]/i.test(text.replace(/×/g, ""))) return;
    var start = performance.now(), dur = 900;
    function step(now) {
      var k = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - k, 3), i = 0;
      b.textContent = text.replace(/\d+(\.\d+)?/g, function (m) {
        var v = parseFloat(nums[i++]), dec = (m.split(".")[1] || "").length;
        return (v * e).toFixed(dec);
      });
      if (k < 1) requestAnimationFrame(step); else b.textContent = text;
    }
    requestAnimationFrame(step);
  }
})();
