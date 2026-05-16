import { vertexShaderSource, fragmentShaderSource } from "./shaders";
import { createShader, createProgram } from "./utils";

export type WebGLController = {
  resize: () => void;
  cleanup: () => void;
};

function resizeCanvasToDisplaySize(
  canvas: HTMLCanvasElement,
  maxDpr = 2,
): boolean {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const width = Math.floor(canvas.clientWidth * dpr);
  const height = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    return true;
  }
  return false;
}

export function initWebGL(canvas: HTMLCanvasElement): WebGLController {
  const gl = canvas.getContext('webgl');
  if (!gl) {
    console.error('WebGL not supported');
    return { resize: () => { }, cleanup: () => { } };
  }
  const context = gl;

  // Set clear color to near-black (0.0, 0.0, 0.05, 1.0)
  context.clearColor(0.0, 0.0, 0.05, 1.0);

  const vs = createShader(context, context.VERTEX_SHADER, vertexShaderSource);
  const fs = createShader(context, context.FRAGMENT_SHADER, fragmentShaderSource);
  if (!vs || !fs) return { resize: () => { }, cleanup: () => { } };

  const program = createProgram(context, vs, fs);
  if (!program) return { resize: () => { }, cleanup: () => { } };

  // Triangle vertices (centered near the bottom)
  // Using a small equilateral triangle.
  const vertices = new Float32Array([
    0.0, -0.6,   // Top
    -0.15, -0.85, // Bottom left
    0.15, -0.85,  // Bottom right
  ]);

  // Create buffer
  const buffer = context.createBuffer();
  context.bindBuffer(context.ARRAY_BUFFER, buffer);
  context.bufferData(context.ARRAY_BUFFER, vertices, context.STATIC_DRAW);

  // Get attribute location
  const aPosition = context.getAttribLocation(program, 'a_position');

  let animationFrameId: number;

  function resize() {
    if (resizeCanvasToDisplaySize(canvas)) {
      context.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function draw() {
    resize();
    context.clear(context.COLOR_BUFFER_BIT);

    context.useProgram(program);
    context.enableVertexAttribArray(aPosition);
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.vertexAttribPointer(aPosition, 2, context.FLOAT, false, 0, 0);

    context.drawArrays(context.TRIANGLE_FAN, 0, 3);

    animationFrameId = requestAnimationFrame(draw);
  }

  draw();

  return {
    resize,
    cleanup: () => {
      cancelAnimationFrame(animationFrameId);
    },
  };
}
