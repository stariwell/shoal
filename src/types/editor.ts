export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'lasso-poly'
  | 'magic-wand'
  | 'crop'
  | 'eyedropper'
  | 'healing'
  | 'brush'
  | 'pencil'
  | 'clone'
  | 'eraser'
  | 'bucket'
  | 'gradient'
  | 'blur-tool'
  | 'smudge'
  | 'dodge'
  | 'burn'
  | 'pen'
  | 'path-select'
  | 'text'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-polygon'
  | 'shape-splat'
  | 'hand'
  | 'zoom';

export type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quad' | 'radial6';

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

export type BrushTipShape = 'round' | 'soft' | 'calligraphy' | 'chalk' | 'airbrush' | 'splatter';

export interface BrushSettings {
  size: number;
  hardness: number; // 0-100
  opacity: number; // 1-100
  flow: number; // 1-100
  spacing: number; // 5-200 (%)
  smoothing: number; // 0-100 (%)
  angle: number; // 0-360
  roundness: number; // 10-100 (%)
  scatter: number; // 0-100
  sizeJitter: number; // 0-100
  opacityJitter: number; // 0-100
  tipShape: BrushTipShape;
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
}

export type LayerType = 'raster' | 'vector' | 'text';

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  alphaLock?: boolean;
  clippingMask?: boolean;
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
  effects: LayerEffects;
  thumbnail?: string;
}

export interface SelectionRegion {
  type: 'rect' | 'ellipse' | 'lasso';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: Array<{ x: number; y: number }>;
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
  alphaLock?: boolean;
  clippingMask?: boolean;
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
  | 'sharpen'
  | 'noise'
  | 'pixelate'
  | 'emboss'
  | 'vignette'
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'levels'
  | 'color-balance'
  | 'threshold'
  | 'posterize';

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
  };
}
