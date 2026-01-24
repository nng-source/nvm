// Background service worker for Mod-uli
// IndexedDB for media storage (images, music, click sounds, preset media) - no 10MB limit

const DB_NAME = 'ModuliMediaDB';
const DB_VERSION = 1;
const STORES = { IMAGES: 'images', MUSIC: 'music', CLICK_SOUNDS: 'clickSounds', PRESET_MEDIA: 'presetMedia' };

let db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve(db);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      db = req.result;
      resolve(db);
    };
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORES.IMAGES)) d.createObjectStore(STORES.IMAGES, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(STORES.MUSIC)) d.createObjectStore(STORES.MUSIC, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(STORES.CLICK_SOUNDS)) d.createObjectStore(STORES.CLICK_SOUNDS, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(STORES.PRESET_MEDIA)) d.createObjectStore(STORES.PRESET_MEDIA, { keyPath: 'presetName' });
    };
  });
}

function getMedia(store, id) {
  return openDB().then((database) => {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  });
}

function putMedia(store, item) {
  return openDB().then((database) => {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(store, 'readwrite');
      const req = tx.objectStore(store).put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });
}

function deleteMedia(store, id) {
  return openDB().then((database) => {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(store, 'readwrite');
      const req = tx.objectStore(store).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });
}

function listMedia(store) {
  return openDB().then((database) => {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  });
}

function getPresetMedia(presetName) {
  return getMedia(STORES.PRESET_MEDIA, presetName).then((row) => (row && row.media) ? row.media : null);
}

function putPresetMedia(presetName, media) {
  return putMedia(STORES.PRESET_MEDIA, { presetName, media });
}

function deletePresetMedia(presetName) {
  return deleteMedia(STORES.PRESET_MEDIA, presetName);
}

function estimateStorageUsage() {
  return Promise.all([
    listMedia(STORES.IMAGES),
    listMedia(STORES.MUSIC),
    listMedia(STORES.CLICK_SOUNDS),
    listMedia(STORES.PRESET_MEDIA)
  ]).then(([images, music, clicks, presets]) => {
    let total = 0;
    const size = (arr, key) => arr.reduce((s, x) => s + (x && x[key] ? (typeof x[key] === 'string' ? x[key].length : 0) : 0), 0);
    total += size(images, 'data');
    total += size(music, 'data');
    total += size(clicks, 'data');
    presets.forEach((p) => {
      if (p && p.media) {
        ['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage'].forEach((k) => {
          if (p.media[k] && p.media[k].data) total += p.media[k].data.length;
        });
      }
    });
    return { bytes: total, images, music, clicks, presets };
  });
}

chrome.runtime.onInstalled.addListener(function() {
  console.log('Mod-uli installed');
});

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'updateStyles') {
    sendResponse({ success: true });
    return true;
  }

  // ---------- IndexedDB media API ----------
  if (request.action === 'moduli_getMedia') {
    const { store, id } = request;
    if (!store || !id) {
      sendResponse({ error: 'missing store or id' });
      return true;
    }
    getMedia(store, id)
      .then((item) => sendResponse({ item }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_putMedia') {
    const { store, item } = request;
    if (!store || !item) {
      sendResponse({ error: 'missing store or item' });
      return true;
    }
    putMedia(store, item)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_deleteMedia') {
    const { store, id } = request;
    if (!store || !id) {
      sendResponse({ error: 'missing store or id' });
      return true;
    }
    deleteMedia(store, id)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_listMedia') {
    const { store } = request;
    if (!store) {
      sendResponse({ error: 'missing store' });
      return true;
    }
    listMedia(store)
      .then((items) => sendResponse({ items }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_getPresetMedia') {
    const { presetName } = request;
    if (!presetName) {
      sendResponse({ error: 'missing presetName' });
      return true;
    }
    getPresetMedia(presetName)
      .then((media) => sendResponse({ media }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_putPresetMedia') {
    const { presetName, media } = request;
    if (!presetName) {
      sendResponse({ error: 'missing presetName' });
      return true;
    }
    putPresetMedia(presetName, media || {})
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_deletePresetMedia') {
    const { presetName } = request;
    if (!presetName) {
      sendResponse({ error: 'missing presetName' });
      return true;
    }
    deletePresetMedia(presetName)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'moduli_getStorageUsage') {
    estimateStorageUsage()
      .then(({ bytes, images, music, clicks, presets }) => {
        sendResponse({ bytes, images, music, clicks, presets });
      })
      .catch((err) => sendResponse({ error: String(err && err.message) }));
    return true;
  }

  return false;
});
