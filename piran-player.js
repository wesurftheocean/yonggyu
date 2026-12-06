/* 전시 음악 플레이어 — 모든 페이지 왼쪽 아래에 고정되는 작은 컨트롤
   · ♪ 버튼: 전시 음악 켜기/끄기 (처음 화면을 누르면 시작)
   · BACK TO THE 50s 버튼: 같은 음악을 1950년대 라디오·축음기 소리로 바꿔 들려줌
   · 켜짐/꺼짐, 50s 상태, 곡 번호와 재생 위치를 기억해서 다른 페이지로 이동해도 이어짐
   사용법: <script src="tracks.js"></script><script src="piran-player.js"></script> */
(function () {
  var self = document.currentScript;
  var BASE = new URL('./', self && self.src ? self.src : location.href).href;
  var TR = window.PIRAN_TRACKS || [];
  /* 페이지별 설정: window.PIRAN_PLAYER = { only: 곡번호, no50: true, label: 'MUSIC' }  (메인페이지에서 사용)
     · only  : 그 한 곡만 반복 재생 · no50 : BACK TO THE 50s 버튼 숨김 · label : ON/OFF 버튼에 붙는 글자
     설정이 있으면 다른 페이지와 켜짐/재생 위치를 따로 기억합니다. */
  var CFG = window.PIRAN_PLAYER || {};
  if (typeof CFG.only === 'number' && TR[CFG.only]) TR = [TR[CFG.only]];
  if (!TR.length) return;

  var K = CFG.only !== undefined ? 'piran.main.' : 'piran.';
  function get(k, d) { try { var v = localStorage.getItem(K + k); return v === null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(K + k, v); } catch (e) {} }

  var wantOn = get('on', '1') === '1';
  var m50 = get('m50', '0') === '1';
  var idx = parseInt(get('idx', '0'), 10) || 0;
  if (idx < 0 || idx >= TR.length) idx = 0;
  var resumeAt = parseFloat(get('t', '0')) || 0;
  var fileMode = location.protocol === 'file:';
  if (fileMode || CFG.no50) m50 = false; /* 파일로 직접 열면 브라우저가 소리 효과를 막음 → 서버(호스팅/Live Server)에서만 동작 */

  var audio = new Audio();
  audio.preload = 'auto';
  var ctx = null, dry, wet, master, noiseG, crackG, humG, graphReady = false;

  function srcOf(i) { return new URL(TR[i].src, BASE).href; }
  function setTrack(i, keepTime) {
    idx = (i + TR.length) % TR.length;
    audio.src = srcOf(idx);
    set('idx', idx);
    if (!keepTime) { resumeAt = 0; set('t', 0); }
    paintInfo();
  }

  /* ---------- 1950년대 소리 (체험 프로그램의 필터와 같은 구성) ---------- */
  function curve(a) {
    var k = Math.max(a, 0.001) * 3.5, n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return c;
  }
  function noiseBuf(sec) {
    var len = ctx.sampleRate * sec, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; b0 = 0.99 * b0 + w * 0.05; b1 = 0.98 * b1 + w * 0.08; b2 = 0.95 * b2 + w * 0.1; d[i] = (b0 + b1 + b2) * 0.6; }
    return b;
  }
  function crackleBuf(sec) {
    var len = ctx.sampleRate * sec, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), n = Math.floor(sec * 38);
    for (var c = 0; c < n; c++) {
      var pos = Math.floor(Math.random() * len), amp = 0.35 + Math.random() * 0.65, w = 2 + Math.floor(Math.random() * 8);
      for (var j = 0; j < w && pos + j < len; j++) d[pos + j] += amp * (1 - j / w) * (Math.random() * 2 - 1);
    }
    return b;
  }
  function buildGraph() {
    if (graphReady || fileMode) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    var src = ctx.createMediaElementSource(audio);
    master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    dry = ctx.createGain(); wet = ctx.createGain();
    src.connect(dry); dry.connect(master);
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 260; hp.Q.value = 0.7;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = 0.7;
    var pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1800; pk.Q.value = 1.1; pk.gain.value = 5;
    var ws = ctx.createWaveShaper(); ws.curve = curve(14); ws.oversample = '4x';
    var cp = ctx.createDynamicsCompressor(); cp.threshold.value = -28; cp.knee.value = 6; cp.ratio.value = 8; cp.attack.value = 0.003; cp.release.value = 0.15;
    var mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    src.connect(hp); hp.connect(lp); lp.connect(pk); pk.connect(ws); ws.connect(cp); cp.connect(mono); mono.connect(wet); wet.connect(master);
    var ns = ctx.createBufferSource(); ns.buffer = noiseBuf(2); ns.loop = true;
    var nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3500; nf.Q.value = 0.5;
    noiseG = ctx.createGain(); ns.connect(nf); nf.connect(noiseG); noiseG.connect(master); ns.start();
    var cs = ctx.createBufferSource(); cs.buffer = crackleBuf(3); cs.loop = true;
    crackG = ctx.createGain(); cs.connect(crackG); crackG.connect(master); cs.start();
    var ho = ctx.createOscillator(); ho.type = 'sine'; ho.frequency.value = 60;
    humG = ctx.createGain(); ho.connect(humG); humG.connect(master); ho.start();
    graphReady = true;
    applyMode(true);
  }
  function applyMode(instant) {
    if (!graphReady) return;
    var t = ctx.currentTime, tc = instant ? 0.001 : 0.08;
    dry.gain.setTargetAtTime(m50 ? 0 : 1, t, tc);
    wet.gain.setTargetAtTime(m50 ? 0.95 : 0, t, tc);
    noiseG.gain.setTargetAtTime(m50 ? 0.012 : 0, t, tc);
    crackG.gain.setTargetAtTime(m50 ? 0.12 : 0, t, tc);
    humG.gain.setTargetAtTime(m50 ? 0.004 : 0, t, tc);
  }

  /* ---------- 화면 ---------- */
  var css = [
    '#piran-player{position:fixed;left:16px;bottom:16px;z-index:99999;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 32px);',
    'padding:8px 10px 8px 8px;border-radius:999px;background:rgba(20,19,24,.92);border:1px solid rgba(201,165,106,.55);',
    'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 6px 24px rgba(0,0,0,.45);',
    'font-family:"Noto Sans KR",sans-serif;color:#ece5d6;box-sizing:border-box}',
    '#piran-player *{box-sizing:border-box}',
    '#piran-player button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}',
    '#piran-player .pp-on{display:flex;align-items:center;gap:7px;height:38px;padding:0 14px 0 12px;border-radius:999px;border:1px solid #c9a56a;',
    'color:#c9a56a;font-size:12px;letter-spacing:.08em;font-weight:700;white-space:nowrap}',
    '#piran-player.on .pp-on{background:#c9a56a;color:#141318}',
    '#piran-player .eq{display:flex;align-items:flex-end;gap:2px;height:12px;width:14px}',
    '#piran-player .eq i{display:block;width:3px;height:3px;background:currentColor;border-radius:1px}',
    '#piran-player.playing .eq i{animation:ppeq .9s ease-in-out infinite}',
    '#piran-player.playing .eq i:nth-child(2){animation-delay:.25s}#piran-player.playing .eq i:nth-child(3){animation-delay:.5s}',
    '@keyframes ppeq{0%,100%{height:3px}50%{height:12px}}',
    '#piran-player .pp-info{display:flex;flex-direction:column;min-width:0;max-width:170px;line-height:1.3}',
    '#piran-player .pp-title{font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#piran-player .pp-sub{font-size:10.5px;color:#9a9488;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#piran-player .pp-nav{display:flex;gap:2px}',
    '#piran-player .pp-nav button{width:26px;height:26px;border-radius:50%;font-size:16px;line-height:1;color:#cfc8b9}',
    '#piran-player .pp-nav button:hover{background:rgba(236,229,214,.12)}',
    '#piran-player .pp-50{height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(236,229,214,.4);font-size:11px;letter-spacing:.1em;',
    'font-weight:700;white-space:nowrap;color:#ece5d6}',
    '#piran-player .pp-50:hover{border-color:#c9a56a}',
    '#piran-player.s50 .pp-50{background:#b8763a;border-color:#b8763a;color:#1a120a}',
    '#piran-player .pp-50[disabled]{opacity:.45;cursor:not-allowed}',
    '@media(max-width:560px){#piran-player{left:8px;bottom:8px;gap:6px;padding:6px}#piran-player .pp-info{max-width:84px}',
    '#piran-player .pp-sub{display:none}#piran-player .pp-nav{display:none}#piran-player .pp-on{padding:0 10px}',
    '#piran-player .pp-50{padding:0 10px;font-size:10px;letter-spacing:.06em}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var box = document.createElement('div'); box.id = 'piran-player';
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', '전시 음악');
  box.innerHTML =
    '<button class="pp-on" type="button" aria-label="전시 음악 켜기/끄기"><span class="eq"><i></i><i></i><i></i></span><span class="pp-onl">OFF</span></button>' +
    '<div class="pp-info"><span class="pp-title"></span><span class="pp-sub"></span></div>' +
    (TR.length > 1 ? '<div class="pp-nav"><button type="button" class="pp-prev" aria-label="이전 곡">&#8249;</button><button type="button" class="pp-next" aria-label="다음 곡">&#8250;</button></div>' : '') +
    (CFG.no50 ? '' : '<button class="pp-50" type="button" aria-pressed="false">BACK TO THE 50s</button>');
  function mount() { document.body.appendChild(box); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  var $ = function (s) { return box.querySelector(s); };
  var hint = '';
  function paintInfo() {
    $('.pp-title').textContent = TR[idx].title;
    $('.pp-sub').textContent = hint || (TR[idx].sub || '');
  }
  function paint() {
    var playing = !audio.paused && !audio.ended;
    box.classList.toggle('on', wantOn);
    box.classList.toggle('playing', playing);
    box.classList.toggle('s50', m50);
    $('.pp-onl').textContent = (CFG.label ? CFG.label + ' ' : '') + (wantOn ? 'ON' : 'OFF');
    if (!CFG.no50) $('.pp-50').setAttribute('aria-pressed', m50 ? 'true' : 'false');
    if (fileMode && !CFG.no50) { $('.pp-50').disabled = true; $('.pp-50').title = '파일로 직접 열면 1950년대 소리 효과가 막힙니다. 호스팅하거나 Live Server로 열어 주세요.'; }
    paintInfo();
  }

  /* ---------- 재생 ---------- */
  var armed = false;
  function tryPlay() {
    var rp = (graphReady && ctx.state === 'suspended') ? ctx.resume() : null;
    var p = audio.play();
    var blocked = function () { hint = '화면을 한 번 누르면 시작돼요'; arm(); paint(); };
    if (p && p.then) p.then(function () {
      if (graphReady && ctx.state !== 'running') { /* 소리 처리기가 아직 잠겨 있으면 소리가 안 나므로 첫 클릭을 기다림 */
        (rp || Promise.resolve()).then(function () { if (ctx.state !== 'running') blocked(); else { hint = ''; paint(); } }, blocked);
      } else { hint = ''; armed = false; paint(); }
    }, blocked);
  }
  function arm() {
    if (armed) return; armed = true;
    var go = function () {
      ['pointerdown', 'keydown', 'touchend'].forEach(function (e) { document.removeEventListener(e, go, true); });
      armed = false; hint = '';
      if (m50) buildGraph();
      if (wantOn) tryPlay(); else paint();
    };
    ['pointerdown', 'keydown', 'touchend'].forEach(function (e) { document.addEventListener(e, go, true); });
  }

  $('.pp-on').addEventListener('click', function () {
    wantOn = !wantOn; set('on', wantOn ? '1' : '0'); hint = '';
    if (wantOn) { if (m50) buildGraph(); tryPlay(); } else { audio.pause(); }
    paint();
  });
  if (!CFG.no50) $('.pp-50').addEventListener('click', function () {
    if (fileMode) return;
    m50 = !m50; set('m50', m50 ? '1' : '0');
    buildGraph(); applyMode(false);
    if (graphReady && ctx.state === 'suspended') ctx.resume();
    paint();
  });
  if (TR.length > 1) {
    $('.pp-prev').addEventListener('click', function () { setTrack(idx - 1); if (wantOn) tryPlay(); });
    $('.pp-next').addEventListener('click', function () { setTrack(idx + 1); if (wantOn) tryPlay(); });
  }
  audio.addEventListener('ended', function () { setTrack(idx + 1); if (wantOn) tryPlay(); });
  audio.addEventListener('play', paint); audio.addEventListener('pause', paint);
  var lastSave = 0;
  audio.addEventListener('timeupdate', function () { var n = Date.now(); if (n - lastSave > 1000) { lastSave = n; set('t', audio.currentTime.toFixed(1)); } });
  window.addEventListener('pagehide', function () { set('t', audio.currentTime.toFixed(1)); });
  audio.addEventListener('loadedmetadata', function () { if (resumeAt > 0 && resumeAt < audio.duration - 1) { try { audio.currentTime = resumeAt; } catch (e) {} } resumeAt = 0; });

  /* 다른 곳(예: 리믹스 목록의 ▶ 버튼)에서 부르는 기능 */
  window.PiranPlayer = {
    playTrack: function (i) { wantOn = true; set('on', '1'); setTrack(i); if (m50) buildGraph(); tryPlay(); paint(); },
    pause: function () { wantOn = false; set('on', '0'); audio.pause(); paint(); },
    toggle50: function () { if (!CFG.no50) $('.pp-50').click(); },
    _debug: function () { return { t: audio.currentTime, paused: audio.paused, ctx: ctx, master: master, m50: m50, on: wantOn, idx: idx }; }
  };

  /* 시작 */
  audio.src = srcOf(idx);
  paint();
  if (m50) buildGraph();
  if (wantOn) tryPlay();
})();
