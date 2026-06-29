/**
 * Helo — /api/scan
 *
 * Crawls a client's website using a hybrid approach:
 *   1. Plain fetch (fast, covers SSR/SSG: WordPress, Webflow, Shopify, Next.js SSR)
 *   2. Jina.ai Reader API fallback for JS-rendered SPAs (React, Vue, Angular)
 *      → Free at r.jina.ai — no paid plan needed
 *      → Optional: set JINA_API_KEY env var for higher rate limits
 *
 * Auto-resume: scan pauses at TIME_BUDGET_MS and saves the remaining URL queue
 * to KV. The admin UI automatically calls again with { resume: true } until
 * the full site is indexed — no manual intervention needed.
 *
 * POST /api/scan
 * Body: { clientId, url, adminKey, append?, resume?, extraSeeds? }
 *   append  — if true, add to existing KB instead of replacing
 *   resume  — if true, restore saved queue from KV and continue (implies append)
 *
 * Bindings required:
 *   HELO_KV      — KV namespace
 *   ADMIN_SECRET — env var (protects this endpoint)
 *   AI           — Workers AI (embeddings + offerings extraction)
 *
 * Optional:
 *   JINA_API_KEY — Free API key from jina.ai (10M free tokens, higher rate limits)
 *   VECTORIZE    — Vectorize index "helo-kb" (384-dim cosine)
 *   GROQ_API_KEY — Groq fallback for offerings extraction
 */

const MAX_PAGES       = 20;   // max pages per round (auto-resume handles the rest)
const TIME_BUDGET_MS  = 22000; // stop crawl at 22s — leaves ~8s for embeddings + KV writes
const CHUNK_WORDS     = 400;
const MAX_OFFERINGS   = 50;
const EMBED_BATCH     = 8;
const MIN_WORDS_PLAIN = 150;  // below this, use Jina for full JS-rendered content

const PRIORITY_SLUGS = [
  'tours', 'tour', 'activities', 'services', 'packages', 'rooms',
  'menu', 'shop', 'products', 'faq', 'pricing', 'price', 'about',
  'contact', 'accommodation', 'safaris', 'safari', 'experiences',
];

