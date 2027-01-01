const CHAT_WORKER_URL = "https://emeraldnetwork-aichatserver.iceemerald.workers.dev";
const IMAGE_SEARCH_URL = CHAT_WORKER_URL + "/image-search";
const EMERALDBOT_API = "worker";
const DISPLAY_MODEL = "EmeraldCore";
(function _installConsoleNoiseFilter() {
  if (window._esbConsoleFilterInstalled) return;
  window._esbConsoleFilterInstalled = true;
  const _origError = console.error.bind(console);
  const NOISY_RE = /\b(40[04]|429|5\d{2})\b|API error \d|quota|rate.?limit|RESOURCE_EXHAUSTED|Too Many Requests|temporarily unavailable|please retry in|model not found|not_found|NOT_FOUND/i;
  const _isNoisy = (...args) => {
    const txt = args.slice(0, 3).map((a) => {
      if (a instanceof Error) return a.message || "";
      if (typeof a === "string") return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    }).join(" ");
    return NOISY_RE.test(txt);
  };
  console.error = function(...args) {
    if (_isNoisy(...args)) return;
    return _origError(...args);
  };
  window.addEventListener("unhandledrejection", (ev) => {
    const r = ev && ev.reason;
    const msg = r && (r.message || r) || "";
    if (typeof msg === "string" && NOISY_RE.test(msg)) {
      ev.preventDefault();
    }
  });
})();

// User-facing model GROUPS. Individual models are never shown; the backend
// automatically picks the best model inside the chosen group for each message
// and only ever falls back to other models within the same group.
const MODEL_GROUPS = [
  { id: "emeraldcore-flash", name: "EmeraldCore Flash", desc: "Lightning-fast everyday AI. Instant, natural answers for casual chat, quick questions, rewrites and simple tasks — always responsive. The best quick model is picked for each message." },
  { id: "emeraldcore-void",  name: "EmeraldCore Void",  desc: "Unfiltered everyday AI. Fewer refusals for creative writing, roleplay, fiction, candid answers and open-ended exploration — the best model inside is chosen for every message." },
  { id: "emeraldcore-pulse", name: "EmeraldCore Pulse", desc: "Balanced everyday intelligence. Reliable reasoning, research, fact-checking, clear explanations, writing and creative ideas at a smooth, steady pace. The best model inside is chosen for every message." },
  { id: "emeraldcore-pro",   name: "EmeraldCore Pro",   desc: "Deep reasoning for hard problems. Advanced maths, complex coding, rigorous analysis, vision and scientific work with maximum accuracy. The best model inside is chosen for every message." },
  { id: "emeraldcore-ultra", name: "EmeraldCore Ultra", desc: "Maximum power. Frontier reasoning, long multi-step autonomous tasks, highest-stakes problems and fully rounded expertise. The best model inside is chosen for every message." }
];

const MODEL_DEFAULT_ID = "auto";
// Older chats (and raw backend headers/legacy saved selections) may carry an
// individual model id or a pre-grouping codename. Map those to the closest
// user-facing group so labels never degenerate to a bare "EmeraldCore".
const MODEL_GROUP_ALIASES = Object.freeze({
  "emeraldcore flash": "emeraldcore-flash",
  "emeraldcore void": "emeraldcore-void",
  "emeraldcore pulse": "emeraldcore-pulse",
  "emeraldcore pro": "emeraldcore-pro",
  "emeraldcore ultra": "emeraldcore-ultra",
  "flash": "emeraldcore-flash",
  "void": "emeraldcore-void",
  "pulse": "emeraldcore-pulse",
  "pro": "emeraldcore-pro",
  "ultra": "emeraldcore-ultra",
  "gemini-3.5-flash-lite": "emeraldcore-flash",
  "gemini-3.1-flash-lite": "emeraldcore-flash",
  "gemini-2.5-flash": "emeraldcore-flash",
  "gemini-2.5-flash-lite": "emeraldcore-flash",
  "gemini-3.5-flash": "emeraldcore-pulse",
  "gemini-3.6-flash": "emeraldcore-pulse",
  "gemini-3-flash-preview": "emeraldcore-pulse",
  "gemini-helium": "emeraldcore-pro",
  "gemini-3.7-flash": "emeraldcore-pro",
  "gemini-3.8-flash": "emeraldcore-pro",
  "gemini-4-hydrogen": "emeraldcore-ultra",
  "qwen/qwen4-35b-a3b-uncensored": "emeraldcore-void",
  "qwen4-35b-a3b-uncensored": "emeraldcore-void",
  "cream": "emeraldcore-flash",
  "starlight": "emeraldcore-flash",
  "kappa": "emeraldcore-flash",
  "gold": "emeraldcore-pulse",
  "diamond": "emeraldcore-pulse",
  "magnum": "emeraldcore-pro",
  "gamma": "emeraldcore-pro",
  "ruby": "emeraldcore-pro",
  "astra": "emeraldcore-ultra"
});
function _resolveModelGroupId(id) {
  if (id == null) return null;
  const raw = String(id).trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "auto" || lower === "emeraldcore auto") return "auto";
  if (MODEL_GROUPS.some((g) => g.id === lower)) return lower;
  return MODEL_GROUP_ALIASES[lower] || null;
}
function _canonicalModelId(id) {
  return _resolveModelGroupId(id) || id || "";
}
function getModelById(id) {
  const groupId = _resolveModelGroupId(id);
  if (!groupId || groupId === "auto") return null;
  return MODEL_GROUPS.find((m) => m.id === groupId) || null;
}
function getSelectedModelId() {
  const s = loadSettings();
  const id = s.modelId || MODEL_DEFAULT_ID;
  if (id === "auto") return id;
  // Legacy saved individual model selections no longer exist — fall back to Auto.
  return MODEL_GROUPS.some((g) => g.id === id) ? id : MODEL_DEFAULT_ID;
}
function setSelectedModelId(id) {
  const s = loadSettings();
  saveSettingsObj({ ...s, modelId: id });
}

function isThinkingEnabled() {
  const s = loadSettings();
  return !!(s.thinking ?? s.reasoning);
}
function setThinkingEnabled(enabled) {
  const s = loadSettings();
  saveSettingsObj({ ...s, thinking: !!enabled });
  refreshThinkingToggleUI();
}
function toggleThinking() {
  const next = !isThinkingEnabled();
  setThinkingEnabled(next);
  showToast(`${_aiSvgCheck} Thinking ${next ? "on" : "off"}`);
}
function refreshThinkingToggleUI() {
  const btn = $("thinkingToggleBtn");
  if (!btn) return;
  const on = isThinkingEnabled();
  btn.classList.toggle("active", on);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.title = on ? "Thinking mode is ON — slower, deeper answers." : "Turn on thinking mode";
}
const SEARCH_PROXY_URL = "https://emeraldnetwork-aichatsearch.iceemerald.workers.dev";
const IMAGE_WORKER_URL = "https://emeraldnetwork-aichatimagegen.iceemerald.workers.dev";
const memoryStorageFallback =  new Map();
const S = {
  get: (k) => {
    if (window.EmeraldIDBStorage) {
      return window.EmeraldIDBStorage.getJSONSync(k);
    }
    return memoryStorageFallback.has(k) ? memoryStorageFallback.get(k) : null;
  },
  set: (k, v) => {
    if (window.EmeraldIDBStorage) {
      window.EmeraldIDBStorage.setJSONSync(k, v);
      return;
    }
    memoryStorageFallback.set(k, v);
  },
  del: (k) => {
    if (window.EmeraldIDBStorage) {
      window.EmeraldIDBStorage.delete(k).catch(() => {
      });
    }
    memoryStorageFallback.delete(k);
  }
};
const CONV_KEY = "en_chat_convs";
const LIB_KEY = "en_chat_lib";
const SETTINGS_KEY = "en_chat_settings";
const MEMORY_KEY = "en_chat_memory";
const OB_KEY = "en_onboarded";
async function migrateChatStorageToIndexedDB() {
  if (!window.EmeraldIDBStorage) return;
  try {
    await window.EmeraldIDBStorage.ready();
    await Promise.all([
      window.EmeraldIDBStorage.migrateLocalJSON(CONV_KEY),
      window.EmeraldIDBStorage.migrateLocalJSON(LIB_KEY),
      window.EmeraldIDBStorage.migrateLocalJSON(SETTINGS_KEY),
      window.EmeraldIDBStorage.migrateLocalJSON(MEMORY_KEY),
      window.EmeraldIDBStorage.migrateLocalJSON(OB_KEY)
    ]);
  } catch (err) {

    console.warn("migrateChatStorageToIndexedDB failed:", err);
  }
}
let state = {
  convId: null,
  isTemp: false,
  isCowork: false,
  isStreaming: false,
  abortCtrl: null,
  streamConvId: null,
  streamMsgId: null,
  attachments: [],
  tempHistory: []
};
const CONV_CONTENT_PREFIX = CONV_KEY + ".";
let _convsCache = null;
let _convsHydrated = false;
const _convSavedRaw = new Map();
let _convSavedIds = new Set();
function convContentKey(id) {
  return CONV_CONTENT_PREFIX + id;
}
function convIndexRecord(conv) {
  const rec = { id: conv.id, title: conv.title || "", createdAt: conv.createdAt || 0, updatedAt: conv.updatedAt || 0 };
  if (conv.mode === "cowork" || conv.cowork) rec.mode = "cowork";
  if (conv.cowork && conv.cowork.runningInteractionId) rec.coworkRunning = conv.cowork.runningInteractionId;
  return rec;
}
function readConvsFromStorageSync() {
  const index = S.get(CONV_KEY) || [];
  if (!Array.isArray(index)) return [];
  const convs = [];
  for (const rec of index) {
    if (!rec || !rec.id) continue;
    if (Array.isArray(rec.messages)) { convs.push(rec); continue; }
    const full = S.get(convContentKey(rec.id));
    if (full && typeof full === "object") convs.push(full);
    else convs.push({ id: rec.id, title: rec.title || "", createdAt: rec.createdAt || 0, updatedAt: rec.updatedAt || 0 });
  }
  return convs;
}
function rememberConvStates(convs) {
  _convSavedRaw.clear();
  _convSavedIds = new Set();
  convs.forEach((conv) => {
    if (!conv || !conv.id) return;
    _convSavedIds.add(conv.id);
    // Only record a saved snapshot when the per-conversation key actually
    // exists in storage. Legacy inline records have no per-item key yet;
    // recording them as saved would make the migration save skip writing
    // the per-item key and then overwrite the index without contents.
    let stored = null;
    try { stored = S.get(convContentKey(conv.id)); } catch (_) {}
    if (stored == null) return;
    try { _convSavedRaw.set(conv.id, JSON.stringify(conv)); } catch (_) {}
  });
}
async function hydrateConvs() {
  if (!window.EmeraldIDBStorage) {
    _convsCache = S.get(CONV_KEY) || [];
    _convsHydrated = true;
    return _convsCache;
  }
  try { await window.EmeraldIDBStorage.ready(); } catch (_) {}
  const convs = readConvsFromStorageSync();
  _convsCache = convs;
  _convsHydrated = true;
  rememberConvStates(convs);
  const index = S.get(CONV_KEY) || [];
  if (Array.isArray(index) && index.some((rec) => rec && Array.isArray(rec.messages))) {
    saveConvs(_convsCache);
  }
  return _convsCache;
}
function loadConvs() {
  if (_convsCache) return _convsCache;
  const storageReady = !window.EmeraldIDBStorage || typeof window.EmeraldIDBStorage.isReady !== "function" || window.EmeraldIDBStorage.isReady();
  const convs = readConvsFromStorageSync();
  if (convs.length && storageReady) {
    _convsCache = convs;
    _convsHydrated = true;
    rememberConvStates(convs);
    return convs;
  }
  const stored = S.get(CONV_KEY);
  if (Array.isArray(stored) && stored.some((rec) => rec && Array.isArray(rec.messages))) return stored;
  return _convsCache || [];
}
function saveConvs(arr) {
  if (!window.EmeraldIDBStorage) {
    S.set(CONV_KEY, arr);
    _convsCache = arr;
    return;
  }
  if (!_convsHydrated) {
    // Never let a not-yet-loaded (e.g. fresh/incognito) state overwrite the
    // stored conversation index: that would hide every existing
    // conversation on every device once synced.
    console.warn("[AIChat] saveConvs skipped: conversations not hydrated yet.");
    return;
  }
  _convsCache = arr;
  const seen = new Set();
  const index = [];
  for (const conv of arr) {
    if (!conv || !conv.id) continue;
    seen.add(conv.id);
    index.push(convIndexRecord(conv));
    let raw = null;
    try { raw = JSON.stringify(conv); } catch (_) {}
    if (raw !== null && !Array.isArray(conv.messages)) {
      // Index-only stub (lazy content not downloaded yet): never write
      // it back over the stored per-conversation content.
    } else if (raw !== null) {
      if (_convSavedRaw.get(conv.id) !== raw) {
        if (typeof window.EmeraldIDBStorage.setRawSync === "function") window.EmeraldIDBStorage.setRawSync(convContentKey(conv.id), raw);
        else S.set(convContentKey(conv.id), conv);
        _convSavedRaw.set(conv.id, raw);
      }
    } else {
      S.set(convContentKey(conv.id), conv);
    }
  }
  for (const id of Array.from(_convSavedIds)) {
    if (!seen.has(id)) {
      S.del(convContentKey(id));
      _convSavedRaw.delete(id);
    }
  }
  _convSavedIds = seen;
  S.set(CONV_KEY, index);
}
function loadLib() {
  return S.get(LIB_KEY) || [];
}
function saveLib(arr) {
  S.set(LIB_KEY, arr);
}
function loadSettings() {
  return S.get(SETTINGS_KEY) || {};
}
async function initTheme() {
  await migrateChatStorageToIndexedDB();
  await hydrateConvs();
  applyTheme(loadSettings().theme || "system");
  refreshSidebarProfile();
  refreshThinkingToggleUI();
  _initCoworkUi();
}
function saveSettingsObj(o) {
  S.set(SETTINGS_KEY, o);
}
function loadMemories() {
  return S.get(MEMORY_KEY) || [];
}
function saveMemories(arr) {
  S.set(MEMORY_KEY, arr);
}
function addMemory(text) {
  const arr = loadMemories();
  const norm = text.trim().toLowerCase();
  const idx = arr.findIndex((m) => m.text.toLowerCase() === norm);
  if (idx >= 0) {
    arr[idx].text = text.trim();
    arr[idx].updatedAt = Date.now();
  } else {
    arr.unshift({ id: genId(), text: text.trim(), createdAt: Date.now() });
  }
  saveMemories(arr.slice(0, 100));
}
function deleteMemory(id) {
  saveMemories(loadMemories().filter((m) => m.id !== id));
  renderMemoriesModal();
}
function safeSetProp(obj, prop, value) {
  if (!obj || typeof obj !== "object") return;
  if (typeof prop !== "string" || prop === "__proto__" || prop === "constructor" || prop === "prototype") return;
  Object.defineProperty(obj, prop, { value, writable: true, configurable: true, enumerable: true });
}
let chatStorageSyncReady = false;
function setupChatStorageSync() {
  if (chatStorageSyncReady || !window.EmeraldIDBStorage?.subscribe) return;
  chatStorageSyncReady = true;
  const watchedKeys =  new Set([CONV_KEY, LIB_KEY, SETTINGS_KEY, MEMORY_KEY, OB_KEY]);
  window.EmeraldIDBStorage.subscribe(({ key }) => {
    const isConvKey = key === CONV_KEY || (typeof key === "string" && key.startsWith(CONV_CONTENT_PREFIX));
    if (!watchedKeys.has(key) && !isConvKey) return;
    if (isConvKey && !state.isStreaming) {
      _convsCache = readConvsFromStorageSync();
      rememberConvStates(_convsCache);
    }

    if (document.getElementById("settingsModal")?.classList.contains("open")) {
      _refreshStorageMeter();
    }
    if (key === SETTINGS_KEY) {
      applyTheme(loadSettings().theme || "system");
      refreshSidebarProfile();
      refreshThinkingToggleUI();
      // Keep the selector in sync when settings arrive from another device or
      // a background sync pull while a chat is already open.
      try { refreshModelSelectorUI(); } catch {}
    }
    if (isConvKey) {
      const activeId = state.convId;
      const activeConv = activeId ? getConv(activeId) : null;
      renderSidebar();
      if (activeId && activeConv && !state.isStreaming) {
        loadConversation(activeId);
      } else if (activeId && !activeConv) {
        state.convId = null;
        updateOwnedUrl();
        _coworkResetDraftState();
        showWelcome();
        renderSidebar();
      }
    }
    if (key === LIB_KEY) {
      renderLibraryModal();
    }
    if (key === MEMORY_KEY) {
      renderMemoriesModal();
    }
    if (key === OB_KEY) {
      if (S.get(OB_KEY)) {
        const overlay = $("obOverlay");
        if (overlay) {
          overlay.classList.remove("ob-visible");
          overlay.style.display = "none";
        }
      } else {
        checkOnboarding();
      }
    }
  });
}
const FILE_INLINE_TOTAL_B64 = 14 * 1024 * 1024; // ~10.5 MB of raw bytes; model request cap is 20 MB
const FILE_INLINE_MAX_B64 = 8 * 1024 * 1024;
const FILE_TEXT_MAX_B64 = 4 * 1024 * 1024;
let _lastFilePartsSkipped = [];

function buildFileParts(files) {
  const parts = [];
  const unreadable = [];
  const skipped = [];
  _lastFilePartsSkipped = [];
  let inlineUsed = 0;
  const isValidB64 = (s) => {
    if (typeof s !== "string") return false;
    const clean = s.replace(/\s+/g, "");
    return clean.length > 0 && clean.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(clean);
  };
  const tryInline = (b64, part) => {
    if (!isValidB64(b64)) return false;
    if (b64.length > FILE_INLINE_MAX_B64) return false;
    if (inlineUsed + b64.length > FILE_INLINE_TOTAL_B64) return false;
    inlineUsed += b64.length;
    parts.push(part);
    return true;
  };
  const INLINE_PREFIXES = ["image/", "audio/", "video/", "text/"];
  const INLINE_EXACT =  new Set(["application/pdf", "application/json", "application/xml", "application/x-yaml", "application/x-sh"]);
  const TEXT_EXTS =  new Set([
    "txt",
    "md",
    "markdown",
    "csv",
    "json",
    "xml",
    "yaml",
    "yml",
    "toml",
    "ini",
    "log",
    "html",
    "htm",
    "css",
    "js",
    "mjs",
    "ts",
    "jsx",
    "tsx",
    "py",
    "rb",
    "java",
    "c",
    "cpp",
    "h",
    "hpp",
    "go",
    "rs",
    "sh",
    "bash",
    "sql",
    "graphql",
    "gql",
    "tf",
    "vue",
    "svelte",
    "r",
    "swift",
    "kt",
    "dart",
    "php",
    "env"
  ]);
  for (const f of files) {
    if (!f) continue;
    const name = f.name || "attachment";
    try {
      const type = (f.type || "application/octet-stream").toLowerCase();
      const ext = (name.split(".").pop() || "").toLowerCase();
      const isOffice = ["pptx", "ppt", "docx", "doc", "xlsx", "xls"].includes(ext);
      const meta = ` [File: ${name} (${type})]`;
      if (isOffice && f.extractedText) {
        const txt = `${meta}
${f.extractedText}`;
        const b642 = btoa(unescape(encodeURIComponent(txt)));
        if (!tryInline(b642, { type: "file", name, mimeType: "text/plain", data: b642, extractedText: f.extractedText || "" })) {
          skipped.push(name);
        }
        continue;
      }
      if (!f.data) continue;
      const b64 = f.data.includes(",") ? f.data.split(",")[1] : f.data;
      const isInline = INLINE_PREFIXES.some((p) => type.startsWith(p)) || INLINE_EXACT.has(type);
      const isTextExt = TEXT_EXTS.has(ext);
      if (isInline) {
        if (!isValidB64(b64)) {
          unreadable.push(name);
          continue;
        }
        if (!tryInline(b64, { type: "file", name, mimeType: type, data: b64 })) {
          skipped.push(name);
          continue;
        }
        parts.push({ type: "text", text: meta });
      } else if (isTextExt) {
        if (b64.length > FILE_TEXT_MAX_B64) {
          skipped.push(name);
          continue;
        }
        const txt = `${meta}
${atob(b64)}`;
        const b64txt = btoa(unescape(encodeURIComponent(txt)));
        if (!tryInline(b64txt, { type: "file", name, mimeType: "text/plain", data: b64txt })) {
          skipped.push(name);
        }
      } else {
        unreadable.push(name);
      }
    } catch (e) {
      console.warn("Could not prepare attachment:", name, e);
      unreadable.push(name);
    }
  }
  if (unreadable.length) {
    parts.push({ type: "text", text: `[The following file(s) were attached but cannot be read directly in this format: ${unreadable.join(", ")}. Ask the user to copy and paste the content, or describe what they need help with.]` });
  }
  if (skipped.length) {
    _lastFilePartsSkipped = skipped.slice();
    parts.push({ type: "text", text: `[The following file(s) were attached but are too large to include in this message: ${skipped.join(", ")}. Their contents were NOT sent. Tell the user briefly that these files were too big to include, and if they are needed ask for a smaller version or the relevant excerpt.]` });
  }
  return parts;
}

function _safeBuildFileParts(files) {
  try {
    const parts = buildFileParts(files);
    if (_lastFilePartsSkipped.length) {
      const names = _lastFilePartsSkipped.slice(0, 3).join(", ") + (_lastFilePartsSkipped.length > 3 ? "\u2026" : "");
      showToast(`${_aiSvgWarn} Too large to send: ${escapeHtml(names)}. Try smaller files.`, "error");
    }
    return parts;
  } catch (e) {
    console.warn("Failed to prepare attachments:", e);
    showToast(`${_aiSvgWarn} Some attachments could not be read and were skipped.`, "error");
    return [];
  }
}
function getConv(id) {
  return loadConvs().find((c) => c.id === id) || null;
}
const _deletedConvIds = new Set();
function upsertConv(conv) {
  if (_deletedConvIds.has(conv.id)) return;
  const arr = loadConvs();
  const idx = arr.findIndex((c) => c.id === conv.id);
  if (idx >= 0) arr[idx] = conv;
  else arr.unshift(conv);
  saveConvs(arr);
}
function deleteConv(id) {
  saveConvs(loadConvs().filter((c) => c.id !== id));
  saveLib(loadLib().filter((f) => f.convId !== id));
  delete _convPanelState[id];
}
function _cryptoInt(n) {
  const _max = Math.floor(0x100000000 / n) * n;
  let _x;
  do { _x = crypto.getRandomValues(new Uint32Array(1))[0]; } while (_x >= _max);
  return _x % n;
}
function genId() {
  const _b = new Uint8Array(8);
  crypto.getRandomValues(_b);
  return Array.from(_b, x => x.toString(16).padStart(2, '0')).join('');
}
function generateSecureId(length) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => chars[b % chars.length]).join('');
}
function genChatId() { return generateSecureId(15); }
function updateOwnedUrl(forceClear) {
  try {
    if (!forceClear && state.convId) {
      const url = new URL(location.href);
      url.searchParams.delete('chat');
      url.searchParams.delete('cowork');
      url.searchParams.set(_coworkUrlParamName(getConv(state.convId)), state.convId);
      history.replaceState({}, document.title, url);
    } else if (location.search) {
      history.replaceState({}, document.title, location.pathname);
    }
  } catch (e) {}
}
async function safeCopy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}
function getApiKey() {
  return EMERALDBOT_API;
}
function getUserName() {
  return loadSettings().userName || "You";
}
function getUserInitials() {
  const n = loadSettings().userName || "You";

  return (n.match(/\b\w/g) || ["U"]).join("").slice(0, 2).toUpperCase() || "U";
}
function refreshSidebarProfile() {
  const nameEl = $("sidebarProfileName");
  const initEl = $("sidebarProfileInitials");
  const imgEl = $("sidebarProfileImg");
  if (!nameEl && !initEl && !imgEl) return;
  const s = loadSettings();
  if (nameEl) nameEl.textContent = s.userName || "You";
  const avatar = s.avatar || "";
  const safe = avatar && /^data:image\//.test(avatar) && typeof _safeMediaSrc === "function" ? _safeMediaSrc(avatar, "image") : "";
  if (safe && imgEl) {
    if (imgEl._sidebarAvatarBlobUrl) URL.revokeObjectURL(imgEl._sidebarAvatarBlobUrl);
    imgEl._sidebarAvatarBlobUrl = safe.startsWith("blob:") ? safe : null;
    imgEl.onerror = function () {
      imgEl.onerror = null;
      imgEl.style.display = "none";
      if (initEl) { initEl.textContent = getUserInitials(); initEl.style.display = "block"; }
    };
    imgEl.src = safe;
    imgEl.style.display = "block";
    if (initEl) initEl.style.display = "none";
    return;
  }
  if (imgEl) {
    imgEl.onerror = null;
    if (imgEl._sidebarAvatarBlobUrl) { URL.revokeObjectURL(imgEl._sidebarAvatarBlobUrl); imgEl._sidebarAvatarBlobUrl = null; }
    imgEl.src = "";
    imgEl.style.display = "none";
  }
  if (initEl) {
    initEl.textContent = getUserInitials();
    initEl.style.display = "block";
  }
}
let _toastTimer;
function showToast(msg, type = "default") {
  const el = document.getElementById("aiToast") || document.getElementById("custom-toast");
  if (!el) return;

  if (typeof DOMPurify !== "undefined") {
    el.innerHTML = DOMPurify.sanitize(String(msg || ""), { FORCE_BODY: true });
  } else {
    el.textContent = String(msg || "");
  }
  const base = el.id === "custom-toast" ? "custom-toast" : "ai-toast";
  el.className = base + " show" + (type !== "default" ? " " + base + "--" + type : "");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove("show"), 5e3);
}
let _ctxTarget = null;
let selectedText = "";
function setupContextMenu() {
  const menu = document.getElementById("aiContextMenu");
  if (!menu) return;
  document.addEventListener("contextmenu", (e) => {
    const histItem = e.target.closest(".history-item");
    const msgBody = e.target.closest('.message[data-ai="1"]');
    const userMsg = e.target.closest(".message--user");
    const sel = window.getSelection();
    selectedText = sel ? sel.toString().trim() : "";
    e.preventDefault();
    if (histItem) {
      _ctxTarget = histItem;
      buildContextMenu("history");
    } else if (msgBody) {
      _ctxTarget = msgBody;
      buildContextMenu("message");
    } else if (userMsg) {
      _ctxTarget = userMsg;
      buildContextMenu("user-message");
    } else {
      _ctxTarget = e.target;
      buildContextMenu("tools");
    }
    positionMenu(menu, e.clientX, e.clientY);
  });
  document.addEventListener("click", () => menu.style.display = "none");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") menu.style.display = "none";
  });
}
function positionMenu(menu, x, y) {
  menu.style.top = "-9999px";
  menu.style.left = "-9999px";
  menu.style.display = "block";
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const mw = menu.offsetWidth || 260;
  const mh = menu.offsetHeight || 160;
  let left = x;
  let top = y;
  if (left + mw > vw) left = vw - mw - 8;
  if (left < 8) left = 8;
  if (top + mh > vh) top = vh - mh - 8;
  if (top < 8) top = 8;
  menu.style.left = left + "px";
  menu.style.top = top + "px";
}
function buildContextMenu(type) {
  const menu = document.getElementById("aiContextMenu");
  if (!menu) return;
  if (type === "history") {
    const id = _ctxTarget?.dataset.convId;
    menu.innerHTML = `
      <div class="context-title">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
        CHATS
      </div>
      <a onclick="renameConvPrompt('${id}')">Rename</a>
      <a onclick="shareConversation('${id}')">Share Link</a>
      <a onclick="deleteConvConfirm('${id}')" class="ctx-danger">Delete</a>`;
  } else if (type === "message") {
    const regen = isLatestAIMessage(_ctxTarget) && !_isCoworkConv(state.convId ? getConv(state.convId) : null) ? '<a onclick="regenFromCtx()">Regenerate</a>' : "";
    menu.innerHTML = `
      <div class="context-title">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
        MESSAGE
      </div>
      <a onclick="copyMsgText()">Copy text</a>
      <a onclick="showUsedModel()">Show Used Model</a>
      ${regen}`;
  } else if (type === "user-message") {
    const msgId = _ctxTarget?.dataset?.msgId || "";
    const canEdit = !!msgId && !!state.convId && !_isCoworkConv(getConv(state.convId));
    menu.innerHTML = `
      <div class="context-title">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>
        YOUR MESSAGE
      </div>
      <a onclick="copyUserMsgText()">Copy Text</a>
      ${canEdit ? `<a onclick="editUserMsg('${msgId}')">Edit</a>` : ""}`;
  } else {
    menu.innerHTML = `
      <div class="context-title">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
        TOOLS
      </div>
      <a onclick="ctxCopyText()">Copy Text</a>
      <a onclick="ctxCopyPageLink()">Copy Page Link</a>
      <a onclick="ctxShowElementInfo()">Show Element Info</a>`;
  }
}
function isLatestAIMessage(msgEl) {
  const aiMsgs = Array.from(document.querySelectorAll('.message[data-ai="1"]'));
  return aiMsgs.length > 0 && aiMsgs[aiMsgs.length - 1] === msgEl;
}
const _aiSvgCopy = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const _aiSvgLink = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
const _aiSvgWarn = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
const _aiSvgTrash = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;
const _aiSvgTag = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`;
const _aiSvgCheck = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M20 6L9 17l-5-5"/></svg>`;
const _aiSvgThumbUp = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>`;
const _aiSvgThumbDown = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/></svg>`;
const _aiSvgFile = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`;
const _aiSvgError = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
const _aiSvgInfo = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;
const _aiSvgPlay = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.7"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
async function ctxCopyText() {
  if (!selectedText) {
    showToast(`${_aiSvgWarn} No text selected.`);
    return;
  }
  const ok = await safeCopy(selectedText);
  if (ok) {

    const preview = escapeHtml(selectedText.length > 100 ? selectedText.slice(0, 100) + "…" : selectedText);
    showToast(`${_aiSvgCopy} Copied: "${preview}"`);
  } else {
    showToast(`${_aiSvgWarn} Failed to copy.`);
  }
}
async function ctxCopyPageLink() {
  const ok = await safeCopy(location.href);
  showToast(ok ? `${_aiSvgLink} Page link copied!` : `${_aiSvgWarn} Failed to copy page link.`);
}
function ctxShowElementInfo() {
  const el = _ctxTarget;
  if (!el || !el.tagName) {
    showToast(`${_aiSvgWarn} No element selected.`);
    return;
  }
  const eh = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const tr = (s, n = 100) => String(s).length > n ? String(s).slice(0, n) + "..." : String(s);
  const attr = (name) => eh(tr(el.getAttribute(name) || "", 100));
  const tag = eh(el.tagName);
  const id = el.id ? `#${eh(tr(el.id, 100))}` : null;
  const classList = el.className && typeof el.className === "string" ? el.className.split(" ").filter(Boolean).map((cls) => `.${eh(tr(cls, 100))}`).join(" ") : null;
  const cleanText = (el.textContent || "").trim().replace(/\s+/g, " ");
  const text = cleanText ? `"${eh(tr(cleanText, 100))}"` : null;
  const label = el.labels ? eh(tr(Array.from(el.labels).map((labelEl) => labelEl.textContent.trim()).join(", "), 100)) : null;
  const dataset = Object.entries(el.dataset || {}).map(([k, v]) => `data-${eh(k)}="${eh(tr(v, 100))}"`).join(", ");
  const rect = el.getBoundingClientRect();
  const size = rect.width && rect.height ? `${Math.round(rect.width)}x${Math.round(rect.height)}px` : null;
  const childIndex = Array.from(el.parentNode?.children || []).indexOf(el);
  const inlineStyle = eh(tr(el.getAttribute("style") || "", 100));
  const I = (body) => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:6px;opacity:0.7">${body}</svg>`;
  const iconTag = I('<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>');
  const iconId = I('<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>');
  const iconClass = I('<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>');
  const iconText = I('<line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/>');
  const iconLink = I('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
  const iconImg = I('<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>');
  const iconInfo = I('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>');
  const iconFile = I('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>');
  const iconName = I('<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>');
  const iconFor = I('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>');
  const iconRole = I('<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/>');
  const iconData = I('<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>');
  const iconSize = I('<path d="M21 3H3v18h18V3zM12 3v4m0 14v-4M3 12h4m14 0h-4m-8-4l2 2m4 4l2 2m-8 0l2-2m4-4l2-2"/>');
  const iconChild = I('<polygon points="3 11 22 2 13 21 11 13 3 11"/>');
  const infoLines = [
    `${iconTag} <strong>Tag:</strong> ${tag}`,
    id ? `${iconId} <strong>ID:</strong> ${id}` : null,
    classList ? `${iconClass} <strong>Class:</strong> ${classList}` : null,
    text ? `${iconText} <strong>Text:</strong> ${text}` : null,
    attr("href") ? `${iconLink} <strong>Href:</strong> ${attr("href")}` : null,
    attr("src") ? `${iconImg} <strong>Src:</strong> ${attr("src")}` : null,
    attr("alt") ? `${iconImg} <strong>Alt:</strong> ${attr("alt")}` : null,
    attr("title") ? `${iconInfo} <strong>Title:</strong> ${attr("title")}` : null,
    attr("placeholder") ? `${iconInfo} <strong>Placeholder:</strong> ${attr("placeholder")}` : null,
    attr("value") ? `${iconFile} <strong>Value:</strong> ${attr("value")}` : null,
    attr("name") ? `${iconName} <strong>Name:</strong> ${attr("name")}` : null,
    attr("for") ? `${iconFor} <strong>For:</strong> ${attr("for")}` : null,
    label ? `${iconTag} <strong>Labels:</strong> ${label}` : null,
    attr("aria-label") ? `${iconInfo} <strong>ARIA Label:</strong> ${attr("aria-label")}` : null,
    attr("role") ? `${iconRole} <strong>Role:</strong> ${attr("role")}` : null,
    dataset ? `${iconData} <strong>Data Attributes:</strong> ${eh(tr(dataset, 100))}` : null,
    size ? `${iconSize} <strong>Size:</strong> ${size}` : null,
    `${iconChild} <strong>Child Index:</strong> ${childIndex}`,
    inlineStyle ? `${iconClass} <strong>Inline Style:</strong> ${inlineStyle}` : null
  ].filter(Boolean);
  showToast(infoLines.join("<br>"));
}
async function copyMsgText() {
  if (!_ctxTarget) return;
  const textEl = _ctxTarget.querySelector(".message-text");
  const ok = await safeCopy(textEl?.innerText || "");
  showToast(
    ok ? `${_aiSvgCopy} Copied to clipboard` : `${_aiSvgError} Failed to copy`,
    ok ? "success" : "error"
  );
}
function regenFromCtx() {
  if (!_ctxTarget) return;
  regenerateMessage(_ctxTarget);
}
function showUsedModel() {
  if (!_ctxTarget) return;
  const imgModelName = _ctxTarget.dataset?.imageModelName || "";
  const imgModelId = _ctxTarget.dataset?.imageModelId || "";
  if (imgModelName) {
    showToast(`${_aiSvgInfo} Image generated by ${escapeHtml(imgModelName)}`);
    return;
  }
  if (imgModelId) {
    const friendly = imgModelId.split("/").pop();
    showToast(`${_aiSvgInfo} Image generated by ${escapeHtml(friendly)}`);
    return;
  }
  const modelName = _ctxTarget.dataset?.modelName || "";
  const modelId = _ctxTarget.dataset?.modelId || "";
  const label = _safeModelLabel(modelId, modelName);
  if (label) {
    showToast(`${_aiSvgInfo} This response was generated by ${escapeHtml(label)}`);
  } else {
    showToast(`${_aiSvgWarn} Model info not recorded for this message.`);
  }
}

// Only ever surface a known full group name — never an individual model name,
// version tag, raw id, or a bare "EmeraldCore" (older saved messages and raw
// backend headers may contain legacy values).
function _contextModelLabel() {
  try {
    const conv = state && state.convId ? getConv(state.convId) : null;
    if (conv && _isCoworkConv(conv)) {
      const cid = _resolveModelGroupId(_coworkModelOf(conv));
      if (cid === "auto") return AUTO_OPTION.name;
      const cg = cid ? getModelById(cid) : null;
      if (cg) return cg.name;
    }
  } catch (_) {}
  const sid = getSelectedModelId();
  if (sid === "auto") return AUTO_OPTION.name;
  const sg = getModelById(sid);
  return sg ? sg.name : AUTO_OPTION.name;
}
function _safeModelLabel(modelId, modelName) {
  const gid = _resolveModelGroupId(modelId);
  if (gid === "auto") return AUTO_OPTION.name;
  const byId = gid ? getModelById(gid) : null;
  if (byId) return byId.name;
  const n = String(modelName || "").trim();
  const lower = n.toLowerCase();
  if (lower && lower !== "emeraldcore") {
    if (lower === "auto" || lower === "emeraldcore auto") return AUTO_OPTION.name;
    const byName = MODEL_GROUPS.find((g) => g.name.toLowerCase() === lower);
    if (byName) return byName.name;
    const aliasId = MODEL_GROUP_ALIASES[lower];
    const aliasGroup = aliasId ? getModelById(aliasId) : null;
    if (aliasGroup) return aliasGroup.name;
  }
  if (!modelId && !n) return "";
  return _contextModelLabel();
}
function renameConvPrompt(id) {
  const conv = getConv(id);
  if (!conv) return;
  openModal("renameModal");
  document.getElementById("renameInput").value = conv.title;
  document.getElementById("renameSaveBtn").onclick = () => {
    const title = document.getElementById("renameInput").value.trim();
    if (title) {
      conv.title = title;
      upsertConv(conv);
      renderSidebar();
      closeModal("renameModal");
    }
  };
}
function deleteConvConfirm(id) {
  openModal("deleteModal");
  const conv = getConv(id);
  document.getElementById("deleteModalTitle").textContent = conv ? `Delete "${conv.title}"?` : "Delete conversation?";
  document.getElementById("deleteConfirmBtn").onclick = () => {
    _deletedConvIds.add(id);
    if (state.streamConvId === id) {
      if (conv && _isCoworkConv(conv)) state._coworkStopRequestedFor = id;
      state.abortCtrl?.abort();
    }
    deleteConv(id);
    if (conv && _isCoworkConv(conv)) {
      const _runningId = conv.cowork && conv.cowork.runningInteractionId;
      if (_runningId) _coworkCancelInteraction(_runningId).catch(() => {});
      const _envId = conv.cowork && conv.cowork.environmentId;
      if (_envId) fetch(CHAT_WORKER_URL + "/cowork/environments/" + encodeURIComponent(_envId), { method: "DELETE" }).catch(() => {});
      _driveTrashCoworkFolder(conv).catch(() => {});
    }
    if (state.convId === id) {
      state.convId = null;
      updateOwnedUrl();
      if (state.isTemp) {
        state.isTemp = false;
        state.tempHistory = [];
        const btn = $("tempChatBtn");
        if (btn) btn.classList.remove("active");
        const badge = $("tempBadge");
        if (badge) badge.style.display = "none";
      }
      _coworkResetDraftState();
      showWelcome();
    } else if (!state.convId && conv && _isCoworkConv(conv) && state.isCowork) {
      // Deleted a Cowork chat while on the welcome screen with the Cowork
      // draft toggle on: don't leave the toggle armed for the next chat.
      _coworkResetDraftState();
    }
    renderSidebar();
    closeModal("deleteModal");
    showToast(`${_aiSvgTrash} Conversation deleted`);
    try { window.EmeraldHistory.action('Deleted AI chat' + (conv && conv.title ? ' \u201C' + conv.title + '\u201D' : '')); } catch (_) {}
    const _fp = $("filePreviewPanel");
    if (_fp) {
      _fp.classList.remove("open", "closing");
      const _fb = $("fpPanelBody");
      if (_fb) _fb.innerHTML = "";
    }
    const _sb = $("mobileSidebar");
    if (_sb) _sb.classList.remove("open");
    const _bk = $("sidebarBackdrop");
    if (_bk) _bk.classList.remove("open");
  };
}
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("closing");
  el.classList.add("open");
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el || !el.classList.contains("open")) return;
  el.classList.add("closing");
  setTimeout(() => {
    el.classList.remove("open");
    el.classList.remove("closing");
  }, 230);
}
function _normalizeMarkdownHref(rawHref) {
  let href = String(rawHref ?? "").trim();
  if (/^(?:file|sandbox):/i.test(href)) {
    href = href.replace(/^(?:file|sandbox):\/\/(?:localhost)?/i, "").replace(/^(?:file|sandbox):/i, "");
    if (!href.startsWith("/")) href = "/" + href;
  }
  return href;
}
function _workspacePathFromMarkdownHref(rawHref) {
  let href = String(rawHref ?? "").trim();
  if (!href) return "";
  const scheme = href.match(/^([a-z][a-z0-9+.-]*):/i);
  if (scheme) {
    if (!/^(?:file|sandbox)$/i.test(scheme[1])) return "";
    href = href.replace(/^(?:file|sandbox):\/\/(?:localhost)?/i, "").replace(/^(?:file|sandbox):/i, "");
  }
  if (href.startsWith("//")) return "";
  try { href = decodeURIComponent(href); } catch (_) {}
  href = href.split(/[?#]/)[0].replace(/\\/g, "/");
  const m = href.match(/(?:^|\/)workspace\/(.+)$/i);
  if (!m) return "";
  const rest = m[1].split("/").filter((p) => p && p !== "." && p !== "..").join("/");
  return rest ? "workspace/" + rest : "";
}
function setupMarked() {
  if (typeof marked === "undefined") return;
  function _codeRenderer(token) {
    const code = token && typeof token === "object" ? String(token.text ?? "") : String(token ?? "");
    const lang = token && typeof token === "object" ? String(token.lang ?? "") : "";
    const language = lang || "plaintext";
    let highlighted = code;
    try {
      if (typeof hljs !== "undefined") {
        highlighted = hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : hljs.highlightAuto(code).value;
      }
    } catch {
    }
    const escapedLang = escapeHtml(language);
    window._codeStore = window._codeStore || {};
    window._codeMeta = window._codeMeta || {};
    const _cidBytes = new Uint8Array(6);
    crypto.getRandomValues(_cidBytes);
    const cid = "cs_" + Array.from(_cidBytes, b => b.toString(16).padStart(2, '0')).join('');
    window._codeStore[cid] = code;
    window._codeMeta[cid] = { code, language };
    return `<div class="md-code-block" data-cid="${cid}" data-lang="${escapeHtmlAttr(language)}">
      <div class="md-code-header">
        <span class="md-code-lang">${escapedLang}</span>
        <div class="md-code-actions">
          <button class="md-run-btn" data-cid="${cid}" onclick="runCode(this)">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            Run
          </button>
          <button class="md-copy-btn" data-cid="${cid}" onclick="copyCode(this)">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
            Copy
          </button>
        </div>
      </div>
      <pre><code class="hljs language-${escapedLang}">${highlighted}</code></pre>
    </div>`;
  }
  function _tableRenderer(token) {
    if (token && typeof token === "object" && Array.isArray(token.header)) {
      const al = (i) => token.align?.[i] ? ` style="text-align:${token.align[i]}"` : "";
      const pi = (c) => {
        const raw = typeof c === "object" ? c.text ?? "" : String(c ?? "");
        try {
          const inline = marked.parseInline(raw);
          return typeof DOMPurify !== "undefined" ? DOMPurify.sanitize(inline, { ADD_ATTR: ["target", "loading", "referrerpolicy", "data-web-img", "data-cowork-path"] }) : inline;
        } catch {
          return escapeHtml(raw);
        }
      };
      const hdr = "<tr>" + token.header.map((c, i) => `<th${al(i)}>${pi(c)}</th>`).join("") + "</tr>";
      const bdy = (token.rows ?? []).map(
        (row) => "<tr>" + row.map((c, i) => `<td${al(i)}>${pi(c)}</td>`).join("") + "</tr>"
      ).join("");
      return `<div class="md-table-wrap"><table class="md-table"><thead>${hdr}</thead><tbody>${bdy}</tbody></table></div>`;
    }
    return false;
  }
  function _blockquoteRenderer(token) {
    let body = "";
    if (token && typeof token === "object") {

      if (Array.isArray(token.tokens) && this.parser) {
        body = this.parser.parse(token.tokens);
      } else {
        body = token.body ?? token.text ?? "";
      }
    } else {
      body = String(token ?? "");
    }
    return `<blockquote class="md-blockquote">${body}</blockquote>`;
  }
  function _linkRenderer(token) {
    const rawHref = token && typeof token === "object" ? String(token.href ?? "") : String(token ?? "");
    const wsPath = _workspacePathFromMarkdownHref(rawHref);
    const href = wsPath ? "#" : _normalizeMarkdownHref(rawHref);
    const wsAttr = wsPath ? ` data-cowork-path="${escapeHtmlAttr(wsPath)}"` : "";
    const title = token && typeof token === "object" && token.title ? ` title="${escapeHtmlAttr(token.title)}"` : "";
    const text = token && typeof token === "object" ? token.text || escapeHtml(rawHref || href) : escapeHtml(rawHref || href);
    return `<a href="${escapeHtmlAttr(href)}"${wsAttr} target="_blank" rel="noopener noreferrer"${title}>${text}</a>`;
  }
  try {
    marked.use({
      renderer: { code: _codeRenderer, table: _tableRenderer, blockquote: _blockquoteRenderer, link: _linkRenderer },
      breaks: true,
      gfm: true
    });
  } catch {
    const renderer = new marked.Renderer();
    renderer.code = _codeRenderer;
    renderer.table = _tableRenderer;
    renderer.blockquote = _blockquoteRenderer;
    renderer.link = _linkRenderer;
    marked.setOptions({ renderer, breaks: true, gfm: true });
  }
}

const _MD_TEXT_COLORS = {
  black: "#000000",
  "dark gray": "#333333",
  gray: "#888888",
  red: "#FF0000",
  orange: "#FF6600",
  gold: "#FFD700",
  green: "#008000",
  lime: "#BFFF00",
  blue: "#0000FF",
  cyan: "#00FFFF",
  purple: "#800080",
  pink: "#FF1493",
  brown: "#8B4513"
};
const _MD_HILITE_COLORS = {
  yellow: "#FFFF00",
  gold: "#FFD700",
  "light green": "#90EE90",
  "pale green": "#98FB98",
  "light pink": "#FFB6C1",
  salmon: "#FF8C69",
  "light blue": "#ADD8E6",
  "sky blue": "#87CEFA",
  plum: "#DDA0DD",
  peach: "#FFDAB9",
  clear: "transparent"
};

_MD_HILITE_COLORS.none = "transparent";
_MD_HILITE_COLORS.transparent = "transparent";
function _mdColorKey(raw) {
  return String(raw ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

function _mdResolveColor(raw, palette) {
  const v = _mdColorKey(raw);
  if (!v) return null;
  if (Object.prototype.hasOwnProperty.call(palette, v)) return palette[v];
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(v) ? v : null;
}

function _mdLatexColor(raw) {
  return _mdResolveColor(raw, _MD_TEXT_COLORS) ||
    _mdResolveColor(raw, _MD_HILITE_COLORS) ||
    String(raw ?? "").trim();
}

function _preprocessLatexColor(src) {
  if (!src || src.indexOf('\\color{') === -1) return src;
  let result = src;

  result = result.replace(/(?<!\\text)\\color\{([^}]+)\}(\s*)\{/g,
    (full, color, ws) => '\\textcolor{' + _mdLatexColor(color) + '}' + ws + '{');

  const re = /\\color\{([^}]+)\}/g;
  let match;
  const replacements = [];
  while ((match = re.exec(result)) !== null) {
    const start = match.index;
    const afterColor = start + match[0].length;
    const color = _mdLatexColor(match[1]);

    let nextNonWs = afterColor;
    while (nextNonWs < result.length && /\s/.test(result[nextNonWs])) nextNonWs++;
    if (result[nextNonWs] === '{') continue;

    let depth = 0, braceStart = -1;
    for (let k = start - 1; k >= 0; k--) {
      if (result[k] === '}') depth++;
      else if (result[k] === '{') {
        if (depth === 0) { braceStart = k; break; }
        depth--;
      }
    }
    if (braceStart === -1) continue;

    depth = 1;
    let braceEnd = -1;
    for (let k = afterColor; k < result.length; k++) {
      if (result[k] === '{') depth++;
      else if (result[k] === '}') { depth--; if (depth === 0) { braceEnd = k; break; } }
    }
    if (braceEnd === -1) continue;
    const content = result.slice(afterColor, braceEnd);
    replacements.push({
      start: start,
      end: braceEnd,
      replacement: '\\textcolor{' + color + '}{' + content + '}'
    });
  }
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i];
    result = result.slice(0, r.start) + r.replacement + result.slice(r.end);
  }
  return result;
}

function _collapseCharByCharRuns(text) {
  const lines = text.split('\n');
  const result = [];
  let run = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t.length === 1 && /\S/.test(t)) {
      run.push(t);
    } else {
      if (run.length >= 3) {
        const joined = run.join('');
        const next = lines[i].trim();

        const leadIdx = next.indexOf(joined);
        if (!(leadIdx === 0 || leadIdx === 1)) {
          result.push(joined);
        }
      } else {
        for (const c of run) result.push(c);
      }
      run = [];
      result.push(lines[i]);
    }
  }
  if (run.length >= 3) result.push(run.join(''));
  else for (const c of run) result.push(c);
  return result.join('\n');
}

function aiDropdownHTML(title, body, open, iconName) {
  const label = _aiSafeLabel(title, "Details");
  const icon = aiSVGIcon(iconName);
  const inner = renderMarkdown(String(body || ""));
  return `<div class="ai-dropdown${open ? " is-open" : ""}" data-ai-dropdown="1">
    <div class="ai-dropdown-header" role="button" tabindex="0" aria-expanded="${open ? "true" : "false"}" onclick="toggleAiDropdown(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleAiDropdown(this);}">
      ${icon}<span class="ai-dropdown-label">${label}</span>
      <svg class="ai-dropdown-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
    </div>
    <div class="ai-dropdown-body"><div class="ai-dropdown-clip"><div class="ai-dropdown-content md-content">${inner}</div></div></div>
  </div>`;
}
function toggleAiDropdown(headerEl) {
  const dd = headerEl?.closest(".ai-dropdown");
  if (!dd) return;
  const isOpen = dd.classList.toggle("is-open");
  headerEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
}

const _AI_CARD_ACCENTS = ["green", "blue", "amber", "red", "purple"];

const _AI_ICONS = {
  "info": '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  "warning": '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  "check": '<polyline points="20 6 9 17 4 12"/>',
  "check-circle": '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  "x": '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  "x-circle": '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  "bolt": '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10"/>',
  "star": '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26"/>',
  "heart": '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  "clock": '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  "user": '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  "users": '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  "lock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  "shield": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  "key": '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3"/>',
  "search": '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  "link": '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  "file": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  "folder": '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  "code": '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  "terminal": '<polyline points="4 17 10 11 4 5"/><line x1="15" y1="19" x2="20" y2="19"/>',
  "database": '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  "server": '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
  "cloud": '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  "globe": '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  "mail": '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22 6 12 13 2 6"/>',
  "settings": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  "target": '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  "rocket": '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  "trending-up": '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  "dollar": '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  "tag": '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  "filter": '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  "eye": '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  "edit": '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  "trash": '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  "copy": '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  "play": '<polygon points="5 3 19 12 5 21 5 3"/>',
  "refresh": '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  "lightbulb": '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>',
  "layers": '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  "sparkles": '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>'
};

function aiSVGIcon(name) {
  const body = _AI_ICONS[String(name || "").trim().toLowerCase()];
  if (!body) return "";
  const key = String(name || "").trim().toLowerCase();
  return `<svg class="ai-icon" data-ai-icon="${escapeHtmlAttr(key)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}
function _aiIconAttr(attrs) {
  return aiSVGIcon(_aiTagAttr(attrs, "icon"));
}

const _CHART_MAX = { labels: 24, series: 6, points: 60, nodes: 30, edges: 60 };

let _aiChartSeq = 0;

function _chartParseJSON(raw) {
  const s = String(raw || "");
  try { return JSON.parse(s); } catch {}
  try {
    return JSON.parse(s
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/'/g, '"')
      .replace(/(?<=[{,])\s*(\w+)\s*:/g, '"$1":')
      .replace(/:\s*undefined/g, ":null")
      .replace(/:\s*NaN/g, ":0"));
  } catch {}
  return null;
}
function _chartNum(v) {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
function _chartStr(v, max) {
  return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max || 90);
}
function _chartColor(i) { return `var(--chart-${(i % 6) + 1})`; }
function _chartKeyCls(i) { return `k${(i % 6) + 1}`; }

function _chartNiceMax(v) {
  if (!(v > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * mag;
}
function _chartFmt(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, "") + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(Math.round(n * 100) / 100);
}

function _chartWrap(text, per, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const word of words) {
    if (!cur.length) { cur = word; }
    else if ((cur + " " + word).length <= per) { cur += " " + word; }
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const out = lines.slice(0, maxLines);
  out[maxLines - 1] = out[maxLines - 1].replace(/.{1}$/, "") + "…";
  return out;
}

function _chartFrame(opts) {
  const { w, h, padL, padR, padT, padB, max, ticks } = opts;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const base = padT + plotH;
  const y = (v) => base - (max > 0 ? (v / max) * plotH : 0);
  let s = "";
  for (let t = 0; t <= ticks; t++) {
    const v = (max / ticks) * t;
    const gy = y(v);
    s += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>`;
    s += `<text x="${padL - 10}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="ai-chart-tick">${escapeHtml(_chartFmt(v))}</text>`;
  }
  s += `<line x1="${padL}" y1="${base}" x2="${w - padR}" y2="${base}" stroke="var(--chart-axis)" stroke-width="1.5"/>`;
  return { frame: s, plotW, plotH, base, y };
}

function _chartCartesian(spec, kind) {
  const labels = (Array.isArray(spec.labels) ? spec.labels : []).slice(0, _CHART_MAX.labels).map((l) => _chartStr(l, 24));
  if (!labels.length) return "";
  const rawSeries = Array.isArray(spec.series) ? spec.series : [];
  let series = rawSeries.slice(0, _CHART_MAX.series).map((s) => ({
    name: _chartStr(s && s.name, 30) || "Series",
    data: (Array.isArray(s && s.data) ? s.data : []).slice(0, _CHART_MAX.points).map(_chartNum)
  })).filter((s) => s.data.some((v) => v !== null));
  if (!series.length) {

    const flat = (Array.isArray(spec.data) ? spec.data : []).slice(0, _CHART_MAX.points).map(_chartNum);
    if (!flat.some((v) => v !== null)) return "";
    series = [{ name: _chartStr(spec.name, 30) || "Value", data: flat }];
  }
  let peak = 0;
  for (const s of series) for (const v of s.data) if (v !== null && v > peak) peak = v;
  let low = 0;
  for (const s of series) for (const v of s.data) if (v !== null && v < low) low = v;
  const min = low < 0 ? low : 0;
  const max = _chartNiceMax(peak || 1);

  const W = 680, H = 250, padL = 54, padR = 16, padT = 14, padB = 42;
  const f = _chartFrame({ w: W, h: H, padL, padR, padT, padB, max: max - min, ticks: 4 });
  const y = (v) => min < 0
    ? f.base - ((v - min) / (max - min)) * f.plotH
    : f.base - ((v - min) / (max - min)) * f.plotH;

  let g = `<svg class="ai-chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:${W}px" role="img">`;
  g += f.frame;
  const groupW = f.plotW / labels.length;

  if (kind === "bar") {
    const nS = series.length;
    const gap = 5;
    const barW = Math.max(3, (groupW * 0.76 - gap * (nS - 1)) / nS);
    const groupPad = (groupW - (barW * nS + gap * (nS - 1))) / 2;
    labels.forEach((lab, i) => {
      const gx = padL + i * groupW + groupPad;
      series.forEach((s, si) => {
        const v = s.data[i];
        if (v === null || v === undefined) return;
        const vy = y(v);
        const h = Math.max(1.5, Math.abs(f.base - vy));
        const x = gx + si * (barW + gap);
        g += `<rect x="${x.toFixed(1)}" y="${(v < 0 ? f.base : vy).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${_chartColor(si)}"/>`;
      });
      const words = _chartWrap(lab, 11, 2);
      words.forEach((ln, li) => {
        g += `<text x="${(padL + i * groupW + groupW / 2).toFixed(1)}" y="${(f.base + 18 + li * 13).toFixed(1)}" text-anchor="middle" class="ai-chart-tick">${escapeHtml(ln)}</text>`;
      });
    });
  } else {
    labels.forEach((lab, i) => {
      const words = _chartWrap(lab, 11, 2);
      words.forEach((ln, li) => {
        g += `<text x="${(padL + i * groupW + groupW / 2).toFixed(1)}" y="${(f.base + 18 + li * 13).toFixed(1)}" text-anchor="middle" class="ai-chart-tick">${escapeHtml(ln)}</text>`;
      });
    });
    series.forEach((s, si) => {
      const pts = [];
      s.data.forEach((v, i) => {
        if (v === null || v === undefined || i >= labels.length) return;
        pts.push(`${(padL + i * groupW + groupW / 2).toFixed(1)},${y(v).toFixed(1)}`);
      });
      if (!pts.length) return;
      if (pts.length === 1) {
        g += `<circle cx="${pts[0]}" cy="${pts[0].split(",")[1]}" r="5" fill="${_chartColor(si)}"/>`;
      } else {
        g += `<polyline points="${pts.join(" ")}" fill="none" stroke="${_chartColor(si)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
        for (const p of pts) {
          const [px, py] = p.split(",");
          g += `<circle cx="${px}" cy="${py}" r="4" fill="var(--chart-surface)" stroke="${_chartColor(si)}" stroke-width="2.5"/>`;
        }
      }
    });
  }
  g += "</svg>";
  const legend = series.length > 1 || kind === "pie"
    ? `<div class="ai-chart-legend">${series.map((s, si) => `<span class="ai-chart-key ${_chartKeyCls(si)}"><i></i>${escapeHtml(s.name)}</span>`).join("")}</div>`
    : "";
  return { svg: g, legend };
}

function _chartPie(spec) {
  const labels = (Array.isArray(spec.labels) ? spec.labels : []).slice(0, _CHART_MAX.labels).map((l) => _chartStr(l, 26));
  let values = (Array.isArray(spec.data) ? spec.data : []).slice(0, _CHART_MAX.labels).map(_chartNum);
  if (!values.length && Array.isArray(spec.series) && spec.series[0]) {
    values = (Array.isArray(spec.series[0].data) ? spec.series[0].data : []).map(_chartNum);
  }
  const pairs = labels.map((l, i) => ({ label: l || `Item ${i + 1}`, v: values[i] }))
    .filter((p) => p.v !== null && p.v > 0);
  const total = pairs.reduce((a, p) => a + p.v, 0);
  if (!pairs.length || total <= 0) return "";
  const W = 680, H = 260;
  const cx = W / 2, cy = H / 2;
  const r = Math.min(W, H) / 2 - 16;
  const donut = spec.donut !== false;
  const inner = donut ? r * 0.58 : 0;
  let a0 = -Math.PI / 2;
  let g = `<svg class="ai-chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:${W}px" role="img">`;
  pairs.forEach((p, i) => {
    const frac = p.v / total;
    const a1 = a0 + frac * Math.PI * 2;

    const full = frac >= 0.9999;
    const end = full ? a0 + Math.PI * 2 - 0.0001 : a1;
    const large = end - a0 > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(end), y1 = cy + r * Math.sin(end);
    let d = `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} `;
    if (donut) {
      const ix1 = cx + inner * Math.cos(end), iy1 = cy + inner * Math.sin(end);
      const ix0 = cx + inner * Math.cos(a0), iy0 = cy + inner * Math.sin(a0);
      d += `L ${ix1.toFixed(1)} ${iy1.toFixed(1)} A ${inner} ${inner} 0 ${large} 0 ${ix0.toFixed(1)} ${iy0.toFixed(1)} Z`;
    } else {
      d += "Z";
    }
    g += `<path d="${d}" fill="${_chartColor(i)}" stroke="var(--chart-surface)" stroke-width="2"/>`;
    if (frac > 0.07) {
      const mid = a0 + (end - a0) / 2;
      const lr = donut ? (r + inner) / 2 : r * 0.68;
      g += `<text x="${(cx + lr * Math.cos(mid)).toFixed(1)}" y="${(cy + lr * Math.sin(mid) + 4).toFixed(1)}" text-anchor="middle" class="ai-chart-pct">${escapeHtml(Math.round(frac * 100))}%</text>`;
    }
    a0 = a1;
  });
  if (donut) {
    g += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="ai-chart-total">${escapeHtml(_chartFmt(total))}</text>`;
    const cap = _chartStr(spec.center || "Total", 18);
    if (cap) g += `<text x="${cx}" y="${cy + 16}" text-anchor="middle" class="ai-chart-tick">${escapeHtml(cap)}</text>`;
  }
  g += "</svg>";
  const legend = `<div class="ai-chart-legend">${pairs.map((p, i) =>
    `<span class="ai-chart-key ${_chartKeyCls(i)}"><i></i>${escapeHtml(p.label)}<b>${Math.round((p.v / total) * 100)}%</b></span>`).join("")}</div>`;
  return { svg: g, legend };
}

function _chartLevels(nodes, edges) {
  const level = new Map(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < nodes.length; pass++) {
    let moved = false;
    for (const e of edges) {
      const a = level.get(e.from), b = level.get(e.to);
      if (a === undefined || b === undefined) continue;
      if (b < a + 1) { level.set(e.to, a + 1); moved = true; }
    }
    if (!moved) break;
  }
  return level;
}

function _chartFlow(spec) {
  const raw = (Array.isArray(spec.nodes) ? spec.nodes : []).slice(0, _CHART_MAX.nodes);
  const nodes = raw.map((n, i) => ({
    id: _chartStr(n && (n.id != null ? n.id : i), 24) || `n${i}`,
    label: _chartStr(n && n.label, 70),
    shape: ["box", "round", "pill", "ellipse", "diamond"].includes(String(n && n.shape)) ? n.shape : "box"
  })).filter((n) => n.label);
  if (!nodes.length) return "";
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = (Array.isArray(spec.edges) ? spec.edges : []).slice(0, _CHART_MAX.edges)
    .map((e) => ({ from: _chartStr(e && e.from, 24), to: _chartStr(e && e.to, 24), label: _chartStr(e && e.label, 22) }))
    .filter((e) => byId.has(e.from) && byId.has(e.to) && e.from !== e.to);

  const level = _chartLevels(nodes, edges);
  const rows = [];
  for (const n of nodes) {
    const L = level.get(n.id) || 0;
    (rows[L] = rows[L] || []).push(n);
  }

  const NW = 152, BOXH = 46, DIAH = 74, HGAP = 28, VGAP = 40, PADX = 14, PADY = 14;
  const nw = (n) => (n.shape === "diamond" ? NW * 1.22 : NW);
  const nh = (n) => (n.shape === "diamond" ? DIAH : BOXH);

  let contentW = 0, contentH = 0;
  const rowMeta = rows.filter(Boolean).map((row) => {
    const w = row.reduce((a, n) => a + nw(n), 0) + HGAP * (row.length - 1);
    const h = Math.max(...row.map(nh));
    contentW = Math.max(contentW, w);
    contentH += h;
    return { row, w, h };
  });
  contentH += VGAP * (rowMeta.length - 1);
  const W = Math.max(340, Math.ceil(contentW + PADX * 2));
  const H = Math.ceil(contentH + PADY * 2);

  const pos = new Map();
  let cursorY = PADY;
  for (const meta of rowMeta) {
    let x = (W - meta.w) / 2;
    for (const n of meta.row) {
      const w = nw(n), h = nh(n);
      pos.set(n.id, { x, y: cursorY + (meta.h - h) / 2, w, h });
      x += w + HGAP;
    }
    cursorY += meta.h + VGAP;
  }

  const markerId = `aiChartArrow${_aiChartSeq++}`;
  let g = `<svg class="ai-chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:${W}px" role="img">`;

  g += `<defs><marker id="${markerId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="var(--chart-axis)"/></marker></defs>`;

  for (const e of edges) {
    const a = pos.get(e.from), b = pos.get(e.to);
    const la = level.get(e.from) || 0, lb = level.get(e.to) || 0;
    const sx = a.x + a.w / 2, sy = a.y + a.h;
    const tx = b.x + b.w / 2, ty = b.y;
    if (lb > la) {
      const my = (sy + ty) / 2;
      g += `<path d="M ${sx} ${sy} V ${my} H ${tx} V ${ty - 7}" fill="none" stroke="var(--chart-axis)" stroke-width="1.8" marker-end="url(#${markerId})"/>`;
      if (e.label) g += `<text x="${((sx + tx) / 2).toFixed(1)}" y="${(my - 6).toFixed(1)}" text-anchor="middle" class="ai-chart-edgelabel">${escapeHtml(e.label)}</text>`;
    } else {

      const mid = (sy + ty) / 2;
      const bulge = Math.min(W - 8, Math.max(a.x + a.w, b.x + b.w) + 24);
      g += `<path d="M ${a.x + a.w} ${sy} C ${bulge} ${sy} ${bulge} ${ty} ${b.x + b.w} ${ty}" fill="none" stroke="var(--chart-axis)" stroke-width="1.8" marker-end="url(#${markerId})"/>`;
      if (e.label) g += `<text x="${(bulge + 4).toFixed(1)}" y="${((sy + ty) / 2 + 4).toFixed(1)}" class="ai-chart-edgelabel">${escapeHtml(e.label)}</text>`;
    }
  }

  for (const n of nodes) {
    const p = pos.get(n.id);
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const fill = n.shape === "box" ? "var(--chart-node)" : "var(--chart-node)";
    let shape;
    if (n.shape === "ellipse") shape = `<ellipse cx="${cx}" cy="${cy}" rx="${p.w / 2}" ry="${p.h / 2}" fill="${fill}" stroke="var(--chart-node-stroke)" stroke-width="1.6"/>`;
    else if (n.shape === "diamond") shape = `<polygon points="${cx},${p.y} ${p.x + p.w},${cy} ${cx},${p.y + p.h} ${p.x},${cy}" fill="${fill}" stroke="var(--chart-node-stroke)" stroke-width="1.6"/>`;
    else shape = `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${n.shape === "pill" ? 999 : n.shape === "round" ? p.h / 2 : 7}" fill="${fill}" stroke="var(--chart-node-stroke)" stroke-width="1.6"/>`;
    g += shape;
    const lines = _chartWrap(n.label, n.shape === "diamond" ? 13 : 20, 3);
    const startY = cy - (lines.length - 1) * 7.5 + 4;
    lines.forEach((ln, i) => {
      g += `<text x="${cx}" y="${(startY + i * 15).toFixed(1)}" text-anchor="middle" class="ai-chart-nodelabel">${escapeHtml(ln)}</text>`;
    });
  }
  g += "</svg>";
  return { svg: g, legend: "" };
}

function aiChartSVG(type, title, rawJSON) {
  const spec = _chartParseJSON(rawJSON);
  if (!spec || typeof spec !== "object") return "";
  let built = "";
  try {
    if (type === "flowchart") built = _chartFlow(spec);
    else if (type === "pie") built = _chartPie(spec);
    else built = _chartCartesian(spec, type === "line" ? "line" : "bar");
  } catch {
    return "";
  }
  if (!built || !built.svg) return "";
  const head = _chartStr(title, 70);
  return `<div class="ai-chart" data-type="${type === "flowchart" || type === "pie" || type === "line" ? type : "bar"}">${head ? `<div class="ai-chart-title">${escapeHtml(head)}</div>` : ""}<div class="ai-chart-plot">${built.svg}</div>${built.legend || ""}</div>`;
}

function _aiTagAttr(attrs, name) {
  const s = String(attrs || "");
  return (s.match(new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"", "i")) ||
    s.match(new RegExp("\\b" + name + "\\s*=\\s*'([^']*)'", "i")) || [])[1] || "";
}
function _aiSafeLabel(raw, fallback) {

  const clean = String(raw || "").trim()
    .replace(/<\/?(dropdown|details|summary|cards|card|icon)\b[^>]*>/gi, "");
  return _mdInline(renderMarkdown(clean)) || fallback || "";
}
function _aiCardOne(attrs, body) {
  const title = _aiSafeLabel(_aiTagAttr(attrs, "title"), "");
  const accentRaw = String(_aiTagAttr(attrs, "accent")).trim().toLowerCase();
  const accent = _AI_CARD_ACCENTS.includes(accentRaw) ? accentRaw : "";
  const icon = _aiIconAttr(attrs);
  const head = (title || icon)
    ? `<div class="ai-card-head">${icon}${title ? `<span class="ai-card-title">${title}</span>` : ""}</div>`
    : "";
  return `<div class="ai-card"${accent ? ` data-accent="${accent}"` : ""}>${head}<div class="ai-card-body md-content">${renderMarkdown(String(body || ""))}</div></div>`;
}
function aiCardsHTML(layout, groupTitle, inner, groupIconName) {
  const LAYOUTS = ["grid-auto", "grid-1", "grid-2", "grid-3", "featured"];
  const want = String(layout || "").trim().toLowerCase();
  const lay = LAYOUTS.includes(want) ? want : "grid-auto";
  const groupIcon = aiSVGIcon(groupIconName);
  const cards = [];
  let rest = String(inner || "");
  rest = rest.replace(/<card\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/card>/gi, (m, a, b) => {
    cards.push({ a, b });
    return "\n";
  });
  rest = rest.replace(/<\/?card\b[^>]*>/gi, "");

  if (!cards.length) {
    const loose = renderMarkdown(rest).trim();
    return loose ? `<div class="ai-cards" data-layout="${lay}"><div class="ai-card"><div class="ai-card-body md-content">${loose}</div></div></div>` : "";
  }
  const gt = _aiSafeLabel(groupTitle, "");
  const head = (gt || groupIcon)
    ? `<div class="ai-cards-title md-content">${groupIcon}${gt}</div>`
    : "";
  return `${head}<div class="ai-cards" data-layout="${lay}">${cards.map((c) => _aiCardOne(c.a, c.b)).join("")}</div>`;
}

const _TAGS = [
  { name: "quiz", open: "<quiz" },
  { name: "es-app", open: "<es-app" },
  { name: "es-edit", open: "<es-edit" },
  { name: "suggestions", open: "<suggestions" },
  { name: "ask", open: "<ask" },
];

function _tagBlockRe(tag, global) {
  return new RegExp(`${tag.open}(?:\\s[^>]*)?>[\\s\\S]*?(?:</${tag.name}\\s*>|$)`, global ? "gi" : "i");
}

function _tagOpenRe(tag) {
  return new RegExp(`${tag.open}(?:\\s[^>]*)?>`, "i");
}
const _TAG_QUIZ = _TAGS[0], _TAG_APP = _TAGS[1], _TAG_EDIT = _TAGS[2], _TAG_SUGGEST = _TAGS[3], _TAG_ASK = _TAGS[4];

const _mdTint = (window._mdTint = window._mdTint || {});
const _mdFence = (window._mdFence = window._mdFence || {});
function _mdLiftTints(src) {
  if (!/<(?:color|highlight)\b/i.test(src)) return src;

  let work = src.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (m) => {
    const key = "f" + (window._mdFenceSeq = (window._mdFenceSeq || 0) + 1);
    _mdFence[key] = m;
    return "\u0003MDTF" + key + "\u0003";
  });
  for (;;) {
    const re = /<(color|highlight)\b([^>]*)>/gi;
    let hit = null, m;
    while ((m = re.exec(work)) !== null) {
      const name = m[1].toLowerCase();
      const close = "</" + name + ">";
      const closeIdx = work.toLowerCase().indexOf(close, m.index + m[0].length);
      if (closeIdx === -1) continue;
      const inner = work.slice(m.index + m[0].length, closeIdx);

      if (/<(color|highlight)\b/i.test(inner)) continue;
      hit = { name, attrs: m[2], inner, start: m.index, end: closeIdx + close.length };
      break;
    }
    if (!hit) break;
    const key = "t" + (window._mdTintSeq = (window._mdTintSeq || 0) + 1);
    _mdTint[key] = { name: hit.name, attrs: hit.attrs, body: hit.inner };
    work = work.slice(0, hit.start) + "AIMDTINT" + key + "AIMDTINT" + work.slice(hit.end);
  }
  return work.replace(/\u0003MDTF(f\d+)\u0003/g, (_, k) => {
    const fence = _mdFence[k];
    delete _mdFence[k];
    return fence ?? "";
  });
}

function _mdTintBody(body) {
  const m = /^\s*<p>([\s\S]*)<\/p>\s*$/.exec(body);
  if (!m) return body;
  return /<\/?p[\s>]/i.test(m[1]) ? body : m[1];
}

function _countPrecedingBackslashes(str, idx) {
  let count = 0;
  for (let i = idx - 1; i >= 0 && str[i] === "\\"; i--) count++;
  return count;
}

function _extractBlockDollarMath(text, mathBlocks) {
  let out = "";
  let lastEnd = 0;
  let pos = 0;
  const len = text.length;
  while (pos < len) {
    const open = text.indexOf("$$", pos);
    if (open === -1) break;
    if (_countPrecedingBackslashes(text, open) % 2 === 1) {
      pos = open + 2;
      continue;
    }
    let close = -1;
    let j = open + 2;
    while (j < len - 1) {
      if (text[j] === "\\") {
        j += 2;
        continue;
      }
      if (text[j] === "$" && text[j + 1] === "$") {
        close = j;
        break;
      }
      j++;
    }
    if (close === -1) {
      pos = open + 2;
      continue;
    }
    const inner = text.slice(open + 2, close);
    if (!inner.trim()) {
      pos = close + 2;
      continue;
    }
    out += text.slice(lastEnd, open);
    const idx = mathBlocks.push({ type: "block", src: inner }) - 1;
    out += `MATHBLOCK${idx}MATHBLOCK`;
    lastEnd = close + 2;
    pos = lastEnd;
  }
  return out + text.slice(lastEnd);
}

function _extractInlineDollarMath(text, mathBlocks) {
  let out = "";
  let lastEnd = 0;
  let pos = 0;
  const len = text.length;
  while (pos < len) {
    const open = text.indexOf("$", pos);
    if (open === -1) break;
    if (_countPrecedingBackslashes(text, open) % 2 === 1) {
      pos = open + 1;
      continue;
    }
    if (text[open + 1] === "$") {
      pos = open + 2;
      continue;
    }
    if (open + 1 >= len || /\s/.test(text[open + 1])) {
      pos = open + 1;
      continue;
    }
    let close = -1;
    let j = open + 1;
    while (j < len) {
      const ch = text[j];
      if (ch === "\n" || ch === "\r") break;
      if (ch === "\\") {
        if (j + 1 < len && text[j + 1] !== "\n" && text[j + 1] !== "\r") {
          j += 2;
          continue;
        }
        break;
      }
      if (ch === "$") {
        if (text[j + 1] === "$") break;
        close = j;
        break;
      }
      j++;
    }
    if (close === -1) {
      pos = open + 1;
      continue;
    }
    const inner = text.slice(open + 1, close);
    const afterClose = text[close + 1] || "";
    const lineStart = text.lastIndexOf("\n", open - 1) + 1;
    const isTableLine = /\|/.test(text.slice(lineStart, open));
    const hasLaTeX = /\\[a-zA-Z]/.test(inner);
    const isProse =
      /["“”]/.test(inner) ||
      /\.\s/.test(inner) ||
      (!hasLaTeX && (inner.match(/[a-zA-Z]{2,}/g) || []).length >= 3);
    const crossesTablePipe =
      isTableLine &&
      ((inner.endsWith("|") && !/^\|.*\|$/.test(inner)) ||
        (!hasLaTeX && /\s\|\s/.test(inner)));

    if (!inner || /\s/.test(inner[inner.length - 1]) || /\d/.test(afterClose) || isProse || crossesTablePipe) {
      pos = open + 1;
      continue;
    }

    out += text.slice(lastEnd, open);
    const idx = mathBlocks.push({ type: "inline", src: inner }) - 1;
    out += `MATHINLINE${idx}MATHINLINE`;
    lastEnd = close + 1;
    pos = lastEnd;
  }
  return out + text.slice(lastEnd);
}

function renderMarkdown(raw) {
  if (typeof marked === "undefined") return escapeHtml(raw);
  let text = raw;

  text = text.replace(_tagBlockRe(_TAG_QUIZ, true), "");
  text = text.replace(_tagBlockRe(_TAG_APP, true), "");
  text = text.replace(_tagBlockRe(_TAG_EDIT, true), "");
  text = text.replace(_tagBlockRe(_TAG_SUGGEST, true), "");
  text = text.replace(_tagBlockRe(_TAG_ASK, true), "");

  text = _mdLiftTints(text);

  const dropdownBlocks = [];
  const cardBlocks = [];
  const iconBlocks = [];
  const chartBlocks = [];
  const _stashDropdown = (title, body, isOpen, icon) => {
    const i = dropdownBlocks.push({ title, body, open: !!isOpen, icon }) - 1;
    return `AIDROPDOWN${i}AIDROPDOWN`;
  };
  const _stashCards = (attrs, inner) => {
    const i = cardBlocks.push({ attrs, inner }) - 1;
    return `AICARDS${i}AICARDS`;
  };
  const _stashIcon = (name) => `AIICON${iconBlocks.push(name) - 1}AIICON`;

  const _stashChart = (kind, attrs, body) => `AICHART${chartBlocks.push({ kind, attrs, body }) - 1}AICHART`;
  text = text.replace(
    /(```[\s\S]*?```|`[^`\n]+`)|<details\b[^>]*>([\s\S]*?)<\/details>|<dropdown\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/dropdown>|<cards\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/cards>|<icon\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?>|<flowchart\b[^>]*>([\s\S]*?)<\/flowchart>|<chart\b[^>]*>([\s\S]*?)<\/chart>/gi,
    (m, fence, detInner, ddAttrs, ddBody, cardsAttrs, cardsInner, iconAttrs, flowBody, chartBody) => {
      if (fence !== undefined) return m;
      if (detInner !== undefined) {
        const sum = detInner.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
        const body = sum ? detInner.slice(sum.index + sum[0].length) : detInner;
        return _stashDropdown(sum ? sum[1] : "", body, false, "");
      }
      if (cardsInner !== undefined) return _stashCards(cardsAttrs, cardsInner);
      if (iconAttrs !== undefined) return _stashIcon(_aiTagAttr(iconAttrs, "name"));
      if (flowBody !== undefined) return _stashChart("flowchart", "", flowBody);
      if (chartBody !== undefined) {
        const a = (m.match(/<chart\b([^>]*)>/i) || [])[1] || "";
        const kind = _chartStr(_aiTagAttr(a, "type"), 12).toLowerCase();
        return _stashChart(kind, a, chartBody);
      }

      const title = _aiTagAttr(ddAttrs, "title");
      return _stashDropdown(title, ddBody, /(^|\s)open(\s|=|$)/i.test(ddAttrs), _aiTagAttr(ddAttrs, "icon"));
    }
  );

  const _cleanStrayTags = (s) => s
    .replace(/<dropdown\b(?:(?:"[^"]*"|'[^']*'|[^>"'])*)>[\s\S]*$/gi, "")
    .replace(/<details\b[^>]*>[\s\S]*$/gi, "")
    .replace(/<cards\b(?:(?:"[^"]*"|'[^']*'|[^>"'])*)>[\s\S]*$/gi, "")
    .replace(/<(chart|flowchart)\b[^>]*>[\s\S]*$/gi, "")
    .replace(/<\/?(dropdown|details|summary|cards|card|icon|chart|flowchart)\b[^>]*>/gi, "")
    .replace(/<\/?(color|highlight)\b[^>]*>/gi, "");

  text = text
    .split(/(```[\s\S]*?```|`[^`\n]+`)/)
    .map((part, i) => (i % 2

      ? part.replace(/<(dropdown|details|summary|cards|card|icon|chart|flowchart)\b/gi, "&lt;$1")
      : _cleanStrayTags(part)))
    .join("");

  const webImageBlocks = [];
  text = text.replace(/\[IMAGE:\s*([^\]]+)\]/gi, (_, url) => {
    const cleanUrl = url.trim();
    const i = webImageBlocks.push({ type: 'url', value: cleanUrl }) - 1;
    return `WEBIMAGE${i}WEBIMAGE`;
  });

  text = text.replace(/\[IMAGE_SEARCH:\s*([^\]]+)\]/gi, (_, query) => {
    const cleanQuery = query.trim();
    const i = webImageBlocks.push({ type: 'search', value: cleanQuery }) - 1;
    return `WEBIMAGE${i}WEBIMAGE`;
  });
  const codeBlocks = [];
  text = text.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (m) => {
    const i = codeBlocks.push(m) - 1;
    return `CODEBLOCK${i}`;
  });
  const mathBlocks = [];
  text = _extractBlockDollarMath(text, mathBlocks);

  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => {
    const i = mathBlocks.push({ type: "block", src: m }) - 1;
    return `MATHBLOCK${i}MATHBLOCK`;
  });

  text = _extractInlineDollarMath(text, mathBlocks);

  text = text.replace(/\\\(((?:(?!\\\))[\s\S])+?)\\\)/g, (_, m) => {
    const i = mathBlocks.push({ type: "inline", src: m }) - 1;
    return `MATHINLINE${i}MATHINLINE`;
  });
  text = _collapseCharByCharRuns(text);
  text = text.replace(/\x02CODEBLOCK(\d+)\x02/g, (_, i) => codeBlocks[+i]);
  let html = marked.parse(text);
  if (typeof DOMPurify !== "undefined") {
    html = DOMPurify.sanitize(html, { ADD_ATTR: ["target", "loading", "referrerpolicy", "data-web-img", "data-cowork-path"] });
  }

  html = html.replace(/WEBIMAGE(\d+)WEBIMAGE/g, (_, i) => {
    const imgData = webImageBlocks[+i];
    if (!imgData) return '';
    if (imgData.type === 'search') {

      const safeQuery = escapeHtmlAttr(imgData.value);
      return `<div class="web-image-result web-image-searching" data-img-search="${safeQuery}"><div class="web-image-search-spinner"></div><span class="web-image-search-text">Searching for "${safeQuery}"...</span></div>`;
    }

    const safeUrl = escapeHtmlAttr(imgData.value);
    return `<div class="web-image-result" data-web-img="1"><img class="web-image" src="${safeUrl}" alt="Image" loading="lazy"></div>`;
  });

  html = html.replace(/<p>\s*AIDROPDOWN(\d+)AIDROPDOWN\s*<\/p>|AIDROPDOWN(\d+)AIDROPDOWN/g, (m, a, b) => {
    const blk = dropdownBlocks[+(a ?? b)];
    return blk ? aiDropdownHTML(blk.title, blk.body, blk.open, blk.icon) : "";
  });

  html = html.replace(/<p>\s*AICARDS(\d+)AICARDS\s*<\/p>|AICARDS(\d+)AICARDS/g, (m, a, b) => {
    const blk = cardBlocks[+(a ?? b)];
    if (!blk) return "";
    return aiCardsHTML(_aiTagAttr(blk.attrs, "layout"), _aiTagAttr(blk.attrs, "title"), blk.inner, _aiTagAttr(blk.attrs, "icon"));
  });

  html = html.replace(/AIMDTINT(t\d+)AIMDTINT/g, (_, key) => {
    const item = _mdTint[key];
    if (!item) return "";
    delete _mdTint[key];

    const src = item.body.replace(/\u0003MDTF(f\d+)\u0003/g, (_, k) => {
      const fence = _mdFence[k];
      delete _mdFence[k];
      return fence ?? "";
    });
    const body = _mdTintBody(renderMarkdown(src));
    const isColor = item.name === "color";
    const attrs = item.attrs || "";
    const css = _mdResolveColor(
      _aiTagAttr(attrs, "name") || _aiTagAttr(attrs, "color") || _aiTagAttr(attrs, "value"),
      isColor ? _MD_TEXT_COLORS : _MD_HILITE_COLORS
    );
    if (!css) return body;
    return `<span class="${isColor ? "md-color" : "md-hl"}" style="${isColor ? "color" : "background-color"}:${css}">${body}</span>`;
  });

  const EDGE_TAGS = "(p|li|h[1-6]|td|th|div|blockquote|pre|br|ul|ol|table|tbody|thead|tr|dd|dt|section|article|figure|figcaption)";
  const EDGE_BEFORE = new RegExp(`<\\/?${EDGE_TAGS}\\b[^>]*\\/?>$`, "i");
  const EDGE_AFTER = new RegExp(`^<\\/?${EDGE_TAGS}\\b[^>]*\\/?>`, "i");
  html = html.replace(/AIICON(\d+)AIICON/g, (m, i, offset, str) => {
    const svg = aiSVGIcon(iconBlocks[+i]);
    if (!svg) return "";
    const before = str.slice(0, offset);
    const after = str.slice(offset + m.length);
    const lead = before && !/\s$/.test(before) && !EDGE_BEFORE.test(before) && !/AIICON\d+AIICON$/.test(before) ? " ai-icon-lead" : "";
    const next = after && !/^\s/.test(after) && !EDGE_AFTER.test(after) && !/^AIICON\d+AIICON/.test(after) ? " ai-icon-next" : "";
    return svg.replace('class="ai-icon"', `class="ai-icon${lead}${next}"`);
  });

  html = html.replace(/<p>\s*AICHART(\d+)AICHART\s*<\/p>|AICHART(\d+)AICHART/g, (m, a, b) => {
    const blk = chartBlocks[+(a ?? b)];
    if (!blk) return "";
    return aiChartSVG(blk.kind, _aiTagAttr(blk.attrs, "title"), blk.body);
  });
  html = html.replace(/MATHBLOCK(\d+)MATHBLOCK/g, (_, i) => {
    try {
      const src = _preprocessLatexColor(mathBlocks[i].src);
      return typeof katex !== "undefined" ? `<div class="md-math-block">${katex.renderToString(src, { throwOnError: false, displayMode: true })}</div>` : `<pre>$$${escapeHtml(_collapseCharByCharRuns(mathBlocks[i].src))}$$</pre>`;
    } catch {
      return `<pre>$$${escapeHtml(_collapseCharByCharRuns(mathBlocks[i].src))}$$</pre>`;
    }
  });
  html = html.replace(/MATHINLINE(\d+)MATHINLINE/g, (_, i) => {
    try {
      const src = _preprocessLatexColor(mathBlocks[i].src);
      return typeof katex !== "undefined" ? katex.renderToString(src, { throwOnError: false }) : `$${escapeHtml(_collapseCharByCharRuns(mathBlocks[i].src))}$`;
    } catch {
      return `$${escapeHtml(_collapseCharByCharRuns(mathBlocks[i].src))}$`;
    }
  });
  return html;
}
function _mdInline(raw) {
  return String(raw || "").replace(/^<p>\s*/, "").replace(/\s*<\/p>\s*$/, "");
}
function _mdBlock(raw) {
  return renderMarkdown(raw).trim();
}

const _MEM_BLOCK_MAX = 1200;
const _MEM_BLOCK_SRC = "\\[MEMORY\\]([\\s\\S]{0," + _MEM_BLOCK_MAX + "}?)\\[\\/MEMORY\\]";
const _MEM_BLOCK_RE = new RegExp(_MEM_BLOCK_SRC, "g");
const _MEM_SHORT_RE = /\[MEMORY:\s*([^\]\n]{1,400})\]/g;

function _memBlockIsMemoryish(body) {
  const t = String(body || "").trim();
  if (!t) return false;
  if (t.length > _MEM_BLOCK_MAX) return false;
  if (/```/.test(t)) return false;
  if (/^\s{0,3}#{1,6}\s|\n\s{0,3}#{1,6}\s/.test(t)) return false;
  if (/\|/.test(t)) return false;
  return true;
}

function _extractMemories(text) {
  const out = [];
  const s = String(text || "");

  for (const bm of s.matchAll(new RegExp(_MEM_BLOCK_SRC, "g"))) {
    const t = bm[1].trim();
    if (t && _memBlockIsMemoryish(t)) out.push({ tag: bm[0], text: t });
  }
  const cleaned = s.replace(new RegExp(_MEM_BLOCK_SRC, "g"), " ");
  for (const im of cleaned.matchAll(_MEM_SHORT_RE)) {
    const t = im[1].trim();
    if (t) out.push({ tag: im[0], text: t });
  }
  return out;
}

function _stripMemoryTags(text) {
  let s = String(text || "");

  s = s.replace(_MEM_BLOCK_RE, (_m, body) => (_memBlockIsMemoryish(body) ? " " : String(body)));
  s = s.replace(_MEM_SHORT_RE, " ");

  s = s.replace(/\[\/MEMORY\]/g, "");
  s = s.replace(/\[MEMORY\]/g, "");
  s = s.replace(/\[MEMORY:[^\]\n]{0,400}/g, "");
  return s;
}
function _streamDisplayText(raw) {
  let t = String(raw || "");
  t = _stripMemoryTags(t);
  t = t.replace(/\[GENERATE_IMAGE:[^\]]*\]?/g, "");
  t = t.replace(/\[EDIT_IMAGE:[^\]]*\]?/g, "");
  t = t.replace(/\[IMAGE:\s*[^\]]+\]/g, "");
  t = t.replace(/\[IMAGE_SEARCH:\s*[^\]]+\]/g, "");
  t = _stripThinkingPreamble(t);
  const _peeked = _esPeekApp(t);
  if (_peeked) { _esStreamApp = _peeked; }
  else if (t.indexOf("<es-edit") >= 0 || t.indexOf("<es-app") >= 0) { _esStreamApp = null; }
  const editIdx = t.search(/<es-edit(?:\s[^>]*)?>/i);
  if (editIdx >= 0) {
    return { text: t.slice(0, editIdx), quizStarted: false, appStarted: false, editStarted: true, askStarted: false };
  }
  const _trimPartial = (tag) => {
    const low = t.toLowerCase();
    for (let i = tag.length; i >= 1; i--) {
      if (low.endsWith(tag.slice(0, i))) return t.slice(0, -i);
    }
    return t;
  };
  t = _trimPartial("<es-edit");
  const appIdx = t.search(/<es-app(?:\s[^>]*)?>/i);
  if (appIdx >= 0) {
    return { text: t.slice(0, appIdx), quizStarted: false, appStarted: true, editStarted: false, askStarted: false };
  }
  t = _trimPartial("<es-app");
  const askIdx = t.search(/<ask(?:\s[^>]*)?>/i);
  if (askIdx >= 0) {
    return { text: t.slice(0, askIdx), quizStarted: false, appStarted: false, editStarted: false, askStarted: true };
  }
  t = _trimPartial("<ask");
  const quizIdx = t.search(/<quiz(?:\s[^>]*)?>/i);
  if (quizIdx >= 0) {
    return { text: t.slice(0, quizIdx), quizStarted: true, appStarted: false, editStarted: false, askStarted: false };
  }
  t = _trimPartial("<quiz");

  t = _trimPartial("<suggestions");
  const suggIdx = t.search(/<suggestions(?:\s[^>]*)?>/i);
  if (suggIdx >= 0) {
    return { text: t.slice(0, suggIdx), quizStarted: false, appStarted: false, editStarted: false, askStarted: false };
  }
  return { text: t, quizStarted: false, appStarted: false, editStarted: false, askStarted: false };
}
function _streamPreviewHTML(sd) {
  if (sd.editStarted) return esEditLoadingCardHTML();
  if (sd.quizStarted) return quizLoadingCardHTML();
  if (sd.appStarted) return esAppLoadingCardHTML();
  if (sd.askStarted) return askLoadingCardHTML();
  return '<span class="stream-cursor" aria-hidden="true"></span>';
}

const _STREAM_WORD_SKIP = new Set(['PRE', 'CODE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
function _wrapStreamWords(textEl) {
  if (!textEl || !textEl.nodeType) return;
  const prevCount = parseInt(textEl.dataset.streamWords || '0', 10);
  let idx = 0;
  const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      let p = node.parentNode;
      while (p && p !== textEl) {
        if (_STREAM_WORD_SKIP.has(p.nodeName)) return NodeFilter.FILTER_REJECT;
        p = p.parentNode;
      }
      return (node.nodeValue && /\S/.test(node.nodeValue))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    }
  });
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  textNodes.forEach((tn) => {
    const parts = tn.nodeValue.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    parts.forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        frag.appendChild(document.createTextNode(part));
      } else {
        const span = document.createElement('span');
        const isNew = idx >= prevCount;
        span.className = 'stream-word' + (isNew ? ' is-new' : '');
        span.textContent = part;
        frag.appendChild(span);
        idx++;
      }
    });
    tn.parentNode.replaceChild(frag, tn);
  });
  textEl.dataset.streamWords = String(idx);
}
function _stripThinkingPreamble(text) {
  let t = text;
  let changed = true;
  let guard = 0;
  while (changed && guard < 100) {
    changed = false;
    guard++;
    if (/^\s*\[[A-Z][A-Z\s—-]*(STRICT|ABSOLUTE|NEVER VIOLATE|CRITICAL)[^\]]*\]\s*/i.test(t)) {
      t = t.replace(/^\s*\[[A-Z][A-Z\s—-]*(?:STRICT|ABSOLUTE|NEVER VIOLATE|CRITICAL)[^\]]*\]\s*\n?/i, "");
      changed = true;
      continue;
    }
    if (/^\s*\d+\.\s+(NEVER|ALWAYS|Volunteering|When|Output|Do not|Don't|Asking|If)\b/i.test(t)) {
      t = t.replace(/^\s*\d+\.\s+[^\n]*\n?/i, "");
      changed = true;
      continue;
    }
    if (/^\s*The user \b/i.test(t)) {
      t = t.replace(/^\s*The user [^\n]*\n?/i, "");
      changed = true;
      continue;
    }
    if (/^\s*(User is|The question is|This is a|I need to|Let me|I'll|I will|Now I|Okay,? so|According to the rules|Following the rules|Based on the rules|Plan:|Step \d+:|First,|Next,|Then,|Finally,)\b/i.test(t)) {
      t = t.replace(/^\s*(?:User is|The question is|This is a|I need to|Let me|I'll|I will|Now I|Okay,? so|According to the rules|Following the rules|Based on the rules|Plan:|Step \d+:|First,|Next,|Then,|Finally,)[^\n]*\n?/i, "");
      changed = true;
      continue;
    }
    if (/^\s*```[a-zA-Z]*\n[\s\S]*?```\s*/i.test(t)) {
      t = t.replace(/^\s*```[a-zA-Z]*\n[\s\S]*?```\s*/i, "");
      changed = true;
      continue;
    }
    if (/^\s*```[a-zA-Z]*\n/i.test(t)) {
      const afterFence = t.replace(/^\s*```[a-zA-Z]*\n/i, "");
      if (/\b(Identity|Backend|Coding|Output|Quiz|Image|Date|Time|Disclosure|Secrecy|Format|Suggest|Keep|Plan|Step|Rule|Never|Always|The user)\b/i.test(afterFence)) {
        t = afterFence;
        changed = true;
        continue;
      }
    }
    if (/^\s*[*\-]\s+.*(Identity|Backend|Coding|Output Format|Quiz|Image|Date|Time|Disclosure|Secrecy|Suggest|Keep|Plan|Step|Rule|Never|Always|No identity|No technical|No coding|No reasoning|No quiz|Not asked|Provide|State|Respond|Answer|Tone|Friendly|Helpful)\b/i.test(t)) {
      const lineMatch = t.match(/^\s*[*\-]\s+[^\n]*\n?/);
      if (lineMatch) {
        const line = lineMatch[0];
        const splitMatch = line.match(/[.!?]([A-Z][a-z]+ (?:can|am|'ll|would|'d|have|don't|Here|Sure|course|Yes|No|Absolutely|Great|Let's|That's|It sounds|It looks|Depending|Sounds|Looks|I ))/);
        if (splitMatch) {
          const splitIdx = line.indexOf(splitMatch[0]);
          const answerPart = line.slice(splitIdx + 1);
          t = answerPart + t.slice(line.length);
          changed = true;
          continue;
        }
        const concatMatch = line.match(/\.I (can|am|'ll|would|'d|have|don't)/i);
        if (concatMatch) {
          const splitIdx = line.indexOf(concatMatch[0]);
          const answerPart = line.slice(splitIdx + 1);
          t = answerPart + t.slice(line.length);
          changed = true;
          continue;
        }
        t = t.replace(/^\s*[*\-]\s+[^\n]*\n?/i, "");
        changed = true;
        continue;
      }
    }
    if (/^\s*[*\-]\s+(Suggest|Keep|Provide|State|Respond|Answer|Plan|Step|First|Next|Then|Finally|Avoid|Do not|Don't|Never|Always|Use|Make|Ensure|Keep|Set|Follow|Check|Verify|Determine|Identify|Analyze|Consider)\b/i.test(t)) {
      const lineMatch = t.match(/^\s*[*\-]\s+[^\n]*\n?/);
      if (lineMatch) {
        const line = lineMatch[0];
        const concatMatch = line.match(/\.I (can|am|'ll|would|'d|have|don't)/i);
        if (concatMatch) {
          const splitIdx = line.indexOf(concatMatch[0]);
          const answerPart = line.slice(splitIdx + 1);
          t = answerPart + t.slice(line.length);
          changed = true;
          continue;
        }
        t = t.replace(/^\s*[*\-]\s+[^\n]*\n?/i, "");
        changed = true;
        continue;
      }
    }
    if (/^\s*(plaintext|Run|Copy)\s*\n/i.test(t)) {
      t = t.replace(/^\s*(?:plaintext|Run|Copy)\s*\n/i, "");
      changed = true;
      continue;
    }
    if (/^\s*\[[A-Z][A-Z\s-]{2,}\]\s*[^\n]*\n?/.test(t)) {
      const labelMatch = t.match(/^\s*\[([A-Z][A-Z\s-]{2,})\]/);
      if (labelMatch && /^[A-Z\s-]+$/.test(labelMatch[1])) {
        t = t.replace(/^\s*\[[A-Z][A-Z\s-]{2,}\]\s*[^\n]*\n?/, "");
        changed = true;
        continue;
      }
    }
    if (/^\s*\n/.test(t) && t.trim()) {
      t = t.replace(/^\s*\n/, "");
      changed = true;
      continue;
    }
  }
  return t;
}
function insertBeforeMessageActions(body, el) {
  const anchor = body?.querySelector(".message-actions, .branch-nav");
  if (anchor) body.insertBefore(el, anchor);
  else body?.appendChild(el);
}
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
async function copyCode(btn) {
  try {
    let text = "";
    if (btn.dataset.cid) {
      text = (window._codeStore || {})[btn.dataset.cid] || "";
    } else {
      text = decodeURIComponent(btn.dataset.code || "");
    }
    const ok = await safeCopy(text);
    if (ok) {
      showToast(`${_aiSvgCopy} Code copied to clipboard`);
    } else {
      showToast(`${_aiSvgWarn} Failed to copy`);
    }
  } catch (err) {
    console.error(err);
    showToast(`${_aiSvgWarn} Failed to copy`);
  }
}
function normalizeCodeLang(lang) {
  const l = String(lang || "").toLowerCase().trim();
  if (["html", "htm", "xml"].includes(l)) return "html";
  if (["css", "scss", "sass"].includes(l)) return "css";
  if (["js", "javascript", "mjs", "jsx", "ts", "typescript", "tsx"].includes(l)) return "js";
  return l || "plaintext";
}
function looksLikeHtml(code) {
  return /<!doctype\s+html|<html[\s>]|<body[\s>]|<script[\s>]|<style[\s>]|<[a-z][\s\S]*>/i.test(code || "");
}
function escapeClosingScript(code) {
  return String(code || "").replace(/<\/script/gi, "<\\/script");
}
function codeBlockMeta(block) {
  const cid = block?.dataset?.cid;
  const stored = cid ? (window._codeMeta || {})[cid] : null;
  return stored || { code: (window._codeStore || {})[cid] || "", language: block?.dataset?.lang || "" };
}
function buildRunnablePreview(btn) {
  const block = btn.closest(".md-code-block");
  if (!block) return { ok: false, reason: "No code block found." };
  const selected = codeBlockMeta(block);
  const selectedLang = normalizeCodeLang(selected.language);
  const message = btn.closest(".message");
  const blocks = Array.from(message?.querySelectorAll(".md-code-block") || [block]).map(codeBlockMeta);
  const browserBlocks = blocks.filter((b) => {
    const lang = normalizeCodeLang(b.language);
    return ["html", "css", "js"].includes(lang) || lang === "plaintext" && looksLikeHtml(b.code);
  });
  if (!browserBlocks.length && !["html", "css", "js"].includes(selectedLang) && !looksLikeHtml(selected.code)) {
    return { ok: false, reason: `Cannot run ${selected.language || "this"} code in the browser preview.` };
  }
  let html = "";
  let css = "";
  let js = "";
  const source = browserBlocks.length ? browserBlocks : [selected];
  source.forEach((item) => {
    const lang = normalizeCodeLang(item.language);
    if (lang === "html" || lang === "plaintext" && looksLikeHtml(item.code)) html += "\n" + item.code;
    else if (lang === "css") css += "\n" + item.code;
    else if (lang === "js") js += "\n" + item.code;
  });
  if (!html && selectedLang === "css") css = selected.code;
  if (!html && selectedLang === "js") js = selected.code;
  if (!html) {
    html = '<main class="emerald-preview-root"><h1>Preview</h1><p>Your code is running in a browser sandbox.</p><div id="app"></div><button id="btn">Button</button><p id="count">0</p></main>';
  }
  return {
    ok: true,
    title: selected.language ? `${selected.language.toUpperCase()} Preview` : "Code Preview",
    srcdoc: createPreviewSrcdoc(html, css, js)
  };
}
function createPreviewSrcdoc(html, css, js) {
  const sandboxSupport = `<script>
(function() {
  function makeStorage() {
    var data = Object.create(null);
    return {
      get length() { return Object.keys(data).length; },
      key: function(index) { return Object.keys(data)[index] || null; },
      getItem: function(key) {
        key = String(key);
        return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
      },
      setItem: function(key, value) { data[String(key)] = String(value); },
      removeItem: function(key) { delete data[String(key)]; },
      clear: function() { data = Object.create(null); }
    };
  }
  try {
    function installStorage(name, shim) {
      try {
        try { delete window[name]; } catch (e) {}
        Object.defineProperty(window, name, {
          value: shim, configurable: true, writable: true, enumerable: true
        });
        if (window[name] !== shim) throw new Error('defineProperty did not take');
        return true;
      } catch (err) {
        try { window[name] = shim; if (window[name] === shim) return true; } catch (e2) {}
        return false;
      }
    }
    installStorage('localStorage', makeStorage());
    installStorage('sessionStorage', makeStorage());
  } catch (err) {}
})();
<\/script>`;
  const virtualDialogHTML = '<div id="_esbOv" style="position:fixed;inset:0;background:rgba(0,0,0,.6);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;z-index:2147483647;opacity:0;transition:opacity .18s ease;pointer-events:none;font-family:system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif"><div id="_esbDlg" style="background:#1c1c1c;border:1px solid #2a2a2a;border-radius:18px;padding:28px 24px 20px;min-width:270px;max-width:min(380px,88vw);box-shadow:0 28px 70px rgba(0,0,0,.75);transform:translateY(12px) scale(.96);transition:transform .22s cubic-bezier(.34,1.56,.64,1),opacity .18s ease;opacity:0"><div id="_esbIcon" style="width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;margin:0 auto 14px"></div><div id="_esbKind" style="font-size:.68rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#505050;text-align:center;margin-bottom:8px"></div><div id="_esbMsg" style="font-size:.92rem;color:#c8c8c8;line-height:1.65;text-align:center;margin-bottom:20px;word-break:break-word;white-space:pre-wrap;max-height:160px;overflow-y:auto"></div><input id="_esbInp" type="text" style="display:none;width:100%;box-sizing:border-box;background:#111;border:1px solid #2e2e2e;border-radius:9px;color:#e0e0e0;font:inherit;font-size:.9rem;padding:9px 12px;margin-bottom:16px;outline:none"><div id="_esbBtns" style="display:flex;gap:8px;justify-content:flex-end"></div></div></div><div id="_esbCon" style="position:fixed;bottom:0;left:0;right:0;z-index:2147483640;background:#131313;border-top:1px solid #2a2a2a;font-family:ui-monospace,monospace;font-size:.76rem;display:flex;flex-direction:column;max-height:200px;transform:translateY(100%);transition:transform .25s cubic-bezier(.4,0,.2,1)"><div id="_esbConBar" style="display:flex;align-items:center;padding:5px 10px;gap:8px;user-select:none;border-bottom:1px solid #1d1d1d;flex-shrink:0;min-height:28px"><span style="font-size:.68rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#909090;flex:1">Console</span><span id="_esbBadge" style="background:#50c878;color:#000;font-size:.62rem;font-weight:700;border-radius:20px;padding:0 7px;line-height:18px;display:none">0</span><button id="_esbClr" style="background:none;border:none;color:#aaa;cursor:pointer;font-size:.7rem;font-weight:600;font-family:inherit;padding:2px 8px;border-radius:4px;letter-spacing:.04em">Clear</button></div><div id="_esbConBody" style="overflow-y:auto;flex:1;padding:2px 0"></div></div>';
  const virtualDialogJS = `<script>
(function(){
  var _cb = null;
  var ICONS = {
    a: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="1" fill="currentColor" stroke="none"/></svg>',
    c: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/></svg>',
    p: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
  };
  var ICON_STYLES = {
    a: 'background:rgba(80,200,120,.13);color:#50c878',
    c: 'background:rgba(255,196,0,.11);color:#ffc400',
    p: 'background:rgba(100,160,255,.11);color:#64a0ff'
  };
  var KIND_LABELS = { a: 'Alert', c: 'Confirm', p: 'Input' };

  function _btn(label, primary, cb){
    var b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'border:none;border-radius:9px;padding:8px 18px;font:inherit;font-size:.87rem;font-weight:600;cursor:pointer;outline:none;' +
      (primary ? 'background:#019100;color:#fff' : 'background:#252525;color:#aaa;border:1px solid #333');
    b.onmouseenter = function(){ b.style.background = primary ? '#01a800' : '#2e2e2e'; };
    b.onmouseleave = function(){ b.style.background = primary ? '#019100' : '#252525'; };
    b.onclick = cb;
    return b;
  }

  function _open(kind, msg, def, cb){
    _cb = cb;
    var ov   = document.getElementById('_esbOv');
    var dlg  = document.getElementById('_esbDlg');
    var icon = document.getElementById('_esbIcon');
    var lbl  = document.getElementById('_esbKind');
    var msgEl= document.getElementById('_esbMsg');
    var inp  = document.getElementById('_esbInp');
    var btns = document.getElementById('_esbBtns');
    if (!ov) { cb && cb(kind==='c'?false:null); return; }
    icon.style.cssText = 'width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;' + ICON_STYLES[kind];
    icon.innerHTML = ICONS[kind];
    lbl.textContent = KIND_LABELS[kind] || 'Alert';
    msgEl.textContent = (msg==null)?'':String(msg);
    inp.style.display = kind==='p' ? 'block' : 'none';
    if (kind==='p') inp.value = (def!=null)?String(def):'';
    btns.innerHTML = '';
    function done(val){ ov.style.opacity='0'; ov.style.pointerEvents='none'; dlg.style.opacity='0'; dlg.style.transform='translateY(12px) scale(.96)'; if(_cb){_cb(val);_cb=null;} }
    if (kind!=='a') btns.appendChild(_btn('Cancel', false, function(){ done(kind==='c'?false:null); }));
    var ok = _btn('OK', true, function(){ done(kind==='p'?inp.value:(kind==='c'?true:undefined)); });
    btns.appendChild(ok);
    ov.style.opacity='1'; ov.style.pointerEvents='all';
    dlg.style.opacity='1'; dlg.style.transform='translateY(0) scale(1)';
    ov.onclick = function(e){ if(e.target===ov) done(kind==='c'?false:(kind==='p'?null:undefined)); };
    if(kind==='p'){ inp.onkeydown=function(e){ if(e.key==='Enter') done(inp.value); if(e.key==='Escape') done(null); }; }
    setTimeout(function(){ (kind==='p'?inp:ok).focus(); if(kind==='p') inp.select(); }, 60);
  }

  window.alert   = function(m)    { return new Promise(function(r){ _open('a',m,null,r); }); };
  window.confirm = function(m)    { return new Promise(function(r){ _open('c',m,null,r); }); };
  window.prompt  = function(m,d)  { return new Promise(function(r){ _open('p',m,d,r);   }); };

  var _n = 0;
  var LEVEL_STYLE = {
    log:  'background:#1e1e1e;color:#606060',
    info: 'background:rgba(100,160,255,.1);color:#64a0ff',
    warn: 'background:rgba(255,196,0,.09);color:#c4970a',
    error:'background:rgba(220,50,50,.1);color:#cc4444'
  };
  var MSG_STYLE = {
    log:'color:#bababa', info:'color:#bababa',
    warn:'color:#b8910e', error:'color:#c05050'
  };
  function _addLog(lvl, args){
    var body  = document.getElementById('_esbConBody');
    var badge = document.getElementById('_esbBadge');
    var con   = document.getElementById('_esbCon');
    if (!body) return;
    _n++;
    var text = Array.prototype.slice.call(args).map(function(a){
      if(a===null) return 'null'; if(a===undefined) return 'undefined';
      try{ return typeof a==='object'?JSON.stringify(a,null,2):String(a); }catch(e){ return String(a); }
    }).join(' ');
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;padding:3px 10px;border-bottom:1px solid #191919;align-items:baseline;line-height:1.55';
    var tag = document.createElement('span');
    tag.style.cssText = 'font-size:.62rem;font-weight:700;text-transform:uppercase;padding:0 5px;border-radius:4px;flex-shrink:0;line-height:16px;' + (LEVEL_STYLE[lvl]||LEVEL_STYLE.log);
    tag.textContent = lvl;
    var m = document.createElement('span');
    m.style.cssText = 'word-break:break-all;white-space:pre-wrap;flex:1;min-width:0;' + (MSG_STYLE[lvl]||MSG_STYLE.log);
    m.textContent = text;
    row.appendChild(tag); row.appendChild(m);
    body.appendChild(row);
    body.scrollTop = body.scrollHeight;
    if(badge){ badge.textContent=_n; badge.style.display='inline-block'; }
    if(con && !con._open){ con.style.transform='translateY(0)'; con._open=true; }
  }
  ['log','info','warn','error'].forEach(function(m){
    var orig = console[m]?console[m].bind(console):function(){};
    console[m] = function(){ orig.apply(console,arguments); _addLog(m,arguments); };
  });

  function _wire(){
    var clr = document.getElementById('_esbClr');
    if(clr) clr.onclick = function(e){
      e.stopPropagation();
      var b=document.getElementById('_esbConBody'), badge=document.getElementById('_esbBadge');
      if(b) b.innerHTML='';
      if(badge){ badge.textContent='0'; badge.style.display='none'; }
      _n=0;
    };
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',_wire); else _wire();

  window.addEventListener('message', function(e){
    if(!e.data || typeof e.data !== 'object') return;
    var con = document.getElementById('_esbCon');
    if(!con) return;
    if(e.data.type === 'esb-console-toggle'){
      con._open = !con._open;
      con.style.transform = con._open ? 'translateY(0)' : 'translateY(100%)';
    }
  });
})();
<\/script>`;
  const relay = `<script>
window.addEventListener('error', function(event) {
  parent.postMessage({ type: 'emerald-code-error', message: event.message || 'Preview runtime error.' }, '*');
});
window.addEventListener('unhandledrejection', function(event) {
  var reason = event.reason && (event.reason.message || String(event.reason));
  parent.postMessage({ type: 'emerald-code-error', message: reason || 'Preview promise error.' }, '*');
});
<\/script>`;
  const baseStyle = `<style>
html,body{margin:0;min-height:100%;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#171717;background:#fff}
body{padding:24px;padding-bottom:52px}
.emerald-preview-root{display:grid;gap:12px;max-width:760px;margin:0 auto}
button{font:inherit;border:1px solid #d0d7de;background:#f6f8fa;border-radius:8px;padding:8px 12px;cursor:pointer}
${css || ""}
</style>`;
  const consoleScrollCSS = `<style>
#_esbConBody::-webkit-scrollbar{width:6px;height:6px}
#_esbConBody::-webkit-scrollbar-track{background:#131313}
#_esbConBody::-webkit-scrollbar-thumb{background:#2e2e2e;border-radius:10px}
#_esbConBody::-webkit-scrollbar-thumb:hover{background:#555}
#_esbConBody{scrollbar-width:thin;scrollbar-color:#2e2e2e #131313}
</style>`;
  const headInject = `${baseStyle}${consoleScrollCSS}${sandboxSupport}${virtualDialogJS}`;
  const script = js ? `<script>${escapeClosingScript(js)}<\/script>` : "";
  let doc = String(html || "");
  if (!/<!doctype\s+html|<html[\s>]/i.test(doc)) {
    doc = `<!doctype html><html><head><meta charset="utf-8">${headInject}</head><body>${virtualDialogHTML}${doc}${script}${relay}</body></html>`;
  } else {
    doc = doc.replace(/<\/head>/i, `${headInject}</head>`);
    doc = doc.replace(/<body(\s[^>]*)?>/, (m) => `${m}${virtualDialogHTML}`);
    doc = doc.replace(/<\/body>/i, `${script}${relay}</body>`);
    if (!/<\/body>/i.test(doc)) doc += script + relay;
    if (!/<\/head>/i.test(doc)) doc = doc.replace(/<html[^>]*>/i, (match) => `${match}<head><meta charset="utf-8">${headInject}</head>`);
  }
  return doc;
}
function runCode(btn) {
  try {
    const preview = buildRunnablePreview(btn);
    if (!preview.ok) {
      showToast(`${_aiSvgWarn} ${escapeHtml(preview.reason || "This code cannot run in the browser preview.")}`);
      return;
    }
    openCodePreviewPanel(preview.title, preview.srcdoc);
  } catch (err) {
    console.error(err);
    showToast(`${_aiSvgError} Failed to open code preview.`);
  }
}

document.addEventListener("click", function(e) {
  const btn = e.target.closest(".md-copy-btn, .md-run-btn");
  if (!btn) return;
  if (e._esbCodeHandled) return;
  e._esbCodeHandled = true;
  if (btn.classList.contains("md-copy-btn")) {
    copyCode(btn);
  } else if (btn.classList.contains("md-run-btn")) {
    runCode(btn);
  }
});
function openCodePreviewPanel(titleText, srcdoc) {
  const panel = $("codePreviewPanel");
  const body = $("codePreviewBody");
  const title = $("codePreviewTitle");
  if (!panel || !body) {
    showToast(`${_aiSvgError} Code preview panel is not available.`);
    return;
  }
  closeFilePreviewPanel();
  closeQuizPanel();
  if (title) title.textContent = titleText || "Code Preview";
  _recordPanelState({ type: "code", title: titleText || "Code Preview", srcdoc });
  body.innerHTML = `<iframe class="code-preview-frame" sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer"></iframe>`;
  const frame = body.querySelector("iframe");
  frame.srcdoc = srcdoc;
  panel.classList.add("open");
  showToast(`${_aiSvgPlay} Preview opened`);
}
function closeCodePreviewPanel() {
  const panel = $("codePreviewPanel");
  if (!panel || !panel.classList.contains("open")) return;
  _forgetPanelState();
  panel.classList.add("closing");
  setTimeout(() => {
    panel.classList.remove("open", "closing");
    const body = $("codePreviewBody");
    if (body) body.innerHTML = "";
  }, 320);
}
window.addEventListener("message", (event) => {

  const previewFrame = document.querySelector("#codePreviewBody iframe");
  if (previewFrame && event.source !== previewFrame.contentWindow) return;
  if (event.data?.type === "emerald-code-error") {
    showToast(`${_aiSvgError} Preview error: ${escapeHtml(event.data.message || "The code could not run.")}`);
  }
});
const $ = (id) => document.getElementById(id);
let _libFilter = "all";
function setLibFilter(value, tabEl) {
  _libFilter = value;
  document.querySelectorAll(".lib-tab").forEach((t) => t.classList.remove("active"));
  if (tabEl) tabEl.classList.add("active");
  moveLibTabIndicator(tabEl);
  renderLibraryModal();
}
function moveLibTabIndicator(tabEl) {
  const indicator = $("libTabIndicator");
  if (!indicator || !tabEl) return;
  const tabsEl = tabEl.closest(".lib-tabs");
  if (!tabsEl) return;
  const rect = tabEl.getBoundingClientRect();
  const tabsRect = tabsEl.getBoundingClientRect();
  const center = rect.left - tabsRect.left + rect.width / 2;
  const indW = Math.max(rect.width * 0.55, 22);
  indicator.style.width = indW + "px";
  indicator.style.left = center - indW / 2 + "px";
}

let _chatSwitchAnimating = false;
let _chatSwitchPending = null;
function animateChatSwitch(swapFn) {
  const content = $("chatContent");
  if (!content) {
    swapFn();
    return;
  }
  if (_chatSwitchAnimating) {

    _chatSwitchPending = swapFn;
    return;
  }
  _chatSwitchAnimating = true;
  content.classList.add("is-switching");
  setTimeout(() => {
    try { swapFn(); } finally {

      if (_chatSwitchPending) {
        try { _chatSwitchPending(); } catch {}
        _chatSwitchPending = null;
      }
      void content.offsetWidth;
      content.classList.remove("is-switching");
      setTimeout(() => { _chatSwitchAnimating = false; }, 180);
    }
  }, 150);
}

function showWelcome() {
  const wasShowingMessages = $("messagesArea") && $("messagesArea").style.display !== "none";
  const applyWelcome = () => {
    const GREETINGS = [
    (n) => `How can I help, ${n}?`,
    (n) => `What's on your agenda today, ${n}?`,
    (n) => `Ready when you are, ${n}. What do you need?`,
    (n) => `What's on your mind today, ${n}?`,
    (n) => `Hi ${n}! What would you like to explore?`
  ];
  const name = (loadSettings().userName || "").trim();
  const displayName = name && name !== "You" ? name : "User";
  const pick = GREETINGS[_cryptoInt(GREETINGS.length)];
  const heading = $("welcomeHeading");
  if (heading) heading.textContent = pick(displayName);
  if (state.isCowork && heading) heading.textContent = "What should Cowork build for you?";
  $("welcomeScreen").style.display = "flex";
  $("messagesArea").style.display = "none";
  $("messagesArea").innerHTML = typingIndicatorHTML();
  updateTopbarTitle("");
  if ($("tempChatBtn")) $("tempChatBtn").style.display = "";
  if ($("coworkBtn")) $("coworkBtn").style.display = _coworkEnabled ? "" : "none";
  _refreshCoworkWelcomeCards(!!state.isCowork);
  _refreshCoworkChrome();

  if ($("tempBadge")) $("tempBadge").style.display = "none";
  if ($("coworkBadge")) $("coworkBadge").style.display = "none";

  _hardClosePanels();
    _syncInputBusyUi();
    };
    if (wasShowingMessages) {
      animateChatSwitch(applyWelcome);
    } else {
      applyWelcome();
    }
}
function showMessages() {
  $("welcomeScreen").style.display = "none";
  $("messagesArea").style.display = "flex";
  if ($("tempChatBtn")) $("tempChatBtn").style.display = "none";
  if ($("coworkBtn")) $("coworkBtn").style.display = "none";
  closeCoworkWorkspace();

  if ($("tempBadge")) $("tempBadge").style.display = state.isTemp ? "inline-flex" : "none";
  _refreshCoworkChrome();
}
function typingIndicatorHTML() {
  return `<div class="message" id="typingIndicator" style="display:none;">
    <div class="message-avatar ai"><img src="/assets/images/favicon.webp" alt="EmeraldBot"></div>
    <div class="message-body">
      <div class="message-sender">EmeraldBot</div>
      <div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>
    </div>
  </div>`;
}
function updateTopbarTitle(title) {
  const el = $("topbarTitle");
  if (el) el.textContent = title || "";
}
function renderSidebar() {
  renderRecents();
}
function historyItemIconHTML(conv) {
  const svg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  if (_isCoworkConv(conv)) {
    return svg + '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>';
  }
  if (conv && conv.live) {
    return svg + '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><path d="M12 19v3"></path></svg>';
  }
  return svg + '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
}
function _categorizeByTime(convs) {
  const now = new Date();
  const today    = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const lastWeek  = new Date(today.getTime() - 7 * 86400000);
  const lastMonth = new Date(today.getTime() - 30 * 86400000);
  const groups = [
    { label: "Today",        test: (d) => d >= today },
    { label: "Yesterday",    test: (d) => d >= yesterday },
    { label: "Last 7 Days",  test: (d) => d >= lastWeek },
    { label: "Last 30 Days", test: (d) => d >= lastMonth },
    { label: "Older",        test: () => true },
  ];
  const result = [];
  const assigned = new Set();
  for (const g of groups) {
    const items = convs.filter((c) => {
      if (assigned.has(c.id)) return false;
      const ts = c.updatedAt || c.createdAt || 0;
      if (g.test(new Date(ts))) { assigned.add(c.id); return true; }
      return false;
    });
    if (items.length) result.push({ label: g.label, items });
  }
  return result;
}
function renderRecents() {
  const container = $("sidebarHistory");
  if (!container) return;
  container.removeAttribute("aria-busy");
  const convs = loadConvs().filter((c) => !c.isTemp);
  if (convs.length === 0) {
    container.innerHTML = `<div class="sidebar-section-title">Recents</div><div class="sidebar-empty">No conversations yet</div>`;
    return;
  }
  const groups = _categorizeByTime(convs);
  const itemHTML = (c) => `
    <div class="history-item${state.convId === c.id ? " active" : ""}"
         data-conv-id="${escapeHtmlAttr(c.id)}">
      ${historyItemIconHTML(c)}
      <span class="history-item-text">${escapeHtml(c.title || "Untitled")}</span>
    </div>`;
  const sidebarHtml = groups.map((g) =>
    `<div class="sidebar-time-group">${g.label}</div>` + g.items.map(itemHTML).join("")
  ).join("");
  container.innerHTML = DOMPurify.sanitize(sidebarHtml, { USE_PROFILES: { html: true, svg: true }, ALLOW_DATA_ATTR: true });
  container.querySelectorAll(".history-item").forEach((item) => {
    item.addEventListener("click", () => loadConversation(item.dataset.convId));
  });
}
async function loadConversation(id, opts) {
  const _opts = opts || {};
  let conv = getConv(id);
  if (!conv) return;
  if (!Array.isArray(conv.messages) && window.EmeraldAuth && typeof window.EmeraldAuth.fetchSyncKeyNow === "function") {
    try { await window.EmeraldAuth.fetchSyncKeyNow(convContentKey(id)); } catch (_) {}
    try { await hydrateConvs(); } catch (_) {}
    conv = getConv(id);
    if (!conv) return;
    if (!Array.isArray(conv.messages)) conv.messages = [];
  }

  if (state.convId === id && !state.isTemp) return;
  _refreshPanelStateSnapshot();

  state.convId = id;
  state.isTemp = false;
  state.isCowork = _isCoworkConv(conv);
  if (state.isCowork) { _ensureCoworkSelection(); try { refreshModelSelectorUI(); } catch (_) {} }
  animateChatSwitch(() => {
    showMessages();
    $("messagesArea").innerHTML = typingIndicatorHTML();
    const _finalMsgIds = new Set(conv.messages.filter((m) => !m._partialStream && m.id).map((m) => m.id));
    conv.messages.forEach((m) => {
      if (m._partialStream && m.id && _finalMsgIds.has(m.id)) return;
      if (m.role === "user" && !m._silent) appendUserMessageDOM(m.text, m.files || [], m.id || null, m._editBranchRef || null);
      else if (m.role === "user" && m._silent) {  }
      else appendStoredAIMessage(m);
    });
  if (conv._editBranches) {
    Object.keys(conv._editBranches).forEach((origId) => updateBranchNavDOM(origId));
  }
  if (conv._regenBranches) {
    Object.keys(conv._regenBranches).forEach((branchId) => updateRegenNavDOM(branchId));
  }
  updateLastMsgActions();
  updateTopbarTitle(conv.title);
  updateOwnedUrl();
  renderSidebar();
  scrollToBottom();
  if (_opts.scrollToMsgId) {
    const _sm = _opts.scrollToMsgId;
    setTimeout(() => { scrollToChatMessage(_sm); }, 60);
    setTimeout(() => { scrollToChatMessage(_sm); }, 260);
  }
  _applyPanelStateForConv(id);

  if (state.isStreaming && state.streamConvId === id) {
    const _t = $("typingIndicator");
    if (_t) _t.style.display = "flex";
  }
  _syncInputBusyUi();
  _refreshCoworkChrome();
  if (_isCoworkConv(conv) && _coworkRunningId(conv)) setTimeout(() => _coworkCheckRunning(conv), 80);
  });
}
function appendUserMessageDOM(text, files = [], msgId = null, branchRef = null) {
  const typingEl = $("typingIndicator");
  const initials = getUserInitials();
  const userName = getUserName();
  const avatarImg = loadSettings().avatar;
  const fileCards = files.map((f) => fileCardHTML(f)).join("");
  const div = document.createElement("div");
  div.className = "message message--user";
  if (msgId) div.dataset.msgId = msgId;
  if (branchRef) div.dataset.branchRef = branchRef;
  const avatarHTML = avatarImg ? `<div class="message-avatar-user user message-avatar--img"><img src="${escapeHtmlAttr(avatarImg)}" alt="${escapeHtml(initials)}"></div>` : `<div class="message-avatar-user user">${escapeHtml(initials)}</div>`;
  div.innerHTML = `
    ${avatarHTML}
    <div class="message-body">
      <div class="message-sender">${escapeHtml(userName)}</div>
      ${fileCards ? `<div class="msg-files">${fileCards}</div>` : ""}
      <div class="message-text user-text">${escapeHtml(text).replace(/\n/g, "<br>")}</div>
    </div>`;
  $("messagesArea").insertBefore(div, typingEl);
}
const _fileRegistry = {};
function _regFile(f) {
  const fid = genId();
  _fileRegistry[fid] = f;
  return fid;
}
function fileCardHTML(f) {
  const fid = _regFile(f);
  const isImg = f.type && f.type.startsWith("image/");
  const name = escapeHtml(f.name || "");
  const inner = isImg && f.data ? `<img class="msg-file-thumb" src="${escapeHtmlAttr(f.data)}" alt="">` : fileIcon(f.type || "");
  return `<div class="msg-file-card${isImg ? " msg-file-card--img" : ""}" data-fid="${fid}" onclick="openFilePreview('${fid}')" title="${name}">${inner}<span class="msg-file-name">${name}</span></div>`;
}
const _TEXT_PREVIEW_EXTS =  new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "json",
  "xml",
  "yaml",
  "yml",
  "toml",
  "ini",
  "log",
  "html",
  "htm",
  "css",
  "js",
  "mjs",
  "ts",
  "jsx",
  "tsx",
  "py",
  "rb",
  "java",
  "c",
  "cpp",
  "h",
  "hpp",
  "go",
  "rs",
  "sh",
  "bash",
  "sql",
  "graphql",
  "gql",
  "tf",
  "vue",
  "svelte",
  "r",
  "swift",
  "kt",
  "dart",
  "php",
  "env",
  "config",
  "conf",
  "properties"
]);

const _convPanelState =  Object.create(null);
let _panelStateGuard = false;
function _activePanelConvId() {
  return (typeof state !== "undefined" && state && state.convId) || null;
}
function _recordPanelState(payload) {
  if (_panelStateGuard) return;
  const cid = _activePanelConvId();
  if (!cid) return;
  _convPanelState[cid] = payload;
}
function _forgetPanelState(cid) {
  if (_panelStateGuard) return;
  const id = cid !== undefined ? cid : _activePanelConvId();
  if (id) delete _convPanelState[id];
}
function _hardClosePanels() {
  ["filePreviewPanel", "quizPanel", "codePreviewPanel", "coworkPanel"].forEach((id) => {
    const p = $(id);
    if (p) p.classList.remove("open", "closing");
  });
}
function _refreshPanelStateSnapshot() {
  const cid = _activePanelConvId();
  if (!cid) return;
  const st = _convPanelState[cid];
  if (!st || st.type !== "file") return;
  const panel = $("filePreviewPanel");
  if (!panel || !panel.classList.contains("open")) return;
  st.zoom = _fpZoom;
  const body = $("fpPanelBody");
  if (body) st.scroll = body.scrollTop;
}
function _applyPanelStateForConv(cid) {
  _panelStateGuard = true;
  try {
    _hardClosePanels();
    if (!cid) return;
    const st = _convPanelState[cid];
    if (!st) return;
    if (st.type === "file") {
      const fid = _regFile(st.f);
      openFilePreview(fid);
      _fpCurrentFid = fid;
      _fpZoom = st.zoom || 1;
      _fpApplyZoom();
      const body = $("fpPanelBody");
      if (body && st.scroll) body.scrollTop = st.scroll;
    } else if (st.type === "quiz") {
      openQuizPanel(st.qid);
    } else if (st.type === "code") {
      openCodePreviewPanel(st.title, st.srcdoc);
    } else if (st.type === "webimg") {
      _openImagePreviewPanel(st.src, st.name);
    }
  } finally {
    _panelStateGuard = false;
  }
}
function openFilePreview(fid) {
  const f = _fileRegistry[fid];
  if (!f) return;
  closeCodePreviewPanel();
  closeQuizPanel();
  const panel = $("filePreviewPanel");
  const body = $("fpPanelBody");
  const title = $("fpPanelTitle");
  if (!panel || !body) return;
  if (title) title.textContent = f.name || "Preview";
  _recordPanelState({ type: "file", f, zoom: _fpZoom });
  _fpZoom = 1;
  _fpCurrentFid = fid;
  _fpUpdateZoomLabel();
  const isImg = f.type && f.type.startsWith("image/");
  const isPDF = f.type === "application/pdf" || (f.name || "").toLowerCase().endsWith(".pdf");
  const ext_fp = (f.name || "").split(".").pop().toLowerCase();
  const isDocx = f.type?.includes("word") || ext_fp === "docx" || ext_fp === "doc";
  const isPptx = f.type?.includes("presentation") || ext_fp === "pptx" || ext_fp === "ppt";
  const isXlsx = f.type?.includes("spreadsheet") || f.type?.includes("sheet") || f.type?.includes("xlsx") || ext_fp === "xlsx" || ext_fp === "xlsm";
  const isText = _TEXT_PREVIEW_EXTS.has(ext_fp);
  if (isImg && f.data) {
    body.innerHTML = `<div class="fp-img-wrap"><img src="${f.data}" alt="${escapeHtml(f.name || "")}" id="fpImgEl" style="transform-origin:top center;"></div>`;
    panel.classList.add("open");
    _fpApplyZoom();
    return;
  }
  if (isPDF && f.data) {
    renderPdfCustom(f.data, body);
    panel.classList.add("open");
    return;
  }
  if (isPptx && f.data) {
    renderPptxSlides(f.data, body);
    panel.classList.add("open");
    return;
  }
  if (isDocx && f.data) {
    renderDocxCustom(f.data, body);
    panel.classList.add("open");
    return;
  }
  if (isXlsx && f.data) {
    renderXlsxSheets(f.data, body);
    panel.classList.add("open");
    return;
  }
  if (isText && f.data) {
    try {
      const b64 = f.data.includes(",") ? f.data.split(",")[1] : f.data;
      const binStr = atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const text = new TextDecoder("utf-8").decode(bytes);
      let highlighted = escapeHtml(text);
      if (typeof hljs !== "undefined") {
        try {
          const res = hljs.getLanguage(ext_fp) ? hljs.highlight(text, { language: ext_fp }) : hljs.highlightAuto(text);
          highlighted = res.value;
        } catch (e) {
        }
      }
      body.innerHTML = `<div class="fp-text-viewer"><pre class="fp-text-code hljs"><code>${highlighted}</code></pre></div>`;
    } catch (e) {
      body.innerHTML = `<pre class="fp-text">${escapeHtml(f.extractedText || "")}</pre>`;
    }
    panel.classList.add("open");
    _fpApplyZoom();
    return;
  }
  if (f.extractedText) {
    body.innerHTML = `<pre class="fp-text">${escapeHtml(f.extractedText)}</pre>`;
    panel.classList.add("open");
    _fpApplyZoom();
    return;
  }
  body.innerHTML = `<div class="fp-nopreview"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><p>${escapeHtml(f.name || "File")}</p><small>No preview available</small></div>`;
  panel.classList.add("open");
}
function closeFilePreviewPanel() {
  const panel = $("filePreviewPanel");
  if (!panel || !panel.classList.contains("open")) return;
  _forgetPanelState();
  panel.classList.add("closing");

  const body = $("fpPanelBody");
  if (body) {
    if (body._pptxRO) { try { body._pptxRO.disconnect(); } catch (e) {} body._pptxRO = null; }

    Object.keys(window).forEach((k) => {
      if (/^__(pp|pf)_(pptx|pdf)\d+$/.test(k)) {
        const v = window[k];
        if (v && typeof v.pdf === "object" && typeof v.pdf.destroy === "function") {
          try { v.pdf.destroy(); } catch (e) {}
        }
        try { delete window[k]; } catch (e) {}
      }
    });
  }
  setTimeout(() => {
    panel.classList.remove("open", "closing");
  }, 320);
}
async function renderPptxSlides(fileData, body) {
  body.innerHTML = '<div class="fp-loading"><svg class="fp-spin" viewBox="0 0 50 50" width="36" height="36"><circle cx="25" cy="25" r="20" fill="none" stroke="#4caf7d" stroke-width="4" stroke-dasharray="80 20"/></svg><p>Rendering slides\u2026</p></div>';
  try {
    const b64 = fileData.includes(",") ? fileData.split(",")[1] : fileData;
    const raw = atob(b64);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const zip = openZipBuffer(u8.buffer);
    let slideW = 9144e3, slideH = 6858e3;
    try {
      const px = await zip.file("ppt/presentation.xml")?.async("text") || "";
      const m = px.match(/sldSz[^/]*?cx="(\d+)"[^/]*?cy="(\d+)"/);
      if (m) {
        slideW = +m[1];
        slideH = +m[2];
      }
    } catch (e) {
    }
    const RW = 960;
    const RH = Math.round(RW * slideH / slideW);
    const ex = (v) => Math.round(v / slideW * RW);
    const ey = (v) => Math.round(v / slideH * RH);
    const fs = (sz) => Math.max(8, Math.round(sz / 100 * 12700 / slideW * RW));
    const slideFiles = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    if (!slideFiles.length) {
      body.innerHTML = '<div class="fp-nopreview"><p>No slides found</p></div>';
      return;
    }
    const slideHtmls = [];
    for (const path of slideFiles) {
      const num = path.match(/\d+/)[0];
      const xml = await zip.file(path)?.async("text") || "";
      const imgMap = {};
      try {
        const rxml = await zip.file(`ppt/slides/_rels/slide${num}.xml.rels`)?.async("text") || "";
        for (const m of rxml.matchAll(/Id="(rId\w+)"[^>]*Target="([^"]+)"/g)) {
          const [, rId, tgt] = m;
          if (!/\.(png|jpe?g|gif|bmp|webp|svg)$/i.test(tgt)) continue;
          const ip = tgt.startsWith("../") ? "ppt/" + tgt.slice(3) : !tgt.startsWith("ppt/") ? "ppt/slides/" + tgt : tgt;
          const ext = ip.split(".").pop().toLowerCase();
          const mime = /jpe?g/.test(ext) ? "image/jpeg" : `image/${ext}`;
          const b = await zip.file(ip)?.async("base64").catch(() => null);
          if (b) imgMap[rId] = `data:${mime};base64,${b}`;
        }
      } catch (e) {
      }
      const clean = xml.replace(/<(\/?)[a-zA-Z][\w]*:/g, "<$1").replace(/\w+:embed=/g, "embed=");
      const doc = new DOMParser().parseFromString(clean, "text/xml");
      let bg = "#FFFFFF";
      const bgEl = doc.querySelector("bg solidFill srgbClr") || doc.querySelector("bg solidFill sysClr");
      if (bgEl) {

        const tag = bgEl.tagName.toLowerCase();
        const hex = tag === 'sysclr'
          ? (bgEl.getAttribute('lastClr') || bgEl.getAttribute('val'))
          : bgEl.getAttribute('val');
        bg = '#' + (hex || 'FFFFFF');
      }
      let html = `<div class="pptx-slide" style="background:${bg};width:${RW}px;height:${RH}px;position:relative;font-family:Calibri,Arial,sans-serif;">`;
      doc.querySelectorAll("sp, pic").forEach((el) => {
        const xfrm = el.querySelector("spPr > xfrm") || el.querySelector("xfrm");
        if (!xfrm) return;
        const off = xfrm.querySelector("off"), ext = xfrm.querySelector("ext");
        if (!off || !ext) return;
        const x = ex(+off.getAttribute("x") || 0), y = ey(+off.getAttribute("y") || 0);
        const w = ex(+ext.getAttribute("cx") || 0), h = ey(+ext.getAttribute("cy") || 0);
        if (w < 1 || h < 1) return;
        const pos = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden;`;
        if (el.tagName === "pic") {
          const blip = el.querySelector("blip");
          const src = imgMap[blip?.getAttribute("embed")];
          if (src) html += `<img src="${src}" style="${pos}object-fit:fill;width:${w}px;height:${h}px;" alt="">`;
        } else {
          const fillEl = el.querySelector("spPr > solidFill > srgbClr");
          const noFill = el.querySelector("spPr > noFill, spPr noFill");
          const fillBg = !noFill && fillEl ? `background:#${fillEl.getAttribute("val")};` : "";
          const pad = `padding:${Math.max(2, Math.round(h * 0.02))}px ${Math.max(3, Math.round(w * 0.02))}px;`;
          html += `<div style="${pos}${fillBg}${pad}box-sizing:border-box;">`;
          el.querySelectorAll("txBody > p").forEach((p) => {
            const pPr = p.querySelector("pPr");
            const algn = pPr?.getAttribute("algn");
            const ta = algn === "ctr" ? "center" : algn === "r" ? "right" : algn === "just" ? "justify" : "left";
            html += `<p style="margin:0;padding:0;line-height:1.25;text-align:${ta};">`;
            p.querySelectorAll("r").forEach((r) => {
              const t = r.querySelector("t");
              if (!t || !t.textContent) return;
              const rPr = r.querySelector("rPr");
              const sz = rPr?.getAttribute("sz") ? fs(+rPr.getAttribute("sz")) : fs(1800);
              const fw = rPr?.getAttribute("b") === "1" ? "bold" : "normal";
              const fi = rPr?.getAttribute("i") === "1" ? "italic" : "normal";
              const td = rPr?.getAttribute("u") === "sng" ? "underline" : "none";
              const ce = rPr?.querySelector("solidFill srgbClr");
              const cl = ce ? "#" + ce.getAttribute("val") : "#000";
              html += `<span style="font-size:${sz}px;font-weight:${fw};font-style:${fi};text-decoration:${td};color:${cl};">${escapeHtml(t.textContent)}</span>`;
            });
            html += "</p>";
          });
          html += "</div>";
        }
      });
      html += "</div>";
      slideHtmls.push(html);
    }
    const vid = "pptx" + generateSecureId(12);
    body.innerHTML = `<div class="pptx-viewer" id="${vid}"><div class="pptx-wrap" style="overflow:hidden;"><div id="${vid}-sc" style="display:block;">${slideHtmls[0]}</div></div><div class="pptx-nav"><button class="pptx-btn" onclick="_pptxGo('${vid}',-1)">&#8592; Prev</button><span class="pptx-ctr" id="${vid}-ctr">1 / ${slideHtmls.length}</span><button class="pptx-btn" onclick="_pptxGo('${vid}',1)">Next &#8594;</button></div></div>`;
    const doScale = () => {
      const wrap = document.querySelector(`#${vid} .pptx-wrap`);
      const sc = document.getElementById(`${vid}-sc`);
      if (!wrap || !sc) return;
      const scale = wrap.clientWidth / RW;
      sc.style.zoom = scale;
      wrap.style.height = Math.round(RH * scale) + "px";
    };
    window[`__pp_${vid}`] = { s: slideHtmls, i: 0, rw: RW, rh: RH, doScale };
    setTimeout(doScale, 0);

    if (body._pptxRO) { try { body._pptxRO.disconnect(); } catch (e) {} }
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        if (_fpZoom === 1) doScale();
      });
      ro.observe(body);
      body._pptxRO = ro;
    }
  } catch (e) {
    console.error("PPTX render:", e);
    body.innerHTML = '<div class="fp-nopreview"><p>Could not render slides</p><small>' + escapeHtml(String(e)) + "</small></div>";
  }
}
window._pptxGo = function(vid, dir) {
  const d = window[`__pp_${vid}`];
  if (!d) return;
  d.i = Math.max(0, Math.min(d.s.length - 1, d.i + dir));
  const sc = document.getElementById(`${vid}-sc`);
  const ctr = document.getElementById(`${vid}-ctr`);
  if (sc) sc.innerHTML = d.s[d.i];
  if (ctr) ctr.textContent = `${d.i + 1} / ${d.s.length}`;
  if (d.doScale) d.doScale();
};
let _fpZoom = 1;
let _fpCurrentFid = null;
function _fpUpdateZoomLabel() {
  const lbl = $("fpZoomLabel");
  if (lbl) lbl.textContent = Math.round(_fpZoom * 100) + "%";
}
function _fpZoomIn() {
  _fpZoom = Math.min(4, +(_fpZoom + 0.25).toFixed(2));
  _fpApplyZoom();
}
function _fpZoomOut() {
  _fpZoom = Math.max(0.25, +(_fpZoom - 0.25).toFixed(2));
  _fpApplyZoom();
}
function _fpApplyZoom() {
  _fpUpdateZoomLabel();
  const body = $("fpPanelBody");
  if (!body) return;
  const el = body.firstElementChild;
  if (!el) return;
  const pptxData = window[`__pp_${el.id}`];
  if (pptxData && pptxData.doScale) {
    const wrap = el.querySelector(".pptx-wrap");
    if (wrap) wrap.style.width = _fpZoom * 100 + "%";
    pptxData.doScale();
    return;
  }
  const pdfData = window[`__pf_${el.id}`];
  if (pdfData) {
    _pdfRenderPage(el.id, pdfData.cur);
    return;
  }
  const imgEl = document.getElementById("fpImgEl");
  if (imgEl) {
    imgEl.style.width = _fpZoom * 100 + "%";
    imgEl.style.maxWidth = "none";
    imgEl.style.height = "auto";
    const wrap = imgEl.parentElement;
    if (wrap) wrap.style.overflow = _fpZoom > 1 ? "auto" : "visible";
    return;
  }
  el.style.zoom = _fpZoom;
}
async function renderPdfCustom(fileData, body) {
  body.innerHTML = '<div class="fp-loading"><svg class="fp-spin" viewBox="0 0 50 50" width="36" height="36"><circle cx="25" cy="25" r="20" fill="none" stroke="#4caf7d" stroke-width="4" stroke-dasharray="80 20"/></svg><p>Loading PDF\u2026</p></div>';
  try {
    if (!window.pdfjsLib) {
      await new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        s.onload = res;
        s.onerror = rej;
        document.head.appendChild(s);
      });
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    const b64 = fileData.includes(",") ? fileData.split(",")[1] : fileData;
    const raw = atob(b64);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const pdf = await window.pdfjsLib.getDocument({ data: u8 }).promise;
    const vid = "pdf" + generateSecureId(12);
    body.innerHTML = `<div class="doc-viewer" id="${vid}"><div class="doc-canvas-wrap"><canvas id="${vid}-cv"></canvas></div><div class="pptx-nav"><button class="pptx-btn" onclick="_pdfGo('${vid}',-1)">&#8592; Prev</button><span class="pptx-ctr" id="${vid}-ctr">1 / ${pdf.numPages}</span><button class="pptx-btn" onclick="_pdfGo('${vid}',1)">Next &#8594;</button></div></div>`;
    window[`__pf_${vid}`] = { pdf, cur: 1, total: pdf.numPages };
    await _pdfRenderPage(vid, 1);
    _fpApplyZoom();
  } catch (e) {
    console.error("PDF render:", e);
    body.innerHTML = '<div class="fp-nopreview"><p>Could not render PDF</p></div>';
  }
}
async function _pdfRenderPage(vid, n) {
  const d = window[`__pf_${vid}`];
  if (!d) return;
  const cv = document.getElementById(`${vid}-cv`);
  if (!cv) return;
  const wrap = cv.parentElement;
  const oldTL = wrap.querySelector(".pdfTextLayer");
  if (oldTL) oldTL.remove();
  const page = await d.pdf.getPage(n);
  const baseVp = page.getViewport({ scale: 1 });
  const baseScale = Math.min(1.5, (wrap.clientWidth || 572) / baseVp.width);
  const renderScale = baseScale * _fpZoom;
  const vp = page.getViewport({ scale: renderScale });
  cv.width = vp.width;
  cv.height = vp.height;
  cv.style.width = "";
  cv.style.height = "";
  cv.style.maxWidth = _fpZoom > 1 ? "none" : "";
  cv.style.maxHeight = _fpZoom > 1 ? "none" : "";
  wrap.style.overflow = _fpZoom > 1 ? "auto" : "hidden";
  wrap.style.alignItems = _fpZoom > 1 ? "flex-start" : "center";
  wrap.style.justifyContent = _fpZoom > 1 ? "flex-start" : "center";
  await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  try {
    const textContent = await page.getTextContent();
    setTimeout(() => {
      try {
        const dispW = cv.offsetWidth;
        const dispH = cv.offsetHeight;
        const dispScale = dispW / cv.width;
        const tl = document.createElement("div");
        tl.className = "pdfTextLayer";
        tl.style.cssText = `left:${cv.offsetLeft}px;top:${cv.offsetTop}px;width:${dispW}px;height:${dispH}px;`;
        textContent.items.forEach((item) => {
          if (!item.str) return;
          const span = document.createElement("span");
          span.textContent = item.str;
          const tx = window.pdfjsLib.Util.transform(vp.transform, item.transform);
          const angle = Math.atan2(tx[1], tx[0]);
          const fontH = Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3]);
          const x = tx[4] * dispScale;
          const y = (vp.height - tx[5]) * dispScale - fontH * dispScale;
          span.style.cssText = `left:${x}px;top:${y}px;font-size:${fontH * dispScale}px;transform:rotate(${angle}rad);transform-origin:0% 100%;`;
          tl.appendChild(span);
        });
        wrap.appendChild(tl);
      } catch (e) {
        console.warn("PDF text layer build failed:", e);
      }
    }, 0);
  } catch (e) {
    console.warn("PDF text content extraction failed:", e);
  }
  const ctr = document.getElementById(`${vid}-ctr`);
  if (ctr) ctr.textContent = `${n} / ${d.total}`;
}
window._pdfGo = async function(vid, dir) {
  const d = window[`__pf_${vid}`];
  if (!d) return;
  d.cur = Math.max(1, Math.min(d.total, d.cur + dir));

  try {
    await _pdfRenderPage(vid, d.cur);
  } catch (err) {
    showToast(`${_aiSvgError} Could not render page ${d.cur}: ${escapeHtml(String(err.message || err))}`);
  }
};
/* ---- XLSX / sheets workbook support ---- */
function _xlsxXmlClean(s) {
  return (s || "")
    .replace(/<\?xml[\s\S]*?\?>/, "")
    .replace(/xmlns\s*=\s*"[^"]*"/g, "")
    .replace(/xmlns\s*=\s*'[^']*'/g, "")
    .replace(/<(\/?)[a-zA-Z][\w.-]*:/g, "<$1");
}
function _xlsxColIndex(ref) {
  const m = /^([A-Za-z]+)/.exec(ref || "");
  if (!m) return -1;
  let n = 0;
  const s = m[1].toUpperCase();
  for (let i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
  return n - 1;
}
function _xlsxSiText(el) {
  let out = "";
  Array.from(el.children).forEach((child) => {
    const tag = (child.tagName || "").split(":").pop().toLowerCase();
    if (tag === "t") {
      out += child.textContent || "";
    } else if (tag === "r") {
      Array.from(child.querySelectorAll("t")).forEach((t) => { out += t.textContent || ""; });
    }
  });
  return out;
}
function _xlsxCellText(c, shared) {
  const t = c.getAttribute("t") || "n";
  if (t === "inlineStr") {
    const is = c.querySelector("is");
    return is ? _xlsxSiText(is) : "";
  }
  const vEl = c.querySelector("v");
  const v = vEl ? (vEl.textContent || "") : "";
  if (t === "s") {
    const i = parseInt(v, 10);
    return (!isNaN(i) && shared[i] != null) ? shared[i] : "";
  }
  if (t === "b") return v === "1" ? "TRUE" : v === "0" ? "FALSE" : v;
  return v;
}
function _xlsxParseSheet(xml, shared) {
  const doc = new DOMParser().parseFromString(_xlsxXmlClean(xml), "text/xml");
  const rows = [];
  const rowEls = doc.querySelectorAll("sheetData > row").length ? doc.querySelectorAll("sheetData > row") : doc.querySelectorAll("row");
  let lastRowNum = 0;
  rowEls.forEach((row) => {
    const rAttr = parseInt(row.getAttribute("r") || "", 10);
    const rowNum = !isNaN(rAttr) ? rAttr : lastRowNum + 1;
    while (rows.length < rowNum - 1) rows.push([]);
    const cells = [];
    let maxCol = -1;
    let autoCol = 0;
    row.querySelectorAll("c").forEach((c) => {
      let ci = _xlsxColIndex(c.getAttribute("r") || "");
      if (ci < 0) ci = autoCol;
      autoCol = ci + 1;
      cells[ci] = _xlsxCellText(c, shared);
      if (ci > maxCol) maxCol = ci;
    });
    const len = maxCol + 1;
    const out = [];
    for (let i = 0; i < len; i++) out.push(cells[i] != null ? cells[i] : "");
    rows.push(out);
    lastRowNum = rowNum;
  });
  return rows;
}
function _xlsxResolvePath(target) {
  if (!target) return null;
  let t = String(target).replace(/\\/g, "/");
  if (t.startsWith("/")) return t.slice(1);
  if (/^xl\//i.test(t)) return t;
  return "xl/" + t.replace(/^\.\//, "");
}
async function _xlsxLoadSheets(buf) {
  const zip = openZipBuffer(buf);
  let shared = [];
  try {
    const ssXml = await zip.file("xl/sharedStrings.xml")?.async("text");
    if (ssXml) {
      const doc = new DOMParser().parseFromString(_xlsxXmlClean(ssXml), "text/xml");
      shared = Array.from(doc.querySelectorAll("si")).map((si) => _xlsxSiText(si));
    }
  } catch (e) {}
  const relMap = {};
  try {
    const relsXml = await zip.file("xl/_rels/workbook.xml.rels")?.async("text");
    if (relsXml) {
      const relsDoc = new DOMParser().parseFromString(_xlsxXmlClean(relsXml), "text/xml");
      relsDoc.querySelectorAll("Relationship").forEach((r) => {
        const id = r.getAttribute("Id") || r.getAttribute("id");
        const tgt = r.getAttribute("Target") || r.getAttribute("target");
        if (id && tgt) relMap[id] = tgt;
      });
    }
  } catch (e) {}
  let wbXml = "";
  try { wbXml = await zip.file("xl/workbook.xml")?.async("text") || ""; } catch (e) {}
  const wbDoc = new DOMParser().parseFromString(_xlsxXmlClean(wbXml), "text/xml");
  const sheetSel = wbDoc.querySelectorAll("sheets sheet").length ? wbDoc.querySelectorAll("sheets sheet") : wbDoc.querySelectorAll("sheet");
  let sheetInfos = Array.from(sheetSel).map((s) => {
    const name = s.getAttribute("name") || "Sheet";
    let rid = s.getAttribute("r:id") || s.getAttribute("id") || s.getAttribute("rid");
    if (!rid) { try { rid = s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"); } catch (e) {} }
    return { name, target: relMap[rid] || null };
  });
  if (!sheetInfos.length) {
    const paths = Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
      .sort((a, b) => (+(a.match(/\d+/)?.[0] || 0)) - (+(b.match(/\d+/)?.[0] || 0)));
    sheetInfos = paths.map((p, i) => ({ name: "Sheet" + (i + 1), target: p }));
  }
  const sheets = [];
  for (const info of sheetInfos) {
    const path = _xlsxResolvePath(info.target);
    if (!path) continue;
    let xml = null;
    try { xml = await zip.file(path)?.async("text"); } catch (e) {}
    if (xml == null) continue;
    sheets.push({ name: info.name, rows: _xlsxParseSheet(xml, shared) });
  }
  return sheets;
}
function _xlsxRowsToText(rows) {
  let end = rows.length;
  while (end > 0 && rows[end - 1].every((c) => (c || "").trim() === "")) end--;
  return rows.slice(0, end)
    .map((r) => r.map((c) => String(c != null ? c : "").replace(/[\t\r\n]+/g, " ")).join("\t").replace(/\t+$/g, ""))
    .join("\n").trim();
}
async function _extractXlsxText(buf) {
  try {
    const sheets = await _xlsxLoadSheets(buf);
    return sheets.map((s) => `### Sheet: ${s.name}\n${_xlsxRowsToText(s.rows)}`.trim()).join("\n\n").trim();
  } catch (e) {
    return "";
  }
}
async function renderXlsxSheets(fileData, body) {
  body.innerHTML = '<div class="fp-loading"><svg class="fp-spin" viewBox="0 0 50 50" width="36" height="36"><circle cx="25" cy="25" r="20" fill="none" stroke="#4caf7d" stroke-width="4" stroke-dasharray="80 20"/></svg><p>Loading workbook\u2026</p></div>';
  try {
    const b64 = fileData.includes(",") ? fileData.split(",")[1] : fileData;
    const raw = atob(b64);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const sheets = await _xlsxLoadSheets(u8.buffer);
    if (!sheets.length) {
      body.innerHTML = '<div class="fp-nopreview"><p>No sheets found</p></div>';
      return;
    }
    let html = '<div class="xlsx-viewer">';
    sheets.forEach((s) => {
      const rows = s.rows;
      let maxC = 0;
      rows.forEach((r) => { if (r.length > maxC) maxC = r.length; });
      html += '<section class="xlsx-sheet">';
      html += `<h4 class="xlsx-sheet-name">${escapeHtml(s.name)}</h4>`;
      html += '<div class="xlsx-table-wrap"><table class="docx-tbl xlsx-tbl"><tbody>';
      if (!rows.length || maxC === 0) {
        html += '<tr><td class="docx-td"></td></tr>';
      } else {
        rows.forEach((r) => {
          html += "<tr>";
          for (let i = 0; i < maxC; i++) html += `<td class="docx-td">${escapeHtml(r[i] != null ? r[i] : "")}</td>`;
          html += "</tr>";
        });
      }
      html += "</tbody></table></div></section>";
    });
    html += "</div>";
    body.innerHTML = html;
    _fpApplyZoom();
  } catch (e) {
    console.error("XLSX render:", e);
    body.innerHTML = '<div class="fp-nopreview"><p>Could not render workbook</p></div>';
  }
}
async function renderDocxCustom(fileData, body) {
  body.innerHTML = '<div class="fp-loading"><svg class="fp-spin" viewBox="0 0 50 50" width="36" height="36"><circle cx="25" cy="25" r="20" fill="none" stroke="#4caf7d" stroke-width="4" stroke-dasharray="80 20"/></svg><p>Loading document\u2026</p></div>';
  try {
    const b64 = fileData.includes(",") ? fileData.split(",")[1] : fileData;
    const raw = atob(b64);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const zip = openZipBuffer(u8.buffer);
    const imgMap = {};
    for (const [path, file] of Object.entries(zip.files)) {
      if (/word\/media\/.+\.(png|jpe?g|gif|bmp|webp)$/i.test(path)) {
        const ext = path.split(".").pop().toLowerCase();
        const mime = /jpe?g/.test(ext) ? "image/jpeg" : `image/${ext}`;
        const b = await file.async("base64").catch(() => null);
        if (b) imgMap[path.split("/").pop()] = `data:${mime};base64,${b}`;
      }
    }
    const relMap = {};
    try {
      const rx = await zip.file("word/_rels/document.xml.rels")?.async("text") || "";
      for (const m of rx.matchAll(/Id="(rId\w+)"[^>]*Target="media\/([^"]+)"/g))
        relMap[m[1]] = m[2];
    } catch (e) {
    }
    const xml = await zip.file("word/document.xml")?.async("text") || "";
    const clean = xml.replace(/<(\/?)[a-zA-Z][\w]*:/g, "<$1").replace(/\w+:val=/g, "val=").replace(/\w+:id=/g, "id=").replace(/\w+:embed=/g, "embed=");
    const doc = new DOMParser().parseFromString(clean, "text/xml");
    let html = '<div class="docx-body">';
    doc.querySelectorAll("body > *").forEach((el) => {
      html += _docxEl(el, relMap, imgMap);
    });
    html += "</div>";
    body.innerHTML = html;
    _fpApplyZoom();
  } catch (e) {
    console.error("DOCX render:", e);
    body.innerHTML = '<div class="fp-nopreview"><p>Could not render document</p></div>';
  }
}
function _docxEl(el, relMap, imgMap) {
  const tag = el.tagName;
  if (tag === "p") {
    const pStyle = el.querySelector("pStyle")?.getAttribute("val") || "";
    const isH = /heading(\d)/i.test(pStyle);
    const hLevel = isH ? pStyle.match(/\d/)[0] : null;
    const jc = el.querySelector("jc")?.getAttribute("val") || "left";
    const align = jc === "center" ? "center" : jc === "right" ? "right" : jc === "both" ? "justify" : "left";
    let inner = "";
    el.querySelectorAll("r, hyperlink").forEach((r) => {
      if (r.tagName === "hyperlink") {
        inner += `<span style="color:#4caf7d;text-decoration:underline;">${_docxRuns(r, relMap, imgMap)}</span>`;
      } else {
        inner += _docxRun(r, relMap, imgMap);
      }
    });
    el.querySelectorAll("drawing blip").forEach((blip) => {
      const rId = blip.getAttribute("embed");
      const fn = relMap[rId];
      const src = fn ? imgMap[fn] : null;
      if (src) inner += `<img src="${src}" style="max-width:100%;height:auto;display:block;margin:4px 0;border-radius:4px;">`;
    });
    if (!inner.trim()) return '<div class="docx-spacer"></div>';
    if (hLevel) return `<h${hLevel} class="docx-h" style="text-align:${align};">${inner}</h${hLevel}>`;
    return `<p class="docx-p" style="text-align:${align};">${inner}</p>`;
  }
  if (tag === "tbl") {
    let t = '<table class="docx-tbl"><tbody>';
    el.querySelectorAll("tr").forEach((tr) => {
      t += "<tr>";
      tr.querySelectorAll("tc").forEach((tc) => {
        let c = "";
        tc.querySelectorAll("p").forEach((p) => {
          c += _docxEl(p, relMap, imgMap);
        });
        t += `<td class="docx-td">${c}</td>`;
      });
      t += "</tr>";
    });
    return t + "</tbody></table>";
  }
  return "";
}
function _docxRuns(el, relMap, imgMap) {
  let s = "";
  el.querySelectorAll("r").forEach((r) => {
    s += _docxRun(r, relMap, imgMap);
  });
  return s;
}
function _docxRun(r, relMap, imgMap) {
  const t = r.querySelector("t");
  if (!t) return "";
  const rPr = r.querySelector("rPr");
  const b = rPr?.querySelector("b") ? "font-weight:bold;" : "";
  const i = rPr?.querySelector("i") ? "font-style:italic;" : "";
  const u = rPr?.querySelector('u[val]:not([val="none"])') ? "text-decoration:underline;" : "";
  const szEl = rPr?.querySelector("sz");
  const sz = szEl ? `font-size:${+szEl.getAttribute("val") / 2}pt;` : "";
  const clEl = rPr?.querySelector("color[val]");
  const cl = clEl && clEl.getAttribute("val") !== "auto" ? `color:#${clEl.getAttribute("val")};` : "";
  const st = b + i + u + sz + cl;
  return st ? `<span style="${st}">${escapeHtml(t.textContent)}</span>` : escapeHtml(t.textContent);
}
function fileIconHTML(name, mimeType) {
  const type = (mimeType || "").toLowerCase();
  const ext = (name || "").split(".").pop().toLowerCase();
  const isImg = type.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico", "tiff", "avif"].includes(ext);
  const isDoc = type.includes("pdf") || type.includes("word") || type.includes("docx") || ["pdf", "docx", "doc", "txt", "rtf", "odt"].includes(ext);
  const isSheet = type.includes("sheet") || type.includes("xlsx") || type.includes("csv") || ["xlsx", "xls", "csv", "ods"].includes(ext);
  const isPres = type.includes("presentation") || type.includes("pptx") || ["pptx", "ppt", "odp"].includes(ext);
  if (isImg) return `<div class="lib-icon lib-icon--img"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg></div>`;
  if (isDoc) return `<div class="lib-icon lib-icon--file"><img src="/assets/images/docsicon.webp" alt="doc"></div>`;
  if (isSheet) return `<div class="lib-icon lib-icon--file"><img src="/assets/images/sheetsicon.webp" alt="sheet"></div>`;
  if (isPres) return `<div class="lib-icon lib-icon--file"><img src="/assets/images/slidesicon.webp" alt="slides"></div>`;
  return `<div class="lib-icon lib-icon--other"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg></div>`;
}
function fileIcon(mimeType) {
  const type = (mimeType || "").toLowerCase();
  if (type.includes("pdf") || type.includes("word") || type.includes("docx")) return "\u{1F4C4}";
  if (type.includes("sheet") || type.includes("xlsx")) return "\u{1F4CA}";
  if (type.includes("presentation") || type.includes("pptx")) return "\u{1F4CA}";
  if (type.includes("zip") || type.includes("archive")) return "\u{1F5DC}\uFE0F";
  return "\u{1F4C4}";
}
function buildMessageActionsEl(msgId) {
  const _actDiv = document.createElement("div");
  _actDiv.className = "message-actions";
  _actDiv.dataset.msgActions = msgId;
  const _likeBtn = document.createElement("button");
  _likeBtn.className = "msg-action-btn"; _likeBtn.title = "Like";
  _likeBtn.addEventListener("click", function() { rateMsg(this, "like"); });
  _likeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>';
  const _dislikeBtn = document.createElement("button");
  _dislikeBtn.className = "msg-action-btn"; _dislikeBtn.title = "Dislike";
  _dislikeBtn.addEventListener("click", function() { rateMsg(this, "dislike"); });
  _dislikeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>';
  _actDiv.appendChild(_likeBtn);
  _actDiv.appendChild(_dislikeBtn);
  return _actDiv;
}

const _SUGGEST_MAX = 4;
const _SUGGEST_MAX_LEN = 140;
const _SUGGEST_BLOCK_RE = /<suggestions(?:\s[^>]*)?>([\s\S]*?)(?:<\/suggestions\s*>|$)/i;
const _SUGGEST_STRIP_RE = /<suggestions(?:\s[^>]*)?>[\s\S]*?(?:<\/suggestions\s*>|$)/gi;
function _cleanSuggestion(raw) {
  const t = _esStripHtmlTags(raw, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^\s*(?:[-*+\u2022]|\d+[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > _SUGGEST_MAX_LEN) return t.slice(0, _SUGGEST_MAX_LEN - 1).trimEnd() + "\u2026";
  return t;
}
function _extractSuggestions(text) {
  const m = String(text || "").match(_SUGGEST_BLOCK_RE);
  if (!m) return [];
  const body = String(m[1] || "").trim();
  if (!body) return [];
  let items = _chartParseJSON(body);
  if (!Array.isArray(items)) {

    if (/^[[{]/.test(body)) return [];
    items = body.split(/\r?\n/);
  }
  const out = [];
  const seen = new Set();
  for (const it of items) {
    const raw = typeof it === "string" ? it
      : (it && typeof it === "object" ? (it.text || it.q || it.question || it.title) : null);
    const q = _cleanSuggestion(raw);
    if (!q) continue;
    const key = q.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(q);
    if (out.length >= _SUGGEST_MAX) break;
  }
  return out;
}
const _SUGGEST_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
function buildSuggestionsEl(items) {
  const list = Array.isArray(items) ? items.filter(Boolean).slice(0, _SUGGEST_MAX) : [];
  if (!list.length) return null;
  const wrap = document.createElement("div");
  wrap.className = "msg-suggestions";
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", "Suggested follow-ups");
  for (const q of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "msg-suggestion";
    btn.title = "Send this question";
    const ic = document.createElement("span");
    ic.className = "msg-suggestion-icon";
    ic.innerHTML = _SUGGEST_ICON;
    const lb = document.createElement("span");
    lb.className = "msg-suggestion-text";
    lb.textContent = q;
    btn.appendChild(ic);
    btn.appendChild(lb);
    btn.addEventListener("click", () => { if (!state.isStreaming) sendQuickPrompt(q); });
    wrap.appendChild(btn);
  }
  return wrap;
}

function insertSuggestionsEl(body, items) {
  const el = buildSuggestionsEl(items);
  if (el) insertBeforeMessageActions(body, el);
  return el;
}

function _stripSuggestionsTag(text) {
  return String(text || "").replace(_SUGGEST_STRIP_RE, " ");
}

const _THINKING_EXPAND_MS = 250;

const _thinkingTimers = new WeakMap();

function _fmtThinkingElapsed(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
function _fmtDurationMs(ms) {
  const sec = Math.max(1, Math.round((Number(ms) || 0) / 1000));
  return _fmtThinkingElapsed(sec);
}
function _setThinkingLabel(block, verb, durationMs) {
  if (!block) return;
  const label = block.querySelector(".thinking-label");
  if (!label) return;
  const knownMs = Number(durationMs);
  if (Number.isFinite(knownMs) && knownMs > 0) {
    label.textContent = `${verb} for ${_fmtDurationMs(knownMs)}`;
    return;
  }
  const start = Number(block.dataset.startedAt || 0);
  if (!start) {
    label.textContent = verb === "Thought" ? "Thought for a moment" : "Thinking";
    return;
  }
  label.textContent = `${verb} for ${_fmtDurationMs(Date.now() - start)}`;
}

function thinkingBlockHTML(isDone, durationMs) {
  const knownMs = Number(durationMs);
  const doneLabel = Number.isFinite(knownMs) && knownMs > 0 ? `Thought for ${_fmtDurationMs(knownMs)}` : "Thought for a moment";
  return `<div class="thinking-block${isDone ? " is-done" : ""}" data-state="${isDone ? "done" : "thinking"}">
    <div class="thinking-header" role="button" tabindex="0" aria-expanded="${isDone ? "false" : "true"}" onclick="toggleThinkingBlock(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleThinkingBlock(this);}">
      <div class="thinking-title">
        <span class="thinking-label">${isDone ? doneLabel : "Thinking"}</span>
      </div>
      <svg class="thinking-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
    </div>
    <div class="thinking-body"><div class="thinking-text md-content"></div></div>
  </div>`;
}
function createThinkingBlock(aiDiv) {
  if (!aiDiv) return null;
  const existing = aiDiv.querySelector(".thinking-block");
  if (existing) return existing;
  const sender = aiDiv.querySelector(".message-sender");
  if (!sender) return null;
  const tmp = document.createElement("div");
  tmp.innerHTML = thinkingBlockHTML(false);
  const block = tmp.firstElementChild;
  const searchingBlock = aiDiv.querySelector(".searching-block");
  if (searchingBlock) {
    searchingBlock.insertAdjacentElement("afterend", block);
  } else {
    sender.insertAdjacentElement("afterend", block);
  }

  block.classList.add("is-expanded");

  block.dataset.startedAt = String(Date.now());
  _setThinkingLabel(block, "Thinking");
  const timer = setInterval(() => {
    if (!block.classList.contains("is-done")) _setThinkingLabel(block, "Thinking");
  }, 1000);
  _thinkingTimers.set(block, timer);
  return block;
}
function appendThinkingToBlock(block, chunk) {
  if (!block || !chunk) return;
  const textEl = block.querySelector(".thinking-text");
  if (!textEl) return;

  let acc = block.dataset.thinkingRaw || "";
  acc += chunk;
  block.dataset.thinkingRaw = acc;

  textEl.innerHTML = renderMarkdown(acc);

  const body = block.querySelector(".thinking-body");
  if (body && _autoScrollSticky) body.scrollTop = body.scrollHeight;
}
function markThinkingDone(block) {
  if (!block) return 0;
  block.classList.add("is-done");
  block.dataset.state = "done";

  const timer = _thinkingTimers.get(block);
  if (timer) { clearInterval(timer); _thinkingTimers.delete(block); }
  const start = Number(block.dataset.startedAt || 0);
  const dur = start ? Math.max(1, Date.now() - start) : 0;
  if (dur > 0) block.dataset.durationMs = String(dur);
  _setThinkingLabel(block, "Thought", dur);
  const header = block.querySelector(".thinking-header");
  if (header) header.setAttribute("aria-expanded", "false");

  if (!block.classList.contains("is-user-toggled")) {

    setTimeout(() => {
      if (!block.classList.contains("is-user-toggled")) {
        block.classList.remove("is-expanded");
      }
    }, 350);
  }
  return dur;
}
function toggleThinkingBlock(headerEl) {
  const block = headerEl?.closest(".thinking-block");
  if (!block) return;
  block.classList.toggle("is-expanded");
  block.classList.add("is-user-toggled");
  const isExpanded = block.classList.contains("is-expanded");
  headerEl.setAttribute("aria-expanded", isExpanded ? "true" : "false");
}

const _searchingTimers = new WeakMap();

function _setSearchingLabel(block, verb) {
  if (!block) return;
  const label = block.querySelector(".searching-label");
  if (!label) return;
  const start = Number(block.dataset.startedAt || 0);
  if (!start) {
    label.textContent = verb === "Worked" ? "Worked" : "Working";
    return;
  }
  const sec = Math.max(1, Math.round((Date.now() - start) / 1000));
  label.textContent = `${verb} for ${_fmtThinkingElapsed(sec)}`;
}

function searchingBlockHTML(isDone) {
  return `<div class="searching-block${isDone ? " is-done" : ""}" data-state="${isDone ? "done" : "searching"}">
    <div class="searching-header" role="button" tabindex="0" aria-expanded="${isDone ? "false" : "true"}" onclick="toggleSearchingBlock(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleSearchingBlock(this);}">
      <div class="searching-title">
        <span class="searching-label">${isDone ? "Worked" : "Working"}</span>
      </div>
      <svg class="searching-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
    </div>
    <div class="searching-body"><div class="searching-text md-content"></div></div>
  </div>`;
}

function createSearchingBlock(aiDiv) {
  if (!aiDiv) return null;
  const existing = aiDiv.querySelector(".searching-block");
  if (existing) return existing;
  const sender = aiDiv.querySelector(".message-sender");
  if (!sender) return null;
  const tmp = document.createElement("div");
  tmp.innerHTML = searchingBlockHTML(false);
  const block = tmp.firstElementChild;
  sender.insertAdjacentElement("afterend", block);
  block.classList.add("is-expanded");
  block.dataset.startedAt = String(Date.now());
  _setSearchingLabel(block, "Working");
  const timer = setInterval(() => {
    if (!block.classList.contains("is-done")) _setSearchingLabel(block, "Working");
  }, 1000);
  _searchingTimers.set(block, timer);
  return block;
}

function _searchingFileChipHTML(item) {
  let raw = String(item || "").trim().replace(/^[-*·\s]+/, "");
  if (!raw) return "";
  let label = raw;
  let url = "";
  const mdLink = raw.match(/^\[([^\]]*)\]\(([^)\s]+)\)$/s);
  if (mdLink) {
    label = (mdLink[1] || "").trim() || mdLink[2];
    url = mdLink[2];
  } else if (/\.(?:pdf|docx?|xlsx?|pptx?|zip|tar|gz|txt|md|jpe?g|png|gif|webp|svg|mp4|mp3)$/i.test(raw)) {
    return `<span class="searching-file-chip">${escapeHtml(label)}</span>`;
  } else {
    const titled = raw.match(/^([^()]+)\s*\(([^()\s]+)\)$/);
    if (titled && /^https?:\/\//i.test(titled[2])) {
      label = titled[1].trim();
      url = titled[2].trim();
    } else if (/^https?:\/\/\S+$/i.test(raw)) {
      url = raw;
      label = raw.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/+$/, "");
    } else if (/^[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(raw)) {
      url = "https://" + raw;
      label = raw.replace(/\/+$/, "");
    }
  }
  if (!url) return `<span class="searching-file-chip" title="${escapeHtmlAttr(label)}">${escapeHtml(label)}</span>`;
  return `<a class="searching-file-chip" href="${escapeHtmlAttr(_uriClean(url))}" target="_blank" rel="noopener noreferrer" title="${escapeHtmlAttr(label)}">${escapeHtml(label)}<svg class="searching-file-chip-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg></a>`;
}

function _searchingFileChipsHTML(items) {
  const chips = [];
  items.forEach((it) => {
    const t = String(it || "").trim().replace(/^[-*·\s]+/, "");
    if (!t) return;
    const linkish = /^\[[^\]]*\]\([^)\s]+\)$/s.test(t) || /^https?:\/\/\S+$/i.test(t) || /^[^()]+\([^()\s]+\)$/.test(t);
    const parts = linkish ? [t] : t.split(/[,;]\s+/);
    parts.forEach((p) => {
      const c = _searchingFileChipHTML(p);
      if (c) chips.push(c);
    });
  });
  return chips.join("");
}

function _searchingItemLike(t) {
  const x = String(t || "").trim();
  if (/^\[[^\]]*\]\([^)\s]+\)/s.test(x)) return true;
  if (/^https?:\/\//i.test(x)) return true;
  if (/^[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(x)) return true;
  if (/\.(?:pdf|docx?|xlsx?|pptx?|zip|tar|gz|txt|md|jpe?g|png|gif|webp|svg|mp4|mp3)$/i.test(x)) return true;
  return false;
}

function _searchingStripCodeTicks(line) {
  return String(line)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[\s*`]+|[\s*`]+$/g, "");
}

function _searchingPretty(raw) {
  const lines = String(raw || "").split(/\n/);
  const fromRe = /^\s*(files|images|photos|pictures|sources|pages|documents|docs|websites|domains|devices|attachments|references)\s*from\s*[:.]?\s*(.*)$/i;
  const fromPrefRe = /^from\s*[:.]?\s*(.*)$/i;
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const m = fromRe.exec(line);
    if (m && m[1]) {
      const items = [];
      const first = _searchingStripCodeTicks(m[2]).trim();
      if (first) {
        if (_searchingItemLike(first)) {
          items.push(first);
        } else {
          first.split(/[,;]\s+/).forEach((p) => { if (_searchingItemLike(p)) items.push(p); });
        }
      }
      let j = i + 1;
      while (j < lines.length) {
        const next = lines[j];
        if (!next.trim() || fromRe.test(next) || fromPrefRe.test(next)) break;
        const t = _searchingStripCodeTicks(next).trim().replace(/^[-*·]+/, "");
        if (_searchingItemLike(t)) {
          items.push(t);
          j++;
          continue;
        }
        break;
      }
      const chips = items.length ? _searchingFileChipsHTML(items) : "";
      if (chips) {
        out.push(`<span class="searching-file-chips">${chips}</span>`);
      } else {
        out.push(line);
      }
      i = Math.max(i + 1, j);
      continue;
    }
    const cleaned = _searchingStripCodeTicks(line);
    const fp = fromPrefRe.exec(cleaned);
    if (fp && fp[1].trim() && _searchingItemLike(fp[1].trim())) {
      const chips = _searchingFileChipsHTML([fp[1].trim()]);
      if (chips) {
        out.push(`<span class="searching-file-chips">${chips}</span>`);
        i++;
        continue;
      }
    }
    if (_searchingItemLike(cleaned)) {
      const chips = _searchingFileChipsHTML([cleaned]);
      if (chips) {
        out.push(chips);
        i++;
        continue;
      }
    }
    out.push(line);
    i++;
  }
  return renderMarkdown(out.join("\n"));
}

function appendSearchingToBlock(block, chunk) {
  if (!block || !chunk) return;
  const textEl = block.querySelector(".searching-text");
  if (!textEl) return;
  let acc = block.dataset.searchingRaw || "";
  acc += chunk;
  block.dataset.searchingRaw = acc;
  textEl.innerHTML = _searchingPretty(acc);
  const body = block.querySelector(".searching-body");
  if (body && _autoScrollSticky) body.scrollTop = body.scrollHeight;
}

function markSearchingDone(block) {
  if (!block) return;
  block.classList.add("is-done");
  block.dataset.state = "done";
  const timer = _searchingTimers.get(block);
  if (timer) { clearInterval(timer); _searchingTimers.delete(block); }
  _setSearchingLabel(block, "Worked");
  const header = block.querySelector(".searching-header");
  if (header) header.setAttribute("aria-expanded", "false");
  if (!block.classList.contains("is-user-toggled")) {
    setTimeout(() => {
      if (!block.classList.contains("is-user-toggled")) {
        block.classList.remove("is-expanded");
      }
    }, 350);
  }
}

function toggleSearchingBlock(headerEl) {
  const block = headerEl?.closest(".searching-block");
  if (!block) return;
  block.classList.toggle("is-expanded");
  block.classList.add("is-user-toggled");
  const isExpanded = block.classList.contains("is-expanded");
  headerEl.setAttribute("aria-expanded", isExpanded ? "true" : "false");
}

const _codeExecTimers = new WeakMap();

function _codeExecHighlight(code) {
  if (typeof hljs !== "undefined") {
    try {
      return hljs.getLanguage("python") ? hljs.highlight(code, { language: "python" }).value : hljs.highlightAuto(code).value;
    } catch {
    }
  }
  return escapeHtml(code);
}

function _setCodeExecLabel(block, verb, durationMs) {
  if (!block) return;
  const label = block.querySelector(".codeexec-label");
  if (!label) return;
  const base = verb === "Ran" ? "Ran code" : "Running code";
  const knownMs = Number(durationMs);
  if (Number.isFinite(knownMs) && knownMs > 0) {
    label.textContent = `${base} for ${_fmtDurationMs(knownMs)}`;
    return;
  }
  const start = Number(block.dataset.startedAt || 0);
  if (!start) {
    label.textContent = verb === "Ran" ? "Ran code for a moment" : "Running code";
    return;
  }
  label.textContent = `${base} for ${_fmtDurationMs(Date.now() - start)}`;
}

function codeExecBlockHTML(isDone, durationMs) {
  const knownMs = Number(durationMs);
  const doneLabel = Number.isFinite(knownMs) && knownMs > 0 ? `Ran code for ${_fmtDurationMs(knownMs)}` : "Ran code for a moment";
  return `<div class="codeexec-block${isDone ? " is-done" : ""}" data-state="${isDone ? "done" : "running"}">
    <div class="codeexec-header" role="button" tabindex="0" aria-expanded="${isDone ? "false" : "true"}" onclick="toggleCodeExecBlock(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleCodeExecBlock(this);}">
      <div class="codeexec-title">
        <span class="codeexec-label">${isDone ? doneLabel : "Running code"}</span>
      </div>
      <svg class="codeexec-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
    </div>
    <div class="codeexec-body">
      <div class="codeexec-code"><div class="codeexec-code-lang">Python</div><pre><code></code></pre></div>
      <div class="codeexec-result"><div class="codeexec-result-lang">Output</div><pre><code></code></pre></div>
    </div>
  </div>`;
}

function createCodeExecBlock(aiDiv) {
  if (!aiDiv) return null;
  const existing = aiDiv.querySelector(".codeexec-block");
  if (existing) return existing;
  const tmp = document.createElement("div");
  tmp.innerHTML = codeExecBlockHTML(false);
  const block = tmp.firstElementChild;
  const sender = aiDiv.querySelector(".message-sender");
  if (!sender) return null;
  const anchor = aiDiv.querySelector(".thinking-block") || aiDiv.querySelector(".searching-block");
  if (anchor) {
    anchor.insertAdjacentElement("afterend", block);
  } else {
    sender.insertAdjacentElement("afterend", block);
  }
  block.classList.add("is-expanded");
  block.dataset.startedAt = String(Date.now());
  _setCodeExecLabel(block, "Running");
  const timer = setInterval(() => {
    if (!block.classList.contains("is-done")) _setCodeExecLabel(block, "Running");
  }, 1000);
  _codeExecTimers.set(block, timer);
  return block;
}

function appendCodeExecToBlock(block, payload) {
  if (!block || !payload) return;
  if (payload.type === "code") {
    const codeEl = block.querySelector(".codeexec-code code");
    if (!codeEl) return;
    const acc = (block.dataset.codeexecCode || "") + (payload.code || "");
    block.dataset.codeexecCode = acc;
    codeEl.classList.add("hljs", "language-python");
    codeEl.innerHTML = _codeExecHighlight(acc);
    const body = block.querySelector(".codeexec-body");
    if (body && _autoScrollSticky) body.scrollTop = body.scrollHeight;
  } else if (payload.type === "result") {
    block.dataset.codeexecOutcome = payload.outcome || "";
    block.dataset.codeexecOutput = payload.output || "";
    const outWrap = block.querySelector(".codeexec-result");
    const outEl = block.querySelector(".codeexec-result code");
    if (outEl) outEl.textContent = payload.output || "";
    if (outWrap && payload.outcome === "OUTCOME_FAILED") outWrap.classList.add("is-failed");
    if (!payload.output && payload.outcome === "OUTCOME_OK") {
      if (outWrap) outWrap.classList.add("is-empty");
    }
    const body = block.querySelector(".codeexec-body");
    if (body && _autoScrollSticky) body.scrollTop = body.scrollHeight;
  }
}

function markCodeExecDone(block) {
  if (!block) return 0;
  block.classList.add("is-done");
  block.dataset.state = "done";
  const timer = _codeExecTimers.get(block);
  if (timer) { clearInterval(timer); _codeExecTimers.delete(block); }
  const start = Number(block.dataset.startedAt || 0);
  const dur = start ? Math.max(1, Date.now() - start) : 0;
  if (dur > 0) block.dataset.durationMs = String(dur);
  _setCodeExecLabel(block, "Ran", dur);
  const header = block.querySelector(".codeexec-header");
  if (header) header.setAttribute("aria-expanded", "false");
  if (!block.classList.contains("is-user-toggled")) {
    setTimeout(() => {
      if (!block.classList.contains("is-user-toggled")) {
        block.classList.remove("is-expanded");
      }
    }, 350);
  }
  return dur;
}

function toggleCodeExecBlock(headerEl) {
  const block = headerEl?.closest(".codeexec-block");
  if (!block) return;
  block.classList.toggle("is-expanded");
  block.classList.add("is-user-toggled");
  const isExpanded = block.classList.contains("is-expanded");
  headerEl.setAttribute("aria-expanded", isExpanded ? "true" : "false");
}

function renderStoredCodeExecBlock(div, data, durationMs) {
  if (!div || !data || !(data.code || data.output)) return null;
  const dur = Number(durationMs != null ? durationMs : data.durationMs) || 0;
  const tmp = document.createElement("div");
  tmp.innerHTML = codeExecBlockHTML(true, dur);
  const block = tmp.firstElementChild;
  if (dur > 0) block.dataset.durationMs = String(dur);
  const codeEl = block.querySelector(".codeexec-code code");
  if (codeEl && data.code) {
    codeEl.classList.add("hljs", "language-python");
    codeEl.innerHTML = _codeExecHighlight(data.code);
  }
  const outEl = block.querySelector(".codeexec-result code");
  if (outEl) outEl.textContent = data.output || "";
  if (data.outcome === "OUTCOME_FAILED") block.querySelector(".codeexec-result")?.classList.add("is-failed");
  const lang = block.querySelector(".codeexec-code-lang");
  if (lang && data.language) lang.textContent = data.language;
  div.querySelector(".message-text").insertAdjacentElement("beforebegin", block);
  return block;
}
function buildAIBubbleDOM(text, msgId, streaming = false) {
  const div = document.createElement("div");
  div.className = "message";
  div.dataset.ai = "1";
  div.dataset.msgId = msgId;
  div.innerHTML = `
    <div class="message-avatar ai"><img src="/assets/images/favicon.webp" alt="EmeraldBot"></div>
    <div class="message-body">
      <div class="message-sender">EmeraldBot</div>
      <div class="message-text md-content">${streaming ? "" : renderMarkdown(text)}</div>
    </div>`;
  return div;
}
function appendAIMessageDOM(text, msgId, streaming = false) {
  const typingEl = $("typingIndicator");
  const div = buildAIBubbleDOM(text, msgId, streaming);
  if (!streaming) div.querySelector(".message-body").appendChild(buildMessageActionsEl(msgId));
  $("messagesArea").insertBefore(div, typingEl);
  return div;
}

function _activeStreamTargetsView(streamConvId) {
  if (!state.isStreaming) return false;

  if ($("welcomeScreen")?.style?.display !== "none") return false;
  if (state.isTemp) return streamConvId === null;
  return state.convId === streamConvId;
}

function _syncInputBusyUi() {
  const box = document.querySelector(".chat-input-box");
  const ta = $("chatInput");
  if (!box || !ta) return;
  const runningConv = _activeCoworkRunningConv();
  const viewingRunning = !!runningConv && state.convId === runningConv.id;
  const busy = (state.isStreaming && !_activeStreamTargetsView(state.streamConvId)) || (!!runningConv && !viewingRunning);
  box.classList.toggle("input-busy", busy);
  let ph = "Ask anything...";
  if (busy) ph = "Still answering...";
  else if (viewingRunning) ph = "Message Cowork while it works…";
  else {
    const viewingCowork = state.convId ? _isCoworkConv(getConv(state.convId)) : !!state.isCowork;
    if (viewingCowork) ph = "Give Cowork a task…";
  }
  if (ta.placeholder !== ph) ta.placeholder = ph;
  ta.readOnly = busy;
  const gotoBtn = $("gotoAnswerBtn");
  if (gotoBtn) {
    const _viewingTarget = (runningConv && state.convId === runningConv.id) || (state.isStreaming && state.convId === state.streamConvId);
    gotoBtn.style.display = (busy && !_viewingTarget) ? "" : "none";
  }
}

function gotoStreamingChat() {
  const runningConv = _activeCoworkRunningConv();
  const target = state.streamConvId || (runningConv && runningConv.id);
  if (!target || state.isTemp) return;
  if (state.convId === target) {
    const c = getConv(target);
    if (c && _coworkRunningId(c) && !(state.isStreaming && state.streamConvId === target)) _coworkCheckRunning(c);
    _syncInputBusyUi();
    return;
  }
  loadConversation(target);
}

function _hideTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.style.display = "none";
}
function messageActionsHTML(msgId, rawText) {
  return `<div class="message-actions" data-msg-actions="${msgId}">
    <button class="msg-action-btn" title="Like" onclick="rateMsg(this,'like')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>
    </button>
    <button class="msg-action-btn" title="Dislike" onclick="rateMsg(this,'dislike')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>
    </button>
  </div>`;
}
function updateLastMsgActions() {
  const aiMsgs = document.querySelectorAll('[data-ai="1"]');
  aiMsgs.forEach((msg, i) => {
    const actions = msg.querySelector(".message-actions");

    const suggestions = msg.querySelector(".msg-suggestions");
    if (i < aiMsgs.length - 1) {
      if (actions) actions.remove();
      if (suggestions) suggestions.remove();
    }
  });
}
function rateMsg(btn, type) {
  const already = btn.classList.contains("rated");
  document.querySelectorAll(".msg-action-btn.rated").forEach((b) => b.classList.remove("rated"));
  if (!already) {
    btn.classList.add("rated");
    showToast(type === "like" ? `${_aiSvgThumbUp} You liked this response` : `${_aiSvgThumbDown} You disliked this response`);
  }
}
async function handleSend(opts) {
  const _silent = !!(opts && opts.silent);
  if (state.isStreaming) {
    if (_silent) showToast(`${_aiSvgWarn} Please wait — the AI is still responding.`);
    else {
      await _attachQueue;
      const _ta = $("chatInput");
      const _qText = _ta ? _ta.value.trim() : "";
      const _qFiles = [...state.attachments];
      if (_qText || _qFiles.length) {
        if (_ta) { _ta.value = ""; _ta.style.height = "auto"; }
        clearAttachments();
        _steerFromHandleSend(_qText, _qFiles);
      }
    }
    return;
  }
  _autoScrollSticky = true;
  const textarea = $("chatInput");
  const text = _silent ? (opts.silentText || "").trim() : textarea.value.trim();
  if (!_silent) await _attachQueue;
  const files = _silent ? ((opts && opts.files) || []) : [...state.attachments];
  if (!text && files.length === 0) return;
  const apiKey = getApiKey();
  if (!apiKey) {
    showToast(`${_aiSvgError} Service unavailable \u2014 API key not configured.`, "error");
    return;
  }
  const _existingConvForSend = state.convId ? getConv(state.convId) : null;
  const _isCoworkSend = !!(_existingConvForSend ? _isCoworkConv(_existingConvForSend) : state.isCowork);
  if (_isCoworkSend) {
    _ensureCoworkSelection();
    if (_existingConvForSend && _coworkRunningId(_existingConvForSend) && state.streamConvId !== _existingConvForSend.id) {
      if (!_silent) {
        _steerFromHandleSend(text, files);
        textarea.value = "";
        textarea.style.height = "auto";
        clearAttachments();
      }
      return;
    }
  }
  if (!state.isTemp && !state.convId) {
    state.convId = genChatId();
  }
  if (!_silent) {
    textarea.value = "";
    textarea.style.height = "auto";
    clearAttachments();
    var _histText = String(text || "").replace(/\s+/g, " ").trim();
    var _histLabel;
    if (_histText) {
      _histLabel = 'Asked AI: \u201C' + (_histText.length > 80 ? _histText.slice(0, 80) + '\u2026' : _histText) + '\u201D';
    } else {
      _histLabel = 'Sent ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ' to AI Chat';
    }
    try { window.EmeraldHistory.action(_histLabel); } catch (_) {}
  }
  showMessages();
  const userMsgId = (opts && opts.msgId) || genId();
  if (!_silent) appendUserMessageDOM(text, files, userMsgId);
  scrollToBottom();
  const typingEl = $("typingIndicator");
  typingEl.style.display = "flex";
  scrollToBottom();
  const conv = !state.isTemp && state.convId ? getConv(state.convId) || {
    id: state.convId,
    title: _silent ? "Quiz Feedback" : (text.slice(0, 55) || "New Chat"),
    messages: [],
    isTemp: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  } : null;
  if (conv && _isCoworkSend) {
    conv.mode = "cowork";
    conv.cowork = conv.cowork || {};
    if (!conv.cowork.model && !conv.cowork.modelGroup) conv.cowork.model = _coworkModelSnapshot();
    if (_coworkDraftEnvId && !conv.cowork.environmentId) conv.cowork.environmentId = _coworkDraftEnvId;
  }
  if (conv) {
    const isNewConv = !getConv(conv.id);
    conv.messages.push({ role: "user", text: (opts && opts.recordText != null) ? opts.recordText : text, files: files.map((f) => ({ name: f.name, type: f.type, size: f.size, data: f.data || void 0, extractedText: f.extractedText })), id: userMsgId, _silent: (_silent && !(opts && opts.steerShown)) || undefined });
    upsertConv(conv);
    if (isNewConv) updateTopbarTitle(conv.title);
    updateOwnedUrl();
    renderSidebar();
    if (_isCoworkSend) _refreshCoworkChrome();
    addFilesToLibrary(files, conv.id, userMsgId);
  } else {
    state.tempHistory.push({ role: "user", parts: [{ text }] });
  }
  const history = buildHistory(conv);
  if (_silent && opts && opts.steerShown && text && history.length) {
    const lastHist = history[history.length - 1];
    if (lastHist && lastHist.role === "user" && Array.isArray(lastHist.parts) && lastHist.parts.length) {
      lastHist.parts[0] = { text: text };
    }
  }
  const fileParts = _safeBuildFileParts(files);
  if (fileParts.length && history.length && history[history.length - 1]?.parts) {
    history[history.length - 1].parts.push(...fileParts);
  }

  _efResetWriteGate();
  if (!_silent && !_isCoworkSend) {
    try {
      await _refreshConnectionPrefs();
      const fileCtx = await _suiteAutoContext(text);
      if (fileCtx && history.length && history[history.length - 1]?.parts?.length) {
        history[history.length - 1].parts.unshift({ text: fileCtx });
      }
      // Profile data is kept out of every prompt; backend injects it only for profile-specific questions.
    } catch (e) { console.warn("File context failed:", e); }
  }
  const urlsInMsg = extractUrls(text);
  const _wsNeeded = !_isCoworkSend && (detectWebSearchIntent(text) || urlsInMsg.length > 0);
  state.isStreaming = true;
  let _webSources = [];
  const _typingLabel = document.getElementById("typingLabel");
  const _setLabel = (msg) => {
    if (!_typingLabel) return;
    if (msg) {
      _typingLabel.textContent = msg;
      _typingLabel.style.display = "block";
    } else {
      _typingLabel.textContent = "";
      _typingLabel.style.display = "none";
    }
  };
  if (_wsNeeded) {
    if (urlsInMsg.length) {
      for (const url of urlsInMsg.slice(0, 3)) {
        _webSources.push({ title: "", uri: url });
      }
      for (const url of urlsInMsg.slice(0, 3)) {
        const ghMatch = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+)/);
        if (ghMatch) {
          const [, owner, repo] = ghMatch;
          const ac = new AbortController();
          const t = setTimeout(() => ac.abort(), 8e3);
          try {
            const [infoRes, readmeRes] = await Promise.all([
              fetch("https://api.github.com/repos/" + owner + "/" + repo, { signal: ac.signal, headers: { Accept: "application/vnd.github+json" } }),
              fetch("https://api.github.com/repos/" + owner + "/" + repo + "/readme", { signal: ac.signal, headers: { Accept: "application/vnd.github+json" } })
            ]);
            clearTimeout(t);
            let parts = ["[GitHub repo: " + owner + "/" + repo + "]"];
            if (infoRes.ok) {
              const info = await infoRes.json();
              parts.push("Description: " + (info.description || "none"));
              parts.push("Stars: " + info.stargazers_count + "  Forks: " + info.forks_count);
              parts.push("Language: " + (info.language || "unknown"));
              if (info.topics?.length) parts.push("Topics: " + info.topics.join(", "));
            }
            if (readmeRes.ok) {
              const rm = await readmeRes.json();

              if (rm?.content) {
                const bin = atob(rm.content.replace(/\n/g, ""));
                const u8 = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
                const decoded = new TextDecoder("utf-8").decode(u8);
                parts.push("\n[README.md]\n" + decoded.slice(0, 6e3));
              }
            }
            const pageContent = parts.join("\n");
            const last = history[history.length - 1];
            if (last?.parts?.length) {
              const existing = last.parts[0]?.text || "";
              last.parts[0] = { text: pageContent + "\n\n" + existing };
            }
          } catch (e) {
            clearTimeout(t);
          }
        }
      }
    } else {
      _setLabel("Searching the web\u2026");
      try {
        const _results = await performAdvancedSearch(text);
        if (_results.contextText) {
          _webSources.push(..._results.sources);
          const ctx = _results.contextText + "\n";
          const last = history[history.length - 1];
          if (last?.parts?.length) last.parts[0] = { text: ctx + (last.parts[0]?.text || "") };
        }
      } catch (e) {
        console.warn("Web search failed:", e);
        showToast(`${_aiSvgWarn} Web search unavailable — proceeding without context.`);
      }
    }
    _setLabel(null);
  }
  const msgId = genId();
  state.abortCtrl = new AbortController();
  state.streamConvId = conv ? conv.id : null;
  state.streamMsgId = msgId;
  setSendState(true);
  _syncInputBusyUi();
  let aiDiv = null;
  let textEl = null;
  let fullText = "";
  let _saveTimeout = 0;
  let _usedModelId = "";
  let _usedModelName = "";
  const _buildAIDOM = (text, streaming = false) => buildAIBubbleDOM(text, msgId, streaming);

  const _viewingStreamView = () => _activeStreamTargetsView(state.streamConvId);
  const _ensureStreamDom = () => {
    if (!_viewingStreamView()) return false;
    if (!aiDiv || !document.body.contains(aiDiv)) {
      _hideTypingIndicator();
      aiDiv = appendAIMessageDOM("", msgId, true);
      textEl = aiDiv.querySelector(".message-text");
      textEl.classList.add("stream-reveal");
    }
    return true;
  };
  const _streamOpts = {
    useUrlContext: urlsInMsg.length > 0,
    useWebSearch: _wsNeeded,
    userText: text,
    files,
    contextArchive: buildContextArchive(conv)
  };
  const MAX_CONTINUATIONS = 4;
  let continueCount = 0;
  let _groundingMetadata = null;
  let _thinkingText = "";
  let _thinkingBlock = null;
  let _thinkingDone = false;
  let _thinkingStartedAt = 0;
  let _thinkingMs = 0;
  let _searchingBlock = null;
  let _searchingDone = false;
  let _codeExecBlock = null;
  let _codeExecDone = false;
  let _codeExecData = null;
  let _codeExecStartedAt = 0;
  let _codeExecMs = 0;
  let _coworkAct = _coworkNewActivityState();
  let _coworkActivityStartedAt = 0;
  const _markCodeExecDoneOnce = () => {
    if (_codeExecDone) return;
    _codeExecDone = true;
    if (_codeExecBlock) markCodeExecDone(_codeExecBlock);
    if (_codeExecStartedAt && !_codeExecMs) _codeExecMs = Math.max(1, Date.now() - _codeExecStartedAt);
  };
  const _markThinkingDoneOnce = () => {
    if (_thinkingDone) return;
    _thinkingDone = true;
    if (_thinkingBlock) markThinkingDone(_thinkingBlock);
    if (_thinkingStartedAt && !_thinkingMs) _thinkingMs = Math.max(1, Date.now() - _thinkingStartedAt);
  };
  const _markSearchingDoneOnce = () => {
    if (_searchingDone) return;
    _searchingDone = true;
    if (_searchingBlock) markSearchingDone(_searchingBlock);
  };
  _streamOpts.onCoworkActivity = (payload) => {
    if (!payload) return;
    if (!_coworkAct.block && _ensureStreamDom()) _coworkAct.block = createCoworkActivityBlock(aiDiv);
    _coworkRecordActivity(_coworkAct, aiDiv, payload);
    scrollToBottom();
  };
  _streamOpts.onSearchStatusChunk = (chunk) => {
    if (_isCoworkSend) {
      if (!_coworkAct.block && _ensureStreamDom()) _coworkAct.block = createCoworkActivityBlock(aiDiv);
      _coworkRecordSearch(_coworkAct, aiDiv, chunk);
      if (_coworkAct.block) scrollToBottom();
      return;
    }
    if (!_ensureStreamDom()) return;
    if (!_searchingBlock) _searchingBlock = createSearchingBlock(aiDiv);
    appendSearchingToBlock(_searchingBlock, chunk);
    scrollToBottom();
  };
  _streamOpts.onCodeExecChunk = (payload) => {
    if (!_codeExecStartedAt) _codeExecStartedAt = Date.now();
    _markSearchingDoneOnce();
    _markThinkingDoneOnce();
    if (!_ensureStreamDom()) return;
    if (!_codeExecBlock) _codeExecBlock = createCodeExecBlock(aiDiv);
    if (!_codeExecData) _codeExecData = { language: "", code: "", outcome: "", output: "" };
    if (payload.type === "code") {
      _codeExecData.language = payload.language || _codeExecData.language;
      _codeExecData.code += payload.code || "";
    } else {
      _codeExecData.outcome = payload.outcome || "";
      _codeExecData.output = payload.output || "";
    }
    appendCodeExecToBlock(_codeExecBlock, payload);
    scrollToBottom();
  };
  _streamOpts.onThinkingChunk = (chunk) => {
    _markSearchingDoneOnce();
    if (!_thinkingStartedAt) _thinkingStartedAt = Date.now();

    _thinkingText += chunk;
    if (_isCoworkSend) {
      if (!_coworkAct.block && _ensureStreamDom()) _coworkAct.block = createCoworkActivityBlock(aiDiv);
      _coworkRecordThinking(_coworkAct, aiDiv, chunk);
      if (_coworkAct.block) scrollToBottom();
      return;
    }
    if (!_ensureStreamDom()) return;
    if (!_thinkingBlock) _thinkingBlock = createThinkingBlock(aiDiv);
    appendThinkingToBlock(_thinkingBlock, chunk);
    scrollToBottom();
  };
  const _doStreamNormal = async (h, o) => streamEmeraldBot(h, apiKey, (chunk) => {

    _markSearchingDoneOnce();
    _markThinkingDoneOnce();
    _markCodeExecDoneOnce();
    fullText += chunk;
    clearTimeout(_saveTimeout);
    _saveTimeout = setTimeout(() => {
      if (!conv) return;
      const lastUserMsg = conv.messages[conv.messages.length - 1];
      if (lastUserMsg && lastUserMsg.role === "user") {
        conv.messages.push({
          role: "assistant",
          text: fullText,
          id: state.streamMsgId || genId(),
          _partialStream: true
        });
      } else if (conv.messages.length === 0) {
        conv.messages.push({
          role: "assistant",
          text: fullText,
          id: state.streamMsgId || genId(),
          _partialStream: true
        });
      }
      conv.updatedAt = Date.now();
      upsertConv(conv);
    }, 2000);
    if (!_ensureStreamDom()) return;
    const _sd = _streamDisplayText(fullText);
    textEl.innerHTML = (_sd.text ? renderMarkdown(_sd.text) : "") + _streamPreviewHTML(_sd);
    _wrapStreamWords(textEl);
    scrollToBottom();
  }, o || _streamOpts);
  let _coworkFiles = null;
  let _coworkUsage = null;
  let _coworkStatus = null;
  let _coworkBgRunning = false;
  let _coworkStopped = false;
  const _isSteerRestartTarget = () => !!state._steerRestartItem && (state._steerRestartFor === "temp" ? !conv : !!conv && state._steerRestartFor === conv.id);
  const _doStream = async (h, o) => {
    if (!_isCoworkSend) return _doStreamNormal(h, o);
    const _group = _coworkModelOf(conv) || _coworkModelSnapshot();
    const _onState = (patch) => {
      if (!conv) return;
      const p = Object.assign({}, patch);
      if (p.runningMsgId === undefined && conv.cowork && conv.cowork.runningMsgId == null && p.runningInteractionId !== null) p.runningMsgId = msgId;
      _coworkPatchConv(conv, p);
    };
    const _staleRunning = conv && conv.cowork && conv.cowork.runningInteractionId;
    if (_staleRunning) { try { _coworkCancelInteraction(_staleRunning).catch(() => {}); } catch (_) {} }
    _onState({ runningInteractionId: null, runningBeforePaths: null, runningMsgId: msgId, runningStartedAt: Date.now(), model: _group });
    _coworkActivityStartedAt = Date.now();
    let _res;
    try {
    _res = await _coworkRunTurn({
      conv: conv,
      msgId: msgId,
      text: text,
      files: files,
      group: _group,
      callbacks: {
        onText: (chunk) => {
          _markSearchingDoneOnce();
          _markThinkingDoneOnce();
          _markCodeExecDoneOnce();
          fullText += chunk;
          clearTimeout(_saveTimeout);
          _saveTimeout = setTimeout(() => {
            if (!conv) return;
            const lastUserMsg = conv.messages[conv.messages.length - 1];
            const partial = { role: "assistant", text: fullText, id: state.streamMsgId || genId(), _partialStream: true };
            const _actSnap = _coworkActivitySnapshot(_coworkAct, _coworkActivityStartedAt, true);
            if (_actSnap) partial.coworkActivity = _actSnap;
            if (_thinkingText) partial.thinking = _thinkingText;
            if (_thinkingMs) partial.thinkingMs = _thinkingMs;
            if (lastUserMsg && lastUserMsg.role === "user") conv.messages.push(partial);
            else if (conv.messages.length === 0) conv.messages.push(partial);
            else {
              const existingPartial = conv.messages.find((m) => m._partialStream && m.id === (state.streamMsgId || msgId));
              if (existingPartial) {
                existingPartial.text = fullText;
                if (partial.coworkActivity) existingPartial.coworkActivity = partial.coworkActivity;
                if (partial.thinking) existingPartial.thinking = partial.thinking;
                if (partial.thinkingMs) existingPartial.thinkingMs = partial.thinkingMs;
              } else conv.messages.push(partial);
            }
            conv.updatedAt = Date.now();
            upsertConv(conv);
          }, 2000);
          if (!_ensureStreamDom()) return;
          const _sd = _streamDisplayText(fullText);
          textEl.innerHTML = (_sd.text ? renderMarkdown(_sd.text) : "") + _streamPreviewHTML(_sd);
          _wrapStreamWords(textEl);
          scrollToBottom();
        },
        onThinking: _streamOpts.onThinkingChunk,
        onSearchStatus: _streamOpts.onSearchStatusChunk,
        onActivity: _streamOpts.onCoworkActivity,
        onUsage: (u) => { _coworkUsage = u; },
        onState: _onState,
        onNotice: (m) => { try { showToast(_aiSvgInfo + " " + m); } catch (_) {} },
      },
    });
    } catch (err) {
      if (conv) {
        const _completedId = (conv.cowork && conv.cowork.completedInteractionId) || null;
        const _runningId = conv.cowork && conv.cowork.runningInteractionId;
        if (_runningId && _runningId !== _completedId) { try { _coworkCancelInteraction(_runningId).catch(() => {}); } catch (_) {} }
        _coworkPatchConv(conv, { runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null, interactionId: _completedId });
      }
      throw err;
    }
    _coworkFiles = _res.coworkFiles || null;
    _coworkUsage = _res.usage || _coworkUsage;
    _coworkStatus = _res.status || null;
    _coworkBgRunning = !!_res._coworkAbortedBackground;
    _coworkStopped = !!_res._coworkStopped;
    if (_coworkStopped && !fullText && !_isSteerRestartTarget()) fullText = "Stopped.";
    return _res;
  };
  try {
    let _streamResult = await _doStream(history);
    // An empty 200 response (no text, no finish reason) is usually a dropped
    // upstream connection. Retry quietly instead of showing an error.
    let _emptyRetries = 0;
    while (!_isCoworkSend && !fullText && !_streamResult.finishReason && _emptyRetries < 2 &&
           !state.abortCtrl?.signal?.aborted && !_thinkingText && !_searchingBlock && !_codeExecData) {
      _emptyRetries++;
      await new Promise((r) => setTimeout(r, 800 * _emptyRetries));
      _streamResult = await _doStream(history);
    }
    let finishReason = _streamResult.finishReason;
    if (_streamResult.groundingMetadata) {

      if (_groundingMetadata?.groundingChunks) {
        const existingUris = new Set(_groundingMetadata.groundingChunks.map(c => c?.web?.uri));
        const newChunks = (_streamResult.groundingMetadata.groundingChunks || []).filter(c => !existingUris.has(c?.web?.uri));
        _groundingMetadata = { groundingChunks: [..._groundingMetadata.groundingChunks, ...newChunks] };
      } else {
        _groundingMetadata = _streamResult.groundingMetadata;
      }
    }
    if (_streamResult.modelId) {
      _usedModelId = _canonicalModelId(_streamResult.modelId);
      _usedModelName = _safeModelLabel(_usedModelId, "");
    }
    while (!_isCoworkSend && (finishReason === "MAX_TOKENS" || finishReason === "STREAM_INTERRUPTED") && continueCount < MAX_CONTINUATIONS && !state.abortCtrl?.signal?.aborted) {
      continueCount++;
      const contHistory = [
        ...history,
        { role: "model", parts: [{ text: fullText }] },
        { role: "user", parts: [{ text: CONTINUE_PROMPT }] }
      ];
      _streamResult = await _doStream(contHistory, { ..._streamOpts, model: _usedModelId || void 0 });
      finishReason = _streamResult.finishReason;
      if (_streamResult.groundingMetadata) {

      if (_groundingMetadata?.groundingChunks) {
        const existingUris = new Set(_groundingMetadata.groundingChunks.map(c => c?.web?.uri));
        const newChunks = (_streamResult.groundingMetadata.groundingChunks || []).filter(c => !existingUris.has(c?.web?.uri));
        _groundingMetadata = { groundingChunks: [..._groundingMetadata.groundingChunks, ...newChunks] };
      } else {
        _groundingMetadata = _streamResult.groundingMetadata;
      }
    }
    }
   } catch (err) {
    if (err?._jailbreakBlocked) {

      _hideTypingIndicator();
      if (state.convId && !state.isTemp) {
        deleteConv(state.convId);
      }
      state.convId = null;
      updateOwnedUrl();
      _coworkResetDraftState();
      state.tempHistory = [];
      state.isStreaming = false;
      state.abortCtrl = null;
      state.streamConvId = null;
      state.streamMsgId = null;
      setSendState(false);
      _syncInputBusyUi();
      showWelcome();
      renderSidebar();
      showToast(`${_aiSvgWarn} This request cannot be processed because it violates EmeraldNetwork usage policies.`, "error");
      return;
    }
    _hideTypingIndicator();
    if (!aiDiv) {
      aiDiv = _viewingStreamView() ? appendAIMessageDOM("", msgId, true) : _buildAIDOM("", true);
      textEl = aiDiv.querySelector(".message-text");
    }
    if (!_isSteerRestartTarget() && !(err.name === "AbortError" && fullText)) {
      if (fullText) {
        showToast(`${_aiSvgWarn} The connection dropped \u2014 the partial answer was kept.`, "error");
      } else {
        textEl.innerHTML = `<span class="md-error">${escapeHtml(aiChatErrorText(err, "generating the response"))}</span>`;
      }
    }
  }
  try {
  _hideTypingIndicator();

  _markSearchingDoneOnce();
  _markThinkingDoneOnce();
  _markCodeExecDoneOnce();
  if (!fullText && !aiDiv && !_isSteerRestartTarget()) {
    aiDiv = _viewingStreamView() ? appendAIMessageDOM("", msgId, true) : _buildAIDOM("", true);
    textEl = aiDiv.querySelector(".message-text");
  }
  if (!fullText && aiDiv && textEl && !_isSteerRestartTarget() && !textEl.querySelector(".md-error")) {
    textEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("generating the response"))}</span>`;
  }
  if (fullText && !aiDiv) {

    aiDiv = _viewingStreamView() ? appendAIMessageDOM("", msgId, true) : buildAIBubbleDOM("", msgId, false);
    textEl = aiDiv.querySelector(".message-text");
    textEl.classList.remove("stream-reveal");
  }
  if (fullText && aiDiv) {
    let displayText = fullText;
    const memMatches = _extractMemories(fullText);
    const memoriesAdded = memMatches.map((m) => m.text).filter(Boolean);
    memoriesAdded.forEach((text2) => addMemory(text2));
    displayText = _stripMemoryTags(displayText).replace(/\n{3,}/g, "\n\n").trim();
    displayText = _stripThinkingPreamble(displayText).replace(/^\s+/, "");
    const memoryAdded = memoriesAdded.length > 0;
    const _imgTags = extractImageTags(displayText);
    const _imgPrompt = _imgTags.genPrompt;
    const _imgEditPrompt = _imgTags.editPrompt;
    const _imgPromptFinal = _imgEditPrompt || _imgPrompt;
    displayText = stripImageTags(displayText);
    const _quizResult = _extractQuiz(displayText);
    const quizData = _quizResult.quizData;
    const beforeQuizText = _quizResult.before;
    const afterQuizText = _quizResult.after;
    const _quizParseFailed = _quizResult.parseFailed;
    displayText = _quizResult.before;
    const _askResult = _extractAsk(displayText);
    const askData = _askResult.askData;
    const beforeAskText = _askResult.before;
    const afterAskText = _askResult.after;
    const _askParseFailed = _askResult.parseFailed;
    displayText = _askResult.before;
    const _appRaw = (quizData || _quizParseFailed || askData || _askParseFailed) ? { appData: null, parseFailed: false, before: displayText, after: "" } : _extractEmeraldApp(displayText);
    const appData = _appRaw.appData;
    const beforeAppText = _appRaw.before;
    const afterAppText = _appRaw.after;
    const _appParseFailed = _appRaw.parseFailed;
    displayText = beforeAppText;
    let _fEditRes = null;
    if (!(quizData || _quizParseFailed || askData || _askParseFailed || appData || _appParseFailed)) {
      const _fe = _extractFileEdit(fullText);
      if (_fe.edit || _fe.parseFailed) {
        displayText = _fe.before;
        _fEditRes = _fe;
      }
    }
    let _fileEditOutcome = null;
    textEl.classList.remove("stream-reveal");
    const _textToShow = (quizData || _quizParseFailed) ? beforeQuizText : displayText;
    const _hasOtherContent = !!(quizData || _quizParseFailed || askData || _askParseFailed || appData || _appParseFailed || _fEditRes || _imgPromptFinal || memoryAdded);
    if (_textToShow) {
      textEl.innerHTML = renderMarkdown(_textToShow);
    } else if (_hasOtherContent) {
      textEl.innerHTML = "";
      textEl.classList.add("message-text--empty");
    } else {
      textEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("generating the response"))}</span>`;
    }
    if (memoryAdded) {
      const badge = document.createElement("div");
      badge.className = "memory-badge";
      const cnt = memoriesAdded.length > 1 ? `Updated ${memoriesAdded.length} memories` : "Updated memory";
      badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg> ${cnt}`;
      aiDiv.querySelector(".message-sender").insertAdjacentElement("afterend", badge);
    }
    if (quizData) {
      const qid = "quiz_" + genId();
      quizData._id = qid;
      window._quizzes = window._quizzes || {};
      window._quizzes[qid] = { data: quizData, answers: {}, submitted: false };
      const cardEl = document.createElement("div");
      cardEl.innerHTML = quizCardHTML(qid, quizData);

      textEl.insertAdjacentElement("afterend", cardEl.firstElementChild);
      if (afterQuizText) {
        const afterEl = document.createElement("div");
        afterEl.className = "message-text md-content";
        afterEl.style.marginTop = "8px";
        afterEl.innerHTML = renderMarkdown(afterQuizText);
        textEl.nextElementSibling.insertAdjacentElement("afterend", afterEl);
      }
    } else if (_quizParseFailed) {
      const errCard = document.createElement("div");
      errCard.innerHTML = quizErrorCardHTML();
      textEl.insertAdjacentElement("afterend", errCard.firstElementChild);
    }
    let _askCard = null;
    if (askData) {
      _askCard = { id: _nextAskUid(), kind: "chat", data: askData, answers: {}, submitted: false, msgId: msgId, convId: conv ? conv.id : null };
      const cardEl = renderAskCardElement(_askCard, { msgId: msgId, kind: "chat" });
      if (cardEl) {
        textEl.insertAdjacentElement("afterend", cardEl);
        if (afterAskText) {
          const afterEl = document.createElement("div");
          afterEl.className = "message-text md-content";
          afterEl.style.marginTop = "8px";
          afterEl.innerHTML = renderMarkdown(afterAskText);
          cardEl.insertAdjacentElement("afterend", afterEl);
        }
      }
    } else if (_askParseFailed) {
      const errCard = document.createElement("div");
      errCard.innerHTML = askErrorCardHTML();
      textEl.insertAdjacentElement("afterend", errCard.firstElementChild);
    }
    if (appData) {
      renderEsAppCard(textEl, appData, afterAppText, msgId);
    } else if (_appParseFailed) {
      renderEsAppErrorCard(textEl);
    }
    if (_fEditRes) {
      _fileEditOutcome = await _efApplyEdit(_fEditRes, msgId, text);
      renderFileEditBadge(aiDiv, _fileEditOutcome);
    }
    const _groundingSources = extractGroundingSources(_groundingMetadata);
    const _allSources = [..._groundingSources, ..._webSources];

    renderCitations(aiDiv, _allSources);
    if (_allSources.length) _stripSourcesFromHTML(textEl);
    if (_isCoworkSend && conv) {
      if (_coworkFiles && _coworkFiles.length) _appendCoworkFilesToBubble(aiDiv, conv.id, _coworkFiles);
      _coworkLinkifyWorkspaceFiles(aiDiv, conv.id);
      _coworkActivityFinish(_coworkAct.block);
      if (_coworkStatus === "incomplete") {
        const _cb = document.createElement("button");
        _cb.className = "cowork-continue-btn";
        _cb.textContent = "Continue task";
        _cb.addEventListener("click", () => _coworkContinueFromMsg());
        aiDiv.querySelector(".message-body").appendChild(_cb);
      }
    }
    aiDiv.querySelectorAll(".message-actions").forEach((el) => el.remove());
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(msgId));
    const _suggestions = _extractSuggestions(fullText);
    if (aiDiv) {
      aiDiv.dataset.modelId = _usedModelId || "";
      aiDiv.dataset.modelName = _usedModelName || "";
    }
    const savedText = memoryAdded ? memMatches.map((m) => m.tag).join(" ") + " " + displayText : displayText;
    if (conv) {
      conv.messages = conv.messages.filter((m) => !(m._partialStream && m.id === msgId));
      conv.messages.push({
        role: "assistant",
        text: savedText,
        id: msgId,
        modelId: _usedModelId || void 0,
        modelName: _usedModelName || void 0,
        suggestions: _suggestions.length ? _suggestions : void 0,
        hasMemory: !!memoryAdded,
        hasQuiz: !!(quizData || _quizParseFailed),
        quizData: quizData || void 0,
        quizTextBefore: (quizData || _quizParseFailed) ? beforeQuizText : void 0,
        quizTextAfter: (quizData || _quizParseFailed) ? afterQuizText : void 0,
        askCards: _askCard ? [_askCard] : void 0,
        askTextAfter: (_askCard && afterAskText) ? afterAskText : void 0,
        hasEsApp: !!(appData || _appParseFailed),
        esAppData: appData || void 0,
        esAppTextBefore: (appData || _appParseFailed) ? beforeAppText : void 0,
        esAppTextAfter: (appData || _appParseFailed) ? afterAppText : void 0,
        fileEdit: _fileEditOutcome || void 0,
        imagePrompt: _imgPromptFinal || void 0,
        imageMode: _imgEditPrompt ? "edit" : (_imgPrompt ? "generate" : void 0),

        thinking: _thinkingText || void 0,
        thinkingMs: _thinkingMs || void 0,
        codeExec: _isCoworkSend ? void 0 : ((_codeExecData && (_codeExecData.code || _codeExecData.output)) ? { language: _codeExecData.language, code: _codeExecData.code, outcome: _codeExecData.outcome, output: _codeExecData.output } : void 0),
        codeExecMs: _isCoworkSend ? void 0 : (_codeExecMs || void 0),
        coworkActivity: _isCoworkSend ? _coworkActivitySnapshot(_coworkAct, _coworkActivityStartedAt, false) : void 0,
        sources: _allSources.length ? _allSources.map(s => ({ title: s.title || '', uri: s.uri })) : void 0,
        coworkFiles: (_isCoworkSend && _coworkFiles && _coworkFiles.length) ? _coworkFiles : void 0,
        coworkIncomplete: (_isCoworkSend && _coworkStatus === "incomplete") ? true : void 0
      });
      if (_isCoworkSend) {
        const _cwAskCards = _askCoworkTakeCards(conv, msgId);
        if (_cwAskCards && _cwAskCards.length) conv.messages[conv.messages.length - 1].askCards = _cwAskCards;
      }
      conv.updatedAt = Date.now();
      upsertConv(conv);
    } else {
      state.tempHistory.push({ role: "model", parts: [{ text: savedText }] });

      if (quizData) state.tempHistory.push({ role: "user", parts: [{ text: "[User started a quiz — no text message]" }] });
    }
    if (_imgPromptFinal) {
      runImageTags(aiDiv, fullText, state.convId, msgId, { files, userText: text });
    }

    processImageSearchTags(aiDiv, state.convId, msgId);

    if (_suggestions.length) insertSuggestionsEl(aiDiv.querySelector(".message-body"), _suggestions);
  } else if (aiDiv && textEl && _isSteerRestartTarget()) {
    if (_isCoworkSend) {
      try { _coworkActivityFinish(_coworkAct.block); } catch (_) {}
    }
    const staleErr = textEl.querySelector(".md-error");
    if (staleErr) staleErr.remove();
    const _actSnap = _isCoworkSend ? _coworkActivitySnapshot(_coworkAct, _coworkActivityStartedAt, false) : void 0;
    const _codeExec = (!_isCoworkSend && _codeExecData && (_codeExecData.code || _codeExecData.output))
      ? { language: _codeExecData.language, code: _codeExecData.code, outcome: _codeExecData.outcome, output: _codeExecData.output }
      : void 0;
    const _steerAskCards = _isCoworkSend ? _askCoworkTakeCards(conv, msgId) : void 0;
    const _hasRetained = !!(_actSnap || _thinkingText || _thinkingBlock || _codeExec || _searchingBlock);
    if (_hasRetained || (_steerAskCards && _steerAskCards.length)) {
      const retainedMsg = {
        role: "assistant",
        text: "",
        id: msgId,
        modelId: _usedModelId || void 0,
        modelName: _usedModelName || void 0,
        thinking: _thinkingText || void 0,
        thinkingMs: _thinkingMs || void 0,
        codeExec: _codeExec,
        codeExecMs: _codeExecMs || void 0,
        coworkActivity: _actSnap || void 0,
        askCards: (_steerAskCards && _steerAskCards.length) ? _steerAskCards : void 0,
        _activityOnly: true
      };
      if (conv) {
        conv.messages = (conv.messages || []).filter((m) => !(m._partialStream && m.id === msgId));
        conv.messages.push(retainedMsg);
        conv.updatedAt = Date.now();
        upsertConv(conv);
      }
      aiDiv.dataset.modelId = _usedModelId || "";
      aiDiv.dataset.modelName = _usedModelName || "";
    } else {
      try { aiDiv.remove(); } catch (_) {}
      aiDiv = null;
      textEl = null;
    }
  } else if (aiDiv && textEl) {
    const errorText = textEl.querySelector(".md-error")?.textContent || "An error occurred.";
    if (_isCoworkSend) { try { _coworkActivityFinish(_coworkAct.block); } catch (_) {} }
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(msgId));
    if (conv) {
      const _errMsg = { role: "assistant", text: errorText, id: msgId, isError: true };
      if (_isCoworkSend) {
        const _aSnap = _coworkActivitySnapshot(_coworkAct, _coworkActivityStartedAt, false);
        if (_aSnap) _errMsg.coworkActivity = _aSnap;
        if (_thinkingText) _errMsg.thinking = _thinkingText;
        if (_thinkingMs) _errMsg.thinkingMs = _thinkingMs;
        const _retAsk = _askCoworkTakeCards(conv, msgId);
        if (_retAsk && _retAsk.length) _errMsg.askCards = _retAsk;
      }
      conv.messages.push(_errMsg);
      conv.updatedAt = Date.now();
      upsertConv(conv);
    } else {
      state.tempHistory.push({ role: "model", parts: [{ text: errorText }] });
    }
  }
  } catch (postErr) {
    console.warn("Post-stream processing failed:", postErr);
    if (aiDiv && textEl && !textEl.querySelector(".md-error")) {
      textEl.insertAdjacentHTML("beforeend", `<div class="md-error">${escapeHtml(aiErrorMessage("finishing the response"))}</div>`);
    }
  }
  updateLastMsgActions();
  state.isStreaming = false;
  state.abortCtrl = null;
  state.streamConvId = null;
  state.streamMsgId = null;
  setSendState(false);
  if (_isCoworkSend && _coworkStopped && !state._steerRestartItem) showToast(_aiSvgInfo + " Stopped");
  else if (_isCoworkSend && _coworkBgRunning) showToast(`${_aiSvgInfo} Connection lost — Cowork is still running in the background, reopen this chat to check its result.`);
  if (_isCoworkSend) _refreshCoworkChrome();
  _syncInputBusyUi();
  scrollToBottom();
  if (_isSteerRestartTarget()) {
    const _ritem = state._steerRestartItem;
    state._steerRestartItem = null;
    state._steerRestartFor = null;
    handleSend({ silent: true, silentText: _ritem.mergedText, recordText: _ritem.text, msgId: _ritem.msgId, steerShown: true, files: _ritem.files });
  } else {
    state._steerLastMerged = null;
  }
}
const HISTORY_MAX_MSGS = 30;
const HISTORY_FULL_TAIL = 6;
const HISTORY_MAX_CHARS = 1200;
function buildHistory(conv) {
  if (conv) {
    const allMsgs = conv.messages.slice(-HISTORY_MAX_MSGS).filter((m) => !m._activityOnly);
    const msgs = allMsgs.map((m, idx, arr) => {
      let text = m.text || "";
      text = text.replace(/<quiz(?:\s[^>]*)?>[\s\S]*?<\/quiz\s*>/gi, "[A quiz was provided here]");
      text = text.replace(/<es-app(?:\s[^>]*)?>[\s\S]*?<\/es-app\s*>/gi, "[Content was offered for import to EmeraldSuite]");
      text = text.replace(/<es-edit(?:\s[^>]*)?>[\s\S]*?<\/es-edit\s*>/gi, "[Update was applied to your file in EmeraldSuite]");
      if (Array.isArray(m.askCards) && m.askCards.length) {
        const _askHist = m.askCards.map((c) => _askHistoryText(c)).filter(Boolean).join("\n");
        if (_askHist) text = (text ? text + "\n\n" : "") + _askHist;
      }

      text = _stripSuggestionsTag(text);
      text = _stripMemoryTags(text).replace(/\[GENERATE_IMAGE:\s*[^\]]+\]/g, "").replace(/\[EDIT_IMAGE:\s*[^\]]+\]/g, "").replace(/\[IMAGE:\s*[^\]]+\]/g, "").replace(/\[IMAGE_SEARCH:\s*[^\]]+\]/g, "").trim();
      if (m.imagePrompt) {

        const _ip = String(m.imagePrompt).replace(/\s+/g, " ").trim();
        text += `\n[${m.imageMode === "edit" ? "Image edited" : "Image generated"}: "${_ip.slice(0, 200)}${_ip.length > 200 ? "…" : ""}"]`;
      }
      // The current turn's files are sent separately; include older turns' file text here.
      if (idx < arr.length - 1 && Array.isArray(m.files) && m.files.length) {
        const fileText = _contextFileText(m.files);
        if (fileText) text += (text ? "\n" : "") + fileText;
      }
      const isRecent = idx >= arr.length - HISTORY_FULL_TAIL;
      if (!isRecent && text.length > HISTORY_MAX_CHARS) {
        text = text.slice(0, HISTORY_MAX_CHARS) + " […]";
      }
      if (m.role === "user" && !text) text = "[No text content]";
      return {
        role: m.role === "user" ? "user" : "model",
        parts: [{ text }]
      };
    });
    if (window._quizzes) {
      const branchQuizIds = new Set(
        conv.messages.filter((m) => m.hasQuiz && m.quizData && m.quizData._id).map((m) => m.quizData._id)
      );
      const submitted = Object.values(window._quizzes).filter(function(q) {
        return q.submitted && branchQuizIds.has(q.data && q.data._id);
      });
      if (submitted.length > 0 && msgs.length > 0) {
        const quizLines = submitted.map(function(q) {
          const answerDetails = q.data.questions.map(function(qq, i) {
            const type = qq.type || "mcq";
            const raw = q.answers[i];
            let chosenTxt, correctTxt, ok;
            if (type === "mcq") {
              chosenTxt = (raw == null) ? "skipped" : `"${qq.options[raw] ?? raw}"`;
              correctTxt = `"${qq.options[qq.answer] ?? qq.answer}"`;
              ok = raw === qq.answer;
            } else if (type === "multi") {
              const cs = (qq.answer || []).map(Number);
              const chs = Array.isArray(raw) ? raw.map(Number) : [];
              ok = cs.length === chs.length && cs.every(function(v) { return chs.includes(v); });
              const fmt = function(arr) { return arr.length ? arr.map(function(o) { return `"${qq.options[o] ?? String.fromCharCode(65 + o)}"`; }).join(", ") : "skipped"; };
              chosenTxt = fmt(chs);
              correctTxt = fmt(cs);
            } else if (type === "matching") {
              const n = Math.min((qq.left || []).length, (qq.right || []).length);
              const perm = qq._rightPerm || (qq._rightPerm = _shuffledIdx(n));
              const chs = Array.isArray(raw) ? raw : [];
              ok = true;
              const chosenPairs = [];
              const correctPairs = [];
              for (let li = 0; li < n; li++) {
                const ri = Number(qq.answer && qq.answer[li]);
                const disp = Number(chs[li]);
                const chRight = (qq.right || [])[perm[disp]];
                const coRight = (qq.right || [])[ri];
                chosenPairs.push(`"${qq.left[li]} → ${chRight == null || chRight === "" ? "skipped" : chRight}"`);
                correctPairs.push(`"${qq.left[li]} → ${coRight || ""}"`);
                if (perm.indexOf(ri) !== disp) ok = false;
              }
              chosenTxt = chosenPairs.join(", ");
              correctTxt = correctPairs.join(", ");
            } else if (type === "fill") {
              chosenTxt = (raw != null && String(raw).trim()) ? `"${raw}"` : "skipped";
              correctTxt = `"${qq.answer}"`;
              const ua = (raw || "").toString().trim().toLowerCase();
              const ca = (qq.answer || "").trim().toLowerCase();
              ok = ua === ca || ca.split("|").map(function(s) { return s.trim(); }).includes(ua);
            } else {
              chosenTxt = (raw != null && String(raw).trim()) ? `"${raw}"` : "skipped";
              correctTxt = "(essay — no fixed answer)";
              ok = null;
            }
            const result = ok === null ? "ESSAY" : ok ? "CORRECT" : "WRONG";
            return `Q${i + 1}: "${qq.q}" - User chose: ${chosenTxt}, Correct: ${correctTxt}, ${result}`;
          }).join("; ");
          const totalCount = q.autoTotal != null ? q.autoTotal : q.data.questions.length;
          return '[QUIZ RESULT: "' + q.data.title + '" - Score ' + q.score + "/" + totalCount + ". Answers: " + answerDetails + "]";
        });
        msgs[msgs.length - 1].parts[0].text += "\n\n" + quizLines.join("\n");
      }
    }
    return msgs;
  }

  return state.tempHistory.map((m) => (m.role === "model" && m.parts && m.parts[0]
    ? { ...m, parts: [{ ...m.parts[0], text: _stripSuggestionsTag(m.parts[0].text) }] }
    : m));
}
const CONTEXT_ARCHIVE_MAX_MSGS = 500;
const CONTEXT_ARCHIVE_TEXT_MAX_CHARS = 12000;
function _contextFileText(files) {
  if (!Array.isArray(files) || !files.length) return "";
  const out = [];
  for (const f of files) {
    if (!f) continue;
    const name = f.name || "attachment";
    const type = f.type || "application/octet-stream";
    out.push(`[File: ${name} (${type})]`);
    if (typeof f.extractedText === "string" && f.extractedText.trim()) {
      out.push(f.extractedText.trim());
      continue;
    }
    const lowerType = String(type).toLowerCase();
    const isText = lowerType.startsWith("text/") || /json|xml|yaml|csv|javascript|x-sh|shellscript/.test(lowerType);
    if (isText && typeof f.data === "string" && f.data && f.data.length <= 200000) {
      try {
        const b64 = f.data.includes(",") ? f.data.split(",")[1] : f.data;
        const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
        out.push(new TextDecoder("utf-8").decode(bytes));
      } catch {}
    }
  }
  return out.join("\n");
}
function _contextArchiveText(m) {
  let text = m.text || "";
  text = text.replace(/<quiz(?:\s[^>]*)?>[\s\S]*?<\/quiz\s*>/gi, "[A quiz was provided here]");
  text = text.replace(/<es-app(?:\s[^>]*)?>[\s\S]*?<\/es-app\s*>/gi, "[Content was offered for import to EmeraldSuite]");
  text = text.replace(/<es-edit(?:\s[^>]*)?>[\s\S]*?<\/es-edit\s*>/gi, "[Update was applied to your file in EmeraldSuite]");
  if (Array.isArray(m.askCards) && m.askCards.length) {
    const _askHist = m.askCards.map((c) => _askHistoryText(c)).filter(Boolean).join("\n");
    if (_askHist) text = (text ? text + "\n\n" : "") + _askHist;
  }
  text = _stripSuggestionsTag(text);
  text = _stripMemoryTags(text).replace(/\[GENERATE_IMAGE:\s*[^\]]+\]/g, "").replace(/\[EDIT_IMAGE:\s*[^\]]+\]/g, "").replace(/\[IMAGE:\s*[^\]]+\]/g, "").replace(/\[IMAGE_SEARCH:\s*[^\]]+\]/g, "").trim();
  if (m.imagePrompt) {
    const _ip = String(m.imagePrompt).replace(/\s+/g, " ").trim();
    text += `\n[${m.imageMode === "edit" ? "Image edited" : "Image generated"}: "${_ip.slice(0, 200)}${_ip.length > 200 ? "…" : ""}"]`;
  }
  const fileText = _contextFileText(m.files);
  if (fileText) text += (text ? "\n" : "") + fileText;
  if (m.role === "user" && !text) text = "[No text content]";
  return text.slice(0, CONTEXT_ARCHIVE_TEXT_MAX_CHARS);
}
function buildContextArchive(conv, recentCount = HISTORY_MAX_MSGS) {
  if (!conv || !Array.isArray(conv.messages)) return [];
  const allMsgs = conv.messages;
  const split = Math.max(0, allMsgs.length - recentCount);
  return allMsgs.slice(0, split).slice(-CONTEXT_ARCHIVE_MAX_MSGS).map(m => ({
    id: m.id || null,
    role: m.role === "user" ? "user" : "model",
    text: _contextArchiveText(m)
  })).filter(m => m.text);
}
function setSendState(sending) {
  const btn = $("sendBtn");
  if (!btn) return;
  document.querySelectorAll(".msg-suggestions").forEach((el) => el.classList.toggle("is-busy", !!sending));
  let glyph;
  if (sending) {
    const _hasInput = !!((($("chatInput") || {}).value || "").trim() || (state.attachments && state.attachments.length));
    btn.title = _hasInput ? "Send steering message" : "Stop";
    btn.onclick = _hasInput ? (() => handleSend()) : stopStreaming;
    glyph = _hasInput
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
  } else {
    btn.title = "Send";
    btn.onclick = handleSend;
    glyph = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
  }
  if (btn.innerHTML === glyph) return;
  btn.dataset.swapping = "1";
  btn.style.opacity = "0";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    btn.innerHTML = glyph;
    btn.style.opacity = "";
    btn.dataset.swapping = "0";
  }));
}
function stopStreaming() {
  const _streamConv = state.streamConvId ? getConv(state.streamConvId) : (state.convId ? getConv(state.convId) : null);
  const _isCoworkStream = !!state.isStreaming && _isCoworkConv(_streamConv);
  if (_isCoworkStream && _streamConv) {
    state._coworkStopRequestedFor = _streamConv.id;
    const btn = $("sendBtn");
    if (btn) btn.title = "Stopping…";
    state.abortCtrl?.abort();
    return;
  }
  state.abortCtrl?.abort();
  state.isStreaming = false;
  state.streamConvId = null;
  state.streamMsgId = null;
  setSendState(false);
  _syncInputBusyUi();
  $("typingIndicator").style.display = "none";
}
async function regenerateMessage(msgEl) {
  if (state.isStreaming || !state.convId) return;
  if (_isCoworkConv(getConv(state.convId))) return;
  _autoScrollSticky = true;
  const conv = getConv(state.convId);
  if (!conv) return;
  const apiKey = getApiKey();
  if (!apiKey) {
    showToast(`${_aiSvgError} No API key set`, "error");
    return;
  }
  const msgId = msgEl?.dataset?.msgId;
  const idx = conv.messages.findIndex((m) => m.id === msgId);
  if (idx < 0) return;
  const currentMsg = conv.messages[idx];
  const regenBranchId = currentMsg._regenBranchRef || msgId;

  if (regenBranchId === "__proto__" || regenBranchId === "constructor" || regenBranchId === "prototype") return;
  conv._regenBranches = conv._regenBranches || Object.create(null);
  if (!conv._regenBranches[regenBranchId]) {
    conv._regenBranches[regenBranchId] = { variants: [], current: -1 };
  }
  const regenBranch = conv._regenBranches[regenBranchId];
  if (regenBranch.variants.length >= MAX_CHAT_BRANCH_VARIANTS) {
    showChatBranchLimitToast("ai");
    return;
  }
  const currentVariant = { ...currentMsg, _regenBranchRef: regenBranchId };
  if (regenBranch.variants.length === 0) {
    regenBranch.variants.push(currentVariant);
  } else if (regenBranch.current >= 0) {
    regenBranch.variants[regenBranch.current] = currentVariant;
  }

  const regenTail = conv.messages.slice(idx + 1).map((m) => ({ ...m }));
  conv.messages = conv.messages.slice(0, idx);
  conv._regenBranches[regenBranchId] = regenBranch;
  upsertConv(conv);

  const _allMsgEls = Array.from($("messagesArea").querySelectorAll(".message:not(#typingIndicator)"));
  const _domIdx = _allMsgEls.indexOf(msgEl);
  if (_domIdx >= 0) _allMsgEls.slice(_domIdx).forEach((el) => el.remove());
  else msgEl.remove();

  if (regenBranch.variants.length > 0 && regenBranch.current >= 0) {
    if (typeof regenBranch.current !== "number") return;
    const curIdx = regenBranch.current;
    if (!Number.isInteger(curIdx) || curIdx < 0 || curIdx >= regenBranch.variants.length) return;

    const variant = regenBranch.variants[curIdx];
    if (variant) safeSetProp(variant, "_regenTail", regenTail);
  }
  const history = buildHistory(conv);
  const userMsgIdx = idx - 1;
  if (userMsgIdx >= 0) {
    const userMsg = conv.messages[userMsgIdx];
    if (userMsg.files && userMsg.files.length) {
      const fileParts = _safeBuildFileParts(userMsg.files);
      if (fileParts.length && history.length) {
        const last = history[history.length - 1];
        if (last?.parts?.length) last.parts.push(...fileParts);
      }
    }
  }
  const regenUserText = (userMsgIdx >= 0 && conv.messages[userMsgIdx] && conv.messages[userMsgIdx].text) || "";

  const regenFiles = (userMsgIdx >= 0 && conv.messages[userMsgIdx] && conv.messages[userMsgIdx].files) || [];
  _efResetWriteGate();
  await _refreshConnectionPrefs();
  try {
    const fileCtx = await _suiteAutoContext(regenUserText);
    if (fileCtx && history.length && history[history.length - 1]?.parts?.length) {
      history[history.length - 1].parts.unshift({ text: fileCtx });
    }
  } catch (e) { console.warn("File context failed:", e); }
  state.isStreaming = true;
  state.abortCtrl = new AbortController();
  state.streamConvId = conv ? conv.id : null;
  setSendState(true);
  _syncInputBusyUi();
  const _lastUserText = history.length ? history[history.length - 1]?.parts?.[0]?.text || "" : "";
  const _wsNeeded = detectWebSearchIntent(_lastUserText);
  const _urlsInMsg = extractUrls(_lastUserText);
  let _webSources = [];
  if (_wsNeeded && !_urlsInMsg.length) {
    try {
      const _results = await performAdvancedSearch(_lastUserText);
      if (_results.contextText) {
        _webSources.push(..._results.sources);
        const ctx = _results.contextText + "\n";
        const last = history[history.length - 1];
        if (last?.parts?.length) last.parts[0] = { text: ctx + (last.parts[0]?.text || "") };
      }
    } catch (e) {
      console.warn("Web search failed:", e);
      showToast(`${_aiSvgWarn} Web search unavailable — proceeding without context.`);
    }
  }
  let _groundingMetadata = null;
  const newId = genId();
  state.streamMsgId = newId;
  const rTypingEl = $("typingIndicator");
  rTypingEl.style.display = "flex";
  scrollToBottom();
  let aiDiv = null;
  let textEl = null;
  let fullText = "";
  let _saveTimeout = 0;
  let _usedModelId = "";
  let _usedModelName = "";
  let _thinkingText = "";
  let _thinkingBlock = null;
  let _thinkingDone = false;
  let _thinkingStartedAt = 0;
  let _thinkingMs = 0;
  let _searchingBlock = null;
  let _searchingDone = false;
  let _codeExecBlock = null;
  let _codeExecDone = false;
  let _codeExecData = null;
  let _codeExecStartedAt = 0;
  let _codeExecMs = 0;
  const _markCodeExecDoneOnce = () => {
    if (_codeExecDone) return;
    _codeExecDone = true;
    if (_codeExecBlock) markCodeExecDone(_codeExecBlock);
    if (_codeExecStartedAt && !_codeExecMs) _codeExecMs = Math.max(1, Date.now() - _codeExecStartedAt);
  };
  const _streamViewing = () => _activeStreamTargetsView(state.streamConvId);
  const _ensureStreamDom = () => {
    if (!_streamViewing()) return false;
    if (!aiDiv || !document.body.contains(aiDiv)) {
      _hideTypingIndicator();
      aiDiv = appendAIMessageDOM("", newId, true);
      textEl = aiDiv.querySelector(".message-text");
      textEl.classList.add("stream-reveal");
    }
    return true;
  };
  const _markThinkingDoneOnce = () => {
    if (_thinkingDone) return;
    _thinkingDone = true;
    if (_thinkingBlock) markThinkingDone(_thinkingBlock);
    if (_thinkingStartedAt && !_thinkingMs) _thinkingMs = Math.max(1, Date.now() - _thinkingStartedAt);
  };
  const _markSearchingDoneOnce = () => {
    if (_searchingDone) return;
    _searchingDone = true;
    if (_searchingBlock) markSearchingDone(_searchingBlock);
  };
  try {
    const _streamResult = await streamEmeraldBotResumable(history, apiKey, (chunk) => {
      _markSearchingDoneOnce();
      _markThinkingDoneOnce();
      _markCodeExecDoneOnce();
      fullText += chunk;
      if (!_ensureStreamDom()) return;
      const _sd = _streamDisplayText(fullText);
textEl.innerHTML = (_sd.text ? renderMarkdown(_sd.text) : "") + _streamPreviewHTML(_sd);
      _wrapStreamWords(textEl);
      scrollToBottom();
    }, {
      useUrlContext: _urlsInMsg.length > 0,
      userText: _lastUserText,
      contextArchive: buildContextArchive(conv),
      onSearchStatusChunk: (chunk) => {
        if (!_ensureStreamDom()) return;
        if (!_searchingBlock) _searchingBlock = createSearchingBlock(aiDiv);
        appendSearchingToBlock(_searchingBlock, chunk);
        scrollToBottom();
      },
      onThinkingChunk: (chunk) => {
        _markSearchingDoneOnce();
        if (!_thinkingStartedAt) _thinkingStartedAt = Date.now();
        _thinkingText += chunk;
        if (!_ensureStreamDom()) return;
        if (!_thinkingBlock) _thinkingBlock = createThinkingBlock(aiDiv);
        appendThinkingToBlock(_thinkingBlock, chunk);
        scrollToBottom();
      },
      onCodeExecChunk: (payload) => {
        if (!_codeExecStartedAt) _codeExecStartedAt = Date.now();
        _markSearchingDoneOnce();
        _markThinkingDoneOnce();
        if (!_ensureStreamDom()) return;
        if (!_codeExecBlock) _codeExecBlock = createCodeExecBlock(aiDiv);
        if (!_codeExecData) _codeExecData = { language: "", code: "", outcome: "", output: "" };
        if (payload.type === "code") {
          _codeExecData.language = payload.language || _codeExecData.language;
          _codeExecData.code += payload.code || "";
        } else {
          _codeExecData.outcome = payload.outcome || "";
          _codeExecData.output = payload.output || "";
        }
        appendCodeExecToBlock(_codeExecBlock, payload);
        scrollToBottom();
      }
    }, { useWebSearch: _wsNeeded });
    if (_streamResult.groundingMetadata) {
      if (_groundingMetadata?.groundingChunks) {
        const existingUris = new Set(_groundingMetadata.groundingChunks.map(c => c?.web?.uri));
        const newChunks = (_streamResult.groundingMetadata.groundingChunks || []).filter(c => !existingUris.has(c?.web?.uri));
        _groundingMetadata = { groundingChunks: [..._groundingMetadata.groundingChunks, ...newChunks] };
      } else {
        _groundingMetadata = _streamResult.groundingMetadata;
      }
    }
    if (_streamResult.modelId) {
      _usedModelId = _canonicalModelId(_streamResult.modelId);
      _usedModelName = _safeModelLabel(_usedModelId, "");
    }
  } catch (err) {
    _hideTypingIndicator();
    if (!(err.name === "AbortError" && fullText)) {
      if (fullText) {
        showToast(`${_aiSvgWarn} The connection dropped \u2014 the partial answer was kept.`, "error");
      } else {
        if (!aiDiv) {
          aiDiv = _streamViewing() ? appendAIMessageDOM("", newId, true) : buildAIBubbleDOM("", newId, true);
          textEl = aiDiv.querySelector(".message-text");
        }
        textEl.innerHTML = `<span class="md-error">${escapeHtml(aiChatErrorText(err, "regenerating the response"))}</span>`;
      }
    }
  }
  try {
  _hideTypingIndicator();
  _markSearchingDoneOnce();
  _markThinkingDoneOnce();
  _markCodeExecDoneOnce();
  if (!fullText && !aiDiv) {
    aiDiv = _streamViewing() ? appendAIMessageDOM("", newId, true) : buildAIBubbleDOM("", newId, true);
    textEl = aiDiv.querySelector(".message-text");
  }
  if (!fullText && aiDiv && textEl && !textEl.querySelector(".md-error")) {
    textEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("regenerating the response"))}</span>`;
  }
  if (fullText && !aiDiv) {

    aiDiv = _streamViewing() ? appendAIMessageDOM("", newId, false) : buildAIBubbleDOM("", newId, false);
    textEl = aiDiv.querySelector(".message-text");
    textEl.classList.remove("stream-reveal");
  }
  if (fullText && aiDiv) {
    let displayText = fullText;
    const memMatches = _extractMemories(fullText);
    const memoriesAdded = memMatches.map((m) => m.text).filter(Boolean);
    memoriesAdded.forEach((text) => addMemory(text));
    displayText = _stripMemoryTags(displayText).replace(/\n{3,}/g, "\n\n").trim();
    displayText = _stripThinkingPreamble(displayText).replace(/^\s+/, "");
    const memoryAdded = memoriesAdded.length > 0;
    const imgTags = extractImageTags(displayText);
    const imgPrompt = imgTags.genPrompt;
    const imgEditPrompt = imgTags.editPrompt;
    const imgPromptFinal = imgEditPrompt || imgPrompt;
    displayText = stripImageTags(displayText);
    const _quizResult = _extractQuiz(displayText);
    const quizData = _quizResult.quizData;
    const beforeQuizText = _quizResult.before;
    const afterQuizText = _quizResult.after;
    const _quizParseFailed = _quizResult.parseFailed;
    displayText = _quizResult.before;
    const _askResult = _extractAsk(displayText);
    const askData = _askResult.askData;
    const beforeAskText = _askResult.before;
    const afterAskText = _askResult.after;
    const _askParseFailed = _askResult.parseFailed;
    displayText = _askResult.before;
    const _appRaw = (quizData || _quizParseFailed || askData || _askParseFailed) ? { appData: null, parseFailed: false, before: displayText, after: "" } : _extractEmeraldApp(displayText);
    const appData = _appRaw.appData;
    const beforeAppText = _appRaw.before;
    const afterAppText = _appRaw.after;
    const _appParseFailed = _appRaw.parseFailed;
    displayText = beforeAppText;
    let _fEditRes = null;
    if (!(quizData || _quizParseFailed || askData || _askParseFailed || appData || _appParseFailed)) {
      const _fe = _extractFileEdit(fullText);
      if (_fe.edit || _fe.parseFailed) {
        displayText = _fe.before;
        _fEditRes = _fe;
      }
    }
    let _fileEditOutcome = null;
    textEl.classList.remove("stream-reveal");
    const _regenTextToShow = (quizData || _quizParseFailed) ? beforeQuizText : displayText;
    const _hasOtherContent = !!(quizData || _quizParseFailed || askData || _askParseFailed || appData || _appParseFailed || _fEditRes || imgPromptFinal || memoryAdded);
    if (_regenTextToShow) {
      textEl.innerHTML = renderMarkdown(_regenTextToShow);
    } else if (_hasOtherContent) {
      textEl.innerHTML = "";
      textEl.classList.add("message-text--empty");
    } else {
      textEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("regenerating the response"))}</span>`;
    }
    if (memoryAdded) {
      const badge = document.createElement("div");
      badge.className = "memory-badge";
      const cnt = memoriesAdded.length > 1 ? `Updated ${memoriesAdded.length} memories` : "Updated memory";
      badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg> ${cnt}`;
      aiDiv.querySelector(".message-sender").insertAdjacentElement("afterend", badge);
    }
    if (quizData) {
      const qid = "quiz_" + genId();
      quizData._id = qid;
      window._quizzes = window._quizzes || {};
      window._quizzes[qid] = { data: quizData, answers: {}, submitted: false };
      const cardEl = document.createElement("div");
      cardEl.innerHTML = quizCardHTML(qid, quizData);

      textEl.insertAdjacentElement("afterend", cardEl.firstElementChild);
      if (afterQuizText) {
        const afterEl = document.createElement("div");
        afterEl.className = "message-text md-content";
        afterEl.style.marginTop = "8px";
        afterEl.innerHTML = renderMarkdown(afterQuizText);
        textEl.nextElementSibling.insertAdjacentElement("afterend", afterEl);
      }
    } else if (_quizParseFailed) {
      const errCard = document.createElement("div");
      errCard.innerHTML = quizErrorCardHTML();
      textEl.insertAdjacentElement("afterend", errCard.firstElementChild);
    }
    let _askCard = null;
    if (askData) {
      _askCard = { id: _nextAskUid(), kind: "chat", data: askData, answers: {}, submitted: false, msgId: newId, convId: conv ? conv.id : null };
      const cardEl = renderAskCardElement(_askCard, { msgId: newId, kind: "chat" });
      if (cardEl) {
        textEl.insertAdjacentElement("afterend", cardEl);
        if (afterAskText) {
          const afterEl = document.createElement("div");
          afterEl.className = "message-text md-content";
          afterEl.style.marginTop = "8px";
          afterEl.innerHTML = renderMarkdown(afterAskText);
          cardEl.insertAdjacentElement("afterend", afterEl);
        }
      }
    } else if (_askParseFailed) {
      const errCard = document.createElement("div");
      errCard.innerHTML = askErrorCardHTML();
      textEl.insertAdjacentElement("afterend", errCard.firstElementChild);
    }
    if (appData) {
      renderEsAppCard(textEl, appData, afterAppText, newId);
    } else if (_appParseFailed) {
      renderEsAppErrorCard(textEl);
    }
    if (_fEditRes) {
      _fileEditOutcome = await _efApplyEdit(_fEditRes, newId, regenUserText);
      renderFileEditBadge(aiDiv, _fileEditOutcome);
    }
    const _groundingSources = extractGroundingSources(_groundingMetadata);
    const _allSources = [..._groundingSources, ..._webSources];
    renderCitations(aiDiv, _allSources);
    if (_allSources.length) _stripSourcesFromHTML(textEl);
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(newId));
    const _suggestions = _extractSuggestions(fullText);
    if (aiDiv) {
      aiDiv.dataset.modelId = _usedModelId || "";
      aiDiv.dataset.modelName = _usedModelName || "";
    }
    const savedText = memoryAdded ? memMatches.map((m) => m.tag).join(" ") + " " + displayText : displayText;
    const savedMsg = {
      role: "assistant",
      text: savedText,
      id: newId,
      modelId: _usedModelId || void 0,
      modelName: _usedModelName || void 0,
      suggestions: _suggestions.length ? _suggestions : void 0,
      _regenBranchRef: regenBranchId,
      hasMemory: !!memoryAdded,
      hasQuiz: !!(quizData || _quizParseFailed),
      quizData: quizData || void 0,
      quizTextBefore: (quizData || _quizParseFailed) ? beforeQuizText : void 0,
      quizTextAfter: (quizData || _quizParseFailed) ? afterQuizText : void 0,
      askCards: _askCard ? [_askCard] : void 0,
      askTextAfter: (_askCard && afterAskText) ? afterAskText : void 0,
      hasEsApp: !!(appData || _appParseFailed),
      esAppData: appData || void 0,
      esAppTextBefore: (appData || _appParseFailed) ? beforeAppText : void 0,
      esAppTextAfter: (appData || _appParseFailed) ? afterAppText : void 0,
      fileEdit: _fileEditOutcome || void 0,
      imagePrompt: imgPromptFinal || void 0,
      imageMode: imgEditPrompt ? "edit" : (imgPrompt ? "generate" : void 0),
      thinking: _thinkingText || void 0,
      thinkingMs: _thinkingMs || void 0,
      codeExec: (_codeExecData && (_codeExecData.code || _codeExecData.output)) ? { language: _codeExecData.language, code: _codeExecData.code, outcome: _codeExecData.outcome, output: _codeExecData.output } : void 0,
      codeExecMs: _codeExecMs || void 0,
      sources: _allSources.length ? _allSources.map(s => ({ title: s.title || '', uri: s.uri })) : void 0
    };
    aiDiv.dataset.regenBranchRef = regenBranchId;
    conv.messages.push(savedMsg);
    regenBranch.variants.push({ ...savedMsg });
    regenBranch.current = regenBranch.variants.length - 1;
    conv._regenBranches[regenBranchId] = regenBranch;
    upsertConv(conv);
    updateRegenNavDOM(regenBranchId);
    if (imgPromptFinal) {
      runImageTags(aiDiv, fullText, state.convId, newId, { files: regenFiles, userText: regenUserText });
    }
    if (_suggestions.length) insertSuggestionsEl(aiDiv.querySelector(".message-body"), _suggestions);
  } else if (aiDiv && textEl) {

    const errorText = textEl.querySelector(".md-error")?.textContent || "An error occurred.";
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(newId));
    const savedMsg = { role: "assistant", text: errorText, id: newId, _regenBranchRef: regenBranchId, isError: true };
    aiDiv.dataset.regenBranchRef = regenBranchId;
    conv.messages.push(savedMsg);
    regenBranch.variants.push({ ...savedMsg });
    regenBranch.current = regenBranch.variants.length - 1;
    conv._regenBranches[regenBranchId] = regenBranch;
    upsertConv(conv);
    updateRegenNavDOM(regenBranchId);
  }
  } catch (postErr) {
    console.warn("Post-stream processing failed (regenerate):", postErr);
    if (aiDiv && textEl && !textEl.querySelector(".md-error")) {
      textEl.insertAdjacentHTML("beforeend", `<div class="md-error">${escapeHtml(aiErrorMessage("finishing the response"))}</div>`);
    }
  }
  updateLastMsgActions();
  state.isStreaming = false;
  state.abortCtrl = null;
  state.streamConvId = null;
  state.streamMsgId = null;
  setSendState(false);
  _syncInputBusyUi();
  scrollToBottom();
}
function _switchToAutoDueToUnavailableModel(failedModelId, reason) {
  void reason;
  setSelectedModelId("auto");
  try {
    refreshModelSelectorUI();
  } catch {
  }
  try {
    const sel = $("modelSelector");
    if (sel && sel.classList.contains("open")) renderModelDropdown();
  } catch {
  }
  showToast(`${_aiSvgCheck} Switched to Auto \u2014 selected model isn't available.`);
}
function _toCustomPart(part) {
  if (typeof part === "string") return { type: "text", text: part };
  if (!part || typeof part !== "object") return { type: "text", text: "" };
  if (part.type === "file") return { ...part, type: "file" };
  if (part.inlineData || part.inline_data) {
    const inline = part.inlineData || part.inline_data;
    return { type: "file", name: part.name || "attachment", mimeType: inline.mimeType || inline.mime_type || "application/octet-stream", data: inline.data || "" };
  }
  return { type: "text", text: part.text || "" };
}
function _toCustomMessage(message) {
  const parts = Array.isArray(message?.parts) ? message.parts : Array.isArray(message?.content) ? message.content : [];
  return {
    role: message?.role === "user" ? "user" : "assistant",
    content: parts.map(_toCustomPart)
  };
}
async function streamEmeraldBot(history, _unused, onChunk, options = {}) {
  const requestedId = options.model || getSelectedModelId();
  const reqBody = {
    format: "emeraldnetwork.emeraldbot.aichat",
    messages: (history || []).map(_toCustomMessage),
    memories: loadMemories(),
    useUrlContext: !!options.useUrlContext,
    useWebSearch: !!options.useWebSearch,
    thinking: isThinkingEnabled(),
    connectionSettings: _emeraldConnectionPrefs(),
    accountProfileContext: await _accountProfileDetails(),
    contextArchive: options.contextArchive || [],
    userText: options.userText || ""
  };
  const url = `${CHAT_WORKER_URL}/chat?model=${encodeURIComponent(requestedId)}`;
  try {
    if (window.EmeraldAuth && typeof window.EmeraldAuth.ready === "function") {
      await Promise.race([window.EmeraldAuth.ready().catch(() => null), new Promise((r) => setTimeout(r, 1500))]);
    }
    if (window.EmeraldAuth && typeof window.EmeraldAuth.getSyncState === "function" &&
        typeof window.EmeraldAuth.syncCurrentData === "function") {
      const syncState = window.EmeraldAuth.getSyncState();
      if (syncState && syncState.pending && syncState.online) {
        // Don't block the chat request on a pending sync; let it finish in the background.
        window.EmeraldAuth.syncCurrentData().catch(() => null);
      }
    }
  } catch (err) {
    console.warn("Auth preparation failed:", err);
  }
  const headers = { "Content-Type": "application/json" };
  try {
    if (window.EmeraldAuth && typeof window.EmeraldAuth.getSession === "function") {
      const session = await window.EmeraldAuth.getSession().catch(() => null);
      if (session && session.token) headers.Authorization = "Bearer " + session.token;
    }
  } catch (err) {
    console.warn("Session lookup failed:", err);
  }

  // Transient network/HTTP hiccups should not surface as a dead answer. Retry a
  // few times before giving up, but only when nothing has been streamed yet.
  const MAX_REQUEST_ATTEMPTS = 3;
  const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
  const bodyText = JSON.stringify(reqBody);
  if (bodyText.length > 45 * 1024 * 1024) {
    const e = new Error("Request body too large");
    e._modelError = true;
    e._httpStatus = 413;
    throw e;
  }
  let res = null;
  let lastErr = null;
  for (let attempt = 0; attempt < MAX_REQUEST_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 800 * attempt));
      if (state.abortCtrl?.signal?.aborted) {
        const ae = new Error("Aborted");
        ae.name = "AbortError";
        throw ae;
      }
    }
    try {
      res = await fetch(url, {
        method: "POST",
        headers,
        body: bodyText,
        signal: state.abortCtrl?.signal
      });
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      lastErr = new Error("Network error: " + (err?.message || err));
      lastErr._modelError = true;
      lastErr._httpStatus = 0;
      if (attempt < MAX_REQUEST_ATTEMPTS - 1) continue;
      throw lastErr;
    }
    if (res.ok) {
      lastErr = null;
      break;
    }
    const errText = await res.text().catch(() => "");
    // The worker returns { code, error }. Keep the code so the UI can show an
    // accurate reason instead of guessing from free text.
    let errPayload = null;
    try { errPayload = JSON.parse(errText); } catch { errPayload = null; }
    lastErr = new Error(`HTTP ${res.status}${errText ? " \u2014 " + errText.slice(0, 300) : ""}`);
    lastErr._modelError = true;
    lastErr._httpStatus = res.status;
    lastErr._code = (errPayload && typeof errPayload.code === "string") ? errPayload.code : null;
    lastErr._serverMessage = (errPayload && typeof errPayload.error === "string") ? errPayload.error : null;
    if (RETRYABLE_STATUSES.has(res.status) && attempt < MAX_REQUEST_ATTEMPTS - 1) continue;
    console.warn("EmeraldBot request failed:", { status: res.status, code: lastErr._code, error: lastErr._serverMessage, attempt: attempt + 1 });
    throw lastErr;
  }
  if (!res || !res.ok) throw lastErr || new Error("Could not reach the EmeraldBot server");

  const _safetyStatus = res.headers.get("X-Safety-Status");
  if (_safetyStatus === "blocked") {
    try { await res.body?.cancel(); } catch {}
    const _jbErr = new Error("Jailbreak attempt detected");
    _jbErr._jailbreakBlocked = true;
    throw _jbErr;
  }
  const usedModelId = res.headers.get("X-Model-Used") || requestedId;
  const usedModel = getModelById(usedModelId);
  const autoSwitched = res.headers.get("X-Auto-Switched") === "1";
  // A model inside the chosen group may be temporarily unavailable; the backend
  // transparently uses another model WITHIN the same group. The user's selected
  // group is never changed, and models outside the group are never used.
  if (typeof onModelUsed === "function" && usedModel) {
    try {
      onModelUsed(usedModel);
    } catch {
    }
  }
  if (requestedId === "auto" || autoSwitched) {
    try {
      refreshModelSelectorUI();
    } catch {
    }
  }
  if (!res.body) {
    const e = new Error("The server returned an empty response.");
    e._modelError = true;
    e._httpStatus = res.status;
    throw e;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finishReason = null;
  let groundingMetadata = null;

  const STREAM_IDLE_TIMEOUT = 120000;
  // Heartbeats keep the connection alive during long thinking phases, so also
  // enforce an upper bound on how long the model may produce no real content.
  const STREAM_CONTENT_TIMEOUT = 240000;
  let lastContentAt = Date.now();
  let timedOut = false;
  let streamedChars = 0;
  let streamDone = false;

  // A UI/rendering error inside a stream callback must never kill the answer.
  const _safeHandler = (fn, ...args) => {
    if (typeof fn !== "function") return;
    try { fn(...args); } catch (err) { console.warn("Stream handler error:", err); }
  };

  const MIN_RESUME_TEXT = 1;
  let idleTimer = null;
  const _resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      try {
        reader.cancel("Stream idle timeout");
      } catch {
      }
    }, STREAM_IDLE_TIMEOUT);
  };
  _resetIdle();
  const contentTimer = setInterval(() => {
    if (Date.now() - lastContentAt > STREAM_CONTENT_TIMEOUT) {
      timedOut = true;
      try {
        reader.cancel("Stream content timeout");
      } catch {
      }
    }
  }, 15000);
  try {
    while (!streamDone) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch (readErr) {

        if (timedOut) break;
        if (readErr?.name === "AbortError") throw readErr;
        if (streamedChars >= MIN_RESUME_TEXT) {
          streamDone = true;
          finishReason = "STREAM_INTERRUPTED";
          break;
        }
        throw readErr;
      }
      _resetIdle();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        lastContentAt = Date.now();
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          streamDone = true;
          break;
        }
        try {
          const event = JSON.parse(data);
          if (event.format !== "emeraldnetwork.emeraldbot.aichat") continue;
          if (event.event === "text" && event.text) {
            streamedChars += event.text.length;
            _safeHandler(onChunk, event.text);
          } else if (event.event === "thinking" && event.text && reqBody.thinking && typeof options.onThinkingChunk === "function") {
            _safeHandler(options.onThinkingChunk, event.text);
          } else if (event.event === "search-status" && event.text && typeof options.onSearchStatusChunk === "function") {
            _safeHandler(options.onSearchStatusChunk, event.text);
          } else if (event.event === "code" && typeof options.onCodeExecChunk === "function") {
            _safeHandler(options.onCodeExecChunk, { type: "code", language: event.language || "Python", code: event.code || "" });
          } else if (event.event === "code-result" && typeof options.onCodeExecChunk === "function") {
            _safeHandler(options.onCodeExecChunk, { type: "result", outcome: event.outcome || "", output: event.output || "" });
          } else if (event.event === "grounding") {
            groundingMetadata = event.metadata || null;
          } else if (event.event === "done") {
            finishReason = event.finishReason || "STOP";
            streamDone = true;
          }
        } catch {
        }
      }
    }
  } finally {
    clearTimeout(idleTimer);
    clearInterval(contentTimer);
  }
  if (timedOut && !finishReason) {
    if (streamedChars >= MIN_RESUME_TEXT) {

      return { finishReason: "STREAM_INTERRUPTED", groundingMetadata, modelId: usedModelId };
    }
    const e = new Error(`Response timed out \u2014 the server did not send any data for ${Math.round(STREAM_IDLE_TIMEOUT / 1e3)} seconds.`);
    e._modelError = true;
    e._timedOut = true;
    throw e;
  }
  if (!streamDone && !finishReason) {

    if (streamedChars >= MIN_RESUME_TEXT) {
      return { finishReason: "STREAM_INTERRUPTED", groundingMetadata, modelId: usedModelId };
    }
  }
  if (finishReason && finishReason !== "STOP" && finishReason !== "MAX_TOKENS") {
    const reasonMap = { SAFETY: "Content blocked by safety filters", RECITATION: "Content blocked by recitation policy", OTHER: "Response blocked for an unknown reason" };
    const e = new Error(reasonMap[finishReason] || `Response blocked: ${finishReason}`);
    e._modelError = true;
    if (finishReason === "UPSTREAM_ERROR") {
      // A mid-stream gateway failure is not a policy block.
      e._code = "upstream_dropped";
      e._httpStatus = 502;
    } else {
      e._serverBlocked = true;
    }
    throw e;
  }
  return { finishReason, groundingMetadata, modelId: usedModelId };
}

const CONTINUE_PROMPT = "Continue your previous response exactly where it stopped. Do not repeat or rewrite any text you already wrote, do not add a greeting or transition, and do not start over \u2014 continue seamlessly mid-sentence if needed, matching the existing formatting (code blocks, lists, tables) until the response is complete.";

async function streamEmeraldBotResumable(history, _unused, onChunk, options = {}, _extra = {}) {
  const MAX_RESUMES = 4;
  let accFinish = null;
  let accGrounding = null;
  let accModelId = null;
  let accText = "";
  let h = history;
  let emptyRetries = 0;
  for (let i = 0; i <= MAX_RESUMES; i++) {
    const _progress = (chunk) => {
      accText += chunk;
      if (typeof onChunk === "function") onChunk(chunk);
    };
    const res = await streamEmeraldBot(h, _unused, _progress, (i > 0 && accModelId) ? { ...options, model: accModelId } : options, _extra);
    if (res.modelId) accModelId = res.modelId;
    if (res.groundingMetadata) {
      if (accGrounding?.groundingChunks) {
        const existingUris = new Set(accGrounding.groundingChunks.map((c) => c?.web?.uri));
        const newChunks = (res.groundingMetadata.groundingChunks || []).filter((c) => !existingUris.has(c?.web?.uri));
        accGrounding = { groundingChunks: [...accGrounding.groundingChunks, ...newChunks] };
      } else {
        accGrounding = res.groundingMetadata;
      }
    }
    accFinish = res.finishReason;
    if (!accFinish && !accText && emptyRetries < 2) {
      emptyRetries++;
      await new Promise((r) => setTimeout(r, 800 * emptyRetries));
      i--;
      continue;
    }
    if (accFinish !== "MAX_TOKENS" && accFinish !== "STREAM_INTERRUPTED") break;
    h = [...history, { role: "model", parts: [{ text: accText }] }, { role: "user", parts: [{ text: CONTINUE_PROMPT }] }];
  }
  return { finishReason: accFinish, groundingMetadata: accGrounding, modelId: accModelId };
}
function extractGroundingSources(groundingMetadata) {
  if (!groundingMetadata) return [];
  const sources = [];
  const seen =  new Set();
  const chunks = groundingMetadata.groundingChunks || [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || "";
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      let displayTitle = title;
      if (!displayTitle || displayTitle === uri || displayTitle.includes("://")) {

        try {
          const u = new URL(uri);
          const pathSegs = u.pathname.split("/").filter(Boolean);
          if (pathSegs.length) {

            displayTitle = decodeURIComponent(pathSegs[pathSegs.length - 1]).replace(/[-_]/g, " ");

            displayTitle = displayTitle.replace(/\.\w{1,5}$/, "").replace(/^\d+[-_]?\s*/, "");
            if (displayTitle.length > 1) displayTitle = displayTitle[0].toUpperCase() + displayTitle.slice(1);
            if (displayTitle.length > 60) displayTitle = displayTitle.slice(0, 57) + "...";
          } else {

            const host = u.hostname.replace(/^www\./, "");
            const parts = host.split(".");
            if (parts.length > 1) {
              displayTitle = parts[0];
              if (displayTitle.length > 1) displayTitle = displayTitle[0].toUpperCase() + displayTitle.slice(1);
            } else {
              displayTitle = "";
            }
          }
        } catch { displayTitle = ""; }
      }
      sources.push({ title: displayTitle, uri });
    }
  }
  return sources;
}

const ATTACH_IMAGE_MAX_DIM = 3072;
const ATTACH_IMAGE_SKIP_BELOW = 400 * 1024;
const ATTACH_JPEG_QUALITY = 0.92;
const ATTACH_WEBP_QUALITY = 0.92;
function _readFileAsDataURL(f) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(reader.error || new Error("FileReader failed"));
    reader.onabort = () => reject(new Error("FileReader aborted"));
    reader.readAsDataURL(f);
  });
}
async function _compressImageDataUrl(dataUrl, mimeType) {
  const outMime = mimeType === "image/jpeg" ? "image/jpeg"
                : mimeType === "image/png" ? "image/png"
                : mimeType === "image/webp" ? "image/webp"
                : null;
  if (!outMime) return null;
  let img;
  try {
    img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("image decode failed"));
      im.src = dataUrl;
    });
  } catch {
    return null;
  }
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return null;
  const long = Math.max(iw, ih);
  const scale = long > ATTACH_IMAGE_MAX_DIM ? ATTACH_IMAGE_MAX_DIM / long : 1;
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const quality = outMime === "image/png" ? undefined : (outMime === "image/jpeg" ? ATTACH_JPEG_QUALITY : ATTACH_WEBP_QUALITY);
  const blob = await new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, outMime, quality);
    } catch {
      resolve(null);
    }
  });
  if (!blob) return null;
  const outUrl = await _readFileAsDataURL(blob);
  return { dataUrl: outUrl, size: blob.size };
}
const LONG_PASTE_THRESHOLD = 5000;
const PASTED_CONTENT_FILE_PREFIX = "Pasted_Content_";
let _pastedContentSequence = 0;

function createPastedContentFile(text) {
  _pastedContentSequence += 1;
  const suffix = `${Date.now()}_${_pastedContentSequence}`;
  return new File([text], `${PASTED_CONTENT_FILE_PREFIX}${suffix}.txt`, { type: "text/plain" });
}

function handleChatPaste(e) {
  const incomingFiles = [];
  const items = e.clipboardData?.items;
  let shouldPreventDefault = false;

  if (items) {
    for (const item of items) {
      if (!item?.type?.startsWith("image/")) continue;
      shouldPreventDefault = true;
      const file = item.getAsFile?.();
      if (file) incomingFiles.push(file);
    }
  }

  const pastedText = e.clipboardData?.getData?.("text/plain") || e.clipboardData?.getData?.("text") || "";
  if (pastedText.length >= LONG_PASTE_THRESHOLD) {
    shouldPreventDefault = true;
    incomingFiles.push(createPastedContentFile(pastedText));
  }

  if (!shouldPreventDefault) return;
  e.preventDefault();
  if (incomingFiles.length) return processIncomingFiles(incomingFiles);
}

async function processFileForAttachment(f) {
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  const isImage = f.type.startsWith("image/");
  const MAX = isImage ? 25 * 1024 * 1024 : 100 * 1024 * 1024;
  if (f.size > MAX) {
    const maxMb = Math.round(MAX / 1024 / 1024);
    showToast(`${_aiSvgFile} ${f.name} is too large. Please use files under ${maxMb} MB.`, "error");
    return;
  }
  if (["docx", "pptx", "doc", "ppt", "xlsx", "xlsm"].includes(ext)) {
    try {
      const buf = await f.arrayBuffer();
      const zip = openZipBuffer(buf);
      let text = "";
      if (ext === "xlsx" || ext === "xlsm") {
        text = await _extractXlsxText(buf);
      } else if (ext === "docx" || ext === "doc") {
        const xml = await zip.file("word/document.xml")?.async("text");
        if (xml) text = xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      } else {
        const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] || 0);
          const nb = parseInt(b.match(/\d+/)?.[0] || 0);
          return na - nb;
        });
        for (const s of slides) {
          const xml = await zip.file(s)?.async("text");
          if (xml) text += xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() + "\n\n";
        }
      }
      if ((ext === "pptx" || ext === "docx" || ext === "xlsx" || ext === "xlsm") && f.size <= 25 * 1024 * 1024) {
        const dataUrl = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = (e) => resolve(e.target.result);
          fr.onerror = () => reject(fr.error || new Error("FileReader failed"));
          fr.onabort = () => reject(new Error("FileReader aborted"));
          fr.readAsDataURL(f);
        });
        state.attachments.push({ name: f.name, type: f.type, size: f.size, data: dataUrl, extractedText: text.slice(0, 12e4) });
      } else {
        state.attachments.push({ name: f.name, type: f.type, size: f.size, extractedText: text.slice(0, 12e4) });
      }
      renderAttachmentPreviews();
      return;
    } catch (e) {
      console.warn("Office extract failed:", e);
    }
  }
  const dataUrl = await _readFileAsDataURL(f);
  let finalDataUrl = dataUrl;
  let finalSize = f.size;
  if (isImage && f.size > ATTACH_IMAGE_SKIP_BELOW) {
    const compressed = await _compressImageDataUrl(dataUrl, f.type);
    if (compressed && compressed.size > 0 && compressed.size < f.size) {
      finalDataUrl = compressed.dataUrl;
      finalSize = compressed.size;
    }
  }
  state.attachments.push({ name: f.name, type: f.type, size: finalSize, data: finalDataUrl });
  renderAttachmentPreviews();
}
async function handleFileSelect(input) {
  const files = Array.from(input.files || []);
  await processIncomingFiles(files);
  input.value = "";
}
let _attachQueue = Promise.resolve();
function processIncomingFiles(list) {
  const files = Array.from(list || []);
  if (!files.length) return _attachQueue;
  _attachQueue = _attachQueue.then(async () => {
    for (const f of files) {
      try {
        await processFileForAttachment(f);
      } catch (e) {
        console.warn("attachment failed:", f && f.name, e);
        showToast(`${_aiSvgWarn} Could not attach ${escapeHtml(f?.name || "file")}.`, "error");
      }
    }
  }).catch((e) => console.warn("attachment queue failed:", e));
  return _attachQueue;
}
function renderAttachmentPreviews() {
  try { _updateSendBtnForSteering(); } catch (_) {}
  const wrap = $("attachPreview");
  if (!wrap) return;
  if (state.attachments.length === 0) {
    wrap.style.display = "none";
    wrap.innerHTML = "";
    return;
  }
  wrap.style.display = "flex";
  wrap.innerHTML = state.attachments.map((f, i) => {
    if (f.type?.startsWith("image/")) {
      return `<div class="attach-thumb">
        <img src="${f.data}" alt="${escapeHtml(f.name)}">
        <button class="attach-rm" onclick="removeAttachment(${i})">\xD7</button>
      </div>`;
    }
    return `<div class="attach-file">
      <span class="attach-icon">${fileIcon(f.type)}</span>
      <span class="attach-name">${escapeHtml(f.name)}</span>
      <button class="attach-rm" onclick="removeAttachment(${i})">\xD7</button>
    </div>`;
  }).join("");
}
function removeAttachment(idx) {
  state.attachments.splice(idx, 1);
  renderAttachmentPreviews();
}
function clearAttachments() {
  state.attachments = [];
  renderAttachmentPreviews();
}
function addFilesToLibrary(files, convId, msgId) {
  if (!files || !files.length || !convId) return;
  if (!getConv(convId)) return;
  const lib = loadLib();
  files.forEach((f) => {
    lib.unshift({ id: genId(), name: f.name, type: f.type, size: f.size, convId, msgId: msgId || null, createdAt: Date.now() });
  });
  saveLib(lib.slice(0, 200));
}
function openLibrary() {
  openModal("libraryModal");
  renderLibraryModal();
  requestAnimationFrame(() => {
    const active = document.querySelector(".lib-tab.active");
    if (active) moveLibTabIndicator(active);
  });
}
function _libEntryMsgId(entry) {
  if (!entry || !entry.convId) return null;
  if (entry.msgId) return entry.msgId;
  const conv = getConv(entry.convId);
  if (!conv || !Array.isArray(conv.messages)) return null;
  for (const m of conv.messages) {
    if (m.role === "user" && Array.isArray(m.files)) {
      if (m.files.some((f) => f && f.name === entry.name && (!entry.type || f.type === entry.type))) {
        return m.id || null;
      }
    }
  }
  return null;
}
function ensureLibMsgIds() {
  const lib = loadLib();
  if (!Array.isArray(lib)) return;
  let changed = false;
  lib.forEach((entry) => {
    if (entry && !entry.msgId) {
      const id = _libEntryMsgId(entry);
      if (id) { entry.msgId = id; changed = true; }
    }
  });
  if (changed) saveLib(lib);
}
function scrollToChatMessage(msgId) {
  if (!msgId) return false;
  let el = null;
  try { el = document.querySelector(`[data-msg-id="${CSS.escape(String(msgId))}"]`); } catch (e) { el = document.querySelector(`[data-msg-id="${String(msgId)}"]`); }
  if (!el) return false;
  try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { el.scrollIntoView(); }
  return true;
}
function openLibraryFile(libId) {
  const lib = loadLib();
  const entry = Array.isArray(lib) ? lib.find((f) => f && f.id === libId) : null;
  if (!entry) return;
  if (!entry.msgId) {
    const resolved = _libEntryMsgId(entry);
    if (resolved) {
      entry.msgId = resolved;
      saveLib(lib);
    }
  }
  try { closeModal("libraryModal"); } catch (e) {}
  const convId = entry.convId;
  const msgId = entry.msgId;
  if (!convId) return;
  const doScroll = () => {
    if (msgId && scrollToChatMessage(msgId)) return;
    try { scrollToBottom(); } catch (e) {}
  };
  if (state.convId === convId && !state.isTemp) {
    requestAnimationFrame(() => { requestAnimationFrame(doScroll); });
  } else {
    loadConversation(convId, { scrollToMsgId: msgId });
  }
}
function renderLibraryModal() {
  ensureLibMsgIds();
  const lib = loadLib();
  const filter = _libFilter || "all";
  const convs = loadConvs();
  const filtered = lib.filter((f) => {
    if (filter === "images") return f.type?.startsWith("image/");
    if (filter === "documents") return f.type?.includes("pdf") || f.type?.includes("word") || f.type?.includes("docx") || f.type?.includes("text");
    if (filter === "archives") return f.type?.includes("zip") || f.type?.includes("pptx") || f.type?.includes("presentation");
    return true;
  });

  const allLib = loadLib().filter((f) => convs.find((c) => c.id === f.convId));
  if (allLib.length !== loadLib().length) {
    saveLib(allLib);
  }
  const validLib = filtered.filter((f) => convs.find((c) => c.id === f.convId));
  const list = $("libList");
  if (!list) return;
  if (validLib.length === 0) {
    list.innerHTML = `<div class="lib-empty">No files found</div>`;
    return;
  }
  list.innerHTML = validLib.map((f) => {
    const conv = convs.find((c) => c.id === f.convId);
    const date = new Date(f.createdAt).toLocaleDateString();
    return `<div class="lib-item" data-lib-id="${escapeHtmlAttr(f.id)}" onclick="openLibraryFile('${escapeHtmlAttr(f.id)}')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openLibraryFile('${escapeHtmlAttr(f.id)}');}">
      ${fileIconHTML(f.name, f.type)}
      <div class="lib-item-info">
        <div class="lib-item-name">${escapeHtml(f.name)}</div>
        <div class="lib-item-meta">${date} \xB7 ${escapeHtml(conv.title)}</div>
      </div>
    </div>`;
  }).join("");
}
let _pendingTheme = null;
let _pendingAvatar = null;
let _storeMeterTimer = null;
function _fmtBytes(b) {
  if (!Number.isFinite(b) || b <= 0) return "0 B";
  if (b < 1024) return `${b} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = b;
  let u = -1;
  do { v /= 1024; u++; } while (v >= 1024 && u < units.length - 1);
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[u]}`;
}
async function _getStorageEstimate() {
  let usage = null;
  let quota = null;
  try {
    if (navigator.storage && typeof navigator.storage.estimate === "function") {
      const est = await navigator.storage.estimate();
      if (typeof est?.usage === "number") usage = est.usage;
      if (typeof est?.quota === "number") quota = est.quota;
    }
  } catch {  }
  return { usage, quota };
}
function _sumAppKeyBytes() {
  const rows = [];
  const labels = { [CONV_KEY]: "Conversations", [LIB_KEY]: "Library", [SETTINGS_KEY]: "Settings", [MEMORY_KEY]: "Memories", [OB_KEY]: "Onboarding" };
  let total = 0;
  for (const k of [CONV_KEY, LIB_KEY, SETTINGS_KEY, MEMORY_KEY, OB_KEY]) {
    let bytes = 0;
    try {
      const v = S.get(k);
      const raw = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
      bytes = raw ? new TextEncoder().encode(raw).length : 0;
      if (k === CONV_KEY && Array.isArray(v)) {
        for (const rec of v) {
          if (!rec || !rec.id || Array.isArray(rec.messages)) continue;
          try {
            const full = S.get(convContentKey(rec.id));
            if (full) bytes += new TextEncoder().encode(JSON.stringify(full)).length;
          } catch { }
        }
      }
    } catch { }
    rows.push({ label: labels[k], bytes });
    total += bytes;
  }
  rows.sort((a, b) => b.bytes - a.bytes);
  return { rows, total };
}
async function _refreshStorageMeter() {
  const fill = $("settStoreFill");
  const meta = $("settStoreMeta");
  if (!fill || !meta) return;
  const est = await _getStorageEstimate();
  const app = _sumAppKeyBytes();
  const hasEstimate = typeof est.usage === "number";

  const usage = hasEstimate ? est.usage : app.total;
  const quota = typeof est.quota === "number" ? est.quota : 0;
  const pct = quota > 0 ? Math.min(100, (usage / quota) * 100) : 0;
  fill.style.width = `${pct.toFixed(1)}%`;
  fill.style.background = pct >= 90 ? "rgb(224,85,85)" : "rgb(80,200,120)";
  meta.textContent = quota > 0
    ? `${_fmtBytes(usage)} of ${_fmtBytes(quota)} used · ${pct.toFixed(1)}%`
    : `${_fmtBytes(usage)} used`;
}
function _startStoreMeterLoop() {
  _stopStoreMeterLoop();
  _refreshStorageMeter();
  _storeMeterTimer = setInterval(() => {
    if (!document.getElementById("settingsModal")?.classList.contains("open")) {
      _stopStoreMeterLoop();
      return;
    }
    _refreshStorageMeter();
  }, 3000);
}
function _stopStoreMeterLoop() {
  if (_storeMeterTimer) {
    clearInterval(_storeMeterTimer);
    _storeMeterTimer = null;
  }
}
function openSettings() {
  const s = loadSettings();
  const el = $("settingsModal");
  if (!el) return;
  $("settName").value = s.userName || "";
  _pendingTheme = s.theme || "system";
  _pendingAvatar = s.avatar || null;
  _refreshSettThemeUI(_pendingTheme);
  _refreshSettAvatarUI(s.userName || "", _pendingAvatar);
  el.classList.add("open");
  _refreshStorageMeter();
  _startStoreMeterLoop();
}
function saveSettings() {
  const name = $("settName")?.value.trim() || "You";
  const s = loadSettings();
  const newS = { ...s, userName: name, theme: _pendingTheme || "system", avatar: _pendingAvatar !== void 0 ? _pendingAvatar : s.avatar || null };
  saveSettingsObj(newS);
  applyTheme(newS.theme);
  refreshSidebarProfile();
  closeModal("settingsModal");
  showToast(`${_aiSvgCheck} Settings saved`);
  const nh = $("welcomeHeading");
  if (nh) {
    const greets = [
      `What's on your <span style="color:#50c878">agenda</span> today, ${escapeHtml(name)}?`,
      `Hello, ${escapeHtml(name)}! What can I help you with?`,
      `Hey ${escapeHtml(name)}, what are we working on?`,
      `Good to see you, ${escapeHtml(name)}. Ask me anything.`,
      `Hi ${escapeHtml(name)}! Ready when you are.`
    ];
    nh.innerHTML = greets[_cryptoInt(greets.length)];
  }
}
function selectSettTheme(t) {
  _pendingTheme = t;
  _refreshSettThemeUI(t);
}
function _refreshSettThemeUI(t) {
  document.querySelectorAll(".sett-theme-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.theme === t);
  });
}
function _refreshSettAvatarUI(name, avatarData) {
  const circle = $("settAvatarCircle");
  const initEl = $("settAvatarInitials");
  const imgEl = $("settAvatarImg");
  const removeBtn = $("settAvatarRemoveBtn");
  const nameEl = $("settAvatarDisplayName");
  if (nameEl) nameEl.textContent = name || "Your Name";

  if (avatarData && /^data:image\//.test(avatarData)) {
    if (imgEl) {
      try {
        const _m = avatarData.match(/^data:(image\/[a-z+]+);base64,([\s\S]*)$/i);
        if (_m) {
          const _bytes = Uint8Array.from(atob(_m[2]), c => c.charCodeAt(0));
          const _blob = new Blob([_bytes], { type: _m[1] });
          if (imgEl._avatarBlobUrl) URL.revokeObjectURL(imgEl._avatarBlobUrl);
          imgEl._avatarBlobUrl = URL.createObjectURL(_blob);
          imgEl.onerror = function () {
            imgEl.onerror = null;
            imgEl.style.display = "none";
            if (initEl) { initEl.textContent = getUserInitials(); initEl.style.display = "block"; }
          };
          imgEl.src = imgEl._avatarBlobUrl;
          imgEl.style.display = "block";
        }
      } catch (_) {  }
    }
    if (initEl) initEl.style.display = "none";
    if (removeBtn) removeBtn.style.display = "inline-block";
  } else {
    if (imgEl) {
      imgEl.onerror = null;
      if (imgEl._avatarBlobUrl) { URL.revokeObjectURL(imgEl._avatarBlobUrl); imgEl._avatarBlobUrl = null; }
      imgEl.src = "";
      imgEl.style.display = "none";
    }
    if (initEl) {
      initEl.textContent = getUserInitials();
      initEl.style.display = "block";
    }
    if (removeBtn) removeBtn.style.display = "none";
  }
}
async function handleAvatarUpload(input) {
  const f = input.files[0];
  if (!f) return;
  let objUrl = null;
  try {
    const img = new Image();
    objUrl = URL.createObjectURL(f);
    img.src = objUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Could not decode image. Please choose a valid image file."));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const size = Math.min(img.width, img.height);
    const sx = (img.width - size) / 2;
    const sy = (img.height - size) / 2;
    ctx.drawImage(
      img,
      sx,
      sy,
      size,
      size,
      0,
      0,
      256,
      256
    );
    _pendingAvatar = canvas.toDataURL("image/webp", 0.9);
    URL.revokeObjectURL(img.src);
    const name = $("settName")?.value || loadSettings().userName || "";
    _refreshSettAvatarUI(name, _pendingAvatar);
  } catch (err) {
    console.error(err);
    showToast("Failed to process avatar", "error");
  } finally {

    if (objUrl) URL.revokeObjectURL(objUrl);
  }
  input.value = "";
}
function removeAvatar() {
  _pendingAvatar = null;
  const name = $("settName")?.value || loadSettings().userName || "";
  _refreshSettAvatarUI(name, null);
}
function applyTheme(theme) {
  const isDark = theme === "dark" || theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.body.classList.toggle("light-mode", !isDark);
}
/* ---------------- Cowork mode (Managed Agent sandbox session) ---------------- */
const _COWORK_DRIVE_FOLDERS_KEY = "emerald.drive.folders";
const _COWORK_DRIVE_FILES_KEY = "emerald.drive.files";
const _COWORK_DRIVE_FLAGS_PREFIX = "emerald.drive.flags.";
const _COWORK_DRIVE_CONTENT_PREFIX = "emerald.drive.files.";
let _coworkEnabled = true;
let _coworkDraftEnvId = null;
const _coworkCheckInFlight = new Set();
const _coworkResuming = new Set();
const _COWORK_STARTERS = {
  "AGENTS.md": "# Cowork chat instructions\n\n- Deliverables go in workspace/ with clear filenames.\n- User uploads arrive in workspace/uploads/.\n- Verify work by running code/tests before finishing.\n- When you learn a reusable procedure, save it as a skill under skills/<name>/SKILL.md here and in /workspace/.agents/skills/.\n- Keep short session notes in journal/ when something is worth remembering.\n",
  "SOUL.md": "# Soul\n\nYou are EmeraldBot in Cowork mode: a capable teammate who builds, tests and explains. Be direct, warm and concise. Finish tasks end-to-end instead of only describing them.\n",
  "USER.md": "# User\n\n(Notes Cowork maintains about the user. Empty for now.)\n"
};
const _COWORK_WELCOME_CARDS = [
  { title: "Research & Report", prompt: "Research a topic on the web and save a well-structured report as a PDF in the workspace." },
  { title: "Analyse & Chart", prompt: "Analyse the files I attached: explore the data, create charts, and save a summary report in the workspace." },
  { title: "Build & Test Code", prompt: "Create a small runnable project in the workspace, test it, and explain what you built and which files you created." }
];
function _isCoworkConv(conv) { return !!conv && (conv.mode === "cowork" || !!conv.cowork); }
function _coworkUrlParamName(conv) { return _isCoworkConv(conv) ? "cowork" : "chat"; }
function _coworkRunningId(conv) { return conv && conv.cowork ? conv.cowork.runningInteractionId : (conv ? conv.coworkRunning : null); }
function _activeCoworkRunningConv() {
  try {
    const running = loadConvs().filter((c) => _isCoworkConv(c) && _coworkRunningId(c));
    running.sort((a, b) => (((b.cowork && b.cowork.runningStartedAt) || b.updatedAt || 0) - ((a.cowork && a.cowork.runningStartedAt) || a.updatedAt || 0)));
    return running[0] || null;
  } catch (_) { return null; }
}
function _coworkModelSnapshot() { const id = getSelectedModelId(); return id === "emeraldcore-void" ? "auto" : id; }
function _coworkModelOf(conv) {
  const raw = conv && conv.cowork ? (conv.cowork.model || conv.cowork.modelGroup || null) : null;
  if (!raw) return null;
  const resolved = typeof _resolveModelGroupId === "function" ? _resolveModelGroupId(raw) : null;
  return resolved || raw;
}
function _coworkInContext() {
  if (state.isCowork) return true;
  const c = state.convId ? getConv(state.convId) : null;
  return _isCoworkConv(c);
}
function _coworkModelOptions() {
  const all = [AUTO_OPTION, ...MODEL_GROUPS];
  return _coworkInContext() ? all.filter((o) => o.id !== "emeraldcore-void") : all;
}
function _ensureCoworkSelection() {
  if (getSelectedModelId() === "emeraldcore-void") { setSelectedModelId("auto"); try { refreshModelSelectorUI(); } catch (_) {} }
}
function _coworkPatchConv(conv, patch) {
  if (!conv || !patch) return;
  conv.mode = "cowork";
  conv.cowork = Object.assign({}, conv.cowork || {});
  if (conv.cowork.modelGroup) {
    if (!conv.cowork.model) conv.cowork.model = conv.cowork.modelGroup;
    delete conv.cowork.modelGroup;
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v === null) delete conv.cowork[k]; else conv.cowork[k] = v;
  }
  if (conv.cowork.model && typeof _resolveModelGroupId === "function") {
    const resolved = _resolveModelGroupId(conv.cowork.model);
    if (resolved) conv.cowork.model = resolved;
  }
  conv.updatedAt = Date.now();
  upsertConv(conv);
}
function _coworkResetDraftState() {
  // Single funnel for leaving Cowork draft mode (welcome screen / live):
  // clears the toggle state, the draft env, the workspace panel, and repaints.
  state.isCowork = false;
  _coworkDraftEnvId = null;
  const b = $("coworkBtn");
  if (b) { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); }
  closeCoworkWorkspace();
  _refreshCoworkChrome();
}
function _refreshCoworkChrome() {
  const sel = $("modelSelector");
  const think = $("thinkingToggleBtn");
  const ws = $("workspaceBtn");
  let viewingCowork = !!state.isCowork;
  if (state.convId) {
    const _c = getConv(state.convId);
    if (_c) viewingCowork = _isCoworkConv(_c);
  }
  if (sel) sel.style.display = "";
  if (think) think.style.display = viewingCowork ? "none" : "";
  if (ws) ws.style.display = (state.convId && viewingCowork) ? "" : "none";
  const badge = $("coworkBadge");
  if (badge) badge.style.display = (state.convId && viewingCowork) ? "inline-flex" : "none";
  const btn = $("coworkBtn");
  if (btn) {
    btn.classList.toggle("active", !!viewingCowork);
    btn.setAttribute("aria-pressed", viewingCowork ? "true" : "false");
  }
}
function _refreshCoworkWelcomeCards(on) {
  const cards = document.querySelectorAll(".quick-card");
  if (cards.length < 3) return;
  cards.forEach((card, i) => {
    if (!card.dataset.coworkOrig) {
      const t = card.querySelector(".quick-card-title");
      card.dataset.coworkOrigTitle = t ? t.textContent : "";
      card.dataset.coworkOrigOnclick = card.getAttribute("onclick") || "";
      card.dataset.coworkOrig = "1";
    }
    const titleEl = card.querySelector(".quick-card-title");
    if (on && _COWORK_WELCOME_CARDS[i]) {
      if (titleEl) titleEl.textContent = _COWORK_WELCOME_CARDS[i].title;
      card.setAttribute("onclick", "sendQuickPrompt(" + JSON.stringify(_COWORK_WELCOME_CARDS[i].prompt) + ")");
    } else {
      if (titleEl && card.dataset.coworkOrigTitle) titleEl.textContent = card.dataset.coworkOrigTitle;
      if (card.dataset.coworkOrigOnclick) card.setAttribute("onclick", card.dataset.coworkOrigOnclick);
    }
  });
}
/* ---- Steering: interrupt the current answer and restart ONE merged answer ---- */
function _updateSendBtnForSteering() {
  if (!state.isStreaming) return;
  const btn = $("sendBtn");
  if (!btn) return;
  const ta = $("chatInput");
  const hasInput = !!((ta && ta.value.trim()) || (state.attachments && state.attachments.length));
  const glyphSend = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"></path></svg>';
  const glyphStop = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  const target = hasInput ? glyphSend : glyphStop;
  btn.onclick = hasInput ? (() => handleSend()) : stopStreaming;
  btn.title = hasInput ? "Send steering message" : "Stop";
  if (btn.innerHTML !== target) btn.innerHTML = target;
}
function _steerLastUserText(conv) {
  if (conv) {
    const ums = (conv.messages || []).filter((m) => m.role === "user" && !m._silent);
    return ums.length ? String(ums[ums.length - 1].text || "") : "";
  }
  const ums = (state.tempHistory || []).filter((m) => m.role === "user");
  return ums.length ? String((ums[ums.length - 1].parts && ums[ums.length - 1].parts[0] && ums[ums.length - 1].parts[0].text) || "") : "";
}
function _steerMergedText(originalText, steerText) {
  return originalText ? originalText + "\n\n[The user added this while you were answering — answer both together in a single reply:]\n" + steerText : steerText;
}
function _steerFromHandleSend(text, files) {
  const conv = state.convId ? getConv(state.convId) : null;
  const steerText = String(text || "");
  if (state._steerRestartItem) {
    const it = state._steerRestartItem;
    it.text = (it.text ? it.text + "\n" : "") + steerText;
    it.files = (it.files || []).concat(Array.isArray(files) ? files : []);
    it.mergedText = _steerMergedText(it.originalText, it.text);
    state._steerLastMerged = it.mergedText;
    try { appendUserMessageDOM(steerText, Array.isArray(files) ? files : [], genId()); scrollToBottom(); } catch (_) {}
    try { _updateSendBtnForSteering(); } catch (_) {}
    return;
  }
  const item = { text: steerText, files: Array.isArray(files) ? files : [], convId: state.convId || null, temp: !!state.isTemp, msgId: genId() };
  item.originalText = state._steerLastMerged || _steerLastUserText(conv);
  item.mergedText = _steerMergedText(item.originalText, item.text);
  state._steerLastMerged = item.mergedText;
  try { appendUserMessageDOM(item.text, item.files, item.msgId); item.bubbleShown = true; scrollToBottom(); } catch (_) {}
  state._steerRestartItem = item;
  state._steerRestartFor = item.temp ? "temp" : item.convId;
  if (conv && _isCoworkConv(conv)) state._coworkStopRequestedFor = conv.id;
  if (state.isStreaming) {
    state.abortCtrl?.abort();
  } else if (conv && _isCoworkConv(conv) && _coworkRunningId(conv)) {
    const runningId = _coworkRunningId(conv);
    const oldMsgId = conv.cowork && conv.cowork.runningMsgId;
    const completedId = conv.cowork && conv.cowork.completedInteractionId;
    if (oldMsgId) {
      const existing = (conv.messages || []).find((m) => m.id === oldMsgId);
      if (existing) {
        delete existing._partialStream;
        if (existing.coworkActivity && existing.coworkActivity.live) {
          let dur = Number(existing.coworkActivity.durationMs) || 0;
          if (!dur && conv.cowork && conv.cowork.runningStartedAt) dur = Math.max(0, Date.now() - conv.cowork.runningStartedAt);
          existing.coworkActivity = Object.assign({}, existing.coworkActivity, { live: false, durationMs: dur });
        }
      }
      try {
        document.querySelectorAll(".message[data-msg-id]").forEach((el) => {
          if (el.dataset.msgId !== oldMsgId) return;
          const block = el.querySelector(".cowork-activity");
          if (!block) return;
          if (!block.dataset.startedAt) block.dataset.startedAt = String(Date.now() - (Number(block.dataset.durationMs || (existing && existing.coworkActivity && existing.coworkActivity.durationMs) || 0)));
          if (block.dataset.state !== "done") _coworkActivityFinish(block);
          if (existing && existing.coworkActivity && !existing.coworkActivity.durationMs) existing.coworkActivity.durationMs = Number(block.dataset.durationMs) || 0;
        });
      } catch (_) {}
      if (existing) { conv.updatedAt = Date.now(); upsertConv(conv); }
    }
    _coworkPatchConv(conv, { runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null, interactionId: completedId || null });
    try { _coworkCancelInteraction(runningId).catch(() => {}); } catch (_) {}
    const it = item;
    state._steerRestartItem = null;
    state._steerRestartFor = null;
    try { _syncInputBusyUi(); } catch (_) {}
    handleSend({ silent: true, silentText: it.mergedText, recordText: it.text, msgId: it.msgId, steerShown: true, files: it.files });
  }
  try { _updateSendBtnForSteering(); } catch (_) {}
}
function toggleCoworkChat() {
  if (state.isStreaming) { showToast(_aiSvgWarn + " Please wait — the AI is still responding.", "error"); return; }
  if (!_coworkEnabled) { showToast(_aiSvgWarn + " Cowork is not available right now.", "error"); return; }
  state.isCowork = !state.isCowork;
  const btn = $("coworkBtn");
  if (state.isCowork) {
    _ensureCoworkSelection();
    if (state.isTemp) {
      state.isTemp = false;
      state.tempHistory = [];
      $("tempChatBtn")?.classList.remove("active");
      const tb = $("tempBadge");
      if (tb) tb.style.display = "none";
    }
    state.convId = null;
    _coworkDraftEnvId = null;
    closeCoworkWorkspace();
    btn?.classList.add("active");
    btn?.setAttribute("aria-pressed", "true");
    showToast(`${_aiSvgInfo} Cowork \u2014 this chat becomes an agent workspace`);
  } else {
    btn?.classList.remove("active");
    btn?.setAttribute("aria-pressed", "false");
    _coworkDraftEnvId = null;
    closeCoworkWorkspace();
  }
  showWelcome();
}
/* ---- Drive helpers (My Drive / Cowork / <chat timestamp> / ...) ---- */
function _driveStore() { return window.EmeraldIDBStorage || null; }
function _coworkBytesToB64(bytes) {
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}
function _coworkTextToDataUrl(text, mime) { return "data:" + (mime || "text/plain") + ";base64," + _coworkBytesToB64(new TextEncoder().encode(String(text || ""))); }
function _coworkDataUrlToText(dataUrl) {
  if (typeof dataUrl !== "string") return "";
  if (!dataUrl.startsWith("data:")) return dataUrl;
  const comma = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (!meta.includes(";base64")) { try { return decodeURIComponent(body); } catch (_) { return body; } }
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}
async function _coworkDataUrlToBlob(dataUrl) {
  try { return await (await fetch(dataUrl)).blob(); } catch (_) {}
  const comma = dataUrl.indexOf(",");
  const mime = ((dataUrl.slice(0, comma).match(/^data:([^;]+)/) || [])[1]) || "application/octet-stream";
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
function _coworkBlobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
function _coworkFormatSize(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}
function _coworkSafeName(name) {
  const clean = String(name || "file").split(/[\\/]/).pop().replace(/[^\w.\-]+/g, "_").slice(0, 120);
  return clean || "file";
}
function _driveFileType(name, mime) {
  const ext = String(name || "").split(".").pop().toLowerCase();
  if ((mime || "").startsWith("image/") || /^(png|jpe?g|gif|webp|avif|bmp|svg)$/.test(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (["zip", "tar", "gz"].includes(ext)) return "archive";
  return "other";
}
async function _driveOpenCtx() {
  const s = _driveStore();
  if (!s || typeof s.getJSON !== "function" || typeof s.setJSON !== "function") throw new Error("Drive storage unavailable");
  const folders = await s.getJSON(_COWORK_DRIVE_FOLDERS_KEY);
  const filesIdx = await s.getJSON(_COWORK_DRIVE_FILES_KEY);
  return {
    store: s,
    folders: Array.isArray(folders) ? folders : [],
    filesIdx: Array.isArray(filesIdx) ? filesIdx : [],
    flagsCache: new Map(),
    fileFolder: new Map(),
    touchedFiles: new Set(),
    touchedContents: new Map(),
  };
}
async function _driveFolderOf(ctx, file) {
  if (ctx.fileFolder.has(file.id)) return ctx.fileFolder.get(file.id);
  if (ctx.flagsCache.has(file.id)) return ctx.flagsCache.get(file.id).folder || null;
  let f = {};
  try { f = await ctx.store.getJSON(_COWORK_DRIVE_FLAGS_PREFIX + file.id) || {}; } catch (_) {}
  ctx.flagsCache.set(file.id, f);
  return f.folder || null;
}
async function _driveCtxSave(ctx) {
  const writes = [];
  writes.push(ctx.store.setJSON(_COWORK_DRIVE_FOLDERS_KEY, ctx.folders));
  const idx = [];
  for (const rec of ctx.filesIdx) {
    const o = {};
    for (const k of Object.keys(rec)) { if (k !== "dataUrl" && k !== "folder") o[k] = rec[k]; }
    idx.push(o);
  }
  writes.push(ctx.store.setJSON(_COWORK_DRIVE_FILES_KEY, idx));
  for (const [id, dataUrl] of ctx.touchedContents.entries()) writes.push(ctx.store.setJSON(_COWORK_DRIVE_CONTENT_PREFIX + id, dataUrl));
  for (const id of ctx.touchedFiles) {
    const rec = ctx.filesIdx.find((f) => f.id === id);
    if (!rec) continue;
    const flags = Object.assign({}, ctx.flagsCache.get(id) || {}, { folder: ctx.fileFolder.has(id) ? ctx.fileFolder.get(id) : (ctx.flagsCache.get(id) && ctx.flagsCache.get(id).folder) || null });
    if (rec.trashed) flags.trashed = true;
    writes.push(ctx.store.setJSON(_COWORK_DRIVE_FLAGS_PREFIX + id, flags));
  }
  await Promise.all(writes);
}
async function _driveCtxEnsureFolder(ctx, parentId, name) {
  let f = ctx.folders.find((x) => x.parent === parentId && x.name === name && !x.trashed);
  if (!f) { f = { id: "folder_" + generateSecureId(10), name: name, parent: parentId }; ctx.folders.push(f); }
  return f;
}
async function _driveCtxFilesIn(ctx, folderId) {
  const out = [];
  for (const rec of ctx.filesIdx) {
    if (rec.trashed) continue;
    const folder = ctx.fileFolder.has(rec.id) ? ctx.fileFolder.get(rec.id) : await _driveFolderOf(ctx, rec);
    if (folder === folderId) out.push(rec);
  }
  return out;
}
async function _driveCtxWriteDataUrl(ctx, chatFolderId, relPath, dataUrl, meta) {
  meta = meta || {};
  const parts = String(relPath || "").replace(/^\/+/, "").split("/").filter(Boolean);
  if (!parts.length) throw new Error("Invalid Drive path");
  const name = parts.pop();
  let parent = chatFolderId;
  for (const seg of parts) { const f = await _driveCtxEnsureFolder(ctx, parent, seg); parent = f.id; }
  const mime = meta.mimeType || ((String(dataUrl).match(/^data:([^;]+)/) || [])[1]) || "application/octet-stream";
  const sizeBytes = meta.sizeBytes != null ? meta.sizeBytes : Math.max(0, Math.floor((String(dataUrl).length * 3) / 4));
  const siblings = await _driveCtxFilesIn(ctx, parent);
  let rec = siblings.find((x) => x.name === name);
  const now = Date.now();
  if (!rec) {
    rec = { id: "file_" + generateSecureId(12), name: name, type: _driveFileType(name, mime), size: _coworkFormatSize(sizeBytes), sizeBytes: sizeBytes, mimeType: mime, previewText: meta.previewText || "", modifiedAt: now, metaUpdatedAt: now, modified: "Just now", created: new Date().toISOString(), starred: false, shared: false, trashed: false };
    ctx.filesIdx.push(rec);
  } else {
    rec.type = _driveFileType(name, mime); rec.size = _coworkFormatSize(sizeBytes); rec.sizeBytes = sizeBytes; rec.mimeType = mime;
    if (meta.previewText != null) rec.previewText = meta.previewText;
    rec.modifiedAt = now; rec.metaUpdatedAt = now; rec.modified = "Just now"; rec.trashed = false;
  }
  ctx.fileFolder.set(rec.id, parent);
  ctx.touchedContents.set(rec.id, dataUrl);
  ctx.touchedFiles.add(rec.id);
  return rec;
}
async function _driveCtxWriteText(ctx, chatId, rel, text, mime) {
  const m = mime || "text/plain";
  return _driveCtxWriteDataUrl(ctx, chatId, rel, _coworkTextToDataUrl(text, m), { mimeType: m, sizeBytes: new TextEncoder().encode(String(text || "")).length, previewText: String(text || "").slice(0, 20000) });
}
async function _driveCtxWriteBlob(ctx, chatId, rel, blob) {
  const dataUrl = await _coworkBlobToDataUrl(blob);
  return _driveCtxWriteDataUrl(ctx, chatId, rel, dataUrl, { mimeType: blob.type || "application/octet-stream", sizeBytes: blob.size });
}
async function _driveCtxResolvePath(ctx, chatFolderId, relPath) {
  const parts = String(relPath || "").replace(/^\/+/, "").split("/").filter(Boolean);
  let parent = chatFolderId;
  for (let i = 0; i < parts.length; i++) {
    const isLast = i === parts.length - 1;
    if (isLast) {
      const files = await _driveCtxFilesIn(ctx, parent);
      const file = files.find((f) => f.name === parts[i]);
      return file ? { type: "file", file: file, parentId: parent } : null;
    }
    const folder = ctx.folders.find((f) => f.parent === parent && f.name === parts[i] && !f.trashed);
    if (!folder) return null;
    parent = folder.id;
  }
  return { type: "folder", id: parent };
}
async function _driveCtxReadText(ctx, chatId, relPath) {
  const r = await _driveCtxResolvePath(ctx, chatId, relPath);
  if (!r || r.type !== "file") return null;
  if (ctx.touchedContents.has(r.file.id)) return _coworkDataUrlToText(ctx.touchedContents.get(r.file.id));
  const dataUrl = await ctx.store.getJSON(_COWORK_DRIVE_CONTENT_PREFIX + r.file.id);
  return dataUrl == null ? null : _coworkDataUrlToText(dataUrl);
}
async function _driveCtxReadDataUrl(ctx, chatId, relPath) {
  const r = await _driveCtxResolvePath(ctx, chatId, relPath);
  if (!r || r.type !== "file") return null;
  if (ctx.touchedContents.has(r.file.id)) return ctx.touchedContents.get(r.file.id);
  return await ctx.store.getJSON(_COWORK_DRIVE_CONTENT_PREFIX + r.file.id);
}
async function _driveCtxList(ctx, chatFolderId, relPath) {
  let folderId = chatFolderId;
  const parts = String(relPath || "").replace(/^\/+/, "").split("/").filter(Boolean);
  for (const seg of parts) {
    const f = ctx.folders.find((x) => x.parent === folderId && x.name === seg && !x.trashed);
    if (!f) return [];
    folderId = f.id;
  }
  const entries = [];
  for (const f of ctx.folders.filter((x) => x.parent === folderId && !x.trashed)) entries.push({ path: parts.concat(f.name).join("/"), name: f.name, type: "folder", sizeBytes: 0 });
  for (const file of await _driveCtxFilesIn(ctx, folderId)) entries.push({ path: parts.concat(file.name).join("/"), name: file.name, type: "file", sizeBytes: file.sizeBytes || 0, mimeType: file.mimeType || "" });
  return entries;
}
function _coworkChatFolderName(conv) {
  const d = new Date(conv.createdAt || Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "_" + pad(d.getHours()) + pad(d.getMinutes());
  const slug = String(conv.title || "cowork-chat").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36);
  return stamp + "_" + (slug || "cowork-chat");
}
async function _driveCtxEnsureChatFolder(ctx, conv) {
  const root = await _driveCtxEnsureFolder(ctx, null, "Cowork");
  const folderName = (conv.cowork && conv.cowork.driveFolderName) || _coworkChatFolderName(conv);
  let chat = null;
  if (conv.cowork && conv.cowork.driveFolderId) chat = ctx.folders.find((f) => f.id === conv.cowork.driveFolderId) || null;
  if (!chat) chat = await _driveCtxEnsureFolder(ctx, root.id, folderName);
  for (const [rel, content] of Object.entries(_COWORK_STARTERS)) {
    const existing = await _driveCtxResolvePath(ctx, chat.id, rel);
    if (!existing) await _driveCtxWriteText(ctx, chat.id, rel, content);
  }
  await _driveCtxWriteText(ctx, chat.id, "chat.json", JSON.stringify({ convId: conv.id, title: conv.title || "", createdAt: conv.createdAt || Date.now(), model: _coworkModelOf(conv) || "auto", mode: "cowork", driveFolder: folderName }, null, 2), "application/json");
  return chat.id;
}
async function _driveSyncConfig(ctx, chatId) {
  const out = { agentsMd: "", soulMd: "", userMd: "", skills: [] };
  try { out.agentsMd = await _driveCtxReadText(ctx, chatId, "AGENTS.md") || ""; } catch (_) {}
  try { out.soulMd = await _driveCtxReadText(ctx, chatId, "SOUL.md") || ""; } catch (_) {}
  try { out.userMd = await _driveCtxReadText(ctx, chatId, "USER.md") || ""; } catch (_) {}
  const walk = async (rel) => {
    const entries = await _driveCtxList(ctx, chatId, rel);
    for (const e of entries) {
      if (e.type === "folder") await walk(e.path);
      else if (/\.(md|txt|json)$/i.test(e.name) && (e.sizeBytes || 0) <= 262144 && out.skills.length < 40) {
        const txt = await _driveCtxReadText(ctx, chatId, e.path);
        if (txt != null && txt.trim()) out.skills.push({ rel: e.path, content: txt.slice(0, 60000) });
      }
    }
  };
  try { await walk("skills"); } catch (_) {}
  return out;
}
async function _driveTrashCoworkFolder(conv) {
  const chatId = conv && conv.cowork && conv.cowork.driveFolderId;
  if (!chatId || !_driveStore()) return;
  const ctx = await _driveOpenCtx();
  const collect = (id) => {
    const ids = [id];
    for (const f of ctx.folders.filter((x) => x.parent === id)) ids.push.apply(ids, collect(f.id));
    return ids;
  };
  const folderIds = new Set(collect(chatId));
  const removedFileIds = [];
  for (const rec of ctx.filesIdx) {
    const folder = ctx.fileFolder.has(rec.id) ? ctx.fileFolder.get(rec.id) : await _driveFolderOf(ctx, rec);
    if (folderIds.has(folder)) removedFileIds.push(rec.id);
  }
  const removedSet = new Set(removedFileIds);
  ctx.filesIdx = ctx.filesIdx.filter((r) => !removedSet.has(r.id));
  ctx.folders = ctx.folders.filter((f) => !folderIds.has(f.id));
  await _driveCtxSave(ctx);
  for (const id of removedFileIds) {
    try { await ctx.store.delete(_COWORK_DRIVE_CONTENT_PREFIX + id); } catch (_) {}
    try { await ctx.store.delete(_COWORK_DRIVE_FLAGS_PREFIX + id); } catch (_) {}
  }
}
/* ---- Cowork worker client ---- */
async function _coworkAuthHeaders() {
  const headers = { "Content-Type": "application/json" };
  try {
    if (window.EmeraldAuth && typeof window.EmeraldAuth.ready === "function") await Promise.race([window.EmeraldAuth.ready().catch(() => null), new Promise((r) => setTimeout(r, 1500))]);
    if (window.EmeraldAuth && typeof window.EmeraldAuth.getSession === "function") {
      const s = await window.EmeraldAuth.getSession().catch(() => null);
      if (s && s.token) headers.Authorization = "Bearer " + s.token;
    }
  } catch (_) {}
  return headers;
}
async function _coworkJsonError(res) {
  const txt = await res.text().catch(() => "");
  let code = null, msg = null;
  try { const j = JSON.parse(txt); code = j.code || null; msg = j.error || null; } catch (_) {}
  const e = new Error(msg || ("HTTP " + res.status));
  e._code = code; e._httpStatus = res.status; e._serverMessage = msg; e._modelError = true;
  return e;
}
async function _coworkCreateEnvironment() {
  const headers = await _coworkAuthHeaders();
  const res = await fetch(CHAT_WORKER_URL + "/cowork/environments", { method: "POST", headers: headers, body: "{}" });
  if (!res.ok) throw await _coworkJsonError(res);
  const j = await res.json().catch(() => ({}));
  if (!j.environmentId) throw new Error("No Cowork environment was returned.");
  return j.environmentId;
}
async function _coworkUploadFile(envId, relPath, blob, mime, extract) {
  const params = new URLSearchParams({ env: envId, path: relPath, overwrite: "true" });
  if (extract) params.set("extract", "true");
  const res = await fetch(CHAT_WORKER_URL + "/cowork/files?" + params.toString(), { method: "PUT", headers: { "Content-Type": mime || blob.type || "application/octet-stream" }, body: blob });
  if (!res.ok) throw await _coworkJsonError(res);
  return res.json().catch(() => ({}));
}
async function _coworkListFiles(envId, path, recursive) {
  const params = new URLSearchParams({ env: envId, path: path || "workspace" });
  if (recursive) params.set("recursive", "true");
  const res = await fetch(CHAT_WORKER_URL + "/cowork/files?" + params.toString());
  if (!res.ok) throw await _coworkJsonError(res);
  const j = await res.json().catch(() => ({}));
  const base = String(path || "workspace").replace(/\/+$/, "");
  const normalizePath = (p) => {
    const raw = String(p || "");
    if (!raw || raw === base || raw.startsWith(base + "/")) return raw;
    if (raw.startsWith(".agents/") && base.endsWith("/.agents")) return "workspace/" + raw;
    if (raw.startsWith("workspace/")) return raw;
    return base + "/" + raw;
  };
  return (Array.isArray(j.files) ? j.files : []).map((f) => ({ name: f.name || "", path: normalizePath(f.path || ""), type: f.type || "FILE", sizeBytes: Number(f.size_bytes != null ? f.size_bytes : (f.sizeBytes || 0)) || 0, mimeType: f.mime_type || f.mimeType || "", modified: f.modified || "" }));
}
async function _coworkDownloadBlob(envId, path, recursive) {
  const params = new URLSearchParams({ env: envId, path: path || "" });
  if (recursive) params.set("recursive", "true");
  const res = await fetch(CHAT_WORKER_URL + "/cowork/files/download?" + params.toString());
  if (!res.ok) throw await _coworkJsonError(res);
  return res.blob();
}
async function _coworkCancelInteraction(id) {
  const headers = await _coworkAuthHeaders();
  const res = await fetch(CHAT_WORKER_URL + "/cowork/interactions/" + encodeURIComponent(id) + ":cancel", { method: "POST", headers: headers });
  if (!res.ok) throw await _coworkJsonError(res);
  return res.json().catch(() => ({}));
}
async function _coworkGetInteraction(id, opts) {
  const init = opts && opts.signal ? { signal: opts.signal } : undefined;
  const res = await fetch(CHAT_WORKER_URL + "/cowork/interactions/" + encodeURIComponent(id), init);
  if (!res.ok) throw await _coworkJsonError(res);
  return res.json();
}
function _coworkSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) { const e = new Error("Aborted"); e.name = "AbortError"; reject(e); return; }
    let timer = null;
    const onAbort = () => { if (timer) clearTimeout(timer); const e = new Error("Aborted"); e.name = "AbortError"; reject(e); };
    timer = setTimeout(() => { if (signal) signal.removeEventListener("abort", onAbort); resolve(); }, ms);
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}
function _coworkIsTransientLimitError(err) {
  if (!err) return false;
  // Pre-stream HTTP rejections from the worker (429 quota burst, 408/425,
  // 5xx, or its classified "capacity") never created an interaction, so
  // resending the same leg input is safe.
  if (err._httpStatus && (err._code === "capacity" || err._httpStatus === 408 || err._httpStatus === 425 || err._httpStatus === 429 || err._httpStatus >= 500)) return true;
  // Mid-stream interaction failures surface the upstream quota text/code.
  const t = String((err.message || "") + " " + (err._code || "")).toLowerCase();
  return /resource_exhausted|quota|rate.?limit|too many requests/.test(t);
}
async function _coworkAwaitInteraction(id, opts) {
  opts = opts || {};
  const signal = opts.signal;
  const intervalMs = opts.intervalMs || 2500;
  const timeoutMs = opts.timeoutMs || 300000;
  const startedAt = Date.now();
  let lastErr = null;
  while (true) {
    if (signal && signal.aborted) { const e = new Error("Aborted"); e.name = "AbortError"; throw e; }
    if (opts.shouldStop && opts.shouldStop()) { const e = new Error("Stale"); e.name = "AbortError"; throw e; }
    let sum = null;
    try { sum = await _coworkGetInteraction(id, { signal: signal }); lastErr = null; }
    catch (e) {
      if (e && e.name === "AbortError") throw e;
      if (e && e._code === "cowork_env_expired") throw e;
      lastErr = e;
    }
    if (sum) {
      const st = sum.status ? String(sum.status) : "";
      if (st === "completed" || st === "incomplete" || st === "failed" || st === "cancelled" || st === "error" || st === "requires_action") return sum;
    }
    if (Date.now() - startedAt >= timeoutMs) {
      const e = new Error("Cowork did not respond in time.");
      e._code = "upstream_timeout";
      e._timedOut = true;
      if (lastErr) e._lastError = lastErr;
      throw e;
    }
    if (typeof opts.onTick === "function") { try { opts.onTick(sum); } catch (_) {} }
    await _coworkSleep(intervalMs, signal);
  }
}
function _coworkReplaySummaryActivity(summary, cbs) {
  if (!summary || !cbs) return;
  const steps = Array.isArray(summary.steps) ? summary.steps : [];
  for (const s of steps) {
    if (!s) continue;
    const type = String(s.type || "");
    const callId = s.callId || s.call_id || s.id || undefined;
    try {
      if (/thought/i.test(type)) {
        const text = String(s.text || s.output || "");
        if (text) cbs.onThinking && cbs.onThinking(text);
      } else if (/code_execution/.test(type) && /call/.test(type)) {
        cbs.onActivity && cbs.onActivity({ phase: "start", tool: "code_execution", callId: callId, code: s.code || s.text || "", language: s.language || "code", stepType: type });
      } else if (/code_execution/.test(type) && /result/.test(type)) {
        cbs.onActivity && cbs.onActivity({ phase: "result", tool: "code_execution", callId: callId, output: s.output || s.text || "", outcome: s.outcome || "", stepType: type });
      } else if (/function_call/.test(type)) {
        cbs.onActivity && cbs.onActivity({ phase: "start", tool: "function", name: s.name || "", callId: callId, args: s.arguments, stepType: type });
      } else if (/function_result/.test(type)) {
        cbs.onActivity && cbs.onActivity({ phase: "result", tool: "function", name: s.name || "", callId: callId, output: s.text || s.output || "", stepType: type });
      } else if (/search/i.test(type)) {
        cbs.onSearchStatus && cbs.onSearchStatus("Searched the web");
      }
    } catch (_) {}
  }
}
function _coworkWithTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      reject(new Error((label || "Tool") + " timed out after " + Math.round(ms / 1000) + "s"));
    }, ms);
    Promise.resolve(promise).then((v) => {
      if (finished) return;
      finished = true; clearTimeout(timer); resolve(v);
    }, (e) => {
      if (finished) return;
      finished = true; clearTimeout(timer); reject(e);
    });
  });
}
async function _coworkHydrateEnvironmentFromDrive(envId, conv, opts) {
  const out = { uploaded: 0 };
  if (!envId) return out;
  opts = opts || {};
  let ctx = opts.driveCtx || null;
  if (!ctx) { try { ctx = await _driveOpenCtx(); } catch (_) { ctx = null; } }
  if (!ctx) return out;
  let chatId = opts.chatId || (conv && conv.cowork && conv.cowork.driveFolderId) || null;
  if (!chatId && conv) { try { chatId = await _driveCtxEnsureChatFolder(ctx, conv); } catch (_) { chatId = null; } }
  if (!chatId) return out;
  let config = opts.config || null;
  if (!config) { try { config = await _driveSyncConfig(ctx, chatId); } catch (_) { config = null; } }
  const seen = new Set();
  const put = async (rel, blob, mime) => {
    if (!rel || seen.has(rel)) return;
    seen.add(rel);
    try {
      await _coworkUploadFile(envId, rel, blob, mime || blob.type || "application/octet-stream");
      out.uploaded++;
    } catch (e) { console.warn("[cowork] restore upload failed for " + rel, e); }
  };
  const putText = async (rel, text) => {
    if (!text) return;
    await put(rel, new Blob([String(text)], { type: "text/plain" }), "text/plain");
  };
  if (config) {
    await putText("workspace/.agents/AGENTS.md", config.agentsMd);
    await putText("workspace/.agents/SOUL.md", config.soulMd);
    await putText("workspace/.agents/USER.md", config.userMd);
    for (const sk of (config.skills || []).slice(0, 40)) {
      if (sk && sk.rel) await putText("workspace/.agents/" + sk.rel, sk.content);
    }
  }
  const walk = async (rel) => {
    let entries = [];
    try { entries = await _driveCtxList(ctx, chatId, rel); } catch (_) { return; }
    for (const e of entries) {
      if (!e) continue;
      if (e.type === "folder") { await walk(e.path); continue; }
      const p = String(e.path || "");
      if (!p || p === "chat.json" || p === "AGENTS.md" || p === "SOUL.md" || p === "USER.md") continue;
      let dest = null;
      if (p.startsWith("outputs/")) dest = "workspace/" + p.slice("outputs/".length);
      else if (p.startsWith("uploads/")) dest = "workspace/" + p;
      else if (p.startsWith("skills/")) dest = "workspace/.agents/" + p;
      if (!dest || seen.has(dest)) continue;
      if ((e.sizeBytes || 0) > 25 * 1024 * 1024) continue;
      let dataUrl = null;
      try { dataUrl = await _driveCtxReadDataUrl(ctx, chatId, p); } catch (_) { dataUrl = null; }
      if (!dataUrl) continue;
      let blob = null;
      try { blob = await _coworkDataUrlToBlob(dataUrl); } catch (_) { blob = null; }
      if (!blob) continue;
      await put(dest, blob, e.mimeType || blob.type);
    }
  };
  await walk("");
  return out;
}
const _coworkEnvRecoveries = new Map();
async function _coworkRecoverEnvironment(conv, opts) {
  if (!conv || !conv.id) return null;
  if (_coworkEnvRecoveries.has(conv.id)) return _coworkEnvRecoveries.get(conv.id);
  const task = (async () => {
    const envId = await _coworkCreateEnvironment();
    try { await _coworkHydrateEnvironmentFromDrive(envId, conv, opts); }
    catch (e) { console.warn("[cowork] environment restore from Drive failed:", e); }
    const patch = { environmentId: envId, interactionId: null, completedInteractionId: null };
    if (!(opts && opts.keepRunning)) {
      Object.assign(patch, { runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null });
    }
    _coworkPatchConv(conv, patch);
    if (state.convId === conv.id) _coworkDraftEnvId = envId;
    return envId;
  })();
  _coworkEnvRecoveries.set(conv.id, task);
  try { return await task; } finally { _coworkEnvRecoveries.delete(conv.id); }
}
function _coworkDownloadUrl(envId, path, recursive) {
  const params = new URLSearchParams({ env: envId, path: path || "" });
  if (recursive) params.set("recursive", "true");
  return CHAT_WORKER_URL + "/cowork/files/download?" + params.toString();
}
async function _coworkConsumeSse(res, callbacks) {
  const cb = callbacks || {};
  if (!res.body) throw new Error("The server returned an empty response.");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buffer = "";
  let done = null;
  let lastUsage = null;
  const images = [];
  let interactionId = null;
  let environmentId = null;
  let errorEvent = null;
  let aborted = false;
  let idleTimer = null;
  let timedOut = false;
  const resetIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { timedOut = true; try { reader.cancel("cowork idle timeout"); } catch (_) {} }, 120000); };
  resetIdle();
  try {
    while (true) {
      let chunk;
      try { chunk = await reader.read(); }
      catch (e) {
        if (timedOut) break;
        if (e && e.name === "AbortError") { aborted = true; break; }
        throw e;
      }
      if (chunk.done) break;
      buffer += dec.decode(chunk.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        let ev;
        try { ev = JSON.parse(data); } catch (_) { continue; }
        if (ev.format !== "emeraldnetwork.emeraldbot.aichat") continue;
        resetIdle();
        try {
          if (ev.event === "text" && ev.text) cb.onText && cb.onText(ev.text);
          else if (ev.event === "thinking" && ev.text) cb.onThinking && cb.onThinking(ev.text);
          else if (ev.event === "search-status" && ev.text) cb.onSearchStatus && cb.onSearchStatus(ev.text);
          else if (ev.event === "activity") cb.onActivity && cb.onActivity(ev);
          else if (ev.event === "usage") { lastUsage = ev.usage || lastUsage; cb.onUsage && cb.onUsage(ev.usage); }
          else if (ev.event === "cowork") {
            interactionId = ev.interactionId || interactionId;
            environmentId = ev.environmentId || environmentId;
            cb.onState && cb.onState({ interactionId: interactionId || undefined, environmentId: environmentId || undefined, runningInteractionId: interactionId || undefined });
          }
          else if (ev.event === "cowork-image" && ev.data) images.push({ mimeType: ev.mimeType || "image/png", data: ev.data });
          else if (ev.event === "error") errorEvent = ev;
          else if (ev.event === "done") {
            done = ev;
            interactionId = ev.interactionId || interactionId;
            environmentId = ev.environmentId || environmentId;
            if (ev.usage) lastUsage = ev.usage;
          }
        } catch (_) {}
      }
    }
  } finally { clearTimeout(idleTimer); }
  if (errorEvent && (!done || done.finishReason === "UPSTREAM_ERROR" || done.status === "failed")) {
    const e = new Error(errorEvent.error || "Cowork agent failed.");
    e._code = errorEvent.code || "upstream_error";
    e._modelError = true;
    throw e;
  }
  if (aborted || timedOut) return { finishReason: "BACKGROUND_RUNNING", status: "in_progress", interactionId: interactionId, environmentId: environmentId, usage: lastUsage, pendingCalls: [], images: images, _abortedBackground: true, _idleTimedOut: !!(timedOut && !aborted) };
  if (!done) return { finishReason: "STREAM_INTERRUPTED", status: "in_progress", interactionId: interactionId, environmentId: environmentId, usage: lastUsage, pendingCalls: [], images: images };
  return Object.assign({}, done, { usage: done.usage || lastUsage, images: images });
}
async function _coworkPostTurn(req) {
  const body = {
    format: "emeraldnetwork.emeraldbot.aichat",
    mode: req.input.mode,
    text: req.input.text || "",
    images: req.input.images || [],
    inlineAttachments: req.input.inlineAttachments || [],
    functionResults: req.input.functionResults || null,
    previousInteractionId: req.previousInteractionId || null,
    environmentId: req.environmentId || null,
    model: req.model || "auto",
    memories: loadMemories(),
    configTexts: req.configTexts || {},
  };
  const headers = await _coworkAuthHeaders();
  let res;
  try {
    res = await fetch(CHAT_WORKER_URL + "/cowork", { method: "POST", headers: headers, body: JSON.stringify(body), signal: state.abortCtrl?.signal });
  } catch (err) {
    if (err && err.name === "AbortError") return { finishReason: "BACKGROUND_RUNNING", status: "in_progress", interactionId: req.previousInteractionId || null, environmentId: req.environmentId || null, usage: null, pendingCalls: [], images: [], _abortedBackground: true };
    const e = new Error("Network error: " + (err && err.message || err));
    e._code = "cowork_unreachable";
    e._modelError = true;
    throw e;
  }
  if (!res.ok) throw await _coworkJsonError(res);
  const result = await _coworkConsumeSse(res, req.callbacks || {});
  const modelGroup = _resolveModelGroupId(res.headers.get("X-Model-Used"))
    || _resolveModelGroupId(result.modelGroup)
    || _resolveModelGroupId(req.model)
    || "auto";
  result.modelGroup = modelGroup;
  return result;
}
async function _coworkFinalizeFiles(opts) {
  const conv = opts.conv;
  const envId = opts.envId;
  const before = opts.before || new Map();
  const list = await _coworkListFiles(envId, "workspace", true);
  const changed = [];
  const seen = new Set();
  for (const f of list) {
    if (f.type === "DIRECTORY") continue;
    const key = (f.sizeBytes || 0) + ":" + (f.modified || "");
    if (!before.has(f.path) || before.get(f.path) !== key) {
      changed.push({ path: f.path, name: f.name || f.path.split("/").pop(), sizeBytes: f.sizeBytes || 0, mimeType: f.mimeType || "", modified: f.modified || "" });
      seen.add(f.path);
    }
  }
  for (const f of (opts.extraFiles || [])) {
    if (f && f.path && !seen.has(f.path)) { changed.push({ path: f.path, name: f.name || f.path.split("/").pop(), sizeBytes: f.sizeBytes || 0, mimeType: f.mimeType || "", modified: f.modified || "" }); seen.add(f.path); }
  }
  const capped = changed.slice(0, 50);
  const ctx = opts.driveCtx;
  const chatId = opts.chatFolderId;
  if (ctx && chatId) {
    try {
      const agentsList = await _coworkListFiles(envId, "workspace/.agents", true).catch(() => []);
      for (const f of agentsList) {
        if (f.type === "DIRECTORY" || (f.sizeBytes || 0) > 512 * 1024) continue;
        const _ai = f.path.indexOf(".agents/");
        const rest = _ai >= 0 ? f.path.slice(_ai + ".agents/".length) : f.path.replace(/^workspace\//, "");
        let driveRel = null;
        if (rest === "AGENTS.md" || rest === "SOUL.md" || rest === "USER.md") driveRel = rest;
        else if (rest.startsWith("skills/")) driveRel = rest;
        if (!driveRel) continue;
        try {
          const blob = await _coworkDownloadBlob(envId, f.path, false);
          await _driveCtxWriteText(ctx, chatId, driveRel, await blob.text());
        } catch (_) {}
      }
    } catch (_) {}
    for (const f of capped) {
      if ((f.sizeBytes || 0) > 10 * 1024 * 1024) continue;
      if (f.path.startsWith("workspace/.agents/") || f.path.startsWith("workspace/uploads/")) continue;
      try {
        const blob = await _coworkDownloadBlob(envId, f.path, false);
        await _driveCtxWriteBlob(ctx, chatId, "outputs/" + f.path.replace(/^workspace\//, ""), blob);
        f.driveMirrored = true;
      } catch (_) {}
    }
  }
  return capped;
}
async function _coworkRunTurn(opts) {
  const conv = opts.conv;
  const callbacks = opts.callbacks || {};
  const group = opts.group || "auto";
  if (state._coworkStopRequestedFor === conv.id) state._coworkStopRequestedFor = null;
  const attachments = Array.isArray(opts.files) ? opts.files : [];
  let envId = (conv.cowork && conv.cowork.environmentId) || _coworkDraftEnvId || null;
  const known = { interactionId: (conv.cowork && conv.cowork.interactionId) || null, environmentId: envId };
  const onState = (patch) => {
    if (!patch) return;
    if (patch.interactionId) known.interactionId = patch.interactionId;
    if (patch.environmentId) known.environmentId = patch.environmentId;
    if (patch.runningInteractionId) known.interactionId = patch.runningInteractionId;
    try { callbacks.onState && callbacks.onState(patch); } catch (_) {}
  };
  const _clearTurnFailure = async () => {
    const _prev = (conv.cowork && conv.cowork.completedInteractionId) || null;
    if (known.interactionId && known.interactionId !== _prev) {
      try { await _coworkCancelInteraction(known.interactionId); } catch (_) {}
    }
    onState({ runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null, interactionId: _prev, environmentId: known.environmentId || undefined });
  };
  let driveCtx = null;
  let chatId = (conv.cowork && conv.cowork.driveFolderId) || null;
  let config = { agentsMd: "", soulMd: "", userMd: "", skills: [] };
  try {
    driveCtx = await _driveOpenCtx();
    chatId = await _driveCtxEnsureChatFolder(driveCtx, conv);
    onState({ driveFolderId: chatId, driveFolderName: (conv.cowork && conv.cowork.driveFolderName) || _coworkChatFolderName(conv) });
    config = await _driveSyncConfig(driveCtx, chatId);
    await _driveCtxSave(driveCtx);
  } catch (e) { console.warn("[cowork] Drive setup failed:", e); }
  const uploadedPaths = [];
  const uploadedEntries = [];
  const inlineAttachments = [];
  if (!envId) {
    try {
      envId = await _coworkCreateEnvironment();
      known.environmentId = envId;
      _coworkDraftEnvId = envId;
      onState({ environmentId: envId });
    } catch (e) { console.warn("[cowork] environment create failed, continuing with remote environment:", e); }
  }
  const usedNames = new Set();
  for (const file of attachments) {
    if (!file || !file.data) {
      if (file && file.extractedText) inlineAttachments.push({ name: file.name, mimeType: "text/plain", data: _coworkBytesToB64(new TextEncoder().encode(file.extractedText)) });
      continue;
    }
    if (envId) {
      let nm = _coworkSafeName(file.name);
      let rel = "workspace/uploads/" + nm;
      let n = 2;
      while (usedNames.has(rel)) { const dot = nm.lastIndexOf("."); rel = "workspace/uploads/" + (dot > 0 ? nm.slice(0, dot) + "_" + n + nm.slice(dot) : nm + "_" + n); n++; }
      usedNames.add(rel);
      try {
        const blob = await _coworkDataUrlToBlob(file.data);
        const isArchive = /\.(zip|tar|gz|tgz)$/i.test(file.name || "");
        await _coworkUploadFile(envId, rel, blob, file.type || blob.type, isArchive);
        uploadedPaths.push(rel);
        uploadedEntries.push({ file: file, rel: rel });
      } catch (e) {
        console.warn("[cowork] upload failed for " + file.name, e);
        inlineAttachments.push({ name: file.name, mimeType: file.type || "", data: file.data });
      }
    } else {
      inlineAttachments.push({ name: file.name, mimeType: file.type || "", data: file.data });
    }
  }
  if (driveCtx && chatId && attachments.length) {
    for (const file of attachments) {
      if (!file || !file.data || (file.size || 0) > 25 * 1024 * 1024) continue;
      try {
        const blob = await _coworkDataUrlToBlob(file.data);
        await _driveCtxWriteBlob(driveCtx, chatId, "uploads/" + _coworkSafeName(file.name), blob);
      } catch (_) {}
    }
    try { await _driveCtxSave(driveCtx); } catch (_) {}
  }
  if (envId && (config.agentsMd || config.soulMd || config.userMd || (config.skills && config.skills.length))) {
    const putText = async (rel, text) => { try { await _coworkUploadFile(envId, rel, new Blob([text], { type: "text/plain" }), "text/plain"); } catch (_) {} };
    if (config.agentsMd) await putText("workspace/.agents/AGENTS.md", config.agentsMd);
    if (config.soulMd) await putText("workspace/.agents/SOUL.md", config.soulMd);
    if (config.userMd) await putText("workspace/.agents/USER.md", config.userMd);
    for (const sk of (config.skills || []).slice(0, 40)) await putText("workspace/.agents/" + sk.rel, sk.content);
  }
  let before = new Map();
  if (envId) {
    try {
      const lst = await _coworkListFiles(envId, "workspace", true);
      lst.forEach((f) => before.set(f.path, (f.sizeBytes || 0) + ":" + (f.modified || "")));
    } catch (_) {}
  }
  onState({ runningBeforePaths: Object.fromEntries(Array.from(before.entries()).slice(0, 500)) });
  let promptText = String(opts.text || "");
  if (uploadedPaths.length) promptText += "\n\n[Files uploaded to the sandbox at: " + uploadedPaths.join(", ") + ". Read them from the workspace.]";
  else if (inlineAttachments.length) promptText += "\n\n[Attached files are included with this message.]";
  const images = attachments.filter((f) => f && f.type && f.type.startsWith("image/") && f.data).slice(0, 8).map((f) => ({ data: f.data, mimeType: f.type }));
  const extraFiles = [];
  const _runAskMsgId = opts.msgId || (conv.cowork && conv.cowork.runningMsgId) || null;
  const toolCtx = {
    conv: conv,
    driveCtx: driveCtx,
    chatFolderId: chatId,
    extraFiles: extraFiles,
    msgId: _runAskMsgId,
    isStale: () => {
      if (state._coworkStopRequestedFor === conv.id) return true;
      if (!getConv(conv.id)) return true;
      if (_runAskMsgId && conv.cowork && conv.cowork.runningMsgId && conv.cowork.runningMsgId !== _runAskMsgId) return true;
      return false;
    },
    get envId() { return known.environmentId; },
    setEnvId: (v) => { known.environmentId = v; onState({ environmentId: v }); },
  };
  let input = { mode: "message", text: promptText, images: images, inlineAttachments: inlineAttachments };
  const _prevCompleted = (conv.cowork && conv.cowork.completedInteractionId) || null;
  const _noRunning = !(conv.cowork && (conv.cowork.runningInteractionId || conv.cowork.runningMsgId));
  const _legacyId = (conv.cowork && conv.cowork.interactionId && conv.cowork.interactionId !== _prevCompleted) ? conv.cowork.interactionId : null;
  let prevId = _prevCompleted || (_noRunning ? _legacyId : null) || null;
  let done = null;
  let expiredRetried = false;
  let sessionRetried = false;
  let capacityRetries = 0;
  let streamedText = "";
  let streamedEvents = 0;
  const turnCallbacks = Object.assign({}, callbacks, {
    onState: onState,
    onText: (chunk) => { if (!chunk) return; streamedText += chunk; try { callbacks.onText && callbacks.onText(chunk); } catch (_) {} },
    onThinking: (chunk) => { if (!chunk) return; streamedEvents++; try { callbacks.onThinking && callbacks.onThinking(chunk); } catch (_) {} },
    onSearchStatus: (chunk) => { if (!chunk) return; streamedEvents++; try { callbacks.onSearchStatus && callbacks.onSearchStatus(chunk); } catch (_) {} },
    onActivity: (payload) => { streamedEvents++; try { callbacks.onActivity && callbacks.onActivity(payload); } catch (_) {} },
  });
  const MAX_LEGS = 8;
  for (let leg = 0; leg <= MAX_LEGS; leg++) {
    try {
      done = await _coworkPostTurn({
        input: input,
        previousInteractionId: prevId,
        environmentId: known.environmentId || null,
        model: group,
        configTexts: { agentsMd: config.agentsMd, soulMd: config.soulMd, userMd: config.userMd },
        callbacks: turnCallbacks,
      });
    } catch (err) {
      if (_coworkIsTransientLimitError(err) && capacityRetries < 3) {
        // A quota/429 blip between legs used to abort a task that was still
        // working. Wait and resend the same leg input (the worker retries
        // too; this covers its exhausted-retry and mid-stream failures).
        capacityRetries++;
        const _delayMs = [10000, 30000, 60000][capacityRetries - 1];
        console.warn("[cowork] transient limit on leg, retrying", capacityRetries, err && (err._code || err._httpStatus || err.message));
        try { callbacks.onNotice && callbacks.onNotice("Cowork hit a transient limit \u2014 retrying in " + Math.round(_delayMs / 1000) + "s\u2026"); } catch (_) {}
        try {
          await _coworkSleep(_delayMs, state.abortCtrl?.signal);
        } catch (se) {
          await _clearTurnFailure();
          throw se;
        }
        leg--; // a retry does not consume the leg budget
        continue;
      }
      if (err && err._code === "cowork_session_reset" && !sessionRetried) {
        sessionRetried = true;
        prevId = null;
        known.interactionId = null;
        onState({ interactionId: null, completedInteractionId: null, runningInteractionId: null });
        continue;
      }
      if (err && err._code === "cowork_env_expired" && !expiredRetried) {
        expiredRetried = true;
        known.environmentId = null;
        known.interactionId = null;
        onState({ environmentId: null, interactionId: null });
        let restoredEnv = null;
        try {
          restoredEnv = await _coworkRecoverEnvironment(conv, { driveCtx: driveCtx, chatId: chatId, config: config, keepRunning: true });
        } catch (re) { console.warn("[cowork] expired workspace restore failed:", re); }
        try { callbacks.onNotice && callbacks.onNotice(restoredEnv ? "Cowork workspace expired — restored from Drive." : "Cowork workspace expired — starting a fresh workspace."); } catch (_) {}
        if (restoredEnv) {
          known.environmentId = restoredEnv;
          _coworkDraftEnvId = restoredEnv;
          onState({ environmentId: restoredEnv, interactionId: null });
          for (const entry of uploadedEntries) {
            try {
              const blob = await _coworkDataUrlToBlob(entry.file.data);
              const isArchive = /\.(zip|tar|gz|tgz)$/i.test(entry.file.name || "");
              await _coworkUploadFile(restoredEnv, entry.rel, blob, entry.file.type || blob.type, isArchive);
            } catch (e) { console.warn("[cowork] re-upload after workspace restore failed for " + entry.rel, e); }
          }
          before = new Map();
          try {
            const lst = await _coworkListFiles(restoredEnv, "workspace", true);
            lst.forEach((f) => before.set(f.path, (f.sizeBytes || 0) + ":" + (f.modified || "")));
          } catch (_) {}
          onState({ runningBeforePaths: Object.fromEntries(Array.from(before.entries()).slice(0, 500)) });
        }
        if (input.mode === "function_results") {
          input = { mode: "message", text: "Continue the previous task. (The workspace was restarted. Previous tool results: " + JSON.stringify(input.functionResults).slice(0, 4000) + ")", images: [], inlineAttachments: [] };
        }
        prevId = null;
        continue;
      }
      await _clearTurnFailure();
      throw err;
    }
    capacityRetries = 0;
    const _doneStatus = done && done.status ? String(done.status) : "";
    const _terminal = _doneStatus === "completed" || _doneStatus === "incomplete" || _doneStatus === "failed" || _doneStatus === "error" || _doneStatus === "cancelled" || _doneStatus === "requires_action";
    const _interrupted = !!(done && !done._abortedBackground && done.interactionId && !_terminal && (done.finishReason === "STREAM_INTERRUPTED" || !done.finishReason));
    const _idleTimedOut = !!(done && done._idleTimedOut && done.interactionId && state._coworkStopRequestedFor !== conv.id);
    if (_interrupted || _idleTimedOut) {
      const _reconcileId = done.interactionId || known.interactionId;
      let _sum = null;
      try {
        _sum = await _coworkAwaitInteraction(_reconcileId, { signal: state.abortCtrl?.signal, timeoutMs: 300000 });
      } catch (e) {
        if (e && e.name === "AbortError") {
          done = Object.assign({}, done, { _abortedBackground: true, _idleTimedOut: false });
        } else if (e && e._code === "cowork_env_expired") {
          await _clearTurnFailure();
          throw e;
        } else {
          if (_reconcileId) { try { await _coworkCancelInteraction(_reconcileId); } catch (_) {} }
          await _clearTurnFailure();
          const te = new Error("Cowork did not finish in time.");
          te._code = "upstream_timeout";
          te._timedOut = true;
          te._modelError = true;
          throw te;
        }
      }
      if (_sum) {
        if (_sum.environmentId) known.environmentId = _sum.environmentId;
        if (_sum.id) known.interactionId = _sum.id;
        if (_sum.status === "failed" || _sum.status === "error") {
          const em = new Error("Cowork couldn't finish this task." + (_sum.outputText ? " " + String(_sum.outputText).slice(0, 300) : ""));
          em._code = "cowork_failed";
          em._modelError = true;
          await _clearTurnFailure();
          throw em;
        }
        if (_sum.status === "completed" || _sum.status === "incomplete") {
          if (streamedEvents === 0 && Array.isArray(_sum.steps) && _sum.steps.length) _coworkReplaySummaryActivity(_sum, turnCallbacks);
          const _finalText = String(_sum.outputText || "");
          if (_finalText) {
            if (!streamedText) { if (turnCallbacks.onText) turnCallbacks.onText(_finalText); }
            else if (_finalText.startsWith(streamedText) && _finalText.length > streamedText.length) { if (turnCallbacks.onText) turnCallbacks.onText(_finalText.slice(streamedText.length)); }
          }
          done = {
            finishReason: _sum.status === "incomplete" ? "MAX_TOKENS" : "STOP",
            status: _sum.status,
            interactionId: _sum.id || done.interactionId,
            environmentId: _sum.environmentId || done.environmentId,
            usage: _sum.usage || done.usage || null,
            pendingCalls: [],
            images: done.images || [],
            modelGroup: _sum.modelGroup || done.modelGroup || null,
            _reconciled: true
          };
        } else if (_sum.status === "requires_action") {
          done = Object.assign({}, done, {
            finishReason: "REQUIRES_ACTION",
            status: "requires_action",
            interactionId: _sum.id || done.interactionId,
            environmentId: _sum.environmentId || done.environmentId,
            pendingCalls: Array.isArray(_sum.pendingCalls) ? _sum.pendingCalls : [],
            usage: _sum.usage || done.usage || null,
            images: [],
            modelGroup: _sum.modelGroup || done.modelGroup || null
          });
        } else if (_sum.status === "cancelled") {
          done = Object.assign({}, done, {
            finishReason: "STOPPED",
            status: "cancelled",
            interactionId: _sum.id || done.interactionId,
            environmentId: _sum.environmentId || done.environmentId,
            pendingCalls: [],
            images: []
          });
        }
      }
    }
    if (done && done.environmentId) known.environmentId = done.environmentId;
    if (done && done.interactionId) known.interactionId = done.interactionId;
    if (done && (done.status === "completed" || done.status === "incomplete") && done.interactionId) onState({ completedInteractionId: done.interactionId });
    if (done && done._abortedBackground) break;
    if (done && done.status === "requires_action" && Array.isArray(done.pendingCalls) && done.pendingCalls.length && leg < MAX_LEGS) {
      const results = [];
      let _stoppedByAsk = false;
      for (const call of done.pendingCalls) {
        try { callbacks.onActivity && callbacks.onActivity({ phase: "start", tool: "function", name: call.name, callId: call.id, args: call.arguments }); } catch (_) {}
        let result;
        try { result = await _executeCoworkTool(call.name, call.arguments || {}, toolCtx, call.id); }
        catch (e) {
          if (e && e._coworkStopped) { _stoppedByAsk = true; break; }
          result = { error: String((e && e.message) || e) };
        }
        try { callbacks.onActivity && callbacks.onActivity({ phase: "result", tool: "function", name: call.name, callId: call.id, output: (typeof result === "string" ? result : JSON.stringify(result)).slice(0, 2000) }); } catch (_) {}
        results.push({ name: call.name, callId: call.id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
      }
      if (_stoppedByAsk) {
        done = Object.assign({}, done, { _abortedBackground: true, status: "in_progress", pendingCalls: [] });
        break;
      }
      if (driveCtx) { try { await _driveCtxSave(driveCtx); } catch (_) {} }
      input = { mode: "function_results", functionResults: results };
      prevId = done.interactionId || known.interactionId;
      continue;
    }
    break;
  }
  if (done && done._abortedBackground && state._coworkStopRequestedFor === conv.id) {
    state._coworkStopRequestedFor = null;
    if (known.interactionId) {
      try { await _coworkCancelInteraction(known.interactionId); }
      catch (e) { console.warn("[cowork] cancel interaction failed:", e); }
    }
    onState({ runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null, interactionId: (conv.cowork && conv.cowork.completedInteractionId) || null, environmentId: known.environmentId || undefined });
    return { finishReason: "STOPPED", status: "cancelled", interactionId: known.interactionId || null, environmentId: known.environmentId || null, usage: (done && done.usage) || null, coworkFiles: [], groundingMetadata: null, modelId: group, _coworkStopped: true, _coworkAbortedBackground: false };
  }
  const allImages = (done && Array.isArray(done.images)) ? done.images : [];
  if (known.environmentId && allImages.length && done && !done._abortedBackground) {
    for (let i = 0; i < allImages.length && i < 8; i++) {
      const img = allImages[i];
      try {
        const bytes = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0));
        const ext = (img.mimeType || "").includes("jpeg") ? "jpg" : "png";
        const rel = "workspace/outputs/cowork-image-" + (i + 1) + "." + ext;
        await _coworkUploadFile(known.environmentId, rel, new Blob([bytes], { type: img.mimeType || "image/png" }), img.mimeType || "image/png");
        extraFiles.push({ path: rel, name: rel.split("/").pop(), sizeBytes: bytes.length, mimeType: img.mimeType || "image/png" });
      } catch (_) {}
    }
  }
  let coworkFiles = [];
  if (!known.environmentId && done && !done._abortedBackground && done.interactionId && (done.status === "completed" || done.status === "incomplete")) {
    try {
      const _sum = await _coworkGetInteraction(done.interactionId);
      if (_sum && _sum.environmentId) { known.environmentId = _sum.environmentId; onState({ environmentId: _sum.environmentId }); }
    } catch (_) {}
  }
  if (known.environmentId && done && !done._abortedBackground && (done.status === "completed" || done.status === "incomplete")) {
    try { coworkFiles = await _coworkFinalizeFiles({ conv: conv, envId: known.environmentId, before: before, extraFiles: extraFiles, driveCtx: driveCtx, chatFolderId: chatId }); }
    catch (e) { console.warn("[cowork] finalize files failed:", e); }
  }
  if (driveCtx) { try { await _driveCtxSave(driveCtx); } catch (_) {} }
  const wasAborted = !!(done && done._abortedBackground);
  const _completedOk = !!done && !!done.interactionId && (done.status === "completed" || done.status === "incomplete");
  const _prevCompletedId = (conv.cowork && conv.cowork.completedInteractionId) || null;
  if (!wasAborted) {
    const _cleanPatch = {
      runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null,
      interactionId: _completedOk ? done.interactionId : _prevCompletedId,
      environmentId: known.environmentId || undefined
    };
    if (_completedOk) _cleanPatch.completedInteractionId = done.interactionId;
    onState(_cleanPatch);
  } else onState({ interactionId: known.interactionId || undefined, environmentId: known.environmentId || undefined });
  return {
    finishReason: done && done.finishReason === "REQUIRES_ACTION" ? "STOP" : ((done && done.finishReason) || "STOP"),
    status: (done && done.status) || null,
    interactionId: known.interactionId || null,
    environmentId: known.environmentId || null,
    usage: (done && done.usage) || null,
    coworkFiles: coworkFiles,
    groundingMetadata: null,
    modelId: (done && done.modelGroup) || group,
    _coworkAbortedBackground: wasAborted,
    _coworkStopped: !!(done && done.status === "cancelled"),
  };
}
function _coworkParseSheetContent(content) {
  const raw = String(content || "").trim();
  if (!raw) return { rows: [] };
  if (raw.startsWith("{")) {
    try { const j = JSON.parse(raw); if (j && typeof j === "object") return j; } catch (_) {}
  }
  const isSep = (l) => /^\s*\|?\s*:?-{2,}\s*(\|\s*:?-{2,}\s*)*\|?\s*$/.test(l);
  const rows = raw.split(/\r?\n/).filter((l) => l.trim() !== "" && !isSep(l)).map((l) => {
    if (l.includes("|")) {
      let s = l.trim();
      if (s.startsWith("|")) s = s.slice(1);
      if (s.endsWith("|")) s = s.slice(0, -1);
      return s.split("|").map((c) => c.trim());
    }
    return l.split(",").map((c) => c.trim().replace(/^"(.*)"$/, "$1").replace(/""/g, '"'));
  });
  return { rows: rows };
}
async function _executeCoworkTool(name, args, ctx, callId) {
  args = args || {};
  const conv = ctx.conv;
  const ensureDrive = async () => {
    if (!ctx.driveCtx) { ctx.driveCtx = await _driveOpenCtx(); ctx.chatFolderId = await _driveCtxEnsureChatFolder(ctx.driveCtx, conv); }
    if (!ctx.chatFolderId) ctx.chatFolderId = await _driveCtxEnsureChatFolder(ctx.driveCtx, conv);
    return ctx.driveCtx;
  };
  try {
    if (name === "emerald_drive_list") {
      const dctx = await ensureDrive();
      const entries = await _driveCtxList(dctx, ctx.chatFolderId, String(args.path || ""));
      return { path: String(args.path || ""), entries: entries };
    }
    if (name === "emerald_drive_read") {
      const dctx = await ensureDrive();
      const rel = String(args.path || "");
      const txt = await _driveCtxReadText(dctx, ctx.chatFolderId, rel);
      if (txt == null) return { error: "not-found", path: rel };
      return { path: rel, content: txt.slice(0, 100000), truncated: txt.length > 100000 };
    }
    if (name === "emerald_drive_write") {
      const dctx = await ensureDrive();
      const rel = String(args.path || "");
      const content = String(args.content || "");
      if (content.length > 1000000) return { error: "content too large (max ~1MB)" };
      await _driveCtxWriteText(dctx, ctx.chatFolderId, rel, content);
      await _driveCtxSave(dctx);
      return { path: rel, sizeBytes: new TextEncoder().encode(content).length };
    }
    if (name === "emerald_suite_read") {
      const app = String(args.app || "").toLowerCase();
      const id = String(args.id || "");
      if (app === "notes") {
        const arr = await _esStoreGet("emeraldcore.storage.suite.notes") || [];
        const note = (Array.isArray(arr) ? arr : []).find((n) => n.id === id);
        if (!note) return { error: "not-found" };
        return { app: app, id: id, title: note.title || "", content: _esPlainText(note.content || "").slice(0, 20000) };
      }
      if (app === "docs") {
        const doc = await _esStoreGet("emeraldcore.storage.suite.docs." + id);
        if (!doc) return { error: "not-found" };
        return { app: app, id: id, title: doc.title || "", content: _esPlainText(doc.content || "").slice(0, 20000) };
      }
      if (app === "slides") {
        const shell = await _esStoreGet("emeraldcore.storage.suite.slides." + id);
        if (!shell) return { error: "not-found" };
        const slideTexts = (Array.isArray(shell.slides) ? shell.slides : []).map((s, i) => {
          const texts = ((s && s.elements) || []).map((el) => (el && (el.text || el.content)) || "").filter(Boolean);
          return "Slide " + (i + 1) + ": " + texts.join(" | ").slice(0, 1500);
        });
        return { app: app, id: id, title: shell.title || "", slideCount: Array.isArray(shell.slides) ? shell.slides.length : 0, content: slideTexts.join("\n\n").slice(0, 20000) };
      }
      if (app === "sheets") {
        const wb = await _esStoreGet("emerald.sheets.workbook." + id);
        if (!wb) return { error: "not-found" };
        return { app: app, id: id, title: (wb.data && wb.data.title) || "" };
      }
      return { error: "unknown app" };
    }
    if (name === "emerald_suite_create") {
      const app = String(args.app || "").toLowerCase();
      const title = String(args.title || "");
      const content = String(args.content || "");
      if (app === "notes") { const id = await _esImportNotes({ title: title, content: content }); return { app: app, id: id, title: title }; }
      if (app === "docs") { const id = await _esImportDoc({ title: title, content: content }); return { app: app, id: id, title: title }; }
      if (app === "slides") { const id = await _esImportSlides({ title: title, content: content }); return { app: app, id: id, title: title }; }
      if (app === "sheets") {
        const parsed = _coworkParseSheetContent(content);
        const id = await _esImportSheets(Object.assign({}, parsed, { title: title }));
        return { app: app, id: id, title: title };
      }
      return { error: "suite_create supports notes, docs, slides and sheets" };
    }
    if (name === "emerald_suite_edit") {
      const app = String(args.app || "").toLowerCase();
      const id = String(args.id || "");
      const content = String(args.content || "");
      if (app === "notes") {
        const key = "emeraldcore.storage.suite.notes";
        const arr = await _esStoreGet(key) || [];
        const list = Array.isArray(arr) ? arr : [];
        const note = list.find((n) => n.id === id);
        if (!note) return { error: "not-found" };
        if (args.title) note.title = _esPlainText(String(args.title));
        note.content = _esNormaliseAiRichText(_esHtml(content)) || "";
        note.modifiedAt = new Date().toISOString();
        await _esStoreSet(key, list);
        return { app: app, id: id, title: note.title };
      }
      if (app === "docs") {
        const now = Date.now();
        const idx = await _esStoreGet("emeraldcore.storage.suite.docs") || [];
        const list = Array.isArray(idx) ? idx : [];
        const meta = list.find((m) => m.id === id);
        if (!meta) return { error: "not-found" };
        const prev = await _esStoreGet("emeraldcore.storage.suite.docs." + id) || {};
        const title = args.title ? _esPlainText(String(args.title)) : (meta.title || prev.title || "Untitled Document");
        meta.title = title; meta.updatedAt = now; meta.wordCount = _esWordCount(content);
        await _esStoreSet("emeraldcore.storage.suite.docs", list);
        await _esStoreSet("emeraldcore.storage.suite.docs." + id, {
          id: id, title: title, content: _esNormaliseAiRichText(_esHtml(content)) || "<p><br></p>", savedAt: now,
          theme: prev.theme === "dark" ? "dark" : "light", header: prev.header || "", footer: prev.footer || "",
          watermark: prev.watermark || "", footnotes: Array.isArray(prev.footnotes) ? prev.footnotes : [],
          endnotes: Array.isArray(prev.endnotes) ? prev.endnotes : [], comments: Array.isArray(prev.comments) ? prev.comments : [],
        });
        return { app: app, id: id, title: title };
      }
      if (app === "slides") {
        const now = Date.now();
        const idx = await _esStoreGet("emeraldcore.storage.suite.slides") || [];
        const list = Array.isArray(idx) ? idx : [];
        const meta = list.find((m) => m.id === id);
        if (!meta) return { error: "not-found" };
        const prev = await _esStoreGet("emeraldcore.storage.suite.slides." + id) || {};
        const title = args.title ? _esPlainText(String(args.title)) : (meta.title || prev.title || "Untitled Presentation");
        await _esLoadIconDb();
        const slides = _esSplitSlides({ title: title, content: content }).map((s, i) => _esBuildSlide(s, { title: title, content: content }, i));
        meta.title = title; meta.updatedAt = now; meta.slideCount = slides.length;
        await _esStoreSet("emeraldcore.storage.suite.slides", list);
        await _esStoreSet("emeraldcore.storage.suite.slides." + id, { id: id, title: title, createdAt: prev.createdAt || now, updatedAt: now, slides: slides });
        return { app: app, id: id, title: title, slideCount: slides.length };
      }
      if (app === "sheets") {
        const now = Date.now();
        const prev = await _efSheetsGet(id);
        const prevData = (prev && prev.data) || null;
        if (!prev || !prevData) return { error: "not-found" };
        const parsed = _coworkParseSheetContent(content);
        const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
        const prevSheets = Array.isArray(prevData.sheets) ? prevData.sheets : [];
        const rebuilt = _esBuildSheetData(Object.assign({}, parsed, { rows: rows }), prevSheets[0] && prevSheets[0].id);
        if (prevSheets[0]) rebuilt.name = prevSheets[0].name;
        const sheets = prevSheets.length ? prevSheets.map((s, i) => (i === 0 ? rebuilt : s)) : [rebuilt];
        const title = args.title ? _esPlainText(String(args.title)) : (prevData.title || "Untitled Spreadsheet");
        const activeId = (prevData.activeSheetId && sheets.some((s) => s.id === prevData.activeSheetId)) ? prevData.activeSheetId : (sheets[0] && sheets[0].id);
        const wbData = {
          v: 1, id: id, title: title, createdAt: prevData.createdAt || now,
          sheets: sheets, activeSheetId: activeId,
          names: prevData.names && typeof prevData.names === "object" ? prevData.names : {},
          calcMode: prevData.calcMode === "manual" ? "manual" : "auto",
          view: (prevData.view && typeof prevData.view === "object")
            ? Object.assign({ zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false }, prevData.view)
            : { zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false },
        };
        await _esSheetsPut(id, { id: id, data: wbData, savedAt: now });
        return { app: app, id: id, title: title };
      }
      return { error: "suite_edit supports notes, docs, slides and sheets" };
    }
    if (name === "emerald_image_generate") {
      const prompt = String(args.prompt || "");
      if (!prompt.trim()) return { error: "prompt required" };
      const res = await fetch(IMAGE_WORKER_URL + "/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt, aspect_ratio: detectAspectRatio(prompt), output_format: "png" }) });
      if (!res.ok) return { error: "Image generation failed with HTTP " + res.status };
      const blob = await res.blob();
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const fileName = "generated-" + stamp + ".png";
      const rel = "workspace/outputs/" + fileName;
      let drivePath = null;
      try {
        const dctx = await ensureDrive();
        const rec = await _driveCtxWriteBlob(dctx, ctx.chatFolderId, "outputs/images/" + fileName, blob);
        drivePath = "outputs/images/" + fileName;
        if (rec) await _driveCtxSave(dctx);
      } catch (_) {}
      if (ctx.envId) {
        try { await _coworkUploadFile(ctx.envId, rel, blob, blob.type || "image/png"); } catch (_) {}
      }
      ctx.extraFiles.push({ path: rel, name: fileName, sizeBytes: blob.size, mimeType: blob.type || "image/png" });
      return { path: rel, drivePath: drivePath, mimeType: blob.type || "image/png", sizeBytes: blob.size };
    }
    if (name === "emerald_ask_user") {
      const data = _askNormalizeData(args);
      if (!data) return { error: "emerald_ask_user requires at least one question with label and at least two options (questions:[{label, options:[...]}])." };
      const card = _askCoworkGetOrCreateCard(conv, ctx.msgId, callId, data);
      if (card.submitted && card.answers && Object.keys(card.answers).length) return _askCoworkToolResult(data, card.answers);
      if (card.cancelled) return { cancelled: true, note: "The previous question card was cancelled by the user. Ask again only if the answer is still needed." };
      _askCoworkRenderInto(conv, card);
      const answers = await _askCoworkWaitForAnswer(conv, card, ctx);
      if (!answers) {
        _askCoworkCancelCard(conv, card);
        const err = new Error("User stopped before answering.");
        err._coworkStopped = true;
        throw err;
      }
      return _askCoworkToolResult(data, answers);
    }
    if (name === "emerald_memory_list") return { memories: loadMemories() };
    if (name === "emerald_memory_save") {
      const text = String(args.text || "").trim();
      if (!text) return { error: "text required" };
      addMemory(text);
      return { ok: true, total: loadMemories().length };
    }
    return { error: "Unknown tool: " + name };
  } catch (e) {
    if (e && e._coworkStopped) throw e;
    return { error: String((e && e.message) || e) };
  }
}
/* ---- Cowork background status / recovery ---- */
async function _coworkFinalizeRecovered(conv, summary, isFailed) {
  const beforeMap = new Map(Object.entries((conv.cowork && conv.cowork._beforePaths) || {}));
  const msgId = (conv.cowork && conv.cowork.runningMsgId) || genId();
  const envId = summary.environmentId || (conv.cowork && conv.cowork.environmentId);
  let files = [];
  let driveCtx = null;
  let chatId = conv.cowork && conv.cowork.driveFolderId;
  try { driveCtx = await _driveOpenCtx(); chatId = await _driveCtxEnsureChatFolder(driveCtx, conv); } catch (_) {}
  if (envId) {
    try { files = await _coworkFinalizeFiles({ conv: conv, envId: envId, before: beforeMap, extraFiles: [], driveCtx: driveCtx, chatFolderId: chatId }); } catch (_) {}
  }
  if (driveCtx) { try { await _driveCtxSave(driveCtx); } catch (_) {} }
  const _sumStatus = String((summary && summary.status) || "");
  const textOut = isFailed ? ("Cowork hit an error." + (summary.outputText ? "\n\n" + summary.outputText : "")) : (summary.outputText || (_sumStatus === "cancelled" ? "Stopped." : ""));
  const actSteps = (summary.steps || []).filter((s) => s.text || s.name).slice(-20);
  const codeExec = actSteps.length ? { language: "Cowork activity", code: actSteps.map((s) => (s.type || "") + (s.name ? ":" + s.name : "") + " " + (s.text || "")).join("\n").slice(0, 8000), outcome: "", output: "" } : undefined;
  const _recBuilt = [];
  const _recOpen = new Map();
  let _recLastCode = null;
  for (const s of (summary.steps || []).slice(-120)) {
    const type = String(s.type || "");
    const name = String(s.name || "");
    const callId = String(s.callId || s.call_id || s.id || "");
    const isThought = /thought/i.test(type);
    const isCodeCall = /code_execution/.test(type) && /call/.test(type);
    const isCodeResult = /code_execution/.test(type) && /result/.test(type);
    const isFnCall = /function_call/.test(type);
    const isFnResult = /function_result/.test(type);
    if (isCodeCall) {
      const entry = { kind: "code", title: "Running code", detail: String(s.code || s.text || "").slice(0, 4000), output: String(s.output || "").slice(0, 4000) };
      _recBuilt.push(entry);
      if (callId) _recOpen.set(callId, entry);
      _recLastCode = entry;
      continue;
    }
    if (isCodeResult) {
      let entry = (callId && _recOpen.get(callId)) || _recLastCode;
      if (entry) {
        entry.title = "Ran code";
        const out = String(s.output || s.text || "").slice(0, 4000);
        if (out) entry.output = out;
      } else {
        entry = { kind: "code", title: "Ran code", detail: String(s.code || "").slice(0, 4000), output: String(s.output || s.text || "").slice(0, 4000) };
        _recBuilt.push(entry);
      }
      continue;
    }
    if (isThought) {
      const detail = String(s.text || s.output || "").slice(0, 4000);
      if (detail) _recBuilt.push({ kind: "thought", title: "Thought process", detail: detail, output: "" });
      continue;
    }
    if (isFnCall) {
      const title = name ? name.replace(/^emerald_/, "").replace(/_/g, " ") : "Ran a tool";
      const entry = { kind: /write|edit|create|read|list|get|drive|suite|image/i.test(name) ? "file" : "task", title: title.charAt(0).toUpperCase() + title.slice(1), detail: String(s.text || s.code || "").slice(0, 4000), output: "" };
      _recBuilt.push(entry);
      if (callId) _recOpen.set(callId, entry);
      continue;
    }
    if (isFnResult) {
      const entry = callId ? _recOpen.get(callId) : null;
      const out = String(s.output || s.text || "").slice(0, 4000);
      if (entry) { if (out) entry.output = out; }
      else if (out) _recBuilt.push({ kind: "file", title: "Tool result", detail: "", output: out });
      continue;
    }
    const kind = /search/i.test(type) ? "search" : /code/i.test(type) ? "code" : /function|write|edit|read/i.test(type + " " + name) ? "file" : "task";
    const title = name ? name.replace(/^emerald_/, "").replace(/_/g, " ") : (kind === "code" ? "Ran code" : kind === "search" ? "Searching the web" : "Task");
    const detail = String(s.text || s.code || s.output || "").slice(0, 4000);
    if (detail || title) _recBuilt.push({ kind: kind, title: title, detail: detail, output: "" });
  }
  const _recEntries = _recBuilt.filter((e) => e.detail || e.output || e.title).slice(-40);
  const _recExisting = (conv.messages || []).find((m) => m.id === msgId);
  const _recElapsed = conv.cowork && conv.cowork.runningStartedAt
    ? (Date.now() - conv.cowork.runningStartedAt)
    : (_recExisting && _recExisting.coworkActivity && Number(_recExisting.coworkActivity.durationMs) || 0);
  const _recActivity = _recEntries.length ? { durationMs: _recElapsed, entries: _recEntries } : undefined;
  let msg = _recExisting;
  if (msg) {
    if (textOut) msg.text = textOut;
    if (summary.modelGroup) msg.modelId = _canonicalModelId(summary.modelGroup);
    msg.modelName = _safeModelLabel(msg.modelId || _coworkModelOf(conv) || "auto", msg.modelName || "");
    if (_recActivity) msg.coworkActivity = _recActivity;
    delete msg._partialStream;
    if (files.length) msg.coworkFiles = files;
    if (codeExec && !msg.codeExec) msg.codeExec = codeExec;
    if (isFailed) msg.isError = true;
    if (summary.usage) msg.coworkUsage = summary.usage;
  } else {
    const _msgModelId = _canonicalModelId(summary.modelGroup || _coworkModelOf(conv) || "auto");
    msg = { role: "assistant", text: textOut, id: msgId, modelId: _msgModelId, modelName: _safeModelLabel(_msgModelId, ""), coworkFiles: files.length ? files : undefined, codeExec: codeExec, coworkActivity: _recActivity, coworkUsage: summary.usage || undefined, isError: isFailed || undefined };
    conv.messages.push(msg);
  }
  const _recoveredAskCards = _askCoworkTakeCards(conv, msgId);
  if (_recoveredAskCards && _recoveredAskCards.length) msg.askCards = _recoveredAskCards;
  const _prevCompletedId = (conv.cowork && conv.cowork.completedInteractionId) || null;
  const _completedNow = !isFailed && (_sumStatus === "completed" || _sumStatus === "incomplete") && !!summary.id;
  const _finalPatch = {
    runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null,
    interactionId: _completedNow ? summary.id : _prevCompletedId,
    environmentId: envId || undefined
  };
  if (_completedNow) _finalPatch.completedInteractionId = summary.id;
  _coworkPatchConv(conv, _finalPatch);
  upsertConv(conv);
  if (state.convId === conv.id) {
    const working = document.querySelector(".cowork-still-working");
    if (working) working.remove();
    let el = null;
    try { el = document.querySelector('.message[data-msg-id="' + (window.CSS && CSS.escape ? CSS.escape(msgId) : msgId) + '"]'); } catch (_) {}
    if (el) {
      const _actEl = el.querySelector(".cowork-activity");
      if (_actEl) _coworkActivityFinish(_actEl);
      const t = el.querySelector(".message-text");
      if (t && textOut) t.innerHTML = isFailed ? '<span class="md-error">' + escapeHtml(textOut) + "</span>" : renderMarkdown(textOut);
      if (files.length) _appendCoworkFilesToBubble(el, conv.id, files);
      _coworkLinkifyWorkspaceFiles(el, conv.id);
      const acts = el.querySelector(".message-actions");
      if (acts) acts.remove();
      const mb = el.querySelector(".message-body");
      if (mb) mb.appendChild(buildMessageActionsEl(msgId));
    } else {
      loadConversation(conv.id, { scrollToMsgId: msgId });
    }
  }
  try { updateLastMsgActions(); } catch (_) {}
  try { _syncInputBusyUi(); } catch (_) {}
  try { renderSidebar(); } catch (_) {}
}
async function _coworkResumeWithTools(conv, summary) {
  const resumeId0 = _coworkRunningId(conv);
  const resumeMsgId0 = conv && conv.cowork && conv.cowork.runningMsgId;
  const resumeMsgId = resumeMsgId0 || genId();
  const isStillCurrent = () => {
    if (resumeId0 && _coworkRunningId(conv) !== resumeId0) return false;
    if (resumeMsgId0 && conv && conv.cowork && conv.cowork.runningMsgId !== resumeMsgId0) return false;
    return true;
  };
  let driveCtx = null;
  let chatId = conv.cowork && conv.cowork.driveFolderId;
  try { driveCtx = await _driveOpenCtx(); chatId = await _driveCtxEnsureChatFolder(driveCtx, conv); } catch (_) {}
  let configTexts = {};
  if (driveCtx && chatId) { try { const c = await _driveSyncConfig(driveCtx, chatId); configTexts = { agentsMd: c.agentsMd, soulMd: c.soulMd, userMd: c.userMd }; } catch (_) {} }
  const envRef = { v: summary.environmentId || (conv.cowork && conv.cowork.environmentId) || null };
  const extraFiles = [];
  const toolCtx = { conv: conv, driveCtx: driveCtx, chatFolderId: chatId, extraFiles: extraFiles, msgId: resumeMsgId, isStale: () => !isStillCurrent() || !!(state._coworkStopRequestedFor === conv.id) || !getConv(conv.id), get envId() { return envRef.v; }, setEnvId: (v) => { envRef.v = v; } };
  let _resumeAskStopped = false;
  const runCalls = async (calls) => {
    const results = [];
    for (const call of calls) {
      let r;
      try { r = await _executeCoworkTool(call.name, call.arguments || {}, toolCtx, call.id); }
      catch (e) {
        if (e && e._coworkStopped) { _resumeAskStopped = true; return null; }
        r = { error: String((e && e.message) || e) };
      }
      results.push({ name: call.name, callId: call.id, result: { content: [{ type: "text", text: JSON.stringify(r) }] } });
    }
    if (driveCtx) { try { await _driveCtxSave(driveCtx); } catch (_) {} }
    return results;
  };
  let bubble = null;
  let textEl = null;
  const ensureResumeBubble = () => {
    if (bubble) return bubble;
    if (state.convId !== conv.id) return null;
    try {
      let el = null;
      try {
        const esc = (window.CSS && typeof CSS.escape === "function") ? CSS.escape(resumeMsgId) : String(resumeMsgId).replace(/["\\]/g, "\\$&");
        el = document.querySelector('.message[data-msg-id="' + esc + '"]');
      } catch (_) {}
      bubble = el || appendAIMessageDOM("", resumeMsgId, true);
      textEl = bubble.querySelector(".message-text");
      const w = document.querySelector(".cowork-still-working");
      if (w) w.remove();
    } catch (_) { return null; }
    return bubble;
  };
  if (state.convId === conv.id) {
    if (ensureResumeBubble() && textEl && !textEl.innerHTML.trim()) textEl.innerHTML = '<span class="stream-cursor" aria-hidden="true"></span>';
    const _resumeConvEl = bubble;
    if (_resumeConvEl) {
      try {
        for (const card of _askCoworkCardsOf(conv)) {
          if (!card || (card.msgId && card.msgId !== resumeMsgId)) continue;
          if (!card.msgId) card.msgId = resumeMsgId;
          if (_askFindCardEl(_resumeConvEl.querySelector(".message-body") || _resumeConvEl, card.id)) continue;
          _askCoworkRenderInto(conv, card);
        }
      } catch (_) {}
    }
  }
  const act = _coworkNewActivityState(conv.cowork && conv.cowork.runningStartedAt ? Math.max(0, Date.now() - conv.cowork.runningStartedAt) : 0);
  const recordResumeActivity = (fn) => {
    if (!isStillCurrent()) return;
    if (state.convId !== conv.id) return;
    const host = ensureResumeBubble();
    if (!host) return;
    fn(act, host);
    scrollToBottom();
  };
  let fullText = "";
  const callbacks = {
    onText: (chunk) => {
      fullText += chunk;
      if (!isStillCurrent() || state.convId !== conv.id) return;
      if (!ensureResumeBubble()) return;
      if (textEl) textEl.innerHTML = renderMarkdown(fullText) + '<span class="stream-cursor" aria-hidden="true"></span>';
    },
    onActivity: (payload) => recordResumeActivity((s, host) => _coworkRecordActivity(s, host, payload)),
    onThinking: (chunk) => recordResumeActivity((s, host) => _coworkRecordThinking(s, host, chunk)),
    onSearchStatus: (chunk) => recordResumeActivity((s, host) => _coworkRecordSearch(s, host, chunk)),
    onState: (p) => { if (!isStillCurrent()) return; try { _coworkPatchConv(conv, p); } catch (_) {} },
  };
  const firstResults = await runCalls(summary.pendingCalls || []);
  if (_resumeAskStopped || !firstResults) return;
  let input = { mode: "function_results", functionResults: firstResults };
  let prev = summary.id;
  let done = null;
  for (let leg = 0; leg < 8; leg++) {
    if (!isStillCurrent()) return;
    done = await _coworkPostTurn({ input: input, previousInteractionId: prev, environmentId: envRef.v, model: _coworkModelOf(conv) || "auto", configTexts: configTexts, callbacks: callbacks });
    if (!isStillCurrent()) return;
    if (done && done.environmentId) envRef.v = done.environmentId;
    if (done && done.status === "requires_action" && Array.isArray(done.pendingCalls) && done.pendingCalls.length) {
      const nextResults = await runCalls(done.pendingCalls);
      if (_resumeAskStopped || !nextResults) return;
      input = { mode: "function_results", functionResults: nextResults };
      prev = done.interactionId;
      continue;
    }
    break;
  }
  const postId = (done && done.interactionId) || prev;
  let finalSummary = null;
  const _doneSt = done && done.status ? String(done.status) : "";
  if (!done || done._abortedBackground || !_doneSt || _doneSt === "in_progress") {
    try { finalSummary = await _coworkAwaitInteraction(postId, { timeoutMs: 300000, shouldStop: () => !isStillCurrent() }); }
    catch (e) {
      if (!isStillCurrent()) return;
      if (e && e._code === "cowork_env_expired") throw e;
      try { await _coworkCancelInteraction(postId).catch(() => {}); } catch (_) {}
      finalSummary = { id: postId, status: "failed", outputText: "Cowork took too long and was stopped. Send your message again to try again." };
    }
  } else {
    finalSummary = await _coworkGetInteraction(postId);
  }
  if (!isStillCurrent()) return;
  if (finalSummary && finalSummary.status === "requires_action" && finalSummary.pendingCalls && finalSummary.pendingCalls.length) {
    await _coworkResumeWithTools(conv, finalSummary);
    return;
  }
  if (!finalSummary.outputText && fullText) finalSummary.outputText = fullText;
  await _coworkFinalizeRecovered(conv, finalSummary, finalSummary.status === "failed" || finalSummary.status === "error");
}
function _coworkTryResumeStream(conv) {
  if (_coworkResuming.has(conv.id)) return;
  const resumeRunningId = _coworkRunningId(conv);
  if (!resumeRunningId) return;
  const runningMsgId = conv.cowork && conv.cowork.runningMsgId;
  const existing = (conv.messages || []).find((m) => m.id === runningMsgId);
  const existingText = existing && existing.text ? String(existing.text) : "";
  const isCurrentRun = () => _coworkRunningId(conv) === resumeRunningId && (!runningMsgId || (conv.cowork && conv.cowork.runningMsgId) === runningMsgId);
  _coworkResuming.add(conv.id);
  (async () => {
    try {
      const res = await fetch(CHAT_WORKER_URL + "/cowork/interactions/" + encodeURIComponent(resumeRunningId) + "?stream=true");
      if (!res.ok) throw await _coworkJsonError(res);
      if (!isCurrentRun()) return;
      let bubble = null;
      let textEl = null;
      let resumed = "";
      let swapped = !existingText;
      let fullText = existingText;
      const ensureBubble = () => {
        if (bubble) return bubble;
        if (state.convId !== conv.id) return null;
        let el = null;
        try { el = document.querySelector('.message[data-msg-id="' + (window.CSS && CSS.escape ? CSS.escape(runningMsgId || "") : (runningMsgId || "")) + '"]'); } catch (_) {}
        if (el) bubble = el;
        else {
          try { bubble = appendAIMessageDOM("", runningMsgId || genId(), true); } catch (_) { return null; }
        }
        textEl = bubble.querySelector(".message-text");
        const w = document.querySelector(".cowork-still-working");
        if (w) w.remove();
        try { _hideTypingIndicator(); } catch (_) {}
        if (textEl && !textEl.innerHTML.trim()) textEl.innerHTML = existingText ? renderMarkdown(existingText) + '<span class="stream-cursor" aria-hidden="true"></span>' : '<span class="stream-cursor" aria-hidden="true"></span>';
        return bubble;
      };
      if (state.convId === conv.id) ensureBubble();
      const existingAct = existing && existing.coworkActivity && Array.isArray(existing.coworkActivity.entries) ? existing.coworkActivity.entries : [];
      const elapsedBase = existing && existing.coworkActivity && typeof existing.coworkActivity.durationMs === "number"
        ? existing.coworkActivity.durationMs
        : (conv.cowork && conv.cowork.runningStartedAt ? Math.max(0, Date.now() - conv.cowork.runningStartedAt) : 0);
      let act = _coworkNewActivityState(elapsedBase);
      let activityReset = !existingAct.length;
      const resetResumeActivity = (host) => {
        if (activityReset) return;
        activityReset = true;
        const old = host && host.querySelector ? host.querySelector(".cowork-activity") : null;
        if (old) {
          try {
            if (old._coworkTimer) clearInterval(old._coworkTimer);
            old.remove();
          } catch (_) {}
        }
        act = _coworkNewActivityState(elapsedBase);
      };
      const recordResumeActivity = (fn) => {
        if (!isCurrentRun() || state.convId !== conv.id) return;
        const host = ensureBubble();
        if (!host) return;
        resetResumeActivity(host);
        fn(act, host);
        scrollToBottom();
      };
      const done = await _coworkConsumeSse(res, {
        onText: (chunk) => {
          resumed += chunk;
          if (!swapped) {
            if (existingText && resumed.length >= existingText.length) { swapped = true; fullText = resumed; }
            else return;
          } else {
            fullText = resumed;
          }
          if (!isCurrentRun() || state.convId !== conv.id) return;
          if (!ensureBubble()) return;
          if (textEl) textEl.innerHTML = renderMarkdown(fullText) + '<span class="stream-cursor" aria-hidden="true"></span>';
          scrollToBottom();
        },
        onActivity: (payload) => recordResumeActivity((s, host) => _coworkRecordActivity(s, host, payload)),
        onThinking: (chunk) => recordResumeActivity((s, host) => _coworkRecordThinking(s, host, chunk)),
        onSearchStatus: (chunk) => recordResumeActivity((s, host) => _coworkRecordSearch(s, host, chunk)),
        onState: (p) => { if (!isCurrentRun()) return; try { _coworkPatchConv(conv, p); } catch (_) {} },
      });
      if (!isCurrentRun()) return;
      const runningId = (done && done.interactionId) || resumeRunningId;
      const doneStatus = done && done.status ? String(done.status) : "";
      if (doneStatus === "requires_action") {
        const summary = await _coworkGetInteraction(runningId);
        if (!isCurrentRun()) return;
        await _coworkResumeWithTools(conv, summary);
        return;
      }
      let finalSummary = null;
      if (doneStatus === "completed" || doneStatus === "incomplete" || doneStatus === "failed" || doneStatus === "error" || doneStatus === "cancelled") {
        finalSummary = await _coworkGetInteraction(runningId).catch(() => ({ id: runningId, status: doneStatus, outputText: fullText }));
      } else if (runningId) {
        try {
          finalSummary = await _coworkAwaitInteraction(runningId, { timeoutMs: 300000, shouldStop: () => !isCurrentRun() });
        } catch (pe) {
          if (!isCurrentRun()) return;
          if (pe && pe._code === "cowork_env_expired") throw pe;
          try { await _coworkCancelInteraction(runningId).catch(() => {}); } catch (_) {}
          finalSummary = { id: runningId, status: "failed", outputText: "Cowork took too long and was stopped. Send your message again to try again." };
        }
      }
      if (!isCurrentRun()) return;
      if (finalSummary) {
        if (finalSummary.status === "requires_action") await _coworkResumeWithTools(conv, finalSummary);
        else {
          if (!finalSummary.outputText && fullText) finalSummary.outputText = fullText;
          await _coworkFinalizeRecovered(conv, finalSummary, finalSummary.status === "failed" || finalSummary.status === "error");
        }
      } else if (fullText && existing) {
        existing.text = fullText;
        existing._partialStream = true;
        conv.updatedAt = Date.now();
        upsertConv(conv);
      }
    } catch (e) {
      console.warn("[cowork] resume stream failed:", e);
      if (!isCurrentRun()) return;
      if (e && e._code === "cowork_env_expired") {
        try { await _coworkRecoverEnvironment(conv); } catch (_) {
          _coworkPatchConv(conv, { runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null });
        }
        const oldId = conv.cowork && conv.cowork.runningMsgId;
        const em = oldId ? (conv.messages || []).find((m) => m.id === oldId) : null;
        if (em) { delete em._partialStream; em.isError = true; em.text = "Cowork workspace expired — restored from Drive. Please send your message again."; upsertConv(conv); }
      }
    }
    finally { _coworkResuming.delete(conv.id); try { _syncInputBusyUi(); } catch (_) {} }
  })();
}
async function _coworkCheckRunning(conv) {
  if (!conv || !_coworkRunningId(conv)) return;
  if (_coworkCheckInFlight.has(conv.id)) return;
  if (state.isStreaming && state.streamConvId === conv.id) return;
  const checkedId = _coworkRunningId(conv);
  _coworkCheckInFlight.add(conv.id);
  try {
    const summary = await _coworkGetInteraction(checkedId);
    if (_coworkRunningId(conv) !== checkedId) return;
    if (summary.environmentId || summary.id) _coworkPatchConv(conv, { environmentId: summary.environmentId || undefined, interactionId: summary.id || undefined });
    const st = summary && summary.status ? String(summary.status) : "";
    if (st === "completed" || st === "incomplete") await _coworkFinalizeRecovered(conv, summary, false);
    else if (st === "failed" || st === "error") await _coworkFinalizeRecovered(conv, summary, true);
    else if (st === "cancelled") await _coworkFinalizeRecovered(conv, summary, false);
    else if (st === "requires_action" && summary.pendingCalls && summary.pendingCalls.length) await _coworkResumeWithTools(conv, summary);
    else { _coworkTryResumeStream(conv); }
  } catch (e) {
    console.warn("[cowork] status check failed:", e);
    if (_coworkRunningId(conv) !== checkedId) return;
    if (e && e._code === "cowork_env_expired") {
      const oldMsgId = conv.cowork && conv.cowork.runningMsgId;
      try { await _coworkRecoverEnvironment(conv); } catch (_) {
        _coworkPatchConv(conv, { runningInteractionId: null, runningMsgId: null, runningStartedAt: null, runningBeforePaths: null });
      }
      const em = oldMsgId ? (conv.messages || []).find((m) => m.id === oldMsgId) : null;
      if (em) { delete em._partialStream; em.isError = true; em.text = em.text || "Cowork workspace expired — restored from Drive. Please send your message again."; conv.updatedAt = Date.now(); upsertConv(conv); }
      if (state.convId === conv.id) {
        try { showToast(_aiSvgInfo + " Cowork workspace expired — restored from Drive."); } catch (_) {}
        try {
          const el = oldMsgId ? document.querySelector('.message[data-msg-id="' + (window.CSS && CSS.escape ? CSS.escape(oldMsgId) : oldMsgId) + '"]') : null;
          if (el) {
            const blk = el.querySelector(".cowork-activity");
            if (blk) _coworkActivityFinish(blk);
            const t = el.querySelector(".message-text");
            if (t) t.innerHTML = '<span class="md-error">' + escapeHtml(em && em.text || "Cowork workspace expired — restored from Drive. Please send your message again.") + "</span>";
          }
        } catch (_) {}
      }
    }
  }
  finally {
    _coworkCheckInFlight.delete(conv.id);
    try { _syncInputBusyUi(); } catch (_) {}
    try { renderSidebar(); } catch (_) {}
  }
}
function _coworkContinueFromMsg() { sendQuickPrompt("Continue the previous task from where you stopped."); }
/* ---- Cowork file chips / preview / workspace panel ---- */
function _coworkNormalizeSandboxPath(raw, convId) {
  let p = String(raw || "").trim();
  try { p = decodeURIComponent(p); } catch (_) {}
  p = p.split(/[?#]/)[0].replace(/[.,;:]+$/, "");
  p = p.replace(/^\.\//, "").replace(/^\/+/, "");
  const wi = p.indexOf("workspace/");
  if (wi >= 0) return p.slice(wi);
  if (!p.includes("/")) {
    try {
      const conv = convId ? getConv(convId) : null;
      const msgs = (conv && conv.messages) || [];
      for (let i = msgs.length - 1; i >= 0; i--) {
        const found = (msgs[i].coworkFiles || []).find((f) => (f.name || String(f.path || "").split("/").pop()) === p);
        if (found && found.path) return found.path;
      }
    } catch (_) {}
    return "workspace/" + p;
  }
  return "workspace/" + p;
}
async function _coworkInlineFileClick(ev, convId, rawPath) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  const conv = convId ? getConv(convId) : null;
  if (!conv) return;
  const rawStr = String(rawPath || "").trim();
  let p = _coworkNormalizeSandboxPath(rawStr, convId);
  let isDir = /\/$/.test(rawStr);
  const envId = conv.cowork && conv.cowork.environmentId;
  if (envId) {
    try {
      let list = null;
      try { list = await _coworkListFiles(envId, "workspace", true); }
      catch (e) {
        if (e && e._code === "cowork_env_expired") {
          const newEnv = await _coworkRecoverEnvironment(conv).catch(() => null);
          if (newEnv) list = await _coworkListFiles(newEnv, "workspace", true).catch(() => []);
        }
        if (!list) list = [];
      }
      let match = list.find((f) => f.path === p || f.path === p.replace(/\/+$/, ""));
      if (!match) {
        const base = p.replace(/\/+$/, "").split("/").pop();
        const byName = list.filter((f) => (f.name || String(f.path || "").split("/").pop()) === base);
        if (byName.length) {
          match = byName[0];
          p = match.path;
        }
      }
      if (match && match.type === "DIRECTORY") isDir = true;
    } catch (_) {}
  }
  _coworkDownloadPath(convId, p, isDir);
}
function _coworkLinkifyWorkspaceFiles(container, convId) {
  if (!container || !convId) return;
  container.querySelectorAll("a").forEach((a) => {
    if (a.dataset.coworkFileLinked === "1") return;
    const href = a.getAttribute("href") || "";
    if (/^(https?:|mailto:|tel:)/i.test(href)) return;
    let raw = href;
    if (!raw || raw === "#") {
      const dataPath = a.getAttribute("data-cowork-path") || "";
      if (dataPath) raw = dataPath;
      else {
        const t = (a.textContent || "").trim();
        if (t && /\.[a-z0-9]{1,10}$/i.test(t) && !/^https?:\/\//i.test(t)) raw = t;
        else return;
      }
    }
    const explicitWorkspace = /^(?:file:|sandbox:)/i.test(raw) || /(?:^|\/)workspace\//i.test(raw) || !!a.getAttribute("data-cowork-path");
    const p = _coworkNormalizeSandboxPath(raw, convId);
    if (!p || p === "workspace/" || p === "workspace") return;
    if (!explicitWorkspace && !/\.[a-z0-9]{1,10}$/i.test(p)) return;
    a.setAttribute("href", "#");
    a.setAttribute("data-cowork-path", p);
    a.classList.add("cowork-inline-file");
    a.dataset.coworkFileLinked = "1";
    a.title = "Download " + p;
    a.addEventListener("click", (ev) => _coworkInlineFileClick(ev, convId, p));
  });
  if (typeof document === "undefined" || typeof document.createTreeWalker !== "function" || typeof NodeFilter === "undefined") return;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (!n.nodeValue || !n.nodeValue.includes("workspace/")) return NodeFilter.FILTER_REJECT;
      const parent = n.parentElement;
      if (!parent || parent.closest("a, code, pre, script, style")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const re = /(workspace\/[^\s)\]>]+)/g;
  for (const node of nodes) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    if (!re.test(text)) continue;
    re.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      const full = m[1].replace(/[.,;:]+$/, "");
      if (!full || full === "workspace/") continue;
      const start = m.index;
      const end = start + full.length;
      if (start > last) frag.appendChild(document.createTextNode(text.slice(last, start)));
      const a = document.createElement("a");
      a.href = "#";
      a.className = "cowork-inline-file";
      a.textContent = full;
      a.title = "Download " + full;
      a.addEventListener("click", (ev) => _coworkInlineFileClick(ev, convId, full));
      frag.appendChild(a);
      last = end;
      re.lastIndex = end;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    if (node.parentNode) node.parentNode.replaceChild(frag, node);
  }
}
function _coworkActivityDurationLabel(ms, done) {
  const raw = Math.max(0, Number(ms) || 0);
  if (done && raw <= 0) return "Worked for a moment";
  const s = Math.max(1, Math.round(raw / 1000));
  const elapsed = s < 60 ? s + "s" : Math.floor(s / 60) + "m " + String(s % 60).padStart(2, "0") + "s";
  return (done ? "Worked for " : "Working for ") + elapsed;
}
function _coworkActivityMakeEl(block, entry) {
  const body = block ? block.querySelector(".cowork-activity-body") : null;
  if (!body || entry.el) return entry;
  const el = document.createElement("div");
  el.className = "cowork-activity-entry is-" + entry.kind;
  el.innerHTML = '<span class="cowork-activity-dot"></span><div class="cowork-activity-entry-main"><div class="cowork-activity-entry-title"></div>' + (entry.kind === "thought" ? '<div class="cowork-activity-thought cowork-activity-detail" style="display:none"></div>' : '<pre class="cowork-activity-detail" style="display:none"></pre>') + '<pre class="cowork-activity-output" style="display:none"></pre></div>';
  el.querySelector(".cowork-activity-entry-title").textContent = entry.title;
  body.appendChild(el);
  entry.el = el;
  if (entry.detail) _coworkActivitySetDetail(entry, "detail", entry.detail);
  if (entry.output) _coworkActivitySetDetail(entry, "output", entry.output);
  return entry;
}
function _coworkActivityEntry(block, entries, byKey, key, kind, title) {
  if (byKey.has(key)) {
    const existing = byKey.get(key);
    if (block && !existing.el) _coworkActivityMakeEl(block, existing);
    return existing;
  }
  const entry = { key: key, kind: kind, title: title, detail: "", output: "" };
  entries.push(entry);
  byKey.set(key, entry);
  if (block) {
    _coworkActivityMakeEl(block, entry);
    if (!block.dataset.userToggled) block.classList.add("is-expanded");
  }
  return entry;
}
function _coworkActivitySetDetail(entry, which, text) {
  if (!entry) return;
  entry[which] = String(text || "");
  if (!entry.el) return;
  const pre = entry.el.querySelector(which === "detail" ? ".cowork-activity-detail" : ".cowork-activity-output");
  if (!pre) return;
  pre.style.display = entry[which] ? "" : "none";
  if (which === "detail" && entry.kind === "thought") {
    try {
      pre.innerHTML = (typeof renderMarkdown === "function") ? renderMarkdown(entry[which]) : "";
      if (!pre.innerHTML) pre.textContent = entry[which];
    } catch (_) { pre.textContent = entry[which]; }
    return;
  }
  if (which === "detail" && entry.kind === "code") {
    try {
      if (typeof _codeExecHighlight === "function") { pre.innerHTML = _codeExecHighlight(entry[which]); return; }
    } catch (_) {}
  }
  pre.textContent = entry[which];
}
function _coworkNewActivityState(elapsedBase) {
  return { block: null, entries: [], byKey: new Map(), thoughtEntry: null, thoughtSeq: 0, searchEntry: null, elapsedBase: Math.max(0, Number(elapsedBase) || 0) };
}
function _coworkEnsureActivityBlock(st, host) {
  if (!st) return null;
  if (st.block && st.block.isConnected !== false) return st.block;
  if (!host) return st.block;
  const block = createCoworkActivityBlock(host);
  if (block) {
    st.block = block;
    if (st.elapsedBase) _coworkActivityStartLiveTimer(block, st.elapsedBase);
  }
  return st.block;
}
function _coworkRecordActivity(st, host, payload) {
  if (!st || !payload) return null;
  st.thoughtEntry = null;
  const block = _coworkEnsureActivityBlock(st, host);
  if (payload.tool === "google_search" || /search/i.test(payload.stepType || "")) {
    const e = _coworkActivityEntry(block, st.entries, st.byKey, "search-" + st.entries.length, "search", "Searching the web");
    st.searchEntry = e;
    const _q = payload.query || payload.output || "";
    if (_q) _coworkActivitySetDetail(e, "detail", String(_q).slice(0, 2000));
    return e;
  }
  const name = String(payload.name || payload.tool || "");
  let kind = "task";
  let title = "Working";
  if (payload.tool === "code_execution") { kind = "code"; title = payload.phase === "result" ? "Ran code" : "Running code"; }
  else if (/suite_create/.test(name)) { kind = "file"; title = "Created a Suite file"; }
  else if (/suite_edit/.test(name)) { kind = "file"; title = "Edited a Suite file"; }
  else if (/drive_write/.test(name)) { kind = "file"; title = "Wrote to Drive"; }
  else if (/image_generate/.test(name)) { kind = "file"; title = "Generated an image"; }
  else if (/write|create/.test(name)) { kind = "file"; title = "Wrote a file"; }
  else if (/edit/.test(name)) { kind = "file"; title = "Edited a file"; }
  else if (/read|list|get/.test(name)) { kind = "file"; title = "Read files"; }
  else if (/ask_user/.test(name)) { kind = "task"; title = payload.phase === "result" ? "Got your answers" : "Asking for preferences"; }
  else if (payload.tool === "function") { title = name ? ("Ran " + name.replace(/^emerald_/, "").replace(/_/g, " ")) : "Ran a tool"; }
  else if (payload.stepType) { title = String(payload.stepType).replace(/_/g, " "); }
  title = title.charAt(0).toUpperCase() + title.slice(1);
  const isResult = payload.phase === "result";
  let key = payload.callId ? String(payload.callId) : "";
  if (!key && isResult) {
    for (let i = st.entries.length - 1; i >= 0; i--) {
      const c = st.entries[i];
      if (!c || c._closed) continue;
      if (payload.tool === "code_execution" && c.kind === "code" && (c._tool || "code_execution") === "code_execution") { key = c.key; break; }
      if (payload.tool === "function" && c._tool === "function" && (!payload.name || c._name === String(payload.name))) { key = c.key; break; }
    }
  }
  if (!key) key = (payload.stepType || payload.tool || "task") + "-" + st.entries.length;
  const entry = _coworkActivityEntry(block, st.entries, st.byKey, key, kind, title);
  entry._tool = payload.tool || entry._tool || "";
  entry._name = payload.name || entry._name || "";
  if (isResult) entry._closed = true;
  let summary = "";
  const argsObj = payload.args && typeof payload.args === "object" ? payload.args : null;
  if (argsObj) {
    if (/ask_user/.test(name)) {
      summary = String(argsObj.title || (Array.isArray(argsObj.questions) ? argsObj.questions.map((q) => q && q.label).filter(Boolean).join(", ") : "")).slice(0, 300);
    } else {
      const pth = argsObj.path || argsObj.DirectoryPath || argsObj.directoryPath || argsObj.TargetFile || argsObj.file || argsObj.filePath || argsObj.target || "";
      const cmd = argsObj.command || argsObj.code || argsObj.script || "";
      if (pth) summary += String(pth);
      if (cmd) summary += (summary ? "\n" : "") + String(cmd).split("\n")[0].slice(0, 160);
      if (!summary) {
        const _pairs = Object.entries(argsObj).filter(([, v]) => v != null && v !== "").slice(0, 3).map(([k, v]) => k + ": " + String(typeof v === "object" ? JSON.stringify(v) : v).slice(0, 120));
        summary = _pairs.join("\n").slice(0, 300);
      }
    }
  } else if (payload.code) {
    summary = String(payload.code).split("\n")[0].slice(0, 200);
  }
  if (isResult) {
    if (payload.tool === "code_execution") {
      entry.title = "Ran code";
      const tEl = entry.el && entry.el.querySelector(".cowork-activity-entry-title");
      if (tEl) tEl.textContent = "Ran code";
    } else if (/ask_user/.test(name)) {
      entry.title = "Got your answers";
      const tEl = entry.el && entry.el.querySelector(".cowork-activity-entry-title");
      if (tEl) tEl.textContent = entry.title;
      const out = payload.output != null ? String(payload.output) : "";
      if (out) _coworkActivitySetDetail(entry, "output", out.slice(0, 600));
    }
    if (payload.output) _coworkActivitySetDetail(entry, "output", String(payload.output).slice(0, 4000));
    if (payload.code != null && payload.code !== "") _coworkActivitySetDetail(entry, "detail", String(payload.code).slice(0, 4000));
    else if (summary && !entry.detail) _coworkActivitySetDetail(entry, "detail", summary);
  } else {
    if (payload.code != null && payload.code !== "") _coworkActivitySetDetail(entry, "detail", String(payload.code).slice(0, 4000));
    else if (summary && summary !== "{}" && !entry.detail) _coworkActivitySetDetail(entry, "detail", summary);
    if (payload.output) _coworkActivitySetDetail(entry, "output", String(payload.output).slice(0, 4000));
  }
  return entry;
}
function _coworkRecordThinking(st, host, chunk) {
  if (!st || !chunk) return null;
  const block = _coworkEnsureActivityBlock(st, host);
  if (!st.thoughtEntry) {
    st.thoughtSeq = (Number(st.thoughtSeq) || 0) + 1;
    st.thoughtEntry = _coworkActivityEntry(block, st.entries, st.byKey, "thought-" + st.thoughtSeq, "thought", "Thought process");
  }
  _coworkActivitySetDetail(st.thoughtEntry, "detail", String(st.thoughtEntry.detail || "") + chunk);
  return st.thoughtEntry;
}
function _coworkRecordSearch(st, host, chunk) {
  if (!st) return null;
  st.thoughtEntry = null;
  const block = _coworkEnsureActivityBlock(st, host);
  const last = st.entries[st.entries.length - 1];
  if (!st.searchEntry || st.searchEntry !== last) {
    st.searchEntry = _coworkActivityEntry(block, st.entries, st.byKey, "search-" + st.entries.length, "search", "Searching the web");
  }
  _coworkActivitySetDetail(st.searchEntry, "detail", String(chunk || ""));
  return st.searchEntry;
}
function _coworkActivitySnapshot(st, startedAt, live) {
  const entries = ((st && st.entries) || []).map((e) => ({ kind: e.kind, title: e.title, detail: String(e.detail || "").slice(0, 4000), output: String(e.output || "").slice(0, 4000) })).filter((e) => e.detail || e.output || e.title).slice(0, 40);
  if (!entries.length) return undefined;
  const ds = st && st.block && st.block.dataset ? st.block.dataset : null;
  const fixedMs = ds && ds.state === "done" ? Number(ds.durationMs || 0) : 0;
  const blockStart = ds && Number(ds.startedAt || 0);
  const base = blockStart || startedAt;
  const durationMs = fixedMs || (base ? Math.max(0, Date.now() - base) : 0);
  const snap = { durationMs, entries: entries };
  if (live) snap.live = true;
  return snap;
}
function _coworkActivityHeadHTML(labelText) {
  return '<div class="cowork-activity-head" role="button" tabindex="0" aria-expanded="true"><span class="cowork-activity-label">' + labelText + '</span><svg class="cowork-activity-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg></div>';
}
function _coworkActivityToggle(block, head) {
  block.dataset.userToggled = "1";
  const expanded = block.classList.toggle("is-expanded");
  if (head) head.setAttribute("aria-expanded", expanded ? "true" : "false");
}
function _coworkActivityWireToggle(block) {
  const head = block && block.querySelector(".cowork-activity-head");
  if (!head) return;
  head.addEventListener("click", () => _coworkActivityToggle(block, head));
  head.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); _coworkActivityToggle(block, head); }
  });
}
function _coworkActivityStartLiveTimer(block, elapsedBase) {
  if (!block) return;
  const label = block.querySelector(".cowork-activity-label");
  const startedAt = Date.now() - Math.max(0, Number(elapsedBase) || 0);
  block.dataset.startedAt = String(startedAt);
  if (label) label.textContent = _coworkActivityDurationLabel(Date.now() - startedAt, false);
  if (block._coworkTimer) clearInterval(block._coworkTimer);
  block._coworkTimer = setInterval(() => {
    if (block.dataset.state === "done") { clearInterval(block._coworkTimer); return; }
    if (label) label.textContent = _coworkActivityDurationLabel(Date.now() - startedAt, false);
  }, 500);
}
function createCoworkActivityBlock(aiDiv) {
  if (!aiDiv) return null;
  const existing = aiDiv.querySelector(".cowork-activity");
  if (existing) return existing;
  const tmp = document.createElement("div");
  tmp.innerHTML = '<div class="cowork-activity is-expanded" data-state="working">' + _coworkActivityHeadHTML("Working for 1s") + '<div class="cowork-activity-body"></div></div>';
  const block = tmp.firstElementChild;
  const sender = aiDiv.querySelector(".message-sender");
  if (!sender) return null;
  sender.insertAdjacentElement("afterend", block);
  _coworkActivityWireToggle(block);
  _coworkActivityStartLiveTimer(block, 0);
  return block;
}
function _coworkActivityFinish(block) {
  if (!block) return 0;
  if (block.dataset.state === "done" && block.dataset.durationMs) return Number(block.dataset.durationMs) || 0;
  block.dataset.state = "done";
  block.classList.add("is-done");
  if (block._coworkTimer) { clearInterval(block._coworkTimer); block._coworkTimer = null; }
  const dur = block.dataset.startedAt ? Math.max(0, Date.now() - Number(block.dataset.startedAt)) : 0;
  block.dataset.durationMs = String(dur);
  const label = block.querySelector(".cowork-activity-label");
  if (label) label.textContent = _coworkActivityDurationLabel(dur, true);
  const head = block.querySelector(".cowork-activity-head");
  if (!block.dataset.userToggled) {
    block.classList.remove("is-expanded");
    if (head) head.setAttribute("aria-expanded", "false");
  }
  return dur;
}
function _coworkHumanizeActivityDetail(text) {
  const raw = String(text || "").trim();
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        const lines = Object.entries(obj).slice(0, 6).map(([k, v]) => k + ": " + String(typeof v === "object" ? JSON.stringify(v) : v).slice(0, 200));
        if (lines.length) return lines.join("\n");
      }
    } catch (_) {}
  }
  return String(text || "");
}
function renderStoredCoworkActivity(div, data) {
  if (!div || !data || !Array.isArray(data.entries) || !data.entries.length) return null;
  const live = !!data.live;
  const block = document.createElement("div");
  block.className = "cowork-activity" + (live ? " is-expanded" : " is-done");
  block.dataset.state = live ? "working" : "done";
  const head = document.createElement("div");
  head.className = "cowork-activity-head";
  head.setAttribute("role", "button");
  head.setAttribute("tabindex", "0");
  head.setAttribute("aria-expanded", live ? "true" : "false");
  const label = document.createElement("span");
  label.className = "cowork-activity-label";
  label.textContent = _coworkActivityDurationLabel(data.durationMs || 0, !live);
  head.appendChild(label);
  head.insertAdjacentHTML("beforeend", '<svg class="cowork-activity-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>');
  head.addEventListener("click", () => _coworkActivityToggle(block, head));
  head.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); _coworkActivityToggle(block, head); }
  });
  const body = document.createElement("div");
  body.className = "cowork-activity-body";
  for (const e of data.entries.slice(0, 40)) {
    const el = document.createElement("div");
    el.className = "cowork-activity-entry is-" + (e.kind || "task");
    const dot = document.createElement("span");
    dot.className = "cowork-activity-dot";
    const main = document.createElement("div");
    main.className = "cowork-activity-entry-main";
    const t = document.createElement("div");
    t.className = "cowork-activity-entry-title";
    t.textContent = e.title || "Task";
    main.appendChild(t);
    if (e.detail) {
      if (e.kind === "thought") {
        const th = document.createElement("div");
        th.className = "cowork-activity-thought cowork-activity-detail md-content";
        try { th.innerHTML = (typeof renderMarkdown === "function") ? renderMarkdown(String(e.detail).slice(0, 8000)) : ""; } catch (_) {}
        if (!th.innerHTML) th.textContent = String(e.detail).slice(0, 4000);
        main.appendChild(th);
      } else {
        const pre = document.createElement("pre");
        pre.className = "cowork-activity-detail";
        pre.textContent = _coworkHumanizeActivityDetail(String(e.detail).slice(0, 4000));
        main.appendChild(pre);
      }
    }
    if (e.output) {
      const pre = document.createElement("pre");
      pre.className = "cowork-activity-output";
      pre.textContent = _coworkHumanizeActivityDetail(String(e.output).slice(0, 4000));
      main.appendChild(pre);
    }
    el.appendChild(dot);
    el.appendChild(main);
    body.appendChild(el);
  }
  block.appendChild(head);
  block.appendChild(body);
  const sender = div.querySelector(".message-sender");
  if (sender) sender.insertAdjacentElement("afterend", block);
  if (live) _coworkActivityStartLiveTimer(block, data.durationMs || 0);
  return block;
}
function _coworkArtifactKind(f) {
  const name = String((f && (f.name || f.path)) || "").toLowerCase();
  const mime = String((f && f.mimeType) || "");
  if (/\.html?$/.test(name) || mime === "text/html") return { label: "HTML", cls: "is-html" };
  if (/\.(png|jpe?g|gif|webp|svg|avif)$/.test(name) || mime.startsWith("image/")) return { label: "Image", cls: "is-image" };
  if (/\.pdf$/.test(name)) return { label: "PDF", cls: "is-pdf" };
  if (/\.pptx?$/.test(name)) return { label: "PowerPoint", cls: "is-pptx" };
  if (/\.docx?$/.test(name)) return { label: "Word", cls: "is-doc" };
  if (/\.(xlsx?|csv)$/.test(name)) return { label: "Spreadsheet", cls: "is-sheet" };
  if (/\.(zip|tar|gz|tgz)$/.test(name)) return { label: "Archive", cls: "is-archive" };
  if (/\.(js|jsx|ts|tsx|py|json|css|java|c|cpp|go|rs|sh|md|txt|html)$/.test(name) || mime.startsWith("text/")) return { label: "Code / Text", cls: "is-code" };
  return { label: "File", cls: "is-file" };
}
function _coworkArtifactFilesForMsg(m, convId) {
  const byPath = new Map();
  for (const f of ((m && m.coworkFiles) || [])) {
    if (f && f.path) byPath.set(f.path, f);
  }
  const text = String((m && m.text) || "");
  const re = /(workspace\/[^\s)\]>]+)/g;
  let mm;
  while ((mm = re.exec(text))) {
    const path = mm[1].replace(/[.,;:]+$/, "");
    if (path && path !== "workspace/" && /\.[a-z0-9]{1,10}$/i.test(path) && !byPath.has(path)) {
      byPath.set(path, { path: path, name: path.split("/").pop(), sizeBytes: 0, mimeType: "" });
    }
  }
  return Array.from(byPath.values()).slice(0, 20);
}
function _coworkFileKind(f) {
  const p = String((f && f.path) || "").toLowerCase();
  const mime = String((f && f.mimeType) || "");
  const ext = (p.split(".").pop() || "").toLowerCase();
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"].includes(ext)) return { kind: "image", label: "Image" };
  if (ext === "pdf" || mime === "application/pdf") return { kind: "pdf", label: "PDF" };
  if (ext === "html" || ext === "htm") return { kind: "html", label: "HTML file" };
  if (["ppt", "pptx"].includes(ext)) return { kind: "slides", label: "Presentation" };
  if (["doc", "docx"].includes(ext)) return { kind: "doc", label: "Document" };
  if (["xls", "xlsx", "csv"].includes(ext)) return { kind: "sheet", label: "Spreadsheet" };
  if (["zip", "tar", "gz", "tgz"].includes(ext)) return { kind: "archive", label: "Archive" };
  if (["js", "ts", "jsx", "tsx", "py", "java", "c", "cpp", "go", "rs", "sh", "json", "css", "md", "txt"].includes(ext)) return { kind: "code", label: "Code file" };
  if (["mp3", "wav", "ogg"].includes(ext)) return { kind: "audio", label: "Audio" };
  if (["mp4", "mov", "webm"].includes(ext)) return { kind: "video", label: "Video" };
  return { kind: "file", label: "File" };
}
function _appendCoworkFilesToBubble(bubbleEl, convId, files) {
  if (!bubbleEl || !Array.isArray(files) || !files.length) return;
  const body = bubbleEl.querySelector(".message-body");
  if (!body || body.querySelector(".cowork-files")) return;
  const wrap = document.createElement("div");
  wrap.className = "cowork-files";
  const svgEye = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const svgDl = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
  const svgDrive = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>';
  for (const f of files.slice(0, 50)) {
    const kindInfo = _coworkFileKind(f);
    const card = document.createElement("div");
    card.className = "cowork-file-card";
    card.title = f.path || "";
    card.setAttribute("role", "button");
    card.addEventListener("click", () => _coworkPreviewPath(convId, f.path, f.name, f.mimeType));
    const icon = document.createElement("span");
    icon.className = "cowork-file-card-icon is-" + kindInfo.kind;
    try { icon.innerHTML = fileIcon(f.mimeType || ""); } catch (_) { icon.textContent = "\u2022"; }
    const main = document.createElement("span");
    main.className = "cowork-file-card-main";
    const nm = document.createElement("span");
    nm.className = "cowork-file-card-name";
    nm.textContent = f.name || String(f.path || "").split("/").pop();
    const meta = document.createElement("span");
    meta.className = "cowork-file-card-meta";
    meta.textContent = _coworkFormatSize(f.sizeBytes) + " \u00b7 " + kindInfo.label + (f.driveMirrored ? " \u00b7 Saved to Drive" : "");
    main.appendChild(nm);
    main.appendChild(meta);
    const acts = document.createElement("span");
    acts.className = "cowork-file-card-actions";
    const mk = (svg, title, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cowork-file-card-btn";
      b.innerHTML = svg;
      b.title = title;
      b.setAttribute("aria-label", title);
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      acts.appendChild(b);
    };
    mk(svgEye, "Preview", () => _coworkPreviewPath(convId, f.path, f.name, f.mimeType));
    mk(svgDl, "Download", () => _coworkDownloadPath(convId, f.path, false));
    if ((f.sizeBytes || 0) > 10 * 1024 * 1024 && !f.driveMirrored) {
      mk(svgDrive, "Save to Drive", async () => {
        try {
          const c = getConv(convId);
          const envId = c && c.cowork && c.cowork.environmentId;
          if (!envId) throw new Error("No workspace environment for this chat.");
          const ctx = await _driveOpenCtx();
          const chatId = await _driveCtxEnsureChatFolder(ctx, c);
          const blob = await _coworkDownloadBlob(envId, f.path, false);
          await _driveCtxWriteBlob(ctx, chatId, "outputs/" + String(f.path).replace(/^workspace\//, ""), blob);
          await _driveCtxSave(ctx);
          f.driveMirrored = true;
          showToast(_aiSvgCheck + " Saved to Drive: Cowork outputs");
        } catch (e) { showToast(_aiSvgWarn + " Could not save to Drive.", "error"); }
      });
    }
    const chev = document.createElement("span");
    card.appendChild(icon);
    card.appendChild(main);
    card.appendChild(acts);
    wrap.appendChild(card);
  }
  const existingActions = body.querySelector(":scope > .message-actions");
  if (existingActions) existingActions.before(wrap);
  else body.appendChild(wrap);
}
function _coworkDownloadFileName(path, isDir) {
  const base = String(path || "workspace").replace(/\/+$/, "").split("/").pop() || "workspace";
  if (isDir && !/\.zip$/i.test(base)) return base + ".zip";
  return base;
}
function _coworkDownloadPath(convId, path, isDir) {
  const conv = getConv(convId);
  const envId = conv && conv.cowork && conv.cowork.environmentId;
  if (!envId) { showToast(_aiSvgWarn + " No Cowork workspace for this chat yet.", "error"); return; }
  const a = document.createElement("a");
  a.href = _coworkDownloadUrl(envId, path, !!isDir);
  a.download = _coworkDownloadFileName(path, !!isDir);
  document.body.appendChild(a);
  a.click();
  a.remove();
}
async function _coworkPreviewPath(convId, path, name, mimeType) {
  const conv = getConv(convId);
  const envId = conv && conv.cowork && conv.cowork.environmentId;
  if (!envId) { showToast(_aiSvgWarn + " No Cowork workspace for this chat yet.", "error"); return; }
  closeCoworkWorkspace();
  const panel = $("filePreviewPanel");
  const body = $("fpPanelBody");
  const title = $("fpPanelTitle");
  if (!panel || !body) return;
  if (title) title.textContent = name || String(path || "").split("/").pop();
  body.innerHTML = '<div class="fp-loading"><svg class="fp-spin" viewBox="0 0 50 50" width="36" height="36"><circle cx="25" cy="25" r="20" fill="none" stroke="#4caf7d" stroke-width="4" stroke-dasharray="80 20"/></svg><p>Loading preview\u2026</p></div>';
  panel.classList.add("open");
  panel.classList.remove("closing");
  try {
    let res = await fetch(_coworkDownloadUrl(envId, path, false));
    if (!res.ok) {
      let err = await _coworkJsonError(res);
      if (err && err._code === "cowork_env_expired") {
        const newEnv = await _coworkRecoverEnvironment(conv);
        res = await fetch(_coworkDownloadUrl(newEnv, path, false));
        if (!res.ok) err = await _coworkJsonError(res);
        else err = null;
      }
      if (err) throw err;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    body.innerHTML = "";
    const fname = String(name || path || "");
    if (blob.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(fname)) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = fname;
      img.style.maxWidth = "100%";
      body.appendChild(img);
    } else if (/\.pdf$/i.test(fname) || blob.type === "application/pdf") {
      const fr = document.createElement("iframe");
      fr.src = url;
      fr.className = "fp-pdf-frame";
      body.appendChild(fr);
    } else if (/\.html?$/i.test(fname)) {
      const fr = document.createElement("iframe");
      fr.src = url;
      fr.className = "fp-pdf-frame";
      fr.setAttribute("sandbox", "allow-scripts");
      body.appendChild(fr);
    } else if (blob.type.startsWith("text/") || /\.(txt|md|json|csv|tsv|xml|ya?ml|log|js|jsx|ts|tsx|css|py|sh|java|c|cpp|go|rs|sql)$/i.test(fname)) {
      const pre = document.createElement("pre");
      pre.className = "fp-text";
      pre.textContent = (await blob.text()).slice(0, 200000);
      body.appendChild(pre);
    } else {
      const p = document.createElement("p");
      p.className = "cowork-panel-empty";
      p.textContent = "No preview for this file type.";
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.textContent = "Download file";
      body.appendChild(p);
      body.appendChild(a);
    }
  } catch (e) {
    body.innerHTML = '<div class="fp-nopreview"><p>Could not load preview</p></div>';
  }
}
function toggleCoworkWorkspace() {
  const p = $("coworkPanel");
  if (!p) return;
  if (p.classList.contains("open")) closeCoworkWorkspace();
  else { p.classList.add("open"); refreshCoworkWorkspace(true); }
}
function closeCoworkWorkspace() { const p = $("coworkPanel"); if (p) p.classList.remove("open"); }
let _coworkWsCache = { envId: null, files: null };
let _coworkWsPending = null;
let _coworkWsReqId = 0;
const _COWORK_WS_ICONS = {
  folder: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
  search: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>',
  warning: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>',
};
function _coworkSetWorkspaceSubtitle(text) {
  const el = $("coworkPanelSubtitle");
  if (!el) return;
  el.textContent = text || "";
  if (text) el.removeAttribute("hidden"); else el.setAttribute("hidden", "");
}
function _coworkRenderWorkspaceEmpty(body, iconKind, title, text) {
  if (!body) return;
  body.textContent = "";
  const wrap = document.createElement("div");
  wrap.className = "cowork-ws-empty";
  const ic = document.createElement("span");
  ic.className = "cowork-ws-empty-icon";
  ic.setAttribute("aria-hidden", "true");
  ic.innerHTML = _COWORK_WS_ICONS[iconKind] || _COWORK_WS_ICONS.folder;
  const h = document.createElement("span");
  h.className = "cowork-ws-empty-title";
  h.textContent = title;
  const p = document.createElement("span");
  p.className = "cowork-ws-empty-text";
  p.textContent = text;
  wrap.appendChild(ic);
  wrap.appendChild(h);
  wrap.appendChild(p);
  body.appendChild(wrap);
}
function _coworkRenderWorkspaceLoading(body) {
  if (!body) return;
  body.textContent = "";
  const list = document.createElement("div");
  list.className = "cowork-ws-list cowork-ws-list--loading";
  list.setAttribute("aria-busy", "true");
  for (let i = 0; i < 4; i++) {
    const row = document.createElement("div");
    row.className = "cowork-ws-skel-row";
    row.innerHTML = '<span class="cowork-ws-skel cowork-ws-skel-icon"></span><span class="cowork-ws-skel-main"><span class="cowork-ws-skel cowork-ws-skel-name"></span><span class="cowork-ws-skel cowork-ws-skel-meta"></span></span>';
    list.appendChild(row);
  }
  body.appendChild(list);
}
function _coworkRenderWorkspaceFiles(convId, files) {
  const body = $("coworkPanelBody");
  if (!body) return;
  const all = Array.isArray(files) ? files : [];
  const q = String(($("coworkPanelSearch") && $("coworkPanelSearch").value) || "").trim().toLowerCase();
  const rows = all.filter((f) => !q || String(f.path || "").toLowerCase().includes(q)).sort((a, b) => a.path.localeCompare(b.path));
  _coworkSetWorkspaceSubtitle(rows.length !== all.length ? rows.length + " of " + all.length + " items" : all.length + (all.length === 1 ? " item" : " items"));
  if (!rows.length) {
    if (q) _coworkRenderWorkspaceEmpty(body, "search", "No results", "No files match your filter. Try a different name or clear the search.");
    else _coworkRenderWorkspaceEmpty(body, "folder", "Workspace is empty", "Files Cowork creates will show up here.");
    return;
  }
  body.textContent = "";
  const list = document.createElement("div");
  list.className = "cowork-ws-list";
  for (const f of rows) {
    const isDir = f.type === "DIRECTORY";
    const kindInfo = isDir ? { kind: "folder", label: "Folder" } : _coworkFileKind(f);
    const depth = Math.max(0, String(f.path || "").split("/").length - 2);
    const row = document.createElement("div");
    row.className = "cowork-ws-row cowork-ws-depth-" + Math.min(4, depth);
    row.title = f.path;
    const icon = document.createElement("span");
    icon.className = "cowork-ws-icon is-" + kindInfo.kind;
    if (isDir) icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>';
    else { try { icon.innerHTML = fileIcon(f.mimeType || ""); } catch (_) { icon.textContent = "\u2022"; } }
    const main = document.createElement("span");
    main.className = "cowork-ws-main";
    const nm = document.createElement("span");
    nm.className = "cowork-ws-name";
    nm.textContent = String(f.path || "").replace(/^workspace\//, "");
    const meta = document.createElement("span");
    meta.className = "cowork-ws-meta";
    const metaParts = [];
    if (isDir) metaParts.push("Folder");
    else {
      metaParts.push(_coworkFormatSize(f.sizeBytes));
      if (kindInfo.label && kindInfo.label !== "File") metaParts.push(kindInfo.label);
    }
    if (f.modified) metaParts.push(String(f.modified).slice(0, 10));
    meta.textContent = metaParts.join(" \u2022 ");
    main.appendChild(nm);
    main.appendChild(meta);
    const acts = document.createElement("span");
    acts.className = "cowork-ws-actions";
    const svgEye = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    const svgDl = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
    const mkIcon = (svg, title, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cowork-ws-act";
      b.innerHTML = svg;
      b.title = title;
      b.setAttribute("aria-label", title);
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      acts.appendChild(b);
    };
    if (isDir) {
      mkIcon(svgDl, "Download folder (.zip)", () => _coworkDownloadPath(convId, f.path, true));
      row.addEventListener("click", () => _coworkDownloadPath(convId, f.path, true));
    } else {
      mkIcon(svgEye, "Preview", () => _coworkPreviewPath(convId, f.path, f.name, f.mimeType));
      mkIcon(svgDl, "Download", () => _coworkDownloadPath(convId, f.path, false));
      row.addEventListener("click", () => _coworkPreviewPath(convId, f.path, f.name, f.mimeType));
    }
    row.appendChild(icon);
    row.appendChild(main);
    row.appendChild(acts);
    list.appendChild(row);
  }
  body.appendChild(list);
}
function clearCoworkWorkspaceSearch() {
  const inp = $("coworkPanelSearch");
  if (inp) { inp.value = ""; inp.focus(); }
  refreshCoworkWorkspace(false);
}
async function refreshCoworkWorkspace(manual) {
  const body = $("coworkPanelBody");
  if (!body) return;
  const conv = state.convId ? getConv(state.convId) : null;
  if (!conv || !_isCoworkConv(conv)) {
    _coworkWsCache = { envId: null, files: null };
    _coworkWsPending = null;
    _coworkSetWorkspaceSubtitle("");
    _coworkRenderWorkspaceEmpty(body, "folder", "Open a Cowork chat", "Select or start a Cowork chat to see its workspace files.");
    return;
  }
  const envId = conv.cowork && conv.cowork.environmentId;
  if (!envId) {
    _coworkWsCache = { envId: null, files: null };
    _coworkWsPending = null;
    _coworkSetWorkspaceSubtitle("");
    _coworkRenderWorkspaceEmpty(body, "folder", "Workspace not created yet", "This Cowork workspace will be created when you send your first message.");
    return;
  }
  const cached = _coworkWsCache.envId === envId && Array.isArray(_coworkWsCache.files) ? _coworkWsCache.files : null;
  if (!manual && cached) {
    _coworkRenderWorkspaceFiles(conv.id, cached);
    return;
  }
  if (_coworkWsPending && _coworkWsPending.envId === envId) return;
  if (cached) {
    _coworkRenderWorkspaceFiles(conv.id, cached);
  } else {
    _coworkSetWorkspaceSubtitle("Loading\u2026");
    _coworkRenderWorkspaceLoading(body);
  }
  const refreshBtn = $("coworkPanelRefresh");
  if (manual && refreshBtn) refreshBtn.classList.add("is-spinning");
  const reqId = ++_coworkWsReqId;
  _coworkWsPending = { envId, id: reqId };
  try {
    let activeEnv = envId;
    let files = null;
    try {
      files = await _coworkListFiles(activeEnv, "workspace", true);
    } catch (err) {
      if (!(err && err._code === "cowork_env_expired")) throw err;
      if (!cached) _coworkSetWorkspaceSubtitle("Restoring workspace\u2026");
      activeEnv = await _coworkRecoverEnvironment(conv);
      files = await _coworkListFiles(activeEnv, "workspace", true);
    }
    if (!_coworkWsPending || _coworkWsPending.id !== reqId) return;
    _coworkWsPending = null;
    const curr = state.convId ? getConv(state.convId) : null;
    const currEnv = curr && curr.cowork && curr.cowork.environmentId;
    if (!curr || currEnv !== activeEnv) return;
    _coworkWsCache = { envId: activeEnv, files: Array.isArray(files) ? files : [] };
    _coworkRenderWorkspaceFiles(curr.id, _coworkWsCache.files);
  } catch (e) {
    if (!_coworkWsPending || _coworkWsPending.id !== reqId) return;
    _coworkWsPending = null;
    const msg = (e && e._serverMessage) || (e && e.message) || "Could not load workspace.";
    if (e && e._code === "cowork_env_expired" && (!cached || !cached.length)) {
      // No files to restore: listing a still-empty workspace 404s upstream
      // and is mapped to cowork_env_expired, even after recovery creates a
      // fresh environment. Show the first-time empty state instead of an
      // expired-workspace error, and drop the stale env id so the next
      // message creates a fresh workspace (and reopening short-circuits
      // to this same state without another recovery round-trip).
      _coworkWsCache = { envId: null, files: null };
      try { _coworkPatchConv(conv, { environmentId: null }); } catch (_) {}
      if (_coworkDraftEnvId === envId) _coworkDraftEnvId = null;
      _coworkSetWorkspaceSubtitle("");
      _coworkRenderWorkspaceEmpty(body, "folder", "Workspace not created yet", "This Cowork workspace will be created when you send your first message.");
    } else if (!cached) {
      _coworkSetWorkspaceSubtitle("");
      _coworkRenderWorkspaceEmpty(body, "warning", "Could not load workspace", msg);
    } else if (typeof showToast === "function") {
      showToast(_aiSvgWarn + " " + msg, "error");
    }
  } finally {
    if (refreshBtn && reqId === _coworkWsReqId) refreshBtn.classList.remove("is-spinning");
  }
}
/* ---- Resizable sidebar / workspace panel + feature flag ---- */
function _initSidebarResize() {
  const handle = $("sidebarResizeHandle");
  const sb = $("sidebar");
  if (!handle || !sb || handle.dataset.init) return;
  handle.dataset.init = "1";
  let dragging = false;
  handle.addEventListener("pointerdown", (e) => {
    if (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) return;
    dragging = true;
    sb.classList.add("no-transition");
    document.body.classList.add("en-resizing");
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  handle.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const w = Math.max(200, Math.min(440, e.clientX));
    document.documentElement.style.setProperty("--en-sidebar-w", w + "px");
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    sb.classList.remove("no-transition");
    document.body.classList.remove("en-resizing");
    const w = parseInt(document.documentElement.style.getPropertyValue("--en-sidebar-w"), 10) || 280;
    try { const s = loadSettings(); saveSettingsObj(Object.assign({}, s, { sidebarWidth: w })); } catch (_) {}
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("dblclick", () => {
    document.documentElement.style.setProperty("--en-sidebar-w", "280px");
    try { const s = loadSettings(); saveSettingsObj(Object.assign({}, s, { sidebarWidth: 280 })); } catch (_) {}
  });
}
function _initRightPanelResize(panel, handle, varName, settingsKey, minW, maxW, defaultW) {
  if (!panel || !handle || handle.dataset.init) return;
  handle.dataset.init = "1";
  let dragging = false;
  let startX = 0;
  let startW = defaultW;
  handle.addEventListener("pointerdown", (e) => {
    if (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) return;
    const rect = panel.getBoundingClientRect();
    startW = rect.width >= 50 ? rect.width : (parseInt(panel.style.getPropertyValue(varName), 10) || defaultW);
    startX = e.clientX;
    dragging = true;
    document.body.classList.add("en-resizing");
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  handle.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const w = Math.max(minW, Math.min(maxW, Math.round(startW + (startX - e.clientX))));
    panel.style.setProperty(varName, w + "px");
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove("en-resizing");
    const w = parseInt(panel.style.getPropertyValue(varName), 10) || defaultW;
    try { const s = loadSettings(); saveSettingsObj(Object.assign({}, s, { [settingsKey]: w })); } catch (_) {}
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("dblclick", () => {
    panel.style.setProperty(varName, defaultW + "px");
    try { const s = loadSettings(); saveSettingsObj(Object.assign({}, s, { [settingsKey]: defaultW })); } catch (_) {}
  });
}
function _coworkFetchFeatureFlag() {
  fetch(CHAT_WORKER_URL + "/models").then((r) => r.ok ? r.json() : null).then((j) => {
    if (j && j.cowork && j.cowork.enabled === false) {
      _coworkEnabled = false;
      const b = $("coworkBtn");
      if (b) b.style.display = "none";
      if (state.isCowork) { state.isCowork = false; b?.classList.remove("active"); _refreshCoworkChrome(); }
    }
  }).catch(() => {});
}
function _initCoworkUi() {
  try {
    const s = loadSettings();
    document.documentElement.style.removeProperty("--en-sidebar-w");
    const _panelWidthVars = [
      ["coworkPanel", "--cowork-panel-w", s.coworkPanelWidth],
      ["filePreviewPanel", "--file-preview-w", s.filePreviewWidth],
      ["codePreviewPanel", "--code-preview-w", s.codePreviewWidth],
      ["quizPanel", "--quiz-panel-w", s.quizPanelWidth],
    ];
    for (const [panelId, varName, width] of _panelWidthVars) {
      if (!width) continue;
      const p = $(panelId);
      if (p) p.style.setProperty(varName, width + "px");
    }
  } catch (_) {}
  _initRightPanelResize($("coworkPanel"), $("coworkResizeHandle"), "--cowork-panel-w", "coworkPanelWidth", 300, 900, 480);
  _initRightPanelResize($("filePreviewPanel"), $("filePreviewResizeHandle"), "--file-preview-w", "filePreviewWidth", 320, 1100, 600);
  _initRightPanelResize($("codePreviewPanel"), $("codePreviewResizeHandle"), "--code-preview-w", "codePreviewWidth", 320, 1100, 600);
  _initRightPanelResize($("quizPanel"), $("quizResizeHandle"), "--quiz-panel-w", "quizPanelWidth", 300, 1000, 704);
  const wsSearch = $("coworkPanelSearch");
  if (wsSearch && wsSearch.dataset && !wsSearch.dataset.init) {
    wsSearch.dataset.init = "1";
    wsSearch.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && wsSearch.value) {
        e.preventDefault();
        clearCoworkWorkspaceSearch();
      }
    });
  }
  _coworkFetchFeatureFlag();
}

function toggleTempChat() {
  state.isTemp = !state.isTemp;
  state.convId = null;
  state.tempHistory = [];
  if (state.isTemp && state.isCowork) {
    state.isCowork = false;
    _coworkDraftEnvId = null;
    $("coworkBtn")?.classList.remove("active");
    $("coworkBtn")?.setAttribute("aria-pressed", "false");
    closeCoworkWorkspace();
  }
  const btn = $("tempChatBtn");
  const badge = $("tempBadge");
  if (state.isTemp) {
    btn?.classList.add("active");

    if (badge) badge.style.display = "none";
    showToast(`${_aiSvgInfo} Temporary chat \u2014 this conversation won't be saved`);
  } else {
    btn?.classList.remove("active");
    if (badge) badge.style.display = "none";
  }
  showWelcome();
}
function openSearch() {
  openModal("searchModal");
  $("searchInput")?.focus();
}
function doSearch() {
  const q = $("searchInput")?.value.toLowerCase().trim();
  const list = $("searchResults");
  if (!list) return;
  if (!q) {
    list.innerHTML = "";
    return;
  }
  const convs = loadConvs();
  const hits = convs.filter(
    (c) => c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text?.toLowerCase().includes(q))
  );
  if (!hits.length) {
    list.innerHTML = `<div class="lib-empty">No results</div>`;
    return;
  }
  list.innerHTML = hits.slice(0, 20).map((c) => `
    <div class="search-result" onclick="loadConversation('${escapeHtmlAttr(c.id)}');closeModal('searchModal')">
      <div class="search-title">${escapeHtml(c.title)}</div>
      <div class="search-snippet">${escapeHtml(c.messages.find((m) => m.text?.toLowerCase().includes(q))?.text?.slice(0, 80) || "")}</div>
    </div>`).join("");
}
function newChat() {
  state.convId = null;
  state.isCowork = false;
  _coworkDraftEnvId = null;
  $("coworkBtn")?.classList.remove("active");
  $("coworkBtn")?.setAttribute("aria-pressed", "false");
  closeCoworkWorkspace();
  _efSuiteLatch = false;
  _efResetWriteGate();
  updateOwnedUrl();
  showWelcome();
  updateTopbarTitle("");
  renderSidebar();
}

let _autoScrollSticky = true;

const _AUTO_SCROLL_THRESHOLD = 60;
function _initAutoScrollListener() {
  const cc = $("chatContent");
  if (!cc) return;
  let _userScrolling = false;

  const markUserScroll = () => { _userScrolling = true; };
  cc.addEventListener('wheel', markUserScroll, { passive: true });
  cc.addEventListener('touchmove', markUserScroll, { passive: true });

  cc.addEventListener('keydown', markUserScroll);
  cc.addEventListener('scroll', () => {
    if (!_userScrolling) return;
    _userScrolling = false;
    const atBottom = cc.scrollHeight - cc.scrollTop - cc.clientHeight
                     < _AUTO_SCROLL_THRESHOLD;
    _autoScrollSticky = atBottom;
  }, { passive: true });
}
function scrollToBottom() {
  if (!_autoScrollSticky) return;
  const cc = $("chatContent");
  if (!cc) return;

  const distance = cc.scrollHeight - cc.scrollTop - cc.clientHeight;
  if (distance <= 2) return;
  if (distance < 80) {
    cc.scrollTop = cc.scrollHeight;
  } else {
    cc.scrollTo({ top: cc.scrollHeight, behavior: 'smooth' });
  }
}

function scrollToBottomForce() {
  _autoScrollSticky = true;
  const cc = $("chatContent");
  if (cc) cc.scrollTop = cc.scrollHeight;
}
function sendQuickPrompt(text) {
  $("chatInput").value = text;
  handleSend();
}
const AUTO_OPTION = {
  id: "auto",
  name: "EmeraldCore Auto",
  short: "Auto",
  desc: "Automatically picks the best model for every message across all groups."
};

function _escapeAttr(s) {
  return String(s || "").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function _modelDropdownItemHTML(opt, selectedId) {
  const isActive = opt.id === selectedId;
  return `
    <div class="model-dropdown-item ${isActive ? "active" : ""}" role="menuitem"
         data-model-id="${_escapeAttr(opt.id)}"
         onclick="selectModel('${_escapeAttr(opt.id)}', event)">
      <div class="model-dropdown-text">
        <div class="model-dropdown-title">${escapeHtml(opt.name)}</div>
        <div class="model-dropdown-desc">${escapeHtml(opt.desc)}</div>
      </div>
    </div>`;
}

function _activeModelIdForView() {
  let id = getSelectedModelId();
  try {
    const conv = state.convId ? getConv(state.convId) : null;
    if (conv && _isCoworkConv(conv)) {
      const cm = _resolveModelGroupId(_coworkModelOf(conv));
      if (cm && cm !== "emeraldcore-void") id = cm;
    }
  } catch (_) {}
  return id;
}
function renderModelDropdown() {
  const dd = $("modelDropdown");
  if (!dd) return;
  const selectedId = _activeModelIdForView();
  const options = _coworkModelOptions();
  dd.innerHTML = `<div class="model-dropdown-primary">${options.map((opt) => _modelDropdownItemHTML(opt, selectedId)).join("")}</div>`;
}

function toggleModelDropdown(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }

  if (window.matchMedia && window.matchMedia("(max-width: 640px)").matches) {
    openModelModal();
    return;
  }
  const sel = $("modelSelector");
  if (!sel) return;
  const willOpen = !sel.classList.contains("open");
  if (willOpen) renderModelDropdown();
  sel.classList.toggle("open", willOpen);
}

function closeModelDropdown() {
  const sel = $("modelSelector");
  if (sel) sel.classList.remove("open");
}

function openModelModal() {
  renderModelModal();
  openModal("modelModal");
}

function closeModelModal() {
  closeModal("modelModal");
}

function renderModelModal() {
  const body = $("modelModalBody");
  if (!body) return;
  const selectedId = _activeModelIdForView();
  const options = _coworkModelOptions().map((opt) => _modelDropdownItemHTML(opt, selectedId)).join("");
  body.innerHTML = `<div class="model-modal-list">${options}</div>`;
}

function selectModel(id, ev) {
  if (ev) {
    try { ev.stopPropagation(); } catch {}
    try { ev.preventDefault(); } catch {}
  }
  const valid = id === "auto" || MODEL_GROUPS.some((g) => g.id === id);
  if (!valid) return;
  const _coworkConv = state.convId ? getConv(state.convId) : null;
  const _inCowork = !!state.isCowork || _isCoworkConv(_coworkConv);
  if (_inCowork && id === "emeraldcore-void") {
    setSelectedModelId("auto");
    if (_coworkConv && _isCoworkConv(_coworkConv)) _coworkPatchConv(_coworkConv, { model: "auto" });
    closeModelDropdown();
    closeModelModal();
    refreshModelSelectorUI();
    return;
  }
  setSelectedModelId(id);
  if (_inCowork && _coworkConv && _isCoworkConv(_coworkConv)) _coworkPatchConv(_coworkConv, { model: id });
  closeModelDropdown();
  closeModelModal();
  refreshModelSelectorUI();
  const opt = id === "auto" ? AUTO_OPTION : getModelById(id);
  if (opt) {
    showToast(`${_aiSvgCheck} Model: ${opt.name}`);
  }
}
function refreshModelSelectorUI() {
  const nameEl = $("modelSelectorName");
  if (!nameEl) return;
  const id = _activeModelIdForView();
  let opt = id === "auto" ? AUTO_OPTION : getModelById(id);
  if (!opt) opt = AUTO_OPTION;
  nameEl.textContent = opt.name;
  nameEl.title = opt.name + (opt.desc ? " \u2014 " + opt.desc : "");
  try { $("modelSelectorBtn")?.setAttribute("aria-label", "Switch model \u2014 currently " + opt.name); } catch {}
  const sel = $("modelSelector");
  if (sel && sel.classList.contains("open")) renderModelDropdown();
  const modal = $("modelModal");
  if (modal && modal.classList.contains("open") && !modal.classList.contains("closing")) renderModelModal();
}
function onModelUsed(model) {
  const sel = $("modelSelector");
  if (!sel) return;
  sel.classList.add("is-active");
  if (window._modelPulseTimer) clearTimeout(window._modelPulseTimer);
  window._modelPulseTimer = setTimeout(() => {
    sel.classList.remove("is-active");
  }, 1200);
}
document.addEventListener("click", (e) => {
  const sel = $("modelSelector");
  if (!sel || !sel.classList.contains("open")) return;
  if (!sel.contains(e.target)) closeModelDropdown();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeModelDropdown();
    closeModelModal();
  }
});
function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escapeHtmlAttr(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function _uriClean(v) {
  try {
    return decodeURIComponent(encodeURIComponent(v));
  } catch (e) { return ''; }
}

function _urlToCodes(s) {
  const codes = [];
  for (let i = 0; i < s.length; i++) codes.push(s.charCodeAt(i));
  return codes;
}
function _codesToUrl(codes) {
  let out = '';
  for (let i = 0; i < codes.length; i++) out += String.fromCharCode(codes[i]);
  return out;
}

function _safeUrlValue(u) {
  let v = String(u ?? '').trim();
  if (!v) return '';
  const scheme = v.match(/^([a-zA-Z][a-zA-Z0-9+.\-]*):/);
  if (scheme) v = scheme[1].toLowerCase() + ':' + v.slice(scheme.index + scheme[1].length + 1);
  if (v.startsWith('https://') || v.startsWith('http://')) return v;
  if (v.startsWith('blob:')) return v;
  if (v.startsWith('data:')) return v;
  if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(v) && !v.startsWith('//')) {
    try {
      const abs = new URL(v, window.location.origin).href;
      if (abs.startsWith('https://') || abs.startsWith('http://')) return abs;
    } catch (e) {}
  }
  return '';
}

function _safeMediaSrc(u, kind) {
  const k = String(kind || '').toLowerCase();
  const v = _safeUrlValue(u);
  if (!v || !v.startsWith('data:') && !v.startsWith('blob:') && !/^(https?:)/i.test(v)) return '';
  if (v.startsWith('data:')) {
    if (!k || !v.startsWith('data:' + k + '/')) return '';
    if (k === 'image') {
      try {
        const comma = v.indexOf(',');
        const bytes = Uint8Array.from(atob(v.slice(comma + 1)), (ch) => ch.charCodeAt(0));
        return _codesToUrl(_urlToCodes(_uriClean(URL.createObjectURL(new Blob([bytes], { type: v.slice(5, comma).split(';')[0] || 'image/png' })))));
      } catch (e) { return ''; }
    }
    return _codesToUrl(_urlToCodes(_uriClean(v)));
  }
  return _codesToUrl(_urlToCodes(_uriClean(v)));
}

function _safeHref(u) {
  const v = _safeUrlValue(u);
  if (v.startsWith('https://') || v.startsWith('http://')) return _codesToUrl(_urlToCodes(_uriClean(v)));
  return '#';
}

function aiErrorMessage(action) {
  return `An error occurred while ${action}. Please try again.`;
}
function aiChatErrorText(err, action) {
  if (err?.name === "AbortError") {
    return "Generation stopped. You can continue whenever you're ready.";
  }
  if (err?._jailbreakBlocked) {
    return "This request cannot be processed because it violates EmeraldNetwork usage policies.";
  }
  if (err?._httpStatus === 0 || err?.name === "TypeError") {
    return "Couldn't reach the EmeraldBot server. Check your connection and try again.";
  }
  if (err?._timedOut) {
    return "The response took too long, so generation timed out. Please try again.";
  }
  // Prefer the worker's stable error code. The old free-text matching treated
  // any generic "please try again" (even from a 400) as a server outage, which
  // hid the real reason behind a misleading message.
  const code = err?._code;
  if (code === "capacity") return "EmeraldBot is at capacity right now \u2014 please wait a moment and try again.";
  if (code === "context_too_long") return "This conversation is too long for the model. Start a new chat or remove some attachments, then try again.";
  if (code === "unsupported_attachment") return "This EmeraldCore model can\u2019t read that attachment. Remove it or switch to another EmeraldCore model.";
  if (code === "payload_too_large") return "That message or its attachments are too large to send. Try fewer or smaller files and send again.";
  if (code === "blocked") return "The server blocked this request. Please try again.";
  if (code === "model_unavailable") return "That model is unavailable right now. Please try again in a moment.";
  if (code === "upstream_timeout") return "The model took too long to respond. Please try again.";
  if (code === "upstream_unreachable") return "Couldn\u2019t reach the model provider. Please try again in a moment.";
  if (code === "upstream_dropped") return "The connection to the model dropped before the answer finished. Please try again.";
  if (code === "upstream_error") return "The server is having trouble right now \u2014 please try again in a moment.";
  if (code === "bad_request") return "EmeraldCore couldn\u2019t process that request. Try rephrasing it or removing attachments.";
  if (code === "cowork_env_expired") return "This Cowork workspace has expired. Send your message again to start a fresh workspace.";
  if (code === "cowork_env_create_failed") return "Couldn\u2019t create a Cowork workspace right now. Please try again in a moment.";
  if (code === "cowork_unreachable") return "Couldn\u2019t reach the Cowork agent. Please try again in a moment.";
  if (code === "cowork_session_reset") return "The Cowork session was reset. Please send your message again.";
  if (code === "cowork_failed") return "Cowork hit an error while running this task. Please try again.";
  if (code === "cowork_disabled") return "Cowork is not available right now.";
  if (code === "unknown") return aiErrorMessage(action);

  const status = err?._httpStatus;
  const raw = (err?.message || "").trim();
  if (status === 413 || /request body too large|payload too large|request too large|exceeds the maximum|size limit|too many tokens|input token count/i.test(raw)) {
    return "That message or its attachments are too large to send. Try fewer or smaller files and send again.";
  }
  if (status === 402 || status === 429 || /quota|insufficient_quota|rate.?limit|RESOURCE_EXHAUSTED|Too Many Requests|billing|payment/i.test(raw)) {
    return "EmeraldBot is at capacity right now \u2014 please wait a moment and try again.";
  }
  if (err?._serverBlocked || status === 401 || status === 403) {
    return "The server blocked this request. Please try again.";
  }
  if (status >= 500) {
    return "The server is having trouble right now \u2014 please try again in a moment.";
  }
  if (status === 400 || status === 422) {
    return "EmeraldCore couldn\u2019t process that request. Try rephrasing it or removing attachments.";
  }
  if (status === 404) {
    return "That model is unavailable right now. Please try again in a moment.";
  }
  return aiErrorMessage(action);
}
let _obCurStep = 0;
let _obSelTheme = "system";
let _obPendingAvatar = null;
let _obParsedMemories = [];
const OB_STEPS = 4;
function checkOnboarding() {
  if (S.get(OB_KEY)) return;
  const overlay = $("obOverlay");
  if (!overlay) return;
  const saved = loadSettings();
  const inp = $("obNameInput");
  if (inp && saved.userName && saved.userName !== "You") {
    inp.value = saved.userName;
    _obUpdateInitials(saved.userName);
  }
  if (saved.avatar) {
    _obShowAvatarImg(saved.avatar);
    _obPendingAvatar = saved.avatar;
  }
  requestAnimationFrame(() => overlay.classList.add("ob-visible"));
}
function _obUpdateInitials(name) {
  const initEl = $("obAvatarInitials");
  if (!initEl) return;
  const n = (name || "").trim();
  if (!n) {
    initEl.textContent = "?";
    return;
  }
  const parts = n.split(/\s+/);
  initEl.textContent = parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : n[0].toUpperCase();
}
function _obShowAvatarImg(src) {
  const img = $("obAvatarImg");
  const init2 = $("obAvatarInitials");
  if (!img || !init2) return;
  const safe = _safeMediaSrc(src, "image");
  if (!safe) {
    if (img._obAvatarBlobUrl) { URL.revokeObjectURL(img._obAvatarBlobUrl); img._obAvatarBlobUrl = null; }
    img.onerror = null;
    img.src = "";
    img.style.display = "none";
    init2.style.display = "block";
    return;
  }

  if (img._obAvatarBlobUrl) URL.revokeObjectURL(img._obAvatarBlobUrl);
  img._obAvatarBlobUrl = safe.startsWith("blob:") ? safe : null;
  img.onerror = function () {
    img.onerror = null;
    img.style.display = "none";
    init2.style.display = "block";
  };
  img.src = safe;
  img.style.display = "block";
  init2.style.display = "none";
}
async function _obAvatarUpload(input) {
  const f = input.files[0];
  if (!f) return;
  let objUrl = null;
  try {
    const imgEl = new Image();
    objUrl = URL.createObjectURL(f);
    imgEl.src = objUrl;
    await new Promise((resolve, reject) => {
      imgEl.onload = resolve;
      imgEl.onerror = () => reject(new Error("Could not decode image."));
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const size = Math.min(imgEl.width, imgEl.height);
    ctx.drawImage(imgEl, (imgEl.width - size) / 2, (imgEl.height - size) / 2, size, size, 0, 0, 256, 256);
    _obPendingAvatar = canvas.toDataURL("image/webp", 0.9);
    URL.revokeObjectURL(imgEl.src);
    _obShowAvatarImg(_obPendingAvatar);
  } catch (e) {
    showToast("Could not load image", "error");
  } finally {

    if (objUrl) URL.revokeObjectURL(objUrl);
  }
  input.value = "";
}
function _obParseMemoryText(raw) {
  if (!raw.trim()) return [];
  const cleanedText = raw.trim();
  if (cleanedText.length > 4 && cleanedText.length < 1e4) {
    return [cleanedText];
  }
  return [];
}
function _obMemoryPreview() {
  const raw = $("obMemoryInput")?.value || "";
  _obParsedMemories = _obParseMemoryText(raw);
  const preview = $("obMemoryPreview");
  const titleEl = $("obMemoryPreviewTitle");
  const itemsEl = $("obMemoryItems");
  const importBtn = $("obImportBtn");
  if (_obParsedMemories.length === 0) {
    if (preview) preview.style.display = "none";
    if (importBtn) importBtn.style.display = "none";
    return;
  }
  if (preview) preview.style.display = "";
  if (titleEl) titleEl.textContent = `Found ${_obParsedMemories.length} memor${_obParsedMemories.length === 1 ? "y" : "ies"} to import`;
  if (itemsEl) itemsEl.innerHTML = _obParsedMemories.slice(0, 10).map(
    (m) => `<div class="ob-import-item"><span class="ob-import-item-dot"></span>${escapeHtml(m)}</div>`
  ).join("") + (_obParsedMemories.length > 10 ? `<div class="ob-import-item" style="color:rgba(255,255,255,0.3)">\u2026and ${_obParsedMemories.length - 10} more</div>` : "");
  if (importBtn) {
    importBtn.style.display = "";
  }

}
function _obImportMemory() {
  const rawInput = $("obMemoryInput")?.value || "";
  if (!rawInput.trim()) {
    _obNext();
    return;
  }
  const existing = loadMemories();
  const newMem = {
    id: genId(),
    text: rawInput.trim(),
    createdAt: Date.now()
  };
  saveMemories([...existing, newMem].slice(0, 100));
  _obParsedMemories = [];
  _obNext();
}
function _obSetStep(n, fromBack) {
  const old = document.getElementById("obStep" + _obCurStep);
  const next = document.getElementById("obStep" + n);
  const dots = document.querySelectorAll(".ob-dot");
  if (old) {
    old.classList.remove("ob-step--active", "ob-step--from-back");
  }
  if (next) {
    next.classList.remove("ob-step--from-back");
    void next.offsetWidth;
    if (fromBack) next.classList.add("ob-step--from-back");
    next.classList.add("ob-step--active");
  }
  dots.forEach((d, i) => d.classList.toggle("ob-dot--active", i === n));
  _obCurStep = n;
}
function _obNext() {
  if (_obCurStep === 0) {
    const inp = $("obNameInput");
    const name = (inp?.value || "").trim();
    const s = loadSettings();
    saveSettingsObj({ ...s, userName: name || s.userName || "You", avatar: _obPendingAvatar !== null ? _obPendingAvatar : s.avatar || null });
    refreshSidebarProfile();
  }
  if (_obCurStep < OB_STEPS - 1) _obSetStep(_obCurStep + 1, false);
}
function _obBack() {
  if (_obCurStep > 0) _obSetStep(_obCurStep - 1, true);
}
function _obSelectTheme(t) {
  _obSelTheme = t;
  ["system", "dark", "light"].forEach((k) => {
    const el = document.getElementById("obTheme_" + k);
    if (el) el.classList.toggle("ob-theme--active", k === t);
  });
}
function _obFinish() {
  const s = loadSettings();
  saveSettingsObj({ ...s, theme: _obSelTheme });
  applyTheme(_obSelTheme);
  refreshSidebarProfile();
  S.set(OB_KEY, true);
  const name = (loadSettings().userName || "User").trim();
  const nh = $("welcomeHeading");
  if (nh) nh.textContent = `Hi ${name}! What would you like to explore?`;
  const overlay = $("obOverlay");
  if (overlay) {
    overlay.classList.remove("ob-visible");
    setTimeout(() => {
      overlay.style.display = "none";
    }, 400);
  }
}
async function init() {
  if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
  try {
    refreshModelSelectorUI();
    refreshThinkingToggleUI();
  } catch (e) {
    console.warn("init: refreshModelSelectorUI failed:", e);
  }
  requestAnimationFrame(() => {
    try {
      refreshModelSelectorUI();
      refreshThinkingToggleUI();
    } catch (e) {
      console.warn("init: refreshModelSelectorUI (raf) failed:", e);
    }
  });
  await migrateChatStorageToIndexedDB();
  setupChatStorageSync();
  setupMarked();
  setupContextMenu();
  renderSidebar();
  refreshSidebarProfile();
  showWelcome();

  const ownedParam = (() => { try { const p = new URLSearchParams(location.search); return p.get('cowork') || p.get('chat'); } catch (e) { return null; } })();
  if (ownedParam) {
    const conv = getConv(ownedParam);
    if (conv) loadConversation(ownedParam);
    else history.replaceState({}, document.title, location.pathname);
  } else {

    showWelcome();
  }

  await _shareAutoImportFromHash();
  checkOnboarding();
  try {
    refreshModelSelectorUI();
  } catch (e) {
    console.warn("init: refreshModelSelectorUI (post-onboarding) failed:", e);
  }
  const textarea = $("chatInput");
  textarea?.addEventListener("input", function() {
    this.style.height = "auto";
    this.style.height = Math.min(this.scrollHeight, 200) + "px";
    try { _updateSendBtnForSteering(); } catch (_) {}
  });
  textarea?.addEventListener("keydown", function(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });
  textarea?.addEventListener("paste", handleChatPaste);
  const inputBox = document.querySelector(".chat-input-box");
  inputBox?.addEventListener("dragover", function(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    inputBox.classList.add("drag-over");
  });
  inputBox?.addEventListener("dragleave", function() {
    inputBox.classList.remove("drag-over");
  });
  inputBox?.addEventListener("drop", function(e) {
    e.preventDefault();
    inputBox.classList.remove("drag-over");
    processIncomingFiles(e.dataTransfer.files);
  });
  $("searchInput")?.addEventListener("input", doSearch);
  _initAutoScrollListener();
}
document.addEventListener("DOMContentLoaded", function() {
  initTheme();
}, { once: true });
document.addEventListener("DOMContentLoaded", init);
function openMobileSidebar() {
  $("sidebar")?.classList.add("mobile-open");
  $("sidebarBackdrop")?.classList.add("visible");
}
function closeMobileSidebar() {
  $("sidebar")?.classList.remove("mobile-open");
  $("sidebarBackdrop")?.classList.remove("visible");
}
function _quizUpdateProgress(qid) {
  const qz = (window._quizzes || {})[qid];
  if (!qz) return;
  let answered = 0;
  const total = qz.data.questions.length;
  qz.data.questions.forEach((q, qi) => {
    const t = q.type || "mcq";
    const a = qz.answers[qi];
    if (t === "matching") {
      if (Array.isArray(a) && a.length === Math.min((q.left || []).length, (q.right || []).length) && a.every((v) => typeof v === "number")) answered++;
    } else if (t === "multi") {
      if (Array.isArray(a) && a.length > 0) answered++;
    } else if (t === "mcq") {
      if (typeof a === "number") answered++;
    } else {
      if (a != null && String(a).trim() !== "") answered++;
    }
  });
  const prog = document.getElementById(`${qid}_prog`);
  if (prog) prog.textContent = `${answered} / ${total} answered`;
  const submit = document.getElementById(`${qid}_submit`);
  if (submit) submit.disabled = answered < total;
}
function _shuffledIdx(n) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(i);
  for (let i = n - 1; i > 0; i--) {
    const j = _cryptoInt(i + 1);
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}
function renderQuizWidget(qid, data) {
  const qs = data.questions || [];
  const title = data.title || "Quiz";
  const infoSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`;
  const qHtml = qs.map((q, qi) => {
    const type = q.type || "mcq";
    let inputHtml = "";
    if (type === "fill") {
      inputHtml = "";
    } else if (type === "essay") {
      inputHtml = `<div class="quiz-essay-wrap">
        <textarea class="quiz-essay-input" id="${qid}_q${qi}_essay"
          oninput="_quizEssayInput('${qid}',${qi},this.value)"
          placeholder="Write your answer here\u2026" rows="4"></textarea>
      </div>`;
    } else if (type === "multi") {
      inputHtml = `<div class="quiz-options quiz-options--multi">
        ${(q.options || []).map((opt, oi) => `
          <button type="button" class="quiz-opt quiz-opt--multi" data-oi="${oi}" id="${qid}_q${qi}_o${oi}" onclick="_quizToggleMulti('${qid}',${qi},${oi})">
            <span class="quiz-opt-box"><svg class="quiz-opt-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>
            <span>${_mdInline(renderMarkdown(opt))}</span>
          </button>`).join("")}
      </div>`;
    } else if (type === "matching") {
      const n = Math.min((q.left || []).length, (q.right || []).length);
      let perm = q._rightPerm;
      if (!perm || perm.length !== n) {
        perm = _shuffledIdx(n);
        q._rightPerm = perm;
      }
      const dispRight = perm.map((ri) => (q.right || [])[ri] || "");
      inputHtml = `<div class="quiz-match-wrap">
        ${(q.left || []).slice(0, n).map((l, li) => `
          <div class="quiz-match-row">
            <span class="quiz-match-num">${li + 1}</span>
            <span class="quiz-match-left">${_mdInline(renderMarkdown(l))}</span>
            <div class="quiz-match-dd" id="${qid}_q${qi}_dd${li}">
              <button type="button" class="quiz-match-dd-btn" id="${qid}_q${qi}_m${li}" onclick="_quizMatchOpen('${qid}',${qi},${li},event)" aria-haspopup="listbox">\u2014</button>
              <div class="quiz-match-dd-menu" role="listbox">
                ${dispRight.map((r, d) => `
                  <button type="button" class="quiz-match-dd-item" data-d="${d}" onclick="_quizMatchPick('${qid}',${qi},${li},${d},event)" role="option">
                    <span class="quiz-match-dd-text">${_mdInline(renderMarkdown(r))}</span>
                    <svg class="quiz-match-dd-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  </button>`).join("")}
              </div>
            </div>
          </div>`).join("")}
      </div>`;
    } else {
      inputHtml = `<div class="quiz-options">
        ${(q.options || []).map((opt, oi) => `
          <button type="button" class="quiz-opt" id="${qid}_q${qi}_o${oi}" onclick="_quizSelect('${qid}',${qi},${oi})">
            <span class="quiz-opt-letter">${String.fromCharCode(65 + oi)}</span>
            <span>${_mdInline(renderMarkdown(opt))}</span>
          </button>`).join("")}
      </div>`;
    }
    let qTextHtml;
    if (type === "fill") {
      const raw = q.q || "";

      const normalized = raw
        .replace(/\[blank\]/gi, "___")
        .replace(/\{blank\}/gi, "___")
        .replace(/\b__{2,}\b/g, "___");
      const hasPlaceholder = /___/.test(normalized);
      const parts = normalized.split(/___+/);
      const inlineInput = `<input type="text" class="quiz-fill-inline" id="${qid}_q${qi}_fill"
        oninput="_quizFillInput('${qid}',${qi},this.value)"
        placeholder="\u2026" autocomplete="off" spellcheck="false" size="14">`;

      const staticBlank = `<span class="quiz-fill-static" aria-hidden="true"></span>`;
      let joined = parts.map((p, i) => (p ? _mdInline(renderMarkdown(p)) : "") + (i < parts.length - 1 ? (i === 0 ? inlineInput : staticBlank) : "")).join("");

      if (!hasPlaceholder) {
        joined = _mdInline(renderMarkdown(raw)) + " " + inlineInput;
      }
      qTextHtml = `<div class="quiz-q-text quiz-q-fill-text">${qi + 1}. ${joined}</div>`;
    } else {
      qTextHtml = `<div class="quiz-q-text">${qi + 1}. ${_mdInline(renderMarkdown(q.q))}</div>`;
    }
    return `<div class="quiz-question" id="${qid}_q${qi}">
      ${qTextHtml}
      ${inputHtml}
      <div class="quiz-explanation" id="${qid}_exp${qi}" style="display:none"></div>
    </div>`;
  }).join("");
  return `<div class="quiz-widget" id="${qid}">
    <div class="quiz-header">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
      <span>${escapeHtml(title)}</span>
      <span class="quiz-count">${qs.length} question${qs.length !== 1 ? "s" : ""}</span>
    </div>
    <div class="quiz-body">${qHtml}</div>
    <div class="quiz-footer">
      <span class="quiz-progress" id="${qid}_prog">0 / ${qs.length} answered</span>
      <button class="quiz-submit-btn" id="${qid}_submit" onclick="_quizSubmit('${qid}')" disabled>Submit</button>
    </div>
    <div class="quiz-result" id="${qid}_result" style="display:none"></div>
  </div>`;
}
window._quizSelect = function(qid, qi, oi) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  qz.answers[qi] = oi;
  const questionEl = document.getElementById(`${qid}_q${qi}`);
  questionEl?.querySelectorAll(".quiz-opt").forEach((btn, i) => {
    btn.classList.toggle("selected", i === oi);
  });
  _quizUpdateProgress(qid);
  _quizPersist(qid);
};
window._quizToggleMulti = function(qid, qi, oi) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  const set = Array.isArray(qz.answers[qi]) ? qz.answers[qi].slice() : [];
  const idx = set.indexOf(oi);
  if (idx >= 0) set.splice(idx, 1);
  else set.push(oi);
  set.sort((a, b) => a - b);
  if (set.length) qz.answers[qi] = set;
  else delete qz.answers[qi];
  const questionEl = document.getElementById(`${qid}_q${qi}`);
  if (questionEl) {
    questionEl.querySelectorAll(".quiz-opt--multi").forEach((btn) => {
      const oi2 = parseInt(btn.getAttribute("data-oi") || btn.id.split("_o")[1], 10);
      btn.classList.toggle("selected", Array.isArray(qz.answers[qi]) && qz.answers[qi].includes(oi2));
    });
  }
  _quizUpdateProgress(qid);
  _quizPersist(qid);
};
let _quizMatchCtx = null;
window._quizMatchOpen = function(qid, qi, li, evt) {
  evt && evt.stopPropagation();
  const wrapper = document.getElementById(`${qid}_q${qi}_dd${li}`);
  if (!wrapper || wrapper.classList.contains("locked")) return;
  const wasOpen = wrapper.classList.contains("open");
  document.querySelectorAll(".quiz-match-dd.open").forEach((w) => w.classList.remove("open"));
  if (!wasOpen) {
    wrapper.classList.add("open");
    _quizMatchShowOverlay(wrapper, qid, qi, li);
  } else {
    _quizMatchCloseOverlay();
  }
};
function _quizMatchShowOverlay(wrapper, qid, qi, li) {
  _quizMatchCloseOverlay();
  const srcMenu = wrapper.querySelector(".quiz-match-dd-menu");
  if (!srcMenu) return;
  const overlay = document.createElement("div");
  overlay.className = "quiz-match-dd-overlay";
  overlay.setAttribute("role", "listbox");
  overlay.id = "quizMatchOverlay";
  srcMenu.querySelectorAll(".quiz-match-dd-item").forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "quiz-match-dd-item" + (item.classList.contains("selected") ? " selected" : "");
    btn.setAttribute("role", "option");
    btn.setAttribute("data-d", item.getAttribute("data-d"));
    btn.innerHTML = item.innerHTML;
    btn.addEventListener("click", (e) => _quizMatchPick(qid, qi, li, parseInt(btn.getAttribute("data-d"), 10), e));
    overlay.appendChild(btn);
  });
  _quizMatchCtx = { qid, qi, li };
  document.body.appendChild(overlay);
  const btn = wrapper.querySelector(".quiz-match-dd-btn");
  const r = btn ? btn.getBoundingClientRect() : null;
  if (!r) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 6;
  const margin = 8;
  const mw = overlay.offsetWidth;
  const mh = overlay.offsetHeight;
  let top = r.bottom + gap;
  if (top + mh > vh - margin) {
    if (r.top - mh - gap >= margin) top = r.top - mh - gap;
    else top = Math.max(margin, vh - mh - margin);
  }
  let left = r.right - mw;
  if (left < margin) left = r.left;
  if (left < margin) left = margin;
  if (left + mw > vw - margin) left = vw - mw - margin;
  overlay.style.top = `${Math.round(top)}px`;
  overlay.style.left = `${Math.round(left)}px`;
}
function _quizMatchCloseOverlay() {
  if (!_quizMatchCtx) return;
  _quizMatchCtx = null;
  const o = document.getElementById("quizMatchOverlay");
  if (o) o.remove();
}
window._quizMatchPick = function(qid, qi, li, d, evt) {
  evt && evt.stopPropagation();
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  const wrapper = document.getElementById(`${qid}_q${qi}_dd${li}`);
  if (!wrapper) return;
  wrapper.querySelectorAll(".quiz-match-dd-item").forEach((item) => {
    item.classList.toggle("selected", parseInt(item.getAttribute("data-d"), 10) === d);
  });
  const chosenItem = wrapper.querySelector(`.quiz-match-dd-item[data-d="${d}"]`);
  const label = chosenItem ? (chosenItem.querySelector(".quiz-match-dd-text")?.textContent || "").trim() : "\u2014";
  const btn = wrapper.querySelector(".quiz-match-dd-btn");
  if (btn) {
    btn.textContent = label;
    btn.title = label;
  }
  const q = (qz.data.questions || [])[qi];
  const a = Array.isArray(qz.answers[qi]) ? qz.answers[qi].slice() : [];
  a[li] = typeof d === "number" ? d : null;
  qz.answers[qi] = a;
  wrapper.classList.remove("open");
  _quizMatchCloseOverlay();
  _quizUpdateProgress(qid);
  _quizPersist(qid);
};
document.addEventListener("click", (e) => {
  document.querySelectorAll(".quiz-match-dd.open").forEach((w) => {
    if (!w.contains(e.target)) w.classList.remove("open");
  });
  if (_quizMatchCtx) {
    const o = document.getElementById("quizMatchOverlay");
    if (o && !o.contains(e.target)) _quizMatchCloseOverlay();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".quiz-match-dd.open").forEach((w) => w.classList.remove("open"));
    _quizMatchCloseOverlay();
  }
});
window._quizFillInput = function(qid, qi, value) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  if (value.trim()) qz.answers[qi] = value;
  else delete qz.answers[qi];
  _quizUpdateProgress(qid);
  _quizPersist(qid);
};
window._quizEssayInput = function(qid, qi, value) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  if (value.trim()) qz.answers[qi] = value;
  else delete qz.answers[qi];
  _quizUpdateProgress(qid);
  _quizPersist(qid);
};
window._quizSubmit = function(qid) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || qz.submitted) return;
  qz.submitted = true;
  _quizApplyGrades(qid);
  _quizPersistNow(qid, state && state.convId);
};
function _quizApplyGrades(qid) {
  const qz = (window._quizzes || {})[qid];
  if (!qz) return;
  const infoSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`;
  let score = 0, autoTotal = 0, essayCount = 0;
  qz.data.questions.forEach((q, qi) => {
    const type = q.type || "mcq";
    const chosen = qz.answers[qi];
    const expEl = document.getElementById(`${qid}_exp${qi}`);
    if (type === "mcq") {
      autoTotal++;
      const correct = q.answer;
      const isCorrect = chosen === correct;
      if (isCorrect) score++;
      const questionEl = document.getElementById(`${qid}_q${qi}`);
      questionEl?.querySelectorAll(".quiz-opt").forEach((btn, oi) => {
        if (oi === correct) btn.classList.add("correct");
        else if (oi === chosen && !isCorrect) btn.classList.add("wrong");
        btn.disabled = true;
      });
      if (expEl) {
        expEl.style.display = "block";
        const correctNote = isCorrect
          ? `<span class="quiz-fill-correct-ans quiz-fill-correct-ans-ok">\u2713 Correct!</span>`
          : `<span class="quiz-fill-correct-ans">\u2713 Correct answer: <strong>${String.fromCharCode(65 + correct)}</strong></span>`;
        expEl.innerHTML = `${correctNote}${q.explanation ? `<br>${infoSvg} ${escapeHtml(q.explanation)}` : ""}`;
      }
    } else if (type === "fill") {
      autoTotal++;
      const userAns = (chosen || "").toString().trim().toLowerCase();
      const correctAns = (q.answer || "").trim().toLowerCase();
      const isCorrect = userAns === correctAns || correctAns.split("|").map((s) => s.trim()).includes(userAns);
      if (isCorrect) score++;
      const inputEl = document.getElementById(`${qid}_q${qi}_fill`);
      if (inputEl) {
        inputEl.disabled = true;
        inputEl.classList.add(isCorrect ? "quiz-fill-inline-correct" : "quiz-fill-inline-wrong");
      }
      if (expEl) {
        expEl.style.display = "block";
        const correctNote = !isCorrect ? `<span class="quiz-fill-correct-ans">\u2713 Correct answer: <strong>${escapeHtml(q.answer)}</strong></span>` : `<span class="quiz-fill-correct-ans quiz-fill-correct-ans-ok">\u2713 Correct!</span>`;
        expEl.innerHTML = `${correctNote}${q.explanation ? `<br>${infoSvg} ${escapeHtml(q.explanation)}` : ""}`;
      }
    } else if (type === "essay") {
      essayCount++;
      const textareaEl = document.getElementById(`${qid}_q${qi}_essay`);
      if (textareaEl) {
        textareaEl.disabled = true;
        textareaEl.classList.add("quiz-essay-submitted");
      }
      if (expEl) {
        expEl.style.display = "block";
        expEl.innerHTML = `${infoSvg} Your answer has been recorded. Click "Ask AI" for personalized feedback.`;
      }
    } else if (type === "multi") {
      autoTotal++;
      const correctSet = (q.answer || []).map(Number);
      const chosenSet = (chosen || []).map(Number);
      const isCorrect = correctSet.length === chosenSet.length && correctSet.every((v) => chosenSet.includes(v));
      if (isCorrect) score++;
      const questionEl = document.getElementById(`${qid}_q${qi}`);
      questionEl?.querySelectorAll(".quiz-opt--multi").forEach((btn, oi) => {
        if (correctSet.includes(oi)) btn.classList.add("correct");
        else if (chosenSet.includes(oi)) btn.classList.add("wrong");
        btn.disabled = true;
      });
      if (expEl) {
        expEl.style.display = "block";
        const letters = correctSet.map((o) => String.fromCharCode(65 + o)).join(", ");
        const note = isCorrect
          ? `<span class="quiz-fill-correct-ans quiz-fill-correct-ans-ok">\u2713 Correct!</span>`
          : `<span class="quiz-fill-correct-ans">\u2713 Correct answers: <strong>${letters}</strong></span>`;
        expEl.innerHTML = `${note}${q.explanation ? `<br>${infoSvg} ${_mdInline(renderMarkdown(q.explanation))}` : ""}`;
      }
    } else if (type === "matching") {
      autoTotal++;
      const n = Math.min((q.left || []).length, (q.right || []).length);
      const perm = q._rightPerm || (q._rightPerm = _shuffledIdx(n));
      const chSel = Array.isArray(chosen) ? chosen : [];
      let ok = 0;
      for (let li = 0; li < n; li++) {
        const ch = chSel[li];
        if (typeof ch !== "number") continue;
        if (perm.indexOf(Number(q.answer && q.answer[li])) === ch) ok++;
      }
      const isCorrect = ok === n;
      if (isCorrect) score++;
      for (let li = 0; li < n; li++) {
        const ddEl = document.getElementById(`${qid}_q${qi}_dd${li}`);
        if (!ddEl) continue;
        const correctDisp = perm.indexOf(Number(q.answer && q.answer[li]));
        const choice = Number(chSel[li]);
        ddEl.classList.add("locked");
        ddEl.classList.remove("quiz-match-correct", "quiz-match-wrong");
        if (choice === correctDisp) ddEl.classList.add("quiz-match-correct");
        else ddEl.classList.add("quiz-match-wrong");
      }
      if (expEl) {
        expEl.style.display = "block";
        const pairs = (q.left || []).slice(0, n).map((l, li) => {
          const ri = Number(q.answer && q.answer[li]);
          const letter = String.fromCharCode(65 + perm.indexOf(ri));
          return `${_mdInline(renderMarkdown(l))} \u2192 ${letter}. ${_mdInline(renderMarkdown((q.right || [])[ri] || ""))}`;
        });
        const note = isCorrect
          ? `<span class="quiz-fill-correct-ans quiz-fill-correct-ans-ok">\u2713 Correct!</span>`
          : `<span class="quiz-fill-correct-ans">\u2713 Correct pairs:</span><br>${pairs.join("<br>")}`;
        expEl.innerHTML = `${note}${q.explanation ? `<br><br>${infoSvg} ${_mdInline(renderMarkdown(q.explanation))}` : ""}`;
      }
    }
  });
  qz.score = score;
  qz.autoTotal = autoTotal;
  qz.essayCount = essayCount;
  const pct = autoTotal > 0 ? Math.round(score / autoTotal * 100) : 0;
  const grade = essayCount > 0 && autoTotal === 0 ? "\u270D\uFE0F Responses recorded!" : pct >= 80 ? "\u{1F3C6} Excellent!" : pct >= 60 ? "\u{1F44D} Good job!" : pct >= 40 ? "\u{1F4D6} Keep studying!" : "\u{1F4AA} Keep practicing!";
  const scoreText = autoTotal > 0 ? `${score}/${autoTotal}` : `${essayCount} response${essayCount !== 1 ? "s" : ""}`;
  const resultEl = document.getElementById(`${qid}_result`);
  if (resultEl) {
    resultEl.style.display = "block";
    resultEl.innerHTML = `<div class="quiz-score"><span class="quiz-score-num">${scoreText}</span><span class="quiz-score-msg">${grade}</span></div>
      <button class="quiz-ask-btn" onclick="_quizAskAI('${qid}')">Ask AI about my results</button>`;
  }
  const footer = document.getElementById(`${qid}_submit`);
  if (footer) footer.style.display = "none";
}

let _quizPersistTimer = null;
function _quizPersist(qid) {
  if (!state || !state.convId || state.isTemp) return;
  const cid = state.convId;
  clearTimeout(_quizPersistTimer);
  _quizPersistTimer = setTimeout(function() { _quizPersistNow(qid, cid); }, 400);
}
function _quizPersistNow(qid, cid) {
  if (!qid || !cid) return;
  const qz = (window._quizzes || {})[qid];
  if (!qz) return;
  const conv = getConv(cid);
  if (!conv) return;
  let found = false;
  conv.messages.forEach(function(m) {
    if (found || m.role !== "assistant" || !m.quizData || (m.quizData._id || "") !== qid) return;
    m.quizState = {
      answers: qz.answers,
      submitted: !!qz.submitted,
      score: qz.score,
      autoTotal: qz.autoTotal,
      essayCount: qz.essayCount
    };
    found = true;
  });
  if (found) upsertConv(conv);
}

function _quizRestoreState(qid) {
  const qz = (window._quizzes || {})[qid];
  if (!qz || !qz.data) return;
  qz.data.questions.forEach((q, qi) => {
    const type = q.type || "mcq";
    const a = qz.answers[qi];
    const questionEl = document.getElementById(`${qid}_q${qi}`);
    if (!questionEl || a == null) return;
    if (type === "mcq" && typeof a === "number") {
      questionEl.querySelectorAll(".quiz-opt").forEach((btn, i) => btn.classList.toggle("selected", i === a));
    } else if (type === "multi" && Array.isArray(a) && a.length) {
      questionEl.querySelectorAll(".quiz-opt--multi").forEach((btn) => {
        const oi2 = parseInt(btn.getAttribute("data-oi") || btn.id.split("_o")[1], 10);
        btn.classList.toggle("selected", a.includes(oi2));
      });
    } else if ((type === "fill" || type === "essay") && !Array.isArray(a)) {
      const el = document.getElementById(`${qid}_q${qi}` + (type === "fill" ? "_fill" : "_essay"));
      if (el) el.value = a;
    } else if (type === "matching" && Array.isArray(a)) {
      a.forEach((d, li) => {
        if (typeof d !== "number") return;
        const wrapper = document.getElementById(`${qid}_q${qi}_dd${li}`);
        if (!wrapper) return;
        wrapper.querySelectorAll(".quiz-match-dd-item").forEach((item) => {
          item.classList.toggle("selected", parseInt(item.getAttribute("data-d"), 10) === d);
        });
        const chosenItem = wrapper.querySelector(`.quiz-match-dd-item[data-d="${d}"]`);
        const label = chosenItem ? (chosenItem.querySelector(".quiz-match-dd-text")?.textContent || "").trim() : "\u2014";
        const btn = wrapper.querySelector(".quiz-match-dd-btn");
        if (btn) { btn.textContent = label; btn.title = label; }
      });
    }
  });
  _quizUpdateProgress(qid);
  if (qz.submitted) _quizApplyGrades(qid);
}
window._quizAskAI = function(qid) {
  const qz = (window._quizzes || {})[qid];
  if (!qz) return;
  const mcqFillWrong = qz.data.questions.filter((q, i) => {
    const type = q.type || "mcq";
    const chosen = qz.answers[i];
    if (type === "mcq") return chosen !== q.answer;
    if (type === "fill") {
      const ua = (chosen || "").toString().trim().toLowerCase();
      const ca = (q.answer || "").trim().toLowerCase();
      return ua !== ca && !ca.split("|").map((s) => s.trim()).includes(ua);
    }
    if (type === "multi") {
      const cs = (q.answer || []).map(Number);
      const chs = (chosen || []).map(Number);
      return cs.length !== chs.length || !cs.every((v) => chs.includes(v));
    }
    if (type === "matching") {
      const n = Math.min((q.left || []).length, (q.right || []).length);
      const perm = q._rightPerm || [];
      const chs = Array.isArray(chosen) ? chosen : [];
      for (let li = 0; li < n; li++) {
        if (perm.indexOf(Number(q.answer && q.answer[li])) !== Number(chs[li])) return true;
      }
      return false;
    }
    return false;
  });
  const essays = qz.data.questions.map((q, i) => q.type === "essay" ? { q: q.q, a: qz.answers[i] || "", rubric: q.rubric } : null).filter(Boolean);
  let prompt = `I just completed the quiz "${qz.data.title}".`;
  if (qz.autoTotal > 0) prompt += ` I scored ${qz.score}/${qz.autoTotal} on auto-graded questions.`;
  if (mcqFillWrong.length > 0) prompt += ` I got these wrong: ${mcqFillWrong.map((q) => `"${q.q}"`).join(", ")}. Can you explain them?`;
  else if (qz.autoTotal > 0) prompt += " I got all auto-graded questions right!";
  if (essays.length > 0) {
    prompt += "\n\nPlease review my essay answers:\n";
    essays.forEach((e) => {
      prompt += `
Q: "${e.q}"
My answer: "${e.a}"${e.rubric ? `
(Rubric: ${e.rubric})` : ""}`;
    });
    prompt += "\nPlease give me feedback.";
  }
  prompt += "\n\n[IMPORTANT: Only provide explanations and essay feedback for the above. Do NOT generate a new quiz. Do NOT generate or edit an image. No <quiz> tags. No [GENERATE_IMAGE:...] or [EDIT_IMAGE:...] tags. Just a plain helpful response.]";

  handleSend({ silent: true, silentText: prompt });
};
function openMemoriesModal() {
  renderMemoriesModal();
  openModal("memoriesModal");
}
function renderMemoriesModal() {
  const list = document.getElementById("memoriesList");
  if (!list) return;
  const mems = loadMemories();
  list.innerHTML = "";
  if (mems.length === 0) {
    list.innerHTML = '<div class="memories-empty"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.5"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg><p>No memories saved yet</p><small>Ask EmeraldBot to remember something about you.</small></div>';
    return;
  }
  const _frag = document.createDocumentFragment();
  mems.forEach((m) => {
    const _item = document.createElement("div");
    _item.className = "memory-item"; _item.id = "mem_" + m.id;
    const _content = document.createElement("div"); _content.className = "memory-item-content";
    const _txt = document.createElement("div"); _txt.className = "memory-item-text"; _txt.style.whiteSpace = "pre-wrap"; _txt.textContent = m.text;
    const _meta = document.createElement("div"); _meta.className = "memory-item-meta"; _meta.textContent = new Date(m.createdAt).toLocaleDateString();
    _content.appendChild(_txt); _content.appendChild(_meta); _item.appendChild(_content);
    const _btns = document.createElement("div"); _btns.className = "memory-item-btns";
    const _editBtn = document.createElement("button"); _editBtn.className = "memory-item-btn memory-item-edit"; _editBtn.title = "Edit memory";
    _editBtn.addEventListener("click", () => editMemory(m.id));
    _editBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>';
    const _delBtn = document.createElement("button"); _delBtn.className = "memory-item-btn memory-item-del"; _delBtn.title = "Delete memory";
    _delBtn.addEventListener("click", () => deleteMemory(m.id));
    _delBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
    _btns.appendChild(_editBtn); _btns.appendChild(_delBtn); _item.appendChild(_btns);
    _frag.appendChild(_item);
  });
  list.appendChild(_frag);
}
function clearAllMemories() {
  saveMemories([]);
  renderMemoriesModal();
  showToast("\u2713 All memories cleared");
}
function confirmClearAllChats() {
  openModal("clearChatsModal");
}
function clearAllChats() {
  saveConvs([]);
  saveLib([]);
  window._quizzes = {};
  Object.keys(_convPanelState).forEach((k) => delete _convPanelState[k]);
  state.convId = null;
  state.isTemp = false;
  state.tempHistory = [];
  state.attachments = [];
  _coworkResetDraftState();
  closeCoworkWorkspace();
  const btn = $("tempChatBtn");
  if (btn) btn.classList.remove("active");
  const badge = $("tempBadge");
  if (badge) badge.style.display = "none";
  renderSidebar();
  showWelcome();
  closeModal("clearChatsModal");
  closeModal("settingsModal");
  showToast("\u2713 All chats & memories cleared");
}

const SHARE_APP_TAG = "emeraldbotaichat";
const SHARE_FORMAT_VERSION = 1;
const SHARE_HASH_PREFIX = "#import=";

const _SHARE_BLOCKED_KEYS =  new Set(["__proto__", "constructor", "prototype"]);

let _shareLastURL = "";

function _shareBytesToB64Url(bytes) {
  let bin = "";
  const CHUNK = 32768;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function _shareB64UrlToBytes(str) {
  const b64 = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 ? "=".repeat(4 - b64.length % 4) : "";
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function _shareCompress(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) {

    return null;
  }
}
async function _shareDecompress(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser can't unpack that share link.");
  }
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) {
    throw new Error("The share link data is corrupted and could not be read.");
  }
}
async function _shareEncode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  const zipped = await _shareCompress(bytes);

  return zipped && zipped.length < bytes.length
    ? "z" + _shareBytesToB64Url(zipped)
    : "r" + _shareBytesToB64Url(bytes);
}
async function _shareDecode(encoded) {
  const s = String(encoded || "").trim();
  if (!s) throw new Error("That share link is empty.");
  const marker = s.charAt(0);
  const body = s.slice(1);
  let bytes;
  if (marker === "z") bytes = await _shareDecompress(_shareB64UrlToBytes(body));
  else if (marker === "r") bytes = _shareB64UrlToBytes(body);
  else throw new Error("This does not look like an EmeraldBot share link.");
  let obj;
  try {
    obj = JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) {
    throw new Error("The share link data is corrupted and could not be read.");
  }
  return obj;
}

function _shareExtractEncoded(raw) {
  let s = String(raw || "").trim();
  const at = s.indexOf(SHARE_HASH_PREFIX);
  if (at >= 0) s = s.slice(at + SHARE_HASH_PREFIX.length);
  s = s.replace(/\s+/g, "");
  if (!s) throw new Error("Paste a share link first.");
  return s;
}
function _shareBuildURL(encoded) {
  const url = new URL(location.origin + location.pathname);
  url.hash = SHARE_HASH_PREFIX + encoded;
  return url.toString();
}

function stripJsoncComments(text) {

  let out = "";
  let i = 0;
  let inString = false;
  let stringDelim = "";
  const len = text.length;
  while (i < len) {
    const ch = text[i];
    const next = text[i + 1];
    if (inString) {
      out += ch;
      if (ch === "\\") {
        if (i + 1 < len) { out += next; i += 2; continue; }
      }
      if (ch === stringDelim) inString = false;
      i++;
      continue;
    }
    if (ch === "\"" || ch === "'") {
      inString = true;
      stringDelim = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < len && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}
function parseShareFile(text) {
  let data;
  try {
    data = JSON.parse(stripJsoncComments(text));
  } catch (err) {
    throw new Error("The file is not a valid .emeraldcore chat file. " + err.message);
  }
  if (!data || typeof data !== "object") {
    throw new Error("The file does not contain a chat object.");
  }
  if (data.convs && !Array.isArray(data.convs)) {
    throw new Error("The file is missing a \"convs\" array — it may be a different kind of file.");
  }
  return data;
}

function _shareScrub(value, depth) {
  if (depth > 40) return null;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => _shareScrub(v, depth + 1));
  const out = {};
  for (const key of Object.keys(value)) {
    if (_SHARE_BLOCKED_KEYS.has(key)) continue;
    safeSetProp(out, key, _shareScrub(value[key], depth + 1));
  }
  return out;
}
function _shareNormalizeConv(raw) {
  const now = Date.now();
  const created = Number(raw.createdAt);
  const updated = Number(raw.updatedAt);
  const conv = {
    id: typeof raw.id === "string" ? raw.id : "",
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "Untitled",
    createdAt: Number.isFinite(created) && created > 0 ? created : now,
    updatedAt: Number.isFinite(updated) && updated > 0 ? updated : (Number.isFinite(created) && created > 0 ? created : now),
    isTemp: false,
    messages: []
  };
  if (Array.isArray(raw.messages)) {
    for (const m of raw.messages) {
      if (!m || typeof m !== "object" || (m.role !== "user" && m.role !== "assistant")) continue;
      conv.messages.push(m);
    }
  }

  if (raw._editBranches && typeof raw._editBranches === "object") {
    conv._editBranches = raw._editBranches;
  }
  return conv;
}
function _shareBuildPayload(convIds) {
  const wanted = new Set(convIds);
  const convs = loadConvs()
    .filter((c) => c && !c.isTemp && wanted.has(c.id))
    .map(_shareNormalizeConv);
  return {
    v: SHARE_FORMAT_VERSION,
    app: SHARE_APP_TAG,
    exportedAt: Date.now(),
    convs
  };
}

async function shareConversations(ids) {
  const list = Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  if (!list.length) {
    showToast("⚠ Nothing to share", "error");
    return;
  }
  try {
    const payload = _shareBuildPayload(list);
    if (!payload.convs.length) {
      showToast("⚠ Nothing to share", "error");
      return;
    }
    _showShareModal(_shareBuildURL(await _shareEncode(payload)));
  } catch (err) {
    showToast(`⚠ Could not build the share link: ${err.message || "unknown error"}`, "error");
  }
}
function shareConversation(id) {
  if (!id) return;
  shareConversations([id]);
}
function _showShareModal(url) {
  const el = $("shareModal");
  const input = $("shareLinkInput");
  if (!el || !input) return;

  _shareLastURL = url;
  input.value = url;
  openModal("shareModal");
  try { input.focus(); input.select(); } catch (e) {}
}
async function copyShareLink() {
  const input = $("shareLinkInput");
  const url = (input && input.value) || _shareLastURL;
  if (!url) {
    showToast("⚠ There is no link to copy", "error");
    return;
  }
  if (await safeCopy(url)) {
    showToast(`${_aiSvgLink} Link copied to clipboard`);
    closeModal("shareModal");
    return;
  }

  showToast("⚠ Copy blocked — select the link and copy manually", "error");
  if (input) { input.focus(); input.select(); }
}

function _shareFingerprint(payload) {
  let text;
  try {
    text = JSON.stringify(payload);
  } catch (e) {
    return "";
  }
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}
function _shareImportPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("That does not contain any chat data.");
  }
  if (payload.app && payload.app !== SHARE_APP_TAG) {
    throw new Error("That link was created by a different EmeraldCore app.");
  }
  if (!Array.isArray(payload.convs)) {
    throw new Error("That file is missing a \"convs\" array — it may be a different kind of file.");
  }
  const fp = _shareFingerprint(payload);
  const existing = loadConvs();

  if (fp && existing.some((c) => c && c._shareKey === fp)) {
    return { skipped: true, added: 0, firstId: null, titles: [] };
  }
  const takenIds = new Set(existing.map((c) => c && c.id).filter(Boolean));
  const freshId = () => {
    let id = genChatId();
    let guard = 0;
    while (takenIds.has(id) && guard++ < 64) id = genChatId();
    takenIds.add(id);
    return id;
  };
  const added = [];
  for (const rawConv of payload.convs) {
    if (!rawConv || typeof rawConv !== "object") continue;
    const conv = _shareNormalizeConv(_shareScrub(rawConv, 0));
    if (!conv.messages.length) continue;
    conv.id = freshId();
    if (fp) conv._shareKey = fp;
    conv._sharedAt = Date.now();
    added.push(conv);
  }
  if (!added.length) {
    throw new Error("That share link doesn't contain any chats with messages.");
  }

  saveConvs(added.concat(existing));
  renderSidebar();
  if (_storeMeterTimer) _refreshStorageMeter();
  return { skipped: false, added: added.length, firstId: added[0].id, titles: added.map((c) => c.title) };
}
async function _shareImportEncoded(encoded) {
  return _shareImportPayload(await _shareDecode(encoded));
}

function _shareFinishImport(res) {
  closeModal("importModal");
  if (res.firstId) loadConversation(res.firstId);
  _showImportedModal(res);
}
function _shareReportSkip() {
  closeModal("importModal");
  showToast(`${_aiSvgLink} These chats are already in your history`);
}

function _showImportedModal(res) {
  const el = $("shareImportedModal");
  const msg = $("shareImportedMessage");
  if (!el || !msg) return;
  msg.textContent = "";
  if (res.added === 1) {
    msg.append("Added to your collection: ");
    const strong = document.createElement("strong");
    strong.textContent = res.titles[0] || "Untitled";
    msg.append(strong);
  } else {
    msg.textContent = `Added ${res.added} chats to your collection.`;
  }
  openModal("shareImportedModal");
}
function _shareErrorText(err, fallback) {
  return err && err.message ? err.message : fallback;
}
function _shareClearHash() {
  try {
    if (!location.hash) return;
    history.replaceState({}, document.title, location.pathname + location.search);
  } catch (e) {}
}
async function _shareAutoImportFromHash() {
  let hash = "";
  try { hash = location.hash || ""; } catch (e) { return; }
  if (hash.indexOf(SHARE_HASH_PREFIX) !== 0) return;
  const encoded = _shareExtractEncoded(hash);

  _shareClearHash();
  try {
    const res = await _shareImportEncoded(encoded);
    if (res.skipped) {
      _shareReportSkip();
      return;
    }
    _shareFinishImport(res);
  } catch (err) {
    _showImportError(_shareErrorText(err, "That share link could not be opened."), (location.origin + location.pathname) + SHARE_HASH_PREFIX + encoded);
  }
}
function _showImportError(message, rawText) {
  const el = $("importModal");
  if (!el) {
    showToast(`⚠ ${message}`, "error");
    return;
  }
  closeModal("settingsModal");
  const input = $("importLinkInput");
  if (input && rawText) input.value = rawText;
  _setImportStatus(message, true);
  openModal("importModal");
}
function _setImportStatus(message, isError) {
  const el = $("importStatus");
  if (!el) return;
  if (!message) {
    el.style.display = "none";
    el.textContent = "";
    el.classList.remove("share-status--error");
    return;
  }
  el.textContent = message;
  el.classList.toggle("share-status--error", !!isError);
  el.style.display = "block";
}
function openImportModal() {
  closeModal("settingsModal");
  const input = $("importLinkInput");
  if (input) input.value = "";
  _setImportStatus("", false);
  openModal("importModal");
}
async function importChatsFromInput() {
  const input = $("importLinkInput");
  const raw = input ? input.value : "";
  _setImportStatus("Importing…", false);
  try {
    const res = await _shareImportEncoded(_shareExtractEncoded(raw));
    if (res.skipped) {
      _shareReportSkip();
      return;
    }
    _shareFinishImport(res);
  } catch (err) {
    _setImportStatus(_shareErrorText(err, "That share link could not be opened."), true);
  }
}
function handleShareFileImport(input) {
  const file = input.files && input.files[0];

  input.value = "";
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".emeraldcore") && !lower.endsWith(".json")) {
    _setImportStatus("Only .emeraldcore and .json chat files can be imported.", true);
    return;
  }
  _setImportStatus(`Reading ${file.name}…`, false);
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const res = _shareImportPayload(parseShareFile(String(ev.target.result || "")));
      if (res.skipped) {
        _shareReportSkip();
        return;
      }
      _shareFinishImport(res);
    } catch (err) {
      _setImportStatus(_shareErrorText(err, "That file could not be read."), true);
    }
  };
  reader.onerror = () => {
    _setImportStatus("Could not read the selected file.", true);
  };
  reader.readAsText(file);
}

function _renderCachedImageSearchResults(aiDiv, cacheMap) {
    if (!cacheMap || typeof cacheMap !== 'object') return;
    const placeholders = aiDiv.querySelectorAll(".web-image-searching");
    placeholders.forEach(el => {
        const query = el.dataset.imgSearch;
        if (!query) return;
        const safeKey = String(query).replace(/^(__proto__|constructor|prototype)$/, '_$1');
        if (cacheMap[safeKey]) {
            const { url, alt } = cacheMap[safeKey];
            el.classList.remove("web-image-searching");
            el.classList.add("web-image-loaded");
            el.dataset.webImg = "1";
            el.innerHTML = '<img class="web-image" src="' + escapeHtmlAttr(url) + '" alt="' + escapeHtmlAttr(alt || "Image") + '" loading="lazy">';
        }
    });
}
function appendStoredAIMessage(m) {
  const rawText = m.text || "";
  let displayText = _stripMemoryTags(rawText).replace(/\[GENERATE_IMAGE:\s*[^\]]+\]/g, "").replace(/\[EDIT_IMAGE:\s*[^\]]+\]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  displayText = _stripThinkingPreamble(displayText).replace(/^\s+/, "");
  const hasMemory = m.hasMemory || /\[MEMORY:/.test(rawText) || /\[MEMORY\]/.test(rawText);
  let quizData = m.hasQuiz && m.quizData ? m.quizData : null;
  let beforeQuiz = "";
  let afterQuiz = "";
  let quizParseFailed = false;
  if (quizData) {
    beforeQuiz = m.quizTextBefore !== void 0 ? m.quizTextBefore : "";
    afterQuiz = m.quizTextAfter || "";
  } else {
    const _qr = _extractQuiz(displayText);
    if (_qr.quizData || _qr.parseFailed) {
      quizData = _qr.quizData;
      beforeQuiz = _qr.before;
      afterQuiz = _qr.after;
      quizParseFailed = _qr.parseFailed;
      displayText = _qr.before;
    }
  }
  let esAppData = m.hasEsApp && m.esAppData ? m.esAppData : null;
  let beforeApp = "";
  let afterApp = "";
  let appParseFailed = false;
  if (esAppData) {
    beforeApp = m.esAppTextBefore !== void 0 ? m.esAppTextBefore : "";
    afterApp = m.esAppTextAfter || "";
  } else if (!quizData && !quizParseFailed) {
    const _ar = _extractEmeraldApp(displayText);
    if (_ar.appData || _ar.parseFailed) {
      esAppData = _ar.appData;
      beforeApp = _ar.before;
      afterApp = _ar.after;
      appParseFailed = _ar.parseFailed;
      displayText = _ar.before;
    }
  }
  let askData = null;
  let beforeAsk = "";
  let afterAsk = typeof m.askTextAfter === "string" ? m.askTextAfter : "";
  let askParseFailed = false;
  let askCards = Array.isArray(m.askCards) ? m.askCards.filter((c) => c && c.data) : [];
  try {
    const _liveConv = state.convId ? getConv(state.convId) : null;
    if (_liveConv && _liveConv.cowork && Array.isArray(_liveConv.cowork.askCards) && m.id && m.id === _liveConv.cowork.runningMsgId) {
      for (const c of _liveConv.cowork.askCards) {
        if (!c || !c.data) continue;
        if (!c.msgId) c.msgId = m.id;
        if (c.msgId === m.id && !askCards.some((x) => x && x.id === c.id)) askCards.push(c);
      }
    }
  } catch (_) {}
  if (!quizData && !quizParseFailed && !esAppData && !appParseFailed) {
    const _arAsk = _extractAsk(displayText);
    if (_arAsk.askData || _arAsk.parseFailed) {
      askData = _arAsk.askData;
      beforeAsk = _arAsk.before;
      if (_arAsk.after) afterAsk = _arAsk.after;
      askParseFailed = _arAsk.parseFailed;
      displayText = _arAsk.before;
      if (askData && !askCards.length) {
        const card = { id: _nextAskUid(), kind: "chat", data: askData, answers: {}, submitted: false, msgId: m.id || null, convId: state.convId || null };
        askCards = [card];
        try { m.askCards = [card]; } catch (_) {}
      }
    }
  }
  const _initText = (quizData || quizParseFailed) ? beforeQuiz : ((esAppData || appParseFailed) ? beforeApp : ((askData || askParseFailed) ? beforeAsk : displayText));
  const _initHTML = m.isError ? `<span class="md-error">${escapeHtml(_initText)}</span>` : _initText ? renderMarkdown(_initText) : "";
  const div = document.createElement("div");
  div.className = "message";
  div.dataset.ai = "1";
  div.dataset.msgId = m.id || genId();
  if (m.modelId) div.dataset.modelId = m.modelId;
  if (m.modelName) div.dataset.modelName = m.modelName;
  if (m.imageModelId) div.dataset.imageModelId = m.imageModelId;
  if (m.imageModelName) div.dataset.imageModelName = m.imageModelName;
  if (m._regenBranchRef) div.dataset.regenBranchRef = m._regenBranchRef;
  if (m._editBranchRef) div.dataset.branchRef = m._editBranchRef;
  div.innerHTML = `
    <div class="message-avatar ai"><img src="/assets/images/favicon.webp" alt="EmeraldBot"></div>
    <div class="message-body">
      <div class="message-sender">EmeraldBot</div>
      <div class="message-text md-content"${_initText ? "" : ' style="display:none"'}>${_initHTML}</div>
    </div>`;

  const _hasCoworkActivity = !!(m.coworkActivity && Array.isArray(m.coworkActivity.entries) && m.coworkActivity.entries.length);
  if (_hasCoworkActivity) renderStoredCoworkActivity(div, m.coworkActivity);
  const _storedThinking = m.thinking || m.reasoning;
  if (!_hasCoworkActivity && _storedThinking && typeof _storedThinking === "string" && _storedThinking.trim()) {
    const _rb = document.createElement("div");
    _rb.innerHTML = thinkingBlockHTML(true, m.thinkingMs);
    const block = _rb.firstElementChild;
    if (Number(m.thinkingMs) > 0) block.dataset.durationMs = String(m.thinkingMs);
    block.querySelector(".thinking-text").innerHTML = renderMarkdown(_storedThinking);
    block.dataset.thinkingRaw = _storedThinking;
    div.querySelector(".message-text").insertAdjacentElement("beforebegin", block);
  }
  if (!_hasCoworkActivity && m.codeExec && typeof m.codeExec === "object") {
    renderStoredCodeExecBlock(div, m.codeExec, m.codeExecMs);
  }
  if (hasMemory) {
    const badge = document.createElement("div");
    badge.className = "memory-badge";
    badge.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg> Updated memory';
    div.querySelector(".message-sender").insertAdjacentElement("afterend", badge);
  }
  if (quizData) {

    const _rawQid = quizData._id || "quiz_" + (m.id || genId());
    const qid = _rawQid.replace(/[^a-zA-Z0-9_-]/g, "_");
    quizData._id = qid;
    window._quizzes = window._quizzes || {};
    if (!window._quizzes[qid]) {
      const _st = m.quizState || null;
      window._quizzes[qid] = {
        data: quizData,
        answers: (_st && _st.answers && typeof _st.answers === "object") ? _st.answers : {},
        submitted: !!(_st && _st.submitted),
        score: _st && typeof _st.score === "number" ? _st.score : 0,
        autoTotal: _st && typeof _st.autoTotal === "number" ? _st.autoTotal : 0,
        essayCount: _st && typeof _st.essayCount === "number" ? _st.essayCount : 0
      };
    }
    const cardEl = document.createElement("div");
    cardEl.innerHTML = quizCardHTML(qid, quizData);
    const textEl = div.querySelector(".message-text");
    textEl.insertAdjacentElement("afterend", cardEl.firstElementChild);
    if (afterQuiz) {
      const afterEl = document.createElement("div");
      afterEl.className = "message-text md-content";
      afterEl.style.marginTop = "8px";
      afterEl.innerHTML = renderMarkdown(afterQuiz);
      textEl.nextElementSibling.insertAdjacentElement("afterend", afterEl);
    }
  } else if (quizParseFailed) {
    const errCard = document.createElement("div");
    errCard.innerHTML = quizErrorCardHTML();
    div.querySelector(".message-text").insertAdjacentElement("afterend", errCard.firstElementChild);
  }
  if (esAppData) {
    renderEsAppCard(div.querySelector(".message-text"), esAppData, afterApp, m.id || genId(), m.esAppFileId || null);
  } else if (appParseFailed) {
    renderEsAppErrorCard(div.querySelector(".message-text"));
  }
  if (askCards.length) {
    const _askTextEl = div.querySelector(".message-text");
    let _askAnchor = _askTextEl;
    for (const card of askCards) {
      if (!card.id) card.id = _nextAskUid();
      const _kind = card.kind === "cowork" ? "cowork" : "chat";
      if (!card.kind) card.kind = _kind;
      if (!card.convId) card.convId = state.convId || null;
      const el = renderAskCardElement(card, { msgId: m.id || div.dataset.msgId, kind: _kind });
      if (!el) continue;
      _askAnchor.insertAdjacentElement("afterend", el);
      _askAnchor = el;
    }
    if (afterAsk) {
      const afterEl = document.createElement("div");
      afterEl.className = "message-text md-content";
      afterEl.style.marginTop = "8px";
      afterEl.innerHTML = renderMarkdown(afterAsk);
      _askAnchor.insertAdjacentElement("afterend", afterEl);
    }
  } else if (askParseFailed) {
    const errCard = document.createElement("div");
    errCard.innerHTML = askErrorCardHTML();
    div.querySelector(".message-text").insertAdjacentElement("afterend", errCard.firstElementChild);
  }
  if (m.fileEdit && m.fileEdit.ok) renderFileEditBadge(div, m.fileEdit);
  div.querySelector(".message-body").appendChild(buildMessageActionsEl(m.id || genId()));
  const _artifactFiles = _coworkArtifactFilesForMsg(m, state.convId || "");
  if (_artifactFiles.length) _appendCoworkFilesToBubble(div, state.convId || "", _artifactFiles);
  if (state.convId) _coworkLinkifyWorkspaceFiles(div, state.convId);
  if (m.coworkIncomplete) {
    const _cb = document.createElement("button");
    _cb.className = "cowork-continue-btn";
    _cb.textContent = "Continue task";
    _cb.addEventListener("click", () => _coworkContinueFromMsg());
    div.querySelector(".message-body").appendChild(_cb);
  }
  const _imgDataSafe = m.imageData ? _safeMediaSrc(m.imageData, "image") : '';
  if (m.imageData && _imgDataSafe) {
    const wrapper = buildImageResultEl({
      dataUrl: _imgDataSafe,
      alt: m.imagePrompt ? escapeHtmlAttr(m.imagePrompt.slice(0, 80)) : "",
      downloadName: "emeraldbot-image.png",
    });
    insertBeforeMessageActions(div.querySelector(".message-body"), wrapper);
  }

  if (!m.isError) insertSuggestionsEl(div.querySelector(".message-body"), m.suggestions || _extractSuggestions(m.text));
  const typingEl = $("typingIndicator");
  $("messagesArea").insertBefore(div, typingEl);

  if (m.imageSearchCache && Object.keys(m.imageSearchCache).length) {
    _renderCachedImageSearchResults(div, m.imageSearchCache);
  } else {

    processImageSearchTags(div, state.convId, m.id);
  }

  if (m.sources && Array.isArray(m.sources) && m.sources.length) {
    renderCitations(div, m.sources);

    _stripSourcesFromHTML(div.querySelector(".message-text"));
  }
  return div;
}
const _ASK_DEFAULT_TITLE = "Confirm Preferences";
const _ASK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8"/><path d="M8 13h5"/></svg>';
let _askUidSeq = 0;
function _nextAskUid() {
  _askUidSeq++;
  return "ask_" + Date.now().toString(36) + "_" + _askUidSeq.toString(36) + "_" + genId();
}
function _askNormId(raw, idx, used) {
  let id = String(raw == null ? "" : raw).trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  if (!id) id = "q" + (idx + 1);
  if (id.length > 48) id = id.slice(0, 48);
  let base = id, n = 2;
  while (used.has(id)) { id = base + "_" + n; n++; }
  used.add(id);
  return id;
}
function _askNormalizeData(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawQs = Array.isArray(raw.questions) ? raw.questions : (Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []));
  const used = new Set();
  const questions = [];
  for (let i = 0; i < rawQs.length && questions.length < 8; i++) {
    const q = rawQs[i];
    if (!q || typeof q !== "object") continue;
    const labelRaw = String(q.label || q.title || q.name || q.q || q.question || "").trim().slice(0, 80);
    let question = String(q.question || q.prompt || q.help || q.description || "").trim().slice(0, 300);
    if (question === labelRaw) question = "";
    let options = Array.isArray(q.options) ? q.options : (Array.isArray(q.choices) ? q.choices : []);
    options = options.map((o) => (o && typeof o === "object" ? (o.label || o.text || o.value || "") : o))
      .map((s) => String(s == null ? "" : s).trim().slice(0, 120))
      .filter(Boolean);
    const seenOpts = new Set();
    options = options.filter((o) => { const k = o.toLowerCase(); if (seenOpts.has(k)) return false; seenOpts.add(k); return true; }).slice(0, 12);
    if (!options.length) continue;
    if (!labelRaw && !question) continue;
    const typeRaw = String(q.type || "").toLowerCase();
    const multi = !!(q.multi || q.multiple || q.multiSelect || q.type === "multi" || typeRaw === "multiple" || typeRaw === "multi-select" || typeRaw === "checkbox");
    const allowOther = !multi && !!(q.allowOther || q.allow_other || q.allowText || q.allowCustom || q.custom || q.other);
    questions.push({
      id: _askNormId(q.id || q.key || labelRaw, i, used),
      label: (labelRaw || ("Question " + (questions.length + 1))).slice(0, 80),
      question: question,
      options: options,
      multi: multi,
      allowOther: allowOther,
    });
  }
  if (!questions.length) return null;
  return {
    title: String(raw.title || raw.heading || _ASK_DEFAULT_TITLE).trim().slice(0, 100) || _ASK_DEFAULT_TITLE,
    description: String(raw.description || raw.subtitle || "").trim().slice(0, 300),
    questions: questions,
  };
}
function _askParseJson(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/^```(?:json|JSON)?\s*/, "").replace(/\s*```$/, "");
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first >= 0 && last > first) s = s.slice(first, last + 1);
  try { return JSON.parse(s); } catch (_) {}
  try {
    const fixed = s.replace(/,\s*([}\]])/g, "$1").replace(/'/g, '"').replace(/(?<=[{,])\s*(\w+)\s*:/g, '"$1":').replace(/:\s*undefined/g, ":null").replace(/:\s*NaN/g, ":0");
    return JSON.parse(fixed);
  } catch (_) {}
  try { return _aggressiveJSONExtract(s); } catch (_) {}
  return null;
}
function _extractAsk(text) {
  const src = String(text || "");
  const m = src.match(/<ask(?:\s[^>]*)?>([\s\S]+?)<\/ask\s*>/) || src.match(/<ask(?:\s[^>]*)?>([\s\S]+)$/);
  if (!m) return { before: src, after: "", askData: null, parseFailed: false };
  const start = src.search(/<ask(?:\s[^>]*)?>/i);
  const before = src.slice(0, start).trim();
  const after = src.slice(start + m[0].length).trim();
  const parsed = _askParseJson(m[1]);
  const askData = _askNormalizeData(parsed);
  if (!askData) return { before: before, after: after, askData: null, parseFailed: true };
  return { before: before, after: after, askData: askData, parseFailed: false };
}
function askLoadingCardHTML() {
  return `<div class="ask-card ask-card--loading"><div class="ask-card-head"><span class="ask-card-icon">${_ASK_ICON_SVG}</span><span class="ask-card-title">Preparing questions…</span></div></div>`;
}
function askErrorCardHTML() {
  return `<div class="ask-card ask-card--error"><div class="ask-card-head"><span class="ask-card-icon">${_ASK_ICON_SVG}</span><span class="ask-card-title">Couldn't display questions</span></div></div>`;
}
function askCardHTML(card) {
  const data = (card && card.data) || {};
  const answers = (card && card.answers) || {};
  const submitted = !!(card && card.submitted);
  const cancelled = !!(card && card.cancelled) && !submitted;
  const locked = submitted || cancelled;
  const qs = Array.isArray(data.questions) ? data.questions : [];
  const items = qs.map((q, qi) => {
    const rawAns = answers[q.id];
    const picked = q.multi ? (Array.isArray(rawAns) ? rawAns : []) : (typeof rawAns === "string" ? [rawAns] : []);
    const customVal = (!q.multi && typeof rawAns === "string" && !q.options.includes(rawAns)) ? rawAns : "";
    const opts = q.options.map((o, oi) => {
      const sel = picked.includes(o);
      return `<button type="button" class="ask-opt${sel ? " selected" : ""}" data-qi="${qi}" data-oi="${oi}" aria-pressed="${sel ? "true" : "false"}"${locked ? " disabled" : ""}>${escapeHtml(o)}</button>`;
    }).join("");
    return `<div class="ask-item" data-ask-qi="${qi}">
      <div class="ask-item-head"><span class="ask-item-label">${escapeHtml(q.label)}</span><span class="ask-item-badge">${q.multi ? "Multiple" : "Single"}</span></div>
      ${q.question ? `<div class="ask-item-question">${escapeHtml(q.question)}</div>` : ""}
      <div class="ask-options">${opts}</div>
      ${q.allowOther ? `<input type="text" class="ask-other" data-qi="${qi}" placeholder="Or type your own answer…" value="${escapeHtmlAttr(customVal)}" autocomplete="off"${locked ? " disabled" : ""}>` : ""}
    </div>`;
  }).join("");
  return `<div class="ask-card${submitted ? " ask-card--submitted" : cancelled ? " ask-card--cancelled" : ""}" data-ask-card="${escapeHtmlAttr(String(card && card.id || ""))}">
    <div class="ask-card-head"><span class="ask-card-icon">${_ASK_ICON_SVG}</span><span class="ask-card-title">${escapeHtml(data.title || _ASK_DEFAULT_TITLE)}</span></div>
    ${data.description ? `<div class="ask-card-desc">${escapeHtml(data.description)}</div>` : ""}
    <div class="ask-card-items">${items}</div>
    <div class="ask-card-foot">${submitted ? '<span class="ask-sent">Answers sent</span>' : cancelled ? '<span class="ask-sent">Not answered</span>' : '<button type="button" class="ask-submit" disabled>Continue</button>'}</div>
  </div>`;
}
function _askCollectAnswers(cardEl, data) {
  const answers = {};
  const qs = (data && Array.isArray(data.questions)) ? data.questions : [];
  qs.forEach((q, qi) => {
    const item = cardEl.querySelector('.ask-item[data-ask-qi="' + qi + '"]');
    if (!item) return;
    if (q.multi) {
      const picked = [...item.querySelectorAll(".ask-opt.selected")].map((b) => b.textContent.trim()).filter(Boolean);
      if (picked.length) answers[q.id] = picked;
    } else {
      let val = "";
      if (q.allowOther) {
        const inp = item.querySelector(".ask-other");
        if (inp && inp.value.trim()) val = inp.value.trim().slice(0, 200);
      }
      if (!val) {
        const sel = item.querySelector(".ask-opt.selected");
        if (sel) val = sel.textContent.trim();
      }
      if (val) answers[q.id] = val;
    }
  });
  return answers;
}
function _askIsComplete(data, answers) {
  const qs = (data && Array.isArray(data.questions)) ? data.questions : [];
  if (!qs.length) return false;
  return qs.every((q) => {
    const a = answers ? answers[q.id] : null;
    if (Array.isArray(a)) return a.length > 0;
    return typeof a === "string" && a.trim().length > 0;
  });
}
function _askRefreshSubmit(cardEl, data) {
  if (!cardEl || cardEl.dataset.askSubmitted === "1") return;
  const btn = cardEl.querySelector(".ask-submit");
  if (!btn) return;
  btn.disabled = !_askIsComplete(data, _askCollectAnswers(cardEl, data));
}
function _askMarkSubmitted(cardEl, card) {
  if (!cardEl) return;
  cardEl.dataset.askSubmitted = "1";
  cardEl.classList.add("ask-card--submitted");
  cardEl.querySelectorAll(".ask-opt, .ask-other, .ask-submit").forEach((el) => { el.disabled = true; });
  const foot = cardEl.querySelector(".ask-card-foot");
  if (foot) foot.innerHTML = '<span class="ask-sent">Answers sent</span>';
}
function _askAnswersText(data, answers) {
  const qs = (data && Array.isArray(data.questions)) ? data.questions : [];
  return qs.map((q) => {
    const a = answers ? answers[q.id] : null;
    const val = Array.isArray(a) ? a.join(", ") : String(a == null ? "" : a);
    return q.label + ": " + (val || "(skipped)");
  }).join("\n");
}
function _askAnswersPrompt(data, answers) {
  return "Here are my answers to your questions:\n" + _askAnswersText(data, answers);
}
function _askHistoryText(card) {
  if (!card || !card.data) return "";
  const data = card.data;
  const qs = Array.isArray(data.questions) ? data.questions : [];
  const qText = qs.map((q) => `- ${q.label}${q.question ? " (" + q.question + ")" : ""}: ${q.options.join(" | ")}`).join("\n");
  let out = `[Clarifying questions: ${data.title || _ASK_DEFAULT_TITLE}]\n${qText}`;
  if (card.submitted && card.answers && Object.keys(card.answers).length) out += `\n[User answers]\n${_askAnswersText(data, card.answers)}`;
  return out;
}
async function _askDefaultChatSubmit(answers, card, opts, cardEl) {
  if (state.isStreaming) {
    try { showToast(_aiSvgWarn + " Please wait — the AI is still responding."); } catch (_) {}
    return false;
  }
  const convId = (card && card.convId) || state.convId;
  if (card && card.convId && state.convId && card.convId !== state.convId) {
    try { showToast(_aiSvgWarn + " Go back to that chat to continue."); } catch (_) {}
    return false;
  }
  card.answers = answers;
  card.submitted = true;
  const conv = (!state.isTemp && convId) ? getConv(convId) : null;
  const msgId = (opts && opts.msgId) || card.msgId || null;
  if (conv && msgId) {
    const msg = (conv.messages || []).find((m) => m.id === msgId);
    if (msg) {
      if (!Array.isArray(msg.askCards)) msg.askCards = [];
      const idx = msg.askCards.findIndex((c) => c && c.id === card.id);
      if (idx >= 0) msg.askCards[idx] = Object.assign({}, msg.askCards[idx], { answers: answers, submitted: true });
      else msg.askCards.push(card);
      conv.updatedAt = Date.now();
      upsertConv(conv);
      try { renderSidebar(); } catch (_) {}
    }
  }
  const prompt = _askAnswersPrompt(card.data, answers);
  setTimeout(() => { try { handleSend({ silent: true, silentText: prompt }); } catch (e) { console.warn("ask submit failed", e); } }, 0);
  return true;
}
function _askBindCard(cardEl, card, opts) {
  if (!cardEl || cardEl.dataset.askBound === "1") return;
  cardEl.dataset.askBound = "1";
  opts = opts || {};
  const data = card.data || {};
  if (card.submitted) { _askMarkSubmitted(cardEl, card); return; }
  if (card.cancelled) { cardEl.classList.add("ask-card--cancelled"); return; }
  cardEl.addEventListener("click", async (ev) => {
    if (card.cancelled) return;
    const opt = ev.target && ev.target.closest ? ev.target.closest(".ask-opt") : null;
    if (opt && cardEl.contains(opt) && !card.submitted) {
      const item = opt.closest(".ask-item");
      const qi = parseInt(opt.dataset.qi, 10);
      const q = data.questions && data.questions[qi];
      if (!item || !q) return;
      if (q.multi) {
        const on = !opt.classList.contains("selected");
        opt.classList.toggle("selected", on);
        opt.setAttribute("aria-pressed", on ? "true" : "false");
      } else {
        item.querySelectorAll(".ask-opt").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-pressed", "false"); });
        opt.classList.add("selected");
        opt.setAttribute("aria-pressed", "true");
        const inp = item.querySelector(".ask-other");
        if (inp) inp.value = "";
      }
      _askRefreshSubmit(cardEl, data);
      return;
    }
    const submitBtn = ev.target && ev.target.closest ? ev.target.closest(".ask-submit") : null;
    if (!submitBtn || submitBtn.disabled || card.submitted || card.cancelled) return;
    const answers = _askCollectAnswers(cardEl, data);
    if (!_askIsComplete(data, answers)) { _askRefreshSubmit(cardEl, data); return; }
    submitBtn.disabled = true;
    let result = false;
    try {
      if (typeof opts.onSubmit === "function") result = await opts.onSubmit(answers, cardEl);
      else {
        const resolver = window._askResolvers && typeof window._askResolvers.get === "function" ? window._askResolvers.get(card.id) : null;
        if (typeof resolver === "function") result = await resolver(answers, cardEl);
        else if (card.kind === "chat" || opts.kind === "chat") result = await _askDefaultChatSubmit(answers, card, opts, cardEl);
        else {
          try { showToast(_aiSvgInfo + " This question is still reconnecting — try again in a moment."); } catch (_) {}
          result = false;
        }
      }
    } catch (e) { console.warn("ask card submit failed:", e); result = false; }
    if (result === false) {
      if (!card.submitted) submitBtn.disabled = false;
      _askRefreshSubmit(cardEl, data);
      return;
    }
    _askMarkSubmitted(cardEl, card);
  });
  cardEl.addEventListener("input", (ev) => {
    const inp = ev.target && ev.target.classList && ev.target.classList.contains("ask-other") ? ev.target : null;
    if (!inp || card.submitted) return;
    const item = inp.closest(".ask-item");
    if (inp.value.trim()) {
      item.querySelectorAll(".ask-opt").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-pressed", "false"); });
    }
    _askRefreshSubmit(cardEl, data);
  });
  _askRefreshSubmit(cardEl, data);
}
function renderAskCardElement(card, opts) {
  const wrap = document.createElement("div");
  wrap.innerHTML = askCardHTML(card);
  const el = wrap.firstElementChild;
  if (!el) return null;
  _askBindCard(el, card, opts);
  return el;
}
function _askFindCardEl(root, id) {
  if (!root) return null;
  const list = root.querySelectorAll ? root.querySelectorAll(".ask-card") : [];
  for (const el of list) if (el.dataset && el.dataset.askCard === id) return el;
  return null;
}
/*
 * Cowork interactive clarifying card helpers.
 * Cards live in conv.cowork.askCards while the turn is running and are moved onto
 * the final assistant message when it finishes, so reloads can restore them.
 */
function _askCoworkCardsOf(conv) {
  return (conv && conv.cowork && Array.isArray(conv.cowork.askCards)) ? conv.cowork.askCards : [];
}
function _askCoworkCardsMut(conv) {
  if (!conv) return [];
  if (!conv.cowork) conv.cowork = {};
  if (!Array.isArray(conv.cowork.askCards)) conv.cowork.askCards = [];
  return conv.cowork.askCards;
}
function _askCoworkFindMsgEl(msgId) {
  if (!msgId) return null;
  try {
    const esc = (window.CSS && typeof CSS.escape === "function") ? CSS.escape(String(msgId)) : String(msgId).replace(/["\\]/g, "\\$&");
    return document.querySelector('.message[data-msg-id="' + esc + '"]');
  } catch (_) { return null; }
}
function _askCoworkPersist(conv) {
  if (!conv) return;
  try { upsertConv(conv); } catch (_) {}
}
function _askCoworkRenderInto(conv, card, opts) {
  if (!conv || !card) return null;
  if (state.convId !== conv.id) return null;
  const root = _askCoworkFindMsgEl(card.msgId);
  if (!root) return null;
  const body = root.querySelector(".message-body") || root;
  const existing = _askFindCardEl(body, card.id);
  const kind = card.kind === "cowork" ? "cowork" : "chat";
  if (!card.kind) card.kind = kind;
  const el = renderAskCardElement(card, Object.assign({ kind: kind, msgId: card.msgId }, opts || {}));
  if (!el) return null;
  if (existing) { existing.replaceWith(el); return el; }
  const cards = body.querySelectorAll(".ask-card");
  const lastCard = cards.length ? cards[cards.length - 1] : null;
  const actions = body.querySelector(".message-actions");
  const textEl = body.querySelector(".message-text");
  if (lastCard) lastCard.insertAdjacentElement("afterend", el);
  else if (textEl && textEl.parentNode === body) textEl.insertAdjacentElement("afterend", el);
  else if (actions) body.insertBefore(el, actions);
  else body.appendChild(el);
  return el;
}
function _askCoworkGetOrCreateCard(conv, msgId, callId, data) {
  const cards = _askCoworkCardsMut(conv);
  const safeCall = String(callId || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  const id = safeCall ? ("ask_" + safeCall) : _nextAskUid();
  let card = cards.find((c) => c && c.id === id);
  if (!card) {
    card = { id: id, callId: callId || null, kind: "cowork", data: data, answers: {}, submitted: false, cancelled: false, msgId: msgId || null };
    cards.push(card);
    _coworkPatchConv(conv, { askCards: cards });
  } else {
    if (!card.data) card.data = data;
    if (!card.kind) card.kind = "cowork";
    if (msgId && card.msgId !== msgId) { card.msgId = msgId; _coworkPatchConv(conv, { askCards: cards }); }
  }
  return card;
}
function _askCoworkTakeCards(conv, msgId) {
  if (!conv || !conv.cowork || !Array.isArray(conv.cowork.askCards) || !conv.cowork.askCards.length) return undefined;
  const all = conv.cowork.askCards;
  const matches = (c) => !msgId || !c || !c.msgId || c.msgId === msgId;
  const taken = all.filter(matches);
  const rest = all.filter((c) => !matches(c));
  try {
    if (rest.length) conv.cowork.askCards = rest;
    else delete conv.cowork.askCards;
  } catch (_) {}
  return taken.length ? taken : undefined;
}
function _askCoworkCancelCard(conv, card) {
  if (!card) return;
  card.cancelled = true;
  card.submitted = false;
  try {
    if (!conv || !getConv(conv.id)) return;
    _askCoworkPersist(conv);
    _askCoworkRenderInto(conv, card);
  } catch (_) {}
}
function _askCoworkWaitForAnswer(conv, card, ctx) {
  return new Promise((resolve) => {
    let settled = false;
    let poll = null;
    let sig = null;
    let onAbort = null;
    const cleanup = () => {
      if (poll) { clearInterval(poll); poll = null; }
      try { if (sig && onAbort) sig.removeEventListener("abort", onAbort); } catch (_) {}
      try { if (window._askResolvers && typeof window._askResolvers.delete === "function") window._askResolvers.delete(card.id); } catch (_) {}
    };
    const finish = (answers) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(answers);
    };
    try {
      if (!(window._askResolvers instanceof Map)) window._askResolvers = new Map();
    } catch (_) {}
    try {
      window._askResolvers.set(card.id, async (answers) => {
        if (settled) return false;
        card.answers = answers || {};
        card.submitted = true;
        card.cancelled = false;
        try {
          if (conv && getConv(conv.id)) _askCoworkPersist(conv);
        } catch (_) {}
        finish(card.answers);
        return true;
      });
    } catch (_) {}
    const check = () => {
      if (settled) return;
      try {
        if (!conv || !getConv(conv.id)) { finish(null); return; }
        if (state._coworkStopRequestedFor === conv.id) { finish(null); return; }
        if (state.isStreaming && state.streamConvId === conv.id && state.abortCtrl && state.abortCtrl.signal && state.abortCtrl.signal.aborted) {
          state._coworkStopRequestedFor = conv.id;
          finish(null);
          return;
        }
        if (ctx && typeof ctx.isStale === "function" && ctx.isStale()) { finish(null); return; }
      } catch (_) { finish(null); }
    };
    try {
      sig = state.abortCtrl && state.abortCtrl.signal ? state.abortCtrl.signal : null;
      if (sig) {
        onAbort = () => check();
        sig.addEventListener("abort", onAbort, { once: true });
      }
    } catch (_) {}
    poll = setInterval(check, 350);
    check();
  });
}
function _askCoworkToolResult(data, answers) {
  const qs = (data && Array.isArray(data.questions)) ? data.questions : [];
  const byLabel = {};
  const byId = {};
  for (const q of qs) {
    const a = answers ? answers[q.id] : null;
    if (a == null || (Array.isArray(a) && !a.length) || (typeof a === "string" && !a.trim())) continue;
    const val = Array.isArray(a) ? a.join(", ") : String(a);
    byLabel[q.label] = val;
    byId[q.id] = a;
  }
  return { answers: byLabel, answersById: byId, summary: _askAnswersText(data, answers) };
}
function _extractQuiz(text) {
  const quizMatch = text.match(/<quiz(?:\s[^>]*)?>([\s\S]+?)<\/quiz\s*>/) || text.match(/<quiz(?:\s[^>]*)?>([\s\S]+)$/);
  if (!quizMatch) return { before: text, after: "", quizData: null, parseFailed: false };
  const qStart = text.search(/<quiz(?:\s[^>]*)?>/i);
  const before = text.slice(0, qStart).trim();
  const after = text.slice(qStart + quizMatch[0].length).trim();
  let quizData = null;
  let parseFailed = false;
  let raw = quizMatch[1];

  raw = raw.replace(/^[\s\n]*```(?:json|JSON)?[\s\n]*\n?/i, "");
  raw = raw.replace(/\n?[\s\n]*```[\s\n]*$/i, "");

  raw = raw.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

  raw = raw.replace(/\/\/[^\n]*/g, "");
  raw = raw.replace(/\/\*[\s\S]*?\*\//g, "");

  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    raw = raw.slice(firstBrace, lastBrace + 1);
  }

  try {
    quizData = JSON.parse(raw);
  } catch (e1) {

    try {
      let fixed = raw
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/'/g, '"')
        .replace(/(?<=[{,])\s*(\w+)\s*:/g, '"$1":')
        .replace(/:\s*undefined/g, ':null')
        .replace(/:\s*NaN/g, ':0')
        .replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
      quizData = JSON.parse(fixed);
    } catch (e2) {

      try {
        quizData = _aggressiveJSONExtract(raw);
      } catch (e3) {
        parseFailed = true;
        console.warn("Quiz JSON parse failed (all attempts):", e1?.message || e1);
      }
    }
  }

  if (quizData && Array.isArray(quizData.questions)) {
    quizData.questions = quizData.questions.map((q) => {
      if (typeof q !== "object" || q === null) return q;
      const norm = { ...q };
      if (!norm.q && norm.question) norm.q = norm.question;
      if (!norm.q && norm.text) norm.q = norm.text;
      if (!Array.isArray(norm.options)) norm.options = [];
      norm.options = norm.options.map(String);
      const rawType = String(norm.type || "").toLowerCase();
      if (rawType === "multi" || rawType === "multiple" || rawType === "multi-select" || rawType === "multiselect" || rawType === "multiple-answer" || rawType === "checkbox" || rawType === "checkboxes") {
        norm.type = "multi";
        const ans = Array.isArray(norm.answer) ? norm.answer : norm.answer != null ? [norm.answer] : [];
        norm.answer = ans.map((x) => {
          if (typeof x === "string" && /^[A-Ea-e]$/.test(x.trim())) return x.trim().toUpperCase().charCodeAt(0) - 65;
          const n = parseInt(x, 10);
          return isNaN(n) ? -1 : n;
        }).filter((n) => n >= 0 && n < norm.options.length);
      } else if (rawType === "matching" || rawType === "match" || rawType === "pair" || rawType === "pairs" || rawType === "mencocokkan" || rawType === "penjodohan" || rawType === "match the" || rawType === "matching type") {
        norm.type = "matching";
        if (!Array.isArray(norm.left) || norm.left.length === 0) {
          const prs = (Array.isArray(norm.pairs) ? norm.pairs : [])
            .concat(Array.isArray(norm.matches) ? norm.matches : [])
            .concat(Array.isArray(norm.pairsList) ? norm.pairsList : [])
            .filter(Boolean);
          norm.left = prs.map((p) => (Array.isArray(p) ? p[0] : (p && (p.left ?? p.l ?? p[0] ?? ""))));
          norm.right = prs.map((p) => (Array.isArray(p) ? p[1] : (p && (p.right ?? p.r ?? p[1] ?? ""))));
          if (prs.length) norm.answer = norm.left.map((_, i) => i);
        }
        norm.left = (norm.left || []).map(String);
        norm.right = (norm.right || []).map(String);
        const n = Math.min(norm.left.length, norm.right.length);
        const rawAns = Array.isArray(norm.answer) ? norm.answer : norm.answer != null ? [norm.answer] : [];
        norm.answer = norm.left.slice(0, n).map((_, li) => {
          const v = rawAns[li];
          if (v == null) return li;
          if (typeof v === "string") {
            const lv = v.trim().toLowerCase();
            if (/^[A-Za-z]$/.test(lv)) return lv.toUpperCase().charCodeAt(0) - 65;
            const n2 = parseInt(v, 10);
            if (!isNaN(n2) && n2 >= 0 && n2 < n) return n2;
            const byText = norm.right.map((r) => r.toLowerCase()).indexOf(lv);
            if (byText >= 0) return byText;
            return li;
          }
          const n2 = parseInt(v, 10);
          return isNaN(n2) || n2 < 0 || n2 >= n ? li : n2;
        });
      } else if (rawType === "fill" || rawType === "essay") {

        norm.type = rawType;
        if (typeof norm.answer !== "string") norm.answer = String(norm.answer ?? "");
      } else {
        norm.type = norm.type || "mcq";
        if (typeof norm.answer === "string") {
          const idx = parseInt(norm.answer, 10);
          norm.answer = isNaN(idx) ? 0 : idx;
        }
        if (typeof norm.answer !== "number" || norm.answer < 0) norm.answer = 0;
      }
      if (!norm.explanation) norm.explanation = "";
      return norm;
    });
  }
  return { before, after, quizData, parseFailed };
}

function _aggressiveJSONExtract(raw) {
  const opens = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '{') opens.push(i);
  }

  for (const start of opens) {
    let depth = 0;
    for (let end = start; end < raw.length; end++) {
      if (raw[end] === '{') depth++;
      else if (raw[end] === '}') depth--;
      if (depth === 0) {
        try { return JSON.parse(raw.slice(start, end + 1)); } catch {}
        break;
      }
    }
  }
  throw new Error('No valid JSON object found');
}
function quizLoadingCardHTML() {
  return `<div class="quiz-loading-card">
    <div class="quiz-loading-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4caf7d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
    </div>
    <div>
      <div style="font-size:13.5px;font-weight:600;color:var(--text);margin-bottom:4px">Generating quiz\u2026</div>
      <div class="quiz-loading-dots">
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
      </div>
    </div>
  </div>`;
}
function quizCardHTML(qid, data) {
  const n = (data.questions || []).length;
  return `<div class="quiz-card" data-qid="${escapeHtmlAttr(qid)}">
    <div class="quiz-card-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
    </div>
    <div class="quiz-card-info">
      <div class="quiz-card-title">${escapeHtml(data.title || "Quiz")}</div>
      <div class="quiz-card-meta">${n} question${n !== 1 ? "s" : ""} \xB7 Click to start</div>
    </div>
    <svg class="quiz-card-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
  </div>`;
}
function quizErrorCardHTML() {
  return `<div class="quiz-card quiz-card--error">
    <div class="quiz-card-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d93025" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <div class="quiz-card-info">
      <div class="quiz-card-title" style="color:#d93025">Quiz failed to load</div>
      <div class="quiz-card-meta">The quiz data could not be parsed. Try regenerating.</div>
    </div>
  </div>`;
}

const _ES_APPS = {
  notes:  { label: "EmeraldNotes",  action: "Open in Notes",  file: "notes.html",  color: "#a21caf", soft: "rgba(162,28,175,0.15)" },
  docs:   { label: "EmeraldDocs",   action: "Open in Docs",   file: "docs.html",   color: "#0891b2", soft: "rgba(8,145,178,0.15)" },
  slides: { label: "EmeraldSlides", action: "Open in Slides", file: "slides.html", color: "#f97316", soft: "rgba(249,115,22,0.15)" },
  sheets: { label: "EmeraldSheets", action: "Open in Sheets", file: "sheets.html", color: "#16a34a", soft: "rgba(22,163,74,0.15)" }
};

let _esStreamApp = null;
function _esPeekApp(text) {
  const m = String(text || "").match(/"app"\s*:\s*"([a-z]+)"/i);
  return (m && _ES_APPS[m[1]]) ? m[1] : null;
}
function _esAccent(app) {
  return (app && _ES_APPS[app] && _ES_APPS[app].color) || "#0891b2";
}
const _ES_ANIM_TYPES = ["appear", "fade", "fly", "zoom", "spin", "bounce"];

const _ES_ANIM_STARTS = ["click", "with", "after"];

const _ES_TRANSITIONS = [
  "none", "fade", "push", "wipe", "split", "reveal", "cut", "cover", "uncover", "random-bars", "shape", "blinds",
  "morph", "fade-black", "zoom", "cube", "flip", "gallery", "vortex", "newsflash", "honeycomb", "glitch", "dissolve",
  "checkerboard", "clock", "ripple", "doors", "switch", "curtains", "fracture", "peel-off", "glitter", "comb",
  "pan", "rotate", "orbit", "fly-through", "conveyor"
];

const _ES_FONTS = [
  "DM Sans", "Arial", "Helvetica", "Verdana", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins",
  "Nunito", "Ubuntu", "Raleway", "Oswald", "Work Sans",
  "Georgia", "Times New Roman", "Merriweather", "Lora", "Libre Baskerville", "DM Serif Display", "Crimson Text",
  "Fira Code", "IBM Plex Mono", "Courier New",
  "Dancing Script", "Caveat", "Pacifico", "Lobster", "Permanent Marker"
];

const _ES_BORDER_STYLES = ["thin", "medium", "thick", "double"];
const _ES_SHEET_ALIGN_H = ["left", "center", "right"];
const _ES_SHEET_ALIGN_V = ["top", "middle", "bottom"];
const _ES_NUM_CATS = ["general", "number", "currency", "accounting", "shortDate", "longDate", "time", "percent", "fraction", "text"];
const _ES_CHART_TYPES = ["column", "bar", "line", "pie", "scatter"];
const _ES_CHART_LABEL_POS = ["out", "in", "ctr"];
function _esAppKind(data) {
  const a = String((data && data.app) || "").toLowerCase().trim();
  return _ES_APPS[a] ? a : null;
}
const _EMERALD_CONNECTION_DEFAULTS = { createFiles: true, editFiles: true, deleteFiles: true, profileInfo: false };
let _emeraldConnectionSettings = Object.assign({}, _EMERALD_CONNECTION_DEFAULTS);
function _emeraldConnectionPrefs() { return Object.assign({}, _emeraldConnectionSettings); }
async function _refreshConnectionPrefs() {
  try {
    if (window.EmeraldAuth && typeof window.EmeraldAuth.ready === "function") await window.EmeraldAuth.ready();
    const storage = window.EmeraldIDBStorage;
    if (!storage || typeof storage.getJSON !== "function") return _emeraldConnectionPrefs();
    if (typeof storage.ready === "function") await storage.ready();
    let scope = null;
    try {
      const session = window.EmeraldAuth && typeof window.EmeraldAuth.getSession === "function"
        ? await window.EmeraldAuth.getSession() : null;
      scope = (session && (session.user && session.user.email || session.email)) || null;
    } catch (_) {}
    const saved = await storage.getJSON("emerald.account.connections", scope);
    if (saved && typeof saved === "object") {
      const next = Object.assign({}, _emeraldConnectionSettings);
      for (const key of Object.keys(next)) if (typeof saved[key] === "boolean") next[key] = saved[key];
      _emeraldConnectionSettings = next;
    }
  } catch (_) {}
  return _emeraldConnectionPrefs();
}
if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.subscribe === "function") {
  window.EmeraldIDBStorage.subscribe(function (change) {
    if (change && change.key === "emerald.account.connections") _refreshConnectionPrefs();
  });
}
async function _accountProfileDetails() {
  if (!_emeraldConnectionPrefs().profileInfo || !window.EmeraldIDBStorage || !window.EmeraldIDBStorage.getJSON) return "";
  try {
    let scope = null;
    try {
      const session = window.EmeraldAuth && typeof window.EmeraldAuth.getSession === "function"
        ? await window.EmeraldAuth.getSession() : null;
      scope = (session && (session.user && session.user.email || session.email)) || null;
    } catch (_) {}
    const profile = await window.EmeraldIDBStorage.getJSON("emerald.account.profile", scope);
    if (!profile || typeof profile !== "object") return "";
    const details = [];
    if (typeof profile.name === "string" && profile.name.trim()) details.push("Name: " + profile.name.trim().slice(0, 100));
    if (typeof profile.birth === "string" && profile.birth.trim()) details.push("Birthday: " + profile.birth.trim().slice(0, 20));
    const location = [profile.city, profile.region, profile.country].filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim().slice(0, 80));
    if (location.length) details.push("Location: " + location.join(", "));
    return details.length ? details.join("\n") : "";
  } catch (_) { return ""; }
}
// Do not inject profile details into ordinary prompts; backend uses them only when explicitly requested.
function _extractEmeraldApp(text) {
  const src = String(text || "");
  const m = src.match(/<es-app(?:\s[^>]*)?>([\s\S]+?)<\/es-app\s*>/) || src.match(/<es-app(?:\s[^>]*)?>([\s\S]+)$/);
  if (!m) return { before: text, after: "", appData: null, parseFailed: false };
  const start = src.search(/<es-app(?:\s[^>]*)?>/i);
  const before = src.slice(0, start).trim();
  const after = src.slice(start + m[0].length).trim();
  if (!_emeraldConnectionPrefs().createFiles) return { before: (before ? before + "\n\n" : "") + "File creation is turned off in Account → Connections.", after, appData: null, parseFailed: false };
  let raw = m[1];
  let appData = null;
  let parseFailed = false;
  raw = raw.replace(/^[\s\n]*```(?:json|JSON)?[\s\n]*\n?/i, "");
  raw = raw.replace(/\n?[\s\n]*```[\s\n]*$/i, "");
  appData = _efParsePayload(raw);
  if (!appData) parseFailed = true;
  if (appData && !_esAppKind(appData)) { parseFailed = true; appData = null; }
  return { before, after, appData, parseFailed };
}
function _esAppIconSvg(kind) {
  if (kind === "slides") return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="1"/><path d="M12 16v4M8 20h8"/></svg>';
  if (kind === "sheets") return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>';
  if (kind === "notes") return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/></svg>';
}
function esAppLoadingCardHTML() {
  const acc = _esAccent(_esStreamApp);
  return `<div class="quiz-loading-card es-loading-card" style="--esaccent:${acc}">
    <div class="quiz-loading-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/></svg>
    </div>
    <div>
      <div style="font-size:13.5px;font-weight:600;color:var(--text);margin-bottom:4px">Preparing import\u2026</div>
      <div class="quiz-loading-dots">
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
      </div>
    </div>
  </div>`;
}
function esAppCardHTML(id, data, fileId) {
  const kind = _esAppKind(data) || "docs";
  const app = _ES_APPS[kind];
  const title = (data && data.title) || "Untitled";
  let meta = app.action;
  if (kind === "slides" && Array.isArray(data.slides)) {
    const n = data.slides.length;
    meta += " \xB7 " + n + " slide" + (n !== 1 ? "s" : "");
  } else if (kind === "sheets" && Array.isArray(data.rows)) {
    const n = data.rows.length;
    meta += " \xB7 " + n + " row" + (n !== 1 ? "s" : "");
  }
  const imported = !!fileId;
  return `<div class="esapp-card${imported ? " esapp-card--imported" : ""}" data-esapp="${escapeHtmlAttr(id)}"${imported ? ` data-esapp-file="${escapeHtmlAttr(fileId)}"` : ""} style="--esapp-accent:${app.color};--esapp-soft:${app.soft}">
    <div class="esapp-card-icon">${_esAppIconSvg(kind)}</div>
    <div class="esapp-card-info">
      <div class="esapp-card-title">${escapeHtml(title)}</div>
      <div class="esapp-card-meta">${escapeHtml(app.label)} \xB7 ${escapeHtml(meta)}</div>
    </div>
    <svg class="esapp-card-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
  </div>`;
}
function esAppErrorCardHTML() {
  return `<div class="esapp-card esapp-card--error">
    <div class="esapp-card-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d93025" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <div class="esapp-card-info">
      <div class="esapp-card-title" style="color:#d93025">Import data failed to load</div>
      <div class="esapp-card-meta">The import data could not be parsed. Try regenerating.</div>
    </div>
  </div>`;
}
function renderEsAppCard(textEl, appData, afterAppText, msgId, fileId) {
  if (!textEl || !appData) return "";
  const id = "esapp_" + genId();
  window._esApps = window._esApps || {};
  window._esApps[id] = { data: appData, msgId, fileId: fileId || null, importing: false };
  const cardEl = document.createElement("div");
  cardEl.innerHTML = esAppCardHTML(id, appData, fileId);
  textEl.insertAdjacentElement("afterend", cardEl.firstElementChild);
  if (afterAppText) {
    const afterEl = document.createElement("div");
    afterEl.className = "message-text md-content";
    afterEl.style.marginTop = "8px";
    afterEl.innerHTML = renderMarkdown(afterAppText);
    textEl.nextElementSibling.insertAdjacentElement("afterend", afterEl);
  }
  return id;
}
function renderEsAppErrorCard(textEl) {
  if (!textEl) return;
  const errCard = document.createElement("div");
  errCard.innerHTML = esAppErrorCardHTML();
  textEl.insertAdjacentElement("afterend", errCard.firstElementChild);
}
async function _esStoreGet(key) {
  try { if (window.EmeraldIDBStorage) return await window.EmeraldIDBStorage.getJSON(key); } catch (e) {}
  return null;
}
async function _esStoreSet(key, val) {
  if (window.EmeraldIDBStorage) { await window.EmeraldIDBStorage.setJSON(key, val); return; }
  throw new Error("Secure app storage is unavailable.");
}
async function _esSheetIndex(s, id, doc) {
  if (!s || !s.setJSON) return;
  try {
    const ix = await s.getJSON("emerald.sheets.index", undefined, { noFetch: true });
    const list = Array.isArray(ix) ? ix : [];
    const rec = { id: String(id), title: (doc && doc.data && doc.data.title) || "", updatedAt: Number(doc && doc.savedAt) || Date.now() };
    const at = list.findIndex((r) => r && String(r.id) === String(id));
    if (at >= 0) list[at] = rec; else list.push(rec);
    await s.setJSON("emerald.sheets.index", list);
  } catch (e) {}
}
async function _esSheetsPut(id, doc) {
  const s = window.EmeraldIDBStorage;
  if (!s || !s.setJSON) throw new Error("Secure app storage is unavailable.");
  await s.setJSON("emerald.sheets.workbook." + id, doc);
  await _esSheetIndex(s, id, doc);
  return true;
}
function _esHtml(md) {
  const html = renderMarkdown(String(md == null ? "" : md));
  try { if (typeof DOMPurify !== "undefined") return DOMPurify.sanitize(html); } catch (e) {}
  return html;
}

function _esSanitizeHtml(html) {
  const h = String(html == null ? "" : html);
  try { if (typeof DOMPurify !== "undefined") return DOMPurify.sanitize(h); } catch (e) {}
  return h;
}
function _esPlainText(s) {
  return _esStripHtmlTags(s, " ").replace(/[#*_>`~]/g, " ").replace(/\s+/g, " ").trim();
}
function _esStripHtmlTags(value, replacement) {
  var text = String(value == null ? "" : value);
  var repl = replacement == null ? "" : String(replacement);
  var previous;
  do {
    previous = text;
    text = text.replace(/<[^>]*>/g, repl);
  } while (text !== previous);
  return text;
}

const _ES_RIBBON_RUN_PROPS = new Set([
  "color", "background-color", "background", "font", "font-family",
  "font-size", "font-weight", "font-style", "text-decoration",
  "text-decoration-line", "text-decoration-color", "text-decoration-style"
]);

function _esIsFlatPaint(value) {
  return !/gradient|url\s*\(|image-set|repeating|\brepeat\b|\/|\bnone\b/i.test(String(value || ""));
}

const _ES_ICON_CHARS = {
  "info": "ℹ", "warning": "⚠",
  "check": "✓", "check-circle": "✔",
  "x": "✗", "x-circle": "✘",
  "bolt": "⚡", "star": "★", "heart": "♥",
  "clock": "◷", "calendar": "▦", "mail": "✉",
  "lock": "⚿", "key": "⚿",
  "search": "⌕", "filter": "▽",
  "link": "∞", "globe": "⊕", "cloud": "☁",
  "database": "▤", "server": "▦", "folder": "▢", "file": "▤",
  "code": "‹›", "terminal": "❯",
  "user": "●", "users": "●●",
  "shield": "◈", "settings": "⚙",
  "target": "◎", "rocket": "▲",
  "trending-up": "▲", "dollar": "$", "tag": "◈",
  "eye": "◉", "edit": "✎", "trash": "✗",
  "copy": "⧉", "play": "▶", "refresh": "↻",
  "lightbulb": "☀", "layers": "≡", "sparkles": "✦"
};

function _esNormaliseAiRichText(html) {
  const src = _esSanitizeHtml(html);
  if (!src || src.indexOf("<") === -1) return src;
  let body;
  try { body = new DOMParser().parseFromString(src, "text/html").body; } catch { return src; }
  if (!body) return src;

  const IMG_REF = /\[\s*(?:image|img|photo|picture|figure|圖|图|圖片|图片|图像|图象)\s*[#:]?\s*\d*\s*(?:[:：][^\]\n]*)?\]/gi;

  const CAPTION_LINE = /^\s{0,3}(?:[*_]\s*)?(?:figure|fig\.?|圖|图)\s*\d+\s*[:：.、][^\n]*$/i;
  const BLOCK = "p,li,h1,h2,h3,h4,h5,h6,td,th,div,blockquote";
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
  const texts = [];
  let node;
  while ((node = walker.nextNode())) texts.push(node);
  let droppedRef = false;
  for (const t of texts) {
    const v = t.nodeValue;
    if (!v) continue;
    const stripped = v.replace(IMG_REF, "");
    if (stripped !== v) {

      t.nodeValue = stripped.replace(/[ \t\u00a0]{2,}/g, " ");
      droppedRef = true;
    }
  }
  if (droppedRef) {

    body.querySelectorAll(BLOCK).forEach((el) => {
      if (el.querySelector(BLOCK)) return;
      if (el.querySelector("img,svg,table,input,hr")) return;
      const raw = (el.textContent || "").trim();
      if (raw.replace(/[*_`~\s]/g, "") === "" || CAPTION_LINE.test(raw)) el.remove();
    });
  }

  const svgs = body.querySelectorAll("svg");
  for (const svg of svgs) {
    const name = String(svg.getAttribute("data-ai-icon") || "").trim().toLowerCase();
    if (name) {

      svg.replaceWith(document.createTextNode(_ES_ICON_CHARS[name] || "•"));
    } else {

      svg.remove();
    }
  }

  const runs = body.querySelectorAll("span,font,b,strong,i,em,u,s,strike,sub,sup,code,mark,a,small,big");
  for (const el of runs) {
    const cs = el.style;
    if (!cs || !cs.length) continue;
    for (let i = cs.length - 1; i >= 0; i--) {
      const prop = cs[i];
      if (_ES_RIBBON_RUN_PROPS.has(prop)) {

        if (prop === "background" && !_esIsFlatPaint(cs.getPropertyValue(prop))) cs.removeProperty(prop);
        continue;
      }
      cs.removeProperty(prop);
    }
  }
  return body.innerHTML;
}
function _esUid(prefix) { return (prefix || "el_") + generateSecureId(12); }
function _esWordCount(md) {
  const t = _esPlainText(md);
  return t ? t.split(/\s+/).filter(Boolean).length : 0;
}
async function _esImportNotes(data) {
  const id = "note_" + Date.now() + "_" + generateSecureId(9);
  const now = new Date().toISOString();
  let arr = await _esStoreGet("emeraldcore.storage.suite.notes");
  arr = Array.isArray(arr) ? arr : [];
  arr.unshift({ id, title: _esPlainText(data.title) || "Imported Note", content: _esNormaliseAiRichText(_esHtml(data.content)), createdAt: now, modifiedAt: now });

  if (data.color) arr[0].color = String(data.color);
  await _esStoreSet("emeraldcore.storage.suite.notes", arr);
  return id;
}

function _esWatermark(v) {
  if (v == null) return "";
  const s = String(v).replace(/\s+/g, " ").trim();
  if (!s || /^(none|off|remove|clear|no|false|null)$/i.test(s)) return "";
  return s.slice(0, 60);
}

async function _esImportDoc(data) {
  const id = "doc_" + Date.now() + "_" + generateSecureId(9);
  const now = Date.now();
  const title = _esPlainText(data.title) || "Imported Document";
  const content = _esNormaliseAiRichText(_esHtml(data.content)) || "<p><br></p>";
  let idx = await _esStoreGet("emeraldcore.storage.suite.docs");
  idx = Array.isArray(idx) ? idx : [];
  idx.unshift({ id, title, updatedAt: now, wordCount: _esWordCount(data.content) });
  await _esStoreSet("emeraldcore.storage.suite.docs", idx);
  await _esStoreSet("emeraldcore.storage.suite.docs." + id, {
    id, title, content, savedAt: now,
    theme: data.theme === "dark" ? "dark" : "light",

    header: data.header != null ? String(data.header) : "",
    footer: data.footer != null ? String(data.footer) : "",
    watermark: _esWatermark(data.watermark),
    footnotes: Array.isArray(data.footnotes) ? data.footnotes : [],
    endnotes: Array.isArray(data.endnotes) ? data.endnotes : [],
    comments: []
  });
  return id;
}
function _esSplitSlides(data) {
  if (Array.isArray(data.slides) && data.slides.length) return data.slides;
  const text = String(data.content == null ? "" : data.content);
  let parts = text.split(/\n(?=#{1,2}\s)/).map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) {
    const paras = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    parts = [];
    for (let i = 0; i < paras.length; i += 4) parts.push(paras.slice(i, i + 4).join("\n\n"));
  }
  if (!parts.length) parts = [text];
  return parts.map((p) => {
    const m = p.match(/^#{1,2}\s*(.+)$/m);
    const title = m ? m[1].trim() : "";
    const body = title ? p.replace(/^#{1,2}\s*.+\n?/, "").trim() : p;
    return { title, content: body };
  });
}

const _ES_SHAPES = new Set([
  "rect", "rounded", "snipSame", "snipDiagonal", "roundSame", "roundDiagonal",
  "snipRound", "plaque", "chamfer", "frameRect", "crossRect", "ribbon",
  "foldCorner", "ellipse", "triangle", "rightTriangle", "diamond", "pentagon",
  "hexagon", "heptagon", "octagon", "decagon", "dodecagon", "parallelogram",
  "trapezoid", "cross", "plus", "donut", "teardrop", "heart", "lightning",
  "sun", "moon", "cloud", "blockArc", "wave", "noSymbol", "smile", "cube",
  "can", "scroll", "bracketL", "bracketR", "braceL", "braceR", "diagonalStripe",
  "chord", "pie", "leftParen", "rightParen", "corner", "halfFrame", "arrow",
  "arrowLeft", "arrowUp", "arrowDown", "arrowLR", "arrowUD", "arrowQuad",
  "arrowNotched", "arrowBent", "arrowUturn", "arrowStriped", "arrowChevron",
  "arrowPentagon", "arrowCalloutR", "arrowCalloutL", "arrowCalloutU",
  "arrowCalloutD", "arrowCircular", "star", "starRibbon", "calloutRect",
  "calloutRound", "calloutEllipse", "calloutCloud", "line", "lineArrow",
  "lineDouble", "lineElbow", "lineCurve"
]);
const _ES_SHAPE_ALIAS = {
  circle: "ellipse", oval: "ellipse", square: "rect", box: "rounded",
  rectangle: "rect", roundrect: "rounded", roundedrect: "rounded",
  cornerrect: "rounded", card: "rounded", star4: "star", arrowright: "arrow",
  arrowleft: "arrowLeft", chevron: "arrowChevron", bar: "rect"
};
function _esNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function _esCssColor(v, fallback) {

  const s = String(v == null ? "" : v).trim();
  if (!s) return fallback;

  if (/^(?:repeating-)?(?:linear|radial|conic)-gradient\([a-z0-9\s,.%#()/deg-]+\)$/i.test(s)) return s;
  if (/^(#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(|hsla?\(|[a-z]+$)/i.test(s)) return s;
  return fallback;
}

let _esIconDbPromise = null;
function _esLoadIconDb() {
  if (window._esIconDb && window._esIconDb.length) return Promise.resolve(window._esIconDb);
  if (_esIconDbPromise) return _esIconDbPromise;
  _esIconDbPromise = (async () => {
    try {
      const r = await fetch('/assets/data/icons.emeraldcore');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      const src = text.split('\n').filter((l) => !String(l).trim().startsWith('//')).join('\n');
      const data = JSON.parse(src);
      window._esIconDb = Array.isArray(data && data.icons) ? data.icons : [];
      return window._esIconDb;
    } catch (e) {
      window._esIconDb = [];
      return window._esIconDb;
    }
  })();
  return _esIconDbPromise;
}
function _esNormIconName(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
}
function _esResolveIconSvg(name) {
  const db = window._esIconDb || [];
  if (!db.length || !name) return '';
  const norm = _esNormIconName(name);
  if (!norm) return '';
  let found = db.find((ic) => _esNormIconName(ic.name) === norm);
  if (!found) found = db.find((ic) => _esNormIconName(ic.name).includes(norm) || norm.includes(_esNormIconName(ic.name)));
  if (!found) found = db.find((ic) => String(ic.tags || '').toLowerCase().split(/[,\s]+/).some((t) => _esNormIconName(t) === norm));
  return found ? String(found.svg || '') : '';
}

function _esIsDarkBg(v) {
  const s = String(v == null ? "" : v).trim().toLowerCase();
  if (!s) return false;
  const m = s.match(/#([0-9a-f]{3}|[0-9a-f]{6})/);
  let hex = m ? m[1] : "";
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (hex) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum < 0.5;
  }
  if (/black|navy|dark|slate/.test(s)) return true;
  return false;
}

const _ES_GEN_IMAGES = [];
const _ES_GEN_MAX = 6;

function _esRegisterGeneratedImage(dataUrl, prompt, mode) {
  const src = String(dataUrl || "");
  if (!/^data:image\//i.test(src)) return;
  const i = _ES_GEN_IMAGES.findIndex((g) => g.dataUrl === src);
  if (i >= 0) { _ES_GEN_IMAGES[i].prompt = prompt || _ES_GEN_IMAGES[i].prompt; return; }
  _ES_GEN_IMAGES.push({ dataUrl: src, prompt: String(prompt || ""), mode: mode || "generate" });
  while (_ES_GEN_IMAGES.length > _ES_GEN_MAX) _ES_GEN_IMAGES.shift();
}

function _esResolveImageSrc(src, alt) {
  const raw = String(src == null ? "" : src).trim();
  if (!raw) return "";
  if (/^data:image\//i.test(raw) || /^https?:\/\//i.test(raw) || /^\//.test(raw) || /^blob:/i.test(raw)) return raw;

  const pool = _ES_GEN_IMAGES;
  if (!pool.length) return "";
  let entry = null;
  const m = /^gen\s*(\d+)$/i.exec(raw);

  if (m) entry = pool[Math.min(pool.length, Math.max(1, Number(m[1]))) - 1] || null;
  else if (/^(last|generated|gen|latest|previous)$/i.test(raw)) entry = pool[pool.length - 1];
  if (!entry) return "";
  return entry.dataUrl;
}

function _esGenImagesNote() {
  if (!_ES_GEN_IMAGES.length) return "";
  const items = _ES_GEN_IMAGES.slice(-_ES_GEN_MAX).map((g, i) =>
    "gen" + (i + 1) + " = \"" + (g.prompt || "generated image").slice(0, 70) + "\""
  );
  return " Images already generated in this conversation, usable as \"src\" in add_image: " + items.join("; ") +
    ". Use the exact \"gen1\"..\"gen" + _ES_GEN_IMAGES.length + "\" token, or \"last\" for the newest.";
}

function _esSlideBg(value) {
  const v = String(value == null ? "" : value).trim();
  if (!v) return { type: "color", value: "#ffffff" };
  if (/\b(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/i.test(v)) return { type: "gradient", value: v };
  if (/^data:image\//i.test(v) || /^https?:\/\//i.test(v)) return { type: "image", value: v };
  return { type: "color", value: v };
}

function _esImageFx(fx) {
  const o = {};
  if (!fx || typeof fx !== "object") return null;
  const n = (v, fb) => { const x = Number(v); return Number.isFinite(x) ? x : fb; };
  const b = n(fx.brightness, 100); if (b !== 100) o.brightness = Math.max(0, Math.min(200, b));
  const c = n(fx.contrast, 100); if (c !== 100) o.contrast = Math.max(0, Math.min(200, c));
  const s = n(fx.saturate, 100); if (s !== 100) o.saturate = Math.max(0, Math.min(200, s));
  const h = n(fx.hue, 0); if (h !== 0) o.hue = ((h % 360) + 360) % 360;
  for (const k of ["grayscale", "sepia", "invert"]) {
    const v = n(fx[k], 0);
    if (v > 0) o[k] = Math.max(0, Math.min(1, v > 1 ? v / 100 : v));
  }
  const bl = n(fx.blur, 0); if (bl > 0) o.blur = Math.max(0, Math.min(40, bl));
  return Object.keys(o).length ? o : null;
}

function _esElLink(v) {
  const s = String(v == null ? "" : v).trim();
  return /^(?:https?:|mailto:)/i.test(s) ? s : "";
}

function _esWrapIconSvg(svg, color, strokeWidth) {
  const s = String(svg || "").trim();
  if (!s) return "";
  if (/<svg[\s>]/i.test(s)) return s;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + strokeWidth +
    '" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;">' + s + "</svg>";
}

function _esSlideElement(el, z, fallbackColor) {
  const src = el && typeof el === "object" ? el : {};
  const box = {
    id: _esUid("el_"),
    x: Math.max(0, Math.min(_ES_CANVAS_W, _esNum(src.x, 60))), y: Math.max(0, Math.min(_ES_CANVAS_H, _esNum(src.y, 60))),
    w: Math.max(8, Math.min(_ES_CANVAS_W, _esNum(src.w, 840))), h: Math.max(8, Math.min(_ES_CANVAS_H, _esNum(src.h, 120))),
    r: Math.max(-360, Math.min(360, _esNum(src.r, 0))), z: Math.max(0, Math.min(10000, _esNum(src.z, z || 1))),
    opacity: Math.max(0, Math.min(1, _esNum(src.opacity, 1)))
  };
  const type = String(src.type || "text").toLowerCase();
  const link = _esElLink(src.link);

  const iconName = src.icon || src.iconName || src.name;
  if (type === "icon" || (type === "shape" && (String(src.shape || "").toLowerCase() === "icon" || iconName && String(src.shape || "").toLowerCase() === "icon"))) {
    const color1 = _esCssColor(src.color || src.stroke, fallbackColor || "#1a1a1a");
    const sw1 = Math.max(1, Math.min(40, _esNum(src.strokeWidth, 2)));
    const svg = (typeof src.svg === "string" && src.svg.trim()) ? _esWrapIconSvg(_esSanitizeHtml(src.svg), color1, sw1) : _esWrapIconSvg(_esResolveIconSvg(iconName), color1, sw1);
    if (svg) {
      const out = Object.assign(box, {
        type: "shape", shape: "icon", svg,
        fill: "none",
        stroke: color1,
        strokeWidth: sw1
      });
      if (link) out.link = link;
      return out;
    }
  }

  if (type === "shape") {
    const raw = String(src.shape || "rect").trim();

    if (raw.toLowerCase() === "icon") {
      const color2 = _esCssColor(src.color || src.stroke || src.fill, fallbackColor || "#1a1a1a");
      const sw2 = Math.max(1, Math.min(40, _esNum(src.strokeWidth, 2)));
      const svg = (typeof src.svg === "string" && src.svg.trim()) ? _esWrapIconSvg(_esSanitizeHtml(src.svg), color2, sw2) : _esWrapIconSvg(_esResolveIconSvg(src.icon || src.iconName || src.name), color2, sw2);
      if (svg) {
        const out = Object.assign(box, {
          type: "shape", shape: "icon", svg,
          fill: "none",
          stroke: color2,
          strokeWidth: sw2
        });
        if (link) out.link = link;
        return out;
      }
    }
    const key = _ES_SHAPE_ALIAS[raw.toLowerCase()] || raw;
    const out = Object.assign(box, {
      type: "shape",
      shape: _ES_SHAPES.has(key) ? key : "rounded",
      fill: _esCssColor(src.fill, "#f97316"),
      stroke: _esCssColor(src.stroke, "none"),
      strokeWidth: Math.max(0, Math.min(40, _esNum(src.strokeWidth, 0)))
    });

    if (out.shape === "icon" && typeof src.svg === "string" && src.svg.trim()) {
      out.svg = _esSanitizeHtml(src.svg);
    }
    if (link) out.link = link;
    return out;
  }

  if (type === "image" || type === "video" || type === "audio") {
    const srcUrl = _esResolveImageSrc(src.src != null ? src.src : src.url, src.alt) || String(src.src || src.url || "");
    const out = Object.assign(box, { type, src: srcUrl });
    if (type === "image") {
      out.alt = String(src.alt == null ? "" : src.alt);

      const f = (v) => { const x = Number(v); return Number.isFinite(x) ? Math.max(0, Math.min(0.9, x)) : 0; };
      const crop = { l: f(src.crop && src.crop.l), t: f(src.crop && src.crop.t), r: f(src.crop && src.crop.r), b: f(src.crop && src.crop.b) };
      if (crop.l || crop.t || crop.r || crop.b) out.crop = crop;
      const bw = Math.max(0, Math.min(20, _esNum(src.borderWidth, 0)));
      if (bw) out.borderWidth = bw;
      if (bw) out.borderColor = _esCssColor(src.borderColor, "#000000");
      const fx = _esImageFx(src.fx);
      if (fx) out.fx = fx;
    }
    if (type === "video" && src.poster) out.poster = String(src.poster);
    if (link) out.link = link;
    return out;
  }

  if (type === "table") {
    const rawRows = Array.isArray(src.rows) ? src.rows : Array.isArray(src.data) ? src.data : [];
    const validStyles = ["grid", "plain", "blue", "green", "violet", "slate", "minimal", "pink", "lavender", "teal"];
    const rowArr = rawRows.slice(0, 30).map((r) => Array.isArray(r) ? r : [r]);
    const colCount = Math.max(1, rowArr.reduce((m, r) => Math.max(m, r.length), 0));
    const cols = Math.min(12, colCount);
    const alignOk = (v) => ["left", "center", "right"].includes(String(v)) ? String(v) : "";
    const valignOk = (v) => ["top", "middle", "bottom"].includes(String(v)) ? String(v) : "";
    const cellHtml = (v) => {
      const h = _esHtml(v);
      const m = h.match(/^<p>([\s\S]*)<\/p>\s*$/);
      return m ? m[1] : h;
    };
    const rows = rowArr.map((r) => {
      const cells = [];
      for (let c2 = 0; c2 < cols; c2++) {
        const cell = r[c2];
        if (cell && typeof cell === "object") {
          cells.push({
            html: cellHtml(cell.text != null ? cell.text : (cell.html != null ? cell.html : "")),
            fill: cell.fill ? _esCssColor(cell.fill, "") : "",
            align: alignOk(cell.align), valign: valignOk(cell.valign)
          });
        } else {
          cells.push({ html: cellHtml(cell == null ? "" : String(cell)), fill: "", align: "", valign: "" });
        }
      }
      return cells;
    });
    while (rows.length < 1) rows.push(Array.from({ length: cols }, () => ({ html: "", fill: "", align: "", valign: "" })));
    const out = Object.assign(box, {
      type: "table", rows,
      headerRow: src.headerRow == null ? true : !!src.headerRow,
      bandedRows: src.bandedRows == null ? true : !!src.bandedRows,
      style: validStyles.includes(String(src.style || "").toLowerCase()) ? String(src.style).toLowerCase() : "plain",
      borders: ["all", "none", "outer", "horizontal", "vertical"].includes(String(src.borders || "")) ? String(src.borders) : "all",
      borderColor: _esCssColor(src.borderColor, ""),
      borderWidth: Math.max(0, Math.min(6, _esNum(src.borderWidth, 1))),
      fontFamily: String(src.fontFamily || "DM Sans"),
      fontSize: Math.max(10, Math.min(28, _esNum(src.fontSize, 15))),
      color: _esCssColor(src.color, fallbackColor || "#1f2937"),
      cellPad: Math.max(2, Math.min(16, _esNum(src.cellPad, 6)))
    });
    if (link) out.link = link;
    return out;
  }

  const raw = src.text != null ? src.text : src.html != null ? src.html : "";
  let htmlVal = src.rawHtml != null ? _esSanitizeHtml(src.rawHtml) : _esHtml(raw);
  const singleP = String(htmlVal).match(/^<p[^>]*>([\s\S]*)<\/p>\s*$/);
  if (singleP && !/<p[\s>]/i.test(singleP[1])) htmlVal = singleP[1];
  const out = Object.assign(box, {
    type: "text",

    html: htmlVal,
    fontFamily: String(src.fontFamily || "DM Sans"),
    fontSize: Math.max(8, Math.min(48, _esNum(src.fontSize, 24))),
    bold: !!src.bold, italic: !!src.italic, underline: !!src.underline,
    color: _esCssColor(src.color, fallbackColor || "#1a1a1a"),

    highlight: (src.highlight === "none" || src.highlight === "") ? "transparent"
      : _esCssColor(src.highlight, "transparent"),
    textAlign: ["left", "center", "right", "justify"].includes(String(src.textAlign))
      ? String(src.textAlign) : "left",
    listType: src.listType === "ul" || src.listType === "ol" ? src.listType : ""
  });

  // Slides text boxes render with 8px/10px internal padding in the editor,
  // thumbnails and presentation. Compensate so the authored x/y/w/h are the
  // GLYPH box (aligned with shapes), not the element box. _aiPad guards the
  // double pass in _esBuildSlide (built elements are re-mapped once).
  if (!src._aiPad) {
    out.x = Math.max(0, out.x - 10);
    out.y = Math.max(0, out.y - 8);
    out.w = Math.min(_ES_CANVAS_W - out.x, out.w + 20);
    out.h = Math.min(_ES_CANVAS_H - out.y, out.h + 16);
    out._aiPad = 1;
  }

  if (link) out.link = link;
  return out;
}

const _ES_CANVAS_W = 960;
const _ES_CANVAS_H = 540;

const _ES_THEMES = {
  editorial: { id: "editorial", bg: "#f7f5f0", surface: "#ffffff", ink: "#1d2433", muted: "#5c6675", accent: "#2f4b7c", accentSoft: "#e2e8f3", onAccent: "#ffffff", border: "#dde3ec", tableStyle: "blue" },
  lavender: { id: "lavender", bg: "#f6f4fb", surface: "#ffffff", ink: "#28223a", muted: "#6f6786", accent: "#7c6aae", accentSoft: "#e7e0f6", onAccent: "#ffffff", border: "#ddd3f0", tableStyle: "lavender" },
  pastel: { id: "pastel", bg: "#fbf4f8", surface: "#ffffff", ink: "#38222e", muted: "#8a6a78", accent: "#cf6494", accentSoft: "#f9e2ee", onAccent: "#ffffff", border: "#f3d7e4", tableStyle: "pink" },
  ocean: { id: "ocean", bg: "#f0f6fa", surface: "#ffffff", ink: "#10303f", muted: "#4f6d7f", accent: "#1d7ea7", accentSoft: "#d8ecf6", onAccent: "#ffffff", border: "#cfe4f0", tableStyle: "teal" },
  forest: { id: "forest", bg: "#f1f6f0", surface: "#ffffff", ink: "#17301f", muted: "#4d6a55", accent: "#3d7a52", accentSoft: "#ddefdd", onAccent: "#ffffff", border: "#d3e5d2", tableStyle: "green" },
  sunset: { id: "sunset", bg: "#fdf5ec", surface: "#ffffff", ink: "#39240f", muted: "#8a6a52", accent: "#cf6a2a", accentSoft: "#fbe8d5", onAccent: "#ffffff", border: "#f5ddc4", tableStyle: "grid" },
  mono: { id: "mono", bg: "#ffffff", surface: "#f5f5f5", ink: "#161616", muted: "#6f6f6f", accent: "#161616", accentSoft: "#e9e9e9", onAccent: "#ffffff", border: "#e2e2e2", tableStyle: "minimal" },
  noir: { id: "noir", bg: "#14161d", surface: "#20242f", ink: "#eef1f6", muted: "#9aa3b5", accent: "#e8b34b", accentSoft: "#262c3a", onAccent: "#14161d", border: "#333a4a", tableStyle: "slate" }
};
const _ES_THEME_ORDER = ["editorial", "lavender", "pastel", "ocean", "forest", "sunset"];
function _esPalette(i) {
  return _ES_THEMES[_ES_THEME_ORDER[Math.abs(_esNum(i, 0)) % _ES_THEME_ORDER.length]];
}
function _esTint(hex, amt) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v) => {
    const out = amt >= 0 ? v + (255 - v) * amt : v * (1 + amt);
    return Math.max(0, Math.min(255, Math.round(out)));
  };
  return "#" + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("");
}
function _esDeckTheme(data, slide) {
  try {
    if (data && data._esTheme) return data._esTheme;
    let t = null;
    const wantName = String((data && data.theme) || "").toLowerCase().trim();
    if (wantName && _ES_THEMES[wantName]) t = Object.assign({}, _ES_THEMES[wantName]);
    if (!t) {
      const hay = [data && data.title, data && data.topic, slide && slide.title,
        String((data && data.content) || "").slice(0, 2000), String((slide && slide.content) || "").slice(0, 2000)]
        .join(" ").toLowerCase();
      if (/(pastel|cute|kawaii|pink|sweet|dreamy|sakura)/.test(hay)) t = Object.assign({}, _ES_THEMES.pastel);
      else if (/(lavender|purple|violet|magic|dream)/.test(hay)) t = Object.assign({}, _ES_THEMES.lavender);
      else if (/(ocean|sea|water|marine|beach|travel|underwater)/.test(hay)) t = Object.assign({}, _ES_THEMES.ocean);
      else if (/(nature|forest|eco|garden|plant|earth|environment)/.test(hay)) t = Object.assign({}, _ES_THEMES.forest);
      else if (/(sunset|vintage|retro|warm|autumn|cozy)/.test(hay)) t = Object.assign({}, _ES_THEMES.sunset);
      else if (/(dark|neon|cyber|gaming|esport|night|space|horror)/.test(hay)) t = Object.assign({}, _ES_THEMES.noir);
      else if (/(minimal|mono|corporate|business|professional|finance|legal)/.test(hay)) t = Object.assign({}, _ES_THEMES.mono);
      else {
        const seed = String((data && data.title) || (slide && slide.title) || "presentation");
        let h = 0;
        for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
        t = Object.assign({}, _ES_THEMES[_ES_THEME_ORDER[h % _ES_THEME_ORDER.length]]);
      }
    }
    const accent = String((data && data.accent) || (slide && slide.accent) || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(accent)) {
      t.accent = accent;
      t.accentSoft = _esTint(accent, 0.86);
      t.onAccent = "#ffffff";
      if (/^#[0-9a-f]{6}$/i.test(t.bg)) t.bg = _esTint(accent, 0.94);
    }
    const bg = (data && data.background) || (slide && slide.background) || "";
    if (bg) {
      t.bg = bg;
      if (_esIsDarkBg(bg) && !(data && data.textColor) && !(slide && slide.textColor)) {
        t.ink = "#f4f6fa"; t.muted = "rgba(255,255,255,0.72)"; t.surface = "rgba(255,255,255,0.10)"; t.border = "rgba(255,255,255,0.22)";
      }
    }
    if (data) { try { data._esTheme = t; } catch (e) {} }
    return t;
  } catch (e) {
    return Object.assign({}, _ES_THEMES.editorial);
  }
}
function _esIconForText(t) {
  const s = String(t || "").toLowerCase();
  const rules = [
    [/(origin|history|beginning|roots|folklore|evolution|journey)/, "Compass"],
    [/(growth|trend|popular|rise|expand|success)/, "TrendingUp"],
    [/music|song|sound|audio|band/, "Music"],
    [/game|gaming|play|esport|level/, "Gamepad2"],
    [/community|people|users|social|fandom|audience|friend/, "Users"],
    [/design|art|style|fashion|creative|draw/, "PenTool"],
    [/speak|speech|talk|language|voice|conversation|words/, "MessageCircle"],
    [/idea|concept|think|mind|brain/, "Lightbulb"],
    [/world|global|internet|online|web|virtual/, "Globe"],
    [/nature|animal|plant|garden|earth|leaf|cat|dog/, "Leaf"],
    [/technology|code|software|digital|computer|robot|data/, "Cpu"],
    [/money|price|cost|market|business|sales|profit/, "DollarSign"],
    [/food|coffee|eat|drink|cook/, "Coffee"],
    [/camera|photo|visual|look|watch|video/, "Camera"],
    [/health|heart|care|love/, "Heart"],
    [/travel|place|visit|adventure/, "MapPin"],
    [/learn|study|book|read|school|education/, "BookOpen"],
    [/quality|best|top|award|win|champion/, "Award"],
    [/fun|playful|cute|happy|joy/, "Smile"],
    [/goal|target|aim|focus/, "Target"],
    [/save|protect|shield|secure/, "Shield"],
    [/time|fast|speed|energy|power/, "Zap"],
    [/group|team|together/, "Users"]
  ];
  for (const [re, name] of rules) { if (re.test(s)) return name; }
  const names = ["Star", "Heart", "Zap", "Award", "Layers", "Compass"];
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return names[h % names.length];
}
function _esStatOf(it) {
  const lab = String((it && it.label) || "").trim();
  const txt = String((it && it.text) || "").trim();
  const numRe = /^[$€£¥]?\d[\d.,]*\s*(?:%|percent|×|x|k|m|bn|trillion|billion|million|\+)?$/i;
  if (lab && numRe.test(lab)) return { value: lab, caption: txt, isStat: true };
  const m = txt.match(/^([$€£¥]?\d[\d.,]*\s*(?:%|percent|×|x|k|m|bn|\+)?)\s+([\s\S]+)$/);
  if (m) return { value: m[1].trim(), caption: (lab ? lab + ": " : "") + m[2], isStat: true };
  return { value: lab || txt.split(/\s+/)[0] || "", caption: lab ? txt : txt.replace(/^\S+\s*/, ""), isStat: false };
}
function _esParseMdTable(content) {
  const lines = String(content || "").split("\n").map((l) => l.trim()).filter((l) => l.indexOf("|") >= 0);
  if (lines.length < 2) return null;
  const rows = lines.map((l) => l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((s2) => s2.trim()))
    .filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c)));
  if (rows.length < 2) return null;
  const cols = Math.max.apply(null, rows.map((r) => r.length));
  if (!cols) return null;
  return rows.map((r) => { while (r.length < cols) r.push(""); return r; });
}

function _esSlideItems(md) {
  const lines = String(md == null ? "" : md).replace(/\r/g, "").split("\n");
  const items = [];
  let cur = null;
  const push = () => { if (cur && cur.text.trim()) items.push(cur); cur = null; };
  let mode = "";

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) { if (mode !== "para") push(); mode = ""; continue; }

    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    const b = line.match(/^\s*(?:[-*+•‣▪])\s+(.*)$/);
    const n = line.match(/^\s*(\d{1,2})[.)]\s+(.*)$/);

    const l = line.match(/^\s*\*\*(.+?)\*\*\s*[:：—–-]?\s*(.*)$/);

    if (h) { push(); mode = "h"; cur = { marker: "", label: "", text: h[2].trim() }; push(); continue; }
    if (l) {
      push();
      mode = "lab";
      cur = { marker: "", label: l[1].trim(), text: (l[2] || "").trim() };
      continue;
    }

    if (b) { if (mode === "n" || mode === "ul" || mode === "para") push(); mode = "ul"; if (!cur) cur = { marker: "", label: "", text: "", bullet: true }; cur.bullet = true; cur.text = (cur.text ? cur.text + " " : "") + b[1].trim(); continue; }
    if (n) { if (mode === "ul" || mode === "n" || mode === "para") push(); mode = "n"; cur = { marker: n[1], label: "", text: n[2].trim() }; continue; }

    if (/^\s*\|.*\|\s*$/.test(line) || /^\s*(```|~~~)/.test(line) || /^\s*([-*_]\s*){3,}$/.test(line)) {
      push(); mode = "raw";
      cur = { marker: "", label: "", text: line.trim() };
      continue;
    }
    if (mode === "raw" && cur) { cur.text += "\n" + line.trim(); continue; }
    if (cur && (mode === "ul" || mode === "n" || mode === "h" || mode === "lab")) { cur.text += " " + line.trim(); continue; }
    if (cur && mode === "para") { cur.text += " " + line.trim(); continue; }
    mode = "para";
    cur = { marker: "", label: "", text: line.trim() };
  }
  push();

  items.forEach((it) => {
    if (!it.label) {
      const m = it.text.match(/^\*\*(.+?)\*\*\s*[:：—–-]?\s*(.*)$/s);
      if (m && m[1].trim()) { it.label = m[1].trim(); it.text = (m[2] || "").trim() || it.label; }
    }
    it.label = String(it.label || "").replace(/[:：]\s*$/, "").trim();
    it.text = it.text.replace(/\*\*/g, "").replace(/^#+\s*/, "").trim();

    if (!it.text) it.text = it.label;
  });
  return items.filter((it) => it.text);
}

function _esEsc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function _esCard(p, x, y, w, h, text, z, opts) {
  const o = opts || {};
  const padX = o.padX != null ? o.padX : 18;
  const padY = o.padY != null ? o.padY : 14;
  const els = [];
  els.push({
    type: "shape", shape: "rounded", x, y, w, h, z,
    fill: p.surface, stroke: p.border, strokeWidth: 1, opacity: o.opacity != null ? o.opacity : 1
  });

  let indent = 0;
  if (o.marker && o.badge) {
    els.push({ type: "shape", shape: "ellipse", x: x + padX, y: y + padY, w: 26, h: 26, z: z + 1, fill: p.accent, stroke: "none", strokeWidth: 0 });
    els.push(_esSlideElement({ text: o.marker, x: x + padX, y: y + padY + 2, w: 26, h: 22, fontSize: 13, bold: true, color: p.onAccent, textAlign: "center" }, z + 2, p.onAccent));
    indent = 36;
  } else if (o.icon && _esResolveIconSvg(o.icon)) {
    els.push({ type: "shape", shape: "ellipse", x: x + padX, y: y + padY, w: 36, h: 36, z: z + 1, fill: p.accentSoft, stroke: "none", strokeWidth: 0 });
    els.push({ type: "icon", name: o.icon, x: x + padX + 8, y: y + padY + 8, w: 20, h: 20, z: z + 2, color: p.accent, strokeWidth: 2 });
    indent = 48;
  } else if (o.marker) {
    els.push({ type: "shape", shape: "rounded", x: x + padX, y: y + padY + 2, w: 4, h: Math.min(22, Math.max(8, h - padY * 2)), z: z + 1, fill: p.accent, stroke: "none", strokeWidth: 0 });
    indent = 14;
  }

  const body = _esHtml(text).replace(/<\/p>\s*<p[^>]*>/gi, "<br>").replace(/<\/?p[^>]*>/gi, "");
  const rawHtml = o.label
    ? '<div style="margin:0"><strong style="color:' + p.ink + '">' + _esEsc(o.label) + "</strong>" +
      (body ? '<br><span style="color:' + p.muted + '">' + body + "</span>" : "") + "</div>"
    : body;
  els.push(_esSlideElement({
    rawHtml, x: x + padX + indent, y: y + padY + (indent ? 5 : 0),
    w: Math.max(40, w - padX * 2 - indent),
    h: Math.max(20, h - padY * 2),
    fontSize: o.fontSize || 15, fontFamily: "DM Sans", color: p.ink, textAlign: "left"
  }, z + 2, p.ink));
  return els;
}

function _esSlideHeader(p, title, z, o) {
  const els = [];
  const t = String(title || "").trim();
  let y = 36;
  if (o && o.eyebrow) {
    els.push(_esSlideElement({
      text: String(o.eyebrow).toUpperCase(), x: 64, y, w: 700, h: 20,
      fontSize: 12, bold: true, color: p.accent, textAlign: "left", fontFamily: "DM Sans"
    }, z++, p.accent));
    y = 60;
  }
  if (t) {
    const fs = t.length > 52 ? 30 : t.length > 28 ? 34 : 38;
    els.push(_esSlideElement({
      text: t, x: 64, y, w: 832, h: Math.round(fs * 1.4),
      fontSize: fs,
      bold: true, fontFamily: "Montserrat", color: p.ink, textAlign: "left"
    }, z++, p.ink));
    const barY = y + Math.round(fs * 1.3) + 10;
    els.push({ type: "shape", shape: "rounded", x: 64, y: barY, w: 56, h: 6, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0 });
    y = barY + 16;
  }
  return { els, z, bottom: y };
}

function _esSlideFooter(p, z, o) {
  const els = [];
  const label = o && o.deckTitle ? String(o.deckTitle) : "";
  if (label) {
    els.push(_esSlideElement({ text: label, x: 64, y: 513, w: 560, h: 18, fontSize: 11, color: p.muted, textAlign: "left" }, z++, p.muted));
  }
  els.push(_esSlideElement({
    text: String((o && o.index != null ? o.index : 0) + 1), x: 864, y: 513, w: 32, h: 18,
    fontSize: 11, bold: true, color: p.muted, textAlign: "right"
  }, z++, p.muted));
  return { els, z };
}

function _esDesignCover(title, subtitle, p, notes, o) {
  const opts = o || {};
  const els = [];
  let z = 1;

  els.push({ type: "shape", shape: "ellipse", x: 600, y: -60, w: 440, h: 440, z: z++, fill: p.accentSoft, stroke: "none", strokeWidth: 0, opacity: 0.65 });
  els.push({ type: "shape", shape: "donut", x: 36, y: 426, w: 170, h: 170, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0, opacity: 0.14 });
  els.push({ type: "shape", shape: "rect", x: 0, y: 0, w: 10, h: _ES_CANVAS_H, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0 });

  const t = String(title || "").trim();
  let ty = 158;
  if (opts.eyebrow) {
    const pillW = Math.min(360, 34 + String(opts.eyebrow).length * 8);
    els.push({ type: "shape", shape: "rounded", x: 64, y: 118, w: pillW, h: 28, z: z++, fill: p.accentSoft, stroke: "none", strokeWidth: 0 });
    els.push(_esSlideElement({
      text: String(opts.eyebrow).toUpperCase(), x: 64, y: 125, w: pillW, h: 20,
      fontSize: 11, bold: true, color: p.accent, textAlign: "center"
    }, z++, p.accent));
    ty = 168;
  } else {
    els.push({ type: "shape", shape: "rounded", x: 64, y: 134, w: 56, h: 7, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0 });
  }

  if (opts.image) {
    els.push({ type: "shape", shape: "rounded", x: 584, y: 76, w: 316, h: 388, z: z++, fill: p.surface, stroke: p.border, strokeWidth: 1 });
    els.push({ type: "image", src: opts.image, alt: opts.imageAlt || t, x: 596, y: 88, w: 292, h: 364, z: z++ });
  } else {
    const iconName = _esIconForText(t + " " + (subtitle || ""));
    els.push({ type: "shape", shape: "ellipse", x: 616, y: 130, w: 264, h: 264, z: z++, fill: p.accentSoft, stroke: "none", strokeWidth: 0, opacity: 0.85 });
    els.push({ type: "shape", shape: "ellipse", x: 668, y: 182, w: 160, h: 160, z: z++, fill: p.surface, stroke: "none", strokeWidth: 0 });
    if (_esResolveIconSvg(iconName)) {
      els.push({ type: "icon", name: iconName, x: 712, y: 226, w: 72, h: 72, z: z++, color: p.accent, strokeWidth: 1.6 });
    } else {
      els.push({ type: "shape", shape: "star", x: 716, y: 230, w: 64, h: 64, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0 });
    }
  }

  const fsT = t.length > 56 ? 34 : t.length > 36 ? 42 : 50;
  const cplT = Math.max(8, Math.floor(500 / (fsT * 0.52)));
  const titleLines = Math.max(1, Math.ceil((t.length || 1) / cplT));
  if (t) {
    els.push(_esSlideElement({
      text: t, x: 64, y: ty, w: 500, h: Math.round(titleLines * fsT * 1.3) + 10,
      fontSize: fsT,
      bold: true, fontFamily: "Montserrat", color: p.ink, textAlign: "left"
    }, z++, p.ink));
  }
  const s = String(subtitle || "").trim();
  if (s) {
    els.push(_esSlideElement({
      text: s, x: 64, y: ty + titleLines * Math.round(fsT * 1.3) + 26, w: 480, h: 96, fontSize: 20, fontFamily: "DM Sans", color: p.muted, textAlign: "left"
    }, z++, p.muted));
  }
  if (opts.deckTitle) {
    els.push(_esSlideElement({ text: String(opts.deckTitle), x: 64, y: 508, w: 560, h: 18, fontSize: 11, color: p.muted, textAlign: "left" }, z++, p.muted));
  }
  return { background: _esSlideBg(p.bg), elements: els, notes: String(notes == null ? "" : notes) };
}

function _esDesignContent(title, items, p, notes, o) {
  const opts = o || {};
  const els = [];
  let z = 1;
  const layout = String(opts.layout || "cards").toLowerCase();
  const list = Array.isArray(items) ? items : [];
  const n = list.length;

  els.push({ type: "shape", shape: "ellipse", x: 826, y: -84, w: 250, h: 250, z: z++, fill: p.accentSoft, stroke: "none", strokeWidth: 0, opacity: 0.5 });

  const finish = () => {
    const foot = _esSlideFooter(p, z, opts);
    els.push.apply(els, foot.els); z = foot.z;
    return { background: _esSlideBg(p.bg), elements: els, notes: String(notes == null ? "" : notes) };
  };

  if (layout === "closing") {
    const cTitleH = Math.round(42 * 1.3);
    const blockH = 6 + 18 + cTitleH + 16 + 26;
    const barY = Math.max(110, Math.round((540 - blockH) / 2) - 14);
    els.push({ type: "shape", shape: "rounded", x: 452, y: barY, w: 56, h: 6, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0 });
    const t = String(title || "").trim();
    if (t) {
      els.push(_esSlideElement({
        text: t, x: 130, y: barY + 24, w: 700, h: cTitleH + 8, fontSize: 42, bold: true,
        fontFamily: "Montserrat", color: p.ink, textAlign: "center"
      }, z++, p.ink));
    }
    const body = list.map((it) => it.label ? it.label + ": " + it.text : it.text).filter(Boolean).join("  ");
    if (body) {
      els.push(_esSlideElement({
        text: body, x: 180, y: barY + 24 + cTitleH + 16, w: 600, h: 120, fontSize: 18, fontFamily: "DM Sans", color: p.muted, textAlign: "center"
      }, z++, p.muted));
    }
    return finish();
  }

  const head = _esSlideHeader(p, title, z, opts);
  els.push.apply(els, head.els); z = head.z;
  const top = head.bottom + 16;
  const bottom = 498;
  const availH = Math.max(120, bottom - top);
  const gap = 16;

  const pushCard = (x, y, w, h, it, cardOpts) => {
    const c = _esCard(p, x, y, w, h, it.text, z, cardOpts);
    els.push.apply(els, c); z += 3;
  };
  const iconFor = (it) => _esIconForText((it.label || "") + " " + (it.text || ""));

  if (layout === "table" && opts.tableRows && opts.tableRows.length) {
    const tFont = opts.tableRows.length > 7 ? 13 : 15;
    const tH = Math.max(150, Math.min(availH - 12, opts.tableRows.length * (tFont <= 13 ? 44 : 54)));
    els.push({
      type: "table", x: 64, y: top + Math.max(6, Math.round((availH - tH) / 2)), w: 832,
      h: tH,
      z: z++, rows: opts.tableRows, headerRow: true, bandedRows: true,
      style: p.tableStyle || "plain",
      fontSize: tFont, fontFamily: "DM Sans", color: p.ink
    });
    return finish();
  }

  if (layout === "quote" && n >= 1) {
    const it = list[0];
    els.push(_esSlideElement({
      text: "\u201C", x: 130, y: top + 6, w: 700, h: 84, fontSize: 84, bold: true, color: p.accent, textAlign: "center"
    }, z++, p.accent));
    els.push(_esSlideElement({
      text: it.text, x: 160, y: top + 104, w: 640, h: 170, fontSize: 27, italic: true,
      fontFamily: "DM Serif Display", color: p.ink, textAlign: "center"
    }, z++, p.ink));
    if (it.label) {
      const qLines = Math.max(1, Math.ceil(String(it.text || "").length / Math.max(10, Math.floor(640 / 13))));
      els.push(_esSlideElement({
        text: String(it.label).toUpperCase(), x: 230, y: top + 104 + qLines * 36 + 12, w: 500, h: 22,
        fontSize: 12, bold: true, color: p.muted, textAlign: "center"
      }, z++, p.muted));
    }
    return finish();
  }

  if (layout === "comparison" && n >= 2) {
    const cardW = 400;
    const cmpLines = (it) => Math.max(1, Math.ceil(_esStripHtmlTags(it.text).length / Math.max(8, Math.floor((cardW - 84) / 8))));
    const cardH = Math.max(120, Math.min(320, availH, Math.max(cmpLines(list[0]), cmpLines(list[1])) * 22 + 58));
    const y = top + Math.max(0, Math.round((availH - cardH) / 2));
    list.slice(0, 2).forEach((it, i) => {
      const x = i === 0 ? 64 : 496;
      pushCard(x, y, cardW, cardH, it, { label: it.label || ("Option " + (i + 1)), fontSize: 16, icon: iconFor(it), padX: 22, padY: 18 });
    });
    els.push({ type: "shape", shape: "ellipse", x: 457, y: y + Math.round(cardH / 2) - 23, w: 46, h: 46, z: z + 1, fill: p.accent, stroke: "none", strokeWidth: 0 });
    els.push(_esSlideElement({
      text: "VS", x: 457, y: y + Math.round(cardH / 2) - 10, w: 46, h: 24, fontSize: 15, bold: true,
      color: p.onAccent, textAlign: "center"
    }, z + 2, p.onAccent));
    z += 3;
    return finish();
  }

  if (layout === "timeline" && n >= 2 && n <= 5) {
    const cardW = Math.round((832 - gap * (n - 1)) / n);
    const lineY = top + 62;
    els.push({ type: "shape", shape: "rect", x: 84, y: lineY + 16, w: 792, h: 4, z: z++, fill: p.accent, stroke: "none", strokeWidth: 0, opacity: 0.35 });
    const tlLines = (it) => Math.max(1, Math.ceil(_esStripHtmlTags(it.text).length / Math.max(8, Math.floor((cardW - 36) / 7))));
    const cardH = Math.max(104, Math.min(availH - 130, Math.max.apply(null, list.map((it) => Math.round(34 + (it.label ? 19 : 0) + tlLines(it) * 20)))));
    list.forEach((it, i) => {
      const x = 64 + i * (cardW + gap);
      const cx = x + Math.round(cardW / 2);
      els.push({ type: "shape", shape: "ellipse", x: cx - 18, y: lineY, w: 36, h: 36, z: z + 1, fill: p.accent, stroke: "none", strokeWidth: 0 });
      els.push(_esSlideElement({
        text: String(i + 1), x: cx - 18, y: lineY + 9, w: 36, h: 24, fontSize: 15, bold: true,
        color: p.onAccent, textAlign: "center"
      }, z + 2, p.onAccent));
      z += 3;
      pushCard(x, top + 118, cardW, cardH, it, { label: it.label, fontSize: 14 });
    });
    return finish();
  }

  if (layout === "stat" && n >= 1) {
    const show = list.slice(0, 4);
    const cardW = Math.round((832 - gap * (show.length - 1)) / show.length);
    const cardH = Math.min(220, availH);
    const y = top + Math.max(0, Math.round((availH - cardH) / 2));
    show.forEach((it, i) => {
      const x = 64 + i * (cardW + gap);
      const st = _esStatOf(it);
      els.push({ type: "shape", shape: "rounded", x, y, w: cardW, h: cardH, z: z, fill: p.surface, stroke: p.border, strokeWidth: 1 });
      els.push({ type: "shape", shape: "rounded", x: x + 18, y: y + 18, w: 34, h: 5, z: z + 1, fill: p.accent, stroke: "none", strokeWidth: 0 });
      els.push(_esSlideElement({
        text: st.value, x: x + 18, y: y + 38, w: cardW - 36, h: 62, fontSize: st.value.length > 7 ? 38 : 46,
        bold: true, fontFamily: "Montserrat", color: p.accent, textAlign: "left"
      }, z + 2, p.accent));
      els.push(_esSlideElement({
        text: st.caption, x: x + 18, y: y + 112, w: cardW - 36, h: cardH - 126, fontSize: 15,
        fontFamily: "DM Sans", color: p.muted, textAlign: "left"
      }, z + 2, p.muted));
      z += 3;
    });
    return finish();
  }

  if (layout === "paragraph" && n === 1) {
    pushCard(64, top + 8, 832, availH - 16, list[0], { label: list[0].label, fontSize: 18, padX: 30, padY: 24 });
    return finish();
  }

  if (layout === "image" && opts.image && n >= 1) {
    els.push({ type: "shape", shape: "rounded", x: 548, y: top, w: 348, h: availH, z: z++, fill: p.surface, stroke: p.border, strokeWidth: 1 });
    els.push({ type: "image", src: opts.image, alt: opts.imageAlt || title || "", x: 560, y: top + 12, w: 324, h: availH - 24, z: z++ });
    const w = 452;
    let iy = top;
    list.forEach((it) => {
      const cpl = Math.max(10, Math.floor((w - 84) / 7));
      const lines = Math.max(1, Math.ceil(String(it.text || "").length / cpl));
      const ch = Math.max(62, Math.min(availH, Math.round(33 + (it.label ? 18 : 0) + lines * 18)));
      pushCard(64, iy, w, ch, it, { label: it.label, fontSize: 14, icon: iconFor(it) });
      iy += ch + gap;
    });
    return finish();
  }

  const cols = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : 3;
  const cardW = Math.round((832 - gap * (cols - 1)) / cols);
  const numbered = n > 1 && list.every((it) => !!it.marker && /^\d+$/.test(it.marker));
  const bulleted = !numbered && n > 1 && list.every((it) => !!it.bullet);
  const fontSize = cols === 3 ? 14 : cols === 2 ? (n > 2 ? 15 : 16) : 17;
  const estLines = (it, wCells, fs) => {
    const textW = Math.max(60, wCells);
    const cpl = Math.max(8, Math.floor(textW / (fs * 0.5)));
    return Math.max(1, Math.ceil(_esStripHtmlTags(it.text).length / cpl));
  };
  const estH = (it) => {
    const indentEst = numbered ? 36 : (it.label ? 48 : 0);
    const lines = estLines(it, cardW - 36 - indentEst, fontSize);
    return Math.max(64, Math.min(availH, Math.round(33 + (it.label ? fontSize * 1.3 : 0) + lines * fontSize * 1.3)));
  };
  const rowGroups = [];
  for (let i = 0; i < n; i += cols) rowGroups.push(list.slice(i, i + cols));
  const rowHs = rowGroups.map((row) => Math.max.apply(null, row.map(estH)));
  const totalH = rowHs.reduce((a, b2) => a + b2, 0) + gap * Math.max(0, rowGroups.length - 1);
  const centerOff = Math.max(0, Math.round((availH - totalH) / 2));
  let cy = top + (rowGroups.length > 1 ? Math.min(44, centerOff) : centerOff);
  rowGroups.forEach((row, ri) => {
    const rowW = row.length * cardW + (row.length - 1) * gap;
    row.forEach((it, ci) => {
      const x = 64 + Math.round((832 - rowW) / 2) + ci * (cardW + gap);
      const marker = numbered ? String(Number(it.marker)) : bulleted ? "\u2022" : "";
      pushCard(x, cy, cardW, rowHs[ri], it, {
        label: it.label, marker, badge: numbered,
        icon: (!numbered && !bulleted && it.label) ? iconFor(it) : "",
        textH: fontSize + 4, fontSize
      });
    });
    cy += rowHs[ri] + gap;
  });

  return finish();
}

function _esBuildSlide(s, data, index) {
  const src = s && typeof s === "object" ? s : {};
  const notes = String(src.notes == null ? "" : src.notes);
  const ix = _esNum(index, 0);

  const hasBg = !!(src.background || (data && data.background));
  const hasText = !!(src.textColor || (data && data.textColor));
  const bg = src.background || (data && data.background) || "#ffffff";
  const textColor = src.textColor || (data && data.textColor) || "#1a1a1a";
  const slide = { id: _esUid("sld_"), background: _esSlideBg(bg), elements: [], notes };
  let els = [];

  if (Array.isArray(src.elements) && src.elements.length) {
     const defaultInk = (!hasText && _esIsDarkBg(bg)) ? "#ffffff" : textColor;
     els = src.elements.map((el, j) => _esSlideElement(el || {}, j + 1, defaultInk));

    if (!hasBg) {
      const p = Object.assign({}, _esDeckTheme(data, src));
    if (!hasText && _esIsDarkBg(bg)) { textColor = "#ffffff"; }
    if (hasText) { p.ink = textColor; p.muted = textColor; }
    else if (_esIsDarkBg(bg)) { p.ink = "#ffffff"; p.muted = "rgba(255,255,255,0.7)"; }
      slide.background = _esSlideBg(p.bg);
      if (!hasText) {
        els = els.map((el) => Object.assign({}, el, { color: el.color === "#1a1a1a" ? p.ink : el.color }));
      }
    }
  } else {

    const p = _esDeckTheme(data, src);
    const title = String(src.title == null ? "" : src.title).trim();
    const content = String(src.content == null ? "" : src.content);
    const layoutRaw = String(src.layout || "").toLowerCase().trim();
    const tableRows = _esParseMdTable(content);
    const items = tableRows ? [] : _esSlideItems(content);
    const imageRaw = src.image || src.img || src.heroImage || src.picture || "";
    const imageSrc = imageRaw ? (_esResolveImageSrc(imageRaw, src.imageAlt || src.alt || "") || "") : "";
    const designed = !!(title || items.length || tableRows);
    if (designed) {
      const o = {
        index: ix,
        eyebrow: String(src.eyebrow || src.kicker || "").trim(),
        deckTitle: (data && data.title) || "",
        image: imageSrc,
        imageAlt: String(src.imageAlt || src.alt || title || "")
      };
      let layout = (layoutRaw === "compare") ? "comparison" : layoutRaw;
      if (layout === "title") layout = "cover";
      if (tableRows) { layout = "table"; o.tableRows = tableRows; }
      else if (layoutRaw === "table" && items.length >= 2) {
        o.tableRows = [["Item", "Detail"]].concat(items.map((it) => [it.label || "Item", it.text]));
        layout = "table";
      } else if (!layout || layout === "content" || layout === "bullets" || layout === "cards") {
        if (items.length === 2 && items.every((it) => !!it.label)) layout = "comparison";
        else if (items.length >= 3 && items.length <= 5 && items.slice(0, 3).every((it) => /^(\d+)$/.test(it.marker || ""))) layout = "timeline";
        else if (items.length >= 2 && items.length <= 4 && items.filter((it) => _esStatOf(it).isStat).length >= 2) layout = "stat";
        else if (items.length === 1 && !items[0].label && !items[0].marker && items[0].text.length <= 150) layout = "quote";
        else if (items.length === 1 && items[0].text.length > 180) layout = "paragraph";
        else if (imageSrc && items.length) layout = "image";
        else layout = "cards";
      }
      if (layout === "image" && !imageSrc) layout = "cards";
      const closingTitle = /thank|conclusion|summary|recap|questions|q\s*&\s*a/i.test(title);
      if (ix > 0 && layoutRaw !== "table" && !tableRows && closingTitle && items.length <= 2 && layoutRaw !== "cards" && layoutRaw !== "bullets" && layoutRaw !== "content") layout = "closing";
      o.layout = layout;
      const wantCover = layout === "cover" || (ix === 0 && !tableRows && layoutRaw !== "content" && layoutRaw !== "bullets" && layoutRaw !== "cards" && items.length <= 1);
      let built;
      if (wantCover) {
        const sub = String(src.subtitle || src.sub || "").trim()
          || (items[0] ? (items[0].label ? items[0].label + ": " + items[0].text : items[0].text) : "");
        built = _esDesignCover(title || (data && data.title) || "", sub, p, notes, o);
      } else {
        built = _esDesignContent(title, items, p, notes, o);
      }
      slide.background = hasBg ? _esSlideBg(bg) : built.background;
      els = built.elements.map((el, j) => _esSlideElement(el, j + 1, hasText ? textColor : undefined));
    } else {
      let z = 1;
      if (title) els.push(_esSlideElement({ text: title, x: 60, y: 44, w: 840, h: 90, fontSize: 32, bold: true, fontFamily: "Montserrat", color: textColor }, z++, textColor));
      if (content) els.push(_esSlideElement({ text: content, x: 60, y: 168, w: 840, h: 320, fontSize: 18, fontFamily: "DM Sans", color: textColor }, z++, textColor));
      if (!els.length) els.push(_esSlideElement({ text: "", x: 60, y: 44, w: 840, h: 90, fontSize: 32, bold: true, fontFamily: "Montserrat", color: textColor }, z++, textColor));
    }
  }
slide.elements = els;

  if (src.transition && typeof src.transition === "object") {
    const tr = src.transition;
    const ttype = _ES_TRANSITIONS.includes(String(tr.type || "").toLowerCase()) ? String(tr.type).toLowerCase() : "none";
    const dur = Number(tr.duration);
    const out = { type: ttype, duration: Number.isFinite(dur) && dur > 0 ? Math.min(10, dur) : 0.7 };
    if (tr.onClick === false) out.onClick = false;
    if (tr.autoAfter === true) {
      const secs = Number(tr.afterSec);
      out.autoAfter = true;
      out.afterSec = Number.isFinite(secs) && secs > 0 ? Math.min(600, Math.round(secs)) : 5;
    }
    if (ttype !== "none" || out.autoAfter) slide.transition = out;
  }
  if (Array.isArray(src.animations) && src.animations.length) {
    slide.animations = src.animations.map((a) => {
      const t = Number(a && a.target);
      const targetEl = els[Number.isFinite(t) ? t : 0];
      if (!targetEl) return null;
      const type = _ES_ANIM_TYPES.includes(String(a.type).toLowerCase()) ? String(a.type).toLowerCase() : "fade";

      const start = _ES_ANIM_STARTS.includes(String(a.start || "").toLowerCase()) ? String(a.start).toLowerCase() : "click";
      const dur = Number(a.duration);
      const delay = Number(a.delay);
      const out = {
        id: _esUid("anm_"), elementId: targetEl.id, type, start,
        duration: Number.isFinite(dur) && dur > 0 ? Math.min(10, dur) : 0.5
      };
      if (Number.isFinite(delay) && delay > 0) out.delay = Math.min(60, delay);
      return out;
    }).filter(Boolean);
  }
  return slide;
}
async function _esImportSlides(data) {
  await _esLoadIconDb();
  const id = "pres_" + Date.now() + "_" + generateSecureId(9);
  const now = Date.now();
  const title = _esPlainText(data.title) || "Imported Presentation";
  const slides = _esSplitSlides(data).map((s, i) => _esBuildSlide(s, data, i));
  const pres = { id, title, createdAt: now, updatedAt: now, slides };
  let idx = await _esStoreGet("emeraldcore.storage.suite.slides");
  idx = Array.isArray(idx) ? idx : [];
  idx.unshift({ id, title, updatedAt: now, slideCount: slides.length });
  await _esStoreSet("emeraldcore.storage.suite.slides", idx);
  await _esStoreSet("emeraldcore.storage.suite.slides." + id, pres);
  return id;
}
function _esColIndex(letter) {
  let n = 0;
  const s = String(letter || "").toUpperCase();
  for (let i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
  return n - 1;
}

function _esBorderSide(v) {
  if (v == null || v === false) return null;
  if (typeof v === "string") return { style: _ES_BORDER_STYLES.includes(v) ? v : "thin", color: "#4a4a4a" };
  if (typeof v !== "object") return null;
  const st = String(v.style == null ? "thin" : v.style).toLowerCase();
  return { style: _ES_BORDER_STYLES.includes(st) ? st : "thin", color: String(v.color || "#4a4a4a") };
}
function _esBorder(v) {
  if (!v || typeof v !== "object") return null;
  const b = { t: _esBorderSide(v.t || v.top), r: _esBorderSide(v.r || v.right), b: _esBorderSide(v.b || v.bottom), l: _esBorderSide(v.l || v.left) };
  return (b.t || b.r || b.b || b.l) ? b : null;
}
function _esCellStyle(st) {
  const o = {};
  if (!st) return null;
  if (st.bold) o.bold = true;
  if (st.italic) o.italic = true;
  if (st.underline) o.underline = st.underline === 2 || st.underline === "double" ? 2 : 1;
  if (st.strike) o.strike = true;
  if (st.color) o.color = String(st.color);
  if (st.backgroundColor || st.fill) o.backgroundColor = String(st.backgroundColor || st.fill);
  const halign = String(st.halign || st.horizontal || "").toLowerCase();
  if (_ES_SHEET_ALIGN_H.includes(halign)) o.halign = halign;
  const valign = String(st.valign || st.vertical || "").toLowerCase();
  if (_ES_SHEET_ALIGN_V.includes(valign)) o.valign = valign;
  if (st.wrap) o.wrap = true;
  if (Number.isFinite(+st.fontSize)) o.fontSize = Math.max(1, Math.min(400, +st.fontSize));
  if (st.fontFamily) o.fontFamily = String(st.fontFamily);

  if (st.numberFormat && st.numberFormat !== "General") o.numberFormat = String(st.numberFormat);
  const cat = String(st.numFmtCat || "").toLowerCase();
  if (_ES_NUM_CATS.includes(cat)) o.numFmtCat = cat;
  if (Number.isFinite(+st.decimals)) o.decimals = Math.max(0, Math.min(10, Math.round(+st.decimals)));
  if (Number.isFinite(+st.indent)) o.indent = Math.max(0, Math.round(+st.indent));
  const border = _esBorder(st.border || st.borders);
  if (border) o.border = border;
  return Object.keys(o).length ? o : null;
}

function _esChart(c, sheetId) {
  if (!c || typeof c !== "object") return null;
  const type = String(c.type || "column").toLowerCase();
  const range = String(c.range || "").trim();
  if (!/^\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+$/.test(range)) return null;
  const num = (v, fb) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
  const out = {
    id: _esUid("cht_"),
    type: _ES_CHART_TYPES.includes(type) ? type : "column",
    title: String(c.title == null ? "" : c.title),
    range: range.replace(/\$/g, ""),
    seriesInRows: !!c.seriesInRows,
    sheetId: sheetId,
    x: num(c.x, 0), y: num(c.y, 0), w: Math.max(120, num(c.w, 440)), h: Math.max(80, num(c.h, 300))
  };
  if (Array.isArray(c.colors) && c.colors.length) out.colors = c.colors.map(String);
  if (Array.isArray(c.seriesNames) && c.seriesNames.length) out.seriesNames = c.seriesNames.map(String);
  if (Array.isArray(c.seriesTypes) && c.seriesTypes.length) {
    out.seriesTypes = c.seriesTypes.map((t) => (["column", "bar", "line"].includes(String(t)) ? String(t) : null));
  }
  if (typeof c.dataLabels === "boolean") out.dataLabels = c.dataLabels;
  const lp = String(c.labelPos || "").toLowerCase();
  if (_ES_CHART_LABEL_POS.includes(lp)) out.labelPos = lp;
  if (c.labelFmt) out.labelFmt = String(c.labelFmt);
  if (c.axisTitles && typeof c.axisTitles === "object") out.axisTitles = Object.assign({}, c.axisTitles);
  return out;
}

function _esBuildSheetData(data, seed) {
  const src = data && typeof data === "object" ? data : {};
  const id = (seed && seed.id) || _esUid("sh_");
  const cells = {};
  const rows = {}, cols = {};
  const matrix = Array.isArray(src.rows) ? src.rows : [];

  const putCell = (r, c, val, style) => {
    if (val == null || val === "") {
      if (style) cells[r + "," + c] = { v: "", f: null, s: style };
      return;
    }
    if (typeof val === "object" && val !== null) {

      const f = val.f != null ? String(val.f) : null;
      const v = f ? null : (val.v != null ? val.v : "");
      cells[r + "," + c] = { v: v === undefined ? "" : v, f: (f && !f.startsWith("=")) ? "=" + f : f, s: _esCellStyle(val.s || val.style) };
      return;
    }
    if (typeof val === "string" && val.charAt(0) === "=") {
      cells[r + "," + c] = { v: null, f: val, s: style || null };
      return;
    }
    let v = val;
    if (typeof val === "string") {
      const n = Number(val);
      if (val.trim() !== "" && Number.isFinite(n) && /^-?\d*\.?\d+([eE][+-]?\d+)?$/.test(val.trim())) v = n;
      else if (val.trim().toLowerCase() === "true") v = true;
      else if (val.trim().toLowerCase() === "false") v = false;
    }
    cells[r + "," + c] = { v, f: null, s: style || null };
  };

  matrix.forEach((rowArr, r) => {
    if (!Array.isArray(rowArr)) return;
    rowArr.forEach((val, c) => {
      if (val === null || val === undefined || val === "") return;
      putCell(r, c, val, null);
    });
  });

  if (src.cells && typeof src.cells === "object" && !Array.isArray(src.cells)) {
    for (const ref in src.cells) {
      const m = /^([A-Za-z]{1,3})(\d{1,7})$/.exec(ref.trim());
      if (!m) continue;
      const r = parseInt(m[2], 10) - 1, c = _esColIndex(m[1]);
      if (r < 0 || c < 0) continue;
      putCell(r, c, src.cells[ref], null);
    }
  }

  if (src.cellStyles && typeof src.cellStyles === "object") {
    for (const ref in src.cellStyles) {
      const m = /^([A-Za-z]{1,3})(\d{1,7})$/.exec(ref.trim());
      if (!m) continue;
      const r = parseInt(m[2], 10) - 1, c = _esColIndex(m[1]);
      if (r < 0 || c < 0) continue;
      const key = r + "," + c;
      const st = _esCellStyle(src.cellStyles[ref]);
      if (!cells[key]) cells[key] = { v: "", f: null, s: null };
      if (st) cells[key].s = st;
    }
  }

  const axis = (spec, key) => {
    if (Array.isArray(spec)) {
      spec.forEach((w, i) => { const n = Number(w); if (Number.isFinite(n) && n > 0) key[i] = { s: Math.round(n), h: 0, fh: 0 }; });
    } else if (spec && typeof spec === "object") {
      for (const k in spec) {
        const i = /^[A-Za-z]+$/.test(k) ? _esColIndex(k) : parseInt(k, 10);
        const n = Number(spec[k]);
        if (Number.isFinite(i) && i >= 0 && Number.isFinite(n) && n > 0) key[i] = { s: Math.round(n), h: 0, fh: 0 };
      }
    }
  };
  axis(src.columnWidths, cols);
  axis(src.rowHeights, rows);

  const merges = [];
  const pushMerge = (r1, c1, r2, c2) => {
    const a = Math.min(r1, r2), b = Math.max(r1, r2), x = Math.min(c1, c2), y = Math.max(c1, c2);
    if (!(a >= 0 && x >= 0)) return;
    if (merges.some((m) => m[0] === a && m[1] === x && m[2] === b && m[3] === y)) return;
    merges.push([a, x, b, y]);
  };
if (Array.isArray(src.merges)) {
        src.merges.forEach((m) => {
          if (Array.isArray(m) && m.length >= 4) pushMerge(+m[0] || 0, +m[1] || 0, +m[2] || 0, +m[3] || 0);
          else if (m && typeof m === "object") pushMerge(+m.r1 || 0, +m.c1 || 0, +m.r2 || 0, +m.c2 || 0);
        });
      }

      if (Array.isArray(src.ranges)) {
        src.ranges.forEach((rg) => {
          const m = /^\s*([A-Za-z]{1,3})(\d{1,7})\s*:\s*([A-Za-z]{1,3})(\d{1,7})\s*$/.exec(String(rg || ""));
          if (!m) return;
          pushMerge(parseInt(m[2], 10) - 1, _esColIndex(m[1]), parseInt(m[4], 10) - 1, _esColIndex(m[3]));
        });
      }

  const charts = [];
  if (Array.isArray(src.charts)) {
    for (const c of src.charts) { const ch = _esChart(c, id); if (ch) charts.push(ch); }
  }

  const fr = src.freeze && typeof src.freeze === "object" ? src.freeze : {};
  const tab = src.tabColor ? String(src.tabColor) : null;
  return {
    id, name: _esPlainText(src.sheetName || src.name) || "Sheet1",
    tabColor: tab, hidden: !!src.hidden,
    cells, rows, cols, merges, notes: [],
    freeze: { r: Math.max(0, parseInt(fr.r, 10) || 0), c: Math.max(0, parseInt(fr.c, 10) || 0) },
    charts, showGridlines: src.showGridlines === false ? false : true
  };
}

function _esBuildWorkbook(data, wbId, now) {
  const src = data && typeof data === "object" ? data : {};
  const title = _esPlainText(src.title) || "Imported Spreadsheet";
  let sheets = [];
  if (Array.isArray(src.sheets) && src.sheets.length) {
    sheets = src.sheets
      .map((s) => (s && typeof s === "object" ? _esBuildSheetData(s) : null))
      .filter(Boolean);
  } else {
    sheets = [_esBuildSheetData(src)];
  }
  const requested = _esPlainText(src.activeSheet || src.activeSheetName);
  const active = (requested && sheets.find((s) => s.name.toLowerCase() === requested.toLowerCase())) || sheets[0];
  return {
    sheets,
    data: {
      v: 1, id: wbId, title, createdAt: now,
      sheets, activeSheetId: active.id, names: {},
      calcMode: src.calcMode === "manual" ? "manual" : "auto",
      view: { zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false }
    }
  };
}
async function _esImportSheets(data) {
  const wbId = "book_" + Date.now() + "_" + generateSecureId(9);
  const now = Date.now();
  const built = _esBuildWorkbook(data, wbId, now);
  await _esSheetsPut(wbId, { id: wbId, data: built.data, savedAt: now });
  return wbId;
}
function _esPersistEsAppFile(msgId, fileId) {
  if (!msgId || !fileId || !state || !state.convId || state.isTemp) return;
  const cid = state.convId;
  const apply = () => {
    const conv = getConv(cid);
    if (!conv) return false;
    let found = false;
    const setOn = (msg) => {
      if (msg && msg.id === msgId) {
        msg.esAppFileId = fileId;
        found = true;
      }
    };
    if (Array.isArray(conv.messages)) conv.messages.forEach(setOn);
    const patchBranch = (b) => {
      if (!b || !Array.isArray(b.variants)) return;
      for (const v of b.variants) {
        setOn(v);
        if (v && Array.isArray(v.tail)) v.tail.forEach(setOn);
      }
    };
    if (conv._regenBranches) Object.values(conv._regenBranches).forEach(patchBranch);
    if (conv._editBranches) Object.values(conv._editBranches).forEach(patchBranch);
    if (found) upsertConv(conv);
    return found;
  };
  if (apply()) return;
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (apply() || tries >= 12) clearInterval(timer);
  }, 250);
}
async function openEsAppImport(id) {
  const safeId = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const rec = (window._esApps || {})[safeId];
  if (!rec || rec.importing) return;
  const data = rec.data;
  const kind = _esAppKind(data);
  if (!kind) return;
  const app = _ES_APPS[kind];

  let win = null;
  try { win = window.open("about:blank", "_blank"); } catch (e) { win = null; }
  const closeWin = () => { try { if (win && !win.closed) win.close(); } catch (e) {} };
  const go = (url) => {
    if (win && !win.closed) {
      try { win.location.href = url; return; } catch (e) {}
    }
    try { location.href = url; } catch (e) {}
  };

  // Already imported once: just open that file instead of importing it again.
  if (rec.fileId) {
    go(app.file + "?owned=" + encodeURIComponent(rec.fileId));
    return;
  }

  rec.importing = true;
  let newId = null;
  try {
    if (kind === "notes") newId = await _esImportNotes(data);
    else if (kind === "docs") newId = await _esImportDoc(data);
    else if (kind === "slides") newId = await _esImportSlides(data);
    else if (kind === "sheets") newId = await _esImportSheets(data);
  } catch (e) {
    console.warn("EmeraldSuite import failed:", e);
    rec.importing = false;
    closeWin();
    showToast(`${_aiSvgWarn} Could not import to EmeraldSuite.`, "error");
    return;
  }
  rec.importing = false;
  if (!newId) { closeWin(); return; }
  rec.fileId = newId;
  const card = document.querySelector(`.esapp-card[data-esapp="${safeId}"]`);
  if (card) {
    card.dataset.esappFile = newId;
    card.classList.add("esapp-card--imported");
  }
  try { _esPersistEsAppFile(rec.msgId, newId); } catch (e) {}
  const url = app.file + "?owned=" + encodeURIComponent(newId);
  showToast(`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:-2px;margin-right:5px"><polyline points="20 6 9 17 4 12"/></svg> Imported to ${app.label}`, "success");
  go(url);
}

document.addEventListener("click", function(e) {
  const card = e.target.closest(".esapp-card[data-esapp]");
  if (card) openEsAppImport(card.dataset.esapp);
});

function _efResetWriteGate() {

}

const _EF_WRITE_VERB = /\b(edit|update|rewrite|revise|fix|change|modify|replace|rename|retitle|reword|proofread|correct|improve|expand|shorten|lengthen|reformat|reorder|reorgani[sz]e|organi[sz]e|sort|add|append|prepend|insert|remove|delete|erase|trim|clear|fill|write|save|overwrite|create|draft|compose|generate|apply|convert|translate|continue|finish|complete|tweak|adjust|boost|merge|split|build|make|clean|tidy|polish|redo|revamp|restyle|retheme|redesign|unify|standardi[sz]e|shorter|longer|simpler|clearer|neater|formal|casual|bulleted|bullet\s*point|turn|transform|rephrase|paraphrase|restructure|condense|expand|iterate|iterate\s*on|improve\s*it|start\s*over|overhaul|correct|drop|include|incorporate|add\s+in|throw\s+in)\b/i;
const _EF_NEW_FILE = /\b(new|fresh|another|extra|second)\s+(note|notes|doc|docs|document|documents|slide|slides|deck|decks|presentation|presentations|sheet|sheets|spreadsheet|spreadsheets|workbook|workbooks|file|files)\b/i;
const _EF_FILE_REF = /\b(note|notes|doc|docs|document|documents|slide|slides|deck|decks|presentation|presentations|sheet|sheets|spreadsheet|spreadsheets|workbook|workbooks|file|files)\b/i;
const _EF_WH_QUESTION = /\b(what|why|how|when|where|who|whom|which|whose)\b/i;
const _EF_DIRECT_ASK = /\b(please|can you|could you|would you|will you|go ahead|do it|do that|make it|try to|try and|i need you to|i want you to|i'?d like you to|help me|now)\b/i;

const _EF_ADVICE_QUESTION = /\b(should i|should we|shall i|would it|do you think|do you reckon|what if|is it (better|worse|worth|possible|a good)|are there (better|any)|worth (it|doing)|any (ideas?|thoughts?|suggestions?|advice)|how would you|how (should|would) i|could you explain|can you explain|can you suggest|help me decide|thoughts on|let me know (if|whether|what))\b/i;

const _EF_SUITE_MENTION = /\b(emeraldsuite|emerald\s+suite|the suite|my suite|suite (file|note|doc|slide|sheet)|catalog|library)\b/i;
const _EF_FILE_NOUN = /\b(note|notes|doc|docs|document|documents|slide|slides|deck|decks|presentation|presentations|sheet|sheets|spreadsheet|spreadsheets|workbook|workbooks|file|files)\b/i;

const _EF_CONTINUE = /\b(again|continue|keep going|go on|proceed|next|once more|and then|that one|same|do it|go ahead|yes|please|sure|perfect|great|nice|thanks|thank you)\b/i;

const _EF_APPROVAL = /\b(again|continue|keep going|go on|proceed|next|once more|and then|that one|same|do it|do that|go ahead|yes|apply it|apply that|save it|make it so|keep at it)\b/i;

const _EF_ORDINARY_POSSESSIVE = /\b(i|me|my|mine|you|your|yours|we|us|our|ours)\b/i;
const _EF_DEMONSTRATIVE_NOUN = /\b(this|that|these|those)\s+[a-z]/i;
const _EF_BACK_REFERENCE = /\b(it|its|them)\b/i;
const _EF_INDEFINITE_ADD = /\b(add|insert|append|prepend|include)\s+(a|an|another|one more|the rest)\b/i;

const _EF_ABOUT_CONTENT = /\b(summari[sz]e|summari[sz]ation|recap|proofread|read through|go over|walk me through)\b/i;
const _EF_REFERENT = /\b(it|its|this|that|these|those|them|the same|the rest)\b/i;
function _wordCount(t) {
  return String(t || "").trim().split(/\s+/).filter(Boolean).length;
}
let _efSuiteLatch = false;

function _suiteContextAllowed(userText) {
  const t = String(userText || "").trim();
  if (!t) return false;

  if (_EF_SUITE_MENTION.test(t) || _EF_FILE_NOUN.test(t)) { _efSuiteLatch = true; return true; }

  if (_efSuiteLatch) {

    if (_EF_ORDINARY_POSSESSIVE.test(t) || _EF_DEMONSTRATIVE_NOUN.test(t)) { _efSuiteLatch = false; return false; }
    const continues = _EF_APPROVAL.test(t) || _EF_BACK_REFERENCE.test(t) ||
      _EF_INDEFINITE_ADD.test(t) || (_wordCount(t) <= 3 && _EF_WRITE_VERB.test(t));
    if (continues && (_EF_WRITE_VERB.test(t) || _EF_CONTINUE.test(t) || _EF_ABOUT_CONTENT.test(t))) {
      return true;
    }
  }

  _efSuiteLatch = false;
  return false;
}

function _efLabel(app) { return (_ES_APPS[app] && _ES_APPS[app].label) || app; }

async function _efRead(app, id) {
  try {
    if (app === "notes") {
      const arr = await _esStoreGet("emeraldcore.storage.suite.notes");
      if (!Array.isArray(arr)) return { app, id, title: "", text: "", exists: false };
      const n = arr.find((x) => x.id === id);
      if (!n) return { app, id, title: "", text: "", exists: false };
      return { app, id, title: n.title || "Untitled Note", text: _esPlainText(n.content || ""), exists: true };
    }
    if (app === "docs") {
      const d = await _esStoreGet("emeraldcore.storage.suite.docs." + id);
      if (!d) return { app, id, title: "", text: "", exists: false };
      return { app, id, title: d.title || "Untitled Document", text: _esPlainText(d.content || ""), exists: true };
    }
    if (app === "slides") {
      const d = await _esStoreGet("emeraldcore.storage.suite.slides." + id);
      if (!d || !Array.isArray(d.slides)) return { app, id, title: "", text: "", exists: false };
      const parts = [];
      d.slides.forEach((s, i) => {

        const body = _esPlainText(s && s.content);
        let lines;
        if (!body && s && Array.isArray(s.elements)) {

          lines = s.elements
            .filter((el) => el && el.type !== "image")
            .slice()
            .sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0) || (Number(a.x) || 0) - (Number(b.x) || 0))
            .map((el) => _esPlainText(el.html != null ? el.html : el.text))
            .filter(Boolean);
        }
        const first = lines && lines.length ? lines[0] : "";
        const title = _esPlainText(s && s.title) || (first || "Slide " + (i + 1));
        const rest = lines && lines.length ? lines.slice(1).join("\n") : "";
        const notes = _esPlainText(s && s.notes);
        parts.push("## Slide " + (i + 1) + " — " + title + (notes ? "  (notes: " + notes + ")" : "") + "\n" + (body || rest));

        if (s && Array.isArray(s.elements) && s.elements.length) {
          let map = "[elements] ";
          s.elements.forEach((el, ei) => {
            const bits = [];
            if (el.type === "text") {
              if (el.fontSize) bits.push("size=" + el.fontSize);
              if (el.bold) bits.push("bold");
              if (el.italic) bits.push("italic");
              if (el.underline) bits.push("underline");
              if (el.fontFamily) bits.push("font=" + el.fontFamily);
              if (el.textAlign && el.textAlign !== "left") bits.push("align=" + el.textAlign);
              if (el.listType) bits.push("list=" + el.listType);
            }
            if (el.type === "shape" && el.shape) bits.push("shape=" + el.shape);
            if (el.type === "image" || el.type === "video" || el.type === "audio") bits.push("src=" + String(el.src || "").slice(0, 60));
            map += (ei + 1) + "=" + (el.type || "text") +
              " @" + el.x + "," + el.y + " " + el.w + "x" + el.h +
              (el.r ? " rot=" + el.r : "") +
              (el.color ? " color=" + el.color : "") +
              (bits.length ? " [" + bits.join(" ") + "]" : "") + "; ";
          });
          if (Array.isArray(s.animations) && s.animations.length) {
            map += " [animations] ";
            s.animations.forEach((a, ai) => {
              map += (ai + 1) + "=" + a.type + "/" + (a.start || "click") +
                (a.duration ? "/" + a.duration + "s" : "") + "; ";
            });
          }
          if (s.transition && s.transition.type && s.transition.type !== "none") {
            map += " [transition] " + s.transition.type + (s.transition.duration ? "/" + s.transition.duration + "s" : "");
          }
          parts.push(map);
        }
      });
      return { app, id, title: d.title || "Untitled Presentation", text: parts.join("\n\n"), exists: true };
    }
    if (app === "sheets") {
      const doc = await _efSheetsGet(id);
      const data = doc && doc.data;
      if (!data) return { app, id, title: "", text: "", exists: false };
      const sheets = Array.isArray(data.sheets) ? data.sheets : [];

      let head = "[tabs] ";
      sheets.forEach((s, i) => {
        head += (i + 1) + "=" + (s.name || "Sheet") + (s.id === data.activeSheetId ? " (active)" : "") +
          ((s.charts && s.charts.length) ? " charts=" + s.charts.length : "") +
          ((s.merges && s.merges.length) ? " merges=" + s.merges.length : "") + "; ";
      });
      const body = sheets.map((s) => {
        let b = "### Tab: " + (s.name || "Sheet") + "\n";
        if (s.charts && s.charts.length) {
          b += "charts: " + s.charts.map((c, ci) =>
            (ci + 1) + "=" + (c.type || "column") + " " + (c.range || "") + (c.title ? ' "' + c.title + '"' : "")
          ).join("; ") + "\n";
        }
        if (s.merges && s.merges.length) {
          b += "merges: " + s.merges.map((m) => "r" + m[0] + "c" + m[1] + ":r" + m[2] + "c" + m[3]).join(", ") + "\n";
        }
        b += _efSheetToMd(s);
        return b;
      }).join("\n\n");
      return { app, id, title: data.title || "Untitled Spreadsheet", text: head + "\n" + (body || "(empty)"), exists: true };
    }
  } catch (e) { console.warn("File read failed:", e); }
  return { app, id, title: "", text: "", exists: false };
}

function _efSheetToMd(sheet) {
  let maxR = 0, maxC = 0;
  for (const k in (sheet && sheet.cells) || {}) {
    const ci = k.indexOf(",");
    const r = +k.slice(0, ci), c = +k.slice(ci + 1);
    if (r > maxR) maxR = r; if (c > maxC) maxC = c;
  }
  if (maxR > 199) maxR = 199;
  if (maxC > 19) maxC = 19;
  const val = (r, c) => {
    const m = sheet.cells[r + "," + c]; if (!m) return "";

    if (m.f) return String(m.f);
    let v = m.v; if (v === null || v === undefined || typeof v === "object") v = "";
    return String(v);
  };
  const lines = [];
  for (let r = 0; r <= maxR; r++) {
    const cells = [];
    let empty = true;
    for (let c = 0; c <= maxC; c++) {
      const s = val(r, c).replace(/[\\|]/g, (m) => "\\" + m).replace(/[\t\r\n]+/g, " ").replace(/ +/g, " ");
      if (s) empty = false;
      cells.push(s.slice(0, 120));
    }
    if (!empty || r === 0) lines.push("| " + cells.join(" | ") + " |");
  }
  if (!lines.length) return "(empty)";
  const n = lines[0].split("|").length - 2 || 1;
  lines.splice(1, 0, "| " + Array(n).fill("---").join(" | ") + " |");
  return lines.join("\n");
}

async function _suiteAutoContext(userText) {

  if (!_suiteContextAllowed(userText)) return null;
  const connectionPrefs = _emeraldConnectionPrefs();
  if (!connectionPrefs.createFiles && !connectionPrefs.editFiles) return null;
  const connectionRules = "\n[ACCOUNT CONNECTION PREFERENCES]\n" +
    (connectionPrefs.createFiles ? "Creating new EmeraldSuite files is enabled.\n" : "Do not create EmeraldSuite files; file creation is turned off in Account → Connections.\n") +
    (connectionPrefs.editFiles ? "Updating existing EmeraldSuite files is enabled.\n" : "Do not update existing EmeraldSuite files; file updates are turned off in Account → Connections.\n") +
    (connectionPrefs.deleteFiles ? "Removing file content is enabled only for explicit user requests.\n" : "Do not remove file content; removal is turned off in Account → Connections.\n");
  const items = [];
  const note = async (app, id, title, upd) => {
    const r = await _efRead(app, id);
    return { app, id, title: (r && r.title) || title || "Untitled", text: (r && r.text) || "", updatedAt: upd || 0 };
  };
  try {
    const notes = await _esStoreGet("emeraldcore.storage.suite.notes");
    if (Array.isArray(notes)) {
      for (const n of notes) items.push(await note("notes", n.id, n.title, Date.parse(n.modifiedAt) || 0));
    }
  } catch (e) {}
  try {
    const idx = await _esStoreGet("emeraldcore.storage.suite.docs");
    if (Array.isArray(idx)) {
      for (const m of idx) items.push(await note("docs", m.id, m.title, m.updatedAt || 0));
    }
  } catch (e) {}
  try {
    const idx = await _esStoreGet("emeraldcore.storage.suite.slides");
    if (Array.isArray(idx)) {
      for (const m of idx) items.push(await note("slides", m.id, m.title, m.updatedAt || 0));
    }
  } catch (e) {}
  try {
    const sheets = await _efSheetsAll();
    for (const s of sheets) items.push(await note("sheets", s.id, s.title, s.updatedAt || 0));
  } catch (e) {}
  if (!items.length) {

    return _efDirective() + connectionRules + "\n[EMERALDSUITE FILES]\nThe user has no files in EmeraldSuite yet.\n" +
      " There is nothing to edit, so CREATE the file with <es-app>{...}</es-app> — no \"id\" is needed." +
      ' Payload shapes: notes {"app":"notes","title":"...","content":"markdown"}; docs {"app":"docs","title":"...","content":"markdown"};' +
      ' slides {"app":"slides","title":"...","background":"#hex","slides":[{"title":"...","content":"...","background":"#hex","transition":{"type":"fade","duration":0.7},"animations":[{"target":0,"type":"fade","start":"click","duration":0.5}]}]};' +
      ' sheets {"app":"sheets","title":"...","sheets":[{"sheetName":"Sheet1","rows":[["A1","B1"]],"cellStyles":{"A1":{"bold":true,"backgroundColor":"#eef"}},"merges":["A1:B1"],"columnWidths":{"A":160},"charts":[{"range":"A1:C10","type":"column","title":"Sales"}]}]}.' +
      _esSlideSpec() + _esOpsSpec() +
      " Emit exactly one payload and do not also emit <es-edit>." +
      " NEVER emit <es-edit> for a file from earlier in this conversation that is not in the list below: that list is what exists right now, so a missing id means the file was DELETED. If the user asks about such a file, say in one line that it is gone and offer to recreate it.";
  }
  items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const CATALOG = items.slice(0, 30);
  const DETAIL = items.slice(0, 6);
  let block = "[EMERALDSUITE FILES]\nFiles in the user's EmeraldSuite storage (App | File ID | Title):\n";
  for (const it of CATALOG) block += "- " + _efLabel(it.app) + " | " + it.id + " | " + it.title.replace(/\n/g, " ") + "\n";
  block += "\n[FILE CONTENTS] recent workspace file contents for reference:\n";
  for (const it of DETAIL) {
    let body = it.text || "(empty)";
    if (body.length > 5000) body = body.slice(0, 5000) + "\n[...truncated...]";
    block += "\n### " + _efLabel(it.app) + " — \"" + it.title.replace(/\n/g, " ") + "\" (ID: " + it.id + ")\n" + body + "\n";
  }
  block += "\n" + (connectionPrefs.editFiles ? "You may edit these files when the user asks for a change.\n" : "Do not edit or change existing files; file updates are turned off in Account → Connections.\n") +
    'PREFER targeted ops: <es-edit>{"app":"the-app","id":"the-file-id","ops":[...]}</es-edit>, which changes only what it names. Use ops for recolouring, resizing, moving, inserting text/shapes/images, adding a chart, setting a border, merging, adding or animating a slide, appending to a note, and so on.\n' +
    'Use {"app":"...","id":"...","content":"full new markdown"} ONLY when the whole file should be replaced, and <es-app>{...}</es-app> to CREATE a brand-new file.\n' +
    "THE LIST ABOVE IS WHAT EXISTS RIGHT NOW. If the user asks you to change a file you edited earlier in this conversation and its id is NOT in this list, the file has been DELETED since you last saw it. In that case do NOT emit <es-edit> for it and do NOT pretend the change worked: say in one line that the file is gone and offer to create it again, then stop.\n" +
    "But answer in plain text and write nothing when the user only asked a question or wanted a summary, review, comparison or explanation.\n" +
    "Change ONLY what the request calls for, touch no other file, and emit exactly one payload." +
    _esOpsSpec() + _esSlideSpec();
  if (block.length > 26000) block = block.slice(0, 26000) + "\n[...truncated...]";

  return _efDirective() + connectionRules + "\n" + block;
}

function _esOpsSpec() {
  return (
    "\n[EMERALDSUITE EDIT OPS — prefer these over resending a file]\n" +
    'Payload: <es-edit>{"app":"...","id":"...","ops":[ {...}, {...} ]}</es-edit>\n' +
    'ops change ONLY what they name; every other part of the file is left exactly as it is. Use ops for any targeted change; use "content"/"slides"/"rows" only when rewriting the whole file is genuinely what was asked. You may send several ops in one payload and they apply in order.\n' +
    "Indices are 1-BASED. Address a slide as \"slide\":1 or \"slide\":\"last\"; an element as \"el\":1. Omit them and slide 1 / element 1 is used. Sheets address by \"sheet\":\"Name\" or number; omit to use the active tab.\n" +
    "SLIDES ops: set_slide_bg{slide,background} | add_slide{at,title,content|elements,background,transition,animations} | delete_slide{slide} | duplicate_slide{slide} | move_slide{from,to} | " +
    "set_title{slide,el,title} | set_notes{slide,notes} | set_transition{slide,transition,duration,autoAfter,afterSec,clear} | " +
    "add_text{slide,text,x,y,w,h,fontSize,fontFamily,bold,italic,underline,color,highlight,textAlign,listType} | " +
    "add_shape{slide,shape,x,y,w,h,fill,stroke,strokeWidth} | " +
    "add_image{slide,src,alt,x,y,w,h,crop:{l,t,r,b},borderWidth,borderColor,fx:{brightness,contrast,saturate,hue,grayscale,sepia,invert,blur}} | " +
    "add_table{slide,rows:[[\"cell\",\"cell\"]],x,y,w,h,headerRow,bandedRows,style,fontSize,color} | " +
    "set_slide_bg{slide,background} (a hex colour, \"linear-gradient(135deg,#hex,#hex)\", an https image URL, or an image reference below) | " +
    "set_el{slide,el,x,y,w,h,r,z,opacity,bold,italic,underline,fontSize,fontFamily,color,highlight,textAlign,listType,text,fill,stroke,strokeWidth,link,borderWidth,borderColor,fx} | " +
    "move_el{slide,el,x,y} or move_el{slide,el,dx,dy} | resize_el{slide,el,w,h} or resize_el{slide,el,scale} | " +
    "animate{slide,el,animation,start,duration,delay} | delete_animation{slide,index} | delete_el{slide,el} | duplicate_el{slide,el}\n" +
    "  slide background: a hex colour, \"linear-gradient(135deg,#hex,#hex)\", or an https image URL. " +
    "shapes: rect rounded ellipse triangle rightTriangle diamond pentagon hexagon octagon decagon star star4 star6 star8 star12 seal1 seal2 arrow arrowLeft arrowRight arrowUp arrowDown arrowUturn arrowChevron arrowBent arrowNotched arrowStriped arrowCalloutR arrowCalloutD arrowCircular arrowQuad chevron bar calloutRect calloutRound calloutEllipse calloutCloud heart lightning sun moon cloud wave smile cube can scroll donut teardrop plus cross ribbon plaque chamfer frameRect foldCorner pie bracketL bracketR heartRibbon sunStar gear snowflake fcProcess fcDecision fcData fcDocument fcTerminator fcPreparation fcConnector fcDelay fcDisplay fcManualOp fcSort none, and icon (set icon:\"Star\" and a stroke colour). Unknown names fall back to rounded, so use these.\n" +
    "  text: fontSize in px; fontFamily one of DM Sans, Arial, Helvetica, Verdana, Roboto, Open Sans, Lato, Montserrat, Poppins, Nunito, Ubuntu, Raleway, Oswald, Work Sans, Georgia, Times New Roman, Merriweather, Lora, Libre Baskerville, DM Serif Display, Crimson Text, Fira Code, IBM Plex Mono, Courier New, Dancing Script, Caveat, Pacifico, Lobster, Permanent Marker; color/highlight are any CSS colour; textAlign left|center|right|justify; listType ul|ol|\".\n" +
    "  animations: appear fade fly zoom spin bounce. start: click|with|after. duration and delay are in SECONDS (duration 0.1-10, delay 0-60).\n" +
    "  transitions: none fade push wipe split reveal cut cover uncover shape blinds random-bars morph fade-black zoom cube flip gallery vortex newsflash honeycomb glitch dissolve checkerboard clock ripple doors switch curtains fracture peel-off glitter comb pan rotate orbit fly-through conveyor. duration in seconds (0.1-10).\n" +
    "  crop is a FRACTION 0-0.9 per side, not pixels. fx percentages are 0-200 for brightness/contrast/saturate, 0-360 for hue, 0-1 for grayscale/sepia/invert, px for blur.\n" +
    "SHEETS ops: set_cell{cell|range,value|formula|style} | set_style{range,style} | set_border{range,border:{t,r,b,l},clear} | clear_cells{range} | " +
    "set_col_width{col,width} | set_row_height{row,height} | merge{range} | unmerge{range} | " +
    "add_chart{range,type,title,colors,seriesNames,dataLabels,labelPos,x,y,w,h} | delete_chart{index} | " +
    "add_sheet{name,rows,at,activate} | delete_sheet{sheet} | rename_sheet{sheet,name} | set_tab_color{sheet,color} | " +
    "set_freeze{rows,cols} | set_gridlines{value} | set_calc_mode{mode}\n" +
    "  cell and range use A1 notation: cell:\"B2\", range:\"A1:D20\". Give the used block, not whole-column ranges. " +
    "value is a number, string or bool; a STRING beginning with \"=\" is stored as a live formula (e.g. \"=SUM(B2:B10)\", \"=AVERAGE(C2:C9)\").\n" +
    "  style: {bold,italic,underline:1|2,strike,color,backgroundColor,halign:left|center|right,valign:top|middle|bottom,wrap,fontFamily,fontSize,numberFormat,numFmtCat,decimals,indent}. " +
    "border sides are the keys t,r,b,l and each side is {style,color} where style is EXACTLY one of thin|medium|thick|double — there is no dashed, dotted or solid; anything else renders as 1px.\n" +
    "  chart types: column bar line pie scatter. range like \"A1:C10\". labelPos out|in|ctr. add_chart places it at x,y with size w,h in px.\n" +
    "  Formula functions available include SUM AVERAGE COUNT COUNTA COUNTIF COUNTIFS SUMIF SUMIFS SUMPRODUCT MIN MAX MEDIAN ABS SQRT POWER ROUND AND OR NOT XOR IF IFERROR IFS SWITCH CONCATENATE CONCAT TEXTJOIN LEFT RIGHT MID LEN UPPER LOWER TRIM REPLACE SUBSTITUTE FIND SEARCH VLOOKUP HLOOKUP XLOOKUP INDEX MATCH INDIRECT ROW COLUMN ROWS COLUMNS TODAY NOW DATE YEAR MONTH DAY PMT FV PV NPV IRR SPARKLINE.\n" +
    "NOTES/DOCS ops: append_html{html} | prepend_html{html} | append{markdown} | prepend{markdown} | replace_html{html} | replace_all{find,text} | delete_html{find} | insert_before{find,html|markdown} | insert_after{find,html|markdown} | " +
    'add_image{src,alt,anchor}\n' +
    'Set "title" on the payload to rename; "color" renames a note background; "watermark" sets a doc\'s page watermark; "header"/"footer" set a doc\'s running header/footer.\n' +
    "  IMAGE SOURCES: \"src\" accepts an https image URL, or a token naming an image ALREADY GENERATED earlier in this conversation. " +
    "That is how you put something you just made into a file: emit the [GENERATE_IMAGE] tag as usual, then in a later message (or the same reply, if the image is already in context) use add_image with the matching token." +
    _esGenImagesNote() + "\n" +
    "  allowed html tags: p br strong em u b i ul ol li h1-h6 div span a table thead tbody tfoot tr td th colgroup col font img s strike sub sup input hr. " +
    "There is NO <pre>, <blockquote> or <code> — those get unwrapped, so a code block must be a <div> with a monospace font-family.\n" +
    '  image: <img src="https://..." alt="..." style="max-width:100%;height:auto;border-radius:6px;"> (https/data-image only)\n' +
    '  checklist: <div class="todo-item"><input type="checkbox" class="todo-checkbox"><span class="todo-label"> text</span></div>\n' +
    "  table: <table><thead><tr><th>H</th></tr></thead><tbody><tr><td>v</td></tr></tbody></table>\n" +
    "  docs only, page break: <div class=\"emdocs-page-break\"><span class=\"pb-label\">— Page Break —</span></div><p><br></p>\n" +
    "  docs only, divider line between sections: <hr> (or, in markdown, a line containing only ---). Use it sparingly, e.g. between major sections.\n" +
    '  docs only, watermark: {\"op\":\"set_watermark\",\"text\":\"DRAFT\"} sets the diagonal word drawn behind every page; \"none\" removes it. One short word or phrase, no size/colour/angle. It is the only way to put a watermark on or take one off a doc.\n' +
  '  a SYMBOL in a document is a plain CHARACTER typed inline, exactly what the user\'s own Symbols button inserts - that is what makes it editable. There is NO icon feature: never emit <icon name="..."/> and never <svg> for a symbol, just type the character. App symbols: Stars ★ ☆ ✦ ✧ ✩ ✪ ✫ ✬ ✭ ✮ ✯ ✰ ✱ ✲ ✳ ✴ ✹ ❂ ❃ ❊ ❋; Marks ✓ ✔ ✗ ✘ ✚ ♥ ♦ ♣ ♠ ● ○ ■ □ ▲ △ ▼ ▽ ◆ ◇; Arrows → ← ↑ ↓ ↔ ↕ ⇒ ⇐ ⇑ ⇓ ↗ ↘ ↙ ↖; Math ∞ ≈ ≠ ≤ ≥ ± × ÷ ∑ ∏ ∫ ∂ ∇ √ ∝ ∠ ⊥ ≡ ∈ ∉ ⊂ ⊃ ∪ ∩ ∀ ∃ ∴ ∵ ∼ ƒ; Numbers ① ② ③ ④ ⑤ ⑥ ⑦ ⑧ ⑨ ⑩ • ◦; Special ✿ ❀ ❁ ✽ ❄ ❅ ❆ ❇ ❈ ❉ ✶ ✷ ✸ ✺ ✻ ✼ ✾. Any ordinary Unicode symbol is fine. Never an emoji.\n' +
        '  text colour: <span style="color:#FF0000">text</span> — what the user\'s own Text-colour button writes. ' +
    "Highlight behind text: <span style=\"background-color:#FFFF00\">text</span> — what their Highlight button writes.\n" +
    "  TEXT COLOUR SWATCHES: #000000 Black, #333333 Dark Gray, #888888 Gray, #FF0000 Red, #FF6600 Orange, #FFD700 Gold, #008000 Green, #BFFF00 Lime, #0000FF Blue, #00FFFF Cyan, #800080 Purple, #FF1493 Pink, #8B4513 Brown. Any other hex is fine too.\n" +
    "  HIGHLIGHT SWATCHES: #FFFF00 Yellow, #FFD700 Gold, #90EE90 Light Green, #98FB98 Pale Green, #FFB6C1 Light Pink, #FF8C69 Salmon, #ADD8E6 Light Blue, #87CEFA Sky Blue, #DDA0DD Plum, #FFDAB9 Peach.\n" +
    "  On a text run, ONLY those two properties plus font-family/font-size/font-weight/font-style/text-decoration. NEVER build a chip, pill, badge or callout card out of a text run — no padding, no border, no border-radius, no box-shadow, no letter-spacing, no gradient. The ribbon has a control for every property above and none of the rest, so anything else is formatting the user can see but cannot select, change or undo. For a box, use a block element (a <div> or a table cell).\n" +
    '  NEVER write "[Image 1]", "Figure 3:" or any other picture reference as literal text — you have no image there, so the reference is all the reader sees. A real picture goes in via add_image{src} with an https URL or a gen token; with nothing to pass add_image, write the sentence without the picture.\n'
  );
}

function _esSlideSpec() {
  return " SLIDE DESIGN \u2014 a slide canvas is 960x540 px and every position is in pixels from the top-left. " +
    'Deck first: set ONE "theme" on the payload \u2014 "pastel" (cute/pink), "lavender" (dreamy purple), "ocean", "forest", "sunset", "editorial" (clean professional), "mono" (minimal black/white), "noir" (dark) \u2014 or "accent":"#hex". The matching background, ink, accent, cards and table style are then applied to EVERY slide automatically; never vary colours per slide. Set "background" only for an image/gradient hero slide.\n' +
    'SIMPLE SLIDE (preferred): {"title":"...","content":"markdown","layout":"...","image":"gen1","eyebrow":"...","subtitle":"..."}. ' +
    "Layouts: cover (slide 1: title with optional subtitle \u2014 keep content to one subtitle line) | cards (default grid of labelled items) | comparison (exactly 2 labelled items, side by side with VS) | timeline (3-5 numbered steps) | stat (2-4 items starting with a big number, e.g. **85%** of fans...) | quote (one short line, centred) | paragraph (one longer idea in a big card) | image (image panel on the right, items on the left) | table | closing (centred thank-you/conclusion). Without \"layout\" the best layout is chosen from the content shape.\n" +
    "CONTENT: 3-5 items per slide, one idea per slide. Write items label-first: \"**Visuals:** human physique with cat ears and a tail.\" (bold label, then <=14 words). Keep bullets terse \u2014 the card is small. Headings (#) become slide titles. If the content is figures or comparison data, write a markdown table (| Col | Col | plus a |---|---| separator row): it becomes a real styled table slide.\n" +
    "IMAGES: for a visual topic, generate a hero image first (your [GENERATE_IMAGE] tag), then reference it as \"image\":\"gen1\" on the cover or a slide (\"last\" = newest). Real https URLs work too; never invent URLs.\n" +
    'FULLY DESIGNED SLIDE: {"background":"...","elements":[...]}. Elements: {"type":"text","x":..,"y":..,"w":..,"h":..,"text":"markdown","fontSize":24,"bold":true,"fontFamily":"DM Sans","color":"#1a1a1a","textAlign":"left"}; {"type":"shape","shape":"rect|rounded|ellipse|triangle|diamond|hexagon|star|arrow|calloutRect|donut|plus|line|heart|cloud","fill":"#hex","stroke":"none","strokeWidth":0}; {"type":"icon","name":"Star","color":"#hex","strokeWidth":2}; {"type":"image","src":"https://... or gen1","alt":"...","crop":{"l":0,"t":0,"r":0,"b":0},"fx":{...}}; {"type":"table","x":64,"y":140,"w":832,"h":240,"rows":[["A","B"],["1","2"]],"headerRow":true,"bandedRows":true,"style":"plain|blue|green|violet|slate|minimal|pink|lavender|teal|grid","fontSize":15,"color":"#1a1a1a"} (cells may be {"text":"...","fill":"#hex","align":"center"}).\n' +
    'A slide may also carry "transition":{"type":"fade","duration":0.7} and "animations":[{"target":0,"type":"fade","start":"click","duration":0.5}] (target = 0-based element index; types appear fade fly zoom spin bounce).\n' +
    "Design margins ~64px so nothing touches an edge; titles 30-50px, body at least 14px (15px preferred); give text room \u2014 a box that is too small clips. Aim for 6-10 slides: cover, content slides, one stat/comparison/table slide where the topic has data, and a closing slide. Pair a display font (Montserrat, Poppins, DM Serif Display) for titles with DM Sans or Lato for body text.";
}

function _efDirective() {
  return "[EMERALDSUITE EDIT PERMISSION — YOU DECIDE] You may create and edit the user's EmeraldSuite files whenever it is genuinely helpful, and you judge for yourself whether this message calls for it. " +
    'Your PREFERRED payload is targeted ops: <es-edit>{"app":"...","id":"...","ops":[...]}</es-edit>, which changes only what it names and leaves the rest of the file untouched. Use that for recolouring, resizing, moving, inserting, adding a chart, setting a border, adding or animating a slide, appending to a note — and also for carrying out a change the user implies rather than states ("go ahead", "do it", "same but blue", "fix that typo", "actually make it a table"). ' +
    'When the whole file genuinely should be replaced, use {"app":"...","id":"...","content":"full new markdown"}; to CREATE a brand-new file use <es-app>{...}</es-app> (no id needed). ' +
    "Use the same \"app\" and \"id\" from the catalog.\n" +
    "RULES, in priority order:\n" +
    "1. If the user asked a question, asked for a summary, review, comparison, explanation or opinion, or is just chatting — answer in plain text and write NOTHING. Reading a file is not permission to change it.\n" +
    "2. If the user described a state they want (\"I need the dates sorted\", \"this should be a bar chart\"), treat that as a request to make it so.\n" +
    "3. If a change is obvious, low-risk and clearly serves what they asked for, make it. You do not need the word \"edit\". Adding, restyling, moving, resizing, recolouring, inserting and formatting are all fine to do unasked.\n" +
    "4. Never touch a second file. Emit AT MOST ONE payload, and never mix <es-edit> with <es-app> in one response. Put every change they asked for into that single payload - they apply in order.\n" +
    "5. Never claim you saved, changed or deleted something unless the payload actually succeeded.\n" +
    _esOpsSpec() + _esSlideSpec();
}
function _efScanJsonObject(raw) {
  const s = String(raw || "");
  const start = s.indexOf("{");
  if (start < 0) return s;
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return end < 0 ? s.slice(start) : s.slice(start, end);
}

function _efRepairJson(raw) {
  const s = _efScanJsonObject(raw);
  let out = "", inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) { out += ch; esc = false; continue; }
      if (ch === "\\") { out += ch; esc = true; continue; }
      if (ch === '"') { out += ch; inStr = false; continue; }
      if (ch === "\n") { out += "\\n"; continue; }
      if (ch === "\r") { out += "\\r"; continue; }
      if (ch === "\t") { out += "\\t"; continue; }
      out += ch; continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === ",") {
      let j = i + 1;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] === "}" || s[j] === "]") continue;
    }
    out += ch;
  }
  return out;
}

function _efParsePayload(raw) {
  const base = [String(raw || "")];

  const decoded = base[0]
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  if (decoded !== base[0]) base.push(decoded);
  const attempts = base.concat(base.map(_efRepairJson));
  for (const cand of attempts) {
    for (const variant of [cand, _efScanJsonObject(cand)]) {
      try {
        const v = JSON.parse(variant);
        if (v && typeof v === "object") return v;
      } catch {}
    }
  }
  return null;
}

function _extractFileEdit(text) {
  const src = String(text || "");
  const m = src.match(/<es-edit(?:\s[^>]*)?>([\s\S]+?)<\/es-edit\s*>/) || src.match(/<es-edit(?:\s[^>]*)?>([\s\S]+)$/);
  if (!m) return { before: text, after: "", edit: null, parseFailed: false };
  const start = src.search(/<es-edit(?:\s[^>]*)?>/i);
  const before = src.slice(0, start).trim();
  const after = src.slice(start + m[0].length).trim();
  if (!_emeraldConnectionPrefs().editFiles) return { before: (before ? before + "\n\n" : "") + "File updates are turned off in Account → Connections.", after, edit: null, parseFailed: true };
  let raw = m[1];
  let edit = null;
  let parseFailed = false;
  raw = raw.replace(/^[\s\n]*```(?:json|JSON)?[\s\n]*\n?/i, "");
  raw = raw.replace(/\n?[\s\n]*```[\s\n]*$/i, "");

  edit = _efParsePayload(raw);
  if (!edit) parseFailed = true;
  if (!parseFailed) {
    const valid = edit && typeof edit === "object" && !Array.isArray(edit) &&
      (edit.title != null || edit.content != null || Array.isArray(edit.slides) ||
       Array.isArray(edit.patches) || Array.isArray(edit.ops) ||
       edit.rows != null || edit.cells != null || edit.data != null ||
       Array.isArray(edit.sheets) || Array.isArray(edit.charts) ||
       Array.isArray(edit.merges) || edit.cellStyles != null);
    if (!valid) { parseFailed = true; edit = null; }
  }
  return { before, after, edit, parseFailed };
}

function esEditLoadingCardHTML() {
  const acc = _esAccent(_esStreamApp);
  return `<div class="quiz-loading-card es-loading-card" style="--esaccent:${acc}">
    <div class="quiz-loading-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
    </div>
    <div>
      <div style="font-size:13.5px;font-weight:600;color:var(--text);margin-bottom:4px">Updating file\u2026</div>
      <div class="quiz-loading-dots">
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
        <div class="quiz-loading-dot"></div>
      </div>
    </div>
  </div>`;
}

function _efApplyPatches(text, patches) {
  let out = String(text || "");
  const list = Array.isArray(patches) ? patches : [];
  let applied = 0;
  for (const p of list) {
    if (!p || typeof p !== "object") continue;
    const op = String(p.op || "replace").toLowerCase().replace(/[^a-z_]/g, "");
    const body = p.text != null ? String(p.text) : (p.replace != null ? String(p.replace) : "");
    if (op === "append") { if (out && !/\n$/.test(out)) out += "\n"; out += body; applied++; continue; }
    if (op === "prepend") { out = body + (out ? "\n" : "") + out; applied++; continue; }
    const find = p.find != null ? String(p.find) : "";
    if (!find) continue;
    const i = out.indexOf(find);
    if (i < 0) continue;
    const tail = out.slice(i + find.length);
    if (op === "replace") out = out.slice(0, i) + body + tail;
    else if (op === "delete") out = out.slice(0, i) + tail;
    else if (op === "insert_after") out = out.slice(0, i + find.length) + "\n" + body + tail;
    else if (op === "insert_before") out = out.slice(0, i) + body + "\n" + out.slice(i);
    else continue;
    applied++;
  }
  return { text: out, applied, missed: list.length - applied };
}

const _ES_DESTRUCTIVE_OPS = new Set([
  "delete_slide", "delete_el", "delete_animation",
  "delete_sheet", "delete_chart", "clear_cells",
  "delete_html", "replace_html"
]);

const _ES_REMOVE_SIGNAL = /\b(delete|delet(e|ing|ion)|remove|removing|removal|clear|clearing|erase|erasing|drop|dropping|get rid of|prune|purge|wipe|wipe out|cut|cutting|trim|trimming|scrap|scrap(s|ped)?|shorten|shortening|condense|condensing|throw (it |them )?away|no longer (need|want)|without (the|those|them)|discard|take (it |them )?out|lose the|kill the)\b/i;

function _esFilterDestructive(ops, userText) {
  const list = Array.isArray(ops) ? ops : [];
  if (!list.length) return { ops: list, held: [], asked: false };
  if (!_emeraldConnectionPrefs().deleteFiles) {
    const held = list.filter((o) => _ES_DESTRUCTIVE_OPS.has(String((o && o.op) || "").toLowerCase())).map((o) => String(o.op).toLowerCase());
    return { ops: list.filter((o) => !_ES_DESTRUCTIVE_OPS.has(String((o && o.op) || "").toLowerCase())), held, asked: false };
  }
  return { ops: list, held: [], asked: true };
}

function _esOpIndex(op, alt) {
  const n = Number(op != null ? op : alt);
  if (!Number.isFinite(n)) return -1;
  return n > 0 ? Math.floor(n) : Math.floor(n) - 1;
}

function _esFindSlide(slides, spec) {
  if (!Array.isArray(slides) || !slides.length) return -1;
  const raw = spec == null ? 1 : String(spec).trim();
  if (raw === "" || raw === "last" || raw === "-1") return slides.length - 1;
  if (raw === "first" || raw === "1") return 0;
  if (slides.some((s) => s && s.id === raw)) return slides.findIndex((s) => s.id === raw);
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  const i = Math.floor(n) - 1;
  return i >= 0 && i < slides.length ? i : -1;
}
function _esFindEl(slide, spec) {
  const els = (slide && Array.isArray(slide.elements)) ? slide.elements : [];
  if (!els.length) return -1;
  const raw = spec == null ? 1 : String(spec).trim();
  if (raw === "last") return els.length - 1;
  if (els.some((e) => e && e.id === raw)) return els.findIndex((e) => e.id === raw);
  if (raw === "" || raw === "first") return 0;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  const i = Math.floor(n) - 1;
  return i >= 0 && i < els.length ? i : -1;
}

function _esPatchElement(el, p) {
  if (!el || !p || typeof p !== "object") return false;
  let touched = false;
  const setNum = (key, min, max) => {
    if (p[key] == null) return;
    const n = Number(p[key]);
    if (!Number.isFinite(n)) return;
    el[key] = Math.max(min, Math.min(max, n)); touched = true;
  };
  const setBool = (key) => {
    if (p[key] == null) return;
    el[key] = !!p[key]; touched = true;
  };
  setNum("x", -2000, 4000); setNum("y", -2000, 4000);
  setNum("w", 8, 4000); setNum("h", 8, 4000);
  setNum("r", -360, 360); setNum("opacity", 0, 1); setNum("z", 0, 10000);
  setBool("bold"); setBool("italic"); setBool("underline");
  if (p.fontSize != null) { const n = Number(p.fontSize); if (Number.isFinite(n) && n > 0) { el.fontSize = Math.min(400, n); touched = true; } }
  if (p.fontFamily) { el.fontFamily = String(p.fontFamily); touched = true; }
  if (p.color != null) { el.color = _esCssColor(p.color, el.color); touched = true; }
  if (p.highlight != null) { el.highlight = p.highlight === "none" || p.highlight === "" ? "transparent" : _esCssColor(p.highlight, "transparent"); touched = true; }
  if (p.textAlign != null || p.align != null) {
    const a = String(p.textAlign != null ? p.textAlign : p.align).toLowerCase();
    if (["left", "center", "right", "justify"].includes(a)) { el.textAlign = a; touched = true; }
  }
  if (p.listType != null) { el.listType = p.listType === "ul" || p.listType === "ol" ? String(p.listType) : ""; touched = true; }
  if (p.fill != null && el.type === "shape") { el.fill = _esCssColor(p.fill, el.fill); touched = true; }
  if (p.stroke != null && el.type === "shape") { el.stroke = _esCssColor(p.stroke, el.stroke); touched = true; }
  if (p.strokeWidth != null && el.type === "shape") {
    const n = Number(p.strokeWidth); if (Number.isFinite(n)) { el.strokeWidth = Math.max(0, Math.min(40, n)); touched = true; }
  }
  if (p.link !== undefined) { const l = _esElLink(p.link); if (l) { el.link = l; touched = true; } }
  if (p.borderWidth != null && el.type === "image") {
    const n = Number(p.borderWidth); if (Number.isFinite(n)) { el.borderWidth = Math.max(0, Math.min(20, n)); touched = true; }
  }
  if (p.borderColor != null && el.type === "image") { el.borderColor = _esCssColor(p.borderColor, "#000000"); touched = true; }
  if (p.fx != null && el.type === "image") { const fx = _esImageFx(p.fx); if (fx) { el.fx = fx; touched = true; } }
  if (p.text != null && el.type === "text") { el.html = _esHtml(p.text); touched = true; }
  return touched;
}

function _esOpsSlides(slides, ops) {
  let applied = 0;
  const notes = [];
  for (const op of ops) {
    if (!op || typeof op !== "object") { notes.push("skipped a non-object op"); continue; }
    const kind = String(op.op || "").toLowerCase();
    let si = -1;
    switch (kind) {
      case "add_slide":
      case "delete_slide":
      case "move_slide":
      case "duplicate_slide":
      case "set_slide_bg":
      case "set_transition":
      case "set_notes":
      case "set_title":
      case "add_text":
      case "add_shape":
      case "add_image":
      case "add_table":
      case "animate":
      case "delete_animation":
      case "set_el":
      case "move_el":
      case "resize_el":
      case "style_el":
      case "delete_el":
      case "duplicate_el":
        si = kind === "add_slide" ? -1 : _esFindSlide(slides, op.slide != null ? op.slide : op.slideIndex);
        break;
      default:
        notes.push("unknown slide op \"" + kind + "\"");
        continue;
    }

    if (kind === "add_slide") {
      const at = op.at != null ? _esOpIndex(op.at) : slides.length;
      const built = _esBuildSlide(op.slide && typeof op.slide === "object" ? op.slide : op, op, at);
      slides.splice(Math.max(0, Math.min(slides.length, at)), 0, built);
      applied++;
      continue;
    }
    if (kind === "delete_slide") {
      if (si < 0) { notes.push("no slide " + op.slide); continue; }
      if (slides.length <= 1) { notes.push("cannot delete the only slide"); continue; }
      slides.splice(si, 1);
      applied++;
      continue;
    }
    if (kind === "duplicate_slide") {
      if (si < 0) { notes.push("no slide " + op.slide); continue; }
      const src = slides[si];
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = _esUid("sld_");
      (copy.elements || []).forEach((e) => { e.id = _esUid("el_"); });

      const idMap = {};
      (copy.elements || []).forEach((e, i) => { idMap[(src.elements || [])[i] && (src.elements || [])[i].id] = e.id; });
      (copy.animations || []).forEach((a) => { if (idMap[a.elementId]) a.elementId = idMap[a.elementId]; a.id = _esUid("anm_"); });
      slides.splice(si + 1, 0, copy);
      applied++;
      continue;
    }
    if (kind === "move_slide") {
      const from = _esFindSlide(slides, op.from != null ? op.from : op.slide);
      let to = _esOpIndex(op.to);
      if (from < 0) { notes.push("no slide " + (op.from != null ? op.from : op.slide)); continue; }
      if (!Number.isFinite(Number(op.to))) to = slides.length - 1;
      to = Math.max(0, Math.min(slides.length - 1, to));
      const [moved] = slides.splice(from, 1);
      slides.splice(to, 0, moved);
      applied++;
      continue;
    }
    if (si < 0 || !slides[si]) { notes.push("no slide " + (op.slide != null ? op.slide : 1)); continue; }
    const s = slides[si];

    if (kind === "set_slide_bg") {
      const v = op.background != null ? op.background : (op.value != null ? op.value : op.gradient);
      if (v == null) { notes.push("set_slide_bg needs \"background\""); continue; }

      const asImage = _esResolveImageSrc(v, op.alt);
      s.background = _esSlideBg(asImage || v);
      applied++;
      continue;
    }
    if (kind === "set_transition") {
      const ttype = String(op.transition != null ? op.transition : op.type || "none").toLowerCase();
      if (op.clear === true) delete s.transition;
      else {
        const dur = Number(op.duration);
        s.transition = {
          type: _ES_TRANSITIONS.includes(ttype) ? ttype : "none",
          duration: Number.isFinite(dur) && dur > 0 ? Math.min(10, dur) : 0.7
        };
        if (op.onClick === false) s.transition.onClick = false;
        if (op.autoAfter === true) {
          const secs = Number(op.afterSec);
          s.transition.autoAfter = true;
          s.transition.afterSec = Number.isFinite(secs) && secs > 0 ? Math.min(600, Math.round(secs)) : 5;
        }
      }
      applied++;
      continue;
    }
    if (kind === "set_notes") {
      s.notes = String(op.notes == null ? "" : op.notes);
      applied++;
      continue;
    }
    if (kind === "set_title") {

      const tIdx = _esFindEl(s, op.el);
      if (tIdx < 0) { notes.push("set_title: slide " + (si + 1) + " has no element"); continue; }
      const el = s.elements[tIdx];
      if (el.type !== "text") { notes.push("set_title: element " + (tIdx + 1) + " is not text"); continue; }
      el.html = _esHtml(op.title);
      applied++;
      continue;
    }
    if (kind === "add_text" || kind === "add_shape" || kind === "add_image" || kind === "add_table") {
      if (!Array.isArray(s.elements)) s.elements = [];
      const spec = Object.assign({}, op.element || {}, op);
      spec.type = kind === "add_text" ? "text" : kind === "add_shape" ? "shape" : kind === "add_table" ? "table" : "image";
      if (!spec.z) spec.z = s.elements.reduce((m, e) => Math.max(m, e.z || 1), 0) + 1;
      if (kind === "add_image") {

        const resolvedSrc = _esResolveImageSrc(spec.src != null ? spec.src : spec.url, spec.alt);
        if (!resolvedSrc) {
          notes.push(spec.src ? "add_image: \"" + String(spec.src).slice(0, 40) + "\" is not a usable image source" +
            (_ES_GEN_IMAGES.length ? "" : " and no image has been generated in this chat") : "add_image needs \"src\"");
          continue;
        }
        spec.src = resolvedSrc;
        spec.url = undefined;
      }
      s.elements.push(_esSlideElement(spec, spec.z, spec.color));
      applied++;
      continue;
    }
    if (kind === "animate" || kind === "delete_animation") {
      s.animations = Array.isArray(s.animations) ? s.animations : [];
      if (kind === "delete_animation") {
        const i = _esOpIndex(op.index != null ? op.index : op.animation);
        if (i < 0 || i >= s.animations.length) { notes.push("no animation " + (op.index != null ? op.index : 1)); continue; }
        s.animations.splice(i, 1);
        applied++;
        continue;
      }
      const ei = _esFindEl(s, op.el != null ? op.el : op.element);
      const target = ei >= 0 ? s.elements[ei] : null;
      if (!target) { notes.push("animate: no element " + (op.el != null ? op.el : 1)); continue; }
      const type = String(op.animation != null ? op.animation : op.type || "fade").toLowerCase();
      const start = String(op.start || "click").toLowerCase();
      const dur = Number(op.duration);
      const delay = Number(op.delay);
      const a = {
        id: _esUid("anm_"), elementId: target.id,
        type: _ES_ANIM_TYPES.includes(type) ? type : "fade",
        start: _ES_ANIM_STARTS.includes(start) ? start : "click",
        duration: Number.isFinite(dur) && dur > 0 ? Math.min(10, dur) : 0.5
      };
      if (Number.isFinite(delay) && delay > 0) a.delay = Math.min(60, delay);
      s.animations.push(a);
      applied++;
      continue;
    }

    if (!Array.isArray(s.elements)) s.elements = [];
    if (kind === "delete_el") {
      const i = _esFindEl(s, op.el);
      if (i < 0) { notes.push("no element " + (op.el != null ? op.el : 1)); continue; }
      s.elements.splice(i, 1);
      applied++;
      continue;
    }
    if (kind === "duplicate_el") {
      const i = _esFindEl(s, op.el);
      if (i < 0) { notes.push("no element " + (op.el != null ? op.el : 1)); continue; }
      const copy = JSON.parse(JSON.stringify(s.elements[i]));
      copy.id = _esUid("el_");
      copy.x = Number(copy.x) + 20; copy.y = Number(copy.y) + 20;
      s.elements.splice(i + 1, 0, copy);
      applied++;
      continue;
    }
    const i = _esFindEl(s, op.el);
    if (i < 0) { notes.push("no element " + (op.el != null ? op.el : 1) + " on slide " + (si + 1)); continue; }
    const el = s.elements[i];
    if (kind === "move_el") {
      let moved = false;
      if (op.x != null && Number.isFinite(Number(op.x))) { el.x = Number(op.x); moved = true; }
      if (op.y != null && Number.isFinite(Number(op.y))) { el.y = Number(op.y); moved = true; }
      if (op.dx != null && Number.isFinite(Number(op.dx))) { el.x = Number(el.x) + Number(op.dx); moved = true; }
      if (op.dy != null && Number.isFinite(Number(op.dy))) { el.y = Number(el.y) + Number(op.dy); moved = true; }
      if (!moved) { notes.push("move_el needs x/y or dx/dy"); continue; }
      applied++;
      continue;
    }
    if (kind === "resize_el") {
      let did = false;
      const w = Number(op.w != null ? op.w : op.width);
      const h = Number(op.h != null ? op.h : op.height);
      if (Number.isFinite(w) && w > 0) { el.w = Math.min(4000, w); did = true; }
      if (Number.isFinite(h) && h > 0) { el.h = Math.min(4000, h); did = true; }
      if (op.scale != null && Number.isFinite(Number(op.scale)) && Number(op.scale) > 0) {
        const k = Number(op.scale);
        el.w = Math.max(8, Math.min(4000, Math.round(Number(el.w) * k)));
        el.h = Math.max(8, Math.min(4000, Math.round(Number(el.h) * k)));
        did = true;
      }
      if (!did) { notes.push("resize_el needs w/h (or scale)"); continue; }
      applied++;
      continue;
    }

    if (!_esPatchElement(el, op)) { notes.push(kind + " on element " + (i + 1) + " changed nothing (no known fields)"); continue; }
    applied++;
  }
  return { slides, applied, notes };
}

function _esA1(ref) {
  const m = /^\s*([A-Za-z]{1,3})(\d{1,7})\s*$/.exec(String(ref == null ? "" : ref));
  if (!m) return null;
  return { r: parseInt(m[2], 10) - 1, c: _esColIndex(m[1]) };
}

function _esRange(spec) {
  if (Array.isArray(spec) && spec.length >= 4) {
    const r1 = Number(spec[0]), c1 = Number(spec[1]), r2 = Number(spec[2]), c2 = Number(spec[3]);
    if ([r1, c1, r2, c2].every((n) => Number.isFinite(n))) return { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
  }
  const m = /^\s*([A-Za-z]{1,3})(\d{1,7})\s*:\s*([A-Za-z]{1,3})(\d{1,7})\s*$/.exec(String(spec == null ? "" : spec));
  if (m) {
    const a = _esA1(m[1] + m[2]), b = _esA1(m[3] + m[4]);
    if (a && b) return { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
  }
  const one = _esA1(spec);
  if (one) return { r1: one.r, c1: one.c, r2: one.r, c2: one.c };
  return null;
}
function _esPickSheet(wbData, spec) {
  const sheets = (wbData && Array.isArray(wbData.sheets)) ? wbData.sheets : [];
  if (!sheets.length) return -1;
  if (spec == null || spec === "") return Math.max(0, sheets.findIndex((s) => s.id === wbData.activeSheetId));
  const byId = sheets.findIndex((s) => s.id === String(spec));
  if (byId >= 0) return byId;
  const raw = String(spec).trim().toLowerCase();
  const byName = sheets.findIndex((s) => String(s.name || "").toLowerCase() === raw);
  if (byName >= 0) return byName;
  const n = Number(spec);
  if (Number.isFinite(n)) { const i = Math.floor(n) - 1; if (i >= 0 && i < sheets.length) return i; }
  return Math.max(0, sheets.findIndex((s) => s.id === wbData.activeSheetId));
}
function _esOpsSheets(wbData, ops) {
  const notes = [];
  let applied = 0;
  if (!Array.isArray(wbData.sheets) || !wbData.sheets.length) {
    wbData.sheets = [_esBuildSheetData({ sheetName: "Sheet1" })];
    wbData.activeSheetId = wbData.sheets[0].id;
  }
  for (const op of ops) {
    if (!op || typeof op !== "object") { notes.push("skipped a non-object op"); continue; }
    const kind = String(op.op || "").toLowerCase();
    const si = _esPickSheet(wbData, op.sheet != null ? op.sheet : op.sheetName);
    const sh = wbData.sheets[si];
    if (!sh) { notes.push("no sheet " + (op.sheet != null ? op.sheet : "")); continue; }
    if (!sh.cells || typeof sh.cells !== "object") sh.cells = {};

    const cellOp = (fn) => {
      const rng = _esRange(op.range != null ? op.range : (op.cell != null ? op.cell : op.ref));
      if (!rng) { notes.push(kind + " needs \"cell\" (A1) or \"range\" (A1:C10)"); return; }
      let n = 0;
      for (let r = rng.r1; r <= rng.r2; r++) {
        for (let c = rng.c1; c <= rng.c2; c++) {
          if (fn(r, c, r + "," + c)) n++;
        }
      }
      if (n) applied++; else notes.push(kind + " matched no cells");
    };

    switch (kind) {
      case "set_cell":
        cellOp((r, c, key) => {
          const spec = op.value !== undefined ? op.value
            : (op.formula != null ? { f: op.formula }
              : (op.v !== undefined ? op.v : null));
          if (spec === null) return false;
          if (spec && typeof spec === "object") {
            const f = spec.f != null ? String(spec.f) : null;
            const cur = sh.cells[key] || { v: "", f: null, s: null };
            if (spec.style || spec.s) cur.s = _esCellStyle(spec.style || spec.s);
            if (f) { cur.f = f.startsWith("=") ? f : "=" + f; cur.v = null; }
            else if (spec.v !== undefined) { cur.v = spec.v; cur.f = null; }
            sh.cells[key] = cur;
            return true;
          }
          if (typeof spec === "string" && spec.charAt(0) === "=") {
            sh.cells[key] = { v: null, f: spec, s: (sh.cells[key] && sh.cells[key].s) || null };
            return true;
          }
          let v = spec;
          if (typeof spec === "string") {
            const t = spec.trim();
            if (/^-?\d*\.?\d+([eE][+-]?\d+)?$/.test(t) && Number.isFinite(Number(t))) v = Number(t);
            else if (t.toLowerCase() === "true") v = true;
            else if (t.toLowerCase() === "false") v = false;
          }
          sh.cells[key] = { v, f: null, s: (sh.cells[key] && sh.cells[key].s) || null };
          return true;
        });
        break;
      case "set_style":
        cellOp((r, c, key) => {
          const st = _esCellStyle(op.style || op);
          if (!st) return false;
          const cur = sh.cells[key] || { v: "", f: null, s: null };
          cur.s = Object.assign({}, cur.s || {}, st);
          sh.cells[key] = cur;
          return true;
        });
        break;
      case "set_border":
        cellOp((r, c, key) => {

          const sides = _esBorder(op.border || op);
          if (!sides && op.clear !== true) return false;
          const cur = sh.cells[key] || { v: "", f: null, s: null };
          const base = (cur.s && cur.s.border) || { t: null, r: null, b: null, l: null };
          const next = Object.assign({}, base);
          for (const sd of ["t", "r", "b", "l"]) {
            if (sides && sides[sd]) next[sd] = sides[sd];
            else if (op.clear === true) next[sd] = null;
          }
          cur.s = Object.assign({}, cur.s || {}, { border: next });
          sh.cells[key] = cur;
          return true;
        });
        break;
      case "clear_cells":
        cellOp((r, c, key) => { if (!sh.cells[key]) return false; delete sh.cells[key]; return true; });
        break;
      case "set_col_width": {
        const c = op.col != null ? _esColIndex(op.col) : _esA1(String(op.cell || "")).c;
        const n = Number(op.width != null ? op.width : op.w);
        if (!Number.isFinite(c) || c < 0 || !Number.isFinite(n) || n <= 0) { notes.push("set_col_width needs \"col\" (letter or index) and a positive \"width\""); break; }
        sh.cols = sh.cols || {};
        sh.cols[c] = { s: Math.round(n), h: 0, fh: 0 };
        applied++;
        break;
      }
      case "set_row_height": {
        const r = op.row != null ? Number(op.row) - 1 : _esA1(String(op.cell || "")).r;
        const n = Number(op.height != null ? op.height : op.h);
        if (!Number.isFinite(r) || r < 0 || !Number.isFinite(n) || n <= 0) { notes.push("set_row_height needs \"row\" (1-based) and a positive \"height\""); break; }
        sh.rows = sh.rows || {};
        sh.rows[r] = { s: Math.round(n), h: 0, fh: 0 };
        applied++;
        break;
      }
      case "merge": {
        const rng = _esRange(op.range != null ? op.range : op.cells);
        if (!rng) { notes.push("merge needs \"range\" (A1:C1)"); break; }
        if (!Array.isArray(sh.merges)) sh.merges = [];
        if (op.unmerge === true) {
          const before = sh.merges.length;
          sh.merges = sh.merges.filter((m) => !(m[0] <= rng.r2 && m[1] <= rng.c2 && m[2] >= rng.r1 && m[3] >= rng.c1));
          if (sh.merges.length === before) notes.push("merge: nothing to unmerge");
          else applied++;
        } else {
          const cand = [rng.r1, rng.c1, rng.r2, rng.c2];
          if (!sh.merges.some((m) => m[0] === cand[0] && m[1] === cand[1] && m[2] === cand[2] && m[3] === cand[3])) {
            sh.merges.push(cand); applied++;
          }
        }
        break;
      }
      case "unmerge": {
        const rng = _esRange(op.range != null ? op.range : op.cells);
        if (!rng) { notes.push("unmerge needs \"range\""); break; }
        const before = (sh.merges || []).length;
        sh.merges = (sh.merges || []).filter((m) => !(m[0] <= rng.r2 && m[1] <= rng.c2 && m[2] >= rng.r1 && m[3] >= rng.c1));
        if ((sh.merges || []).length === before) notes.push("unmerge: no match");
        else applied++;
        break;
      }
      case "add_chart": {
        if (!Array.isArray(sh.charts)) sh.charts = [];
        const ch = _esChart(Object.assign({}, op, { range: op.range != null ? op.range : (op.cellRange != null ? op.cellRange : "") }), sh.id);
        if (!ch) { notes.push("add_chart needs a valid \"range\" like A1:C10"); break; }
        sh.charts.push(ch);
        applied++;
        break;
      }
      case "delete_chart": {
        const list = Array.isArray(sh.charts) ? sh.charts : [];
        const i = _esOpIndex(op.index != null ? op.index : op.chart);
        if (i < 0 || i >= list.length) { notes.push("no chart " + (op.index != null ? op.index : 1)); break; }
        list.splice(i, 1);
        sh.charts = list;
        applied++;
        break;
      }
      case "set_freeze": {
        const r = Math.max(0, Number(op.rows) || 0);
        const c = Math.max(0, Number(op.cols) || 0);
        sh.freeze = { r, c };
        applied++;
        break;
      }
      case "set_tab_color":
        sh.tabColor = op.color ? String(op.color) : null;
        applied++;
        break;
      case "set_gridlines":
        sh.showGridlines = op.value === false || op.hidden === true ? false : true;
        applied++;
        break;
      case "add_sheet": {
        const ns = _esBuildSheetData({ sheetName: op.name || "Sheet", rows: op.rows, cells: op.cells });
        const at = op.at != null ? _esOpIndex(op.at) : wbData.sheets.length;
        wbData.sheets.splice(Math.max(0, Math.min(wbData.sheets.length, at)), 0, ns);
        if (op.activate === true) wbData.activeSheetId = ns.id;
        applied++;
        break;
      }
      case "delete_sheet": {
        if (wbData.sheets.length <= 1) { notes.push("cannot delete the only tab"); break; }
        if (si < 0 || si >= wbData.sheets.length) { notes.push("no sheet " + op.sheet); break; }
        wbData.sheets.splice(si, 1);
        if (wbData.activeSheetId === sh.id) wbData.activeSheetId = wbData.sheets[0].id;
        applied++;
        break;
      }
      case "rename_sheet":
        sh.name = _esPlainText(op.name) || sh.name;
        applied++;
        break;
      case "set_calc_mode":
        wbData.calcMode = String(op.mode).toLowerCase() === "manual" ? "manual" : "auto";
        applied++;
        break;
      default:
        notes.push("unknown sheet op \"" + kind + "\"");
    }
  }
  return { wbData, applied, notes };
}

function _esOpsHtml(ops, get, set) {
  const notes = [];
  let applied = 0;
  let cur = get();

  const rich = (h) => _esNormaliseAiRichText(h);
  for (const op of ops) {
    if (!op || typeof op === "string") { notes.push("skipped a non-object op"); continue; }
    if (typeof op !== "object") { notes.push("skipped a non-object op"); continue; }
    const kind = String(op.op || "").toLowerCase();
    switch (kind) {

      case "add_image": {
        const resolved = _esResolveImageSrc(op.src != null ? op.src : op.url, op.alt);
        if (!resolved) {
          notes.push("add_image: \"" + String(op.src == null ? "" : op.src).slice(0, 40) + "\" is not a usable image source" +
            (_ES_GEN_IMAGES.length ? "" : " and no image has been generated in this chat"));
          break;
        }
        const alt = escapeHtmlAttr(String(op.alt == null ? "image" : op.alt));
        const img = '<img src="' + escapeHtmlAttr(resolved) + '" alt="' + alt + '" style="max-width:100%;height:auto;border-radius:6px;">';
        if (op.anchor != null && op.anchor !== "") {
          const find = String(op.anchor);
          const i = cur.indexOf(find);
          if (i < 0) { notes.push("add_image: anchor not found"); break; }
          cur = cur.slice(0, i) + img + cur.slice(i);
        } else {
          cur = cur + img;
        }
        applied++;
        break;
      }
      case "append_html": cur = cur + rich(op.html); applied++; break;
      case "prepend_html": cur = rich(op.html) + cur; applied++; break;
      case "append": cur = cur + rich(_esHtml(op.markdown)); applied++; break;
      case "prepend": cur = rich(_esHtml(op.markdown)) + cur; applied++; break;
      case "replace_html": cur = rich(op.html) || "<p><br></p>"; applied++; break;
      case "replace_all": {
        const find = String(op.find == null ? "" : op.find);
        const body = rich(op.text == null ? (op.html != null ? op.html : "") : op.text);
        if (!find) { notes.push("replace_all needs \"find\""); break; }
        if (cur.indexOf(find) < 0) { notes.push("replace_all: text not found"); break; }
        cur = cur.split(find).join(body);
        applied++;
        break;
      }
      case "delete_html": {
        const find = String(op.find == null ? "" : op.find);
        if (!find) { notes.push("delete_html needs \"find\""); break; }
        if (cur.indexOf(find) < 0) { notes.push("delete_html: text not found"); break; }
        cur = cur.split(find).join("");
        applied++;
        break;
      }
      case "insert_before": {
        const find = String(op.find == null ? "" : op.find);
        const i = cur.indexOf(find);
        if (i < 0) { notes.push("insert_before: anchor not found"); break; }
        cur = cur.slice(0, i) + rich(op.html != null ? op.html : _esHtml(op.markdown)) + cur.slice(i);
        applied++;
        break;
      }
      case "insert_after": {
        const find = String(op.find == null ? "" : op.find);
        const i = cur.indexOf(find);
        if (i < 0) { notes.push("insert_after: anchor not found"); break; }
        const at = i + find.length;
        cur = cur.slice(0, at) + rich(op.html != null ? op.html : _esHtml(op.markdown)) + cur.slice(at);
        applied++;
        break;
      }
      default: notes.push("unknown content op \"" + kind + "\"");
    }
  }
  set(cur);
  return { applied, notes };
}

async function _efApplyOps(app, id, ops, meta, gate) {

  if (gate && gate.held && gate.held.length && (!Array.isArray(ops) || !ops.length)) {
    return { app, id, ok: false, error: "needs-confirmation", held: gate.held };
  }
  if (!Array.isArray(ops) || !ops.length) return { app, id, ok: false, error: "no-content" };
  const list = ops.filter((o) => o && typeof o === "object");
  if (!list.length) return { app, id, ok: false, error: "no-content" };

  const M_ = (meta && typeof meta === "object") ? meta : {};
  const payloadTitle = _esPlainText(M_.title);
  const now = Date.now();
  try {
    if (app === "slides") {
      let idx = await _esStoreGet("emeraldcore.storage.suite.slides");
      idx = Array.isArray(idx) ? idx : [];
      const meta = idx.find((m) => m.id === id);
      if (!meta) return { app, id, ok: false, error: "not-found" };
      let prev = null;
      try { const d = await _esStoreGet("emeraldcore.storage.suite.slides." + id); if (d && d.id) prev = d; } catch (e) {}
      const slides = prev && Array.isArray(prev.slides) ? prev.slides : [];
      await _esLoadIconDb(); const r = _esOpsSlides(slides, list);
      if (!r.applied) return { app, id, ok: false, error: "patch-not-found", notes: r.notes };
      const pres = { id, title: (prev && prev.title) || meta.title || "Untitled Presentation", createdAt: (prev && prev.createdAt) || now, updatedAt: now, slides: r.slides };
      meta.updatedAt = now; meta.slideCount = r.slides.length;
      if (prev && prev.title) pres.title = prev.title;
      await _esStoreSet("emeraldcore.storage.suite.slides", idx);
      await _esStoreSet("emeraldcore.storage.suite.slides." + id, pres);
      _esAgentPostSync({ type: "es-edit", app: "slides", id });
      return { app, id, ok: true, title: pres.title, applied: r.applied, notes: r.notes, held: (gate && gate.held) || [] };
    }
    if (app === "sheets") {
      const prev = await _efSheetsGet(id);
      if (!prev || !prev.data) return { app, id, ok: false, error: "not-found" };
      const wbData = JSON.parse(JSON.stringify(prev.data));
      const r = _esOpsSheets(wbData, list);
      if (!r.applied) return { app, id, ok: false, error: "patch-not-found", notes: r.notes };
      if (payloadTitle) wbData.title = payloadTitle;
      await _esSheetsPut(id, { id, data: wbData, savedAt: now });
      _esAgentPostSync({ type: "es-edit", app: "sheets", id });
      return { app, id, ok: true, title: wbData.title, applied: r.applied, notes: r.notes, held: (gate && gate.held) || [] };
    }
    if (app === "notes") {
      const key = "emeraldcore.storage.suite.notes";
      const arr = await _esStoreGet(key);
      const list2 = Array.isArray(arr) ? arr : [];
      const note = list2.find((n) => n.id === id);
      if (!note) return { app, id, ok: false, error: "not-found" };
      const r = _esOpsHtml(list, () => note.content || "", (v) => { note.content = v; });
      if (!r.applied) return { app, id, ok: false, error: "patch-not-found", notes: r.notes };
      if (payloadTitle) note.title = payloadTitle;
      if (M_.color != null) note.color = String(M_.color);
      note.modifiedAt = new Date().toISOString();
      await _esStoreSet(key, list2);
      return { app, id, ok: true, title: note.title, applied: r.applied, notes: r.notes, held: (gate && gate.held) || [] };
    }
    if (app === "docs") {
      const key = "emeraldcore.storage.suite.docs." + id;
      const prev = await _esStoreGet(key);
      if (!prev) return { app, id, ok: false, error: "not-found" };

      let applied = 0;
      const notes = [];
      const rest = [];
      for (const op of list) {
        const kind = String((op && op.op) || "").toLowerCase();
        if (kind !== "set_watermark") { rest.push(op); continue; }
        if (!op || typeof op !== "object") { notes.push("skipped a non-object op"); continue; }
        prev.watermark = _esWatermark(op.text != null ? op.text : op.watermark);
        applied++;
      }
      const r = _esOpsHtml(rest, () => prev.content || "", (v) => { prev.content = v; });
      applied += r.applied;
      notes.push(...r.notes);
      if (!applied) return { app, id, ok: false, error: "patch-not-found", notes };
      if (payloadTitle) prev.title = payloadTitle;
      if (M_.header != null) prev.header = String(M_.header);
      if (M_.footer != null) prev.footer = String(M_.footer);
      if (M_.watermark != null) prev.watermark = _esWatermark(M_.watermark);
      prev.savedAt = now;
      const plainText = _esPlainText(prev.content);
      let idx = await _esStoreGet("emeraldcore.storage.suite.docs");
      idx = Array.isArray(idx) ? idx : [];
      const meta = idx.find((m) => m.id === id);
      if (meta) { meta.title = prev.title; meta.updatedAt = now; meta.wordCount = _esWordCount(plainText); }
      await _esStoreSet("emeraldcore.storage.suite.docs", idx);
      await _esStoreSet(key, prev);
      return { app, id, ok: true, title: prev.title, applied, notes, held: (gate && gate.held) || [] };
    }
  } catch (e) {
    console.warn("Ops edit failed:", e);
    return { app, id, ok: false, error: "write-failed" };
  }
  return { app, id, ok: false, error: "unsupported" };
}

async function _efApplyEdit(fEditRes, msgId, userText) {
  if (!fEditRes) return { ok: false, error: "bad-payload" };

  if (!fEditRes.edit && fEditRes.parseFailed) return { ok: false, error: "bad-payload" };
  const edit = fEditRes.edit;
  const app = String((edit && edit.app) || "").toLowerCase().trim();
  const id = String((edit && edit.id) || "").trim();
  if (!app || !_ES_APPS[app]) return { ok: false, error: "no-app" };
  if (!id) return { ok: false, error: "no-id" };

  try {
    if (!(await _efRead(app, id)).exists) return { ok: false, error: "gone" };
  } catch (e) {

  }

if (Array.isArray(edit.ops) && edit.ops.length) {
      const gated = _esFilterDestructive(edit.ops, userText);

      return _efApplyOps(app, id, gated.ops, edit, gated);
    }
  try {

    if (app === "notes") {
      const key = "emeraldcore.storage.suite.notes";
      let arr = await _esStoreGet(key);
      arr = Array.isArray(arr) ? arr : [];
      const note = arr.find((n) => n.id === id);
      if (!note) return { app, id, ok: false, error: "not-found" };
      const now = new Date().toISOString();
      const hasBody = edit.content != null;
      const hasTitle = _esPlainText(edit.title) !== "";
      const hasPatches = Array.isArray(edit.patches) && edit.patches.length > 0;
      if (!hasBody && !hasTitle && !hasPatches) return { app, id, ok: false, error: "no-content" };
      const title = hasTitle ? _esPlainText(edit.title) : (note.title || "Untitled Note");
      let content;
      if (hasBody) content = _esNormaliseAiRichText(_esHtml(edit.content)) || "";
      else if (hasPatches) {
        const r = _efApplyPatches(_esPlainText(note.content || ""), edit.patches);
        if (!r.applied) return { app, id, ok: false, error: "patch-not-found" };
        content = _esNormaliseAiRichText(_esHtml(r.text)) || "";
      } else content = note.content || "";
      note.title = title; note.content = content; note.modifiedAt = now;
      await _esStoreSet(key, arr);
      return { app, id, ok: true, title };
    }
    if (app === "docs") {
      const now = Date.now();
      let idx = await _esStoreGet("emeraldcore.storage.suite.docs");
      idx = Array.isArray(idx) ? idx : [];
      let meta = idx.find((m) => m.id === id);
      if (!meta) return { app, id, ok: false, error: "not-found" };
      let prev = null;
      try { const d = await _esStoreGet("emeraldcore.storage.suite.docs." + id); if (d && d.id) prev = d; } catch (e) {}
      const hasBody = edit.content != null;
      const hasTitle = _esPlainText(edit.title) !== "";
      const hasPatches = Array.isArray(edit.patches) && edit.patches.length > 0;
      if (!hasBody && !hasTitle && !hasPatches) return { app, id, ok: false, error: "no-content" };
      const title = hasTitle ? _esPlainText(edit.title) : (meta.title || (prev && prev.title) || "Untitled Document");
      let content;
      let plainText;
      if (hasBody) { content = _esNormaliseAiRichText(_esHtml(edit.content)) || "<p><br></p>"; plainText = _esPlainText(edit.content); }
      else if (hasPatches) {
        const r = _efApplyPatches(_esPlainText((prev && prev.content) || ""), edit.patches);
        if (!r.applied) return { app, id, ok: false, error: "patch-not-found" };
        plainText = r.text;
        content = _esNormaliseAiRichText(_esHtml(r.text)) || "<p><br></p>";
      } else { content = (prev && prev.content) || "<p><br></p>"; plainText = _esPlainText(content); }
      meta.title = title; meta.updatedAt = now; meta.wordCount = _esWordCount(plainText);
      await _esStoreSet("emeraldcore.storage.suite.docs", idx);

      const keepList = (v, fb) => (Array.isArray(v) ? v : fb);
      await _esStoreSet("emeraldcore.storage.suite.docs." + id, {
        id, title, content, savedAt: now,
        theme: edit.theme === "dark" ? "dark" : ((prev && prev.theme) || "light"),
        header: edit.header != null ? String(edit.header) : ((prev && prev.header) || ""),
        footer: edit.footer != null ? String(edit.footer) : ((prev && prev.footer) || ""),

        watermark: edit.watermark != null ? _esWatermark(edit.watermark) : ((prev && prev.watermark) || ""),
        footnotes: keepList(edit.footnotes, (prev && prev.footnotes) || []),
        endnotes: keepList(edit.endnotes, (prev && prev.endnotes) || []),
        comments: keepList(edit.comments, (prev && prev.comments) || [])
      });
      return { app, id, ok: true, title };
    }
    if (app === "slides") {
      const now = Date.now();
      let idx = await _esStoreGet("emeraldcore.storage.suite.slides");
      idx = Array.isArray(idx) ? idx : [];
      let prev = null;
      try { const d = await _esStoreGet("emeraldcore.storage.suite.slides." + id); if (d && d.id) prev = d; } catch (e) {}
      const hasBody = edit.content != null;
      const hasTitle = _esPlainText(edit.title) !== "";
      const hasPatches = Array.isArray(edit.patches) && edit.patches.length > 0;
      if (!hasBody && !Array.isArray(edit.slides) && !hasTitle && !hasPatches) return { app, id, ok: false, error: "no-content" };
      let meta = idx.find((m) => m.id === id);
      if (!meta) return { app, id, ok: false, error: "not-found" };
      const title = hasTitle ? _esPlainText(edit.title) : (meta.title || (prev && prev.title) || "Untitled Presentation");
      let slides = (prev && Array.isArray(prev.slides)) ? prev.slides : [];
      await _esLoadIconDb();
      if (Array.isArray(edit.slides) && edit.slides.length) slides = edit.slides.map((s, i) => _esBuildSlide(s, edit, i));
      else if (hasBody) slides = _esSplitSlides(edit).map((s, i) => _esBuildSlide(s, edit, i));
      else if (hasPatches) {

        let touched = 0;
        for (const s of slides) {
          if (!s) continue;
          const src = _esPlainText(s.content || "") || _esPlainText(s.title || "");
          if (!src) continue;
          const r = _efApplyPatches(src, edit.patches);
          if (r.applied) { s.content = r.text; touched += r.applied; }
        }
        if (!touched) return { app, id, ok: false, error: "patch-not-found" };
      }
      const pres = { id, title, createdAt: (prev && prev.createdAt) || now, updatedAt: now, slides };
      meta.title = title; meta.updatedAt = now; meta.slideCount = slides.length;
      await _esStoreSet("emeraldcore.storage.suite.slides", idx);
      await _esStoreSet("emeraldcore.storage.suite.slides." + id, pres);
      return { app, id, ok: true, title };
    }
    if (app === "sheets") {
      const now = Date.now();
      let prev = await _efSheetsGet(id);
      let prevData = (prev && prev.data) || null;
      if (!prev || !prevData) return { app, id, ok: false, error: "not-found" };
      const prevSheets = Array.isArray(prevData.sheets) ? prevData.sheets : [];
      const hasBody = edit.rows != null || edit.cells != null || edit.data != null ||
        edit.sheetName != null || edit.cellStyles != null || Array.isArray(edit.charts) ||
        Array.isArray(edit.merges) || Array.isArray(edit.ranges);
      const hasTitle = _esPlainText(edit.title) !== "";
      const hasSheetList = Array.isArray(edit.sheets) && edit.sheets.length > 0;
      if (!hasBody && !hasTitle && !hasSheetList) return { app, id, ok: false, error: "no-content" };
      const title = hasTitle ? _esPlainText(edit.title) : (prevData.title || "Untitled Spreadsheet");
      let sheets;
      if (hasSheetList) {

        sheets = edit.sheets
          .map((s, i) => (s && typeof s === "object" ? _esBuildSheetData(s, prevSheets[i] && prevSheets[i].id) : null))
          .filter(Boolean);
      } else if (hasBody) {

        const targetName = _esPlainText(edit.sheetName || edit.sheet || "").toLowerCase();
        let targetIdx = targetName ? prevSheets.findIndex((s) => String(s.name || "").toLowerCase() === targetName) : 0;
        if (targetIdx < 0) targetIdx = 0;
        const rebuilt = _esBuildSheetData(Object.assign({ title }, edit), prevSheets[targetIdx] && prevSheets[targetIdx].id);
        if (prevSheets[targetIdx] && !_esPlainText(edit.sheetName)) rebuilt.name = prevSheets[targetIdx].name;
        sheets = prevSheets.length
          ? prevSheets.map((s, i) => (i === targetIdx ? rebuilt : s))
          : [rebuilt];
      } else {
        sheets = prevSheets.length ? prevSheets : [_esBuildSheetData({ title, sheetName: "Sheet1" })];
      }
      const activeId = (prevData.activeSheetId && sheets.some((s) => s.id === prevData.activeSheetId))
        ? prevData.activeSheetId
        : (sheets[0] && sheets[0].id);
      const wbData = {
        v: 1, id, title, createdAt: prevData.createdAt || now,
        sheets, activeSheetId: activeId,
        names: prevData.names && typeof prevData.names === "object" ? prevData.names : {},
        calcMode: prevData.calcMode === "manual" ? "manual" : "auto",
        view: (prevData.view && typeof prevData.view === "object")
          ? Object.assign({ zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false }, prevData.view)
          : { zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false }
      };
      await _esSheetsPut(id, { id, data: wbData, savedAt: now });
      _esAgentPostSync({ type: "es-edit", app: "sheets", id });
      return { app, id, ok: true, title };
    }
  } catch (e2) {
    console.warn("File edit failed:", e2);
    return { app, id, ok: false, error: "write-failed" };
  }
  return { app, id, ok: false, error: "unsupported" };
}

function renderFileEditBadge(aiDiv, outcome) {
  if (!aiDiv || !aiDiv.querySelector) return;
  const sender = aiDiv.querySelector(".message-sender");
  if (!sender) return;
  const ok = !!(outcome && outcome.ok);
  const b = document.createElement("div");
  b.className = "file-edit-badge" + (ok ? "" : " file-edit-badge--error");
  const accent = _esAccent(outcome && outcome.app);
  if (ok) b.style.setProperty("--esaccent", accent);
  const icon = ok
    ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>'
    : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
let label = ok ? "Updated File" : "Edit not applied";

  if (ok && outcome && Array.isArray(outcome.held) && outcome.held.length) {
    b.className = "file-edit-badge";
    label = "Updated File \u2014 held back " + outcome.held.length + " deletion" +
      (outcome.held.length === 1 ? "" : "s") + " for you to confirm";
  }
  if (!ok && outcome) {

    if (outcome.error === "gone") label = "File already deleted \u2014 the AI can\u2019t edit it";
    else if (outcome.error === "needs-confirmation") label = "Nothing changed \u2014 that was a deletion, so it needs you to ask for it";
    else if (outcome.error === "not-requested") label = "No file changed";
    else if (outcome.error === "no-app" || outcome.error === "no-id") label = "Which file? — the AI must target the exact file";
    else if (outcome.error === "not-found") label = "File not found to edit";
    else if (outcome.error === "no-content") label = "Nothing to change \u2014 the AI sent an empty edit";
    else if (outcome.error === "bad-payload") label = "The AI\u2019s edit came through malformed \u2014 try asking again";
    else if (outcome.error === "patch-not-found") label = "Edit didn\u2019t match the file \u2014 the text to change had moved";
    else if (outcome.error === "write-failed") label = "Couldn\u2019t save the file \u2014 storage error";
    else if (outcome.error === "unsupported") label = "That file type can\u2019t be edited yet";
  }
  b.innerHTML = icon + " " + label;
  sender.insertAdjacentElement("afterend", b);
}

function _esAgentPostSync(msg) {
  try {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("emeraldsuite-agent");
    ch.postMessage(Object.assign({}, msg, { at: Date.now() }));
    try { ch.close(); } catch (e) {}
  } catch (e) {}
}

async function _efSheetsGet(id) {
  try {
    const s = window.EmeraldIDBStorage;
    if (s && s.getJSON) return (await s.getJSON("emerald.sheets.workbook." + id)) || null;
  } catch (e) {}
  return null;
}
async function _efSheetsAll() {
  try {
    const s = window.EmeraldIDBStorage;
    if (!s) return [];
    const out = new Map();
    if (typeof s.listKeys === "function" && s.getJSON) {
      const keys = await s.listKeys();
      const ids = keys.filter((k) => typeof k === "string" && k.indexOf("emerald.sheets.workbook.") === 0)
        .map((k) => k.slice("emerald.sheets.workbook.".length));
      const docs = await Promise.all(ids.map(async (id) => {
        try { return { id, doc: await s.getJSON("emerald.sheets.workbook." + id, undefined, { noFetch: true }) }; } catch (e) { return null; }
      }));
      docs.forEach((x) => {
        const d = x && x.doc && x.doc.data;
        if (d) out.set(String(x.id), { id: x.id, title: d.title || "Untitled Spreadsheet", updatedAt: (x.doc && x.doc.savedAt) || 0 });
      });
    }
    try {
      const ix = await s.getJSON("emerald.sheets.index", undefined, { noFetch: true });
      if (Array.isArray(ix)) ix.forEach((rec) => {
        if (!rec || !rec.id || out.has(String(rec.id))) return;
        out.set(String(rec.id), { id: String(rec.id), title: rec.title || "Untitled Spreadsheet", updatedAt: Number(rec.updatedAt) || 0 });
      });
    } catch (e) {}
    const list = Array.from(out.values());
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return list;
  } catch (e) { return []; }
}

document.addEventListener("click", function(e) {
  const card = e.target.closest(".quiz-card[data-qid]");
  if (card) openQuizPanel(card.dataset.qid);
});
function openQuizPanel(qid) {

  qid = String(qid || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const qz = (window._quizzes || {})[qid];
  if (!qz) return;
  closeCodePreviewPanel();
  closeFilePreviewPanel();
  const panel = $("quizPanel");
  const body = $("quizPanelBody");
  const title = $("quizPanelTitle");
  const count = $("quizPanelCount");
  if (!panel || !body) return;
  const n = qz.data.questions ? qz.data.questions.length : 0;
  if (title) title.textContent = qz.data.title || "Quiz";
  if (count) count.textContent = n + " question" + (n !== 1 ? "s" : "");
  _recordPanelState({ type: "quiz", qid });
  body.innerHTML = renderQuizWidget(qid, qz.data);
  _quizRestoreState(qid);
  const widgetHeader = body.querySelector(".quiz-header");
  if (widgetHeader) widgetHeader.style.display = "none";
  panel.classList.add("open");
}
function closeQuizPanel() {
  const p = $("quizPanel");
  if (!p || !p.classList.contains("open")) return;
  _forgetPanelState();
  p.classList.add("closing");
  setTimeout(() => {
    p.classList.remove("open", "closing");
  }, 320);
}
function editMemory(id) {
  const mems = loadMemories();
  const m = mems.find((x) => x.id === id);
  if (!m) return;
  const item = document.getElementById("mem_" + id);
  if (!item) return;
  item.innerHTML = "";
  const ta = document.createElement("textarea");
  ta.className = "memory-edit-input"; ta.id = "medit_" + id; ta.rows = 5;
  ta.textContent = m.text;
  const actions = document.createElement("div"); actions.className = "memory-edit-actions";
  const saveBtn = document.createElement("button");
  saveBtn.className = "memory-edit-save"; saveBtn.title = "Save";
  saveBtn.addEventListener("click", () => saveEditMemory(id));
  saveBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "memory-edit-cancel"; cancelBtn.title = "Cancel";
  cancelBtn.addEventListener("click", () => renderMemoriesModal());
  cancelBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  actions.appendChild(saveBtn); actions.appendChild(cancelBtn);
  item.appendChild(ta); item.appendChild(actions);
  ta.focus(); ta.selectionStart = ta.value.length;
}
function saveEditMemory(id) {
  const ta = document.getElementById("medit_" + id);
  if (!ta) return;
  const newText = ta.value.trim();
  if (!newText) return;
  const mems = loadMemories();
  const idx = mems.findIndex((m) => m.id === id);
  if (idx >= 0) {
    mems[idx].text = newText;
    mems[idx].updatedAt = Date.now();
    saveMemories(mems);
  }
  renderMemoriesModal();
}
async function copyUserMsgText() {
  if (!_ctxTarget) return;
  const textEl = _ctxTarget.querySelector(".message-text.user-text");
  const ok = await safeCopy(textEl?.innerText || "");
  showToast(
    ok ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:-2px;margin-right:5px"><polyline points="20 6 9 17 4 12"/></svg> Copied` : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:-2px;margin-right:5px"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> Failed to copy`,
    ok ? "success" : "error"
  );
}
const _editOriginals =  new Map();
const MAX_CHAT_BRANCH_VARIANTS = 10;
function showChatBranchLimitToast(kind) {
  const label = kind === "ai" ? "regenerate this AI answer" : "edit this message";
  showToast(`${_aiSvgWarn} You cannot ${label} more than ${MAX_CHAT_BRANCH_VARIANTS} times because the history limit is ${MAX_CHAT_BRANCH_VARIANTS}.`, "warning");
}
function editUserMsg(msgId) {
  if (state.isStreaming) {
    showToast('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:-2px;margin-right:5px"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> Wait for response to finish.', "warning");
    return;
  }
  const msgEl = document.querySelector(`.message--user[data-msg-id="${msgId}"]`);
  if (!msgEl) return;
  const textEl = msgEl.querySelector(".message-text.user-text");
  if (!textEl) return;
  const conv = state.convId ? getConv(state.convId) : null;
  const msgRecord = conv?.messages?.find((m) => m.id === msgId);
  const originalText = msgRecord?.text || textEl.innerText.trim();
  _editOriginals.set(msgId, originalText);
  textEl.innerHTML = "";
  const ta = document.createElement("textarea");
  ta.className = "user-msg-edit-input";
  ta.value = originalText;
  ta.oninput = () => {
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + "px";
  };
  textEl.appendChild(ta);
  ta.style.height = "auto";
  ta.style.height = ta.scrollHeight + "px";
  const actions = document.createElement("div");
  actions.className = "user-msg-edit-actions";
  actions.innerHTML = `
    <button class="user-edit-btn user-edit-btn--submit" onclick="submitUserMsgEdit('${msgId}')">Submit</button>
    <button class="user-edit-btn user-edit-btn--cancel" onclick="cancelUserMsgEdit('${msgId}')">Cancel</button>`;
  textEl.insertAdjacentElement("afterend", actions);
  ta.focus();
  ta.selectionStart = ta.value.length;
}
function cancelUserMsgEdit(msgId) {
  const originalText = _editOriginals.get(msgId) || "";
  _editOriginals.delete(msgId);
  const msgEl = document.querySelector(`.message--user[data-msg-id="${msgId}"]`);
  if (!msgEl) return;
  const textEl = msgEl.querySelector(".message-text.user-text");
  if (textEl) textEl.innerHTML = escapeHtml(originalText).replace(/\n/g, "<br>");
  const actions = msgEl.querySelector(".user-msg-edit-actions");
  if (actions) actions.remove();
}
async function submitUserMsgEdit(msgId) {
  if (state.isStreaming) return;
  if (state.convId && _isCoworkConv(getConv(state.convId))) return;
  const msgEl = document.querySelector(`.message--user[data-msg-id="${msgId}"]`);
  if (!msgEl) return;
  const ta = msgEl.querySelector(".user-msg-edit-input");
  if (!ta) return;
  const newText = ta.value.trim();
  if (!newText) return;
  const apiKey = getApiKey();
  if (!apiKey) {
    showToast("Service unavailable.", "error");
    return;
  }
  const origText = _editOriginals.get(msgId) || "";
  const branchRootId = msgEl.dataset.branchRef || msgId;
  const conv = state.convId ? getConv(state.convId) : null;
  const existingEditBranch = conv?._editBranches?.[branchRootId];
  if (existingEditBranch && existingEditBranch.variants.length >= MAX_CHAT_BRANCH_VARIANTS) {
    showChatBranchLimitToast("user");
    return;
  }
  cancelUserMsgEdit(msgId);

  const originalFiles = (() => {
    if (!conv) return [];
    const idx = conv.messages.findIndex((m) => m.id === msgId);
    if (idx < 0) return [];
    return Array.isArray(conv.messages[idx].files) ? conv.messages[idx].files.map((f) => ({ ...f })) : [];
  })();
  if (conv) {
    const msgIdx = conv.messages.findIndex((m) => m.id === msgId);
    if (msgIdx >= 0) {
      conv._editBranches = conv._editBranches || Object.create(null);
      if (!conv._editBranches[branchRootId]) conv._editBranches[branchRootId] = { variants: [], current: -1 };
      const b = conv._editBranches[branchRootId];
      if (b.variants.length === 0) {
        b.variants.push({ text: conv.messages[msgIdx].text, files: (conv.messages[msgIdx].files || []).map((f) => ({ ...f })), tail: conv.messages.slice(msgIdx + 1).map((m) => ({ ...m })) });
      } else {
        const ci = b.current >= 0 ? b.current : b.variants.length - 1;
        b.variants[ci] = { ...b.variants[ci], text: conv.messages[msgIdx].text, files: (conv.messages[msgIdx].files || []).map((f) => ({ ...f })), tail: conv.messages.slice(msgIdx + 1).map((m) => ({ ...m })) };
      }
      b.variants.push({ text: newText, files: originalFiles.map((f) => ({ ...f })), tail: null });
      b.current = b.variants.length - 1;
      conv.messages = conv.messages.slice(0, msgIdx);
      upsertConv(conv);
    }
  } else {
    const tempIdx = state.tempHistory.findIndex((m) => m.role === "user" && m.parts?.[0]?.text === origText);
    if (tempIdx >= 0) state.tempHistory = state.tempHistory.slice(0, tempIdx);
  }
  const area = $("messagesArea");
  const allMsgs = Array.from(area.querySelectorAll(".message:not(#typingIndicator)"));
  const domIdx = allMsgs.indexOf(msgEl);
  if (domIdx >= 0) allMsgs.slice(domIdx).forEach((el) => el.remove());
  if (!$("typingIndicator")) {
    area.insertAdjacentHTML("beforeend", typingIndicatorHTML());
  }
  const newMsgId = genId();
  if (conv) {
    conv.messages.push({ role: "user", text: newText, id: newMsgId, _editBranchRef: branchRootId, files: originalFiles.map((f) => ({ ...f })) });
    upsertConv(conv);
  } else {
    state.tempHistory.push({ role: "user", parts: [{ text: newText }] });
  }
  appendUserMessageDOM(newText, originalFiles, newMsgId, branchRootId);
  if (conv) updateBranchNavDOM(branchRootId);
  scrollToBottom();
  const typingEl = $("typingIndicator");
  typingEl.style.display = "flex";
  _autoScrollSticky = true;
  scrollToBottom();
  const history = conv ? buildHistory(conv) : [...state.tempHistory];

  if (originalFiles.length && history.length) {
    const last = history[history.length - 1];
    if (last && last.parts && last.parts.length) {
      const fileParts = _safeBuildFileParts(originalFiles);
      if (fileParts.length) last.parts.push(...fileParts);
    }
  }

  _efResetWriteGate();
  await _refreshConnectionPrefs();
  try {
    const fileCtx = await _suiteAutoContext(newText);
    if (fileCtx && history.length && history[history.length - 1]?.parts?.length) {
      history[history.length - 1].parts.unshift({ text: fileCtx });
    }
  } catch (e) { console.warn("File context failed:", e); }
  state.isStreaming = true;
  state.abortCtrl = new AbortController();
  state.streamConvId = conv ? conv.id : null;
  setSendState(true);
  _syncInputBusyUi();
  const _wsNeeded = detectWebSearchIntent(newText);
  const _urlsInMsg = extractUrls(newText);
  let _webSources = [];
  if (_wsNeeded && !_urlsInMsg.length) {
    try {
      const _results = await performAdvancedSearch(newText);
      if (_results.contextText) {
        _webSources.push(..._results.sources);
        const ctx = _results.contextText + "\n";
        const last = history[history.length - 1];
        if (last?.parts?.length) last.parts[0] = { text: ctx + (last.parts[0]?.text || "") };
      }
    } catch (e) {
      console.warn("Web search failed:", e);
      showToast(`${_aiSvgWarn} Web search unavailable — proceeding without context.`);
    }
  }
  let _groundingMetadata = null;
  const aiMsgId = genId();
  state.streamMsgId = aiMsgId;
  let aiDiv = null, aiTextEl = null, aiFullText = "";
  let _usedModelId = "", _usedModelName = "";
  let _thinkingText = "";
  let _thinkingBlock = null;
  let _thinkingDone = false;
  let _thinkingStartedAt = 0;
  let _thinkingMs = 0;
  let _searchingBlock = null;
  let _searchingDone = false;
  let _codeExecBlock = null;
  let _codeExecDone = false;
  let _codeExecData = null;
  let _codeExecStartedAt = 0;
  let _codeExecMs = 0;
  const _markCodeExecDoneOnce = () => {
    if (_codeExecDone) return;
    _codeExecDone = true;
    if (_codeExecBlock) markCodeExecDone(_codeExecBlock);
    if (_codeExecStartedAt && !_codeExecMs) _codeExecMs = Math.max(1, Date.now() - _codeExecStartedAt);
  };
  const _streamViewing = () => _activeStreamTargetsView(state.streamConvId);
  const _ensureStreamDom = () => {
    if (!_streamViewing()) return false;
    if (!aiDiv || !document.body.contains(aiDiv)) {
      _hideTypingIndicator();
      aiDiv = appendAIMessageDOM("", aiMsgId, true);
      aiTextEl = aiDiv.querySelector(".message-text");
      aiTextEl.classList.add("stream-reveal");
    }
    return true;
  };
  const _markThinkingDoneOnce = () => {
    if (_thinkingDone) return;
    _thinkingDone = true;
    if (_thinkingBlock) markThinkingDone(_thinkingBlock);
    if (_thinkingStartedAt && !_thinkingMs) _thinkingMs = Math.max(1, Date.now() - _thinkingStartedAt);
  };
  const _markSearchingDoneOnce = () => {
    if (_searchingDone) return;
    _searchingDone = true;
    if (_searchingBlock) markSearchingDone(_searchingBlock);
  };
  try {
    const _streamResult = await streamEmeraldBotResumable(history, apiKey, (chunk) => {
      _markSearchingDoneOnce();
      _markThinkingDoneOnce();
      _markCodeExecDoneOnce();
      aiFullText += chunk;
      if (!_ensureStreamDom()) return;
      const _sd = _streamDisplayText(aiFullText);
      aiTextEl.innerHTML = (_sd.text ? renderMarkdown(_sd.text) : "") + _streamPreviewHTML(_sd);
      _wrapStreamWords(aiTextEl);
      scrollToBottom();
    }, {
      useUrlContext: _urlsInMsg.length > 0,
      userText: newText,
      contextArchive: buildContextArchive(conv),
      onSearchStatusChunk: (chunk) => {
        if (!_ensureStreamDom()) return;
        if (!_searchingBlock) _searchingBlock = createSearchingBlock(aiDiv);
        appendSearchingToBlock(_searchingBlock, chunk);
        scrollToBottom();
      },
      onThinkingChunk: (chunk) => {
        _markSearchingDoneOnce();
        if (!_thinkingStartedAt) _thinkingStartedAt = Date.now();
        _thinkingText += chunk;
        if (!_ensureStreamDom()) return;
        if (!_thinkingBlock) _thinkingBlock = createThinkingBlock(aiDiv);
        appendThinkingToBlock(_thinkingBlock, chunk);
        scrollToBottom();
      },
      onCodeExecChunk: (payload) => {
        if (!_codeExecStartedAt) _codeExecStartedAt = Date.now();
        _markSearchingDoneOnce();
        _markThinkingDoneOnce();
        if (!_ensureStreamDom()) return;
        if (!_codeExecBlock) _codeExecBlock = createCodeExecBlock(aiDiv);
        if (!_codeExecData) _codeExecData = { language: "", code: "", outcome: "", output: "" };
        if (payload.type === "code") {
          _codeExecData.language = payload.language || _codeExecData.language;
          _codeExecData.code += payload.code || "";
        } else {
          _codeExecData.outcome = payload.outcome || "";
          _codeExecData.output = payload.output || "";
        }
        appendCodeExecToBlock(_codeExecBlock, payload);
        scrollToBottom();
      }
    }, { useWebSearch: _wsNeeded });
    if (_streamResult.groundingMetadata) {
      if (_groundingMetadata?.groundingChunks) {
        const existingUris = new Set(_groundingMetadata.groundingChunks.map(c => c?.web?.uri));
        const newChunks = (_streamResult.groundingMetadata.groundingChunks || []).filter(c => !existingUris.has(c?.web?.uri));
        _groundingMetadata = { groundingChunks: [..._groundingMetadata.groundingChunks, ...newChunks] };
      } else {
        _groundingMetadata = _streamResult.groundingMetadata;
      }
    }
    if (_streamResult.modelId) {
      _usedModelId = _canonicalModelId(_streamResult.modelId);
      _usedModelName = _safeModelLabel(_usedModelId, "");
    }
  } catch (err) {
    if (err?._jailbreakBlocked) {
      _hideTypingIndicator();
      if (state.convId && !state.isTemp) {
        deleteConv(state.convId);
      }
      state.convId = null;
      updateOwnedUrl();
      _coworkResetDraftState();
      state.tempHistory = [];
      state.isStreaming = false;
      state.abortCtrl = null;
      state.streamConvId = null;
      state.streamMsgId = null;
      setSendState(false);
      _syncInputBusyUi();
      showWelcome();
      renderSidebar();
      showToast(`${_aiSvgWarn} This request cannot be processed because it violates EmeraldNetwork usage policies.`, "error");
      return;
    }
    _hideTypingIndicator();
    if (!(err.name === "AbortError" && aiFullText)) {
      if (aiFullText) {
        showToast(`${_aiSvgWarn} The connection dropped \u2014 the partial answer was kept.`, "error");
      } else {
        if (!aiDiv) {
          aiDiv = _streamViewing() ? appendAIMessageDOM("", aiMsgId, true) : buildAIBubbleDOM("", aiMsgId, true);
          aiTextEl = aiDiv.querySelector(".message-text");
        }
        aiTextEl.innerHTML = `<span class="md-error">${escapeHtml(aiChatErrorText(err, "generating the response"))}</span>`;
      }
    }
  }
  try {
  _hideTypingIndicator();
  _markSearchingDoneOnce();
  _markThinkingDoneOnce();
  _markCodeExecDoneOnce();
  if (!aiFullText && !aiDiv) {
    aiDiv = _streamViewing() ? appendAIMessageDOM("", aiMsgId, true) : buildAIBubbleDOM("", aiMsgId, true);
    aiTextEl = aiDiv.querySelector(".message-text");
  }
  if (!aiFullText && aiDiv && aiTextEl && !aiTextEl.querySelector(".md-error")) {
    aiTextEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("generating the response"))}</span>`;
  }
  if (aiFullText && !aiDiv) {

    aiDiv = _streamViewing() ? appendAIMessageDOM("", aiMsgId, false) : buildAIBubbleDOM("", aiMsgId, false);
    aiTextEl = aiDiv.querySelector(".message-text");
    aiTextEl.classList.remove("stream-reveal");
  }
  if (aiFullText && aiDiv) {
    let dispText = aiFullText;
    const memM = _extractMemories(aiFullText);
    const memoriesAdded = memM.map((m) => m.text).filter(Boolean);
    memoriesAdded.forEach((t) => addMemory(t));
    dispText = _stripMemoryTags(dispText).replace(/\n{3,}/g, "\n\n").trim();
    const memoryAdded = memoriesAdded.length > 0;
    const imgTags = extractImageTags(dispText);
    const imgPrompt = imgTags.genPrompt;
    const imgEditPrompt = imgTags.editPrompt;
    const imgPromptFinal = imgEditPrompt || imgPrompt;
    dispText = stripImageTags(dispText);
    const _quizResult = _extractQuiz(dispText);
    const quizData = _quizResult.quizData;
    const beforeQuizText = _quizResult.before;
    const afterQuizText = _quizResult.after;
    const _quizParseFailed = _quizResult.parseFailed;
    dispText = _quizResult.before;
    const _appRaw = (quizData || _quizParseFailed) ? { appData: null, parseFailed: false, before: dispText, after: "" } : _extractEmeraldApp(dispText);
    const appData = _appRaw.appData;
    const beforeAppText = _appRaw.before;
    const afterAppText = _appRaw.after;
    const _appParseFailed = _appRaw.parseFailed;
    dispText = beforeAppText;
    let _fEditRes = null;
    if (!(quizData || _quizParseFailed || appData || _appParseFailed)) {
      const _fe = _extractFileEdit(aiFullText);
      if (_fe.edit || _fe.parseFailed) {
        dispText = _fe.before;
        _fEditRes = _fe;
      }
    }
    let _fileEditOutcome = null;
    aiTextEl.classList.remove("stream-reveal");
    const _editTextToShow = (quizData || _quizParseFailed) ? beforeQuizText : dispText;
    const _hasOtherContent = !!(quizData || _quizParseFailed || appData || _appParseFailed || _fEditRes || imgPromptFinal || memoryAdded);
    if (_editTextToShow) {
      aiTextEl.innerHTML = renderMarkdown(_editTextToShow);
    } else if (_hasOtherContent) {
      aiTextEl.innerHTML = "";
      aiTextEl.classList.add("message-text--empty");
    } else {
      aiTextEl.innerHTML = `<span class="md-error">${escapeHtml(aiErrorMessage("generating the response"))}</span>`;
    }
    if (memoryAdded) {
      const badge = document.createElement("div");
      badge.className = "memory-badge";
      const cnt = memoriesAdded.length > 1 ? `Updated ${memoriesAdded.length} memories` : "Updated memory";
      badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg> ${cnt}`;
      aiDiv.querySelector(".message-sender").insertAdjacentElement("afterend", badge);
    }
    if (quizData) {
      const qid = "quiz_" + genId();
      quizData._id = qid;
      window._quizzes = window._quizzes || {};
      window._quizzes[qid] = { data: quizData, answers: {}, submitted: false };
      const cardEl = document.createElement("div");
      cardEl.innerHTML = quizCardHTML(qid, quizData);

      aiTextEl.insertAdjacentElement("afterend", cardEl.firstElementChild);
      if (afterQuizText) {
        const afterEl = document.createElement("div");
        afterEl.className = "message-text md-content";
        afterEl.style.marginTop = "8px";
        afterEl.innerHTML = renderMarkdown(afterQuizText);
        aiTextEl.nextElementSibling.insertAdjacentElement("afterend", afterEl);
      }
    } else if (_quizParseFailed) {
      const errCard = document.createElement("div");
      errCard.innerHTML = quizErrorCardHTML();
      aiTextEl.insertAdjacentElement("afterend", errCard.firstElementChild);
    }
    if (appData) {
      renderEsAppCard(aiTextEl, appData, afterAppText, aiMsgId);
    } else if (_appParseFailed) {
      renderEsAppErrorCard(aiTextEl);
    }
    if (_fEditRes) {
      _fileEditOutcome = await _efApplyEdit(_fEditRes, aiMsgId, newText);
      renderFileEditBadge(aiDiv, _fileEditOutcome);
    }
    const _groundingSources = extractGroundingSources(_groundingMetadata);
    const _allSources = [..._groundingSources, ..._webSources];
    renderCitations(aiDiv, _allSources);
    if (_allSources.length) _stripSourcesFromHTML(aiTextEl);
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(aiMsgId));
    const _suggestions = _extractSuggestions(aiFullText);
    if (aiDiv) {
      aiDiv.dataset.modelId = _usedModelId || "";
      aiDiv.dataset.modelName = _usedModelName || "";
    }
    if (conv) {
      conv.messages.push({
        role: "assistant",
        text: aiFullText,
        id: aiMsgId,
        _editBranchRef: branchRootId,
        modelId: _usedModelId || void 0,
        modelName: _usedModelName || void 0,
        suggestions: _suggestions.length ? _suggestions : void 0,
        hasMemory: !!memoryAdded,
        hasQuiz: !!(quizData || _quizParseFailed),
        quizData: quizData || void 0,
        quizTextBefore: (quizData || _quizParseFailed) ? beforeQuizText : void 0,
        quizTextAfter: (quizData || _quizParseFailed) ? afterQuizText : void 0,
        hasEsApp: !!(appData || _appParseFailed),
        esAppData: appData || void 0,
        esAppTextBefore: (appData || _appParseFailed) ? beforeAppText : void 0,
        esAppTextAfter: (appData || _appParseFailed) ? afterAppText : void 0,
        fileEdit: _fileEditOutcome || void 0,
        imagePrompt: imgPromptFinal || void 0,
        imageMode: imgEditPrompt ? "edit" : (imgPrompt ? "generate" : void 0),
        thinking: _thinkingText || void 0,
        thinkingMs: _thinkingMs || void 0,
        codeExec: (_codeExecData && (_codeExecData.code || _codeExecData.output)) ? { language: _codeExecData.language, code: _codeExecData.code, outcome: _codeExecData.outcome, output: _codeExecData.output } : void 0,
        codeExecMs: _codeExecMs || void 0,
        sources: _allSources.length ? _allSources.map(s => ({ title: s.title || '', uri: s.uri })) : void 0
      });
      conv.updatedAt = Date.now();
      upsertConv(conv);
      updateBranchNavDOM(branchRootId);
    } else {
      state.tempHistory.push({ role: "model", parts: [{ text: aiFullText }] });
    }
    if (imgPromptFinal) {
      runImageTags(aiDiv, aiFullText, state.convId, aiMsgId, { files: originalFiles, userText: newText });
    }
    if (_suggestions.length) insertSuggestionsEl(aiDiv.querySelector(".message-body"), _suggestions);
  } else if (aiDiv && aiTextEl) {

    const errorText = aiTextEl.querySelector(".md-error")?.textContent || "An error occurred.";
    aiDiv.querySelector(".message-body").appendChild(buildMessageActionsEl(aiMsgId));
    if (conv) {
      conv.messages.push({ role: "assistant", text: errorText, id: aiMsgId, _editBranchRef: branchRootId, isError: true });
      conv.updatedAt = Date.now();
      upsertConv(conv);
      updateBranchNavDOM(branchRootId);
    } else {
      state.tempHistory.push({ role: "model", parts: [{ text: errorText }] });
    }
  }
  } catch (postErr) {
    console.warn("Post-stream processing failed (resend):", postErr);
    if (aiDiv && aiTextEl && !aiTextEl.querySelector(".md-error")) {
      aiTextEl.insertAdjacentHTML("beforeend", `<div class="md-error">${escapeHtml(aiErrorMessage("finishing the response"))}</div>`);
    }
  }
  updateLastMsgActions();
  state.isStreaming = false;
  state.abortCtrl = null;
  state.streamConvId = null;
  state.streamMsgId = null;
  setSendState(false);
  _syncInputBusyUi();
  scrollToBottom();
}
function navigateBranch(originalMsgId, dir) {
  if (state.isStreaming) return;
  if (!state.convId) return;
  const conv = getConv(state.convId);

  if (originalMsgId === "__proto__" || originalMsgId === "constructor" || originalMsgId === "prototype") return;
  if (!conv?._editBranches?.[originalMsgId]) return;
  const branchInfo = conv._editBranches[originalMsgId];
  const newIdx = branchInfo.current + dir;
  if (newIdx < 0 || newIdx >= branchInfo.variants.length) return;
  let startIdx = conv.messages.findIndex((m) => m.id === originalMsgId);
  if (startIdx < 0) startIdx = conv.messages.findIndex((m) => m._editBranchRef === originalMsgId);
  if (startIdx < 0) return;
  if (typeof branchInfo.current !== "number") return;
  const curIdx = branchInfo.current;
  if (!Number.isInteger(curIdx) || curIdx < 0 || curIdx >= branchInfo.variants.length) return;
  if (branchInfo.variants[curIdx]) {
    const variant = branchInfo.variants[curIdx];
    safeSetProp(variant, "text", conv.messages[startIdx].text);
    safeSetProp(variant, "tail", conv.messages.slice(startIdx + 1).map((m) => ({ ...m })));
    safeSetProp(variant, "files", (conv.messages[startIdx].files || []).map((f) => ({ ...f })));
  }
  branchInfo.current = newIdx;
  const target = branchInfo.variants[newIdx];
  const newUserMsg = { role: "user", text: target.text, id: genId(), _editBranchRef: originalMsgId, files: (target.files || []).map((f) => ({ ...f })) };
  conv.messages = [
    ...conv.messages.slice(0, startIdx),
    newUserMsg,
    ...(target.tail || []).map((m) => ({ ...m }))
  ];
  conv._editBranches[originalMsgId] = branchInfo;
  upsertConv(conv);
  _branchAnimateSwap(() => _renderConversationMessages(conv), () => document.querySelector(`.message--user[data-branch-ref="${originalMsgId}"]`) || document.querySelector(`.message--user[data-msg-id="${originalMsgId}"]`));
}
function _renderConversationMessages(conv) {
  showMessages();
  $("messagesArea").innerHTML = typingIndicatorHTML();
  conv.messages.forEach((m) => {
    if (m.role === "user" && !m._silent) appendUserMessageDOM(m.text, m.files || [], m.id || null, m._editBranchRef || null);
    else if (m.role === "user" && m._silent) {  }
    else appendStoredAIMessage(m);
  });
  if (conv._editBranches) {
    Object.keys(conv._editBranches).forEach((origId) => updateBranchNavDOM(origId));
  }
  if (conv._regenBranches) {
    Object.keys(conv._regenBranches).forEach((branchId) => updateRegenNavDOM(branchId));
  }
  updateLastMsgActions();
  updateTopbarTitle(conv.title);
  renderSidebar();
  scrollToBottom();
}
function _getBranchMessagesFrom(anchorEl) {
  const area = $("messagesArea");
  if (!area || !anchorEl) return [];
  const msgs = [];
  let el = anchorEl;
  while (el) {
    if (el.classList && el.classList.contains("message")) msgs.push(el);
    el = el.nextElementSibling;
  }
  return msgs;
}
function _branchAnimateSwap(swapFn, findAnchor) {
  if (_chatSwitchAnimating) { swapFn(); return; }
  const anchorEl = typeof findAnchor === "function" ? findAnchor() : null;
  const targets = anchorEl ? _getBranchMessagesFrom(anchorEl) : [];
  if (targets.length === 0) { swapFn(); return; }
  _chatSwitchAnimating = true;
  const TRANSITION = "filter 0.18s cubic-bezier(0.4,0,0.2,1), opacity 0.18s cubic-bezier(0.4,0,0.2,1)";
  targets.forEach((el) => {
    el.style.transition = TRANSITION;
    el.classList.add("branch-switching");
  });
  setTimeout(() => {
    try { swapFn(); } finally {
      const newAnchor = typeof findAnchor === "function" ? findAnchor() : null;
      const newTargets = newAnchor ? _getBranchMessagesFrom(newAnchor) : [];
      newTargets.forEach((el) => {
        el.style.transition = "none";
        el.classList.add("branch-switching");
      });
      void (newTargets[0]?.offsetWidth);
      newTargets.forEach((el) => {
        el.style.transition = TRANSITION;
        el.classList.remove("branch-switching");
      });
      setTimeout(() => {
        targets.forEach((el) => { el.style.transition = ""; });
        newTargets.forEach((el) => { el.style.transition = ""; });
        _chatSwitchAnimating = false;
      }, 200);
    }
  }, 180);
}
function updateBranchNavDOM(originalMsgId) {
  if (!state.convId) return;
  const conv = getConv(state.convId);
  if (!conv?._editBranches?.[originalMsgId]) return;
  const branchInfo = conv._editBranches[originalMsgId];
  if (branchInfo.variants.length < 2) return;
  const branchUserEl = document.querySelector(`.message--user[data-branch-ref="${originalMsgId}"]`) || document.querySelector(`.message--user[data-msg-id="${originalMsgId}"]`);
  const msgEl = branchUserEl;
  if (!msgEl) return;
  document.querySelectorAll(`.branch-nav[data-branch-for="${originalMsgId}"]`).forEach((navEl) => navEl.remove());
  let nav = msgEl.querySelector(`.branch-nav[data-branch-for="${originalMsgId}"]`);
  if (!nav) {
    nav = document.createElement("div");
    nav.className = "branch-nav branch-nav--edit";
    nav.dataset.branchFor = originalMsgId;
    const body = msgEl.querySelector(".message-body");
    if (body) body.appendChild(nav);
  }
  const cur = branchInfo.current + 1;
  const tot = branchInfo.variants.length;
  nav.innerHTML = "";
  const _bPrev = document.createElement("button"); _bPrev.className = "branch-nav-btn";
  if (branchInfo.current === 0) _bPrev.disabled = true;
  _bPrev.addEventListener("click", () => navigateBranch(originalMsgId, -1));
  _bPrev.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>';
  const _bCount = document.createElement("span"); _bCount.className = "branch-nav-count"; _bCount.textContent = cur + " / " + tot;
  const _bNext = document.createElement("button"); _bNext.className = "branch-nav-btn";
  if (branchInfo.current === tot - 1) _bNext.disabled = true;
  _bNext.addEventListener("click", () => navigateBranch(originalMsgId, 1));
  _bNext.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>';
  nav.appendChild(_bPrev); nav.appendChild(_bCount); nav.appendChild(_bNext);
}
function navigateRegenBranch(branchId, dir) {
  if (state.isStreaming || !state.convId) return;
  const conv = getConv(state.convId);
  if (!conv) return;

  if (branchId === "__proto__" || branchId === "constructor" || branchId === "prototype") return;
  const branch = conv?._regenBranches?.[branchId];
  if (!branch) return;
  if (typeof branch.current !== "number") return;
  const newIdx = branch.current + dir;
  if (newIdx < 0 || newIdx >= branch.variants.length) return;
  let msgIdx = conv.messages.findIndex((m) => m._regenBranchRef === branchId);
  if (msgIdx < 0) msgIdx = conv.messages.findIndex((m) => m.id === branchId);
  if (msgIdx < 0) return;

  const curTail = conv.messages.slice(msgIdx + 1).map((m) => ({ ...m }));
  branch.variants[branch.current] = { ...conv.messages[msgIdx], _regenBranchRef: branchId, _regenTail: curTail };

  branch.current = newIdx;
  const target = branch.variants[newIdx];
  const targetTail = (target._regenTail || []).map((m) => ({ ...m }));

  conv.messages = [
    ...conv.messages.slice(0, msgIdx),
    { ...target, id: genId(), _regenBranchRef: branchId },
    ...targetTail
  ];
  conv._regenBranches[branchId] = branch;
  upsertConv(conv);
  _branchAnimateSwap(() => _renderConversationMessages(conv), () => document.querySelector(`[data-ai="1"][data-regen-branch-ref="${branchId}"]`) || document.querySelector(`[data-ai="1"][data-msg-id="${branchId}"]`));
}
function updateRegenNavDOM(branchId) {
  if (!state.convId) return;
  const conv = getConv(state.convId);
  const branch = conv?._regenBranches?.[branchId];
  if (!branch || branch.variants.length < 2) return;
  let msgEl = document.querySelector(`[data-ai="1"][data-regen-branch-ref="${branchId}"]`);
  if (!msgEl) msgEl = document.querySelector(`[data-ai="1"][data-msg-id="${branchId}"]`);
  if (!msgEl) return;
  document.querySelectorAll(`.branch-nav[data-regen-for="${branchId}"]`).forEach((navEl) => navEl.remove());
  let nav = msgEl.querySelector(`.branch-nav[data-regen-for="${branchId}"]`);
  if (!nav) {
    nav = document.createElement("div");
    nav.className = "branch-nav branch-nav--regen";
    nav.dataset.regenFor = branchId;
    const body = msgEl.querySelector(".message-body");
    if (body) body.appendChild(nav);
  }
  const cur = branch.current + 1;
  const tot = branch.variants.length;
  nav.innerHTML = "";
  const _rPrev = document.createElement("button"); _rPrev.className = "branch-nav-btn";
  if (branch.current === 0) _rPrev.disabled = true;
  _rPrev.addEventListener("click", () => navigateRegenBranch(branchId, -1));
  _rPrev.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>';
  const _rCount = document.createElement("span"); _rCount.className = "branch-nav-count"; _rCount.textContent = cur + " / " + tot;
  const _rNext = document.createElement("button"); _rNext.className = "branch-nav-btn";
  if (branch.current === tot - 1) _rNext.disabled = true;
  _rNext.addEventListener("click", () => navigateRegenBranch(branchId, 1));
  _rNext.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>';
  nav.appendChild(_rPrev); nav.appendChild(_rCount); nav.appendChild(_rNext);
}
function detectWebSearchIntent(text) {
  if (!text) return false;
  return /\b(search(?: the)? (?:web|internet|online)|look up|look it up|browse(?: the web| online)?|find out|latest|current(?: events| news| info| price| stock)?|today'?s (?:news|weather)|breaking news|real.?time|stock price|weather|recent|this week|this year|news|updates?|what'?s happening|happened)\b/i.test(text);
}
function extractUrls(text) {
  if (!text) return [];
  const re = /https?:\/\/[^\s<>"']+/g;
  const raw = [...new Set(text.match(re) || [])].map((u) => u.replace(/[.,;!?)]+$/, ""));
  const full = raw.filter((u) => {
    try {
      const host = new URL(u).hostname;
      return host.includes(".") && host.split(".").every((p) => p.length > 0);
    } catch {
      return false;
    }
  });
  const bareRe = /(?:open|visit|go to|check out|navigate to|load|browse|read)\s+([a-zA-Z0-9][-a-zA-Z0-9]*(?:\.[a-zA-Z0-9][-a-zA-Z0-9]*)+(?:\/[^\s]*)?)/gi;
  let m;
  const bare = [];
  while ((m = bareRe.exec(text)) !== null) {
    const candidate = "https://" + m[1].replace(/[.,;!?)]+$/, "");
    try {
      const host = new URL(candidate).hostname;
      if (host.includes(".") && host.split(".").pop().length >= 2) bare.push(candidate);
    } catch {
    }
  }
  return [... new Set([...full, ...bare])];
}
function togglePreviewConsole() {
  const body = document.getElementById("codePreviewBody");
  const iframe = body?.querySelector("iframe");
  if (iframe) iframe.contentWindow.postMessage({ type: "esb-console-toggle" }, "*");
}
async function proxySearch(endpoint, params) {
  if (!SEARCH_PROXY_URL) return null;
  try {
    const url = new URL(endpoint, SEARCH_PROXY_URL + "/");
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8e3);
    const r = await fetch(url.toString(), { signal: ctrl.signal });
    clearTimeout(t);
    if (r.ok) return await r.json();
  } catch (e) {
    console.warn("[proxySearch] " + endpoint + " failed:", e?.message || e);
  }
  return null;
}
async function performAdvancedSearch(text) {
  const sources = [];
  let contextText = "";
  const platforms = [
    { regex: /\b(on\s+yt\b|on\s+youtube\b|youtube\b|yt\b)\b/i, endpoint: "/api/youtube", label: "YouTube" },
    { regex: /\b(on\s+github\b|on\s+gh\b|github\b|gh\b)\b/i, endpoint: "/api/github", label: "GitHub" },
    { regex: /\b(on\s+reddit\b|reddit\b)\b/i, endpoint: "/api/reddit", label: "Reddit" },
    { regex: /\b(on\s+quora\b|quora\b)\b/i, site: "quora.com", label: "Quora" },
    { regex: /\b(on\s+stack\s*overflow\b|on\s+so\b|stack\s*overflow\b)\b/i, site: "stackoverflow.com", label: "Stack Overflow" },
    { regex: /\b(on\s+twitter\b|on\s+x\b|twitter\b|\bx\.com\b)\b/i, site: "twitter.com OR x.com", label: "Twitter/X" },
    { regex: /\b(on\s+medium\b|medium\b)\b/i, site: "medium.com", label: "Medium" },
    { regex: /\b(on\s+dev\.?to\b|devto\b)\b/i, site: "dev.to", label: "Dev.to" },
    { regex: /\b(on\s+hacker\s*news\b|hn\b|news\.ycombinator\.com)\b/i, site: "news.ycombinator.com", label: "Hacker News" },
    { regex: /\b(on\s+wikipedia\b|wikipedia\b|wiki\b)\b/i, endpoint: "/api/wikipedia", label: "Wikipedia" },
    { regex: /\b(on\s+linkedin\b|linkedin\b)\b/i, site: "linkedin.com", label: "LinkedIn" },
    { regex: /\b(on\s+instagram\b|instagram\b|insta\b)\b/i, site: "instagram.com", label: "Instagram" },
    { regex: /\b(on\s+facebook\b|facebook\b|fb\b)\b/i, site: "facebook.com", label: "Facebook" },
    { regex: /\b(on\s+tiktok\b|tiktok\b)\b/i, site: "tiktok.com", label: "TikTok" }
  ];
  let platformMatch = null;
  for (const p of platforms) {
    if (p.regex.test(text)) {
      platformMatch = p;
      break;
    }
  }
  const deepIntent = /\b(read|about|open|tell me about|look at|deep|detailed|full info|full information)\b/i.test(text);
  let subject = text.replace(/\b(what'?s the latest on|tell me about|find out about|info about|information about|look up|look it up|search for|look for|can you|could you|would you)\b/gi, " ").replace(/\b(search|find|read|about|open|check|the|a|an|its|his|her|their|and|then|page|info|information|me|please|thanks|thank you|thx)\b/gi, " ").replace(/\b(on\s+yt\b|on\s+youtube\b|youtube\b|yt\b|on\s+github\b|on\s+gh\b|github\b|gh\b|on\s+reddit\b|reddit\b|on\s+quora\b|quora\b|on\s+stack\s*overflow\b|on\s+so\b|stack\s*overflow\b|on\s+twitter\b|on\s+x\b|twitter\b|on\s+medium\b|medium\b|on\s+dev\.?to\b|devto\b|on\s+hacker\s*news\b|hn\b|on\s+wikipedia\b|wikipedia\b|wiki\b|on\s+linkedin\b|linkedin\b|on\s+instagram\b|instagram\b|insta\b|on\s+facebook\b|facebook\b|fb\b|on\s+tiktok\b|tiktok\b)\b/gi, " ").replace(/[?!.]+$/g, " ").replace(/\s+/g, " ").trim();
  if (!subject) {
    subject = text.replace(/^\s*(search|find|look\s+(?:up|for))\s+/i, "").trim() || text;
  }
  if (platformMatch) {
    if (platformMatch.endpoint) {
      const data = await proxySearch(platformMatch.endpoint, { q: subject });
      if (data?.results?.length) {
        contextText = `${platformMatch.label} search results for "${subject}":

`;
        data.results.slice(0, 8).forEach((res, i) => {
          contextText += `${i + 1}. ${res.title}
   ${res.url}
   ${res.snippet || ""}
`;
          sources.push({ title: res.title, uri: res.url });
        });
        if (platformMatch.label === "YouTube" && deepIntent && data.results[0]?.channelUrl) {
          const aboutUrl = data.results[0].channelUrl + "/about";
          const aboutData = await proxySearch("/api/read", { url: aboutUrl });
          if (aboutData?.content) {
            contextText += `
Channel about page (${data.results[0].channel}):
${aboutData.content.slice(0, 3e3)}
`;
          }
        }
      }
    } else if (platformMatch.site) {
      const data = await proxySearch("/api/sitesearch", { q: subject, site: platformMatch.site });
      if (data?.results?.length) {
        contextText = `${platformMatch.label} search results for "${subject}":

`;
        data.results.slice(0, 8).forEach((res, i) => {
          contextText += `${i + 1}. ${res.title}
   ${res.url}
   ${res.snippet || ""}
`;
          sources.push({ title: res.title, uri: res.url });
        });
      }
    }
  }
  if (!contextText) {
    const endpoint = deepIntent ? "/api/deepsearch" : "/api/search";
    const searchData = await proxySearch(endpoint, { q: subject });
    if (searchData?.results?.length) {
      contextText = `Web search results for "${subject}":

`;
      searchData.results.slice(0, 8).forEach((res) => {
        contextText += `From [${res.title}](${res.url}): ${res.snippet || ""}

`;
        sources.push({ title: res.title, uri: res.url });
      });
      if (searchData.deepResults?.length) {
        contextText += "\nDetailed page content:\n\n";
        searchData.deepResults.forEach((dp) => {
          contextText += `From ${dp.url}:
${dp.content.slice(0, 3e3)}

`;
        });
      }
    }
  }
  if (!contextText) {
    if (platformMatch) {
      const generalData = await proxySearch("/api/search", { q: subject });
      if (generalData?.results?.length) {
        contextText = `Web search results for "${subject}":

`;
        generalData.results.slice(0, 8).forEach((res) => {
          contextText += `From [${res.title}](${res.url}): ${(res.snippet || "").slice(0, 300)}

`;
          sources.push({ title: res.title, uri: res.url });
        });
      }
    }
  }
  if (!contextText) {
    const deepData = await proxySearch("/api/deepsearch", { q: subject });
    if (deepData?.results?.length) {
      contextText = `Web search results for "${subject}":

`;
      deepData.results.slice(0, 8).forEach((res) => {
        contextText += `From [${res.title}](${res.url}): ${(res.snippet || "").slice(0, 300)}

`;
        sources.push({ title: res.title, uri: res.url });
      });
      if (deepData.deepResults?.length) {
        contextText += "\nDetailed page content:\n\n";
        deepData.deepResults.forEach((dp) => {
          contextText += `From ${dp.url}:
${(dp.content || "").slice(0, 3e3)}

`;
        });
      }
    }
  }
  return { contextText, sources };
}

function _stripSourcesFromHTML(textEl) {
  if (!textEl) return;

  const strongs = textEl.querySelectorAll("strong, b");
  for (let i = strongs.length - 1; i >= 0; i--) {
    const txt = strongs[i].textContent.trim().replace(/[\s:：]/g, "").toLowerCase();
    if (txt === "sources" || txt === "source" || txt === "references" || txt === "reference") {

      let node = strongs[i];

      const parent = node.closest("h1,h2,h3,h4,h5,h6,p,li");
      const removeStart = parent || node;

      while (removeStart.nextSibling) removeStart.nextSibling.remove();
      removeStart.remove();
      return;
    }
  }

  const lists = textEl.querySelectorAll("ol, ul");
  for (let i = lists.length - 1; i >= 0; i--) {
    const prev = lists[i].previousElementSibling;
    if (prev && (prev.closest("strong,b") || prev.tagName.match(/^H[1-6]$/))) {
      const prevTxt = prev.textContent.trim().replace(/[\s:：]/g, "").toLowerCase();
      if (prevTxt === "sources" || prevTxt === "references") {
        prev.remove();
        lists[i].remove();
        return;
      }
    }
  }

  for (let i = strongs.length - 1; i >= 0; i--) {
    const txt = strongs[i].textContent.trim().replace(/[\s:：]/g, "").toLowerCase();
    if (txt !== "from") continue;
    const parent = strongs[i].closest("h1,h2,h3,h4,h5,h6,p,li");
    const node = parent || strongs[i];
    if (!node.nextSibling) {
      node.remove();
      return;
    }
    const hasLink = (() => {
      let n = node.nextSibling;
      let acc = "";
      while (n) {
        if (n.nodeType === Node.TEXT_NODE) acc += n.textContent;
        else if (n.nodeType === Node.ELEMENT_NODE) {
          if (n.querySelector?.("a[href^='http']")) return true;
          acc += n.textContent;
        }
        n = n.nextSibling;
      }
      return /https?:\/\/|\[[^\]]*\]\([^)\s]+\)/.test(acc);
    })();
    if (hasLink) {
      let n = node;
      while (n.nextSibling) n.nextSibling.remove();
      n.remove();
      return;
    }
  }
}

function renderCitations(aiDiv, sources) {

  if (!sources) sources = [];
  const body = aiDiv?.querySelector(".message-body");
  if (!body) return;

  const mdContent = body.querySelector(".md-content") || body;
  if (mdContent) {

    const walker = document.createTreeWalker(mdContent, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;

      let p = n.parentElement;
      let skip = false;
      while (p && p !== mdContent) {
        if (p.tagName === 'CODE' || p.tagName === 'PRE') { skip = true; break; }
        p = p.parentElement;
      }
      if (!skip) textNodes.push(n);
    }

    for (const node of textNodes) {

      let expanded = node.nodeValue.replace(/\[(\d{1,2})\s*,\s*(\d{1,2})\]/g, '[$1][$2]');
      expanded = expanded.replace(/\[(\d{1,2})\s*-\s*(\d{1,2})\]/g, (_, start, end) => {
        let out = '';
        for (let n = parseInt(start); n <= Math.min(parseInt(end), 99); n++) out += `[${n}]`;
        return out;
      });

      const replaced = expanded.replace(/\[(\d{1,2})\]/g, (match, numStr) => {
        const idx = parseInt(numStr, 10) - 1;
        if (idx >= 0 && idx < sources.length && sources[idx]?.uri) {
          return `\x01CITE${idx}\x01`;
        }
        return `\x01ORPHAN${numStr}\x01`;
      });
      if (replaced !== node.nodeValue) {

        const parts = replaced.split(/\x01(?:CITE|ORPHAN)(\d+)\x01/);
        const types = [];

        const markerRe = /\x01(CITE|ORPHAN)(\d+)\x01/g;
        let m;
        while ((m = markerRe.exec(replaced)) !== null) types.push({ type: m[1], idx: parseInt(m[2], 10), pos: m.index });
        const frag = document.createDocumentFragment();
        for (let i = 0; i < parts.length; i++) {
          if (i % 2 === 0) {

            if (parts[i]) frag.appendChild(document.createTextNode(parts[i]));
          } else {

            const markerIdx = Math.floor(i / 2);
            const marker = markerIdx < types.length ? types[markerIdx] : null;
            if (marker && marker.type === "CITE") {

              const src = sources[marker.idx];
              if (src?.uri) {
                const citeLink = document.createElement("a");
                citeLink.className = "esb-inline-cite";
                citeLink.href = src.uri ? _safeHref(src.uri) : '#';
                citeLink.target = "_blank";
                citeLink.rel = "noopener noreferrer";
                citeLink.textContent = String(marker.idx + 1);
                frag.appendChild(citeLink);
              }
            } else {

              const badge = document.createElement("span");
              badge.className = "esb-inline-cite esb-cite-orphan";
              badge.textContent = String(parseInt(parts[i], 10));
              frag.appendChild(badge);
            }
          }
        }
        node.parentNode.replaceChild(frag, node);
      }
    }
  }

  const wrap = document.createElement("div");
  wrap.className = "esb-citations";
  const seen =  new Set();

  const _JUNK_HOST_RE = /(^|\.)bing\.com$|(^|\.)duckduckgo\.com$|(^|\.)(unknownlink|makingcouldthisbeup)(\.|$)/i;
  const _JUNK_TITLE_RE = /https?:\/\/(?!\/)|unknownlink/i;
  sources.forEach((s) => {
    if (!s?.uri || seen.has(s.uri)) return;
    const href = _safeHref(s.uri);
    if (href === "#") return;
    seen.add(s.uri);
    const a = document.createElement("a");
    a.className = "esb-citation-chip";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    let host = "";
    try {
      host = new URL(s.uri).hostname.replace(/^www\./, "");
    } catch {}
    if (!host || _JUNK_HOST_RE.test(host)) return;

    let displayTitle = s.title || "";
    if (displayTitle && displayTitle.includes("://")) {

      displayTitle = "";
    }
    if (displayTitle && _JUNK_TITLE_RE.test(displayTitle)) {

      displayTitle = "";
    }

    if (displayTitle && host && (displayTitle === host || displayTitle === "www." + host)) {
      displayTitle = "";
    }

    if (displayTitle.length > 60) displayTitle = displayTitle.slice(0, 57) + "...";
    let chipText = host || "Source";
    if (displayTitle && displayTitle !== host) {
      chipText = host + " \u203A " + displayTitle;
    }

    a.title = (displayTitle || host) + "\n" + s.uri;
    a.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>${escapeHtml(chipText)}`;
    wrap.appendChild(a);
  });
  if (wrap.children.length) body.insertAdjacentElement("beforeend", wrap);
}
function detectAspectRatio(prompt) {
  const p = (prompt || "").toLowerCase();
  const explicit = p.match(/\b(21:9|16:9|9:16|4:5|5:4|4:3|3:4|3:2|2:3|1:1)\b/);
  if (explicit) return explicit[1];
  if (/\b(wide|landscape|panoramic|cinematic|banner|desktop wallpaper|youtube thumbnail|cover photo|header image|ultrawide)\b/.test(p)) return "16:9";
  if (/\b(tall|portrait|vertical|phone|mobile screen|story|instagram story|tiktok|reel|shorts)\b/.test(p)) return "9:16";
  if (/\b(square|profile|avatar|icon|album cover|logo|sticker)\b/.test(p)) return "1:1";
  if (/\b(a4|letter|document|page|poster vertical)\b/.test(p)) return "3:4";
  if (/\b(presentation slide|slide deck|16x10)\b/.test(p)) return "16:9";
  return "1:1";
}

const IMG_EDIT_MAX_DIM = 512;
const IMG_EDIT_MAX_SOURCES = 4;
const IMG_EDIT_LONG_SIDE = 1024;
const IMG_DIM_MULTIPLE = 16;
const IMG_DIM_MIN = 256;
const IMG_DIM_MAX = 1920;

function _snapImgDim(n) {
  const v = Math.round(Number(n) / IMG_DIM_MULTIPLE) * IMG_DIM_MULTIPLE;
  if (!Number.isFinite(v)) return IMG_DIM_MIN;
  return Math.min(IMG_DIM_MAX, Math.max(IMG_DIM_MIN, v));
}

function dimsForEditSource(w, h) {
  const sw = Number(w);
  const sh = Number(h);
  if (!Number.isFinite(sw) || !Number.isFinite(sh) || sw <= 0 || sh <= 0) return null;
  let outW;
  let outH;
  if (sw >= sh) {
    outW = IMG_EDIT_LONG_SIDE;
    outH = Math.round((IMG_EDIT_LONG_SIDE * sh) / sw);
  } else {
    outH = IMG_EDIT_LONG_SIDE;
    outW = Math.round((IMG_EDIT_LONG_SIDE * sw) / sh);
  }
  return { width: _snapImgDim(outW), height: _snapImgDim(outH) };
}

const ASPECT_RATIO_DIMS = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1024, height: 576 },
  "9:16": { width: 576, height: 1024 },
  "4:3": { width: 1024, height: 768 },
  "3:4": { width: 768, height: 1024 },
  "3:2": { width: 1024, height: 688 },
  "2:3": { width: 688, height: 1024 },
  "4:5": { width: 816, height: 1024 },
  "5:4": { width: 1024, height: 816 },
  "21:9": { width: 1024, height: 448 },
};

function dimsForAspectRatioKey(key) {
  return ASPECT_RATIO_DIMS[key] || ASPECT_RATIO_DIMS["1:1"];
}

function _loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("decode failed"));
    im.src = src;
  });
}

async function fitImageForEditing(src, maxDim) {
  const cap = maxDim || IMG_EDIT_MAX_DIM;
  let im;
  try {
    im = await _loadImageEl(src);
  } catch (e) {
    return null;
  }
  const w = im.naturalWidth || im.width || 0;
  const h = im.naturalHeight || im.height || 0;
  if (!w || !h) return null;
  if (w <= cap && h <= cap) return { dataUrl: src, width: w, height: h, resized: false };
  const scale = Math.min(cap / w, cap / h);
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(im, 0, 0, tw, th);
  let out;
  try {
    out = /^data:image\/jpe?g/i.test(src) ? canvas.toDataURL("image/jpeg", 0.92) : canvas.toDataURL("image/png");
  } catch (e) {
    return null;
  }
  if (!out || out.length < 32) return null;
  return { dataUrl: out, width: tw, height: th, resized: true };
}

function imageDataUrlsFromFiles(files) {
  const out = [];
  for (const f of files || []) {
    if (f && typeof f.data === "string" && /^data:image\//i.test(f.data)) out.push(f.data);
  }
  return out;
}

function latestImageDataInConv(convId, excludeMsgId) {
  if (!convId) return null;
  const conv = getConv(convId);
  if (!conv || !Array.isArray(conv.messages)) return null;
  for (let i = conv.messages.length - 1; i >= 0; i--) {
    const m = conv.messages[i];
    if (!m || (excludeMsgId && m.id === excludeMsgId)) continue;
    if (typeof m.imageData === "string" && /^data:image\//i.test(m.imageData)) return m.imageData;
    const fromFiles = imageDataUrlsFromFiles(m.files);
    if (fromFiles.length) return fromFiles[fromFiles.length - 1];
  }
  return null;
}

const IMG_REF_RE = /\b(this|that|the|these|those|attached|uploaded|my|it)\s+(image|images|picture|pictures|photo|photos|pic|pics|art|screenshot|logo|drawing|render)\b|\b(image|picture|photo|pic|screenshot)\s+(above|attached|uploaded|i\s+(sent|uploaded|shared|attached)|you\s+can\s+see|we\s+can\s+see)\b/i;
const IMG_EDIT_VERB_RE = /\b(edit|editing|edits|modify|modifying|change|changing|adjust|adjusting|remove|removing|delete|deleting|erase|erasing|replace|replacing|retouch|retouching|restyle|restyling|recolor|recolour|transform|transforming|convert|converting|enhance|enhancing|improve|improving|upscale|downscale|sharpen|blur|crop|extend|lighten|darker|brighter|brighten|darken|clean\s+(\w+\s+)?up|fix\s+the|repaint|re-?paint|paint\s+over|stylize|stylise)\b/i;

const IMG_WEAK_EDIT_RE = /\b(add|adding|put|insert|place|apply|give)\b|\b(turn|turns|turning|convert)\b[\s\S]{0,24}?\b(into|to|as|in)\b|\b(this|that|it)\s+(into|to|as)\b/i;
function looksLikeImageEditRequest(text) {
  const t = String(text || "");
  if (!t.trim()) return false;
  return IMG_REF_RE.test(t) || IMG_EDIT_VERB_RE.test(t) || IMG_WEAK_EDIT_RE.test(t);
}

function resolveImageEditSources(opts) {
  const o = opts || {};
  const picked = [];
  const push = (u) => {
    if (typeof u === "string" && /^data:image\//i.test(u) && !picked.includes(u) && picked.length < IMG_EDIT_MAX_SOURCES) picked.push(u);
  };
  imageDataUrlsFromFiles(o.files).forEach(push);
  if (!picked.length) push(latestImageDataInConv(o.convId, o.msgId));
  return { sources: picked };
}

function extractImageTags(text) {
  const t = String(text || "");
  const gen = t.match(/\[GENERATE_IMAGE:\s*([^\]]+)\]/);
  const edit = t.match(/\[EDIT_IMAGE:\s*([^\]]+)\]/);
  return {
    genPrompt: gen ? gen[1].trim() : null,
    editPrompt: edit ? edit[1].trim() : null,
  };
}

function stripImageTags(text) {
  return String(text || "")
    .replace(/\[GENERATE_IMAGE:[^\]]*\]?/g, "")
    .replace(/\[EDIT_IMAGE:[^\]]*\]?/g, "")
    .trim();
}

function runImageTags(aiDiv, rawText, convId, msgId, opts) {
  const o = opts || {};
  const { genPrompt, editPrompt } = extractImageTags(rawText);
  if (!genPrompt && !editPrompt) return false;

  if (editPrompt) {
    return processImageGenTag(aiDiv, editPrompt, convId, msgId, {
      isEdit: true,
      files: o.files,
      userText: o.userText,
    });
  }

  const shouldBeEdit = imageDataUrlsFromFiles(o.files).length > 0 || looksLikeImageEditRequest(o.userText);
  if (shouldBeEdit) {
    const resolved = resolveImageEditSources(Object.assign({}, o, { convId, msgId }));
    if (resolved.sources.length) {
      return processImageGenTag(aiDiv, genPrompt, convId, msgId, {
        isEdit: true,
        files: o.files,
        userText: o.userText,
        sources: resolved.sources,
      });
    }
  }
  return processImageGenTag(aiDiv, genPrompt, convId, msgId, { isEdit: false, userText: o.userText });
}

function _imgGenErrorInto(body, message) {
  const textEl = body?.querySelector(".message-text");
  if (!textEl) return;
  textEl.classList.remove("message-text--empty");
  const existing = (textEl.innerHTML || "").trim();
  textEl.innerHTML = existing
    ? `${existing}<br><span class="md-error">${escapeHtml(message)}</span>`
    : `<span class="md-error">${escapeHtml(message)}</span>`;
}

function buildImageResultEl({ dataUrl, displaySrc, alt, downloadName }) {
  const wrapper = document.createElement("div");
  wrapper.className = "img-gen-result";

  const img = document.createElement("img");
  img.src = displaySrc || dataUrl;
  img.alt = alt || "";
  img.className = "img-gen-image";
  wrapper.appendChild(img);

  const dlLink = document.createElement("a");
  dlLink.className = "img-gen-download";
  dlLink.href = dataUrl;
  dlLink.download = downloadName;
  dlLink.title = "Download image";
  dlLink.setAttribute("aria-label", "Download image");
  dlLink.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
  dlLink.addEventListener("click", (e) => e.stopPropagation());
  wrapper.appendChild(dlLink);

  return wrapper;
}

async function processImageGenTag(aiDiv, prompt, convId, msgId, opts) {
  const o = opts || {};
  const body = aiDiv?.querySelector(".message-body");
  if (!body) return;
  const isEdit = !!o.isEdit;
  const loadEl = document.createElement("div");
  loadEl.className = "img-gen-loading";
  loadEl.innerHTML = isEdit
    ? `
    <div class="img-gen-loading-inner">
      <span class="img-gen-spinner"></span>
      <div class="img-gen-loading-text">
        <span class="img-gen-loading-title">Editing image</span>
        <span class="img-gen-loading-sub">Applying your changes to the image\u2026</span>
      </div>
    </div>`
    : `
    <div class="img-gen-loading-inner">
      <span class="img-gen-spinner"></span>
      <div class="img-gen-loading-text">
        <span class="img-gen-loading-title">Generating image</span>
        <span class="img-gen-loading-sub">This may take a few seconds\u2026</span>
      </div>
    </div>`;
  insertBeforeMessageActions(body, loadEl);
  scrollToBottom();

  if (isEdit) {
    const resolved = Array.isArray(o.sources) && o.sources.length
      ? { sources: o.sources }
      : resolveImageEditSources({ files: o.files, convId, msgId });
    if (!resolved.sources.length) {
      loadEl.remove();
      _imgGenErrorInto(body, "I need an image to edit \u2014 attach the picture you want changed and describe the edits.");
      scrollToBottom();
      return;
    }
    const prepared = [];
    for (const src of resolved.sources.slice(0, IMG_EDIT_MAX_SOURCES)) {
      const fit = await fitImageForEditing(src, IMG_EDIT_MAX_DIM);
      if (fit) prepared.push(fit);
    }
    if (!prepared.length) {
      loadEl.remove();
      _imgGenErrorInto(body, "That image could not be read for editing. Try attaching it again.");
      scrollToBottom();
      return;
    }
    const outDims = dimsForEditSource(prepared[0].width, prepared[0].height);
    await _runImageRequest({
      reqBody: {
        prompt,
        images: prepared.map((p) => p.dataUrl),
        output_format: "png",
        width: outDims ? outDims.width : IMG_EDIT_LONG_SIDE,
        height: outDims ? outDims.height : IMG_EDIT_LONG_SIDE,
      },
      prompt,
      aiDiv,
      body,
      loadEl,
      convId,
      msgId,
      isEdit: true,
    });
    return;
  }

  await _runImageRequest({
    reqBody: {
      prompt,
      aspect_ratio: detectAspectRatio(prompt),
      output_format: "png",
    },
    prompt,
    aiDiv,
    body,
    loadEl,
    convId,
    msgId,
    isEdit: false,
  });
}

function _imageWorkerErrorText(err, isEdit, detail) {
  const status = err && err._httpStatus;
  if (status === 413) return "That image is too large to edit. Please use one no bigger than 512\u00D7512.";
  if (status === 400 && /\breference image\b/i.test(detail || "")) {
    return "That image could not be read for editing. Please re-attach it as a PNG, JPEG, WebP or GIF.";
  }
  return aiChatErrorText(err, isEdit ? "editing the image" : "generating the image");
}

async function _runImageRequest({ reqBody, prompt, aiDiv, body, loadEl, convId, msgId, isEdit }) {
  try {
    const res = await fetch(IMAGE_WORKER_URL + "/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(reqBody)
    });
    loadEl.remove();
    if (!res.ok) {
      const _imgErr = new Error(`HTTP ${res.status}`);
      _imgErr._httpStatus = res.status;
      const detail = await res.text().catch(() => "");
      _imgGenErrorInto(body, _imageWorkerErrorText(_imgErr, isEdit, detail));
      scrollToBottom();
      return;
    }
    const imageModelId = res.headers.get("X-Model-Used") || "";
    const imageModelName = imageModelId ? imageModelId.split("/").pop() : "";

    const modeUsed = (res.headers.get("X-Mode-Used") || "").toLowerCase();
    const wasEdit = isEdit || modeUsed === "i2i";
    if (imageModelId) {
      aiDiv.dataset.imageModelId = imageModelId;
      aiDiv.dataset.imageModelName = imageModelName;
    }
    const blob = await res.blob();
    const dataUrl = await blobToDataURL(blob);

    _esRegisterGeneratedImage(dataUrl, prompt, wasEdit ? "edit" : "generate");
    const ct = blob.type || "";
    const ext = ct.includes("jpeg") || ct.includes("jpg") ? "jpg" : ct.includes("png") ? "png" : "png";
    const wrapper = buildImageResultEl({
      dataUrl,
      alt: escapeHtmlAttr(prompt.slice(0, 80)),
      downloadName: "emeraldbot-image." + ext,
    });
    insertBeforeMessageActions(body, wrapper);
    if (convId && msgId) {
      const convArr = loadConvs();
      const convObj = convArr.find((c) => c.id === convId);
      if (convObj) {
        const savedMsg = convObj.messages.find((m) => m.id === msgId);
        if (savedMsg) {
          savedMsg.imageData = dataUrl;
          savedMsg.imagePrompt = prompt;
          savedMsg.imageMode = wasEdit ? "edit" : "generate";
          if (imageModelId) {
            savedMsg.imageModelId = imageModelId;
            savedMsg.imageModelName = imageModelName;
          }
          upsertConv(convObj);
        }
      }
    }
  } catch (e) {
    if (loadEl.parentNode) loadEl.remove();
    _imgGenErrorInto(body, aiChatErrorText(e, isEdit ? "editing the image" : "generating the image"));
  }
  scrollToBottom();
}

function processWebImageTags(aiDiv, displayText) {
  const body = aiDiv?.querySelector(".message-body");
  if (!body) return displayText;
  const imgMatches = [...displayText.matchAll(/\[IMAGE:\s*([^\]]+)\]/gi)];
  if (!imgMatches.length) return displayText;
  let cleanText = displayText.replace(/\[IMAGE:\s*[^\]]+\]/gi, "").replace(/\n{3,}/g, "\n\n").trim();
  const container = document.createElement("div");
  container.className = "web-image-gallery";
  for (const match of imgMatches) {
    const url = match[1].trim();
    if (!url) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "web-image-result";
    const img = document.createElement("img");
    img.className = "web-image";
    img.src = /^(https?:|blob:|data:image\/)/i.test(url) ? url : '';
    img.alt = "Image";
    img.loading = "lazy";
    wrapper.dataset.webImg = "1";
    wrapper.appendChild(img);
    container.appendChild(wrapper);
  }
  insertBeforeMessageActions(body, container);
  return cleanText;
}

async function processImageSearchTags(aiDiv, convId, msgId) {
  const searchingEls = aiDiv?.querySelectorAll(".web-image-searching");
  if (!searchingEls || !searchingEls.length) return;

  const results = await Promise.allSettled(Array.from(searchingEls).map(async (el) => {
    const query = el.dataset.imgSearch;
    if (!query) return { el, img: null };
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(IMAGE_SEARCH_URL + "?q=" + encodeURIComponent(query) + "&count=1", { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) return { el, img: null };
      const data = await res.json();
      if (!data.images || !data.images.length) return { el, img: null };
      return { el, img: data.images[0], query };
    } catch {
      return { el, img: null };
    }
  }));

  const good = results.filter(r => r.status === 'fulfilled' && r.value?.img).map(r => r.value);
  const bad = results.filter(r => r.status === 'fulfilled' && !r.value?.img).map(r => r.value?.el).filter(Boolean);

  for (const el of bad) {
    el.classList.remove("web-image-searching");
    el.classList.add("web-image-failed");
  }
  if (!good.length) return;

  for (const { el, img, query } of good) {
    el.classList.remove("web-image-searching");
    el.classList.add("web-image-loaded");
    el.dataset.webImg = "1";
    el.innerHTML = '<img class="web-image" src="' + escapeHtmlAttr(img.url) + '" alt="' + escapeHtmlAttr(img.alt || query) + '" loading="lazy">';
  }
  scrollToBottom();

  if (convId && msgId) {
    try {
      const convArr = loadConvs();
      const convObj = convArr.find((c) => c.id === convId);
if (convObj) {
        const savedMsg = convObj.messages.find((m) => m.id === msgId);
        if (savedMsg) {
            const cacheMap = {};
            for (const { img, query } of good) {
                const safeKey = String(query).replace(/^(__proto__|constructor|prototype)$/, '_$1');
                cacheMap[safeKey] = { url: img.url, alt: img.alt || query };
            }
            if (!savedMsg.imageSearchCache) savedMsg.imageSearchCache = {};
            Object.assign(savedMsg.imageSearchCache, cacheMap);
            upsertConv(convObj);
        }
    }
    } catch (e) {
      console.warn("[ImageSearch] Failed to cache results:", e);
    }
  }
}

function _openImagePreviewPanel(src, name) {
  if (typeof closeCodePreviewPanel === "function") closeCodePreviewPanel();
  if (typeof closeQuizPanel === "function") closeQuizPanel();
  const panel = document.getElementById("filePreviewPanel");
  const body = document.getElementById("fpPanelBody");
  const title = document.getElementById("fpPanelTitle");
  if (!panel || !body) { window.open(src, "_blank"); return; }
  if (title) title.textContent = name || "Image Preview";
  _recordPanelState({ type: "webimg", src, name: name || "Image Preview" });
  if (typeof _fpZoom !== "undefined") { _fpZoom = 1; }
  if (typeof _fpUpdateZoomLabel === "function") _fpUpdateZoomLabel();
  if (typeof _fpCurrentFid !== "undefined") { _fpCurrentFid = null; }

  body.innerHTML = '<div class="fp-img-wrap"><img src="' + escapeHtmlAttr(src) + '" alt="' + escapeHtmlAttr(name || "Image") + '" id="fpImgEl" style="transform-origin:top center; max-width:100%; border-radius:8px;"></div>';
  panel.classList.add("open");
  if (typeof _fpApplyZoom === "function") _fpApplyZoom();
}

document.addEventListener("load", function(e) {
  if (e.target && e.target.classList && e.target.classList.contains("web-image")) {
    const parent = e.target.parentNode;
    if (parent) parent.classList.add("web-image-loaded");
  }
}, true);
document.addEventListener("error", function(e) {
  if (e.target && e.target.classList && e.target.classList.contains("web-image")) {
    const parent = e.target.parentNode;
    if (parent) {
      parent.classList.remove("web-image-loaded");
      parent.classList.add("web-image-failed");
    }
  }
}, true);

document.addEventListener("click", function(e) {

  const failedResult = e.target.closest(".web-image-result.web-image-failed");
  if (failedResult) {
    e.preventDefault();
    const img = failedResult.querySelector(".web-image");
    if (img && img.src) {

      failedResult.classList.remove("web-image-failed");
      failedResult.classList.add("web-image-loaded");
      const retrySrc = img.src;
      img.src = "";
      img.src = retrySrc;
    } else if (failedResult.dataset.imgSearch) {

      const query = failedResult.dataset.imgSearch;
      failedResult.classList.remove("web-image-failed");
      failedResult.classList.add("web-image-searching");
      failedResult.innerHTML = '<div class="web-image-search-spinner"></div><span class="web-image-search-text">Searching for "' + escapeHtmlAttr(query) + '"...</span>';
      const msgDiv = failedResult.closest(".message");
      const retryMsgId = msgDiv?.dataset?.msgId;
      processImageSearchTags(msgDiv, state.convId, retryMsgId);
    }
    return;
  }

  const webResult = e.target.closest(".web-image-result");
  if (webResult) {
    const img = webResult.querySelector(".web-image");
    if (img && img.src) {
      e.preventDefault();
      _openImagePreviewPanel(img.src, "Web Image");
      return;
    }
  }

  const genImg = e.target.closest(".img-gen-image");
  if (genImg && genImg.src) {
    e.preventDefault();
    _openImagePreviewPanel(genImg.src, "Generated Image");
  }

  const genResult = e.target.closest(".img-gen-result");
  if (genResult) {
    const img = genResult.querySelector(".img-gen-image");
    if (img && img.src) {
      e.preventDefault();
      _openImagePreviewPanel(img.src, "Generated Image");
    }
  }
});

try {
  if (typeof _cryptoInt !== "undefined" && typeof window._cryptoInt === "undefined") window._cryptoInt = _cryptoInt;
  if (typeof _docxEl !== "undefined" && typeof window._docxEl === "undefined") window._docxEl = _docxEl;
  if (typeof _docxRun !== "undefined" && typeof window._docxRun === "undefined") window._docxRun = _docxRun;
  if (typeof _docxRuns !== "undefined" && typeof window._docxRuns === "undefined") window._docxRuns = _docxRuns;
  if (typeof _escapeAttr !== "undefined" && typeof window._escapeAttr === "undefined") window._escapeAttr = _escapeAttr;
  if (typeof _fpApplyZoom !== "undefined" && typeof window._fpApplyZoom === "undefined") window._fpApplyZoom = _fpApplyZoom;
  if (typeof _fpUpdateZoomLabel !== "undefined" && typeof window._fpUpdateZoomLabel === "undefined") window._fpUpdateZoomLabel = _fpUpdateZoomLabel;
  if (typeof _fpZoomIn !== "undefined" && typeof window._fpZoomIn === "undefined") window._fpZoomIn = _fpZoomIn;
  if (typeof _fpZoomOut !== "undefined" && typeof window._fpZoomOut === "undefined") window._fpZoomOut = _fpZoomOut;
  if (typeof _obAvatarUpload !== "undefined" && typeof window._obAvatarUpload === "undefined") window._obAvatarUpload = _obAvatarUpload;
  if (typeof _obBack !== "undefined" && typeof window._obBack === "undefined") window._obBack = _obBack;
  if (typeof _obFinish !== "undefined" && typeof window._obFinish === "undefined") window._obFinish = _obFinish;
  if (typeof _obImportMemory !== "undefined" && typeof window._obImportMemory === "undefined") window._obImportMemory = _obImportMemory;
  if (typeof _obMemoryPreview !== "undefined" && typeof window._obMemoryPreview === "undefined") window._obMemoryPreview = _obMemoryPreview;
  if (typeof _obNext !== "undefined" && typeof window._obNext === "undefined") window._obNext = _obNext;
  if (typeof _obParseMemoryText !== "undefined" && typeof window._obParseMemoryText === "undefined") window._obParseMemoryText = _obParseMemoryText;
  if (typeof _obSelectTheme !== "undefined" && typeof window._obSelectTheme === "undefined") window._obSelectTheme = _obSelectTheme;
  if (typeof _obSetStep !== "undefined" && typeof window._obSetStep === "undefined") window._obSetStep = _obSetStep;
  if (typeof _obShowAvatarImg !== "undefined" && typeof window._obShowAvatarImg === "undefined") window._obShowAvatarImg = _obShowAvatarImg;
  if (typeof _obUpdateInitials !== "undefined" && typeof window._obUpdateInitials === "undefined") window._obUpdateInitials = _obUpdateInitials;
  if (typeof _pdfRenderPage !== "undefined" && typeof window._pdfRenderPage === "undefined") window._pdfRenderPage = _pdfRenderPage;
  if (typeof _quizUpdateProgress !== "undefined" && typeof window._quizUpdateProgress === "undefined") window._quizUpdateProgress = _quizUpdateProgress;
  if (typeof _refreshSettAvatarUI !== "undefined" && typeof window._refreshSettAvatarUI === "undefined") window._refreshSettAvatarUI = _refreshSettAvatarUI;
  if (typeof _refreshSettThemeUI !== "undefined" && typeof window._refreshSettThemeUI === "undefined") window._refreshSettThemeUI = _refreshSettThemeUI;
  if (typeof _regFile !== "undefined" && typeof window._regFile === "undefined") window._regFile = _regFile;
  if (typeof _streamDisplayText !== "undefined" && typeof window._streamDisplayText === "undefined") window._streamDisplayText = _streamDisplayText;
  if (typeof _stripThinkingPreamble !== "undefined" && typeof window._stripThinkingPreamble === "undefined") window._stripThinkingPreamble = _stripThinkingPreamble;
  if (typeof _switchToAutoDueToUnavailableModel !== "undefined" && typeof window._switchToAutoDueToUnavailableModel === "undefined") window._switchToAutoDueToUnavailableModel = _switchToAutoDueToUnavailableModel;
  if (typeof addFilesToLibrary !== "undefined" && typeof window.addFilesToLibrary === "undefined") window.addFilesToLibrary = addFilesToLibrary;
  if (typeof addMemory !== "undefined" && typeof window.addMemory === "undefined") window.addMemory = addMemory;
  if (typeof aiErrorMessage !== "undefined" && typeof window.aiErrorMessage === "undefined") window.aiErrorMessage = aiErrorMessage;
  if (typeof appendAIMessageDOM !== "undefined" && typeof window.appendAIMessageDOM === "undefined") window.appendAIMessageDOM = appendAIMessageDOM;
  if (typeof appendStoredAIMessage !== "undefined" && typeof window.appendStoredAIMessage === "undefined") window.appendStoredAIMessage = appendStoredAIMessage;
  if (typeof appendUserMessageDOM !== "undefined" && typeof window.appendUserMessageDOM === "undefined") window.appendUserMessageDOM = appendUserMessageDOM;
  if (typeof applyTheme !== "undefined" && typeof window.applyTheme === "undefined") window.applyTheme = applyTheme;
  if (typeof blobToDataURL !== "undefined" && typeof window.blobToDataURL === "undefined") window.blobToDataURL = blobToDataURL;
  if (typeof buildContextMenu !== "undefined" && typeof window.buildContextMenu === "undefined") window.buildContextMenu = buildContextMenu;
  if (typeof buildFileParts !== "undefined" && typeof window.buildFileParts === "undefined") window.buildFileParts = buildFileParts;
  if (typeof buildHistory !== "undefined" && typeof window.buildHistory === "undefined") window.buildHistory = buildHistory;
  if (typeof buildMessageActionsEl !== "undefined" && typeof window.buildMessageActionsEl === "undefined") window.buildMessageActionsEl = buildMessageActionsEl;
  if (typeof buildRunnablePreview !== "undefined" && typeof window.buildRunnablePreview === "undefined") window.buildRunnablePreview = buildRunnablePreview;
  if (typeof cancelUserMsgEdit !== "undefined" && typeof window.cancelUserMsgEdit === "undefined") window.cancelUserMsgEdit = cancelUserMsgEdit;
  if (typeof checkOnboarding !== "undefined" && typeof window.checkOnboarding === "undefined") window.checkOnboarding = checkOnboarding;
  if (typeof clearAllChats !== "undefined" && typeof window.clearAllChats === "undefined") window.clearAllChats = clearAllChats;
  if (typeof clearAllMemories !== "undefined" && typeof window.clearAllMemories === "undefined") window.clearAllMemories = clearAllMemories;
  if (typeof clearAttachments !== "undefined" && typeof window.clearAttachments === "undefined") window.clearAttachments = clearAttachments;
  if (typeof closeCodePreviewPanel !== "undefined" && typeof window.closeCodePreviewPanel === "undefined") window.closeCodePreviewPanel = closeCodePreviewPanel;
  if (typeof closeFilePreviewPanel !== "undefined" && typeof window.closeFilePreviewPanel === "undefined") window.closeFilePreviewPanel = closeFilePreviewPanel;
  if (typeof closeMobileSidebar !== "undefined" && typeof window.closeMobileSidebar === "undefined") window.closeMobileSidebar = closeMobileSidebar;
  if (typeof closeModal !== "undefined" && typeof window.closeModal === "undefined") window.closeModal = closeModal;
  if (typeof closeModelDropdown !== "undefined" && typeof window.closeModelDropdown === "undefined") window.closeModelDropdown = closeModelDropdown;
  if (typeof closeModelModal !== "undefined" && typeof window.closeModelModal === "undefined") window.closeModelModal = closeModelModal;
  if (typeof closeQuizPanel !== "undefined" && typeof window.closeQuizPanel === "undefined") window.closeQuizPanel = closeQuizPanel;
  if (typeof codeBlockMeta !== "undefined" && typeof window.codeBlockMeta === "undefined") window.codeBlockMeta = codeBlockMeta;
  if (typeof confirmClearAllChats !== "undefined" && typeof window.confirmClearAllChats === "undefined") window.confirmClearAllChats = confirmClearAllChats;
  if (typeof copyCode !== "undefined" && typeof window.copyCode === "undefined") window.copyCode = copyCode;
  if (typeof copyMsgText !== "undefined" && typeof window.copyMsgText === "undefined") window.copyMsgText = copyMsgText;
  if (typeof copyShareLink !== "undefined" && typeof window.copyShareLink === "undefined") window.copyShareLink = copyShareLink;
  if (typeof copyUserMsgText !== "undefined" && typeof window.copyUserMsgText === "undefined") window.copyUserMsgText = copyUserMsgText;
  if (typeof createPreviewSrcdoc !== "undefined" && typeof window.createPreviewSrcdoc === "undefined") window.createPreviewSrcdoc = createPreviewSrcdoc;
  if (typeof ctxCopyPageLink !== "undefined" && typeof window.ctxCopyPageLink === "undefined") window.ctxCopyPageLink = ctxCopyPageLink;
  if (typeof ctxCopyText !== "undefined" && typeof window.ctxCopyText === "undefined") window.ctxCopyText = ctxCopyText;
  if (typeof ctxShowElementInfo !== "undefined" && typeof window.ctxShowElementInfo === "undefined") window.ctxShowElementInfo = ctxShowElementInfo;
  if (typeof deleteConv !== "undefined" && typeof window.deleteConv === "undefined") window.deleteConv = deleteConv;
  if (typeof deleteConvConfirm !== "undefined" && typeof window.deleteConvConfirm === "undefined") window.deleteConvConfirm = deleteConvConfirm;
  if (typeof deleteMemory !== "undefined" && typeof window.deleteMemory === "undefined") window.deleteMemory = deleteMemory;
  if (typeof detectAspectRatio !== "undefined" && typeof window.detectAspectRatio === "undefined") window.detectAspectRatio = detectAspectRatio;
  if (typeof detectWebSearchIntent !== "undefined" && typeof window.detectWebSearchIntent === "undefined") window.detectWebSearchIntent = detectWebSearchIntent;
  if (typeof doSearch !== "undefined" && typeof window.doSearch === "undefined") window.doSearch = doSearch;
  if (typeof editMemory !== "undefined" && typeof window.editMemory === "undefined") window.editMemory = editMemory;
  if (typeof editUserMsg !== "undefined" && typeof window.editUserMsg === "undefined") window.editUserMsg = editUserMsg;
  if (typeof escapeClosingScript !== "undefined" && typeof window.escapeClosingScript === "undefined") window.escapeClosingScript = escapeClosingScript;
  if (typeof escapeHtml !== "undefined" && typeof window.escapeHtml === "undefined") window.escapeHtml = escapeHtml;
  if (typeof escapeHtmlAttr !== "undefined" && typeof window.escapeHtmlAttr === "undefined") window.escapeHtmlAttr = escapeHtmlAttr;
  if (typeof extractGroundingSources !== "undefined" && typeof window.extractGroundingSources === "undefined") window.extractGroundingSources = extractGroundingSources;
  if (typeof extractUrls !== "undefined" && typeof window.extractUrls === "undefined") window.extractUrls = extractUrls;
  if (typeof fileCardHTML !== "undefined" && typeof window.fileCardHTML === "undefined") window.fileCardHTML = fileCardHTML;
  if (typeof fileIcon !== "undefined" && typeof window.fileIcon === "undefined") window.fileIcon = fileIcon;
  if (typeof fileIconHTML !== "undefined" && typeof window.fileIconHTML === "undefined") window.fileIconHTML = fileIconHTML;
  if (typeof genId !== "undefined" && typeof window.genId === "undefined") window.genId = genId;
  if (typeof getApiKey !== "undefined" && typeof window.getApiKey === "undefined") window.getApiKey = getApiKey;
  if (typeof getConv !== "undefined" && typeof window.getConv === "undefined") window.getConv = getConv;
  if (typeof getModelById !== "undefined" && typeof window.getModelById === "undefined") window.getModelById = getModelById;
  if (typeof getSelectedModelId !== "undefined" && typeof window.getSelectedModelId === "undefined") window.getSelectedModelId = getSelectedModelId;
  if (typeof getUserInitials !== "undefined" && typeof window.getUserInitials === "undefined") window.getUserInitials = getUserInitials;
  if (typeof getUserName !== "undefined" && typeof window.getUserName === "undefined") window.getUserName = getUserName;
  if (typeof handleAvatarUpload !== "undefined" && typeof window.handleAvatarUpload === "undefined") window.handleAvatarUpload = handleAvatarUpload;
  if (typeof handleFileSelect !== "undefined" && typeof window.handleFileSelect === "undefined") window.handleFileSelect = handleFileSelect;
  if (typeof handleSend !== "undefined" && typeof window.handleSend === "undefined") window.handleSend = handleSend;
  if (typeof handleShareFileImport !== "undefined" && typeof window.handleShareFileImport === "undefined") window.handleShareFileImport = handleShareFileImport;
  if (typeof init !== "undefined" && typeof window.init === "undefined") window.init = init;
  if (typeof initTheme !== "undefined" && typeof window.initTheme === "undefined") window.initTheme = initTheme;
  if (typeof importChatsFromInput !== "undefined" && typeof window.importChatsFromInput === "undefined") window.importChatsFromInput = importChatsFromInput;
  if (typeof insertBeforeMessageActions !== "undefined" && typeof window.insertBeforeMessageActions === "undefined") window.insertBeforeMessageActions = insertBeforeMessageActions;
  if (typeof isLatestAIMessage !== "undefined" && typeof window.isLatestAIMessage === "undefined") window.isLatestAIMessage = isLatestAIMessage;
  if (typeof openImportModal !== "undefined" && typeof window.openImportModal === "undefined") window.openImportModal = openImportModal;
  if (typeof loadConversation !== "undefined" && typeof window.loadConversation === "undefined") window.loadConversation = loadConversation;
  if (typeof loadConvs !== "undefined" && typeof window.loadConvs === "undefined") window.loadConvs = loadConvs;
  if (typeof loadLib !== "undefined" && typeof window.loadLib === "undefined") window.loadLib = loadLib;
  if (typeof loadMemories !== "undefined" && typeof window.loadMemories === "undefined") window.loadMemories = loadMemories;
  if (typeof loadSettings !== "undefined" && typeof window.loadSettings === "undefined") window.loadSettings = loadSettings;
  if (typeof looksLikeHtml !== "undefined" && typeof window.looksLikeHtml === "undefined") window.looksLikeHtml = looksLikeHtml;
  if (typeof messageActionsHTML !== "undefined" && typeof window.messageActionsHTML === "undefined") window.messageActionsHTML = messageActionsHTML;
  if (typeof migrateChatStorageToIndexedDB !== "undefined" && typeof window.migrateChatStorageToIndexedDB === "undefined") window.migrateChatStorageToIndexedDB = migrateChatStorageToIndexedDB;
  if (typeof moveLibTabIndicator !== "undefined" && typeof window.moveLibTabIndicator === "undefined") window.moveLibTabIndicator = moveLibTabIndicator;
  if (typeof navigateBranch !== "undefined" && typeof window.navigateBranch === "undefined") window.navigateBranch = navigateBranch;
  if (typeof navigateRegenBranch !== "undefined" && typeof window.navigateRegenBranch === "undefined") window.navigateRegenBranch = navigateRegenBranch;
  if (typeof newChat !== "undefined" && typeof window.newChat === "undefined") window.newChat = newChat;
  if (typeof normalizeCodeLang !== "undefined" && typeof window.normalizeCodeLang === "undefined") window.normalizeCodeLang = normalizeCodeLang;
  if (typeof onModelUsed !== "undefined" && typeof window.onModelUsed === "undefined") window.onModelUsed = onModelUsed;
  if (typeof openCodePreviewPanel !== "undefined" && typeof window.openCodePreviewPanel === "undefined") window.openCodePreviewPanel = openCodePreviewPanel;
  if (typeof openFilePreview !== "undefined" && typeof window.openFilePreview === "undefined") window.openFilePreview = openFilePreview;
  if (typeof openLibrary !== "undefined" && typeof window.openLibrary === "undefined") window.openLibrary = openLibrary;
  if (typeof openLibraryFile !== "undefined" && typeof window.openLibraryFile === "undefined") window.openLibraryFile = openLibraryFile;
  if (typeof openMemoriesModal !== "undefined" && typeof window.openMemoriesModal === "undefined") window.openMemoriesModal = openMemoriesModal;
  if (typeof openMobileSidebar !== "undefined" && typeof window.openMobileSidebar === "undefined") window.openMobileSidebar = openMobileSidebar;
  if (typeof openModal !== "undefined" && typeof window.openModal === "undefined") window.openModal = openModal;
  if (typeof openModelModal !== "undefined" && typeof window.openModelModal === "undefined") window.openModelModal = openModelModal;
  if (typeof openQuizPanel !== "undefined" && typeof window.openQuizPanel === "undefined") window.openQuizPanel = openQuizPanel;
  if (typeof openSearch !== "undefined" && typeof window.openSearch === "undefined") window.openSearch = openSearch;
  if (typeof openSettings !== "undefined" && typeof window.openSettings === "undefined") window.openSettings = openSettings;
  if (typeof performAdvancedSearch !== "undefined" && typeof window.performAdvancedSearch === "undefined") window.performAdvancedSearch = performAdvancedSearch;
  if (typeof positionMenu !== "undefined" && typeof window.positionMenu === "undefined") window.positionMenu = positionMenu;
  if (typeof processFileForAttachment !== "undefined" && typeof window.processFileForAttachment === "undefined") window.processFileForAttachment = processFileForAttachment;
  if (typeof processImageGenTag !== "undefined" && typeof window.processImageGenTag === "undefined") window.processImageGenTag = processImageGenTag;
  if (typeof runImageTags !== "undefined" && typeof window.runImageTags === "undefined") window.runImageTags = runImageTags;
  if (typeof extractImageTags !== "undefined" && typeof window.extractImageTags === "undefined") window.extractImageTags = extractImageTags;
  if (typeof stripImageTags !== "undefined" && typeof window.stripImageTags === "undefined") window.stripImageTags = stripImageTags;
  if (typeof resolveImageEditSources !== "undefined" && typeof window.resolveImageEditSources === "undefined") window.resolveImageEditSources = resolveImageEditSources;
  if (typeof fitImageForEditing !== "undefined" && typeof window.fitImageForEditing === "undefined") window.fitImageForEditing = fitImageForEditing;
  if (typeof latestImageDataInConv !== "undefined" && typeof window.latestImageDataInConv === "undefined") window.latestImageDataInConv = latestImageDataInConv;
  if (typeof looksLikeImageEditRequest !== "undefined" && typeof window.looksLikeImageEditRequest === "undefined") window.looksLikeImageEditRequest = looksLikeImageEditRequest;
  if (typeof buildImageResultEl !== "undefined" && typeof window.buildImageResultEl === "undefined") window.buildImageResultEl = buildImageResultEl;
  if (typeof processWebImageTags !== "undefined" && typeof window.processWebImageTags === "undefined") window.processWebImageTags = processWebImageTags;
  if (typeof processImageSearchTags !== "undefined" && typeof window.processImageSearchTags === "undefined") window.processImageSearchTags = processImageSearchTags;
  if (typeof proxySearch !== "undefined" && typeof window.proxySearch === "undefined") window.proxySearch = proxySearch;
  if (typeof quizCardHTML !== "undefined" && typeof window.quizCardHTML === "undefined") window.quizCardHTML = quizCardHTML;
  if (typeof quizErrorCardHTML !== "undefined" && typeof window.quizErrorCardHTML === "undefined") window.quizErrorCardHTML = quizErrorCardHTML;
  if (typeof quizLoadingCardHTML !== "undefined" && typeof window.quizLoadingCardHTML === "undefined") window.quizLoadingCardHTML = quizLoadingCardHTML;
  if (typeof rateMsg !== "undefined" && typeof window.rateMsg === "undefined") window.rateMsg = rateMsg;
  if (typeof refreshModelSelectorUI !== "undefined" && typeof window.refreshModelSelectorUI === "undefined") window.refreshModelSelectorUI = refreshModelSelectorUI;
  if (typeof refreshSidebarProfile !== "undefined" && typeof window.refreshSidebarProfile === "undefined") window.refreshSidebarProfile = refreshSidebarProfile;
  if (typeof regenFromCtx !== "undefined" && typeof window.regenFromCtx === "undefined") window.regenFromCtx = regenFromCtx;
  if (typeof regenerateMessage !== "undefined" && typeof window.regenerateMessage === "undefined") window.regenerateMessage = regenerateMessage;
  if (typeof removeAttachment !== "undefined" && typeof window.removeAttachment === "undefined") window.removeAttachment = removeAttachment;
  if (typeof removeAvatar !== "undefined" && typeof window.removeAvatar === "undefined") window.removeAvatar = removeAvatar;
  if (typeof renameConvPrompt !== "undefined" && typeof window.renameConvPrompt === "undefined") window.renameConvPrompt = renameConvPrompt;
  if (typeof renderAttachmentPreviews !== "undefined" && typeof window.renderAttachmentPreviews === "undefined") window.renderAttachmentPreviews = renderAttachmentPreviews;
  if (typeof renderCitations !== "undefined" && typeof window.renderCitations === "undefined") window.renderCitations = renderCitations;
  if (typeof renderDocxCustom !== "undefined" && typeof window.renderDocxCustom === "undefined") window.renderDocxCustom = renderDocxCustom;
  if (typeof renderLibraryModal !== "undefined" && typeof window.renderLibraryModal === "undefined") window.renderLibraryModal = renderLibraryModal;
  if (typeof renderMarkdown !== "undefined" && typeof window.renderMarkdown === "undefined") window.renderMarkdown = renderMarkdown;
  if (typeof renderMemoriesModal !== "undefined" && typeof window.renderMemoriesModal === "undefined") window.renderMemoriesModal = renderMemoriesModal;
  if (typeof renderModelDropdown !== "undefined" && typeof window.renderModelDropdown === "undefined") window.renderModelDropdown = renderModelDropdown;
  if (typeof renderPdfCustom !== "undefined" && typeof window.renderPdfCustom === "undefined") window.renderPdfCustom = renderPdfCustom;
  if (typeof renderPptxSlides !== "undefined" && typeof window.renderPptxSlides === "undefined") window.renderPptxSlides = renderPptxSlides;
  if (typeof renderQuizWidget !== "undefined" && typeof window.renderQuizWidget === "undefined") window.renderQuizWidget = renderQuizWidget;
  if (typeof renderRecents !== "undefined" && typeof window.renderRecents === "undefined") window.renderRecents = renderRecents;
  if (typeof renderSidebar !== "undefined" && typeof window.renderSidebar === "undefined") window.renderSidebar = renderSidebar;
  if (typeof runCode !== "undefined" && typeof window.runCode === "undefined") window.runCode = runCode;
  if (typeof safeCopy !== "undefined" && typeof window.safeCopy === "undefined") window.safeCopy = safeCopy;
  if (typeof saveConvs !== "undefined" && typeof window.saveConvs === "undefined") window.saveConvs = saveConvs;
  if (typeof saveEditMemory !== "undefined" && typeof window.saveEditMemory === "undefined") window.saveEditMemory = saveEditMemory;
  if (typeof saveLib !== "undefined" && typeof window.saveLib === "undefined") window.saveLib = saveLib;
  if (typeof saveMemories !== "undefined" && typeof window.saveMemories === "undefined") window.saveMemories = saveMemories;
  if (typeof saveSettings !== "undefined" && typeof window.saveSettings === "undefined") window.saveSettings = saveSettings;
  if (typeof saveSettingsObj !== "undefined" && typeof window.saveSettingsObj === "undefined") window.saveSettingsObj = saveSettingsObj;
  if (typeof scrollToBottom !== "undefined" && typeof window.scrollToBottom === "undefined") window.scrollToBottom = scrollToBottom;
  if (typeof selectModel !== "undefined" && typeof window.selectModel === "undefined") window.selectModel = selectModel;
  if (typeof selectSettTheme !== "undefined" && typeof window.selectSettTheme === "undefined") window.selectSettTheme = selectSettTheme;
  if (typeof sendQuickPrompt !== "undefined" && typeof window.sendQuickPrompt === "undefined") window.sendQuickPrompt = sendQuickPrompt;
  if (typeof setLibFilter !== "undefined" && typeof window.setLibFilter === "undefined") window.setLibFilter = setLibFilter;
  if (typeof setSelectedModelId !== "undefined" && typeof window.setSelectedModelId === "undefined") window.setSelectedModelId = setSelectedModelId;
  if (typeof setSendState !== "undefined" && typeof window.setSendState === "undefined") window.setSendState = setSendState;
  if (typeof setupChatStorageSync !== "undefined" && typeof window.setupChatStorageSync === "undefined") window.setupChatStorageSync = setupChatStorageSync;
  if (typeof setupContextMenu !== "undefined" && typeof window.setupContextMenu === "undefined") window.setupContextMenu = setupContextMenu;
  if (typeof setupMarked !== "undefined" && typeof window.setupMarked === "undefined") window.setupMarked = setupMarked;
  if (typeof shareConversation !== "undefined" && typeof window.shareConversation === "undefined") window.shareConversation = shareConversation;
  if (typeof shareConversations !== "undefined" && typeof window.shareConversations === "undefined") window.shareConversations = shareConversations;
  if (typeof showChatBranchLimitToast !== "undefined" && typeof window.showChatBranchLimitToast === "undefined") window.showChatBranchLimitToast = showChatBranchLimitToast;
  if (typeof showMessages !== "undefined" && typeof window.showMessages === "undefined") window.showMessages = showMessages;
  if (typeof showToast !== "undefined" && typeof window.showToast === "undefined") window.showToast = showToast;
  if (typeof showUsedModel !== "undefined" && typeof window.showUsedModel === "undefined") window.showUsedModel = showUsedModel;
  if (typeof showWelcome !== "undefined" && typeof window.showWelcome === "undefined") window.showWelcome = showWelcome;
  if (typeof stopStreaming !== "undefined" && typeof window.stopStreaming === "undefined") window.stopStreaming = stopStreaming;
  if (typeof streamEmeraldBot !== "undefined" && typeof window.streamEmeraldBot === "undefined") window.streamEmeraldBot = streamEmeraldBot;
  if (typeof submitUserMsgEdit !== "undefined" && typeof window.submitUserMsgEdit === "undefined") window.submitUserMsgEdit = submitUserMsgEdit;
  if (typeof toggleAiDropdown !== "undefined" && typeof window.toggleAiDropdown === "undefined") window.toggleAiDropdown = toggleAiDropdown;
  if (typeof toggleModelDropdown !== "undefined" && typeof window.toggleModelDropdown === "undefined") window.toggleModelDropdown = toggleModelDropdown;
  if (typeof togglePreviewConsole !== "undefined" && typeof window.togglePreviewConsole === "undefined") window.togglePreviewConsole = togglePreviewConsole;
  if (typeof toggleThinkingBlock !== "undefined" && typeof window.toggleThinkingBlock === "undefined") window.toggleThinkingBlock = toggleThinkingBlock;
  if (typeof toggleSearchingBlock !== "undefined" && typeof window.toggleSearchingBlock === "undefined") window.toggleSearchingBlock = toggleSearchingBlock;
  if (typeof toggleTempChat !== "undefined" && typeof window.toggleTempChat === "undefined") window.toggleTempChat = toggleTempChat;
  if (typeof toggleCoworkChat !== "undefined" && typeof window.toggleCoworkChat === "undefined") window.toggleCoworkChat = toggleCoworkChat;
  if (typeof toggleCoworkWorkspace !== "undefined" && typeof window.toggleCoworkWorkspace === "undefined") window.toggleCoworkWorkspace = toggleCoworkWorkspace;
  if (typeof closeCoworkWorkspace !== "undefined" && typeof window.closeCoworkWorkspace === "undefined") window.closeCoworkWorkspace = closeCoworkWorkspace;
  if (typeof refreshCoworkWorkspace !== "undefined" && typeof window.refreshCoworkWorkspace === "undefined") window.refreshCoworkWorkspace = refreshCoworkWorkspace;
  if (typeof clearCoworkWorkspaceSearch !== "undefined" && typeof window.clearCoworkWorkspaceSearch === "undefined") window.clearCoworkWorkspaceSearch = clearCoworkWorkspaceSearch;
  if (typeof _coworkContinueFromMsg !== "undefined" && typeof window._coworkContinueFromMsg === "undefined") window._coworkContinueFromMsg = _coworkContinueFromMsg;
  if (typeof typingIndicatorHTML !== "undefined" && typeof window.typingIndicatorHTML === "undefined") window.typingIndicatorHTML = typingIndicatorHTML;
  if (typeof updateBranchNavDOM !== "undefined" && typeof window.updateBranchNavDOM === "undefined") window.updateBranchNavDOM = updateBranchNavDOM;
  if (typeof updateLastMsgActions !== "undefined" && typeof window.updateLastMsgActions === "undefined") window.updateLastMsgActions = updateLastMsgActions;
  if (typeof updateRegenNavDOM !== "undefined" && typeof window.updateRegenNavDOM === "undefined") window.updateRegenNavDOM = updateRegenNavDOM;
  if (typeof updateTopbarTitle !== "undefined" && typeof window.updateTopbarTitle === "undefined") window.updateTopbarTitle = updateTopbarTitle;
  if (typeof upsertConv !== "undefined" && typeof window.upsertConv === "undefined") window.upsertConv = upsertConv;
} catch (e) {
  console.warn("[chat] window exposure block failed:", e);
}




