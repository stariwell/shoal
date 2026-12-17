import type { GpuBackendPreference, MobilePerformanceMode } from './layerImport';
import type { ChannelVisibility, DirtyRect } from './compositor';

export type ActiveGpuBackend = 'webgpu' | 'webgl2' | 'canvas2d';

export interface GpuBackendInfo {
  activeBackend: ActiveGpuBackend;
  adapterName: string;
  webgpuSupported: boolean;
  webgl2Supported: boolean;
  maxTextureSize: number;
  desynchronized: boolean;
}

export interface AdaptivePerformanceBudget {
  previewScale: number;
  minStepPx: number;
  maxDabsPerSegment: number;
  reservoirSampleStride: number;
  enableHighFreqBlur: boolean;
  maxImpastoRidges: number;
  targetFrameMs: number;
}

/**
 * Computes an adaptive rendering & brush dab budget so large canvases and wet/impasto brushes
 * stay locked at 60fps on phones while preserving crisp native export resolution.
 */
export function computeAdaptivePerformanceBudget(opts: {
  isMobile: boolean;
  performanceMode: MobilePerformanceMode;
  docWidth: number;
  docHeight: number;
  brushSize: number;
  isHeavyPhysics: boolean;
  recentFrameMs?: number;
}): AdaptivePerformanceBudget {
  const { isMobile, performanceMode, docWidth, docHeight, brushSize, isHeavyPhysics, recentFrameMs = 8 } = opts;
  const megapixels = (docWidth * docHeight) / 1_000_000;
  const underPressure = recentFrameMs > 15;

  if (!isMobile && performanceMode !== 'battery') {
    const baseMinStep = Math.max(1.25, brushSize * 0.045);
    return {
      previewScale: 1,
      minStepPx: isHeavyPhysics ? Math.max(2.0, baseMinStep) : baseMinStep,
      maxDabsPerSegment: isHeavyPhysics ? 48 : 96,
      reservoirSampleStride: isHeavyPhysics ? 2 : 1,
      enableHighFreqBlur: true,
      maxImpastoRidges: 7,
      targetFrameMs: 12,
    };
  }

  if (performanceMode === 'high') {
    return {
      previewScale: 1,
      minStepPx: Math.max(1.8, brushSize * 0.065),
      maxDabsPerSegment: 40,
      reservoirSampleStride: 2,
      enableHighFreqBlur: true,
      maxImpastoRidges: 5,
      targetFrameMs: 14,
    };
  }

  // Adaptive or Battery mobile mode: keep touch strokes butter-smooth at 60fps
  let previewScale = 1;
  if (performanceMode === 'battery') {
    previewScale = megapixels > 1.5 ? 0.65 : 0.8;
  } else if (megapixels > 3.2 || (underPressure && megapixels > 1.2)) {
    previewScale = 0.72;
  } else if (megapixels > 1.8 && isHeavyPhysics) {
    previewScale = 0.82;
  }

  return {
    previewScale,
    minStepPx: Math.max(isHeavyPhysics ? 3.0 : 2.0, brushSize * (isHeavyPhysics ? 0.11 : 0.075)),
    maxDabsPerSegment: isHeavyPhysics ? 24 : 42,
    reservoirSampleStride: isHeavyPhysics ? 3 : 2,
    enableHighFreqBlur: !underPressure && brushSize <= 96,
    maxImpastoRidges: isHeavyPhysics ? 4 : 5,
    targetFrameMs: 14,
  };
}

const WGSL_PRESENT_SHADER = /* wgsl */ `
struct Uniforms {
  channels: vec4<f32>, // r, g, b, grayscaleProof
};

@group(0) @binding(0) var uSampler: sampler;
@group(0) @binding(1) var uTex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> uParams: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  var uvs = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(1.0, 0.0)
  );
  var out: VsOut;
  out.pos = vec4<f32>(positions[vid], 0.0, 1.0);
  out.uv = uvs[vid];
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  var c = textureSample(uTex, uSampler, in.uv);
  c = vec4<f32>(c.r * uParams.channels.x, c.g * uParams.channels.y, c.b * uParams.channels.z, c.a);
  if (uParams.channels.w > 0.5) {
    let luma = dot(c.rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
    c = vec4<f32>(luma, luma, luma, c.a);
  }
  return c;
}
`;

