export type CursorStyle =
  | 'brush-tip-preview'
  | 'brush-outline'
  | 'brush-outline-dot'
  | 'brush-outline-cross'
  | 'brush-full-crosshair'
  | 'triangle-nib'
  | 'diamond-reticle'
  | 'precise-crosshair'
  | 'minimal-dot';

export interface CursorOptions {
  /** Show exact semi-transparent live brush dab imprint under cursor */
  showImprint: boolean;
  /** Imprint opacity 0..75 (%) */
  imprintOpacity: number;
  /** Show 4 outer cardinal compass ticks around the brush silhouette */
  showCompassTicks: boolean;
  /** Show crisp center pinpoint dot */
  showCenterDot: boolean;
  /** Custom cursor accent color hex */
  accentColor: string;
  /** Show subtle live size & angle micro-badge beside cursor */
  showLiveMetrics: boolean;
}

export type SafeFrameGuide =
  | 'none'
  | 'broadcast-16-9'
  | 'reels-9-16'
  | 'portrait-4-5'
  | 'print-bleed-3mm';

export type DocumentUnit = 'px' | 'in' | 'cm' | 'mm' | 'pt' | 'pc';
export type ResolutionUnit = 'ppi' | 'ppcm';
export type ColorMode = 'RGB' | 'CMYK' | 'Grayscale';
export type BitDepth = 8 | 16;
export type ColorProfile = 'sRGB IEC61966-2.1' | 'Display P3' | 'Adobe RGB (1998)';
export type DocumentBackgroundType = 'white' | 'black' | 'transparent' | 'dark' | 'custom';
export type SpongeMode = 'saturate' | 'desaturate';

export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'lasso-poly'
  | 'lasso-magnetic'
  | 'magic-wand'
  | 'quick-select'
  | 'crop'
  | 'eyedropper'
  | 'measure'
  | 'healing'
  | 'patch'
  | 'red-eye'
  | 'brush'
  | 'pencil'
  | 'color-replace'
  | 'history-brush'
  | 'clone'
  | 'eraser'
  | 'bg-eraser'
  | 'bucket'
  | 'gradient'
  | 'blur-tool'
  | 'sharpen-tool'
  | 'smudge'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'pen'
  | 'path-select'
  | 'text'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-polygon'
  | 'shape-splat'
  | 'hand'
  | 'rotate-view'
  | 'zoom';

export type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quad' | 'radial6' | 'radial8' | 'snowflake';

export interface Point2D {
  x: number;
  y: number;
}

export type TransformMode = 'affine' | 'perspective' | 'mesh';
export type WarpPresetId = 'custom' | 'arc' | 'flag' | 'bulge' | 'tilt' | 'cylinder';

export interface FreeTransformState {
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  mode?: TransformMode;
  /** Normalized 4-corner quad offsets (TL, TR, BR, BL) in layer-local coordinates (0..width, 0..height) */
  corners?: [Point2D, Point2D, Point2D, Point2D];
  /** 16 control points (4x4 lattice defining 3x3 Bezier mesh) in layer-local coordinates */
  meshPoints?: Point2D[];
  warpPreset?: WarpPresetId;
}

export interface TracingReferenceState {
  visible: boolean;
  opacity: number; // 5..100
  dataUrl: string | null;
  name: string;
}

export interface SharedWorkspaceInfo {
  code: string;
  name: string;
  ownerName: string;
  updatedAt: string;
}

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export type BrushTipShape =
  | 'round'
  | 'soft'
  | 'calligraphy'
  | 'chalk'
  | 'airbrush'
  | 'splatter'
  | 'bristle'
  | 'rake'
  | 'charcoal'
  | 'oil'
  | 'watercolor'
  | 'custom';

export type BrushTextureId =
  | 'none'
  | 'canvas'
  | 'watercolor-paper'
  | 'rough-watercolor'
  | 'fabriano'
  | 'arches'
  | 'hot-press'
  | 'linen'
  | 'belgian-linen'
  | 'laid-pastel'
  | 'washi'
  | 'rough-grain'
  | 'halftone'
  | 'noise';

export type CanvasPaperPresetId =
  | 'smooth-studio'
  | 'cold-press-300'
  | 'rough-watercolor-640'
  | 'fabriano-artistico'
  | 'arches-cotton'
  | 'hot-press-satin'
  | 'oil-canvas'
  | 'belgian-linen'
  | 'laid-pastel'
  | 'japanese-washi';

