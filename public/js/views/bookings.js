/* ===================================================================
   Bookings view — searchable/filterable table, CRUD with guest+room
   selectors, check-in / check-out actions
   =================================================================== */
HMS.register('bookings', async () => {
  const t = HMS.t, esc = HMS.esc, money = HMS.money;
  const BOOK_ST = ['confirmed', 'checked_in', 'checked_out', 'cancelled'];
  const PAY_ST = ['pending', 'paid', 'refunded'];
  const state = { search: '', status: '', payment: '' };

  const node = HMS.html(`
    <div class="content">
      <div class="toolbar">
        <div class="field" style="margin:0;position:relative">
          <input id="bSearch" placeholder="${esc(t('c.search'))}" style="padding-left:38px;min-width:230px">
          <span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-mute)">${ICON.search}</span>
        </div>
        <select id="bStatus">
          <option value="">${esc(t('c.all'))} — ${esc(t('bk.status'))}</option>
          ${BOOK_ST.map((s) => `<option value="${s}">${esc(t('bst.' + s))}</option>`).join('')}
        </select>
        <select id="bPay">
          <option value="">${esc(t('c.all'))} — ${esc(t('bk.payment'))}</option>
          ${PAY_ST.map((s) => `<option value="${s}">${esc(t('pay.' + s))}</option>`).join('')}
        </select>
        <div class="toolbar__spacer"></div>
        ${HMS.can('bookings.manage') ? `<button class="btn btn--primary" id="bAdd">${ICON.plus}<span>${esc(t('bk.add'))}</span></button>` : ''}
      </div>
      <div class="panel"><div class="panel__body" style="padding:0"><div class="table-wrap" id="bWrap"></div></div></div>
    </div>`);

  const wrap = node.querySelector('#bWrap');

  function table(list) {
    if (!list.length) return `<div class="empty">${ICON.inbox}<h4>${esc(t('c.noResults'))}</h4></div>`;
    const rows = list.map((b) => {
      const acts = [];
      if (HMS.can('bookings.manage')) {
        if (b.status === 'confirmed')
          acts.push(`<button class="btn btn--gold btn--sm" data-cin="${b.id}">${ICON.login}<span>${esc(t('bk.doCheckIn'))}</span></button>`);
        if (b.status === 'checked_in')
          acts.push(`<button class="btn btn--gold btn--sm" data-cout="${b.id}">${ICON.out}<span>${esc(t('bk.doCheckOut'))}</span></button>`);
        acts.push(`<button class="btn btn--ghost btn--icon btn--sm" data-edit="${b.id}" title="${esc(t('c.edit'))}">${ICON.edit}</button>`);
      }
      if (HMS.can('bookings.delete'))
        acts.push(`<button class="btn btn--danger btn--icon btn--sm" data-del="${b.id}" title="${esc(t('c.delete'))}">${ICON.trash}</button>`);

      const nights = Math.max(1, Math.round((new Date(b.check_out) - new Date(b.check_in)) / 864e5));
      return `
        <tr>
          <td><div class="cell-strong">${esc(b.first_name)} ${esc(b.last_name)}</div><div class="cell-sub">${esc(b.passport)}</div></td>
          <td><div class="cell-strong">#${esc(b.room_number)}</div><div class="cell-sub">${esc(b.room_type)}</div></td>
          <td>${esc(b.check_in)}<div class="cell-sub">→ ${esc(b.check_out)} · ${nights} ${esc(t('c.nights'))}</div></td>
          <td>${HMS.bookBadge(b.status)}</td>
          <td>${HMS.payBadge(b.payment_status)}</td>
          <td class="cell-strong">${money(b.total_amount)}</td>
          <td><div class="row-actions">${acts.join('') || '—'}</div></td>
        </tr>`;
    }).join('');
    return `<table class="tbl">
      <thead><tr>
        <th>${esc(t('bk.guest'))}</th><th>${esc(t('bk.room'))}</th>
        <th>${esc(t('bk.checkIn'))} / ${esc(t('bk.checkOut'))}</th>
        <th>${esc(t('bk.status'))}</th><th>${esc(t('bk.payment'))}</th>
        <th>${esc(t('bk.amount'))}</th><th>${esc(t('c.actions'))}</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
  }

  async function load() {
    wrap.innerHTML = `<div style="padding:20px"><div class="skel" style="height:48px;margin-bottom:10px"></div><div class="skel" style="height:48px;margin-bottom:10px"></div><div class="skel" style="height:48px"></div></div>`;
    const list = await API.bookings(state);
    wrap.innerHTML = table(list);
    wrap.querySelectorAll('[data-cin]').forEach((b) => { b.onclick = () => act(() => API.checkIn(b.dataset.cin), 't.checkedIn'); });
    wrap.querySelectorAll('[data-cout]').forEach((b) => { b.onclick = () => act(() => API.checkOut(b.dataset.cout), 't.checkedOut'); });
    wrap.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openForm(b.dataset.edit, list); });
    wrap.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => HMS.confirmDelete(async () => act(() => API.deleteBooking(b.dataset.del), 't.deleted'));
    });
  }

  async function act(fn, okKey) {
    try { await fn(); HMS.toast(okKey); load(); }
    catch (e) { HMS.toast('t.error', 'err'); }
  }

  async function openForm(id, list) {
    const [guests, rooms] = await Promise.all([API.guests(), API.rooms()]);
    const b = id ? (list || []).find((x) => String(x.id) === String(id)) || await API.bookings({}).then((a) => a.find((x) => String(x.id) === String(id))) : null;
    const cur = b || { guest_id: '', room_id: '', check_in: '', check_out: '', payment_status: 'pending', status: 'confirmed', notes: '' };

    const body = `
      <div class="form-grid">
        <div class="field col-span"><label>${esc(t('bk.guest'))}</label>
          <select id="f_guest"><option value="">${esc(t('bk.selectGuest'))}</option>
            ${guests.map((g) => `<option value="${g.id}" ${String(g.id) === String(cur.guest_id) ? 'selected' : ''}>${esc(g.first_name)} ${esc(g.last_name)} — ${esc(g.passport)}</option>`).join('')}
          </select></div>
        <div class="field col-span"><label>${esc(t('bk.room'))}</label>
          <select id="f_room"><option value="">${esc(t('bk.selectRoom'))}</option>
            ${rooms.map((r) => `<option value="${r.id}" data-price="${r.price}" ${String(r.id) === String(cur.room_id) ? 'selected' : ''}>#${esc(r.number)} — ${esc(r.type)} (${money(r.price)}/${esc(t('c.perNight'))})</option>`).join('')}
          </select></div>
        <div class="field"><label>${esc(t('bk.checkIn'))}</label><input id="f_in" type="date" value="${esc(cur.check_in)}"></div>
        <div class="field"><label>${esc(t('bk.checkOut'))}</label><input id="f_out" type="date" value="${esc(cur.check_out)}"></div>
        <div class="field"><label>${esc(t('bk.status'))}</label>
          <select id="f_status">${BOOK_ST.map((s) => `<option value="${s}" ${s === cur.status ? 'selected' : ''}>${esc(t('bst.' + s))}</option>`).join('')}</select></div>
        <div class="field"><label>${esc(t('bk.payment'))}</label>
          <select id="f_pay">${PAY_ST.map((s) => `<option value="${s}" ${s === cur.payment_status ? 'selected' : ''}>${esc(t('pay.' + s))}</option>`).join('')}</select></div>
        <div class="field col-span"><label>${esc(t('bk.notes'))}</label><textarea id="f_notes" rows="2">${esc(cur.notes || '')}</textarea></div>
        <div class="field col-span" id="f_estimate" style="margin:0;color:var(--text-soft);font-size:13.5px"></div>
      </div>`;
    const foot = `<button class="btn btn--ghost" data-close>${esc(t('c.cancel'))}</button>
                  <button class="btn btn--primary" id="f_save">${esc(t('c.save'))}</button>`;
    const m = HMS.modal({ title: id ? t('bk.editTitle') : t('bk.addTitle'), bodyHTML: body, footHTML: foot });
    m.querySelector('[data-close]').onclick = HMS.closeModal;
    m.querySelector('.x').onclick = HMS.closeModal;

    const est = m.querySelector('#f_estimate');
    function recalc() {
      const ro = m.querySelector('#f_room').selectedOptions[0];
      const price = ro ? Number(ro.dataset.price || 0) : 0;
      const ci = m.querySelector('#f_in').value, co = m.querySelector('#f_out').value;
      if (price && ci && co) {
        const n = Math.round((new Date(co) - new Date(ci)) / 864e5);
        if (n > 0) { est.innerHTML = `${n} ${esc(t('c.nights'))} × ${money(price)} = <b style="color:var(--text)">${money(n * price)}</b>`; return; }
      }
      est.textContent = '';
    }
    ['#f_room', '#f_in', '#f_out'].forEach((s) => { m.querySelector(s).onchange = recalc; });
    recalc();

    m.querySelector('#f_save').onclick = async () => {
      const payload = {
        guest_id: Number(m.querySelector('#f_guest').value),
        room_id: Number(m.querySelector('#f_room').value),
        check_in: m.querySelector('#f_in').value,
        check_out: m.querySelector('#f_out').value,
        status: m.querySelector('#f_status').value,
        payment_status: m.querySelector('#f_pay').value,
        notes: m.querySelector('#f_notes').value.trim(),
      };
      if (!payload.guest_id || !payload.room_id || !payload.check_in || !payload.check_out) { HMS.toast('t.error', 'err'); return; }
      if (new Date(payload.check_out) <= new Date(payload.check_in)) { HMS.toast('t.error', 'err'); return; }
      try {
        if (id) { await API.updateBooking(id, payload); HMS.toast('t.updated'); }
        else { await API.createBooking(payload); HMS.toast('t.created'); }
        HMS.closeModal(); load();
      } catch (e) { HMS.toast('t.error', 'err'); }
    };
    HMS.openModal(m);
  }

  let deb;
  node.querySelector('#bSearch').oninput = (e) => { clearTimeout(deb); deb = setTimeout(() => { state.search = e.target.value.trim(); load(); }, 250); };
  node.querySelector('#bStatus').onchange = (e) => { state.status = e.target.value; load(); };
  node.querySelector('#bPay').onchange = (e) => { state.payment = e.target.value; load(); };
  const addBtn = node.querySelector('#bAdd'); if (addBtn) addBtn.onclick = () => openForm(null, []);

  await load();
  return node;
});
