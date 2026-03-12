/**
 * NFC Card Battle Game
 * A Single Page Application using Vanilla JS, HTML, and the Web NFC API.
 */

/* --- DATA MODEL --- */
class Hero {
    constructor(name = "New Hero") {
        this.id = crypto.randomUUID(); // Persistent software ID
        this.hwId = null; // Physical NFC Tag Serial Number
        this.name = name;
        // Default image from a generative avatar service
        this.image = `https://api.dicebear.com/8.x/bottts/svg?seed=${this.id}`;
        this.stats = { hp: 20, maxHp: 20, atk: 5, def: 2 };
        this.moves = {
            attack: "Power Punch",
            defend: "Guard Up",
            heal: "First Aid"
        };
    }
}

/* --- GLOBAL APP STATE & CORE LOGIC --- */
const app = {
    library: [],
    currentView: 'deck',
    p1HeroId: null,
    p2HeroId: null,
    nfcReader: null,

    init() {
        this.loadLibrary();
        this.renderLibrary();
        this.initNFC();
        
        if (this.library.length === 0) {
            // Create a default hero if the library is empty
            const firstHero = new Hero("Starter Bot");
            this.library.push(firstHero);
            this.saveLibrary();
            this.renderLibrary();
        }
        lab.refreshUI(); // Set initial lab view
    },

    loadLibrary() {
        const data = localStorage.getItem('nfcHeroLibrary');
        if (data) {
            this.library = JSON.parse(data);
        }
    },

    saveLibrary() {
        localStorage.setItem('nfcHeroLibrary', JSON.stringify(this.library));
        this.renderLibrary();
    },

    switchView(viewName) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        const newView = document.getElementById(`view-${viewName}`);
        newView.classList.add('active');
        // Special handling for fullscreen arena
        document.body.style.overflow = viewName === 'arena' ? 'hidden' : '';
        this.currentView = viewName;
        
        if (viewName === 'lab') {
            lab.refreshUI();
        }
    },

    /* --- DECK VIEW LOGIC --- */
    renderLibrary() {
        const grid = document.getElementById('library-grid');
        grid.innerHTML = '';
        this.library.forEach(hero => {
            const card = document.createElement('div');
            card.className = 'card';
            const isInSlot = hero.id === this.p1HeroId || hero.id === this.p2HeroId;
            if (isInSlot) {
                card.classList.add('in-slot');
            }
            
            card.innerHTML = `
                <img src="${hero.image}" alt="${hero.name}">
                <strong>${hero.name}</strong>
                <small>ATK:${hero.stats.atk} | DEF:${hero.stats.def}</small>
            `;
            card.onclick = () => this.handleGridClick(hero.id);
            grid.appendChild(card);
        });
        this.updateSlotUI();
    },

    handleGridClick(heroId) {
        // If hero is already in a slot, remove it
        if (this.p1HeroId === heroId) {
            this.p1HeroId = null;
        } else if (this.p2HeroId === heroId) {
            this.p2HeroId = null;
        }
        // Else, add to the first available slot
        else if (!this.p1HeroId) {
            this.p1HeroId = heroId;
        } else if (!this.p2HeroId) {
            this.p2HeroId = heroId;
        }
        this.renderLibrary();
    },

    handleSlotClick(slotNum) {
        if (slotNum === 1) this.p1HeroId = null;
        if (slotNum === 2) this.p2HeroId = null;
        this.renderLibrary();
    },

    updateSlotUI() {
        const update = (slotId, heroId) => {
            const el = document.getElementById(slotId);
            const content = el.querySelector('.content');
            const hero = this.library.find(h => h.id === heroId);
            if (hero) {
                el.classList.add('filled');
                content.innerHTML = `<img src="${hero.image}" alt="${hero.name}"><br>${hero.name}`;
            } else {
                el.classList.remove('filled');
                content.innerHTML = 'Empty';
            }
        };
        update('slot-p1', this.p1HeroId);
        update('slot-p2', this.p2HeroId);
        document.getElementById('btn-fight').disabled = !(this.p1HeroId && this.p2HeroId);
    },

    startBattle() {
        if (!this.p1HeroId || !this.p2HeroId) return;
        const hero1 = this.library.find(h => h.id === this.p1HeroId);
        const hero2 = this.library.find(h => h.id === this.p2HeroId);
        this.switchView('arena');
        battle.init(hero1, hero2);
    },

    /* --- NFC MECHANICS --- */
    async initNFC() {
        const nfcStatus = document.getElementById('nfc-status');
        if (!("NDEFReader" in window)) {
            nfcStatus.textContent = "NFC Not Supported on this device/browser.";
            return;
        }
        
        try {
            this.nfcReader = new NDEFReader();
            await this.nfcReader.scan();
            nfcStatus.textContent = "NFC Active: Ready to Scan";
            
            this.nfcReader.onreading = event => {
                const serialNumber = event.serialNumber;
                this.handleNfcScan(serialNumber);
            };
            this.nfcReader.onreadingerror = () => {
                nfcStatus.textContent = "Error reading NFC tag.";
            };
        } catch (error) {
            nfcStatus.textContent = `NFC Error: ${error.message}`;
        }
    },

    handleNfcScan(serialNumber) {
        console.log(`NFC Tag Scanned. Serial: ${serialNumber}`);
        
        // Mode 1: Identify (Deck View)
        if (this.currentView === 'deck') {
            const foundHero = this.library.find(h => h.hwId === serialNumber);
            if (foundHero) {
                this.handleGridClick(foundHero.id);
                alert(`Scanned: ${foundHero.name}. Added to Arena.`);
            } else {
                alert("Unknown Tag. Go to the Lab to link it to a hero.");
            }
        } 
        // Mode 2: Link (Lab View)
        else if (this.currentView === 'lab' && lab.isWaitingForTag) {
            lab.completeLink(serialNumber);
        }
    }
};

