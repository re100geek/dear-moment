/* 디어모먼트 — 조명 줄 (Pull cord)
   참고: designbookmark.com/motion/pull-cord — "The cord is a chain of weighted points
   held at length by soft links, so it hangs, swings and whips like a rope."
   줄은 9개의 질점과 거리 제약으로 흔들리고, 손을 떼면 스프링처럼 되돌아온다.
   당겨서 놓으면 트리 전구가 꺼지고, 다시 당기면 따뜻한 빛이 번진다. */

const controllers = new WeakMap();
let audio;
let master;
let voice;
let resuming;

const REST = { seg: 26, gravity: 0.62, damping: 0.986, iter: 7, stiff: 0.86 };

function buildSVG(off) {
  return `
  <svg class="cord-svg" viewBox="0 0 96 300" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="cordRope" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#8A5B35"/><stop offset=".45" stop-color="#B98A56"/>
        <stop offset="1" stop-color="#6E4425"/>
      </linearGradient>
      <!-- 2026-12-03: 트리·장식과 같은 크레용 세계로 — 광택 그라디언트를 빼고 선을 삐뚤게 눌러 긋는다 -->
      <filter id="cordWob" x="-20%" y="-6%" width="140%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency=".055" numOctaves="2" seed="21" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="1.9" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <g class="cord-rosette">
      <ellipse cx="48" cy="12" rx="11" ry="5" fill="#C79A63" stroke="#7E5330" stroke-width="2"/>
      <path d="M42 11h12" stroke="#F0D3A8" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>
      <circle cx="48" cy="16.5" r="2.6" fill="#8A5A2C"/>
    </g>
    <g class="cord-rope" filter="url(#cordWob)">
      <path class="cord-path" d="" fill="none" stroke="#8A5B35" stroke-width="3.4" stroke-linecap="round"/>
      <path class="cord-path cord-path--hi" d="" fill="none" stroke="#EBCFA4" stroke-width="1.5" stroke-linecap="round" opacity=".85" transform="translate(-1.1,0)"/>
      <path class="cord-braid" d="" fill="none" stroke="#5E3A1E" stroke-width="1.4" stroke-linecap="round" opacity=".35"/>
    </g>
    <g class="cord-bead" filter="url(#cordWob)">
      <ellipse class="cord-bead__shadow" cx="1" cy="16" rx="10" ry="3.4" fill="#7A4A2C" opacity=".22"/>
      <path class="cord-bead__body" d="M0.4 -2.6c-6 0-9.4 5-9.2 9.2 .2 6 4.2 10 9 10 4.8 0 9-4.4 9-10 0-4.2-3.4-9.4-8.8-9.2Z"
        fill="#C08A50" stroke="#6E4425" stroke-width="2.3" stroke-linejoin="round"/>
      <path class="cord-bead__hi" d="M-5.2 2.6c1.2 3.6 1.4 7.4 .2 10.4" stroke="#F1D4A6" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".7"/>
      <path class="cord-bead__wrap" d="M-6 13.5c4 2 8 2 12 0" stroke="#7E5330" stroke-width="1.5" opacity=".55" fill="none"/>
    </g>
  </svg>`;
}

