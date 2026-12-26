#!/bin/zsh
# 行人素材：下载 Rocketbox（MIT）人物与动作，转成 public/assets/street/people*。
# 用法：zsh tools/street-kit/people.sh 工作目录
# 原始素材约 1 GB，已下载的文件会跳过。需要 Blender。
set -e
work=$1; here=${0:a:h}; out=$work/out
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
mkdir -p $work $out
[[ -f $work/files.txt ]] || node $here/people-files.mjs $work/src > $work/files.txt
if [[ -s $work/files.txt ]]; then curl -sSf --create-dirs --compressed --parallel --parallel-max 12 --retry 3 -K $work/files.txt; fi
$blender -b --factory-startup -P $here/blender/people.py -- $work/src $out | grep -E "^(人物|动作|体积|Error|Traceback)"
ls $out | wc -l; du -sh $out
