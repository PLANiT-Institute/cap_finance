# Putting the site online

The site is the contents of this folder: three pages, a stylesheet, six scripts and four font files. There is no build step. Nothing here turns hosting on; that is a decision for the repository's owners.

## Look at it locally first

From the repository root:

    python -m http.server --directory pathway-feasibility/site 8000

Then open http://localhost:8000/ in a browser. Opening `index.html` directly from disk also works.

## Checks before publishing

Run these from `pathway-feasibility/`. All three should pass.

    python -m unittest discover -s tests
    python tools/check_names.py .
    python tools/build_site_data.py --check

The first also confirms that the pages load nothing from other hosts and that the browser version of the method agrees with the Python version. If `data/inputs.json` or `expected/results.json` has changed, run `python tools/build_site_data.py` to rewrite `data.js` and commit it.

## GitHub Pages

GitHub Pages can publish a branch only from the repository root or from `/docs`. This site sits in `pathway-feasibility/site`, so it needs the GitHub Actions source:

1. In the repository on GitHub, open Settings, then Pages.
2. Under "Build and deployment", set Source to "GitHub Actions".
3. Choose the "Static HTML" workflow that GitHub suggests. It opens a workflow file for editing.
4. In that file, find the upload step, which has `path: '.'`, and change the path to `pathway-feasibility/site`.
5. Commit the workflow file to `main`. It is saved under `.github/workflows/`, outside this folder.

The workflow runs on each push to `main` and can be started by hand from the Actions tab. When it finishes, the Pages settings show the address; for a repository without a custom domain it has the form `https://<owner>.github.io/<repository>/`.

GitHub's own instructions are at https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages.

To take the site down again, open Settings, then Pages, and unpublish the site, or disable the workflow in the Actions tab.

## Any other static host

Upload the contents of this folder as they are. All links between the files are relative, so the site works from any path. `selftest.js`, `README.md` and this file are not needed by the pages and can be left out.

## What publishing means

- The pages make no requests to other hosts, set no cookies and store nothing. Figures typed into the "Your firm" page stay in the visitor's browser.
- The four bundled firms carry labels, but their figures are taken from public reports and are not blurred. A reader who knows the industry can work out which firm is which. This is stated on the Method and data page.
- The method is from a working paper that has not been peer reviewed. The footer of each page says so.
