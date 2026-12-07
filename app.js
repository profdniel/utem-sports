const $ = (s) => document.querySelector(s),
  app = $('#app'),
  navEl = $('#nav'),
  dialogEl = $('#dlg');
let currentUser = null,
  currentTab = 'home';
// Stops users from injecting HTML/scripts through names or titles
const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
// Send a request to api.php and return the JSON answer
async function api(a, d) {
  const r = await fetch(
    'api.php?a=' + a,
    d
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(d),
        }
      : {},
  );
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}
async function safely(fn) {
  try {
    await fn();
  } catch (e) {
    toast(e.message);
  }
}
const statusBadge = (s) => `<span class="tag ${s}">${s}</span>`;
const formatDate = (d) =>
  d
    ? new Date(d + 'T00:00').toLocaleDateString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';
const shortTime = (t) => t.slice(0, 5);

async function init() {
  currentUser = await api('me');
  render();
}
// Hourly start times offered in the booking popup
const TIME_SLOTS = ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];

// One emoji per sport (used on facility and equipment cards)
const SPORT_ICONS = {
  Football: '⚽', Futsal: '⚽', Hockey: '🏑', Rugby: '🏉', Basketball: '🏀', Netball: '🏀', Volleyball: '🏐', Handball: '🤾',
  'Sepak Takraw': '🏐', Softball: '🥎', Kabaddi: '🤼', Badminton: '🏸', Tennis: '🎾', 'Table Tennis': '🏓', Archery: '🏹',
  'Lawn Bowls': '🎳', 'Tenpin Bowling': '🎳', Petanque: '🎯', Darts: '🎯', Chess: '♟️', 'Martial Arts': '🥋',
  Kayaking: '🛶', 'Indoor Rowing': '🚣', Cycling: '🚴',
};

// "16:00" + 2 hours = "18:00"
function addHours(time, hours) {
  const hour = parseInt(time.slice(0, 2)) + hours;
  return String(hour).padStart(2, '0') + time.slice(2);
}

// Draw the menu and the page that matches the logged-in user
function render() {
  document.body.classList.toggle('auth-mode', !currentUser);
  if (!currentUser) {
    navEl.innerHTML = '';
    return authView();
  }
  const isAdmin = currentUser.role === 'admin';
  const tabs = isAdmin
    ? [['home', 'Dashboard'], ['requests', 'Bookings'], ['courts', 'Courts'], ['equip', 'Equipment'], ['news', 'Announcements'], ['users', 'Users']]
    : [['home', 'Dashboard'], ['book', 'Facilities'], ['mine', 'My bookings'], ['equip', 'Equipment'], ['news', 'Announcements']];
  const pages = isAdmin
    ? { home: adminHome, requests: adminRequests, courts: adminCourts, equip: adminEquipment, news: news, users: adminUsers }
    : { home: userDashboard, book: userHome, mine: myView, equip: equipmentView, news: news };

  navEl.innerHTML =
    tabs.map(([key, label]) => `<button class="${currentTab === key ? 'on' : ''}" data-t="${key}">${label}</button>`).join('') +
    '<button id="out">Log out</button>';
  navEl.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { currentTab = b.dataset.t; render(); }));
  $('#out').onclick = () => safely(async () => { await api('logout', {}); currentUser = null; currentTab = 'home'; render(); });

  safely(pages[currentTab] || pages.home);
}


// Login and register page (press Enter to submit)
function authView() {
  let reg = false;
  const draw = () => {
    app.innerHTML = `<div class="card auth"><h1>${reg ? 'Create account' : 'Log in'}</h1>
      <p class="mut">${reg ? 'Use your UTeM email.' : 'Demo: ahmad@utem.edu.my or admin@utem.edu.my, password: password'}</p>
      ${reg ? `<label>Full name</label><input id="n">
      <label>Faculty or Staff</label><select id="f"><option value="">Choose one...</option>${FACULTIES.map((f) => `<option>${f}</option>`).join('')}</select>` : ''}
      <label>Email</label><input id="e" type="email"><label>Password</label><input id="p" type="password">
      <p class="err" id="er"></p>
      <div class="acts" style="justify-content:space-between"><button class="b alt" id="sw">${reg ? 'I have an account' : 'Create account'}</button><button class="b" id="go">${reg ? 'Register' : 'Log in'}</button></div></div>`;
    $('#sw').onclick = () => { reg = !reg; draw(); };
    $('#go').onclick = async () => {
      try {
        currentUser = await api(reg ? 'register' : 'login', {
          name: reg ? $('#n').value : '',
          faculty: reg ? $('#f').value : '',
          email: $('#e').value,
          password: $('#p').value,
        });
        currentTab = 'home';
        render();
      } catch (e) {
        $('#er').textContent = e.message;
      }
    };
    // Pressing Enter in any box clicks the main button
    app.querySelectorAll('input, select').forEach((box) => (box.onkeydown = (e) => { if (e.key === 'Enter') $('#go').click(); }));
  };
  draw();
}


