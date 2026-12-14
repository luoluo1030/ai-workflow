// API：GET /api/data 讀取全部步驟，PUT /api/data 整份覆蓋。網頁本體由 public/ 提供。
// 登入由 Cloudflare Access 負責；Access 驗證通過的請求才會帶 email 標頭。
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/data') return env.ASSETS.fetch(req);
    // shortcut: 只檢查 Access 標頭存在，沒驗 JWT 簽章；Access 一定要保持開啟
    if (!req.headers.get('cf-access-authenticated-user-email')) return new Response('未登入', { status: 401 });

    await env.DB.prepare('CREATE TABLE IF NOT EXISTS store (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
    if (req.method === 'GET') {
      const row = await env.DB.prepare("SELECT v FROM store WHERE k='steps'").first();
      return Response.json(row ? JSON.parse(row.v) : []);
    }
    if (req.method === 'PUT') {
      const body = await req.text();
      if (!Array.isArray(JSON.parse(body))) return new Response('格式錯誤', { status: 400 });
      await env.DB.prepare("INSERT INTO store (k, v) VALUES ('steps', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(body).run();
      return new Response(null, { status: 204 });
    }
    return new Response('不支援', { status: 405 });
  },
};
