/* ============ AuroraReply shared JS ============ */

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
  document.querySelectorAll('.nav-links a:not(.pill), .mobile-menu a:not(.pill)').forEach(a => {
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

/* ============ demo chat (scripted — swapped for real Chatbase bot later) ============ */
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
    en: "Nature decides 😊 — but our guides track solar activity and cloud maps to drive where the sky is clearest. About 7 out of 10 winter nights succeed. See nothing? Join the next tour at −50%.",
    de: "Die Natur entscheidet 😊 — unsere Guides verfolgen Wolkenkarten. Etwa 7 von 10 Winternächten sind erfolgreich.",
    fr: "C'est la nature qui décide 😊 — nos guides suivent les cartes nuageuses. Environ 7 nuits sur 10 sont réussies.",
    fi: "Luonto päättää 😊 — oppaamme seuraavat pilvikarttoja. Noin 7/10 talviyöstä onnistuu." } }
];
const FALLBACK = "Great question! I'd connect you with our team for that — leave your email or WhatsApp and we'll reply within the hour. Meanwhile: tours run nightly Dec–Mar, €95/adult, hotel pickup included. 🌌";

function detectLang(t) {
  t = t.toLowerCase();
  if (/[äö]|maksa|paljonko|kysy|retki|nouto|moi|hei|terve|kiitos/.test(t)) return 'fi';
  if (/wie|kostet|anziehen|abholung|hallo|danke/.test(t)) return 'de';
  if (/quels|coûte|prix|vêtements|aurores|bonjour|salut|merci/.test(t)) return 'fr';
  return 'en';
}

const GREET = {
  en: "Hei, welcome! 👋 I'm the Aurora Safaris assistant. Ask me about our northern lights tours, prices, what to wear, or hotel pickup — in any language you like.",
  de: "Hallo und willkommen! 👋 Ich bin der Aurora-Safaris-Assistent. Fragen Sie mich nach Touren, Preisen, Kleidung oder Hotelabholung.",
  fr: "Bonjour et bienvenue ! 👋 Je suis l'assistant d'Aurora Safaris. Posez-moi vos questions sur les tours, les prix, les vêtements ou le transfert hôtel.",
  fi: "Hei ja tervetuloa! 👋 Olen Aurora Safariksen avustaja. Kysy retkistä, hinnoista, pukeutumisesta tai hotellikuljetuksesta."
};
const THANKS = {
  en: "You're very welcome! Anything else about the tours — dates, prices, pickup — just ask. 🌌",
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
   Sends messages to Chatbase via the /api/chat proxy.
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

  /* 1. Try Chatbase via proxy */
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
    const cost = 590 + 129 * months;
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
          subject: 'Free demo request — ' + biz,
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

  if (status) status.textContent = '⚠ Submission failed — please try again or reach out via WhatsApp.';
  return false;
}
