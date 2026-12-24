
// Game States
const STATES = {
  START: 'start',
  PLAYING: 'playing',
  GAMEOVER: 'gameover',
  VICTORY: 'victory'
};

let gameState = STATES.START;
let hitstopTimer = 0;
let playerGhosts = [];
let beams = [];

// Canvas Setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game constants
const GRAVITY = 0.45;
const MAX_FALL_SPEED = 11;
const COYOTE_TIME = 6; // frames
const JUMP_BUFFER_TIME = 8; // frames

// Input Handling
const keys = {};
let lastKeys = {};

// Camera
const camera = {
  x: 0,
  y: 0,
  targetX: 0,
  shakeTimer: 0,
  shakeIntensity: 0
};

// Player Object
const player = {
  x: 100,
  y: 400,
  vx: 0,
  vy: 0,
  width: 24,
  height: 38,
  speed: 4.2,
  jumpForce: -8.8,
  doubleJumpForce: -8.0,
  dashForce: 11.5,
  grounded: false,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  facing: 'right',
  
  // Abilities
  doubleJumpsMax: 1,
  doubleJumpsLeft: 1,
  dashesMax: 1,
  dashesLeft: 1,
  isDashing: false,
  dashTimer: 0,
  dashCooldown: 0,
  dashDir: 0,
  
  // Health & Soul
  hp: 5,
  maxHp: 5,
  soul: 0,
  maxSoul: 100,
  isHealing: false,
  healTimer: 0,
  healDuration: 90, // frames (1.5 seconds at 60fps)
  healSoundHandle: null,
  invulnTimer: 0,
  knockbackTimer: 0,
  knockbackDir: 0,
  
  // Combat
  isAttacking: false,
  attackTimer: 0,
  attackDuration: 10, // frames
  attackCooldown: 0,
  attackDir: 'right',
  
  // Respawn
  respawnX: 100,
  respawnY: 400,
  
  // Animation
  walkCycle: 0,
  idlePhase: 0,
  
  update() {
    // Invulnerability
    if (this.invulnTimer > 0) this.invulnTimer--;
    
    // Knockback
    if (this.knockbackTimer > 0) {
      this.knockbackTimer--;
      this.vx = this.knockbackDir * 3.5;
      this.vy = -1.5;
      this.isHealing = false;
      if (this.healSoundHandle) {
        this.healSoundHandle.stop();
        this.healSoundHandle = null;
      }
      return; // Skip normal controls during knockback
    }

    // Dash handling
    if (this.isDashing) {
      this.dashTimer--;
      this.vx = this.dashDir * this.dashForce;
      this.vy = 0;
      
      // Spawn trail particles & ghosts
      if (frameCount % 2 === 0) {
        particles.push(new Particle(
          this.x + this.width / 2, 
          this.y + this.height / 2, 
          -this.vx * 0.2 + (Math.random() - 0.5), 
          (Math.random() - 0.5), 
          'rgba(0, 240, 255, 0.4)', 
          12, 
          18
        ));
        
        playerGhosts.push({
          x: this.x,
          y: this.y,
          width: this.width,
          height: this.height,
          facing: this.facing,
          alpha: 0.55
        });
      }
      
      if (this.dashTimer <= 0) {
        this.isDashing = false;
        this.vx *= 0.5; // lose some momentum
      }
      return; // Skip normal movement physics
    }

    // Cooldowns
    if (this.dashCooldown > 0) this.dashCooldown--;
    if (this.attackCooldown > 0) this.attackCooldown--;
    
    // Heal/Focus Handling
    if (this.isHealing) {
      // Must hold L or X to heal
      if ((keys['l'] || keys['x']) && this.grounded && this.soul >= 33 && this.hp < this.maxHp) {
        this.vx = 0;
        this.healTimer++;
        
        // Spawn focus particles swirling inwards
        if (frameCount % 3 === 0) {
          const angle = Math.random() * Math.PI * 2;
          const r = 45 + Math.random() * 20;
          const px = this.x + this.width/2 + Math.cos(angle) * r;
          const py = this.y + this.height/2 + Math.sin(angle) * r;
          particles.push(new Particle(
            px,
            py,
            0,
            0,
            'rgba(255, 255, 255, 0.85)',
            3.5,
            35,
            'focus',
            this
          ));
        }

        if (this.healTimer >= this.healDuration) {
          this.hp++;
          this.soul -= 33;
          this.isHealing = false;
          this.healTimer = 0;
          if (this.healSoundHandle) {
            this.healSoundHandle.stop();
            this.healSoundHandle = null;
          }
          playSound('healdone');
          updateHUD();
          triggerScreenShake(8, 12);
        }
      } else {
        // Heal cancelled or finished
        this.isHealing = false;
        this.healTimer = 0;
        if (this.healSoundHandle) {
          this.healSoundHandle.stop();
          this.healSoundHandle = null;
        }
      }
    }

    // Horizontal Movement Input
    let moveDir = 0;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) {
      moveDir += 1;
      this.facing = 'right';
    }
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
      moveDir -= 1;
      this.facing = 'left';
    }

    if (moveDir !== 0 && !this.isHealing) {
      this.vx += moveDir * 0.55;
      if (Math.abs(this.vx) > this.speed) this.vx = moveDir * this.speed;
      
      // Run particles
      if (this.grounded && frameCount % 6 === 0) {
        particles.push(new Particle(
          this.x + (moveDir > 0 ? 0 : this.width),
          this.y + this.height,
          -moveDir * 0.8,
          -Math.random() * 0.6,
          'rgba(255, 255, 255, 0.25)',
          5,
          12
        ));
      }
    } else {
      this.vx *= 0.72; // friction
      if (Math.abs(this.vx) < 0.1) this.vx = 0;
    }

    // Walk cycle animation
    if (this.grounded && Math.abs(this.vx) > 0.5) {
      this.walkCycle += Math.abs(this.vx) * 0.06;
    } else if (!this.grounded) {
      this.walkCycle = 0;
    }
    this.idlePhase += 0.03;

    // Wall Slide Check
    let isWallSliding = false;
    let wallDir = 0; // -1 for left wall, 1 for right wall
    
    if (!this.grounded && !this.isHealing) {
      // Check if hugging wall
      const leftCheck = checkCollisionRect(this.x - 3, this.y + 4, 3, this.height - 8);
      const rightCheck = checkCollisionRect(this.x + this.width, this.y + 4, 3, this.height - 8);
      
      if (leftCheck && (keys['ArrowLeft'] || keys['a'] || keys['A'])) {
        isWallSliding = true;
        wallDir = -1;
        this.facing = 'right'; // Face away from wall
      } else if (rightCheck && (keys['ArrowRight'] || keys['d'] || keys['D'])) {
        isWallSliding = true;
        wallDir = 1;
        this.facing = 'left';
      }
    }

    // Gravity
    if (!this.grounded) {
      if (isWallSliding) {
        this.vy += 0.18; // Slow slide down
        if (this.vy > 1.6) this.vy = 1.6;
        
        // Wall sparks
        if (frameCount % 5 === 0) {
          particles.push(new Particle(
            wallDir === 1 ? this.x + this.width : this.x,
            this.y + Math.random() * this.height,
            -wallDir * Math.random(),
            -Math.random() * 0.5,
            'rgba(255, 255, 255, 0.3)',
            3,
            8
          ));
        }
      } else {
        this.vy += GRAVITY;
        if (this.vy > MAX_FALL_SPEED) this.vy = MAX_FALL_SPEED;
      }
    }

    // Timers
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
      this.doubleJumpsLeft = this.doubleJumpsMax;
      this.dashesLeft = this.dashesMax;
    } else {
      if (this.coyoteTimer > 0) this.coyoteTimer--;
    }

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer--;

    // Jump commands
    if ((keys[' '] && !lastKeys[' ']) || (keys['w'] && !lastKeys['w']) || (keys['W'] && !lastKeys['W']) || (keys['ArrowUp'] && !lastKeys['ArrowUp'])) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    }

    // Jump execution
    if (this.jumpBufferTimer > 0 && !this.isHealing) {
      if (this.grounded || this.coyoteTimer > 0) {
        // Normal Jump
        this.vy = this.jumpForce;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        playSound('jump');
        // Spawn jump dust
        for (let i = 0; i < 6; i++) {
          particles.push(new Particle(
            this.x + this.width / 2,
            this.y + this.height,
            (Math.random() - 0.5) * 2,
            -Math.random() * 1.5,
            'rgba(255, 255, 255, 0.3)',
            6,
            15
          ));
        }
      } else if (isWallSliding) {
        // Wall Jump
        this.vy = this.jumpForce * 0.95;
        this.vx = -wallDir * this.speed * 1.25;
        this.facing = wallDir === 1 ? 'left' : 'right';
        this.jumpBufferTimer = 0;
        this.doubleJumpsLeft = this.doubleJumpsMax; // restore double jump on wall jump!
        playSound('jump');
        // Sparks
        for (let i = 0; i < 6; i++) {
          particles.push(new Particle(
            wallDir === 1 ? this.x + this.width : this.x,
            this.y + this.height / 2,
            -wallDir * (Math.random() * 2 + 1),
            (Math.random() - 0.5) * 2,
            'rgba(255, 255, 255, 0.4)',
            5,
            12
          ));
        }
      } else if (this.doubleJumpsLeft > 0) {
        // Double Jump
        this.vy = this.doubleJumpForce;
        this.doubleJumpsLeft--;
        this.jumpBufferTimer = 0;
        playSound('jump');
        // Spawn double jump wings (expanding white circles)
        for (let i = 0; i < 10; i++) {
          particles.push(new Particle(
            this.x + this.width / 2,
            this.y + this.height,
            (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 2,
            'rgba(255, 255, 255, 0.5)',
            6,
            20
          ));
        }
      }
    }

    // Dash command
    if (((keys['k'] && !lastKeys['k']) || (keys['K'] && !lastKeys['K']) || (keys['Shift'] && !lastKeys['Shift'])) && this.dashesLeft > 0 && this.dashCooldown === 0 && !this.isHealing) {
      this.isDashing = true;
      this.dashTimer = 11; // frames of invuln-like dash movement
      this.dashCooldown = 32; // frames of cooldown
      this.dashesLeft--;
      this.dashDir = this.facing === 'right' ? 1 : -1;
      this.vy = 0;
      playSound('dash');
      triggerScreenShake(3, 6);
    }

    // Heal (Focus) start command
    if ((keys['l'] && !lastKeys['l']) || (keys['x'] && !lastKeys['x']) || (keys['L'] && !lastKeys['L']) || (keys['X'] && !lastKeys['X'])) {
      if (this.grounded && this.soul >= 33 && this.hp < this.maxHp) {
        this.isHealing = true;
        this.healTimer = 0;
        this.healSoundHandle = startFocusSound();
      }
    }

    // Attack command
    if (((keys['j'] && !lastKeys['j']) || (keys['z'] && !lastKeys['z']) || (keys['J'] && !lastKeys['J']) || (keys['Z'] && !lastKeys['Z'])) && this.attackCooldown === 0 && !this.isHealing) {
      this.isAttacking = true;
      this.attackTimer = this.attackDuration;
      this.attackCooldown = 18; // frames until next attack
      
      // Determine attack direction
      if (keys['ArrowDown'] || keys['s'] || keys['S']) {
        this.attackDir = 'down';
      } else if ((keys['ArrowUp'] || keys['w'] || keys['W']) && !this.grounded) {
        // Can only attack up in air to prevent clipping/strange frames on ground
        this.attackDir = 'up';
      } else {
        this.attackDir = this.facing;
      }
      
      playSound('slash');
      this.executeAttack();
    }

    // Attack timer ticks
    if (this.isAttacking) {
      this.attackTimer--;
      if (this.attackTimer <= 0) {
        this.isAttacking = false;
      }
    }
  },

  executeAttack() {
    // Define Attack Hitbox relative to player position
    let ahx, ahy, ahw, ahh;
    
    if (this.attackDir === 'right') {
      ahx = this.x + this.width;
      ahy = this.y - 10;
      ahw = 55;
      ahh = this.height + 20;
    } else if (this.attackDir === 'left') {
      ahx = this.x - 55;
      ahy = this.y - 10;
      ahw = 55;
      ahh = this.height + 20;
    } else if (this.attackDir === 'up') {
      ahx = this.x - 12;
      ahy = this.y - 50;
      ahw = this.width + 24;
      ahh = 50;
    } else if (this.attackDir === 'down') {
      ahx = this.x - 12;
      ahy = this.y + this.height;
      ahw = this.width + 24;
      ahh = 50;
    }

    // Check hit on Enemies
    let hitSomething = false;
    
    currentRoom.enemies.forEach(enemy => {
      if (enemy.alive && enemy.hp > 0 && checkOverlap(ahx, ahy, ahw, ahh, enemy.x, enemy.y, enemy.width, enemy.height)) {
        enemy.takeDamage(1, this.attackDir);
        hitSomething = true;
        
        // Add SOUL
        this.soul = Math.min(this.maxSoul, this.soul + 15);
        updateHUD();
        
        // Spawn soul collection particles
        for (let i = 0; i < 4; i++) {
          particles.push(new Particle(
            enemy.x + enemy.width/2,
            enemy.y + enemy.height/2,
            (Math.random() - 0.5) * 4,
            (Math.random() - 0.5) * 4,
            'rgba(0, 240, 255, 0.8)',
            4,
            25,
            'soul',
            this
          ));
        }
      }
    });

    // Check hit on Boss
    if (currentRoomIndex === 2 && boss.active && boss.hp > 0) {
      if (checkOverlap(ahx, ahy, ahw, ahh, boss.x - boss.width/2, boss.y - boss.height/2, boss.width, boss.height)) {
        boss.takeDamage(1);
        hitSomething = true;
        this.soul = Math.min(this.maxSoul, this.soul + 11); // Boss gives slightly less soul per hit to encourage dodging
        updateHUD();
        
        // Soul particles
        for (let i = 0; i < 3; i++) {
          particles.push(new Particle(
            boss.x,
            boss.y,
            (Math.random() - 0.5) * 5,
            (Math.random() - 0.5) * 5,
            'rgba(0, 240, 255, 0.8)',
            4,
            20,
            'soul',
            this
          ));
        }
      }
    }

    // Pogo mechanics (attacking spikes/hazards or enemies downwards)
    if (this.attackDir === 'down' && !this.grounded) {
      let bounced = false;

      // Spike check
      currentRoom.platforms.forEach(plat => {
        if (plat.type === 'spike' && checkOverlap(ahx, ahy, ahw, ahh, plat.x, plat.y, plat.w, plat.h)) {
          bounced = true;
        }
      });

      // Moving saw check
      currentRoom.movingHazards.forEach(saw => {
        if (checkOverlap(ahx, ahy, ahw, ahh, saw.x - saw.r, saw.y - saw.r, saw.r*2, saw.r*2)) {
          bounced = true;
        }
      });

      // Enemy check (already hit above)
      if (hitSomething) {
        bounced = true;
      }

      if (bounced) {
        this.vy = this.doubleJumpForce * 1.05; // bounce up!
        this.doubleJumpsLeft = this.doubleJumpsMax; // restore jump
        this.dashesLeft = this.dashesMax; // restore dash
        pogoCount++;
        playSound('hit');
        triggerScreenShake(6, 8);
        hitstopTimer = 2; // small hitstop for pogos
        
        // Spawn pogo sparks (lines)
        for (let i = 0; i < 8; i++) {
          particles.push(new Particle(
            this.x + this.width/2,
            this.y + this.height + 2,
            (Math.random() - 0.5) * 6,
            Math.random() * 3 + 2,
            '#a5f3fc',
            2.5,
            12,
            'spark'
          ));
        }
      }
    } else if (hitSomething) {
      playSound('hit');
      triggerScreenShake(4, 5);
      hitstopTimer = 3; // hitstop for attack hits
      
      // Spawn weapon clash sparks
      for (let i = 0; i < 6; i++) {
        const speed = 4.0 + Math.random() * 4.0;
        const angle = (this.attackDir === 'left') ? Math.PI + (Math.random()-0.5) : (this.attackDir === 'right') ? (Math.random()-0.5) : (this.attackDir === 'up') ? -Math.PI/2 + (Math.random()-0.5) : Math.PI/2 + (Math.random()-0.5);
        particles.push(new Particle(
          this.x + this.width/2 + (this.attackDir === 'right' ? 20 : this.attackDir === 'left' ? -20 : 0),
          this.y + this.height/2 + (this.attackDir === 'down' ? 20 : this.attackDir === 'up' ? -20 : 0),
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          '#ffffff',
          2.5,
          15,
          'spark'
        ));
      }
      
      // Recoil pushback when attacking left/right wall/enemy
      if (this.attackDir === 'left') this.vx = 2.5;
      if (this.attackDir === 'right') this.vx = -2.5;
    }
  },

  takeDamage(amount, sourceX) {
    if (this.invulnTimer > 0 || gameState !== STATES.PLAYING) return;
    
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 75; // 1.25 seconds invuln
    this.knockbackTimer = 18; // knockback frames
    this.knockbackDir = sourceX > this.x ? -1 : 1;
    this.vx = this.knockbackDir * 3.5;
    this.vy = -2.0;
    this.isDashing = false;
    this.isHealing = false;
    if (this.healSoundHandle) {
      this.healSoundHandle.stop();
      this.healSoundHandle = null;
    }

    playSound('damage');
    triggerScreenShake(12, 18);
    hitstopTimer = 10; // dramatic hitstop on taking damage
    updateHUD();

    // Splatter particles
    for (let i = 0; i < 12; i++) {
      particles.push(new Particle(
        this.x + this.width/2,
        this.y + this.height/2,
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 5,
        'rgba(0, 0, 0, 0.7)', // Void blood
        6,
        30
      ));
    }

    if (this.hp <= 0) {
      this.die();
    }
  },

  die() {
    gameState = STATES.GAMEOVER;
    playSound('death');
    document.getElementById('game-over-screen').classList.remove('hidden');
    
    // Quotes list
    const quotes = [
      '"No cost too great..."',
      '"The shadows reclaim you..."',
      '"Void within, void without."',
      '"To witness secrets, one must endure the pain."',
      '"The light consumes all."',
      '"A hollow vessel cannot hold the light."'
    ];
    document.getElementById('deathQuote').innerText = quotes[Math.floor(Math.random() * quotes.length)];
  },

  respawn() {
    this.hp = this.maxHp;
    this.soul = 0;
    this.x = this.respawnX;
    this.y = this.respawnY;
    this.vx = 0;
    this.vy = 0;
    this.invulnTimer = 60;
    this.isDashing = false;
    this.isHealing = false;
    gameState = STATES.PLAYING;
    updateHUD();
    
    // Reset room state (respawn enemies, gates, etc.)
    initRoom(currentRoomIndex);
    
    document.getElementById('game-over-screen').classList.add('hidden');
  }
};

