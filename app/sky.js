// Paints the sky: a curved horizon lit from behind, blended in OKLCH, with film grain.

// Colors by height, as [height, lightness, chroma, hue]. 0 is the horizon and 1 is the top.
const LIT = [[0, 0.925, 0.056, 234.8], [0.13, 0.881, 0.081, 234.8], [0.36, 0.72, 0.081, 239.6], [0.62, 0.55, 0.114, 243.8], [0.82, 0.48, 0.125, 245], [1, 0.42, 0.117, 245]];
const DIM = [[0, 0.8, 0.095, 236.6], [0.12, 0.66, 0.09, 241.3], [0.34, 0.51, 0.12, 244.6], [0.7, 0.43, 0.117, 245], [1, 0.37, 0.105, 245]];

/** One OKLCH color as red, green and blue. Colors a screen can't show lose some chroma, never their hue. */
function toRgb(L, chroma, hue) {
  const [cos, sin] = [Math.cos((hue * Math.PI) / 180), Math.sin((hue * Math.PI) / 180)];
  let linear;
  for (let C = chroma, i = 0; i < 24; C *= 0.94, i++) {
    const l = (L + 0.3963377774 * C * cos + 0.2158037573 * C * sin) ** 3;
    const m = (L - 0.1055613458 * C * cos - 0.0638541728 * C * sin) ** 3;
    const s = (L - 0.0894841775 * C * cos - 1.291485548 * C * sin) ** 3;
    linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (linear.every((v) => v > -0.0005 && v < 1.0005)) break;
  }
  return linear.map((v) => Math.min(1, Math.max(0, v))).map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

/** A smooth curve through the color stops, so there are no visible bands or corners. */
function blend(stops, x) {
  const next = stops.findIndex((s) => s[0] > x);
  const i = next < 0 ? stops.length - 2 : Math.max(0, next - 1);
  const [a, b] = [stops[i], stops[i + 1]];
  const width = b[0] - a[0];
  const t = Math.min(1, Math.max(0, (x - a[0]) / width));
  return [1, 2, 3].map((c) => {
    const slope = (j) => (stops[j + 1][c] - stops[j][c]) / (stops[j + 1][0] - stops[j][0]);
    const lean = (j) => {
      if (j === 0) return slope(0);
      if (j === stops.length - 1) return slope(j - 1);
      const [before, after] = [slope(j - 1), slope(j)];
      return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    };
    return (2 * t ** 3 - 3 * t * t + 1) * a[c] + (t ** 3 - 2 * t * t + t) * lean(i) * width + (3 * t * t - 2 * t ** 3) * b[c] + (t ** 3 - t * t) * lean(i + 1) * width;
  });
}

const STEPS = 1024;
function colorTable() {
  const pixels = new Uint8Array(STEPS * 2 * 4);
  [LIT, DIM].forEach((stops, row) => {
    for (let i = 0; i < STEPS; i++) pixels.set([...toRgb(...blend(stops, i / (STEPS - 1))).map((v) => Math.round(v * 255)), 255], (row * STEPS + i) * 4);
  });
  return pixels;
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `precision highp float;
uniform vec2 size; uniform float dpr, time, horizon, radius, light, reach, spot; uniform sampler2D colors;
float hash(vec2 v) { vec3 q = fract(vec3(v.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(float x) { float i = floor(x), f = fract(x); return mix(hash(vec2(i, 7.)), hash(vec2(i + 1., 7.)), f * f * (3. - 2. * f)); }
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr;
  float wide = size.x / dpr;
  float above = max(0., length(at - vec2(wide * .5, horizon + radius)) - radius);
  float x = (at.x - spot) / (wide * .5);                             // The light is strongest in one place...
  float drift = (soft(at.x / wide * 3. + time * .05) - .5) * .22 + (soft(at.x / wide * 7. - time * .08) - .5) * .1; // ...and never quite still.
  float lit = clamp(exp(-x * x) * light * (1. + drift), 0., 1.6);
  float up = clamp(above / (reach * (.42 + .58 * lit)), .001, .999);
  vec3 color = mix(texture2D(colors, vec2(up, .75)).rgb, texture2D(colors, vec2(up, .25)).rgb, min(lit, 1.));
  vec2 cell = floor(at * min(dpr, 1.5));
  float grain = hash(cell) + hash(cell + 71.) - 1.;
  gl_FragColor = vec4(color + grain * .045 * mix(1., .12, smoothstep(.72, 1., dot(color, vec3(.3, .55, .15)))), 1.);
}`;

/** Returns { draw(look) } or null when this browser can't do it. Sizes in look are CSS pixels. */
export function createSky(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, STEPS, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, colorTable());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  const at = Object.fromEntries(['size', 'dpr', 'time', 'horizon', 'radius', 'light', 'reach', 'spot'].map((n) => [n, gl.getUniformLocation(program, n)]));
  let [wide, tall, dpr] = [0, 0, 1];
  return {
    /** Fits the canvas on the page, or an exact number of pixels for a photo. */
    resize(exact) {
      // A soft gradient looks the same a little under full sharpness, and it's much less work.
      dpr = exact ? 1 : Math.min(1.75, window.devicePixelRatio || 1);
      [wide, tall] = exact ?? [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
      canvas.width = wide;
      canvas.height = tall;
      gl.viewport(0, 0, wide, tall);
    },
    draw(look) {
      gl.uniform2f(at.size, wide, tall);
      gl.uniform1f(at.dpr, dpr);
      for (const key of ['time', 'horizon', 'radius', 'light', 'reach', 'spot']) gl.uniform1f(at[key], look[key]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
