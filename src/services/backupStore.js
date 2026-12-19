// backupStore.js - Backup-uri automate 100% locale în IndexedDB (fără conexiuni externe)

const DB_NAME = 'bocas_nir_backups_v1';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const MAX_BACKUPS = 15;

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDB()) return resolve(null);
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Nu s-a putut deschide baza locală de backup.'));
  });
}

function toStandaloneBytes(buffer) {
  if (!buffer) return null;
  if (buffer instanceof Uint8Array) {
    return new Uint8Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  }
  if (buffer instanceof ArrayBuffer) {
    return new Uint8Array(buffer.slice(0));
  }
  return new Uint8Array(buffer);
}

export async function saveWorkbookBackup(buffer, meta = {}) {
  if (!hasIndexedDB() || !buffer) return null;

  const db = await openDatabase();
  if (!db) return null;

  const bytes = toStandaloneBytes(buffer);
  const record = {
    id: `bak_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    fileName: meta.fileName || 'Registru_Gestiune.xlsx',
    reason: meta.reason || 'Salvare automată înainte de modificare',
    nirLabel: meta.nirLabel || '',
    sizeBytes: bytes.byteLength,
    buffer: bytes
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);

    // Păstrăm doar ultimele MAX_BACKUPS copii (eliminăm cele mai vechi)
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const all = (getAllReq.result || []).sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );
      if (all.length > MAX_BACKUPS) {
        all.slice(MAX_BACKUPS).forEach((old) => store.delete(old.id));
      }
    };

    tx.oncomplete = () => {
      db.close();
      const { buffer: _omit, ...metaOnly } = record;
      resolve(metaOnly);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Eroare la salvarea backup-ului local.'));
    };
  });
}

export async function listBackups() {
  if (!hasIndexedDB()) return [];

  const db = await openDatabase();
  if (!db) return [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      db.close();
      const items = (req.result || [])
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(({ id, createdAt, fileName, reason, nirLabel, sizeBytes }) => ({
          id,
          createdAt,
          fileName,
          reason,
          nirLabel,
          sizeBytes
        }));
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Eroare la citirea listei de backup-uri.'));
    };
  });
}

export async function getBackupById(id) {
  if (!hasIndexedDB() || !id) return null;

  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);

    req.onsuccess = () => {
      db.close();
      resolve(req.result || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Eroare la încărcarea backup-ului selectat.'));
    };
  });
}

export async function deleteBackup(id) {
  if (!hasIndexedDB() || !id) return false;

  const db = await openDatabase();
  if (!db) return false;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Eroare la ștergerea backup-ului.'));
    };
  });
}

export async function clearAllBackups() {
  if (!hasIndexedDB()) return false;

  const db = await openDatabase();
  if (!db) return false;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Eroare la ștergerea backup-urilor locale.'));
    };
  });
}
