// Supabase Edge Function: sync-radar-noticies
// Monitoritza els últims 3 posts d'Instagram dels distribuïdors actius via Apify
// i els filtra/resumeix amb Gemini 2.5 Flash per detectar oportunitats comercials.
//
// Variables d'entorn requerides a Supabase (Project Settings -> Edge Functions -> Secrets):
//   - SUPABASE_URL (injectada automàticament per Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY (injectada automàticament per Supabase)
//   - APIFY_API_TOKEN (token d'Apify per a apidojo/instagram-scraper)
//   - GEMINI_API_KEY (clau de Google AI Studio per a gemini-2.5-flash)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RadarCategoria = 'viatge_espanya' | 'nou_celler' | 'esdeveniment' | 'actualitat';

interface DistributorRow {
  id: string;
  name: string;
  country: string;
  city: string | null;
  instagram: string | null;
  status: string | null;
  priority: string | null;
}

interface ApifyPost {
  url?: string;
  postUrl?: string;
  code?: string;
  shortCode?: string;
  caption?: string | { text?: string };
  text?: string;
  ownerUsername?: string;
  username?: string;
  owner?: { username?: string };
  user?: { username?: string };
  author?: { username?: string };
  inputUrl?: string;
  displayUrl?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  image?: { url?: string };
  images?: Array<{ url?: string }>;
  timestamp?: string | number;
  takenAt?: string | number;
  taken_at?: string | number;
  createdAt?: string | number;
}

interface GeminiClassification {
  rellevant: boolean;
  categoria?: RadarCategoria;
  resum_ia?: string;
  incis_casajou?: string;
}

function extractInstagramHandle(raw: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith('@')) {
    const h = s.slice(1).split(/[/?#\s]/)[0].toLowerCase();
    return h || null;
  }
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m && m[1]) {
    const handle = m[1].toLowerCase();
    if (['p', 'reel', 'reels', 'stories', 'explore', 'tv'].includes(handle)) return null;
    return handle;
  }
  if (/^[A-Za-z0-9._]{2,30}$/.test(s)) return s.toLowerCase();
  return null;
}

function priorityScore(d: DistributorRow): number {
  let score = 0;
  const country = (d.country || '').toLowerCase();
  const isIntl = country !== 'espanya' && country !== 'españa' && country !== 'spain';
  if (isIntl) score += 100;
  const prio = (d.priority || '').toLowerCase();
  if (prio.includes('alta') || prio.includes('màxima') || prio.includes('maxima')) score += 50;
  else if (prio.includes('mitjana')) score += 20;
  return score;
}

