const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.use(express.static(path.join(__dirname, 'public')));

const NIGHT_ORDER = ['Ma S?i', 'Ti?n tri', 'B?o v?', 'Ph? th?y', 'Th? s?n'];

const AVATARS = new Set(['🧑‍🌾', '👩‍🌾', '🧔', '👵', '🧙', '🧝', '🕵️', '🧑‍🚀', '🤴', '👸']);
const DEFAULT_AVATAR = '🧑‍🌾';
const safeAvatar = value => AVATARS.has(value) ? value : DEFAULT_AVATAR;

// phase: lobby -> night -> day -> night ... -> over
let players = [];      // { id, socketId, name, avatar, role, isAlive, disconnected, potions }
let phase = 'lobby';
let day = 0;
let votes = {};
let votingOpen = false;
let night = null;
let lastProtected = null;
let winner = null;
let emptyTimer = null;
let chatHistory = [];
let runoff = null;
let skipDayVotes = {};
let startVoteVotes = {};
let settings = {
    hideDeadRoles: true,
    mode: 'auto', // 'auto' | 'manual'
    gmId: null,
    roles: { villager: true, seer: true, guard: true, witch: true, hunter: true }
};

const alive = () => players.filter(p => p.isAlive && !isGM(p));
const wolves = () => alive().filter(p => p.role === 'Ma S?i');
const findPlayer = id => players.find(p => p.id === id);
const bySocket = sid => players.find(p => p.socketId === sid);
const isHost = p => !!p && players.length > 0 && players[0].id === p.id;
const isManualMode = () => settings.mode === 'manual';
const gmPlayer = () => (isManualMode() && settings.gmId) ? findPlayer(settings.gmId) : null;
const isGM = p => !!p && ((isManualMode() && settings.gmId === p.id) || p.role === 'Quản trò');
const gamePlayers = () => players.filter(p => !isGM(p));
const aliveGame = () => gamePlayers().filter(p => p.isAlive);

const RATE = new Map(); // socketId:event -> { count, ts }
function allowRate(socketId, key, limit, windowMs) {
    const now = Date.now();
    const k = socketId + ':' + key;
    const rec = RATE.get(k) || { count: 0, ts: now };
    if (now - rec.ts > windowMs) { rec.count = 0; rec.ts = now; }
    rec.count++;
    RATE.set(k, rec);
    return rec.count <= limit;
}
function cleanName(v) {
    return String(v || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
}
function cleanText(v, maxLen) {
    return String(v || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}
function safeId(v) {
    const id = String(v || '').trim();
    return /^[a-zA-Z0-9_-]{1,64}$/.test(id) ? id : null;
}

const publicPlayer = p => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar || DEFAULT_AVATAR,
    isAlive: p.isAlive,
    disconnected: p.disconnected,
    isHost: isHost(p),
    isGM: isGM(p),
    role: (phase === 'over' || (!p.isAlive && !settings.hideDeadRoles) || isGM(p)) ? p.role : undefined
});

function emitPlayers() {
    io.emit('updatePlayerList', players.map(publicPlayer));
}

function emitGM() {
    const gm = gmPlayer() || players.find(p => p.role === 'Quản trò');
    if (!gm || !gm.socketId) return;
    io.to(gm.socketId).emit('gmRoster', players.map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar || DEFAULT_AVATAR,
        isAlive: p.isAlive,
        disconnected: p.disconnected,
        isHost: isHost(p),
        isGM: isGM(p),
        role: p.role || null
    })));
}

function emitState() {
    io.emit('gameState', {
        phase, day, winner,
        lastProtectedName: findPlayer(lastProtected) ? findPlayer(lastProtected).name : null,
        settings,
        mode: settings.mode,
        gmId: settings.gmId || null,
        gmName: gmPlayer() ? gmPlayer().name : null
    });
    emitPlayers();
    emitGM();
}

function sendPotionStatus(witch) {
    if (witch && witch.socketId) io.to(witch.socketId).emit('potionStatus', { ...witch.potions });
}

