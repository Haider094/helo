/* ============ Helo shared JS ============ */

/* ---- CONFIG: fill these in when ready ----
   WEB3FORMS_KEY: free key from https://web3forms.com (makes the contact form send directly).
   Until set, the form falls back to opening the visitor's email app.
   WHATSAPP_NUMBER: international format e.g. "358401234567". Until set, WhatsApp buttons stay hidden. */
const CONFIG = {
  WEB3FORMS_KEY: '7ea6eba7-2a71-49ab-9a16-ae81cd358b15',
  WHATSAPP_NUMBER: '',
  /* When the site is deployed (https) the cinematic chat card automatically uses the real AI
     via /api/chat (Cloudflare Pages Function). Locally it falls back to the scripted demo. */
  USE_LIVE_DEMO_AI: true
};

/* nav scroll state */
const _nav = document.getElementById('nav');
if (_nav) addEventListener('scroll', () => _nav.classList.toggle('scrolled', scrollY > 50), { passive: true });

/* active nav link */
(function () {
  const here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a:not(.pill):not([data-i18n="nav.contact"]), .mobile-menu a:not(.pill):not([data-i18n="nav.contact"])').forEach(a => {
    if (a.getAttribute('href') === here) a.classList.add('active');
  });
})();

/* burger / mobile menu */
(function () {
  const burger = document.getElementById('burger'), menu = document.getElementById('mobileMenu');
  if (!burger || !menu) return;
  const set = open => {
    menu.classList.toggle('open', open);
    burger.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => set(!menu.classList.contains('open')));
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => set(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
})();

/* WhatsApp buttons — hidden until CONFIG.WHATSAPP_NUMBER is set */
document.querySelectorAll('[data-whatsapp]').forEach(el => {
  if (CONFIG.WHATSAPP_NUMBER) {
    el.href = 'https://wa.me/' + CONFIG.WHATSAPP_NUMBER.replace(/\D/g, '');
    el.target = '_blank'; el.rel = 'noopener';
  } else {
    el.style.display = 'none';
  }
});

/* smooth parallax engine — lerped on rAF for buttery motion */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const items = [];
  const g = document.querySelector('.giant');
  if (g) items.push({ el: g, type: 'giant', cur: 0, tgt: 0 });
  document.querySelectorAll('[data-plx]').forEach(el => items.push({ el, type: 'plx', d: +el.dataset.plx, cur: 0, tgt: 0 }));
  if (!items.length) return;
  const calc = () => {
    items.forEach(it => {
      if (it.type === 'giant') { it.tgt = Math.min(scrollY, 900) * .35; }
      else {
        const r = it.el.parentElement.getBoundingClientRect();
        if (r.bottom < -120 || r.top > innerHeight + 120) return;
        it.tgt = ((innerHeight - r.top) / (innerHeight + r.height) - .5) * it.d;
      }
    });
  };
  addEventListener('scroll', calc, { passive: true });
  addEventListener('resize', calc, { passive: true });
  calc();
  (function loop() {
    items.forEach(it => {
      it.cur += (it.tgt - it.cur) * .09;
      if (Math.abs(it.tgt - it.cur) < .01) it.cur = it.tgt;
      it.el.style.transform = `translateY(${it.cur}px)`;
      if (it.type === 'giant') it.el.style.opacity = Math.max(0, 1 - Math.min(scrollY, 900) / 700);
    });
    requestAnimationFrame(loop);
  })();
})();

/* scroll reveals */
const _io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); _io.unobserve(e.target); }
}), { threshold: .15 });
document.querySelectorAll('.reveal').forEach(el => _io.observe(el));

/* animated counters */
const _cio = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; _cio.unobserve(e.target);
  const el = e.target, t = +el.dataset.count, s = el.dataset.suffix || '', t0 = performance.now();
  const tick = n => {
    const p = Math.min((n - t0) / 1400, 1);
    el.textContent = Math.round(t * (1 - Math.pow(1 - p, 3))) + s;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), { threshold: .5 });
document.querySelectorAll('[data-count]').forEach(el => _cio.observe(el));

/* home dot nav */
const _dots = document.getElementById('dots');
if (_dots) {
  const secs = [...document.querySelectorAll('[data-dotsec]')].map(el => el.id);
  const dio = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      _dots.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.sec === e.target.id));
    }
  }), { threshold: .4 });
  secs.forEach(id => { const el = document.getElementById(id); if (el) dio.observe(el); });
}

/* magnetic buttons */
if (matchMedia('(pointer:fine)').matches) {
  document.querySelectorAll('.magnetic').forEach(b => {
    b.addEventListener('mousemove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .14}px,${(e.clientY - r.top - r.height / 2) * .25}px)`;
    });
    b.addEventListener('mouseleave', () => b.style.transform = '');
  });
}

/* marquee seamless loop */
const _mt = document.getElementById('mtrack');
if (_mt) _mt.innerHTML += _mt.innerHTML;

/* site-wide flying stars */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const sky = document.createElement('div');
  sky.className = 'sky-shoots';
  sky.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) {
    const s = document.createElement('i');
    s.style.cssText = `top:${4 + Math.random() * 55}%;left:${28 + Math.random() * 66}%;animation-duration:${9 + Math.random() * 9}s;animation-delay:${Math.random() * 12}s`;
    sky.appendChild(s);
  }
  document.body.prepend(sky);
})();

