#!/usr/bin/env python3
# Neon-on-dark vertical motion video, 1080x1920 @30fps, Arabic (RTL, raqm shaping).
import math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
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
MUTED = (172, 184, 208)

# ---------------------------------------------------------------- helpers
def ease_out(x):
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3

def ease_in_out(x):
    x = min(1.0, max(0.0, x))
    return 3 * x * x - 2 * x * x * x

def font_at(path, size):
    return ImageFont.truetype(path, int(size))

def fit_size(text, path, size, maxw):
    s = size
    while s > 20:
        f = font_at(path, s)
        d = ImageDraw.Draw(Image.new('L', (8, 8)))
        b = d.textbbox((0, 0), text, font=f, direction='rtl', language='ar')
        if b[2] - b[0] <= maxw:
            return s
        s -= 2
    return s

def text_patches(text, path, size, core, glow_color, glow_radius=28, glow_gain=1.0, maxw=900):
    size = fit_size(text, path, size, maxw)
    f = font_at(path, size)
    pad = int(glow_radius * 3) + 20
    cw, ch = int(size * max(4, len(text)) + pad * 2), int(size * 3 + pad * 2)
    mask = Image.new('L', (cw, ch), 0)
    d = ImageDraw.Draw(mask)
    d.text((cw // 2, ch // 2), text, font=f, fill=255, anchor='mm',
           direction='rtl', language='ar')
    bb = mask.getbbox()
    if bb is None:
        raise RuntimeError('empty text: ' + text)
    # expand for glow
    x0 = max(0, bb[0] - pad); y0 = max(0, bb[1] - pad)
    x1 = min(cw, bb[2] + pad); y1 = min(ch, bb[3] + pad)
    mask_c = mask.crop((x0, y0, x1, y1))
    core_img = Image.new('RGBA', mask_c.size, (0, 0, 0, 0))
    core_img.putalpha(mask_c)
    solid = Image.new('RGBA', mask_c.size, tuple(core) + (255,))
    core_img = Image.composite(solid, core_img, mask_c)
    # composite keeps core alpha from mask? ensure alpha = mask
    core_arr = np.asarray(core_img).copy()
    core_arr[..., 3] = np.asarray(mask_c)
    g = mask_c.filter(ImageFilter.GaussianBlur(glow_radius))
    ga = np.asarray(g).astype(np.float32) / 255.0
    glow = ga[..., None] * np.array(glow_color, dtype=np.float32) * glow_gain
    return dict(core=core_arr, glow=glow.astype(np.float32))

def blend(frame, core, cx, cy, alpha, scale=1.0):
    if alpha <= 0.004:
        return
    patch = core
    if abs(scale - 1.0) > 1e-4:
        h = max(1, int(patch.shape[0] * scale)); w = max(1, int(patch.shape[1] * scale))
        patch = np.asarray(Image.fromarray(patch).resize((w, h), Image.LANCZOS))
    h, w = patch.shape[:2]
    x0 = int(round(cx - w / 2)); y0 = int(round(cy - h / 2))
    x1, y1 = x0 + w, y0 + h
    sx0, sy0 = max(0, -x0), max(0, -y0)
    sx1, sy1 = w - max(0, x1 - W), h - max(0, y1 - H)
    if sx1 <= sx0 or sy1 <= sy0:
        return
    patch = patch[sy0:sy1, sx0:sx1]
    x0 += sx0; y0 += sy0
    a = (patch[..., 3:4].astype(np.float32) / 255.0) * alpha
    reg = frame[y0:y0 + patch.shape[0], x0:x0 + patch.shape[1]]
    reg *= (1.0 - a)
    reg += patch[..., :3].astype(np.float32) * a

def blend_add(frame, glow, cx, cy, alpha, scale=1.0):
    if alpha <= 0.004:
        return
    patch = glow
    if abs(scale - 1.0) > 1e-4:
        h = max(1, int(patch.shape[0] * scale)); w = max(1, int(patch.shape[1] * scale))
        img = Image.fromarray(np.clip(patch, 0, 255).astype(np.uint8))
        patch = np.asarray(img.resize((w, h), Image.BILINEAR)).astype(np.float32)
    h, w = patch.shape[:2]
    x0 = int(round(cx - w / 2)); y0 = int(round(cy - h / 2))
    x1, y1 = x0 + w, y0 + h
    sx0, sy0 = max(0, -x0), max(0, -y0)
    sx1, sy1 = w - max(0, x1 - W), h - max(0, y1 - H)
    if sx1 <= sx0 or sy1 <= sy0:
        return
    patch = patch[sy0:sy1, sx0:sx1]
    x0 += sx0; y0 += sy0
    reg = frame[y0:y0 + patch.shape[0], x0:x0 + patch.shape[1]]
    reg += patch * alpha

# ---------------------------------------------------------------- background
LW, LH = 135, 240          # low-res base grid
yy, xx = np.mgrid[0:LH, 0:LW].astype(np.float32)
xx /= LW; yy /= LH

VIGNETTE = None
def build_static():
    global VIGNETTE, NOISE
    gx = (xx - 0.5) * 2; gy = (yy - 0.5) * 2
    v = np.clip(1.0 - 0.42 * (gx ** 2 + gy ** 2) ** 0.9, 0.18, 1.0).astype(np.float32)
    VIGNETTE = Image.fromarray((v * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    VIGNETTE = np.asarray(VIGNETTE).astype(np.float32)[..., None] / 255.0
    rng = np.random.default_rng(7)
    NOISE = [rng.normal(0, 1, (H, W, 1)).astype(np.float32) for _ in range(6)]

NOISE = None

def background(t):
    base = np.array(BG, dtype=np.float32)[None, None, :] * np.ones((LH, LW, 1), dtype=np.float32)
    # drifting glow blobs
    b1x = 0.30 + 0.10 * math.sin(t * 0.22)
    b1y = 0.24 + 0.06 * math.cos(t * 0.17)
    b2x = 0.72 + 0.09 * math.cos(t * 0.19 + 1.1)
    b2y = 0.78 + 0.07 * math.sin(t * 0.15 + 0.6)
    d1 = ((xx - b1x) ** 2 + (yy - b1y) ** 2) / 0.055
    d2 = ((xx - b2x) ** 2 + (yy - b2y) ** 2) / 0.075
    base += np.exp(-d1)[..., None] * np.array(CYAN, dtype=np.float32) * 0.13
    base += np.exp(-d2)[..., None] * np.array(VIOLET, dtype=np.float32) * 0.15
    s0 = 0.05 + 0.45 * ((t * 0.055) % 1.0)
    diag = (xx * 0.72 + yy * 0.55)
    base += np.exp(-((diag - s0) ** 2) / 0.006)[..., None] * np.array(CYAN, dtype=np.float32) * 0.055
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    img = img.resize((W, H), Image.BICUBIC)
    fr = np.asarray(img).astype(np.float32)
    fr *= VIGNETTE
    # faint grid
    fr[::96, :, :] += 3.0
    fr[:, ::96, :] += 3.0
    return fr

# ---------------------------------------------------------------- content
E = []   # elements: dict

def add(key, text, path, size, y, core, glow_color, start, end, glow_radius=30,
        glow_gain=1.0, rise=26, dur_in=0.55, maxw=900, scale_in=None):
    p = text_patches(text, path, size, core, glow_color, glow_radius, glow_gain, maxw)
    E.append(dict(key=key, p=p, y=y, start=start, end=end, rise=rise, dur_in=dur_in,
                  scale_in=scale_in))

def add_bar(key, y, halfw, color, start, end, thick=6, glow_radius=20):
    pad = 80
    cw, ch = halfw * 2 + pad * 2, thick + pad * 2
    mask = Image.new('L', (cw, ch), 0)
    ImageDraw.Draw(mask).rectangle([pad, pad, pad + halfw * 2, pad + thick - 1], fill=255)
    core = np.zeros((ch, cw, 4), dtype=np.uint8)
    core[..., :3] = color
    core[..., 3] = np.asarray(mask)
    gm = np.asarray(mask.filter(ImageFilter.GaussianBlur(glow_radius))).astype(np.float32) / 255.0
    glow = gm[..., None] * np.array(color, dtype=np.float32) * 1.6
    E.append(dict(key=key, p=dict(core=core, glow=glow), y=y, start=start, end=end,
                  rise=0, dur_in=0.5, scale_in=None, bar=True, halfw=halfw))

# ---- Scene A: hook (0 - 3.4)
add('a1', 'برمجاوي', F_BLACK, 208, 890, WHITE, CYAN, 0.05, 3.55, glow_radius=34,
    glow_gain=1.35, rise=0, dur_in=0.7, scale_in=(0.90, 1.0))
add_bar('a2', 1118, 150, CYAN, 1.05, 3.55)
add('a3', 'برمجة بالعربي، من الصفر', F_MED, 62, 1214, MUTED, VIOLET, 1.45, 3.55,
    glow_radius=22, glow_gain=0.7, rise=18, dur_in=0.6)

# ---- Scene B: who he is (3.4 - 11.4)
add('b0', 'أنا هشام', F_BOLD, 60, 700, CYAN, CYAN, 3.75, 11.45, glow_radius=22,
    glow_gain=0.9, rise=18)
add('b1', 'بشرح البرمجة', F_BLACK, 112, 862, WHITE, CYAN, 4.55, 11.45, glow_radius=30,
    glow_gain=1.05, rise=24)
add('b2', 'من الصفر', F_BLACK, 112, 1012, WHITE, CYAN, 5.55, 11.45, glow_radius=30,
    glow_gain=1.05, rise=24)
add('b3', 'على يوتيوب وانستجرام', F_MED, 70, 1190, MUTED, VIOLET, 6.85, 11.45,
    glow_radius=22, glow_gain=0.7, rise=18)

# ---- Scene C: who Instinct is (11.4 - 21.9)
add('c0', 'وأنا إنستنكت', F_BOLD, 60, 636, CYAN, CYAN, 11.75, 21.95, glow_radius=22,
    glow_gain=0.9, rise=18)
add('c1', 'مش بس بجاوب', F_BLACK, 104, 800, WHITE, CYAN, 12.55, 21.95, glow_radius=30,
    glow_gain=1.05, rise=24)
add('c2', 'بشتغل معاك', F_BLACK, 104, 942, WHITE, CYAN, 13.55, 21.95, glow_radius=30,
    glow_gain=1.05, rise=24)
add('c3', 'بجهز الفيديوهات', F_MED, 70, 1118, MUTED, VIOLET, 14.85, 21.95,
    glow_radius=22, glow_gain=0.7, rise=18)
add('c4', 'وأرفعها على القناة', F_MED, 70, 1212, MUTED, VIOLET, 15.95, 21.95,
    glow_radius=22, glow_gain=0.7, rise=18)
add('c5', 'وأتابع الأرقام كل يوم', F_MED, 70, 1306, MUTED, VIOLET, 17.05, 21.95,
    glow_radius=22, glow_gain=0.7, rise=18)

# ---- Scene D: close (21.9 - 32.0)
add('d1', 'برمجاوي', F_BLACK, 196, 838, WHITE, CYAN, 22.25, 32.6, glow_radius=34,
    glow_gain=1.35, rise=0, dur_in=0.7, scale_in=(0.92, 1.0))
add_bar('d2', 1064, 150, CYAN, 23.05, 32.6)
add('d3', 'تابعني على يوتيوب وانستجرام', F_MED, 68, 1162, MUTED, VIOLET, 23.35, 32.6,
    glow_radius=22, glow_gain=0.7, rise=18, dur_in=0.6)

# ---------------------------------------------------------------- frame
def element_state(e, t):
    if t < e['start'] or t > e['end']:
        return None
    p_in = (t - e['start']) / e['dur_in']
    a = ease_out(p_in)
    y = e['y'] + e['rise'] * (1 - ease_out(p_in))
    sc = 1.0
    if e.get('scale_in'):
        s0, s1 = e['scale_in']
        sc = s0 + (s1 - s0) * ease_out(p_in)
    # fade out
    p_out = (e['end'] - t) / 0.45
    if p_out < 1.0:
        a *= max(0.0, ease_out(p_out))
    return a, y, sc

def render_frame(t):
    fr = background(t)
    for e in E:
        st = element_state(e, t)
        if st is None:
            continue
        a, y, sc = st
        if e.get('bar'):
            # expanding bar
            p = min(1.0, (t - e['start']) / 0.6)
            w = ease_out(p)
            core = e['p']['core']
            halfw = e['halfw']
            # scale horizontally by cropping centre
            cw = core.shape[1]
            take = max(8, int(cw * (0.15 + 0.85 * w)))
            x0 = (cw - take) // 2
            c = core[:, x0:x0 + take].copy()
            g = e['p']['glow'][:, x0:x0 + take].copy()
            blend(fr, c, W / 2, y, a)
            blend_add(fr, g * 0.55, W / 2, y, a)
            continue
        glow_boost = 0.90 + 0.10 * math.sin(t * 1.9 + e['y'] * 0.01)
        if e['key'] in ('a1', 'd1'):
            glow_boost = 0.86 + 0.14 * math.sin(t * 3.1)
            sc *= 1.0 + 0.010 * math.sin((t - e['start']) * 1.6)
        blend_add(fr, e['p']['glow'], W / 2, y, a * glow_boost * 0.85, sc)
        blend(fr, e['p']['core'], W / 2, y, a, sc)
    # grain
    n = NOISE[int(t * FPS) % len(NOISE)]
    fr += n * 2.2
    return np.clip(fr, 0, 255).astype(np.uint8)

# ---------------------------------------------------------------- main
def main():
    build_static()
    os.makedirs('/tmp/preview', exist_ok=True)
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        for ts in [float(x) for x in sys.argv[2:]]:
            fr = render_frame(ts)
            Image.fromarray(fr).save('/tmp/preview/f_%05.2f.png' % ts)
            print('saved', ts)
        return
    start = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    end = int(sys.argv[3]) if len(sys.argv) > 3 else NF
    out = sys.argv[1]
    cmd = ['ffmpeg', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
           '-crf', '18', '-pix_fmt', 'yuv420p', '-tune', 'animation', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)
    for i in range(start, end):
        fr = render_frame(i / FPS)
        p.stdin.write(fr.tobytes())
        if (i - start) % 100 == 0:
            print('frame', i, '/', end, flush=True)
    p.stdin.close()
    p.wait()
    print('done', out, os.path.getsize(out))

if __name__ == '__main__':
    main()