function pushChat(entry) {
    chatHistory.push(entry);
    if (chatHistory.length > 80) chatHistory.shift();
}

function sendChatHistory(socket, p) {
    const history = chatHistory.filter(m =>
        m.channel === 'day' || (m.channel === 'wolf' && p && p.role === 'Ma S?i' && p.isAlive));
    socket.emit('chatHistory', history);
}

function clearEmptyTimer() {
    if (emptyTimer) { clearTimeout(emptyTimer); emptyTimer = null; }
}

// Ván bỏ dở mà không còn ai ở lại thì mở lại phòng sau 60 giây.
function hardReset() {
    clearEmptyTimer();
    chatHistory = [];
    runoff = null;
    players = [];
    phase = 'lobby';
    day = 0;
    votes = {};
    votingOpen = false;
    night = null;
    lastProtected = null;
    winner = null;
    skipDayVotes = {};
    startVoteVotes = {};
    settings.mode = 'auto';
    settings.gmId = null;
    emitState();
}

function scheduleEmptyReset() {
    clearEmptyTimer();
    if (players.length && players.every(p => p.disconnected)) {
        emptyTimer = setTimeout(hardReset, 20000);
    }
}

function buildRoles(count) {
    const wolfCount = count <= 6 ? 1 : count <= 10 ? 2 : count <= 12 ? 3 : 4;
    const roles = Array(wolfCount).fill('Ma S?i');
    const r = (settings && settings.roles) || {};
    const can = (key, min) => r[key] !== false && count >= min;
    if (can('seer', 4)) roles.push('Ti?n tri');
    if (can('guard', 5)) roles.push('B?o v?');
    if (can('witch', 9)) roles.push('Ph? th?y');
    if (can('hunter', 11)) roles.push('Th? s?n');
    const villagerEnabled = r.villager !== false;
    while (roles.length < count) {
        if (villagerEnabled) {
            roles.push('D?n th??ng');
        } else {
            // Fill with enabled special roles when villagers are disabled
            const extras = [];
            if (r.seer !== false) extras.push('Ti?n tri');
            if (r.guard !== false) extras.push('B?o v?');
            if (r.witch !== false) extras.push('Ph? th?y');
            if (r.hunter !== false) extras.push('Th? s?n');
            if (extras.length === 0) roles.push('D?n th??ng');
            else roles.push(extras[(roles.length - wolfCount) % extras.length]);
        }
    }
    return roles;
}

function checkWin() {
    const wolfCount = wolves().length;
    const villagerCount = alive().length - wolfCount;
    if (wolfCount === 0) return 'Dân làng';
    if (wolfCount >= villagerCount) return 'Ma S?i';
    return null;
}

function endGame(result) {
    winner = result;
    phase = 'over';
    votingOpen = false;
    runoff = null;
    io.emit('gameOver', {
        winner,
        roles: players.map(p => ({
            name: p.name,
            avatar: p.avatar || DEFAULT_AVATAR,
            role: p.role,
            isHost: isHost(p)
        }))
    });
    emitState();
}

function killPlayer(p, reason) {
    if (!p || !p.isAlive) return;
    p.isAlive = false;
    io.emit('playerDied', { name: p.name, role: settings.hideDeadRoles ? null : p.role, reason });

    if (isHost(p)) {
        const next = players.find(x => x !== p && x.isAlive && !x.disconnected && x.socketId);
        if (next) {
            // Giữ người chết trong danh sách để lộ bài; chỉ đưa người sống lên đầu.
            players.splice(players.indexOf(next), 1);
            players.unshift(next);
            io.to(next.socketId).emit('hostChanged');
            io.emit('updatePlayerList', players.map(publicPlayer));
        }
    }
}

// Kiểm tra điều kiện thắng rồi mới chuyển pha tiếp theo.
function afterDeaths(next) {
    const result = checkWin();
    if (result) { endGame(result); return; }
    next();
}

