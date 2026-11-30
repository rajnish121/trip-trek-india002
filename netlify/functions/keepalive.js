// Runs twice a day (see netlify.toml). Makes a few tiny reads so the free Supabase project never looks inactive and gets auto-paused.
// Also reachable at /.netlify/functions/keepalive to check that the database connection works.
const { sb } = require('./_lib');

exports.handler = async () => {
  const out = {};
  for (const t of ['bookings', 'profiles', 'subscribers']) {
    try { const r = await sb(t + '?select=id&limit=1'); out[t] = Array.isArray(r) ? 'ok' : 'ok'; }
    catch (e) { out[t] = 'error: ' + String(e.message || e).slice(0, 120); console.error('keepalive', t, e); }
  }
  console.log('keepalive', JSON.stringify(out));
  const bad = Object.values(out).some((v) => v !== 'ok');
  return { statusCode: bad ? 500 : 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify({ ok: !bad, at: new Date().toISOString(), tables: out }) };
};
