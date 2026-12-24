"""Cuts a page scan into staff systems and marks each notehead with the pitch it measures.
Run: uv run -q --with opencv-python-headless --with numpy python3 systems.py <page.png> <outdir>"""
import sys, json
from pathlib import Path
import cv2, numpy as np

page, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
gray = cv2.imread(str(page), cv2.IMREAD_GRAYSCALE)
ink = (gray < 140).astype(np.uint8)
H, W = ink.shape
LETTERS = "CDEFGAB"

def staff_rows(x0, x1, need):
    long = cv2.morphologyEx(ink[:, x0:x1], cv2.MORPH_OPEN, np.ones((1, max(25, (x1 - x0) // 12)), np.uint8))
    profile = long.sum(axis=1) / (x1 - x0)
    rows = np.where(profile > need)[0]
    groups = np.split(rows, np.where(np.diff(rows) > 3)[0] + 1) if len(rows) else []
    return [float(np.average(g, weights=profile[g])) for g in groups if len(g)]

def staves(x0, x1, need=0.45):
    rows, found, i = staff_rows(x0, x1, need), [], 0
    while i + 4 < len(rows):
        five = rows[i:i + 5]
        gaps = np.diff(five)
        if gaps.max() - gaps.min() < 0.35 * gaps.mean() and 12 < gaps.mean() < 45:
            found.append(five); i += 5
        else: i += 1
    return found

strips = [(int(W * a), int(W * (a + 0.16))) for a in np.arange(0.06, 0.8, 0.07)]
votes = [(0.5 * (a + b), five) for a, b in strips for five in staves(a, b)]
systems = []
for x, five in sorted(votes, key=lambda v: v[1][2]):
    for s in systems:
        if abs(np.mean([f[2] for _, f in s]) - five[2]) < 60: s.append((x, five)); break
    else: systems.append([(x, five)])
systems = [s for s in systems if len(s) >= 2]
print(f"{page.parent.name}:{page.stem} {len(systems)} systems")

index = []
for n, votes in enumerate(systems):
    xs = np.array([x for x, _ in votes]); lines = np.array([f for _, f in votes])
    fits = [np.polyfit(xs, lines[:, k], 1 if len(set(xs)) > 2 else 0) for k in range(5)]
    at = lambda x: [float(np.polyval(f, x)) for f in fits]
    space = float(np.mean(np.diff(np.array([at(W / 2)])))) 
    top, bottom = min(at(0)[0], at(W)[0]), max(at(0)[4], at(W)[4])
    y0 = max(0, int(top - 7.2 * space)); y1 = min(H, int(bottom + 4.6 * space))
    region = ink[y0:y1].copy()
    thick = 0
    for k in range(5):
        for x in range(0, W):
            y = int(round(np.polyval(fits[k], x))) - y0
            lo = hi = None
            for yy in range(max(0, y - 4), min(region.shape[0], y + 5)):
                if region[yy, x]: lo = yy if lo is None else lo; hi = yy
            if lo is not None:
                a = lo
                while a > 0 and region[a - 1, x]: a -= 1
                b = hi
                while b < region.shape[0] - 1 and region[b + 1, x]: b += 1
                if b - a + 1 <= 7: region[a:b + 1, x] = 0
    closed = cv2.morphologyEx(region, cv2.MORPH_CLOSE, np.ones((5, 3), np.uint8))
    contours, tree = cv2.findContours(closed, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    filled = closed.copy(); holes = np.zeros_like(closed)
    if tree is not None:
        for c, h in zip(contours, tree[0]):
            if h[3] >= 0 and cv2.contourArea(c) < 1.3 * space * space:
                cv2.drawContours(filled, [c], -1, 1, -1); cv2.drawContours(holes, [c], -1, 1, -1)
    kw, kh = int(space * 0.95) | 1, int(space * 0.62) | 1
    kernel = cv2.warpAffine(cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kw, kh)), cv2.getRotationMatrix2D((kw / 2, kh / 2), 18, 1), (kw, kh))
    heads = cv2.morphologyEx(filled, cv2.MORPH_OPEN, kernel)
    count, labels, stats, centres = cv2.connectedComponentsWithStats(heads)
    notes = []
    for c in range(1, count):
        x, y, w, h, area = stats[c]
        cx, cy = centres[c]
        if not (0.8 * space < w < 2.3 * space and 0.5 * space < h < 1.75 * space): continue
        L = at(cx)
        step = (L[4] - (cy + y0)) / ((L[4] - L[0]) / 8)
        if step < -9 or step > 17: continue
        nearest = round(step)
        pitch = 30 + nearest
        hollow = holes[y:y + h, x:x + w].sum() > 0.12 * area
        notes.append((cx, cy, f"{LETTERS[pitch % 7]}{pitch // 7}", abs(step - nearest), hollow))
    notes.sort()
    crop = cv2.cvtColor(gray[y0:y1], cv2.COLOR_GRAY2BGR)
    legend = np.full((int(1.6 * space) + 6, W, 3), 255, np.uint8)
    scale = space / 30
    for i, (cx, cy, pitch, off, hollow) in enumerate(notes):
        colour = (0, 0, 220) if off < 0.3 else (0, 140, 255)
        cv2.circle(crop, (int(cx), int(cy)), 4, colour, -1)
        cv2.putText(legend, pitch + ("o" if hollow else "") + ("?" if off >= 0.3 else ""), (int(cx - space * 0.7), int(space * (0.75 + 0.75 * (i % 2)))), cv2.FONT_HERSHEY_SIMPLEX, scale, colour, 2, cv2.LINE_AA)
    clean = cv2.cvtColor(gray[y0:y1], cv2.COLOR_GRAY2BGR)
    half = W // 2
    for side, (a, b) in enumerate(((0, half + int(3 * space)), (half - int(3 * space), W))):
        cv2.imwrite(str(out / f"s{n + 1}{'ab'[side]}.png"), np.vstack([clean[:, a:b], crop[:, a:b], legend[:, a:b]]))
    cv2.imwrite(str(out / f"s{n + 1}.png"), clean)
    index.append({"system": n + 1, "top": y0, "bottom": y1, "space": round(space, 1), "heads": [f"{int(x)}:{p}{'o' if h else ''}{'?' if o >= 0.3 else ''}" for x, _, p, o, h in notes]})
    print(f"  s{n + 1}", " ".join(index[-1]["heads"]))
(out / "index.json").write_text(json.dumps(index, indent=1))
