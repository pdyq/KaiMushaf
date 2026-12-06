(function (global) {
  "use strict";

  const CDN_BASE = "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1";
  const DB_NAME = "KaiMushafAssets";
  const DB_VERSION = 1;
  const STORE_EDITIONS = "editions";
  const LS_FALLBACK_PREFIX = "kaimushaf_full_edition_v1_";
  const ESTIMATED_EDITION_BYTES = 920000;
  const CHAPTER_CACHE_LIMIT = 3;

  function cleanTranslationText(rawText) {
    if (!rawText) return "";
    return String(rawText)
      .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function requestPersistentStorage() {
    if (
      global.navigator &&
      global.navigator.storage &&
      typeof global.navigator.storage.persist === "function"
    ) {
      global.navigator.storage.persist().catch(() => {});
    }
  }

  class AssetDatabase {
    constructor() {
      this.dbPromise = null;
    }

    open() {
      if (this.dbPromise) return this.dbPromise;
      if (!global.indexedDB) {
        return Promise.reject(new Error("IndexedDB unavailable"));
      }

      this.dbPromise = new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            this.dbPromise = null;
            reject(new Error("IndexedDB open timeout"));
          }
        }, 2000);

        const request = global.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_EDITIONS)) {
            db.createObjectStore(STORE_EDITIONS);
          }
        };
        request.onsuccess = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(request.result);
        };
        request.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.dbPromise = null;
          reject(request.error || new Error("Failed to open IndexedDB"));
        };
      });

      return this.dbPromise;
    }

    async get(storeName, key) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    async put(storeName, key, value) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
      });
    }

    async delete(storeName, key) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
      });
    }

    async bulkPut(storeName, entries) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        entries.forEach(({ key, value }) => store.put(value, key));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
      });
    }
  }

  class TranslationManager {
    constructor() {
      this.db = new AssetDatabase();
      this.chapterCache = new Map();
      this.manifestCache = new Map();
      this.legacyChaptersCache = new Map();
      this.inFlightEditionDownloads = new Map();
      this.migrationAttempts = new Set();
    }

    chapterKey(editionId, surahNumber) {
      return `chapter:${String(editionId)}:${String(surahNumber)}`;
    }

    manifestKey(editionId) {
      return `manifest:${String(editionId)}`;
    }

    cacheChapter(editionId, surahNumber, verses) {
      const key = `${String(editionId)}:${String(surahNumber)}`;
      if (this.chapterCache.has(key)) {
        this.chapterCache.delete(key);
      }
      this.chapterCache.set(key, verses);
      while (this.chapterCache.size > CHAPTER_CACHE_LIMIT) {
        this.chapterCache.delete(this.chapterCache.keys().next().value);
      }
    }

    getCachedSurahTranslations(surahNumber, editionId) {
      const key = `${String(editionId)}:${String(surahNumber)}`;
      if (!this.chapterCache.has(key)) return null;
      const verses = this.chapterCache.get(key);
      this.chapterCache.delete(key);
      this.chapterCache.set(key, verses);
      return verses;
    }

    isEditionDownloadedSync(editionId) {
      const key = String(editionId);
      if (!this.manifestCache.has(key)) return null;
      return Boolean(this.manifestCache.get(key));
    }

    async getEditionManifest(editionId) {
      const key = String(editionId);
      if (this.manifestCache.has(key)) {
        return this.manifestCache.get(key);
      }

      try {
        const manifest = await this.db.get(STORE_EDITIONS, this.manifestKey(key));
        if (manifest) {
          this.manifestCache.set(key, manifest);
          return manifest;
        }
      } catch (_err) {
        // Fall through to legacy migration
      }

      const migrated = await this.migrateLegacyEdition(key);
      if (migrated) {
        return this.manifestCache.get(key) || null;
      }

      if (this.manifestCache.get(key)) {
        return this.manifestCache.get(key);
      }

      this.manifestCache.set(key, null);
      return null;
    }

    async isEditionDownloaded(editionId) {
      return Boolean(await this.getEditionManifest(editionId));
    }

    async ensureSurahLoaded(surahNumber, editionId) {
      const cached = this.getCachedSurahTranslations(surahNumber, editionId);
      if (cached) return cached;

      const key = String(editionId);
      try {
        const record = await this.db.get(
          STORE_EDITIONS,
          this.chapterKey(key, surahNumber)
        );
        if (record && record.verses) {
          this.cacheChapter(key, surahNumber, record.verses);
          return record.verses;
        }
      } catch (_err) {
        // Fall through to legacy data
      }

      const legacyChapter = await this.readLegacyChapter(key, surahNumber);
      if (legacyChapter) {
        this.cacheChapter(key, surahNumber, legacyChapter);
        this.migrateLegacyEdition(key).catch(() => {});
        return legacyChapter;
      }

      return null;
    }

    async readLegacyChapters(editionId) {
      const key = String(editionId);
      if (this.legacyChaptersCache.has(key)) {
        return this.legacyChaptersCache.get(key);
      }

      let chapters = null;
      try {
        const legacyRecord = await this.db.get(STORE_EDITIONS, key);
        if (legacyRecord && legacyRecord.chapters) {
          chapters = legacyRecord.chapters;
        }
      } catch (_err) {
        // Fall through to localStorage
      }

      if (!chapters) {
        try {
          const raw = global.localStorage.getItem(`${LS_FALLBACK_PREFIX}${key}`);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.chapters) {
              chapters = parsed.chapters;
            }
          }
        } catch (_err) {
          // Ignore storage read errors
        }
      }

      if (chapters) {
        this.legacyChaptersCache.set(key, chapters);
      }
      return chapters;
    }

    async readLegacyChapter(editionId, surahNumber) {
      const chapters = await this.readLegacyChapters(editionId);
      if (!chapters) return null;
      return chapters[String(surahNumber)] || null;
    }

    async migrateLegacyEdition(editionId) {
      const key = String(editionId);
      if (this.migrationAttempts.has(key)) {
        return false;
      }
      this.migrationAttempts.add(key);

      const chapters = await this.readLegacyChapters(key);
      if (!chapters) return false;

      try {
        const storage = await this.saveChapters(key, chapters);
        if (storage !== "idb") {
          return false;
        }
        this.legacyChaptersCache.delete(key);
        try {
          await this.db.delete(STORE_EDITIONS, key);
        } catch (_err) {
          // Keep the legacy record if deletion fails
        }
        try {
          global.localStorage.removeItem(`${LS_FALLBACK_PREFIX}${key}`);
        } catch (_err) {
          // Ignore quota errors
        }
        return true;
      } catch (_err) {
        return false;
      }
    }

    async saveChapters(editionId, chapters) {
      const key = String(editionId);
      requestPersistentStorage();

      let verseCount = 0;
      const surahKeys = Object.keys(chapters);
      const entries = [];
      for (let i = 0; i < surahKeys.length; i++) {
        const surah = surahKeys[i];
        const verses = chapters[surah] || {};
        verseCount += Object.keys(verses).length;
        entries.push({
          key: this.chapterKey(key, surah),
          value: {
            editionId: key,
            surah: Number(surah),
            verses
          }
        });
      }

      const manifest = {
        editionId: key,
        savedAt: Date.now(),
        chapterCount: surahKeys.length,
        verseCount
      };
      entries.push({ key: this.manifestKey(key), value: manifest });

      try {
        await this.db.bulkPut(STORE_EDITIONS, entries);
        this.manifestCache.set(key, manifest);
        return "idb";
      } catch (_err) {
        // Fallback to localStorage if IndexedDB is blocked
      }

      try {
        global.localStorage.setItem(
          `${LS_FALLBACK_PREFIX}${key}`,
          JSON.stringify({
            editionId: key,
            savedAt: manifest.savedAt,
            chapters
          })
        );
        this.manifestCache.set(key, manifest);
        return "localStorage";
      } catch (_err) {
        this.manifestCache.set(key, null);
        throw new Error("Unable to save translation offline");
      }
    }

    async fetchJsonWithProgress(url, onProgress, signal) {
      const fetchOptions = signal ? { signal } : {};
      const response = await fetch(url, fetchOptions);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentLengthHeader = response.headers.get("Content-Length");
      const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;

      if (!response.body || typeof response.body.getReader !== "function") {
        if (onProgress) {
          onProgress({ percent: null, status: "Downloading..." });
        }
        return response.json();
      }

      const reader = response.body.getReader();
      const chunks = [];
      let receivedBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        receivedBytes += value.byteLength;

        if (onProgress) {
          const kb = Math.max(1, Math.round(receivedBytes / 1024));
          const denominator = totalBytes > 0 ? totalBytes : ESTIMATED_EDITION_BYTES;
          const percent = Math.min(90, Math.max(2, Math.round((receivedBytes / denominator) * 90)));
          onProgress({
            percent,
            status:
              totalBytes > 0
                ? `${kb} / ${Math.round(totalBytes / 1024)} KB`
                : `${kb} KB downloaded`
          });
        }
      }

      if (onProgress) {
        onProgress({ percent: 94, status: "Preparing 114 Surahs..." });
      }

      const merged = new Uint8Array(receivedBytes);
      let offset = 0;
      for (let i = 0; i < chunks.length; i++) {
        merged.set(chunks[i], offset);
        offset += chunks[i].byteLength;
      }

      const decoded = new TextDecoder("utf-8").decode(merged);
      return JSON.parse(decoded);
    }

    normalizeFullEditionPayload(data) {
      if (!data || !Array.isArray(data.quran)) {
        throw new Error("Invalid full translation payload");
      }

      const chapters = {};
      for (let i = 0; i < data.quran.length; i++) {
        const entry = data.quran[i];
        const chKey = String(entry.chapter);
        if (!chapters[chKey]) {
          chapters[chKey] = {};
        }
        chapters[chKey][String(entry.verse)] = cleanTranslationText(entry.text);
      }
      return chapters;
    }

    async downloadFullEdition(editionId, onProgress = null, signal = null) {
      const key = String(editionId);
      if (await this.isEditionDownloaded(key)) {
        if (onProgress) {
          onProgress({ percent: 100, status: "Ready" });
        }
        return true;
      }

      if (this.inFlightEditionDownloads.has(key)) {
        return this.inFlightEditionDownloads.get(key);
      }

      const task = (async () => {
        if (onProgress) {
          onProgress({ percent: 0, status: "Connecting..." });
        }

        const encodedKey = encodeURIComponent(key);
        const urls = [
          `${CDN_BASE}/editions/${encodedKey}.min.json`,
          `${CDN_BASE}/editions/${encodedKey}.json`
        ];

        let data = null;
        let lastError = null;
        for (let i = 0; i < urls.length; i++) {
          try {
            data = await this.fetchJsonWithProgress(urls[i], onProgress, signal);
            break;
          } catch (err) {
            if (err && err.name === "AbortError") {
              throw err;
            }
            lastError = err;
          }
        }

        if (!data) {
          throw lastError || new Error("Translation download failed");
        }

        const chapters = this.normalizeFullEditionPayload(data);

        if (onProgress) {
          onProgress({ percent: 98, status: "Saving offline..." });
        }
        await this.saveChapters(key, chapters);
        this.chapterCache.clear();

        if (onProgress) {
          onProgress({ percent: 100, status: "Complete" });
        }
        return true;
      })();

      this.inFlightEditionDownloads.set(key, task);

      try {
        return await task;
      } finally {
        this.inFlightEditionDownloads.delete(key);
      }
    }
  }

  global.TranslationManager = TranslationManager;
})(window);
