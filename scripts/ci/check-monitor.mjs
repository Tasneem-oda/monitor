#!/usr/bin/env node
// فحوصات فرع المونيتور قبل الدمج — مستقلة تمامًا عن فرع البرنامج.
// node scripts/ci/check-monitor.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
const read = (f) => readFileSync(f, 'utf8');
const fails = [];
const ok = (m) => console.log('✅ ' + m);
const bad = (m) => { fails.push(m); console.log('❌ ' + m); };
const N8N_HOST = 'vmi3639126.contaboserver.net';
// العقد: المونيتور مسموحله يكلم الـ endpoints دي بس (كلها بتشيك app_admins في n8n/قاعدة البيانات)
const ALLOWED_EP = /^\/webhook\/(owner-[a-z-]+|academy|payment-request)$/;

// 1) صياغة كل ملفات JS + السكربتات المكتوبة جوه index.html
const js = files.filter((f) => f.endsWith('.js') && !f.startsWith('scripts/'));
const errs = js.filter((f) => spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }).status !== 0);
const dir = mkdtempSync(join(tmpdir(), 'tmm-'));
let inline = 0;
for (const h of files.filter((f) => f.endsWith('.html'))) {
    [...read(h).matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)].forEach((m, i) => {
        if (/type=["'](?!text\/javascript|module)/i.test(m[1])) return;   // JSON-LD وغيره
        const p = join(dir, `inline-${h.replace(/\W/g, '_')}-${i}.${/module/.test(m[1]) ? 'mjs' : 'js'}`);
        writeFileSync(p, m[2]); inline++;
        if (spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' }).status !== 0) errs.push(`${h} <script #${i}>`);
    });
}
errs.length ? bad(`أخطاء صياغة: ${errs.join(', ')}`) : ok(`صياغة ${js.length} ملف JS + ${inline} سكربت جوه الصفحات سليمة`);

// 2) كل <script src> محلي موجود
const miss = [];
for (const h of files.filter((f) => f.endsWith('.html'))) for (const m of read(h).matchAll(/<script[^>]+src="(?!https?:)([^"?#]+)/g)) if (!existsSync(m[1])) miss.push(`${h} → ${m[1]}`);
miss.length ? bad(`سكربتات متنادية ومش موجودة: ${miss.join(', ')}`) : ok('كل السكربتات المحلية موجودة');

// 3) config.js: كل الروابط على n8n نفسه ومن قايمة العقد، والمفتاح anon
const sandbox = { window: {} };
try { vm.runInNewContext(read('config.js'), sandbox, { timeout: 1000 }); } catch (e) { bad('config.js مش بيشتغل: ' + e.message); }
const cfg = sandbox.window.TM_DASH_CONFIG || {};
const epBad = [];
for (const [k, v] of Object.entries(cfg)) {
    if (!/ENDPOINT$/.test(k)) continue;
    let u; try { u = new URL(v); } catch { epBad.push(`${k}: رابط غلط`); continue; }
    if (u.protocol !== 'https:' || u.host !== N8N_HOST || !ALLOWED_EP.test(u.pathname)) epBad.push(`${k}=${v}`);
}
const role = (() => { try { return JSON.parse(Buffer.from(String(cfg.SUPABASE_ANON_KEY).split('.')[1], 'base64url')).role; } catch { return '?'; } })();
if (role !== 'anon') epBad.push(`SUPABASE_ANON_KEY دوره ${role} مش anon`);
if (!/^https:\/\//.test(cfg.APP_URL || '')) epBad.push('APP_URL لازم https');
epBad.length ? bad(`config.js خارج العقد: ${epBad.join(' | ')}`) : ok(`config.js: ${Object.keys(cfg).filter((k) => /ENDPOINT$/.test(k)).length} endpoint كلها owner-*/academy/payment-request على n8n، والمفتاح anon`);

// 4) العزل: مفيش ملفات أو كود أو endpoints خاصة بالبرنامج
const APP_FILES = /^(js\/|css\/|s\/|sw\.js$|OneSignalSDKWorker\.js$|manifest\.json$|worker\.js$|wrangler\.jsonc$|_headers$|\.assetsignore$|sitemap\.xml$|robots\.txt$|(students|schedule|lesson|dashboard|signup|login|subscription|settings|books|reader|groups?|mushaf|learn)\.html$)/;
const appFiles = files.filter((f) => APP_FILES.test(f));
const APP_EP = /webhook\/(get-|create-|update-|delete-|save-|start-lesson|finalize-lesson|plan-gate|student-|book-|bootstrap-session|initialize-teacher|check-subscription|track-events|ai-chat|copilot)/;
const appRefs = [];
for (const f of files.filter((x) => /\.(html|js)$/.test(x) && !x.startsWith('scripts/'))) {
    const t = read(f);
    if (APP_EP.test(t)) appRefs.push(`${f}: endpoint خاص بالبرنامج`);
    if (/from\s+['"]\.{0,2}\/?js\/|import\(['"][^'"]*\/js\//.test(t)) appRefs.push(`${f}: import من كود البرنامج`);
    if (/service_role|sb_secret_/.test(t)) appRefs.push(`${f}: مفتاح مش anon`);
}
appFiles.length || appRefs.length ? bad(`عزل: ${[...appFiles, ...appRefs].join(' | ')}`) : ok('عزل: مفيش ملفات أو endpoints أو imports من فرع البرنامج');

// 5) حماية تصدير CSV من حقن الصيغ (=, +, @ ...) لسه موجودة
const csvFiles = ['index.html', 'billing.js'].filter(existsSync);
const csvLost = csvFiles.filter((f) => !/\[=\+@\\t\\r\]|=\+@/.test(read(f)));
csvLost.length ? bad(`حماية CSV اتشالت من: ${csvLost.join(', ')}`) : ok('تصدير CSV محمي من حقن الصيغ');

// 6) ملفات التشغيل مش بتتنشر على GitHub Pages
let jk = ''; try { jk = read('_config.yml'); } catch { /* */ }
['scripts', 'ops', 'docs', 'ARCHITECTURE\\.md', 'AGENTS\\.md', 'CLAUDE\\.md'].every((x) => new RegExp(`^\\s*-\\s*${x}\\s*$`, 'm').test(jk)) ? ok('_config.yml بيمنع نشر scripts و ops والتوثيق') : bad('_config.yml ناقصه exclude لـ scripts/ops/docs/ملفات التوثيق');
const envT = files.filter((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example'));
envT.length ? bad(`ملفات env متتبعة: ${envT.join(', ')}`) : ok('مفيش ملفات .env متتبعة');

if (fails.length) { console.log(`\n${fails.length} فحص فشل.`); process.exit(1); }
console.log('\nكل فحوصات المونيتور عدّت.');
