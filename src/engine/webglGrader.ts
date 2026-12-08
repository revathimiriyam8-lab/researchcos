import type { ColorGrade, CompareMode } from '../types/studio.ts';
import { bakeGradeTo3DLutTexture } from './colorScience.ts';

const VERTEX_SHADER = `
attribute vec2 a_pos;
attribute vec2 a_texCoord;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
  v_uv = a_texCoord;
}
`;

const FRAGMENT_SHADER = `
precision mediump float;

uniform sampler2D u_video;
uniform sampler2D u_lut;
uniform float u_lutSize;
uniform int u_compareMode;
uniform float u_splitPos;
uniform int u_bypass;
uniform float u_vignetteAmount;
uniform float u_vignetteMidpoint;
uniform float u_vignetteFeather;
uniform float u_grainAmount;
uniform float u_grainSize;
uniform float u_time;
uniform vec2 u_resolution;

varying vec2 v_uv;

vec3 sample3DLut(vec3 color) {
  float s = u_lutSize;
  float maxIdx = s - 1.0;
  vec3 c = clamp(color, 0.0, 1.0);

  float bluePos = c.b * maxIdx;
  float b0 = floor(bluePos);
  float b1 = min(maxIdx, b0 + 1.0);
  float bFrac = bluePos - b0;

  float rCoord = (c.r * maxIdx + 0.5) / s;
  float u0 = (b0 + rCoord) / s;
  float u1 = (b1 + rCoord) / s;
  float v = (c.g * maxIdx + 0.5) / s;

  vec3 slice0 = texture2D(u_lut, vec2(u0, v)).rgb;
  vec3 slice1 = texture2D(u_lut, vec2(u1, v)).rgb;
  return mix(slice0, slice1, bFrac);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 applySpatialEffects(vec3 col, vec2 uv) {
  if (u_vignetteAmount > 0.001) {
    vec2 centered = (uv - 0.5) * 2.0;
    float dist = length(centered * vec2(1.0, 0.92));
    float inner = mix(0.25, 0.95, u_vignetteMidpoint);
    float feather = max(0.15, u_vignetteFeather * 1.1);
    float vig = smoothstep(inner, inner + feather, dist);
    col *= (1.0 - vig * u_vignetteAmount * 0.85);
  }

  if (u_grainAmount > 0.001) {
    vec2 grainCoord = floor((uv * u_resolution) / max(0.5, u_grainSize));
    float n1 = hash12(grainCoord + vec2(u_time * 13.7, u_time * 7.3));
    float n2 = hash12(grainCoord + vec2(u_time * 5.1 + 19.4, u_time * 11.9));
    float noise = (n1 + n2 - 1.0);
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float midWeight = 1.0 - abs(luma * 2.0 - 1.0) * 0.45;
    col += vec3(noise * u_grainAmount * 0.14 * midWeight);
  }

  return clamp(col, 0.0, 1.0);
}

void main() {
  vec2 sampleUv = v_uv;
  bool showOriginal = (u_bypass == 1);

  if (u_compareMode == 1) {
    if (v_uv.x < u_splitPos) {
      showOriginal = true;
    }
  } else if (u_compareMode == 2) {
    if (v_uv.x < 0.5) {
      sampleUv = vec2(v_uv.x * 2.0, v_uv.y);
      showOriginal = true;
    } else {
      sampleUv = vec2((v_uv.x - 0.5) * 2.0, v_uv.y);
    }
  }

  vec4 tex = texture2D(u_video, sampleUv);
  if (showOriginal) {
    gl_FragColor = vec4(tex.rgb, 1.0);
    return;
  }

  vec3 graded = sample3DLut(tex.rgb);
  graded = applySpatialEffects(graded, sampleUv);
  gl_FragColor = vec4(graded, 1.0);
}
`;

export const PREVIEW_LUT_SIZE = 17;

export class WebGLGrader {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private videoTexture: WebGLTexture | null = null;
  private lutTexture: WebGLTexture | null = null;
  private currentLutBytes: Uint8Array | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private scopeCanvas: HTMLCanvasElement;
  private scopeCtx: CanvasRenderingContext2D | null;
  private isDisposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.scopeCanvas = document.createElement('canvas');
    this.scopeCanvas.width = 180;
    this.scopeCanvas.height = 102;
    this.scopeCtx = this.scopeCanvas.getContext('2d', { willReadFrequently: true });

