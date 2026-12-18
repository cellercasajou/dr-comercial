// ============================================================
// DR. COMERCIAL — ESCÀNER DE CAPTURES DE PANTALLA (iPhone / Mac)
// Comprova si un distribuïdor ja existeix i, si no, el crea amb IA
// ============================================================

const SCANNER_AUTO_CREATE_KEY = 'crm_scanner_auto_create_v1';
const SCANNER_STATE = {
  busy: false,
  previewDataUrl: null,
  lastResult: null
};

function escScanHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function scanExtractIgHandle(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (s.startsWith('@')) return s.slice(1).split(/[/?#\s]/)[0].toLowerCase();
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m && m[1]) {
    const h = m[1].toLowerCase();
    if (!['p', 'reel', 'reels', 'stories', 'explore', 'tv'].includes(h)) return h;
  }
  if (/^[A-Za-z0-9._]{2,30}$/.test(s) && !s.includes(' ')) return s.toLowerCase();
  return '';
}

function scanExtractDomain(raw) {
  if (!raw) return '';
  const s = String(raw).trim().toLowerCase();
  if (!s) return '';
  try {
    const u = new URL(s.startsWith('http') ? s : 'https://' + s);
    return u.hostname.replace(/^www\./, '');
  } catch (e) {
    return s.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  }
}

function scanNormalizeName(raw) {
  if (!raw) return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(s\.?l\.?u?\.?|s\.?a\.?|ltd\.?|llc|inc\.?|gmbh|sarl|sas|srl|spa|bv|ab|as|oy|wine|wines|vins|vinos|vini|vin|import|imports|importers|distribution|distribucio|distribucion|selections?|company|co\.?|group|trading|cellars?|fine)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findLocalDistributorMatch(extracted) {
  const list = (typeof state !== 'undefined' && Array.isArray(state.distributors)) ? state.distributors : [];
  const targetIg = scanExtractIgHandle(extracted.instagram);
  const targetDomain = scanExtractDomain(extracted.website);
  const targetEmail = (extracted.email || '').trim().toLowerCase();
  const targetRaw = (extracted.name || '').trim().toLowerCase();
  const targetNorm = scanNormalizeName(extracted.name);

  for (const d of list) {
    if (!d) continue;
    const dIg = scanExtractIgHandle(d.instagram);
    if (targetIg && dIg && targetIg === dIg) return { dist: d, reason: `Instagram (@${targetIg})` };

    const dDomain = scanExtractDomain(d.website);
    if (targetDomain && dDomain && targetDomain === dDomain) return { dist: d, reason: `Web (${targetDomain})` };

    if (targetEmail && Array.isArray(d.contacts)) {
      const hasMail = d.contacts.some(c => (c.email || '').trim().toLowerCase() === targetEmail);
      if (hasMail) return { dist: d, reason: `Correu (${targetEmail})` };
    }

    const dRaw = (d.name || '').trim().toLowerCase();
    if (targetRaw && dRaw && targetRaw === dRaw) return { dist: d, reason: 'Nom exacte' };

    const dNorm = scanNormalizeName(d.name);
    if (targetNorm.length >= 4 && dNorm.length >= 4) {
      if (targetNorm === dNorm || (targetNorm.length >= 6 && (dNorm.includes(targetNorm) || targetNorm.includes(dNorm)))) {
        return { dist: d, reason: 'Nom similar' };
      }
    }
  }
  return null;
}

function isScannerAutoCreateEnabled() {
  return localStorage.getItem(SCANNER_AUTO_CREATE_KEY) === 'true';
}

function toggleScannerAutoCreate(checked) {
  localStorage.setItem(SCANNER_AUTO_CREATE_KEY, checked ? 'true' : 'false');
}

function openScreenshotScannerModal() {
  const modal = document.getElementById('screenshot-scanner-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  renderScannerModalBody();
}

function closeScreenshotScannerModal() {
  const modal = document.getElementById('screenshot-scanner-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function resetScannerState() {
  SCANNER_STATE.busy = false;
  SCANNER_STATE.previewDataUrl = null;
  SCANNER_STATE.lastResult = null;
  const inp = document.getElementById('scanner-file-input');
  if (inp) inp.value = '';
  renderScannerModalBody();
}

function compressImageToBase64(file, maxDim = 1400, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No s\'ha pogut llegir la imatge.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format d\'imatge no suportat.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleScreenshotFileSelected(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Selecciona una captura de pantalla o imatge vàlida.', 'error');
    return;
  }
  if (!state.supabaseClient) {
    showToast('Connecta primer Supabase a Configuració → Supabase (Radar).', 'error');
    return;
  }

  SCANNER_STATE.busy = true;
  SCANNER_STATE.lastResult = null;
  try {
    const dataUrl = await compressImageToBase64(file);
    SCANNER_STATE.previewDataUrl = dataUrl;
    renderScannerModalBody();

    const { data, error } = await state.supabaseClient.functions.invoke('analyze-screenshot', {
      body: { imageBase64: dataUrl, mimeType: 'image/jpeg', autoCreate: false }
    });
    if (error) throw error;
    if (!data || data.ok === false) {
      throw new Error((data && data.error) || 'No s\'ha pogut analitzar la captura.');
    }

    const extracted = data.extracted || {};
    // Comprovar primer contra el CRM viu local/Firebase i després contra Supabase
    const localMatch = findLocalDistributorMatch(extracted);
    let matchedDist = localMatch ? localMatch.dist : null;
    let matchReason = localMatch ? localMatch.reason : (data.match_reason || '');

    if (!matchedDist && data.exists && data.matched_distributor) {
      matchedDist = (state.distributors || []).find(d => d.id === data.matched_distributor.id) || data.matched_distributor;
    }

    SCANNER_STATE.busy = false;
    SCANNER_STATE.lastResult = {
      exists: !!matchedDist,
      matchedDist,
      matchReason,
      extracted
    };
    renderScannerModalBody();

    if (!matchedDist && isScannerAutoCreateEnabled()) {
      createDistributorFromScan(true);
    }
  } catch (err) {
    console.error('Error escanejant captura:', err);
    SCANNER_STATE.busy = false;
    SCANNER_STATE.lastResult = { error: err.message || String(err) };
    renderScannerModalBody();
    showToast('Error analitzant captura: ' + (err.message || err), 'error');
  }
}

function buildDistributorFromExtracted(ex) {
  const name = (ex.name || '').trim() || (scanExtractIgHandle(ex.instagram) ? '@' + scanExtractIgHandle(ex.instagram) : 'Nou Distribuïdor');
  const country = (ex.country || '').trim() || 'Desconegut';
  const city = (ex.city || '').trim();
  const region = (ex.region || '').trim() || country;
  const igHandle = scanExtractIgHandle(ex.instagram);
  const instagram = igHandle ? `https://www.instagram.com/${igHandle}/` : '';
  let website = (ex.website || '').trim();
  if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;

  const newDist = {
    id: 'dist-scan-' + Date.now(),
    name,
    legal_name: name,
    country,
    region,
    province: city,
    city,
    address: (ex.address || '').trim(),
    website,
    instagram,
    tax_id: '',
    status: 'Actiu',
    priority: 'Mitjana',
    distribution_type: (ex.distribution_type || '').trim() || 'Importador & Distribuïdor',
    channels: (ex.channels || '').trim() || 'HORECA / Botigues Especialitzades',
    incoterm: 'EXW',
    payment_terms: '30 dies',
    currency: 'EUR',
    moq: '',
    margin_commission: '',
    sparkling_focus: 'Alt',
    annual_volume: '',
    related_wineries: (ex.related_wineries || '').trim(),
    is_casajou: false,
    casajou_role: '',
    specialty_tags: ['Escumosos', 'Captura IA'],
    notes: (ex.notes || '').trim() || 'Creat automàticament a partir d\'una captura de pantalla.',
    contacts: [],
    interactions: [{
      id: 'int-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
      type: 'Nota',
      summary: 'Distribuïdor detectat i creat automàticament des de captura de pantalla amb Gemini IA.'
    }],
    documents: []
  };

  if (ex.contact_name || ex.email || ex.phone) {
    newDist.contacts.push({
      id: 'c-' + Date.now(),
      name: (ex.contact_name || '').trim() || 'Contacte Principal',
      role: 'Contacte Comercial',
      email: (ex.email || '').trim(),
      mobile: (ex.phone || '').trim(),
      phone: (ex.phone || '').trim(),
      is_primary: true
    });
  }

  return newDist;
}

function createDistributorFromScan(fromAuto = false) {
  const res = SCANNER_STATE.lastResult;
  if (!res || !res.extracted) return;

  const gv = (id, fallback) => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : (fallback || '');
  };

  const ex = fromAuto ? res.extracted : {
    name: gv('scan-f-name', res.extracted.name),
    distribution_type: gv('scan-f-type', res.extracted.distribution_type),
    country: gv('scan-f-country', res.extracted.country),
    region: gv('scan-f-region', res.extracted.region),
    city: gv('scan-f-city', res.extracted.city),
    address: gv('scan-f-address', res.extracted.address),
    instagram: gv('scan-f-instagram', res.extracted.instagram),
    website: gv('scan-f-website', res.extracted.website),
    email: gv('scan-f-email', res.extracted.email),
    phone: gv('scan-f-phone', res.extracted.phone),
    contact_name: gv('scan-f-contact', res.extracted.contact_name),
    related_wineries: gv('scan-f-wineries', res.extracted.related_wineries),
    channels: gv('scan-f-channels', res.extracted.channels),
    notes: gv('scan-f-notes', res.extracted.notes)
  };

  const newDist = buildDistributorFromExtracted(ex);
  state.distributors.unshift(newDist);
  if (typeof saveDistributorsLocally === 'function') saveDistributorsLocally();
  if (typeof syncSingleDistributorToFirebase === 'function') syncSingleDistributorToFirebase(newDist);
  if (typeof syncSingleDistributorToSupabase === 'function') syncSingleDistributorToSupabase(newDist);
  if (typeof ensureDistributorCoords === 'function') ensureDistributorCoords(newDist);
  if (typeof render === 'function') render();

  closeScreenshotScannerModal();
  resetScannerState();
  if (typeof openDetailModal === 'function') openDetailModal(newDist.id);
  showToast(`✨ Distribuïdor "${newDist.name}" creat amb tota la informació!`, 'success');
}

function enrichExistingDistributorFromScan() {
  const res = SCANNER_STATE.lastResult;
  if (!res || !res.matchedDist || !res.extracted) return;
  const dist = (state.distributors || []).find(d => d.id === res.matchedDist.id);
  if (!dist) {
    openDetailModal(res.matchedDist.id);
    return;
  }

  const ex = res.extracted;
  let updatedFields = [];

  if (!dist.instagram && ex.instagram) { dist.instagram = ex.instagram; updatedFields.push('Instagram'); }
  if (!dist.website && ex.website) { dist.website = ex.website; updatedFields.push('Web'); }
  if (!dist.city && ex.city) { dist.city = ex.city; updatedFields.push('Ciutat'); }
  if (!dist.region && ex.region) { dist.region = ex.region; updatedFields.push('Regió'); }
  if (!dist.address && ex.address) { dist.address = ex.address; updatedFields.push('Adreça'); }
  if (ex.related_wineries) {
    const existing = (dist.related_wineries || '').trim();
    if (!existing) {
      dist.related_wineries = ex.related_wineries;
      updatedFields.push('Cellers');
    } else if (!existing.toLowerCase().includes(ex.related_wineries.toLowerCase().split(',')[0].trim())) {
      dist.related_wineries = existing + ', ' + ex.related_wineries;
      updatedFields.push('Cellers');
    }
  }
  if ((ex.email || ex.phone) && (!Array.isArray(dist.contacts) || dist.contacts.length === 0)) {
    dist.contacts = dist.contacts || [];
    dist.contacts.push({
      id: 'c-' + Date.now(),
      name: ex.contact_name || 'Contacte Principal',
      role: 'Contacte Comercial',
      email: ex.email || '',
      mobile: ex.phone || '',
      phone: ex.phone || '',
      is_primary: true
    });
    updatedFields.push('Contacte');
  }

  if (updatedFields.length > 0) {
    if (typeof saveDistributorsLocally === 'function') saveDistributorsLocally();
    if (typeof syncSingleDistributorToFirebase === 'function') syncSingleDistributorToFirebase(dist);
    if (typeof syncSingleDistributorToSupabase === 'function') syncSingleDistributorToSupabase(dist);
    if (typeof render === 'function') render();
    showToast(`Fitxa actualitzada (${updatedFields.join(', ')})!`, 'success');
  } else {
    showToast('La fitxa ja tenia totes aquestes dades completes.', 'info');
  }

  closeScreenshotScannerModal();
  if (typeof openDetailModal === 'function') openDetailModal(dist.id);
}

function copyShortcutEndpointUrl() {
  const url = `${state.supabaseConfig?.url || 'https://nzwazvkldjbwtnjgyhen.supabase.co'}/functions/v1/analyze-screenshot?auto_create=true`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast('URL copiada per a la Drecera d\'iPhone!', 'success'));
  } else {
    prompt('Copia aquesta URL:', url);
  }
}

