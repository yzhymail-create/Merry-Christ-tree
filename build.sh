#!/bin/sh
# 源码分块在 src/，按序拼成 site/cocreate.js（部署文件）。改代码改 src/，跑本脚本生成。
cd "$(dirname "$0")"
cat src/01-core.js src/02-recipe.js src/03-scene3d.js src/04-panel.js src/05-place.js src/06-build.js src/07-color.js src/08-pop.js src/09-main.js > site/cocreate.js
echo built $(wc -l < site/cocreate.js) lines
