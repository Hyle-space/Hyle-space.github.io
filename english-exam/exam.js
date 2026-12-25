const linkToken = location.hash.slice(1);
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const endpoint = local ? 'http://127.0.0.1:8787/english-exam' : 'https://api.hyle.space/english-exam';
const menu = document.querySelector('#menu');
const booking = document.querySelector('#booking');
const schedule = document.querySelector('#schedule');
const form = document.querySelector('#exam-form');
const time = form.elements.namedItem('time');
const submit = form.querySelector('button[type="submit"]');
const table = document.querySelector('#schedule-table');
const bookingStatus = document.querySelector('#booking-status');
const scheduleStatus = document.querySelector('#schedule-status');
const retryBooking = document.querySelector('#retry-booking');
const bookingBack = booking.querySelector('[data-view="menu"]');
let currentView = 'menu';
let viewVersion = 0;

async function request(registration) {
  const headers = { Authorization: 'Bearer ' + linkToken };
  const options = { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) };
  if (registration) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify(registration);
  }
  try {
    const response = await fetch(endpoint, options);
    return await response.json();
  } catch {
    return { error: 'Не удалось связаться с сервером. Попробуйте ещё раз.' };
  }
}

function setStatus(element, message = '', error = false) {
  element.textContent = message;
  element.toggleAttribute('data-error', error);
}

function showView(view) {
  currentView = view;
  viewVersion++;
  menu.hidden = view !== 'menu';
  booking.hidden = view !== 'booking';
  schedule.hidden = view !== 'schedule';
  if (view === 'menu') menu.querySelector('button').focus();
  if (view === 'booking') booking.querySelector('h2').focus();
  if (view === 'schedule') schedule.querySelector('h2').focus();
}

function renderTimes(data) {
  const selected = time.value;
  time.replaceChildren(new Option('Выберите время', ''));
  let free = false;
  for (const slot of data.slots) {
    const available = Math.max(0, data.capacity - slot.people.length);
    const option = new Option(slot.time + (available ? ' — свободно: ' + available : ' — мест нет'), slot.time);
    option.disabled = !available;
    time.add(option);
    if (available && slot.time === selected) time.value = selected;
    free ||= available > 0;
  }
  time.disabled = !free;
  submit.disabled = !free;
  return free;
}

function renderSchedule(data) {
  for (const body of Array.from(table.tBodies)) body.remove();
  for (const slot of data.slots) {
    const body = table.createTBody();
    const first = body.insertRow();
    const heading = document.createElement('th');
    heading.scope = 'rowgroup';
    heading.rowSpan = Math.max(slot.people.length, 1);
    heading.textContent = slot.time;
    first.append(heading);
    if (!slot.people.length) {
      const empty = first.insertCell();
      empty.colSpan = 2;
      empty.className = 'empty';
      empty.textContent = 'Пока никто не записался';
    }
    for (const [index, person] of slot.people.entries()) {
      const row = index === 0 ? first : body.insertRow();
      row.insertCell().textContent = person.group;
      row.insertCell().textContent = person.name;
    }
  }
  table.hidden = false;
}

async function loadView(view) {
  showView(view);
  if (view === 'menu') return;
  const version = viewVersion;
  const status = view === 'booking' ? bookingStatus : scheduleStatus;
  setStatus(status, 'Загружаем расписание…');
  if (view === 'booking') {
    time.disabled = true;
    submit.disabled = true;
    retryBooking.hidden = true;
  } else {
    table.hidden = true;
  }
  const data = await request();
  if (version !== viewVersion) return;
  if (data.error) {
    setStatus(status, data.error, true);
    if (view === 'booking') retryBooking.hidden = false;
  } else if (view === 'booking') {
    setStatus(status, renderTimes(data) ? '' : 'Свободных мест больше нет.');
  } else {
    renderSchedule(data);
    setStatus(status);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (currentView !== 'booking' || submit.disabled) return;
  const registration = Object.fromEntries(new FormData(form));
  time.disabled = true;
  submit.disabled = true;
  bookingBack.disabled = true;
  retryBooking.hidden = true;
  setStatus(bookingStatus, 'Сохраняем запись…');
  const data = await request(registration);
  bookingBack.disabled = false;
  if (data.bookedTime) {
    form.reset();
    showView('schedule');
    renderSchedule(data);
    setStatus(scheduleStatus, 'Вы записаны на ' + data.bookedTime + '.');
  } else {
    if (data.slots) {
      renderTimes(data);
      retryBooking.hidden = false;
    } else {
      time.disabled = false;
      submit.disabled = false;
    }
    setStatus(bookingStatus, data.error, true);
  }
});

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => loadView(button.dataset.view));
}
retryBooking.addEventListener('click', () => loadView('booking'));
document.querySelector('#refresh-schedule').addEventListener('click', () => loadView('schedule'));

if (!/^[A-Za-z0-9_-]{43}$/.test(linkToken)) {
  menu.hidden = true;
  document.querySelector('#missing-link').hidden = false;
} else if (new URLSearchParams(location.search).get('view') === 'schedule') {
  loadView('schedule');
}
