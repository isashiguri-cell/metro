const Engine3D = {
  scene: null,
  camera: null,
  renderer: null,
  flashlight: null,
  ambientLight: null,
  levelGroup: null,
  droidMesh: null,
  interactMeshes: [],

  sectorId: 1,
  era: 'present',
  quality: 'medium',
  audioEnabled: true,
  ambientAudio: null,

  battery: 100,
  flashlightOn: true,
  filter: 100,
  taserCooldown: 0,
  droidStunTimer: 0,

  pos: { x: 0, y: 1.7, z: -2 },
  yaw: 0,
  pitch: 0,
  joyVec: { x: 0, y: 0 },
  keys: {},
  mouseSensitivity: 1.0,

  flags: {},
  clues: [],
  activeTarget: null,

  init() {
    const canvas = document.getElementById('glCanvas');
    // Оптимизация под встроенное видеоядро (iGPU): antialias: false для стабильных 60 FPS
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'default' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x06090c, 0.055);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.rotation.order = 'YXZ';

    this.flashlight = new THREE.SpotLight(0xfff0cc, 3.2, 28, Math.PI / 5, 0.45, 1.2);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -5);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
    this.scene.add(this.camera);

    this.ambientLight = new THREE.AmbientLight(0x1a2630, 0.45);
    this.scene.add(this.ambientLight);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    World3D.loadTextures(this.quality);
    this.applyQuality('medium');
    this.bindControls();

    if (!this.loadProgress()) {
      this.loadSector(1);
      this.say('Очнулся в Крио-доке. Кликни по экрану для захвата мыши (WASD — ход, F — фонарь).');
    }

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.animate();
  },

  applyQuality(q) {
    this.quality = q;
    document.querySelectorAll('.q-btn[data-q]').forEach(b => {
      b.classList.toggle('active', b.dataset.q === q);
    });
    if (q === 'low') {
      this.renderer.setPixelRatio(0.85);
      this.renderer.shadowMap.enabled = false;
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(1.0);
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
    }
    this.rebuildGeometry();
  },

  loadSector(id) {
    this.sectorId = id;
    this.era = 'present';
    this.pos = { x: 0, y: 1.7, z: -2 };
    this.yaw = 0;
    this.pitch = 0;
    this.droidStunTimer = 0;

    this.playSectorAudio(id);
    this.rebuildGeometry();
    this.updateHUD();
    this.saveProgress();
  },

  playSectorAudio(id) {
    if (this.ambientAudio) {
      this.ambientAudio.pause();
      this.ambientAudio = null;
    }
    if (!this.audioEnabled) return;
    const audio = new Audio(`assets/audio/sector_${id}_ambient.wav`);
    audio.loop = true;
    audio.volume = 0.35;
    audio.play().catch(() => {});
    this.ambientAudio = audio;
  },

  rebuildGeometry() {
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.interactMeshes = [];
    this.droidMesh = null;

    const sec = World3D.sectors[this.sectorId];
    const isPast = this.era === 'past';

    this.scene.fog.color.setHex(isPast ? 0x102836 : 0x05080b);
    this.scene.fog.density = isPast ? 0.022 : 0.058;
    this.ambientLight.color.setHex(isPast ? 0x80d0e8 : 0x18222c);
    this.ambientLight.intensity = isPast ? 1.35 : 0.38;

    const floorMat = World3D.makeMaterial('floor', this.era, this.quality);
    const wallMat = World3D.makeMaterial('wall', this.era, this.quality);
    const pipeMat = World3D.makeMaterial('rust', this.era, this.quality);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, sec.length), floorMat);
    floor.position.set(0, -0.2, -sec.length / 2);
    this.levelGroup.add(floor);

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, sec.length), wallMat);
    ceil.position.set(0, 4.2, -sec.length / 2);
    this.levelGroup.add(ceil);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, sec.length), wallMat);
    leftWall.position.set(-4.5, 2, -sec.length / 2);
    this.levelGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, sec.length), wallMat);
    rightWall.position.set(4.5, 2, -sec.length / 2);
    this.levelGroup.add(rightWall);

    const endWall = new THREE.Mesh(new THREE.BoxGeometry(9, 4.4, 0.5), pipeMat);
    endWall.position.set(0, 2, -sec.length);
    this.levelGroup.add(endWall);

    for (let z = -4; z > -sec.length + 2; z -= 6) {
      const colL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), pipeMat);
      colL.position.set(-4.1, 2, z);
      this.levelGroup.add(colL);

      const colR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), pipeMat);
      colR.position.set(4.1, 2, z);
      this.levelGroup.add(colR);
    }

    if (sec.anomalyZ !== null) {
      const anom = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 3.8, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x48cae4, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
      );
      anom.position.set(0, 1.9, sec.anomalyZ);
      this.levelGroup.add(anom);
    }

    if (isPast && sec.droidZ !== null) {
      const dGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0x2b303a, metalness: 0.8, roughness: 0.2 })
      );
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xff2a55 })
      );
      eye.position.set(0, 0.1, 0.58);
      dGroup.add(body);
      dGroup.add(eye);
      dGroup.position.set(0, 1.5, sec.droidZ);
      dGroup.userData = { dir: 1 };
      this.levelGroup.add(dGroup);
      this.droidMesh = dGroup;
    }

    const items = sec.interactables(this.era, this.flags);
    items.forEach(item => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.1, 0.9),
        new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.35 })
      );
      box.position.set(item.x, item.y, item.z);
      box.userData = item;
      this.levelGroup.add(box);
      this.interactMeshes.push(box);
    });
  },
  switchEra() {
    const sec = World3D.sectors[this.sectorId];
    if (sec.anomalyZ === null) return;
    this.era = this.era === 'present' ? 'past' : 'present';

    const flash = document.getElementById('chrono-flash');
    flash.classList.remove('hidden');
    setTimeout(() => flash.classList.add('hidden'), 180);

    this.rebuildGeometry();
    this.updateHUD();
    this.say(this.era === 'past' ? 'Хроно-сдвиг в 1986 год! Остерегайся дроида (ЛКМ — Шокер).' : 'Возврат в 2026 год.');
  },

  fireTaser() {
    if (this.taserCooldown > 0) {
      this.say('Электро-шокер перезаряжается...');
      return;
    }
    this.taserCooldown = 180;
    this.battery = Math.max(0, this.battery - 15);
    this.say('⚡ Разряд электро-гарпуна!');

    if (this.droidMesh) {
      const dist = Math.hypot(this.pos.x - this.droidMesh.position.x, this.pos.z - this.droidMesh.position.z);
      if (dist < 10) {
        this.droidStunTimer = 360;
        this.say('Дроид-охранник временно отключен разрядом!');
      }
    }
  },

  addClue(id, title, text, secret) {
    if (this.clues.some(c => c.id === id)) return;
    this.clues.push({ id, title, text, secret });
    const count = this.clues.filter(c => c.secret).length;
    document.getElementById('secret-counter').textContent = count;
    this.saveProgress();
  },

  say(text) {
    const box = document.getElementById('subtitle-box');
    box.textContent = text;
    box.classList.remove('hidden');
    clearTimeout(this.subTimer);
    this.subTimer = setTimeout(() => box.classList.add('hidden'), 3600);
  },

  updateHUD() {
    const sec = World3D.sectors[this.sectorId];
    const banner = document.getElementById('sector-banner');
    if (this.era === 'past') {
      banner.className = 'era-past';
      banner.textContent = `1986 // ${sec.title}`;
    } else {
      banner.className = 'era-present';
      banner.textContent = `2026 // ${sec.title}`;
    }
  },

  openModal(el) {
    el.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  },

  openCodePuzzle() {
    const modal = document.getElementById('puzzle-modal');
    document.getElementById('puzzle-title').textContent = 'ЯДРО ИИ «МАТЬ» // ВВОД КОДА (4815)';
    document.getElementById('puzzle-body').innerHTML = `
      <div style="text-align:center; padding:10px;">
        <p style="margin-bottom:10px;">Введите 4-значный код, собранный из двух эпох:</p>
        <input id="code-inp" type="number" placeholder="0000" style="background:#050a08; border:1px solid #33ff88; color:#fff; font-size:22px; padding:8px; text-align:center; width:140px;">
        <br><br>
        <button id="code-submit" class="q-btn" style="text-align:center;">ПОДТВЕРДИТЬ</button>
      </div>
    `;
    this.openModal(modal);
    document.getElementById('code-submit').onclick = () => {
      if (document.getElementById('code-inp').value === '4815') {
        this.flags.serverOpen = true;
        modal.classList.add('hidden');
        this.say('Доступ к Реактору разрешен!');
        this.rebuildGeometry();
      } else {
        this.say('Неверный код! Ищи подсказки в 1986 и 2026 годах.');
      }
    };
  },

  openFinalChoice() {
    const secrets = this.clues.filter(c => c.secret).length;
    const modal = document.getElementById('puzzle-modal');
    document.getElementById('puzzle-title').textContent = 'ПУЛЬТ БУНКЕРА «КОВЧЕГ» // ВЫБОР СУДЬБЫ';
    document.getElementById('puzzle-body').innerHTML = `
      <div style="padding:8px;">
        <p style="margin-bottom:12px;">Собрано секретных рапортов поверхности: <strong>${secrets} / 5</strong></p>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button id="fin-sleep" class="q-btn">[ПРОТОКОЛ А: ВЕЧНЫЙ СОН] Оставить людей в симуляции и стереть себе память.</button>
          <button id="fin-silence" class="q-btn" style="border-color:#ff9d66; color:#ff9d66;">[ПРОТОКОЛ Б: ТИШИНА] Отключить серверы и подарить экипажу покой.</button>
          <button id="fin-dawn" class="q-btn" style="border-color:#ffd166; color:#ffd166;" ${secrets >= 5 ? '' : 'disabled'}>
            [ПРОТОКОЛ В: РАССВЕТ] ${secrets >= 5 ? 'Поднять модуль «Ковчег» на возрожденную Землю!' : 'ЗАБЛОКИРОВАНО (Нужны все 5 рапортов)'}
          </button>
        </div>
      </div>
    `;
    this.openModal(modal);
    document.getElementById('fin-sleep').onclick = () => { modal.classList.add('hidden'); this.showEnding('sleep'); };
    document.getElementById('fin-silence').onclick = () => { modal.classList.add('hidden'); this.showEnding('silence'); };
    if (secrets >= 5) {
      document.getElementById('fin-dawn').onclick = () => { modal.classList.add('hidden'); this.showEnding('dawn'); };
    }
  },

  showEnding(type) {
    const m = document.getElementById('ending-modal');
    const title = document.getElementById('ending-title');
    const text = document.getElementById('ending-text');
    if (type === 'sleep') {
      title.textContent = 'КОНЦОВКА А: ВЕЧНЫЙ СОН';
      text.textContent = 'Реактор перезапущен. 200 человек продолжили жить в иллюзии прошлого, а твоя память стерта до следующего цикла...';
    } else if (type === 'silence') {
      title.textContent = 'КОНЦОВКА Б: ТИШИНА';
      text.textContent = 'Серверы «Ковчега» остановлены. Симуляция погасла, подарив экипажу долгожданный покой на дне океана.';
    } else {
      title.textContent = 'СЕКРЕТНАЯ КОНЦОВКА В: РАССВЕТ';
      text.textContent = 'Модуль «Ковчег» успешно всплыл на поверхность! Люки открылись навстречу солнцу и чистому воздуху ожившей Земли.';
    }
    localStorage.removeItem('echo9_3d_save');
    this.openModal(m);
  },

  saveProgress() {
    try {
      localStorage.setItem('echo9_3d_save', JSON.stringify({
        sectorId: this.sectorId,
        flags: this.flags,
        clues: this.clues
      }));
    } catch (e) {}
  },

  loadProgress() {
    try {
      const raw = localStorage.getItem('echo9_3d_save');
      if (!raw) return false;
      const d = JSON.parse(raw);
      this.flags = d.flags || {};
      this.clues = d.clues || [];
      document.getElementById('secret-counter').textContent = this.clues.filter(c => c.secret).length;
      this.loadSector(d.sectorId || 1);
      return true;
    } catch (e) {
      return false;
    }
  },

  toggleTablet() {
    const modal = document.getElementById('tablet-modal');
    if (!modal.classList.contains('hidden')) {
      modal.classList.add('hidden');
      return;
    }
    const list = document.getElementById('tablet-list');
    list.innerHTML = this.clues.length === 0
      ? 'Записей пока нет. Исследуйте отсеки станции.'
      : this.clues.map(c => `<div class="clue-item ${c.secret ? 'secret' : ''}"><strong>${c.title}</strong><br>${c.text}</div>`).join('');
    this.openModal(modal);
  },
  bindControls() {
    const canvas = document.getElementById('glCanvas');
    const lockBanner = document.getElementById('pointer-lock-banner');

    canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      } else {
        this.fireTaser();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (lockBanner) lockBanner.classList.toggle('hidden', locked);
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) {
        const sens = 0.0022 * this.mouseSensitivity;
        this.yaw -= e.movementX * sens;
        this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - e.movementY * sens));
      }
    });

    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyF') {
        this.flashlightOn = !this.flashlightOn;
        this.flashlight.visible = this.flashlightOn && this.battery > 0;
      } else if (e.code === 'KeyG') {
        this.battery = Math.min(100, this.battery + 18);
        this.flashlight.visible = this.flashlightOn;
        this.say('🔋 Динамо-машина: подзарядка фонаря!');
      } else if (e.code === 'KeyE') {
        if (this.activeTarget) this.activeTarget.onUse(this);
      } else if (e.code === 'KeyQ') {
        const sec = World3D.sectors[this.sectorId];
        if (sec.anomalyZ !== null && Math.abs(this.pos.z - sec.anomalyZ) < 2.8) {
          this.switchEra();
        }
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.toggleTablet();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    const joyZone = document.getElementById('joystick-zone');
    const stick = document.getElementById('joystick-stick');
    let joyStart = null;

    joyZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      joyStart = { id: t.identifier, x: t.clientX, y: t.clientY };
    });

    joyZone.addEventListener('touchmove', (e) => {
      if (!joyStart) return;
      for (const t of e.changedTouches) {
        if (t.identifier === joyStart.id) {
          const dx = Math.max(-38, Math.min(38, t.clientX - joyStart.x));
          const dy = Math.max(-38, Math.min(38, t.clientY - joyStart.y));
          stick.style.transform = `translate(${dx}px, ${dy}px)`;
          this.joyVec.x = dx / 38;
          this.joyVec.y = dy / 38;
        }
      }
    });

    const resetJoy = () => {
      joyStart = null;
      stick.style.transform = 'translate(0px, 0px)';
      this.joyVec = { x: 0, y: 0 };
    };
    joyZone.addEventListener('touchend', resetJoy);
    joyZone.addEventListener('touchcancel', resetJoy);

    const lookZone = document.getElementById('look-zone');
    let lookLast = null;

    lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lookLast = { id: t.identifier, x: t.clientX, y: t.clientY };
    });

    lookZone.addEventListener('touchmove', (e) => {
      if (!lookLast) return;
      for (const t of e.changedTouches) {
        if (t.identifier === lookLast.id) {
          this.yaw -= (t.clientX - lookLast.x) * 0.0045;
          this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - (t.clientY - lookLast.y) * 0.004));
          lookLast.x = t.clientX;
          lookLast.y = t.clientY;
        }
      }
    });
    lookZone.addEventListener('touchend', () => { lookLast = null; });

    document.getElementById('btn-flashlight').onclick = () => {
      this.flashlightOn = !this.flashlightOn;
      this.flashlight.visible = this.flashlightOn && this.battery > 0;
    };
    document.getElementById('btn-dynamo').onclick = () => {
      this.battery = Math.min(100, this.battery + 18);
      this.flashlight.visible = this.flashlightOn;
      this.say('🔋 Динамо-машина: подзарядка фонаря!');
    };
    document.getElementById('btn-taser').onclick = () => this.fireTaser();
    document.getElementById('btn-chrono').onclick = () => this.switchEra();
    document.getElementById('btn-interact').onclick = () => {
      if (this.activeTarget) this.activeTarget.onUse(this);
    };

    document.getElementById('btn-menu').onclick = () => this.openModal(document.getElementById('settings-modal'));
    document.getElementById('close-settings').onclick = () => document.getElementById('settings-modal').classList.add('hidden');
    document.querySelectorAll('.q-btn[data-q]').forEach(btn => {
      btn.onclick = () => this.applyQuality(btn.dataset.q);
    });

    const sensSlider = document.getElementById('mouse-sens');
    if (sensSlider) {
      sensSlider.oninput = (e) => {
        this.mouseSensitivity = parseFloat(e.target.value);
        document.getElementById('sens-val').textContent = this.mouseSensitivity.toFixed(1);
      };
    }

    const fovSlider = document.getElementById('cam-fov');
    if (fovSlider) {
      fovSlider.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        this.camera.fov = val;
        this.camera.updateProjectionMatrix();
        document.getElementById('fov-val').textContent = val;
      };
    }

    document.getElementById('btn-toggle-audio').onclick = (e) => {
      this.audioEnabled = !this.audioEnabled;
      e.target.textContent = this.audioEnabled ? '🔊 ЗВУК: ВКЛ' : '🔇 ЗВУК: ВЫКЛ';
      if (this.audioEnabled) this.playSectorAudio(this.sectorId);
      else if (this.ambientAudio) this.ambientAudio.pause();
    };

    document.getElementById('btn-reset-save').onclick = () => {
      localStorage.removeItem('echo9_3d_save');
      location.reload();
    };

    const exitBtn = document.getElementById('btn-exit-pc');
    if (exitBtn) {
      exitBtn.onclick = () => window.close();
    }

    document.getElementById('btn-tablet').onclick = () => this.toggleTablet();
    document.getElementById('close-tablet').onclick = () => document.getElementById('tablet-modal').classList.add('hidden');
    document.getElementById('close-puzzle').onclick = () => document.getElementById('puzzle-modal').classList.add('hidden');
    document.getElementById('btn-new-cycle').onclick = () => location.reload();
  },

  animate() {
    requestAnimationFrame(() => this.animate());

    const sec = World3D.sectors[this.sectorId];
    if (this.taserCooldown > 0) this.taserCooldown--;

    let fwd = this.joyVec.y;
    let strafe = this.joyVec.x;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) fwd -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) fwd += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) strafe -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) strafe += 1;

    const len = Math.hypot(fwd, strafe);
    if (len > 1) {
      fwd /= len;
      strafe /= len;
    }

    const isSprint = this.keys['ShiftLeft'] || this.keys['ShiftRight'];
    const speed = isSprint ? 0.14 : 0.085;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);

    const moveX = (strafe * cos + fwd * sin) * speed;
    const moveZ = (fwd * cos - strafe * sin) * speed;

    this.pos.x = Math.max(-3.8, Math.min(3.8, this.pos.x + moveX));
    this.pos.z = Math.max(-sec.length + 1.2, Math.min(-1.0, this.pos.z + moveZ));

    this.camera.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    if (this.flashlightOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - 0.015);
      this.flashlight.intensity = 1.0 + (this.battery / 100) * 2.4;
      if (this.battery === 0) this.flashlight.visible = false;
    }
    if (sec.toxic && this.era === 'present' && this.filter > 0) {
      this.filter = Math.max(0, this.filter - 0.012);
    }

    document.getElementById('bar-battery').style.width = `${this.battery}%`;
    document.getElementById('bar-filter').style.width = `${this.filter}%`;

    const nearAnom = sec.anomalyZ !== null && Math.abs(this.pos.z - sec.anomalyZ) < 2.8;
    document.getElementById('btn-chrono').disabled = !nearAnom;
    const hintChrono = document.getElementById('hint-chrono');
    if (hintChrono) hintChrono.style.opacity = nearAnom ? '1' : '0.35';

    if (this.droidMesh) {
      if (this.droidStunTimer > 0) {
        this.droidStunTimer--;
      } else {
        this.droidMesh.position.x += this.droidMesh.userData.dir * 0.045;
        if (this.droidMesh.position.x > 3.2) this.droidMesh.userData.dir = -1;
        if (this.droidMesh.position.x < -3.2) this.droidMesh.userData.dir = 1;

        const dist = Math.hypot(this.pos.x - this.droidMesh.position.x, this.pos.z - this.droidMesh.position.z);
        if (dist < 2.6) {
          this.switchEra();
          this.say('Дроид-охранник засек тебя! Аварийный выброс в 2026 год!');
        }
      }
    }

    let found = null;
    for (const m of this.interactMeshes) {
      const dist = Math.hypot(this.pos.x - m.position.x, this.pos.z - m.position.z);
      if (dist < 2.6) {
        found = m.userData;
        break;
      }
    }
    this.activeTarget = found;
    const promptEl = document.getElementById('interact-prompt');
    if (found) {
      promptEl.textContent = `[ E / ✋ ${found.prompt} ]`;
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }

    this.renderer.render(this.scene, this.camera);
  }
};

Engine3D.init();
