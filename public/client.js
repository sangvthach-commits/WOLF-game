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
const AVATARS = ['🧑‍🌾', '👩‍🌾', '🧔', '👵', '🧙', '🧝', '🕵️', '🧑‍🚀', '🤴', '👸'];
let myAvatar = localStorage.getItem('wolf_avatar');
if (!AVATARS.includes(myAvatar)) myAvatar = AVATARS[0];
const $ = id => document.getElementById(id);

function showNotification(msg) {
  Toastify({
    text: msg,
    duration: 3000,
    close: true,
    gravity: "top",
    position: "right",
    stopOnFocus: true,
    style: {
      background: "linear-gradient(to right, #00b09b, #96c93d)",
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
        b.textContent = a;
        b.title = a;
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
        icon: '🐺', cardClass: 'role-card-werewolf', titleColor: 'text-[#E06A6A]',
        badgeColor: 'badge-wolf', badgeText: 'Phe Sói',
        team: 'Bạn thuộc phe Ma Sói',
        desc: 'Mỗi đêm, cả bầy cùng chọn một người để cắn. Nếu phe Sói bằng số dân, Sói thắng.',
        tip: 'Mẹo: Ban ngày hãy tỏ ra bình thường, phối hợp với đồng bọn và đừng để bị nghi ngờ.'
    },
    'Tiên tri': {
        icon: '🔮', cardClass: 'role-card-special', titleColor: 'text-[var(--gold)]',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Mỗi đêm, bạn được soi một người để biết họ là Sói hay Người.',
        tip: 'Mẹo: Ghi nhớ kết quả soi và chia sẻ thông tin đúng lúc để dân tin bạn.'
    },
    'Bảo vệ': {
        icon: '🛡️', cardClass: 'role-card-special', titleColor: 'text-[var(--gold)]',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Mỗi đêm, bạn chọn một người để bảo vệ khỏi bị Sói cắn. Không được bảo vệ cùng một người hai đêm liên tiếp.',
        tip: 'Mẹo: Đoán ai là mục tiêu của Sói. Bạn có thể tự bảo vệ mình khi cần.'
    },
    'Phù thủy': {
        icon: '🧪', cardClass: 'role-card-special', titleColor: 'text-[var(--gold)]',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn có 1 bình cứu và 1 bình độc, mỗi bình dùng một lần trong cả ván.',
        tip: 'Mẹo: Đừng vội dùng thuốc sớm. Bình cứu đúng lúc có thể lật cả ván.'
    },
    'Thợ săn': {
        icon: '🏹', cardClass: 'role-card-special', titleColor: 'text-[var(--gold)]',
        badgeColor: 'badge-special', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn có 4 viên đạn. Mỗi đêm có thể bắn một người (hoặc bỏ qua). Bắn trúng Sói được bắn tiếp.',
        tip: 'Mẹo: Đừng bắn bừa. Chờ thông tin rõ rồi ra tay để không hại dân.'
    },
    'Dân thường': {
        icon: '🧑‍🌾', cardClass: 'role-card-villager', titleColor: 'text-[#f0ece6]',
        badgeColor: 'badge-villager', badgeText: 'Phe Dân',
        team: 'Bạn thuộc phe Dân Làng',
        desc: 'Bạn không có năng lực đêm, nhưng phiếu bầu và lập luận ban ngày của bạn rất quan trọng.',
        tip: 'Mẹo: Quan sát ai im lặng, ai nói mâu thuẫn, và phối hợp với dân để tìm Sói.'
    },
};

let myRole = null;
let gamePhase = 'lobby';
let prevPhase = 'lobby';
let isHost = false;
let amDead = false;
let aliveCache = [];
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
let soundOn = localStorage.getItem('wolf_sound') === '1';
let audioCtx = null;
let soundEnabled = localStorage.getItem('ww_sound') !== '0';
function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(screenId).classList.add('active');
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    localStorage.setItem('ww_sound', soundEnabled ? '1' : '0');
    const b = $('soundBtn');
    if (b) b.textContent = soundEnabled ? '🔊' : '🔇';
    showNotification(soundEnabled ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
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
    $('btnCopyLink').textContent = 'Đã sao chép ✓';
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
    $('btnSound').textContent = soundOn ? '🔊 Tắt âm thanh' : '🔇 Bật âm thanh';
    if (soundOn) beep('tap');
}
$('btnSound').textContent = soundOn ? '🔊 Tắt âm thanh' : '🔇 Bật âm thanh';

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
        row.textContent = `${m.avatar || AVATARS[0]} ${m.name}: ${m.text}`;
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
        chip.className = `roster-chip ${p.isAlive ? '' : 'dead'} ${p.id === myId ? 'me' : ''}`;
        chip.title = `${p.name}${p.isAlive ? '' : ' — ' + p.role}`;
        chip.textContent = `${p.avatar || AVATARS[0]} ${p.name}`;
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
        row.textContent = `Ngày ${n.day}: ${n.name} — ${n.isWolf ? 'Ma Sói 🐺' : 'Người 🧑‍🌾'}`;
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
    [['save', '🧪 Cứu'], ['kill', '☠️ Giết']].forEach(([key, label]) => {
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
        left.textContent = `${row.avatar || AVATARS[0]} ${row.name}`;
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
    if (note) note.textContent = canEdit ? 'Chủ phòng có thể bật/tắt vai và luật ẩn vai người chết.' : 'Chỉ chủ phòng mới chỉnh được cài đặt.';
    const box = $('lobbySettings');
    if (box) box.classList.toggle('opacity-80', !canEdit);
}

function updateSetting(key, value) {
    if (!isHost || gamePhase !== 'lobby') return;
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
        if (b.dataset.id === String(targetId)) { b.style.borderColor='rgba(212,168,67,0.7)'; b.style.background='rgba(212,168,67,0.12)'; b.textContent = '✓ ' + b.textContent.replace(/^✓\s*/, ''); }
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
    isHost = list.length > 0 && list[0].id === myId;
    const me = list.find(p => p.id === myId);
    amDead = !!me && !me.isAlive && gamePhase !== 'lobby';
    const host = list[0];
    if ($('hostName')) $('hostName').textContent = host ? host.name : '—';
    if ($('lobbyStatus')) $('lobbyStatus').textContent = list.length >= 3 ? 'Sẵn sàng bắt đầu' : 'Chờ thêm người';
    if ($('lobbyHintCount')) $('lobbyHintCount').textContent = list.length >= 3 ? 'Đủ người chơi' : ('Còn thiếu ' + (3 - list.length));
    renderRolePreview(list.length);
    if ($('aliveCount')) { const aliveN = list.filter(p=>p.isAlive).length; $('aliveCount').textContent = gamePhase === 'lobby' ? '' : ('Còn sống: ' + aliveN + '/' + list.length); }

    list.forEach(p => {
        const li = document.createElement('li');
        li.className = 'player-item px-4 py-3 flex items-center justify-between gap-2'
            + (p.id === myId ? ' ring-1 ring-inset ring-[var(--blood)]' : '')
            + (p.isAlive ? '' : ' opacity-50');
        const nameHtml = `<span class="flex items-center gap-2 min-w-0"><span class="text-lg leading-none" aria-hidden="true">${p.avatar || AVATARS[0]}</span><span class="font-medium text-sm truncate ${p.isAlive ? (p.id === myId ? 'text-[var(--blood-bright)]' : 'text-[var(--ink)]') : 'text-[var(--muted)] line-through'}">${p.name}</span></span>`;
        const badges = [
            p.isAlive ? '' : `<span class="text-xs">💀 ${p.role || 'Đã chết'}</span>`,
            p.isHost ? '<span class="badge-host px-2 py-0.5 rounded">CHỦ PHÒNG</span>' : '',
            p.id === myId ? '<span class="text-[10px] font-bold text-[var(--blood)]">(BẠN)</span>' : '',
            p.disconnected ? '<span class="text-[10px] text-[var(--muted)]">mất kết nối</span>' : ''
        ].filter(Boolean).join(' ');
        li.innerHTML = `<span class="flex items-center gap-2 min-w-0">${nameHtml}</span><span class="flex items-center gap-2 shrink-0">${badges}</span>`;
        ul.appendChild(li);
    });

    $('btnStartGame').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));
    $('btnQR').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));
    const copyBtn = $('btnCopyLobbyLink'); if (copyBtn) copyBtn.classList.toggle('hidden', !(gamePhase === 'lobby'));
    $('waitText').classList.toggle('hidden', gamePhase === 'lobby' && isHost);
    $('deadBanner').classList.toggle('hidden', !amDead);
    if (amDead) {
        $('deadBanner').innerHTML = `Bạn đã chết <span class="text-[var(--muted)]">— ${me.role}</span>. Bạn vẫn ở lại phòng để xem diễn biến.`;
    }
    renderSettings();
    renderNightPanel();
});

