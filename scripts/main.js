/**
 * CreativeLab Portfolio - main.js
 *
 * Three views, two levels deep at most:
 *   #home / #products / #lineup / #areas -> home (hero, two big tiles, carousel, areas)
 *   #/c/<categoryId>                     -> a business area (vision + 3D image + past work) or an app group
 *   #/p/<projectId>                      -> one product (App Store releases only)
 *
 * All screen content comes from data/*.json. Past work shown under each business
 * area lives in data/works.json (area id -> list), kept apart from projects.json. The getDefault* fallbacks below
 * are used only when those files cannot be read, and they must stay REAL -
 * never placeholder or invented data.
 */

// =============================================
// STATE
// =============================================

const state = {
    lang: 'ko',
    ui: {},
    projects: [],
    categories: [],
    works: {},
};

/**
 * The contact address is kept in pieces so that no file on this site - HTML or
 * JS - contains the whole string for an address harvester to lift. It is joined
 * only at runtime, and the page also shows it (split, with hidden decoy text)
 * so a visitor with JavaScript switched off can still read it.
 */
const EMAIL_PARTS = ['creativelab', '.choi', 'gmail', '.com'];
function contactEmail() {
    return EMAIL_PARTS[0] + EMAIL_PARTS[1] + String.fromCharCode(64) + EMAIL_PARTS[2] + EMAIL_PARTS[3];
}
const DEVELOPER_PAGE = 'https://apps.apple.com/kr/developer/inphil-choi/id6785766361';

const LINK_LABELS = {
    appstore: 'link_appstore',
    googleplay: 'link_googleplay',
    web: 'link_web',
    intro: 'link_intro'
};

// =============================================
// I18N  (ko 는 원본 데이터, 나머지는 data/i18n/<언어>.json 이 글자만 덮어쓴다)
// =============================================

const LANGS = [
    ['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'],
    ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'], ['es', 'Español'], ['pt', 'Português']
];
const LANG_KEY = 'creativelab.lang';

function pickLang() {
    const codes = LANGS.map(l => l[0]);
    try {
        const q = new URLSearchParams(location.search).get('lang');
        if (codes.includes(q)) return q;
    } catch (_) { /* 무시 */ }
    try {
        const s = localStorage.getItem(LANG_KEY);
        if (codes.includes(s)) return s;
    } catch (_) { /* 저장소를 못 쓰는 환경 */ }
    const prefs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'ko']);
    for (const raw of prefs) {
        const l = String(raw).toLowerCase();
        if (l.startsWith('ko')) return 'ko';
        if (l.startsWith('ja')) return 'ja';
        if (l.startsWith('zh')) return /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans';
        if (l.startsWith('en')) return 'en';
        if (l.startsWith('fr')) return 'fr';
        if (l.startsWith('de')) return 'de';
        if (l.startsWith('it')) return 'it';
        if (l.startsWith('es')) return 'es';
        if (l.startsWith('pt')) return 'pt';
    }
    return 'ko';
}

/** 화면 문구. 현재 언어에 없으면 한국어, 그것도 없으면 키 그대로. */
function t(key, vars) {
    let s = (state.ui && state.ui[key]) != null ? state.ui[key] : (state.uiKo && state.uiKo[key] != null ? state.uiKo[key] : key);
    if (vars) Object.keys(vars).forEach(k => { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
}

function applyStatic() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    // 특정 언어 화면에서만 보이는 구역(예: 한국어판만 있는 운영 키트).
    document.querySelectorAll('[data-lang-only]').forEach(el => { el.hidden = el.dataset.langOnly !== state.lang; });
    document.querySelectorAll('[data-i18n-attr]').forEach(el => {
        el.dataset.i18nAttr.split(';').forEach(pair => {
            const [attr, key] = pair.split(':');
            if (attr && key) el.setAttribute(attr, t(key));
        });
    });
    const vid = document.getElementById('brandVideo');
    if (vid) {
        const src = state.lang === 'ko' ? vid.dataset.srcKo : vid.dataset.srcEn;
        if (vid.getAttribute('src') !== src) {
            // 화면 근처에 올 때까지 유튜브를 부르지 않는다(첫 로딩에 ~1MB 절약).
            const load = () => vid.setAttribute('src', src);
            if ('IntersectionObserver' in window) {
                const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '120px 0px' });
                io.observe(vid);
            } else load();
        }
    }
    document.title = t('page_title');
    const setMeta = (sel, v) => { const el = document.querySelector(sel); if (el) el.setAttribute('content', v); };
    setMeta('meta[name="description"]', t('meta_description'));
    setMeta('meta[property="og:description"]', t('og_description'));
    const select = document.getElementById('langSelect');
    if (select) {
        select.setAttribute('aria-label', t('lang_label'));
        select.innerHTML = LANGS.map(([code, name]) =>
            `<option value="${code}" lang="${code}"${code === state.lang ? ' selected' : ''}>${name}</option>`).join('');
        select.onchange = () => {
            try { localStorage.setItem(LANG_KEY, select.value); } catch (_) { /* 무시 */ }
            const url = new URL(location.href);
            url.searchParams.set('lang', select.value);
            location.replace(url.toString());
        };
    }
}

async function loadI18n() {
    state.lang = pickLang();
    let ko = {};
    try { ko = await loadJson('data/i18n/ko.json'); } catch (e) { console.error('ko.json', e); }
    state.uiKo = ko.ui || {};
    state.ui = state.uiKo;
    if (state.lang === 'ko') return null;
    try {
        const pack = await loadJson('data/i18n/' + state.lang + '.json');
        state.ui = Object.assign({}, state.uiKo, pack.ui || {});
        return pack;
    } catch (e) {
        console.error('번역을 읽지 못했습니다:', e);
        state.lang = 'ko';
        return null;
    }
}

/** 번역 묶음의 글자만 원본 위에 덮는다(그림·링크·순서는 그대로). */
function localize(pack) {
    if (!pack) return;
    const P = pack.projects || {}, C = pack.categories || {}, W = pack.works || {};
    state.projects = state.projects.map(p => {
        const o = P[String(p.id)];
        if (!o) return p;
        const q = Object.assign({}, p);
        ['title', 'headline', 'pitch', 'summary', 'lede'].forEach(k => { if (o[k]) q[k] = o[k]; });
        if (o.why) q.story = Object.assign({}, p.story, { why: o.why });
        return q;
    });
    state.categories = state.categories.map(c => {
        const o = C[c.id];
        return o ? Object.assign({}, c, { name: o.name || c.name, vision: o.vision || c.vision, lede: o.lede || c.lede }) : c;
    });
    Object.keys(state.works).forEach(area => {
        const list = state.works[area], tr = W[area];
        if (!Array.isArray(list) || !Array.isArray(tr)) return;
        state.works[area] = list.map((w, i) => {
            const o = tr[i];
            return o ? Object.assign({}, w, { name: o.name || w.name, title: o.title || w.title, body: o.body || w.body, alt: o.alt || w.alt }) : w;
        });
    });
}

// =============================================
// INLINE SVG ICONS (no emoji, no icon font)
// =============================================

function svg(paths, size) {
    return `<svg viewBox="0 0 24 24" width="${size || 24}" height="${size || 24}" fill="none"
        stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
        aria-hidden="true" focusable="false">${paths}</svg>`;
}

const ICONS = {
    arrowRight: svg('<path d="M5 12h13"/><path d="m12 5 7 7-7 7"/>', 14),
    arrowLeft: svg('<path d="M19 12H6"/><path d="m12 5-7 7 7 7"/>', 15),
    chevron: svg('<path d="m9 5 7 7-7 7"/>', 18),
    chevronSmall: svg('<path d="m9 6 6 6-6 6"/>', 12),
    // one glyph per category, drawn rather than picked from a font
    ai: svg('<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>'),
    platform: svg('<circle cx="12" cy="6" r="2.6"/><circle cx="5.5" cy="17" r="2.6"/><circle cx="18.5" cy="17" r="2.6"/><path d="M10.2 8.1 7.3 14.9M13.8 8.1l2.9 6.8M8.1 17h7.8"/>'),
    fintech: svg('<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>'),
    security: svg('<path d="M12 3 4.5 6v6.2c0 4.1 3 7.4 7.5 8.8 4.5-1.4 7.5-4.7 7.5-8.8V6z"/><path d="m9 12.2 2.1 2.1L15 10.5"/>'),
    quantum: svg('<ellipse cx="12" cy="12" rx="9.4" ry="3.9" transform="rotate(42 12 12)"/><ellipse cx="12" cy="12" rx="9.4" ry="3.9" transform="rotate(-42 12 12)"/><circle cx="12" cy="12" r="1.7"/>'),
    chain: svg('<path d="M9.5 14.5 14.5 9.5"/><path d="M13 6.5 14.6 5a4 4 0 0 1 5.7 5.7l-1.6 1.5"/><path d="M11 17.5 9.4 19a4 4 0 0 1-5.7-5.7l1.6-1.5"/>'),
    shop: svg('<path d="M4 7h16l-1.3 12.1a2 2 0 0 1-2 1.9H7.3a2 2 0 0 1-2-1.9z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>'),
    life: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/>'),
    work: svg('<path d="M4 7h16v13H4z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M4 12h16"/>'),
    game: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>'),
    learn: svg('<path d="M3 6.5 12 3l9 3.5-9 3.5z"/><path d="M6 9.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3V9.5"/>'),
    health: svg('<path d="M3 12h4l2-5 3 10 2.5-6 1.5 3h5"/>'),
    money: svg('<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>'),
    infra: svg('<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>'),
    web: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.8 2.6 15.2 0 18"/><path d="M12 3c-2.6 2.8-2.6 15.2 0 18"/>')
};

// =============================================
// BOOT
// =============================================

async function initializeApp() {
    const [, , , pack] = await Promise.all([loadProjects(), loadCategories(), loadWorks(), loadI18n()]);
    localize(pack);
    applyStatic();

    renderRing();
    renderProducts();
    renderLineup();
    renderAreas();
    setupContact();

    window.addEventListener('hashchange', route);
    route();
    setupReveal();
    setupRing();
    setupAreaParallax();
    setupFilmLoops();
}

/**
 * 스크롤에 맞춰 구획이 떠오르게 한다. 애플 사이트의 리듬을 참조한 부분이다.
 *
 * 규칙이 두 가지 있다.
 *  1. 처음부터 화면에 들어와 있는 것은 **숨기지 않는다.** 첫 화면이 한 번 깜빡였다가
 *     나타나면 느려 보이고, 관찰자가 늦게 돌면 빈 화면을 보게 된다.
 *  2. 그래도 관찰자가 아예 안 돌 수 있으니 2초 뒤에는 무조건 다 보여 준다.
 *     움직임은 덤이고 글이 보이는 것이 먼저다.
 * 움직임을 줄이도록 설정한 사람에게는 아무것도 하지 않는다.
 */
function setupReveal() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    const hidden = [];
    document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
        // 이미 보이는 자리에 있으면 그대로 둔다.
        if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
        el.classList.add('reveal');
        hidden.push(el);
    });
    if (!hidden.length) return;

    const show = (el) => { el.classList.add('reveal-in'); };
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            show(entry.target);
            io.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });

    hidden.forEach((el) => io.observe(el));

    // 관찰자가 돌지 않는 환경을 대비한 안전장치.
    setTimeout(() => hidden.forEach(show), 2000);
}

const REVEAL_SELECTOR = '.ftile-copy, .ftile-media, .lineup-head, .section-head, #areaGrid';

// =============================================
// DATA
// =============================================

// 공개본은 index.html 이 main.js?v=<해시> 로 부른다. 같은 값을 데이터 요청에도 붙여 배포마다 캐시를 새로 받는다.
const ASSET_V = (() => {
    try { return new URL(document.currentScript.src).searchParams.get('v') || ''; } catch (e) { return ''; }
})();

async function loadJson(path) {
    const response = await fetch(ASSET_V ? path + '?v=' + encodeURIComponent(ASSET_V) : path);
    if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + path);
    return response.json();
}

async function loadProjects() {
    try {
        state.projects = await loadJson('data/projects.json');
    } catch (error) {
        console.error('projects.json 을 읽지 못했습니다:', error);
        state.projects = getDefaultProjects();
    }
}

/**
 * 사업 영역마다 그동안 만든 것. 없으면 조용히 빈 채로 둔다 — 영역 화면은 비전만으로도 선다.
 */
async function loadWorks() {
    try {
        const works = await loadJson('data/works.json');
        state.works = works && typeof works === 'object' && !Array.isArray(works) ? works : {};
    } catch (error) {
        console.error('works.json 을 읽지 못했습니다:', error);
        state.works = {};
    }
}

function worksOf(categoryId) {
    const list = state.works[categoryId];
    return Array.isArray(list) ? list.filter(w => w && w.name && w.title) : [];
}

async function loadCategories() {
    try {
        state.categories = await loadJson('data/categories.json');
    } catch (error) {
        console.error('categories.json 을 읽지 못했습니다:', error);
        state.categories = getDefaultCategories();
    }
}


// =============================================
// ROUTER  (max two levels: category -> project)
// =============================================

