// ==================== اتصال ماژولار به دیتابیس (بدون کدهای اتصال در فایل اصلی) ====================
import {
    getSupabaseSync,
    ensureSupabaseReady,
    patchUserKeepalive,
    fetchAllRows,
    upsertUserFields
} from './db.js';

let sb = getSupabaseSync();
let isRealtimeConnected = false;
let fallbackSyncTimer = null;
let soundsLoaded = false;
let fullMessagesArchiveLoaded = false;

async function getDb() {
    if (!sb) sb = await ensureSupabaseReady();
    return sb;
}

// ==================== پاکسازی سبک و هدفمند بنرهای تزریقی (بدون حذف مدال‌ها و پنل‌های جدید) ====================
function removeInjectedBanners() {
    document.querySelectorAll('a[href*="netlify"]:not(.square-card), iframe[src*="netlify"], [id*="netlify"], [class*="netlify"], div[data-netlify-deploy-drawer]').forEach(el => {
        el.remove();
    });
}
window.addEventListener('DOMContentLoaded', removeInjectedBanners);

function isMissingRpcError(err) {
    if (!err) return false;
    const code = String(err.code || '');
    const msg = String(err.message || '');
    return code === 'PGRST202' || code === '42883' || msg.includes('Could not find the function');
}

// ==================== قفل هوشمند صفحه و کیبورد برای iOS و Android ====================
function syncViewport() {
    const vv = window.visualViewport;
    if (vv && window.innerWidth <= 500) {
        if (window.scrollY !== 0 || window.scrollX !== 0) {
            window.scrollTo(0, 0);
        }
        document.documentElement.style.setProperty('--vv-height', `${vv.height}px`);
        document.documentElement.style.setProperty('--vv-top', `${vv.offsetTop}px`);
        const isKeyboardOpen = (window.innerHeight - vv.height) > 110;
        document.body.classList.toggle('keyboard-open', isKeyboardOpen);
    } else {
        document.documentElement.style.setProperty('--vv-height', '100dvh');
        document.documentElement.style.setProperty('--vv-top', '0px');
        document.body.classList.remove('keyboard-open');
    }
    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages && document.getElementById('chatScreen')?.style.display === 'flex' && !isSearchOpen) {
        const distFromBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight;
        if (distFromBottom < 180) {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    }
}

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewport);
    window.visualViewport.addEventListener('scroll', syncViewport);
}
window.addEventListener('resize', syncViewport);
window.addEventListener('scroll', () => {
    if (window.innerWidth <= 500 && (window.scrollY !== 0 || window.scrollX !== 0)) {
        window.scrollTo(0, 0);
    }
    syncViewport();
}, { passive: true });
syncViewport();

// ==================== توابع کمکی دیتابیس Supabase ====================
function generateDocId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

function parseIsoDate(isoStr) {
    if (!isoStr) return null;
    const d = new Date(isoStr);
    return isNaN(d.getTime()) ? null : d;
}

// توابع fetchAllRows و upsertUserFields از فایل مستقل db.js ایمپورت شده‌اند

function mapUserRow(r) {
    if (!r) return null;
    return {
        username: r.username,
        isOnline: Boolean(r.is_online),
        isTyping: Boolean(r.is_typing),
        inDrawGame: Boolean(r.in_draw_game),
        lastSeen: parseIsoDate(r.last_seen),
        profilePic: r.profile_pic || null,
        bio: r.bio ?? '',
        sounds: (r.sounds !== undefined) ? (r.sounds && typeof r.sounds === 'object' ? r.sounds : {}) : undefined,
        mood: r.mood && typeof r.mood === 'object' ? r.mood : {}
    };
}

function mapMessageRow(r) {
    return {
        id: r.id,
        text: r.text ?? '',
        sender: r.sender ?? '',
        seen: Boolean(r.seen),
        liked: Boolean(r.liked),
        edited: Boolean(r.edited),
        replyTo: r.reply_to || null,
        msgType: r.msg_type || 'text',
        mediaUrl: r.media_url || null,
        createdAt: r.created_at || new Date().toISOString(),
        dateObj: parseIsoDate(r.created_at) || new Date()
    };
}

function mapMemoryRow(r) {
    return {
        id: r.id,
        title: r.title ?? '',
        text: r.text ?? '',
        author: r.author ?? '',
        dateString: r.date_string ?? '',
        edited: Boolean(r.edited),
        createdAt: r.created_at || new Date().toISOString(),
        dateObj: parseIsoDate(r.created_at)
    };
}

function mapTodoRow(r) {
    return {
        id: r.id,
        title: r.title ?? '',
        createdBy: r.created_by ?? '',
        items: Array.isArray(r.items) ? r.items : [],
        createdAt: r.created_at || new Date().toISOString()
    };
}

function mapInstaRow(r) {
    return {
        id: r.id,
        imageUrl: r.image_url ?? '',
        mediaItems: Array.isArray(r.media_items) ? r.media_items : [],
        caption: r.caption ?? '',
        author: r.author ?? '',
        dateString: r.date_string ?? '',
        likes: Array.isArray(r.likes) ? r.likes : [],
        comments: Array.isArray(r.comments) ? r.comments : [],
        createdAt: r.created_at || new Date().toISOString(),
        dateObj: parseIsoDate(r.created_at)
    };
}

function mapStudyTaskRow(r) {
    return {
        id: r.id,
        title: r.title ?? '',
        day: r.day ?? 'شنبه',
        duration: r.duration ?? '',
        done: Boolean(r.done),
        addedBy: r.added_by ?? '',
        createdAt: r.created_at || new Date().toISOString()
    };
}

function mapStudyExamRow(r) {
    return {
        id: r.id,
        title: r.title ?? '',
        examDate: r.exam_date ?? '',
        topic: r.topic ?? '',
        done: Boolean(r.done),
        addedBy: r.added_by ?? '',
        createdAt: r.created_at || new Date().toISOString()
    };
}

// ==================== اطلاعات کاربران و متغیرهای سراسری ====================
const usersDB = {
    "مهدی": { pass: "1234" },
    "پارمیس": { pass: "4321" }
};

// آواتار پیش‌فرض مینیمال و روشن (SVG)
const defaultAvatarSVG = "data:image/svg+xml;utf8," + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <defs>
            <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#e0e7ff"/>
                <stop offset="100%" stop-color="#c7d2fe"/>
            </linearGradient>
        </defs>
        <rect width="100" height="100" fill="url(#g)"/>
        <circle cx="50" cy="38" r="18" fill="#4f46e5"/>
        <path d="M22 86 C22 65 78 65 78 86" fill="#4f46e5"/>
    </svg>
`);

let currentUser = localStorage.getItem('chatUsername');
let activeScreen = 'home'; // 'home' | 'chat'
let unreadDocsIds = [];
let isInitialMessagesLoad = true;
let isInitialInstaLoad = true;
let soundEnabled = localStorage.getItem('chatSoundEnabled') !== 'false';
let cachedMessages = new Map(); // id -> data
let notifiedMessageIds = new Set();
let notifiedInstaIds = new Set();
let appRealtimeChannel = null;
let appInitialized = false;

// متغیرهای نسخه ۱۳: انتخاب چندتایی، ویرایش و جستجو
let isSelectionMode = false;
let selectedMsgIds = new Set();
let editingMessage = null; // { id, text }
let replyingTo = null; // { id, sender, text }
let isSearchOpen = false;
let searchMatches = []; // آرایه آیدی پیام‌های منطبق
let currentSearchIndex = -1;

const loginScreen = document.getElementById('loginScreen');
const appContainer = document.getElementById('appContainer');
const homeScreen = document.getElementById('homeScreen');
const chatScreen = document.getElementById('chatScreen');

let myProfileData = { pic: `url("${defaultAvatarSVG}")`, bio: "", sounds: {}, hasCustomPic: false };
let partnerProfileData = { pic: `url("${defaultAvatarSVG}")`, bio: "", sounds: {} };

// ساخت لیست ایموجی‌ها
const emojiList = ['😂','🫂','🫠','💙','✨','🥹','🤍','🥺','🫣','😭','🤣','🤭','🩵','🫀','🪼','🦋','🕊','🫧','🍓','💎','🙄','😌','💕','🎀','😚','🥲','🫶','♥️','👑','🍫'];
const emojiPane = document.getElementById('pane-emoji');
if (emojiPane) {
    emojiPane.innerHTML = emojiList.map(e => `<button class="emoji-item" type="button" onclick="insertEmoji('${e}')">${e}</button>`).join('');
}

// ==================== باز کردن وب‌سایت دنیای پارمیس ====================
window.openParmisWorld = function() {
    window.open('https://parmisdars25.github.io/parmisworld/', '_blank', 'noopener,noreferrer');
};

// ==================== فرمت‌دهی هوشمند تاریخ برای جداکننده پیام‌ها ====================
function getDateKey(dateObj) {
    if (!dateObj) return 'unknown';
    return `${dateObj.getFullYear()}-${dateObj.getMonth() + 1}-${dateObj.getDate()}`;
}

function formatDateSeparatorLabel(dateObj) {
    if (!dateObj) return 'ایمروز';
    const now = new Date();
    const todayKey = getDateKey(now);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayKey = getDateKey(yesterday);
    const msgKey = getDateKey(dateObj);

    if (msgKey === todayKey) return 'ایمروز';
    if (msgKey === yesterdayKey) return 'دیروز';

    try {
        const options = { day: 'numeric', month: 'long' };
        if (dateObj.getFullYear() !== now.getFullYear()) {
            options.year = 'numeric';
        }
        return new Intl.DateTimeFormat('fa-IR', options).format(dateObj);
    } catch (e) {
        return dateObj.toLocaleDateString('fa-IR');
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

// ==================== سیستم هوشمند تشخیص کلمات جادویی و پخش صدا ====================
const magicRules = [
    { key: 'magic_fereshteh', phrases: ['فرشته کوچولوی من'] },
    { key: 'magic_doostet_daram', phrases: ['دوستت دارم', 'دوست دارم'] },
    { key: 'magic_asheghetam', phrases: ['عاشقتم'] },
    { key: 'magic_ghalbe_mania', phrases: ['قلب منیا', 'قلب منی'] },
    { key: 'magic_nafase_mania', phrases: ['نفس منیا', 'نفس منی'] },
    { key: 'magic_cute', phrases: ['کیوت'] }
];

function detectMagicKey(text) {
    if (!text) return null;
    const clean = text.trim();
    for (const rule of magicRules) {
        for (const phrase of rule.phrases) {
            if (clean.includes(phrase)) {
                return rule.key;
            }
        }
    }
    return null;
}

let currentAudioObj = null;
window.playBase64Audio = function(base64Str) {
    if (!base64Str) return;
    try {
        if (currentAudioObj) {
            currentAudioObj.pause();
            currentAudioObj.currentTime = 0;
        }
        currentAudioObj = new Audio(base64Str);
        currentAudioObj.play().catch(err => {
            console.warn("پخش خودکار نیازمند تعامل اولیه با صفحه است:", err);
        });
    } catch (e) {
        console.error("Audio Play Error:", e);
    }
};

window.playMessageVoiceEffect = function(senderName, text, isAutoTrigger = false) {
    if (isAutoTrigger && !soundEnabled) return;

    const targetSounds = (senderName === currentUser) ? myProfileData.sounds : partnerProfileData.sounds;
    if (!targetSounds) return;

    const magicKey = detectMagicKey(text);
    if (magicKey && targetSounds[magicKey]) {
        window.playBase64Audio(targetSounds[magicKey]);
        return;
    }

    const randomList = targetSounds.randomSounds;
    if (Array.isArray(randomList) && randomList.length > 0) {
        const randomIndex = Math.floor(Math.random() * randomList.length);
        window.playBase64Audio(randomList[randomIndex]);
    }
};

window.toggleSoundMute = function() {
    soundEnabled = !soundEnabled;
    localStorage.setItem('chatSoundEnabled', soundEnabled);
    updateSoundIcon();
};

function updateSoundIcon() {
    const btn = document.getElementById('soundToggleBtn');
    if (!btn) return;
    if (soundEnabled) {
        btn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
        btn.classList.remove('muted');
        btn.title = "صداهامونن فعاله کلیک کن برا بی صداا موچ";
    } else {
        btn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
        btn.classList.add('muted');
        btn.title = "صداهامونن غیر فعاله کلیک کن برا باا صداا موچ";
    }
}

function triggerMagicVisualParticles() {
    const container = document.getElementById('appContainer');
    if (!container) return;
    const emojis = ['💙', '🫂', '🫠', '🦋', '♥️'];
    for (let i = 0; i < 12; i++) {
        const span = document.createElement('span');
        span.className = 'magic-particle';
        span.textContent = emojis[Math.floor(Math.random() * emojis.length)];
        span.style.left = (15 + Math.random() * 70) + '%';
        span.style.animationDelay = (Math.random() * 0.4) + 's';
        container.appendChild(span);
        setTimeout(() => span.remove(), 2200);
    }
}

// وضعیت آنلاین و تایپینگ (با پشتیبانی از keepalive هنگام بستن صفحه)
async function setOnlineStatus(isOnline, useKeepalive = false) {
    if (!currentUser) return;
    const payload = {
        is_online: isOnline,
        last_seen: new Date().toISOString()
    };
    if (!isOnline) {
        payload.is_typing = false;
    }
    if (useKeepalive) {
        patchUserKeepalive(currentUser, payload);
        return;
    }
    try {
        await upsertUserFields(currentUser, payload);
    } catch (error) {
        console.error(error);
    }
}

let lastSentTypingState = null;
async function setTypingStatus(isTyping) {
    if (!currentUser) return;
    if (lastSentTypingState === isTyping) return;
    lastSentTypingState = isTyping;
    try {
        await upsertUserFields(currentUser, { is_typing: isTyping });
    } catch (error) {}
}

window.addEventListener('beforeunload', () => setOnlineStatus(false, true));
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        setOnlineStatus(false, true);
    } else {
        setOnlineStatus(true);
        if (appInitialized) {
            updateRelationshipTimer();
            refreshAllDataSilently();
        }
    }
});

function handleLogin() {
    const userInp = document.getElementById('usernameInp').value.trim();
    const passInp = document.getElementById('passwordInp').value.trim();
    const errEl = document.getElementById('loginError');

    if (usersDB[userInp] && usersDB[userInp].pass === passInp) {
        errEl.style.opacity = '0';
        localStorage.setItem('chatUsername', userInp);
        currentUser = userInp;
        document.getElementById('passwordInp').blur();
        loginScreen.style.opacity = '0';
        setTimeout(() => {
            loginScreen.style.display = 'none';
            appContainer.style.display = 'flex';
            syncViewport();
            initApp();
        }, 250);
    } else {
        errEl.style.opacity = '1';
        const box = document.querySelector('.login-card');
        box.style.transform = 'translateX(-6px)';
        setTimeout(() => box.style.transform = 'translateX(6px)', 70);
        setTimeout(() => box.style.transform = 'translateX(0)', 140);
    }
}

document.getElementById('loginBtn').addEventListener('click', handleLogin);
document.getElementById('passwordInp').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleLogin();
});

// جابجایی بین صفحه هوم و چت
window.openChatView = function() {
    activeScreen = 'chat';
    homeScreen.style.display = 'none';
    chatScreen.style.display = 'flex';
    syncViewport();

    scrollToBottom(false);

    if (unreadDocsIds.length > 0) {
        const idsToMark = [...unreadDocsIds];
        unreadDocsIds = [];
        updateUnreadBadge(0);
        idsToMark.forEach(id => {
            const m = cachedMessages.get(id);
            if (m) m.seen = true;
        });
        sb.from('messages').update({ seen: true }).in('id', idsToMark).then(() => {}).catch(() => {});
    }
};

window.openHomeView = function() {
    activeScreen = 'home';
    setTypingStatus(false);
    exitSelectionMode();
    closeSearchBar();
    closeNotebookSheet();
    closeTodoSheet();
    if (window.closeInstaSheet) window.closeInstaSheet();
    if (window.closeStudySheet) window.closeStudySheet();
    if (window.closeInstaFullscreen) window.closeInstaFullscreen();
    document.getElementById('messageInput')?.blur();
    document.getElementById('emojiPanel').classList.remove('active');
    chatScreen.style.display = 'none';
    homeScreen.style.display = 'flex';
    syncViewport();
};

window.scrollToBottom = function(smooth = true) {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;
    chatMessages.scrollTo({
        top: chatMessages.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
    });
};

function updateUnreadBadge(count) {
    const badge = document.getElementById('homeUnreadBadge');
    if (!badge) return;
    if (count > 0) {
        badge.textContent = count > 99 ? '+99' : count;
        badge.style.display = 'inline-flex';
    } else {
        badge.style.display = 'none';
    }
}

// منوی سه نقطه
window.toggleMenu = function(e, menuId) {
    if (e) e.stopPropagation();
    const targetMenu = document.getElementById(menuId);
    document.querySelectorAll('.dropdown-content').forEach(m => {
        if (m.id !== menuId) m.classList.remove('show');
    });
    targetMenu.classList.toggle("show");
};

window.addEventListener('click', (event) => {
    if (!event.target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    }
    if (!event.target.closest('.chat-input-wrapper') && document.getElementById('emojiPanel').classList.contains('active')) {
        document.getElementById('emojiPanel').classList.remove('active');
    }
});

// ==================== سیستم جستجوی پیشرفته در چت ====================
window.openSearchBar = function() {
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    isSearchOpen = true;
    const bar = document.getElementById('chatSearchBar');
    bar.classList.add('active');
    const inp = document.getElementById('chatSearchInput');
    inp.value = '';
    document.getElementById('searchCounter').textContent = '';
    inp.focus();
};

window.closeSearchBar = function() {
    isSearchOpen = false;
    const bar = document.getElementById('chatSearchBar');
    if (bar) bar.classList.remove('active');
    const inp = document.getElementById('chatSearchInput');
    if (inp) {
        inp.value = '';
        inp.blur();
    }
    searchMatches = [];
    currentSearchIndex = -1;
    clearSearchHighlights();
};

function clearSearchHighlights() {
    document.querySelectorAll('.message-wrapper').forEach(w => {
        const docId = w.dataset.id;
        const msgData = cachedMessages.get(docId);
        const textEl = w.querySelector('.message-text');
        const msgEl = w.querySelector('.message');
        if (msgEl) msgEl.classList.remove('search-active-target');
        if (textEl && msgData) {
            textEl.textContent = msgData.text;
        }
    });
}

window.performChatSearch = function() {
    const queryStr = document.getElementById('chatSearchInput').value.trim();
    const counterEl = document.getElementById('searchCounter');
    clearSearchHighlights();
    searchMatches = [];
    currentSearchIndex = -1;

    if (!queryStr) {
        counterEl.textContent = '';
        return;
    }

    const escapedQuery = queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escapedQuery})`, 'gi');

    document.querySelectorAll('.message-wrapper').forEach(w => {
        const docId = w.dataset.id;
        const msgData = cachedMessages.get(docId);
        if (!msgData || !msgData.text) return;

        if (msgData.text.toLowerCase().includes(queryStr.toLowerCase())) {
            searchMatches.push(docId);
            const textEl = w.querySelector('.message-text');
            if (textEl) {
                const safeHtml = escapeHtml(msgData.text).replace(regex, '<mark class="search-mark">$1</mark>');
                textEl.innerHTML = safeHtml;
            }
        }
    });

    if (searchMatches.length > 0) {
        currentSearchIndex = searchMatches.length - 1;
        focusSearchMatch();
    } else {
        counterEl.textContent = 'بدون نتیجه';
    }
};

window.navigateSearch = function(direction) {
    if (searchMatches.length === 0) return;
    currentSearchIndex += direction;
    if (currentSearchIndex < 0) currentSearchIndex = searchMatches.length - 1;
    if (currentSearchIndex >= searchMatches.length) currentSearchIndex = 0;
    focusSearchMatch();
};

