/**
 * Helo — Embeddable Chat Widget
 *
 * Drop one line into any website to get a full AI chatbot:
 *   <script src="https://heloo.online/widget.js?clientId=aurora-safaris" async></script>
 *
 * The script reads clientId from its own URL, fetches the client's config
 * from /api/config, then injects a fully isolated Shadow DOM widget.
 * Nothing leaks into the host page's CSS or JS.
 */

(function () {
  'use strict';

  // ── Get clientId from this script's own src URL ───────────────────────────────
  const scriptEl =
    document.currentScript ||
    [...document.querySelectorAll('script[src]')]
      .find(s => s.src.includes('widget.js'));

  if (!scriptEl || !scriptEl.src) return;

  const scriptUrl = new URL(scriptEl.src);
  const BASE      = scriptUrl.origin;           // e.g. https://heloo.online
  const clientId  = scriptUrl.searchParams.get('clientId');
  const posLeft   = scriptUrl.searchParams.get('position') === 'left';

  if (!clientId) {
    console.warn('[Helo] Missing clientId in widget src. Usage: widget.js?clientId=your-id');
    return;
  }

  // Prevent double-init if script loaded twice
  if (window.__heloWidget) return;
  window.__heloWidget = true;

  // ── State ─────────────────────────────────────────────────────────────────────
  let cfg          = null;
  let messages     = [];      // full conversation array sent to /api/chat
  let isOpen       = false;
  let isTyping     = false;
  let leadDone     = false;
  let botMsgCount  = 0;       // how many bot responses sent (excluding greeting)
  let firstUserMsg = null;    // stored for lead-capture email
  const sessionId  = Math.random().toString(36).slice(2, 10);

  // ── Fetch config ──────────────────────────────────────────────────────────────
  async function loadConfig() {
    try {
      const res = await fetch(
        `${BASE}/api/config?clientId=${encodeURIComponent(clientId)}`
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data.error ? null : data;
    } catch { return null; }
  }

  // ── Color helpers ─────────────────────────────────────────────────────────────
  function isLight(hex) {
    const c = (hex || '#000').replace('#', '');
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 155;
  }

  function hexAlpha(hex, alpha) {
    const c = (hex || '#000').replace('#', '');
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // ── Build widget DOM ──────────────────────────────────────────────────────────
  function buildWidget(c) {
    const color     = c.primaryColor || '#3ef0a8';
    const onColor   = isLight(color) ? '#04060d' : '#ffffff';
    const initial   = (c.botName || 'H').charAt(0).toUpperCase();
    const hasWA     = c.whatsappNumber && c.contactPreference !== 'email';

    const host = document.createElement('div');
    host.id = 'helo-root';
    host.style.cssText =
      'position:fixed;bottom:24px;' + (posLeft ? 'left:24px;' : 'right:24px;') +
      'z-index:2147483647;' +
      'font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    // ─── CSS ──────────────────────────────────────────────────────────────────
    const style = document.createElement('style');
    style.textContent = `
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

      /* ── Button ── */
      #btn {
        width: 58px; height: 58px; border-radius: 50%;
        background: ${color}; border: none; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 4px 18px ${hexAlpha(color, 0.5)};
        transition: transform .18s, box-shadow .18s;
        position: relative;
      }
      #btn:hover { transform: scale(1.08); box-shadow: 0 6px 26px ${hexAlpha(color, 0.6)}; }
      #btn svg { width: 26px; height: 26px; flex-shrink: 0; }
      #badge {
        position: absolute; top: -3px; right: -3px;
        width: 18px; height: 18px; border-radius: 50%;
        background: #ff4757; color: #fff; font-size: 10px; font-weight: 700;
        display: flex; align-items: center; justify-content: center;
        border: 2px solid #fff;
        opacity: 0; transform: scale(0);
        transition: opacity .2s, transform .2s;
      }
      #badge.show { opacity: 1; transform: scale(1); }

      /* ── Window ── */
      #win {
        position: absolute; bottom: 70px;
        ${posLeft ? 'left: 0; right: auto;' : 'right: 0;'}
        width: 355px;
        background: #fff;
        border-radius: 16px;
        box-shadow: 0 10px 40px rgba(0,0,0,.18), 0 2px 8px rgba(0,0,0,.08);
        display: flex; flex-direction: column;
        overflow: hidden;
        opacity: 0;
        transform: scale(.94) translateY(10px);
        transform-origin: ${posLeft ? 'bottom left' : 'bottom right'};
        pointer-events: none;
        transition: opacity .2s ease, transform .2s ease;
        max-height: 540px;
      }
      #win.open {
        opacity: 1; transform: scale(1) translateY(0);
        pointer-events: auto;
      }

      /* ── Header ── */
      #header {
        background: ${color};
        color: ${onColor};
        padding: 13px 14px;
        display: flex; align-items: center; gap: 10px;
        flex-shrink: 0;
      }
      #avatar {
        width: 38px; height: 38px; border-radius: 50%;
        background: ${hexAlpha(onColor, 0.15)};
        display: flex; align-items: center; justify-content: center;
        font-size: 16px; font-weight: 700; flex-shrink: 0;
      }
      #hinfo { flex: 1; min-width: 0; }
      #bot-name { font-weight: 700; font-size: 14px; line-height: 1.25; }
      #biz-name {
        font-size: 11px; opacity: .75;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #online {
        font-size: 10px; opacity: .75; margin-top: 2px;
        display: flex; align-items: center; gap: 4px;
      }
      #online::before {
        content: '';
        width: 6px; height: 6px; border-radius: 50%;
        background: #50fa7b; display: inline-block;
      }
      #close-btn {
        background: none; border: none; cursor: pointer;
        color: ${onColor}; opacity: .65; padding: 4px;
        border-radius: 50%; display: flex; align-items: center;
        transition: opacity .15s, background .15s;
      }
      #close-btn:hover { opacity: 1; background: ${hexAlpha(onColor, 0.12)}; }
      #close-btn svg { width: 18px; height: 18px; }

      /* ── Messages ── */
      #msgs {
        flex: 1; overflow-y: auto; padding: 14px 12px;
        display: flex; flex-direction: column; gap: 10px;
        background: #f5f6fa;
        min-height: 240px; max-height: 320px;
        scroll-behavior: smooth;
      }
      #msgs::-webkit-scrollbar { width: 3px; }
      #msgs::-webkit-scrollbar-thumb { background: #d0d4e0; border-radius: 2px; }

      .row { display: flex; gap: 7px; align-items: flex-end; max-width: 90%; }
      .row.bot { align-self: flex-start; }
      .row.user { align-self: flex-end; flex-direction: row-reverse; }

      .bbl {
        padding: 9px 13px; border-radius: 14px;
        font-size: 13px; line-height: 1.48; word-break: break-word;
      }
      .row.bot  .bbl {
        background: #fff; color: #1a1f36;
        border-bottom-left-radius: 3px;
        box-shadow: 0 1px 4px rgba(0,0,0,.07);
      }
      .row.user .bbl {
        background: ${color}; color: ${onColor};
        border-bottom-right-radius: 3px;
      }

      .av {
        width: 26px; height: 26px; border-radius: 50%;
        background: ${color}; color: ${onColor};
        font-size: 11px; font-weight: 700;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
      }

      /* ── Typing dots ── */
      #typing {
        display: flex; gap: 7px; align-items: flex-end;
        align-self: flex-start;
        opacity: 0; pointer-events: none;
        transition: opacity .15s;
      }
      #typing.show { opacity: 1; }
      .dots {
        background: #fff;
        border-radius: 14px; border-bottom-left-radius: 3px;
        padding: 11px 14px;
        box-shadow: 0 1px 4px rgba(0,0,0,.07);
        display: flex; gap: 4px; align-items: center;
      }
      .dot {
        width: 6px; height: 6px; border-radius: 50%;
        background: #c0c6d8;
        animation: helo-pulse .9s infinite;
      }
      .dot:nth-child(2) { animation-delay: .15s; }
      .dot:nth-child(3) { animation-delay: .3s; }
      @keyframes helo-pulse {
        0%, 80%, 100% { transform: translateY(0); opacity: 1; }
        40% { transform: translateY(-5px); opacity: .5; }
      }

      /* ── Lead capture ── */
      #lead {
        background: #fff; border-top: 1px solid #ebedf5;
        padding: 12px 14px; flex-direction: column; gap: 8px;
        display: none; flex-shrink: 0;
      }
      #lead.show { display: flex; }
      #lead p { font-size: 12px; color: #5b6584; line-height: 1.4; }
      .lead-row { display: flex; gap: 7px; }
      .lead-row input {
        flex: 1; min-width: 0;
        border: 1px solid #d8dce8; border-radius: 8px;
        padding: 8px 10px; font-size: 12px; font-family: inherit;
        color: #1a1f36; background: #f5f6fa;
        outline: none; transition: border-color .15s;
      }
      .lead-row input:focus { border-color: ${color}; background: #fff; }
      #lead-send {
        background: ${color}; color: ${onColor};
        border: none; border-radius: 8px;
        padding: 8px 13px; font-size: 12px; font-weight: 600;
        cursor: pointer; white-space: nowrap; font-family: inherit;
        transition: opacity .15s;
      }
      #lead-send:hover { opacity: .85; }
      #lead-no {
        background: none; border: none; cursor: pointer;
        font-size: 11px; color: #9aa0b8; text-decoration: underline;
        font-family: inherit; text-align: left; padding: 0;
      }

      /* ── WhatsApp banner ── */
      #wa-bar {
        background: #fff; border-top: 1px solid #ebedf5;
        padding: 10px 14px; display: none;
        align-items: center; gap: 10px; flex-shrink: 0;
      }
      #wa-bar.show { display: flex; }
      #wa-bar span { font-size: 12px; color: #5b6584; flex: 1; }
      #wa-btn {
        display: flex; align-items: center; gap: 6px;
        background: #25D366; color: #fff; border: none;
        border-radius: 8px; padding: 8px 12px;
        font-size: 12px; font-weight: 600; cursor: pointer;
        font-family: inherit; white-space: nowrap;
        transition: opacity .15s;
      }
      #wa-btn:hover { opacity: .88; }
      #wa-btn svg { width: 16px; height: 16px; }

      /* ── Input ── */
      #inp-area {
        display: flex; align-items: flex-end; gap: 8px;
        padding: 11px 12px; border-top: 1px solid #ebedf5;
        background: #fff; flex-shrink: 0;
      }
      #inp {
        flex: 1; border: 1px solid #d8dce8; border-radius: 20px;
        padding: 9px 13px; font-size: 13px; font-family: inherit;
        color: #1a1f36; background: #f5f6fa;
        outline: none; resize: none; line-height: 1.4;
        max-height: 80px; overflow-y: auto;
        transition: border-color .15s, background .15s;
      }
      #inp:focus { border-color: ${color}; background: #fff; }
      #inp::placeholder { color: #9aa0b8; }
      #send {
        width: 36px; height: 36px; border-radius: 50%;
        background: ${color}; border: none; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0; transition: opacity .15s, transform .1s;
      }
      #send:hover { opacity: .85; }
      #send:active { transform: scale(.92); }
      #send:disabled { opacity: .35; cursor: default; }
      #send svg { width: 17px; height: 17px; }

      /* ── Brand ── */
      #brand {
        text-align: center; font-size: 10px; color: #c0c6d8;
        padding: 4px 0 7px; background: #fff; flex-shrink: 0;
      }
      #brand a { color: #c0c6d8; text-decoration: none; }
      #brand a:hover { color: ${color}; }

      /* ── Mobile ── */
      @media (max-width: 420px) {
        #win {
          position: fixed; bottom: 0; right: 0; left: 0;
          width: 100%; border-radius: 18px 18px 0 0;
          max-height: 82vh; transform-origin: bottom center;
        }
      }
    `;
    shadow.appendChild(style);

    // ─── HTML ─────────────────────────────────────────────────────────────────
    const root = document.createElement('div');
    root.innerHTML = `
      <button id="btn" aria-label="Chat with ${c.botName}">
        <span id="badge">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="${onColor}"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      </button>

      <div id="win" role="dialog" aria-modal="true" aria-label="Chat with ${c.botName}">
        <div id="header">
          <div id="avatar">${initial}</div>
          <div id="hinfo">
            <div id="bot-name">${c.botName}</div>
            <div id="biz-name">${c.businessName}</div>
            <div id="online">Online now</div>
          </div>
          <button id="close-btn" aria-label="Close chat">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.5" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div id="msgs" role="log" aria-live="polite" aria-label="Chat messages"></div>

        <div id="typing" aria-hidden="true">
          <div class="av">${initial}</div>
          <div class="dots">
            <div class="dot"></div>
            <div class="dot"></div>
            <div class="dot"></div>
          </div>
        </div>

        <!-- Lead capture (shown after 1st real exchange) -->
        <div id="lead">
          <p>Want us to follow up with you directly?</p>
          <div class="lead-row">
            <input id="lead-name"  type="text"  placeholder="Your name"     autocomplete="name">
            <input id="lead-email" type="email" placeholder="Email address" autocomplete="email">
            <button id="lead-send">Send</button>
          </div>
          <button id="lead-no">No thanks</button>
        </div>

        <!-- WhatsApp CTA (if client has WA and prefers it) -->
        ${hasWA ? `
        <div id="wa-bar">
          <span>Prefer to chat on WhatsApp?</span>
          <button id="wa-btn">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            WhatsApp
          </button>
        </div>` : ''}

        <div id="inp-area">
          <textarea id="inp" rows="1" placeholder="Type a message…" aria-label="Your message"></textarea>
          <button id="send" disabled aria-label="Send">
            <svg viewBox="0 0 24 24" fill="${onColor}">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </div>

        <div id="brand">Powered by <a href="https://heloo.online" target="_blank" rel="noopener">Helo</a></div>
      </div>
    `;
    shadow.appendChild(root);

    // ─── Refs ─────────────────────────────────────────────────────────────────
    const $ = id => shadow.getElementById(id);
    const btn       = $('btn');
    const win       = $('win');
    const closeBtn  = $('close-btn');
    const msgs      = $('msgs');
    const typing    = $('typing');
    const badge     = $('badge');
    const inp       = $('inp');
    const send      = $('send');
    const lead      = $('lead');
    const leadName  = $('lead-name');
    const leadEmail = $('lead-email');
    const leadSend  = $('lead-send');
    const leadNo    = $('lead-no');
    const waBar     = $('wa-bar');
    const waBtn     = $('wa-btn');

    // Show badge immediately — greeting is waiting
    badge.classList.add('show');

    // ─── Open / close ──────────────────────────────────────────────────────────
    function open() {
      if (isOpen) return;
      isOpen = true;
      badge.classList.remove('show');
      win.classList.add('open');
      inp.focus();
      if (messages.length === 0) greet();
    }

    function close() {
      isOpen = false;
      win.classList.remove('open');
    }

    btn.addEventListener('click', open);
    closeBtn.addEventListener('click', close);

    // Close on Escape
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) close(); });

    // ─── Greeting ─────────────────────────────────────────────────────────────
    function greet() {
      const text = c.greeting || `Hi! I'm ${c.botName}. How can I help?`;
      addBubble('bot', text); // UI only — do NOT add to messages array sent to API
    }

    // ─── Append bubbles ───────────────────────────────────────────────────────
    function addBubble(role, text) {
      const row = document.createElement('div');
      row.className = `row ${role}`;

      if (role === 'bot') {
        const av = document.createElement('div');
        av.className = 'av';
        av.textContent = initial;
        row.appendChild(av);
      }

      const bbl = document.createElement('div');
      bbl.className = 'bbl';
      bbl.textContent = text;
      row.appendChild(bbl);

      // Insert before typing indicator
      msgs.appendChild(row);
      msgs.scrollTop = msgs.scrollHeight;
    }

    function addBotBubble(text, countExchange = true) {
      addBubble('bot', text);
      messages.push({ role: 'assistant', content: text });
      if (countExchange) {
        botMsgCount++;
        checkResponseForCTAs(text);
      }
    }

    // Show WhatsApp / lead capture only when bot signals it can't fully help
    function checkResponseForCTAs(text) {
      const lower = text.toLowerCase();
      const botCantAnswer =
        lower.includes("don't have") ||
        lower.includes("i don't know") ||
        lower.includes("not sure") ||
        lower.includes("not certain") ||
        lower.includes("reach out") ||
        lower.includes("get in touch") ||
        lower.includes("email us") ||
        lower.includes("contact us") ||
        lower.includes("contact me") ||
        lower.includes("send us") ||
        lower.includes("whatsapp");

      // WhatsApp bar — only when bot mentions WhatsApp or directs to contact
      if (hasWA && waBar && lower.includes('whatsapp')) {
        setTimeout(() => waBar.classList.add('show'), 600);
      }

      // Lead capture — only when bot can't answer and directs visitor elsewhere
      if (!leadDone && botCantAnswer) {
        setTimeout(() => { if (!leadDone) lead.classList.add('show'); }, 900);
      }
    }

    // ─── Send message ─────────────────────────────────────────────────────────
    inp.addEventListener('input', () => {
      send.disabled = !inp.value.trim();
      inp.style.height = 'auto';
      inp.style.height = Math.min(inp.scrollHeight, 80) + 'px';
    });

    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!send.disabled) sendMsg();
      }
    });

    send.addEventListener('click', sendMsg);

    async function sendMsg() {
      const text = inp.value.trim();
      if (!text || isTyping) return;

      inp.value = '';
      inp.style.height = 'auto';
      send.disabled = true;

      if (!firstUserMsg) firstUserMsg = text;

      messages.push({ role: 'user', content: text });
      addBubble('user', text);

      // Show typing
      isTyping = true;
      msgs.appendChild(typing);
      typing.classList.add('show');
      msgs.scrollTop = msgs.scrollHeight;

      try {
        const res = await fetch(`${BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId, messages, sessionId }),
        });
        const data = await res.json();
        typing.classList.remove('show');
        isTyping = false;

        if (data.error === 'limit_reached') {
          addBotBubble(
            `Thanks for your interest! To continue chatting, please contact us directly at the details below.`,
            false
          );
        } else if (data.suspended) {
          addBotBubble(
            `This assistant is currently unavailable. Please contact us directly by email or phone.`,
            false
          );
          inp.disabled = true;
          send.disabled = true;
        } else if (data.text) {
          addBotBubble(data.text);
        } else {
          addBotBubble("Sorry, I'm having a moment. Please try again!", false);
        }
      } catch {
        typing.classList.remove('show');
        isTyping = false;
        addBotBubble('Connection issue — please try again.', false);
      }
    }

    // ─── Lead capture ─────────────────────────────────────────────────────────
    leadSend.addEventListener('click', submitLead);
    leadNo.addEventListener('click', () => {
      lead.classList.remove('show');
      leadDone = true;
    });

    async function submitLead() {
      const name  = (leadName.value  || '').trim();
      const email = (leadEmail.value || '').trim();

      leadName.style.borderColor  = name  ? '' : '#ff4757';
      leadEmail.style.borderColor = email ? '' : '#ff4757';
      if (!name || !email) return;

      leadSend.textContent = '…';
      leadSend.disabled = true;

      try {
        await fetch(`${BASE}/api/leads-capture`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId,
            name,
            email,
            firstQuestion: firstUserMsg || '',
            sessionId,
          }),
        });
      } catch {}

      leadDone = true;
      lead.classList.remove('show');
      addBotBubble(
        `Thanks ${name}! We'll be in touch at ${email} soon.`,
        false
      );
    }

    // ─── WhatsApp ─────────────────────────────────────────────────────────────
    if (waBtn && c.whatsappNumber) {
      waBtn.addEventListener('click', () => {
        const num  = c.whatsappNumber.replace(/\D/g, '');
        const text = encodeURIComponent(
          `Hi ${c.botName}! I was just chatting on your website and would like more info.`
        );
        window.open(`https://wa.me/${num}?text=${text}`, '_blank', 'noopener');
      });
    }
  }

  // ── Boot ──────────────────────────────────────────────────────────────────────
  async function boot() {
    cfg = await loadConfig();
    if (!cfg) return; // Silently fail — never break client's site

    if (document.body) {
      buildWidget(cfg);
    } else {
      document.addEventListener('DOMContentLoaded', () => buildWidget(cfg));
    }
  }

  boot();
})();
