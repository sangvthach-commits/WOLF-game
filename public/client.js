const socket = io();

// Định danh ổn định: lưu trên máy để rớt mạng/khóa màn hình vẫn vào lại đúng chỗ.
let myId = localStorage.getItem('wolf_player_id');
if (!myId) {
    myId = (typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : 'p_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('wolf_player_id', myId);
}
// Tên chỉ tồn tại trong phiên hiện tại: mở lại trang là phải tự nhập tên.
let myName = '';
let hasJoined = false;
let mySocketId = null;
const AVATARS = ['A','K','M','H','T','L','D','N','V','S'];
const AVATAR_LEGACY = {'Sói':'S','Dân':'N','':'D','':'H','':'M','':'L','':'K','':'T','':'V','':'A'};
function normalizeAvatar(v){ return AVATARS.includes(v) ? v : (AVATAR_LEGACY[v] || AVATARS[0]); }
let myAvatar = localStorage.getItem('wolf_avatar');
myAvatar = normalizeAvatar(myAvatar); localStorage.setItem('wolf_avatar', myAvatar);
const $ = id => document.getElementById(id);

function showNotification(msg) {
  Toastify({
    text: msg,
    duration: 2800,
    close: true,
    gravity: "top",
    position: "right",
    stopOnFocus: true,
    style: {
      background: "linear-gradient(180deg, #2a2320, #171413)",
      color: "#EAE0CC",
      border: "1px solid rgba(201,162,74,0.35)",
      boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
      borderRadius: "12px",
      fontFamily: "Be Vietnam Pro, sans-serif",
      fontSize: "13px"
    },
  }).showToast();
}

function renderAvatarPicker() {
    const grid = $('avatarGrid');
    if (!grid) return;
    grid.innerHTML = '';
    AVATARS.forEach(a => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'avatar-choice' + (a === myAvatar ? ' selected' : '');
        b.setAttribute('aria-label', 'Chọn dấu ấn ' + a);
        b.setAttribute('aria-pressed', a === myAvatar ? 'true' : 'false');
        const inner = document.createElement('span');
        inner.className = 'av-inner';
        inner.textContent = a;
        b.appendChild(inner);
        b.onclick = () => {
            myAvatar = a;
            localStorage.setItem('wolf_avatar', a);
            renderAvatarPicker();
        };
        grid.appendChild(b);
    });
}
renderAvatarPicker();

const roleDetails = {
    'Ma Sói': {
        icon: 'S', cardClass: 'role-card-werewolf', titleClass: 'is-wolf',
        badgeColor: 'badge-wolf', badgeText: 'Phe Sói',
        team: 'Bạn thuộc phe Ma Sói',
        desc: 'Mỗi đêm, cả bầy cùng chọn một người để cắn. Nếu số Sói bằng số dân, phe Sói thắng.',
        tip: 'Mẹo: Ban ngày hãy tỏ ra bình thường, phối hợp với đồng bọn và đừng để bị nghi ngờ.'
    },
    'Tiên tri': {
        icon: 'T', cardClass: 'role-card-special', titleClass: 'is-special',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Mỗi đêm, bạn được soi một người để biết họ là Sói hay không phải Sói.',
        tip: 'Mẹo: Ghi nhớ kết quả soi và chia sẻ thông tin đúng lúc để dân tin bạn.'
    },
    'Bảo vệ': {
        icon: 'B', cardClass: 'role-card-special', titleClass: 'is-special',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Mỗi đêm, bạn chọn một người để bảo vệ khỏi bị Sói cắn. Không được bảo vệ cùng một người hai đêm liên tiếp.',
        tip: 'Mẹo: Đoán mục tiêu của Sói. Bạn có thể tự bảo vệ mình khi cần.'
    },
    'Phù thủy': {
        icon: 'P', cardClass: 'role-card-special', titleClass: 'is-special',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn có 1 bình cứu và 1 bình độc, mỗi bình dùng một lần trong cả ván.',
        tip: 'Mẹo: Đừng vội dùng thuốc sớm. Bình cứu đúng lúc có thể lật cả ván.'
    },
    'Thợ săn': {
        icon: 'X', cardClass: 'role-card-special', titleClass: 'is-special',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn có 4 viên đạn. Mỗi đêm có thể bắn một người (hoặc bỏ qua). Bắn trúng Sói được bắn tiếp.',
        tip: 'Mẹo: Đừng bắn bừa. Chỉ ra tay khi có đủ cơ sở để không hại dân.'
    },
    'Dân thường': {
        icon: 'D', cardClass: 'role-card-villager', titleClass: '',
        badgeColor: 'badge-villager', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn không có năng lực đêm, nhưng phiếu bầu và lập luận ban ngày của bạn rất quan trọng.',
        tip: 'Mẹo: Quan sát ai im lặng, ai nói mâu thuẫn, và phối hợp với dân để tìm Sói.'
    }
};

let myRole = null;
let gamePhase = 'lobby';
let prevPhase = 'lobby';
let isHost = false;
let amDead = false;
let isGMPlayer = false;
let gmRoster = [];
let gameSettingsState = { mode: 'auto', gmId: null, gmName: null };
let aliveCache = [];
let lastPlayerList = [];
let wolfIds = new Set();
let nightVictimName = null;
let witchActed = false;
let hunterBullets = 0;
let hunterCanShoot = false;
let nightStepRole = null;
let chatHistory = [];
let chatChannel = 'day';
let gameSettings = { hideDeadRoles: true, roles: { villager: true, seer: true, guard: true, witch: true, hunter: true } };
let seerNotes = [];
let myPotions = { save: true, kill: true };
let lastProtectedName = null;
let soundOn = (localStorage.getItem('ww_sound') ?? localStorage.getItem('wolf_sound')) !== '0'; // legacy alias
let audioCtx = null;
let soundEnabled = (localStorage.getItem('ww_sound') ?? localStorage.getItem('wolf_sound')) !== '0';
function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => {
        s.classList.remove('active');
        s.style.display = 'none';
    });
    const el = $(screenId);
    if (!el) return;
    el.classList.add('active');
    el.style.display = 'block';
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    soundOn = soundEnabled;
    localStorage.setItem('ww_sound', soundEnabled ? '1' : '0');
    localStorage.setItem('wolf_sound', soundEnabled ? '1' : '0');
    updateSoundButtons();
    if (soundEnabled) beep('tap');
    showNotification(soundEnabled ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
}
function updateSoundButtons() {
    const label = soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt';
    const b = $('soundBtn');
    if (b) b.textContent = label;
    const b2 = $('btnSoundFooter');
    if (b2) b2.textContent = label;
}
function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) {} }
function setConnStatus(state) {
    const dot = $('connDot'); if (!dot) return;
    if (state === 'ok') { dot.className = 'inline-block w-2 h-2 rounded-full bg-green-500 ml-1'; dot.title = 'Đã kết nối'; }
    else if (state === 'reconnecting') { dot.className = 'inline-block w-2 h-2 rounded-full bg-yellow-400 ml-1 animate-pulse'; dot.title = 'Đang kết nối lại...'; }
    else { dot.className = 'inline-block w-2 h-2 rounded-full bg-red-500 ml-1'; dot.title = 'Mất kết nối'; }
}

