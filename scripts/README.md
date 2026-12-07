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

Regenerates `icons/icon-56.png` and `icons/icon-112.png` from `icons/logo.png`. The PNG logo is the master source; no SVG is used.

```sh
python3 scripts/generate_icons.py
```

Requires `Pillow`.
