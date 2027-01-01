// ==================== دنیای مجازی سه‌بعدی (نسخه ۲۵.۱ — پچ برخورد فیزیکی، بغل و بوس واقع‌گرایانه، اصلاح چهره/مو، نورپردازی موزه سفید و متن‌های قابل ویرایش) ====================
import {
    getSupabaseSync,
    ensureSupabaseReady,
    fetchAllRows
} from './db.js';

const currentUser = localStorage.getItem('chatUsername');
if (!currentUser || (currentUser !== 'مهدی' && currentUser !== 'پارمیس')) {
    window.location.href = 'index.html';
}
const partnerName = (currentUser === 'مهدی') ? 'پارمیس' : 'مهدی';
const RELATIONSHIP_START_MS = Date.parse('2026-05-16T18:56:00+03:30');

let sb = getSupabaseSync();
let worldChannel = null;
let isChannelSubscribed = false;

async function getDb() {
    if (!sb) sb = await ensureSupabaseReady();
    return sb;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function lerpAngle(current, target, t) {
    let d = target - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return current + d * t;
}

function smoothstep(x) {
    const c = Math.max(0, Math.min(1, x));
    return c * c * (3 - 2 * c);
}

let toastTimer = null;
function showWorldToast(msg) {
    const el = document.getElementById('worldToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// ==================== تنظیمات پیش‌فرض متن‌ها و آواتار ====================
const DEFAULT_VW_TEXTS = {
    cardTitle: 'دنیای مجازی',
    cardSubtitle: 'موزه سفید و تراس دونفره‌مون',
    cardBadge: '',
    hudTitle: 'دنیای مجازی',
    loaderTitle: 'دنیای مجازی ما',
    loaderText: 'در حال چیدن تابلوهای موزه سفید...',
    welcomeText: 'به دنیای مجازی ما خوش اومدی قشنگم ✨',
    pedestalTitle: 'مدت باهم بودنمون ✨',
    emptyFrameSubtitle: 'فضای خالی برای خاطره بعدی ما ✨',
    terraceBtn: 'تراس ماه',
    museumBtn: 'سالن موزه',
    btnHug: 'بغل',
    btnHoldHands: 'دست‌دردست',
    btnReleaseHands: 'رها کردن',
    btnKiss: 'بوس',
    btnDance: 'رقص',
    btnWave: 'سلام',
    chatPlaceholder: 'یه چیزی بگو (بالای سر آواتارت میاد)...',
    hugToast: 'بغل گرم دونفره 🫂✨',
    kissToast: 'بوس عاشقانه 😘💙',
    blownKissToast: 'یه بوس پروازی برات فرستادم 😘✨',
    lanternTitle: 'فانوس آرزو زیر ماه',
    lanternSub: 'یه آرزو یا جمله قشنگ بنویس و فانوست رو بفرست تو آسمون تراس ✨',
    lanternPlaceholder: 'مثلاً: همیشه کنار هم بخندیم...',
    lanternActionBtn: 'فانوس آرزو',
    lanternSubmitBtn: 'رها کردن فانوس با هم',
    lanternToast: 'فانوس آرزومون با هم رفت تو آسمون',
    memoriesTitle: 'دفترچه خاطرات موزه',
    mirrorTitle: 'آینه خاطرات ما',
    rotatePhoneText: 'پارمیس جونم گوشیتو افقی کن خوشگلم',
    benchSitText: 'نشستن روی نیمکت زیر ماه',
    benchStandText: 'بلند شدن از نیمکت',
    cameraHintText: 'برای چرخوندن دوربین صفحه رو بکش • برای دیدن تابلوها روشون بزن',
    btnTease: 'کتک‌کاری',
    teaseBiteLabel: 'گاز گرفتن',
    teaseSlapLabel: 'زدن تو صورت',
    teaseBeatLabel: 'کتک زدن',
    teasePinchLabel: 'بشگون گرفتن',
    teaseKnifeLabel: 'تهدید با چاقو',
    teaseBiteReact: 'آیییی چرا گاز می‌گیری خب!',
    teaseSlapReact: 'آیییی صورتم! دردم اومد خب!',
    teaseBeatReact: 'باشه غلط کردم دیگه نزن!',
    teasePinchReact: 'آخ! بشگون نگیر دردم گرفت!',
    teaseKnifeReact: 'دست‌ها بالاست! تسلیمم نکش منو!',
    doorTitle: 'به زودی باز میشه...',
    doorLockedToast: 'پشت این در یه دنیای بزرگ‌تر در حال ساخته... به زودی باز میشه ✨',
    btnRomance: 'دلبری',
    orbitStopBtnText: 'بسه دیگه! سرم گیج رفت 😂',
    romKneelLabel: 'زانو و بوس دست',
    romKneelReact: 'وای مهدی خجالتم دادی!',
    romOrbitLabel: 'دورت بگردم',
    romOrbitMahdiText: 'دورت بگردم الهی!',
    romOrbitReact: 'وای سرم گیج رفت دیوونه! بسه دیگه 😂',
    romRoseLabel: 'تقدیم گل رز',
    romRoseReact: 'وای مرسی قشنگم! چه گلی!',
    romForeheadLabel: 'بوس پیشونی',
    romForeheadReact: 'آروم شدم کنارت...',
    romPatLabel: 'ناز کردن',
    romPatReact: 'آخیش... چقدر حس خوبیه',
    romSpinLabel: 'بغل و چرخوندن',
    romSpinReact: 'واااای مهدی منو بذار زمین! 😂'
};

const DEFAULT_OUTFITS = {
    'مهدی': { skin: '#f2c6a0', hair: '#1d1a18', top: '#1e293b', bottom: '#334155', accessory: 'none' },
    'پارمیس': { skin: '#f7d1b4', hair: '#382218', top: '#f472b6', bottom: '#475569', accessory: 'crown' }
};


let globalAppConfig = {};
let vwConfig = {
    welcomeText: DEFAULT_VW_TEXTS.welcomeText,
    texts: { ...DEFAULT_VW_TEXTS },
    gallery: [],
    lanterns: [],
    outfits: {
        'مهدی': { ...DEFAULT_OUTFITS['مهدی'] },
        'پارمیس': { ...DEFAULT_OUTFITS['پارمیس'] }
    }
};
let cachedMemoriesList = [];

// ==================== متغیرهای صحنه سه‌بعدی Three.js ====================
let scene, camera, renderer;
let hemiLight, dirLight, fillLight, moonLight;
let clock;
let wallFrames = [];
let raycaster, pointerVec;
let pedestalCounterCtx, pedestalCounterTex;
let pedestalSculpture;
let lanternMeshes = [];
let flyingHearts = []; // قلب‌های سه‌بعدی پروازی برای بوس از راه دور
let fx3DParticles = []; // ذرات کاملاً سه‌بعدی (قلب‌ها، ستاره‌های درخشان و هاله نور — بدون هیچ ایموجی)
let starFieldMesh;
let lecternPos;
let benchPos;
let lanternCeremony = null; // انیمیشن رهاسازی دودستی دونفره فانوس آرزو

// رفرنس‌های درِ دولنگه شیشه‌ای-طلایی دنیای جدید (جایگزین آینه برای سبک‌تر شدن اجرا!)
const WALL_DOOR_Z = 12.90;
let worldDoorGroup = null;
let doorPlaqueMesh = null;
let doorHitMesh = null;

const MIN_AVATAR_DIST = 0.78; // فاصله فیزیکی جامد بین دو شخصیت (رد نشدن از هم)

// وضعیت دو آواتار
let myAvatar, partnerAvatar;
const myState = {
    x: currentUser === 'مهدی' ? -1.4 : 1.4,
    y: 0,
    z: 6.2,
    rotY: Math.PI,
    moving: false,
    sitting: false,
    emote: null,
    emoteUntil: 0,
    blushUntil: 0,
    holdingHands: false,
    isLeader: false,
    handLeaderSeq: 0
};
const partnerState = {
    online: false,
    lastSeenMs: 0,
    x: partnerName === 'مهدی' ? -1.4 : 1.4,
    y: 0,
    z: 3.4,
    targetX: partnerName === 'مهدی' ? -1.4 : 1.4,
    targetZ: 3.4,
    rotY: 0,
    targetRotY: 0,
    moving: false,
    sitting: false,
    emote: null,
    emoteUntil: 0,
    blushUntil: 0,
    holdingHands: false,
    isLeader: false,
    handLeaderSeq: 0
};

const HAND_HOLD_DIST = 0.67; // فاصله دقیق شونه‌به‌شونه برای قفل شدن دو دست با اختلاف قد واقعی ۱۸۶ و ۱۶۰
// نسبت قد واقعی: مهدی ۱۸۶ سانتی‌متر (1.860m) و پارمیس ۱۶۰ سانتی‌متر (1.600m) -> نسبت دقیق 1.1625
const AVATAR_HEIGHT_SCALE = {
    'مهدی': 1.066,
    'پارمیس': 0.917
};
function getAvatarHeightScale(roleName) {
    return AVATAR_HEIGHT_SCALE[roleName] || 1.0;
}

// موتور انیمیشن دو نفره واقع‌گرایانه (بغل و بوس نزدیک با فازهای نزدیک شدن -> اجرا -> عقب‌نشینی نرم)
let coupleAnim = null;
// موتور انیمیشن‌های شوخی و کتک‌کاری اختصاصی پارمیس (گاز، سیلی، کتک رگباری، بشگون، تهدید با چاقو)
let teaseAnim = null;
// موتور انیمیشن‌های دلبری اختصاصی مهدی (۶ حرکت دو‌نفره سینک‌شده + چرخش پیوسته دورت بگردم)
let romanceAnim = null;
// لرزش نرم دوربین در لحظه ضربه
let camShakeUntil = 0;
let camShakeIntensity = 0;

function triggerCameraShake(intensity = 0.10, durationMs = 200) {
    camShakeIntensity = Math.max(camShakeIntensity, intensity);
    camShakeUntil = Math.max(camShakeUntil, performance.now() + durationMs);
}
// { type: 'hug' | 'close_kiss', initiator: 'مهدی'|'پارمیس', startTime, midX, midZ, angle,
//   myStartX, myStartZ, partnerStartX, partnerStartZ, heartSpawned, lastHeartPulse }

// دوربین سوم‌شخص
let camYaw = 0;
let camPitch = 0.25;
let camDistance = 5.2;

const joyInput = { x: 0, y: 0 };
const keyState = {};
let lastBroadcastTs = 0;
let mySpeechTimer = null;
let partnerSpeechTimer = null;
let activeArtworkIndex = 0;
let lastContextSignature = '';
let lastCounterUpdateSec = -1;

// ==================== اعمال متن‌های قابل ویرایش از پنل مدیریت مهدی ====================
function applyEditableTextsUI() {
    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('worldHudTitle', t.hudTitle);
    setTxt('worldLoaderTitle', t.loaderTitle);
    setTxt('worldLoaderText', t.loaderText);
    setTxt('hugBtnLabel', t.btnHug);
    setTxt('kissBtnLabel', t.btnKiss);
    setTxt('danceBtnLabel', t.btnDance);
    setTxt('waveBtnLabel', t.btnWave);
    setTxt('lanternModalTitle', t.lanternTitle);
    setTxt('lanternModalSub', t.lanternSub);
    setTxt('lanternSubmitBtnText', t.lanternSubmitBtn);
    setTxt('hudLanternBtnText', t.lanternActionBtn);
    setTxt('memoriesWorldTitle', t.memoriesTitle);
    setTxt('rotatePhoneText', t.rotatePhoneText);
    setTxt('cameraHintText', t.cameraHintText);
    setTxt('teaseBtnLabel', t.btnTease);
    setTxt('teaseBiteLabel', t.teaseBiteLabel);
    setTxt('teaseSlapLabel', t.teaseSlapLabel);
    setTxt('teaseBeatLabel', t.teaseBeatLabel);
    setTxt('teasePinchLabel', t.teasePinchLabel);
    setTxt('teaseKnifeLabel', t.teaseKnifeLabel);
    const teaseBtn = document.getElementById('btnTease');
    if (teaseBtn) {
        teaseBtn.style.display = (currentUser === 'پارمیس') ? 'flex' : 'none';
    }
    setTxt('romanceBtnLabel', t.btnRomance);
    setTxt('romKneelLabel', t.romKneelLabel);
    setTxt('romOrbitLabel', t.romOrbitLabel);
    setTxt('romRoseLabel', t.romRoseLabel);
    setTxt('romForeheadLabel', t.romForeheadLabel);
    setTxt('romPatLabel', t.romPatLabel);
    setTxt('romSpinLabel', t.romSpinLabel);
    const romanceBtn = document.getElementById('btnRomance');
    if (romanceBtn) {
        romanceBtn.style.display = (currentUser === 'مهدی') ? 'flex' : 'none';
    }
    updateOrbitStopBannerUI();
    updateDoorPlaqueTexture(t.doorTitle);

    const chatInp = document.getElementById('worldChatInput');
    if (chatInp) chatInp.placeholder = t.chatPlaceholder;
    const lanInp = document.getElementById('lanternWishInput');
    if (lanInp) lanInp.placeholder = t.lanternPlaceholder;

    updateHoldHandsBtnUI();
    lastCounterUpdateSec = -1;
    updatePedestalCounterCanvas();
}

// ==================== ساخت بافت‌های سبک روی Canvas ====================
function createWhiteMarbleFloorTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');

    // سنگ گرم و کمی کدرتر گالری (تراورتن مرمری ملایم) تا آواتارها، سایه‌ها و چاقوی پارمیس کاملاً واضح دیده شوند!
    g.fillStyle = '#cfc8bc';
    g.fillRect(0, 0, 512, 512);

    // بافت سنگی مات با تنوع ملایم
    for (let ti = 0; ti < 4; ti++) {
        const tx = (ti % 2) * 256;
        const ty = Math.floor(ti / 2) * 256;
        g.fillStyle = (ti % 3 === 0) ? 'rgba(160, 148, 132, 0.14)' : 'rgba(245, 240, 232, 0.12)';
        g.fillRect(tx, ty, 256, 256);
    }

    // رگه‌های ظریف سنگی گرم
    g.strokeStyle = 'rgba(132, 122, 108, 0.30)';
    g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
        g.beginPath();
        let px = Math.random() * 512;
        let py = Math.random() * 512;
        g.moveTo(px, py);
        for (let s = 0; s < 4; s++) {
            px += (Math.random() - 0.35) * 140;
            py += (Math.random() - 0.35) * 140;
            g.quadraticCurveTo(px - 18, py + 14, px, py);
        }
        g.stroke();
    }

    // خطوط سنگفرش گالری تمیز و خوانا
    g.strokeStyle = 'rgba(128, 118, 104, 0.52)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, 256, 256);
    g.strokeRect(256, 0, 256, 256);
    g.strokeRect(0, 256, 256, 256);
    g.strokeRect(256, 256, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 10);
    return tex;
}

function createPlaceholderArtTexture(slotNumber, titleText = null, subtitleText = null) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const g = c.getContext('2d');

    g.fillStyle = '#fafbfd';
    g.fillRect(0, 0, 512, 384);

    g.strokeStyle = '#dfd3bb';
    g.lineWidth = 4;
    g.strokeRect(26, 26, 460, 332);

    g.fillStyle = '#c49b4f';
    g.font = 'bold 28px Vazirmatn, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(titleText || `قاب شماره ${slotNumber}`, 256, 168);

    g.fillStyle = '#64748b';
    g.font = '600 17px Vazirmatn, sans-serif';
    const sub = subtitleText || vwConfig.texts?.emptyFrameSubtitle || DEFAULT_VW_TEXTS.emptyFrameSubtitle;
    g.fillText(sub, 256, 214);

    return new THREE.CanvasTexture(c);
}

function loadArtworkIntoFrame(frameObj, item) {
    frameObj.data = item || null;
    if (!item || !item.url) {
        if (frameObj.artMesh.material.map) frameObj.artMesh.material.map.dispose();
        frameObj.artMesh.material.map = createPlaceholderArtTexture(frameObj.index + 1);
        frameObj.artMesh.material.needsUpdate = true;
        updatePlaqueTexture(frameObj, `تابلوی ${frameObj.index + 1}`);
        return;
    }

    updatePlaqueTexture(frameObj, item.title || `تابلوی ${frameObj.index + 1}`);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
        try {
            const c = document.createElement('canvas');
            c.width = 640;
            c.height = 480;
            const g = c.getContext('2d');
            g.fillStyle = '#ffffff';
            g.fillRect(0, 0, 640, 480);

            const pad = 22;
            const boxW = 640 - pad * 2;
            const boxH = 480 - pad * 2;
            const imgRatio = img.width / img.height;
            const boxRatio = boxW / boxH;
            let sx = 0, sy = 0, sw = img.width, sh = img.height;
            if (imgRatio > boxRatio) {
                sw = img.height * boxRatio;
                sx = (img.width - sw) / 2;
            } else {
                sh = img.width / boxRatio;
                sy = (img.height - sh) / 2;
            }
            g.drawImage(img, sx, sy, sw, sh, pad, pad, boxW, boxH);

            const tex = new THREE.CanvasTexture(c);
            if (frameObj.artMesh.material.map) frameObj.artMesh.material.map.dispose();
            frameObj.artMesh.material.map = tex;
            frameObj.artMesh.material.needsUpdate = true;
        } catch (err) {
            if (frameObj.artMesh.material.map) frameObj.artMesh.material.map.dispose();
            frameObj.artMesh.material.map = createPlaceholderArtTexture(frameObj.index + 1, item.title || 'خاطره ما ✨', 'برای دیدن عکس لمس کن');
            frameObj.artMesh.material.needsUpdate = true;
        }
    };
    img.onerror = () => {
        if (frameObj.artMesh.material.map) frameObj.artMesh.material.map.dispose();
        frameObj.artMesh.material.map = createPlaceholderArtTexture(frameObj.index + 1, item.title || 'خاطره ما ✨', 'برای دیدن عکس لمس کن');
        frameObj.artMesh.material.needsUpdate = true;
    };
    img.src = item.url;
}

function updatePlaqueTexture(frameObj, text) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 56;
    const g = c.getContext('2d');
    g.fillStyle = '#f8f5ee';
    g.fillRect(0, 0, 256, 56);
    g.strokeStyle = '#c8a661';
    g.lineWidth = 4;
    g.strokeRect(2, 2, 252, 52);
    g.fillStyle = '#1e293b';
    g.font = 'bold 20px Vazirmatn, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = text.length > 20 ? text.slice(0, 20) + '…' : text;
    g.fillText(label, 128, 29);

    const tex = new THREE.CanvasTexture(c);
    if (frameObj.plaqueMesh.material.map) frameObj.plaqueMesh.material.map.dispose();
    frameObj.plaqueMesh.material.map = tex;
    frameObj.plaqueMesh.material.needsUpdate = true;
}

function updatePedestalCounterCanvas() {
    if (!pedestalCounterCtx || !pedestalCounterTex) return;
    const diffMs = Math.max(0, Date.now() - RELATIONSHIP_START_MS);
    const totalSec = Math.floor(diffMs / 1000);
    if (totalSec === lastCounterUpdateSec) return;
    lastCounterUpdateSec = totalSec;

    const days = Math.floor(totalSec / 86400);
    const rem = totalSec % 86400;
    const hrs = String(Math.floor(rem / 3600)).padStart(2, '0');
    const mins = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
    const secs = String(rem % 60).padStart(2, '0');

    const g = pedestalCounterCtx;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 220);
    g.strokeStyle = '#d1ae62';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 200);

    g.fillStyle = '#a67b2e';
    g.font = 'bold 24px Vazirmatn, sans-serif';
    g.textAlign = 'center';
    g.fillText(vwConfig.texts?.pedestalTitle || DEFAULT_VW_TEXTS.pedestalTitle, 256, 56);

    g.fillStyle = '#0f172a';
    g.font = '900 54px Vazirmatn, sans-serif';
    g.fillText(`${days} روز`, 256, 126);

    g.fillStyle = '#475569';
    g.font = 'bold 30px Georgia, serif';
    g.fillText(`${hrs} : ${mins} : ${secs}`, 256, 180);

    pedestalCounterTex.needsUpdate = true;
}

// ==================== ساخت قلب سه‌بعدی برای افکت بوس پروازی و بغل ====================
function create3DHeartMesh(color = 0xf43f5e, scale = 0.22) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.25);
    shape.bezierCurveTo(0, 0.55, -0.5, 0.55, -0.5, 0.15);
    shape.bezierCurveTo(-0.5, -0.2, 0, -0.42, 0, -0.62);
    shape.bezierCurveTo(0, -0.42, 0.5, -0.2, 0.5, 0.15);
    shape.bezierCurveTo(0.5, 0.55, 0, 0.55, 0, 0.25);

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2
    });
    geo.center();
    const mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(scale);
    return mesh;
}

function spawnFlying3DKissHeart(fromPos, toPos, onArrive = null) {
    const mesh = create3DHeartMesh(0xf43f5e, 0.26);
    mesh.position.copy(fromPos);
    scene.add(mesh);
    flyingHearts.push({
        mesh,
        from: fromPos.clone(),
        to: toPos.clone(),
        startTime: performance.now(),
        duration: 1150,
        onArrive
    });
}

// ساخت بافت هاله نرم شعاعی برای ماه (بدون دایره خاکستری تخت!)
function createSoftMoonGlowTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 24, 128, 128, 126);
    grad.addColorStop(0.0, 'rgba(255, 246, 214, 0.65)');
    grad.addColorStop(0.32, 'rgba(253, 230, 158, 0.30)');
    grad.addColorStop(0.68, 'rgba(253, 224, 140, 0.08)');
    grad.addColorStop(1.0, 'rgba(253, 224, 140, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
}

// ساخت ستاره درخشان سه‌بعدی (جایگزین اختصاصی ایموجی‌ها)
function create3DStarMesh(color = 0xfde68a, scale = 0.09) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const vSpike = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat);
    vSpike.scale.set(0.38, 1.25, 0.38);
    const hSpike = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat);
    hSpike.scale.set(1.25, 0.38, 0.38);
    group.add(vSpike, hSpike);
    group.scale.setScalar(scale);
    return group;
}

// پخش ذرات کاملاً سه‌بعدی و شیک (قلب‌های سه‌بعدی + ستاره‌های طلایی + حلقه نور — بدون هیچ ایموجی!)
function spawn3DCelebrationFX(centerPos, theme = 'hug', count = 10) {
    const paletteMap = {
        hug: [0xf472b6, 0xfbcfe8, 0xfde68a, 0x93c5fd],
        kiss: [0xf43f5e, 0xfb7185, 0xfde68a, 0xfbcfe8],
        hands: [0xfde68a, 0x93c5fd, 0xf9a8d4],
        dance: [0xfde68a, 0xc4b5fd, 0xf9a8d4, 0x7dd3fc],
        hit: [0xfbbf24, 0xf97316, 0xf43f5e, 0xfef08a]
    };
    const colors = paletteMap[theme] || paletteMap.hug;
    const now = performance.now();

    for (let i = 0; i < count; i++) {
        const isHeart = (theme === 'hit') ? false : ((theme === 'hug' || theme === 'kiss') ? (i % 2 === 0) : (i % 3 === 0));
        const col = colors[i % colors.length];
        const mesh = isHeart ? create3DHeartMesh(col, 0.075 + Math.random() * 0.055) : create3DStarMesh(col, 0.05 + Math.random() * 0.04);

        const ang = Math.random() * Math.PI * 2;
        const rad = 0.14 + Math.random() * 0.34;
        mesh.position.set(
            centerPos.x + Math.cos(ang) * rad,
            centerPos.y + (Math.random() - 0.3) * 0.3,
            centerPos.z + Math.sin(ang) * rad
        );
        scene.add(mesh);

        fx3DParticles.push({
            kind: 'float',
            mesh,
            startTime: now + Math.random() * 240,
            duration: 1400 + Math.random() * 700,
            vx: Math.cos(ang) * (0.28 + Math.random() * 0.32),
            vy: 0.72 + Math.random() * 0.48,
            vz: Math.sin(ang) * (0.28 + Math.random() * 0.32),
            spinY: (Math.random() - 0.5) * 5.0,
            baseScale: mesh.scale.x
        });
    }

    // هاله نور طلایی/صورتی ظریف روی زمین هنگام بغل و بوس
    if (theme === 'hug' || theme === 'kiss') {
        const ringColor = theme === 'kiss' ? 0xfb7185 : 0xf6d488;
        const ringMat = new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(centerPos.x, 0.03, centerPos.z);
        scene.add(ring);
        fx3DParticles.push({
            kind: 'ring',
            mesh: ring,
            mat: ringMat,
            startTime: now,
            duration: 1350
        });
    }
}

// ساخت دو بال فرشته صدفی-شیری با قاب و خطوط پر طلایی (کاملاً واضح و کیوت روی دیوار سفید موزه!)
function buildCuteAngelWings() {
    const wingsContainer = new THREE.Group();
    wingsContainer.position.set(0, 1.00, -0.235);

    // حاشیه ظریف سفید-نقره‌ای یخی برای تفکیک تمیز لبه‌های بیرونی بال
    const outerRimMat = new THREE.MeshLambertMaterial({
        color: 0xe6eef8,
        emissive: 0xdbe5f2,
        emissiveIntensity: 0.28
    });
    // پرهای اصلی سفید برفی درخشان و خالص
    const wingPearlMat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0xf8fafc,
        emissiveIntensity: 0.40
    });
    // لایه وسطی طلایی بسیار ظریف و لطیف (شامپاینی-طلایی خیلی ریز وسط بال!)
    const wingMidGoldMat = new THREE.MeshLambertMaterial({
        color: 0xf3d586,
        emissive: 0xd4a93a,
        emissiveIntensity: 0.28
    });
    // لایه داخلی پرهای سفیدِ نورانی روی لایه طلایی (تا فقط خط طلایی خیلی ریز وسط بال بدرخشد)
    const wingInnerMat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.48
    });

    function createSingleWing(sideSign) {
        const pivot = new THREE.Group();
        pivot.position.set(0.065 * sideSign, 0, 0);

        const s = new THREE.Shape();
        s.moveTo(0, 0.04);
        s.bezierCurveTo(0.14 * sideSign, 0.26, 0.42 * sideSign, 0.34, 0.50 * sideSign, 0.14);
        s.bezierCurveTo(0.54 * sideSign, 0.02, 0.44 * sideSign, -0.08, 0.34 * sideSign, -0.06);
        s.bezierCurveTo(0.40 * sideSign, -0.15, 0.30 * sideSign, -0.22, 0.20 * sideSign, -0.16);
        s.bezierCurveTo(0.22 * sideSign, -0.25, 0.12 * sideSign, -0.27, 0.04 * sideSign, -0.16);
        s.bezierCurveTo(0.01 * sideSign, -0.11, 0, -0.04, 0, 0.04);

        const baseGeo = new THREE.ExtrudeGeometry(s, {
            depth: 0.032,
            bevelEnabled: true,
            bevelThickness: 0.014,
            bevelSize: 0.013,
            bevelSegments: 2
        });
        baseGeo.translate(0, 0, -0.016);

        // قاب سفید-یخی ظریف دور لبه‌ی بیرونی بال
        const rimMesh = new THREE.Mesh(baseGeo, outerRimMat);
        rimMesh.scale.set(1.05, 1.05, 0.82);
        rimMesh.position.set(-0.007 * sideSign, 0, 0.003);
        pivot.add(rimMesh);

        // بدنه اصلی سفید برفی بال
        const mainMesh = new THREE.Mesh(baseGeo, wingPearlMat);
        pivot.add(mainMesh);

        // لایه وسطی با طلایی خیلییی ریز و لطیف
        const midGoldMesh = new THREE.Mesh(baseGeo, wingMidGoldMat);
        midGoldMesh.scale.set(0.71, 0.71, 1.22);
        midGoldMesh.position.set(0.042 * sideSign, 0.018, -0.010);
        pivot.add(midGoldMesh);

        // لایه داخلی سفیدِ درخشان روی آن (باعث میشه طلایی دقیقاً به شکل یه هاله/حاشیه خیلی ریز وسط بال دیده بشه!)
        const innerMesh = new THREE.Mesh(baseGeo, wingInnerMat);
        innerMesh.scale.set(0.64, 0.64, 1.32);
        innerMesh.position.set(0.048 * sideSign, 0.022, -0.014);
        pivot.add(innerMesh);

        pivot.rotation.y = -0.34 * sideSign;
        return pivot;
    }

    const leftWingPivot = createSingleWing(-1);
    const rightWingPivot = createSingleWing(1);
    wingsContainer.add(leftWingPivot, rightWingPivot);
    return { wingsContainer, leftWingPivot, rightWingPivot };
}

