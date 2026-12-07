# Route Studio

Route Studio is a browser-based globe and flat map editor for creating clips for CapCut and other video editors. The editor and MP4 encoder run on your computer. This web project has no Apple Developer Program requirement.

## Run locally

Use a recent Node.js release supported by Vite. Open the editor in desktop Chrome for H.264 export.

```sh
npm ci
npm run dev
```

On desktop, the left **Project** panel holds animation presets and route stops. The right panel holds **Map**, **Camera**, **Graphics**, and **Video** settings. Drag the dividers beside the preview to resize each side panel. On taller desktop windows, drag the horizontal divider to give more space to the preview or timeline. Focus a divider and use the arrow keys to resize by keyboard. Double-click a divider to reset it, or use **Reset panel sizes** in the preview toolbar. **Focus preview** hides the side panels. Route Studio remembers panel sizes in the current browser.

In the timeline, click or drag the ruler to scrub and switch its zoom between Fit, 2×, and 4×. Add cues with **M** and drag unlocked markers on the same ruler. Choose a lane or clip to open its controls. On desktop, the timing controls scroll independently so the map stays in view. Press **Space** to play or pause, or **←** and **→** to step a frame when an input is unfocused.

Choose a preset, search for cities, and preview the animation. Adjust the opening and closing camera distances separately. Customize route callouts and line color in the **Graphics** inspector.

Choose **Flat Map** or **3D Globe** in **Map**. Both views use the same playhead, route timing, and camera keyframes. In Flat Map, camera movement becomes pan and zoom. Turn city names, country names, regional names, and administrative boundaries on individually. Use **Pin or hide individual labels** to override the automatic zoom rules. Regional names and boundaries cover Cambodia and Japan according to the bundled Natural Earth release. [Map data and coverage](docs/MAP-DATA.md)

Use **Map style** above the preview to switch among Cinematic, Natural, Field Atlas, and Pacific Dusk. **Customize** edits map colors in Flat Map and the color grade in 3D Globe. **Apply** keeps the style in this project. **Save & apply** also adds it to the current browser's style library for other projects. The active style travels with the project file and renders in MP4s and CapCut edit packs.

For Flight or Route Journey, choose **Set precise timing** in the Route timeline. Enter departures, arrivals, and the clip end in `MM:SS:FF` at 30 fps. The gap between one arrival and the next departure is the hold. Press **M** to add a cue at the current frame, then name or lock it. Precise route clips can run up to 60 seconds.

With precise timing enabled, open **Camera keyframes** and choose Follow Route, Zoom to Location, Hold on Location, Orbit Location, or Earth to City. Preview the move, then apply it to create editable keyframes. Drag the diamonds or enter exact times, and link a keyframe to a named cue to keep its timing synchronized.

**Earth to City** opens on the full globe and zooms toward a selected route stop. Set **End at cue** to match the landing to your narration. In Flat Map the same shot plays as a wide map zoom.

Import a local audio file in **Voiceover preview**. Seek on the waveform and play from that point to hear the voiceover in sync with the map. Use **Voiceover start** to delay the track. The project saves that offset. Reattach the audio after reopening the project or reloading the page.

Choose **Add stop** or open an existing stop in the **Project** panel. Select **Custom stop**, give it a name, and enter latitude and longitude or choose **Pick on map**. On the map, click the point or move the crosshair with the arrow keys and press Enter. Select **Save stop** to confirm. Reopening a custom stop lets you edit its name and coordinates while keeping its pin, zoom, and links. Custom stops work in either map view and do not infer a country or flag.

Use **Reorder stops** in the Project panel for a Route Journey or Flight. Drag a grip or use the up and down buttons, then choose **Done**. The playhead, leg timing, and named cues keep their frame positions. An arrival-linked effect follows its stop in the new order, and camera shots retain their keyframes and follow the revised route. A leg's line style applies whenever the same two stops are consecutive in the same direction. Use **Undo** to restore the previous order.

Open a leg between two stops and choose **Edit path**. Click waypoints in travel order or enter latitude and longitude. Select a waypoint to move or remove it, then choose **Save path**. A custom path keeps its stop endpoints, departure, arrival, and easing. It applies to the same pair of consecutive stops in the same direction. **Reset leg path** restores the direct route. Route timeline undo can restore either edit.