// STUDENT: facilities page = hero search + category pills + facility cards
async function userHome() {
  const [courts, myBookings] = await Promise.all([api('courts'), api('my')]);
  const categories = ['All', ...new Set(courts.map((c) => c.category).filter(Boolean))];
  const sports = ['All', ...new Set(courts.map((c) => c.type))];
  const ratedCourts = courts.filter((c) => c.avg_rating);
  const avgRating = ratedCourts.length
    ? (ratedCourts.reduce((sum, c) => sum + Number(c.avg_rating), 0) / ratedCourts.length).toFixed(1)
    : '-';
  let searchText = '';
  let selectedSport = 'All';
  let selectedCategory = 'All';

  app.innerHTML = `
    <section class="hero-banner">
      <h1>Book your sports facility in seconds</h1>
      <p>Hi ${escapeHtml(currentUser.name)}, search and reserve UTeM facilities. All facilities are free to book.</p>
      <div class="hero-search">
        <input id="search" placeholder="Search facility or location...">
        <select id="sportSelect">${sports.map((s) => `<option value="${s}">${s === 'All' ? 'All sports' : s}</option>`).join('')}</select>
      </div>
      <div class="hero-numbers">
        <div><b>${courts.length}</b><span>Facilities</span></div>
        <div><b>${sports.length - 1}</b><span>Sports types</span></div>
        <div><b>${avgRating}</b><span>Student rating</span></div>
        <div><b>${myBookings.length}</b><span>Your bookings</span></div>
      </div>
    </section>
    <div class="section-head">
      <div><h2>Available facilities</h2><span class="mut" id="count"></span></div>
      <div class="pills" id="pills"></div>
    </div>
    <div class="grid" id="facilities"></div>`;

  // Redraw the pills and the cards whenever a filter changes
  function drawFacilities() {
    const text = searchText.toLowerCase();
    const shown = courts.filter(
      (c) =>
        (selectedCategory === 'All' || c.category === selectedCategory) &&
        (selectedSport === 'All' || c.type === selectedSport) &&
        (c.name.toLowerCase().includes(text) || (c.location || '').toLowerCase().includes(text)),
    );
    $('#count').textContent = shown.length + ' facilities found';
    $('#sportSelect').value = selectedSport;
    $('#pills').innerHTML = categories
      .map((c) => `<button class="pill ${c === selectedCategory ? 'on' : ''}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
      .join('');
    $('#facilities').innerHTML =
      shown
        .map((c) => {
          const open = c.status === 'active';
          return `<div class="card facility">
            <div class="facility-top ${c.type} ${open ? '' : 'maintenance'}">${SPORT_ICONS[c.type] || '🏟️'}
              <span class="rating-badge">★ ${c.avg_rating || 'New'}</span></div>
            <div class="facility-body">
              <h3>${escapeHtml(c.name)}</h3>
              <div class="meta">📍 ${escapeHtml(c.location || 'UTeM campus')}</div>
              <div class="meta">👥 ${c.capacity} pax &nbsp; ${open ? '' : statusBadge('maintenance')}</div>
              <div class="facility-foot">
                <span class="free-tag">Free</span>
                <button class="b" data-court="${c.id}" ${open ? '' : 'disabled'}>Book now</button>
              </div>
            </div></div>`;
        })
        .join('') || '<p class="empty">No facilities found. Try a different search.</p>';
    document.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { selectedCategory = b.dataset.cat; drawFacilities(); }));
    document.querySelectorAll('[data-court]').forEach((b) => (b.onclick = () => openBookingDialog(courts.find((c) => c.id == b.dataset.court))));
  }
  $('#search').oninput = (e) => { searchText = e.target.value; drawFacilities(); };
  $('#sportSelect').onchange = (e) => { selectedSport = e.target.value; drawFacilities(); };
  drawFacilities();
}


const announcementCard = (a) =>
  `<div class="card">${a.image ? `<img class="ann-img" src="${a.image}" alt="">` : ''}<span class="tag ${a.category.toLowerCase()}">${escapeHtml(a.category)}</span><h3 style="margin-top:8px">${escapeHtml(a.title)}</h3>${a.event_date ? `<small>${formatDate(a.event_date)}</small>` : ''}<p>${escapeHtml(a.body)}</p>${currentUser.role === 'admin' ? `<button class="b red" data-del="${a.id}">Delete</button>` : ''}</div>`;

// STUDENT: popup to choose date, duration and start time
async function openBookingDialog(court) {
  const today = new Date().toISOString().slice(0, 10);
  let date = today;
  let duration = 1;
  let startTime = '';
  let taken = []; // bookings that already exist on this court and date

  // A slot is free if the whole duration does not overlap a taken booking
  function isFree(slot) {
    const end = addHours(slot, duration);
    const isPast = date === today && Number(slot.slice(0, 2)) <= new Date().getHours();
    const clash = taken.some((t) => shortTime(t.start_time) < end && shortTime(t.end_time) > slot);
    return !clash && !isPast;
  }

  async function loadTaken() {
    taken = await api('slots&court_id=' + court.id + '&date=' + date);
    if (startTime && !isFree(startTime)) startTime = '';
    draw();
  }

  function draw() {
    dialogEl.innerHTML = `
      <h2 style="margin-top:0">Book ${escapeHtml(court.name)}</h2>
      <span class="mut">📍 ${escapeHtml(court.location || 'UTeM campus')}</span>
      <label class="field-label">Select date</label>
      <input id="date" type="date" min="${today}" value="${date}">
      <label class="field-label">Duration</label>
      <div class="choices three">${[1, 2, 3].map((h) => `<button class="choice ${h === duration ? 'on' : ''}" data-hours="${h}">${h} hour${h > 1 ? 's' : ''}</button>`).join('')}</div>
      <label class="field-label">Available time slots</label>
      <div class="choices">${TIME_SLOTS.map((t) => `<button class="choice ${t === startTime ? 'on' : ''}" data-slot="${t}" ${isFree(t) ? '' : 'disabled'}>${t}</button>`).join('')}</div>
      <div class="summary">
        <div><span>Cost</span><span>Free</span></div>
        <div><span>Time</span><span>${startTime ? startTime + ' to ' + addHours(startTime, duration) : '-'}</span></div>
        <div class="total"><span>Total</span><span>Free</span></div>
      </div>
      <p class="err" id="er"></p>
      <div class="acts"><button class="b alt" id="cancelBtn">Cancel</button><button class="b" id="confirmBtn" ${startTime ? '' : 'disabled'}>Send request</button></div>`;

    $('#date').onchange = (e) => { date = e.target.value; loadTaken(); };
    document.querySelectorAll('[data-hours]').forEach((b) => (b.onclick = () => { duration = Number(b.dataset.hours); if (startTime && !isFree(startTime)) startTime = ''; draw(); }));
    document.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => { startTime = b.dataset.slot; draw(); }));
    $('#cancelBtn').onclick = () => dialogEl.close();
    $('#confirmBtn').onclick = sendRequest;
  }

  async function sendRequest() {
    try {
      await api('book', { court_id: court.id, date: date, start: startTime, end: addHours(startTime, duration) });
      dialogEl.innerHTML = `
        <div style="text-align:center"><div class="done-tick">✓</div>
        <h2 style="margin:0 0 6px">Request sent</h2>
        <p class="mut">${escapeHtml(court.name)} on ${formatDate(date)}, ${startTime} to ${addHours(startTime, duration)}.<br>An admin will approve it soon. Check My bookings for the status.</p>
        <button class="b" id="doneBtn">Done</button></div>`;
      $('#doneBtn').onclick = () => { dialogEl.close(); currentTab = 'mine'; render(); };
    } catch (e) {
      $('#er').textContent = e.message;
    }
  }

  dialogEl.showModal();
  loadTaken();
}

// STUDENT: my bookings, cancel and rating
async function myView() {
  const my = await api('my'),
    today = new Date().toISOString().slice(0, 10);
  app.innerHTML = `<h2 style="margin-top:0">My bookings</h2><div class="wrap"><table><tr><th>Court</th><th>Date</th><th>Time</th><th>Status</th><th>Action</th></tr>${
    my
      .map(
        (b) =>
          `<tr><td>${escapeHtml(b.court)}</td><td>${formatDate(b.book_date)}</td><td>${shortTime(b.start_time)} to ${shortTime(b.end_time)}</td><td>${statusBadge(b.status)}</td><td>${
            b.status === 'confirmed' && b.book_date <= today
              ? `<span class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-r="${b.id}" data-n="${n}" aria-label="Rate ${n}">${b.rating >= n ? '★' : '☆'}</button>`).join('')}</span>`
              : ['pending', 'confirmed'].includes(b.status)
                ? `<button class="b red" data-c="${b.id}">Cancel</button>`
                : ''
          }</td></tr>`,
      )
      .join('') || '<tr><td colspan="5">No bookings yet.</td></tr>'
  }</table></div>`;
  document.querySelectorAll('[data-c]').forEach(
    (b) =>
      (b.onclick = () =>
        safely(async () => {
          await api('cancel', { id: b.dataset.c });
          toast('Booking cancelled');
          myView();
        })),
  );
  document.querySelectorAll('[data-r]').forEach(
    (b) =>
      (b.onclick = () =>
        safely(async () => {
          await api('rate', { id: b.dataset.r, rating: b.dataset.n });
          toast('Thanks for rating');
          myView();
        })),
  );
}
// Announcements page (admin also gets a Post button)
async function news() {
  const an = await api('announcements');
  app.innerHTML = `<div class="hero"><div><h1>Announcements</h1><p>Tournaments, notices and facility updates.</p></div>${currentUser.role === 'admin' ? '<button class="b" id="na">New announcement</button>' : ''}</div><div class="grid">${an.map(announcementCard).join('') || '<p>Nothing posted yet.</p>'}</div>`;
  document.querySelectorAll('[data-del]').forEach(
    (b) =>
      (b.onclick = () =>
        safely(async () => {
          await api('ann_delete', { id: b.dataset.del });
          news();
        })),
  );
  if ($('#na'))
    $('#na').onclick = () => {
      dialogEl.innerHTML = `<h2 style="margin-top:0">New announcement</h2><label>Title</label><input id="t" placeholder="Sukan Antara Fakulti 2027"><label>Category</label><select id="c"><option>Tournament</option><option>Notice</option><option>Maintenance</option></select><label>Event date (optional)</label><input id="d" type="date"><label>Details</label><textarea id="b" rows="3"></textarea><label>Picture (optional)</label><input id="img" type="file" accept="image/*"><div class="acts"><button class="b alt" id="x">Cancel</button><button class="b" id="ok">Publish</button></div>`;
      dialogEl.showModal();
      $('#x').onclick = () => dialogEl.close();
      $('#ok').onclick = () =>
        safely(async () => {
          const file = $('#img').files[0];
          const image = file ? await resizeImage(file) : '';
          await api('ann_save', {
            image: image,
            title: $('#t').value,
            category: $('#c').value,
            event_date: $('#d').value,
            body: $('#b').value,
          });
          dialogEl.close();
          toast('Published');
          news();
        });
    };
}

const barChart = (rows, key, lab) => {
  const m = Math.max(1, ...rows.map((r) => +r[key]));
  return rows
    .map(
      (r) =>
        `<div class="bar"><span>${escapeHtml(r[lab])}</span><i style="width:${(r[key] / m) * 60}%"></i><span>${r[key]}</span></div>`,
    )
    .join('');
};
// ADMIN: dashboard (numbers, charts, pending approvals, upcoming events)
async function adminHome() {
  const [stats, requests, announcements] = await Promise.all([api('stats'), api('requests'), api('announcements')]);
  const t = stats.totals;
  const allPending = requests.filter((r) => r.status === 'pending');
  const pendingRows =
    allPending
      .slice(0, 5)
      .map(
        (r) => `<div class="list-row">
          <div><b>${escapeHtml(r.user)}</b> · ${escapeHtml(r.court)}<br>
          <small class="mut">${formatDate(r.book_date)}, ${shortTime(r.start_time)} to ${shortTime(r.end_time)}</small></div>
          <div><button class="b" data-s="confirmed" data-i="${r.id}">Approve</button>
          <button class="b red" data-s="rejected" data-i="${r.id}">Reject</button></div></div>`,
      )
      .join('') || '<p class="mut">All caught up. No pending requests.</p>';
  const events = announcements.filter((a) => a.category === 'Tournament');

  app.innerHTML = `
    <div class="page-head">
      <div><h1>Admin dashboard</h1>
      <p class="mut">${new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
      <div class="head-actions"><button class="b alt" id="goCourts">Manage courts</button><button class="b" id="goNews">Post announcement</button></div>
    </div>
    <div class="kpis">
      ${kpi('📅', t.total, 'Total bookings')}
      ${kpi('⏳', allPending.length, 'Awaiting approval')}
      ${kpi('🎓', stats.users, 'Students')}
      ${kpi('⭐', t.avg_rating ?? '-', 'Average rating (of 5)')}
      ${kpi('🕒', t.avg_hours ?? '-', 'Avg hours per booking')}
      ${kpi('📈', t.avg_per_day ?? '-', 'Avg bookings per day')}
    </div>
    <div class="two-col">
      <section>
        <h2>Usage</h2>
        <div class="panel-grid">
          <div class="card"><h3>Bookings by court</h3>${barChart(stats.by_court, 'bookings', 'name')}</div>
          <div class="card"><h3>Average rating by court</h3>${barChart(stats.by_court.map((c) => ({ ...c, avg_rating: c.avg_rating || 0 })), 'avg_rating', 'name')}</div>
          <div class="card"><h3>Bookings by sport</h3>${barChart(stats.by_type, 'bookings', 'name')}</div>
          <div class="card"><h3>Bookings by faculty</h3>${barChart(stats.by_faculty.map((f) => ({ ...f, label: shortFaculty(f.label) })), 'bookings', 'label')}</div>
          <div class="card"><h3>Busiest start hours</h3>${barChart(stats.by_hour.map((h) => ({ n: h.n, h: h.h + ':00' })), 'n', 'h')}</div>
        </div>
      </section>
      <section>
        <h2>Needs your approval <span class="count-pill">${allPending.length}</span></h2>
        <div class="card">${pendingRows}</div>
        <h2>Upcoming tournaments</h2>
        <div class="card">${miniAnnouncements(events)}</div>
      </section>
    </div>`;

  countUp();
  $('#goCourts').onclick = () => { currentTab = 'courts'; render(); };
  $('#goNews').onclick = () => { currentTab = 'news'; render(); };
  document.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () =>
    safely(async () => {
      await api('decide', { id: b.dataset.i, status: b.dataset.s });
      toast(b.dataset.s === 'confirmed' ? 'Booking approved' : 'Booking rejected');
      adminHome();
    })));
}


// ADMIN: approve or reject bookings, grouped by sport
async function adminRequests() {
  const requests = await api('requests');
  const sports = ['All', ...new Set(requests.map((r) => r.sport))];
  let selected = 'All';

  function draw() {
    const shown = requests.filter((r) => selected === 'All' || r.sport === selected);
    const groups = {};
    shown.forEach((r) => (groups[r.sport] = groups[r.sport] || []).push(r));

    const pills = sports.map((s) => {
      const pending = requests.filter((r) => r.sport === s && r.status === 'pending').length;
      return `<button class="pill ${s === selected ? 'on' : ''}" data-sport="${s}">${s}${pending ? ' (' + pending + ')' : ''}</button>`;
    }).join('');

    const tables = Object.keys(groups).map((sport) => `
      <h2>${SPORT_ICONS[sport] || '🏟️'} ${escapeHtml(sport)} <span class="count-pill">${groups[sport].length}</span></h2>
      <div class="wrap"><table><tr><th>User</th><th>Court</th><th>Date</th><th>Time</th><th>Status</th><th>Action</th></tr>
      ${groups[sport].map((b) => `<tr><td>${escapeHtml(b.user)}<br><small class="mut">${escapeHtml(shortFaculty(b.faculty))}</small></td><td>${escapeHtml(b.court)}</td><td>${formatDate(b.book_date)}</td><td>${shortTime(b.start_time)} to ${shortTime(b.end_time)}</td><td>${statusBadge(b.status)}</td>
        <td>${b.status === 'pending' ? `<button class="b" data-s="confirmed" data-i="${b.id}">Approve</button> <button class="b red" data-s="rejected" data-i="${b.id}">Reject</button>` : ''}</td></tr>`).join('')}
      </table></div>`).join('');

    app.innerHTML = `<div class="page-head"><div><h1>Booking requests</h1><p class="mut">Grouped by sport. The number in brackets is how many are waiting.</p></div></div>
      <div class="pills" style="margin-bottom:8px">${pills}</div>${tables || '<p class="mut">No requests.</p>'}`;

    document.querySelectorAll('[data-sport]').forEach((b) => (b.onclick = () => { selected = b.dataset.sport; draw(); }));
    document.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () =>
      safely(async () => {
        await api('decide', { id: b.dataset.i, status: b.dataset.s });
        toast('Updated');
        adminRequests();
      })));
  }
  draw();
}


