#!/usr/bin/env python3
"""
Builds js/packs/hafs-uthmani.js specifically calibrated for KFGQPC
Uthmanic Script HAFS Version 18 (UthmanicHafs1Ver18).
"""

from bisect import bisect_right
import json
from pathlib import Path
import urllib.request

UTHMANI_VERSES_URL = "https://api.quran.com/api/v4/quran/verses/uthmani"
CHAPTERS_URL = "https://api.quran.com/api/v4/chapters"
META_URL = "https://api.alquran.cloud/v1/meta"

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT_DIR / "js" / "packs" / "hafs-uthmani.js"
FONT_FILE = ROOT_DIR / "fonts" / "uthmani.woff2"

# Unicode codepoints
MSA_SUKOON = "\u0652"          # ْ  (In Ver18, renders filled dot; replace with U+06E1)
QURANIC_SUKOON = "\u06E1"      # ۡ  (Quranic ras al-kha sukoon)
UNICODE_SIFR_ROUND = "\u06DF"  # ۟  (In Ver18, renders filled dot ●)
VER18_HOLLOW_ZERO = "\u06E0"   # ۠  (In Ver18, renders hollow circle ○)
UNICODE_HIGH_MEEM = "\u06E2"   # ۢ  (Ver18's Iqlab meem for all tanween forms)
UNICODE_LOW_MEEM = "\u06ED"    # ۭ  (In Ver18, renders filled dot ●; remap to U+06E2)
UNICODE_IMALAH = "\u06EA"      # ۪  (Hud 11:41)
UNICODE_ISHMAM = "\u06EB"      # ۫  (Yusuf 12:11)
UNICODE_TASHIL = "\u06EC"      # ۬  (Fussilat 41:44)
ALIF_WASLAH = "\u0671"         # ٱ

SURAH_SHORT_NAMES = [
    "", "Fatiha", "Baqarah", "Ali 'Imran", "Nisa", "Ma'idah", "An'am", "A'raf",
    "Anfal", "Tawbah", "Yunus", "Hud", "Yusuf", "Ra'd", "Ibrahim", "Hijr",
    "Nahl", "Isra", "Kahf", "Maryam", "Taha", "Anbiya", "Hajj", "Mu'minun",
    "Nur", "Furqan", "Shu'ara", "Naml", "Qasas", "Ankabut", "Rum", "Luqman",
    "Sajdah", "Ahzab", "Saba", "Fatir", "Ya-Sin", "Saffat", "Sad", "Zumar",
    "Ghafir", "Fussilat", "Shura", "Zukhruf", "Dukhan", "Jathiyah", "Ahqaf",
    "Muhammad", "Fath", "Hujurat", "Qaf", "Dhariyat", "Tur", "Najm", "Qamar",
    "Rahman", "Waqi'ah", "Hadid", "Mujadila", "Hashr", "Mumtahanah", "Saff",
    "Jumu'ah", "Munafiqun", "Taghabun", "Talaq", "Tahrim", "Mulk", "Qalam",
    "Haqqah", "Ma'arij", "Nuh", "Jinn", "Muzzammil", "Muddaththir", "Qiyamah",
    "Insan", "Mursalat", "Naba", "Nazi'at", "Abasa", "Takwir", "Infitar",
    "Mutaffifin", "Inshiqaq", "Buruj", "Tariq", "A'la", "Ghashiyah", "Fajr",
    "Balad", "Shams", "Layl", "Duha", "Sharh", "Tin", "Alaq", "Qadr",
    "Bayyinah", "Zalzalah", "Adiyat", "Qari'ah", "Takathur", "Asr", "Humazah",
    "Fil", "Quraysh", "Ma'un", "Kawthar", "Kafirun", "Nasr", "Masad",
    "Ikhlas", "Falaq", "Nas"
]


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "KaiMushaf-PackBuilder/1.0"}
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def to_kfgqpc_ver18(text: str) -> str:
    """Normalizes Unicode Uthmani text to KFGQPC UthmanicHafs1Ver18 glyphs."""
    s = text.strip()

    # 1. Replace any MSA sukoon with Quranic ras al-kha sukoon (U+06E1)
    s = s.replace(MSA_SUKOON, QURANIC_SUKOON)

    # 2. Hollow circle (Sifr Mustadeer ○) -> U+06E0; Tashil/Imalah/Ishmam (●) -> U+06DF
    s = s.replace(UNICODE_SIFR_ROUND, VER18_HOLLOW_ZERO)
    s = s.replace(UNICODE_TASHIL, UNICODE_SIFR_ROUND)
    s = s.replace(UNICODE_IMALAH, UNICODE_SIFR_ROUND)
    s = s.replace(UNICODE_ISHMAM, UNICODE_SIFR_ROUND)

    # 3. Preserve Kasratan (U+064D) and remap Low Meem (U+06ED) -> Ver18 Iqlab Meem (U+06E2)
    s = s.replace(UNICODE_LOW_MEEM, UNICODE_HIGH_MEEM)

    return s


