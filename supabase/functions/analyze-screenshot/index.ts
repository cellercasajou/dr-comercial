// Supabase Edge Function: analyze-screenshot
// Analitza una captura de pantalla (perfil d'Instagram, web, targeta de visita, etc.)
// amb Gemini Vision, comprova si el distribuïdor ja existeix al CRM i, si auto_create=true
// (ex: des d'una Drecera d'iPhone / Apple Shortcut), el crea automàticament a Supabase.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface ExtractedDistributor {
  name: string;
  distribution_type: string;
  country: string;
  region: string;
  city: string;
  address: string;
  website: string;
  instagram: string;
  email: string;
  phone: string;
  contact_name: string;
  related_wineries: string;
  channels: string;
  notes: string;
  is_wine_business: boolean;
  confidence: number;
}

function extractInstagramHandle(raw: string | null | undefined): string {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (s.startsWith('@')) {
    return s.slice(1).split(/[/?#\s]/)[0].toLowerCase();
  }
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m && m[1]) {
    const h = m[1].toLowerCase();
    if (!['p', 'reel', 'reels', 'stories', 'explore', 'tv'].includes(h)) return h;
  }
  if (/^[A-Za-z0-9._]{2,30}$/.test(s) && !s.includes(' ')) return s.toLowerCase();
  return '';
}

function extractDomain(raw: string | null | undefined): string {
  if (!raw) return '';
  const s = String(raw).trim().toLowerCase();
  if (!s) return '';
  try {
    const url = new URL(s.startsWith('http') ? s : `https://${s}`);
    return url.hostname.replace(/^www\./, '');
  } catch {
    return s.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  }
}

function normalizeName(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(s\.?l\.?u?\.?|s\.?a\.?|ltd\.?|llc|inc\.?|gmbh|sarl|sas|srl|spa|bv|ab|as|oy|wine|wines|vins|vinos|vini|vin|import|imports|importers|distribution|distribucio|distribucion|selections?|company|co\.?|group|trading|cellars?|fine)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function extractFromScreenshotWithGemini(
  base64Data: string,
  mimeType: string,
  geminiKey: string,
): Promise<ExtractedDistributor> {
  const primaryModel = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  const candidateModels = Array.from(new Set([
    primaryModel,
    'gemini-2.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
  ]));

  const prompt = `Ets un assistent comercial expert en el sector del vi (escumosos, vignerons, importadors i distribuïdors de vi).
Analitza aquesta captura de pantalla (pot ser un perfil d'Instagram, una pàgina web, una targeta de visita, una signatura de correu, un llistat o un contacte).

Extreu TOTA la informació visible del distribuïdor / importador / botiga de vins / agent comercial.
Regles estrictes:
- No inventis dades que no es vegin o no es dedueixin directament de la imatge. Si un camp no apareix, deixa'l com a cadena buida "".
- "country": escriu el país en català (ex: "Espanya", "França", "Regne Unit", "Estats Units", "Suïssa", "Alemanya", "Itàlia", "Bèlgica", "Països Baixos", "Dinamarca", "Suècia", "Noruega", "Japó", "Canadà", "Àustria", etc.).
- "instagram": si es veu un usuari d'Instagram (ex: @nomcompte o perfil d'Instagram), retorna la URL completa "https://www.instagram.com/nomcompte/".
- "website": si es veu una web o domini, retorna la URL amb "https://...".
- "distribution_type": tria un d'aquests valors exactes segons el perfil: "Importador & Distribuïdor", "Importador", "Distribuïdor", "Botiga Especialitzada", "Agent / Broker".
- "related_wineries": si es veuen noms de cellers o productors de vi que porten al catàleg/bio, llista'ls separats per comes.
- "notes": escriu un resum curt en català (1-2 frases) del que descriu la bio o captura (especialitat, tipus de vins, observacions útils).

Retorna EXCLUSIVAMENT un objecte JSON vàlid amb aquesta estructura exacta:
{
  "name": "Nom comercial de l'empresa",
  "distribution_type": "Importador & Distribuïdor",
  "country": "País en català",
  "region": "Regió / Estat / Comunitat",
  "city": "Ciutat",
  "address": "Adreça física si surt",
  "website": "https://...",
  "instagram": "https://www.instagram.com/.../",
  "email": "correu@domini.com",
  "phone": "+34 ...",
  "contact_name": "Nom de la persona de contacte si surt",
  "related_wineries": "Celler 1, Celler 2",
  "channels": "HORECA / Botiga / Sommeliers...",
  "notes": "Resum curt en català",
  "is_wine_business": true,
  "confidence": 0.9
}`;

  const payload = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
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
    lastErr = `Error API Gemini Vision [${model}] (${resp.status}): ${errText.slice(0, 220)}`;
    if (![404, 429, 500, 503].includes(resp.status)) {
      throw new Error(lastErr);
    }
    await new Promise((r) => setTimeout(r, 600));
  }

  if (!json) {
    throw new Error(lastErr || 'Tots els models de Gemini estan temporalment saturats (503).');
  }
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(rawText);

  const cleanStr = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const igHandle = extractInstagramHandle(cleanStr(parsed.instagram));
  const cleanIg = igHandle ? `https://www.instagram.com/${igHandle}/` : '';
  let cleanWeb = cleanStr(parsed.website);
  if (cleanWeb && !/^https?:\/\//i.test(cleanWeb)) {
    cleanWeb = 'https://' + cleanWeb;
  }

  return {
    name: cleanStr(parsed.name),
    distribution_type: cleanStr(parsed.distribution_type) || 'Importador & Distribuïdor',
    country: cleanStr(parsed.country) || '',
    region: cleanStr(parsed.region),
    city: cleanStr(parsed.city),
    address: cleanStr(parsed.address),
    website: cleanWeb,
    instagram: cleanIg,
    email: cleanStr(parsed.email),
    phone: cleanStr(parsed.phone),
    contact_name: cleanStr(parsed.contact_name),
    related_wineries: cleanStr(parsed.related_wineries),
    channels: cleanStr(parsed.channels),
    notes: cleanStr(parsed.notes),
    is_wine_business: parsed.is_wine_business !== false,
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.8,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();

    if (!supabaseUrl || !serviceKey || !geminiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Falten variables de configuració a Supabase (GEMINI_API_KEY).' }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    const urlObj = new URL(req.url);
    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    let imageBase64 = '';
    let mimeType = 'image/jpeg';
    let autoCreate = urlObj.searchParams.get('auto_create') === 'true' || urlObj.searchParams.get('autoCreate') === 'true';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      let rawB64 = String(body.imageBase64 || body.image || '').trim();
      const dataUrlMatch = rawB64.match(/^data:([^;]+);base64,(.+)$/s);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        rawB64 = dataUrlMatch[2];
      } else if (body.mimeType) {
        mimeType = String(body.mimeType);
      }
      imageBase64 = rawB64.replace(/\s+/g, '');
      if (typeof body.autoCreate === 'boolean') autoCreate = body.autoCreate;
      if (typeof body.auto_create === 'boolean') autoCreate = body.auto_create;
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('image') || formData.get('file') || formData.get('screenshot');
      if (file instanceof File) {
        mimeType = file.type || 'image/jpeg';
        const buf = new Uint8Array(await file.arrayBuffer());
        imageBase64 = uint8ToBase64(buf);
      }
      const ac = formData.get('auto_create') || formData.get('autoCreate');
      if (ac === 'true' || ac === '1') autoCreate = true;
    } else if (contentType.startsWith('image/')) {
      mimeType = contentType.split(';')[0].trim();
      const buf = new Uint8Array(await req.arrayBuffer());
      imageBase64 = uint8ToBase64(buf);
    }

    if (!imageBase64 || imageBase64.length < 100) {
      return new Response(
        JSON.stringify({ ok: false, error: 'No s\'ha rebut cap imatge vàlida.' }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    // 1. Extreure informació de la captura amb Gemini Vision
    const extracted = await extractFromScreenshotWithGemini(imageBase64, mimeType, geminiKey);

    if (!extracted.name && !extracted.instagram && !extracted.website) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'No s\'ha pogut identificar cap nom d\'empresa, Instagram ni web a la captura.',
          extracted,
        }),
        { status: 422, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    // 2. Comprovar duplicats contra public.distributors a Supabase
    const supabase = createClient(supabaseUrl, serviceKey);
    const { data: allRows, error: fetchErr } = await supabase
      .from('distributors')
      .select('id, name, country, region, city, website, instagram, status, priority, distribution_type, related_wineries, notes');

    if (fetchErr) throw fetchErr;

    const targetIg = extractInstagramHandle(extracted.instagram);
    const targetDomain = extractDomain(extracted.website);
    const targetNormName = normalizeName(extracted.name);
    const targetRawLower = (extracted.name || '').toLowerCase().trim();

    let matched: Record<string, unknown> | null = null;
    let matchReason = '';

    for (const row of allRows || []) {
      const rowIg = extractInstagramHandle(row.instagram);
      if (targetIg && rowIg && targetIg === rowIg) {
        matched = row;
        matchReason = `Instagram (@${targetIg})`;
        break;
      }
      const rowDomain = extractDomain(row.website);
      if (targetDomain && rowDomain && targetDomain === rowDomain) {
        matched = row;
        matchReason = `Web (${targetDomain})`;
        break;
      }
      const rowRawLower = String(row.name || '').toLowerCase().trim();
      if (targetRawLower && rowRawLower && targetRawLower === rowRawLower) {
        matched = row;
        matchReason = 'Nom exacte';
        break;
      }
      const rowNorm = normalizeName(row.name);
      if (targetNormName.length >= 4 && rowNorm.length >= 4) {
        if (targetNormName === rowNorm || (targetNormName.length >= 6 && (rowNorm.includes(targetNormName) || targetNormName.includes(rowNorm)))) {
          matched = row;
          matchReason = 'Nom similar';
          break;
        }
      }
    }

    if (matched) {
      const mName = String(matched.name || '');
      const mCountry = String(matched.country || '');
      const mStatus = String(matched.status || 'Actiu');
      return new Response(
        JSON.stringify({
          ok: true,
          exists: true,
          created: false,
          match_reason: matchReason,
          matched_distributor: matched,
          extracted,
          message: `✅ Ja el tens creat a Dr. Comercial: ${mName}${mCountry ? ` (${mCountry})` : ''} · Estat: ${mStatus} (coincidència per ${matchReason}).`,
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    // 3. Si NO existeix i autoCreate=true (Drecera d'iPhone), crear-lo directament a Supabase
    if (autoCreate) {
      const newId = `dist-scan-${Date.now()}`;
      const contactLine = [
        extracted.contact_name ? `Contacte: ${extracted.contact_name}` : '',
        extracted.email ? `Email: ${extracted.email}` : '',
        extracted.phone ? `Tel: ${extracted.phone}` : '',
      ].filter(Boolean).join(' · ');

      const fullNotes = [
        extracted.notes,
        contactLine,
        'Afegit automàticament des de captura de pantalla iPhone.',
      ].filter(Boolean).join('\n');

      const newRow = {
        id: newId,
        name: extracted.name || (targetIg ? `@${targetIg}` : targetDomain),
        country: extracted.country || 'Desconegut',
        region: extracted.region || null,
        city: extracted.city || null,
        address: extracted.address || null,
        website: extracted.website || null,
        instagram: extracted.instagram || null,
        status: 'Actiu',
        priority: 'Mitjana',
        distribution_type: extracted.distribution_type || 'Importador & Distribuïdor',
        channels: extracted.channels || null,
        related_wineries: extracted.related_wineries || null,
        is_casajou: false,
        specialty_tags: ['Escumosos', 'Captura iPhone'],
        notes: fullNotes,
      };

      const { error: insErr } = await supabase.from('distributors').insert(newRow);
      if (insErr) throw insErr;

      return new Response(
        JSON.stringify({
          ok: true,
          exists: false,
          created: true,
          created_distributor: newRow,
          extracted,
          message: `🆕 Creat a Dr. Comercial: ${newRow.name}${newRow.country && newRow.country !== 'Desconegut' ? ` (${newRow.country})` : ''}${targetIg ? ` · @${targetIg}` : ''}. Quan obris l'app apareixerà automàticament al Directori!`,
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        exists: false,
        created: false,
        extracted,
        message: `🆕 No el tens creat: ${extracted.name}${extracted.country ? ` (${extracted.country})` : ''}. Llest per guardar!`,
      }),
      { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('analyze-screenshot error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  }
});