// ADMIN: add, edit and delete courts
async function adminCourts() {
  const cs = await api('courts');
  app.innerHTML = `<div class="hero"><h1>Manage courts</h1><button class="b" id="add">Add court</button></div><div class="wrap"><table><tr><th>Name</th><th>Sport</th><th>Location</th><th>Capacity</th><th>Category</th><th>Status</th><th>Action</th></tr>${cs.map((c) => `<tr><td>${escapeHtml(c.name)}</td><td>${escapeHtml(c.type)}</td><td>${escapeHtml(c.location || '')}</td><td>${c.capacity}</td><td>${escapeHtml(c.category || '')}</td><td>${statusBadge(c.status)}</td><td><button class="b alt" data-e="${c.id}">Edit</button> <button class="b red" data-d="${c.id}">Delete</button></td></tr>`).join('')}</table></div>`;
  const form = (c) => {
    c = c || {
      name: '',
      type: 'Futsal',
      capacity: 10,
      category: COURT_CATEGORIES[0],
      status: 'active',
    };
    dialogEl.innerHTML = `<h2 style="margin-top:0">${c.id ? 'Edit' : 'Add'} court</h2><label>Name</label><input id="n" value="${escapeHtml(c.name)}"><label>Location</label><input id="l" value="${escapeHtml(c.location || '')}"><div class="row"><div><label>Sport</label><input id="t" value="${escapeHtml(c.type)}"></div><div><label>Capacity</label><input id="c" type="number" value="${c.capacity}"></div></div><div class="row"><div><label>Category</label><select id="cat">${COURT_CATEGORIES.map((k) => `<option ${k === c.category ? 'selected' : ''}>${k}</option>`).join('')}</select></div><div><label>Status</label><select id="s"><option value="active" ${c.status === 'active' ? 'selected' : ''}>active</option><option value="maintenance" ${c.status === 'maintenance' ? 'selected' : ''}>maintenance</option></select></div></div><div class="acts"><button class="b alt" id="x">Cancel</button><button class="b" id="ok">Save changes</button></div>`;
    dialogEl.showModal();
    $('#x').onclick = () => dialogEl.close();
    $('#ok').onclick = () =>
      safely(async () => {
        await api('court_save', {
          id: c.id,
          name: $('#n').value,
          type: $('#t').value,
          capacity: $('#c').value,
        location: $('#l').value,
          category: $('#cat').value,
          status: $('#s').value,
        });
        dialogEl.close();
        adminCourts();
      });
  };
  $('#add').onclick = () => form();
  document
    .querySelectorAll('[data-e]')
    .forEach(
      (b) => (b.onclick = () => form(cs.find((c) => c.id == b.dataset.e))),
    );
  document.querySelectorAll('[data-d]').forEach(
    (b) =>
      (b.onclick = () =>
        confirm('Delete this court?') &&
        safely(async () => {
          await api('court_delete', { id: b.dataset.d });
          adminCourts();
        })),
  );
}
// ADMIN: list of registered users
async function adminUsers() {
  const u = await api('users');
  app.innerHTML = `<h2 style="margin-top:0">Users</h2><div class="wrap"><table><tr><th>Name</th><th>Email</th><th>Faculty</th><th>Role</th><th>Bookings</th></tr>${u.map((x) => `<tr><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.email)}</td><td>${escapeHtml(shortFaculty(x.faculty))}</td><td>${statusBadge(x.role === 'admin' ? 'tournament' : 'active').replace(/>.*</, '>' + x.role + '<')}</td><td>${x.bookings}</td></tr>`).join('')}</table></div>`;
}
// ---------- Shared helpers for both dashboards ----------

