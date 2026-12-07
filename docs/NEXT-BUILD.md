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
| **Orbit Location** | Sweep the camera around a route stop from an oblique angle. |
| **Earth to City** | Open on the full globe and ease toward a selected route stop, landing on a named narration cue or exact frame. |

- Let users set the target stop or route leg and preview the preset before applying it. Start from the current framing when applying it inside an existing sequence. Select the resulting keyframes so users can see what changed.
- Let users drag or type keyframe times and adjust framing, zoom, and easing. Support linking a preset endpoint to a named cue so it follows a deliberate cue move. Changing the preset duration or easing leaves locked cues at their existing times.
- Apply changes as one undoable action. Show which shots a preset will replace before applying it. To replace a shot, cover its entire range. Adjacent shots can share an endpoint. This protects camera work outside the selected range.
- Save the resulting keyframes in the project so reopening, playback, scrubbing, and export use the same animation.

## 2. Flat map and place labels · built

- Flat Map and 3D Globe share the same project, route, camera keyframes, playhead, and export. Flat Map pans and zooms using the same camera targets and distances.
- Route callouts keep their custom text. City names, regional names, country names, and administrative boundaries have independent toggles.
- Major labels appear at wide zoom and regional labels appear as the camera moves closer. Route callouts get priority, followed by pinned geographic labels and automatic labels. A creator can pin or hide individual names.
- The label picker uses the source region types, including province and prefecture. Regional coverage follows the bundled Natural Earth release for Cambodia and Japan. [Map data and coverage](MAP-DATA.md)
- The flat renderer wraps longitude around the camera to keep routes connected when they cross the antimeridian.

## 3. Country effects and pins · built

- Select a country, choose a palette, and edit fill color, opacity, border color, and border width. Country effects are independent of automatic route highlights, flags, and labels.
- Use **Static fill**, **Fade in**, **Outline then fill**, or **Emphasis pulse**. Choose any route arrival, named cue, or exact frame as the start. Effects hold their final fill and border after the animation.
- Customize route stops with **Static pin**, **Drop pin**, or **Pulse ring**. Set color, size, start, duration, and whether to show the stop callout. The existing Flags setting controls the flag inside each visible callout.
- Preview effects with the same transport and voiceover. Both map views and export use the same frame-based timing. Linked cue and arrival triggers follow timeline edits.

## 4. Raised land and camera keyframes