// ==================== ساخت آواتار سه‌بعدی اصلاح‌شده با صورت کاملاً واضح + مفصل آرنج ====================
function createAvatarMesh(roleName, outfit) {
    const isFemale = (roleName === 'پارمیس');
    const heightScale = getAvatarHeightScale(roleName);
    const cfg = { ...(DEFAULT_OUTFITS[roleName] || DEFAULT_OUTFITS['مهدی']), ...(outfit || {}) };

    const root = new THREE.Group();
    root.scale.setScalar(heightScale);

    // سایه نرم زیر پا
    const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 20),
        new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.16 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    root.add(shadow);

    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    const skinMat = new THREE.MeshLambertMaterial({ color: cfg.skin });
    const hairMat = new THREE.MeshLambertMaterial({ color: cfg.hair });
    const topMat = new THREE.MeshLambertMaterial({ color: cfg.top });
    const bottomMat = new THREE.MeshLambertMaterial({ color: cfg.bottom });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const browMat = new THREE.MeshBasicMaterial({ color: 0x2b1d16 });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.42 });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0xc2415c });

    // پاهای دو‌مفصلی (ران + مفصل زانو + ساق + کفش) برای راه رفتن طبیعی و نشستن بدون فرو رفتن در نیمکت!
    const legMat = isFemale ? skinMat : bottomMat;
    const thighGeo = new THREE.CylinderGeometry(0.082, 0.074, 0.28, 12);
    const kneeGeo = new THREE.SphereGeometry(0.072, 10, 8);
    const calfGeo = new THREE.CylinderGeometry(0.072, 0.064, 0.26, 12);
    const shoeGeo = new THREE.SphereGeometry(0.090, 10, 8);

    function buildArticulatedLeg(xOff) {
        const hipPivot = new THREE.Group();
        hipPivot.position.set(xOff, 0.58, 0);

        const thigh = new THREE.Mesh(thighGeo, legMat);
        thigh.position.y = -0.14;
        hipPivot.add(thigh);

        const kneePivot = new THREE.Group();
        kneePivot.position.set(0, -0.28, 0);

        const kneeCap = new THREE.Mesh(kneeGeo, legMat);
        const calf = new THREE.Mesh(calfGeo, legMat);
        calf.position.y = -0.13;

        const shoe = new THREE.Mesh(shoeGeo, shoeMat);
        shoe.scale.set(1, 0.65, 1.35);
        shoe.position.set(0, -0.26, 0.032);

        kneePivot.add(kneeCap, calf, shoe);
        hipPivot.add(kneePivot);
        bodyRoot.add(hipPivot);
        return { hipPivot, kneePivot };
    }

    const leftLegBuilt = buildArticulatedLeg(-0.125);
    const rightLegBuilt = buildArticulatedLeg(0.125);
    const leftLegPivot = leftLegBuilt.hipPivot;
    const rightLegPivot = rightLegBuilt.hipPivot;
    const leftKneePivot = leftLegBuilt.kneePivot;
    const rightKneePivot = rightLegBuilt.kneePivot;

    // بالاتنه و گردن
    const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.195 : 0.235, isFemale ? 0.225 : 0.21, 0.60, 16),
        topMat
    );
    torso.position.y = 0.89;
    bodyRoot.add(torso);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12), skinMat);
    neck.position.y = 1.22;
    bodyRoot.add(neck);

    if (isFemale) {
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.35, 0.36, 18), bottomMat);
        skirt.position.y = 0.56;
        bodyRoot.add(skirt);
    } else {
        const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.16, 16), bottomMat);
        hip.position.y = 0.58;
        bodyRoot.add(hip);
    }

    // دست‌های دو‌مفصلی (شانه + بازو + آرنج + ساعد + دست) برای بغل و بوس و دست‌دردست کاملاً واقعی!
    function buildArticulatedArm(sideSign) {
        const shoulderPivot = new THREE.Group();
        const xOff = (isFemale ? 0.242 : 0.278) * sideSign;
        shoulderPivot.position.set(xOff, 1.13, 0);

        const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), topMat);
        shoulderPivot.add(shoulderCap);

        const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.24, 10), topMat);
        upperArm.position.y = -0.12;
        shoulderPivot.add(upperArm);

        const elbowPivot = new THREE.Group();
        elbowPivot.position.set(0, -0.24, 0);

        const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), topMat);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.22, 10), topMat);
        forearm.position.y = -0.11;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), skinMat);
        hand.position.y = -0.23;

        elbowPivot.add(elbowJoint, forearm, hand);
        shoulderPivot.add(elbowPivot);
        bodyRoot.add(shoulderPivot);
        return { shoulderPivot, elbowPivot };
    }

    const leftArm = buildArticulatedArm(-1);
    const rightArm = buildArticulatedArm(1);

    // سر و صورت کاملاً واضح و کیوت (بدون پوشیده شدن چشم‌ها توسط مو!)
    const headPivot = new THREE.Group();
    headPivot.position.y = 1.48;

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.265, 22, 18), skinMat);
    headPivot.add(headMesh);

    // گوش‌های ظریف
    [-0.255, 0.255].forEach(ex => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
        ear.position.set(ex, -0.01, -0.01);
        ear.scale.set(0.65, 1, 0.8);
        headPivot.add(ear);
    });

    // چشم‌های باز (در حالت عادی)
    const openEyesGroup = new THREE.Group();
    const eyeGeo = new THREE.SphereGeometry(0.036, 12, 10);
    const glintGeo = new THREE.SphereGeometry(0.013, 8, 6);
    [-0.092, 0.092].forEach(ex => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(ex, 0.015, 0.242);
        const glint = new THREE.Mesh(glintGeo, glintMat);
        glint.position.set(ex + 0.011, 0.03, 0.27);
        openEyesGroup.add(eye, glint);
    });
    headPivot.add(openEyesGroup);

    // چشم‌های بسته خندان (^ ^) هنگام بغل و بوس!
    const closedEyesGroup = new THREE.Group();
    [-0.092, 0.092].forEach(ex => {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI), eyeMat);
        arc.position.set(ex, 0.01, 0.252);
        closedEyesGroup.add(arc);
    });
    closedEyesGroup.visible = false;
    headPivot.add(closedEyesGroup);

    // ابروهای ظریف بالای چشم‌ها
    [-0.092, 0.092].forEach(ex => {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.013, 0.012), browMat);
        brow.position.set(ex, 0.082, 0.242);
        brow.rotation.z = ex < 0 ? 0.08 : -0.08;
        headPivot.add(brow);
    });

    // لپ‌های گل‌انداخته
    const blushMeshes = [];
    const blushGeo = new THREE.CircleGeometry(0.044, 12);
    [-0.142, 0.142].forEach(bx => {
        const blush = new THREE.Mesh(blushGeo, blushMat);
        blush.position.set(bx, -0.042, 0.232);
        blush.rotation.y = bx < 0 ? -0.45 : 0.45;
        headPivot.add(blush);
        blushMeshes.push(blush);
    });

    // لبخند مهربان (در حالت عادی) + لب بوس (در حالت بوس)
    const smileMouth = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.009, 6, 12, Math.PI), mouthMat);
    smileMouth.rotation.z = Math.PI;
    smileMouth.position.set(0, -0.075, 0.248);
    headPivot.add(smileMouth);

    const kissMouth = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.009, 8, 12), mouthMat);
    kissMouth.position.set(0, -0.092, 0.258);
    kissMouth.visible = false;
    headPivot.add(kissMouth);

    // مدل موی اصلاح‌شده — کاملاً بالای پیشانی و پشت سر (هیچ‌وقت روی چشم نمی‌افتد!)
    const hairGroup = new THREE.Group();
    const hairBackDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.282, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
        hairMat
    );
    hairBackDome.position.set(0, 0.035, -0.025);
    hairBackDome.rotation.x = -0.48; // متمایل به عقب تا کل صورت و پیشانی آزاد باشد
    hairGroup.add(hairBackDome);

    if (isFemale) {
        // چتری لطیف کاملاً بالای ابروها
        const bangLeft = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), hairMat);
        bangLeft.position.set(-0.10, 0.195, 0.17);
        bangLeft.scale.set(1.25, 0.58, 0.65);
        const bangRight = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), hairMat);
        bangRight.position.set(0.10, 0.195, 0.17);
        bangRight.scale.set(1.25, 0.58, 0.65);
        hairGroup.add(bangLeft, bangRight);

        // موی بلند و صاف پشت سر (دور از گردن و صورت)
        const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.54, 14), hairMat);
        backHair.position.set(0, -0.18, -0.145);
        backHair.scale.set(1.05, 1, 0.58);
        hairGroup.add(backHair);

        // دو دسته موی ظریف کنار گونه‌ها (خارج از محدوده صورت)
        [-0.245, 0.245].forEach(sx => {
            const sideLock = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.42, 10), hairMat);
            sideLock.position.set(sx, -0.12, 0.045);
            hairGroup.add(sideLock);
        });
    } else {
        // موی پسرانه شیک روی سر و پیشانی (بالای ابروها)
        const topVolume = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), hairMat);
        topVolume.position.set(0, 0.185, 0.01);
        topVolume.scale.set(1.15, 0.56, 1.08);
        const frontWave = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), hairMat);
        frontWave.position.set(0.04, 0.195, 0.175);
        frontWave.scale.set(1.55, 0.52, 0.65);
        frontWave.rotation.z = -0.15;
        hairGroup.add(topVolume, frontWave);
    }
    headPivot.add(hairGroup);

    const accGroup = new THREE.Group();
    headPivot.add(accGroup);
    const scarfGroup = new THREE.Group();
    bodyRoot.add(scarfGroup);

    bodyRoot.add(headPivot);

    // اضافه کردن بال‌های فرشته و چاقوی پرکنتراست به پارمیس + گل رز سه‌بعدی و ستاره‌های سرگیجه به مهدی
    let leftWingPivot = null;
    let rightWingPivot = null;
    let knifeProp = null;
    let dizzyStarsGroup = null;
    let roseProp = null;

    if (isFemale) {
        const wings = buildCuteAngelWings();
        bodyRoot.add(wings.wingsContainer);
        leftWingPivot = wings.leftWingPivot;
        rightWingPivot = wings.rightWingPivot;

        // چاقوی آشپزخانه سه‌بعدی بزرگ‌تر با تیغه فولادی تیره‌تر و لبه نقره‌ای براق (کاملاً واضح از هر زاویه!)
        knifeProp = new THREE.Group();
        knifeProp.position.set(0, -0.24, 0.04);
        knifeProp.rotation.set(Math.PI * 0.46, 0, 0);
        knifeProp.scale.setScalar(1.38);

        const handleMat = new THREE.MeshLambertMaterial({ color: 0x1c140f });
        const guardMat = new THREE.MeshLambertMaterial({ color: 0xeab308 });
        const bladeMat = new THREE.MeshLambertMaterial({ color: 0x334155, emissive: 0x1e293b, emissiveIntensity: 0.25 });
        const spineMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.145, 0.052), handleMat);
        handle.position.set(0, -0.045, 0);
        const rivet1 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), guardMat);
        rivet1.position.set(0.024, -0.02, 0);
        const rivet2 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), guardMat);
        rivet2.position.set(-0.024, -0.02, 0);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.026, 0.082), guardMat);
        guard.position.set(0, 0.034, 0);

        const bladeShape = new THREE.Shape();
        bladeShape.moveTo(-0.034, 0);
        bladeShape.lineTo(0.042, 0);
        bladeShape.lineTo(0.038, 0.25);
        bladeShape.quadraticCurveTo(0.018, 0.34, -0.032, 0.35);
        bladeShape.lineTo(-0.034, 0);
        const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.015, bevelEnabled: false });
        bladeGeo.translate(0, 0, -0.0075);
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.rotation.y = Math.PI / 2;
        blade.position.set(0, 0.046, 0);

        const bladeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.30, 0.012), spineMat);
        bladeSpine.position.set(0, 0.20, -0.034);
        const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.27, 0.011), edgeMat);
        bladeEdge.position.set(0, 0.185, 0.037);

        knifeProp.add(handle, rivet1, rivet2, guard, blade, bladeSpine, bladeEdge);
        knifeProp.visible = false;
        rightArm.elbowPivot.add(knifeProp);
    } else {
        // حلقه ستاره‌های طلایی چرخان بالای سر مهدی (هنگام سیلی و کتک شوخی!)
        dizzyStarsGroup = new THREE.Group();
        dizzyStarsGroup.position.set(0, 0.43, 0);
        for (let si = 0; si < 4; si++) {
            const ang = (si / 4) * Math.PI * 2;
            const starMesh = create3DStarMesh(si % 2 === 0 ? 0xfacc15 : 0xfde68a, 0.068);
            starMesh.position.set(Math.cos(ang) * 0.25, Math.sin(ang * 2) * 0.03, Math.sin(ang) * 0.25);
            dizzyStarsGroup.add(starMesh);
        }
        dizzyStarsGroup.visible = false;
        headPivot.add(dizzyStarsGroup);

        // ساخت شاخه گل رز قرمز سه‌بعدی در دست راست مهدی (مخفی تا لحظه تقدیم گل!)
        roseProp = new THREE.Group();
        roseProp.position.set(0, -0.24, 0.04);
        roseProp.rotation.set(Math.PI * 0.36, 0, 0);
        roseProp.scale.setScalar(1.24);

        const stemMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
        const leafMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
        const petalOuterMat = new THREE.MeshLambertMaterial({ color: 0xe11d48, emissive: 0x881337, emissiveIntensity: 0.25 });
        const petalInnerMat = new THREE.MeshLambertMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.22 });
        const petalCoreMat = new THREE.MeshLambertMaterial({ color: 0x9f1239 });

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.36, 8), stemMat);
        stem.position.set(0, 0.14, 0);
        const leafL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), leafMat);
        leafL.scale.set(1.3, 0.28, 0.65);
        leafL.position.set(-0.048, 0.14, 0.01);
        leafL.rotation.z = 0.55;
        const leafR = new THREE.Mesh(new THREE.SphereGeometry(0.040, 8, 6), leafMat);
        leafR.scale.set(1.3, 0.28, 0.65);
        leafR.position.set(0.046, 0.21, -0.01);
        leafR.rotation.z = -0.52;

        const bloomGroup = new THREE.Group();
        bloomGroup.position.set(0, 0.34, 0);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), petalCoreMat);
        bloomGroup.add(core);
        for (let pi = 0; pi < 5; pi++) {
            const ang = (pi / 5) * Math.PI * 2;
            const p = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), petalOuterMat);
            p.scale.set(1.0, 1.15, 0.58);
            p.position.set(Math.cos(ang) * 0.044, 0.008, Math.sin(ang) * 0.044);
            p.rotation.y = -ang;
            bloomGroup.add(p);
        }
        for (let pi = 0; pi < 4; pi++) {
            const ang = (pi / 4) * Math.PI * 2 + 0.4;
            const p = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), petalInnerMat);
            p.scale.set(0.95, 1.1, 0.55);
            p.position.set(Math.cos(ang) * 0.025, 0.024, Math.sin(ang) * 0.025);
            p.rotation.y = -ang;
            bloomGroup.add(p);
        }
        const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.05, 8), stemMat);
        calyx.rotation.x = Math.PI;
        calyx.position.set(0, 0.295, 0);

        roseProp.add(stem, leafL, leafR, calyx, bloomGroup);
        roseProp.visible = false;
        rightArm.elbowPivot.add(roseProp);
    }

    const avatarObj = {
        root,
        bodyRoot,
        headPivot,
        leftWingPivot,
        rightWingPivot,
        openEyesGroup,
        closedEyesGroup,
        smileMouth,
        kissMouth,
        blushMat,
        blushMeshes,
        leftArmPivot: leftArm.shoulderPivot,
        leftElbowPivot: leftArm.elbowPivot,
        rightArmPivot: rightArm.shoulderPivot,
        rightElbowPivot: rightArm.elbowPivot,
        leftLegPivot,
        rightLegPivot,
        leftKneePivot,
        rightKneePivot,
        knifeProp,
        dizzyStarsGroup,
        roseProp,
        accGroup,
        scarfGroup,
        mats: { skinMat, hairMat, topMat, bottomMat },
        isFemale,
        roleName,
        heightScale,
        outfit: cfg
    };

    applyOutfitToAvatar(avatarObj, cfg);
    return avatarObj;
}

function applyOutfitToAvatar(avatarObj, outfit) {
    if (!avatarObj || !outfit) return;
    const merged = { ...(DEFAULT_OUTFITS[avatarObj.roleName] || DEFAULT_OUTFITS['مهدی']), ...outfit };
    avatarObj.outfit = merged;
    avatarObj.mats.skinMat.color.set(merged.skin);
    avatarObj.mats.hairMat.color.set(merged.hair);
    avatarObj.mats.topMat.color.set(merged.top);
    avatarObj.mats.bottomMat.color.set(merged.bottom);

    while (avatarObj.accGroup.children.length) avatarObj.accGroup.remove(avatarObj.accGroup.children[0]);
    while (avatarObj.scarfGroup.children.length) avatarObj.scarfGroup.remove(avatarObj.scarfGroup.children[0]);

    const acc = merged.accessory || 'none';
    if (acc === 'crown') {
        const goldMat = new THREE.MeshLambertMaterial({ color: 0xf4c44e, emissive: 0x5c3e08 });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.075, 12), goldMat);
        ring.position.set(0, 0.34, -0.01);
        avatarObj.accGroup.add(ring);
        for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.085, 6), goldMat);
            spike.position.set(Math.cos(ang) * 0.105, 0.405, -0.01 + Math.sin(ang) * 0.105);
            avatarObj.accGroup.add(spike);
        }
    } else if (acc === 'glasses') {
        const frameMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        const lensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 });
        [-0.092, 0.092].forEach(gx => {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.011, 8, 16), frameMat);
            rim.position.set(gx, 0.015, 0.275);
            const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 12), lensMat);
            lens.position.set(gx, 0.015, 0.272);
            avatarObj.accGroup.add(rim, lens);
        });
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.013, 0.013), frameMat);
        bridge.position.set(0, 0.025, 0.275);
        avatarObj.accGroup.add(bridge);
    } else if (acc === 'halo') {
        const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 24), haloMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.set(0, 0.44, 0);
        avatarObj.accGroup.add(halo);
    } else if (acc === 'scarf') {
        const scarfMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
        const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.048, 8, 18), scarfMat);
        neckWrap.rotation.x = Math.PI / 2;
        neckWrap.position.set(0, 1.21, 0);
        // دنباله شال‌گردن کاملاً جلوی سینه بدون فرو رفتن در لباس
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.26, 0.032), scarfMat);
        tail.position.set(0.10, 1.05, 0.238);
        tail.rotation.z = -0.1;
        avatarObj.scarfGroup.add(neckWrap, tail);
    }
}

// ==================== ساخت معماری موزه سفید با عمق واقعی و کنتراست تمیز گالری ====================

function updateDoorPlaqueTexture(text) {
    if (!doorPlaqueMesh) return;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 112;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 512, 112);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#0f172a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 112);
    g.strokeStyle = '#e2be6c';
    g.lineWidth = 6;
    g.strokeRect(4, 4, 504, 104);
    g.strokeStyle = 'rgba(226, 190, 108, 0.35)';
    g.lineWidth = 2;
    g.strokeRect(12, 12, 488, 88);
    g.fillStyle = '#fef3c7';
    g.font = 'bold 34px Vazirmatn, sans-serif';
    g.direction = 'rtl';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lbl = (text || 'به زودی باز میشه...').slice(0, 26);
    g.fillText(lbl, 256, 58);
    const tex = new THREE.CanvasTexture(c);
    if (doorPlaqueMesh.material.map) doorPlaqueMesh.material.map.dispose();
    doorPlaqueMesh.material.map = tex;
    doorPlaqueMesh.material.needsUpdate = true;
}

