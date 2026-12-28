/* ============================================================
   MOCHI CAT MERGE — procedural pastel mochi theme packs
   bunny(토끼·햄스터) / bear(곰·판다) / fox(여우·펭귄) / dino(아기 공룡·용) / sweet(스위츠 디저트)
   11 evolution steps each · drawn once onto offscreen canvases (60fps, instant switching)
   © DAONSOFT
   ============================================================ */
(function () {
  'use strict';

  var SIZE = 320;
  var TAU = Math.PI * 2;

  /* ---------------- palettes ---------------- */
  var PAL = {
    bunny:   { base: '#ffe2ec', hi: '#fff8fc', lo: '#f4aac8', deep: '#d97aa4', inner: '#ff9ec0', belly: '#fff6fa', blush: '#ff8db4', line: 'rgba(150,72,110,.24)' },
    hamster: { base: '#ffe4bd', hi: '#fff9ec', lo: '#f0b375', deep: '#c98648', inner: '#ffaeb8', belly: '#fffaf0', blush: '#ff978c', line: 'rgba(140,86,40,.24)' },
    bear:    { base: '#e9b47a', hi: '#ffe4bf', lo: '#c7864e', deep: '#99602f', inner: '#ffd0a2', belly: '#fff0d8', blush: '#ff9a86', line: 'rgba(110,62,26,.28)' },
    panda:   { base: '#fffaf2', hi: '#ffffff', lo: '#ded2c8', deep: '#9c8e84', inner: '#5a4f56', belly: '#ffffff', blush: '#ffa3ba', line: 'rgba(120,96,80,.22)', dark: '#3d363c' },
    fox:     { base: '#ffb168', hi: '#ffe4bc', lo: '#f0873a', deep: '#bd5a1a', inner: '#ffe8d2', belly: '#fff5e6', blush: '#ff897c', line: 'rgba(150,70,20,.26)' },
    penguin: { base: '#a6d4f4', hi: '#e8f8ff', lo: '#6ba6d5', deep: '#39709f', inner: '#d8eeff', belly: '#ffffff', blush: '#ffa0c2', line: 'rgba(40,84,124,.24)' },
    dino:    { base: '#a4eac0', hi: '#e6fff1', lo: '#5ec592', deep: '#2a9165', inner: '#d8ffe8', belly: '#f4ffe9', blush: '#ff9cae', line: 'rgba(34,100,70,.26)', spike: '#ffd166', spikeLo: '#f0a93a' },
    dragon:  { base: '#c7b6ff', hi: '#f1ebff', lo: '#8d75e6', deep: '#5a43b4', inner: '#e8deff', belly: '#f7f1ff', blush: '#ffa0d0', line: 'rgba(70,50,140,.26)', spike: '#ffe07a', spikeLo: '#e3a93a' },
    sweet:   { base: '#fff0f4', hi: '#ffffff', lo: '#ffc4d7', deep: '#e585a6', inner: '#ffb6cf', belly: '#fffaf7', blush: '#ff8cb2', line: 'rgba(160,90,110,.22)' }
  };

  /* ---------------- small helpers ---------------- */
  function ellipse(g, x, y, rx, ry, rot) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  }
  function radial(g, x, y, r0, r1, stops) {
    var gr = g.createRadialGradient(x, y, r0, x, y, r1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  function linear(g, x0, y0, x1, y1, stops) {
    var gr = g.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  /* soft squishy blob — radial pastel gradient + bottom inner shade + gentle rim */
  function blob(g, cx, cy, rx, ry, pal, opts) {
    opts = opts || {};
    g.save();
    ellipse(g, cx, cy, rx, ry, opts.rot || 0);
    g.fillStyle = radial(g, cx - rx * 0.36, cy - ry * 0.42, rx * 0.08, rx * 1.22, [
      [0, opts.hi || pal.hi], [0.46, opts.base || pal.base], [1, opts.lo || pal.lo]
    ]);
    g.fill();
    g.save();
    ellipse(g, cx, cy, rx, ry, opts.rot || 0);
    g.clip();
    // warm bottom shade for plush volume
    g.fillStyle = linear(g, 0, cy - ry * 0.25, 0, cy + ry, [
      [0, 'rgba(70,30,20,0)'], [0.62, 'rgba(70,30,20,0.06)'], [1, opts.shade == null ? 'rgba(70,30,20,0.24)' : opts.shade]
    ]);
    g.fillRect(cx - rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 + 8);
    // cool rim light bottom-right (jelly glow)
    g.strokeStyle = 'rgba(255,255,255,0.38)';
    g.lineWidth = Math.max(2.2, rx * 0.055);
    g.beginPath();
    g.ellipse(cx, cy, rx - g.lineWidth * 0.55, ry - g.lineWidth * 0.55, opts.rot || 0, Math.PI * 0.08, Math.PI * 0.46);
    g.stroke();
    g.restore();
    // soft silhouette line
    ellipse(g, cx, cy, rx, ry, opts.rot || 0);
    g.strokeStyle = pal.line;
    g.lineWidth = 2.4;
    g.stroke();
    g.restore();
  }
  function gloss(g, x, y, rx, ry, rot, a) {
    g.save();
    g.translate(x, y); g.rotate(rot || 0);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    gr.addColorStop(0, 'rgba(255,255,255,' + (a == null ? 0.85 : a) + ')');
    gr.addColorStop(0.55, 'rgba(255,255,255,' + ((a == null ? 0.85 : a) * 0.45) + ')');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    ellipse(g, 0, 0, rx, ry, 0);
    g.fill();
    g.restore();
  }
  function dotGloss(g, x, y, r, a) {
    g.save();
    g.fillStyle = 'rgba(255,255,255,' + (a == null ? 0.92 : a) + ')';
    ellipse(g, x, y, r, r * 0.82, -0.5); g.fill();
    g.restore();
  }
  function blush(g, x, y, rx, ry, col, a) {
    g.save();
    g.translate(x, y); g.scale(1, ry / rx);
    g.fillStyle = radial(g, 0, 0, 0, rx, [
      [0, hexA(col, a == null ? 0.62 : a)], [0.55, hexA(col, (a == null ? 0.62 : a) * 0.55)], [1, hexA(col, 0)]
    ]);
    g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  }
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), gg = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + gg + ',' + b + ',' + a + ')';
  }
  function star4(g, x, y, r, col, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    g.fillStyle = col;
    g.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, rr = i % 2 === 0 ? r : r * 0.32;
      var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill(); g.restore();
  }

  /* ---------------- face ---------------- */
  function drawEyes(g, level, pal, opt) {
    opt = opt || {};
    var y = opt.y || 132, gap = opt.gap || 40, sc = opt.sc || 1;
    var xs = [160 - gap, 160 + gap];
    for (var i = 0; i < 2; i++) {
      var ex = xs[i];
      if (opt.closed || level === 1) {
        // happy closed arc ˘ ˘
        g.save();
        g.strokeStyle = opt.eyeCol || '#5a3324';
        g.lineWidth = 6.2 * sc; g.lineCap = 'round';
        g.beginPath();
        g.arc(ex, y + 5 * sc, 15 * sc, Math.PI * 1.13, Math.PI * 1.87);
        g.stroke();
        g.restore();
      } else {
        var es = (1 + Math.min(0.14, (level - 1) * 0.012)) * sc;
        g.save();
        ellipse(g, ex, y, 15.5 * es, 18.5 * es, 0);
        g.fillStyle = radial(g, ex - 4 * es, y - 6 * es, 1, 22 * es, [
          [0, opt.eyeHi || '#6a4430'], [0.55, opt.eyeMid || '#3f271a'], [1, '#24140d']
        ]);
        g.fill();
        // big sparkle highlight
        g.fillStyle = 'rgba(255,255,255,0.96)';
        ellipse(g, ex - 5.2 * es, y - 6.4 * es, 5.6 * es, 6.4 * es, -0.35); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.82)';
        ellipse(g, ex + 5.4 * es, y + 6.2 * es, 2.6 * es, 2.9 * es, 0); g.fill();
        if (level >= 8) star4(g, ex + 4.6 * es, y - 7.4 * es, 3.6 * es, 'rgba(255,246,200,0.95)', 0.2);
        g.restore();
      }
    }
  }
  function drawNoseMouth(g, level, pal, opt) {
    opt = opt || {};
    var y = opt.y || 156, col = opt.col || '#5a3324';
    // nose
    g.save();
    g.fillStyle = opt.noseCol || (opt.pinkNose ? '#ff7aa2' : '#5a3324');
    g.beginPath();
    g.moveTo(160 - 7.5, y - 2);
    g.quadraticCurveTo(160, y - 7.5, 160 + 7.5, y - 2);
    g.quadraticCurveTo(160 + 3.5, y + 5.5, 160, y + 5.5);
    g.quadraticCurveTo(160 - 3.5, y + 5.5, 160 - 7.5, y - 2);
    g.closePath(); g.fill();
    g.restore();
    // ω mouth
    g.save();
    g.strokeStyle = col; g.lineWidth = 4.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(160, y + 5);
    g.quadraticCurveTo(160 - 1.5, y + 14, 160 - 12, y + 12);
    g.quadraticCurveTo(160 - 19, y + 9, 160 - 14, y + 3);
    g.moveTo(160, y + 5);
    g.quadraticCurveTo(160 + 1.5, y + 14, 160 + 12, y + 12);
    g.quadraticCurveTo(160 + 19, y + 9, 160 + 14, y + 3);
    g.stroke();
    // happy open mouth from Lv4 (tiny)
    if (opt.openMouth) {
      g.fillStyle = '#ff8fa8';
      g.beginPath();
      g.moveTo(160 - 8, y + 13);
      g.quadraticCurveTo(160, y + 27, 160 + 8, y + 13);
      g.quadraticCurveTo(160, y + 17, 160 - 8, y + 13);
      g.closePath(); g.fill();
    }
    g.restore();
  }

  /* ---------------- shared mochi body ---------------- */
  function drawBaseBody(g, sp, pal, level) {
    // tail (behind body)
    if (sp === 'bunny') {
      blob(g, 250, 262, 26, 24, pal, { hi: '#ffffff', base: '#fff5f9', lo: pal.lo, shade: 'rgba(120,60,90,.16)' });
    } else if (sp === 'hamster' || sp === 'bear' || sp === 'panda') {
      blob(g, 246, 268, 19, 17, pal, { base: sp === 'panda' ? pal.base : pal.base, lo: pal.lo });
    } else if (sp === 'fox' || sp === 'dino' || sp === 'dragon') {
      // big fluffy tail sweeping right
      g.save();
      g.translate(238, 238);
      g.rotate(0.42);
      var tg = radial(g, -12, -20, 4, 78, [[0, pal.hi], [0.5, pal.base], [1, pal.lo]]);
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(-16, 22);
      g.bezierCurveTo(-44, 30, -44, -12, -18, -26);
      g.bezierCurveTo(14, -46, 52, -30, 54, -4);
      g.bezierCurveTo(56, 26, 20, 46, -16, 22);
      g.closePath(); g.fill();
      g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
      // white / pale tip
      g.save();
      g.beginPath();
      g.moveTo(-16, 22);
      g.bezierCurveTo(-44, 30, -44, -12, -18, -26);
      g.bezierCurveTo(14, -46, 52, -30, 54, -4);
      g.bezierCurveTo(56, 26, 20, 46, -16, 22);
      g.closePath(); g.clip();
      g.fillStyle = sp === 'dragon' ? 'rgba(255,255,255,0.35)' : 'rgba(255,250,242,0.92)';
      g.beginPath(); g.ellipse(34, 0, 38, 34, 0, 0, TAU); g.fill();
      g.restore();
      if (sp === 'dino' || sp === 'dragon') {
        // tail spikes
        for (var ti = 0; ti < 3; ti++) {
          var sx = -26 + ti * 20, sy = -24 - ti * 6;
          g.fillStyle = linear(g, sx, sy - 14, sx, sy + 6, [[0, pal.spike], [1, pal.spikeLo]]);
          g.beginPath();
          g.moveTo(sx - 8, sy + 6); g.quadraticCurveTo(sx, sy - 20, sx + 9, sy + 4); g.closePath(); g.fill();
        }
      }
      g.restore();
    } else if (sp === 'sweet') {
      blob(g, 244, 268, 20, 18, pal, { hi: '#ffffff', base: '#fff3f7', lo: pal.lo });
    } else if (sp === 'penguin') {
      // little tail nub
      blob(g, 236, 278, 16, 12, pal, {});
    }

    // body
    blob(g, 160, 228, 88, 76, pal, sp === 'penguin' ? { base: pal.lo } : {});
    // belly patch
    if (sp === 'penguin') {
      blob(g, 160, 248, 62, 58, pal, { hi: '#ffffff', base: '#ffffff', lo: '#e6f0fa', shade: 'rgba(60,90,120,.12)', line: 'rgba(60,90,120,.12)' });
    } else if (sp === 'panda') {
      // panda belly stays white; black band around arms below
      blob(g, 160, 250, 60, 52, pal, { hi: '#ffffff', base: '#ffffff', lo: '#efe6da', shade: 'rgba(80,60,50,.12)' });
    } else {
      blob(g, 160, 248, 56, 50, pal, { hi: pal.belly, base: pal.belly, lo: pal.belly, shade: 'rgba(90,50,30,.14)', line: 'rgba(120,80,50,.10)' });
    }
    // feet
    if (sp === 'penguin') {
      // orange feet
      blob(g, 122, 296, 30, 17, { hi: '#ffd27a', base: '#ffa93a', lo: '#e07a1a', line: 'rgba(140,70,10,.3)' }, {});
      blob(g, 198, 296, 30, 17, { hi: '#ffd27a', base: '#ffa93a', lo: '#e07a1a', line: 'rgba(140,70,10,.3)' }, {});
    } else {
      blob(g, 118, 296, 30, 19, pal, {});
      blob(g, 202, 296, 30, 19, pal, {});
    }
    // arms / flippers
    if (sp === 'penguin') {
      blob(g, 72, 216, 24, 42, pal, { rot: 0.42, base: pal.lo, hi: pal.base, lo: pal.deep });
      blob(g, 248, 216, 24, 42, pal, { rot: -0.42, base: pal.lo, hi: pal.base, lo: pal.deep });
    } else if (sp === 'dino' || sp === 'dragon' || sp === 'sweet') {
      // tiny stub arms
      blob(g, 88, 232, 20, 26, pal, { rot: 0.35 });
      blob(g, 232, 232, 20, 26, pal, { rot: -0.35 });
    } else {
      blob(g, 80, 226, 24, 33, pal, { rot: 0.38 });
      blob(g, 240, 226, 24, 33, pal, { rot: -0.38 });
    }
  }

  /* ---------------- species: ears / head back ---------------- */
  function drawEarsBack(g, sp, pal, level) {
    if (sp === 'bunny') {
      // long ears — the bunny species is drawn at 0.88 scale (bottom-anchored), so ears reach up to
      // canvas y≈6 and grow gradually with level while the base tucks behind the head.
      var len = 58 + Math.min(18, (level - 1) * 1.9);
      for (var s = -1; s <= 1; s += 2) {
        g.save();
        g.translate(160 + s * 50, -36 + len);
        g.rotate(s * 0.27);
        blob(g, 0, 0, 22, len, pal, {});
        // inner ear
        g.save();
        g.translate(s * 1.2, 2);
        g.fillStyle = linear(g, 0, -len * 0.7, 0, len * 0.8, [[0, '#ffd0de'], [0.5, pal.inner], [1, '#ff8fb3']]);
        g.beginPath(); g.ellipse(0, 0, 11.5, len * 0.72, 0, 0, TAU); g.fill();
        g.restore();
        gloss(g, -7, -len * 0.5, 8, len * 0.3, 0.1, 0.55);
        g.restore();
      }
    } else if (sp === 'hamster') {
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        blob(g, 160 + s2 * 64, 56, 27, 27, pal, {});
        g.fillStyle = radial(g, 160 + s2 * 64 - 4, 58, 2, 18, [[0, '#ffd6dc'], [1, pal.inner]]);
        ellipse(g, 160 + s2 * 64, 58, 15, 15, 0); g.fill();
      }
    } else if (sp === 'bear' || sp === 'panda') {
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        if (sp === 'panda') {
          blob(g, 160 + s3 * 66, 54, 31, 31, pal, { hi: '#5a5258', base: pal.dark, lo: '#241e23', shade: 'rgba(0,0,0,.2)', line: 'rgba(30,20,25,.4)' });
        } else {
          blob(g, 160 + s3 * 66, 54, 31, 31, pal, {});
          g.fillStyle = radial(g, 160 + s3 * 66 - 4, 56, 2, 20, [[0, '#ffd9b0'], [1, pal.inner]]);
          ellipse(g, 160 + s3 * 66, 56, 17, 17, 0); g.fill();
        }
      }
    } else if (sp === 'fox') {
      for (var s4 = -1; s4 <= 1; s4 += 2) {
        g.save();
        g.translate(160, 60);
        g.scale(s4, 1);
        g.beginPath();
        g.moveTo(-30, 30);
        g.quadraticCurveTo(-52, -12, -76, -58);
        g.quadraticCurveTo(-30, -52, 14, -22);
        g.quadraticCurveTo(32, 2, 28, 28);
        g.closePath();
        g.fillStyle = radial(g, -16, -18, 4, 78, [[0, pal.hi], [0.5, pal.base], [1, pal.lo]]);
        g.fill();
        g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
        // inner ear
        g.beginPath();
        g.moveTo(-22, 14);
        g.quadraticCurveTo(-40, -14, -58, -40);
        g.quadraticCurveTo(-28, -34, 2, -12);
        g.closePath();
        g.fillStyle = linear(g, 0, -40, 0, 20, [[0, '#fff1e4'], [1, '#ffc9a8']]);
        g.fill();
        g.restore();
      }
    } else if (sp === 'penguin') {
      // little feather tufts on top
      g.save();
      g.fillStyle = pal.base;
      for (var k = -1; k <= 1; k++) {
        g.beginPath();
        g.ellipse(160 + k * 10, 26 - (k === 0 ? 6 : 2), 7, 14, k * 0.35, 0, TAU);
        g.fill();
      }
      g.restore();
    } else if (sp === 'dino') {
      // top head spikes (behind head silhouette)
      var cols = [[132, 30, 20], [160, 26, 24], [188, 30, 20]];
      for (var d = 0; d < cols.length; d++) {
        var sx = cols[d][0], sy = cols[d][1], h = cols[d][2];
        g.fillStyle = linear(g, sx, sy - h, sx, sy + 10, [[0, pal.spike], [1, pal.spikeLo]]);
        g.beginPath();
        g.moveTo(sx - 15, sy + 10);
        g.quadraticCurveTo(sx - 3, sy - h - 8, sx, sy - h);
        g.quadraticCurveTo(sx + 3, sy - h - 8, sx + 15, sy + 10);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(140,90,20,.28)'; g.lineWidth = 2; g.stroke();
      }
    } else if (sp === 'dragon') {
      // curved little horns
      for (var s5 = -1; s5 <= 1; s5 += 2) {
        g.save();
        g.translate(160 + s5 * 42, 46);
        g.rotate(s5 * 0.38);
        g.beginPath();
        g.moveTo(-12, 14);
        g.quadraticCurveTo(-14, -22, 2, -44);
        g.quadraticCurveTo(16, -20, 12, 14);
        g.closePath();
        g.fillStyle = linear(g, 0, -44, 0, 14, [[0, '#fff2c0'], [0.55, pal.spike], [1, pal.spikeLo]]);
        g.fill();
        g.strokeStyle = 'rgba(140,90,20,.32)'; g.lineWidth = 2; g.stroke();
        g.restore();
      }
      // tiny dorsal ridge peeking behind head
      for (var r = 0; r < 3; r++) {
        var rx = 160 + (r - 1) * 28, ry = 34 - (r === 1 ? 6 : 0);
        g.fillStyle = pal.spike;
        g.beginPath();
        g.moveTo(rx - 10, ry + 10); g.quadraticCurveTo(rx, ry - 16, rx + 10, ry + 10); g.closePath(); g.fill();
      }
    } else if (sp === 'sweet') {
      // small round sweet ears
      for (var s6 = -1; s6 <= 1; s6 += 2) {
        blob(g, 160 + s6 * 66, 58, 25, 25, pal, {});
        g.fillStyle = radial(g, 160 + s6 * 66 - 4, 60, 2, 16, [[0, '#ffd6e4'], [1, pal.inner]]);
        ellipse(g, 160 + s6 * 66, 60, 13, 13, 0); g.fill();
      }
    }
  }

  /* ---------------- head + species face ---------------- */
  function drawHead(g, sp, pal, level) {
    if (sp === 'panda') {
      // panda head is white, ears dark already drawn
      blob(g, 160, 124, 102, 94, pal, {});
    } else if (sp === 'penguin') {
      blob(g, 160, 124, 100, 94, pal, { base: pal.lo, lo: pal.deep });
    } else {
      blob(g, 160, 124, 102, 94, pal, {});
    }
    gloss(g, 108, 74, 46, 26, -0.5, 0.72);
    dotGloss(g, 92, 96, 7, 0.85);

    // species facial masks / patches
    if (sp === 'panda') {
      for (var s = -1; s <= 1; s += 2) {
        g.save();
        g.translate(160 + s * 42, 136);
        g.rotate(s * -0.38);
        g.fillStyle = radial(g, 0, -4, 2, 36, [[0, '#4d454c'], [1, pal.dark]]);
        ellipse(g, 0, 0, 25, 31, 0); g.fill();
        g.restore();
      }
      // muzzle
      blob(g, 160, 164, 30, 23, pal, { hi: '#ffffff', base: '#fffaf2', lo: '#efe4d8', shade: 'rgba(80,60,50,.10)', line: 'rgba(120,96,80,.16)' });
    } else if (sp === 'hamster') {
      // chubby cheek pouches
      blush(g, 160 - 66, 156, 34, 25, pal.base, 0.92);
      blush(g, 160 + 66, 156, 34, 25, pal.base, 0.92);
      blush(g, 160 - 66, 158, 26, 18, pal.blush, 0.55);
      blush(g, 160 + 66, 158, 26, 18, pal.blush, 0.55);
      // little cream belly around mouth
      blob(g, 160, 164, 30, 22, pal, { hi: '#ffffff', base: pal.belly, lo: '#fff0da', shade: 'rgba(120,70,30,.08)', line: 'rgba(140,90,40,.12)' });
    } else if (sp === 'bear') {
      blob(g, 160, 164, 34, 26, pal, { hi: '#fff3dd', base: pal.belly, lo: '#ffe0ba', shade: 'rgba(90,50,20,.10)', line: 'rgba(120,70,30,.16)' });
    } else if (sp === 'fox') {
      // white muzzle / cheek tufts (two overlapping puffs)
      blob(g, 132, 162, 30, 25, pal, { hi: '#ffffff', base: '#fffcf6', lo: '#ffe9d6', shade: 'rgba(120,60,20,.08)', line: 'rgba(150,90,40,.14)' });
      blob(g, 188, 162, 30, 25, pal, { hi: '#ffffff', base: '#fffcf6', lo: '#ffe9d6', shade: 'rgba(120,60,20,.08)', line: 'rgba(150,90,40,.14)' });
      blob(g, 160, 158, 24, 20, pal, { hi: '#ffffff', base: '#fffdf9', lo: '#fff0e2', shade: 'rgba(120,60,20,.06)', line: 'rgba(150,90,40,.10)' });
    } else if (sp === 'penguin') {
      // big white face mask
      g.save();
      g.beginPath();
      g.moveTo(160, 70);
      g.bezierCurveTo(206, 66, 232, 108, 226, 150);
      g.bezierCurveTo(222, 204, 190, 216, 160, 216);
      g.bezierCurveTo(130, 216, 98, 204, 94, 150);
      g.bezierCurveTo(88, 108, 114, 66, 160, 70);
      g.closePath();
      g.fillStyle = radial(g, 140, 100, 10, 150, [[0, '#ffffff'], [0.7, '#fbfdff'], [1, '#dcebf7']]);
      g.fill();
      g.strokeStyle = 'rgba(60,100,140,.16)'; g.lineWidth = 2; g.stroke();
      g.restore();
    } else if (sp === 'dino' || sp === 'dragon') {
      // snout
      blob(g, 160, 166, 40, 27, pal, { hi: '#ffffff', base: pal.belly, lo: sp === 'dino' ? '#d6f5c8' : '#e3d6ff', shade: 'rgba(60,40,80,.08)', line: 'rgba(60,80,70,.16)' });
      // nostrils
      g.fillStyle = 'rgba(70,50,60,.55)';
      ellipse(g, 148, 156, 4, 3, 0); g.fill();
      ellipse(g, 172, 156, 4, 3, 0); g.fill();
      // tiny fang
      g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(170, 178); g.lineTo(175, 188); g.lineTo(180, 178); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(80,60,70,.25)'; g.lineWidth = 1.4; g.stroke();
    } else if (sp === 'sweet') {
      // rosy cheeks only, plus tiny cream around mouth
      blob(g, 160, 166, 24, 17, pal, { hi: '#ffffff', base: '#fffafc', lo: '#ffe9f0', shade: 'rgba(140,80,100,.05)', line: 'rgba(160,100,120,.10)' });
    }
  }

  /* ---------------- crowns & accessories ---------------- */
  function drawBow(g, x, y, s, col1, col2, rot) {
    g.save();
    g.translate(x, y); g.rotate(rot || 0); g.scale(s / 18, s / 18);
    g.fillStyle = linear(g, -20, -12, 20, 12, [[0, col1], [1, col2]]);
    g.strokeStyle = 'rgba(120,50,70,.35)'; g.lineWidth = 2.2;
    // left wing
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-14, -18, -32, -16, -30, 0); g.bezierCurveTo(-32, 16, -14, 18, 0, 0); g.closePath(); g.fill(); g.stroke();
    // right wing
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(14, -18, 32, -16, 30, 0); g.bezierCurveTo(32, 16, 14, 18, 0, 0); g.closePath(); g.fill(); g.stroke();
    // knot
    g.fillStyle = radial(g, -3, -4, 1, 12, [[0, '#ffffff'], [0.5, col1], [1, col2]]);
    g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }
  function drawCrown(g, x, y, s, grand) {
    g.save();
    g.translate(x, y); g.scale(s / 40, s / 40);
    var gold = linear(g, 0, -30, 0, 22, [[0, '#fff3b0'], [0.45, '#ffd24a'], [1, '#d98d1c']]);
    g.fillStyle = gold;
    g.strokeStyle = 'rgba(130,75,10,.55)'; g.lineWidth = 2.4;
    g.beginPath();
    if (grand) {
      g.moveTo(-40, 18); g.lineTo(-46, -22); g.lineTo(-24, -2); g.lineTo(-18, -36); g.lineTo(0, -12);
      g.lineTo(18, -36); g.lineTo(24, -2); g.lineTo(46, -22); g.lineTo(40, 18);
    } else {
      g.moveTo(-32, 16); g.lineTo(-36, -16); g.lineTo(-16, 0); g.lineTo(0, -26); g.lineTo(16, 0); g.lineTo(36, -16); g.lineTo(32, 16);
    }
    g.closePath(); g.fill(); g.stroke();
    // band
    g.fillStyle = linear(g, 0, 6, 0, 20, [[0, '#ffe27a'], [1, '#c47a12']]);
    g.beginPath(); g.roundRect ? g.roundRect(-34, 6, 68, 13, 6) : g.rect(-34, 6, 68, 13); g.fill(); g.stroke();
    // jewels
    var js = [[-20, 12, '#ff6d9b'], [0, 12, '#7fd4ff'], [20, 12, '#ff6d9b']];
    if (grand) js.push([0, -2, '#b48cff']);
    for (var i = 0; i < js.length; i++) {
      g.fillStyle = radial(g, js[i][0] - 2, js[i][1] - 2, 0.5, 6, [[0, '#ffffff'], [0.5, js[i][2]], [1, '#a03060']]);
      g.beginPath(); g.arc(js[i][0], js[i][1], 4.4, 0, TAU); g.fill();
    }
    // top pearls
    g.fillStyle = '#fff6cf';
    var tips = grand ? [[-46, -22], [-18, -36], [18, -36], [46, -22]] : [[-36, -16], [0, -26], [36, -16]];
    for (var k = 0; k < tips.length; k++) { g.beginPath(); g.arc(tips[k][0], tips[k][1], 5, 0, TAU); g.fill(); g.stroke(); }
    g.restore();
  }
  function drawHalo(g, y) {
    g.save();
    g.strokeStyle = linear(g, 90, 0, 230, 0, [[0, '#fff3a8'], [0.5, '#ffe27a'], [1, '#ffd04a']]);
    g.lineWidth = 11;
    g.shadowColor = 'rgba(255,220,110,0.9)'; g.shadowBlur = 16;
    g.beginPath(); g.ellipse(160, y, 62, 13, 0, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3.5; g.shadowBlur = 0;
    g.beginPath(); g.ellipse(160, y, 62, 13, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.restore();
  }
  function drawWings(g, pal) {
    for (var s = -1; s <= 1; s += 2) {
      g.save();
      g.translate(160 + s * 74, 192);
      g.scale(s, 1);
      g.rotate(-0.15);
      g.beginPath();
      g.moveTo(0, 8);
      g.bezierCurveTo(-42, -38, -82, -30, -78, -6);
      g.bezierCurveTo(-104, -8, -104, 18, -78, 22);
      g.bezierCurveTo(-92, 40, -58, 50, -34, 34);
      g.bezierCurveTo(-20, 48, -4, 34, 0, 8);
      g.closePath();
      g.fillStyle = radial(g, -30, 0, 4, 86, [[0, '#ffffff'], [0.6, 'rgba(255,255,255,0.92)'], [1, hexA(pal.lo, 0.9)]]);
      g.fill();
      g.strokeStyle = 'rgba(255,220,150,0.85)'; g.lineWidth = 3; g.stroke();
      g.restore();
    }
  }
  function drawCollar(g, pal, level) {
    // ribbon band + bell at chest
    g.save();
    g.strokeStyle = level >= 10 ? linear(g, 100, 0, 220, 0, [[0, '#ffe9a0'], [0.5, '#ff9cc0'], [1, '#ffd76a']]) : '#ff7fa8';
    g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.arc(160, 206, 62, Math.PI * 0.18, Math.PI * 0.82); g.stroke();
    g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(130,80,20,.45)'; g.lineWidth = 2;
    g.fillStyle = radial(g, 156, 218, 1, 14, [[0, '#fff6c8'], [0.5, '#ffd24a'], [1, '#c9871a']]);
    g.beginPath(); g.arc(160, 226, 10, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }
  function drawSparkles(g, level) {
    var pts = [[42, 62, 11], [278, 88, 9], [56, 232, 8], [268, 210, 10], [34, 150, 7], [286, 156, 8], [212, 30, 8], [70, 30, 7]];
    var n = level >= 11 ? pts.length : (level >= 10 ? 6 : 4);
    for (var i = 0; i < n; i++) {
      var p = pts[i];
      var col = i % 2 === 0 ? 'rgba(255,240,170,0.95)' : 'rgba(255,255,255,0.95)';
      star4(g, p[0], p[1], p[2] * (level >= 11 ? 1.15 : 0.9), col, i * 0.4);
    }
  }

  /* ---------------- sweet toppers (per level) ---------------- */
  function drawCream(g, x, y, s) {
    g.save();
    g.translate(x, y); g.scale(s, s);
    g.fillStyle = linear(g, 0, -34, 0, 18, [[0, '#ffffff'], [0.65, '#fff7ea'], [1, '#ffe0c0']]);
    g.strokeStyle = 'rgba(170,120,80,.32)'; g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-30, 14);
    g.bezierCurveTo(-34, -6, -16, -12, -14, -26);
    g.bezierCurveTo(-10, -42, 8, -40, 10, -26);
    g.bezierCurveTo(14, -14, 32, -6, 30, 14);
    g.quadraticCurveTo(0, 22, -30, 14);
    g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  function drawCherry(g, x, y, r) {
    g.save();
    g.strokeStyle = '#5c8a3a'; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + 4, y - r - 14, x + 14, y - r - 18); g.stroke();
    g.fillStyle = radial(g, x - r * 0.35, y - r * 0.4, 1, r * 1.3, [[0, '#ff9ab0'], [0.5, '#f0385e'], [1, '#a8143a']]);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(110,10,40,.35)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.35, r * 0.26, r * 0.18, -0.5, 0, TAU); g.fill();
    g.restore();
  }
  function drawStrawberry(g, x, y, s) {
    g.save();
    g.translate(x, y); g.scale(s, s); g.rotate(0.08);
    g.beginPath();
    g.moveTo(0, 26);
    g.bezierCurveTo(-26, 18, -28, -12, 0, -18);
    g.bezierCurveTo(28, -12, 26, 18, 0, 26);
    g.closePath();
    g.fillStyle = radial(g, -8, -6, 2, 34, [[0, '#ff98ac'], [0.5, '#ff4d6e'], [1, '#c41e46']]);
    g.fill();
    g.strokeStyle = 'rgba(120,20,44,.35)'; g.lineWidth = 2.2; g.stroke();
    // seeds
    g.fillStyle = '#fff2c4';
    var sd = [[-8, 0], [6, 4], [-2, 12], [10, -8], [-10, -8], [2, -4]];
    for (var i = 0; i < sd.length; i++) { g.beginPath(); g.ellipse(sd[i][0], sd[i][1], 1.8, 2.6, 0, 0, TAU); g.fill(); }
    // leaves
    g.fillStyle = '#5fbf6a';
    for (var k = -2; k <= 2; k++) {
      g.beginPath(); g.ellipse(k * 7, -18, 7, 4.5, k * 0.45, 0, TAU); g.fill();
    }
    g.restore();
  }
  function drawSprinkles(g, n, y0, seed) {
    var cols = ['#ff7aa8', '#7fd4ff', '#ffd24a', '#9fe6a0', '#c9a2ff', '#ff9f6b'];
    for (var i = 0; i < n; i++) {
      var a = (i * 2.39996 + seed), rr = 20 + (i * 13) % 56;
      var x = 160 + Math.cos(a) * rr, y = y0 + Math.sin(a) * rr * 0.34;
      g.save(); g.translate(x, y); g.rotate(a * 1.7);
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.roundRect ? g.roundRect(-5, -2.2, 10, 4.4, 2.2) : g.rect(-5, -2.2, 10, 4.4); g.fill();
      g.restore();
    }
  }
  function drawSweetTop(g, pal, level) {
    // glaze / cream cap covering top of head
    var capLevels = [3, 5, 8, 9, 10];
    if (capLevels.indexOf(level) >= 0 || level === 11) {
      g.save();
      g.beginPath();
      g.moveTo(80, 84);
      g.bezierCurveTo(84, 22, 236, 22, 240, 84);
      // drips
      var drips = [[222, 94, 15], [192, 100, 11], [160, 96, 14], [126, 100, 10], [98, 92, 13]];
      g.lineTo(240, 84);
      for (var i = 0; i < drips.length; i++) {
        g.quadraticCurveTo(drips[i][0] + drips[i][2] * 0.8, drips[i][1] + drips[i][2] * 1.5, drips[i][0] - drips[i][2], drips[i][1] + 4);
        if (i < drips.length - 1) g.lineTo(drips[i + 1][0] + drips[i + 1][2], 90);
      }
      g.lineTo(80, 84); g.closePath();
      var gl = level === 5 ? [[0, '#ffe9a0'], [0.5, '#ffbe4a'], [1, '#e28a1e']]
             : level === 9 || level === 10 ? [[0, '#fff1b8'], [0.5, '#ffd76a'], [1, '#e09a26']]
             : level === 8 ? [[0, '#ffb8d8'], [0.5, '#ff9fc6'], [1, '#ff7aa8']]
             : [[0, '#ffd0e2'], [0.5, '#ff9cc4'], [1, '#f06a9e']];
      g.fillStyle = linear(g, 0, 34, 0, 140, gl);
      g.fill();
      g.strokeStyle = 'rgba(160,70,110,.3)'; g.lineWidth = 2.4; g.stroke();
      g.restore();
    }
    if (level === 1) {
      drawCream(g, 160, 46, 0.92);
      drawSprinkles(g, 8, 78, 0.5);
    } else if (level === 2) {
      drawCream(g, 160, 52, 0.82);
      drawStrawberry(g, 160, 30, 0.9);
    } else if (level === 3) {
      drawSprinkles(g, 10, 84, 1.2);
      drawCherry(g, 160, 40, 14);
    } else if (level === 4) {
      // chocolate drip
      g.save();
      g.beginPath();
      g.moveTo(78, 86); g.bezierCurveTo(82, 22, 238, 22, 242, 86);
      g.lineTo(242, 86);
      g.quadraticCurveTo(222, 114, 208, 88); g.quadraticCurveTo(190, 112, 174, 88);
      g.quadraticCurveTo(150, 114, 132, 88); g.quadraticCurveTo(108, 112, 96, 88);
      g.quadraticCurveTo(84, 104, 78, 86);
      g.closePath();
      g.fillStyle = linear(g, 0, 30, 0, 128, [[0, '#b97a4e'], [0.5, '#8a4e2a'], [1, '#5c2f16']]);
      g.fill();
      g.strokeStyle = 'rgba(60,25,10,.4)'; g.lineWidth = 2.4; g.stroke();
      g.restore();
      drawCream(g, 160, 40, 0.72);
      drawCherry(g, 160, 22, 13);
    } else if (level === 5) {
      drawCherry(g, 160, 34, 14);
    } else if (level === 6) {
      drawCream(g, 160, 44, 0.95);
      drawStrawberry(g, 160, 24, 0.86);
      drawSprinkles(g, 6, 76, 2.2);
    } else if (level === 7) {
      drawCream(g, 160, 42, 0.86);
      drawStrawberry(g, 138, 26, 0.78);
      drawCherry(g, 182, 28, 12);
      // wafer stick
      g.save(); g.translate(196, 26); g.rotate(-0.55);
      g.fillStyle = linear(g, -28, 0, 28, 0, [[0, '#ffe3b0'], [0.5, '#f5b76a'], [1, '#d98a3a']]);
      g.beginPath(); g.roundRect ? g.roundRect(-26, -6, 52, 12, 4) : g.rect(-26, -6, 52, 12); g.fill();
      g.strokeStyle = 'rgba(130,70,20,.4)'; g.lineWidth = 2; g.stroke(); g.restore();
    } else if (level === 8) {
      drawCream(g, 160, 40, 0.8);
      // candle
      g.save();
      g.fillStyle = linear(g, 150, 0, 170, 0, [[0, '#ffd6e6'], [0.5, '#7fd4ff'], [1, '#ffd6e6']]);
      g.beginPath(); g.roundRect ? g.roundRect(152, -6, 16, 28, 4) : g.rect(152, -6, 16, 28); g.fill();
      g.strokeStyle = 'rgba(120,70,90,.35)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffd24a'; g.beginPath(); g.ellipse(160, -14, 6, 10, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff6c0'; g.beginPath(); g.ellipse(160, -12, 3, 5, 0, 0, TAU); g.fill();
      g.restore();
      drawSprinkles(g, 10, 92, 3.1);
    } else if (level === 9) {
      drawCrown(g, 160, 30, 30, false);
      drawSprinkles(g, 8, 96, 4.4);
    } else if (level === 10) {
      drawCrown(g, 160, 26, 42, false);
      drawCherry(g, 106, 44, 12); drawCherry(g, 214, 44, 12);
      drawSprinkles(g, 8, 100, 5.2);
    }
  }

  /* ---------------- assemble one mochi ---------------- */
  var THEME_SPECIES = {
    bunny: ['bunny', 'hamster'],
    bear: ['bear', 'panda'],
    fox: ['fox', 'penguin'],
    dino: ['dino', 'dragon'],
    sweet: ['sweet', 'sweet']
  };
  function speciesFor(themeId, level) {
    var pair = THEME_SPECIES[themeId];
    if (!pair) return null;
    return pair[(level - 1) % 2];
  }

  function drawMochi(g, themeId, level) {
    var sp = speciesFor(themeId, level);
    if (!sp) return;
    var pal = PAL[sp] || PAL.bunny;
    g.clearRect(0, 0, SIZE, SIZE);
    // the bunny species is a touch smaller (bottom-anchored) so its long ears fit the square sprite
    if (sp === 'bunny') { g.save(); g.translate(0, 312); g.scale(0.88, 0.88); g.translate(0, -312); }

    // Lv11 halo behind everything
    if (level >= 11) drawHalo(g, 22);
    // Lv11 wings behind body
    if (level >= 11) drawWings(g, pal);

    // rear layers
    drawEarsBack(g, sp, pal, level);

    // body + limbs + tail
    g.save();
    drawBaseBody(g, sp, pal, level);
    g.restore();

    // head
    drawHead(g, sp, pal, level);

    // aura-style soft glow on face top
    gloss(g, 116, 104, 42, 24, -0.45, 0.42);

    // face
    var closed = level === 1;
    if (sp === 'panda') {
      drawEyes(g, level, pal, { closed: closed, eyeHi: '#7a685e', eyeMid: '#3a2d2c', eyeCol: '#3a3338' });
    } else if (sp === 'penguin') {
      drawEyes(g, level, pal, { closed: closed, y: 128 });
    } else {
      drawEyes(g, level, pal, { closed: closed, y: 130 });
    }
    // blush
    blush(g, 160 - 72, 156, 24, 15, pal.blush, 0.62);
    blush(g, 160 + 72, 156, 24, 15, pal.blush, 0.62);
    // mouth/nose per species
    if (sp === 'penguin') {
      // orange beak
      g.save();
      g.fillStyle = linear(g, 0, 148, 0, 178, [[0, '#ffd27a'], [0.5, '#ffab3a'], [1, '#e07a1a']]);
      g.beginPath();
      g.moveTo(144, 156); g.quadraticCurveTo(160, 144, 176, 156);
      g.quadraticCurveTo(160, 186, 144, 156); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(140,70,10,.4)'; g.lineWidth = 2.2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath(); g.ellipse(154, 156, 6, 3, -0.2, 0, TAU); g.fill();
      g.restore();
    } else if (sp === 'fox' || sp === 'bunny') {
      drawNoseMouth(g, level, pal, { y: 152, pinkNose: true, noseCol: sp === 'bunny' ? '#ff7aa2' : '#4a2c1e', openMouth: level >= 4 && level % 2 === 0 });
    } else if (sp === 'hamster') {
      drawNoseMouth(g, level, pal, { y: 150, pinkNose: true, openMouth: level >= 5 });
    } else if (sp === 'bear') {
      drawNoseMouth(g, level, pal, { y: 154, noseCol: '#3f2a1e', openMouth: level >= 6 });
    } else if (sp === 'panda') {
      drawNoseMouth(g, level, pal, { y: 158, noseCol: '#2f2a2e' });
    } else if (sp === 'dino' || sp === 'dragon') {
      // mouth only (nostrils already on snout)
      g.save();
      g.strokeStyle = '#4a3340'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(146, 176); g.quadraticCurveTo(160, 188, 174, 176); g.stroke();
      g.restore();
    } else if (sp === 'sweet') {
      drawNoseMouth(g, level, pal, { y: 152, pinkNose: true, openMouth: level >= 4 });
    }

    // species front accents
    if (sp === 'bunny') {
      // tiny buck teeth
      g.save(); g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(130,90,100,.35)'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect ? g.roundRect(154, 164, 5.5, 7, 2) : g.rect(154, 164, 5.5, 7); g.fill(); g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(160.5, 164, 5.5, 7, 2) : g.rect(160.5, 164, 5.5, 7); g.fill(); g.stroke();
      g.restore();
    } else if (sp === 'hamster') {
      // tiny front paws on chest
      blob(g, 142, 216, 13, 11, pal, { hi: '#fffaf0', base: pal.base, lo: pal.lo });
      blob(g, 178, 216, 13, 11, pal, { hi: '#fffaf0', base: pal.base, lo: pal.lo });
    } else if (sp === 'panda') {
      // black arm bands
      blob(g, 84, 224, 22, 30, pal, { rot: 0.38, hi: '#5a5258', base: pal.dark, lo: '#221c21', shade: 'rgba(0,0,0,.15)', line: 'rgba(30,20,25,.4)' });
      blob(g, 236, 224, 22, 30, pal, { rot: -0.38, hi: '#5a5258', base: pal.dark, lo: '#221c21', shade: 'rgba(0,0,0,.15)', line: 'rgba(30,20,25,.4)' });
    } else if (sp === 'dino' || sp === 'dragon') {
      // cheek scale dots on higher levels
      if (level >= 6) {
        g.save(); g.fillStyle = hexA(pal.spike, 0.75);
        ellipse(g, 92, 128, 6, 4.5, 0.4); g.fill();
        ellipse(g, 228, 128, 6, 4.5, -0.4); g.fill();
        ellipse(g, 100, 144, 4.5, 3.4, 0.4); g.fill();
        ellipse(g, 220, 144, 4.5, 3.4, -0.4); g.fill();
        g.restore();
      }
    }

    // sweet toppers
    if (sp === 'sweet') drawSweetTop(g, pal, level);

    // tier accessories
    if (level >= 2 && level <= 6) {
      drawBow(g, 160 + 76, 58 - (sp === 'bunny' ? 10 : 0), 15 + level * 0.6, level >= 5 ? '#ff9fc0' : '#ffc2d6', '#f07aa4', 0.18);
    }
    if (level >= 4) drawCollar(g, pal, level);
    if (sp !== 'sweet') {
      if (level === 7 || level === 8) drawCrown(g, 160, 40, level === 8 ? 34 : 28, false);
      else if (level === 9) drawCrown(g, 160, 34, 38, false);
      else if (level === 10) drawCrown(g, 160, 28, 46, false);
      else if (level === 11) drawCrown(g, 160, 26, 54, true);
    }
    if (level === 11) {
      // halo front ring + sparkles
      drawHalo(g, 22);
    }
    if (level >= 8) drawSparkles(g, level);
    if (level === 11) {
      // grand rainbow ribbon sash
      g.save();
      g.strokeStyle = linear(g, 80, 0, 240, 0, [[0, '#ff8fb8'], [0.3, '#ffd76a'], [0.55, '#8fe2b0'], [0.8, '#8fd3ff'], [1, '#c9a2ff']]);
      g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.arc(160, 208, 66, Math.PI * 0.16, Math.PI * 0.84); g.stroke();
      g.restore();
    }
    if (sp === 'bunny') g.restore();
  }

  /* ---------------- cache & public API ---------------- */
  var cache = {};
  function render(themeId, level) {
    var key = themeId + ':' + level;
    if (cache[key]) return cache[key];
    var cv = document.createElement('canvas');
    cv.width = SIZE; cv.height = SIZE;
    var g = cv.getContext('2d');
    try { drawMochi(g, themeId, level); } catch (e) { /* keep blank canvas on failure */ }
    cv.naturalWidth = SIZE; cv.naturalHeight = SIZE;
    cv.aw = 1; cv.ah = 1;
    cv._srcTag = 'proc:' + themeId + '-' + pad2(level);
    cache[key] = cv;
    return cv;
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  var dataUrlCache = {};
  function dataUrl(themeId, level) {
    var key = themeId + ':' + level;
    if (dataUrlCache[key]) return dataUrlCache[key];
    var cv = render(themeId, level);
    try { dataUrlCache[key] = cv.toDataURL('image/png'); } catch (e) { dataUrlCache[key] = ''; }
    return dataUrlCache[key];
  }
  // the canvas itself exposes a short tag + lazy src getter used by DOM <img> previews
  function sprite(themeId, level) {
    var cv = render(themeId, level);
    if (!cv._srcSet) {
      cv._srcSet = true;
      try {
        Object.defineProperty(cv, 'src', { get: function () { return dataUrl(themeId, level); }, configurable: true });
      } catch (e) { cv.src = dataUrl(themeId, level); }
    }
    return cv;
  }

  window.MochiThemes = {
    ids: ['bunny', 'bear', 'fox', 'dino', 'sweet'],
    size: SIZE,
    speciesFor: speciesFor,
    render: sprite,
    dataUrl: dataUrl
  };
})();