/* --- LAB (EDITOR) VIEW LOGIC --- */
const lab = {
    currentIndex: 0,
    isWaitingForTag: false,

    refreshUI() {
        if (app.library.length === 0) return;
        const hero = app.library[this.currentIndex];
        if (!hero) return;

        document.getElementById('lab-counter').textContent = `${this.currentIndex + 1} / ${app.library.length}`;
        
        document.getElementById('edit-name').value = hero.name;
        document.getElementById('edit-url').value = hero.image;
        document.getElementById('edit-img').src = hero.image;
        document.getElementById('edit-hp').value = hero.stats.hp;
        document.getElementById('edit-maxhp').value = hero.stats.maxHp;
        document.getElementById('edit-atk').value = hero.stats.atk;
        document.getElementById('edit-def').value = hero.stats.def;
        document.getElementById('edit-move1').value = hero.moves.attack;
        document.getElementById('edit-move2').value = hero.moves.defend;
        document.getElementById('edit-move3').value = hero.moves.heal;
        
        const hwidEl = document.getElementById('edit-hwid');
        hwidEl.textContent = hero.hwId ? `Linked: ${hero.hwId}` : "No Tag Linked";
        hwidEl.style.color = hero.hwId ? 'var(--accent-color)' : '#aaa';
    },

    saveChanges() {
        const hero = app.library[this.currentIndex];
        hero.name = document.getElementById('edit-name').value;
        hero.image = document.getElementById('edit-url').value;
        hero.stats.hp = parseInt(document.getElementById('edit-hp').value) || 0;
        hero.stats.maxHp = parseInt(document.getElementById('edit-maxhp').value) || 0;
        hero.stats.atk = parseInt(document.getElementById('edit-atk').value) || 0;
        hero.stats.def = parseInt(document.getElementById('edit-def').value) || 0;
        hero.moves.attack = document.getElementById('edit-move1').value;
        hero.moves.defend = document.getElementById('edit-move2').value;
        hero.moves.heal = document.getElementById('edit-move3').value;
        
        app.saveLibrary();
        alert(`${hero.name} saved!`);
        this.refreshUI();
    },

    nextHero() {
        if (this.currentIndex < app.library.length - 1) {
            this.currentIndex++;
            this.refreshUI();
        }
    },
    
    prevHero() {
        if (this.currentIndex > 0) {
            this.currentIndex--;
            this.refreshUI();
        }
    },

    createHero() {
        const newHero = new Hero(`Hero #${app.library.length + 1}`);
        app.library.push(newHero);
        this.currentIndex = app.library.length - 1;
        app.saveLibrary();
        this.refreshUI();
    },

    cloneHero() {
        if (app.library.length === 0) return;
        const original = app.library[this.currentIndex];
        const clone = JSON.parse(JSON.stringify(original)); // Deep copy
        clone.id = crypto.randomUUID(); // New unique software ID
        clone.hwId = null; // Clones must be linked to a new tag
        clone.name += " (Clone)";
        app.library.push(clone);
        this.currentIndex = app.library.length - 1;
        app.saveLibrary();
        this.refreshUI();
    },

    deleteHero() {
        if (app.library.length === 0) return;
        if (!confirm(`Are you sure you want to delete ${app.library[this.currentIndex].name}?`)) return;
        
        app.library.splice(this.currentIndex, 1);
        if (this.currentIndex >= app.library.length) {
            this.currentIndex = Math.max(0, app.library.length - 1);
        }
        app.saveLibrary();
        
        if (app.library.length === 0) {
            // Handle empty library case
            document.getElementById('lab-editor').style.display = 'none';
        } else {
            this.refreshUI();
        }
    },

    linkNfc() {
        this.isWaitingForTag = true;
        const hwidEl = document.getElementById('edit-hwid');
        hwidEl.textContent = "Waiting for NFC Tag...";
        hwidEl.style.color = 'var(--nfc-color)';
    },

    completeLink(serialNumber) {
        if (!this.isWaitingForTag) return;
        app.library[this.currentIndex].hwId = serialNumber;
        this.isWaitingForTag = false;
        app.saveLibrary();
        this.refreshUI();
        alert("Tag linked successfully!");
    },

    exportData() {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(app.library, null, 2));
        const dl = document.createElement('a');
        dl.setAttribute("href", dataStr);
        dl.setAttribute("download", "nfc-heroes.json");
        dl.click();
    },

    importData(input) {
        const file = input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const importedLibrary = JSON.parse(e.target.result);
                if (Array.isArray(importedLibrary)) {
                    app.library = importedLibrary;
                    app.saveLibrary();
                    this.currentIndex = 0;
                    this.refreshUI();
                    alert("Library imported successfully!");
                } else {
                    alert("Invalid JSON format. Expected an array of heroes.");
                }
            } catch(err) { 
                alert("Error parsing JSON file.");
            }
        };
        reader.readAsText(file);
    }
};

