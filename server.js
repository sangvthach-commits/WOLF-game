const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.use(express.static(path.join(__dirname, 'public')));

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
let hunterPending = null;
let continueAfterHunter = null;
let lastProtected = null;
let winner = null;
let emptyTimer = null;

const alive = () => players.filter(p => p.isAlive);
const wolves = () => alive().filter(p => p.role === 'Ma Sói');
const findPlayer = id => players.find(p => p.id === id);
const bySocket = sid => players.find(p => p.socketId === sid);
const isHost = p => !!p && players.length > 0 && players[0].id === p.id;
const publicPlayer = p => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar || DEFAULT_AVATAR,
    isAlive: p.isAlive,
    disconnected: p.disconnected,
    isHost: isHost(p),
    role: (!p.isAlive || phase === 'over') ? p.role : undefined
});

function emitPlayers() {
    io.emit('updatePlayerList', players.map(publicPlayer));
}

function emitState() {
    io.emit('gameState', { phase, day, winner });
    emitPlayers();
}

function clearEmptyTimer() {
    if (emptyTimer) { clearTimeout(emptyTimer); emptyTimer = null; }
}

// Ván bỏ dở mà không còn ai ở lại thì mở lại phòng sau 60 giây.
function hardReset() {
    clearEmptyTimer();
    players = [];
    phase = 'lobby';
    day = 0;
    votes = {};
    votingOpen = false;
    night = null;
    hunterPending = null;
    continueAfterHunter = null;
    lastProtected = null;
    winner = null;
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
    const roles = Array(wolfCount).fill('Ma Sói');
    if (count >= 4) roles.push('Tiên tri');
    if (count >= 5) roles.push('Bảo vệ');
    if (count >= 9) roles.push('Phù thủy');
    if (count >= 11) roles.push('Thợ săn');
    while (roles.length < count) roles.push('Dân thường');
    return roles;
}

function checkWin() {
    const wolfCount = wolves().length;
    const villagerCount = alive().length - wolfCount;
    if (wolfCount === 0) return 'Dân làng';
    if (wolfCount >= villagerCount) return 'Ma Sói';
    return null;
}

function endGame(result) {
    winner = result;
    phase = 'over';
    votingOpen = false;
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
    io.emit('playerDied', { name: p.name, role: p.role, reason });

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
    if (p.role === 'Thợ săn') {
        hunterPending = { shooter: p, reason };
    }
}

// Chuyển tiếp sau khi xử lý tử vong: ưu tiên cú bắn của Thợ săn, rồi mới kiểm tra thắng/thua.
function afterDeaths(next) {
    const result = checkWin();
    if (result) { endGame(result); return; }
    if (hunterPending) {
        io.emit('hunterWaiting', { name: hunterPending.shooter.name });
        if (hunterPending.shooter.socketId) {
            io.to(hunterPending.shooter.socketId).emit('hunterPrompt', { reason: hunterPending.reason });
        }
        continueAfterHunter = next;
        return;
    }
    next();
}

function resumeAfterHunter() {
    const next = continueAfterHunter;
    hunterPending = null;
    continueAfterHunter = null;
    if (!next) return;
    const result = checkWin();
    if (result) { endGame(result); return; }
    next();
}

function nightProgress() {
    const roles = ['Ma Sói', 'Tiên tri', 'Bảo vệ', 'Phù thủy'];
    const actors = players.filter(p => p.isAlive && roles.includes(p.role));
    const done = actors.filter(p => night.done[p.id]).length;
    io.emit('nightProgress', { done, total: actors.length });
}

// Gửi cho Phù thủy biết nạn nhân dự kiến sau mỗi phiếu của bầy sói.
function updateWitchVictim() {
    if (!night || phase !== 'night') return;
    const witch = players.find(p => p.isAlive && p.role === 'Phù thủy');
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

    // 3. Phù thủy: mỗi bình dùng 1 lần/ván, tối đa 1 bình/đêm.
    const witch = players.find(p => p.isAlive && p.role === 'Phù thủy');
    if (witch && night.witch) {
        if (night.witch.type === 'save' && victim && witch.potions.save) {
            witch.potions.save = false;
            victim = null;
        }
        if (night.witch.type === 'kill') {
            const poisoned = findPlayer(night.witch.target);
            if (poisoned && poisoned.isAlive && witch.potions.kill) {
                witch.potions.kill = false;
                killPlayer(poisoned, 'bị Phù thủy đầu độc');
            }
        }
    }

    if (night.protect) lastProtected = night.protect;
    if (victim) killPlayer(victim, 'bị Ma Sói cắn');

    afterDeaths(() => {
        phase = 'day';
        night = null;
        io.emit('nightSummary', { victim: victim ? victim.name : null, noKill: !!max });
        emitState();
    });
}

