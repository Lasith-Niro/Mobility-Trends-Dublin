# Dublin Sustainable Mobility Explorer (`site/`)

Self-contained static interactive web dashboard presenting the Dublin Sustainable Mobility Study (`2006–2025`).

## Key Characteristics
- **Editorial Cartographic Monograph Design (`site/DESIGN.md`):** Built with the **Impeccable** *Read + Operate* craft floor (self-hosted OFL `Newsreader`, `IBM Plex Sans`, and `IBM Plex Mono` under `site/vendor/fonts/`, warm archival paper `#F6F3EC`, structural `#17191C` rules, bottle green `#0F4C3A`, and zero generic SaaS cards or gradients).
- **Offline & Zero Trackers:** Plain HTML/CSS/JavaScript plus vendored **Leaflet 1.9.4** (`site/vendor/leaflet/`). Makes zero external network requests, loads zero third-party tile servers or CDNs, and sets no cookies (`1.285 MB` total loaded payload).
- **Discrete Census Map + Annual Cordon Slider:**
  - County Dublin Electoral Division map (`322` EDs) restricts time controls to the three discrete Census snapshots (`2011`, `2016`, `2022`) and `2011–2022` / `2016–2022` change layers.
  - City-centre Canal Cordon explorer (`2006–2025`) includes an interactive annual time slider synchronizing inbound modal shares, excl./incl. taxi definitions, `2020 PT: No Data` disclosure, and annual NTA PSO / CSO Dublinbikes totals.

## Local Preview
From the repository root:

```bash
python3 -m http.server 8000 -d site
# Then open http://localhost:8000 in any browser
```

To regenerate `site/data/` from processed outputs and re-run the automated equality verification (`outputs/tables/site_data_check.csv`):

```bash
make site
```

## Publishing Commands (Manual — Not Run Automatically)
`site/gh-pages/` is the publishable copy: the site files plus an empty `.nojekyll`. It uses relative paths only, so it works at `https://<user>.github.io/<repo>/`. Rebuild it after any change to `site/`:

```bash
make pages
```

Then publish it to GitHub Pages:

```bash
# Option A: push the folder as the gh-pages branch of a GitHub remote,
# then set Settings > Pages > Source to "gh-pages" / root
git subtree push --prefix Dublin_Sustainable_Mobility/site/gh-pages <github-remote> gh-pages

# Option B: inspect gh CLI Pages deployment
gh workflow view || true
```

## Licences
- **Website code** (`site/index.html`, `site/style.css`, `site/app.js`, `src/60_site/`): **MIT Licence**.
- **Derived data** (`site/data/`): **CC BY 4.0**, derived from open public datasets published by CSO Ireland, Tailte Éireann, National Transport Authority (NTA / TFI), Dublin City Council, Smart Dublin, and Met Éireann. No OpenStreetMap geometry is included.
- **Leaflet 1.9.4**: BSD-2-Clause (`site/vendor/leaflet/LICENSE`).