// Sincronitza automàticament distribuïdors creats des de la Drecera d'iPhone (id LIKE 'dist-scan-%')
async function syncShortcutScannedDistributors() {
  if (!state.supabaseClient || !Array.isArray(state.distributors)) return;
  try {
    const { data, error } = await state.supabaseClient
      .from('distributors')
      .select('*')
      .like('id', 'dist-scan-%')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !Array.isArray(data) || data.length === 0) return;

    const deletedSet = typeof getAllDeletedIds === 'function' ? getAllDeletedIds() : new Set();
    const existingIds = new Set(state.distributors.map(d => d.id));
    let importedCount = 0;

    for (const row of data) {
      if (existingIds.has(row.id) || deletedSet.has(row.id)) continue;
      const newDist = {
        id: row.id,
        name: row.name || 'Nou Distribuïdor',
        legal_name: row.legal_name || row.name || '',
        country: row.country || 'Desconegut',
        region: row.region || row.country || '',
        province: row.city || '',
        city: row.city || '',
        address: row.address || '',
        website: row.website || '',
        instagram: row.instagram || '',
        tax_id: row.tax_id || '',
        status: row.status || 'Actiu',
        priority: row.priority || 'Mitjana',
        distribution_type: row.distribution_type || 'Importador & Distribuïdor',
        channels: row.channels || '',
        incoterm: row.incoterm || 'EXW',
        payment_terms: row.payment_terms || '30 dies',
        currency: row.currency || 'EUR',
        moq: row.moq || '',
        margin_commission: row.margin_commission || '',
        sparkling_focus: row.sparkling_focus || 'Alt',
        annual_volume: row.annual_volume || '',
        related_wineries: row.related_wineries || '',
        is_casajou: !!row.is_casajou,
        casajou_role: row.casajou_role || '',
        specialty_tags: Array.isArray(row.specialty_tags) ? row.specialty_tags : ['Escumosos', 'Captura iPhone'],
        notes: row.notes || '',
        contacts: [],
        interactions: [{
          id: 'int-' + Date.now() + '-' + importedCount,
          date: new Date().toISOString().split('T')[0],
          type: 'Nota',
          summary: 'Creat automàticament des de la Drecera de captura de pantalla de l\'iPhone.'
        }],
        documents: []
      };
      state.distributors.unshift(newDist);
      if (typeof syncSingleDistributorToFirebase === 'function') syncSingleDistributorToFirebase(newDist);
      if (typeof ensureDistributorCoords === 'function') ensureDistributorCoords(newDist);
      importedCount++;
    }

    if (importedCount > 0) {
      if (typeof saveDistributorsLocally === 'function') saveDistributorsLocally();
      if (typeof render === 'function') render();
      showToast(`📱 ${importedCount} distribuïdor(s) creats des d'iPhone sincronitzats al Directori!`, 'success');
    }
  } catch (e) {
    console.warn('Error sincronitzant captures iPhone:', e);
  }
}