function sendHunterStatus(hunter) {
    if (!hunter || !hunter.socketId) return;
    io.to(hunter.socketId).emit('hunterStatus', {
        bullets: hunter.bullets,
        readyDay: hunter.nextShotDay,
        canShoot: hunter.bullets > 0 && day >= hunter.nextShotDay
    });
}

function nightProgress() {
    const actors = players.filter(p => p.isAlive && NIGHT_ORDER.includes(p.role));
    const done = actors.filter(p => night.done[p.id]).length;
    io.emit('nightProgress', { done, total: actors.length });
}

function emitNightStep() {
    if (!night || phase !== 'night') return;
    const role = night.order[night.step] || null;
    const total = night.order.length;
    const nextRole = night.order[night.step + 1];
    io.emit('nightStep', {
        role,
        index: total ? night.step + 1 : 0,
        total,
        label: !total || night.step >= total - 1
            ? 'Giải quyết đêm'
            : `Tiếp: ${nextRole}`
    });
}

// Gửi cho Phù thủy biết nạn nhân dự kiến sau mỗi phiếu của bầy sói.
function updateWitchVictim() {
    if (!night || phase !== 'night') return;
    const witch = players.find(p => p.isAlive && p.role === 'Ph? th?y');
    if (!witch) return;
    const counts = {};
    Object.values(night.wolfVotes).forEach(t => { counts[t] = (counts[t] || 0) + 1; });
    let max = 0, targetId = null;
    for (const id in counts) {
        if (counts[id] > max) { max = counts[id]; targetId = id; }
    }
    const victim = findPlayer(targetId);
    if (witch.socketId) {
        io.to(witch.socketId).emit('witchVictim', { name: victim ? victim.name : null });
    }
}

function resolveNight() {
    if (phase !== 'night' || !night) return;

    // 1. Bầy sói: đa số phiếu. Ngang phiếu thì không ai bị cắn.
    const counts = {};
    Object.values(night.wolfVotes).forEach(t => { counts[t] = (counts[t] || 0) + 1; });
    let max = 0, targetId = null;
    for (const id in counts) {
        if (counts[id] > max) { max = counts[id]; targetId = id; }
    }
    let victim = findPlayer(targetId);

    // 2. Bảo vệ: nếu trùng nạn nhân thì cắn hỏng.
    if (victim && night.protect === victim.id) victim = null;

    // 3. Phù thủy cứu nạn nhân trước khi cắn; đầu độc áp dụng sau khi sói cắn.
    const witch = players.find(p => p.isAlive && p.role === 'Ph? th?y');
    let poisoned = null;
    if (witch && night.witch) {
        if (night.witch.type === 'save' && victim && witch.potions.save) {
            witch.potions.save = false;
            victim = null;
        }
        if (night.witch.type === 'kill') {
            const target = findPlayer(night.witch.target);
            if (target && target.isAlive && witch.potions.kill) {
                witch.potions.kill = false;
                poisoned = target;
            }
        }
    }

    if (night.protect) lastProtected = night.protect;
    if (victim) killPlayer(victim, 'bị Ma Sói cắn');
    if (poisoned && poisoned.isAlive) killPlayer(poisoned, 'bị Phù thủy đầu độc');
    const shot = findPlayer(night.hunterShot);
    if (shot && shot.isAlive) killPlayer(shot, 'bị Thợ săn bắn hạ');

    afterDeaths(() => {
        phase = 'day';
        night = null;
        skipDayVotes = {};
        startVoteVotes = {};
        io.emit('nightSummary', { victim: victim ? victim.name : null, noKill: !!max });
        sendPotionStatus(players.find(p => p.isAlive && p.role === 'Ph? th?y'));
        sendHunterStatus(players.find(p => p.role === 'Th? s?n'));
        emitState();
    });
}

