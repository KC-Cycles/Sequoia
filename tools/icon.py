#!/usr/bin/env python3
"""Draw the app icon: the forest (tools/icon-art.png) inside a cream squoval border, with a barbell
bent into an S standing in the gap between the trees. Run from the repository root: python3 tools/icon.py
Needs Pillow and Playwright (the same Chromium the end-to-end tests use)."""
import base64, io, math, os
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, 'icon-art.png')
OUT = os.path.join(HERE, '..', 'icons')
S = 1024
CREAM, PLATE = '#F6F0E4', '#F2A65A'
BORDER = 46   # width of the cream border
N = 5         # superellipse power: close to the shape a phone cuts icons to


def squircle(half, steps=720):
    pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        c, s = math.cos(t), math.sin(t)
        pts.append((half * math.copysign(abs(c) ** (2 / N), c), half * math.copysign(abs(s) ** (2 / N), s)))
    return pts


def inset(pts, d):
    """Move every point inward along the outline's normal, so the border is the same width all the way round."""
    out, m = [], len(pts)
    for i in range(m):
        (x0, y0), (x1, y1) = pts[i - 1], pts[(i + 1) % m]
        tx, ty = x1 - x0, y1 - y0
        L = math.hypot(tx, ty)
        out.append((pts[i][0] - ty / L * d, pts[i][1] + tx / L * d))
    return out


def path(pts):
    return 'M' + ' L'.join('%.1f %.1f' % (S / 2 + x, S / 2 + y) for x, y in pts) + 'Z'


def art_data():
    side = S - 2 * BORDER + 8
    buf = io.BytesIO()
    Image.open(ART).convert('RGB').resize((side, side), Image.LANCZOS).save(buf, 'PNG')
    return side, 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


def plates(px, py, ang, sw):
    """A barbell end at (px, py): bare bar, collar, big plate, small plate, bar tip. Local y runs outward along the bar."""
    parts = [(sw * 1.00, 14, 0, CREAM), (sw * 1.55, 20, 7, CREAM), (sw * 3.15, 44, 13, PLATE), (sw * 2.45, 34, 11, PLATE), (sw * 0.80, 26, 8, CREAM)]
    y, out = -2, ''
    for i, (ln, th, rx, col) in enumerate(parts):
        out += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s"/>' % (-ln / 2, y, ln, th, rx, col)
        y += th + (5 if i >= 1 else 0)
    return '<g transform="translate(%.1f %.1f) rotate(%.1f)">%s</g>' % (px, py, ang, out)


def barbell_s(cx=512, cy=516, r=128, sw=76, a1=-38, a2=142):
    """Two arcs make the S; each end carries plates."""
    top, bottom = (cx, cy - r), (cx, cy + r)
    p1 = (top[0] + r * math.cos(math.radians(a1)), top[1] + r * math.sin(math.radians(a1)))
    p2 = (bottom[0] + r * math.cos(math.radians(a2)), bottom[1] + r * math.sin(math.radians(a2)))
    d = 'M%.1f %.1f A%d %d 0 1 0 %d %d A%d %d 0 1 1 %.1f %.1f' % (p1[0], p1[1], r, r, cx, cy, r, r, p2[0], p2[1])
    return '<path d="%s" fill="none" stroke="%s" stroke-width="%d"/>' % (d, CREAM, sw) + plates(p1[0], p1[1], a1, sw) + plates(p2[0], p2[1], a2, sw)


def svg():
    side, data = art_data()
    off = (S - side) / 2
    outer = squircle(S / 2)
    inner = inset(outer, BORDER)
    if abs(inner[0][0]) > abs(outer[0][0]):
        inner = inset(outer, -BORDER)
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (S, S, S, S)
            + '<defs><clipPath id="in"><path d="%s"/></clipPath>' % path(inner)
            + '<radialGradient id="dusk" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#06141c" stop-opacity=".62"/><stop offset=".55" stop-color="#06141c" stop-opacity=".34"/><stop offset="1" stop-color="#06141c" stop-opacity="0"/></radialGradient>'
            + '<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="9" flood-color="#04111a" flood-opacity=".75"/></filter></defs>'
            + '<rect width="%d" height="%d" fill="%s"/>' % (S, S, CREAM)
            + '<g clip-path="url(#in)"><image href="%s" x="%.1f" y="%.1f" width="%d" height="%d"/>' % (data, off, off, side, side)
            + '<ellipse cx="512" cy="520" rx="330" ry="400" fill="url(#dusk)"/></g>'
            + '<g filter="url(#sh)">' + barbell_s() + '</g></svg>')


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': S, 'height': S}, device_scale_factor=1)
        page.set_content('<style>html,body{margin:0;background:%s}svg{display:block}</style>%s' % (CREAM, svg()))
        shot = page.screenshot()
        browser.close()
    im = Image.open(io.BytesIO(shot)).convert('RGB')
    for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180)):
        im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print('icons ok')
    return im


if __name__ == '__main__':
    main()
