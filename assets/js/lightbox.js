let active;

const css = `
  body.no-scroll { overflow: hidden; }
  .lbox {
    position: fixed; inset: 0; z-index: 160; display: grid; place-items: center;
    box-sizing: border-box; padding: 16px; isolation: isolate;
    opacity: 0; transition: opacity 320ms var(--ease-out, ease-out);
  }
  .lbox.is-on { opacity: 1; }
  .lbox__scrim { position: absolute; inset: 0; background: rgb(17 17 17 / .65); }
  .lbox__card {
    position: relative; box-sizing: border-box; width: min(100%, 460px); margin: 0;
    max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px);
    overflow: auto; overscroll-behavior: contain; padding: 16px;
    background: var(--bg, #F7F6F2); color: var(--ink, #111);
    border: 1px solid var(--line, #DEDCD2); border-radius: var(--r-m, 3px);
    transform: scale(.96); transition: transform 320ms var(--ease-out, ease-out);
  }
  .lbox.is-on .lbox__card { transform: none; }
  .lbox.is-out, .lbox.is-out .lbox__card {
    transition-duration: 220ms; transition-timing-function: ease-in;
  }
  .lbox__tape {
    position: absolute; top: 5px; left: calc(50% - 28px); width: 56px; height: 17px;
    transform: rotate(-4deg); background: var(--gold-soft, #F7EDD8); pointer-events: none;
  }
  .lbox__frame { display: grid; place-items: center; background: var(--bg-soft, #F1EFE7); }
  .lbox__img { display: block; width: 100%; max-height: 62vh; object-fit: contain; }
  .lbox__art { display: grid; place-items: center; width: 100%; min-height: 120px; }
  .lbox__art > svg { max-width: 100%; max-height: 62vh; }
  .lbox__cap { display: grid; gap: 4px; padding-top: 12px; overflow-wrap: anywhere; }
  .lbox__name { font-family: var(--serif, serif); }
  .lbox__type { color: var(--ink-3, #5D5D56); font-size: .85em; }
  .lbox__cap > :empty { display: none; }
  .lbox__note {
    margin: 0; line-height: 1.5; max-height: 4.5em; white-space: pre-wrap;
    overflow: auto; overscroll-behavior: contain;
  }
  .lbox__x {
    position: absolute; top: 5px; right: 5px; width: 44px; height: 44px; padding: 0;
    border: 1px solid var(--line, #DEDCD2); border-radius: var(--r-m, 3px);
    background: var(--bg, #F7F6F2); color: var(--ink, #111); cursor: pointer;
  }
  .lbox :focus-visible { outline: 2px solid var(--pine, #2F7A4E); outline-offset: -2px; }
  @media (prefers-reduced-motion: reduce) {
    .lbox, .lbox .lbox__card { transition: none; }
  }
`;

function make(tag, className) {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

export function openLightbox({ photo = '', name = '', note = '', typeName = '', artSVG = '' }) {
  const body = document.body;
  const previousFocus = active ? active.previousFocus : document.activeElement;
  active?.finish(false);
  body.querySelectorAll('.lbox').forEach(el => el.remove());
  const wasLocked = body.classList.contains('no-scroll');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const box = make('div', 'lbox');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', '장식 사진 크게 보기');
  const scrim = make('div', 'lbox__scrim');
  scrim.setAttribute('data-close', '');
  const card = make('figure', 'lbox__card');
  const tape = make('span', 'lbox__tape');
  tape.setAttribute('aria-hidden', 'true');
  const frame = make('div', 'lbox__frame');
  if (photo) {
    const img = make('img', 'lbox__img');
    img.alt = name ? `${name}의 장식 사진` : '장식 사진';
    img.src = photo;
    frame.append(img);
  } else {
    const art = make('div', 'lbox__art');
    art.inert = true;
    art.innerHTML = artSVG;
    frame.append(art);
  }
  const cap = make('figcaption', 'lbox__cap');
  const label = make('b', 'lbox__name');
  label.textContent = name;
  const type = make('span', 'lbox__type');
  type.textContent = typeName;
  const message = make('p', 'lbox__note');
  message.textContent = note;
  if (note) message.tabIndex = 0;
  cap.append(label, type, message);
  const button = make('button', 'lbox__x');
  button.type = 'button';
  button.setAttribute('aria-label', '닫기');
  button.setAttribute('data-close', '');
  button.textContent = '✕';
  card.append(tape, frame, cap, button);
  box.append(scrim, card);
  const style = document.createElement('style');
  style.textContent = css;

  let openingFrame;
  let timer;
  let closing = false;
  let closed = false;

  function finish(restoreFocus = true) {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(openingFrame);
    clearTimeout(timer);
    box.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('focusin', onFocus, true);
    box.remove();
    style.remove();
    if (!wasLocked) body.classList.remove('no-scroll');
    active = undefined;
    if (restoreFocus && previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
  }

  function close() {
    if (closing || closed) return;
    closing = true;
    cancelAnimationFrame(openingFrame);
    if (reduced.matches) return finish();
    box.classList.add('is-out');
    box.classList.remove('is-on');
    timer = setTimeout(finish, 220);
  }

  function onClick(event) {
    if (event.target === scrim || event.target === button) close();
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const next = note && document.activeElement === button ? message : button;
      next.focus({ preventScroll: true });
    }
  }

  function onFocus(event) {
    if (!card.contains(event.target)) button.focus({ preventScroll: true });
  }

  active = { finish, previousFocus };
  box.addEventListener('click', onClick);
  /* 스타일은 assets/css/motion-ux.css 가 맡는다 (중복 주입 금지) */
  body.append(box);
  body.classList.add('no-scroll');
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('focusin', onFocus, true);
  button.focus({ preventScroll: true });
  if (reduced.matches) {
    box.classList.add('is-on');
  } else {
    // 첫 프레임에 초기 스타일을 확정한다.
    openingFrame = requestAnimationFrame(() => {
      openingFrame = requestAnimationFrame(() => box.classList.add('is-on'));
    });
  }
  return { close };
}