socket.on('gameState', (state) => {
    if (!hasJoined) return;
    prevPhase = gamePhase;
    gamePhase = state.phase;
    lastProtectedName = state.lastProtectedName || null;
    renderPotions();
    renderSeerNotes();
    if (gamePhase === 'day' && chatChannel === 'wolf') chatChannel = 'day';
    if (gamePhase === 'night' && myRole === 'Ma Sói' && chatChannel === 'day') chatChannel = 'wolf';
    setChatChannel(chatChannel);
    if (prevPhase === 'lobby' && gamePhase !== 'lobby') { eventLog = []; renderEventLog(); }
    if (prevPhase !== gamePhase && (gamePhase === 'night' || gamePhase === 'day')) {
        beep(gamePhase);
        showNotification(`Bắt đầu pha: ${gamePhase === 'night' ? 'Đêm' : 'Ban Ngày'}`);
        addEventLog(gamePhase === 'night' ? ('🌙 Đêm ' + state.day + ' bắt đầu.') : ('☀️ Ban ngày ' + state.day + ' bắt đầu.'));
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
        $('btnDayVote').classList.toggle('hidden', amDead);
        $('btnSkipDay').classList.toggle('hidden', amDead);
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
    $('myAvatarChip').textContent = myAvatar;
    $('tabWolf').classList.toggle('hidden', role !== 'Ma Sói');
    if (role !== 'Ma Sói' && chatChannel === 'wolf') setChatChannel('day');
    const youChip = $('youChipText'); if (youChip) youChip.textContent = role ? ('Bạn là: ' + role) : 'Vai trò của bạn';
    renderSeerNotes();
    renderPotions();
    renderHunterPanel();
    switchScreen('screen-game');
    renderRoleCard(role);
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
    showBanner(`${name} là ${isWolf ? 'MA SÓI 🐺' : 'NGƯỜI 🧑‍🌾'}`, isWolf ? 'blood' : 'gold');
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
    addEventLog(victim ? ('☠️ ' + victim + ' đã chết trong đêm.') : '🌅 Đêm qua không có ai chết.');
});

socket.on('playerDied', ({ name, role, reason }) => {
    const roleText = role ? ` (${role})` : '';
    showBanner(`${name}${roleText} ${reason}.`, 'blood');
    addEventLog('💀 ' + name + roleText + ' ' + reason + '.');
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
        b.textContent = (p.avatar || '👤') + '  ' + p.name;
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
    if (result.lynched) addEventLog('⚖️ ' + result.name + (result.role ? ' (' + result.role + ')' : '') + ' bị treo cổ.');
    else if (result.runoff) addEventLog('⚖️ Phiếu ngang — bỏ phiếu phụ.');
    else addEventLog('⚖️ Không ai bị treo cổ.');
    if (!result.lynched && !result.runoff && gamePhase === 'day' && !amDead) {
        $('btnDayVote').classList.remove('hidden');
        $('btnSkipDay').classList.remove('hidden');
        const bdv=$('btnDayVote'); if(bdv){bdv.disabled=false; bdv.textContent='MỞ PHIẾU BẦU';}
        const bsd=$('btnSkipDay'); if(bsd){bsd.disabled=false; bsd.textContent='BỎ QUA NGÀY';}
    }
});

socket.on('gameOver', ({ winner, roles }) => {
    addEventLog('🏁 Trò chơi kết thúc: ' + winner + ' thắng.');
    vibrate([60,40,60,40,120]);
    $('winnerTitle').textContent = winner === 'Ma Sói' ? 'MA SÓI THẮNG' : 'DÂN LÀNG THẮNG';
    $('winnerTitle').className = `font-display text-4xl md:text-5xl font-black tracking-widest ${winner === 'Ma Sói' ? 'text-[#E06A6A]' : 'text-[var(--gold)]'}`;
    $('winnerSub').textContent = winner === 'Ma Sói'
        ? 'Bầy sói đã nuốt chửng ngôi làng. Đêm nay thuộc về bóng tối.'
        : 'Dân làng đã tìm ra Sói và sống sót. Bình minh đã trở lại.';
    const list = $('roleRevealList');
    list.innerHTML = '';
    roles.forEach(p => {
        const row = document.createElement('li');
        const isWolf = p.role === 'Ma Sói';
        row.innerHTML = `<span class="flex items-center gap-2 min-w-0"><span class="text-lg">${p.avatar || AVATARS[0]}</span><span class="truncate ${p.isHost ? 'text-[var(--gold)]' : 'text-[var(--ink)]'} font-medium">${p.name}${p.isHost ? ' · chủ phòng' : ''}</span></span><span class="role-pill ${isWolf ? 'border-[rgba(214,69,69,0.35)] text-[#ff9a9a]' : ''}">${p.role}</span>`;
        list.appendChild(row);
    });
    $('hunterPanel').classList.add('hidden');
    switchScreen('screen-over');
});

let roleHoldBound = false;
function setRoleVisible(visible) {
    const area = $('roleRevealArea');
    const overlay = $('roleHoldOverlay');
    if (area) {
        area.style.filter = visible ? 'none' : 'blur(12px)';
        area.style.opacity = visible ? '1' : '0';
    }
    if (overlay) overlay.style.display = visible ? 'none' : 'flex';
}
function bindRoleHold() {
    if (roleHoldBound) return;
    const btn = $('btnHoldRole');
    if (!btn) return;
    const show = (e) => { e.preventDefault(); setRoleVisible(true); };
    const hide = () => setRoleVisible(false);
    btn.addEventListener('pointerdown', show);
    btn.addEventListener('pointerup', hide);
    btn.addEventListener('pointerleave', hide);
    btn.addEventListener('pointercancel', hide);
    btn.addEventListener('mousedown', show);
    btn.addEventListener('mouseup', hide);
    btn.addEventListener('mouseleave', hide);
    btn.addEventListener('touchstart', show, { passive: false });
    btn.addEventListener('touchend', hide);
    btn.addEventListener('touchcancel', hide);
    roleHoldBound = true;
}

function renderRoleCard(role) {
    const info = roleDetails[role] || roleDetails['Dân thường'] || Object.values(roleDetails)[0];
    const card = $('roleCard');
    card.className = 'relative rounded-3xl p-6 md:p-8 text-center role-reveal overflow-hidden shadow-2xl transition-all duration-300';
    card.style.background = 'linear-gradient(160deg, #121214 0%, #080808 100%)';
    card.classList.add(info.cardClass);
    $('roleIcon').textContent = info.icon;
    $('roleTitle').textContent = role;
    $('roleTitle').className = `font-display text-3xl md:text-4xl font-black tracking-wider uppercase ${info.titleColor}`;
    $('roleDesc').textContent = info.desc;
    $('roleBadge').textContent = info.badgeText;
    $('roleBadge').className = `inline-block px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full ${info.badgeColor}`;
    const teamEl = $('roleTeam'); if (teamEl) teamEl.textContent = info.team || '';
    const tipEl = $('roleTip'); if (tipEl) tipEl.textContent = info.tip || '';
    $('hostAccent').classList.toggle('hidden', !isHost);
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
    if (gamePhase !== 'night' || amDead) { panel.classList.add('hidden'); return; }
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
