# 圣诞树 3D（Merry Christ Tree）

一页静态圣诞场景：手搭主树 + 雪村三栋房子 + 雪人 + 雪橇驯鹿 + 两个孩子 + 飘雪 +《铃儿响叮当》。

- 临时站：https://xmas-tree-temp.pages.dev/
- 仓库：https://github.com/yzhymail-create/Merry-Christ-tree
- 仓库里只有本页代码和说明；二进制资产不在仓库里（见“资产清单”）。

## 场景构成

- 主树：程序手搭（`index.html` 里 `buildMainTree`），分形细枝层层分叉，彩球、红金螺旋彩带、双面金星星，树脚红树裙金边。不是 vinish 的 GLB 主树。
- 三栋房子（积雪小屋、玩具店、面包房）、带雪冷杉、雪人、雪橇、驯鹿：vinish.dev 的 GLB（CC BY 4.0），见资产清单。
- 雪人会招手（Wave）；驯鹿播 Idle 待机动画；两个孩子（polyfork.dev 成品模型，见资产清单）站在雪橇左前空雪地，播 Idle 待机动画。
- 左下角装扮入口：贴 JS 代码在沙盒里本地预览（只在自己屏幕生效）；提交目前只在本页暂存（刷新会丢），正式提交通道还没接好，审过合入后才进公共场景。
- 音乐：《铃儿响叮当》Jingle Bells，Kevin MacLeod（CC BY），真录音，循环播放；微信里点一下出声。
- 主画面左上角一行英文 MERRY CHRISTMAS（左下角装扮入口图标、右下角署名按钮点开后另有文字）；竖屏默认开场镜头（典型手机竖屏比例，房子与雪橇/驯鹿第二阶段加载完成后）：三栋房子都入框，主树居中，星顶完整；开场镜头固定。

## 运行方法

1. 按资产清单把 11 个文件下载好，放进与 `index.html` 同级的 `assets/` 目录。
2. 用静态服务器打开，不要直接双击文件打开（浏览器在 `file://` 下会拦模型加载）：
   - `python3 -m http.server`，然后打开 http://localhost:8000/
   - 或部署到 Cloudflare Pages（本项目临时站就是这么部署的）。
3. 首次打开下载约 10.4MB；`sw.js` 会把 assets 缓存起来，第二次打开直接读缓存。注：离线缓存只在 Cloudflare Pages 域名（`*.pages.dev`）下生效，本地 `localhost` 打开不注册 Service Worker、每次都重新下载。

## 资产清单（不在仓库里，按表自行下载）

| 文件 | 来源 | 大小（字节） | 授权 | 用途 |
|---|---|---|---|---|
| three.min.js | Three.js 官方构建（本地文件，含 GLTFLoader，已核对） | 865452 | MIT | 3D 渲染库 |
| snowy-fir.glb | https://vinish-models.pages.dev/christmas-village/snowy-fir.glb | 124408 | CC BY 4.0 | 带雪冷杉 |
| snowy-cottage.glb | https://vinish-models.pages.dev/christmas-village/snowy-cottage.glb | 664724 | CC BY 4.0 | 积雪小屋 |
| toy-shop.glb | https://vinish-models.pages.dev/christmas-village/toy-shop.glb | 657056 | CC BY 4.0 | 玩具店 |
| bakery.glb | https://vinish-models.pages.dev/christmas-village/bakery.glb | 746572 | CC BY 4.0 | 面包房 |
| snowman.glb | https://models.vinish.dev/christmas/snowman.glb | 486048 | CC BY 4.0 | 雪人 |
| sleigh.glb | https://models.vinish.dev/christmas/sleigh.glb | 638588 | CC BY 4.0 | 雪橇 |
| reindeer.glb | https://models.vinish.dev/christmas/reindeer.glb | 449020 | CC BY 4.0 | 驯鹿 |
| kid-flashlight.glb | polyfork.dev（模型文件 CC BY 4.0） | 799028 | CC BY 4.0 | 女孩（绿连帽衫、手电筒） |
| kid-skater.glb | polyfork.dev（模型文件 CC BY 4.0） | 881080 | CC BY 4.0 | 男孩（黄头盔、滑冰） |
| jingle_bells_120bpm.mp3 | Kevin MacLeod《Jingle Bells》（incompetech.com） | 4083461 | CC BY | 背景音乐 |

11 个文件合计 10395437 字节。

注：本地 `assets/` 里还有一个 `christmas-tree.glb`（vinish 主树，1090888 字节），页面不用它，主树是程序手搭版；仓库里不放它。

为什么资产不在仓库：表内 11 个文件（9 个 GLB + three.min.js + MP3）合计 10395437 字节（约 10.4MB），单次推送上限约 3MB，一次推不完；按上表来源链接自行下载即可，文件名、大小、授权都在表里，下载后放进 `assets/` 就能跑。

## 已验证状态（2026-12-13）

- 加载完成后竖屏默认开场镜头（典型手机竖屏比例 aspect < 0.8，房子与雪橇/驯鹿第二阶段加载完成后）：三栋房子都入框，主树居中，星顶完整；圣诞老人坐在雪橇上，驯鹿全身、缰绳都在。
- 两次加载首帧构图一致，开场镜头已固定。
- 离线缓存已验证（线上实测）：第二次加载 11 个资产网络传输 0KB。测试环境里第二次打开墙钟没变快（软渲染 CPU 瓶颈），真机慢流量下省下的约 10.4MB 下载是否见效未实测。
- 已知小问题：雪人在这个取景下偏小；两个孩子站在雪橇左前空雪地（约 1.15 米高），默认开场视角下体型较小，手机分辨率下不易分辨。
- 本仓库代码与临时站当前部署完全一致（index.html 136,867 字节，2026-12-13 10:20 版）；本地另有未部署的修改（冷杉雪材质、驯鹿/雪橇落地高度、雪路加深），不在本次推送内。

## 文件说明

- `index.html`：页面全部代码（场景、取景、加载、音乐、飘雪，含实验性装扮入口与沙盒）。
- `sw.js`：离线缓存，`assets/` 下 11 个文件走 cache-first；`index.html` 本身不进缓存，每次都取新的。更新资产时把缓存名 `xmas-tree-v2` 升版（如 `v3`），否则旧缓存会一直返回旧文件。
- `_headers`：Cloudflare Pages 缓存头，`/assets/*` 长效不可变缓存。
- `docs/共创装扮构想说明.md`：共创装扮构想（入口已实现，是否正式运营待定）。

## 署名

页面右下角说明按钮里有完整署名：音乐 Kevin MacLeod（CC BY）；"Snowy Fir"、"Snowy Cottage"、"Toy Shop"、"Bakery"、"Snowman"、"Sleigh"、"Reindeer" by vinish.dev，CC BY 4.0。