// ── Main handler ──────────────────────────────────────────────────────────────

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { clientId, url } = body;
    const resume = body.resume === true;
    const append = body.append === true || resume; // resume always implies append

    // Accept the admin key from the Authorization header (preferred, not logged
    // in URLs) or the request body (used by the Stripe webhook's internal call).
    const authHeader = request.headers.get('Authorization') || '';
    const adminKey   = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : body.adminKey;

    if (!adminKey || adminKey !== env.ADMIN_SECRET) {
      return json({ error: 'Unauthorized' }, 401);
    }
    if (!clientId || !url) {
      return json({ error: 'clientId and url are required' }, 400);
    }

    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) return json({ error: `Client not found: ${clientId}` }, 404);

    console.log(`[scan] Starting for ${clientId} → ${url} (append=${append}, resume=${resume})`);

    // ── 1. Load existing KB — needed for both append mode and re-scan ─────────
    const existingIndex     = await env.HELO_KV.get(`client:${clientId}:kb:index`, 'json') ?? [];
    const existingOfferings = await env.HELO_KV.get(`client:${clientId}:offerings`, 'json') ?? [];
    const chunkOffset       = append ? existingIndex.length : 0;

    if (!append && env.VECTORIZE && existingIndex.length > 0) {
      try {
        await env.VECTORIZE.deleteByIds(existingIndex.map(e => e.key));
        console.log(`[scan] Deleted ${existingIndex.length} old vectors`);
      } catch (err) {
        console.warn('[scan] Vector delete failed (non-fatal):', err.message);
      }
    }

    // ── 2. Collect extra seed URLs (booking URL auto-added from config) ───────
    // On resume, skip extra seeds — they were already fetched in round 1
    const extraSeeds = Array.isArray(body.extraSeeds) ? [...body.extraSeeds] : [];
    if (!resume) {
      const bookingUrl = (config.generalBookingUrl || config.bookingUrl || '').trim();
      if (bookingUrl && bookingUrl !== url && !extraSeeds.includes(bookingUrl)) {
        extraSeeds.unshift(bookingUrl);
        console.log(`[scan] Auto-adding booking URL as extra seed: ${bookingUrl}`);
      }
    }

    // ── 3. Load resume state from KV (if continuing a paused scan) ───────────
    const resumeKey = `client:${clientId}:scan:resume`;
    let resumeState = null;
    if (resume) {
      resumeState = await env.HELO_KV.get(resumeKey, 'json');
      if (resumeState) {
        console.log(`[scan] Resuming: ${resumeState.queue?.length ?? 0} URLs in queue`);
      } else {
        console.warn('[scan] Resume requested but no state found — starting fresh');
      }
    }

    // ── 4. Crawl website + force-fetch extra seeds ────────────────────────────
    const crawlResult = await crawlSite(url, MAX_PAGES, env, extraSeeds, resumeState);
    const { pages, remainingQueue, paused } = crawlResult;
    console.log(`[scan] Crawled ${pages.length} pages${paused ? ` — paused, ${remainingQueue.length} URLs still queued` : ' — complete'}`);

    // ── 5. Chunk text + extract offerings from each page ──────────────────────
    // Offerings extraction uses Workers AI + Groq (each an outbound fetch call).
    // Cloudflare free plan caps at 50 subrequests per Worker invocation, so we
    // only run it on pages that are likely to list bookable services / pricing.
    // Extra seeds (e.g. booking/campaigns URL) always get offerings extraction.
    const OFFERING_SLUGS = [
      'services', 'service', 'pricing', 'price', 'prices', 'campaigns', 'campaign',
      'packages', 'package', 'tours', 'tour', 'products', 'shop', 'booking',
      'offers', 'offer', 'activities', 'rooms', 'menu', 'faq', 'safaris',
      'safari', 'experiences', 'experience',
    ];

    let allChunks    = [];
    let allOfferings = [];

    for (const page of pages) {
      allChunks = allChunks.concat(chunkText(page.text, page.url));

      // Determine if this page is worth running AI offerings extraction on
      let pagePath = page.url.toLowerCase();
      try { pagePath = new URL(page.url).pathname.toLowerCase(); } catch {}

      const isExtraSeed = extraSeeds.some(seed => {
        try {
          return new URL(seed).href.replace(/\/$/, '') === new URL(page.url).href.replace(/\/$/, '');
        } catch { return false; }
      });

      if (isExtraSeed || OFFERING_SLUGS.some(s => pagePath.includes(s))) {
        console.log(`[scan] Extracting offerings from: ${page.url}`);
        allOfferings = allOfferings.concat(await extractOfferings(page.text, page.url, env));
      }
    }

    // Deduplicate offerings by name — merge with existing if appending
    const baseOfferings = append ? existingOfferings : [];
    const seen  = new Set();
    const dedup = [];
    for (const o of [...baseOfferings, ...allOfferings]) {
      const k = o.name.toLowerCase().trim();
      if (!seen.has(k)) { seen.add(k); dedup.push(o); }
    }
    const finalOfferings = dedup.slice(0, MAX_OFFERINGS);

    // ── 6. Store chunks in KV (append mode starts numbering from chunkOffset) ──
    const chunkIndex = append ? [...existingIndex] : [];
    for (let i = 0; i < allChunks.length; i++) {
      const chunkKey = `client:${clientId}:kb:chunk:${chunkOffset + i}`;
      await env.HELO_KV.put(chunkKey, allChunks[i].text, {
        metadata: { url: allChunks[i].url, index: chunkOffset + i },
      });
      chunkIndex.push({
        key:     chunkKey,
        preview: allChunks[i].text.slice(0, 150),
        url:     allChunks[i].url,
      });
    }

    // ── 7. Generate embeddings + upsert into Vectorize ────────────────────────
    let vectorsInserted = 0;
    if (env.VECTORIZE && env.AI && allChunks.length > 0) {
      try {
        const vectors = [];
        for (let i = 0; i < allChunks.length; i += EMBED_BATCH) {
          const batch = allChunks.slice(i, i + EMBED_BATCH);
          const texts = batch.map(c => c.text.slice(0, 1500));
          const res   = await env.AI.run('@cf/baai/bge-small-en-v1.5', { text: texts });
          const embeddings = res?.data ?? [];
          for (let j = 0; j < embeddings.length; j++) {
            if (embeddings[j]?.length) {
              vectors.push({
                id:       `client:${clientId}:kb:chunk:${chunkOffset + i + j}`,
                values:   embeddings[j],
                metadata: { clientId },
              });
            }
          }
        }
        if (vectors.length > 0) {
          await env.VECTORIZE.upsert(vectors);
          vectorsInserted = vectors.length;
          console.log(`[scan] Inserted ${vectorsInserted} vectors into Vectorize`);
        }
      } catch (err) {
        console.warn('[scan] Vectorize upsert failed (non-fatal, keyword fallback will work):', err.message);
      }
    }

    // ── 8. Persist index, offerings, updated config ───────────────────────────
    await env.HELO_KV.put(`client:${clientId}:kb:index`,  JSON.stringify(chunkIndex));
    await env.HELO_KV.put(`client:${clientId}:offerings`, JSON.stringify(finalOfferings));
    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify({
      ...config,
      kbLastUpdated: new Date().toISOString(),
      kbChunkCount:  chunkIndex.length,
      kbPageCount:   append ? (config.kbPageCount ?? 0) + pages.length : pages.length,
      vectorized:    vectorsInserted > 0 || (append && config.vectorized === true),
    }));

    // ── 9. Save or clear resume state ────────────────────────────────────────
    const canResume = paused && remainingQueue.length > 0;
    if (canResume) {
      // Save queue for next round — expires in 10 minutes if not continued
      await env.HELO_KV.put(resumeKey, JSON.stringify({
        queue:   remainingQueue,
        visited: crawlResult.visited,
      }), { expirationTtl: 600 });
      console.log(`[scan] Saved resume state: ${remainingQueue.length} URLs queued for next round`);
    } else {
      // Scan complete — remove any leftover resume state
      await env.HELO_KV.delete(resumeKey).catch(() => {});
    }

    console.log(`[scan] Done: ${pages.length} pages this round, ${allChunks.length} new chunks (${chunkIndex.length} total), ${finalOfferings.length} offerings, ${vectorsInserted} vectors`);

    return json({
      success:        true,
      clientId,
      append,
      paused,
      canResume,
      remainingUrls:  remainingQueue.length,
      pagesScanned:   pages.length,
      chunksCreated:  allChunks.length,
      totalChunks:    chunkIndex.length,
      offeringsFound: finalOfferings.length,
      vectorsInserted,
      offerings:      finalOfferings,
    });

  } catch (err) {
    console.error('[scan] Error:', err);
    return json({ error: 'Scan failed due to an internal error. Check logs and try again.' }, 500);
  }
}

