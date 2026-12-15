export type CursorStyle =
  | 'brush-outline'
  | 'brush-outline-dot'
  | 'brush-outline-cross'
  | 'precise-crosshair'
  | 'minimal-dot';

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
  | 'magic-wand'
  | 'quick-select'
  | 'crop'
  | 'eyedropper'
  | 'measure'
  | 'healing'
  | 'brush'
  | 'pencil'
  | 'clone'
  | 'eraser'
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

export interface FreeTransformState {
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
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
  | 'rough-grain'
  | 'linen'
  | 'halftone'
  | 'noise';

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

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  positionLocked?: boolean;
  alphaLock?: boolean;
  clippingMask?: boolean;
  colorTag?: LayerColorTag;
  blendIf?: LayerBlendIf;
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
  effects: LayerEffects;
  thumbnail?: string;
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
  colorTag?: LayerColorTag;
  blendIf?: LayerBlendIf;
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
  effects: LayerEffects;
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
  | 'svg';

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

export type UITheme = 'dark' | 'darkest' | 'tidal' | 'nordic' | 'ember' | 'forest' | 'medium' | 'light';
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
  activeLayerId: string | null;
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
  };
}
