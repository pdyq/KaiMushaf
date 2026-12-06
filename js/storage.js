(function (global) {
  "use strict";

  const STORAGE_KEY = "kaimushaf_reader_state_v1";
  const LAYOUT_CACHE_KEY = "kaimushaf_layout_cache_v1";
  const BOOKMARKS_KEY = "kaimushaf_bookmarks_v1";
  const LAYOUT_CACHE_VERSION = 4;

  const DEFAULT_STATE = Object.freeze({
    packId: "hafs-uthmani",
    pageNumber: 1,
    subPageNumber: 1,
    surah: 1,
    ayah: 1
  });

  const ReaderStorage = {
    load() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          return { ...DEFAULT_STATE };
        }
        const parsed = JSON.parse(raw);
        return {
          packId: typeof parsed.packId === "string" ? parsed.packId : DEFAULT_STATE.packId,
          pageNumber: Number.isInteger(parsed.pageNumber) && parsed.pageNumber >= 1
            ? parsed.pageNumber
            : DEFAULT_STATE.pageNumber,
          subPageNumber: Number.isInteger(parsed.subPageNumber) && parsed.subPageNumber >= 1
            ? parsed.subPageNumber
            : DEFAULT_STATE.subPageNumber,
          surah: Number.isInteger(parsed.surah) && parsed.surah >= 1
            ? parsed.surah
            : DEFAULT_STATE.surah,
          ayah: Number.isInteger(parsed.ayah) && parsed.ayah >= 1
            ? parsed.ayah
            : DEFAULT_STATE.ayah
        };
      } catch (_err) {
        return { ...DEFAULT_STATE };
      }
    },

    save(state) {
      try {
        const payload = {
          packId: state.packId || DEFAULT_STATE.packId,
          pageNumber: state.pageNumber || DEFAULT_STATE.pageNumber,
          subPageNumber: state.subPageNumber || DEFAULT_STATE.subPageNumber,
          surah: state.surah || DEFAULT_STATE.surah,
          ayah: state.ayah || DEFAULT_STATE.ayah
        };
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (_err) {
        // Ignore storage quota errors on restricted devices
      }
    }
  };

  const LayoutCacheStorage = {
    loadAll(packId, viewportSignature) {
      try {
        const raw = global.localStorage.getItem(LAYOUT_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        if (
          !parsed ||
          parsed.v !== LAYOUT_CACHE_VERSION ||
          parsed.packId !== packId ||
          parsed.sig !== viewportSignature ||
          typeof parsed.pages !== "object"
        ) {
          return {};
        }
        return parsed.pages;
      } catch (_err) {
        return {};
      }
    },

    saveAll(packId, viewportSignature, pagesMap) {
      try {
        const payload = {
          v: LAYOUT_CACHE_VERSION,
          packId,
          sig: viewportSignature,
          pages: pagesMap
        };
        global.localStorage.setItem(LAYOUT_CACHE_KEY, JSON.stringify(payload));
      } catch (_err) {
        // Ignore storage quota limits on restricted devices
      }
    }
  };

  const BookmarkStorage = {
    createEmptyMap() {
      return {
        1: null,
        2: null,
        3: null,
        4: null,
        5: null,
        6: null,
        7: null,
        8: null,
        9: null
      };
    },

    loadAll() {
      const map = this.createEmptyMap();
      try {
        const raw = global.localStorage.getItem(BOOKMARKS_KEY);
        if (!raw) return map;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return map;

        for (let slot = 1; slot <= 9; slot++) {
          const item = parsed[slot];
          if (
            item &&
            typeof item === "object" &&
            Number.isInteger(item.surah) &&
            item.surah >= 1 &&
            Number.isInteger(item.ayah) &&
            item.ayah >= 1
          ) {
            map[slot] = {
              surah: item.surah,
              ayah: item.ayah,
              pageNumber:
                Number.isInteger(item.pageNumber) && item.pageNumber >= 1
                  ? item.pageNumber
                  : 1
            };
          }
        }
      } catch (_err) {
        // Return default empty map on parse/storage error
      }
      return map;
    },

    saveAll(map) {
      try {
        global.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
      } catch (_err) {
        // Ignore storage quota limits on restricted devices
      }
    },

    saveSlot(slot, entry) {
      if (slot < 1 || slot > 9 || !entry) return this.loadAll();
      const map = this.loadAll();
      map[slot] = {
        surah: entry.surah,
        ayah: entry.ayah,
        pageNumber: entry.pageNumber || 1
      };
      this.saveAll(map);
      return map;
    },

    clearSlot(slot) {
      if (slot < 1 || slot > 9) return this.loadAll();
      const map = this.loadAll();
      map[slot] = null;
      this.saveAll(map);
      return map;
    }
  };

  global.ReaderStorage = ReaderStorage;
  global.LayoutCacheStorage = LayoutCacheStorage;
  global.BookmarkStorage = BookmarkStorage;
})(window);