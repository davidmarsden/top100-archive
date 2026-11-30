// The in-game newsfeed for the weekly round-up (Supabase RPC public_round_newsfeed):
// managers' own posts and transfer-market headlines, at most the last 21 days.
// ?since=<ISO date> (default: the last 8 days), ?world=regen for Top 100 Regen.
// Needs SUPABASE_URL and SUPABASE_ANON_KEY: the public browser credentials.
const envValue = (...keys) =>
  keys.map((key) => (process.env[key] || '').trim().replace(/^['"]|['"]$/g, '').trim()).find(Boolean) || '';

const SUPABASE_URL = envValue('SUPABASE_URL', 'REACT_APP_SUPABASE_URL').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = envValue('SUPABASE_ANON_KEY', 'REACT_APP_SUPABASE_ANON_KEY');
const WORLDS = new Set(['top-100', 'regen']);

const headers = (cache) => ({
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': cache,
  'Netlify-Vary': 'query=world|since',
});

exports.handler = async (event) => {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { statusCode: 200, headers: headers('no-store'), body: JSON.stringify({ items: [], configured: false }) };
  }
  const query = event?.queryStringParameters || {};
  const world = WORLDS.has(String(query.world || '').trim()) ? String(query.world).trim() : 'top-100';
  const since = Date.parse(String(query.since || '')) ? new Date(Date.parse(query.since)).toISOString() : null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_round_newsfeed`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_world_slug: world, p_since: since }),
    });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const items = await res.json();
    return { statusCode: 200, headers: headers('public, max-age=60, s-maxage=300'), body: JSON.stringify({ items, configured: true }) };
  } catch (error) {
    console.error(`round-news: ${error.message}`);
    return { statusCode: 502, headers: headers('no-store'), body: JSON.stringify({ items: [], error: error.message }) };
  }
};
