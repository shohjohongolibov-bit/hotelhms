/* ===================================================================
   Dashboard view — KPI cards, room-status donut, room-type bars,
   recent bookings table
   =================================================================== */
HMS.register('dashboard', async () => {
  const t = HMS.t, esc = HMS.esc, money = HMS.money;
  const d = await API.dashboard();
  const T = d.totals;

  const STATUS_COLORS = {
    available: 'var(--green)', occupied: 'var(--blue)',
    cleaning: 'var(--amber)', maintenance: 'var(--red)',
  };

  /* ---- KPI cards ---------------------------------------------------- */
  const cards = [
    { icon: 'bed', bg: 'var(--blue-bg)', fg: 'var(--blue)', val: T.rooms, lbl: t('dash.totalRooms') },
    { icon: 'guests', bg: 'var(--violet-bg)', fg: 'var(--violet)', val: T.guests, lbl: t('dash.guests') },
    { icon: 'bookings', bg: 'var(--amber-bg)', fg: 'var(--amber)', val: T.activeBookings, lbl: t('dash.activeBookings') },
    { icon: 'money', bg: 'var(--green-bg)', fg: 'var(--green)', val: T.revenue, lbl: t('dash.revenue'), money: true },
  ];

  const statGrid = cards.map((c) => `
    <div class="stat">
      <div class="ic" style="background:${c.bg};color:${c.fg}">${ICON[c.icon]}</div>
      <div class="val" data-count="${c.val}" data-money="${c.money ? 1 : 0}">0</div>
      <div class="lbl">${esc(c.lbl)}</div>
    </div>`).join('');

  /* ---- donut (room status) ----------------------------------------- */
  const rs = d.roomStatus || {};
  const order = ['available', 'occupied', 'cleaning', 'maintenance'];
  const total = order.reduce((s, k) => s + (rs[k] || 0), 0) || 1;
  let acc = 0;
  const segs = order.filter((k) => rs[k]).map((k) => {
    const from = (acc / total) * 360;
    acc += rs[k];
    const to = (acc / total) * 360;
    return `${STATUS_COLORS[k]} ${from}deg ${to}deg`;
  }).join(', ');

  const legend = order.map((k) => `
    <div class="room-card__row">
      <span><span class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${STATUS_COLORS[k]};margin-right:8px"></span>${esc(t('st.' + k))}</span>
      <b>${rs[k] || 0}</b>
    </div>`).join('');

  /* ---- room-type bars ---------------------------------------------- */
  const maxType = Math.max(1, ...d.roomTypes.map((r) => r.c));
  const bars = d.roomTypes.map((r) => `
    <div class="barrow">
      <span>${esc(r.type)}</span>
      <div class="track"><div class="fill" data-w="${(r.c / maxType) * 100}"></div></div>
      <span class="n">${r.c}</span>
    </div>`).join('');

  /* ---- recent bookings table --------------------------------------- */
  const rows = d.recentBookings.length ? d.recentBookings.map((b) => `
    <tr>
      <td class="cell-strong">${esc(b.first_name)} ${esc(b.last_name)}</td>
      <td>#${esc(b.room_number)}</td>
      <td>${esc(b.check_in)} <span class="cell-sub">→ ${esc(b.check_out)}</span></td>
      <td>${HMS.bookBadge(b.status)}</td>
      <td>${HMS.payBadge(b.payment_status)}</td>
      <td class="cell-strong">${money(b.total_amount)}</td>
    </tr>`).join('')
    : `<tr><td colspan="6"><div class="empty">${ICON.inbox}<h4>${esc(t('c.noResults'))}</h4></div></td></tr>`;

  const node = HMS.html(`
    <div class="content">
      <div class="stat-grid">${statGrid}</div>

      <div class="grid-2" style="margin-bottom:18px">
        <div class="panel">
          <div class="panel__head"><h3>${esc(t('dash.recent'))}</h3></div>
          <div class="panel__body" style="padding:0">
            <div class="table-wrap"><table class="tbl">
              <thead><tr>
                <th>${esc(t('bk.guest'))}</th><th>${esc(t('bk.room'))}</th>
                <th>${esc(t('bk.checkIn'))} / ${esc(t('bk.checkOut'))}</th>
                <th>${esc(t('bk.status'))}</th><th>${esc(t('bk.payment'))}</th>
                <th>${esc(t('bk.amount'))}</th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table></div>
          </div>
        </div>

        <div class="panel">
          <div class="panel__head"><h3>${esc(t('dash.roomStatus'))}</h3></div>
          <div class="panel__body">
            <div style="display:flex;justify-content:center;margin-bottom:18px">
              <div class="donut" style="background:conic-gradient(${segs})">
                <div class="donut-center"><b>${T.occupancy}%</b><span>${esc(t('dash.occupancy'))}</span></div>
              </div>
            </div>
            ${legend}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head"><h3>${esc(t('dash.roomTypes'))}</h3></div>
        <div class="panel__body"><div class="barchart">${bars}</div></div>
      </div>
    </div>`);

  /* ---- animations: count-up + bar fill ----------------------------- */
  requestAnimationFrame(() => {
    node.querySelectorAll('[data-count]').forEach((el) => {
      const end = Number(el.dataset.count), isMoney = el.dataset.money === '1', dur = 900;
      const start = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const v = Math.round(end * (1 - Math.pow(1 - p, 3)));
        el.textContent = isMoney ? money(v) : v.toLocaleString('en-US');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    node.querySelectorAll('.fill').forEach((f) => { f.style.width = f.dataset.w + '%'; });
  });

  return node;
});
