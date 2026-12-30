"""Reads lines out loud with Kokoro, a free voice that runs on this computer.

Usage: uv run --with kokoro-onnx --with soundfile scripts/demo/voice.py <voice model folder> <lines.json> <out folder>
lines.json is a list of texts. Writes 0.wav, 1.wav and so on, and lengths.json with their seconds.
"""
import json, pathlib, sys

import soundfile
from kokoro_onnx import Kokoro

models, lines, out = (pathlib.Path(a) for a in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)
voice = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
# How the voice should say names it doesn't know.
SAY = {"Stjarna": "Styarna", "abliterated": "ab-literated", "Abliterated": "Ab-literated", "Qwen4": "Kwen four", "Qwen": "Kwen", "GB": "gigabytes", "PC": "P C", "18+": "eighteen plus"}
lengths = []
for i, text in enumerate(json.loads(lines.read_text("utf8"))):
    for word, sound in SAY.items():
        text = text.replace(word, sound)
    samples, rate = voice.create(text, voice="af_heart", speed=1.0, lang="en-us")
    soundfile.write(out / f"{i}.wav", samples, rate)
    lengths.append(round(len(samples) / rate, 2))
(out / "lengths.json").write_text(json.dumps(lengths))
