# Progress

## Editable web app

- [x] Created a dedicated project folder and local Git repository.
- [x] Verified Flight, Country Reveal, and Route Journey in desktop Chrome.
- [x] Verified city search, stop replacement, and adding and removing journey stops.
- [x] Exported and decoded 1080p H.264 samples at 30 fps in both aspect ratios.
- [x] Verified local autosave after reload and opening a portable project JSON.
- [x] Verified the production build from a nested path on a static web server.
- [x] Connected and pushed the source to [meyngim/RouteStudio](https://github.com/meyngim/RouteStudio).

The original approved prototype remains available as a separate project. Generated MP4s stay outside Git.

## Camera and graphics update

- [x] Added independent opening and closing distances, camera easing, and overview framing.
- [x] Added custom city labels and a four-color route palette.
- [x] Verified opening older project files, saving updated settings, and restoring them after reload.
- [x] Exported and inspected an eight-second 1080p sample with custom labels and a gold route.

## Documentary editor build · in progress

- [x] Turned the creator feedback into a [build brief](NEXT-BUILD.md) and frame-accurate acceptance example.
- [x] Defined the narration preview and built-in keyframe presets in the [build brief](NEXT-BUILD.md#1-narration-timeline-and-route-timing).
- [x] Built the shared 30 fps timeline for Flight and Route Journey with editable departures, arrivals, holds, easing, named cues, snapping, cue locks, and undo and redo.
- [x] Added local voiceover import, a waveform, synchronized playback and seeking, mute, and a saved audio start offset. Verified that MP4 export stays silent with audio attached.
- [x] Added **Follow Route**, **Zoom to Location**, and **Hold on Location** with temporary preview, editable keyframes, cue linking, and timeline undo and redo.
- [x] Verified Phnom Penh → Tokyo → Seoul without reference audio. The route reached Tokyo at frame 300, held before frame 360, and arrived in Seoul at frame 540. The 19-second silent H.264 export contains 570 frames. Verified cue dragging and locking, old project imports, autosave, and project JSON round trip.
- [x] Repeated the Phnom Penh → Tokyo → Seoul example with local narration. Verified starting audio at the Tokyo cue, seeking on the waveform, pausing, muting, offset persistence, and handling an invalid replacement file.
- [x] Verified presets on Phnom Penh → Tokyo → Seoul. Dragged and edited keyframes, moved an unlocked cue and checked its linked keyframe, and reopened the saved shots. Compared the camera framing at Tokyo with the silent 570-frame MP4 and verified the two-second Tokyo hold.
- [x] Added Flat Map with pan and zoom from the shared camera track. Switching views preserves the playhead. Project JSON v4 saves the map view and layer settings and reads the earlier formats.
- [x] Added independent country, city, and regional label layers, plus an administrative boundary toggle. Geographic labels respond to zoom and avoid route callouts. Verified individual pin and hide overrides, regional names in Cambodia and Japan, and the Fiji to Samoa antimeridian crossing.
- [x] Exported and decoded the 19-second Phnom Penh → Tokyo → Seoul flat map at 1080p and 30 fps. Compared the Tokyo frame in preview and export and verified its two-second hold. Exported the antimeridian test in portrait and a five-second globe clip with regional labels and boundaries enabled.
- [x] Added country color presets, custom fills and borders, and static, fade, outline-then-fill, and pulse effects. Added static, drop, and pulse-ring stop pins with adjustable color, size, and callout visibility.
- [x] Verified arrival, named cue, and exact-frame triggers, cue moves, voiceover preview, and project JSON v5 round trip. Exported the 570-frame flat map and a 150-frame portrait globe clip with both country and pin effects. Compared decoded frames with the editor preview.
- [x] Reorganized the editor into a map preview, tabbed settings inspector, and shared timeline. Route legs, camera shots, narration waveform, cues, and graphics share a playhead. Added Fit, 2×, and 4× timeline zoom, cue dragging on the shared ruler, frame stepping, and independent desktop panel scrolling. Verified the desktop and narrow layouts, voiceover import, saved project round trip, and MP4 export.
- [x] Added global and per-leg color, width, opacity, stroke pattern, arrowheads, and frame-based draw, dash, and glow effects. Verified a thick solid first leg and a thinner dotted second leg on the sample route.
- [x] Added a dedicated Images lane with embedded local PNG, JPEG, and WebP assets, exact or linked timing, screen and route-stop placement, fades and slides, ordering, and version 6 project round trips. Verified cue moves and frame alignment in preview, a 570-frame landscape flat export, and a 150-frame portrait globe export.
- [x] Split the workspace into a left project and route panel, central preview, and right inspector. Added keyboard and pointer resizing, a preview-to-timeline divider, focus mode, resets, and browser-local panel sizes. Verified both preview aspect ratios, the 320 px layout, and portrait export while resizing.
- [x] Added country extrusion with a cue-linked rise, hold and lower, adjustable height and colors, and projected labels, pins and regional boundaries on the raised surface. Added editable camera tilt and bearing and a location orbit preset.
- [x] Extended raised land to the 71 bundled regions in Cambodia and Japan. Regional caps preserve islands and holes, and the geographic labels and route pins inside them follow their height.
- [x] Added named, user-drawn regions with pointer and keyboard input, outline validation, and redraw. The geometry is embedded in the project and uses the same rise controls and export renderer as preset regions.
- [x] Added moving illustrations with custom paths in both map views, replaceable artwork, cue-linked timing, easing, rotation, and start and end sizing. Motion clips appear on their own timeline track.
- [x] Added a Text lane with cue-linked callouts, arbitrary map anchors in both views, and editable size, accent color, and fade. Relocating the anchor preserves timing and style.
- [x] Added the CapCut edit pack with cue-split map clips, separate positioned and source PNGs, a timing CSV, assembly instructions, and the editable project. A stop-linked PNG preserves a still reference position.
- [x] Verified the finished edit pack in CapCut Desktop for macOS, including cue placement and independent PNG position and scale.
- [ ] Verify the documentary sequence in the preview and export.

## Editor workflow improvements

- [x] Added per-stop camera zoom and compact leg controls for duration, stroke pattern, and color in the Project panel. Quick duration edits move departure while preserving arrival, cue locks, and camera keyframes.
- [x] Added 1:1 and 4:5 alongside 16:9 and 9:16, with a format selector beside the preview. The playhead, map view, and cue positions persist across format switches. The preview, MP4, and CapCut edit pack share the selected dimensions.
- [x] Added a preview style picker with Field Atlas and Pacific Dusk alongside Cinematic and Natural. Customize flat-map colors or the globe grade, and reuse saved styles across projects in the current browser. Project JSON v13 embeds the active style. Verified v12 migration, browser-local reuse, the 320 px layout, and custom palette colors in the MP4 and CapCut pack. Style changes preserved the playhead, locked narration cues, and camera keyframes.
- [x] Added local artwork upload and replacement for individual stop pins. PNG, JPEG, and WebP artwork follows the existing size, animation, and timing settings in both map views. Project JSON v14 embeds the artwork. Verified transparent PNG replacement, drop and pulse timing, reload, stop removal, and decoded pin artwork in both MP4 views and the CapCut pack.
- [x] Added named custom stops through latitude and longitude or map placement with pointer and keyboard support. The editable project remembers coordinates and keeps each custom stop’s identity when its position changes. Verified placement in both views, pin and cue retention, v14 migration, and MP4 and CapCut pack export on the Busan Coast example.
- [x] Added a reorder mode for Route Journey and Flight with drag, move buttons, and undo and redo. Timing and narration cues stay on their frames, arrival-linked effects follow the stop, and camera shots use the new route.
- [x] Added custom paths with up to 16 waypoints per directed leg. Place points on Flat Map or 3D Globe, enter coordinates, adjust points, and reset to the direct route. The path follows waypoints in order without changing leg timing, cues, or camera keyframes. Verified project migration, waypoint sampling, undo and redo, both map previews, MP4, and the CapCut pack.
- [x] Added local GPX and GeoJSON import into the leg path editor. Imports fit and replace the draft, align direction to the existing stops, simplify dense tracks, and save as the same editable waypoints. Verified a reversed GPX, a 241-point GeoJSON reduced to 14 editable waypoints, invalid imports, and the original cue cuts in the CapCut pack.
- [x] Added **Earth to City** with two editable keyframes, a full-globe opener, and a close framing that can land on a named cue. The same shot previews as a wide zoom in Flat Map. Verified the Tokyo landing at frame 300, cue retiming, undo and redo, the project round trip, and the 570-frame 1080p globe export.
- [ ] Deferred direct timeline drag and trim for Text, Images, and Motion clips.

## CapCut Desktop compatibility

Tested in separate local projects, `1206` and `1207`, on CapCut Desktop 9.9.0 for macOS. The full edit pack is in `1207` under **Timeline 02**.

- [x] Imported the eight-second Phnom Penh → Tokyo H.264 MP4 at 30 fps, previewed the map, and split the timeline clip at `00:00:04:00`.
- [x] Added a CapCut text clip at the split on its own track. Imported a transparent PNG into the media bin.
- [x] Assembled the Phnom Penh → Tokyo → Seoul pack on a 30 fps timeline. The three map clips run continuously from frame 0 through 569, with Tokyo at frame 300 and Seoul at frame 540. Both PNGs imported. The positioned Tokyo PNG composited on a higher track from frame 300 through 389, and CapCut saved independent changes to its position and scale.
- [x] Updated the ZIP assembly guide with the tested media-bin command, still-image duration, positioned PNG settings, and CapCut timecode format.
- [ ] Test animated transparency on a separate track and check the result in a CapCut export.
- [ ] Verify a public interface for third-party tools to create editable tracks. The desktop File menu exposed media import. The official CapCut × Codex offering documents an editable rough-cut workflow specific to that integration. [CapCut × Codex](https://www.capcut.com/tools/capcut-x-codex)

Build the frame-based narration timeline first, then use its cue times to export split MP4s, separate overlays, and a timing sheet for CapCut. Camera moves, routes, and other map elements remain editable in the Route Studio project. [See the roadmap](ROADMAP.md).