let eventLog = [];
function addEventLog(text) {
    const t = new Date();
    const hh = String(t.getHours()).padStart(2,'0');
    const mm = String(t.getMinutes()).padStart(2,'0');
    eventLog.push({ t: hh + ':' + mm, text });
    if (eventLog.length > 30) eventLog.shift();
    renderEventLog();
}
function renderEventLog() {
    const box = $('eventLog'); if (!box) return;
    box.innerHTML = '';
    eventLog.slice().reverse().forEach(item => {
        const row = document.createElement('div');
        row.className = 'event-log-item';
        const t = document.createElement('span');
        t.className = 't';
        t.textContent = item.t;
        row.appendChild(t);
        row.appendChild(document.createTextNode(' ' + String(item.text)));
        box.appendChild(row);
    });
}
function rolePreviewFor(count) {
    const n = Math.max(0, Math.min(15, count));
    const wolfCount = n <= 6 ? 1 : n <= 10 ? 2 : n <= 12 ? 3 : 4;
    const roles = [['Sói', wolfCount]];
    if (n >= 4) roles.push(['Tiên tri', 1]);
    if (n >= 5) roles.push(['Bảo vệ', 1]);
    if (n >= 9) roles.push(['Phù thủy', 1]);
    if (n >= 11) roles.push(['Thợ săn', 1]);
    const special = roles.reduce((a, [,c]) => a + c, 0);
    roles.push(['Dân', Math.max(0, n - special)]);
    return roles;
}
function renderRolePreview(count) {
    const box = $('rolePreview'); if (!box) return;
    box.innerHTML = '';
    rolePreviewFor(count).forEach(([name, num]) => {
        const chip = document.createElement('span');
        chip.innerHTML = name + ' <strong>' + num + '</strong>';
        box.appendChild(chip);
    });
}
function setActionHint(text) {
    const el = $('actionHint'); if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
}

function openQR() {
    const url = location.href.split('#')[0];
    $('qrUrl').textContent = url;
    const box = $('qrCode');
    box.innerHTML = '';
    if (typeof QRCode === 'function') {
        new QRCode(box, {
            text: url,
            width: 176, height: 176,
            colorDark: '#050505', colorLight: '#E8E8E8',
            correctLevel: QRCode.CorrectLevel.M
        });
    } else {
        box.textContent = url;
    }
    $('btnCopyLink').textContent = 'Sao chép link';
    $('qrModal').classList.add('open');
}

function closeQR() {
    $('qrModal').classList.remove('open');
}

async function copyInviteLink() {
    const url = location.href.split('#')[0];
    try {
        await navigator.clipboard.writeText(url);
    } catch (e) {
        const range = document.createRange();
        range.selectNodeContents($('qrUrl'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('copy');
    }
    $('btnCopyLink').textContent = 'Đã sao chép ';
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeQR(); });

function showBanner(text, tone) {
    const el = $('eventBanner');
    if (!el) return;
    el.textContent = text;
    el.className = `event-banner event-${tone || 'blood'}`;
    el.classList.remove('hidden');
    clearTimeout(showBanner._t);
    showBanner._t = setTimeout(() => el.classList.add('hidden'), 7000);
}

function beep(kind) {
    if (!soundEnabled && kind !== 'death') {
        if (kind === 'night' || kind === 'day') vibrate(40);
        return;
    }
    try {
        if (kind === 'night') vibrate([40, 60, 40]);
        else if (kind === 'death') vibrate([80, 40, 120]);
        else vibrate(30);
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || !soundEnabled) return;
        audioCtx = audioCtx || new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const seq = kind === 'night'
            ? [{ f: 220, t: 0, d: 0.18 }, { f: 165, t: 0.2, d: 0.28 }]
            : kind === 'death'
                ? [{ f: 110, t: 0, d: 0.35 }]
                : [{ f: 440, t: 0, d: 0.12 }, { f: 660, t: 0.14, d: 0.18 }];
        seq.forEach(n => {
            const o = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            o.type = 'sine';
            o.frequency.value = n.f;
            g.gain.setValueAtTime(0.0001, audioCtx.currentTime + n.t);
            g.gain.exponentialRampToValueAtTime(0.08, audioCtx.currentTime + n.t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + n.t + n.d);
            o.connect(g).connect(audioCtx.destination);
            o.start(audioCtx.currentTime + n.t);
            o.stop(audioCtx.currentTime + n.t + n.d + 0.02);
        });
    } catch (_) { /* autoplay blocked */ }
}

function toggleSound() {
    soundOn = !soundOn;
    localStorage.setItem('wolf_sound', soundOn ? '1' : '0');
    updateSoundButtons();
    if (soundOn) beep('tap');
}
updateSoundButtons();

function setChatChannel(channel) {
    chatChannel = channel;
    $('tabDay').classList.toggle('active', channel === 'day');
    $('tabWolf').classList.toggle('active', channel === 'wolf');
    $('chatHint').textContent = channel === 'wolf'
        ? (gamePhase === 'night' ? 'Chỉ bầy sói thấy tin nhắn này.' : 'Kênh bầy sói chỉ mở ban đêm.')
        : (gamePhase === 'day' ? 'Mọi người trong làng đều thấy.' : 'Kênh làng chỉ mở ban ngày.');
    $('chatInput').disabled = channel === 'wolf' ? gamePhase !== 'night' : gamePhase !== 'day';
    renderChat();
}

function sendChat() {
    const input = $('chatInput');
    const text = input.value.trim();
    if (!text) return;
    socket.emit('chat', { text, channel: chatChannel });
    input.value = '';
}

function addChat(message) {
    chatHistory.push(message);
    if (chatHistory.length > 80) chatHistory.shift();
    renderChat();
}

function renderChat() {
    const log = $('chatLog');
    if (!log) return;
    log.innerHTML = '';
    chatHistory.filter(m => m.channel === chatChannel).forEach(m => {
        const row = document.createElement('div');
        row.className = `chat-msg ${m.channel}`;
        row.textContent = `${normalizeAvatar(m.avatar || AVATARS[0])} ${m.name}: ${m.text}`;
        log.appendChild(row);
    });
    log.scrollTop = log.scrollHeight;
}

