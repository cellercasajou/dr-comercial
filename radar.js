// ========================================================
// MÒDUL RADAR DE NOTÍCIES / ACTUALITAT D'IMPORTADORS
// ========================================================

const RADAR_CACHE_KEY = 'crm_radar_noticies_v1';

const radarState = {
  activeSection: 'directori', // 'directori' | 'radar'
  items: [],
  unreadByDist: new Map(),
  filterCategory: 'all_unread', // 'all_unread' | 'viatge_espanya' | 'nou_celler' | 'esdeveniment'
  filterDistributorId: null,
  searchQuery: '',
  showRead: false,
  loading: false,
  syncing: false,
  cancelSync: false,
  syncProgress: null,
  reelsOpen: false,
  expandedCaptions: new Set()
};

const RADAR_CAT_META = {
  viatge_espanya: {
    label: '📍 A Catalunya / Espanya',
    shortLabel: '📍 Viatge a Espanya',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    accentBorder: 'border-l-amber-600'
  },
  nou_celler: {
    label: '🍾 Nous Cellers',
    shortLabel: '🍾 Nou Celler',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    accentBorder: 'border-l-emerald-600'
  },
  esdeveniment: {
    label: '🥂 Esdeveniments',
    shortLabel: '🥂 Esdeveniment',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    accentBorder: 'border-l-sky-600'
  },
  actualitat: {
    label: '📰 Actualitat & Activitat',
    shortLabel: '📰 Actualitat',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    accentBorder: 'border-l-indigo-500'
  }
};

function formatCompactRadarSummary(rawSummary, distName) {
  let text = String(rawSummary || '').trim();
  if (!text) return '';

  // Eliminar prefixos redundants tipus "L'importador britànic X...", "El distribuïdor X...", "L'equip de X..."
  const escapedName = distName ? distName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  const leadPatterns = [
    escapedName ? new RegExp("^(?:L['’]importador(?:a)?|El distribuïdor|La distribuïdora|L['’]empresa|L['’]equip(?: de compres)?(?: d['’]| de)?|La botiga)(?:\\s+[a-zà-ÿA-ZÀ-Ÿ-]+){0,2}\\s+" + escapedName + "(?:\\s+(?:a|de|d['’])\\s+[A-ZÀ-Ÿ][a-zà-ÿ]+)?\\s+", 'i') : null,
    escapedName ? new RegExp("^" + escapedName + "(?:\\s*\\([^)]*\\))?\\s+", 'i') : null,
    /^(?:L['’]importador(?:a)?|El distribuïdor|La distribuïdora|L['’]empresa)(?:\s+[a-zà-ÿA-ZÀ-Ÿ-]+){0,2}\s+(?=ha |organitza|anuncia|destaca|incorpora|presenta|participa|celebra|viatja|visita|recomana|obre|llança|compta)/i
  ].filter(Boolean);

  for (const rx of leadPatterns) {
    const next = text.replace(rx, '').trim();
    if (next && next !== text && next.length >= 12) {
      text = next;
      break;
    }
  }

  // Capitalitzar la primera lletra
  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  return text;
}

function splitRadarSummaryAndCasajouTip(rawSummary, distName) {
  const full = String(rawSummary || '').trim();
  const parts = full.split(/\n\s*💡\s*/);
  const main = formatCompactRadarSummary(parts[0] || '', distName);
  const tip = parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
  return { main, tip };
}

function escRadarHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatRadarDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const diffH = Math.floor(diffMs / 3600000);
  const diffD = Math.floor(diffMs / 86400000);
  const exact = d.toLocaleDateString('ca-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  if (diffH < 1) return `Fa menys d'1h · ${exact}`;
  if (diffH < 24) return `Fa ${diffH}h · ${exact}`;
  if (diffD === 1) return `Ahir · ${exact}`;
  if (diffD < 7) return `Fa ${diffD} dies · ${exact}`;
  return exact;
}

function rebuildRadarIndex() {
  const map = new Map();
  let totalUnread = 0;
  for (const item of radarState.items) {
    if (!item.llegit) {
      totalUnread++;
      map.set(item.distribuidor_id, (map.get(item.distribuidor_id) || 0) + 1);
    }
  }
  radarState.unreadByDist = map;
  updateRadarBadges(totalUnread);
}

function getUnreadRadarCountForDistributor(distId) {
  return radarState.unreadByDist.get(distId) || 0;
}

function updateRadarBadges(countOverride) {
  const totalUnread = typeof countOverride === 'number'
    ? countOverride
    : radarState.items.filter(i => !i.llegit).length;

  ['radar-unread-badge', 'radar-unread-badge-mob'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (totalUnread > 0) {
      el.textContent = String(totalUnread);
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function saveRadarCache() {
  try {
    localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify(radarState.items));
  } catch (e) {}
}

function loadRadarCache() {
  try {
    const raw = localStorage.getItem(RADAR_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        radarState.items = parsed.filter(it => it && !String(it.id || '').startsWith('demo-'));
        rebuildRadarIndex();
      }
    }
  } catch (e) {}
}

async function loadRadarNews() {
  loadRadarCache();
  if (state.supabaseClient) {
    radarState.loading = true;
    if (radarState.activeSection === 'radar') renderRadarSection();
    try {
      const { data, error } = await state.supabaseClient
        .from('radar_noticies')
        .select('*')
        .order('data_publicacio', { ascending: false })
        .limit(200);
      if (error) throw error;
      radarState.items = Array.isArray(data) ? data : [];
      saveRadarCache();
      rebuildRadarIndex();
    } catch (err) {
      console.warn('Error carregant radar_noticies de Supabase:', err);
    } finally {
      radarState.loading = false;
    }
  } else {
    rebuildRadarIndex();
  }

  if (radarState.activeSection === 'radar') {
    renderRadarSection();
  } else if (typeof renderDistributorsList === 'function' && state.viewMode === 'table') {
    renderDistributorsList();
  }
}

function stopRadarSync() {
  if (radarState.syncing) {
    radarState.cancelSync = true;
    showToast('Aturant l\'escaneig en acabar el lot actual...', 'info');
    renderRadarSection();
  }
}

async function triggerRadarSync() {
  if (radarState.syncing) return;
  if (!state.supabaseClient) {
    showToast('Connecta primer el teu projecte Supabase a Configuració → Supabase (Radar).', 'info');
    if (typeof openSettingsModal === 'function') openSettingsModal('cloud');
    return;
  }

  const BATCH_SIZE = 8;
  radarState.syncing = true;
  radarState.cancelSync = false;
  radarState.syncProgress = {
    scanned: 0,
    total: 0,
    batchIndex: 1,
    totalBatches: 1,
    created: 0,
    checked: 0
  };
  renderRadarSection();
  showToast('Iniciant escaneig complet de TOTS els comptes d\'Instagram...', 'info');

  let offset = 0;
  let totalCandidates = null;
  let totalScanned = 0;
  let totalCreated = 0;
  let totalChecked = 0;
  let batchErrors = 0;
  let batchIndex = 0;

  try {
    while (!radarState.cancelSync) {
      batchIndex++;
      const totalBatches = totalCandidates ? Math.max(1, Math.ceil(totalCandidates / BATCH_SIZE)) : batchIndex;
      radarState.syncProgress = {
        scanned: totalScanned,
        total: totalCandidates || 0,
        batchIndex,
        totalBatches,
        created: totalCreated,
        checked: totalChecked
      };
      renderRadarSection();

      try {
        const { data, error } = await state.supabaseClient.functions.invoke('sync-radar-noticies', {
          body: { limit: BATCH_SIZE, offset, postsPerAccount: 2 }
        });
        if (error) throw error;
        if (data && data.ok === false) throw new Error(data.error || 'Error desconegut a la Edge Function');

        const batchScanned = data?.scanned_accounts ?? 0;
        const batchCreated = data?.alerts_created ?? 0;
        const batchChecked = data?.new_posts_checked ?? 0;
        if (typeof data?.total_candidates === 'number' && data.total_candidates > 0) {
          totalCandidates = data.total_candidates;
        }

        totalScanned += batchScanned;
        totalCreated += batchCreated;
        totalChecked += batchChecked;

        radarState.syncProgress = {
          scanned: totalScanned,
          total: totalCandidates || totalScanned,
          batchIndex,
          totalBatches: totalCandidates ? Math.max(1, Math.ceil(totalCandidates / BATCH_SIZE)) : batchIndex,
          created: totalCreated,
          checked: totalChecked
        };

        // Actualitzar el mur en temps real si aquest lot ha trobat novetats
        if (batchCreated > 0) {
          await loadRadarNews();
        } else {
          renderRadarSection();
        }

        offset += BATCH_SIZE;
        if (batchScanned === 0 || (totalCandidates !== null && offset >= totalCandidates)) {
          break;
        }
      } catch (batchErr) {
        batchErrors++;
        console.warn(`Error al lot ${batchIndex} (offset ${offset}):`, batchErr);
        // Si falla el primer lot completament, avisar i sortir
        if (batchIndex === 1 && totalCandidates === null) {
          throw batchErr;
        }
        offset += BATCH_SIZE;
        if (totalCandidates !== null && offset >= totalCandidates) break;
      }
    }

    await loadRadarNews();
    if (radarState.cancelSync) {
      showToast(`Escaneig aturat: ${totalScanned} comptes revisats · ${totalCreated} noves alertes.`, 'info');
    } else if (totalCreated > 0) {
      showToast(`Escaneig complet! ${totalCreated} noves alertes detectades en ${totalScanned} comptes (${totalChecked} publicacions analitzades).`, 'success');
    } else {
      showToast(`Escaneig complet: ${totalScanned} comptes revisats (${totalChecked} publicacions analitzades), cap novetat rellevant nova${batchErrors ? ` (${batchErrors} lots amb error)` : ''}.`, 'success');
    }
  } catch (err) {
    console.error('Error sincronitzant Radar:', err);
    showToast(`No s'ha pogut executar sync-radar-noticies: ${err.message || err}`, 'error');
  } finally {
    radarState.syncing = false;
    radarState.cancelSync = false;
    radarState.syncProgress = null;
    renderRadarSection();
  }
}

function markRadarReadIfUnread(id) {
  const item = (radarState.items || []).find(x => String(x.id) === String(id));
  if (item && !item.llegit) {
    toggleRadarRead(id, true);
  }
}

async function toggleRadarRead(id, nextLlegit) {
  const item = radarState.items.find(x => String(x.id) === String(id));
  if (!item) return;

  item.llegit = !!nextLlegit;
  saveRadarCache();
  rebuildRadarIndex();
  renderRadarSection();

  if (state.supabaseClient && !String(id).startsWith('demo-')) {
    try {
      const { error } = await state.supabaseClient
        .from('radar_noticies')
        .update({ llegit: item.llegit })
        .eq('id', id);
      if (error) throw error;
    } catch (err) {
      console.error('Error actualitzant llegit a Supabase:', err);
      showToast('Error guardant l\'estat a Supabase', 'error');
    }
  }
}

