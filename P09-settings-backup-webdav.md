# P09 · 设置抽屉、JSON 备份、WebDAV 同步

你是数据安全工程师。实现 SPEC §6 全部 v1 必做项。UI 放在首页 ⚙ 抽屉内，视觉继续黑白灰。

## 必读

- SPEC §2.3、§6.1、§6.2
- ARBITRATION：凭据与 lastSyncedRemoteUpdatedAt 不得进入 StorageRoot
- 现有 settings 抽屉空壳

## 设置抽屉必须有（仅全局与数据，勿堆学习项）

1. **外观**：纯黑夜间模式（非背单词/音标专属）
2. **词库**：跨词书进度同步
3. 导出备份 / 导入备份
4. **领域设置分流**（不得放在本抽屉）：
   - 背单词列表：领读停顿/连读、音标/释义/助记、美音/英音（`pronunciationAccent`）
   - 背单词验收：盲听、回忆释义、练习节奏、`autoNextOnCorrectMs`（验收页「设置」底 sheet）
   - 音标课堂：`phoneticsPronunciationAccent` 与重置通关（课堂顶栏「设置」）；通关检验子页另有检验专属 sheet
5. WebDAV：地址（默认 `https://dav.jianguoyun.com/dav/`）、邮箱、应用密码
6. 立即推送 / 立即拉取
7. H5 若直连失败，明确提示改用备份文件，不要假装同步成功

## 备份

- 导出文件名 `vocab-backup-YYYYMMDD.json`，内容为 StorageRoot 原样
- 导入：schema 校验失败则拒绝；成功前自动写本地快照键 `vocab.progress.snapshot`
- App 端走可保存到本地的文件能力；H5 用下载/FileReader
- 密码不得出现在备份文件中

## WebDAV（App 主路径，H5 能通则做，不通则降级）

1. 凭据存独立键 `vocab.webdav.creds`
2. `lastSyncedRemoteUpdatedAt` 存独立键 `vocab.sync.lastSyncedRemoteUpdatedAt`
3. MKCOL `/minimalist-vocab/`，201 与 405 都算成功
4. 远端文件 `/minimalist-vocab/progress.json`
5. GET/PUT 带 Basic Auth，整包推拉，不做词级 merge
6. 冲突只比 `progressUpdatedAt`
7. 云端覆盖本地前弹三选：用云端 / 用本地 / 取消；覆盖前本地快照
8. 结算后自动同步：
   - 先 GET
   - 若 remote.progressUpdatedAt > lastSynced 且 local.progressUpdatedAt > lastSynced → 禁止静默 PUT，弹三选
   - 否则静默 PUT，失败重试 ≤2，成功后刷新 lastSyncedRemoteUpdatedAt
9. 手动拉取同样走冲突确认
10. 实现放 `src/adapters/sync/`，页面不直接拼 WebDAV 细节

## 单测 / 可重复验证

- 用 mock HTTP 或本地函数测试：405 视为 MKCOL 成功、盲覆盖阻断条件、settings 更新不触发进度冲突
- 导入缺字段文件失败
- 导出再导入后 progress 条数不变

## 禁止

- 把应用密码写入 StorageRoot 或日志
- 用 settingsUpdatedAt 做云端新者胜
- H5 CORS 失败时静默丢数据

## 验收

- [ ] 导出文件可再导入恢复掌握量
- [ ] 改停顿后导出，文件里没有 webdav 密码
- [ ] 模拟「远端更新且本地也更新」时不会自动 PUT
- [ ] 更新 HANDOFF：真机 WebDAV 手工验证步骤

完成后停止。
