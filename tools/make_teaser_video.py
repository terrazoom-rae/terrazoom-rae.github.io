#!/usr/bin/env python3
"""Render the LR -> SR teaser video from a clip list (default: tools/teaser-video.json).

Each clip fades in on the low-resolution image and a divider sweeps from the right
edge to the left to reveal the super-resolved image, then the clip fades out.
"direction": "diagonal" instead sweeps a diagonal divider (top-left to bottom-right)
from the top-right corner to the bottom-left corner.
Fades use a cosine curve and go down to (1 - timing.dip) brightness, so 0.9 dips
to 10% and 1.0 to black; timing.fade_out / timing.fade_in set their lengths. The
two images never blend. Set "transition": "crossfade" to dissolve each result
into the next input instead (timing.crossfade seconds, dimming by dip at the
midpoint). With "loop": true (default) the video ends where it starts, so it loops
seamlessly; with "loop": false it starts from and ends on black.

    python tools/make_teaser_video.py
    python tools/make_teaser_video.py --config my-clips.json --out /tmp/test.mp4

A clip is either a scene id from static/js/scenes.js (any dataset: fMoW-Sentinel,
WorldStrat or GeoSR-Bench), which fills in the Sentinel-2 input, our result and
both labels:

    {"scene": "worldstrat-2"}

or any pair of image files (paths relative to the repository root), with labels:

    {"lr": "path/to/lr.png", "sr": "path/to/sr.png",
     "lr_label": "Sentinel-2 · 10 m", "sr_label": "TerraZoom-RAE · 1.25 m (8×)"}

Scene clips accept "lr_label" / "sr_label" overrides, and "sr_method" to show a
different method's output (for example "esrgan"). Set a label to "" to hide it;
"\\n" in a label starts a second line.
Images of any size are scaled and centre-cropped to the square output.

Requires numpy, Pillow and ffmpeg (libx264).
"""
import argparse, json, math, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / 'static/webfonts/noto-sans-latin.woff2'
SOURCE_GSD = 10.0  # Sentinel-2 RGB, metres per pixel
DEFAULTS = {'output': 'static/videos/teaser-sr.mp4', 'size': 1024, 'fps': 24, 'crf': 20, 'labels': True, 'loop': True, 'transition': 'fade', 'direction': 'horizontal',
            'timing': {'fade_in': 1.0, 'fade_out': 1.0, 'dip': .9, 'crossfade': 2.0, 'hold_lr': 0, 'sweep': 5.0, 'hold_sr': 0}}


def ease(t):  # gentle sine ease: the divider gets moving quickly and settles softly
    return (1 - math.cos(math.pi * t)) / 2


def site_scenes():
    text = (ROOT / 'static/js/scenes.js').read_text()
    return {s['id']: s for s in json.loads(text[text.index('{'):text.rindex('}') + 1])['scenes']}


def gsd_text(metres):
    return f'{metres:.2f} m' if metres < 1 else f'{metres:.3g} m'


def resolve(clip, scenes):
    """Return (lr_path, sr_path, lr_label, sr_label) for one clip entry."""
    if 'scene' in clip:
        scene = scenes.get(clip['scene'])
        if scene is None:
            raise SystemExit(f"Unknown scene {clip['scene']!r}; see the ids in static/js/scenes.js")
        method = clip.get('sr_method', 'ours')
        factor = float(scene['detail'].split('×')[0])
        lr = ROOT / scene['images']['input']
        sr = ROOT / scene['images'][method]
        lr_label = f'Sentinel-2 · {SOURCE_GSD:g} m'
        # Output GSD = 10 m / SR factor (matches the fMoW region metadata; GeoSR-Bench's NAIP target is ~0.6 m).
        name = 'TerraZoom-RAE' if method == 'ours' else method
        sr_label = f'{name} · {gsd_text(SOURCE_GSD / factor)} ({factor:g}×)'
    else:
        lr, sr = ROOT / clip['lr'], ROOT / clip['sr']
        lr_label, sr_label = '', ''
    return lr, sr, clip.get('lr_label', lr_label), clip.get('sr_label', sr_label)