Choose **Import GPX or GeoJSON** inside **Edit path** to load a local track as a draft. Use one continuous GPX track or route, or a GeoJSON line. Route Studio fits the draft in the preview, simplifies dense tracks to the waypoint limit, and aligns the track direction with the leg's stops. Review or edit the waypoints, then choose **Save path**. The stop locations and timing stay in place.

In the **Project** panel, expand the row between two stops to set the leg's travel time, pattern, or color. Travel time moves the departure and keeps the arrival in place. Enable precise timing in that row if the project uses automatic timing. A stop's **Camera zoom** adjusts framing around that location and leaves the camera keyframes editable. Use the format switch above the preview for 16:9, 9:16, 4:5, or 1:1. Both MP4 and CapCut pack exports use the selected format.

In the **Graphics** inspector, open **Country effects** for fill and border presets, custom colors, and timed fades, outlines, or emphasis pulses. Open **Stop pins** to change a route stop’s pin style, color, size, or callout visibility. **Upload pin artwork** accepts PNG, JPEG, and WebP. Use a transparent image for a cutout, with the tip at the bottom center to align it with the stop. **Use default marker** removes the upload and keeps the animation settings. The project embeds the artwork, and both MP4 and the CapCut pack render it onto the map. Both effects can start at an arrival, a named cue, or an exact time. **Preview effect** plays from just before the start so you can hear it against the voiceover.

In **Graphics → Raised land**, choose a country, Cambodian province or municipality, or Japanese prefecture. To use your own area, pause the globe where you want to draw, choose **Draw custom region**, and click at least three corners. Name the area and select **Save outline**. Use **Redraw outline** to replace its shape while keeping its animation settings. Set its visual height, surface color, and side color. Start the rise at an arrival, named cue, or exact time. Set how long the land takes to rise, hold, and lower, or hold it up for the rest of the clip. Use **3D Globe** to see the extrusion. Edit tilt and bearing on individual camera keyframes, or apply **Orbit Location** to keep the camera moving around a route stop.

Open **Graphics → Route line styles** to style the entire route or individual legs. Line width is measured in output pixels. Choose a pattern, color, opacity, arrowhead, and animation. Use an explicit effect time range when you want the line animation to have its own timing.

Open **Images** at the bottom of the timeline to import PNG, JPEG, or WebP. Give each image an in and out point, or link the start to a named cue or route arrival. Place it on the screen or attach it to a route stop. Size, opacity, layer order, and entrance and exit transitions are editable. The project embeds optimized copies of the images. The original files stay on your device.

Open **Motion** in the timeline, then select **Draw path** and click the points in travel order on either map view. Choose an airplane, car, ship, or arrow, or upload your own PNG, JPEG, or WebP artwork. Set the in and out points, link the start to a cue or arrival, and adjust easing, start and end size, and rotation. The illustration can follow the path or keep a fixed screen angle. Uploaded artwork travels with the project.

Open **Text → Add map text** in the timeline, type a callout, and click its anchor on the flat map or 3D globe. Set its in and out points, size, accent color, and optional fade. Link the start to a named cue or route arrival to keep it in sync with narration. **Move anchor** changes the location while keeping the timing and style.

Use **Download MP4** for a finished silent animation. Choose **CapCut pack** to download a ZIP with map clips split at named cues, PNGs for the Images track, a frame-accurate timing sheet, and the editable Route Studio project. Extract the ZIP and open `START-HERE.txt`. Map clips include camera moves, text, and moving illustrations. Add your original narration in CapCut. A stop-linked image PNG shows one reference position. Use the source PNG and keyframe it in CapCut when it needs to follow the map.

```sh
npm run build
npm run preview
```

The static production app goes in `dist/`. The build uses relative asset paths so it can be hosted in a project subdirectory. Camera animations, project editing, and exports need no application server or API key.

## Project layout

- `src/editor/` holds the React editor and city picker.
- `src/project.ts` defines the project format and validation.
- `src/timeline.ts` defines route timing, cues, and the frame evaluator.
- `src/map/` holds route geometry, camera animation, map rendering, and video export.
- `public/maps/` holds the bundled geographic datasets.
- `scripts/` holds the data preparation script.
- [Roadmap](docs/ROADMAP.md), [next build brief](docs/NEXT-BUILD.md), [progress](docs/PROGRESS.md), and [map data notes](docs/MAP-DATA.md) record product and technical decisions.