function focusSearchMatch() {
    const counterEl = document.getElementById('searchCounter');
    counterEl.textContent = `${searchMatches.length - currentSearchIndex} از ${searchMatches.length}`;

    document.querySelectorAll('.message.search-active-target').forEach(el => el.classList.remove('search-active-target'));
    const targetId = searchMatches[currentSearchIndex];
    const targetEl = document.getElementById(`msg-${targetId}`);
    if (targetEl) {
        targetEl.classList.add('search-active-target');
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// ==================== سیستم انتخاب گروهی و حذف چندتایی (Multi-Select) ====================
window.enterSelectionMode = function(initialMsgId = null) {
    document.getElementById('actionModal').classList.remove('active');
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    isSelectionMode = true;
    selectedMsgIds.clear();
    if (initialMsgId) {
        selectedMsgIds.add(initialMsgId);
    }
    chatScreen.classList.add('selection-mode');
    document.getElementById('selectionBar').classList.add('active');
    updateSelectionUI();
    if (navigator.vibrate) navigator.vibrate(30);
};

window.exitSelectionMode = function() {
    isSelectionMode = false;
    selectedMsgIds.clear();
    chatScreen.classList.remove('selection-mode');
    document.getElementById('selectionBar').classList.remove('active');
    document.querySelectorAll('.message-wrapper.selected').forEach(el => el.classList.remove('selected'));
};

window.toggleMessageSelection = function(docId) {
    if (!isSelectionMode) return;
    if (selectedMsgIds.has(docId)) {
        selectedMsgIds.delete(docId);
    } else {
        selectedMsgIds.add(docId);
    }
    if (navigator.vibrate) navigator.vibrate(15);
    updateSelectionUI();
};

function updateSelectionUI() {
    chatDomMap.forEach((entry, id) => {
        const isSel = selectedMsgIds.has(id);
        entry.wrapper.classList.toggle('selected', isSel);
        const data = cachedMessages.get(id);
        if (data) {
            const msgDateObj = data.dateObj || new Date();
            const timeString = msgDateObj.getHours().toString().padStart(2, '0') + ":" + msgDateObj.getMinutes().toString().padStart(2, '0');
            entry.signature = buildMessageSignature(data, data.sender === currentUser, isSel, timeString, detectMagicKey(data.text) !== null);
        }
    });
    const count = selectedMsgIds.size;
    document.getElementById('selectionCountText').textContent = count > 0 ? `${count} پیام انتخاب شده` : 'پیامی انتخاب نشده ';
    document.getElementById('bulkDeleteBtn').disabled = (count === 0);
    document.getElementById('bulkCopyBtn').disabled = (count === 0);
}

window.deleteSelectedMessages = async function() {
    const count = selectedMsgIds.size;
    if (count === 0) return;
    const btn = document.getElementById('bulkDeleteBtn');
    btn.disabled = true;
    const idsToDelete = Array.from(selectedMsgIds);
    exitSelectionMode();
    try {
        const { error } = await sb.from('messages').delete().in('id', idsToDelete);
        if (error) throw error;
        idsToDelete.forEach(id => cachedMessages.delete(id));
        renderChatMessages();
    } catch (err) {
        console.error(err);
        alert("خطا تو حذف برخی پیام‌ ها");
    }
};

window.copySelectedMessages = function() {
    if (selectedMsgIds.size === 0) return;
    const texts = [];
    document.querySelectorAll('.message-wrapper').forEach(w => {
        const id = w.dataset.id;
        if (selectedMsgIds.has(id)) {
            const data = cachedMessages.get(id);
            if (data && data.text) texts.push(data.text);
        }
    });
    navigator.clipboard.writeText(texts.join('\n')).catch(()=>{});
    exitSelectionMode();
};

// تنظیمات پروفایل من
window.openSettings = function() {
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    document.getElementById('settingsName').textContent = currentUser;
    document.getElementById('settingsBioInput').value = myProfileData.bio || "";
    document.getElementById('settingsProfilePic').style.backgroundImage = myProfileData.pic;
    const removeBtn = document.getElementById('removeProfilePicBtn');
    if (removeBtn) removeBtn.style.display = myProfileData.hasCustomPic ? 'inline-flex' : 'none';
    document.getElementById('settingsModal').classList.add('active');
};
window.closeSettings = function() { document.getElementById('settingsModal').classList.remove('active'); };
window.logout = function() {
    setOnlineStatus(false, true);
    localStorage.removeItem('chatUsername');
    location.reload();
};

// حذف تصویر پروفایل و بازگشت به آواتار پیش‌فرض
window.removeProfilePic = async function() {
    const removeBtn = document.getElementById('removeProfilePicBtn');
    const picDiv = document.getElementById('settingsProfilePic');
    if (removeBtn) removeBtn.disabled = true;
    picDiv.innerHTML = '<div class="avatar-loader"><i class="fa-solid fa-circle-notch fa-spin"></i></div>';
    try {
        await upsertUserFields(currentUser, { profile_pic: null });
        myProfileData.pic = `url("${defaultAvatarSVG}")`;
        myProfileData.hasCustomPic = false;
        picDiv.style.backgroundImage = myProfileData.pic;
        document.getElementById('homeMyAvatar').style.backgroundImage = myProfileData.pic;
        document.getElementById('fileInput').value = '';
        if (removeBtn) removeBtn.style.display = 'none';
        if (window.refreshInstaAvatars) window.refreshInstaAvatars();
    } catch (e) {
        alert("خطا در حذف تصویر پروفایل.");
    } finally {
        picDiv.innerHTML = '';
        if (removeBtn) removeBtn.disabled = false;
    }
};

window.saveBio = async function() {
    const newBio = document.getElementById('settingsBioInput').value.trim();
    const btn = document.getElementById('saveBioBtn');
    const origText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> در حال ذخیرههه...';
    btn.disabled = true;
    try {
        await upsertUserFields(currentUser, { bio: newBio });
        myProfileData.bio = newBio;
        btn.innerHTML = '<i class="fa-solid fa-check"></i> ذخیره شددددددد';
        btn.style.background = '#10b981';
        setTimeout(() => {
            btn.innerHTML = origText;
            btn.style.background = '';
            btn.disabled = false;
        }, 1800);
    } catch(e) {
        btn.innerHTML = 'خطا در ذخیره';
        btn.disabled = false;
    }
};

// آپلود عکس پروفایل Base64
document.getElementById('settingsProfilePic').addEventListener('click', () => document.getElementById('fileInput').click());
document.getElementById('fileInput').addEventListener('change', function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const picDiv = document.getElementById('settingsProfilePic');
    const originalBg = picDiv.style.backgroundImage;
    picDiv.innerHTML = '<div class="avatar-loader"><i class="fa-solid fa-circle-notch fa-spin"></i></div>';

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX = 240;
            let width = img.width; let height = img.height;
            if (width > height) { if (width > MAX) { height *= MAX / width; width = MAX; } }
            else { if (height > MAX) { width *= MAX / height; height = MAX; } }
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

            upsertUserFields(currentUser, { profile_pic: dataUrl })
                .then(() => {
                    picDiv.innerHTML = '';
                    myProfileData.pic = `url(${dataUrl})`;
                    myProfileData.hasCustomPic = true;
                    picDiv.style.backgroundImage = myProfileData.pic;
                    document.getElementById('homeMyAvatar').style.backgroundImage = myProfileData.pic;
                    const removeBtn = document.getElementById('removeProfilePicBtn');
                    if (removeBtn) removeBtn.style.display = 'inline-flex';
                    if (window.refreshInstaAvatars) window.refreshInstaAvatars();
                })
                .catch(() => {
                    alert("خطا در آپلود تصویر.");
                    picDiv.innerHTML = '';
                    picDiv.style.backgroundImage = originalBg;
                });
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
});

// پروفایل پارتنر
window.openPartnerProfile = function() {
    let partnerName = (currentUser === "مهدی") ? "پارمیس" : "مهدی";
    document.getElementById('partnerProfileName').textContent = partnerName;
    document.getElementById('partnerProfileBio').textContent = partnerProfileData.bio || "بیووو نذاشتمم";
    document.getElementById('partnerProfilePic').style.backgroundImage = partnerProfileData.pic;
    document.getElementById('partnerProfileModal').classList.add('active');
};
window.closePartnerProfile = function() { document.getElementById('partnerProfileModal').classList.remove('active'); };

// پنل ایموجی
window.toggleEmojiPanel = function(e) {
    if (e) e.stopPropagation();
    const panel = document.getElementById('emojiPanel');
    panel.classList.toggle('active');
    if (panel.classList.contains('active')) {
        window.switchEmojiTab('emoji');
    }
};

window.switchEmojiTab = function(tabName) {
    document.querySelectorAll('.emoji-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.emoji-content-pane').forEach(p => p.classList.remove('active'));
    document.getElementById('btn-' + tabName).classList.add('active');
    document.getElementById('pane-' + tabName).classList.add('active');
};

window.insertEmoji = function(emoji) {
    const inp = document.getElementById('messageInput');
    inp.value += emoji;
    inp.focus();
};

// ==================== اکشن‌های پیام: ریپلای، ویرایش، انتخاب چندتایی ====================
let selectedMessageId = null;
let selectedMessageLiked = false;
const actionModal = document.getElementById('actionModal');
const replyPreview = document.getElementById('replyPreview');

window.triggerReply = function(id, sender, text) {
    if (isSelectionMode) return;
    editingMessage = null;
    replyingTo = { id, sender, text };
    document.getElementById('replyPreviewIcon').className = 'fa-solid fa-reply reply-mode-icon';
    document.getElementById('replyPreviewSender').textContent = `پاسخ به ${sender}`;
    document.getElementById('replyPreviewText').textContent = text.length > 45 ? text.substring(0, 45) + '...' : text;
    document.getElementById('sendBtnIcon').className = 'fa-solid fa-paper-plane';
    replyPreview.classList.add('active');
    document.getElementById('messageInput').focus();
    if (navigator.vibrate) navigator.vibrate(35);
};

window.triggerEdit = function(id, text) {
    if (isSelectionMode) return;
    replyingTo = null;
    editingMessage = { id, text };
    document.getElementById('replyPreviewIcon').className = 'fa-solid fa-pen reply-mode-icon';
    document.getElementById('replyPreviewSender').textContent = 'در حال ویرایش کردنن پیام';
    document.getElementById('replyPreviewText').textContent = text.length > 45 ? text.substring(0, 45) + '...' : text;
    document.getElementById('sendBtnIcon').className = 'fa-solid fa-check';
    replyPreview.classList.add('active');
    const inp = document.getElementById('messageInput');
    inp.value = text;
    inp.focus();
    if (navigator.vibrate) navigator.vibrate(30);
};

window.cancelReplyOrEdit = function() {
    if (editingMessage) {
        document.getElementById('messageInput').value = '';
    }
    replyingTo = null;
    editingMessage = null;
    document.getElementById('sendBtnIcon').className = 'fa-solid fa-paper-plane';
    replyPreview.classList.remove('active');
};

window.showActions = function(id, isMe, sender, text, liked) {
    if (isSelectionMode) return;
    selectedMessageId = id;
    selectedMessageLiked = !!liked;

    document.getElementById('editActionBtn').style.display = isMe ? 'flex' : 'none';
    document.getElementById('deleteActionBtn').style.display = isMe ? 'flex' : 'none';
    document.getElementById('likeActionText').textContent = selectedMessageLiked ? 'برداشتن لایک' : 'لایک کردننن';

    document.getElementById('replyActionBtn').onclick = () => {
        triggerReply(id, sender, text);
        actionModal.classList.remove('active');
    };
    document.getElementById('editActionBtn').onclick = () => {
        triggerEdit(id, text);
        actionModal.classList.remove('active');
    };
    document.getElementById('selectActionBtn').onclick = () => {
        enterSelectionMode(id);
    };
    document.getElementById('likeActionBtn').onclick = async () => {
        const nextLiked = !selectedMessageLiked;
        actionModal.classList.remove('active');
        const msg = cachedMessages.get(id);
        if (msg) {
            msg.liked = nextLiked;
            renderChatMessages();
        }
        sb.from('messages').update({ liked: nextLiked }).eq('id', id).then(() => {}).catch(() => {});
    };
    document.getElementById('copyActionBtn').onclick = () => {
        navigator.clipboard.writeText(text).catch(()=>{});
        actionModal.classList.remove('active');
    };
    actionModal.classList.add('active');
};

window.cancelAction = function() { selectedMessageId = null; actionModal.classList.remove('active'); };

document.getElementById('deleteActionBtn').addEventListener('click', async () => {
    if (selectedMessageId) {
        const idToDelete = selectedMessageId;
        try {
            const { error } = await sb.from('messages').delete().eq('id', idToDelete);
            if (error) throw error;
            cachedMessages.delete(idToDelete);
            renderChatMessages();
            actionModal.classList.remove('active');
            selectedMessageId = null;
        } catch (error) { alert("خطا در حذف پیام"); }
    }
});

// لایک با دبل‌تپ
window.toggleLike = async function(msgId, currentStatus, msgElement) {
    if (isSelectionMode) return;
    const newStatus = !currentStatus;
    if (newStatus && msgElement) {
        const heart = document.createElement('div');
        heart.className = 'floating-heart-burst';
        heart.innerHTML = '<i class="fa-solid fa-heart"></i>';
        msgElement.appendChild(heart);
        if (navigator.vibrate) navigator.vibrate([25, 40, 25]);
        setTimeout(() => heart.remove(), 850);
    }
    const msg = cachedMessages.get(msgId);
    if (msg) {
        msg.liked = newStatus;
    }
    try {
        const { error } = await sb.from('messages').update({ liked: newStatus }).eq('id', msgId);
        if (error) throw error;
        renderChatMessages();
    } catch (error) { console.error(error); }
};

function extractUserSounds(userData) {
    if (!userData) return {};
    const s = (userData.sounds && typeof userData.sounds === 'object') ? userData.sounds : userData;
    return {
        randomSounds: s.randomSounds || userData.randomSounds || [],
        magic_doostet_daram: s.magic_doostet_daram || s.magicSoundLove || userData.magic_doostet_daram || null,
        magic_asheghetam: s.magic_asheghetam || userData.magic_asheghetam || null,
        magic_cute: s.magic_cute || userData.magic_cute || null,
        magic_ghalbe_mania: s.magic_ghalbe_mania || userData.magic_ghalbe_mania || null,
        magic_nafase_mania: s.magic_nafase_mania || userData.magic_nafase_mania || null,
        magic_fereshteh: s.magic_fereshteh || userData.magic_fereshteh || null
    };
}

// ==================== ۱. سیستم دفترچه خاطرات (Slide-up Notebook) ====================
let cachedMemories = new Map();
let editingMemoryId = null;

window.openNotebookSheet = function() {
    document.getElementById('notebookSheet').classList.add('active');
    if (navigator.vibrate) navigator.vibrate(15);
};

window.closeNotebookSheet = function() {
    const sheet = document.getElementById('notebookSheet');
    if (sheet) sheet.classList.remove('active');
    closeNotebookEditor();
};

window.openNotebookEditor = function(memId = null) {
    const editorBox = document.getElementById('notebookEditorBox');
    const titleInp = document.getElementById('memoryTitleInp');
    const textInp = document.getElementById('memoryTextInp');
    const submitBtnSpan = document.getElementById('saveMemoryBtnText');

    if (memId && cachedMemories.has(memId)) {
        const data = cachedMemories.get(memId);
        editingMemoryId = memId;
        titleInp.value = data.title || '';
        textInp.value = data.text || '';
        submitBtnSpan.textContent = 'ذخیره تغییرات بچم';
    } else {
        editingMemoryId = null;
        titleInp.value = '';
        textInp.value = '';
        submitBtnSpan.textContent = 'ثبت تو دفترچه خاطرات';
    }
    editorBox.classList.add('active');
    setTimeout(() => titleInp.focus(), 120);
};

window.closeNotebookEditor = function() {
    editingMemoryId = null;
    const editorBox = document.getElementById('notebookEditorBox');
    if (editorBox) editorBox.classList.remove('active');
    const titleInp = document.getElementById('memoryTitleInp');
    const textInp = document.getElementById('memoryTextInp');
    if (titleInp) titleInp.value = '';
    if (textInp) textInp.value = '';
};

function getFullPersianDate(dateObj) {
    try {
        return new Intl.DateTimeFormat('fa-IR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        }).format(dateObj || new Date());
    } catch (e) {
        return new Date().toLocaleDateString('fa-IR');
    }
}

window.saveMemory = async function() {
    const titleInp = document.getElementById('memoryTitleInp');
    const textInp = document.getElementById('memoryTextInp');
    const btn = document.getElementById('saveMemoryBtn');
    const title = titleInp.value.trim();
    const text = textInp.value.trim();

    if (!title && !text) return;

    btn.disabled = true;
    try {
        if (editingMemoryId) {
            const { data, error } = await sb
                .from('memories')
                .update({
                    title: title || 'بدون عنوان',
                    text: text,
                    edited: true
                })
                .eq('id', editingMemoryId)
                .select()
                .single();
            if (error) throw error;
            if (data) cachedMemories.set(data.id, mapMemoryRow(data));
        } else {
            const newId = generateDocId('mem');
            const newRow = {
                id: newId,
                title: title || 'خاطره مشترک',
                text: text,
                author: currentUser,
                date_string: getFullPersianDate(new Date()),
                edited: false,
                created_at: new Date().toISOString()
            };
            const { error } = await sb.from('memories').insert(newRow);
            if (error) throw error;
            cachedMemories.set(newId, mapMemoryRow(newRow));
        }
        renderMemoriesList();
        closeNotebookEditor();
    } catch (err) {
        console.error(err);
        alert("خطا در ذخیره خاطره.");
    } finally {
        btn.disabled = false;
    }
};

window.deleteMemoryEntry = async function(memId) {
    if (!confirm("مطمعنی میخوای این خاطره رو حذف کنی؟؟ نکنننن")) return;
    try {
        const { error } = await sb.from('memories').delete().eq('id', memId);
        if (error) throw error;
        cachedMemories.delete(memId);
        renderMemoriesList();
    } catch (err) {
        console.error(err);
        alert("خطا در حذف خاطره.");
    }
};

function renderMemoriesList() {
    const memoriesListEl = document.getElementById('memoriesList');
    const homeMemoriesCount = document.getElementById('homeMemoriesCount');
    const homeMemoriesSubtitle = document.getElementById('homeMemoriesSubtitle');
    if (!memoriesListEl) return;

    memoriesListEl.innerHTML = '';
    const sorted = Array.from(cachedMemories.values()).sort((a, b) => {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const total = sorted.length;
    if (homeMemoriesCount) {
        homeMemoriesCount.textContent = total > 0 ? `${total} خاطره` : 'جدید';
    }

    if (total === 0) {
        if (homeMemoriesSubtitle) homeMemoriesSubtitle.textContent = 'ثبت لحظات قشنگمون';
        memoriesListEl.innerHTML = `
            <div class="sheet-empty-state">
                <div class="sheet-empty-icon"><i class="fa-solid fa-book-open-reader"></i></div>
                <p>هنوز خاطره ‌ای تو دفترچه ثبت نشده دورت بگردم</p>
                <span>روی دکمه «+ خاطره جدید» توو بالا بزن خوشگل من مهدی فدات بشه بعد اولین صفحه دفترچه رو بنویس</span>
            </div>
        `;
        return;
    }

    let firstTitle = null;
    sorted.forEach((data) => {
        const memId = data.id;
        if (!firstTitle) firstTitle = data.title || data.text;

        let dateDisplay = data.dateString || '';
        if (!dateDisplay && data.dateObj) {
            dateDisplay = getFullPersianDate(data.dateObj);
        }
        let timeDisplay = '';
        if (data.dateObj) {
            timeDisplay = data.dateObj.getHours().toString().padStart(2, '0') + ':' + data.dateObj.getMinutes().toString().padStart(2, '0');
        }

        const pageCard = document.createElement('article');
        pageCard.className = 'notebook-page-card';
        pageCard.innerHTML = `
            <div class="notebook-holes">
                <span></span><span></span><span></span>
            </div>
            <div class="notebook-page-header">
                <div class="notebook-meta-right">
                    <span class="notebook-date-badge"><i class="fa-regular fa-calendar"></i> ${escapeHtml(dateDisplay)}${timeDisplay ? ' • ' + timeDisplay : ''}</span>
                    <span class="notebook-author-badge">به قلم ${escapeHtml(data.author || '')}${data.edited ? ' (ویرایش شده)' : ''}</span>
                </div>
                <div class="notebook-actions">
                    <button type="button" class="notebook-icon-btn" title="ویرایش خاطره" onclick="openNotebookEditor('${memId}')">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button type="button" class="notebook-icon-btn danger" title="حذف خاطره" onclick="deleteMemoryEntry('${memId}')">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </div>
            </div>
            <h4 class="notebook-page-title">${escapeHtml(data.title || 'خاطره')}</h4>
            <div class="notebook-page-body">${escapeHtml(data.text || '')}</div>
        `;
        memoriesListEl.appendChild(pageCard);
    });

    if (homeMemoriesSubtitle && firstTitle) {
        homeMemoriesSubtitle.textContent = firstTitle;
    }
}

// ==================== ۲. سیستم کارایی که باید انجام بدیم (Grouped To-Do) ====================
let cachedTodoCategories = new Map();
let editingCategoryId = null;

window.openTodoSheet = function() {
    document.getElementById('todoSheet').classList.add('active');
    if (navigator.vibrate) navigator.vibrate(15);
};

window.closeTodoSheet = function() {
    const sheet = document.getElementById('todoSheet');
    if (sheet) sheet.classList.remove('active');
    cancelCategoryRename();
};

window.addTodoCategory = async function() {
    const inp = document.getElementById('newCategoryTitleInp');
    const btn = document.getElementById('addCategoryBtn');
    const title = inp.value.trim();
    if (!title) return;

    btn.disabled = true;
    try {
        if (editingCategoryId) {
            const { data, error } = await sb
                .from('todo_categories')
                .update({ title })
                .eq('id', editingCategoryId)
                .select()
                .single();
            if (error) throw error;
            if (data) cachedTodoCategories.set(data.id, mapTodoRow(data));
            cancelCategoryRename();
        } else {
            inp.value = '';
            const newId = generateDocId('cat');
            const newRow = {
                id: newId,
                title: title,
                created_by: currentUser,
                items: [],
                created_at: new Date().toISOString()
            };
            const { error } = await sb.from('todo_categories').insert(newRow);
            if (error) throw error;
            cachedTodoCategories.set(newId, mapTodoRow(newRow));
        }
        renderTodoCategoriesList();
    } catch (err) {
        console.error(err);
        alert("خطا در ثبت سرفصل.");
    } finally {
        btn.disabled = false;
    }
};

window.startCategoryRename = function(catId) {
    const data = cachedTodoCategories.get(catId);
    if (!data) return;
    editingCategoryId = catId;
    const inp = document.getElementById('newCategoryTitleInp');
    const btnSpan = document.getElementById('addCategoryBtnText');
    const cancelBtn = document.getElementById('cancelCategoryEditBtn');
    inp.value = data.title || '';
    btnSpan.textContent = 'ذخیره اسمم';
    cancelBtn.style.display = 'inline-flex';
    inp.focus();
};

window.cancelCategoryRename = function() {
    editingCategoryId = null;
    const inp = document.getElementById('newCategoryTitleInp');
    const btnSpan = document.getElementById('addCategoryBtnText');
    const cancelBtn = document.getElementById('cancelCategoryEditBtn');
    if (inp) inp.value = '';
    if (btnSpan) btnSpan.textContent = 'سرفصل جدید';
    if (cancelBtn) cancelBtn.style.display = 'none';
};

window.deleteTodoCategory = async function(catId) {
    if (!confirm("این سرفصل و تموومم کار های داخلش حذف بشن؟؟؟")) return;
    try {
        if (editingCategoryId === catId) cancelCategoryRename();
        const { error } = await sb.from('todo_categories').delete().eq('id', catId);
        if (error) throw error;
        cachedTodoCategories.delete(catId);
        renderTodoCategoriesList();
    } catch (err) {
        console.error(err);
        alert("خطا در حذف سرفصل.");
    }
};

window.addTodoItem = async function(catId) {
    const inp = document.getElementById(`todo-inp-${catId}`);
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;

    const catData = cachedTodoCategories.get(catId);
    if (!catData) return;

    inp.value = '';
    const currentItems = Array.isArray(catData.items) ? [...catData.items] : [];
    const newItem = {
        id: 'item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        text: text,
        done: false,
        addedBy: currentUser
    };
    currentItems.push(newItem);
    catData.items = currentItems;
    renderTodoCategoriesList();

    try {
        const { data, error } = await sb.rpc('add_todo_item', {
            p_cat_id: catId,
            p_item: newItem
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('todo_categories').update({ items: currentItems }).eq('id', catId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            catData.items = data;
            renderTodoCategoriesList();
        }
    } catch (err) {
        console.error(err);
    }
};

window.toggleTodoItem = async function(catId, itemId) {
    const catData = cachedTodoCategories.get(catId);
    if (!catData || !Array.isArray(catData.items)) return;

    const updatedItems = catData.items.map(item => {
        if (item.id === itemId) {
            return { ...item, done: !item.done };
        }
        return item;
    });
    catData.items = updatedItems;
    renderTodoCategoriesList();

    if (navigator.vibrate) navigator.vibrate(20);
    try {
        const { data, error } = await sb.rpc('toggle_todo_item', {
            p_cat_id: catId,
            p_item_id: itemId
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('todo_categories').update({ items: updatedItems }).eq('id', catId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            catData.items = data;
            renderTodoCategoriesList();
        }
    } catch (err) {
        console.error(err);
    }
};

window.deleteTodoItem = async function(catId, itemId) {
    const catData = cachedTodoCategories.get(catId);
    if (!catData || !Array.isArray(catData.items)) return;

    const updatedItems = catData.items.filter(item => item.id !== itemId);
    catData.items = updatedItems;
    renderTodoCategoriesList();
    try {
        const { data, error } = await sb.rpc('delete_todo_item', {
            p_cat_id: catId,
            p_item_id: itemId
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('todo_categories').update({ items: updatedItems }).eq('id', catId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            catData.items = data;
            renderTodoCategoriesList();
        }
    } catch (err) {
        console.error(err);
    }
};

function renderTodoCategoriesList() {
    const todoCategoriesListEl = document.getElementById('todoCategoriesList');
    const homeTodoCount = document.getElementById('homeTodoCount');
    const homeTodoSubtitle = document.getElementById('homeTodoSubtitle');
    if (!todoCategoriesListEl) return;

    todoCategoriesListEl.innerHTML = '';
    const sorted = Array.from(cachedTodoCategories.values()).sort((a, b) => {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    let totalTasks = 0;
    let doneTasks = 0;

    if (sorted.length === 0) {
        if (homeTodoCount) homeTodoCount.textContent = '0/0';
        if (homeTodoSubtitle) homeTodoSubtitle.textContent = 'لیست برنامه‌ ها و آرزوها';
        todoCategoriesListEl.innerHTML = `
            <div class="sheet-empty-state">
                <div class="sheet-empty-icon"><i class="fa-solid fa-list-check"></i></div>
                <p>هنوز سرفصلی ساخته نشدههه</p>
                <span>از کادر بالا اولین سرفصل (مثلا «جاهایی که باید بریم» یا «کارایی که باید بکنیم») رو میتونیم بسازیم</span>
            </div>
        `;
        return;
    }

    sorted.forEach((data) => {
        const catId = data.id;
        const items = Array.isArray(data.items) ? data.items : [];
        const catTotal = items.length;
        const catDone = items.filter(i => i.done).length;
        totalTasks += catTotal;
        doneTasks += catDone;

        const catCard = document.createElement('div');
        catCard.className = 'todo-category-card';

        const itemsHtml = items.length === 0
            ? `<div class="todo-empty-items">موردی تو این سرفصل ثبت نشده </div>`
            : items.map(item => `
                <div class="todo-item-row ${item.done ? 'done' : ''}" onclick="toggleTodoItem('${catId}', '${item.id}')">
                    <button type="button" class="todo-checkbox ${item.done ? 'checked' : ''}">
                        <i class="fa-solid fa-check"></i>
                    </button>
                    <div class="todo-item-content">
                        <span class="todo-item-text">${escapeHtml(item.text)}</span>
                    </div>
                    <button type="button" class="todo-item-del" title="حذف این مورد" onclick="event.stopPropagation(); deleteTodoItem('${catId}', '${item.id}')">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            `).join('');

        catCard.innerHTML = `
            <div class="todo-cat-header">
                <div class="todo-cat-title-group">
                    <span class="todo-cat-dot"></span>
                    <h4 class="todo-cat-title">${escapeHtml(data.title || 'سرفصل')}</h4>
                    <span class="todo-cat-badge">${catDone}/${catTotal}</span>
                </div>
                <div class="todo-cat-actions">
                    <button type="button" class="todo-cat-btn" title="تغییر نام سرفصل" onclick="startCategoryRename('${catId}')">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button type="button" class="todo-cat-btn danger" title="حذف سرفصل" onclick="deleteTodoCategory('${catId}')">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </div>
            </div>
            <div class="todo-items-container">
                ${itemsHtml}
            </div>
            <div class="todo-add-item-bar">
                <input type="text" id="todo-inp-${catId}" class="todo-add-input" placeholder="افزودن کار جدید به «${escapeHtml(data.title || '')}»..." autocomplete="off">
                <button type="button" class="todo-add-btn" onclick="addTodoItem('${catId}')" title="افزودن">
                    <i class="fa-solid fa-plus"></i>
                </button>
            </div>
        `;
        todoCategoriesListEl.appendChild(catCard);

        const catInp = catCard.querySelector(`#todo-inp-${catId}`);
        if (catInp) {
            catInp.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') addTodoItem(catId);
            });
        }
    });

    if (homeTodoCount) {
        homeTodoCount.textContent = `${doneTasks}/${totalTasks}`;
    }
    if (homeTodoSubtitle) {
        if (totalTasks === 0) {
            homeTodoSubtitle.textContent = `${sorted.length} سرفصل آماده`;
        } else {
            homeTodoSubtitle.textContent = `${doneTasks} از ${totalTasks} انجام شده`;
        }
    }
}

// ==================== ۳. سیستم نصب بومی (PWA)، آپدیت خودکار (OTA) و نوتیفیکیشن محلی — نسخه ۱۸ (Supabase) ====================
const CURRENT_APP_VERSION = '24.0';
let deferredInstallPrompt = window.__earlyInstallPrompt || null;
let waitingServiceWorker = null;

function syncInstallMenuItemVisibility() {
    const installItem = document.getElementById('installAppMenuItem');
    if (installItem && deferredInstallPrompt) {
        installItem.style.display = 'flex';
    }
}
syncInstallMenuItemVisibility();

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    window.__earlyInstallPrompt = e;
    syncInstallMenuItemVisibility();
});

window.triggerPwaInstall = async function() {
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            const installItem = document.getElementById('installAppMenuItem');
            if (installItem) installItem.style.display = 'none';
        }
        deferredInstallPrompt = null;
    } else {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        if (isIOS) {
            alert("نصب");
        } else {
            alert("قلبم اپلیکیشن الان نصب شده یا میتونی از منوی مرورگرت گزینه install app رو انتخاب کنی دورت بگردم");
        }
    }
};

window.showUpdateBanner = function() {
    const banner = document.getElementById('otaUpdateBanner');
    if (banner) banner.classList.add('active');
};

window.dismissUpdateBanner = function() {
    const banner = document.getElementById('otaUpdateBanner');
    if (banner) banner.classList.remove('active');
};

window.applyAppUpdate = function() {
    window.dismissUpdateBanner();
    if (waitingServiceWorker) {
        waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
        waitingServiceWorker = null;
        setTimeout(() => window.location.reload(), 300);
    } else if ('caches' in window) {
        caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).finally(() => {
            window.location.reload();
        });
    } else {
        window.location.reload();
    }
};

window.checkForUpdatesManual = async function() {
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    if ('serviceWorker' in navigator) {
        try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg) {
                await reg.update();
                if (reg.waiting || reg.installing) {
                    waitingServiceWorker = reg.waiting || reg.installing;
                    window.showUpdateBanner();
                    return;
                }
            }
        } catch (e) {
            console.warn(e);
        }
    }
    alert("اخرین اپدیت انجامم دادم فعلا این اخرین نسخس");
};

// بروزرسانی وضعیت ظاهری آیکون زنگوله نوتیفیکیشن
function updateNotificationStatusUI() {
    const dot = document.getElementById('notifStatusDot');
    const menuText = document.getElementById('notifMenuText');
    const bellBtn = document.getElementById('homeNotifBtn');
    if (!('Notification' in window)) {
        if (dot) dot.className = 'notif-status-dot denied';
        return;
    }
    const perm = Notification.permission;
    if (perm === 'granted') {
        if (dot) dot.className = 'notif-status-dot enabled';
        if (menuText) menuText.textContent = 'نوتیفیکیشن فعاله ✨';
        if (bellBtn) bellBtn.innerHTML = '<i class="fa-solid fa-bell" style="color: #4f46e5;"></i><span id="notifStatusDot" class="notif-status-dot enabled"></span>';
    } else if (perm === 'denied') {
        if (dot) dot.className = 'notif-status-dot denied';
        if (menuText) menuText.textContent = 'نوتیفیکیشن مسدود شده';
    } else {
        if (dot) dot.className = 'notif-status-dot';
        if (menuText) menuText.textContent = 'فعال‌سازی نوتیفیکیشن';
    }
}

// فعال‌سازی نوتیفیکیشن گوشی (بدون وابستگی به فایربیس تا در ایران بدون فیلترشکن کار کند)
window.enablePushNotifications = async function(silent = false) {
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));

    if (!('Notification' in window)) {
        if (!silent) {
            alert("برای دریافت نوتیفیکیشن روی آیفون، اول برنامه رو Add to Home Screen کن و از صفحه اصلی گوشیت بازش کن نفسم 💙");
        }
        return;
    }

    try {
        let permission = Notification.permission;
        if (permission !== 'granted') {
            permission = await Notification.requestPermission();
        }
        updateNotificationStatusUI();

        if (permission !== 'granted') {
            if (!silent) {
                alert("اجازه نوتیفیکیشن داده نشد. از تنظیمات مرورگر یا گوشی می‌تونی فعالش کنی.");
            }
            return;
        }

        if (currentUser) {
            upsertUserFields(currentUser, { notif_updated_at: new Date().toISOString() }).catch(() => {});
        }

        if (!silent) {
            dispatchLocalSystemNotification("نوتیفیکیشن فعال شد! 🔔", "از الان هر پیام یا پست جدیدی بیاد رو صفحه گوشیت باخبر میشی 💙", "notif-test", "home", true);
        }
    } catch (err) {
        console.error(err);
    }
};

// ارسال نوتیفیکیشن واقعی روی صفحه گوشی از طریق سرویس‌ورکر
async function dispatchLocalSystemNotification(title, body, tag = 'parmis-notif', targetView = 'chat', forceShow = false) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    if (!forceShow && document.visibilityState === 'visible') {
        if (targetView === 'chat' && activeScreen === 'chat') return;
        if (targetView === 'insta' && document.getElementById('instaSheet')?.classList.contains('active')) return;
    }

    try {
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg && reg.active) {
                reg.active.postMessage({
                    type: 'SHOW_NOTIFICATION',
                    title: title,
                    body: body,
                    tag: tag,
                    targetView: targetView
                });
                return;
            }
        }
        new Notification(title, { body: body, dir: 'rtl', lang: 'fa', tag: tag });
    } catch (e) {
        console.warn("Notification trigger warning:", e);
    }
}

