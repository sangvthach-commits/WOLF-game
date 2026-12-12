const socket = io();



// ─Éß╗ïnh danh ß╗òn ─æß╗ïnh: l╞░u tr├¬n m├íy ─æß╗â rß╗¢t mß║íng/kh├│a m├án h├¼nh vß║½n v├áo lß║íi ─æ├║ng chß╗ù.

let myId = localStorage.getItem('wolf_player_id');

if (!myId) {

    myId = (typeof crypto.randomUUID === 'function')

        ? crypto.randomUUID()

        : 'p_' + Math.random().toString(36).slice(2) + Date.now().toString(36);

    localStorage.setItem('wolf_player_id', myId);

}

// T├¬n chß╗ë tß╗ôn tß║íi trong phi├¬n hiß╗çn tß║íi: mß╗ƒ lß║íi trang l├á phß║úi tß╗▒ nhß║¡p t├¬n.

let myName = '';

let hasJoined = false;

const AVATARS = ['≡ƒºæΓÇì≡ƒî╛', '≡ƒæ⌐ΓÇì≡ƒî╛', '≡ƒºö', '≡ƒæ╡', '≡ƒºÖ', '≡ƒº¥', '≡ƒò╡∩╕Å', '≡ƒºæΓÇì≡ƒÜÇ', '≡ƒñ┤', '≡ƒæ╕'];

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

    'Ma S├│i': {

        icon: '≡ƒÉ║',

        desc: 'Mß╗ùi ─æ├¬m c├╣ng ─æß╗ông bß╗ìn chß╗ìn ti├¬u diß╗çt 1 ng╞░ß╗¥i. Ban ng├áy giß║ú l├ám d├ón l├áng ─æß╗â tr├ính bß╗ï nghi ngß╗¥.',

        cardClass: 'role-card-werewolf',

        titleColor: 'text-[var(--blood-bright)]',

        badgeText: 'PHE S├ôI',

        badgeColor: 'badge-wolf'

    },

    'Ti├¬n tri': {

        icon: '≡ƒö«',

        desc: 'Mß╗ùi ─æ├¬m kiß╗âm tra danh t├¡nh cß╗ºa 1 ng╞░ß╗¥i ─æß╗â biß║┐t hß╗ì l├á S├│i hay Ng╞░ß╗¥i.',

        cardClass: 'role-card-special',

        titleColor: 'text-[var(--gold)]',

        badgeText: 'PHE D├éN L├ÇNG',

        badgeColor: 'badge-special'

    },

    'Bß║úo vß╗ç': {

        icon: '≡ƒ¢í∩╕Å',

        desc: 'Mß╗ùi ─æ├¬m bß║úo vß╗ç 1 ng╞░ß╗¥i (c├│ thß╗â l├á ch├¡nh m├¼nh) khß╗Åi Ma S├│i. Kh├┤ng ─æ╞░ß╗úc bß║úo vß╗ç c├╣ng ng╞░ß╗¥i hai ─æ├¬m li├¬n tiß║┐p.',

        cardClass: 'role-card-special',

        titleColor: 'text-[var(--gold)]',

        badgeText: 'PHE D├éN L├ÇNG',

        badgeColor: 'badge-special'

    },

    'Ph├╣ thß╗ºy': {

        icon: '≡ƒº¬',

        desc: 'C├│ 2 b├¼nh thuß╗æc: Cß╗⌐u v├á Giß║┐t. Mß╗ùi b├¼nh d├╣ng 1 lß║ºn trong v├ín, tß╗æi ─æa 1 b├¼nh mß╗ùi ─æ├¬m.',

        cardClass: 'role-card-special',

        titleColor: 'text-[var(--gold)]',

        badgeText: 'PHE D├éN L├ÇNG',

        badgeColor: 'badge-special'

    },

    'Thß╗ú s─ân': {

        icon: '≡ƒÅ╣',

        desc: 'C├│ 4 vi├¬n ─æß║ín. Mß╗ùi ─æ├¬m, khi c├▓n sß╗æng, bß║ín ─æ╞░ß╗úc bß║»n hß║í 1 ng╞░ß╗¥i ch╞íi kh├íc. Mß╗ùi lß║ºn bß║»n d├╣ng 1 vi├¬n.',

        cardClass: 'role-card-special',

        titleColor: 'text-[var(--gold)]',

        badgeText: 'PHE D├éN L├ÇNG',

        badgeColor: 'badge-special'

    },

    'D├ón th╞░ß╗¥ng': {

        icon: '≡ƒºæΓÇì≡ƒî╛',

        desc: 'Kh├┤ng c├│ n─âng lß╗▒c ban ─æ├¬m. Lß║»ng nghe thß║úo luß║¡n ban ng├áy ─æß╗â c├╣ng t├¼m ra Ma S├│i.',

        cardClass: 'role-card-villager',

        titleColor: 'text-[var(--ink)]',

        badgeText: 'PHE D├éN L├ÇNG',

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
let soundEnabled = localStorage.getItem('ww_sound') !== '0';
function toggleSound() {
    soundEnabled = !soundEnabled;
    localStorage.setItem('ww_sound', soundEnabled ? '1' : '0');
    const b = $('soundBtn'); if (b) b.textContent = soundEnabled ? '🔊' : '🔇';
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
        row.innerHTML = '<span class="t">' + item.t + '</span>' + item.text;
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

    $('btnCopyLink').textContent = 'Sao ch├⌐p link';

    $('qrModal').classList.add('open');

}



function closeQR() {

    $('qrModal').classList.remove('open');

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

    } catch (e) { /* ├ém thanh l├á tuß╗│ chß╗ìn. */ }

}



