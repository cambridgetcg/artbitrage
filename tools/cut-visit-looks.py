#!/usr/bin/env python3
"""Cut the close views of /visit, and measure what can be measured.

The words and the places are in assets/visit/looks.json. The large pictures they are cut from are open copies kept outside the
repository; each one's address and hash is written to assets/visit/looks/credits.json, so the cutting can be done again:

  uv run --with pillow --with numpy --with opencv-python-headless python tools/cut-visit-looks.py SOURCES

SOURCES holds ID.jpg for every work that has a larger open picture. A work without one is cut from the picture on the wall, and
says so. The larger picture is laid over the one on the wall by matching points, so a place means the same place in both.
"""
import hashlib, json, sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/visit/looks'
LONGEST = 1100
DIM = {'whistler-nocturne', 'redon-flower-clouds', 'dusk'}  # low contrast: help the matcher see
lab = lambda rgb: cv2.cvtColor(np.asarray(rgb, np.uint8).reshape(-1, 1, 3), cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(np.float32)
hexed = lambda c: '#%02x%02x%02x' % tuple(round(float(v)) for v in c)


def named(rgb):
    """A plain English name from lightness, strength and hue. Rough on purpose: the hex beside it is exact."""
    l, a, b = cv2.cvtColor(np.float32([[rgb]]) / 255, cv2.COLOR_RGB2LAB)[0, 0]
    strength, hue = float(np.hypot(a, b)), float(np.degrees(np.arctan2(b, a)) % 360)
    if l < 13:
        return 'near black'
    if strength < 7:
        return 'dark grey' if l < 38 else 'grey' if l < 70 else 'pale grey' if l < 90 else 'white'
    warm = 48 <= hue < 100
    if warm:
        if l < 45:
            return 'dark brown' if l < 28 else 'brown'
        if strength > 42:
            return 'orange' if hue < 72 else 'gold'
        if strength > 26 and hue < 62 and l > 60:
            return 'salmon'
        return 'light brown' if l < 60 else 'tan' if l < 76 else 'cream'
    for top, name in ((25, 'pink'), (48, 'red'), (120, 'yellow-green'), (165, 'green'), (225, 'blue-green'), (290, 'blue'), (330, 'violet'), (361, 'pink')):
        if hue < top:
            break
    if name == 'pink' and l < 50:
        name = 'purple-brown'
    if name == 'red' and l > 62:
        name = 'pink'
    if name == 'red' and (strength < 20 or (strength < 40 and l < 60)):
        name = 'reddish brown'
    shade = 'dark ' if l < 36 else 'pale ' if l > 74 else ''
    return shade + ('greyish ' if strength < 14 else '') + name



def laid_over(wall, big, dim):
    """The affine map from the picture on the wall to the larger picture, and how well the two agree."""
    small = big.resize((wall.width, round(big.height * wall.width / big.width)), Image.LANCZOS)
    a, b = (cv2.cvtColor(np.asarray(i), cv2.COLOR_RGB2GRAY) for i in (wall, small))
    if dim:
        clahe = cv2.createCLAHE(4.0, (8, 8)); a, b = clahe.apply(a), clahe.apply(b)
    sift = cv2.SIFT_create(8000, contrastThreshold=.01 if dim else .04)
    (ka, da), (kb, db) = sift.detectAndCompute(a, None), sift.detectAndCompute(b, None)
    good = [m for m, n in cv2.BFMatcher().knnMatch(da, db, k=2) if m.distance < .75 * n.distance]
    p, q = np.float32([ka[m.queryIdx].pt for m in good]), np.float32([kb[m.trainIdx].pt for m in good])
    cv2.setRNGSeed(1)
    fit, inside = cv2.estimateAffine2D(p, q, ransacReprojThreshold=2.0)
    assert inside.sum() > 100, 'the larger picture is not of the same work'
    return fit * (big.width / wall.width), int(inside.sum())


def nudged(wall, big, corners, box):
    """One map for a whole picture can be a little out in a corner. Slide the piece over the wall picture and take the best fit."""
    x, y, w, h = (round(v * n) for v, n in zip(box, (wall.width, wall.height, wall.width, wall.height)))
    x, y = min(x, wall.width - w), min(y, wall.height - h)
    scale = (corners[:, 0].max() - corners[:, 0].min()) / w
    pad = max(8, round(.03 * wall.width))
    left, top = corners.min(0) - pad * scale
    area = big.transform((w + 2 * pad, h + 2 * pad), Image.AFFINE, (scale, 0, left, 0, scale, top), Image.BICUBIC)  # beyond the edge it is black
    grey = lambda i: cv2.GaussianBlur(cv2.cvtColor(np.asarray(i.convert('RGB')), cv2.COLOR_RGB2GRAY), (0, 0), 1)
    fit = cv2.matchTemplate(grey(area), grey(wall.crop((x, y, x + w, y + h))), cv2.TM_CCOEFF_NORMED)
    _, best, _, (dx, dy) = cv2.minMaxLoc(fit)
    here = float(fit[pad, pad])
    if best < here + .02:
        return corners, 0
    return corners + (np.array([dx, dy]) - pad) * scale, round(float(np.hypot(dx - pad, dy - pad)), 1)


def colours(picture, box, solid):
    """Every sampled point is named by itself, then the names are counted. Averaging first would stir a bright picture into grey."""
    x, y, w, h = box
    small = picture.resize((400, round(400 * picture.height / picture.width)), Image.LANCZOS)
    a, keep = np.asarray(small), np.zeros((small.height, small.width), bool)
    left, top, right, bottom = (round(v) for v in (x * small.width, y * small.height, (x + w) * small.width, (y + h) * small.height))
    keep[top:bottom, left:right] = True
    if solid:  # a solid thing on a plain ground: leave the ground and the shadow out
        mask = np.zeros(keep.shape, np.uint8); cv2.setRNGSeed(1)
        cv2.grabCut(a[:, :, ::-1].copy(), mask, (left, top, right - left, bottom - top), np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_RECT)
        keep &= np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD))
    px = a[keep][::5]
    names = np.array([named(p) for p in px])
    left = {name: px[names == name] for name in set(names)}
    while True:  # two names for what the eye would call one colour are given as the commoner of the two
        mean = {name: lab(p.mean(0)[None])[0] for name, p in left.items()}
        pairs = [(float(np.linalg.norm(mean[a] - mean[b])), a, b) for a in left for b in left if len(left[a]) > len(left[b]) or (len(left[a]) == len(left[b]) and a < b)]
        close = min(pairs, default=(99, None, None))
        if close[0] > 13:
            break
        left[close[1]] = np.concatenate([left[close[1]], left.pop(close[2])])
    names = np.concatenate([[name] * len(p) for name, p in left.items()]); px = np.concatenate(list(left.values()))
    out = [{'colour': name, 'percent': round(100 * float((names == name).mean())), 'hex': hexed(px[names == name].mean(0))} for name in sorted(set(names))]
    return sorted((c for c in out if c['percent'] >= 4), key=lambda c: -c['percent'])[:7]