function renderRoster(list) {
    const box = $('gameRoster');
    if (!box) return;
    box.innerHTML = '';
    list.forEach(p => {
        const chip = document.createElement('span');
        chip.className = `roster-chip ${p.isAlive ? '' : 'dead'} ${p.id === myId ? 'me' : ''}`.trim();
        chip.title = p.name + (p.isAlive ? '' : (p.role ? ' — ' + p.role : ' — Đã chết'));
        const av = document.createElement('span');
        av.className = 'av';
        av.textContent = normalizeAvatar(p.avatar || AVATARS[0]);
        const name = document.createElement('span');
        name.textContent = p.name;
        chip.appendChild(av);
        chip.appendChild(name);
        box.appendChild(chip);
    });
}

function renderSeerNotes() {
    const box = $('seerNotes');
    if (!box) return;
    box.classList.toggle('hidden', myRole !== 'Tiên tri');
    box.innerHTML = '';
    if (myRole !== 'Tiên tri') return;
    const label = document.createElement('p');
    label.className = 'text-[var(--muted)]';
    label.textContent = 'Ghi chú soi chiếu';
    box.appendChild(label);
    seerNotes.forEach(n => {
        const row = document.createElement('div');
        row.className = n.isWolf ? 'text-[var(--blood-bright)]' : 'text-[var(--gold)]';
        row.textContent = `Ngày ${n.day}: ${n.name} — ${n.isWolf ? 'Ma Sói' : 'Dân làng'}`;
        box.appendChild(row);
    });
}

function renderPotions() {
    const box = $('potionStatus');
    if (!box) return;
    box.classList.toggle('hidden', myRole !== 'Phù thủy');
    box.classList.add('flex');
    box.innerHTML = '';
    if (myRole !== 'Phù thủy') return;
    [['save', ' Cứu'], ['kill', ' Giết']].forEach(([key, label]) => {
        const chip = document.createElement('span');
        chip.className = `potion-chip${myPotions[key] ? '' : ' used'}`;
        chip.textContent = label;
        box.appendChild(chip);
    });
}

function renderTally(result) {
    const box = $('voteTally');
    if (!box) return;
    box.innerHTML = '';
    const rows = (result && result.tally) || [];
    if (!rows.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const heading = document.createElement('p');
    heading.className = 'text-xs text-[var(--muted)]';
    heading.textContent = result.runoff ? 'Chưa ngã — đang bỏ phiếu phụ.' : 'Bảng phiếu bầu:';
    box.appendChild(heading);
    rows.forEach(row => {
        const line = document.createElement('div');
        line.className = 'flex justify-between gap-2';
        const left = document.createElement('span');
        left.textContent = `${normalizeAvatar(row.avatar || AVATARS[0])} ${row.name}`;
        const right = document.createElement('span');
        right.className = 'text-[var(--muted)]';
        right.textContent = (row.voters || []).join(', ') || '-';
        line.appendChild(left);
        line.appendChild(right);
        box.appendChild(line);
    });
}

async function copyInviteLink() {
    const url = location.href.split('#')[0];
    try { await navigator.clipboard.writeText(url); showNotification('Đã sao chép link mời!'); }
    catch (e) {
        try { const ta=document.createElement('textarea'); ta.value=url; ta.style.position='fixed'; ta.style.left='-9999px'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); showNotification('Đã sao chép link mời!'); }
        catch (_) { prompt('Sao chép link này:', url); }
    }
}
function confirmStartGame() {
    const count = document.querySelectorAll('#playerList li').length;
    if (count < 3) { showNotification('Cần ít nhất 3 người để bắt đầu.'); return; }
    if (!confirm('Bắt đầu ván mới với ' + count + ' người chơi?')) return;
    startGame();
}
function confirmResetLobby() {
    if (!confirm('Đưa mọi người về sảnh để chơi ván mới?')) return;
    resetToLobby();
}

function renderSettings() {
    const s = gameSettings || { hideDeadRoles: true, roles: {} };
    const r = s.roles || {};
    const map = [
        ['setHideDeadRoles', !!s.hideDeadRoles],
        ['setRoleVillager', r.villager !== false],
        ['setRoleSeer', r.seer !== false],
        ['setRoleGuard', r.guard !== false],
        ['setRoleWitch', r.witch !== false],
        ['setRoleHunter', r.hunter !== false],
    ];
    map.forEach(([id, val]) => { const el = $(id); if (el) el.checked = val; });
    const canEdit = isHost && gamePhase === 'lobby';
    map.forEach(([id]) => { const el = $(id); if (el) el.disabled = !canEdit; });
    const note = $('settingsNote');
    if (note) note.textContent = canEdit ? 'Chủ phòng có thể bật/tắt vai, luật ẩn vai và chọn chế độ quản trò.' : 'Chỉ chủ phòng mới chỉnh được cài đặt.';
    const box = $('lobbySettings');
    if (box) box.classList.toggle('opacity-80', !canEdit);

    const manual = (gameSettingsState && gameSettingsState.mode) === 'manual';
    const gmCb = $('setManualGM');
    if (gmCb) { gmCb.checked = manual; gmCb.disabled = !canEdit; }
    const wrap = $('gmSelectWrap');
    if (wrap) { wrap.classList.toggle('hidden', !manual); wrap.style.display = manual ? 'grid' : 'none'; }
    const sel = $('gmSelect');
    if (sel) {
        sel.disabled = !canEdit;
        const current = (gameSettingsState && gameSettingsState.gmId) || '';
        const opts = (Array.isArray(lastPlayerList) && lastPlayerList.length ? lastPlayerList : (Array.isArray(aliveCache) ? aliveCache : []));
        const wanted = '<option value="">-- Chọn quản trò --</option>' + opts.map(p => '<option value="' + p.id + '">' + p.name + (p.isHost ? ' (Chủ phòng)' : '') + '</option>').join('');
        if (sel.dataset.sig !== wanted) { sel.innerHTML = wanted; sel.dataset.sig = wanted; }
        if (current) sel.value = current;
    }
}

function updateSetting(key, value) {
    if (!isHost || gamePhase !== 'lobby') return;
    if (key === 'mode') {
        socket.emit('updateSettings', { mode: value === 'manual' ? 'manual' : 'auto' });
        return;
    }
    if (key === 'gmId') {
        socket.emit('updateSettings', { gmId: value || null });
        return;
    }
    socket.emit('updateSettings', { [key]: !!value });
}

function updateRoleSetting(key, value) {
    if (!isHost || gamePhase !== 'lobby') return;
    const roles = { ...(gameSettings.roles || {}) , [key]: !!value };
    socket.emit('updateSettings', { roles });
}

function joinGame() {
    const name = $('username').value.trim();
    if (!name) { alert('Vui lòng nhập tên của bạn!'); return; }
    myName = name;
    hasJoined = true;
    if (socket.connected) socket.emit('join', { name: myName, id: myId, avatar: myAvatar });
    switchScreen('screen-lobby');
}

