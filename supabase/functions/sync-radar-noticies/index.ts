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

type RadarCategoria = 'viatge_espanya' | 'nou_celler' | 'esdeveniment';

interface DistributorRow {
  id: string;
  name: string;
  country: string;
  city: string | null;
  instagram: string | null;
  status: string;
  priority: string | null;
}

interface ApifyPost {
  url?: string;
  postUrl?: string;
  shortCode?: string;
  caption?: string;
  text?: string;
  displayUrl?: string;
  imageUrl?: string;
  timestamp?: string | number;
  takenAt?: string | number;
  ownerUsername?: string;
  username?: string;
  inputUrl?: string;
}

interface GeminiClassification {
  rellevant: boolean;
  categoria?: RadarCategoria;
  resum_ia?: string;
}

function extractInstagramHandle(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('@')) {
    const h = trimmed.slice(1).split(/[/?#\s]/)[0].trim().toLowerCase();
    return /^[a-z0-9_.]{2,35}$/.test(h) ? h : null;
  }
  const m = trimmed.match(/instagram\.com\/([A-Za-z0-9_.]{2,35})/i);
  if (!m) return null;
  const handle = m[1].replace(/\.$/, '').toLowerCase();
  if (['p', 'reel', 'reels', 'explore', 'stories', 'accounts'].includes(handle)) return null;
  return handle;
}

function priorityScore(d: DistributorRow): number {
  let score = 0;
  const isIntl = !(d.country || '').toLowerCase().includes('espanya') && !(d.country || '').toLowerCase().includes('spain');
  if (isIntl) score += 20;
  const p = (d.priority || '').toLowerCase();
  if (p.includes('molt alta')) score += 30;
  else if (p.includes('alta')) score += 15;
  return score;
}

async function fetchLatestInstagramPosts(
  handles: string[],
  apifyToken: string,
  postsPerAccount = 3,
): Promise<ApifyPost[]> {
  // Actor apidojo/instagram-scraper (accepta startUrls o usernames)
  const actorId = Deno.env.get('APIFY_INSTAGRAM_ACTOR') || 'apidojo~instagram-scraper';
  const endpoint = `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${encodeURIComponent(apifyToken)}&timeout=120`;

  const startUrls = handles.map((h) => `https://www.instagram.com/${h}/`);

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startUrls,
      usernames: handles,
      maxItems: handles.length * postsPerAccount,
      resultsLimit: postsPerAccount,
      resultsType: 'posts',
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
): Promise<GeminiClassification> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;

  const prompt = `Ets un analista comercial d'un celler elaborador de vins escumosos de terrer del Penedès (Corpinnat / Catalunya).
Analitza el següent text (caption) d'una publicació d'Instagram d'un importador/distribuïdor de vins i determina si representa una OPORTUNITAT COMERCIAL REAL.

Importador: ${distributor.name} (${distributor.city ? distributor.city + ', ' : ''}${distributor.country})
Text del post:
---
${caption.slice(0, 1800)}
---

Classifica el post NOMÉS com a rellevant (rellevant: true) si compleix clarament UN d'aquests 3 criteris:
1. "viatge_espanya": L'importador és ara o viatjarà aviat a Catalunya, Penedès, Barcelona o Espanya, visita cellers espanyols o assisteix a fires com Barcelona Wine Week, ProWein o RAW WINE.
2. "nou_celler": Incorpora un nou celler o productor al seu catàleg, o destaca específicament vins escumosos (Corpinnat, Cava, Champagne de vigneron, Ancestral), vins naturals o de terrer.
3. "esdeveniment": Organitza o participa en un tast professional (portfolio tasting), fira local de vins, sopar maridatge destacat o aniversari de l'empresa.

Si és una foto genèrica de copa, horaris de botiga, festa genèrica o no té interès comercial clar, retorna {"rellevant": false}.

Retorna EXCLUSIVAMENT un objecte JSON vàlid amb aquest esquema exacte:
{
  "rellevant": boolean,
  "categoria": "viatge_espanya" | "nou_celler" | "esdeveniment",
  "resum_ia": "Resum en català directe i accionable de màxim 2 frases curtes explicant l'oportunitat comercial."
}`;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Error API Gemini (${resp.status}): ${errText.slice(0, 250)}`);
  }

  const json = await resp.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  try {
    const parsed = JSON.parse(rawText);
    const validCats: RadarCategoria[] = ['viatge_espanya', 'nou_celler', 'esdeveniment'];
    if (
      parsed &&
      parsed.rellevant === true &&
      validCats.includes(parsed.categoria) &&
      typeof parsed.resum_ia === 'string' &&
      parsed.resum_ia.trim().length > 5
    ) {
      return {
        rellevant: true,
        categoria: parsed.categoria,
        resum_ia: parsed.resum_ia.trim(),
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
    const apifyToken = Deno.env.get('APIFY_API_TOKEN');
    const geminiKey = Deno.env.get('GEMINI_API_KEY');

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

    let limit = 20;
    let onlyIds: string[] | null = null;
    try {
      const body = await req.json();
      if (typeof body?.limit === 'number' && body.limit > 0 && body.limit <= 60) {
        limit = body.limit;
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
      .eq('status', 'Actiu')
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
    candidates.sort((a, b) => b.score - a.score);
    const selected = candidates.slice(0, limit);

    if (selected.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          scanned_accounts: 0,
          posts_fetched: 0,
          new_posts_checked: 0,
          alerts_created: 0,
          message: 'Cap distribuïdor actiu amb Instagram trobat.',
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    // 2. Obtenir els últims 3 posts per compte via Apify
    const handles = selected.map((s) => s.handle);
    const rawPosts = await fetchLatestInstagramPosts(handles, apifyToken, 3);

    // Normalitzar posts i recollir URLs per comprovar duplicats
    const normalizedPosts = rawPosts
      .map((p) => {
        const urlPost =
          p.url ||
          p.postUrl ||
          (p.shortCode ? `https://www.instagram.com/p/${p.shortCode}/` : '');
        const caption = (p.caption || p.text || '').trim();
        const owner =
          (p.ownerUsername || p.username || '').toLowerCase() ||
          extractInstagramHandle(p.inputUrl || null) ||
          '';
        const rawTs = p.timestamp || p.takenAt;
        let publishedIso = new Date().toISOString();
        if (typeof rawTs === 'number') {
          publishedIso = new Date(rawTs > 1e12 ? rawTs : rawTs * 1000).toISOString();
        } else if (typeof rawTs === 'string' && rawTs.trim()) {
          const parsedDate = new Date(rawTs);
          if (!Number.isNaN(parsedDate.getTime())) publishedIso = parsedDate.toISOString();
        }
        return {
          url_post: urlPost,
          caption,
          owner,
          imatge_url: p.displayUrl || p.imageUrl || null,
          data_publicacio: publishedIso,
        };
      })
      .filter((p) => p.url_post && p.caption.length >= 15 && handleToDist.has(p.owner));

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

    // 4. Classificar cada post nou amb Gemini 2.5 Flash i inserir els rellevants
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

    for (const post of newPosts) {
      const dist = handleToDist.get(post.owner);
      if (!dist) continue;
      try {
        const result = await classifyPostWithGemini(dist, post.caption, geminiKey);
        if (result.rellevant && result.categoria && result.resum_ia) {
          toInsert.push({
            distribuidor_id: dist.id,
            categoria: result.categoria,
            resum_ia: result.resum_ia,
            text_original: post.caption,
            url_post: post.url_post,
            imatge_url: post.imatge_url,
            data_publicacio: post.data_publicacio,
            llegit: false,
          });
        }
      } catch (e) {
        console.error(`Error classificant post ${post.url_post}:`, e);
      }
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
        posts_fetched: rawPosts.length,
        new_posts_checked: newPosts.length,
        alerts_created: insertedCount,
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
