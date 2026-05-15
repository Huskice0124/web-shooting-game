const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = 800;
canvas.height = 600;

// --- 預載本地圖片 ---
const playerImg = new Image();
let playerImgLoaded = false;
playerImg.onload = () => { playerImgLoaded = true; };
playerImg.src = 'images/player.png'; 

const bossImg = new Image();
let bossImgLoaded = false;
bossImg.onload = () => { bossImgLoaded = true; };
bossImg.src = 'images/boss.png'; 

// --- 全域變數 ---
let currentPlayerName = "宇宙勇者"; 
let score = 0, graze = 0, gameState = 'menu';
let lives = 5; 

let frameCount = 0, globalTimer = 0; 
let currentStage = 1, stageTimer = 0;
let keys = {};

let player = null, bullets = [], enemyBullets = [], enemies = [], items = [], effects = [], boss = null;

const PLAYER_SPEED = 5;
const PLAYER_SLOW_SPEED = 2;
const GRAZE_DISTANCE = 25;

// --- 【防呆機制】動態新增 UI 元素 ---
const statsDiv = document.querySelector('.stats');
if (statsDiv) {
    if (!document.getElementById('powerDisplay')) {
        const powerDiv = document.createElement('div');
        powerDiv.style.color = '#ff5555';
        powerDiv.innerHTML = `POWER: <span id="powerDisplay">1</span>`;
        statsDiv.appendChild(powerDiv);
    }
    if (!document.getElementById('stageDisplay')) {
        const stageDiv = document.createElement('div');
        stageDiv.style.color = '#55ffff';
        stageDiv.innerHTML = `STAGE: <span id="stageDisplay">1</span>`;
        statsDiv.appendChild(stageDiv);
    }
    if (!document.getElementById('skillDisplay')) {
        const skillDiv = document.createElement('div');
        skillDiv.style.color = '#aaffaa';
        skillDiv.innerHTML = `SKILL: <span id="skillDisplay">READY (Space)</span>`;
        statsDiv.appendChild(skillDiv);
    }
}

// --- API 串接功能 (排行榜) ---
async function loadLeaderboard() {
    try {
        let response = await fetch('api.php');
        let data = await response.json();
        
        let html = '';
        if (data && data.length > 0) {
            data.forEach((row, index) => {
                let color = index === 0 ? 'gold' : (index === 1 ? 'silver' : (index === 2 ? '#cd7f32' : 'white'));
                html += `<li style="display: flex; justify-content: space-between; margin-bottom: 8px; color: ${color}; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
                    <span>#${index + 1} ${row.player_name}</span>
                </li>`;
            });
        }
        const listEl = document.getElementById('leaderboard-list');
        if(listEl) listEl.innerHTML = html || '<li style="text-align:center; color: #aaa;">尚無挑戰者紀錄</li>';
    } catch (error) {
        const listEl = document.getElementById('leaderboard-list');
        if(listEl) listEl.innerHTML = '<li style="text-align:center; color: #ff5555;">無法連線至 API</li>';
        console.error("Leaderboard fetch error:", error);
    }
}

async function submitScoreToDB() {
    if (score <= 0) return; 
    try {
        await fetch('api.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: currentPlayerName,
                score: score,
                stage: currentStage
            })
        });
        loadLeaderboard();
    } catch (error) {
        console.error("Score submission error:", error);
    }
}

