# Next build brief — Documentary map editor

## Refined product prompt

Build a browser-based map animation editor for narrated documentaries. A creator should be able to choose a 3D globe or a flat map, show relevant city and province names, and direct the camera from one location to the next at the exact moment it is mentioned. Give each route leg its own timing and easing. Let creators hold on a location, animate pins and country highlights, raise selected land areas, and add moving symbols or image callouts without building map assets by hand. Preview the sequence against narration and export either a finished MP4 or separate pieces for editing in CapCut.

Keep the preset workflow as the starting point. A creator can use automatic timing for a quick clip, then open the timeline for precise control. Keep the editor browser-based and the reference media on the device.

## 1. Narration timeline and route timing

- Give each route leg an editable start time, arrival time, and easing curve. Show its duration beside the controls. Let creators add an opening hold, a hold at each stop, and an end hold.
- Use frame numbers internally and display time as `MM:SS:FF` at the project frame rate. Support dragging cues and typing exact times. Let the playhead snap to cues, with a way to turn snapping off. Keep locked cues at their set times when a neighboring leg is edited.
- Let creators import an optional local voiceover and see its waveform. Use one playhead for map and voice playback, and seek both when the creator scrubs or jumps to a cue. Add play, pause, and mute controls. Let creators name a cue after a line of narration, move the voiceover start on the timeline, and preview again from any point. The map MP4 stays silent so the original narration can be mixed separately in CapCut.
- Offer linear motion, ease-in, ease-out, and ease-in-out per leg while retaining the current camera distance and overview controls. Keep arrival times fixed when the easing changes. Expose a separate timing offset for the route line or pin when the editor needs it to lead or follow the camera.
- Add undo and redo for timeline edits. Derive the clip length from the end cue or end hold, and show the exact export length before rendering.

### Built-in keyframe presets

A keyframe sets the camera framing at a specific time. Applying a preset adds visible, editable keyframes to the selected route leg or time range. Start with these camera presets using the existing globe renderer.

| Preset | What it sets up |
| --- | --- |
| **Follow Route** | Pull back from the departure, frame the route during travel, and push in at the destination. |
| **Zoom to Location** | Move from a wide shot to a close-up of a selected stop, reaching it at the chosen cue. |
| **Hold on Location** | Keep the camera framing fixed between two times while narration or other layers continue. |

- Let users set the target stop or route leg and preview the preset before applying it. Start from the current framing when applying it inside an existing sequence. Select the resulting keyframes so users can see what changed.
- Let users drag or type keyframe times and adjust framing, zoom, and easing. Support linking a preset endpoint to a named cue so it follows a deliberate cue move. Changing the preset duration or easing leaves locked cues at their existing times.
- Apply changes as one undoable action. When the selected camera range already has keyframes, show which ones would be replaced before applying the preset. Preserve edits outside the selected range.
- Save the resulting keyframes in the project so reopening, playback, scrubbing, and export use the same animation. Add a 3D orbit preset when tilt and bearing controls are available.

## 2. Flat map and place labels

- Add a Flat map view alongside the 3D globe. Render both views from the same project, location data, and timeline. Use pan and scale for the flat view, with matching save and export behavior.
- Separate route labels from geographic labels. Offer toggles for cities, provinces or states, country names, and administrative boundaries. Keep the existing custom text for route labels.
- Show major labels at wide zoom and reveal regional labels as the camera moves closer. Prioritize story locations when labels collide. Allow a creator to keep a particular label visible or hide it from the shot.
- Use localized geographic terminology where the data supports it, such as province, state, or prefecture. Scope administrative label coverage to the available map data and verify it against Cambodia and Japan before describing broader coverage.
- Check a route that crosses the antimeridian so the flat map follows the shorter crossing and keeps the route connected.

## 3. Country effects and pins

- Let creators select a country to style independently of the base map. Offer reusable fills, adjustable fill opacity, and border color and width. Keep country labels, flags, and fills as separate controls.
- Start with **Fade in**, **Outline then fill**, and **Emphasis pulse** country effects. Let the creator trigger each effect at a route arrival or at a timeline cue, and set how long it lasts.
- Add **Static pin**, **Drop pin**, and **Pulse ring** styles. Let the creator choose the pin color, size, and appearance time. Support a flag or city callout alongside a pin.
- Show a preview when a style or effect is picked. Reuse the same settings and effect timing in both map views and both export aspect ratios.

## 4. Raised land and camera keyframes

