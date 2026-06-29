/* ===================================================================
   Guests view — searchable table, CRUD (admin/receptionist),
   full profile with related room + booking history
   =================================================================== */
HMS.register('guests', async () => {
  const t = HMS.t, esc = HMS.esc, money = HMS.money;
  const state = { search: '' };

  const node = HMS.html(`
    <div class="content">
      <div class="toolbar">
        <div class="field" style="margin:0;position:relative">
          <input id="gSearch" placeholder="${esc(t('c.search'))}" style="padding-left:38px;min-width:260px">
          <span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-mute)">${ICON.search}</span>
        </div>
        <div class="toolbar__spacer"></div>
        ${HMS.can('guests.manage') ? `<button class="btn btn--primary" id="gAdd">${ICON.plus}<span>${esc(t('guests.add'))}</span></button>` : ''}
      </div>
      <div class="panel"><div class="panel__body" style="padding:0"><div class="table-wrap" id="gWrap"></div></div></div>
    </div>`);

  const wrap = node.querySelector('#gWrap');

  function table(list) {
    if (!list.length) return `<div class="empty">${ICON.inbox}<h4>${esc(t('c.noResults'))}</h4></div>`;
    const rows = list.map((g) => `
      <tr>
        <td><div style="display:flex;align-items:center;gap:10px">
          <div class="avatar" style="width:34px;height:34px;font-size:13px">${esc(HMS.initials(g.first_name, g.last_name))}</div>
          <span class="cell-strong">${esc(g.first_name)} ${esc(g.last_name)}</span></div></td>
        <td>${esc(g.passport)}</td>
        <td>${esc(g.phone)}</td>
        <td class="cell-sub">${esc(g.email || '—')}</td>
        <td><span class="badge badge--blue">${g.bookings_count}</span></td>
        <td><div class="row-actions">
          <button class="btn btn--ghost btn--icon btn--sm" data-view="${g.id}" title="${esc(t('c.view'))}">${ICON.eye}</button>
          ${HMS.can('guests.manage') ? `<button class="btn btn--ghost btn--icon btn--sm" data-edit="${g.id}" title="${esc(t('c.edit'))}">${ICON.edit}</button>` : ''}
          ${HMS.can('guests.delete') ? `<button class="btn btn--danger btn--icon btn--sm" data-del="${g.id}" title="${esc(t('c.delete'))}">${ICON.trash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<table class="tbl">
      <thead><tr>
        <th>${esc(t('guests.firstName'))}</th><th>${esc(t('guests.passport'))}</th>
        <th>${esc(t('guests.phone'))}</th><th>${esc(t('guests.email'))}</th>
        <th>${esc(t('guests.bookings'))}</th><th>${esc(t('c.actions'))}</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
  }

  async function load() {
    wrap.innerHTML = `<div style="padding:20px"><div class="skel" style="height:48px;margin-bottom:10px"></div><div class="skel" style="height:48px;margin-bottom:10px"></div><div class="skel" style="height:48px"></div></div>`;
    const list = await API.guests(state);
    wrap.innerHTML = table(list);
    wrap.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => viewProfile(b.dataset.view); });
    wrap.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openForm(b.dataset.edit); });
    wrap.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => HMS.confirmDelete(async () => {
        try { await API.deleteGuest(b.dataset.del); HMS.toast('t.deleted'); load(); }
        catch (e) { HMS.toast('t.error', 'err'); }
      });
    });
  }

  async function viewProfile(id) {
    const g = await API.guest(id);
    const history = (g.bookings && g.bookings.length) ? `
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>${esc(t('bk.room'))}</th><th>${esc(t('bk.checkIn'))}</th><th>${esc(t('bk.checkOut'))}</th><th>${esc(t('bk.status'))}</th><th>${esc(t('bk.payment'))}</th><th>${esc(t('bk.amount'))}</th></tr></thead>
        <tbody>${g.bookings.map((b) => `
          <tr>
            <td class="cell-strong">#${esc(b.room_number)} <span class="cell-sub">${esc(b.room_type)}</span></td>
            <td>${esc(b.check_in)}</td><td>${esc(b.check_out)}</td>
            <td>${HMS.bookBadge(b.status)}</td><td>${HMS.payBadge(b.payment_status)}</td>
            <td class="cell-strong">${money(b.total_amount)}</td>
          </tr>`).join('')}</tbody>
      </table></div>`
      : `<div class="empty">${ICON.inbox}<h4>${esc(t('guests.noBookings'))}</h4></div>`;

    const body = `
      <div class="profile-head">
        <div class="avatar">${esc(HMS.initials(g.first_name, g.last_name))}</div>
        <div><h3>${esc(g.first_name)} ${esc(g.last_name)}</h3><div class="cell-sub">${esc(g.passport)}</div></div>
      </div>
      <div class="kv">
        <div class="kv__item"><span>${esc(t('guests.phone'))}</span><b>${esc(g.phone)}</b></div>
        <div class="kv__item"><span>${esc(t('guests.email'))}</span><b>${esc(g.email || '—')}</b></div>
        <div class="kv__item"><span>${esc(t('guests.address'))}</span><b>${esc(g.address || '—')}</b></div>
        <div class="kv__item"><span>${esc(t('guests.bookings'))}</span><b>${g.bookings ? g.bookings.length : 0}</b></div>
      </div>
      <h4 style="margin:22px 0 12px;font-size:15px">${esc(t('guests.history'))}</h4>
      ${history}`;
    const m = HMS.modal({ title: t('guests.profile'), bodyHTML: body, footHTML: `<button class="btn btn--ghost" data-close>${esc(t('c.close'))}</button>`, lg: true });
    m.querySelector('[data-close]').onclick = HMS.closeModal;
    m.querySelector('.x').onclick = HMS.closeModal;
    HMS.openModal(m);
  }

  async function openForm(id) {
    const g = id ? await API.guest(id) : { first_name: '', last_name: '', passport: '', phone: '', email: '', address: '' };
    const body = `
      <div class="form-grid">
        <div class="field"><label>${esc(t('guests.firstName'))}</label><input id="f_first" value="${esc(g.first_name)}"></div>
        <div class="field"><label>${esc(t('guests.lastName'))}</label><input id="f_last" value="${esc(g.last_name)}"></div>
        <div class="field"><label>${esc(t('guests.passport'))}</label><input id="f_pass" value="${esc(g.passport)}"></div>
        <div class="field"><label>${esc(t('guests.phone'))}</label><input id="f_phone" value="${esc(g.phone)}"></div>
        <div class="field"><label>${esc(t('guests.email'))}</label><input id="f_email" type="email" value="${esc(g.email || '')}"></div>
        <div class="field"><label>${esc(t('guests.address'))}</label><input id="f_addr" value="${esc(g.address || '')}"></div>
      </div>`;
    const foot = `<button class="btn btn--ghost" data-close>${esc(t('c.cancel'))}</button>
                  <button class="btn btn--primary" id="f_save">${esc(t('c.save'))}</button>`;
    const m = HMS.modal({ title: id ? t('guests.editTitle') : t('guests.addTitle'), bodyHTML: body, footHTML: foot });
    m.querySelector('[data-close]').onclick = HMS.closeModal;
    m.querySelector('.x').onclick = HMS.closeModal;
    m.querySelector('#f_save').onclick = async () => {
      const payload = {
        first_name: m.querySelector('#f_first').value.trim(),
        last_name: m.querySelector('#f_last').value.trim(),
        passport: m.querySelector('#f_pass').value.trim(),
        phone: m.querySelector('#f_phone').value.trim(),
        email: m.querySelector('#f_email').value.trim(),
        address: m.querySelector('#f_addr').value.trim(),
      };
      if (!payload.first_name || !payload.last_name || !payload.passport || !payload.phone) { HMS.toast('t.error', 'err'); return; }
      try {
        if (id) { await API.updateGuest(id, payload); HMS.toast('t.updated'); }
        else { await API.createGuest(payload); HMS.toast('t.created'); }
        HMS.closeModal(); load();
      } catch (e) { HMS.toast('t.error', 'err'); }
    };
    HMS.openModal(m);
  }

  let deb;
  node.querySelector('#gSearch').oninput = (e) => { clearTimeout(deb); deb = setTimeout(() => { state.search = e.target.value.trim(); load(); }, 250); };
  const addBtn = node.querySelector('#gAdd'); if (addBtn) addBtn.onclick = () => openForm(null);

  await load();
  return node;
});
