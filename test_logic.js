const EventEmitter = require('events');

// Mocking server state
let players = [
    { id: '1', name: 'A', isAlive: true },
    { id: '2', name: 'B', isAlive: true },
    { id: '3', name: 'C', isAlive: true }
];
let votes = {};

// Mocking the voting logic from server.js
function submitVote(voterId, targetId) {
    votes[voterId] = targetId;
    console.log(`Vote received: ${voterId} voted for ${targetId}`);
    
    if (Object.keys(votes).length === players.filter(p => p.isAlive).length) {
        console.log("All votes submitted. Calculating results...");
        
        let counts = {};
        Object.values(votes).forEach(target => {
            counts[target] = (counts[target] || 0) + 1;
        });
        
        let maxVotes = 0;
        let votedOut = null;
        for (let id in counts) {
            if (counts[id] > maxVotes) {
                maxVotes = counts[id];
                votedOut = id;
            }
        }
        
        const victim = players.find(p => p.id === votedOut);
        if (victim) victim.isAlive = false;
        
        console.log(`Victim: ${victim ? victim.name : "None"}`);
        console.log("Players remaining:", players.filter(p => p.isAlive));
    }
}

// Simulation
submitVote('1', '2'); // A votes for B
submitVote('2', '2'); // B votes for B
submitVote('3', '1'); // C votes for A

// Expected: B gets 2 votes, A gets 1. B should be victim.
