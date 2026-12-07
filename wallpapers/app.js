import { draw, encodeApng } from './render.js';

const PRESETS = [
    { name: 'غروب الصحراء', colors: ['#FF5E62', '#FF9966', '#FFD166'], pattern: 'gradient' },
    { name: 'نيون سايبر', colors: ['#03001E', '#7303C0', '#EC38BC'], pattern: 'grid' },
    { name: 'أعماق المحيط', colors: ['#020024', '#090979', '#00D4FF'], pattern: 'particles' },
    { name: 'غابة ضبابية', colors: ['#134E5E', '#71B280', '#C8E6C9'], pattern: 'fog' },
    { name: 'كون سحري', colors: ['#240046', '#7B2CBF', '#E0AAFF'], pattern: 'blobs' },
    { name: 'ريترو منقط', colors: ['#2B2D42', '#8D99AE', '#EF233C'], pattern: 'dots' },
    { name: 'فحم وهدوء', colors: ['#0E1116', '#232B36', '#7FD1C1'], pattern: 'rings' },
    { name: 'ورد باستيل', colors: ['#FFE5EC', '#FFC2D1', '#BDE0FE'], pattern: 'paper' },
    { name: 'ليل الصحرا', colors: ['#0B1026', '#2B2D6B', '#F2B27A'], pattern: 'mountains' },
    { name: 'نيون المدينة', colors: ['#0A0A14', '#7B2FF7', '#2FD4FF'], pattern: 'beams' },
    { name: 'أمواج النيل', colors: ['#06283D', '#1363DF', '#47B5FF'], pattern: 'waves' },
    { name: 'غبار ذهبي', colors: ['#14110F', '#4A3B2A', '#E8B84A'], pattern: 'fabric' },
];

const PATTERN_OPTIONS = [
    { value: 'gradient', label: 'تدرّج' },
    { value: 'grid', label: 'شبكة' },
    { value: 'waves', label: 'موج' },
    { value: 'particles', label: 'نجوم' },
    { value: 'blobs', label: 'أشكال' },
    { value: 'dots', label: 'نقاط' },
    { value: 'fog', label: 'ضباب' },
    { value: 'rings', label: 'حلقات' },
    { value: 'paper', label: 'ورق' },
    { value: 'mountains', label: 'جبال' },
    { value: 'beams', label: 'أشعة' },
    { value: 'fabric', label: 'قماش' },
];

const SIZES = [
    { id: 'phone', label: 'موبايل', w: 1080, h: 1920 },
    { id: 'tall', label: 'موبايل طويل', w: 1080, h: 2340 },
    { id: 'square', label: 'مربع', w: 1080, h: 1080 },
    { id: 'desktop', label: 'كمبيوتر', w: 1920, h: 1080 },
    { id: 'screen', label: 'مقاس شاشتي', w: 0, h: 0 },
];

const MOTION_OPTIONS = [
    { value: 'anim', label: 'متحركة' },
    { value: 'still', label: 'ثابتة' },
];

const ANIM_FRAMES = 6;
const ANIM_FRAME_MS = 320;
const ANIM_MAX_PIX = 1080 * 1920;
const PREVIEW_LOOP_MS = 7000;

const state = {
    preset: 0,
    colors: PRESETS[0].colors.slice(),
    pattern: PRESETS[0].pattern,
    seed: 20261204,
    text: '',
    sizeId: 'phone',
    motion: 'anim',
};

const $ = (id) => document.getElementById(id);
const preview = $('preview');
let busy = false;
let raf = 0;