function startGame() { socket.emit('startGame'); }
function startVoting() {
    socket.emit('startVoting');
    const b = $('btnDayVote'); if (b) { b.disabled = true; b.textContent = 'ĐÃ BẤM MỞ PHIẾU...'; }
    setActionHint('Bạn đã bấm mở phiếu. Đang chờ những người khác...');
}
function resetToLobby() { socket.emit('resetToLobby'); }
function skipDay() {
    socket.emit('skipDay');
    const b = $('btnSkipDay'); if (b) { b.disabled = true; b.textContent = 'ĐÃ BẤM BỎ QUA...'; }
    setActionHint('Bạn đã bấm bỏ qua ngày. Đang chờ những người khác...');
}

function submitVote(targetId) {
    socket.emit('submitVote', targetId);
    document.querySelectorAll('#voteButtons .vote-btn').forEach(b => {
        b.disabled = true;
        if (b.dataset.id === String(targetId)) { b.style.borderColor='rgba(212,168,67,0.7)'; b.style.background='rgba(212,168,67,0.12)'; b.textContent = ' ' + b.textContent.replace(/^\s*/, ''); }
    });
    setActionHint('Bạn đã bỏ phiếu. Đang chờ những người khác...');
    setTimeout(() => { $('votingArea').classList.add('hidden'); }, 350);
}

function nightAction(type, target, choice) {
    socket.emit('nightAction', { type, target, choice });
    if (type === 'witch') {
        witchActed = true;
        renderNightPanel();
    }
    if (type === 'hunter') renderHunterPanel();
}

socket.on('connect', () => {
    mySocketId = socket.id;
    setConnStatus('ok');
    if (myId) socket.emit('bind', myId);
    if (hasJoined) socket.emit('join', { name: myName, id: myId, avatar: myAvatar });
});
socket.on('disconnect', () => { setConnStatus('off'); showNotification('Mất kết nối. Đang thử nối lại...'); });
socket.io.on('reconnect_attempt', () => setConnStatus('reconnecting'));
socket.io.on('reconnect', () => { setConnStatus('ok'); showNotification('Đã kết nối lại.'); });

function forceNewGame() {
    socket.emit('forceReset');
    if (hasJoined) socket.emit('join', { name: myName, id: myId, avatar: myAvatar });
}

socket.on('errorMsg', (msg) => {
    if (msg.startsWith('Ván chơi đang diễn ra')) {
        // Ván cũ bị bỏ dở: tự mở phòng mới rồi vào luôn, không bắt người dùng đợi.
        forceNewGame();
        const hint = $('loginHint');
        if (hint) hint.textContent = 'Ván cũ đã được dọn — bạn đang ở phòng mới.';
        return;
    }
    alert(msg);
});
// host is fixed by server/player order; no client-side promotion

socket.on('updatePlayerList', (list) => {
    if (!hasJoined) return;
    const ul = $('playerList');
    ul.innerHTML = '';
    $('playerCount').textContent = `${list.length}/15`;
    renderRoster(list);
    aliveCache = list.filter(p => p.isAlive);
    lastPlayerList = list.slice();
    isHost = list.length > 0 && list[0].id === myId;
    const me = list.find(p => p.id === myId);
    amDead = !!me && !me.isAlive && gamePhase !== 'lobby';
    const host = list[0];
    if ($('hostName')) $('hostName').textContent = host ? host.name : '—';
    if ($('lobbyStatus')) $('lobbyStatus').textContent = list.length >= 3 ? 'Sẵn sàng bắt đầu' : 'Chờ thêm người';
    if ($('lobbyHintCount')) $('lobbyHintCount').textContent = list.length >= 3 ? `Đã đủ ${list.length} người` : ('Cần thêm ' + (3 - list.length));
    renderRolePreview(list.length);
    if ($('aliveCount')) { const aliveN = list.filter(p=>p.isAlive).length; $('aliveCount').textContent = gamePhase === 'lobby' ? '' : ('Còn sống: ' + aliveN + '/' + list.length); }

    list.forEach(p => {
        const li = document.createElement('li');
        li.className = 'player-item';
        li.style.padding = '14px 16px';
        li.style.display = 'flex';
        li.style.alignItems = 'center';
        li.style.justifyContent = 'space-between';
        li.style.gap = '12px';
        if (p.id === myId) li.style.boxShadow = 'inset 2px 0 0 rgba(201,162,74,0.7)';
        if (!p.isAlive) li.style.opacity = '0.55';

        const left = document.createElement('span');
        left.style.display = 'flex';
        left.style.alignItems = 'center';
        left.style.gap = '10px';
        left.style.minWidth = '0';

        const av = document.createElement('span');
        av.className = 'avatar-chip';
        av.style.width = '34px';
        av.style.height = '34px';
        av.style.fontSize = '16px';
        av.style.flex = '0 0 auto';
        av.textContent = normalizeAvatar(p.avatar || AVATARS[0]);

        const name = document.createElement('span');
        name.style.fontSize = '14px';
        name.style.fontWeight = '600';
        name.style.whiteSpace = 'nowrap';
        name.style.overflow = 'hidden';
        name.style.textOverflow = 'ellipsis';
        name.style.color = p.isAlive ? (p.id === myId ? '#F0DFAE' : '#EAE0CC') : '#8A8278';
        if (!p.isAlive) name.style.textDecoration = 'line-through';
        name.textContent = p.name;

        left.appendChild(av);
        left.appendChild(name);

        const right = document.createElement('span');
        right.style.display = 'flex';
        right.style.alignItems = 'center';
        right.style.gap = '8px';
        right.style.flexShrink = '0';

        const addBadge = (text, color, border, bg) => {
            const b = document.createElement('span');
            b.textContent = text;
            b.style.fontSize = '10px';
            b.style.fontWeight = '700';
            b.style.letterSpacing = '0.08em';
            b.style.textTransform = 'uppercase';
            b.style.padding = '6px 8px';
            b.style.borderRadius = '999px';
            b.style.color = color;
            b.style.border = `1px solid ${border}`;
            b.style.background = bg;
            right.appendChild(b);
        };

        if (!p.isAlive) addBadge(p.role || 'Đã chết', '#CFC5B4', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.04)');
        if (p.isHost) addBadge('Chủ phòng', '#EBD89A', 'rgba(201,162,74,0.35)', 'rgba(201,162,74,0.10)');
        if (p.id === myId) addBadge('Bạn', '#F0B2A8', 'rgba(194,58,43,0.35)', 'rgba(140,29,29,0.12)');
        if (p.disconnected) addBadge('Mất kết nối', '#A89F91', 'rgba(255,255,255,0.1)', 'transparent');

        li.appendChild(left);
        li.appendChild(right);
        ul.appendChild(li);
    });

    const btnStart = $('btnStartGame');
    const btnQR = $('btnQR');
    const copyBtn = $('btnCopyLobbyLink');
    const waitText = $('waitText');
    if (btnStart) { const show = gamePhase === 'lobby' && isHost; btnStart.classList.toggle('hidden', !show); btnStart.style.display = show ? '' : 'none'; }
    if (btnQR) { const show = gamePhase === 'lobby' && isHost; btnQR.classList.toggle('hidden', !show); btnQR.style.display = show ? '' : 'none'; }
    if (copyBtn) { const show = gamePhase === 'lobby'; copyBtn.classList.toggle('hidden', !show); copyBtn.style.display = show ? '' : 'none'; }
    if (waitText) { const show = !(gamePhase === 'lobby' && isHost); waitText.classList.toggle('hidden', !show); waitText.style.display = show ? '' : 'none'; }
    const deadBanner = $('deadBanner');
    if (deadBanner) {
        deadBanner.classList.toggle('hidden', !amDead);
        deadBanner.style.display = amDead ? '' : 'none';
        if (amDead) {
            deadBanner.innerHTML = '';
            deadBanner.append(document.createTextNode('Bạn đã chết' + (me && me.role ? ` — ${me.role}` : '') + '. Bạn vẫn ở lại phòng để xem diễn biến.'));
        }
    }
    renderSettings();
    renderNightPanel();
    renderGMPanel();
});