function toggleSound() {

    soundOn = !soundOn;

    localStorage.setItem('wolf_sound', soundOn ? '1' : '0');

    $('btnSound').textContent = soundOn ? '≡ƒöè Tß║»t ├óm thanh' : '≡ƒöç Bß║¡t ├óm thanh';

    if (soundOn) beep('tap');

}

$('btnSound').textContent = soundOn ? '≡ƒöè Tß║»t ├óm thanh' : '≡ƒöç Bß║¡t ├óm thanh';



function setChatChannel(channel) {

    chatChannel = channel;

    $('tabDay').classList.toggle('active', channel === 'day');

    $('tabWolf').classList.toggle('active', channel === 'wolf');

    $('chatHint').textContent = channel === 'wolf'

        ? (gamePhase === 'night' ? 'Chß╗ë bß║ºy s├│i thß║Ñy tin nhß║»n n├áy.' : 'K├¬nh bß║ºy s├│i chß╗ë mß╗ƒ ban ─æ├¬m.')

        : (gamePhase === 'day' ? 'Mß╗ìi ng╞░ß╗¥i trong l├áng ─æß╗üu thß║Ñy.' : 'K├¬nh l├áng chß╗ë mß╗ƒ ban ng├áy.');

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

        chip.title = `${p.name}${p.isAlive ? '' : ' ΓÇö ' + p.role}`;

        chip.textContent = `${p.avatar || AVATARS[0]} ${p.name}`;

        box.appendChild(chip);

    });

}



function renderSeerNotes() {

    const box = $('seerNotes');

    if (!box) return;

    box.classList.toggle('hidden', myRole !== 'Ti├¬n tri');

    box.innerHTML = '';

    if (myRole !== 'Ti├¬n tri') return;

    const label = document.createElement('p');

    label.className = 'text-[var(--muted)]';

    label.textContent = 'Ghi ch├║ soi chiß║┐u';

    box.appendChild(label);

    seerNotes.forEach(n => {

        const row = document.createElement('div');

        row.className = n.isWolf ? 'text-[var(--blood-bright)]' : 'text-[var(--gold)]';

        row.textContent = `Ng├áy ${n.day}: ${n.name} ΓÇö ${n.isWolf ? 'Ma S├│i ≡ƒÉ║' : 'Ng╞░ß╗¥i ≡ƒºæΓÇì≡ƒî╛'}`;

        box.appendChild(row);

    });

}



