# Route Studio roadmap

## Product goal

Create documentary-style map animations in a browser. Start from a preset, synchronize the camera and map graphics with narration, and export an MP4. The initial workflow uses desktop Chrome and on-device rendering.

## Milestone 1 — Editable web app

- Reuse the approved Phnom Penh to Tokyo animation as the starting project.
- Add searchable cities, reusable map presets, editable stops, and camera distance.
- Offer Flight, Country Reveal, and Route Journey.
- Add Natural and Cinematic map looks plus optional flags and country highlights.
- Keep projects in browser storage and support portable project JSON files.
- Export 16:9, 9:16, 4:5, and 1:1 MP4 at 30 fps with a 1080-pixel short edge.

## Milestone 2 — Camera and graphics · delivered

- Add independent departure and arrival camera controls with framing and easing presets.
- Add editable labels and color palettes.

## Milestone 3 — Documentary editing · in progress

- Build a frame-based timeline with per-leg timing, easing, holds, and named cues, followed by a local voiceover waveform and synchronized map and voice preview.
- Add editable **Follow Route**, **Zoom to Location**, and **Hold on Location** keyframe presets before expanding to full camera controls.
- The flat map and globe share timing and camera keyframes. Both support city and country labels, individual overrides, and regional labels and boundaries for Cambodia and Japan.
- Country fills, borders, and configurable pins can follow route arrivals, timeline cues, or exact frames.
- Country and regional extrusion, tilt and bearing keyframes, and an orbit preset use the shared timeline. Regional extrusion covers Cambodia and Japan. Custom outlines can be drawn on the globe and saved with the project.
- The resizable workspace keeps route stops and presets to the left of the preview and contextual settings to the right and uses a shared ruler for route, camera, voiceover, and graphics. Use that ruler for new graphics and overlay timing.
- Per-leg route strokes, timed image overlays, moving illustrations, and map-anchored text callouts use the shared timeline.
- Quick stop and leg controls live in the Project panel. The preview toolbar offers four map styles and a local library of reusable custom styles.
- Stop pins support custom artwork in both map views. Custom stops can be entered by coordinates or placed on either map. Stops support reordering with drag or arrow buttons and undo. Legs support editable waypoints and GPX or GeoJSON import. The Earth-to-city camera preset can land on a narration cue. Direct timeline drag and trim for Text, Images, and Motion is deferred.
- Use the [next build brief](NEXT-BUILD.md) for sequencing, feature behavior, and the speech timing acceptance example.

## Milestone 4 — CapCut handoff, reuse, and release

- Add a duplicate-project workflow. Evaluate caption import for placing narration cues.
- The CapCut edit pack exports cue-split map clips, separate image overlays, a frame-accurate timing sheet, and a portable Route Studio project.
- Revisit direct timeline editing when a public CapCut extension or project-import interface is available for third-party editors. Evaluate transparent animation overlays, higher-detail imagery, and 4K.
- Test installation-free access and MP4 exports on Mac and Windows.
- Verified the full edit pack in CapCut Desktop for macOS, including cue placement and independent overlay transforms. [CapCut Desktop compatibility](PROGRESS.md#capcut-desktop-compatibility)
- Publish to a static host when a release destination is selected. Keep source hosting and app hosting independent.
