import { draw, encodeApng } from './render.js?v=20261207e';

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

const ANIM_WIDTHS = [
    { value: '720', label: '720' },
    { value: '1080', label: '1080' },
];

const TEXT_POSITIONS = [
    { value: 'top', label: 'فوق' },
    { value: 'middle', label: 'وسط' },
    { value: 'bottom', label: 'تحت' },
];

const SHADOW_OPTIONS = [
    { value: 'on', label: 'بظل' },
    { value: 'off', label: 'من غير ظل' },
];

const ANIM_FRAMES = 6;
const ANIM_FRAME_MS = 320;
const PREVIEW_LOOP_MS = 7000;
const MAX_PIX = 1080 * 2340;

const state = {
    preset: 0,
    colors: PRESETS[0].colors.slice(),
    pattern: PRESETS[0].pattern,
    seed: 20261204,
    text: '',
    textSize: 96,
    textPos: 'middle',
    textShadow: true,
    sizeId: 'phone',
    motion: 'anim',
    animWidth: 720,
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
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
    const screenW = Math.max((window.screen && window.screen.width) || 0, window.innerWidth || 0);
    const screenH = Math.max((window.screen && window.screen.height) || 0, window.innerHeight || 0);
    let w = Math.round(screenW * dpr);
    let h = Math.round(screenH * dpr);
    const px = w * h;
    if (px > MAX_PIX) {
        const k = Math.sqrt(MAX_PIX / px);
        w = Math.round(w * k);
        h = Math.round(h * k);
    }
    w -= w % 2;
    h -= h % 2;
    return { id: 'screen', label: entry.label, w: Math.max(2, w), h: Math.max(2, h) };
}

function stillTarget() {
    return resolveSize(SIZES.find((s) => s.id === state.sizeId) || SIZES[0]);
}

function animTarget() {
    const base = stillTarget();
    let w = Number(state.animWidth) || 720;
    if (state.sizeId === 'screen' && w > 720) w = 720;
    const h = Math.round((w * base.h) / base.w);
    return { w, h: h - (h % 2) };
}

function plannedSize() {
    return state.motion === 'anim' ? animTarget() : stillTarget();
}

function look() {
    return {
        colors: state.colors,
        pattern: state.pattern,
        seed: state.seed,
        text: state.text,
        textSize: state.textSize,
        textPos: state.textPos,
        textShadow: state.textShadow,
    };
}

/* ---------- live preview ---------- */

