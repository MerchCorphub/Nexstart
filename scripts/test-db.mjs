// End-to-end database test: runs the real migrations on PGlite (Postgres in WASM) with minimal stand-ins for
// Supabase's auth/storage schemas, then walks the Phase 1 workflow under Row Level Security as different users.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'fs';
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const asSuper = () => db.exec(`reset role; select set_config('request.jwt.claim.sub','',false); select set_config('request.jwt.claim.email','',false);`);
const as = async (u) => { await asSuper(); await db.query(`select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.email',$2,false)`, [u.id, u.email]); await db.exec('set role authenticated'); };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const expectErr = async (fn, re, m) => { try { await fn(); ok(false, m + ' (no error)'); } catch (e) { ok(re.test(e.message), `${m} → "${e.message.slice(0, 80)}"`); } };

await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.email() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.email', true), '') $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
grant usage on schema auth, storage to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
`);
const dir = new URL('../supabase/migrations/', import.meta.url);
for (const f of readdirSync(dir).sort()) { await db.exec(readFileSync(new URL(f, dir), 'utf8')); console.log('migrated', f); }
await db.exec(`grant usage on schema public to anon, authenticated; grant all on all tables in schema public to anon, authenticated; grant all on all sequences in schema public to anon, authenticated; grant select, insert on storage.objects to authenticated;`);

const U = (n, email, meta, confirmed = true) => ({ id: crypto.randomUUID(), email, meta, confirmed, n });
const athlete = U('athlete', 'a@x.test', { account_kind: 'athlete', first_name: 'Ava', last_name: 'Adult', dob: '2001-05-05', primary_sport: 'basketball', level: 'NJCAA', primary_position: 'Point Guard', current_team: 'Lakeside CC', full_name: 'Ava Adult' });
const minor = U('minor', 'm@x.test', { account_kind: 'athlete', first_name: 'Max', last_name: 'Minor', dob: '2011-03-03', primary_sport: 'basketball', guardian_email: 'g@x.test', guardian_name: 'Gia' });
const guardian = U('guardian', 'g@x.test', { account_kind: 'guardian', full_name: 'Gia' });
const an1 = U('analyst1', 'x@x.test', { account_kind: 'guardian' }), an2 = U('analyst2', 'y@x.test', { account_kind: 'guardian' }), admin = U('admin', 'z@x.test', { account_kind: 'guardian' });
const ins = (u) => db.query('insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1,$2,$3,$4)', [u.id, u.email, u.meta, u.confirmed ? new Date() : null]);
for (const u of [athlete, minor, guardian, an1, an2, admin]) await ins(u);

console.log('\nRegistration & age eligibility');
await expectErr(() => ins(U('kid', 'k@x.test', { account_kind: 'athlete', dob: '2016-01-01', first_name: 'K' })), /13 and older/, 'under-13 signup rejected');
await expectErr(() => ins(U('m2', 'm2@x.test', { account_kind: 'athlete', dob: '2012-01-01', first_name: 'K' })), /guardian email/, 'minor without guardian email rejected');
ok((await q(`select status from athletes where id=$1`, [minor.id]))[0].status === 'pending_consent', 'minor account starts pending consent');
ok((await q(`select status from athletes where id=$1`, [athlete.id]))[0].status === 'active', 'adult account active');
await db.query(`insert into user_roles(user_id, role) values ($1,'analyst'),($2,'analyst'),($3,'admin')`, [an1.id, an2.id, admin.id]);
await db.query(`insert into analysts(id, display_name, sports, approved) values ($1,'Analyst One','{basketball}',true),($2,'Analyst Two','{basketball}',true)`, [an1.id, an2.id]);
await db.query(`insert into analyst_conflicts(analyst_id, program) values ($1,'Lakeside')`, [an2.id]);
const pkgs = Object.fromEntries((await q('select code, id from assessment_packages')).map((r) => [r.code, r.id]));

console.log('\nGuardian consent');
await as(minor);
await expectErr(() => q('select create_assessment_case($1,$2)', [minor.id, pkgs.program_match]), /Guardian consent is required/, 'minor cannot bypass guardian consent');
await expectErr(() => q(`update athletes set status='active' where id=$1 returning status`, [minor.id]).then((r) => { if (r[0]?.status === 'active') throw new Error('bypassed'); throw new Error('guarded'); }), /guarded/, 'minor cannot self-activate via update');
const consentId = (await q(`select id from guardian_consents where athlete_id=$1`, [minor.id]))[0].id;
await expectErr(() => q('select approve_guardian_consent($1)', [consentId]), /guardian account/, 'athlete cannot approve own consent');
await as(guardian);
await q('select approve_guardian_consent($1)', [consentId]);
await asSuper();
ok((await q(`select status from athletes where id=$1`, [minor.id]))[0].status === 'active', 'guardian approval activates minor');

console.log('\nPurchase, questionnaire, film, payment');
await as(athlete);
const kase = (await q('select * from create_assessment_case($1,$2)', [athlete.id, pkgs.program_match]))[0];
ok(kase.status === 'draft' && kase.price_cents === 19900, `case ${kase.case_number} created at $199`);
await expectErr(() => q('select submit_case_for_payment($1)', [kase.id]), /required question/, 'cannot submit with unanswered questions');
const req = await q(`select key, type, options from questionnaire_questions where template_id=$1 and required`, [kase.template_id]);
const answers = Object.fromEntries(req.map((r) => [r.key, r.type === 'multiselect' ? [r.options[0]] : r.type === 'select' ? r.options[0] : r.type === 'number' ? '5' : 'answer']));
const upd = await q(`update questionnaire_responses set answers=$2 where case_id=$1 returning case_id`, [kase.id, answers]);
ok(upd.length === 1, 'questionnaire saved (draft save/resume)');
await expectErr(() => q('select submit_case_for_payment($1)', [kase.id]), /video/, 'cannot submit without required film');
await expectErr(() => q(`insert into film_submissions(case_id, athlete_id, opponent, source, url, authorized) values ($1,$2,'X','link','https://v',false)`, [kase.id, athlete.id]), /policy|check/, 'unauthorized footage rejected');
await q(`insert into film_submissions(case_id, athlete_id, opponent, source, url, authorized) values ($1,$2,'Riverside','link','https://v',true)`, [kase.id, athlete.id]);
await expectErr(() => q(`insert into film_submissions(case_id, athlete_id, opponent, source, url, authorized) values ($1,$2,'Extra','link','https://v',true)`, [kase.id, athlete.id]), /policy/, 'film limit per package enforced');
await q('select submit_case_for_payment($1)', [kase.id]); console.log('    status after submit:', (await q('select status from assessment_cases where id=$1',[kase.id]))[0]?.status);
await expectErr(() => q(`update assessment_cases set status='submitted' where id=$1 returning id`, [kase.id]).then((r) => { throw new Error(r.length ? 'updated' : 'blocked'); }), /blocked/, 'client cannot set case status directly');
const pay = (await q('select * from simulate_payment($1)', [kase.id]))[0];
ok(pay.status === 'paid' && pay.amount_cents === 19900, `simulated payment ${pay.receipt_no}`);
ok((await q('select status from assessment_cases where id=$1', [kase.id]))[0].status === 'submitted', 'case submitted after payment');

console.log('\nAuthorization isolation');
await as(an1); ok((await q('select id from assessment_cases')).length === 0, 'analyst sees no unassigned cases');
await as(minor); ok((await q('select id from assessment_cases where id=$1', [kase.id])).length === 0, 'other athlete cannot read case');
ok((await q('select id from athletes where id=$1', [athlete.id])).length === 0, 'other athlete cannot read athlete profile');
ok((await q('select id from payments')).length === 0, 'other athlete cannot read payments');
await asSuper(); await db.exec('set role anon');
ok((await q('select id from assessment_packages')).length === 4, 'public can read pricing');
ok((await q('select id from athletes')).length === 0, 'anonymous cannot read athletes');

console.log('\nAssignment & analyst workflow');
await as(an1); await expectErr(() => q('select assign_analyst($1,$2)', [kase.id, an1.id]), /Administrator/, 'analyst cannot self-assign');
await as(admin);
await expectErr(() => q('select assign_analyst($1,$2)', [kase.id, an2.id]), /Conflict of interest/, 'conflicted analyst blocked');
await q('select assign_analyst($1,$2)', [kase.id, an1.id]);
await as(an2); ok((await q('select id from assessment_cases where id=$1', [kase.id])).length === 0, 'unassigned analyst still cannot access case');
await expectErr(() => q('select start_review($1)', [kase.id]), /assigned analyst/, 'unassigned analyst cannot start review');
await as(an1); ok((await q('select id from assessment_cases where id=$1', [kase.id])).length === 1, 'assigned analyst can access case');
await q('select start_review($1)', [kase.id]);
const wv = (await q(`select id from scoring_weight_versions where active`))[0].id;
const scores = [['offense', 80], ['defense', null], ['position', 80], ['role', 80], ['readiness', 80], ['coaching', 80], ['development', 80]].map(([key, score]) => ({ key, score, not_assessed: score == null, confidence: score == null ? null : 'medium', notes: 'evidence 12:42' }));
await q('select save_report_draft($1,$2)', [kase.id, { weight_version_id: wv, recommendations: ['DEVELOP'], sections: { findings: 'f', next_steps: 'n', limitations: 'l' }, film_eval: {}, scores }]);
await as(athlete); ok((await q('select id from assessment_reports')).length === 0, 'athlete cannot see draft report');
await as(an1); await q('select submit_report($1)', [kase.id]);
const rep = (await q('select overall, coverage, classification, status, version from assessment_reports where case_id=$1', [kase.id]))[0];
ok(Number(rep.overall) === 80 && Number(rep.coverage) === 85, `overall ${rep.overall} with defense not assessed (coverage ${rep.coverage}%) — not scored as zero`);
ok(rep.status === 'submitted' && rep.version === 1, 'report submitted as v1 (version snapshot)');
await expectErr(() => q('select save_report_draft($1,$2)', [kase.id, { weight_version_id: wv, scores: [] }]), /locked/, 'report locked during quality review');

console.log('\nQuality review & publication');
await as(an1); await expectErr(() => q(`select review_report($1,'approve','')`, [kase.id]), /Administrator/, 'analyst cannot approve own report');
await as(admin); await expectErr(() => q(`select review_report($1,'revise','')`, [kase.id]), /revising/, 'revision requires notes');
await q(`select review_report($1,'revise','Add timestamps')`, [kase.id]);
await as(an1); await q('select save_report_draft($1,$2)', [kase.id, { weight_version_id: wv, recommendations: ['DEVELOP', 'EXPLORE'], sections: { findings: 'f2', next_steps: 'n', limitations: 'l' }, film_eval: {}, scores }]); await q('select submit_report($1)', [kase.id]);
await as(admin); await q(`select review_report($1,'approve','ok')`, [kase.id]);
await as(athlete);
const pub = await q('select overall, recommendations, version from assessment_reports where case_id=$1', [kase.id]);
ok(pub.length === 1 && pub[0].version === 2, 'athlete sees published v2 report');
ok((await q('select id from report_reviews')).length === 0, 'athlete cannot read reviewer notes');
ok((await q('select id from evaluation_scores')).length === 7, 'athlete sees category scores of published report');
ok((await q('select id from notifications where title like $1', ['%report is ready%'])).length === 1, 'athlete notified (no findings in preview)');
await q('select mark_report_viewed($1)', [kase.id]);
await as(guardian); ok((await q('select id from assessment_cases where id=$1', [kase.id])).length === 0, 'unlinked guardian cannot see case');
await asSuper();
const hist = await q('select to_status from case_status_history where case_id=$1 order by seq', [kase.id]);
ok(hist.length >= 10, `timestamped status history: ${hist.map((h) => h.to_status).join(' → ')}`);

console.log('\nAdmin configuration');
await as(admin);
await expectErr(() => q(`select publish_weights('basketball', '{"offense":50,"defense":40}'::jsonb, '[]'::jsonb, 70)`), /must equal exactly 100/, 'weights must total 100%');
await q(`update assessment_packages set price_cents=24900 where code='program_match'`);
await asSuper(); ok((await q(`select price_cents from assessment_packages where code='program_match'`))[0].price_cents === 24900, 'admin price change applied without code');
await as(athlete); ok((await q(`update assessment_packages set price_cents=1 where code='program_match' returning id`)).length === 0, 'athlete cannot change prices');
await as(admin); await expectErr(() => q(`select set_user_roles($1, '{admin}')`, [an1.id]), /super administrator/, 'admin cannot grant admin role (super admin only)');
await as(athlete);
await q(`update athletes set achievements='[{"id":"1","title":"MVP","year":"2024","verified":true}]' where id=$1`, [athlete.id]);
await asSuper(); ok((await q(`select achievements->0->>'verified' v from athletes where id=$1`, [athlete.id]))[0].v === 'false', 'athlete cannot self-verify achievements');
ok((await q('select count(*)::int n from audit_logs'))[0].n > 3, 'audit log entries recorded');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