function renderScannerModalBody() {
  const body = document.getElementById('scanner-modal-body');
  if (!body) return;

  const autoChecked = isScannerAutoCreateEnabled();
  const res = SCANNER_STATE.lastResult;

  let resultHtml = '';
  if (SCANNER_STATE.busy) {
    resultHtml = `
      <div class="p-6 bg-amber-50/70 border border-amber-200 rounded-2xl text-center space-y-2.5">
        <div class="w-8 h-8 mx-auto border-3 border-amber-700 border-t-transparent rounded-full animate-spin"></div>
        <div class="text-sm font-black text-amber-950">Analitzant captura amb Gemini Vision...</div>
        <div class="text-xs text-amber-800">Llegint dades i comprovant si ja el tens creat al teu CRM.</div>
      </div>
    `;
  } else if (res && res.error) {
    resultHtml = `
      <div class="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-2">
        <div class="font-bold">⚠️ ${escScanHtml(res.error)}</div>
        <button type="button" onclick="resetScannerState()" class="px-3 py-1.5 bg-white border border-rose-300 rounded-xl font-bold text-rose-800 hover:bg-rose-100">
          Provar una altra captura
        </button>
      </div>
    `;
  } else if (res && res.exists && res.matchedDist) {
    const d = res.matchedDist;
    const flag = typeof getCountryFlag === 'function' ? getCountryFlag(d.country || '') : '🌍';
    resultHtml = `
      <div class="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-black uppercase tracking-wider text-emerald-700">✅ Ja el tens creat al CRM</div>
            <div class="text-base font-black text-stone-900 mt-0.5">${escScanHtml(d.name)}</div>
            <div class="text-xs text-stone-600 mt-0.5">${flag} ${escScanHtml(d.country || '')}${d.city ? ' · ' + escScanHtml(d.city) : ''} · Estat: <strong>${escScanHtml(d.status || 'Actiu')}</strong></div>
            <div class="text-[11px] text-emerald-800 mt-1">Coincidència detectada per: <strong>${escScanHtml(res.matchReason || 'Base de dades')}</strong></div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onclick="closeScreenshotScannerModal(); openDetailModal('${escScanHtml(d.id)}')"
            class="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs">
            Obrir fitxa existent
          </button>
          <button type="button" onclick="enrichExistingDistributorFromScan()"
            class="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold rounded-xl">
            ✨ Afegir dades que faltin de la captura
          </button>
          <button type="button" onclick="resetScannerState()"
            class="px-3 py-2 text-stone-500 hover:text-stone-800 text-xs font-bold">
            Nova captura
          </button>
        </div>
      </div>
    `;
  } else if (res && !res.exists && res.extracted) {
    const ex = res.extracted;
    resultHtml = `
      <div class="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-black uppercase tracking-wider text-amber-800">🆕 No el tens creat!</div>
            <div class="text-xs text-stone-600">Revisa les dades extretes per la IA i prem el botó per crear-lo:</div>
          </div>
          <button type="button" onclick="resetScannerState()" class="text-xs font-bold text-stone-500 hover:text-stone-800">✕ Netejar</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Nom *</label>
            <input id="scan-f-name" type="text" value="${escScanHtml(ex.name)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl font-bold text-stone-900">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Tipus</label>
            <input id="scan-f-type" type="text" value="${escScanHtml(ex.distribution_type)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">País</label>
            <input id="scan-f-country" type="text" value="${escScanHtml(ex.country)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Ciutat</label>
            <input id="scan-f-city" type="text" value="${escScanHtml(ex.city)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Instagram</label>
            <input id="scan-f-instagram" type="text" value="${escScanHtml(ex.instagram)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl font-mono text-[11px]">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Web</label>
            <input id="scan-f-website" type="text" value="${escScanHtml(ex.website)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl font-mono text-[11px]">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Correu electrònic</label>
            <input id="scan-f-email" type="text" value="${escScanHtml(ex.email)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Telèfon / Contacte</label>
            <input id="scan-f-phone" type="text" value="${escScanHtml(ex.phone)}" placeholder="+34..." class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Cellers detectats</label>
            <input id="scan-f-wineries" type="text" value="${escScanHtml(ex.related_wineries)}" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-stone-600 mb-0.5">Notes IA</label>
            <textarea id="scan-f-notes" rows="2" class="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl">${escScanHtml(ex.notes)}</textarea>
          </div>
        </div>

        <input type="hidden" id="scan-f-region" value="${escScanHtml(ex.region)}">
        <input type="hidden" id="scan-f-address" value="${escScanHtml(ex.address)}">
        <input type="hidden" id="scan-f-contact" value="${escScanHtml(ex.contact_name)}">
        <input type="hidden" id="scan-f-channels" value="${escScanHtml(ex.channels)}">

        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" onclick="createDistributorFromScan(false)"
            class="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-amber-700 to-amber-900 hover:from-amber-600 hover:to-amber-800 text-white text-xs font-black rounded-xl shadow-sm transition-all active:scale-95">
            ✨ Crear distribuïdor amb tota la informació
          </button>
        </div>
      </div>
    `;
  }

  body.innerHTML = `
    <div class="space-y-4">
      <!-- Zona de pujada / captura -->
      <label for="scanner-file-input" class="block cursor-pointer p-5 bg-stone-50 hover:bg-amber-50/50 border-2 border-dashed border-stone-300 hover:border-amber-600 rounded-2xl text-center transition-all">
        ${SCANNER_STATE.previewDataUrl ? `
          <img src="${SCANNER_STATE.previewDataUrl}" alt="Captura" class="max-h-44 mx-auto rounded-xl border border-stone-200 shadow-xs mb-2">
          <div class="text-xs font-bold text-amber-800">Toca aquí per triar una altra captura</div>
        ` : `
          <div class="text-3xl mb-1.5">📷</div>
          <div class="text-sm font-black text-stone-800">Tria una captura de pantalla de l'iPhone o enganxa-la (Cmd+V)</div>
          <div class="text-xs text-stone-500 mt-1">Perfil d'Instagram, web, targeta de visita o llistat de vins</div>
        `}
        <input id="scanner-file-input" type="file" accept="image/*" class="hidden" onchange="if(this.files && this.files[0]) handleScreenshotFileSelected(this.files[0])">
      </label>

      <label class="flex items-center gap-2 text-xs text-stone-600 cursor-pointer select-none">
        <input type="checkbox" ${autoChecked ? 'checked' : ''} onchange="toggleScannerAutoCreate(this.checked)" class="rounded border-stone-300 text-amber-800 focus:ring-amber-700">
        <span><strong>Creació automàtica:</strong> si no existeix, crear-lo directament sense demanar confirmació</span>
      </label>

      ${resultHtml}

      <!-- Guia Drecera d'iPhone -->
      <details class="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 text-xs text-stone-700">
        <summary class="font-bold text-stone-800 cursor-pointer flex items-center justify-between">
          <span>📱 Com enviar captures directament des del menú «Compartir» de l'iPhone</span>
        </summary>
        <div class="mt-2.5 space-y-2 leading-relaxed">
          <p>Crea una <strong>Drecera d'Apple (Shortcuts)</strong> de 3 passos per enviar qualsevol captura sense ni obrir l'app:</p>
          <ol class="list-decimal pl-4 space-y-1">
            <li>Obre l'app <strong>Dreceres</strong> a l'iPhone → prem <strong>+</strong> → activa <strong>«Mostrar al menú Compartir»</strong> (només per a <em>Imatges</em>).</li>
            <li>Afegeix l'acció <strong>«Obtenir contingut de l'URL»</strong> amb aquesta adreça, mètode <strong>POST</strong>, cos <strong>Fitxer</strong> = <em>Entrada de la drecera</em>:</li>
          </ol>
          <div class="flex items-center gap-2 bg-white border border-stone-200 rounded-xl p-2">
            <code class="text-[10px] font-mono text-stone-700 truncate flex-1">https://nzwazvkldjbwtnjgyhen.supabase.co/functions/v1/analyze-screenshot?auto_create=true</code>
            <button type="button" onclick="copyShortcutEndpointUrl()" class="px-2.5 py-1 bg-stone-900 text-white rounded-lg text-[10px] font-bold shrink-0">Copiar</button>
          </div>
          <p>3. Afegeix l'acció <strong>«Obtenir valor del diccionari»</strong> (clau: <code>message</code>) i <strong>«Mostrar notificació»</strong> amb aquell text. Llest!</p>
        </div>
      </details>
    </div>
  `;
}

// Permetre enganxar captures directament amb Cmd+V quan el modal està obert
document.addEventListener('paste', (e) => {
  const modal = document.getElementById('screenshot-scanner-modal');
  if (!modal || modal.classList.contains('hidden')) return;
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const it of items) {
    if (it.type && it.type.startsWith('image/')) {
      const file = it.getAsFile();
      if (file) {
        e.preventDefault();
        handleScreenshotFileSelected(file);
        break;
      }
    }
  }
});

// Sincronitzar automàticament captures enviades des de la Drecera d'iPhone al cap de 2s d'arrencar
window.addEventListener('load', () => {
  setTimeout(() => {
    if (typeof syncShortcutScannedDistributors === 'function') {
      syncShortcutScannedDistributors();
    }
  }, 2200);
});