// ── Crawler ───────────────────────────────────────────────────────────────────
//
// Returns { pages, remainingQueue, visited, paused }
//   pages         — pages fetched this round
//   remainingQueue — URLs still to crawl (non-empty only when paused=true)
//   visited        — serializable array of visited URLs (for resume state)
//   paused         — true if stopped early due to time budget

async function crawlSite(startUrl, maxPages, env, extraSeeds = [], resumeState = null) {
  const startTime = Date.now();
  const base      = new URL(startUrl);
  const visited   = new Set(resumeState?.visited ?? []);
  const pages     = [];

  // ── Force-fetch cross-domain extra seeds (e.g. Bókun, TrekkSoft booking URLs) ─
  // Skip on resume — already done in round 1.
  // We grab their content but do NOT follow outbound links from them.
  if (!resumeState) {
    for (const seed of extraSeeds) {
      if (!seed) continue;
      try {
        const seedHost = new URL(seed).hostname;
        if (seedHost === base.hostname) continue; // same domain → handled in queue below
        const cleanSeed = seed.replace(/\/$/, '');
        const result    = await fetchPage(cleanSeed, env);
        if (result) {
          visited.add(cleanSeed);
          pages.push({ url: cleanSeed, text: result.text });
          console.log(`[scan] Force-fetched external seed: ${cleanSeed} (${result.text.split(/\s+/).length} words)`);
        }
      } catch (err) {
        console.warn(`[scan] External seed fetch failed for ${seed}:`, err.message);
      }
    }
  }

  // ── Same-domain seeds go to the FRONT of the queue (crawled before main URL) ─
  // We also track them so the crawl loop can force Jina rendering on them —
  // these are admin-configured priority pages (e.g. campaigns/pricing) where
  // plain fetch returns JS placeholder values instead of real prices.
  const sameDomainSeeds = resumeState
    ? []  // on resume, queue is already restored from saved state
    : extraSeeds
        .filter(s => { try { return new URL(s).hostname === base.hostname; } catch { return false; } })
        .map(s => s.replace(/\/$/, ''));

  // Normalized set of extra-seed URLs so we can force Jina on them in the loop
  const forcedJinaUrls = new Set(sameDomainSeeds);

  // Restore queue from resume state, or start fresh
  const queue = resumeState?.queue
    ? [...resumeState.queue]
    : [...sameDomainSeeds, startUrl];

  while (queue.length > 0 && pages.length < maxPages) {
    // ── Time check — stop before hitting Cloudflare's 30-second wall clock limit ─
    // We stop at TIME_BUDGET_MS to leave buffer for embeddings + KV writes.
    if (Date.now() - startTime >= TIME_BUDGET_MS) {
      console.log(`[scan] Time budget reached (${Date.now() - startTime}ms) — pausing with ${queue.length} URLs remaining`);
      return { pages, remainingQueue: [...queue], visited: [...visited], paused: true };
    }

    const rawUrl     = queue.shift();
    const normalized = normalizeUrl(rawUrl, base);
    if (!normalized || visited.has(normalized)) continue;
    visited.add(normalized);

    // Force Jina for admin-configured priority URLs so we get JS-rendered prices,
    // not the placeholder values that plain fetch returns
    const forceJina = forcedJinaUrls.has(normalized);

    try {
      const result = await fetchPage(normalized, env, forceJina);
      if (!result) continue;
      pages.push({ url: normalized, text: result.text });

      // Extract links from raw HTML (always available from plain fetch)
      if (result.html) {
        const links       = extractLinks(result.html, base, normalized);
        const prioritized = sortByPriority(links, PRIORITY_SLUGS);
        for (const link of prioritized) {
          if (!visited.has(link) && pages.length + queue.length < maxPages * 2) {
            queue.push(link);
          }
        }
      }
    } catch (err) {
      console.warn(`[scan] Failed to fetch ${normalized}:`, err.message);
    }
  }

  return { pages, remainingQueue: [], visited: [...visited], paused: false };
}