export interface CanvasPaperSettings {
  presetId: CanvasPaperPresetId;
  strength: number; // 0..100 tooth contrast & relief visibility
  scale: number; // 50..250 (%) grain tiling scale
  tintStrength: number; // 0..100 (%) warm archival paper tone blend
  reliefLight: number; // 0..100 (%) directional raking light highlight/shadow
  coupleWithBrushes: boolean; // Auto-feed active paper heightmap into watercolor granulation & dry brushes
}

export type PerspectiveGridMode = 'none' | '1-point' | '2-point' | '3-point' | 'isometric';

export interface PerspectiveGridState {
  mode: PerspectiveGridMode;
  horizonY: number; // 0.1..0.9 normalized doc height
  vp1X: number; // -0.5..1.5 normalized doc width
  vp2X: number; // -0.5..1.5 normalized doc width
  vp3Y: number; // -0.6..1.8 normalized doc height (3-point zenith/nadir)
  density: number; // 6..24 rays per vanishing point
  opacity: number; // 10..90 (%)
  color: string;
}

export interface LayerComp {
  id: string;
  name: string;
  createdAt: string;
  layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }>;
}

export interface BrushSettings {
  presetId?: string;
  size: number;
  hardness: number; // 0-100
  opacity: number; // 1-100
  flow: number; // 1-100
  spacing: number; // 3-200 (%)
  smoothing: number; // 0-95 (%)
  pullString?: boolean; // Lazy-Nezumi pulled-string inking stabilizer
  angle: number; // 0-360
  angleFollowsStroke?: boolean; // Auto-align brush tip along stroke direction
  angleJitter?: number; // 0-100 (%)
  roundness: number; // 10-100 (%)
  roundnessJitter?: number; // 0-100 (%)
  scatter: number; // 0-200 (%)
  scatterCount?: number; // 1-8 dabs per step
  sizeJitter: number; // 0-100 (%)
  opacityJitter: number; // 0-100 (%)
  taperStart?: number; // 0-100 (%)
  taperEnd?: number; // 0-100 (%)
  // Bristle & Custom Tip
  tipShape: BrushTipShape;
  bristleCount?: number; // 4-32 filaments
  customTipDataUrl?: string;
  // Paper Grain Texture
  textureId?: BrushTextureId;
  textureScale?: number; // 25-300 (%)
  textureDepth?: number; // 0-100 (%)
  // Color Dynamics
  hueJitter?: number; // 0-100 (%)
  saturationJitter?: number; // 0-100 (%)
  brightnessJitter?: number; // 0-100 (%)
  fgBgMix?: number; // 0-100 (%)
  // Wet Paint & Mixing
  wetness?: number; // 0-100 (%) — canvas pigment pickup & carry
  paintLoad?: number; // 0-100 (%) — foreground replenishment
  wetEdges?: boolean; // Watercolor edge darkening halo
  // Dual Brush & Pressure Response
  dualBrushEnabled?: boolean;
  dualBrushTip?: BrushTipShape;
  dualBrushScale?: number; // 30-200 (%)
  dualBrushScatter?: number; // 0-100 (%)
  pressureGamma?: number; // 0.35-2.8 custom pressure response curve gamma
  // Rebelle Studio & Krita Cutting-Edge Brush Physics
  pigmentMix?: boolean; // Rebelle Kubelka-Munk subtractive pigment mixing (Blue + Yellow = Green!)
  impastoDepth?: number; // 0-100 (%) Rebelle 3D oil paint ridge highlight & shadow relief
  granulation?: number; // 0-100 (%) Rebelle watercolor pigment pooling in paper valleys
  velocitySize?: number; // -100..100 (%) Krita stroke speed-to-size tapering / flaring
  eraserMode?: boolean; // Krita instant preserve-tip eraser mode (erase with ANY brush!)
  // Corel Painter & Rebelle 5 Dynamic Paint Physics
  autoMixOnHold?: number; // 0-100 (%) Corel Hard-to-Mixer progressive morph during continuous hold/scrub
  depletionRate?: number; // 0-100 (%) Rate at which fresh paint runs out across stroke travel
  bristleStreaks?: number; // 0-100 (%) Independent multi-bristle pigment filament carry
  smudgeStrength?: number; // 0-100 (%) Spatial pixel smear blending during wet strokes
  waterDiffusion?: number; // 0-100 (%) Rebelle 5 wet-on-wet watercolor capillary bloom
  // Procreate Stabilization & StreamLine
  streamline?: number; // 0-100 (%) Procreate StreamLine smooth curve pulling
  motionFiltering?: number; // 0-100 (%) Procreate Motion Filtering wobble damping
}