// Particle Emitter System
class Particle {
  constructor(x, y, vx, vy, color, size, life, type = 'normal', target = null) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.size = size;
    this.maxLife = life;
    this.life = life;
    this.type = type; // 'normal', 'soul', 'slash'
    this.target = target;
  }

  update() {
    this.life--;
    
    if (this.type === 'soul' && this.target) {
      // Attracted to player
      const dx = this.target.x + this.target.width/2 - this.x;
      const dy = this.target.y + this.target.height/2 - this.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 5) {
        this.vx += (dx / dist) * 0.45;
        this.vy += (dy / dist) * 0.45;
        this.vx *= 0.90;
        this.vy *= 0.90;
      }
    } else if (this.type === 'focus' && this.target) {
      // Spiral inwards towards player center
      const dx = this.target.x + this.target.width/2 - this.x;
      const dy = this.target.y + this.target.height/2 - this.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      const speed = 2.6;
      const angle = Math.atan2(dy, dx);
      const spiralAngle = angle + 0.32; // spiral swirl
      this.vx = Math.cos(spiralAngle) * speed;
      this.vy = Math.sin(spiralAngle) * speed;
      
      if (dist < 8) {
        this.life = 0; // absorbed
      }
    } else if (this.type === 'spark') {
      this.vy += 0.22; // high gravity for sparks
      this.vx *= 0.98; // friction
    } else {
      this.vy += 0.05; // tiny gravity
    }
    
    this.x += this.vx;
    this.y += this.vy;
  }

  draw() {
    ctx.save();
    const alpha = this.life / this.maxLife;
    ctx.globalAlpha = alpha;
    
    if (this.type === 'soul') {
      // Glowing white spheres
      const px = this.x - camera.x;
      const py = this.y - camera.y;
      const grad = ctx.createRadialGradient(px, py, 0, px, py, this.size);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#a5f3fc');
      grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, this.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.type === 'focus') {
      // Swirling white/cyan glow circles
      const px = this.x - camera.x;
      const py = this.y - camera.y;
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#00f0ff';
      ctx.beginPath();
      ctx.arc(px, py, this.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.type === 'spark') {
      // Speed spark streaks
      ctx.strokeStyle = this.color;
      ctx.lineWidth = this.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.x - camera.x, this.y - camera.y);
      ctx.lineTo(this.x - this.vx * 1.6 - camera.x, this.y - this.vy * 1.6 - camera.y);
      ctx.stroke();
    } else {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x - camera.x, this.y - camera.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
  }
}

let particles = [];

// Room Levels Structure
const ROOMS = [
  // Room 1: Forgotten Paths
  {
    name: 'THE FORGOTTEN PATHS',
    subtitle: 'ROOM 1: INITIATION',
    width: 1700,
    height: 540,
    spawnX: 80,
    spawnY: 420,
    platforms: [
      // Solid grounds
      { x: 0, y: 480, w: 520, h: 60, type: 'normal' },
      { x: 670, y: 480, w: 420, h: 60, type: 'normal' },
      
      // Giant wall to climb
      { x: 1090, y: 220, w: 60, h: 320, type: 'normal' },
      { x: 1250, y: 380, w: 20, h: 160, type: 'normal' },
      { x: 1150, y: 340, w: 40, h: 20, type: 'normal' }, // floating step
      
      // Spikes in gap
      { x: 520, y: 510, w: 150, h: 30, type: 'spike' },
      
      // Upper room steps
      { x: 750, y: 340, w: 160, h: 20, type: 'normal' },
      { x: 920, y: 240, w: 170, h: 20, type: 'normal' },
      
      // Final corridor
      { x: 1250, y: 480, w: 450, h: 60, type: 'normal' },
      // Gate blocking the portal
      { x: 1550, y: 300, w: 15, h: 180, type: 'gate', keyCollected: false },
      
      // Portal to Room 2
      { x: 1630, y: 400, w: 40, h: 80, type: 'portal' }
    ],
    movingHazards: [],
    enemiesData: [
      { type: 'crawler', x: 320, y: 440, w: 32, h: 32, hp: 2, range: [200, 480] },
      { type: 'crawler', x: 800, y: 300, w: 32, h: 32, hp: 2, range: [760, 900] },
      { type: 'crawler', x: 1350, y: 440, w: 32, h: 32, hp: 2, range: [1260, 1500] },
      { type: 'flyer', x: 980, y: 160, hp: 3 }
    ],
    enemies: [],
    gateHint: "🔑 Defeat the flyers and crawlers to unlock the gate!",
    checkUnlock() {
      // Unlock if all room enemies are defeated
      const aliveEnemies = this.enemies.filter(e => e.alive && e.hp > 0);
      if (aliveEnemies.length === 0) {
        const gate = this.platforms.find(p => p.type === 'gate');
        if (gate && !gate.unlocked) {
          gate.unlocked = true;
          triggerScreenShake(8, 15);
          showHint("Gate Unlocked!", 90);
        }
      }
    }
  },

  // Room 2: Path of Pain
  {
    name: 'THE PATH OF PAIN',
    subtitle: 'ROOM 2: RETRIBUTION',
    width: 2000,
    height: 540,
    spawnX: 80,
    spawnY: 410,
    platforms: [
      // Starting ground
      { x: 0, y: 460, w: 220, h: 80, type: 'normal' },
      
      // Giant death pit filled with spikes
      { x: 220, y: 500, w: 1660, h: 40, type: 'spike' },
      
      // Safe islands/pillars
      { x: 450, y: 360, w: 40, h: 180, type: 'normal' },
      { x: 750, y: 390, w: 45, h: 150, type: 'normal' },
      { x: 1050, y: 330, w: 40, h: 210, type: 'normal' },
      
      // Narrow ceiling structures (spikes)
      { x: 550, y: 0, w: 350, h: 200, type: 'normal' },
      { x: 550, y: 200, w: 350, h: 20, type: 'spike' }, // spike roof
      
      { x: 1200, y: 0, w: 400, h: 250, type: 'normal' },
      { x: 1200, y: 250, w: 400, h: 20, type: 'spike' },

      // High safe platform
      { x: 1450, y: 360, w: 100, h: 20, type: 'normal' },
      
      // Final platform
      { x: 1880, y: 460, w: 120, h: 80, type: 'normal' },
      
      // Portal to Room 3
      { x: 1930, y: 380, w: 40, h: 80, type: 'portal' }
    ],
    movingHazards: [
      // Moving Buzzsaws: x, y, r, speed, rangeY or rangeX
      { x: 330, y: 260, r: 24, vy: 2.2, rangeY: [180, 420] },
      { x: 620, y: 380, r: 24, vy: -2.8, rangeY: [240, 470] },
      { x: 920, y: 320, r: 24, vy: 2.5, rangeY: [150, 450] },
      { x: 1300, y: 380, r: 24, vx: 2.0, rangeX: [1220, 1420] },
      { x: 1700, y: 350, r: 24, vy: 3.5, rangeY: [200, 470] }
    ],
    enemiesData: [
      { type: 'flyer', x: 600, y: 150, hp: 2 },
      { type: 'flyer', x: 1300, y: 120, hp: 2 }
    ],
    enemies: [],
    gateHint: "⚠️ Cross the Path of Pain! Wall jump and Pogo-attack the sawblades!",
    checkUnlock() {} // Room 2 is open, just extremely hard platforming
  },

  // Room 3: Void Arena (The Boss Fight)
  {
    name: 'THE VOID SANCTUM',
    subtitle: 'ROOM 3: THE ARBITER',
    width: 960,
    height: 540,
    spawnX: 120,
    spawnY: 420,
    platforms: [
      // Floor
      { x: 0, y: 480, w: 960, h: 60, type: 'normal' },
      // Side platforms
      { x: 60, y: 330, w: 140, h: 20, type: 'normal' },
      { x: 760, y: 330, w: 140, h: 20, type: 'normal' },
      // Ceiling border
      { x: 0, y: 0, w: 960, h: 20, type: 'normal' },
      // Left and right arena wall borders
      { x: 0, y: 20, w: 20, h: 460, type: 'normal' },
      { x: 940, y: 20, w: 20, h: 460, type: 'normal' }
    ],
    movingHazards: [],
    enemiesData: [],
    enemies: [],
    gateHint: "☀️ THE RADIANCE AWAITS. Conquering the brightness yields the flag!",
    checkUnlock() {}
  }
];