function route() {
    const hash = location.hash;
    const category = hash.match(/^#\/c\/([A-Za-z0-9_-]+)$/);
    const project = hash.match(/^#\/p\/(\d+)$/);

    if (category && renderCategoryView(category[1])) return showView('viewCategory');
    if (project && renderProjectView(Number(project[1]))) return showView('viewProject');
    // 구매·문의 화면(#/links). 예전 주소 #book·#collab 도 이 화면의 해당 구역으로 보낸다(11/27).
    if (hash === '#/links' || hash === '#book' || hash === '#collab') {
        showView('viewLinks');
        const target = hash === '#/links' ? null : document.querySelector(hash);
        if (target) target.scrollIntoView({ block: 'start' });
        return;
    }

    showView('viewHome');
    // Anchor links on the home page (#products, #lineup, #areas) still scroll.
    const anchor = hash && !hash.startsWith('#/') ? document.querySelector(hash) : null;
    if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showView(id) {
    ['viewHome', 'viewCategory', 'viewProject', 'viewLinks'].forEach(viewId => {
        const el = document.getElementById(viewId);
        if (el) el.hidden = viewId !== id;
    });
    if (id !== 'viewHome') window.scrollTo(0, 0);
}

// =============================================
// HOME
// =============================================

/**
 * 애플이 파는 제품만 보여 주듯, 화면에는 App Store 에 나와 있는 앱만 올린다.
 * 나머지 항목은 data/projects.json 에 그대로 두되 어디에도 그리지 않는다.
 * 상태 이름(출시·준비 중 따위)도 화면 글자로는 쓰지 않는다.
 */
/** 출시 전이지만 홈페이지에 미리 소개하는 앱(스토어 링크 없음, 출시 수치에는 넣지 않는다). */
function isComing(project) {
    return Boolean(project && project.status === '출시 준비 중');
}

/** 웹 서비스 플랫폼(스토어 앱이 아님). 모든 제품 목록·회전 링에는 넣지 않고 사업 영역 카드 줄 맨 앞에만 둔다. */
function isService(project) {
    return Boolean(project && project.status === '서비스' && project.links && project.links.web);
}

function isShipped(project) {
    return Boolean(project && project.status === '출시' && project.links && project.links.appstore);
}

function shippedOf(categoryId) {
    return state.projects
        .filter(p => p.category === categoryId && isShipped(p))
        .slice()
        .sort((a, b) => a.id - b.id);
}

/**
 * 홈은 짧게. 몇 개를 만들었는지는 어디에도 쓰지 않는다.
 *  1. 첫 화면 — 한 문장, 실제 앱 화면 세 장(살짝 기울인 CSS 3D)
 *  2. 큰 타일 두 개 — 대표 제품
 *  3. 캐러셀 — 나머지 제품 전부를 좌우로(애플 "알아보기" 줄처럼)
 *  4. 사업 영역 — 3D 렌더 이미지 타일 여섯
 * 앱 사진은 전부 실제 스토어 스크린샷을 줄인 것(assets/shots),
 * 영역 이미지는 tools/render-areas 로 렌더링한 것(assets/areas)이다.
 */
const FEATURED_IDS = [74, 41, 20, 1, 2, 16, 6, 85]; // 하루 AI, 군웅천하, Q-City, 달력, 오늘의 노래, 수담, DailyMap, Tidal Kart (대표님 10/16 최종)
/**
 * 고정 예외 — 대표님 12/15 13:3x "순서를 Tidal Kart 밑애 lostward 해줘"(13:1x "위에다"를 대체).
 * 대표 큰 타일 구역에서 Tidal Kart(85) 바로 뒤(아래)에 Lostward 타일을 둔다. 인기·매출 자동 정렬(app_order.py --apply)은
 * LINEUP_ORDER 한 줄만 고치므로 이 자리를 건드리지 않는다. 바꿀 때는 대표님 지시로만.
 */
const FEATURED_LOSTWARD_AFTER = 85;
/**
 * "모든 제품" 줄과 첫 화면 회전 링의 순서 — 대표님 12/15 11:2x "홈페이지 앱 순서는 인기앱, 매출 순".
 * 최근 30일 매출 순 → 같으면 최근 30일 다운로드 순 → 숫자 없으면 그 전 순서(12/15 내부 실측, 숫자는 화면·소스에 쓰지 않음).
 * 여기 없는 새 출시 앱은 맨 뒤.
 */
// 12/21 대표님 "모두 진행"(72 제안 '오답 코치를 모든 제품 맨 앞으로'): 새 출시 앱 95를 맨 앞에, 나머지는 인기·매출 순 그대로.
// 12/23 대표님 "루나사이클 승인됨, 회사 홈페이지 업데이트": 새 출시 앱 96을 맨 앞에.
// 12/28 대표님 "Lostward 앱 심사 통과 대대적인 홍보 홈페이지 업데이트 해": 새 출시 게임 97을 맨 앞에.
const LINEUP_ORDER = [97, 96, 95, 1, 16, 17, 20, 72, 3, 18, 4, 73, 15, 5, 2, 41, 8, 14, 33, 13, 76, 36, 85, 32, 19, 89, 10, 81, 90, 9, 74, 6, 34, 11, 84, 7, 82, 12, 77, 78, 79, 80, 92, 31, 83, 88, 94, 75, 91, 93, 21, 35];

function byId(id) {
    return state.projects.find(p => p.id === id);
}

function withShot(ids) {
    return ids.map(byId).filter(p => p && (isShipped(p) ? p.shot : isComing(p)));
}

function categoryOf(project) {
    return state.categories.find(c => c.id === project.category);
}

/** 아이폰 모양 틀 안에 실제 화면 한 장. eager 는 첫 화면에 보이는 것만. */
/** 작은 화면용 변형(-360 / -720)이 있는 그림은 srcset 으로 알맞은 크기만 받게 한다. */
function variant(path, w) { return encodeURI(path.replace(/\.webp$/, '-' + w + '.webp')); }

function phone(project, { eager = false, extra = '' } = {}) {
    return `<figure class="phone ${extra}">
        <span class="phone-screen"><img src="${encodeURI(project.shot)}"
            srcset="${variant(project.shot, 360)} 360w, ${encodeURI(project.shot)} 600w" sizes="(max-width: 767px) 210px, 340px"
            alt="${escapeHtml(t('alt_screen', {name: project.title}))}" width="600" height="1304"
            ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span>
    </figure>`;
}

function appStoreLink(project, label = 'App Store') {
    const href = project.links && project.links.appstore;
    return href
        ? `<a class="tile-link" href="${encodeURI(href)}" target="_blank" rel="noopener noreferrer"
              aria-label="${escapeHtml(t('aria_appstore', {name: project.title}))}">${label} ${ICONS.chevronSmall}</a>`
        : '';
}

function tileLinks(project) {
    if (isComing(project)) return `<p class="tile-note tile-soon">${escapeHtml(t('coming_soon'))}</p>`;
    return `<p class="tile-links">
        <a class="tile-link" href="#/p/${project.id}">${escapeHtml(t('more'))} ${ICONS.chevronSmall}</a>
        ${appStoreLink(project)}
        ${playLink(project)}
        ${introLink(project)}
    </p>${krStoreNote(project)}`;
}

function introLink(project) {
    const href = project.links && project.links.intro;
    return href
        ? `<a class="tile-link" href="${encodeURI(href)}" target="_blank" rel="noopener noreferrer"
              aria-label="${escapeHtml(project.title)} - ${escapeHtml(t('link_intro'))}">${escapeHtml(t('link_intro'))} ${ICONS.chevronSmall}</a>`
        : '';
}

function playLink(project) {
    const href = project.links && project.links.googleplay;
    return href
        ? `<a class="tile-link" href="${encodeURI(href)}" target="_blank" rel="noopener noreferrer"
              aria-label="${escapeHtml(project.title)} - Google Play">Google Play ${ICONS.chevronSmall}</a>`
        : '';
}

/** 한국 스토어 주소(/kr/)만 있는 앱은 글로벌 출시처럼 보이지 않게 사실대로 밝힌다. */
function krStoreNote(project) {
    const href = (project.links && project.links.appstore) || '';
    return /apps\.apple\.com\/kr\//.test(href)
        ? `<p class="tile-note">${escapeHtml(t('note_kr_store'))}</p>` : '';
}

/**
 * 첫 화면의 회전 링에 올릴 앱 — 출시한 앱 전부.
 * 순서는 LINEUP_ORDER(인기·매출 순).
 */
function ringProjects() {
    // "모든 제품" 줄과 같은 순서(LINEUP_ORDER). 맨 앞 앱의 화면 사진은 index.html 이 미리 받는다.
    return lineupProjects().filter(isShipped);
}

/** 폰 틀 한 장. 화면 사진이 없는 앱은 같은 틀 안에 앱 아이콘을 크게 세운다. */
function ringPhone(project, eager) {
    if (project.shot) return phone(project, { eager });
    return `<figure class="phone">
        <span class="phone-screen phone-iconic"><img src="${encodeURI(project.icon)}"
            alt="${escapeHtml(t('alt_icon', {name: project.title}))}" width="192" height="192"
            ${eager ? '' : 'loading="lazy"'} decoding="async"></span>
    </figure>`;
}

function renderRing() {
    const track = document.getElementById('ringTrack');
    if (!track) return;
    const items = ringProjects();
    const n = items.length;
    // 앞쪽(0번)과 양옆 두 장씩만 바로 불러오고 나머지는 늦게.
    const eager = new Set([0, 1, 2, n - 1, n - 2]);
    track.innerHTML = items.map((p, i) => `
        <a class="ring-item" href="#/p/${p.id}" data-i="${i}" tabindex="-1" draggable="false"
           aria-label="${escapeHtml(p.title)}">${ringPhone(p, eager.has(i))}</a>`).join('');
    track.dataset.count = String(n);
    state.ring = items;
}

function renderProducts() {
    const feature = document.getElementById('featureTiles');
    if (!feature) return;
    const items = [];
    withShot(FEATURED_IDS).forEach(p => {
        items.push(p);
        if (p.id === FEATURED_LOSTWARD_AFTER) items.push('lostward');
    });
    if (!items.includes('lostward')) items.push('lostward');
    feature.innerHTML = items.map((p, i) => {
        if (p === 'lostward') return lostwardTile(i % 2 === 0);
        const category = categoryOf(p);
        return `<article class="ftile ${i % 2 ? '' : 'ftile-soft'}">
            <div class="ftile-copy">
                <p class="ftile-eyebrow">${escapeHtml(category ? category.name : '')}</p>
                <h2 class="ftile-name">${escapeHtml(p.title)}</h2>
                <p class="ftile-headline">${escapeHtml(p.headline || '')}</p>
                <p class="ftile-pitch">${escapeHtml(p.pitch || '')}</p>
                ${tileLinks(p)}
            </div>
            <div class="ftile-media">${p.shot ? phone(p) : ringPhone(p, false)}</div>
        </article>`;
    }).join('');
}

/**
 * Lostward 큰 타일 — /lostward 표지의 로고·한 줄·소개 글과 티저 첫 장면 그대로. 12/28 App Store 출시로 받기 링크를 켬(가격은 쓰지 않음).
 */
function lostwardTile(soft) {
    const c = state.categories.find(x => x.id === 'lostward');
    if (!c || !c.game) return '';
    const site = c.site ? encodeURI(state.lang === 'ko' ? c.site.ko : c.site.other) : '';
    return `<article class="ftile ftile-lw ${soft ? 'ftile-soft' : ''}">
            <div class="ftile-copy">
                <p class="ftile-eyebrow">${escapeHtml(t('lw_store'))}</p>
                <h2 class="ftile-name"><img class="ftile-logo" src="${encodeURI(c.game.logo)}" alt="${escapeHtml(c.name)}"
                    width="1428" height="408" loading="lazy" decoding="async"></h2>
                <p class="ftile-headline">${escapeHtml(c.vision)}</p>
                <p class="ftile-pitch">${escapeHtml(c.lede)}</p>
                <p class="tile-links">
                    ${c.game.appstore ? `<a class="tile-link" href="${encodeURI(c.game.appstore)}" target="_blank" rel="noopener">${escapeHtml(t('link_appstore'))} ${ICONS.chevronSmall}</a>` : ''}
                    <a class="tile-link" href="#/c/lostward">${escapeHtml(t('more'))} ${ICONS.chevronSmall}</a>
                    ${site ? `<a class="tile-link" href="${site}">${escapeHtml(t('lw_site'))} ${ICONS.chevronSmall}</a>` : ''}
                </p>
            </div>
            <div class="ftile-media ftile-media-wide">${c.game.theme ? `<div class="ftile-films">
                <figure><div class="ftile-film lw-film">${filmLink(c.game.theme.yt, t('lw_theme'), themeLoop(c.game, c.game.theme.loop))}
                    <button type="button" class="lw-toggle" data-film-toggle aria-label="${escapeHtml(t('lw_pause'))}"></button></div>
                    <figcaption>${escapeHtml(t('lw_theme'))}</figcaption></figure>
                ${c.game.yt ? `<figure><div class="ftile-film lw-film">${filmLink(state.lang === 'ko' ? c.game.yt.ko : c.game.yt.other, t('lw_video'),
                    `<img src="${encodeURI(state.lang === 'ko' ? c.game.filmPoster.ko : c.game.filmPoster.other)}" alt="" width="1280" height="720" loading="lazy" decoding="async">`)}</div>
                    <figcaption>${escapeHtml(t('lw_video'))}</figcaption></figure>` : ''}
                </div>`
                : `<img src="${encodeURI(c.game.loopPoster)}" alt="" width="1280" height="720" loading="lazy" decoding="async">`}</div>
        </article>`;
}

/** 주제가 영상의 소리 없는 짧은 반복 장면(12/29 대표님 "하단에서 lostward 이미지 -> 동영상으로"). 화면에 들어올 때만 받아서 재생한다. */
function themeLoop(g, src) {
    return `<video class="film-loop" muted loop playsinline preload="none" poster="${encodeURI(g.theme.poster)}" data-src="${encodeURI(src)}" width="1280" height="720" aria-hidden="true" tabindex="-1"></video>`;
}

/** 누르면 그 자리에서 소리 있는 전체 영상(YouTube)이 나온다. */
function filmLink(id, name, inner) {
    const label = escapeHtml(name);
    return `<a class="yt" href="https://www.youtube.com/watch?v=${encodeURI(id)}" data-yt="${escapeHtml(id)}" data-title="${label}" aria-label="${label} (YouTube)" target="_blank" rel="noopener">${inner}<span class="yt-btn" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></a>`;
}

/** 보일 때만 재생, 벗어나면 멈춤. 움직임 줄이기·데이터 절약이면 첫 장면 그림만 두고 단추로 재생한다. */
function setupFilmLoops() {
    const loops = Array.from(document.querySelectorAll('video.film-loop'));
    const toggle = document.querySelector('[data-film-toggle]');
    if (!loops.length || !('IntersectionObserver' in window)) return;
    let off = window.matchMedia('(prefers-reduced-motion: reduce)').matches || Boolean(navigator.connection && navigator.connection.saveData);
    const seen = new Set();
    const apply = (v) => {
        if (off || !seen.has(v)) { v.pause(); return; }
        if (!v.src) v.src = v.dataset.src;
        v.muted = true;
        v.play().catch(() => {});
    };
    const show = () => {
        if (!toggle) return;
        toggle.innerHTML = off ? svg('<path d="M8 5.5v13l11-6.5z"/>', 16) : svg('<path d="M9 6v12M15 6v12"/>', 16);
        toggle.setAttribute('aria-label', t(off ? 'lw_play' : 'lw_pause'));
    };
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
        apply(e.target);
    }), { threshold: 0.25 });
    loops.forEach((v) => io.observe(v));
    if (toggle) toggle.addEventListener('click', () => { off = !off; loops.forEach(apply); show(); });
    show();
}