function initServiceWorkerAndOta() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        navigator.serviceWorker.register('./sw.js').then((reg) => {
            if (reg.waiting) {
                waitingServiceWorker = reg.waiting;
                window.showUpdateBanner();
            }
            reg.addEventListener('updatefound', () => {
                const newWorker = reg.installing;
                if (!newWorker) return;
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        waitingServiceWorker = newWorker;
                        window.showUpdateBanner();
                    }
                });
            });
        }).catch(err => console.warn('SW registration skipped:', err));

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (refreshing) return;
            refreshing = true;
            window.location.reload();
        });

        navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.data && event.data.type === 'OPEN_TARGET_VIEW') {
                const view = event.data.targetView;
                if (view === 'chat') window.openChatView?.();
                else if (view === 'insta') { window.openHomeView?.(); window.openInstaSheet?.(); }
                else if (view === 'memories') { window.openHomeView?.(); window.openNotebookSheet?.(); }
                else if (view === 'study') { window.openHomeView?.(); window.openStudySheet?.(); }
            }
        });
    }
    updateNotificationStatusUI();
}
initServiceWorkerAndOta();

// ==================== ۴. سیستم مینی‌اینستاگرام دونفره (پست آلبومی چندعکسی + ویدیو با Cloudinary و ImgBB) ====================
const IMGBB_API_KEY_RAW = 'Beefd738dc7768e90ec730d58a74d66c';
const CLOUDINARY_CLOUD_NAMES = ['itxygqa4', 'Itxygqa4'];
const CLOUDINARY_UPLOAD_PRESET = 'parmischat1202';

let cachedInstaPosts = new Map();
let selectedInstaMediaList = []; // آرایه‌ای از { id, type: 'image'|'video', file, previewUrl, dataUrl }

let instaVideoObserver = null;
if ('IntersectionObserver' in window) {
    instaVideoObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            const vid = entry.target;
            if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
                vid.play().catch(() => {});
            } else {
                vid.pause();
            }
        });
    }, { threshold: [0.2, 0.55, 0.8] });
}

window.hasSelectedInstaMedia = function() {
    return selectedInstaMediaList.length > 0;
};

window.openInstaSheet = function() {
    document.getElementById('instaSheet').classList.add('active');
    if (navigator.vibrate) navigator.vibrate(15);
};

window.closeInstaSheet = function() {
    const sheet = document.getElementById('instaSheet');
    if (sheet) sheet.classList.remove('active');
    document.querySelectorAll('#instaFeedList video').forEach(v => v.pause());
    window.closeInstaPostCreator();
};

window.openInstaPostCreator = function() {
    const box = document.getElementById('instaCreatorBox');
    if (box) box.classList.add('active');
    const body = document.querySelector('#instaSheet .sheet-body');
    if (body) body.scrollTo({ top: 0, behavior: 'smooth' });
};

window.clearSelectedInstaMedia = function() {
    selectedInstaMediaList.forEach(item => {
        if (item.previewUrl && item.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(item.previewUrl);
        }
    });
    selectedInstaMediaList = [];
    const fileInp = document.getElementById('instaFileInput');
    if (fileInp) fileInp.value = '';
    renderInstaCreatorPreview();
};

window.removeSelectedInstaSlide = function(slideId) {
    const target = selectedInstaMediaList.find(i => i.id === slideId);
    if (target && target.previewUrl && target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
    }
    selectedInstaMediaList = selectedInstaMediaList.filter(i => i.id !== slideId);
    renderInstaCreatorPreview();
};

window.closeInstaPostCreator = function() {
    window.clearSelectedInstaMedia();
    const box = document.getElementById('instaCreatorBox');
    if (box) box.classList.remove('active');
    const capInp = document.getElementById('instaCaptionInp');
    if (capInp) capInp.value = '';
    const statusEl = document.getElementById('instaUploadStatus');
    if (statusEl) statusEl.style.display = 'none';
};

function renderInstaCreatorPreview() {
    const placeholder = document.getElementById('instaPickerPlaceholder');
    const previewImg = document.getElementById('instaPreviewImg');
    const carouselEl = document.getElementById('instaPreviewCarousel');
    const toolbarEl = document.getElementById('instaSelectedToolbar');
    const countEl = document.getElementById('instaSelectedCount');

    if (previewImg) {
        previewImg.src = '';
        previewImg.style.display = 'none';
    }

    if (selectedInstaMediaList.length === 0) {
        if (placeholder) placeholder.style.display = 'flex';
        if (carouselEl) {
            carouselEl.innerHTML = '';
            carouselEl.style.display = 'none';
        }
        if (toolbarEl) toolbarEl.style.display = 'none';
        return;
    }

    if (placeholder) placeholder.style.display = 'none';
    if (toolbarEl) toolbarEl.style.display = 'flex';
    if (countEl) {
        countEl.textContent = `${selectedInstaMediaList.length} اسلاید آماده آپلود`;
    }

    if (carouselEl) {
        carouselEl.style.display = 'flex';
        carouselEl.innerHTML = selectedInstaMediaList.map((item, idx) => {
            const mediaHtml = item.type === 'video'
                ? `<video src="${item.previewUrl}" muted loop playsinline autoplay></video>`
                : `<img src="${item.previewUrl}" alt="Slide ${idx + 1}">`;
            const badgeIcon = item.type === 'video' ? 'fa-video' : 'fa-image';
            return `
                <div class="insta-preview-slide" onclick="event.stopPropagation()">
                    ${mediaHtml}
                    <span class="insta-preview-badge">
                        <i class="fa-solid ${badgeIcon}"></i>
                        <span>${idx + 1}/${selectedInstaMediaList.length}</span>
                    </span>
                    <button type="button" class="insta-preview-remove-btn" title="حذف این اسلاید" onclick="event.stopPropagation(); removeSelectedInstaSlide('${item.id}')">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            `;
        }).join('');
    }
}

function compressImageForInsta(file, maxDim = 1080, quality = 0.82) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let width = img.width;
                let height = img.height;
                if (width > height) {
                    if (width > maxDim) {
                        height = Math.round(height * (maxDim / width));
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width = Math.round(width * (maxDim / height));
                        height = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

const instaFileInputEl = document.getElementById('instaFileInput');
if (instaFileInputEl) {
    instaFileInputEl.addEventListener('change', async function(e) {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        for (const file of files) {
            if (selectedInstaMediaList.length >= 10) {
                alert("حداکثر ۱۰ عکس و ویدیو در یک پست آلبومی می‌تونی بذاری نفسم ✨");
                break;
            }
            const isVideo = file.type.startsWith('video/');
            const slideId = 'slide_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);

            if (isVideo) {
                const blobUrl = URL.createObjectURL(file);
                selectedInstaMediaList.push({
                    id: slideId,
                    type: 'video',
                    file: file,
                    previewUrl: blobUrl,
                    dataUrl: null
                });
            } else {
                try {
                    const dataUrl = await compressImageForInsta(file, 1080, 0.82);
                    selectedInstaMediaList.push({
                        id: slideId,
                        type: 'image',
                        file: file,
                        previewUrl: dataUrl,
                        dataUrl: dataUrl
                    });
                } catch (err) {
                    console.error(err);
                }
            }
        }
        e.target.value = '';
        renderInstaCreatorPreview();
    });
}

async function uploadBase64ToImgBB(dataUrl) {
    const base64Image = dataUrl.split(',')[1];
    const keysToTry = [IMGBB_API_KEY_RAW.toLowerCase(), IMGBB_API_KEY_RAW];

    for (const apiKey of keysToTry) {
        try {
            const formData = new FormData();
            formData.append('image', base64Image);
            const res = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
                method: 'POST',
                body: formData
            });
            const json = await res.json();
            if (json && json.success && json.data && json.data.url) {
                return json.data.display_url || json.data.url;
            }
        } catch (err) {
            console.warn('ImgBB attempt error:', err);
        }
    }
    return null;
}

async function uploadMediaToCloudinary(fileOrDataUrl, resourceType = 'auto') {
    for (const cloudName of CLOUDINARY_CLOUD_NAMES) {
        try {
            const formData = new FormData();
            formData.append('file', fileOrDataUrl);
            formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

            const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
                method: 'POST',
                body: formData
            });
            const json = await res.json();
            if (json && json.secure_url) {
                if (resourceType === 'video' || json.resource_type === 'video') {
                    return json.secure_url.replace('/upload/', '/upload/q_auto,f_auto/');
                }
                return json.secure_url;
            }
        } catch (err) {
            console.warn(`Cloudinary attempt (${cloudName}) error:`, err);
        }
    }
    return null;
}

window.publishInstaPost = async function() {
    if (selectedInstaMediaList.length === 0) {
        alert("نفسم اول یه عکس از گالری انتخاب کن");
        return;
    }
    const captionInp = document.getElementById('instaCaptionInp');
    const publishBtn = document.getElementById('publishInstaBtn');
    const statusEl = document.getElementById('instaUploadStatus');
    const statusTextEl = document.getElementById('instaUploadStatusText');
    const caption = captionInp ? captionInp.value.trim() : '';

    publishBtn.disabled = true;
    if (statusEl) statusEl.style.display = 'flex';

    try {
        const uploadedMediaItems = [];
        const total = selectedInstaMediaList.length;

        for (let i = 0; i < total; i++) {
            const item = selectedInstaMediaList[i];
            if (statusTextEl) {
                statusTextEl.textContent = total > 1
                    ? `درحال اپلود اسلاید ${i + 1} از ${total} هیهیهیهییهییهییی...`
                    : (item.type === 'video' ? 'درحال اپلود ویدیو هیهیهیهییهییهییی...' : 'درحال اپلود عکس هیهیهیهییهییهییی...');
            }

            if (item.type === 'video') {
                const videoUrl = await uploadMediaToCloudinary(item.file, 'video');
                if (!videoUrl) {
                    throw new Error("VIDEO_UPLOAD_FAILED");
                }
                uploadedMediaItems.push({ type: 'video', url: videoUrl });
            } else {
                let imgUrl = await uploadBase64ToImgBB(item.dataUrl);
                if (!imgUrl) {
                    imgUrl = await uploadMediaToCloudinary(item.dataUrl, 'image');
                }
                if (!imgUrl) {
                    imgUrl = item.dataUrl;
                }
                uploadedMediaItems.push({ type: 'image', url: imgUrl });
            }
        }

        const newId = generateDocId('post');
        const newRow = {
            id: newId,
            image_url: uploadedMediaItems[0].url,
            media_items: uploadedMediaItems,
            caption: caption,
            author: currentUser,
            date_string: getFullPersianDate(new Date()),
            likes: [],
            comments: [],
            created_at: new Date().toISOString()
        };

        const { error } = await sb.from('insta_posts').insert(newRow);
        if (error) throw error;

        cachedInstaPosts.set(newId, mapInstaRow(newRow));
        notifiedInstaIds.add(newId);
        renderInstaFeedList();

        window.closeInstaPostCreator();
        if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    } catch (err) {
        console.error(err);
        if (err && err.message === "VIDEO_UPLOAD_FAILED") {
            alert("خطا در آپلود ویدیو به کلودینری! مطمئن شو اینترنتت وصله و پریست parmischat1202 روی حالت Unsigned قرار داره.");
        } else {
            alert("خطا در انتشار پست.");
        }
    } finally {
        publishBtn.disabled = false;
        if (statusEl) statusEl.style.display = 'none';
    }
};

window.toggleInstaVideoMute = function(event, btnEl) {
    if (event) event.stopPropagation();
    const slideEl = btnEl.closest('.insta-carousel-slide');
    const videoEl = slideEl ? slideEl.querySelector('video') : null;
    if (!videoEl) return;

    videoEl.muted = !videoEl.muted;
    btnEl.innerHTML = videoEl.muted
        ? '<i class="fa-solid fa-volume-xmark"></i>'
        : '<i class="fa-solid fa-volume-high"></i>';
};

window.openInstaFullscreen = function(type, url) {
    const modal = document.getElementById('instaFullscreenModal');
    const content = document.getElementById('instaFullscreenContent');
    if (!modal || !content) return;

    document.querySelectorAll('#instaFeedList video').forEach(v => v.pause());

    if (type === 'video') {
        content.innerHTML = `<video src="${escapeHtml(url)}" controls autoplay playsinline style="width:100%; max-height:86dvh; border-radius:16px;"></video>`;
    } else {
        content.innerHTML = `<img src="${escapeHtml(url)}" alt="Fullscreen Media">`;
    }
    modal.classList.add('active');
};

window.closeInstaFullscreen = function() {
    const modal = document.getElementById('instaFullscreenModal');
    const content = document.getElementById('instaFullscreenContent');
    if (content) content.innerHTML = '';
    if (modal) modal.classList.remove('active');
};

