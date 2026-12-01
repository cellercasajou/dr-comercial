// ========================================================
// CRM DISTRIBUÏDORS DE VINS ESCUMOSOS - APP CORE v2
// Amb dades consolidades de Corpinnat, Dinamarca, Espanya i BWW
// ========================================================

const STORAGE_KEY = 'crm_sparkling_distributors_v45';
const SUPABASE_CONFIG_KEY = 'crm_supabase_config_v1';
const FIREBASE_CONFIG_KEY = 'crm_firebase_config_v1';
const DEFAULT_SUPABASE_CONFIG = {
  url: "https://nzwazvkldjbwtnjgyhen.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56d2F6dmtsZGpid3Ruamd5aGVuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc3Mzc2NjQsImV4cCI6MjEwMzMxMzY2NH0.IXa4YH5z3cbLEMcEIsI5GfhgIw1RyfOxCOxRCL6H2x4"
};
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyA3fyoWAb60NlytM5uBgzvoyCYZ4TtSe8E",
  authDomain: "dr-comercial.firebaseapp.com",
  projectId: "dr-comercial",
  storageBucket: "dr-comercial.firebasestorage.app",
  messagingSenderId: "260377417286",
  appId: "1:260377417286:web:40e36e1de1e9b10dd15c47",
  measurementId: "G-L23TGYEBN6"
};

const COUNTRY_FLAGS = {
  'Espanya': '🇪🇸',
  'Dinamarca': '🇩🇰',
  'Estats Units': '🇺🇸',
  'Regne Unit': '🇬🇧',
  'Països Baixos': '🇳🇱',
  'Bèlgica': '🇧🇪',
  'Alemanya': '🇩🇪',
  'Suècia': '🇸🇪',
  'Suïssa': '🇨🇭',
  'Canadà': '🇨🇦',
  'Japó': '🇯🇵',
  'Irlanda': '🇮🇪',
  'Noruega': '🇳🇴',
  'França': '🇫🇷',
  'Itàlia': '🇮🇹',
  'Àustria': '🇦🇹',
  'Mèxic': '🇲🇽',
  'Puerto Rico': '🇵🇷',
  'Perú': '🇵🇪',
  'Xina': '🇨🇳',
  'Austràlia': '🇦🇺',
  'Singapur': '🇸🇬',
  'Andorra': '🇦🇩',
  'Estònia': '🇪🇪',
  'Finlàndia': '🇫🇮',
  'Lituània': '🇱🇹',
  'Txèquia': '🇨🇿',
  'Letònia': '🇱🇻',
  'Filipines': '🇵🇭',
  'Colòmbia': '🇨🇴',
  'Brasil': '🇧🇷',
  'Panamà': '🇵🇦'
};

function getCountryFlag(country) {
  return COUNTRY_FLAGS[country] || '🌍';
}

const state = {
  distributors: [],
  filterProvince: 'Totes',
  filterCity: 'Totes',
  searchQuery: '',
  activeTab: 'all',
  filterStatus: 'Tots',
  filterCountry: 'Tots',
  filterZone: 'Totes',
  filterRegion: 'Totes',
  filterSpecialty: 'Totes',
  filterWinery: 'Tots',
  filterCasajouCategory: 'Tots',
  quickOnlyCasajou: false,
  quickOnlyActive: false,
  quickOnlyInstagram: false,
  quickOnlyPriority: false,
  viewMode: 'grid',
  selectedDistributor: null,
  activeDetailTab: 'fitxa',
  supabaseClient: null,
  supabaseConfig: {
    url: '',
    key: '',
    connected: false
  },
  firebaseDb: null,
  firebaseConfig: null,
  firebaseUnsubscribe: null
};

function initApp() {
  loadFirebaseConfig();
  loadSupabaseConfig();
  updateSyncIndicator();
  ensureFirebaseConnection();
  loadDistributors();
  if ((!state.distributors || state.distributors.length === 0) && window.INITIAL_DISTRIBUTORS) {
    state.distributors = JSON.parse(JSON.stringify(window.INITIAL_DISTRIBUTORS));
    saveDistributorsLocally();
  }
  setupEventListeners();
  initGeographicFilters();
  try {
    const savedView = localStorage.getItem('crm_view_mode');
    if (savedView && ['grid', 'grid-large', 'table', 'map'].includes(savedView)) {
      state.viewMode = savedView;
    }
  } catch (e) {}
  updateViewMenuUI();

  // Control d'accés i seguretat
  if (!checkAuthentication()) {
    return;
  }

  render();
  updateSyncIndicator();
  if (typeof loadRadarNews === 'function') loadRadarNews();

  // Si Google Firebase està connectat, arrencar sincronització en temps real
  if (state.firebaseConfig && state.firebaseDb) {
    startFirebaseRealtimeSync();
  } else if (state.supabaseConfig.connected && state.supabaseClient) {
    syncWithSupabase(true);
  }
}

function ensureFirebaseConnection() {
  if (state.firebaseDb) {
    if (!state.firebaseUnsubscribe) {
      startFirebaseRealtimeSync();
    }
    return;
  }

  const tryConnect = () => {
    if (window.firebase) {
      loadFirebaseConfig();
      updateSyncIndicator();
      if (state.firebaseConfig && state.firebaseDb) {
        startFirebaseRealtimeSync();
      }
    }
  };

  tryConnect();
  if (!state.firebaseDb) {
    setTimeout(tryConnect, 300);
    setTimeout(tryConnect, 1000);
    setTimeout(tryConnect, 2500);
  }
}
window.addEventListener('load', ensureFirebaseConnection);

function loadFirebaseConfig() {
  try {
    // Sincronització al núvol 100% interna i automàtica amb Google Firebase
    const config = DEFAULT_FIREBASE_CONFIG;
    state.firebaseConfig = config;
    if (window.firebase) {
      state.firebaseDb = initFirebaseApp(config);
    }
  } catch (e) {
    console.error('Error carregant configuració de Firebase:', e);
  }
}

function initFirebaseApp(config) {
  try {
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(config);
    }
    const db = firebase.firestore();
    return db;
  } catch (e) {
    console.error('Error inicialitzant Firebase:', e);
    return null;
  }
}

function startFirebaseRealtimeSync() {
  if (!state.firebaseDb) return;
  if (state.firebaseUnsubscribe) {
    try { state.firebaseUnsubscribe(); } catch (e) {}
  }

  state.firebaseUnsubscribe = state.firebaseDb.collection('distributors')
    .onSnapshot((snapshot) => {
      const deletedSet = getAllDeletedIds();
      let deletedChanged = false;
      const remoteMap = new Map();
      snapshot.forEach(doc => {
        const data = doc.data();
        if (!data || !data.id) return;
        if (data._deleted) {
          if (!deletedSet.has(data.id)) {
            deletedSet.add(data.id);
            deletedChanged = true;
          }
          return;
        }
        if (!deletedSet.has(data.id)) {
          remoteMap.set(data.id, data);
        }
      });
      if (deletedChanged) saveUserDeletedIds(deletedSet);

      // Detectar qualsevol distribuïdor que falti a Firestore (sense ressuscitar els eliminats)
      const missingToUpload = [];
      const basePool = (state.distributors && state.distributors.length > 0)
        ? state.distributors
        : (window.INITIAL_DISTRIBUTORS || []);

      basePool.forEach(d => {
        if (d && d.id && !deletedSet.has(d.id) && !remoteMap.has(d.id)) {
          remoteMap.set(d.id, d);
          missingToUpload.push(d);
        }
      });

      state.distributors = sanitizeDistributorsData(Array.from(remoteMap.values()));
      saveDistributorsLocally();
      render();
      updateSyncIndicator();

      // Pujar automàticament els distribuïdors restants a Google Firebase
      if (missingToUpload.length > 0) {
        uploadDistributorsToFirebase(missingToUpload);
      }
    }, (err) => {
      console.warn('Avís de sincronització Firebase en temps real:', err);
    });
}

async function uploadDistributorsToFirebase(list) {
  if (!state.firebaseDb || !list || !list.length) return;
  try {
    const batchSize = 350;
    for (let i = 0; i < list.length; i += batchSize) {
      const batch = state.firebaseDb.batch();
      const slice = list.slice(i, i + batchSize);
      for (const d of slice) {
        const docRef = state.firebaseDb.collection('distributors').doc(d.id);
        const copy = JSON.parse(JSON.stringify(d));
        if (Array.isArray(copy.documents)) {
          copy.documents = copy.documents.map(doc => {
            if (doc.file_url && doc.file_url.length > 100000) {
              return { ...doc, file_url: '#' };
            }
            return doc;
          });
        }
        batch.set(docRef, copy, { merge: true });
      }
      await batch.commit();
    }
    console.log(`Sincronitzats ${list.length} distribuïdors restants amb Google Firebase!`);
    updateSyncIndicator();
  } catch (err) {
    console.error("Error pujant distribuïdors a Firebase:", err);
  }
}

function parseFirebaseConfigInput(text) {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    if (parsed.projectId) return parsed;
  } catch (e) {}

  const obj = {};
  const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
  for (const k of keys) {
    const match = text.match(new RegExp(`${k}\\s*:\\s*["']([^"']+)["']`));
    if (match) {
      obj[k] = match[1];
    }
  }
  if (obj.projectId && obj.apiKey) return obj;
  return null;
}

function saveFirebaseConfigFromModal() {
  const inp = document.getElementById('firebase-config-input');
  if (!inp) return;
  const config = parseFirebaseConfigInput(inp.value.trim());
  if (!config) {
    showToast("Format no reconegut. Assegura't d'enganxar el bloc firebaseConfig complet", 'error');
    return;
  }

  localStorage.setItem(FIREBASE_CONFIG_KEY, JSON.stringify(config));
  state.firebaseConfig = config;
  state.firebaseDb = initFirebaseApp(config);
  startFirebaseRealtimeSync();
  updateSyncIndicator();
  closeCloudModal();
  showToast('Google Firebase connectat amb èxit!', 'success');
}

function saveFirebaseConfigFromSettingsModal() {
  const inp = document.getElementById('settings-firebase-config');
  if (!inp) return;
  const config = parseFirebaseConfigInput(inp.value.trim());
  if (!config) {
    showToast("Format no reconegut. Assegura't d'enganxar el bloc firebaseConfig complet", 'error');
    return;
  }

  localStorage.setItem(FIREBASE_CONFIG_KEY, JSON.stringify(config));
  state.firebaseConfig = config;
  state.firebaseDb = initFirebaseApp(config);
  startFirebaseRealtimeSync();
  updateSyncIndicator();
  showToast('Google Firebase connectat amb èxit!', 'success');
}

function disconnectFirebase() {
  if (state.firebaseUnsubscribe) {
    try { state.firebaseUnsubscribe(); } catch (e) {}
    state.firebaseUnsubscribe = null;
  }
  localStorage.removeItem(FIREBASE_CONFIG_KEY);
  state.firebaseConfig = null;
  state.firebaseDb = null;
  updateSyncIndicator();
  showToast('Google Firebase desconnectat', 'info');
}

function switchCloudTab(tab) {
  const tabFb = document.getElementById('cloud-tab-firebase');
  const tabSb = document.getElementById('cloud-tab-supabase');
  const viewFb = document.getElementById('cloud-view-firebase');
  const viewSb = document.getElementById('cloud-view-supabase');

  if (tab === 'firebase') {
    if (tabFb) tabFb.className = 'flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-white text-amber-950 shadow-xs transition-all';
    if (tabSb) tabSb.className = 'flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 text-stone-600 hover:text-stone-900 transition-all';
    if (viewFb) viewFb.classList.remove('hidden');
    if (viewSb) viewSb.classList.add('hidden');
  } else {
    if (tabSb) tabSb.className = 'flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-white text-emerald-950 shadow-xs transition-all';
    if (tabFb) tabFb.className = 'flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 text-stone-600 hover:text-stone-900 transition-all';
    if (viewSb) viewSb.classList.remove('hidden');
    if (viewFb) viewFb.classList.add('hidden');
  }
}


function loadSupabaseConfig() {
  try {
    const saved = localStorage.getItem(SUPABASE_CONFIG_KEY);
    let cfg = null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.url && parsed.key) cfg = parsed;
      } catch (e) {}
    }
    if (!cfg) {
      cfg = { url: DEFAULT_SUPABASE_CONFIG.url, key: DEFAULT_SUPABASE_CONFIG.key, connected: false };
    }
    state.supabaseConfig = cfg;
    if (cfg.url && cfg.key && window.supabase) {
      state.supabaseClient = window.supabase.createClient(cfg.url, cfg.key);
      state.supabaseConfig.connected = true;
    }
  } catch (e) {
    console.error('Error carregant configuració de Supabase:', e);
  }
}

function saveSupabaseConfigFromSettingsModal() {
  const urlInp = document.getElementById('settings-cloud-url');
  const keyInp = document.getElementById('settings-cloud-key');
  const url = (urlInp ? urlInp.value : '').trim().replace(/\/+$/, '');
  const key = (keyInp ? keyInp.value : '').trim();
  if (!url || !key) {
    showToast("Introdueix tant la Project URL com l'Anon Key de Supabase.", 'error');
    return;
  }
  try {
    state.supabaseConfig = { url, key, connected: false };
    if (window.supabase) {
      state.supabaseClient = window.supabase.createClient(url, key);
      state.supabaseConfig.connected = true;
    }
    localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify({ url, key }));
    showToast('Supabase connectat correctament!', 'success');
    if (typeof loadRadarNews === 'function') loadRadarNews();
  } catch (e) {
    console.error('Error connectant Supabase:', e);
    showToast('Error connectant amb Supabase: ' + (e.message || e), 'error');
  }
}

function resetDefaultSupabaseConfig() {
  localStorage.removeItem(SUPABASE_CONFIG_KEY);
  loadSupabaseConfig();
  const urlInp = document.getElementById('settings-cloud-url');
  const keyInp = document.getElementById('settings-cloud-key');
  if (urlInp) urlInp.value = state.supabaseConfig.url || '';
  if (keyInp) keyInp.value = state.supabaseConfig.key || '';
  showToast('Credencials de Supabase per defecte restablertes!', 'success');
  if (typeof loadRadarNews === 'function') loadRadarNews();
}

function loadDistributors() {
  try {
    const deletedSet = getAllDeletedIds();
    const map = new Map();
    // 1. Incorporem tots els distribuïdors del fitxer base oficial (excloent eliminats)
    (window.INITIAL_DISTRIBUTORS || []).forEach(d => {
      if (d && d.id && !deletedSet.has(d.id)) map.set(d.id, d);
    });

    // 2. Comprovem claus locals anteriors per rescatar qualsevol distribuïdor afegit (el 484)
    const keysToCheck = [
      STORAGE_KEY,
      'crm_sparkling_distributors_v44',
      'crm_sparkling_distributors_v43',
      'crm_sparkling_distributors_v42',
      'crm_sparkling_distributors_v41',
      'crm_sparkling_distributors_v40',
      'crm_sparkling_distributors_v39',
      'crm_sparkling_distributors_v38',
      'crm_sparkling_distributors_v37',
      'crm_sparkling_distributors_v36',
      'crm_sparkling_distributors_v35',
      'crm_sparkling_distributors_v34'
    ];
    for (const key of keysToCheck) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach(d => {
              if (d && d.id && !deletedSet.has(d.id) && !map.has(d.id)) {
                map.set(d.id, d);
              }
            });
          }
        }
      } catch (e) {}
    }

    state.distributors = sanitizeDistributorsData(Array.from(map.values()));
    saveDistributorsLocally();
  } catch (e) {
    console.error('Error carregant distribuïdors:', e);
    state.distributors = window.INITIAL_DISTRIBUTORS || [];
  }
}

function saveDistributorsLocally() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.distributors));
  } catch (e) {
    console.error('Error guardant distribuïdors en local:', e);
  }
}

function syncSingleDistributorToSupabase(dist) {
  if (!state.supabaseClient || !dist) return;
  try {
    const copy = { ...dist };
    delete copy.contacts;
    delete copy.interactions;
    delete copy.documents;
    state.supabaseClient.from('distributors').upsert(copy)
      .then(() => console.log('Distribuïdor sincronitzat a Supabase:', dist.id))
      .catch(err => console.warn('Error sincronitzant distribuïdor a Supabase:', err));
  } catch (e) {
    console.warn('Excepció sincronitzant a Supabase:', e);
  }
}

function syncSingleDistributorToFirebase(dist) {
  if (!state.firebaseDb || !dist || !dist.id) return;
  try {
    const copy = JSON.parse(JSON.stringify(dist));
    if (Array.isArray(copy.documents)) {
      copy.documents = copy.documents.map(doc => {
        if (doc.file_url && doc.file_url.length > 100000) {
          return { ...doc, file_url: '#' };
        }
        return doc;
      });
    }
    state.firebaseDb.collection('distributors').doc(dist.id).set(copy, { merge: true })
      .then(() => console.log('Distribuïdor sincronitzat a Firebase:', dist.id))
      .catch(err => console.warn('Error sincronitzant a Firebase:', err));
  } catch (e) {
    console.warn('Excepció sincronitzant a Firebase:', e);
  }
}

async function syncWithSupabase(silent = false) {
  if (!state.supabaseClient) {
    if (!silent) {
      openCloudModal();
      showToast('Configura primer les claus de Supabase a la pestanya Núvol', 'warning');
    }
    return;
  }

  if (!silent) showToast('Sincronitzant amb el núvol...', 'info');
  try {
    const { data, error } = await state.supabaseClient
      .from('distributors')
      .select('*')
      .order('name');

    if (error) throw error;

    if (data && data.length > 0) {
      state.distributors = data;
      saveDistributorsLocally();
      render();
      updateSyncIndicator();
      if (!silent) showToast(`Sincronitzat amb èxit (${data.length} distribuïdors al núvol)!`, 'success');
    } else {
      // Si la taula a Supabase és buida, pugem tots els distribuïdors en blocs ràpids de 50
      if (!silent) showToast(`Pujant ${state.distributors.length} distribuïdors inicials a Supabase...`, 'info');
      const batchSize = 50;
      for (let i = 0; i < state.distributors.length; i += batchSize) {
        const batch = state.distributors.slice(i, i + batchSize).map(d => {
          const copy = { ...d };
          delete copy.contacts;
          delete copy.interactions;
          delete copy.documents;
          return copy;
        });
        const { error: upsertErr } = await state.supabaseClient.from('distributors').upsert(batch);
        if (upsertErr) throw upsertErr;
      }
      if (!silent) showToast("Tots els distribuïdors s'han guardat correctament al núvol!", "success");
    }
    render();
    updateSyncIndicator();
  } catch (err) {
    console.error('Error de sincronització:', err);
    if (!silent) showToast('Error de connexió a Supabase: ' + (err.message || 'Comprova les credencials'), 'error');
  }
}

const WINERY_GENERIC_SKIP = /(^(s\.?a\.?u?\.?|s\.?l\.?u?\.?|s\.?r\.?l\.?|gmbh|ltd\.?|inc\.?|llc|pty|co\.?\s*kg)$|^vins\b|^vino|^wines?\b|^escumos|^cava\b|^champagne de|^selecci|^petits?\b|^cellers?\s+(de|familiars|independents|artesans)|^bodegas?\s+de\b|terrer|terroir|parcel|ecol[òo]gic|natural|biodin|m[èe]tode|llarga|refer[èe]ncies|projectes|^altres\b|\betc\b|\.\.\.|^i\s+altres|^de\s+petita|^producci|^viticult)/i;

function normWineryText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function wineryCoreKey(s) {
  let k = normWineryText(String(s || '').replace(/\([^)]*\)/g, ' '));
  k = k.replace(/\b(bodegas?|cellers?|champagne|domaine|cavas?|caves?|familia|vina|vinedos?|viticultors?|viticultores?|s a|s l|sa|sl|vinicola|estate|wines?|vins?)\b/g, ' ');
  k = k.replace(/\b4 kilos\b/g, '4kilos').replace(/\s+/g, ' ').trim();
  return k.length >= 4 ? k : normWineryText(s);
}

// Memòria cau per distribuïdor: evita recalcular NFD + regex milers de vegades a cada render
function getDistWineryCache(d) {
  const raw = d.related_wineries || '';
  if (d._wCacheRaw === raw && d._wCache) return d._wCache;
  const norm = normWineryText(raw);
  const parts = [];
  const cores = new Set();
  if (raw) {
    raw.split(/[,;\n]+/).forEach(part => {
      const name = part.trim().replace(/^[-•*]\s*/, '').replace(/\.$/, '').trim();
      if (!name || name.length < 3 || name.length > 44) return;
      if (WINERY_GENERIC_SKIP.test(name)) return;
      const nk = normWineryText(name);
      const ck = wineryCoreKey(name);
      if (!nk || nk.length < 3 || !ck) return;
      parts.push({ name, nk, ck });
      cores.add(ck);
    });
  }
  const cache = { norm, parts, cores };
  d._wCacheRaw = raw;
  d._wCache = cache;
  return cache;
}

function distributorMatchesWinery(dOrStr, selectedWinery) {
  const targetNorm = normWineryText(selectedWinery);
  if (!targetNorm) return true;
  const targetCore = wineryCoreKey(selectedWinery);
  if (dOrStr && typeof dOrStr === 'object') {
    const c = getDistWineryCache(dOrStr);
    if (!c.norm) return false;
    if (c.norm.includes(targetNorm)) return true;
    return !!(targetCore && targetCore.length >= 4 && c.cores.has(targetCore));
  }
  const rwNorm = normWineryText(dOrStr);
  if (!rwNorm) return false;
  if (rwNorm.includes(targetNorm)) return true;
  if (targetCore && targetCore.length >= 4) {
    const parts = String(dOrStr || '').split(/[,;\n]+/);
    for (const part of parts) {
      if (wineryCoreKey(part) === targetCore) return true;
    }
  }
  return false;
}

function getFilteredDistributors(opts = {}) {
  const q = state.searchQuery.toLowerCase().trim();

  return state.distributors.filter(d => {
    if (state.quickOnlyCasajou) {
      const isCasajou = d.is_casajou || (d.specialty_tags && d.specialty_tags.some(t => t.toLowerCase().includes('casajou')));
      if (!isCasajou) return false;
    }
    if (state.quickOnlyActive && d.status !== 'Actiu') return false;
    if (state.quickOnlyInstagram && !d.instagram) return false;
    if (state.quickOnlyPriority && d.priority !== 'Alta' && d.priority !== 'Molt alta') return false;

    if (state.filterStatus !== 'Tots' && d.status !== state.filterStatus) return false;

    // Filtre de Pestanya Internacional (si no s'ha triat cap país concret, mostra només els que no són Espanya ni EUA)
    if (state.activeTab === 'intl' && state.filterCountry === 'Tots') {
      const isSpain = (d.country || '').includes('Espanya') || (d.country || '').includes('Spain');
      const isUsa = (d.country || '').includes('Estats Units') || (d.country || '').includes('EUA') || (d.country || '').includes('USA');
      if (isSpain || isUsa) return false;
    }

    // Filtre de País
    if (state.filterCountry !== 'Tots') {
      const dCountry = (d.country || '').toLowerCase();
      const targetCountry = state.filterCountry.toLowerCase();
      if (!dCountry.includes(targetCountry) && d.country !== state.filterCountry) return false;
    }

    // Filtre de Província / Estat (Espanya o EUA)
    if (state.filterProvince && state.filterProvince !== 'Totes' && state.filterProvince !== 'Tots') {
      const prov = (d.province || '').toLowerCase();
      const reg = (d.region || '').toLowerCase();
      const city = (d.city || '').toLowerCase();
      const tags = (d.specialty_tags || []).join(' ').toLowerCase();
      const target = state.filterProvince.toLowerCase();

      const cleanTarget = target.replace(/\(.*?\)/g, '').trim();
      const codeMatch = target.match(/\(([a-z0-9]+)\)/);
      const code = codeMatch ? codeMatch[1].toLowerCase() : '';

      const matchProv = prov.includes(target) || prov.includes(cleanTarget) || (code && prov.includes(code));
      const matchReg = reg.includes(target) || reg.includes(cleanTarget) || (code && reg.includes(code));
      const matchCity = city.includes(target) || city.includes(cleanTarget) || (code && city.includes(code));
      const matchTags = tags.includes(target) || tags.includes(cleanTarget);

      if (!matchProv && !matchReg && !matchCity && !matchTags) return false;
    }

    // Filtre de Ciutat / Localitat
    if (state.filterCity && state.filterCity !== 'Totes' && state.filterCity !== 'Tots') {
      const city = (d.city || '').toLowerCase();
      const addr = (d.address || '').toLowerCase();
      const targetCity = state.filterCity.toLowerCase();
      if (!city.includes(targetCity) && !addr.includes(targetCity)) return false;
    }

    // Filtre de Regió / Comunitat
    if (state.filterRegion && state.filterRegion !== 'Totes' && state.filterRegion !== 'Tots') {
      const reg = (d.region || '').toLowerCase();
      const prov = (d.province || '').toLowerCase();
      const target = state.filterRegion.toLowerCase();
      if (!reg.includes(target) && !prov.includes(target)) return false;
    }

    // Filtre Xarxa Casajou
    if (state.activeTab === 'casajou') {
      const isCasajou = d.is_casajou || (d.specialty_tags && d.specialty_tags.some(t => t.toLowerCase().includes('casajou')));
      if (!isCasajou) return false;

      if (state.filterCasajouCategory && state.filterCasajouCategory !== 'Tots') {
        const cat = state.filterCasajouCategory.toLowerCase();
        const type = (d.distribution_type || '').toLowerCase();
        const role = (d.casajou_role || '').toLowerCase();
        const tags = (d.specialty_tags || []).join(' ').toLowerCase();
        if (cat === 'distribuidor' && !type.includes('distribuïdor') && !role.includes('distribuïdor') && !tags.includes('distribuïdor')) return false;
        if (cat === 'importador' && !type.includes('importador') && !role.includes('importador') && !tags.includes('importador')) return false;
        if (cat === 'prescriptor' && !type.includes('prescriptor') && !type.includes('sommelier') && !role.includes('sommelier') && !role.includes('prescriptor')) return false;
      }
    }

    // Filtre d'especialitat
    if (state.filterSpecialty !== 'Totes') {
      if (state.filterSpecialty === 'Amb Instagram') {
        if (!d.instagram || !String(d.instagram).trim()) return false;
      } else if (state.filterSpecialty === 'Sense Instagram') {
        if (d.instagram && String(d.instagram).trim()) return false;
      } else {
        const tags = d.specialty_tags || [];
        const hasSpecialty = tags.some(t => t.toLowerCase().includes(state.filterSpecialty.toLowerCase()));
        if (!hasSpecialty) return false;
      }
    }

    // Filtre per Celler (sense accents i unificant variants tipus Bodegas/Champagne/Celler)
    if (!opts.ignoreWinery && state.filterWinery && state.filterWinery !== 'Tots') {
      if (!distributorMatchesWinery(d, state.filterWinery)) return false;
    }

    if (!q) return true;

    const matchName = (d.name || '').toLowerCase().includes(q);
    const matchLegal = (d.legal_name || '').toLowerCase().includes(q);
    const matchCountry = (d.country || '').toLowerCase().includes(q);
    const matchCity = (d.city || '').toLowerCase().includes(q);
    const matchProvince = (d.province || '').toLowerCase().includes(q);
    const matchRegion = (d.region || '').toLowerCase().includes(q);
    const matchNotes = (d.notes || '').toLowerCase().includes(q);
    const matchWineries = (d.related_wineries || '').toLowerCase().includes(q);
    const matchFocus = (d.sparkling_focus || '').toLowerCase().includes(q);
    const matchChannels = (d.channels || '').toLowerCase().includes(q);
    const matchInstagram = (d.instagram || '').toLowerCase().includes(q);
    const matchWeb = (d.website || '').toLowerCase().includes(q);

    const matchContacts = (d.contacts || []).some(c =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.mobile || '').toLowerCase().includes(q) ||
      (c.role || '').toLowerCase().includes(q)
    );

    return matchName || matchLegal || matchCountry || matchCity || matchProvince || matchRegion || matchNotes || matchWineries || matchFocus || matchChannels || matchContacts || matchInstagram || matchWeb;
  });
}

