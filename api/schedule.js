// Serverless fallback proxy for the ESPN public NFL scoreboard (used if the browser can't reach ESPN directly).
// GET /api/schedule[?dates=YYYYMMDD or YYYYMMDD-YYYYMMDD]
module.exports = async function handler(req, res) {
  try {
    var q = (req.query && req.query.dates) || '';
    var url = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
    if (/^\d{8}(-\d{8})?$/.test(q)) url += '?dates=' + q;
    var r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; betting-splits-dash/1.0)', accept: 'application/json' } });
    if (!r.ok) { res.statusCode = 502; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ error: 'ESPN returned HTTP ' + r.status })); }
    var body = await r.text();
    res.statusCode = 200;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=60, stale-while-revalidate=120');
    res.setHeader('x-source', 'site.api.espn.com');
    res.end(body);
  } catch (e) {
    res.statusCode = 502; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ error: String(e && e.message || e) }));
  }
};