/** 캐러셀 카드 하나. 화면 사진이 있으면 폰 틀, 없으면 앱 아이콘을 크게. */
function productCard(project) {
    const category = categoryOf(project);
    const media = project.shot
        ? phone(project, { extra: 'phone-card' })
        : `<span class="ccard-icon"><img src="${encodeURI(project.icon)}" alt="${escapeHtml(t('alt_icon', {name: project.title}))}"
               width="132" height="132" loading="lazy" decoding="async"></span>`;
    if (isService(project)) {
        const ext = (href, label) => `<a class="tile-link" href="${encodeURI(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ${ICONS.chevronSmall}</a>`;
        return `<article class="ccard ccard-iconic ccard-service">
        <a class="ccard-hit" href="#/p/${project.id}">
            <span class="ccard-media">${media}</span>
            <span class="ccard-copy">
                <span class="ccard-cat">${escapeHtml(t('service_platform'))}</span>
                <span class="ccard-name">${escapeHtml(project.title)}</span>
                <span class="ccard-line">${escapeHtml(project.headline || '')}</span>
            </span>
        </a>
        <p class="ccard-links"><a class="tile-link" href="#/p/${project.id}">${escapeHtml(t('service_more'))} ${ICONS.chevronSmall}</a>${project.links.video ? ext(project.links.video, t('service_video')) : ''}</p>
    </article>`;
    }
    const soon = isComing(project);
    return `<article class="ccard ${project.shot ? '' : 'ccard-iconic'}">
        <${soon ? 'div' : 'a'} class="ccard-hit"${soon ? '' : ` href="#/p/${project.id}"`}>
            <span class="ccard-media">${media}</span>
            <span class="ccard-copy">
                <span class="ccard-cat">${escapeHtml(category ? category.name : '')}</span>
                <span class="ccard-name">${escapeHtml(project.title)}</span>
                <span class="ccard-line">${escapeHtml(project.headline || '')}</span>
            </span>
        </${soon ? 'div' : 'a'}>
        <p class="ccard-links">${soon ? `<span class="tile-note tile-soon">${escapeHtml(t('coming_soon'))}</span>` : appStoreLink(project)}</p>
    </article>`;
}

function lineupProjects() {
    // 인기·매출 순(LINEUP_ORDER), 목록에 없는 출시 앱은 화면 사진 있는 것 먼저 맨 뒤에
    const ranked = LINEUP_ORDER.map(byId).filter(p => p && isShipped(p));
    const seen = new Set(ranked.map(p => p.id));
    const rest = state.projects
        .filter(p => isShipped(p) && !seen.has(p.id))
        .sort((a, b) => (b.shot ? 1 : 0) - (a.shot ? 1 : 0) || a.id - b.id);
    return ranked.concat(rest);
}

/**
 * 좌우로 넘기는 줄. 스크롤은 브라우저 것 그대로 쓴다(터치 스와이프·트랙패드 가로 스크롤·
 * 스크롤 스냅이 공짜로 따라온다). 화살표 버튼은 한 화면씩 넘기고, 끝에 닿으면 꺼진다.
 * 카드 안의 링크로 Tab 을 옮기면 브라우저가 그 카드를 보이는 자리로 끌어온다.
 */
function carousel(host, cardsHtml, label) {
    host.innerHTML = `
        <div class="carousel-track" tabindex="0" role="group" aria-label="${escapeHtml(label)}">${cardsHtml}</div>
        <div class="carousel-nav container">
            <button class="carousel-btn" type="button" data-dir="-1" aria-label="${escapeHtml(t('carousel_prev'))}">${ICONS.chevron}</button>
            <button class="carousel-btn" type="button" data-dir="1" aria-label="${escapeHtml(t('carousel_next'))}">${ICONS.chevron}</button>
        </div>`;
    const track = host.querySelector('.carousel-track');
    const [prev, next] = host.querySelectorAll('.carousel-btn');
    const update = () => {
        const max = track.scrollWidth - track.clientWidth - 2;
        prev.disabled = track.scrollLeft <= 2;
        next.disabled = track.scrollLeft >= max;
    };
    const page = (dir) => {
        const card = track.firstElementChild;
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        const step = card ? card.getBoundingClientRect().width + gap : track.clientWidth;
        const n = Math.max(1, Math.floor((track.clientWidth - 40) / step));
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollBy({ left: dir * n * step, behavior: smooth ? 'smooth' : 'auto' });
    };
    prev.addEventListener('click', () => page(-1));
    next.addEventListener('click', () => page(1));
    track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    track.addEventListener('keydown', (e) => {
        if (e.target !== track) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); page(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); page(-1); }
    });
    window.addEventListener('resize', update);
    enableDragScroll(track, page);
    update();
    // 이미지가 늦게 들어와 폭이 바뀌어도 버튼 상태가 맞도록 한 번 더.
    setTimeout(update, 600);
}

/**
 * 마우스로 잡아 끌어서 넘기기. 터치·트랙패드는 브라우저가 이미 해 주므로 마우스일 때만 붙는다.
 * 끄는 동안은 스크롤 스냅을 잠시 끄고, 놓으면 가장 가까운 카드에 맞춰 멈춘다(빠르게 튕기면 한 칸 더).
 * 끌고 난 직후의 클릭은 막아서, 끌다 놓았을 때 카드 링크가 열리지 않게 한다.
 */
function enableDragScroll(track, page) {
    let down = false, moved = false, startX = 0, startLeft = 0, lastX = 0, lastT = 0, v = 0;
    track.addEventListener('dragstart', (e) => e.preventDefault());
    track.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        down = true; moved = false;
        startX = lastX = e.clientX; startLeft = track.scrollLeft; lastT = performance.now(); v = 0;
    });
    window.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) > 5) {
            moved = true;
            track.classList.add('is-dragging');
            try { track.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 등 */ }
        }
        if (!moved) return;
        track.scrollLeft = startLeft - dx;
        const now = performance.now();
        v = (e.clientX - lastX) / Math.max(1, now - lastT);
        lastX = e.clientX; lastT = now;
    });
    const end = () => {
        if (!down) return;
        down = false;
        if (!moved) return;
        track.classList.remove('is-dragging');
        // 빠르게 튕겼으면 그 방향으로 한 칸, 아니면 스냅이 가까운 카드에 맞춘다.
        if (Math.abs(v) > 0.6) page(v < 0 ? 1 : -1);
        setTimeout(() => { moved = false; }, 0);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
}

function renderLineup() {
    const host = document.getElementById('lineupCarousel');
    if (!host) return;
    carousel(host, lineupProjects().map(productCard).join(''), t('carousel_products'));
}

/**
 * 사업 영역 타일 — 렌더링한 3D 이미지, 영역 이름, 한 줄 비전.
 * 비전 아래에 그 영역에서 만든 것의 이름을 두 개까지 작게 적는다(살짝 — 목록이 아니라 단서).
 */
function areaTile(category) {
    const names = worksOf(category.id).slice(0, 2).map(w => escapeHtml(w.name));
    return `<a class="atile" href="#/c/${encodeURIComponent(category.id)}">
        <span class="atile-media">${category.game && category.game.theme ? themeLoop(category.game, category.game.theme.loopSmall) : `<img src="${encodeURI(category.image)}"
            srcset="${variant(category.image, 720)} 720w, ${encodeURI(category.image)} 1440w" sizes="(max-width: 767px) 300px, 380px" alt="" width="1440" height="900"
            loading="lazy" decoding="async">`}</span>
        <span class="atile-copy">
            <span class="atile-name">${escapeHtml(category.name)}</span>
            <span class="atile-vision">${escapeHtml(category.vision)}</span>
            ${names.length ? `<span class="atile-works">${names.join('<span class="atile-dot" aria-hidden="true"></span>')}</span>` : ''}
            <span class="tile-link">${escapeHtml(t('detail'))} ${ICONS.chevronSmall}</span>
        </span>
    </a>`;
}

function domains() {
    // lead 표시가 있는 영역은 맨 앞에 둔다(12/16 대표님: AI 1인 기업 플랫폼을 사업 영역 줄 제일 앞에).
    const list = state.categories.filter(c => c.group === 'domain' && c.image);
    return list.filter(c => c.lead).concat(list.filter(c => !c.lead));
}

/**
 * 영역이 열 개가 되면서 격자로 쌓으면 홈이 다시 길어진다. "모든 제품." 줄과 같은 방식으로
 * 좌우로 넘기는 한 줄에 놓는다.
 */
function renderAreas() {
    const host = document.getElementById('areaGrid');
    if (host) carousel(host, domains().filter(c => c.lead).map(areaTile).join('') + state.projects.filter(isService).map(serviceTile).join('') + domains().filter(c => !c.lead).map(areaTile).join(''), t('carousel_areas'));
}

/** 사업 영역 줄의 서비스 플랫폼 카드 — 영역 타일과 같은 틀, 그림도 같은 3D 렌더(tools/render-areas studio, 10/19 대표님). 링크는 바깥 서비스 페이지·영상. */
function serviceTile(project) {
    const ext = (href, label, name) => `<a class="tile-link" href="${encodeURI(href)}" target="_blank" rel="noopener noreferrer" >${escapeHtml(label)}<span class="sr-only"> - ${escapeHtml(name)}</span> ${ICONS.chevronSmall}</a>`;
    const shot = project.shotWide || project.icon;
    return `<article class="atile atile-service">
        <a class="atile-cover" href="#/p/${project.id}" aria-label="${escapeHtml(project.title)} - ${escapeHtml(t('service_more'))}"></a>
        <span class="atile-media"><img src="${encodeURI(shot)}"
            srcset="${variant(shot, 720)} 720w, ${encodeURI(shot)} 1440w" sizes="(max-width: 767px) 300px, 380px" alt="" width="1440" height="900"
            loading="lazy" decoding="async"></span>
        <span class="atile-copy">
            <span class="atile-name">${escapeHtml(t('service_platform'))}</span>
            <span class="atile-vision">${escapeHtml(project.title)}</span>
            <span class="atile-works">${escapeHtml(project.headline || '')}</span>
            <span class="atile-links"><a class="tile-link" href="#/p/${project.id}">${escapeHtml(t('service_more'))}<span class="sr-only"> - ${escapeHtml(project.title)}</span> ${ICONS.chevronSmall}</a>${project.links.video ? ext(project.links.video, t('service_video'), project.title) : ''}</span>
        </span>
    </article>`;
}

/**
 * 첫 화면의 회전 링.
 *  - 앱마다 원통 둘레의 한 칸(360°/n)에 세우고, 링 전체를 돌려 앞에 올 앱을 고른다.
 *  - 끌기(마우스·터치) · 트랙패드 가로 밀기 · 화살표 버튼 · 좌우 방향키로 돈다. 놓으면 가까운 앱에 멈춘다.
 *  - 가만히 두면 천천히 한 칸씩 돈다. 누가 만지면 잠시 멈춘다.
 *  - 세로 스크롤은 절대 가로채지 않는다(가로 움직임이 더 클 때만 링이 받는다).
 *  - 움직임을 줄이도록 설정했으면 자동 회전 없이, 넘길 때도 애니메이션 없이 바로 바뀐다.
 */