function getUniqueCountries() {
  const map = {};
  state.distributors.forEach(d => {
    if (d.country) {
      map[d.country] = (map[d.country] || 0) + 1;
    }
  });
  return Object.keys(map).sort((a,b) => {
    if (a === 'Espanya') return -1;
    if (b === 'Espanya') return 1;
    return map[b] - map[a];
  }).map(c => ({ country: c, count: map[c] }));
}

function getStats() {
  const total = state.distributors.length;
  const active = state.distributors.filter(d => d.status === 'Actiu').length;
  const countries = new Set(state.distributors.map(d => d.country)).size;
  const withInstagram = state.distributors.filter(d => d.instagram).length;
  return { total, active, countries, withInstagram };
}

function updateDynamicTabCounts() {
  const dists = state.distributors || [];
  const isSpain = d => (d.country || '').includes('Espanya') || (d.country || '').includes('Spain');
  const isUsa = d => (d.country || '').includes('Estats Units') || (d.country || '').includes('EUA') || (d.country || '').includes('USA');
  const spain = dists.filter(isSpain);
  const usa = dists.filter(isUsa);
  const intl = dists.filter(d => !isSpain(d) && !isUsa(d));

  const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

  // Pestanyes principals
  setTxt('tab-all', `🌐 Tots (${dists.length})`);
  setTxt('tab-spain', `🇪🇸 Espanya (${spain.length})`);
  setTxt('tab-usa', `🇺🇸 Estats Units (${usa.length})`);
  setTxt('tab-intl', `🌍 Internacional (${intl.length})`);

  // Helper idèntic a getFilteredDistributors per província/regió
  const countSpainReg = (target) => {
    const t = target.toLowerCase();
    return spain.filter(d => (d.region || '').toLowerCase().includes(t) || (d.province || '').toLowerCase().includes(t)).length;
  };
  const countZone = (list, target) => {
    const t = target.toLowerCase();
    return list.filter(d =>
      (d.province || '').toLowerCase().includes(t) ||
      (d.region || '').toLowerCase().includes(t) ||
      (d.city || '').toLowerCase().includes(t) ||
      (d.specialty_tags || []).join(' ').toLowerCase().includes(t)
    ).length;
  };

  // Sub-píndoles Espanya
  setTxt('subpill-spain-all', `Tota Espanya (${spain.length})`);
  setTxt('subpill-spain-catalunya', `🍷 Catalunya (${countSpainReg('Catalunya')})`);
  setTxt('subpill-spain-barcelona', `📍 Barcelona (${countZone(spain, 'Barcelona')})`);
  setTxt('subpill-spain-penedes', `🍇 Penedès (${countZone(spain, 'Penedès')})`);
  setTxt('subpill-spain-madrid', `🏛️ Madrid (${countZone(spain, 'Madrid')})`);
  setTxt('subpill-spain-balears', `🏖️ Balears (${countZone(spain, 'Balears')})`);
  setTxt('subpill-spain-paisbasc', `⛰️ País Basc (${countSpainReg('País Basc')})`);
  setTxt('subpill-spain-andalusia', `☀️ Andalusia (${countSpainReg('Andalusia')})`);

  // Sub-píndoles EUA
  setTxt('subpill-usa-all', `Tots els EUA (${usa.length})`);
  setTxt('subpill-usa-ny', `🗽 Nova York / NY (${countZone(usa, 'Nova York')})`);
  setTxt('subpill-usa-ca', `🌴 Califòrnia / CA (${countZone(usa, 'Califòrnia')})`);
  setTxt('subpill-usa-fl', `☀️ Florida / FL (${countZone(usa, 'Florida')})`);
  setTxt('subpill-usa-il', `🏙️ Chicago / IL (${countZone(usa, 'Illinois')})`);
  setTxt('subpill-usa-tx', `🤠 Texas / TX (${countZone(usa, 'Texas')})`);
  setTxt('subpill-usa-wa', `🌲 Seattle / WA (${countZone(usa, 'Washington')})`);

  // Sub-píndoles Internacional
  const countCountry = (c) => intl.filter(d => (d.country || '').toLowerCase().includes(c.toLowerCase())).length;
  setTxt('subpill-intl-all', `Tots els Mercats (${intl.length})`);
  setTxt('subpill-intl-de', `🇩🇪 Alemanya (${countCountry('Alemanya')})`);
  setTxt('subpill-intl-nl', `🇳🇱 Països Baixos (${countCountry('Països Baixos')})`);
  setTxt('subpill-intl-uk', `🇬🇧 Regne Unit (${countCountry('Regne Unit')})`);
  setTxt('subpill-intl-ca', `🇨🇦 Canadà (${countCountry('Canadà')})`);
  setTxt('subpill-intl-dk', `🇩🇰 Dinamarca (${countCountry('Dinamarca')})`);
  setTxt('subpill-intl-jp', `🇯🇵 Japó (${countCountry('Japó')})`);
  setTxt('subpill-intl-se', `🇸🇪 Suècia (${countCountry('Suècia')})`);
  setTxt('subpill-intl-ch', `🇨🇭 Suïssa (${countCountry('Suïssa')})`);
}

function render() {
  renderStats();
  updateDynamicTabCounts();
  renderFilters();
  renderDistributorsList();
  if (state.selectedDistributor) {
    renderDetailModal();
  }
}

function renderStats() {
  const { total, active, countries, withInstagram } = getStats();
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-active').textContent = active;
  document.getElementById('stat-countries').textContent = countries;
  document.getElementById('stat-followups').textContent = withInstagram;
}

function getUniqueZones() {
  const map = {};
  state.distributors.forEach(d => {
    // Si està filtrat per país (o per defecte Espanya)
    if (state.filterCountry === 'Tots' || d.country === state.filterCountry) {
      const p = d.province || d.city;
      if (p) {
        map[p] = (map[p] || 0) + 1;
      }
    }
  });
  return Object.keys(map).sort((a,b) => map[b] - map[a]).map(k => ({ zone: k, count: map[k] }));
}

const WINERY_CATEGORIES = [
  {
    id: 'corpinnat',
    label: '🍾 Corpinnat & Escumosos Penedès',
    items: [
      "Celler Casajou", "Recaredo", "Gramona", "AT Roca", "Torelló", "Llopart",
      "Nadal", "Sabaté i Coca", "Pardas", "Mas Candí", "Júlia Bernet",
      "Huguet de Can Feixes", "Can Descregut", "Celler Kripta", "Bufadors",
      "Juvé & Camps", "Raventós i Blanc", "Cisteller", "Mas de la Basserola",
      "Viader", "Demost", "Mas Bertran", "Celler Mir", "Torné & Bel",
      "Mas Vilella", "Fèlix Massana Ràfols", "Agustí Torelló Mata",
      "Heretat Mestres", "Alta Alella", "Loxarel", "Codorníu", "Roger Goulart",
      "Maria Rigol Ordi", "Parés Baltà", "Colet", "Bertha", "Oriol Rossell",
      "Rovellats", "Valldolina", "Castell d'Age", "Albet i Noya", "Cavas Masachs",
      "Muscàndia", "Cava Guilera", "Cellers Parató", "Ramon Canals", "Naveran"
    ]
  },
  {
    id: 'champagne_vigneron',
    label: '🥂 Champagne de Vigneron',
    items: [
      "Larmandier-Bernier", "Egly-Ouriet", "André Clouet", "Pierre Péters",
      "Jacques Selosse", "Bérêche et Fils", "Laherte Frères", "Ulysse Collin",
      "Agrapart", "Chartogne-Taillet", "Geoffroy", "Vouette et Sorbée",
      "Roses de Jeanne", "Cédric Bouchard", "Jérôme Prévost", "Benoît Lahaye",
      "Étienne Calsac", "Bourgeois-Diaz", "Pierre Moncuit", "Pierre Paillard",
      "Bruno Michel", "Monmarthe", "François Secondé", "Guiborat",
      "Les Frères Mignon", "Régis Poissinet", "Georges Vesselle",
      "Jean-Noël Haton", "Jean Dumangin", "Eric Rodez", "Paul Bara",
      "Vilmart", "Savart", "Suenen", "Tarlant", "Fleury", "Drappier",
      "Valentin Leflaive", "Clandestin", "Tassin", "Dumont", "Egly Ouriet"
    ]
  },
  {
    id: 'champagne_maison',
    label: '👑 Champagne Maison',
    items: [
      "Bollinger", "Dom Pérignon", "Louis Roederer", "Pol Roger", "Krug",
      "Billecart-Salmon", "Ruinart", "Moët & Chandon", "Gosset",
      "Laurent-Perrier", "Veuve Clicquot", "Salon", "Philipponnat",
      "Taittinger", "Jacquesson", "Jacquart", "Bruno Paillard",
      "Perrier-Jouët", "Charles Heidsieck", "Piper-Heidsieck", "Deutz",
      "Ayala", "Delamotte", "Henriot", "Duval-Leroy", "Palmer", "Telmont",
      "Cattier", "Barons de Rothschild", "Pommery", "Lanson", "Nicolas Feuillatte"
    ]
  },
  {
    id: 'catalunya',
    label: '🍷 Catalunya',
    items: [
      "Enric Soler", "Álvaro Palacios", "Clos Mogador", "Anima Mundi",
      "Celler Credo", "Can Sumoi", "Partida Creus", "Terroir al Límit",
      "Cims de Porrera", "Clos Figueras", "Familia Torres", "Oriol Artigas",
      "Ferrer Bobet", "Celler de Capçanes", "Mas Doix", "Carles Andreu",
      "Tuets", "Clos i Terrasses", "Mas Martinet", "Clos Erasmus",
      "Vall Llach", "Castell d'Encús", "Perelada", "Castillo Perelada",
      "Espelt", "Mas Alta", "Mas d'en Gil", "L'Enclòs de Peralba",
      "Laureano Serres", "Jordi Llorens", "Amós Bañeres", "Finca Parera",
      "Can Suriol", "Tomàs Cusiné", "Castell del Remei", "Scala Dei",
      "Venus la Universal", "La Vinyeta", "Herència Altés", "Lafou",
      "Clos Galena", "Clos Pons", "Sangenís i Vaqué", "Celler Masroig",
      "L'Olivera", "Dasca Vives", "Carlania", "Frisach", "Soca-rel",
      "Can Ràfols dels Caus", "Jean Leon", "Acústic", "Mas Estela",
      "Terra Remota", "Costers del Priorat", "Costers del Sió",
      "Escoda Sanahuja", "Ca N'Estruc", "Mas La Mola", "Vinyes Domènech",
      "Declara", "Celler Pascona", "Mas Foraster", "Finca Viladellops",
      "Avgvstvs Forvm", "U Mes U", "Adernats", "Buil & Giné", "Altavins",
      "La Conreria d'Scala Dei", "Coca i Fitó", "Empordàlia", "Vins de Taller",
      "Arché Pagès", "Martí Fabra", "Mas Geli", "Vinya els Vilars",
      "Vila Corona", "Celler Sanromà", "Mas Gomà", "Alfredo Arribas",
      "Ca L'Apotecari", "Celler 9+", "Ficaria Vins", "Tanca Els Ulls",
      "La Gutina", "Joan Asens", "Roig Parals", "Vinícola del Priorat",
      "Domini de la Cartoixa", "Cal Batllet", "Mas Codina", "De Muller",
      "Grup Oliveda", "Heretat Montrubí", "Costador", "Vins de Foresta"
    ]
  },
  {
    id: 'espanya',
    label: '🇪🇸 Espanya',
    items: [
      "4Kilos Vinícola", "Vega Sicilia", "Envínate", "Comando G",
      "Rafael Palacios", "Cantalapiedra Viticultores", "Bodegas Cerrón",
      "Bodegas Albamar", "Bodegas Frontonio", "La Rioja Alta",
      "Bodegas Marañones", "Artífice (Borja Pérez)", "Puro Rofe", "Artadi",
      "Bimbache Vinícola", "Cota 45 (Ramiro Ibáñez)", "Marqués de Riscal",
      "Remelluri", "Muga", "Dominio de Pingus", "Artuke", "Roda",
      "Remírez de Ganuza", "Telmo Rodríguez", "Abadía Retuerta",
      "Marqués de Murrieta", "Fedellos do Couto", "Sierra Cantabria",
      "Ramón Bilbao", "Ameztoi", "López de Heredia", "Dominio del Águila",
      "Pagos de Anguix", "Pago de los Capellanes", "Emilio Moro", "Aalto",
      "Descendientes de J. Palacios", "Celler del Roure", "MacRobert & Canals",
      "José Pariente", "Pago de Carraovejas", "Matarromera", "Luis Cañas",
      "Gómez Cruzado", "Protos", "CVNE", "LAN", "Paco & Lola",
      "Forjas del Salnés", "Mauro", "César Márquez", "Olivier Rivière",
      "Suertes del Marqués", "Guímaro", "Raúl Pérez", "Nanclares y Prieto",
      "4 Monos", "Ànima Negra", "Zárate", "Equipo Navazos", "Lustau",
      "Hidalgo La Gitana", "Valdespino", "Pesquera", "Ossian", "Belondrade",
      "Mustiguillo", "Casa Castillo", "Viña Sastre", "Bodega Contador",
      "El Nido", "Ponce", "Verónica Ortega", "Viña Zorzal", "Ostatu",
      "Sierra de Toloño", "Marqués de Cáceres", "Beronia", "Izadi",
      "Amaren", "Ysios", "Enate", "Martín Códax", "Terras Gauda",
      "Pazo de Señorans", "El Grifo", "Tajinaste", "Viña Tondonia",
      "Marqués de Terán", "Finca Valpiedra", "Viña Bujanda", "Valdaya",
      "Elías Mora", "Arrocal", "Arzuaga", "Fariña", "Tomás Postigo",
      "Casa Rojo", "Finca La Emperatriz", "Viña Ijalba", "Bodegas Bilbaínas",
      "Legaris", "Balbás", "Akutain", "Eulogio Pomares", "Bodegas El Nido"
    ]
  }
].map(cat => ({
  id: cat.id,
  label: cat.label,
  entries: cat.items.map(name => ({ label: name, key: normWineryText(name), core: wineryCoreKey(name) }))
}));

// Índex ràpid per saber a quina categoria pertany cada celler (O(1) lookup)
const WINERY_CAT_CORE_MAP = new Map();
const WINERY_CAT_KEY_MAP = new Map();
WINERY_CATEGORIES.forEach((cat, catIdx) => {
  cat.entries.forEach((e, entryIdx) => {
    if (!WINERY_CAT_CORE_MAP.has(e.core)) WINERY_CAT_CORE_MAP.set(e.core, { catIdx, entryIdx });
    if (!WINERY_CAT_KEY_MAP.has(e.key)) WINERY_CAT_KEY_MAP.set(e.key, { catIdx, entryIdx });
  });
});

let _lastWineryPoolSig = '';
const WINERY_SELECT_IDS = [
  { id: 'corpinnat', elId: 'filter-winery-corpinnat', title: '🍾 Escumosos' },
  { id: 'champagne_vigneron', elId: 'filter-winery-champagne_vigneron', title: '🥂 Champagne Vigneron' },
  { id: 'champagne_maison', elId: 'filter-winery-champagne_maison', title: '👑 Champagne Maison' },
  { id: 'catalunya', elId: 'filter-winery-catalunya', title: '🍷 Catalunya' },
  { id: 'espanya', elId: 'filter-winery-espanya', title: '🇪🇸 Espanya' },
  { id: 'intl', elId: 'filter-winery-intl', title: '🌍 Internacionals' }
];

function syncWinerySelectHighlights(selectedWinery) {
  WINERY_SELECT_IDS.forEach(s => {
    const el = document.getElementById(s.elId);
    if (!el) return;
    const hasMatch = selectedWinery && selectedWinery !== 'Tots' && Array.from(el.options).some(o => o.value === selectedWinery);
    if (hasMatch) {
      el.value = selectedWinery;
      el.className = 'winery-cat-select w-full py-2 px-2.5 bg-amber-50 rounded-xl border-2 border-amber-700 shadow-2xs text-xs font-bold text-amber-950 focus:outline-none cursor-pointer truncate';
    } else {
      el.value = 'Tots';
      el.className = 'winery-cat-select w-full py-2 px-2.5 bg-white rounded-xl border border-stone-200 shadow-2xs text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-700 cursor-pointer truncate';
    }
  });
}

function handleCategoryWineryChange(catId, winery) {
  setCorpinnatSubWinery(winery);
  syncWinerySelectHighlights(winery);
}

function updateWineryFilterDropdown() {
  const firstEl = document.getElementById('filter-winery-corpinnat');
  if (!firstEl) return;

  const totalLbl = document.getElementById('subpanel-total-label');
  if (totalLbl) {
    totalLbl.textContent = `${state.distributors.length} distribuïdors i importadors`;
  }

  const wineryPool = getFilteredDistributors({ ignoreWinery: true });
  const currentWinery = state.filterWinery || 'Tots';
  const poolSig = `${wineryPool.length}|${state.distributors.length}|${state.activeTab}|${state.filterCountry}|${state.filterProvince}|${state.filterCity}|${state.filterZone}|${state.filterRegion}|${state.filterStatus}|${state.filterSpecialty}|${state.searchQuery}|${state.quickOnlyCasajou}|${state.quickOnlyActive}|${state.quickOnlyInstagram}|${state.quickOnlyPriority}|${wineryPool[0] ? wineryPool[0].id : ''}|${wineryPool.length ? wineryPool[wineryPool.length - 1].id : ''}`;

  if (poolSig === _lastWineryPoolSig && firstEl.options.length > 1) {
    syncWinerySelectHighlights(currentWinery);
    return;
  }
  _lastWineryPoolSig = poolSig;

  const catCounts = WINERY_CATEGORIES.map(cat => new Array(cat.entries.length).fill(0));
  const otherGroups = new Map();

  for (let i = 0; i < wineryPool.length; i++) {
    const d = wineryPool[i];
    const c = getDistWineryCache(d);
    if (!c.norm) continue;

    const matchedCatEntries = new Set();
    const seenOther = new Set();

    for (let k = 0; k < c.parts.length; k++) {
      const p = c.parts[k];
      let hit = WINERY_CAT_KEY_MAP.get(p.nk) || WINERY_CAT_CORE_MAP.get(p.ck);
      if (!hit) {
        for (let ci = 0; ci < WINERY_CATEGORIES.length && !hit; ci++) {
          const ents = WINERY_CATEGORIES[ci].entries;
          for (let ei = 0; ei < ents.length; ei++) {
            const e = ents[ei];
            if ((e.key.length >= 5 && p.nk.includes(e.key)) || (p.nk.length >= 6 && e.key.includes(p.nk))) {
              hit = { catIdx: ci, entryIdx: ei };
              break;
            }
          }
        }
      }

      if (hit) {
        const tag = hit.catIdx + ':' + hit.entryIdx;
        if (!matchedCatEntries.has(tag)) {
          matchedCatEntries.add(tag);
          catCounts[hit.catIdx][hit.entryIdx]++;
        }
      } else {
        if (seenOther.has(p.ck)) continue;
        seenOther.add(p.ck);
        let grp = otherGroups.get(p.ck);
        if (!grp) {
          grp = { bestLabel: p.name, count: 1, freq: new Map([[p.name, 1]]) };
          otherGroups.set(p.ck, grp);
        } else {
          grp.count++;
          const f = (grp.freq.get(p.name) || 0) + 1;
          grp.freq.set(p.name, f);
          const curBestF = grp.freq.get(grp.bestLabel) || 0;
          if (f > curBestF || (f === curBestF && p.name.length < grp.bestLabel.length)) {
            grp.bestLabel = p.name;
          }
        }
      }
    }
  }

  const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  // Omplir els 5 desplegables de categories principals
  WINERY_CATEGORIES.forEach((cat, ci) => {
    const meta = WINERY_SELECT_IDS[ci];
    const el = document.getElementById(meta.elId);
    if (!el) return;
    const items = [];
    for (let ei = 0; ei < cat.entries.length; ei++) {
      if (catCounts[ci][ei] > 0) {
        items.push({ label: cat.entries[ei].label, count: catCounts[ci][ei] });
      }
    }
    items.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ca'));
    el.innerHTML = `<option value="Tots">${meta.title} (${items.length})</option>` +
      items.map(x => `<option value="${escAttr(x.label)}">${escAttr(x.label)} (${x.count})</option>`).join('');
  });

  // Omplir el 6è desplegable (Internacionals): només cellers amb >= 2 distribuïdors (o tots si n'hi ha pocs) perquè sigui ultra lleuger!
  const intlEl = document.getElementById('filter-winery-intl');
  if (intlEl) {
    let intlItems = Array.from(otherGroups.values()).map(g => ({ label: g.bestLabel, count: g.count }));
    const multi = intlItems.filter(x => x.count >= 2);
    if (multi.length >= 10) intlItems = multi;
    intlItems.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ca'));
    intlItems = intlItems.slice(0, 120);
    intlEl.innerHTML = `<option value="Tots">🌍 Internacionals (${intlItems.length})</option>` +
      intlItems.map(x => `<option value="${escAttr(x.label)}">${escAttr(x.label)} (${x.count})</option>`).join('');
  }

  syncWinerySelectHighlights(currentWinery);
}

function renderFilters() {
  const countrySelect = document.getElementById('filter-country');
  if (countrySelect) {
    const currentCountry = state.filterCountry;
    const countryList = getUniqueCountries();
    
    countrySelect.innerHTML = `<option value="Tots">Tots els Mercats (${state.distributors.length})</option>` +
      countryList.map(item => `
        <option value="${item.country}" ${item.country === currentCountry ? 'selected' : ''}>
          ${getCountryFlag(item.country)} ${item.country} (${item.count})
        </option>
      `).join('');
  }

  // Selector de Províncies / Zones
  const zoneSelect = document.getElementById('filter-zone');
  if (zoneSelect) {
    const zones = getUniqueZones();
    const currentZone = state.filterZone;
    zoneSelect.innerHTML = `<option value="Totes">Totes les Zones / Províncies (${zones.length})</option>` +
      zones.map(z => `
        <option value="${z.zone}" ${z.zone === currentZone ? 'selected' : ''}>
          📍 ${z.zone} (${z.count})
        </option>
      `).join('');
  }
}

// ==========================================
// CONTROLADORS DE PESTANYES I FILTRES NETS
// ==========================================

function setMainTab(tab) {
  state.activeTab = tab;
  
  // 1. Estil de pestanyes principals (Segmented Navigation moderna)
  document.querySelectorAll('.category-tab').forEach(b => {
    b.className = 'category-tab px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 bg-white text-stone-700 hover:bg-stone-100 border border-stone-200';
  });
  const activeBtn = document.getElementById('tab-' + tab);
  if (activeBtn) {
    activeBtn.className = 'category-tab px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 bg-amber-900 text-white shadow-2xs border-transparent';
  }

  // 1b. Sincronitzar la barra de navegació inferior d'iPhone (iOS Tab Bar)
  ['all', 'spain', 'usa', 'intl'].forEach(t => {
    const mobBtn = document.getElementById('mobnav-' + t);
    if (mobBtn) {
      if (t === tab || (t === 'intl' && tab === 'usa')) {
        mobBtn.className = 'flex flex-col items-center justify-center gap-1 h-full text-amber-400 transition-colors active:opacity-70';
      } else {
        mobBtn.className = 'flex flex-col items-center justify-center gap-1 h-full text-stone-400 hover:text-stone-200 transition-colors active:opacity-70';
      }
    }
  });

  // 2. Mostrar només el sub-panell contextual actiu
  ['all', 'spain', 'usa', 'intl'].forEach(t => {
    const p = document.getElementById('subpanel-' + t);
    if (p) {
      if (t === tab) {
        p.classList.remove('hidden');
      } else {
        p.classList.add('hidden');
      }
    }
  });

  // 3. Adaptar l'estat dels filtres segons la pestanya
  state.filterCity = 'Totes';

  if (tab === 'all') {
    state.filterCountry = 'Tots';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Totes';
    state.filterCasajouCategory = 'Tots';
  } else if (tab === 'casajou') {
    state.filterCountry = 'Tots';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Totes';
    state.filterCasajouCategory = 'Tots';
    setCasajouSubFilter('Tots');
    return;
  } else if (tab === 'spain') {
    state.filterCountry = 'Espanya';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Totes';
    setSpainQuickFilter('Tots');
    return;
  } else if (tab === 'corpinnat') {
    state.filterCountry = 'Tots';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Corpinnat';
    setCorpinnatSubWinery('Tots');
    return;
  } else if (tab === 'usa') {
    state.filterCountry = 'Estats Units';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Totes';
    setUsaQuickFilter('Tots');
    return;
  } else if (tab === 'intl') {
    state.filterCountry = 'Tots';
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterWinery = 'Tots';
    state.filterSpecialty = 'Totes';
    setIntlQuickFilter('Tots');
    return;
  }

  render();
  updateActiveChips();
}