// One number card with an icon
function kpi(icon, value, label) {
  return `<div class="kpi"><span class="kpi-icon">${icon}</span>
    <div><b data-count="${value}">0</b><small class="mut">${label}</small></div></div>`;
}

// Short list of announcements (used inside dashboard cards)
function miniAnnouncements(list) {
  return (
    list
      .slice(0, 3)
      .map(
        (a) => `<div class="list-row"><div>
          <span class="tag ${a.category.toLowerCase()}">${escapeHtml(a.category)}</span>
          <b>${escapeHtml(a.title)}</b><br>
          <small class="mut">${a.event_date ? formatDate(a.event_date) : 'Notice'}</small></div></div>`,
      )
      .join('') || '<p class="mut">Nothing posted yet.</p>'
  );
}

// Make the number cards count up from 0
function countUp() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = parseFloat(el.dataset.count);
    if (isNaN(target) || reduceMotion) {
      el.textContent = el.dataset.count;
      return;
    }
    const decimals = (el.dataset.count.split('.')[1] || '').length;
    const startTime = performance.now();
    function step(now) {
      const progress = Math.min((now - startTime) / 700, 1);
      el.textContent = (target * progress).toFixed(decimals);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
}

// Ripple effect when any button is clicked
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.b, .pill, .choice, nav button');
  if (!btn || btn.disabled) return;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const ripple = document.createElement('span');
  ripple.className = 'ripple';
  ripple.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - rect.left - size / 2}px;top:${e.clientY - rect.top - size / 2}px`;
  btn.appendChild(ripple);
  setTimeout(() => ripple.remove(), 600);
});

// STUDENT: personal dashboard (numbers, upcoming games, announcements)
async function userDashboard() {
  const [myBookings, announcements] = await Promise.all([api('my'), api('announcements')]);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = myBookings
    .filter((b) => ['pending', 'confirmed'].includes(b.status) && b.book_date >= today)
    .sort((a, b) => (a.book_date + a.start_time).localeCompare(b.book_date + b.start_time));
  const played = myBookings.filter((b) => b.status === 'confirmed' && b.book_date < today);
  const hoursPlayed = played.reduce((sum, b) => sum + (parseInt(b.end_time) - parseInt(b.start_time)), 0);
  const rated = myBookings.filter((b) => b.rating);
  const avgRating = rated.length ? (rated.reduce((sum, b) => sum + b.rating, 0) / rated.length).toFixed(1) : '-';

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const nextText = upcoming[0]
    ? `Next game: ${upcoming[0].court}, ${formatDate(upcoming[0].book_date)} at ${shortTime(upcoming[0].start_time)}`
    : 'No upcoming games. Book a court to get started.';

  const upcomingRows =
    upcoming
      .map((b) => {
        const day = new Date(b.book_date + 'T00:00');
        return `<div class="list-row">
          <div style="display:flex;gap:12px;align-items:center">
            <div class="date-chip">${day.getDate()}<br><small>${day.toLocaleDateString('en-MY', { month: 'short' })}</small></div>
            <div><b>${escapeHtml(b.court)}</b><br><small class="mut">${shortTime(b.start_time)} to ${shortTime(b.end_time)}</small></div>
          </div>
          <div>${statusBadge(b.status)} <button class="b red" data-cancel="${b.id}">Cancel</button></div></div>`;
      })
      .join('') || '<p class="mut">No upcoming bookings yet.</p>';

  app.innerHTML = `
    <div class="page-head">
      <div><h1>${greeting}, ${escapeHtml(currentUser.name)}</h1><p class="mut">${nextText}</p></div>
      <button class="b" id="goBook">Book a court</button>
    </div>
    <div class="kpis">
      ${kpi('📅', myBookings.length, 'Total bookings')}
      ${kpi('⏭️', upcoming.length, 'Upcoming games')}
      ${kpi('🏃', hoursPlayed, 'Hours played')}
      ${kpi('⭐', avgRating, 'Average rating you gave')}
    </div>
    <div class="two-col">
      <section><h2>Upcoming bookings</h2><div class="card">${upcomingRows}</div></section>
      <section><h2>Announcements</h2><div class="card">${miniAnnouncements(announcements)}</div></section>
    </div>`;

  countUp();
  $('#goBook').onclick = () => { currentTab = 'book'; render(); };
  document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = () =>
    safely(async () => {
      await api('cancel', { id: b.dataset.cancel });
      toast('Booking cancelled');
      userDashboard();
    })));
}

// ---------- Constants and helpers added for equipment, faculty and pictures ----------
const FACULTIES = [
  'Staff',
  'FTKE - Faculty of Electrical Technology and Engineering',
  'FTKEK - Faculty of Electronics and Computer Technology and Engineering',
  'FTKM - Faculty of Mechanical Technology and Engineering',
  'FTKIP - Faculty of Industrial and Manufacturing Technology and Engineering',
  'FTMK - Faculty of Information and Communications Technology',
  'FAIX - Faculty of Artificial Intelligence and Cyber Security',
  'FPTT - Faculty of Technology Management and Technopreneurship',
  'School of Technical Foundation and Diploma Studies',
  'School of International Studies and Global Languages',
  'School of Graduate Studies (SGS)',
];
const COURT_CATEGORIES = ['Team & Field Sports', 'Racquet, Target & Precision Sports', 'Martial Arts & Water Sports'];
const EQUIPMENT_CATEGORIES = ['Team & Field Sports', 'Racquet, Target & Precision Sports', 'Martial Arts & Fitness'];

// "FTMK - Faculty of ..." becomes "FTMK"
function shortFaculty(name) {
  if (!name) return 'Not set';
  return name.includes(' - ') ? name.split(' - ')[0] : name.replace(/^School of /, '').slice(0, 20);
}

// Shrink the chosen picture so it stays small in the database
function resizeImage(file, maxWidth = 900) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Could not read that picture'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// STUDENT: borrow sports equipment
async function equipmentView() {
  const [items, loans] = await Promise.all([api('equipment'), api('my_loans')]);
  const categories = ['All', ...new Set(items.map((i) => i.category))];
  let selected = 'All';

  function draw() {
    const shown = items.filter((i) => selected === 'All' || i.category === selected);
    app.innerHTML = `
      <div class="page-head"><div><h1>Borrow equipment</h1><p class="mut">Free for UTeM students and staff. Please return it on time.</p></div></div>
      <div class="pills" style="margin-bottom:16px">${categories.map((c) => `<button class="pill ${c === selected ? 'on' : ''}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}</div>
      <div class="grid">${shown.map((i) => `<div class="card facility">
        <div class="facility-top equip">${SPORT_ICONS[i.sport] || '🎽'}</div>
        <div class="facility-body"><h3>${escapeHtml(i.name)}</h3><div class="meta">${escapeHtml(i.sport)}</div>
        <div class="facility-foot"><span class="stock ${i.available < 3 ? 'low' : ''}">${i.available} of ${i.total_qty} available</span>
        <button class="b" data-item="${i.id}" ${i.available > 0 ? '' : 'disabled'}>Borrow</button></div></div></div>`).join('')}</div>
      <h2>My equipment loans</h2>
      <div class="wrap"><table><tr><th>Item</th><th>Qty</th><th>Borrow date</th><th>Return by</th><th>Status</th><th></th></tr>
      ${loans.map((l) => `<tr><td>${escapeHtml(l.item)}</td><td>${l.qty}</td><td>${formatDate(l.borrow_date)}</td><td>${formatDate(l.return_date)}</td><td>${statusBadge(l.status)}</td>
        <td>${l.status === 'pending' ? `<button class="b red" data-cancel="${l.id}">Cancel</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">No loans yet.</td></tr>'}</table></div>`;

    document.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { selected = b.dataset.cat; draw(); }));
    document.querySelectorAll('[data-item]').forEach((b) => (b.onclick = () => borrowDialog(items.find((i) => i.id == b.dataset.item))));
    document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = () =>
      safely(async () => {
        await api('cancel_loan', { id: b.dataset.cancel });
        toast('Loan cancelled');
        equipmentView();
      })));
  }
  draw();
}