    const gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: true,
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
    });

    if (gl) {
      this.gl = gl;
      this.initWebGL(gl);
    } else {
      this.fallbackCtx = canvas.getContext('2d', { willReadFrequently: true });
    }
  }

  private compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Unable to allocate WebGL shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader compile error: ${log}`);
    }
    return shader;
  }

  private initWebGL(gl: WebGLRenderingContext): void {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

    const prog = gl.createProgram();
    if (!prog) throw new Error('Unable to create WebGL program');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Shader link error: ${gl.getProgramInfoLog(prog)}`);
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;
    gl.useProgram(prog);

    const vertices = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
      -1,  1, 0, 0,
       1, -1, 1, 1,
       1,  1, 1, 0,
    ]);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);

    const uvLoc = gl.getAttribLocation(prog, 'a_texCoord');
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    const vTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, vTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.videoTexture = vTex;

    const lTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.lutTexture = lTex;

    const names = [
      'u_video',
      'u_lut',
      'u_lutSize',
      'u_compareMode',
      'u_splitPos',
      'u_bypass',
      'u_vignetteAmount',
      'u_vignetteMidpoint',
      'u_vignetteFeather',
      'u_grainAmount',
      'u_grainSize',
      'u_time',
      'u_resolution',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }

    gl.uniform1i(this.uniforms.u_video, 0);
    gl.uniform1i(this.uniforms.u_lut, 1);
    gl.uniform1f(this.uniforms.u_lutSize, PREVIEW_LUT_SIZE);
  }

  public updateGrade(grade: ColorGrade): void {
    if (this.isDisposed) return;
    const lutBytes = bakeGradeTo3DLutTexture(grade, PREVIEW_LUT_SIZE);
    this.currentLutBytes = lutBytes;

    if (this.gl && this.lutTexture) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        PREVIEW_LUT_SIZE * PREVIEW_LUT_SIZE,
        PREVIEW_LUT_SIZE,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        lutBytes
      );
    }
  }

  public renderFrame(
    video: HTMLVideoElement,
    grade: ColorGrade,
    options: {
      compareMode: CompareMode;
      splitPosition: number;
      bypass: boolean;
      resolutionScale: number;
      timeSec: number;
    }
  ): ImageData | null {
    if (this.isDisposed || video.readyState < 2 || video.videoWidth === 0) {
      return null;
    }

    const targetW = Math.max(160, Math.round(video.videoWidth * options.resolutionScale));
    const targetH = Math.max(90, Math.round(video.videoHeight * options.resolutionScale));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    if (this.gl && this.program && this.videoTexture) {
      const gl = this.gl;
      gl.viewport(0, 0, targetW, targetH);
      gl.useProgram(this.program);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

      const modeInt =
        options.compareMode === 'split'
          ? 1
          : options.compareMode === 'side-by-side'
            ? 2
            : 0;

      gl.uniform1i(this.uniforms.u_compareMode, modeInt);
      gl.uniform1f(this.uniforms.u_splitPos, options.splitPosition);
      gl.uniform1i(this.uniforms.u_bypass, options.bypass ? 1 : 0);
      gl.uniform1f(this.uniforms.u_vignetteAmount, grade.effects.vignetteAmount / 100);
      gl.uniform1f(this.uniforms.u_vignetteMidpoint, grade.effects.vignetteMidpoint / 100);
      gl.uniform1f(this.uniforms.u_vignetteFeather, grade.effects.vignetteFeather / 100);
      gl.uniform1f(this.uniforms.u_grainAmount, grade.effects.grainAmount / 100);
      gl.uniform1f(this.uniforms.u_grainSize, grade.effects.grainSize);
      gl.uniform1f(this.uniforms.u_time, (options.timeSec % 60) + 0.13);
      gl.uniform2f(this.uniforms.u_resolution, targetW, targetH);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (this.fallbackCtx) {
      const ctx = this.fallbackCtx;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      if (!options.bypass && this.currentLutBytes) {
        const img = ctx.getImageData(0, 0, targetW, targetH);
        const d = img.data;
        const lut = this.currentLutBytes;
        const s = PREVIEW_LUT_SIZE;
        const maxIdx = s - 1;
        const splitX =
          options.compareMode === 'split' ? Math.floor(targetW * options.splitPosition) : -1;

        for (let y = 0; y < targetH; y++) {
          for (let x = 0; x < targetW; x++) {
            if (x < splitX) continue;
            const p = (y * targetW + x) * 4;
            const ri = Math.round((d[p] / 255) * maxIdx);
            const gi = Math.round((d[p + 1] / 255) * maxIdx);
            const bi = Math.round((d[p + 2] / 255) * maxIdx);
            const lOff = (gi * s * s + bi * s + ri) * 4;
            d[p] = lut[lOff];
            d[p + 1] = lut[lOff + 1];
            d[p + 2] = lut[lOff + 2];
          }
        }
        ctx.putImageData(img, 0, 0);
      }
    }

    if (this.scopeCtx) {
      this.scopeCtx.drawImage(
        this.canvas,
        0,
        0,
        this.scopeCanvas.width,
        this.scopeCanvas.height
      );
      return this.scopeCtx.getImageData(
        0,
        0,
        this.scopeCanvas.width,
        this.scopeCanvas.height
      );
    }
    return null;
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.gl) {
      if (this.videoTexture) this.gl.deleteTexture(this.videoTexture);
      if (this.lutTexture) this.gl.deleteTexture(this.lutTexture);
      if (this.program) this.gl.deleteProgram(this.program);
    }
  }
}
