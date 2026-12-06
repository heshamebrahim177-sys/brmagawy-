#!/usr/bin/env python3
"""Motion-graphics intro: 1080x1920 @30fps, neon on dark, Arabic type.
Shape layer is drawn at half res with a glow pass, type at full res."""
import math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
HW, HH = W // 2, H // 2
DUR = 32.0
NF = int(DUR * FPS)

FB = '/tmp/fonts/'
F_BLACK = FB + 'Cairo-Black.ttf'
F_BOLD = FB + 'Cairo-Bold.ttf'
F_MED = FB + 'Cairo-Medium.ttf'

BG = (5, 6, 11)
WHITE = (240, 246, 255)
CYAN = (46, 230, 255)
VIOLET = (139, 92, 246)
PINK = (255, 80, 165)
MUTED = (178, 190, 214)

TRANS = [4.0, 12.0, 22.0]
HITS = [0.55, 4.35, 12.35, 22.5]


def clamp(x, a=0.0, b=1.0):
    return a if x < a else (b if x > b else x)


def eo(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def eio(x):
    x = clamp(x)
    return 3 * x * x - 2 * x * x * x


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def gauss(t, c, w):
    return math.exp(-((t - c) / w) ** 2)


class Cam:
    __slots__ = ('z', 'px', 'py')

    def __init__(self, zoom=1.0, px=0.0, py=0.0):
        self.z = zoom
        self.px = px
        self.py = py

    def xy(self, x, y):
        return (HW / 2 + x * self.z + self.px, HH / 2 + y * self.z + self.py)

    def rr(self, r):
        return r * self.z


def _f(col, a):
    return (col[0], col[1], col[2], int(255 * clamp(a)))


def arc(d, cam, r, w, col, a, a0, a1):
    if a <= 0.004 or abs(a1 - a0) < 1:
        return
    x, y = cam.xy(0, 0)
    rr = cam.rr(r)
    if rr < 2:
        return
    d.arc([x - rr, y - rr, x + rr, y + rr], a0, a1, fill=_f(col, a),
          width=max(1, int(cam.rr(w))))


def dot(d, cam, x, y, r, col, a):
    if a <= 0.004:
        return
    x, y = cam.xy(x, y)
    rr = cam.rr(r)
    if rr < 0.6:
        return
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=_f(col, a))


def seg(d, cam, x1, y1, x2, y2, w, col, a, prog=1.0):
    if a <= 0.004 or prog <= 0.001:
        return
    x1, y1 = cam.xy(x1, y1)
    x2, y2 = cam.xy(x2, y2)
    x2 = x1 + (x2 - x1) * prog
    y2 = y1 + (y2 - y1) * prog
    d.line([x1, y1, x2, y2], fill=_f(col, a), width=max(1, int(cam.rr(w))))


def poly(d, cam, pts, w, col, a, prog=1.0, closed=False):
    if a <= 0.004 or prog <= 0.001:
        return
    P = [cam.xy(x, y) for x, y in pts]
    if closed:
        P = P + [P[0]]
    segs = []
    total = 0.0
    for i in range(len(P) - 1):
        L = math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])
        segs.append(L)
        total += L
    if total <= 0:
        return
    want = total * prog
    for i in range(len(P) - 1):
        if want <= 0:
            break
        L = segs[i]
        f = 1.0 if want >= L else want / L
        x1, y1 = P[i]
        x2, y2 = P[i + 1]
        d.line([x1, y1, x1 + (x2 - x1) * f, y1 + (y2 - y1) * f],
               fill=_f(col, a), width=max(1, int(cam.rr(w))))
        want -= L


def ngon(n, r, rot=0.0, sx=1.0, sy=1.0):
    return [(math.cos(rot + 2 * math.pi * i / n) * r * sx,
             math.sin(rot + 2 * math.pi * i / n) * r * sy) for i in range(n)]