function setupRing() {
    const viewport = document.getElementById('ringViewport');
    const track = document.getElementById('ringTrack');
    const caption = document.getElementById('ringCaption');
    const items = Array.from(document.querySelectorAll('.ring-item'));
    const projects = state.ring || [];
    const n = items.length;
    if (!viewport || !track || !n) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = 360 / n;
    let radius = 0;
    let rot = 0;          // 지금 각도(도)
    let target = 0;       // 멈출 각도
    let front = -1;
    let dragging = false, moved = false, startX = 0, startRot = 0, lastX = 0, lastT = 0, velocity = 0;
    let idleUntil = 0;
    let raf = 0;

    const mod = (a, m) => ((a % m) + m) % m;
    const indexAt = (deg) => mod(Math.round(deg / step), n);

    function layout() {
        const w = items[0].getBoundingClientRect().width || 200;
        // 이웃한 폰끼리 살짝 떨어지도록 둘레를 잡는다.
        radius = Math.round((w / 2 + Math.max(10, w * 0.07)) / Math.tan(Math.PI / n));
        viewport.style.setProperty('--ring-persp', Math.round(radius * 2.1) + 'px');
        items.forEach((el, i) => {
            el.style.transform = `rotateY(${i * step}deg) translateZ(${radius}px)`;
        });
        paint();
    }

    function paint() {
        track.style.transform = `translateZ(${-radius}px) rotateY(${-rot}deg)`;
        items.forEach((el, i) => {
            // 앞에서 벗어난 각도 → 투명도. 옆으로 75° 넘어가면 숨긴다(뒤쪽 폰이 비쳐 어지럽지 않게).
            const rel = ((i * step - rot) % 360 + 540) % 360 - 180;
            const c = Math.cos(rel * Math.PI / 180);
            const o = Math.max(0, (c - 0.26) / 0.74);
            el.style.opacity = o.toFixed(3);
            el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
            el.style.pointerEvents = o > 0.2 ? 'auto' : 'none';
        });
        const f = indexAt(rot);
        if (f !== front) setFront(f);
    }

    function setFront(i) {
        front = i;
        items.forEach((el, k) => {
            el.classList.toggle('is-front', k === i);
            el.tabIndex = k === i ? 0 : -1;
        });
        const p = projects[i];
        if (!p || !caption) return;
        const category = categoryOf(p);
        caption.innerHTML = `
            <p class="ring-cat">${escapeHtml(category ? category.name : '')}</p>
            <p class="ring-name">${escapeHtml(p.title)}</p>
            <p class="ring-line">${escapeHtml(p.headline || '')}</p>
            <p class="tile-links ring-links">
                <a class="tile-link" href="#/p/${p.id}">${escapeHtml(t('more'))} ${ICONS.chevronSmall}</a>
                ${appStoreLink(p)}
            </p>`;
    }

    function animate() {
        raf = 0;
        if (reduce) { rot = target; paint(); return; }
        const d = target - rot;
        if (Math.abs(d) < 0.05) { rot = target; paint(); return; }
        rot += d * 0.14;
        paint();
        raf = requestAnimationFrame(animate);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(animate); };
    const hold = (ms) => { idleUntil = performance.now() + ms; };

    function go(delta) {
        target = Math.round(target / step + delta) * step;
        hold(9000);
        kick();
    }
    function goTo(i) {
        // 가장 가까운 방향으로 돈다.
        const cur = Math.round(target / step);
        let d = mod(i - cur, n);
        if (d > n / 2) d -= n;
        target = (cur + d) * step;
        hold(9000);
        kick();
    }

    // 끌기
    viewport.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragging = true; moved = false;
        startX = lastX = e.clientX; lastT = performance.now();
        startRot = rot; velocity = 0;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        hold(9000);
    });
    window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) > 6) { moved = true; viewport.classList.add('dragging'); try { viewport.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 등 */ } }
        if (!moved) return;
        const w = items[0].getBoundingClientRect().width || 200;
        rot = startRot - dx * (step / (w * 0.9));
        const now = performance.now();
        velocity = (e.clientX - lastX) / Math.max(1, now - lastT);
        lastX = e.clientX; lastT = now;
        target = rot;
        paint();
    });
    const end = () => {
        if (!dragging) return;
        dragging = false;
        viewport.classList.remove('dragging');
        if (!moved) return;
        const w = items[0].getBoundingClientRect().width || 200;
        // 놓는 순간의 속도만큼 조금 더 미끄러진 뒤 가까운 앱에 멈춘다.
        const coast = -velocity * 220 * (step / (w * 0.9));
        target = Math.round((rot + coast) / step) * step;
        hold(9000);
        kick();
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);

    // 끌고 난 뒤의 클릭은 무시하고, 옆 폰을 누르면 그 앱을 앞으로 가져온다.
    items.forEach((el, i) => {
        el.addEventListener('click', (e) => {
            if (moved) { e.preventDefault(); moved = false; return; }
            if (i !== front) { e.preventDefault(); goTo(i); }
        });
    });

    // 트랙패드 가로 밀기(세로 스크롤은 그대로 페이지로 보낸다)
    let wheelAcc = 0, wheelTimer = 0;
    viewport.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        wheelAcc += e.deltaX;
        const w = items[0].getBoundingClientRect().width || 200;
        rot += e.deltaX * (step / (w * 1.4));
        target = rot;
        paint();
        hold(9000);
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => { target = Math.round(rot / step) * step; wheelAcc = 0; kick(); }, 140);
    }, { passive: false });

    // 버튼·방향키
    document.getElementById('ringPrev')?.addEventListener('click', () => go(-1));
    document.getElementById('ringNext')?.addEventListener('click', () => go(1));
    viewport.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    });
    viewport.addEventListener('focusin', () => hold(12000));
    viewport.addEventListener('pointerenter', () => hold(6000));

    // 저절로 천천히 한 칸씩 — 화면에 보이고, 탭이 보이고, 아무도 안 만질 때만.
    let visible = true;
    if ('IntersectionObserver' in window) {
        new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { threshold: 0.2 }).observe(viewport);
    }
    if (!reduce) {
        setInterval(() => {
            if (dragging || !visible || document.hidden) return;
            if (performance.now() < idleUntil) return;
            target = Math.round(target / step + 1) * step;
            kick();
        }, 3600);
    }

    window.addEventListener('resize', layout);
    layout();
}

/**
 * 영역 이미지의 은은한 시차. 화면을 지나가는 동안 그림이 틀 안에서 몇 픽셀 떠오른다.
 * 움직임을 줄이도록 설정했으면 정지.
 */
function setupAreaParallax() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let queued = false;
    const apply = () => {
        queued = false;
        const vh = window.innerHeight;
        document.querySelectorAll('.atile-media img, .atile-media video, .area-hero img').forEach((img) => {
            const r = img.parentElement.getBoundingClientRect();
            if (r.bottom < 0 || r.top > vh) return;
            const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh));
            img.style.setProperty('--py', (t * 14).toFixed(1) + 'px');
        });
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(apply); } };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    window.addEventListener('hashchange', () => setTimeout(queue, 0));
    apply();
}

// =============================================
// LEVEL 1 : CATEGORY
// =============================================

function renderCategoryView(categoryId) {
    const category = state.categories.find(c => c.id === categoryId);
    const body = document.getElementById('categoryBody');
    if (!category || !body) return false;

    if (category.group === 'domain') {
        const list = domains();
        const i = list.findIndex(c => c.id === category.id);
        const prev = list[i - 1], next = list[i + 1];
        const pdNav = `<nav class="pd-nav">
                ${prev ? `<a href="#/c/${prev.id}"><span class="pd-nav-label">${escapeHtml(t('prev'))}</span>${escapeHtml(prev.name)}</a>` : '<span></span>'}
                ${next ? `<a href="#/c/${next.id}" style="text-align:right"><span class="pd-nav-label">${escapeHtml(t('next'))}</span>${escapeHtml(next.name)}</a>` : '<span></span>'}
            </nav>`;
        if (category.game) {
            body.innerHTML = gamePage(category) + pdNav;
            setupGamePage(body);
            return true;
        }
        body.innerHTML = `
            <a class="back-link" href="#areas">${ICONS.arrowLeft} ${escapeHtml(t('back_home'))}</a>
            <header class="detail-head detail-head-center">
                <p class="detail-eyebrow">${escapeHtml(category.name)}</p>
                <h1 class="detail-title">${escapeHtml(category.vision)}</h1>
                <p class="detail-intro">${escapeHtml(category.lede)}</p>
                ${category.site ? `<p class="area-cta"><a class="btn btn-primary" href="${encodeURI(state.lang === 'ko' ? category.site.ko : category.site.other)}">${escapeHtml(t('lw_site'))}</a></p>` : ''}
            </header>
            ${category.image ? `<div class="area-hero"><img src="${encodeURI(category.image)}" alt=""
                width="1440" height="900" fetchpriority="high" decoding="async"></div>` : ''}
            ${category.video ? `<figure class="area-video">
                <video controls playsinline preload="none" poster="${encodeURI(category.video.poster)}" aria-label="${escapeHtml(t(category.video.caption || 'lw_video'))}"${category.video.ratio ? ` style="aspect-ratio:${escapeHtml(category.video.ratio)}"` : ''}>
                    <source src="${encodeURI(category.video.src)}" type="video/mp4">
                    ${category.video.track ? `<track kind="subtitles" src="${encodeURI(category.video.track.src)}" srclang="${escapeHtml(category.video.track.lang)}" label="${escapeHtml(category.video.track.label)}"${state.lang !== 'ko' ? ' default' : ''}>` : ''}</video>
                <figcaption>${escapeHtml(t(category.video.caption || 'lw_video'))}</figcaption>
            </figure>` : ''}
            ${worksSection(category.id)}
            <nav class="pd-nav">
                ${prev ? `<a href="#/c/${prev.id}"><span class="pd-nav-label">${escapeHtml(t('prev'))}</span>${escapeHtml(prev.name)}</a>` : '<span></span>'}
                ${next ? `<a href="#/c/${next.id}" style="text-align:right"><span class="pd-nav-label">${escapeHtml(t('next'))}</span>${escapeHtml(next.name)}</a>` : '<span></span>'}
            </nav>`;
        return true;
    }

    // 앱 갈래: 나와 있는 앱이 하나도 없으면 이 화면은 없다.
    const items = shippedOf(categoryId);
    if (!items.length) return false;
    body.innerHTML = `
        <a class="back-link" href="#lineup">${ICONS.arrowLeft} ${escapeHtml(t('back_home'))}</a>
        <header class="detail-head detail-head-center">
            <p class="detail-eyebrow">${escapeHtml(category.name)}</p>
            <h1 class="detail-title">${escapeHtml(category.vision)}</h1>
            <p class="detail-intro">${escapeHtml(category.lede)}</p>
        </header>
        <div class="card-grid">${items.map(productCard).join('')}</div>
    `;
    return true;
}

/**
 * 게임 소개 화면(Lostward) — apple.com 제품 페이지 구성(12/14 대표님 "애플 스타일로… 앱 스토어 처럼 만들면 안되고 동영상 있으니 확인해서").
 * 큰 로고·제목 → 티저 10초(소리 끈 채 반복, 대표님 12/14 17:2x "메인 상단 티저 영상으로 교체") → 하이라이트(가로로 넘김) → 소리 있는 플레이 영상 → 소설 → 마무리.
 * 영상은 App Store 심사에 낸 실기기 녹화를 편집한 것. 숫자 칸은 대표님 12/14 17:2x "지워"로 뺌. 받기 단추는 12/28 App Store 출시로 켬.
 */
function gamePage(category) {
    const g = category.game;
    const pick = (o) => encodeURI(state.lang === 'ko' ? o.ko : o.other);
    const site = category.site ? pick(category.site) : '';
    const novel = worksOf(category.id).find(w => w.image && w.image.includes('novel'));
    const hl = Array.from({ length: 6 }, (_, k) => `<figure class="lw-card">
                    <img src="${pick(g.hl)}${k + 1}.webp" alt="" width="788" height="355" loading="lazy" decoding="async">
                    <figcaption><b>${escapeHtml(t('lw_g' + (k + 1) + '_t'))}</b> ${escapeHtml(t('lw_g' + (k + 1) + '_b'))}</figcaption>
                </figure>`).join('');
    const play = svg('<path d="M8 5.5v13l11-6.5z"/>', 16);
    return `
            <a class="back-link" href="#areas">${ICONS.arrowLeft} ${escapeHtml(t('back_home'))}</a>
            <article class="lw">
            <section class="lw-hero">
                <img class="lw-logo" src="${encodeURI(g.logo)}" alt="${escapeHtml(category.name)}" width="1428" height="408" decoding="async">
                <h1 class="lw-title">${escapeHtml(category.vision)}</h1>
                <p class="lw-lede">${escapeHtml(category.lede)}</p>
                <div class="lw-actions">
                    ${g.appstore ? `<a class="lw-btn" href="${encodeURI(g.appstore)}" target="_blank" rel="noopener">${escapeHtml(t('link_appstore'))}</a>` : ''}
                    <button type="button" class="lw-btn lw-btn-quiet" data-lw-watch>${play}<span>${escapeHtml(t('lw_watch'))}</span></button>
                    ${site ? `<a class="lw-more" href="${site}">${escapeHtml(t('lw_site'))} ${ICONS.chevronSmall}</a>` : ''}
                </div>
                <p class="lw-soon">${escapeHtml(t('lw_store'))}</p>
                <div class="lw-stage">
                    <video class="lw-loop" muted loop playsinline preload="metadata" poster="${encodeURI(g.loopPoster)}" width="1280" height="720" aria-label="${escapeHtml(t('lw_teaser'))}">
                        <source src="${encodeURI(g.loop)}" type="video/mp4"></video>
                    <div class="lw-ctrls">
                        <button type="button" class="lw-toggle" data-lw-sound aria-label="${escapeHtml(t('lw_sound_on'))}"></button>
                        <button type="button" class="lw-toggle" data-lw-toggle aria-label="${escapeHtml(t('lw_pause'))}"></button>
                    </div>
                </div>
            </section>
            <section class="lw-sec" aria-labelledby="lwHl">
                <div class="lw-row-head">
                    <h2 class="lw-h" id="lwHl">${escapeHtml(t('lw_hl'))}</h2>
                    <div class="lw-arrows">
                        <button type="button" data-lw-step="-1" aria-label="${escapeHtml(t('prev'))}">${svg('<path d="m15 6-6 6 6 6"/>', 18)}</button>
                        <button type="button" data-lw-step="1" aria-label="${escapeHtml(t('next'))}">${svg('<path d="m9 6 6 6-6 6"/>', 18)}</button>
                    </div>
                </div>
                <div class="lw-cards" tabindex="0">${hl}</div>
            </section>
            ${g.theme ? `<section class="lw-sec lw-film" id="lwTheme" aria-labelledby="lwThemeH">
                <h2 class="lw-h" id="lwThemeH">${escapeHtml(t('lw_theme_h'))}</h2>
                <p class="lw-sub">${escapeHtml(t('lw_theme_s'))}</p>
                <div class="ftile-film">${filmLink(g.theme.yt, t('lw_theme'), `<img src="${encodeURI(g.theme.poster)}" alt="" width="1280" height="720" loading="lazy" decoding="async">`)}</div>
            </section>` : ''}
            <section class="lw-sec lw-film" id="lwFilm" aria-labelledby="lwFilmH">
                <h2 class="lw-h" id="lwFilmH">${escapeHtml(t('lw_film_h'))}</h2>
                <p class="lw-sub">${escapeHtml(t('lw_film_s'))}</p>
                ${g.yt ? `<a class="yt" href="https://www.youtube.com/watch?v=${pick(g.yt)}" data-yt="${pick(g.yt)}" data-title="${escapeHtml(t('lw_video'))}" aria-label="${escapeHtml(t('lw_video'))} (YouTube)" target="_blank" rel="noopener"><img src="${pick(g.filmPoster)}" alt="" width="1280" height="576" loading="lazy" decoding="async"><span class="yt-btn" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></a>`
                    : `<video controls playsinline preload="none" poster="${pick(g.filmPoster)}" width="1280" height="576" aria-label="${escapeHtml(t('lw_video'))}">
                    <source src="${pick(g.film)}" type="video/mp4"></video>`}
            </section>
            ${novel ? `<section class="lw-sec lw-story">
                <img src="${encodeURI(g.novel)}" alt="${escapeHtml(novel.alt || '')}" width="1200" height="750" loading="lazy" decoding="async">
                <div class="lw-story-copy">
                    <p class="lw-eyebrow">${escapeHtml(novel.name)}</p>
                    <h2 class="lw-h">${escapeHtml(novel.title)}</h2>
                    ${novel.body ? `<p>${escapeHtml(novel.body)}</p>` : ''}
                    <a class="lw-more" href="${pick(g.story)}">${escapeHtml(t('lw_story_link'))} ${ICONS.chevronSmall}</a>
                </div>
            </section>` : ''}
            <section class="lw-sec lw-close">
                <img class="lw-logo" src="${encodeURI(g.logo)}" alt="" width="1428" height="408" loading="lazy" decoding="async">
                <p class="lw-soon">${escapeHtml(t('lw_store'))}</p>
                <div class="lw-actions">
                    ${g.appstore ? `<a class="lw-btn" href="${encodeURI(g.appstore)}" target="_blank" rel="noopener">${escapeHtml(t('link_appstore'))}</a>` : ''}
                    ${site ? `<a class="lw-more" href="${site}">${escapeHtml(t('lw_site'))} ${ICONS.chevronSmall}</a>` : ''}
                </div>
            </section>
            </article>`;
}