export interface ProcreateQuickMenuSlot {
  id: string;
  label: string;
  action:
    | 'new-layer'
    | 'clear-layer'
    | 'flip-horizontal'
    | 'flip-vertical'
    | 'copy-canvas'
    | 'alpha-lock'
    | 'reference-layer'
    | 'drawing-assist'
    | 'merge-down'
    | 'invert-layer'
    | 'fit-screen'
    | 'eyedropper';
}

export interface ProcreatePrefs {
  colorDropThreshold: number; // 0..100 (%)
  dynamicBrushScaling: boolean;
  eyedropperHoldDelayMs: number; // 150..800
  twoFingerUndo: boolean;
  threeFingerRedo: boolean;
  showBrushCursor: boolean;
  canvasBgColor: string;
  canvasBgVisible: boolean;
  quickMenuSlots: ProcreateQuickMenuSlot[];
}

export interface VectorAnchor {
  x: number;
  y: number;
  cp1x?: number;
  cp1y?: number;
  cp2x?: number;
  cp2y?: number;
}

export interface VectorShape {
  id: string;
  kind: 'rect' | 'ellipse' | 'line' | 'polygon' | 'path';
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  fillEnabled: boolean;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number;
  sides: number;
  anchors?: VectorAnchor[];
  closed?: boolean;
}

export type VectorBooleanOp = 'unite' | 'subtract' | 'intersect' | 'exclude';

export type TextWarpStyle = 'none' | 'arc' | 'arch' | 'wave' | 'flag' | 'bulge' | 'rise';

export type TextPathMode = 'none' | 'circle' | 'arc-up' | 'arc-down' | 'wave' | 'vector-layer';

export interface TextLayerData {
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: '400' | '600' | '700';
  fontStyle: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
  x: number;
  y: number;
  warpStyle?: TextWarpStyle;
  warpBend?: number; // -100..100
  /** Text-on-a-Path layout settings */
  pathMode?: TextPathMode;
  pathLayerId?: string;
  pathRadius?: number; // 60..800 px for circle/arc/wave
  pathOffset?: number; // -100..100 (%) start position along curve
  pathFlip?: boolean; // flip text to inner/opposite side of curve
  baselineShift?: number; // -40..40 px perpendicular offset
  strokeColor?: string;
  strokeWidth?: number; // 0..16 px
}

export interface LayerEffects {
  dropShadow: {
    enabled: boolean;
    color: string;
    blur: number;
    offsetX: number;
    offsetY: number;
    opacity: number;
  };
  outerGlow: {
    enabled: boolean;
    color: string;
    blur: number;
    opacity: number;
  };
  stroke: {
    enabled: boolean;
    color: string;
    width: number;
  };
  colorOverlay?: {
    enabled: boolean;
    color: string;
    opacity: number;
  };
  innerShadow?: {
    enabled: boolean;
    color: string;
    blur: number;
    offsetX: number;
    offsetY: number;
    opacity: number;
  };
  innerGlow?: {
    enabled: boolean;
    color: string;
    blur: number;
    opacity: number;
  };
  bevelEmboss?: {
    enabled: boolean;
    depth: number; // 1..24
    angleDeg: number; // 0..360
    highlightColor: string;
    shadowColor: string;
    opacity: number; // 0..100
  };
  gradientOverlay?: {
    enabled: boolean;
    colorStart: string;
    colorEnd: string;
    angleDeg: number;
    opacity: number;
  };
  satin?: {
    enabled: boolean;
    color: string;
    angleDeg: number;
    distance: number; // 1..40
    blur: number; // 1..40
    opacity: number; // 0..100
    invert?: boolean;
  };
  patternOverlay?: {
    enabled: boolean;
    presetId: PatternPresetId;
    scale: number; // 25..300 (%)
    opacity: number; // 0..100
  };
}