function buildWhiteMuseumAndTerrace() {
    // نورپردازی متعادل گالری سفید (روشن و کاملاً سفید، بدون سوختگی تصویر)
    hemiLight = new THREE.HemisphereLight(0xfffdf9, 0xbdb5a8, 0.66);
    hemiLight.position.set(0, 14, 0);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xfffdf8, 0.48);
    dirLight.position.set(9, 15, 11);
    scene.add(dirLight);

    fillLight = new THREE.DirectionalLight(0xe4eeff, 0.24);
    fillLight.position.set(-10, 9, -7);
    scene.add(fillLight);

    // کف مرمر سفید-مرواریدی موزه + کف تراس
    const floorMat = new THREE.MeshLambertMaterial({ map: createWhiteMarbleFloorTexture() });
    const museumFloor = new THREE.Mesh(new THREE.PlaneGeometry(22, 26), floorMat);
    museumFloor.rotation.x = -Math.PI / 2;
    scene.add(museumFloor);

    const terraceFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 11.5),
        new THREE.MeshLambertMaterial({ color: 0xdde3ee })
    );
    terraceFloor.rotation.x = -Math.PI / 2;
    terraceFloor.position.set(0, -0.01, -18.75);
    scene.add(terraceFloor);

    // دیوارهای سفید گالری با جزئیات معماری ظریف برای عمق دید
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xf8f9fc });
    const pilasterMat = new THREE.MeshLambertMaterial({ color: 0xedf1f7 });
    const baseboardMat = new THREE.MeshLambertMaterial({ color: 0xd7dfe9 });
    const shadowRevealMat = new THREE.MeshBasicMaterial({ color: 0xc5d0e0 });
    const goldMat = new THREE.MeshLambertMaterial({ color: 0xd4b064 });
    const ceilingMat = new THREE.MeshLambertMaterial({ color: 0xf3f5f9 });

    function addWall(w, h, d, x, y, z) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        mesh.position.set(x, y, z);
        scene.add(mesh);
        return mesh;
    }

    const H = 6.8;
    addWall(0.4, H, 26.4, -11.2, H / 2, 0);
    addWall(0.4, H, 26.4, 11.2, H / 2, 0);
    addWall(22.8, H, 0.4, 0, H / 2, 13.2);
    addWall(7.6, H, 0.4, -7.6, H / 2, -13.2);
    addWall(7.6, H, 0.4, 7.6, H / 2, -13.2);
    addWall(8.0, 2.0, 0.4, 0, H - 1.0, -13.2);

    // قرنیز و خط سایه ظریف بین دیوار و کف (حس واقعی اتاق سفید موزه!)
    const baseSpecs = [
        [0.10, 0.26, 26.0, -10.95, 0.13, 0],
        [0.10, 0.26, 26.0, 10.95, 0.13, 0],
        [22.0, 0.26, 0.10, 0, 0.13, 12.95],
        [7.2, 0.26, 0.10, -7.4, 0.13, -12.95],
        [7.2, 0.26, 0.10, 7.4, 0.13, -12.95]
    ];
    baseSpecs.forEach(([w, h, d, x, y, z], bIdx) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), baseboardMat);
        b.position.set(x, y, z);
        scene.add(b);
    });

    // نوار باریک خط تماس کف و دیوار
    const floorBorderL = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 26), shadowRevealMat);
    floorBorderL.rotation.x = -Math.PI / 2;
    floorBorderL.position.set(-10.88, 0.006, 0);
    const floorBorderR = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 26), shadowRevealMat);
    floorBorderR.rotation.x = -Math.PI / 2;
    floorBorderR.position.set(10.88, 0.006, 0);
    const floorBorderB = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.18), shadowRevealMat);
    floorBorderB.rotation.x = -Math.PI / 2;
    floorBorderB.position.set(0, 0.006, 12.88);
    scene.add(floorBorderL, floorBorderR, floorBorderB);

    // ستونک‌های سفید برجسته بین تابلوها روی دیوار چپ و راست (زیبایی معماری موزه)
    [-11.0, -5.5, 0, 5.5, 11.0].forEach(pz => {
        [-10.92, 10.92].forEach(px => {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.18, H, 0.42), pilasterMat);
            pil.position.set(px, H / 2, pz);
            scene.add(pil);
        });
    });

    // قاب طلایی طاق ورودی به تراس ماه
    const archTrimTop = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.14, 0.46), goldMat);
    archTrimTop.position.set(0, H - 2.0, -13.2);
    scene.add(archTrimTop);
    [-3.82, 3.82].forEach(ax => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, H - 2.0, 0.48), goldMat);
        pillar.position.set(ax, (H - 2.0) / 2, -13.2);
        scene.add(pillar);
    });

    // سقف سفید با تیرهای معماری و نورگیرها
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 26.4), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, H, 0);
    scene.add(ceiling);

    const skylightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-6.5, 0, 6.5].forEach(sz => {
        const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 2.5), pilasterMat);
        skyFrame.position.set(0, H - 0.08, sz);
        const skyPanel = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.1), skylightMat);
        skyPanel.rotation.x = Math.PI / 2;
        skyPanel.position.set(0, H - 0.17, sz);
        scene.add(skyFrame, skyPanel);
    });

    // ۱۲ قاب تابلوی گالری با سایه نرم پشت قاب
    const frameSpecs = [
        { x: -10.90, z: -8.2, rotY: Math.PI / 2 },
        { x: -10.90, z: -2.8, rotY: Math.PI / 2 },
        { x: -10.90, z: 2.8, rotY: Math.PI / 2 },
        { x: -10.90, z: 8.2, rotY: Math.PI / 2 },
        { x: 10.90, z: -8.2, rotY: -Math.PI / 2 },
        { x: 10.90, z: -2.8, rotY: -Math.PI / 2 },
        { x: 10.90, z: 2.8, rotY: -Math.PI / 2 },
        { x: 10.90, z: 8.2, rotY: -Math.PI / 2 },
        { x: -7.4, z: -12.90, rotY: 0 },
        { x: 7.4, z: -12.90, rotY: 0 },
        { x: -5.2, z: 12.90, rotY: Math.PI },
        { x: 5.2, z: 12.90, rotY: Math.PI }
    ];

    const frameOuterMat = new THREE.MeshLambertMaterial({ color: 0xd1ad63 });
    const frameShadowMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.10 });
    const lightBarMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });

    frameSpecs.forEach((spec, idx) => {
        const group = new THREE.Group();
        group.position.set(spec.x, 2.75, spec.z);
        group.rotation.y = spec.rotY;

        // سایه نرم زیر قاب روی دیوار سفید
        const dropShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 2.36), frameShadowMat);
        dropShadow.position.set(0, -0.06, -0.02);
        group.add(dropShadow);

        const border = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.18, 0.1), frameOuterMat);
        group.add(border);

        const artMat = new THREE.MeshBasicMaterial({ map: createPlaceholderArtTexture(idx + 1) });
        const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.64, 1.98), artMat);
        artMesh.position.z = 0.06;
        artMesh.userData = { artworkIndex: idx };
        group.add(artMesh);

        const lampBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.18), goldMat);
        lampBar.position.set(0, 1.38, 0.18);
        const lampGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.05), lightBarMat);
        lampGlow.rotation.x = Math.PI / 2;
        lampGlow.position.set(0, 1.34, 0.2);
        group.add(lampBar, lampGlow);

        const plaqueMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1.08, 0.25),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        plaqueMesh.position.set(0, -1.32, 0.04);
        group.add(plaqueMesh);

        scene.add(group);

        const fObj = { index: idx, group, artMesh, plaqueMesh, pos: new THREE.Vector3(spec.x, 0, spec.z), data: null };
        updatePlaqueTexture(fObj, `تابلوی ${idx + 1}`);
        wallFrames.push(fObj);
    });

    // تندیس و شمارنده زنده وسط موزه (ابعاد ظریف‌تر تا مزاحم دوربین نشود)
    const centerGroup = new THREE.Group();
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.26, 32), pilasterMat);
    base1.position.y = 0.13;
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.03, 10, 48), goldMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.26;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 1.12, 24), wallMat);
    plinth.position.y = 0.82;
    centerGroup.add(base1, baseRing, plinth);

    pedestalSculpture = new THREE.Group();
    pedestalSculpture.position.y = 2.22;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.038, 12, 32), goldMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 12, 28), new THREE.MeshLambertMaterial({ color: 0xf472b6 }));
    ringB.rotation.y = Math.PI / 2;
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
    pedestalSculpture.add(ringA, ringB, coreGem);
    centerGroup.add(pedestalSculpture);

    const counterCanvas = document.createElement('canvas');
    counterCanvas.width = 512;
    counterCanvas.height = 220;
    pedestalCounterCtx = counterCanvas.getContext('2d');
    pedestalCounterTex = new THREE.CanvasTexture(counterCanvas);
    updatePedestalCounterCanvas();

    const plaqueMat = new THREE.MeshBasicMaterial({ map: pedestalCounterTex });
    const frontPlaque = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.62), plaqueMat);
    frontPlaque.position.set(0, 1.05, 0.84);
    const backPlaque = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.62), plaqueMat);
    backPlaque.position.set(0, 1.05, -0.84);
    backPlaque.rotation.y = Math.PI;
    centerGroup.add(frontPlaque, backPlaque);
    scene.add(centerGroup);

    // تریبون دفترچه خاطرات
    lecternPos = new THREE.Vector3(4.5, 0, 5.2);
    const lectern = new THREE.Group();
    lectern.position.copy(lecternPos);
    const lecStand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 1.05, 16), pilasterMat);
    lecStand.position.y = 0.525;
    const lecTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.64), goldMat);
    lecTop.position.set(0, 1.08, 0);
    lecTop.rotation.x = 0.25;
    const bookPageL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.45), new THREE.MeshLambertMaterial({ color: 0xfffdf5 }));
    bookPageL.position.set(-0.185, 1.14, 0);
    bookPageL.rotation.set(0.25, 0, 0.08);
    const bookPageR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.45), new THREE.MeshLambertMaterial({ color: 0xfffdf5 }));
    bookPageR.position.set(0.185, 1.14, 0);
    bookPageR.rotation.set(0.25, 0, -0.08);
    lectern.add(lecStand, lecTop, bookPageL, bookPageR);
    scene.add(lectern);

    // درِ دولنگه شیشه‌ای-طلایی دنیای جدید (جایگزین آینه روی دیوار پشتی — سبک، شیک و آماده باز شدن در آینده!)
    worldDoorGroup = new THREE.Group();
    worldDoorGroup.position.set(0, 0, WALL_DOOR_Z);
    worldDoorGroup.rotation.y = Math.PI; // رو به داخل سالن (-Z)

    const doorFrameMat = new THREE.MeshLambertMaterial({ color: 0xcba352 });
    const doorDarkTrimMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const doorGlassMat = new THREE.MeshLambertMaterial({
        color: 0x1e3a5f,
        emissive: 0x0f2744,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.88
    });
    const doorGlassSheenMat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.16
    });

    // سایه نرم اطراف قاب در
    const dShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.48, 3.85),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.14 })
    );
    dShadow.position.set(0, 1.94, -0.05);

    // قاب بیرونی طلایی واقعی (دو ستون کناری + طاق قوسی سه‌بعدی اکسترودشده در صفحه XY — صفر بیرون‌زدگی!)
    const dOuterBox = new THREE.Group();
    const dPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.68, 0.16), doorFrameMat);
    dPillarL.position.set(-1.54, 1.34, 0.01);
    const dPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.68, 0.16), doorFrameMat);
    dPillarR.position.set(1.54, 1.34, 0.01);
    dOuterBox.add(dPillarL, dPillarR);

    const archFrameShape = new THREE.Shape();
    archFrameShape.absarc(0, 0, 1.63, 0, Math.PI, false);
    archFrameShape.lineTo(-1.45, 0);
    archFrameShape.absarc(0, 0, 1.45, Math.PI, 0, true);
    archFrameShape.closePath();
    const archFrameGeo = new THREE.ExtrudeGeometry(archFrameShape, { depth: 0.16, bevelEnabled: false, curveSegments: 32 });
    const dOuterArch = new THREE.Mesh(archFrameGeo, doorFrameMat);
    dOuterArch.position.set(0, 2.63, -0.07);

    // دو لنگه شیشه سرمه‌ای-آبی کاملاً تخت درون قاب طلایی
    const dGlassRect = new THREE.Mesh(new THREE.PlaneGeometry(2.94, 2.60), doorGlassMat);
    dGlassRect.position.set(0, 1.34, 0.06);
    const dGlassArch = new THREE.Mesh(new THREE.CircleGeometry(1.47, 32, 0, Math.PI), doorGlassMat);
    dGlassArch.position.set(0, 2.63, 0.06);

    // انعکاس اریب لطیف روی شیشه در
    const dSheen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.45), doorGlassSheenMat);
    dSheen.position.set(-0.62, 1.48, 0.082);
    dSheen.rotation.z = -0.22;
    const dSheen2 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.45), doorGlassSheenMat);
    dSheen2.position.set(0.52, 1.48, 0.082);
    dSheen2.rotation.z = -0.22;

    // خط جداکننده وسط دو لنگه + کلاف‌های ظریف افقی/عمودی طلایی
    const dCenterPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.66, 0.08), doorFrameMat);
    dCenterPost.position.set(0, 1.35, 0.08);
    const dTransomBar = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.11, 0.09), doorFrameMat);
    dTransomBar.position.set(0, 2.64, 0.08);
    const dKickPlate = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.34, 0.06), doorDarkTrimMat);
    dKickPlate.position.set(0, 0.18, 0.08);

    // شبکه‌بندی طلایی ظریف داخل هر لنگه
    [-0.74, 0.74].forEach(lx => {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 2.24, 0.04), doorFrameMat);
        vBar.position.set(lx, 1.48, 0.085);
        worldDoorGroup.add(vBar);
    });
    [0.95, 1.80].forEach(ly => {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.036, 0.04), doorFrameMat);
        hBar.position.set(0, ly, 0.085);
        worldDoorGroup.add(hBar);
    });

    // دستگیره‌های طلایی شیک دو لنگه در
    [-0.17, 0.17].forEach(hx => {
        const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 10), doorFrameMat);
        handleBar.position.set(hx, 1.32, 0.16);
        const hTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.10), doorFrameMat);
        hTop.position.set(hx, 1.54, 0.11);
        const hBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.10), doorFrameMat);
        hBot.position.set(hx, 1.10, 0.11);
        worldDoorGroup.add(handleBar, hTop, hBot);
    });

    // چراغ گالری طلایی بالای طاق در
    const dLampBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.24), doorFrameMat);
    dLampBar.position.set(0, 4.52, 0.18);
    const dLampGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.055), new THREE.MeshBasicMaterial({ color: 0xfff8e7 }));
    dLampGlow.rotation.x = Math.PI / 2;
    dLampGlow.position.set(0, 4.48, 0.20);

    // پلاک بزرگ و خوانای «به زودی باز میشه...» جلوی میله وسط در (بدون رد شدن میله از وسط متن!)
    const doorPlaqueBack = new THREE.Mesh(
        new THREE.BoxGeometry(1.98, 0.48, 0.03),
        doorFrameMat
    );
    doorPlaqueBack.position.set(0, 2.15, 0.132);
    worldDoorGroup.add(doorPlaqueBack);

    doorPlaqueMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.92, 0.42),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    doorPlaqueMesh.position.set(0, 2.15, 0.150);

    // سطح نامرئی برای کلیک مستقیم روی در
    doorHitMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    doorHitMesh.position.set(0, 1.9, 0.18);
    doorHitMesh.userData.isWorldDoor = true;

    worldDoorGroup.add(
        dShadow, dOuterBox, dOuterArch, dGlassRect, dGlassArch,
        dSheen, dSheen2, dCenterPost, dTransomBar, dKickPlate,
        dLampBar, dLampGlow, doorPlaqueMesh, doorHitMesh
    );
    scene.add(worldDoorGroup);
    updateDoorPlaqueTexture(vwConfig.texts?.doorTitle || DEFAULT_VW_TEXTS.doorTitle);

    // گلدان‌های مینیمال در ۴ گوشه سالن
    const potMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x5ea372 });
    const stemMat = new THREE.MeshLambertMaterial({ color: 0x785a40 });
    [[-9.5, -11.4], [9.5, -11.4], [-9.5, 11.4], [9.5, 11.4]].forEach(([px, pz]) => {
        const plant = new THREE.Group();
        plant.position.set(px, 0, pz);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.68, 14), potMat);
        pot.position.y = 0.34;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 8), stemMat);
        trunk.position.y = 1.15;
        const crown1 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), leafMat);
        crown1.position.set(0, 1.85, 0);
        const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), leafMat);
        crown2.position.set(0.28, 1.55, 0.16);
        plant.add(pot, trunk, crown1, crown2);
        scene.add(plant);
    });

    // تراس شبانه زیر ماه
    const glassMat = new THREE.MeshLambertMaterial({ color: 0xcbdcf7, transparent: true, opacity: 0.36 });
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(20, 1.05, 0.08), glassMat);
    railBack.position.set(0, 0.52, -24.45);
    const railTopBack = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.07, 0.12), goldMat);
    railTopBack.position.set(0, 1.06, -24.45);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 11.4), glassMat);
    railL.position.set(-9.95, 0.52, -18.75);
    const railTopL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 11.4), goldMat);
    railTopL.position.set(-9.95, 1.06, -18.75);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 11.4), glassMat);
    railR.position.set(9.95, 0.52, -18.75);
    const railTopR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 11.4), goldMat);
    railTopR.position.set(9.95, 1.06, -18.75);
    scene.add(railBack, railTopBack, railL, railTopL, railR, railTopR);

    benchPos = new THREE.Vector3(0, 0, -21.4);
    const woodMat = new THREE.MeshLambertMaterial({ color: 0xd1ad82 });
    const bench = new THREE.Group();
    bench.position.copy(benchPos);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.72), woodMat);
    seat.position.y = 0.54;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.56, 0.1), woodMat);
    backrest.position.set(0, 0.86, 0.32);
    backrest.rotation.x = -0.14;
    [-1.02, 1.02].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.64), pilasterMat);
        leg.position.set(lx, 0.26, 0);
        bench.add(leg);
    });
    bench.add(seat, backrest);
    scene.add(bench);

    [-2.4, 2.4].forEach(lx => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.82, 10), pilasterMat);
        post.position.set(lx, 0.41, -21.4);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe4a3 }));
        bulb.position.set(lx, 0.9, -21.4);
        scene.add(post, bulb);
    });

    const skyBackdrop = new THREE.Mesh(
        new THREE.SphereGeometry(68, 24, 16, Math.PI, Math.PI, 0, Math.PI * 0.62),
        new THREE.MeshBasicMaterial({ color: 0x0d1226, side: THREE.BackSide })
    );
    skyBackdrop.position.set(0, -4, -14);
    scene.add(skyBackdrop);

    const moon = new THREE.Mesh(new THREE.SphereGeometry(3.8, 28, 28), new THREE.MeshBasicMaterial({ color: 0xfff8df }));
    moon.position.set(0, 13.8, -50);
    const moonHaloMat = new THREE.MeshBasicMaterial({
        map: createSoftMoonGlowTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const moonHalo = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), moonHaloMat);
    moonHalo.position.set(0, 13.8, -50.5);
    scene.add(moon, moonHalo);

    moonLight = new THREE.PointLight(0xffe8b5, 0.75, 32);
    moonLight.position.set(0, 8, -22);
    scene.add(moonLight);

    const starCount = 220;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
        starPositions[i * 3] = (Math.random() - 0.5) * 84;
        starPositions[i * 3 + 1] = 4 + Math.random() * 34;
        starPositions[i * 3 + 2] = -28 - Math.random() * 34;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starFieldMesh = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfff6db, size: 0.32, transparent: true, opacity: 0.88 }));
    scene.add(starFieldMesh);
}

// ==================== فانوس آرزوی سه‌بعدی با کاغذ آرزوی آویزون زیر بالون ====================
function createLanternWishCardTexture(wishText, authorName) {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 352;
    const g = c.getContext('2d');

    // کاغذ پوستی گرم و طلایی بسیار خوانا
    const grad = g.createLinearGradient(0, 0, 0, 352);
    grad.addColorStop(0, '#fffef7');
    grad.addColorStop(1, '#faebd0');
    g.fillStyle = grad;
    g.fillRect(0, 0, 768, 352);

    g.strokeStyle = '#c8963c';
    g.lineWidth = 12;
    g.strokeRect(12, 12, 744, 328);

    // سوراخ نخ بالا
    g.fillStyle = '#c8963c';
    g.beginPath();
    g.arc(384, 36, 9, 0, Math.PI * 2);
    g.fill();

    // متن بزرگ و کاملاً خوانای فارسی
    const text = (wishText || '').trim();
    g.fillStyle = '#1f1206';
    g.font = 'bold 46px Vazirmatn, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    const words = text.split(/\s+/);
    const lines = [];
    let curLine = '';
    for (const w of words) {
        const test = curLine ? (curLine + ' ' + w) : w;
        if (g.measureText(test).width > 660 && curLine) {
            lines.push(curLine);
            curLine = w;
        } else {
            curLine = test;
        }
    }
    if (curLine) lines.push(curLine);
    const shownLines = lines.slice(0, 3);
    if (lines.length > 3) shownLines[2] = shownLines[2].slice(0, -1) + '…';

    const startY = shownLines.length === 1 ? 168 : (shownLines.length === 2 ? 136 : 112);
    shownLines.forEach((ln, idx) => {
        g.fillText(ln, 384, startY + idx * 58);
    });

    if (authorName) {
        g.fillStyle = '#9a681e';
        g.font = 'bold 30px Vazirmatn, sans-serif';
        g.fillText(`— ${authorName}`, 384, 304);
    }

    return new THREE.CanvasTexture(c);
}

function createSkyLantern3D(lanternObj, { withLight = false } = {}) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.94, side: THREE.DoubleSide });
    const domeMat = new THREE.MeshBasicMaterial({ color: 0xffc660, transparent: true, opacity: 0.96 });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.98 });

    const domeTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        domeMat
    );
    domeTop.position.y = 0.18;

    const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.175, 0.44, 16, 1, true),
        bodyMat
    );
    body.position.y = -0.04;

    const bottomRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.178, 0.016, 8, 22),
        new THREE.MeshLambertMaterial({ color: 0xa16207 })
    );
    bottomRim.rotation.x = Math.PI / 2;
    bottomRim.position.y = -0.26;

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), coreMat);
    core.position.y = -0.15;

    group.add(domeTop, body, bottomRim, core);

    // نخ و کاغذ آرزوی بزرگ و خوانا آویزون زیر بالون
    let wishTagPivot = null;
    let tagMat = null;
    if (lanternObj && lanternObj.text && lanternObj.text.trim()) {
        wishTagPivot = new THREE.Group();
        wishTagPivot.position.set(0, -0.26, 0);

        const stringMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.006, 0.006, 0.20, 6),
            new THREE.MeshBasicMaterial({ color: 0xe6c278 })
        );
        stringMesh.position.y = -0.10;

        const tagTex = createLanternWishCardTexture(lanternObj.text, lanternObj.author || '');
        tagMat = new THREE.MeshBasicMaterial({ map: tagTex, side: THREE.DoubleSide, transparent: true, opacity: 1.0 });
        const tagCard = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.44), tagMat);
        tagCard.position.y = -0.41;

        wishTagPivot.add(stringMesh, tagCard);
        group.add(wishTagPivot);
    }

    let glowLight = null;
    if (withLight) {
        glowLight = new THREE.PointLight(0xffb84d, 0.1, 7.5);
        glowLight.position.set(0, -0.12, 0);
        group.add(glowLight);
    }

    return { group, wishTagPivot, glowLight, core, bodyMat, domeMat, coreMat, tagMat };
}

function showLanternWishBanner(lanternObj) {
    const el = document.getElementById('lanternWishShowcase');
    const authorEl = document.getElementById('lanternShowcaseAuthor');
    const textEl = document.getElementById('lanternShowcaseText');
    if (!el || !textEl) return;
    if (authorEl) authorEl.textContent = lanternObj?.author ? `آرزوی ${lanternObj.author}` : 'آرزوی ما';
    textEl.textContent = lanternObj?.text || '';
    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
}

function hideLanternWishBanner() {
    const el = document.getElementById('lanternWishShowcase');
    if (!el) return;
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
}

// ==================== کنترل لمسی جوی‌استیک + چرخش دوربین + لمس تابلوها ====================
function setupControls() {
    const canvas = document.getElementById('worldCanvas');
    const joyZone = document.getElementById('joystickZone');
    const joyKnob = document.getElementById('joystickKnob');

    let joyTouchId = null;
    let joyOrigin = { x: 0, y: 0 };
    const JOY_MAX = 32;

    joyZone.addEventListener('touchstart', (e) => {
        if (joyTouchId !== null) return;
        const t = e.changedTouches[0];
        joyTouchId = t.identifier;
        const rect = joyZone.getBoundingClientRect();
        joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        updateJoystick(t.clientX, t.clientY);
        e.preventDefault();
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
        if (joyTouchId === null) return;
        for (const t of e.changedTouches) {
            if (t.identifier === joyTouchId) {
                updateJoystick(t.clientX, t.clientY);
                break;
            }
        }
    }, { passive: true });

    const endJoy = (e) => {
        if (joyTouchId === null) return;
        for (const t of e.changedTouches) {
            if (t.identifier === joyTouchId) {
                joyTouchId = null;
                joyInput.x = 0;
                joyInput.y = 0;
                joyKnob.style.transform = 'translate(0px, 0px)';
                break;
            }
        }
    };
    window.addEventListener('touchend', endJoy);
    window.addEventListener('touchcancel', endJoy);

    function updateJoystick(cx, cy) {
        let dx = cx - joyOrigin.x;
        let dy = cy - joyOrigin.y;
        const dist = Math.hypot(dx, dy);
        if (dist > JOY_MAX) {
            dx = (dx / dist) * JOY_MAX;
            dy = (dy / dist) * JOY_MAX;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        joyInput.x = Math.abs(dx) < 4 ? 0 : dx / JOY_MAX;
        joyInput.y = Math.abs(dy) < 4 ? 0 : dy / JOY_MAX;
    }

    let camTouchId = null;
    let camDragMouse = false;
    let lastX = 0, lastY = 0;
    let tapStartX = 0, tapStartY = 0, tapStartTime = 0;

    canvas.addEventListener('touchstart', (e) => {
        if (camTouchId !== null) return;
        const t = e.changedTouches[0];
        camTouchId = t.identifier;
        lastX = tapStartX = t.clientX;
        lastY = tapStartY = t.clientY;
        tapStartTime = Date.now();
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
        if (camTouchId === null) return;
        for (const t of e.changedTouches) {
            if (t.identifier === camTouchId) {
                const dx = t.clientX - lastX;
                const dy = t.clientY - lastY;
                lastX = t.clientX;
                lastY = t.clientY;
                camYaw -= dx * 0.0065;
                camPitch = Math.max(-0.56, Math.min(0.66, camPitch + dy * 0.0052));
                break;
            }
        }
    }, { passive: true });

    canvas.addEventListener('touchend', (e) => {
        if (camTouchId === null) return;
        for (const t of e.changedTouches) {
            if (t.identifier === camTouchId) {
                const moved = Math.hypot(t.clientX - tapStartX, t.clientY - tapStartY);
                if (moved < 12 && Date.now() - tapStartTime < 300) {
                    handleCanvasTap(t.clientX, t.clientY);
                }
                camTouchId = null;
                break;
            }
        }
    });

    canvas.addEventListener('mousedown', (e) => {
        camDragMouse = true;
        lastX = tapStartX = e.clientX;
        lastY = tapStartY = e.clientY;
        tapStartTime = Date.now();
    });
    window.addEventListener('mousemove', (e) => {
        if (!camDragMouse) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        camYaw -= dx * 0.0055;
        camPitch = Math.max(-0.56, Math.min(0.66, camPitch + dy * 0.0048));
    });
    window.addEventListener('mouseup', (e) => {
        if (!camDragMouse) return;
        camDragMouse = false;
        const moved = Math.hypot(e.clientX - tapStartX, e.clientY - tapStartY);
        if (moved < 8 && Date.now() - tapStartTime < 280) {
            handleCanvasTap(e.clientX, e.clientY);
        }
    });
    canvas.addEventListener('wheel', (e) => {
        camDistance = Math.max(3.2, Math.min(7.8, camDistance + e.deltaY * 0.004));
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
        if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
        keyState[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
        keyState[e.code] = false;
    });

    const chatInp = document.getElementById('worldChatInput');
    if (chatInp) {
        chatInp.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') window.sendWorldSpeech();
        });
    }

    setTimeout(() => {
        document.getElementById('cameraHintChip')?.classList.add('fade-out');
    }, 6500);
}

function handleCanvasTap(clientX, clientY) {
    toggleTeasePopover(false);
    toggleRomancePopover(false);
    if (!raycaster || !camera) return;
    pointerVec.x = (clientX / window.innerWidth) * 2 - 1;
    pointerVec.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerVec, camera);

    if (doorHitMesh) {
        const doorHits = raycaster.intersectObject(doorHitMesh, false);
        if (doorHits.length > 0) {
            window.interactWithWorldDoor();
            return;
        }
    }

    const targets = wallFrames.map(f => f.artMesh);
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
        const idx = hits[0].object.userData.artworkIndex;
        const frame = wallFrames[idx];
        if (frame && frame.data) {
            openArtworkModal(idx);
        } else {
            showWorldToast('این قاب هنوز خالیه — مهدی می‌تونه از پنلش توش عکس بذاره');
        }
    }
}

// ==================== فیزیک برخورد کامل: دیوارها + تندیس + تریبون + گلدان‌ها + نیمکت + برخورد جامد بین دو شخصیت ====================
const STATIC_OBSTACLES = [
    { x: 0, z: 0, r: 2.08 },      // تندیس مرکزی
    { x: 4.5, z: 5.2, r: 0.78 },  // تریبون دفترچه خاطرات
    { x: -9.5, z: -11.4, r: 0.72 },
    { x: 9.5, z: -11.4, r: 0.72 },
    { x: -9.5, z: 11.4, r: 0.72 },
    { x: 9.5, z: 11.4, r: 0.72 }
];

function clampWorldPosition(x, z, { checkPartner = true, ignoreBench = false } = {}) {
    // ۱. مرز دیوارهای موزه و تراس
    if (z > -12.35) {
        x = Math.max(-10.1, Math.min(10.1, x));
        z = Math.min(12.1, z);
        if (Math.abs(x) > 3.3 && z < -12.1) z = -12.1;
    } else if (z <= -12.35 && z >= -13.65) {
        x = Math.max(-3.3, Math.min(3.3, x));
    } else {
        x = Math.max(-9.2, Math.min(9.2, x));
        z = Math.max(-23.6, z);
        if (Math.abs(x) > 3.3 && z > -13.85) z = -13.85;
    }

    // ۲. برخورد با اجسام ثابت سالن
    for (const obs of STATIC_OBSTACLES) {
        const dx = x - obs.x;
        const dz = z - obs.z;
        const d = Math.hypot(dx, dz);
        if (d < obs.r) {
            const ang = d > 0.0001 ? Math.atan2(dz, dx) : 0;
            x = obs.x + Math.cos(ang) * obs.r;
            z = obs.z + Math.sin(ang) * obs.r;
        }
    }

    // ۳. برخورد با نیمکت تراس (وقتی روی آن ننشسته‌ایم)
    if (!ignoreBench && Math.abs(x - 0) < 1.55 && Math.abs(z - (-21.4)) < 0.72) {
        if (z > -21.4) z = -20.68;
        else z = -22.12;
    }

    // ۴. برخورد جامد شخصیت با شخصیت (هیچ‌وقت از هم رد نشوند!)
    if (checkPartner && !coupleAnim && !lanternCeremony && !teaseAnim && !romanceAnim) {
        const minD = myState.holdingHands ? 0.68 : MIN_AVATAR_DIST;
        const dx = x - partnerState.x;
        const dz = z - partnerState.z;
        const d = Math.hypot(dx, dz);
        if (d < minD) {
            const ang = d > 0.0001 ? Math.atan2(dz, dx) : (currentUser === 'مهدی' ? Math.PI : 0);
            x = partnerState.x + Math.cos(ang) * minD;
            z = partnerState.z + Math.sin(ang) * minD;
        }
    }

    return { x, z };
}

