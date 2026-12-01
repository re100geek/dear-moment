/* 디어모먼트 — gift page */

import {
  $, $$, esc, hashGift, decodeGift, encodeGift, countdown, OPEN_AT, parseDate,
  toast, sheet, copyText, shareLink, fileToPhoto, confettiBurst, REDUCED,
  fmtDate, relLabel, query, todayISO, josa
} from './core.js';
import { treeSVG, ORNAMENT_TYPES, ORNAMENT_META, ornamentSVG } from './tree.js';
import { buildLetter, buildQuiz, addressOf } from './letter.js';
import { openPlans } from './plans.js';
import { grantReplyCoupon } from './promos.js';
import { musicBox } from './audio.js';
import { track } from './analytics.js';
import { openSupport } from './support.js';

let gift = null;
let opened = false;
let revealSeen = false;

/* ---------------- boot ---------------- */
(async function boot() {
  const code = hashGift();
  if (!code) { fail(); return; }
  try {
    gift = await decodeGift(code);
    if (!gift || !gift.to) throw new Error('bad gift');
  } catch (e) { fail(); return; }

  revealSeen = sessionStorage.getItem('hangru.revealed.' + (gift.id || 'x')) === '1';
  opened = isOpen();

  document.title = `${gift.to}에게 가는 트리 — 디어모먼트`;
  track('visit');
  track('recipient_open');
  if (gift.plan === 'free') document.body.classList.add('is-free');

  paintIntro();
  paintTree();
  paintOrnaments();
  $("#loading").hidden = true;
  $("#page").hidden = false;

  if (opened) {
    showOpened({ animate: false });
    if (!revealSeen && !REDUCED) openReveal();
    else { $("#reveal").hidden = true; }
  } else {
    startCountdown();
  }
  bind();
})();

function fail() {
  $("#loading").hidden = true;
  $("#error").hidden = false;
}

function isOpen() {
  if (query('open') === '1225') return true;
  const d = parseDate(gift.openAt) || OPEN_AT;
  return Date.now() >= d.getTime();
}

/* ---------------- paint ---------------- */
function paintIntro() {
  $("#fromLine").textContent = `FROM ${gift.from || '익명'}`;
  $("#giftTitle").textContent = gift.title || `${gift.to}에게 가는 트리`;
  $("#whoPill").textContent = `${gift.to}의 트리`;
  const eps = (gift.episodes || []).filter(e => e.text);
  const photos = eps.filter(e => e.photo).length;
  $("#introLead").textContent = gift.plan === 'group'
    ? `${gift.from || '친구'}와 친구들이 함께 꾸민 트리입니다. ${gift.to}에게 가는 선물이에요.`
    : `${gift.from || '친구'}가 3분을 들여 만든 트리입니다. 12월 25일, 편지가 열립니다.`;
  $("#introMeta").innerHTML = [
    relLabel(gift.rel),
    `기억 ${eps.length}개`,
    photos ? `사진 ${photos}장` : '',
    `장식 ${(gift.ornaments || []).length}개`
  ].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('');
}

function paintTree(newIndex = -1) {
  const host = $("#treeHost");
  host.innerHTML = treeSVG({
    ornaments: gift.ornaments || [],
    open: opened,
    seed: gift.id || gift.to || 'gift',
    animate: true
  });
  if (newIndex >= 0) {
    const nodes = $$(".orn-wrap", host);
    const n = nodes[newIndex] || nodes[nodes.length - 1];
    if (n) {
      n.classList.add("is-new");
      requestAnimationFrame(() => {
        const r = n.getBoundingClientRect();
        confettiBurst(r.x + r.width / 2, r.y + r.height / 2, 12);
      });
    }
  }
  const who = new Set((gift.ornaments || []).map(o => o.by).filter(Boolean));
  $("#treeCap").textContent = `장식 ${(gift.ornaments || []).length}개 · ${who.size}명이 함께`;
  const pill = $("#ddayPill");
  const od = parseDate(gift.openAt) || OPEN_AT;
  if (opened) pill.textContent = `열림 · ${String(od.getMonth() + 1).padStart(2, "0")}.${String(od.getDate()).padStart(2, "0")}`;
  else {
    const c = countdown(parseDate(gift.openAt) || OPEN_AT);
    pill.textContent = c.open ? "오늘 개봉" : `D-${c.days}`;
  }
  $("#stage").classList.toggle("is-open", opened);
}