async function fetchLatestInstagramPosts(
  handles: string[],
  apifyToken: string,
  postsPerAccount = 3,
): Promise<ApifyPost[]> {
  // Actor apidojo/instagram-scraper (accepta startUrls)
  const actorId = Deno.env.get('APIFY_INSTAGRAM_ACTOR') || 'apify~instagram-scraper';
  const endpoint = `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${encodeURIComponent(apifyToken)}&timeout=120`;

  const directUrls = handles.map((h) => `https://www.instagram.com/${h}/`);

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      directUrls,
      resultsType: 'posts',
      resultsLimit: postsPerAccount,
      onlyPostsNewerThan: '60 days',
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Error API Apify (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  return Array.isArray(data) ? data : [];
}

async function classifyPostWithGemini(
  distributor: DistributorRow,
  caption: string,
  geminiKey: string,
  publishedIso?: string,
): Promise<GeminiClassification> {
  const primaryModel = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const candidateModels = Array.from(new Set([
    primaryModel,
    'gemini-2.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
  ]));

  const prompt = `Ets l'assistent comercial de Celler Casajou (celler familiar del Penedès especialitzat en vins escumosos artesanals de terrer, llarga criança, ecològics i de mínima intervenció).
Analitza el següent text (caption) d'una publicació d'Instagram d'un importador/distribuïdor de vins i resumeix-ne la informació útil per conèixer l'activitat, l'estil, els clients i les novetats d'aquest distribuïdor.

Data d'avui: ${new Date().toISOString().split('T')[0]}
Data de publicació del post: ${(publishedIso || '').split('T')[0] || 'desconeguda'}
Importador: ${distributor.name} (${distributor.city ? distributor.city + ', ' : ''}${distributor.country})
Text del post:
---
${caption.slice(0, 1800)}
---

EXCLUSIONS OBLIGATÒRIES — Retorna SEMPRE {"rellevant": false} si el post és:
- Qualsevol contingut de GASTRONOMIA o menjar: sopars/dinars maridatge, wine dinners, plats, receptes, menús, xefs, cuina, recomanacions de menjar o restaurants centrats en gastronomia (NO importar res de gastronomia).
- Un esdeveniment, tast, fira o visita JA PASSAT (data anterior a avui ${new Date().toISOString().split('T')[0]}, o un post resum/agraïment en passat tipus "Gràcies per venir", "Quin gran tast vam fer", "Recap de la fira"). Només accepta esdeveniments FUTURS o en curs.
- Un post sense contingut útil (només emojis, "Bon cap de setmana", o un avís d'horari de botiga).

Si NO entra en cap exclusió anterior, classifica el post com a rellevant (rellevant: true) en UNA d'aquestes 4 categories:
1. "viatge_espanya": Viatja properament o és ara a Catalunya, Penedès, Barcelona o Espanya, o assistirà a fires com Barcelona Wine Week, ProWein o RAW WINE.
2. "nou_celler": Incorpora un nou celler/productor al catàleg, o destaca vins escumosos (Corpinnat, Cava, Champagne de vigneron, Ancestral), vins naturals o de terrer.
3. "esdeveniment": Organitza o participarà properament (DATA FUTURA >= ${new Date().toISOString().split('T')[0]}) en un tast professional (portfolio tasting) o fira local de vins (MAI maridatges ni esdeveniments passats).
4. "actualitat": Qualsevol altra notícia o activitat comercial interessant del distribuïdor (vins o anyades que recomanen o destaquen, noves botigues o canals de distribució, premis o mencions de premsa, canvis d'equip, noves obertures, campanyes o tendències de mercat).

Retorna EXCLUSIVAMENT un objecte JSON vàlid amb aquest esquema exacte:
{
  "rellevant": boolean,
  "categoria": "viatge_espanya" | "nou_celler" | "esdeveniment" | "actualitat",
  "resum_ia": "Titular ultra-breu en català (MÀXIM 1 frase curta de 8-18 paraules). PROHIBIT començar per 'El distribuïdor', 'L\'importador', 'L\'empresa' ni repetir el nom del distribuïdor (ja apareix en gran a la capçalera). Ves directe al gra.",
  "incis_casajou": "OPCIONAL (deixa-ho buit '' si no hi ha cap angle especial). Només si el post representa una oportunitat concreta o encaix real per a Celler Casajou (ex: viatgen al Penedès/Catalunya, busquen escumosos de terrer/llarga criança/ecològics, fan un tast on enviar mostres), escriu 1 frase molt curta (8-16 paraules) amb la recomanació comercial concreta."
}`;

  const payload = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  let json: Record<string, unknown> | null = null;
  let lastErr = '';
  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    if (resp.ok) {
      json = await resp.json();
      break;
    }
    const errText = await resp.text();
    lastErr = `Error API Gemini [${model}] (${resp.status}): ${errText.slice(0, 200)}`;
    if (![404, 429, 500, 503].includes(resp.status)) {
      throw new Error(lastErr);
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  if (!json) {
    throw new Error(lastErr || 'Tots els models de Gemini estan temporalment saturats (503).');
  }
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  try {
    const parsed = JSON.parse(rawText);
    const validCats: RadarCategoria[] = ['viatge_espanya', 'nou_celler', 'esdeveniment', 'actualitat'];
    if (
      parsed &&
      parsed.rellevant === true &&
      validCats.includes(parsed.categoria) &&
      typeof parsed.resum_ia === 'string' &&
      parsed.resum_ia.trim().length > 5
    ) {
      const incis = typeof parsed.incis_casajou === 'string' ? parsed.incis_casajou.trim() : '';
      const combinedSummary = incis.length > 5
        ? `${parsed.resum_ia.trim()}\n💡 ${incis}`
        : parsed.resum_ia.trim();
      return {
        rellevant: true,
        categoria: parsed.categoria,
        resum_ia: combinedSummary,
        incis_casajou: incis || undefined,
      };
    }
  } catch {
    // Si Gemini no retorna JSON parsejable, descartem el post
  }

  return { rellevant: false };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const apifyToken = (Deno.env.get('APIFY_API_TOKEN') || '').trim();
    const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();

    if (!supabaseUrl || !serviceKey) {
      return new Response(
        JSON.stringify({ error: 'Falten SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.' }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }
    if (!apifyToken || !geminiKey) {
      return new Response(
        JSON.stringify({
          error: 'Configura els secrets APIFY_API_TOKEN i GEMINI_API_KEY a Supabase Edge Functions.',
        }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    let limit = 50;
    let offset = 0;
    let postsPerAccount = 3;
    let onlyIds: string[] | null = null;
    try {
      const body = await req.json();
      if (typeof body?.limit === 'number' && body.limit > 0 && body.limit <= 100) {
        limit = Math.floor(body.limit);
      }
      if (typeof body?.offset === 'number' && body.offset >= 0) {
        offset = Math.floor(body.offset);
      }
      if (typeof body?.postsPerAccount === 'number' && body.postsPerAccount >= 1 && body.postsPerAccount <= 5) {
        postsPerAccount = Math.floor(body.postsPerAccount);
      }
      if (Array.isArray(body?.distributor_ids) && body.distributor_ids.length > 0) {
        onlyIds = body.distributor_ids.map(String);
      }
    } catch {
      // Cos buit permès (ex: invocació via Cron)
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    // 1. Llegir distribuïdors actius amb Instagram
    let query = supabase
      .from('distributors')
      .select('id, name, country, city, instagram, status, priority')
      .neq('status', 'Inactiu')
      .neq('status', 'Descartat')
      .not('instagram', 'is', null)
      .neq('instagram', '');

    if (onlyIds) {
      query = query.in('id', onlyIds);
    }

    const { data: distRows, error: distErr } = await query;
    if (distErr) throw distErr;

    const candidates: Array<{ dist: DistributorRow; handle: string; score: number }> = [];
    const handleToDist = new Map<string, DistributorRow>();

    for (const d of (distRows || []) as DistributorRow[]) {
      const handle = extractInstagramHandle(d.instagram);
      if (handle && !handleToDist.has(handle)) {
        handleToDist.set(handle, d);
        candidates.push({ dist: d, handle, score: priorityScore(d) });
      }
    }

    // Prioritzar internacionals i prioritat màxima
    candidates.sort((a, b) => b.score - a.score || a.handle.localeCompare(b.handle));
    const totalCandidates = candidates.length;
    const safeOffset = totalCandidates > 0 ? offset % totalCandidates : 0;
    const selected = candidates.slice(safeOffset, safeOffset + limit);
    const nextOffset = totalCandidates > 0 ? (safeOffset + selected.length) % totalCandidates : 0;

    if (selected.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          scanned_accounts: 0,
          total_candidates: totalCandidates,
          next_offset: 0,
          posts_fetched: 0,
          new_posts_checked: 0,
          alerts_created: 0,
          message: 'Cap distribuïdor actiu amb Instagram trobat.',
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    // 2. Obtenir els últims posts per compte via Apify
    const handles = selected.map((s) => s.handle);
    const rawPosts = await fetchLatestInstagramPosts(handles, apifyToken, postsPerAccount);

    // Normalitzar posts (compatible amb apidojo/instagram-scraper i apify/instagram-scraper)
    const normalizedPosts = rawPosts
      .map((p) => {
        const postCode = p.code || p.shortCode || '';
        const urlPost =
          p.url ||
          p.postUrl ||
          (postCode ? `https://www.instagram.com/p/${postCode}/` : '');
        const rawCaption =
          typeof p.caption === 'string'
            ? p.caption
            : (p.caption && typeof p.caption === 'object' ? p.caption.text : '') || p.text || '';
        const caption = String(rawCaption || '').trim();
        const candidateOwners = [
          p.owner?.username,
          p.ownerUsername,
          p.username,
          p.user?.username,
          p.author?.username,
          extractInstagramHandle(p.inputUrl || null),
        ]
          .filter(Boolean)
          .map((x) => String(x).toLowerCase());
        const owner = candidateOwners.find((h) => handleToDist.has(h)) || candidateOwners[0] || '';
        const rawTs = p.createdAt || p.timestamp || p.takenAt || p.taken_at;
        let publishedIso = new Date().toISOString();
        if (typeof rawTs === 'number') {
          publishedIso = new Date(rawTs > 1e12 ? rawTs : rawTs * 1000).toISOString();
        } else if (typeof rawTs === 'string' && rawTs.trim()) {
          const parsedDate = new Date(rawTs);
          if (!Number.isNaN(parsedDate.getTime())) publishedIso = parsedDate.toISOString();
        }
        const imgUrl =
          p.displayUrl ||
          p.imageUrl ||
          p.image?.url ||
          p.thumbnailUrl ||
          (Array.isArray(p.images) && p.images[0]?.url ? p.images[0].url : null) ||
          null;
        return {
          url_post: urlPost,
          caption,
          owner,
          imatge_url: imgUrl,
          data_publicacio: publishedIso,
        };
      })
      .filter((p) => p.url_post && p.caption.length >= 8 && handleToDist.has(p.owner));

    // 3. Evitar duplicats comprovant url_post existents a radar_noticies
    const postUrls = Array.from(new Set(normalizedPosts.map((p) => p.url_post)));
    const existingUrls = new Set<string>();
    if (postUrls.length > 0) {
      const { data: existingRows } = await supabase
        .from('radar_noticies')
        .select('url_post')
        .in('url_post', postUrls);
      (existingRows || []).forEach((r: { url_post: string }) => existingUrls.add(r.url_post));
    }

    const newPosts = normalizedPosts.filter((p) => !existingUrls.has(p.url_post));

    // 4. Classificar cada post nou amb Gemini 2.5 Flash en lots de 5 en paral·lel
    const toInsert: Array<{
      distribuidor_id: string;
      categoria: RadarCategoria;
      resum_ia: string;
      text_original: string;
      url_post: string;
      imatge_url: string | null;
      data_publicacio: string;
      llegit: boolean;
    }> = [];

    let geminiErrorCount = 0;
    let firstGeminiError: string | null = null;
    const CONCURRENCY = 5;

    for (let i = 0; i < newPosts.length; i += CONCURRENCY) {
      const chunk = newPosts.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        chunk.map(async (post) => {
          const dist = handleToDist.get(post.owner);
          if (!dist) return null;
          try {
            const result = await classifyPostWithGemini(dist, post.caption, geminiKey, post.data_publicacio);
            if (result.rellevant && result.categoria && result.resum_ia) {
              return {
                distribuidor_id: dist.id,
                categoria: result.categoria,
                resum_ia: result.resum_ia,
                text_original: post.caption,
                url_post: post.url_post,
                imatge_url: post.imatge_url,
                data_publicacio: post.data_publicacio,
                llegit: false,
              };
            }
          } catch (e) {
            geminiErrorCount++;
            const msg = e instanceof Error ? e.message : String(e);
            if (!firstGeminiError) firstGeminiError = msg;
            console.error(`Error classificant post ${post.url_post}:`, msg);
          }
          return null;
        }),
      );
      for (const row of results) {
        if (row) toInsert.push(row);
      }
    }

    if (newPosts.length > 0 && geminiErrorCount === newPosts.length && firstGeminiError) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Totes les crides a Gemini han fallat (${geminiErrorCount}/${newPosts.length}): ${firstGeminiError}`,
          scanned_accounts: selected.length,
          posts_fetched: rawPosts.length,
          normalized_posts: normalizedPosts.length,
          new_posts_checked: newPosts.length,
        }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    let insertedCount = 0;
    if (toInsert.length > 0) {
      const { data: insData, error: insErr } = await supabase
        .from('radar_noticies')
        .upsert(toInsert, { onConflict: 'url_post', ignoreDuplicates: true })
        .select('id');
      if (insErr) throw insErr;
      insertedCount = (insData || []).length;
    }

    return new Response(
      JSON.stringify({
        ok: true,
        scanned_accounts: selected.length,
        total_candidates: totalCandidates,
        offset_used: safeOffset,
        next_offset: nextOffset,
        posts_fetched: rawPosts.length,
        normalized_posts: normalizedPosts.length,
        new_posts_checked: newPosts.length,
        alerts_created: insertedCount,
        gemini_errors: geminiErrorCount,
        sample_raw: normalizedPosts.length === 0 ? rawPosts.slice(0, 2) : undefined,
      }),
      { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('sync-radar-noticies error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  }
});
