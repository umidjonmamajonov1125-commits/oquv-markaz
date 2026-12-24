import { sb, ok, all, rpc, say, student, group, center, signIn, signUp, signOut, session, myRoles, cleanLogin, loginOk } from './api.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const ROLE = { director: 'Rahbar', teacher: 'O‘qituvchi', student: 'O‘quvchi', parent: 'Ota-ona' };
const LV = ['', 'Boshlovchi', 'O‘rta', 'Yaxshi', 'A’lo'];
const MON = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const day = (d) => { d = new Date(d); return d.getDate() + '-' + MON[d.getMonth()].toLowerCase(); };
const time = (d) => { d = new Date(d); return day(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const mean = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const pc = (v) => (v == null ? '–' : v + '%');
const fmt = (c) => c.slice(0, 5) + ' ' + c.slice(5);
const norm = (t) => t.toUpperCase().replace(/[^0-9A-Z]/g, '');

// ---------- holat ----------
let me = null, roles = [], R = null;       // foydalanuvchi, rollari, tanlangan rol
let view = 'load', D = {}, stack = [];     // ekran, uning ma'lumoti, orqaga yo'li
let turn = 0;                              // kech kelgan javob yangi ekranni bosib ketmasin

const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* xotira yopiq */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* xotira yopiq */ } } };

let tm;
const toast = (t) => { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(tm); tm = setTimeout(() => { e.hidden = true; }, 4500); };
const err = (t) => { const e = $('err'); if (e) { e.textContent = t; e.scrollIntoView({ block: 'nearest' }); } else toast(t); };

function draw(top) {
  const y = $('v').scrollTop;
  $('v').innerHTML = V[view]();
  $('v').scrollTop = top ? 0 : y;
  const tabs = R && !['test', 'practice'].includes(view) ? TABS[R.role] : null;
  $('n').hidden = !tabs;
  if (tabs) $('n').innerHTML = tabs.map(([a, t]) => `<button class="${(stack[0]?.view || view) === a ? 'x' : ''}" data-a="tab" data-k="${a}">${t}</button>`).join('');
}
const TABS = {
  student: [['home', 'Bosh sahifa'], ['me', 'Akkaunt']],
  parent: [['home', 'Farzandim'], ['me', 'Akkaunt']],
  teacher: [['groups', 'Guruhlar'], ['me', 'Akkaunt']],
  director: [['groups', 'Guruhlar'], ['people', 'Odamlar'], ['me', 'Akkaunt']],
};

// Ekranga o'tish: avval ma'lumot olinadi, keyin chiziladi
async function go(v, d = {}, how = 'root') {
  const t = ++turn;
  if (how === 'push') stack.push({ view, D, y: $('v').scrollTop }); else if (how === 'root') stack = [];
  view = v; D = d;
  if (LOAD[v]) {
    $('v').innerHTML = '<div class="load">Yuklanmoqda…</div>';
    try { const x = await LOAD[v](d); if (t !== turn) return; Object.assign(D, x); }
    catch (e) { if (t !== turn) return; $('v').innerHTML = `<section><p>${esc(say(e))}</p><button class="go" data-a="retry">Qayta urinish</button><button class="lk" data-a="out">Akkauntdan chiqish</button></section>`; return; }
  }
  draw(true);
}
const refresh = () => go(view, D, 'same');
const home = () => go(R.role === 'student' || R.role === 'parent' ? 'home' : 'groups');
async function back() { const p = stack.pop(); if (!p) return home(); await go(p.view, p.D, 'same'); $('v').scrollTop = p.y; }

// ---------- bo'laklar ----------
const meter = (n, v) => `<div class="m"><span>${esc(n)}</span><u><i class="${v >= 70 ? 'ok' : ''}" style="width:${v}%"></i></u><b>${v}%</b></div>`;
const bars = (m) => (m.length ? `<div class="bars">${m.map(([n, v]) => `<div><b>${v}</b><i style="height:${Math.max(3, v * 0.7)}px"></i>${n}</div>`).join('')}</div>` : '');
const months = (att) => {
  const o = {};
  for (const a of att) if (a.finished_at) { const d = new Date(a.finished_at); (o[d.getFullYear() * 12 + d.getMonth()] ??= []).push(a.score); }
  return Object.keys(o).map(Number).sort((a, b) => a - b).slice(-4).map((k) => [MON[k % 12], mean(o[k])]);
};
const head = (t, s = '', c = '') => `<header class="${c}">${s ? `<small>${s}</small>` : ''}<h1>${esc(t)}</h1>`;
const backBtn = '<section style="padding:10px 20px 0"><button data-a="back">← Orqaga</button></section>';
const isOpen = (t) => new Date(t.opens_at) <= new Date() && (!t.closes_at || new Date(t.closes_at) > new Date());

// Bir guruhdagi natijalar: o'quvchi, ota-ona va o'qituvchi ko'radigan umumiy qism
function progress(d, g, canOpen) {
  const at = d.attempts.filter((a) => a.group_id === g.id && a.finished_at), m = months(at), lv = d.levels.find((l) => l.group_id === g.id);
  const weak = g.topics.filter((t) => t.v < 70), good = g.topics.filter((t) => t.v >= 70);
  const dif = m.length > 1 ? m[m.length - 1][1] - m[0][1] : null;
  return `<div class="row"><div><small>Daraja</small><div class="big">${lv ? LV[lv.level] : 'Hali qo‘yilmagan'}</div>${dif == null ? '' : `<small>${m[0][0]} oyidan beri ${dif < 0 ? '−' : '+'}${Math.abs(dif)} ball</small>`}</div>${bars(m)}</div>
${g.topics.length ? `<div class="two" style="margin-top:16px"><div class="box"><small>Yaxshi biladi</small><b>${good.map((t) => esc(t.name)).join(', ') || 'Hali aniqlanmadi'}</b></div><div class="box y"><small>Takrorlashi kerak</small><b>${weak.map((t) => esc(t.name)).join(', ') || 'Hozircha yo‘q'}</b></div></div>` : ''}
${lv?.note ? `<h2 style="margin:14px 0 6px">O‘qituvchi izohi</h2><div style="white-space:pre-line">${esc(lv.note)}</div><small>${day(lv.created_at)}</small>` : ''}
<h2 style="margin:20px 0 0">Testlar</h2>${at.map((a) => { const x = `<span>${esc(d.tests[a.test_id]?.title || 'Test')}<small>${day(a.finished_at)}</small></span><span><b>${a.score}%</b></span>`; return canOpen ? `<button class="li" data-a="result" data-k="${a.id}">${x}</button>` : `<div class="li">${x}</div>`; }).join('') || '<p><small>Hali test topshirilmagan.</small></p>'}`;
}

