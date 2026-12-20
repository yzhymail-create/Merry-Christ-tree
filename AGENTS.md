# 圣诞树共创试点 · 代码管理规矩
改代码前先读本文件和 docs/发布标准.md。
- 唯一源码：site/（index.html 场景、cocreate.js 共创、cocreate.css、_worker.js 后端）。禁止第二份副本。
- 一次改动一件事；说明里有「和/顺便」就拆。改前列文件清单，清单外不动。
- 发布前必跑 tests/regression.mjs，全绿才部署；红了先修，不许带病发布。
- 顺序：改代码 → 本地 git 提交 → 推仓库 → 部署。部署显式 --project xmas-cocreate-temp --branch main。
- 每次用户可见改动同批更新 CHANGELOG.md；提交信息写改什么+为什么。
- 缓存版本：改 cocreate.js/css 必须同步升 index.html 里 ?v= 版本号。
- 交付报告：本地提交号+远程提交号+部署地址+回归结果，缺一不算完成。
