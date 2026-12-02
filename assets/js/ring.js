export function ringCounter(host, opts = {}) {
  if (!(host instanceof HTMLElement)) throw new TypeError('host must be HTMLElement');

  const {
    max = 600,
    warn = 0.9,
    size = 26,
    srLabel = ''
  } = opts;

  const C = 2 * Math.PI * 11; // circumference

  host.classList.add('ringcount');
  host.style.width = `${size}px`;
  host.style.height = `${size}px`;
  host.setAttribute('role', 'img');

  // Clear and build
  host.innerHTML = '';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 28 28');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');

  const track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('cx', '14');
  track.setAttribute('cy', '14');
  track.setAttribute('r', '11');
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', 'var(--line-2)');
  track.setAttribute('stroke-width', '2.6');

  const progress = document.createElementNS(svgNS, 'circle');
  progress.setAttribute('cx', '14');
  progress.setAttribute('cy', '14');
  progress.setAttribute('r', '11');
  progress.setAttribute('fill', 'none');
  progress.setAttribute('stroke', 'var(--ink-3)');
  progress.setAttribute('stroke-width', '2.6');
  progress.setAttribute('stroke-linecap', 'round');
  progress.setAttribute('stroke-dasharray', String(C));
  progress.setAttribute('stroke-dashoffset', String(C));
  progress.style.transform = 'rotate(-90deg)';
  progress.style.transformOrigin = '50% 50%';
  progress.style.transition = `stroke-dashoffset var(--dur-2) var(--ease-out), stroke var(--dur-2)`;

  svg.appendChild(track);
  svg.appendChild(progress);

  const num = document.createElement('span');
  num.className = 'ringcount__num';
  num.style.fontSize = `${size * 0.36}px`;
  num.style.fontVariantNumeric = 'tabular-nums';
  num.textContent = String(max);

  host.appendChild(svg);
  host.appendChild(num);

  let current = 0;

  const updateAria = (n) => {
    const remaining = Math.max(0, max - n);
    const parts = [];
    if (srLabel) parts.push(srLabel);
    parts.push(`${max}자 중 ${n}자, ${remaining}자 남음`);
    host.setAttribute('aria-label', parts.join(', '));
  };

  const set = (n) => {
    current = Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));
    const p = current / max;
    const offset = C * (1 - p);
    progress.setAttribute('stroke-dashoffset', String(offset));
    num.textContent = String(Math.max(0, max - current));

    host.classList.toggle('is-warn', p >= warn && p < 1);
    host.classList.toggle('is-full', p >= 1);

    updateAria(current);
  };

  const get = () => current;

  // Initial draw
  set(0);

  return { el: host, set, get, max };
}
