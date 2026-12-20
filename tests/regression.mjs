// 发布门禁：全绿才部署。新 bug 修完必须加一条不变量。
import fs from "fs"; import { execSync } from "child_process";
const root = new URL("..", import.meta.url).pathname;
const read = f => fs.readFileSync(root + f, "utf8");
const js = read("site/cocreate.js"), html = read("site/index.html"), css = read("site/cocreate.css");
let fail = 0;
const chk = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); if (!cond) fail++; };
for (const f of ["site/cocreate.js", "site/_worker.js"]) {
  try { execSync(`bun build ${root}${f} --target=browser >/dev/null 2>&1`); chk("语法 " + f, true); }
  catch { chk("语法 " + f, false); }
}
chk("放置不锁镜头", !html.includes("ccLock &&"));
chk("点选挪挂件", js.includes("点一下挪挂件"));
chk("确定保存文案", js.includes("确定保存"));
chk("zone绿色单黄按钮", css.includes("rgba(90,200,120"));
chk("小卡无删除按钮", !js.includes("撤下我的") && !js.includes("管理员删除"));
chk("祝福语输入框", js.includes("写你的祝福语"));
chk("名字可选", js.includes("可不填"));
chk("拼完草稿重置", js.includes('build={parts:[]'));
chk("路灯无光斑", !html.includes("new THREE.SpotLight"));
chk("音乐离页停", html.includes("visibilitychange") || js.includes("visibilitychange"));
chk("退出按钮", js.includes("cc-exit"));
chk("三页签", js.includes("拼一个") && js.includes("配色"));
chk("竖屏距离23", html.includes("portrait ? 23"));
chk("自动旋转默认开", html.includes("autoRotate: true"));
console.log("缓存版本:", (html.match(/cocreate\.js\?v=([a-z0-9]+)/) || [])[1]);
console.log(fail ? `回归失败 ${fail} 项，禁止发布` : "回归全绿，可以发布");
process.exit(fail ? 1 : 0);