async function markAllRadarRead() {
  const unreadIds = radarState.items.filter(x => !x.llegit).map(x => x.id);
  if (unreadIds.length === 0) return;

  radarState.items.forEach(x => { x.llegit = true; });
  saveRadarCache();
  rebuildRadarIndex();
  renderRadarSection();
  showToast(`${unreadIds.length} alertes marcades com a llegides.`, 'success');

  if (state.supabaseClient) {
    const realIds = unreadIds.filter(id => !String(id).startsWith('demo-'));
    if (realIds.length > 0) {
      try {
        await state.supabaseClient
          .from('radar_noticies')
          .update({ llegit: true })
          .in('id', realIds);
      } catch (err) {
        console.warn('Error marcant tot com a llegit a Supabase:', err);
      }
    }
  }
}

function toggleRadarCaption(id) {
  const sid = String(id);
  if (radarState.expandedCaptions.has(sid)) {
    radarState.expandedCaptions.delete(sid);
  } else {
    radarState.expandedCaptions.add(sid);
  }
  renderRadarSection();
}

function setRadarCategoryFilter(cat) {
  radarState.filterCategory = cat;
  renderRadarSection();
}

function handleRadarSearch(val) {
  radarState.searchQuery = val || '';
  renderRadarSection();
}

function toggleRadarShowRead() {
  radarState.showRead = !radarState.showRead;
  renderRadarSection();
}

function clearRadarDistributorFilter() {
  radarState.filterDistributorId = null;
  renderRadarSection();
}

function switchMainSection(section) {
  radarState.activeSection = section === 'radar' ? 'radar' : 'directori';
  const dirEl = document.getElementById('section-directori');
  const radEl = document.getElementById('section-radar');
  const btnDir = document.getElementById('nav-sec-directori');
  const btnRad = document.getElementById('nav-sec-radar');

  if (radarState.activeSection === 'radar') {
    if (dirEl) dirEl.classList.add('hidden');
    if (radEl) radEl.classList.remove('hidden');
    if (btnDir) btnDir.className = 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold text-stone-300 hover:text-white transition-all flex items-center gap-1.5';
    if (btnRad) btnRad.className = 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-700 text-white shadow-xs transition-all flex items-center gap-1.5';
    renderRadarSection();
  } else {
    if (radEl) radEl.classList.add('hidden');
    if (dirEl) dirEl.classList.remove('hidden');
    if (btnDir) btnDir.className = 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-700 text-white shadow-xs transition-all flex items-center gap-1.5';
    if (btnRad) btnRad.className = 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold text-stone-300 hover:text-white transition-all flex items-center gap-1.5';
    if (typeof renderDistributorsList === 'function') renderDistributorsList();
  }
}

