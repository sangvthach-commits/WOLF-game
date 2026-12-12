function renderNightPanel() {
    const panel = $('nightPanel');
    if (gamePhase !== 'night' && gamePhase !== 'day') { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    const box = $('nightButtons');
    box.innerHTML = '';
    const others = aliveCache.filter(p => p.id !== myId);
    
    if (nightStepRole && myRole !== nightStepRole) {
        $('nightTitle').textContent = 'ĐANG CHỜ LƯỢT';
        $('nightHint').textContent = `Đang chờ ${nightStepRole} trong đêm nay...`;
        return;
    }
    
    if (myRole === 'Ma Sói') {
        $('nightTitle').textContent = 'ĐÊM NÀY — AI CHẾT?';
        $('nightHint').textContent = 'Bầy sói cùng chọn một nạn nhân. Ngang phiếu thì không ai bị cắn.';
        const targets = others.filter(p => !wolfIds.has(p.id));
        if (!targets.length) box.textContent = 'Không còn ai ngoài bầy sói.';
        targets.forEach(p => box.appendChild(actionRow(`Cắn ${p.name}`, () => nightAction('wolf', p.id))));
        box.appendChild(actionRow('Bỏ qua', () => nightAction('wolf', null, 'skip')));
    } else if (myRole === 'Tiên tri') {
        $('nightTitle').textContent = 'SOI CHIẾU';
        $('nightHint').textContent = 'Chọn một người để biết họ là Sói hay Người. Chỉ bạn thấy kết quả.';
        others.forEach(p => box.appendChild(actionRow(`Soi ${p.name}`, () => nightAction('seer', p.id))));
        box.appendChild(actionRow('Bỏ qua', () => nightAction('seer', null, 'skip')));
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
        box.appendChild(actionRow('Bỏ qua', () => nightAction('protect', null, 'skip')));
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
        // During daytime, show sleep button for anyone to end night
        if (gamePhase === 'day') {
            $('nightTitle').textContent = 'ĐÊM ĐÃ XUỐNG';
            $('nightHint').textContent = 'Chủ phòng có thể kết thúc đêm ngay. Người chơi khác không cần làm gì.';
            const button = document.createElement('button');
            button.className = 'action-btn w-full py-3 rounded-xl text-sm';
            button.textContent = 'Kết thúc đêm → Ban ngày';
            button.onclick = () => {
                socket.emit('endNight');
                showBanner('Chủ phòng đã kết thúc đêm', 'gold');
            };
            box.appendChild(button);
        } else {
            $('nightTitle').textContent = 'ĐÊM ĐÃ XUỐNG';
            $('nightHint').textContent = 'Không có năng lực ban đêm. Hãy chờ chủ phòng kết thúc đêm.';
            panel.classList.add('hidden');
        }
    }
}