// --- 遊戲類別與邏輯 ---
class Player {
    constructor() {
        this.x = 100; this.y = 300;
        this.r = 4; 
        this.shootTimer = 0;
        this.power = 1;
        this.invincibility = 0;
        this.skillActiveTimer = 0;   
        this.skillCooldownTimer = 0; 
    }
    update() {
        if (this.invincibility > 0) this.invincibility--;
        if (this.skillActiveTimer > 0) this.skillActiveTimer--;
        if (this.skillCooldownTimer > 0) this.skillCooldownTimer--;

        if (keys['Space'] && this.skillCooldownTimer <= 0) {
            this.skillActiveTimer = 300; 
            this.skillCooldownTimer = 540; 
            effects.push({x: this.x, y: this.y, life: 30, type: 'skill_activate'});
        }

        const slow = keys['ShiftLeft'];
        const speed = slow ? PLAYER_SLOW_SPEED : PLAYER_SPEED;
        
        if (keys['ArrowUp'] && this.y > 20) this.y -= speed;
        if (keys['ArrowDown'] && this.y < canvas.height - 20) this.y += speed;
        if (keys['ArrowLeft'] && this.x > 20) this.x -= speed;
        if (keys['ArrowRight'] && this.x < canvas.width - 20) this.x += speed;

        if (keys['KeyZ'] && this.shootTimer <= 0) {
            this.shoot(slow);
            this.shootTimer = 5;
        }
        if (this.shootTimer > 0) this.shootTimer--;
    }
    draw() {
        ctx.save();
        if (this.invincibility % 6 < 3) {
            if (this.skillActiveTimer > 0) {
                ctx.beginPath(); ctx.arc(this.x, this.y, 35, 0, Math.PI*2);
                ctx.fillStyle = 'rgba(255, 0, 255, 0.3)'; ctx.fill();
            }

            if (playerImgLoaded) {
                ctx.drawImage(playerImg, this.x - 20, this.y - 20, 40, 40);
            } else {
                ctx.fillStyle = 'cyan'; ctx.beginPath();
                ctx.moveTo(this.x + 15, this.y); ctx.lineTo(this.x - 10, this.y - 12); ctx.lineTo(this.x - 10, this.y + 12); ctx.fill();
            }

            ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI*2); ctx.fill();
            
            if (keys['ShiftLeft']) {
                ctx.strokeStyle = 'red'; ctx.lineWidth = 2; 
            } else {
                ctx.strokeStyle = 'rgba(255, 0, 0, 0.6)'; ctx.lineWidth = 1; 
            }
            ctx.stroke();
        }
        ctx.restore();
    }
    shoot(slow) {
        const spread = slow ? 0 : 0.12;
        bullets.push(new Bullet(this.x + 20, this.y, 14, 0));
        if (this.power >= 2) { bullets.push(new Bullet(this.x + 15, this.y - 12, 14, -spread)); bullets.push(new Bullet(this.x + 15, this.y + 12, 14, spread)); }
        if (this.power >= 3) { bullets.push(new Bullet(this.x + 10, this.y - 24, 14, -spread * 2)); bullets.push(new Bullet(this.x + 10, this.y + 24, 14, spread * 2)); }
        if (this.power >= 4) { bullets.push(new Bullet(this.x + 5, this.y - 36, 14, -spread * 3)); bullets.push(new Bullet(this.x + 5, this.y + 36, 14, spread * 3)); }
        if (this.power >= 5) { bullets.push(new Bullet(this.x, this.y - 48, 14, -spread * 4)); bullets.push(new Bullet(this.x, this.y + 48, 14, spread * 4)); }

        if (this.skillActiveTimer > 0) {
            bullets.push(new Bullet(this.x + 20, this.y, 18, 0, '#ff00ff'));
            bullets.push(new Bullet(this.x + 10, this.y - 10, 18, -0.25, '#ff00ff'));
            bullets.push(new Bullet(this.x + 10, this.y + 10, 18, 0.25, '#ff00ff'));
        }
    }
}

class Item {
    constructor(x, y, type) { this.x = x; this.y = y; this.type = type; this.vy = 1.5; this.vx = -0.5; this.r = 12; }
    update() { this.y += this.vy; this.x += this.vx; }
    draw() {
        ctx.save();
        ctx.fillStyle = this.type === 'power' ? '#ff3333' : '#33ff33';
        ctx.shadowBlur = 10; ctx.shadowColor = ctx.fillStyle;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = 'white'; ctx.shadowBlur = 0; ctx.font = 'bold 14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(this.type === 'power' ? 'P' : '1UP', this.x, this.y);
        ctx.restore();
    }
}

class Bullet {
    constructor(x, y, v, angle, color = '#00ffff') { this.x = x; this.y = y; this.v = v; this.angle = angle; this.color = color; }
    update() { this.x += this.v * Math.cos(this.angle); this.y += this.v * Math.sin(this.angle); }
    draw() { ctx.fillStyle = this.color; ctx.shadowBlur = 8; ctx.shadowColor = this.color; ctx.fillRect(this.x, this.y - 2, 12, 4); ctx.shadowBlur = 0; }
}