/** 게임 소개 화면의 움직임: 위 영상 자동 재생(움직임 줄이기·데이터 절약이면 멈춘 채), 멈춤 단추, 하이라이트 넘기기, 플레이 영상으로 이동. */
function setupGamePage(root) {
    const loop = root.querySelector('.lw-loop'), toggle = root.querySelector('[data-lw-toggle]');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
    const icon = { pause: svg('<path d="M9 6v12M15 6v12"/>', 16), play: svg('<path d="M8 5.5v13l11-6.5z"/>', 16) };
    const show = () => {
        const on = loop && !loop.paused;
        toggle.innerHTML = on ? icon.pause : icon.play;
        toggle.setAttribute('aria-label', t(on ? 'lw_pause' : 'lw_play'));
    };
    const sound = root.querySelector('[data-lw-sound]');
    const vol = { on: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>', 16),
                  off: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>', 16) };
    const showSound = () => {
        sound.innerHTML = loop.muted ? vol.off : vol.on;
        sound.setAttribute('aria-label', t(loop.muted ? 'lw_sound_on' : 'lw_sound_off'));
    };
    if (loop && sound) {
        loop.addEventListener('volumechange', showSound);
        sound.addEventListener('click', () => { loop.muted = !loop.muted; if (!loop.muted && loop.paused) loop.play().catch(() => {}); });
        showSound();
    }
    if (loop && toggle) {
        loop.addEventListener('play', show); loop.addEventListener('pause', show);
        toggle.addEventListener('click', () => { loop.paused ? loop.play().catch(() => {}) : loop.pause(); });
        if (!still) loop.play().catch(show);
        show();
    }
    const row = root.querySelector('.lw-cards');
    root.querySelectorAll('[data-lw-step]').forEach((b) => b.addEventListener('click', () => {
        const card = row.querySelector('.lw-card');
        row.scrollBy({ left: Number(b.dataset.lwStep) * (card ? card.getBoundingClientRect().width + 16 : 320), behavior: still ? 'auto' : 'smooth' });
    }));
    const watch = root.querySelector('[data-lw-watch]'), film = root.querySelector('#lwFilm');
    if (watch && film) watch.addEventListener('click', () => {
        film.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
        const v = film.querySelector('video'), y = film.querySelector('a.yt');
        if (loop) loop.pause();
        if (v) v.play().catch(() => {}); else if (y) y.click();
    });
}

/**
 * 영역 화면의 "그동안 만든 것". 실제 화면 사진 한 장, 짧은 제목, 한두 문장.
 * 상태(출시·개발 중 따위)와 숫자 자랑은 싣지 않는다 — 그런 글자는 works.json 에도 두지 않는다.
 * 세 개면 첫 사례를 넓게, 나머지를 두 칸으로 놓는다.
 */
function worksSection(categoryId) {
    const works = worksOf(categoryId).slice(0, 4);
    if (!works.length) return '';
    return `<section class="works" aria-labelledby="worksTitle">
        <h2 class="works-title" id="worksTitle">${escapeHtml(t('works_title'))}</h2>
        <div class="works-grid" data-n="${works.length}">
            ${works.map(workCard).join('')}
        </div>
    </section>`;
}

/** phone: true 면 세로 앱 화면 — 회색 판 가운데에서 폰 화면이 위로 솟는다. 아니면 가로 화면 한 장. */
function workCard(work) {
    const [w, h] = work.phone ? [600, 1304] : [1200, 750];
    return `<article class="work">
        ${work.image ? `<div class="work-media${work.phone ? ' is-phone' : ''}"><img src="${encodeURI(work.image)}" alt="${escapeHtml(work.alt || '')}"
            width="${w}" height="${h}" loading="lazy" decoding="async"></div>` : ''}
        <div class="work-copy">
            <p class="work-name">${escapeHtml(work.name)}</p>
            <h3 class="work-head">${escapeHtml(work.title)}</h3>
            ${work.body ? `<p class="work-body">${escapeHtml(work.body)}</p>` : ''}
        </div>
    </article>`;
}

// =============================================
// LEVEL 2 : PROJECT
// =============================================

function renderProjectView(projectId) {
    const project = state.projects.find(p => p.id === projectId);
    const body = document.getElementById('projectBody');
    if (project && project.id === GAI_ID && body) return renderGaiView(project, body);
    if (isService(project) && body) return renderServiceView(project, body);
    if (!isShipped(project) || !body) return false;

    const category = categoryOf(project);
    const siblings = shippedOf(project.category);
    const index = siblings.findIndex(p => p.id === project.id);
    const prev = siblings[index - 1];
    const next = siblings[index + 1];
    const story = project.story || {};
    const links = project.links || {};
    const linkKeys = Object.keys(LINK_LABELS).filter(key => links[key]);
    const backLabel = category ? category.name : t('home');

    body.innerHTML = `
        <a class="back-link" href="#/c/${encodeURIComponent(project.category)}">
            ${ICONS.arrowLeft} ${escapeHtml(state.lang === 'ko' ? backLabel + toParticle(backLabel) : t('back_to', {name: backLabel}))}
        </a>

        <div class="pd-top ${project.shot ? 'pd-top-shot' : ''}">
            <div class="pd-copy">
                <header class="pd-head">
                    <img class="pd-icon" src="${encodeURI(project.icon)}" alt="${escapeHtml(project.title)} 앱 아이콘" width="76" height="76">
                    <div>
                        <h1 class="pd-title">${escapeHtml(project.title)}</h1>
                        ${category ? `<p class="pd-badges"><span class="pd-cat">${escapeHtml(category.name)}</span></p>` : ''}
                    </div>
                </header>
                ${project.headline ? `<p class="pd-headline">${escapeHtml(project.headline)}</p>` : ''}
                <p class="pd-lede">${escapeHtml(project.summary)}</p>
                ${linkKeys.length ? `<div class="pd-links">${linkKeys.map((key, i) =>
                    `<a class="btn ${i === 0 ? 'btn-primary' : 'btn-ghost'}" href="${encodeURI(links[key])}"
                        target="_blank" rel="noopener noreferrer">${escapeHtml(t(LINK_LABELS[key]))}</a>`).join('')}</div>` : ''}
            </div>
            ${project.shot ? `<div class="pd-media">${phone(project, { eager: true })}</div>` : ''}
        </div>

        ${story.why ? `<section class="pd-why">
            <p class="story-q">${escapeHtml(t('why_title'))}</p>
            <p>${escapeHtml(story.why)}</p>
        </section>` : ''}

        <nav class="pd-nav">
            ${prev ? `<a href="#/p/${prev.id}"><span class="pd-nav-label">${escapeHtml(t('prev'))}</span>${escapeHtml(prev.title)}</a>` : '<span></span>'}
            ${next ? `<a href="#/p/${next.id}" style="text-align:right"><span class="pd-nav-label">${escapeHtml(t('next'))}</span>${escapeHtml(next.title)}</a>` : '<span></span>'}
        </nav>
    `;
    return true;
}

/**
 * 서비스 플랫폼(AI 개발 스튜디오 등)의 자세히 페이지 — 다른 제품처럼 홈페이지 안에서 연다(10/19 대표님).
 * 마크(아이콘) 없이 제목·문구·버튼, 그 아래 실제 화면(works.json 의 "studio"), 맨 아래 영상.
 */
function renderServiceView(project, body) {
    const links = project.links || {};
    const videoId = (String(links.video || '').match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/) || [])[1];
    body.innerHTML = `
        <a class="back-link" href="#areas">${ICONS.arrowLeft} ${escapeHtml(t('back_home'))}</a>

        <div class="pd-top">
            <div class="pd-copy">
                <header class="pd-head pd-head-plain">
                    <div>
                        <p class="pd-badges"><span class="pd-cat">${escapeHtml(t('service_platform'))}</span></p>
                        <h1 class="pd-title">${escapeHtml(project.title)}</h1>
                    </div>
                </header>
                ${project.headline ? `<p class="pd-headline">${escapeHtml(project.headline)}</p>` : ''}
                ${project.summary && project.summary !== project.headline ? `<p class="pd-lede">${escapeHtml(project.summary)}</p>` : ''}
                <div class="pd-links">
                    <a class="btn btn-primary" href="${encodeURI(links.web)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('link_web'))}</a>
                    ${links.video ? `<a class="btn btn-ghost" href="${encodeURI(links.video)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('service_video'))}</a>` : ''}
                </div>
            </div>
        </div>

        ${worksSection('studio')}

        ${videoId ? `<section class="pd-service-video" aria-label="${escapeHtml(t('service_video'))}">
            <div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="${escapeHtml(project.title)}" loading="lazy"
                referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
        </section>` : ''}
    `;
    return true;
}

/**
 * G-AI-Studio(정부지원사업 공고 분석·초안 작성 보조) 소개 — 한국어 전용 안내 페이지(10/20 대표님 승인).
 * 문의는 메일 문의(주소는 글자로 보이지 않고 눌렀을 때만 만들어진다). 계좌번호는 싣지 않고 "문의 후 안내".
 * 과장·선정 보장 금지, AI 초안 작성 보조 고지 포함. 가격은 시험 가격이며 바뀔 수 있다.
 */
const GAI_ID = 87;
const GAI_PAGE = {
    badge: '서비스 플랫폼',
    lede: '평가 항목과 배점을 읽고, 공고 기준 목차를 잡고, 내 회사 자료에 근거한 초안과 도식을 만들어 드립니다. 한글(HWPX) 양식에 채우는 작업까지 돕습니다.',
    notice: 'AI를 활용한 정부지원사업 사업계획서 초안 작성 보조 서비스입니다. 초안·구조화·서식을 돕고, 검토·사실 확인·수정과 최종 제출은 고객이 합니다. 선정을 보장하지 않으며, 법률·세무·회계 자문이나 선정 가능성 평가를 대신하지 않습니다.',
    cta: '무료 체험 문의',
    ctaNote: '무료 체험은 1회, 공고 1건에 대해 분석 요약과 목차, 샘플 항목 1개를 보여 드리며 추가 비용은 없습니다. 문의 메일에 적어 주신 정보는 답변과 견적에만 사용합니다.',
    mailSubject: 'G-AI-Studio 무료 체험 문의',
    mailBody: '아래 내용을 적어 보내 주세요.\n\n이름:\n회사/기관:\n유형(컨설팅사/기관/중소기업/예비창업자):\n관심 공고(공고 이름이나 주소, 선택):\n\n※ 주민등록번호·계좌번호 등 민감한 정보는 적지 말아 주세요.',
    doTitle: '이런 일을 합니다',
    does: [
        ['공고 분석', '평가 항목·배점, 자격·결격, 가점, 제출 서류, 분량 제한을 공고명·출처와 함께 필요한 범위의 원문 인용으로 정리합니다.'],
        ['공고 기준 목차', '배점이 높은 항목에 분량을 맞춰 목차와 분량 배분을 제안합니다.'],
        ['근거 기반 초안', '올려 주신 회사 자료에서 사실을 가져오고, 자료에 없는 사실은 만들지 않고 [확인 필요]로 표시합니다.'],
        ['도식 그림', '사업 모델, 추진 체계 같은 도식을 그려 문서에 넣습니다. 수치와 내용은 함께 검수합니다.'],
        ['파일로 내보내기', '한글(HWPX) 양식 채우기, DOCX, PDF, 발표형 PPTX/PDF. 양식 구조에 따라 가능 여부가 달라지며 착수 전에 알려 드립니다.']
    ],
    stepsTitle: '진행 순서',
    steps: ['무료 체험 문의', '공고와 회사 자료 전달', '샘플 확인', '견적 안내와 입금', '초안 전달', '수정 반영'],
    priceTitle: '가격 안내',
    priceNote: '현재는 시험 가격이며 바뀔 수 있습니다. 표시 금액은 개인·소규모 사업자 기준 부가세 포함, 기관·기업은 부가세 별도입니다. 공고 난이도(분량, 양식, 자료 양)에 따라 범위 안에서 견적하며, 포함된 수정 횟수를 넘는 요청은 건별로 협의합니다.',
    prices: [
        ['체험', '무료 1회', '공고 1건 분석 요약, 목차 제안, 샘플 항목 1개'],
        ['초안', '9만 9천원부터', '공고 분석, 목차, 전체 항목 초안, 수정 1회 · 영업일 3~5일'],
        ['표준', '29만 9천원부터', '초안 + 회사 자료 반영, 도식, 검토 1회, 가능한 경우 양식 채우기 · 영업일 5~7일'],
        ['고급', '59만 9천원부터', '표준 + 발표형 문서, 검토 2회, 질문으로 자료 보강 · 영업일 7~10일'],
        ['기관·컨설팅사', '협의', '컨설턴트 검수를 전제로 한 파일럿, 이후 월 이용권 49만원부터']
    ],
    pay: '결제는 문의 후 안내드리는 계좌이체와 세금계산서로 진행합니다.',
    faqTitle: '자주 묻는 질문',
    faq: [
        ['직접 써 주는 서비스인가요?', '아닙니다. AI로 초안을 만들고 구조와 서식을 돕는 보조 서비스입니다. 내용의 사실 확인과 최종 제출은 고객이 합니다.'],
        ['선정되나요?', '보장하지 않습니다. 선정 여부는 평가위원, 경쟁률 등 외부 요인에 달려 있습니다.'],
        ['AI가 만든 글에 틀린 내용이 있을 수 있나요?', '있을 수 있습니다. 출처가 없는 수치는 [확인 필요]로 표시하니, 수치와 고유명사는 꼭 확인해 주세요.'],
        ['내 자료는 어떻게 처리되나요?', '초안을 만들기 위해 자료 일부가 외부 AI 서비스로 전송될 수 있습니다. 보내 주신 문의 내용과 자료는 견적·작성·정산 목적으로만 쓰며, 주민등록번호·계좌번호·타인의 개인정보는 올리지 말아 주세요. 삭제를 원하시면 요청해 주세요.'],
        ['공고에서 AI 사용을 제한하면요?', '공고마다 조건이 다릅니다. 신청 전에 공고의 AI 사용 조건을 확인해 주시고, 필요하면 함께 확인해 드립니다.'],
        ['한글에서 잘 열리나요?', '착수 전에 양식 호환성을 안내하고, 납품 전에 파일 구조를 검증한 뒤 한글에서 열어 표·도식·서식을 확인합니다.']
    ]
};

function renderGaiView(project, body) {
    const G = GAI_PAGE;
    const href = 'mailto:' + contactEmail() + '?subject=' + encodeURIComponent(G.mailSubject) + '&body=' + encodeURIComponent(G.mailBody);
    body.innerHTML = `
        <a class="back-link" href="#areas">${ICONS.arrowLeft} ${escapeHtml(t('back_home'))}</a>

        <div class="pd-top">
            <div class="pd-copy">
                <header class="pd-head pd-head-plain">
                    <div>
                        <p class="pd-badges"><span class="pd-cat">${escapeHtml(G.badge)}</span></p>
                        <h1 class="pd-title">${escapeHtml(project.title)}</h1>
                    </div>
                </header>
                <p class="pd-headline">${escapeHtml(project.headline)}</p>
                <p class="pd-lede">${escapeHtml(G.lede)}</p>
                <div class="pd-links"><a class="btn btn-primary" href="${href}">${escapeHtml(G.cta)}</a></div>
                <p class="gai-note">${escapeHtml(G.ctaNote)}</p>
                <p class="gai-notice">${escapeHtml(G.notice)}</p>
            </div>
        </div>

        <section class="gai-sec" aria-labelledby="gaiDo">
            <h2 class="works-title" id="gaiDo">${escapeHtml(G.doTitle)}</h2>
            <ul class="gai-grid">${G.does.map(d => `<li class="gai-card"><h3>${escapeHtml(d[0])}</h3><p>${escapeHtml(d[1])}</p></li>`).join('')}</ul>
        </section>

        <section class="gai-sec" aria-labelledby="gaiSteps">
            <h2 class="works-title" id="gaiSteps">${escapeHtml(G.stepsTitle)}</h2>
            <ol class="gai-steps">${G.steps.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ol>
        </section>

        <section class="gai-sec" aria-labelledby="gaiPrice">
            <h2 class="works-title" id="gaiPrice">${escapeHtml(G.priceTitle)}</h2>
            <p class="gai-note">${escapeHtml(G.priceNote)}</p>
            <ul class="gai-prices">${G.prices.map(r => `<li><span class="gp-name">${escapeHtml(r[0])}</span><span class="gp-price">${escapeHtml(r[1])}</span><span class="gp-desc">${escapeHtml(r[2])}</span></li>`).join('')}</ul>
            <p class="gai-note">${escapeHtml(G.pay)}</p>
        </section>

        <section class="gai-sec" aria-labelledby="gaiFaq">
            <h2 class="works-title" id="gaiFaq">${escapeHtml(G.faqTitle)}</h2>
            <div class="gai-faq">${G.faq.map(f => `<details><summary>${escapeHtml(f[0])}</summary><p>${escapeHtml(f[1])}</p></details>`).join('')}</div>
            <div class="pd-links"><a class="btn btn-primary" href="${href}">${escapeHtml(G.cta)}</a></div>
        </section>
    `;
    return true;
}

/**
 * Korean particle for "-(으)로": 로 after a vowel or final ㄹ, 으로 otherwise.
 * Falls back to 으로 for non-Hangul endings.
 */
function toParticle(word) {
    const last = String(word || '').trim().slice(-1);
    const code = last.charCodeAt(0);
    if (!(code >= 0xAC00 && code <= 0xD7A3)) return '으로';
    const finalJamo = (code - 0xAC00) % 28;
    return (finalJamo === 0 || finalJamo === 8) ? '로' : '으로';
}

// =============================================
// INTERACTIONS
// =============================================

/** 꼬리말의 "문의" 링크. 주소는 글자로 보이지 않고 href 로만 들어간다. */
function setupContact() {
    const link = document.getElementById('contactLink');
    if (!link) return;
    link.href = 'mailto:' + contactEmail();
    link.hidden = false;
    const cta = document.getElementById('collabCta');
    if (cta) { cta.href = 'mailto:' + contactEmail(); cta.hidden = false; }
}

function escapeHtml(text) {
    return String(text == null ? '' : text)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// =============================================
// FALLBACK DATA
// Used only when data/*.json cannot be read. Real entries only.
// The projects below are the App Store releases, kept in step with
// data/projects.json (status "출시").
// =============================================

function getDefaultCategories() {
    // data/categories.json 과 같은 내용. 그 파일을 고치면 여기도 같이 고친다.
    return [
        {"id": "lostward", "group": "domain", "name": "Lostward", "vision": "잃어버린 것은, 이 마을 아래로.", "lede": "길 잃은 사람들이 도착하는 마을의 이야기. 생존 액션 게임 Lostward와 소설 「문 아래의 발소리」로 이어지는 크리에이티브랩의 세계입니다.", "image": "assets/areas/lostward.webp", "site": {"ko": "/lostward/", "other": "/lostward/en/"}, "game": {"appstore": "https://apps.apple.com/app/id6846908481", "logo": "assets/lostward/logo.webp", "loop": "assets/lostward/teaser.mp4", "loopPoster": "assets/lostward/teaser-poster.webp", "film": {"ko":"lostward/media/gameplay-ko.mp4","other":"lostward/media/gameplay-en.mp4"}, "yt": {"ko":"IH2ckS1KHoA","other":"ROKYJaVTaB8"}, "filmPoster": {"ko":"lostward/media/gameplay-poster-ko.jpg","other":"lostward/media/gameplay-poster-en.jpg"}, "hl": {"ko": "assets/lostward/hl-ko-", "other": "assets/lostward/hl-en-"}, "novel": "assets/works/lostward-novel.webp", "story": {"ko": "/lostward/story/#sample", "other": "/lostward/en/story/#sample"}}},
        {"id": "ai", "group": "domain", "name": "AI · 인프라", "vision": "지능을, 손안에.", "lede": "인식과 추론이 기기 안에서 일어납니다. 연결이 끊겨도 생각은 멈추지 않고, 당신의 말과 사진은 당신 곁에 남습니다.", "image": "assets/areas/ai.webp"},
        {"id": "solo", "group": "domain", "lead": true, "name": "AI 1인 기업 플랫폼", "vision": "한 사람의 회사를, 여럿이 일하듯.", "lede": "크리에이티브랩은 대표 한 사람과 여러 AI가 역할을 나눠 일합니다. 일을 나누고, 실행 전에 승인받고, 기록하고, 검증하는 이 운영 체계를 다른 작은 회사도 쓸 수 있는 모습으로 준비하고 있습니다.", "image": "assets/areas/solo.webp", "video": {"src": "assets/areas/solo-intro.mp4", "poster": "assets/areas/solo-intro-poster.jpg", "ratio": "16 / 9", "caption": "area_intro_video", "track": {"src": "assets/areas/solo-intro-en.vtt", "lang": "en", "label": "English"}}},
        {"id": "platform", "group": "domain", "name": "플랫폼 · 서비스", "vision": "보이지 않는 곳까지, 단단하게.", "lede": "사람과 사람, 조직 안의 일을 잇는 바탕. 화면 뒤의 구조까지 같은 기준으로 다듬습니다.", "image": "assets/areas/platform.webp"},
        {"id": "fintech", "group": "domain", "name": "핀테크 · 투자", "vision": "숫자를, 읽히게.", "lede": "시세와 가계의 숫자를 누구나 읽을 수 있는 모양으로. 계산은 정확하게, 설명은 간결하게.", "image": "assets/areas/fintech.webp"},
        {"id": "chain", "group": "domain", "name": "블록체인 · 분산", "vision": "신뢰를, 구조로.", "lede": "기록이 서로를 증명하는 방식. 분산된 기술을 일상의 도구로 옮겨 옵니다.", "image": "assets/areas/chain.webp"},
        {"id": "security", "group": "domain", "name": "보안 · 프라이버시", "vision": "모으지 않으면, 새지 않습니다.", "lede": "회원가입도, 서버에 쌓이는 개인정보도 없는 설계. 지키는 가장 좋은 방법은 처음부터 갖지 않는 것입니다.", "image": "assets/areas/security.webp"},
        {"id": "quantum", "group": "domain", "name": "양자보안", "vision": "다음 시대의 암호를, 오늘.", "lede": "양자 컴퓨터가 오는 날에도 오늘의 비밀이 비밀로 남도록. 암호의 다음 세대를 바라봅니다.", "image": "assets/areas/quantum.webp"},
        {"id": "gameai", "group": "domain", "name": "게임 AI", "vision": "생각하는 상대를, 주머니에.", "lede": "바둑과 체스, 장기의 엔진이 휴대폰 안에서 수를 읽습니다. 서버를 부르지 않아도 한 판이 끝까지 이어집니다.", "image": "assets/areas/gameai.webp"},
        {"id": "language", "group": "domain", "name": "언어 · 음성", "vision": "말이, 기기 안에서 풀립니다.", "lede": "받아 적고, 옮기고, 소리 내어 읽는 일. 목소리와 문장은 네트워크 밖으로 나가지 않습니다.", "image": "assets/areas/language.webp"},
        {"id": "media", "group": "domain", "name": "미디어 · 음악", "vision": "화면과 소리를, 원하는 자리로.", "lede": "작은 화면의 영상을 큰 화면으로, 거실을 무대로. 중계 서버 없이 기기와 기기를 잇습니다.", "image": "assets/areas/media.webp"},
        {"id": "care", "group": "domain", "name": "헬스케어", "vision": "매일의 건강을, 조용히 곁에서.", "lede": "재고, 챙기고, 깨우는 일. 기록은 기기 안에만 남고, 큰 글씨와 단순한 조작으로 다듬었습니다.", "image": "assets/areas/care.webp"},
        {"id": "life", "group": "app", "name": "생활·미디어", "vision": "매일 여는 것들.", "lede": "날짜와 길, 음악과 큰 화면. 하루의 가장 가까운 자리에 놓이는 앱."},
        {"id": "work", "group": "app", "name": "업무·생산성", "vision": "일은 덜고, 생각은 더.", "lede": "받아 적고, 정리하고, 건네는 일을 더 가볍게."},
        {"id": "game", "group": "app", "name": "게임·두뇌", "vision": "판 위의 깊이.", "lede": "바둑과 장기, 체스와 오락실, 삼국의 천하와 도시 하나. 깊게 생각하고 가볍게 즐기는 판."},
        {"id": "learn", "group": "app", "name": "학습·시험", "vision": "배움이 멈추지 않도록.", "lede": "어학과 시험, 기타와 진로까지. 어디서든 이어지는 배움."},
        {"id": "health", "group": "app", "name": "건강·기록", "vision": "몸의 기록은, 당신 곁에.", "lede": "재고, 적고, 한눈에 봅니다. 기록은 기기 안에만 남습니다."},
        {"id": "shop", "group": "app", "name": "쇼핑·가격비교", "vision": "고르는 시간을 짧게.", "lede": "흩어진 값을 한곳에 모아, 조건에 맞는 것만."}
    ];
}

/**
 * The App Store releases, copied from data/projects.json (status "출시").
 * Must stay in step with that file. Story text lives only in the JSON.
 */
function getDefaultProjects() {
    return [
        { id: 1, title: '대한민국 달력', category: 'life', status: '출시',
          summary: '음력·공휴일·간지·절기를 한 화면에서 보는 한국형 달력. 음력 변환과 공휴일 규칙을 서버 없이 기기 안에서 계산해 비행기 모드에서도 동작하고, 홈 화면 위젯도 음력을 직접 계산해 보여 줍니다. iPhone 위젯에는 30일 안에 다가오는 기념일이 나오고 공휴일·대체공휴일은 빨간색으로 표시됩니다.',
          icon: 'assets/icons/calendar.png', links: {'appstore':'https://apps.apple.com/app/id6786585716','googleplay':'https://play.google.com/store/apps/details?id=com.modeun.kookmin_calendar'} },
        { id: 2, title: '오늘의 노래', category: 'life', status: '출시',
          summary: '날씨·기분·취향으로 하루에 한 곡을 골라 주는 음악 추천. 국가별 인기 차트를 공개된 음악 정보에서 직접 조합해 자체 서버 없이 운영하고, \'끝까지 듣기\' 한 번이면 추천곡을 유튜브에서 전곡으로 이어 듣습니다. iPhone 홈 화면·잠금 화면 위젯으로 앱을 열지 않아도 오늘의 곡을 보고, 누르면 그 곡이 열립니다.',
          icon: 'assets/icons/song.png', links: {'appstore':'https://apps.apple.com/app/id6785766359','googleplay':'https://play.google.com/store/apps/details?id=com.creativelab.todays_song'} },
        { id: 3, title: 'myTV', category: 'life', status: '출시',
          summary: '웹에서 보던 영상을 스마트TV로 바로 띄워 주는 캐스팅 앱. TV 종류마다 다른 세 가지 연결 방식을 각각 직접 구현해, 화면 미러링이 아니라 원본 스트림을 넘깁니다.',
          icon: 'assets/icons/mytv.png', links: {'appstore':'https://apps.apple.com/app/id6792300908','googleplay':'https://play.google.com/store/apps/details?id=com.creativelab.mytv'} },
        { id: 4, title: '음성노트', category: 'work', status: '출시',
          summary: '녹음하면 곧바로 글로 받아 적어 회의록을 만드는 노트. 음성 인식이 전부 기기 안에서 돌아 오디오가 네트워크로 나가지 않고, 인터넷 없이도 동작합니다.',
          icon: 'assets/icons/voicenotes.png', links: {'appstore':'https://apps.apple.com/app/id6795930564','googleplay':'https://play.google.com/store/apps/details?id=com.creativelab.voicenotes'} },
        { id: 5, title: 'Cardly', category: 'work', status: '출시',
          summary: '명함을 찍으면 이름·연락처를 읽어 정리해 주는 명함 관리. 문자 인식을 기기 안에서 처리하고, 연락처 저장과 엑셀 내보내기까지 오프라인으로 끝냅니다.',
          icon: 'assets/icons/cardly.png', links: {'appstore':'https://apps.apple.com/app/id6802890268'} },
        { id: 6, title: 'DailyMap', category: 'life', status: '출시',
          summary: '내 주변 가게·시설을 찾는 가벼운 지도 앱. 누구나 쓸 수 있는 공개 지도를 앱이 직접 조회하고 추천은 2단계로 기기 안에서 처리해, 중계 서버가 아예 없습니다. 러닝 탭에서는 거리를 고르면 지금 있는 곳에서 출발해 돌아오는 코스를 만들고, 달리는 동안 음성으로 길을 안내합니다.',
          icon: 'assets/icons/dailymap.png', links: {'appstore':'https://apps.apple.com/app/id6802897224'} },
        { id: 7, title: 'AI 메일답장', category: 'work', status: '출시',
          summary: '받은 메일에 맞는 답장 초안을 대신 써 주는 도구. 무료로 쓸 수 있는 인공지능 두 곳을 이중으로 두고, 둘 다 안 되면 기기 안의 초안 틀로 자동 전환됩니다.',
          icon: 'assets/icons/aiemailreply.png', links: {'appstore':'https://apps.apple.com/app/id6802934901'} },
        { id: 8, title: '증명사진관', category: 'work', status: '출시',
          summary: '사진 한 장을 35×45mm·반명함 같은 규격 크기 수십 가지로 만들어 주는 증명사진 편집기. 얼굴을 인식해 자동 크롭하고 배경을 단색으로 바꾼 뒤, 머리 높이·눈높이 등 11개 항목을 규격 대비로 점검합니다.',
          icon: 'assets/icons/idphoto.png', links: {'appstore':'https://apps.apple.com/app/id6805292038'} },
        { id: 9, title: '말모이', category: 'learn', status: '출시',
          summary: '외국인을 위한 한국어능력시험(TOPIK) 어휘·발음 학습. 국립국어원 한국어기초사전 어휘 44,391개를 내장하고, 표준 발음법을 규칙 엔진으로 구현했습니다(정확도 94.0%).',
          icon: 'assets/icons/malmoi.png', links: {'appstore':'https://apps.apple.com/app/id6804689666'} },
        { id: 10, title: '코토바', category: 'learn', status: '출시',
          summary: 'JLPT 일본어 단어·한자와 문장 청해를 한 앱에서 연습. 문제 은행과 음성 재생까지 앱에 넣어 계정 없이, 인터넷 없이 학습이 이어집니다.',
          icon: 'assets/icons/kotoba.png', links: {'appstore':'https://apps.apple.com/app/id6804533682'} },
        { id: 11, title: 'Voca 통역', category: 'work', status: '출시',
          summary: '인터넷이 없는 곳에서도 쓰는 대면 통역기. 두 사람이 마주 보고 쓰는 화면과 상황별 회화집을 넣고, 번역 모델을 기기에 올려 오프라인에서 돌립니다.',
          icon: 'assets/icons/voca.png', links: {'appstore':'https://apps.apple.com/app/id6807239009'} },
        { id: 12, title: '유학생활', category: 'life', status: '출시',
          summary: '한국에 온 유학생이 비자·생활 절차를 혼자 처리하도록 돕는 안내 앱. 절차 정보를 앱에 담아 6개 언어로 제공하며, 로그인도 서버 조회도 없습니다.',
          icon: 'assets/icons/studentlife.png', links: {'appstore':'https://apps.apple.com/app/id6807406672'} },
        { id: 13, title: '진로나침반', category: 'learn', status: '출시',
          summary: '성격 유형으로 맞는 전공과 직업을 좁혀 주는 진로 탐색. 검사 결과를 서버로 보내지 않고 기기 안에서 매칭하며 5개 언어를 지원합니다.',
          icon: 'assets/icons/careercompass.png', links: {'appstore':'https://apps.apple.com/app/id6807407170','googleplay':'https://play.google.com/store/apps/details?id=com.creativelab.careercompass'} },
        { id: 14, title: 'Fretwise', category: 'learn', status: '출시',
          summary: '기타와 우쿨렐레의 코드 운지와 진행을 단계별로 익히는 연습 앱. 학습 이론을 그대로 구현한 코치가 오늘 연습할 코드를 골라 주고, 곡집의 반주를 앱이 박자에 맞춰 들려줘 함께 칠 수 있습니다. 코치가 고른 오늘의 연습은 홈 화면·잠금 화면 위젯에 보이고, 곡마다 YouTube에서 연주 영상을 찾아 열 수 있습니다. 연습 계산은 전부 기기 안에서 합니다.',
          icon: 'assets/icons/fretwise.png', links: {'appstore':'https://apps.apple.com/app/id6797015161'} },
        { id: 15, title: '씽온', category: 'life', status: '출시',
          summary: '폰을 마이크로 써서 거실을 노래방으로 만드는 앱. 음정·박자 등 4개 축으로 채점하고 키를 추천합니다. 서버를 쓰지 않고 단일 페이지 안에서 완결됩니다.',
          icon: 'assets/icons/singon.png', links: {'appstore':'https://apps.apple.com/app/id6801400420'} },
        { id: 16, title: '수담(手談)', category: 'game', status: '출시',
          summary: '인터넷 없이 두는 AI 바둑 — 대국·복기·사활 문제·사활 분석. 공개된 바둑 AI 엔진을 휴대폰 안에 올려 오프라인 대국과 승률 그래프 복기를 돌리고, 판에 놓은 돌 무리마다 삶과 죽음, 급소와 수순을 판정합니다. 확신이 낮으면 억지로 정하지 않고 불확실로 표시합니다.',
          icon: 'assets/icons/sudam.png', links: {'appstore':'https://apps.apple.com/app/id6795918519','googleplay':'https://play.google.com/store/apps/details?id=com.creativelab.sudam'} },
        { id: 17, title: '체스코치', category: 'game', status: '출시',
          summary: '상대 없이도 두고 배우는 체스 대국·퍼즐 앱. 체스 엔진과 퍼즐 1,000문제를 앱에 넣어 서버 호출이 0회입니다. 5개 언어 지원.',
          icon: 'assets/icons/chesscoach.png', links: {'appstore':'https://apps.apple.com/app/id6807283401'} },
        { id: 18, title: 'AI 장기', category: 'game', status: '출시',
          summary: '한국 전통 장기를 정식 규칙 그대로 두는 앱 — 차림 4종·한수쉼·점수제. 새 엔진은 난이도가 높을수록 실제로 더 깊이 읽고, 대국 화면에는 AI가 방금 읽은 깊이를 그대로 보여 줍니다. 규칙은 서로 다른 두 벌로 구현해 결과를 자동으로 대조합니다.',
          icon: 'assets/icons/janggi.png', links: {'appstore':'https://apps.apple.com/app/id6807261608'} },
        { id: 19, title: '또랑', category: 'game', status: '출시',
          summary: '기억력·집중력을 깨우는 어르신용 두뇌 훈련 게임 모음. 큰 글씨와 단순한 조작으로 다시 설계했고 기록은 기기에만 남습니다. 5개 언어 지원.',
          icon: 'assets/icons/ttorang.png', links: {'appstore':'https://apps.apple.com/app/id6802948321'} },
        { id: 20, title: 'Q-City', category: 'game', status: '출시',
          summary: '구역을 놓고 전력·수도·교통·예산을 굴리는 도시 건설 시뮬레이션. 지도를 네 방향으로 돌려 건물 뒤까지 살피고, 불난 곳으로 한 번에 이동합니다. 시뮬레이션 로직을 세 벌로 나눠 유지하고 저장 파일이 한 글자까지 같은지 검증합니다. 5개 언어.',
          icon: 'assets/icons/qcity.png', links: {'appstore':'https://apps.apple.com/app/id6811327268'} },
        { id: 21, title: '로또랩', category: 'life', status: '출시',
          summary: '역대 당첨 데이터를 통계로 분석해 번호를 뽑고 관리하는 로또 도우미. 당첨 데이터가 앱에 내장돼 인터넷 없이 분석이 돌아갑니다.',
          icon: 'assets/icons/lottolab.png', links: {'appstore':'https://apps.apple.com/us/app/id6796949878'} },
        { id: 31, title: '혈압수첩', category: 'health', status: '출시',
          summary: '진료 전 7일 동안 아침·저녁 가정혈압을 재도록 안내하고, 의사가 보는 평균을 한 줄로 만들어 주는 기록 수첩. 7·30·90일 평균과 추이를 진료실 화면 하나로 보고, 기록은 기기 안에만 남습니다.',
          icon: 'assets/icons/bpdiary.png', links: {'appstore':'https://apps.apple.com/app/id6813703005'} },
        { id: 34, title: '추억의 오락실', category: 'game', status: '출시',
          summary: '직접 만든 오리지널 아케이드 게임 27종을 모은 오락실. 남의 게임 파일을 쓰지 않고 전부 자작했으며, 광고도 결제도 계정도 없습니다. 175개 지역에서 받을 수 있습니다.',
          icon: 'assets/icons/retroarcade.png', links: {'appstore':'https://apps.apple.com/app/id6814755524'} },
        { id: 72, title: '수담 사활', category: 'game', status: '출시',
          summary: '정답이 하나뿐임을 증명한 바둑 사활 318문제를 입문부터 최상급까지 6단계로 푸는 앱. 1–2단계 106문제는 무료이고, 틀린 문제는 자동으로 모아 다시 풉니다. 광고·회원가입 없이 인터넷 없이 풀립니다.',
          icon: 'assets/icons/tsumego.png', links: {'appstore':'https://apps.apple.com/app/id6815160889'} },
        { id: 32, title: '우리동네마켓', category: 'life', status: '출시',
          summary: '회사 서버 없이 이웃과 초대 코드를 주고받아 기기끼리 직접 연결하는 동네 중고거래·나눔 앱. 물건 목록과 1:1 채팅은 서로의 기기에만 남고, 신고·차단과 6개 언어를 지원합니다.',
          icon: 'assets/icons/dongnemarket.png', links: {'appstore':'https://apps.apple.com/app/id6807415086'} },
        { id: 33, title: '한자급수', category: 'learn', status: '출시',
          summary: '8급~4급 배정한자 1,000자와 한자어를 훈음·부수·총획과 함께 익히는 급수 한자 학습 앱. 실제 시험 구성 그대로의 모의시험, 따라 쓰며 획수를 맞히는 쓰기 연습, 틀린 것만 다시 묻는 간격 반복 복습까지 기기 안에서 끝납니다.',
          icon: 'assets/icons/hanja.png', links: {'appstore':'https://apps.apple.com/app/id6807291189'} },
        { id: 35, title: '한국사 트레이너', category: 'learn', status: '출시',
          summary: '한국사능력검정시험(기본·심화)과 9급 공무원 한국사를 준비하는 학습 앱. 자체 제작 문항마다 해설을 붙이고, 사건 카드를 시대순으로 놓는 연표 게임과 저절로 쌓이는 오답노트까지 회원가입 없이 기기 안에서 동작합니다.',
          icon: 'assets/icons/history.png', links: {'appstore':'https://apps.apple.com/app/id6807291252'} },
        { id: 36, title: '영어시험 트레이너', category: 'learn', status: '출시',
          summary: 'TOEIC 유형 LC·RC를 자체 제작 문항과 한국어 해설로 연습하는 영어시험 학습 앱. 받아쓰기 훈련, 간격 반복 단어장, 자동으로 쌓이는 오답노트까지 회원가입 없이 기기 안에서 동작합니다.',
          icon: 'assets/icons/englishtrainer.png', links: {'appstore':'https://apps.apple.com/app/id6807410596'} },
        { id: 41, title: '군웅천하', category: 'game', status: '출시',
          summary: '후한 말 중원을 무대로 내정·외교·계략·전투를 한 달씩 두는 턴제 전략 시뮬레이션. 초상과 능력치는 자체 제작이고, 뽑기와 계정 없이 비행기 모드에서도 한 판이 끝까지 이어집니다. 5개 언어.',
          icon: 'assets/icons/warlords.png', links: {'appstore':'https://apps.apple.com/app/id6815300497'} },
        { id: 73, title: '펼침', category: 'life', status: '출시',
          summary: '내 TXT·만화·PDF 파일을 깨진 글자 없이 여는 뷰어. EUC-KR·Shift_JIS 같은 옛 인코딩을 스스로 알아내 열고, 제목을 찾아 목차를 만들며, ZIP·CBZ 만화를 1·2·10화 순서로 정렬합니다. 서버 없이 파일과 읽은 위치는 기기 안에만 남습니다.',
          icon: 'assets/icons/unfold.png', links: {'appstore':'https://apps.apple.com/app/id6816378821'} },
        { id: 74, title: '하루 - AI 비서', category: 'work', status: '출시',
          summary: '말로 맡기면 일정·할 일·가계부·메일 초안·알람을 챙겨 주는 비서. 회원가입 없이 iPhone 안의 Apple Intelligence가 판단하고, 하루가 한 일은 카드로 먼저 보여 준 뒤 실행을 눌러야 반영됩니다. 컴퓨터에 하루 PC를 설치하면 폰에서 PC 작업도 맡기고 승인할 수 있습니다.',
          icon: 'assets/icons/haru.png', links: {'appstore':'https://apps.apple.com/kr/app/id6816367324','intro':'https://inphilchoi.github.io/haru/'} },
        { id: 75, title: '라벨렌즈', category: 'life', status: '출시',
          summary: '화장품 뒷면 전성분 사진 한 장으로 성분마다 하는 일을 풀어 주고, 내가 피하는 성분이 들어 있는지 알려 주는 앱. 바코드가 아니라 라벨 글자를 기기 안에서 읽어 신제품도 확인하고, 향료·에탄올·파라벤 등 14가지 그룹을 골라 결과에 빨갛게 표시합니다.',
          icon: 'assets/icons/labellens.png', links: {'appstore':'https://apps.apple.com/app/id6816317424'} },
        { id: 76, title: '바른셈', category: 'learn', status: '출시',
          summary: '1÷3+√8을 3.16…이 아니라 1/3 + 2√2로 보여 주는 공학용 계산기. 분수·루트·π를 교과서 모양 그대로 계산하고 소수 값은 바로 아래에 함께 보여 주며, 삼각·로그 같은 공학 함수와 단위 변환, 진법 계산을 갖췄습니다. 광고와 회원가입이 없습니다.',
          icon: 'assets/icons/barunsem.png', links: {'appstore':'https://apps.apple.com/app/id6816378702'} },
        { id: 77, title: '말하기 리허설', category: 'learn', status: '출시',
          summary: '카페 주문부터 입국 심사, 면접까지 10가지 상황을 영어·일본어·중국어로 롤플레이하는 회화 앱. 상대역과 말로 주고받으면 내 말이 얼마나 전달됐는지 단어마다 색으로 보여 주고, 막힌 문장은 복습 카드로 돌아옵니다. 음성 인식은 기기 안에서 처리하고 녹음은 저장하지 않습니다.',
          icon: 'assets/icons/rehearse.png', links: {'appstore':'https://apps.apple.com/app/id6816315757'} },
        { id: 78, title: '발명노트', category: 'work', status: '출시',
          summary: '발명 아이디어를 질문에 답하듯 적으면 청구항을 갖춘 특허 명세서 초안으로 정리해 주는 앱. 청구항 형식을 점검하고 선행기술과 구성요소를 대비하며, 공지예외·우선권·심사청구 같은 출원 기한을 날짜로 계산합니다. 서버 없이 아이디어는 이 기기에만 저장됩니다.',
          icon: 'assets/icons/patentdraft.png', links: {'appstore':'https://apps.apple.com/app/id6816329390'} },
        { id: 79, title: '플레인스캔', category: 'work', status: '출시',
          summary: '계약서·영수증을 찍어 깔끔한 PDF로 만들고, 문서 속 글자를 기기 안에서 읽어 두는 스캐너. \'임대차\' 같은 단어만 쳐도 그 종이를 찾아 주며, 첫 줄로 제목을 제안하고 PDF·JPG로 공유합니다. 워터마크·회원가입·서버가 없습니다.',
          icon: 'assets/icons/plainscan.png', links: {'appstore':'https://apps.apple.com/app/id6816378895'} },
        { id: 80, title: '약먹을시간', category: 'health', status: '출시',
          summary: '정해진 시간에 복약을 알려 주고 알림에서 바로 \'복용 완료\'를 기록하는 복약 알림 앱. 남은 알약 수를 줄여 가며 떨어지기 전에 알려 주고, 주간·월간 복용 리포트와 큰 글씨 간편 모드를 갖췄습니다. 회원가입 없이 모든 기록은 기기 안에만 저장됩니다.',
          icon: 'assets/icons/medreminder.png', links: {'appstore':'https://apps.apple.com/app/id6814756244'} },
        { id: 81, title: '증명공방', category: 'learn', status: '출시',
          summary: '수학과 전공 증명을 단계 카드로 조립하며 익히는 학습 앱. 그럴듯하지만 틀린 함정 카드를 골라내고, 채점하면 처음 어긋난 단계를 알려 줍니다. 미적분학·해석학·선형대수 등 8과목을 다루며, 틀린 개념은 간격을 늘려 가며 자동으로 복습합니다.',
          icon: 'assets/icons/mathmajor.png', links: {'appstore':'https://apps.apple.com/app/id6816328454'} },
        { id: 82, title: 'HomePath', category: 'life', status: '출시',
          summary: '질문 몇 개로 행복주택·국민임대·주거급여·청년월세를 한 번에 사전 점검하고, 계약 뒤 전입신고·확정일자 같은 법정 기한을 날짜로 만들어 주는 주거 지원 길잡이. 체류자격별 경로를 보여 주고 홈 화면·잠금 화면 위젯으로 다가오는 일정을 알려 줍니다. 회원가입 없이 답변은 기기 안에만 저장됩니다.',
          icon: 'assets/icons/homepath.png', links: {'appstore':'https://apps.apple.com/app/id6816329342'} },
        { id: 83, title: '연쇄 연구소', category: 'game', status: '출시',
          summary: '떨어지는 블록으로 연쇄를 만드는 퍼즐을 문제집으로 익히는 앱. 틀리면 너무 일찍 터뜨린 무리, 3개에서 멈춘 자리, 시작점까지 판 위에서 일어난 일을 짚어 줍니다. 7단원 210문제와 매일 바뀌는 오늘의 문제, 종이 톤의 눈이 편한 화면, 홈 화면 위젯을 갖췄습니다.',
          icon: 'assets/icons/chainlab.png', links: {'appstore':'https://apps.apple.com/app/id6818004063'} },
        { id: 84, title: '하루하루', category: 'health', status: '출시',
          summary: '매일 가장 중요한 3가지에 집중하도록 돕는 자기관리 앱. 수면·운동·업무를 원형 24시간 다이얼에 색으로 배치하고, 습관 체크와 기분·짧은 회고, 주간·월간 통계를 한곳에서 봅니다. 가입 없이 인터넷 없이 동작하고 기록은 기기 안에만 저장됩니다.',
          icon: 'assets/icons/haruharu.png', links: {'appstore':'https://apps.apple.com/app/id6816329716'} },
        { id: 85, title: 'Tidal Kart', category: 'game', status: '출시',
          summary: '동물 레이서와 달리는 3D 카트. 여덟 마리 동물 레이서 가운데 골라 코스를 달리고, 드리프트와 아이템으로 순위를 뒤집어 봅니다.',
          icon: 'assets/icons/tidalkart.png', links: {'appstore':'https://apps.apple.com/app/id6823520840'} },
        { id: 92, title: '워홀패스: 워킹홀리데이 준비', category: 'life', status: '출시',
          summary: '대한민국 여권 소지자를 위한 워킹홀리데이 준비 앱. 생년월일 하나로 협정국 29곳 가운데 지금 신청할 수 있는 나라와 나라별 나이 마감 D-day를 보여 줍니다. 나라별 나이, 연간 인원, 체류 기간, 신청 방식, 증명 자금과 수수료(원화 환산), 주요 서류, 최저임금을 출처와 기준일과 함께 확인하고, 출국일을 넣으면 여권·병역·잔고 증명·보험·항공권·비자 단계까지 날짜가 박힌 준비 체크리스트가 만들어집니다. 호주·캐나다·뉴질랜드·일본·영국·아일랜드·독일·프랑스 정착 가이드, 첫 달 예산 계산기, 영문 이력서·커버레터 초안, 현지 메시지 템플릿도 있습니다. 회원가입 없이 입력한 내용은 이 기기에만 저장됩니다. 공식 정보가 아니므로 신청 전에 해당국 공식 안내를 확인해야 합니다.',
          icon: 'assets/icons/whvpass.png', links: {'appstore':'https://apps.apple.com/app/id6816314908'} },
        { id: 91, title: 'Lanewise: 미국 운전면허 필기', category: 'learn', status: '출시',
          summary: '미국 주별 운전면허 필기시험(퍼밋) 준비 앱. 캘리포니아·텍사스·플로리다·뉴욕의 문제를 주마다 다른 시험 형식 그대로 풀 수 있습니다. 모든 문제는 각 주 운전자 핸드북으로 직접 만들었고, 해설마다 핸드북의 절과 쪽수를 보여 줍니다. 틀린 문제는 잊을 때쯤 다시 나오고, 모의고사는 주 시험과 같은 문항 수·합격선이며, 최근 답을 바탕으로 오늘 합격할 확률을 추정합니다. 화면은 한국어나 영어, 문제는 실제 시험처럼 영어입니다. 가입·광고·추적 없이 인터넷 없이도 동작하고 기록은 내 폰에만 저장됩니다. 독립 학습 앱이며 정부 기관과 관련이 없습니다.',
          icon: 'assets/icons/lanewise.png', links: {'appstore':'https://apps.apple.com/app/id6817265981'} },
        { id: 90, title: '드롭필드', category: 'game', status: '출시',
          summary: '30명이 한 경기장에 낙하하며 시작하는 3D 서바이벌 대전. 줄어드는 안전 구역 안에서 마지막까지 남으면 우승이며, 나와 AI 선수 최대 29명이 오프라인으로 겨룹니다. 건물과 탈것을 활용하고, 페인트탄에 맞아 탈락하면 남은 경기를 관전할 수 있습니다. 한 경기 약 8분, 인터넷 연결도 회원가입도 필요 없고 뽑기(확률형 아이템)와 앱 안 결제가 없으며 개인정보를 수집하지 않습니다.',
          icon: 'assets/icons/dropfield.png', links: {'appstore':'https://apps.apple.com/app/id6839493173'} },
        { id: 89, title: '현장 스탬프', category: 'work', status: '출시',
          summary: '현장 사진에 시각과 위치를 찍어 남기는 앱. 공사 기록, 설비 점검, 청소, 시설 관리, 외근 방문에 씁니다. 사진마다 시각, 날짜, 좌표, 날씨, 메모가 들어가고 촬영 시각·장소를 바꾸는 기능은 없습니다. 사진을 고르면 파일 지문(SHA-256)과 촬영 기록을 대조해 이 폰으로 찍었는지, 찍은 뒤 바뀌었는지 확인할 수 있습니다. 확인은 사진을 찍은 폰에서만 됩니다. 가입·광고 없이, 사진과 촬영 기록은 내 폰에만 저장됩니다.',
          icon: 'assets/icons/levelshot.png', links: {'appstore':'https://apps.apple.com/app/id6817639895'} },
        { id: 88, title: '밥상노트', category: 'health', status: '출시',
          summary: '한식 식단을 빠르게 기록하는 앱. 자주 함께 먹은 밥·국·반찬 조합이 상차림으로 묶여 한 번에 기록되고, 양념과 기름은 적게·보통·많이로 조절합니다. 오늘 남은 열량에 맞춘 끼니 추천, 체중 추세, 홈 화면 위젯을 갖췄으며 묶는 계산과 추천은 기기 안에서만 이뤄집니다.',
          icon: 'assets/icons/bapsang.png', links: {'appstore':'https://apps.apple.com/app/id6839073870'} },
        { id: 93, title: '송금체크', category: 'life', status: '출시',
          summary: '해외송금 방법을 수수료가 아니라 가족이 받는 돈으로 비교하는 계산기. 은행 창구·은행 앱·소액해외송금 앱·특급송금을 같은 금액 기준으로 견주고, 쓰는 송금 앱의 견적 숫자 세 개만 옮겨 적으면 환율에 반영된 비용까지 계산합니다. 돈을 보내거나 계좌번호·이름을 묻지 않으며, 17개 나라와 7개 언어를 지원합니다.',
          icon: 'assets/icons/sendcheck.png', links: {'appstore':'https://apps.apple.com/app/id6816329250'} },
        { id: 94, title: '차트선생', category: 'learn', status: '출시',
          summary: '가상 연습 종목의 차트를 하루씩 넘기며 가상으로 사고팔아 보고, 그날의 RSI·MACD·이동평균·볼린저 밴드가 일반적으로 어떻게 읽히는지 쉬운 말로 확인하는 차트 공부 앱. 날마다 새 연습 판이 열리고, 강의 7개와 확인 퀴즈, 가상 모의계좌를 갖췄습니다. 모든 차트는 연습 데이터이며 실제 시세나 주문 기능은 없습니다.',
          icon: 'assets/icons/charttutor.png', links: {'appstore':'https://apps.apple.com/app/id6816328817'} },
        { id: 95, title: '오답 코치', category: 'learn', status: '출시',
          summary: '공인중개사 2차 시험 수험생을 위한 기출 오답노트 앱. 한국산업인력공단이 공개한 2021~2026년(제32~37회) 2차 기출 614문항을 연도·회차·문항 번호와 함께 풀고, 틀린 문제는 오답노트에 저장해 같은 문제를 두 번 연속 맞히면 극복으로 표시합니다. 해설 카드에 근거 조문 발췌와 보기별 오답 설명이 있고, 단원별 정답률 리포트와 D-day 위젯을 갖췄습니다. 회원가입 없이 학습 기록은 기기 안에만 저장됩니다.',
          icon: 'assets/icons/certcoach.png', links: {'appstore':'https://apps.apple.com/app/id6847916918'} },
        { id: 96, title: '루나사이클', category: 'health', status: '출시',
          summary: '생리 주기와 그날의 몸 상태를 한 화면에서 짧게 기록하는 앱. 유량·통증·기분·증상·메모를 남기면 내 평균 주기로 다음 생리와 배란 예상일을 계산해 달력에 색과 기호로 함께 보여 줍니다. 회원가입 없이 기록은 기기 안에만 저장되고, PIN 잠금과 앱 전환 화면 가림, 내용이 드러나지 않는 알림 문구, CSV 내보내기를 갖췄습니다. 예상일은 통계적 추정이며 의료·피임·임신 계획 용도가 아닙니다.',
          icon: 'assets/icons/lunacycle.png', links: {'appstore':'https://apps.apple.com/app/id6847916803'} },
        { id: 97, title: 'Lostward', category: 'game', status: '출시',
          summary: '움직이기만 하면 자동으로 공격하는 생존 액션 게임. 레벨이 오를 때마다 카드를 골라 기술을 키우고, 60층 탑과 보스 러시, 균열 시간 도전 같은 여러 모드에 도전합니다. 자체 제작 캐릭터 64종을 모으고, 60분을 버티면 군주와 엔딩이 기다립니다.',
          icon: 'assets/icons/lostward.png?v=bc42abd9e1', links: {'appstore':'https://apps.apple.com/app/id6846908481'} }
    ];
}

// =============================================
// START
// =============================================

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}

// 유튜브 플레이 영상: 누르면 그 자리에 youtube-nocookie 재생기를 넣는다(누르기 전에는 그림만, 외부 요청 없음).
document.addEventListener('click', (e) => {
    const y = e.target.closest && e.target.closest('a.yt[data-yt]');
    if (!y) return;
    e.preventDefault();
    const d = document.createElement('div'); d.className = 'yt on';
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(y.dataset.yt) + '?autoplay=1&rel=0&playsinline=1';
    f.title = y.dataset.title || '';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    d.appendChild(f); y.replaceWith(d);
});