def ellipse_pts(cx, cy, rx, ry, n=72, rot=0.0):
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, y = math.cos(a) * rx, math.sin(a) * ry
        out.append((cx + x * math.cos(rot) - y * math.sin(rot),
                    cy + x * math.sin(rot) + y * math.cos(rot)))
    return out


_rng = np.random.default_rng(11)


class Part:
    __slots__ = ('ang', 'rad', 'sp', 'size', 'ph', 'col', 'ell', 'sw')

    def __init__(self, rmin, rmax, spd=0.25):
        self.ang = _rng.uniform(0, 2 * math.pi)
        self.rad = _rng.uniform(rmin, rmax)
        self.sp = _rng.uniform(-1, 1) * spd
        self.size = _rng.uniform(1.5, 4.4)
        self.ph = _rng.uniform(0, 6.283)
        self.col = [CYAN, VIOLET, WHITE, PINK][int(_rng.integers(0, 4))]
        self.ell = _rng.uniform(1.0, 1.5)
        self.sw = _rng.uniform(0.3, 0.7)


PA = [Part(120, 700, 0.22) for _ in range(110)]
PD = [Part(230, 520, 0.18) for _ in range(90)]
PB = [Part(200, 760, 0.10) for _ in range(60)]


def draw_parts(d, cam, parts, t, kick=0.0, trail=0.10, a_mul=1.0):
    for p in parts:
        a = p.ang + p.sp * t * 2 * math.pi
        r = p.rad + 34 * math.sin(t * p.sw * 2 + p.ph) + kick * p.rad * 0.16
        x, y = math.cos(a) * r, math.sin(a) * r * p.ell
        a2 = a - trail
        r2 = r + 26
        seg(d, cam, math.cos(a2) * r2, math.sin(a2) * r2 * p.ell, x, y, 1.8,
            p.col, 0.45 * a_mul, 1.0)
        dot(d, cam, x, y, p.size, p.col, 0.95 * a_mul)


def camera(t):
    if t < 4.0:
        cam = Cam(1.26 - 0.26 * eo(t / 2.2))
    elif t < 12.0:
        lt = t - 4.0
        cam = Cam(1.02 + 0.05 * math.sin(lt * 0.35), -80 + 160 * (lt / 8.0), -12)
    elif t < 22.0:
        lt = t - 12.0
        cam = Cam(1.0 + 0.12 * (lt / 10.0), 0, 14 - 28 * (lt / 10.0))
    else:
        lt = t - 22.0
        cam = Cam(1.10 - 0.10 * eo(lt / 3.0))
    for T in TRANS:
        cam.z *= 1 + 0.12 * gauss(t, T, 0.10)
    return cam


def kick_at(t):
    k = 0.0
    for h in HITS:
        if t >= h:
            k += 1.6 * math.exp(-(t - h) / 0.35)
    return k


