const controllers = new WeakMap();
let styles;
let audio;
let master;
let voice;
let resuming;

function ensureStyles() {
  if (styles?.isConnected) return;
  styles = document.createElement('style');
  styles.textContent = `
    .gstage .pullcord {
      position: absolute; z-index: 3; top: 42px; right: 12px;
      display: grid; justify-items: center; align-content: start;
      width: 44px; min-height: 58px; padding: 0 0 8px;
      background: transparent; color: var(--brown, #6B3F2A); border: 0; cursor: pointer;
    }
    .gstage .pullcord:focus-visible { outline: 2px solid var(--pine, #2F7A4E); }
    .gstage .pullcord__cord {
      width: 1px; height: 28px; background: currentColor;
      transform-origin: top; transition: transform 180ms var(--ease-out, ease-out);
    }
    .gstage .pullcord__knob {
      width: 11px; height: 14px; border: 1px solid currentColor; border-radius: 3px;
      background: var(--gold, #E8B03C); transition: transform 180ms var(--ease-out, ease-out);
    }
    .gstage .pullcord.is-pulled .pullcord__cord { transform: scaleY(1.25); }
    .gstage .pullcord.is-pulled .pullcord__knob { transform: translateY(7px); }
    .gstage.is-lights-off .tree-svg :is(.bulb, .star-halo) { visibility: hidden; }
    @media (prefers-reduced-motion: reduce) {
      .gstage .pullcord__cord, .gstage .pullcord__knob { transition: none; }
    }
  `;
  document.head.appendChild(styles);
}

export function initPullCord({ cord, stage, storageKey = '', onToggle = () => {} }) {
  if (controllers.has(cord)) return controllers.get(cord);
  /* 스타일은 assets/css/motion-ux.css 가 맡는다 (중복 주입 금지) */

  let off = stage.classList.contains('is-lights-off');
  let pullTimer;
  let destroyed = false;
  if (storageKey) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === '0' || saved === '1') off = saved === '1';
    } catch {
      // 무대의 기존 상태를 유지한다.
    }
  }

  function render() {
    stage.classList.toggle('is-lights-off', off);
    cord.setAttribute('aria-pressed', String(!off));
    cord.setAttribute('aria-label', off ? '트리 조명 켜기' : '트리 조명 끄기');
  }

  function setOff(value) {
    if (destroyed) return;
    off = Boolean(value);
    render();
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, off ? '1' : '0');
      } catch {
        // 저장이 막혀도 조명은 바뀐다.
      }
    }
  }

  function onClick() {
    setOff(!off);
    clearTimeout(pullTimer);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cord.classList.add('is-pulled');
      pullTimer = setTimeout(() => cord.classList.remove('is-pulled'), 420);
    } else {
      cord.classList.remove('is-pulled');
    }
    clickTone(off);
    onToggle(!off);
  }

  const controller = {
    isOff: () => off,
    setOff,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(pullTimer);
      cord.classList.remove('is-pulled');
      cord.removeEventListener('click', onClick);
      controllers.delete(cord);
    },
  };
  render();
  cord.addEventListener('click', onClick);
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
    // 직전 음을 끊어 한 번에 하나만 재생한다.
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
    // 오디오를 사용할 수 없으면 무음으로 동작한다.
  }
}