function kb(bytes) {
    return bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} ميجا`
        : `${Math.max(1, Math.round(bytes / 1024))} كيلو`;
}

function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

function toBlob(cv, type, quality) {
    return new Promise((resolve, reject) => {
        cv.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), type, quality);
    });
}

function dataUrlToBlob(url) {
    const comma = url.indexOf(',');
    const meta = url.slice(0, comma);
    const mime = meta.slice(5, meta.indexOf(';')) || 'image/png';
    const bin = atob(url.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}

function resolveSize(entry) {
    if (entry.id !== 'screen') return entry;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const sw = (window.screen && window.screen.width) || 1080;
    const sh = (window.screen && window.screen.height) || 1920;
    let w = Math.round(sw * dpr);
    let h = Math.round(sh * dpr);
    const long = Math.max(w, h);
    if (long < 1920) {
        const k = 1920 / long;
        w = Math.round(w * k);
        h = Math.round(h * k);
    }
    const MAX_PIX = 1080 * 2340;
    const px = w * h;
    if (px > MAX_PIX) {
        const k = Math.sqrt(MAX_PIX / px);
        w = Math.round(w * k);
        h = Math.round(h * k);
    }
    return { id: 'screen', label: entry.label, w, h };
}

function currentSize() {
    return resolveSize(SIZES.find((s) => s.id === state.sizeId) || SIZES[0]);
}

/* ---------- live preview ---------- */

function paintPreview(t) {
    const size = currentSize();
    const ar = size.w / size.h;
    let dw = 300;
    let dh = dw / ar;
    if (dh > 380) {
        dh = 380;
        dw = dh * ar;
    }
    preview.style.width = `${Math.round(dw)}px`;
    preview.style.height = `${Math.round(dh)}px`;
    const W = Math.min(720, Math.round(dw * 2));
    const H = Math.round(W / ar);
    if (preview.width !== W || preview.height !== H) {
        preview.width = W;
        preview.height = H;
    }
    const ctx = preview.getContext('2d');
    if (!ctx) return;
    draw(ctx, W, H, { colors: state.colors, pattern: state.pattern, seed: state.seed, text: state.text }, t);
}

function restartPreview() {
    cancelAnimationFrame(raf);
    if (state.motion !== 'anim') {
        paintPreview(0);
        return;
    }
    const start = performance.now();
    const loop = () => {
        paintPreview(((performance.now() - start) / PREVIEW_LOOP_MS) % 1);
        raf = requestAnimationFrame(loop);
    };
    loop();
}

/* ---------- controls ---------- */

function buildPresets() {
    const box = $('presets');
    box.innerHTML = '';
    PRESETS.forEach((item, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'preset';
        const swatches = document.createElement('span');
        swatches.className = 'swatches';
        item.colors.forEach((color) => {
            const dot = document.createElement('i');
            dot.style.background = color;
            swatches.appendChild(dot);
        });
        const name = document.createElement('span');
        name.className = 'preset-name';
        name.textContent = item.name;
        button.append(swatches, name);
        button.addEventListener('click', () => {
            state.preset = index;
            state.colors = item.colors.slice();
            state.pattern = item.pattern;
            buildColors();
            markPresets();
            refreshChips('patterns', state.pattern);
            restartPreview();
        });
        box.appendChild(button);
    });
    markPresets();
}

function markPresets() {
    [...$('presets').children].forEach((button, index) => {
        button.setAttribute('aria-pressed', String(state.preset === index));
    });
}

function buildColors() {
    const box = $('colors');
    box.innerHTML = '';
    state.colors.forEach((color, index) => {
        const label = document.createElement('label');
        label.className = 'color';
        const input = document.createElement('input');
        input.type = 'color';
        input.value = color;
        input.setAttribute('aria-label', `اللون ${index + 1}`);
        const code = document.createElement('span');
        code.className = 'color-code';
        code.textContent = color.toUpperCase();
        input.addEventListener('input', () => {
            state.colors[index] = input.value;
            code.textContent = input.value.toUpperCase();
            state.preset = -1;
            markPresets();
            restartPreview();
        });
        label.append(input, code);
        box.appendChild(label);
    });
}

function buildChips(boxId, options, read, write) {
    const box = $(boxId);
    box.innerHTML = '';
    options.forEach((option) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip';
        button.dataset.value = option.value;
        button.textContent = option.label;
        button.addEventListener('click', () => {
            write(option.value);
            refreshChips(boxId, read());
        });
        box.appendChild(button);
    });
    refreshChips(boxId, read());
}

function refreshChips(boxId, value) {
    [...$(boxId).children].forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.value === value));
    });
}

/* ---------- busy + result ---------- */

function setBusy(text, progress) {
    const box = $('busy');
    if (!text) {
        box.hidden = true;
        return;
    }
    box.hidden = false;
    $('busyText').textContent = text;
    $('barFill').style.width = `${Math.max(6, Math.round(progress * 100))}%`;
}

function showError(message) {
    const box = $('error');
    box.textContent = message;
    box.hidden = false;
}

function saveFile(file) {
    try {
        const url = URL.createObjectURL(file.blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = file.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 20000);
        $('saved').textContent = `اتحفظ: ${file.name}`;
    } catch (e) {
        showError('المتصفح منع التنزيل. جرب متصفح تاني.');
    }
}

function showResult(result) {
    $('resultSection').hidden = false;
    $('resultImg').src = result.files[0].url;
    const box = $('downloads');
    box.innerHTML = '';
    result.files.forEach((file) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn primary';
        button.textContent = `نزّل ${file.format} · ${kb(file.bytes)}`;
        button.addEventListener('click', () => saveFile(file));
        box.appendChild(button);
    });
    $('resultMeta').textContent = `المقاس ${result.w} في ${result.h} بكسل، ${result.animated ? 'متحركة' : 'ثابتة'}.`;
    $('animNote').hidden = !result.animated;
    $('saved').textContent = '';
    $('resultSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- generate ---------- */

async function generate() {
    if (busy) return;
    busy = true;
    const target = currentSize();
    const look = { colors: state.colors.slice(), pattern: state.pattern, seed: state.seed, text: state.text };
    $('error').hidden = true;
    $('saved').textContent = '';
    $('resultSection').hidden = true;
    const genButton = $('gen');
    const idleLabel = genButton.textContent;
    genButton.disabled = true;
    setBusy('بجهز الخلفية...', 0.06);
    try {
        if (state.motion !== 'anim') {
            const cv = document.createElement('canvas');
            cv.width = target.w;
            cv.height = target.h;
            const ctx = cv.getContext('2d');
            if (!ctx) throw new Error('no 2d context');
            draw(ctx, target.w, target.h, look, 0);
            setBusy('بجهز الصورة...', 0.4);
            await nextFrame();
            const png = await toBlob(cv, 'image/png');
            setBusy('بجهز نسخة JPEG...', 0.78);
            await nextFrame();
            const jpeg = await toBlob(cv, 'image/jpeg', 0.92);
            const base = `brmagawy-${look.pattern}-${target.w}x${target.h}`;
            setBusy('', 1);
            showResult({
                w: target.w,
                h: target.h,
                animated: false,
                files: [
                    { format: 'PNG', bytes: png.size, name: `${base}.png`, blob: png, url: URL.createObjectURL(png) },
                    { format: 'JPEG', bytes: jpeg.size, name: `${base}.jpg`, blob: jpeg, url: URL.createObjectURL(jpeg) },
                ],
            });
            return;
        }

        const px = target.w * target.h;
        const k = px > ANIM_MAX_PIX ? Math.sqrt(ANIM_MAX_PIX / px) : 1;
        const W = Math.round(target.w * k);
        const H = Math.round(target.h * k);
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        const ctx = cv.getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        const frames = [];
        for (let i = 0; i < ANIM_FRAMES; i++) {
            setBusy(`بجهز النسخة المتحركة... ${i + 1} من ${ANIM_FRAMES}`, (i + 1) / (ANIM_FRAMES + 1));
            await nextFrame();
            draw(ctx, W, H, { ...look, grain: false }, i / ANIM_FRAMES);
            frames.push(cv.toDataURL('image/png'));
        }
        setBusy('بجمع الملف...', 0.95);
        await nextFrame();
        const dataUrl = encodeApng(frames, W, H, ANIM_FRAME_MS);
        const blob = dataUrlToBlob(dataUrl);
        setBusy('', 1);
        showResult({
            w: W,
            h: H,
            animated: true,
            files: [
                {
                    format: 'APNG',
                    bytes: blob.size,
                    name: `brmagawy-${look.pattern}-${W}x${H}-animated.png`,
                    blob,
                    url: URL.createObjectURL(blob),
                },
            ],
        });
    } catch (e) {
        showError('حصلت مشكلة وأنا بجهز الخلفية. جرب تاني، ولو الموبايل بطيء جرّب مقاس أصغر.');
    } finally {
        busy = false;
        genButton.disabled = false;
        genButton.textContent = idleLabel;
        setBusy('', 0);
    }
}

function shuffle() {
    let next = Math.floor(Math.random() * PRESETS.length);
    if (PRESETS.length > 1 && next === state.preset) next = (next + 1) % PRESETS.length;
    state.preset = next;
    state.colors = PRESETS[next].colors.slice();
    state.pattern = PRESETS[next].pattern;
    state.seed = Math.floor(Math.random() * 1e9);
    buildColors();
    markPresets();
    refreshChips('patterns', state.pattern);
    $('resultSection').hidden = true;
    $('error').hidden = true;
    restartPreview();
}

/* ---------- init ---------- */

buildPresets();
buildColors();
buildChips('patterns', PATTERN_OPTIONS, () => state.pattern, (value) => {
    state.pattern = value;
    restartPreview();
});
buildChips('motion', MOTION_OPTIONS, () => state.motion, (value) => {
    state.motion = value;
    $('gen').textContent = value === 'anim' ? 'اعمل الخلفية المتحركة' : 'اعمل الخلفية';
    restartPreview();
});
buildChips('sizes', SIZES.map((s) => ({ value: s.id, label: s.label })), () => state.sizeId, (value) => {
    state.sizeId = value;
    restartPreview();
});
$('text').addEventListener('input', (event) => {
    state.text = event.target.value;
    restartPreview();
});
$('gen').addEventListener('click', generate);
$('shuffle').addEventListener('click', shuffle);
restartPreview();
