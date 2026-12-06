# Route Studio roadmap

## Product goal

Create documentary-style map animations in a browser. Start from a preset, synchronize the camera and map graphics with narration, and export an MP4. The initial workflow uses desktop Chrome and on-device rendering.

## Milestone 1 — Editable web app

- Reuse the approved Phnom Penh to Tokyo animation as the starting project.
- Add searchable cities, reusable map presets, editable stops, and camera distance.
- Offer Flight, Country Reveal, and Route Journey.
- Add Natural and Cinematic map looks plus optional flags and country highlights.
- Keep projects in browser storage and support portable project JSON files.
- Export landscape and vertical MP4 at 1080p and 30 fps.

## Milestone 2 — Camera and graphics · delivered

- Add independent departure and arrival camera controls with framing and easing presets.
- Add editable labels and color palettes.

## Milestone 3 — Documentary editing · planned

- Build a frame-based timeline with per-leg timing, easing, holds, and named cues, followed by a local voiceover waveform and synchronized map and voice preview.
- Add editable **Follow Route**, **Zoom to Location**, and **Hold on Location** keyframe presets before expanding to full camera controls.
- Add a flat map alongside the globe, with selectable city, province or state, and country labels.
- Add country styling, raised-land extrusion, configurable pins, and camera keyframes. Sync graphics to the timeline.
- Add per-leg line styling, timed image overlays, and moving aircraft and ground symbols for illustrated historical scenes.
- Use the [next build brief](NEXT-BUILD.md) for sequencing, feature behavior, and the speech timing acceptance example.

## Milestone 4 — CapCut handoff, reuse, and release

- Add reusable style presets and a duplicate-project workflow. Evaluate caption import for placing narration cues.
- Add an edit pack with cue-split map clips, separate image overlays, and a frame-accurate timing sheet.
- Revisit direct timeline editing when a public CapCut extension or project-import interface is available for third-party editors. Evaluate transparent animation overlays, higher-detail imagery, and 4K.
- Test installation-free access and MP4 exports on Mac and Windows.
- Verify the full edit pack in CapCut, including cue placement and independent overlay transforms. [Initial macOS compatibility check](PROGRESS.md#capcut-desktop-compatibility)
- Publish to a static host when a release destination is selected. Keep source hosting and app hosting independent.