// ---------- ma'lumot olish ----------
const LOAD = {
  async home(d) {
    if (R.role === 'student') return student(R.id);
    const links = await ok(sb.from('parent_links').select('student_id').eq('parent_id', R.id));
    const kids = links.length ? await ok(sb.from('members').select('id,name').in('id', links.map((l) => l.student_id)).order('name')) : [];
    const kid = kids.find((k) => k.id === d.kid?.id) || kids[0];
    return { kids, kid, ...(kid ? await student(kid.id) : { groups: [] }) };
  },
  async groups() {
    if (R.role === 'director') return center(R.center_id);
    const groups = await ok(sb.from('groups').select('id,name,subject_id').eq('teacher_id', R.id).order('name'));
    return { groups, S: Object.fromEntries((await ok(sb.from('subjects').select('id,name'))).map((s) => [s.id, s])) };
  },
  people: () => center(R.center_id),
  addPerson: () => center(R.center_id),
  person: () => center(R.center_id),
  addGroup: () => center(R.center_id),
  editGroup: () => center(R.center_id),
  group: (d) => group(d.id),
  async pupil(d) { const s = await student(d.pid); return { s, g: s.groups.find((g) => g.id === d.gid) }; },
  async result(d) {
    const a = await ok(sb.from('attempts').select('id,score,student_id,test_id,tests(title,closes_at)').eq('id', d.aid).single());
    const [ans, topics] = await Promise.all([ok(sb.from('answers').select('topic_id,is_correct').eq('attempt_id', d.aid)), all(() => sb.from('topics').select('id,name').order('id'))]);
    const T = Object.fromEntries(topics.map((t) => [t.id, t.name])), o = {};
    for (const x of ans) { const n = (o[T[x.topic_id]] ??= [0, 0]); n[1]++; if (x.is_correct) n[0]++; }
    let review = null;
    try { review = await rpc('review_attempt', { p_attempt: d.aid }); } catch (e) { if (!/hali ochilmagan/.test(e.message)) throw e; }
    return { a, ans, topics: Object.entries(o).map(([name, [x, y]]) => ({ name, v: Math.round(100 * x / y) })), review };
  },
};

