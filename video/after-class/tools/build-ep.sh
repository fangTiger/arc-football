#!/bin/bash
# 《下课以后》一集出片：时间轴 → 混音 → 字幕 → 封面 → 1080p30 渲染（失败自动续渲）→ 合成
# 用法：VLANG=zh|en tools/build-ep.sh [集目录]，在 video/after-class 下运行；配音要先做好（tools/tts.py）
set -e
cd "$(dirname "$0")/.."
export EP=${1:-ep01-here} VLANG=${VLANG:-zh}
O=out/$EP/$VLANG
PY=~/venvs/xiaochen-tts/bin/python
FPS=${FPS:-30}
node tools/timeline.mjs
$PY tools/mix.py
node tools/vtt.mjs
# 封面：贩卖机“……到？”那一句（剧本 cover 字段写段落和句序号，如 ["b4", 1]）的中点
T=$(node -e "const tl=require('./$O/timeline.json');const sc=require('./$EP/script.json');const [id,i]=sc.cover;const l=tl.lines[tl.shots.find(x=>x.id===id).lines[i]];console.log(((l.start+l.end)/2).toFixed(2))")
rm -rf $O/stills; node tools/render.mjs --stills $T --cover 1 >/dev/null; mv $O/stills/*.png $O/cover.png; rm -rf $O/stills
TOTAL=$(node -e "console.log(Math.round(require('./$O/timeline.json').duration*$FPS))")
node tools/render.mjs --video --fps $FPS --workers ${WORKERS:-5} || true
for i in 1 2 3; do
  GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent.mp4 2>/dev/null | tr -d ',' || echo 0)
  [ "$GOT" = "$TOTAL" ] && break
  echo "帧数 $GOT / $TOTAL，续渲第 $i 次"
  node tools/render.mjs --video --fps $FPS --resume || true
done
GOT=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $O/video_silent.mp4 | tr -d ',')
[ "$GOT" = "$TOTAL" ] || { echo "渲染失败：帧数 $GOT / $TOTAL"; exit 1; }
ffmpeg -y -loglevel error -i $O/video_silent.mp4 -i $O/mix.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart $O/${EP}-${VLANG}.mp4
rm -rf $O/parts
echo "出片完成 $EP $VLANG：$(ffprobe -v error -show_entries format=duration,size -of compact $O/${EP}-${VLANG}.mp4)"