socket.on('gameState', (state) => {
    if (!hasJoined) return;
    prevPhase = gamePhase;
    gamePhase = state.phase;
    if (state.settings) gameSettings = { ...gameSettings, ...state.settings };
    gameSettingsState = { mode: state.mode || (state.settings && state.settings.mode) || 'auto', gmId: state.gmId || (state.settings && state.settings.gmId) || null, gmName: state.gmName || null };
    lastProtectedName = state.lastProtectedName || null;
    renderPotions();
    renderSeerNotes();
    if (gamePhase === 'day' && chatChannel === 'wolf') chatChannel = 'day';
    if (gamePhase === 'night' && myRole === 'Ma Sói' && chatChannel === 'day') chatChannel = 'wolf';
    setChatChannel(chatChannel);
    renderGMPanel();
    if (prevPhase === 'lobby' && gamePhase !== 'lobby') { eventLog = []; renderEventLog(); }
    if (prevPhase !== gamePhase && (gamePhase === 'night' || gamePhase === 'day')) {
        beep(gamePhase);
        showNotification(`Bắt đầu pha: ${gamePhase === 'night' ? 'Đêm' : 'Ban Ngày'}`);
        addEventLog(gamePhase === 'night' ? (' Đêm ' + state.day + ' bắt đầu.') : (' Ban ngày ' + state.day + ' bắt đầu.'));
        setActionHint('');
    }
    const inGame = ['night', 'day', 'over'].includes(gamePhase);
    $('phaseLabel').textContent = gamePhase === 'night' ? 'ĐÊM' : gamePhase === 'day' ? 'BAN NGÀY' : gamePhase === 'over' ? 'KẾT THÚC' : '';
    $('phaseDay').textContent = state.day > 0 ? `Ngày ${state.day}` : '';
    $('myAvatarChip').textContent = myAvatar;
    $('phaseStrip').className = `phase-strip ${gamePhase === 'night' ? 'phase-night' : gamePhase === 'day' ? 'phase-day' : ''}`;

    if (gamePhase === 'lobby') {
        $('btnQR').classList.toggle('hidden', !isHost);
        if (prevPhase !== 'lobby') { eventLog = []; renderEventLog(); setActionHint(''); }
        switchScreen('screen-lobby');
    }
    else if (gamePhase === 'over') switchScreen('screen-over');
    else if (inGame && !$('screen-game').classList.contains('active') && !amDead) switchScreen('screen-game');

    if (gamePhase === 'night' && prevPhase !== 'night') {
        witchActed = false;
        nightVictimName = null;
        $('nightExtra').innerHTML = '';
        $('voteTally').classList.add('hidden');
        $('voteProgress').classList.add('hidden');
    }
    if (gamePhase !== 'night') $('nightPanel').classList.add('hidden');
    renderHunterPanel();
    if (gamePhase !== 'day') {
        $('btnDayVote').classList.add('hidden');
        $('btnSkipDay').classList.add('hidden');
        $('votingArea').classList.add('hidden');
    }
    if (gamePhase === 'day') {
        $('btnDayVote').classList.toggle('hidden', amDead || isGMPlayer);
        $('btnSkipDay').classList.toggle('hidden', amDead || isGMPlayer);
        const bdv=$('btnDayVote'); if(bdv){bdv.disabled=false; bdv.textContent='MỞ PHIẾU BẦU';}
        const bsd=$('btnSkipDay'); if(bsd){bsd.disabled=false; bsd.textContent='BỎ QUA NGÀY';}
        setActionHint('');
    }
    $('btnReset').classList.toggle('hidden', !(gamePhase === 'over' && isHost));
    $('waitReset').classList.toggle('hidden', !(gamePhase === 'over' && isHost));
    renderNightPanel();
});

socket.on('roleAssigned', (role) => {
    myRole = role;
    amDead = false;
    nightStepRole = null;
    seerNotes = [];
    myPotions = { save: true, kill: true };
    lastProtectedName = null;
    isGMPlayer = role === 'Quản trò';
    $('myAvatarChip').textContent = myAvatar;
    $('tabWolf').classList.toggle('hidden', role !== 'Ma Sói');
    if (role !== 'Ma Sói' && chatChannel === 'wolf') setChatChannel('day');
    const youChip = $('youChipText'); if (youChip) youChip.textContent = role ? ('Bạn là: ' + role) : 'Vai trò của bạn';
    renderSeerNotes();
    renderPotions();
    renderHunterPanel();
    switchScreen('screen-game');
    renderRoleCard(role);
    renderGMPanel();
    bindRoleHold();
    setRoleVisible(false);
});

socket.on('wolfCompanions', (list) => {
    wolfIds = new Set(list.map(p => p.id));
    $('tabWolf').classList.remove('hidden');
    renderNightPanel();
});

socket.on('nightStep', ({ role, label, index, total }) => {
    nightStepRole = role;
    $('nightStepLabel').textContent = role ? role : '';
    renderNightPanel();
    renderHunterPanel();
});

socket.on('chatHistory', (list) => {
    chatHistory = list.slice(-80);
    renderChat();
});

socket.on('chatMessage', (message) => addChat(message));

socket.on('potionStatus', (potions) => {
    myPotions = { ...myPotions, ...potions };
    renderPotions();
    renderNightPanel();
});

socket.on('seerResult', ({ name, isWolf, day }) => {
    seerNotes.push({ name, isWolf, day: day || 1 });
    renderSeerNotes();
    showBanner(`${name} là ${isWolf ? 'MA SÓI Sói' : 'NGƯỜI Dân'}`, isWolf ? 'blood' : 'gold');
    const line = $('seerResultLine');
    if (line) line.textContent = `Kết quả: ${name} — ${isWolf ? 'Ma Sói' : 'Người'}`;
});

