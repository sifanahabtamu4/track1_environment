/* Athar first-use guide: a few swipe cards that point at the real buttons.
 * Shown once per role (leading or following), right after the language and role screens.
 * Open it again with the ? button next to the language switch, or add ?guide=1 to the address (for demos).
 * Self-contained: needs only window.ATHAR2 (app.js) and window.ATHAR_T (i18n.js); styles are injected below. */
(function () {
  'use strict';
  const A2 = window.ATHAR2; if (!A2 || !window.ATHAR_T) return;
  const S = A2.S, $ = (i) => document.getElementById(i);
  const T = (k) => window.ATHAR_T[S.lang][k] || window.ATHAR_T.en[k] || k, ar = () => S.lang === 'ar';
  const store = { get(k, d) { try { const v = localStorage.getItem('athar2.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('athar2.' + k, JSON.stringify(v)); } catch (e) {} } };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- words (Arabic to be checked by a native speaker)
  Object.assign(window.ATHAR_T.en, {
    g_skip: 'Skip', g_next: 'Next', g_back: 'Back', g_done: 'Let’s go', g_read: 'Read aloud', g_help: 'How to use Athar', g_of: '{i} of {n}',
    g_l1t: 'Choose how you travel', g_l1b: 'Go: to a place on roads. Desert: draw a route or pick an official trail. Practice: try Athar on a pretend field.',
    g_l2t: 'Say where you are going', g_l2b: 'Type a place. Athar finds the way and checks it for protected plants.',
    g_l3t: 'Draw or mark', g_l3b: 'Draw your desert route with one finger. You can also mark plants, no-entry areas and dunes you know.',
    g_l4t: 'Green means protected plants', g_l4b: 'If your route crosses them, Athar suggests a short way round. You choose: use it or keep yours. Then share it with your convoy by QR code.',
    g_l5t: 'Drive, listen, report', g_l5b: 'Tap Watch it to preview, then Start. Athar warns you by voice. Use the flag to report damage or new tracks.',
    g_f1t: 'Your leader’s route', g_f1b: 'The blue line is the route your leader checked. Stay on it to keep off protected plants.',
    g_f2t: 'See where you are', g_f2b: 'Tap here to show your position and follow it on the map.',
    g_f3t: 'Listen for warnings', g_f3b: 'Athar speaks when plants are ahead or when you leave the route. Keep the sound on.',
    g_f4t: 'Report what you see', g_f4b: 'Use the flag to report damaged plants, new tyre tracks or litter, with a photo.',
    g_end: 'Open this guide again any time with the ? button at the top.',
  });
  Object.assign(window.ATHAR_T.ar, {
    g_skip: 'تخطٍّ', g_next: 'التالي', g_back: 'السابق', g_done: 'لنبدأ', g_read: 'اقرأ بصوت عالٍ', g_help: 'كيف تستخدم أثر', g_of: '{i} من {n}',
    g_l1t: 'اختر طريقة تنقلك', g_l1b: 'انطلق: إلى مكان عبر الطرق. الصحراء: ارسم مساراً أو اختر مساراً رسمياً. تدريب: جرّب أثر في ميدان تجريبي.',
    g_l2t: 'حدّد وجهتك', g_l2b: 'اكتب اسم المكان. يجد أثر الطريق ويفحصه بحثاً عن النباتات المحمية.',
    g_l3t: 'ارسم أو حدّد', g_l3b: 'ارسم مسارك الصحراوي بإصبع واحد. ويمكنك أيضاً تحديد النباتات والمناطق الممنوعة والكثبان التي تعرفها.',
    g_l4t: 'الأخضر يعني نباتات محمية', g_l4b: 'إذا عبر مسارك فوقها، يقترح أثر طريقاً قصيراً حولها. القرار لك: استخدمه أو أبقِ طريقك. ثم شاركه مع قافلتك برمز QR.',
    g_l5t: 'قُد واستمع وأبلغ', g_l5b: 'اضغط «شاهد» للمعاينة ثم «ابدأ». ينبهك أثر بالصوت. استخدم العلم للإبلاغ عن ضرر أو آثار جديدة.',
    g_f1t: 'مسار القائد', g_f1b: 'الخط الأزرق هو المسار الذي فحصه القائد. ابقَ عليه لتبتعد عن النباتات المحمية.',
    g_f2t: 'اعرف موقعك', g_f2b: 'اضغط هنا لإظهار موقعك ومتابعته على الخريطة.',
    g_f3t: 'استمع للتنبيهات', g_f3b: 'يتكلم أثر عندما تقترب من النباتات أو تبتعد عن المسار. أبقِ الصوت مفعّلاً.',
    g_f4t: 'أبلغ عمّا تراه', g_f4b: 'استخدم العلم للإبلاغ عن نباتات متضررة أو آثار إطارات جديدة أو نفايات، مع صورة.',
    g_end: 'افتح هذا الدليل في أي وقت بزر ؟ في الأعلى.',
  });

  // ---------------------------------------------------------------- the cards: target = element id to point at (none = centred card with a picture)
  const STEPS = {
    lead: [{ k: 'l1', t: 'modeOrb' }, { k: 'l2', t: 'fields' }, { k: 'l3', t: 'addOrb' }, { k: 'l4', ill: 'plants' }, { k: 'l5', t: 'cRep' }],
    follow: [{ k: 'f1', ill: 'route' }, { k: 'f2', t: 'cLoc' }, { k: 'f3', ill: 'voice' }, { k: 'f4', t: 'cRep' }],
  };
  /* Small drawings in the map's own colours, so the card shows what the user will actually see. */
  const HATCH = '<defs><pattern id="gH" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#d6e4c4"/><path d="M0 0v8" stroke="#1c5a18" stroke-width="2.500"/></pattern></defs>';
  const ILL = {
    plants: `<svg viewBox="0 0 320 120" role="img" aria-hidden="true">${HATCH}<rect width="320" height="120" fill="#efe3c8"/>
      <path d="M118 28c30-12 70-8 88 12s14 52-12 62-70 6-86-14-18-48 10-60z" fill="url(#gH)" stroke="#1c5a18" stroke-width="2"/>
      <path d="M20 70H300" stroke="#6f7c78" stroke-width="5" stroke-linecap="round"/><path d="M112 70H214" stroke="#e0203b" stroke-width="6" stroke-linecap="round"/>
      <path d="M20 70h64c16 0 16-62 44-62h76c28 0 28 62 44 62h52" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M20 70h64c16 0 16-62 44-62h76c28 0 28 62 44 62h52" fill="none" stroke="#1769ff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="20" cy="70" r="7" fill="#12231f"/><circle cx="300" cy="70" r="7" fill="#12231f"/></svg>`,
    route: `<svg viewBox="0 0 320 120" role="img" aria-hidden="true">${HATCH}<rect width="320" height="120" fill="#efe3c8"/>
      <path d="M210 70c18-10 44-6 50 10s-10 30-32 28-34-28-18-38z" fill="url(#gH)" stroke="#1c5a18" stroke-width="2"/>
      <path d="M24 96C80 96 90 30 150 34s70 40 90-8 40-10 56-10" fill="none" stroke="#1769ff" stroke-width="7" stroke-linecap="round"/>
      <circle cx="96" cy="66" r="11" fill="#fff" stroke="#1769ff" stroke-width="4"/><circle cx="96" cy="66" r="4" fill="#1769ff"/></svg>`,
    voice: `<svg viewBox="0 0 320 120" role="img" aria-hidden="true"><rect width="320" height="120" fill="#efe3c8"/>
      <path d="M92 48v24h18l24 20V28l-24 20z" fill="#0b7a5c"/><path d="M148 44a22 22 0 0 1 0 32M160 32a38 38 0 0 1 0 56" fill="none" stroke="#0b7a5c" stroke-width="6" stroke-linecap="round"/>
      <rect x="186" y="36" width="112" height="48" rx="14" fill="#fff"/><path d="M196 60h70" stroke="#b86e00" stroke-width="6" stroke-linecap="round"/><path d="M196 46h40" stroke="#12231f" stroke-width="6" stroke-linecap="round" opacity=".35"/><path d="M196 74h52" stroke="#12231f" stroke-width="6" stroke-linecap="round" opacity=".35"/></svg>`,
  };

  // ---------------------------------------------------------------- styles
  const css = document.createElement('style');
  css.textContent = `
#guide{position:fixed;inset:0;z-index:90;touch-action:none}
#guide[hidden]{display:none}
#guide .g-dim{position:absolute;inset:0;background:rgba(8,20,17,.58)}
#guide .g-ring{position:absolute;border-radius:999px;box-shadow:0 0 0 4px #fff,0 0 0 9999px rgba(8,20,17,.58);transition:all .35s var(--out,ease);pointer-events:none}
#guide.has-ring .g-dim{background:transparent}
#guide .g-ring::after{content:'';position:absolute;inset:-10px;border-radius:inherit;border:3px solid #fff;opacity:0;animation:gPulse 1.8s ease-out infinite}
@keyframes gPulse{0%{opacity:.9;transform:scale(.92)}100%{opacity:0;transform:scale(1.18)}}
#guide .g-card{position:absolute;left:50%;transform:translateX(-50%);width:min(420px,calc(100vw - 24px));background:var(--solid,#fff);color:var(--ink,#12231f);border:1px solid var(--edge,transparent);border-radius:24px;padding:16px 16px 14px;box-shadow:0 12px 40px rgba(0,0,0,.3);touch-action:pan-y}
#guide .g-card.bottom{bottom:calc(14px + var(--sb,0px))}
#guide .g-card.top{top:calc(14px + var(--st,0px))}
#guide .g-card.mid{top:50%;transform:translate(-50%,-50%)}
#guide .g-card{max-height:calc(100vh - 28px);overflow:auto}
#guide .g-card.side-l,#guide .g-card.side-r{top:50%;transform:translateY(-50%);width:min(420px,calc(50vw - 30px))}
#guide .g-card.side-l{left:14px}#guide .g-card.side-r{left:auto;right:14px}
body:has(#guide:not([hidden])) #toast{visibility:hidden}
@media (max-height:520px){#guide .g-card .g-pic svg{height:70px}#guide .g-card{padding:12px 14px 10px}#guide h3{font-size:18px}#guide p{font-size:15px}#guide .g-dots{margin:8px 0 6px}#guide .g-row button{min-height:42px}}
#guide .g-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:var(--mut,#51645f)}
#guide .g-head button{font:inherit;font-weight:700;color:var(--green,#0b7a5c);background:none;border:0;padding:8px 4px;min-height:40px;cursor:pointer}
#guide .g-pic{display:block;width:100%;border-radius:16px;margin:6px 0 10px;overflow:hidden;background:#efe3c8;line-height:0}#guide .g-pic svg{display:block;width:100%;height:auto}
#guide h3{margin:4px 0 6px;font-size:21px;line-height:1.25;color:var(--ink,#12231f)}
#guide p{margin:0;font-size:16px;line-height:1.5;color:var(--ink,#12231f)}
#guide .g-end{margin-top:10px;font-size:14px;color:var(--mut,#51645f)}
#guide .g-dots{display:flex;justify-content:center;gap:7px;margin:14px 0 10px}
#guide .g-dots i{width:8px;height:8px;border-radius:50%;background:var(--line,rgba(18,35,31,.2));transition:all .25s}
#guide .g-dots i.on{width:22px;border-radius:4px;background:var(--green,#0b7a5c)}
#guide .g-row{display:flex;gap:10px}
#guide .g-row button{flex:1;min-height:48px;border-radius:14px;font:inherit;font-size:16px;font-weight:700;border:0;cursor:pointer}
#guide .g-back{background:var(--fill,rgba(18,35,31,.07));color:var(--ink,#12231f)}
#guide .g-next{background:var(--green,#0b7a5c);color:#fff}
#guide .g-read{display:inline-flex;align-items:center;gap:6px}
#guide .g-read svg{width:18px;height:18px}
#guide .g-body{transition:opacity .2s,transform .2s}
#guide .g-body.out{opacity:0;transform:translateX(var(--gx,-24px))}
#guide :focus-visible{outline:3px solid var(--blue,#1769ff);outline-offset:2px}
#guideBtn{display:grid;place-items:center;width:40px;height:40px;padding:0;border-radius:50%;font-weight:800;font-size:18px;color:var(--green,#0b7a5c);background:none;border:0;cursor:pointer}
@media(prefers-reduced-motion:reduce){#guide .g-ring,#guide .g-body{transition:none}#guide .g-ring::after{animation:none}}`;
  document.head.appendChild(css);

  // ---------------------------------------------------------------- the overlay
  const g = document.createElement('div'); g.id = 'guide'; g.hidden = true; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true');
  g.innerHTML = '<div class="g-dim"></div><div class="g-ring" hidden></div><section class="g-card" aria-live="polite"><div class="g-head"><span class="g-count"></span><span><button class="g-read"></button><button class="g-skip"></button></span></div><div class="g-body"></div><div class="g-dots" aria-hidden="true"></div><div class="g-row"><button class="g-back"></button><button class="g-next"></button></div></section>';
  document.body.appendChild(g);
  const ring = g.querySelector('.g-ring'), card = g.querySelector('.g-card'), bodyEl = g.querySelector('.g-body');
  let role = 'lead', i = 0, steps = STEPS.lead, lastFocus = null;
  const SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a7.500 7.500 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function visible(el) { if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight ? r : null; }
  function render(dir) {
    const s = steps[i], last = i === steps.length - 1, n = steps.length;
    g.dir = card.dir = ar() ? 'rtl' : 'ltr';
    g.querySelector('.g-count').textContent = T('g_of').replace('{i}', i + 1).replace('{n}', n);
    g.querySelector('.g-read').innerHTML = SPK + T('g_read'); g.querySelector('.g-skip').textContent = T('g_skip');
    const back = g.querySelector('.g-back'); back.textContent = T('g_back'); back.style.visibility = i ? 'visible' : 'hidden';
    g.querySelector('.g-next').textContent = last ? T('g_done') : T('g_next');
    g.querySelector('.g-dots').innerHTML = steps.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
    const paint = () => { bodyEl.innerHTML = (s.ill ? `<div class="g-pic">${ILL[s.ill]}</div>` : '') + `<h3 id="gT">${T('g_' + s.k + 't')}</h3><p>${T('g_' + s.k + 'b')}</p>` + (last ? `<p class="g-end">${T('g_end')}</p>` : ''); g.setAttribute('aria-labelledby', 'gT'); place(); };
    if (dir && !RM) { bodyEl.style.setProperty('--gx', (dir > 0 ? -24 : 24) * (ar() ? -1 : 1) + 'px'); bodyEl.classList.add('out'); setTimeout(() => { paint(); bodyEl.classList.remove('out'); }, 160); } else paint();
    place();
  }
  /* Point at the real button, or centre the card when there is nothing to point at. The card goes above or below the button;
   * if that would cover it or not fit (a phone held sideways), it goes beside it instead. */
  function place() {
    const s = steps[i], r = s.t ? visible($(s.t)) : null;
    g.classList.toggle('has-ring', !!r); ring.hidden = !r;
    card.classList.remove('top', 'bottom', 'mid', 'side-l', 'side-r');
    if (!r) return card.classList.add('mid');
    const pad = 8, sq = r.width < 90 && r.height < 90, w = r.width + pad * 2, h = r.height + pad * 2;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: w + 'px', height: h + 'px', borderRadius: sq ? '999px' : '22px' });
    card.classList.add(r.top + r.height / 2 > innerHeight / 2 ? 'top' : 'bottom');
    const c = card.getBoundingClientRect(), hit = !(r.right + pad < c.left || r.left - pad > c.right || r.bottom + pad < c.top || r.top - pad > c.bottom);
    if (hit || c.top < 0 || c.bottom > innerHeight) { card.classList.remove('top', 'bottom'); card.classList.add(r.left + r.width / 2 > innerWidth / 2 ? 'side-l' : 'side-r'); }
  }
  function go(d) { const j = i + d; if (j < 0) return; if (j >= steps.length) return close(true); i = j; render(d); }
  function open(r, force) {
    role = r === 'follow' ? 'follow' : 'lead'; steps = STEPS[role]; i = 0;
    if (!force && store.get('guideDone_' + role, false)) return;
    lastFocus = document.activeElement; const tst = $('toast'); if (tst) tst.hidden = true; g.hidden = false; render(0); g.querySelector('.g-next').focus({ preventScroll: true });
  }
  function close(finished) { g.hidden = true; store.set('guideDone_' + role, true); try { speechSynthesis.cancel(); } catch (e) {} if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); if (finished && navigator.vibrate) navigator.vibrate(15); }

  g.querySelector('.g-next').onclick = () => go(1);
  g.querySelector('.g-back').onclick = () => go(-1);
  g.querySelector('.g-skip').onclick = () => close(false);
  g.querySelector('.g-read').onclick = () => { const s = steps[i]; A2.say(() => T('g_' + s.k + 't') + '. ' + T('g_' + s.k + 'b'), true); };
  addEventListener('keydown', (e) => { if (g.hidden) return; const fwd = ar() ? 'ArrowLeft' : 'ArrowRight', bwd = ar() ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === 'Escape') close(false); else if (e.key === fwd) go(1); else if (e.key === bwd) go(-1); });
  addEventListener('resize', () => { if (!g.hidden) render(0); });

  // swipe: left = next (right = next in Arabic, as the page reads right to left)
  let sx = null, sy = 0;
  card.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  card.addEventListener('pointerup', (e) => { if (sx === null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go((dx < 0) !== ar() ? 1 : -1); });
  card.addEventListener('pointercancel', () => (sx = null));

  // ? button next to the language switch: opens the guide for the current role
  const hb = document.createElement('button'); hb.id = 'guideBtn'; hb.textContent = '?';
  const lbx = $('langBtn'); if (lbx) lbx.parentNode.insertBefore(hb, lbx);
  const label = () => { hb.setAttribute('aria-label', T('g_help')); hb.title = T('g_help'); }; label(); if (lbx) lbx.addEventListener('click', () => setTimeout(() => { label(); if (!g.hidden) render(0); }, 0));
  hb.onclick = () => open(store.get('role', 'lead'), true);

  // ---------------------------------------------------------------- when to show it the first time
  /* After the falcon intro, the language screen and the lead-or-follow screen (features.js, in the #fx sheet).
   * Waits until that sheet is closed, a role is set and no trip is running, then shows the guide once for that role. */
  const ready = () => !$('intro') && store.get('langAsked', false) && store.get('role', '') && (!$('fx') || $('fx').hidden) && !S.trip && g.hidden;
  let timer = null;
  function maybe() { clearTimeout(timer); timer = setTimeout(() => { if (ready()) open(store.get('role', 'lead')); }, 450); }
  const watch = () => { const fx = $('fx'); if (fx) new MutationObserver(maybe).observe(fx, { attributes: true, attributeFilter: ['hidden'] }); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', watch); else watch();
  new MutationObserver(() => { if (!$('intro')) maybe(); }).observe(document.body, { childList: true });
  addEventListener('hashchange', maybe);
  // ?guide=1 (for demos and testing): show it even if it was seen before, once the intro and any open sheet are gone
  if (new URLSearchParams(location.search).get('guide') === '1') A2.readyP.then(() => { const run = () => (!$('intro') && (!$('fx') || $('fx').hidden) ? open(store.get('role', 'lead'), true) : setTimeout(run, 300)); setTimeout(run, 400); });

  window.ATHAR_GUIDE = { open, close };
})();
