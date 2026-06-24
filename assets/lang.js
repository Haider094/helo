/* ─────────────────────────────────────────────────
   Helo · Multi-language System
   Supported: EN (English) | FI (Suomi)
───────────────────────────────────────────────── */
(function () {
  'use strict';

  var T = {
    en: {
      code: 'EN', name: 'English', htmlLang: 'en',

      /* ── Nav ── */
      'nav.hiw':     'How it works',
      'nav.pricing': 'Pricing',
      'nav.demo':    'Demo',
      'nav.calc':    'Calculator',
      'nav.cta':     'Get your demo',
      'nav.cta.mob': 'Get your demo →',

      /* ── Footer ── */
      'footer.privacy': 'Privacy',
      'footer.terms':   'Terms',

      /* ── Index  -  Hero ── */
      'idx.badge':    'AI guest assistant · Tourism',
      'idx.h1a':      'Grow faster with',
      'idx.h1b':      'a chatbot built for your business.',
      'idx.sub':      'Helo learns your tours, prices, and policies. It handles every guest question while you focus on what matters.',
      'idx.cta1':     'Get my free demo',
      'idx.cta2':     'See it live →',
      'idx.trust1':   'No card needed',
      'idx.trust2':   'Live in 48 h',
      'idx.trust3':   'GDPR compliant',
      'idx.scroll':   'scroll',
      'idx.widhint':  'Ask about tours, prices…',
      'idx.widstat':  'Online · answers instantly',
      'idx.widnote':  'Works for any tourism, hospitality or service business',

      /* ── Proof strip ── */
      'idx.ps.langs':   'languages',
      'idx.ps.setup':   'setup',
      'idx.ps.answers': 'answers',
      'idx.ps.month':   'month',

      /* ── Why Helo ── */
      'idx.why.label':   'Why Helo',
      'idx.why.h2':      'Built for operators who<br><span class="alt glow">can\'t afford to miss</span> a booking.',
      'idx.why.c1.h':    'Never miss a 2am booking',
      'idx.why.c1.p':    'Guests ask when inspiration strikes: midnight, Christmas Eve, mid-flight. Helo replies in under 4 seconds. You wake up to a confirmed reservation.',
      'idx.why.c2.h':    'Every language, zero translation apps',
      'idx.why.c2.p':    'German families in January. Japanese couples in February. French groups in March. Helo speaks to everyone fluently, in their own words, not yours translated.',
      'idx.why.c3.h':    'Live before your next week starts',
      'idx.why.c3.p':    'No integrations. No developers. No IT tickets. Give us your website URL on Monday. Your chatbot is live and answering guests by Wednesday.',

      /* ── How it works ── */
      'idx.how.label': 'How it works',
      'idx.how.h2':    'From zero to<br><span class="alt glow">live in 48 hours</span>',
      'idx.how.sub':   'No tech team needed. No integrations. Just your website URL and we handle the rest.',
      'idx.how.a1.h':  'We read your website',
      'idx.how.a1.p':  'Give us your URL. Our system reads all your tours, prices, FAQs, and policies automatically. No copy-paste needed.',
      'idx.how.a2.h':  'You review the demo',
      'idx.how.a2.p':  'We send you a working demo trained on your business within 24 hours. Ask it hard questions. We tune it until it\'s right.',
      'idx.how.a3.h':  'One line of code',
      'idx.how.a3.p':  'Paste a single script tag into your website. Helo appears instantly. No plugins, no WordPress drama, no developers required.',
      'idx.how.a4.h':  'It answers all season',
      'idx.how.a4.p':  'From October to April, every guest, every language, every hour. You get a weekly digest of what people asked and booked.',

      /* ── Numbers ── */
      'idx.num.label': 'By the numbers',
      'idx.num.h2':    'The season<br><span class="alt glow">in one glance</span>',
      'idx.num.n1':    'guest questions<br>per average season',
      'idx.num.n2':    'resolved by Helo<br>without staff involvement',
      'idx.num.n3':    'languages understood<br>and answered fluently',

      /* ── Explore ── */
      'idx.exp.label':  'Explore',
      'idx.exp.t1.h':   'Try the live demo',
      'idx.exp.t1.p':   'Ask Helo real questions about a Lapland aurora tour. See exactly what your guests would experience.',
      'idx.exp.t1.cta': 'Open demo →',
      'idx.exp.t2.h':   'Calculate your ROI',
      'idx.exp.t2.p':   'Enter your season length and average booking value. See what Helo saves you in missed conversions.',
      'idx.exp.t2.cta': 'Run calculator →',

      /* ── Finale ── */
      'idx.fin.label': 'Ready?',
      'idx.fin.h2':    'Your demo.<br><span class="alt glow">Free. In 24 hours.</span>',
      'idx.fin.body':  'We read your website, build you a working AI assistant, and send it over. No commitment. If you love it, we go live.',
      'idx.fin.cta':   'Get my free demo',
      'idx.fin.micro': 'Setup, review, and live. All within 48 hours.',

      /* ── How It Works page ── */
      'hiw.label':   'The process',
      'hiw.h1':      'You do <span class="glow">nothing.</span><br><span class="alt">That\'s the point.</span>',
      'hiw.a1.h':    'We read your website',
      'hiw.a1.p':    'Send your address. Your tours, prices, FAQs, booking terms and PDFs become the assistant\'s knowledge automatically. You write nothing, train nothing.',
      'hiw.a2.h':    'You approve the demo',
      'hiw.a2.p':    'Within two days, a private link arrives. Ask it your hardest guest questions. Anything off? We tune the answers until they\'re exactly right. Two rounds included.',
      'hiw.a3.h':    'We install it',
      'hiw.a3.p':    'One small code snippet on your website. We handle it with you or your web person. Takes minutes, breaks nothing.',
      'hiw.a4.h':    'It answers all season',
      'hiw.a4.p':    'Every visitor gets instant answers in their language, day and night. Warm leads land in your inbox. You update tours or prices? It re-learns.',
      'hiw.rules.label': 'The ground rules',
      'hiw.rules.h2': 'Safe. <span class="alt">Honest.</span> <span class="glow">Yours.</span>',
      'hiw.qa1.h':   'It never invents',
      'hiw.qa1.p':   'The assistant answers only from your approved content. No made-up prices, no imaginary promises. Unknown question? It hands the guest to your email or WhatsApp.',
      'hiw.qa2.h':   'GDPR by default',
      'hiw.qa2.p':   'EU-compliant data handling, privacy-policy template included, and no guest data used to train public AI models.',
      'hiw.qa3.h':   'You own everything',
      'hiw.qa3.p':   'Your content, your guest data, your account. Stop the care plan anytime. The assistant keeps working and we hand you the keys.',
      'hiw.qa4.h':   'Built for seasons',
      'hiw.qa4.p':   'Pause in May, relaunch in November. Seasonal businesses shouldn\'t pay for silence. So they don\'t.',
      'hiw.tsr.h':   'Two days from now, <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">it\'s answering.</span>',
      'hiw.tsr.p':   'Start with the free demo: your website, your tours, zero commitment.',
      'hiw.tsr.cta': 'Start now',

      /* ── Pricing page ── */
      'prc.label':   'What it costs',
      'prc.h1':      'Setup once.<br><span class="alt">Run all season.</span>',
      'prc.intro':   'One setup fee. One monthly service fee. No hidden platform costs, no per-message surprises. Every package starts with a free demo before you commit to anything.',
      'prc.setup':   'one-time setup',
      'prc.most':    'Most chosen',
      'prc.f.msgs1': '150 guest conversations / month',
      'prc.f.trained': 'Assistant trained on your website',
      'prc.f.langs': '90+ languages out of the box',
      'prc.f.install': 'Installed & tested on your site',
      'prc.f.leads': 'Lead capture: name and email',
      'prc.f.msgs3': '500 guest conversations / month',
      'prc.f.starter': 'Everything in Explorer',
      'prc.f.pdf':   'PDF & document uploads',
      'prc.f.wa':    'WhatsApp contact handoff',
      'prc.f.prio.setup': 'Priority setup in 48 hours',
      'prc.f.msgs10': '2,000 guest conversations / month',
      'prc.f.growth': 'Everything in Season',
      'prc.f.domain': 'Custom widget branding',
      'prc.f.seasonal': 'Seasonal welcome flows',
      'prc.f.prio.sup': 'Dedicated WhatsApp support line',
      'prc.plan.cta': 'Get started →',
      'prc.ent.p':   'Unlimited guest conversations, white-label widget, CRM integrations, dedicated account manager and SLA-backed support. Priced per your volume and needs.',
      'prc.ent.cta': 'Talk to us →',
      'prc.num.n1':  'of routine guest questions handled instantly (industry estimate)',
      'prc.num.n2':  'more qualified leads reported in AI-messaging case studies',
      'prc.num.n3':  'from "yes" to live on your website, every time',
      'prc.faq.label': 'The questions',
      'prc.faq.h2':  'Honest <span class="alt">answers.</span>',
      'prc.faq.q1':  'What if the AI says something wrong?',
      'prc.faq.a1':  'The assistant only answers from your approved content. No invented prices, no invented promises. Anything it cannot answer gets handed to your email or WhatsApp. You review and approve the demo before anything goes live.',
      'prc.faq.q2':  'Is this GDPR-compliant?',
      'prc.faq.a2':  'Yes. EU-compliant data handling, a privacy-policy template included, and no guest data used to train public AI models.',
      'prc.faq.q3':  'We update prices every season. Is that a problem?',
      'prc.faq.a3':  'No. Tell us, or simply update your website, and the assistant re-learns within 24 hours. Content updates are included in all monthly plans.',
      'prc.faq.q4':  'Does it work with our booking system?',
      'prc.faq.a4':  'It links guests directly into your existing booking flow: Bókun, Johku, TrekkSoft or a simple form. It doesn\'t replace your system; it fills it.',
      'prc.faq.q5':  'What does the monthly fee cover?',
      'prc.faq.a5':  'Platform hosting, AI usage costs, content updates, and answer-quality monitoring. All bundled into one flat fee. Explorer covers up to 150 guest conversations/month, Season 500, Lodge 2,000. No surprise bills.',
      'prc.faq.q6':  'Can I pause during the off-season?',
      'prc.faq.a6':  'Yes. Just let us know before your quiet period and we\'ll pause billing. Your assistant stays in place and re-activates the moment your season starts. No re-setup needed.',
      'prc.fin.h2':  'Test it <span class="glow">free</span> first.',
      'prc.fin.p':   'Every package starts with a demo built from your website. Decide after you\'ve talked to it.',
      'prc.fin.cta': 'Get my free demo',

      /* ── Demo page ── */
      'dem.label':   'The proof',
      'dem.h1':      'Don\'t take our word.<br><span class="glow">Take its.</span>',
      'dem.intro':   'This assistant belongs to a fictional Lapland safari company. Yours is trained on <strong style="color:var(--text)">your</strong> website: same experience, your tours, your prices.',
      'dem.qa1.h':   'It knows the business',
      'dem.qa1.p':   'Prices, pickups, what to wear at −25°C, cancellation terms. All learned from the website automatically.',
      'dem.qa2.h':   'Any language, instantly',
      'dem.qa2.p':   'German guests ask in German. French in French. The assistant follows.',
      'dem.qa3.h':   'Questions become bookings',
      'dem.qa3.p':   'It captures emails and hands warm leads to your inbox, not to your competitor.',
      'dem.tsr.h':   'Now imagine it on <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">your website.</span>',
      'dem.tsr.p':   'Send us your address. Within two days you test an assistant trained on your own tours and prices. Free, no card, no commitment.',
      'dem.tsr.cta': 'Get my free demo',

      /* ── Calculator page ── */
      'calc.label':  'The free tool',
      'calc.h1':     'Count the bookings<br><span class="alt">you never saw.</span>',
      'calc.intro':  'Adjust the sliders to match your business. The result is an estimate of what slow replies cost you per season, and what instant answers are worth.',
      'calc.panel.h': 'Your season',
      'calc.lbl.q':  'Guest questions arriving outside office hours, per night',
      'calc.lbl.val': 'Average booking value',
      'calc.lbl.conv': 'Share of askers who book when answered instantly',
      'calc.lbl.nights': 'Season length, nights',
      'calc.note':   'Assumption: half of overnight questions are lost to competitors who reply faster. Cost side uses the Season setup (€490) plus the monthly fee (€69/mo) for your season length. Estimates, not promises. Your demo will tell you more.',
      'calc.r.lost': 'Revenue lost to silence, per season',
      'calc.r.cost': 'Helo cost, full season',
      'calc.r.roi':  'Return on every euro',
      'calc.r.cta':  'Stop the loss. Get a free demo.',
      'calc.faq.label': 'Why this matters',
      'calc.faq.h2': 'Overnight replies <span class="glow">decide bookings.</span>',
      'calc.faq.body': 'Tourism guests plan across time zones: a traveller in Tokyo or New York is comparing Lapland operators while Finland sleeps. Research on lead response consistently shows the first business to answer wins a large share of bookings. Speed matters more than price for first contact. An AI assistant doesn\'t replace your service; it makes sure the conversation starts with you instead of a faster competitor.',
      'calc.faq.q1': 'How does the calculator estimate my loss?',
      'calc.faq.a1': 'Overnight questions per night × the share who would book when answered instantly × an assumed 50% lost to slow replies × your average booking value × season length. The cost side uses our Season setup (€490) plus the monthly fee (€69/month) for your season. All inputs are adjustable. It\'s an estimate to frame the decision, not a promise.',
      'calc.faq.q2': 'What counts as an "overnight question"?',
      'calc.faq.a2': 'Any guest message arriving when nobody can reply within minutes: website forms and chats at night, weekends, busy tour hours. For many operators that\'s most messages. Check your inbox timestamps for a quick reality check.',
      'calc.faq.q3': 'Is the result realistic?',
      'calc.faq.a3': 'It depends on your inputs, so use your real numbers. The free demo is the honest next step: it shows actual guest questions answered with your actual content before you pay anything.',
      'calc.tsr.h':  'Numbers are nice. <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">Proof is better.</span>',
      'calc.tsr.p':  'Talk to the live demo assistant. Ask it the same questions your guests ask you.',
      'calc.tsr.cta': 'Try the live demo',

      /* ── Contact page ── */
      'con.label':   'The beginning',
      'con.h1':      'Send your website.<br><span class="glow">Get it answering.</span>',
      'con.intro':   'Within two days you get a private link to your own assistant, trained on your tours and prices. Test it with your hardest guest questions, then decide.',
      'con.f.name':  'Your name',
      'con.f.biz':   'Business name',
      'con.f.site':  'Website address',
      'con.f.msg':   'Anything we should know? (optional)',
      'con.f.submit': 'Request my free demo',
      'con.f.note':  'Sends directly to us, or opens your email app as a backup.',
      'con.ways.label': 'What to expect',
      'con.w1.b':    'Day 1: we scan your site',
      'con.w1.s':    'We read your tours, prices, and FAQs to understand your business before we build anything.',
      'con.w2.b':    'Day 2: your bot preview is ready',
      'con.w2.s':    'Test your assistant with your actual content. If something needs tuning, we fix it — two rounds of revisions included.',
      'con.w3.b':    'You decide, no pressure',
      'con.w3.s':    'Happy with it? We go live. Not ready? No invoice, no obligation.',
      'con.w4.b':    'Prefer WhatsApp?',
      'con.w4.s':    'Message us directly. It is the fastest way to get a quick answer or start the process.',
      'con.w5.b':    'GDPR-safe by default',
      'con.w5.s':    'EU data handling. Your content stays yours, never shared, never sold.',

      /* ── Checkout ── */
      'chk.plan.h2':     'Your plan',
      'chk.plan.change': '← Change plan',
      'chk.h1':          'Get started',
      'chk.sub':         'Your demo is free. We\'ll build it from your website and let you test it before anything goes live. Payment reserves your setup slot.',
      'chk.billing.m':   'Monthly',
      'chk.billing.a':   'Annual <span class="save-tag">save ~25%</span>',
      'chk.l.biz':       'Business name *',
      'chk.l.url':       'Your website URL',
      'chk.l.email':     'Your email address *',
      'chk.l.type':      'Business type',
      'chk.l.wa':        'WhatsApp number <span style="font-weight:400;text-transform:none;opacity:.6">(optional)</span>',
      'chk.l.wa.hint':   'Used when guests ask to contact you directly via WhatsApp',
      'chk.l.book':      'Booking / reservation URL <span style="font-weight:400;text-transform:none;opacity:.6">(optional)</span>',
      'chk.l.book.hint': 'The chatbot will direct guests here when they ask to book',
      'chk.submit':      'Subscribe & pay →',
      'chk.secure':      'Secure payment via Stripe. We never store your card details.',
      'chk.setup.label': 'one-time setup',
      'chk.period.m':    'month',
      'chk.period.a':    'month, billed annually',
      'chk.bt.tourism':  'Tourism / outdoor activities',
      'chk.bt.hotel':    'Hotel / accommodation',
      'chk.bt.restaurant': 'Restaurant / café',
      'chk.bt.retail':   'Retail / shop',
      'chk.bt.other':    'Other',

      /* ── Privacy + Terms ── */
      'pri.label':   'Privacy policy',
      'pri.h1':      'Short. Readable. <span class="glow">GDPR.</span>',
      'trm.label':   'Terms of service',
      'trm.h1':      'Short. Fair. <span class="glow">Honest.</span>',
    },

    fi: {
      code: 'FI', name: 'Suomi', htmlLang: 'fi',

      /* ── Nav ── */
      'nav.hiw':     'Näin se toimii',
      'nav.pricing': 'Hinnoittelu',
      'nav.demo':    'Demo',
      'nav.calc':    'Laskuri',
      'nav.cta':     'Hanki demo',
      'nav.cta.mob': 'Hanki demo →',

      /* ── Footer ── */
      'footer.privacy': 'Tietosuoja',
      'footer.terms':   'Käyttöehdot',

      /* ── Index  -  Hero ── */
      'idx.badge':    'AI-vierasassistentti · Matkailu',
      'idx.h1a':      'Kasva nopeammin',
      'idx.h1b':      'yrityksellesi räätälöidyn chatbotin avulla.',
      'idx.sub':      'Helo oppii kierroksesi, hintasi ja käytäntösi. Se vastaa kaikkiin vieraskysymyksiin, jotta voit keskittyä olennaiseen.',
      'idx.cta1':     'Hanki ilmainen demo',
      'idx.cta2':     'Katso se livenä →',
      'idx.trust1':   'Ei luottokorttia',
      'idx.trust2':   'Livenä 48 t',
      'idx.trust3':   'GDPR-yhteensopiva',
      'idx.scroll':   'vieritä',
      'idx.widhint':  'Kysy kierroksista, hinnoista…',
      'idx.widstat':  'Online · vastaa heti',
      'idx.widnote':  'Toimii kaikille matkailu-, majoitus- tai palveluyrityksille',

      /* ── Proof strip ── */
      'idx.ps.langs':   'kieltä',
      'idx.ps.setup':   'käyttöönotto',
      'idx.ps.answers': 'vastauksia',
      'idx.ps.month':   'kk',

      /* ── Why Helo ── */
      'idx.why.label':   'Miksi Helo',
      'idx.why.h2':      'Operaattoreille, joilla ei ole varaa<br><span class="alt glow">menettää yhtään varausta.</span>',
      'idx.why.c1.h':    'Älä missaa yövarausta',
      'idx.why.c1.p':    'Vieraat kysyvät silloin kun inspiraatio iskee: puoliyöllä, joulunpyhinä, lennolla. Helo vastaa alle 4 sekunnissa. Heräät vahvistettuun varaukseen.',
      'idx.why.c2.h':    'Kaikki kielet, ei käännösohjelmia',
      'idx.why.c2.p':    'Saksalaiset perheet tammikuussa. Japanilaiset pariskunnat helmikuussa. Ranskalaiset ryhmät maaliskuussa. Helo puhuu kaikille sujuvasti, heidän omilla sanoillaan.',
      'idx.why.c3.h':    'Livenä ennen ensi viikkoa',
      'idx.why.c3.p':    'Ei integraatioita. Ei kehittäjiä. Ei IT-tikettejä. Anna meille sivustosi URL maanantaina. Chatbotisi vastaa vieraille jo keskiviikkona.',

      /* ── How it works ── */
      'idx.how.label': 'Näin se toimii',
      'idx.how.h2':    'Nollasta livenä<br><span class="alt glow">48 tunnissa</span>',
      'idx.how.sub':   'Ei tarvita teknistä tiimiä. Ei integraatioita. Vain sivustosi URL. Me hoidamme loput.',
      'idx.how.a1.h':  'Luemme sivustosi',
      'idx.how.a1.p':  'Anna meille URL. Järjestelmämme lukee kaikki kierroksesi, hintasi, UKK:si ja käytäntösi automaattisesti. Ei kopiointia tarvita.',
      'idx.how.a2.h':  'Tarkistat demon',
      'idx.how.a2.p':  'Lähetämme sinulle toimivan demon 24 tunnissa. Esitä vaikeat kysymykset. Säädämme kunnes se on täydellinen.',
      'idx.how.a3.h':  'Yksi koodirivi',
      'idx.how.a3.p':  'Liitä yksi script-tagi sivustollesi. Helo ilmestyy heti. Ei liitännäisiä, ei WordPress-draamaa, ei kehittäjiä tarvita.',
      'idx.how.a4.h':  'Se vastaa koko kauden',
      'idx.how.a4.p':  'Lokakuusta huhtikuuhun, jokainen vieras, jokainen kieli, joka tunti. Saat viikoittaisen yhteenvedon siitä, mitä ihmiset kysyivät ja varasi.',

      /* ── Numbers ── */
      'idx.num.label': 'Luvuissa',
      'idx.num.h2':    'Kausi<br><span class="alt glow">yhdellä silmäyksellä</span>',
      'idx.num.n1':    'vieraskysymystä<br>per kausi keskimäärin',
      'idx.num.n2':    'ratkaisee Helo<br>ilman henkilöstöä',
      'idx.num.n3':    'kieltä ymmärrettynä<br>ja vastattu sujuvasti',

      /* ── Explore ── */
      'idx.exp.label':  'Tutustu',
      'idx.exp.t1.h':   'Kokeile live-demoa',
      'idx.exp.t1.p':   'Esitä Helolle oikeita kysymyksiä Lapin revontuliretkestä. Näe tarkalleen mitä vieraasi kokisivat.',
      'idx.exp.t1.cta': 'Avaa demo →',
      'idx.exp.t2.h':   'Laske ROI:si',
      'idx.exp.t2.p':   'Syötä kauden pituus ja keskimääräinen varausarvo. Katso mitä Helo säästää menetetyissä konversioissa.',
      'idx.exp.t2.cta': 'Käytä laskuria →',

      /* ── Finale ── */
      'idx.fin.label': 'Valmis?',
      'idx.fin.h2':    'Sinun demosi.<br><span class="alt glow">Ilmainen. 24 tunnissa.</span>',
      'idx.fin.body':  'Luemme sivustosi, rakennamme toimivan AI-assistentin ja lähetämme sen sinulle. Ei sitoumusta. Jos rakastat sitä, mennään livenä.',
      'idx.fin.cta':   'Hanki ilmainen demo',
      'idx.fin.micro': 'Asennus, tarkistus ja livenä. Kaikki 48 tunnissa.',

      /* ── How It Works page ── */
      'hiw.label':   'Prosessi',
      'hiw.h1':      'Sinä et tee <span class="glow">mitään.</span><br><span class="alt">Se on koko idea.</span>',
      'hiw.a1.h':    'Luemme sivustosi',
      'hiw.a1.p':    'Lähetä osoitteesi. Kierroksesi, hintasi, UKK:si, varausehdot ja PDF:t muuttuvat automaattisesti assistentin tietopohjaksi. Et kirjoita mitään, et kouluta mitään.',
      'hiw.a2.h':    'Hyväksyt demon',
      'hiw.a2.p':    'Kahden päivän kuluessa saat yksityisen linkin. Kysy siltä kovimmat vieraskysymyksesi. Jotain pielessä? Hienosäädämme vastaukset täydellisiksi. Kaksi kierrosta mukana.',
      'hiw.a3.h':    'Asennamme sen',
      'hiw.a3.p':    'Yksi pieni koodinpätkä sivustollesi. Hoidamme sen kanssasi tai webmasterisi kanssa. Kestää minuutteja, ei riko mitään.',
      'hiw.a4.h':    'Se vastaa koko kauden',
      'hiw.a4.p':    'Jokainen kävijä saa välittömät vastaukset omalla kielellään, päivällä ja yöllä. Lämpimiä liidejä tulostuu sähköpostiisi. Päivitit kierroksia tai hintoja? Se oppii uudelleen.',
      'hiw.rules.label': 'Pelisäännöt',
      'hiw.rules.h2': 'Turvallinen. <span class="alt">Rehellinen.</span> <span class="glow">Sinun.</span>',
      'hiw.qa1.h':   'Se ei koskaan keksi',
      'hiw.qa1.p':   'Assistentti vastaa vain hyväksytystä sisällöstäsi. Ei keksittyjä hintoja, ei epätodellisia lupauksia. Tuntematon kysymys? Se ohjaa vieraan sähköpostiisi tai WhatsAppiin.',
      'hiw.qa2.h':   'GDPR oletuksena',
      'hiw.qa2.p':   'EU:n mukainen tietojenkäsittely, tietosuojakäytäntömalli mukana, eikä vieraiden dataa käytetä julkisten AI-mallien koulutukseen.',
      'hiw.qa3.h':   'Omistat kaiken',
      'hiw.qa3.p':   'Sisältösi, vierasdatasi, tilisi. Lopeta hoitosuunnitelma milloin tahansa. Assistentti jatkaa toimintaansa ja luovutamme avaimet sinulle.',
      'hiw.qa4.h':   'Rakennettu kausille',
      'hiw.qa4.p':   'Tauota toukokuussa, käynnistä uudelleen marraskuussa. Kausiyritysten ei pitäisi maksaa hiljaisuudesta. Joten ne eivät maksa.',
      'hiw.tsr.h':   'Kahden päivän päästä <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">se vastaa.</span>',
      'hiw.tsr.p':   'Aloita ilmaisella demolla: sivustosi, kierroksesi, nolla sitoumusta.',
      'hiw.tsr.cta': 'Aloita nyt',

      /* ── Pricing page ── */
      'prc.label':   'Mitä se maksaa',
      'prc.h1':      'Asenna kerran.<br><span class="alt">Pyöri koko kauden.</span>',
      'prc.intro':   'Yksi käyttöönottomaksu. Yksi kuukausimaksu. Ei piilokustannuksia, ei per-viesti-yllätyksiä. Jokainen paketti alkaa ilmaisella demolla ennen kuin sitoudut mihinkään.',
      'prc.setup':   'kertamaksu',
      'prc.most':    'Suosituin',
      'prc.f.msgs1': '150 vieraskeskustelua / kuukausi',
      'prc.f.trained': 'Assistentti koulutettu sivustollesi',
      'prc.f.langs': '90+ kieltä valmiina',
      'prc.f.install': 'Asennettu ja testattu sivustollesi',
      'prc.f.leads': 'Liidienhankinta: nimi ja sähköposti',
      'prc.f.msgs3': '500 vieraskeskustelua / kuukausi',
      'prc.f.starter': 'Kaikki Explorer-paketissa',
      'prc.f.pdf':   'PDF- ja dokumenttilataukset',
      'prc.f.wa':    'WhatsApp-kontaktiohjaus',
      'prc.f.prio.setup': 'Prioriteettiasennus 48 tunnissa',
      'prc.f.msgs10': '2 000 vieraskeskustelua / kuukausi',
      'prc.f.growth': 'Kaikki Season-paketissa',
      'prc.f.domain': 'Mukautettu widget-brändäys',
      'prc.f.seasonal': 'Kausikohtaiset tervetuloviestit',
      'prc.f.prio.sup': 'Oma WhatsApp-tukikanava',
      'prc.plan.cta': 'Aloita →',
      'prc.ent.p':   'Rajattomat vieraskeskustelut, white-label-widget, CRM-integraatiot, oma asiakasvastaava ja SLA-tuettu tuki. Hinnoiteltu volyymin ja tarpeidesi mukaan.',
      'prc.ent.cta': 'Ota yhteyttä →',
      'prc.num.n1':  'rutiinivieraskysymyksistä käsitellään heti (alan arvio)',
      'prc.num.n2':  'enemmän laadukkaita liidejä AI-viestintätapaustutkimuksissa',
      'prc.num.n3':  '"kyllästä" sivustollesi livenä. Lupauksemme.',
      'prc.faq.label': 'Kysymykset',
      'prc.faq.h2':  'Rehelliset <span class="alt">vastaukset.</span>',
      'prc.faq.q1':  'Entä jos AI sanoo jotain väärää?',
      'prc.faq.a1':  'Assistentti vastaa vain hyväksytystä sisällöstäsi. Se ei keksi hintoja tai lupauksia. Mitä ei voi vastata, se ohjaa sähköpostiisi tai WhatsAppiin. Tarkistat ja hyväksyt demon ennen kuin mitään menee livenä.',
      'prc.faq.q2':  'Onko tämä GDPR-yhteensopiva?',
      'prc.faq.a2':  'Kyllä. EU:n mukainen tietojenkäsittely, tietosuojakäytäntömalli mukana, eikä vieraiden dataa käytetä julkisten AI-mallien koulutukseen.',
      'prc.faq.q3':  'Päivitämme hintoja joka kausi. Onko se ongelma?',
      'prc.faq.a3':  'Ei. Kerro meille tai päivitä sivustosi, ja assistentti oppii uudelleen 24 tunnissa. Sisältöpäivitykset sisältyvät kaikkiin kuukausipaketteihin.',
      'prc.faq.q4':  'Toimiiko se varausjärjestelmämme kanssa?',
      'prc.faq.a4':  'Se ohjaa vieraat suoraan olemassa olevaan varausvirrankulkuusi: Bókun, Johku, TrekkSoft tai yksinkertainen lomake. Se ei korvaa järjestelmääsi; se täyttää sen.',
      'prc.faq.q5':  'Mitä kuukausimaksu kattaa?',
      'prc.faq.a5':  'Alustan hostaus, AI-käyttökustannukset, sisältöpäivitykset ja vastaustason seuranta, kaikki yhdessä kiinteässä hinnassa. Explorer kattaa 150 vieraskeskustelua/kk, Season 500, Lodge 2 000. Ei yllätyksiä.',
      'prc.faq.q6':  'Voinko keskeyttää hiljaisella kaudella?',
      'prc.faq.a6':  'Kyllä. Ilmoita meille ennen hiljaista kauttasi ja keskeytämme laskutuksen. Assistenttisi pysyy paikallaan ja aktivoituu uudelleen kauden alkaessa. Ei uudelleenmäärittelyä tarvita.',
      'prc.fin.h2':  'Testaa se ensin <span class="glow">ilmaiseksi.</span>',
      'prc.fin.p':   'Jokainen paketti alkaa sivustostasi rakennetulla demolla. Päätä sen jälkeen kun olet jutellut sen kanssa.',
      'prc.fin.cta': 'Hanki ilmainen demo',

      /* ── Demo page ── */
      'dem.label':   'Todiste',
      'dem.h1':      'Älä usko meitä.<br><span class="glow">Usko sitä.</span>',
      'dem.intro':   'Tämä assistentti kuuluu kuvitteelliselle lappilaiselle safariyritykselle. Sinun assistenttisi koulutetaan <strong style="color:var(--text)">sinun</strong> sivustollasi. Sama kokemus, sinun kierroksesi, sinun hintasi.',
      'dem.qa1.h':   'Se tuntee yrityksen',
      'dem.qa1.p':   'Hinnat, kuljetukset, mitä pukea −25°C:ssa, peruutusehdot. Kaikki opittu sivustolta automaattisesti.',
      'dem.qa2.h':   'Mikä tahansa kieli, heti',
      'dem.qa2.p':   'Saksalaiset vieraat kysyvät saksaksi. Ranskalaiset ranskaksi. Assistentti seuraa.',
      'dem.qa3.h':   'Kysymyksistä tulee varauksia',
      'dem.qa3.p':   'Se kerää sähköpostit ja toimittaa lämpimät liidit sähköpostiisi, ei kilpailijallesi.',
      'dem.tsr.h':   'Kuvittele se nyt <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">sivustollasi.</span>',
      'dem.tsr.p':   'Lähetä osoitteesi. Kahden päivän kuluessa testaat assistenttia, joka on koulutettu omilla kierroksillasi ja hinnoillasi. Ilmainen, ei luottokorttia, ei sitoumusta.',
      'dem.tsr.cta': 'Hanki ilmainen demo',

      /* ── Calculator page ── */
      'calc.label':  'Ilmainen työkalu',
      'calc.h1':     'Laske varaukset<br><span class="alt">joita et koskaan nähnyt.</span>',
      'calc.intro':  'Säädä liukusäätimiä vastaamaan yritystäsi. Tulos on arvio siitä, mitä hitaat vastaukset maksavat sinulle per kausi ja mitä välittömät vastaukset ovat arvoisia.',
      'calc.panel.h': 'Sinun kautesi',
      'calc.lbl.q':  'Vieraskysymyksiä toimistoaikojen ulkopuolella, per yö',
      'calc.lbl.val': 'Varauksen keskiarvo',
      'calc.lbl.conv': 'Osuus kysyjistä jotka varaavat heti vastattuina',
      'calc.lbl.nights': 'Kauden pituus, öitä',
      'calc.note':   'Oletus: puolet yön kysymyksistä menetetään kilpailijoille jotka vastaavat nopeammin. Kustannuspuoli käyttää Season-asennusta (490 €) plus kuukausimaksua (69 €/kk) kauden pituudelle. Arvioita, ei lupauksia. Demosi kertoo enemmän.',
      'calc.r.lost': 'Hiljaisuudesta menetetty liikevaihto, per kausi',
      'calc.r.cost': 'Helon hinta, koko kausi',
      'calc.r.roi':  'Tuotto jokaiselle eurolle',
      'calc.r.cta':  'Lopeta tappio. Ilmainen demo.',
      'calc.faq.label': 'Miksi tämä on tärkeää',
      'calc.faq.h2': 'Yöllä annetut vastaukset <span class="glow">ratkaisevat varaukset.</span>',
      'calc.faq.body': 'Matkailuvieraat suunnittelevat aikavyöhykkeiden välillä: matkailija Tokiossa tai New Yorkissa vertailee Lapin operaattoreita Suomen nukkuessa. Tutkimukset liidivastausnopeudesta osoittavat johdonmukaisesti, että ensimmäinen vastaaja voittaa suuren osan varauksista. Nopeus on tärkeämpää kuin hinta ensimmäisessä kontaktissa. AI-assistentti ei korvaa palveluasi; se varmistaa, että keskustelu alkaa sinun kanssasi eikä nopeamman kilpailijan kanssa.',
      'calc.faq.q1': 'Miten laskuri arvioi tappioni?',
      'calc.faq.a1': 'Yöllisiä kysymyksiä per yö × osuus jotka varaisivat heti vastattuina × oletus 50% menetetty hitaille vastaajille × varauksen keskiarvo × kauden pituus. Kustannuspuoli käyttää Season-asennustamme (490 €) plus kuukausimaksua (69 €/kk) kaudellesi. Kaikki syötteet ovat säädettävissä. Se on arvio päätöksen jäsentämiseksi, ei lupaus.',
      'calc.faq.q2': 'Mikä lasketaan "yölliseksi kysymykseksi"?',
      'calc.faq.a2': 'Mikä tahansa vierasviesti joka saapuu kun kukaan ei voi vastata minuuteissa: sivuston lomakkeet ja chatit yöllä, viikonloppuisin, kiireisinä retkitunteina. Monille operaattoreille se on useimmat viestit. Tarkista saapuneen postin aikaleimoja nopeaksi todellisuustarkistukseksi.',
      'calc.faq.q3': 'Onko tulos realistinen?',
      'calc.faq.a3': 'Se riippuu syötteistäsi, joten käytä todellisia lukujasi. Ilmainen demo on rehellinen seuraava askel: se näyttää todelliset vieraskysymykset vastattuna todellisella sisällölläsi ennen kuin maksat mitään.',
      'calc.tsr.h':  'Luvut ovat hyviä. <span style="background:linear-gradient(100deg,var(--aurora),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent">Todiste on parempi.</span>',
      'calc.tsr.p':  'Puhu live-demo-assistentin kanssa. Kysy siltä samoja kysymyksiä joita vieraasi kysyvät sinulta.',
      'calc.tsr.cta': 'Kokeile live-demoa',

      /* ── Contact page ── */
      'con.label':   'Alku',
      'con.h1':      'Lähetä sivustosi.<br><span class="glow">Saa se vastaamaan.</span>',
      'con.intro':   'Kahden päivän kuluessa saat yksityisen linkin omaan assistenttiisi, joka on koulutettu kierroksillasi ja hinnoillasi. Testaa sitä kovimmilla vieraskysymyksilläsi. Sitten päätä.',
      'con.f.name':  'Nimesi',
      'con.f.biz':   'Yrityksen nimi',
      'con.f.site':  'Verkkosivuosoite',
      'con.f.msg':   'Jotain mitä meidän tulisi tietää? (valinnainen)',
      'con.f.submit': 'Pyydä ilmainen demo',
      'con.f.note':  'Lähettää suoraan meille, tai avaa sähköpostisovelluksesi varmuuskopiona.',
      'con.ways.label': 'Mitä odottaa',
      'con.w1.b':    'Päivä 1: skannaamme sivustosi',
      'con.w1.s':    'Luemme kierroksesi, hintasi ja UKK:si ymmärtääksemme yrityksesi ennen kuin rakennamme mitään.',
      'con.w2.b':    'Päivä 2: bottisi esikatselu on valmis',
      'con.w2.s':    'Testaa assistenttiasi omalla sisällölläsi. Jos jotain tarvitsee hienosäätää, korjaamme sen — kaksi korjauskierrosta mukana.',
      'con.w3.b':    'Sinä päätät, ei painostusta',
      'con.w3.s':    'Tyytyväinen? Mennään livenä. Ei vielä valmis? Ei laskua, ei velvoitetta.',
      'con.w4.b':    'Suositko WhatsAppia?',
      'con.w4.s':    'Lähetä meille viesti suoraan, nopein tapa saada vastaus tai aloittaa prosessi.',
      'con.w5.b':    'GDPR-turvallinen oletuksena',
      'con.w5.s':    'EU:n tietojenkäsittely. Sisältösi pysyy sinulla, eikä sitä koskaan jaeta tai myydä.',

      /* ── Checkout ── */
      'chk.plan.h2':     'Valitsemasi paketti',
      'chk.plan.change': '← Vaihda pakettia',
      'chk.h1':          'Aloita nyt',
      'chk.sub':         'Demo on ilmainen. Rakennamme sen sivustoltasi ja annamme sinun testata sitä ennen kuin mitään menee livenä. Maksu varaa asennuspaikkasi.',
      'chk.billing.m':   'Kuukausittain',
      'chk.billing.a':   'Vuosittain <span class="save-tag">säästä ~25%</span>',
      'chk.l.biz':       'Yrityksen nimi *',
      'chk.l.url':       'Verkkosivusi URL',
      'chk.l.email':     'Sähköpostiosoitteesi *',
      'chk.l.type':      'Yritystyyppi',
      'chk.l.wa':        'WhatsApp-numero <span style="font-weight:400;text-transform:none;opacity:.6">(valinnainen)</span>',
      'chk.l.wa.hint':   'Käytetään kun vieraat pyytävät yhteystietojasi WhatsAppin kautta',
      'chk.l.book':      'Varaus-URL <span style="font-weight:400;text-transform:none;opacity:.6">(valinnainen)</span>',
      'chk.l.book.hint': 'Chatbotti ohjaa vieraat tänne kun he haluavat tehdä varauksen',
      'chk.submit':      'Tilaa & maksa →',
      'chk.secure':      'Suojattu maksu Stripen kautta. Emme koskaan tallenna korttitietojasi.',
      'chk.setup.label': 'kertamaksu',
      'chk.period.m':    'kuukausi',
      'chk.period.a':    'kuukausi, laskutetaan vuosittain',
      'chk.bt.tourism':  'Matkailu / ulkoilma-aktiviteetit',
      'chk.bt.hotel':    'Hotelli / majoitus',
      'chk.bt.restaurant': 'Ravintola / kahvila',
      'chk.bt.retail':   'Vähittäiskauppa / liike',
      'chk.bt.other':    'Muu',

      /* ── Privacy + Terms ── */
      'pri.label':   'Tietosuojakäytäntö',
      'pri.h1':      'Lyhyt. Luettava. <span class="glow">GDPR.</span>',
      'trm.label':   'Käyttöehdot',
      'trm.h1':      'Lyhyt. Reilu. <span class="glow">Rehellinen.</span>',
    }
  };

  /* ── Expose globals for other scripts (e.g. checkout.html renderPlan) ── */
  window.heloT       = T;
  window.heloGetLang = function () { return getLang(); };

  /* ── Helpers ── */

  function getLang() {
    return localStorage.getItem('helo-lang') || 'en';
  }

  function applyLang(code) {
    var t = T[code];
    if (!t) return;

    /* html[lang] */
    document.documentElement.lang = t.htmlLang;

    /* Switcher button label */
    var codeEl = document.getElementById('heloLangCode');
    if (codeEl) codeEl.textContent = t.code;

    /* Active state in dropdown */
    document.querySelectorAll('.lang-opt').forEach(function (el) {
      el.classList.toggle('active', el.dataset.lang === code);
    });

    /* textContent replacements */
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = t[el.dataset.i18n];
      if (v !== undefined) el.textContent = v;
    });

    /* innerHTML replacements (spans, <br>, etc.) */
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var v = t[el.dataset.i18nHtml];
      if (v !== undefined) el.innerHTML = v;
    });

    /* Notify checkout page to re-render plan card with new language */
    if (typeof window.__heloRenderPlan === 'function') window.__heloRenderPlan(code);
  }

  function setLang(code) {
    if (!T[code]) return;
    localStorage.setItem('helo-lang', code);
    applyLang(code);
  }

  /* ── Init ── */

  function initLang() {
    applyLang(getLang());

    var btn  = document.getElementById('heloLangBtn');
    var drop = document.getElementById('heloLangDrop');
    if (!btn || !drop) return;

    /* Toggle dropdown */
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var isOpen = drop.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });

    /* Select language */
    document.querySelectorAll('.lang-opt').forEach(function (el) {
      el.addEventListener('click', function () {
        setLang(el.dataset.lang);
        drop.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      });
    });

    /* Close on outside click */
    document.addEventListener('click', function () {
      drop.classList.remove('open');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLang);
  } else {
    initLang();
  }

})();