def load(path, size):
    with Image.open(path) as img:
        img = ImageOps.fit(img.convert('RGB'), (size, size), Image.LANCZOS)
    return np.asarray(img, dtype=np.float32)


def pill(text, size, font):
    """A rounded translucent label like the site's comparison labels (RGBA). '\n' starts a new, centred line."""
    lines = text.split('\n')
    pad_x, pad_y, gap = round(size * .55), round(size * .32), round(size * .3)
    w = max(font.getbbox(line)[2] - font.getbbox(line)[0] for line in lines) + 2 * pad_x
    h = len(lines) * size + (len(lines) - 1) * gap + 2 * pad_y
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(out)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=round(min(h, size + 2 * pad_y) * .3), fill=(17, 26, 20, 175), outline=(255, 255, 255, 60), width=1)
    for i, line in enumerate(lines):
        draw.text((w / 2, pad_y + i * (size + gap) + size / 2), line, font=font, fill=(255, 255, 255, 255), anchor='mm')
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--config', type=Path, default=ROOT / 'tools/teaser-video.json')
    p.add_argument('--out', type=Path, help='override the output path in the config')
    args = p.parse_args()
    cfg = {**DEFAULTS, **json.loads(args.config.read_text())}
    timing = {**DEFAULTS['timing'], **cfg.get('timing', {})}
    S, fps = int(cfg['size']), int(cfg['fps'])
    out_path = args.out or ROOT / cfg['output']
    scenes = site_scenes()
    clips = [resolve(clip, scenes) for clip in cfg['clips']]

    text_size = round(S * .026)
    font = ImageFont.truetype(str(FONT), text_size)
    try:
        font.set_variation_by_axes([600])
    except Exception:
        pass
    line_w, margin = max(2, round(S / 340)), round(S * .022)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{S}x{S}', '-r', str(fps), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'slow', '-crf', str(cfg['crf']), '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
                           str(out_path)], stdin=subprocess.PIPE)
    frames = lambda seconds: max(0, round(seconds * fps))
    curve = lambda u: (1 - math.cos(math.pi * u)) / 2  # cosine ease used for the sweep's partner curves

    diagonal = cfg['direction'] == 'diagonal'
    if diagonal:
        # Distance along the sweep, from the top-right corner (0) to the bottom-left corner (2S).
        yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
        along = (S - 1 - xx) + yy

    def render(lr, sr, p):
        """One frame at sweep progress p (0 = all LR, 1 = all SR), divider on top.
        Labels are already drawn onto lr and sr, so the divider sweeps across them."""
        if diagonal:
            # The divider runs top-left to bottom-right and moves from the top-right corner to the
            # bottom-left; SR is on its top-right side. Edges are anti-aliased over one pixel.
            c = 2 * S * p
            reveal = np.clip(c - along + .5, 0, 1)[..., None]
            frame = lr * (1 - reveal) + sr * reveal
            if 0 < c < 2 * S:
                dist = np.abs(along - c) / math.sqrt(2)  # perpendicular distance to the divider, px
                shade = (.35 * np.exp(-.5 * (dist / (line_w * 2)) ** 2))[..., None]
                frame = frame * (1 - shade)
                line = np.clip(line_w / 2 - dist + .5, 0, 1)[..., None]
                frame = frame * (1 - line) + 255 * line
            return frame
        x = S * (1 - p)
        xi = int(round(x))
        frame = lr.copy()
        frame[:, xi:] = sr[:, xi:]
        img = Image.fromarray(frame.astype(np.uint8))
        if 0 < xi < S:  # divider: soft shadow plus a white line
            shadow = Image.new('L', (S, S), 0)
            ImageDraw.Draw(shadow).rectangle((xi - line_w * 2, 0, xi + line_w * 2, S), fill=90)
            img.paste((0, 0, 0), mask=shadow.filter(ImageFilter.GaussianBlur(line_w * 1.5)))
            ImageDraw.Draw(img).rectangle((xi - line_w // 2, 0, xi - line_w // 2 + line_w - 1, S), fill=(255, 255, 255))
        return np.asarray(img, dtype=np.float32)

    def stamp(image, text, side):
        """Draw a label onto one image (bottom left for LR, bottom right for SR)."""
        if not (cfg['labels'] and text):
            return image
        label = pill(text, text_size, font)
        x = margin if side == 'left' else S - margin - label.width
        out = Image.fromarray(image.astype(np.uint8))
        out.paste(label, (x, S - margin - label.height), label)
        return np.asarray(out, dtype=np.float32)

    def clip_frames(lr_path, sr_path, lr_label, sr_label):
        """Frames of one clip without transitions: optional LR hold, the sweep, optional SR hold."""
        lr = stamp(load(lr_path, S), lr_label, 'left')
        sr = stamp(load(sr_path, S), sr_label, 'right')
        start, end = render(lr, sr, 0), render(lr, sr, 1)
        count = frames(timing['sweep'])

        def body():  # streamed, so only the first and last frames of each clip stay in memory
            for _ in range(frames(timing['hold_lr'])):
                yield start
            for i in range(count):
                yield render(lr, sr, ease((i + 1) / count))
            for _ in range(frames(timing['hold_sr'])):
                yield end
        return start, end, body

    def write(rgb):
        ff.stdin.write(np.clip(rgb, 0, 255).astype(np.uint8).tobytes())

    def crossfade(a, b):
        """Dissolve frame a into frame b, dimming by `dip` at the midpoint; ends exactly on b."""
        n = frames(timing['crossfade'])
        for j in range(1, n + 1):
            u = curve(j / n)
            write(((1 - u) * a + u * b) * (1 - timing['dip'] * math.sin(math.pi * j / n)))
        return n

    def fade_out(frame, depth):
        """Dim one image to (1 - depth) brightness on a cosine curve; the last frame sits at the floor."""
        n = frames(timing['fade_out'])
        for j in range(1, n + 1):
            write(frame * (1 - depth * curve(j / n)))
        return n

    def fade_in(frame, depth):
        """Brighten one image from (1 - depth) on a cosine curve; the first frame sits at the floor."""
        n = frames(timing['fade_in'])
        for j in range(n):
            write(frame * (1 - depth * (1 - curve(j / n))))
        return n

    # "fade" (default): each image fades on its own, down to the dip and back up, with no blending.
    # "crossfade": the result dissolves into the next input, dimming by `dip` at the midpoint.
    blend = cfg['transition'] == 'crossfade'
    dip = float(timing['dip'])
    total = 0
    rendered = [clip_frames(*clip) for clip in clips]
    for k, (start, end, body) in enumerate(rendered):
        if k == 0 and not (blend and cfg['loop']):
            # Video start: from the dip when looping (the end fades to the same level), else from black.
            total += fade_in(start, dip if cfg['loop'] else 1.0)
        for rgb in body():
            write(rgb)
            total += 1
        following = rendered[k + 1][0] if k + 1 < len(rendered) else (rendered[0][0] if cfg['loop'] else None)
        if following is None:
            total += fade_out(end, 1.0)  # non-looping video ends on black
        elif blend:
            total += crossfade(end, following)
        else:
            total += fade_out(end, dip)
            if k + 1 < len(rendered):
                total += fade_in(following, dip)
    ff.stdin.close()
    if ff.wait():
        raise SystemExit('ffmpeg failed')
    seconds = total / fps
    print(f'wrote {out_path} ({len(clips)} clips, {seconds:g} s)')


if __name__ == '__main__':
    main()
