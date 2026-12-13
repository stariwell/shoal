# ChromaStudio Pro — Web Photoshop Clone

A responsive, full-stack web raster and vector photo editor modeled after Adobe Photoshop CC, built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Canvas2D**, **ag-psd**, **Express**, **WebSockets (`ws`)**, and **PWA Workbox offline support**.

## Core Features

- **Photoshop-Class Interface**: Authentic dark mode workspace (plus Darkest, Medium Gray, and Light Studio themes), 10-menu top bar (`File` through `Help`), contextual Tool Options bar, 1/2-column collapsible Tool Dock, dynamic Pixel Rulers, document tabs, docked right panels, and responsive mobile drawer/toolbar.
- **Layers & Compositing**: Unlimited Raster, Vector, and Type layers with 16 standard Photoshop blend modes (`Normal`, `Multiply`, `Screen`, `Overlay`, `Color Dodge`, `Hard Light`, `Soft Light`, `Difference`, `Luminosity`, etc.), Opacity & Fill sliders, Layer Effects (`fx`: Drop Shadow, Outer Glow, Stroke), visibility/lock toggles, reordering, Merge Down, Flatten, Channels isolation (`R`/`G`/`B`), and 25-step clickable History time-travel.
- **Advanced Brush Engine**: Stamp-interpolated painting with Hardness, Opacity, Flow, Spacing, EMA Stroke Smoothing, Angle, Roundness, Scatter, Size/Opacity Jitter, and 6 brush tip presets (Soft Round, Hard Round, Airbrush, Calligraphy, Dry Chalk, Ink Splatter), plus Pencil, Clone Stamp (`Alt+Click`), Eraser, Dodge, Paint Bucket, and Linear/Radial Gradient tools.
- **Vector & Typography Tools**: Cubic Bezier Pen Tool with draggable control handles, Rectangle/Ellipse/Line/Polygon shapes, SVG path export, and editable Type layers.
- **Filters & Adjustments**: Real-time preview dialog for Gaussian Blur, Motion Blur, Unsharp Mask/Sharpen, Add Noise, Mosaic Pixelate, Emboss, Lens Vignette, Brightness/Contrast, Hue/Saturation, Levels, Color Balance, Threshold, Posterize, plus instant Invert, Grayscale, Sepia, Auto Contrast, and Sobel Find Edges.
- **Native Adobe PSD Support**: Import layered `.psd` files and export true multi-layer `.psd` binary files via `ag-psd`, plus PNG, JPEG, WebP, SVG, Clipboard copy, and Social Media quick-share.
- **Real-Time Multi-User Collaboration**: Server-authoritative WebSocket rooms (`/ws`) with live teammate cursors, tool/presence indicators, synchronized brush strokes, layer updates, vector additions, and in-room team chat.
- **Cloud Sync, Auth & Offline PWA**: Server-side `scrypt`-hashed authentication with HMAC-signed Bearer tokens, persistent cloud project vault (`/api/projects`), offline IndexedDB storage for large multi-layer files, and installable PWA service worker caching.
- **Localization & Customization**: 6 built-in languages (`EN`, `ES`, `FR`, `DE`, `JA`, `ZH`), live keyboard shortcut rebinding with conflict detection, and customizable toolbar tools.

## Getting Started

```bash
npm install
npm run dev      # Starts Express + Vite + WebSocket server on port 3000
npm test         # Runs deterministic Node unit tests
npm run lint     # Runs ESLint across src/ and server.ts
npm run build    # Builds production SPA + PWA service worker
npm start        # Runs production server on port 3000
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for system architecture, WebSocket protocol, and security safeguards.