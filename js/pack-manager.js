(function (global) {
  "use strict";

  const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

  const JUZ_START_FALLBACK = Object.freeze([
    null,
    [1, 1], [2, 142], [2, 253], [3, 93], [4, 24],
    [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
    [9, 93], [11, 6], [12, 53], [15, 1], [17, 1],
    [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
    [29, 46], [33, 31], [36, 28], [39, 32], [41, 47],
    [46, 1], [51, 31], [58, 1], [67, 1], [78, 1]
  ]);

  function toArabicDigits(num) {
    return String(num)
      .split("")
      .map((ch) => (ch >= "0" && ch <= "9" ? ARABIC_DIGITS[Number(ch)] : ch))
      .join("");
  }

  function formatAyahEnd(ayahNumber, prefix = "") {
    return `${prefix}${toArabicDigits(ayahNumber)}`;
  }

  function formatShortSurahName(name) {
    return String(name || "")
      .replace(/^surah\s+/i, "")
      .trim();
  }

  function formatSurahCalligraphyCode(surahNumber) {
    const num = Math.max(1, Math.min(114, Number(surahNumber) || 1));
    return `surah${String(num).padStart(3, "0")}`;
  }

  class PackManager {
    constructor() {
      this.packs = global.MushafPacks || {};
      this.activePack = null;
      this.flatAyahs = [];
      this.surahsMap = new Map();
      this.juzStartCache = {};
    }

    loadPack(packId) {
      const targetPack = this.packs[packId] || Object.values(this.packs)[0];
      if (!targetPack) {
        throw new Error("No Mushaf data packs found.");
      }
      this.activePack = targetPack;
      this.juzStartCache = {};
      this._buildFlatIndex();
      return this.activePack;
    }

    _buildFlatIndex() {
      this.flatAyahs = [];
      this.surahsMap.clear();

      this.activePack.pages.forEach((page, pageIndex) => {
        page.ayahs.forEach((ayahObj, ayahIndexOnPage) => {
          const flatIndex = this.flatAyahs.length;
          const juz = ayahObj.juz || page.juz || 1;
          ayahObj._flatIndex = flatIndex;
          ayahObj.juz = juz;

          const entry = {
            pageIndex,
            ayahIndexOnPage,
            pageNumber: page.pageNumber,
            juz,
            ayah: ayahObj
          };
          this.flatAyahs.push(entry);

          let surahRecord = this.surahsMap.get(ayahObj.surah);
          if (!surahRecord) {
            surahRecord = {
              surah: ayahObj.surah,
              surahName: ayahObj.surahName || "",
              surahNameEn: ayahObj.surahNameEn || "",
              ayahs: []
            };
            this.surahsMap.set(ayahObj.surah, surahRecord);
          } else {
            if (!surahRecord.surahName && ayahObj.surahName) {
              surahRecord.surahName = ayahObj.surahName;
            }
            if (!surahRecord.surahNameEn && ayahObj.surahNameEn) {
              surahRecord.surahNameEn = ayahObj.surahNameEn;
            }
          }
          surahRecord.ayahs.push(entry);
        });
      });
    }

    getPageCount() {
      return this.activePack.pages.length;
    }

    getPage(pageIndex) {
      return this.activePack.pages[pageIndex];
    }

    getFlatAyahCount() {
      return this.flatAyahs.length;
    }

    getFlatAyah(flatIndex) {
      return this.flatAyahs[flatIndex];
    }

    getSurahCount() {
      return this.surahsMap.size;
    }

    getSurahInfo(surahNumber) {
      return this.surahsMap.get(surahNumber) || null;
    }

    getJuzStartInfo(juzNumber) {
      if (juzNumber < 1 || juzNumber > 30) return null;
      if (this.juzStartCache[juzNumber]) {
        return this.juzStartCache[juzNumber];
      }

      const fallback = JUZ_START_FALLBACK[juzNumber];
      if (!fallback) return null;

      const [surahNumber, ayahNumber] = fallback;
      const surahInfo = this.getSurahInfo(surahNumber);
      const entry =
        surahInfo && surahInfo.ayahs ? surahInfo.ayahs[ayahNumber - 1] : null;
      if (!entry) return null;

      const info = {
        juz: juzNumber,
        pageIndex: entry.pageIndex,
        ayahIndex: entry.ayahIndexOnPage,
        pageNumber: entry.pageNumber,
        surah: surahNumber,
        ayah: ayahNumber,
        flatIndex: entry.ayah._flatIndex
      };
      this.juzStartCache[juzNumber] = info;
      return info;
    }

    getJuzForFlatIndex(flatIndex) {
      let resolved = 1;
      for (let juz = 1; juz <= 30; juz++) {
        const info = this.getJuzStartInfo(juz);
        if (info && info.flatIndex <= flatIndex) {
          resolved = juz;
        } else if (info && info.flatIndex > flatIndex) {
          break;
        }
      }
      return resolved;
    }

    findPosition(pageNumber, surah, ayah) {
      const pageIndex = this.activePack.pages.findIndex(
        (p) => p.pageNumber === pageNumber
      );

      if (pageIndex !== -1) {
        const ayahIndex = this.activePack.pages[pageIndex].ayahs.findIndex(
          (a) => a.surah === surah && a.ayah === ayah
        );
        if (ayahIndex !== -1) {
          return { pageIndex, ayahIndex };
        }
        return { pageIndex, ayahIndex: 0 };
      }

      const fallback = this.flatAyahs.find(
        (item) => item.ayah.surah === surah && item.ayah.ayah === ayah
      );
      if (fallback) {
        return {
          pageIndex: fallback.pageIndex,
          ayahIndex: fallback.ayahIndexOnPage
        };
      }

      return { pageIndex: 0, ayahIndex: 0 };
    }
  }

  global.MushafUtils = {
    toArabicDigits,
    formatAyahEnd,
    formatShortSurahName,
    formatSurahCalligraphyCode
  };
  global.PackManager = PackManager;
})(window);
