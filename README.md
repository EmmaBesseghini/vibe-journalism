# Vibe Journalism Archive

A static, searchable website for the inventory of vibe journalism cases. It runs on GitHub Pages with no backend and no build step.

## Structure

```
index.html              page shell
assets/style.css        styles (light/dark, responsive)
assets/app.js           archive, search, filters, case pages, About, CSV export
data/*.xlsx             the source Excel file (sheet "Cases")
data/cases.json         generated from the Excel file
data/meta.json          definition, criteria, last update
scripts/build_data.py   Excel → JSON converter
.github/workflows/      regenerates the JSON when the Excel file changes
```

## Publish on GitHub Pages

1. Create a new repository on GitHub (e.g. `vibe-journalism`) and upload all the files in this folder, keeping the structure. The hidden files `.nojekyll` and `.github/` must be included too: drag the whole folder content, or use `git push`.
2. Go to **Settings → Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After a minute the site is online at `https://<your-username>.github.io/<repository-name>/`.

## Update the cases

**Option A — automatic (recommended).** Replace the Excel file in `data/` with the new version (same sheet "Cases" and same columns) and commit it. The GitHub Action *Rebuild data* regenerates `data/cases.json` and commits it for you. In **Settings → Actions → General → Workflow permissions**, select *Read and write permissions* once, so the Action is allowed to commit.

**Option B — on your computer.**

```bash
pip install openpyxl
python scripts/build_data.py            # uses the first .xlsx found in data/
python scripts/build_data.py path/to/file.xlsx
```

Then commit the updated `data/cases.json` and `data/meta.json`.

## Preview locally

```bash
python -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly from disk does not work, because the browser blocks loading the JSON files.)

## Notes on the data

- Columns read from the "Cases" sheet: A id, B title, D country, E additional countries, F description, G accessibility, H inclusivity, I environment, J SDGs, K education, L sources, M relevance, N why relevant. The definition is read from D2 and the criteria and scale from D3.
- Country names are normalised (Irland → Ireland, Finlandia → Finland, London → UK). Add more fixes in `COUNTRY_FIX` inside the script.
- The C1–C5 status shown for each case is extracted automatically from the “why relevant” text (e.g. “(C2)”, “C4 weak”, “C3 not documented”). Criteria never mentioned show as “Not stated”. For fully reliable criteria filters, add five columns C1–C5 to the Excel file and map them in the script.

## Useful links

Every view has a shareable URL: filters and search are kept in the address bar.

- `#/?rel=High` → High-relevance cases only
- `#/?country=Italy&sort=title` → Italian cases, A–Z
- `#/case/12` → case 12
- `#/about` → definition and criteria
