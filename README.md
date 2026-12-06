# KaiMushaf

<p align="center">
  <img src="icons/icon-1024.png" width="128" height="128" alt="KaiMushaf logo">
</p>

A Mushaf-first Quran reader for KaiOS 3.1.

> **Ethical disclosure:** KaiMushaf is completely vibe-coded with AI assistance. Review the source, behavior, and third-party licensing before relying on it for production or religious use.

KaiMushaf is a 240×320 vanilla JavaScript app built around three views: the 604-page Mushaf, a per-surah ayah/translation list, and an ayah-timed audio player.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mushaf.png" width="240" alt="Mushaf view" /><br /><sub>Mushaf</sub></td>
    <td align="center"><img src="docs/screenshots/list.png" width="240" alt="List view" /><br /><sub>List</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/player.png" width="240" alt="Player view" /><br /><sub>Player</sub></td>
    <td align="center"><img src="docs/screenshots/options.png" width="240" alt="Options" /><br /><sub>Options</sub></td>
  </tr>
</table>

## Features

- Complete 604-page Hafs/Uthmani Mushaf with Uthmani, Uthmani + Tajweed, and IndoPak scripts.
- Dynamic page splitting for the 240×320 screen, with ayah highlighting and screen/page navigation.
- Per-surah List view with Arabic-only, translation-only, or combined modes.
- Quran.com chapter timings with exact ayah highlighting and selectable reciters.
- Range playback (once or repeat), auto page-follow, auto-cache, and per-surah offline audio.
- 3×3 bookmark grid with save/recall, plus Quick Jump to surah, ayah, juz, and page.
- Themes, accent colors, and a native KaiOS-style focus model.
- Offline caches for page layouts, translations, and audio.

## Install

The GitHub release provides an **unsigned** `KaiMushaf.zip`. KaiOS requires the package to be signed before installation; use your own KaiOS 3.1 signing/sideload tooling. No official signed package is published, and the repository's local development signature is not included.

This project is not affiliated with KaiOS Technologies, Quran.com, or any reciter or translation publisher.

## Controls

| View | Controls |
| --- | --- |
| Mushaf | ◀/▶ page, ▲/▼ ayah, Left List, Center Play/Pause, Right Options |
| List | ◀/▶ surah, ▲/▼ ayah (long ayahs scroll first), Left Player, Center Play/Pause, Right Options |
| Player | First OK focuses, second OK plays/pauses; Left Mushaf, Right Options |
| Bookmarks | Save with `*`, recall with `#`, 1–9 for direct slots |
| Range | `*` in Player, then Choose Start/End or play once/repeat |
| Quick Jump | `0`–`9` from reader/player views |
| Clear audio | `#` while focused in Player |

## Network and offline behavior

- The Mushaf text and page layout are bundled locally.
- Reciter catalogs, audio, and new translation editions need network access.
- Visited audio, translations, and page layouts are cached; only cached content is available offline.
- Audio and timing data are provided by Quran.com/QuranicAudio. Translation editions are provided by the fawazahmed0 quran-api catalog.

## Development

The app is static HTML/CSS/JS. The UI kit is a git submodule, so clone with:

```sh
git clone --recurse-submodules https://github.com/pdyq/KaiMushaf.git
cd KaiMushaf
python3 -m http.server 8000
```

Open `http://localhost:8000/index.html` in a browser. A build step is intentionally not required or published; the release ZIP is the supported package.

Development scripts for regenerating the Mushaf pack and icons are under [`scripts/`](scripts/) and are optional.

## Credits and license

- Quran text and page/juz metadata: Quran.com / Quran Foundation and alquran.cloud.
- Audio and timings: Quran.com chapter recitations and QuranicAudio.
- Translations: fawazahmed0/quran-api catalog.
- UI kit: [`pdyq-kaios-ui`](https://github.com/pdyq/pdyq-kaios-ui).
- See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for third-party terms.
- App source: [`LICENSE`](LICENSE) (MIT).
