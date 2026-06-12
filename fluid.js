(() => {
  const canvas = document.querySelector("#fluid-canvas");
  if (!canvas) return;

  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance"
  });
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!gl) {
    canvas.style.background = "radial-gradient(circle at 75% 22%, #77eaff 0, transparent 32%), radial-gradient(circle at 28% 70%, #ff79cf 0, transparent 30%), #07103f";
    return;
  }

  const vertexSource = `
    attribute vec2 a_position;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;
    uniform vec2 u_resolution;
    uniform vec2 u_pointer;
    uniform float u_time;
    uniform float u_energy;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;
      mat2 rotation = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 5; i++) {
        value += amplitude * noise(p);
        p = rotation * p * 2.03 + 13.7;
        amplitude *= 0.5;
      }
      return value;
    }

    vec3 palette(float t) {
      vec3 cyan = vec3(0.20, 0.95, 1.00);
      vec3 pink = vec3(1.00, 0.36, 0.78);
      vec3 yellow = vec3(1.00, 0.96, 0.42);
      vec3 violet = vec3(0.30, 0.22, 1.00);
      vec3 first = mix(cyan, pink, smoothstep(0.0, 0.5, fract(t)));
      vec3 second = mix(yellow, violet, smoothstep(0.5, 1.0, fract(t)));
      return mix(first, second, smoothstep(0.34, 0.72, fract(t + 0.18)));
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      vec2 p = uv - 0.5;
      p.x *= u_resolution.x / u_resolution.y;

      vec2 pointer = u_pointer - 0.5;
      pointer.x *= u_resolution.x / u_resolution.y;
      float distanceToPointer = length(p - pointer);
      float ripple = sin(distanceToPointer * 42.0 - u_time * 5.0) * exp(-distanceToPointer * 7.0) * u_energy;

      float time = u_time * 0.055;
      vec2 q = vec2(fbm(p * 2.25 + vec2(time, -time)), fbm(p * 2.25 + vec2(4.1, 2.3 - time)));
      vec2 r = vec2(fbm(p * 3.4 + q * 2.1 + ripple), fbm(p * 3.1 + q * 2.6 - ripple + 7.2));
      float field = fbm(p * 4.4 + r * 2.8 + q * 1.4);
      float bands = sin((field + r.x * 0.55 + p.x * 0.12) * 27.0 + ripple * 5.0);
      float laser = smoothstep(0.22, 0.96, abs(bands));

      vec3 base = vec3(0.018, 0.035, 0.19);
      vec3 iridescent = palette(field * 2.3 + r.y + ripple * 0.35);
      vec3 color = mix(base, iridescent, 0.46 + laser * 0.38);
      color += iridescent * pow(1.0 - abs(bands), 7.0) * 0.32;
      color += vec3(0.18, 0.45, 0.9) * exp(-distanceToPointer * 8.0) * u_energy * 0.42;

      float vignette = smoothstep(0.95, 0.18, length(p * vec2(0.74, 0.94)));
      color *= 0.58 + vignette * 0.68;
      color = pow(color, vec3(0.86));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return;

  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return;
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.useProgram(program);

  const position = gl.getAttribLocation(program, "a_position");
  const resolution = gl.getUniformLocation(program, "u_resolution");
  const pointerLocation = gl.getUniformLocation(program, "u_pointer");
  const timeLocation = gl.getUniformLocation(program, "u_time");
  const energyLocation = gl.getUniformLocation(program, "u_energy");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  let width = 1;
  let height = 1;
  let frame = 0;
  let energy = 0;
  let pointer = { x: 0.72, y: 0.34 };

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function updatePointer(event) {
    pointer.x = event.clientX / width;
    pointer.y = 1 - event.clientY / height;
    energy = Math.min(1, energy + 0.32);
  }

  function render(milliseconds = 0) {
    energy *= 0.965;
    gl.uniform2f(resolution, canvas.width, canvas.height);
    gl.uniform2f(pointerLocation, pointer.x, pointer.y);
    gl.uniform1f(timeLocation, reducedMotion ? 0.0 : milliseconds * 0.001);
    gl.uniform1f(energyLocation, reducedMotion ? 0.0 : energy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reducedMotion) frame = requestAnimationFrame(render);
  }

  window.addEventListener("pointermove", updatePointer, { passive: true });
  window.addEventListener("pointerdown", (event) => {
    updatePointer(event);
    energy = 1;
  }, { passive: true });
  window.addEventListener("touchmove", (event) => {
    const touch = event.touches[0];
    if (touch) updatePointer(touch);
  }, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(frame);
    else if (!reducedMotion) frame = requestAnimationFrame(render);
  });

  resize();
  render();
})();