function openRadarForDistributor(distId) {
  radarState.filterDistributorId = distId;
  radarState.filterCategory = 'all_unread';
  radarState.searchQuery = '';
  radarState.showRead = true; // Mostrar totes les d'aquest distribuïdor (llegides i no llegides)
  switchMainSection('radar');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function loadDemoRadarItems() {
  const findByName = (q) => (state.distributors || []).find(d => (d.name || '').toLowerCase().includes(q.toLowerCase()));
  const d1 = findByName('Indigo Wine') || (state.distributors || [])[0];
  const d2 = findByName('Skurnik') || (state.distributors || [])[1];
  const d3 = findByName('La Buena Vida') || (state.distributors || [])[2];
  const now = Date.now();

  const demos = [
    d1 && {
      id: 'demo-1',
      distribuidor_id: d1.id,
      categoria: 'viatge_espanya',
      resum_ia: `L'equip de compres d'${d1.name} viatja al Penedès i a la Barcelona Wine Week la setmana vinent buscant nous projectes d'escumosos ecològics.`,
      text_original: `Packing our bags for Barcelona & Penedès next week! Looking forward to visiting our growers and discovering new sparkling terroir projects at Barcelona Wine Week. #BWW #Penedes #Corpinnat`,
      url_post: d1.instagram || 'https://www.instagram.com/',
      imatge_url: '',
      data_publicacio: new Date(now - 5 * 3600000).toISOString(),
      llegit: false
    },
    d2 && {
      id: 'demo-2',
      distribuidor_id: d2.id,
      categoria: 'nou_celler',
      resum_ia: `${d2.name} destaca l'auge d'escumosos de mètode tradicional i vins de mínima intervenció catalans dins la seva selecció de primavera.`,
      text_original: `Spring sparkling lineup is here! So excited to spotlight artisan long-aged traditional method sparkling wines from Catalonia alongside our grower Champagne portfolio.`,
      url_post: d2.instagram || 'https://www.instagram.com/',
      imatge_url: '',
      data_publicacio: new Date(now - 28 * 3600000).toISOString(),
      llegit: false
    },
    d3 && {
      id: 'demo-3',
      distribuidor_id: d3.id,
      categoria: 'esdeveniment',
      resum_ia: `${d3.name} organitza el seu tast anual de portfoli professional per a sommeliers i restauradors amb focus en petits vignerons espanyols.`,
      text_original: `Save the date! Our annual Spring Portfolio Tasting for sommeliers and wine buyers takes place next month featuring over 30 artisan Spanish producers.`,
      url_post: d3.instagram || 'https://www.instagram.com/',
      imatge_url: '',
      data_publicacio: new Date(now - 64 * 3600000).toISOString(),
      llegit: false
    }
  ].filter(Boolean);

  radarState.items = demos;
  saveRadarCache();
  rebuildRadarIndex();
  renderRadarSection();
  showToast('Carregats 3 exemples de prova del Radar (només locals).', 'success');
}

function getDistributorByIdSafe(distId) {
  return (state.distributors || []).find(d => d.id === distId) || null;
}

function renderRadarSection() {
  const container = document.getElementById('section-radar');
  if (!container) return;

  const items = radarState.items || [];
  const unreadItems = items.filter(i => !i.llegit);
  const countUnread = unreadItems.length;
  const countViatge = unreadItems.filter(i => i.categoria === 'viatge_espanya').length;
  const countCeller = unreadItems.filter(i => i.categoria === 'nou_celler').length;
  const countEvent = unreadItems.filter(i => i.categoria === 'esdeveniment').length;
  const countActualitat = unreadItems.filter(i => i.categoria === 'actualitat').length;

  // Filtrar items per mostrar al mur cronològic
  const q = (radarState.searchQuery || '').toLowerCase().trim();
  const filtered = items.filter(item => {
    if (radarState.filterDistributorId && item.distribuidor_id !== radarState.filterDistributorId) {
      return false;
    }
    if (!radarState.showRead && item.llegit) {
      return false;
    }
    if (radarState.filterCategory === 'viatge_espanya' && item.categoria !== 'viatge_espanya') return false;
    if (radarState.filterCategory === 'nou_celler' && item.categoria !== 'nou_celler') return false;
    if (radarState.filterCategory === 'esdeveniment' && item.categoria !== 'esdeveniment') return false;
    if (radarState.filterCategory === 'actualitat' && item.categoria !== 'actualitat') return false;

    if (q) {
      const dist = getDistributorByIdSafe(item.distribuidor_id);
      const hay = [
        dist ? dist.name : '',
        dist ? dist.country : '',
        dist ? dist.city : '',
        item.resum_ia || '',
        item.text_original || ''
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeDistFilter = radarState.filterDistributorId ? getDistributorByIdSafe(radarState.filterDistributorId) : null;
  const supabaseConnected = !!(state.supabaseClient && state.supabaseConfig && state.supabaseConfig.connected);

  const kpiCard = (catKey, icon, title, count, activeRing, iconBg) => {
    const isActive = radarState.filterCategory === catKey;
    return `
      <button type="button" onclick="setRadarCategoryFilter('${catKey}')"
        class="text-left p-4 rounded-2xl border transition-all active:scale-[0.99] ${
          isActive
            ? 'bg-amber-50/80 border-amber-600 ring-2 ' + activeRing + ' shadow-sm'
            : 'bg-white border-stone-200 hover:border-amber-400 shadow-2xs'
        }">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-stone-500">${title}</span>
          <span class="w-7 h-7 rounded-xl ${iconBg} flex items-center justify-center text-sm shrink-0">${icon}</span>
        </div>
        <div class="text-2xl font-black text-stone-900 mt-1.5">${count}</div>
      </button>
    `;
  };

  container.innerHTML = `
    <!-- Capçalera del Radar -->
    <div class="bg-white rounded-3xl border border-stone-200 shadow-xs p-5 sm:p-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="w-9 h-9 rounded-2xl bg-amber-900 text-amber-200 flex items-center justify-center text-lg shadow-xs">📡</span>
            <div>
              <h2 class="text-lg sm:text-xl font-black text-stone-900 leading-tight">Radar de Notícies</h2>
              <p class="text-xs text-stone-500">Monitorització d'Instagram dels teus importadors i distribuïdors amb filtre IA (Gemini)</p>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          ${filtered.length > 0 ? `
            <button type="button" onclick="openRadarReels()"
              class="px-3.5 py-2.5 bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 hover:from-black hover:to-amber-900 text-amber-200 text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95">
              <span>📱</span>
              <span>Mode Reels</span>
            </button>
          ` : ''}
          ${countUnread > 0 ? `
            <button type="button" onclick="markAllRadarRead()" class="px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition-all">
              ✓ Marcar tot llegit
            </button>
          ` : ''}
          ${radarState.syncing ? `
            <button type="button" onclick="stopRadarSync()" ${radarState.cancelSync ? 'disabled' : ''}
              class="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 disabled:opacity-50 text-xs font-bold rounded-xl transition-all">
              ${radarState.cancelSync ? 'Aturant...' : '⏹ Aturar'}
            </button>
          ` : ''}
          <button type="button" onclick="triggerRadarSync()" ${radarState.syncing ? 'disabled' : ''}
            class="px-4 py-2.5 bg-gradient-to-r from-amber-700 to-amber-900 hover:from-amber-600 hover:to-amber-800 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition-all active:scale-95">
            ${radarState.syncing
              ? '<span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>Escanejant tots els comptes...</span>'
              : '<span>📡</span><span>Escanejar tots els Instagrams</span>'}
          </button>
        </div>
      </div>

      ${radarState.syncing && radarState.syncProgress ? (() => {
        const sp = radarState.syncProgress;
        const pct = sp.total > 0 ? Math.min(100, Math.round((sp.scanned / sp.total) * 100)) : 5;
        return `
          <div class="mt-4 p-3.5 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-bold text-amber-950">
                Lot ${sp.batchIndex}${sp.total > 0 ? '/' + sp.totalBatches : ''} · ${sp.scanned}${sp.total > 0 ? ' / ' + sp.total : ''} comptes revisats
              </span>
              <span class="font-bold text-emerald-800">
                ${sp.created} noves alertes · ${pct}%
              </span>
            </div>
            <div class="w-full h-2 bg-amber-100 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-amber-600 to-amber-800 rounded-full transition-all duration-500" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })() : ''}


      <!-- 5 Targetes de Resum Ràpid (Filtres clicables) -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-5">
        ${kpiCard('all_unread', '🔔', 'No llegides', countUnread, 'ring-amber-200', 'bg-rose-50 text-rose-700')}
        ${kpiCard('viatge_espanya', '📍', 'A Catalunya / Espanya', countViatge, 'ring-amber-200', 'bg-amber-100 text-amber-800')}
        ${kpiCard('nou_celler', '🍾', 'Nous Cellers', countCeller, 'ring-emerald-200', 'bg-emerald-50 text-emerald-700')}
        ${kpiCard('esdeveniment', '🥂', 'Esdeveniments', countEvent, 'ring-sky-200', 'bg-sky-50 text-sky-700')}
        ${kpiCard('actualitat', '📰', 'Actualitat', countActualitat, 'ring-indigo-200', 'bg-indigo-50 text-indigo-700')}
      </div>

      <!-- Barra de cerca i control de llegides -->
      <div class="mt-4 pt-4 border-t border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="relative flex-1">
          <input type="text" value="${escRadarHtml(radarState.searchQuery)}" oninput="handleRadarSearch(this.value)"
            placeholder="Cerca per nom d'importador, país o paraula clau..."
            class="w-full pl-9 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-700">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-xs">🔍</span>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          ${activeDistFilter ? `
            <button type="button" onclick="clearRadarDistributorFilter()"
              class="px-3 py-1.5 bg-amber-100 text-amber-950 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <span>Distribuïdor: ${escRadarHtml(activeDistFilter.name)}</span>
              <span class="font-black">×</span>
            </button>
          ` : ''}
          <button type="button" onclick="toggleRadarShowRead()"
            class="px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
              radarState.showRead
                ? 'bg-stone-800 text-white border-stone-800'
                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
            }">
            ${radarState.showRead ? '👁️ Mostrant també arxivades' : '📦 Mostrar arxivades / llegides'}
          </button>
        </div>
      </div>
    </div>

    <!-- Mur Cronològic d'Alertes -->
    <div class="space-y-3.5">
      ${radarState.loading ? `
        <div class="bg-white rounded-3xl border border-stone-200 p-10 text-center text-stone-500 text-xs font-semibold">
          Carregant alertes del Radar...
        </div>
      ` : filtered.length === 0 ? `
        <div class="bg-white rounded-3xl border border-dashed border-stone-300 p-12 text-center">
          <div class="w-14 h-14 mx-auto mb-3 bg-amber-50 rounded-2xl flex items-center justify-center text-2xl">📡</div>
          <h3 class="text-base font-bold text-stone-800">Cap alerta pendent amb aquest filtre</h3>
          <p class="text-xs text-stone-500 max-w-md mx-auto mt-1">
            ${items.length === 0
              ? 'Prem «Actualitzar Radar ara» per escanejar 50 comptes d\'Instagram reals dels teus importadors.'
              : 'No hi ha alertes que coincideixin amb la categoria o cerca seleccionada. Pots activar «Mostrar arxivades» o canviar el filtre.'}
          </p>
        </div>
      ` : filtered.map(item => {
        const dist = getDistributorByIdSafe(item.distribuidor_id);
        const distName = dist ? dist.name : item.distribuidor_id;
        const distCountry = dist ? dist.country : '';
        const distLoc = dist && typeof formatDistributorLocation === 'function' ? formatDistributorLocation(dist) : '';
        const flag = dist && typeof getCountryFlag === 'function' ? getCountryFlag(distCountry) : '🌍';
        const meta = RADAR_CAT_META[item.categoria] || RADAR_CAT_META.nou_celler;
        const isExpanded = radarState.expandedCaptions.has(String(item.id));
        const hasCaption = !!(item.text_original && item.text_original.trim());

        return `
          <article class="bg-white rounded-3xl border border-stone-200 border-l-4 ${meta.accentBorder} shadow-2xs p-4 sm:p-5 transition-all ${item.llegit ? 'opacity-65' : ''}">
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center flex-wrap gap-2">
                  <button type="button" onclick="openDetailModal('${escRadarHtml(item.distribuidor_id)}')"
                    class="text-base font-black text-stone-900 hover:text-amber-800 transition-colors text-left">
                    ${escRadarHtml(distName)}
                  </button>
                  <span class="text-xs font-semibold text-stone-500 flex items-center gap-1">
                    <span>${flag}</span>
                    <span>${escRadarHtml(distCountry)}${distLoc ? ' · ' + escRadarHtml(distLoc) : ''}</span>
                  </span>
                  <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}">
                    ${meta.shortLabel}
                  </span>
                  ${item.llegit ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-500 border border-stone-200">Llegit</span>' : ''}
                </div>
                <div class="text-[11px] text-stone-400 font-medium mt-1">${formatRadarDate(item.data_publicacio)}</div>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                ${item.url_post ? `
                  <a href="${escRadarHtml(item.url_post)}" target="_blank" rel="noopener noreferrer" onclick="markRadarReadIfUnread('${escRadarHtml(item.id)}')"
                    class="px-3 py-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 hover:opacity-90 text-white text-xs font-bold rounded-xl shadow-2xs flex items-center gap-1.5 transition-all">
                    <span>Obrir a Instagram</span>
                    <span>↗</span>
                  </a>
                ` : ''}
                <button type="button" onclick="toggleRadarRead('${escRadarHtml(item.id)}', ${item.llegit ? 'false' : 'true'})"
                  class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                    item.llegit
                      ? 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  }">
                  ${item.llegit ? '↩ Reobrir' : '✓ Llegit / Arxivar'}
                </button>
              </div>
            </div>

            <!-- Resum IA destacat -->
            <div class="mt-3 p-3.5 bg-stone-50/90 rounded-2xl border border-stone-200/70 flex flex-col sm:flex-row gap-3 items-start">
              ${item.imatge_url ? `
                <img src="${escRadarHtml(item.imatge_url)}" alt="" loading="lazy" class="w-16 h-16 rounded-xl object-cover border border-stone-200 shrink-0">
              ` : ''}
              ${(() => {
                const { main, tip } = splitRadarSummaryAndCasajouTip(item.resum_ia, distName);
                return `
                  <div class="flex-1 space-y-2">
                    <p class="text-sm font-medium text-stone-800 leading-relaxed">${escRadarHtml(main)}</p>
                    ${tip ? `
                      <div class="inline-flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200/90 text-xs text-amber-950 font-semibold leading-snug">
                        <span class="shrink-0">💡</span>
                        <span><strong class="text-amber-900">Casajou:</strong> ${escRadarHtml(tip)}</span>
                      </div>
                    ` : ''}
                  </div>
                `;
              })()}
            </div>

            ${hasCaption ? `
              <div class="mt-2.5">
                <button type="button" onclick="toggleRadarCaption('${escRadarHtml(item.id)}')"
                  class="text-[11px] font-bold text-stone-500 hover:text-amber-800 transition-colors">
                  ${isExpanded ? '▾ Amagar text original de la publicació' : '▸ Veure text original de la publicació'}
                </button>
                ${isExpanded ? `
                  <div class="mt-2 p-3 bg-white rounded-xl border border-stone-200 text-xs text-stone-600 whitespace-pre-line leading-relaxed">
                    ${escRadarHtml(item.text_original)}
                  </div>
                ` : ''}
              </div>
            ` : ''}
            ${item.url_post ? `
              <div class="mt-2 text-[11px] text-stone-400 truncate">
                Font: <a href="${escRadarHtml(item.url_post)}" target="_blank" rel="noopener noreferrer" onclick="markRadarReadIfUnread('${escRadarHtml(item.id)}')" class="underline hover:text-amber-800 font-mono">${escRadarHtml(item.url_post)}</a>
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    </div>
  `;
  if (radarState.reelsOpen) {
    renderRadarReelsOverlay();
  }
}

// ========================================================
// MODE REELS (VISOR VERTICAL TIPUS INSTAGRAM REELS)
// ========================================================

const REEL_BG_GRADIENTS = {
  viatge_espanya: 'from-amber-950 via-stone-900 to-orange-950',
  nou_celler: 'from-emerald-950 via-stone-900 to-teal-950',
  esdeveniment: 'from-sky-950 via-stone-900 to-indigo-950',
  actualitat: 'from-indigo-950 via-stone-900 to-stone-950'
};

function getFilteredRadarItemsForReels() {
  const items = radarState.items || [];
  const q = (radarState.searchQuery || '').toLowerCase().trim();
  return items.filter(item => {
    if (radarState.filterDistributorId && item.distribuidor_id !== radarState.filterDistributorId) return false;
    if (!radarState.showRead && item.llegit) return false;
    if (radarState.filterCategory === 'viatge_espanya' && item.categoria !== 'viatge_espanya') return false;
    if (radarState.filterCategory === 'nou_celler' && item.categoria !== 'nou_celler') return false;
    if (radarState.filterCategory === 'esdeveniment' && item.categoria !== 'esdeveniment') return false;
    if (radarState.filterCategory === 'actualitat' && item.categoria !== 'actualitat') return false;
    if (q) {
      const dist = getDistributorByIdSafe(item.distribuidor_id);
      const hay = [
        dist ? dist.name : '',
        dist ? dist.country : '',
        dist ? dist.city : '',
        item.resum_ia || '',
        item.text_original || ''
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function openRadarReels() {
  radarState.reelsOpen = true;
  document.body.classList.add('overflow-hidden');
  renderRadarReelsOverlay();
}

function closeRadarReels() {
  radarState.reelsOpen = false;
  document.body.classList.remove('overflow-hidden');
  const el = document.getElementById('radar-reels-overlay');
  if (el) el.remove();
}

function scrollRadarReelBy(delta) {
  const scroller = document.getElementById('radar-reels-scroller');
  if (!scroller) return;
  const h = scroller.clientHeight || window.innerHeight;
  scroller.scrollBy({ top: delta * h, behavior: 'smooth' });
}

function toggleReelCaption(id) {
  const key = String(id);
  if (radarState.expandedCaptions.has(key)) radarState.expandedCaptions.delete(key);
  else radarState.expandedCaptions.add(key);
  const box = document.getElementById('reel-cap-' + key);
  const btn = document.getElementById('reel-cap-btn-' + key);
  if (box && btn) {
    const isExp = radarState.expandedCaptions.has(key);
    box.classList.toggle('hidden', !isExp);
    btn.textContent = isExp ? '▾ Amagar text original' : "▸ Veure text original d'Instagram";
  }
}

async function markRadarReelRead(id) {
  const scroller = document.getElementById('radar-reels-scroller');
  const curScroll = scroller ? scroller.scrollTop : 0;
  const item = radarState.items.find(x => String(x.id) === String(id));
  if (!item) return;
  const nextVal = !item.llegit;
  await toggleRadarRead(id, nextVal);
  // Restaurar posició de scroll aproximada per passar fluidament al següent reel
  const newScroller = document.getElementById('radar-reels-scroller');
  if (newScroller) newScroller.scrollTop = curScroll;
}

function setReelsCategory(cat) {
  radarState.filterCategory = cat;
  renderRadarSection();
  const scroller = document.getElementById('radar-reels-scroller');
  if (scroller) scroller.scrollTop = 0;
}

function renderRadarReelsOverlay() {
  let overlay = document.getElementById('radar-reels-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'radar-reels-overlay';
    overlay.className = 'fixed inset-0 z-[70] bg-black text-white flex flex-col';
    document.body.appendChild(overlay);
  }

  const filtered = getFilteredRadarItemsForReels();
  const cats = [
    { key: 'all_unread', label: 'Totes' },
    { key: 'viatge_espanya', label: '📍 Espanya' },
    { key: 'nou_celler', label: '🍾 Cellers' },
    { key: 'esdeveniment', label: '🥂 Esdeveniments' },
    { key: 'actualitat', label: '📰 Actualitat' }
  ];

  const topBar = `
    <div class="fixed top-0 inset-x-0 z-20 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 px-3 sm:px-5 bg-gradient-to-b from-black/85 via-black/45 to-transparent pointer-events-none">
      <div class="max-w-[480px] mx-auto flex items-center justify-between gap-2 pointer-events-auto">
        <button type="button" onclick="closeRadarReels()"
          class="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition-all active:scale-95">
          <span>✕</span>
          <span>Sortir</span>
        </button>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          ${cats.map(c => `
            <button type="button" onclick="setReelsCategory('${c.key}')"
              class="px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all ${
                radarState.filterCategory === c.key
                  ? 'bg-amber-500 text-stone-950 shadow-xs'
                  : 'bg-white/15 hover:bg-white/25 text-white/90 backdrop-blur-md'
              }">
              ${c.label}
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  if (filtered.length === 0) {
    overlay.innerHTML = `
      ${topBar}
      <div class="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div class="text-4xl mb-3">📡</div>
        <div class="text-lg font-black text-white">Tot revisat en aquesta categoria!</div>
        <p class="text-xs text-stone-400 mt-1 max-w-xs">Canvia el filtre superior o torna al Mur del Radar per escanejar més comptes.</p>
        <button type="button" onclick="closeRadarReels()" class="mt-5 px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-black rounded-full">
          Tornar al Mur
        </button>
      </div>
    `;
    return;
  }

  const slidesHtml = filtered.map((item, idx) => {
    const dist = getDistributorByIdSafe(item.distribuidor_id);
    const distName = dist ? dist.name : item.distribuidor_id;
    const distCountry = dist ? dist.country : '';
    const distLoc = dist && typeof formatDistributorLocation === 'function' ? formatDistributorLocation(dist) : '';
    const flag = dist && typeof getCountryFlag === 'function' ? getCountryFlag(distCountry) : '🌍';
    const meta = RADAR_CAT_META[item.categoria] || RADAR_CAT_META.actualitat;
    const bgGrad = REEL_BG_GRADIENTS[item.categoria] || REEL_BG_GRADIENTS.actualitat;
    const isExp = radarState.expandedCaptions.has(String(item.id));
    const hasCaption = !!(item.text_original && item.text_original.trim());

    return `
      <section class="relative w-full h-[100dvh] snap-start snap-always flex items-center justify-center overflow-hidden bg-stone-950">
        <!-- Contenidor vertical estil Instagram Reels (9:16 centrat a PC, pantalla completa a iPhone) -->
        <div class="relative w-full h-full sm:max-w-[460px] sm:h-[94dvh] sm:rounded-3xl overflow-hidden bg-gradient-to-br ${bgGrad} sm:border sm:border-white/15 sm:shadow-2xl flex flex-col justify-end">
          <!-- Imatge del post de fons (si carrega) -->
          ${item.imatge_url ? `
            <img src="${escRadarHtml(item.imatge_url)}" alt="" referrerpolicy="no-referrer"
              onerror="this.style.display='none'"
              class="absolute inset-0 w-full h-full object-cover opacity-75">
          ` : ''}
          <!-- Degradat fosc llegible -->
          <div class="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/35"></div>

          <!-- Comptador discret a dalt a la dreta -->
          <div class="absolute top-16 right-4 z-10 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white/90">
            ${idx + 1} / ${filtered.length}
          </div>

          <!-- Columna dreta d'accions flotants (estil Reels) -->
          <div class="absolute right-3 bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+5.5rem))] z-20 flex flex-col items-center gap-3.5">
            <button type="button" onclick="markRadarReelRead('${escRadarHtml(item.id)}')"
              class="flex flex-col items-center gap-1 group">
              <span class="w-12 h-12 rounded-full ${item.llegit ? 'bg-stone-700/80' : 'bg-emerald-500/90 hover:bg-emerald-400'} backdrop-blur-md border border-white/25 flex items-center justify-center text-lg shadow-lg transition-transform active:scale-90">
                ${item.llegit ? '↩' : '✓'}
              </span>
              <span class="text-[10px] font-bold text-white drop-shadow">${item.llegit ? 'Reobrir' : 'Llegit'}</span>
            </button>

            <button type="button" onclick="closeRadarReels(); openDetailModal('${escRadarHtml(item.distribuidor_id)}')"
              class="flex flex-col items-center gap-1 group">
              <span class="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 flex items-center justify-center text-lg shadow-lg transition-transform active:scale-90">
                🏢
              </span>
              <span class="text-[10px] font-bold text-white drop-shadow">Fitxa</span>
            </button>

            ${item.url_post ? `
              <a href="${escRadarHtml(item.url_post)}" target="_blank" rel="noopener noreferrer" onclick="markRadarReadIfUnread('${escRadarHtml(item.id)}')"
                class="flex flex-col items-center gap-1 group">
                <span class="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 hover:opacity-90 border border-white/25 flex items-center justify-center text-lg shadow-lg transition-transform active:scale-90">
                  ↗
                </span>
                <span class="text-[10px] font-bold text-white drop-shadow">Instagram</span>
              </a>
            ` : ''}

            <div class="hidden sm:flex flex-col gap-1.5 pt-2">
              <button type="button" onclick="scrollRadarReelBy(-1)" title="Anterior (↑)"
                class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-xs font-bold">↑</button>
              <button type="button" onclick="scrollRadarReelBy(1)" title="Següent (↓)"
                class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-xs font-bold">↓</button>
            </div>
          </div>

          <!-- Contingut principal inferior esquerre -->
          <div class="relative z-10 pl-4 pr-20 pb-[max(1.75rem,calc(env(safe-area-inset-bottom)+1.25rem))] pt-6 space-y-2.5">
            <div class="flex items-center flex-wrap gap-2">
              <span class="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-amber-200">
                ${meta.shortLabel}
              </span>
              <span class="text-[11px] font-semibold text-white/75">
                ${formatRadarDate(item.data_publicacio)}
              </span>
            </div>

            <div>
              <button type="button" onclick="closeRadarReels(); openDetailModal('${escRadarHtml(item.distribuidor_id)}')"
                class="text-xl sm:text-2xl font-black text-white hover:text-amber-300 transition-colors text-left leading-tight drop-shadow">
                ${escRadarHtml(distName)}
              </button>
              <div class="text-xs font-semibold text-white/80 mt-0.5">
                ${flag} ${escRadarHtml(distCountry)}${distLoc ? ' · ' + escRadarHtml(distLoc) : ''}
              </div>
            </div>

            ${(() => {
              const { main, tip } = splitRadarSummaryAndCasajouTip(item.resum_ia, distName);
              return `
                <div class="p-3.5 rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 space-y-2">
                  <p class="text-sm sm:text-[15px] font-semibold text-white leading-snug">${escRadarHtml(main)}</p>
                  ${tip ? `
                    <div class="p-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs text-amber-100 font-semibold leading-snug flex items-start gap-1.5">
                      <span class="shrink-0">💡</span>
                      <span><strong class="text-amber-300">Casajou:</strong> ${escRadarHtml(tip)}</span>
                    </div>
                  ` : ''}
                </div>
              `;
            })()}

            ${hasCaption ? `
              <div>
                <button id="reel-cap-btn-${escRadarHtml(item.id)}" type="button" onclick="toggleReelCaption('${escRadarHtml(item.id)}')"
                  class="text-[11px] font-bold text-amber-300 hover:text-amber-200">
                  ${isExp ? '▾ Amagar text original' : "▸ Veure text original d'Instagram"}
                </button>
                <div id="reel-cap-${escRadarHtml(item.id)}" class="${isExp ? '' : 'hidden'} mt-2 p-3 max-h-36 overflow-y-auto rounded-xl bg-black/70 border border-white/15 text-xs text-stone-200 whitespace-pre-line leading-relaxed">
                  ${escRadarHtml(item.text_original)}
                </div>
              </div>
            ` : ''}

            ${idx === 0 && filtered.length > 1 ? `
              <div class="text-[10px] font-bold uppercase tracking-widest text-white/50 pt-1">
                ↕ Llisca amunt per a la següent notícia
              </div>
            ` : ''}
          </div>
        </div>
      </section>
    `;
  }).join('');

  overlay.innerHTML = `
    ${topBar}
    <div id="radar-reels-scroller" class="flex-1 overflow-y-scroll snap-y snap-mandatory scroll-smooth no-scrollbar">
      ${slidesHtml}
    </div>
  `;
}

// Navegació amb teclat quan el Mode Reels està obert (↑ / ↓ / Esc)
document.addEventListener('keydown', (e) => {
  if (!radarState.reelsOpen) return;
  if (e.key === 'Escape') {
    closeRadarReels();
  } else if (e.key === 'ArrowDown' || e.key === 'j') {
    e.preventDefault();
    scrollRadarReelBy(1);
  } else if (e.key === 'ArrowUp' || e.key === 'k') {
    e.preventDefault();
    scrollRadarReelBy(-1);
  }
});