function paintOrnaments() {
  const list = $("#ornList");
  const orns = gift.ornaments || [];
  list.innerHTML = orns.map(o => {
    const meta = ORNAMENT_META[o.type] || ORNAMENT_META.bauble;
    const note = opened && o.note ? `<p class="orn-card__note">${esc(o.note)}</p>`
      : `<p class="orn-card__lock">🔒 25일에</p>`;
    return `<li class="orn-card">
      <div class="orn-card__icon"><svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(o.type)}</svg></div>
      <p class="orn-card__name">${esc(o.by || '친구')} · ${meta.name}</p>
      ${note}
    </li>`;
  }).join('');
  $("#ornDesc").textContent = opened
    ? `${orns.length}개의 장식이 걸려 있어요.`
    : `${orns.length}개의 장식이 걸려 있어요. 누가 무엇을 달았는지만 보입니다.`;
}

/* ---------------- countdown ---------------- */
let cdTimer = null;
function startCountdown() {
  const target = parseDate(gift.openAt) || OPEN_AT;
  const tick = () => {
    const c = countdown(target);
    $("#cdD").textContent = String(c.days).padStart(2, '0');
    $("#cdH").textContent = String(c.hours).padStart(2, '0');
    $("#cdM").textContent = String(c.mins).padStart(2, '0');
    $("#cdS").textContent = String(c.secs).padStart(2, '0');
    if (c.open && !opened) { opened = true; clearInterval(cdTimer); showOpened({ animate: true }); }
  };
  tick();
  cdTimer = setInterval(tick, 1000);
}

/* ---------------- opened view ---------------- */
function showOpened({ animate = true } = {}) {
  $("#sealed").hidden = true;
  $("#opened").hidden = false;
  opened = true;
  paintTree();

  const letter = gift.letter && gift.letter.trim() ? gift.letter : buildLetter(gift);
  const paras = letter.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const body = $("#letterBody");
  body.classList.toggle("anim", animate && !REDUCED);
  body.innerHTML = paras.map((p, i) => {
    const cls = /^[—–-]\s/.test(p) ? "is-sign" : /^P\.?\s?S\.?/i.test(p) ? "is-ps" : "";
    return `<p class="${cls}" style="--i:${i}">${esc(p).replace(/\n/g, "<br>")}</p>`;
  }).join("");
  $("#letterTo").textContent = addressOf(gift) + "에게";

  /* timeline */
  const eps = (gift.episodes || []).filter(e => e.text);
  $("#timeline").innerHTML = eps.map(e => `
    <li class="tl__item">
      <span class="tl__dot" aria-hidden="true"></span>
      <p class="tl__date">${e.date ? esc(fmtDate(e.date)) : "어느 날"}</p>
      <div class="tl__card">
        ${e.photo ? `<figure class="tl__photo"><img src="${e.photo}" alt="추억 사진" loading="lazy"></figure>` : ""}
        <p class="tl__text">${esc(e.text)}</p>
      </div>
    </li>`).join("") || '<li class="tiny">아직 담긴 기억이 없어요.</li>';

  renderQuiz();
  $("#musicBtn").hidden = false;
  if (gift.plan === "free") $("#musicBtn").classList.add("is-locked");
}

/* ---------------- quiz ---------------- */
let quizState = { qs: [], i: 0, score: 0, answered: false };

function renderQuiz() {
  const host = $("#quizHost");
  if (gift.plan === "free") {
    host.innerHTML = `<div class="q-result">
      <p class="q-result__t">퀴즈는 유료 요금제에 있어요</p>
      <p class="q-result__d">단건 프리미엄으로 바꾸면 이 편지에 맞춘 퀴즈가 열립니다.</p>
      <button type="button" class="btn btn--ink" style="margin-top:16px" data-upgrade>요금제 보기</button>
    </div>`;
    const b = host.querySelector("[data-upgrade]");
    if (b) b.addEventListener("click", () => openPlans({ selected: "single", reason: "추억 퀴즈와 BGM은 유료 요금제에 포함돼요." }));
    $("#quizDesc").textContent = "지금은 잠겨 있어요.";
    return;
  }
  quizState = { qs: buildQuiz(gift), i: 0, score: 0, answered: false };
  $("#quizDesc").textContent = `총 ${quizState.qs.length}문항. 다 맞히면 정답이에요.`;
  paintQ();
}

