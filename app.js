'use strict';
const KEY = 'ders-cedveli-data';
const DAYS = ['', 'Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə', 'Şənbə', 'Bazar'];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const WEEK = {ust: 'Üst həftə', alt: 'Alt həftə', both: 'Hər həftə'};
const NSLOTS = 8, DAYMS = 864e5;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Vaxt: Asia/Baku həmişə UTC+4 (yay vaxtı yoxdur) ---------- */
const nowMs = () => Date.now() + 4 * 36e5; // "Bakı divar saatı" UTC sahələrində
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const today = () => iso(nowMs());
const at = (d, t = '00:00') => Date.parse(`${d}T${t}:00Z`);
const addDays = (d, n) => iso(at(d) + n * DAYMS);
const dow = d => new Date(at(d)).getUTCDay() || 7;
const monday = d => addDays(d, 1 - dow(d));
const nice = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(at(d)) && iso(at(d)) === d;
const isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// "9:00", "900", "0900", "9.00", "9" -> "09:00"; səhvdirsə null
function parseTime(s) {
  s = String(s).trim();
  const m = s.match(/^(\d{1,2})(?:[:.\s]?(\d\d))?$/);
  if (!m) return null;
  const t = m[1].padStart(2, '0') + ':' + (m[2] || '00');
  return isTime(t) ? t : null;
}

/* ---------- Məlumat ---------- */
// Şəxsi cədvəl kodda saxlanmır: fayldan yüklənir və ya əl ilə yazılır
const seed = () => clean({app: 'ders-cedveli', classes: [], marks: []});
// İstənilən mənbədən (yaddaş, ehtiyat fayl) gələn məlumatı yoxlayır
function clean(o) {
  if (!o || o.app !== 'ders-cedveli' || !Array.isArray(o.classes) || !Array.isArray(o.marks)) throw Error('format');
  const str = v => typeof v === 'string' ? v.slice(0, 120) : '';
  const range = x => x && isTime(x.start) && isTime(x.end) && x.start < x.end ? {start: x.start, end: x.end} : {start: '', end: ''};
  const ids = new Set(), keys = new Set();
  const classes = o.classes.map(c => {
    const slot = Number.isInteger(c.slot) && c.slot >= 1 && c.slot <= NSLOTS ? c.slot : 0;
    if (!str(c.id) || ids.has(c.id) || !str(c.subject).trim() || !(Number.isInteger(c.day) && c.day >= 1 && c.day <= 6) || !Object.hasOwn(WEEK, c.week)) throw Error('class');
    ids.add(c.id);
    return {id: str(c.id), subject: str(c.subject).trim(), day: c.day, week: c.week, slot, ...(slot ? {start: '', end: ''} : range(c)), room: str(c.room), teacher: str(c.teacher)};
  });
  const marks = o.marks.map(m => {
    const k = m.date + '|' + m.classId;
    if (!isDate(m.date) || !str(m.classId) || !str(m.subject) || !['a', 'm'].includes(m.status) || keys.has(k)) throw Error('mark');
    keys.add(k);
    return {date: m.date, classId: str(m.classId), subject: str(m.subject), status: m.status, ...range(m)};
  });
  const an = o.anchor;
  return {
    app: 'ders-cedveli', version: 1, classes, marks,
    slots: Array.from({length: NSLOTS}, (_, i) => range(o.slots?.[i])),
    anchor: an && isDate(an.monday) && dow(an.monday) === 1 && ['ust', 'alt'].includes(an.type) ? {monday: an.monday, type: an.type} : null,
    semStart: isDate(o.semStart) ? o.semStart : '', semEnd: isDate(o.semEnd) ? o.semEnd : ''
  };
}
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); return raw ? clean(JSON.parse(raw)) : seed(); }
  catch (e) {
    if (raw) try { localStorage.setItem(KEY + '-xarab', raw); } catch (_) {}
    return seed();
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { toast('Yadda saxlanmadı! Telefonun yaddaşını yoxla.'); return false; }
}
let S = load();

