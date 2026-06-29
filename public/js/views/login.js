/* ===================================================================
   Login view — animated hero slides + auth form
   =================================================================== */
window.renderLoginView = function (mount, onSuccess) {
  const t = I18N.t;
  const esc = HMS.esc;

  const DEMO = [
    { username: 'admin', password: 'admin123', role: 'role.admin' },
    { username: 'reception', password: 'reception123', role: 'role.receptionist' },
    { username: 'housekeeper', password: 'house123', role: 'role.housekeeper' },
  ];

  mount.innerHTML = '';
  const node = HMS.html(`
    <div class="auth">
      <div class="auth__hero">
        <div class="auth__brand">${HMS.logoSVG(42)}<span>${esc(t('app.name'))}</span></div>
        <div class="hero__slides" id="slides">
          ${[1, 2, 3].map((i, idx) => `
            <div class="hero__slide ${idx === 0 ? 'active' : ''}">
              <h2>${t('hero.' + i + '.title')}</h2>
              <p>${esc(t('hero.' + i + '.text'))}</p>
            </div>`).join('')}
          <div class="hero__dots" id="dots">
            ${[0, 1, 2].map((i) => `<button class="${i === 0 ? 'active' : ''}" data-i="${i}"></button>`).join('')}
          </div>
        </div>
        <div class="hero__foot">© 2026 StayTech Solutions · GrandStay Hotel</div>
      </div>

      <div class="auth__panel">
        <div class="login-card">
          <div style="display:flex;justify-content:flex-end;margin-bottom:18px" id="loginLang"></div>
          <h1>${esc(t('login.welcome'))}</h1>
          <p class="sub">${esc(t('login.subtitle'))}</p>
          <div class="field">
            <label>${esc(t('login.username'))}</label>
            <input id="u" autocomplete="username" value="admin"/>
          </div>
          <div class="field">
            <label>${esc(t('login.password'))}</label>
            <input id="p" type="password" autocomplete="current-password" value="admin123"/>
          </div>
          <div id="err" class="hidden" style="color:var(--red);font-size:13px;margin:-4px 0 10px"></div>
          <button class="btn btn--gold btn--block" id="loginBtn">${ICON.login}<span>${esc(t('login.signin'))}</span></button>

          <div class="demo-accounts">
            <div class="t">${esc(t('login.demo'))}</div>
            ${DEMO.map((d) => `
              <button class="demo-chip" data-u="${d.username}" data-p="${d.password}">
                <span><b>${esc(d.username)}</b> · ${esc(t(d.role))}</span>
                <small>${esc(d.password)}</small>
              </button>`).join('')}
          </div>
        </div>
      </div>
    </div>`);

  mount.appendChild(node);
  node.querySelector('#loginLang').appendChild(HMS.langSwitcher());

  /* hero slides auto-rotation */
  const slides = [...node.querySelectorAll('.hero__slide')];
  const dots = [...node.querySelectorAll('#dots button')];
  let idx = 0, timer;
  function show(i) {
    idx = i;
    slides.forEach((s, k) => s.classList.toggle('active', k === i));
    dots.forEach((d, k) => d.classList.toggle('active', k === i));
  }
  function loop() { timer = setInterval(() => show((idx + 1) % slides.length), 4500); }
  dots.forEach((d) => d.onclick = () => { clearInterval(timer); show(+d.dataset.i); loop(); });
  loop();

  /* auth */
  const u = node.querySelector('#u'), p = node.querySelector('#p');
  const err = node.querySelector('#err'), btn = node.querySelector('#loginBtn');

  node.querySelectorAll('.demo-chip').forEach((c) => {
    c.onclick = () => { u.value = c.dataset.u; p.value = c.dataset.p; doLogin(); };
  });

  async function doLogin() {
    err.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = `<span class="spin" style="display:inline-flex">${ICON.settings}</span>`;
    try {
      const res = await API.login(u.value.trim(), p.value);
      API.setSession(res.token, res.user);
      clearInterval(timer);
      onSuccess();
    } catch (e) {
      err.textContent = t('login.error');
      err.classList.remove('hidden');
      btn.disabled = false;
      btn.innerHTML = `${ICON.login}<span>${esc(t('login.signin'))}</span>`;
    }
  }

  btn.onclick = doLogin;
  [u, p].forEach((f) => f.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); }));
};
