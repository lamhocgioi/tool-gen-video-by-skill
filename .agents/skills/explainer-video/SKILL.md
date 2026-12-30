---
name: explainer-video
description: >-
  Replicate editorial paper-cut animation (`giay-cat-day-hoc`, TED-Ed style) in pure Three.js and Canvas code at $0 AI generation cost.
  Use for youtube-animation, 3d-explainer videos, storytelling, motion graphics, and Shorts.
  Render 1080p MP4 in 16:9 or 9:16 with neural TTS, captions, Foley, -14 LUFS mastering and automated dual-aspect readcheck QA.
---

# Explainer Video Studio (`explainer-video`)

Turn any topic, article, codebase, or voiceover into a broadcast-grade **1080p H.264 MP4 explainer video** drawn 100% in deterministic code (`HTML5 + HiDPI Canvas + SVG + Three.js`) with **$0 image/video generation API cost**.

## 5-Step Custom Production Workflow

### Step 1 · Resolve Engine Root, Pick Style & Aspect Ratio
1. Resolve `$EXPLAINER_ROOT` (là thư mục chứa `core/`, `styles/` và `studio/`). Không thấy thì dừng và báo người dùng.
2. Read [references/style-catalog.md](references/style-catalog.md) or `$EXPLAINER_ROOT/styles/INDEX.md` to confirm which styles exist in `styles/`.
3. **Default Style Rule**: ALWAYS use **`giay-cat-day-hoc`** by default, unless the user explicitly specifies another style that exists inside `$EXPLAINER_ROOT/styles/`. Read `$EXPLAINER_ROOT/styles/<style-id>/STYLE.md` and inspect `$EXPLAINER_ROOT/styles/<style-id>/demo/index.html` as your visual quality bar.
   - **Precedence Rule for `giay-cat-day-hoc`**: Whenever using **`giay-cat-day-hoc`**, you MUST follow the full workflow and rules in `$EXPLAINER_ROOT/styles/giay-cat-day-hoc/STYLE.md` (read `items/KY-THUAT.md`, `items/canh-mau-2.html`, and `items/DANH-MUC.md`; load `item.js`, `chuan.js`, `chuyen-dong.js`, `shots.js`, `scenes.js`; write the shot table `giây | góc máy | thấy gì | biến chung | sự kiện | ai chạm vào gì | máy di chuyển`; use 6–8 hard-cut shots per 30s with ≥3 distinct camera angles and adjacent shots changing angle; keep the camera **still** while students read/answer; use `Chuan.*` + `ChuyenDong.*` with `far/mid/main/front` and `≥340px` overdraw). **Wherever this `SKILL.md` conflicts with `styles/giay-cat-day-hoc/STYLE.md`, `STYLE.md` wins.**
4. Confirm target aspect ratio:
   - **`16:9`** (`1920×1080`, default for YouTube explainers, product launches, lectures).
   - **`9:16`** (`1080×1920`, for YouTube Shorts, Reels, TikTok).
   - Author every scene using `st.isPortrait` and `st.safe` so both aspects work natively!

### Step 2 · Write Retention-First Narration & Shot Plan
Read [references/retention-hooks.md](references/retention-hooks.md) and [references/director-playbook.md](references/director-playbook.md):
- **0–3.5s Hook**: Start directly on a visual paradox, stark number, or counterintuitive contrast — never a generic "Welcome" slide.
- **Beat Pacing**: Change visual focal state or camera framing every **3.5–5.0 seconds**.
- **Voiceover Timing**:
  - **Local OmniVoice GGUF `Q8_0` + Vulkan default (offline, AMD GPU accelerated)**: Run `core/audio/tts_align.py` (single narrator) or `studio/tts-worker.py` (multi-speaker dialogue `nam`/`nu`) *first* so exact `duration` and sentence-aligned `captions` cues drive your scene timestamps. Configure `OMNIVOICE_DIR` / `OMNIVOICE_DEVICE` (`Vulkan0` or `CPU`) in `.env` and replace reference voices in `studio/voices/{nam,nu}.{wav,txt}` anytime (no `edge-tts` fallback).

```bash
# Default local OmniVoice GGUF Q8_0 + Vulkan TTS (offline, $0):
python "$EXPLAINER_ROOT/core/audio/tts_align.py" \
  --script-file projects/<project-slug>/narration.txt \
  --voice nam \
  --out-wav projects/<project-slug>/voice.wav \
  --out-json projects/<project-slug>/captions.json \
  --out-srt projects/<project-slug>/captions.srt
```

