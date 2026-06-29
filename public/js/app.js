/* ===================================================================
   App core — SPA router, layout, shared UI helpers
   =================================================================== */
window.HMS = (function () {
  const t = I18N.t;
  const app = document.getElementById('app');

  /* -------------------------------------------------------- helpers */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const initials = (a, b) => ((a || '?')[0] + (b || '')[0]).toUpperCase();

  function html(str) {
    const tpl = document.createElement('template');
    tpl.innerHTML = str.trim();
    return tpl.content.firstElementChild;
  }

  /* RBAC mirror used only for UI gating (server enforces the real rules) */
  const PERM = {
    'rooms.manage': ['admin'],
    'rooms.status': ['admin', 'housekeeper', 'receptionist'],
    'guests.view': ['admin', 'receptionist'],
    'guests.manage': ['admin', 'receptionist'],
    'guests.delete': ['admin'],
    'bookings.view': ['admin', 'receptionist'],
    'bookings.manage': ['admin', 'receptionist'],
    'bookings.delete': ['admin'],
  };
  const can = (p) => (PERM[p] || []).includes(API.user?.role);

  /* status badge builders */
  const ROOM_BADGE = { available: 'green', occupied: 'blue', cleaning: 'amber', maintenance: 'red' };
  const PAY_BADGE = { paid: 'green', pending: 'amber', refunded: 'violet' };
  const BOOK_BADGE = { confirmed: 'blue', checked_in: 'green', checked_out: 'gray', cancelled: 'red' };

  const roomBadge = (s) => `<span class="badge badge--${ROOM_BADGE[s]}"><span class="dot"></span>${t('st.' + s)}</span>`;
  const payBadge = (s) => `<span class="badge badge--${PAY_BADGE[s]}">${t('pay.' + s)}</span>`;
  const bookBadge = (s) => `<span class="badge badge--${BOOK_BADGE[s]}"><span class="dot"></span>${t('bst.' + s)}</span>`;

  /* -------------------------------------------------------- toasts */
  let toastBox;
  function toast(msgKey, type = 'ok') {
    if (!toastBox) {
      toastBox = html('<div class="toasts"></div>');
      document.body.appendChild(toastBox);
    }
    const ic = type === 'ok' ? ICON.check : ICON.x;
    const el = html(`<div class="toast ${type}">${ic}<b>${esc(t(msgKey))}</b></div>`);
    toastBox.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(40px)'; el.style.transition = '.3s'; }, 2600);
    setTimeout(() => el.remove(), 3000);
  }

  /* -------------------------------------------------------- modal */
  let overlay;
  function openModal(node) {
    closeModal();
    overlay = html('<div class="overlay"></div>');
    overlay.appendChild(node);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeModal(); });
    document.body.appendChild(overlay);
    const first = node.querySelector('input, select, textarea, button');
    if (first) setTimeout(() => first.focus(), 60);
  }
  function closeModal() { if (overlay) { overlay.remove(); overlay = null; } }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function modal({ title, bodyHTML, footHTML, lg }) {
    return html(`
      <div class="modal ${lg ? 'modal--lg' : ''}">
        <div class="modal__head"><h3>${esc(title)}</h3><button class="x" data-close>${ICON.x}</button></div>
        <div class="modal__body">${bodyHTML}</div>
        ${footHTML ? `<div class="modal__foot">${footHTML}</div>` : ''}
      </div>`);
  }

  function confirmDelete(onConfirm) {
    const node = modal({
      title: t('c.delete'),
      bodyHTML: `<p style="color:var(--text-soft)">${esc(t('c.confirmDelete'))}</p>`,
      footHTML: `<button class="btn btn--ghost" data-close>${esc(t('c.cancel'))}</button>
                 <button class="btn btn--danger" data-confirm>${esc(t('c.delete'))}</button>`,
    });
    node.querySelector('[data-close]').onclick = closeModal;
    node.querySelector('[data-confirm]').onclick = async () => { await onConfirm(); closeModal(); };
    node.querySelector('.x').onclick = closeModal;
    openModal(node);
  }

  /* -------------------------------------------------------- routing */
  const routes = {};
  let currentRoute = 'dashboard';

  function register(name, renderFn) { routes[name] = renderFn; }

  async function navigate(name) {
    if (!routes[name]) name = 'dashboard';
    currentRoute = name;
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
    setTopbar(name);
    closeSidebar();
    const view = document.getElementById('view');
    view.innerHTML = `<div class="content"><div class="room-grid">
      <div class="skel skel-card"></div><div class="skel skel-card"></div><div class="skel skel-card"></div></div></div>`;
    try {
      const node = await routes[name]();
      view.innerHTML = '';
      view.appendChild(node);
    } catch (e) {
      view.innerHTML = `<div class="content"><div class="empty"><h4>${esc(t('t.error'))}</h4><p>${esc(e.message)}</p></div></div>`;
    }
  }

  /* -------------------------------------------------------- layout */
  const NAV = [
    { route: 'dashboard', icon: 'dashboard', label: 'nav.dashboard', perm: null },
    { route: 'rooms', icon: 'rooms', label: 'nav.rooms', perm: null },
    { route: 'guests', icon: 'guests', label: 'nav.guests', perm: 'guests.view' },
    { route: 'bookings', icon: 'bookings', label: 'nav.bookings', perm: 'bookings.view' },
  ];

  function setTopbar(name) {
    const titles = { dashboard: 'nav.dashboard', rooms: 'nav.rooms', guests: 'nav.guests', bookings: 'nav.bookings' };
    const subs = { dashboard: 'dash.subtitle', rooms: 'rooms.subtitle', guests: 'guests.subtitle', bookings: 'bk.subtitle' };
    document.getElementById('pageTitle').innerHTML =
      `${esc(t(titles[name]))}<small>${esc(t(subs[name]))}</small>`;
  }

  function langSwitcher() {
    const cur = I18N.LANGS.find((l) => l.code === I18N.get());
    const wrap = html(`
      <div class="lang">
        <button class="lang__btn"><span class="lang__flag">${cur.flag}</span><span>${cur.name}</span></button>
        <div class="lang__menu hidden">
          ${I18N.LANGS.map((l) => `
            <button data-lang="${l.code}" class="${l.code === I18N.get() ? 'active' : ''}">
              <span class="lang__flag">${l.flag}</span><span>${l.name}</span>
              ${l.code === I18N.get() ? `<span class="check">${ICON.check}</span>` : ''}
            </button>`).join('')}
        </div>
      </div>`);
    const menu = wrap.querySelector('.lang__menu');
    wrap.querySelector('.lang__btn').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); };
    document.addEventListener('click', () => menu.classList.add('hidden'));
    menu.querySelectorAll('[data-lang]').forEach((b) => {
      b.onclick = () => { I18N.set(b.dataset.lang); };
    });
    return wrap;
  }

  function openSidebar() { document.querySelector('.sidebar').classList.add('open'); document.querySelector('.backdrop').classList.add('show'); }
  function closeSidebar() { const s = document.querySelector('.sidebar'); if (s) s.classList.remove('open'); const b = document.querySelector('.backdrop'); if (b) b.classList.remove('show'); }

  function renderLayout() {
    const u = API.user;
    const navItems = NAV.filter((n) => !n.perm || can(n.perm));

    app.innerHTML = '';
    const shell = html(`
      <div class="app">
        <aside class="sidebar">
          <div class="sidebar__brand">${logoSVG(34)}<span>${esc(t('app.name'))}</span></div>
          <nav class="nav">
            ${navItems.map((n) => `
              <a href="#" data-route="${n.route}">${ICON[n.icon]}<span>${esc(t(n.label))}</span></a>`).join('')}
          </nav>
          <div class="sidebar__user">
            <div class="avatar">${esc(initials(u.fullName))}</div>
            <div class="meta"><b>${esc(u.fullName)}</b><span>${esc(t('role.' + u.role))}</span></div>
          </div>
          <button class="btn btn--ghost" id="logoutBtn" style="margin-top:10px">${ICON.logout}<span>${esc(t('c.logout'))}</span></button>
        </aside>
        <div class="backdrop"></div>
        <div class="main">
          <header class="topbar">
            <button class="menu-toggle" id="menuToggle">${ICON.menu}</button>
            <h2 id="pageTitle"></h2>
            <div class="topbar__spacer"></div>
            <div id="langSlot"></div>
          </header>
          <div id="view"></div>
        </div>
      </div>`);
    app.appendChild(shell);

    shell.querySelectorAll('.nav a').forEach((a) => {
      a.onclick = (e) => { e.preventDefault(); navigate(a.dataset.route); };
    });
    shell.querySelector('#logoutBtn').onclick = logout;
    shell.querySelector('#menuToggle').onclick = openSidebar;
    shell.querySelector('.backdrop').onclick = closeSidebar;
    shell.querySelector('#langSlot').appendChild(langSwitcher());
  }

  /* -------------------------------------------------------- auth flow */
  function logout() { API.clearSession(); renderLogin(); }

  function renderLogin() {
    if (typeof window.renderLoginView === 'function') window.renderLoginView(app, onLoginSuccess);
  }
  function onLoginSuccess() { boot(); }

  function boot() {
    renderLayout();
    const start = can('bookings.view') ? currentRoute : (currentRoute === 'bookings' || currentRoute === 'guests' ? 'dashboard' : currentRoute);
    navigate(start);
  }

  /* re-render everything on language change */
  I18N.onChange(() => {
    if (API.token && API.user) { renderLayout(); navigate(currentRoute); }
    else renderLogin();
  });

  /* -------------------------------------------------------- logo */
  function logoSVG(size) {
    return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none">
      <rect width="48" height="48" rx="12" fill="url(#g)"/>
      <path d="M14 34V18l10-6 10 6v16h-6v-9h-8v9h-6Z" fill="#fff" opacity=".95"/>
      <defs><linearGradient id="g" x1="0" y1="0" x2="48" y2="48">
        <stop stop-color="#c9a44c"/><stop offset="1" stop-color="#e0bd6a"/></linearGradient></defs>
    </svg>`;
  }

  /* -------------------------------------------------------- start */
  function init() {
    if (API.token && API.user) boot();
    else renderLogin();
  }

  return {
    init, register, navigate, t, esc, money, initials, html, modal, openModal, closeModal,
    confirmDelete, toast, can, roomBadge, payBadge, bookBadge, logoSVG, langSwitcher,
    ROOM_BADGE, PAY_BADGE, BOOK_BADGE,
  };
})();
