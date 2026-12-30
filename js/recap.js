/* Kharcha - monthly recap image (1080x1350 PNG). Exposes window.KharchaRecap.image(opts) -> Promise<Blob> */
(function () {
  'use strict';

  var W = 1080;
  var H = 1350;
  var PAD = 88;
  var ACCENT = '#E4572E'; // set per image from opts.accent
  var FONT = '-apple-system, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  var THEMES = {
    dark: {
      bg: '#17160F', card: '#211F19', text: '#F6F4EF', muted: '#9D988D', line: '#2D2B27',
      paper: '#F6F4EF', down: '#6FCF97', up: '#FF8A6B', glowA: 0.16
    },
    light: {
      bg: '#F6F4EF', card: '#FFFFFF', text: '#17160F', muted: '#7A766C', line: '#E6E2D8',
      paper: '#17160F', down: '#2F7D52', up: '#C8361C', glowA: 0.10
    }
  };

  function font(weight, size) {
    return weight + ' ' + size + 'px ' + FONT;
  }

  function str(v) {
    return v == null ? '' : String(v);
  }

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // Shrink the font until text fits maxW (returns the size used).
  function fitSize(ctx, text, weight, size, maxW, minSize) {
    var s = size;
    ctx.font = font(weight, s);
    while (s > minSize && ctx.measureText(text).width > maxW) {
      s -= 2;
      ctx.font = font(weight, s);
    }
    return s;
  }

  // Truncate with an ellipsis to fit maxW using the current ctx.font.
  function ellipsize(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var chars = Array.from(text);
    var lo = 0;
    var hi = chars.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(chars.slice(0, mid).join('').trimEnd() + '\u2026').width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return chars.slice(0, lo).join('').trimEnd() + '\u2026';
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  // App icon: a coin split into two half-discs with a small gap.
  function drawLogo(ctx, cx, cy, r, t) {
    var gap = r * 0.09;
    var shift = r * 0.1;
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(cx - gap, cy + shift, r, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = t.paper;
    ctx.beginPath();
    ctx.arc(cx + gap, cy - shift, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, o, t) {
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    // Background + soft accent glow in the top-right corner.
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W - 40, 40, 0, W - 40, 40, 620);
    g.addColorStop(0, rgba(ACCENT, t.glowA));
    g.addColorStop(1, rgba(ACCENT, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var innerW = W - PAD * 2;

    // Header: logo + wordmark, and the month pill on the right.
    drawLogo(ctx, PAD + 30, 110, 28, t);
    ctx.fillStyle = t.text;
    ctx.font = font(800, 42);
    ctx.fillText('Kharcha', PAD + 78, 125);

    // Recap label.
    var y = 222;
    ctx.fillStyle = ACCENT;
    ctx.font = font(700, 30);
    var label = (str(o.month) ? str(o.month) + ' recap' : 'Monthly recap').toUpperCase();
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText(ellipsize(ctx, label, innerW), PAD, y);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';

    ctx.fillStyle = t.muted;
    ctx.font = font(500, 32);
    ctx.fillText('You spent', PAD, y + 58);

    // Huge total.
    var total = str(o.total) || '\u20B90';
    var ts = fitSize(ctx, total, 800, 176, innerW, 80);
    ctx.fillStyle = t.text;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '-4px';
    ctx.fillText(total, PAD - 4, y + 58 + 16 + ts * 0.78);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
    y = y + 58 + 16 + ts * 0.78;

    // Compare line.
    var compare = str(o.compare);
    if (compare) {
      y += 72;
      var col = t.muted;
      if (compare.indexOf('\u2193') !== -1) col = t.down;
      else if (compare.indexOf('\u2191') !== -1) col = t.up;
      ctx.fillStyle = col;
      ctx.font = font(600, 34);
      ctx.fillText(ellipsize(ctx, compare, innerW), PAD, y);
    }

    // Stats cards.
    var stats = (o.stats || []).slice(0, 3);
    y += 48;
    if (stats.length) {
      var gapC = 20;
      var cardH = 136;
      var cw = (innerW - gapC * (stats.length - 1)) / stats.length;
      stats.forEach(function (s, i) {
        var x = PAD + i * (cw + gapC);
        ctx.fillStyle = t.card;
        roundRect(ctx, x, y, cw, cardH, 28);
        ctx.fill();
        ctx.strokeStyle = t.line;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = t.muted;
        ctx.font = font(500, 26);
        ctx.fillText(ellipsize(ctx, str(s.label), cw - 56), x + 28, y + 52);
        ctx.fillStyle = t.text;
        var v = str(s.value);
        var vs = fitSize(ctx, v, 750, 42, cw - 56, 26);
        ctx.font = font(750, vs);
        ctx.fillText(ellipsize(ctx, v, cw - 56), x + 28, y + 104);
      });
      y += cardH;
    }

    // Where it went.
    y += 82;
    ctx.fillStyle = t.text;
    ctx.font = font(750, 36);
    ctx.fillText('Where it went', PAD, y);
    y += 24;
    ctx.fillStyle = t.line;
    ctx.fillRect(PAD, y, innerW, 2);

    var cats = (o.cats || []).slice(0, 4);
    var footerY = H - 78;
    if (!cats.length) {
      ctx.fillStyle = t.muted;
      ctx.font = font(500, 34);
      ctx.textAlign = 'center';
      var mid = y + (footerY - 44 - y) / 2;
      ctx.font = '64px ' + EMOJI_FONT;
      ctx.fillText('\uD83C\uDF31', W / 2, mid - 10);
      ctx.font = font(500, 34);
      ctx.fillText('No spending logged this month', W / 2, mid + 56);
      ctx.textAlign = 'left';
    } else {
      y += 14;
      // Last row's content (text + bar) spans ~86px; keep it clear of the footer rule.
      var room = (footerY - 44 - 40) - y - 86;
      var rowH = cats.length > 1 ? Math.min(124, room / (cats.length - 1)) : 0;
      cats.forEach(function (c) {
        var base = y + 50;
        ctx.font = '40px ' + EMOJI_FONT;
        ctx.fillStyle = t.text;
        ctx.fillText(str(c.emoji), PAD, base);

        var amt = str(c.amount);
        ctx.font = font(700, 36);
        var amtW = ctx.measureText(amt).width;
        ctx.textAlign = 'right';
        ctx.fillText(amt, PAD + innerW, base);
        ctx.textAlign = 'left';

        var pct = Math.max(0, Math.min(100, Number(c.pct) || 0));
        var pctTxt = Math.round(pct) + '%';
        ctx.font = font(500, 28);
        var pctW = ctx.measureText(pctTxt).width;

        var nameX = PAD + 64;
        var nameMax = innerW - 64 - amtW - pctW - 56;
        ctx.font = font(600, 36);
        var name = ellipsize(ctx, str(c.name), nameMax);
        ctx.fillText(name, nameX, base);
        var nw = ctx.measureText(name).width;
        ctx.fillStyle = t.muted;
        ctx.font = font(500, 28);
        ctx.fillText(pctTxt, nameX + nw + 16, base);

        // Bar.
        var by = base + 22;
        var bh = 14;
        var bw = innerW - 64;
        ctx.fillStyle = t.line;
        roundRect(ctx, nameX, by, bw, bh, bh / 2);
        ctx.fill();
        if (pct > 0) {
          ctx.fillStyle = ACCENT;
          roundRect(ctx, nameX, by, Math.max(bh, bw * pct / 100), bh, bh / 2);
          ctx.fill();
        }
        y += rowH;
      });
    }

    // Footer.
    ctx.fillStyle = t.line;
    ctx.fillRect(PAD, footerY - 44, innerW, 2);
    drawLogo(ctx, PAD + 14, footerY - 10, 13, t);
    ctx.fillStyle = t.muted;
    ctx.font = font(500, 28);
    ctx.fillText('Made with Kharcha', PAD + 42, footerY);
  }

  function dataURLToBlob(url) {
    var parts = url.split(',');
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: 'image/png' });
  }

  function toBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (b) {
          if (b) resolve(b);
          else {
            try { resolve(dataURLToBlob(canvas.toDataURL('image/png'))); } catch (e) { reject(e); }
          }
        }, 'image/png');
      } else {
        try { resolve(dataURLToBlob(canvas.toDataURL('image/png'))); } catch (e) { reject(e); }
      }
    });
  }

  function image(opts) {
    var o = opts || {};
    var t = THEMES[o.theme === 'light' ? 'light' : 'dark'];
    ACCENT = /^#[0-9a-f]{6}$/i.test(str(o.accent)) ? o.accent : '#E4572E';
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      var canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');
      draw(ctx, o, t);
      return toBlob(canvas);
    });
  }

  window.KharchaRecap = { image: image };
})();