/* --- BATTLE (ARENA) VIEW LOGIC --- */
const battle = {
    turn: 1, // Player 1 or 2
    p1: null,
    p2: null,
    logEl: null,

    init(hero1, hero2) {
        // Create deep copies for the battle instance to not mutate original library objects
        this.p1 = this.createCombatant(hero1);
        this.p2 = this.createCombatant(hero2);
        this.logEl = document.getElementById('battle-log');
        this.turn = 1;
        
        this.log(`Battle begins: ${this.p1.name} vs ${this.p2.name}!`);
        this.renderBattleState();
        this.updateMoveButtons();
    },

    createCombatant(hero) {
        return {
            ...JSON.parse(JSON.stringify(hero)), // Deep copy of hero data
            currentHp: hero.stats.hp,
            status: { poison: false } // Status effects object
        };
    },

    renderBattleState() {
        const updateUI = (combatant, elementId) => {
            const el = document.getElementById(elementId);
            el.querySelector('.name').textContent = combatant.name;
            el.querySelector('.battle-img').src = combatant.image;
            
            const hpPercent = Math.max(0, (combatant.currentHp / combatant.stats.maxHp) * 100);
            el.querySelector('.hp-fill').style.width = `${hpPercent}%`;
            
            el.querySelector('.status-effects').textContent = combatant.status.poison ? "☠️ POISONED" : "";
            
            el.classList.toggle('active-turn', (this.turn === 1 && elementId === 'battle-p1') || (this.turn === 2 && elementId === 'battle-p2'));
        };
        updateUI(this.p1, 'battle-p1');
        updateUI(this.p2, 'battle-p2');
    },

    updateMoveButtons() {
        const controls = document.getElementById('battle-controls');
        controls.innerHTML = '';
        const actor = this.turn === 1 ? this.p1 : this.p2;

        const moves = [
            { name: actor.moves.attack, action: () => this.performMove('attack') },
            { name: actor.moves.defend, action: () => this.performMove('defend') },
            { name: actor.moves.heal, action: () => this.performMove('heal') },
            { name: "Hostile Takeover", action: () => this.performMove('takeover') },
            { name: "Wealth Buff", action: () => this.performMove('wealth') }
        ];

        moves.forEach(move => {
            const btn = document.createElement('button');
            btn.textContent = move.name;
            btn.onclick = move.action;
            controls.appendChild(btn);
        });
    },

    performMove(type) {
        document.getElementById('battle-controls').innerHTML = '<p>Executing move...</p>'; // Disable buttons during move
        
        const actor = this.turn === 1 ? this.p1 : this.p2;
        const target = this.turn === 1 ? this.p2 : this.p1;
        const targetElId = this.turn === 1 ? 'battle-p2' : 'battle-p1';

        // --- Start of Turn Effects ---
        if (actor.status.poison) {
            const poisonDmg = Math.floor(Math.random() * 2) + 1; // 1-2 damage
            actor.currentHp -= poisonDmg;
            this.log(`${actor.name} takes ${poisonDmg} poison damage!`);
            this.renderBattleState();
            if (this.checkWinCondition()) return;
        }

        // --- Execute Move ---
        switch (type) {
            case 'attack':
                const damage = Math.max(1, actor.stats.atk - target.stats.def);
                target.currentHp -= damage;
                this.log(`${actor.name}'s ${actor.moves.attack} hits for ${damage} damage!`);
                this.animateHit(targetElId);
                break;
            case 'defend':
                actor.stats.def += 1;
                this.log(`${actor.name} uses ${actor.moves.defend}. DEF increased by 1!`);
                break;
            case 'heal':
                const healAmount = 5;
                actor.currentHp = Math.min(actor.stats.maxHp, actor.currentHp + healAmount);
                this.log(`${actor.name} uses ${actor.moves.heal}, recovering ${healAmount} HP.`);
                break;
            case 'takeover':
                if (Math.random() <= 0.7) { // 70% success
                    target.status.poison = true;
                    this.log(`Success! ${target.name} is now poisoned.`);
                } else {
                    this.log("Hostile Takeover failed!");
                }
                break;
            case 'wealth':
                if (Math.random() <= 0.9) { // 90% success
                    const boost = Math.floor(Math.random() * 3) + 1; // 1-3 ATK
                    actor.stats.atk += boost;
                    this.log(`Wealth Buff! ${actor.name}'s ATK increased by ${boost}.`);
                } else {
                    actor.stats.atk = 0;
                    this.log(`Market Crash! ${actor.name}'s ATK dropped to 0!`);
                }
                break;
        }

        // --- End of Turn ---
        this.renderBattleState();
        if (this.checkWinCondition()) return;

        this.turn = this.turn === 1 ? 2 : 1;
        setTimeout(() => {
            const nextActor = this.turn === 1 ? this.p1 : this.p2;
            this.log(`It's ${nextActor.name}'s turn.`);
            this.renderBattleState();
            this.updateMoveButtons();
        }, 1500); // Delay for turn transition
    },

    animateHit(elementId) {
        const el = document.getElementById(elementId);
        el.classList.add('shake');
        setTimeout(() => el.classList.remove('shake'), 400);
    },

    checkWinCondition() {
        if (this.p1.currentHp <= 0) {
            this.endBattle(`${this.p2.name} is victorious!`);
            return true;
        }
        if (this.p2.currentHp <= 0) {
            this.endBattle(`${this.p1.name} is victorious!`);
            return true;
        }
        return false;
    },

    log(message) {
        this.logEl.textContent = message;
        console.log(`Battle Log: ${message}`);
    },

    endBattle(message) {
        if (message) {
            this.log(message);
            setTimeout(() => {
                alert(message);
                app.switchView('deck');
            }, 1000);
        } else {
            // Surrender case
            app.switchView('deck');
        }
    }
};

// Initialize the application once the DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