// ---------- ekranlar ----------
const V = {
  code: () => `${head('Xush kelibsiz', 'O‘quv markaz ilovasi')}</header>
<section><form data-f="code"><label for="code">Markaz bergan kodni kiriting</label><input id="code" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX XXXXX"><p class="err" id="err" role="alert"></p><button class="go">Davom etish</button></form>
${me ? `<button class="lk" data-a="${roles.length ? 'back' : 'out'}">${roles.length ? 'Orqaga' : 'Akkauntdan chiqish'}</button>` : '<button class="lk" data-a="login">Login va parolim bor</button>'}</section>`,

  confirm: () => `<header><h1>Siz shu odammisiz?</h1><div class="card"><small>${ROLE[D.who.role]}</small><b>${esc(D.who.name)}</b><small>${esc(D.who.center)}</small></div></header>
<section><p class="err" id="err" role="alert"></p><button class="go" data-a="yes">Ha, bu men</button><button class="lk" data-a="code">Yo‘q, boshqa kod kiritaman</button></section>`,

  signup: () => `${head('Login va parol o‘ylab toping')}<div style="margin-top:8px">Keyingi safar kod kerak bo‘lmaydi.</div></header>
<section><form data-f="signup"><label for="login">Login</label><input id="login" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="masalan, madina07"><label for="pw">Parol, kamida 8 ta belgi</label><input id="pw" type="password" maxlength="72" autocomplete="new-password"><p class="err" id="err" role="alert"></p><button class="go">Akkaunt ochish</button></form><button class="lk" data-a="eye">Parolni ko‘rsatish</button>
<p><small>Akkauntingiz bormi? <button class="lk" style="width:auto;padding:0 4px" data-a="loginCode">Unga kirib, kodni qo‘shing</button></small></p></section>`,

  login: () => `${head('Kirish', 'O‘quv markaz ilovasi')}</header><section><form data-f="login"><label for="login">Login</label><input id="login" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false"><label for="pw">Parol</label><input id="pw" type="password" maxlength="72" autocomplete="current-password"><p class="err" id="err" role="alert"></p><button class="go">Kirish</button></form><button class="lk" data-a="eye">Parolni ko‘rsatish</button>
<button class="lk" data-a="code">Menda markaz bergan kod bor</button><div class="box" style="margin-top:12px"><b>Parolni unutdingizmi?</b>Markaz rahbaridan yangi kod so‘rang. Natijalaringiz saqlanib qoladi.</div></section>`,

  me: () => `${head(R.name, esc(R.centers?.name) + ', ' + ROLE[R.role])}</header>
${roles.length > 1 ? `<section><h2>Rolni tanlang</h2>${roles.map((r, i) => `<button class="li" data-a="role" data-k="${i}"><span>${ROLE[r.role]}: ${esc(r.name)}<small>${esc(r.centers?.name)}</small></span><span>${r.id === R.id ? 'Tanlangan' : ''}</span></button>`).join('')}</section>` : ''}
<section><p>Login: <b>${esc(me.email.split('@')[0])}</b></p><form data-f="passwd"><label for="pw">Yangi parol, kamida 8 ta belgi</label><input id="pw" type="password" maxlength="72" autocomplete="new-password"><p class="err" id="err" role="alert"></p><button class="w1">Parolni almashtirish</button></form>
<button class="lk" data-a="addCode">Yana bir kod kiritish</button><button class="lk" data-a="out">Akkauntdan chiqish</button></section>`,

  home: () => (R.role === 'student' ? V.sHome() : V.pHome()),
  sHome() {
    const done = new Set(D.attempts.filter((a) => a.finished_at).map((a) => a.test_id)), begun = new Set(D.attempts.map((a) => a.test_id)), mine = new Set(D.groups.filter((g) => g.now).map((g) => g.id));
    const todo = Object.values(D.tests).filter((t) => mine.has(t.group_id) && !done.has(t.id) && isOpen(t)).sort((a, b) => (a.closes_at || '9').localeCompare(b.closes_at || '9'));
    const G = Object.fromEntries(D.groups.map((g) => [g.id, g])), T = todo[0];
    const weak = D.groups.flatMap((g) => g.topics.map((t) => ({ ...t, name: t.name }))).filter((t) => t.v < 70).sort((a, b) => a.v - b.v).slice(0, 5);
    const line = (t) => `${esc(G[t.group_id].subject)}${t.closes_at ? ', ' + time(t.closes_at) + ' gacha' : ''}`;
    return `${head('Salom, ' + R.name.split(' ')[0])}<div class="card">${T ? `<small>${line(T)}</small><b>${esc(T.title)}</b><button class="go" data-a="start" data-k="${T.id}">${begun.has(T.id) ? 'Davom ettirish' : 'Testni boshlash'}</button>` : `<b>${done.size ? 'Hamma testni topshirdingiz' : 'Hozircha test yo‘q'}</b><small>O‘qituvchi yangi test yuborsa, shu yerda chiqadi.</small>`}</div></header>
${todo.length > 1 ? `<section><h2 style="margin:0">Boshqa testlar</h2>${todo.slice(1).map((t) => `<div class="li"><span>${esc(t.title)}<small>${line(t)}</small></span><button data-a="start" data-k="${t.id}">${begun.has(t.id) ? 'Davom' : 'Boshlash'}</button></div>`).join('')}</section>` : ''}
${weak.length ? `<section><h2>Takrorlash kerak</h2>${weak.map((t) => meter(t.name, t.v)).join('')}</section>` : ''}
${D.groups.map((g) => `<section><h2>${esc(g.subject)}, ${esc(g.name)}</h2>${progress(D, g, true)}</section>`).join('') || '<section><p>Siz hali guruhga qo‘shilmagansiz. Markaz rahbariga ayting.</p></section>'}`;
  },
  pHome() {
    const g = D.groups.find((x) => x.id === D.gid) || D.groups[0];
    return `${head('Farzandim qanday o‘qiyapti?', '', 'warm')}<div class="k">${D.kids.map((k) => `<button class="${k.id === D.kid.id ? 'x' : ''}" aria-pressed="${k.id === D.kid.id}" data-a="kid" data-k="${k.id}">${esc(k.name)}</button>`).join('')}</div></header>
<section>${!D.kid ? '<p>Farzandingiz hali ulanmagan. Markaz rahbariga ayting.</p>' : !g ? '<p>Farzandingiz hali guruhga qo‘shilmagan.</p>' : `<div class="tab">${D.groups.map((x) => `<button class="${x.id === g.id ? 'x' : ''}" aria-pressed="${x.id === g.id}" data-a="subj" data-k="${x.id}">${esc(x.subject)}, ${esc(x.name)}</button>`).join('')}</div>${progress(D, g, true)}`}</section>`;
  },

  test: () => V.quiz(D.qs, D.ans, D.i, ''),
  practice: () => V.quiz(D.qs, D.ans, D.i, 'Mashq'),
  quiz(qs, ans, i, label) {
    const q = qs[i], a = ans[q.id], last = i === qs.length - 1;
    return `<section><div class="row"><button data-a="leave">Chiqish</button><span>${label}</span><b>${i + 1} / ${qs.length}</b></div><div class="st">${qs.map((x, k) => `<i class="${k === i ? 'c' : ans[x.id] != null ? 'd' : ''}"></i>`).join('')}</div>
<div class="q"><span>${esc(q.topic || '')}</span><h1>${esc(q.body)}</h1></div>${q.options.map((o, k) => `<button class="opt ${a === k ? 'on' : ''}" aria-pressed="${a === k}" data-a="pick" data-k="${k}"><small>${'ABCDEF'[k]}</small><span>${esc(o)}</span></button>`).join('')}
<p class="err" id="err" role="alert"></p><div class="two"><button data-a="prev" ${i ? '' : 'disabled'}>Orqaga</button><button data-a="next" style="background:var(--o)">${last ? 'Topshirish' : a == null ? 'O‘tkazib yuborish' : 'Keyingi'}</button></div></section>`;
  },

  result: () => `${head(D.a.tests.title)}<div class="huge">${D.a.score}%</div><div>${D.ans.length} tadan ${D.ans.filter((x) => x.is_correct).length} tasi to‘g‘ri</div></header>${backBtn}
<section><h2>Mavzular bo‘yicha</h2>${D.topics.map((t) => meter(t.name, t.v)).join('')}</section>
<section>${!D.review ? `<div class="box">To‘g‘ri javoblar test yopilgandan keyin ochiladi${D.a.tests.closes_at ? ': ' + time(D.a.tests.closes_at) : ''}.</div>` : D.review.every((r) => r.choice === r.correct) ? '<div class="box">Hamma javob to‘g‘ri!</div>' : `<h2>Xatolar</h2>${D.review.filter((r) => r.choice !== r.correct).map((r) => `<div class="w"><b style="white-space:pre-line">${esc(r.question)}</b><br>Javob: ${r.choice == null ? 'belgilanmagan' : esc(r.options[r.choice])}. To‘g‘risi: <b>${esc(r.options[r.correct])}</b>${r.explanation ? '<br>' + esc(r.explanation) : ''}</div>`).join('')}`}
${D.review && R.role === 'student' ? '<button class="go" data-a="practice">Mashq qilish</button><p><small>Mashq natijasi saqlanmaydi, bahoga ta’sir qilmaydi.</small></p>' : ''}</section>`,
  practiced: () => `${head('Mashq tugadi')}<div class="huge">${D.v}%</div></header><section><p>${D.v === 100 ? 'Hammasi to‘g‘ri!' : 'Yana bir marta urinib ko‘ring.'}</p><button class="go" data-a="back">Natijaga qaytish</button></section>`,

  groups: () => (R.role === 'director' ? V.dGroups() : `${head('Guruhlarim', esc(R.name), 'dark')}</header><section>${D.groups.map((g) => `<button class="li" data-a="group" data-k="${g.id}"><span>${esc(g.name)}<small>${esc(D.S[g.subject_id]?.name)}</small></span><span>›</span></button>`).join('') || '<p>Sizga hali guruh biriktirilmagan. Markaz rahbariga ayting.</p>'}</section>`),
  dGroups() {
    const n = (r) => D.people.filter((p) => p.role === r && p.active).length;
    return `${head(R.centers.name, 'Rahbar: ' + esc(R.name), 'dark')}<div style="margin-top:8px">${n('student')} o‘quvchi, ${n('teacher')} o‘qituvchi, ${n('parent')} ota-ona</div></header>
<section><h2 style="margin:0">Guruhlar</h2><small>Shu oydagi o‘rtacha natija</small>${D.groups.map((g) => `<button class="li" data-a="group" data-k="${g.id}"><span>${esc(g.name)}<small>${esc(D.S[g.subject_id]?.name)}, ${esc(D.P[g.teacher_id]?.name)}, ${D.gs.filter((x) => x.group_id === g.id).length} o‘quvchi</small></span><span><b>${pc(mean(D.attempts.filter((a) => a.group_id === g.id).map((a) => a.score)))}</b></span></button>`).join('') || `<p>${n('teacher') ? 'Hali guruh yo‘q.' : 'Avval “Odamlar” bo‘limida o‘qituvchi qo‘shing, keyin guruh oching.'}</p>`}
<button class="go" data-a="addGroup" style="margin-top:16px" ${n('teacher') ? '' : 'disabled'}>Yangi guruh</button></section>`;
  },
  addGroup: () => `${backBtn}<section><h1 style="margin-bottom:16px">Yangi guruh</h1><form data-f="addGroup"><label for="gn">Guruh nomi</label><input id="gn" maxlength="100" autocomplete="off" placeholder="masalan, 7-guruh"><label for="gs">Fan</label><input id="gs" list="sl" maxlength="100" autocomplete="off" placeholder="masalan, Matematika"><datalist id="sl">${D.subjects.map((s) => `<option value="${esc(s.name)}">`).join('')}</datalist><label for="gt">O‘qituvchi</label><select id="gt">${teachers()}</select>${pickList('O‘quvchilar', 'st', students(), [])}<p class="err" id="err" role="alert"></p><button class="go">Guruh ochish</button></form></section>`,
  editGroup() {
    const g = D.groups.find((x) => x.id === D.id), on = D.gs.filter((x) => x.group_id === g.id).map((x) => x.student_id);
    return `${backBtn}<section><h1 style="margin-bottom:16px">Guruhni o‘zgartirish</h1><form data-f="editGroup"><label for="gn">Guruh nomi</label><input id="gn" maxlength="100" autocomplete="off" value="${esc(g.name)}"><label for="gt">O‘qituvchi</label><select id="gt">${teachers(g.teacher_id)}</select>${pickList('O‘quvchilar', 'st', students(on), on)}<p class="err" id="err" role="alert"></p><button class="go">Saqlash</button></form></section>`;
  },

  group() {
    const n = D.people.length, dark = D.attempts.filter((a) => a.finished_at);
    const avg = (id) => mean(dark.filter((a) => a.student_id === id).map((a) => a.score));
    return `<header class="dark"><small>${esc(D.subject)}, ${n} o‘quvchi</small><div class="row"><h1>${esc(D.name)}</h1><div class="big">${pc(mean(dark.map((a) => a.score)))}</div></div>${D.topics.length ? `<div style="margin-top:14px">${D.topics.slice(0, 5).map((t) => meter(t.name, t.v)).join('')}</div>` : ''}</header>
<section style="padding:10px 20px 0"><div class="row"><button data-a="back">← Orqaga</button>${R.role === 'director' ? `<button data-a="editGroup" data-k="${D.id}">O‘zgartirish</button>` : ''}</div></section>
<section><h2 style="margin:0">Testlar</h2>${D.tests.map((t) => `<button class="li" data-a="testInfo" data-k="${t.id}"><span>${esc(t.title)}<small>${day(t.opens_at)}${t.closes_at ? ', ' + (isOpen(t) ? time(t.closes_at) + ' gacha' : 'yopilgan') : ''}</small></span><span><small>${dark.filter((a) => a.test_id === t.id).length} / ${n} topshirdi</small></span></button>`).join('') || '<p><small>Hali test yo‘q.</small></p>'}<button class="go" data-a="newTest" style="margin-top:14px">Yangi test tuzish</button></section>
<section><h2 style="margin:0">O‘quvchilar</h2>${D.people.map((p) => `<button class="li" data-a="pupil" data-k="${p.id}"><span>${esc(p.name)}</span><span><b>${pc(avg(p.id))}</b></span></button>`).join('') || '<p><small>Guruhda o‘quvchi yo‘q. Ularni markaz rahbari qo‘shadi.</small></p>'}</section>`;
  },
  testInfo() {
    const t = D.G.tests.find((x) => x.id === D.id);
    return `${head(t.title, esc(D.G.name), 'dark')}${t.closes_at ? `<small style="color:#ccd4e6">${time(t.closes_at)} gacha</small>` : ''}</header>${backBtn}<section><h2 style="margin:0">Natijalar</h2>${D.G.people.map((p) => { const a = D.G.attempts.find((x) => x.test_id === t.id && x.student_id === p.id); return a?.finished_at ? `<button class="li" data-a="result" data-k="${a.id}"><span>${esc(p.name)}</span><span><b>${a.score}%</b></span></button>` : `<div class="li"><span>${esc(p.name)}</span><span><small>${a ? 'Yechmoqda' : 'Topshirmagan'}</small></span></div>`; }).join('')}
${isOpen(t) ? '<button class="w1" data-a="closeTest" style="margin-top:16px">Testni hozir yopish</button>' : ''}</section>`;
  },
  pupil() {
    const lv = D.s.levels.find((l) => l.group_id === D.gid), pick = D.lv ?? lv?.level;
    return `${head(D.name, 'O‘quvchi', 'dark')}</header>${backBtn}<section>${D.g ? progress(D.s, D.g, true) : '<p>Ma’lumot yo‘q.</p>'}</section>
<section><h2>Daraja va izoh</h2><form data-f="level"><div class="lv">${[1, 2, 3, 4].map((k) => `<button type="button" class="${pick === k ? 'x' : ''}" aria-pressed="${pick === k}" data-a="lv" data-k="${k}">${LV[k]}</button>`).join('')}</div><label for="note" style="display:block;margin-top:14px">Izoh: ota-ona va o‘quvchi ko‘radi</label><textarea id="note" maxlength="1000">${esc(D.note ?? '')}</textarea><p class="err" id="err" role="alert"></p><button class="go">Saqlash</button></form></section>`;
  },

  newTest() {
    const d = D.draft, l = d.q[d.q.length - 1];
    return `<section><div class="row"><h1>Yangi test</h1><button data-a="back">Yopish</button></div><small>${esc(D.G.subject)}, ${esc(D.G.name)}. Yozganlaringiz shu qurilmada saqlanib turadi.</small>
<label for="tt" style="display:block;margin-top:16px">Test nomi</label><input id="tt" maxlength="200" autocomplete="off" value="${esc(d.t)}" placeholder="masalan, Foizlar, 2-dars">
<label for="tc">Qachongacha topshiriladi? (ixtiyoriy)</label><input id="tc" type="datetime-local" value="${esc(d.c)}"><label class="ck"><input id="ta" type="checkbox" ${d.after ? 'checked' : ''}>To‘g‘ri javoblar test yopilgandan keyin ko‘rinsin</label>
${d.q.map((q, k) => `<div class="li"><span>${k + 1}. ${esc(q.body)}<small>${esc(q.topic)}. To‘g‘ri javob: ${esc(q.options[q.correct])}</small></span><button data-a="delQ" data-k="${k}" aria-label="${k + 1}-savolni o‘chirish">O‘chirish</button></div>`).join('')}</section>
<section><h2>${d.q.length + 1}-savol</h2><form data-f="addQ"><label for="qt">Mavzu</label><input id="qt" list="tl" maxlength="200" autocomplete="off" value="${esc(l?.topic || '')}" placeholder="masalan, Kasrlar"><datalist id="tl">${D.G.topicNames.map((t) => `<option value="${esc(t)}">`).join('')}</datalist><label for="qq">Savol</label><textarea id="qq" maxlength="4000"></textarea>
<fieldset><legend>Javoblar. To‘g‘risini belgilang</legend>${[0, 1, 2, 3].map((k) => `<div class="op"><input type="radio" name="ok" value="${k}" aria-label="${'ABCD'[k]} javob to‘g‘ri"><input id="o${k}" maxlength="500" autocomplete="off" aria-label="${'ABCD'[k]} javob" placeholder="${'ABCD'[k]}${k > 1 ? ' (ixtiyoriy)' : ''}"></div>`).join('')}</fieldset>
<label for="qw">Izoh: nega shunday? (ixtiyoriy)</label><textarea id="qw" maxlength="4000"></textarea><p class="err" id="err" role="alert"></p><button class="w1">Savolni qo‘shish</button></form><button class="go" data-a="sendTest" style="margin-top:10px">Guruhga yuborish (${d.q.length} ta savol)</button></section>`;
  },

  people() {
    const f = D.f || 'all', q = (D.q || '').toLowerCase();
    const list = D.people.filter((p) => (f === 'all' ? p.active : f === 'off' ? !p.active : p.active && p.role === f) && p.name.toLowerCase().includes(q));
    return `${head('Odamlar', esc(R.centers.name), 'dark')}</header><section><button class="go" data-a="addPerson">Yangi odam qo‘shish</button><label for="find" style="display:block;margin-top:16px">Qidirish</label><input id="find" autocomplete="off" value="${esc(D.q || '')}" placeholder="Ism yoki familiya">
<div class="tab">${[['all', 'Hammasi'], ['student', 'O‘quvchilar'], ['parent', 'Ota-onalar'], ['teacher', 'O‘qituvchilar'], ['off', 'Faol emas']].map(([k, t]) => `<button class="${k === f ? 'x' : ''}" aria-pressed="${k === f}" data-a="filter" data-k="${k}">${t}</button>`).join('')}</div>
<div id="plist">${list.slice(0, 200).map((p) => `<button class="li" data-a="person" data-k="${p.id}"><span>${esc(p.name)}<small>${ROLE[p.role]}</small></span><span><small>${p.user_id ? 'Ulangan' : 'Kirmagan'}</small></span></button>`).join('') || '<p>Hech kim topilmadi.</p>'}${list.length > 200 ? '<p><small>Birinchi 200 kishi ko‘rsatildi, qolganini qidiring.</small></p>' : ''}</div></section>`;
  },
  addPerson: () => `${backBtn}<section><h1 style="margin-bottom:16px">Yangi odam</h1><form data-f="addPerson"><label for="nm">Ism va familiya</label><input id="nm" maxlength="200" autocomplete="off"><label for="rl">Roli</label><select id="rl">${['student', 'parent', 'teacher', 'director'].map((r) => `<option value="${r}">${ROLE[r]}</option>`).join('')}</select>
<div data-for="student">${pickList('Guruhlari', 'gr', D.groups.map((g) => ({ id: g.id, name: `${g.name}, ${D.S[g.subject_id].name}` })), [])}</div><div data-for="parent" hidden>${pickList('Farzandlari', 'ch', students(), [])}</div><p class="err" id="err" role="alert"></p><button class="go">Qo‘shish va kod olish</button></form></section>`,
  person() {
    const p = D.P[D.id], mine = p.id === R.id;
    const gs = D.gs.filter((x) => x.student_id === p.id).map((x) => x.group_id), ch = D.links.filter((x) => x.parent_id === p.id).map((x) => x.student_id), pr = D.links.filter((x) => x.student_id === p.id).map((x) => D.P[x.parent_id]?.name);
    return `${head(p.name, ROLE[p.role], 'dark')}<div style="margin-top:6px">${!p.active ? 'Faol emas: ilovaga kira olmaydi' : p.user_id ? 'Ilovaga ulangan' : 'Hali ilovaga kirmagan'}</div></header>${backBtn}<section>
${D.code ? `<div class="box cd"><small>${esc(p.name)} uchun kirish kodi</small><b>${fmt(D.code)}</b><small>Hozir yozib oling: kod qayta ko‘rsatilmaydi. Bir marta ishlaydi, 14 kun amal qiladi.</small></div><button class="w1" data-a="copy">Kodni nusxalash</button>` : ''}
${mine || !p.active ? '' : `<button class="${D.code ? 'lk' : 'go'}" data-a="${p.user_id ? 'askCode' : 'newCode'}">Yangi kod berish</button>${D.ask === 'code' ? `<div class="box y"><b>Eski akkaunti uziladi</b>${esc(p.name)} yangi kod bilan qaytadan kiradi. Natijalari saqlanib qoladi.<button class="w1" data-a="newCode" style="margin-top:10px">Ha, yangi kod ber</button></div>` : ''}`}</section>
<section><form data-f="person"><label for="nm">Ism va familiya</label><input id="nm" maxlength="200" autocomplete="off" value="${esc(p.name)}">${p.role === 'student' ? pickList('Guruhlari', 'gr', D.groups.map((g) => ({ id: g.id, name: `${g.name}, ${D.S[g.subject_id].name}` })), gs) + (pr.length ? `<p><small>Ota-onasi: ${pr.map(esc).join(', ')}</small></p>` : '') : ''}${p.role === 'parent' ? pickList('Farzandlari', 'ch', students(ch), ch) : ''}<p class="err" id="err" role="alert"></p><button class="w1">Saqlash</button></form>
${mine ? '' : D.ask === 'off' ? `<div class="box y" style="margin-top:10px"><b>Rostdan ham o‘chirilsinmi?</b>${esc(p.name)} ilovaga kira olmaydi. Natijalari saqlanadi, keyin qayta yoqish mumkin.<button class="w1" data-a="active" data-k="0" style="margin-top:10px">Ha, o‘chirish</button></div>` : p.active ? '<button class="lk" data-a="askOff">Ilovadan foydalanishini to‘xtatish</button>' : '<button class="go" data-a="active" data-k="1" style="margin-top:10px">Qayta yoqish</button>'}</section>`;
  },
};
const teachers = (sel) => D.people.filter((p) => p.role === 'teacher' && (p.active || p.id === sel)).map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
const students = (keep = []) => D.people.filter((p) => p.role === 'student' && (p.active || keep.includes(p.id)));
const pickList = (t, n, items, on) => `<fieldset><legend>${t}</legend><div class="pick">${items.map((x) => `<label class="ck"><input type="checkbox" name="${n}" value="${x.id}" ${on.includes(x.id) ? 'checked' : ''}>${esc(x.name)}</label>`).join('') || '<p><small>Hozircha ro‘yxat bo‘sh.</small></p>'}</div></fieldset>`;
const picked = (n) => [...document.querySelectorAll(`[name=${n}]:checked`)].map((e) => e.value);
const val = (id) => $(id).value.trim();