socket.on('witchVictim', ({ name }) => {
    nightVictimName = name;
    renderNightPanel();
});

socket.on('nightProgress', () => {
    const el = $('nightProgress');
    if (el) el.textContent = '';
});

socket.on('nightSummary', ({ victim, noKill }) => {
    const text = victim
        ? `Sáng hôm sau: ${victim} đã chết.`
        : noKill
            ? 'Sáng hôm sau: không ai chết — nạn nhân đã được cứu hoặc được bảo vệ.'
            : 'Sáng hôm sau: không ai chết.';
    showBanner(text, victim ? 'blood' : 'gold');
    addEventLog(victim ? (' ' + victim + ' đã chết trong đêm.') : ' Đêm qua không có ai chết.');
});

socket.on('playerDied', ({ name, role, reason }) => {
    const roleText = role ? ` (${role})` : '';
    showBanner(`${name}${roleText} ${reason}.`, 'blood');
    addEventLog(' ' + name + roleText + ' ' + reason + '.');
    beep('death');
});

socket.on('hunterStatus', ({ bullets, canShoot }) => {
    hunterBullets = bullets || 0;
    hunterCanShoot = !!canShoot;
    renderHunterPanel();
});

function renderHunterPanel() {
    const panel = $('hunterPanel');
    if (!panel) return;
    const visible = myRole === 'Thợ săn' && gamePhase === 'night'
        && nightStepRole === 'Thợ săn' && !amDead;
    panel.classList.toggle('hidden', !visible);
    if (!visible) return;

    $('hunterAmmo').textContent = `Đạn: ${hunterBullets}/4`;
    const box = $('hunterButtons');
    box.innerHTML = '';
    if (hunterBullets <= 0) {
        box.textContent = 'Bạn đã dùng hết 4 viên đạn.';
        return;
    }
    aliveCache.forEach(p => {
        if (p.id === myId) return;
        const b = document.createElement('button');
        b.className = 'action-btn';
        b.textContent = `Bắn ${p.name}`;
        b.onclick = () => nightAction('hunter', p.id);
        box.appendChild(b);
    });
}

socket.on('startVoting', (payload) => {
    const data = Array.isArray(payload) ? { players: payload, runoff: false } : (payload || {});
    const candidates = data.players || [];
    if (data.runoff) showBanner('Ngang phiếu — đang bỏ phiếu phụ giữa các ứng viên.', 'gold');
    if (amDead) {
        $('votingArea').classList.add('hidden');
        showBanner('Bạn đã chết nên không được bỏ phiếu.', 'gold');
        return;
    }
    if (!data.runoff) $('voteTally').classList.add('hidden');
    $('voteProgress').classList.remove('hidden');
    $('voteProgress').textContent = `Đã bỏ phiếu: 0/${aliveCache.length}`;
    const box = $('voteButtons');
    box.innerHTML = '';
    candidates.forEach(p => {
        if (p.id === myId) return;
        const b = document.createElement('button');
        b.className = 'vote-btn px-4 py-3 rounded-xl text-sm font-medium truncate';
        b.dataset.id = String(p.id);
        b.textContent = (p.avatar || '') + '  ' + p.name;
        b.onclick = () => submitVote(p.id);
        box.appendChild(b);
    });
    $('votingArea').classList.remove('hidden');
    $('btnSkipDay').classList.add('hidden');
    $('btnDayVote').classList.add('hidden');
    setActionHint('Chọn một người để bỏ phiếu. Không thể đổi sau khi chọn.');
});

socket.on('voteProgress', ({ count, total }) => {
    $('voteProgress').textContent = `Đã bỏ phiếu: ${count}/${total}`;
});

socket.on('skipDayProgress', ({ count, total }) => {
    $('voteProgress').classList.remove('hidden');
    $('voteProgress').textContent = `Đã bỏ qua ngày: ${count}/${total}`;
});

socket.on('startVoteProgress', ({ count, total }) => {
    $('voteProgress').classList.remove('hidden');
    $('voteProgress').textContent = `Muốn mở phiếu bầu: ${count}/${total}`;
});

socket.on('skipProgress', ({ count, total }) => {
    $('voteProgress').classList.remove('hidden');
    $('voteProgress').textContent = `Đã bỏ qua đêm: ${count}/${total}`;
});

socket.on('voteResult', (result) => {
    $('votingArea').classList.add('hidden');
    $('voteProgress').classList.add('hidden');
    setActionHint('');
    renderTally(result);
    const text = result.lynched
        ? `${result.name}${result.role ? ' (' + result.role + ')' : ''} đã bị treo cổ.`
        : result.runoff
            ? 'Chưa ngã phiếu — đang bỏ phiếu phụ.'
            : 'Không ai bị treo cổ (ngang phiếu hoặc phiếu trắng).';
    showBanner(text, result.lynched ? 'blood' : 'gold');
    if (result.lynched) addEventLog(' ' + result.name + (result.role ? ' (' + result.role + ')' : '') + ' bị treo cổ.');
    else if (result.runoff) addEventLog(' Phiếu ngang — bỏ phiếu phụ.');
    else addEventLog(' Không ai bị treo cổ.');
    if (!result.lynched && !result.runoff && gamePhase === 'day' && !amDead) {
        if (!isGMPlayer) $('btnDayVote').classList.remove('hidden');
        if (!isGMPlayer) $('btnSkipDay').classList.remove('hidden');
        const bdv=$('btnDayVote'); if(bdv){bdv.disabled=false; bdv.textContent='MỞ PHIẾU BẦU';}
        const bsd=$('btnSkipDay'); if(bsd){bsd.disabled=false; bsd.textContent='BỎ QUA NGÀY';}
    }
});

socket.on('gameOver', ({ winner, roles }) => {
    winnerName = winner;
    gamePhase = 'over';
    const overTitle = $('winnerTitle');
    const overSub = $('winnerSub');
    overTitle.textContent = winner === 'Ma Sói' ? 'Ma Sói Thắng' : 'Dân Làng Thắng';
    overTitle.style.color = winner === 'Ma Sói' ? '#E07A6A' : '#EBD89A';
    overSub.textContent = winner === 'Ma Sói'
        ? 'Bầy sói đã nuốt chửng ngôi làng. Đêm nay thuộc về bóng tối.'
        : 'Dân làng đã tìm ra Sói và sống sót. Bình minh đã trở lại.';
    const list = $('roleRevealList');
    list.innerHTML = '';
    roles.forEach(p => {
        const row = document.createElement('li');
        row.className = 'reveal-item';
        const left = document.createElement('div');
        left.className = 'reveal-name';
        const av = document.createElement('span');
        av.className = 'avatar-chip';
        av.style.width = '30px';
        av.style.height = '30px';
        av.style.fontSize = '14px';
        av.textContent = normalizeAvatar(p.avatar || AVATARS[0]);
        const name = document.createElement('span');
        name.textContent = p.name + (p.isHost ? ' (Chủ phòng)' : '');
        if (p.isHost) name.style.color = '#E6D39E';
        left.appendChild(av);
        left.appendChild(name);
        const role = document.createElement('span');
        role.className = 'reveal-role';
        role.textContent = p.role;
        if (p.role === 'Ma Sói') role.style.color = '#E7A79B';
        row.appendChild(left);
        row.appendChild(role);
        list.appendChild(row);
    });
    const hunterPanel = $('hunterPanel');
    if (hunterPanel) { hunterPanel.classList.add('hidden'); hunterPanel.style.display = 'none'; }
    switchScreen('screen-over');
});

