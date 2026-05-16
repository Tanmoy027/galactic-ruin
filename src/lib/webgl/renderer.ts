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

  // Set clear color to near-black (0.0, 0.0, 0.05, 1.0)
  gl.clearColor(0.0, 0.0, 0.05, 1.0);

  const vs = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
  const fs = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
  if (!vs || !fs) return { resize: () => { }, cleanup: () => { } };

  const program = createProgram(gl, vs, fs);
  if (!program) return { resize: () => { }, cleanup: () => { } };

  // Triangle vertices (centered near the bottom)
  // Using a small equilateral triangle.
  const vertices = new Float32Array([
    0.0, -0.6,   // Top
    -0.15, -0.85, // Bottom left
    0.15, -0.85,  // Bottom right
  ]);

  // Create buffer
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

  // Get attribute location
  const aPosition = gl.getAttribLocation(program, 'a_position');

  let animationFrameId: number;

  function resize() {
    if (resizeCanvasToDisplaySize(canvas)) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function draw() {
    if (!gl) return;
    resize();
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(program);
    gl.enableVertexAttribArray(aPosition);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.TRIANGLE_FAN, 0, 3);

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