- Add **Land extrusion** to raise a country, province, or drawn region above the map and give it visible side walls. Let creators set its visual height, top color, and side-wall color. Treat the height as a graphic style choice.
- Let creators keyframe the height and easing so a region can rise, hold, and lower on a narration cue. Keep labels, borders, and attached pins aligned with the raised surface. Use the same region and fill controls for flat map shots, with extrusion available in 3D. [Cesium polygon extrusion](https://cesium.com/learn/cesiumjs/ref-doc/PolygonGraphics.html)
- Add camera keyframes for target, zoom, tilt, and bearing. Let creators orbit a raised region, pan along a route, or hold a fixed shot while an overlay moves. Give each camera move its own easing and show the opening and closing frames on the timeline.

## 5. Route styling, moving symbols, and images

- Let creators set route line width, color, and opacity globally or per leg. Offer solid, dashed, and dotted lines, with optional arrowheads. Add **Draw on**, **Moving dashes**, and **Glow pulse** effects with their own start and end times. Measure stroke width in output pixels so the preview matches the export.
- Add aircraft and tank symbols for historical documentary scenes. Let creators choose built-in art or import a transparent PNG or WebP, swap artwork, and adjust size and rotation. Support keyframed scaling, direction that follows the path, and a fixed-heading option.
- Let an aircraft use an arcing path and a ground vehicle follow a path drawn over land, independent of the camera. For historical narration, let the creator cue a stylized drop marker, then play a brief flash, smoke, or explosion graphic at a chosen map point. Treat these as illustrative timeline effects driven by creator-set cues.
- Add an image and annotation track for photos, archival graphics, flags, or callouts. Attach each item to a map location, moving symbol, or fixed screen position. Give each item editable in and out times, position, scale, opacity, and simple entrance and exit effects.
- Provide a reusable historical explainer preset that combines a route, a moving symbol, and timed callouts. Let creators save their own styling so a series of videos can share the same look.

## 6. CapCut timeline workflow

- Ship a **CapCut edit pack** first. Export the base map as a full MP4 or clips split at named cues. Include separate PNG overlays or original image assets and a cue sheet with clip names, frame rate, in and out timecodes, and suggested track order. Keep the Route Studio project available for map-specific revisions.
- In CapCut, the creator can arrange the map clips, move and resize image overlays on higher tracks, and add more images at narration cues. For an overlay that follows a moving map location, evaluate a separate transparent animation track and verify which formats preserve alpha in the target CapCut versions. [CapCut desktop overlay workflow](https://www.capcut.com/resource/how-to-add-capcut-overlays)
- The macOS compatibility check verified MP4 import, clip splitting, and a separate CapCut text track. A transparent PNG imported into the media bin. Verify PNG placement and resizing over the map with the complete pack. [CapCut Desktop compatibility](PROGRESS.md#capcut-desktop-compatibility)
- Keep Route Studio browser-based. Revisit direct timeline integration when CapCut documents a public extension or project-import interface for third-party editors. The official CapCut × Codex integration produces editable rough cuts. Public access to editable tracks for Route Studio remains unverified. [CapCut × Codex](https://www.capcut.com/tools/capcut-x-codex)

## Build order and scope

1. Build the shared frame-based timeline with leg timing, holds, and named cues. Add the local voiceover waveform and synchronized preview, then add the built-in camera keyframe presets. Verify timing and editability with the existing 3D renderer before adding another view.
2. Add the flat renderer and the city and province label controls while keeping current globe projects compatible.
3. Add country and pin effects, per-leg route styles, and timed image overlays using the shared timeline.
4. Add moving aircraft and ground vehicle symbols, stylized scene effects, land extrusion, and camera keyframes.
5. Assemble the CapCut edit pack and test the complete handoff against the verified MP4 workflow. Add reusable style presets and project duplication as the core workflow stabilizes. Keep caption import, higher-detail imagery, and 4K as follow-on work.

Use one timeline evaluator for playback, scrubbing, and MP4 export. Give older project files an automatic-timing mode that reproduces their existing animation. Version the project format as timeline, layer, and effect settings are added. Keep map data, narration decoding, and video encoding independent of each other.

## Acceptance example

Create a Phnom Penh → Tokyo → Seoul project at 30 fps and align it with a short voiceover.

| Timeline cue | Expected frame in the preview and export |
| --- | --- |
| `00:00:00` | Begin the Phnom Penh → Tokyo move. |
| `00:10:00` | Arrive at Tokyo on the narrated cue and start the pin pulse. |
| `00:12:00` | End the Tokyo hold and begin the Tokyo → Seoul move with its own easing. |
| `00:18:00` | Arrive at Seoul and start its country highlight. |
| `00:19:00` | End the clip after a one-second hold. |

Scrub and export the sequence in both the globe and flat views. At 30 fps, the export is 19 seconds and contains 570 frames. Tokyo and Seoul are reached on frames 300 and 540, counting from zero. Verify that changing easing preserves those arrival frames, and that saving and reopening preserves cue positions, labels, and effects.


### Narration and preset acceptance checks

- Import a voiceover, scrub the waveform, and start playback near the Tokyo cue. Verify that both previews seek to the same time and stay in sync through the hold. Export a silent MP4 using the same animation timing.
- Apply **Follow Route** to Phnom Penh → Tokyo and **Hold on Location** from `00:10:00` through the start of the next leg at `00:12:00`. Preview **Zoom to Location** for Tokyo. Apply it to the first leg, change its zoom and easing, and confirm that the locked arrival and next departure stay at frames 300 and 360. Undo the preset and confirm the original camera move returns.
- Save and reopen the project and confirm that the edited keyframes and cue times persist. Compare the preset-driven camera framing at the cue frames in the preview and MP4.

## Scene and handoff acceptance checks

- Raise a selected region on a cue, tilt the camera to show the side walls, and confirm that its label and map pin stay attached.
- Swap an aircraft image, keyframe its size, add a stylized scene effect on a named cue, and animate a tank symbol along a manually drawn land path. Scrub across the cue and confirm the preview and export agree.
- Style one leg as a thick solid line and another as a thinner dotted line. Change the route animation and confirm narration cue times stay fixed.
- Export a base map, an image overlay, and a timing sheet. In the complete CapCut edit pack test, verify that an editor can place them on separate tracks at the intended cue, resize the overlay, and add a new image without replacing the map clip.