let roleHoldBound = false;
let holdRaf = null;
let holdStart = 0;

function setRoleVisible(visible, progress = 0) {
    const area = $('roleRevealArea');
    const overlay = $('roleHoldOverlay');
    const bar = $('holdProgress');
    const label = $('holdLabel');
    const btn = $('btnHoldRole');
    if (area) {
        area.classList.toggle('revealed', !!visible);
        if (!visible) {
            const blur = Math.max(0, 14 - (progress * 14));
            const op = 0.18 + (progress * 0.82);
            area.style.filter = `blur(${blur}px)`;
            area.style.opacity = String(op);
            area.style.transform = `scale(${0.985 + progress * 0.015})`;
        } else {
            area.style.filter = '';
            area.style.opacity = '';
            area.style.transform = '';
        }
    }
    if (overlay) overlay.classList.toggle('hidden-overlay', !!visible);
    if (bar) bar.style.width = visible ? '100%' : `${Math.round(progress * 100)}%`;
    if (label) label.textContent = visible ? 'Đang mở vai trò...' : (progress > 0 ? 'Đang lật...' : 'Giữ để xem vai');
    if (btn) btn.classList.toggle('holding', !!visible || progress > 0);
}

function startHoldReveal(e) {
    if (e) e.preventDefault();
    cancelHoldReveal(false);
    holdStart = performance.now();
    const duration = 420;
    const step = (now) => {
        const p = Math.min(1, (now - holdStart) / duration);
        setRoleVisible(false, p);
        if (p < 1) {
            holdRaf = requestAnimationFrame(step);
        } else {
            setRoleVisible(true, 1);
        }
    };
    holdRaf = requestAnimationFrame(step);
}

function cancelHoldReveal(reset = true) {
    if (holdRaf) { cancelAnimationFrame(holdRaf); holdRaf = null; }
    if (reset) setRoleVisible(false, 0);
}

function bindRoleHold() {
    if (roleHoldBound) return;
    const btn = $('btnHoldRole');
    if (!btn) return;
    const show = (e) => startHoldReveal(e);
    const hide = () => cancelHoldReveal(true);
    btn.addEventListener('pointerdown', show);
    btn.addEventListener('pointerup', hide);
    btn.addEventListener('pointerleave', hide);
    btn.addEventListener('pointercancel', hide);
    btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setRoleVisible(true, 1); } });
    btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cancelHoldReveal(true); } });
    roleHoldBound = true;
}

function gmCmd(action) {
    socket.emit('gmCommand', { action });
}

let _gmRosterRequestedAt = 0;
function renderGMPanel() {
    const panel = $('gmPanel');
    if (!panel) return;
    const show = isGMPlayer && (gamePhase === 'night' || gamePhase === 'day');
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? '' : 'none';
    if (!show) return;
    if (gmRoster.length === 0 && Date.now() - _gmRosterRequestedAt > 1500) {
        _gmRosterRequestedAt = Date.now();
        try { socket.emit('gmCommand', { action: 'revealRoles' }); } catch(e) {}
    }

    const list = $('gmPlayerList');
    if (list) {
        list.innerHTML = '';
        const src = (gmRoster && gmRoster.length) ? gmRoster : (Array.isArray(lastPlayerList) ? lastPlayerList.map(p => ({
            id:p.id, name:p.name, avatar:p.avatar, isAlive:p.isAlive, disconnected:p.disconnected, isHost:p.isHost, isGM: !!p.isGM, role: p.role || (p.isGM ? 'Quản trò' : null)
        })) : []);
        src.forEach(p => {
            const row = document.createElement('div');
            row.className = 'gm-row';
            row.style.display = 'flex';
            row.style.justifyContent = 'space-between';
            row.style.gap = '10px';
            row.style.padding = '10px 12px';
            row.style.border = '1px solid rgba(255,255,255,0.06)';
            row.style.borderRadius = '12px';
            row.style.background = 'rgba(255,255,255,0.02)';
            row.style.opacity = p.isAlive ? '1' : '0.55';

            const left = document.createElement('div');
            left.style.display = 'flex';
            left.style.alignItems = 'center';
            left.style.gap = '10px';
            const av = document.createElement('span');
            av.className = 'avatar-chip';
            av.style.width = '30px'; av.style.height = '30px'; av.style.fontSize = '14px';
            av.textContent = normalizeAvatar(p.avatar || AVATARS[0]);
            const name = document.createElement('span');
            name.style.fontSize = '14px';
            name.style.color = '#EAE0CC';
            name.textContent = p.name + (p.isHost ? ' (Chủ phòng)' : '') + (p.isGM ? ' (Quản trò)' : '');
            left.appendChild(av); left.appendChild(name);

            const right = document.createElement('div');
            right.style.textAlign = 'right';
            const role = document.createElement('div');
            role.style.fontSize = '12px';
            role.style.fontWeight = '700';
            role.style.color = p.role === 'Ma Sói' ? '#E7A79B' : (p.role === 'Quản trò' ? '#EBD89A' : '#D8D0C2');
            role.textContent = p.role || '—';
            const state = document.createElement('div');
            state.style.fontSize = '11px';
            state.style.color = '#8A8278';
            state.textContent = p.isGM ? 'Điều phối' : (p.isAlive ? 'Còn sống' : 'Đã chết');
            right.appendChild(role); right.appendChild(state);

            row.appendChild(left); row.appendChild(right);
            list.appendChild(row);
        });
    }

    const hint = $('gmHint');
    if (hint) {
        if (gamePhase === 'night') hint.textContent = 'Đêm: bạn gọi từng vai trò hành động, rồi chuyển lượt hoặc chốt đêm.';
        else if (gamePhase === 'day') hint.textContent = 'Ngày: bạn có thể mở bỏ phiếu hoặc chuyển sang đêm.';
        else hint.textContent = '';
    }
    const btnNext = $('gmBtnNext');
    const btnResolve = $('gmBtnResolve');
    const btnVote = $('gmBtnVote');
    const btnNight = $('gmBtnToNight');
    if (btnNext) { const showBtn = gamePhase === 'night'; btnNext.classList.toggle('hidden', !showBtn); btnNext.style.display = showBtn ? '' : 'none'; }
    if (btnResolve) { const showBtn = gamePhase === 'night'; btnResolve.classList.toggle('hidden', !showBtn); btnResolve.style.display = showBtn ? '' : 'none'; }
    if (btnVote) { const showBtn = gamePhase === 'day'; btnVote.classList.toggle('hidden', !showBtn); btnVote.style.display = showBtn ? '' : 'none'; }
    if (btnNight) { const showBtn = gamePhase === 'day'; btnNight.classList.toggle('hidden', !showBtn); btnNight.style.display = showBtn ? '' : 'none'; }
}

