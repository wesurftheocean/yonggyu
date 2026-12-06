/* 이용규 개인페이지 — 장소별 소리 재생, 원곡 YouTube 재생, 소리 겹침 방지 */
(function () {
  var GOLD = '#c9a56a';
  var PLAY_ICON = null;
  var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-audio]'));
  var yts = Array.prototype.slice.call(document.querySelectorAll('[data-yt-id]'));

  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }

  function paintBox(box, playing) {
    var a = box._a, btn = box._btn, bars = box._bars;
    var dur = a.duration || box._dur || 0;
    var ratio = dur ? a.currentTime / dur : 0;
    for (var i = 0; i < bars.length; i++) bars[i].style.opacity = (i / bars.length) < ratio ? '1' : '0.35';
    box._time.textContent = fmt(a.currentTime) + ' / ' + fmt(dur);
    if (playing === undefined) playing = !a.paused;
    if (playing) {
      btn.innerHTML = '<div style="display:flex;gap:4px;"><div style="width:4px;height:14px;background:' + GOLD + ';border-radius:1px;"></div><div style="width:4px;height:14px;background:' + GOLD + ';border-radius:1px;"></div></div>';
      btn.setAttribute('aria-label', '일시정지');
    } else {
      btn.innerHTML = box._icon;
      btn.setAttribute('aria-label', '재생');
    }
  }

  function stopPlaces(except) {
    boxes.forEach(function (b) {
      if (b !== except && b._a) { b._a.pause(); if (b._a.currentTime > 0) { b._a.currentTime = 0; } paintBox(b, false); }
    });
  }

  function stopYT() {
    yts.forEach(function (el) {
      if (el._playing) { el.innerHTML = el._orig; el.style.width = el._w; el._playing = false; }
    });
  }

  function stopMusic() { if (window.PiranPlayer && PiranPlayer.pause) PiranPlayer.pause(); }

  boxes.forEach(function (box) {
    var src = box.getAttribute('data-audio');
    var btn = box.querySelector('button');
    var wave = btn.nextElementSibling;
    var time = wave.nextElementSibling;
    var m = /\/\s*(\d+):(\d+)/.exec(time.textContent);
    box._dur = m ? (+m[1]) * 60 + (+m[2]) : 0;
    box._btn = btn; box._time = time; box._bars = Array.prototype.slice.call(wave.children);
    box._icon = btn.innerHTML;
    var a = new Audio(); a.preload = 'none'; a.src = src; box._a = a;
    box._bars.forEach(function (b) { b.style.opacity = '0.35'; });
    wave.style.cursor = 'pointer';
    a.addEventListener('timeupdate', function () { paintBox(box); });
    a.addEventListener('loadedmetadata', function () { paintBox(box); });
    a.addEventListener('ended', function () { a.currentTime = 0; paintBox(box, false); });
    a.addEventListener('pause', function () { paintBox(box); });
    a.addEventListener('play', function () { paintBox(box, true); });
    btn.addEventListener('click', function () {
      if (a.paused) { stopPlaces(box); stopYT(); stopMusic(); a.play().catch(function () {}); }
      else { a.pause(); }
    });
    wave.addEventListener('click', function (e) {
      var d = a.duration || box._dur; if (!d) return;
      var r = wave.getBoundingClientRect();
      var go = function () { a.currentTime = Math.min(d - 0.1, Math.max(0, (e.clientX - r.left) / r.width * d)); paintBox(box); };
      if (a.readyState === 0) { a.addEventListener('loadedmetadata', go, { once: true }); a.load(); } else { go(); }
    });
  });

  /* 소리가 없는 카드(40계단): 재생 버튼을 눌러도 아무 일도 없도록 막고 흐리게 표시 */
  Array.prototype.slice.call(document.querySelectorAll('button[aria-label="재생"]')).forEach(function (btn) {
    if (btn.hasAttribute('onclick')) return;
    if (btn.closest('[data-audio]')) return;
    btn.disabled = true; btn.style.opacity = '0.35'; btn.style.cursor = 'default';
  });

  /* 원곡 YouTube: 썸네일을 누르면 그 자리에서 재생 */
  yts.forEach(function (el) {
    el._orig = el.innerHTML; el._w = el.style.width;
    function open() {
      stopPlaces(null); stopMusic(); stopYT();
      var id = el.getAttribute('data-yt-id');
      el._playing = true;
      el.style.width = '288px';
      el.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1" title="원곡 YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:3px;"></iframe>';
    }
    el.addEventListener('click', function () { if (!el._playing) open(); });
    el.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !el._playing) { e.preventDefault(); open(); } });
  });

  /* 리믹스(▶)를 누르면 장소 소리와 YouTube를 멈춤 */
  if (window.PiranPlayer && PiranPlayer.playTrack) {
    var orig = PiranPlayer.playTrack;
    PiranPlayer.playTrack = function (i) { stopPlaces(null); stopYT(); return orig.call(PiranPlayer, i); };
  }
})();
