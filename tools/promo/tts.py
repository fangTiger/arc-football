"""离线合成宣传片英文旁白，并保存逐句的实际音频时长。"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import time

TOOLS = Path(__file__).resolve().parent
OUTPUT = TOOLS.parents[1] / 'output' / 'promo' / 'voice-v2'
REFERENCE_DIR = '/Users/captain/python/Claude/life-guiji/tts'
MODEL_DIR = ('/Users/captain/Documents/Codex/2026-10-20/'
             'https-www-bilibili-com-video-bv1ggje6aehx/work/models/Qwen3-TTS-12Hz-1.7B-Base-4bit')
SETTINGS = dict(lang_code='english', temperature=.7, top_k=50, top_p=1.0,
                repetition_penalty=1.5, max_tokens=512, split_pattern='\n')
TRIM = 'silenceremove=start_periods=1:start_duration=0.018:start_threshold=-47dB'
POST = f'atempo=1.05,{TRIM},areverse,{TRIM},areverse'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def wav_duration(path):
    return float(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'stream=duration',
        '-of', 'csv=p=0', path,
    ], text=True, timeout=15))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', default='', help='重做指定句子，如 n3,n7')
    parser.add_argument('--seed', type=int, help='覆盖随机种子')
    args = parser.parse_args()
    lines = read(TOOLS / 'narration.json')
    only = set(filter(None, (item.strip() for item in args.only.split(','))))
    unknown = only - {line['id'] for line in lines}
    if unknown:
        parser.error('未知旁白编号：' + ', '.join(sorted(unknown)))

    os.environ['HF_HUB_OFFLINE'] = '1'
    ref = Path(os.getenv('PROMO_TTS_DIR', REFERENCE_DIR)).expanduser()
    model_path = Path(os.getenv('PROMO_TTS_MODEL', MODEL_DIR)).expanduser()
    config_file = ref / '复刻参数.json'
    reference = ref / '晓辰参考干声.wav'
    reference_text = (ref / '参考台词.txt').read_text(encoding='utf-8').strip()
    settings = read(config_file)['generation'] | SETTINGS
    settings.pop('seed', None)
    settings = {key: settings[key] for key in SETTINGS}
    seed = args.seed if args.seed is not None else 42
    fingerprint = hashlib.sha256(config_file.read_bytes() + reference.read_bytes() +
                                 reference_text.encode() + str(model_path).encode() + POST.encode() +
                                 json.dumps(settings, sort_keys=True).encode()).hexdigest()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUTPUT / 'manifest.json'
    manifest = read(manifest_path) if manifest_path.exists() else {}
    old_dir = OUTPUT.with_name('voice')
    old_path = old_dir / 'manifest.json'
    reusable = {entry['say']: (old_dir / f'{key}.wav', entry)
                for key, entry in (read(old_path) if old_path.exists() else {}).items()
                if entry.get('voice') == fingerprint and entry.get('seed') == seed}

    with TemporaryDirectory(prefix='.tts-', dir=OUTPUT) as temp:
        state = Path(temp) / 'manifest.json'
        processed = Path(temp) / 'processed.wav'

        def save(key, entry):
            processed.replace(OUTPUT / f'{key}.wav')
            manifest[key] = entry
            state.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            state.replace(manifest_path)

        pending = []
        for line in lines:
            key, say = line['id'], line['say']
            if only and key not in only:
                continue
            old = manifest.get(key, {})
            if not only and (OUTPUT / f'{key}.wav').exists() and old.get('say') == say \
                    and old.get('voice') == fingerprint and old.get('seed') == seed:
                print(f'{key} 复用 {old["dur"]:.3f} 秒', flush=True)
                continue
            cached = reusable.get(say) if not only else None
            if cached and cached[0].is_file() and abs(wav_duration(cached[0]) - cached[1]['dur']) < 1 / 48000:
                shutil.copyfile(cached[0], processed)
                save(key, cached[1])
                print(f'{key} 复用同音色原句 {cached[1]["dur"]:.3f} 秒', flush=True)
            else:
                pending.append(line)
        if not pending:
            return

        import mlx.core as mx
        import numpy as np
        import soundfile as sf
        from mlx_audio.tts.utils import load_model

        # 保留各句之间的必要缓存，并限制录制机上的 MLX 内存占用。
        mx.set_memory_limit(6 * 1024 ** 3)
        mx.set_cache_limit(256 * 1024 ** 2)
        model = load_model(str(model_path))
        for line in pending:
            start = time.monotonic()
            key = line['id']
            mx.random.seed(seed)
            parts = [np.asarray(result.audio, dtype=np.float32).reshape(-1) for result in model.generate(
                text=line['say'], ref_audio=str(reference), ref_text=reference_text, **settings,
            )]
            if not parts:
                raise RuntimeError(f'{key} 没有音频')
            raw = Path(temp) / 'raw.wav'
            sf.write(raw, np.concatenate(parts), model.sample_rate)
            subprocess.run([
                'ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', raw,
                '-af', POST, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s24le', processed,
            ], timeout=40, check=True)
            dur = wav_duration(processed)
            if not dur > 0:
                raise RuntimeError(f'{key} 去静音后没有音频')
            save(key, {'say': line['say'], 'dur': dur, 'seed': seed, 'voice': fingerprint})
            print(f'{key} {dur:.3f} 秒，合成用时 {time.monotonic() - start:.1f} 秒', flush=True)


if __name__ == '__main__':
    main()