window.toggleInstaLike = async function(postId, mediaWrapEl = null, forceLike = false) {
    const postData = cachedInstaPosts.get(postId);
    if (!postData) return;

    const currentLikes = Array.isArray(postData.likes) ? [...postData.likes] : [];
    const hasLiked = currentLikes.includes(currentUser);

    if (forceLike && mediaWrapEl) {
        const heart = document.createElement('div');
        heart.className = 'floating-heart-burst';
        heart.innerHTML = '<i class="fa-solid fa-heart"></i>';
        mediaWrapEl.appendChild(heart);
        setTimeout(() => heart.remove(), 850);
    }

    if (forceLike && hasLiked) {
        if (navigator.vibrate) navigator.vibrate(20);
        return;
    }

    let updatedLikes;
    if (hasLiked) {
        updatedLikes = currentLikes.filter(u => u !== currentUser);
    } else {
        updatedLikes = [...currentLikes, currentUser];
        if (navigator.vibrate) navigator.vibrate([25, 40, 25]);
    }

    postData.likes = updatedLikes;
    renderInstaFeedList();

    try {
        const { data, error } = await sb.rpc('toggle_insta_like', {
            p_post_id: postId,
            p_username: currentUser,
            p_force_like: Boolean(forceLike)
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('insta_posts').update({ likes: updatedLikes }).eq('id', postId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            postData.likes = data;
            renderInstaFeedList();
        }
    } catch (err) {
        console.error(err);
    }
};

window.addInstaComment = async function(postId) {
    const inp = document.getElementById(`insta-comment-inp-${postId}`);
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;

    const postData = cachedInstaPosts.get(postId);
    if (!postData) return;

    inp.value = '';
    const newComment = {
        id: 'cmt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        author: currentUser,
        text: text
    };
    const currentComments = Array.isArray(postData.comments) ? [...postData.comments, newComment] : [newComment];
    postData.comments = currentComments;
    renderInstaFeedList();

    try {
        const { data, error } = await sb.rpc('add_insta_comment', {
            p_post_id: postId,
            p_comment: newComment
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('insta_posts').update({ comments: currentComments }).eq('id', postId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            postData.comments = data;
            renderInstaFeedList();
        }
    } catch (err) {
        console.error(err);
    }
};

window.deleteInstaComment = async function(postId, commentId) {
    const postData = cachedInstaPosts.get(postId);
    if (!postData || !Array.isArray(postData.comments)) return;

    const updatedComments = postData.comments.filter(c => c.id !== commentId);
    postData.comments = updatedComments;
    renderInstaFeedList();
    try {
        const { data, error } = await sb.rpc('delete_insta_comment', {
            p_post_id: postId,
            p_comment_id: commentId
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: fbErr } = await sb.from('insta_posts').update({ comments: updatedComments }).eq('id', postId);
                if (fbErr) throw fbErr;
            } else {
                throw error;
            }
        } else if (Array.isArray(data)) {
            postData.comments = data;
            renderInstaFeedList();
        }
    } catch (err) {
        console.error(err);
    }
};

window.deleteInstaPost = async function(postId) {
    if (!confirm("این پست از مینی ‌اینستاگرامموننن حذف بشههه؟")) return;
    try {
        const { error } = await sb.from('insta_posts').delete().eq('id', postId);
        if (error) throw error;
        cachedInstaPosts.delete(postId);
        renderInstaFeedList();
    } catch (err) {
        console.error(err);
        alert("خطا در حذف پست.");
    }
};

window.refreshInstaAvatars = function() {
    document.querySelectorAll('.insta-author-avatar').forEach(el => {
        const author = el.dataset.author;
        el.style.backgroundImage = (author === currentUser) ? myProfileData.pic : partnerProfileData.pic;
    });
};

function renderInstaFeedList() {
    const instaFeedListEl = document.getElementById('instaFeedList');
    const homeInstaCount = document.getElementById('homeInstaCount');
    const homeInstaSubtitle = document.getElementById('homeInstaSubtitle');
    if (instaFeedListEl) instaFeedListEl.innerHTML = '';

    const sorted = Array.from(cachedInstaPosts.values()).sort((a, b) => {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const totalPosts = sorted.length;
    if (homeInstaCount) {
        homeInstaCount.textContent = totalPosts > 0 ? `${totalPosts} پست` : 'جدید';
    }

    if (totalPosts === 0) {
        if (homeInstaSubtitle) homeInstaSubtitle.textContent = 'آلبوم و پست ‌های ما';
        if (instaFeedListEl) {
            instaFeedListEl.innerHTML = `
                <div class="sheet-empty-state">
                    <div class="sheet-empty-icon" style="color: #e11d48;"><i class="fa-solid fa-camera-retro"></i></div>
                    <p>هنوز پستی تو مینی‌ اینستاگرام نذاشتیمم قلبم</p>
                    <span>روی دکمه «+ پست جدید» توو اون بالا بزن بعد اولین عکس پست رو میشه گذاشت</span>
                </div>
            `;
        }
        return;
    }

    let latestCaption = null;
    sorted.forEach((data) => {
        const postId = data.id;
        if (!latestCaption) {
            latestCaption = data.caption ? `${data.author}: ${data.caption}` : `پست جدید از ${data.author}`;
        }

        const authorAvatarBg = (data.author === currentUser) ? myProfileData.pic : partnerProfileData.pic;
        const likesArr = Array.isArray(data.likes) ? data.likes : [];
        const isLikedByMe = likesArr.includes(currentUser);
        const commentsArr = Array.isArray(data.comments) ? data.comments : [];

        const mediaItems = (Array.isArray(data.mediaItems) && data.mediaItems.length > 0)
            ? data.mediaItems
            : [{ type: 'image', url: data.imageUrl || '' }];
        const isMultiSlide = mediaItems.length > 1;

        let timeDisplay = '';
        if (data.dateObj) {
            timeDisplay = data.dateObj.getHours().toString().padStart(2, '0') + ':' + data.dateObj.getMinutes().toString().padStart(2, '0');
        }
        const dateStr = data.dateString || '';

        const likedByHtml = likesArr.length > 0
            ? `<div class="insta-liked-by">لایک شده توسط <strong>${escapeHtml(likesArr.join(' و '))}</strong></div>`
            : '';

        const captionHtml = data.caption
            ? `<div class="insta-caption-box"><span class="insta-caption-author">${escapeHtml(data.author || '')}</span>${escapeHtml(data.caption)}</div>`
            : '';

        const commentsListHtml = commentsArr.length > 0
            ? `<div class="insta-comments-list">` + commentsArr.map(c => `
                <div class="insta-comment-item">
                    <div>
                        <span class="insta-comment-author">${escapeHtml(c.author || '')}:</span>
                        <span>${escapeHtml(c.text || '')}</span>
                    </div>
                    <button type="button" class="insta-comment-del" title="حذف کامنت" onclick="deleteInstaComment('${postId}', '${c.id}')">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            `).join('') + `</div>`
            : '';

        const slidesHtml = mediaItems.map((mItem) => {
            const safeUrl = escapeHtml(mItem.url || '');
            if (mItem.type === 'video') {
                return `
                    <div class="insta-carousel-slide" data-type="video" data-url="${safeUrl}">
                        <video class="insta-post-video" src="${safeUrl}" loop muted playsinline preload="metadata"></video>
                        <button type="button" class="insta-video-mute-btn" onclick="toggleInstaVideoMute(event, this)" title="قطع/وصل صدا">
                            <i class="fa-solid fa-volume-xmark"></i>
                        </button>
                        <button type="button" class="insta-fullscreen-trigger-btn" onclick="event.stopPropagation(); openInstaFullscreen('video', '${safeUrl}')" title="بزرگنمایی تمام‌صفحه">
                            <i class="fa-solid fa-expand"></i>
                        </button>
                    </div>
                `;
            } else {
                return `
                    <div class="insta-carousel-slide" data-type="image" data-url="${safeUrl}">
                        <img class="insta-post-img" src="${safeUrl}" alt="Post Image" loading="lazy">
                        <button type="button" class="insta-fullscreen-trigger-btn" onclick="event.stopPropagation(); openInstaFullscreen('image', '${safeUrl}')" title="بزرگنمایی تمام‌صفحه">
                            <i class="fa-solid fa-expand"></i>
                        </button>
                    </div>
                `;
            }
        }).join('');

        const counterBadgeHtml = isMultiSlide
            ? `<div class="insta-slide-counter-badge" id="insta-counter-${postId}">1/${mediaItems.length}</div>`
            : '';

        const dotsHtml = isMultiSlide
            ? `<div class="insta-carousel-dots" id="insta-dots-${postId}">` +
                mediaItems.map((_, idx) => `<span class="insta-carousel-dot ${idx === 0 ? 'active' : ''}"></span>`).join('') +
              `</div>`
            : `<div></div>`;

        const postCard = document.createElement('article');
        postCard.className = 'insta-post-card';
        postCard.innerHTML = `
            <div class="insta-post-header">
                <div class="insta-author-box">
                    <div class="insta-author-avatar" data-author="${escapeHtml(data.author || '')}" style='background-image: ${authorAvatarBg};'></div>
                    <div class="insta-author-meta">
                        <span class="insta-author-name">${escapeHtml(data.author || '')}</span>
                        <span class="insta-post-date">${escapeHtml(dateStr)}${timeDisplay ? ' • ' + timeDisplay : ''}</span>
                    </div>
                </div>
                <button type="button" class="insta-delete-btn" title="حذف پست" onclick="deleteInstaPost('${postId}')">
                    <i class="fa-regular fa-trash-can"></i>
                </button>
            </div>

            <div class="insta-media-wrap" id="insta-media-${postId}">
                ${counterBadgeHtml}
                <div class="insta-carousel-track" id="insta-track-${postId}">
                    ${slidesHtml}
                </div>
            </div>

            <div class="insta-actions-bar">
                <div class="insta-actions-right">
                    <button type="button" class="insta-action-btn ${isLikedByMe ? 'liked' : ''}" onclick="toggleInstaLike('${postId}')">
                        <i class="${isLikedByMe ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                        <span class="insta-action-count">${likesArr.length > 0 ? likesArr.length : ''}</span>
                    </button>
                    <button type="button" class="insta-action-btn" onclick="document.getElementById('insta-comment-inp-${postId}')?.focus()">
                        <i class="fa-regular fa-comment"></i>
                        <span class="insta-action-count">${commentsArr.length > 0 ? commentsArr.length : ''}</span>
                    </button>
                </div>
                ${dotsHtml}
            </div>

            ${likedByHtml}
            ${captionHtml}

            <div class="insta-comments-section">
                ${commentsListHtml}
                <div class="insta-comment-form">
                    <input type="text" id="insta-comment-inp-${postId}" class="insta-comment-input" placeholder="ثبت کامنت زیر این پست..." autocomplete="off">
                    <button type="button" class="insta-comment-send" onclick="addInstaComment('${postId}')" title="ارسال کامنت">
                        <i class="fa-solid fa-paper-plane"></i>
                    </button>
                </div>
            </div>
        `;

        if (instaFeedListEl) instaFeedListEl.appendChild(postCard);

        postCard.querySelectorAll('video.insta-post-video').forEach(vid => {
            if (instaVideoObserver) instaVideoObserver.observe(vid);
        });

        const trackEl = postCard.querySelector(`#insta-track-${postId}`);
        if (trackEl && isMultiSlide) {
            trackEl.addEventListener('scroll', () => {
                const slideWidth = trackEl.clientWidth || 1;
                const idx = Math.min(
                    mediaItems.length - 1,
                    Math.max(0, Math.round(Math.abs(trackEl.scrollLeft) / slideWidth))
                );
                const counterEl = postCard.querySelector(`#insta-counter-${postId}`);
                if (counterEl) counterEl.textContent = `${idx + 1}/${mediaItems.length}`;
                const dotsContainer = postCard.querySelector(`#insta-dots-${postId}`);
                if (dotsContainer) {
                    Array.from(dotsContainer.children).forEach((dot, dIdx) => {
                        dot.classList.toggle('active', dIdx === idx);
                    });
                }
            }, { passive: true });
        }

        const mediaWrap = postCard.querySelector(`#insta-media-${postId}`);
        if (mediaWrap) {
            const sheetBodyEl = document.querySelector('#instaSheet .sheet-body');
            let lastTapInsta = 0;
            let singleTapTimer = null;
            let touchStartX = 0;
            let touchStartY = 0;
            let touchStartTime = 0;
            let touchMoved = false;
            let startSheetScrollTop = 0;
            let startTrackScrollLeft = 0;

            mediaWrap.addEventListener('touchstart', (e) => {
                if (e.target.closest('button')) return;
                if (e.touches.length > 1) {
                    touchMoved = true;
                    clearTimeout(singleTapTimer);
                    return;
                }
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                touchStartTime = Date.now();
                touchMoved = false;
                startSheetScrollTop = sheetBodyEl ? sheetBodyEl.scrollTop : 0;
                startTrackScrollLeft = trackEl ? trackEl.scrollLeft : 0;
            }, { passive: true });

            mediaWrap.addEventListener('touchmove', (e) => {
                if (touchMoved || !e.touches || e.touches.length === 0) return;
                const dx = Math.abs(e.touches[0].clientX - touchStartX);
                const dy = Math.abs(e.touches[0].clientY - touchStartY);
                if (dx > 8 || dy > 8) {
                    touchMoved = true;
                    clearTimeout(singleTapTimer);
                }
            }, { passive: true });

            mediaWrap.addEventListener('touchcancel', () => {
                touchMoved = true;
                clearTimeout(singleTapTimer);
            }, { passive: true });

            mediaWrap.addEventListener('touchend', (e) => {
                if (e.target.closest('button')) return;

                const endTouch = e.changedTouches && e.changedTouches[0];
                const finalDx = endTouch ? Math.abs(endTouch.clientX - touchStartX) : 0;
                const finalDy = endTouch ? Math.abs(endTouch.clientY - touchStartY) : 0;
                const touchDuration = Date.now() - touchStartTime;
                const endSheetScrollTop = sheetBodyEl ? sheetBodyEl.scrollTop : 0;
                const endTrackScrollLeft = trackEl ? trackEl.scrollLeft : 0;
                const didScroll =
                    Math.abs(endSheetScrollTop - startSheetScrollTop) > 2 ||
                    Math.abs(endTrackScrollLeft - startTrackScrollLeft) > 2;

                if (touchMoved || finalDx > 8 || finalDy > 8 || didScroll || touchDuration > 320) {
                    clearTimeout(singleTapTimer);
                    lastTapInsta = 0;
                    return;
                }

                const now = Date.now();
                const slideEl = e.target.closest('.insta-carousel-slide');
                if (now - lastTapInsta < 300 && now - lastTapInsta > 0) {
                    clearTimeout(singleTapTimer);
                    e.preventDefault();
                    window.toggleInstaLike(postId, mediaWrap, true);
                    lastTapInsta = 0;
                } else if (slideEl && slideEl.dataset.type === 'video') {
                    const snapScrollTop = endSheetScrollTop;
                    const snapTrackLeft = endTrackScrollLeft;
                    const videoUrl = slideEl.dataset.url;
                    clearTimeout(singleTapTimer);
                    singleTapTimer = setTimeout(() => {
                        const curScrollTop = sheetBodyEl ? sheetBodyEl.scrollTop : 0;
                        const curTrackLeft = trackEl ? trackEl.scrollLeft : 0;
                        if (Math.abs(curScrollTop - snapScrollTop) > 2 || Math.abs(curTrackLeft - snapTrackLeft) > 2) {
                            return;
                        }
                        window.openInstaFullscreen('video', videoUrl);
                    }, 300);
                    lastTapInsta = now;
                } else {
                    lastTapInsta = now;
                }
            });

            mediaWrap.addEventListener('dblclick', (e) => {
                if (e.target.closest('button')) return;
                clearTimeout(singleTapTimer);
                window.toggleInstaLike(postId, mediaWrap, true);
            });
        }

        const cmtInp = postCard.querySelector(`#insta-comment-inp-${postId}`);
        if (cmtInp) {
            cmtInp.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') window.addInstaComment(postId);
            });
        }
    });

    if (homeInstaSubtitle && latestCaption) {
        homeInstaSubtitle.textContent = latestCaption;
    }
}

// ==================== ۵. سیستم دستیار هوشمند درسی پارمیس (Study Planner & Exam Tracker) ====================
let cachedStudyTasks = new Map();
let cachedStudyExams = new Map();
let activeStudyDayFilter = 'همه';

window.openStudySheet = function() {
    document.getElementById('studySheet').classList.add('active');
    if (navigator.vibrate) navigator.vibrate(15);
};

window.closeStudySheet = function() {
    const sheet = document.getElementById('studySheet');
    if (sheet) sheet.classList.remove('active');
};

window.switchStudyTab = function(tabName) {
    document.querySelectorAll('.study-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.study-pane').forEach(p => p.classList.remove('active'));
    const btn = document.getElementById(`studyTabBtn-${tabName}`);
    const pane = document.getElementById(`studyPane-${tabName}`);
    if (btn) btn.classList.add('active');
    if (pane) pane.classList.add('active');
};

window.filterStudyDay = function(dayName) {
    activeStudyDayFilter = dayName;
    document.querySelectorAll('#studyDaysFilterBar .study-day-pill').forEach(btn => {
        btn.classList.toggle('active', btn.textContent === dayName || (dayName === 'همه' && (btn.textContent === 'همه روز ها' || btn.textContent === 'همه روزها')));
    });
    renderStudyTasksList();
};

window.addStudyTask = async function() {
    const titleInp = document.getElementById('studyTaskTitleInp');
    const daySel = document.getElementById('studyTaskDaySelect');
    const timeInp = document.getElementById('studyTaskTimeInp');

    const title = titleInp ? titleInp.value.trim() : '';
    const day = daySel ? daySel.value : 'شنبه';
    const duration = timeInp ? timeInp.value.trim() : '';

    if (!title) return;

    titleInp.value = '';
    if (timeInp) timeInp.value = '';

    const newId = generateDocId('stask');
    const newRow = {
        id: newId,
        title: title,
        day: day,
        duration: duration,
        done: false,
        added_by: currentUser,
        created_at: new Date().toISOString()
    };

    try {
        const { error } = await sb.from('study_tasks').insert(newRow);
        if (error) throw error;
        cachedStudyTasks.set(newId, mapStudyTaskRow(newRow));
        renderStudyTasksList();
    } catch (err) {
        console.error(err);
        alert("خطا در ثبت برنامه درسی.");
    }
};

window.toggleStudyTask = async function(taskId) {
    const data = cachedStudyTasks.get(taskId);
    if (!data) return;
    const nextDone = !data.done;
    data.done = nextDone;
    renderStudyTasksList();
    if (navigator.vibrate) navigator.vibrate(20);
    try {
        const { error } = await sb.from('study_tasks').update({ done: nextDone }).eq('id', taskId);
        if (error) throw error;
    } catch (err) {
        console.error(err);
    }
};

window.deleteStudyTask = async function(taskId) {
    try {
        const { error } = await sb.from('study_tasks').delete().eq('id', taskId);
        if (error) throw error;
        cachedStudyTasks.delete(taskId);
        renderStudyTasksList();
    } catch (err) {
        console.error(err);
    }
};

function renderStudyTasksList() {
    const listEl = document.getElementById('studyTasksList');
    if (!listEl) return;
    listEl.innerHTML = '';

    const allTasks = Array.from(cachedStudyTasks.entries()).sort(([, a], [, b]) => {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
    const totalCount = allTasks.length;
    const doneCount = allTasks.filter(([, t]) => t.done).length;
    const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    const percentBadge = document.getElementById('studyProgressPercent');
    const barFill = document.getElementById('studyProgressBarFill');
    const labelEl = document.getElementById('studyProgressLabel');
    const homeCount = document.getElementById('homeStudyCount');
    const homeSub = document.getElementById('homeStudySubtitle');

    if (percentBadge) percentBadge.textContent = `${percent}%`;
    if (barFill) barFill.style.width = `${percent}%`;
    if (homeCount) homeCount.textContent = `${percent}%`;

    if (labelEl) {
        if (totalCount === 0) {
            labelEl.textContent = 'هنوز درسی به برنامه اضافه نشدههه بچم';
        } else if (percent === 100) {
            labelEl.textContent = `افرینننن دورت بگردمم هر ${totalCount} مبحثوو کامل خوندیییی `;
        } else {
            labelEl.textContent = `${doneCount} از ${totalCount} خوندیییی `;
        }
    }

    if (homeSub) {
        const upcomingExamsCount = Array.from(cachedStudyExams.values()).filter(e => !e.done).length;
        if (upcomingExamsCount > 0) {
            homeSub.textContent = `${upcomingExamsCount} امتحان پیش رو • ${percent}% خوندن`;
        } else if (totalCount > 0) {
            homeSub.textContent = `${doneCount} از ${totalCount} درس خوندهه شده`;
        } else {
            homeSub.textContent = 'امتحانات و برنامه ‌ریزی';
        }
    }

    const filtered = activeStudyDayFilter === 'همه'
        ? allTasks
        : allTasks.filter(([, t]) => t.day === activeStudyDayFilter);

    if (filtered.length === 0) {
        listEl.innerHTML = `
            <div class="sheet-empty-state" style="padding: 24px 14px;">
                <div class="sheet-empty-icon"><i class="fa-solid fa-book-bookmark"></i></div>
                <p>موردی برای نمایش تو «${escapeHtml(activeStudyDayFilter)}» وجود نداره</p>
                <span>از فرم بالا مبحث درسی و روز مطالعه روو اضافه کن زندگیم</span>
            </div>
        `;
        return;
    }

    filtered.forEach(([taskId, data]) => {
        const card = document.createElement('div');
        card.className = `study-task-card ${data.done ? 'done' : ''}`;
        card.onclick = () => window.toggleStudyTask(taskId);

        const timeTag = data.duration
            ? `<span class="study-time-badge"><i class="fa-regular fa-clock"></i> ${escapeHtml(data.duration)}</span>`
            : '';

        card.innerHTML = `
            <button type="button" class="todo-checkbox ${data.done ? 'checked' : ''}">
                <i class="fa-solid fa-check"></i>
            </button>
            <div class="study-task-info">
                <span class="study-task-title">${escapeHtml(data.title || '')}</span>
                <div class="study-task-tags">
                    <span class="study-day-badge">${escapeHtml(data.day || 'شنبه')}</span>
                    ${timeTag}
                </div>
            </div>
            <button type="button" class="todo-item-del" title="حذف" onclick="event.stopPropagation(); deleteStudyTask('${taskId}')">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;
        listEl.appendChild(card);
    });
}

window.addExamItem = async function() {
    const titleInp = document.getElementById('examTitleInp');
    const dateInp = document.getElementById('examDateInp');
    const topicInp = document.getElementById('examTopicInp');

    const title = titleInp ? titleInp.value.trim() : '';
    const examDate = dateInp ? dateInp.value.trim() : '';
    const topic = topicInp ? topicInp.value.trim() : '';

    if (!title) return;

    titleInp.value = '';
    if (dateInp) dateInp.value = '';
    if (topicInp) topicInp.value = '';

    const newId = generateDocId('exam');
    const newRow = {
        id: newId,
        title: title,
        exam_date: examDate || 'به ‌زودییی',
        topic: topic,
        done: false,
        added_by: currentUser,
        created_at: new Date().toISOString()
    };

    try {
        const { error } = await sb.from('study_exams').insert(newRow);
        if (error) throw error;
        cachedStudyExams.set(newId, mapStudyExamRow(newRow));
        renderStudyExamsList();
    } catch (err) {
        console.error(err);
        alert("خطا در ثبت امتحان.");
    }
};

window.toggleExamDone = async function(examId) {
    const data = cachedStudyExams.get(examId);
    if (!data) return;
    const nextDone = !data.done;
    data.done = nextDone;
    renderStudyExamsList();
    if (navigator.vibrate) navigator.vibrate(20);
    try {
        const { error } = await sb.from('study_exams').update({ done: nextDone }).eq('id', examId);
        if (error) throw error;
    } catch (err) {
        console.error(err);
    }
};

window.deleteExamItem = async function(examId) {
    try {
        const { error } = await sb.from('study_exams').delete().eq('id', examId);
        if (error) throw error;
        cachedStudyExams.delete(examId);
        renderStudyExamsList();
    } catch (err) {
        console.error(err);
    }
};

function renderStudyExamsList() {
    const studyExamsListEl = document.getElementById('studyExamsList');
    if (studyExamsListEl) studyExamsListEl.innerHTML = '';

    const sorted = Array.from(cachedStudyExams.values()).sort((a, b) => {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    if (sorted.length === 0) {
        if (studyExamsListEl) {
            studyExamsListEl.innerHTML = `
                <div class="sheet-empty-state" style="padding: 24px 14px;">
                    <div class="sheet-empty-icon" style="color: #e11d48;"><i class="fa-regular fa-bell"></i></div>
                    <p>هنوز امتحانی تو لیست ثبت نکردی دور سرت بگردم</p>
                    <span>امتحانات پیش‌ روت تو طول هفته روو با تاریخ و مبحث تو  بالا ثبت کن زندگیم</span>
                </div>
            `;
        }
        renderStudyTasksList();
        return;
    }

    sorted.forEach((data) => {
        const examId = data.id;
        const card = document.createElement('div');
        card.className = `study-exam-card ${data.done ? 'done' : ''}`;
        card.innerHTML = `
            <div class="study-exam-right" onclick="toggleExamDone('${examId}')" style="cursor: pointer;">
                <div class="study-exam-icon">
                    <i class="fa-solid ${data.done ? 'fa-check' : 'fa-graduation-cap'}"></i>
                </div>
                <div class="study-exam-details">
                    <h4 class="study-exam-title" style="${data.done ? 'text-decoration: line-through; opacity: 0.7;' : ''}">${escapeHtml(data.title || '')}</h4>
                    ${data.topic ? `<span class="study-exam-topic">${escapeHtml(data.topic)}</span>` : ''}
                    <span class="study-exam-date"><i class="fa-regular fa-calendar-days"></i> ${escapeHtml(data.examDate || '')}</span>
                </div>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
                <button type="button" class="todo-checkbox ${data.done ? 'checked' : ''}" onclick="toggleExamDone('${examId}')" title="برگزار شد">
                    <i class="fa-solid fa-check"></i>
                </button>
                <button type="button" class="todo-item-del" onclick="deleteExamItem('${examId}')" title="حذف امتحان">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
        `;
        if (studyExamsListEl) studyExamsListEl.appendChild(card);
    });

    renderStudyTasksList();
}

// ==================== رندر پروفایل کاربران و پیام‌های چت ====================
function applyPartnerProfileUI(pData) {
    if (!pData) return;
    const statusEl = document.getElementById('userStatusText');
    const dotEl = document.getElementById('statusDot');
    const homeDotEl = document.getElementById('homeCardStatusDot');
    const headerAvatar = document.getElementById('headerPartnerAvatar');
    const homeCardAvatar = document.getElementById('homeCardPartnerAvatar');
    const partnerModalStatus = document.getElementById('partnerModalStatus');
    const homeChatSubtitle = document.getElementById('homeChatCardSubtitle');

    if (pData.sounds !== undefined) {
        partnerProfileData.sounds = extractUserSounds(pData);
    }

    if (pData.isTyping) {
        statusEl.innerHTML = `<span class="typing-label">دارمم مینیویسم</span><span class="typing-dots"><span></span><span></span><span></span></span>`;
        statusEl.className = "user-status typing";
        dotEl.className = "online-dot online";
        homeDotEl.className = "card-online-dot online";
        homeChatSubtitle.textContent = "دارمم مینیویسم...";
        homeChatSubtitle.style.color = "#4f46e5";
    } else if (pData.isOnline) {
        statusEl.textContent = "انلاینمم";
        statusEl.className = "user-status online";
        dotEl.className = "online-dot online";
        homeDotEl.className = "card-online-dot online";
        if (partnerModalStatus) partnerModalStatus.textContent = "انلاینمم";
        if (homeChatSubtitle.textContent === "..." || homeChatSubtitle.textContent === "دارمم مینیویسم...") {
            homeChatSubtitle.textContent = homeChatSubtitle.dataset.lastMsg || "گفتگوی خصوصی شما";
            homeChatSubtitle.style.color = "";
        }
    } else {
        let timeStr = "اخیرااا";
        if (pData.lastSeen) {
            const date = pData.lastSeen;
            timeStr = date.getHours().toString().padStart(2, '0') + ":" + date.getMinutes().toString().padStart(2, '0');
        }
        statusEl.textContent = "اخرین بازدیدم " + timeStr;
        statusEl.className = "user-status";
        dotEl.className = "online-dot";
        homeDotEl.className = "card-online-dot";
        if (partnerModalStatus) partnerModalStatus.textContent = "اخرین بازدیدم  " + timeStr;
        if (homeChatSubtitle.textContent === "دارمم مینیویسم...") {
            homeChatSubtitle.textContent = homeChatSubtitle.dataset.lastMsg || "گفتگوی خصوصی شما";
            homeChatSubtitle.style.color = "";
        }
    }

    if (pData.profilePic) {
        partnerProfileData.pic = `url(${pData.profilePic})`;
    } else {
        partnerProfileData.pic = `url("${defaultAvatarSVG}")`;
    }
    if (pData.bio !== undefined) partnerProfileData.bio = pData.bio;
    headerAvatar.style.backgroundImage = partnerProfileData.pic;
    homeCardAvatar.style.backgroundImage = partnerProfileData.pic;
    if (window.refreshInstaAvatars) window.refreshInstaAvatars();

    document.getElementById('partnerProfileBio').textContent = partnerProfileData.bio || "چیزیی بیو نذاشتمم";
    document.getElementById('partnerProfilePic').style.backgroundImage = partnerProfileData.pic;

    // همگام‌سازی وضعیت زنده پارتنر در هدر دنیای مدیریت مهدی
    const adminDot = document.getElementById('adminPartnerDot');
    const adminStatus = document.getElementById('adminPartnerStatusLabel');
    if (adminDot && adminStatus) {
        if (pData.isTyping) {
            adminDot.className = 'admin-live-dot online';
            adminStatus.textContent = 'پارمیس در حال تایپ در چته...';
        } else if (pData.inDrawGame && pData.isOnline) {
            adminDot.className = 'admin-live-dot online';
            adminStatus.textContent = 'پارمیس الان تو بازی نقاشیه 🎨';
        } else if (pData.isOnline) {
            adminDot.className = 'admin-live-dot online';
            adminStatus.textContent = 'پارمیس الان آنلاینه ✨';
        } else {
            let lastStr = 'آفلاین';
            if (pData.lastSeen) {
                lastStr = 'آخرین بازدید ' + pData.lastSeen.getHours().toString().padStart(2, '0') + ':' + pData.lastSeen.getMinutes().toString().padStart(2, '0');
            }
            adminDot.className = 'admin-live-dot';
            adminStatus.textContent = `پارمیس • ${lastStr}`;
        }
    }
}

function applyMyProfileUI(myData) {
    if (!myData) return;
    if (myData.sounds !== undefined) {
        myProfileData.sounds = extractUserSounds(myData);
    }
    if (myData.profilePic) {
        myProfileData.pic = `url(${myData.profilePic})`;
        myProfileData.hasCustomPic = true;
    } else {
        myProfileData.pic = `url("${defaultAvatarSVG}")`;
        myProfileData.hasCustomPic = false;
    }
    if (myData.bio !== undefined) myProfileData.bio = myData.bio;
    document.getElementById('settingsProfilePic').style.backgroundImage = myProfileData.pic;
    document.getElementById('homeMyAvatar').style.backgroundImage = myProfileData.pic;
    if (window.refreshInstaAvatars) window.refreshInstaAvatars();
    const removeBtn = document.getElementById('removeProfilePicBtn');
    if (removeBtn) removeBtn.style.display = myProfileData.hasCustomPic ? 'inline-flex' : 'none';
}

// ==================== رندر تفاضلی (Diff) پیام‌ها + Event Delegation برای سرعت بالا در چت‌های طولانی ====================
const chatDomMap = new Map(); // docId -> { wrapper, signature }
const chatSepMap = new Map(); // dateKey -> { el, label }
let chatEventsBound = false;

function setupChatEventDelegation(chatMessages) {
    if (!chatMessages || chatEventsBound) return;
    chatEventsBound = true;

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    let lastTapTime = 0;
    let lastTapId = null;
    let activeWrapper = null;
    let activeMsgDiv = null;
    let activeSwipeIcon = null;
    let activeDocId = null;
    let startX = 0;
    let startY = 0;
    let currentPullX = 0;
    let isSwiping = false;
    let longPressTimer = null;
    let touchedInsideBubble = false;

    function resetActiveSwipe(animate = true) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
        if (activeMsgDiv) {
            activeMsgDiv.style.transition = animate ? 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)' : 'none';
            activeMsgDiv.style.transform = 'translateX(0)';
        }
        if (activeSwipeIcon) {
            activeSwipeIcon.style.opacity = '0';
        }
        isSwiping = false;
        currentPullX = 0;
        activeWrapper = null;
        activeMsgDiv = null;
        activeSwipeIcon = null;
        activeDocId = null;
        touchedInsideBubble = false;
    }

    chatMessages.addEventListener('click', (e) => {
        const magicBtn = e.target.closest('.voice-magic-btn');
        if (magicBtn) {
            e.stopPropagation();
            const wrapper = magicBtn.closest('.message-wrapper');
            const docId = wrapper?.dataset.id;
            if (!docId) return;
            if (isSelectionMode) {
                toggleMessageSelection(docId);
                return;
            }
            const data = cachedMessages.get(docId);
            if (data) window.playMessageVoiceEffect(data.sender, data.text, false);
            return;
        }

        if (isSelectionMode) {
            const wrapper = e.target.closest('.message-wrapper');
            if (wrapper && wrapper.dataset.id) {
                e.stopPropagation();
                toggleMessageSelection(wrapper.dataset.id);
            }
        }
    });

    chatMessages.addEventListener('touchstart', (e) => {
        if (isSelectionMode || !e.touches || e.touches.length !== 1) return;
        const wrapper = e.target.closest('.message-wrapper');
        if (!wrapper || !wrapper.dataset.id) return;
        const docId = wrapper.dataset.id;
        const data = cachedMessages.get(docId);
        if (!data) return;

        activeWrapper = wrapper;
        activeDocId = docId;
        activeMsgDiv = wrapper.querySelector('.message');
        activeSwipeIcon = wrapper.querySelector('.swipe-reply-icon');
        if (!activeMsgDiv) return;

        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentPullX = 0;
        isSwiping = true;
        touchedInsideBubble = !!e.target.closest('.message');
        activeMsgDiv.style.transition = 'none';

        if (touchedInsideBubble) {
            const isMe = data.sender === currentUser;
            clearTimeout(longPressTimer);
            longPressTimer = setTimeout(() => {
                isSwiping = false;
                if (navigator.vibrate) navigator.vibrate(40);
                const latest = cachedMessages.get(docId);
                if (latest) {
                    showActions(docId, isMe, latest.sender, latest.text, latest.liked);
                }
            }, 600);
        }
    }, { passive: true });

    chatMessages.addEventListener('touchmove', (e) => {
        if (isSelectionMode || !activeMsgDiv || !e.touches || e.touches.length === 0) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            clearTimeout(longPressTimer);
        }
        if (!isSwiping) return;

        if (Math.abs(dy) > Math.abs(dx) && Math.abs(currentPullX) < 10) {
            isSwiping = false;
            activeMsgDiv.style.transform = 'translateX(0)';
            if (activeSwipeIcon) activeSwipeIcon.style.opacity = '0';
            return;
        }

        let diffX = dx;
        if (diffX > 0) diffX = 0;
        if (diffX < -64) diffX = -64;
        currentPullX = diffX;

        if (diffX < -6) {
            activeMsgDiv.style.transform = `translateX(${diffX}px)`;
            const ratio = Math.min(1, Math.abs(diffX) / 46);
            if (activeSwipeIcon) {
                activeSwipeIcon.style.opacity = ratio;
                activeSwipeIcon.style.transform = `translateY(-50%) scale(${0.6 + ratio * 0.4})`;
            }
        }
    }, { passive: true });

    chatMessages.addEventListener('touchend', (e) => {
        clearTimeout(longPressTimer);
        if (isSelectionMode || !activeDocId) {
            resetActiveSwipe(true);
            return;
        }

        const docId = activeDocId;
        const msgDiv = activeMsgDiv;
        const pullX = currentPullX;
        const wasSwiping = isSwiping;
        const inside = touchedInsideBubble;
        const data = cachedMessages.get(docId);

        if (inside && data && !e.target.closest('.voice-magic-btn')) {
            const now = Date.now();
            const tapLength = now - lastTapTime;
            if (lastTapId === docId && tapLength < 320 && tapLength > 0 && Math.abs(pullX) < 10) {
                toggleLike(docId, !!data.liked, msgDiv);
                e.preventDefault();
                lastTapTime = 0;
                lastTapId = null;
            } else {
                lastTapTime = now;
                lastTapId = docId;
            }
        }

        resetActiveSwipe(true);

        if (wasSwiping && pullX <= -44 && data) {
            triggerReply(docId, data.sender, data.text);
        }
    });

    chatMessages.addEventListener('touchcancel', () => {
        resetActiveSwipe(true);
    }, { passive: true });

    if (!isMobile) {
        chatMessages.addEventListener('dblclick', (e) => {
            if (isSelectionMode || e.target.closest('.voice-magic-btn')) return;
            const msgDiv = e.target.closest('.message');
            const wrapper = msgDiv?.closest('.message-wrapper');
            const docId = wrapper?.dataset.id;
            const data = docId ? cachedMessages.get(docId) : null;
            if (data) toggleLike(docId, !!data.liked, msgDiv);
        });

        chatMessages.addEventListener('contextmenu', (e) => {
            const msgDiv = e.target.closest('.message');
            if (!msgDiv || isSelectionMode) return;
            const wrapper = msgDiv.closest('.message-wrapper');
            const docId = wrapper?.dataset.id;
            const data = docId ? cachedMessages.get(docId) : null;
            if (!data) return;
            e.preventDefault();
            showActions(docId, data.sender === currentUser, data.sender, data.text, data.liked);
        });
    }
}

function buildMessageSignature(data, isMe, isSelected, timeString, isMagicMsg) {
    const replySig = data.replyTo ? `${data.replyTo.sender || ''}|${data.replyTo.text || ''}` : '';
    return `${isMe ? 1 : 0}|${data.text || ''}|${data.seen ? 1 : 0}|${data.liked ? 1 : 0}|${data.edited ? 1 : 0}|${isSelected ? 1 : 0}|${timeString}|${isMagicMsg ? 1 : 0}|${replySig}`;
}

function populateMessageWrapper(msgWrapper, data, isMe, isSelected, timeString, isMagicMsg) {
    const docId = data.id;
    msgWrapper.className = `message-wrapper ${isMe ? 'sent-wrapper' : 'received-wrapper'} ${isSelected ? 'selected' : ''}`;
    msgWrapper.dataset.id = docId;

    let replyBlock = '';
    if (data.replyTo) {
        replyBlock = `
            <div class="replied-msg">
                <div class="replied-sender">${escapeHtml(data.replyTo.sender)}</div>
                <div class="replied-text">${escapeHtml(data.replyTo.text)}</div>
            </div>
        `;
    }

    let checkIcon = '';
    if (isMe) {
        checkIcon = data.seen
            ? `<i class="fa-solid fa-check-double tick-icon seen"></i>`
            : `<i class="fa-solid fa-check tick-icon"></i>`;
    }

    const editedTag = data.edited ? `<span class="edited-label">ویرایش شده</span>` : '';
    const voiceReplayBtn = isMagicMsg
        ? `<button class="voice-magic-btn" type="button" title="پخش صدای کلمه جادویی"><i class="fa-solid fa-volume-high"></i></button>`
        : '';
    const likeBadge = data.liked
        ? `<div class="reaction-pill"><i class="fa-solid fa-heart"></i></div>`
        : '';

    msgWrapper.innerHTML = `
        <div class="select-checkbox"><i class="fa-solid fa-check"></i></div>
        <div class="message ${isMe ? 'sent' : 'received'} ${data.liked ? 'has-reaction' : ''} ${isMagicMsg ? 'magic-message' : ''}" id="msg-${docId}">
            <div class="swipe-reply-icon"><i class="fa-solid fa-reply"></i></div>
            ${replyBlock}
            <div class="message-text">${escapeHtml(data.text)}</div>
            <div class="message-meta">
                ${voiceReplayBtn}
                ${editedTag}
                <span class="message-time">${timeString}</span>
                ${checkIcon}
            </div>
            ${likeBadge}
        </div>
    `;
}

function renderChatMessages(newlyAddedId = null) {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;

    setupChatEventDelegation(chatMessages);

    const wasAtBottom = isInitialMessagesLoad || (chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 150);

    const sorted = Array.from(cachedMessages.values()).sort((a, b) => {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    unreadDocsIds = [];
    const seenNowIds = [];
    let lastMsgText = "هنوز پیامی نفرستادیمم";

    if (sorted.length === 0) {
        chatDomMap.clear();
        chatSepMap.clear();
        chatMessages.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon"><i class="fa-regular fa-comments"></i></div>
                <p>هنوز پیامی ارسال نشده است</p>
                <span>پیاممم بفرستتتت هیهیهیهی</span>
            </div>
        `;
        updateUnreadBadge(0);
        const subEl = document.getElementById('homeChatCardSubtitle');
        subEl.dataset.lastMsg = lastMsgText;
        subEl.textContent = lastMsgText;
        return;
    }

    // حذف حالت خالی اولیه در صورت وجود
    const emptyEl = chatMessages.querySelector('.empty-state');
    if (emptyEl) emptyEl.remove();

    const activeIds = new Set();
    const activeDateKeys = new Set();
    const desiredNodes = [];
    let lastRenderedDateKey = null;

    for (let i = 0; i < sorted.length; i++) {
        const data = sorted[i];
        const isMe = data.sender === currentUser;
        const docId = data.id;
        activeIds.add(docId);

        lastMsgText = (isMe ? "شما: " : "") + data.text;

        if (!isMe && !data.seen) {
            if (activeScreen === 'chat') {
                data.seen = true;
                seenNowIds.push(docId);
            } else {
                unreadDocsIds.push(docId);
            }
        }

        const msgDateObj = data.dateObj || new Date();
        const timeString = msgDateObj.getHours().toString().padStart(2, '0') + ":" + msgDateObj.getMinutes().toString().padStart(2, '0');
        const currentDateKey = getDateKey(msgDateObj);

        if (currentDateKey !== lastRenderedDateKey) {
            lastRenderedDateKey = currentDateKey;
            activeDateKeys.add(currentDateKey);
            const label = formatDateSeparatorLabel(msgDateObj);
            let sepEntry = chatSepMap.get(currentDateKey);
            if (!sepEntry) {
                const sepDiv = document.createElement('div');
                sepDiv.className = 'date-separator';
                sepDiv.dataset.dateKey = currentDateKey;
                sepDiv.innerHTML = `<span>${label}</span>`;
                sepEntry = { el: sepDiv, label };
                chatSepMap.set(currentDateKey, sepEntry);
            } else if (sepEntry.label !== label) {
                sepEntry.label = label;
                sepEntry.el.innerHTML = `<span>${label}</span>`;
            }
            desiredNodes.push(sepEntry.el);
        }

        const isSelected = selectedMsgIds.has(docId);
        const isMagicMsg = detectMagicKey(data.text) !== null;
        const sig = buildMessageSignature(data, isMe, isSelected, timeString, isMagicMsg);

        let entry = chatDomMap.get(docId);
        if (!entry) {
            const msgWrapper = document.createElement('div');
            populateMessageWrapper(msgWrapper, data, isMe, isSelected, timeString, isMagicMsg);
            if (newlyAddedId && docId === newlyAddedId) {
                msgWrapper.style.animation = "msgAppear 0.28s cubic-bezier(0.16, 1, 0.3, 1) both";
            }
            entry = { wrapper: msgWrapper, signature: sig };
            chatDomMap.set(docId, entry);
        } else if (entry.signature !== sig) {
            populateMessageWrapper(entry.wrapper, data, isMe, isSelected, timeString, isMagicMsg);
            entry.signature = sig;
        }
        desiredNodes.push(entry.wrapper);
    }

    // پاکسازی نودهای حذف‌شده از DOM و کش
    for (const [id, entry] of chatDomMap.entries()) {
        if (!activeIds.has(id)) {
            entry.wrapper.remove();
            chatDomMap.delete(id);
        }
    }
    for (const [dKey, sepEntry] of chatSepMap.entries()) {
        if (!activeDateKeys.has(dKey)) {
            sepEntry.el.remove();
            chatSepMap.delete(dKey);
        }
    }

    // هماهنگ‌سازی کم‌هزینه ترتیب نودها بدون بازسازی کل DOM
    let cursor = chatMessages.firstElementChild;
    for (let i = 0; i < desiredNodes.length; i++) {
        const node = desiredNodes[i];
        if (cursor === node) {
            cursor = cursor.nextElementSibling;
        } else {
            chatMessages.insertBefore(node, cursor);
        }
    }

    if (seenNowIds.length > 0) {
        sb.from('messages').update({ seen: true }).in('id', seenNowIds).then(() => {}).catch(() => {});
    }

    updateUnreadBadge(unreadDocsIds.length);
    const subEl = document.getElementById('homeChatCardSubtitle');
    subEl.dataset.lastMsg = lastMsgText;
    if (subEl.textContent !== "دارمم مینیویسم...") {
        subEl.textContent = lastMsgText;
    }

    if (isSearchOpen) {
        performChatSearch();
    } else if (activeScreen === 'chat' && wasAtBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
}

// ==================== بارگذاری سریع و مرحله‌ای (اولویت‌بندی‌شده) و همگام‌سازی زنده ====================
const LIGHT_USER_COLUMNS = 'username, is_online, is_typing, in_draw_game, last_seen, profile_pic, bio, mood';
const INITIAL_RECENT_MESSAGES_LIMIT = 60;

async function loadUserSoundsInBackground(partnerName) {
    if (soundsLoaded) return;
    try {
        await getDb();
        const { data, error } = await sb
            .from('users')
            .select('username, sounds')
            .in('username', [currentUser, partnerName]);
        if (error || !data) return;
        data.forEach(uRow => {
            const extracted = extractUserSounds({ sounds: uRow.sounds });
            if (uRow.username === partnerName) partnerProfileData.sounds = extracted;
            if (uRow.username === currentUser) myProfileData.sounds = extracted;
        });
        soundsLoaded = true;
    } catch (err) {
        console.warn("Lazy sounds load skipped:", err);
    }
}

async function loadFullMessagesArchiveInBackground() {
    if (fullMessagesArchiveLoaded) return;
    try {
        const allRows = await fetchAllRows('messages', 'created_at', true);
        let addedOlderCount = 0;
        allRows.forEach(r => {
            notifiedMessageIds.add(r.id);
            if (!cachedMessages.has(r.id)) {
                cachedMessages.set(r.id, mapMessageRow(r));
                addedOlderCount++;
            }
        });
        fullMessagesArchiveLoaded = true;
        if (addedOlderCount > 0) {
            const chatMessages = document.getElementById('chatMessages');
            const prevScrollHeight = chatMessages ? chatMessages.scrollHeight : 0;
            const prevScrollTop = chatMessages ? chatMessages.scrollTop : 0;
            const wasNearBottom = chatMessages
                ? (chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 150)
                : true;
            renderChatMessages();
            if (chatMessages && activeScreen === 'chat' && !wasNearBottom) {
                chatMessages.scrollTop = prevScrollTop + (chatMessages.scrollHeight - prevScrollHeight);
            }
        }
    } catch (err) {
        console.warn("Archive messages background load error:", err);
    }
}

async function refreshPriorityChatAndUsers() {
    await getDb();
    const partnerName = (currentUser === "مهدی") ? "پارمیس" : "مهدی";
    const [usersRes, recentMsgsRes] = await Promise.all([
        sb.from('users').select(LIGHT_USER_COLUMNS).in('username', [currentUser, partnerName]),
        sb.from('messages').select('*').order('created_at', { ascending: false }).limit(INITIAL_RECENT_MESSAGES_LIMIT)
    ]);

    if (usersRes.data) {
        usersRes.data.forEach(uRow => {
            const mapped = mapUserRow(uRow);
            if (uRow.username === partnerName) applyPartnerProfileUI(mapped);
            if (uRow.username === currentUser) applyMyProfileUI(mapped);
        });
    }

    const recentRows = Array.isArray(recentMsgsRes.data) ? [...recentMsgsRes.data].reverse() : [];
    const recentIds = new Set(recentRows.map(r => r.id));

    let newestExternalMsg = null;
    if (!fullMessagesArchiveLoaded && cachedMessages.size === 0) {
        recentRows.forEach(r => {
            const m = mapMessageRow(r);
            cachedMessages.set(m.id, m);
            notifiedMessageIds.add(m.id);
        });
    } else {
        // همگام‌سازی پنجره آخرین پیام‌ها بدون پاک کردن آرشیو پیام‌های قدیمی‌تر
        if (recentRows.length > 0) {
            const oldestRecentTime = new Date(recentRows[0].created_at).getTime();
            for (const [id, msg] of cachedMessages.entries()) {
                const msgTime = new Date(msg.createdAt).getTime();
                if (msgTime >= oldestRecentTime && !recentIds.has(id)) {
                    cachedMessages.delete(id);
                }
            }
        }
        recentRows.forEach(r => {
            const m = mapMessageRow(r);
            cachedMessages.set(m.id, m);
            if (isInitialMessagesLoad) {
                notifiedMessageIds.add(m.id);
            } else if (!notifiedMessageIds.has(m.id)) {
                notifiedMessageIds.add(m.id);
                newestExternalMsg = m;
            }
        });
    }

    if (newestExternalMsg) {
        if (detectMagicKey(newestExternalMsg.text)) {
            triggerMagicVisualParticles();
        }
        if (newestExternalMsg.sender !== currentUser) {
            window.playMessageVoiceEffect(newestExternalMsg.sender, newestExternalMsg.text, true);
            dispatchLocalSystemNotification(
                `پیام جدید از ${newestExternalMsg.sender} 💙`,
                newestExternalMsg.text || 'یک پیام جدید ارسال شد',
                'chat-msg-' + newestExternalMsg.id,
                'chat'
            );
        }
    }

    renderChatMessages(newestExternalMsg ? newestExternalMsg.id : null);
    isInitialMessagesLoad = false;
}

async function refreshAllDataSilently() {
    try {
        const partnerName = (currentUser === "مهدی") ? "پارمیس" : "مهدی";

        // مرحله ۱ (فوری): اطلاعات سبک پروفایل (بدون ویس‌های سنگین) + ۶۰ پیام آخر
        await refreshPriorityChatAndUsers();

        // مرحله ۲ (پس‌زمینه): سایر بخش‌ها + آرشیو پیام‌های قدیمی‌تر + فایل‌های صوتی بدون قفل کردن رابط کاربری
        const [memRows, todoRows, instaRows] = await Promise.all([
            fetchAllRows('memories', 'created_at', false),
            fetchAllRows('todo_categories', 'created_at', true),
            fetchAllRows('insta_posts', 'created_at', false)
        ]);

        cachedMemories.clear();
        memRows.forEach(r => cachedMemories.set(r.id, mapMemoryRow(r)));
        renderMemoriesList();

        cachedTodoCategories.clear();
        todoRows.forEach(r => cachedTodoCategories.set(r.id, mapTodoRow(r)));
        renderTodoCategoriesList();

        cachedInstaPosts.clear();
        instaRows.forEach(r => {
            const p = mapInstaRow(r);
            cachedInstaPosts.set(p.id, p);
            if (isInitialInstaLoad) notifiedInstaIds.add(p.id);
        });
        renderInstaFeedList();
        isInitialInstaLoad = false;

        const [taskRows, examRows] = await Promise.all([
            fetchAllRows('study_tasks', 'created_at', true),
            fetchAllRows('study_exams', 'created_at', true)
        ]);

        cachedStudyTasks.clear();
        taskRows.forEach(r => cachedStudyTasks.set(r.id, mapStudyTaskRow(r)));

        cachedStudyExams.clear();
        examRows.forEach(r => cachedStudyExams.set(r.id, mapStudyExamRow(r)));
        renderStudyExamsList();

        // بارگذاری تنظیمات زنده (تم‌ها، یادداشت روزانه، سورپرایز و کارت‌ها)
        loadAppSettingsFromDb();

        // بارگذاری تنبل آرشیو پیام‌های قدیمی‌تر و ویس‌های جادویی در پس‌زمینه
        loadFullMessagesArchiveInBackground();
        loadUserSoundsInBackground(partnerName);
    } catch (err) {
        console.error("Supabase data refresh error:", err);
    }
}

function startFallbackSyncIfNeeded() {
    if (fallbackSyncTimer) return;
    fallbackSyncTimer = setInterval(() => {
        if (isRealtimeConnected || document.visibilityState !== 'visible' || !sb) return;
        refreshPriorityChatAndUsers().catch(() => {});
    }, 5000);
}

function setupSupabaseRealtime(partnerName) {
    if (appRealtimeChannel) {
        sb.removeChannel(appRealtimeChannel);
        appRealtimeChannel = null;
    }

    appRealtimeChannel = sb.channel('parmisapp-realtime-hub')
        // ۱. تغییرات وضعیت و پروفایل کاربران
        .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (payload) => {
            const row = payload.new;
            if (!row) return;
            const mapped = mapUserRow(row);
            if (row.username === partnerName) applyPartnerProfileUI(mapped);
            if (row.username === currentUser) applyMyProfileUI(mapped);
        })
        // ۲. پیام‌های چت زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
                const newMsg = mapMessageRow(payload.new);
                cachedMessages.set(newMsg.id, newMsg);

                if (!isInitialMessagesLoad && !notifiedMessageIds.has(newMsg.id)) {
                    notifiedMessageIds.add(newMsg.id);
                    const isFromPartner = newMsg.sender !== currentUser;
                    if (detectMagicKey(newMsg.text)) {
                        triggerMagicVisualParticles();
                    }
                    if (isFromPartner) {
                        window.playMessageVoiceEffect(newMsg.sender, newMsg.text, true);
                        dispatchLocalSystemNotification(
                            `پیام جدید از ${newMsg.sender} 💙`,
                            newMsg.text || 'یک پیام جدید ارسال شد',
                            'chat-msg-' + newMsg.id,
                            'chat'
                        );
                    }
                }
                renderChatMessages(newMsg.id);
            } else if (payload.eventType === 'UPDATE' && payload.new) {
                const updated = mapMessageRow(payload.new);
                cachedMessages.set(updated.id, updated);
                renderChatMessages();
            } else if (payload.eventType === 'DELETE' && payload.old) {
                cachedMessages.delete(payload.old.id);
                renderChatMessages();
            }
        })
        // ۳. دفترچه خاطرات زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'memories' }, (payload) => {
            if (payload.eventType === 'DELETE' && payload.old) {
                cachedMemories.delete(payload.old.id);
            } else if (payload.new) {
                const m = mapMemoryRow(payload.new);
                cachedMemories.set(m.id, m);
            }
            renderMemoriesList();
        })
        // ۴. کارهایی که باید انجام بدیم زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_categories' }, (payload) => {
            if (payload.eventType === 'DELETE' && payload.old) {
                cachedTodoCategories.delete(payload.old.id);
            } else if (payload.new) {
                const c = mapTodoRow(payload.new);
                cachedTodoCategories.set(c.id, c);
            }
            renderTodoCategoriesList();
        })
        // ۵. پست‌های مینی‌اینستاگرام زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'insta_posts' }, (payload) => {
            if (payload.eventType === 'DELETE' && payload.old) {
                cachedInstaPosts.delete(payload.old.id);
            } else if (payload.new) {
                const p = mapInstaRow(payload.new);
                cachedInstaPosts.set(p.id, p);
                if (payload.eventType === 'INSERT' && !isInitialInstaLoad && !notifiedInstaIds.has(p.id)) {
                    notifiedInstaIds.add(p.id);
                    if (p.author && p.author !== currentUser) {
                        dispatchLocalSystemNotification(
                            `پست جدید در مینی‌اینستاگرام 📸`,
                            `${p.author} یک پست جدید منتشر کرد: ${p.caption || ''}`,
                            'insta-post-' + p.id,
                            'insta'
                        );
                    }
                }
            }
            renderInstaFeedList();
        })
        // ۶. برنامه مطالعه هفتگی زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'study_tasks' }, (payload) => {
            if (payload.eventType === 'DELETE' && payload.old) {
                cachedStudyTasks.delete(payload.old.id);
            } else if (payload.new) {
                const t = mapStudyTaskRow(payload.new);
                cachedStudyTasks.set(t.id, t);
            }
            renderStudyTasksList();
        })
        // ۷. لیست امتحانات زنده
        .on('postgres_changes', { event: '*', schema: 'public', table: 'study_exams' }, (payload) => {
            if (payload.eventType === 'DELETE' && payload.old) {
                cachedStudyExams.delete(payload.old.id);
            } else if (payload.new) {
                const e = mapStudyExamRow(payload.new);
                cachedStudyExams.set(e.id, e);
            }
            renderStudyExamsList();
        })
        // ۸. تنظیمات زنده برنامه (تم‌ها، یادداشت روزانه، سورپرایز و کنترل کارت‌ها از پنل مهدی)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (payload) => {
            const row = payload.new;
            if (row && row.id === 'global' && row.config) {
                applyAppSettings(row.config, { isInitial: false });
            }
        })
        .subscribe((status) => {
            isRealtimeConnected = (status === 'SUBSCRIBED');
            if (isRealtimeConnected) {
                console.log('✅ Supabase Realtime connected');
            }
        });
}