// Fetch one page — plain fetch first, Jina.ai fallback for JS-rendered pages
async function fetchPage(url, env, forceJina = false) {
  // Hard-stop for document files — they consume subrequests for zero value.
  // normalizeUrl already blocks them from link extraction, but this is the
  // final safety net in case they slip through via some other path.
  try {
    if (/\.(docx?|xlsx?|pptx?|pdf|csv)$/i.test(new URL(url).pathname)) {
      console.log(`[scan] Skipping document file: ${url}`);
      return null;
    }
  } catch {}

  let html = null;
  let text = null;

  // ── Step 1: Plain fetch (fast, zero cost) ────────────────────────────────
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'HeloBot/1.0 (AI guest assistant setup; heloo.online)',
        'Accept': 'text/html',
      },
      cf: { timeout: 8000 },
    });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/html')) {
        html = await res.text();
        text = stripHtml(html);
      }
    }
  } catch (err) {
    console.warn(`[scan] Plain fetch failed for ${url}:`, err.message);
  }

  // If we got enough content AND Jina is not forced, plain fetch is sufficient.
  // forceJina=true is used for admin-configured priority URLs (booking/campaigns page)
  // where prices are JS-rendered and the HTML has only placeholder values.
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount >= MIN_WORDS_PLAIN && !forceJina) {
    return { html, text };
  }

  // ── Step 2: Jina.ai Reader API — handles JS-rendered pages, free ─────────
  console.log(`[scan] ${url} → ${wordCount} words from plain fetch, trying Jina.ai reader`);
  try {
    const jinaHeaders = {
      'Accept': 'text/plain',
      'X-Return-Format': 'text',
    };
    if (env.JINA_API_KEY) {
      jinaHeaders['Authorization'] = `Bearer ${env.JINA_API_KEY}`;
    }

    const jinaRes = await fetch(`https://r.jina.ai/${url}`, {
      headers: jinaHeaders,
      cf: { timeout: 20000 },
    });

    if (jinaRes.ok) {
      const jinaText = await jinaRes.text();
      const jinaWords = jinaText.split(/\s+/).filter(Boolean).length;
      console.log(`[scan] Jina got ${jinaWords} words for ${url}`);

      if (jinaText.length >= 80) {
        // Use Jina text for content, keep plain fetch html for link extraction
        return { html: html ?? '', text: jinaText };
      }
    }
  } catch (err) {
    console.warn(`[scan] Jina.ai failed for ${url}:`, err.message);
  }

  // Fall back to whatever plain fetch gave us
  return (text && text.length >= 80) ? { html, text } : null;
}

function extractLinks(html, base, currentUrl) {
  const links = [];
  const regex = /href=["']([^"'#?]+)["']/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], currentUrl).href;
      const norm     = normalizeUrl(resolved, base);
      if (norm) links.push(norm);
    } catch {}
  }
  return [...new Set(links)];
}

function normalizeUrl(url, base) {
  try {
    const u = new URL(url);
    if (u.hostname !== base.hostname) return null;
    if (/\.(pdf|docx|doc|xlsx|pptx|jpg|jpeg|png|gif|svg|ico|css|js|woff|ttf|zip|xml|json)$/i.test(u.pathname)) return null;
    if (/\/(wp-admin|wp-login|cart|checkout|login|register|account|auth)\b/i.test(u.pathname)) return null;
    u.hash = ''; u.search = '';
    return u.href.replace(/\/$/, '');
  } catch { return null; }
}

