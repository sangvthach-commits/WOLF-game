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
        icon: '🐺',
        desc: 'Mỗi đêm cùng đồng bọn chọn tiêu diệt 1 người. Ban ngày giả làm dân làng để tránh bị nghi ngờ.',
        cardClass: 'role-card-werewolf',
        titleColor: 'text-[var(--blood-bright)]',
        badgeText: 'PHE SÓI',
        badgeColor: 'badge-wolf'
    },
    'Tiên tri': {
        icon: '🔮',
        desc: 'Mỗi đêm kiểm tra danh tính của 1 người để biết họ là Sói hay Người.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'badge-special'
    },
    'Bảo vệ': {
        icon: '🛡️',
        desc: 'Mỗi đêm bảo vệ 1 người (có thể là chính mình) khỏi Ma Sói. Không được bảo vệ cùng người hai đêm liên tiếp.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'badge-special'
    },
    'Phù thủy': {
        icon: '🧪',
        desc: 'Có 2 bình thuốc: Cứu và Giết. Mỗi bình dùng 1 lần trong ván, tối đa 1 bình mỗi đêm.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'badge-special'
    },
    'Thợ săn': {
        icon: '🏹',
        desc: 'Có 4 viên đạn. Mỗi đêm, khi còn sống, bạn được bắn hạ 1 người chơi khác. Mỗi lần bắn dùng 1 viên.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'badge-special'
    },
    'Dân thường': {
        icon: '🧑‍🌾',
        desc: 'Không có năng lực ban đêm. Lắng nghe thảo luận ban ngày để cùng tìm ra Ma Sói.',
        cardClass: 'role-card-villager',
        titleColor: 'text-[var(--ink)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'badge-villager'
    }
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
let seerNotes = [];
let myPotions = { save: true, kill: true };
let lastProtectedName = null;
let soundOn = localStorage.getItem('wolf_sound') === '1';
let audioCtx = null;

function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(screenId).classList.add('active');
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
    if (!soundOn) return;
    if (navigator.vibrate) navigator.vibrate(kind === 'death' ? [70, 50, 70] : 30);
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = kind === 'death' ? 180 : kind === 'day' ? 660 : 440;
        gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.08, audioCtx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.26);
    } catch (e) { /* Âm thanh là tuỳ chọn. */ }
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
        line.innerHTML = `<span>${row.avatar || AVATARS[0]} ${row.name}</span><span class="text-[var(--muted)]">${row.voters.join(', ') || '—'}</span>`;
        box.appendChild(line);
    });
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
function startVoting() { socket.emit('startVoting'); }
function endNight() { socket.emit('endNight'); }
function resetToLobby() { socket.emit('resetToLobby'); }
function skipDay() { socket.emit('skipDay'); }

function submitVote(targetId) {
    socket.emit('submitVote', targetId);
    $('votingArea').classList.add('hidden');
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
    // Chỉ tự vào lại nếu người chơi đã bấm "Bước Vào Làng" trong phiên này
    // (trường hợp rớt mạng/khóa màn hình). Mở trang mới thì luôn đứng ở màn hình tên.
    if (hasJoined) socket.emit('join', { name: myName, id: myId, avatar: myAvatar });
});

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
socket.on('hostChanged', () => { isHost = true; });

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

    list.forEach(p => {
        const li = document.createElement('li');
        li.className = 'player-item px-4 py-3 flex items-center justify-between gap-2'
            + (p.id === myId ? ' ring-1 ring-inset ring-[var(--blood)]' : '')
            + (p.isAlive ? '' : ' opacity-50');
        const nameHtml = `<span class="flex items-center gap-2 min-w-0"><span class="text-lg leading-none" aria-hidden="true">${p.avatar || AVATARS[0]}</span><span class="font-medium text-sm truncate ${p.isAlive ? (p.id === myId ? 'text-[var(--blood-bright)]' : 'text-[var(--ink)]') : 'text-[var(--muted)] line-through'}">${p.name}</span></span>`;
        const badges = [
            p.isAlive ? '' : `<span class="text-xs">💀 ${p.role || ''}</span>`,
            p.isHost ? '<span class="badge-host px-2 py-0.5 rounded">CHỦ PHÒNG</span>' : '',
            p.id === myId ? '<span class="text-[10px] font-bold text-[var(--blood)]">(BẠN)</span>' : '',
            p.disconnected ? '<span class="text-[10px] text-[var(--muted)]">mất kết nối</span>' : ''
        ].filter(Boolean).join(' ');
        li.innerHTML = `<span class="flex items-center gap-2 min-w-0">${nameHtml}</span><span class="flex items-center gap-2 shrink-0">${badges}</span>`;
        ul.appendChild(li);
    });

    $('btnStartGame').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));
    $('btnQR').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));
    $('waitText').classList.toggle('hidden', gamePhase === 'lobby' && isHost);
    $('deadBanner').classList.toggle('hidden', !amDead);
    if (amDead) {
        $('deadBanner').innerHTML = `Bạn đã chết <span class="text-[var(--muted)]">— ${me.role}</span>. Bạn vẫn ở lại phòng để xem diễn biến.`;
    }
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
    if (prevPhase !== gamePhase && (gamePhase === 'night' || gamePhase === 'day')) {
        beep(gamePhase);
        showNotification(`Bắt đầu pha: ${gamePhase === 'night' ? 'Đêm' : 'Ban Ngày'}`);
    }
    const inGame = ['night', 'day', 'over'].includes(gamePhase);
    $('phaseLabel').textContent = gamePhase === 'night' ? 'ĐÊM' : gamePhase === 'day' ? 'BAN NGÀY' : gamePhase === 'over' ? 'KẾT THÚC' : '';
    $('phaseDay').textContent = state.day > 0 ? `Ngày ${state.day}` : '';
    $('myAvatarChip').textContent = myAvatar;
    $('phaseStrip').className = `phase-strip ${gamePhase === 'night' ? 'phase-night' : gamePhase === 'day' ? 'phase-day' : ''}`;

    if (gamePhase === 'lobby') {
        $('btnQR').classList.toggle('hidden', !isHost);
        switchScreen('screen-lobby');
    }
    else if (gamePhase === 'over') switchScreen('screen-over');
    else if (inGame && !$('screen-game').classList.contains('active') && !amDead) switchScreen('screen-game');

    if (gamePhase === 'night' && prevPhase !== 'night') {
        witchActed = false;
        nightVictimName = null;
        $('nightExtra').innerHTML = '';
        $('nightHostControls').classList.toggle('hidden', !(isHost && !amDead));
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
    }
    $('nightHostControls').classList.toggle('hidden', !(gamePhase === 'night' && isHost && !amDead));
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
    renderSeerNotes();
    renderPotions();
    renderHunterPanel();
    switchScreen('screen-game');
    renderRoleCard(role);
});

