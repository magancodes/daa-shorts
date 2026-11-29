(function () {
  "use strict";
  var D = window.DAA, feed = document.getElementById("feed");
  var LS = "daa_quiz_v4" /* v4: topics renumbered (Johnson = 7, Intractability = 11) */, unmuted = false; /* browsers need a gesture each page load */
  var filter = "all", videos = [], slides = [];
  var store = {};
  try { store = JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) { store = {}; }
  try { /* migrate v3 scores: old topics 7, 8, 9 are now 8, 9, 10 */
    var old = localStorage.getItem("daa_quiz_v3");
    if (old && !localStorage.getItem(LS)) {
      var o = JSON.parse(old), m = { t7: "t8", t8: "t9", t9: "t10" };
      Object.keys(o).forEach(function (k) { if (/^t\d+$/.test(k)) store[m[k] || k] = o[k]; });
      localStorage.setItem(LS, JSON.stringify(store));
    }
  } catch (e) {}
  function save() { localStorage.setItem(LS, JSON.stringify(store)); updateScore(); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(s) { s = Math.round(s); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function topic(id) { return D.topics[id - 1]; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function order(q) { // deterministic shuffle of option indices
    var idx = q.options.map(function (_, i) { return i; }), h = hash(q.q);
    for (var i = idx.length - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; var j = h % (i + 1); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    return idx;
  }
  function allQ() { var out = []; Object.keys(D.quiz).forEach(function (k) { D.quiz[k].forEach(function (q, i) { out.push({ t: k, i: i, q: q }); }); }); return out; }
  function updateScore() {
    var tot = 0, ok = 0;
    Object.keys(D.quiz).forEach(function (k) { var a = (store["t" + k] || {}).ans || {}; D.quiz[k].forEach(function (_, i) { tot++; if (a[i] === true) ok++; }); });
    document.getElementById("score-pill").textContent = "★ " + ok + "/" + tot;
  }

  // ---------- quiz widget
  function Quiz(root, items, key, title) {
    var st = store[key] || (store[key] = { ans: {}, best: 0 });
    var cur = 0, session = {};
    function render() {
      if (cur >= items.length) return finish();
      var it = items[cur], q = it.q, ord = order(q), done = session[cur] !== undefined;
      var dots = items.map(function (_, i) { var c = session[i] === true ? "r" : session[i] === false ? "w" : ""; return '<i class="' + c + (i === cur ? " c" : "") + '"></i>'; }).join("");
      root.innerHTML = '<div class="q-top"><span class="eyebrow">' + esc(title) + '</span><span class="q-count">' + (cur + 1) + " / " + items.length + "</span></div>" +
        (it.tag ? '<div class="q-count" style="margin-top:6px">' + esc(it.tag) + "</div>" : "") +
        '<div class="q-text">' + esc(q.q) + '</div><div class="opts">' +
        ord.map(function (oi, k) { return '<button class="opt" data-oi="' + oi + '">' + "ABCD"[k] + ". " + esc(q.options[oi]) + "</button>"; }).join("") +
        '</div><div class="fb"></div><div class="q-nav"><div class="dots">' + dots + '</div><button class="cta next" style="margin:0;' + (done ? "" : "visibility:hidden") + '">' + (cur === items.length - 1 ? "See score" : "Next →") + "</button></div>";
      root.querySelectorAll(".opt").forEach(function (b) {
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          if (session[cur] !== undefined) return;
          var oi = +b.dataset.oi, right = oi === q.answer;
          session[cur] = right; st.ans[it.i] = right; if (it.t) { var s2 = store["t" + it.t] || (store["t" + it.t] = { ans: {}, best: 0 }); s2.ans[it.i] = right; }
          save();
          root.querySelectorAll(".opt").forEach(function (o) { o.disabled = true; if (+o.dataset.oi === q.answer) o.classList.add("right"); });
          if (!right) b.classList.add("wrong");
          var fb = root.querySelector(".fb"); fb.className = "fb " + (right ? "ok" : "no");
          fb.innerHTML = (right ? "✅ <b>Correct!</b> " : "❌ <b>Not quite.</b> Answer: " + esc(q.options[q.answer]) + ". ") + esc(q.why);
          var n = root.querySelector(".next"); n.style.visibility = "visible";
          root.querySelectorAll(".dots i")[cur].className = (right ? "r" : "w") + " c";
        });
      });
      var nx = root.querySelector(".next");
      nx.addEventListener("click", function (e) { e.stopPropagation(); cur++; render(); });
    }
    function finish() {
      var ok = Object.keys(session).filter(function (k) { return session[k]; }).length;
      st.best = Math.max(st.best || 0, ok); save();
      root.innerHTML = '<span class="eyebrow">' + esc(title) + '</span><div class="result">' + ok + " / " + items.length + "</div><p>" +
        (ok === items.length ? "Perfect! 🎉" : ok >= items.length * 0.6 ? "Nice work. Rewatch the shorts for the ones you missed." : "Rewatch this topic's shorts, then try again.") +
        "</p><p class='q-count'>Best: " + st.best + " / " + items.length + '</p><button class="cta retry">Retry quiz</button>';
      root.querySelector(".retry").addEventListener("click", function (e) { e.stopPropagation(); cur = 0; session = {}; render(); });
    }
    render();
  }

  // ---------- feed
  function chips() {
    var el = document.getElementById("chips");
    var used = D.styles.filter(function (s) { return D.shorts.some(function (x) { return x.style === s.id; }); });
    el.innerHTML = '<button class="chip on" data-f="all">All</button>' + used.map(function (s) {
      return '<button class="chip" data-f="' + s.id + '"><span class="dot" style="background:' + s.color + '"></span>' + esc(s.label) + "</button>";
    }).join("") + '<button class="chip" data-f="quiz">🧠 Quizzes</button>';
    el.querySelectorAll(".chip").forEach(function (c) {
      c.addEventListener("click", function () {
        filter = c.dataset.f; el.querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("on", x === c); });
        build(); feed.scrollTo({ top: 0 });
      });
    });
  }
  function introSlide() {
    var s = document.createElement("section"); s.className = "slide"; s.dataset.kind = "intro";
    s.innerHTML = '<button class="start startscroll" aria-label="Start scrolling"><span class="sstext">Start scrolling</span><span class="ssarrow">&#8595;</span></button>';
    s.querySelector(".start").addEventListener("click", function () { go(1); });
    return s;
  }
  function videoSlide(x) {
    var s = document.createElement("section"); s.className = "slide"; s.dataset.kind = "video"; s.dataset.topic = x.topic; s.id = "s-" + x.id;
    s.innerHTML = '<div class="blurbg" style="background-image:url(' + x.poster + ')"></div><div class="vwrap">' +
      '<video playsinline loop preload="none" poster="' + x.poster + '" data-src="' + x.src + '"' + (unmuted ? "" : " muted") + "></video>" +
      '<div class="badge" style="background:' + x.color + '">' + esc(x.styleLabel) + "</div>" +
      '<button class="unmute"' + (unmuted ? " hidden" : "") + ">🔇 Tap to unmute</button><div class=\"flash\">▶</div>" +
      '<div class="meta"><div class="t">' + esc(x.title) + '</div><div class="s">' + esc(x.desc) + '</div><div class="k">Topic ' + x.topic + " · " + esc(x.topicName) + " · part " + x.part + "/" + x.parts + " · " + fmt(x.duration) + '</div></div><div class="bar"></div></div>';
    var v = s.querySelector("video"), bar = s.querySelector(".bar"), fl = s.querySelector(".flash");
    v.addEventListener("timeupdate", function () { if (v.duration) bar.style.width = (100 * v.currentTime / v.duration) + "%"; });
    s.querySelector(".unmute").addEventListener("click", function (e) { e.stopPropagation(); setUnmuted(); v.play().catch(function () {}); });
    s.querySelector(".vwrap").addEventListener("click", function (e) {
      if (e.target.closest(".unmute")) return;
      if (v.paused) { v.play().catch(function () {}); fl.textContent = "▶"; } else { v.pause(); fl.textContent = "❚❚"; }
      fl.classList.add("show"); setTimeout(function () { fl.classList.remove("show"); }, 450);
    });
    videos.push(v);
    return s;
  }
  function quizSlide(t) {
    var s = document.createElement("section"); s.className = "slide"; s.dataset.kind = "quiz"; s.dataset.topic = t.id; s.id = "q-" + t.id;
    var c = document.createElement("div"); c.className = "card"; s.appendChild(c);
    var items = D.quiz[String(t.id)].map(function (q, i) { return { q: q, i: i }; });
    Quiz(c, items, "t" + t.id, "Quiz · Topic " + t.id + " · " + t.name);
    return s;
  }
  function endSlide() {
    var s = document.createElement("section"); s.className = "slide"; s.dataset.kind = "end";
    s.innerHTML = '<div class="card"><span class="eyebrow">You made it</span><h2>That\'s the whole course 🎓</h2><p>Test everything at once with the full-course quiz, or jump back to any topic.</p>' +
      '<button class="cta fq">🧠 Take the full-course quiz</button> <button class="cta again" style="background:#ffffff18;color:#fff">↺ Back to start</button></div>';
    s.querySelector(".fq").addEventListener("click", openFullQuiz);
    s.querySelector(".again").addEventListener("click", function () { go(0); });
    return s;
  }
  function build() {
    pauseAll(); feed.innerHTML = ""; videos = [];
    var list = [introSlide()];
    D.topics.forEach(function (t) {
      if (filter !== "quiz") D.shorts.filter(function (x) { return x.topic === t.id && (filter === "all" || x.style === filter); }).forEach(function (x) { list.push(videoSlide(x)); });
      if (filter === "all" || filter === "quiz" || t.style === filter) list.push(quizSlide(t));
    });
    list.push(endSlide());
    slides = list; list.forEach(function (s) { feed.appendChild(s); });
    observe(); updateProgress(0);
  }

  // ---------- playback
  var io;
  function pauseAll(except) { videos.forEach(function (v) { if (v !== except && !v.paused) v.pause(); }); }
  function load(v) { if (v && !v.src && v.dataset.src) { v.src = v.dataset.src; v.preload = "auto"; } }
  function setUnmuted() {
    unmuted = true; localStorage.setItem("daa_unmuted", "1");
    videos.forEach(function (v) { v.muted = false; }); document.querySelectorAll(".unmute").forEach(function (b) { b.hidden = true; }); syncSoundBtn();
    var cur = slides[curIdx] && slides[curIdx].querySelector("video");
    if (cur && cur.paused) cur.play().catch(function () {});
  }
  var userMuted = false;
  function setMuted() {
    unmuted = false; videos.forEach(function (v) { v.muted = true; }); syncSoundBtn();
  }
  function syncSoundBtn() { var b = document.getElementById("soundbtn"); if (b) { b.textContent = unmuted ? "🔊" : "🔇"; b.classList.toggle("on", unmuted); } }
  ["pointerup", "touchend", "keydown", "click"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (e.target && e.target.closest && e.target.closest("#soundbtn")) return; if (!unmuted && !userMuted) setUnmuted(); }, { capture: true, passive: true });
  });
  document.addEventListener("DOMContentLoaded", syncSoundBtn);
  setTimeout(function () {
    var sb = document.getElementById("soundbtn"); if (!sb) { sb = document.createElement("button"); sb.id = "soundbtn"; sb.className = "soundbtn"; sb.setAttribute("aria-label", "Toggle sound"); document.body.appendChild(sb); } syncSoundBtn();
    if (sb) sb.addEventListener("click", function (e) { e.stopPropagation(); if (unmuted) { userMuted = true; setMuted(); } else { userMuted = false; setUnmuted(); } });
  }, 0);
  function observe() {
    if (io) io.disconnect();
    io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting || en.intersectionRatio < 0.6) return;
        var idx = slides.indexOf(en.target); updateProgress(idx);
        var v = en.target.querySelector("video");
        pauseAll(v);
        if (v) {
          load(v); v.muted = !unmuted; v.currentTime = 0;
          var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; unmuted = false; syncSoundBtn(); v.play().catch(function () {}); });
        }
        for (var k = 1; k <= 2; k++) { var nx = slides[idx + k]; if (nx) load(nx.querySelector("video")); }
      });
    }, { root: feed, threshold: [0.6] });
    slides.forEach(function (s) { io.observe(s); });
  }
  function go(i) { var s = slides[Math.max(0, Math.min(slides.length - 1, i))]; if (s) feed.scrollTo({ top: s.offsetTop, behavior: "smooth" }); }
  function goTopic(t) {
    closeDrawer();
    if (filter !== "all") { filter = "all"; document.querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("on", x.dataset.f === "all"); }); build(); }
    var i = slides.findIndex(function (s) { return +s.dataset.topic === t; }); if (i >= 0) go(i);
  }
  var curIdx = 0;
  function updateProgress(i) {
    curIdx = i;
    var vs = slides.filter(function (s) { return s.dataset.kind === "video"; }), s = slides[i];
    var vi = vs.indexOf(s);
    document.getElementById("progress").textContent = s && s.dataset.kind === "video" ? (vi + 1) + " / " + vs.length : s && s.dataset.kind === "quiz" ? "Quiz" : "—";
    var t = s && +s.dataset.topic;
    document.querySelectorAll("#topic-nav a").forEach(function (a) { a.classList.toggle("cur", +a.dataset.t === t); });
  }

  // ---------- drawer, list, full quiz
  var drawer = document.getElementById("drawer"), back = document.getElementById("backdrop");
  function openDrawer() { drawer.hidden = false; back.hidden = false; }
  function closeDrawer() { drawer.hidden = true; back.hidden = true; }
  document.getElementById("menu-btn").onclick = openDrawer;
  document.getElementById("drawer-close").onclick = closeDrawer; back.onclick = closeDrawer;
  document.getElementById("topic-nav").innerHTML = D.topics.map(function (t) {
    return '<li><a href="#" data-t="' + t.id + '"><b>' + t.id + ". " + esc(t.name) + "</b><small>" + esc(t.styleLabel) + " · " + t.count + " shorts + quiz</small></a></li>";
  }).join("");
  document.querySelectorAll("#topic-nav a").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); goTopic(+a.dataset.t); }); });
  document.getElementById("reset-btn").onclick = function () { if (confirm("Reset all quiz scores on this device?")) { store = {}; save(); build(); } };
  var lv = document.getElementById("list-view");
  document.getElementById("list-btn").onclick = function () {
    closeDrawer(); pauseAll();
    document.getElementById("list-body").innerHTML = D.topics.map(function (t) {
      return '<div class="lt">' + t.id + ". " + esc(t.name) + ' <span class="st" style="font-size:11px;color:#000;background:' + t.color + ';border-radius:999px;padding:3px 8px">' + esc(t.styleLabel) + '</span></div><div class="grid">' +
        D.shorts.filter(function (x) { return x.topic === t.id; }).map(function (x) {
          return '<a class="gi" href="#" data-id="' + x.id + '"><img loading="lazy" src="' + x.poster + '" alt=""><div>' + esc(x.title) + "<small>" + fmt(x.duration) + "</small></div></a>";
        }).join("") + "</div>";
    }).join("");
    lv.hidden = false;
    lv.querySelectorAll(".gi").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault(); lv.hidden = true;
        if (filter !== "all") { filter = "all"; document.querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("on", x.dataset.f === "all"); }); build(); }
        var el = document.getElementById("s-" + a.dataset.id); if (el) feed.scrollTo({ top: el.offsetTop });
      });
    });
  };
  document.getElementById("list-close").onclick = function () { lv.hidden = true; };
  var qv = document.getElementById("quiz-view");
  function openFullQuiz() {
    closeDrawer(); pauseAll();
    var box = document.getElementById("full-quiz"); box.innerHTML = '<div class="card"></div>';
    var items = allQ().map(function (x) { return { q: x.q, i: x.t + "_" + x.i, t: null, tag: "Topic " + x.t + " · " + topic(+x.t).name }; });
    items.forEach(function (it) { var p = it.i.split("_"); it.tt = p[0]; });
    Quiz(box.firstChild, items, "full", "Full-course quiz");
    qv.hidden = false;
  }
  document.getElementById("full-quiz-btn").onclick = openFullQuiz;
  document.getElementById("quiz-close").onclick = function () { qv.hidden = true; };
  document.addEventListener("keydown", function (e) {
    if (!lv.hidden || !qv.hidden) { if (e.key === "Escape") { lv.hidden = true; qv.hidden = true; } return; }
    if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); go(curIdx + 1); }
    else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); go(curIdx - 1); }
    else if (e.key === "m") setUnmuted();
    else if (e.key === "Escape") closeDrawer();
  });
  chips(); build(); updateScore();
})();
