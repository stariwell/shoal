export const MCP_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_NAME = 'shoal-studio-mcp';
export const MCP_SERVER_VERSION = '1.0.0';

export interface McpToolDefinition {
  name: string;
  description: string;
  category: 'inspect' | 'cursor' | 'draw' | 'layers' | 'filters' | 'canvas';
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface McpUserConfig {
  /** Hard master switch: OFF by default for every user/visitor until explicitly enabled in their own settings */
  enabled: boolean;
  /** Human-readable name for this user's private MCP server endpoint */
  serverLabel: string;
  /** Allow the connected MCP client to move & operate a visible virtual cursor on this user's canvas */
  allowVirtualCursor: boolean;
  /** Render the MCP virtual cursor reticle & tool badge on canvas while piloting */
  showVirtualCursorOverlay: boolean;
  /** Allow drawing, painting, erasing, filling, shapes, and text mutations */
  allowCanvasMutations: boolean;
  /** Allow creating, modifying, reordering, locking, or deleting layers */
  allowLayerManagement: boolean;
  /** Allow running filters and Procreate adjustments (Bloom, Glitch, Halftone, Blur, etc.) */
  allowFilterTools: boolean;
  /** Keep this user's MCP session private to this browser only (never shared with room peers) */
  ownerOnlyIsolation: true;
}

export const DEFAULT_MCP_USER_CONFIG: McpUserConfig = {
  enabled: false,
  serverLabel: 'My Shoal Studio',
  allowVirtualCursor: true,
  showVirtualCursorOverlay: true,
  allowCanvasMutations: true,
  allowLayerManagement: true,
  allowFilterTools: true,
  ownerOnlyIsolation: true,
};

export interface McpVirtualCursorState {
  visible: boolean;
  x: number;
  y: number;
  tool: string;
  label?: string;
  color?: string;
  brushSize?: number;
  pressed: boolean;
  updatedAt: number;
}

export interface McpAuditEntry {
  id: string;
  tool: string;
  summary: string;
  status: 'ok' | 'blocked' | 'error';
  timestamp: number;
  durationMs?: number;
}

export interface McpBridgeCommand {
  requestId: string;
  tool: string;
  args: Record<string, unknown>;
}

export interface McpBridgeResult {
  requestId: string;
  ok: boolean;
  text?: string;
  data?: Record<string, unknown>;
  imageBase64?: string;
  mimeType?: string;
  error?: string;
}

export const MCP_STUDIO_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_canvas_state',
    category: 'inspect',
    description:
      'Inspect the current document dimensions, active tool, foreground/background colors, brush settings, Procreate settings, and full layer stack.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'cursor_move',
    category: 'cursor',
    description:
      'Move the private MCP virtual cursor smoothly to (x, y) in document coordinates, optionally showing an action label or pressed state.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'X coordinate in document pixels' },
        y: { type: 'number', description: 'Y coordinate in document pixels' },
        pressed: { type: 'boolean', description: 'Whether the virtual stylus/mouse is currently pressed' },
        label: { type: 'string', description: 'Short status label displayed next to the virtual cursor' },
        durationMs: { type: 'number', description: 'Optional smooth travel animation duration in ms (0-800)' },
      },
      required: ['x', 'y'],
    },
  },
  {
    name: 'cursor_hide',
    category: 'cursor',
    description: 'Hide the MCP virtual cursor overlay after finishing a task.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'select_tool',
    category: 'canvas',
    description:
      'Switch the active studio tool (brush, pencil, smudge, eraser, bucket, gradient, eyedropper, move, lasso, marquee-rect, marquee-ellipse, shape-rect, shape-ellipse, shape-polygon, text, pen, clone, blur-tool, dodge, burn, hand, zoom).',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Tool ID to activate' },
      },
      required: ['tool'],
    },
  },
  {
    name: 'set_color',
    category: 'draw',
    description: 'Set the active foreground and/or background color using #RRGGBB hex.',
    inputSchema: {
      type: 'object',
      properties: {
        fgColor: { type: 'string', description: 'Foreground hex color (e.g. #FFD93D)' },
        bgColor: { type: 'string', description: 'Optional background hex color (e.g. #FFFFFF)' },
      },
    },
  },
  {
    name: 'set_brush',
    category: 'draw',
    description:
      'Select any studio or Procreate brush preset (e.g. procreate-studio-pen, procreate-6b-pencil, procreate-monoline, procreate-soft-airbrush, procreate-nikko-rull, procreate-bokeh-lights, watercolor-wash) and configure brush settings.',
    inputSchema: {
      type: 'object',
      properties: {
        presetId: { type: 'string', description: 'Optional brush preset ID to load' },
        size: { type: 'number', description: 'Brush diameter in px (1-500)' },
        opacity: { type: 'number', description: 'Brush opacity 1-100' },
        flow: { type: 'number', description: 'Brush flow 1-100' },
        hardness: { type: 'number', description: 'Brush hardness 0-100' },
        smoothing: { type: 'number', description: 'Stroke smoothing / StreamLine 0-100' },
        taperStart: { type: 'number', description: 'Start taper 0-100' },
        taperEnd: { type: 'number', description: 'End taper 0-100' },
        wetness: { type: 'number', description: 'Wet mix amount 0-100' },
        scatter: { type: 'number', description: 'Tip scatter 0-100' },
      },
    },
  },
  {
    name: 'draw_stroke',
    category: 'draw',
    description:
      'Pilot the virtual cursor along a sequence of document-space points to paint, erase, or smudge directly onto the active raster layer using the live brush engine.',
    inputSchema: {
      type: 'object',
      properties: {
        points: {
          type: 'array',
          description: 'Ordered stroke path points [{ x, y, pressure? }] in document pixel coordinates',
          items: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              pressure: { type: 'number' },
            },
            required: ['x', 'y'],
          },
        },
        mode: {
          type: 'string',
          enum: ['brush', 'pencil', 'eraser', 'smudge'],
          description: 'Stroke tool mode (defaults to active tool / brush)',
        },
        color: { type: 'string', description: 'Optional #RRGGBB stroke color override' },
        size: { type: 'number', description: 'Optional brush size override' },
        opacity: { type: 'number', description: 'Optional opacity override (1-100)' },
        label: { type: 'string', description: 'Optional action label for the virtual cursor & history entry' },
        stepDelayMs: { type: 'number', description: 'Optional delay between cursor waypoints for live visual animation (0-60ms)' },
      },
      required: ['points'],
    },
  },
  {
    name: 'draw_shape',
    category: 'draw',
    description:
      'Draw a filled and/or stroked ellipse, circle, rounded rectangle, polygon, or SVG Bezier path onto the active raster layer while piloting the virtual cursor.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['ellipse', 'circle', 'rect', 'polygon', 'path'],
        },
        x: { type: 'number' },
        y: { type: 'number' },
        rx: { type: 'number' },
        ry: { type: 'number' },
        r: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' },
        cornerRadius: { type: 'number' },
        rotationDeg: { type: 'number' },
        points: {
          type: 'array',
          items: {
            type: 'object',
            properties: { x: { type: 'number' }, y: { type: 'number' } },
            required: ['x', 'y'],
          },
        },
        pathData: {
          type: 'string',
          description: 'SVG path string using M, L, Q, C, Z commands in document pixel coordinates',
        },
        fillColor: { type: 'string' },
        fillColor2: { type: 'string', description: 'Optional gradient end color' },
        strokeColor: { type: 'string' },
        strokeWidth: { type: 'number' },
        opacity: { type: 'number', description: '0.05 to 1.0' },
        label: { type: 'string' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'flood_fill',
    category: 'draw',
    description:
      'Perform a ColorDrop / Paint Bucket flood fill at (x, y) using the active foreground color (or custom hex color) and optional threshold (0-100%). Respects Procreate Reference Layers automatically.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number' },
        y: { type: 'number' },
        color: { type: 'string', description: 'Optional #RRGGBB fill color override' },
        threshold: { type: 'number', description: 'ColorDrop tolerance 0-100 (default 28)' },
      },
      required: ['x', 'y'],
    },
  },
  {
    name: 'manage_layer',
    category: 'layers',
    description:
      'Create, select, rename, reorder, duplicate, merge, delete, clear, or update properties (visible, locked, alphaLock, clippingMask, isReference, drawingAssisted, opacity, blendMode) of layers.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'select', 'update', 'duplicate', 'merge_down', 'delete', 'clear', 'reorder'],
        },
        layerId: { type: 'string' },
        name: { type: 'string' },
        visible: { type: 'boolean' },
        locked: { type: 'boolean' },
        alphaLock: { type: 'boolean' },
        clippingMask: { type: 'boolean' },
        isReference: { type: 'boolean' },
        drawingAssisted: { type: 'boolean' },
        opacity: { type: 'number' },
        blendMode: { type: 'string' },
        direction: { type: 'string', enum: ['up', 'down'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'add_text',
    category: 'draw',
    description: 'Create a styled Text layer at (x, y) on the canvas.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        color: { type: 'string' },
        fontSize: { type: 'number' },
        fontFamily: { type: 'string' },
      },
      required: ['text', 'x', 'y'],
    },
  },
  {
    name: 'apply_adjustment',
    category: 'filters',
    description:
      'Apply a live filter or Procreate adjustment to the active raster layer (gaussian-blur, motion-blur, sharpen, noise, hue-saturation, brightness-contrast, bloom, glitch, halftone, chromatic-aberration).',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          enum: [
            'gaussian-blur',
            'motion-blur',
            'sharpen',
            'noise',
            'hue-saturation',
            'brightness-contrast',
            'bloom',
            'glitch',
            'halftone',
            'chromatic-aberration',
          ],
        },
        amount: { type: 'number', description: 'Primary filter intensity 0-100' },
        radius: { type: 'number', description: 'Blur / Bloom / Halftone radius' },
        threshold: { type: 'number', description: 'Bloom threshold 0-100' },
        hue: { type: 'number', description: 'Hue shift -180..180' },
        saturation: { type: 'number', description: 'Saturation shift -100..100' },
        brightness: { type: 'number', description: 'Brightness shift -100..100' },
        contrast: { type: 'number', description: 'Contrast shift -100..100' },
      },
      required: ['filter'],
    },
  },
  {
    name: 'canvas_action',
    category: 'canvas',
    description:
      'Execute a studio-level action such as undo, redo, flip_horizontal, flip_vertical, set_symmetry, set_canvas_background, or zoom_fit.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['undo', 'redo', 'flip_horizontal', 'flip_vertical', 'set_symmetry', 'set_canvas_background', 'zoom_fit'],
        },
        symmetry: {
          type: 'string',
          enum: ['none', 'vertical', 'horizontal', 'quad', 'radial-6', 'radial-8'],
        },
        backgroundColor: { type: 'string', description: 'Hex color or "transparent"' },
      },
      required: ['action'],
    },
  },
  {
    name: 'capture_canvas_png',
    category: 'inspect',
    description: 'Capture the current composited artwork as a PNG image so the MCP client can inspect its work visually.',
    inputSchema: {
      type: 'object',
      properties: {
        maxDimension: { type: 'number', description: 'Optional max width/height in px (default 768)' },
      },
    },
  },
];