// ---------- kirish ----------
async function enter() {
  const s = await session();
  me = s?.user || null; R = null; roles = [];
  if (!me) return go('login');
  roles = await myRoles(me.id);
  if (!roles.length) return go('code');
  R = roles.find((r) => r.id === store.get('rol')) || roles[0];
  return home();
}
async function useCode() {
  const id = await rpc('join_with_code', { p_code: pend });
  pend = ''; store.set('rol', id); await enter(); toast('Tayyor, xush kelibsiz!');
}
let pend = '';
const draftKey = () => 'qoralama-' + D.G.id;
const saveDraft = () => store.set(draftKey(), D.draft);

// Ro'yxatdagi farqni bazaga yozish: yangilarini qo'shish, olib tashlanganini o'chirish
async function sync(table, key, base, was, now) {
  const add = now.filter((x) => !was.includes(x)), del = was.filter((x) => !now.includes(x));
  if (add.length) await ok(sb.from(table).insert(add.map((x) => ({ center_id: R.center_id, ...base, [key]: x }))));
  if (del.length) { let q = sb.from(table).delete().in(key, del); for (const k in base) q = q.eq(k, base[k]); await ok(q); }
}

// ---------- formalar ----------
const F = {
  async code() {
    const c = norm($('code').value); if (!c) return err('Kodni kiriting.');
    const [who] = await rpc('check_code', { p_code: c });
    if (!who) return err('Kod noto‘g‘ri yoki muddati o‘tgan. Markazdan yangi kod so‘rang.');
    pend = c; await go('confirm', { who }, me && roles.length ? 'push' : 'root');
  },
  async signup() {
    const l = cleanLogin($('login').value), p = $('pw').value;
    if (!loginOk(l)) return err('Login 4–30 ta belgi bo‘lsin: lotin harflari, raqam, orasida nuqta yoki pastki chiziq.');
    if (p.length < 8) return err('Parol kamida 8 ta belgi bo‘lsin.');
    await signUp(l, p); await useCode();
  },
  async login() {
    const l = cleanLogin($('login').value), p = $('pw').value;
    if (!l || !p) return err('Login va parolni yozing.');
    if (!loginOk(l)) return err('Login yoki parol noto‘g‘ri.');
    await signIn(l, p); if (pend) await useCode(); else await enter();
  },
  async passwd() {
    const p = $('pw').value; if (p.length < 8) return err('Parol kamida 8 ta belgi bo‘lsin.');
    await ok(sb.auth.updateUser({ password: p })); $('pw').value = ''; toast('Parol almashtirildi.');
  },
  async addPerson() {
    const n = val('nm'), r = $('rl').value; if (n.length < 3) return err('Ism va familiyani yozing.');
    if (r === 'parent' && !picked('ch').length) return err('Kamida bitta farzandini belgilang.');
    const [x] = await rpc('add_person', { p_center: R.center_id, p_role: r, p_name: n, p_groups: picked('gr'), p_children: picked('ch') });
    await go('person', { id: x.id, code: x.code }, 'same');
  },
  async person() {
    const p = D.P[D.id], n = val('nm'); if (n.length < 3) return err('Ism va familiyani yozing.');
    if (n !== p.name) await ok(sb.from('members').update({ name: n }).eq('id', p.id));
    if (p.role === 'student') await sync('group_students', 'group_id', { student_id: p.id }, D.gs.filter((x) => x.student_id === p.id).map((x) => x.group_id), picked('gr'));
    if (p.role === 'parent') await sync('parent_links', 'student_id', { parent_id: p.id }, D.links.filter((x) => x.parent_id === p.id).map((x) => x.student_id), picked('ch'));
    if (p.id === R.id) R.name = n;
    await refresh(); toast('Saqlandi.');
  },
  async addGroup() {
    const n = val('gn'), s = val('gs'), t = $('gt').value; if (!n || !s) return err('Guruh nomi va fanni yozing.'); if (!t) return err('O‘qituvchini tanlang.');
    let sub = D.subjects.find((x) => x.name.toLowerCase() === s.toLowerCase());
    if (!sub) { sub = await ok(sb.from('subjects').insert({ center_id: R.center_id, name: s }).select('id,name').single()); D.subjects.push(sub); }
    const g = await ok(sb.from('groups').insert({ center_id: R.center_id, subject_id: sub.id, teacher_id: t, name: n }).select('id').single());
    const st = picked('st');
    if (st.length) await ok(sb.from('group_students').insert(st.map((x) => ({ center_id: R.center_id, group_id: g.id, student_id: x }))));
    await go('group', { id: g.id }, 'same'); toast('Guruh ochildi.');
  },
  async editGroup() {
    const g = D.groups.find((x) => x.id === D.id), n = val('gn'); if (!n) return err('Guruh nomini yozing.');
    await ok(sb.from('groups').update({ name: n, teacher_id: $('gt').value }).eq('id', g.id));
    await sync('group_students', 'student_id', { group_id: g.id }, D.gs.filter((x) => x.group_id === g.id).map((x) => x.student_id), picked('st'));
    await back(); toast('Saqlandi.');
  },
  async level() {
    const k = D.lv ?? D.s.levels.find((l) => l.group_id === D.gid)?.level; if (!k) return err('Darajani tanlang.');
    const by = roles.find((r) => r.center_id === R.center_id && r.id === R.id);
    await ok(sb.from('levels').insert({ center_id: R.center_id, group_id: D.gid, student_id: D.pid, level: k, note: val('note'), created_by: by.id }));
    D.lv = null; D.note = ''; await refresh(); toast('Saqlandi. Ota-ona ham ko‘radi.');
  },
  addQ() {
    const t = val('qt'), q = val('qq'), o = [0, 1, 2, 3].map((k) => val('o' + k)), c = document.querySelector('[name=ok]:checked');
    if (!t) return err('Mavzuni yozing: zaif joy shu bo‘yicha aniqlanadi.');
    if (!q) return err('Savolni yozing.');
    if (!o[0] || !o[1] || (!o[2] && o[3])) return err('A va B javobni yozing, keyin C va D ni tartib bilan.');
    const f = o.filter(Boolean); if (new Set(f).size < f.length) return err('Bir xil javoblar bor.');
    if (!c || !o[+c.value]) return err('To‘g‘ri javobni belgilang.');
    const known = [...D.G.topicNames, ...D.draft.q.map((x) => x.topic)].find((x) => x.toLowerCase() === t.toLowerCase());
    D.draft.q.push({ topic: known || t, body: q, options: f, correct: +c.value, explanation: val('qw') });
    saveDraft(); draw(); $('qq').focus();
  },
};

