# Route Studio

Route Studio is a browser-based 3D map editor for creating clips for CapCut and other video editors. The editor and MP4 encoder run on your computer. This web project has no Apple Developer Program requirement.

## Run locally

Use a recent Node.js release supported by Vite. Open the editor in desktop Chrome for H.264 export.

```sh
npm ci
npm run dev
```

Choose a preset, search for cities, and preview the animation. Adjust the opening and closing camera distances separately, then customize labels and route color in Map & graphics. Export an MP4 to use in your video editor, or save a project JSON to keep editing on another machine.

```sh
npm run build
npm run preview
```

The static production app goes in `dist/`. The build uses relative asset paths so it can be hosted in a project subdirectory. Camera animations, project editing, and exports need no application server or API key.

## Project layout

- `src/editor/` holds the React editor and city picker.
- `src/project.ts` defines the project format and validation.
- `src/map/` holds route geometry, camera animation, map rendering, and video export.
- `public/maps/` holds the bundled geographic datasets.
- `scripts/` holds the data preparation script.
- [Roadmap](docs/ROADMAP.md), [progress](docs/PROGRESS.md), and [map data notes](docs/MAP-DATA.md) record product and technical decisions.
