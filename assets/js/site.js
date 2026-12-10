// Site-wide behaviour: theme toggle and the interactive project topology in the hero.
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------------- Theme toggle ---------------- */
  var toggle = document.getElementById("theme-toggle");
  function isDark() {
    var t = root.dataset.theme;
    if (t) return t === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function paintToggle() {
    if (!toggle) return;
    var dark = isDark();
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    toggle.innerHTML = '<svg aria-hidden="true"><use href="#' + (dark ? "i-sun" : "i-moon") + '"/></svg>';
  }
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
      paintToggle();
    });
    paintToggle();
  }

  /* ---------------- Demos: collapsed behind a button on phones ---------------- */
  document.querySelectorAll(".demo").forEach(function (demo, i) {
    var bar = demo.querySelector(".demo-bar");
    if (!bar) return;
    var id = demo.id || ("demo-" + i);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn small demo-toggle";
    btn.setAttribute("aria-controls", id);
    bar.appendChild(btn);
    function set(open) {
      demo.classList.toggle("collapsed", !open);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Hide demo" : "Try the demo";
    }
    // Collapsed by default; the class only hides content below 760px (see site.css).
    set(false);
    btn.addEventListener("click", function () { set(demo.classList.contains("collapsed")); });
  });

  /* Diagrams and screenshots: also folded on phones (CSS hides .folded below 760px only). */
  document.querySelectorAll("figure.diagram, figure.shot").forEach(function (fig, i) {
    if (!fig.id) fig.id = "fig-" + i;
    var label = fig.classList.contains("diagram") ? "diagram" : "screenshot";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn small fold-btn";
    btn.setAttribute("aria-controls", fig.id);
    fig.parentNode.insertBefore(btn, fig);
    function set(open) {
      fig.classList.toggle("folded", !open);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = (open ? "Hide " : "Show ") + label;
    }
    set(false);
    btn.addEventListener("click", function () { set(fig.classList.contains("folded")); });
  });

  /* Silent demo clips: play only while on screen, never under reduced motion,
     and never restart one the visitor paused (native controls stay available). */
  document.querySelectorAll("video.autoplay").forEach(function (v) {
    var userPaused = false, ours = false, seen = false;
    v.addEventListener("pause", function () { if (!ours && !v.ended) userPaused = true; ours = false; });
    v.addEventListener("play", function () { userPaused = false; });
    function update() {
      var should = seen && !userPaused && !reduceMotion.matches && !document.hidden;
      if (should && v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      if (!should && !v.paused) { ours = true; v.pause(); }
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { seen = e[0].isIntersecting; update(); }, { threshold: 0.35 }).observe(v);
    }
    document.addEventListener("visibilitychange", update);
  });

  /* ---------------- Topology ---------------- */
  var svg = document.getElementById("topo");
  if (!svg) return;
  var caption = document.getElementById("topo-caption");
  var defaultCaption = caption.innerHTML;
  var links = Array.prototype.slice.call(svg.querySelectorAll(".link"));
  var nodes = Array.prototype.slice.call(svg.querySelectorAll(".node"));
  var labels = {};
  svg.querySelectorAll("#topo-labels > g").forEach(function (g) { labels[g.dataset.for] = g; });

  function highlight(nodeId) {
    nodes.forEach(function (n) { n.classList.toggle("on", n.dataset.node === nodeId); });
    links.forEach(function (l) {
      var on = !!nodeId && (l.dataset.a === nodeId || l.dataset.b === nodeId);
      l.classList.toggle("on", on);
      var g = labels[l.id];
      if (g) g.querySelectorAll("rect, text").forEach(function (el) { el.classList.toggle("on", on); });
    });
  }
  function describe(node) {
    if (!node) { caption.innerHTML = defaultCaption; return; }
    var href = node.getAttribute("href");
    caption.innerHTML = "<span><strong></strong><span></span></span><a></a>";
    caption.querySelector("strong").textContent = node.dataset.title;
    caption.querySelector("span > span").textContent = node.dataset.text;
    var a = caption.querySelector("a");
    a.href = href; a.textContent = "Read it →";
  }
  nodes.forEach(function (n) {
    n.addEventListener("mouseenter", function () { highlight(n.dataset.node); describe(n); });
    n.addEventListener("focus", function () { highlight(n.dataset.node); describe(n); });
    // Touch: first tap shows the description, second tap follows the link.
    n.addEventListener("click", function (e) {
      if (e.pointerType === "touch" || (window.matchMedia("(hover: none)").matches && e.detail)) {
        if (!n.classList.contains("on")) { e.preventDefault(); highlight(n.dataset.node); describe(n); }
      }
    });
  });
  svg.addEventListener("mouseleave", function () { highlight(null); describe(null); });

  /* Packets travelling along links. Off under reduced motion or when the hero is off screen. */
  var packetLayer = document.getElementById("topo-packets");
  var NS = "http://www.w3.org/2000/svg";
  var packets = [];
  var running = false, visible = true, last = 0, rafId = 0;

  function spawn() {
    var link = links[Math.floor(Math.random() * links.length)];
    var c = document.createElementNS(NS, "circle");
    c.setAttribute("r", "3.6");
    c.setAttribute("class", "packet");
    packetLayer.appendChild(c);
    packets.push({ el: c, path: link, len: link.getTotalLength(), t: 0, dir: Math.random() < 0.5 ? 1 : -1, speed: 0.00022 + Math.random() * 0.00018 });
  }
  function frame(ts) {
    if (!running) return;
    var dt = last ? Math.min(ts - last, 50) : 16;
    last = ts;
    if (packets.length < 9 && Math.random() < 0.045) spawn();
    for (var i = packets.length - 1; i >= 0; i--) {
      var p = packets[i];
      p.t += p.speed * dt;
      if (p.t >= 1) { p.el.remove(); packets.splice(i, 1); continue; }
      var at = p.dir > 0 ? p.t : 1 - p.t;
      var pt = p.path.getPointAtLength(at * p.len);
      p.el.setAttribute("cx", pt.x.toFixed(1));
      p.el.setAttribute("cy", pt.y.toFixed(1));
      p.el.setAttribute("opacity", Math.min(1, Math.sin(p.t * Math.PI) * 1.6).toFixed(2));
    }
    rafId = requestAnimationFrame(frame);
  }
  function update() {
    var should = !reduceMotion.matches && visible && !document.hidden;
    if (should && !running) { running = true; last = 0; rafId = requestAnimationFrame(frame); }
    if (!should && running) {
      running = false; cancelAnimationFrame(rafId);
      if (reduceMotion.matches) { packets.forEach(function (p) { p.el.remove(); }); packets = []; }
    }
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; update(); }).observe(svg);
  }
  document.addEventListener("visibilitychange", update);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", update);
  update();
})();
