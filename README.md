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

## 资产校验值（SHA-256，2026-12-13 本地文件实测）

下载后对一下指纹，对不上说明文件不对版或下坏了：

| 文件 | SHA-256 |
|---|---|
| three.min.js | `9ff3d7a095dfd46012bbb01c48589fa0158e264d16c5a9ae262819def898df1b` |
| snowy-fir.glb | `7cd0223034b5cf2d325f0c37bf0255fe3e85518af9eccc799f6c7ea11aa6f279` |
| snowy-cottage.glb | `924810419095434a393990dd919c312f951c049a802cd6888416b1e3309efe1b` |
| toy-shop.glb | `06685f5403ee2e689f9f7fca76531a6a3d441044e9e778528acbaf2df10496fa` |
| bakery.glb | `5e65a873f364e5152d9c613fd5f2c891fbc5bd586307036202caa61f4c8a76f3` |
| snowman.glb | `b7e70ad9147420a72b32710489f1d4cb2194219aa1e9570b9111980a2dcb3e393` |
| sleigh.glb | `fdae9bc7f6fd35b961510e09f9c88849a15b09f22b469712572eb0a2dcb3e393` |
| reindeer.glb | `54c7024a95c2a8d1a15e63c606e3530bae0cb32dcb1f51e4ef9de10012f7f193` |
| kid-flashlight.glb | `bbc322d742bb6ba414a3d2b2c6f1d06bfd2c42a24b2de7fe500f23f3959f2216` |
| kid-skater.glb | `8afcc747dc3628bb7b8120f196675e219c8a212285d9aa3eb828727090a7ffb2` |
| jingle_bells_120bpm.mp3 | `47f8c248145609be73fe49ed8b3d060844652163c2c82e4f6b2aa29d303668b5` |

版本与来源说明：`three.min.js` 是本地打包文件（非 three.js 官方核心包单文件），含 `GLTFLoader` 等扩展，已核对可用，`THREE.REVISION` 为 `r186`。vinish 7 个模型按上表直链下载（2026-12-13）。两个孩子模型在 polyfork.dev 站内模型页下载，没有稳定直链，模型文件 CC BY 4.0。音乐 Kevin MacLeod《Jingle Bells》（incompetech.com），CC BY（具体版本号未核对）。

## GPT 评审修复（2026-12-13）

GPT 独立代码评审（分支 `review/gpt-audit-20261213`，提交 `f0b91cc101ab725385d253c417ca401c06984d86`，报告 `docs/GPT独立代码评审_20261213.md`）逐项处理结果，详见 `docs/GPT评审修复说明_20261213.md`：

- **P0 沙盒逃逸（已修，已实测验证）**：评审前实测确认两条逃逸路径（`ornament.constructor(...)`、`Math.sin.constructor(...)` 均可执行任意 JS）；修复后解释器里不再出现任何原生对象/原生函数，成员读写与调用全部走白名单分派，`constructor`/`prototype`/`__proto__` 等在任何对象上都拒绝；9 条负向 payload 全部被挡，合法示例照常运行。
- **P1 执行预算（已修）**：代码最多 20000 字、单次最多 400 个物件、动画回调最多 8 个、调用嵌套最多 50 层；动画回调预算跨帧累计，超了就摘掉该回调；清预览时释放几何体/材质。
- **P1 预览/公共动画隔离（已修）**：预览进 `previewAnimFns`、已审的进 `approvedAnimFns`，分开存、分开跑；清除预览不动公共动画（已测）。
- **P1 resize 相机同步（已修）**：横竖屏状态翻转时复用 `frameCamera()` 重算距离/注视点/视场角；同一朝向内只改尺寸，不重置用户缩放（已测横→竖→横）。
- **P1 GLB 超时取消请求（已修）**：改成 `fetch` + `AbortController` + `GLTFLoader.parse`，超时真取消请求；同一 URL 并发共用一个 in-flight 请求（已测：两次并发只发一次请求，慢请求 800ms 超时约 1.5 秒返回）。
- **P2 Service Worker 清理范围（已修）**：`activate` 只删 `xmas-tree-` 开头的旧缓存，未知名字的缓存不动。
- **P2 资源复现信息（已补）**：见上节 SHA-256 与版本说明。
- **产品体验（已定）**：接受渐进出现；主树出画面后、房子/雪橇补完前，左下角显示“房子、雪橇还在加载…”状态，补完自动消失；有模型没下到会提示刷新重试。

修复分支：`fix/gpt-audit-20261213`（待复核合入 main）。测试记录：`merry-christ-tree-push-review/`（本地，不进仓库）——负向测试 `repro_p0.py`、综合测试 `test_fixes.py`（26 项全过，2026-12-13 14:37）、演示录屏 `demo_20261213_150446/`（手机模拟器录制，非真机；真机录屏待补）。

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