// ==================== شمارنده زنده مدت رابطه (از ۲۶ اردیبهشت ۱۴۰۵ ساعت ۱۸:۵۶ به وقت ایران) ====================
const RELATIONSHIP_START_MS = Date.parse('2026-05-16T18:56:00+03:30');

function updateRelationshipTimer() {
    if (typeof window.__updateRelationshipTimer === 'function') {
        window.__updateRelationshipTimer();
        return;
    }
    const daysEl = document.getElementById('relDaysNum');
    const hoursEl = document.getElementById('relHoursNum');
    const minsEl = document.getElementById('relMinutesNum');
    const secsEl = document.getElementById('relSecondsNum');
    if (!daysEl || !hoursEl || !minsEl || !secsEl) return;

    const diffMs = Math.max(0, Date.now() - RELATIONSHIP_START_MS);
    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const remAfterDays = totalSeconds % 86400;
    const hours = Math.floor(remAfterDays / 3600);
    const minutes = Math.floor((remAfterDays % 3600) / 60);
    const seconds = remAfterDays % 60;

    daysEl.textContent = String(days);
    hoursEl.textContent = String(hours).padStart(2, '0');
    minsEl.textContent = String(minutes).padStart(2, '0');
    secsEl.textContent = String(seconds).padStart(2, '0');
}

function startRelationshipTimer() {
    if (typeof window.__startRelationshipTimer === 'function') {
        window.__startRelationshipTimer();
        return;
    }
    updateRelationshipTimer();
    if (window.__relTimerInterval) clearInterval(window.__relTimerInterval);
    window.__relTimerInterval = setInterval(updateRelationshipTimer, 1000);
}


// ==================== ۶. موتور ۵ تم زنده + یادداشت/سورپرایز + دنیای مدیریت مهدی (نسخه ۲۳ — فاز ۲) ====================
const THEME_META_COLORS = {
    classic: '#4f46e5',
    obsidian_gold: '#09090d',
    soft_rose: '#e11d48',
    deep_night: '#0b1120',
    anniversary_gala: '#120e1a'
};

const DEFAULT_APP_SETTINGS = {
    theme: 'classic',
    ambientEnabled: false,
    greetingSubtitle: 'خوش اومدیی تاج سرمم',
    sectionLabel: 'بخش‌ های اپلیکیشن',
    showTimer: true,
    dailyNote: {
        enabled: false,
        icon: '✨',
        title: 'یادداشت امروز',
        text: ''
    },
    announcement: {
        enabled: false,
        text: ''
    },
    visibleCards: {
        chat: true,
        insta: true,
        memories: true,
        todo: true,
        study: true,
        world: true,
        draw: true
    },
    surprise: null,
    anniversary: {
        mode: 'off', // 'off' | 'countdown' | 'live'
        metDateIso: '2025-12-28T00:00:00+03:30', // ۷ دی ۱۴۰۴
        metDateLabel: '۷ دی ۱۴۰۴',
        unlockAtIso: '2026-12-28T00:00:00+03:30', // ۷ دی ۱۴۰۵
        teaserBadge: '✨ سالگرد آشنایی • ۷ دی',
        countdownTitle: 'یه اتفاق قشنگ تو راهه...',
        countdownSubtitle: 'تا باز شدن سورپرایز سالگرد آشناییمون یه کم صبر کن',
        liveTitle: 'یک سال از آشناییمون گذشت! ✨',
        liveSubtitle: 'یه سورپرایز اختصاصی برای ۷ دی برات آماده کردم',
        ctaText: 'باز کردن سورپرایز سالگرد',
        stage1: {
            eyebrow: '۷ دی ۱۴۰۴ — ۷ دی ۱۴۰۵',
            title: 'یک سال از روزی که دنیام قشنگ‌تر شد...',
            subtitle: 'انگشتت رو ۲ ثانیه روی مهر طلایی نگه دار تا سورپرایز باز شه',
            holdText: 'نگه دار...'
        },
        stage2: {
            enabled: true,
            title: 'یه نگاه به سال اول آشناییمون',
            subtitle: 'آمار واقعی تمام لحظه‌هایی که با هم ساختیم',
            footerNote: 'اینا فقط عددن؛ بهترین اتفاق امسالم، خودِ تو بودی ✨'
        },
        stage3: {
            enabled: true,
            title: 'چند تا حرف کوچولو برای تو',
            subtitle: 'روی هر کارت بزن تا برگرده و نوشته‌اش رو بخونی',
            cards: [
                { id: 'fc_1', icon: '🌙', front: 'اولین چیزی که ازت یادمه', back: 'از همون ۷ دی ۱۴۰۴ یه حس عجیب و قشنگ تو دلم افتاد که هنوز هر روز قوی‌تر میشه.' },
                { id: 'fc_2', icon: '✨', front: 'قشنگ‌ترین اتفاق امسالم', back: 'تک‌تک حرف زدن‌هامون، خندیدن‌هامون و بودن تو کنارم، بهترین بخش کل این سال بود.' },
                { id: 'fc_3', icon: '💫', front: 'چیزی که شاید ندونی', back: 'هر بار که اسمت رو صفحه گوشیم میاد، ناخودآگاه لبخند می‌زنم و کل خستگیم می‌ره.' },
                { id: 'fc_4', icon: '👑', front: 'قول من برای سال دوم', back: 'قول میدم سال دوممون پر از خاطره‌های قشنگ‌تر، آرامش بیشتر و خنده‌های از ته دل باشه.' }
            ]
        },
        stage4: {
            enabled: true,
            title: 'نامه سالگرد آشناییمون',
            body: 'سلام قشنگ‌ترین اتفاق زندگیم...\n\nباورم نمیشه یک سال کامل از ۷ دی ۱۴۰۴ گذشت؛ روزی که همه چیز از یه آشنایی ساده شروع شد و تبدیل شد به قشنگ‌ترین بخش روزهام.\n\nممنونم که هستی، که می‌خندی، که با بودنت دنیا رو برام جای بهتری کردی. امیدوارم سال‌های سال کنار هم باشیم و هر سال همین روز رو قشنگ‌تر از قبل جشن بگیریم.',
            signature: 'تا همیشه، مهدی',
            skipBtnText: 'نمایش کامل متن'
        },
        stage5: {
            enabled: true,
            title: 'این ویدیو رو فقط برای تو ساختم',
            subtitle: 'صداش رو زیاد کن و تا آخرش ببین ✨',
            videoUrl: '',
            allowDownload: true
        },
        stage6: {
            enabled: true,
            title: 'یه یادگاری برای سال دوممون',
            subtitle: 'یه جمله یا آرزو برای سال جدید آشناییمون بنویس تا برای همیشه بمونه',
            placeholder: 'حست یا آرزوت برای سال دوممون رو اینجا بنویس قشنگم...',
            submitBtnText: 'ثبت یادگاری سال دوم',
            thankYouTitle: 'یادگاریت برای همیشه ثبت شد ✨',
            closingNote: 'سالگرد اول آشناییمون مبارک قشنگم... مرسی که تو دنیامی 💙',
            saveToMemories: true
        }
    },
    anniversaryTracker: {
        openedAt: null,
        maxStage: 0,
        watchedVideo: false,
        flippedCount: 0,
        wishText: '',
        wishAt: null
    }
};