function setSpainSubZone(zone) {
  document.querySelectorAll('.spain-subpill').forEach(b => {
    b.className = 'spain-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });
  
  if (zone === 'Tots') {
    state.filterRegion = 'Totes';
    state.filterZone = 'Totes';
    const allBtn = document.getElementById('subpill-spain-all');
    if (allBtn) allBtn.className = 'spain-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  } else {
    const isReg = ['Catalunya', 'País Basc', 'Andalusia', 'Galícia'].indexOf(zone) !== -1;
    if (isReg) {
      state.filterRegion = zone;
      state.filterZone = 'Totes';
    } else {
      state.filterRegion = 'Totes';
      state.filterZone = zone;
    }
    const cleanId = 'subpill-spain-' + zone.toLowerCase().replace(/[^a-z0-9]/g, '');
    const activeSubBtn = document.getElementById(cleanId);
    if (activeSubBtn) activeSubBtn.className = 'spain-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  }

  const zoneSelect = document.getElementById('filter-zone');
  if (zoneSelect) zoneSelect.value = state.filterZone;

  renderDistributorsList();
  updateActiveChips();
}

function setCorpinnatSubWinery(winery) {
  state.filterWinery = winery;

  document.querySelectorAll('.corp-subpill').forEach(b => {
    b.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  if (winery === 'Tots') {
    const allBtn = document.getElementById('subpill-corp-all');
    if (allBtn) allBtn.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  } else {
    const cleanId = 'subpill-winery-' + winery.toLowerCase().replace(/[^a-z0-9]/g, '');
    const activeSubBtn = document.getElementById(cleanId);
    if (activeSubBtn) activeSubBtn.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  }

  const winerySelect = document.getElementById('filter-winery');
  if (winerySelect) winerySelect.value = winery;

  renderDistributorsList();
  updateActiveChips();
}

function toggleCorpinnatOnly() {
  document.querySelectorAll('.corp-subpill').forEach(b => {
    b.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  if (state.filterSpecialty === 'Corpinnat' && state.filterWinery === 'Tots') {
    state.filterSpecialty = 'Totes';
    const allBtn = document.getElementById('subpill-corp-all');
    if (allBtn) allBtn.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  } else {
    state.filterSpecialty = 'Corpinnat';
    state.filterWinery = 'Tots';
    const onlyBtn = document.getElementById('subpill-corp-only');
    if (onlyBtn) onlyBtn.className = 'corp-subpill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
    const winerySelect = document.getElementById('filter-winery');
    if (winerySelect) winerySelect.value = 'Tots';
  }

  renderDistributorsList();
  updateActiveChips();
}

function setUsaSubState(st) {
  state.filterZone = (st === 'Tots' ? 'Totes' : st);

  document.querySelectorAll('.usa-subpill').forEach(b => {
    b.className = 'usa-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  if (st === 'Tots') {
    const allBtn = document.getElementById('subpill-usa-all');
    if (allBtn) allBtn.className = 'usa-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  } else {
    const cleanId = 'subpill-usa-' + st.toLowerCase().replace(/[^a-z0-9]/g, '');
    const activeSubBtn = document.getElementById(cleanId);
    if (activeSubBtn) activeSubBtn.className = 'usa-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  }

  renderDistributorsList();
  updateActiveChips();
}

function setIntlSubCountry(country) {
  state.filterCountry = country;

  document.querySelectorAll('.intl-subpill').forEach(b => {
    b.className = 'intl-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  if (country === 'Tots') {
    const allBtn = document.getElementById('subpill-intl-all');
    if (allBtn) allBtn.className = 'intl-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  } else {
    var countryMap = {
      'Alemanya': 'germany', 'Països Baixos': 'nl', 'Regne Unit': 'uk',
      'Canadà': 'ca', 'Dinamarca': 'dk', 'Japó': 'jp', 'Suècia': 'se', 'Suïssa': 'ch'
    };
    var code = countryMap[country] || country.toLowerCase().replace(/[^a-z0-9]/g, '');
    var activeSubBtn = document.getElementById('subpill-intl-' + code);
    if (activeSubBtn) activeSubBtn.className = 'intl-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  }

  const countrySelect = document.getElementById('filter-country');
  if (countrySelect) countrySelect.value = country;

  renderDistributorsList();
  updateActiveChips();
}

function toggleAdvancedFilters() {
  const drawer = document.getElementById('advanced-filters-drawer');
  if (drawer) {
    drawer.classList.toggle('hidden');
  }
}

function clearSearch() {
  state.searchQuery = '';
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = '';
  const clearBtn = document.getElementById('search-clear-btn');
  if (clearBtn) clearBtn.classList.add('hidden');
  renderDistributorsList();
  updateActiveChips();
}

function toggleQuickStatus(status) {
  state.quickOnlyActive = !state.quickOnlyActive;
  const btn = document.getElementById('btn-quick-active');
  if (btn) {
    if (state.quickOnlyActive) {
      btn.className = 'px-2.5 py-1 rounded-lg bg-emerald-700 text-white border border-emerald-700 font-bold transition-all text-xs';
    } else {
      btn.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-emerald-500 hover:text-emerald-800 font-semibold text-stone-700 transition-all text-xs';
    }
  }
  renderDistributorsList();
  updateActiveChips();
}

function toggleQuickInstagram() {
  state.quickOnlyInstagram = !state.quickOnlyInstagram;
  const btn = document.getElementById('btn-quick-instagram');
  if (btn) {
    if (state.quickOnlyInstagram) {
      btn.className = 'px-2.5 py-1 rounded-lg bg-rose-700 text-white border border-rose-700 font-bold transition-all text-xs';
    } else {
      btn.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-rose-400 hover:text-rose-800 font-semibold text-stone-700 transition-all text-xs';
    }
  }
  renderDistributorsList();
  updateActiveChips();
}

function toggleQuickPriority() {
  state.quickOnlyPriority = !state.quickOnlyPriority;
  const btn = document.getElementById('btn-quick-priority');
  if (btn) {
    if (state.quickOnlyPriority) {
      btn.className = 'px-2.5 py-1 rounded-lg bg-amber-800 text-white border border-amber-800 font-bold transition-all text-xs';
    } else {
      btn.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-amber-500 hover:text-amber-900 font-semibold text-stone-700 transition-all text-xs';
    }
  }
  renderDistributorsList();
  updateActiveChips();
}

function updateActiveChips() {
  const container = document.getElementById('active-filter-chips');
  const clearBtn = document.getElementById('clear-filters-btn');
  const badgeCount = document.getElementById('active-filters-count');
  if (!container) return;

  const chips = [];
  let advCount = 0;

  if (state.searchQuery) {
    chips.push({ label: '"' + state.searchQuery + '"', action: 'clearSearch()' });
  }
  if (state.filterCountry && state.filterCountry !== 'Tots' && state.activeTab === 'intl') {
    chips.push({ label: '🌍 ' + state.filterCountry, action: 'handleIntlCountryChange("Tots")' });
  }
  if (state.filterProvince && state.filterProvince !== 'Totes' && state.filterProvince !== 'Tots') {
    const icon = state.activeTab === 'usa' ? '🗺️ ' : '📍 ';
    chips.push({ label: icon + state.filterProvince, action: 'state.filterProvince="Totes"; render(); updateActiveChips();' });
  }
  if (state.filterCity && state.filterCity !== 'Totes') {
    chips.push({ label: '🏙️ ' + state.filterCity, action: 'state.filterCity="Totes"; render(); updateActiveChips();' });
  }
  if (state.filterZone && state.filterZone !== 'Totes') {
    chips.push({ label: 'Zona: ' + state.filterZone, action: 'setSpainSubZone("Tots")' });
  }
  if (state.filterRegion && state.filterRegion !== 'Totes') {
    chips.push({ label: 'Regió: ' + state.filterRegion, action: 'setSpainSubZone("Tots")' });
  }
  if (state.filterWinery && state.filterWinery !== 'Tots') {
    chips.push({ label: 'Celler: ' + state.filterWinery, action: 'setCorpinnatSubWinery("Tots")' });
  }
  if (state.filterStatus && state.filterStatus !== 'Tots') {
    chips.push({ label: 'Estat: ' + state.filterStatus, action: 'state.filterStatus="Tots"; if(document.getElementById("filter-status")) document.getElementById("filter-status").value="Tots"; renderDistributorsList(); updateActiveChips();' });
    advCount++;
  }
  if (state.filterSpecialty && state.filterSpecialty !== 'Totes' && state.filterSpecialty !== 'Corpinnat') {
    const specLabel = state.filterSpecialty === 'Amb Instagram' ? '📸 Amb Instagram' : (state.filterSpecialty === 'Sense Instagram' ? '🚫 Sense Instagram' : ('Esp.: ' + state.filterSpecialty));
    chips.push({ label: specLabel, action: 'state.filterSpecialty="Totes"; if(document.getElementById("filter-specialty")) document.getElementById("filter-specialty").value="Totes"; renderDistributorsList(); updateActiveChips();' });
    advCount++;
  }
  if (state.quickOnlyActive) {
    chips.push({ label: '🟢 Actius', action: 'toggleQuickStatus()' });
  }
  if (state.quickOnlyInstagram) {
    chips.push({ label: '📸 Amb IG', action: 'toggleQuickInstagram()' });
  }
  if (state.quickOnlyPriority) {
    chips.push({ label: '⭐ Prioritat', action: 'toggleQuickPriority()' });
  }

  container.innerHTML = chips.map(c => `
    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold">
      ${c.label}
      <button onclick="${c.action}" class="hover:text-black font-extrabold text-xs ml-0.5">✕</button>
    </span>
  `).join('');

  if (clearBtn) {
    if (chips.length > 0 || state.activeTab !== 'all') {
      clearBtn.classList.remove('hidden');
    } else {
      clearBtn.classList.add('hidden');
    }
  }

  if (badgeCount) {
    if (advCount > 0) {
      badgeCount.textContent = advCount;
      badgeCount.classList.remove('hidden');
    } else {
      badgeCount.classList.add('hidden');
    }
  }
}

// Funció de compatibilitat anterior
function setQuickFilter(type, value) {
  if (type === 'all') setMainTab('all');
  else if (type === 'country' && value === 'Espanya') setMainTab('spain');
  else if (type === 'region') { setMainTab('spain'); setSpainSubZone(value); }
  else if (type === 'zone') { setMainTab('spain'); setSpainSubZone(value); }
  else if (type === 'us-state') { setMainTab('usa'); setUsaSubState(value); }
  else if (type === 'winery') { setMainTab('corpinnat'); setCorpinnatSubWinery(value); }
  else setMainTab('all');
}

function renderDistributorsList() {
  updateWineryFilterDropdown();
  const filtered = getFilteredDistributors();
  const container = document.getElementById('distributors-container');
  const countBadge = document.getElementById('results-count');
  if (countBadge) {
    countBadge.textContent = `${filtered.length} distribuïdors i importadors`;
  }
  updateActiveChips();

  if ((state.viewMode !== 'map' || filtered.length === 0) && typeof destroyMap === 'function') {
    destroyMap();
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl p-12 text-center border border-dashed border-stone-300">
        <div class="w-16 h-16 mx-auto mb-4 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-800">
          <i data-lucide="search-x" class="w-8 h-8"></i>
        </div>
        <h3 class="text-lg font-bold text-stone-800 mb-1">Cap distribuïdor trobat</h3>
        <p class="text-stone-500 text-sm max-w-md mx-auto mb-6">No s'han trobat resultats amb aquests filtres o terme de cerca.</p>
        <button onclick="resetFilters()" class="px-5 py-2.5 bg-stone-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all">
          Netejar cerca i filtres
        </button>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  if (window._listObserver) {
    window._listObserver.disconnect();
    window._listObserver = null;
  }

  if (state.viewMode === 'map') {
    renderMapView(filtered, container);
    return;
  }

  const PAGE_SIZE = 48;
  window._pagedFiltered = filtered;
  window._pagedRendered = Math.min(PAGE_SIZE, filtered.length);
  const initialSlice = filtered.slice(0, window._pagedRendered);

  if (state.viewMode === 'table') {
    renderTableView(initialSlice, container);
  } else if (state.viewMode === 'grid-large') {
    renderLargeGridView(initialSlice, container);
  } else {
    renderGridView(initialSlice, container);
  }

  appendLoadMoreControl(container);
}

function appendLoadMoreControl(container) {
  const existing = document.getElementById('load-more-wrap');
  if (existing) existing.remove();
  const filtered = window._pagedFiltered || [];
  const rendered = window._pagedRendered || 0;
  if (rendered >= filtered.length) return;

  const remaining = filtered.length - rendered;
  const wrap = document.createElement('div');
  wrap.id = 'load-more-wrap';
  wrap.className = 'col-span-full flex justify-center py-6';
  wrap.innerHTML = `<button type="button" onclick="loadMoreDistributors()" class="px-5 py-2.5 bg-white hover:bg-stone-100 text-stone-700 font-bold text-xs rounded-xl border border-stone-200 shadow-2xs transition-all">Mostrar-ne més (${remaining} restants)</button>`;
  container.appendChild(wrap);

  if ('IntersectionObserver' in window) {
    window._listObserver = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        loadMoreDistributors();
      }
    }, { rootMargin: '500px' });
    window._listObserver.observe(wrap);
  }
}

function loadMoreDistributors() {
  const filtered = window._pagedFiltered || [];
  const rendered = window._pagedRendered || 0;
  if (rendered >= filtered.length) return;

  const PAGE_SIZE = 48;
  const nextEnd = Math.min(rendered + PAGE_SIZE, filtered.length);
  const nextSlice = filtered.slice(rendered, nextEnd);
  window._pagedRendered = nextEnd;

  const container = document.getElementById('distributors-container');
  if (!container) return;
  const oldWrap = document.getElementById('load-more-wrap');
  if (oldWrap) oldWrap.remove();
  if (window._listObserver) {
    window._listObserver.disconnect();
    window._listObserver = null;
  }

  const tmp = document.createElement('div');
  if (state.viewMode === 'table') {
    const tbody = container.querySelector('tbody');
    if (tbody) {
      renderTableView(nextSlice, tmp);
      const newRows = tmp.querySelectorAll('tbody tr');
      newRows.forEach(tr => tbody.appendChild(tr));
    }
  } else if (state.viewMode === 'grid-large') {
    renderLargeGridView(nextSlice, tmp);
    while (tmp.firstElementChild) container.appendChild(tmp.firstElementChild);
  } else {
    renderGridView(nextSlice, tmp);
    while (tmp.firstElementChild) container.appendChild(tmp.firstElementChild);
  }

  appendLoadMoreControl(container);
}

function formatDistributorLocation(d) {
  if (!d) return '';
  const country = (d.country || '').trim();
  const city = (d.city || '').trim();
  const prov = (d.province || '').trim();

  if (country === 'Espanya') {
    if (city && prov && !city.toLowerCase().includes(prov.toLowerCase()) && !prov.toLowerCase().includes(city.toLowerCase())) {
      const cleanProv = prov.replace(/\(.*?\)/g, '').trim();
      return cleanProv ? `${city} (${cleanProv})` : city;
    }
    return city || prov || '';
  } else if (country === 'Estats Units') {
    if (city && prov && !city.toLowerCase().includes(prov.toLowerCase())) {
      const cleanProv = prov.replace(/\(.*?\)/g, '').replace(/-.*/g, '').trim();
      return cleanProv ? `${city} (${cleanProv})` : city;
    }
    return city || prov || '';
  } else {
    if (city && city !== country) {
      return city.split('/')[0].trim();
    }
    if (prov && prov !== country) {
      return prov.split('/')[0].trim();
    }
    return '';
  }
}

const DATA_REV = 90;
const DELETED_INITIAL_IDS = ['dist-479', 'dist-478', 'dist-480', 'dist-481', 'dist-482', 'dist-282', 'dist-293', 'dist-274', 'dist-311', 'dist-348', 'dist-7', 'dist-278', 'dist-124', 'dist-287', 'dist-308', 'dist-105', 'dist-113', 'dist-128', 'dist-447', 'dist-136', 'dist-137', 'dist-139', 'dist-140', 'dist-143', 'dist-147', 'dist-151', 'dist-192', 'dist-185', 'dist-61', 'dist-234', 'dist-240', 'dist-57', 'dist-244', 'dist-243', 'dist-222', 'dist-473', 'dist-262', 'dist-275', 'dist-219', 'dist-220', 'dist-309', 'dist-301', 'dist-291', 'dist-295', 'dist-284', 'dist-296'];
const USER_DELETED_KEY = 'crm_deleted_distributors_v1';

function getUserDeletedIds() {
  try {
    const raw = localStorage.getItem(USER_DELETED_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch (e) {}
  return new Set();
}

function saveUserDeletedIds(idSet) {
  try {
    localStorage.setItem(USER_DELETED_KEY, JSON.stringify(Array.from(idSet)));
  } catch (e) {}
}

function addUserDeletedId(id) {
  const s = getUserDeletedIds();
  s.add(id);
  saveUserDeletedIds(s);
}

function getAllDeletedIds() {
  const s = getUserDeletedIds();
  DELETED_INITIAL_IDS.forEach(id => s.add(id));
  return s;
}

function hasValidCoords(d) {
  if (!d || d.lat === null || d.lat === undefined || d.lng === null || d.lng === undefined) return false;
  const lat = Number(d.lat), lng = Number(d.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

// Migracions d'un sol ús per distribuïdor (camp data_rev). Les edicions de l'usuari
// posteriors a cada migració ja no es tornen a sobreescriure.
function sanitizeDistributorsData(list) {
  if (!list || !Array.isArray(list)) return [];
  const deletedSet = getAllDeletedIds();
  const toDelete = list.filter(d => d && deletedSet.has(d.id));
  if (toDelete.length > 0) {
    list = list.filter(d => !d || !deletedSet.has(d.id));
    if (state.firebaseDb) {
      toDelete.forEach(d => {
        state.firebaseDb.collection('distributors').doc(d.id).delete().catch(() => {});
      });
    }
  }
  const initialMap = new Map();
  if (window.INITIAL_DISTRIBUTORS && Array.isArray(window.INITIAL_DISTRIBUTORS)) {
    window.INITIAL_DISTRIBUTORS.forEach(init => {
      if (init && init.id) initialMap.set(init.id, init);
    });
  }

  const updatedList = [];

  list.forEach(d => {
    if (!d || !d.id) return;
    const init = initialMap.get(d.id);
    if (!init) return;
    let changed = false;
    const rev = Number(d.data_rev) || 0;

    // Rev. 44: neteja d'enllaços caiguts i ubicacions errònies (només una vegada)
    if (rev < 44) {
      ['website', 'instagram', 'city', 'province', 'region'].forEach(field => {
        if ((init[field] || '') !== (d[field] || '')) {
          d[field] = init[field] || '';
          changed = true;
        }
      });
    }

    // Rev. 45: coordenades del mapa (només si encara no en té)
    if (!hasValidCoords(d) && hasValidCoords(init)) {
      d.lat = init.lat;
      d.lng = init.lng;
      d.geo_precision = init.geo_precision || 'city';
      changed = true;
    }

    // Rev. 51: correcció d'ubicació i tipus d'Enoteca Masketa (Donostia, Restaurant & Enoteca)
    if (rev < 51 && d.id === 'dist-479') {
      ['city', 'province', 'region', 'address', 'distribution_type', 'casajou_role', 'lat', 'lng', 'geo_precision'].forEach(field => {
        if (init[field] !== undefined && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
    }

    // Rev. 54: actualitzar La Galerie Wine Shop (ex-HUGE) i web de Pata Negra House Group
    if (rev < 54 && (d.id === 'dist-337' || d.id === 'dist-342')) {
      ['name', 'legal_name', 'city', 'website', 'distribution_type', 'notes'].forEach(field => {
        if (init[field] !== undefined && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
    }

    // Rev. 56: ubicació d'Els Vignerons Wines a València ciutat
    if (rev < 56 && d.id === 'dist-472') {
      ['city', 'province', 'region', 'lat', 'lng', 'geo_precision'].forEach(field => {
        if (init[field] !== undefined && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
    }

    // Sempre omplim instagram/website buits si ja els tenim verificats a INITIAL_DISTRIBUTORS (mai sobreescriu edicions de l'usuari)
    if ((!d.instagram || !String(d.instagram).trim()) && init.instagram) {
      d.instagram = init.instagram;
      changed = true;
    }
    if ((!d.website || !String(d.website).trim()) && init.website) {
      d.website = init.website;
      changed = true;
    }

    // Rev. 66: correccions d'ubicació/web (Altervinos Sitges, Raimsa Terrassa, DEO Galícia/Astúries, Can Dani web)
    if (rev < 66 && ['dist-99', 'dist-104', 'dist-158', 'dist-414', 'dist-415'].includes(d.id)) {
      ['website', 'instagram', 'city', 'province', 'region', 'lat', 'lng', 'geo_precision'].forEach(field => {
        if (init[field] !== undefined && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
    }

    // Rev. 68: actualitzar A la Volé, Distribuciones Arranz i Distribuciones Navarro (Madrid)
    if (rev < 68 && ['dist-193', 'dist-157', 'dist-155'].includes(d.id)) {
      ['website', 'instagram', 'address'].forEach(field => {
        if (init[field] && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
      if ((!d.contacts || d.contacts.length === 0) && init.contacts && init.contacts.length > 0) {
        d.contacts = init.contacts;
        changed = true;
      }
    }

    // Rev. 74: enriquir distribuïdors del dossier (cellers a cartera, contactes i ubicació The Spanish Acquisition)
    if (rev < 74) {
      if (["dist-463", "dist-46", "dist-58", "dist-231", "dist-91", "dist-170", "dist-184", "dist-444", "dist-83", "dist-183", "dist-75", "dist-25", "dist-300", "dist-459", "dist-35", "dist-13", "dist-360", "dist-413", "dist-364", "dist-96", "dist-18", "dist-26", "dist-276", "dist-12", "dist-10", "dist-11", "dist-23", "dist-398", "dist-297", "dist-52", "dist-363", "dist-290", "dist-56", "dist-361", "dist-267", "dist-24"].includes(d.id) && init.related_wineries && init.related_wineries !== d.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
      if (init.contacts && init.contacts.length > 0) {
        if (!d.contacts || d.contacts.length === 0) {
          d.contacts = JSON.parse(JSON.stringify(init.contacts));
          changed = true;
        } else {
          const c0 = d.contacts[0];
          const ic0 = init.contacts[0];
          if (ic0.email && (!c0.email || !String(c0.email).trim())) { c0.email = ic0.email; changed = true; }
          if (ic0.phone && (!c0.phone || !String(c0.phone).trim())) { c0.phone = ic0.phone; changed = true; }
        }
      }
      if (d.id === 'dist-463') {
        ['country', 'city', 'province', 'region', 'lat', 'lng', 'geo_precision'].forEach(field => {
          if (init[field] !== undefined && d[field] !== init[field]) {
            d[field] = init[field];
            changed = true;
          }
        });
      }
    }

    // Rev. 79: corregir cartera real d'Alma Vinos Únicos verificada a almavinosunicos.com
    if (rev < 79 && d.id === 'dist-91') {
      ['related_wineries', 'sparkling_focus'].forEach(field => {
        if (init[field] !== undefined && d[field] !== init[field]) {
          d[field] = init[field];
          changed = true;
        }
      });
    }

    // Rev. 81: treure Celler Casajou de Tinc Set (dist-31) i Viños Vivos (dist-178)
    if (rev < 81 && (d.id === 'dist-31' || d.id === 'dist-178')) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 82: carteres reals verificades dels 35 distribuïdors de Barcelona
    if (rev < 82 && ["dist-96", "dist-97", "dist-98", "dist-99", "dist-100", "dist-101", "dist-102", "dist-103", "dist-104", "dist-105", "dist-106", "dist-107", "dist-108", "dist-109", "dist-110", "dist-111", "dist-112", "dist-113", "dist-114", "dist-115", "dist-116", "dist-117", "dist-118", "dist-119", "dist-120", "dist-121", "dist-122", "dist-123", "dist-125", "dist-126", "dist-127", "dist-128", "dist-129", "dist-158", "dist-414"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 83: carteres reals verificades dels 25 distribuïdors de la resta de Catalunya
    if (rev < 83 && ["dist-130", "dist-131", "dist-132", "dist-133", "dist-134", "dist-135", "dist-136", "dist-137", "dist-138", "dist-139", "dist-140", "dist-141", "dist-142", "dist-143", "dist-144", "dist-145", "dist-146", "dist-147", "dist-148", "dist-149", "dist-150", "dist-151", "dist-152", "dist-206", "dist-465"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 84: carteres reals verificades dels 126 distribuïdors de la resta d'Espanya
    if (rev < 84 && ["dist-59", "dist-60", "dist-61", "dist-62", "dist-63", "dist-64", "dist-65", "dist-66", "dist-67", "dist-68", "dist-69", "dist-70", "dist-71", "dist-72", "dist-73", "dist-74", "dist-75", "dist-76", "dist-77", "dist-78", "dist-79", "dist-80", "dist-81", "dist-82", "dist-83", "dist-84", "dist-85", "dist-86", "dist-87", "dist-88", "dist-89", "dist-90", "dist-92", "dist-93", "dist-94", "dist-95", "dist-153", "dist-154", "dist-155", "dist-156", "dist-157", "dist-159", "dist-160", "dist-161", "dist-162", "dist-163", "dist-164", "dist-165", "dist-166", "dist-167", "dist-168", "dist-169", "dist-170", "dist-171", "dist-172", "dist-173", "dist-174", "dist-175", "dist-176", "dist-177", "dist-178", "dist-179", "dist-180", "dist-181", "dist-182", "dist-183", "dist-184", "dist-185", "dist-186", "dist-187", "dist-188", "dist-189", "dist-190", "dist-191", "dist-192", "dist-193", "dist-194", "dist-195", "dist-196", "dist-197", "dist-198", "dist-199", "dist-200", "dist-201", "dist-202", "dist-203", "dist-204", "dist-205", "dist-411", "dist-412", "dist-413", "dist-415", "dist-428", "dist-429", "dist-430", "dist-431", "dist-432", "dist-433", "dist-434", "dist-435", "dist-436", "dist-437", "dist-438", "dist-440", "dist-441", "dist-442", "dist-443", "dist-444", "dist-445", "dist-446", "dist-448", "dist-449", "dist-450", "dist-451", "dist-452", "dist-453", "dist-454", "dist-455", "dist-456", "dist-457", "dist-458", "dist-466", "dist-467", "dist-470", "dist-472", "dist-474"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 85: carteres reals verificades dels 118 distribuïdors d'Europa
    if (rev < 85 && ["dist-1", "dist-2", "dist-3", "dist-4", "dist-5", "dist-6", "dist-8", "dist-9", "dist-23", "dist-24", "dist-25", "dist-26", "dist-27", "dist-28", "dist-29", "dist-30", "dist-31", "dist-32", "dist-33", "dist-34", "dist-35", "dist-36", "dist-37", "dist-38", "dist-39", "dist-40", "dist-41", "dist-42", "dist-43", "dist-44", "dist-45", "dist-52", "dist-53", "dist-54", "dist-55", "dist-56", "dist-57", "dist-58", "dist-207", "dist-208", "dist-209", "dist-210", "dist-211", "dist-215", "dist-216", "dist-218", "dist-219", "dist-220", "dist-221", "dist-222", "dist-225", "dist-226", "dist-229", "dist-230", "dist-231", "dist-233", "dist-234", "dist-235", "dist-236", "dist-237", "dist-238", "dist-239", "dist-240", "dist-241", "dist-242", "dist-243", "dist-244", "dist-245", "dist-246", "dist-247", "dist-248", "dist-249", "dist-250", "dist-251", "dist-252", "dist-253", "dist-254", "dist-255", "dist-256", "dist-257", "dist-258", "dist-259", "dist-260", "dist-261", "dist-262", "dist-263", "dist-264", "dist-265", "dist-266", "dist-267", "dist-268", "dist-269", "dist-270", "dist-271", "dist-272", "dist-273", "dist-275", "dist-276", "dist-277", "dist-279", "dist-280", "dist-324", "dist-325", "dist-326", "dist-327", "dist-328", "dist-329", "dist-330", "dist-331", "dist-332", "dist-333", "dist-460", "dist-461", "dist-462", "dist-471", "dist-473", "dist-475", "dist-476"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 86: carteres reals verificades dels 148 distribuïdors d'EUA i resta del món
    if (rev < 86 && ["dist-10", "dist-11", "dist-12", "dist-13", "dist-14", "dist-15", "dist-16", "dist-17", "dist-18", "dist-19", "dist-20", "dist-21", "dist-22", "dist-46", "dist-47", "dist-48", "dist-49", "dist-50", "dist-51", "dist-212", "dist-213", "dist-214", "dist-217", "dist-223", "dist-224", "dist-227", "dist-228", "dist-232", "dist-281", "dist-283", "dist-284", "dist-285", "dist-286", "dist-288", "dist-289", "dist-290", "dist-291", "dist-292", "dist-294", "dist-295", "dist-296", "dist-297", "dist-298", "dist-299", "dist-300", "dist-301", "dist-302", "dist-303", "dist-304", "dist-305", "dist-306", "dist-307", "dist-309", "dist-310", "dist-312", "dist-313", "dist-314", "dist-315", "dist-316", "dist-317", "dist-318", "dist-319", "dist-320", "dist-321", "dist-322", "dist-323", "dist-334", "dist-335", "dist-336", "dist-337", "dist-338", "dist-339", "dist-340", "dist-341", "dist-342", "dist-343", "dist-344", "dist-345", "dist-346", "dist-347", "dist-349", "dist-350", "dist-351", "dist-352", "dist-353", "dist-354", "dist-355", "dist-356", "dist-357", "dist-358", "dist-359", "dist-360", "dist-361", "dist-362", "dist-363", "dist-364", "dist-365", "dist-366", "dist-367", "dist-368", "dist-369", "dist-370", "dist-371", "dist-372", "dist-373", "dist-374", "dist-375", "dist-376", "dist-377", "dist-378", "dist-379", "dist-380", "dist-381", "dist-382", "dist-383", "dist-384", "dist-385", "dist-386", "dist-387", "dist-388", "dist-389", "dist-390", "dist-391", "dist-392", "dist-393", "dist-394", "dist-395", "dist-396", "dist-397", "dist-398", "dist-399", "dist-400", "dist-401", "dist-402", "dist-403", "dist-404", "dist-405", "dist-406", "dist-407", "dist-408", "dist-409", "dist-410", "dist-459", "dist-463", "dist-464", "dist-469", "dist-477", "dist-stelle-wine-co"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
    }

    // Rev. 90: enriquir distribuïdors existents amb nous cellers dels 16 cellers buscats
    if (rev < 90 && ["dist-54", "dist-3", "dist-97", "dist-162", "dist-72", "dist-172", "dist-12", "dist-502", "dist-505", "dist-25", "dist-490", "dist-200", "dist-323", "dist-285", "dist-359", "dist-20", "dist-290", "dist-360", "dist-13", "dist-96", "dist-511", "dist-437", "dist-109", "dist-236", "dist-46", "dist-520", "dist-510", "dist-491", "dist-463", "dist-374", "dist-stelle-wine-co", "dist-52", "dist-10", "dist-48", "dist-315", "dist-517", "dist-472", "dist-528"].includes(d.id)) {
      if (init.related_wineries !== undefined && d.related_wineries !== init.related_wineries) {
        d.related_wineries = init.related_wineries;
        changed = true;
      }
      if (init.contacts && init.contacts.length > 0 && (!d.contacts || d.contacts.length === 0)) {
        d.contacts = JSON.parse(JSON.stringify(init.contacts));
        changed = true;
      }
    }

    if (rev < DATA_REV) {
      d.data_rev = DATA_REV;
      changed = true;
    }

    if (changed) updatedList.push(d);
  });

  // Afegir automàticament qualsevol nou distribuïdor de INITIAL_DISTRIBUTORS que encara no existeixi ni estigui esborrat
  const existingIds = new Set(list.map(d => d && d.id).filter(Boolean));
  initialMap.forEach((init, id) => {
    if (!existingIds.has(id) && !deletedSet.has(id)) {
      const clone = JSON.parse(JSON.stringify(init));
      clone.data_rev = DATA_REV;
      list.push(clone);
      existingIds.add(id);
      updatedList.push(clone);
    }
  });

  if (updatedList.length > 0) {
    console.log(`Migrats ${updatedList.length} distribuïdors (enllaços, ubicacions i coordenades).`);
    if (state.firebaseDb) uploadDistributorsToFirebase(updatedList);
  }

  return list;
}

function renderGridView(distributors, container) {
  container.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5';
  container.innerHTML = distributors.map(d => {
    const primaryContact = (d.contacts || []).find(c => c.is_primary) || (d.contacts || [])[0] || null;
    const phoneNum = (primaryContact && (primaryContact.mobile || primaryContact.phone)) || d.phone || '';
    const emailAddr = (primaryContact && primaryContact.email) || d.email || '';
    const docsCount = (d.documents || []).length;
    
    // Status colors
    let statusClass = 'bg-stone-100 text-stone-700 border-stone-200';
    if (d.status === 'Actiu') statusClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (d.status === 'En negociació') statusClass = 'bg-sky-50 text-sky-800 border-sky-200';
    if (d.status === 'Potencial') statusClass = 'bg-amber-50 text-amber-900 border-amber-200';
    if (d.status === 'Inactiu') statusClass = 'bg-rose-50 text-rose-800 border-rose-200';

    // Priority badge & Casajou badge
    let priorityBadge = '';
    if (d.is_casajou) {
      priorityBadge = '<span class="text-[10px] bg-gradient-to-r from-amber-100 to-rose-100 text-amber-950 font-black px-2 py-0.5 rounded-full border border-amber-300 flex items-center gap-1 shadow-2xs">🍇 Xarxa Casajou</span>';
    } else if (d.priority === 'Molt alta') {
      priorityBadge = '<span class="text-[10px] bg-rose-100 text-rose-800 font-extrabold px-2 py-0.5 rounded-full border border-rose-200">⭐ Prioritat Màxima</span>';
    } else if (d.priority === 'Alta') {
      priorityBadge = '<span class="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded-full border border-amber-200">Prioritat Alta</span>';
    }

    return `
      <div onclick="openDetailModal('${d.id}')" 
           class="bg-white rounded-3xl border border-stone-200/90 shadow-xs hover:shadow-md hover:border-amber-900/30 transition-all cursor-pointer p-5 flex flex-col justify-between group relative overflow-hidden">
        
        <div class="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-700 via-rose-900 to-amber-950 opacity-80 group-hover:opacity-100"></div>

        <div>
          <!-- Capçalera targeta -->
          <div class="flex items-start justify-between gap-2 mb-2 pt-1">
            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1 text-xs font-bold text-stone-500 mb-1">
                <span class="flex items-center gap-1">${getCountryFlag(d.country)} ${d.country}</span>
                ${formatDistributorLocation(d) ? `<span class="bg-amber-100/80 text-amber-950 px-2 py-0.5 rounded-md text-[11px] font-extrabold flex items-center gap-1">📍 ${formatDistributorLocation(d)}</span>` : ''}
              </div>
              <h3 class="text-base font-black text-stone-900 group-hover:text-amber-900 transition-colors line-clamp-1">
                ${d.name}
              </h3>
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusClass}">
                ${d.status}
              </span>
              ${priorityBadge}
            </div>
          </div>

          <!-- Banner Xarxa Casajou si escau -->
          ${d.casajou_role ? `
            <div class="mb-2 bg-gradient-to-r from-amber-50 to-rose-50 border border-amber-200/90 rounded-xl p-2 text-xs text-amber-950 flex items-center justify-between">
              <span class="font-black text-amber-900 flex items-center gap-1.5"><i data-lucide="sparkles" class="w-3.5 h-3.5 text-amber-700"></i> ${d.casajou_role}</span>
              ${d.instagram ? `<a href="${d.instagram}" target="_blank" onclick="event.stopPropagation()" class="text-rose-700 font-extrabold hover:underline flex items-center gap-1 text-[11px]"><i data-lucide="instagram" class="w-3 h-3"></i> Instagram</a>` : ''}
            </div>
          ` : ''}

          <!-- Cellers relacionats o Especialitat -->
          ${d.related_wineries ? `
            <div class="mb-2.5 bg-rose-50/70 border border-rose-100 rounded-xl p-2 text-xs text-rose-950">
              <span class="font-bold text-rose-900">🍷 Cellers a cartera:</span> 
              <span class="font-medium text-stone-800 line-clamp-1">${d.related_wineries}</span>
            </div>
          ` : (d.sparkling_focus ? `
            <div class="mb-2.5 bg-amber-50/70 border border-amber-100 rounded-xl p-2 text-xs text-amber-950">
              <span class="font-bold text-amber-900">🍾 Focus:</span> 
              <span class="font-medium text-stone-800 line-clamp-1">${d.sparkling_focus}</span>
            </div>
          ` : '')}

          <!-- Specialty tags -->
          ${(d.specialty_tags && d.specialty_tags.length > 0) ? `
            <div class="flex flex-wrap gap-1 mb-3">
              ${d.specialty_tags.slice(0, 3).map(t => `
                <span class="text-[10px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                  ${t}
                </span>
              `).join('')}
              ${d.specialty_tags.length > 3 ? `<span class="text-[10px] text-stone-400 font-bold">+${d.specialty_tags.length - 3}</span>` : ''}
            </div>
          ` : ''}

          <!-- Dades de Distribució i Canals -->
          <div class="flex items-center justify-between gap-2 py-1.5 px-2.5 bg-stone-50/80 rounded-xl border border-stone-100 text-xs mb-3">
            <span class="font-bold text-stone-700 truncate">${d.distribution_type ? d.distribution_type.split(' ')[0] : 'Distribuïdor'}</span>
            <span class="text-[11px] font-semibold text-stone-500 truncate">${d.channels ? d.channels.split(',')[0] : 'HORECA'}</span>
          </div>
        </div>

        <!-- Botons d'acció directa: Instagram, Web, Borrar i Editar -->
        <div class="pt-2 flex items-center justify-between gap-1 text-xs" onclick="event.stopPropagation()">
          <div class="flex items-center gap-1.5 sm:gap-2">
            ${d.instagram ? `
              <a href="${d.instagram}" target="_blank" 
                 title="Veure perfil d'Instagram" 
                 class="w-9.5 h-9.5 sm:w-8 sm:h-8 bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 hover:opacity-90 active:opacity-75 text-white rounded-xl flex items-center justify-center transition-all shadow-2xs active:scale-95">
                <i data-lucide="instagram" class="w-4.5 h-4.5 sm:w-4 sm:h-4"></i>
              </a>
            ` : ''}

            ${d.website ? `
              <a href="${d.website}" target="_blank" 
                 title="Visitar pàgina web" 
                 class="w-9.5 h-9.5 sm:w-8 sm:h-8 bg-stone-100 hover:bg-stone-200 active:bg-stone-300 text-stone-700 rounded-xl flex items-center justify-center transition-colors shadow-2xs active:scale-95">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
              </a>
            ` : ''}
          </div>

          <div class="flex items-center gap-1.5">
            <button type="button" onclick="deleteDistributor('${d.id}')" class="w-8.5 h-8.5 sm:w-7.5 sm:h-7.5 p-1.5 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 text-rose-700 rounded-xl transition-all flex items-center justify-center border border-rose-200/80 active:scale-95" title="Eliminar distribuïdor">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
            </button>
            <button type="button" onclick="openEditDistributorModal('${d.id}')" class="px-2.5 py-2 sm:px-2.5 sm:py-1.5 bg-stone-100 hover:bg-stone-200 active:bg-stone-300 text-stone-700 font-bold rounded-xl transition-all flex items-center gap-1 text-xs sm:text-[11px] active:scale-95" title="Editar distribuïdor">
              <svg class="w-3.5 h-3.5 text-stone-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              <span>Editar</span>
            </button>
          </div>
        </div>

      </div>
    `;
  }).join('');
}

function renderTableView(distributors, container) {
  container.className = 'w-full overflow-x-auto bg-white rounded-3xl border border-stone-200 shadow-xs';
  container.innerHTML = `
    <table class="w-full text-left border-collapse text-xs sm:text-sm">
      <thead>
        <tr class="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold text-xs uppercase tracking-wider">
          <th class="py-3.5 px-4">Distribuïdor / Empresa</th>
          <th class="py-3.5 px-4">País / Àmbit</th>
          <th class="py-3.5 px-4">Estat & Prioritat</th>
          <th class="py-3.5 px-4">Cellers a Cartera / Focus</th>
          <th class="py-3.5 px-4 text-right">Accions</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-stone-100">
        ${distributors.map(d => {
          const c = (d.contacts || []).find(c => c.is_primary) || (d.contacts || [])[0] || {};
          const phone = c.mobile || c.phone || d.phone || '';
          return `
            <tr onclick="openDetailModal('${d.id}')" class="hover:bg-amber-50/40 cursor-pointer transition-colors">
              <td class="py-3 px-4 font-bold text-stone-900">
                <div class="flex items-center gap-1.5">
                  <span>${d.name}</span>
                  ${d.instagram ? `<a href="${d.instagram}" target="_blank" onclick="event.stopPropagation()" class="text-rose-600 hover:text-rose-800"><i data-lucide="instagram" class="w-3.5 h-3.5"></i></a>` : ''}
                </div>
                <div class="text-[11px] font-normal text-stone-500">${d.distribution_type || ''}</div>
              </td>
              <td class="py-3 px-4">
                <div class="flex items-center gap-1 font-semibold text-stone-800">
                  <span>${getCountryFlag(d.country)}</span>
                  <span>${d.country}</span>
                </div>
                <div class="text-[11px] text-stone-400">${formatDistributorLocation(d) || '-'}</div>
              </td>
              <td class="py-3 px-4">
                <div class="flex flex-col gap-1 items-start">
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    d.status === 'Actiu' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                    d.status === 'En negociació' ? 'bg-sky-50 text-sky-800 border-sky-200' :
                    d.status === 'Potencial' ? 'bg-amber-50 text-amber-900 border-amber-200' : 'bg-stone-100 text-stone-700 border-stone-200'
                  }">
                    ${d.status}
                  </span>
                  ${d.priority === 'Molt alta' ? '<span class="text-[9px] text-rose-700 font-extrabold">⭐ Prioritat Màxima</span>' : ''}
                  ${(typeof getUnreadRadarCountForDistributor === 'function' && getUnreadRadarCountForDistributor(d.id) > 0) ? `
                    <button type="button" onclick="event.stopPropagation(); openRadarForDistributor('${d.id}')"
                      class="mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[10px] font-extrabold transition-colors"
                      title="Veure novetats d'aquest distribuïdor al Radar">
                      <span>📡</span>
                      <span>${getUnreadRadarCountForDistributor(d.id) > 1 ? getUnreadRadarCountForDistributor(d.id) + ' Novetats' : 'Novetat'}</span>
                    </button>
                  ` : ''}
                </div>
              </td>
              <td class="py-3 px-4 max-w-xs">
                ${d.related_wineries ? `<div class="font-medium text-stone-800 truncate text-xs"><span class="font-bold text-rose-900">🍷</span> ${d.related_wineries}</div>` : ''}
                ${d.sparkling_focus ? `<div class="text-stone-500 truncate text-[11px]">${d.sparkling_focus}</div>` : ''}
              </td>
              <td class="py-3 px-4 text-right">
                <div class="flex items-center justify-end gap-1.5" onclick="event.stopPropagation()">
                  <button type="button" onclick="deleteDistributor('${d.id}')" class="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-lg transition-all flex items-center justify-center" title="Eliminar distribuïdor">
                    <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
                  </button>
                  <button type="button" onclick="openEditDistributorModal('${d.id}')" class="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-lg text-xs transition-all flex items-center gap-1" title="Editar distribuïdor">
                    <svg class="w-3 h-3 text-stone-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    <span>Editar</span>
                  </button>
                </div>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

function openDetailModal(id) {
  const dist = state.distributors.find(d => d.id === id);
  if (!dist) return;
  state.selectedDistributor = dist;
  state.activeDetailTab = 'fitxa';
  renderDetailModal();
  document.getElementById('detail-modal').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  if (window.lucide) lucide.createIcons();
}

function closeDetailModal() {
  state.selectedDistributor = null;
  document.getElementById('detail-modal').classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function switchDetailTab(tab) {
  state.activeDetailTab = tab;
  renderDetailModal();
  if (window.lucide) lucide.createIcons();
}

function renderDetailModal() {
  const d = state.selectedDistributor;
  if (!d) return;

  document.getElementById('modal-dist-name').textContent = d.name;
  document.getElementById('modal-dist-flag').textContent = getCountryFlag(d.country);
  const locStr = formatDistributorLocation(d);
  document.getElementById('modal-dist-country').textContent = locStr ? `${d.country} • ${locStr}` : d.country;
  
  const statusEl = document.getElementById('modal-dist-status');
  statusEl.textContent = d.status;
  statusEl.className = `text-xs font-bold px-3 py-1 rounded-full border ${
    d.status === 'Actiu' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
    d.status === 'En negociació' ? 'bg-sky-50 text-sky-800 border-sky-200' :
    d.status === 'Potencial' ? 'bg-amber-50 text-amber-900 border-amber-200' : 'bg-stone-100 text-stone-700 border-stone-200'
  }`;

  ['fitxa', 'contactes', 'seguiment', 'documents'].forEach(tab => {
    const btn = document.getElementById(`tab-btn-${tab}`);
    if (tab === state.activeDetailTab) {
      btn.className = 'py-3 px-4 text-xs md:text-sm font-bold border-b-2 border-amber-800 text-amber-900 flex items-center gap-2';
    } else {
      btn.className = 'py-3 px-4 text-xs md:text-sm font-semibold text-stone-500 hover:text-stone-800 border-b-2 border-transparent flex items-center gap-2';
    }
  });

  const content = document.getElementById('modal-tab-content');

  if (state.activeDetailTab === 'fitxa') {
    const primaryContact = (d.contacts || []).find(c => c.is_primary) || (d.contacts || [])[0] || null;
    const phoneNum = (primaryContact && (primaryContact.mobile || primaryContact.phone)) || d.phone || '';
    const emailAddr = (primaryContact && primaryContact.email) || d.email || '';
    
    // Parse wineries into badges
    const rawWineries = (d.related_wineries || '').split(/[,;]+/).map(w => w.trim()).filter(Boolean);
    const CORPINNAT_CELLERS = ['Gramona', 'Recaredo', 'Llopart', 'Nadal', 'Torelló', 'Sabaté i Coca', 'Huguet de Can Feixes', 'Can Feixes', 'Júlia Bernet', 'Mas Candí', 'Can Descregut', 'Pardas', 'Bufadors', 'Cisteller', 'Viader', 'Mas de la Basserola', 'Celler Kripta', 'Demost', 'Mas Bertran', 'AT Roca', 'Celler Mir', 'Torné & Bel', 'Juvé & Camps', 'Mas Vilella', 'Fèlix Massana Ràfols', 'Celler Casajou', 'Casajou'];
    
    // Clean domain & handle names for preview
    let webHost = '';
    try {
      if (d.website) {
        webHost = new URL(d.website).hostname.replace('www.', '');
      }
    } catch(e) { webHost = d.website; }
    
    let igHandle = '';
    if (d.instagram) {
      igHandle = d.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
      if (igHandle && !igHandle.startsWith('@')) igHandle = '@' + igHandle;
    }

    content.innerHTML = `
      <div class="space-y-5">
        
        <!-- Enllaços ràpids i canals directes (Web, Instagram, Contacte directe) -->
        <div class="bg-gradient-to-br from-stone-50 to-stone-100/90 p-4 rounded-3xl border border-stone-200/90 shadow-2xs">
          <div class="flex items-center justify-between gap-2 mb-3">
            <span class="text-xs font-black uppercase text-stone-500 tracking-wider flex items-center gap-1.5">
              <i data-lucide="link-2" class="w-4 h-4 text-amber-800"></i> Canals Directes & Xarxes
            </span>
            ${d.is_casajou ? `
              <span class="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-100 to-rose-100 text-amber-950 border border-amber-300 shadow-2xs flex items-center gap-1">
                🍇 Xarxa Casajou
              </span>
            ` : (d.priority ? `
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                Nivell: ${d.priority}
              </span>
            ` : '')}
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <!-- Botó Lloc Web -->
            ${d.website ? `
              <a href="${d.website}" target="_blank" 
                 class="px-3.5 py-2 bg-white hover:bg-stone-50 text-stone-900 font-bold text-xs rounded-xl border border-stone-300 flex items-center gap-2 shadow-2xs transition-all active:scale-95 group">
                <i data-lucide="globe" class="w-4 h-4 text-stone-500 group-hover:text-amber-800 transition-colors"></i>
                <span class="truncate max-w-[200px]">${webHost || 'Lloc Web'}</span>
                <i data-lucide="external-link" class="w-3 h-3 text-stone-400"></i>
              </a>
            ` : `
              <a href="https://www.google.com/search?q=${encodeURIComponent(d.name + ' ' + d.country + ' vino distribuidor')}" target="_blank" 
                 class="px-3 py-2 bg-white hover:bg-stone-50 text-stone-500 font-semibold text-xs rounded-xl border border-dashed border-stone-300 flex items-center gap-1.5 transition-all">
                <i data-lucide="search" class="w-3.5 h-3.5 text-stone-400"></i> Cercar web a Google
              </a>
            `}

            <!-- Botó Instagram -->
            ${d.instagram ? `
              <a href="${d.instagram}" target="_blank" 
                 class="px-3.5 py-2 bg-gradient-to-r from-amber-600 via-rose-600 to-purple-600 hover:opacity-95 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs transition-all active:scale-95">
                <i data-lucide="instagram" class="w-4 h-4"></i>
                <span>${igHandle || 'Instagram'}</span>
                <i data-lucide="external-link" class="w-3 h-3 text-white/80"></i>
              </a>
            ` : `
              <a href="https://www.instagram.com/explore/tags/${encodeURIComponent(d.name.toLowerCase().replace(/[^a-z0-9]/g, ''))}/" target="_blank" 
                 class="px-3 py-2 bg-white hover:bg-rose-50 text-stone-500 hover:text-rose-700 font-semibold text-xs rounded-xl border border-dashed border-stone-300 flex items-center gap-1.5 transition-all">
                <i data-lucide="instagram" class="w-3.5 h-3.5 text-stone-400"></i> Cercar a Instagram
              </a>
            `}

            <!-- Botó trucar si hi ha telèfon -->
            ${phoneNum ? `
              <a href="tel:${phoneNum}" 
                 class="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-2xs transition-all active:scale-95">
                <i data-lucide="phone" class="w-3.5 h-3.5"></i> Trucar
              </a>
            ` : ''}

            <!-- Botó Email -->
            ${emailAddr ? `
              <a href="mailto:${emailAddr}" 
                 class="px-3 py-2 bg-stone-900 hover:bg-black text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-2xs transition-all active:scale-95">
                <i data-lucide="mail" class="w-3.5 h-3.5 text-amber-300"></i> Email
              </a>
            ` : ''}
          </div>
        </div>

        <!-- BLOC 1: CELLERS QUE PORTEN (CARTERA REPRESENTADA) -->
        <div class="bg-rose-50/60 border border-rose-200/90 rounded-3xl p-5 shadow-2xs">
          <div class="flex items-center justify-between gap-2 mb-3">
            <h4 class="text-xs font-black uppercase text-rose-950 tracking-wider flex items-center gap-2">
              <i data-lucide="wine" class="w-4 h-4 text-rose-800"></i> 
              <span>Cellers que Porten / Cartera Representada (${rawWineries.length})</span>
            </h4>
            <span class="text-[11px] font-bold text-rose-800 bg-rose-100/80 px-2 py-0.5 rounded-full">Portfoli</span>
          </div>

          ${rawWineries.length > 0 ? `
            <div class="flex flex-wrap gap-2 pt-1">
              ${rawWineries.map(w => {
                const isCasajou = w.toLowerCase().includes('casajou');
                const isCorp = CORPINNAT_CELLERS.some(c => w.toLowerCase().includes(c.toLowerCase()));
                if (isCasajou) {
                  return `
                    <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-100 via-rose-100 to-amber-100 text-amber-950 border border-amber-300 shadow-2xs">
                      <span class="text-sm">🍇</span> ${w}
                      <span class="text-[9px] bg-amber-900 text-amber-200 px-1.5 py-0.2 rounded-md font-extrabold uppercase">Casajou</span>
                    </span>
                  `;
                }
                if (isCorp) {
                  return `
                    <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-stone-900 border border-amber-300 shadow-2xs">
                      <span class="text-sm">🍾</span> ${w}
                      <span class="text-[9px] bg-amber-800 text-amber-100 px-1.5 py-0.2 rounded-md font-extrabold">Corpinnat</span>
                    </span>
                  `;
                }
                return `
                  <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-stone-800 border border-stone-200 shadow-2xs">
                    <span class="text-sm">🍷</span> ${w}
                  </span>
                `;
              }).join('')}
            </div>
          ` : `
            <p class="text-xs text-stone-500 font-medium">Aquest distribuïdor gestiona cellers de terrer a la seva zona comercial.</p>
          `}
        </div>

        <!-- BLOC 2: QUIN TIPUS DE CELLERS PORTEN (FILOSOFIA I PERFIL DE CATÀLEG) -->
        <div class="bg-amber-50/60 border border-amber-200/90 rounded-3xl p-5 shadow-2xs">
          <div class="flex items-center justify-between gap-2 mb-3">
            <h4 class="text-xs font-black uppercase text-amber-950 tracking-wider flex items-center gap-2">
              <i data-lucide="sparkles" class="w-4 h-4 text-amber-800"></i>
              <span>Quin Tipus de Cellers Porten (Filosofia & Perfil)</span>
            </h4>
            <span class="text-[11px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">Tipologia</span>
          </div>

          <!-- Descripció detallada del focus -->
          <div class="bg-white p-4 rounded-2xl border border-amber-200/70 mb-3.5 shadow-2xs">
            <span class="text-[11px] font-bold uppercase tracking-wider text-amber-800 block mb-1">Perfil de Selecció de Cellers:</span>
            <p class="text-sm font-bold text-stone-900 leading-relaxed">
              ${d.sparkling_focus || "Cellers familiars amb vinya pròpia, viticultura ecològica i vins de terrer singulars."}
            </p>
          </div>

          <!-- Tipus de distribuïdor, Canals i Especialitats -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="bg-white/80 p-3 rounded-2xl border border-amber-100">
              <span class="text-[10px] font-bold uppercase text-stone-400 block mb-0.5">Tipus de Distribuïdor:</span>
              <span class="font-extrabold text-stone-900">${d.distribution_type || 'Distribuïdor de Vins'}</span>
            </div>
            <div class="bg-white/80 p-3 rounded-2xl border border-amber-100">
              <span class="text-[10px] font-bold uppercase text-stone-400 block mb-0.5">Canals Comercials:</span>
              <span class="font-extrabold text-stone-900">${d.channels || 'HORECA, Vinoteques'}</span>
            </div>
          </div>

          <!-- Tags d'especialitat -->
          ${(d.specialty_tags && d.specialty_tags.length > 0) ? `
            <div class="mt-3 flex items-center gap-1.5 flex-wrap">
              <span class="text-[11px] font-bold text-stone-400 mr-1">Especialitats:</span>
              ${d.specialty_tags.map(t => `
                <span class="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-stone-700 text-xs font-bold shadow-2xs">
                  ${t}
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- RAÓ SOCIAL (SI DIFEREIX DEL NOM COMERCIAL) -->
        ${(d.legal_name && d.legal_name !== d.name) ? `
          <div class="bg-stone-50 rounded-2xl p-4 border border-stone-200">
            <span class="text-stone-400 block text-[10px] font-bold uppercase tracking-wider mb-0.5">Raó Social</span>
            <span class="font-bold text-stone-800 text-sm">${d.legal_name}</span>
          </div>
        ` : ''}

        <!-- BLOC 5: NOTES DE SEGUIMENT I VERIFICACIÓ -->
        <div class="bg-stone-50 rounded-3xl p-5 border border-stone-200">
          <h4 class="text-xs font-black uppercase text-stone-500 tracking-wider mb-2 flex items-center gap-2">
            <i data-lucide="file-text" class="w-4 h-4 text-stone-700"></i> Notes del Dossier Comercial
          </h4>
          <p class="text-stone-700 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
            ${d.notes || 'Sense observacions adicionals.'}
          </p>
        </div>

        <!-- Botons inferiors -->
        <div class="flex items-center justify-between pt-2">
          <button onclick="deleteDistributor('${d.id}')" class="px-4 py-2 text-rose-700 hover:bg-rose-50 text-xs font-bold rounded-xl border border-rose-200 transition-colors flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg> Eliminar Distribuïdor
          </button>
          <div class="flex items-center gap-2">
            <button type="button" onclick="openEditDistributorModal('${d.id}')" class="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5">
              <i data-lucide="edit-3" class="w-3.5 h-3.5"></i> Editar Dades
            </button>
            <button onclick="closeDetailModal()" class="px-5 py-2 bg-stone-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition-colors">
              Tancar Fitxa
            </button>
          </div>
        </div>
      </div>
    `;
  } else if (state.activeDetailTab === 'contactes') {
    const contacts = d.contacts || [];
    content.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-bold uppercase text-stone-500 tracking-wider">Persones de Contacte (${contacts.length})</h4>
          <button onclick="showAddContactForm()" class="px-3.5 py-2 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors">
            <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> Afegir Contacte
          </button>
        </div>

        <div id="add-contact-form" class="hidden bg-amber-50 p-4 rounded-2xl border border-amber-200 mb-4">
          <h5 class="text-xs font-bold text-amber-900 mb-3">Nou Contacte per a ${d.name}</h5>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input id="new-contact-name" placeholder="Nom complet *" class="p-2.5 rounded-xl border border-stone-300 bg-white" required>
            <input id="new-contact-role" placeholder="Càrrec (ex: Director de Compres, Sommelier)" class="p-2.5 rounded-xl border border-stone-300 bg-white">
            <input id="new-contact-email" placeholder="Correu electrònic" class="p-2.5 rounded-xl border border-stone-300 bg-white">
            <input id="new-contact-mobile" placeholder="Telèfon / Mòbil" class="p-2.5 rounded-xl border border-stone-300 bg-white">
          </div>
          <div class="flex justify-end gap-2 mt-3">
            <button onclick="document.getElementById('add-contact-form').classList.add('hidden')" class="px-3.5 py-1.5 bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold">Cancel·lar</button>
            <button onclick="saveNewContact()" class="px-3.5 py-1.5 bg-amber-800 text-white rounded-xl text-xs font-bold">Guardar Contacte</button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3">
          ${contacts.map(c => {
            const p = c.mobile || c.phone || '';
            return `
              <div class="p-4 rounded-2xl bg-white border border-stone-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-stone-900 text-sm md:text-base">${c.name}</span>
                    ${c.is_primary ? '<span class="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full">Principal</span>' : ''}
                  </div>
                  <div class="text-xs text-stone-500 font-medium mb-1">${c.role || 'Contacte comercial'}</div>
                  <div class="flex flex-wrap gap-4 text-xs text-stone-600">
                    ${c.email ? `<span class="flex items-center gap-1 font-mono"><i data-lucide="mail" class="w-3 h-3 text-stone-400"></i> ${c.email}</span>` : ''}
                    ${p ? `<span class="flex items-center gap-1 font-mono"><i data-lucide="phone" class="w-3 h-3 text-stone-400"></i> ${p}</span>` : ''}
                  </div>
                </div>
                
                <div class="flex items-center gap-2 shrink-0">
                  ${p ? `
                    <a href="tel:${p}" class="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors">
                      <i data-lucide="phone" class="w-3.5 h-3.5"></i> Trucar
                    </a>
                  ` : ''}
                  ${c.email ? `
                    <a href="mailto:${c.email}" class="px-3 py-1.5 bg-stone-900 hover:bg-black text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors">
                      <i data-lucide="mail" class="w-3.5 h-3.5"></i> Email
                    </a>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  } else if (state.activeDetailTab === 'seguiment') {
    const interactions = (d.interactions || []).sort((a,b) => (b.date || '').localeCompare(a.date || ''));
    content.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-bold uppercase text-stone-500 tracking-wider">Historial de Tast de Vins, Fires i Trucades</h4>
          <button onclick="showAddInteractionForm()" class="px-3.5 py-2 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors">
            <i data-lucide="plus-circle" class="w-3.5 h-3.5"></i> Registrar Tast / Nota
          </button>
        </div>

        <div id="add-interaction-form" class="hidden bg-amber-50 p-4 rounded-2xl border border-amber-200 mb-4">
          <h5 class="text-xs font-bold text-amber-900 mb-3">Registrar Interacció / Tast de Mostres</h5>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label class="block font-semibold text-stone-600 mb-1">Data:</label>
              <input id="new-int-date" type="date" value="${new Date().toISOString().split('T')[0]}" class="w-full p-2.5 rounded-xl border border-stone-300 bg-white">
            </div>
            <div>
              <label class="block font-semibold text-stone-600 mb-1">Tipus:</label>
              <select id="new-int-type" class="w-full p-2.5 rounded-xl border border-stone-300 bg-white font-semibold">
                <option value="Tast de vins / Mostres">Tast de vins / Mostres</option>
                <option value="Fira (BWW, ProWein, Wine Paris)">Fira (BWW, ProWein, Wine Paris)</option>
                <option value="Reunió comercial">Reunió comercial</option>
                <option value="Trucada">Trucada de seguiment</option>
                <option value="Email">Correu electrònic</option>
                <option value="Comanda">Comanda tancada</option>
              </select>
            </div>
            <div>
              <label class="block font-semibold text-stone-600 mb-1">Resum ràpid:</label>
              <input id="new-int-summary" placeholder="Ex: Tast nova anyada Corpinnat" class="w-full p-2.5 rounded-xl border border-stone-300 bg-white" required>
            </div>
          </div>
          <div class="mt-3 text-xs">
            <label class="block font-semibold text-stone-600 mb-1">Detalls i comentaris sobre el tast:</label>
            <textarea id="new-int-details" rows="2" placeholder="Comentaris del client sobre el vi, valoració de bombolla, preus acordats..." class="w-full p-2.5 rounded-xl border border-stone-300 bg-white"></textarea>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-xs">
            <div>
              <label class="block font-semibold text-stone-600 mb-1">Propera acció (Següent pas):</label>
              <input id="new-int-nextstep" placeholder="Ex: Enviar ampolles de mostra o tarifes EXW" class="w-full p-2.5 rounded-xl border border-stone-300 bg-white">
            </div>
            <div>
              <label class="block font-semibold text-stone-600 mb-1">Data del proper pas:</label>
              <input id="new-int-nextdate" type="date" class="w-full p-2.5 rounded-xl border border-stone-300 bg-white">
            </div>
          </div>
          <div class="flex justify-end gap-2 mt-3">
            <button onclick="document.getElementById('add-interaction-form').classList.add('hidden')" class="px-3.5 py-1.5 bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold">Cancel·lar</button>
            <button onclick="saveNewInteraction()" class="px-3.5 py-1.5 bg-amber-800 text-white rounded-xl text-xs font-bold">Guardar</button>
          </div>
        </div>

        <div class="relative pl-6 border-l-2 border-amber-800/30 space-y-6">
          ${interactions.length === 0 ? '<div class="text-xs text-stone-400 italic py-4">Encara no hi ha cap interacció registrada.</div>' : ''}
          ${interactions.map(i => `
            <div class="relative group">
              <div class="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-amber-800 border-2 border-white"></div>
              <div class="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
                <div class="flex items-center justify-between text-xs mb-1.5">
                  <span class="font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">${i.type}</span>
                  <span class="text-stone-400 font-semibold">${i.date}</span>
                </div>
                <h5 class="font-bold text-stone-900 text-sm mb-1">${i.summary}</h5>
                ${i.details ? `<p class="text-xs text-stone-600 mb-2 whitespace-pre-wrap">${i.details}</p>` : ''}
                ${i.next_step ? `
                  <div class="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-xs flex items-center justify-between gap-2 text-stone-700">
                    <div><span class="font-bold text-amber-800">Propera acció:</span> ${i.next_step}</div>
                    ${i.next_date ? `<span class="text-stone-500 font-semibold shrink-0">📅 ${i.next_date}</span>` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } else if (state.activeDetailTab === 'documents') {
    const docs = d.documents || [];
    content.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-bold uppercase text-stone-500 tracking-wider">Tarifes, Catàlegs i Fitxes Tècniques (${docs.length})</h4>
          <div>
            <input type="file" id="doc-file-input" class="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx" onchange="handleFileUpload(event)">
            <button onclick="document.getElementById('doc-file-input').click()" class="px-3.5 py-2 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors">
              <i data-lucide="upload-cloud" class="w-3.5 h-3.5"></i> Pujar Nou PDF
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${docs.length === 0 ? '<div class="col-span-full text-xs text-stone-400 italic py-8 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200">Cap document adjuntat encara. Pots pujar tarifes d’exportació o fitxes tècniques en PDF aquí.</div>' : ''}
          ${docs.map(doc => `
            <div class="p-3.5 rounded-2xl bg-white border border-stone-200 flex items-center justify-between gap-3 shadow-2xs">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0 border border-rose-100">
                  <i data-lucide="file-text" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0">
                  <div class="font-bold text-xs md:text-sm text-stone-900 truncate">${doc.title}</div>
                  <div class="text-[11px] text-stone-400 truncate">${doc.file_name || 'Document PDF'} • ${doc.category || 'Tarifa'}</div>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${doc.file_url && doc.file_url !== '#' ? `
                  <a href="${doc.file_url}" download="${doc.file_name}" class="w-8 h-8 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center transition-colors" title="Descarregar">
                    <i data-lucide="download" class="w-4 h-4"></i>
                  </a>
                ` : `
                  <button onclick="showToast('Document registrat', 'info')" class="w-8 h-8 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center">
                    <i data-lucide="eye" class="w-4 h-4"></i>
                  </button>
                `}
                <button onclick="deleteDocument('${doc.id}')" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center transition-colors" title="Eliminar">
                  <i data-lucide="trash" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
}

function showAddContactForm() {
  document.getElementById('add-contact-form').classList.remove('hidden');
}

function saveNewContact() {
  const name = document.getElementById('new-contact-name').value.trim();
  if (!name) {
    showToast('El nom del contacte és obligatori', 'error');
    return;
  }
  const role = document.getElementById('new-contact-role').value.trim();
  const email = document.getElementById('new-contact-email').value.trim();
  const mobile = document.getElementById('new-contact-mobile').value.trim();

  const d = state.selectedDistributor;
  if (!d.contacts) d.contacts = [];
  
  const newContact = {
    id: 'c-' + Date.now(),
    name,
    role,
    email,
    mobile,
    phone: mobile,
    is_primary: d.contacts.length === 0
  };

  d.contacts.push(newContact);
  saveDistributorsLocally();
  syncSingleDistributorToFirebase(d);
  render();
  showToast('Contacte afegit!', 'success');
}

function showAddInteractionForm() {
  document.getElementById('add-interaction-form').classList.remove('hidden');
}

function saveNewInteraction() {
  const summary = document.getElementById('new-int-summary').value.trim();
  if (!summary) {
    showToast('El resum de la interacció és obligatori', 'error');
    return;
  }

  const d = state.selectedDistributor;
  if (!d.interactions) d.interactions = [];

  const newInt = {
    id: 'int-' + Date.now(),
    date: document.getElementById('new-int-date').value,
    type: document.getElementById('new-int-type').value,
    summary,
    details: document.getElementById('new-int-details').value.trim(),
    next_step: document.getElementById('new-int-nextstep').value.trim(),
    next_date: document.getElementById('new-int-nextdate').value
  };

  d.interactions.unshift(newInt);
  saveDistributorsLocally();
  syncSingleDistributorToFirebase(d);
  render();
  showToast('Interacció registrada correctament!', 'success');
}

function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const d = state.selectedDistributor;
  if (!d.documents) d.documents = [];

  const reader = new FileReader();
  reader.onload = function(e) {
    const newDoc = {
      id: 'doc-' + Date.now(),
      title: file.name.replace(/\.[^/.]+$/, ""),
      category: 'Tarifa / Fitxa Tècnica',
      file_name: file.name,
      file_size: file.size,
      file_url: e.target.result
    };
    d.documents.push(newDoc);
    saveDistributorsLocally();
    syncSingleDistributorToFirebase(d);
    render();
    showToast('Fitxer ' + file.name + ' afegit a la fitxa!', 'success');
  };
  reader.readAsDataURL(file);
}

function deleteDocument(docId) {
  const d = state.selectedDistributor;
  if (!d || !d.documents) return;
  d.documents = d.documents.filter(doc => doc.id !== docId);
  saveDistributorsLocally();
  syncSingleDistributorToFirebase(d);
  render();
  showToast('Document eliminat', 'info');
}

function deleteDistributor(id) {
  const dist = state.distributors.find(d => d.id === id);
  const label = dist ? `"${dist.name}"` : 'aquest distribuïdor';
  if (!confirm(`Segur que vols eliminar ${label} i totes les seves dades?`)) return;

  addUserDeletedId(id);
  state.distributors = state.distributors.filter(d => d.id !== id);
  saveDistributorsLocally();

  if (state.supabaseClient) {
    state.supabaseClient.from('distributors').delete().eq('id', id)
      .then(() => console.log('Distribuïdor eliminat de Supabase'))
      .catch(err => console.warn('Error eliminant de Supabase:', err));
  }
  if (state.firebaseDb) {
    // Marquem _deleted: true perquè l'eliminació se sincronitzi a tots els dispositius i no es torni a crear
    state.firebaseDb.collection('distributors').doc(id).set({
      id: id,
      _deleted: true,
      deleted_at: new Date().toISOString()
    })
      .then(() => console.log('Distribuïdor eliminat a Firebase:', id))
      .catch(err => console.warn('Error eliminant a Firebase:', err));
  }
  closeDetailModal();
  if (typeof closeEditDistributorModal === 'function') closeEditDistributorModal();
  render();
  showToast(`Distribuïdor ${label} eliminat`, 'info');
}

// ========================================================
// MÒDUL D'ALTA AMB IA & DETECTOR DE DUPLICATS
// ========================================================

const GEMINI_API_KEY_STORAGE = 'crm_gemini_api_key';
let currentDuplicateDistributor = null;
let allowDuplicateSaveOnce = false;

// Helpers de normalització
function normalizeText(str) {
  if (!str) return '';
  return str.toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/gi, ' ')
    .replace(/\b(co|company|sl|sarl|llc|inc|corp|ltd|gmbh|distribution|distribucio|distribucion|imports|import|vins|vinos|wines|selections)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractInstagramHandle(input) {
  if (!input) return '';
  let str = input.toString().trim();
  str = str.replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, '');
  str = str.replace(/^\/?@?/, '');
  str = str.split('?')[0].split('/')[0].trim().toLowerCase();
  return str;
}

function extractDomain(url) {
  if (!url) return '';
  let str = url.toString().trim().toLowerCase();
  str = str.replace(/^(?:https?:\/\/)?(?:www\.)?/, '');
  if (str.startsWith('linktr.ee/')) {
    return str.split('?')[0].replace(/\/+$/, '');
  }
  return str.split('/')[0].split('?')[0].trim();
}

function findDuplicateDistributor({ name, instagram, website }) {
  if (!state || !state.distributors || !state.distributors.length) return null;
  
  const targetHandle = extractInstagramHandle(instagram);
  const targetDomain = extractDomain(website);
  const targetNameNorm = normalizeText(name);

  for (const d of state.distributors) {
    // 1. Coincidència per Instagram handle (la més fiable)
    if (targetHandle) {
      const distHandle = extractInstagramHandle(d.instagram);
      if (distHandle && distHandle === targetHandle) {
        return { matchType: 'Instagram (@' + distHandle + ')', distributor: d };
      }
    }

    // 2. Coincidència per domini web
    if (targetDomain && !['instagram.com', 'facebook.com', 'google.com', 'linkedin.com'].includes(targetDomain)) {
      const distDomain = extractDomain(d.website);
      if (distDomain && distDomain === targetDomain) {
        return { matchType: 'Lloc Web (' + distDomain + ')', distributor: d };
      }
    }

    // 3. Coincidència per nom normalitzat
    if (targetNameNorm && targetNameNorm.length >= 4) {
      const distNameNorm = normalizeText(d.name);
      const distLegalNorm = normalizeText(d.legal_name);
      
      if (distNameNorm === targetNameNorm || distLegalNorm === targetNameNorm) {
        return { matchType: 'Nom (' + d.name + ')', distributor: d };
      }
      
      if (targetNameNorm.length >= 6 && distNameNorm.length >= 6) {
        if (distNameNorm.includes(targetNameNorm) || targetNameNorm.includes(distNameNorm)) {
          return { matchType: 'Nom similar (' + d.name + ')', distributor: d };
        }
      }
    }
  }

  return null;
}

function checkDuplicateInForm() {
  const nameEl = document.getElementById('new-name');
  const igEl = document.getElementById('new-instagram');
  const webEl = document.getElementById('new-website');

  const name = nameEl ? nameEl.value : '';
  const instagram = igEl ? igEl.value : '';
  const website = webEl ? webEl.value : '';

  const warnBox = document.getElementById('duplicate-warning-box');
  const warnMsg = document.getElementById('duplicate-warning-msg');
  const successBox = document.getElementById('ai-success-box');

  if (!name.trim() && !instagram.trim() && !website.trim()) {
    if (warnBox) warnBox.classList.add('hidden');
    currentDuplicateDistributor = null;
    return;
  }

  const result = findDuplicateDistributor({ name, instagram, website });

  if (result) {
    currentDuplicateDistributor = result.distributor;
    if (warnBox && warnMsg) {
      warnMsg.innerHTML = 'Ja tens registrat <strong>"' + result.distributor.name + '"</strong> (' + (result.distributor.country || 'Sense país') + ') per coincidència de <strong>' + result.matchType + '</strong>.';
      warnBox.classList.remove('hidden');
    }
    if (successBox) successBox.classList.add('hidden');
  } else {
    currentDuplicateDistributor = null;
    if (warnBox) warnBox.classList.add('hidden');
  }
}

function dismissDuplicateWarning() {
  allowDuplicateSaveOnce = true;
  const warnBox = document.getElementById('duplicate-warning-box');
  if (warnBox) warnBox.classList.add('hidden');
  showToast("Avís de duplicat omès. Pots guardar el registre.", "info");
}

function goToExistingDistributor() {
  if (!currentDuplicateDistributor) return;
  const dist = currentDuplicateDistributor;
  closeAddDistributorModal();
  openDetailModal(dist.id);
  showToast("S'ha obert la fitxa de: " + dist.name, "info");
}

function toggleApiKeyConfig() {
  const box = document.getElementById('gemini-key-box');
  if (box) {
    box.classList.toggle('hidden');
    const input = document.getElementById('gemini-api-key-input');
    if (input && !box.classList.contains('hidden')) {
      input.value = localStorage.getItem(GEMINI_API_KEY_STORAGE) || '';
      input.focus();
    }
  }
}

function saveGeminiApiKey() {
  const input = document.getElementById('gemini-api-key-input');
  if (!input) return;
  const key = input.value.trim();
  if (!key) {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    showToast('Clau de Gemini esborrada', 'info');
  } else {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, key);
    showToast('Clau de Gemini guardada correctament!', 'success');
  }
  const box = document.getElementById('gemini-key-box');
  if (box) box.classList.add('hidden');
}

function resetAiImage() {
  const preview = document.getElementById('ai-preview-container');
  if (preview) preview.classList.add('hidden');
  const img = document.getElementById('ai-preview-img');
  if (img) img.src = '';
  const fileInput = document.getElementById('ai-image-file-input');
  if (fileInput) fileInput.value = '';
}

function openAddDistributorModal(focusAi = false) {
  const modal = document.getElementById('new-dist-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  allowDuplicateSaveOnce = false;
  currentDuplicateDistributor = null;

  const keyInput = document.getElementById('gemini-api-key-input');
  if (keyInput) {
    keyInput.value = localStorage.getItem(GEMINI_API_KEY_STORAGE) || '';
  }

  const warnBox = document.getElementById('duplicate-warning-box');
  if (warnBox) warnBox.classList.add('hidden');
  const successBox = document.getElementById('ai-success-box');
  if (successBox) successBox.classList.add('hidden');
  resetAiImage();

  if (focusAi) {
    const fileInput = document.getElementById('ai-image-file-input');
    if (fileInput) setTimeout(() => fileInput.click(), 150);
  }

  if (window.lucide) lucide.createIcons();
}

function closeAddDistributorModal() {
  const modal = document.getElementById('new-dist-modal');
  if (modal) modal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function handleAiImageFile(event) {
  const file = event.target.files && event.target.files[0];
  if (file) {
    processAiImageBlob(file);
  }
}

// Compressió i redimensionament ultraràpid en memòria (Canvas HTML5)
// Redueix fotos i captures d'iPhone de 10-15MB a només ~180KB en 50ms,
// multiplicant per 10 la velocitat de pujada i d'anàlisi de Gemini
function compressImageForAi(file, maxDimension = 1200, quality = 0.85) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = function(e) {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = function() {
        try {
          let width = img.width;
          let height = img.height;

          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);

          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64Data = compressedDataUrl.split(',')[1];
          const sizeKb = Math.round((base64Data.length * 3) / 4 / 1024);

          resolve({
            dataUrl: compressedDataUrl,
            base64Data: base64Data,
            mimeType: 'image/jpeg',
            width,
            height,
            sizeKb
          });
        } catch (err) {
          console.warn('Canvas compression fallback:', err);
          resolve(null);
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function processAiImageBlob(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast("Només es permeten fitxers d'imatge (PNG, JPG, WEBP, etc.)", 'error');
    return;
  }

  const previewContainer = document.getElementById('ai-preview-container');
  const previewImg = document.getElementById('ai-preview-img');
  const statusText = document.getElementById('ai-status-text');
  const statusDetail = document.getElementById('ai-status-detail');

  if (previewContainer) previewContainer.classList.remove('hidden');
  if (statusText) statusText.innerText = "⚡ Optimitzant imatge en memòria...";
  if (statusDetail) statusDetail.innerText = "Comprimint resolució per a lectura instantània...";

  const startTime = performance.now();
  let base64Data = '';
  let mimeType = 'image/jpeg';
  let dataUrl = '';

  // Redimensionar i optimitzar imatge
  const compressed = await compressImageForAi(file, 1200, 0.85);
  if (compressed && compressed.base64Data) {
    base64Data = compressed.base64Data;
    mimeType = compressed.mimeType;
    dataUrl = compressed.dataUrl;
    console.log(`Imatge optimitzada a ${compressed.width}x${compressed.height} (${compressed.sizeKb} KB) en ${(performance.now() - startTime).toFixed(0)}ms`);
  } else {
    // Fallback lectura directa si el navegador no té canvas
    dataUrl = await new Promise(resolve => {
      const r = new FileReader();
      r.onload = e => resolve(e.target.result);
      r.readAsDataURL(file);
    });
    base64Data = dataUrl.split(',')[1];
    mimeType = file.type || 'image/jpeg';
  }

  if (previewImg) previewImg.src = dataUrl;
  if (statusText) statusText.innerText = "🤖 Llegint dades amb Gemini Flash...";
  if (statusDetail) statusDetail.innerText = "Extracció d'empresa, @instagram, país, ciutat i cellers...";

  analyzeImageWithGemini(base64Data, mimeType, startTime);
}

async function analyzeImageWithGemini(base64Data, mimeType, startTime = performance.now()) {
  const apiKey = localStorage.getItem(GEMINI_API_KEY_STORAGE);
  const statusText = document.getElementById('ai-status-text');
  const statusDetail = document.getElementById('ai-status-detail');

  if (!apiKey) {
    toggleApiKeyConfig();
    if (statusText) statusText.innerText = "Configura la clau gratuïta de Google Gemini";
    if (statusDetail) statusDetail.innerText = "Introdueix la teva clau per activar la lectura automàtica d'Instagram.";
    showToast("Introdueix la clau gratuïta de Gemini per analitzar imatges", "warning");
    return;
  }

  const promptText = `Ets un expert sommelier i director d'exportació de vins i escumosos d'autor (Corpinnat, Champagne de vignerons, vins naturals).
Analitza amb precisió aquesta imatge (captura de pantalla d'un compte d'Instagram, perfil comercial, targeta de visita, full de tast o catàleg d'un distribuïdor / importador de vi).
Extreu i retorna ÚNICAMENT un objecte JSON vàlid sense cap text addicional ni blocs de markdown amb aquests camps exactes:
{
  "name": "Nom comercial de l'empresa o distribuïdor",
  "legal_name": "Raó social o el mateix nom",
  "country": "País principal en català (ex: Estats Units, Dinamarca, França, Espanya, etc.)",
  "city": "Ciutat, regió o estats coberts (ex: Nova York, NY/NJ/CT/FL, Barcelona, Madrid)",
  "address": "Adreça si apareix, o buit",
  "website": "Lloc web o linktr.ee si apareix",
  "instagram": "Enllaç complet a Instagram (ex: https://www.instagram.com/handle/) o @handle",
  "distribution_type": "Tipus de distribució (ex: Importador & Distribuïdor, Prescriptor / Tastador, Cave à vins)",
  "channels": "Canals de venda (ex: HORECA Gastronomia, Restaurants Michelin, Wine Bars, Vinoteques)",
  "related_wineries": "Llista dels cellers o productors que es veuen a les ampolles, llista de tast o posts (separats per comes)",
  "sparkling_focus": "Descripció del focus en vins escumosos i de vignerons (ex: Vins de terrer, escumosos de vigneron, mínima intervenció)",
  "notes": "Comentaris sobre el tast, la bio o perfil comercial"
}`;

  // Netejar models obsolets o descatalogats de la memòria de sessió (com gemini-2.5-pro o 2.5-flash)
  const cachedModel = sessionStorage.getItem('gemini_working_model');
  if (cachedModel && (cachedModel.includes('2.5') || cachedModel.includes('1.0') || cachedModel.includes('gemini-pro'))) {
    sessionStorage.removeItem('gemini_working_model');
  }

  // Llista de models actius moderns (Google Gemini 3 i Flash)
  // NOTA: Google ha descatalogat models/gemini-2.5-pro i gemini-2.5-flash per a nous usuaris
  // i requereix usar gemini-3.1-pro-preview o la família Gemini 3 Flash
  let candidateModels = [
    'gemini-3.1-pro-preview',
    'gemini-3.6-flash',
    'gemini-3.8-flash',
    'gemini-2.0-flash',
    'gemini-1.5-flash'
  ];

  const validCachedModel = sessionStorage.getItem('gemini_working_model');
  if (validCachedModel && candidateModels.includes(validCachedModel)) {
    candidateModels = [validCachedModel, ...candidateModels.filter(m => m !== validCachedModel)];
  }

  let rawText = null;
  let lastError = null;

  // 1. ESTRATÈGIA PRINCIPAL: crida directa REST a generateContent amb models actius
  for (const model of candidateModels) {
    try {
      if (statusDetail) {
        statusDetail.innerText = `Processant dades amb ${model}...`;
      }

      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey);
      const payload = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 1000,
          temperature: 0.1
        }
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        const cand = data.candidates && data.candidates[0];
        if (cand && cand.content && cand.content.parts) {
          rawText = cand.content.parts.map(p => p.text || '').join('').trim();
        }
        if (rawText) {
          sessionStorage.setItem('gemini_working_model', model);
          break;
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        const errMsg = errJson.error ? errJson.error.message : ('Error HTTP ' + res.status);
        lastError = new Error(errMsg);
        console.warn(`Model ${model} ha retornat error (${res.status}): ${errMsg}. Provant següent model actiu...`);
      }
    } catch (err) {
      lastError = err;
      console.warn(`Error connectant amb ${model}:`, err);
    }

    if (rawText) break;
  }

  // 2. ESTRATÈGIA SECUNDÀRIA: Interactions API oficial recomanada per Google
  if (!rawText) {
    try {
      if (statusDetail) statusDetail.innerText = "Provant Interactions API oficial de Google...";
      const interactionsUrl = 'https://generativelanguage.googleapis.com/v1beta/interactions?key=' + encodeURIComponent(apiKey);
      const interactionsPayload = {
        model: 'gemini-3.1-pro-preview',
        input: [
          { type: 'text', text: promptText },
          {
            type: 'image',
            mime_type: mimeType || 'image/jpeg',
            data: base64Data
          }
        ]
      };

      const intRes = await fetch(interactionsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(interactionsPayload)
      });

      if (intRes.ok) {
        const intData = await intRes.json();
        if (intData.steps && Array.isArray(intData.steps)) {
          for (const step of intData.steps) {
            if (step.content && Array.isArray(step.content)) {
              for (const item of step.content) {
                if (item.text) rawText = (rawText || '') + item.text;
              }
            }
          }
        }
        if (!rawText && intData.output_text) {
          rawText = intData.output_text;
        }
        if (rawText) {
          sessionStorage.setItem('gemini_working_model', 'gemini-3.1-pro-preview');
        }
      } else {
        const errJson = await intRes.json().catch(() => ({}));
        if (errJson.error && errJson.error.message) {
          lastError = new Error(errJson.error.message);
        }
      }
    } catch (intErr) {
      console.warn("Error amb Interactions API:", intErr);
    }
  }

  // 3. ESTRATÈGIA TERCIÀRIA: Fallback dinàmic consultant models actius de la clau
  if (!rawText) {
    try {
      if (statusDetail) statusDetail.innerText = "Cercant models actius a Google per a la teva clau...";
      const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey));
      if (listRes.ok) {
        const listData = await listRes.json();
        if (listData.models && Array.isArray(listData.models)) {
          const alternateModels = listData.models
            .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
            .map(m => m.name.replace(/^models\//, ''))
            .filter(m => !m.includes('2.5') && !candidateModels.includes(m))
            .sort((a, b) => {
              if (a.includes('3.') && !b.includes('3.')) return -1;
              if (!a.includes('3.') && b.includes('3.')) return 1;
              if (a.includes('flash') && !b.includes('flash')) return -1;
              return 0;
            });

          for (const altModel of alternateModels.slice(0, 3)) {
            const altUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + altModel + ':generateContent?key=' + encodeURIComponent(apiKey);
            const res = await fetch(altUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: promptText }, { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data } }] }],
                generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1000, temperature: 0.1 }
              })
            });
            if (res.ok) {
              const data = await res.json();
              const cand = data.candidates && data.candidates[0];
              if (cand && cand.content && cand.content.parts) {
                rawText = cand.content.parts.map(p => p.text || '').join('').trim();
              }
              if (rawText) {
                sessionStorage.setItem('gemini_working_model', altModel);
                break;
              }
            } else {
              const errJson = await res.json().catch(() => ({}));
              if (errJson.error && errJson.error.message) {
                lastError = new Error(errJson.error.message);
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn("Error en fallback dinàmic de models:", e);
    }
  }

  const elapsedSec = ((performance.now() - startTime) / 1000).toFixed(1);

  if (!rawText) {
    const errorMsg = lastError ? (lastError.message || String(lastError)) : "Google té els servidors saturats en aquest moment. Espera uns segons i torna-ho a provar.";
    if (statusText) statusText.innerText = "⚠️ Error o alta demanda a Google";
    if (statusDetail) statusDetail.innerText = errorMsg;
    showToast("Avís: " + errorMsg, "error");
    return;
  }

  try {
    let cleanJson = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanJson = jsonMatch[0];
    }
    const parsedData = JSON.parse(cleanJson);
    fillFormWithAiData(parsedData);
    if (statusText) statusText.innerText = `✨ Dades extretes en ${elapsedSec}s!`;
    if (statusDetail) statusDetail.innerText = "Les dades s'han bolcat automàticament al formulari.";
    showToast(`Dades extretes amb èxit en ${elapsedSec}s!`, "success");
  } catch (parseErr) {
    console.error("Error parsejant JSON de Gemini:", rawText);
    if (statusText) statusText.innerText = "⚠️ Error de format de resposta";
    if (statusDetail) statusDetail.innerText = "La IA no ha retornat un format JSON vàlid.";
    showToast("Error en el format de dades de la IA", "error");
  }
}

function fillFormWithAiData(data) {
  if (!data) return;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined && val !== null) {
      el.value = val;
    }
  };

  if (data.name) setVal('new-name', data.name);
  if (data.legal_name) setVal('new-legal-name', data.legal_name);
  if (data.country) setVal('new-country', data.country);
  if (data.city) setVal('new-city', data.city);
  if (data.address) setVal('new-address', data.address);
  if (data.website) setVal('new-website', data.website);

  if (data.instagram) {
    let ig = data.instagram.trim();
    if (ig.startsWith('@')) ig = 'https://www.instagram.com/' + ig.replace('@', '') + '/';
    else if (!ig.startsWith('http')) ig = 'https://www.instagram.com/' + ig + '/';
    setVal('new-instagram', ig);
  }

  if (data.distribution_type) setVal('new-type', data.distribution_type);
  if (data.channels) setVal('new-channels', data.channels);
  if (data.related_wineries) setVal('new-wineries', data.related_wineries);
  if (data.sparkling_focus) setVal('new-focus', data.sparkling_focus);
  if (data.notes) setVal('new-notes', data.notes);

  checkDuplicateInForm();

  const warnBox = document.getElementById('duplicate-warning-box');
  const successBox = document.getElementById('ai-success-box');
  const successMsg = document.getElementById('ai-success-msg');

  if (!warnBox || warnBox.classList.contains('hidden')) {
    if (successBox) {
      if (successMsg) successMsg.innerHTML = "<strong>" + (data.name || "Importador nou") + "</strong> detectat! Dades omplertes amb IA. Revisa-les i fes clic a Guardar.";
      successBox.classList.remove('hidden');
    }
    showToast("Dades de " + (data.name || "l'importador") + " omplertes amb IA!", 'success');
  } else {
    showToast('Atenció: Aquest importador ja està creat a la base de dades!', 'warning');
  }
}

function saveNewDistributorForm(e) {
  e.preventDefault();
  const getVal = (id) => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  };

  const name = getVal('new-name');
  const country = getVal('new-country');
  const instagram = getVal('new-instagram');
  const website = getVal('new-website');
  
  if (!name || !country) {
    showToast('El Nom Comercial i el País són obligatoris', 'error');
    return;
  }

  const duplicateResult = findDuplicateDistributor({ name, instagram, website });
  if (duplicateResult && !allowDuplicateSaveOnce) {
    currentDuplicateDistributor = duplicateResult.distributor;
    const warnBox = document.getElementById('duplicate-warning-box');
    const warnMsg = document.getElementById('duplicate-warning-msg');
    if (warnBox && warnMsg) {
      warnMsg.innerHTML = 'Ja tens registrat <strong>"' + duplicateResult.distributor.name + '"</strong> (' + (duplicateResult.distributor.country || 'Sense país') + '). Fes clic a <em>"Veure fitxa existent"</em> per consultar-lo o a <em>"Continuar igualment"</em> per forçar la creació.';
      warnBox.classList.remove('hidden');
      warnBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast('Ja existeix un importador amb ' + duplicateResult.matchType, 'warning');
    return;
  }

  const newDist = {
    id: 'dist-' + Date.now(),
    name: name,
    legal_name: getVal('new-legal-name') || name,
    country: country,
    city: getVal('new-city'),
    address: getVal('new-address'),
    website: website,
    instagram: instagram,
    tax_id: getVal('new-tax-id'),
    status: getVal('new-status') || 'Potencial',
    distribution_type: getVal('new-type') || 'Importador & Distribuïdor',
    channels: getVal('new-channels') || 'HORECA, Vinoteques',
    incoterm: getVal('new-incoterm') || 'EXW',
    payment_terms: getVal('new-payment') || '30 dies',
    currency: 'EUR',
    moq: getVal('new-moq') || '1 Palet',
    margin_commission: getVal('new-margin') || '30%',
    sparkling_focus: getVal('new-focus') || 'Vins escumosos i de vignerons',
    annual_volume: getVal('new-volume') || 'Mitjà',
    related_wineries: getVal('new-wineries'),
    notes: getVal('new-notes'),
    specialty_tags: ['Afegit amb IA'],
    contacts: [],
    interactions: [
      {
        id: 'int-' + Date.now(),
        date: new Date().toISOString().split('T')[0],
        type: 'Alta de Contacte',
        notes: "Creat al sistema amb assistència de lectura d'imatge IA."
      }
    ],
    documents: [],
    province: getVal('new-city'),
    region: country
  };

  const contactName = getVal('new-contact-person');
  if (contactName) {
    newDist.contacts.push({
      id: 'c-' + Date.now(),
      name: contactName,
      role: getVal('new-contact-role') || 'Contacte Comercial',
      email: getVal('new-contact-email'),
      mobile: getVal('new-contact-mobile'),
      phone: getVal('new-contact-mobile'),
      is_primary: true
    });
  }

  state.distributors.unshift(newDist);
  saveDistributorsLocally();
  syncSingleDistributorToFirebase(newDist);
  syncSingleDistributorToSupabase(newDist);
  if (typeof ensureDistributorCoords === 'function') ensureDistributorCoords(newDist);
  closeAddDistributorModal();
  render();
  openDetailModal(newDist.id);
  showToast('Nou distribuïdor "' + name + '" afegit amb èxit!', 'success');
}

function initAiScannerAndDuplicateListeners() {
  const dropzone = document.getElementById('ai-scanner-dropzone');
  if (dropzone) {
    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('border-amber-500', 'bg-amber-900/20');
      }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('border-amber-500', 'bg-amber-900/20');
      }, false);
    });

    dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files && files.length) {
        processAiImageBlob(files[0]);
      }
    }, false);
  }

  window.addEventListener('paste', (e) => {
    const modal = document.getElementById('new-dist-modal');
    if (!modal || modal.classList.contains('hidden')) return;

    const items = (e.clipboardData || (e.originalEvent && e.originalEvent.clipboardData)) ? (e.clipboardData || e.originalEvent.clipboardData).items : null;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type && item.type.indexOf('image') !== -1) {
          const blob = item.getAsFile();
          if (blob) {
            processAiImageBlob(blob);
            e.preventDefault();
            break;
          }
        }
      }
    }
  });

  ['new-name', 'new-instagram', 'new-website'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        checkDuplicateInForm();
      });
    }
  });
}


function exportToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast("La llibreria Excel s'està carregant...", "warning");
    return;
  }

  const rows = state.distributors.map(d => {
    const c = (d.contacts || []).find(c => c.is_primary) || (d.contacts || [])[0] || {};
    return {
      'Nom Distribuïdor': d.name,
      'Raó Social': d.legal_name || '',
      'País': d.country,
      'Ciutat / Província': d.city || '',
      'Estat': d.status,
      'Prioritat': d.priority || '',
      'Tipus Distribució': d.distribution_type || '',
      'Cellers a Cartera': d.related_wineries || '',
      'Focus Escumosos': d.sparkling_focus || '',
      'Instagram': d.instagram || '',
      'Lloc Web': d.website || '',
      'Contacte Principal': c.name || '',
      'Email Contacte': c.email || '',
      'Telèfon / WhatsApp': c.mobile || c.phone || '',
      'Incoterm': d.incoterm || '',
      'Terminis Pagament': d.payment_terms || '',
      'Comanda Mínima (MOQ)': d.moq || '',
      'Notes & Verificació': d.notes || ''
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dr. Comercial - Distribuïdors');
  XLSX.writeFile(wb, 'Dr_Comercial_Distribuidors_' + new Date().toISOString().split('T')[0] + '.xlsx');
  showToast('Base de dades exportada a Excel!', 'success');
}

function triggerExcelImport() {
  document.getElementById('excel-file-input').click();
}

function handleExcelImport(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(firstSheet);

      if (!jsonData || jsonData.length === 0) {
        showToast('El fitxer Excel està buit', 'error');
        return;
      }

      let importedCount = 0;
      jsonData.forEach((row, index) => {
        const name = row['Nom Distribuïdor'] || row['Nom'] || row['Empresa'] || row['Name'] || row['Company'] || row['Actor'];
        const country = row['País'] || row['Pais'] || row['Country'] || 'Espanya';

        if (name) {
          const newDist = {
            id: 'dist-import-' + Date.now() + '-' + index,
            name: String(name),
            legal_name: String(row['Raó Social'] || row['Legal Name'] || name),
            country: String(country),
            city: String(row['Ciutat / Província'] || row['Ciutat'] || row['Província'] || row['City'] || ''),
            address: String(row['Adreça'] || row['Address'] || ''),
            status: String(row['Estat'] || row['Status'] || 'Actiu'),
            distribution_type: String(row['Tipus Distribució'] || row['Type'] || 'Distribuïdor'),
            related_wineries: String(row['Cellers a Cartera'] || row['Celler(s) relacionat(s)'] || ''),
            sparkling_focus: String(row['Focus Escumosos'] || row['Especialitat Escumosos'] || ''),
            instagram: String(row['Instagram'] || ''),
            website: String(row['Lloc Web'] || row['Web'] || row['website'] || ''),
            incoterm: String(row['Incoterm'] || 'EXW'),
            payment_terms: String(row['Terminis Pagament'] || '30 dies'),
            moq: String(row['Comanda Mínima (MOQ)'] || '1 Palet'),
            notes: String(row['Notes & Verificació'] || row['Notes'] || ''),
            specialty_tags: ['Importat d’Excel'],
            contacts: [],
            interactions: [],
            documents: []
          };

          const contactName = row['Contacte Principal'] || row['Contacte'] || row['Contact'];
          const phone = row['Telèfon / WhatsApp'] || row['Telèfon'] || row['Phone'] || row['Mòbil'];
          const email = row['Email Contacte'] || row['Email'] || row['Correu'];

          if (contactName || phone || email) {
            newDist.contacts.push({
              id: 'c-imp-' + Date.now() + '-' + index,
              name: String(contactName || 'Contacte Principal'),
              role: String(row['Càrrec'] || 'Comercial'),
              email: String(email || ''),
              mobile: String(phone || ''),
              phone: String(phone || ''),
              is_primary: true
            });
          }

          state.distributors.push(newDist);
          importedCount++;
        }
      });

      saveDistributorsLocally();
      if (state.firebaseDb && importedCount > 0) {
        const batch = state.firebaseDb.batch();
        state.distributors.slice(-importedCount).forEach(dist => {
          const docRef = state.firebaseDb.collection('distributors').doc(dist.id);
          const copy = JSON.parse(JSON.stringify(dist));
          batch.set(docRef, copy, { merge: true });
        });
        batch.commit().catch(e => console.warn('Error pujant importació a Firebase:', e));
      }
      render();
      showToast(`S’han importat ${importedCount} distribuïdors amb èxit!`, "success");
    } catch (err) {
      console.error(err);
      showToast("Error en llegir l’Excel: " + err.message, "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

function openCloudModal() {
  document.getElementById('cloud-url').value = state.supabaseConfig.url || '';
  document.getElementById('cloud-key').value = state.supabaseConfig.key || '';
  document.getElementById('cloud-modal').classList.remove('hidden');
  const fbInp = document.getElementById('firebase-config-input');
  if (fbInp && state.firebaseConfig) {
    fbInp.value = JSON.stringify(state.firebaseConfig, null, 2);
  }
  document.body.classList.add('overflow-hidden');
  if (window.lucide) lucide.createIcons();
}

function closeCloudModal() {
  document.getElementById('cloud-modal').classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function saveSupabaseConfig() {
  const url = document.getElementById('cloud-url').value.trim();
  const key = document.getElementById('cloud-key').value.trim();

  state.supabaseConfig = { url, key, connected: false };
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(state.supabaseConfig));

  if (url && key && window.supabase) {
    try {
      state.supabaseClient = window.supabase.createClient(url, key);
      state.supabaseConfig.connected = true;
      localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(state.supabaseConfig));
      updateSyncIndicator();
      closeCloudModal();
      showToast('Supabase connectat! Sincronitzant...', 'info');
      syncWithSupabase(false);
    } catch (e) {
      showToast('Error amb les dades de connexió', 'error');
    }
  } else {
    showToast("S'ha restablert el mode Local", "info");
    updateSyncIndicator();
    closeCloudModal();
  }
}

function updateSyncIndicator() {
  // Sincronització interna amb Google Firebase: l'indicador roman ocult
  const badge = document.getElementById('sync-status-badge');
  if (badge) {
    badge.className = 'hidden';
  }
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-xl text-white font-bold text-xs md:text-sm flex items-center gap-2 transition-all duration-300 transform translate-y-0 opacity-100 ' +
    (type === 'success' ? 'bg-emerald-800' : type === 'error' ? 'bg-rose-800' : type === 'warning' ? 'bg-amber-800' : 'bg-stone-900');

  setTimeout(() => {
    toast.className += ' translate-y-12 opacity-0 pointer-events-none';
  }, 3500);
}

function resetFilters() {
  state.searchQuery = '';
  state.filterProvince = 'Totes';
  state.filterCity = 'Totes';
  state.filterStatus = 'Tots';
  state.filterCountry = 'Tots';
  state.filterZone = 'Totes';
  state.filterRegion = 'Totes';
  state.filterSpecialty = 'Totes';
  state.filterWinery = 'Tots';
  state.quickOnlyCasajou = false;
  const casajouBtn = document.getElementById('btn-quick-casajou');
  if (casajouBtn) {
    casajouBtn.className = 'px-2.5 py-1 rounded-xl bg-amber-50 text-amber-950 border border-amber-300 hover:bg-amber-100 font-bold transition-all text-xs flex items-center gap-1 shadow-2xs';
  }
  state.quickOnlyActive = false;
  state.quickOnlyInstagram = false;
  state.quickOnlyPriority = false;

  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = '';
  const clearBtn = document.getElementById('search-clear-btn');
  if (clearBtn) clearBtn.classList.add('hidden');

  if (document.getElementById('filter-status')) document.getElementById('filter-status').value = 'Tots';
  if (document.getElementById('filter-country')) document.getElementById('filter-country').value = 'Tots';
  if (document.getElementById('filter-zone')) document.getElementById('filter-zone').value = 'Totes';
  if (document.getElementById('filter-specialty')) document.getElementById('filter-specialty').value = 'Totes';
  syncWinerySelectHighlights('Tots');

  // Restablir botons de filtres ràpids
  const btnAct = document.getElementById('btn-quick-active');
  if (btnAct) btnAct.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-emerald-500 hover:text-emerald-800 font-semibold text-stone-700 transition-all text-xs';
  const btnIg = document.getElementById('btn-quick-instagram');
  if (btnIg) btnIg.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-rose-400 hover:text-rose-800 font-semibold text-stone-700 transition-all text-xs';
  const btnPrio = document.getElementById('btn-quick-priority');
  if (btnPrio) btnPrio.className = 'px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:border-amber-500 hover:text-amber-900 font-semibold text-stone-700 transition-all text-xs';

  setMainTab('all');
}

function setupEventListeners() {
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      const clearBtn = document.getElementById('search-clear-btn');
      if (clearBtn) {
        if (state.searchQuery) {
          clearBtn.classList.remove('hidden');
        } else {
          clearBtn.classList.add('hidden');
        }
      }
      renderDistributorsList();
      updateActiveChips();
    });
  }

  const filterStatus = document.getElementById('filter-status');
  if (filterStatus) {
    filterStatus.addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      renderDistributorsList();
    });
  }

  const filterCountry = document.getElementById('filter-country');
  if (filterCountry) {
    filterCountry.addEventListener('change', (e) => {
      state.filterCountry = e.target.value;
      renderDistributorsList();
    });
  }

  const filterSpecialty = document.getElementById('filter-specialty');
  if (filterSpecialty) {
    filterSpecialty.addEventListener('change', (e) => {
      state.filterSpecialty = e.target.value;
      renderDistributorsList();
    });
  }

  const zoneSelect = document.getElementById('filter-zone');
  if (zoneSelect) {
    zoneSelect.addEventListener('change', (e) => {
      state.filterZone = e.target.value;
      renderDistributorsList();
    });
  }

  const winerySelect = document.getElementById('filter-winery');
  if (winerySelect) {
    winerySelect.addEventListener('change', (e) => {
      state.filterWinery = e.target.value;
      setQuickFilter('winery', e.target.value);
    });
  }

  // Gestió de tancament del menú desplegable estil Dropbox
  document.addEventListener('click', (e) => {
    const menu = document.getElementById('view-popover-menu');
    const btn = document.getElementById('view-menu-btn');
    if (menu && !menu.classList.contains('hidden')) {
      if (btn && !btn.contains(e.target) && !menu.contains(e.target)) {
        menu.classList.add('hidden');
      }
    }
  });

  initAiScannerAndDuplicateListeners();
}

document.addEventListener('DOMContentLoaded', initApp);


// ==========================================
// NATIVE iOS & MOBILE ENHANCEMENTS
// ==========================================
function mobileNavSelect(tab) {
  if (typeof switchMainSection === 'function' && typeof radarState !== 'undefined' && radarState.activeSection === 'radar') switchMainSection('directori');
  setMainTab(tab);
  
  // Desplaçament suau cap al selector de filtres o distribuïdors
  const target = document.getElementById('sub-filters-container') || document.getElementById('distributors-container');
  if (target) {
    const rect = target.getBoundingClientRect();
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const targetY = rect.top + scrollTop - 75; // compensació de la capçalera fixa
    window.scrollTo({
      top: Math.max(0, targetY),
      behavior: 'smooth'
    });
  }
}

function forceRefreshApp() {
  showToast('🔄 Netejant memòria cau i recarregant versió nova...', 'info');
  try {
    if (window.caches) {
      caches.keys().then(keys => {
        keys.forEach(key => caches.delete(key));
      });
    }
  } catch(e) {}
  
  setTimeout(() => {
    const cleanUrl = window.location.href.split('?')[0];
    window.location.replace(cleanUrl + '?v=' + Date.now());
  }, 300);
}

function setCasajouSubFilter(cat) {
  state.filterCasajouCategory = cat;
  document.querySelectorAll('.casajou-subpill').forEach(b => {
    b.className = 'casajou-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });
  
  let targetId = 'subpill-casajou-all';
  if (cat === 'distribuidor') targetId = 'subpill-casajou-dist';
  if (cat === 'importador') targetId = 'subpill-casajou-imp';
  if (cat === 'prescriptor') targetId = 'subpill-casajou-somm';
  
  const activeBtn = document.getElementById(targetId);
  if (activeBtn) {
    activeBtn.className = 'casajou-subpill px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-900 text-white border border-amber-900 transition-all shrink-0';
  }
  
  render();
  updateActiveChips();
}

// ========================================================
// SISTEMA DE FILTRES GEOGRÀFICS DINÀMICS COMPLETS (v23)
// Espanya: 52 Províncies + 116 Ciutats
// Estats Units: 50 Estats + 83 Ciutats
// Internacional: 24 Països + 100 Ciutats
// ========================================================

const SPAIN_PROVINCE_MAPPING = [
  ['Barcelona', ['barcelona', 'penedès', 'osona', 'bages', 'llobregat', 'cabrera', 'sitges', 'igualada', 'manresa', 'vic', 'vilanova', 'badalona', 'sabadell', 'terrassa']],
  ['Girona', ['girona', 'empordà', 'figueres', 'costa brava', 'olot', 'palafrugell', 'blanes', 'roses', 'palamós']],
  ['Lleida', ['lleida', 'urgell', 'segarra', 'pirineu', 'cerdanya', 'arreu', 'balaguer', 'tàrrega', 'tremp']],
  ['Tarragona', ['tarragona', 'reus', 'priorat', "terres de l'ebre", 'tortosa', 'cambrils', 'salou', 'valls', 'el vendrell']],
  ['Madrid', ['madrid', 'alcalá', 'alcobendas', 'pozuelo', 'las rozas', 'getafe', 'leganés', 'majadahonda']],
  ['Balears', ['balears', 'baleares', 'mallorca', 'menorca', 'ibiza', 'eivissa', 'formentera', 'palma', 'manacor', 'ciutadella', 'maó']],
  ['València', ['valència', 'valencia', 'gandia', 'sagunt', 'paterna', 'torrent']],
  ['Alacant', ['alacant', 'alicante', 'elx', 'elche', 'denia', 'altea', 'benidorm', 'xàbia', 'torrevella']],
  ['Castelló', ['castelló', 'castellon', 'vila-real', 'borriana', 'vinaròs']],
  ['Biscaia', ['bizkaia', 'vizcaya', 'bilbao', 'getxo', 'barakaldo', 'durango', 'portugalete']],
  ['Guipúscoa', ['guipúzcoa', 'guipúscoa', 'donostia', 'san sebastián', 'irun', 'errenteria', 'zarautz']],
  ['Àlaba', ['álava', 'àlaba', 'vitoria', 'gasteiz', 'amurrio']],
  ['Navarra', ['navarra', 'pamplona', 'irunya', 'tudela', 'estella']],
  ['La Rioja', ['rioja', 'logronyo', 'logroño', 'haro', 'calahorra', 'arnedo']],
  ['Astúries', ['astúries', 'asturias', 'oviedo', 'gijón', 'aviles', 'mieres', 'siero']],
  ['Cantàbria', ['cantàbria', 'cantabria', 'santander', 'torrelavega', 'castro urdiales', 'laredo']],
  ['Saragossa', ['zaragoza', 'saragossa', 'calatayud', 'tarazona', 'ejea']],
  ['Osca', ['huesca', 'osca', 'barbastro', 'monzón', 'jaca']],
  ['Terol', ['teruel', 'terol', 'alcañiz', 'andorra terol']],
  ['Sevilla', ['sevilla', 'dos hermanas', 'alcalá de guadaíra', 'utrera', 'écija']],
  ['Màlaga', ['màlaga', 'málaga', 'marbella', 'ronda', 'estepona', 'fuengirola', 'antequera']],
  ['Cadis', ['cadis', 'cádiz', 'jerez', 'el puerto', 'sanlucar', 'algesires', 'chiclana']],
  ['Còrdova', ['còrdova', 'córdoba', 'montilla', 'lucena', 'puente genil']],
  ['Granada', ['granada', 'motril', 'baza', 'loja', 'guadix']],
  ['Almeria', ['almeria', 'almería', 'roquetas', 'el ejido', 'níjar']],
  ['Jaén', ['jaén', 'ubeda', 'úbeda', 'baeza', 'linares', 'andújar']],
  ['Huelva', ['huelva', 'almonte', 'lepe', 'isla cristina']],
  ['La Corunya', ['corunya', 'coruña', 'santiago de compostela', 'ferrol', 'betanzos', 'ribeira']],
  ['Pontevedra', ['pontevedra', 'vigo', 'vilagarcía', 'redondela', 'marín']],
  ['Ourense', ['ourense', 'orense', 'verín', 'o barco']],
  ['Lugo', ['lugo', 'monforte', 'viveiro', 'ribadeo']],
  ['Valladolid', ['valladolid', 'medina del campo', 'peñafiel', 'tordesillas']],
  ['Burgos', ['burgos', 'aranda de duero', 'miranda de ebro', 'lerma']],
  ['Lleó', ['lleó', 'león', 'ponferrada', 'astorga']],
  ['Salamanca', ['salamanca', 'béjar', 'ciudad rodrigo']],
  ['Segòvia', ['segòvia', 'segovia', 'cuéllar']],
  ['Sòria', ['sòria', 'soria', 'el burgo de osma']],
  ['Palència', ['palència', 'palencia', 'aguilar de campoo']],
  ['Àvila', ['àvila', 'ávila', 'arévalo']],
  ['Zamora', ['zamora', 'toro', 'benavente']],
  ['Toledo', ['toledo', 'talavera', 'illescas']],
  ['Ciudad Real', ['ciudad real', 'valdepeñas', 'puertollano', 'alcázar de san juan']],
  ['Albacete', ['albacete', 'hellín', 'villarrobledo', 'almansa']],
  ['Conca', ['cuenca', 'conca', 'tarancón']],
  ['Guadalajara', ['guadalajara', 'azuqueca']],
  ['Múrcia', ['murcia', 'múrcia', 'cartagena', 'jumilla', 'lorca', 'caravaca']],
  ['Las Palmas', ['las palmas', 'grancanaria', 'fuerteventura', 'lanzarote', 'telde', 'arrecife']],
  ['Santa Cruz de Tenerife', ['tenerife', 'la palma', 'la gomera', 'el hierro', 'la laguna', 'arona']],
  ['Canàries', ['canàries', 'canarias']],
  ['Badajoz', ['badajoz', 'merida', 'mérida', 'almendralejo', 'zafra']],
  ['Càceres', ['cáceres', 'càceres', 'plasencia', 'navalmoral', 'trujillo']],
  ['Ceuta', ['ceuta']],
  ['Melilla', ['melilla']]
];

const USA_STATE_MAPPING = [
  ['Nova York (NY)', ['nova york', 'new york', 'brooklyn', 'manhattan', 'queens', 'ny']],
  ['Califòrnia (CA)', ['califòrnia', 'california', 'los angeles', 'san francisco', 'oakland', 'napa', 'sonoma', 'benicia', 'brentwood', 'ca']],
  ['Florida (FL)', ['florida', 'miami', 'tampa', 'orlando', 'fl']],
  ['Illinois (IL)', ['illinois', 'chicago', 'il']],
  ['Texas (TX)', ['texas', 'austin', 'dallas', 'houston', 'tx']],
  ['Washington (WA)', ['washington', 'seattle', 'wa']],
  ['Oregon (OR)', ['oregon', 'portland', 'or']],
  ['Colorado (CO)', ['colorado', 'denver', 'boulder', 'aspen', 'co']],
  ['Geòrgia (GA)', ['geòrgia', 'georgia', 'atlanta', 'ga']],
  ['Massachusetts (MA)', ['massachusetts', 'boston', 'cambridge', 'ma']],
  ['Carolina del Nord (NC)', ['carolina del nord', 'north carolina', 'charlotte', 'durham', 'asheville', 'nc']],
  ['Nova Jersey (NJ)', ['nova jersey', 'new jersey', 'newark', 'nj']],
  ['Connecticut (CT)', ['connecticut', 'ct']],
  ['Pennsilvània (PA)', ['pennsilvània', 'pennsylvania', 'filadèlfia', 'philadelphia', 'pa']],
  ['Washington DC', ['washington dc', 'dc']],
  ['Louisiana (LA)', ['louisiana', 'nova orleans', 'new orleans', 'la']],
  ['Michigan (MI)', ['michigan', 'detroit', 'mi']],
  ['Missouri (MO)', ['missouri', 'st. louis', 'kansas city', 'mo']],
  ['Minnesota (MN)', ['minnesota', 'minneapolis', 'mn']],
  ['Montana (MT)', ['montana', 'bozeman', 'mt']],
  ['Ohio (OH)', ['ohio', 'cincinnati', 'cleveland', 'columbus', 'oh']],
  ['Oklahoma (OK)', ['oklahoma', 'oklahoma city', 'ok']],
  ['Utah (UT)', ['utah', 'salt lake', 'ut']],
  ['Vermont (VT)', ['vermont', 'burlington', 'vt']],
  ['Wisconsin (WI)', ['wisconsin', 'milwaukee', 'wi']],
  ['Iowa (IA)', ['iowa', 'des moines', 'ia']],
  ['Maine (ME)', ['maine', 'portland maine', 'me']],
  ['Delaware (DE)', ['delaware', 'de']],
  ['Carolina del Sud (SC)', ['carolina del sud', 'south carolina', 'charleston', 'sc']]
];

function getDistributorProvince(d) {
  const text = [d.province || '', d.region || '', d.city || '', (d.specialty_tags || []).join(' ')].join(' ').toLowerCase();
  for (const [provName, keywords] of SPAIN_PROVINCE_MAPPING) {
    for (const kw of keywords) {
      if (text.includes(kw)) return provName;
    }
  }
  return d.province || 'Altres Províncies';
}

function getDistributorUsaState(d) {
  const text = [d.province || '', d.region || '', d.city || '', (d.specialty_tags || []).join(' ')].join(' ').toLowerCase();
  for (const [stateName, keywords] of USA_STATE_MAPPING) {
    for (const kw of keywords) {
      if (text.includes(kw)) return stateName;
    }
  }
  return d.province || 'Altres Estats';
}

function initGeographicFilters() {
  const dists = state.distributors || [];

  // 1. ESPANYA: Províncies i Ciutats
  const spainDists = dists.filter(d => (d.country || '').includes('Espanya') || (d.country || '').includes('Spain'));
  const provCount = {};
  spainDists.forEach(d => {
    const p = getDistributorProvince(d);
    provCount[p] = (provCount[p] || 0) + 1;
  });

  const provSelect = document.getElementById('spain-province-select');
  if (provSelect) {
    let opts = '<option value="Totes">📍 Totes les Províncies (' + spainDists.length + ')</option>';
    const sortedProvs = Object.keys(provCount).sort((a, b) => provCount[b] - provCount[a]);
    sortedProvs.forEach(p => {
      opts += `<option value="${p}">${p} (${provCount[p]})</option>`;
    });
    provSelect.innerHTML = opts;
  }
  updateSpainCitiesSelect('Totes');

  // 2. ESTATS UNITS: Estats i Ciutats
  const usaDists = dists.filter(d => (d.country || '').includes('Estats Units') || (d.country || '').includes('EUA') || (d.country || '').includes('USA'));
  const stateCount = {};
  usaDists.forEach(d => {
    const s = getDistributorUsaState(d);
    stateCount[s] = (stateCount[s] || 0) + 1;
  });

  const usaStateSelect = document.getElementById('usa-state-select');
  if (usaStateSelect) {
    let opts = '<option value="Tots">🗺️ Tots els Estats dels EUA (' + usaDists.length + ')</option>';
    const sortedStates = Object.keys(stateCount).sort((a, b) => stateCount[b] - stateCount[a]);
    sortedStates.forEach(s => {
      opts += `<option value="${s}">${s} (${stateCount[s]})</option>`;
    });
    usaStateSelect.innerHTML = opts;
  }
  updateUsaCitiesSelect('Tots');

  // 3. INTERNACIONAL: Països i Ciutats
  const intlDists = dists.filter(d => !spainDists.includes(d) && !usaDists.includes(d));
  const countryCount = {};
  intlDists.forEach(d => {
    const c = (d.country || '').trim() || 'Altres Països';
    countryCount[c] = (countryCount[c] || 0) + 1;
  });

  const intlCountrySelect = document.getElementById('intl-country-select');
  if (intlCountrySelect) {
    let opts = '<option value="Tots">🌍 Tots els Països (' + intlDists.length + ')</option>';
    const sortedCountries = Object.keys(countryCount).sort((a, b) => countryCount[b] - countryCount[a]);
    sortedCountries.forEach(c => {
      const flag = COUNTRY_FLAGS[c] || '🌍';
      opts += `<option value="${c}">${flag} ${c} (${countryCount[c]})</option>`;
    });
    intlCountrySelect.innerHTML = opts;
  }
  updateIntlCitiesSelect('Tots');

  // 4. CORPINNAT: 24 Cellers
  populateCorpinnatWinerySelect();
}

function updateSpainCitiesSelect(selectedProvince = 'Totes') {
  const citySelect = document.getElementById('spain-city-select');
  if (!citySelect) return;

  const spainDists = (state.distributors || []).filter(d => (d.country || '').includes('Espanya') || (d.country || '').includes('Spain'));
  const filtered = (selectedProvince === 'Totes') ? spainDists : spainDists.filter(d => getDistributorProvince(d) === selectedProvince);

  const cityCount = {};
  filtered.forEach(d => {
    const c = (d.city || '').trim();
    if (c) cityCount[c] = (cityCount[c] || 0) + 1;
  });

  let opts = '<option value="Totes">🏙️ Totes les Ciutats (' + Object.keys(cityCount).length + ')</option>';
  const sortedCities = Object.keys(cityCount).sort((a, b) => cityCount[b] - cityCount[a]);
  sortedCities.forEach(c => {
    opts += `<option value="${c}">${c} (${cityCount[c]})</option>`;
  });
  citySelect.innerHTML = opts;
}

function updateUsaCitiesSelect(selectedState = 'Tots') {
  const citySelect = document.getElementById('usa-city-select');
  if (!citySelect) return;

  const usaDists = (state.distributors || []).filter(d => (d.country || '').includes('Estats Units') || (d.country || '').includes('EUA') || (d.country || '').includes('USA'));
  const filtered = (selectedState === 'Tots') ? usaDists : usaDists.filter(d => getDistributorUsaState(d) === selectedState);

  const cityCount = {};
  filtered.forEach(d => {
    const c = (d.city || '').trim();
    if (c) cityCount[c] = (cityCount[c] || 0) + 1;
  });

  let opts = '<option value="Totes">🏙️ Totes les Ciutats (' + Object.keys(cityCount).length + ')</option>';
  const sortedCities = Object.keys(cityCount).sort((a, b) => cityCount[b] - cityCount[a]);
  sortedCities.forEach(c => {
    opts += `<option value="${c}">${c} (${cityCount[c]})</option>`;
  });
  citySelect.innerHTML = opts;
}

function updateIntlCitiesSelect(selectedCountry = 'Tots') {
  const citySelect = document.getElementById('intl-city-select');
  if (!citySelect) return;

  const intlDists = (state.distributors || []).filter(d => !(d.country || '').includes('Espanya') && !(d.country || '').includes('Estats Units'));
  const filtered = (selectedCountry === 'Tots') ? intlDists : intlDists.filter(d => (d.country || '').trim() === selectedCountry);

  const cityCount = {};
  filtered.forEach(d => {
    const c = (d.city || '').trim();
    if (c) cityCount[c] = (cityCount[c] || 0) + 1;
  });

  let opts = '<option value="Totes">🏙️ Totes les Ciutats (' + Object.keys(cityCount).length + ')</option>';
  const sortedCities = Object.keys(cityCount).sort((a, b) => cityCount[b] - cityCount[a]);
  sortedCities.forEach(c => {
    opts += `<option value="${c}">${c} (${cityCount[c]})</option>`;
  });
  citySelect.innerHTML = opts;
}

function populateCorpinnatWinerySelect() {
  const winerySelect = document.getElementById('filter-winery');
  if (!winerySelect) return;

  const wineries = [
    'Recaredo', 'Gramona', 'Llopart', 'Nadal', 'Torelló', 'Can Feixes', 'Júlia Bernet',
    'Mas Candí', 'Can Descregut', 'Pardas', 'Bufadors', 'Celler Kripta (Agustí Torelló Mata)',
    'Sabartés', "Castell d'Encús", 'Celler Batllori', 'AT Roca', 'Mas Bertran', 'Colet',
    'Raventós i Blanc', 'Clos Lentiscus', 'Celler Sanstravé', 'Eudald Massana', 'Enric Soler', 'Sicus'
  ];

  let opts = '<option value="Tots">🍾 Tots els 24 Cellers de Corpinnat</option>';
  wineries.forEach(w => {
    opts += `<option value="${w}">🍾 ${w}</option>`;
  });
  winerySelect.innerHTML = opts;
}

function handleSpainProvinceChange(prov) {
  state.filterProvince = prov;
  state.filterCity = 'Totes';
  state.filterRegion = 'Totes';
  updateSpainCitiesSelect(prov);
  render();
  updateActiveChips();
}

function handleSpainCityChange(city) {
  state.filterCity = city;
  render();
  updateActiveChips();
}

function setSpainQuickFilter(zone) {
  document.querySelectorAll('.spain-quick-pill').forEach(b => {
    b.className = 'spain-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  const provSelect = document.getElementById('spain-province-select');

  if (zone === 'Tots') {
    state.filterProvince = 'Totes';
    state.filterRegion = 'Totes';
    state.filterCity = 'Totes';
    if (provSelect) provSelect.value = 'Totes';
    const allBtn = document.getElementById('subpill-spain-all');
    if (allBtn) allBtn.className = 'spain-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  } else {
    const isReg = ['Catalunya', 'País Basc', 'Andalusia', 'Galícia'].includes(zone);
    if (isReg) {
      state.filterRegion = zone;
      state.filterProvince = 'Totes';
      if (provSelect) provSelect.value = 'Totes';
    } else {
      state.filterRegion = 'Totes';
      state.filterProvince = zone;
      if (provSelect) provSelect.value = zone;
    }
    state.filterCity = 'Totes';
    const cleanId = 'subpill-spain-' + zone.toLowerCase().replace(/[^a-z0-9]/g, '');
    const activeSubBtn = document.getElementById(cleanId);
    if (activeSubBtn) activeSubBtn.className = 'spain-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  }

  updateSpainCitiesSelect(state.filterProvince);
  render();
  updateActiveChips();
}

function handleUsaStateChange(stateName) {
  state.filterProvince = stateName;
  state.filterCity = 'Totes';
  updateUsaCitiesSelect(stateName);
  render();
  updateActiveChips();
}

function handleUsaCityChange(city) {
  state.filterCity = city;
  render();
  updateActiveChips();
}

function setUsaQuickFilter(stateName) {
  document.querySelectorAll('.usa-quick-pill').forEach(b => {
    b.className = 'usa-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  const stateSelect = document.getElementById('usa-state-select');

  if (stateName === 'Tots') {
    state.filterProvince = 'Totes';
    state.filterCity = 'Totes';
    if (stateSelect) stateSelect.value = 'Tots';
    const allBtn = document.getElementById('subpill-usa-all');
    if (allBtn) allBtn.className = 'usa-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  } else {
    state.filterProvince = stateName;
    state.filterCity = 'Totes';
    if (stateSelect) {
      for (let i = 0; i < stateSelect.options.length; i++) {
        if (stateSelect.options[i].value.includes(stateName)) {
          stateSelect.selectedIndex = i;
          break;
        }
      }
    }
    const cleanId = 'subpill-usa-' + stateName.toLowerCase().slice(0, 2);
    const activeSubBtn = document.getElementById(cleanId);
    if (activeSubBtn) activeSubBtn.className = 'usa-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  }

  updateUsaCitiesSelect(state.filterProvince);
  render();
  updateActiveChips();
}

function handleIntlCountryChange(country) {
  state.filterCountry = country;
  state.filterCity = 'Totes';
  updateIntlCitiesSelect(country);
  render();
  updateActiveChips();
}

function handleIntlCityChange(city) {
  state.filterCity = city;
  render();
  updateActiveChips();
}

function setIntlQuickFilter(country) {
  document.querySelectorAll('.intl-quick-pill').forEach(b => {
    b.className = 'intl-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-all shrink-0';
  });

  const countrySelect = document.getElementById('intl-country-select');

  if (country === 'Tots') {
    state.filterCountry = 'Tots';
    state.filterCity = 'Totes';
    if (countrySelect) countrySelect.value = 'Tots';
    const allBtn = document.getElementById('subpill-intl-all');
    if (allBtn) allBtn.className = 'intl-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
  } else {
    state.filterCountry = country;
    state.filterCity = 'Totes';
    if (countrySelect) countrySelect.value = country;
    const mapPill = {
      'Alemanya': 'subpill-intl-de',
      'Països Baixos': 'subpill-intl-nl',
      'Regne Unit': 'subpill-intl-uk',
      'Canadà': 'subpill-intl-ca',
      'Dinamarca': 'subpill-intl-dk',
      'Japó': 'subpill-intl-jp',
      'Suècia': 'subpill-intl-se',
      'Suïssa': 'subpill-intl-ch'
    };
    const pillId = mapPill[country];
    if (pillId) {
      const activeBtn = document.getElementById(pillId);
      if (activeBtn) activeBtn.className = 'intl-quick-pill px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-900 text-white shadow-2xs shrink-0';
    }
  }

  updateIntlCitiesSelect(state.filterCountry);
  render();
  updateActiveChips();
}

function handleCorpinnatWineryChange(winery) {
  setCorpinnatSubWinery(winery);
}

function handleStatusFilterChange(status) {
  state.filterStatus = status;
  render();
  updateActiveChips();
}

function handleSpecialtyFilterChange(spec) {
  state.filterSpecialty = spec;
  render();
  updateActiveChips();
}

function toggleQuickCasajou() {
  state.quickOnlyCasajou = !state.quickOnlyCasajou;
  const btn = document.getElementById('btn-quick-casajou');
  if (btn) {
    if (state.quickOnlyCasajou) {
      btn.className = 'px-2.5 py-1 rounded-xl bg-amber-900 text-white border border-amber-900 font-bold transition-all text-xs flex items-center gap-1 shadow-2xs';
    } else {
      btn.className = 'px-2.5 py-1 rounded-xl bg-amber-50 text-amber-950 border border-amber-300 hover:bg-amber-100 font-bold transition-all text-xs flex items-center gap-1 shadow-2xs';
    }
  }
  render();
  updateActiveChips();
}

// ========================================================
// MENÚ DE DISSENY ESTIL DROPBOX (Quadrícula, Quadrícula gran, Llista)
// ========================================================

function toggleViewMenu(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const menu = document.getElementById('view-popover-menu');
  if (!menu) return;
  menu.classList.toggle('hidden');
}

function toggleMapView() {
  if (state.viewMode === 'map') {
    setViewMode(state.lastNonMapView || 'grid');
  } else {
    state.lastNonMapView = state.viewMode || 'grid';
    setViewMode('map');
  }
}

function setViewMode(mode) {
  if (mode !== 'map') state.lastNonMapView = mode;
  state.viewMode = mode;
  try {
    localStorage.setItem('crm_view_mode', mode);
  } catch (e) {}

  updateViewMenuUI();

  const menu = document.getElementById('view-popover-menu');
  if (menu) menu.classList.add('hidden');

  renderDistributorsList();
}

function updateViewMenuUI() {
  const mode = state.viewMode || 'grid';
  const labelEl = document.getElementById('view-menu-label');
  const iconEl = document.getElementById('view-menu-icon');

  const modes = ['grid', 'grid-large', 'table', 'map'];
  modes.forEach(m => {
    const btn = document.getElementById('view-opt-' + m);
    const check = document.getElementById('check-' + m);
    if (!btn) return;

    if (m === mode) {
      btn.className = 'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border-2 border-blue-500 bg-stone-100/80 text-stone-900 transition-all text-left shadow-2xs';
      if (check) check.classList.remove('hidden');
    } else {
      btn.className = 'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium hover:bg-stone-50 border-2 border-transparent text-stone-700 transition-all text-left';
      if (check) check.classList.add('hidden');
    }
  });

  if (labelEl) {
    if (mode === 'grid') labelEl.textContent = 'Quadrícula';
    else if (mode === 'grid-large') labelEl.textContent = 'Quadrícula gran';
    else if (mode === 'table') labelEl.textContent = 'Llista';
    else if (mode === 'map') labelEl.textContent = 'Mapa';
  }

  if (iconEl) {
    if (mode === 'grid') iconEl.innerHTML = '<i data-lucide="layout-grid" class="w-4 h-4 text-stone-700"></i>';
    else if (mode === 'grid-large') iconEl.innerHTML = '<i data-lucide="grid-2x2" class="w-4 h-4 text-stone-700"></i>';
    else if (mode === 'table') iconEl.innerHTML = '<i data-lucide="list" class="w-4 h-4 text-stone-700"></i>';
    else if (mode === 'map') iconEl.innerHTML = '<i data-lucide="map" class="w-4 h-4 text-stone-700"></i>';
    if (window.lucide) lucide.createIcons();
  }

  const mapBtn = document.getElementById('toggle-map-btn');
  if (mapBtn) {
    if (mode === 'map') {
      mapBtn.className = 'flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-amber-900 hover:bg-amber-950 border border-amber-900 text-white text-xs font-extrabold transition-all shadow-xs active:scale-95';
      mapBtn.innerHTML = '<i data-lucide="map" class="w-4 h-4 text-amber-200"></i><span>Mapa</span>';
    } else {
      mapBtn.className = 'flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold transition-all shadow-2xs active:scale-95';
      mapBtn.innerHTML = '<i data-lucide="map" class="w-4 h-4 text-amber-800"></i><span>Mapa</span>';
    }
    if (window.lucide) lucide.createIcons();
  }
}

// Vista Quadrícula Gran: targetes àmplies i espaioses (1-2 columnes) amb gran detall comercial
function renderLargeGridView(distributors, container) {
  container.className = 'grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6';
  container.innerHTML = distributors.map(d => {
    const primaryContact = (d.contacts || []).find(c => c.is_primary) || (d.contacts || [])[0] || null;
    const phoneNum = (primaryContact && (primaryContact.mobile || primaryContact.phone)) || d.phone || '';
    const emailAddr = (primaryContact && primaryContact.email) || d.email || '';
    
    // Status colors
    let statusClass = 'bg-stone-100 text-stone-700 border-stone-200';
    if (d.status === 'Actiu') statusClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (d.status === 'En negociació') statusClass = 'bg-sky-50 text-sky-800 border-sky-200';
    if (d.status === 'Potencial') statusClass = 'bg-amber-50 text-amber-900 border-amber-200';
    if (d.status === 'Inactiu') statusClass = 'bg-rose-50 text-rose-800 border-rose-200';

    // Priority badge & Casajou badge
    let priorityBadge = '';
    if (d.is_casajou) {
      priorityBadge = '<span class="text-xs bg-gradient-to-r from-amber-100 to-rose-100 text-amber-950 font-black px-2.5 py-1 rounded-full border border-amber-300 flex items-center gap-1 shadow-2xs">🍇 Xarxa Casajou</span>';
    } else if (d.priority === 'Molt alta') {
      priorityBadge = '<span class="text-xs bg-rose-100 text-rose-800 font-extrabold px-2.5 py-1 rounded-full border border-rose-200">⭐ Prioritat Màxima</span>';
    } else if (d.priority === 'Alta') {
      priorityBadge = '<span class="text-xs bg-amber-100 text-amber-800 font-bold px-2.5 py-1 rounded-full border border-amber-200">⭐ Alta</span>';
    }

    const flag = COUNTRY_FLAGS[d.country] || '📍';
    const cleanIg = (d.instagram || '').replace('https://www.instagram.com/', '').replace(/\/$/, '').replace('@', '');

    return `
      <div onclick="openDetailModal('${d.id}')" class="bg-white rounded-3xl border border-stone-200/90 shadow-xs hover:shadow-md hover:border-amber-900/30 transition-all duration-200 p-5 sm:p-6 flex flex-col justify-between group cursor-pointer">
        <div>
          <!-- Header: Logo/Bandera, Nom, Tipus i Estat -->
          <div class="flex items-start justify-between gap-3 mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-stone-100 to-stone-200 border border-stone-200 flex items-center justify-center text-2xl shrink-0 shadow-2xs">
                ${flag}
              </div>
              <div class="min-w-0">
                <h3 class="text-base sm:text-lg font-black text-stone-900 truncate leading-snug group-hover:text-amber-900 transition-colors">
                  ${d.name}
                </h3>
                <div class="text-xs text-stone-500 font-medium flex items-center gap-2 truncate mt-0.5">
                  <span class="truncate">${formatDistributorLocation(d) ? formatDistributorLocation(d) + ', ' : ''}${d.country}</span>
                  ${d.distribution_type ? '<span class="w-1 h-1 rounded-full bg-stone-300 shrink-0"></span><span class="text-amber-900 font-semibold truncate">' + d.distribution_type + '</span>' : ''}
                </div>
              </div>
            </div>

            <!-- Badges d'estat i Casajou -->
            <div class="flex flex-col items-end gap-1.5 shrink-0">
              <span class="text-xs font-bold px-2.5 py-1 rounded-full border ${statusClass}">
                ${d.status}
              </span>
              ${priorityBadge}
            </div>
          </div>

          <!-- Portfoli / Cellers a Cartera (Destacat en gran) -->
          ${d.related_wineries ? `
            <div class="p-3 bg-amber-50/60 rounded-2xl border border-amber-200/70 mb-4">
              <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 mb-1 flex items-center gap-1.5">
                <span>🍾 Cellers & Productors a Cartera:</span>
              </div>
              <p class="text-xs font-semibold text-stone-800 leading-relaxed">
                ${d.related_wineries}
              </p>
            </div>
          ` : ''}

          <!-- Focus en Escumosos / Terrer -->
          ${d.sparkling_focus ? `
            <div class="mb-4 text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-2xl border border-stone-200/80">
              <span class="font-bold text-stone-800">🥂 Focus Escumosos & Terrer:</span> ${d.sparkling_focus}
            </div>
          ` : ''}


        </div>

        <!-- Footer: Instagram, Web, Borrar i Editar -->
        <div class="pt-4 border-t border-stone-100 flex items-center justify-between gap-3 flex-wrap" onclick="event.stopPropagation()">
          <div class="flex items-center gap-2 flex-wrap">
            ${cleanIg ? `
              <a href="https://www.instagram.com/${cleanIg}/" target="_blank" class="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-1.5 border border-rose-200 transition-colors">
                <i data-lucide="instagram" class="w-3.5 h-3.5"></i>
                <span>@${cleanIg}</span>
              </a>
            ` : ''}
            ${d.website ? `
              <a href="${d.website}" target="_blank" class="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 transition-colors" title="Web de l'empresa">
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
              </a>
            ` : ''}
          </div>

          <div class="flex items-center gap-2 ml-auto">
            <button type="button" onclick="deleteDistributor('${d.id}')" class="p-2 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-xl transition-colors flex items-center justify-center" title="Eliminar distribuïdor">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
            </button>
            <button type="button" onclick="openEditDistributorModal('${d.id}')" class="px-3 py-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors flex items-center gap-1" title="Editar distribuïdor">
              <svg class="w-3.5 h-3.5 text-stone-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              <span>Editar</span>
            </button>
          </div>
        </div>

      </div>
    `;
  }).join('');
}


// ========================================================
// MÒDUL DE PRIVACITAT, ACCÉS & AUDITORIA D'ADMINISTRACIÓ
// ========================================================

const AUTH_PASSWORD_KEY = 'crm_auth_password_v1';
const AUTH_TOKEN_KEY = 'crm_auth_token_v1';
const AUTH_USER_KEY = 'crm_auth_user_v1';
const ACCESS_LOGS_KEY = 'crm_access_logs_v1';
const DEFAULT_AUTH_PASSWORD = 'casajou';

function getStoredPassword() {
  return localStorage.getItem(AUTH_PASSWORD_KEY) || DEFAULT_AUTH_PASSWORD;
}

function getClientDeviceInfo() {
  if (typeof navigator === 'undefined') return 'Dispositiu desconegut';
  const ua = navigator.userAgent || '';
  let dev = 'Ordinador';
  if (/iPhone/i.test(ua)) dev = 'iPhone';
  else if (/iPad/i.test(ua)) dev = 'iPad';
  else if (/Macintosh|Mac OS X/i.test(ua)) dev = 'Mac';
  else if (/Windows/i.test(ua)) dev = 'Windows PC';
  else if (/Android/i.test(ua)) dev = 'Android';
  else if (/Linux/i.test(ua)) dev = 'Linux';

  let browser = 'Navegador';
  if (/Chrome|CriOS/i.test(ua) && !/Edge|OPR/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Edge/i.test(ua)) browser = 'Edge';

  return `${dev} • ${browser}`;
}

function getAccessLogs() {
  try {
    const raw = localStorage.getItem(ACCESS_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function addAccessLog(username, success, details = '') {
  const logs = getAccessLogs();
  const now = new Date();
  const logEntry = {
    id: 'log-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
    timestamp: now.toISOString(),
    formattedTime: now.toLocaleString('ca-ES', { dateStyle: 'short', timeStyle: 'medium' }),
    username: username || 'Anònim',
    device: getClientDeviceInfo(),
    status: success ? 'Autoritzat' : 'Intent fallit (clau incorrecta)',
    success: success,
    details: details
  };

  logs.unshift(logEntry);
  if (logs.length > 250) logs.pop();
  localStorage.setItem(ACCESS_LOGS_KEY, JSON.stringify(logs));

  if (state.supabaseClient) {
    state.supabaseClient.from('access_logs').insert([{
      timestamp: logEntry.timestamp,
      username: logEntry.username,
      device: logEntry.device,
      status: logEntry.status,
      success: logEntry.success,
      details: logEntry.details
    }]).then(() => {}).catch(err => console.warn('Sync log Supabase:', err));
  }

  return logEntry;
}

function checkAuthentication() {
  const token = sessionStorage.getItem(AUTH_TOKEN_KEY) || localStorage.getItem(AUTH_TOKEN_KEY);
  if (!token) {
    showAuthGate();
    return false;
  }
  hideAuthGate();
  return true;
}

function showAuthGate() {
  const modal = document.getElementById('auth-gate-modal');
  if (modal) {
    modal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    
    const userInp = document.getElementById('auth-username-input');
    const savedUser = localStorage.getItem(AUTH_USER_KEY) || '';
    if (userInp) {
      if (savedUser) userInp.value = savedUser;
      else userInp.value = 'Jaume';
    }

    const pwdInp = document.getElementById('auth-password-input');
    if (pwdInp) {
      pwdInp.value = '';
      setTimeout(() => pwdInp.focus(), 150);
    }

    const errBox = document.getElementById('auth-error-msg');
    if (errBox) errBox.classList.add('hidden');

    if (window.lucide) lucide.createIcons();
  }
}

function hideAuthGate() {
  const modal = document.getElementById('auth-gate-modal');
  if (modal) {
    modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }
}

function toggleAuthPasswordVisibility() {
  const inp = document.getElementById('auth-password-input');
  const icon = document.getElementById('auth-pwd-eye-icon');
  if (!inp) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    if (icon) icon.setAttribute('data-lucide', 'eye-off');
  } else {
    inp.type = 'password';
    if (icon) icon.setAttribute('data-lucide', 'eye');
  }
  if (window.lucide) lucide.createIcons();
}

function handleAuthLogin(e) {
  if (e) e.preventDefault();

  const userInp = document.getElementById('auth-username-input');
  const pwdInp = document.getElementById('auth-password-input');
  const remChk = document.getElementById('auth-remember-me');
  const errBox = document.getElementById('auth-error-msg');
  const errText = document.getElementById('auth-error-text');

  const username = userInp ? userInp.value.trim() : 'Administrador';
  const password = pwdInp ? pwdInp.value : '';
  const remember = remChk ? remChk.checked : true;

  const validPassword = getStoredPassword();

  if (password === validPassword) {
    const token = 'token-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8);
    sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    if (remember) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
    localStorage.setItem(AUTH_USER_KEY, username);

    addAccessLog(username, true, 'Inici de sessió amb èxit');
    hideAuthGate();

    render();
    updateSyncIndicator();
    ensureFirebaseConnection();
    showToast(`Benvingut/da, ${username}! Accés concedit.`, 'success');
  } else {
    addAccessLog(username, false, 'Contrasenya incorrecta introduïda');
    if (errBox) {
      errBox.classList.remove('hidden');
      if (errText) errText.textContent = 'Contrasenya incorrecta. Torna-ho a provar.';
    }
    if (pwdInp) {
      pwdInp.value = '';
      pwdInp.focus();
    }
    showToast('Contrasenya incorrecta', 'error');
  }
}

function handleLogout() {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_TOKEN_KEY);
  closeSettingsModal();
  showAuthGate();
  showToast('Sessió tancada correctament', 'info');
}

// ==========================================
// PANELL DE CONFIGURACIÓ & ADMINISTRACIÓ
// ==========================================

function openSettingsModal(defaultTab = 'admin') {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  switchSettingsTab(defaultTab);
  
  const cloudUrl = document.getElementById('settings-cloud-url');
  const cloudKey = document.getElementById('settings-cloud-key');
  if (cloudUrl && state.supabaseConfig) cloudUrl.value = state.supabaseConfig.url || '';
  if (cloudKey && state.supabaseConfig) cloudKey.value = state.supabaseConfig.key || '';

  const geminiInp = document.getElementById('settings-gemini-key');
  if (geminiInp) geminiInp.value = localStorage.getItem('crm_gemini_api_key') || '';

  if (window.lucide) lucide.createIcons();
}

function closeSettingsModal() {
  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }
}

function switchSettingsTab(tab) {
  ['admin', 'security', 'cloud', 'ai'].forEach(t => {
    const btn = document.getElementById('settab-' + t);
    const content = document.getElementById('setcontent-' + t);
    if (btn) {
      if (t === tab) {
        btn.className = 'settings-tab px-3.5 py-2 font-bold text-xs rounded-t-xl transition-all border-b-2 border-amber-800 text-amber-950 bg-white shadow-2xs';
      } else {
        btn.className = 'settings-tab px-3.5 py-2 font-bold text-xs rounded-t-xl transition-all text-stone-500 hover:text-stone-800';
      }
    }
    if (content) {
      if (t === tab) content.classList.remove('hidden');
      else content.classList.add('hidden');
    }
  });

  if (tab === 'admin') {
    renderAccessLogs();
  }

  if (window.lucide) lucide.createIcons();
}

function renderAccessLogs() {
  const tbody = document.getElementById('access-logs-tbody');
  const totalEl = document.getElementById('stat-total-logins');
  const lastUserEl = document.getElementById('stat-last-login-user');
  const lastTimeEl = document.getElementById('stat-last-login-time');
  const currentSessionEl = document.getElementById('stat-current-session');

  const logs = getAccessLogs();

  if (totalEl) totalEl.textContent = logs.length;
  if (currentSessionEl) currentSessionEl.textContent = (localStorage.getItem(AUTH_USER_KEY) || 'Jaume') + ' • Actiu';

  const lastSuccess = logs.find(l => l.success) || logs[0];
  if (lastSuccess) {
    if (lastUserEl) lastUserEl.textContent = lastSuccess.username;
    if (lastTimeEl) lastTimeEl.textContent = lastSuccess.formattedTime || lastSuccess.timestamp;
  } else {
    if (lastUserEl) lastUserEl.textContent = 'Cap accés';
    if (lastTimeEl) lastTimeEl.textContent = '-';
  }

  if (!tbody) return;

  if (logs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="py-8 text-center text-stone-400">
          <i data-lucide="shield" class="w-6 h-6 mx-auto mb-1 opacity-50"></i>
          Encara no s'ha registrat cap accés.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = logs.map(l => `
    <tr class="hover:bg-stone-50 transition-colors">
      <td class="py-2.5 px-3.5 text-stone-500 whitespace-nowrap font-mono text-[11px]">${l.formattedTime || l.timestamp}</td>
      <td class="py-2.5 px-3.5 font-bold text-stone-900 whitespace-nowrap flex items-center gap-1.5">
        <span class="w-5 h-5 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px] font-black">${(l.username || 'A')[0].toUpperCase()}</span>
        <span>${l.username}</span>
      </td>
      <td class="py-2.5 px-3.5 text-stone-600 whitespace-nowrap">${l.device || 'Desconegut'}</td>
      <td class="py-2.5 px-3.5 whitespace-nowrap">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${l.success ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
          ${l.status}
        </span>
      </td>
    </tr>
  `).join('');

  if (window.lucide) lucide.createIcons();
}

function exportAccessLogsToCsv() {
  const logs = getAccessLogs();
  if (logs.length === 0) {
    showToast("No hi ha registres d'accés per exportar", 'info');
    return;
  }

  let csv = "\uFEFFData i Hora,Usuari / Comercial,Dispositiu,Estat,Detalls\n";
  logs.forEach(l => {
    csv += `"${(l.formattedTime || l.timestamp).replace(/"/g, '""')}","${(l.username || '').replace(/"/g, '""')}","${(l.device || '').replace(/"/g, '""')}","${(l.status || '').replace(/"/g, '""')}","${(l.details || '').replace(/"/g, '""')}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registre_accessos_casajou_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Registre d'accessos descarregat en CSV", 'success');
}

function clearAccessLogs() {
  if (confirm("Segur que vols buidar tot el registre d'accessos? Aquesta acció no es pot desfer.")) {
    localStorage.removeItem(ACCESS_LOGS_KEY);
    renderAccessLogs();
    showToast("Registre d'accessos buidat", 'info');
  }
}

function handlePasswordChange(e) {
  if (e) e.preventDefault();

  const curInp = document.getElementById('pwd-current');
  const newInp = document.getElementById('pwd-new');
  const confInp = document.getElementById('pwd-confirm');

  const curVal = curInp ? curInp.value : '';
  const newVal = newInp ? newInp.value : '';
  const confVal = confInp ? confInp.value : '';

  const stored = getStoredPassword();

  if (curVal !== stored) {
    showToast('La contrasenya actual no és correcta', 'error');
    if (curInp) curInp.focus();
    return;
  }

  if (newVal.length < 4) {
    showToast('La nova contrasenya ha de tenir com a mínim 4 caràcters', 'error');
    if (newInp) newInp.focus();
    return;
  }

  if (newVal !== confVal) {
    showToast('Les dues noves contrasenyes no coincideixen', 'error');
    if (confInp) confInp.focus();
    return;
  }

  localStorage.setItem(AUTH_PASSWORD_KEY, newVal);
  addAccessLog(localStorage.getItem(AUTH_USER_KEY) || 'Administrador', true, 'Contrasenya canviada');

  if (curInp) curInp.value = '';
  if (newInp) newInp.value = '';
  if (confInp) confInp.value = '';

  showToast('Contrasenya d\'accés actualitzada correctament!', 'success');
}

function saveSupabaseSettingsFromModal() {
  const urlInp = document.getElementById('settings-cloud-url');
  const keyInp = document.getElementById('settings-cloud-key');
  if (!urlInp || !keyInp) return;

  const url = urlInp.value.trim();
  const key = keyInp.value.trim();

  if (!url || !key) {
    showToast('Introdueix la URL i la clau de Supabase', 'error');
    return;
  }

  state.supabaseConfig = { url, key, connected: true };
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(state.supabaseConfig));

  if (window.supabase) {
    state.supabaseClient = window.supabase.createClient(url, key);
  }

  updateSyncIndicator();
  showToast('Supabase connectat correctament! Sincronitzant...', 'info');
  syncWithSupabase(false);
}

function disconnectSupabaseFromModal() {
  state.supabaseConfig = { url: '', key: '', connected: false };
  state.supabaseClient = null;
  localStorage.removeItem(SUPABASE_CONFIG_KEY);
  const urlInp = document.getElementById('settings-cloud-url');
  const keyInp = document.getElementById('settings-cloud-key');
  if (urlInp) urlInp.value = '';
  if (keyInp) keyInp.value = '';

  updateSyncIndicator();
  showToast('Supabase desconnectat', 'info');
}

function saveGeminiKeyFromModal() {
  const inp = document.getElementById('settings-gemini-key');
  if (!inp) return;
  const val = inp.value.trim();
  if (val) {
    localStorage.setItem('crm_gemini_api_key', val);
    showToast('Clau de Gemini guardada amb èxit!', 'success');
  } else {
    localStorage.removeItem('crm_gemini_api_key');
    showToast('Clau de Gemini esborrada', 'info');
  }
}


// ========================================================
// MÒDUL D'EDICIÓ DE DISTRIBUÏDORS (Accessible des de totes les vistes)
// ========================================================

function openEditDistributorModal(id) {
  const dist = state.distributors.find(d => d.id === id);
  if (!dist) return;

  document.getElementById('edit-id').value = dist.id;
  document.getElementById('edit-name').value = dist.name || '';
  document.getElementById('edit-legal-name').value = dist.legal_name || '';
  document.getElementById('edit-country').value = dist.country || '';
  document.getElementById('edit-city').value = dist.city || '';
  document.getElementById('edit-website').value = dist.website || '';
  document.getElementById('edit-instagram').value = dist.instagram || '';
  document.getElementById('edit-status').value = dist.status || 'Actiu';
  document.getElementById('edit-priority').value = dist.priority || 'Mitjana';
  document.getElementById('edit-type').value = dist.distribution_type || '';
  document.getElementById('edit-channels').value = dist.channels || '';
  document.getElementById('edit-wineries').value = dist.related_wineries || '';
  document.getElementById('edit-notes').value = dist.notes || '';

  const sub = document.getElementById('edit-modal-subtitle');
  if (sub) sub.textContent = `Editant dades de "${dist.name}" (${dist.country})`;

  document.getElementById('edit-dist-modal').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  if (window.lucide) lucide.createIcons();
}

function closeEditDistributorModal() {
  document.getElementById('edit-dist-modal').classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function saveEditDistributor(e) {
  if (e) e.preventDefault();
  const id = document.getElementById('edit-id').value;
  const dist = state.distributors.find(d => d.id === id);
  if (!dist) return;

  const prevLocation = (dist.country || '') + '|' + (dist.city || '');
  dist.name = document.getElementById('edit-name').value.trim();
  dist.legal_name = document.getElementById('edit-legal-name').value.trim();
  dist.country = document.getElementById('edit-country').value.trim();
  dist.city = document.getElementById('edit-city').value.trim();
  dist.website = document.getElementById('edit-website').value.trim();
  dist.instagram = document.getElementById('edit-instagram').value.trim();
  dist.status = document.getElementById('edit-status').value;
  dist.priority = document.getElementById('edit-priority').value;
  dist.distribution_type = document.getElementById('edit-type').value.trim();
  dist.channels = document.getElementById('edit-channels').value.trim();
  dist.related_wineries = document.getElementById('edit-wineries').value.trim();
  dist.notes = document.getElementById('edit-notes').value.trim();

  // Si ha canviat el país o la ciutat, les coordenades antigues ja no serveixen
  if (prevLocation !== (dist.country || '') + '|' + (dist.city || '')) {
    dist.lat = null;
    dist.lng = null;
    dist.geo_precision = '';
  }

  saveDistributorsLocally();
  syncSingleDistributorToFirebase(dist);
  if (typeof ensureDistributorCoords === 'function') ensureDistributorCoords(dist);

  if (state.selectedDistributor && state.selectedDistributor.id === id) {
    state.selectedDistributor = dist;
    renderDetailModal();
  }

  render();
  closeEditDistributorModal();
  showToast(`Canvis guardats per a "${dist.name}"!`, 'success');
}
