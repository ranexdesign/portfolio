/* SPOON AI proxy (Cloudflare Worker).
   Secrets (set with `wrangler secret put` or in the dashboard, never in code):
     GEMINI_KEY   your Google AI Studio key
     XAI_KEY      your xAI (Grok) key
   Variable:
     ALLOWED_ORIGIN   e.g. https://yourname.github.io   (comma-separate several)
   Optional: add a Rate Limiting binding named RATE (e.g. 20 requests / 60 s) */

const MODELS = {
  gemini: ['gemini-flash-lite-latest', 'gemini-flash-latest'],
  xai: ['grok-4-fast', 'grok-4'],
};
const MAX_BODY = 6_000_000; // ~6 MB, enough for one compressed photo

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': ok ? origin : 'null',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Vary': 'Origin',
    };
    const out = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, 'content-type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!ok || req.method !== 'POST') return out({ error: 'Forbidden' }, 403);

    if (env.RATE) {
      const ip = req.headers.get('CF-Connecting-IP') || 'x';
      const { success } = await env.RATE.limit({ key: ip });
      if (!success) return out({ error: 'Too many requests. Try again in a minute.' }, 429);
    }

    const raw = await req.text();
    if (raw.length > MAX_BODY) return out({ error: 'Image too large' }, 413);
    let b;
    try { b = JSON.parse(raw); } catch { return out({ error: 'Bad request' }, 400); }

    const provider = MODELS[b.provider] ? b.provider : 'gemini';
    const model = MODELS[provider].includes(b.model) ? b.model : MODELS[provider][0];
    const prompt = String(b.prompt || '').slice(0, 20000);
    const img = String(b.img || '');
    const mime = (img.match(/^data:([^;]+);base64,/) || [])[1] || '';
    const b64 = img ? img.split(',')[1] || '' : '';
    if (!prompt) return out({ error: 'Empty prompt' }, 400);
    if (img && !/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(mime)) return out({ error: 'Unsupported file' }, 400);

    try {
      if (provider === 'gemini') {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, ...(b64 ? [{ inlineData: { mimeType: mime, data: b64 } }] : [])] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 8192 },
            }),
          });
        const j = await r.json();
        if (!r.ok) return out({ error: j.error?.message || 'Gemini error' }, 502);
        const text = (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('');
        return out({ text });
      }

      // xAI Grok (OpenAI-compatible). Grok cannot read PDFs.
      if (mime === 'application/pdf') return out({ error: 'Grok cannot read PDFs. Choose Gemini.' }, 400);
      const r = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.XAI_KEY },
        body: JSON.stringify({
          model, temperature: 0.2, max_tokens: 6000,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: b64 ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: img } }] : prompt }],
        }),
      });
      const j = await r.json();
      if (!r.ok) return out({ error: j.error?.message || 'Grok error' }, 502);
      return out({ text: j.choices?.[0]?.message?.content || '' });
    } catch (e) {
      return out({ error: 'AI service unreachable' }, 502);
    }
  },
};
