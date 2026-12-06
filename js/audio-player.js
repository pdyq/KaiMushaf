(function (global) {
  "use strict";

  const QURANCOM_API_BASE = "https://api.quran.com/api/v4";

  const STORAGE_KEYS = Object.freeze({
    RECITER: "kaimushaf.audio.qurancom.reciter.v1",
    RECITER_CATALOG: "kaimushaf.audio.qurancom.catalog.v1",
    PLAYER_MODE: "kaimushaf.audio.playerMode",
    AUTO_CACHE: "kaimushaf.audio.autoCache",
    TIMING_CACHE_PREFIX: "kaimushaf.audio.qurancom.timings.v1."
  });

  const DB_NAME = "KaiMushafQuranComAudioDB";
  const LEGACY_DB_NAME = "KaiMushafMp3QuranAudioDB";
  const DB_VERSION = 1;
  const STORE_NAME = "surahAudio";
  const MAX_CACHE_BYTES = 100 * 1024 * 1024;
  const MIN_FREE_SPACE_BYTES = 50 * 1024 * 1024;
  const BOUNDARY_TOLERANCE_MS = 45;

  const FALLBACK_TIMED_READS = Object.freeze([
    {
      id: 7,
      name: "Mishary Rashid Alafasy",
      language: "Arabic"
    },
    {
      id: 2,
      name: "Abdul Basit Abdul Samad (Murattal)",
      language: "Arabic"
    },
    {
      id: 1,
      name: "Abdul Basit Abdul Samad (Mujawwad)",
      language: "Arabic"
    },
    {
      id: 6,
      name: "Mahmoud Khalil Al-Husary",
      language: "Arabic"
    },
    {
      id: 12,
      name: "Mahmoud Khalil Al-Husary (Muallim)",
      language: "Arabic"
    },
    {
      id: 9,
      name: "Muhammad Siddiq Al-Minshawi",
      language: "Arabic"
    },
    {
      id: 3,
      name: "Abdur-Rahman As-Sudais",
      language: "Arabic"
    },
    {
      id: 10,
      name: "Sa`ud Ash-Shuraym",
      language: "Arabic"
    },
    {
      id: 4,
      name: "Abu Bakr Al-Shatri",
      language: "Arabic"
    },
    {
      id: 5,
      name: "Hani Ar-Rifai",
      language: "Arabic"
    },
    {
      id: 97,
      name: "Yasser Ad-Dussary",
      language: "Arabic"
    },
    {
      id: 161,
      name: "Khalifah Al Tunaiji",
      language: "Arabic"
    }
  ]);

  const DEFAULT_RECITER = FALLBACK_TIMED_READS[0];

  const PLAYER_MODES = Object.freeze([
    {
      id: "endless",
      label: "Endless",
      description: "Play continuously from ayah to ayah"
    },
    {
      id: "single",
      label: "Single",
      description: "Play one ayah, then advance and pause"
    }
  ]);

  function createAbortError() {
    const err = new Error("Aborted");
    err.name = "AbortError";
    return err;
  }

  function readJsonStorage(key, fallback) {
    try {
      if (!global.localStorage) return fallback;
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_err) {
      return fallback;
    }
  }

  function writeJsonStorage(key, value) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Ignore storage quota errors
    }
  }

  function normalizeReciterEntry(raw) {
    if (!raw) return null;
    const id = Number(raw.id);
    if (!Number.isInteger(id) || id <= 0) return null;

    const builtIn = FALLBACK_TIMED_READS.find((r) => r.id === id);
    const name = String(raw.name || (builtIn && builtIn.name) || "").trim();
    if (!name) return null;

    return {
      id,
      name,
      language: "Arabic"
    };
  }

  class SurahAudioCacheStore {
    constructor() {
      this.dbPromise = null;
    }

    open() {
      if (this.dbPromise) return this.dbPromise;
      if (!global.indexedDB) {
        return Promise.resolve(null);
      }

      this.dbPromise = new Promise((resolve) => {
        try {
          const req = global.indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
              store.createIndex("byUpdatedAt", "updatedAt", { unique: false });
            }
          };
          req.onsuccess = (event) => resolve(event.target.result);
          req.onerror = () => resolve(null);
        } catch (_err) {
          resolve(null);
        }
      });

      return this.dbPromise;
    }

    makeKey(readId, surahNumber) {
      return `${readId}:surah:${surahNumber}`;
    }

    async getBlob(readId, surahNumber) {
      const db = await this.open();
      if (!db) return null;
      const key = this.makeKey(readId, surahNumber);

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => {
            const record = req.result;
            if (record && record.blob) {
              record.updatedAt = Date.now();
              try {
                store.put(record);
              } catch (_e) {
                // Ignore timestamp update failure
              }
              resolve(record.blob);
            } else {
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        } catch (_err) {
          resolve(null);
        }
      });
    }

    async hasSafeDeviceSpace(incomingBytes) {
      try {
        if (navigator.storage && typeof navigator.storage.estimate === "function") {
          const est = await navigator.storage.estimate();
          if (typeof est.quota === "number" && typeof est.usage === "number") {
            const freeBytes = est.quota - est.usage;
            if (freeBytes - incomingBytes < MIN_FREE_SPACE_BYTES) {
              return false;
            }
          }
        }
      } catch (_err) {
        // Ignore unsupported StorageManager API on older KaiOS builds
      }
      return true;
    }

    async getStatsAndKeys() {
      const db = await this.open();
      if (!db) {
        return { count: 0, totalBytes: 0, keys: new Set(), sizes: new Map() };
      }

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readonly");
          const store = tx.objectStore(STORE_NAME);
          const req = store.openCursor();
          let count = 0;
          let totalBytes = 0;
          const keys = new Set();
          const sizes = new Map();

          req.onsuccess = (event) => {
            const cursor = event.target.result;
            if (cursor) {
              const val = cursor.value || {};
              const sz = val.size || 0;
              count += 1;
              totalBytes += sz;
              if (val.readId && val.surahNumber) {
                const pairKey = `${val.readId}:${val.surahNumber}`;
                keys.add(pairKey);
                sizes.set(pairKey, sz);
              }
              cursor.continue();
            } else {
              resolve({ count, totalBytes, keys, sizes });
            }
          };
          req.onerror = () =>
            resolve({ count: 0, totalBytes: 0, keys: new Set(), sizes: new Map() });
        } catch (_err) {
          resolve({ count: 0, totalBytes: 0, keys: new Set(), sizes: new Map() });
        }
      });
    }

    async getStats() {
      const { count, totalBytes } = await this.getStatsAndKeys();
      return { count, totalBytes };
    }

    async evictOldestIfNeeded(bytesToFit) {
      const db = await this.open();
      if (!db) return;

      const stats = await this.getStats();
      if (stats.totalBytes + bytesToFit <= MAX_CACHE_BYTES) {
        return;
      }

      let bytesToFree = stats.totalBytes + bytesToFit - MAX_CACHE_BYTES;

      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const index = store.index("byUpdatedAt");
          const req = index.openCursor();

          req.onsuccess = (event) => {
            const cursor = event.target.result;
            if (cursor && bytesToFree > 0) {
              const freed = cursor.value.size || 0;
              cursor.delete();
              bytesToFree -= freed;
              cursor.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        } catch (_err) {
          resolve();
        }
      });
    }

    async putBlob(readId, surahNumber, blob) {
      if (!blob || !blob.size) return false;
      const db = await this.open();
      if (!db) return false;

      const spaceOk = await this.hasSafeDeviceSpace(blob.size);
      if (!spaceOk) {
        return false;
      }

      await this.evictOldestIfNeeded(blob.size);
      const key = this.makeKey(readId, surahNumber);

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const req = store.put({
            key,
            readId,
            surahNumber,
            size: blob.size,
            updatedAt: Date.now(),
            blob
          });
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (_err) {
          resolve(false);
        }
      });
    }

    async deleteBlob(readId, surahNumber) {
      const db = await this.open();
      if (!db) return false;
      const key = this.makeKey(readId, surahNumber);

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const req = store.delete(key);
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (_err) {
          resolve(false);
        }
      });
    }

    async clearAll() {
      const db = await this.open();
      if (!db) return;

      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const req = store.clear();
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
        } catch (_err) {
          resolve();
        }
      });
    }
  }

  class AudioPlayerManager {
    constructor(app) {
      this.app = app;
      this.cleanupLegacyMp3QuranStorage();
      this.cacheStore = new SurahAudioCacheStore();

      this.activeReciter = this.loadSavedReciter();
      this.playerMode = this.loadSavedPlayerMode(); // "endless" | "single"
      this.autoCache = this.loadSavedAutoCache();

      this.catalog = this.loadSavedCatalog();
      if (
        this.catalog.length > 0 &&
        !this.catalog.some((r) => r.id === this.activeReciter.id)
      ) {
        this.saveReciter(this.catalog[0]);
      }
      this.catalogLoading = false;
      this.catalogError = false;
      this.catalogFetchedRemote = false;

      // In-memory cache: `${readId}:${surah}` -> { audioUrl, basmalaEndMs, timings: [...] }
      this.surahMetaCache = new Map();
      this.inFlightMetaRequests = new Map();
      this.inFlightSurahDownloads = new Set();

      this.cacheStats = { count: 0, totalBytes: 0 };
      this.cachedSurahKeys = new Set();
      this.cachedSurahSizes = new Map();

      // "Play mode" = true once user presses OK in Player View (or starts a range), false initially and after Clear (#)
      this.isPlayMode = false;
      this.isPlaying = false;
      this.isBuffering = false;
      this.isPlayingBasmala = false;
      this.basmalaPlayedFlatIndex = -1;
      this.isSeeking = false;
      this.pendingSeekSec = null;
      this.pendingPlayAfterSeek = false;
      this.currentTime = 0;
      this.duration = 0;

      this.loadedFlatIndex = -1;
      this.loadedSurah = 0;
      this.loadedReciterId = 0;
      this.activeSurahMeta = null;
      this.loadToken = 0;

      // Range playback state
      this.rangeStartFlatIndex = null;
      this.rangeEndFlatIndex = null;
      this.rangeRepeat = false;
      if (this.app) {
        this.app.playerFocused = false;
      }

      this.activeObjectUrl = null;
      this.activeAudio = this.createAudioElement();
      this.bindAudioEvents(this.activeAudio);
    }

    createAudioElement() {
      try {
        if (typeof Audio !== "function") return null;
        const audio = new Audio();
        audio.preload = "auto";
        try {
          audio.mozAudioChannel = "content";
        } catch (_err) {
          // Non-KaiOS browser
        }
        return audio;
      } catch (_err) {
        return null;
      }
    }

    bindAudioEvents(audio) {
      if (!audio) return;

      audio.addEventListener("loadstart", () => {
        if (audio !== this.activeAudio) return;
        this.isBuffering = true;
        this.notifyUi();
      });

      audio.addEventListener("loadedmetadata", () => {
        if (audio !== this.activeAudio) return;
        if (this.pendingSeekSec !== null) {
          this.applyAudioSeek(this.pendingSeekSec);
        } else if (this.pendingPlayAfterSeek) {
          this.pendingPlayAfterSeek = false;
          this.playActiveAudio();
        }
        this.syncRelativeAyahClock();
        this.notifyUi();
      });

      audio.addEventListener("canplay", () => {
        if (audio !== this.activeAudio) return;
        if (this.pendingSeekSec !== null) {
          this.applyAudioSeek(this.pendingSeekSec);
          return;
        }
        if (this.pendingPlayAfterSeek && !this.isSeeking) {
          this.pendingPlayAfterSeek = false;
          this.playActiveAudio();
          return;
        }
        if (!this.isSeeking) {
          this.isBuffering = false;
          this.notifyUi();
        }
      });

      audio.addEventListener("seeked", () => {
        if (audio !== this.activeAudio) return;
        this.isSeeking = false;
        this.pendingSeekSec = null;
        this.syncRelativeAyahClock();

        if (this.pendingPlayAfterSeek) {
          this.pendingPlayAfterSeek = false;
          this.playActiveAudio();
        } else {
          this.isBuffering = false;
          this.notifyUi(true);
        }
      });

      audio.addEventListener("playing", () => {
        if (audio !== this.activeAudio) return;
        this.isPlayMode = true;
        this.isPlaying = true;
        this.isBuffering = false;
        this.isSeeking = false;
        this.notifyUi();
        this.schedulePreloadNext();
      });

      audio.addEventListener("pause", () => {
        if (audio !== this.activeAudio) return;
        if (!audio.ended && !this.isSeeking) {
          this.isPlaying = false;
          this.isBuffering = false;
          this.notifyUi();
        }
      });

      audio.addEventListener("timeupdate", () => {
        if (audio !== this.activeAudio) return;
        this.handleTimeUpdate();
      });

      audio.addEventListener("ended", () => {
        if (audio !== this.activeAudio) return;
        this.handleSurahEnded();
      });

      audio.addEventListener("error", () => {
        if (audio !== this.activeAudio) return;
        this.handleActiveAudioError();
      });
    }

    // --- Play Mode & Session Helpers ---

    isPausedState() {
      return Boolean(this.isPlayMode && !this.isPlaying && !this.isBuffering);
    }

    // --- Basmala Helper ---

    shouldPrependBasmala(flatIndex) {
      const entry = this.app.packManager.getFlatAyah(flatIndex);
      if (!entry || !entry.ayah) return false;
      const surah = Number(entry.ayah.surah);
      const ayah = Number(entry.ayah.ayah);
      // Recite Basmala before Ayah 1 of every Surah except Al-Fatihah (1:1 is Basmala) and At-Tawbah (9)
      return ayah === 1 && surah !== 1 && surah !== 9;
    }

    // --- Quran.com Surah Timing & URL Resolution ---

    getSurahTimingStorageKey(readId, surahNumber) {
      return `${STORAGE_KEYS.TIMING_CACHE_PREFIX}${readId}.${surahNumber}`;
    }

    isValidQuranComMetadata(meta, surahNumber) {
      if (!meta || meta.provider !== "qurancom") return false;
      if (!meta.audioUrl || !Array.isArray(meta.timings)) return false;

      const surahInfo = this.app.packManager.getSurahInfo(surahNumber);
      const expectedCount =
        surahInfo && Array.isArray(surahInfo.ayahs)
          ? surahInfo.ayahs.length
          : 0;
      if (!expectedCount || meta.timings.length !== expectedCount) return false;

      for (let i = 0; i < meta.timings.length; i++) {
        const timing = meta.timings[i];
        if (!timing || timing.ayah !== i + 1) return false;
        if (!Number.isFinite(timing.startMs) || !Number.isFinite(timing.endMs)) {
          return false;
        }
        if (timing.startMs < 0 || timing.endMs < timing.startMs) return false;
        if (i > 0 && timing.startMs < meta.timings[i - 1].startMs) return false;
        if (!Number.isInteger(timing.flatIndex) || timing.flatIndex < 0) {
          return false;
        }
      }

      return true;
    }

    normalizeQuranComTimingPayload(reciterObj, surahNumber, rawPayload) {
      const file = rawPayload && rawPayload.audio_file;
      if (!file || !Array.isArray(file.timestamps)) {
        throw new Error("Missing Quran.com ayah timings");
      }

      let audioUrl = String(file.audio_url || "").trim();
      if (audioUrl.startsWith("//")) {
        audioUrl = `https:${audioUrl}`;
      } else if (audioUrl.startsWith("http://")) {
        audioUrl = `https://${audioUrl.slice(7)}`;
      }
      if (!/^https:\/\//i.test(audioUrl)) {
        throw new Error("Missing Quran.com audio URL");
      }

      const surahInfo = this.app.packManager.getSurahInfo(surahNumber);
      const ayahEntries =
        surahInfo && Array.isArray(surahInfo.ayahs) ? surahInfo.ayahs : [];
      const expectedCount = ayahEntries.length;
      if (!expectedCount) {
        throw new Error("Unknown surah");
      }

      const byAyah = new Map();
      for (let i = 0; i < file.timestamps.length; i++) {
        const item = file.timestamps[i];
        if (!item) continue;

        const match = /^(\d+):(\d+)$/.exec(String(item.verse_key || ""));
        if (!match) continue;

        const verseSurah = Number(match[1]);
        const ayahNum = Number(match[2]);
        if (verseSurah !== Number(surahNumber)) continue;
        if (!Number.isInteger(ayahNum) || ayahNum < 1 || ayahNum > expectedCount) {
          continue;
        }
        if (byAyah.has(ayahNum)) {
          throw new Error("Duplicate Quran.com ayah timing");
        }

        const startMs = Math.max(0, Number(item.timestamp_from));
        const endMs = Math.max(startMs, Number(item.timestamp_to));
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
          throw new Error("Invalid Quran.com ayah timing");
        }

        const entry = ayahEntries[ayahNum - 1];
        const flatIndex =
          entry && entry.ayah && Number.isInteger(entry.ayah._flatIndex)
            ? entry.ayah._flatIndex
            : -1;
        if (flatIndex < 0) {
          throw new Error("Missing flat ayah index");
        }

        byAyah.set(ayahNum, {
          ayah: ayahNum,
          flatIndex,
          startMs,
          endMs
        });
      }

      const timings = Array.from(byAyah.values()).sort((a, b) => a.ayah - b.ayah);
      if (timings.length !== expectedCount) {
        throw new Error("Incomplete Quran.com ayah timings");
      }
      for (let i = 0; i < timings.length; i++) {
        if (timings[i].ayah !== i + 1) {
          throw new Error("Quran.com ayah timing gap");
        }
        if (i > 0 && timings[i].startMs < timings[i - 1].startMs) {
          throw new Error("Quran.com ayah timings out of order");
        }
      }

      return {
        provider: "qurancom",
        readId: Number(reciterObj.id),
        surah: Number(surahNumber),
        audioUrl,
        basmalaEndMs: 0,
        timings
      };
    }

    async getSurahAudioMetadata(reciterObj, surahNumber, signal = null) {
      const readId = Number(reciterObj.id);
      const cacheKey = `${readId}:${surahNumber}`;
      if (this.surahMetaCache.has(cacheKey)) {
        return this.surahMetaCache.get(cacheKey);
      }

      const storageKey = this.getSurahTimingStorageKey(readId, surahNumber);
      const saved = readJsonStorage(storageKey, null);
      if (this.isValidQuranComMetadata(saved, surahNumber)) {
        this.surahMetaCache.set(cacheKey, saved);
        return saved;
      }

      if (!signal && this.inFlightMetaRequests.has(cacheKey)) {
        return this.inFlightMetaRequests.get(cacheKey);
      }

      const task = (async () => {
        const url = `${QURANCOM_API_BASE}/chapter_recitations/${encodeURIComponent(
          readId
        )}/${surahNumber}?segments=true`;
        const fetchOpts = signal ? { signal } : undefined;
        const resp = await fetch(url, fetchOpts);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const json = await resp.json();
        const normalized = this.normalizeQuranComTimingPayload(
          reciterObj,
          surahNumber,
          json
        );
        this.surahMetaCache.set(cacheKey, normalized);
        writeJsonStorage(storageKey, normalized);
        return normalized;
      })();

      if (!signal) {
        this.inFlightMetaRequests.set(cacheKey, task);
      }
      try {
        return await task;
      } finally {
        if (!signal) {
          this.inFlightMetaRequests.delete(cacheKey);
        }
      }
    }

    findTimingForAyah(meta, ayahNumber) {
      if (!meta || !Array.isArray(meta.timings) || meta.timings.length === 0) {
        return null;
      }
      return meta.timings.find((t) => t.ayah === ayahNumber) || null;
    }

    findTimingForFlatIndex(meta, flatIndex) {
      if (!meta || !Array.isArray(meta.timings)) return null;
      return meta.timings.find((t) => t.flatIndex === flatIndex) || null;
    }

    findTimingAtTimeMs(meta, posMs) {
      if (!meta || !Array.isArray(meta.timings) || meta.timings.length === 0) {
        return null;
      }

      const timings = meta.timings;
      if (posMs < timings[0].startMs) {
        return { timing: timings[0], isBasmalaIntro: true };
      }

      const probeMs = posMs + 25;
      for (let i = 0; i < timings.length; i++) {
        const t = timings[i];
        const nextStartMs =
          i + 1 < timings.length ? timings[i + 1].startMs : Infinity;
        const effectiveEndMs = Math.max(t.endMs, nextStartMs);
        if (probeMs >= t.startMs && probeMs < effectiveEndMs) {
          return { timing: t, isBasmalaIntro: false };
        }
      }

      return { timing: timings[timings.length - 1], isBasmalaIntro: false };
    }

    applyAudioSeek(targetSec) {
      if (!this.activeAudio) return;
      const safeTarget = Math.max(0, Number(targetSec) || 0);
      try {
        if (this.activeAudio.readyState >= 1) {
          this.isSeeking = Boolean(this.activeAudio.seeking);
          this.pendingSeekSec = null;
          this.activeAudio.currentTime = safeTarget;
          this.isSeeking = Boolean(this.activeAudio.seeking);
        } else {
          this.pendingSeekSec = safeTarget;
        }
      } catch (_err) {
        this.isSeeking = false;
        this.pendingSeekSec = safeTarget;
      }
    }

    syncRelativeAyahClock() {
      if (!this.activeAudio || !this.activeSurahMeta) {
        this.currentTime = 0;
        this.duration = 0;
        return;
      }

      const posMs = (this.activeAudio.currentTime || 0) * 1000;

      if (
        this.isPlayingBasmala &&
        this.activeSurahMeta.basmalaEndMs > 0 &&
        posMs < this.activeSurahMeta.basmalaEndMs
      ) {
        const durSec = Math.max(0.1, this.activeSurahMeta.basmalaEndMs / 1000);
        this.currentTime = Math.min(durSec, Math.max(0, posMs / 1000));
        this.duration = durSec;
        return;
      }

      if (this.isPlayingBasmala && this.loadedSurah === 1) {
        const basmalaTiming = this.activeSurahMeta.timings[0];
        if (basmalaTiming) {
          const basmalaDurSec = Math.max(
            0.1,
            (basmalaTiming.endMs - basmalaTiming.startMs) / 1000
          );
          const basmalaElapsedSec = Math.max(
            0,
            (posMs - basmalaTiming.startMs) / 1000
          );
          this.currentTime = Math.min(basmalaDurSec, basmalaElapsedSec);
          this.duration = basmalaDurSec;
          return;
        }
      }

      const curTiming = this.findTimingForFlatIndex(
        this.activeSurahMeta,
        this.loadedFlatIndex
      );

      if (!curTiming) {
        this.currentTime = this.activeAudio.currentTime || 0;
        this.duration = Number.isFinite(this.activeAudio.duration)
          ? this.activeAudio.duration
          : 0;
        return;
      }

      const ayahDurSec = Math.max(0.1, (curTiming.endMs - curTiming.startMs) / 1000);
      const ayahElapsedSec = Math.max(0, (posMs - curTiming.startMs) / 1000);
      this.currentTime = Math.min(ayahDurSec, ayahElapsedSec);
      this.duration = ayahDurSec;
    }

    // --- Real-Time Timestamp Tracking ---

    handleTimeUpdate() {
      if (!this.activeAudio || !this.activeSurahMeta) return;

      if (!this.activeAudio.seeking) {
        this.isSeeking = false;
      }

      if (this.isSeeking || this.pendingSeekSec !== null) {
        return;
      }

      const posMs = (this.activeAudio.currentTime || 0) * 1000;

      if (
        this.isPlayingBasmala &&
        this.activeSurahMeta.basmalaEndMs > 0 &&
        this.loadedSurah !== 1
      ) {
        if (posMs >= this.activeSurahMeta.basmalaEndMs - BOUNDARY_TOLERANCE_MS) {
          this.isPlayingBasmala = false;
        } else {
          this.syncRelativeAyahClock();
          this.notifyUi(true);
          return;
        }
      }

      if (this.isPlayingBasmala && this.loadedSurah === 1 && this.loadedFlatIndex >= 0) {
        const basmalaTiming = this.activeSurahMeta.timings[0];
        if (basmalaTiming && posMs >= basmalaTiming.endMs - BOUNDARY_TOLERANCE_MS) {
          this.isPlayingBasmala = false;
          this.loadAyahByFlatIndex(this.loadedFlatIndex, true, { skipBasmala: true });
          return;
        }
        this.syncRelativeAyahClock();
        this.notifyUi(true);
        return;
      }

      const totalFlat = this.app.packManager.getFlatAyahCount();

      if (this.hasRangeEndpoint()) {
        const endTiming = this.findTimingForFlatIndex(
          this.activeSurahMeta,
          this.rangeEndFlatIndex
        );
        if (endTiming && posMs >= endTiming.endMs - BOUNDARY_TOLERANCE_MS) {
          if (this.rangeRepeat) {
            const restartIdx = this.rangeStartFlatIndex;
            if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
              this.app.jumpToFlatAyahFromAudio(restartIdx);
            }
            this.loadAyahByFlatIndex(restartIdx, true);
          } else {
            this.finishRangeOnce();
          }
          return;
        }
      }

      if (!this.hasRangeEndpoint() && this.playerMode === "single" && this.isPlaying) {
        const curTiming = this.findTimingForFlatIndex(
          this.activeSurahMeta,
          this.loadedFlatIndex
        );
        if (curTiming && posMs >= curTiming.endMs - BOUNDARY_TOLERANCE_MS && totalFlat > 0) {
          const nextFlatIdx = (this.loadedFlatIndex + 1) % totalFlat;
          if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
            this.app.jumpToFlatAyahFromAudio(nextFlatIdx);
          }
          this.loadAyahByFlatIndex(nextFlatIdx, false);
          return;
        }
      }

      const matched = this.findTimingAtTimeMs(this.activeSurahMeta, posMs);
      if (matched && matched.timing) {
        const matchedFlat = matched.timing.flatIndex;
        if (matchedFlat >= 0 && matchedFlat !== this.loadedFlatIndex) {
          this.loadedFlatIndex = matchedFlat;
          if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
            this.app.jumpToFlatAyahFromAudio(matchedFlat);
          }
        }
      }

      this.syncRelativeAyahClock();
      this.notifyUi(true);
    }

    handleSurahEnded() {
      if (this.isPlayingBasmala && this.loadedSurah === 1 && this.loadedFlatIndex >= 0) {
        this.isPlayingBasmala = false;
        this.loadAyahByFlatIndex(this.loadedFlatIndex, true, { skipBasmala: true });
        return;
      }

      const totalFlat = this.app.packManager.getFlatAyahCount();
      if (totalFlat <= 0) return;

      if (this.hasRangeEndpoint()) {
        if (this.loadedFlatIndex < this.rangeEndFlatIndex) {
          const nextIdx = this.loadedFlatIndex + 1;
          if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
            this.app.jumpToFlatAyahFromAudio(nextIdx);
          }
          this.loadAyahByFlatIndex(nextIdx, true);
          return;
        }

        if (this.rangeRepeat) {
          const restartIdx = this.rangeStartFlatIndex;
          if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
            this.app.jumpToFlatAyahFromAudio(restartIdx);
          }
          this.loadAyahByFlatIndex(restartIdx, true);
          return;
        }

        this.finishRangeOnce();
        return;
      }

      const nextFlatIdx = (this.loadedFlatIndex + 1) % totalFlat;

      if (this.playerMode === "single") {
        if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
          this.app.jumpToFlatAyahFromAudio(nextFlatIdx);
        }
        this.loadAyahByFlatIndex(nextFlatIdx, false);
        return;
      }

      if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
        this.app.jumpToFlatAyahFromAudio(nextFlatIdx);
      }
      this.loadAyahByFlatIndex(nextFlatIdx, true);
    }

    // --- Range State Helpers ---

    hasRangeEndpoint() {
      return (
        Number.isInteger(this.rangeStartFlatIndex) &&
        Number.isInteger(this.rangeEndFlatIndex) &&
        this.rangeStartFlatIndex >= 0 &&
        this.rangeEndFlatIndex >= this.rangeStartFlatIndex
      );
    }

    setRange(startFlatIndex, endFlatIndex, repeat = false) {
      this.rangeStartFlatIndex = startFlatIndex;
      this.rangeEndFlatIndex = Math.max(startFlatIndex, endFlatIndex);
      this.rangeRepeat = Boolean(repeat);
    }

    clearRange() {
      if (!this.hasRangeEndpoint()) return;
      this.rangeStartFlatIndex = null;
      this.rangeEndFlatIndex = null;
      this.rangeRepeat = false;
      if (this.app) {
        this.app.playerFocused = false;
      }
      this.notifyUi();
    }

    clearAudio() {
      const hadRange = this.hasRangeEndpoint();
      const wasPlayMode = this.isPlayMode;

      this.loadToken += 1;
      this.isPlayMode = false;
      this.isPlaying = false;
      this.isBuffering = false;
      this.isPlayingBasmala = false;
      this.basmalaPlayedFlatIndex = -1;
      this.isSeeking = false;
      this.pendingSeekSec = null;
      this.pendingPlayAfterSeek = false;
      this.currentTime = 0;
      this.duration = 0;
      this.loadedFlatIndex = -1;
      this.loadedSurah = 0;
      this.loadedReciterId = 0;
      this.activeSurahMeta = null;
      this.rangeStartFlatIndex = null;
      this.rangeEndFlatIndex = null;
      this.rangeRepeat = false;
      if (this.app) {
        this.app.playerFocused = false;
      }

      if (this.activeAudio) {
        try {
          this.activeAudio.pause();
          this.activeAudio.removeAttribute("src");
          this.activeAudio.load();
        } catch (_err) {
          // Ignore
        }
      }

      this.revokeActiveObjectUrl();
      this.notifyUi();

      if (
        this.app &&
        typeof this.app.showToast === "function" &&
        (hadRange || wasPlayMode)
      ) {
        this.app.showToast(hadRange ? "Ayah range cleared" : "Playback cleared");
      }
    }

    finishRangeOnce() {
      if (!this.hasRangeEndpoint()) {
        this.pause();
        return;
      }
      const resetIdx = this.rangeStartFlatIndex;
      if (typeof this.app.jumpToFlatAyahFromAudio === "function") {
        this.app.jumpToFlatAyahFromAudio(resetIdx);
      }
      this.loadAyahByFlatIndex(resetIdx, false);
    }

    restartCurrentAyah() {
      if (this.loadedFlatIndex < 0) return;
      this.loadAyahByFlatIndex(this.loadedFlatIndex, true);
    }

    getRangeProgressPercent() {
      if (!this.hasRangeEndpoint()) return 0;
      const totalAyahs = this.rangeEndFlatIndex - this.rangeStartFlatIndex + 1;
      if (totalAyahs <= 0) return 0;

      const activeIdx =
        this.loadedFlatIndex >= this.rangeStartFlatIndex
          ? Math.min(this.rangeEndFlatIndex, this.loadedFlatIndex)
          : this.rangeStartFlatIndex;

      const completedAyahs = activeIdx - this.rangeStartFlatIndex;
      const ayahFraction =
        !this.isPlayingBasmala && this.duration > 0
          ? Math.max(0, Math.min(1, this.currentTime / this.duration))
          : 0;

      return Math.max(
        0,
        Math.min(100, ((completedAyahs + ayahFraction) / totalAyahs) * 100)
      );
    }

    // --- Settings & Quran.com Chapter Reciter Catalog ---

    cleanupLegacyMp3QuranStorage() {
      const marker = "kaimushaf.audio.qurancom.migrated.v1";
      try {
        if (global.localStorage && global.localStorage.getItem(marker) === "1") {
          return;
        }
      } catch (_err) {
        return;
      }

      try {
        if (global.localStorage) {
          const keys = [];
          for (let i = 0; i < global.localStorage.length; i++) {
            const key = global.localStorage.key(i);
            if (
              key &&
              (key === "kaimushaf.audio.mp3quran.reciter.v1" ||
                key === "kaimushaf.audio.mp3quran.catalog.v3" ||
                key.startsWith("kaimushaf.audio.mp3quran.timings.v1."))
            ) {
              keys.push(key);
            }
          }
          keys.forEach((key) => global.localStorage.removeItem(key));
          global.localStorage.setItem(marker, "1");
        }
      } catch (_err) {
        // Ignore storage cleanup errors
      }

      try {
        if (global.indexedDB) {
          global.indexedDB.deleteDatabase(LEGACY_DB_NAME);
        }
      } catch (_err) {
        // Ignore legacy database cleanup errors
      }
    }

    loadSavedReciter() {
      const saved = readJsonStorage(STORAGE_KEYS.RECITER, null);
      const normalized = normalizeReciterEntry(saved);
      if (normalized) {
        return normalized;
      }
      const fallback = Object.assign({}, DEFAULT_RECITER);
      writeJsonStorage(STORAGE_KEYS.RECITER, fallback);
      return fallback;
    }

    saveReciter(reciterObj) {
      const normalized =
        normalizeReciterEntry(reciterObj) || Object.assign({}, DEFAULT_RECITER);
      this.activeReciter = normalized;
      writeJsonStorage(STORAGE_KEYS.RECITER, normalized);
    }

    getActiveReciter() {
      return this.activeReciter;
    }

    loadSavedCatalog() {
      const saved = readJsonStorage(STORAGE_KEYS.RECITER_CATALOG, null);
      if (Array.isArray(saved) && saved.length > 0) {
        const normalized = saved
          .map((item) => normalizeReciterEntry(item))
          .filter(Boolean);
        if (normalized.length > 0) {
          return normalized;
        }
      }
      return FALLBACK_TIMED_READS.map((r) => Object.assign({}, r));
    }

    loadSavedPlayerMode() {
      try {
        const val = global.localStorage
          ? global.localStorage.getItem(STORAGE_KEYS.PLAYER_MODE)
          : null;
        if (PLAYER_MODES.some((m) => m.id === val)) {
          return val;
        }
      } catch (_err) {
        // Ignore
      }
      return "endless";
    }

    getPlayerModeOptions() {
      return PLAYER_MODES;
    }

    getPlayerModeMetadata(modeId = this.playerMode) {
      return PLAYER_MODES.find((m) => m.id === modeId) || PLAYER_MODES[0];
    }

    setPlayerMode(modeId) {
      const resolved = PLAYER_MODES.some((m) => m.id === modeId) ? modeId : "endless";
      this.playerMode = resolved;
      try {
        if (global.localStorage) {
          global.localStorage.setItem(STORAGE_KEYS.PLAYER_MODE, resolved);
        }
      } catch (_err) {
        // Ignore
      }
      this.schedulePreloadNext();
      this.notifyUi();
      return this.getPlayerModeMetadata(resolved);
    }

    loadSavedAutoCache() {
      try {
        if (!global.localStorage) return false;
        return global.localStorage.getItem(STORAGE_KEYS.AUTO_CACHE) === "true";
      } catch (_err) {
        return false;
      }
    }

    isAutoCacheEnabled() {
      return Boolean(this.autoCache);
    }

    toggleAutoCache() {
      this.autoCache = !this.autoCache;
      try {
        if (global.localStorage) {
          global.localStorage.setItem(
            STORAGE_KEYS.AUTO_CACHE,
            this.autoCache ? "true" : "false"
          );
        }
      } catch (_err) {
        // Ignore
      }

      if (this.autoCache && this.loadedSurah > 0 && this.activeSurahMeta) {
        this.backgroundCacheSurah(
          this.activeReciter.id,
          this.loadedSurah,
          this.activeSurahMeta.audioUrl
        );
      }
      this.notifyUi();
      return this.autoCache;
    }

    async refreshCacheStats() {
      const snapshot = await this.cacheStore.getStatsAndKeys();
      this.cacheStats = { count: snapshot.count, totalBytes: snapshot.totalBytes };
      this.cachedSurahKeys = snapshot.keys;
      this.cachedSurahSizes = snapshot.sizes;

      if (this.app && typeof this.app.render === "function") {
        if (
          this.app.currentView === this.app.VIEWS.PLAYER_SETTINGS ||
          (this.app.settingsController && this.app.settingsController.isSettingsView())
        ) {
          this.app.render();
        }
      }
      return this.cacheStats;
    }

    getFormattedCacheSummary() {
      const { count, totalBytes } = this.cacheStats;
      const mb = (totalBytes / (1024 * 1024)).toFixed(1);
      const label = count === 1 ? "1 surah" : `${count} surahs`;
      return `${label} \u2022 ${mb} MB`;
    }

    async clearAudioCache() {
      await this.cacheStore.clearAll();
      await this.refreshCacheStats();
    }

    // --- Per-Surah Offline Downloader API ---

    getSurahCacheStatus(surahNumber) {
      const readId = this.activeReciter.id;
      const pairKey = `${readId}:${surahNumber}`;
      const isCached = this.cachedSurahKeys.has(pairKey);
      const sizeBytes = this.cachedSurahSizes.get(pairKey) || 0;
      const sInfo = this.app && this.app.packManager
        ? this.app.packManager.getSurahInfo(surahNumber)
        : null;
      const total = sInfo && Array.isArray(sInfo.ayahs) ? sInfo.ayahs.length : 0;

      return {
        isCached,
        sizeBytes,
        cached: isCached ? total : 0,
        total
      };
    }

    async downloadSurahAudio(surahNumber, onProgress = () => {}, signal = null) {
      if (signal && signal.aborted) {
        throw createAbortError();
      }

      const reciterObj = this.activeReciter;
      const readId = reciterObj.id;
      const flightKey = `${readId}:${surahNumber}`;

      onProgress({ percent: 2, status: "Fetching ayah timings..." });
      const meta = await this.getSurahAudioMetadata(reciterObj, surahNumber, signal);

      if (signal && signal.aborted) {
        throw createAbortError();
      }

      onProgress({ percent: 5, status: "Connecting..." });
      this.inFlightSurahDownloads.add(flightKey);

      try {
        const fetchOpts = signal ? { signal } : undefined;
        const resp = await fetch(meta.audioUrl, fetchOpts);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }

        const contentLength = Number(resp.headers.get("content-length")) || 0;
        const mimeType = resp.headers.get("content-type") || "audio/mpeg";
        let blob = null;

        if (resp.body && typeof resp.body.getReader === "function") {
          const reader = resp.body.getReader();
          const chunks = [];
          let receivedBytes = 0;

          while (true) {
            if (signal && signal.aborted) {
              try {
                reader.cancel();
              } catch (_e) {
                // Ignore cancel errors
              }
              throw createAbortError();
            }

            const { done, value } = await reader.read();
            if (done) break;

            if (value && value.byteLength) {
              chunks.push(value);
              receivedBytes += value.byteLength;

              const mbDone = (receivedBytes / (1024 * 1024)).toFixed(1);
              if (contentLength > 0) {
                const mbTotal = (contentLength / (1024 * 1024)).toFixed(1);
                const pct = Math.min(95, 5 + Math.round((receivedBytes / contentLength) * 90));
                onProgress({
                  percent: pct,
                  status: `${mbDone} / ${mbTotal} MB`
                });
              } else {
                onProgress({
                  percent: null,
                  status: `Downloading (${mbDone} MB)...`
                });
              }
            }
          }

          blob = new Blob(chunks, { type: mimeType });
        } else {
          onProgress({ percent: null, status: "Downloading audio..." });
          blob = await resp.blob();
        }

        if (signal && signal.aborted) {
          throw createAbortError();
        }

        if (!blob || blob.size <= 0) {
          throw new Error("Empty audio file");
        }

        onProgress({ percent: 97, status: "Saving offline..." });

        const spaceOk = await this.cacheStore.hasSafeDeviceSpace(blob.size);
        if (!spaceOk) {
          throw new Error("Low device storage");
        }

        const saved = await this.cacheStore.putBlob(readId, surahNumber, blob);
        if (!saved) {
          throw new Error("Could not save audio");
        }

        await this.refreshCacheStats();
        onProgress({ percent: 100, status: "Saved" });
        return { surahNumber, size: blob.size };
      } finally {
        this.inFlightSurahDownloads.delete(flightKey);
      }
    }

    async removeSurahAudio(surahNumber) {
      const readId = this.activeReciter.id;
      await this.cacheStore.deleteBlob(readId, surahNumber);
      await this.refreshCacheStats();
    }

    getAvailableReciters() {
      return this.catalog;
    }

    isCatalogLoading() {
      return this.catalogLoading;
    }

    hasCatalogError() {
      return this.catalogError;
    }

    parseQuranComChapterReciters(json) {
      const list =
        json && Array.isArray(json.reciters) ? json.reciters : [];
      const byId = new Map();

      for (let i = 0; i < list.length; i++) {
        const reciter = list[i];
        const id = Number(reciter && reciter.id);
        if (!Number.isInteger(id) || id <= 0) continue;

        const qirat = String(
          (reciter.qirat && reciter.qirat.name) || ""
        ).trim();
        if (qirat && !/hafs/i.test(qirat)) continue;

        const style = String(
          (reciter.style && reciter.style.name) || ""
        ).trim();
        if (/kids repeat|streaming/i.test(style)) continue;

        const baseName = String(
          (reciter.translated_name && reciter.translated_name.name) ||
            reciter.name ||
            ""
        ).trim();
        if (!baseName || /kids repeat|streaming/i.test(baseName)) continue;

        const name =
          style && !baseName.toLowerCase().includes(style.toLowerCase())
            ? `${baseName} (${style})`
            : baseName;

        byId.set(id, {
          id,
          name,
          language: "Arabic"
        });
      }

      return Array.from(byId.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    async fetchReciterCatalog(forceRefresh = false, onUpdated = null) {
      if (this.catalogFetchedRemote && !forceRefresh) {
        if (typeof onUpdated === "function") onUpdated();
        return this.catalog;
      }

      this.catalogLoading = true;
      this.catalogError = false;
      if (typeof onUpdated === "function") onUpdated();

      try {
        const resp = await fetch(
          `${QURANCOM_API_BASE}/resources/chapter_reciters?language=en`
        );
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const json = await resp.json();
        const parsed = this.parseQuranComChapterReciters(json);

        if (parsed.length > 0) {
          this.catalog = parsed;
          this.catalogFetchedRemote = true;
          writeJsonStorage(STORAGE_KEYS.RECITER_CATALOG, parsed);

          const updatedActive = parsed.find((r) => r.id === this.activeReciter.id);
          if (updatedActive) {
            this.saveReciter(updatedActive);
          } else {
            this.saveReciter(parsed[0]);
          }
        }
      } catch (_err) {
        this.catalogError = this.catalog.length === 0;
      } finally {
        this.catalogLoading = false;
        if (typeof onUpdated === "function") onUpdated();
      }

      return this.catalog;
    }

    revokeActiveObjectUrl() {
      if (this.activeObjectUrl) {
        try {
          URL.revokeObjectURL(this.activeObjectUrl);
        } catch (_err) {
          // Ignore
        }
        this.activeObjectUrl = null;
      }
    }

    async backgroundCacheSurah(readId, surahNumber, audioUrl) {
      if (!this.autoCache || !audioUrl) return;
      const flightKey = `${readId}:${surahNumber}`;
      if (this.inFlightSurahDownloads.has(flightKey)) return;

      this.inFlightSurahDownloads.add(flightKey);
      try {
        const existing = await this.cacheStore.getBlob(readId, surahNumber);
        if (existing) return;

        const resp = await fetch(audioUrl);
        if (!resp.ok) return;

        const blob = await resp.blob();
        if (blob && blob.size > 0) {
          const saved = await this.cacheStore.putBlob(readId, surahNumber, blob);
          if (saved) {
            await this.refreshCacheStats();
          }
        }
      } catch (_err) {
        // Offline or network hiccup during background caching
      } finally {
        this.inFlightSurahDownloads.delete(flightKey);
      }
    }

    schedulePreloadNext() {
      if (this.loadedSurah <= 0) return;

      const reciterObj = this.activeReciter;

      if (this.isPlayingBasmala && this.loadedSurah === 1 && this.loadedFlatIndex >= 0) {
        const targetEntry = this.app.packManager.getFlatAyah(this.loadedFlatIndex);
        if (targetEntry && targetEntry.ayah) {
          const targetSurah = Number(targetEntry.ayah.surah);
          this.getSurahAudioMetadata(reciterObj, targetSurah).catch(() => {});
        }
        return;
      }

      const nextSurah = (this.loadedSurah % 114) + 1;
      const shouldPrefetchNextSurah =
        (!this.hasRangeEndpoint() && this.playerMode === "endless") ||
        (this.hasRangeEndpoint() &&
          this.app.packManager.getFlatAyah(this.rangeEndFlatIndex)?.ayah.surah !==
            this.loadedSurah);

      if (shouldPrefetchNextSurah) {
        this.getSurahAudioMetadata(reciterObj, nextSurah).catch(() => {});
      }
    }

    // --- Playback Control ---

    setReciter(reciterObj) {
      const wasPlaying = this.isPlaying || this.isBuffering;
      this.saveReciter(reciterObj);
      this.loadedFlatIndex = -1;
      this.loadedSurah = 0;
      this.activeSurahMeta = null;

      if (this.isPlayMode) {
        const curAyah = this.app.getCurrentAyah();
        if (curAyah) {
          this.loadAyahByFlatIndex(curAyah._flatIndex, wasPlaying);
        }
      }
    }

    syncToCurrentAyah(autoPlayOverride = null) {
      if (!this.isPlayMode && autoPlayOverride !== true) return;
      const curAyah = this.app.getCurrentAyah();
      if (!curAyah) return;
      const flatIdx = curAyah._flatIndex;
      const readId = this.activeReciter.id;

      if (this.loadedFlatIndex === flatIdx && this.loadedReciterId === readId) {
        if (autoPlayOverride === true && !this.isPlaying) {
          this.play();
        }
        return;
      }

      const shouldAutoPlay =
        autoPlayOverride !== null
          ? autoPlayOverride
          : this.isPlaying || this.isBuffering;
      this.loadAyahByFlatIndex(flatIdx, shouldAutoPlay);
    }

    async loadAyahByFlatIndex(flatIndex, shouldPlay, options = {}) {
      if (!this.activeAudio) return;

      const entry = this.app.packManager.getFlatAyah(flatIndex);
      if (!entry || !entry.ayah) return;

      const targetSurah = Number(entry.ayah.surah);
      const targetAyah = Number(entry.ayah.ayah);
      const reciterObj = this.activeReciter;
      const readId = reciterObj.id;
      const token = ++this.loadToken;

      if (shouldPlay) {
        this.isPlayMode = true;
      }

      const wantsBasmala =
        Boolean(shouldPlay) &&
        !options.skipBasmala &&
        this.shouldPrependBasmala(flatIndex);

      this.basmalaPlayedFlatIndex = options.skipBasmala ? flatIndex : -1;

      this.loadedFlatIndex = flatIndex;
      this.loadedReciterId = readId;
      this.currentTime = 0;
      this.duration = 0;

      if (
        this.loadedSurah === targetSurah &&
        this.activeSurahMeta &&
        this.activeAudio.src
      ) {
        if (wantsBasmala && this.activeSurahMeta.basmalaEndMs > 0) {
          this.isPlayingBasmala = true;
          this.pendingPlayAfterSeek = true;
          this.applyAudioSeek(0);
          this.syncRelativeAyahClock();
          if (!this.isSeeking && this.pendingSeekSec === null) {
            this.pendingPlayAfterSeek = false;
            this.playActiveAudio();
          }
          return;
        }

        if (wantsBasmala && this.activeSurahMeta.basmalaEndMs === 0) {
          return this.loadFallbackSurah1Basmala(flatIndex, targetSurah, reciterObj, token);
        }

        this.isPlayingBasmala = false;
        const timing = this.findTimingForAyah(this.activeSurahMeta, targetAyah);
        const targetSec = timing ? Math.max(0, timing.startMs / 1000) : 0;

        this.pendingPlayAfterSeek = Boolean(shouldPlay);
        this.applyAudioSeek(targetSec);
        this.syncRelativeAyahClock();

        if (!shouldPlay) {
          this.activeAudio.pause();
          this.isPlaying = false;
          this.isBuffering = false;
          this.isSeeking = false;
          this.notifyUi();
        } else if (!this.isSeeking && this.pendingSeekSec === null) {
          this.pendingPlayAfterSeek = false;
          this.playActiveAudio();
        }
        return;
      }

      this.isBuffering = Boolean(shouldPlay);
      this.notifyUi();

      let targetMeta;
      try {
        targetMeta = await this.getSurahAudioMetadata(reciterObj, targetSurah);
      } catch (_err) {
        if (token !== this.loadToken) return;
        this.isPlaying = false;
        this.isBuffering = false;
        this.isPlayingBasmala = false;
        this.notifyUi();
        return;
      }

      if (token !== this.loadToken) return;

      if (wantsBasmala && targetMeta.basmalaEndMs === 0) {
        return this.loadFallbackSurah1Basmala(flatIndex, targetSurah, reciterObj, token);
      }

      const playNativeBasmala = wantsBasmala && targetMeta.basmalaEndMs > 0;
      this.isPlayingBasmala = playNativeBasmala;
      this.activeSurahMeta = targetMeta;
      this.loadedSurah = targetSurah;

      const timing = this.findTimingForAyah(targetMeta, targetAyah);
      const targetSec = playNativeBasmala
        ? 0
        : timing
          ? Math.max(0, timing.startMs / 1000)
          : 0;

      await this.mountSurahAudioSource(
        reciterObj,
        targetSurah,
        targetMeta.audioUrl,
        targetSec,
        shouldPlay,
        token
      );
    }

    async loadFallbackSurah1Basmala(flatIndex, targetSurah, reciterObj, token) {
      let surah1Meta;
      try {
        surah1Meta = await this.getSurahAudioMetadata(reciterObj, 1);
      } catch (_err) {
        if (token !== this.loadToken) return;
        return this.loadAyahByFlatIndex(flatIndex, true, { skipBasmala: true });
      }

      if (token !== this.loadToken) return;

      this.isPlayingBasmala = true;
      this.activeSurahMeta = surah1Meta;
      this.loadedSurah = 1;

      const basmalaTiming = this.findTimingForAyah(surah1Meta, 1);
      const targetSec = basmalaTiming ? Math.max(0, basmalaTiming.startMs / 1000) : 0;

      await this.mountSurahAudioSource(
        reciterObj,
        1,
        surah1Meta.audioUrl,
        targetSec,
        true,
        token
      );
    }

    async mountSurahAudioSource(
      reciterObj,
      surahNumber,
      audioUrl,
      targetSec,
      shouldPlay,
      token
    ) {
      const readId = reciterObj.id;
      const cachedBlob = await this.cacheStore.getBlob(readId, surahNumber);
      if (token !== this.loadToken) return;

      this.activeAudio.pause();
      this.revokeActiveObjectUrl();
      this.isSeeking = false;
      this.pendingSeekSec = targetSec > 0 ? targetSec : null;
      this.pendingPlayAfterSeek = Boolean(shouldPlay);

      if (cachedBlob) {
        this.activeObjectUrl = URL.createObjectURL(cachedBlob);
        this.activeAudio.src = this.activeObjectUrl;
      } else {
          this.activeAudio.src = audioUrl;
        if (this.autoCache) {
          this.backgroundCacheSurah(readId, surahNumber, audioUrl);
        }
      }

      this.activeAudio.load();

      if (shouldPlay && targetSec <= 0) {
        this.pendingPlayAfterSeek = false;
        this.playActiveAudio();
      } else if (!shouldPlay) {
        this.isPlaying = false;
        this.isBuffering = false;
        this.syncRelativeAyahClock();
        this.notifyUi();
      }
    }

    playActiveAudio() {
      if (!this.activeAudio) return;
      this.isPlayMode = true;
      this.isSeeking = false;
      const playPromise = this.activeAudio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (err && err.name === "AbortError") return;
          this.isPlaying = false;
          this.isBuffering = false;
          this.notifyUi();
        });
      }
    }

    play() {
      const curAyah = this.app.getCurrentAyah();
      if (!curAyah || !this.activeAudio) return;
      this.isPlayMode = true;

      // Resume directly if the current ayah & reciter are already loaded.
      // Replaying after Pause always restarts from the beginning of this ayah.
      if (
        this.loadedFlatIndex === curAyah._flatIndex &&
        this.loadedReciterId === this.activeReciter.id &&
        this.activeAudio.src &&
        this.activeSurahMeta
      ) {
        if (
          this.shouldPrependBasmala(curAyah._flatIndex) &&
          this.basmalaPlayedFlatIndex !== curAyah._flatIndex
        ) {
          this.loadAyahByFlatIndex(curAyah._flatIndex, true);
          return;
        }

        const timing =
          this.findTimingForFlatIndex(this.activeSurahMeta, curAyah._flatIndex) ||
          this.findTimingForAyah(this.activeSurahMeta, curAyah.ayah);
        const startSec = timing ? Math.max(0, timing.startMs / 1000) : 0;
        this.isPlayingBasmala = false;
        this.pendingPlayAfterSeek = true;
        this.applyAudioSeek(startSec);
        if (!this.isSeeking && this.pendingSeekSec === null) {
          this.pendingPlayAfterSeek = false;
          this.playActiveAudio();
        }
        return;
      }

      this.loadAyahByFlatIndex(curAyah._flatIndex, true);
    }

    pause() {
      this.loadToken += 1;
      this.pendingPlayAfterSeek = false;
      this.isSeeking = false;

      if (this.activeAudio) {
        try {
          this.activeAudio.pause();
        } catch (_err) {
          // Ignore
        }
      }

      this.isPlaying = false;
      this.isBuffering = false;
      this.notifyUi();
    }

    stop() {
      this.pause();
    }

    togglePlayPause() {
      if (this.isPlaying || this.isBuffering) {
        this.pause();
      } else {
        this.play();
      }
    }

    handleActiveAudioError() {
      this.isPlaying = false;
      this.isBuffering = false;
      this.isPlayingBasmala = false;
      this.isSeeking = false;
      this.pendingSeekSec = null;
      this.pendingPlayAfterSeek = false;
      this.notifyUi();
    }

    notifyUi(progressOnly = false) {
      if (!this.app) return;
      const view = this.app.currentView;
      if (
        view === this.app.VIEWS.PLAYER ||
        view === this.app.VIEWS.MUSHAF ||
        view === this.app.VIEWS.LIST
      ) {
        if (progressOnly && typeof this.app.updatePlaybackProgressOnly === "function") {
          this.app.updatePlaybackProgressOnly();
        } else if (typeof this.app.render === "function") {
          this.app.render();
        }
      }
    }
  }

  global.AudioPlayerManager = AudioPlayerManager;
})(window);