def format_surah_header_name(raw_arabic_name: str) -> str:
    name = raw_arabic_name.strip()
    if not name.startswith("سُورَة"):
        name = f"سُورَةُ {name}"
    name = name.replace(" ال", f" {ALIF_WASLAH}ل{QURANIC_SUKOON}")
    return to_kfgqpc_ver18(name)


def verify_against_font(pages: list) -> None:
    """Checks every character in all 604 pages against fonts/uthmanic-hafs.woff2 if fontTools is available."""
    if not FONT_FILE.exists():
        return
    try:
        from fontTools.ttLib import TTFont
        font = TTFont(str(FONT_FILE))
        cmap = font.getBestCmap() or {}
        used_chars = {
            ch
            for p in pages
            for a in p["ayahs"]
            for ch in (a["text"] + a.get("surahName", ""))
            if not ch.isspace()
        }
        missing = sorted(ch for ch in used_chars if ord(ch) not in cmap)
        if missing:
            codes = ", ".join(f"U+{ord(c):04X}" for c in missing)
            print(f"Warning: codepoints not in font cmap: {codes}")
        else:
            print("Verified: 100% of Quranic characters exist in uthmanic-hafs.woff2!")
    except ImportError:
        pass


def build() -> None:
    print("1/3 Fetching KFGQPC Uthmani verses...")
    verses_data = fetch_json(UTHMANI_VERSES_URL)["verses"]

    print("2/3 Fetching Surah metadata...")
    chapters_data = fetch_json(CHAPTERS_URL)["chapters"]
    surah_info = {}
    for ch in chapters_data:
        num = int(ch["id"])
        surah_info[num] = {
            "arabic": format_surah_header_name(ch["name_arabic"]),
            "english": SURAH_SHORT_NAMES[num] if num < len(SURAH_SHORT_NAMES) else ch["name_simple"],
        }

    print("3/3 Fetching 604-page and 30-Juz Mushaf boundaries...")
    meta = fetch_json(META_URL)["data"]
    page_starts = [(int(ref["surah"]), int(ref["ayah"])) for ref in meta["pages"]["references"]]
    juz_starts = [(int(ref["surah"]), int(ref["ayah"])) for ref in meta["juzs"]["references"]]

    pages_by_num = {}

    for verse in verses_data:
        surah_str, ayah_str = verse["verse_key"].split(":")
        surah_num = int(surah_str)
        ayah_num = int(ayah_str)
        key = (surah_num, ayah_num)

        page_num = bisect_right(page_starts, key)
        juz_num = bisect_right(juz_starts, key)

        if page_num not in pages_by_num:
            pages_by_num[page_num] = {
                "pageNumber": page_num,
                "juz": juz_num,
                "ayahs": [],
            }

        clean_text = to_kfgqpc_ver18(verse["text_uthmani"])
        is_surah_start = ayah_num == 1
        show_bismillah = is_surah_start and surah_num not in (1, 9)

        entry = {
            "surah": surah_num,
            "ayah": ayah_num,
            "text": clean_text,
        }
        if is_surah_start:
            entry["surahName"] = surah_info[surah_num]["arabic"]
            entry["surahNameEn"] = surah_info[surah_num]["english"]
            entry["isSurahStart"] = True
            if show_bismillah:
                entry["showBismillah"] = True

        pages_by_num[page_num]["ayahs"].append(entry)

    pages = [pages_by_num[p] for p in sorted(pages_by_num.keys())]
    total_ayahs = sum(len(p["ayahs"]) for p in pages)

    assert len(pages) == 604, f"Expected 604 pages, got {len(pages)}"
    assert total_ayahs == 6236, f"Expected 6,236 ayahs, got {total_ayahs}"

    verify_against_font(pages)

    pack_payload = {
        "id": "hafs-uthmani",
        "name": "حفۡص عَن عَاصِم - ٱلرَّسۡمُ ٱلۡعُثۡمَانِيُّ",
        "riwayah": "hafs",
        "script": "uthmani",
        "direction": "rtl",
        "fontFamily": "UthmanicHafs",
        "ayahEndPrefix": "",  # Ver18 includes the ornate circle in Arabic-Indic digits
        "pages": pages,
    }

    js_output = (
        "(function (global) {\n"
        '  "use strict";\n\n'
        "  global.MushafPacks = global.MushafPacks || {};\n"
        f'  global.MushafPacks["hafs-uthmani"] = {json.dumps(pack_payload, ensure_ascii=False, separators=(",", ":"))};\n'
        "})(window);\n"
    )

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(js_output, encoding="utf-8")
    print(f"Done! Wrote {len(pages)} pages ({total_ayahs} ayahs) to {OUT_FILE}")


if __name__ == "__main__":
    build()