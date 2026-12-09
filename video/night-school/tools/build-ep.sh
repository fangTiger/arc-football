#!/bin/bash
# 一集出片：时间轴 → 混音 → 字幕 → 封面 → 4K60 渲染（失败自动续渲）→ 合成 → 网站版 1080p
# 用法：tools/build-ep.sh <集目录>，在 video/night-school 下运行；配音和城里实拍要先做好
set -e
cd "$(dirname "$0")/.."
export EP=$1
O=out/$EP
PY=~/venvs/xiaochen-tts/bin/python
node tools/timeline.mjs
$PY tools/mix.py
node tools/vtt.mjs
node tools/shot-cover.mjs
TOTAL=$(node -e "console.log(Math.round(require('./$O/timeline.json').duration*60))")
node tools/render.mjs --video --scale 2 --fps 60 --workers 5 || true
for i in 1 2 3; do
  GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent.mp4 2>/dev/null | tr -d ',' || echo 0)
  [ "$GOT" = "$TOTAL" ] && break
  echo "帧数 $GOT / $TOTAL，续渲第 $i 次"
  node tools/render.mjs --video --scale 2 --fps 60 --resume || true
done
GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent.mp4 | tr -d ',')
[ "$GOT" = "$TOTAL" ] || { echo "渲染失败：帧数 $GOT / $TOTAL"; exit 1; }
ffmpeg -y -loglevel error -i $O/video_silent.mp4 -i $O/mix.wav -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart $O/${EP}_4K60.mp4
ffmpeg -y -loglevel error -i $O/${EP}_4K60.mp4 -vf scale=1920:1080:flags=lanczos -r 30 -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart $O/web/$EP.mp4
rm -rf $O/parts
echo "出片完成 $EP：$(ffprobe -v error -show_entries format=duration,size -of compact $O/web/$EP.mp4)"
