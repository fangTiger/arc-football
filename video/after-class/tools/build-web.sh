#!/bin/bash
# 《下课以后》放映厅版：不烧字幕重新渲染画面（字幕由放映厅播放器按 .vtt 显示），配上已混好的音轨，
# 连同字幕和封面整理成网站文件 out/<集>/web/after-class-<集>.<语言>.{mp4,vtt,jpg}。
# 用法：tools/build-web.sh [集目录]，在 video/after-class 下运行；先用 build-ep.sh 出过两版成片（要用到 mix.wav、vtt、cover.png）
set -e
cd "$(dirname "$0")/.."
EP=${1:-ep01-here}
W=out/$EP/web; NAME=after-class-$EP
mkdir -p $W
for L in zh en; do
  O=out/$EP/$L
  TOTAL=$(node -e "console.log(Math.round(require('./$O/timeline.json').duration*30))")
  VLANG=$L EP=$EP node tools/render.mjs --video --fps 30 --workers ${WORKERS:-5} --nosub || true
  for i in 1 2 3; do
    GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent_clean.mp4 2>/dev/null | tr -d ',' || echo 0)
    [ "$GOT" = "$TOTAL" ] && break
    echo "帧数 $GOT / $TOTAL，续渲第 $i 次"
    VLANG=$L EP=$EP node tools/render.mjs --video --fps 30 --resume --nosub || true
  done
  GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent_clean.mp4 | tr -d ',')
  [ "$GOT" = "$TOTAL" ] || { echo "渲染失败：帧数 $GOT / $TOTAL"; exit 1; }
  ffmpeg -y -loglevel error -i $O/video_silent_clean.mp4 -i $O/mix.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart $W/$NAME.$L.mp4
  cp $O/$EP-$L.vtt $W/$NAME.$L.vtt
  ffmpeg -y -loglevel error -i $O/cover.png -vf scale=1280:720:flags=lanczos -q:v 3 $W/$NAME.$L.jpg
  rm -rf $O/parts_clean
done
ls -la $W