// ---------- tugmalar ----------
const A = {
  tab: (k) => go(k), back, retry: () => (R ? refresh() : enter()),
  code: () => go('code'), addCode: () => go('code', {}, 'push'), login: () => go('login'), loginCode: () => go('login'),
  yes: () => (me ? useCode() : go('signup')),
  eye(_, b) { const p = $('pw'), h = p.type === 'password'; p.type = h ? 'text' : 'password'; b.textContent = h ? 'Parolni yashirish' : 'Parolni ko‘rsatish'; },
  async out() { await signOut(); pend = ''; store.del('rol'); for (const k of (() => { try { return Object.keys(localStorage); } catch { return []; } })()) if (/^(javob|qoralama)-/.test(k)) store.del(k); await enter(); },
  role(k) { R = roles[k]; store.set('rol', R.id); return home(); },
  kid: (k) => go('home', { kid: D.kids.find((x) => x.id === k) }), subj(k) { D.gid = k; draw(); },

  async start(k) {
    const aid = await rpc('start_test', { p_test: k });
    const tq = await ok(sb.from('test_questions').select('question_id,position').eq('test_id', k).order('position'));
    const q = await ok(sb.from('questions').select('id,topic_id,body,options').in('id', tq.map((x) => x.question_id)));
    const tp = await ok(sb.from('topics').select('id,name').in('id', [...new Set(q.map((x) => x.topic_id))]));
    const qs = tq.map((x) => q.find((y) => y.id === x.question_id)).map((x) => ({ ...x, topic: tp.find((t) => t.id === x.topic_id)?.name }));
    const ans = store.get('javob-' + aid) || {}, i = Math.max(0, qs.findIndex((x) => ans[x.id] == null));
    await go('test', { aid, qs, ans, i }, 'root');
  },
  pick(k) { D.ans[D.qs[D.i].id] = +k; if (view === 'test') store.set('javob-' + D.aid, D.ans); D.sure = 0; draw(); },
  prev() { if (D.i) { D.i--; D.sure = 0; draw(true); } },
  async next() {
    if (D.i < D.qs.length - 1) { D.i++; return draw(true); }
    const left = D.qs.filter((q) => D.ans[q.id] == null).length;
    if (left && !D.sure) { D.sure = 1; return err(`${left} ta savol javobsiz qoldi. Baribir topshirish uchun yana bir marta bosing.`); }
    if (view === 'practice') return go('practiced', { v: Math.round(100 * D.qs.filter((q) => D.ans[q.id] === q.correct).length / D.qs.length) }, 'same');
    const aid = D.aid;
    try { await rpc('submit_test', { p_attempt: aid, p_answers: D.ans }); } catch (e) { if (!/allaqachon topshirilgan/.test(e.message)) throw e; }
    store.del('javob-' + aid); await go('result', { aid }); toast('Test topshirildi.');
  },
  leave: () => (view === 'practice' ? back() : home()),
  practice: () => go('practice', { qs: D.review.map((r, k) => ({ id: k, body: r.question, options: r.options, correct: r.correct })), ans: {}, i: 0 }, 'push'),
  result: (k) => go('result', { aid: k }, 'push'),

  group: (k) => go('group', { id: k }, 'push'), addGroup: () => go('addGroup', {}, 'push'), editGroup: (k) => go('editGroup', { id: k }, 'push'),
  testInfo: (k) => go('testInfo', { id: k, G: D }, 'push'),
  async closeTest() {
    if (!D.sure) { D.sure = 1; return toast('Test hamma uchun yopiladi. Tasdiqlash uchun yana bir marta bosing.'); }
    await ok(sb.from('tests').update({ closes_at: new Date().toISOString() }).eq('id', D.id)); await back(); toast('Test yopildi.');
  },
  pupil: (k) => go('pupil', { pid: k, gid: D.id, name: D.people.find((p) => p.id === k).name }, 'push'),
  lv(k) { D.lv = +k; D.note = $('note').value; draw(); },
  newTest: () => go('newTest', { G: D, draft: store.get('qoralama-' + D.id) || { t: '', c: '', after: false, q: [] } }, 'push'),
  delQ(k) { D.draft.q.splice(k, 1); saveDraft(); draw(); },
  async sendTest() {
    const d = D.draft;
    if (val('qq')) return err('Yozilgan savolni avval “Savolni qo‘shish” bilan qo‘shing.');
    if (!d.t.trim()) return err('Test nomini yozing.');
    if (!d.q.length) return err('Kamida bitta savol qo‘shing.');
    if (d.c && new Date(d.c) <= new Date()) return err('Topshirish muddati o‘tib ketgan. Kelajakdagi vaqtni tanlang.');
    if (d.after && !d.c) return err('Javoblar keyin ochilishi uchun topshirish muddatini belgilang.');
    await rpc('create_test', { p_group: D.G.id, p_title: d.t.trim(), p_closes: d.c ? new Date(d.c).toISOString() : null, p_after_close: d.after, p_questions: d.q });
    store.del(draftKey()); await back(); toast('Test guruhga yuborildi.');
  },

  addPerson: () => go('addPerson', {}, 'push'), person: (k) => go('person', { id: k }, 'push'), filter(k) { D.f = k; draw(); },
  askCode() { D.ask = 'code'; draw(); }, askOff() { D.ask = 'off'; draw(); },
  async newCode() { const code = await rpc('create_join_code', { p_member: D.id }); await go('person', { id: D.id, code }, 'same'); },
  async copy() { try { await navigator.clipboard.writeText(fmt(D.code)); toast('Kod nusxalandi.'); } catch { toast('Nusxalab bo‘lmadi, qo‘lda yozib oling.'); } },
  async active(k) { await ok(sb.from('members').update({ active: k === '1' }).eq('id', D.id)); await go('person', { id: D.id }, 'same'); toast(k === '1' ? 'Qayta yoqildi.' : 'To‘xtatildi.'); },
};

