const socket = io();

const roleDetails = {
    'Ma Sói': {
        icon: '🐺',
        desc: 'Mỗi đêm cùng đồng bọn thảo luận và chọn tiêu diệt 1 người chơi. Ban ngày giả làm dân làng để tránh bị nghi ngờ.',
        cardClass: 'role-card-werewolf',
        titleColor: 'text-[var(--blood-bright)]',
        badgeText: 'PHE SÓI',
        badgeColor: 'bg-[var(--blood)]/20 text-[var(--blood-bright)] border-[var(--blood)]/30'
    },
    'Tiên tri': {
        icon: '🔮',
        desc: 'Mỗi đêm được phép kiểm tra danh tính của 1 người chơi để biết họ là Sói hay Người.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/30'
    },
    'Bảo vệ': {
        icon: '🛡️',
        desc: 'Mỗi đêm chọn bảo vệ 1 người (có thể là chính mình) khỏi bị Ma Sói cắn.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/30'
    },
    'Phù thủy': {
        icon: '🧪',
        desc: 'Sở hữu 2 bình thuốc (Cứu và Giết). Mỗi bình chỉ dùng được 1 lần duy nhất trong cả ván chơi.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/30'
    },
    'Thợ săn': {
        icon: '🏹',
        desc: 'Nếu không may chết, bạn được quyền kéo theo (bắn hạ) ngay lập tức 1 người chơi khác.',
        cardClass: 'role-card-special',
        titleColor: 'text-[var(--gold)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/30'
    },
    'Dân thường': {
        icon: '🧑‍🌾',
        desc: 'Không có năng lực ban đêm. Lắng nghe thật kỹ các cuộc thảo luận ban ngày để cùng mọi người tìm ra Ma Sói.',
        cardClass: 'role-card-villager',
        titleColor: 'text-[var(--ink)]',
        badgeText: 'PHE DÂN LÀNG',
        badgeColor: 'bg-[var(--border)] text-[var(--muted)] border-[var(--border)]'
    }
};

let mySocketId = null;

function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function joinGame() {
    const name = document.getElementById('username').value.trim();
    if (name) {
        socket.emit('join', name);
        switchScreen('screen-lobby');
    } else {
        alert('Vui lòng nhập tên của bạn!');
    }
}

function startGame() {
    socket.emit('startGame');
}

function startVoting() {
    socket.emit('startVoting');
}

function submitVote(targetId) {
    socket.emit('submitVote', targetId);
    document.getElementById('votingArea').classList.add('hidden');
}

socket.on('connect', () => {
    mySocketId = socket.id;
});

socket.on('updatePlayerList', (players) => {
    const list = document.getElementById('playerList');
    const count = document.getElementById('playerCount');
    list.innerHTML = '';
    count.textContent = `${players.length}/15`;

    players.forEach((p, index) => {
        const isHost = index === 0;
        const isMe = p.id === mySocketId;
        const li = document.createElement('li');
        li.className = `player-item px-4 py-3 flex items-center justify-between ${isMe ? 'ring-1 ring-inset ring-[var(--blood)]' : ''}`;
        
        const hostBadge = isHost 
            ? `<span class="badge-host px-2 py-0.5 rounded">CHỦ PHÒNG</span>` 
            : '';
        const meBadge = isMe 
            ? `<span class="text-[10px] font-bold uppercase tracking-wider text-[var(--blood)] ml-2">(NGƯỜI)</span>` 
            : '';

        li.innerHTML = `
            <span class="font-medium text-sm ${isMe ? 'text-[var(--blood-bright)]' : 'text-[var(--ink)]'}">${p.name}${meBadge}</span>
            ${hostBadge}
        `;
        list.appendChild(li);
    });

    // Host Controls
    const btnStart = document.getElementById('btnStartGame');
    const waitText = document.getElementById('waitText');
    
    if (players.length > 0 && players[0].id === mySocketId) {
        btnStart.classList.remove('hidden');
        waitText.classList.add('hidden');
    } else {
        btnStart.classList.add('hidden');
        waitText.classList.remove('hidden');
    }
});

socket.on('errorMsg', (msg) => {
    alert(msg);
});

socket.on('roleAssigned', (role) => {
    switchScreen('screen-game');
    renderRoleCard(role);
});

socket.on('gameStarted', () => {
    document.getElementById('btnDayVote').classList.remove('hidden');
});

socket.on('startVoting', (alivePlayers) => {
    const area = document.getElementById('votingArea');
    const container = document.getElementById('voteButtons');
    container.innerHTML = '';
    
    alivePlayers.forEach(p => {
        if (p.id === mySocketId) return; // Không cho tự vote mình (tuỳ luật, nhưng thường không tự treo mình)
        const btn = document.createElement('button');
        btn.className = 'vote-btn px-4 py-3 rounded-xl text-sm font-medium truncate';
        btn.textContent = p.name;
        btn.onclick = () => submitVote(p.id);
        container.appendChild(btn);
    });
    area.classList.remove('hidden');
});

socket.on('voteResult', (name) => {
    alert(`Kết quả: ${name} bị treo cổ.`);
});

function renderRoleCard(role) {
    const info = roleDetails[role] || roleDetails['Dân thường'];
    const card = document.getElementById('roleCard');
    const iconEl = document.getElementById('roleIcon');
    const titleEl = document.getElementById('roleTitle');
    const descEl = document.getElementById('roleDesc');
    const badgeEl = document.getElementById('roleBadge');
    const hostAccent = document.getElementById('hostAccent');

    // Reset classes
    card.className = 'relative rounded-3xl p-6 md:p-8 text-center role-reveal overflow-hidden';
    card.style.background = "linear-gradient(160deg, #0D0D0D 0%, #050505 100%)";
    
    // Apply specific card class for border animation
    card.classList.add(info.cardClass);

    iconEl.textContent = info.icon;
    titleEl.textContent = role;
    titleEl.className = `font-display text-3xl md:text-4xl font-black tracking-wider uppercase ${info.titleColor} drop-shadow-[0_0_10px_rgba(139,0,0,0.3)]`;
    descEl.textContent = info.desc;
    
    badgeEl.textContent = info.badgeText;
    badgeEl.className = `inline-block px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full ${info.badgeColor}`;

    // Show gold accent if host (we don't know here, but server could send it. For now, skip or detect via player list logic)
    // We'll assume the host gets a special visual if they are the first player. 
    // Since we don't have that info here easily, we skip host accent on card for now.
    hostAccent.classList.add('hidden');
}