let appSettings = mergeDefaultAppSettings(readCachedAppSettings());
let adminSelectedNoteIcon = '✨';
let adminSelectedSurpriseEffect = 'stars';
let adminToastTimer = null;
let cachedDrawStats = null;

function readCachedAppSettings() {
    try {
        const raw = localStorage.getItem('parmis_app_settings_cache');
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (e) {
        return null;
    }
}

function mergeDefaultAppSettings(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
        theme: THEME_META_COLORS[src.theme] ? src.theme : DEFAULT_APP_SETTINGS.theme,
        ambientEnabled: Boolean(src.ambientEnabled),
        greetingSubtitle: (typeof src.greetingSubtitle === 'string' && src.greetingSubtitle.trim())
            ? src.greetingSubtitle.trim()
            : DEFAULT_APP_SETTINGS.greetingSubtitle,
        sectionLabel: (typeof src.sectionLabel === 'string' && src.sectionLabel.trim())
            ? src.sectionLabel.trim()
            : DEFAULT_APP_SETTINGS.sectionLabel,
        showTimer: src.showTimer !== undefined ? Boolean(src.showTimer) : true,
        dailyNote: {
            enabled: Boolean(src.dailyNote?.enabled),
            icon: src.dailyNote?.icon || '✨',
            title: src.dailyNote?.title || 'یادداشت امروز',
            text: src.dailyNote?.text || ''
        },
        announcement: {
            enabled: Boolean(src.announcement?.enabled),
            text: src.announcement?.text || ''
        },
        visibleCards: {
            chat: src.visibleCards?.chat !== false,
            insta: src.visibleCards?.insta !== false,
            memories: src.visibleCards?.memories !== false,
            todo: src.visibleCards?.todo !== false,
            study: src.visibleCards?.study !== false,
            world: src.visibleCards?.world !== false,
            draw: src.visibleCards?.draw !== false
        },
        surprise: (src.surprise && typeof src.surprise === 'object') ? src.surprise : null,
        anniversary: mergeDefaultAnniversary(src.anniversary),
        anniversaryTracker: {
            openedAt: src.anniversaryTracker?.openedAt || null,
            maxStage: Number(src.anniversaryTracker?.maxStage || 0),
            watchedVideo: Boolean(src.anniversaryTracker?.watchedVideo),
            flippedCount: Number(src.anniversaryTracker?.flippedCount || 0),
            wishText: src.anniversaryTracker?.wishText || '',
            wishAt: src.anniversaryTracker?.wishAt || null
        }
    };
}

function mergeDefaultAnniversary(raw) {
    const def = DEFAULT_APP_SETTINGS.anniversary;
    const a = (raw && typeof raw === 'object') ? raw : {};
    const validModes = ['off', 'countdown', 'live'];
    const rawCards = Array.isArray(a.stage3?.cards)
        ? a.stage3.cards.map((c, i) => ({
            id: c?.id || ('fc_' + (i + 1)),
            icon: c?.icon || '✨',
            front: c?.front ?? '',
            back: c?.back ?? ''
        }))
        : def.stage3.cards.map(c => ({ ...c }));

    return {
        mode: validModes.includes(a.mode) ? a.mode : def.mode,
        metDateIso: a.metDateIso || def.metDateIso,
        metDateLabel: a.metDateLabel || def.metDateLabel,
        unlockAtIso: a.unlockAtIso || def.unlockAtIso,
        teaserBadge: a.teaserBadge ?? def.teaserBadge,
        countdownTitle: a.countdownTitle ?? def.countdownTitle,
        countdownSubtitle: a.countdownSubtitle ?? def.countdownSubtitle,
        liveTitle: a.liveTitle ?? def.liveTitle,
        liveSubtitle: a.liveSubtitle ?? def.liveSubtitle,
        ctaText: a.ctaText ?? def.ctaText,
        stage1: {
            eyebrow: a.stage1?.eyebrow ?? def.stage1.eyebrow,
            title: a.stage1?.title ?? def.stage1.title,
            subtitle: a.stage1?.subtitle ?? def.stage1.subtitle,
            holdText: a.stage1?.holdText ?? def.stage1.holdText
        },
        stage2: {
            enabled: a.stage2?.enabled !== false,
            title: a.stage2?.title ?? def.stage2.title,
            subtitle: a.stage2?.subtitle ?? def.stage2.subtitle,
            footerNote: a.stage2?.footerNote ?? def.stage2.footerNote
        },
        stage3: {
            enabled: a.stage3?.enabled !== false,
            title: a.stage3?.title ?? def.stage3.title,
            subtitle: a.stage3?.subtitle ?? def.stage3.subtitle,
            cards: rawCards
        },
        stage4: {
            enabled: a.stage4?.enabled !== false,
            title: a.stage4?.title ?? def.stage4.title,
            body: a.stage4?.body ?? def.stage4.body,
            signature: a.stage4?.signature ?? def.stage4.signature,
            skipBtnText: a.stage4?.skipBtnText ?? def.stage4.skipBtnText
        },
        stage5: {
            enabled: a.stage5?.enabled !== false,
            title: a.stage5?.title ?? def.stage5.title,
            subtitle: a.stage5?.subtitle ?? def.stage5.subtitle,
            videoUrl: a.stage5?.videoUrl ?? def.stage5.videoUrl,
            allowDownload: a.stage5?.allowDownload !== false
        },
        stage6: {
            enabled: a.stage6?.enabled !== false,
            title: a.stage6?.title ?? def.stage6.title,
            subtitle: a.stage6?.subtitle ?? def.stage6.subtitle,
            placeholder: a.stage6?.placeholder ?? def.stage6.placeholder,
            submitBtnText: a.stage6?.submitBtnText ?? def.stage6.submitBtnText,
            thankYouTitle: a.stage6?.thankYouTitle ?? def.stage6.thankYouTitle,
            closingNote: a.stage6?.closingNote ?? def.stage6.closingNote,
            saveToMemories: a.stage6?.saveToMemories !== false
        }
    };
}

function renderAmbientSparkles(shouldShow) {
    const layer = document.getElementById('themeAmbientLayer');
    if (!layer) return;
    if (!shouldShow) {
        layer.classList.remove('active');
        layer.innerHTML = '';
        return;
    }
    if (layer.children.length === 0) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < 24; i++) {
            const dot = document.createElement('span');
            dot.className = 'ambient-sparkle';
            const size = 2.5 + Math.random() * 4;
            dot.style.width = `${size}px`;
            dot.style.height = `${size}px`;
            dot.style.left = `${Math.random() * 100}%`;
            dot.style.top = `${Math.random() * 100}%`;
            dot.style.setProperty('--dur', `${3.5 + Math.random() * 4.5}s`);
            dot.style.setProperty('--delay', `${Math.random() * 3.5}s`);
            frag.appendChild(dot);
        }
        layer.appendChild(frag);
    }
    layer.classList.add('active');
}

function applyAppSettings(rawCfg, { isInitial = false } = {}) {
    appSettings = mergeDefaultAppSettings(rawCfg);

    // ۱. اعمال تم زنده روی کل برنامه و نوار مرورگر
    document.documentElement.setAttribute('data-theme', appSettings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && THEME_META_COLORS[appSettings.theme]) {
        metaTheme.setAttribute('content', THEME_META_COLORS[appSettings.theme]);
    }
    try {
        localStorage.setItem('parmis_active_theme', appSettings.theme);
        localStorage.setItem('parmis_app_settings_cache', JSON.stringify(appSettings));
    } catch (e) {}

    // ۲. درخشش و ستاره‌های پس‌زمینه
    renderAmbientSparkles(appSettings.ambientEnabled || appSettings.theme === 'anniversary_gala');

    // ۳. متن‌های سفارشی صفحه هوم
    const subEl = document.getElementById('homeGreetingSubtitle');
    if (subEl) subEl.textContent = appSettings.greetingSubtitle;
    const secLabelEl = document.getElementById('homeSectionLabel');
    if (secLabelEl) secLabelEl.textContent = appSettings.sectionLabel;

    // ۴. بنر اطلاع‌رسانی بالای هوم
    const annEl = document.getElementById('homeAnnouncementBanner');
    const annTxt = document.getElementById('homeAnnouncementText');
    if (annEl && annTxt) {
        if (appSettings.announcement.enabled && appSettings.announcement.text.trim()) {
            annTxt.textContent = appSettings.announcement.text.trim();
            annEl.style.display = 'flex';
        } else {
            annEl.style.display = 'none';
        }
    }

    // ۵. کارت یادداشت روزانه پین‌شده
    const noteEl = document.getElementById('homeDailyNoteCard');
    const noteIconEl = document.getElementById('homeDailyNoteIcon');
    const noteTitleEl = document.getElementById('homeDailyNoteTitle');
    const noteTextEl = document.getElementById('homeDailyNoteText');
    if (noteEl) {
        if (appSettings.dailyNote.enabled && appSettings.dailyNote.text.trim()) {
            if (noteIconEl) noteIconEl.textContent = appSettings.dailyNote.icon || '✨';
            if (noteTitleEl) noteTitleEl.textContent = appSettings.dailyNote.title || 'یادداشت امروز';
            if (noteTextEl) noteTextEl.textContent = appSettings.dailyNote.text.trim();
            noteEl.style.display = 'flex';
        } else {
            noteEl.style.display = 'none';
        }
    }

    // ۶. نمایش یا مخفی‌سازی شمارنده و تک‌تک کارت‌های صفحه هوم
    const timerEl = document.getElementById('relationshipTimerWidget');
    if (timerEl) {
        timerEl.style.display = appSettings.showTimer ? '' : 'none';
    }
    document.querySelectorAll('.bento-grid .square-card[data-card]').forEach(cardEl => {
        const key = cardEl.dataset.card;
        const isVisible = appSettings.visibleCards[key] !== false;
        cardEl.style.display = isVisible ? '' : 'none';
    });

    // ۷. بررسی سورپرایز لحظه‌ای جدید (فقط یک‌بار برای هر شناسه سورپرایز نمایش داده شود)
    if (appSettings.surprise && appSettings.surprise.id && appSettings.surprise.message) {
        const seenId = localStorage.getItem('parmis_seen_surprise_id');
        const isMine = appSettings.surprise.sender === currentUser;
        if (seenId !== appSettings.surprise.id && !isMine) {
            localStorage.setItem('parmis_seen_surprise_id', appSettings.surprise.id);
            showLiveSurpriseModal(appSettings.surprise);
        }
    }

    // ۸. رندر کارت موقت سالگرد آشنایی روی صفحه هوم
    renderHomeAnniversaryCard();

    // ۹. همگام‌سازی کنترل‌های دنیای مدیریت در صورت باز بودن
    if (document.getElementById('mahdiAdminWorld')?.classList.contains('active')) {
        syncAdminWorldControls();
        syncAdminAnniversaryControls();
    }
}

async function loadAppSettingsFromDb() {
    try {
        await getDb();
        const { data, error } = await sb
            .from('app_settings')
            .select('config')
            .eq('id', 'global')
            .maybeSingle();
        if (error) return;
        if (data && data.config) {
            applyAppSettings(data.config, { isInitial: false });
        }
    } catch (err) {
        console.warn('app_settings load skipped:', err);
    }
}

async function saveAppSettingsPatch(patchObj, toastMessage = 'تغییرات با موفقیت اعمال شد ✨') {
    if (currentUser !== 'مهدی') return false;
    try {
        await getDb();
        // اعمال فوری محلی قبل از پاسخ سرور
        const nextLocal = mergeDefaultAppSettings({ ...appSettings, ...patchObj });
        applyAppSettings(nextLocal, { isInitial: false });

        const { data, error } = await sb.rpc('merge_app_settings', {
            p_id: 'global',
            p_patch: patchObj
        });
        if (error) {
            if (isMissingRpcError(error)) {
                const { error: upErr } = await sb
                    .from('app_settings')
                    .upsert({
                        id: 'global',
                        config: nextLocal,
                        updated_at: new Date().toISOString()
                    }, { onConflict: 'id' });
                if (upErr) throw upErr;
            } else {
                throw error;
            }
        } else if (data && typeof data === 'object') {
            applyAppSettings(data, { isInitial: false });
        }

        if (toastMessage) showAdminToast(toastMessage);
        if (navigator.vibrate) navigator.vibrate(20);
        return true;
    } catch (err) {
        console.error('saveAppSettingsPatch error:', err);
        showAdminToast('خطا در ذخیره! مطمئن شو فایل SQL فاز ۲ اجرا شده.');
        return false;
    }
}

// ==================== نمایشگر سینمایی سورپرایز لحظه‌ای ====================
function showLiveSurpriseModal(surpriseObj) {
    const modal = document.getElementById('liveSurpriseModal');
    const layer = document.getElementById('surpriseParticlesLayer');
    const badgeEl = document.getElementById('liveSurpriseBadge');
    const titleEl = document.getElementById('liveSurpriseTitle');
    const msgEl = document.getElementById('liveSurpriseMessage');
    if (!modal || !titleEl || !msgEl) return;

    const effectMap = {
        stars: { badge: '✨', particles: ['✨', '⭐', '🌟', '✦'] },
        hearts: { badge: '💙', particles: ['💙', '🤍', '🩵', '🫂', '✨'] },
        confetti: { badge: '🎉', particles: ['🎉', '🎊', '✨', '🌟', '💫'] },
        petals: { badge: '🌸', particles: ['🌸', '🌷', '🌺', '✨', '💮'] }
    };
    const chosen = effectMap[surpriseObj.effect] || effectMap.stars;

    if (badgeEl) badgeEl.textContent = chosen.badge;
    titleEl.textContent = surpriseObj.title || 'یه سورپرایز برات دارم!';
    msgEl.textContent = surpriseObj.message || '';

    if (layer) {
        layer.innerHTML = '';
        for (let i = 0; i < 34; i++) {
            const p = document.createElement('span');
            p.className = 'surprise-drop-particle';
            p.textContent = chosen.particles[Math.floor(Math.random() * chosen.particles.length)];
            p.style.left = `${Math.random() * 96}%`;
            p.style.fontSize = `${16 + Math.random() * 16}px`;
            p.style.setProperty('--fall-dur', `${2.4 + Math.random() * 2.4}s`);
            p.style.setProperty('--fall-delay', `${Math.random() * 1.6}s`);
            p.style.setProperty('--fall-drift', `${(Math.random() - 0.5) * 90}px`);
            layer.appendChild(p);
        }
    }

    modal.classList.add('active');
    if (navigator.vibrate) navigator.vibrate([30, 50, 40]);
}

window.closeLiveSurpriseModal = function() {
    const modal = document.getElementById('liveSurpriseModal');
    const layer = document.getElementById('surpriseParticlesLayer');
    if (modal) modal.classList.remove('active');
    if (layer) layer.innerHTML = '';
};

// ==================== کنترلر دنیای اختصاصی مدیریت مهدی ====================
function showAdminToast(message) {
    const bar = document.getElementById('adminToastBar');
    if (!bar) return;
    bar.textContent = message;
    bar.classList.add('show');
    clearTimeout(adminToastTimer);
    adminToastTimer = setTimeout(() => bar.classList.remove('show'), 2500);
}

function syncAdminWorldControls() {
    // ۱. تم فعال
    document.querySelectorAll('#adminThemesGrid .theme-choice-card').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.themeId === appSettings.theme);
    });

    const ambToggle = document.getElementById('adminAmbientToggle');
    if (ambToggle) ambToggle.checked = Boolean(appSettings.ambientEnabled);

    const gSubInp = document.getElementById('adminGreetingSubInp');
    if (gSubInp && document.activeElement !== gSubInp) gSubInp.value = appSettings.greetingSubtitle || '';

    const secInp = document.getElementById('adminSectionLabelInp');
    if (secInp && document.activeElement !== secInp) secInp.value = appSettings.sectionLabel || '';

    // ۲. یادداشت روزانه
    const dnToggle = document.getElementById('adminDailyNoteToggle');
    if (dnToggle) dnToggle.checked = Boolean(appSettings.dailyNote.enabled);

    adminSelectedNoteIcon = appSettings.dailyNote.icon || '✨';
    document.querySelectorAll('#adminDailyNoteIcons .admin-ic-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.icon === adminSelectedNoteIcon);
    });

    const dnTitle = document.getElementById('adminDailyNoteTitleInp');
    if (dnTitle && document.activeElement !== dnTitle) dnTitle.value = appSettings.dailyNote.title || '';

    const dnText = document.getElementById('adminDailyNoteTextInp');
    if (dnText && document.activeElement !== dnText) dnText.value = appSettings.dailyNote.text || '';

    // ۳. سوییچ کارت‌ها و شمارنده
    const timerToggle = document.getElementById('adminCardToggle-timer');
    if (timerToggle) timerToggle.checked = Boolean(appSettings.showTimer);

    ['chat', 'insta', 'memories', 'todo', 'study', 'world', 'draw'].forEach(key => {
        const el = document.getElementById(`adminCardToggle-${key}`);
        if (el) el.checked = appSettings.visibleCards[key] !== false;
    });

    const annToggle = document.getElementById('adminAnnounceToggle');
    if (annToggle) annToggle.checked = Boolean(appSettings.announcement.enabled);

    const annInp = document.getElementById('adminAnnounceTextInp');
    if (annInp && document.activeElement !== annInp) annInp.value = appSettings.announcement.text || '';
}

async function refreshAdminLiveStats() {
    let mahdiMsgs = 0;
    let parmisMsgs = 0;
    cachedMessages.forEach(m => {
        if (m.sender === 'مهدی') mahdiMsgs++;
        else if (m.sender === 'پارمیس') parmisMsgs++;
    });
    const totalMsgs = cachedMessages.size;
    const totalMsgsEl = document.getElementById('adminStatTotalMsgs');
    const msgsSplitEl = document.getElementById('adminStatMsgsSplit');
    if (totalMsgsEl) totalMsgsEl.textContent = String(totalMsgs);
    if (msgsSplitEl) msgsSplitEl.textContent = `مهدی: ${mahdiMsgs} • پارمیس: ${parmisMsgs}`;

    let totalLikes = 0;
    cachedInstaPosts.forEach(p => {
        if (Array.isArray(p.likes)) totalLikes += p.likes.length;
    });
    const instaEl = document.getElementById('adminStatInsta');
    const instaLikesEl = document.getElementById('adminStatInstaLikes');
    if (instaEl) instaEl.textContent = String(cachedInstaPosts.size);
    if (instaLikesEl) instaLikesEl.textContent = `کل لایک‌ها: ${totalLikes}`;

    const memEl = document.getElementById('adminStatMemories');
    if (memEl) memEl.textContent = String(cachedMemories.size);

    let todoTotal = 0;
    let todoDone = 0;
    cachedTodoCategories.forEach(c => {
        const items = Array.isArray(c.items) ? c.items : [];
        todoTotal += items.length;
        todoDone += items.filter(i => i.done).length;
    });
    const todoEl = document.getElementById('adminStatTodos');
    const todoCatsEl = document.getElementById('adminStatTodosCats');
    if (todoEl) todoEl.textContent = `${todoDone}/${todoTotal}`;
    if (todoCatsEl) todoCatsEl.textContent = `${cachedTodoCategories.size} سرفصل`;

    const taskTotal = cachedStudyTasks.size;
    let taskDone = 0;
    cachedStudyTasks.forEach(t => { if (t.done) taskDone++; });
    const studyPct = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;
    let upcomingExams = 0;
    cachedStudyExams.forEach(e => { if (!e.done) upcomingExams++; });
    const studyEl = document.getElementById('adminStatStudy');
    const examsEl = document.getElementById('adminStatExams');
    if (studyEl) studyEl.textContent = `${studyPct}%`;
    if (examsEl) examsEl.textContent = `${upcomingExams} امتحان پیش رو`;

    try {
        await getDb();
        const { data } = await sb.from('game_stats').select('*').eq('id', 'drawGame').maybeSingle();
        if (data) cachedDrawStats = data;
    } catch (e) {}

    const drawEl = document.getElementById('adminStatDraw');
    const drawTotEl = document.getElementById('adminStatDrawTotal');
    if (drawEl && cachedDrawStats) {
        drawEl.textContent = `${cachedDrawStats.wins_mahdi || 0} : ${cachedDrawStats.wins_parmis || 0}`;
        if (drawTotEl) drawTotEl.textContent = `مهدی : پارمیس (${cachedDrawStats.total_matches || 0} بازی)`;
    } else if (drawEl) {
        drawEl.textContent = '0 : 0';
    }
}

window.openMahdiAdminWorld = function() {
    if (currentUser !== 'مهدی') return;
    document.querySelectorAll('.dropdown-content').forEach(m => m.classList.remove('show'));
    const world = document.getElementById('mahdiAdminWorld');
    if (!world) return;
    syncAdminWorldControls();
    syncAdminAnniversaryControls(true);
    world.classList.add('active');
    world.setAttribute('aria-hidden', 'false');
    refreshAdminLiveStats();
    if (navigator.vibrate) navigator.vibrate(25);
};

window.closeMahdiAdminWorld = function() {
    const world = document.getElementById('mahdiAdminWorld');
    if (!world) return;
    world.classList.remove('active');
    world.setAttribute('aria-hidden', 'true');
};

window.switchAdminTab = function(tabName) {
    document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.admin-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`adminTabBtn-${tabName}`)?.classList.add('active');
    document.getElementById(`adminPane-${tabName}`)?.classList.add('active');
    if (tabName === 'stats') {
        refreshAdminLiveStats();
    } else if (tabName === 'anniversary') {
        syncAdminAnniversaryControls(false);
    }
};

window.adminSelectTheme = async function(themeId) {
    if (currentUser !== 'مهدی' || !THEME_META_COLORS[themeId]) return;
    const labels = {
        classic: 'کلاسیک روشن',
        obsidian_gold: 'ماه و طلایی',
        soft_rose: 'رزِ نرم',
        deep_night: 'شبِ آرام',
        anniversary_gala: 'گالای ویژه'
    };
    await saveAppSettingsPatch({ theme: themeId }, `تم «${labels[themeId]}» برای هر دو نفر فعال شد ✨`);
    syncAdminWorldControls();
};

window.adminToggleAmbient = async function(enabled) {
    if (currentUser !== 'مهدی') return;
    await saveAppSettingsPatch({ ambientEnabled: Boolean(enabled) }, enabled ? 'ستاره‌های پس‌زمینه روشن شد ✨' : 'ستاره‌های پس‌زمینه خاموش شد');
};

window.adminSaveHomeTexts = async function() {
    if (currentUser !== 'مهدی') return;
    const gSub = document.getElementById('adminGreetingSubInp')?.value.trim() || DEFAULT_APP_SETTINGS.greetingSubtitle;
    const secLbl = document.getElementById('adminSectionLabelInp')?.value.trim() || DEFAULT_APP_SETTINGS.sectionLabel;
    await saveAppSettingsPatch({
        greetingSubtitle: gSub,
        sectionLabel: secLbl
    }, 'متن‌های صفحه هوم ذخیره شد ✨');
};

window.adminPickNoteIcon = function(icon, btnEl) {
    adminSelectedNoteIcon = icon;
    document.querySelectorAll('#adminDailyNoteIcons .admin-ic-pill').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
};

window.adminSaveDailyNote = async function() {
    if (currentUser !== 'مهدی') return;
    const enabled = Boolean(document.getElementById('adminDailyNoteToggle')?.checked);
    const title = document.getElementById('adminDailyNoteTitleInp')?.value.trim() || 'یادداشت امروز';
    const text = document.getElementById('adminDailyNoteTextInp')?.value.trim() || '';
    if (enabled && !text) {
        showAdminToast('اول متن یادداشت رو بنویس!');
        return;
    }
    await saveAppSettingsPatch({
        dailyNote: {
            enabled,
            icon: adminSelectedNoteIcon,
            title,
            text
        }
    }, enabled ? 'یادداشت بالای صفحه هوم پین شد 📌' : 'یادداشت هوم مخفی شد');
};

window.adminPickSurpriseEffect = function(effect, btnEl) {
    adminSelectedSurpriseEffect = effect;
    document.querySelectorAll('#adminSurpriseEffects .admin-effect-pill').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
};

window.adminPreviewSurprise = function() {
    if (currentUser !== 'مهدی') return;
    const title = document.getElementById('adminSurpriseTitleInp')?.value.trim() || 'یه سورپرایز برات دارم!';
    const message = document.getElementById('adminSurpriseMsgInp')?.value.trim() || 'فقط خواستم بگم خیلی دوستت دارم 💙';
    showLiveSurpriseModal({
        effect: adminSelectedSurpriseEffect,
        title,
        message
    });
};