class Enemy {
    constructor(x, y, type) {
        this.x = x; this.y = y; this.type = type;
        this.hp = type === 'mid' ? 20 + currentStage * 5 : 4 + currentStage;
        this.speed = type === 'mid' ? 1.5 : 3.2;
        this.timer = 0;
    }
    update() {
        this.x -= this.speed; this.timer++;
        const shootRate = Math.max(20, 50 - currentStage * 5); 
        if (this.type === 'mid' && this.timer % shootRate === 0) {
            for(let i=0; i<10; i++) enemyBullets.push(new EnemyBullet(this.x, this.y, 2.5 + currentStage*0.2, (Math.PI*2/10)*i, 6, '#ffaa00'));
        }
    }
    draw() {
        ctx.fillStyle = this.type === 'mid' ? '#ff4400' : '#ffff00'; ctx.beginPath();
        ctx.moveTo(this.x - 15, this.y); ctx.lineTo(this.x + 12, this.y - 14); ctx.lineTo(this.x + 12, this.y + 14); ctx.fill();
    }
}

class EnemyBullet {
    constructor(x, y, v, angle, r, color) { this.x = x; this.y = y; this.v = v; this.angle = angle; this.r = r; this.color = color; this.grazed = false; }
    update() { this.x += this.v * Math.cos(this.angle); this.y += this.v * Math.sin(this.angle); }
    draw() {
        ctx.fillStyle = this.color; ctx.shadowBlur = 5; ctx.shadowColor = 'white';
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = 'white'; ctx.lineWidth = 1; ctx.stroke(); ctx.shadowBlur = 0;
    }
}

class Boss {
    constructor(stage) {
        this.x = 900; this.y = 300; this.stage = stage;
        this.maxHp = 1000 + stage * 1500; this.hp = this.maxHp;
        this.phase = 1; this.timer = 0;
    }
    update() {
        if (this.x > 600) this.x -= 1.5;
        this.y = 300 + Math.sin(this.timer * 0.02) * 120;
        this.timer++;

        if (this.phase === 1) this.pattern1();
        else if (this.phase === 2) this.pattern2();
        else if (this.phase === 3) this.pattern3();

        if (this.hp < this.maxHp * 0.7 && this.phase === 1) this.nextPhase(2, `符卡「銀河塵埃」- Stage ${this.stage}`);
        if (this.hp < this.maxHp * 0.35 && this.phase === 2) this.nextPhase(3, `終符「奇異點爆發」- Stage ${this.stage}`);
    }
    nextPhase(p, name) { this.phase = p; clearBullets(); showSpellCard(name); }
    draw() {
        ctx.save(); ctx.shadowBlur = 25; ctx.shadowColor = '#ff00ff';
        if (bossImgLoaded) { ctx.drawImage(bossImg, this.x - 50, this.y - 50, 100, 100); } 
        else { ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(this.x, this.y, 45, 0, Math.PI*2); ctx.fill(); }
        ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.x, this.y, 55 + Math.sin(this.timer*0.1)*5, 0, Math.PI*2); ctx.stroke(); ctx.restore();
    }
    pattern1() {
        if (this.timer % (10 - this.stage) === 0) {
            for(let i=0; i<4; i++) enemyBullets.push(new EnemyBullet(this.x, this.y, 3.2 + this.stage*0.5, (this.timer*0.15) + (Math.PI/2)*i, 6, '#ff00ff'));
        }
    }
    pattern2() {
        if (this.timer % (30 - this.stage*2) === 0) {
            let ways = 16 + this.stage * 2;
            for(let i=0; i<ways; i++) enemyBullets.push(new EnemyBullet(this.x, this.y, 2.2 + this.stage*0.3, (Math.PI*2/ways)*i + Math.sin(this.timer*0.01), 7, '#00ffff'));
        }
    }
    pattern3() {
        if (this.timer % Math.max(3, 7 - this.stage) === 0) {
            let angle = Math.sin(this.timer * 0.04) * Math.PI * 2;
            enemyBullets.push(new EnemyBullet(this.x, this.y, 4.5 + this.stage*0.5, angle, 5, '#ff4444'));
            enemyBullets.push(new EnemyBullet(this.x, this.y, 4.5 + this.stage*0.5, angle + Math.PI, 5, '#ff4444'));
        }
    }
}

function showSpellCard(name) {
    const el = document.getElementById('spell-card');
    if (el) { el.innerText = name; el.style.right = '0px'; setTimeout(() => { el.style.right = '-500px'; }, 3500); }
}

function clearBullets() {
    enemyBullets.forEach(b => { effects.push({x: b.x, y: b.y, life: 15, type: 'star'}); score += 100; });
    enemyBullets = [];
}