function resolveVote() {
    votingOpen = false;
    let counts = {};
    Object.values(votes).forEach(t => { if (t !== '__blank__') counts[t] = (counts[t] || 0) + 1; });
    let max = 0, top = [];
    for (const id in counts) {
        if (counts[id] > max) { max = counts[id]; top = [id]; }
        else if (counts[id] === max) top.push(id);
    }
    // Ngang phiếu hoặc chỉ có phiếu trắng => không ai bị treo.
    const victim = top.length === 1 ? findPlayer(top[0]) : null;
    if (victim && victim.isAlive) {
        killPlayer(victim, 'bị treo cổ');
        io.emit('voteResult', { name: victim.name, role: victim.role, lynched: true });
    } else {
        io.emit('voteResult', { name: null, role: null, lynched: false });
    }

    afterDeaths(() => {
        day++;
        phase = 'night';
        night = { wolfVotes: {}, protect: null, seer: null, witch: null, done: {} };
        votes = {};
        emitState();
        nightProgress();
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
        const name = typeof data === 'string' ? data : (data && data.name);
        const id = data && typeof data === 'object' && data.id ? String(data.id) : null;
        if (!name || !id) {
            socket.emit('errorMsg', 'Thiếu tên hoặc mã người chơi.');
            return;
        }

        clearEmptyTimer();
        const existing = findPlayer(id);
        if (existing) {
            // Kết nối lại (điện thoại khóa màn hình / rớt mạng): khôi phục đúng chỗ.
            existing.socketId = socket.id;
            existing.disconnected = false;
            existing.name = String(name).slice(0, 16);
            existing.avatar = safeAvatar(data && data.avatar);
            if (existing.role) socket.emit('roleAssigned', existing.role);
            emitPlayers();
            emitState();
            if (phase === 'night' && existing.isAlive) {
                if (existing.role === 'Ma Sói') {
                    socket.emit('wolfCompanions', wolves().map(w => ({ id: w.id, name: w.name })));
                }
                if (hunterPending && hunterPending.shooter.id === existing.id) {
                    socket.emit('hunterPrompt', { reason: hunterPending.reason });
                }
            }
            return;
        }

        if (phase !== 'lobby') {
            // Dưới 3 người còn kết nối thì không chơi được nữa: mở phòng mới ngay.
            if (players.filter(p => !p.disconnected).length < 3) hardReset();
            else {
                socket.emit('errorMsg', 'Ván chơi đang diễn ra. Hãy chờ chủ phòng kết thúc hoặc thử lại sau 20 giây.');
                return;
            }
        }
        if (players.length >= 15) {
            socket.emit('errorMsg', 'Phòng đã đầy (tối đa 15 người).');
            return;
        }

        players.push({
            id,
            socketId: socket.id,
            name: String(name).slice(0, 16),
            avatar: safeAvatar(data && data.avatar),
            role: null,
            isAlive: true,
            disconnected: false,
            potions: { save: true, kill: true }
        });
        emitPlayers();
    });

    socket.on('startGame', () => {
        if (!requireHost(socket)) {
            socket.emit('errorMsg', 'Chỉ chủ phòng mới có quyền bắt đầu trò chơi!');
            return;
        }
        if (phase !== 'lobby') return;
        if (players.length < 3) {
            socket.emit('errorMsg', 'Cần ít nhất 3 người chơi để bắt đầu!');
            return;
        }

        let roles = buildRoles(players.length);
        for (let i = roles.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [roles[i], roles[j]] = [roles[j], roles[i]];
        }
        players.forEach((p, i) => {
            p.role = roles[i] || 'Dân thường';
            p.isAlive = true;
            p.potions = { save: true, kill: true };
        });

        votes = {};
        votingOpen = false;
        hunterPending = null;
        continueAfterHunter = null;
        lastProtected = null;
        winner = null;
        day = 1;
        phase = 'night';
        night = { wolfVotes: {}, protect: null, seer: null, witch: null, done: {} };

        players.forEach(p => {
            if (p.socketId) io.to(p.socketId).emit('roleAssigned', p.role);
        });
        wolves().forEach(w => {
            if (w.socketId) io.to(w.socketId).emit('wolfCompanions', wolves().map(x => ({ id: x.id, name: x.name })));
        });
        emitState();
        nightProgress();
    });

    // --- Hành động ban đêm ---
    socket.on('nightAction', (action) => {
        const p = playerFromSocket(socket);
        if (!p || phase !== 'night' || !night || !p.isAlive) return;
        const target = action && action.target ? findPlayer(action.target) : null;
        const type = action && action.type;

        if (type === 'wolf' && p.role === 'Ma Sói' && target && target.isAlive && target.role !== 'Ma Sói') {
            night.wolfVotes[p.id] = target.id;
            night.done[p.id] = true;
            updateWitchVictim();
        } else if (type === 'seer' && p.role === 'Tiên tri' && target && target.isAlive && target.id !== p.id) {
            night.seer = target.id;
            night.done[p.id] = true;
            socket.emit('seerResult', { name: target.name, isWolf: target.role === 'Ma Sói' });
        } else if (type === 'protect' && p.role === 'Bảo vệ' && target && target.isAlive) {
            if (lastProtected && target.id === lastProtected) {
                socket.emit('errorMsg', 'Không được bảo vệ cùng người hai đêm liên tiếp.');
                return;
            }
            night.protect = target.id;
            night.done[p.id] = true;
        } else if (type === 'witch' && p.role === 'Phù thủy') {
            const choice = action.choice;
            if (choice === 'save' && p.potions.save) {
                night.witch = { type: 'save' };
                night.done[p.id] = true;
            } else if (choice === 'kill' && target && target.isAlive && target.id !== p.id && p.potions.kill) {
                night.witch = { type: 'kill', target: target.id };
                night.done[p.id] = true;
            } else if (choice === 'skip') {
                night.witch = null;
                night.done[p.id] = true;
            }
        } else if (type === 'skip') {
            night.done[p.id] = true;
        }
        nightProgress();
    });

    socket.on('endNight', () => {
        if (!requireHost(socket) || phase !== 'night') return;
        resolveNight();
    });

    // --- Thợ săn bắn sau khi chết ---
    socket.on('hunterShoot', (targetId) => {
        if (!hunterPending) return;
        const shooter = hunterPending.shooter;
        if (shooter.socketId !== socket.id) return;
        const target = findPlayer(targetId);
        if (target && target.isAlive && target.id !== shooter.id) {
            killPlayer(target, 'bị Thợ săn bắn hạ');
        }
        resumeAfterHunter();
    });

    socket.on('skipHunterShot', () => {
        if (!hunterPending) return;
        const p = playerFromSocket(socket);
        if (!p || (!isHost(p) && p.id !== hunterPending.shooter.id)) return;
        resumeAfterHunter();
    });

    // --- Ban ngày ---
    socket.on('startVoting', () => {
        if (!requireHost(socket) || phase !== 'day' || votingOpen) return;
        votes = {};
        votingOpen = true;
        io.emit('startVoting', alive().map(p => ({ id: p.id, name: p.name })));
    });

    socket.on('submitVote', (targetId) => {
        const voter = playerFromSocket(socket);
        if (!voter || phase !== 'day' || !votingOpen || !voter.isAlive) return;
        if (votes[voter.id]) return;
        if (targetId !== '__blank__') {
            const target = findPlayer(targetId);
            if (!target || !target.isAlive || target.id === voter.id) return;
        }
        votes[voter.id] = targetId === '__blank__' ? '__blank__' : targetId;

        if (Object.keys(votes).length === alive().length) resolveVote();
    });

    // Người không có mặt trong ván cũ có thể mở phòng mới nếu ván đó bị bỏ dở.
    socket.on('forceReset', () => {
        const p = playerFromSocket(socket);
        if (p && phase !== 'lobby') return;
        hardReset();
    });

    socket.on('resetToLobby', () => {
        if (!requireHost(socket) || phase !== 'over') return;
        phase = 'lobby';
        votes = {};
        votingOpen = false;
        night = null;
        hunterPending = null;
        continueAfterHunter = null;
        lastProtected = null;
        winner = null;
        day = 0;
        players.forEach(p => {
            p.role = null;
            p.isAlive = true;
            p.potions = { save: true, kill: true };
        });
        emitState();
    });

    socket.on('disconnect', () => {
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

        if (isHost(p)) {
            const next = players.find(x => !x.disconnected && x.id !== p.id);
            if (next) {
                players.splice(players.indexOf(next), 1);
                players.unshift(next);
                io.to(next.socketId).emit('hostChanged');
                emitPlayers();
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, '0.0.0.0', () => {
    console.log(`Phòng chờ đã mở tại cổng ${PORT}`);
});