export type ProofMode =
  | 'none'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia'
  | 'cmyk-gamut';

export type PatternPresetId =
  | 'checker'
  | 'stripes'
  | 'dots'
  | 'brick'
  | 'crosshatch'
  | 'hex'
  | 'paper-weave'
  | 'halftone-dots';

export interface SavedSelectionChannel {
  id: string;
  name: string;
  width: number;
  height: number;
  mask: Uint8Array;
  createdAt: string;
}

export type AdjustmentKind =
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'exposure'
  | 'color-balance'
  | 'vibrance'
  | 'photo-filter'
  | 'black-and-white'
  | 'invert'
  | 'posterize'
  | 'threshold'
  | 'gradient-map';

export interface AdjustmentLayerData {
  kind: AdjustmentKind;
  brightness?: number; // -100..100
  contrast?: number; // -100..100
  hue?: number; // -180..180
  saturation?: number; // -100..100
  lightness?: number; // -100..100
  exposure?: number; // -3..3 EV
  gamma?: number; // 0.2..3.0
  redShift?: number; // -100..100
  greenShift?: number; // -100..100
  blueShift?: number; // -100..100
  vibrance?: number; // -100..100
  filterColor?: string; // hex color for photo filter
  filterDensity?: number; // 0..100 (%)
  levels?: number; // 2..32 for posterize
  threshold?: number; // 0..255 for threshold
  gradientShadow?: string; // hex shadow stop for gradient-map
  gradientMidtone?: string; // hex midtone stop for gradient-map
  gradientHighlight?: string; // hex highlight stop for gradient-map
}

export type LayerType = 'raster' | 'vector' | 'text' | 'adjustment' | 'group';

export type LayerColorTag = 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'gray';

export interface LayerBlendIf {
  enabled: boolean;
  /** Luminance 0..255 below which pixels become fully transparent */
  blackMin: number;
  /** Luminance 0..255 feather end for dark knockout */
  blackMax: number;
  /** Luminance 0..255 feather start for bright knockout */
  whiteMin: number;
  /** Luminance 0..255 above which pixels become fully transparent */
  whiteMax: number;
}

export interface SmartFilterNode {
  id: string;
  filterType: FilterDialogType;
  label: string;
  enabled: boolean;
  opacity: number; // 0..100
  params: Record<string, number | string | boolean>;
}

export interface SmartObjectData {
  /** Immutable original source pixel snapshot (PNG dataURL) */
  sourceDataUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  sourceType: 'raster' | 'vector' | 'text';
  filters: SmartFilterNode[];
  /** Monotonic revision counter to invalidate compositor cache */
  revision: number;
}

export type AnimationLoopMode = 'loop' | 'ping-pong' | 'once';

export interface AnimationState {
  enabled: boolean;
  playing: boolean;
  fps: number; // 6..60
  loopMode: AnimationLoopMode;
  activeFrameIndex: number;
  onionSkinEnabled: boolean;
  onionPrevCount: number; // 0..4
  onionNextCount: number; // 0..4
  onionOpacity: number; // 10..80 (%)
  pinnedBgLayerId: string | null;
  pinnedFgLayerId: string | null;
  /** Optional per-layer hold duration in frames (default 1) */
  frameHolds: Record<string, number>;
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  positionLocked?: boolean;
  alphaLock?: boolean;
  clippingMask?: boolean;
  isReference?: boolean;
  drawingAssisted?: boolean;
  colorTag?: LayerColorTag;
  blendIf?: LayerBlendIf;
  linkedGroupId?: string;
  parentId?: string;
  expanded?: boolean;
  opacity: number; // 0-100
  fillOpacity: number; // 0-100
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  maskEnabled: boolean;
  maskInverted?: boolean;
  maskCanvas?: HTMLCanvasElement;
  vectorShapes?: VectorShape[];
  textData?: TextLayerData;
  adjustment?: AdjustmentLayerData;
  smartObject?: SmartObjectData;
  effects: LayerEffects;
  thumbnail?: string;
  /** Shared workspace ownership metadata so each collaborator owns their own layers */
  ownerId?: string;
  ownerName?: string;
  ownerColor?: string;
}

