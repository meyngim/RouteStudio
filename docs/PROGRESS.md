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

## Documentary editor build · planned

- [x] Turned the creator feedback into a [build brief](NEXT-BUILD.md) and frame-accurate acceptance example.
- [x] Defined the narration preview and built-in keyframe presets in the [build brief](NEXT-BUILD.md#1-narration-timeline-and-route-timing).
- [x] Built the shared 30 fps timeline for Flight and Route Journey with editable departures, arrivals, holds, easing, named cues, snapping, cue locks, and undo and redo.
- [x] Added local voiceover import, a waveform, synchronized playback and seeking, mute, and a saved audio start offset. Verified that MP4 export stays silent with audio attached.
- [ ] Add editable **Follow Route**, **Zoom to Location**, and **Hold on Location** keyframe presets.
- [x] Verified Phnom Penh → Tokyo → Seoul without reference audio. The route reached Tokyo at frame 300, held before frame 360, and arrived in Seoul at frame 540. The 19-second silent H.264 export contains 570 frames. Verified cue dragging and locking, old project imports, autosave, and project JSON round trip.
- [x] Repeated the Phnom Penh → Tokyo → Seoul example with local narration. Verified starting audio at the Tokyo cue, seeking on the waveform, pausing, muting, offset persistence, and handling an invalid replacement file.
- [ ] Repeat the route example with the editable keyframe presets.
- [ ] Add the flat map and geographic label layers.
- [ ] Add country styles, animated pins, per-leg route styles, and timed image overlays.
- [ ] Add land extrusion, camera keyframes, moving aircraft and ground symbols, and illustrated historical scene effects.
- [ ] Add a CapCut edit pack with clips, image overlays, and timecodes. Check official support for a native timeline plugin separately.
- [ ] Verify the documentary sequence in the preview and export.

## CapCut Desktop compatibility

Tested in a separate local project, `1206`, on CapCut Desktop 9.9.0 for macOS.

- [x] Imported the eight-second Phnom Penh → Tokyo H.264 MP4 at 30 fps, previewed the map, and split the timeline clip at `00:00:04:00`.
- [x] Added a CapCut text clip at the split on its own track. Imported a transparent PNG into the media bin.
- [ ] Verify PNG compositing, position, scale, and cue-to-frame alignment using the finished edit pack. Test animated transparency separately.
- [ ] Verify a public interface for third-party tools to create editable tracks. The desktop File menu exposed media import. The official CapCut × Codex offering documents an editable rough-cut workflow specific to that integration. [CapCut × Codex](https://www.capcut.com/tools/capcut-x-codex)

Build the frame-based narration timeline first, then use its cue times to export split MP4s, separate overlays, and a timing sheet for CapCut. Camera moves, routes, and other map elements remain editable in the Route Studio project. [See the roadmap](ROADMAP.md).