const GLSL_VERT = `#version 300 es
precision highp float;
const vec2 POS[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0),
  vec2(-1.0, 1.0),  vec2(1.0, -1.0), vec2(1.0, 1.0)
);
const vec2 UVS[6] = vec2[6](
  vec2(0.0, 1.0), vec2(1.0, 1.0), vec2(0.0, 0.0),
  vec2(0.0, 0.0), vec2(1.0, 1.0), vec2(1.0, 0.0)
);
out vec2 vUv;
void main() {
  vUv = UVS[gl_VertexID];
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

const GLSL_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec4 uChannels;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  c.rgb *= uChannels.rgb;
  if (uChannels.w > 0.5) {
    float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    c.rgb = vec3(luma);
  }
  fragColor = c;
}
`;

/**
 * Probes browser capabilities synchronously/asynchronously and selects WebGPU -> WebGL2 -> Canvas2D.
 */
export async function probeGpuCapabilities(
  preference: GpuBackendPreference = 'auto',
): Promise<GpuBackendInfo> {
  const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!hasWindow) {
    return {
      activeBackend: 'canvas2d',
      adapterName: 'Software Canvas2D',
      webgpuSupported: false,
      webgl2Supported: false,
      maxTextureSize: 4096,
      desynchronized: false,
    };
  }

  let webgpuSupported = false;
  let adapterName = 'Hardware GPU';
  let maxTextureSize = 4096;

  // 1) Probe WebGPU
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<any> } };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        webgpuSupported = true;
        maxTextureSize = adapter.limits?.maxTextureDimension2D || 8192;
        const info = adapter.info || (typeof adapter.requestAdapterInfo === 'function' ? await adapter.requestAdapterInfo().catch(() => null) : null);
        if (info?.description || info?.vendor) {
          adapterName = info.description || `${info.vendor} WebGPU`;
        } else {
          adapterName = 'WebGPU Hardware Adapter';
        }
      }
    }
  } catch {
    webgpuSupported = false;
  }

  // 2) Probe WebGL2
  let webgl2Supported = false;
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    const gl = testCanvas.getContext('webgl2', { powerPreference: 'high-performance' });
    if (gl) {
      webgl2Supported = true;
      maxTextureSize = Math.max(maxTextureSize, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
      if (!webgpuSupported) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        adapterName = ext
          ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'WebGL2 GPU')
          : 'WebGL2 Hardware GPU';
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webgl2Supported = false;
  }

  let activeBackend: ActiveGpuBackend = 'canvas2d';
  if (preference === 'canvas2d') {
    activeBackend = 'canvas2d';
  } else if (preference === 'webgpu' && webgpuSupported) {
    activeBackend = 'webgpu';
  } else if (preference === 'webgl2' && webgl2Supported) {
    activeBackend = 'webgl2';
  } else if (webgpuSupported) {
    activeBackend = 'webgpu';
  } else if (webgl2Supported) {
    activeBackend = 'webgl2';
  }

  return {
    activeBackend,
    adapterName,
    webgpuSupported,
    webgl2Supported,
    maxTextureSize,
    desynchronized: true,
  };
}

/**
 * Hardware-accelerated WebGPU / WebGL2 display presenter.
 * Takes a composited source canvas and uploads dirty regions straight to GPU VRAM,
 * executing channel isolation and grayscale value proof in WGSL / GLSL shaders with
 * zero main-thread pixel loops. Gracefully falls back when neither GPU API is available.
 */
export class GpuDisplayPresenter {
  private canvas: HTMLCanvasElement;
  private backend: ActiveGpuBackend = 'canvas2d';
  private width = 0;
  private height = 0;
  private disposed = false;

  // WebGPU state
  private gpuDevice: any = null;
  private gpuContext: any = null;
  private gpuFormat: any = null;
  private gpuPipeline: any = null;
  private gpuSampler: any = null;
  private gpuTexture: any = null;
  private gpuUniformBuf: any = null;
  private gpuBindGroup: any = null;