def shapes(t):
    img = Image.new('RGB', (HW, HH), (0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    cam = camera(t)
    kick = kick_at(t)

    if t < 4.0:
        lt = t
        draw_parts(d, cam, PA, lt, kick, 0.10, clamp(lt / 0.5))
        for k, (rr_, dirn, col) in enumerate([(300, 1, CYAN), (372, -1, VIOLET),
                                              (444, 1, CYAN)]):
            p0 = clamp((lt - 0.18 - k * 0.16) / 0.85)
            if p0 <= 0:
                continue
            sw = 320 * eo(p0)
            a0 = -90 if dirn > 0 else 90
            arc(d, cam, rr_, 5, col, 0.9, min(a0, a0 + dirn * sw),
                max(a0, a0 + dirn * sw))
        for i in range(44):
            ang = math.radians(i * (360 / 44) + lt * 30)
            r1 = 470 + 14 * math.sin(lt * 3.4 + i * 0.45)
            seg(d, cam, math.cos(ang) * 452, math.sin(ang) * 452,
                math.cos(ang) * r1, math.sin(ang) * r1, 2.2, CYAN, 0.55)
        for h in (0.55, 1.75):
            bt = lt - h
            if 0 < bt < 1.2:
                p = bt / 1.2
                arc(d, cam, 110 + 600 * eo(p), 10 * (1 - p) + 1.5, WHITE,
                    0.95 * (1 - p) ** 1.3, 0, 360)
        for i in range(3):
            ang = lt * 1.9 + i * 2.094
            dot(d, cam, math.cos(ang) * 300, math.sin(ang) * 300, 6, PINK, 0.9)

    elif t < 12.0:
        lt = t - 4.0
        draw_parts(d, cam, PB, lt, kick * 0.6, 0.14, 0.55)
        for gy in range(-3, 4):
            for gx in range(-3, 4):
                off = lt * 26
                x = ((gx * 150 + off * 0.7 + 800) % 1600) - 800
                y = gy * 150 + 40 * math.sin(lt * 0.9 + gx * 0.7)
                s = 26 + 7 * math.sin(lt * 1.7 + (gx + gy) * 0.6)
                a = 0.12 + 0.12 * (0.5 + 0.5 * math.sin(lt * 1.3 + gx * 0.5 + gy * 0.4))
                poly(d, cam, [(x - s, y - s), (x + s, y - s), (x + s, y + s),
                              (x - s, y + s)], 2.2, CYAN, a, 1.0, True)
        for k, (cx, cy, rr_, rot0, col) in enumerate([(-330, -300, 150, 0.0, VIOLET),
                                                     (330, 330, 175, 1.0, CYAN)]):
            p = eo((lt - k * 0.35) / 1.2)
            poly(d, cam, [(cx + x, cy + y) for x, y in
                          ngon(3, rr_ * (0.85 + 0.15 * p), rot0 + lt * 0.6)],
                 4, col, 0.6 * p, p, True)
        for i in range(3):
            ang = lt * 1.7 + i * 2.094
            dot(d, cam, math.cos(ang) * 260, -420 + math.sin(ang) * 110, 8, CYAN, 0.95)
        p = eo((lt - 0.9) / 3.2)
        if p > 0:
            seg(d, cam, 380, 230, -380, 230, 3, VIOLET, 0.85, p)
            for i in range(4):
                np_ = clamp((lt - 1.1 - i * 0.85) / 0.3)
                if np_ <= 0:
                    continue
                x = 350 - i * 233
                dot(d, cam, x, 230, 10 * np_, CYAN, 1.0)
                dot(d, cam, x, 230, 26 * np_, CYAN, 0.22)
        mp = eo((lt - 0.35) / 1.1)
        if mp > 0:
            amp = 0.5 + 0.5 * math.sin(lt * 0.75 - 1.2)
            Rm = 190 * mp
            rotm = -lt * 0.6
            pts = []
            for i in range(144):
                a = 2 * math.pi * i / 144
                rr2 = Rm * (1.0 + 0.17 * amp * math.cos(6 * a + rotm))
                pts.append((math.cos(a + rotm) * rr2, -448 + math.sin(a + rotm) * rr2))
            poly(d, cam, pts, 5.0, PINK, 0.8, 1.0, True)
            for j in range(6):
                a = rotm + j * math.pi / 3
                dot(d, cam, math.cos(a) * Rm, -448 + math.sin(a) * Rm, 7, CYAN, 0.85)
        sx = -760 + (lt % 3.6) / 3.6 * 1520
        seg(d, cam, sx - 70, -1000, sx + 70, 1000, 120, CYAN, 0.055)
        for i in range(5):
            ang = lt * 1.1 + i * 1.257
            rr_ = 500 + 30 * math.sin(lt * 1.4 + i)
            dot(d, cam, math.cos(ang) * rr_, math.sin(ang) * rr_ * 1.3, 5, PINK, 0.7)

    elif t < 22.0:
        lt = t - 12.0
        draw_parts(d, cam, PB, lt, kick * 0.5, 0.14, 0.4)
        cx, cy, R = 0, -80, 300
        rot = lt * 0.85
        for i in range(5):
            ph = rot + i * math.pi / 5
            wfac = abs(math.cos(ph)) * 0.96 + 0.04
            poly(d, cam, [(cx + math.cos(a) * R * wfac, cy + math.sin(a) * R)
                          for a in np.linspace(0, 2 * math.pi, 64)], 2.0, CYAN,
                 0.26 + 0.22 * wfac, 1.0, True)
        for j in range(1, 4):
            lat = -math.pi / 2 + j * math.pi / 4
            rr_ = R * math.cos(lat)
            yy = cy + R * math.sin(lat)
            poly(d, cam, [(cx + math.cos(a) * rr_, yy + math.sin(a) * rr_ * 0.24)
                          for a in np.linspace(0, 2 * math.pi, 64)], 2.0, VIOLET,
                 0.3, 1.0, True)
        for i in range(40):
            phi = math.acos(1 - 2 * (i + 0.5) / 40)
            th = math.pi * (1 + 5 ** 0.5) * i
            x0 = math.sin(phi) * math.cos(th + rot)
            y0 = math.cos(phi)
            z0 = math.sin(phi) * math.sin(th + rot)
            dep = 0.5 + 0.5 * z0
            dot(d, cam, cx + x0 * R, cy + y0 * R, 2.0 + 4.5 * dep, WHITE, 0.25 + 0.7 * dep)
        for k, (rr_, sp, col) in enumerate([(392, 1.0, CYAN), (440, -1.4, VIOLET),
                                            (486, 0.7, PINK)]):
            a0 = (lt * sp * 64 + k * 40) % 360
            arc(d, cam, rr_, 4, col, 0.55, a0, a0 + 105)
            arc(d, cam, rr_, 4, col, 0.55, a0 + 180, a0 + 285)
        for i in range(3):
            ang = lt * 1.5 + i * 2.094
            ex, ey = math.cos(ang) * 470, math.sin(ang) * 300
            dot(d, cam, ex, ey, 9, CYAN, 1.0)
            seg(d, cam, math.cos(ang - 0.18) * 470, math.sin(ang - 0.18) * 300,
                ex, ey, 2.0, CYAN, 0.4)
        rp = eo((lt - 1.6) / 4.2)
        if rp > 0:
            seg(d, cam, 440, -170, 440, 250, 3, VIOLET, 0.8, rp)
            for i in range(3):
                np_ = clamp((lt - 2.2 - i * 1.05) / 0.3)
                if np_ <= 0:
                    continue
                yy = -100 + i * 105
                dot(d, cam, 440, yy, 9 * np_, CYAN, 1.0)
                dot(d, cam, 440, yy, 24 * np_, CYAN, 0.25)
                seg(d, cam, 440, yy, 400, yy, 2, CYAN, 0.5 * np_)

    else:
        lt = t - 22.0
        draw_parts(d, cam, PD, lt, kick, 0.12, 1.0)
        p = eo(lt / 1.3)
        arc(d, cam, 300, 6, CYAN, 0.9, -90, -90 + 360 * p)
        arc(d, cam, 258, 2.5, VIOLET, 0.5 * p, 0, 360)
        for k in range(3):
            ph = (lt * 0.5 + k / 3.0) % 1.0
            arc(d, cam, 300 + 170 * ph, 3, CYAN, 0.55 * (1 - ph) ** 1.4, 0, 360)
        for i in range(48):
            ang = math.radians(i * 7.5 + lt * 12)
            r1 = 330 + 14 * (0.5 + 0.5 * math.sin(lt * 3 + i * 0.5))
            seg(d, cam, math.cos(ang) * 318, math.sin(ang) * 318,
                math.cos(ang) * r1, math.sin(ang) * r1, 2.0, CYAN, 0.45)
        for i in range(4):
            ang = -lt * 0.8 + i * 1.5708
            poly(d, cam, [(math.cos(ang + j * 0.13) * 540, math.sin(ang + j * 0.13) * 540)
                          for j in range(4)], 3, VIOLET, 0.35, 1.0)
        end_fade = 1.0 - clamp((lt - 9.2) / 0.8)
        if end_fade < 1.0:
            d.rectangle([0, 0, HW, HH], fill=(0, 0, 0, int(255 * (1 - end_fade) * 0.85)))
    return img


# ------------------------------------------------------------------ background
LW, LH = 135, 240
_yy, _xx = np.mgrid[0:LH, 0:LW].astype(np.float32)
_xx /= LW
_yy /= LH
VIG = None
NOISE = None
DIST = None


def build_static():
    global VIG, NOISE
    gx = (_xx - 0.5) * 2
    gy = (_yy - 0.5) * 2
    v = np.clip(1.0 - 0.44 * (gx ** 2 + gy ** 2) ** 0.9, 0.16, 1.0).astype(np.float32)
    VIG = np.asarray(Image.fromarray((v * 255).astype(np.uint8)).resize((W, H),
                     Image.BICUBIC)).astype(np.float32)[..., None] / 255.0
    rng = np.random.default_rng(7)
    NOISE = [rng.normal(0, 1, (H, W, 1)).astype(np.float32) for _ in range(6)]
    global DIST
    _y2, _x2 = np.mgrid[0:H, 0:W].astype(np.float32)
    DIST = np.sqrt((_x2 - W / 2) ** 2 + (_y2 - H / 2) ** 2).astype(np.float32)


def background(t):
    base = np.array(BG, dtype=np.float32)[None, None, :] * np.ones((LH, LW, 1), np.float32)
    b1x = 0.30 + 0.12 * math.sin(t * 0.24)
    b1y = 0.24 + 0.07 * math.cos(t * 0.18)
    b2x = 0.72 + 0.10 * math.cos(t * 0.20 + 1.1)
    b2y = 0.78 + 0.08 * math.sin(t * 0.16 + 0.6)
    d1 = ((_xx - b1x) ** 2 + (_yy - b1y) ** 2) / 0.055
    d2 = ((_xx - b2x) ** 2 + (_yy - b2y) ** 2) / 0.075
    base += np.exp(-d1)[..., None] * np.array(CYAN, np.float32) * 0.15
    base += np.exp(-d2)[..., None] * np.array(VIOLET, np.float32) * 0.17
    s0 = 0.05 + 0.5 * ((t * 0.06) % 1.0)
    diag = (_xx * 0.72 + _yy * 0.55)
    base += np.exp(-((diag - s0) ** 2) / 0.006)[..., None] * np.array(CYAN, np.float32) * 0.07
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    fr = np.asarray(img).astype(np.float32) * VIG
    fr[::96, :, :] += 3.0
    fr[:, ::96, :] += 3.0
    return fr


# ------------------------------------------------------------------ type
E = []


def fit_size(text, path, size, maxw):
    s = size
    d = ImageDraw.Draw(Image.new('L', (8, 8)))
    while s > 20:
        f = ImageFont.truetype(path, int(s))
        b = d.textbbox((0, 0), text, font=f, direction='rtl', language='ar')
        if b[2] - b[0] <= maxw:
            return s
        s -= 2
    return s


def make_patch(text, path, size, core, glow_color, glow_radius=30, glow_gain=1.0, maxw=900):
    size = fit_size(text, path, size, maxw)
    f = ImageFont.truetype(path, int(size))
    pad = int(glow_radius * 3) + 20
    cw, ch = int(size * max(4, len(text)) + pad * 2), int(size * 3 + pad * 2)
    mask = Image.new('L', (cw, ch), 0)
    ImageDraw.Draw(mask).text((cw // 2, ch // 2), text, font=f, fill=255, anchor='mm',
                              direction='rtl', language='ar')
    bb = mask.getbbox()
    x0 = max(0, bb[0] - pad)
    y0 = max(0, bb[1] - pad)
    x1 = min(cw, bb[2] + pad)
    y1 = min(ch, bb[3] + pad)
    m = mask.crop((x0, y0, x1, y1))
    rgba = np.zeros((m.size[1], m.size[0], 4), np.uint8)
    rgba[..., 0] = core[0]
    rgba[..., 1] = core[1]
    rgba[..., 2] = core[2]
    rgba[..., 3] = np.asarray(m)
    g = np.asarray(m.filter(ImageFilter.GaussianBlur(glow_radius))).astype(np.float32) / 255.0
    glow = g[..., None] * np.array(glow_color, np.float32) * glow_gain
    return rgba, glow


def add(key, text, path, size, y, core, gcol, start, end, gr=30, gg=1.0, rise=26,
        din=0.5, maxw=900, scin=(0.94, 1.0)):
    rgba, glow = make_patch(text, path, size, core, gcol, gr, gg, maxw)
    E.append(dict(key=key, rgba=rgba, glow=glow, y=y, start=start, end=end, rise=rise,
                  din=din, scin=scin))


add('a1', 'برمجاوي', F_BLACK, 208, 890, WHITE, CYAN, 0.35, 3.95, 34, 1.4, 0, 0.6, 900,
    (0.88, 1.0))
add('a3', 'برمجة بالعربي، من الصفر', F_MED, 62, 1214, MUTED, VIOLET, 1.35, 3.95, 22, 0.8, 18)
add('b0', 'أنا هشام', F_BOLD, 60, 700, CYAN, CYAN, 4.35, 11.75, 22, 0.95, 18)
add('b1', 'بشرح البرمجة', F_BLACK, 112, 862, WHITE, CYAN, 5.05, 11.75, 30, 1.1, 24)
add('b2', 'من الصفر', F_BLACK, 112, 1012, WHITE, CYAN, 5.85, 11.75, 30, 1.1, 24)
add('b3', 'على يوتيوب وانستجرام', F_MED, 70, 1190, MUTED, VIOLET, 6.9, 11.75, 22, 0.8, 18)
add('c0', 'وأنا إنستنكت', F_BOLD, 60, 636, CYAN, CYAN, 12.35, 21.8, 22, 0.95, 18)
add('c1', 'مش بس بجاوب', F_BLACK, 104, 800, WHITE, CYAN, 12.95, 21.8, 30, 1.1, 24)
add('c2', 'بشتغل معاك', F_BLACK, 104, 942, WHITE, CYAN, 13.75, 21.8, 30, 1.1, 24)
add('c3', 'بجهز الفيديوهات', F_MED, 70, 1118, MUTED, VIOLET, 14.9, 21.8, 22, 0.8, 18)
add('c4', 'وأرفعها على القناة', F_MED, 70, 1212, MUTED, VIOLET, 15.95, 21.8, 22, 0.8, 18)
add('c5', 'وأتابع الأرقام كل يوم', F_MED, 70, 1306, MUTED, VIOLET, 17.0, 21.8, 22, 0.8, 18)
add('d1', 'برمجاوي', F_BLACK, 196, 838, WHITE, CYAN, 22.5, 32.4, 34, 1.4, 0, 0.6, 900,
    (0.90, 1.0))
add('d3', 'تابعني على يوتيوب وانستجرام', F_MED, 68, 1162, MUTED, VIOLET, 23.6, 32.4, 22, 0.8, 18)

TL = Image.new('RGBA', (W, H), (0, 0, 0, 0))
GLOWC = Image.new('RGB', (W, H), (0, 0, 0))


def est(e, t):
    if t < e['start'] or t > e['end']:
        return None
    p = (t - e['start']) / e['din']
    a = eo(p)
    y = e['y'] + e['rise'] * (1 - eo(p))
    s0, s1 = e['scin']
    sc = s0 + (s1 - s0) * eo(p)
    po = (e['end'] - t) / 0.35
    if po < 1.0:
        a *= clamp(po)
    return a, y, sc


def type_layer(t):
    TL.paste((0, 0, 0, 0), (0, 0, W, H))
    any_ = False
    for e in E:
        st = est(e, t)
        if st is None:
            continue
        a, y, sc = st
        if a <= 0.004:
            continue
        rgba = e['rgba']
        if abs(sc - 1.0) > 1e-4:
            hh = max(1, int(rgba.shape[0] * sc))
            ww = max(1, int(rgba.shape[1] * sc))
            rgba = np.asarray(Image.fromarray(rgba).resize((ww, hh), Image.LANCZOS))
        if a < 0.999:
            rgba = rgba.copy()
            rgba[..., 3] = (rgba[..., 3].astype(np.float32) * a).astype(np.uint8)
        im = Image.fromarray(rgba)
        TL.paste(im, (int(W / 2 - rgba.shape[1] / 2), int(y - rgba.shape[0] / 2)), im)
        any_ = True
    if not any_:
        return None
    return TL


# ------------------------------------------------------------------ frame
def render_frame(t):
    fr = background(t)
    sm = shapes(t)
    g = sm.filter(ImageFilter.GaussianBlur(13))
    a1 = np.asarray(sm).astype(np.float32)
    a2 = np.asarray(g).astype(np.float32)
    lay = np.clip(a1 + a2 * 0.95, 0, 255).astype(np.uint8)
    lay = np.asarray(Image.fromarray(lay).resize((W, H), Image.BILINEAR)).astype(np.float32)
    fr += lay
    tl = type_layer(t)
    if tl is not None:
        arr = np.asarray(tl).astype(np.float32)
        al = (arr[..., 3:4] / 255.0)
        fr *= (1.0 - al)
        fr += arr[..., :3] * al
    # transition streak + flash
    for T in TRANS:
        dt = t - T
        if abs(dt) < 0.32:
            pos = W / 2 + dt / 0.32 * W * 0.9
            xs = np.arange(W, dtype=np.float32)
            band = np.exp(-((xs - pos) / 55.0) ** 2) * (1 - abs(dt) / 0.32)
            fr += band[None, :, None] * np.array(WHITE, np.float32) * 0.35
        f = 0.20 * gauss(t, T, 0.055)
        if f > 0.002:
            fr += np.array(WHITE, np.float32)[None, None, :] * f
    rad = None
    for T in TRANS:
        dt = t - T
        if -0.24 < dt < 0.0:
            k = 1.0 - clamp(-dt / 0.24)
            v = 1520.0 * (k ** 1.35)
            rad = v if rad is None else min(rad, v)
        elif 0.0 <= dt < 0.52:
            v = 1520.0 * eo(dt / 0.52)
            rad = v if rad is None else min(rad, v)
    if rad is not None:
        fr *= np.clip((rad - DIST) / 24.0, 0.0, 1.0)[..., None]
        ring = np.exp(-((DIST - rad) / 15.0) ** 2)
        fr += ring[..., None] * np.array(CYAN, np.float32) * 1.05
    fr += NOISE[int(t * FPS) % len(NOISE)] * 2.2
    return np.clip(fr, 0, 255).astype(np.uint8)


def main():
    build_static()
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        os.makedirs('/tmp/pv', exist_ok=True)
        for ts in [float(x) for x in sys.argv[2:]]:
            Image.fromarray(render_frame(ts)).save('/tmp/pv/f_%05.2f.png' % ts)
            print('saved', ts, flush=True)
        return
    out = sys.argv[1]
    start = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    end = int(sys.argv[3]) if len(sys.argv) > 3 else NF
    cmd = ['ffmpeg', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
           '-crf', '18', '-pix_fmt', 'yuv420p', '-tune', 'animation', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)
    for i in range(start, end):
        p.stdin.write(render_frame(i / FPS).tobytes())
        if (i - start) % 100 == 0:
            print('frame', i, '/', end, flush=True)
    p.stdin.close()
    p.wait()
    print('done', out, os.path.getsize(out))


if __name__ == '__main__':
    main()