// افکت‌های ۲بعدی ایموجی حذف شدند — تمام افکت‌ها به‌صورت اختصاصی و سه‌بعدی رندر می‌شوند

// ==================== بغل و بوس دو‌نفره کاملاً واقع‌گرایانه (با فازبندی نرم و سینک آنلاین) ====================
function getDistanceToPartner() {
    return Math.hypot(myState.x - partnerState.x, myState.z - partnerState.z);
}

function startChoreographedInteraction(type, initiator, midX, midZ, angle) {
    myState.sitting = false;
    myState.holdingHands = false;
    myState.isLeader = false;
    partnerState.sitting = false;
    partnerState.holdingHands = false;
    updateHoldHandsBtnUI();

    coupleAnim = {
        type, // 'hug' | 'close_kiss'
        initiator,
        startTime: performance.now(),
        midX,
        midZ,
        angle, // زاویه از initiator به سمت پارتنر
        myStartX: myState.x,
        myStartZ: myState.z,
        partnerStartX: partnerState.x,
        partnerStartZ: partnerState.z,
        lastHeartPulse: 0,
        bloomMesh: null
    };
}

function updateChoreographedInteraction(now) {
    if (!coupleAnim) return;
    const isHug = (coupleAnim.type === 'hug');
    const approachMs = 600;
    const holdEndMs = isHug ? 3750 : 2750;
    const totalMs = isHug ? 4350 : 3300;
    const tMs = now - coupleAnim.startTime;

    const iAmInitiator = (coupleAnim.initiator === currentUser);
    const dirX = Math.sin(coupleAnim.angle);
    const dirZ = Math.cos(coupleAnim.angle);
    const perpX = Math.cos(coupleAnim.angle);
    const perpZ = -Math.sin(coupleAnim.angle);

    // محاسبه دقیق هندسی:
    // در بغل: فاصله سینه 0.23 + انحراف جانبی 0.11 تا سرها گونه به گونه کنار هم قرار بگیرن (صفر همپوشانی سر!)
    // در بوس نزدیک: فاصله 0.355 تا با خم شدن نرم بدن، لب‌ها دقیقاً به هم برسن بدون تداخل سر!
    // فاصله‌های محاسبه‌شده برای قد واقعی ۱۸۶ و ۱۶۰ سانتی‌متر (صفر تداخل سر و دست!)
    const closeHalf = isHug ? 0.27 : 0.42;
    const sideShift = isHug ? 0.08 : 0.0;
    const releaseHalf = 0.48;

    const initCloseX = coupleAnim.midX - dirX * closeHalf - perpX * sideShift;
    const initCloseZ = coupleAnim.midZ - dirZ * closeHalf - perpZ * sideShift;
    const recCloseX = coupleAnim.midX + dirX * closeHalf + perpX * sideShift;
    const recCloseZ = coupleAnim.midZ + dirZ * closeHalf + perpZ * sideShift;

    const myCloseX = iAmInitiator ? initCloseX : recCloseX;
    const myCloseZ = iAmInitiator ? initCloseZ : recCloseZ;
    const pCloseX = iAmInitiator ? recCloseX : initCloseX;
    const pCloseZ = iAmInitiator ? recCloseZ : initCloseZ;

    const myFaceRot = iAmInitiator ? coupleAnim.angle : (coupleAnim.angle + Math.PI);
    const pFaceRot = iAmInitiator ? (coupleAnim.angle + Math.PI) : coupleAnim.angle;

    if (tMs < approachMs) {
        // فاز ۱: قدم زدن نرم به سمت هم
        const k = smoothstep(tMs / approachMs);
        myState.x = coupleAnim.myStartX + (myCloseX - coupleAnim.myStartX) * k;
        myState.z = coupleAnim.myStartZ + (myCloseZ - coupleAnim.myStartZ) * k;
        myState.rotY = lerpAngle(myState.rotY, myFaceRot, 0.22);
        myState.moving = true;
        myState.emote = null;

        if (!partnerState.online) {
            partnerState.x = partnerState.targetX = coupleAnim.partnerStartX + (pCloseX - coupleAnim.partnerStartX) * k;
            partnerState.z = partnerState.targetZ = coupleAnim.partnerStartZ + (pCloseZ - coupleAnim.partnerStartZ) * k;
            partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, pFaceRot, 0.22);
            partnerState.moving = true;
            partnerState.emote = null;
        }
    } else if (tMs < holdEndMs) {
        // فاز ۲: آغوش واقعی / بوس واقعی
        myState.x = myCloseX;
        myState.z = myCloseZ;
        myState.rotY = myFaceRot;
        myState.moving = false;
        myState.emote = coupleAnim.type;
        myState.emoteUntil = Date.now() + 250;
        myState.blushUntil = Date.now() + 1800;

        partnerState.emote = coupleAnim.type;
        partnerState.emoteUntil = Date.now() + 250;
        partnerState.blushUntil = Date.now() + 1800;
        if (!partnerState.online) {
            partnerState.x = partnerState.targetX = pCloseX;
            partnerState.z = partnerState.targetZ = pCloseZ;
            partnerState.rotY = partnerState.targetRotY = pFaceRot;
            partnerState.moving = false;
        }

        // قلب سه‌بعدی درخشان بالای سر دو آواتار
        if (!coupleAnim.bloomMesh) {
            coupleAnim.bloomMesh = create3DHeartMesh(isHug ? 0xf472b6 : 0xf43f5e, 0.01);
            coupleAnim.bloomMesh.position.set(coupleAnim.midX, 2.08, coupleAnim.midZ);
            scene.add(coupleAnim.bloomMesh);
        }
        const holdElapsed = (tMs - approachMs) / 1000;
        const s = Math.min(0.28, holdElapsed * 0.7) * (1 + Math.sin(holdElapsed * 6) * 0.09);
        coupleAnim.bloomMesh.scale.setScalar(s);
        coupleAnim.bloomMesh.rotation.y = holdElapsed * 2.2;
        coupleAnim.bloomMesh.position.y = 2.08 + Math.sin(holdElapsed * 3.5) * 0.07;

        // موج‌های سه‌بعدی قلب و ستاره طلایی (بدون ایموجی!)
        if (now - coupleAnim.lastHeartPulse > 820) {
            coupleAnim.lastHeartPulse = now;
            spawn3DCelebrationFX(
                new THREE.Vector3(coupleAnim.midX, 1.65, coupleAnim.midZ),
                isHug ? 'hug' : 'kiss',
                isHug ? 7 : 8
            );
        }
    } else if (tMs < totalMs) {
        // فاز ۳: عقب‌نشینی آرام تا فاصله راحت (تا درگیر برخورد نشوند)
        const k = smoothstep((tMs - holdEndMs) / (totalMs - holdEndMs));
        const myRelX = coupleAnim.midX + (iAmInitiator ? -1 : 1) * dirX * releaseHalf;
        const myRelZ = coupleAnim.midZ + (iAmInitiator ? -1 : 1) * dirZ * releaseHalf;
        const clampedMe = clampWorldPosition(myCloseX + (myRelX - myCloseX) * k, myCloseZ + (myRelZ - myCloseZ) * k, { checkPartner: false });
        myState.x = clampedMe.x;
        myState.z = clampedMe.z;
        myState.moving = true;
        myState.emote = null;

        if (!partnerState.online) {
            const pRelX = coupleAnim.midX + (iAmInitiator ? 1 : -1) * dirX * releaseHalf;
            const pRelZ = coupleAnim.midZ + (iAmInitiator ? 1 : -1) * dirZ * releaseHalf;
            const clampedP = clampWorldPosition(pCloseX + (pRelX - pCloseX) * k, pCloseZ + (pRelZ - pCloseZ) * k, { checkPartner: false });
            partnerState.x = partnerState.targetX = clampedP.x;
            partnerState.z = partnerState.targetZ = clampedP.z;
            partnerState.moving = true;
            partnerState.emote = null;
        }
        if (coupleAnim.bloomMesh) {
            coupleAnim.bloomMesh.scale.setScalar(Math.max(0.001, 0.28 * (1 - k)));
        }
    } else {
        // پایان انیمیشن
        if (coupleAnim.bloomMesh) {
            scene.remove(coupleAnim.bloomMesh);
            coupleAnim.bloomMesh = null;
        }
        myState.moving = false;
        myState.emote = null;
        if (!partnerState.online) {
            partnerState.moving = false;
            partnerState.emote = null;
        }
        coupleAnim = null;
        broadcastMyAvatarState(true);
    }
}

// ==================== سیستم شوخی و کتک‌کاری اختصاصی پارمیس (۵ حرکت دو‌نفره سینک‌شده) ====================
window.toggleTeasePopover = function(forceState = null) {
    if (currentUser !== 'پارمیس') return;
    const pop = document.getElementById('teasePopover');
    const btn = document.getElementById('btnTease');
    if (!pop) return;
    const next = (forceState !== null) ? Boolean(forceState) : !pop.classList.contains('active');
    pop.classList.toggle('active', next);
    pop.setAttribute('aria-hidden', next ? 'false' : 'true');
    if (btn) btn.classList.toggle('open-state', next);
};

function getTeaseReactText(moveType) {
    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    if (moveType === 'bite') return t.teaseBiteReact || DEFAULT_VW_TEXTS.teaseBiteReact;
    if (moveType === 'slap') return t.teaseSlapReact || DEFAULT_VW_TEXTS.teaseSlapReact;
    if (moveType === 'beat') return t.teaseBeatReact || DEFAULT_VW_TEXTS.teaseBeatReact;
    if (moveType === 'pinch') return t.teasePinchReact || DEFAULT_VW_TEXTS.teasePinchReact;
    if (moveType === 'knife') return t.teaseKnifeReact || DEFAULT_VW_TEXTS.teaseKnifeReact;
    return 'آیییی دردم اومد!';
}

function startTeaseAnim(moveType, midX, midZ, angle) {
    if (coupleAnim) {
        if (coupleAnim.bloomMesh) scene.remove(coupleAnim.bloomMesh);
        coupleAnim = null;
    }
    if (lanternCeremony) {
        if (lanternCeremony.lanternBuilt && !lanternCeremony.detached) {
            scene.remove(lanternCeremony.lanternBuilt.group);
        }
        hideLanternWishBanner();
        lanternCeremony = null;
    }

    myState.sitting = false;
    myState.holdingHands = false;
    myState.isLeader = false;
    partnerState.sitting = false;
    partnerState.holdingHands = false;
    partnerState.isLeader = false;
    updateHoldHandsBtnUI();

    teaseAnim = {
        moveType,
        startTime: performance.now(),
        midX,
        midZ,
        angle, // زاویه از پارمیس به سمت مهدی
        myStartX: myState.x,
        myStartZ: myState.z,
        pStartX: partnerState.x,
        pStartZ: partnerState.z,
        impactTriggered: false,
        lastBeatFxMs: 0,
        speechShown: false
    };
}

function updateTeaseAnim(now) {
    if (!teaseAnim) return;
    const ta = teaseAnim;
    const mt = ta.moveType;
    const tMs = now - ta.startTime;

    const iAmParmis = (currentUser === 'پارمیس');
    const dirX = Math.sin(ta.angle);
    const dirZ = Math.cos(ta.angle);
    const perpX = Math.cos(ta.angle);
    const perpZ = -Math.sin(ta.angle);

    const parmisRot = ta.angle;
    const mahdiRot = ta.angle + Math.PI;

    const cfgMap = {
        bite:  { approach: 550, actionEnd: 1450, reactEnd: 3250, total: 3750, halfD: 0.30, sideShift: 0.16, recoil: 0.44 },
        slap:  { approach: 520, actionEnd: 1220, reactEnd: 3450, total: 3950, halfD: 0.35, sideShift: 0.0,  recoil: 0.54 },
        beat:  { approach: 500, actionEnd: 2950, reactEnd: 3550, total: 4050, halfD: 0.32, sideShift: 0.0,  recoil: 0.38 },
        pinch: { approach: 500, actionEnd: 1320, reactEnd: 3150, total: 3600, halfD: 0.29, sideShift: 0.11, recoil: 0.40 },
        knife: { approach: 550, actionEnd: 4250, reactEnd: 4450, total: 4850, halfD: 0.49, sideShift: 0.0,  recoil: 0.58 }
    };
    const cfg = cfgMap[mt] || cfgMap.slap;

    const pBaseX = ta.midX - dirX * cfg.halfD - perpX * cfg.sideShift;
    const pBaseZ = ta.midZ - dirZ * cfg.halfD - perpZ * cfg.sideShift;
    const mBaseX = ta.midX + dirX * cfg.halfD + perpX * cfg.sideShift;
    const mBaseZ = ta.midZ + dirZ * cfg.halfD + perpZ * cfg.sideShift;

    let parmisX = pBaseX, parmisZ = pBaseZ, parmisMoving = false, parmisEmote = null, parmisProg = 0;
    let mahdiX = mBaseX, mahdiZ = mBaseZ, mahdiMoving = false, mahdiEmote = null, mahdiProg = 0;

    if (tMs < cfg.approach) {
        const k = smoothstep(tMs / cfg.approach);
        const pStartX = iAmParmis ? ta.myStartX : ta.pStartX;
        const pStartZ = iAmParmis ? ta.myStartZ : ta.pStartZ;
        const mStartX = iAmParmis ? ta.pStartX : ta.myStartX;
        const mStartZ = iAmParmis ? ta.pStartZ : ta.myStartZ;

        parmisX = pStartX + (pBaseX - pStartX) * k;
        parmisZ = pStartZ + (pBaseZ - pStartZ) * k;
        mahdiX = mStartX + (mBaseX - mStartX) * k;
        mahdiZ = mStartZ + (mBaseZ - mStartZ) * k;
        parmisMoving = true;
        mahdiMoving = true;
    } else if (tMs < cfg.total) {
        const elapsedAct = tMs - cfg.approach;
        const actDur = cfg.actionEnd - cfg.approach;
        const actK = Math.max(0, Math.min(1, elapsedAct / Math.max(1, actDur)));

        if (mt === 'bite') {
            if (tMs < cfg.actionEnd) {
                parmisEmote = 'tease_bite_att';
                parmisProg = actK;
            }
            if (tMs >= cfg.approach + 300) {
                if (!ta.impactTriggered) {
                    ta.impactTriggered = true;
                    spawn3DCelebrationFX(new THREE.Vector3(mBaseX, 1.18, mBaseZ), 'hit', 8);
                    triggerCameraShake(0.11, 200);
                    if (navigator.vibrate) navigator.vibrate([35, 25, 35]);
                    showAvatarSpeechBubble(!iAmParmis, getTeaseReactText('bite'));
                }
                const rk = smoothstep((tMs - (cfg.approach + 300)) / 420);
                mahdiX = mBaseX + dirX * cfg.recoil * rk;
                mahdiZ = mBaseZ + dirZ * cfg.recoil * rk;
                mahdiEmote = 'tease_bite_rec';
                mahdiProg = Math.min(1, (tMs - (cfg.approach + 300)) / (cfg.reactEnd - (cfg.approach + 300)));
            }
        } else if (mt === 'slap') {
            if (tMs < cfg.actionEnd) {
                parmisEmote = 'tease_slap_att';
                parmisProg = actK;
            }
            if (tMs >= cfg.approach + 440) {
                if (!ta.impactTriggered) {
                    ta.impactTriggered = true;
                    spawn3DCelebrationFX(new THREE.Vector3(mBaseX, 1.56, mBaseZ), 'hit', 12);
                    triggerCameraShake(0.16, 260);
                    if (navigator.vibrate) navigator.vibrate([50, 30, 40]);
                    showAvatarSpeechBubble(!iAmParmis, getTeaseReactText('slap'));
                }
                const rk = smoothstep((tMs - (cfg.approach + 440)) / 460);
                mahdiX = mBaseX + dirX * cfg.recoil * rk;
                mahdiZ = mBaseZ + dirZ * cfg.recoil * rk;
                mahdiEmote = 'tease_slap_rec';
                mahdiProg = Math.min(1, (tMs - (cfg.approach + 440)) / (cfg.reactEnd - (cfg.approach + 440)));
            }
        } else if (mt === 'beat') {
            if (tMs < cfg.actionEnd) {
                parmisEmote = 'tease_beat_att';
                parmisProg = actK;
                if (now - ta.lastBeatFxMs > 340) {
                    ta.lastBeatFxMs = now;
                    const fxPos = new THREE.Vector3(
                        mBaseX + (Math.random() - 0.5) * 0.24,
                        1.05 + Math.random() * 0.32,
                        mBaseZ + (Math.random() - 0.5) * 0.24
                    );
                    spawn3DCelebrationFX(fxPos, 'hit', 5);
                    triggerCameraShake(0.085, 130);
                    if (navigator.vibrate) navigator.vibrate(22);
                }
            }
            if (tMs >= cfg.approach + 160) {
                if (!ta.speechShown) {
                    ta.speechShown = true;
                    showAvatarSpeechBubble(!iAmParmis, getTeaseReactText('beat'));
                }
                const rk = smoothstep((tMs - (cfg.approach + 160)) / 1800);
                mahdiX = mBaseX + dirX * cfg.recoil * rk;
                mahdiZ = mBaseZ + dirZ * cfg.recoil * rk;
                mahdiEmote = 'tease_beat_rec';
                mahdiProg = Math.min(1, (tMs - (cfg.approach + 160)) / (cfg.reactEnd - (cfg.approach + 160)));
            }
        } else if (mt === 'pinch') {
            if (tMs < cfg.actionEnd) {
                parmisEmote = 'tease_pinch_att';
                parmisProg = actK;
            }
            if (tMs >= cfg.approach + 320) {
                if (!ta.impactTriggered) {
                    ta.impactTriggered = true;
                    spawn3DCelebrationFX(new THREE.Vector3(mBaseX, 1.05, mBaseZ), 'hit', 9);
                    triggerCameraShake(0.12, 190);
                    if (navigator.vibrate) navigator.vibrate([35, 20, 40]);
                    showAvatarSpeechBubble(!iAmParmis, getTeaseReactText('pinch'));
                }
                const rk = smoothstep((tMs - (cfg.approach + 320)) / 520);
                mahdiX = mBaseX + dirX * cfg.recoil * rk;
                mahdiZ = mBaseZ + dirZ * cfg.recoil * rk;
                mahdiEmote = 'tease_pinch_rec';
                mahdiProg = Math.min(1, (tMs - (cfg.approach + 320)) / (cfg.reactEnd - (cfg.approach + 320)));
            }
        } else if (mt === 'knife') {
            if (tMs < cfg.actionEnd) {
                parmisEmote = 'tease_knife_att';
                parmisProg = actK;
            }
            if (tMs >= cfg.approach + 180) {
                if (!ta.speechShown) {
                    ta.speechShown = true;
                    if (navigator.vibrate) navigator.vibrate([25, 45, 25]);
                    showAvatarSpeechBubble(!iAmParmis, getTeaseReactText('knife'));
                }
                const rk = smoothstep((tMs - (cfg.approach + 180)) / 1200);
                mahdiX = mBaseX + dirX * cfg.recoil * rk;
                mahdiZ = mBaseZ + dirZ * cfg.recoil * rk;
                mahdiEmote = 'tease_knife_rec';
                mahdiProg = Math.min(1, (tMs - (cfg.approach + 180)) / (cfg.reactEnd - (cfg.approach + 180)));
            }
        }
    } else {
        myState.emote = null;
        myState.moving = false;
        myState.teaseProg = 0;
        partnerState.emote = null;
        partnerState.moving = false;
        partnerState.teaseProg = 0;
        teaseAnim = null;
        broadcastMyAvatarState(true);
        return;
    }

    const clampedP = clampWorldPosition(parmisX, parmisZ, { checkPartner: false });
    const clampedM = clampWorldPosition(mahdiX, mahdiZ, { checkPartner: false });

    if (iAmParmis) {
        myState.x = clampedP.x;
        myState.z = clampedP.z;
        myState.rotY = lerpAngle(myState.rotY, parmisRot, 0.28);
        myState.moving = parmisMoving;
        myState.emote = parmisEmote;
        myState.emoteUntil = parmisEmote ? (Date.now() + 260) : 0;
        myState.teaseProg = parmisProg;

        partnerState.x = partnerState.targetX = clampedM.x;
        partnerState.z = partnerState.targetZ = clampedM.z;
        partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, mahdiRot, 0.28);
        partnerState.moving = mahdiMoving;
        partnerState.emote = mahdiEmote;
        partnerState.emoteUntil = mahdiEmote ? (Date.now() + 260) : 0;
        partnerState.teaseProg = mahdiProg;
    } else {
        myState.x = clampedM.x;
        myState.z = clampedM.z;
        myState.rotY = lerpAngle(myState.rotY, mahdiRot, 0.28);
        myState.moving = mahdiMoving;
        myState.emote = mahdiEmote;
        myState.emoteUntil = mahdiEmote ? (Date.now() + 260) : 0;
        myState.teaseProg = mahdiProg;

        partnerState.x = partnerState.targetX = clampedP.x;
        partnerState.z = partnerState.targetZ = clampedP.z;
        partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, parmisRot, 0.28);
        partnerState.moving = parmisMoving;
        partnerState.emote = parmisEmote;
        partnerState.emoteUntil = parmisEmote ? (Date.now() + 260) : 0;
        partnerState.teaseProg = parmisProg;
    }
}

window.triggerParmisTease = function(moveType) {
    if (currentUser !== 'پارمیس') return;
    toggleTeasePopover(false);
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;

    const dist = getDistanceToPartner();
    if (dist > 4.6) {
        showWorldToast('یه کم نزدیک‌تر به مهدی برو تا بهش برسی!');
        return;
    }

    const midX = (myState.x + partnerState.x) / 2;
    const midZ = (myState.z + partnerState.z) / 2;
    const angle = Math.atan2(partnerState.x - myState.x, partnerState.z - myState.z);

    startTeaseAnim(moveType, midX, midZ, angle);
    broadcastEvent('tease_trigger', { moveType, midX, midZ, angle, from: currentUser });
    broadcastMyAvatarState(true);
};

// ==================== تعامل با درِ دنیای جدید ====================
window.interactWithWorldDoor = function() {
    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    const msg = t.doorLockedToast || DEFAULT_VW_TEXTS.doorLockedToast;
    showWorldToast(msg);
    spawn3DCelebrationFX(new THREE.Vector3(0, 1.85, WALL_DOOR_Z - 0.35), 'hands', 9);
    if (navigator.vibrate) navigator.vibrate([18, 25, 18]);
};

// ==================== سیستم دلبری اختصاصی مهدی (۶ حرکت دو‌نفره سینک‌شده + دورت بگردم پیوسته) ====================
window.toggleRomancePopover = function(forceState = null) {
    if (currentUser !== 'مهدی') return;
    const pop = document.getElementById('romancePopover');
    const btn = document.getElementById('btnRomance');
    if (!pop) return;
    const next = (forceState !== null) ? Boolean(forceState) : !pop.classList.contains('active');
    pop.classList.toggle('active', next);
    pop.setAttribute('aria-hidden', next ? 'false' : 'true');
    if (btn) btn.classList.toggle('open-state', next);
};

function updateOrbitStopBannerUI() {
    const banner = document.getElementById('orbitStopBanner');
    const lbl = document.getElementById('orbitStopBtnLabel');
    if (!banner) return;
    const isOrbit = Boolean(romanceAnim && romanceAnim.moveType === 'orbit_around' && !romanceAnim.stopping);
    banner.classList.toggle('active', isOrbit);
    banner.setAttribute('aria-hidden', isOrbit ? 'false' : 'true');
    if (lbl) {
        const t = vwConfig.texts || DEFAULT_VW_TEXTS;
        lbl.textContent = (currentUser === 'پارمیس')
            ? (t.orbitStopBtnText || DEFAULT_VW_TEXTS.orbitStopBtnText)
            : 'توقف «دورت بگردم»';
    }
}

function getRomanceReactText(moveType) {
    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    if (moveType === 'kneel_kiss') return t.romKneelReact || DEFAULT_VW_TEXTS.romKneelReact;
    if (moveType === 'orbit_around') return t.romOrbitReact || DEFAULT_VW_TEXTS.romOrbitReact;
    if (moveType === 'give_rose') return t.romRoseReact || DEFAULT_VW_TEXTS.romRoseReact;
    if (moveType === 'forehead_kiss') return t.romForeheadReact || DEFAULT_VW_TEXTS.romForeheadReact;
    if (moveType === 'head_pat') return t.romPatReact || DEFAULT_VW_TEXTS.romPatReact;
    if (moveType === 'spin_hug') return t.romSpinReact || DEFAULT_VW_TEXTS.romSpinReact;
    return 'وای چقدر قشنگ بود!';
}

function startRomanceAnim(moveType, midX, midZ, angle, centerX = midX, centerZ = midZ) {
    if (coupleAnim) {
        if (coupleAnim.bloomMesh) scene.remove(coupleAnim.bloomMesh);
        coupleAnim = null;
    }
    if (teaseAnim) {
        teaseAnim = null;
    }
    if (lanternCeremony) {
        if (lanternCeremony.lanternBuilt && !lanternCeremony.detached) {
            scene.remove(lanternCeremony.lanternBuilt.group);
        }
        hideLanternWishBanner();
        lanternCeremony = null;
    }

    myState.sitting = false;
    myState.holdingHands = false;
    myState.isLeader = false;
    partnerState.sitting = false;
    partnerState.holdingHands = false;
    partnerState.isLeader = false;
    updateHoldHandsBtnUI();

    romanceAnim = {
        moveType,
        startTime: performance.now(),
        midX,
        midZ,
        angle, // زاویه از مهدی به سمت پارمیس
        centerX,
        centerZ,
        myStartX: myState.x,
        myStartZ: myState.z,
        pStartX: partnerState.x,
        pStartZ: partnerState.z,
        fxTriggered: false,
        speechShown: false,
        lastTrailMs: 0,
        stopping: false,
        stopTime: 0
    };
    updateOrbitStopBannerUI();
}

window.stopOrbitRomanceAction = function() {
    if (!romanceAnim || romanceAnim.moveType !== 'orbit_around' || romanceAnim.stopping) return;
    romanceAnim.stopping = true;
    romanceAnim.stopTime = performance.now();
    updateOrbitStopBannerUI();
    broadcastEvent('romance_stop', { from: currentUser });
    const iAmMahdi = (currentUser === 'مهدی');
    showAvatarSpeechBubble(!iAmMahdi, getRomanceReactText('orbit_around'));
    spawn3DCelebrationFX(new THREE.Vector3(romanceAnim.centerX, 1.55, romanceAnim.centerZ), 'hug', 12);
    if (navigator.vibrate) navigator.vibrate([22, 30, 22]);
};