export function initPullCord({ cord, stage, storageKey = '', onToggle = () => {} }) {
  if (controllers.has(cord)) return controllers.get(cord);
  if (stage) stage.classList.add('has-cord');

  let off = stage ? stage.classList.contains('is-lights-off') : false;
  if (storageKey) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === '0' || saved === '1') off = saved === '1';
    } catch { /* 무대 상태 유지 */ }
  }

  cord.innerHTML = buildSVG(off);
  const rope = cord.querySelector('.cord-path');
  const ropeHi = cord.querySelector('.cord-path--hi');
  const braid = cord.querySelector('.cord-braid');
  const bead = cord.querySelector('.cord-bead');
  const beadShadow = cord.querySelector('.cord-bead__shadow');
  const beadBody = cord.querySelector('.cord-bead__body');
  const beadHi = cord.querySelector('.cord-bead__hi');
  const beadWrap = cord.querySelector('.cord-bead__wrap');

  /* 무대 좌표계: 뷰박스 96 x 300 */
  const W = 96, H = 300;
  const TOP = 18;
  const SEG = REST.seg;
  const N = 9;
  const pts = [];
  for (let i = 0; i < N; i++) pts.push({ x: W / 2, y: TOP + i * SEG, py: TOP + i * SEG, px: W / 2 });

  let raf = 0;
  let running = false;
  let grabbed = -1;
  let pullStart = 0;
  let moved = false;
  let pointerId = null;
  let lastDown = 0;

  const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function toLocal(clientX, clientY) {
    const rect = cord.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H
    };
  }

  function step() {
    const g = REST.gravity;
    for (let i = 1; i < N; i++) {
      const p = pts[i];
      if (i === grabbed) continue;
      const vx = (p.x - p.px) * REST.damping;
      const vy = (p.y - p.py) * REST.damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g;
    }
    for (let k = 0; k < REST.iter; k++) {
      for (let i = 1; i < N; i++) {
        const a = pts[i - 1], b = pts[i];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - SEG) / d;
        const kk = REST.stiff * (i === grabbed ? 0.35 : 0.5);
        if (i !== grabbed) {
          b.x -= dx * diff * kk;
          b.y -= dy * diff * kk;
        }
        if (i - 1 !== 0) {
          a.x += dx * diff * kk;
          a.y += dy * diff * kk;
        } else {
          a.x = W / 2; a.y = TOP;
        }
      }
      /* 뷰박스 밖으로 나가지 않게 */
      for (let i = 1; i < N; i++) {
        const p = pts[i];
        p.x = Math.max(6, Math.min(W - 6, p.x));
        p.y = Math.max(TOP, Math.min(H - 6, p.y));
      }
    }
    paint();
  }

  function settleCheck() {
    let energy = 0;
    for (let i = 1; i < N; i++) {
      energy += Math.abs(pts[i].x - pts[i].px) + Math.abs(pts[i].y - pts[i].py);
    }
    return energy < 0.35;
  }

  function smoothPath(list) {
    if (!list.length) return '';
    let d = `M${list[0].x.toFixed(2)},${list[0].y.toFixed(2)}`;
    for (let i = 1; i < list.length - 1; i++) {
      const p = list[i], n = list[i + 1];
      const mx = (p.x + n.x) / 2, my = (p.y + n.y) / 2;
      d += `Q${p.x.toFixed(2)},${p.y.toFixed(2)} ${mx.toFixed(2)},${my.toFixed(2)}`;
    }
    const last = list[list.length - 1];
    return `${d}L${last.x.toFixed(2)},${last.y.toFixed(2)}`;
  }

  function paint() {
    const d = smoothPath(pts);
    rope.setAttribute('d', d);
    ropeHi.setAttribute('d', d);
    /* 꼬임 표시 — 줄 위를 따라 짧은 사선 */
    let b = '';
    for (let i = 1; i < pts.length - 1; i += 1) {
      const p = pts[i], q = pts[i - 1];
      const ang = Math.atan2(p.y - q.y, p.x - q.x) + Math.PI / 2.6;
      const cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2;
      b += `M${(cx - Math.cos(ang) * 3).toFixed(1)},${(cy - Math.sin(ang) * 3).toFixed(1)}l${(Math.cos(ang) * 6).toFixed(1)},${(Math.sin(ang) * 6).toFixed(1)}`;
    }
    braid.setAttribute('d', b);

    const end = pts[N - 1];
    const prev = pts[N - 2];
    const tilt = Math.atan2(end.x - prev.x, end.y - prev.y) * (180 / Math.PI);
    bead.setAttribute('transform', `translate(${end.x.toFixed(2)} ${(end.y + 7).toFixed(2)}) rotate(${(tilt * 0.55).toFixed(1)})`);
    beadShadow.setAttribute('cx', 2); beadShadow.setAttribute('cy', 9);
    beadBody.setAttribute('transform', 'translate(0,0)');
    beadHi.setAttribute('transform', 'translate(0,0)');
    beadWrap.setAttribute('transform', 'translate(0,0)');
  }

  function loop() {
    if (!running) return;
    step();
    if (grabbed === -1 && settleCheck()) {
      running = false;
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function wake() {
    if (running || prefersReduced()) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }

  function render() {
    if (!stage) return;
    stage.classList.toggle('is-lights-off', off);
    stage.classList.toggle('is-lights-on', !off);
    cord.setAttribute('aria-pressed', String(!off));
    cord.setAttribute('aria-label', off ? '트리 조명 켜기' : '트리 조명 끄기');
  }

  function setOff(value, { silent = false } = {}) {
    off = Boolean(value);
    render();
    if (storageKey) {
      try { localStorage.setItem(storageKey, off ? '1' : '0'); } catch { /* 저장 실패 무시 */ }
    }
    if (!silent) flash(!off);
  }

  /* 빛이 번지는 한 번의 섬광 */
  function flash(on) {
    if (!stage || prefersReduced()) return;
    stage.classList.remove('is-flash');
    void stage.offsetWidth;
    stage.classList.add('is-flash');
    setTimeout(() => stage.classList.remove('is-flash'), on ? 900 : 420);
  }

  function toggle() {
    setOff(!off);
    clickTone(off);
    onToggle(!off);
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button > 0) return;
    pointerId = e.pointerId;
    cord.setPointerCapture?.(pointerId);
    const p = toLocal(e.clientX, e.clientY);
    /* 잡은 지점에서 가장 가까운 질점 */
    let best = N - 1, bestD = Infinity;
    for (let i = 1; i < N; i++) {
      const d = Math.hypot(pts[i].x - p.x, pts[i].y - p.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    grabbed = best;
    pullStart = pts[N - 1].y;
    moved = false;
    lastDown = performance.now();
    wake();
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (grabbed === -1 || (pointerId !== null && e.pointerId !== pointerId)) return;
    const p = toLocal(e.clientX, e.clientY);
    const pt = pts[grabbed];
    pt.px = pt.x; pt.py = pt.y;
    pt.x = p.x;
    pt.y = Math.max(TOP + SEG * grabbed * 0.55, p.y);
    if (Math.abs(p.y - pts[N - 1].y) > 3) moved = true;
    wake();
  }

  function onPointerUp(e) {
    if (grabbed === -1) return;
    const pulled = pts[N - 1].y - pullStart;
    grabbed = -1;
    pointerId = null;
    try { cord.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
    wake();
    if (moved && pulled > 14) toggle();
    else if (!moved) toggle();
  }

  const controller = {
    isOff: () => off,
    setOff,
    destroy() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      cord.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      controllers.delete(cord);
    }
  };

  render();
  paint();
  cord.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  controllers.set(cord, controller);
  return controller;
}

export function clickTone(off) {
  try {
    if (!audio) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const context = new Audio();
      master = context.createGain();
      master.gain.value = 0.06;
      master.connect(context.destination);
      audio = context;
    }
    if (audio.state !== 'running' && !resuming) {
      resuming = audio.resume().catch(() => {}).finally(() => { resuming = undefined; });
    }

    const now = audio.currentTime;
    if (voice) voice.stop(now);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = off ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(off ? 880 : 520, now);
    osc.frequency.linearRampToValueAtTime(off ? 420 : 1040, now + 0.06);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.008);
    gain.gain.linearRampToValueAtTime(0, now + 0.09);
    osc.connect(gain);
    gain.connect(master);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (voice === osc) voice = undefined;
    };
    osc.start(now);
    osc.stop(now + 0.09);
    voice = osc;
  } catch {
    /* 오디오를 쓸 수 없으면 무음 */
  }
}
