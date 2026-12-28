/* Kharcha gestures: swipe left to delete, long press to duplicate.
   Rows opt in with data-swipe="1". Listeners are delegated on each attached root. */
(function () {
  'use strict';

  var LONG_MS = 480;
  var LONG_SLOP = 8;
  var START_DX = 10;
  var DELETE_FRACTION = 0.35;
  var FLICK_V = 0.5; // px per ms, leftward
  var FLICK_MIN_DX = 40;

  var attached = typeof WeakSet === 'function' ? new WeakSet() : null;
  var suppressUntil = 0;
  var globalsReady = false;

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function injectStyle() {
    if (document.getElementById('kh-gestures-style')) return;
    var s = document.createElement('style');
    s.id = 'kh-gestures-style';
    s.textContent = [
      '[data-swipe]{position:relative;background:var(--card);touch-action:pan-y;',
      '-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;}',
      '[data-swipe].kh-swiping{z-index:1;will-change:transform;}',
      '[data-swipe].kh-swiping::after{content:"Delete";position:absolute;top:0;bottom:0;left:100%;',
      'width:100vw;display:flex;align-items:center;padding-left:22px;box-sizing:border-box;',
      'background:var(--bad,#C8361C);color:#fff;font-weight:700;font-size:15px;letter-spacing:.01em;',
      'pointer-events:none;transition:padding-left .15s ease;}',
      '[data-swipe].kh-armed::after{padding-left:30px;}',
      '[data-swipe].kh-snap{transition:transform .22s cubic-bezier(.2,.8,.2,1);}',
      '[data-swipe].kh-out{transition:transform .18s ease-in;}',
      '[data-swipe].kh-collapse{transition:height .15s ease,padding .15s ease,margin .15s ease,opacity .15s ease;',
      'overflow:hidden;}',
      '[data-swipe].kh-pressed{transform:scale(.97);transition:transform .12s ease;}',
      '@media (prefers-reduced-motion: reduce){[data-swipe].kh-snap,[data-swipe].kh-out,',
      '[data-swipe].kh-collapse,[data-swipe].kh-pressed{transition:none;}}'
    ].join('');
    (document.head || document.documentElement).appendChild(s);
  }

  function suppressNextClick() {
    suppressUntil = Date.now() + 700;
  }

  function setupGlobals() {
    if (globalsReady) return;
    globalsReady = true;
    document.addEventListener('click', function (e) {
      if (suppressUntil && Date.now() < suppressUntil) {
        suppressUntil = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
      } else {
        suppressUntil = 0;
      }
    }, true);
    // A fresh touch means the pending (swallowed) click never came: don't eat the next real one.
    document.addEventListener('pointerdown', function () { suppressUntil = 0; }, true);
  }

  function rowFrom(target, root) {
    if (!target || !target.closest) return null;
    var el = target.closest('[data-swipe]');
    if (!el || !root.contains(el)) return null;
    return el;
  }

  function attach(root, opts) {
    if (!root || !root.addEventListener) return;
    if (attached) {
      if (attached.has(root)) return;
      attached.add(root);
    } else {
      if (root.__khGestures) return;
      root.__khGestures = true;
    }
    opts = opts || {};
    injectStyle();
    setupGlobals();

    var st = null; // active gesture state

    function clearLong() {
      if (st && st.timer) { clearTimeout(st.timer); st.timer = 0; }
    }

    function setX(el, x) {
      el.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : '';
    }

    function snapBack(el) {
      el.classList.remove('kh-armed');
      if (reducedMotion()) {
        setX(el, 0);
        el.classList.remove('kh-swiping');
        return;
      }
      el.classList.add('kh-snap');
      setX(el, 0);
      var done = false;
      var fin = function () {
        if (done) return;
        done = true;
        el.classList.remove('kh-snap', 'kh-swiping');
        el.removeEventListener('transitionend', fin);
      };
      el.addEventListener('transitionend', fin);
      setTimeout(fin, 300);
    }

    function removeRow(el) {
      var call = function () {
        if (typeof opts.onSwipeDelete === 'function') opts.onSwipeDelete(el);
      };
      if (reducedMotion()) { call(); return; }
      var w = el.offsetWidth || 400;
      el.classList.add('kh-out');
      setX(el, -w - 40);
      setTimeout(function () {
        var h = el.offsetHeight;
        el.classList.remove('kh-out', 'kh-swiping');
        el.style.height = h + 'px';
        el.style.boxSizing = 'border-box';
        el.classList.add('kh-collapse');
        void el.offsetHeight; // commit start height
        el.style.height = '0px';
        el.style.paddingTop = '0px';
        el.style.paddingBottom = '0px';
        el.style.marginTop = '0px';
        el.style.marginBottom = '0px';
        el.style.borderWidth = '0px';
        el.style.opacity = '0';
        setTimeout(call, 160);
      }, 185);
    }

    function onDown(e) {
      if (e.__khSeen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (st && !e.isPrimary) return; // second finger: ignore
      // A new first finger means the last touch ended even if its pointerup never reached us
      // (iPhone sends it to the row a long-press re-render removed): drop it, or gestures stay dead.
      if (st) { clearLong(); if (st.mode === 'swipe') snapBack(st.el); st = null; }
      var el = rowFrom(e.target, root);
      if (!el) return;
      e.__khSeen = true;
      st = {
        el: el, id: e.pointerId, x0: e.clientX, y0: e.clientY,
        mode: 'pending', dx: 0, samples: [{ x: e.clientX, t: e.timeStamp || Date.now() }],
        timer: 0, longFired: false
      };
      var mine = st;
      st.timer = setTimeout(function () {
        if (st !== mine || mine.mode !== 'pending') return;
        mine.timer = 0;
        mine.longFired = true;
        mine.mode = 'long';
        suppressNextClick();
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (_) { /* ignore */ } }
        if (!reducedMotion()) {
          el.classList.add('kh-pressed');
          setTimeout(function () { el.classList.remove('kh-pressed'); }, 220);
        }
        if (typeof opts.onLongPress === 'function') opts.onLongPress(el);
      }, LONG_MS);
    }

    function onMove(e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x0;
      var dy = e.clientY - st.y0;
      var t = e.timeStamp || Date.now();

      if (st.mode === 'pending') {
        if (Math.abs(dx) > LONG_SLOP || Math.abs(dy) > LONG_SLOP) clearLong();
        if (Math.abs(dx) > START_DX && Math.abs(dx) > Math.abs(dy) * 1.2) {
          st.mode = 'swipe';
          st.x0 = e.clientX - (dx > 0 ? START_DX : -START_DX); // no jump at start
          st.el.classList.add('kh-swiping');
          try { st.el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
          dx = e.clientX - st.x0;
        } else if (Math.abs(dy) > START_DX) {
          st.mode = 'scroll'; // vertical: leave it to the browser
          return;
        } else {
          return;
        }
      }
      if (st.mode !== 'swipe') return;
      if (e.cancelable) e.preventDefault();
      var x = dx < 0 ? dx : Math.min(Math.sqrt(dx) * 1.5, 14);
      st.dx = x;
      setX(st.el, x);
      var w = st.el.offsetWidth || 1;
      st.el.classList.toggle('kh-armed', -x > w * DELETE_FRACTION);
      st.samples.push({ x: e.clientX, t: t });
      if (st.samples.length > 5) st.samples.shift();
    }

    function finish(e, cancelled) {
      if (!st || e.pointerId !== st.id) return;
      var s = st;
      st = null;
      if (s.timer) clearTimeout(s.timer);
      if (s.mode === 'swipe') {
        suppressNextClick();
        try { s.el.releasePointerCapture(s.id); } catch (_) { /* ignore */ }
        var w = s.el.offsetWidth || 1;
        var v = 0;
        var a = s.samples[0];
        var b = s.samples[s.samples.length - 1];
        if (b.t - a.t > 0) v = (b.x - a.x) / (b.t - a.t);
        var far = -s.dx > w * DELETE_FRACTION;
        var flick = v < -FLICK_V && -s.dx > FLICK_MIN_DX;
        if (!cancelled && (far || flick)) removeRow(s.el);
        else snapBack(s.el);
      }
    }

    root.addEventListener('pointerdown', onDown, { passive: true });
    root.addEventListener('pointermove', onMove, { passive: false });
    root.addEventListener('pointerup', function (e) { finish(e, false); });
    root.addEventListener('pointercancel', function (e) { finish(e, true); });
    root.addEventListener('lostpointercapture', function (e) {
      // Only the row's own capture ending counts; a child losing its implicit touch
      // capture (moved to the row by setPointerCapture) must not end the swipe.
      if (st && st.mode === 'swipe' && e.pointerId === st.id && e.target === st.el) finish(e, false);
    });
    root.addEventListener('contextmenu', function (e) {
      if (rowFrom(e.target, root)) e.preventDefault();
    });
    // Stop native drag (mouse) of text/images inside rows from hijacking the swipe.
    root.addEventListener('dragstart', function (e) {
      if (rowFrom(e.target, root)) e.preventDefault();
    });
  }

  window.KharchaGestures = { attach: attach };
})();
