(function (global) {
  "use strict";

  const QURAN_API_CDN_BASE = "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1";
  const ACTIVE_TRANSLATION_STORAGE_KEY = "kaimushaf_active_translation_v2";
  const TRANSLATION_CATALOG_STORAGE_KEY = "kaimushaf_translation_catalog_v2";
  const CATALOG_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  const DEFAULT_EDITION_ID = "eng-mustafakhattaba";

  // Seamless migration map for legacy numeric Quran.com or AlQuran Cloud edition IDs
  const LEGACY_EDITION_MAP = Object.freeze({
    "131": "eng-mustafakhattaba",
    "20": "eng-ummmuhammad",
    "85": "eng-abdelhaleem",
    "22": "eng-yusufali",
    "19": "eng-pickthall",
    "95": "eng-maududi",
    "en.sahih": "eng-ummmuhammad",
    "en.yusufali": "eng-yusufali",
    "en.pickthall": "eng-pickthall",
    "en.hilali": "eng-muhammadtaqiudd",
    "ur.jalandhry": "urd-fatehmuhammadja",
    "fr.hamidullah": "fra-muhammadhamidul",
    "id.indonesian": "ind-indonesianislam",
    "tr.diyanet": "tur-diyanetisleri"
  });

  const RTL_LANGUAGES = new Set([
    "arabic",
    "urdu",
    "persian",
    "farsi",
    "hebrew",
    "pashto",
    "sindhi",
    "kurdish",
    "dhivehi",
    "divehi",
    "uyghur",
    "yiddish",
    "kashmiri",
    "ar",
    "ur",
    "fa",
    "he",
    "ps",
    "sd",
    "ku",
    "dv",
    "ug"
  ]);

  const ISO_LANGUAGE_NAMES = {
    en: "English",
    eng: "English",
    ar: "Arabic",
    ara: "Arabic",
    ur: "Urdu",
    urd: "Urdu",
    id: "Indonesian",
    ind: "Indonesian",
    tr: "Turkish",
    tur: "Turkish",
    fr: "French",
    fra: "French",
    es: "Spanish",
    spa: "Spanish",
    de: "German",
    deu: "German",
    ru: "Russian",
    rus: "Russian",
    bn: "Bengali",
    ben: "Bengali",
    hi: "Hindi",
    hin: "Hindi",
    ms: "Malay",
    msa: "Malay",
    zsm: "Malay",
    fa: "Persian",
    pes: "Persian",
    fas: "Persian",
    pt: "Portuguese",
    por: "Portuguese",
    it: "Italian",
    ita: "Italian",
    nl: "Dutch",
    nld: "Dutch",
    sw: "Swahili",
    swa: "Swahili",
    ta: "Tamil",
    tam: "Tamil",
    ml: "Malayalam",
    mal: "Malayalam",
    uz: "Uzbek",
    uzb: "Uzbek",
    az: "Azerbaijani",
    aze: "Azerbaijani",
    bs: "Bosnian",
    bos: "Bosnian",
    sq: "Albanian",
    sqi: "Albanian",
    zh: "Chinese",
    zho: "Chinese",
    ja: "Japanese",
    jpn: "Japanese",
    ko: "Korean",
    kor: "Korean"
  };

  function formatLanguageLabel(rawLang) {
    const clean = String(rawLang || "").trim();
    if (!clean) return "English";
    const lower = clean.toLowerCase();
    if (ISO_LANGUAGE_NAMES[lower]) {
      return ISO_LANGUAGE_NAMES[lower];
    }
    return lower.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function isRtlLanguage(rawLang) {
    return RTL_LANGUAGES.has(String(rawLang || "").trim().toLowerCase());
  }

  function formatAuthorName(rawAuthor, fallbackSlug) {
    const clean = String(rawAuthor || "").trim();
    if (clean && clean.toLowerCase() !== "unknown") {
      return clean;
    }
    const slugParts = String(fallbackSlug || "").split("-");
    const namePart = slugParts.slice(1).join(" ") || fallbackSlug;
    return namePart.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function normalizeEditionSlug(rawId) {
    const key = String(rawId || "").trim();
    if (!key) return DEFAULT_EDITION_ID;
    return LEGACY_EDITION_MAP[key] || key;
  }

  class TranslationStore {
    constructor(translationManager, packManager) {
      this.translationManager = translationManager;
      this.packManager = packManager;

      this.activeTranslation = this.loadSavedActiveTranslation();

      this.catalog = null;
      this.catalogLoaded = false;
      this.catalogLoading = false;
      this.catalogError = false;
    }

    getActiveEdition() {
      return this.activeTranslation;
    }

    isCatalogLoading() {
      return this.catalogLoading;
    }

    hasCatalogError() {
      return this.catalogError;
    }

    hasCatalogItems() {
      this.ensureCatalogLoaded();
      return Boolean(
        this.catalog &&
          Array.isArray(this.catalog.items) &&
          this.catalog.items.length > 0
      );
    }

    ensureCatalogLoaded() {
      if (this.catalogLoaded) return;
      this.catalogLoaded = true;
      this.catalog = this.loadSavedCatalog();
    }

    // --- Active Edition & Catalog Persistence ---

    getDefaultEdition() {
      return {
        id: DEFAULT_EDITION_ID,
        name: "Dr. Mustafa Khattab",
        subtitle: "English",
        language: "English",
        direction: "ltr"
      };
    }

    loadSavedActiveTranslation() {
      const fallback = this.getDefaultEdition();
      try {
        const raw = global.localStorage.getItem(ACTIVE_TRANSLATION_STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.id === undefined || parsed.id === null) {
          return fallback;
        }
        const resolvedId = normalizeEditionSlug(parsed.id);
        const language = formatLanguageLabel(parsed.language || parsed.subtitle || "English");
        return {
          id: resolvedId,
          name: parsed.name || fallback.name,
          subtitle: language,
          language,
          direction: parsed.direction || (isRtlLanguage(language) ? "rtl" : "ltr")
        };
      } catch (_err) {
        return fallback;
      }
    }

    saveActiveTranslation(edition) {
      const resolvedId = normalizeEditionSlug(edition.id);
      const language = formatLanguageLabel(edition.language || edition.subtitle || "English");
      this.activeTranslation = {
        id: resolvedId,
        name: edition.name || "Dr. Mustafa Khattab",
        subtitle: language,
        language,
        direction: edition.direction || (isRtlLanguage(language) ? "rtl" : "ltr")
      };

      try {
        global.localStorage.setItem(
          ACTIVE_TRANSLATION_STORAGE_KEY,
          JSON.stringify(this.activeTranslation)
        );
      } catch (_err) {
        // Ignore quota errors
      }
    }

    loadSavedCatalog() {
      try {
        const raw = global.localStorage.getItem(TRANSLATION_CATALOG_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
          return null;
        }
        return parsed;
      } catch (_err) {
        return null;
      }
    }

    saveCatalog(items) {
      this.catalog = { updatedAt: Date.now(), items };
      this.catalogLoaded = true;
      try {
        global.localStorage.setItem(
          TRANSLATION_CATALOG_STORAGE_KEY,
          JSON.stringify(this.catalog)
        );
      } catch (_err) {
        // Ignore quota errors
      }
    }

    normalizeFawazEditionsPayload(payload) {
      if (!payload || typeof payload !== "object") {
        return [];
      }

      const rawEntries = Object.keys(payload)
        .map((key) => {
          const meta = payload[key];
          if (!meta || typeof meta !== "object") return null;
          const id = String(meta.name || key).trim();
          if (!id) return null;

          // Exclude raw Arabic Quran script editions (keep translations & tafsirs)
          if (/^ara-quran/i.test(id)) {
            return null;
          }

          const langLabel = formatLanguageLabel(meta.language || id.split("-")[0]);
          const authorName = formatAuthorName(meta.author, id);
          const dir =
            meta.direction === "rtl" || isRtlLanguage(langLabel) ? "rtl" : "ltr";

          return {
            id,
            name: authorName,
            subtitle: langLabel,
            language: langLabel,
            direction: dir,
            comments: String(meta.comments || "").trim()
          };
        })
        .filter(Boolean);

      // Disambiguate identical author names within the same language
      const nameCounts = new Map();
      for (let i = 0; i < rawEntries.length; i++) {
        const entry = rawEntries[i];
        const groupKey = `${entry.language.toLowerCase()}::${entry.name.toLowerCase()}`;
        nameCounts.set(groupKey, (nameCounts.get(groupKey) || 0) + 1);
      }

      return rawEntries.map((entry) => {
        const groupKey = `${entry.language.toLowerCase()}::${entry.name.toLowerCase()}`;
        let displayName = entry.name;
        if ((nameCounts.get(groupKey) || 0) > 1) {
          const suffix = entry.id.split("-").slice(1).join("-");
          if (suffix) {
            displayName = `${entry.name} (${suffix})`;
          }
        }
        return {
          id: entry.id,
          name: displayName,
          subtitle: entry.language,
          language: entry.language,
          direction: entry.direction
        };
      });
    }

    async fetchCatalog(forceRefresh = false, onStateChange = null) {
      this.ensureCatalogLoaded();
      if (this.catalogLoading) return;

      const hasCached = this.hasCatalogItems();
      const isFresh =
        hasCached && Date.now() - (this.catalog.updatedAt || 0) < CATALOG_CACHE_TTL_MS;

      if (isFresh && !forceRefresh) return;

      this.catalogLoading = true;
      this.catalogError = false;
      if (typeof onStateChange === "function") onStateChange();

      try {
        const urls = [
          `${QURAN_API_CDN_BASE}/editions.min.json`,
          `${QURAN_API_CDN_BASE}/editions.json`
        ];

        let payload = null;
        let lastError = null;
        for (let i = 0; i < urls.length; i++) {
          try {
            const resp = await fetch(urls[i]);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            payload = await resp.json();
            break;
          } catch (err) {
            lastError = err;
          }
        }

        if (!payload) {
          throw lastError || new Error("Failed to fetch editions catalog");
        }

        const normalizedItems = this.normalizeFawazEditionsPayload(payload);

        if (normalizedItems.length > 0) {
          this.saveCatalog(normalizedItems);

          const matchedActive = normalizedItems.find(
            (it) => String(it.id) === String(this.activeTranslation.id)
          );
          if (matchedActive && matchedActive.name !== this.activeTranslation.name) {
            this.saveActiveTranslation(matchedActive);
          }
        }
      } catch (_err) {
        if (!hasCached) {
          this.catalogError = true;
        }
      } finally {
        this.catalogLoading = false;
        if (typeof onStateChange === "function") onStateChange();
      }
    }

    getAvailableLanguages() {
      this.ensureCatalogLoaded();
      const items = this.hasCatalogItems() ? this.catalog.items : [];
      const langSet = new Set();

      items.forEach((item) => {
        if (item.language) langSet.add(item.language);
      });

      const others = Array.from(langSet)
        .filter((lang) => lang.toLowerCase() !== "english")
        .sort((a, b) => a.localeCompare(b));

      const result = [];
      if (langSet.has("English") || items.length > 0) {
        result.push("English");
      }
      return result.concat(others);
    }

    getTranslationsForLanguage(languageName) {
      this.ensureCatalogLoaded();
      const items = this.hasCatalogItems() ? this.catalog.items : [];
      const targetLower = String(languageName || "English").toLowerCase();

      return items
        .filter((item) => String(item.language || "").toLowerCase() === targetLower)
        .sort((a, b) => {
          if (String(a.id) === DEFAULT_EDITION_ID) return -1;
          if (String(b.id) === DEFAULT_EDITION_ID) return 1;
          return a.name.localeCompare(b.name);
        });
    }
  }

  global.TranslationStore = TranslationStore;
})(window);