let currentRoomIndex = 0;
let currentRoom = ROOMS[currentRoomIndex];
let visitedRoom3 = false;
let bossDefeated = false;
let pogoCount = 0;
let frameCount = 0;

// Enemy Implementation
class Enemy {
  constructor(data) {
    this.type = data.type; // 'crawler' or 'flyer'
    this.x = data.x;
    this.y = data.y;
    this.vx = 0;
    this.vy = 0;
    this.width = data.type === 'crawler' ? 32 : 28;
    this.height = data.type === 'crawler' ? 24 : 28;
    this.hp = data.hp;
    this.maxHp = data.hp;
    this.range = data.range || null;
    this.facing = 'right';
    this.vx = data.type === 'crawler' ? 1.2 : 0;
    this.alive = true;
    this.deathTimer = 0;
    this.deathFade = 1.0;

    // AI state
    this.alertLevel = 0; // 0=idle, 1=suspicious, 2=aggro
    this.alertCooldown = 0;
    this.baseSpeed = data.type === 'crawler' ? 1.2 : 0;
    this.aggroSpeed = data.type === 'crawler' ? 2.4 : 0;
    this.detectionRange = 280;
    this.leashRange = 400;
    this.walkCycle = 0; // for walking animation

    // Crawler specific
    this.onGround = false;
    this.wasOnGround = false;

    // Flyer specific
    this.shootTimer = Math.random() * 120;
    this.hoverOffset = Math.random() * Math.PI * 2;
    this.hoverY = data.y; // remember spawn Y for hover
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 60 + Math.random() * 120;
    this.dodgeTimer = 0;
    this.dodgeDir = 0;
    this.wingPhase = Math.random() * Math.PI * 2;

    // Damage state
    this.flashFrames = 0;
    this.knockbackTimer = 0;
    this.knockbackVx = 0;
    this.knockbackVy = 0;

    // Invincibility frames after spawn
    this.invulnTimer = 30;
  }

  distToPlayer() {
    const dx = player.x + player.width/2 - (this.x + this.width/2);
    const dy = player.y + player.height/2 - (this.y + this.height/2);
    return Math.sqrt(dx * dx + dy * dy);
  }

  dirToPlayer() {
    const dx = player.x + player.width/2 - (this.x + this.width/2);
    return dx > 0 ? 1 : -1;
  }

  update() {
    if (!this.alive) {
      // Death animation
      this.deathTimer--;
      this.deathFade = Math.max(0, this.deathFade - 0.04);
      if (this.deathTimer <= 0) {
        this.hp = 0; // fully dead, removed from array
      }
      return;
    }

    if (this.hp <= 0) return;
    if (this.invulnTimer > 0) this.invulnTimer--;
    if (this.flashFrames > 0) this.flashFrames--;
    if (this.alertCooldown > 0) this.alertCooldown--;

    // Knockback physics (applies to both axes)
    if (this.knockbackTimer > 0) {
      this.knockbackTimer--;
      this.x += this.knockbackVx;
      this.y += this.knockbackVy;
      this.knockbackVx *= 0.88;
      this.knockbackVy *= 0.88;

      // Gravity during knockback
      this.vy += GRAVITY * 0.6;
      this.vy = Math.min(this.vy, MAX_FALL_SPEED);

      // Boundary clamp
      if (this.x < 0) this.x = 0;
      if (this.x > currentRoom.width - this.width) this.x = currentRoom.width - this.width;

      // Ground collision during knockback for crawlers
      if (this.type === 'crawler') {
        const groundCheck = checkCollisionRect(this.x, this.y + this.height, this.width, this.vy + 2);
        if (groundCheck && this.vy > 0) {
          this.vy = 0;
          // Snap to ground
          for (let snap = 0; snap < 10; snap++) {
            if (!checkCollisionRect(this.x, this.y + this.height, this.width, 1)) {
              this.y += 1;
            } else {
              this.y += 1;
              break;
            }
          }
        }
        this.y += this.vy;
      }

      return;
    }

    // === AI ALERT LEVEL UPDATE ===
    const dist = this.distToPlayer();
    if (dist < this.detectionRange) {
      this.alertLevel = 2; // aggro
      this.alertCooldown = 120;
    } else if (dist < this.leashRange && this.alertCooldown > 0) {
      this.alertLevel = 2; // stay aggro
    } else if (this.alertCooldown > 0) {
      this.alertLevel = 1; // suspicious
    } else {
      this.alertLevel = 0; // idle
    }

    if (this.type === 'crawler') {
      this.updateCrawler();
    } else if (this.type === 'flyer') {
      this.updateFlyer();
    }

    // Hit player check
    if (this.invulnTimer <= 0 && checkOverlap(this.x, this.y, this.width, this.height, player.x, player.y, player.width, player.height)) {
      player.takeDamage(1, this.x + this.width/2);
    }
  }

  updateCrawler() {
    this.wasOnGround = this.onGround;

    // Gravity
    this.vy += GRAVITY;
    if (this.vy > MAX_FALL_SPEED) this.vy = MAX_FALL_SPEED;

    // Ground collision
    this.onGround = false;
    if (this.vy >= 0) {
      if (checkCollisionRect(this.x, this.y + this.height, this.width, Math.ceil(this.vy))) {
        this.onGround = true;
        this.vy = 0;
        // Snap down
        while (!checkCollisionRect(this.x, this.y + this.height, this.width, 1)) {
          this.y += 1;
        }
      }
    }

    // Ceiling collision
    if (this.vy < 0) {
      if (checkCollisionRect(this.x, this.y + this.vy, this.width, this.height)) {
        this.vy = 0;
      }
    }

    // Apply vertical velocity
    this.y += this.vy;

    // === MOVEMENT AI ===
    let moveSpeed = this.baseSpeed;

    if (this.alertLevel === 2) {
      // Aggro: chase player
      moveSpeed = this.aggroSpeed;
      const dirToPlayer = this.dirToPlayer();
      this.vx = dirToPlayer * moveSpeed;
      this.facing = dirToPlayer > 0 ? 'right' : 'left';

      // Jump if player is above and we're on ground
      if (this.onGround && player.y < this.y - 30) {
        const dxToPlayer = player.x - this.x;
        if (Math.abs(dxToPlayer) < 120) {
          this.vy = -7.5; // jump toward player
          this.onGround = false;
        }
      }
    } else if (this.alertLevel === 1) {
      // Suspicious: slow patrol toward where player was
      const dirToPlayer = this.dirToPlayer();
      this.vx = dirToPlayer * moveSpeed * 0.6;
      this.facing = dirToPlayer > 0 ? 'right' : 'left';
    } else {
      // Idle: patrol within range
      if (this.range) {
        this.x += this.vx;
        if (this.x <= this.range[0]) {
          this.x = this.range[0];
          this.vx = Math.abs(this.baseSpeed);
          this.facing = 'right';
        } else if (this.x >= this.range[1]) {
          this.x = this.range[1];
          this.vx = -Math.abs(this.baseSpeed);
          this.facing = 'left';
        }
      } else {
        this.x += this.vx;
      }
    }

    // Edge detection - don't walk off platforms when not aggro
    if (this.onGround && this.alertLevel < 2) {
      const edgeCheckX = this.vx > 0 ? this.x + this.width + 4 : this.x - 4;
      const hasGround = checkCollisionRect(edgeCheckX, this.y + this.height + 2, this.width, 4);
      if (!hasGround) {
        this.vx = -this.vx;
        this.facing = this.vx > 0 ? 'right' : 'left';
      }
    }

    // Spike hazard interaction
    for (const plat of currentRoom.platforms) {
      if (plat.type === 'spike') {
        if (checkOverlap(this.x, this.y, this.width, this.height, plat.x, plat.y, plat.w, plat.h)) {
          this.hp -= 1;
          this.flashFrames = 8;
          this.vy = -5;
          if (this.hp <= 0) {
            this.startDeath();
          }
        }
      }
    }

    // Wall collision for crawlers
    if (checkCollisionRect(this.x + (this.vx > 0 ? this.width : 0), this.y, 2, this.height - 2)) {
      this.vx = -this.vx;
      this.facing = this.vx > 0 ? 'right' : 'left';
    }

    // Walk cycle animation
    if (Math.abs(this.vx) > 0.1) {
      this.walkCycle += 0.15;
    }
  }

  updateFlyer() {
    // Wing animation
    this.wingPhase += 0.2;

    // === MOVEMENT AI ===
    const dist = this.distToPlayer();

    // Dodge: when player attacks nearby, quickly move away
    if (this.dodgeTimer > 0) {
      this.dodgeTimer--;
      this.x += this.dodgeDir * 4;
      this.y -= 2;
    } else {
      // Check if player is attacking nearby
      if (player.isAttacking && dist < 120) {
        this.dodgeTimer = 15;
        this.dodgeDir = this.dirToPlayer() * -1; // dodge away from player
        this.strafeDir = this.dodgeDir;
        this.strafeTimer = 30;
      }
    }

    if (this.dodgeTimer <= 0) {
      if (this.alertLevel === 2) {
        // Aggro: drift toward player slowly
        const dxToPlayer = player.x + player.width/2 - (this.x + this.width/2);
        const dyToPlayer = player.y + player.height/2 - (this.y + this.height/2);
        const distToP = Math.sqrt(dxToPlayer * dxToPlayer + dyToPlayer * dyToPlayer);

        if (distToP > 80) {
          this.x += (dxToPlayer / distToP) * 0.8;
          this.y += (dyToPlayer / distToP) * 0.5;
        }

        // Strafe while staying in range
        this.strafeTimer--;
        if (this.strafeTimer <= 0) {
          this.strafeDir *= -1;
          this.strafeTimer = 40 + Math.random() * 60;
        }
        this.x += this.strafeDir * 1.2;
      } else {
        // Idle: gentle hover drift
        this.hoverOffset += 0.04;
        this.y = this.hoverY + Math.sin(this.hoverOffset) * 15;

        // Slow random drift
        this.strafeTimer--;
        if (this.strafeTimer <= 0) {
          this.strafeDir *= -1;
          this.strafeTimer = 80 + Math.random() * 100;
        }
        this.x += this.strafeDir * 0.3;
      }
    }

    // Face the player
    this.facing = player.x > this.x ? 'right' : 'left';

    // Boundary clamp
    if (this.x < 20) { this.x = 20; this.strafeDir = 1; }
    if (this.x > currentRoom.width - this.width - 20) { this.x = currentRoom.width - this.width - 20; this.strafeDir = -1; }
    if (this.y < 30) { this.y = 30; }
    if (this.y > currentRoom.height - this.height - 40) { this.y = currentRoom.height - this.height - 40; }

    // === SHOOTING AI ===
    this.shootTimer--;
    if (this.shootTimer <= 0 && dist < 500) {
      this.shootTimer = this.alertLevel === 2 ? (90 + Math.random() * 40) : (160 + Math.random() * 60);

      const dx = player.x + player.width/2 - (this.x + this.width/2);
      const dy = player.y + player.height/2 - (this.y + this.height/2);
      const d = Math.sqrt(dx * dx + dy * dy);

      if (d < 500) {
        const speed = this.alertLevel === 2 ? 3.5 : 3.0;
        const pvx = (dx / d) * speed;
        const pvy = (dy / d) * speed;
        projectiles.push(new Projectile(this.x + this.width/2, this.y + this.height/2, pvx, pvy, 'enemy'));
        playSound('slash');
      }
    }
  }

  startDeath() {
    if (!this.alive) return;
    this.alive = false;
    this.deathTimer = 30;
    this.deathFade = 1.0;

    // Death explosion particles
    const color = this.type === 'crawler' ? '#bd00ff' : '#ff2b2b';
    for (let i = 0; i < 12; i++) {
      particles.push(new Particle(
        this.x + this.width/2,
        this.y + this.height/2,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6,
        color,
        4, 25
      ));
    }
    // White flash
    particles.push(new Particle(
      this.x + this.width/2,
      this.y + this.height/2,
      0, 0,
      '#ffffff',
      15, 10
    ));

    currentRoom.checkUnlock();
  }