function renderRoleCard(role) {
    const info = roleDetails[role] || roleDetails['Dân thường'] || Object.values(roleDetails)[0];
    const card = $('roleCard');
    card.className = 'role-card ' + (info.cardClass || 'role-card-villager');
    const icon = $('roleIcon');
    if (icon) icon.textContent = info.icon;
    const title = $('roleTitle');
    title.textContent = role;
    title.className = 'role-title ' + (info.titleClass || '');
    $('roleDesc').textContent = info.desc;
    const badge = $('roleBadge');
    badge.textContent = info.badgeText;
    badge.className = 'role-badge ' + (info.badgeColor || '');
    const teamEl = $('roleTeam'); if (teamEl) teamEl.textContent = info.team || '';
    const tipEl = $('roleTip'); if (tipEl) tipEl.textContent = info.tip || '';
    const hostAccent = $('hostAccent');
    if (hostAccent) {
        hostAccent.classList.toggle('hidden', !isHost);
        hostAccent.style.display = isHost ? '' : 'none';
    }
    setRoleVisible(false, 0);
}

function actionRow(label, fn) {
    const b = document.createElement('button');
    b.className = 'action-btn';
    b.textContent = label;
    b.onclick = fn;
    return b;
}

function renderNightPanel() {
    const panel = $('nightPanel');
    if (gamePhase !== 'night' || amDead || isGMPlayer) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    const box = $('nightButtons');
    box.innerHTML = '';
    const others = aliveCache.filter(p => p.id !== myId);

    if (nightStepRole && myRole !== nightStepRole) {
        $('nightTitle').textContent = 'ĐANG CHỜ LƯỢT';
        $('nightHint').textContent = `Đang chờ ${nightStepRole} trong đêm nay...`;
        const skipBtn = document.createElement('button');
        skipBtn.className = 'action-btn w-full py-3 rounded-xl text-sm';
        skipBtn.textContent = 'Bỏ qua đêm';
        skipBtn.onclick = () => { socket.emit('skipNight'); skipBtn.disabled = true; skipBtn.textContent = 'Đã bấm bỏ qua đêm...'; setActionHint('Bạn đã bấm bỏ qua đêm. Đang chờ những người khác...'); };
        box.appendChild(skipBtn);
        return;
    }

    if (myRole === 'Ma Sói') {
        $('nightTitle').textContent = 'ĐÊM NÀY — AI CHẾT?';
        $('nightHint').textContent = 'Bầy sói cùng chọn một nạn nhân. Ngang phiếu thì không ai bị cắn.';
        const targets = others.filter(p => !wolfIds.has(p.id));
        if (!targets.length) box.textContent = 'Không còn ai ngoài bầy sói.';
        targets.forEach(p => box.appendChild(actionRow(`Cắn ${p.name}`, () => nightAction('wolf', p.id))));
    } else if (myRole === 'Tiên tri') {
        $('nightTitle').textContent = 'SOI CHIẾU';
        $('nightHint').textContent = 'Chọn một người để biết họ là Sói hay Người. Chỉ bạn thấy kết quả.';
        others.forEach(p => box.appendChild(actionRow(`Soi ${p.name}`, () => nightAction('seer', p.id))));
        if (!$('seerResultLine')) {
            const line = document.createElement('p');
            line.id = 'seerResultLine';
            line.className = 'text-sm text-[var(--gold)] pt-2';
            $('nightExtra').appendChild(line);
        }
    } else if (myRole === 'Bảo vệ') {
        $('nightTitle').textContent = 'DỰNG KHIÊN';
        $('nightHint').textContent = 'Chọn một người được bảo vệ đêm nay (có thể là chính bạn).';
        aliveCache.forEach(p => {
            if (lastProtectedName && p.name === lastProtectedName) return;
            box.appendChild(actionRow(p.id === myId ? 'Bảo vệ chính mình' : `Bảo vệ ${p.name}`, () => nightAction('protect', p.id)));
        });
        if (lastProtectedName) {
            const note = document.createElement('p');
            note.className = 'text-[11px] text-[var(--muted)]';
            note.textContent = `${lastProtectedName} đã được bảo vệ đêm trước — không thể bảo vệ lại.`;
            box.appendChild(note);
        }
    } else if (myRole === 'Phù thủy') {
        $('nightTitle').textContent = 'THUỐC CỨU & THUỐC GIẾT';
        $('nightHint').textContent = nightVictimName
            ? `Nạn nhân đêm nay: ${nightVictimName}. Dùng 1 bình cho mỗi đêm.`
            : 'Chờ bầy sói chọn nạn nhân, rồi quyết định dùng thuốc.';
        if (witchActed) {
            box.textContent = 'Bạn đã dùng thuốc đêm nay.';
        } else if (!myPotions.save && !myPotions.kill) {
            box.textContent = 'Bạn đã dùng hết cả hai bình thuốc.';
        } else {
            if (nightVictimName && myPotions.save) box.appendChild(actionRow(`Cứu ${nightVictimName}`, () => nightAction('witch', null, 'save')));
            if (myPotions.kill) others.forEach(p => box.appendChild(actionRow(`Đầu độc ${p.name}`, () => nightAction('witch', p.id, 'kill'))));
            box.appendChild(actionRow('Không dùng thuốc', () => nightAction('witch', null, 'skip')));
        }
    } else {
        $('nightTitle').textContent = 'ĐÊM ĐÃ XUỐNG';
        $('nightHint').textContent = 'Nhấn "Bỏ qua đêm" để vote bỏ qua đêm nay. Khi tất cả vote, đêm kết thúc.';
    }
    const skipBtn = document.createElement('button');
    skipBtn.className = 'action-btn w-full py-3 rounded-xl text-sm';
    skipBtn.textContent = 'Bỏ qua đêm';
    skipBtn.onclick = () => { socket.emit('skipNight'); skipBtn.disabled = true; skipBtn.textContent = 'Đã bấm bỏ qua đêm...'; setActionHint('Bạn đã bấm bỏ qua đêm. Đang chờ những người khác...'); };
    box.appendChild(skipBtn);
}

window.copyInviteLink=copyInviteLink;
window.confirmStartGame=confirmStartGame;
window.confirmResetLobby=confirmResetLobby;
window.toggleSound=toggleSound;