- **Built for countries and bundled regions.** Raise a country, Cambodian province or municipality, or Japanese prefecture above the globe with a solid cap and visible walls. Adjust its display height, top color, and wall color. Country rims, city labels, route pins, and the available internal boundaries align with the raised surface. [Cesium polygon geometry](https://cesium.com/learn/cesiumjs/ref-doc/PolygonGraphics.html)
- **Built.** Trigger rise, hold, and lower at a route arrival, named cue, or exact frame. Set individual phase durations and easing. Apply **Orbit Location** or edit camera tilt and bearing alongside target and distance on individual keyframes. Flat Map continues to use the country styling controls.
- **Built for custom outlines.** Draw a named polygon on the paused 3D globe with 3–48 corners. Redraw it without losing height, colors, or timing. The editor rejects crossing edges and limits the outline to 45° of longitude and latitude. Country and regional heights are measured from the globe surface. When both are raised, a bundled region is exposed above its country only when the regional cap is higher.

## 5. Route styling, moving symbols, and images

- **Built.** Set stroke width in output pixels, color, and opacity globally or per leg. Use solid, dashed, and dotted strokes, optional arrowheads, and independent time ranges for **Draw on**, **Moving dashes**, and **Glow pulse**.
- **Built.** The Motion lane animates up to six illustrations along paths drawn on the 3D globe or flat map. Choose built-in airplane, car, ship, and arrow art, or upload PNG, JPEG, or WebP. Set start and end size, easing, rotation, and path-following or fixed screen direction. Link the start to an exact time, named cue, or route arrival.
- Consider optional illustration altitude and reusable cue-timed scene graphics after the core handoff workflow.
- **Built.** The Images lane supports local PNG, JPEG, and WebP images attached to the screen or a route stop. Set in and out times or link the start to a cue or arrival. Edit position, size, opacity, stacking order, and fade or slide transitions. The portable project embeds optimized image copies.
- **Built.** The Text lane supports cue-linked callouts anchored to any visible map point. Edit the text, size, and accent, adjust exact in and out points, and choose an optional fade. Reposition the anchor independently of timing. Attachments that follow a moving symbol remain a follow-on.
- Provide a reusable historical explainer preset that combines a route, a moving symbol, and timed callouts. Let creators save their own styling so a series of videos can share the same look.

## 6. CapCut timeline workflow

- **Built.** The **CapCut pack** exports a ZIP with silent map clips split at unique named-cue frames, positioned and source PNGs for the Images track, a timing CSV, an assembly guide, and the editable Route Studio project. With no named cues it exports one clean map clip. The timing CSV includes exclusive out points, track order, and image entrance and exit timing.
- In CapCut, the creator can arrange the map clips, move and resize image overlays on higher tracks, and add more images at narration cues. A positioned stop-linked PNG is a single reference frame. For an overlay that follows a moving map location, evaluate a separate transparent animation track and verify which formats preserve alpha in the target CapCut versions. [CapCut desktop overlay workflow](https://www.capcut.com/resource/how-to-add-capcut-overlays)
- The macOS compatibility check verified MP4 import, clip splitting, and a separate CapCut text track. The complete pack assembled at 30 fps with cuts at frames 300 and 540. The Tokyo PNG composited on a separate track at frame 300, with independent position and scale. [CapCut Desktop compatibility](PROGRESS.md#capcut-desktop-compatibility)
- Keep Route Studio browser-based. Revisit direct timeline integration when CapCut documents a public extension or project-import interface for third-party editors. The official CapCut × Codex integration produces editable rough cuts. Public access to editable tracks for Route Studio remains unverified. [CapCut × Codex](https://www.capcut.com/tools/capcut-x-codex)

## Build order and scope

1. Build the shared frame-based timeline with leg timing, holds, and named cues. Add the local voiceover waveform and synchronized preview, then add the built-in camera keyframe presets. Verify timing and editability with the existing 3D renderer before adding another view.
2. Add the flat renderer and the city and province label controls while keeping current globe projects compatible.
3. Build country and pin effects first. Continue with per-leg route styles and timed image overlays using the shared timeline.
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
- Draw a flyover path, swap its artwork, give it a different start and end size, and link it to the Tokyo narration cue. Move the cue and verify that the Motion clip follows it. Scrub across the start and end and confirm the preview and export agree.
- Style one leg as a thick solid line and another as a thinner dotted line. Change the route animation and confirm narration cue times stay fixed.
- Add a map callout on the Tokyo cue, move its anchor, and check that the callout follows the location through the camera orbit.
- Export a base map, an image overlay, and a timing sheet. In the complete CapCut edit pack test, verify that an editor can place them on separate tracks at the intended cue, resize the overlay, and add a new image without replacing the map clip.

## Route Studio improvement plan inspired by Mappi

Drafted December 7, 2026, from the supplied screenshots and Mappi's public editor, pricing, and help pages. The screenshots show prominent destination controls, a format picker with four shapes, and a Pro timeline prompt. The paid features below come from public documentation. [Mappi editor](https://mappi.studio/create) · [Mappi pricing](https://mappi.studio/pricing) · [Mappi changelog](https://mappi.studio/changelog)

### What to build

| Area | Route Studio today | Proposed improvement |
| --- | --- | --- |
| Route setup | City search, five stops in Route Journey, frame-based timing, route strokes, and camera presets | Surface duration, stroke, and stop zoom in the existing Project panel. Add keyboard and drag reordering with explicit behavior when a route change affects existing shots. Add custom stops picked on the map or pasted as coordinates. [Mappi destination guides](https://mappi.studio/help-center) |
| Timeline | Frame-based cue snapping, exact times, motion and overlay lanes, voiceover, and editable camera presets | Add direct drag to move and handles to trim Text, Images, and Motion clips. Snap to cues and route arrivals, retain exact time fields, and support undo. Keep named-cue links when trimming the out point. Make moving a linked start an explicit action that preserves the source cue. [Mappi Studio changelog](https://mappi.studio/changelog) |
| Map design and graphics | Natural and Cinematic looks, flat map and globe, raised land, map text, and uploadable artwork for moving illustrations | Add a few original map palettes and reusable style presets. Extend the existing artwork picker to stop pins and route-leg symbols. Then add portable custom boundaries from GeoJSON alongside the existing draw tools. [Mappi map and icon guides](https://mappi.studio/help-center) |
| Route geometry | Generated flight and journey paths plus manually drawn paths for illustrations | Add editable per-leg paths using drawn waypoints or imported GPX/GeoJSON. Keep the path independent of narration timing. Evaluate automatic road and walking routes after checking coverage, licensing, and operating costs. [Mappi travel mode guide](https://mappi.studio/help-center/choose-a-travel-mode) |
| Formats and exports | 16:9 and 9:16 at 1080p and 30 fps, plus the CapCut edit pack | Add 1:1 and 4:5 with format previews beside the map. Benchmark 4K and 60 fps individually before offering them. Test animated transparency in CapCut Desktop before including it in the edit pack. [Mappi pricing](https://mappi.studio/pricing) |

### Recommended build order

1. **Built. Quick route editing and formats.** Put stop and leg shortcuts in the existing left panel and the aspect-ratio switch beside the preview. Start with the controls Route Studio already has, then add 1:1 and 4:5. Preserve the playhead, cue positions, user-selected map view, and exact timing editor when switching formats.
2. **Deferred. Direct timeline editing.** Start with Text, Images, and Motion. Add drag, trim, snap, and keyboard adjustments, with each gesture undoable as one edit. Protect locked cues and keep saved projects compatible.
3. **Map styling and geographic inputs.** Built the preview style picker, original Field Atlas and Pacific Dusk palettes, and reusable custom styles. Built custom stop pin artwork with the existing pin animation and cue controls. Built custom stops by coordinate entry or map placement in either view. Built stop reordering by drag or arrow buttons with undo, fixed leg timing and cues, and arrival links that follow their stops. Built per-leg waypoint editing by map or coordinates, with fixed endpoints and preserved timing. Built local GPX and GeoJSON import into the leg editor with validation and waypoint reduction. Built the Earth-to-city opener using editable camera keyframes and a cue-linked landing. Expand regional detail where it improves the sample routes.
4. **Advanced export and imagery.** The current CapCut desktop handoff is verified on macOS. Next test a separate animated overlay format. Benchmark higher resolution and frame rate on older and newer machines. Evaluate satellite imagery, terrain, and 3D buildings separately according to data quality, attribution, and serving costs.

For the first build, use the existing Phnom Penh → Tokyo → Seoul project. Change the first leg's duration by adjusting its departure while keeping the Tokyo arrival locked, then switch between the four output ratios and export a short sample in each. Verify that previews match the exported dimensions, locked cues stay at frames 300 and 540, and the CapCut pack uses the same aspect ratio as the finished MP4.

The first two builds can use the existing browser editor, bundled map data, and on-device export. They require neither a Mappi subscription nor an Apple Developer account. Route Studio will retain its own interface and artwork. Keep local voiceover, cue-linked camera motion, raised land, and the CapCut edit pack as the center of the documentary workflow.
