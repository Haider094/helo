/**
 * Helo Widget — client embed script
 *
 * Paste this ONE LINE on any client's website:
 * <script src="https://chat.heloo.online/widget.js" data-client-id="YOUR-CLIENT-ID"></script>
 *
 * That's it. Everything else is automatic.
 *
 * What this script does:
 * 1. Reads data-client-id from the <script> tag
 * 2. Fetches client config from /api/config (branding, colors, greeting)
 * 3. Injects a floating chat bubble into the page
 * 4. Handles conversation via /api/chat
 * 5. Handles lead capture when visitor asks or offering has contactToBook
 *
 * No dependencies. No framework. Vanilla JS + CSS-in-JS.
 * Works on any website.
 */

(function () {
  'use strict';

  // ── Read clientId from the script tag ────────────────────────────────
  const scriptTag = document.currentScript ||
    document.querySelector('script[data-client-id]');

  const clientId = scriptTag?.getAttribute('data-client-id');
  if (!clientId) {
    console.warn('[Helo] Missing data-client-id on script tag. Widget not loaded.');
    return;
  }

  // Don't init twice
  if (window.__heloLoaded) return;
  window.__heloLoaded = true;

  // ── Config ────────────────────────────────────────────────────────────
  // Chat API base — same origin as where widget.js is served from.
  // When served from chat.heloo.online, API calls go to chat.heloo.online/api/...
  const scriptSrc = (scriptTag?.src || '');
  const BASE_URL  = scriptSrc ? new URL(scriptSrc).origin : '';

  // ── State ─────────────────────────────────────────────────────────────
  let config       = null;
  let isOpen       = false;
  let isTyping     = false;
  let leadCaptured = false;

  // Session persistence via sessionStorage:
  //   - Survives accidental page refresh (same tab = same session = 1 conversation counted)
  //   - Cleared when the tab is closed (next visit = new session = new conversation)
  //   - Separate per tab (two open tabs = two independent sessions)
  const SESSION_KEY  = `helo_sid_${clientId}`;
  const MESSAGES_KEY = `helo_msgs_${clientId}`;

  let sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = Math.random().toString(36).slice(2);
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }

  // Restore conversation history from previous page load (if any)
  let messages = (() => {
    try { return JSON.parse(sessionStorage.getItem(MESSAGES_KEY) || '[]'); }
    catch { return []; }
  })();

  function saveMessages() {
    try { sessionStorage.setItem(MESSAGES_KEY, JSON.stringify(messages)); }
    catch {} // sessionStorage full or unavailable — silent fail
  }

  // ── Inject widget CSS ─────────────────────────────────────────────────
  function injectStyles(primaryColor) {
    const color = primaryColor || '#1a1a2e';
    const id    = 'helo-widget-styles';
    if (document.getElementById(id)) return;

    const css = `
      :root { --helo-primary: ${color}; --helo-primary-dark: ${darken(color, 15)}; }
      #helo-widget * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
      #helo-trigger {
        position: fixed; bottom: 24px; right: 24px; z-index: 99998;
        width: 56px; height: 56px; border-radius: 50%;
        background: var(--helo-primary); border: none; cursor: pointer;
        box-shadow: 0 4px 16px rgba(0,0,0,.3);
        display: flex; align-items: center; justify-content: center;
        transition: transform .2s, box-shadow .2s;
      }
      #helo-trigger:hover { transform: scale(1.08); box-shadow: 0 6px 20px rgba(0,0,0,.35); }
      #helo-trigger svg { width: 26px; height: 26px; fill: #fff; }
      #helo-panel {
        position: fixed; bottom: 90px; right: 24px; z-index: 99999;
        width: 360px; max-width: calc(100vw - 32px);
        height: 520px; max-height: calc(100vh - 110px);
        border-radius: 16px; overflow: hidden;
        box-shadow: 0 12px 48px rgba(0,0,0,.25);
        display: flex; flex-direction: column;
        background: #fff;
        transform: translateY(16px) scale(.97);
        opacity: 0; pointer-events: none;
        transition: transform .22s cubic-bezier(.34,1.56,.64,1), opacity .18s;
      }
      #helo-panel.open { transform: translateY(0) scale(1); opacity: 1; pointer-events: all; }
      #helo-header {
        background: var(--helo-primary);
        padding: 14px 16px;
        display: flex; align-items: center; gap: 10px; flex-shrink: 0;
      }
      #helo-header-avatar {
        width: 38px; height: 38px; border-radius: 50%;
        background: rgba(255,255,255,.2);
        display: flex; align-items: center; justify-content: center;
        font-size: 18px; font-weight: 700; color: #fff;
        overflow: hidden; flex-shrink: 0;
      }
      #helo-header-avatar img { width: 100%; height: 100%; object-fit: cover; }
      #helo-header-info { flex: 1; min-width: 0; }
      #helo-header-name { color: #fff; font-size: 14px; font-weight: 600; }
      #helo-header-status { color: rgba(255,255,255,.75); font-size: 12px; }
      #helo-close {
        background: none; border: none; cursor: pointer; padding: 4px;
        color: rgba(255,255,255,.8); display: flex;
      }
      #helo-close:hover { color: #fff; }
      #helo-messages {
        flex: 1; overflow-y: auto; padding: 16px;
        display: flex; flex-direction: column; gap: 10px;
        scroll-behavior: smooth;
      }
      .helo-msg {
        max-width: 82%; word-wrap: break-word; font-size: 14px; line-height: 1.45;
      }
      .helo-msg.bot {
        align-self: flex-start;
        background: #f1f1f1; color: #1a1a1a;
        padding: 10px 13px; border-radius: 4px 14px 14px 14px;
      }
      .helo-msg.user {
        align-self: flex-end;
        background: var(--helo-primary); color: #fff;
        padding: 10px 13px; border-radius: 14px 4px 14px 14px;
      }
      .helo-msg.typing {
        display: flex; align-items: center; gap: 5px; padding: 12px 14px;
      }
      .helo-dot {
        width: 7px; height: 7px; border-radius: 50%;
        background: #888; animation: heloDot 1.2s infinite;
      }
      .helo-dot:nth-child(2) { animation-delay: .2s; }
      .helo-dot:nth-child(3) { animation-delay: .4s; }
      @keyframes heloDot { 0%,80%,100%{transform:scale(.6);opacity:.4} 40%{transform:scale(1);opacity:1} }
      .helo-booking-btn {
        display: inline-block; margin-top: 8px;
        background: var(--helo-primary); color: #fff !important;
        text-decoration: none; padding: 8px 14px;
        border-radius: 8px; font-size: 13px; font-weight: 500;
        transition: opacity .15s;
      }
      .helo-booking-btn:hover { opacity: .85; }
      #helo-input-area {
        padding: 10px 12px; border-top: 1px solid #eee;
        display: flex; gap: 8px; align-items: flex-end; flex-shrink: 0;
      }
      #helo-input {
        flex: 1; border: 1px solid #ddd; border-radius: 10px;
        padding: 9px 12px; font-size: 14px; resize: none;
        max-height: 100px; outline: none; line-height: 1.4;
        transition: border-color .15s;
      }
      #helo-input:focus { border-color: var(--helo-primary); }
      #helo-send {
        background: var(--helo-primary); border: none; border-radius: 10px;
        width: 38px; height: 38px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0; transition: opacity .15s;
      }
      #helo-send:hover { opacity: .85; }
      #helo-send svg { width: 18px; height: 18px; fill: #fff; }
      #helo-footer {
        text-align: center; font-size: 11px; color: #bbb;
        padding: 5px 0 8px; flex-shrink: 0;
      }
      #helo-footer a { color: #bbb; text-decoration: none; }
      #helo-footer a:hover { color: #888; }
      /* Lead capture form */
      #helo-lead-form {
        background: #f8f8f8; border-radius: 12px;
        padding: 14px; margin-top: 6px;
        display: flex; flex-direction: column; gap: 8px;
        align-self: flex-start; width: 100%;
      }
      .helo-field {
        border: 1px solid #ddd; border-radius: 8px;
        padding: 8px 10px; font-size: 13px; outline: none;
        transition: border-color .15s; background: #fff; width: 100%;
      }
      .helo-field:focus { border-color: var(--helo-primary); }
      .helo-submit {
        background: var(--helo-primary); color: #fff;
        border: none; border-radius: 8px; padding: 9px 14px;
        font-size: 13px; font-weight: 600; cursor: pointer;
        transition: opacity .15s;
      }
      .helo-submit:hover { opacity: .88; }
    `;

    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    document.head.appendChild(style);
  }

  // ── Color utility ─────────────────────────────────────────────────────
  function darken(hex, pct) {
    try {
      const n = parseInt(hex.replace('#', ''), 16);
      const r = Math.max(0, (n >> 16) - pct);
      const g = Math.max(0, ((n >> 8) & 0xff) - pct);
      const b = Math.max(0, (n & 0xff) - pct);
      return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
    } catch { return hex; }
  }

  // ── Build widget DOM ──────────────────────────────────────────────────
  function buildWidget(cfg) {
    const wrap = document.createElement('div');
    wrap.id = 'helo-widget';

    // Trigger bubble
    const trigger = document.createElement('button');
    trigger.id = 'helo-trigger';
    trigger.setAttribute('aria-label', 'Open chat');
    trigger.innerHTML = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>`;

    // Panel
    const panel = document.createElement('div');
    panel.id = 'helo-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', `Chat with ${cfg.businessName}`);

    // Header
    const initials = (cfg.botName || cfg.businessName || 'H').charAt(0).toUpperCase();
    const avatarContent = cfg.logoUrl
      ? `<img src="${cfg.logoUrl}" alt="${cfg.businessName}" onerror="this.parentElement.textContent='${initials}'">`
      : initials;

    panel.innerHTML = `
      <div id="helo-header">
        <div id="helo-header-avatar">${avatarContent}</div>
        <div id="helo-header-info">
          <div id="helo-header-name">${cfg.botName || cfg.businessName}</div>
          <div id="helo-header-status">AI Assistant · Online</div>
        </div>
        <button id="helo-close" aria-label="Close chat">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div id="helo-messages" role="log" aria-live="polite" aria-label="Chat messages"></div>
      <div id="helo-input-area">
        <textarea id="helo-input" placeholder="Write a message…" rows="1" aria-label="Your message"></textarea>
        <button id="helo-send" aria-label="Send message">
          <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>
        </button>
      </div>
      <div id="helo-footer">Powered by <a href="https://heloo.online" target="_blank" rel="noopener">Helo</a></div>
    `;

    wrap.appendChild(trigger);
    wrap.appendChild(panel);
    document.body.appendChild(wrap);

    // ── Events ──
    trigger.addEventListener('click', togglePanel);
    panel.querySelector('#helo-close').addEventListener('click', closePanel);

    const input = panel.querySelector('#helo-input');
    const send  = panel.querySelector('#helo-send');

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 100) + 'px';
    });
    send.addEventListener('click', sendMessage);

    // If conversation history exists (e.g. after a page refresh), restore it.
    // Otherwise show the greeting as normal.
    if (messages.length > 0) {
      messages.forEach(m => {
        if (m.role === 'user')      addUserMessage(m.content);
        else if (m.role === 'assistant') addBotMessage(m.content);
      });
    } else {
      addBotMessage(cfg.greeting || `Hi! I'm ${cfg.botName || 'here'} to help. What can I answer for you?`);
    }
  }

  // ── Panel control ─────────────────────────────────────────────────────
  function togglePanel() {
    isOpen ? closePanel() : openPanel();
  }

  function openPanel() {
    isOpen = true;
    document.getElementById('helo-panel')?.classList.add('open');
    document.getElementById('helo-trigger')?.setAttribute('aria-label', 'Close chat');
    setTimeout(() => document.getElementById('helo-input')?.focus(), 250);
  }

  function closePanel() {
    isOpen = false;
    document.getElementById('helo-panel')?.classList.remove('open');
    document.getElementById('helo-trigger')?.setAttribute('aria-label', 'Open chat');
  }

  // ── Message rendering ─────────────────────────────────────────────────
  function addBotMessage(text, bookingLinks = []) {
    const msgBox = document.getElementById('helo-messages');
    if (!msgBox) return;

    const el = document.createElement('div');
    el.className = 'helo-msg bot';
    el.textContent = text;

    // Append booking link buttons
    bookingLinks.forEach(link => {
      const a = document.createElement('a');
      a.href      = link.url;
      a.target    = '_blank';
      a.rel       = 'noopener';
      a.className = 'helo-booking-btn';
      a.textContent = `→ ${link.label}`;
      el.appendChild(document.createElement('br'));
      el.appendChild(a);
    });

    msgBox.appendChild(el);
    scrollToBottom();
  }

  function addUserMessage(text) {
    const msgBox = document.getElementById('helo-messages');
    if (!msgBox) return;
    const el = document.createElement('div');
    el.className = 'helo-msg user';
    el.textContent = text;
    msgBox.appendChild(el);
    scrollToBottom();
  }

  function showTypingIndicator() {
    removeTypingIndicator();
    const msgBox = document.getElementById('helo-messages');
    if (!msgBox) return;
    const el = document.createElement('div');
    el.className = 'helo-msg bot typing';
    el.id = 'helo-typing';
    el.innerHTML = '<span class="helo-dot"></span><span class="helo-dot"></span><span class="helo-dot"></span>';
    msgBox.appendChild(el);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    document.getElementById('helo-typing')?.remove();
  }

  function showLeadForm() {
    if (leadCaptured) return;
    const msgBox = document.getElementById('helo-messages');
    if (!msgBox) return;

    const form = document.createElement('div');
    form.id = 'helo-lead-form';
    form.innerHTML = `
      <input class="helo-field" id="helo-lead-name"  type="text"  placeholder="Your name"  autocomplete="name">
      <input class="helo-field" id="helo-lead-email" type="email" placeholder="Your email" autocomplete="email">
      <button class="helo-submit" id="helo-lead-submit">Send →</button>
    `;
    msgBox.appendChild(form);

    form.querySelector('#helo-lead-submit').addEventListener('click', submitLead);
    scrollToBottom();
  }

  async function submitLead() {
    const name  = document.getElementById('helo-lead-name')?.value.trim();
    const email = document.getElementById('helo-lead-email')?.value.trim();
    if (!name || !email) return;

    leadCaptured = true;
    document.getElementById('helo-lead-form')?.remove();

    const lastQuestion = messages.filter(m => m.role === 'user').pop()?.content || '';

    try {
      await fetch(`${BASE_URL}/api/leads-capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, name, email, firstQuestion: lastQuestion }),
      });
    } catch {}

    addBotMessage(`Got it, ${name}! The team will be in touch at ${email}. Anything else I can help with?`);
  }

  function scrollToBottom() {
    const msgBox = document.getElementById('helo-messages');
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
  }

  // ── Send message ──────────────────────────────────────────────────────
  async function sendMessage() {
    if (isTyping) return;

    const input = document.getElementById('helo-input');
    const text  = input?.value.trim();
    if (!text) return;

    input.value = '';
    input.style.height = 'auto';

    // Add to history + render
    messages.push({ role: 'user', content: text });
    saveMessages();
    addUserMessage(text);

    // Show typing
    isTyping = true;
    showTypingIndicator();

    try {
      const r = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, messages, sessionId }),
      });

      removeTypingIndicator();
      isTyping = false;

      if (!r.ok) {
        addBotMessage("Sorry, I'm having a connection issue. Please try again in a moment.");
        return;
      }

      const data = await r.json();
      const reply = data.text || data.reply || '';

      messages.push({ role: 'assistant', content: reply });
      saveMessages();
      addBotMessage(reply);

      // Check if we should show lead form
      if (!leadCaptured && shouldOfferContact(text, reply)) {
        setTimeout(() => {
          addBotMessage("Leave your details and the team will follow up directly:");
          showLeadForm();
        }, 600);
      }

    } catch {
      removeTypingIndicator();
      isTyping = false;
      addBotMessage("Sorry, I couldn't reach the server. Please try again.");
    }
  }

  // ── Heuristic: should we offer contact? ──────────────────────────────
  function shouldOfferContact(userText, botReply) {
    const combined = (userText + ' ' + botReply).toLowerCase();

    // Visitor explicitly asked for contact
    const askPatterns = [
      'contact me', 'call me', 'email me', 'reach me', 'follow up',
      'get in touch', 'someone contact', 'talk to someone', 'speak to',
      'whatsapp', 'custom quote', 'group booking', 'private tour',
      'price on request', 'contact us to book',
    ];

    return askPatterns.some(p => combined.includes(p));
  }

  // ── Init ──────────────────────────────────────────────────────────────
  async function init() {
    try {
      // Fetch client config
      const r = await fetch(`${BASE_URL}/api/config?clientId=${encodeURIComponent(clientId)}`);
      if (!r.ok) throw new Error(`Config fetch failed: ${r.status}`);
      const cfg = await r.json();
      config = cfg;

      // Inject styles with client's brand color
      injectStyles(cfg.primaryColor);

      // Build widget
      buildWidget(cfg);

    } catch (err) {
      console.warn('[Helo] Failed to load widget config:', err.message);
      // Fallback: still load with defaults so widget isn't dead
      const fallback = {
        businessName: 'Support',
        botName:      'Assistant',
        greeting:     'Hi! How can I help you today?',
        primaryColor: '#1a1a2e',
      };
      injectStyles(fallback.primaryColor);
      buildWidget(fallback);
    }
  }

  // Defer init until DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