function paintPreview(t) {
    const size = stillTarget();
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
    draw(ctx, W, H, look(), t);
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

function refreshPlanned() {
    const size = plannedSize();
    $('plannedSize').textContent = `هيتعمل: ${size.w} في ${size.h} بكسل`;
    $('animField').hidden = state.motion !== 'anim';
    const capped = state.sizeId === 'screen';
    [...$('animSizes').children].forEach((button) => {
        const off = capped && button.dataset.value === '1080';
        button.disabled = off;
        button.title = off ? 'مقاس الشاشة بيتعمل بعرض 720 عشان الملف ميكبرش' : '';
    });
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
            refreshPlanned();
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

function clearResult() {
    $('resultSection').hidden = true;
    $('saved').textContent = '';
}

function lockDownloads(flag) {
    [...$('downloads').querySelectorAll('button')].forEach((button) => {
        button.disabled = flag;
    });
}

function revealResult() {
    const box = $('downloads');
    const target = box && box.children.length ? box : $('resultSection');
    if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function showResult(result) {
    const section = $('resultSection');
    section.hidden = false;
    const img = $('resultImg');
    img.src = result.files[0].url;

    const box = $('downloads');
    box.innerHTML = '';
    result.files.forEach((file) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn primary';
        button.textContent = result.animated
            ? `نزّل ${file.format} · ${kb(file.bytes)} · ثابت على آيفون`
            : `نزّل ${file.format} · ${kb(file.bytes)}`;
        button.addEventListener('click', () => saveFile(file));
        box.appendChild(button);
    });

    $('animWarn').hidden = !result.animated;
    let meta = `المقاس ${result.w} في ${result.h} بكسل، ${result.animated ? 'متحركة' : 'ثابتة'}.`;
    if (!result.animated) {
        meta += ' الاتنين PNG و JPEG بنفس المقاس الكامل، والفرق في الصيغة والحجم بس.';
    }
    $('resultMeta').textContent = meta;
    $('saved').textContent = '';

    // scroll only once the image is actually painted, not when the src is set
    let done = false;
    const once = () => {
        if (done) return;
        done = true;
        revealResult();
    };
    img.addEventListener('load', once, { once: true });
    if (typeof img.decode === 'function') {
        img.decode().then(once).catch(() => {});
    } else if (img.complete && img.naturalWidth) {
        once();
    }
}

/* ---------- generate ---------- */

async function generate() {
    if (busy) return;
    busy = true;
    const target = plannedSize();
    const current = look();
    $('error').hidden = true;
    $('saved').textContent = '';
    $('resultSection').hidden = true;
    const genButton = $('gen');
    const idleLabel = genButton.textContent;
    genButton.disabled = true;
    lockDownloads(true);
    setBusy('بجهز الخلفية...', 0.06);
    try {
        if (state.motion !== 'anim') {
            const cv = document.createElement('canvas');
            cv.width = target.w;
            cv.height = target.h;
            const ctx = cv.getContext('2d');
            if (!ctx) throw new Error('no 2d context');
            draw(ctx, target.w, target.h, current, 0);
            setBusy('بجهز الصورة...', 0.4);
            await nextFrame();
            const png = await toBlob(cv, 'image/png');
            setBusy('بجهز نسخة JPEG...', 0.78);
            await nextFrame();
            const jpeg = await toBlob(cv, 'image/jpeg', 0.92);
            const base = `brmagawy-${current.pattern}-${target.w}x${target.h}`;
            setBusy('خلصت', 1);
            await new Promise((resolve) => setTimeout(resolve, 420));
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

        const cv = document.createElement('canvas');
        cv.width = target.w;
        cv.height = target.h;
        const ctx = cv.getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        const frames = [];
        for (let i = 0; i < ANIM_FRAMES; i++) {
            setBusy(`بجهز النسخة المتحركة... ${i + 1} من ${ANIM_FRAMES}`, (i + 1) / (ANIM_FRAMES + 1));
            await nextFrame();
            draw(ctx, target.w, target.h, { ...current, grain: false }, i / ANIM_FRAMES);
            frames.push(cv.toDataURL('image/png'));
        }
        setBusy('بجمع الملف...', 0.95);
        await nextFrame();
        const dataUrl = encodeApng(frames, target.w, target.h, ANIM_FRAME_MS);
        const blob = dataUrlToBlob(dataUrl);
        setBusy('خلصت', 1);
        await new Promise((resolve) => setTimeout(resolve, 420));
        showResult({
            w: target.w,
            h: target.h,
            animated: true,
            files: [
                {
                    format: 'APNG',
                    bytes: blob.size,
                    name: `brmagawy-${current.pattern}-${target.w}x${target.h}-animated.png`,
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
        lockDownloads(false);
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
    clearResult();
    restartPreview();
});
buildChips('animSizes', ANIM_WIDTHS, () => String(state.animWidth), (value) => {
    state.animWidth = Number(value);
    clearResult();
});
buildChips('sizes', SIZES.map((s) => ({ value: s.id, label: s.label })), () => state.sizeId, (value) => {
    state.sizeId = value;
    clearResult();
    restartPreview();
});
buildChips('textPos', TEXT_POSITIONS, () => state.textPos, (value) => {
    state.textPos = value;
    restartPreview();
});
buildChips('textShadow', SHADOW_OPTIONS, () => (state.textShadow ? 'on' : 'off'), (value) => {
    state.textShadow = value === 'on';
    restartPreview();
});
$('text').addEventListener('input', (event) => {
    state.text = event.target.value;
    restartPreview();
});
$('textSize').addEventListener('input', (event) => {
    state.textSize = Number(event.target.value);
    $('textSizeOut').textContent = String(state.textSize);
    restartPreview();
});
$('gen').addEventListener('click', generate);
$('shuffle').addEventListener('click', shuffle);
refreshPlanned();
restartPreview();