export interface SelectionRegion {
  type: 'rect' | 'ellipse' | 'lasso' | 'mask';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: Array<{ x: number; y: number }>;
  /** Per-pixel alpha selection matte (0..255) matching doc dimensions for exact Magic Wand / Quick Select / Color Range */
  mask?: Uint8Array;
  maskWidth?: number;
  maskHeight?: number;
  featherPx?: number;
  inverted?: boolean;
}

export interface HistorySnapshot {
  id: string;
  label: string;
  timestamp: number;
  width: number;
  height: number;
  activeLayerId: string;
  layers: SerializedLayer[];
}

export interface SerializedLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  positionLocked?: boolean;
  alphaLock?: boolean;
  clippingMask?: boolean;
  isReference?: boolean;
  drawingAssisted?: boolean;
  colorTag?: LayerColorTag;
  blendIf?: LayerBlendIf;
  linkedGroupId?: string;
  parentId?: string;
  expanded?: boolean;
  opacity: number;
  fillOpacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  maskEnabled: boolean;
  maskDataUrl?: string;
  vectorShapes?: VectorShape[];
  textData?: TextLayerData;
  adjustment?: AdjustmentLayerData;
  smartObject?: SmartObjectData;
  effects: LayerEffects;
  ownerId?: string;
  ownerName?: string;
  ownerColor?: string;
}

export type ExportFormat =
  | 'psd'
  | 'shoal'
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'avif'
  | 'tiff'
  | 'bmp'
  | 'tga'
  | 'ico'
  | 'pdf'
  | 'svg'
  | 'gif'
  | 'apng'
  | 'webm'
  | 'spritesheet-atlas'
  | 'png-sequence-zip'
  | 'rig-json';

export type RigTemplateId = 'biped' | 'quadruped' | 'chain';
export type RigToolMode = 'pose' | 'ik' | 'weight-paint' | 'add-bone';
export type RigWeightPaintMode = 'add' | 'subtract' | 'smooth';

export interface RigBone {
  id: string;
  name: string;
  parentId: string | null;
  /** Bind-pose start point in document pixels */
  bindX: number;
  bindY: number;
  /** Bind-pose length in pixels */
  length: number;
  /** Bind-pose world angle in radians */
  bindAngle: number;
  /** Local rotation delta relative to bind pose (radians) */
  poseRotation: number;
  /** Root translation delta (only meaningful on root bones) */
  poseOffsetX: number;
  poseOffsetY: number;
  /** Display color for bone & weight heatmap accent */
  color: string;
}

export interface RigMeshWeights {
  cols: number;
  rows: number;
  /** Bounding box of the rigged layer in document pixels */
  boundsX: number;
  boundsY: number;
  boundsW: number;
  boundsH: number;
  /**
   * Flat array of length (cols + 1) * (rows + 1) * boneCount
   * Stored vertex-major: weights[vertexIdx * boneCount + boneIdx] in [0..1]
   */
  values: number[];
}

export interface RigPoseKeyframe {
  id: string;
  name: string;
  frameIndex: number;
  boneRotations: Record<string, { rotation: number; offsetX: number; offsetY: number }>;
}

export interface RigSkeleton {
  id: string;
  layerId: string;
  template: RigTemplateId;
  bones: RigBone[];
  weights: RigMeshWeights;
  keyframes: RigPoseKeyframe[];
}

export interface SerializedProject {
  id: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  colorMode: 'RGB' | 'CMYK' | 'Grayscale';
  bitDepth: 8 | 16;
  activeLayerId: string;
  layers: SerializedLayer[];
  updatedAt: string;
}

export type UITheme =
  | 'dark'
  | 'darkest'
  | 'tidal'
  | 'nordic'
  | 'ember'
  | 'forest'
  | 'obsidian-rose'
  | 'medium'
  | 'porcelain'
  | 'light';
export type LocaleCode = 'en' | 'es' | 'fr' | 'de' | 'ja' | 'zh';

export interface ShortcutBinding {
  action: string;
  label: string;
  category: 'tools' | 'file' | 'edit' | 'view' | 'layer';
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface CollaboratorPresence {
  clientId: string;
  name: string;
  color: string;
  tool: string;
  cursor: { x: number; y: number } | null;
  isDrawing?: boolean;
  brushSize?: number;
  activeLayerId: string | null;
  uiCursor?: { normX: number; normY: number; target?: string; panel?: string } | null;
  lastClick?: { normX: number; normY: number; target?: string; label?: string; ts: number } | null;
}

export interface SharedLayerOwnerSummary {
  id: string; // '__shared__' for shared/unowned layers, or collaborator clientId
  name: string;
  color: string;
  layerCount: number;
  isSelf: boolean;
  isOnline: boolean;
  hidden: boolean;
}

export interface CollabChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  ts: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  color: string;
}