window.adminSendLiveSurprise = async function() {
    if (currentUser !== 'مهدی') return;
    const title = document.getElementById('adminSurpriseTitleInp')?.value.trim() || 'یه سورپرایز برات دارم!';
    const message = document.getElementById('adminSurpriseMsgInp')?.value.trim() || '';
    if (!message) {
        showAdminToast('متن پیام سورپرایز رو بنویس!');
        return;
    }
    const surpriseObj = {
        id: 'srp_' + Date.now(),
        effect: adminSelectedSurpriseEffect,
        title,
        message,
        sender: 'مهدی',
        sentAt: new Date().toISOString()
    };
    const ok = await saveAppSettingsPatch({ surprise: surpriseObj }, 'سورپرایز زنده به گوشی پارمیس پرتاب شد 🚀✨');
    if (ok) {
        const msgInp = document.getElementById('adminSurpriseMsgInp');
        if (msgInp) msgInp.value = '';
    }
};

window.adminToggleFeature = async function(featureKey, enabled) {
    if (currentUser !== 'مهدی') return;
    await saveAppSettingsPatch({ [featureKey]: Boolean(enabled) }, 'وضعیت نمایش به‌روزرسانی شد');
};

window.adminToggleCard = async function(cardKey, enabled) {
    if (currentUser !== 'مهدی') return;
    const nextCards = { ...appSettings.visibleCards, [cardKey]: Boolean(enabled) };
    await saveAppSettingsPatch({ visibleCards: nextCards }, enabled ? 'کارت فعال شد' : 'کارت موقتاً مخفی شد');
};

window.adminSaveAnnouncement = async function() {
    if (currentUser !== 'مهدی') return;
    const enabled = Boolean(document.getElementById('adminAnnounceToggle')?.checked);
    const text = document.getElementById('adminAnnounceTextInp')?.value.trim() || '';
    if (enabled && !text) {
        showAdminToast('متن اطلاع‌رسانی رو وارد کن!');
        return;
    }
    await saveAppSettingsPatch({
        announcement: { enabled, text }
    }, enabled ? 'نوار اطلاع‌رسانی فعال شد 📢' : 'نوار اطلاع‌رسانی خاموش شد');
};

window.adminForceSyncAll = async function() {
    if (currentUser !== 'مهدی') return;
    showAdminToast('در حال همگام‌سازی...');
    await refreshAllDataSilently();
    await refreshAdminLiveStats();
    showAdminToast('همه آمار و داده‌ها سینک شدن ✅');
};

window.adminResetDefaults = async function() {
    if (currentUser !== 'مهدی') return;
    if (!confirm('همه تنظیمات ظاهری (تم، یادداشت، اطلاع‌رسانی و کارت‌ها) برگردن به حالت پیش‌فرض؟')) return;
    await saveAppSettingsPatch({
        theme: DEFAULT_APP_SETTINGS.theme,
        ambientEnabled: DEFAULT_APP_SETTINGS.ambientEnabled,
        greetingSubtitle: DEFAULT_APP_SETTINGS.greetingSubtitle,
        sectionLabel: DEFAULT_APP_SETTINGS.sectionLabel,
        showTimer: DEFAULT_APP_SETTINGS.showTimer,
        dailyNote: { ...DEFAULT_APP_SETTINGS.dailyNote },
        announcement: { ...DEFAULT_APP_SETTINGS.announcement },
        visibleCards: { ...DEFAULT_APP_SETTINGS.visibleCards }
    }, 'تنظیمات به حالت پیش‌فرض برگشت 🔄');
    syncAdminWorldControls();
};




// ==================== ۷. موتور کامل سالگرد آشنایی (فاز ۳ — نسخه ۲۴.۰) ====================
let annivCountdownInterval = null;
let annivActiveStages = [];
let annivCurrentStageIdx = 0;
let annivIsPreviewMode = false;
let annivFlippedSet = new Set();
let annivLetterTimer = null;
let annivLetterFullText = '';
let annivHoldFrame = null;
let annivHoldStart = 0;
let annivHoldDone = false;
let adminDraftFlipCards = [];

function toDatetimeLocalValue(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val, fallbackIso) {
    if (!val) return fallbackIso;
    const d = new Date(val);
    if (isNaN(d.getTime())) return fallbackIso;
    return d.toISOString();
}

function isAnniversaryCurrentlyUnlocked() {
    const anniv = appSettings.anniversary;
    if (!anniv) return false;
    if (anniv.mode === 'live') return true;
    if (anniv.mode === 'countdown') {
        const targetMs = Date.parse(anniv.unlockAtIso || '');
        if (!isNaN(targetMs) && Date.now() >= targetMs) {
            return true;
        }
    }
    return false;
}

function renderHomeAnniversaryCard() {
    const cardEl = document.getElementById('homeAnniversaryCard');
    if (!cardEl) return;
    const anniv = appSettings.anniversary;

    if (annivCountdownInterval) {
        clearInterval(annivCountdownInterval);
        annivCountdownInterval = null;
    }

    if (!anniv || anniv.mode === 'off') {
        cardEl.style.display = 'none';
        return;
    }

    const badgeEl = document.getElementById('homeAnnivBadge');
    const chipEl = document.getElementById('homeAnnivStatusChip');
    const titleEl = document.getElementById('homeAnnivTitle');
    const subEl = document.getElementById('homeAnnivSubtitle');
    const cdRow = document.getElementById('homeAnnivCountdownRow');
    const ctaRow = document.getElementById('homeAnnivCtaRow');
    const ctaTxt = document.getElementById('homeAnnivCtaText');

    const unlocked = isAnniversaryCurrentlyUnlocked();
    cardEl.style.display = 'flex';
    cardEl.classList.toggle('mode-live', unlocked);
    if (badgeEl) badgeEl.textContent = anniv.teaserBadge || '✨ سالگرد آشنایی';

    if (unlocked) {
        if (chipEl) chipEl.textContent = 'باز شد! ✨';
        if (titleEl) titleEl.textContent = anniv.liveTitle || 'سالگرد آشناییمون مبارک!';
        if (subEl) subEl.textContent = anniv.liveSubtitle || '';
        if (cdRow) cdRow.style.display = 'none';
        if (ctaRow) ctaRow.style.display = 'flex';
        if (ctaTxt) ctaTxt.textContent = anniv.ctaText || 'باز کردن سورپرایز سالگرد';
    } else {
        if (chipEl) chipEl.textContent = 'قفل شده 🔒';
        if (titleEl) titleEl.textContent = anniv.countdownTitle || 'یه اتفاق قشنگ تو راهه...';
        if (subEl) subEl.textContent = anniv.countdownSubtitle || '';
        if (cdRow) cdRow.style.display = 'flex';
        if (ctaRow) ctaRow.style.display = 'none';

        const tickCd = () => {
            const targetMs = Date.parse(anniv.unlockAtIso || '');
            const diff = Math.max(0, (isNaN(targetMs) ? 0 : targetMs) - Date.now());
            if (diff <= 0) {
                renderHomeAnniversaryCard();
                return;
            }
            const totalSec = Math.floor(diff / 1000);
            const d = Math.floor(totalSec / 86400);
            const rem = totalSec % 86400;
            const h = Math.floor(rem / 3600);
            const m = Math.floor((rem % 3600) / 60);
            const s = rem % 60;
            const dEl = document.getElementById('annivCdDays');
            const hEl = document.getElementById('annivCdHours');
            const mEl = document.getElementById('annivCdMins');
            const sEl = document.getElementById('annivCdSecs');
            if (dEl) dEl.textContent = String(d).padStart(2, '0');
            if (hEl) hEl.textContent = String(h).padStart(2, '0');
            if (mEl) mEl.textContent = String(m).padStart(2, '0');
            if (sEl) sEl.textContent = String(s).padStart(2, '0');
        };
        tickCd();
        annivCountdownInterval = setInterval(tickCd, 1000);
    }
}

window.handleHomeAnniversaryClick = function() {
    if (isAnniversaryCurrentlyUnlocked()) {
        openAnniversaryJourney(false);
    } else {
        const card = document.getElementById('homeAnniversaryCard');
        if (card) {
            card.classList.remove('is-shake');
            void card.offsetWidth;
            card.classList.add('is-shake');
        }
        if (navigator.vibrate) navigator.vibrate([20, 30, 20]);
    }
};

// ذخیره وضعیت پیشرفت پارمیس در کلید مجزای anniversaryTracker (بدون هیچ تداخلی با تنظیمات مهدی)
async function updateAnniversaryTrackerPatch(partial) {
    if (annivIsPreviewMode || currentUser === 'مهدی') return;
    const nextTracker = {
        ...appSettings.anniversaryTracker,
        ...partial
    };
    appSettings.anniversaryTracker = nextTracker;
    try {
        await getDb();
        const { error } = await sb.rpc('merge_app_settings', {
            p_id: 'global',
            p_patch: { anniversaryTracker: nextTracker }
        });
        if (error && isMissingRpcError(error)) {
            await sb.from('app_settings').upsert({
                id: 'global',
                config: appSettings,
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' });
        }
    } catch (e) {
        console.warn('anniversaryTracker update skipped:', e);
    }
}

function launchAnnivGoldBurst(originX = null, originY = null, count = 28) {
    const layer = document.getElementById('annivCelebrationParticles');
    if (!layer) return;
    const icons = ['✨', '🌟', '✦', '💫', '💛', '🌸'];
    const cx = originX ?? (window.innerWidth / 2);
    const cy = originY ?? (window.innerHeight * 0.45);
    for (let i = 0; i < count; i++) {
        const el = document.createElement('span');
        el.className = 'anniv-burst-spark';
        el.textContent = icons[Math.floor(Math.random() * icons.length)];
        el.style.left = `${cx}px`;
        el.style.top = `${cy}px`;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const dist = 70 + Math.random() * 190;
        el.style.setProperty('--bx', `${Math.round(Math.cos(angle) * dist)}px`);
        el.style.setProperty('--by', `${Math.round(Math.sin(angle) * dist - 40)}px`);
        el.style.setProperty('--b-dur', `${1.4 + Math.random() * 1.1}s`);
        layer.appendChild(el);
        setTimeout(() => el.remove(), 2600);
    }
}

function buildActiveAnniversaryStages(anniv) {
    const list = ['unlock'];
    if (anniv.stage2.enabled) list.push('wrapped');
    if (anniv.stage3.enabled && anniv.stage3.cards.length > 0) list.push('cards');
    if (anniv.stage4.enabled) list.push('letter');
    if (anniv.stage5.enabled && (anniv.stage5.videoUrl || annivIsPreviewMode)) list.push('cinema');
    if (anniv.stage6.enabled) list.push('wish');
    return list;
}

function openAnniversaryJourney(isPreview = false) {
    const overlay = document.getElementById('anniversaryJourneyOverlay');
    if (!overlay) return;
    const anniv = appSettings.anniversary;
    annivIsPreviewMode = Boolean(isPreview);
    annivActiveStages = buildActiveAnniversaryStages(anniv);
    annivCurrentStageIdx = 0;
    annivFlippedSet.clear();
    annivHoldDone = false;

    const previewPill = document.getElementById('annivPreviewPill');
    if (previewPill) previewPill.style.display = annivIsPreviewMode ? 'inline-flex' : 'none';

    populateAnniversaryContent(anniv);
    setupAnnivHoldButton();

    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
    goToAnnivStageIndex(0);

    if (!annivIsPreviewMode && currentUser !== 'مهدی') {
        const patch = { maxStage: Math.max(1, appSettings.anniversaryTracker.maxStage || 0) };
        if (!appSettings.anniversaryTracker.openedAt) {
            patch.openedAt = new Date().toISOString();
        }
        updateAnniversaryTrackerPatch(patch);
    }
}

window.closeAnniversaryJourney = function() {
    clearInterval(annivLetterTimer);
    cancelAnimationFrame(annivHoldFrame);
    const vid = document.getElementById('annivCinemaVideo');
    if (vid) vid.pause();
    const overlay = document.getElementById('anniversaryJourneyOverlay');
    if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
    }
};

window.replayAnniversaryJourney = function() {
    openAnniversaryJourney(annivIsPreviewMode);
};

function populateAnniversaryContent(anniv) {
    // Stage 1
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('annivS1Eyebrow', anniv.stage1.eyebrow || '');
    setTxt('annivS1Title', anniv.stage1.title || '');
    setTxt('annivS1Sub', anniv.stage1.subtitle || '');
    setTxt('annivS1HoldText', anniv.stage1.holdText || 'نگه دار...');

    // Stage 2 (Wrapped)
    setTxt('annivMetLabelChip', `از ${anniv.metDateLabel || '۷ دی ۱۴۰۴'} تا امروز`);
    setTxt('annivS2Title', anniv.stage2.title || '');
    setTxt('annivS2Sub', anniv.stage2.subtitle || '');
    setTxt('annivS2Footer', anniv.stage2.footerNote || '');
    renderAnnivWrappedStats(anniv);

    // Stage 3 (Flip Cards)
    setTxt('annivS3Title', anniv.stage3.title || '');
    setTxt('annivS3Sub', anniv.stage3.subtitle || '');
    renderAnnivFlipCards(anniv.stage3.cards || []);

    // Stage 4 (Letter)
    setTxt('annivS4Title', anniv.stage4.title || '');
    setTxt('annivS4Sign', anniv.stage4.signature || '');
    setTxt('annivS4SkipBtnText', anniv.stage4.skipBtnText || 'نمایش کامل متن');
    annivLetterFullText = anniv.stage4.body || '';

    // Stage 5 (Cinema)
    setTxt('annivS5Title', anniv.stage5.title || '');
    setTxt('annivS5Sub', anniv.stage5.subtitle || '');
    const vidEl = document.getElementById('annivCinemaVideo');
    const noVidEl = document.getElementById('annivNoVideoNote');
    const dlBtn = document.getElementById('annivDownloadVideoBtn');
    const vUrl = (anniv.stage5.videoUrl || '').trim();
    if (vidEl && noVidEl) {
        if (vUrl) {
            vidEl.src = vUrl;
            vidEl.style.display = 'block';
            noVidEl.style.display = 'none';
            vidEl.onplay = () => {
                updateAnniversaryTrackerPatch({ watchedVideo: true });
            };
        } else {
            vidEl.removeAttribute('src');
            vidEl.style.display = 'none';
            noVidEl.style.display = 'flex';
        }
    }
    if (dlBtn) {
        if (vUrl && anniv.stage5.allowDownload) {
            dlBtn.href = vUrl;
            dlBtn.style.display = 'inline-flex';
        } else {
            dlBtn.style.display = 'none';
        }
    }

    // Stage 6 (Year 2 Wish)
    setTxt('annivS6Title', anniv.stage6.title || '');
    setTxt('annivS6Sub', anniv.stage6.subtitle || '');
    setTxt('annivS6BtnText', anniv.stage6.submitBtnText || 'ثبت یادگاری');
    setTxt('annivS6ThanksTitle', anniv.stage6.thankYouTitle || 'ثبت شد قشنگم! ✨');
    setTxt('annivS6Closing', anniv.stage6.closingNote || '');
    const ta = document.getElementById('annivWishTextarea');
    if (ta) {
        ta.placeholder = anniv.stage6.placeholder || '';
        ta.value = '';
    }

    const formBox = document.getElementById('annivWishFormBox');
    const savedBox = document.getElementById('annivWishSavedBox');
    const quoteEl = document.getElementById('annivWishSavedQuote');
    const existingWish = (!annivIsPreviewMode && appSettings.anniversaryTracker?.wishText) ? appSettings.anniversaryTracker.wishText : '';
    if (existingWish && formBox && savedBox && quoteEl) {
        formBox.style.display = 'none';
        quoteEl.textContent = existingWish;
        savedBox.style.display = 'flex';
    } else if (formBox && savedBox) {
        formBox.style.display = 'flex';
        savedBox.style.display = 'none';
    }
}

function renderAnnivWrappedStats(anniv) {
    const grid = document.getElementById('annivWrappedGrid');
    if (!grid) return;

    const metMs = Date.parse(anniv.metDateIso || '2025-12-28T00:00:00+03:30');
    const diffMs = Math.max(0, Date.now() - (isNaN(metMs) ? Date.parse('2025-12-28T00:00:00+03:30') : metMs));
    const metDays = Math.floor(diffMs / 86400000);
    const metHours = Math.floor((diffMs % 86400000) / 3600000);

    let totalMsgs = cachedMessages.size;
    let mahdiMsgs = 0;
    let parmisMsgs = 0;
    let magicWordsCount = 0;
    cachedMessages.forEach(m => {
        if (m.sender === 'مهدی') mahdiMsgs++;
        else if (m.sender === 'پارمیس') parmisMsgs++;
        if (detectMagicKey(m.text)) magicWordsCount++;
    });

    let totalLikes = 0;
    cachedInstaPosts.forEach(p => { if (Array.isArray(p.likes)) totalLikes += p.likes.length; });

    let todoTotal = 0;
    let todoDone = 0;
    cachedTodoCategories.forEach(c => {
        const arr = Array.isArray(c.items) ? c.items : [];
        todoTotal += arr.length;
        todoDone += arr.filter(i => i.done).length;
    });

    const wM = cachedDrawStats ? (cachedDrawStats.wins_mahdi || 0) : 0;
    const wP = cachedDrawStats ? (cachedDrawStats.wins_parmis || 0) : 0;

    grid.innerHTML = `
        <div class="anniv-wrap-card wide">
            <span class="anniv-wrap-ic">🌙</span>
            <strong class="anniv-wrap-val">${metDays} روز و ${metHours} ساعت</strong>
            <span class="anniv-wrap-lbl">از اولین روز آشناییمون (${escapeHtml(anniv.metDateLabel || '۷ دی ۱۴۰۴')})</span>
        </div>
        <div class="anniv-wrap-card">
            <span class="anniv-wrap-ic">💬</span>
            <strong class="anniv-wrap-val">${totalMsgs}</strong>
            <span class="anniv-wrap-lbl">پیام عاشقانه</span>
            <span class="anniv-wrap-sub">مهدی ${mahdiMsgs} • پارمیس ${parmisMsgs}</span>
        </div>
        <div class="anniv-wrap-card">
            <span class="anniv-wrap-ic">✨</span>
            <strong class="anniv-wrap-val">${magicWordsCount}</strong>
            <span class="anniv-wrap-lbl">کلمه جادویی</span>
            <span class="anniv-wrap-sub">دوستت دارم و عاشقتم‌ها</span>
        </div>
        <div class="anniv-wrap-card">
            <span class="anniv-wrap-ic">📸</span>
            <strong class="anniv-wrap-val">${cachedInstaPosts.size}</strong>
            <span class="anniv-wrap-lbl">پست مینی‌اینستا</span>
            <span class="anniv-wrap-sub">${cachedMemories.size} خاطره • ${totalLikes} لایک</span>
        </div>
        <div class="anniv-wrap-card">
            <span class="anniv-wrap-ic">🎨</span>
            <strong class="anniv-wrap-val">${wM} : ${wP}</strong>
            <span class="anniv-wrap-lbl">بازی نقاشیمون</span>
            <span class="anniv-wrap-sub">${todoDone}/${todoTotal} کار انجام‌شده</span>
        </div>
    `;
}

function renderAnnivFlipCards(cards) {
    const grid = document.getElementById('annivFlipCardsGrid');
    const chip = document.getElementById('annivCardsProgressChip');
    if (!grid) return;

    const total = cards.length;
    if (chip) chip.textContent = `۰ از ${total} کارت باز شده ✨`;

    grid.innerHTML = cards.map((c, idx) => `
        <div class="anniv-flip-card" data-card-idx="${idx}" onclick="toggleAnnivFlipCard(this, ${idx}, ${total})">
            <div class="anniv-flip-inner">
                <div class="anniv-flip-face anniv-flip-front">
                    <span class="flip-ic">${escapeHtml(c.icon || '✨')}</span>
                    <strong>${escapeHtml(c.front || '')}</strong>
                    <small>لمس کن تا باز شه</small>
                </div>
                <div class="anniv-flip-face anniv-flip-back">
                    <span class="flip-back-title">${escapeHtml(c.icon || '✨')} ${escapeHtml(c.front || '')}</span>
                    <p>${escapeHtml(c.back || '')}</p>
                </div>
            </div>
        </div>
    `).join('');
}

window.toggleAnnivFlipCard = function(el, idx, total) {
    if (!el) return;
    el.classList.toggle('flipped');
    if (el.classList.contains('flipped')) {
        annivFlippedSet.add(idx);
        if (navigator.vibrate) navigator.vibrate(20);
        const chip = document.getElementById('annivCardsProgressChip');
        if (chip) chip.textContent = `${annivFlippedSet.size} از ${total} کارت باز شده ✨`;
        if (annivFlippedSet.size > (appSettings.anniversaryTracker.flippedCount || 0)) {
            updateAnniversaryTrackerPatch({ flippedCount: annivFlippedSet.size });
        }
    }
};

function startAnnivLetterTyping() {
    clearInterval(annivLetterTimer);
    const bodyEl = document.getElementById('annivLetterTypedBody');
    const signEl = document.getElementById('annivS4Sign');
    const skipBtn = document.getElementById('annivSkipTypeBtn');
    if (!bodyEl) return;

    const fullText = annivLetterFullText || '';
    bodyEl.textContent = '';
    bodyEl.classList.add('typing');
    if (signEl) signEl.style.opacity = '0';
    if (skipBtn) skipBtn.style.display = fullText.length > 0 ? 'inline-flex' : 'none';

    let i = 0;
    annivLetterTimer = setInterval(() => {
        i += 2;
        if (i >= fullText.length) {
            window.annivFinishLetterTyping();
            return;
        }
        bodyEl.textContent = fullText.slice(0, i);
    }, 34);
}

window.annivFinishLetterTyping = function() {
    clearInterval(annivLetterTimer);
    const bodyEl = document.getElementById('annivLetterTypedBody');
    const signEl = document.getElementById('annivS4Sign');
    const skipBtn = document.getElementById('annivSkipTypeBtn');
    if (bodyEl) {
        bodyEl.textContent = annivLetterFullText || '';
        bodyEl.classList.remove('typing');
    }
    if (signEl) signEl.style.opacity = '1';
    if (skipBtn) skipBtn.style.display = 'none';
};

function setupAnnivHoldButton() {
    const btn = document.getElementById('annivHoldBtn');
    const ring = document.getElementById('annivHoldRingFill');
    if (!btn || !ring) return;

    const CIRCUMFERENCE = 339.292;
    const HOLD_DURATION_MS = 1750;
    ring.style.strokeDashoffset = String(CIRCUMFERENCE);
    btn.classList.remove('holding');

    const startHold = (e) => {
        if (annivHoldDone) return;
        if (e && e.cancelable) e.preventDefault();
        annivHoldStart = performance.now();
        btn.classList.add('holding');
        if (navigator.vibrate) navigator.vibrate(18);

        const step = (now) => {
            const pct = Math.min(1, (now - annivHoldStart) / HOLD_DURATION_MS);
            ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - pct));
            if (pct >= 1) {
                annivHoldDone = true;
                btn.classList.remove('holding');
                if (navigator.vibrate) navigator.vibrate([35, 50, 60]);
                const rect = btn.getBoundingClientRect();
                launchAnnivGoldBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 34);
                setTimeout(() => {
                    if (annivActiveStages.length > 1) {
                        goToAnnivStageIndex(1);
                    }
                }, 420);
                return;
            }
            annivHoldFrame = requestAnimationFrame(step);
        };
        cancelAnimationFrame(annivHoldFrame);
        annivHoldFrame = requestAnimationFrame(step);
    };

    const cancelHold = () => {
        if (annivHoldDone) return;
        cancelAnimationFrame(annivHoldFrame);
        btn.classList.remove('holding');
        ring.style.strokeDashoffset = String(CIRCUMFERENCE);
    };

    btn.onmousedown = startHold;
    btn.onmouseup = cancelHold;
    btn.onmouseleave = cancelHold;
    btn.ontouchstart = startHold;
    btn.ontouchend = cancelHold;
    btn.ontouchcancel = cancelHold;
}

function goToAnnivStageIndex(idx) {
    if (idx < 0 || idx >= annivActiveStages.length) return;
    clearInterval(annivLetterTimer);
    const vid = document.getElementById('annivCinemaVideo');
    if (vid && annivActiveStages[idx] !== 'cinema') vid.pause();

    annivCurrentStageIdx = idx;
    const stageKey = annivActiveStages[idx];

    document.querySelectorAll('#anniversaryJourneyOverlay .anniv-stage').forEach(s => s.classList.remove('active'));
    document.getElementById(`annivStage-${stageKey}`)?.classList.add('active');

    // Progress bars
    const progWrap = document.getElementById('annivProgressBars');
    if (progWrap) {
        progWrap.innerHTML = annivActiveStages.map((_, i) =>
            `<span class="anniv-prog-seg ${i < idx ? 'done' : (i === idx ? 'active' : '')}"></span>`
        ).join('');
    }
    const indEl = document.getElementById('annivStepIndicator');
    if (indEl) indEl.textContent = `${idx + 1} از ${annivActiveStages.length}`;

    // Bottom navigation
    const navEl = document.getElementById('annivJourneyNav');
    const prevBtn = document.getElementById('annivPrevBtn');
    const nextBtn = document.getElementById('annivNextBtn');
    const nextTxt = document.getElementById('annivNextBtnText');
    if (navEl) {
        navEl.style.display = (stageKey === 'unlock') ? 'none' : 'flex';
    }
    if (prevBtn) {
        prevBtn.style.visibility = (idx <= 1) ? 'hidden' : 'visible';
    }
    if (nextBtn && nextTxt) {
        const isLast = (idx === annivActiveStages.length - 1);
        nextBtn.style.display = (isLast && stageKey === 'wish') ? 'none' : 'inline-flex';
        nextTxt.textContent = isLast ? 'پایان و بازگشت ✨' : 'مرحله بعدی';
    }

    if (stageKey === 'letter') {
        startAnnivLetterTyping();
    } else if (stageKey === 'wrapped') {
        refreshAdminLiveStats().then(() => renderAnnivWrappedStats(appSettings.anniversary)).catch(() => {});
    }

    // ثبت پیشرفت مرحله در ردیاب زنده مهدی
    const stageNum = idx + 1;
    if (stageNum > (appSettings.anniversaryTracker.maxStage || 0)) {
        updateAnniversaryTrackerPatch({ maxStage: stageNum });
    }
}

