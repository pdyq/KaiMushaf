# Development scripts

These scripts are optional. The app runs directly from `index.html`; no build step is required.

## `build_hafs_pack.py`

Rebuilds `js/packs/hafs-uthmani.js` from the Quran.com API and alquran.cloud page/juz metadata.

```sh
python3 scripts/build_hafs_pack.py
```

- Requires network access to `api.quran.com` and `api.alquran.cloud`.
- Optionally uses `fontTools` to verify the generated text against `fonts/uthmani.woff2`.
- Review the generated pack before replacing the shipped file.

## `generate_icons.py`

Renders `icons/Qaaf.svg` (1024×1024, transparent background) into `icons/icon-56.png`, `icons/icon-112.png`, and `icons/icon-1024.png`.

```sh
python3 scripts/generate_icons.py
```

- `icon-56.png` and `icon-112.png` are the launcher icons listed in `manifest.webmanifest`; only these are bundled in the app ZIP.
- `icon-1024.png` is the README/release fallback and is excluded by `local/build.sh`.
- Requires `Pillow` and `CairoSVG`. On macOS the script re-execs itself with Homebrew's `/opt/homebrew/lib` on `DYLD_FALLBACK_LIBRARY_PATH` when `libcairo` is not found.