function updateRomanceAnim(now) {
    if (!romanceAnim) return;
    const ra = romanceAnim;
    const mt = ra.moveType;
    const tMs = now - ra.startTime;

    const iAmMahdi = (currentUser === 'مهدی');
    const dirX = Math.sin(ra.angle);
    const dirZ = Math.cos(ra.angle);

    const mahdiBaseRot = ra.angle;
    const parmisBaseRot = ra.angle + Math.PI;

    let mahdiX = ra.midX, mahdiZ = ra.midZ, mahdiRot = mahdiBaseRot, mahdiMoving = false, mahdiEmote = null, mahdiProg = 0, mahdiLift = 0;
    let parmisX = ra.midX, parmisZ = ra.midZ, parmisRot = parmisBaseRot, parmisMoving = false, parmisEmote = null, parmisProg = 0, parmisLift = 0;

    if (mt === 'orbit_around') {
        // حالت ویژه «دورت بگردم» پیوسته تا وقتی پارمیس دکمه توقف رو بزنه!
        const approachMs = 520;
        const orbitRadius = 1.20;
        const cPos = clampWorldPosition(ra.centerX, ra.centerZ, { checkPartner: false });
        parmisX = cPos.x;
        parmisZ = cPos.z;

        const mStartX = iAmMahdi ? ra.myStartX : ra.pStartX;
        const mStartZ = iAmMahdi ? ra.myStartZ : ra.pStartZ;
        const startAng = Math.atan2(mStartX - parmisX, mStartZ - parmisZ);

        if (ra.stopping) {
            const stopElapsed = now - ra.stopTime;
            if (stopElapsed >= 750) {
                finishRomanceAnim();
                return;
            }
            const curAng = startAng + Math.max(0, (ra.stopTime - ra.startTime - approachMs) / 1000) * 2.15;
            const mOrb = clampWorldPosition(parmisX + Math.sin(curAng) * orbitRadius, parmisZ + Math.cos(curAng) * orbitRadius, { checkPartner: false });
            mahdiX = mOrb.x;
            mahdiZ = mOrb.z;
            mahdiRot = Math.atan2(parmisX - mahdiX, parmisZ - mahdiZ);
            parmisRot = Math.atan2(mahdiX - parmisX, mahdiZ - parmisZ);
            mahdiEmote = 'wave';
            parmisEmote = 'rom_orbit_rec';
        } else if (tMs < approachMs) {
            const k = smoothstep(tMs / approachMs);
            const entryX = parmisX + Math.sin(startAng) * orbitRadius;
            const entryZ = parmisZ + Math.cos(startAng) * orbitRadius;
            const clampedEntry = clampWorldPosition(entryX, entryZ, { checkPartner: false });
            mahdiX = mStartX + (clampedEntry.x - mStartX) * k;
            mahdiZ = mStartZ + (clampedEntry.z - mStartZ) * k;
            mahdiRot = Math.atan2(parmisX - mahdiX, parmisZ - mahdiZ);
            parmisRot = Math.atan2(mahdiX - parmisX, mahdiZ - parmisZ);
            mahdiMoving = true;
        } else {
            if (!ra.speechShown) {
                ra.speechShown = true;
                const t = vwConfig.texts || DEFAULT_VW_TEXTS;
                showAvatarSpeechBubble(iAmMahdi, t.romOrbitMahdiText || DEFAULT_VW_TEXTS.romOrbitMahdiText);
            }
            const orbSec = (tMs - approachMs) / 1000;
            const curAng = startAng + orbSec * 2.15;
            const rawMX = parmisX + Math.sin(curAng) * orbitRadius;
            const rawMZ = parmisZ + Math.cos(curAng) * orbitRadius;
            const clampedM = clampWorldPosition(rawMX, rawMZ, { checkPartner: false });
            mahdiX = clampedM.x;
            mahdiZ = clampedM.z;
            // زاویه حرکت مماسی + نیم‌نگاه عاشقانه به پارمیس
            const tangentRot = curAng + Math.PI / 2;
            mahdiRot = tangentRot;
            parmisRot = Math.atan2(mahdiX - parmisX, mahdiZ - parmisZ);
            mahdiMoving = true;
            mahdiEmote = 'rom_orbit_att';
            parmisEmote = 'rom_orbit_rec';

            // ردپای نورانی قلب و ستاره سه‌بعدی پشت پای مهدی!
            if (now - ra.lastTrailMs > 290) {
                ra.lastTrailMs = now;
                spawn3DCelebrationFX(new THREE.Vector3(mahdiX, 0.72, mahdiZ), 'kiss', 3);
            }
        }
    } else if (mt === 'spin_hug') {
        // بغل و بلند کردن واقعی پارمیس تو هوا + چرخش ۳۶۰ درجه و گذاشتن نرم روی زمین!
        const approachMs = 520;
        const liftSpinEndMs = 3150;
        const setDownEndMs = 3850;
        const totalMs = 4150;

        if (tMs >= totalMs) {
            finishRomanceAnim();
            return;
        }

        const mStartX = iAmMahdi ? ra.myStartX : ra.pStartX;
        const mStartZ = iAmMahdi ? ra.myStartZ : ra.pStartZ;
        const pStartX = iAmMahdi ? ra.pStartX : ra.myStartX;
        const pStartZ = iAmMahdi ? ra.pStartZ : ra.myStartZ;

        const holdGap = 0.48;
        const mMeetX = ra.midX - dirX * 0.24;
        const mMeetZ = ra.midZ - dirZ * 0.24;
        const pMeetX = mMeetX + dirX * holdGap;
        const pMeetZ = mMeetZ + dirZ * holdGap;

        if (tMs < approachMs) {
            const k = smoothstep(tMs / approachMs);
            mahdiX = mStartX + (mMeetX - mStartX) * k;
            mahdiZ = mStartZ + (mMeetZ - mStartZ) * k;
            parmisX = pStartX + (pMeetX - pStartX) * k;
            parmisZ = pStartZ + (pMeetZ - pStartZ) * k;
            mahdiMoving = true;
            parmisMoving = true;
        } else if (tMs < liftSpinEndMs) {
            const sk = (tMs - approachMs) / (liftSpinEndMs - approachMs);
            const liftEase = sk < 0.18 ? smoothstep(sk / 0.18) : (sk > 0.85 ? 1 - smoothstep((sk - 0.85) / 0.15) * 0.15 : 1.0);
            const spinAngle = ra.angle + smoothstep(sk) * Math.PI * 2.0;

            mahdiX = mMeetX;
            mahdiZ = mMeetZ;
            mahdiRot = spinAngle;
            parmisX = mMeetX + Math.sin(spinAngle) * holdGap;
            parmisZ = mMeetZ + Math.cos(spinAngle) * holdGap;
            parmisRot = spinAngle + Math.PI;
            parmisLift = 0.34 * liftEase;
            mahdiEmote = 'rom_spin_att';
            parmisEmote = 'rom_spin_rec';
            mahdiProg = sk;
            parmisProg = sk;

            if (!ra.speechShown && sk > 0.15) {
                ra.speechShown = true;
                showAvatarSpeechBubble(!iAmMahdi, getRomanceReactText('spin_hug'));
                if (navigator.vibrate) navigator.vibrate([25, 35, 30]);
            }
            if (now - ra.lastTrailMs > 260) {
                ra.lastTrailMs = now;
                spawn3DCelebrationFX(new THREE.Vector3(parmisX, 1.35 + parmisLift, parmisZ), 'hug', 5);
            }
        } else {
            const dk = smoothstep((tMs - liftSpinEndMs) / (setDownEndMs - liftSpinEndMs));
            const finalAng = ra.angle + Math.PI * 2.0;
            const sep = holdGap + 0.44 * dk;
            mahdiX = mMeetX - Math.sin(finalAng) * 0.15 * dk;
            mahdiZ = mMeetZ - Math.cos(finalAng) * 0.15 * dk;
            mahdiRot = finalAng;
            parmisX = mMeetX + Math.sin(finalAng) * sep;
            parmisZ = mMeetZ + Math.cos(finalAng) * sep;
            parmisRot = finalAng + Math.PI;
            parmisLift = 0.34 * 0.85 * (1 - dk);
            mahdiEmote = dk < 0.7 ? 'rom_spin_att' : null;
            parmisEmote = dk < 0.7 ? 'rom_spin_rec' : null;
        }
    } else {
        // ۴ حرکت کلاسیک دلبری با فاصله‌های هندسی دقیق (صفر تداخل سر و بدن!)
        const cfgMap = {
            kneel_kiss:    { approach: 540, holdEnd: 3850, total: 4300, halfD: 0.45, sideShift: 0.0,  fxTheme: 'kiss',  fxY: 0.98 },
            give_rose:     { approach: 520, holdEnd: 3750, total: 4200, halfD: 0.50, sideShift: 0.0,  fxTheme: 'kiss',  fxY: 1.34 },
            forehead_kiss: { approach: 560, holdEnd: 3550, total: 4050, halfD: 0.36, sideShift: 0.0,  fxTheme: 'hug',   fxY: 1.52 },
            head_pat:      { approach: 520, holdEnd: 3600, total: 4050, halfD: 0.26, sideShift: 0.26, fxTheme: 'hands', fxY: 1.66 }
        };
        const cfg = cfgMap[mt] || cfgMap.head_pat;

        if (tMs >= cfg.total) {
            finishRomanceAnim();
            return;
        }

        const perpX = Math.cos(ra.angle);
        const perpZ = -Math.sin(ra.angle);

        const mStartX = iAmMahdi ? ra.myStartX : ra.pStartX;
        const mStartZ = iAmMahdi ? ra.myStartZ : ra.pStartZ;
        const pStartX = iAmMahdi ? ra.pStartX : ra.myStartX;
        const pStartZ = iAmMahdi ? ra.pStartZ : ra.myStartZ;

        const mTargetX = ra.midX - dirX * cfg.halfD - perpX * cfg.sideShift;
        const mTargetZ = ra.midZ - dirZ * cfg.halfD - perpZ * cfg.sideShift;
        const pTargetX = ra.midX + dirX * cfg.halfD + perpX * cfg.sideShift;
        const pTargetZ = ra.midZ + dirZ * cfg.halfD + perpZ * cfg.sideShift;

        if (tMs < cfg.approach) {
            const k = smoothstep(tMs / cfg.approach);
            mahdiX = mStartX + (mTargetX - mStartX) * k;
            mahdiZ = mStartZ + (mTargetZ - mStartZ) * k;
            parmisX = pStartX + (pTargetX - pStartX) * k;
            parmisZ = pStartZ + (pTargetZ - pStartZ) * k;
            mahdiMoving = true;
            parmisMoving = true;
        } else if (tMs < cfg.holdEnd) {
            const hk = Math.max(0, Math.min(1, (tMs - cfg.approach) / (cfg.holdEnd - cfg.approach)));
            mahdiX = mTargetX;
            mahdiZ = mTargetZ;
            parmisX = pTargetX;
            parmisZ = pTargetZ;

            const emotePrefix = {
                kneel_kiss: 'rom_kneel',
                give_rose: 'rom_rose',
                forehead_kiss: 'rom_forehead',
                head_pat: 'rom_pat'
            }[mt];
            mahdiEmote = `${emotePrefix}_att`;
            parmisEmote = `${emotePrefix}_rec`;
            mahdiProg = hk;
            parmisProg = hk;

            if (!ra.fxTriggered && hk > 0.14) {
                ra.fxTriggered = true;
                spawn3DCelebrationFX(new THREE.Vector3(ra.midX, cfg.fxY, ra.midZ), cfg.fxTheme, 12);
                if (navigator.vibrate) navigator.vibrate([22, 30, 22]);
            }
            if (!ra.speechShown && hk > 0.22) {
                ra.speechShown = true;
                showAvatarSpeechBubble(!iAmMahdi, getRomanceReactText(mt));
            }
        } else {
            const rk = smoothstep((tMs - cfg.holdEnd) / (cfg.total - cfg.holdEnd));
            const sep = cfg.halfD + 0.14 * rk;
            mahdiX = ra.midX - dirX * sep;
            mahdiZ = ra.midZ - dirZ * sep;
            parmisX = ra.midX + dirX * sep;
            parmisZ = ra.midZ + dirZ * sep;
        }
    }

    const clampedM = clampWorldPosition(mahdiX, mahdiZ, { checkPartner: false });
    const clampedP = clampWorldPosition(parmisX, parmisZ, { checkPartner: false });

    if (iAmMahdi) {
        myState.x = clampedM.x;
        myState.z = clampedM.z;
        myState.rotY = lerpAngle(myState.rotY, mahdiRot, 0.28);
        myState.moving = mahdiMoving;
        myState.emote = mahdiEmote;
        myState.emoteUntil = mahdiEmote ? (Date.now() + 280) : 0;
        myState.romanceProg = mahdiProg;
        myState.liftY = mahdiLift;
        myState.blushUntil = Date.now() + 1200;

        partnerState.x = partnerState.targetX = clampedP.x;
        partnerState.z = partnerState.targetZ = clampedP.z;
        partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, parmisRot, 0.28);
        partnerState.moving = parmisMoving;
        partnerState.emote = parmisEmote;
        partnerState.emoteUntil = parmisEmote ? (Date.now() + 280) : 0;
        partnerState.romanceProg = parmisProg;
        partnerState.liftY = parmisLift;
        partnerState.blushUntil = Date.now() + 1800;
    } else {
        myState.x = clampedP.x;
        myState.z = clampedP.z;
        myState.rotY = lerpAngle(myState.rotY, parmisRot, 0.28);
        myState.moving = parmisMoving;
        myState.emote = parmisEmote;
        myState.emoteUntil = parmisEmote ? (Date.now() + 280) : 0;
        myState.romanceProg = parmisProg;
        myState.liftY = parmisLift;
        myState.blushUntil = Date.now() + 1800;

        partnerState.x = partnerState.targetX = clampedM.x;
        partnerState.z = partnerState.targetZ = clampedM.z;
        partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, mahdiRot, 0.28);
        partnerState.moving = mahdiMoving;
        partnerState.emote = mahdiEmote;
        partnerState.emoteUntil = mahdiEmote ? (Date.now() + 280) : 0;
        partnerState.romanceProg = mahdiProg;
        partnerState.liftY = mahdiLift;
        partnerState.blushUntil = Date.now() + 1200;
    }
}

function finishRomanceAnim() {
    myState.emote = null;
    myState.moving = false;
    myState.romanceProg = 0;
    myState.liftY = 0;
    partnerState.emote = null;
    partnerState.moving = false;
    partnerState.romanceProg = 0;
    partnerState.liftY = 0;
    romanceAnim = null;
    updateOrbitStopBannerUI();
    broadcastMyAvatarState(true);
}

window.triggerMahdiRomance = function(moveType) {
    if (currentUser !== 'مهدی') return;
    toggleRomancePopover(false);
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;

    const dist = getDistanceToPartner();
    if (dist > 4.8) {
        showWorldToast('یه کم نزدیک‌تر به پارمیس برو!');
        return;
    }

    const midX = (myState.x + partnerState.x) / 2;
    const midZ = (myState.z + partnerState.z) / 2;
    const centerX = partnerState.x;
    const centerZ = partnerState.z;
    const angle = Math.atan2(partnerState.x - myState.x, partnerState.z - myState.z);

    startRomanceAnim(moveType, midX, midZ, angle, centerX, centerZ);
    broadcastEvent('romance_trigger', { moveType, midX, midZ, angle, centerX, centerZ, from: currentUser });
    broadcastMyAvatarState(true);
};

window.triggerHugAction = function() {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    let dist = getDistanceToPartner();
    if (dist > 4.2) {
        // اگر خیلی دوریم اول به نزدیکی پارتنر میاریم تا راه رفتن نرمش قشنگ باشه
        const ang = Math.atan2(myState.z - partnerState.z, myState.x - partnerState.x);
        const nearPos = clampWorldPosition(partnerState.x + Math.cos(ang) * 1.4, partnerState.z + Math.sin(ang) * 1.4, { checkPartner: false });
        myState.x = nearPos.x;
        myState.z = nearPos.z;
    }

    const dx = partnerState.x - myState.x;
    const dz = partnerState.z - myState.z;
    const angleToPartner = Math.atan2(dx, dz);
    const mid = clampWorldPosition((myState.x + partnerState.x) / 2, (myState.z + partnerState.z) / 2, { checkPartner: false });

    startChoreographedInteraction('hug', currentUser, mid.x, mid.z, angleToPartner);
    broadcastEvent('hug_trigger', { from: currentUser, midX: mid.x, midZ: mid.z, angle: angleToPartner });

    showWorldToast(vwConfig.texts?.hugToast || DEFAULT_VW_TEXTS.hugToast);
    if (navigator.vibrate) navigator.vibrate([30, 40, 35]);
};

window.triggerKissAction = function() {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    const dist = getDistanceToPartner();

    if (dist <= 3.8) {
        // بوس واقعی از نزدیک!
        const dx = partnerState.x - myState.x;
        const dz = partnerState.z - myState.z;
        const angleToPartner = Math.atan2(dx, dz);
        const mid = clampWorldPosition((myState.x + partnerState.x) / 2, (myState.z + partnerState.z) / 2, { checkPartner: false });

        startChoreographedInteraction('close_kiss', currentUser, mid.x, mid.z, angleToPartner);
        broadcastEvent('kiss_trigger', { from: currentUser, mode: 'close', midX: mid.x, midZ: mid.z, angle: angleToPartner });
        showWorldToast(vwConfig.texts?.kissToast || DEFAULT_VW_TEXTS.kissToast);
        if (navigator.vibrate) navigator.vibrate([25, 35, 25]);
    } else {
        // بوس پروازی با قلب سه‌بعدی که تا پیش پارتنر پرواز می‌کنه!
        myState.sitting = false;
        const angleToPartner = Math.atan2(partnerState.x - myState.x, partnerState.z - myState.z);
        myState.rotY = angleToPartner;
        myState.emote = 'blown_kiss';
        myState.emoteUntil = Date.now() + 2100;
        myState.blushUntil = Date.now() + 2400;

        const fromP = new THREE.Vector3(myState.x, 1.42 * getAvatarHeightScale(currentUser), myState.z);
        const toP = new THREE.Vector3(partnerState.x, 1.48 * getAvatarHeightScale(partnerName), partnerState.z);
        spawnFlying3DKissHeart(fromP, toP, () => {
            partnerState.blushUntil = Date.now() + 2600;
            spawn3DCelebrationFX(toP, 'kiss', 10);
        });

        broadcastEvent('kiss_trigger', { from: currentUser, mode: 'blown' });
        showWorldToast(vwConfig.texts?.blownKissToast || DEFAULT_VW_TEXTS.blownKissToast);
        if (navigator.vibrate) navigator.vibrate(22);
        broadcastMyAvatarState(true);
    }
};

function computeHandPartnerPos(leaderX, leaderZ, leaderRotY, leaderRole) {
    const sideSign = (leaderRole === 'مهدی') ? 1 : -1;
    const sideX = Math.cos(leaderRotY) * HAND_HOLD_DIST * sideSign;
    const sideZ = -Math.sin(leaderRotY) * HAND_HOLD_DIST * sideSign;
    return clampWorldPosition(leaderX + sideX, leaderZ + sideZ, { checkPartner: false });
}

window.toggleHoldHandsAction = function() {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    if (myState.holdingHands) {
        myState.holdingHands = false;
        myState.isLeader = false;
        partnerState.holdingHands = false;
        partnerState.isLeader = false;
        updateHoldHandsBtnUI();
        broadcastEvent('hold_hands_sync', { active: false, leader: null, seq: Date.now() });
        broadcastMyAvatarState(true);
        showWorldToast('دست‌ها رها شد');
        return;
    }

    if (getDistanceToPartner() > 4.2) {
        showWorldToast(`اول یه کم نزدیک‌تر به ${partnerName} برو تا دست همو بگیرید`);
        return;
    }

    const seq = Date.now();
    myState.sitting = false;
    myState.holdingHands = true;
    myState.isLeader = true;
    myState.handLeaderSeq = seq;
    partnerState.sitting = false;
    partnerState.holdingHands = true;
    partnerState.isLeader = false;
    partnerState.handLeaderSeq = seq;

    // قرار گرفتن دقیق شونه‌به‌شونه (فاصله 0.68 متر -> دو دست دقیقاً در هم!)
    const pSide = computeHandPartnerPos(myState.x, myState.z, myState.rotY, currentUser);
    partnerState.targetX = pSide.x;
    partnerState.targetZ = pSide.z;
    partnerState.targetRotY = myState.rotY;

    updateHoldHandsBtnUI();
    broadcastEvent('hold_hands_sync', {
        active: true,
        leader: currentUser,
        seq,
        x: myState.x,
        z: myState.z,
        rotY: myState.rotY
    });
    broadcastMyAvatarState(true);
    spawn3DCelebrationFX(new THREE.Vector3((myState.x + pSide.x) / 2, 1.12, (myState.z + pSide.z) / 2), 'hands', 10);
    showWorldToast('دست همو گرفتید — هر کدوم راه برید با هم قدم می‌زنید');
    if (navigator.vibrate) navigator.vibrate(25);
};

function updateHoldHandsBtnUI() {
    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    const btn = document.getElementById('btnHoldHands');
    const lbl = document.getElementById('holdHandsBtnLabel');
    if (btn) btn.classList.toggle('active-state', myState.holdingHands);
    if (lbl) lbl.textContent = myState.holdingHands ? (t.btnReleaseHands || 'رها کردن') : (t.btnHoldHands || 'دست‌دردست');
}

window.triggerEmoteAction = function(type) {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    if (type === 'kiss') {
        window.triggerKissAction();
        return;
    }
    myState.sitting = false;
    myState.emote = type;
    myState.emoteUntil = Date.now() + (type === 'dance' ? 3600 : 2200);
    if (type === 'dance') {
        spawn3DCelebrationFX(new THREE.Vector3(myState.x, 1.6, myState.z), 'dance', 9);
    }
    if (navigator.vibrate) navigator.vibrate(18);
    broadcastMyAvatarState(true);
};

window.toggleSitOnBench = function() {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    if (myState.sitting) {
        myState.sitting = false;
        myState.z = -20.1;
        showWorldToast('از روی نیمکت بلند شدی');
        broadcastMyAvatarState(true);
        return;
    }
    myState.holdingHands = false;
    myState.isLeader = false;
    updateHoldHandsBtnUI();
    myState.sitting = true;
    myState.emote = null;
    myState.x = (currentUser === 'مهدی') ? -0.54 : 0.54;
    myState.z = (currentUser === 'مهدی') ? -21.56 : -21.59;
    myState.rotY = Math.PI;
    camYaw = 0;
    showWorldToast('نشستید زیر ماه و ستاره‌ها 🌙✨');
    if (navigator.vibrate) navigator.vibrate(20);
    broadcastMyAvatarState(true);
};

window.toggleMuseumTerraceTeleport = function() {
    if (coupleAnim || lanternCeremony || teaseAnim || romanceAnim) return;
    myState.sitting = false;
    const onTerrace = myState.z < -13;
    if (onTerrace) {
        myState.x = currentUser === 'مهدی' ? -1.4 : 1.4;
        myState.z = 5.5;
        myState.rotY = Math.PI;
        camYaw = 0;
        showWorldToast(`وارد ${vwConfig.texts?.museumBtn || 'سالن موزه'} شدی 🏛️`);
    } else {
        myState.x = currentUser === 'مهدی' ? -0.8 : 0.8;
        myState.z = -18.2;
        myState.rotY = Math.PI;
        camYaw = 0;
        showWorldToast(`به ${vwConfig.texts?.terraceBtn || 'تراس ماه'} خوش اومدی 🌙`);
    }
    broadcastMyAvatarState(true);
};

window.resetCameraView = function() {
    camYaw = 0;
    camPitch = 0.25;
    camDistance = 5.2;
};

// ==================== حباب چت ====================
function showAvatarSpeechBubble(isMine, text) {
    const el = document.getElementById(isMine ? 'mySpeechBubble' : 'partnerSpeechBubble');
    if (!el) return;
    el.textContent = text;
    el.style.display = 'block';
    if (isMine) {
        clearTimeout(mySpeechTimer);
        mySpeechTimer = setTimeout(() => { el.style.display = 'none'; }, 6000);
    } else {
        clearTimeout(partnerSpeechTimer);
        partnerSpeechTimer = setTimeout(() => { el.style.display = 'none'; }, 6000);
    }
}