let busy = false;
async function run(f) {
  if (busy) return;
  busy = true; document.body.classList.add('busy');
  try { await f(); } catch (e) { console.error(e); err(say(e)); } finally { busy = false; document.body.classList.remove('busy'); }
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) run(() => A[b.dataset.a](b.dataset.k, b)); });
document.addEventListener('submit', (e) => { const f = e.target.dataset.f; if (!f) return; e.preventDefault(); if ($('err')) $('err').textContent = ''; run(F[f]); });
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'find') { D.q = t.value; const n = document.createElement('div'); n.innerHTML = V.people(); $('plist').replaceWith(n.querySelector('#plist')); }
  if (t.id === 'rl') document.querySelectorAll('[data-for]').forEach((x) => { x.hidden = x.dataset.for !== t.value; });
  if (t.id === 'note') D.note = t.value;
  if (view === 'newTest' && ['tt', 'tc', 'ta'].includes(t.id)) { D.draft[{ tt: 't', tc: 'c', ta: 'after' }[t.id]] = t.type === 'checkbox' ? t.checked : t.value; saveDraft(); }
});
run(async () => { try { await enter(); } catch (e) { $('v').innerHTML = `<section><p>${esc(say(e))}</p><button class="go" data-a="retry">Qayta urinish</button></section>`; } });
