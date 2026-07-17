# word-collection-api

基于 Cloudflare Workers、D1、Hono 和 TypeScript 的单词收藏 API。

## 本地开发

```powershell
npm install
npm run db:migrate:local
npm run dev
```

本地开发前，在 `.dev.vars` 中配置密钥到账户的 JSON：

```text
API_ACCOUNTS={"your-secret-key":{"username":"xiuc","hourlyLimit":100}}
```

## API

除 `GET /health` 外，请求都必须携带：

```http
Authorization: Bearer <API_KEY>
```

用户名由密钥映射确定，客户端不能在请求中指定。所有已认证接口按账户执行小时限流，并返回 `X-RateLimit-*` 响应头。

### 当前账户

`GET /api/v1/account`

### 新增或合并收藏

`POST /api/v1/words`

```json
{
  "deviceName": "laptop",
  "originalWord": "example",
  "meaning": "例子",
  "syncedToYoudao": false
}
```

### 查询用户收藏

`GET /api/v1/words`

### 标记为已同步有道

`PATCH /api/v1/words/:id/sync`

```json
{
  "syncedToYoudao": true
}
```

### 删除收藏

`DELETE /api/v1/words/:id`

## 远程数据库与部署

```powershell
npx wrangler d1 migrations apply word-collection-db --remote
npx wrangler secret put API_ACCOUNTS
npm run deploy
```
