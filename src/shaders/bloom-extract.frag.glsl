#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D uAscii;
  void main() {
    vec3 c = texture(uAscii, vUv).rgb;
    float b = max(c.r, max(c.g, c.b));
    float w = smoothstep(0.20, 0.85, b);
    fragColor = vec4(c * w, 1.0);
  }
