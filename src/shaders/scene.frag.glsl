#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;

  uniform vec2 uRes;
  uniform float uTime;
  uniform vec2 uGaze;
  uniform float uBlink;
  uniform float uSquint;
  uniform float uCleanMode;
  uniform int uEyeMode;
  uniform float uTomoeCount;
  uniform float uRot;
  uniform float uWake;
  uniform float uMangekyo;
  uniform float uTearProg;
  uniform float uCrossExt;
  uniform float uByakuganSpread;
  uniform float uByakuganPulse;
  uniform float uBloomPulse;
  uniform vec4 uShockwaves[2];
  uniform vec2 uShockB[2];

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      s += a * noise2(p);
      p = m * p * 2.03;
      a *= 0.5;
    }
    return s;
  }

  vec2 rotCW(vec2 uv, float cwAng) {
    float c = cos(cwAng), s = sin(cwAng);
    return vec2(c * uv.x + s * uv.y, -s * uv.x + c * uv.y);
  }

  float sdMagatama(vec2 uv, float cwAng, float rCenter, float headR, float arcLen) {
    vec2 q = rotCW(uv, -cwAng);
    float dHead = length(q - vec2(rCenter, 0.0)) - headR;
    float a = atan(q.y, q.x);
    float r = length(q);
    float t = clamp(a / max(arcLen, 0.001), 0.0, 1.0);
    float rCurve = rCenter + 0.022 * sin(t * PI) - 0.040 * t * t;
    float w = mix(headR * 0.82, 0.005, pow(t, 1.05));
    float angDist = 0.0;
    if (a < 0.0) angDist = -a * r;
    else if (a > arcLen) angDist = (a - arcLen) * r;
    float dTail = length(vec2(abs(r - rCurve), angDist)) - w;
    return min(dHead, dTail);
  }

  float sdItachiBlade(vec2 uv, float cwAng) {
    vec2 q = rotCW(uv, -cwAng);
    float r = length(q);
    float a = atan(q.y, q.x);
    float rNorm = clamp((r - 0.16) / 0.78, 0.0, 1.0);
    float spineAng = 1.05 * pow(rNorm, 1.18);
    float da = mod(a - spineAng + PI, TAU) - PI;
    float bladeHalfAng = mix(0.36, 0.025, pow(rNorm, 0.72)) * smoothstep(0.12, 0.22, r) * (1.0 - smoothstep(0.84, 0.95, r));
    float dBlade = (abs(da) - bladeHalfAng) * max(r, 0.22);
    dBlade = max(dBlade, r - 0.94);
    dBlade = max(dBlade, 0.15 - r);
    return dBlade;
  }

  float sdKamuiBlade(vec2 uv, float cwAng) {
    vec2 q = rotCW(uv, -cwAng);
    float r = length(q);
    float a = atan(q.y, q.x);
    float rNorm = clamp((r - 0.21) / 0.75, 0.0, 1.0);
    float spineAng = -1.68 * pow(rNorm, 1.45);
    float da = mod(a - spineAng + PI, TAU) - PI;
    float halfAng = mix(0.30, 0.06, pow(rNorm, 0.85)) * smoothstep(0.19, 0.26, r) * (1.0 - smoothstep(0.88, 0.97, r));
    float dArm = (abs(da) - halfAng) * max(r, 0.25);
    dArm = max(dArm, r - 0.96);
    dArm = max(dArm, 0.20 - r);
    return dArm;
  }

  float sdVesica(vec2 uv, float ang, float rx, float ry) {
    vec2 q = rotCW(uv, -ang);
    float d1 = length(q - vec2(0.0, rx - ry)) - rx;
    float d2 = length(q + vec2(0.0, rx - ry)) - rx;
    return max(d1, d2);
  }

  float sdSeg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
  }

  float sdCapillaryVeins(vec2 p) {
    float a = atan(p.y, p.x);
    float r = length(p);
    vec2 wp = vec2(a * 3.6 + fbm(p * 4.5) * 1.3, r * 6.5 + fbm(p * 5.8 + 3.1) * 1.1);
    float v1 = abs(sin(wp.x * 2.2 + fbm(wp * 1.6) * 3.0));
    float v2 = abs(sin(wp.x * 4.8 - fbm(wp * 2.7 + 7.4) * 2.6));
    float l1 = smoothstep(0.11, 0.015, v1) * smoothstep(0.45, 0.78, r);
    float l2 = smoothstep(0.08, 0.012, v2) * smoothstep(0.58, 0.88, r);
    return clamp(l1 * 0.85 + l2 * 0.65, 0.0, 1.0);
  }

  vec2 sdByakuganSocketVeins(vec2 rel, float upperLidY, float lowerLidY, float cornerTilt, float spread, float pulseAmt, float time) {
    if (spread <= 0.005) return vec2(0.0);
    float dVert = max(rel.y - upperLidY, lowerLidY - rel.y);
    float dSocket = (abs(rel.x) < 0.90)
      ? max(0.0, dVert)
      : length(vec2(abs(rel.x) - 0.90, max(0.0, abs(rel.y - cornerTilt) - 0.03)));

    float outerBias = smoothstep(-0.25, 0.72, rel.x);
    float maxReach = mix(0.45, 0.92, outerBias);

    float ang = atan(rel.y, rel.x * 0.72);
    float w1 = fbm(vec2(ang * 2.6, dSocket * 3.8 + 1.2));
    float w2 = fbm(rel * 4.8 + vec2(3.1, 7.4));
    float angW = ang + (w1 - 0.5) * 0.48;

    float t1 = abs(sin(angW * 6.5 + (w2 - 0.5) * 0.6));
    float trunk = smoothstep(0.24 - 0.10 * dSocket, 0.02, t1) * (1.0 - smoothstep(0.32, 0.68, dSocket));

    float t2 = abs(sin(angW * 13.0 + sin(dSocket * 9.0) * 0.65 + (w2 - 0.5) * 1.4));
    float fork1 = smoothstep(0.21 - 0.08 * dSocket, 0.02, t2) * smoothstep(0.06, 0.22, dSocket);

    float t3 = abs(sin(angW * 24.0 - fbm(rel * 7.2) * 1.9));
    float fork2 = smoothstep(0.17, 0.015, t3) * smoothstep(0.22, 0.42, dSocket);

    float vessels = clamp(trunk * 1.0 + fork1 * 0.85 + fork2 * 0.68, 0.0, 1.0);
    float zoneWeight = mix(0.42, 1.0, outerBias) * smoothstep(-0.88, -0.30, rel.x);
    float rimEnv = smoothstep(0.012, 0.052, dSocket) * (1.0 - smoothstep(maxReach * 0.62, maxReach, dSocket));

    float front = spread * maxReach;
    float growthMask = smoothstep(front, max(0.001, front - 0.13), dSocket);
    float tipSurge = exp(-pow((dSocket - front) / 0.08, 2.0)) * sin(PI * spread) * vessels * zoneWeight;

    float wavePulse = mix(1.0, 0.82 + 0.24 * sin(dSocket * 16.0 - time * 10.0), pulseAmt);
    float alpha = vessels * zoneWeight * rimEnv * growthMask * wavePulse;
    return vec2(alpha, tipSurge);
  }

  void main() {
    bool isLandscape = uRes.x > uRes.y;
    vec2 p = isLandscape
      ? (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.55
      : (vUv - 0.5) * vec2(1.0, uRes.y / uRes.x) * 2.0;
    vec2 eyeC = (uCleanMode > 0.5) ? vec2(0.0, 0.0) : vec2(0.0, isLandscape ? 0.24 : 0.16);
    vec2 rel = p - eyeC;

    float R_eye = 0.90;
    float nx = clamp(rel.x / R_eye, -1.0, 1.0);
    float arch = pow(max(0.0, 1.0 - nx * nx), 0.72);

    float innerDip = -0.055 * smoothstep(-0.30, -0.98, nx);
    float outerSweep = 0.048 * smoothstep(0.30, 0.98, nx);
    float cornerTilt = innerDip + outerSweep;

    float squintScale = 1.0 - 0.26 * uSquint;
    float upperOpenY = arch * 0.43 * squintScale + cornerTilt;
    float lowerOpenY = -arch * 0.36 * squintScale + cornerTilt;

    float meetY = mix(lowerOpenY, upperOpenY, 0.20);
    float upperLidY = mix(upperOpenY, meetY, uBlink);
    float lowerLidY = mix(lowerOpenY, meetY, uBlink);

    float inCanthus = step(abs(rel.x), R_eye * 0.995);
    float dUpper = upperLidY - rel.y;
    float dLower = rel.y - lowerLidY;
    float lidGap = max(0.0, upperLidY - lowerLidY);
    float insideAperture = smoothstep(-0.005, 0.006, min(dUpper, dLower)) * inCanthus * smoothstep(0.002, 0.018, lidGap);

    vec3 themeGlow = vec3(1.0, 0.14, 0.22);
    if (uEyeMode == 4) themeGlow = vec3(0.78, 0.72, 0.92);
    else if (uEyeMode == 5) themeGlow = vec3(0.22, 0.78, 1.0);
    else if (uEyeMode == 6 || uEyeMode == 7) themeGlow = vec3(0.98, 0.65, 0.08);
    else if (uEyeMode == 8) themeGlow = vec3(0.72, 0.50, 0.96);

    vec3 col = vec3(0.0);
    float inkMask = 0.0;

    float r2 = dot(rel, rel);
    if (insideAperture > 0.001 && r2 < R_eye * R_eye) {
      vec3 N = vec3(rel / R_eye, sqrt(max(0.0, 1.0 - r2 / (R_eye * R_eye))));

      float cy = cos(-uGaze.x), sy = sin(-uGaze.x);
      float cp = cos(-uGaze.y), sp = sin(-uGaze.y);
      vec3 N1 = vec3(N.x * cy + N.z * sy, N.y, -N.x * sy + N.z * cy);
      vec3 L = vec3(N1.x, N1.y * cp - N1.z * sp, N1.y * sp + N1.z * cp);

      vec3 lightDir = normalize(vec3(-0.20, 0.34, 0.92));
      float diff = clamp(dot(N, lightDir) * 0.50 + 0.55, 0.28, 1.0);
      float rimAO = smoothstep(0.06, 0.58, N.z);
      float openSpan = max(0.08, upperOpenY - lowerOpenY);
      float upperShadow = mix(0.20, 1.0, smoothstep(0.0, 0.24 * openSpan, dUpper));
      float lowerShadow = mix(0.58, 1.0, smoothstep(0.0, 0.08 * openSpan, dLower));
      float lidAO = upperShadow * lowerShadow;

      float R_iris = 0.435;
      vec2 u = L.xy / R_iris;
      float r = length(u);
      float a = atan(u.y, u.x);

      vec3 scleraCol = mix(vec3(0.38, 0.33, 0.29), vec3(0.92, 0.89, 0.82), diff * rimAO);
      float veinAmt = (uEyeMode == 4 || uEyeMode == 5) ? 0.0 : ((uEyeMode == 6 || uEyeMode == 7) ? 0.20 : 0.72);
      // Skip the vein SDF entirely where it cannot contribute (modes 4 and 5).
      float vein = 0.0;
      if (veinAmt > 0.001) vein = sdCapillaryVeins(L.xy / R_iris * 0.55);
      scleraCol = mix(scleraCol, vec3(0.84, 0.06, 0.09), vein * veinAmt);

      float caruncle = smoothstep(-0.75, -0.94, nx) * exp(-pow((rel.y - cornerTilt) * 18.0, 2.0));
      vec3 caruncleCol = (uEyeMode == 4) ? vec3(0.76, 0.74, 0.86) : ((uEyeMode == 5) ? vec3(0.66, 0.78, 0.90) : vec3(0.75, 0.22, 0.24));
      scleraCol = mix(scleraCol, caruncleCol, caruncle * 0.82);

      if (uEyeMode == 4) {
        scleraCol = mix(vec3(0.62, 0.58, 0.72), vec3(0.96, 0.94, 0.99), diff * rimAO);
      }

      float irisMask = 1.0 - smoothstep(0.975, 1.025, r);
      float limbalRing = smoothstep(0.88, 0.93, r) * (1.0 - smoothstep(0.98, 1.03, r));
      float fibA = a + uRot * 0.25;
      float fibers = 0.70 + 0.18 * sin(fibA * 40.0 + noise2(vec2(fibA * 4.0, r * 8.0)) * 2.0) + 0.12 * sin(fibA * 80.0 - r * 14.0);
      float irisGrad = smoothstep(0.14, 0.52, r) * (1.0 - smoothstep(0.76, 0.98, r) * 0.35);

      vec3 irisCol = mix(vec3(0.55, 0.05, 0.09), vec3(0.98, 0.11, 0.20), fibers);
      irisCol = mix(irisCol, vec3(1.0, 0.25, 0.30), irisGrad * fibers * 0.65);

      float pupilVoid = 0.0;

      if (uEyeMode == 0) {
        irisCol = mix(irisCol, vec3(0.02, 0.004, 0.008), limbalRing * 0.9);
        inkMask = max(inkMask, limbalRing * irisMask * 0.85);

        float innerRing = smoothstep(0.012, 0.003, abs(r - 0.56)) * (1.0 - uMangekyo);
        irisCol = mix(irisCol, vec3(0.20, 0.015, 0.025), innerRing * 0.75);

        float morph = smoothstep(0.0, 1.0, uMangekyo);
        float dAllTomoe = 1.0;
        float wakeGlow = 0.0;

        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float vis = clamp(uTomoeCount - fk, 0.0, 1.0);
          if (vis > 0.001) {
            float effCount = max(1.0, min(3.0, uTomoeCount));
            float cwAng = uRot + fk * (TAU / effCount);
            float sc = smoothstep(0.0, 1.0, vis);

            float dT = sdMagatama(u, cwAng, mix(0.56, 0.44, morph), 0.125 * sc * mix(1.0, 0.85, morph), mix(0.78, 1.15, morph));
            float dB = sdItachiBlade(u, cwAng);
            float dShape = mix(dT, dB, smoothstep(0.22, 0.86, morph));
            dAllTomoe = min(dAllTomoe, dShape);

            if (uWake > 0.01) {
              vec2 q = rotCW(u, -cwAng);
              float qa = atan(q.y, q.x);
              float qr = length(q);
              float trail = smoothstep(0.0, 0.25, qa) * (1.0 - smoothstep(0.25, 1.55, qa));
              float ringBand = exp(-pow((qr - 0.56) / 0.085, 2.0));
              wakeGlow = max(wakeGlow, trail * ringBand * uWake);
            }
          }
        }

        irisCol = mix(irisCol, vec3(0.32, 0.02, 0.04), wakeGlow * 0.85);

        float hubR = mix(0.20, 0.23, morph);
        float dHub = r - hubR;
        float dVoid = min(dAllTomoe, dHub);
        float centerDot = (1.0 - smoothstep(0.062, 0.088, r)) * smoothstep(0.35, 0.90, morph);
        pupilVoid = (1.0 - smoothstep(-0.012, 0.014, dVoid)) * (1.0 - centerDot);
        irisCol = mix(irisCol, vec3(1.0, 0.22, 0.28) * 1.25, centerDot);
      }
      else if (uEyeMode == 1) {
        irisCol = mix(irisCol, vec3(0.02, 0.004, 0.008), limbalRing * 0.92);
        inkMask = max(inkMask, limbalRing * irisMask * 0.85);
        float swirlF = 0.72 + 0.25 * sin((a + r * 3.5 - uRot * 0.4) * 32.0);
        irisCol = mix(vec3(0.50, 0.04, 0.08), vec3(1.0, 0.16, 0.24), swirlF);

        float dBlades = 1.0;
        for (int k = 0; k < 3; k++) {
          dBlades = min(dBlades, sdKamuiBlade(u, uRot + float(k) * (TAU / 3.0)));
        }
        float dCenterPupil = r - 0.135;
        float dConnRing = abs(r - 0.245) - 0.048;
        float dKamuiVoid = min(dCenterPupil, min(dConnRing, dBlades));
        pupilVoid = 1.0 - smoothstep(-0.012, 0.014, dKamuiVoid);
      }
      else if (uEyeMode == 2) {
        irisCol = vec3(0.02, 0.004, 0.008);
        inkMask = max(inkMask, irisMask * 0.92);

        float outerCrimsonRing = smoothstep(0.87, 0.90, r) * (1.0 - smoothstep(0.955, 0.985, r));

        float dStar = 1.0;
        float overlapLine = 0.0;
        float dV[3];
        for (int k = 0; k < 3; k++) {
          float ang = uRot + float(k) * (PI / 3.0);
          dV[k] = max(sdVesica(u, ang, 1.65, 0.24), r - 0.90);
          dStar = min(dStar, dV[k]);
        }
        for (int k = 0; k < 3; k++) {
          int k2 = (k + 1) % 3;
          float insideOther = 1.0 - smoothstep(-0.01, 0.015, dV[k2]);
          overlapLine = max(overlapLine, smoothstep(0.022, 0.004, abs(dV[k])) * insideOther);
        }
        float redStarMask = (1.0 - smoothstep(-0.012, 0.014, dStar)) * (1.0 - overlapLine * 0.92);

        float dInnerBlades = 1.0;
        for (int k = 0; k < 3; k++) {
          float ang = uRot + float(k) * (TAU / 3.0);
          dInnerBlades = min(dInnerBlades, sdItachiBlade(u / 0.64, ang) * 0.64);
        }
        float dInnerHub = r - 0.16;
        float innerBlack = 1.0 - smoothstep(-0.012, 0.012, min(dInnerBlades, dInnerHub));
        float centerPin = 1.0 - smoothstep(0.055, 0.078, r);

        vec3 emsRed = mix(vec3(0.86, 0.06, 0.12), vec3(1.0, 0.25, 0.32), fibers * 0.6 + 0.4);
        float brightRedArea = max(redStarMask * (1.0 - innerBlack), outerCrimsonRing);
        irisCol = mix(irisCol, emsRed, brightRedArea);
        irisCol = mix(irisCol, vec3(0.02, 0.004, 0.008), limbalRing * 0.92);
        irisCol = mix(irisCol, vec3(1.0, 0.28, 0.34) * 1.25, centerPin);
        inkMask = max(0.0, irisMask * (1.0 - brightRedArea) * (1.0 - centerPin) * 0.92);
        pupilVoid = 0.0;
      }
      else if (uEyeMode == 3) {
        irisCol = mix(irisCol, vec3(0.02, 0.004, 0.008), limbalRing * 0.92);
        inkMask = max(inkMask, limbalRing * irisMask * 0.85);

        float dOuterRing = abs(r - 0.72) - 0.048;
        float dHub = r - 0.20;
        float dBars = 1.0;
        float dTomoe = 1.0;

        for (int k = 0; k < 3; k++) {
          float ang = uRot + float(k) * (TAU / 3.0);
          vec2 q = rotCW(u, -ang);
          float dBar = sdSeg(q, vec2(0.14, 0.0), vec2(0.73, 0.0)) - 0.068;
          dBars = min(dBars, dBar);
          dTomoe = min(dTomoe, sdMagatama(u, ang, 0.72, 0.125, 0.62));
        }
        float dMadaraVoid = min(min(dOuterRing, dHub), min(dBars, dTomoe));
        pupilVoid = 1.0 - smoothstep(-0.012, 0.014, dMadaraVoid);
      }
      else if (uEyeMode == 4) {
        float rBya = r * mix(1.0, 1.12, uByakuganSpread);
        vec3 byaBase = mix(vec3(0.76, 0.72, 0.88), vec3(0.95, 0.93, 0.99), fibers * 0.55 + 0.40);
        float sharpBoost = mix(1.0, 1.38, uByakuganSpread);
        float irisEdge = smoothstep(0.055, 0.008, abs(rBya - 0.96));
        float pupilEdge = smoothstep(0.032, 0.006, abs(rBya - 0.27));
        irisCol = mix(byaBase, vec3(0.46, 0.40, 0.64), clamp(irisEdge * 0.85 * sharpBoost, 0.0, 0.95));
        irisCol = mix(irisCol, vec3(0.58, 0.52, 0.76), clamp(pupilEdge * 0.68 * sharpBoost, 0.0, 0.90));
        pupilVoid = 0.0;
      }
      else if (uEyeMode == 5) {
        vec3 tenOuter = vec3(0.06, 0.34, 0.78);
        vec3 tenMid = vec3(0.22, 0.78, 1.0);
        vec3 tenCore = vec3(0.90, 0.98, 1.0);
        float aRot = a + uRot * 0.25;
        float petals = pow(0.5 + 0.5 * cos(aRot * 8.0), 2.4);
        float petalRing = smoothstep(0.18, 0.82, r) * (1.0 - smoothstep(0.78, 0.98, r));
        float innerLotus = pow(0.5 + 0.5 * cos((aRot + PI / 8.0) * 8.0), 3.0) * smoothstep(0.15, 0.45, r) * (1.0 - smoothstep(0.45, 0.65, r));

        irisCol = mix(tenOuter, tenMid, fibers * 0.7 + 0.2);
        irisCol = mix(irisCol, tenCore, petals * petalRing * 0.88);
        irisCol = mix(irisCol, vec3(0.98, 1.0, 1.0), innerLotus * 0.90);
        float coreGlow = 1.0 - smoothstep(0.14, 0.24, r);
        irisCol = mix(irisCol, vec3(0.96, 0.99, 1.0) * 1.25, coreGlow);
        irisCol = mix(irisCol, vec3(0.02, 0.10, 0.24), limbalRing * 0.85);
        inkMask = max(inkMask, limbalRing * irisMask * 0.75);
        pupilVoid = 0.0;
      }
      else if (uEyeMode == 6) {
        irisCol = mix(vec3(0.76, 0.36, 0.02), vec3(1.0, 0.80, 0.16), fibers * 0.85 + 0.15);
        irisCol = mix(irisCol, vec3(0.14, 0.05, 0.01), limbalRing * 0.88);
        inkMask = max(inkMask, limbalRing * irisMask * 0.78);
        float dBar = length(vec2(max(0.0, abs(u.x) - 0.36), u.y)) - 0.105;
        pupilVoid = 1.0 - smoothstep(-0.012, 0.014, dBar);
      }
      else if (uEyeMode == 7) {
        vec3 kOrange = mix(vec3(0.86, 0.22, 0.02), vec3(1.0, 0.62, 0.06), fibers * 0.8 + 0.2);
        vec3 sixGold = mix(vec3(0.88, 0.48, 0.04), vec3(1.0, 0.86, 0.18), fibers * 0.85 + 0.15);
        irisCol = mix(kOrange, sixGold, uCrossExt);
        irisCol = mix(irisCol, vec3(0.14, 0.03, 0.01), limbalRing * 0.9);
        inkMask = max(inkMask, limbalRing * irisMask * 0.82);

        float slitY = clamp(u.y / 0.68, -1.0, 1.0);
        float slitW = 0.092 * pow(max(0.0, 1.0 - slitY * slitY), 0.55);
        float dVert = max(abs(u.x) - slitW, abs(u.y) - 0.66);

        float barLen = 0.42 * smoothstep(0.0, 1.0, uCrossExt);
        float dHoriz = length(vec2(max(0.0, abs(u.x) - barLen), u.y)) - 0.088 * smoothstep(0.05, 0.4, uCrossExt);
        float dCross = (uCrossExt > 0.02) ? min(dVert, dHoriz) : dVert;
        pupilVoid = 1.0 - smoothstep(-0.012, 0.014, dCross);
      }
      else if (uEyeMode == 8) {
        float rFull = length(L.xy) / R_iris;
        vec3 rinnCol = mix(vec3(0.46, 0.34, 0.62), vec3(0.86, 0.74, 0.98), diff * rimAO);
        float dR1 = abs(rFull - 0.36) - 0.024;
        float dR2 = abs(rFull - 0.66) - 0.024;
        float dR3 = abs(rFull - 0.98) - 0.024;
        float dR4 = abs(rFull - 1.34) - 0.024;
        float dRings = min(min(dR1, dR2), min(dR3, dR4));
        float rinnRing = 1.0 - smoothstep(-0.008, 0.014, dRings);
        float centerPupil = 1.0 - smoothstep(0.095, 0.118, rFull);
        float rVoid = max(rinnRing, centerPupil);

        scleraCol = rinnCol;
        irisCol = rinnCol;
        pupilVoid = rVoid;
        inkMask = max(inkMask, rVoid);
      }
      else if (uEyeMode == 9) {
        float rFull = length(L.xy) / R_iris;
        vec3 rsBase = mix(vec3(0.54, 0.05, 0.10), vec3(1.0, 0.16, 0.26), diff * rimAO);
        float dR1 = abs(rFull - 0.44) - 0.018;
        float dR2 = abs(rFull - 0.76) - 0.018;
        float dR3 = abs(rFull - 1.12) - 0.020;
        float dRings = min(dR1, min(dR2, dR3));
        float rsRing = 1.0 - smoothstep(-0.008, 0.012, dRings);
        float centerPupil = 1.0 - smoothstep(0.095, 0.115, rFull);

        float d9 = 1.0;
        for (int k = 0; k < 3; k++) {
          d9 = min(d9, sdMagatama(u, uRot + float(k) * (TAU / 3.0), 0.44, 0.095, 0.54));
        }
        for (int k = 0; k < 6; k++) {
          d9 = min(d9, sdMagatama(u, -uRot * 0.5 + float(k) * (TAU / 6.0), 0.76, 0.098, 0.48));
        }
        float tomoe9 = 1.0 - smoothstep(-0.010, 0.012, d9);
        float rsVoid = max(max(rsRing, centerPupil), tomoe9);

        scleraCol = rsBase;
        irisCol = rsBase;
        pupilVoid = rsVoid;
        inkMask = max(inkMask, rsVoid);
      }

      irisCol = mix(irisCol, vec3(0.012, 0.004, 0.008), pupilVoid);
      if (uEyeMode == 8 || uEyeMode == 9) {
        scleraCol = mix(scleraCol, vec3(0.012, 0.004, 0.008), pupilVoid);
      }
      inkMask = max(inkMask, pupilVoid * (uEyeMode >= 8 ? 1.0 : irisMask));

      vec2 specP = (L.xy - vec2(-0.15, 0.16) + uGaze * 0.04);
      float spec1 = exp(-dot(specP, specP) * 310.0);
      vec2 specP2 = (L.xy - vec2(0.13, -0.13) + uGaze * 0.03);
      float spec2 = exp(-dot(specP2, specP2) * 560.0) * 0.40;
      float spec = (spec1 + spec2) * (1.0 - uBlink);

      vec3 eyeCol = (uEyeMode >= 8) ? scleraCol : mix(scleraCol, irisCol, irisMask);
      eyeCol *= lidAO;
      eyeCol += vec3(1.0, 0.98, 0.96) * spec * 1.10;
      eyeCol += themeGlow * (0.14 * uBloomPulse * irisMask * (1.0 - pupilVoid * 0.92));

      col = eyeCol * insideAperture;
      inkMask *= insideAperture;
    }

    float upperLash = exp(-abs(rel.y - upperLidY - 0.006) * 78.0) * inCanthus * (1.0 - uBlink * 0.45);
    float lowerRim  = exp(-abs(rel.y - lowerLidY) * 105.0) * inCanthus * (1.0 - uBlink * 0.55);
    float closedSeam = exp(-abs(rel.y - meetY) * 125.0) * inCanthus * smoothstep(0.75, 1.0, uBlink);
    vec3 rimCol = themeGlow * 0.52;
    col += rimCol * (upperLash * 0.72 + lowerRim * 0.35 + closedSeam * 0.95);

    if (uEyeMode == 6) {
      float upDist = max(0.0, rel.y - upperLidY);
      float loDist = max(0.0, lowerLidY - rel.y);
      float upperBand = exp(-upDist * 6.8) * smoothstep(R_eye * 1.15, R_eye * 0.35, abs(rel.x)) * step(upperLidY - 0.02, rel.y);
      float lowerBand = exp(-loDist * 11.5) * smoothstep(-0.35, 0.85, nx) * smoothstep(R_eye * 1.10, R_eye * 0.40, abs(rel.x)) * step(rel.y, lowerLidY + 0.02) * 0.42;
      float wingSlope = rel.y - (cornerTilt + 0.12 * max(0.0, rel.x / R_eye - 0.65));
      float wingR = smoothstep(0.50, 0.96, rel.x / R_eye) * exp(-pow(wingSlope * 10.5, 2.0)) * (1.0 - smoothstep(1.06, 1.28, rel.x / R_eye));
      float sagePigment = clamp((upperBand + lowerBand) * (1.0 - insideAperture) + wingR * 0.95 * (1.0 - insideAperture), 0.0, 1.0);
      col += vec3(0.96, 0.25, 0.05) * sagePigment * (0.74 + 0.26 * fbm(rel * 10.0));
    }

    if (uEyeMode == 4) {
      vec2 bVein = sdByakuganSocketVeins(rel, upperLidY, lowerLidY, cornerTilt, uByakuganSpread, uByakuganPulse, uTime);
      float outMask = 1.0 - insideAperture * 0.92;
      col += (vec3(0.86, 0.78, 1.0) * bVein.x * 1.75 + vec3(0.96, 0.92, 1.0) * bVein.y * 1.45) * outMask;
    }

    if (uTearProg > 0.001) {
      float tnx = -0.22;
      float tarch = pow(max(0.0, 1.0 - tnx * tnx), 0.72);
      float tid = -0.055 * smoothstep(-0.30, -0.98, tnx);
      float startY = -tarch * 0.36 * squintScale + tid;
      float dropDist = pow(uTearProg, 1.55) * 0.82;
      float maxLen = max(0.02, dropDist);
      float distDown = startY - rel.y;
      if (distDown >= -0.015 && distDown <= maxLen + 0.06) {
        float tx = tnx * R_eye + 0.06 * pow(max(0.0, distDown), 1.35) + sin(distDown * 9.0) * 0.010;
        float dx = abs(rel.x - tx);
        float wMeniscus = mix(0.038, 0.018, smoothstep(0.0, 0.14, distDown));
        float trailFade = (1.0 - smoothstep(0.0, maxLen, distDown)) * 0.58 + smoothstep(0.0, maxLen, distDown) * 0.88;
        float stream = smoothstep(wMeniscus, 0.004, dx) * step(distDown, dropDist) * trailFade;
        float head = exp(-pow((distDown - dropDist) * 24.0, 2.0)) * smoothstep(0.040, 0.005, dx);
        float dropGlint = exp(-pow((distDown - dropDist + 0.012) * 55.0, 2.0)) * exp(-pow(dx * 55.0, 2.0));
        float tearVal = clamp(stream * 0.78 + head * 1.25, 0.0, 1.3) * (1.0 - insideAperture * 0.92);
        col += vec3(1.0, 0.08, 0.14) * tearVal + vec3(1.0, 0.62, 0.65) * dropGlint * 0.75 * (1.0 - insideAperture * 0.92);
      }
    }

    for (int i = 0; i < 2; i++) {
      float age = uShockwaves[i].x;
      float str = uShockwaves[i].y;
      if (str > 0.001 && age >= 0.0 && age < 0.75) {
        float u = clamp(age / 0.75, 0.0, 1.0);
        float waveR = 0.20 + 1.45 * (1.0 - pow(1.0 - u, 3.2));
        float d = length(rel) - waveR;
        float leadRim = exp(-pow(max(0.0, d) / 0.026, 2.0));
        float sigmaWake = mix(0.085, 0.185, u);
        float wake = exp(-pow(min(0.0, d) / sigmaWake, 2.0)) * 0.78;
        float ringEnv = (d >= 0.0) ? leadRim : wake;
        float fadeOut = smoothstep(0.0, 0.06, u) * pow(1.0 - u, 1.55);
        float hudMask = (uCleanMode > 0.5)
          ? 1.0
          : ((rel.y < 0.0) ? (1.0 - smoothstep(0.68, 0.94, -rel.y)) : (1.0 - smoothstep(0.82, 1.12, rel.y)));
        float edgeMaskX = isLandscape
          ? smoothstep(2.35, 1.85, abs(rel.x))
          : ((uCleanMode > 0.5) ? 1.0 : smoothstep(0.98, 0.74, abs(rel.x)));
        vec3 sTint = vec3(uShockwaves[i].z, uShockwaves[i].w, uShockB[i].x);
        col += sTint * ringEnv * fadeOut * str * hudMask * edgeMaskX * 1.15;
      }
    }

    fragColor = vec4(clamp(col, 0.0, 1.5), clamp(inkMask, 0.0, 1.0));
  }
