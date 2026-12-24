export const TREE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScatter;
  uniform float uBeat;
  uniform float uTreble;
  uniform float uPixelRatio;
  uniform vec3 uRippleOrigin;
  uniform float uRippleTime;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;
  uniform vec3 uColorRibbon;

  attribute vec3 aGalaxyPos;
  attribute vec4 aParams; // x: size, y: phase, z: layer (0=tree,1=ribbon,2=dust,3=ring), w: colorMix

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vLayer;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float baseSize = aParams.x;
    float phase = aParams.y;
    float layer = aParams.z;
    float colorMix = aParams.w;
    vLayer = layer;

    vec3 treePos = position;

    // 柔和生机律动与流动特效
    if (layer < 0.5) {
      // 主体树冠：轻柔呼吸与音乐低频扩张
      float hNorm = clamp((treePos.y + 4.2) / 9.4, 0.0, 1.0);
      float sway = sin(uTime * 1.15 + phase * 6.2831 + treePos.y * 0.7) * 0.045 * (1.0 - hNorm * 0.5);
      treePos.x += sway;
      treePos.z += cos(uTime * 0.95 + phase * 6.2831) * 0.045 * (1.0 - hNorm * 0.5);
      treePos.xz *= 1.0 + uBeat * 0.055 * (0.4 + hNorm * 0.6);
    } else if (layer < 1.5) {
      // 双螺旋流光丝带：持续向上旋转流动
      float flowAngle = uTime * 0.65 + phase * 0.4;
      treePos.xz = rot2(flowAngle * 0.35) * treePos.xz;
      float wave = sin(uTime * 3.0 + treePos.y * 2.2 + phase * 6.2831) * (0.04 + uBeat * 0.08);
      treePos.y += wave;
    } else if (layer < 2.5) {
      // 游离星尘萤火：缓缓升腾盘旋
      float cycle = fract(phase + uTime * 0.045);
      float yRange = -4.2 + cycle * 9.8;
      float radius = length(treePos.xz) * (0.85 + 0.25 * sin(uTime + phase * 10.0));
      float ang = atan(treePos.z, treePos.x) + uTime * 0.25;
      treePos = vec3(cos(ang) * radius, yRange, sin(ang) * radius);
    } else {
      // 地面星轨魔法光环：优雅反向旋转
      float ringRot = -uTime * (0.22 + 0.1 * colorMix);
      treePos.xz = rot2(ringRot) * treePos.xz;
      treePos.y += sin(uTime * 1.8 + phase * 6.2831) * 0.05;
    }

    // 旋涡星海平滑插值（非线性旋涡展开）
    float t = smoothstep(0.0, 1.0, uScatter);
    vec3 mixedPos = mix(treePos, aGalaxyPos, t);
    float swirlAngle = sin(t * 3.1415926) * (1.7 + phase * 1.35) * (layer > 2.5 ? -0.6 : 1.0);
    mixedPos.xz = rot2(swirlAngle) * mixedPos.xz;
    if (t > 0.01) {
      // 星海漂浮呼吸
      mixedPos.y += sin(uTime * 0.7 + phase * 12.0) * 0.28 * t;
      mixedPos.xz = rot2(uTime * 0.06 * t) * mixedPos.xz;
    }

    // 点击树身星光涟漪波纹
    float rippleBoost = 0.0;
    if (uRippleTime >= 0.0 && uRippleTime < 2.2) {
      float distToRipple = distance(mixedPos, uRippleOrigin);
      float waveFront = uRippleTime * 6.8;
      float band = exp(-pow(distToRipple - waveFront, 2.0) * 1.55);
      float fade = 1.0 - smoothstep(0.8, 2.2, uRippleTime);
      rippleBoost = band * fade;
      vec3 pushDir = normalize(mixedPos - uRippleOrigin + vec3(0.0001));
      mixedPos += pushDir * rippleBoost * 0.35;
    }

    // 色彩融合与高频星光闪烁
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + phase * 3.6) + phase * 42.0);
    float sparkle = pow(twinkle, 2.4) * (0.65 + uTreble * 0.85);

    vec3 col;
    if (layer < 0.5) {
      col = mix(uColorCore, uColorEdge, colorMix);
      col = mix(col, vec3(1.0, 0.99, 0.95), sparkle * 0.45);
    } else if (layer < 1.5) {
      float pulse = 0.5 + 0.5 * sin(uTime * 4.2 - treePos.y * 1.8 + phase * 6.2831);
      col = mix(uColorRibbon, vec3(1.0, 0.98, 0.92), 0.35 + pulse * 0.45);
    } else if (layer < 2.5) {
      col = mix(uColorCore, uColorRibbon, colorMix);
    } else {
      col = mix(uColorEdge, uColorRibbon, colorMix);
    }

    // 涟漪与节拍高光叠加
    col += vec3(1.0, 0.96, 0.85) * (rippleBoost * 0.95 + uBeat * 0.1);
    vColor = col;
    vSparkle = sparkle + rippleBoost;

    float baseAlpha = layer < 0.5 ? 0.44 : (layer < 1.5 ? 0.72 : (layer < 2.5 ? 0.52 : 0.46));
    vAlpha = baseAlpha * (0.62 + 0.38 * twinkle);

    vec4 mvPosition = modelViewMatrix * vec4(mixedPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeScale = 1.0 + uBeat * 0.2 + sparkle * 0.3 + rippleBoost * 0.85;
    float scatterBoost = mix(1.0, 1.24, t);
    gl_PointSize = clamp(baseSize * sizeScale * scatterBoost * uPixelRatio * (19.5 / max(-mvPosition.z, 2.0)), 1.3, 38.0);
  }
