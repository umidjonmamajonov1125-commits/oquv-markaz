import { URL_, KEY, LOGIN_DOMAIN } from './config.js';
export const sb = window.supabase.createClient(URL_, KEY, { auth: { detectSessionInUrl: false } });

const TXT = [
  [/invalid login credentials/i, 'Login yoki parol noto‘g‘ri.'],
  [/already registered|already been registered/i, 'Bu login band. Boshqasini tanlang.'],
  [/password should|weak.?password|pwned|leaked/i, 'Parol juda oson. Harf va raqam aralash, kamida 8 ta belgi yozing.'],
  [/rate limit|too many/i, 'Juda ko‘p urinish bo‘ldi. Bir necha daqiqadan keyin qayta urining.'],
  [/email not confirmed/i, 'Akkaunt hali tasdiqlanmagan. Ilova egasiga ayting: “Confirm email” sozlamasi yoqiq qolgan.'],
  [/failed to fetch|network|load failed/i, 'Internet bilan aloqa yo‘q. Tekshirib, qayta urining.'],
  [/duplicate key/i, 'Bunday yozuv allaqachon bor.'],
  [/row-level security|permission denied/i, 'Bu amalga ruxsatingiz yo‘q.'],
  [/jwt expired|refresh token/i, 'Kirish muddati tugagan. Qayta kiring.'],
];
const OWN = /^(Kod |Avval |Bu test|Test |Testda |Urinish |Javoblar |Ruxsat |Guruh |Savollar )/;
export const say = (e) => {
  const m = String(e?.message || e || '');
  return TXT.find(([r]) => r.test(m))?.[1] || (OWN.test(m) ? m + '.' : 'Kutilmagan xato yuz berdi. Qayta urining.');
};
export const ok = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
// Server bir so'rovda 1000 qatorgacha beradi: hammasini bo'lib-bo'lib olamiz
export const all = async (make) => {
  const out = [];
  for (let i = 0; ; i += 1000) { const d = await ok(make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; }
};
export const rpc = (f, a) => ok(sb.rpc(f, a));
const mail = (l) => l + '@' + LOGIN_DOMAIN;
export const cleanLogin = (l) => l.trim().toLowerCase();
export const loginOk = (l) => l.length >= 4 && l.length <= 30 && /^[a-z0-9]+([._][a-z0-9]+)*$/.test(l);

export const signIn = (l, password) => ok(sb.auth.signInWithPassword({ email: mail(l), password }));
export const signUp = async (l, password) => {
  const d = await ok(sb.auth.signUp({ email: mail(l), password }));
  if (!d.session) throw new Error('email not confirmed');
};
export const signOut = () => sb.auth.signOut({ scope: 'local' });
export const session = async () => (await sb.auth.getSession()).data.session;

export const myRoles = async (uid) =>
  ok(sb.from('members').select('id,center_id,role,name,centers(name)').eq('user_id', uid).eq('active', true).order('created_at'));

const by = (rows, k = 'id') => Object.fromEntries(rows.map((r) => [r[k], r]));

// Bitta o'quvchi haqida hammasi. O'quvchining o'zi, ota-onasi va o'qituvchisi uchun bir xil:
// kim nimani ko'rishini server hal qiladi.
export async function student(id) {
  const [gs, attempts, topicRes, levels] = await Promise.all([
    ok(sb.from('group_students').select('group_id').eq('student_id', id)),
    all(() => sb.from('attempts').select('id,test_id,group_id,finished_at,score').eq('student_id', id).order('started_at', { ascending: false }).order('id')),
    all(() => sb.from('topic_results').select('group_id,topic_id,total,correct').eq('student_id', id).order('topic_id').order('group_id')),
    ok(sb.from('levels').select('group_id,level,note,created_at').eq('student_id', id).order('created_at', { ascending: false }).limit(200)),
  ]);
  const ids = [...new Set([...gs.map((g) => g.group_id), ...attempts.map((a) => a.group_id)])];
  if (!ids.length) return { groups: [], attempts, tests: {}, levels };
  const [groups, tests, subjects, topics] = await Promise.all([
    ok(sb.from('groups').select('id,name,subject_id').in('id', ids).order('name')),
    all(() => sb.from('tests').select('id,group_id,title,opens_at,closes_at').in('group_id', ids).order('opens_at', { ascending: false }).order('id')),
    ok(sb.from('subjects').select('id,name')),
    all(() => sb.from('topics').select('id,name').order('id')),
  ]);
  const S = by(subjects), T = by(topics);
  return {
    groups: groups.map((g) => ({ ...g, now: gs.some((x) => x.group_id === g.id), subject: S[g.subject_id]?.name || '',
      topics: topicRes.filter((x) => x.group_id === g.id).map((x) => ({ name: T[x.topic_id]?.name || '', v: Math.round(100 * x.correct / x.total) })).sort((a, b) => a.v - b.v) })),
    attempts, tests: by(tests), levels,
  };
}

export async function group(id) {
  const [g, gs, tests, attempts, tr] = await Promise.all([
    ok(sb.from('groups').select('id,name,subject_id,center_id,teacher_id').eq('id', id).single()),
    ok(sb.from('group_students').select('student_id').eq('group_id', id)),
    all(() => sb.from('tests').select('id,title,opens_at,closes_at,answers_after_close').eq('group_id', id).order('opens_at', { ascending: false }).order('id')),
    all(() => sb.from('attempts').select('id,test_id,student_id,finished_at,score').eq('group_id', id).order('id')),
    all(() => sb.from('topic_results').select('topic_id,total,correct').eq('group_id', id).order('topic_id').order('student_id')),
  ]);
  const ids = gs.map((x) => x.student_id);
  const [people, subject, topics] = await Promise.all([
    ids.length ? ok(sb.from('members').select('id,name,active').in('id', ids).order('name')) : [],
    ok(sb.from('subjects').select('name').eq('id', g.subject_id).single()),
    all(() => sb.from('topics').select('id,name').eq('subject_id', g.subject_id).order('name').order('id')),
  ]);
  const sum = {};
  for (const r of tr) { const s = (sum[r.topic_id] ??= [0, 0]); s[0] += r.correct; s[1] += r.total; }
  return { ...g, subject: subject.name, people, tests, attempts, topicNames: topics.map((t) => t.name),
    topics: topics.filter((t) => sum[t.id]).map((t) => ({ name: t.name, v: Math.round(100 * sum[t.id][0] / sum[t.id][1]) })).sort((a, b) => a.v - b.v) };
}

export async function center(id) {
  const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0);
  const c = (t, cols, o) => all(() => { let q = sb.from(t).select(cols).eq('center_id', id); for (const k of o) q = q.order(k); return q; });
  const [people, subjects, groups, gs, links, attempts] = await Promise.all([
    c('members', 'id,name,role,active,user_id', ['name', 'id']), c('subjects', 'id,name', ['name', 'id']),
    c('groups', 'id,name,subject_id,teacher_id', ['name', 'id']), c('group_students', 'group_id,student_id', ['group_id', 'student_id']),
    c('parent_links', 'parent_id,student_id', ['parent_id', 'student_id']),
    all(() => sb.from('attempts').select('group_id,score').eq('center_id', id).gte('finished_at', since.toISOString()).order('id')),
  ]);
  return { people, subjects, groups, gs, links, attempts, P: by(people), S: by(subjects) };
}
