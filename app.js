const FIREBASE = 'https://www.gstatic.com/firebasejs/13.5.0/';
const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

// [key, label, type] in spreadsheet order
const FIELDS = [
  ['q', 'Q-number', 'text'],
  ['min', 'Min Number', 'text'],
  ['name', 'Project name', 'text'],
  ['count', 'Number of samples', 'number'],
  ['person', 'Person responsible', 'person'],
  ['received', 'Sample received', 'date'],
  ['potted', 'Potted', 'date'],
  ['backfilled', 'Back-filled', 'date'],
  ['polished', 'Polished', 'date'],
  ['checked', 'Checked Coated', 'date'],
  ['given', 'Given to QS Team', 'date'],
  ['comments', 'Comments', 'area'],
];
const STAGES = FIELDS.filter(f => f[2] === 'date');
const $ = id => document.getElementById(id);

let rows = [], team = [], editing = null, store;

const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
// Calendar days from "received" to "given to QS" (or to today while open)
const days = r => r.received
  ? Math.round((Date.parse(r.given || today()) - Date.parse(r.received)) / 86400000)
  : null;
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const banner = text => { $('banner').textContent = text; $('banner').hidden = !text; };

// ---------- storage ----------
function localStore() {
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const save = () => {
    try {
      localStorage.setItem('rows', JSON.stringify(rows));
      localStorage.setItem('team', JSON.stringify(team));
    } catch { banner('This phone could not save the data.'); }
    render();
  };
  return {
    start() {
      rows = read('rows'); team = read('team');
      banner('Not connected yet: entries are saved on this phone only. See SETUP.md.');
      $('app').hidden = false; render();
    },
    add(data) { rows.push({ id: Date.now().toString(36), ...data }); save(); },
    update(id, data) { Object.assign(rows.find(r => r.id === id), data); save(); },
    remove(id) { rows = rows.filter(r => r.id !== id); save(); },
    setTeam(names) { team = names; save(); },
  };
}

async function cloudStore(config) {
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore']
    .map(m => import(`${FIREBASE}firebase-${m}.js`)));
  const app = A.initializeApp(config);
  const auth = U.getAuth(app);
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
  });
  const samples = F.collection(db, 'samples');
  const teamDoc = F.doc(db, 'meta', 'team');
  const failed = e => banner('Could not sync: ' + (e.code || e.message));
  let stops = [];

  $('login').onsubmit = e => {
    e.preventDefault();
    $('loginError').textContent = '';
    U.signInWithEmailAndPassword(auth, $('email').value.trim(), $('password').value)
      .catch(err => { $('loginError').textContent = 'Sign-in failed (' + err.code + ')'; });
  };
  $('outBtn').onclick = () => U.signOut(auth);

  return {
    start() {
      U.onAuthStateChanged(auth, user => {
        stops.forEach(s => s()); stops = [];
        $('login').hidden = !!user;
        $('app').hidden = $('outBtn').hidden = !user;
        $('exportBtn').hidden = $('teamBtn').hidden = !user;
        if (!user) { rows = []; team = []; return; }
        stops = [
          F.onSnapshot(samples, { includeMetadataChanges: true }, snap => {
            rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            banner(snap.metadata.hasPendingWrites ? 'Waiting to sync your changes…' : '');
            render();
          }, failed),
          F.onSnapshot(teamDoc, d => { team = d.data()?.names || []; render(); }, failed),
        ];
      });
    },
    // Not awaited: Firestore queues writes while offline
    add(data) { F.addDoc(samples, data).catch(failed); },
    update(id, data) { F.updateDoc(F.doc(db, 'samples', id), data).catch(failed); },
    remove(id) { F.deleteDoc(F.doc(db, 'samples', id)).catch(failed); },
    setTeam(names) { F.setDoc(teamDoc, { names }).catch(failed); },
  };
}

// ---------- screen ----------
const people = () => [...new Set([...team, ...rows.map(r => r.person)].filter(Boolean))];