window.annivNextStage = function() {
    if (annivCurrentStageIdx < annivActiveStages.length - 1) {
        goToAnnivStageIndex(annivCurrentStageIdx + 1);
    } else {
        closeAnniversaryJourney();
    }
};

window.annivPrevStage = function() {
    if (annivCurrentStageIdx > 1) {
        goToAnnivStageIndex(annivCurrentStageIdx - 1);
    }
};

window.submitAnniversaryWish = async function() {
    const ta = document.getElementById('annivWishTextarea');
    const btn = document.getElementById('annivWishSubmitBtn');
    const text = ta ? ta.value.trim() : '';
    if (!text) return;

    if (btn) btn.disabled = true;
    try {
        if (!annivIsPreviewMode) {
            await updateAnniversaryTrackerPatch({
                wishText: text,
                wishAt: new Date().toISOString(),
                maxStage: annivActiveStages.length
            });

            if (appSettings.anniversary.stage6.saveToMemories) {
                const newId = generateDocId('mem');
                const newRow = {
                    id: newId,
                    title: `یادگاری سالگرد آشنایی (${appSettings.anniversary.metDateLabel || '۷ دی'}) ✨`,
                    text: text,
                    author: currentUser,
                    date_string: getFullPersianDate(new Date()),
                    edited: false,
                    created_at: new Date().toISOString()
                };
                const { error } = await sb.from('memories').insert(newRow);
                if (!error) {
                    cachedMemories.set(newId, mapMemoryRow(newRow));
                    renderMemoriesList();
                }
            }
        }

        const formBox = document.getElementById('annivWishFormBox');
        const savedBox = document.getElementById('annivWishSavedBox');
        const quoteEl = document.getElementById('annivWishSavedQuote');
        if (quoteEl) quoteEl.textContent = text;
        if (formBox) formBox.style.display = 'none';
        if (savedBox) savedBox.style.display = 'flex';
        launchAnnivGoldBurst(null, null, 36);
        if (navigator.vibrate) navigator.vibrate([30, 50, 40]);
    } catch (err) {
        console.error(err);
        alert('خطا در ثبت یادگاری.');
    } finally {
        if (btn) btn.disabled = false;
    }
};

// ==================== کنترلر کامل تب ۵ دنیای مدیریت مهدی (سالگرد آشنایی) ====================
function syncAdminAnniversaryControls(forceDraftReset = false) {
    const anniv = appSettings.anniversary;
    const tracker = appSettings.anniversaryTracker;

    // ۱. وضعیت ۳ حالته
    const modeLabels = { off: 'خاموش', countdown: 'شمارش معکوس', live: 'باز و فعال ✨' };
    const badge = document.getElementById('adminAnnivModeBadge');
    if (badge) badge.textContent = modeLabels[anniv.mode] || 'خاموش';
    document.querySelectorAll('#adminAnnivModeSegment .admin-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === anniv.mode);
    });

    // ۲. ردیاب زنده پارمیس
    const openedEl = document.getElementById('adminTrackerOpened');
    if (openedEl) {
        if (tracker.openedAt) {
            const d = new Date(tracker.openedAt);
            const tStr = isNaN(d.getTime()) ? 'باز کرده' : `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')} • ${getFullPersianDate(d)}`;
            openedEl.textContent = tStr;
        } else {
            openedEl.textContent = 'هنوز باز نکرده';
        }
    }
    const stageEl = document.getElementById('adminTrackerStage');
    if (stageEl) stageEl.textContent = `${tracker.maxStage || 0} از ۶`;
    const vidTrEl = document.getElementById('adminTrackerVideo');
    if (vidTrEl) vidTrEl.textContent = tracker.watchedVideo ? 'تماشا کرده 🎬' : 'هنوز ندیده';
    const cardsTrEl = document.getElementById('adminTrackerCards');
    if (cardsTrEl) cardsTrEl.textContent = `${tracker.flippedCount || 0} کارت`;
    const wishTrEl = document.getElementById('adminTrackerWishText');
    if (wishTrEl) wishTrEl.textContent = tracker.wishText || 'هنوز یادگاری ثبت نشده...';

    // ۳. پر کردن فیلدها (بدون مزاحمت هنگام تایپ فعال کاربر)
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = val ?? '';
    };
    const setChk = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(val);
    };

    setVal('adminAnnivMetDateInp', toDatetimeLocalValue(anniv.metDateIso));
    setVal('adminAnnivMetLabelInp', anniv.metDateLabel);
    setVal('adminAnnivUnlockAtInp', toDatetimeLocalValue(anniv.unlockAtIso));
    setVal('adminAnnivTeaserBadgeInp', anniv.teaserBadge);
    setVal('adminAnnivCdTitleInp', anniv.countdownTitle);
    setVal('adminAnnivCdSubInp', anniv.countdownSubtitle);
    setVal('adminAnnivLiveTitleInp', anniv.liveTitle);
    setVal('adminAnnivLiveSubInp', anniv.liveSubtitle);
    setVal('adminAnnivCtaTextInp', anniv.ctaText);

    setVal('adminAnnivS1EyebrowInp', anniv.stage1.eyebrow);
    setVal('adminAnnivS1TitleInp', anniv.stage1.title);
    setVal('adminAnnivS1SubInp', anniv.stage1.subtitle);
    setVal('adminAnnivS1HoldTextInp', anniv.stage1.holdText);

    setChk('adminAnnivS2Enabled', anniv.stage2.enabled);
    setVal('adminAnnivS2TitleInp', anniv.stage2.title);
    setVal('adminAnnivS2SubInp', anniv.stage2.subtitle);
    setVal('adminAnnivS2FooterInp', anniv.stage2.footerNote);

    setChk('adminAnnivS3Enabled', anniv.stage3.enabled);
    setVal('adminAnnivS3TitleInp', anniv.stage3.title);
    setVal('adminAnnivS3SubInp', anniv.stage3.subtitle);
    if (forceDraftReset || adminDraftFlipCards.length === 0) {
        adminDraftFlipCards = (anniv.stage3.cards || []).map(c => ({ ...c }));
        renderAdminFlipCardsEditor();
    }

    setChk('adminAnnivS4Enabled', anniv.stage4.enabled);
    setVal('adminAnnivS4TitleInp', anniv.stage4.title);
    setVal('adminAnnivS4BodyInp', anniv.stage4.body);
    setVal('adminAnnivS4SignInp', anniv.stage4.signature);
    setVal('adminAnnivS4SkipBtnInp', anniv.stage4.skipBtnText);

    setChk('adminAnnivS5Enabled', anniv.stage5.enabled);
    setVal('adminAnnivS5TitleInp', anniv.stage5.title);
    setVal('adminAnnivS5SubInp', anniv.stage5.subtitle);
    setVal('adminAnnivVideoUrlInp', anniv.stage5.videoUrl);
    setChk('adminAnnivAllowDlToggle', anniv.stage5.allowDownload);
    updateAdminAnnivVideoPreview(anniv.stage5.videoUrl);

    setChk('adminAnnivS6Enabled', anniv.stage6.enabled);
    setVal('adminAnnivS6TitleInp', anniv.stage6.title);
    setVal('adminAnnivS6SubInp', anniv.stage6.subtitle);
    setVal('adminAnnivS6PlaceholderInp', anniv.stage6.placeholder);
    setVal('adminAnnivS6BtnInp', anniv.stage6.submitBtnText);
    setVal('adminAnnivS6ThanksTitleInp', anniv.stage6.thankYouTitle);
    setVal('adminAnnivS6ClosingInp', anniv.stage6.closingNote);
    setChk('adminAnnivSaveToMemoriesToggle', anniv.stage6.saveToMemories);
}

function renderAdminFlipCardsEditor() {
    const listEl = document.getElementById('adminAnnivCardsEditorList');
    if (!listEl) return;
    if (adminDraftFlipCards.length === 0) {
        listEl.innerHTML = `<div style="font-size: 12px; color: #9e9482; text-align: center; padding: 8px;">کارتی وجود نداره — روی «افزودن کارت جدید» بزن.</div>`;
        return;
    }
    listEl.innerHTML = adminDraftFlipCards.map((c, idx) => `
        <div class="admin-flip-editor-item">
            <div class="admin-flip-editor-top">
                <input type="text" class="admin-input admin-flip-icon-inp" value="${escapeHtml(c.icon || '✨')}" oninput="adminUpdateFlipCardField(${idx}, 'icon', this.value)" title="ایموجی کارت">
                <input type="text" class="admin-input" value="${escapeHtml(c.front || '')}" placeholder="تیتر روی کارت..." oninput="adminUpdateFlipCardField(${idx}, 'front', this.value)">
                <button type="button" class="admin-mini-reset-btn danger" onclick="adminDeleteAnnivFlipCard(${idx})" title="حذف کارت">
                    <i class="fa-regular fa-trash-can"></i>
                </button>
            </div>
            <textarea class="admin-textarea" rows="2" placeholder="متن پشت کارت وقتی پارمیس روش زد..." oninput="adminUpdateFlipCardField(${idx}, 'back', this.value)">${escapeHtml(c.back || '')}</textarea>
        </div>
    `).join('');
}

window.adminUpdateFlipCardField = function(idx, field, val) {
    if (!adminDraftFlipCards[idx]) return;
    adminDraftFlipCards[idx][field] = val;
};

window.adminAddAnnivFlipCard = function() {
    adminDraftFlipCards.push({
        id: 'fc_' + Date.now(),
        icon: '✨',
        front: 'تیتر کارت جدید',
        back: ''
    });
    renderAdminFlipCardsEditor();
};

window.adminDeleteAnnivFlipCard = function(idx) {
    adminDraftFlipCards.splice(idx, 1);
    renderAdminFlipCardsEditor();
};

function updateAdminAnnivVideoPreview(url) {
    const wrap = document.getElementById('adminAnnivVideoPreviewWrap');
    const vid = document.getElementById('adminAnnivVideoPreview');
    if (!wrap || !vid) return;
    const clean = (url || '').trim();
    if (clean) {
        if (vid.src !== clean) vid.src = clean;
        wrap.style.display = 'flex';
    } else {
        vid.removeAttribute('src');
        wrap.style.display = 'none';
    }
}

function collectAdminAnniversaryForm(modeOverride = null) {
    const cur = appSettings.anniversary;
    const gVal = (id, fb) => {
        const el = document.getElementById(id);
        return el ? el.value : fb;
    };
    const gChk = (id, fb) => {
        const el = document.getElementById(id);
        return el ? Boolean(el.checked) : fb;
    };

    return {
        mode: modeOverride || cur.mode,
        metDateIso: fromDatetimeLocalValue(gVal('adminAnnivMetDateInp', ''), cur.metDateIso),
        metDateLabel: gVal('adminAnnivMetLabelInp', cur.metDateLabel).trim() || cur.metDateLabel,
        unlockAtIso: fromDatetimeLocalValue(gVal('adminAnnivUnlockAtInp', ''), cur.unlockAtIso),
        teaserBadge: gVal('adminAnnivTeaserBadgeInp', cur.teaserBadge),
        countdownTitle: gVal('adminAnnivCdTitleInp', cur.countdownTitle),
        countdownSubtitle: gVal('adminAnnivCdSubInp', cur.countdownSubtitle),
        liveTitle: gVal('adminAnnivLiveTitleInp', cur.liveTitle),
        liveSubtitle: gVal('adminAnnivLiveSubInp', cur.liveSubtitle),
        ctaText: gVal('adminAnnivCtaTextInp', cur.ctaText),
        stage1: {
            eyebrow: gVal('adminAnnivS1EyebrowInp', cur.stage1.eyebrow),
            title: gVal('adminAnnivS1TitleInp', cur.stage1.title),
            subtitle: gVal('adminAnnivS1SubInp', cur.stage1.subtitle),
            holdText: gVal('adminAnnivS1HoldTextInp', cur.stage1.holdText)
        },
        stage2: {
            enabled: gChk('adminAnnivS2Enabled', cur.stage2.enabled),
            title: gVal('adminAnnivS2TitleInp', cur.stage2.title),
            subtitle: gVal('adminAnnivS2SubInp', cur.stage2.subtitle),
            footerNote: gVal('adminAnnivS2FooterInp', cur.stage2.footerNote)
        },
        stage3: {
            enabled: gChk('adminAnnivS3Enabled', cur.stage3.enabled),
            title: gVal('adminAnnivS3TitleInp', cur.stage3.title),
            subtitle: gVal('adminAnnivS3SubInp', cur.stage3.subtitle),
            cards: adminDraftFlipCards.map((c, i) => ({
                id: c.id || ('fc_' + (i + 1)),
                icon: (c.icon || '✨').trim() || '✨',
                front: (c.front || '').trim(),
                back: (c.back || '').trim()
            }))
        },
        stage4: {
            enabled: gChk('adminAnnivS4Enabled', cur.stage4.enabled),
            title: gVal('adminAnnivS4TitleInp', cur.stage4.title),
            body: gVal('adminAnnivS4BodyInp', cur.stage4.body),
            signature: gVal('adminAnnivS4SignInp', cur.stage4.signature),
            skipBtnText: gVal('adminAnnivS4SkipBtnInp', cur.stage4.skipBtnText)
        },
        stage5: {
            enabled: gChk('adminAnnivS5Enabled', cur.stage5.enabled),
            title: gVal('adminAnnivS5TitleInp', cur.stage5.title),
            subtitle: gVal('adminAnnivS5SubInp', cur.stage5.subtitle),
            videoUrl: gVal('adminAnnivVideoUrlInp', cur.stage5.videoUrl).trim(),
            allowDownload: gChk('adminAnnivAllowDlToggle', cur.stage5.allowDownload)
        },
        stage6: {
            enabled: gChk('adminAnnivS6Enabled', cur.stage6.enabled),
            title: gVal('adminAnnivS6TitleInp', cur.stage6.title),
            subtitle: gVal('adminAnnivS6SubInp', cur.stage6.subtitle),
            placeholder: gVal('adminAnnivS6PlaceholderInp', cur.stage6.placeholder),
            submitBtnText: gVal('adminAnnivS6BtnInp', cur.stage6.submitBtnText),
            thankYouTitle: gVal('adminAnnivS6ThanksTitleInp', cur.stage6.thankYouTitle),
            closingNote: gVal('adminAnnivS6ClosingInp', cur.stage6.closingNote),
            saveToMemories: gChk('adminAnnivSaveToMemoriesToggle', cur.stage6.saveToMemories)
        }
    };
}

window.adminSetAnnivMode = async function(mode) {
    if (currentUser !== 'مهدی') return;
    const labels = { off: 'بخش سالگرد خاموش شد', countdown: 'حالت شمارش معکوس فعال شد ⏳', live: 'سورپرایز سالگرد باز و فعال شد! 🎉' };
    const nextAnniv = collectAdminAnniversaryForm(mode);
    await saveAppSettingsPatch({ anniversary: nextAnniv }, labels[mode] || 'وضعیت ذخیره شد');
    syncAdminAnniversaryControls(false);
};

window.adminSaveAllAnniversaryConfig = async function() {
    if (currentUser !== 'مهدی') return;
    const nextAnniv = collectAdminAnniversaryForm();
    await saveAppSettingsPatch({ anniversary: nextAnniv }, 'تمام تنظیمات سالگرد ذخیره و زنده اعمال شد ✨');
    syncAdminAnniversaryControls(true);
};

window.adminPreviewAnniversary = function() {
    if (currentUser !== 'مهدی') return;
    // اعمال لحظه‌ای فرم فعلی روی پیش‌نمایش بدون دست زدن به دیتابیس یا ردیاب پارمیس
    appSettings.anniversary = mergeDefaultAnniversary(collectAdminAnniversaryForm());
    openAnniversaryJourney(true);
};

window.adminClearAnnivVideo = async function() {
    if (currentUser !== 'مهدی') return;
    const inp = document.getElementById('adminAnnivVideoUrlInp');
    if (inp) inp.value = '';
    updateAdminAnnivVideoPreview('');
    const nextAnniv = collectAdminAnniversaryForm();
    nextAnniv.stage5.videoUrl = '';
    await saveAppSettingsPatch({ anniversary: nextAnniv }, 'ویدیو از بخش سالگرد حذف شد');
};

window.adminResetAnnivTracker = async function() {
    if (currentUser !== 'مهدی') return;
    if (!confirm('آمار دیدن و یادگاری ثبت‌شده در ردیاب سالگرد ریست بشه؟')) return;
    await saveAppSettingsPatch({
        anniversaryTracker: {
            openedAt: null,
            maxStage: 0,
            watchedVideo: false,
            flippedCount: 0,
            wishText: '',
            wishAt: null
        }
    }, 'ردیاب سالگرد ریست شد 🔄');
    syncAdminAnniversaryControls(false);
};

window.adminPublishAnnivVideoToInsta = async function() {
    if (currentUser !== 'مهدی') return;
    const videoUrl = (document.getElementById('adminAnnivVideoUrlInp')?.value || appSettings.anniversary.stage5.videoUrl || '').trim();
    if (!videoUrl) {
        showAdminToast('اول ویدیوی سالگرد رو آپلود کن!');
        return;
    }
    const caption = document.getElementById('adminAnnivInstaCaptionInp')?.value.trim() || `ویدیوی سالگرد آشناییمون (${appSettings.anniversary.metDateLabel || '۷ دی'}) ✨`;
    const shouldTurnOff = Boolean(document.getElementById('adminAnnivTurnOffAfterInsta')?.checked);
    const btn = document.getElementById('adminMoveVideoToInstaBtn');
    if (btn) btn.disabled = true;

    try {
        await getDb();
        const newId = generateDocId('post');
        const newRow = {
            id: newId,
            image_url: videoUrl,
            media_items: [{ type: 'video', url: videoUrl }],
            caption: caption,
            author: currentUser,
            date_string: getFullPersianDate(new Date()),
            likes: [],
            comments: [],
            created_at: new Date().toISOString()
        };
        const { error } = await sb.from('insta_posts').insert(newRow);
        if (error) throw error;

        cachedInstaPosts.set(newId, mapInstaRow(newRow));
        notifiedInstaIds.add(newId);
        renderInstaFeedList();

        if (shouldTurnOff) {
            const nextAnniv = collectAdminAnniversaryForm('off');
            await saveAppSettingsPatch({ anniversary: nextAnniv }, 'ویدیو رفت تو مینی‌اینستاگرام و بخش سالگرد خاموش شد 🎉');
        } else {
            showAdminToast('ویدیو با موفقیت تو مینی‌اینستاگرام منتشر شد 📸✨');
        }
    } catch (err) {
        console.error(err);
        showAdminToast('خطا در انتشار ویدیو در مینی‌اینستاگرام');
    } finally {
        if (btn) btn.disabled = false;
    }
};

// اتصال ورودی آپلود مستقیم ویدیوی سالگرد به Cloudinary
const adminAnnivVidInp = document.getElementById('adminAnnivVideoFileInp');
if (adminAnnivVidInp) {
    adminAnnivVidInp.addEventListener('change', async function(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        const btn = document.getElementById('adminAnnivVideoUploadBtn');
        const statusEl = document.getElementById('adminAnnivVideoUploadStatus');
        if (btn) btn.disabled = true;
        if (statusEl) statusEl.style.display = 'flex';
        try {
            const uploadedUrl = await uploadMediaToCloudinary(file, 'video');
            if (!uploadedUrl) throw new Error('UPLOAD_FAILED');
            const urlInp = document.getElementById('adminAnnivVideoUrlInp');
            if (urlInp) urlInp.value = uploadedUrl;
            updateAdminAnnivVideoPreview(uploadedUrl);
            const nextAnniv = collectAdminAnniversaryForm();
            nextAnniv.stage5.videoUrl = uploadedUrl;
            await saveAppSettingsPatch({ anniversary: nextAnniv }, 'ویدیوی سالگرد آپلود و ذخیره شد 🎬✨');
        } catch (err) {
            console.error(err);
            showAdminToast('خطا در آپلود ویدیو به کلودینری!');
        } finally {
            e.target.value = '';
            if (btn) btn.disabled = false;
            if (statusEl) statusEl.style.display = 'none';
        }
    });
}

const adminAnnivUrlInpEl = document.getElementById('adminAnnivVideoUrlInp');
if (adminAnnivUrlInpEl) {
    adminAnnivUrlInpEl.addEventListener('change', () => updateAdminAnnivVideoPreview(adminAnnivUrlInpEl.value));
}


function initApp() {
    if (appInitialized) return;
    appInitialized = true;
    applyAppSettings(appSettings, { isInitial: true });
    updateSoundIcon();
    updateNotificationStatusUI();
    startRelationshipTimer();
    syncViewport();

    // نمایش ورودی دنیای مدیریت مهدی فقط و فقط برای کاربر مهدی
    if (currentUser === 'مهدی') {
        ['mahdiAdminMenuItem', 'mahdiAdminMenuDivider', 'mahdiChatAdminMenuItem', 'mahdiChatAdminMenuDivider'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = '';
        });
    }

    if ('Notification' in window && Notification.permission === 'granted') {
        window.enablePushNotifications(true);
    }

    const partnerName = (currentUser === "مهدی") ? "پارمیس" : "مهدی";

    document.getElementById('homeGreetingName').textContent = `سلام، ${currentUser}`;
    document.getElementById('homeChatCardTitle').textContent = `چت با ${partnerName}`;
    document.getElementById('userNameDisplay').textContent = partnerName;

    document.getElementById('headerPartnerAvatar').style.backgroundImage = partnerProfileData.pic;
    document.getElementById('homeCardPartnerAvatar').style.backgroundImage = partnerProfileData.pic;
    document.getElementById('homeMyAvatar').style.backgroundImage = myProfileData.pic;

    const chatMessages = document.getElementById('chatMessages');
    const scrollBottomBtn = document.getElementById('scrollBottomBtn');

    chatMessages.addEventListener('scroll', () => {
        const distFromBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight;
        if (distFromBottom > 180) {
            scrollBottomBtn.classList.add('visible');
        } else {
            scrollBottomBtn.classList.remove('visible');
        }
    }, { passive: true });

    const sendBtn = document.getElementById('sendBtn');
    const input = document.getElementById('messageInput');

    input.addEventListener('focus', () => {
        syncViewport();
        setTimeout(syncViewport, 60);
        setTimeout(syncViewport, 180);
        setTimeout(syncViewport, 350);
    });
    input.addEventListener('blur', () => {
        setTimeout(syncViewport, 60);
        setTimeout(syncViewport, 200);
    });

    let typingTimer;
    input.addEventListener('input', () => {
        setTypingStatus(true);
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => setTypingStatus(false), 1500);
    });

    async function sendMessage() {
        const text = input.value.trim();
        if (text === "") return;

        input.value = '';
        setTypingStatus(false);
        document.getElementById('emojiPanel').classList.remove('active');

        // اگر در حالت ویرایش پیام هستیم
        if (editingMessage) {
            const targetId = editingMessage.id;
            const oldText = editingMessage.text;
            cancelReplyOrEdit();
            if (text !== oldText) {
                const existing = cachedMessages.get(targetId);
                if (existing) {
                    existing.text = text;
                    existing.edited = true;
                    renderChatMessages();
                }
                try {
                    const { error } = await sb
                        .from('messages')
                        .update({ text: text, edited: true })
                        .eq('id', targetId);
                    if (error) throw error;
                } catch (err) {
                    console.error(err);
                }
            }
            return;
        }

        const newId = generateDocId('msg');
        const replyPayload = replyingTo ? { ...replyingTo } : null;
        if (replyingTo) {
            cancelReplyOrEdit();
        }

        const newRow = {
            id: newId,
            text: text,
            sender: currentUser,
            seen: false,
            liked: false,
            edited: false,
            reply_to: replyPayload,
            msg_type: 'text',
            media_url: null,
            created_at: new Date().toISOString()
        };

        // نمایش آنی روی صفحه خودِ فرستنده
        const mappedMsg = mapMessageRow(newRow);
        cachedMessages.set(newId, mappedMsg);
        notifiedMessageIds.add(newId);
        if (detectMagicKey(text)) {
            triggerMagicVisualParticles();
        }
        renderChatMessages(newId);
        scrollToBottom(true);

        try {
            const { error } = await sb.from('messages').insert(newRow);
            if (error) throw error;
        } catch (error) {
            console.error(error);
        }
    }

    sendBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        sendMessage();
    }, { passive: false });
    sendBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
    });
    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendMessage(); });

    const searchInput = document.getElementById('chatSearchInput');
    searchInput.addEventListener('input', () => window.performChatSearch());
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            navigateSearch(-1);
        } else if (e.key === 'Escape') {
            closeSearchBar();
        }
    });

    const newCatInp = document.getElementById('newCategoryTitleInp');
    if (newCatInp) {
        newCatInp.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') window.addTodoCategory();
        });
    }

    const studyTaskTitleInp = document.getElementById('studyTaskTitleInp');
    const studyTaskTimeInp = document.getElementById('studyTaskTimeInp');
    if (studyTaskTitleInp) {
        studyTaskTitleInp.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') window.addStudyTask();
        });
    }
    if (studyTaskTimeInp) {
        studyTaskTimeInp.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') window.addStudyTask();
        });
    }
    const examTopicInp = document.getElementById('examTopicInp');
    if (examTopicInp) {
        examTopicInp.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') window.addExamItem();
        });
    }

    // بارگذاری اولیه تمام جداول + اتصال زنده Realtime از طریق ماژول مستقل db.js
    ensureSupabaseReady().then((client) => {
        sb = client;
        setOnlineStatus(true);
        refreshAllDataSilently();
        setupSupabaseRealtime(partnerName);
        startFallbackSyncIfNeeded();
    }).catch((err) => {
        console.error('Failed to boot Supabase in app.js:', err);
    });

    // باز کردن بخش هدف در صورت ورود از طریق نوتیفیکیشن
    const urlParams = new URLSearchParams(window.location.search);
    const targetViewParam = urlParams.get('view');
    if (targetViewParam === 'chat') window.openChatView();
    else if (targetViewParam === 'insta') window.openInstaSheet();
}

// ==================== راه‌اندازی اولیه برنامه پس از بارگذاری کامل تمام توابع ====================
if (!currentUser) {
    loginScreen.style.display = 'flex';
    appContainer.style.display = 'none';
} else {
    loginScreen.style.display = 'none';
    appContainer.style.display = 'flex';
    initApp();
}