function openVoting(candidates, isRunoff) {
    votes = {};
    votingOpen = true;
    startVoteVotes = {};
    runoff = isRunoff ? { candidates: candidates.map(p => p.id) } : null;
    io.emit('startVoting', {
        players: candidates.map(p => ({ id: p.id, name: p.name, avatar: p.avatar })),
        runoff: isRunoff
    });
}

// Chuyển sang phase đêm tiếp theo (sau khi một ngày/vòng phiếu kết thúc).
function beginNextNight() {
    day++;
    phase = 'night';
    night = {
        wolfVotes: {}, protect: null, seer: null, witch: null, hunterShot: null, done: {},
        step: 0,
        order: NIGHT_ORDER.filter(r => players.some(p => p.isAlive && p.role === r)),
        skipVotes: {}
    };
    votes = {};
    votingOpen = false;
    startVoteVotes = {};
    skipDayVotes = {};
    runoff = null;
    emitState();
    nightProgress();
    emitNightStep();
}

function resolveVote(auto) {
    votingOpen = false;
    if (auto) alive().forEach(p => { if (!votes[p.id]) votes[p.id] = '__blank__'; });

    const tally = {};
    Object.entries(votes).forEach(([voterId, target]) => {
        if (target === '__blank__') return;
        const targetPlayer = findPlayer(target);
        if (!targetPlayer) return;
        const row = tally[target] || (tally[target] = {
            name: targetPlayer.name, avatar: targetPlayer.avatar, voters: []
        });
        const voter = findPlayer(voterId);
        row.voters.push(voter ? voter.name : '?');
    });

    let max = 0, top = [];
    Object.entries(tally).forEach(([id, row]) => {
        if (row.voters.length > max) { max = row.voters.length; top = [id]; }
        else if (row.voters.length === max) top.push(id);
    });

    const wasRunoff = !!runoff;
    runoff = null;
    const tallyRows = Object.values(tally);

    // Vòng đầu ngang phiếu: chạy phiếu phụ giữa các ứng viên, không treo ai ngay.
    if (!wasRunoff && top.length > 1 && max > 0) {
        const candidates = top.map(id => findPlayer(id)).filter(Boolean);
        io.emit('voteResult', {
            name: null, role: null, lynched: false, runoff: true,
            tally: tallyRows, candidates: candidates.map(p => p.name)
        });
        openVoting(candidates, true);
        return;
    }

    const victim = top.length === 1 ? findPlayer(top[0]) : null;
    if (victim && victim.isAlive) {
        killPlayer(victim, 'bị treo cổ');
        io.emit('voteResult', {
            name: victim.name, role: settings.hideDeadRoles ? null : victim.role, lynched: true,
            runoff: wasRunoff, tally: tallyRows
        });
    } else {
        io.emit('voteResult', {
            name: null, role: null, lynched: false,
            runoff: wasRunoff, tally: tallyRows
        });
    }

    afterDeaths(() => {
        beginNextNight();
    });
}

function playerFromSocket(socket) {
    return bySocket(socket.id);
}

function requireHost(socket) {
    const p = playerFromSocket(socket);
    return p && isHost(p);
}