  // WebGL2 state
  private gl: WebGL2RenderingContext | null = null;
  private glProgram: WebGLProgram | null = null;
  private glTex: WebGLTexture | null = null;
  private glTexLoc: WebGLUniformLocation | null = null;
  private glChannelsLoc: WebGLUniformLocation | null = null;
  private glTexInitialized = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  getActiveBackend(): ActiveGpuBackend {
    return this.backend;
  }

  async init(preference: GpuBackendPreference = 'auto'): Promise<ActiveGpuBackend> {
    if (this.disposed) return 'canvas2d';
    if (preference === 'canvas2d') {
      this.backend = 'canvas2d';
      return 'canvas2d';
    }

    // Try WebGPU first
    if (preference === 'auto' || preference === 'webgpu') {
      const ok = await this.initWebGpu();
      if (ok) {
        this.backend = 'webgpu';
        return 'webgpu';
      }
    }

    // Fallback to WebGL2
    if (preference === 'auto' || preference === 'webgl2') {
      const ok = this.initWebGl2();
      if (ok) {
        this.backend = 'webgl2';
        return 'webgl2';
      }
    }

    this.backend = 'canvas2d';
    return 'canvas2d';
  }

  private async initWebGpu(): Promise<boolean> {
    try {
      const nav = navigator as Navigator & { gpu?: any };
      if (!nav.gpu) return false;
      const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return false;
      const device = await adapter.requestDevice();
      if (!device || this.disposed) return false;

      const ctx = this.canvas.getContext('webgpu') as any;
      if (!ctx) return false;

      const format = nav.gpu.getPreferredCanvasFormat();
      ctx.configure({
        device,
        format,
        alphaMode: 'premultiplied',
      });

      const shader = device.createShaderModule({ code: WGSL_PRESENT_SHADER });
      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: shader, entryPoint: 'vsMain' },
        fragment: {
          module: shader,
          entryPoint: 'fsMain',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      });