function render() {
  const who = $('who').value;
  $('who').replaceChildren(new Option('Everyone', ''), ...people().map(p => new Option(p, p)));
  $('who').value = people().includes(who) ? who : '';

  const term = $('search').value.trim().toLowerCase();
  const status = $('status').value;
  const shown = rows.filter(r =>
    (status === 'all' || (status === 'done') === !!r.given) &&
    (!$('who').value || r.person === $('who').value) &&
    `${r.q} ${r.min} ${r.name}`.toLowerCase().includes(term))
    .sort((a, b) => (a.received || '9').localeCompare(b.received || '9'));

  $('count').textContent = shown.length
    ? `${shown.length} project(s), ${shown.reduce((n, r) => n + (Number(r.count) || 0), 0)} sample(s)`
    : 'Nothing to show.';

  $('list').replaceChildren(...shown.map(r => {
    const last = [...STAGES].reverse().find(([k]) => r[k]);
    const d = days(r);
    const button = el('button', { type: 'button', onclick: () => openEditor(r) },
      el('div', { className: 'top' },
        el('span', { textContent: [r.q, r.name].filter(Boolean).join(' · ') || '(no name)' }),
        el('span', { className: 'pill', textContent: last ? last[1] : 'Not received' })),
      el('div', { className: 'muted', textContent: [
        r.min && 'Min ' + r.min, r.count && r.count + ' samples', r.person || 'Unassigned',
        d !== null && d + (d === 1 ? ' day' : ' days'),
      ].filter(Boolean).join(' · ') }),
      el('div', { className: 'bar' }, ...STAGES.map(([k]) => el('i', { className: r[k] ? 'on' : '' }))));
    return el('li', {}, button);
  }));
}

function showDays() {
  const d = days({ received: $('f_received').value, given: $('f_given').value });
  $('days').textContent = d === null ? '' :
    d < 0 ? 'Check the dates: QS date is before the received date.' :
    $('f_given').value ? `Days to complete samples: ${d}` : `Days so far: ${d}`;
}

function openEditor(row) {
  editing = row || null;
  $('formTitle').textContent = row ? 'Edit project' : 'New project';
  $('delBtn').hidden = !row;
  $('fields').replaceChildren(...FIELDS.map(([key, label, type]) => {
    let input;
    if (type === 'area') input = el('textarea', { rows: 3 });
    else if (type === 'person') {
      input = el('select');
      input.append(new Option('Unassigned', ''), ...people().map(p => new Option(p, p)));
    } else input = el('input', { type, ...(type === 'number' && { min: 0, inputMode: 'numeric' }) });
    input.id = 'f_' + key;
    input.value = row?.[key] ?? '';
    const wrap = el('label', {}, label, input);
    if (type !== 'date') return wrap;
    input.oninput = showDays;
    return el('div', { className: 'date' }, wrap,
      el('button', { type: 'button', textContent: 'Today', onclick: () => { input.value = today(); showDays(); } }));
  }));
  showDays();
  $('editor').showModal();
}

$('form').onsubmit = e => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map(([k]) => [k, $('f_' + k).value.trim()]));
  if (!data.q && !data.name) return alert('Enter a Q-number or project name.');
  if (editing) {
    // Send only what changed, so a colleague's edit to another field survives
    const changed = Object.fromEntries(Object.entries(data).filter(([k, v]) => v !== (editing[k] ?? '')));
    if (Object.keys(changed).length) store.update(editing.id, changed);
  } else store.add(data);
  $('editor').close();
};
$('delBtn').onclick = () => {
  if (confirm('Delete this project for everyone?')) { store.remove(editing.id); $('editor').close(); }
};
$('cancelBtn').onclick = () => $('editor').close();
$('addBtn').onclick = () => openEditor();
$('search').oninput = $('status').onchange = $('who').onchange = render;

$('teamBtn').onclick = () => { $('teamNames').value = team.join('\n'); $('teamDlg').showModal(); };
$('teamCancel').onclick = () => $('teamDlg').close();
$('teamForm').onsubmit = e => {
  e.preventDefault();
  store.setTeam($('teamNames').value.split('\n').map(s => s.trim()).filter(Boolean));
  $('teamDlg').close();
};

// ---------- Excel export ----------
const loadScript = src => new Promise((ok, fail) =>
  document.head.append(el('script', { src, onload: ok, onerror: () => { fail(new Error('offline')); } })));

$('exportBtn').onclick = async () => {
  try { if (!window.XLSX) await loadScript(XLSX_URL); }
  catch { return alert('Connect to the internet to export.'); }
  const cols = FIELDS.map(f => f[1]);
  cols.splice(cols.indexOf('Comments'), 0, 'Days to complete samples');
  const data = rows.map(r => {
    const o = Object.fromEntries(FIELDS.map(([k, label, type]) =>
      [label, type === 'number' && r[k] ? Number(r[k]) : r[k] || '']));
    o['Days to complete samples'] = r.given ? days(r) ?? '' : '';
    return o;
  });
  const sheet = XLSX.utils.json_to_sheet(data, { header: cols });
  sheet['!cols'] = cols.map(c => ({ wch: c === 'Comments' ? 40 : 18 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Samples');
  XLSX.writeFile(book, `samples-${today()}.xlsx`);
};

// ---------- start ----------
try {
  store = window.FIREBASE_CONFIG?.apiKey ? await cloudStore(window.FIREBASE_CONFIG) : localStore();
  store.start();
} catch (e) {
  banner('Could not start. Check your internet connection and config.js, then reload.');
  console.error(e);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
