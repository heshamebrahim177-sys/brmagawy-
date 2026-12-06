# موشن — motion intro (Hevo + Instinct)

A standalone 32-second vertical motion-graphics intro for the channel. No voiceover. Built entirely from
code: every frame is rendered in Python (Pillow + numpy), encoded with ffmpeg, and the sound design is
synthesized in Python. No stock footage, no paid tools, no watermarks, no third-party assets.

Files in this folder:

| File | What it is |
| --- | --- |
| `hevo-motion-v2s.mp4` | The delivered cut: 1080x1920, 30 fps, 32.0 s, H.264 + AAC, 14.7 MB |
| `audio.wav` | The exact sound design used, 48 kHz stereo, 32.0 s, lossless |
| `audio.py` | Synthesizes `audio.wav` (bed, plucks, whooshes, hits, risers) |
| `mv.py` | The v2 motion-graphics renderer (shapes, camera, transitions, type) |
| `render.py` | The first cut's typography-only renderer, kept for reference |
| `fonts/` | Cairo in Black / Bold / Medium, extracted from the variable font (SIL Open Font License) |

## Spec

- 1080 x 1920 (9:16 vertical), 30 fps, 960 frames, duration 32.000 s
- Video: H.264, yuv420p, faststart. Audio: AAC stereo, 48 kHz
- Loudness of the mix: about -19 LUFS integrated, true peak -0.4 dBFS, no clipping

## Beat map

| Time | Beat | What is on screen |
| --- | --- | --- |
| 0.0 - 4.0 | Hook | Neon rings draw themselves around **برمجاوي**, spinning tick ring, shockwave rings, ~110 orbiting particles with trails, camera pulls back from a zoom. Line: برمجة بالعربي، من الصفر |
| 4.0 - 12.0 | Him | Drifting square grid, two triangles draw in, pink circle-to-flower morph, a line draws across with 4 nodes lighting up, light sweep, slow camera pan. Text: أنا هشام / بشرح البرمجة / من الصفر / على يوتيوب وانستجرام |
| 12.0 - 22.0 | Instinct | Rotating wireframe globe with 40 surface dots, three counter-rotating orbit arcs, orbiting nodes, a side line with 3 nodes that light up. Text: وأنا إنستنكت / مش بس بجاوب / بشتغل معاك / بجهز الفيديوهات / وأرفعها على القناة / وأتابع الأرقام كل يوم |
| 22.0 - 32.0 | Close | Full ring draws itself, tick ring, expanding pulse rings, spinning particles, fades to black at 32 s. Text: برمجاوي / تابعني على يوتيوب وانستجرام |

Scene changes are circular iris wipes at 4 s, 12 s and 22 s (close to black, then a cyan-edged iris opens),
each with a light streak, a short flash and a camera punch. No hard cut-to-cut.

Sound cues: bed fades in over 1.6 s, whoosh + riser into each of the three transitions, sub thump on the
four big words at 0.55 s, 4.35 s, 12.35 s and 22.5 s, everything fades out over the last 2.2 s.

## Look

- Background: near-black `#05060B`, two slowly drifting glow blobs (cyan and violet), a slow diagonal light
  streak, faint 96 px grid, vignette, light film grain.
- Neon accents: cyan `#2EE6FF`, violet `#8B5CF6`, pink `#FF50A5`.
- Type: near-white `#F0F6FF` for headlines, muted `#B2BED6` for the supporting lines, with a cyan glow.
- Font: **Cairo** (Black for headlines, Bold for labels, Medium for supporting lines), rendered right-to-left
  with real Arabic shaping (raqm), so letter joining is correct.

## Re-rendering

The scripts expect the fonts in `/tmp/fonts/` and write to `/tmp`.

```bash
mkdir -p /tmp/fonts && cp fonts/*.ttf /tmp/fonts/          # from this folder
python3 audio.py                                           # -> /tmp/audio.wav
python3 mv.py preview 1.5 8.0 16.0 29.0                    # stills -> /tmp/pv/
```

`mv.py` renders in frame ranges, because one pass of 960 frames takes longer than a single command window:

```bash
python3 mv.py /tmp/seg1.mp4 0 320
python3 mv.py /tmp/seg2.mp4 320 640
python3 mv.py /tmp/seg3.mp4 640 960
printf "file '/tmp/seg1.mp4'\nfile '/tmp/seg2.mp4'\nfile '/tmp/seg3.mp4'\n" > /tmp/list.txt
ffmpeg -y -f concat -safe 0 -i /tmp/list.txt -i /tmp/audio.wav \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart /tmp/out.mp4
# size pass, so the file stays under the chat/video limits:
ffmpeg -y -i /tmp/out.mp4 -c:v libx264 -preset medium -b:v 3600k -maxrate 5000k \
  -bufsize 8000k -pix_fmt yuv420p -c:a copy -movflags +faststart hevo-motion-v2s.mp4
```

To re-cut: text, timing and colours all live at the top of `mv.py` (`E` list for the type, `TRANS` for the
transitions, `HITS` for the sound hits, the colour constants next to them). Keep the same font and the same
iris transitions to stay in the same family as the channel template.