function sortByPriority(links, slugs) {
  return links.sort((a, b) => {
    const aR = slugs.findIndex(s => a.toLowerCase().includes(s));
    const bR = slugs.findIndex(s => b.toLowerCase().includes(s));
    return (aR === -1 ? 999 : aR) - (bR === -1 ? 999 : bR);
  });
}

// ── HTML → clean text ─────────────────────────────────────────────────────────

function stripHtml(html) {
  let t = html;
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  t = t.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  t = t.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  t = t.replace(/<header[\s\S]*?<\/header>/gi, ' ');
  t = t.replace(/<\/(p|div|h[1-6]|li|td|section|article)>/gi, '\n');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  t = t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  t = t.replace(/&euro;/g, '€').replace(/&copy;/g, '©').replace(/&mdash;/g, ' ');
  t = t.replace(/[ \t]+/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

// ── Sentence-aware text chunker ───────────────────────────────────────────────

function chunkText(text, url) {
  const rawSentences = text
    .split(/(?<=[.!?])\s+|\n\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 10);

  const chunks   = [];
  let current    = [];
  let wordCount  = 0;

  for (const sentence of rawSentences) {
    const words = sentence.split(/\s+/).length;
    if (wordCount + words > CHUNK_WORDS && current.length > 0) {
      chunks.push({ text: current.join(' '), url });
      current   = [current[current.length - 1]].filter(Boolean);
      wordCount = current.join(' ').split(/\s+/).length;
    }
    current.push(sentence);
    wordCount += words;
  }
  if (wordCount > 15 && current.length > 0) {
    chunks.push({ text: current.join(' '), url });
  }
  return chunks;
}

// ── AI-powered offerings extractor ────────────────────────────────────────────

const OFFERINGS_PROMPT = `Extract all bookable or purchasable services/products from this page content.
Return a JSON array. Each object must have:
- name: string (service or product name)
- price: string|null (exact price as written, e.g. "€89/person", or null if not shown)
- description: string (1–2 sentence summary of what it is)
- bookingUrl: string|null (direct booking/reservation URL if one is visible on the page, else null)
- contactToBook: boolean (true only when the page explicitly says to contact to book)

Rules:
- Return ONLY valid JSON array. Empty array [] if nothing bookable exists.
- No markdown code fences. No explanation. Just the JSON array.`;

async function extractOfferings(text, pageUrl, env) {
  const trimmed = text.split(/\s+/).slice(0, 3000).join(' ');
  const userMsg = `URL: ${pageUrl}\n\nPage content:\n${trimmed}`;
  let rawText   = null;

  if (env.AI) {
    try {
      const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages: [
          { role: 'system', content: OFFERINGS_PROMPT },
          { role: 'user',   content: userMsg },
        ],
        max_tokens: 1500,
        temperature: 0.1,
      });
      // Workers AI sometimes returns a non-string (object/array) for JSON-mode prompts.
      // Only accept it if it's actually a string; otherwise fall through to Groq.
      const resp = res?.response;
      rawText = typeof resp === 'string' && resp.length > 0 ? resp : null;
    } catch (err) {
      console.warn(`[scan] Workers AI offerings failed for ${pageUrl}:`, err.message);
    }
  }

  if (!rawText && env.GROQ_API_KEY) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: OFFERINGS_PROMPT },
            { role: 'user',   content: userMsg },
          ],
          max_tokens: 1500,
          temperature: 0.1,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        rawText = data?.choices?.[0]?.message?.content ?? null;
      }
    } catch (err) {
      console.warn(`[scan] Groq offerings failed for ${pageUrl}:`, err.message);
    }
  }

  if (!rawText) return [];

  try {
    const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start   = cleaned.indexOf('[');
    if (start === -1) return [];
    const parsed  = JSON.parse(cleaned.slice(start));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(o => ({
      name:          String(o.name || '').trim(),
      price:         o.price  ? String(o.price).trim()  : null,
      description:   String(o.description || '').trim(),
      bookingUrl:    o.bookingUrl ? String(o.bookingUrl).trim() : null,
      contactToBook: Boolean(o.contactToBook),
      _sourcePage:   pageUrl,
    })).filter(o => o.name.length > 1);
  } catch (err) {
    console.warn(`[scan] Offerings JSON parse failed for ${pageUrl}:`, err.message);
    return [];
  }
}

// ── Util ──────────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