export interface CloudProjectSummary {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  width: number;
  height: number;
  layerCount: number;
  thumbnail: string;
  updatedAt: string;
  createdAt: string;
  version: number;
  source?: 'cloud' | 'offline';
}

export type FilterDialogType =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'radial-blur'
  | 'surface-blur'
  | 'sharpen'
  | 'high-pass'
  | 'noise'
  | 'pixelate'
  | 'halftone'
  | 'chromatic-aberration'
  | 'oil-paint'
  | 'offset'
  | 'emboss'
  | 'vignette'
  | 'spherize'
  | 'twirl'
  | 'wave'
  | 'tilt-shift'
  | 'lens-flare'
  | 'crystallize'
  | 'poster-edges'
  | 'solarize'
  | 'gradient-map'
  | 'color-grading'
  | 'photo-filter'
  | 'comic-screentone'
  | 'kuwahara'
  | 'glitch'
  | 'bloom'
  | 'film-halation'
  | 'dehaze'
  | 'polar-coords'
  | 'kaleidoscope'
  | 'median-despeckle'
  | 'woodcut'
  | 'duotone'
  | 'vibrance'
  | 'risograph'
  | 'bayer-dither'
  | 'pencil-sketch'
  | 'thermal-vision'
  | 'lens-distortion'
  | 'starburst'
  | 'motion-echo'
  | 'bilateral-denoise'
  | 'exposure-offset'
  | 'temp-tint'
  | 'channel-swap'
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'levels'
  | 'color-balance'
  | 'black-and-white'
  | 'channel-mixer'
  | 'selective-color'
  | 'shadows-highlights'
  | 'threshold'
  | 'posterize';

export interface StudioActionStep {
  id: string;
  label: string;
  command: string;
  payload?: Record<string, unknown>;
}

export interface StudioActionMacro {
  id: string;
  name: string;
  steps: StudioActionStep[];
  createdAt: string;
}

export function createDefaultLayerEffects(): LayerEffects {
  return {
    dropShadow: {
      enabled: false,
      color: '#000000',
      blur: 14,
      offsetX: 6,
      offsetY: 8,
      opacity: 60,
    },
    outerGlow: {
      enabled: false,
      color: '#31a8ff',
      blur: 16,
      opacity: 65,
    },
    stroke: {
      enabled: false,
      color: '#ffffff',
      width: 2,
    },
    colorOverlay: {
      enabled: false,
      color: '#38bdf8',
      opacity: 60,
    },
    innerShadow: {
      enabled: false,
      color: '#000000',
      blur: 10,
      offsetX: 3,
      offsetY: 4,
      opacity: 55,
    },
    innerGlow: {
      enabled: false,
      color: '#fde047',
      blur: 14,
      opacity: 55,
    },
    bevelEmboss: {
      enabled: false,
      depth: 5,
      angleDeg: 135,
      highlightColor: '#ffffff',
      shadowColor: '#000000',
      opacity: 55,
    },
    gradientOverlay: {
      enabled: false,
      colorStart: '#38bdf8',
      colorEnd: '#a855f7',
      angleDeg: 135,
      opacity: 65,
    },
    satin: {
      enabled: false,
      color: '#1e1b4b',
      angleDeg: 19,
      distance: 11,
      blur: 14,
      opacity: 45,
      invert: true,
    },
    patternOverlay: {
      enabled: false,
      presetId: 'dots',
      scale: 100,
      opacity: 45,
    },
  };
}

export function createDefaultAnimationState(): AnimationState {
  return {
    enabled: false,
    playing: false,
    fps: 12,
    loopMode: 'loop',
    activeFrameIndex: 0,
    onionSkinEnabled: true,
    onionPrevCount: 2,
    onionNextCount: 1,
    onionOpacity: 38,
    pinnedBgLayerId: null,
    pinnedFgLayerId: null,
    frameHolds: {},
  };
}