`;

export const TREE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vLayer;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // 柔光高斯核心 + 细腻十字星芒（控制能量上限避免 Additive 叠加糊白）
    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 6.8) * 0.32;
    float crossX = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 7.5);
    float crossY = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 7.5);
    float starRays = (crossX + crossY) * (vLayer > 0.5 ? 0.45 : 0.22) * clamp(vSparkle, 0.2, 1.3);

    float intensity = core * 0.95 + halo + starRays;
    float edgeFade = smoothstep(0.5, 0.2, d);
    float alpha = clamp(intensity * vAlpha * edgeFade, 0.0, 0.92);
    vec3 finalColor = vColor * (0.68 + core * 0.52 + starRays * 0.35);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export const AURORA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const AURORA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBgTop;
  uniform vec3 uBgBottom;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform float uBeat;

  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(uBgBottom, uBgTop, smoothstep(0.25, 0.92, h));

    // 细腻丝绸质感纵向极光帘幕（零向量保护防止移动端 GPU NaN）
    float angle = atan(dir.z, abs(dir.x) < 0.0001 ? 0.0001 : dir.x);
    float wave1 = sin(angle * 3.0 + uTime * 0.14) * 0.5 + 0.5;
    float wave2 = sin(angle * 5.0 - uTime * 0.1 + wave1 * 2.1) * 0.5 + 0.5;
    float ribbons = noise(vec2(angle * 4.5 + uTime * 0.04, dir.y * 1.4)) * 0.6
                  + noise(vec2(angle * 9.0 - uTime * 0.06, dir.y * 2.2)) * 0.4;
    float silk = smoothstep(0.42, 0.88, ribbons * 0.65 + wave2 * 0.42);
    float verticalBand = smoothstep(0.06, 0.26, dir.y) * (1.0 - smoothstep(0.36, 0.72, dir.y));
    float auroraMask = silk * verticalBand * (0.2 + uBeat * 0.06);

    vec3 auroraColor = mix(uAuroraA, uAuroraB, smoothstep(0.2, 0.8, wave1));
    vec3 color = sky + auroraColor * auroraMask;
    gl_FragColor = vec4(color, 1.0);
  }
`;

export const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec4 aSnowParams; // x: speed, y: size, z: phase, w: drift

  varying float vPhase;
  varying float vAlpha;

  void main() {
    float speed = aSnowParams.x;
    float size = aSnowParams.y;
    float phase = aSnowParams.z;
    float drift = aSnowParams.w;
    vPhase = phase;

    vec3 pos = position;
    float ySpan = 26.0;
    pos.y = mod(pos.y - uTime * speed + 13.0, ySpan) - 13.0;
    pos.x += sin(uTime * 0.55 + phase * 6.2831 + pos.y * 0.25) * drift;
    pos.z += cos(uTime * 0.45 + phase * 9.12 + pos.y * 0.2) * drift;

    // 上下边界渐隐
    float edgeAlpha = smoothstep(-13.0, -9.5, pos.y) * (1.0 - smoothstep(9.5, 13.0, pos.y));
    vAlpha = edgeAlpha * (0.45 + 0.4 * fract(phase * 3.7));

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(size * uPixelRatio * (20.0 / max(-mvPos.z, 2.0)), 1.5, 22.0);
  }
`;

export const SNOW_FRAGMENT_SHADER = /* glsl */ `
  varying float vPhase;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // 柔光六角雪花轮廓（零向量保护防 NaN）
    float ang = (d > 0.0005 ? atan(uv.y, uv.x) : 0.0) + vPhase * 6.2831;
    float hex = 0.8 + 0.2 * cos(ang * 6.0);
    float soft = smoothstep(0.5 * hex, 0.08, d);
    float core = exp(-d * d * 14.0);
    float alpha = clamp((soft * 0.65 + core * 0.55) * vAlpha, 0.0, 0.92);
    gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), alpha);
  }
`;