### Step 3 · Author Deterministic Scene HTML
Create `<project>/index.html` importing from `/core/runtime/stage.js` and `/core/runtime/motion.js`; nạp `item.js`, `shots.js`, `scenes.js` của style theo hướng dẫn trong `STYLE.md`:
- **Pure Function of `t`**: Never call `Math.random()` or `Date.now()`. Use `createRng(seed)` and `noise2D(x, y, seed)` from `motion.js`.
- **Chuyển động máy quay**: thực hiện theo hướng dẫn trong `STYLE.md`.
- **Registered Typography**: Draw all primary headlines, numbers, labels, and chips via `st.drawText(...)`, `st.drawParagraph(...)`, and `st.drawChip(...)` so they are automatically projected and checked by `readcheck`.
- **Sound Events**: Populate `events: [{ t, sfx, gain }]` using the 14 built-in procedural Foley cues (`paper_flip`, `marker`, `whoosh`, `pop`, `click`, `keystroke`, `riser`, `sub_drop`, `chime`, `radar_ping`, `data_tick`, `glitch`, `shutter`, `stamp`).

### Step 4 · Mandatory Dual-Aspect Readcheck QA Gate
Before rendering MP4, ALWAYS run automated visual QA (`[dual-aspect-qa.md](references/dual-aspect-qa.md)`):

```bash
node "$EXPLAINER_ROOT/core/render/readcheck.mjs" <project-html-or-style> --aspect both
```

- If `passed: false` (any text clipped near frame edges or overlapping another label >32%, or blank/frozen frames), fix layout coordinates in `index.html` and re-run until `"passed": true`! (Bound auto-repair loops to at most 3 passes.)

### Step 5 · Mix `-14 LUFS` Audio & Render Final 1080p MP4
Always group final rendered deliverables inside a dedicated project subfolder `out/<project-slug>/` (keeping source & intermediate files in `projects/<project-slug>/`). Use the one-command film builder (or run `mix_master.py` + `render-video.mjs` directly, see [references/audio-tts-guide.md](references/audio-tts-guide.md)):

```bash
node "$EXPLAINER_ROOT/core/build-film.mjs" projects/<project-slug>/index.html \
  --aspect 16:9 \
  --fps 30 \
  --out out/<project-slug>/<project-slug>-16x9.mp4 \
  --poster out/<project-slug>/<project-slug>-16x9-poster.webp
```

Finally, extract 2–3 representative PNG frames with `ffmpeg` and inspect them visually to confirm visual polish before delivering the MP4 path to the user.

### Mandatory Quality Pitfalls Checklist (Always Verify Before Delivery)
1. **No Silent Surprise**: Generate voiceover + SFX (local **OmniVoice GGUF `Q8_0` + Vulkan** via `studio/tts-worker.py` or `core/audio/tts_align.py`, then `mix_master.py` at `-14 LUFS`) by default. Only deliver a silent MP4 when explicitly asked for a visual-only test, and explicitly note it.
2. **Visual-Script Parity**: Whenever narration/dialogue mentions concrete objects or quantities (e.g., *"5 quả táo"*), show them on-screen in that exact scene (e.g., via `minhHoa` callback or `Items.nhomDem`), never leave the viewer waiting for a later scene.
3. **Zero Prop/UI Overlap**: Inspect 3–5 rendered timestamps *before* full MP4 export — keep phase chips away from background bunting/clocks (use bottom-left open floor), avoid double chalkboards (`lopHoc` with `banGhe: false`), keep thought/speech bubbles above desk props, keep `phaoGiay` bursts outside text regions, and space cheering characters ≥`155–170px` apart (at `s ≈ 1.15`) so raised hands do not collide.
4. **Balanced Line Breaks & Vietnamese Fonts**: Never leave a single orphan word (like `"quả?"`) wrapping onto a second line—insert explicit `\n` breaks. Never use `Georgia` or `Marker Felt` for Vietnamese text.
5. **Stationary Paper Grain**: When using `giay-cat-day-hoc/items/scenes.js` inside `stage.js`, pass `vanGiay: false` to `Scenes.*` and draw `Items.kit.applyPaperGrain(...)` once *outside* `st.useCamera(...)` so grain stays fixed on screen.
6. **Edge-Case Item Testing**: Whenever adding or modifying reusable Canvas items (clouds/bubbles, held props, clocks, scales, traffic lights), test both short and wide multi-line text / angles in close-up screenshots before finalizing.
7. **Always Follow `STYLE.md` & Sync `DANH-MUC.md`**: When using `giay-cat-day-hoc`, read `STYLE.md`, `items/KY-THUAT.md`, `items/canh-mau-2.html`, and `items/DANH-MUC.md` first (do not read all of `item.js`). If there is any conflict between `SKILL.md` and `STYLE.md`, follow `STYLE.md`. If you add a new item using `Items.kit` or `chuan.js`, update `DANH-MUC.md` (run `node styles/giay-cat-day-hoc/items/tao-danh-muc.mjs` for `item.js`).
8. **Single `tiLeCm` Scale & Correct Front-View IK Elbows**: Never clamp a character's `s` separately with `Math.min`/`Math.max` next to a `Chuan` prop in the same shot (always share one `tiLeCm`, `s = tiLeCm / Chuan.UNITS_PER_CM`). In `item.js` front view (`huong: "thang"`), always keep `elbowBendL: 1, elbowBendR: -1` so elbows bend *outward* rather than crossing inward over the chest (prefer `Chuan.ngoiSauBan`, which enforces this automatically).
