/* Jones Product Design LLC — title menu score toggle.
   Plays Event Horizon's real title theme (public/audio/title-theme.m4a,
   "Horizons of the Unseen" by Reinold Jones) on request only: browsers block
   autoplay, so every page starts silent unless the visitor turned sound on
   earlier in this tab (sessionStorage) and the browser allows playback. */
(function () {
  'use strict';
  var KEY = 'jpd-sound';
  var TIME_KEY = 'jpd-sound-time';
  var FADE_MS = 1200;
  var TARGET = 0.8;

  var btn = document.querySelector('[data-sound-toggle]');
  if (!btn) return;
  var label = btn.querySelector('.sound-label');

  var audio = new Audio('/assets/title-theme.m4a');
  audio.loop = true;
  audio.preload = 'none';
  audio.setAttribute('playsinline', '');
  audio.volume = 0;

  var on = false;
  var fadeTimer = null;

  function store(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

  function setUI(playing) {
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    if (label) label.textContent = playing ? 'Sound On' : 'Sound Off';
    btn.classList.toggle('is-on', playing);
  }

  function fadeTo(target, done) {
    if (fadeTimer) clearInterval(fadeTimer);
    var from = audio.volume, t0 = performance.now();
    fadeTimer = setInterval(function () {
      var p = Math.min(1, (performance.now() - t0) / FADE_MS);
      var eased = p * p * (3 - 2 * p);
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * eased));
      if (p >= 1) { clearInterval(fadeTimer); fadeTimer = null; if (done) done(); }
    }, 40);
  }

  function play(resume) {
    if (resume) {
      var t = parseFloat(read(TIME_KEY) || '0');
      if (isFinite(t) && t > 0) { try { audio.currentTime = t; } catch (e) {} }
    }
    var p = audio.play();
    on = true;
    setUI(true);
    fadeTo(TARGET);
    if (p && p.catch) p.catch(function () { on = false; setUI(false); if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; } audio.volume = 0; });
  }

  function stop() {
    on = false;
    setUI(false);
    store(KEY, 'off');
    fadeTo(0, function () { audio.pause(); });
  }

  btn.addEventListener('click', function () {
    if (on) { stop(); }
    else { store(KEY, 'on'); play(false); }
  });

  function saveTime() { if (on) store(TIME_KEY, String(audio.currentTime)); }
  window.addEventListener('pagehide', saveTime);
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveTime(); });

  setUI(false);
  if (read(KEY) === 'on') {
    // Try to continue the score after navigating between pages; if the browser
    // blocks it, stay silent and resume on the visitor's next interaction.
    var t = parseFloat(read(TIME_KEY) || '0');
    if (isFinite(t) && t > 0) { audio.addEventListener('loadedmetadata', function () { try { audio.currentTime = t; } catch (e) {} }, { once: true }); }
    var p = audio.play();
    if (p && p.then) {
      p.then(function () { on = true; setUI(true); fadeTo(TARGET); }).catch(function () {
        var resume = function (ev) {
          if (btn.contains(ev.target)) return; // the button handles its own click
          document.removeEventListener('pointerdown', resume, true);
          document.removeEventListener('keydown', resume, true);
          if (read(KEY) === 'on' && !on) play(false);
        };
        document.addEventListener('pointerdown', resume, true);
        document.addEventListener('keydown', resume, true);
      });
    }
  }
})();
