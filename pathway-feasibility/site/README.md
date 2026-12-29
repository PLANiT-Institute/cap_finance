# The site

A static site: open `index.html` in a browser, or serve this folder with any web server. There is no build step and the pages load nothing from other hosts.

- `index.html`, `style.css`, `app.js`: the home page with the four bundled firms.
- `your-firm.html`, `firm.js`: a form for any firm. The result is computed in the browser; the record can be downloaded as JSON and run with `python -m pfr evaluate`.
- `method.html`, `method.js`: the method, the assumptions, the check against past furnace decisions and the data notes.
- `pfr.js`: the method of `pfr/core.py` for the browser. `figure.js`: the drawings.
- `data.js`: generated from `data/inputs.json` and `expected/results.json` by `python tools/build_site_data.py`. Do not edit it by hand.
- `selftest.js`: `node site/selftest.js` compares the browser version of the method with the stored results.
- `fonts/`: two fonts cut down to Latin characters, with their licences.
- `DEPLOY.md`: how to put the site online. Hosting is not turned on by anything in this folder.

`python -m unittest discover -s tests` checks that `data.js` is current, that the pages load nothing from other hosts and, where Node.js is installed, that the JavaScript and Python versions of the method agree on 2,000 cases.
