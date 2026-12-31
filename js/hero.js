/* =========================================================
   HERO.JS – Hero Section Interactive Effects
   - Nyomtatott áramkör (chip + vezetékek) canvas animáció
   - Mobil menü
   - Nav scroll behaviour
   - No external libraries
   ========================================================= */

'use strict';

/* ---------------------------------------------------------
   NAV – Add .scrolled class on scroll
   --------------------------------------------------------- */
function initNavScroll() {
    const header = document.getElementById('site-header');
    if (!header) return;

    const onScroll = () => {
        if (window.scrollY > 40) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll(); // run immediately in case page loaded mid-scroll
}

/* ---------------------------------------------------------
   MOBIL MENÜ – nyitás/zárás, Escape és linkre kattintás zár
   --------------------------------------------------------- */
function initNavToggle() {
    const toggle = document.getElementById('nav-toggle');
    const links = document.getElementById('nav-links');
    if (!toggle || !links) return;

    const setOpen = (open) => {
        links.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => setOpen(!links.classList.contains('is-open')));
    links.addEventListener('click', (e) => {
        if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && links.classList.contains('is-open')) {
            setOpen(false);
            toggle.focus();
        }
    });
}

/* ---------------------------------------------------------
   ÁRAMKÖR ANIMÁCIÓ
   Egy „ShiftCore” chip, amelyből vezetékek futnak ki; a
   vezetékeken időnként jel halad végig. Külső lib nélkül.
   --------------------------------------------------------- */
const PINS_PER_SIDE = 7;
const PIN_GAP = 18;
const CHIP_SIZE = 158;

/** Egy oldal vezetékei: kifelé egyenes, 45°-os törés, majd egyenes. */
function buildTraces() {
    const traces = [];
    const mid = (PINS_PER_SIDE - 1) / 2;
    const lengths = [110, 160, 90, 190, 130, 175, 95];

    // A négy oldal ugyanaz a minta 90°-kal elforgatva
    for (let side = 0; side < 4; side++) {
        const cos = Math.round(Math.cos((side * Math.PI) / 2));
        const sin = Math.round(Math.sin((side * Math.PI) / 2));

        for (let pin = 0; pin < PINS_PER_SIDE; pin++) {
            const offset = pin - mid;
            const bend = Math.abs(offset) * 15;
            const start = CHIP_SIZE / 2;
            const straight = start + 18 + (mid - Math.abs(offset)) * 12;
            const y = offset * PIN_GAP;
            const yOut = y + Math.sign(offset) * bend;
            // Jobbra (side 0) kifutnak a képből, a többi irányban rövidebbek
            const reach = side === 0 ? 1.6 : 1;
            const end = straight + bend + lengths[(pin + side * 2) % lengths.length] * reach;

            const points = [[start, y], [straight, y], [straight + bend, yOut], [end, yOut]]
                .map(([px, py]) => [px * cos - py * sin, px * sin + py * cos]);
            traces.push({ points, live: (pin + side) % 3 === 0, phase: (pin * 0.37 + side * 0.23) % 1 });
        }
    }
    return traces;
}

/** A vezeték t (0–1) arányú pontja. */
function pointOnTrace(points, t) {
    const segments = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    let rest = t * segments.reduce((a, b) => a + b, 0);
    for (let i = 0; i < segments.length; i++) {
        if (segments[i] > 0 && rest <= segments[i]) {
            const k = rest / segments[i];
            return points[i].map((v, axis) => v + (points[i + 1][axis] - v) * k);
        }
        rest -= segments[i];
    }
    return points[points.length - 1];
}

function initHeroCanvas() {
    const canvas = document.getElementById('hero-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const token = (name) => css.getPropertyValue(name).trim();
    const colors = {
        trace: token('--color-text-muted'),
        live: token('--color-primary'),
        pulse: token('--color-accent'),
        chip: token('--color-surface'),
        bg: token('--color-bg'),
        text: token('--color-text'),
    };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const traces = buildTraces();
    let rafId = null;
    let visible = false;

    function draw(time) {
        const width = canvas.offsetWidth;
        const height = canvas.offsetHeight;
        const narrow = width <= 900;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        // Asztalin a szöveg mellett jobbra, mobilon alatta
        ctx.translate(narrow ? width * 0.62 : width * 0.8, narrow ? height - 140 : height * 0.52);
        const scale = narrow ? 0.62 : Math.min(1.1, width / 1440);
        ctx.scale(scale, scale);
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';

        traces.forEach(({ points, live, phase }) => {
            ctx.globalAlpha = live ? 0.75 : 0.28;
            ctx.strokeStyle = live ? colors.live : colors.trace;
            ctx.beginPath();
            points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.stroke();

            // Forrasztási pont a vezeték végén
            const [endX, endY] = points[points.length - 1];
            ctx.globalAlpha = 1;
            ctx.fillStyle = colors.bg;
            ctx.beginPath();
            ctx.arc(endX, endY, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = live ? 1 : 0.4;
            ctx.stroke();

            if (!live || reducedMotion) return;
            const t = (time / 4200 + phase) % 1.4; // 1 fölött szünet
            if (t > 1) return;
            const [x, y] = pointOnTrace(points, t);
            ctx.globalAlpha = 1;
            ctx.fillStyle = colors.pulse;
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
        });

        // Chip
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.chip;
        ctx.strokeStyle = colors.live;
        ctx.beginPath();
        ctx.rect(-CHIP_SIZE / 2, -CHIP_SIZE / 2, CHIP_SIZE, CHIP_SIZE);
        ctx.fill();
        ctx.stroke();
        ctx.font = '600 25px Outfit, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        const shift = ctx.measureText('Shift').width;
        const left = -(shift + ctx.measureText('Core').width) / 2;
        ctx.fillStyle = colors.text;
        ctx.fillText('Shift', left, 0);
        ctx.fillStyle = colors.live;
        ctx.fillText('Core', left + shift, 0);
    }

    function loop(time) {
        draw(time);
        rafId = visible && !reducedMotion ? requestAnimationFrame(loop) : null;
    }

    function restart() {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
    }

    new ResizeObserver(() => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = canvas.offsetWidth * dpr;
        canvas.height = canvas.offsetHeight * dpr;
        restart();
    }).observe(canvas);

    // Csak akkor fut, amikor a nyitórész látszik
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) restart();
    }).observe(canvas);

    document.fonts?.ready.then(restart);
}

/* ---------------------------------------------------------
   INIT
   --------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    initNavScroll();
    initNavToggle();
    initHeroCanvas();
});
