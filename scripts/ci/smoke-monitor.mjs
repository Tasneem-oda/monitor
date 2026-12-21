#!/usr/bin/env node
// اختبارات الدخان للمونيتور بعد النشر (GitHub Pages). قراءة بس — مابيسجلش دخول ومابيكتبش أي حاجة.
// node scripts/ci/smoke-monitor.mjs --url https://tasneem-oda.github.io/monitor/ [--wait 300 --expect-sha <commit>]
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = String(arg('--url', 'https://tasneem-oda.github.io/monitor/')).replace(/\/?$/, '/');
const WAIT = Number(arg('--wait', '0'));
const fails = [];
const ok = (m) => console.log('✅ ' + m);
const bad = (m) => { fails.push(m); console.log('❌ ' + m); };
const get = async (u, opt = {}) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), 20000); try { return await fetch(u, { ...opt, signal: c.signal, headers: { 'user-agent': 'tm-monitor-smoke/1', ...(opt.headers || {}) } }); } finally { clearTimeout(t); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 0) GitHub Pages بياخد دقيقة أو اتنين: نستنى لحد ما config.js المنشور يطابق اللي في المستودع
const localCfg = readFileSync('config.js', 'utf8');
const t0 = Date.now();
let liveCfg = '';
for (;;) {
    try { const r = await get(BASE + 'config.js?smoke=' + Date.now()); liveCfg = r.status === 200 ? await r.text() : ''; } catch { liveCfg = ''; }
    if (liveCfg.trim() === localCfg.trim() || Date.now() - t0 > WAIT * 1000) break;
    console.log('… النسخة المنشورة لسه مش زي المستودع'); await sleep(20000);
}
liveCfg.trim() === localCfg.trim() ? ok('config.js المنشور = اللي في المستودع') : (WAIT ? bad('config.js المنشور مختلف عن المستودع (النشر ماخلصش؟)') : console.log('⚠️ config.js المنشور مختلف عن المستودع'));

// 1) الصفحة + كل السكربتات + noindex
let html = '';
try { const r = await get(BASE); html = await r.text(); r.status === 200 ? ok('الصفحة 200') : bad(`الصفحة ${r.status}`); } catch (e) { bad('الصفحة مابتردش ' + e.name); }
/<meta[^>]+name="robots"[^>]+noindex/i.test(html) ? ok('noindex موجود (المونيتور مش هيظهر في جوجل)') : bad('المونيتور من غير noindex');
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    const u = new URL(m[1], BASE).toString();
    try { const r = await get(u, { method: 'GET' }); r.status === 200 ? ok(`سكربت ${m[1]}`) : bad(`سكربت ${m[1]} رجّع ${r.status}`); } catch (e) { bad(`سكربت ${m[1]}: ${e.name}`); }
}

// 2) ملفات التشغيل مخفية
for (const p of ['scripts/ci/check-monitor.mjs', 'ops/MONITOR_CONTRACT.html', 'ops/MONITOR_CONTRACT.md', '.env.example', '.github/workflows/monitor-ci.yml', 'ARCHITECTURE.html', 'AGENTS.html', 'docs/ADR/001-baseline.html']) {
    try { const r = await get(BASE + p); r.status === 404 ? ok(`${p} مخفي`) : bad(`${p} متاح (${r.status})`); } catch (e) { bad(`${p}: ${e.name}`); }
}

// 3) الصلاحيات: كل endpoint في config.js لازم يرفض من غير تسجيل دخول (أدمن بس)
const sb = { window: {} };
vm.runInNewContext(localCfg, sb);
const cfg = sb.window.TM_DASH_CONFIG || {};
for (const [k, v] of Object.entries(cfg).filter(([k]) => /ENDPOINT$/.test(k))) {
    try {
        const r = await get(v, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://tasneem-oda.github.io' }, body: '{}' });
        r.status === 401 || r.status === 403 ? ok(`🔒 ${k} بيرفض من غير تسجيل (${r.status})`) : bad(`🔓 ${k} (${v}) رجّع ${r.status} من غير تسجيل`);
    } catch (e) { bad(`${k}: ${e.name}`); }
}
console.log(fails.length ? `\n❌ ${fails.length} فحص فشل` : '\n✅ كل اختبارات المونيتور عدّت');
process.exit(fails.length ? 1 : 0);