  takeDamage(dmg, dir) {
    if (this.hp <= 0 || !this.alive || this.invulnTimer > 0) return;
    this.hp -= dmg;
    this.flashFrames = 12;

    // Knockback with both axes
    this.knockbackTimer = 12;
    const kDir = dir === 'left' ? -1 : 1;
    this.knockbackVx = kDir * 5;
    this.knockbackVy = -3.5;

    // Spawn spark particles
    for (let i = 0; i < 8; i++) {
      particles.push(new Particle(
        this.x + this.width/2,
        this.y + this.height/2,
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 5,
        '#ffffff',
        3, 18
      ));
    }

    // Aggro when hit
    this.alertLevel = 2;
    this.alertCooldown = 180;

    if (this.hp <= 0) {
      this.startDeath();
    }
  }

  draw() {
    if (!this.alive && this.deathTimer <= 0) return;

    ctx.save();

    // Death fade
    if (!this.alive) {
      ctx.globalAlpha = this.deathFade;
    }

    // Invulnerability blink
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer / 3) % 2 === 0) {
      ctx.restore();
      return;
    }

    if (this.flashFrames > 0 && Math.floor(this.flashFrames / 2) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.rect(this.x - camera.x, this.y - camera.y, this.width, this.height);
      ctx.fill();
    } else {
      if (this.type === 'crawler') {
        this.drawCrawler();
      } else {
        this.drawFlyer();
      }
    }

    ctx.restore();
  }

  drawCrawler() {
    const ex = this.x - camera.x;
    const ey = this.y - camera.y;

    // Walking bob
    const walkBob = Math.abs(this.vx) > 0.1 ? Math.sin(this.walkCycle) * 2 : 0;

    // Shadow beneath
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(ex + this.width/2, ey + this.height + 2, this.width/2 - 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = this.alertLevel === 2 ? '#5a0088' : '#3b0066';
    ctx.strokeStyle = this.alertLevel === 2 ? '#ff44ff' : '#bd00ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ex, ey + walkBob, this.width, this.height, 4);
    ctx.fill();
    ctx.stroke();

    // Legs (3 pairs, animated)
    const legColor = this.alertLevel === 2 ? '#ff44ff' : '#bd00ff';
    ctx.strokeStyle = legColor;
    ctx.lineWidth = 2;
    const legPhase = this.walkCycle;
    for (let i = 0; i < 3; i++) {
      const legX = ex + 6 + i * 10;
      const legOffset = Math.sin(legPhase + i * 1.2) * 3;
      // Left leg
      ctx.beginPath();
      ctx.moveTo(legX, ey + this.height - 2 + walkBob);
      ctx.lineTo(legX - 2 + legOffset, ey + this.height + 5);
      ctx.stroke();
      // Right leg
      ctx.beginPath();
      ctx.moveTo(legX + 2, ey + this.height - 2 + walkBob);
      ctx.lineTo(legX + 4 - legOffset, ey + this.height + 5);
      ctx.stroke();
    }

    // Eyes - track player and glow when aggro
    const eyeGlow = this.alertLevel === 2 ? 10 : 4;
    ctx.fillStyle = this.alertLevel === 2 ? '#ff4444' : '#ff2b2b';
    ctx.shadowBlur = eyeGlow;
    ctx.shadowColor = this.alertLevel === 2 ? '#ff4444' : '#ff2b2b';

    // Two eyes
    if (this.facing === 'right') {
      ctx.beginPath();
      ctx.arc(ex + this.width - 10, ey + 9 + walkBob, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + this.width - 4, ey + 7 + walkBob, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(ex + 10, ey + 9 + walkBob, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 4, ey + 7 + walkBob, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Aggro indicator: red exclamation mark above head
    if (this.alertLevel === 2) {
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', ex + this.width/2, ey - 8 + Math.sin(frameCount * 0.15) * 2);
    } else if (this.alertLevel === 1) {
      ctx.fillStyle = '#ffaa00';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('?', ex + this.width/2, ey - 6 + Math.sin(frameCount * 0.1) * 1);
    }
  }

  drawFlyer() {
    const ex = this.x + this.width/2 - camera.x;
    const ey = this.y + this.height/2 - camera.y;
    const r = this.width / 2;

    // Wing flap animation
    const wingAngle = Math.sin(this.wingPhase) * 0.4;

    // Shadow on ground below (faint)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.beginPath();
    ctx.ellipse(ex, currentRoom.height - 10, r, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wings
    ctx.fillStyle = this.alertLevel === 2 ? '#440066' : '#220044';
    ctx.strokeStyle = this.alertLevel === 2 ? '#ff44ff' : '#bd00ff';
    ctx.lineWidth = 1.5;

    // Left wing
    ctx.save();
    ctx.translate(ex - 4, ey - 2);
    ctx.rotate(-0.3 + wingAngle);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.9, r * 0.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Right wing
    ctx.save();
    ctx.translate(ex + 4, ey - 2);
    ctx.rotate(0.3 - wingAngle);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.9, r * 0.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Body (round, fuzzy)
    ctx.fillStyle = this.alertLevel === 2 ? '#220044' : '#110022';
    ctx.strokeStyle = this.alertLevel === 2 ? '#ff44ff' : '#bd00ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes - track player
    const eyeGlow = this.alertLevel === 2 ? 12 : 5;
    ctx.fillStyle = this.alertLevel === 2 ? '#ff4444' : '#ff2b2b';
    ctx.shadowBlur = eyeGlow;
    ctx.shadowColor = this.alertLevel === 2 ? '#ff4444' : '#ff2b2b';

    if (this.facing === 'right') {
      ctx.beginPath();
      ctx.arc(ex + 4, ey - 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 4, ey - 2, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(ex - 4, ey - 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - 4, ey - 2, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Aggro indicator
    if (this.alertLevel === 2) {
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', ex, ey - r - 10 + Math.sin(frameCount * 0.15) * 2);
    } else if (this.alertLevel === 1) {
      ctx.fillStyle = '#ffaa00';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('?', ex, ey - r - 8 + Math.sin(frameCount * 0.1) * 1);
    }
  }
}

// Projectile System
class Projectile {
  constructor(x, y, vx, vy, owner) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.r = owner === 'boss_orb' ? 8 : 6;
    this.owner = owner; // 'player' or 'enemy' or 'boss' or 'boss_sword' or 'boss_orb'
    this.life = owner === 'boss_orb' ? 240 : 180; // frames
  }

  update() {
    if (this.owner === 'boss_orb') {
      // Homing movement attraction
      const dx = player.x + player.width/2 - this.x;
      const dy = player.y + player.height/2 - this.y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist > 5) {
        this.vx += (dx / dist) * 0.11;
        this.vy += (dy / dist) * 0.11;
        const speed = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        const maxSpeed = 2.5;
        if (speed > maxSpeed) {
          this.vx = (this.vx / speed) * maxSpeed;
          this.vy = (this.vy / speed) * maxSpeed;
        }
      }
      
      // Spawn trail particles
      if (frameCount % 4 === 0) {
        particles.push(new Particle(
          this.x,
          this.y,
          (Math.random() - 0.5) * 0.5,
          (Math.random() - 0.5) * 0.5,
          'rgba(255, 200, 55, 0.4)',
          4.5,
          15
        ));
      }
    }

    this.x += this.vx;
    this.y += this.vy;
    this.life--;

    // Collision check
    if (this.owner === 'enemy' || this.owner === 'boss' || this.owner === 'boss_sword' || this.owner === 'boss_orb') {
      if (checkOverlap(this.x - this.r, this.y - this.r, this.r*2, this.r*2, player.x, player.y, player.width, player.height)) {
        player.takeDamage(1, this.x);
        this.life = 0; // kill projectile
      }
    }
    
    // Check solid hit (sword walls can fly through normal walls to make it a true challenge)
    if (this.owner !== 'boss_sword' && checkCollisionRect(this.x - this.r, this.y - this.r, this.r*2, this.r*2)) {
      this.life = 0;
    }
  }

  draw() {
    ctx.save();
    
    if (this.owner === 'boss_sword') {
      // Draw glowing horizontal swords with trail effect
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#fff5cc';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const direction = this.vx > 0 ? 1 : -1;
      
      // Trail glow
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.moveTo(this.x - 25 * direction - camera.x, this.y - camera.y);
      ctx.lineTo(this.x + 20 * direction - camera.x, this.y - camera.y);
      ctx.lineWidth = 6;
      ctx.stroke();
      
      ctx.globalAlpha = 1.0;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.x - 20 * direction - camera.x, this.y - camera.y);
      ctx.lineTo(this.x + 20 * direction - camera.x, this.y - camera.y);
      // Sword crossguard
      ctx.moveTo(this.x - 8 * direction - camera.x, this.y - 7 - camera.y);
      ctx.lineTo(this.x - 8 * direction - camera.x, this.y + 7 - camera.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
    } else if (this.owner === 'boss_orb') {
      // Pulsing golden homing orb with trail glow
      const pulse = 1 + Math.sin(frameCount * 0.15) * 0.3;
      const grad = ctx.createRadialGradient(this.x - camera.x, this.y - camera.y, 0, this.x - camera.x, this.y - camera.y, this.r * 2.2 * pulse);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, '#ffc837');
      grad.addColorStop(0.7, 'rgba(255, 200, 55, 0.3)');
      grad.addColorStop(1, 'rgba(255, 200, 55, 0)');
      ctx.fillStyle = grad;
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#ffc837';
      ctx.beginPath();
      ctx.arc(this.x - camera.x, this.y - camera.y, this.r * 2.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (this.owner === 'boss') {
      // White-golden daggers with radiant glow
      const grad = ctx.createRadialGradient(this.x - camera.x, this.y - camera.y, 0, this.x - camera.x, this.y - camera.y, this.r * 2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, '#ffe082');
      grad.addColorStop(0.8, 'rgba(255, 224, 130, 0.2)');
      grad.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = grad;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#ffe082';
      ctx.beginPath();
      ctx.arc(this.x - camera.x, this.y - camera.y, this.r * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      // Default flyer/crawler projectiles
      const grad = ctx.createRadialGradient(this.x - camera.x, this.y - camera.y, 0, this.x - camera.x, this.y - camera.y, this.r * 1.5);
      grad.addColorStop(0, '#c77dff');
      grad.addColorStop(0.5, '#3c096c');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x - camera.x, this.y - camera.y, this.r * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
  }
}

let projectiles = [];

// Boss - The Radiance
const boss = {
  active: false,
  x: 480,
  y: -100, // drops in dramatically
  width: 100,
  height: 120,
  hp: 1000,
  maxHp: 1000,
  state: 'intro', // 'intro', 'idle', 'teleport', 'projectiles', 'beams_prep', 'swordwall_prep', 'homing', 'roar', 'dead'
  stateTimer: 0,
  actionCount: 0,
  facing: 'left',
  opacity: 1.0,
  
  // Phase management
  phase: 1,
  flashFrames: 0,
  hoverOffset: 0,
  shieldTimer: 0,
  arenaSpikesGenerated: false,
  nameRevealed: false,

  update() {
    if (!this.active || gameState !== STATES.PLAYING) return;

    if (this.flashFrames > 0) this.flashFrames--;
    this.hoverOffset += 0.05;

    this.facing = player.x > this.x ? 'right' : 'left';

    // AI State Machine
    this.stateTimer--;

    // Contact damage to player
    if (this.state !== 'intro' && this.state !== 'dead') {
      if (checkOverlap(this.x - this.width/2, this.y - this.height/2, this.width, this.height, player.x, player.y, player.width, player.height)) {
        player.takeDamage(1, this.x);
      }
    }

    switch (this.state) {
      case 'intro':
        // Fall from ceiling slowly, emitting light
        if (this.y < 230) {
          this.y += 3.5;
          // Dense glow particles during descent
          if (frameCount % 2 === 0) {
            particles.push(new Particle(
              this.x + (Math.random()-0.5)*120, this.y + (Math.random()-0.5)*120,
              (Math.random()-0.5)*3, (Math.random()-0.5)*3,
              'rgba(255, 235, 150, 0.5)', 5, 20
            ));
          }
          // Trailing light columns during descent
          if (frameCount % 4 === 0) {
            particles.push(new Particle(
              this.x + (Math.random()-0.5)*30, this.y + 60,
              0, Math.random()*1.5 + 0.5,
              'rgba(255, 200, 55, 0.6)', 3, 25
            ));
          }
        } else {
          this.y = 230;
          this.state = 'idle';
          this.stateTimer = 80;
          playSound('boss_roar');
          triggerScreenShake(30, 40);
          
          // Screen flash effect
          particles.push(new Particle(
            this.x, this.y, 0, 0,
            'rgba(255, 255, 255, 0.9)', 800, 20
          ));
          
          // Massive intro ring explosion
          for (let angle = 0; angle < Math.PI*2; angle += Math.PI/8) {
            const speed = 6;
            particles.push(new Particle(
              this.x, this.y,
              Math.cos(angle)*speed, Math.sin(angle)*speed,
              '#ffe082', 8, 35
            ));
          }
          // Second ring
          for (let angle = 0; angle < Math.PI*2; angle += Math.PI/12) {
            const speed = 3.5;
            particles.push(new Particle(
              this.x, this.y,
              Math.cos(angle)*speed, Math.sin(angle)*speed,
              'rgba(255, 255, 255, 0.7)', 6, 30
            ));
          }
          
          // Reveal boss name with dramatic delay
          setTimeout(() => {
            const bossHud = document.getElementById('boss-hud');
            if (bossHud && !this.nameRevealed) {
              this.nameRevealed = true;
              bossHud.classList.add('visible');
            }
          }, 800);
        }
        break;

      case 'idle':
        // Hover gently in place
        this.y = 220 + Math.sin(this.hoverOffset) * 10;
        
        // Ambient radiant particles during idle
        if (frameCount % 5 === 0) {
          particles.push(new Particle(
            this.x + (Math.random()-0.5)*80, this.y + (Math.random()-0.5)*80,
            (Math.random()-0.5)*0.8, -Math.random()*1.2 - 0.3,
            this.phase === 2 ? 'rgba(255, 140, 0, 0.35)' : 'rgba(255, 235, 150, 0.35)',
            3, 18
          ));
        }
        
        if (this.stateTimer <= 0) {
          this.actionCount++;
          
          if (this.phase === 1 && this.hp < 550) {
            // Trigger phase 2 transition!
            this.state = 'roar';
            this.stateTimer = 110;
            this.phase = 2;
            playSound('boss_roar');
          } else {
            // Pick random attack
            const attacks = ['teleport', 'projectiles', 'beams', 'swordwall', 'homing'];
            const idx = Math.floor(Math.random() * attacks.length);
            const nextAttack = attacks[idx];
            
            if (nextAttack === 'teleport') {
              this.state = 'teleport';
              this.stateTimer = 35;
            } else if (nextAttack === 'projectiles') {
              this.state = 'projectiles';
              this.stateTimer = this.phase === 2 ? 45 : 60;
            } else if (nextAttack === 'beams') {
              this.state = 'beams_prep';
              this.stateTimer = this.phase === 2 ? 20 : 30;
            } else if (nextAttack === 'swordwall') {
              this.state = 'swordwall_prep';
              this.stateTimer = 25;
            } else if (nextAttack === 'homing') {
              this.state = 'homing';
              this.stateTimer = 45;
            }
          }
        }
        break;

      case 'teleport':
        // Disappear in light burst, reappear
        if (this.stateTimer === 18) {
          // Big light burst on vanish
          for (let i = 0; i < 25; i++) {
            particles.push(new Particle(
              this.x, this.y, 
              (Math.random() - 0.5)*10, (Math.random() - 0.5)*10,
              'rgba(255, 235, 150, 0.7)', 6, 25
            ));
          }
          // White flash
          particles.push(new Particle(
            this.x, this.y, 0, 0,
            'rgba(255, 255, 255, 0.6)', 60, 12
          ));
          // Reappear at different arena coordinates
          const targetCoords = [
            {x: 220, y: 220},
            {x: 480, y: 180},
            {x: 740, y: 220},
            {x: player.x > 480 ? 250 : 710, y: 240}
          ];
          const choice = targetCoords[Math.floor(Math.random() * targetCoords.length)];
          this.x = choice.x;
          this.y = choice.y;
          // Reappear burst
          for (let i = 0; i < 20; i++) {
            particles.push(new Particle(
              this.x, this.y,
              (Math.random() - 0.5)*9, (Math.random() - 0.5)*9,
              'rgba(255, 235, 150, 0.6)', 5, 22
            ));
          }
        }
        
        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = this.phase === 2 ? 15 : 30;
        }
        break;

      case 'projectiles':
        // Circular ring of golden light daggers
        if (this.stateTimer % (this.phase === 2 ? 15 : 20) === 0) {
          playSound('slash');
          // Charge-up glow burst before ring
          for (let i = 0; i < 8; i++) {
            particles.push(new Particle(
              this.x, this.y,
              (Math.random()-0.5)*3, (Math.random()-0.5)*3,
              this.phase === 2 ? 'rgba(255, 140, 0, 0.5)' : 'rgba(255, 235, 150, 0.5)',
              4, 15
            ));
          }
          for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 5) {
            const speed = 3.2;
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed;
            projectiles.push(new Projectile(this.x, this.y, vx, vy, 'boss'));
          }
        }

        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = this.phase === 2 ? 18 : 35;
        }
        break;

      case 'beams_prep':
        // Warning chimes: indicator paths are drawn
        if (this.stateTimer === 1) {
          playSound('boss_roar');
          // Spawn vertical beams: one on player, two random
          beams.push({ x: player.x + player.width/2, w: 32, timer: 25, active: false });
          beams.push({ x: 100 + Math.random()*260, w: 32, timer: 25, active: false });
          beams.push({ x: 600 + Math.random()*260, w: 32, timer: 25, active: false });
          
          if (this.phase === 2) {
            // Extra beam in phase 2
            beams.push({ x: 300 + Math.random()*360, w: 32, timer: 25, active: false });
          }
          
          // Charge-up particles from boss
          for (let i = 0; i < 12; i++) {
            particles.push(new Particle(
              this.x + (Math.random()-0.5)*60, this.y + (Math.random()-0.5)*60,
              (Math.random()-0.5)*4, (Math.random()-0.5)*4,
              this.phase === 2 ? 'rgba(255, 140, 0, 0.5)' : 'rgba(255, 235, 150, 0.5)',
              5, 20
            ));
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = this.phase === 2 ? 20 : 40;
        }
        break;

      case 'swordwall_prep':
        // Horizontal sword walls
        if (this.stateTimer === 1) {
          playSound('slash');
          const side = player.x > 480 ? 'left' : 'right';
          const startX = side === 'left' ? 40 : 920;
          const direction = side === 'left' ? 1 : -1;
          
          // Charge-up glow at spawn point
          for (let i = 0; i < 10; i++) {
            particles.push(new Particle(
              startX, 100 + Math.random()*300,
              direction * (Math.random()*2 + 1), (Math.random()-0.5)*2,
              'rgba(255, 235, 150, 0.5)', 4, 18
            ));
          }
          
          // Slots: leave 2 random slots empty as safety gaps
          const slotsY = [60, 130, 200, 270, 340, 410];
          const emptySlotIndex1 = Math.floor(Math.random() * slotsY.length);
          let emptySlotIndex2 = Math.floor(Math.random() * slotsY.length);
          while (emptySlotIndex2 === emptySlotIndex1) {
            emptySlotIndex2 = Math.floor(Math.random() * slotsY.length);
          }
          
          slotsY.forEach((sy, idx) => {
            if (idx !== emptySlotIndex1 && idx !== emptySlotIndex2) {
              projectiles.push(new Projectile(startX, sy, direction * (this.phase === 2 ? 5.2 : 3.8), 0, 'boss_sword'));
            }
          });
          
          showHint("⚠️ SWORD WALL! Find the gap!", 120);
        }
        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = this.phase === 2 ? 30 : 50;
        }
        break;

      case 'homing':
        // Spawn 2 homing light orbs
        if (this.stateTimer === 35 || this.stateTimer === 15) {
          playSound('slash');
          // Charge-up burst
          for (let i = 0; i < 8; i++) {
            particles.push(new Particle(
              this.x + (this.stateTimer === 35 ? -30 : 30), this.y,
              (Math.random()-0.5)*4, (Math.random()-0.5)*4,
              'rgba(255, 200, 55, 0.5)', 4, 15
            ));
          }
          projectiles.push(new Projectile(
            this.x + (this.stateTimer === 35 ? -30 : 30), 
            this.y, 
            (Math.random()-0.5)*2, 
            -1.5, 
            'boss_orb'
          ));
        }
        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = this.phase === 2 ? 25 : 45;
        }
        break;

      case 'roar':
        // Phase 2 transition - dramatic transformation
        triggerScreenShake(6, 8);
        
        // Continuous light burst from boss center
        if (this.stateTimer % 3 === 0) {
          particles.push(new Particle(
            this.x + (Math.random()-0.5)*40, this.y + (Math.random()-0.5)*40,
            (Math.random()-0.5)*6, (Math.random()-0.5)*6,
            this.phase === 2 ? 'rgba(255, 140, 0, 0.6)' : 'rgba(255, 235, 150, 0.6)',
            6, 25
          ));
        }
        
        // Rain of projectiles from ceiling
        if (this.stateTimer % 6 === 0) {
          projectiles.push(new Projectile(
            40 + Math.random() * 880, 
            20, 
            0, 
            4.0 + Math.random() * 2.0, 
            'boss'
          ));
          playSound('slash');
        }

        // Expanding ring particles during roar
        if (this.stateTimer % 15 === 0 && this.stateTimer > 30) {
          for (let angle = 0; angle < Math.PI*2; angle += Math.PI/10) {
            particles.push(new Particle(
              this.x, this.y,
              Math.cos(angle)*4, Math.sin(angle)*4,
              '#ff8c00', 5, 20
            ));
          }
        }

        if (this.stateTimer <= 0) {
          this.state = 'idle';
          this.stateTimer = 20;
          
          if (!this.arenaSpikesGenerated) {
            this.arenaSpikesGenerated = true;
            currentRoom.platforms.push({ x: 20, y: 450, w: 140, h: 30, type: 'spike' });
            currentRoom.platforms.push({ x: 800, y: 450, w: 140, h: 30, type: 'spike' });
            showHint("⚠️ THE LIGHT BURNS! PLATFORM SPIKES ACTIVATED!", 180);
          }
        }
        break;

      case 'dead':
        // Death animation - boss sinks and fades
        this.y += 0.4;
        this.opacity = Math.max(0, this.opacity - 0.008);
        
        // Continuous death particles
        if (this.stateTimer % 4 === 0) {
          particles.push(new Particle(
            this.x + (Math.random()-0.5)*60, this.y + (Math.random()-0.5)*60,
            (Math.random()-0.5)*3, -Math.random()*2 - 1,
            'rgba(255, 255, 255, 0.6)', 4, 30
          ));
        }
        
        // Expanding death shockwave rings
        if (this.stateTimer % 20 === 0 && this.stateTimer > 10) {
          for (let angle = 0; angle < Math.PI*2; angle += Math.PI/12) {
            particles.push(new Particle(
              this.x, this.y,
              Math.cos(angle)*3, Math.sin(angle)*3,
              'rgba(255, 200, 55, 0.5)', 5, 25
            ));
          }
        }
        
        if (this.stateTimer <= 0) {
          // Hide boss HUD on death
          const bossHud = document.getElementById('boss-hud');
          bossHud.classList.remove('visible');
          
          // Final massive light explosion
          for (let i = 0; i < 60; i++) {
            particles.push(new Particle(
              this.x, this.y,
              (Math.random() - 0.5) * 10,
              (Math.random() - 0.5) * 10,
              i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#ffe082' : '#ffc837'),
              Math.random() * 8 + 4,
              60 + Math.random() * 30
            ));
          }
          // White screen flash
          particles.push(new Particle(
            this.x, this.y, 0, 0,
            'rgba(255, 255, 255, 0.95)', 900, 25
          ));
          
          this.active = false;
          winGame();
        }
        break;
    }
  },

  takeDamage(dmg) {
    if (this.state === 'intro' || this.state === 'dead' || !this.active) return;
    
    this.hp -= dmg;
    this.flashFrames = 10;
    
    updateHUD();

    // Damage sparks - more dramatic
    for (let i = 0; i < 8; i++) {
      particles.push(new Particle(
        this.x + (Math.random()-0.5)*this.width,
        this.y + (Math.random()-0.5)*this.height,
        (Math.random()-0.5)*5,
        (Math.random()-0.5)*5,
        '#bd00ff',
        4,
        18
      ));
    }
    // White flash particles on hit
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + (Math.random()-0.5)*30,
        this.y + (Math.random()-0.5)*30,
        (Math.random()-0.5)*3,
        (Math.random()-0.5)*3,
        '#ffffff',
        3,
        12
      ));
    }

    if (this.hp <= 0) {
      this.state = 'dead';
      this.stateTimer = 90; // Wait 1.5 seconds of death animation before win
      playSound('death');
      triggerScreenShake(30, 70);
      
      // Giant explosion particles - multi-layered
      for (let i = 0; i < 50; i++) {
        particles.push(new Particle(
          this.x, this.y,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          i % 2 === 0 ? 'rgba(255, 255, 255, 0.8)' : 'rgba(255, 235, 150, 0.8)',
          Math.random() * 8 + 4,
          60
        ));
      }
      // Golden ring explosion
      for (let angle = 0; angle < Math.PI*2; angle += Math.PI/8) {
        particles.push(new Particle(
          this.x, this.y,
          Math.cos(angle)*6, Math.sin(angle)*6,
          '#ffe082', 7, 40
        ));
      }
    }
  },

  draw() {
    if (!this.active) return;
    
    ctx.save();
    ctx.globalAlpha = this.opacity;
    
    const bx = this.x - camera.x;
    const by = this.y - camera.y;

    if (this.flashFrames > 0 && Math.floor(this.flashFrames / 2) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, this.width/2 * 1.2, 0, Math.PI*2);
      ctx.fill();
    } else {
      // Pulsing glow aura (breathe effect)
      const pulseSize = 1.25 + Math.sin(this.hoverOffset * 2) * 0.15;
      const glowGrad = ctx.createRadialGradient(bx, by, 0, bx, by, this.width * pulseSize);
      if (this.phase === 2) {
        glowGrad.addColorStop(0, 'rgba(255, 140, 0, 0.5)');
        glowGrad.addColorStop(0.3, 'rgba(255, 100, 0, 0.25)');
        glowGrad.addColorStop(0.6, 'rgba(255, 60, 0, 0.1)');
      } else {
        glowGrad.addColorStop(0, 'rgba(255, 235, 150, 0.45)');
        glowGrad.addColorStop(0.3, 'rgba(255, 215, 0, 0.2)');
        glowGrad.addColorStop(0.6, 'rgba(255, 200, 55, 0.08)');
      }
      glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
      
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(bx, by, this.width * pulseSize, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright core glow
      const coreGrad = ctx.createRadialGradient(bx, by, 0, bx, by, 25);
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(bx, by, 25, 0, Math.PI * 2);
      ctx.fill();

      // Draw Golden Wings with wing trail
      const wingColor = this.phase === 2 ? '#ff9800' : '#ffe082';
      const wingHighlight = this.phase === 2 ? '#ffb74d' : '#fff8e1';
      ctx.fillStyle = wingColor;
      ctx.strokeStyle = wingHighlight;
      ctx.lineWidth = 2.5;
      
      const wingWaving = Math.sin(this.hoverOffset * 2.5) * 18;
      
      // Left wings
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 75, by - 85 + wingWaving, bx - 90, by - 40 + wingWaving);
      ctx.quadraticCurveTo(bx - 55, by + 12, bx, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx, by + 10);
      ctx.quadraticCurveTo(bx - 65, by - 8 + wingWaving, bx - 75, by + 22 + wingWaving);
      ctx.quadraticCurveTo(bx - 45, by + 42, bx, by + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right wings
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 75, by - 85 - wingWaving, bx + 90, by - 40 - wingWaving);
      ctx.quadraticCurveTo(bx + 55, by + 12, bx, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx, by + 10);
      ctx.quadraticCurveTo(bx + 65, by - 8 - wingWaving, bx + 75, by + 22 - wingWaving);
      ctx.quadraticCurveTo(bx + 45, by + 42, bx, by + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Body (Fluffy moth body)
      ctx.fillStyle = '#f5f5f0';
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(bx, by + 10, 22, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fluffy Collar
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by - 15, 18, 0, Math.PI*2);
      ctx.arc(bx - 12, by - 15, 14, 0, Math.PI*2);
      ctx.arc(bx + 12, by - 15, 14, 0, Math.PI*2);
      ctx.fill();

      // Crown / Horns of Light
      const hornGlow = this.phase === 2 ? '#ff9800' : '#ffffff';
      ctx.strokeStyle = hornGlow;
      ctx.lineWidth = 3.5;
      ctx.fillStyle = hornGlow;
      ctx.shadowBlur = 6;
      ctx.shadowColor = hornGlow;
      
      const hornY = by - 32;
      ctx.beginPath();
      // Center horn
      ctx.moveTo(bx, hornY + 10);
      ctx.lineTo(bx, hornY - 20);
      ctx.lineTo(bx - 3, hornY + 10);
      
      // Left horn 1
      ctx.moveTo(bx - 6, hornY + 10);
      ctx.quadraticCurveTo(bx - 14, hornY - 12, bx - 17, hornY - 16);
      ctx.lineTo(bx - 9, hornY + 10);
      
      // Left horn 2
      ctx.moveTo(bx - 12, hornY + 10);
      ctx.quadraticCurveTo(bx - 22, hornY - 4, bx - 27, hornY - 6);
      ctx.lineTo(bx - 15, hornY + 10);

      // Right horn 1
      ctx.moveTo(bx + 6, hornY + 10);
      ctx.quadraticCurveTo(bx + 14, hornY - 12, bx + 17, hornY - 16);
      ctx.lineTo(bx + 9, hornY + 10);
      
      // Right horn 2
      ctx.moveTo(bx + 12, hornY + 10);
      ctx.quadraticCurveTo(bx + 22, hornY - 4, bx + 27, hornY - 6);
      ctx.lineTo(bx + 15, hornY + 10);
      
      ctx.stroke();
      ctx.fill();
      ctx.shadowBlur = 0;

      // Face/Head (Mask-like)
      ctx.fillStyle = '#eceff1';
      ctx.strokeStyle = '#b0bec5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by - 24, 13, 0, Math.PI*2);
      ctx.fill();
      ctx.stroke();

      // Glowing Eyes with pulsing intensity
      const eyeGlow = this.phase === 2 ? '#ff6d00' : '#ffab00';
      const eyePulse = 6 + Math.sin(this.hoverOffset * 4) * 3;
      ctx.fillStyle = eyeGlow;
      ctx.shadowBlur = eyePulse;
      ctx.shadowColor = eyeGlow;
      ctx.beginPath();
      ctx.ellipse(bx - 5, by - 24, 3, 5, 0.1, 0, Math.PI*2);
      ctx.ellipse(bx + 5, by - 24, 3, 5, -0.1, 0, Math.PI*2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    
    ctx.restore();
  }
};

// Shockwave Emitter (Slam Attack)
class Shockwave {
  constructor(x, y, dir) {
    this.x = x;
    this.y = y;
    this.dir = dir; // -1 or 1
    this.speed = 4.5;
    this.w = 12;
    this.h = 42;
    this.life = 120; // frames
  }

  update() {
    this.x += this.dir * this.speed;
    this.life--;

    // Collision check
    if (checkOverlap(this.x - this.w/2, this.y - this.h, this.w, this.h, player.x, player.y, player.width, player.height)) {
      player.takeDamage(1, this.x);
    }

    // Boundary check
    if (this.x < 20 || this.x > 940) {
      this.life = 0;
    }
  }

  draw() {
    ctx.save();
    
    const alpha = Math.min(1.0, this.life / 20);
    ctx.globalAlpha = alpha;
    
    const grad = ctx.createLinearGradient(this.x - this.w/2 - camera.x, 0, this.x + this.w/2 - camera.x, 0);
    grad.addColorStop(0, 'rgba(189, 0, 255, 0)');
    grad.addColorStop(0.5, '#ff0055');
    grad.addColorStop(1, 'rgba(189, 0, 255, 0)');
    
    ctx.fillStyle = grad;
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ff0055';
    
    ctx.beginPath();
    ctx.rect(this.x - this.w/2 - camera.x, this.y - this.h - camera.y, this.w, this.h);
    ctx.fill();
    
    ctx.restore();
  }
}

let shockwaves = [];

// Helper Collision Functions
function checkCollisionRect(rx, ry, rw, rh) {
  // Check room bounds
  if (rx < 0 || rx + rw > currentRoom.width || ry < 0 || ry + rh > currentRoom.height) {
    return true;
  }
  
  // Check solid platforms
  for (let i = 0; i < currentRoom.platforms.length; i++) {
    const plat = currentRoom.platforms[i];
    if (plat.type === 'normal' || (plat.type === 'gate' && !plat.unlocked)) {
      if (checkOverlap(rx, ry, rw, rh, plat.x, plat.y, plat.w, plat.h)) {
        return true;
      }
    }
  }
  return false;
}

function checkOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// Reset Room State
function initRoom(idx) {
  currentRoomIndex = idx;
  currentRoom = ROOMS[idx];
  
  player.x = currentRoom.spawnX;
  player.y = currentRoom.spawnY;
  player.vx = 0;
  player.vy = 0;
  player.respawnX = currentRoom.spawnX;
  player.respawnY = currentRoom.spawnY;
  
  // Wipe state lists
  projectiles = [];
  shockwaves = [];
  particles = [];
  
  // Instantiate enemies
  currentRoom.enemies = currentRoom.enemiesData.map(data => new Enemy(data));
  
  // Reset lock triggers
  if (idx === 0) {
    const gate = currentRoom.platforms.find(p => p.type === 'gate');
    if (gate) gate.unlocked = false;
  }

  // Setup Boss Arena
  if (idx === 2) {
    visitedRoom3 = true;
    boss.active = true;
    boss.hp = boss.maxHp;
    boss.x = 480;
    boss.y = -120;
    boss.state = 'intro';
    boss.phase = 1;
    boss.arenaSpikesGenerated = false;
    boss.nameRevealed = false;
    // Remove dynamic spikes from platform list if playing again
    currentRoom.platforms = currentRoom.platforms.filter(p => !(p.type === 'spike'));
    
    const bossHud = document.getElementById('boss-hud');
    bossHud.classList.remove('hidden');
    bossHud.classList.remove('visible');
    updateHUD();
  } else {
    boss.active = false;
    const bossHud = document.getElementById('boss-hud');
    bossHud.classList.add('hidden');
    bossHud.classList.remove('visible');
  }

  // Update HTML text
  document.getElementById('areaTitle').innerText = currentRoom.name;
  document.querySelector('.area-subtitle').innerText = currentRoom.subtitle;

  // Flash Area Card Overlay
  const areaCard = document.getElementById('area-card');
  areaCard.classList.remove('show');
  void areaCard.offsetWidth; // Trigger reflow
  areaCard.classList.add('show');
  
  // Show tutorial hints
  showHint(currentRoom.gateHint, 300);
}

// Hint Text System
let hintTimer = 0;
function showHint(text, duration) {
  const hintEl = document.getElementById('game-hint');
  hintEl.innerText = text;
  hintEl.classList.add('show');
  hintTimer = duration;
}

function updateHint() {
  if (hintTimer > 0) {
    hintTimer--;
    if (hintTimer <= 0) {
      document.getElementById('game-hint').classList.remove('show');
    }
  }
}

// Screen Shake helper
function triggerScreenShake(duration, intensity) {
  camera.shakeTimer = duration;
  camera.shakeIntensity = intensity;
}

function updateCameraShake() {
  if (camera.shakeTimer > 0) {
    camera.shakeTimer--;
    camera.x += (Math.random() - 0.5) * camera.shakeIntensity;
    camera.y += (Math.random() - 0.5) * camera.shakeIntensity;
  }
}

// Win Condition
function getPart1() { return bossDefeated ? "void_" : "fail1_"; }
function getPart2() { return pogoCount >= 1 ? "knight_" : "fail2_"; }
function getPart3() { return visitedRoom3 ? "radiance_" : "fail3_"; }
function getPart4() { return gameState === STATES.VICTORY ? "key_99" : "fail4"; }

function decryptFlag() {
  const key = getPart1() + getPart2() + getPart3() + getPart4();
  const encrypted = [51, 55, 38, 53, 36, 3, 94, 5, 11, 88, 3, 0, 0, 82, 9, 41, 80, 0, 16, 58, 110, 5, 58, 13, 55, 10, 102, 6, 95, 27, 16, 31, 7, 19];
  let flag = "";
  for (let i = 0; i < encrypted.length; i++) {
    flag += String.fromCharCode(encrypted[i] ^ key.charCodeAt(i % key.length));
  }
  return flag;
}

function winGame() {
  bossDefeated = true;
  gameState = STATES.VICTORY;
  playSound('victory');

  const flagEl = document.getElementById('flagText');
  flagEl.innerText = decryptFlag();

  document.getElementById('statBoss').innerText = bossDefeated ? 'Yes' : 'No';
  document.getElementById('statPogo').innerText = pogoCount;
  document.getElementById('statRooms').innerText = currentRoomIndex + 1 + ' / 3';
  document.getElementById('statHP').innerText = player.hp + ' / ' + player.maxHp;
  document.getElementById('statSoul').innerText = player.soul + ' / ' + player.maxSoul;
  document.getElementById('statState').innerText = gameState;
  document.getElementById('victory-screen').classList.remove('hidden');
}

// HUD Visual Updates
function updateHUD() {
  // Health Masks UI
  const masksContainer = document.getElementById('masksContainer');
  masksContainer.innerHTML = '';
  for (let i = 0; i < player.maxHp; i++) {
    const mask = document.createElement('div');
    mask.className = 'mask';
    if (i >= player.hp) {
      mask.classList.add('damaged');
    }
    masksContainer.appendChild(mask);
  }

  // SOUL fill percentage
  const soulFill = document.getElementById('soulFill');
  const pct = Math.min(100, (player.soul / player.maxSoul) * 100);
  soulFill.style.height = `${pct}%`;

  // Boss HP Bar
  if (boss.active) {
    const hpPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
    document.getElementById('bossHpFill').style.width = `${hpPct}%`;
    setTimeout(() => {
      const catchup = document.getElementById('bossHpCatchup');
      if (catchup) catchup.style.width = `${hpPct}%`;
    }, 400);
  }
}

// Player AABB Collisions resolution
function resolveCollisions() {
  // Horizontal movement resolve
  player.x += player.vx;
  
  // Left/Right boundaries
  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  } else if (player.x + player.width > currentRoom.width) {
    player.x = currentRoom.width - player.width;
    player.vx = 0;
  }

  // Solid platform collisions horizontally
  currentRoom.platforms.forEach(plat => {
    if (plat.type === 'normal' || (plat.type === 'gate' && !plat.unlocked)) {
      if (checkOverlap(player.x, player.y, player.width, player.height, plat.x, plat.y, plat.w, plat.h)) {
        if (player.vx > 0) {
          player.x = plat.x - player.width;
        } else if (player.vx < 0) {
          player.x = plat.x + plat.w;
        }
        player.vx = 0;
      }
    }
  });

  // Vertical movement resolve
  player.grounded = false;
  player.y += player.vy;

  // Floor/Ceiling boundaries
  if (player.y < 0) {
    player.y = 0;
    player.vy = 0;
  } else if (player.y + player.height > currentRoom.height) {
    // Falling off map kills the player
    player.takeDamage(1, player.x);
    player.y = player.respawnY;
    player.x = player.respawnX;
    player.vy = 0;
    player.vx = 0;
  }

  // Solid platform collisions vertically
  currentRoom.platforms.forEach(plat => {
    if (plat.type === 'normal' || (plat.type === 'gate' && !plat.unlocked)) {
      if (checkOverlap(player.x, player.y, player.width, player.height, plat.x, plat.y, plat.w, plat.h)) {
        if (player.vy > 0) {
          player.y = plat.y - player.height;
          player.vy = 0;
          player.grounded = true;
        } else if (player.vy < 0) {
          player.y = plat.y + plat.h;
          player.vy = 0;
        }
      }
    }
  });

  // Check Hazard (Spike) collisions
  currentRoom.platforms.forEach(plat => {
    if (plat.type === 'spike') {
      if (checkOverlap(player.x + 3, player.y + 3, player.width - 6, player.height - 3, plat.x, plat.y, plat.w, plat.h)) {
        player.takeDamage(1, plat.x + plat.w/2);
        if (player.hp > 0) {
          // Reset to respawn point (last safe ground)
          player.x = player.respawnX;
          player.y = player.respawnY;
          player.vx = 0;
          player.vy = 0;
        }
      }
    }
  });

  // Check Moving Saw collisions
  currentRoom.movingHazards.forEach(saw => {
    const distX = Math.abs(saw.x - (player.x + player.width/2));
    const distY = Math.abs(saw.y - (player.y + player.height/2));
    
    // Circle vs AABB simple approximation
    if (distX < (player.width/2 + saw.r - 2) && distY < (player.height/2 + saw.r - 2)) {
      player.takeDamage(1, saw.x);
      if (player.hp > 0) {
        player.x = player.respawnX;
        player.y = player.respawnY;
        player.vx = 0;
        player.vy = 0;
      }
    }
  });

  // Check Portal / Exit collision
  const door = currentRoom.platforms.find(p => p.type === 'portal');
  if (door && checkOverlap(player.x, player.y, player.width, player.height, door.x, door.y, door.w, door.h)) {
    // Transition to next room!
    if (currentRoomIndex < ROOMS.length - 1) {
      initRoom(currentRoomIndex + 1);
    }
  }
}

// Update Moving Saw Paths
function updateHazards() {
  currentRoom.movingHazards.forEach(saw => {
    if (saw.rangeY) {
      saw.y += saw.vy;
      if (saw.y <= saw.rangeY[0] || saw.y >= saw.rangeY[1]) {
        saw.vy = -saw.vy;
      }
    }
    if (saw.rangeX) {
      saw.x += saw.vx;
      if (saw.x <= saw.rangeX[0] || saw.x >= saw.rangeX[1]) {
        saw.vx = -saw.vx;
      }
    }
  });
}

// Drawing Functions
function drawBackground() {
  // Clear with dark sky blue-grey
  ctx.fillStyle = '#050409';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Parallax pillars / silhouette background
  ctx.fillStyle = '#090712';
  ctx.save();
  // We offset the background columns based on camera x * 0.3
  const offset = -(camera.x * 0.35) % 320;
  for (let i = 0; i < 5; i++) {
    const rx = i * 320 + offset;
    ctx.fillRect(rx + 60, 0, 80, canvas.height);
    ctx.fillRect(rx + 200, 0, 40, canvas.height);
  }
  ctx.restore();

  // Floating background dust particles
  ctx.fillStyle = 'rgba(165, 243, 252, 0.04)';
  for (let i = 0; i < 15; i++) {
    const rx = ((i * 120 + frameCount * 0.25) % canvas.width);
    const ry = (Math.sin(frameCount * 0.01 + i) * 60 + i * 40) % canvas.height;
    ctx.beginPath();
    ctx.arc(rx, ry, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw low-opacity mist clouds drifting (adds intense cave atmosphere)
  ctx.fillStyle = 'rgba(75, 85, 105, 0.04)';
  for (let i = 0; i < 3; i++) {
    const mx = (frameCount * (0.2 + i * 0.08) + i * 350) % (canvas.width + 400) - 200;
    const my = 150 + Math.sin(frameCount * 0.008 + i) * 60;
    ctx.beginPath();
    ctx.arc(mx, my, 130 + i * 40, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoom() {
  // Draw Solid Platforms
  currentRoom.platforms.forEach(plat => {
    if (plat.type === 'normal') {
      // Draw Dark Gothic Bricks
      ctx.fillStyle = '#0e0b16';
      ctx.strokeStyle = '#221935';
      ctx.lineWidth = 1;
      ctx.fillRect(plat.x - camera.x, plat.y - camera.y, plat.w, plat.h);
      ctx.strokeRect(plat.x - camera.x, plat.y - camera.y, plat.w, plat.h);

      // Cyan neon highlights on top surface
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(plat.x - camera.x, plat.y - camera.y);
      ctx.lineTo(plat.x + plat.w - camera.x, plat.y - camera.y);
      ctx.stroke();
    } else if (plat.type === 'gate' && !plat.unlocked) {
      // Draw security grid / laser gate
      ctx.strokeStyle = 'rgba(189, 0, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // Draw bars
      for (let gy = plat.y; gy < plat.y + plat.h; gy += 15) {
        ctx.moveTo(plat.x - camera.x, gy - camera.y);
        ctx.lineTo(plat.x + plat.w - camera.x, gy - camera.y + 6);
      }
      ctx.stroke();

      // Outer pillars
      ctx.fillStyle = '#110022';
      ctx.fillRect(plat.x - 3 - camera.x, plat.y - camera.y, plat.w + 6, plat.h);
      ctx.strokeRect(plat.x - 3 - camera.x, plat.y - camera.y, plat.w + 6, plat.h);
    } else if (plat.type === 'spike') {
      // Draw spikes
      ctx.fillStyle = '#1e0505';
      ctx.strokeStyle = '#ff2b2b';
      ctx.lineWidth = 1.5;
      
      const spikeW = 16;
      const spikeCount = Math.ceil(plat.w / spikeW);
      for (let i = 0; i < spikeCount; i++) {
        const sx = plat.x + i * spikeW;
        ctx.beginPath();
        ctx.moveTo(sx - camera.x, plat.y + plat.h - camera.y);
        ctx.lineTo(sx + spikeW/2 - camera.x, plat.y - camera.y);
        ctx.lineTo(sx + spikeW - camera.x, plat.y + plat.h - camera.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (plat.type === 'portal') {
      // Draw glowing void vortex
      ctx.save();
      const pulse = Math.sin(frameCount * 0.08) * 6;
      const grad = ctx.createRadialGradient(
        plat.x + plat.w/2 - camera.x, plat.y + plat.h/2 - camera.y, 2,
        plat.x + plat.w/2 - camera.x, plat.y + plat.h/2 - camera.y, plat.w + pulse
      );
      grad.addColorStop(0, '#000000');
      grad.addColorStop(0.3, '#bd00ff');
      grad.addColorStop(0.8, '#00f0ff');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(
        plat.x + plat.w/2 - camera.x, plat.y + plat.h/2 - camera.y, 
        plat.w/2 + pulse*0.5, plat.h/2 + pulse, 
        0, 0, Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }
  });

  // Draw Moving Buzzsaws
  currentRoom.movingHazards.forEach(saw => {
    ctx.save();
    ctx.translate(saw.x - camera.x, saw.y - camera.y);
    ctx.rotate(frameCount * 0.18); // spin!

    // Draw central silver blade
    ctx.fillStyle = '#222533';
    ctx.strokeStyle = '#a5f3fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, saw.r - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw saw teeth
    ctx.fillStyle = '#a5f3fc';
    const teeth = 10;
    for (let i = 0; i < teeth; i++) {
      ctx.rotate((Math.PI * 2) / teeth);
      ctx.beginPath();
      ctx.moveTo(saw.r - 4, -4);
      ctx.lineTo(saw.r + 6, 0);
      ctx.lineTo(saw.r - 4, 4);
      ctx.fill();
    }

    // Small glowing core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI*2);
    ctx.fill();

    ctx.restore();
  });
}

function drawPlayer() {
  if (gameState !== STATES.PLAYING && gameState !== STATES.VICTORY) return;

  // === DASH GHOSTS ===
  playerGhosts.forEach(ghost => {
    ctx.save();
    ctx.globalAlpha = ghost.alpha;
    const gx = ghost.x - camera.x + 12;
    const gy = ghost.y - camera.y;
    const gDir = ghost.facing === 'right' ? 1 : -1;

    // Ghost cloak
    ctx.fillStyle = 'rgba(0, 240, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(gx, gy + 14);
    ctx.quadraticCurveTo(gx - 9 * gDir, gy + 28, gx - 10 * gDir, gy + ghost.height);
    ctx.lineTo(gx + 3 * gDir, gy + ghost.height);
    ctx.quadraticCurveTo(gx + 1 * gDir, gy + 18, gx, gy + 14);
    ctx.fill();
    // Ghost head
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.ellipse(gx, gy + 10, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ghost hood
    ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(gx - 9 * gDir, gy + 12);
    ctx.bezierCurveTo(gx - 10 * gDir, gy - 2, gx - 6 * gDir, gy - 12, gx + 1 * gDir, gy - 16);
    ctx.bezierCurveTo(gx + 8 * gDir, gy - 12, gx + 10 * gDir, gy - 2, gx + 9 * gDir, gy + 12);
    ctx.closePath();
    ctx.fill();
    // Ghost eyes
    ctx.fillStyle = 'rgba(0, 240, 255, 0.3)';
    ctx.beginPath();
    ctx.ellipse(gx - 2 * gDir, gy + 11, 1.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(gx + 4 * gDir, gy + 11, 2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Invulnerability blink
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer / 3) % 2 === 0) return;

  ctx.save();

  const px = player.x - camera.x;
  const py = player.y - camera.y;
  const d = player.facing === 'right' ? 1 : -1;
  const cx = px + 12;

  // Animation state
  const walking = player.grounded && Math.abs(player.vx) > 0.5;
  const falling = !player.grounded && player.vy > 1;
  const jumping = !player.grounded && player.vy <= 1;
  const idle = player.grounded && !walking && !player.isHealing;
  const attacking = player.isAttacking;

  const breathe = Math.sin(player.idlePhase) * 1.0;
  const walkPhase = player.walkCycle * 12;
  const walkBob = walking ? Math.abs(Math.sin(walkPhase)) * 3 : 0;

  // Body vertical offset from walk bob
  const bodyY = py - walkBob;

  // ===== LEGS =====
  const legTop = bodyY + 22;
  const legBot = py + player.height;
  const legSpread = 3;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = '#1a1a30';
  ctx.lineWidth = 3;

  if (jumping) {
    const tuck = 4;
    ctx.beginPath();
    ctx.moveTo(cx - legSpread, legTop + 2);
    ctx.lineTo(cx - legSpread - 1 * d, legBot - tuck);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + legSpread, legTop + 2);
    ctx.lineTo(cx + legSpread + 1 * d, legBot - tuck - 1);
    ctx.stroke();
  } else if (falling) {
    ctx.beginPath();
    ctx.moveTo(cx - legSpread, legTop + 2);
    ctx.lineTo(cx - legSpread, legBot + 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + legSpread, legTop + 2);
    ctx.lineTo(cx + legSpread, legBot + 3);
    ctx.stroke();
  } else if (walking) {
    const ls = Math.sin(walkPhase) * 5;
    const lr = Math.sin(walkPhase + Math.PI) * 5;
    ctx.beginPath();
    ctx.moveTo(cx - legSpread, legTop + 2);
    ctx.lineTo(cx - legSpread + ls, legBot);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + legSpread, legTop + 2);
    ctx.lineTo(cx + legSpread + lr, legBot);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - legSpread, legTop + 2);
    ctx.lineTo(cx - legSpread, legBot);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + legSpread, legTop + 2);
    ctx.lineTo(cx + legSpread, legBot);
    ctx.stroke();
  }

  // ===== CLOAK =====
  const cloakNeck = bodyY + 14 + breathe * 0.5;
  const cloakHem = py + player.height + 1;
  const sway = walking ? Math.sin(walkPhase) * 3 : Math.sin(player.idlePhase * 0.8) * 1;
  const trailSway = walking ? Math.sin(walkPhase + 1) * 4 : Math.sin(player.idlePhase * 0.6 + 0.5) * 1.5;
  const cloakBottomW = 12;

  // Cloak body
  ctx.fillStyle = '#1c1c32';
  ctx.strokeStyle = '#0e0e20';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cloakNeck);
  ctx.bezierCurveTo(
    cx - 7 * d - sway * 0.3, cloakNeck + 10,
    cx - cloakBottomW * d - sway, cloakHem - 8,
    cx - cloakBottomW * d - trailSway, cloakHem
  );
  ctx.lineTo(cx + 3 * d - trailSway * 0.15, cloakHem);
  ctx.bezierCurveTo(
    cx + 2 * d - sway * 0.2, cloakHem - 8,
    cx + 1 * d, cloakNeck + 10,
    cx, cloakNeck
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // ===== NEEDLE =====
  const armOriginX = cx + 3 * d;
  const armOriginY = bodyY + 18;
  let nailAngle;
  let armExtend = 10;

  if (attacking) {
    const prog = 1 - (player.attackTimer / player.attackDuration);
    const ease = 1 - Math.pow(1 - prog, 2);
    const swingRange = Math.PI * 0.9;
    if (player.attackDir === 'right') nailAngle = -swingRange / 2 + swingRange * ease;
    else if (player.attackDir === 'left') nailAngle = Math.PI - swingRange / 2 + swingRange * ease;
    else if (player.attackDir === 'up') nailAngle = -Math.PI / 2 - swingRange / 3 + swingRange / 1.5 * ease;
    else nailAngle = Math.PI / 2 - swingRange / 3 + swingRange / 1.5 * ease;
    armExtend = 13;
  } else {
    nailAngle = d > 0 ? Math.PI * 0.35 : Math.PI * 0.65;
    armExtend = 9 + Math.sin(player.idlePhase * 1.2) * 0.5;
  }

  const handX = armOriginX + Math.cos(nailAngle) * armExtend;
  const handY = armOriginY + Math.sin(nailAngle) * armExtend;

  // Arm - simple line
  ctx.strokeStyle = '#8888a0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(armOriginX, armOriginY);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Needle blade
  const bladeLen = 26;
  const bladeW = 2;
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(nailAngle);

  if (attacking) {
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#00f0ff';
  }

  // Blade - thin needle shape
  ctx.fillStyle = '#d0d4dc';
  ctx.strokeStyle = '#050508';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2, -bladeW);
  ctx.lineTo(bladeLen - 3, -bladeW + 0.3);
  ctx.lineTo(bladeLen, 0);
  ctx.lineTo(bladeLen - 3, bladeW - 0.3);
  ctx.lineTo(-2, bladeW);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Blade edge highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(0, -bladeW + 0.5);
  ctx.lineTo(bladeLen - 3, 0);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.restore();

  // Attack slash trail
  if (attacking) {
    ctx.save();
    const prog = 1 - (player.attackTimer / player.attackDuration);
    const trailAlpha = Math.max(0, 0.6 - prog * 0.8);
    ctx.globalAlpha = trailAlpha;
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#00f0ff';
    const trailR = 32;
    let tStart, tEnd;
    if (player.attackDir === 'right') { tStart = -Math.PI * 0.45 - prog * Math.PI * 0.5; tEnd = -Math.PI * 0.45 + prog * Math.PI * 0.5; }
    else if (player.attackDir === 'left') { tStart = Math.PI * 0.55 - prog * Math.PI * 0.5; tEnd = Math.PI * 0.55 + prog * Math.PI * 0.5; }
    else if (player.attackDir === 'up') { tStart = -Math.PI - prog * Math.PI * 0.35; tEnd = -Math.PI + prog * Math.PI * 0.35; }
    else { tStart = -prog * Math.PI * 0.35; tEnd = prog * Math.PI * 0.35; }
    ctx.beginPath();
    ctx.arc(cx, bodyY + 18, trailR, tStart, tEnd);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // ===== HEAD + HOOD =====
  const headCx = cx;
  const headCy = bodyY + 10 + breathe;

  // Hood - single rounded shape, no point
  ctx.fillStyle = '#1a1a2e';
  ctx.strokeStyle = '#0a0a16';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(headCx - 9 * d, headCy + 10);
  ctx.quadraticCurveTo(headCx - 11 * d, headCy - 8, headCx + 1 * d, headCy - 18);
  ctx.quadraticCurveTo(headCx + 13 * d, headCy - 8, headCx + 11 * d, headCy + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Face shadow - pure darkness
  ctx.fillStyle = '#06060b';
  ctx.beginPath();
  ctx.ellipse(headCx + 1 * d, headCy + 2, 6, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // ===== HEALING EFFECT =====
  if (player.isHealing) {
    ctx.save();
    const pulse = Math.sin(frameCount * 0.15) * 3;
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0, 240, 255, 0.4)';
    ctx.beginPath();
    ctx.arc(cx, py + player.height / 2, 28 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Second ring
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, py + player.height / 2, 34 + pulse * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  ctx.restore();
}

// Game Loop Update
function update() {
  frameCount++;

  if (gameState === STATES.PLAYING) {
    player.update();
    resolveCollisions();
    
    // Update player dash ghosts decay
    playerGhosts.forEach(g => g.alpha -= 0.05);
    playerGhosts = playerGhosts.filter(g => g.alpha > 0);
    
    // Camera Tracking
    camera.targetX = player.x - canvas.width / 2;
    camera.x += (camera.targetX - camera.x) * 0.1;
    // Lock bounds
    camera.x = Math.max(0, Math.min(currentRoom.width - canvas.width, camera.x));
    camera.y = 0; // vertical camera is locked for simplicity
    
    // Update active systems
    updateHazards();
    updateHint();
    
    currentRoom.enemies.forEach(enemy => enemy.update());
    currentRoom.enemies = currentRoom.enemies.filter(enemy => enemy.alive || enemy.deathTimer > 0);
    
    projectiles.forEach(proj => proj.update());
    projectiles = projectiles.filter(proj => proj.life > 0);
    
    shockwaves.forEach(wave => wave.update());
    shockwaves = shockwaves.filter(wave => wave.life > 0);
    
    // Update active light beams
    beams.forEach(b => {
      b.timer--;
      if (b.timer <= 0) {
        if (!b.active) {
          b.active = true;
          b.timer = 24; // beam lasts 24 frames
          playSound('slash');
          triggerScreenShake(4, 5);
        } else {
          b.finished = true;
        }
      }
      
      // Beam collision check
      if (b.active && !b.finished) {
        if (checkOverlap(b.x - b.w/2, 0, b.w, canvas.height, player.x, player.y, player.width, player.height)) {
          player.takeDamage(1, b.x);
        }
      }
    });
    beams = beams.filter(b => !b.finished);
    
    // Ambient floating particles in boss arena
    if (currentRoomIndex === 2 && frameCount % 8 === 0) {
      const pColor = boss.phase === 2 ? 'rgba(255, 140, 0, 0.15)' : 'rgba(255, 235, 150, 0.12)';
      particles.push(new Particle(
        Math.random() * currentRoom.width,
        Math.random() * currentRoom.height,
        (Math.random()-0.5)*0.4,
        -Math.random()*0.6 - 0.1,
        pColor,
        Math.random() * 3 + 1.5,
        40 + Math.random() * 30
      ));
    }
    
    boss.update();
  }

  particles.forEach(p => p.update());
  particles = particles.filter(p => p.life > 0);

  updateCameraShake();

  // Capture keys state for the next frame
  lastKeys = { ...keys };
}

// Game Loop Render
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  drawBackground();
  
  ctx.save();
  // Perform camera offset shake transformations
  const shakeX = camera.shakeTimer > 0 ? (Math.random() - 0.5) * camera.shakeIntensity : 0;
  const shakeY = camera.shakeTimer > 0 ? (Math.random() - 0.5) * camera.shakeIntensity : 0;
  ctx.translate(shakeX, shakeY);
  
  drawRoom();
  
  projectiles.forEach(proj => proj.draw());
  shockwaves.forEach(wave => wave.draw());
  
  currentRoom.enemies.forEach(enemy => enemy.draw());
  boss.draw();
  
  drawPlayer();
  
  particles.forEach(p => p.draw());
  
  // Draw light beams (Absolute Radiance style)
  beams.forEach(b => {
    ctx.save();
    const bx = b.x - camera.x;
    if (!b.active) {
      // Searing warning line indicator with pulsing glow
      const warnPulse = Math.sin(frameCount * 0.3) * 0.3 + 0.7;
      ctx.strokeStyle = frameCount % 6 < 3 ? `rgba(255, 170, 0, ${0.8 * warnPulse})` : `rgba(255, 100, 0, ${0.3 * warnPulse})`;
      ctx.lineWidth = 2.5;
      ctx.shadowBlur = 8;
      ctx.shadowColor = 'rgba(255, 170, 0, 0.5)';
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx, canvas.height);
      ctx.stroke();
      // Small warning dots along the line
      for (let wy = 20; wy < canvas.height; wy += 40) {
        if (frameCount % 4 < 2) {
          ctx.fillStyle = 'rgba(255, 170, 0, 0.5)';
          ctx.beginPath();
          ctx.arc(bx, wy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    } else {
      // Searing light pillar with multi-layer glow
      const grad = ctx.createLinearGradient(bx - b.w/2, 0, bx + b.w/2, 0);
      grad.addColorStop(0, 'rgba(255, 235, 150, 0.05)');
      grad.addColorStop(0.2, 'rgba(255, 235, 150, 0.2)');
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.8, 'rgba(255, 235, 150, 0.2)');
      grad.addColorStop(1, 'rgba(255, 235, 150, 0.05)');
      
      // Outer glow
      ctx.fillStyle = 'rgba(255, 235, 150, 0.1)';
      ctx.fillRect(bx - b.w, 0, b.w * 2, canvas.height);
      
      // Main beam
      ctx.fillStyle = grad;
      ctx.shadowBlur = 30;
      ctx.shadowColor = '#ffe082';
      ctx.fillRect(bx - b.w/2, 0, b.w, canvas.height);
      
      // Inner bright core
      const coreGrad = ctx.createLinearGradient(bx - 4, 0, bx + 4, 0);
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      coreGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.8)');
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(bx - 4, 0, 8, canvas.height);
      ctx.shadowBlur = 0;
      
      // Spark particles at beam edges
      if (frameCount % 3 === 0) {
        particles.push(new Particle(
          bx + (Math.random()-0.5) * b.w, Math.random() * canvas.height,
          (Math.random()-0.5)*2, (Math.random()-0.5)*2,
          'rgba(255, 255, 255, 0.5)', 2, 10
        ));
      }
    }
    ctx.restore();
  });
  
  ctx.restore();

  // Draw cinematic cave vignette overlay
  const vigGrad = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, canvas.width / 3,
    canvas.width / 2, canvas.height / 2, canvas.width / 1.35
  );
  vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vigGrad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function loop() {
  if (hitstopTimer > 0) {
    hitstopTimer--;
    draw();
  } else {
    update();
    draw();
  }
  requestAnimationFrame(loop);
}

// Event Listeners for inputs
window.addEventListener('keydown', e => {
  keys[e.key] = true;
  
  // Prevent spacebar or arrow keys scrolling the webpage!
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
  }
});

window.addEventListener('keyup', e => {
  keys[e.key] = false;
});

// Spawn floating void particles on the start screen
(function initVoidParticles() {
  const container = document.getElementById('void-particles');
  if (!container) return;
  const count = 30;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'void-particle';
    const size = Math.random() * 4 + 2;
    const left = Math.random() * 100;
    const duration = Math.random() * 8 + 6;
    const delay = Math.random() * 10;
    const hue = Math.random() > 0.5 ? '270' : '190';
    p.style.cssText = `
      width: ${size}px; height: ${size}px;
      left: ${left}%;
      animation-duration: ${duration}s;
      animation-delay: ${delay}s;
      background: radial-gradient(circle, hsla(${hue}, 80%, 60%, 0.7), hsla(${hue}, 80%, 40%, 0.3), transparent);
    `;
    container.appendChild(p);
  }
})();

// Set up UI overlays click handlers
document.getElementById('start-btn').addEventListener('click', () => {
  initAudio();
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  gameState = STATES.PLAYING;
  initRoom(0);
});

document.getElementById('restart-btn').addEventListener('click', () => {
  player.respawn();
});

document.getElementById('play-again-btn').addEventListener('click', () => {
  document.getElementById('victory-screen').classList.add('hidden');
  initRoom(0);
  player.hp = player.maxHp;
  player.soul = 0;
  bossDefeated = false;
  pogoCount = 0;
  gameState = STATES.PLAYING;
  updateHUD();
});

// Copy Flag Handler
document.getElementById('copy-btn').addEventListener('click', () => {
  const flagText = document.getElementById('flagText').innerText;
  navigator.clipboard.writeText(flagText).then(() => {
    const notice = document.getElementById('copiedNotice');
    notice.classList.add('show');
    setTimeout(() => {
      notice.classList.remove('show');
    }, 2000);
  });
});

// Run game loop
requestAnimationFrame(loop);