export function checkMcpToolPermission(
  toolName: string,
  config: McpUserConfig,
): { allowed: boolean; reason?: string } {
  if (!config.enabled) {
    return { allowed: false, reason: 'MCP Server is disabled in your studio settings.' };
  }
  const def = MCP_STUDIO_TOOLS.find((t) => t.name === toolName);
  if (!def) {
    return { allowed: false, reason: `Unknown MCP tool "${toolName}".` };
  }
  if (def.category === 'cursor' && !config.allowVirtualCursor) {
    return { allowed: false, reason: 'Virtual cursor control is disabled in your MCP settings.' };
  }
  if (def.category === 'draw' && !config.allowCanvasMutations) {
    return { allowed: false, reason: 'Canvas drawing & editing is disabled in your MCP settings.' };
  }
  if (def.category === 'layers' && !config.allowLayerManagement) {
    return { allowed: false, reason: 'Layer management is disabled in your MCP settings.' };
  }
  if (def.category === 'filters' && !config.allowFilterTools) {
    return { allowed: false, reason: 'Adjustments & filters are disabled in your MCP settings.' };
  }
  return { allowed: true };
}

export function buildMcpClientConfigJson(
  endpointUrl: string,
  bearerToken: string,
  serverLabel = 'shoal-studio',
): string {
  const slug =
    serverLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'shoal-studio';
  return JSON.stringify(
    {
      mcpServers: {
        [slug]: {
          type: 'http',
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
      },
    },
    null,
    2,
  );
}