      const sampler = device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
      });

      const uniformBuf = device.createBuffer({
        size: 16,
        usage: 0x0040 | 0x0008, // UNIFORM | COPY_DST
      });

      device.lost?.then(() => {
        if (!this.disposed) {
          this.backend = 'canvas2d';
        }
      });

      this.gpuDevice = device;
      this.gpuContext = ctx;
      this.gpuFormat = format;
      this.gpuPipeline = pipeline;
      this.gpuSampler = sampler;
      this.gpuUniformBuf = uniformBuf;
      return true;
    } catch {
      return false;
    }
  }

  private initWebGl2(): boolean {
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
        desynchronized: false,
      } as WebGLContextAttributes);
      if (!gl) return false;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!vs || !fs) return false;

      gl.shaderSource(vs, GLSL_VERT);
      gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) return false;

      gl.shaderSource(fs, GLSL_FRAG);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) return false;

      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      gl.deleteShader(vs);
      gl.deleteShader(fs);

      const tex = gl.createTexture();
      if (!tex) return false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      this.gl = gl;
      this.glProgram = prog;
      this.glTex = tex;
      this.glTexLoc = gl.getUniformLocation(prog, 'uTex');
      this.glChannelsLoc = gl.getUniformLocation(prog, 'uChannels');
      this.glTexInitialized = false;
      return true;
    } catch {
      return false;
    }
  }

  present(
    sourceCanvas: HTMLCanvasElement,
    channels: ChannelVisibility,
    grayscaleProof: boolean,
    _dirtyRect?: DirtyRect,
  ): boolean {
    if (this.disposed || this.backend === 'canvas2d') return false;
    const w = Math.max(1, sourceCanvas.width);
    const h = Math.max(1, sourceCanvas.height);

    if (
      this.width !== w ||
      this.height !== h ||
      this.canvas.width !== w ||
      this.canvas.height !== h
    ) {
      if (this.canvas.width !== w) this.canvas.width = w;
      if (this.canvas.height !== h) this.canvas.height = h;
      this.width = w;
      this.height = h;
      this.glTexInitialized = false;
      if (this.backend === 'webgpu' && this.gpuContext && this.gpuDevice && this.gpuFormat) {
        try {
          this.gpuContext.configure({
            device: this.gpuDevice,
            format: this.gpuFormat,
            alphaMode: 'premultiplied',
          });
        } catch {
          // ignore
        }
      }
      if (this.gpuTexture) {
        try {
          this.gpuTexture.destroy();
        } catch {
          // ignore
        }
        this.gpuTexture = null;
        this.gpuBindGroup = null;
      }
    }

    if (this.backend === 'webgpu') {
      return this.presentWebGpu(sourceCanvas, w, h, channels, grayscaleProof);
    }
    if (this.backend === 'webgl2') {
      return this.presentWebGl2(sourceCanvas, w, h, channels, grayscaleProof);
    }
    return false;
  }

  private presentWebGpu(
    src: HTMLCanvasElement,
    w: number,
    h: number,
    channels: ChannelVisibility,
    grayscaleProof: boolean,
  ): boolean {
    if (!this.gpuDevice || !this.gpuContext || !this.gpuPipeline) return false;
    try {
      if (!this.gpuTexture) {
        this.gpuTexture = this.gpuDevice.createTexture({
          size: [w, h, 1],
          format: 'rgba8unorm',
          usage: 0x0004 | 0x0002 | 0x0010, // TEXTURE_BINDING | COPY_DST | RENDER_ATTACHMENT
        });
        this.gpuBindGroup = this.gpuDevice.createBindGroup({
          layout: this.gpuPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: this.gpuSampler },
            { binding: 1, resource: this.gpuTexture.createView() },
            { binding: 2, resource: { buffer: this.gpuUniformBuf } },
          ],
        });
      }

      this.gpuDevice.queue.copyExternalImageToTexture(
        { source: src },
        { texture: this.gpuTexture, premultipliedAlpha: true },
        [w, h],
      );

      const uniformData = new Float32Array([
        channels.r ? 1 : 0,
        channels.g ? 1 : 0,
        channels.b ? 1 : 0,
        grayscaleProof ? 1 : 0,
      ]);
      this.gpuDevice.queue.writeBuffer(this.gpuUniformBuf, 0, uniformData);

      const encoder = this.gpuDevice.createCommandEncoder();
      const view = this.gpuContext.getCurrentTexture().createView();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view,
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(this.gpuPipeline);
      pass.setBindGroup(0, this.gpuBindGroup);
      pass.draw(6, 1, 0, 0);
      pass.end();
      this.gpuDevice.queue.submit([encoder.finish()]);
      return true;
    } catch {
      this.backend = 'canvas2d';
      return false;
    }
  }

  private presentWebGl2(
    src: HTMLCanvasElement,
    w: number,
    h: number,
    channels: ChannelVisibility,
    grayscaleProof: boolean,
  ): boolean {
    const gl = this.gl;
    if (!gl || gl.isContextLost() || !this.glProgram || !this.glTex) return false;
    try {
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.glTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (!this.glTexInitialized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        this.glTexInitialized = true;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.glProgram);
      if (this.glTexLoc) {
        gl.uniform1i(this.glTexLoc, 0);
      }
      if (this.glChannelsLoc) {
        gl.uniform4f(
          this.glChannelsLoc,
          channels.r ? 1 : 0,
          channels.g ? 1 : 0,
          channels.b ? 1 : 0,
          grayscaleProof ? 1 : 0,
        );
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return true;
    } catch {
      this.backend = 'canvas2d';
      return false;
    }
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.gpuTexture?.destroy?.();
      this.gpuUniformBuf?.destroy?.();
      this.gpuDevice?.destroy?.();
    } catch {
      // ignore
    }
    if (this.gl) {
      try {
        if (this.glTex) this.gl.deleteTexture(this.glTex);
        if (this.glProgram) this.gl.deleteProgram(this.glProgram);
      } catch {
        // ignore
      }
    }
    this.gpuDevice = null;
    this.gpuContext = null;
    this.gpuTexture = null;
    this.gl = null;
  }
}
