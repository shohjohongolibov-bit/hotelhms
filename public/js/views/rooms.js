/* ===================================================================
   Rooms view — searchable card grid, status control (housekeeper),
   full CRUD (admin)
   =================================================================== */
HMS.register('rooms', async () => {
  const t = HMS.t, esc = HMS.esc, money = HMS.money;
  const ROOM_TYPES = ['Standard', 'Deluxe', 'Suite', 'Family'];
  const STATUSES = ['available', 'occupied', 'cleaning', 'maintenance'];

  const state = { search: '', status: '', type: '' };

  const node = HMS.html(`
    <div class="content">
      <div class="toolbar">
        <div class="field" style="margin:0;position:relative">
          <input id="rSearch" placeholder="${esc(t('c.search'))}" style="padding-left:38px;min-width:230px">
          <span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-mute)">${ICON.search}</span>
        </div>
        <select id="rStatus">
          <option value="">${esc(t('c.all'))} — ${esc(t('rooms.status'))}</option>
          ${STATUSES.map((s) => `<option value="${s}">${esc(t('st.' + s))}</option>`).join('')}
        </select>
        <select id="rType">
          <option value="">${esc(t('c.all'))} — ${esc(t('rooms.type'))}</option>
          ${ROOM_TYPES.map((s) => `<option value="${s}">${esc(s)}</option>`).join('')}
        </select>
        <div class="toolbar__spacer"></div>
        ${HMS.can('rooms.manage') ? `<button class="btn btn--primary" id="rAdd">${ICON.plus}<span>${esc(t('rooms.add'))}</span></button>` : ''}
      </div>
      <div id="rGrid" class="room-grid"></div>
    </div>`);

  const grid = node.querySelector('#rGrid');

  function card(r) {
    const canStatus = HMS.can('rooms.status'), canManage = HMS.can('rooms.manage');
    const statusControl = canStatus
      ? `<select class="rstatus" data-id="${r.id}" style="width:100%;padding:9px 12px;border:1.5px solid var(--line);border-radius:var(--radius-sm);background:var(--surface)">
           ${STATUSES.map((s) => `<option value="${s}" ${s === r.status ? 'selected' : ''}>${esc(t('st.' + s))}</option>`).join('')}
         </select>`
      : HMS.roomBadge(r.status);

    const manageBtns = canManage ? `
      <div class="room-card__actions">
        <button class="btn btn--ghost btn--sm" data-edit="${r.id}">${ICON.edit}<span>${esc(t('c.edit'))}</span></button>
        <button class="btn btn--danger btn--sm" data-del="${r.id}">${ICON.trash}</button>
      </div>` : '';

    return `
      <div class="room-card">
        <div class="room-card__top">
          <div><div class="room-card__num">#${esc(r.number)}</div><div class="room-card__type">${esc(r.type)}</div></div>
          ${ICON.bed}
        </div>
        <div class="room-card__body">
          <div class="room-card__row"><span>${esc(t('rooms.capacity'))}</span><b>${r.capacity} ${esc(t('c.persons'))}</b></div>
          <div class="room-card__row"><span>${esc(t('rooms.price'))}</span><span class="room-card__price">${money(r.price)}<small>/${esc(t('c.perNight'))}</small></span></div>
          <div style="margin-top:12px">${statusControl}</div>
          ${r.description ? `<div class="cell-sub" style="margin-top:10px">${esc(r.description)}</div>` : ''}
        </div>
        ${manageBtns}
      </div>`;
  }

  async function load() {
    grid.innerHTML = `<div class="skel skel-card"></div><div class="skel skel-card"></div><div class="skel skel-card"></div>`;
    const rooms = await API.rooms(state);
    if (!rooms.length) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${ICON.inbox}<h4>${esc(t('c.noResults'))}</h4></div>`;
      return;
    }
    grid.innerHTML = rooms.map(card).join('');
    bindCards();
  }

  function bindCards() {
    grid.querySelectorAll('.rstatus').forEach((sel) => {
      sel.onchange = async () => {
        try { await API.roomStatus(sel.dataset.id, sel.value); HMS.toast('t.statusUpdated'); load(); }
        catch (e) { HMS.toast('t.error', 'err'); }
      };
    });
    grid.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openForm(b.dataset.edit); });
    grid.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => HMS.confirmDelete(async () => {
        try { await API.deleteRoom(b.dataset.del); HMS.toast('t.deleted'); load(); }
        catch (e) { HMS.toast('t.error', 'err'); }
      });
    });
  }

  async function openForm(id) {
    const r = id ? await API.room(id) : { number: '', type: 'Standard', price: '', capacity: 2, status: 'available', description: '' };
    const body = `
      <div class="form-grid">
        <div class="field"><label>${esc(t('rooms.number'))}</label><input id="f_number" value="${esc(r.number)}"></div>
        <div class="field"><label>${esc(t('rooms.type'))}</label>
          <select id="f_type">${ROOM_TYPES.map((x) => `<option ${x === r.type ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
        <div class="field"><label>${esc(t('rooms.price'))} ($)</label><input id="f_price" type="number" min="0" step="1" value="${esc(r.price)}"></div>
        <div class="field"><label>${esc(t('rooms.capacity'))}</label><input id="f_capacity" type="number" min="1" step="1" value="${esc(r.capacity)}"></div>
        <div class="field"><label>${esc(t('rooms.status'))}</label>
          <select id="f_status">${STATUSES.map((s) => `<option value="${s}" ${s === r.status ? 'selected' : ''}>${esc(t('st.' + s))}</option>`).join('')}</select></div>
        <div class="field col-span"><label>${esc(t('rooms.description'))}</label><textarea id="f_desc" rows="2">${esc(r.description || '')}</textarea></div>
      </div>`;
    const foot = `<button class="btn btn--ghost" data-close>${esc(t('c.cancel'))}</button>
                  <button class="btn btn--primary" id="f_save">${esc(t('c.save'))}</button>`;
    const m = HMS.modal({ title: id ? t('rooms.editTitle') : t('rooms.addTitle'), bodyHTML: body, footHTML: foot });
    m.querySelector('[data-close]').onclick = HMS.closeModal;
    m.querySelector('.x').onclick = HMS.closeModal;
    m.querySelector('#f_save').onclick = async () => {
      const payload = {
        number: m.querySelector('#f_number').value.trim(),
        type: m.querySelector('#f_type').value,
        price: Number(m.querySelector('#f_price').value),
        capacity: Number(m.querySelector('#f_capacity').value),
        status: m.querySelector('#f_status').value,
        description: m.querySelector('#f_desc').value.trim(),
      };
      if (!payload.number || !payload.price || !payload.capacity) { HMS.toast('t.error', 'err'); return; }
      try {
        if (id) { await API.updateRoom(id, payload); HMS.toast('t.updated'); }
        else { await API.createRoom(payload); HMS.toast('t.created'); }
        HMS.closeModal(); load();
      } catch (e) { HMS.toast('t.error', 'err'); }
    };
    HMS.openModal(m);
  }

  /* wire toolbar */
  let deb;
  node.querySelector('#rSearch').oninput = (e) => { clearTimeout(deb); deb = setTimeout(() => { state.search = e.target.value.trim(); load(); }, 250); };
  node.querySelector('#rStatus').onchange = (e) => { state.status = e.target.value; load(); };
  node.querySelector('#rType').onchange = (e) => { state.type = e.target.value; load(); };
  const addBtn = node.querySelector('#rAdd'); if (addBtn) addBtn.onclick = () => openForm(null);

  await load();
  return node;
});