window.sendWorldSpeech = function() {
    const inp = document.getElementById('worldChatInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    inp.blur();
    showAvatarSpeechBubble(true, text);
    broadcastEvent('speech', { user: currentUser, text });
};

// ==================== مدال تابلوها، اتاق پرو، فانوس و خاطرات ====================
window.openArtworkModal = function(frameIdx) {
    const gallery = Array.isArray(vwConfig.gallery) ? vwConfig.gallery : [];
    if (gallery.length === 0) return;
    activeArtworkIndex = Math.max(0, Math.min(gallery.length - 1, frameIdx));
    renderArtworkModal();
    document.getElementById('artworkModal')?.classList.add('active');
};

function renderArtworkModal() {
    const gallery = Array.isArray(vwConfig.gallery) ? vwConfig.gallery : [];
    const item = gallery[activeArtworkIndex];
    if (!item) return;
    document.getElementById('artworkModalImg').src = item.url || '';
    document.getElementById('artworkModalTitle').textContent = item.title || `تابلوی ${activeArtworkIndex + 1}`;
    document.getElementById('artworkModalDate').textContent = item.date || '';
    document.getElementById('artworkModalCaption').textContent = item.caption || 'ثبت‌شده در گالری دنیای مجازی ما ✨';
    document.getElementById('artworkModalCounter').textContent = `${activeArtworkIndex + 1} / ${gallery.length}`;
}

window.navigateArtworkModal = function(dir) {
    const gallery = Array.isArray(vwConfig.gallery) ? vwConfig.gallery : [];
    if (gallery.length <= 1) return;
    activeArtworkIndex = (activeArtworkIndex + dir + gallery.length) % gallery.length;
    renderArtworkModal();
};

window.closeArtworkModal = function() {
    document.getElementById('artworkModal')?.classList.remove('active');
};


window.openLanternModal = function() {
    renderLanternHistoryUI();
    document.getElementById('lanternModal')?.classList.add('active');
};

window.closeLanternModal = function() {
    document.getElementById('lanternModal')?.classList.remove('active');
};

function renderLanternHistoryUI() {
    const listEl = document.getElementById('lanternHistoryList');
    if (!listEl) return;
    const list = Array.isArray(vwConfig.lanterns) ? [...vwConfig.lanterns].reverse() : [];
    if (list.length === 0) {
        listEl.innerHTML = `<div style="font-size:11.5px; color:#9e92a8; text-align:center; padding:8px;">هنوز فانوسی رها نشده — اولین آرزو رو تو بفرست ✨</div>`;
        return;
    }
    listEl.innerHTML = list.map(l => `
        <div class="lantern-hist-item">
            <strong>${escapeHtml(l.author || '')}:</strong>
            <span>${escapeHtml(l.text || '')}</span>
        </div>
    `).join('');
}

// ==================== مراسم دودستی و دونفره رها کردن فانوس آرزو روی تراس ====================
function startLanternCeremony(lanternObj, initiator) {
    if (coupleAnim) {
        if (coupleAnim.bloomMesh) scene.remove(coupleAnim.bloomMesh);
        coupleAnim = null;
    }
    if (lanternCeremony) {
        if (lanternCeremony.lanternBuilt && !lanternCeremony.detached) {
            scene.remove(lanternCeremony.lanternBuilt.group);
        }
        lanternCeremony = null;
    }

    myState.sitting = false;
    myState.holdingHands = false;
    myState.isLeader = false;
    partnerState.sitting = false;
    partnerState.holdingHands = false;
    updateHoldHandsBtnUI();

    // مکان رهاسازی روی تراس رو به ماه (اگر روی تراس نزدیک‌تر بودیم همون نزدیکی، وگرنه وسط تراس)
    const baseZ = Math.max(-20.0, Math.min(-16.2, myState.z < -13.5 ? myState.z : -17.6));
    const baseX = Math.max(-5.0, Math.min(5.0, myState.z < -13.5 ? myState.x : 0));

    // مهدی سمت چپ (-X)، پارمیس سمت راست (+X) شونه‌به‌شونه رو به ماه (-Z)
    const mahdiSpot = { x: baseX - 0.35, z: baseZ, rotY: Math.PI - 0.38 };
    const parmisSpot = { x: baseX + 0.35, z: baseZ, rotY: Math.PI + 0.38 };
    const mySpot = (currentUser === 'مهدی') ? mahdiSpot : parmisSpot;
    const pSpot = (currentUser === 'مهدی') ? parmisSpot : mahdiSpot;

    const lanternBuilt = createSkyLantern3D(lanternObj, { withLight: true });
    lanternBuilt.group.position.set(baseX, 1.38, baseZ - 0.42);
    lanternBuilt.group.scale.setScalar(0.01);
    scene.add(lanternBuilt.group);

    lanternCeremony = {
        lanternObj,
        initiator,
        startTime: performance.now(),
        baseX,
        baseZ,
        myStartX: myState.x,
        myStartZ: myState.z,
        pStartX: partnerState.x,
        pStartZ: partnerState.z,
        mySpot,
        pSpot,
        lanternBuilt,
        detached: false,
        releaseSparked: false
    };

    // چرخش نرم دوربین به پشت سر دو نفر برای دید سینمایی به فانوس و ماه
    camYaw = 0.28;
    camPitch = -0.14;
}

function updateLanternCeremony(now) {
    if (!lanternCeremony) return;
    const lc = lanternCeremony;
    const tMs = now - lc.startTime;

    const approachMs = 700;   // قدم زدن کنار هم
    const igniteEndMs = 2100; // روشن شدن تدریجی شعله فانوس بین ۴ دست
    const holdEndMs = 5900;   // مکث آرام برای دیدن و خواندن متن آرزو توسط هر دو نفر
    const liftEndMs = 7700;   // بالا بردن هماهنگ دست‌ها و رهاسازی
    const gazeEndMs = 9900;   // تماشای اوج گرفتن فانوس در آسمان شب

    const lGroup = lc.lanternBuilt.group;

    if (tMs < approachMs) {
        const k = smoothstep(tMs / approachMs);
        myState.x = lc.myStartX + (lc.mySpot.x - lc.myStartX) * k;
        myState.z = lc.myStartZ + (lc.mySpot.z - lc.myStartZ) * k;
        myState.rotY = lerpAngle(myState.rotY, lc.mySpot.rotY, 0.22);
        myState.moving = true;
        myState.emote = null;

        if (!partnerState.online) {
            partnerState.x = partnerState.targetX = lc.pStartX + (lc.pSpot.x - lc.pStartX) * k;
            partnerState.z = partnerState.targetZ = lc.pStartZ + (lc.pSpot.z - lc.pStartZ) * k;
            partnerState.rotY = partnerState.targetRotY = lerpAngle(partnerState.rotY, lc.pSpot.rotY, 0.22);
            partnerState.moving = true;
            partnerState.emote = null;
        }
        lGroup.scale.setScalar(Math.max(0.01, k));
        lGroup.position.set(lc.baseX, 1.38, lc.baseZ - 0.42);
    } else if (tMs < holdEndMs) {
        // فاز ۲ و ۳: روشن شدن گرم شعله + نمایش واضح متن آرزو برای هر دو نفر (روی کاغذ بزرگ سه‌بعدی + بنر سینمایی)
        const holdSec = (tMs - approachMs) / 1000;
        myState.x = lc.mySpot.x;
        myState.z = lc.mySpot.z;
        myState.rotY = lc.mySpot.rotY;
        myState.moving = false;
        myState.emote = 'lantern_hold';
        myState.emoteUntil = Date.now() + 250;

        partnerState.emote = 'lantern_hold';
        partnerState.emoteUntil = Date.now() + 250;
        if (!partnerState.online) {
            partnerState.x = partnerState.targetX = lc.pSpot.x;
            partnerState.z = partnerState.targetZ = lc.pSpot.z;
            partnerState.rotY = partnerState.targetRotY = lc.pSpot.rotY;
            partnerState.moving = false;
        }

        // افکت روشن شدن نرم شعله داخل بالون
        const ignK = smoothstep((tMs - approachMs) / (igniteEndMs - approachMs));
        if (lc.lanternBuilt.glowLight) {
            lc.lanternBuilt.glowLight.intensity = 0.15 + ignK * 1.55 + Math.sin(holdSec * 7.5) * 0.12;
        }
        if (lc.lanternBuilt.core) {
            lc.lanternBuilt.core.scale.setScalar(0.35 + ignK * 0.78 + Math.sin(holdSec * 9.0) * 0.06);
        }

        // نمایش بنر خوانای آرزو به محض روشن شدن شعله تا پارمیس کامل متن رو ببینه
        if (tMs >= igniteEndMs - 300 && !lc.bannerShown) {
            lc.bannerShown = true;
            showLanternWishBanner(lc.lanternObj);
        }

        lGroup.scale.setScalar(1);
        lGroup.position.set(lc.baseX, 1.38 + Math.sin(holdSec * 2.6) * 0.025, lc.baseZ - 0.42);
        if (lc.lanternBuilt.wishTagPivot) {
            lc.lanternBuilt.wishTagPivot.rotation.z = Math.sin(holdSec * 2.4) * 0.06;
        }
    } else if (tMs < liftEndMs) {
        // فاز ۴: بالا بردن هماهنگ دست‌ها و رها کردن فانوس
        const k = smoothstep((tMs - holdEndMs) / (liftEndMs - holdEndMs));
        myState.x = lc.mySpot.x;
        myState.z = lc.mySpot.z;
        myState.rotY = lc.mySpot.rotY;
        myState.moving = false;
        myState.emote = 'lantern_lift';
        myState.emoteUntil = Date.now() + 250;
        myState.lanternLiftProgress = k;

        partnerState.emote = 'lantern_lift';
        partnerState.emoteUntil = Date.now() + 250;
        partnerState.lanternLiftProgress = k;
        if (!partnerState.online) {
            partnerState.x = partnerState.targetX = lc.pSpot.x;
            partnerState.z = partnerState.targetZ = lc.pSpot.z;
            partnerState.rotY = partnerState.targetRotY = lc.pSpot.rotY;
            partnerState.moving = false;
        }

        if (k < 0.52) {
            const lk = smoothstep(k / 0.52);
            lGroup.position.set(lc.baseX, 1.38 + lk * 0.38, lc.baseZ - 0.42);
        } else {
            if (!lc.releaseSparked) {
                lc.releaseSparked = true;
                spawn3DCelebrationFX(new THREE.Vector3(lc.baseX, 1.76, lc.baseZ - 0.42), 'hands', 12);
                if (navigator.vibrate) navigator.vibrate([20, 30, 25]);
            }
            const fk = (k - 0.52) / 0.48;
            lGroup.position.set(
                lc.baseX + Math.sin(fk * 2.0) * 0.14,
                1.76 + fk * 1.45,
                lc.baseZ - 0.42 - fk * 0.65
            );
        }
        if (lc.lanternBuilt.wishTagPivot) {
            lc.lanternBuilt.wishTagPivot.rotation.z = Math.sin(tMs * 0.004) * 0.10;
        }
    } else if (tMs < gazeEndMs) {
        // فاز ۵: تماشای اوج گرفتن تنها همین یک فانوس در آسمان (بدون تکرار!)
        if (!lc.detached) {
            lc.detached = true;
            if (lc.lanternBuilt.glowLight) {
                lGroup.remove(lc.lanternBuilt.glowLight);
            }
            lanternMeshes.push({
                group: lGroup,
                wishTagPivot: lc.lanternBuilt.wishTagPivot,
                built: lc.lanternBuilt,
                baseX: lGroup.position.x,
                speed: 0.72,
                driftZ: -0.22,
                phase: Math.random() * Math.PI * 2,
                data: lc.lanternObj
            });
        }
        myState.emote = 'lantern_gaze';
        myState.emoteUntil = Date.now() + 250;
        partnerState.emote = 'lantern_gaze';
        partnerState.emoteUntil = Date.now() + 250;
    } else {
        hideLanternWishBanner();
        myState.emote = null;
        myState.moving = false;
        if (!partnerState.online) {
            partnerState.emote = null;
            partnerState.moving = false;
        }
        lanternCeremony = null;
        broadcastMyAvatarState(true);
    }
}

window.launchMyWishLantern = async function() {
    const inp = document.getElementById('lanternWishInput');
    const btn = document.getElementById('launchLanternBtn');
    const text = inp ? inp.value.trim() : '';
    if (!text) return;

    if (btn) btn.disabled = true;
    inp.value = '';
    const newLantern = { id: 'lan_' + Date.now(), author: currentUser, text, createdAt: new Date().toISOString() };

    try {
        const nextList = [...(Array.isArray(vwConfig.lanterns) ? vwConfig.lanterns : []), newLantern].slice(-30);
        vwConfig.lanterns = nextList;
        closeLanternModal();

        // اگر کاربر هنوز داخل موزه بود، نرم به تراس منتقل میشه و مراسم دودستی دونفره اجرا میشه
        startLanternCeremony(newLantern, currentUser);
        broadcastEvent('lantern_ceremony', { lantern: newLantern, from: currentUser });

        await saveVirtualWorldConfigPatch({ lanterns: nextList });
        showWorldToast(vwConfig.texts?.lanternToast || DEFAULT_VW_TEXTS.lanternToast);
        if (navigator.vibrate) navigator.vibrate([20, 30, 20]);
    } catch (e) {
        console.error(e);
    } finally {
        if (btn) btn.disabled = false;
    }
};

window.openWorldMemoriesModal = function() {
    const listEl = document.getElementById('worldMemoriesList');
    if (listEl) {
        if (cachedMemoriesList.length === 0) {
            listEl.innerHTML = `<div style="text-align:center; font-size:12.5px; color:#64748b; padding:18px;">هنوز خاطره‌ای تو دفترچه ثبت نشده.</div>`;
        } else {
            listEl.innerHTML = cachedMemoriesList.slice(0, 15).map(m => `
                <div class="world-mem-item">
                    <strong>${escapeHtml(m.title || 'خاطره')}</strong>
                    <small>به قلم ${escapeHtml(m.author || '')} ${m.date_string ? '• ' + escapeHtml(m.date_string) : ''}</small>
                    <p>${escapeHtml(m.text || '')}</p>
                </div>
            `).join('');
        }
    }
    document.getElementById('memoriesWorldModal')?.classList.add('active');
};

window.closeWorldMemoriesModal = function() {
    document.getElementById('memoriesWorldModal')?.classList.remove('active');
};

window.exitVirtualWorld = function() {
    if (worldChannel && isChannelSubscribed) {
        broadcastEvent('player_leave', { user: currentUser });
    }
    window.location.href = 'index.html';
};

// ==================== ذخیره و همگام‌سازی زنده با Supabase ====================
async function saveVirtualWorldConfigPatch(vwPartial) {
    try {
        await getDb();
        const nextVw = { ...vwConfig, ...vwPartial };
        vwConfig = nextVw;
        const { error } = await sb.rpc('merge_app_settings', {
            p_id: 'global',
            p_patch: { virtualWorld: nextVw }
        });
        if (error) {
            await sb.from('app_settings').upsert({
                id: 'global',
                config: { ...globalAppConfig, virtualWorld: nextVw },
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' });
        }
    } catch (e) {
        console.warn('saveVirtualWorldConfigPatch warning:', e);
    }
}

function applyVirtualWorldData(rawVw) {
    if (!rawVw || typeof rawVw !== 'object') return;
    const rawT = (rawVw.texts && typeof rawVw.texts === 'object') ? rawVw.texts : {};
    const mergedTexts = { ...DEFAULT_VW_TEXTS };
    Object.keys(DEFAULT_VW_TEXTS).forEach(k => {
        if (typeof rawT[k] === 'string' && (k === 'cardBadge' || rawT[k].trim())) {
            mergedTexts[k] = rawT[k].trim();
        }
    });
    if (typeof rawVw.welcomeText === 'string' && rawVw.welcomeText.trim() && !rawT.welcomeText) {
        mergedTexts.welcomeText = rawVw.welcomeText.trim();
    }

    vwConfig = {
        visibleForParmis: Boolean(rawVw.visibleForParmis),
        welcomeText: mergedTexts.welcomeText,
        texts: mergedTexts,
        gallery: Array.isArray(rawVw.gallery) ? rawVw.gallery : [],
        lanterns: Array.isArray(rawVw.lanterns) ? rawVw.lanterns : [],
        outfits: (rawVw.outfits && typeof rawVw.outfits === 'object') ? rawVw.outfits : vwConfig.outfits
    };

    applyEditableTextsUI();

    wallFrames.forEach((f, idx) => {
        loadArtworkIntoFrame(f, vwConfig.gallery[idx] || null);
    });

    if (myAvatar && vwConfig.outfits[currentUser]) {
        applyOutfitToAvatar(myAvatar, vwConfig.outfits[currentUser]);
    }
    if (partnerAvatar && vwConfig.outfits[partnerName]) {
        applyOutfitToAvatar(partnerAvatar, vwConfig.outfits[partnerName]);
    }

}

function broadcastEvent(eventName, payload) {
    if (!worldChannel || !isChannelSubscribed) return;
    worldChannel.send({ type: 'broadcast', event: eventName, payload }).catch(() => {});
}

function broadcastMyAvatarState(force = false) {
    const now = Date.now();
    if (!force && now - lastBroadcastTs < 75) return;
    lastBroadcastTs = now;
    broadcastEvent('avatar_state', {
        user: currentUser,
        x: Math.round(myState.x * 100) / 100,
        z: Math.round(myState.z * 100) / 100,
        rotY: Math.round(myState.rotY * 100) / 100,
        moving: myState.moving,
        sitting: myState.sitting,
        emote: (myState.emoteUntil > now) ? myState.emote : null,
        holdingHands: myState.holdingHands,
        isLeader: myState.isLeader,
        handLeaderSeq: myState.handLeaderSeq,
        outfit: myAvatar ? myAvatar.outfit : null
    });
}

function updatePartnerHudStatus() {
    const dot = document.getElementById('worldPartnerDot');
    const txt = document.getElementById('worldPartnerStatusText');
    const partnerTagPill = document.getElementById('partnerAvatarNamePill');
    if (partnerState.online) {
        if (dot) dot.className = 'hud-status-dot online';
        if (txt) txt.textContent = `${partnerName} الان تو موزه کنارته‌ ✨`;
        if (partnerTagPill) partnerTagPill.textContent = partnerName;
    } else {
        if (dot) dot.className = 'hud-status-dot';
        if (txt) txt.textContent = `${partnerName} الان آفلاینه (آواتارش منتظرته)`;
        if (partnerTagPill) partnerTagPill.textContent = `${partnerName} (آفلاین)`;
    }
}

function setupWorldRealtime() {
    if (worldChannel) {
        sb.removeChannel(worldChannel);
        worldChannel = null;
    }

    worldChannel = sb.channel('parmis-virtual-world-3d', {
        config: { broadcast: { self: false } }
    })
        .on('broadcast', { event: 'avatar_state' }, ({ payload }) => {
            if (!payload || payload.user !== partnerName) return;
            const wasOffline = !partnerState.online;
            partnerState.online = true;
            partnerState.lastSeenMs = Date.now();

            // مدیریت انتقال نرم رهبری در حالت دست‌دردست (هیچ‌وقت دو نفر از هم جدا نمی‌شوند!)
            const pSeq = Number(payload.handLeaderSeq || 0);
            if (myState.holdingHands && payload.holdingHands && payload.isLeader && pSeq > myState.handLeaderSeq) {
                myState.isLeader = false;
                myState.handLeaderSeq = pSeq;
                partnerState.isLeader = true;
                partnerState.handLeaderSeq = pSeq;
            }

            // اگر الان من لیدر دست‌دردست هستم، پکت موقعیت قدیمی فالوور رو نادیده بگیر تا کنار دستم قفل بماند
            const iLeadHandsNow = (myState.holdingHands && myState.isLeader && !teaseAnim && !romanceAnim && !coupleAnim && !lanternCeremony);
            if (!iLeadHandsNow && !teaseAnim && !romanceAnim && !coupleAnim && !lanternCeremony) {
                partnerState.targetX = Number(payload.x ?? partnerState.targetX);
                partnerState.targetZ = Number(payload.z ?? partnerState.targetZ);
                partnerState.targetRotY = Number(payload.rotY ?? partnerState.targetRotY);
                partnerState.moving = Boolean(payload.moving);
            }
            partnerState.sitting = Boolean(payload.sitting);
            if (payload.emote && !coupleAnim && !teaseAnim && !romanceAnim && !lanternCeremony) {
                partnerState.emote = payload.emote;
                partnerState.emoteUntil = Date.now() + 2600;
            }
            if (payload.outfit && partnerAvatar) {
                applyOutfitToAvatar(partnerAvatar, payload.outfit);
            }
            if (wasOffline) {
                updatePartnerHudStatus();
                showWorldToast(`${partnerName} وارد دنیای مجازی شد! ✨`);
                broadcastMyAvatarState(true);
            }
        })
        .on('broadcast', { event: 'player_leave' }, ({ payload }) => {
            if (payload && payload.user === partnerName) {
                partnerState.online = false;
                partnerState.holdingHands = false;
                myState.holdingHands = false;
                updateHoldHandsBtnUI();
                updatePartnerHudStatus();
            }
        })
        .on('broadcast', { event: 'speech' }, ({ payload }) => {
            if (payload && payload.user === partnerName && payload.text) {
                showAvatarSpeechBubble(false, payload.text);
            }
        })
        .on('broadcast', { event: 'hug_trigger' }, ({ payload }) => {
            if (!payload || payload.from !== partnerName) return;
            startChoreographedInteraction('hug', partnerName, Number(payload.midX), Number(payload.midZ), Number(payload.angle || 0));
            showWorldToast(`${partnerName} بغلت کرد!`);
            if (navigator.vibrate) navigator.vibrate([30, 40, 35]);
        })
        .on('broadcast', { event: 'kiss_trigger' }, ({ payload }) => {
            if (!payload || payload.from !== partnerName) return;
            if (payload.mode === 'close') {
                startChoreographedInteraction('close_kiss', partnerName, Number(payload.midX), Number(payload.midZ), Number(payload.angle || 0));
                showWorldToast(`${partnerName} بوست کرد!`);
                if (navigator.vibrate) navigator.vibrate([25, 35, 25]);
            } else {
                const fromP = new THREE.Vector3(partnerState.x, 1.42 * getAvatarHeightScale(partnerName), partnerState.z);
                const toP = new THREE.Vector3(myState.x, 1.48 * getAvatarHeightScale(currentUser), myState.z);
                partnerState.emote = 'blown_kiss';
                partnerState.emoteUntil = Date.now() + 2100;
                spawnFlying3DKissHeart(fromP, toP, () => {
                    myState.blushUntil = Date.now() + 2600;
                    spawn3DCelebrationFX(toP, 'kiss', 10);
                });
                showWorldToast(`${partnerName} برات بوس پروازی فرستاد`);
            }
        })
        .on('broadcast', { event: 'hold_hands_sync' }, ({ payload }) => {
            if (!payload) return;
            const seq = Number(payload.seq || Date.now());
            if (payload.active) {
                const wasHolding = myState.holdingHands;
                myState.sitting = false;
                myState.holdingHands = true;
                partnerState.holdingHands = true;
                if (seq >= myState.handLeaderSeq) {
                    myState.handLeaderSeq = seq;
                    myState.isLeader = (payload.leader === currentUser);
                    partnerState.isLeader = (payload.leader === partnerName);
                    partnerState.handLeaderSeq = seq;
                    if (!myState.isLeader && typeof payload.x === 'number' && typeof payload.z === 'number') {
                        partnerState.targetX = payload.x;
                        partnerState.targetZ = payload.z;
                        if (typeof payload.rotY === 'number') partnerState.targetRotY = payload.rotY;
                    }
                }
                if (!wasHolding && !payload.silent) {
                    showWorldToast(`${partnerName} دستت رو گرفت`);
                }
            } else {
                myState.holdingHands = false;
                myState.isLeader = false;
                partnerState.holdingHands = false;
                partnerState.isLeader = false;
            }
            updateHoldHandsBtnUI();
        })
        .on('broadcast', { event: 'tease_trigger' }, ({ payload }) => {
            if (!payload || payload.from !== 'پارمیس') return;
            startTeaseAnim(payload.moveType || 'slap', Number(payload.midX || 0), Number(payload.midZ || 0), Number(payload.angle || 0));
        })
        .on('broadcast', { event: 'romance_trigger' }, ({ payload }) => {
            if (!payload || payload.from !== 'مهدی') return;
            startRomanceAnim(
                payload.moveType || 'head_pat',
                Number(payload.midX || 0),
                Number(payload.midZ || 0),
                Number(payload.angle || 0),
                Number(payload.centerX ?? payload.midX ?? 0),
                Number(payload.centerZ ?? payload.midZ ?? 0)
            );
        })
        .on('broadcast', { event: 'romance_stop' }, ({ payload }) => {
            if (!romanceAnim || romanceAnim.moveType !== 'orbit_around' || romanceAnim.stopping) return;
            romanceAnim.stopping = true;
            romanceAnim.stopTime = performance.now();
            updateOrbitStopBannerUI();
            const iAmMahdi = (currentUser === 'مهدی');
            showAvatarSpeechBubble(!iAmMahdi, getRomanceReactText('orbit_around'));
            spawn3DCelebrationFX(new THREE.Vector3(romanceAnim.centerX, 1.55, romanceAnim.centerZ), 'hug', 12);
        })
        .on('broadcast', { event: 'lantern_ceremony' }, ({ payload }) => {
            if (!payload || !payload.lantern) return;
            startLanternCeremony(payload.lantern, payload.from || partnerName);
            showWorldToast(`${payload.from || partnerName}: ${vwConfig.texts?.lanternToast || DEFAULT_VW_TEXTS.lanternToast}`);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (payload) => {
            const row = payload.new;
            if (row && row.id === 'global' && row.config) {
                globalAppConfig = row.config;
                if (row.config.virtualWorld) {
                    applyVirtualWorldData(row.config.virtualWorld);
                }
            }
        })
        .subscribe((status) => {
            isChannelSubscribed = (status === 'SUBSCRIBED');
            if (isChannelSubscribed) {
                broadcastMyAvatarState(true);
            }
        });
}

// ==================== انیمیشن مفصلی و واقع‌گرایانه آواتارها ====================
function animateAvatar(avatarObj, stateObj, elapsed, isPartner) {
    if (!avatarObj) return;
    const now = Date.now();
    const activeEmote = (stateObj.emoteUntil > now) ? stateObj.emote : null;
    const isBlushing = (stateObj.blushUntil > now) || activeEmote === 'hug' || activeEmote === 'close_kiss' || activeEmote === 'blown_kiss';

    const sitRootY = avatarObj.isFemale ? 0.14 : 0.065;
    avatarObj.root.position.set(stateObj.x, stateObj.sitting ? sitRootY : Number(stateObj.liftY || 0), stateObj.z);
    avatarObj.root.rotation.y = stateObj.rotY;

    // ریست مفاصل
    avatarObj.bodyRoot.position.set(0, 0, 0);
    avatarObj.bodyRoot.rotation.set(0, 0, 0);
    avatarObj.headPivot.position.set(0, 1.48, 0);
    avatarObj.headPivot.rotation.set(0, 0, 0);
    avatarObj.leftArmPivot.rotation.set(0, 0, -0.06);
    avatarObj.rightArmPivot.rotation.set(0, 0, 0.06);
    avatarObj.leftArmPivot.scale.set(1, 1, 1);
    avatarObj.rightArmPivot.scale.set(1, 1, 1);
    avatarObj.leftElbowPivot.rotation.set(0, 0, 0);
    avatarObj.rightElbowPivot.rotation.set(0, 0, 0);
    avatarObj.leftLegPivot.rotation.set(0, 0, 0);
    avatarObj.rightLegPivot.rotation.set(0, 0, 0);
    if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.set(0, 0, 0);
    if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.set(0, 0, 0);
    if (avatarObj.knifeProp) avatarObj.knifeProp.visible = (activeEmote === 'tease_knife_att');
    if (avatarObj.roseProp) avatarObj.roseProp.visible = (activeEmote === 'rom_rose_att');
    if (avatarObj.dizzyStarsGroup) {
        const showStars = (activeEmote === 'tease_slap_rec' || activeEmote === 'tease_beat_rec');
        avatarObj.dizzyStarsGroup.visible = showStars;
        if (showStars) {
            avatarObj.dizzyStarsGroup.rotation.y = elapsed * 5.2;
            avatarObj.dizzyStarsGroup.rotation.z = Math.sin(elapsed * 4.0) * 0.12;
        }
    }

    // حالت چهره (چشم‌های بسته برای بغل، بوس و لحظه درد گرفتن نمایشی مهدی!)
    const eyesClosed = (
        activeEmote === 'hug' ||
        activeEmote === 'close_kiss' ||
        activeEmote === 'tease_bite_rec' ||
        activeEmote === 'tease_slap_rec' ||
        activeEmote === 'tease_beat_rec' ||
        activeEmote === 'tease_pinch_rec' ||
        activeEmote === 'rom_kneel_rec' ||
        activeEmote === 'rom_forehead_att' ||
        activeEmote === 'rom_forehead_rec' ||
        activeEmote === 'rom_pat_rec'
    );
    avatarObj.openEyesGroup.visible = !eyesClosed;
    avatarObj.closedEyesGroup.visible = eyesClosed;
    const kissFace = (activeEmote === 'close_kiss' || activeEmote === 'blown_kiss');
    avatarObj.smileMouth.visible = !kissFace;
    avatarObj.kissMouth.visible = kissFace;
    avatarObj.blushMat.opacity = isBlushing ? 0.78 : 0.36;
    avatarObj.blushMeshes.forEach(b => b.scale.setScalar(isBlushing ? 1.25 : 1.0));

    // انیمیشن بال‌های فرشته سفید پارمیس (تکان لطیف و زنده)
    if (avatarObj.leftWingPivot && avatarObj.rightWingPivot) {
        const isExcitedWing = (activeEmote === 'hug' || activeEmote === 'close_kiss' || activeEmote === 'dance' || (activeEmote && activeEmote.startsWith('rom_')));
        const wingSpeed = isExcitedWing ? 8.2 : (stateObj.moving ? 5.2 : 2.3);
        const wingAmp = isExcitedWing ? 0.22 : (stateObj.moving ? 0.14 : 0.075);
        const flap = Math.sin(elapsed * wingSpeed) * wingAmp;
        avatarObj.leftWingPivot.rotation.y = 0.34 + flap;
        avatarObj.rightWingPivot.rotation.y = -0.34 - flap;
    }

    if (activeEmote === 'hug') {
        // آغوش واقعی با حلقه شدن دست‌های هر دو از بیرون دور کمر و پشت هم (صفر فرو رفتن دست در بدن!)
        const sway = Math.sin(elapsed * 2.6) * 0.028;
        avatarObj.bodyRoot.rotation.z = sway;
        avatarObj.bodyRoot.position.y = Math.sin(elapsed * 3.2) * 0.01;
        avatarObj.headPivot.position.set(-0.075, 1.48, 0);

        if (avatarObj.isFemale) {
            avatarObj.bodyRoot.rotation.x = 0.04;
            avatarObj.headPivot.rotation.set(-0.08, 0.10, -0.15);
            // پارمیس دست‌ها رو از بیرون دور کمر/سینه‌ی مهدی حلقه می‌کنه
            avatarObj.leftArmPivot.rotation.set(-1.42, 0, -0.18);
            avatarObj.leftElbowPivot.rotation.set(0, 0, 0.58);
            avatarObj.rightArmPivot.rotation.set(-1.42, 0, 0.74);
            avatarObj.rightElbowPivot.rotation.set(0, 0, -0.42);
        } else {
            avatarObj.bodyRoot.rotation.x = 0.06;
            avatarObj.headPivot.rotation.set(0.14, 0.10, -0.16);
            // مهدی هر دو دست رو از بیرون دور پشت و کمر پارمیس حلقه می‌کنه (کاملاً واضح از همه زوایا!)
            avatarObj.leftArmPivot.rotation.set(-1.28, 0, -0.16);
            avatarObj.leftElbowPivot.rotation.set(0, 0, 0.65);
            avatarObj.rightArmPivot.rotation.set(-1.28, 0, 0.56);
            avatarObj.rightElbowPivot.rotation.set(0, 0, -0.52);
        }
    } else if (activeEmote === 'close_kiss') {
        // بوس نزدیک واقعی با اختلاف قد ۱۸۶ و ۱۶۰: مهدی کمی خم میشه پایین و پارمیس نوک‌پا میاد بالا تا لب‌ها دقیقاً به هم برسن!
        const pulse = Math.sin(elapsed * 3.2) * 0.008;
        if (avatarObj.isFemale) {
            avatarObj.bodyRoot.position.y = 0.06;
            avatarObj.bodyRoot.rotation.x = 0.06 + pulse;
            avatarObj.headPivot.rotation.set(-0.26, 0, -0.10);
            avatarObj.leftArmPivot.rotation.set(-1.68, 0.45, -0.16);
            avatarObj.leftElbowPivot.rotation.set(-0.20, 0, 0.72);
            avatarObj.rightArmPivot.rotation.set(-1.68, -0.45, 0.16);
            avatarObj.rightElbowPivot.rotation.set(-0.20, 0, -0.72);
        } else {
            avatarObj.bodyRoot.position.y = -0.02;
            avatarObj.bodyRoot.rotation.x = 0.15 + pulse;
            avatarObj.headPivot.rotation.set(0.24, 0, -0.10);
            avatarObj.rightArmPivot.rotation.set(-1.55, 0.52, -0.14);
            avatarObj.rightElbowPivot.rotation.set(-0.18, 0, -0.36);
            avatarObj.leftArmPivot.rotation.set(-1.18, 0.0, -0.10);
            avatarObj.leftElbowPivot.rotation.set(-0.14, 0, 0.36);
        }
    } else if (activeEmote === 'lantern_hold') {
        // گرفتن دودستی و هماهنگ فانوس آرزو بین مهدی (۱۸۶) و پارمیس (۱۶۰)
        const sway = Math.sin(elapsed * 3.0) * 0.024;
        avatarObj.bodyRoot.rotation.x = 0.03;
        avatarObj.bodyRoot.position.y = sway * 0.5;
        avatarObj.headPivot.rotation.set(avatarObj.isFemale ? -0.12 : 0.02, avatarObj.isFemale ? -0.14 : 0.14, 0);

        if (avatarObj.isFemale) {
            avatarObj.rightArmPivot.rotation.set(-1.35 + sway, -0.05, -0.12);
            avatarObj.rightElbowPivot.rotation.set(-0.82, 0, -0.28);
            avatarObj.leftArmPivot.rotation.set(-1.78 + sway, 0, 0.26);
            avatarObj.leftElbowPivot.rotation.set(0, 0, 0.46);
        } else {
            avatarObj.leftArmPivot.rotation.set(-1.22 + sway, 0, 0.12);
            avatarObj.leftElbowPivot.rotation.set(-0.62, 0, 0.48);
            avatarObj.rightArmPivot.rotation.set(-1.54 + sway, 0, -0.40);
            avatarObj.rightElbowPivot.rotation.set(0, 0, -0.26);
        }
    } else if (activeEmote === 'lantern_lift') {
        // بالا بردن نرم و دودستی فانوس و رها کردنش رو به آسمان شب
        const k = Math.max(0, Math.min(1, Number(stateObj.lanternLiftProgress || 0)));
        const liftK = smoothstep(Math.min(1, k / 0.65));
        avatarObj.bodyRoot.rotation.x = 0.03 - liftK * 0.07;
        avatarObj.headPivot.rotation.set(-0.08 - liftK * 0.30, avatarObj.isFemale ? -0.08 : 0.08, 0);

        if (avatarObj.isFemale) {
            avatarObj.rightArmPivot.rotation.set(-1.35 + (-2.30 - (-1.35)) * liftK, -0.05 * (1 - liftK), -0.12 + (-0.18 - (-0.12)) * liftK);
            avatarObj.rightElbowPivot.rotation.set(-0.82 * (1 - liftK), 0, -0.28 * (1 - liftK));
            avatarObj.leftArmPivot.rotation.set(-1.78 + (-2.30 - (-1.78)) * liftK, 0, 0.26 + (0.36 - 0.26) * liftK);
            avatarObj.leftElbowPivot.rotation.set(0, 0, 0.46 * (1 - liftK));
        } else {
            avatarObj.leftArmPivot.rotation.set(-1.22 + (-2.12 - (-1.22)) * liftK, 0, 0.12 + (0.24 - 0.12) * liftK);
            avatarObj.leftElbowPivot.rotation.set(-0.62 * (1 - liftK), 0, 0.48 * (1 - liftK));
            avatarObj.rightArmPivot.rotation.set(-1.54 + (-2.12 - (-1.54)) * liftK, 0, -0.40 + (-0.38 - (-0.40)) * liftK);
            avatarObj.rightElbowPivot.rotation.set(0, 0, -0.26 * (1 - liftK));
        }
    } else if (activeEmote === 'lantern_gaze') {
        // نگاه عاشقانه به بالا (تماشای اوج گرفتن فانوس زیر ماه)
        avatarObj.headPivot.rotation.set(-0.34, 0, 0);
        avatarObj.bodyRoot.position.y = Math.sin(elapsed * 2.2) * 0.012;
    } else if (activeEmote === 'blown_kiss') {
        // بوس پروازی از راه دور
        const phase = Math.min(1, Math.max(0, 1 - (stateObj.emoteUntil - now) / 2100));
        if (phase < 0.45) {
            avatarObj.rightArmPivot.rotation.set(-1.35, -0.3, 0.3);
            avatarObj.rightElbowPivot.rotation.set(-1.25, 0, -0.25);
            avatarObj.headPivot.rotation.set(-0.08, 0, 0.12);
        } else {
            avatarObj.rightArmPivot.rotation.set(-1.45, 0.1, -0.1);
            avatarObj.rightElbowPivot.rotation.set(-0.25, 0, 0);
            avatarObj.headPivot.rotation.set(-0.06, 0, -0.06);
        }
    } else if (activeEmote === 'dance') {
        avatarObj.bodyRoot.rotation.y = Math.sin(elapsed * 6) * 0.55;
        avatarObj.bodyRoot.position.y = Math.abs(Math.sin(elapsed * 8)) * 0.14;
        avatarObj.leftArmPivot.rotation.set(-2.1 + Math.sin(elapsed * 8) * 0.35, 0, -0.35);
        avatarObj.leftElbowPivot.rotation.set(-0.45, 0, 0);
        avatarObj.rightArmPivot.rotation.set(-2.1 - Math.sin(elapsed * 8) * 0.35, 0, 0.35);
        avatarObj.rightElbowPivot.rotation.set(-0.45, 0, 0);
        avatarObj.leftLegPivot.rotation.x = Math.sin(elapsed * 8) * 0.28;
        avatarObj.rightLegPivot.rotation.x = -Math.sin(elapsed * 8) * 0.28;
    } else if (activeEmote === 'wave') {
        avatarObj.rightArmPivot.rotation.set(-2.3, 0, 0.35);
        avatarObj.rightElbowPivot.rotation.set(0, 0, Math.sin(elapsed * 12) * 0.42);
        avatarObj.headPivot.rotation.z = 0.1;
    } else if (activeEmote === 'tease_bite_att') {
        // پارمیس (۱۶۰) کمی روی پنجه میاد بالا و یه گاز بامزه از بازوی مهدی (۱۸۶) می‌گیره!
        const k = Number(stateObj.teaseProg || 0);
        const chomp = Math.sin(k * Math.PI * 4) * 0.15;
        avatarObj.bodyRoot.position.y = 0.05;
        avatarObj.bodyRoot.rotation.x = 0.18;
        avatarObj.headPivot.rotation.set(0.14 + Math.abs(chomp), 0.12, -0.06);
        avatarObj.leftArmPivot.rotation.set(-1.32, 0.25, 0.28);
        avatarObj.leftElbowPivot.rotation.set(-0.52, 0, 0.22);
        avatarObj.rightArmPivot.rotation.set(-1.32, -0.25, -0.28);
        avatarObj.rightElbowPivot.rotation.set(-0.52, 0, -0.22);
    } else if (activeEmote === 'tease_bite_rec') {
        const k = Number(stateObj.teaseProg || 0);
        const hop = k < 0.22 ? Math.sin((k / 0.22) * Math.PI) * 0.20 : 0;
        const rub = Math.sin(elapsed * 16) * 0.18;
        avatarObj.bodyRoot.position.y = hop;
        avatarObj.bodyRoot.rotation.x = 0.12;
        avatarObj.headPivot.rotation.set(0.20, Math.sin(elapsed * 14) * 0.22, -0.14);
        avatarObj.rightArmPivot.rotation.set(-0.75, 0.45, -0.20);
        avatarObj.rightElbowPivot.rotation.set(-1.25, 0, -0.35);
        avatarObj.leftArmPivot.rotation.set(-1.10 + rub, -0.45, 0.55);
        avatarObj.leftElbowPivot.rotation.set(-0.95, 0, 0.55 + rub);
    } else if (activeEmote === 'tease_slap_att') {
        // پارمیس (۱۶۰) یه پرش کیوت کوچولو می‌کنه بالا تا دستش به گونه مهدی (۱۸۶) برسه و سیلی شوخی بزنه!
        const k = Number(stateObj.teaseProg || 0);
        const hop = (k > 0.28 && k < 0.88) ? Math.sin(((k - 0.28) / 0.60) * Math.PI) * 0.22 : 0;
        avatarObj.bodyRoot.position.y = hop;
        avatarObj.headPivot.rotation.x = -0.14;
        if (k < 0.45) {
            const wk = smoothstep(k / 0.45);
            avatarObj.bodyRoot.rotation.y = -0.36 * wk;
            avatarObj.rightArmPivot.rotation.set(-1.62 * wk, -0.62 * wk, -0.88 * wk);
            avatarObj.rightElbowPivot.rotation.set(-0.32 * wk, 0, -0.22 * wk);
        } else {
            const sk = smoothstep((k - 0.45) / 0.30);
            avatarObj.bodyRoot.rotation.y = -0.36 + 0.74 * sk;
            avatarObj.rightArmPivot.rotation.set(-1.82, -0.62 + 1.48 * sk, -0.88 + 1.46 * sk);
            avatarObj.rightElbowPivot.rotation.set(-0.20, 0, 0.30 * sk);
        }
        avatarObj.leftArmPivot.rotation.set(-0.25, 0, -0.45);
        avatarObj.leftElbowPivot.rotation.set(0, 0, 0.85);
    } else if (activeEmote === 'tease_slap_rec') {
        const k = Number(stateObj.teaseProg || 0);
        const wobble = Math.sin(elapsed * 8) * 0.10 * (1 - k * 0.5);
        avatarObj.bodyRoot.rotation.z = wobble;
        avatarObj.bodyRoot.rotation.x = -0.08 * (1 - k);
        const headSnap = k < 0.25 ? 0.92 : (0.92 - (k - 0.25) * 0.55);
        avatarObj.headPivot.rotation.set(0.10, headSnap, -0.30 * (1 - k * 0.4));
        avatarObj.rightArmPivot.rotation.set(-1.62, 0.32, 0.24);
        avatarObj.rightElbowPivot.rotation.set(-1.48, 0, -0.58);
        avatarObj.leftArmPivot.rotation.set(-0.25, 0, -0.35);
    } else if (activeEmote === 'tease_beat_att') {
        const flurry = Math.sin(elapsed * 22);
        avatarObj.bodyRoot.rotation.x = 0.14;
        avatarObj.bodyRoot.position.y = Math.abs(flurry) * 0.05;
        avatarObj.headPivot.rotation.set(0.08, flurry * 0.10, 0);
        avatarObj.leftArmPivot.rotation.set(-1.38 + flurry * 0.55, 0.22, 0.18);
        avatarObj.leftElbowPivot.rotation.set(-0.65 - flurry * 0.45, 0, 0.15);
        avatarObj.rightArmPivot.rotation.set(-1.38 - flurry * 0.55, -0.22, -0.18);
        avatarObj.rightElbowPivot.rotation.set(-0.65 + flurry * 0.45, 0, -0.15);
    } else if (activeEmote === 'tease_beat_rec') {
        const flinch = Math.sin(elapsed * 24) * 0.055;
        avatarObj.bodyRoot.position.y = -0.09 + Math.abs(flinch) * 0.4;
        avatarObj.bodyRoot.rotation.x = 0.18;
        avatarObj.bodyRoot.rotation.z = flinch;
        avatarObj.headPivot.rotation.set(0.24, flinch * 2.2, 0);
        avatarObj.leftArmPivot.rotation.set(-1.72, 0.35, 0.48);
        avatarObj.leftElbowPivot.rotation.set(-1.35, 0, 0.65);
        avatarObj.rightArmPivot.rotation.set(-1.72, -0.35, -0.48);
        avatarObj.rightElbowPivot.rotation.set(-1.35, 0, -0.65);
        avatarObj.leftLegPivot.rotation.x = -0.28;
        avatarObj.rightLegPivot.rotation.x = -0.28;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = 0.48;
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = 0.48;
    } else if (activeEmote === 'tease_pinch_att') {
        const twist = Math.sin(elapsed * 16) * 0.25;
        avatarObj.bodyRoot.rotation.x = 0.10;
        avatarObj.rightArmPivot.rotation.set(-1.28, 0.18, -0.12);
        avatarObj.rightElbowPivot.rotation.set(-0.28, twist, -0.18);
        avatarObj.leftArmPivot.rotation.set(-0.18, 0, -0.52);
        avatarObj.leftElbowPivot.rotation.set(0, 0, 0.95);
    } else if (activeEmote === 'tease_pinch_rec') {
        const k = Number(stateObj.teaseProg || 0);
        if (k < 0.28) {
            const jk = k / 0.28;
            const arc = Math.sin(jk * Math.PI);
            avatarObj.bodyRoot.position.y = arc * 0.38;
            avatarObj.bodyRoot.rotation.x = -0.12 * arc;
            avatarObj.leftArmPivot.rotation.set(-1.6 * arc, 0, -0.85 * arc);
            avatarObj.rightArmPivot.rotation.set(-1.6 * arc, 0, 0.85 * arc);
            avatarObj.leftLegPivot.rotation.x = -0.75 * arc;
            avatarObj.rightLegPivot.rotation.x = -0.75 * arc;
            if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = 1.25 * arc;
            if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = 1.25 * arc;
        } else {
            const wig = Math.sin(elapsed * 14) * 0.12;
            avatarObj.bodyRoot.rotation.z = -0.16 + wig * 0.4;
            avatarObj.bodyRoot.rotation.x = 0.14;
            avatarObj.headPivot.rotation.set(0.18, wig, -0.15);
            avatarObj.leftArmPivot.rotation.set(-0.85, 0.45, 0.35);
            avatarObj.leftElbowPivot.rotation.set(-1.10, 0, 0.45);
            avatarObj.rightArmPivot.rotation.set(-0.75, -0.35, -0.45);
            avatarObj.rightElbowPivot.rotation.set(-1.15, 0, -0.45);
        }
    } else if (activeEmote === 'tease_knife_att') {
        const wave = Math.sin(elapsed * 13) * 0.34;
        avatarObj.bodyRoot.rotation.x = 0.08;
        avatarObj.headPivot.rotation.set(-0.04, 0, Math.sin(elapsed * 6) * 0.08);
        avatarObj.leftArmPivot.rotation.set(-0.14, 0, -0.58);
        avatarObj.leftElbowPivot.rotation.set(0, 0, 1.12);
        avatarObj.headPivot.rotation.x = -0.14;
        avatarObj.rightArmPivot.rotation.set(-1.64 + wave, 0.18, -0.14);
        avatarObj.rightElbowPivot.rotation.set(-0.34 + wave * 0.6, 0, -0.08);
    } else if (activeEmote === 'tease_knife_rec') {
        const shiver = Math.sin(elapsed * 34) * 0.055;
        avatarObj.bodyRoot.rotation.x = -0.05;
        avatarObj.bodyRoot.rotation.z = shiver * 0.5;
        avatarObj.headPivot.rotation.set(-0.06, shiver * 1.4, shiver);
        avatarObj.leftArmPivot.rotation.set(-2.82 + shiver, 0, -0.22);
        avatarObj.leftElbowPivot.rotation.set(-0.18, 0, 0.12);
        avatarObj.rightArmPivot.rotation.set(-2.82 - shiver, 0, 0.22);
        avatarObj.rightElbowPivot.rotation.set(-0.18, 0, -0.12);
        const k = Number(stateObj.teaseProg || 0);
        if (k < 0.35) {
            const step = Math.sin(elapsed * 16) * 0.35;
            avatarObj.leftLegPivot.rotation.x = step;
            avatarObj.rightLegPivot.rotation.x = -step;
            if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = Math.max(0, -step * 0.6);
            if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = Math.max(0, step * 0.6);
        }
    } else if (activeEmote === 'rom_kneel_att') {
        // مهدی پایین‌تر زانو می‌زنه، سرش رو نرم میاره پایین و دقیقاً روی دست راست پارمیس بوس می‌زنه!
        const k = Number(stateObj.romanceProg || 0);
        const kneelEase = k < 0.18 ? smoothstep(k / 0.18) : (k > 0.86 ? 1 - smoothstep((k - 0.86) / 0.14) : 1.0);
        const kissDip = (k > 0.22 && k < 0.80) ? Math.sin(((k - 0.22) / 0.58) * Math.PI) : 0;
        avatarObj.bodyRoot.position.y = -0.29 * kneelEase;
        avatarObj.bodyRoot.rotation.x = 0.21 * kneelEase + 0.06 * kissDip;
        avatarObj.headPivot.rotation.set(0.32 * kneelEase + 0.10 * kissDip, 0, 0);
        avatarObj.leftLegPivot.rotation.x = -1.38 * kneelEase;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = 1.36 * kneelEase;
        avatarObj.rightLegPivot.rotation.x = 0.10 * kneelEase;
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = 1.46 * kneelEase;
        avatarObj.leftArmPivot.rotation.set(-1.42 * kneelEase, 0, 0.34);
        avatarObj.leftElbowPivot.rotation.set(-0.28, 0, 0.34);
        avatarObj.rightArmPivot.rotation.set(-1.42 * kneelEase, 0, -0.34);
        avatarObj.rightElbowPivot.rotation.set(-0.28, 0, -0.34);
    } else if (activeEmote === 'rom_kneel_rec') {
        // پارمیس دست راستش رو واضح و کشیده جلو میده برای بوس و دست چپش آزاد و راحت کنارش قرار می‌گیره
        const sway = Math.sin(elapsed * 2.8) * 0.035;
        avatarObj.bodyRoot.rotation.z = sway;
        avatarObj.headPivot.rotation.set(0.22, 0.04, -0.08 + sway);
        avatarObj.rightArmPivot.rotation.set(-1.12, 0, -0.44);
        avatarObj.rightElbowPivot.rotation.set(-0.22, 0, -0.06);
        avatarObj.leftArmPivot.rotation.set(-0.25, 0, -0.16);
        avatarObj.leftElbowPivot.rotation.set(-0.45, 0, 0.25);
    } else if (activeEmote === 'rom_orbit_att') {
        // مهدی (۱۸۶) با ذوق دور پارمیس (۱۶۰) می‌چرخه و دست تکون میده!
        const stride = Math.sin(elapsed * 13);
        avatarObj.leftLegPivot.rotation.x = stride * 0.62;
        avatarObj.rightLegPivot.rotation.x = -stride * 0.62;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = Math.max(0, -stride * 0.55);
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = Math.max(0, stride * 0.55);
        avatarObj.bodyRoot.position.y = Math.abs(stride) * 0.06;
        avatarObj.bodyRoot.rotation.z = -0.09;
        avatarObj.headPivot.rotation.set(0.08, -0.45, 0.08);
        avatarObj.leftArmPivot.rotation.set(-0.45 + stride * 0.35, 0, -0.35);
        avatarObj.rightArmPivot.rotation.set(-2.35, 0, 0.42 + Math.sin(elapsed * 11) * 0.28);
        avatarObj.rightElbowPivot.rotation.set(0, 0, Math.sin(elapsed * 11) * 0.35);
    } else if (activeEmote === 'rom_orbit_rec') {
        // پارمیس (۱۶۰) وسط ایستاده و سرش رو کمی بالا گرفته و با ذوق چرخیدن مهدی رو می‌بینه!
        const sway = Math.sin(elapsed * 3.4) * 0.06;
        avatarObj.bodyRoot.rotation.z = sway;
        avatarObj.headPivot.rotation.set(-0.08, 0, -sway * 1.4);
        avatarObj.leftArmPivot.rotation.set(-1.18, 0.32, 0.34);
        avatarObj.leftElbowPivot.rotation.set(-1.12, 0, 0.42);
        avatarObj.rightArmPivot.rotation.set(-1.18, -0.32, -0.34);
        avatarObj.rightElbowPivot.rotation.set(-1.12, 0, -0.42);
    } else if (activeEmote === 'rom_rose_att') {
        // مهدی (۱۸۶) با تعظیم ظریف، گل رز سه‌بعدی رو دقیقاً در ارتفاع دید پارمیس (۱۶۰) تقدیم می‌کنه!
        const k = Number(stateObj.romanceProg || 0);
        const bow = k < 0.20 ? smoothstep(k / 0.20) : 1.0;
        avatarObj.bodyRoot.rotation.x = 0.14 * bow;
        avatarObj.headPivot.rotation.set(0.08 * bow, 0, 0);
        avatarObj.rightArmPivot.rotation.set(-1.05 * bow, 0, -0.24);
        avatarObj.rightElbowPivot.rotation.set(-0.20 * bow, 0, -0.14);
        avatarObj.leftArmPivot.rotation.set(0.28 * bow, 0, -0.22);
        avatarObj.leftElbowPivot.rotation.set(-0.58 * bow, 0, 0.48);
    } else if (activeEmote === 'rom_rose_rec') {
        // پارمیس (۱۶۰) ذوق می‌کنه: پرش خوشحالی + نگاه به سمت مهدی و گل!
        const k = Number(stateObj.romanceProg || 0);
        const hop = (k > 0.14 && k < 0.42) ? Math.sin(((k - 0.14) / 0.28) * Math.PI) * 0.18 : 0;
        avatarObj.bodyRoot.position.y = hop;
        avatarObj.headPivot.rotation.set(-0.10, 0, Math.sin(elapsed * 5) * 0.08);
        avatarObj.leftArmPivot.rotation.set(-1.55, 0.36, 0.34);
        avatarObj.leftElbowPivot.rotation.set(-1.38, 0, 0.46);
        avatarObj.rightArmPivot.rotation.set(-1.55, -0.36, -0.34);
        avatarObj.rightElbowPivot.rotation.set(-1.38, 0, -0.46);
    } else if (activeEmote === 'rom_forehead_att') {
        // بوس پیشونی ۱۰۰٪ طبیعی با قد واقعی ۱۸۶ و ۱۶۰: مهدی فقط نرم خم میشه و دقیقاً پیشونی پارمیس رو می‌بوسه!
        const k = Number(stateObj.romanceProg || 0);
        const lean = k < 0.22 ? smoothstep(k / 0.22) : (k > 0.82 ? 1 - smoothstep((k - 0.82) / 0.18) : 1.0);
        avatarObj.bodyRoot.rotation.x = 0.11 * lean;
        avatarObj.headPivot.rotation.set(0.20 * lean, 0, 0);
        avatarObj.leftArmPivot.rotation.set(-1.12 * lean, 0, 0.06);
        avatarObj.leftElbowPivot.rotation.set(-0.38, 0, 0.06);
        avatarObj.rightArmPivot.rotation.set(-1.12 * lean, 0, -0.06);
        avatarObj.rightElbowPivot.rotation.set(-0.38, 0, -0.06);
    } else if (activeEmote === 'rom_forehead_rec') {
        // پارمیس کاملاً ایستاده و راحت (بدون نیاز به خم شدن!) چشم‌هاش رو می‌بنده و پیشونیش زیر لب مهدیه!
        const sway = Math.sin(elapsed * 2.2) * 0.025;
        avatarObj.bodyRoot.rotation.x = 0.04;
        avatarObj.bodyRoot.rotation.z = sway;
        avatarObj.headPivot.rotation.set(-0.10, 0, 0);
        avatarObj.leftArmPivot.rotation.set(-0.88, 0.24, 0.20);
        avatarObj.leftElbowPivot.rotation.set(-0.80, 0, 0.32);
        avatarObj.rightArmPivot.rotation.set(-0.88, -0.24, -0.20);
        avatarObj.rightElbowPivot.rotation.set(-0.80, 0, -0.32);
    } else if (activeEmote === 'rom_pat_att') {
        // ناز کردن سر بدون هیچ تداخلی با صورت: دست راست مهدی کاملاً از بیرون میاد بالا و نرم روی بالای سر پارمیس می‌کشه!
        const stroke = Math.sin(elapsed * 7.2);
        avatarObj.bodyRoot.rotation.set(0.04, 0, 0);
        avatarObj.headPivot.rotation.set(0.12, 0.25, -0.05);
        avatarObj.rightArmPivot.scale.set(1, 1.08, 1);
        avatarObj.rightArmPivot.rotation.set(-2.58 + stroke * 0.06, 0, 0.20 + stroke * 0.06);
        avatarObj.rightElbowPivot.rotation.set(0.20 - stroke * 0.08, 0, 0.10);
        avatarObj.leftArmPivot.rotation.set(-0.14, 0, -0.12);
    } else if (activeEmote === 'rom_pat_rec') {
        // پارمیس کاملاً ایستاده و راحت، سرش رو زیر نوازش دست مهدی کج می‌کنه و لبخند می‌زنه
        const tilt = Math.sin(elapsed * 7.2) * 0.05;
        avatarObj.bodyRoot.rotation.z = 0.03;
        avatarObj.headPivot.rotation.set(0.06, 0.16, -0.12 + tilt);
        avatarObj.leftArmPivot.rotation.set(-0.50, 0.22, 0.18);
        avatarObj.leftElbowPivot.rotation.set(-0.60, 0, 0.26);
        avatarObj.rightArmPivot.rotation.set(-0.50, -0.22, -0.18);
        avatarObj.rightElbowPivot.rotation.set(-0.60, 0, -0.26);
    } else if (activeEmote === 'rom_spin_att') {
        // مهدی (۱۸۶) خیلی راحت و محکم پارمیس (۱۶۰) رو بلند می‌کنه تو هوا و می‌چرخونه!
        avatarObj.bodyRoot.rotation.x = -0.09;
        avatarObj.headPivot.rotation.set(-0.06, 0.10, -0.06);
        avatarObj.leftArmPivot.rotation.set(-1.32, 0, 0.14);
        avatarObj.leftElbowPivot.rotation.set(-0.44, 0, 0.32);
        avatarObj.rightArmPivot.rotation.set(-1.32, 0, -0.14);
        avatarObj.rightElbowPivot.rotation.set(-0.44, 0, -0.32);
    } else if (activeEmote === 'rom_spin_rec') {
        // پارمیس (۱۶۰) بالاتر از زمین معلقه، دست‌ها دور گردن مهدی و پاهاش با ذوق تو هوا تکون می‌خورن!
        const kick = Math.sin(elapsed * 12) * 0.26;
        avatarObj.bodyRoot.rotation.x = 0.06;
        avatarObj.headPivot.rotation.set(0.10, -0.08, Math.sin(elapsed * 6) * 0.08);
        avatarObj.leftArmPivot.rotation.set(-1.12, 0, 0.18);
        avatarObj.leftElbowPivot.rotation.set(-0.42, 0, 0.28);
        avatarObj.rightArmPivot.rotation.set(-1.12, 0, -0.18);
        avatarObj.rightElbowPivot.rotation.set(-0.42, 0, -0.28);
        avatarObj.leftLegPivot.rotation.x = 0.22 + kick;
        avatarObj.rightLegPivot.rotation.x = 0.22 - kick;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = 0.66 + Math.abs(kick) * 0.35;
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = 0.66 + Math.abs(kick) * 0.35;
    } else if (stateObj.sitting) {
        // نشستن واقعی روی نیمکت: ران‌ها دقیقاً روی چوب نیمکت + ساق پاها عمودی و آویزون از لبه جلو (صفر تداخل!)
        const legSway = Math.sin(elapsed * 1.9 + (isPartner ? 1.2 : 0)) * 0.05;
        avatarObj.leftLegPivot.rotation.x = -1.52;
        avatarObj.rightLegPivot.rotation.x = -1.52;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = 1.48 + legSway;
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = 1.48 - legSway;
        avatarObj.leftArmPivot.rotation.set(-0.32, 0, -0.10);
        avatarObj.leftElbowPivot.rotation.x = -0.42;
        avatarObj.rightArmPivot.rotation.set(-0.32, 0, 0.10);
        avatarObj.rightElbowPivot.rotation.x = -0.42;
        avatarObj.headPivot.rotation.x = -0.14 + Math.sin(elapsed * 1.4) * 0.04;
    } else if (stateObj.moving) {
        const stride = Math.sin(elapsed * 10);
        avatarObj.leftLegPivot.rotation.x = stride * 0.56;
        avatarObj.rightLegPivot.rotation.x = -stride * 0.56;
        if (avatarObj.leftKneePivot) avatarObj.leftKneePivot.rotation.x = Math.max(0, -stride * 0.48);
        if (avatarObj.rightKneePivot) avatarObj.rightKneePivot.rotation.x = Math.max(0, stride * 0.48);
        avatarObj.leftArmPivot.rotation.x = -stride * 0.42;
        avatarObj.leftElbowPivot.rotation.x = -0.22;
        avatarObj.rightArmPivot.rotation.x = stride * 0.42;
        avatarObj.rightElbowPivot.rotation.x = -0.22;
        avatarObj.bodyRoot.position.y = Math.abs(stride) * 0.04;
    } else {
        avatarObj.bodyRoot.position.y = Math.sin(elapsed * 2.2 + (isPartner ? 1.5 : 0)) * 0.015;
    }

    // دست‌دردست دقیق (دست راست مهدی و دست چپ پارمیس دقیقاً وسط بین دو نفر به هم می‌رسند!)
    if (stateObj.holdingHands && !activeEmote && !stateObj.sitting) {
        const gentleSwing = stateObj.moving ? Math.sin(elapsed * 10) * 0.16 : Math.sin(elapsed * 2.2) * 0.03;
        if (avatarObj.roleName === 'مهدی') {
            // مهدی (۱۸۶) دست راستش رو نرم و کمی پایین‌تر میاره تا دقیقاً تو دست پارمیس (۱۶۰) قفل شه
            avatarObj.rightArmPivot.rotation.set(-0.20 + gentleSwing, 0, 0.22);
            avatarObj.rightElbowPivot.rotation.set(-0.08, 0, -0.08);
        } else {
            // پارمیس (۱۶۰) دست چپش رو کمی بالاتر میاره تا دقیقاً هم‌سطح دست مهدی بشه
            avatarObj.leftArmPivot.rotation.set(-0.34 + gentleSwing, 0, -0.26);
            avatarObj.leftElbowPivot.rotation.set(-0.38, 0, 0.16);
        }
    }
}

function projectTagToScreen(avatarObj, tagId) {
    const el = document.getElementById(tagId);
    if (!el || !avatarObj || !camera) return;
    const pos = new THREE.Vector3(avatarObj.root.position.x, avatarObj.root.position.y + 2.06 * (avatarObj.heightScale || 1), avatarObj.root.position.z);
    pos.project(camera);
    if (pos.z > 1) {
        el.style.display = 'none';
        return;
    }
    const sx = (pos.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-pos.y * 0.5 + 0.5) * window.innerHeight;
    el.style.display = 'flex';
    el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
}

// ==================== دکمه‌های تعامل هوشمند نزدیک ====================
function updateContextualActions() {
    const bar = document.getElementById('contextActionBar');
    if (!bar) return;

    const actions = [];
    const distPartner = getDistanceToPartner();
    document.getElementById('btnHug')?.classList.toggle('near-glow', distPartner < 3.4);
    document.getElementById('btnKiss')?.classList.toggle('near-glow', distPartner < 3.4);
    document.getElementById('btnTease')?.classList.toggle('near-glow', distPartner < 3.8);
    document.getElementById('btnRomance')?.classList.toggle('near-glow', distPartner < 4.0);

    const t = vwConfig.texts || DEFAULT_VW_TEXTS;
    const isOnTerrace = myState.z < -13.0;

    // دکمه فانوس آرزو در هدر بالا فقط وقتی روی تراس ماه هستیم نمایش داده شود
    const hudLanternBtn = document.getElementById('hudLanternBtn');
    if (hudLanternBtn) {
        hudLanternBtn.style.display = isOnTerrace ? 'inline-flex' : 'none';
    }

    if (isOnTerrace && !lanternCeremony && !coupleAnim && !teaseAnim && !romanceAnim) {
        actions.push({
            key: 'terrace_lantern',
            cls: 'gold',
            html: `<i class="fa-solid fa-fire-flame-curved"></i><span>${escapeHtml(t.lanternActionBtn || 'فانوس آرزو')}</span>`,
            onClick: 'openLanternModal()'
        });
    }

    const distBench = Math.hypot(myState.x - benchPos.x, myState.z - benchPos.z);
    if (distBench < 2.8 || myState.sitting) {
        actions.push({
            key: myState.sitting ? 'stand' : 'sit',
            cls: 'white',
            html: myState.sitting
                ? `<i class="fa-solid fa-person-walking"></i><span>${escapeHtml(t.benchStandText || 'بلند شدن از نیمکت')}</span>`
                : `<i class="fa-solid fa-moon"></i><span>${escapeHtml(t.benchSitText || 'نشستن روی نیمکت زیر ماه')}</span>`,
            onClick: 'toggleSitOnBench()'
        });
    }

    const distLectern = Math.hypot(myState.x - lecternPos.x, myState.z - lecternPos.z);
    if (distLectern < 2.4) {
        actions.push({
            key: 'lectern',
            cls: 'white',
            html: `<i class="fa-solid fa-book-open"></i><span>${escapeHtml(t.memoriesTitle || 'دفترچه خاطرات موزه')}</span>`,
            onClick: 'openWorldMemoriesModal()'
        });
    }

    const distDoor = Math.hypot(myState.x - 0, myState.z - WALL_DOOR_Z);
    if (distDoor < 3.3 && !romanceAnim && !teaseAnim && !coupleAnim) {
        actions.push({
            key: 'world_door',
            cls: 'gold',
            html: `<i class="fa-solid fa-door-closed"></i><span>${escapeHtml(t.doorTitle || 'به زودی باز میشه...')}</span>`,
            onClick: 'interactWithWorldDoor()'
        });
    }



    let nearestFrame = null;
    let nearestDist = 3.2;
    for (const f of wallFrames) {
        if (!f.data) continue;
        const d = Math.hypot(myState.x - f.pos.x, myState.z - f.pos.z);
        if (d < nearestDist) {
            nearestDist = d;
            nearestFrame = f;
        }
    }
    if (nearestFrame) {
        actions.push({
            key: 'art_' + nearestFrame.index,
            cls: 'white',
            html: `<i class="fa-regular fa-image"></i><span>دیدن «${escapeHtml((nearestFrame.data.title || 'تابلو').slice(0, 16))}»</span>`,
            onClick: `openArtworkModal(${nearestFrame.index})`
        });
    }

    const tpTxt = document.getElementById('teleportAreaText');
    if (tpTxt) {
        const t = vwConfig.texts || DEFAULT_VW_TEXTS;
        tpTxt.textContent = (myState.z < -13) ? (t.museumBtn || 'سالن موزه') : (t.terraceBtn || 'تراس ماه');
    }

    const sig = actions.map(a => a.key).join('|');
    if (sig === lastContextSignature) return;
    lastContextSignature = sig;
    bar.innerHTML = actions.map(a =>
        `<button type="button" class="context-pill-btn ${a.cls}" onclick="${a.onClick}">${a.html}</button>`
    ).join('');
}

// ==================== حلقه اصلی رندر ۶۰ فریم ====================
function animateLoop() {
    requestAnimationFrame(animateLoop);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    const nowPerf = performance.now();

    // ۱. اجرای مراسم فانوس آرزو، کتک‌کاری پارمیس، بغل/بوس، یا کنترل عادی حرکت
    if (lanternCeremony) {
        updateLanternCeremony(nowPerf);
    } else if (romanceAnim) {
        updateRomanceAnim(nowPerf);
    } else if (teaseAnim) {
        updateTeaseAnim(nowPerf);
    } else if (coupleAnim) {
        updateChoreographedInteraction(nowPerf);
    } else {
        let inX = joyInput.x;
        let inY = joyInput.y;
        if (keyState['KeyA'] || keyState['ArrowLeft']) inX -= 1;
        if (keyState['KeyD'] || keyState['ArrowRight']) inX += 1;
        if (keyState['KeyW'] || keyState['ArrowUp']) inY -= 1;
        if (keyState['KeyS'] || keyState['ArrowDown']) inY += 1;

        const mag = Math.hypot(inX, inY);
        const speed = 4.5;

        if (mag > 0.08) {
            if (myState.sitting) myState.sitting = false;

            // در حالت دست‌دردست: هر کسی جوی‌استیکش رو تکون بده بلافاصله لیدر میشه و نفر دوم دقیقاً کنار دستش میاد!
            if (myState.holdingHands && !myState.isLeader) {
                const nextSeq = Date.now();
                myState.isLeader = true;
                myState.handLeaderSeq = nextSeq;
                partnerState.isLeader = false;
                partnerState.handLeaderSeq = nextSeq;
                broadcastEvent('hold_hands_sync', {
                    active: true,
                    leader: currentUser,
                    seq: nextSeq,
                    silent: true,
                    x: myState.x,
                    z: myState.z,
                    rotY: myState.rotY
                });
            }

            const nx = inX / Math.max(1, mag);
            const ny = inY / Math.max(1, mag);

            const forwardX = -Math.sin(camYaw);
            const forwardZ = -Math.cos(camYaw);
            const rightX = Math.cos(camYaw);
            const rightZ = -Math.sin(camYaw);

            const moveX = (rightX * nx + forwardX * (-ny)) * speed * dt;
            const moveZ = (rightZ * nx + forwardZ * (-ny)) * speed * dt;

            const clamped = clampWorldPosition(myState.x + moveX, myState.z + moveZ, { checkPartner: !myState.holdingHands });
            myState.x = clamped.x;
            myState.z = clamped.z;
            myState.rotY = lerpAngle(myState.rotY, Math.atan2(moveX, moveZ), Math.min(1, dt * 16));
            myState.moving = true;

            if (myState.holdingHands && myState.isLeader) {
                const pClamped = computeHandPartnerPos(myState.x, myState.z, myState.rotY, currentUser);
                partnerState.targetX = pClamped.x;
                partnerState.targetZ = pClamped.z;
                partnerState.targetRotY = myState.rotY;
                partnerState.moving = true;
            }
            broadcastMyAvatarState(false);
        } else {
            if (myState.moving && (!myState.holdingHands || myState.isLeader)) {
                myState.moving = false;
                broadcastMyAvatarState(true);
            }
            if (myState.holdingHands && myState.isLeader) {
                const pClamped = computeHandPartnerPos(myState.x, myState.z, myState.rotY, currentUser);
                partnerState.targetX = pClamped.x;
                partnerState.targetZ = pClamped.z;
                partnerState.targetRotY = myState.rotY;
                partnerState.moving = false;
            } else if (!partnerState.online) {
                partnerState.moving = false;
            }
        }

        // اگر الان نفر دوم (فالوور) هستم، نرم و چسبیده کنار دست لیدر حرکت کن!
        if (myState.holdingHands && !myState.isLeader && partnerState.online) {
            const desired = computeHandPartnerPos(partnerState.x, partnerState.z, partnerState.rotY, partnerName);
            myState.x += (desired.x - myState.x) * Math.min(1, dt * 14);
            myState.z += (desired.z - myState.z) * Math.min(1, dt * 14);
            myState.rotY = lerpAngle(myState.rotY, partnerState.rotY, Math.min(1, dt * 16));
            myState.moving = partnerState.moving;
        }
    }

    // ۲. هموارسازی حرکت آواتار پارتنر (سریع‌تر در حالت دست‌دردست تا هیچ فاصله‌ای نیفته!)
    if (!teaseAnim && !romanceAnim && ((!coupleAnim && !lanternCeremony) || partnerState.online)) {
        const lerpRate = myState.holdingHands ? 15 : 9;
        partnerState.x += (partnerState.targetX - partnerState.x) * Math.min(1, dt * lerpRate);
        partnerState.z += (partnerState.targetZ - partnerState.z) * Math.min(1, dt * lerpRate);
        partnerState.rotY = lerpAngle(partnerState.rotY, partnerState.targetRotY, Math.min(1, dt * (lerpRate + 2)));
    }

    if (partnerState.online && Date.now() - partnerState.lastSeenMs > 9500) {
        partnerState.online = false;
        updatePartnerHudStatus();
    }

    // ۳. انیمیشن قلب‌های پروازی سه‌بعدی
    for (let i = flyingHearts.length - 1; i >= 0; i--) {
        const fh = flyingHearts[i];
        const k = (nowPerf - fh.startTime) / fh.duration;
        if (k >= 1) {
            scene.remove(fh.mesh);
            if (typeof fh.onArrive === 'function') fh.onArrive();
            flyingHearts.splice(i, 1);
            continue;
        }
        const sk = smoothstep(k);
        fh.mesh.position.lerpVectors(fh.from, fh.to, sk);
        fh.mesh.position.y += Math.sin(k * Math.PI) * 0.85;
        fh.mesh.rotation.y += dt * 4.5;
        const pulse = 0.24 + Math.sin(k * Math.PI) * 0.14;
        fh.mesh.scale.setScalar(pulse);
    }

    // ۳.۵ انیمیشن ذرات کاملاً سه‌بعدی (قلب‌ها، ستاره‌ها و هاله نور)
    for (let i = fx3DParticles.length - 1; i >= 0; i--) {
        const p = fx3DParticles[i];
        const age = nowPerf - p.startTime;
        if (age < 0) continue;
        const k = age / p.duration;
        if (k >= 1) {
            scene.remove(p.mesh);
            fx3DParticles.splice(i, 1);
            continue;
        }
        if (p.kind === 'ring') {
            const sc = 0.7 + smoothstep(k) * 2.2;
            p.mesh.scale.setScalar(sc);
            p.mat.opacity = 0.55 * (1 - k);
        } else {
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            p.mesh.rotation.y += p.spinY * dt;
            const scaleEnv = k < 0.2 ? (k / 0.2) : (1 - (k - 0.2) / 0.8);
            p.mesh.scale.setScalar(Math.max(0.001, p.baseScale * scaleEnv));
        }
    }

    // ۴. انیمیشن آواتارها، تندیس مرکزی و فانوس‌ها
    animateAvatar(myAvatar, myState, elapsed, false);
    animateAvatar(partnerAvatar, partnerState, elapsed, true);

    if (pedestalSculpture) {
        pedestalSculpture.rotation.y = elapsed * 0.52;
        pedestalSculpture.position.y = 2.22 + Math.sin(elapsed * 2) * 0.06;
    }

    updatePedestalCounterCanvas();

    // پرواز یک‌باره هر فانوس به سمت آسمان شب و محو شدن تدریجی در دوردست (بدون هیچ تکراری!)
    for (let i = lanternMeshes.length - 1; i >= 0; i--) {
        const item = lanternMeshes[i];
        item.group.position.y += item.speed * dt;
        item.group.position.z += (item.driftZ || -0.18) * dt;
        item.group.position.x = item.baseX + Math.sin(elapsed * 0.85 + item.phase) * 0.45;
        if (item.wishTagPivot) {
            item.wishTagPivot.rotation.z = Math.sin(elapsed * 2.2 + item.phase) * 0.08;
        }
        if (item.group.position.y > 24) {
            const fadeK = Math.max(0, 1 - (item.group.position.y - 24) / 10);
            item.group.scale.setScalar(Math.max(0.01, fadeK));
            if (item.built) {
                item.built.bodyMat.opacity = 0.94 * fadeK;
                item.built.domeMat.opacity = 0.96 * fadeK;
                item.built.coreMat.opacity = 0.98 * fadeK;
                if (item.built.tagMat) item.built.tagMat.opacity = fadeK;
            }
            if (fadeK <= 0.01) {
                scene.remove(item.group);
                lanternMeshes.splice(i, 1);
            }
        }
    }

    // ۵. نور محیط متعادل بین سالن سفید و تراس شبانه
    const terraceBlend = Math.max(0, Math.min(1, (-11.5 - myState.z) / 5.5));
    const bgR = 0.93 * (1 - terraceBlend) + 0.06 * terraceBlend;
    const bgG = 0.94 * (1 - terraceBlend) + 0.08 * terraceBlend;
    const bgB = 0.97 * (1 - terraceBlend) + 0.16 * terraceBlend;
    scene.background.setRGB(bgR, bgG, bgB);
    scene.fog.color.setRGB(bgR, bgG, bgB);
    hemiLight.intensity = 0.66 * (1 - terraceBlend) + 0.48 * terraceBlend;
    dirLight.intensity = 0.48 * (1 - terraceBlend) + 0.22 * terraceBlend;

    // ۶. دوربین سوم‌شخص نرم + امکان نگاه کردن کامل به آسمان، ماه و فانوس‌ها در تراس!
    const activeDist = lanternCeremony
        ? 3.9
        : (romanceAnim
            ? (romanceAnim.moveType === 'orbit_around' ? Math.max(4.4, Math.min(camDistance, 5.2)) : Math.min(camDistance, 3.5))
            : (teaseAnim ? Math.min(camDistance, 3.6) : (coupleAnim ? Math.min(camDistance, 3.4) : camDistance)));
    const lookX = lanternCeremony
        ? lanternCeremony.baseX
        : (romanceAnim ? (romanceAnim.moveType === 'orbit_around' ? romanceAnim.centerX : romanceAnim.midX) : (teaseAnim ? teaseAnim.midX : (coupleAnim ? coupleAnim.midX : myState.x)));
    const lookZ = lanternCeremony
        ? (lanternCeremony.baseZ - 0.25)
        : (romanceAnim ? (romanceAnim.moveType === 'orbit_around' ? romanceAnim.centerZ : romanceAnim.midZ) : (teaseAnim ? teaseAnim.midZ : (coupleAnim ? coupleAnim.midZ : myState.z)));
    const baseLookY = lanternCeremony ? 1.55 : (myState.sitting ? (currentUser === 'مهدی' ? 1.34 : 1.24) : (1.48 * getAvatarHeightScale(currentUser)));

    // وقتی کاربر دوربین را پایین می‌آورد (camPitch < 0) تا به آسمان نگاه کند، زاویه دید به نرمی رو به آسمان و ماه بالا می‌رود
    const skyUpBoost = camPitch < 0 ? (-camPitch * 6.2) : 0;
    const targetLook = new THREE.Vector3(lookX, baseLookY + skyUpBoost, lookZ);

    let camX = lookX + Math.sin(camYaw) * Math.cos(camPitch) * activeDist;
    let camY = baseLookY + Math.sin(camPitch) * activeDist + 0.35;
    let camZ = lookZ + Math.cos(camYaw) * Math.cos(camPitch) * activeDist;

    // جلوگیری از رفتن دوربین زیر زمین
    camY = Math.max(0.55, camY);

    // جلوگیری از بیرون رفتن دوربین از دیوارهای موزه
    if (myState.z > -12.5) {
        camX = Math.max(-10.4, Math.min(10.4, camX));
        camZ = Math.min(12.4, camZ);
        camY = Math.min(6.2, camY);
    }

    camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 8));
    if (nowPerf < camShakeUntil) {
        const shakeRemain = Math.max(0, (camShakeUntil - nowPerf) / 220);
        const amp = camShakeIntensity * Math.min(1, shakeRemain);
        camera.position.x += (Math.random() - 0.5) * amp * 2;
        camera.position.y += (Math.random() - 0.5) * amp * 1.5;
    } else {
        camShakeIntensity = 0;
    }
    camera.lookAt(targetLook);

    renderer.render(scene, camera);

    projectTagToScreen(myAvatar, 'myAvatarTag');
    projectTagToScreen(partnerAvatar, 'partnerAvatarTag');
    updateContextualActions();
}


// ==================== تشخیص و هدایت به حالت افقی روی موبایل ====================
function syncMobileOrientationGuard() {
    const overlay = document.getElementById('rotatePhoneOverlay');
    if (!overlay) return;
    const isPortraitMobile = (window.innerHeight > window.innerWidth) && (window.innerWidth < 900);
    overlay.classList.toggle('active', isPortraitMobile);
    overlay.setAttribute('aria-hidden', isPortraitMobile ? 'false' : 'true');
    if (camera && renderer) {
        camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
}

window.addEventListener('orientationchange', () => {
    setTimeout(syncMobileOrientationGuard, 120);
    setTimeout(syncMobileOrientationGuard, 350);
});

// ==================== راه‌اندازی دنیای مجازی ====================
async function bootVirtualWorld() {
    if (typeof window.THREE === 'undefined') {
        await new Promise(r => setTimeout(r, 900));
    }
    if (typeof window.THREE === 'undefined') {
        document.getElementById('worldLoaderText').textContent = 'خطا در اتصال به کتابخانه 3D — اینترنتت رو چک کن و رفرش بزن.';
        return;
    }

    const canvas = document.getElementById('worldCanvas');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf0f6);
    scene.fog = new THREE.Fog(0xedf0f6, 28, 82);

    camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 140);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);

    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();
    pointerVec = new THREE.Vector2();

    buildWhiteMuseumAndTerrace();

    myAvatar = createAvatarMesh(currentUser, DEFAULT_OUTFITS[currentUser]);
    partnerAvatar = createAvatarMesh(partnerName, DEFAULT_OUTFITS[partnerName]);
    scene.add(myAvatar.root);
    scene.add(partnerAvatar.root);

    document.getElementById('myAvatarNamePill').textContent = currentUser;
    updatePartnerHudStatus();

    setupControls();
    syncMobileOrientationGuard();
    try {
        if (window.innerWidth < 900 && screen.orientation && typeof screen.orientation.lock === 'function') {
            screen.orientation.lock('landscape').catch(() => {});
        }
    } catch (e) {}
    window.addEventListener('resize', syncMobileOrientationGuard);

    try {
        await getDb();
        const [settingsRes, memRows] = await Promise.all([
            sb.from('app_settings').select('config').eq('id', 'global').maybeSingle(),
            fetchAllRows('memories', 'created_at', false)
        ]);
        if (settingsRes.data && settingsRes.data.config) {
            globalAppConfig = settingsRes.data.config;
            if (settingsRes.data.config.virtualWorld) {
                applyVirtualWorldData(settingsRes.data.config.virtualWorld);
            }
        }
        cachedMemoriesList = Array.isArray(memRows) ? memRows : [];
        setupWorldRealtime();

        setInterval(() => {
            if (document.visibilityState === 'visible') {
                broadcastMyAvatarState(true);
            }
        }, 2500);
    } catch (err) {
        console.error('World init DB warning:', err);
    }

    animateLoop();

    setTimeout(() => {
        document.getElementById('worldLoadingVeil')?.classList.add('hidden');
        showWorldToast(vwConfig.texts?.welcomeText || DEFAULT_VW_TEXTS.welcomeText);
    }, 420);
}

window.addEventListener('beforeunload', () => {
    if (worldChannel && isChannelSubscribed) {
        broadcastEvent('player_leave', { user: currentUser });
    }
});

bootVirtualWorld();
