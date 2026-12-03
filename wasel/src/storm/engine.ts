/**
 * محرك "السماء العاصفة" لشاشة الدخول: غيوم متحركة، مطر، برق متفرّع، ماء بانعكاسات وتموّجات، رعد.
 * مكتوب كنص JavaScript واحد عشان نفس الكود يشتغل:
 *  - على الويب: نشغّله مباشرة على <canvas>
 *  - على الجوال: داخل WebView
 * ملاحظة: بدون backticks داخل النص.
 */
export const STORM_JS = String.raw`
function createStorm(cv) {
  var ctx = cv.getContext('2d');
  var S = { rain: .45, dim: 0, flash: 0, clear: 0, wind: -.22, ov: 0 };
  var W, H, horizon, cloud, CW, CH, drops = [], ripples = [], bolts = [];
  var lastStrike = { x: 0, y: 0 }, ovStyle = null, running = true;

  // ===== محرك حركة صغير =====
  var EASE = {
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOut: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  };
  var tweens = [];
  function tween(obj, to, o) {
    o = o || {};
    for (var i = tweens.length - 1; i >= 0; i--) {
      if (tweens[i].obj === obj && Object.keys(to).some(function (k) { return k in tweens[i].to; })) tweens.splice(i, 1);
    }
    tweens.push({ obj: obj, to: to, dur: (o.dur || .5) * 1000, t0: performance.now() + (o.delay || 0) * 1000,
      ease: EASE[o.ease || 'out'], done: o.done, from: null });
  }
  function stepTweens(now) {
    for (var i = tweens.length - 1; i >= 0; i--) {
      var tw = tweens[i];
      if (now < tw.t0) continue;
      if (!tw.from) { tw.from = {}; for (var k in tw.to) tw.from[k] = tw.obj[k]; }
      var p = Math.min(1, (now - tw.t0) / tw.dur), e = tw.ease(p);
      for (var key in tw.to) tw.obj[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e;
      if (p >= 1) { tweens.splice(i, 1); tw.done && tw.done(); }
    }
  }

  // ===== الصوت (Web Audio بدون ملفات) =====
  var sfx = {
    ctx: null, on: true,
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try { this.ctx = new A(); } catch (e) { return; }
      this.master = this.ctx.createGain(); this.master.gain.value = this.on ? .8 : 0;
      this.master.connect(this.ctx.destination);
      var len = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
      var s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true;
      var f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = .5;
      this.rainGain = this.ctx.createGain(); this.rainGain.gain.value = .04;
      s.connect(f); f.connect(this.rainGain); this.rainGain.connect(this.master); s.start();
    },
    thunder: function (intensity, delay) {
      if (!this.ctx) return;
      var t = this.ctx.currentTime + (delay || 0);
      var s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      var f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(110, t + 2.6);
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.min(1, .85 * intensity), t + .04);
      g.gain.exponentialRampToValueAtTime(.0001, t + 3.2);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 3.3);
    },
    play: function (name) {
      if (!this.ctx) return;
      var t = this.ctx.currentTime, self = this;
      if (name === 'buzz') {
        var o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(85, t + .32);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .36);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + .4);
      }
      if (name === 'chime') {
        [660, 990, 1320].forEach(function (fq, i) {
          var o = self.ctx.createOscillator(), g = self.ctx.createGain(), s = t + i * .09;
          o.type = 'sine'; o.frequency.value = fq;
          g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.12, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + 1.2);
          o.connect(g); g.connect(self.master); o.start(s); o.stop(s + 1.3);
        });
      }
    },
    setOn: function (on) { this.on = on; if (this.master) this.master.gain.value = on ? .8 : 0; }
  };

  function mix(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var r = cv.getBoundingClientRect();
    W = r.width || window.innerWidth; H = r.height || window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    horizon = H * .64;
    lastStrike = { x: W / 2, y: horizon };
    buildClouds(); initRain();
  }

  function buildClouds() {
    CW = Math.ceil(W * 1.6); CH = Math.ceil(horizon * .78);
    cloud = document.createElement('canvas'); cloud.width = CW; cloud.height = CH;
    var c = cloud.getContext('2d');
    for (var i = 0; i < 150; i++) {
      var x = Math.random() * CW, y = Math.pow(Math.random(), 1.5) * CH * .92;
      var r = 60 + Math.random() * 190 * (1 - (y / CH) * .5);
      var sh = 34 + Math.random() * 52, a = .09 + Math.random() * .18;
      [-CW, 0, CW].forEach(function (ox) {
        var g = c.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        g.addColorStop(0, 'rgba(' + Math.round(sh) + ',' + Math.round(sh + 10) + ',' + Math.round(sh + 14) + ',' + a + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x + ox, y, r, 0, Math.PI * 2); c.fill();
      });
    }
  }

  function newDrop(anywhere) {
    return { x: Math.random() * (W + 300) - 100, y: anywhere ? Math.random() * H : -20 - Math.random() * H * .3,
             l: 10 + Math.random() * 18, v: 700 + Math.random() * 520, z: .45 + Math.random() * .55 };
  }
  function initRain() {
    var n = Math.min(900, Math.round(W * H / 2000));
    drops = []; for (var i = 0; i < n; i++) drops.push(newDrop(true));
  }

  // ===== شكل البرق (إزاحة نقطة المنتصف + تفرعات) =====
  function boltPath(x1, y1, x2, y2, depth, out, width) {
    var pts = [[x1, y1], [x2, y2]], off = Math.hypot(x2 - x1, y2 - y1) * .2;
    for (var it = 0; it < 6; it++) {
      var np = [];
      for (var j = 0; j < pts.length - 1; j++) {
        var a = pts[j], b = pts[j + 1];
        np.push(a, [(a[0] + b[0]) / 2 + (Math.random() - .5) * off, (a[1] + b[1]) / 2 + (Math.random() - .5) * off * .3]);
      }
      np.push(pts[pts.length - 1]); pts = np; off *= .55;
    }
    out.push({ pts: pts, w: width });
    if (depth > 0) {
      for (var k = 0; k < 3; k++) {
        if (Math.random() < .65) {
          var p = pts[Math.floor(pts.length * (.15 + Math.random() * .55))];
          var ang = Math.atan2(y2 - y1, x2 - x1) + (Math.random() - .5) * 1.5;
          var len = Math.hypot(x2 - x1, y2 - y1) * (.12 + Math.random() * .25);
          boltPath(p[0], p[1], p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len, depth - 1, out, width * .5);
        }
      }
    }
    return out;
  }

  function strike(x, o) {
    o = o || {};
    var y = o.y == null ? horizon : o.y, intensity = o.intensity || 1;
    var x1 = x + (Math.random() - .5) * W * .3;
    bolts.push({ segs: boltPath(x1, -20, x, y, 2, [], 2.2 * intensity), life: 1, decay: 2 + Math.random(), tint: o.tint || '#dfe8ff' });
    lastStrike = { x: x, y: y };
    S.flash = Math.min(1.5, S.flash + .9 * intensity);
    sfx.thunder(intensity, o.thunderDelay == null ? .05 : o.thunderDelay);
  }

  // وميض فوق كل شي (بديل cssFlash)
  function overlay(strength, style) {
    ovStyle = style; S.ov = Math.min(1, strength);
    tween(S, { ov: 0 }, { dur: .7 });
  }

  function drawBolts(alphaMul) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var bi = 0; bi < bolts.length; bi++) {
      var b = bolts[bi];
      var a = Math.max(0, b.life) * (.55 + .45 * Math.random()) * alphaMul;
      ctx.shadowColor = b.tint; ctx.shadowBlur = 22;
      for (var si = 0; si < b.segs.length; si++) {
        var s = b.segs[si];
        ctx.strokeStyle = b.tint; ctx.globalAlpha = a; ctx.lineWidth = s.w;
        ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]);
        for (var i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0], s.pts[i][1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  var last = performance.now(), nextAmbient = performance.now() + 5000;

  function frame(now) {
    if (!running) return;
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    stepTweens(now);
    S.flash = Math.max(0, S.flash - dt * 3.2);
    for (var i = bolts.length - 1; i >= 0; i--) { bolts[i].life -= dt * bolts[i].decay; if (bolts[i].life <= 0) bolts.splice(i, 1); }

    var c = S.clear, t = now / 1000;

    // السماء
    var g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, mix([7, 13, 19], [64, 128, 150], c));
    g.addColorStop(1, mix([36, 50, 60], [180, 214, 218], c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 1);

    // الغيوم
    var off = (t * 14) % CW;
    ctx.globalAlpha = 1 - c * .75;
    ctx.drawImage(cloud, -off, 0); ctx.drawImage(cloud, CW - off, 0);
    ctx.globalAlpha = 1;

    // الغيوم تضوي من البرق
    if (S.flash > .01) {
      ctx.globalCompositeOperation = 'lighter';
      var rg = ctx.createRadialGradient(lastStrike.x, horizon * .18, 0, lastStrike.x, horizon * .18, W * .7);
      rg.addColorStop(0, 'rgba(170,190,240,' + S.flash * .5 + ')'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(70,85,120,' + S.flash * .25 + ')'; ctx.fillRect(0, 0, W, horizon);
      ctx.globalCompositeOperation = 'source-over';
    }

    // الماء + انعكاس الغيوم
    var wg = ctx.createLinearGradient(0, horizon, 0, H);
    wg.addColorStop(0, mix([28, 42, 50], [140, 180, 190], c));
    wg.addColorStop(1, mix([4, 8, 11], [34, 64, 74], c));
    ctx.fillStyle = wg; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.save(); ctx.beginPath(); ctx.rect(0, horizon, W, H - horizon); ctx.clip();
    ctx.globalAlpha = .22 * (1 - c * .6);
    ctx.translate(0, horizon * 2); ctx.scale(1, -1);
    ctx.drawImage(cloud, -off, 0); ctx.drawImage(cloud, CW - off, 0);
    ctx.restore();
    for (var k2 = 0; k2 < 46; k2++) {
      var kk = k2 / 46, yy = horizon + kk * kk * (H - horizon);
      var xx = ((k2 * 137.5 + t * 18 * (1 + k2 % 3)) % (W + 260)) - 130;
      ctx.fillStyle = 'rgba(205,225,235,' + (.035 + S.flash * .18 + c * .05) + ')';
      ctx.fillRect(xx, yy, 30 + (k2 % 5) * 34 * (1 + kk), 1 + kk);
    }
    ctx.fillStyle = 'rgba(205,225,235,' + (.14 + S.flash * .45) + ')'; ctx.fillRect(0, horizon - .5, W, 1.5);

    // البرق + انعكاسه
    if (bolts.length) {
      drawBolts(1);
      ctx.save(); ctx.beginPath(); ctx.rect(0, horizon, W, H - horizon); ctx.clip();
      ctx.translate(0, horizon * 2); ctx.scale(1, -1); drawBolts(.3); ctx.restore();
    }

    // المطر + التموجات
    var active = Math.floor(drops.length * S.rain * (1 - c));
    ctx.strokeStyle = 'rgba(185,215,235,.33)'; ctx.lineWidth = 1; ctx.beginPath();
    for (var di = 0; di < drops.length; di++) {
      var d = drops[di];
      d.y += d.v * d.z * dt; d.x += S.wind * d.v * d.z * dt;
      if (d.y > H || d.x < -150) {
        if (di < active && d.y > horizon && Math.random() < .35) ripples.push({ x: d.x, y: horizon + Math.random() * (H - horizon), r: 1, life: 1 });
        var nd = newDrop(false); d.x = nd.x; d.y = nd.y; d.l = nd.l; d.v = nd.v; d.z = nd.z;
      }
      if (di < active) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - S.wind * d.l, d.y - d.l * d.z); }
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,215,235,.25)';
    for (var ri = ripples.length - 1; ri >= 0; ri--) {
      var rp = ripples[ri]; rp.r += 30 * dt; rp.life -= dt * 1.6;
      if (rp.life <= 0) { ripples.splice(ri, 1); continue; }
      ctx.globalAlpha = rp.life; ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, rp.r * .25, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // التعتيم والوميض
    if (S.dim > .001) { ctx.fillStyle = 'rgba(0,0,0,' + S.dim * .6 + ')'; ctx.fillRect(0, 0, W, H); }
    if (S.ov > .01 && ovStyle) {
      ctx.globalAlpha = S.ov; ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = ovStyle(); ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    if (sfx.rainGain) sfx.rainGain.gain.value = .02 + .09 * S.rain * (1 - c);

    // برق بعيد كل شوي
    if (now > nextAmbient) {
      nextAmbient = now + 6000 + Math.random() * 7000;
      if (c < .4 && !document.hidden) {
        if (Math.random() < .5) strike(Math.random() * W, { intensity: .55, thunderDelay: .9 });
        else { S.flash = Math.min(1, S.flash + .35); sfx.thunder(.35, 1.2); }
      }
    }
    requestAnimationFrame(frame);
  }

  var onResize = function () { resize(); };
  var onGesture = function () { sfx.init(); };
  window.addEventListener('resize', onResize);
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
  resize();
  requestAnimationFrame(frame);
  var intro = setTimeout(function () { strike(W * .5, { intensity: 1.1 }); }, 700);

  return {
    unlock: function () { sfx.init(); },
    sound: function (on) { sfx.setOn(on); },
    resize: resize,
    // ضغطة على السماء
    tap: function (x) {
      if (S.clear > .6) return;
      strike(x, { intensity: 1 });
      overlay(.35, function () { return 'rgba(210,225,255,.5)'; });
    },
    // خطأ: صاعقة برتقالية على حافة البطاقة + المطر يزيد والشاشة تعتم
    hit: function (x, y) {
      sfx.play('buzz');
      strike(x, { y: y, intensity: 1.4, tint: '#ffb070', thunderDelay: 0 });
      S.flash = Math.min(1.6, S.flash + .45);
      overlay(1, function () {
        var g = ctx.createRadialGradient(W / 2, H * .4, 0, W / 2, H * .4, Math.max(W, H) * .6);
        g.addColorStop(0, 'rgba(255,170,90,.55)'); g.addColorStop(.6, 'rgba(255,255,255,.08)'); g.addColorStop(.8, 'rgba(0,0,0,0)');
        return g;
      });
      tween(S, { rain: 1, dim: .45 }, { dur: .35, done: function () {
        tween(S, { rain: .5, dim: 0 }, { dur: 2.6, delay: 1.6, ease: 'inOut' });
      } });
    },
    // نجاح: العاصفة تهدأ والسماء تصفى
    clear: function () {
      sfx.play('chime');
      tween(S, { clear: 1, rain: 0, dim: 0 }, { dur: 3.2, ease: 'inOut' });
    },
    reset: function () {
      tween(S, { clear: 0, rain: .45 }, { dur: 2.4, ease: 'inOut', done: function () { strike(W * (.2 + Math.random() * .6)); } });
    },
    destroy: function () {
      running = false; clearTimeout(intro);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      if (sfx.ctx) try { sfx.ctx.close(); } catch (e) {}
    }
  };
}
`;

/** صفحة كاملة للـ WebView على الجوال */
export const STORM_HTML = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;height:100%;background:#05070b;overflow:hidden}canvas{position:fixed;left:0;top:0;width:100%;height:100%;display:block}</style>
</head><body><canvas id="sky"></canvas><script>${STORM_JS}
window.storm = createStorm(document.getElementById('sky'));</script></body></html>`;

export type StormApi = {
  unlock(): void;
  sound(on: boolean): void;
  tap(x: number): void;
  hit(x: number, y: number): void;
  clear(): void;
  reset(): void;
  destroy(): void;
};