function renderPotions() {

    const box = $('potionStatus');

    if (!box) return;

    box.classList.toggle('hidden', myRole !== 'Ph├╣ thß╗ºy');

    box.classList.add('flex');

    box.innerHTML = '';

    if (myRole !== 'Ph├╣ thß╗ºy') return;

    [['save', '≡ƒº¬ Cß╗⌐u'], ['kill', 'Γÿá∩╕Å Giß║┐t']].forEach(([key, label]) => {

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

    heading.textContent = result.runoff ? 'Ch╞░a ng├ú ΓÇö ─æang bß╗Å phiß║┐u phß╗Ñ.' : 'Bß║úng phiß║┐u bß║ºu:';

    box.appendChild(heading);

    rows.forEach(row => {

        const line = document.createElement('div');

        line.className = 'flex justify-between gap-2';

        line.innerHTML = `<span>${row.avatar || AVATARS[0]} ${row.name}</span><span class="text-[var(--muted)]">${row.voters.join(', ') || 'ΓÇö'}</span>`;

        box.appendChild(line);

    });

}



function joinGame() {

    const name = $('username').value.trim();

    if (!name) { alert('Vui l├▓ng nhß║¡p t├¬n cß╗ºa bß║ín!'); return; }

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

    if (msg.startsWith('V├ín ch╞íi ─æang diß╗àn ra')) {

        // V├ín c┼⌐ bß╗ï bß╗Å dß╗ƒ: tß╗▒ mß╗ƒ ph├▓ng mß╗¢i rß╗ôi v├áo lu├┤n, kh├┤ng bß║»t ng╞░ß╗¥i d├╣ng ─æß╗úi.

        forceNewGame();

        const hint = $('loginHint');

        if (hint) hint.textContent = 'V├ín c┼⌐ ─æ├ú ─æ╞░ß╗úc dß╗ìn ΓÇö bß║ín ─æang ß╗ƒ ph├▓ng mß╗¢i.';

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

            p.isAlive ? '' : `<span class="text-xs">≡ƒÆÇ ${p.role || ''}</span>`,

            p.isHost ? '<span class="badge-host px-2 py-0.5 rounded">CHß╗ª PH├ÆNG</span>' : '',

            p.id === myId ? '<span class="text-[10px] font-bold text-[var(--blood)]">(Bß║áN)</span>' : '',

            p.disconnected ? '<span class="text-[10px] text-[var(--muted)]">mß║Ñt kß║┐t nß╗æi</span>' : ''

        ].filter(Boolean).join(' ');

        li.innerHTML = `<span class="flex items-center gap-2 min-w-0">${nameHtml}</span><span class="flex items-center gap-2 shrink-0">${badges}</span>`;

        ul.appendChild(li);

    });



    $('btnStartGame').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));

    $('btnQR').classList.toggle('hidden', !(gamePhase === 'lobby' && isHost));

    $('waitText').classList.toggle('hidden', gamePhase === 'lobby' && isHost);

    $('deadBanner').classList.toggle('hidden', !amDead);

    if (amDead) {

        $('deadBanner').innerHTML = `Bß║ín ─æ├ú chß║┐t <span class="text-[var(--muted)]">ΓÇö ${me.role}</span>. Bß║ín vß║½n ß╗ƒ lß║íi ph├▓ng ─æß╗â xem diß╗àn biß║┐n.`;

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

    if (gamePhase === 'night' && myRole === 'Ma S├│i' && chatChannel === 'day') chatChannel = 'wolf';

    setChatChannel(chatChannel);

    if (prevPhase !== gamePhase && (gamePhase === 'night' || gamePhase === 'day')) {

        beep(gamePhase);

        showNotification(`Bß║»t ─æß║ºu pha: ${gamePhase === 'night' ? '─É├¬m' : 'Ban Ng├áy'}`);

    }

    const inGame = ['night', 'day', 'over'].includes(gamePhase);

    $('phaseLabel').textContent = gamePhase === 'night' ? '─É├èM' : gamePhase === 'day' ? 'BAN NG├ÇY' : gamePhase === 'over' ? 'Kß║╛T TH├ÜC' : '';

    $('phaseDay').textContent = state.day > 0 ? `Ng├áy ${state.day}` : '';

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

    $('tabWolf').classList.toggle('hidden', role !== 'Ma S├│i');

    if (role !== 'Ma S├│i' && chatChannel === 'wolf') setChatChannel('day');

    renderSeerNotes();

    const youChip = $('youChipText'); if (youChip) youChip.textContent = role ? ('Bạn là: ' + role) : 'Vai trò của bạn';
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

    showBanner(`${name} l├á ${isWolf ? 'MA S├ôI ≡ƒÉ║' : 'NG╞»ß╗£I ≡ƒºæΓÇì≡ƒî╛'}`, isWolf ? 'blood' : 'gold');

    const line = $('seerResultLine');

    if (line) line.textContent = `Kß║┐t quß║ú: ${name} ΓÇö ${isWolf ? 'Ma S├│i' : 'Ng╞░ß╗¥i'}`;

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
    showBanner(`${name} (${role}) ${reason}.`, 'blood');
    addEventLog('💀 ' + name + ' (' + role + ') ' + reason + '.');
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

    const visible = myRole === 'Thß╗ú s─ân' && gamePhase === 'night'

        && nightStepRole === 'Thß╗ú s─ân' && !amDead;

    panel.classList.toggle('hidden', !visible);

    if (!visible) return;



    $('hunterAmmo').textContent = `─Éß║ín: ${hunterBullets}/4`;

    const box = $('hunterButtons');

    box.innerHTML = '';

    if (hunterBullets <= 0) {

        box.textContent = 'Bß║ín ─æ├ú d├╣ng hß║┐t 4 vi├¬n ─æß║ín.';

        return;

    }

    aliveCache.forEach(p => {

        if (p.id === myId) return;

        const b = document.createElement('button');

        b.className = 'action-btn';

        b.textContent = `Bß║»n ${p.name}`;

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

    $('voteProgress').textContent = `─É├ú bß╗Å phiß║┐u: ${count}/${total}`;

});



socket.on('skipDayProgress', ({ count, total }) => {

    $('voteProgress').classList.remove('hidden');

    $('voteProgress').textContent = `─É├ú bß╗Å qua ng├áy: ${count}/${total}`;

});



socket.on('startVoteProgress', ({ count, total }) => {

    $('voteProgress').classList.remove('hidden');

    $('voteProgress').textContent = `Muß╗æn mß╗ƒ phiß║┐u bß║ºu: ${count}/${total}`;

});



socket.on('skipProgress', ({ count, total }) => {

    $('voteProgress').classList.remove('hidden');

    $('voteProgress').textContent = `─É├ú bß╗Å qua ─æ├¬m: ${count}/${total}`;

});



socket.on('voteResult', (result) => {
    $('votingArea').classList.add('hidden');
    $('voteProgress').classList.add('hidden');
    setActionHint('');
    renderTally(result);
    const text = result.lynched
        ? `${result.name} (${result.role}) đã bị treo cổ.`
        : result.runoff
            ? 'Chưa ngã phiếu — đang bỏ phiếu phụ.'
            : 'Không ai bị treo cổ (ngang phiếu hoặc phiếu trắng).';
    showBanner(text, result.lynched ? 'blood' : 'gold');
    if (result.lynched) addEventLog('⚖️ ' + result.name + ' (' + result.role + ') bị treo cổ.');
    else if (result.runoff) addEventLog('⚖️ Phiếu ngang — bỏ phiếu phụ.');
    else addEventLog('⚖️ Không ai bị treo cổ.');
    // If day continues (no lynch / no game over), restore day action buttons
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

        $('nightTitle').textContent = '─ÉANG CHß╗£ L╞»ß╗óT';

        $('nightHint').textContent = `─Éang chß╗¥ ${nightStepRole} trong ─æ├¬m nay...`;

        const skipBtn = document.createElement('button');

        skipBtn.className = 'action-btn w-full py-3 rounded-xl text-sm';

        skipBtn.textContent = 'Bß╗Å qua ─æ├¬m';

        skipBtn.onclick = () => socket.emit('skipNight');

        box.appendChild(skipBtn);

        return;

    }



    if (myRole === 'Ma S├│i') {

        $('nightTitle').textContent = '─É├èM N├ÇY ΓÇö AI CHß║╛T?';

        $('nightHint').textContent = 'Bß║ºy s├│i c├╣ng chß╗ìn mß╗Öt nß║ín nh├ón. Ngang phiß║┐u th├¼ kh├┤ng ai bß╗ï cß║»n.';

        const targets = others.filter(p => !wolfIds.has(p.id));

        if (!targets.length) box.textContent = 'Kh├┤ng c├▓n ai ngo├ái bß║ºy s├│i.';

        targets.forEach(p => box.appendChild(actionRow(`Cß║»n ${p.name}`, () => nightAction('wolf', p.id))));

    } else if (myRole === 'Ti├¬n tri') {

        $('nightTitle').textContent = 'SOI CHIß║╛U';

        $('nightHint').textContent = 'Chß╗ìn mß╗Öt ng╞░ß╗¥i ─æß╗â biß║┐t hß╗ì l├á S├│i hay Ng╞░ß╗¥i. Chß╗ë bß║ín thß║Ñy kß║┐t quß║ú.';

        others.forEach(p => box.appendChild(actionRow(`Soi ${p.name}`, () => nightAction('seer', p.id))));

        if (!$('seerResultLine')) {

            const line = document.createElement('p');

            line.id = 'seerResultLine';

            line.className = 'text-sm text-[var(--gold)] pt-2';

            $('nightExtra').appendChild(line);

        }

    } else if (myRole === 'Bß║úo vß╗ç') {

        $('nightTitle').textContent = 'Dß╗░NG KHI├èN';

        $('nightHint').textContent = 'Chß╗ìn mß╗Öt ng╞░ß╗¥i ─æ╞░ß╗úc bß║úo vß╗ç ─æ├¬m nay (c├│ thß╗â l├á ch├¡nh bß║ín).';

        aliveCache.forEach(p => {

            if (lastProtectedName && p.name === lastProtectedName) return;

            box.appendChild(actionRow(p.id === myId ? 'Bß║úo vß╗ç ch├¡nh m├¼nh' : `Bß║úo vß╗ç ${p.name}`, () => nightAction('protect', p.id)));

        });

        if (lastProtectedName) {

            const note = document.createElement('p');

            note.className = 'text-[11px] text-[var(--muted)]';

            note.textContent = `${lastProtectedName} ─æ├ú ─æ╞░ß╗úc bß║úo vß╗ç ─æ├¬m tr╞░ß╗¢c ΓÇö kh├┤ng thß╗â bß║úo vß╗ç lß║íi.`;

            box.appendChild(note);

        }

    } else if (myRole === 'Ph├╣ thß╗ºy') {

        $('nightTitle').textContent = 'THUß╗ÉC Cß╗¿U & THUß╗ÉC GIß║╛T';

        $('nightHint').textContent = nightVictimName

            ? `Nß║ín nh├ón ─æ├¬m nay: ${nightVictimName}. D├╣ng 1 b├¼nh cho mß╗ùi ─æ├¬m.`

            : 'Chß╗¥ bß║ºy s├│i chß╗ìn nß║ín nh├ón, rß╗ôi quyß║┐t ─æß╗ïnh d├╣ng thuß╗æc.';

        if (witchActed) {

            box.textContent = 'Bß║ín ─æ├ú d├╣ng thuß╗æc ─æ├¬m nay.';

        } else if (!myPotions.save && !myPotions.kill) {

            box.textContent = 'Bß║ín ─æ├ú d├╣ng hß║┐t cß║ú hai b├¼nh thuß╗æc.';

        } else {

            if (nightVictimName && myPotions.save) box.appendChild(actionRow(`Cß╗⌐u ${nightVictimName}`, () => nightAction('witch', null, 'save')));

            if (myPotions.kill) others.forEach(p => box.appendChild(actionRow(`─Éß║ºu ─æß╗Öc ${p.name}`, () => nightAction('witch', p.id, 'kill'))));

            box.appendChild(actionRow('Kh├┤ng d├╣ng thuß╗æc', () => nightAction('witch', null, 'skip')));

        }

    } else {

        $('nightTitle').textContent = '─É├èM ─É├â XUß╗ÉNG';

        $('nightHint').textContent = 'Nhß║Ñn "Bß╗Å qua ─æ├¬m" ─æß╗â vote bß╗Å qua ─æ├¬m nay. Khi tß║Ñt cß║ú vote, ─æ├¬m kß║┐t th├║c.';

    }

    const skipBtn = document.createElement('button');

    skipBtn.className = 'action-btn w-full py-3 rounded-xl text-sm';

    skipBtn.textContent = 'Bß╗Å qua ─æ├¬m';

    skipBtn.onclick = () => socket.emit('skipNight');

    box.appendChild(skipBtn);

}