// STUDENT: popup to choose quantity and dates
function borrowDialog(item) {
  const today = new Date().toISOString().slice(0, 10);
  dialogEl.innerHTML = `<h2 style="margin-top:0">Borrow ${escapeHtml(item.name)}</h2><span class="mut">${item.available} available</span>
    <label class="field-label">Quantity</label><input id="qty" type="number" min="1" max="${item.available}" value="1">
    <div class="row"><div><label class="field-label">Borrow date</label><input id="from" type="date" min="${today}" value="${today}"></div>
    <div><label class="field-label">Return date</label><input id="to" type="date" min="${today}" value="${today}"></div></div>
    <p class="err" id="er"></p><div class="acts"><button class="b alt" id="x">Cancel</button><button class="b" id="ok">Send request</button></div>`;
  dialogEl.showModal();
  $('#x').onclick = () => dialogEl.close();
  $('#ok').onclick = async () => {
    try {
      await api('borrow', { equipment_id: item.id, qty: $('#qty').value, borrow_date: $('#from').value, return_date: $('#to').value });
      dialogEl.close();
      toast('Request sent. Collect it from the sports centre once approved.');
      equipmentView();
    } catch (e) {
      $('#er').textContent = e.message;
    }
  };
}

// ADMIN: loan requests and equipment stock
async function adminEquipment() {
  const [loans, items] = await Promise.all([api('loans'), api('equipment')]);
  app.innerHTML = `
    <div class="page-head"><h1>Equipment</h1><button class="b" id="addItem">Add item</button></div>
    <h2 style="margin-top:0">Loan requests</h2>
    <div class="wrap"><table><tr><th>User</th><th>Item</th><th>Qty</th><th>Borrow date</th><th>Return by</th><th>Status</th><th>Action</th></tr>
    ${loans.map((l) => `<tr><td>${escapeHtml(l.user)}<br><small class="mut">${escapeHtml(shortFaculty(l.faculty))}</small></td><td>${escapeHtml(l.item)}</td><td>${l.qty}</td><td>${formatDate(l.borrow_date)}</td><td>${formatDate(l.return_date)}</td><td>${statusBadge(l.status)}</td>
      <td>${l.status === 'pending' ? `<button class="b" data-l="${l.id}" data-st="approved">Approve</button> <button class="b red" data-l="${l.id}" data-st="rejected">Reject</button>` : l.status === 'approved' ? `<button class="b alt" data-l="${l.id}" data-st="returned">Mark returned</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7">No loan requests.</td></tr>'}</table></div>
    <h2>Stock</h2>
    <div class="wrap"><table><tr><th>Item</th><th>Sport</th><th>Category</th><th>Total</th><th>Available</th><th>Action</th></tr>
    ${items.map((i) => `<tr><td>${escapeHtml(i.name)}</td><td>${escapeHtml(i.sport)}</td><td>${escapeHtml(i.category)}</td><td>${i.total_qty}</td><td>${i.available}</td>
      <td><button class="b alt" data-edit="${i.id}">Edit</button> <button class="b red" data-del="${i.id}">Delete</button></td></tr>`).join('')}</table></div>`;

  document.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () =>
    safely(async () => {
      await api('loan_decide', { id: b.dataset.l, status: b.dataset.st });
      toast('Updated');
      adminEquipment();
    })));

  const form = (i) => {
    i = i || { name: '', sport: '', category: EQUIPMENT_CATEGORIES[0], total_qty: 5 };
    dialogEl.innerHTML = `<h2 style="margin-top:0">${i.id ? 'Edit' : 'Add'} equipment</h2>
      <label>Name</label><input id="n" value="${escapeHtml(i.name)}">
      <div class="row"><div><label>Sport</label><input id="s" value="${escapeHtml(i.sport)}"></div><div><label>Total stock</label><input id="q" type="number" min="0" value="${i.total_qty}"></div></div>
      <label>Category</label><select id="c">${EQUIPMENT_CATEGORIES.map((c) => `<option ${c === i.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
      <div class="acts"><button class="b alt" id="x">Cancel</button><button class="b" id="ok">Save</button></div>`;
    dialogEl.showModal();
    $('#x').onclick = () => dialogEl.close();
    $('#ok').onclick = () => safely(async () => {
      await api('equipment_save', { id: i.id, name: $('#n').value, sport: $('#s').value, category: $('#c').value, total_qty: $('#q').value });
      dialogEl.close();
      adminEquipment();
    });
  };
  $('#addItem').onclick = () => form();
  document.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => form(items.find((i) => i.id == b.dataset.edit))));
  document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () =>
    confirm('Delete this item?') && safely(async () => {
      await api('equipment_delete', { id: b.dataset.del });
      adminEquipment();
    })));
}

// Click an announcement picture to see it full size (click anywhere or press Esc to close)
document.addEventListener('click', (e) => {
  if (!e.target.classList.contains('ann-img')) return;
  const overlay = document.createElement('div');
  overlay.className = 'lightbox';
  overlay.innerHTML = `<img src="${e.target.src}" alt="Announcement picture"><span>Click anywhere to close</span>`;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (k) => { if (k.key === 'Escape') close(); };
  overlay.onclick = close;
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
});

init();