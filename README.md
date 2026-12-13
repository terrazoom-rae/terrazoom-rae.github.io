# TerraZoom-RAE project page

Project page for **TerraZoom-RAE: Arbitrary-Scale Super-Resolution of Sentinel-2 Imagery with Representation Autoencoders**, by Pranav Asthana, Elizabeth Mary Hou, and Matthias Zwicker.

A plain static site (HTML, CSS and JavaScript): no build step, no frameworks, no analytics, and no external requests. Fonts, images, videos and the paper PDF are all hosted in this directory.

## Preview locally

```sh
python3 tools/serve.py            # then open http://localhost:8000
```

`tools/serve.py` is `python3 -m http.server` plus support for HTTP Range requests, which browsers need to seek inside the scale-explorer videos (with the plain server the scale slider stays stuck at 9 m). GitHub Pages supports Range requests, so nothing extra is needed when hosted.

## Where things live

| File | Contents |
| --- | --- |
| `index.html` | All page text: title, authors, abstract, section prose, captions, notes, BibTeX and footer. Also the header links and the floating section header. |
| `static/js/site.js` | Interactions (comparison sliders, gallery carousel, scale explorer, PDF viewer, section header highlighting) and a few strings: method display names (`names`, top of the file), the gallery's "Top right" selector label, the Play/Pause label, the Copy BibTeX button text, and the Metrics section (`metrics`: Table 1 values, table captions and the note below the table). |
| `static/js/scenes.js` | The image list for the teaser, gallery and scale explorer: scene id, title, dataset, SR-factor label (`detail`) and one image path per method. |
| `static/css/site.css` | All styling. |
| `static/images/`, `static/videos/` | Comparison images (lossless WebP), figures, favicons, scale-sweep videos and the teaser video. |
| `static/files/terrazoom-rae-paper-compressed.pdf` | Paper with appendix, images capped at 600 dpi (15 MB). Linked from the first Paper button and the footer. |
| `static/files/terrazoom-rae-paper.pdf` | The original full-resolution PDF (42 MB), linked from "Paper, full resolution". Both open in the in-page PDF viewer. |

The two teaser viewers choose their scenes with `data-scene="…"` in `index.html`; those scenes are left out of the gallery automatically. To add a gallery example, add the image files and an entry to `scenes` in `scenes.js` with the same fields as the existing ones. Every method listed under `images` becomes selectable for that dataset.

Only files the page loads are committed. Other local working files (full-resolution PNGs in `static/images/visualizations/`, per-level scale-sweep images, older image copies and the rendered teaser video) are listed in `.gitignore`; if you start using one, remove its rule there.

## Teaser video

`tools/make_teaser_video.py` renders `static/videos/teaser-sr.mp4` (needs NumPy, Pillow and ffmpeg). The video is not currently embedded in the page.

```sh
python3 tools/make_teaser_video.py                      # uses tools/teaser-video.json
python3 tools/make_teaser_video.py --config other.json --out other.mp4
```

Each clip fades in on the Sentinel-2 input, a divider sweeps right to left to reveal the super-resolved image (the labels belong to their images, so the divider wipes across them), and the clip fades out before the next one fades in. Settings in the JSON config:

- `clips`: either `{"scene": "<id>"}` for any scene in `scenes.js` (images and labels are filled in; output GSD = 10 m / SR factor), or `{"lr": "...", "sr": "...", "lr_label": "...", "sr_label": "..."}` for any image pair. Scene clips accept `lr_label` / `sr_label` overrides (`""` hides a label, `\n` breaks a line) and `sr_method` to show another method.
- `timing`: `fade_in`, `fade_out`, `dip` (fade depth: 0.95 fades to 5% brightness, 1.0 to black), `hold_lr`, `sweep`, `hold_sr` (seconds); `crossfade` when `"transition": "crossfade"`.
- `size` (square output, default 1024), `fps`, `crf`, `labels`, `loop` (end where the video starts so it loops seamlessly), and `"direction": "diagonal"` for a corner-to-corner sweep.

## Before publishing

- When the arXiv version is out: turn the "arXiv (coming soon)" header badge and footer icon in `index.html` back into links to `https://arxiv.org/abs/<id>`, and add `eprint = {<id>}`, `archivePrefix = {arXiv}` and `primaryClass = {cs.CV}` to the BibTeX (with `url` pointing to arXiv).
- Set `og:image` to an absolute URL once the site address is known.
- Link the Code badge and footer icon when the repository is public.

## Hosting

Use GitHub Pages with the repository root as the publishing source (`.nojekyll` is included), or copy the whole directory to any static host. Relative paths also work from a subdirectory.

## Credits and license

The design follows [SplatSuRe](https://github.com/splatsure/splatsure.github.io) and [Nerfies](https://github.com/nerfies/nerfies.github.io), with four-way comparisons inspired by [RIDE-Splat](https://ridesplat.github.io/). The site code and design are licensed under [CC BY 4.0](LICENSE.md); fonts and icons are covered in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Paper content, figures and results remain the authors'.
