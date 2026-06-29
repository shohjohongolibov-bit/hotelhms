/* ===================================================================
   API client
   =================================================================== */
window.API = (function () {
  let token = localStorage.getItem('hms_token') || null;
  let user = JSON.parse(localStorage.getItem('hms_user') || 'null');

  function setSession(t, u) {
    token = t; user = u;
    localStorage.setItem('hms_token', t);
    localStorage.setItem('hms_user', JSON.stringify(u));
  }
  function clearSession() {
    token = null; user = null;
    localStorage.removeItem('hms_token');
    localStorage.removeItem('hms_user');
  }

  async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) { clearSession(); location.reload(); throw new Error('Session expired'); }

    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error) || 'Request failed');
    return data;
  }

  return {
    get token() { return token; },
    get user() { return user; },
    setSession, clearSession,

    login: (username, password) => request('POST', '/auth/login', { username, password }),

    dashboard: () => request('GET', '/dashboard/stats'),

    rooms: (q = {}) => request('GET', `/rooms${qs(q)}`),
    room: (id) => request('GET', `/rooms/${id}`),
    createRoom: (b) => request('POST', '/rooms', b),
    updateRoom: (id, b) => request('PUT', `/rooms/${id}`, b),
    roomStatus: (id, status) => request('PATCH', `/rooms/${id}/status`, { status }),
    deleteRoom: (id) => request('DELETE', `/rooms/${id}`),

    guests: (q = {}) => request('GET', `/guests${qs(q)}`),
    guest: (id) => request('GET', `/guests/${id}`),
    createGuest: (b) => request('POST', '/guests', b),
    updateGuest: (id, b) => request('PUT', `/guests/${id}`, b),
    deleteGuest: (id) => request('DELETE', `/guests/${id}`),

    bookings: (q = {}) => request('GET', `/bookings${qs(q)}`),
    createBooking: (b) => request('POST', '/bookings', b),
    updateBooking: (id, b) => request('PUT', `/bookings/${id}`, b),
    checkIn: (id) => request('PATCH', `/bookings/${id}/check-in`),
    checkOut: (id) => request('PATCH', `/bookings/${id}/check-out`),
    deleteBooking: (id) => request('DELETE', `/bookings/${id}`),
  };

  function qs(obj) {
    const p = Object.entries(obj).filter(([, v]) => v !== '' && v != null);
    return p.length ? '?' + new URLSearchParams(p).toString() : '';
  }
})();