/* vista snowfall */
document.querySelectorAll('.snowfall').forEach(c => {
  for (let i = 0; i < 16; i++) {
    const f = document.createElement('i');
    const s = 1.5 + Math.random() * 2.2;
    f.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-duration:${6 + Math.random() * 7}s;animation-delay:${-Math.random() * 12}s;opacity:${.3 + Math.random() * .5}`;
    c.appendChild(f);
  }
});

/* (vista parallax now handled by the smooth parallax engine above) */

/* ============ demo chat (scripted fallback — AI via /api/chat when deployed) ============ */
const KB = [
  { k: ["price", "cost", "much", "maksa", "paljonko", "kostet", "coûte", "prix", "€"], a: {
    en: "Our Northern Lights Safari is €95 per adult and €55 for children (4–14). It includes hotel pickup in Rovaniemi, thermal clothing, a campfire stop with hot juice, and photos taken by your guide. 🌌",
    de: "Unsere Polarlicht-Safari kostet 95 € pro Erwachsenem und 55 € für Kinder (4–14). Inklusive Hotelabholung in Rovaniemi, Thermokleidung, Lagerfeuer-Stopp und Fotos vom Guide. 🌌",
    fr: "Notre safari aurores boréales coûte 95 € par adulte et 55 € par enfant (4–14 ans). Transfert hôtel à Rovaniemi, vêtements thermiques, pause feu de camp et photos incluses. 🌌",
    fi: "Revontulisafari maksaa 95 € aikuiselta ja 55 € lapselta (4–14 v). Hintaan sisältyy hotellikuljetus Rovaniemellä, lämpövaatteet, nuotiotauko ja oppaan ottamat kuvat. 🌌" } },
  { k: ["wear", "clothes", "clothing", "cold", "vêtements", "anziehen", "pukea", "-25"], a: {
    en: "We provide thermal overalls and winter boots for free! Underneath, wear wool layers and bring your own gloves and beanie. At −25°C, layers are everything. 🧤",
    de: "Wir stellen Thermo-Overalls und Winterstiefel kostenlos! Darunter Wollschichten tragen, eigene Handschuhe und Mütze mitbringen. 🧤",
    fr: "Combinaisons thermiques et bottes d'hiver fournies gratuitement ! Portez des couches de laine, apportez gants et bonnet. 🧤",
    fi: "Saat meiltä lämpöhaalarit ja talvisaappaat ilmaiseksi! Pue alle villakerroksia ja ota omat hanskat ja pipo. 🧤" } },
  { k: ["pickup", "hotel", "transfer", "abholung", "ramassage", "kuljetus", "nouto"], a: {
    en: "Yes! Free pickup from all central Rovaniemi hotels, starting 20:30. Staying outside the centre? Send your address and we'll confirm a pickup point. 🚐",
    de: "Ja! Kostenlose Abholung von allen zentralen Hotels in Rovaniemi ab 20:30 Uhr. 🚐",
    fr: "Oui ! Prise en charge gratuite dans les hôtels du centre de Rovaniemi dès 20h30. 🚐",
    fi: "Kyllä! Ilmainen nouto Rovaniemen keskustan hotelleista klo 20:30 alkaen. 🚐" } },
  { k: ["cancel", "refund", "storno", "annul", "peruutus"], a: {
    en: "Free cancellation up to 24h before the tour. If we cancel due to weather, you choose a full refund or a new date. ✅",
    de: "Kostenlose Stornierung bis 24 h vor der Tour. ✅", fr: "Annulation gratuite jusqu'à 24 h avant le départ. ✅", fi: "Ilmainen peruutus 24 h ennen retkeä. ✅" } },
  { k: ["see", "guarantee", "chance", "aurora", "lights", "revontul", "polarlicht", "aurores"], a: {
    en: "Nature decides 😊, but our guides track solar activity and cloud maps to drive where the sky is clearest. About 7 out of 10 winter nights succeed. See nothing? Join the next tour at −50%.",
    de: "Die Natur entscheidet 😊, aber unsere Guides verfolgen Wolkenkarten. Etwa 7 von 10 Winternächten sind erfolgreich.",
    fr: "C'est la nature qui décide 😊, mais nos guides suivent les cartes nuageuses. Environ 7 nuits sur 10 sont réussies.",
    fi: "Luonto päättää 😊, mutta oppaamme seuraavat pilvikarttoja. Noin 7/10 talviyöstä onnistuu." } }
];
const FALLBACK = "I'd connect you with our team for that. Leave your email or WhatsApp and we'll reply within the hour. Tours run nightly Dec–Mar, €95/adult, hotel pickup included. 🌌";

function detectLang(t) {
  t = t.toLowerCase();
  if (/[äö]|maksa|paljonko|kysy|retki|nouto|moi|hei|terve|kiitos/.test(t)) return 'fi';
  if (/wie|kostet|anziehen|abholung|hallo|danke/.test(t)) return 'de';
  if (/quels|coûte|prix|vêtements|aurores|bonjour|salut|merci/.test(t)) return 'fr';
  return 'en';
}

const GREET = {
  en: "Hei, welcome! 👋 I'm the Aurora Safaris assistant. Ask me about our northern lights tours, prices, what to wear, or hotel pickup, in any language you like.",
  de: "Hallo und willkommen! 👋 Ich bin der Aurora-Safaris-Assistent. Fragen Sie mich nach Touren, Preisen, Kleidung oder Hotelabholung.",
  fr: "Bonjour et bienvenue ! 👋 Je suis l'assistant d'Aurora Safaris. Posez-moi vos questions sur les tours, les prix, les vêtements ou le transfert hôtel.",
  fi: "Hei ja tervetuloa! 👋 Olen Aurora Safariksen avustaja. Kysy retkistä, hinnoista, pukeutumisesta tai hotellikuljetuksesta."
};
const THANKS = {
  en: "You're very welcome! Anything else about the tours, dates, prices, pickup, just ask. 🌌",
  de: "Sehr gerne! Wenn Sie noch Fragen zu den Touren haben, fragen Sie einfach. 🌌",
  fr: "Avec plaisir ! D'autres questions sur les tours ? Je suis là. 🌌",
  fi: "Ole hyvä! Kysy ihmeessä lisää retkistä. 🌌"
};

function scriptedAnswer(q) {
  const lang = detectLang(q), ql = q.toLowerCase().trim();
  if (/^(hi|hello|hey|hei|moi|terve|hallo|servus|bonjour|salut|hola|good (morning|evening|afternoon))[!.,😊👋 ]*$/i.test(ql)) return GREET[lang] || GREET.en;
  if (/(thank|thanks|kiitos|danke|merci)/.test(ql)) return THANKS[lang] || THANKS.en;
  for (const item of KB) { if (item.k.some(k => ql.includes(k))) { return item.a[lang] || item.a.en; } }
  return FALLBACK;
}

/* ── shared AI call ─────────────────────────────────────────────────────────
   Sends messages to /api/chat (Cloudflare Pages Function).
   Returns the reply text, or null if unavailable (network error, not deployed,
   no env vars). Callers fall back to scriptedAnswer() when null is returned.   */
async function queryAI(messages, endpoint = '/api/chat') {
  if (!CONFIG.USE_LIVE_DEMO_AI || !location.protocol.startsWith('http')) return null;
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal: ctrl.signal
    });
    clearTimeout(to);
    if (r.ok) { const j = await r.json(); if (j?.text) return j.text; }
  } catch(e) { /* silently fall through */ }
  return null;
}

/* conversation memory for the in-page chat card */
const chatHistory = [];

function askDemo(q) { const i = document.getElementById('chatInput'); if (!i) return; i.value = q; sendDemo(); }

async function sendDemo() {
  const input = document.getElementById('chatInput'), body = document.getElementById('chatBody');
  if (!input || !body) return;
  const q = input.value.trim(); if (!q) return;
  body.insertAdjacentHTML('beforeend', '<div class="msg user"></div>');
  body.lastElementChild.textContent = q;
  input.value = ''; body.scrollTop = body.scrollHeight;
  body.insertAdjacentHTML('beforeend', '<div class="msg bot typing"><i></i><i></i><i></i></div>');
  body.scrollTop = body.scrollHeight;

  chatHistory.push({ role: 'user', content: q });

  /* 1. Try AI via proxy */
  let ans = await queryAI(chatHistory);

  /* 2. No AI answer → fall back to scripted KB */
  if (!ans) {
    await new Promise(res => setTimeout(res, 700));
    ans = scriptedAnswer(q);
  }

  chatHistory.push({ role: 'assistant', content: ans });
  if (chatHistory.length > 24) chatHistory.splice(0, chatHistory.length - 24);

  const t = body.querySelector('.typing'); if (t) t.remove();
  body.insertAdjacentHTML('beforeend', '<div class="msg bot"></div>');
  body.lastElementChild.textContent = ans;
  body.scrollTop = body.scrollHeight;
}

/* ============ savings calculator ============ */
(function () {
  const $ = id => document.getElementById(id);
  const qs = $('c-questions'), val = $('c-value'), conv = $('c-conv'), nights = $('c-nights');
  if (!qs) return;
  const fmt = n => '€' + Math.round(n).toLocaleString('en').replace(/,/g, ' ');
  function update() {
    [['c-questions-out', qs.value], ['c-value-out', '€' + val.value], ['c-conv-out', conv.value + '%'], ['c-nights-out', nights.value]]
      .forEach(([id, v]) => $(id).textContent = v);
    const lostShare = .5; // share of overnight questions lost to slow replies
    const bookingsLost = qs.value * (conv.value / 100) * lostShare;
    const lost = bookingsLost * val.value * nights.value;
    const months = Math.max(1, Math.round(nights.value / 30));
    const cost = 490 + 69 * months; // Season plan: €490 setup + €69/mo
    const roi = lost / cost;
    $('r-lost').textContent = fmt(lost);
    $('r-cost').textContent = fmt(cost);
    $('r-roi').textContent = (roi < 1 ? roi.toFixed(1) : Math.round(roi)) + '×';
  }
  [qs, val, conv, nights].forEach(el => el.addEventListener('input', update));
  update();
})();

/* ============ contact form ============ */
async function sendContact(e) {
  e.preventDefault();
  const v = id => document.getElementById(id).value;
  const status = document.getElementById('f-status');
  const name = v('f-name'), biz = v('f-biz'), site = v('f-site'), msg = v('f-msg');

  if (CONFIG.WEB3FORMS_KEY) {
    try {
      if (status) status.textContent = 'Sending…';
      const r = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          access_key: CONFIG.WEB3FORMS_KEY,
          subject: 'Free demo request: ' + biz,
          name: name, business: biz, website: site, message: msg
        })
      });
      const j = await r.json();
      if (j.success) {
        e.target.reset();
        if (status) status.textContent = '✓ Sent! We reply within 24 hours.';
        return false;
      }
    } catch (err) { /* fall through to mailto */ }
  }

  if (status) status.textContent = '⚠ Submission failed. Please try again or reach out via WhatsApp.';
  return false;
}

/* ============================================================
   HELO FLOATING WIDGET — injected on every page via site.js
   • Toggle button always fixed bottom-right (flex column-reverse)
   • Panel uses display:none / display:flex so it never displaces button
   • Aurora background lives in #hw-aur (sibling, not inside body)
     so it stays fixed while messages scroll
   • KB: natural conversational answers + product knowledge
   ============================================================ */
(function () {

  /* ── CSS ─────────────────────────────────────────────────── */
  var _s = document.createElement('style');
  _s.textContent = [
    /* column-REVERSE: toggle button stays at BOTTOM, panel grows upward */
    '#hw-widget{position:fixed;bottom:22px;right:22px;z-index:9100;display:flex;flex-direction:column-reverse;align-items:flex-end;gap:14px}',

    /* toggle button — clean premium button, all aurora lives inside */
    '#hw-toggle{width:58px;height:58px;border-radius:50%;background:linear-gradient(145deg,#5dffce 0%,#3ef0a8 45%,#1ab87e 100%);border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 32px rgba(62,240,168,.42),0 2px 8px rgba(0,0,0,.22),inset 0 1.5px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.14);transition:transform .3s cubic-bezier(.22,.68,0,1.2),box-shadow .3s;position:relative;overflow:hidden;animation:hw-glow 3.4s ease-in-out infinite}',
    /* glass sheen — single slow light-streak across the button */
    '#hw-toggle::before{content:"";position:absolute;top:0;left:-100%;width:45%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.44),transparent);transform:skewX(-15deg);animation:hw-sheen 5.5s ease-in-out infinite;pointer-events:none}',
    /* hover: lifts and deepens shadow — same technique Stripe & Linear use */
    '#hw-toggle:hover{transform:scale(1.1) translateY(-2px);animation:none;box-shadow:0 14px 48px rgba(62,240,168,.72),0 4px 12px rgba(0,0,0,.18),inset 0 1.5px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.14)}',
    '.hw-logo,.hw-x{position:absolute;transition:opacity .22s,transform .22s}',
    '.hw-logo{width:30px;height:30px}',
    /* live status dot — small pulse in corner signals "AI is online" */
    '.hw-live{position:absolute;top:6px;right:6px;width:9px;height:9px;border-radius:50%;background:#3ef0a8;border:2px solid rgba(3,19,11,.7);box-shadow:0 0 8px rgba(62,240,168,.8);animation:hw-livedot 2.4s ease-in-out infinite;z-index:2;pointer-events:none;transition:opacity .2s}',
    '#hw-toggle[aria-expanded="true"] .hw-live{opacity:0}',
    '.hw-x{width:18px;height:18px;stroke:#03130b;stroke-width:2.8;stroke-linecap:round}',
    '#hw-toggle[aria-expanded="false"] .hw-x{opacity:0;transform:scale(.35) rotate(90deg)}',
    '#hw-toggle[aria-expanded="false"] .hw-logo{opacity:1;transform:scale(1)}',
    '#hw-toggle[aria-expanded="true"] .hw-logo{opacity:0;transform:scale(.35) rotate(-90deg)}',
    '#hw-toggle[aria-expanded="true"] .hw-x{opacity:1;transform:scale(1) rotate(0)}',

    /* panel — fixed height so it opens full-size and body stays scrollable */
    '#hw-panel{display:none;width:320px;height:min(510px,calc(100svh - 100px));border-radius:20px;overflow:hidden;background:#0a0f1d;border:1px solid rgba(62,240,168,.18);box-shadow:0 28px 90px rgba(0,0,0,.75),0 0 0 1px rgba(62,240,168,.07);flex-direction:column;position:relative;transform:translateY(16px) scale(.95);opacity:0;transition:transform .38s cubic-bezier(.22,.68,0,1.2),opacity .3s}',
    '#hw-panel.open{transform:none;opacity:1;pointer-events:auto}',

    /* aurora background div — absolute, fills whole panel, does NOT scroll */
    '#hw-aur{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden;background:linear-gradient(180deg,#010912 0%,#020e1c 55%,#030c17 100%)}',
    /* sweeping aurora curtain — conic gradient rotates like real northern lights */
    '#hw-aur::before{content:"";position:absolute;top:-45%;left:-35%;right:-35%;bottom:-5%;background:conic-gradient(from 195deg at 40% 80%,transparent 0deg,rgba(62,240,168,.65) 28deg,rgba(79,214,255,.6) 58deg,rgba(130,60,230,.55) 90deg,rgba(62,240,168,.35) 118deg,transparent 148deg);filter:blur(22px);animation:hw-aur1 8s ease-in-out infinite alternate}',
    /* radial colour pockets — purple top-right, green bottom-left, cyan centre */
    '#hw-aur::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 85% 65% at 82% 18%,rgba(130,60,230,.6) 0%,transparent 62%),radial-gradient(ellipse 75% 60% at 14% 88%,rgba(62,240,168,.55) 0%,transparent 58%),radial-gradient(ellipse 55% 45% at 52% 52%,rgba(79,214,255,.22) 0%,transparent 68%);animation:hw-aur2 6s ease-in-out infinite alternate}',
    '@keyframes hw-aur1{from{opacity:.7;transform:rotate(0deg) scale(1)}to{opacity:1;transform:rotate(32deg) scale(1.22)}}',
    '@keyframes hw-aur2{from{opacity:.65;transform:translateY(0) scale(1)}to{opacity:1;transform:translateY(-16px) scale(1.1)}}',
    /* particles — glow filter applied per-element via inline style */
    '.hwp{position:absolute;border-radius:50%;pointer-events:none;z-index:1;animation:hw-rise linear infinite}',
    '@keyframes hw-rise{0%{transform:translateY(0) translateX(0);opacity:0}10%{opacity:1}75%{opacity:.7}100%{transform:translateY(-500px) translateX(22px);opacity:0}}',

    /* head — rich aurora header */
    '#hw-head{padding:14px 15px;background:linear-gradient(135deg,#061428 0%,#0a1f3d 40%,#0d1a36 70%,#070e22 100%);border-bottom:1px solid rgba(62,240,168,.22);display:flex;align-items:center;gap:12px;flex-shrink:0;position:relative;z-index:2;overflow:hidden}',
    /* aurora sweep across header — green left, purple right, animated */
    '#hw-head::before{content:"";position:absolute;inset:0;background:conic-gradient(from 210deg at 18% 120%,transparent 0deg,rgba(62,240,168,.38) 28deg,rgba(79,214,255,.3) 52deg,rgba(130,60,230,.28) 78deg,transparent 105deg);filter:blur(8px);pointer-events:none;animation:hw-hd 7s ease-in-out infinite alternate}',
    '#hw-head::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 60% 90% at 85% 50%,rgba(130,60,230,.28) 0%,transparent 70%),radial-gradient(ellipse 40% 80% at 10% 50%,rgba(62,240,168,.2) 0%,transparent 65%);pointer-events:none}',
    '@keyframes hw-hd{from{opacity:.7;transform:scale(1) translateX(0)}to{opacity:1;transform:scale(1.08) translateX(6px)}}',
    '.hw-av{width:40px;height:40px;flex-shrink:0;display:flex;align-items:center;justify-content:center}',
    '.hw-bot{width:40px;height:44px;animation:hw-bob 3.6s ease-in-out infinite;filter:drop-shadow(0 0 7px rgba(62,240,168,.45))}',
    '.hw-eye{transform-origin:center;transform-box:fill-box;animation:hw-blink 4.8s ease-in-out infinite}',
    '.hw-eye2{animation-delay:.18s}',
    '.hw-adot{animation:hw-pdot 2.2s ease-in-out infinite}',
    '#hw-name{flex:1;min-width:0;position:relative;z-index:1}',
    '#hw-name strong{display:block;font-size:.87rem;font-weight:700;color:#edf1ff;letter-spacing:.01em}',
    '.hw-st{display:flex;align-items:center;gap:5px;font-size:.7rem;color:#7b86aa;margin-top:2px}',
    '.hw-sdot{width:6px;height:6px;border-radius:50%;background:#3ef0a8;box-shadow:0 0 6px #3ef0a8;flex-shrink:0;animation:hw-pdot 2s ease-in-out infinite}',
    '#hw-cls{width:28px;height:28px;border-radius:50%;background:transparent;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#7b86aa;flex-shrink:0;transition:color .2s,background .2s;position:relative;z-index:1}',
    '#hw-cls:hover{color:#edf1ff;background:rgba(62,240,168,.1)}',
    '#hw-cls svg{width:13px;height:13px;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;fill:none}',

    /* body — transparent so aurora shows through; z-index above aurora */
    '#hw-body{flex:1;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:10px;padding:14px 12px;position:relative;z-index:2;background:transparent;scrollbar-width:thin;scrollbar-color:rgba(62,240,168,.2) transparent;min-height:100px}',
    /* messages */
    '.hwm{position:relative;max-width:88%;padding:9px 13px;border-radius:13px;font-size:.82rem;line-height:1.6;word-break:break-word}',
    '.hwm.bot{background:rgba(15,27,48,.9);backdrop-filter:blur(6px);color:#edf1ff;border-radius:4px 13px 13px 13px;align-self:flex-start;border:1px solid rgba(62,240,168,.12)}',
    '.hwm.user{background:#3ef0a8;color:#03130b;border-radius:13px 4px 13px 13px;align-self:flex-end;font-weight:500}',
    '.hwm.thinking{color:#7b86aa;font-style:italic;font-size:.76rem;align-self:flex-start;background:transparent;border:none;padding:5px 2px}',
    '.hwm a{color:#3ef0a8;text-decoration:underline}',

    /* foot — z-index above aurora */
    '#hw-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(62,240,168,.08);flex-shrink:0;background:rgba(10,15,29,.97);position:relative;z-index:2}',
    '#hw-inp{flex:1;background:#0f1b30;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:9px 12px;font-size:.82rem;color:#edf1ff;outline:none;min-width:0;transition:border-color .2s;font-family:inherit}',
    '#hw-inp:focus{border-color:rgba(62,240,168,.45)}',
    '#hw-inp::placeholder{color:#3e4865}',
    '#hw-snd{width:36px;height:36px;flex-shrink:0;background:#3ef0a8;color:#03130b;border-radius:10px;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .2s,transform .15s}',
    '#hw-snd:hover{background:#62ffc4;transform:scale(1.07)}',
    '#hw-snd svg{width:15px;height:15px;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',

    /* keyframes */
    '@keyframes hw-glow{0%,100%{box-shadow:0 8px 32px rgba(62,240,168,.42),0 2px 8px rgba(0,0,0,.22),inset 0 1.5px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.14)}50%{box-shadow:0 10px 52px rgba(62,240,168,.7),0 2px 8px rgba(0,0,0,.22),inset 0 1.5px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.14)}}',
    '@keyframes hw-sheen{0%,30%{transform:skewX(-15deg) translateX(0)}55%,100%{transform:skewX(-15deg) translateX(500%)}}',
    '@keyframes hw-livedot{0%,100%{opacity:1;box-shadow:0 0 8px rgba(62,240,168,.8)}50%{opacity:.55;box-shadow:0 0 14px rgba(62,240,168,.4)}}',
    '@keyframes hw-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}',
    '@keyframes hw-blink{0%,87%,100%{transform:scaleY(1)}92%{transform:scaleY(.06)}96%{transform:scaleY(1)}}',
    '@keyframes hw-pdot{0%,100%{opacity:1;filter:drop-shadow(0 0 3px #3ef0a8)}50%{opacity:.4;filter:drop-shadow(0 0 8px #3ef0a8)}}',

    /* mobile */
    '@media(max-width:640px){#hw-widget{bottom:90px;right:14px;gap:10px}#hw-toggle{width:48px;height:48px}.hw-logo{width:24px;height:24px}#hw-panel{width:min(300px,calc(100vw - 28px));height:min(380px,calc(100svh - 160px))}}',
    '@media(max-width:400px){#hw-widget{bottom:80px;right:10px}#hw-panel{width:calc(100vw - 20px)}}'
  ].join('');
  document.head.appendChild(_s);

  /* ── HTML ─────────────────────────────────────────────────── */
  var wrap = document.createElement('div');
  wrap.id = 'hw-widget';
  wrap.setAttribute('aria-label', 'Chat with Helo');
  wrap.innerHTML =
    '<button id="hw-toggle" aria-label="Open Helo chat" aria-expanded="false">' +
      /* Helo aurora logo */
      '<svg class="hw-logo" viewBox="0 0 54 54" fill="none" aria-hidden="true">' +
        '<path d="M5 38 Q17 8 27 23 T51 19" stroke="#03130b" stroke-width="7" stroke-linecap="round" fill="none" opacity=".9"/>' +
        '<path d="M5 48 Q19 22 29 36 T51 32" stroke="#03130b" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7"/>' +
      '</svg>' +
      /* X icon — shown when panel is open */
      '<svg class="hw-x" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
        '<path d="M18 6L6 18M6 6l12 12"/>' +
      '</svg>' +
      /* live status dot — "AI is online" indicator */
      '<span class="hw-live" aria-hidden="true"></span>' +
    '</button>' +

    '<div id="hw-panel" role="dialog" aria-label="Chat with Helo" aria-hidden="true">' +
      /* aurora background layer — stays fixed as messages scroll */
      '<div id="hw-aur" aria-hidden="true"></div>' +

      /* HEAD */
      '<div id="hw-head">' +
        '<div class="hw-av">' +
          '<svg class="hw-bot" viewBox="0 0 48 54" fill="none" aria-hidden="true">' +
            /* antenna */
            '<line x1="24" y1="13" x2="24" y2="5" stroke="#3ef0a8" stroke-width="2.2" stroke-linecap="round"/>' +
            '<circle class="hw-adot" cx="24" cy="3.5" r="2.8" fill="#3ef0a8"/>' +
            /* halo ring */
            '<ellipse cx="24" cy="30" rx="20" ry="15" fill="none" stroke="rgba(62,240,168,.1)" stroke-width="9"/>' +
            /* head */
            '<rect x="3" y="13" width="42" height="32" rx="11" fill="#0d1526" stroke="#3ef0a8" stroke-width="1.6"/>' +
            /* eyes */
            '<rect class="hw-eye" x="9" y="20" width="11" height="10" rx="3.5" fill="#3ef0a8"/>' +
            '<rect class="hw-eye hw-eye2" x="28" y="20" width="11" height="10" rx="3.5" fill="#3ef0a8"/>' +
            /* smile */
            '<path d="M13 36 Q24 44 35 36" stroke="#3ef0a8" stroke-width="2" fill="none" stroke-linecap="round"/>' +
          '</svg>' +
        '</div>' +
        '<div id="hw-name">' +
          '<strong>Helo</strong>' +
          '<div class="hw-st"><span class="hw-sdot"></span>Ask me anything</div>' +
        '</div>' +
        '<button id="hw-cls" aria-label="Close chat">' +
          '<svg viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
        '</button>' +
      '</div>' +

      /* BODY */
      '<div id="hw-body">' +
        '<div class="hwm bot">Hi! 👋 I\'m Helo\'s assistant. Ask me about <strong>pricing</strong>, how setup works, GDPR, languages, or type <em>demo</em> to try Helo free on your own site.</div>' +
      '</div>' +

      /* FOOT */
      '<div id="hw-foot">' +
        '<input id="hw-inp" type="text" placeholder="Ask about Helo…" aria-label="Your message" autocomplete="off">' +
        '<button id="hw-snd" aria-label="Send">' +
          '<svg viewBox="0 0 24 24" fill="none"><path d="M22 2L11 13M22 2L15 22l-4-9-9-4 20-7z"/></svg>' +
        '</button>' +
      '</div>' +

    '</div>';
  document.body.appendChild(wrap);

  /* ── Aurora particles → injected into #hw-aur (not hw-body) so they
        are fixed behind the chat and don't scroll with messages ── */
  var _aur  = document.getElementById('hw-aur');
  var _body = document.getElementById('hw-body');
  var _pcolors = [
    ['rgba(62,240,168,.9)',  '0 0 8px 3px rgba(62,240,168,.6)'],
    ['rgba(79,214,255,.85)', '0 0 8px 3px rgba(79,214,255,.55)'],
    ['rgba(130,60,230,.8)',  '0 0 8px 3px rgba(130,60,230,.5)'],
    ['rgba(255,120,210,.75)','0 0 8px 3px rgba(255,120,210,.45)'],
    ['rgba(62,240,168,.7)',  '0 0 6px 2px rgba(62,240,168,.5)'],
  ];
  for (var _i = 0; _i < 32; _i++) {
    var _p = document.createElement('span');
    _p.className = 'hwp';
    var _sz = 2.2 + Math.random() * 4.5;
    var _pc = _pcolors[_i % _pcolors.length];
    _p.style.cssText = 'left:' + (Math.random() * 100) + '%;bottom:' + (Math.random() * 30) + '%;width:' + _sz + 'px;height:' + _sz + 'px;background:' + _pc[0] + ';box-shadow:' + _pc[1] + ';animation-duration:' + (7 + Math.random() * 9) + 's;animation-delay:-' + (Math.random() * 15) + 's';
    _aur.appendChild(_p);
  }

  /* ── Helo product knowledge base ──────────────────────────── */
  var _KB = [
    /* About / overview — highest priority, checked first */
    { k: ['what is this', 'what is helo', 'what does helo', 'about helo', 'explain helo', 'tell me about', 'overview', 'introduce', 'who are you', 'what do you do', 'what does this'],
      a: 'Helo builds <strong>AI guest assistants</strong> for tourism businesses. Paste one code snippet on your website and it answers visitor questions 24/7 in any language: prices, availability, booking info, lead capture. You get warm enquiries in your inbox instead of silence at 2am. 🌌' },
    { k: ['tourism', 'safari', 'tour operator', 'wilderness', 'lodge', 'hospitality', 'cottage', 'activity park', 'boat trip'],
      a: 'Helo is built specifically for <strong>tourism</strong>: safaris, guided tours, wilderness lodges, activity companies. It understands seasonal businesses, multilingual guests, and the real questions travellers ask. 🏔️' },

    /* Pricing — updated to Explorer / Season / Lodge */
    { k: ['price', 'cost', '€', 'euro', 'pricing', 'fee', 'how much', 'expensive', 'cheap', 'afford', 'pay', 'explorer', 'season plan', 'lodge plan'],
      a: 'Three plans:<br>🟢 <strong>Explorer</strong>: €290 setup + €39/mo (150 conversations)<br>🔵 <strong>Season</strong>: €490 setup + €69/mo (500 conversations, PDF uploads, WhatsApp)<br>🟣 <strong>Lodge</strong>: €790 setup + €119/mo (2,000 conversations, custom branding)<br>Annual billing saves ~25%. Bot trained and ready within 48 hours of checkout. 💚' },

    /* How it works */
    { k: ['how does it work', 'how do i', 'how is it', 'process', 'steps', 'does it work', 'what happens', 'build', 'create it', 'how long'],
      a: '4 steps, and you do almost none of them:<br>1️⃣ <a href="pricing.html" style="color:#3ef0a8">Choose your plan →</a> We scan your site automatically<br>2️⃣ <strong>48 hours</strong> later your bot is trained and ready to preview<br>3️⃣ Two rounds of revisions included<br>4️⃣ We install the embed script on your site together. Takes 5 minutes ⚡' },

    /* Demo / free trial */
    { k: ['free', 'trial', 'demo', 'test', 'try', 'sample', 'no commitment', 'no card'],
      a: 'Try the <a href="demo.html" style="color:#3ef0a8">live demo →</a> to see what Helo can do. When you\'re ready, <a href="pricing.html" style="color:#3ef0a8">choose your plan</a> and your own bot will be trained on your content within 48 hours. 🌿' },

    /* Languages */
    { k: ['language', 'multilingual', 'french', 'german', 'finnish', 'spanish', 'arabic', 'chinese', 'japanese', 'speak', 'translate', '90'],
      a: '<strong>90+ languages</strong> supported. The assistant detects which language the visitor writes in and replies in the same one automatically. No extra setup. 🌍' },

    /* GDPR / privacy */
    { k: ['gdpr', 'data', 'privacy', 'safe', 'secure', 'legal', 'eu', 'europe', 'complian'],
      a: 'GDPR-safe by default. EU-compliant data handling, privacy-policy template included, and guest data is <strong>never</strong> used to train public AI models. Your content stays yours. 🔒' },

    /* Seasonal pause / cancellation */
    { k: ['cancel', 'pause', 'stop', 'contract', 'season', 'winter', 'summer', 'off-season', 'quiet period'],
      a: 'No long contracts. Pause billing in the off-season and your assistant stays in place, reactivating when your season starts. Cancel anytime. ✅' },

    /* AI accuracy / wrong answers */
    { k: ['wrong', 'mistake', 'invent', 'hallucin', 'bad answer', 'error', 'lie', 'promise', 'false', 'accurate'],
      a: 'The assistant only answers from your <strong>approved content</strong>. No invented prices, no made-up promises. Unknown questions go to your email or WhatsApp. You review a preview before it goes live. 🛡️' },

    /* Booking integrations */
    { k: ['booking', 'system', 'bókun', 'johku', 'trekk', 'bokun', 'integration', 'calendar', 'reservation', 'fareharbor'],
      a: 'Helo links guests into your existing booking flow: Bókun, Johku, TrekkSoft, Fareharbor, or a simple form. It does not replace your system; it fills it with warmer leads. 📅' },

    /* Setup speed */
    { k: ['48 hour', '48h', 'fast', 'quick', 'ready', 'live', 'how fast', 'turnaround'],
      a: '<strong>48 hours</strong> from checkout to a trained bot ready to preview. Day 1 we scan your site. Day 2 your assistant is ready. After that, installation takes about 5 minutes — we do it with you. ⚡' },

    /* Lead capture */
    { k: ['lead', 'email', 'capture', 'inquiry', 'enquiry', 'follow up'],
      a: 'Helo captures leads automatically. When a visitor is ready to book, the assistant collects name and email and sends it straight to your inbox, even at 2am. 📩' },

    /* Installation / technical */
    { k: ['install', 'snippet', 'code', 'technical', 'wordpress', 'wix', 'squarespace', 'how to add'],
      a: 'Installation is <strong>one small code snippet</strong>: copy, paste, done. We handle it with you or your web person. Takes 5 minutes and breaks nothing. No technical skills needed. 🔧' },

    /* Monthly plan / care plan */
    { k: ['monthly', 'subscription', 'care plan', 'update', 'maintain', 'include', 'what is covered'],
      a: 'The monthly fee covers platform hosting, AI usage, content updates, and answer-quality monitoring, bundled into one flat fee. No surprise bills. 💬' },

    /* ROI / calculator */
    { k: ['calculator', 'roi', 'return', 'save', 'profit', 'revenue', 'earn', 'missed booking'],
      a: 'Check our <a href="calculator.html" style="color:#3ef0a8">ROI Calculator</a>. Enter your question volume, booking value, and season length to see what unanswered enquiries cost you per season. 📊' },

    /* Get started */
    { k: ['start', 'begin', 'contact', 'sign up', 'get started', 'next step', 'order', 'request'],
      a: 'Head to our <a href="pricing.html" style="color:#3ef0a8">Pricing page →</a>, pick your plan, and within 48 hours your bot is trained and ready to install on your site. 👉' },
  ];

  var _FALLBACK = 'I\'m Helo\'s assistant. I can help with pricing, how setup works, GDPR, languages, or booking integrations. Visit our <a href="how-it-works.html" style="color:#3ef0a8">How It Works</a> and <a href="pricing.html" style="color:#3ef0a8">Pricing</a> pages, or <a href="contact.html" style="color:#3ef0a8">send us a message</a> and we reply within a few hours. 💚';

  function _answer(q) {
    var ql = q.toLowerCase().trim();
    /* standalone greetings */
    if (/^(hi|hello|hey|hei|moi|terve|hallo|bonjour|salut|hola|ciao)[!.,\s😊👋]*$/i.test(ql))
      return 'Hi! 👋 Great to meet you. I\'m Helo\'s assistant. Ask me about pricing, how it works, GDPR, languages, or type <em>demo</em> to try Helo free on your own website.';
    /* conversational — MUST come before KB loop so broad keywords don\'t match */
    if (/how are you|how('re| are) you doing|you okay|you good|you alright/i.test(ql))
      return 'Doing great, thanks for asking! 😊 I\'m Helo\'s AI assistant, always on and ready to help. What would you like to know? Pricing, how setup works, languages we support?';
    if (/what('s| is) your name|who are you|introduce yourself/i.test(ql))
      return 'I\'m Helo\'s assistant, built to answer questions about our AI guest assistant product for tourism businesses. Ask me about pricing, the free demo, GDPR, or anything Helo. 🌌';
    if (/what can you (do|help|answer)|how can you help|what are you/i.test(ql))
      return 'I can answer questions about Helo: pricing, how it works, languages supported, GDPR, setup time, booking integrations, and more. Type <em>demo</em> to get a free demo on your own website. 💚';
    if (/(good morning|good afternoon|good evening|good night)/i.test(ql))
      return 'Good to hear from you! 🌙 Ask me anything about Helo: pricing, setup, languages, GDPR. I\'m here to help.';
    if (/^(ok|okay|sure|cool|great|nice|awesome|perfect|got it|i see)[!.,\s]*$/i.test(ql))
      return 'Great! Is there anything else you\'d like to know about Helo? Pricing, the demo, how it handles bookings? 💚';
    /* thanks */
    if (/(thank|thanks|kiitos|danke|merci|gracias)/i.test(ql))
      return 'Happy to help! Anything else about Helo, pricing, setup, GDPR, just ask. 💚';
    /* demo shortcut */
    if (/\bdemo\b/i.test(ql))
      return 'Check out the <a href="demo.html" style="color:#3ef0a8">live demo →</a> to see Helo in action, then <a href="pricing.html" style="color:#3ef0a8">pick your plan</a> — your own bot is trained and ready within 48 hours. 🌿';
    /* KB product lookup */
    for (var _j = 0; _j < _KB.length; _j++) {
      if (_KB[_j].k.some(function (k) { return ql.indexOf(k) !== -1; }))
        return _KB[_j].a;
    }
    return _FALLBACK;
  }

  /* ── Widget logic ─────────────────────────────────────────── */
  var _tog  = document.getElementById('hw-toggle');
  var _pan  = document.getElementById('hw-panel');
  var _cls  = document.getElementById('hw-cls');
  var _inp  = document.getElementById('hw-inp');
  var _snd  = document.getElementById('hw-snd');
  var _hist = [];

  function _open(v) {
    if (v) {
      /* make visible first, then trigger transition in next paint */
      _pan.style.display = 'flex';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { _pan.classList.add('open'); });
      });
      _tog.setAttribute('aria-expanded', 'true');
      _pan.setAttribute('aria-hidden', 'false');
      if (_inp) setTimeout(function () { _inp.focus(); }, 100);
    } else {
      _pan.classList.remove('open');
      _tog.setAttribute('aria-expanded', 'false');
      _pan.setAttribute('aria-hidden', 'true');
      /* hide after transition so close animation plays fully */
      setTimeout(function () {
        if (!_pan.classList.contains('open')) _pan.style.display = 'none';
      }, 420);
    }
  }

  _tog.addEventListener('click', function () { _open(_pan.style.display !== 'flex'); });
  _cls.addEventListener('click', function () { _open(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && _pan.classList.contains('open')) _open(false);
  });

  function _add(text, role) {
    var m = document.createElement('div');
    m.className = 'hwm ' + role;
    if (role === 'bot') { m.innerHTML = text; } else { m.textContent = text; }
    _body.appendChild(m);
    _body.scrollTop = _body.scrollHeight;
    return m;
  }

  async function _send() {
    if (!_inp) return;
    var q = _inp.value.trim(); if (!q) return;
    _inp.value = '';
    _add(q, 'user');
    var t = _add('Typing…', 'thinking');
    _hist.push({ role: 'user', content: q });
    var ans = null;
    /* try live AI first if deployed; falls through silently if unavailable */
    try {
      if (CONFIG.USE_LIVE_DEMO_AI && location.protocol.startsWith('http')) {
        var ctrl = new AbortController();
        var _to = setTimeout(function () { ctrl.abort(); }, 20000);
        var _r = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId: 'heloo', messages: _hist }),
          signal: ctrl.signal
        });
        clearTimeout(_to);
        if (_r.ok) { var _j = await _r.json(); if (_j && _j.text) ans = _j.text; }
      }
    } catch (e) {}
    if (!ans) ans = _answer(q);
    _hist.push({ role: 'assistant', content: ans });
    if (_hist.length > 20) _hist.splice(0, _hist.length - 20);
    if (t.parentNode) t.remove();
    _add(ans, 'bot');
  }

  _snd.addEventListener('click', _send);
  _inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') _send(); });

})();

