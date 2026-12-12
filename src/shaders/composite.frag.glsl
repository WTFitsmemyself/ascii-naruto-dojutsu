#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D uAscii;
  uniform sampler2D uBloom;
  uniform vec2 uRes;
  uniform vec2 uGrid;
  uniform vec3 uAuraTint;
  uniform float uBloomGain;
  uniform float uGlitch;
  uniform float uCleanMode;
  uniform float uTime;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float ign(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  void main() {
    bool isLandscape = uRes.x > uRes.y;
    vec2 cUv = isLandscape
      ? (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 1.275
      : (vUv - 0.5) * vec2(1.0, uRes.y / uRes.x);
    vec2 eyeCenter = (uCleanMode > 0.5) ? vec2(0.0, 0.0) : vec2(0.0, isLandscape ? 0.12 : 0.08);
    float eyeDist = length(cUv - eyeCenter);
    vec3 bg = vec3(0.012, 0.016, 0.027) + uAuraTint * exp(-eyeDist * 2.8) * 0.08;

    vec2 uvG = vUv;
    float sliceActive = 0.0;
    vec3 ascii;
    vec3 bloom;

    if (uGlitch > 0.005) {
      float tStep = floor(uTime * 45.0);
      float bandCoarse = floor(vUv.y * 45.0);
      float bandFine = floor(vUv.y * uGrid.y);
      float actC = step(0.79, hash21(vec2(bandCoarse, tStep)));
      float actF = step(0.83, hash21(vec2(bandFine, tStep + 19.3)));
      sliceActive = max(actC, actF * 0.75);

      float rawShift = (hash21(vec2(bandCoarse * 3.1 + bandFine * 0.7, tStep + 7.1)) - 0.5) * 0.085 * uGlitch * sliceActive;
      float snapShift = floor(rawShift * uGrid.x + 0.5) / uGrid.x;
      uvG.x = clamp(vUv.x + snapShift, 0.0, 1.0);

      vec2 eyeDir = normalize(cUv - eyeCenter + vec2(1e-4));
      float deltaX = (0.008 + 0.018 * sliceActive) * uGlitch;
      vec2 radialScale = isLandscape ? vec2(uRes.y / uRes.x, 1.0) : vec2(1.0, uRes.x / uRes.y);
      vec2 offR = vec2(deltaX, 0.0) + eyeDir * radialScale * (0.005 * eyeDist * uGlitch);
      vec2 offB = vec2(-deltaX * 1.15, 0.0) - eyeDir * radialScale * (0.006 * eyeDist * uGlitch);

      vec2 uvR = clamp(uvG + offR, 0.0, 1.0);
      vec2 uvB = clamp(uvG + offB, 0.0, 1.0);

      ascii = vec3(
        texture(uAscii, uvR).r,
        texture(uAscii, uvG).g,
        texture(uAscii, uvB).b
      ) * (1.0 + 0.25 * sliceActive * uGlitch);

      bloom = vec3(
        texture(uBloom, uvR).r,
        texture(uBloom, uvG).g,
        texture(uBloom, uvB).b
      ) * (1.0 + 0.20 * sliceActive * uGlitch);
    } else {
      ascii = texture(uAscii, vUv).rgb;
      bloom = texture(uBloom, vUv).rgb;
    }

    float scanWave = 0.5 + 0.5 * sin(gl_FragCoord.y * 1.745329);
    vec3 fg = ascii + bloom * (0.52 * uBloomGain);
    vec3 col = bg * (1.0 - 0.012 * scanWave) + fg * (1.0 - 0.045 * scanWave);

    float vig = 1.0 - 0.36 * smoothstep(0.55, 1.25, length((vUv - 0.5) * vec2(1.1, 1.0)));
    col *= vig;
    col = col / (1.0 + col * 0.12);

    float d1 = ign(gl_FragCoord.xy);
    float d2 = ign(gl_FragCoord.xy + vec2(17.0, 31.0));
    float tri = (d1 + d2 - 1.0);
    vec3 chOff = vec3(
      tri,
      ign(gl_FragCoord.xy + vec2(43.0, 11.0)) + ign(gl_FragCoord.xy + vec2(7.0, 59.0)) - 1.0,
      ign(gl_FragCoord.xy + vec2(29.0, 73.0)) + ign(gl_FragCoord.xy + vec2(61.0, 19.0)) - 1.0
    );
    col += chOff * (1.45 / 255.0);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