/* ---------- Cədvəl məntiqi ---------- */
const other = t => t === 'ust' ? 'alt' : 'ust';
function weekType(d) {
  if (!S.anchor) return null;
  const n = Math.round((at(monday(d)) - at(S.anchor.monday)) / (7 * DAYMS));
  return n % 2 === 0 ? S.anchor.type : other(S.anchor.type);
}
const timeOf = c => c.slot ? S.slots[c.slot - 1] : c;
const inSemester = d => !(S.semStart && d < S.semStart) && !(S.semEnd && d > S.semEnd);
function classesOn(d) {
  if (!inSemester(d)) return [];
  const w = weekType(d), n = dow(d);
  const k = c => timeOf(c).start || `9${c.slot}`;
  return S.classes.filter(c => c.day === n && (c.week === 'both' || c.week === w)).sort((a, b) => k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0);
}
function currentClass() {
  const d = today(), n = nowMs();
  return classesOn(d).find(c => { const t = timeOf(c); return t.start && at(d, t.start) <= n && n < at(d, t.end); });
}
function nextClass() {
  const n = nowMs(), t0 = today(), from = S.semStart > t0 ? S.semStart : t0;
  for (let i = 0; i < 15; i++) {
    const d = addDays(from, i);
    for (const c of classesOn(d)) { const t = timeOf(c); if (t.start && at(d, t.start) > n) return {c, d, ms: at(d, t.start)}; }
  }
  return null;
}
function left(ms) {
  const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  if (d) return `${d} gün ${h} saat`;
  if (h) return `${h} saat ${m} dəq`;
  return `${m} dəq ${String(s % 60).padStart(2, '0')} san`;
}
const findMark = (d, id) => S.marks.find(m => m.date === d && m.classId === id);