socket.on('wolfCompanions', (list) => {
    wolfIds = new Set(list.map(p => p.id));
    $('tabWolf').classList.remove('hidden');
    renderNightPanel();
});

socket.on('nightStep', ({ role, label, index, total }) => {
    nightStepRole = role;
    $('btnEndNight').textContent = label || 'Giải quyết đêm';
    $('nightStepLabel').textContent = role ? `${index}/${total} — ${role}` : '';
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

socket.on('nightProgress', ({ done, total }) => {
    const el = $('nightProgress');
    if (el) el.textContent = total ? `${done}/${total} vai trò đã xong` : '';
});

socket.on('nightSummary', ({ victim, noKill }) => {
    const text = victim
        ? `Sáng hôm sau: ${victim} đã chết.`
        : noKill
            ? 'Sáng hôm sau: không ai chết — nạn nhân đã được cứu hoặc được bảo vệ.'
            : 'Sáng hôm sau: không ai chết.';
    showBanner(text, victim ? 'blood' : 'gold');
});

socket.on('playerDied', ({ name, role, reason }) => {
    showBanner(`${name} (${role}) ${reason}.`, 'blood');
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
        b.textContent = p.name;
        b.onclick = () => submitVote(p.id);
        box.appendChild(b);
    });
    $('votingArea').classList.remove('hidden');
    $('btnSkipDay').classList.add('hidden');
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
    renderTally(result);
    const text = result.lynched
        ? `${result.name} (${result.role}) đã bị treo cổ.`
        : result.runoff
            ? 'Chưa ngã phiếu — đang bỏ phiếu phụ.'
            : 'Không ai bị treo cổ (ngang phiếu hoặc phiếu trắng).';
    showBanner(text, result.lynched ? 'blood' : 'gold');
});

socket.on('gameOver', ({ winner, roles }) => {
    $('winnerTitle').textContent = winner === 'Ma Sói' ? 'MA SÓI THẮNG' : 'DÂN LÀNG THẮNG';
    $('winnerTitle').className = `font-display text-3xl md:text-4xl font-black tracking-widest ${winner === 'Ma Sói' ? 'text-[var(--blood-bright)]' : 'text-[var(--gold)]'}`;
    $('winnerSub').textContent = winner === 'Ma Sói'
        ? 'Bầy sói đã nuốt chửng ngôi làng.'
        : 'Ngôi làng đã sống sót qua đêm cuối cùng.';
    const list = $('roleRevealList');
    list.innerHTML = '';
    roles.forEach(p => {
        const row = document.createElement('li');
        row.className = 'flex items-center justify-between py-2 border-b border-[var(--border)] text-sm';
        row.innerHTML = `<span class="${p.isHost ? 'text-[var(--gold)]' : 'text-[var(--ink)]'}"><span class="text-base mr-2" aria-hidden="true">${p.avatar || AVATARS[0]}</span>${p.name}${p.isHost ? ' · chủ phòng' : ''}</span><span class="text-[var(--muted)]">${p.role}</span>`;
        list.appendChild(row);
    });
    $('hunterPanel').classList.add('hidden');
    switchScreen('screen-over');
});

function renderRoleCard(role) {
    const info = roleDetails[role] || roleDetails['Dân thường'];
    const card = $('roleCard');
    card.className = 'relative rounded-3xl p-6 md:p-8 text-center role-reveal overflow-hidden';
    card.style.background = 'linear-gradient(160deg, #0D0D0D 0%, #050505 100%)';
    card.classList.add(info.cardClass);
    $('roleIcon').textContent = info.icon;
    $('roleTitle').textContent = role;
    $('roleTitle').className = `font-display text-3xl md:text-4xl font-black tracking-wider uppercase ${info.titleColor}`;
    $('roleDesc').textContent = info.desc;
    $('roleBadge').textContent = info.badgeText;
    $('roleBadge').className = `inline-block px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full ${info.badgeColor}`;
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
        skipBtn.onclick = () => socket.emit('skipNight');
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
    skipBtn.onclick = () => socket.emit('skipNight');
    box.appendChild(skipBtn);
}
