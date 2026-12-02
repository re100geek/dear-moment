// assets/js/letterbook.js
export function mountLetterBook(bodyEl, paras, opts = {}) {
  const { id = '', lines = 12 } = opts;
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. 스타일 측정
  const cs = getComputedStyle(bodyEl);
  const fontSize = parseFloat(cs.fontSize) || 16;
  const lineH = cs.lineHeight !== 'normal'
    ? parseFloat(cs.lineHeight)
    : fontSize * 1.9;
  const pageH = lineH * lines;
  const width = bodyEl.clientWidth;

  // 원래 문단 백업 (destroy용)
  const originalHTML = bodyEl.innerHTML;
  const originalClasses = [...bodyEl.classList];

  // 2. 컨테이너 구성
  bodyEl.classList.add('lbook-host');
  bodyEl.innerHTML = '';
  const lbook = document.createElement('div');
  lbook.className = 'lbook';
  lbook.style.setProperty('--lbook-lh', `${lineH}px`);
  lbook.style.setProperty('--lbook-h', `${pageH}px`);
  bodyEl.appendChild(lbook);

  // 3. 측정용 div (화면 밖)
  const measure = document.createElement('div');
  measure.style.cssText = `
    position:absolute; left:-9999px; top:0; visibility:hidden;
    width:${width}px; font:${cs.font}; line-height:${lineH}px;
    white-space:pre-wrap; word-break:keep-all; overflow:hidden;
  `;
  document.body.appendChild(measure);

  // 문단 높이 = 글자 상자 + 아래 여백 (여백을 빼면 페이지 끝에서 문장이 잘린다)
  function measureP(p, isFirst) {
    const cs2 = getComputedStyle(p);
    const mb = parseFloat(cs2.marginBottom) || 0;
    const mt = isFirst ? 0 : (parseFloat(cs2.marginTop) || 0);
    return p.offsetHeight + mb + mt;
  }

  // 문단 분할 헬퍼
  function splitTextToChunks(text, maxH) {
    measure.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = text;
    measure.appendChild(p);
    if (measureP(p, true) <= maxH) return [text];

    // 문장 단위 분할
    const sentences = text.split(/(?<=[.!?…])\s+/);
    const chunks = [];
    let current = '';
    for (const s of sentences) {
      const test = current ? current + ' ' + s : s;
      p.textContent = test;
      if (measureP(p, true) > maxH && current) {
        chunks.push(current);
        current = s;
      } else {
        current = test;
      }
    }
    if (current) chunks.push(current);

    // 그래도 긴 조각은 어절 단위로
    const final = [];
    for (const chunk of chunks) {
      p.textContent = chunk;
      if (measureP(p, true) <= maxH) {
        final.push(chunk);
        continue;
      }
      const words = chunk.split(/(\s+)/);
      let cur = '';
      for (const w of words) {
        const test = cur + w;
        p.textContent = test;
        if (measureP(p, true) > maxH && cur) {
          final.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) final.push(cur);
    }
    return final;
  }

  // 4. 페이지 나누기
  const pages = [];
  let currentPage = [];
  let currentH = 0;

  for (let i = 0; i < paras.length; i++) {
    const { text, cls } = paras[i];
    const isSign = cls === 'is-sign';
    const isPS = cls === 'is-ps';
    const isSpecial = isSign || isPS;

    // 문단을 페이지에 맞게 분할
    const chunks = splitTextToChunks(text, pageH);

    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci];
      measure.innerHTML = '';
      const p = document.createElement('p');
      p.textContent = chunk;
      if (cls) p.className = cls;
      measure.appendChild(p);
      const h = measureP(p, currentPage.length === 0);

      // 특수 블록(is-sign, is-ps)은 가능하면 현재 페이지에 유지
      if (isSpecial && ci === 0 && currentH + h > pageH && currentPage.length > 0) {
        // 현재 페이지 마무리, 새 페이지로
        pages.push(currentPage);
        currentPage = [];
        currentH = 0;
      }

      if (currentH + h > pageH && currentPage.length > 0) {
        pages.push(currentPage);
        currentPage = [];
        currentH = 0;
      }

      currentPage.push({ text: chunk, cls });
      currentH += h;
    }
  }
  if (currentPage.length) pages.push(currentPage);

  measure.remove();

  // 5. 페이지 DOM 생성
  const pageEls = pages.map((pageParas, pi) => {
    const section = document.createElement('section');
    section.className = 'lbook__page' + (pi === 0 ? ' is-active' : '');
    section.setAttribute('aria-hidden', pi !== 0);
    section.style.height = `${pageH}px`;

    const inner = document.createElement('div');
    inner.className = 'lbook__in';
    pageParas.forEach((para, idx) => {
      const p = document.createElement('p');
      p.textContent = para.text;
      if (para.cls) p.className = para.cls;
      p.style.setProperty('--i', idx);
      inner.appendChild(p);
    });
    section.appendChild(inner);
    lbook.appendChild(section);
    return section;
  });

  // 6. 네비게이션 (2페이지 이상일 때만)
  let nav = null;
  let index = 0;
  const total = pageEls.length;
  if (total === 1) lbook.classList.add('is-single');

  function updateNav() {
    if (!nav) return;
    const prevBtn = nav.querySelector('[data-dir="prev"]');
    const nextBtn = nav.querySelector('[data-dir="next"]');
    const counter = nav.querySelector('.lbook-nav__no');
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === total - 1;
    counter.textContent = `${index + 1} / ${total}`;
  }

  function setPage(newIndex, dir = 0) {
    if (newIndex < 0 || newIndex >= total || newIndex === index) return;
    if (turning) return;
    turning = true;

    const from = pageEls[index];
    const to = pageEls[newIndex];
    const isNext = newIndex > index;

    to.classList.add('is-active');
    to.setAttribute('aria-hidden', 'false');

    if (REDUCED || total === 1) {
      from.classList.remove('is-active');
      from.setAttribute('aria-hidden', 'true');
      index = newIndex;
      updateNav();
      turning = false;
      return;
    }

    // 플립 애니메이션
    from.classList.add(isNext ? 'is-turn-next' : 'is-turn-prev');
    to.style.transformOrigin = isNext ? 'left center' : 'right center';

    const dur = 520;
    setTimeout(() => {
      from.classList.remove('is-active', 'is-turn-next', 'is-turn-prev');
      from.setAttribute('aria-hidden', 'true');
      from.style.transformOrigin = '';
      to.style.transformOrigin = '';
      index = newIndex;
      updateNav();
      turning = false;
    }, dur);
  }

  if (total > 1) {
    nav = document.createElement('div');
    nav.className = 'lbook-nav';
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', '편지 페이지');
    nav.innerHTML = `
      <button class="lbook-nav__btn" data-dir="prev" aria-label="이전 페이지" disabled>‹</button>
      <span class="lbook-nav__no" aria-live="polite">1 / ${total}</span>
      <button class="lbook-nav__btn" data-dir="next" aria-label="다음 페이지">›</button>
    `;
    bodyEl.parentNode.insertBefore(nav, bodyEl.nextSibling);

    nav.addEventListener('click', e => {
      const btn = e.target.closest('[data-dir]');
      if (!btn) return;
      const dir = btn.dataset.dir;
      if (dir === 'prev') setPage(index - 1, -1);
      else setPage(index + 1, 1);
    });
  }

  // 7. 키보드 네비게이션
  function onKey(e) {
    if (total <= 1) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPage(index - 1, -1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setPage(index + 1, 1); }
  }
  lbook.addEventListener('keydown', onKey);

  // 8. 스와이프
  let startX = 0, startY = 0, turning = false;
  lbook.style.touchAction = 'pan-y';

  lbook.addEventListener('pointerdown', e => {
    if (turning || total <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // 텍스트 선택 중이면 무시
    if (window.getSelection().toString().length) return;
    startX = e.clientX;
    startY = e.clientY;
  }, { passive: true });

  lbook.addEventListener('pointerup', e => {
    if (turning || total <= 1) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) setPage(index - 1, -1);
      else setPage(index + 1, 1);
    }
  }, { passive: true });

  // 9. destroy
  function destroy() {
    lbook.remove();
    if (nav) nav.remove();
    bodyEl.classList.remove('lbook-host');
    // 원래 클래스 복원
    bodyEl.className = originalClasses.join(' ');
    bodyEl.innerHTML = originalHTML;
    lbook.removeEventListener('keydown', onKey);
  }

  return {
    pages: total,
    get index() { return index; },
    go: (i) => setPage(i, i > index ? 1 : -1),
    next: () => setPage(index + 1, 1),
    prev: () => setPage(index - 1, -1),
    destroy
  };
}
