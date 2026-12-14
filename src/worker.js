// API：GET/PUT /api/data?k=steps|history 讀取或整份覆蓋（steps＝流程步驟，history＝執行歷史）。網頁本體由 public/ 提供。
// 登入由 Cloudflare Access 負責；Access 驗證通過的請求才會帶 email 標頭。
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    // shortcut: 只檢查 Access 標頭存在，沒驗 JWT 簽章；Access 一定要保持開啟
    if (!req.headers.get('cf-access-authenticated-user-email')) return new Response('未登入', { status: 401 });

    if (url.pathname === '/api/runs') return runs(env);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS store (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
    const k = url.searchParams.get('k') || 'steps';
    if (!['steps', 'history'].includes(k)) return new Response('不支援', { status: 400 });
    if (req.method === 'GET') {
      const row = await env.DB.prepare('SELECT v FROM store WHERE k=?').bind(k).first();
      return Response.json(row ? JSON.parse(row.v) : []);
    }
    if (req.method === 'PUT') {
      const body = await req.text();
      if (!Array.isArray(JSON.parse(body))) return new Response('格式錯誤', { status: 400 });
      await env.DB.prepare("INSERT INTO store (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, body).run();
      return new Response(null, { status: 204 });
    }
    return new Response('不支援', { status: 405 });
  },
};

// 直接讀 GitHub Actions 的執行紀錄：每次執行與每個步驟的開始、結束時間
async function runs(env) {
  if (!env.GH_TOKEN) return new Response('尚未設定 GH_TOKEN', { status: 501 });
  const gh = path => fetch('https://api.github.com/' + path, {
    headers: { Authorization: 'Bearer ' + env.GH_TOKEN, 'User-Agent': 'ai-workflow', Accept: 'application/vnd.github+json' },
  }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });
  const out = [];
  // AUTO_REPOS 格式：「流程名稱=owner/repo」，多個用逗號分隔
  for (const item of (env.AUTO_REPOS || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const [flow, repo] = item.includes('=') ? item.split('=').map(s => s.trim()) : ['', item];
    const { workflow_runs } = await gh(`repos/${repo}/actions/runs?per_page=14`);
    // 跨流程交接：讀今天那期晨報的 outfitSource（穿搭素材是否為當日版本）。需要 token 有 Contents 讀取權限
    const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
    const source = await gh(`repos/${repo}/contents/issues/${today}.json`)
      .then(f => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\n/g, '')), c => c.charCodeAt(0)))).outfitSource || null)
      .catch(() => null);
    for (const r of workflow_runs) {
      const { jobs } = await gh(`repos/${repo}/actions/runs/${r.id}/jobs`);
      out.push({
        repo, flow, name: r.name, url: r.html_url, start: r.run_started_at, end: r.updated_at,
        status: r.status, result: r.conclusion, source: r === workflow_runs[0] ? source : null,
        steps: jobs.flatMap(j => j.steps || []).map(s => ({ name: s.name, start: s.started_at, end: s.completed_at, result: s.conclusion })),
      });
    }
  }
  return Response.json(out.sort((a, b) => b.start.localeCompare(a.start)));
}