function paintQ() {
  const host = $("#quizHost");
  const { qs, i } = quizState;
  if (!qs.length) { host.innerHTML = '<p class="tiny">기억이 더 있으면 퀴즈가 만들어져요.</p>'; return; }
  if (i >= qs.length) {
    const total = qs.length;
    const msg = quizState.score === total ? "완벽해. 하나도 안 틀렸어."
      : quizState.score >= total - 1 ? "거의 다 맞혔어. 이 정도면 충분히 기억하고 있네."
        : "이 정도면… 25일에 다시 봐야겠다.";
    host.innerHTML = `<div class="q-result">
      <p class="q-result__score">${quizState.score}<span> / ${total}</span></p>
      <p class="q-result__t">${msg}</p>
      <p class="q-result__d">퀴즈는 여기까지예요.</p>
      <button type="button" class="btn btn--paper" style="margin-top:16px" id="retryQuiz">다시 풀기</button>
    </div>`;
    const r = host.querySelector("#retryQuiz");
    if (r) r.addEventListener("click", () => { quizState.i = 0; quizState.score = 0; quizState.answered = false; paintQ(); });
    return;
  }
  const q = qs[i];
  host.innerHTML = `<div class="q-card">
    <p class="q-num">Q${i + 1} / ${qs.length}</p>
    <p class="q-text">${esc(q.q)}</p>
    <div class="q-opts">${q.options.map((o, k) => `<button type="button" class="q-opt" data-k="${k}">${esc(o)}</button>`).join("")}</div>
    <div class="q-fb" aria-live="polite"></div>
  </div>`;
  quizState.answered = false;
  $$(".q-opt", host).forEach(btn => btn.addEventListener("click", () => answerQ(+btn.dataset.k)));
}

function answerQ(k) {
  if (quizState.answered) return;
  quizState.answered = true;
  const q = quizState.qs[quizState.i];
  const opts = $$(".q-opt", $("#quizHost"));
  const right = k === q.answer;
  if (right) quizState.score++;
  opts.forEach((b, idx) => {
    b.disabled = true;
    if (idx === q.answer) b.classList.add("is-right");
    else if (idx === k) b.classList.add("is-wrong");
    else b.classList.add("is-dim");
  });
  const fb = $(".q-fb", $("#quizHost"));
  fb.innerHTML = `<b>${right ? "맞았어." : "아쉽다."}</b> ${esc(right ? q.ok : q.no)}`;
  const next = document.createElement("button");
  next.type = "button";
  next.className = "btn btn--sm btn--ink q-next";
  next.textContent = quizState.i + 1 >= quizState.qs.length ? "결과 보기" : "다음 문제";
  next.addEventListener("click", () => { quizState.i++; paintQ(); });
  fb.appendChild(document.createElement("br"));
  fb.appendChild(next);
}

/* ---------------- reveal ---------------- */
function openReveal() {
  const r = $("#reveal");
  r.hidden = false;
  r.classList.remove("is-out");
  const btn = $("#openGift");
  const go = () => {
    if (btn.classList.contains("is-pop")) return;
    btn.classList.add("is-pop");
    burstCenter();
    setTimeout(() => {
      r.classList.add("is-out");
      markRevealed();
      setTimeout(() => { r.hidden = true; }, 650);
      showOpened({ animate: true });
      setTimeout(() => {
        const y = $("#letterCard").getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top: y, behavior: REDUCED ? "auto" : "smooth" });
      }, 500);
    }, 620);
  };
  btn.addEventListener("click", go);
  r.addEventListener("click", (e) => { if (e.target === r) go(); });
}

