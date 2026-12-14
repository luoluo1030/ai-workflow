# 多 AI 協作工作流紀錄

記錄每一步由哪個 AI 或網站負責、做了什麼、花多久、產出什麼、交給誰。

- 部署在 Cloudflare Workers：網頁在 `public/`，API 在 `src/worker.js`，資料存在 D1。
- 登入由 Cloudflare Access 負責，只有允許的帳號能打開網站和讀寫資料。
- 推到 `main` 後，Cloudflare 會自動重新部署。
