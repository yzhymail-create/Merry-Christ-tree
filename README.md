# 圣诞树共创试点

需求依据：`docs/需求规格说明书.md` v0.6（62 条 R 编号，台账在第 16 章）。

- 试点站（不对外发布，只供用户审）：https://xmas-cocreate-temp.pages.dev/
- 部署：Cloudflare Pages 项目 `xmas-cocreate-temp`（分支 main）+ KV `xmas-cocreate`（绑定 DB）
  + env `ADMIN_TOKEN_HASH`。`site/` 为部署目录；`site/assets/` 为现有场景模型副本（11MB，
  不进仓库，部署时从 `~/workspace/xmas-tree-temp-deploy/assets/` 复制）。
- 后端 `site/_worker.js`（Pages advanced mode），前端 `site/cocreate.js/.css`，
  底座 `site/index.html` 复制现有场景并最小补丁（移除贴代码面板、挂载点、镜头锁）。
- 管理员（R-086）：公开页无登录入口；一次性激活链接绑用户手机浏览器，激活后
  面板多「管理」页。激活链接只存本机 `.admin_activate_url`（0600），不进仓库/聊天。
- 测试：`tests/worker_test.mjs`（35 项，bun 跑）、`tests/shots.mjs`（手机截图）、
  `tests/perf.mjs`（性能四档，无头软件渲染 fps 不代表真机）。
- 演示数据：树上小雪人、雪地灯笼、一条祝福（管理员可删/重置）。