def main(sources):
    looks = json.loads((ROOT / 'assets/visit/looks.json').read_text('utf-8'))
    origins = looks['large_pictures']
    OUT.mkdir(parents=True, exist_ok=True)
    credits, measured = [], {}
    for work in looks['works']:
        wall = Image.open(ROOT / work['picture']).convert('RGB')
        origin = origins.get(work['id'])
        if origin:
            path = sources / f"{work['id']}.jpg"
            assert hashlib.sha1(path.read_bytes()).hexdigest() == origin['sha1'], f'{path} is not the recorded file'
            big = Image.open(path).convert('RGB')
            if 'trim' in origin:
                big = big.crop(origin['trim']); fit = np.array([[big.width / wall.width, 0, 0], [0, big.height / wall.height, 0]]); points = None
            else:
                fit, points = laid_over(wall, big, work['id'] in DIM)
        else:
            big, fit, points = wall, np.eye(2, 3), None
        per_cm = work['pixels_per_cm']
        measured[work['id']] = {'colours': colours(wall, work['object_box'], bool(work.get('solid'))), 'looks': []}
        for n, look in enumerate(work['looks'], 1):
            x, y, w, h = look['box']
            corners = np.array([fit[:, :2] @ (u * wall.width, v * wall.height) + fit[:, 2] for u in (x, x + w) for v in (y, y + h)])
            moved = 0
            if points:
                corners, moved = nudged(wall, big, corners, look['box'])
                if moved > 5:
                    print(f"  {work['id']}-{n}: moved {moved} wall pixels to fit")
            left, top = np.maximum(0, corners.min(0)); right, bottom = np.minimum((big.width, big.height), corners.max(0))
            piece = big.crop(tuple(round(float(v)) for v in (left, top, right, bottom)))
            if max(piece.size) > LONGEST:
                piece.thumbnail((LONGEST, LONGEST), Image.LANCZOS)
            file = OUT / f"{work['id']}-{n}.jpg"
            piece.save(file, quality=84, optimize=True, progressive=True)
            covers = [round(w * wall.width / per_cm, 1), round(h * wall.height / per_cm, 1)]
            measured[work['id']]['looks'].append({'width': piece.width, 'height': piece.height, 'covers_cm': covers})
            credits.append({'file': file.name, 'work': work['id'], 'box': look['box'], 'width': piece.width, 'height': piece.height,
                            'sha256': hashlib.sha256(file.read_bytes()).hexdigest(), 'cut_from': origin['url'] if origin else work['picture'],
                            **({'matching_points': points} if points else {}), 'license': 'CC0' if not origin else origin['license']})
        print(f"{work['id']}: {len(work['looks'])} pieces, {points or ('its museum original' if origin else 'our own copy')}")
    (OUT / 'credits.json').write_text(json.dumps(credits, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    (ROOT / 'assets/visit/measured.json').write_text(json.dumps(measured, ensure_ascii=False, indent=1) + '\n', 'utf-8')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
