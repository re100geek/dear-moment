const played = new Set();
const colors = ['#F4E2B8', '#E4BE74', '#A9C6DE', '#E3AFA4', '#FFFFFF'];
const css = `
  .snowburst { position: fixed; inset: 0; z-index: 150; overflow: hidden; pointer-events: none; }
  .snowburst > i {
    position: absolute; left: 50%; top: 34%; width: 12px; height: 12px;
    margin: -6px 0 0 -6px; opacity: 0; color: white; filter: drop-shadow(0 1px 2px rgba(70, 50, 30, .35));
    background:
      linear-gradient(currentColor, currentColor) center / 1px 100% no-repeat,
      linear-gradient(60deg, transparent 46%, currentColor 46% 54%, transparent 54%),
      linear-gradient(-60deg, transparent 46%, currentColor 46% 54%, transparent 54%);
    animation: snowFlakeBurst 1.9s linear var(--d) both;
  }
  @keyframes snowFlakeBurst {
    0% { opacity: 0; transform: scale(0.25); }
    9.473684% { opacity: 1; animation-timing-function: var(--ease-out, ease-out); }
    55% { opacity: var(--o); }
    100% { opacity: 0; transform: translate(var(--x), var(--y)) rotate(var(--r)) scale(var(--s)); }
  }
  @media (prefers-reduced-motion: reduce) {
    .snowburst > i { animation: none; }
  }
`;

export function snowBurst({ id = '', once = true } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const key = `hangru.snow.${id || 'x'}`;
  if (once) {
    if (played.has(key)) return;
    try {
      if (sessionStorage.getItem(key) === '1') return;
    } catch {
      // 저장이 막히면 현재 페이지에서만 기억한다.
    }
  }

  const burst = document.createElement('div');
  burst.className = 'snowburst';
  burst.setAttribute('aria-hidden', 'true');
  const style = document.createElement('style');
  style.textContent = css;
  burst.append(style);
  for (let i = 0; i < 34; i++) {
    const flake = document.createElement('i');
    flake.style.color = colors[i % colors.length];
    flake.style.setProperty('--x', `${Math.random() * 80 - 40}vw`);
    flake.style.setProperty('--y', `${Math.random() * 65 - 10}vh`);
    flake.style.setProperty('--r', `${Math.random() * 360}deg`);
    flake.style.setProperty('--d', `${Math.random() * 0.5}s`);
    flake.style.setProperty('--s', `${0.6 + Math.random() * 0.8}`);
    flake.style.setProperty('--o', `${0.5 + Math.random() * 0.5}`);
    burst.append(flake);
  }
  document.body.append(burst);
  if (once) {
    played.add(key);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // 메모리에 기록한 값으로 중복을 막는다.
    }
  }
  setTimeout(() => burst.remove(), 2400);
}
