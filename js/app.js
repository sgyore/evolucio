// Földgömb, idővezérlés, felület.
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;

  const state = {
    age: 0,             // millió év
    overlay: 'off',
    autoRotate: true,
    playing: false,
    dir: -1,            // -1: múltból a jelen felé (a kor csökken), +1: visszafelé
    speed: 15,          // millió év / másodperc
  };

  // ======================================================== THREE.js jelenet
  const container = $('globe');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#02040b');
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 500);

  const TEX_W = isMobile ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
  const CACHE_MAX = isMobile ? 4 : 6;

  const blank = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 2; const g = c.getContext('2d'); g.fillStyle = COL.ocean; g.fillRect(0, 0, 4, 2); return new THREE.CanvasTexture(c); })();

  const globeMat = new THREE.ShaderMaterial({
    uniforms: {
      tex0: { value: blank }, tex1: { value: blank }, mixF: { value: 0 },
      lightDir: { value: new THREE.Vector3(-0.55, 0.45, 0.75).normalize() },
    },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN;
      void main() { vUv = uv; vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tex0; uniform sampler2D tex1; uniform float mixF; uniform vec3 lightDir;
      varying vec2 vUv; varying vec3 vN;
      void main() {
        vec3 c = mix(texture2D(tex0, vUv).rgb, texture2D(tex1, vUv).rgb, mixF);
        vec3 n = normalize(vN);
        float d = max(dot(n, lightDir), 0.0);
        vec3 col = c * (0.42 + 0.78 * d);
        float ocean = smoothstep(0.05, 0.2, c.b - c.r);
        vec3 h = normalize(lightDir + vec3(0.0, 0.0, 1.0));
        col += ocean * pow(max(dot(n, h), 0.0), 60.0) * 0.28;
        float rim = pow(1.0 - max(n.z, 0.0), 2.5);
        col = mix(col, vec3(0.5, 0.75, 1.0), rim * 0.42);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), globeMat);
  scene.add(globe);

  // légkör: halvány kék dicsfény a gömb körül
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.13, 96, 72), new THREE.ShaderMaterial({
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vN; void main(){ float i = pow(smoothstep(0.0, 0.55, -vN.z), 1.6); gl_FragColor = vec4(0.32, 0.62, 1.0, 1.0) * i * 0.85; }`,
  }));
  scene.add(atmo);

  // csillagok
  (function stars() {
    const n = 4000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 60 + Math.random() * 60;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th); pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(th);
      const b = 0.35 + Math.random() * 0.65, tint = Math.random();
      col[i * 3] = b * (tint > 0.85 ? 1 : 0.85); col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b * (tint < 0.2 ? 0.8 : 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.9 })));
  })();

  // kamera és vezérlés
  function dirFor(lat, lng) {   // a gömb felszíni pontja (SphereGeometry UV-elrendezése szerint)
    const la = lat * Math.PI / 180, lo = lng * Math.PI / 180;
    return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
  }
  {
    const asp = container.clientWidth / container.clientHeight;
    const dist = Math.max(3.0, 1.2 / (Math.tan(21 * Math.PI / 180) * Math.min(asp, 1)));
    camera.position.copy(dirFor(20, 15).multiplyScalar(dist));
  }
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 1.25; controls.maxDistance = 9;
  controls.autoRotateSpeed = 0.45;
  controls.zoomSpeed = 0.8;
  let userBusy = false, idleTimer = null;
  controls.addEventListener('start', () => { userBusy = true; clearTimeout(idleTimer); hideHint(); });
  controls.addEventListener('end', () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { userBusy = false; }, 4000); });

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // a gömb középpontja kerüljön feljebb, az alsó vezérlőpanel fölé
    const panel = document.getElementById('panel');
    const shift = panel ? Math.min(h * 0.22, panel.offsetHeight * 0.42) : 0;
    camera.setViewOffset(w, h, 0, shift, w, h);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  // ======================================================== textúrák időlépésenként
  const texCache = new Map();   // t -> { tex, used }
  const pending = new Set();
  let wanted = [0, 0];

  function getTex(t) {
    const e = texCache.get(t);
    if (e) { e.used = performance.now(); return e.tex; }
    return null;
  }
  function buildTex(t) {
    const canvas = renderStepCanvas(t, TEX_W, state.overlay);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    texCache.set(t, { tex, used: performance.now() });
    // legrégebben használtak eldobása
    while (texCache.size > CACHE_MAX) {
      let oldK = null, oldU = Infinity;
      for (const [k, v] of texCache) if (!wanted.includes(k) && v.used < oldU) { oldU = v.used; oldK = k; }
      if (oldK === null) break;
      texCache.get(oldK).tex.dispose(); texCache.delete(oldK);
    }
  }
  function clearTex() { for (const v of texCache.values()) v.tex.dispose(); texCache.clear(); }

  // a kért lépések adatainak betöltése, majd képkockánként legfeljebb egy textúra elkészítése
  const readyData = new Set();
  function request(t) {
    const key = t + '|' + state.overlay;
    if (readyData.has(key) || pending.has(key)) return;
    pending.add(key);
    overlayNeeds(t, state.overlay).then(() => { pending.delete(key); readyData.add(key); dirty = true; hideLoading(); })
      .catch((e) => { pending.delete(key); showError(e); });
  }
  function dataReady(t) { return readyData.has(t + '|' + state.overlay); }

  let dirty = true;
  function updateTextures() {
    const a = state.age;
    let s0 = Math.floor(a / STEP) * STEP, s1 = Math.min(MAX_AGE, s0 + STEP);
    if (s0 >= MAX_AGE) { s0 = s1 = MAX_AGE; }
    const f = s1 === s0 ? 0 : (a - s0) / STEP;
    wanted = [s0, s1];
    request(s0); request(s1);
    let built = false;
    for (const t of (f < 0.5 ? [s0, s1] : [s1, s0])) {
      if (!getTex(t) && dataReady(t) && !built) { buildTex(t); built = true; }
    }
    const t0 = getTex(s0), t1 = getTex(s1);
    if (t0 && t1) { globeMat.uniforms.tex0.value = t0; globeMat.uniforms.tex1.value = t1; globeMat.uniforms.mixF.value = f; }
    else if (t0 || t1) { const t = t0 || t1; globeMat.uniforms.tex0.value = t; globeMat.uniforms.tex1.value = t; globeMat.uniforms.mixF.value = 0; }
    // a még hiányzó textúra a következő képkockában készül el
    return !!(t0 && t1);
  }

  // előtöltés: a szomszédos lépések adatai a háttérben
  let prefetchQ = [];
  function schedulePrefetch() {
    const s = snapStep(state.age), list = [];
    const range = isMobile ? 4 : 12;
    for (let d = 1; d <= range; d++) { list.push(s + d * STEP * (state.dir > 0 ? 1 : -1)); list.push(s - d * STEP * (state.dir > 0 ? 1 : -1)); }
    prefetchQ = list.filter((t) => t >= 0 && t <= MAX_AGE);
  }
  setInterval(() => {
    if (!prefetchQ.length || pending.size > 1) return;
    request(prefetchQ.shift());
  }, 150);

  // ======================================================== idő
  const slider = $('slider');
  function setAge(a, fromSlider) {
    state.age = Math.max(0, Math.min(MAX_AGE, a));
    if (!fromSlider) slider.value = (MAX_AGE - state.age).toFixed(1);
    dirty = true;
    updateLabel();
    schedulePrefetch();
  }
  slider.addEventListener('input', () => { setAge(MAX_AGE - parseFloat(slider.value), true); });
  slider.addEventListener('pointerdown', () => { if (state.playing) setPlaying(false); });

  let lastEventShown = null, eventDismissed = null;
  function currentEvent(a) {
    const win = a < 15 ? 1 : 3;
    let best = null, bd = Infinity;
    for (const e of EVENTS) { const d = Math.abs(e.age - a); if (d <= win && d < bd) { bd = d; best = e; } }
    return best;
  }
  function rangeEvent(a) { return EVENTS.find((e) => e.range && a <= e.range[0] && a >= e.range[1]); }

  function updateLabel() {
    const a = state.age, p = periodOf(a), ev = currentEvent(a), rv = rangeEvent(a);
    $('ageMain').textContent = ageText(a);
    let sub;
    if (a < 0.05) sub = 'napjaink';
    else if (ev && Math.abs(ev.age - a) <= (a < 15 ? 0.6 : 2)) sub = ev.label;
    else sub = p.name + (rv ? ' · Pangea' : '');
    $('ageSub').textContent = sub;
    $('ageTitle').style.setProperty('--pc', p.color);
    const show = ev || rv;
    if (show && show !== eventDismissed) {
      if (show !== lastEventShown) {
        $('eventTitle').textContent = show.title; $('eventText').textContent = show.text;
        lastEventShown = show;
      }
      $('eventCard').hidden = false;
    } else { $('eventCard').hidden = true; if (!show) eventDismissed = null; }
  }
  $('eventClose').onclick = () => { eventDismissed = lastEventShown; $('eventCard').hidden = true; };

  // korszak-sáv
  (function band() {
    const el = $('periodBand');
    for (const p of PERIODS) {
      const d = document.createElement('button');
      d.className = 'pseg';
      d.style.flexGrow = (p.from - p.to).toFixed(2);
      d.style.background = p.color;
      d.title = `${p.name[0].toUpperCase() + p.name.slice(1)} (${fmtNum(p.from)}–${fmtNum(p.to)} millió éve)`;
      d.dataset.full = p.name; d.dataset.short = p.short;
      d.onclick = () => { setPlaying(false); setAge(p.from - Math.min(0.5, (p.from - p.to) / 4)); };
      el.appendChild(d);
    }
    const fit = () => {
      for (const d of el.children) {
        d.textContent = d.dataset.full;
        if (d.scrollWidth > d.clientWidth + 1) d.textContent = d.dataset.short;
        if (d.scrollWidth > d.clientWidth + 1) d.textContent = '';
      }
    };
    window.addEventListener('resize', fit); setTimeout(fit, 0);
  })();

  // nevezetes pillanatok: jelölők a csúszka fölött + lista
  (function events() {
    const ticks = $('eventTicks'), list = $('eventsList');
    for (const e of EVENTS) {
      const b = document.createElement('button');
      b.className = 'etick'; b.title = `${ageText(e.age)}: ${e.title}`;
      b.style.left = ((MAX_AGE - e.age) / MAX_AGE * 100) + '%';
      b.onclick = () => jumpTo(e);
      ticks.appendChild(b);
      const li = document.createElement('li');
      li.innerHTML = `<button><span class="when"></span><span class="what"></span></button>`;
      li.querySelector('.when').textContent = ageText(e.age).replace(' éve', '');
      li.querySelector('.what').textContent = e.title;
      li.querySelector('button').onclick = () => { closeModals(); jumpTo(e); };
      list.appendChild(li);
    }
  })();
  function jumpTo(e) { setPlaying(false); eventDismissed = null; setAge(e.age); }

  // ======================================================== lejátszás
  const btnPlay = $('btnPlay'), btnDir = $('btnDir');
  function setPlaying(on) {
    if (on) {
      if (state.dir < 0 && state.age <= 0.01) setAge(MAX_AGE);
      if (state.dir > 0 && state.age >= MAX_AGE - 0.01) setAge(0);
    }
    state.playing = on;
    btnPlay.textContent = on ? '❚❚' : '▶';
    btnPlay.title = on ? 'Szünet' : 'Lejátszás';
    btnPlay.classList.toggle('on', on);
  }
  btnPlay.onclick = () => setPlaying(!state.playing);
  btnDir.onclick = () => {
    state.dir = -state.dir;
    btnDir.textContent = state.dir < 0 ? '550 → Ma' : 'Ma → 550';
    schedulePrefetch();
  };
  $('speed').onchange = (e) => { state.speed = parseFloat(e.target.value); };

  // ======================================================== gombok
  const btnRotate = $('btnRotate');
  btnRotate.onclick = () => {
    state.autoRotate = !state.autoRotate;
    btnRotate.classList.toggle('on', state.autoRotate);
    btnRotate.setAttribute('aria-pressed', state.autoRotate);
  };
  const ovMenu = $('overlayMenu');
  $('btnOverlay').onclick = (e) => { e.stopPropagation(); ovMenu.hidden = !ovMenu.hidden; };
  document.addEventListener('click', (e) => { if (!ovMenu.contains(e.target)) ovMenu.hidden = true; });
  for (const r of document.querySelectorAll('input[name=ov]')) {
    r.onchange = () => {
      state.overlay = r.value;
      $('btnOverlay').classList.toggle('on', r.value !== 'off');
      clearTex(); dirty = true;
      MapView.setOverlay(r.value);
    };
  }
  function closeModals() { for (const m of document.querySelectorAll('.modal')) m.hidden = true; }
  for (const m of document.querySelectorAll('.modal')) {
    m.addEventListener('click', (e) => { if (e.target === m || e.target.classList.contains('modal-close')) m.hidden = true; });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModals(); ovMenu.hidden = true; }
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); setPlaying(!state.playing); }
  });
  $('btnEvents').onclick = () => { $('eventsModal').hidden = false; };
  $('btnAbout').onclick = () => {
    ensureFossilIndex().then(() => { if (PALEO.fossilDate) $('fossilDate').textContent = PALEO.fossilDate; }).catch(() => {});
    $('aboutModal').hidden = false;
  };

  // ======================================================== térkép megnyitása (gomb vagy kattintás a gömbre)
  function openMap(lat, lng) {
    setPlaying(false);
    MapView.open(state.age, state.overlay, lat, lng, (age) => { setAge(age); });
  }
  $('btnMap').onclick = () => openMap();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved > 6 || dt > 450) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(globe)[0];
    if (hit && hit.uv) openMap(hit.uv.y * 180 - 90, hit.uv.x * 360 - 180);
  });

  // ======================================================== tippek, hibák
  new ResizeObserver(() => { document.documentElement.style.setProperty('--panel-h', $('panel').offsetHeight + 'px'); resize(); }).observe($('panel'));
  let hintTimer = setTimeout(hideHint, 9000);
  function hideHint() { clearTimeout(hintTimer); $('hint').classList.add('gone'); }
  function hideLoading() { $('loading').hidden = true; }
  function showError(e) {
    const l = $('loading'); l.hidden = false; l.classList.add('err');
    l.innerHTML = 'Hiányzó adatfájl: <code></code><br>Futtasd le az <b>adatok-letoltese.ps1</b> szkriptet (lásd README.md).';
    l.querySelector('code').textContent = e.message.replace('Nem tölthető be: ', '');
  }

  // ======================================================== fő ciklus
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!MapView.isOpen()) {
      if (state.playing) {
        // csak akkor haladunk tovább, ha a következő állapot képe már kész (nincs villogás)
        if (updateTextures()) {
          const next = state.age + state.dir * state.speed * dt;
          if (next <= 0 || next >= MAX_AGE) { setAge(next); setPlaying(false); } else setAge(next);
        }
        dirty = true;
      }
      if (dirty) { dirty = !updateTextures(); }
      controls.autoRotate = state.autoRotate && !userBusy;
      controls.rotateSpeed = 0.25 + 0.35 * Math.min(1, (camera.position.length() - 1) / 2.5);
      controls.update();
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  setAge(0);
  requestAnimationFrame(frame);
})();