function spawnEnemy() {
    const smallRate = Math.max(15, 50 - currentStage * 10);
    const midRate = Math.max(60, 150 - currentStage * 25);
    if (stageTimer < 1000 && frameCount % smallRate === 0) enemies.push(new Enemy(850, Math.random() * 500 + 50, 'small'));
    if (stageTimer > 250 && stageTimer < 1000 && frameCount % midRate === 0) enemies.push(new Enemy(850, Math.random() * 500 + 50, 'mid'));
    if (stageTimer === 1100) {
        boss = new Boss(currentStage);
        const bossBar = document.getElementById('boss-bar');
        if (bossBar) bossBar.style.display = 'block';
        showSpellCard(`第 ${currentStage} 關 BOSS`);
    }
}

// --- 【防呆機制】安全更新 UI ---
function updateUI() {
    if(document.getElementById('score')) document.getElementById('score').innerText = score;
    if(document.getElementById('graze')) document.getElementById('graze').innerText = graze;
    if(document.getElementById('powerDisplay')) document.getElementById('powerDisplay').innerText = player ? player.power : 1;
    if(document.getElementById('stageDisplay')) document.getElementById('stageDisplay').innerText = currentStage;
    if(document.getElementById('lives')) document.getElementById('lives').innerText = '❤️'.repeat(lives > 0 ? lives : 0);
    
    let skillSpan = document.getElementById('skillDisplay');
    if (skillSpan && player) {
        if (player.skillActiveTimer > 0) {
            skillSpan.innerText = 'ACTIVE!'; 
            if(skillSpan.parentElement) skillSpan.parentElement.style.color = '#ff00ff'; 
        } else if (player.skillCooldownTimer > 0) {
            skillSpan.innerText = `CD: ${Math.ceil(player.skillCooldownTimer / 60)}s`; 
            if(skillSpan.parentElement) skillSpan.parentElement.style.color = '#888888'; 
        } else {
            skillSpan.innerText = 'READY (Space)'; 
            if(skillSpan.parentElement) skillSpan.parentElement.style.color = '#aaffaa'; 
        }
    }
}

