export function holdToConfirm(btn, opts = {}) {
  if (!(btn instanceof HTMLElement)) throw new TypeError('btn must be HTMLElement');
  if (btn.__hold) btn.__hold.destroy();

  const {
    duration = 900,
    onComplete = async () => {},
    beforeStart = () => true,
    labels = { busy: '처리 중…', success: '완료', fail: '다시 시도' },
    haptics = true,
    wrap = true
  } = opts;

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // DOM setup
  let labelSpan = btn.querySelector('.hold__label');
  let fillSpan = btn.querySelector('.hold__fill');
  if (wrap) {
    if (!labelSpan) {
      labelSpan = document.createElement('span');
      labelSpan.className = 'hold__label';
      while (btn.firstChild) labelSpan.appendChild(btn.firstChild);
      btn.appendChild(labelSpan);
    }
    if (!fillSpan) {
      fillSpan = document.createElement('span');
      fillSpan.className = 'hold__fill';
      fillSpan.setAttribute('aria-hidden', 'true');
      btn.prepend(fillSpan);
    }
    btn.classList.add('hold');
  } else {
    /* 기존 레이아웃(세로 정렬된 봉인 버튼)을 감싸지 않고 진행률만 준다. */
    labelSpan = btn.querySelector('.cine__seal-label') || labelSpan;
  }

  // State
  let rafId = 0;
  let startTime = 0;
  let locked = false;
  let holding = false;
  let pointerId = null;

  const vibrate = (ms) => {
    if (!haptics) return;
    try { navigator.vibrate?.(ms); } catch {}
  };

  const setProgress = (p) => {
    btn.style.setProperty('--p', p.toFixed(3));
  };

  const cancel = () => {
    if (!holding) return;
    holding = false;
    btn.classList.remove('is-holding');
    btn.classList.add('is-releasing');
    setProgress(0);
    cancelAnimationFrame(rafId);
    setTimeout(() => btn.classList.remove('is-releasing'), 200);
    if (pointerId !== null) {
      try { btn.releasePointerCapture(pointerId); } catch {}
      pointerId = null;
    }
  };

  const tick = (now) => {
    if (!holding) return;
    const p = Math.min(1, (now - startTime) / duration);
    setProgress(p);
    if (p >= 1) {
      complete();
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  const complete = async () => {
    holding = false;
    btn.classList.remove('is-holding');
    cancelAnimationFrame(rafId);
    vibrate(20);
    setProgress(1);
    locked = true;
    try {
      await onComplete();
    } finally {
      locked = false;
    }
  };

  const onPointerDown = (e) => {
    if (locked || holding) return;
    if (e.button !== 0) return;
    if (!beforeStart()) return;
    e.preventDefault();
    pointerId = e.pointerId;
    try { btn.setPointerCapture(pointerId); } catch {}
    holding = true;
    startTime = performance.now();
    btn.classList.add('is-holding');
    btn.classList.remove('is-releasing');
    vibrate(10);
    rafId = requestAnimationFrame(tick);
  };

  const onPointerUp = (e) => {
    if (e.pointerId !== pointerId) return;
    cancel();
  };

  const onKeyDown = (e) => {
    if (locked || holding) return;
    if (e.repeat) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!beforeStart()) return;
      holding = true;
      startTime = performance.now();
      btn.classList.add('is-holding');
      btn.classList.remove('is-releasing');
      vibrate(10);
      rafId = requestAnimationFrame(tick);
    }
  };

  const onKeyUp = (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && holding) {
      cancel();
    }
  };

  const onBlur = () => {
    if (holding) cancel();
  };

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('pointerup', onPointerUp);
  btn.addEventListener('pointercancel', onPointerUp);
  btn.addEventListener('pointerleave', onPointerUp);
  btn.addEventListener('lostpointercapture', onPointerUp);
  btn.addEventListener('keydown', onKeyDown);
  btn.addEventListener('keyup', onKeyUp);
  btn.addEventListener('blur', onBlur);

  // API
  const api = {
    el: btn,
    lock() { locked = true; },
    unlock() { locked = false; },
    reset() {
      cancel();
      locked = false;
      holding = false;
      setProgress(0);
      btn.classList.remove('is-holding', 'is-releasing');
      btn.classList.remove('is-busy', 'is-success', 'is-fail', 'is-demo');
      if (labelSpan) labelSpan.textContent = labelSpan.dataset.original || '';
    },
    setLabel(text) {
      labelSpan.textContent = text;
    },
    setBusy(text) {
      btn.classList.add('is-busy');
      btn.classList.remove('is-success', 'is-fail');
      if (labelSpan) {
        labelSpan.textContent = '';
        const spin = document.createElement('span');
        spin.className = 'hold__spin';
        spin.setAttribute('aria-hidden', 'true');
        labelSpan.appendChild(spin);
        labelSpan.appendChild(document.createTextNode(text || labels.busy));
      }
      api.lock();
    },
    success(text) {
      btn.classList.add('is-success');
      btn.classList.remove('is-busy');
      const svg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
      if (labelSpan) labelSpan.innerHTML = svg + (text || labels.success);
    },
    fail(text) {
      btn.classList.add('is-fail');
      btn.classList.remove('is-busy');
      const svg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
      if (labelSpan) labelSpan.innerHTML = svg + (text || labels.fail);
    },
    demo() {
      if (REDUCED) return;
      btn.classList.add('is-demo');
      const start = performance.now();
      const animate = (now) => {
        const p = Math.min(1, (now - start) / duration);
        setProgress(p);
        if (p < 1) {
          requestAnimationFrame(animate);
        } else {
          setTimeout(() => {
            setProgress(0);
            btn.classList.remove('is-demo');
          }, 180);
        }
      };
      requestAnimationFrame(animate);
    },
    destroy() {
      cancel();
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointerup', onPointerUp);
      btn.removeEventListener('pointercancel', onPointerUp);
      btn.removeEventListener('pointerleave', onPointerUp);
      btn.removeEventListener('lostpointercapture', onPointerUp);
      btn.removeEventListener('keydown', onKeyDown);
      btn.removeEventListener('keyup', onKeyUp);
      btn.removeEventListener('blur', onBlur);
      btn.classList.remove('hold', 'is-holding', 'is-releasing', 'is-busy', 'is-success', 'is-fail', 'is-demo');
      btn.style.removeProperty('--p');
      if (fillSpan) fillSpan.remove();
      delete btn.__hold;
    }
  };

  // Store original label for reset
  if (labelSpan) labelSpan.dataset.original = labelSpan.textContent;

  btn.__hold = api;
  return api;
}