function markRevealed() {
  try { sessionStorage.setItem("hangru.revealed." + (gift.id || "x"), "1"); } catch (e) {}
}

function burstCenter() {
  if (REDUCED) return;
  const host = document.createElement("div");
  host.className = "reveal__burst";
  for (let i = 0; i < 26; i++) {
    const s = document.createElement("i");
    const a = (Math.PI * 2 * i) / 26 + Math.random() * 0.3;
    const d = 90 + Math.random() * 150;
    s.style.setProperty("--x", Math.cos(a) * d + "px");
    s.style.setProperty("--y", Math.sin(a) * d + "px");
    s.style.setProperty("--d", (Math.random() * 0.2).toFixed(2) + "s");
    if (i % 3 === 0) s.classList.add("gold");
    if (i % 5 === 0) s.classList.add("berry");
    host.appendChild(s);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 1600);
}

/* ---------------- snow ---------------- */
(function snow() {
  const host = $("#gSnow");
  if (!host || REDUCED) return;
  let html = "";
  for (let i = 0; i < 26; i++) {
    const dur = 10 + Math.random() * 14;
    const del = -Math.random() * 22;
    const size = Math.random() > 0.82 ? 6 + Math.random() * 4 : 2 + Math.random() * 3;
    html += `<i class="${size > 6 ? "big" : ""}" style="left:${(Math.random() * 100).toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--del:${del.toFixed(1)}s;--drift:${(Math.random() * 50 - 25).toFixed(0)}px;opacity:${(0.25 + Math.random() * 0.5).toFixed(2)}"></i>`;
  }
  host.innerHTML = html;
})();

/* ---------------- interactions ---------------- */
function bind() {
  $("#shareBtn").addEventListener("click", shareGift);
  const sb = $("#supportBtn");
  if (sb) sb.addEventListener("click", openSupport);
  $("#previewBtn").addEventListener("click", () => {
    markRevealedReset();
    const url = location.pathname + "?open=1225" + location.hash;
    location.href = url;
  });
  $("#addOrn").addEventListener("click", openOrnSheet);
  $("#replyBtn").addEventListener("click", () => {
    track('reply_create_click');
    grantReplyCoupon();
    location.href = "create.html?coupon=reply";
  });
  $("#musicBtn").addEventListener("click", () => {
    if (gift.plan === "free") {
      openPlans({ selected: "single", reason: "뮤직박스 BGM은 유료 요금제에 포함돼요." });
      return;
    }
    const on = musicBox.toggle();
    const b = $("#musicBtn");
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "음악 끄기" : "음악 켜기");
    toast(on ? "뮤직박스를 켰어요" : "음악을 껐어요");
  });
}

function markRevealedReset() {
  try { sessionStorage.removeItem("hangru.revealed." + (gift.id || "x")); } catch (e) {}
}

async function currentUrl() {
  const code = await encodeGift(gift);
  const base = location.href.split("#")[0].split("?")[0];
  return base + "#gift=" + code;
}

async function shareGift() {
  const url = await currentUrl();
  if (navigator.share) {
    const r = await shareLink(url, `${gift.to}에게 가는 트리`, "12월 25일에 열리는 선물이야.");
    if (r === "copied") toast("링크를 복사했어요");
    return;
  }
  sheet({
    title: "선물 링크",
    body: `<p class="tiny" style="margin-bottom:12px">이 링크를 그대로 보내면 돼요.</p>
      <div class="share-url--short">${esc(url.slice(0, 58))}…<br><span class="tiny">전체 링크 ${Math.round(url.length / 1024)}KB</span></div>`,
    foot: `<button type="button" class="btn btn--ink btn--block" id="cp">링크 복사</button>`
  }).el.querySelector("#cp").addEventListener("click", async () => {
    await copyText(url);
    toast("링크를 복사했어요");
  });
}

