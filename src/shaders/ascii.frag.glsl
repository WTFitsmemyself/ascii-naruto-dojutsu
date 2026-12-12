#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D uScene;
  uniform sampler2D uAtlas;
  uniform vec2 uRes;
  uniform vec2 uGrid;
  uniform vec3 uDarkTint;
  uniform float uCleanMode;
  uniform float uTime;

  const float PI = 3.14159265359;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float energy(vec3 c) { return mix(luma(c), max(c.r, max(c.g, c.b)), 0.68); }

  void main() {
    vec2 cellSize = uRes / uGrid;
    vec2 cell = floor(gl_FragCoord.xy / cellSize);
    vec2 localUv = fract(gl_FragCoord.xy / cellSize);
    localUv.y = 1.0 - localUv.y;

    vec2 cellCenterUv = (cell + 0.5) / uGrid;

    vec3 avgRgb = vec3(0.0);
    float avgInk = 0.0;
    float maxL = 0.0;
    float minL = 10.0;
    vec2 stepUv = (1.0 / uGrid) * 0.30;
    for (int iy = -1; iy <= 1; iy++) {
      for (int ix = -1; ix <= 1; ix++) {
        vec4 s = texture(uScene, clamp(cellCenterUv + vec2(float(ix), float(iy)) * stepUv, 0.0, 1.0));
        avgRgb += s.rgb;
        avgInk += s.a;
        float e = energy(s.rgb);
        maxL = max(maxL, e);
        minL = min(minL, e);
      }
    }
    avgRgb /= 9.0;
    avgInk /= 9.0;

    vec4 centerS = texture(uScene, clamp(cellCenterUv, 0.0, 1.0));
    float inkVoid = mix(avgInk, centerS.a, 0.72);

    vec2 dx = vec2(1.0 / uGrid.x, 0.0);
    vec2 dy = vec2(0.0, 1.0 / uGrid.y);
    vec4 sR = texture(uScene, clamp(cellCenterUv + dx, 0.0, 1.0));
    vec4 sL = texture(uScene, clamp(cellCenterUv - dx, 0.0, 1.0));
    vec4 sU = texture(uScene, clamp(cellCenterUv + dy, 0.0, 1.0));
    vec4 sD = texture(uScene, clamp(cellCenterUv - dy, 0.0, 1.0));
    minL = min(minL, min(min(energy(sR.rgb), energy(sL.rgb)), min(energy(sU.rgb), energy(sD.rgb))));

    float gx = (energy(sR.rgb) - energy(sL.rgb)) + (sL.a - sR.a) * 0.55;
    float gy = (energy(sU.rgb) - energy(sD.rgb)) + (sD.a - sU.a) * 0.55;
    float gradMag = length(vec2(gx, gy));

    vec3 finalRgb = mix(avgRgb, centerS.rgb, 0.38);
    float L = energy(finalRgb);
    float glyphIdx = 0.0;

    if (inkVoid > 0.44) {
      float h = hash12(cell);
      glyphIdx = (h < 0.45) ? 1.0 : ((h < 0.82) ? 2.0 : 4.0);
      finalRgb = uDarkTint * (0.78 + 0.32 * h);
    } else if (gradMag > 0.72 && maxL > 0.22 && minL < 0.05 && inkVoid < 0.25) {
      float ang = atan(gx, -gy);
      float normAng = mod(ang + PI * 1.125, PI) / PI;
      float edgeBin = floor(normAng * 4.0);
      glyphIdx = 15.0 + clamp(edgeBin, 0.0, 3.0);
    } else if (L < 0.022) {
      bool isLandscape = uRes.x > uRes.y;
      vec2 cUv = isLandscape
        ? (cellCenterUv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 1.275
        : (cellCenterUv - 0.5) * vec2(1.0, uRes.y / uRes.x);
      vec2 eyeCenter = (uCleanMode > 0.5) ? vec2(0.0, 0.0) : vec2(0.0, isLandscape ? 0.12 : 0.08);
      float auraDist = length(cUv - eyeCenter);
      float dustMask = exp(-auraDist * 2.2);
      float h = hash12(cell);
      if (h > 0.86 && auraDist < 1.35) {
        glyphIdx = (h > 0.94) ? 2.0 : 1.0;
        finalRgb = uDarkTint * (0.36 * dustMask);
      } else {
        glyphIdx = 0.0;
      }
    } else {
      float shaped = pow(clamp(L, 0.0, 1.0), 0.84);
      glyphIdx = floor(shaped * 14.99);
    }

    float atlasU = (glyphIdx + clamp(localUv.x, 0.02, 0.98)) / 19.0;
    float atlasV = clamp(localUv.y, 0.02, 0.98);
    float glyphMask = texture(uAtlas, vec2(atlasU, atlasV)).r;

    vec3 charCol = finalRgb * 1.32 * glyphMask;
    fragColor = vec4(charCol, glyphMask);
  }