/* ---------- Görünüş ---------- */
let tab = 'today', weekOff = 0, filter = '';
function toast(t) {
  const e = $('#toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3500);
}
const btn = (cls, act, text, attrs = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs}>${text}</button>`;
const pressed = b => `aria-pressed="${!!b}"`;

// Hər fənnin sabit rəngi və element simvolu
function color(subject) {
  const i = [...new Set([...S.classes, ...S.marks].map(c => c.subject))].indexOf(subject);
  return 'c' + (i < 0 ? 0 : i % 8);
}
function symbol(subject) {
  const w = subject.split(/\s+/);
  return w[1] ? w[0][0].toLocaleUpperCase('az') + w[1][0].toLocaleLowerCase('az') : w[0][0].toLocaleUpperCase('az') + (w[0][1] || '');
}
const tile = (s, n) => `<div class="tile${n === undefined ? ' s' : ''}" aria-hidden="true">${n === undefined ? '' : `<small>${n || '•'}</small>`}<b>${esc(symbol(s))}</b></div>`;
// Səma: 06–20 günəş, 20–06 ay; nöqtələr bu günün dərsləridir
function sky() {
  const d = today(), h = (nowMs() - at(d)) / 36e5, sun = h >= 6 && h < 20;
  const pos = f => { const a = Math.PI * (1 - f); return [160 + 140 * Math.cos(a), 74 - 60 * Math.sin(a)]; };
  const [x, y] = pos(sun ? (h - 6) / 14 : ((h + 4) % 24) / 10);
  const dots = !S.anchor ? '' : classesOn(d).map(c => {
    const t = timeOf(c).start; if (!t) return '';
    const f = (+t.slice(0, 2) + t.slice(3) / 60 - 6) / 14; if (f < 0 || f > 1) return '';
    const [a, b] = pos(f); return `<circle cx="${a}" cy="${b}" r="5" fill="#fff"/>`;
  }).join('');
  const body = sun ? `<circle cx="${x}" cy="${y}" r="19" fill="#ffd45e40"/><circle cx="${x}" cy="${y}" r="12" fill="#ffd45e"/>`
    : `<path transform="translate(${x} ${y})" d="M4-12A12 12 0 1 0 12 5 10 10 0 0 1 4-12Z" fill="#f3ecc8"/>`;
  return `<svg class="sky" viewBox="0 0 320 84" aria-hidden="true"><path d="M20 74A140 60 0 0 1 300 74" fill="none" stroke="#ffffff70" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>${dots}${body}</svg>`;
}
const skyName = () => { const h = new Date(nowMs()).getUTCHours(); return h < 6 || h >= 20 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'noon' : 'dusk'; };

function classCard(c, d, edit) {
  const t = timeOf(c), m = findMark(d, c.id), can = d <= today(), a = `data-id="${esc(c.id)}" data-d="${d}"`;
  const info = [c.room && 'Otaq: ' + c.room, c.teacher && 'Müəllim: ' + c.teacher].filter(Boolean).map(esc).join('<br>');
  const isNow = d === today() && currentClass() === c;
  return `<div class="card ${color(c.subject)}${isNow ? ' now' : ''}"><div class="head">${tile(c.subject, c.slot)}<div class="txt">
    <div class="time">${t.start ? `${t.start}–${t.end}` : c.slot ? `${ord(c.slot)} dərs` : 'Saat yazılmayıb'}${isNow ? ' · indi gedir' : ''}</div>
    <div class="subj">${esc(c.subject)}</div>
    <div class="mute">${info || 'Otaq və müəllim yazılmayıb'}</div></div>
    ${edit ? btn('', 'edit', 'Dəyiş', a) : ''}</div>
    ${can ? `<div class="pair">${btn('ok', 'mark', 'İştirak etdim', `${a} data-s="a" ${pressed(m?.status === 'a')}`)}${btn('no', 'mark', 'Buraxdım', `${a} data-s="m" ${pressed(m?.status === 'm')}`)}</div>` : ''}</div>`;
}
const ord = n => n + '-' + ({1: 'ci', 2: 'ci', 3: 'cü', 4: 'cü', 5: 'ci', 6: 'cı', 7: 'ci', 8: 'ci'})[n];

const weekAsk = () => `<div class="card"><div class="subj">Bu həftə hansı həftədir?</div>
  <p class="mute">Bazar ertəsi ${nice(monday(today()))} ilə başlayan həftə. Növbəti həftələri tətbiq özü hesablayacaq.</p>
  <div class="pair">${btn('seg', 'week', 'Üst', `data-t="ust" ${pressed(weekType(today()) === 'ust')}`)}${btn('seg', 'week', 'Alt', `data-t="alt" ${pressed(weekType(today()) === 'alt')}`)}</div></div>`;
const noTimes = () => S.classes.some(c => !timeOf(c).start)
  ? `<div class="card"><b>Bəzi dərslərin saatı yazılmayıb</b><p class="mute">Saatları yazandan sonra növbəti dərsə qalan vaxt görünəcək.</p>${btn('main wide', 'go', 'Dərs saatlarını yaz', 'data-tab-to="settings"')}</div>` : '';

const emptyCard = () => `<div class="card"><div class="subj">Cədvəl boşdur</div><p class="mute">Hazır faylın varsa, onu seç. Yoxdursa, dərsləri "Həftə" bölməsində əlavə et.</p>${btn('main wide', 'import', 'Cədvəli fayldan yüklə')}</div>`;

function dayView(d, title) {
  const list = classesOn(d);
  return `<h1>${title}</h1><p class="mute">${DAYS[dow(d)]}, ${nice(d)} · ${WEEK[weekType(d)]}</p>` +
    (list.map(c => classCard(c, d)).join('') || `<div class="card">${inSemester(d) ? `${title} dərs yoxdur.` : 'Semestr müddətindən kənardır, dərs yoxdur.'}</div>`);
}
const VIEWS = {
  today: () => `<div class="hero" id="hero"><div id="hdate"></div><div class="clock" id="clock"></div><div id="sky"></div><div class="next" id="next"></div></div>` +
    (S.classes.length ? '' : emptyCard()) + (S.anchor ? noTimes() + dayView(today(), 'Bu gün') : weekAsk()),
  tomorrow: () => S.anchor ? dayView(addDays(today(), 1), 'Sabah') : weekAsk(),
  week() {
    if (!S.anchor) return weekAsk();
    const mon = addDays(monday(today()), weekOff * 7);
    let h = `<h1>${WEEK[weekType(mon)]}</h1><p class="mute">${nice(mon)} – ${nice(addDays(mon, 5))}${weekOff ? '' : ' · bu həftə'}</p>
      <div class="three">${btn('', 'shift', 'Əvvəlki', 'data-n="-1"')}${btn('', 'shift', 'Bu həftə', 'data-n="0"')}${btn('', 'shift', 'Növbəti', 'data-n="1"')}</div>
      ${btn('main wide', 'add', 'Dərs əlavə et')}`;
    for (let i = 0; i < 6; i++) {
      const d = addDays(mon, i), l = classesOn(d);
      h += `<h2 class="day${d === today() ? ' is' : ''}"><span>${DAYS[i + 1]}</span><span class="mute small">${nice(d)}</span></h2>` +
        (l.map(c => classCard(c, d, true)).join('') || `<p class="mute">${inSemester(d) ? 'Dərs yoxdur' : 'Semestrdən kənar'}</p>`);
    }
    return h;
  },
  history() {
    const sum = {};
    for (const c of S.classes) sum['$' + c.subject] ??= {n: c.subject, a: 0, m: 0};
    for (const m of S.marks) (sum['$' + m.subject] ??= {n: m.subject, a: 0, m: 0})[m.status]++;
    const rows = Object.values(sum).sort((x, y) => x.n.localeCompare(y.n, 'az'));
    if (filter && !rows.some(r => r.n === filter)) filter = '';
    const A = S.marks.filter(m => m.status === 'a').length, M = S.marks.length - A;
    const list = S.marks.filter(m => !filter || m.subject === filter).sort((x, y) => x.date + x.start < y.date + y.start ? 1 : -1);
    return `<h1>Tarixçə</h1><p class="mute">Cəmi: ${A} iştirak, ${M} buraxılmış</p><h2>Fənlər üzrə</h2>` +
      rows.map(r => {
        const t = r.a + r.m, p = t ? Math.round(r.a / t * 100) : 0;
        return `<div class="card ${color(r.n)}"><div class="head">${tile(r.n)}<div class="subj txt">${esc(r.n)}</div><b>${t ? p + '%' : '—'}</b></div>
          <div class="mute">İştirak: ${r.a} · Buraxılmış: ${r.m}</div><div class="bar"><i style="width:${p}%"></i></div></div>`;
      }).join('') +
      `<h2>Qeydlər</h2><label>Fənn<select id="filter"><option value="">Hamısı</option>${rows.map(r => `<option ${r.n === filter ? 'selected' : ''} value="${esc(r.n)}">${esc(r.n)}</option>`).join('')}</select></label>` +
      (list.map(m => {
        const a = `data-id="${esc(m.classId)}" data-d="${m.date}"`;
        return `<div class="card ${color(m.subject)}"><div class="head">${tile(m.subject)}<div class="txt"><div class="time">${nice(m.date)} ${m.date.slice(0, 4)}, ${DAYS[dow(m.date)]}${m.start ? ' · ' + m.start : ''}</div><div class="subj">${esc(m.subject)}</div></div>${btn('bad', 'delmark', 'Sil', a)}</div>
          <div class="pair">${btn('ok', 'remark', 'İştirak etdim', `${a} data-s="a" ${pressed(m.status === 'a')}`)}${btn('no', 'remark', 'Buraxdım', `${a} data-s="m" ${pressed(m.status === 'm')}`)}</div></div>`;
      }).join('') || '<p class="mute">Hələ qeyd yoxdur. "Bu gün" və ya "Həftə" bölməsində dərsi qeyd et.</p>');
  },
  settings: () => `<h1>Ayarlar</h1>${weekAsk()}
    <h2>Dərs saatları</h2><p class="mute">Bir dəfə yaz, bütün dərslərə tətbiq olunacaq. Məsələn: 0900 və ya 09:00. Lazım olmayanları boş saxla.</p>
    <form id="fslots">${S.slots.map((s, i) => `<div class="slot"><b>${ord(i + 1)}</b>
      <input name="s${i}" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="Başlama" aria-label="${ord(i + 1)} dərs, başlama" value="${s.start}">
      <input name="e${i}" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="Bitmə" aria-label="${ord(i + 1)} dərs, bitmə" value="${s.end}"></div>`).join('')}
      <div class="err" role="alert"></div><button class="btn main wide">Saatları yadda saxla</button></form>
    <h2>Semestr</h2><p class="mute">İstəyə bağlıdır. Bu tarixlərdən kənarda dərs göstərilmir.</p>
    <form id="fsem"><div class="pair"><label>Başlanğıc<input type="date" name="a" value="${S.semStart}"></label><label>Son<input type="date" name="b" value="${S.semEnd}"></label></div>
      <div class="err" role="alert"></div><button class="btn main wide">Semestri yadda saxla</button></form>
    <h2>Ehtiyat nüsxə</h2><p class="mute">Məlumatlar yalnız bu telefondadır. Arabir faylı saxla ki, itməsin.</p>
    ${btn('main wide', 'export', 'Ehtiyat faylını saxla')}${btn('wide', 'import', 'Fayldan bərpa et')}`
};
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#view').innerHTML = VIEWS[tab]();
  stamp = stampNow(); tick();
}
const stampNow = () => today() + (S.anchor ? currentClass()?.id ?? '' : '');
let stamp = '';
function tick() {
  if (stamp !== stampNow() && ['today', 'tomorrow', 'week'].includes(tab)) return render();
  if (tab !== 'today') return;
  const n = nowMs(), d = today();
  $('#clock').textContent = new Date(n).toISOString().slice(11, 19);
  $('#hdate').textContent = `${DAYS[dow(d)]}, ${nice(d)}`;
  $('#hero').className = 'hero ' + skyName();
  const minute = Math.floor(n / 6e4);
  if ($('#sky').dataset.m != minute) { $('#sky').innerHTML = sky(); $('#sky').dataset.m = minute; }
  let h = '';
  if (!S.anchor) h = 'Başlamaq üçün aşağıda həftəni seç.';
  else {
    const c = currentClass(), x = nextClass();
    if (c) h += `<div>İndi: <b>${esc(c.subject)}</b><br>Bitməsinə ${left(at(d, timeOf(c).end) - n)}</div><br>`;
    if (x) {
      const when = x.d === d ? 'bu gün' : x.d === addDays(d, 1) ? 'sabah' : `${DAYS[dow(x.d)]}, ${nice(x.d)}`;
      h += `<div>Növbəti dərs</div><b>${esc(x.c.subject)}</b><div>${when}, ${timeOf(x.c).start}${x.c.room ? ' · otaq ' + esc(x.c.room) : ''}</div><div class="count">${left(x.ms - n)} qalıb</div>`;
    } else h += S.classes.some(c => !timeOf(c).start) ? 'Növbəti dərsi göstərmək üçün saatları yaz.' : 'Yaxın iki həftədə dərs yoxdur.';
  }
  if ($('#next').dataset.h !== h) { $('#next').innerHTML = h; $('#next').dataset.h = h; }
}

/* ---------- Dərs formu ---------- */
function openForm(c) {
  const x = c || {subject: '', day: Math.min(dow(today()), 6), week: 'both', slot: 1, start: '', end: '', room: '', teacher: ''};
  const opt = (v, t, cur) => `<option value="${v}" ${v == cur ? 'selected' : ''}>${t}</option>`;
  const subjects = [...new Set(S.classes.map(k => k.subject))];
  $('#dlg').innerHTML = `<form id="fclass" data-id="${esc(c?.id)}"><h1>${c ? 'Dərsi dəyiş' : 'Yeni dərs'}</h1>
    <label>Fənn<input name="subject" list="subs" maxlength="120" autocomplete="off" value="${esc(x.subject)}"></label><datalist id="subs">${subjects.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    <label>Gün<select name="day">${DAYS.slice(1, 7).map((t, i) => opt(i + 1, t, x.day)).join('')}</select></label>
    <label>Həftə<select name="week">${['both', 'ust', 'alt'].map(w => opt(w, WEEK[w], x.week)).join('')}</select></label>
    <label>Dərsin vaxtı<select name="slot">${S.slots.map((s, i) => opt(i + 1, `${ord(i + 1)} dərs${s.start ? ` (${s.start}–${s.end})` : ''}`, x.slot)).join('')}${opt(0, 'Başqa saat', x.slot)}</select></label>
    <div class="pair" id="own" ${x.slot ? 'hidden style="display:none"' : ''}><label>Başlama<input name="start" inputmode="numeric" maxlength="5" placeholder="09:00" value="${x.start}"></label><label>Bitmə<input name="end" inputmode="numeric" maxlength="5" placeholder="10:20" value="${x.end}"></label></div>
    <label>Otaq<input name="room" maxlength="120" autocomplete="off" value="${esc(x.room)}"></label>
    <label>Müəllim<input name="teacher" maxlength="120" autocomplete="off" value="${esc(x.teacher)}"></label>
    <div class="err" role="alert"></div>
    <button class="btn main wide">Yadda saxla</button>${btn('wide', 'close', 'Ləğv et')}${c ? btn('bad wide', 'delclass', 'Dərsi sil', `data-id="${esc(c.id)}"`) : ''}</form>`;
  $('#dlg').showModal(); $('#dlg').scrollTop = 0;
}

/* ---------- Ehtiyat nüsxə ---------- */
async function exportData() {
  const name = `ders-cedveli-${today()}.json`, f = new File([JSON.stringify(S, null, 1)], name, {type: 'application/json'});
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare?.({files: [f]})) {
    try { await navigator.share({files: [f]}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  toast('Fayl yüklənir: ' + name);
}
async function importData(file) {
  let n;
  try { n = clean(JSON.parse(await file.text())); } catch (e) { return toast('Bu fayl uyğun ehtiyat nüsxəsi deyil. Heç nə dəyişmədi.'); }
  if (!confirm(`Faylda ${n.classes.length} dərs və ${n.marks.length} qeyd var. İndiki məlumatlar bununla əvəz olunsun?`)) return;
  S = n; if (save()) toast('Məlumatlar bərpa olundu.'); render();
}

/* ---------- Hadisələr ---------- */
const ACT = {
  week(b) { S.anchor = {monday: monday(today()), type: b.dataset.t}; save(); render(); },
  go(b) { go(b.dataset.tabTo); },
  shift(b) { const n = +b.dataset.n; weekOff = n ? weekOff + n : 0; render(); },
  add() { openForm(); },
  edit(b) { openForm(S.classes.find(c => c.id === b.dataset.id)); },
  close() { $('#dlg').close(); },
  mark(b) {
    const {id, d, s} = b.dataset, m = findMark(d, id), c = S.classes.find(k => k.id === id);
    if (m?.status === s) S.marks.splice(S.marks.indexOf(m), 1);
    else if (m) m.status = s;
    else { const t = timeOf(c); S.marks.push({date: d, classId: id, subject: c.subject, status: s, start: t.start, end: t.end}); }
    save(); render();
  },
  remark(b) { findMark(b.dataset.d, b.dataset.id).status = b.dataset.s; save(); render(); },
  delmark(b) {
    if (!confirm('Bu qeyd silinsin?')) return;
    S.marks.splice(S.marks.indexOf(findMark(b.dataset.d, b.dataset.id)), 1); save(); render();
  },
  delclass(b) {
    if (!confirm('Dərs cədvəldən silinsin? Tarixçədəki qeydlər qalacaq.')) return;
    S.classes = S.classes.filter(c => c.id !== b.dataset.id); save(); $('#dlg').close(); render();
  },
  export: exportData,
  import() { $('#file').click(); }
};
function go(t) { tab = t; weekOff = 0; render(); scrollTo(0, 0); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tab) go(b.dataset.tab); else if (b.dataset.act) ACT[b.dataset.act](b);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'filter') { filter = t.value; render(); }
  else if (t.id === 'file' && t.files[0]) { importData(t.files[0]); t.value = ''; }
  else if (t.name === 'slot') { const o = $('#own'); o.hidden = t.value !== '0'; o.style.display = o.hidden ? 'none' : ''; }
  else if (t.inputMode === 'numeric') t.value = parseTime(t.value) || t.value;
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f)), bad = t => { f.querySelector('.err').textContent = t; };
  bad('');
  if (f.id === 'fslots') {
    const out = [];
    for (let i = 0; i < NSLOTS; i++) {
      const a = v['s' + i].trim(), b = v['e' + i].trim();
      if (!a && !b) { out.push({start: '', end: ''}); continue; }
      const s = parseTime(a), t = parseTime(b);
      if (!s || !t) return bad(`${ord(i + 1)} dərs: hər iki saatı düzgün yaz, məsələn 09:00.`);
      if (s >= t) return bad(`${ord(i + 1)} dərs: bitmə saatı başlamadan sonra olmalıdır.`);
      out.push({start: s, end: t});
    }
    S.slots = out; if (save()) toast('Saatlar yadda saxlandı.'); render();
  } else if (f.id === 'fsem') {
    if (v.a && v.b && v.a > v.b) return bad('Son tarix başlanğıcdan sonra olmalıdır.');
    S.semStart = v.a; S.semEnd = v.b; if (save()) toast('Semestr yadda saxlandı.'); render();
  } else if (f.id === 'fclass') {
    const n = {subject: v.subject.trim(), day: +v.day, week: v.week, slot: +v.slot, start: '', end: '', room: v.room.trim(), teacher: v.teacher.trim()};
    if (!n.subject) return bad('Fənnin adını yaz.');
    if (!n.slot) {
      n.start = parseTime(v.start); n.end = parseTime(v.end);
      if (!n.start || !n.end) return bad('Saatları düzgün yaz, məsələn 09:00.');
      if (n.start >= n.end) return bad('Bitmə saatı başlamadan sonra olmalıdır.');
    }
    const c = S.classes.find(k => k.id === f.dataset.id);
    if (c) {
      const old = S.marks.filter(m => m.classId === c.id && m.subject === c.subject);
      if (c.subject !== n.subject && old.length && confirm(`Tarixçədəki ${old.length} qeyddə də fənnin adı "${n.subject}" olsun?`)) old.forEach(m => m.subject = n.subject);
      Object.assign(c, n);
    } else S.classes.push({id: newId(), ...n});
    if (save()) toast('Dərs yadda saxlandı.');
    $('#dlg').close(); render();
  }
});
addEventListener('storage', e => { if (e.key === KEY) { S = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
render();
setInterval(tick, 1000);
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