/* ---------------- ornament sheet ---------------- */
function openOrnSheet() {
  let type = ORNAMENT_TYPES[Math.floor(Math.random() * ORNAMENT_TYPES.length)];
  let photo = "";
  const s = sheet({
    title: "내 추억 오너먼트 달기",
    body: `
      <p class="tiny" style="margin-bottom:14px">트리에 장식 하나가 늘어나요. 사진과 한마디는 25일에 함께 열립니다.</p>
      <div class="field">
        <label class="label" for="ornBy">이름 <span class="hint">트리에 이 이름으로 걸려요</span></label>
        <input class="input" id="ornBy" type="text" maxlength="12" placeholder="예) 하늘" value="">
      </div>
      <div class="field">
        <label class="label" for="ornNote">한마디 <span class="hint">선택 · 25일에 열려요</span></label>
        <textarea class="textarea" id="ornNote" maxlength="80" placeholder="지우야, 그날 빵 반쪽은 진짜 컸다." style="min-height:78px"></textarea>
      </div>
      <div class="field">
        <span class="label">장식 고르기</span>
        <div class="orn-pick" id="ornPick">
          ${ORNAMENT_TYPES.map(t => `<button type="button" class="orn-pick__btn" data-t="${t}" aria-pressed="${t === type}"><svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(t)}</svg><span>${ORNAMENT_META[t].name}</span></button>`).join("")}
        </div>
      </div>
      <div class="field">
        <span class="label">사진 <span class="hint">선택</span></span>
        <button type="button" class="photo-slot" id="ornPhoto" aria-label="사진 추가" style="width:100%;aspect-ratio:auto;height:96px;flex-direction:row;gap:10px">+ 사진</button>
      </div>
      <p class="tiny">친구가 단 장식은 이 링크에 담깁니다. 달고 나서 <b>새 링크</b>를 단체방에 다시 공유하면 트리가 계속 자라요.</p>
    `,
    foot: `<button type="button" class="btn btn--ink btn--block" id="ornSave">트리에 달기</button>`
  });

  s.el.querySelector("#ornPick").addEventListener("click", e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    type = b.dataset.t;
    $$("[data-t]", s.el).forEach(x => x.setAttribute("aria-pressed", String(x.dataset.t === type)));
  });
  s.el.querySelector("#ornPhoto").addEventListener("click", () => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      try {
        const p = await fileToPhoto(f, 380, 0.6);
        photo = p.src;
        const slot = s.el.querySelector("#ornPhoto");
        slot.innerHTML = `<img src="${photo}" alt="" style="position:static;width:84px;height:84px;object-fit:cover;border-radius:8px"> 담김`;
      } catch (e) { toast("사진을 읽지 못했어요"); }
      finally { inp.remove(); }
    });
    inp.click();
  });
  s.el.querySelector("#ornSave").addEventListener("click", async () => {
    const by = s.el.querySelector("#ornBy").value.trim() || gift.to || "친구";
    const note = s.el.querySelector("#ornNote").value.trim();
    gift.ornaments = gift.ornaments || [];
    gift.ornaments.push({ type, by, note, photo, at: todayISO() });
    s.close();
    paintTree(gift.ornaments.length - 1);
    paintOrnaments();
    $("#ornaments").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
    toast(`${ORNAMENT_META[type].name}을 달았어요`);
    const url = await currentUrl();
    history.replaceState(null, "", "#gift=" + url.split("#gift=")[1]);
    setTimeout(() => showOrnDone(url, type), 700);
  });
}

function showOrnDone(url, type) {
  sheet({
    title: "장식이 달렸어요",
    body: `
      <p class="tiny" style="margin-bottom:12px">트리에 <b>${ORNAMENT_META[type].name}</b>이 하나 늘었어요. 이 링크에 담겼습니다.</p>
      <div class="share-url--short">${esc(url.slice(0, 58))}…<br><span class="tiny">전체 링크 ${Math.round(url.length / 1024)}KB</span></div>
      <p class="share-note" style="margin-top:14px">서버가 없는 MVP라서, 친구가 단 장식은 <b>새 링크</b>로 만들어져요. 이 링크를 단체방에 다시 공유하면 모두의 트리가 됩니다.</p>`,
    foot: `<button type="button" class="btn btn--ink btn--block" id="ornCopy">새 링크 복사</button>`
  }).el.querySelector("#ornCopy").addEventListener("click", async () => {
    await copyText(url);
    toast("새 링크를 복사했어요");
  });
}
