const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.use(express.static(path.join(__dirname, 'public')));

let players = []; 
let votes = {};

io.on('connection', (socket) => {
    socket.on('join', (name) => {
        socket.username = name;
        players.push({ id: socket.id, name: name, isAlive: true });
        io.emit('updatePlayerList', players);
    });

    socket.on('startGame', () => {
        if (players.length === 0 || players[0].id !== socket.id) {
            socket.emit('errorMsg', 'Chỉ chủ phòng mới có quyền bắt đầu trò chơi!');
            return;
        }

        const count = players.length;
        if (count < 3) {
            socket.emit('errorMsg', 'Cần ít nhất 3 người chơi để bắt đầu!');
            return;
        }

        let roles = [];
        if (count <= 4) {
            roles = ['Ma Sói', 'Tiên tri', 'Dân thường', 'Dân thường'];
        } else if (count <= 7) {
            roles = ['Ma Sói', 'Ma Sói', 'Tiên tri', 'Bảo vệ', 'Dân thường', 'Dân thường', 'Dân thường'];
        } else if (count <= 10) {
            roles = ['Ma Sói', 'Ma Sói', 'Ma Sói', 'Tiên tri', 'Bảo vệ', 'Phù thủy', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường'];
        } else {
            roles = ['Ma Sói', 'Ma Sói', 'Ma Sói', 'Tiên tri', 'Bảo vệ', 'Phù thủy', 'Thợ săn', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường', 'Dân thường'];
        }

        roles = roles.slice(0, count);

        // Trộn vai trò
        for (let i = roles.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [roles[i], roles[j]] = [roles[j], roles[i]];
        }

        players.forEach((player, index) => {
            player.role = roles[index] || 'Dân thường';
            io.to(player.id).emit('roleAssigned', player.role);
        });
        io.emit('gameStarted');
    });

    socket.on('startVoting', () => {
        votes = {};
        const alivePlayers = players.filter(p => p.isAlive);
        io.emit('startVoting', alivePlayers);
    });

    socket.on('submitVote', (targetId) => {
        const voterId = socket.id;
        console.log(`Vote received from ${voterId} for target ${targetId}`);
        
        // Xử lý phiếu trắng (__blank__)
        if (targetId === '__blank__') {
            votes[voterId] = '__blank__';
        } else {
            votes[voterId] = targetId;
        }
        
        console.log(`Total votes: ${Object.keys(votes).length} / ${players.filter(p => p.isAlive).length}`);
        
        if (Object.keys(votes).length === players.filter(p => p.isAlive).length) {
            // Đếm phiếu cho từng người chơi (bỏ qua __blank__)
            let counts = {};
            Object.values(votes).forEach(target => {
                if (target !== '__blank__') {
                    counts[target] = (counts[target] || 0) + 1;
                }
            });
            
            // Đếm số phiếu trắng
            const blankCount = votes['__blank__'] ? Object.values(votes).filter(v => v === '__blank__').length : 0;
            
            // Quyết định: Nếu phiếu trắng nhiều hơn hoặc bằng phiếu cao nhất của ai, thì không treo cổ ai
            let maxVotes = 0;
            let votedOut = null;
            for (let id in counts) {
                if (counts[id] > maxVotes) {
                    maxVotes = counts[id];
                    votedOut = id;
                }
            }
            
            // Nếu phiếu trắng >= phiếu cao nhất, không ai bị treo cổ
            if (blankCount >= maxVotes) {
                votedOut = null;
            }
            
            const victim = players.find(p => p.id === votedOut);
            if (victim) victim.isAlive = false;
            console.log(`Voting finished. Victim: ${victim ? victim.name : "Không ai (hoặc phiếu trắng >= cao nhất)"}`);
            io.emit('voteResult', victim ? victim.name : "Không ai (phiếu trắng hoặc hoà)");
        }
    });

    socket.on('disconnect', () => {
        players = players.filter(p => p.id !== socket.id);
        io.emit('updatePlayerList', players);
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, '0.0.0.0', () => {
    console.log(`Phòng chờ đã mở tại cổng ${PORT}`);
});