io.on('connection', (socket) => {
    socket.on('join', (data) => {
        if (!allowRate(socket.id, 'join', 10, 10000)) return;
        const rawName = typeof data === 'string' ? data : (data && data.name);
        const name = cleanName(rawName);
        const id = safeId(data && typeof data === 'object' ? data.id : null);
        const avatar = safeAvatar(data && typeof data === 'object' ? data.avatar : null);
        if (!name || !id) {
            socket.emit('errorMsg', 'Thi?u t?n ho?c m? ng??i ch?i.');
            return;
        }

        clearEmptyTimer();
        const existing = findPlayer(id);
        if (existing) {
            // K?t n?i l?i: kh?i ph?c tr?ng th?i.
            existing.socketId = socket.id;
            existing.disconnected = false;
            existing.name = name;
            existing.avatar = avatar;
            if (existing.role) socket.emit('roleAssigned', existing.role);
            if (isGM(existing)) emitGM();
            sendPotionStatus(existing);
            sendHunterStatus(existing);
            sendChatHistory(socket, existing);
            emitPlayers();
            emitState();
            if (phase === 'night' && existing.isAlive) {
                emitNightStep();
                updateWitchVictim();
                if (existing.role === 'Ma S?i') {
                    socket.emit('wolfCompanions', wolves().map(w => ({ id: w.id, name: w.name })));
                }
                if (existing.role === 'Th? s?n') sendHunterStatus(existing);
            }
            return;
        }

        if (phase !== 'lobby') {
            if (players.filter(p => !p.disconnected).length < 3) hardReset();
            else {
                socket.emit('errorMsg', 'V?n ch?i ?ang di?n ra. H?y ch? ch? ph?ng k?t th?c ho?c th? l?i sau.');
                return;
            }
        }
        if (players.length >= 15) {
            socket.emit('errorMsg', 'Ph?ng ?? ??y (t?i ?a 15 ng??i).');
            return;
        }

        players.push({
            id,
            socketId: socket.id,
            name,
            avatar,
            role: null,
            isAlive: true,
            disconnected: false,
            potions: { save: true, kill: true },
            bullets: 0
        });
        sendChatHistory(socket, players[players.length - 1]);
        emitPlayers();
        emitState();
    });
    socket.on('startGame', () => {
        if (!allowRate(socket.id, 'startGame', 5, 5000)) return;
        if (!requireHost(socket)) {
            socket.emit('errorMsg', 'Chỉ chủ phòng mới có quyền bắt đầu trò chơi!');
            return;
        }
        if (phase !== 'lobby') return;
        const gm = isManualMode() ? gmPlayer() : null;
        if (isManualMode() && !gm) {
            socket.emit('errorMsg', 'Chế độ quản trò thủ công: hãy chọn người làm Quản trò trước khi bắt đầu.');
            return;
        }
        const playable = isManualMode() ? players.filter(p => p.id !== settings.gmId) : players.slice();
        if (playable.length < 3) {
            socket.emit('errorMsg', 'Cần ít nhất 3 người chơi (không tính Quản trò) để bắt đầu!');
            return;
        }

        let roles = buildRoles(playable.length);
        for (let i = roles.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [roles[i], roles[j]] = [roles[j], roles[i]];
        }

        players.forEach(p => {
            p.role = null;
            p.isAlive = true;
            p.potions = { save: true, kill: true };
            p.bullets = 0;
        });

        playable.forEach((p, i) => {
            p.role = roles[i] || 'D?n th??ng';
            p.isAlive = true;
            p.potions = { save: true, kill: true };
            p.bullets = p.role === 'Th? s?n' ? 4 : 0;
        });

        if (gm) {
            gm.role = 'Quản trò';
            gm.isAlive = false;
            gm.potions = { save: false, kill: false };
            gm.bullets = 0;
        }

        votes = {};
        votingOpen = false;
        lastProtected = null;
        winner = null;
        runoff = null;
        chatHistory = [];
        day = 1;
        phase = 'day';
        night = null;
        skipDayVotes = {};

        players.forEach(p => { if (p.socketId) io.to(p.socketId).emit('roleAssigned', p.role); });
        wolves().forEach(w => {
            if (w.socketId) io.to(w.socketId).emit('wolfCompanions', wolves().map(x => ({ id: x.id, name: x.name })));
        });
        emitState();
        if (gm && gm.socketId) {
            io.to(gm.socketId).emit('gmRoster', players.map(pp => ({
                id: pp.id, name: pp.name, avatar: pp.avatar || DEFAULT_AVATAR,
                isAlive: pp.isAlive, disconnected: pp.disconnected, isHost: isHost(pp), isGM: isGM(pp), role: pp.role || null
            })));
        }
        beginNextNight();
    });

    socket.on('endNight', () => {
        if (!allowRate(socket.id, 'endNight', 10, 2000)) return;
        const p = playerFromSocket(socket);
        if (!p || phase !== 'night' || !night || !p.isAlive) return;

        // Đã hết lượt tất cả vai trò có chức năng: bất kỳ ai còn sống cũng có thể kết thúc đêm.
        if (night.step >= night.order.length) {
            resolveNight();
            return;
        }

        // Chỉ chủ phòng hoặc Quản trò có thể bứt nhanh sang lượt tiếp theo.
        const gmActor = playerFromSocket(socket);
        if (!requireHost(socket) && !isGM(gmActor)) {
            socket.emit('errorMsg', `Chưa đến lượt kết thúc đêm. Đang chờ ${night.order[night.step]}.`);
            return;
        }

        console.log('Advancing night step to:', night.step + 1);
        night.step++;
        updateWitchVictim();
        emitNightStep();
        nightProgress();
    });

    // --- Trò chuyện trong ván ---
    // --- Tr? chuy?n trong v?n ---
    socket.on('chat', (payload) => {
        if (!allowRate(socket.id, 'chat', 8, 3000)) return;
        const p = playerFromSocket(socket);
        if (!p || !p.isAlive || !payload || typeof payload !== 'object') return;
        const text = cleanText(payload.text, 200);
        const channel = payload.channel === 'wolf' ? 'wolf' : (payload.channel === 'day' ? 'day' : null);
        if (!text || !channel) return;
        if (channel === 'day' && phase === 'day') {
            const msg = { channel, day, name: p.name, avatar: p.avatar || DEFAULT_AVATAR, text };
            pushChat(msg);
            io.emit('chatMessage', msg);
        } else if (channel === 'wolf' && phase === 'night' && p.role === 'Ma S?i') {
            const msg = { channel, day, name: p.name, avatar: p.avatar || DEFAULT_AVATAR, text };
            pushChat(msg);
            wolves().forEach(w => { if (w.socketId) io.to(w.socketId).emit('chatMessage', msg); });
        }
    });

    // --- Ban ngày ---
    socket.on('startVoting', () => {
        if (!allowRate(socket.id, 'startVoting', 5, 2000)) return;
        const p = playerFromSocket(socket);
        if (!p || phase !== 'day' || votingOpen) return;
        if (isGM(p)) {
            startVoteVotes = {};
            openVoting(alive(), false);
            return;
        }
        if (!p.isAlive) return;
        startVoteVotes[p.id] = true;
        io.emit('startVoteProgress', { count: Object.keys(startVoteVotes).length, total: alive().length });
        if (Object.keys(startVoteVotes).length === alive().length) {
            startVoteVotes = {};
            openVoting(alive(), false);
        }
    });

    socket.on('submitVote', (targetId) => {
        if (!allowRate(socket.id, 'submitVote', 10, 2000)) return;
        const voter = playerFromSocket(socket);
        if (!voter || phase !== 'day' || !votingOpen || !voter.isAlive) return;
        if (votes[voter.id]) return;
        if (targetId !== '__blank__') {
            const target = findPlayer(targetId);
            if (!target || !target.isAlive || target.id === voter.id) return;
            if (runoff && !runoff.candidates.includes(targetId)) return;
        }
        votes[voter.id] = targetId === '__blank__' ? '__blank__' : targetId;

        io.emit('voteProgress', { count: Object.keys(votes).length, total: alive().length });
        if (Object.keys(votes).length === alive().length) resolveVote(false);
    });

    // Người không có mặt trong ván cũ có thể mở phòng mới nếu ván đó bị bỏ dở.
    socket.on('forceReset', () => {
        if (!allowRate(socket.id, 'forceReset', 3, 10000)) return;
        const p = playerFromSocket(socket);
        if (p && phase !== 'lobby') return;
        hardReset();
    });

    socket.on('updateSettings', (patch) => {
        if (!allowRate(socket.id, 'updateSettings', 10, 2000)) return;
        if (!requireHost(socket) || phase !== 'lobby') return;
        if (!patch || typeof patch !== 'object') return;
        if (typeof patch.hideDeadRoles === 'boolean') settings.hideDeadRoles = patch.hideDeadRoles;
        if (patch.mode === 'auto' || patch.mode === 'manual') {
            settings.mode = patch.mode;
            if (settings.mode === 'auto') settings.gmId = null;
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'gmId')) {
            const gid = patch.gmId ? safeId(patch.gmId) : null;
            const target = gid ? findPlayer(gid) : null;
            settings.gmId = target ? target.id : null;
        }
        if (patch.roles && typeof patch.roles === 'object') {
            const r = patch.roles;
            if (typeof r.villager === 'boolean') settings.roles.villager = r.villager;
            if (typeof r.seer === 'boolean') settings.roles.seer = r.seer;
            if (typeof r.guard === 'boolean') settings.roles.guard = r.guard;
            if (typeof r.witch === 'boolean') settings.roles.witch = r.witch;
            if (typeof r.hunter === 'boolean') settings.roles.hunter = r.hunter;
            const anySpecial = settings.roles.seer || settings.roles.guard || settings.roles.witch || settings.roles.hunter;
            if (!settings.roles.villager && !anySpecial) settings.roles.villager = true;
        }
        if (settings.mode === 'manual' && settings.gmId && !findPlayer(settings.gmId)) settings.gmId = null;
        emitState();
    });

    socket.on('resetToLobby', () => {
        if (!allowRate(socket.id, 'resetToLobby', 3, 5000)) return;
        if (!requireHost(socket) || phase !== 'over') return;
        chatHistory = [];
        runoff = null;
        phase = 'lobby';
        votes = {};
        votingOpen = false;
        night = null;
        lastProtected = null;
        winner = null;
        day = 0;
                players.forEach(p => {
            p.role = null;
            p.isAlive = true;
            p.potions = { save: true, kill: true };
            p.bullets = 0;
        });
        emitState();
    });

    // GM manual controls
    socket.on('gmCommand', (cmd) => {
        if (!allowRate(socket.id, 'gmCommand', 20, 3000)) return;
        const p = playerFromSocket(socket);
        if (!p || !(isGM(p) || p.role === 'Quản trò')) return;
        const action = cmd && cmd.action;
        if (action === 'nextStep' && phase === 'night' && night) {
            if (night.step < night.order.length) {
                night.step++;
                updateWitchVictim();
                emitNightStep();
                nightProgress();
            } else {
                resolveNight();
            }
        } else if (action === 'resolveNight' && phase === 'night' && night) {
            resolveNight();
        } else if (action === 'startVoting' && phase === 'day' && !votingOpen) {
            startVoteVotes = {};
            openVoting(alive(), false);
        } else if (action === 'skipToNight' && phase === 'day' && !votingOpen) {
            skipDayVotes = {};
            beginNextNight();
        } else if (action === 'revealRoles') {
            // emit directly to requester too
        }
        // always refresh GM roster after command
        socket.emit('gmRoster', players.map(pp => ({
            id: pp.id, name: pp.name, avatar: pp.avatar || DEFAULT_AVATAR,
            isAlive: pp.isAlive, disconnected: pp.disconnected, isHost: isHost(pp), isGM: isGM(pp), role: pp.role || null
        })));
    });

    socket.on('disconnect', () => {
        for (const k of Array.from(RATE.keys())) { if (k.startsWith(socket.id + ':')) RATE.delete(k); }
        const p = bySocket(socket.id);
        if (!p) return;
        if (phase === 'lobby') {
            // Ở phòng chờ chưa có ván chơi: rớt mạng thì bỏ chỗ, không để tồn đọng.
            players = players.filter(x => x.id !== p.id);
            emitPlayers();
            return;
        }
        p.socketId = null;
        p.disconnected = true;
        emitPlayers();
        scheduleEmptyReset();

        // Host is fixed by player id (first player). Do not auto-transfer host.
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, '0.0.0.0', () => {
    console.log(`Phòng chờ đã mở tại cổng ${PORT}`);
});