function update() {
    if (gameState !== 'playing') return;
    globalTimer++; stageTimer++; frameCount++;
    
    if (player) player.update();
    spawnEnemy();

    for (let i = bullets.length - 1; i >= 0; i--) { bullets[i].update(); if (bullets[i].x > 850) bullets.splice(i, 1); }

    for (let i = items.length - 1; i >= 0; i--) {
        let item = items[i]; item.update();
        if (item.y > canvas.height + 20 || item.x < -20) { items.splice(i, 1); continue; }
        
        if (player && Math.hypot(item.x - player.x, item.y - player.y) < player.r + item.r + 20) {
            if (item.type === 'power') { if (player.power < 5) player.power++; score += 500; } 
            else if (item.type === 'life') { if (lives < 10) lives++; score += 1000; } 
            effects.push({x: item.x, y: item.y, life: 10, type: 'graze'});
            items.splice(i, 1);
        }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        let b = enemyBullets[i]; b.update();
        if (b.x < -50 || b.y < -50 || b.y > 650) { enemyBullets.splice(i, 1); continue; }
        
        if (player) {
            let d = Math.hypot(b.x - player.x, b.y - player.y);
            if (!b.grazed && d < GRAZE_DISTANCE) { b.grazed = true; graze++; score += 50; effects.push({x: player.x, y: player.y, life: 10, type: 'graze'}); }
            if (player.invincibility === 0 && d < b.r + player.r) { playerDie(); enemyBullets.splice(i, 1); }
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        let e = enemies[i]; e.update();
        for (let j = bullets.length - 1; j >= 0; j--) {
            if (Math.hypot(e.x - bullets[j].x, e.y - bullets[j].y) < 28) { e.hp -= 3; bullets.splice(j, 1); }
        }
        if (e.hp <= 0 || e.x < -60) {
            if(e.hp <= 0) {
                score += 500; effects.push({x: e.x, y: e.y, life: 20, type: 'star'});
                if (e.type === 'mid' && Math.random() < 0.5) items.push(new Item(e.x, e.y, Math.random() < 0.2 ? 'life' : 'power'));
            }
            enemies.splice(i, 1);
        }
    }

    if (boss) {
        boss.update();
        for (let j = bullets.length - 1; j >= 0; j--) {
            if (Math.hypot(boss.x - bullets[j].x, boss.y - bullets[j].y) < 55) { boss.hp -= 10; bullets.splice(j, 1); }
        }
        let bossHpBar = document.getElementById('boss-hp');
        if(bossHpBar) bossHpBar.style.width = (boss.hp / boss.maxHp * 100) + '%';
        
        if (boss.hp <= 0) {
            score += 10000 * currentStage;
            clearBullets();
            if (currentStage < 3) {
                currentStage++; stageTimer = 0; boss = null;
                let bossBar = document.getElementById('boss-bar');
                if(bossBar) bossBar.style.display = 'none';
                showSpellCard(`進入 第 ${currentStage} 關`);
            } else {
                submitScoreToDB();
                gameState = 'win';
                showOverlay('完全過關！幻想達成！', '最終得分: ' + score);
            }
        }
    }
    updateUI();
}

function playerDie() {
    lives--;
    if (player) {
        player.invincibility = 150; player.x = 100; player.y = 300;
        if (player.power > 1) player.power--; 
    }
    if (lives <= 0) {
        submitScoreToDB();
        gameState = 'gameover';
        showOverlay('幻想破滅...', '得分: ' + score);
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = 'white';
    for(let i=0; i<60; i++) {
        let speedMultiplier = 1 + (currentStage * 0.5);
        let x = (Math.sin(i * 123.45) * 400 + 400 - (frameCount * speedMultiplier * (i%3+1) * 0.5) % 800 + 800) % 800;
        let y = (i * 10) % 600;
        ctx.globalAlpha = 0.2 + (i % 5) * 0.1;
        ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1.0;

    if (player) player.draw();
    items.forEach(i => i.draw()); 
    bullets.forEach(b => b.draw());
    enemyBullets.forEach(b => b.draw());
    enemies.forEach(e => e.draw());
    if (boss) boss.draw();
    
    for (let i = effects.length - 1; i >= 0; i--) {
        let ef = effects[i];
        if (ef.type === 'graze') {
            ctx.strokeStyle = 'white'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ef.x, ef.y, 25 - ef.life * 2, 0, Math.PI*2); ctx.stroke();
        } else if (ef.type === 'star') {
            ctx.fillStyle = '#ffff00'; ctx.fillRect(ef.x + Math.sin(ef.life)*5, ef.y + Math.cos(ef.life)*5, 4, 4);
        } else if (ef.type === 'skill_activate') {
            ctx.strokeStyle = 'rgba(255, 0, 255, ' + (ef.life / 30) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ef.x, ef.y, 100 - ef.life * 3, 0, Math.PI*2); ctx.stroke();
        }
        ef.life--; if (ef.life <= 0) effects.splice(i, 1);
    }
}

function gameLoop() { update(); draw(); requestAnimationFrame(gameLoop); }

// --- 介面事件 ---
document.getElementById('player-img-input')?.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) { const img = new Image(); img.src = URL.createObjectURL(file); img.onload = () => { playerImgLoaded = true; playerImg.src = img.src; }; }
});
document.getElementById('boss-img-input')?.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) { const img = new Image(); img.src = URL.createObjectURL(file); img.onload = () => { bossImgLoaded = true; bossImg.src = img.src; }; }
});

function showOverlay(title, msg) {
    const overlay = document.getElementById('overlay');
    if(overlay) overlay.style.display = 'flex';
    
    const titleEl = document.getElementById('title');
    if(titleEl) titleEl.innerText = title;
    
    const startBtn = document.getElementById('start-btn');
    if (startBtn) startBtn.innerText = msg + " (再試一次)";
}

const startBtn = document.getElementById('start-btn');
if(startBtn) {
    startBtn.onclick = () => {
        const nameInputEl = document.getElementById('player-name-input');
        if (nameInputEl) {
            const nameVal = nameInputEl.value.trim();
            currentPlayerName = nameVal !== '' ? nameVal : "宇宙勇者";
        }
        const overlay = document.getElementById('overlay');
        if(overlay) overlay.style.display = 'none';
        resetGame();
        gameState = 'playing';
    };
}

function resetGame() {
    score = 0; graze = 0; lives = 5; globalTimer = 0; frameCount = 0;
    currentStage = 1; stageTimer = 0;
    player = new Player();
    bullets = []; enemyBullets = []; enemies = []; items = []; boss = null; effects = [];
    
    let bossBar = document.getElementById('boss-bar');
    if(bossBar) bossBar.style.display = 'none';
    updateUI();
}

window.addEventListener('keydown', e => keys[e.code] = true);
window.addEventListener('keyup', e => keys[e.code] = false);

// --- 網頁載入時啟動 ---
loadLeaderboard();
gameLoop();