// ============================================================
// RCT Vertex Shader — direkt editierbar
// ============================================================
const RCT_VERTEX_SHADER = `
varying vec3 v_color;

void main() {
  float time = u_time * u_global.noiseSpeed;
  vec2 noiseCoord = resolution * uvNorm * u_global.noiseFreq;

  // Tilting the plane
  float tilt    = resolution.y / 2.0 * uvNorm.y;
  float incline = resolution.x * uvNorm.x / 2.0 * u_vertDeform.incline;
  float offset  = resolution.x / 2.0 * u_vertDeform.incline
                  * mix(u_vertDeform.offsetBottom, u_vertDeform.offsetTop, uv.y);

  // Vertex noise
  float noise = snoise(vec3(
    noiseCoord.x * u_vertDeform.noiseFreq.x + time * u_vertDeform.noiseFlow,
    noiseCoord.y * u_vertDeform.noiseFreq.y,
    time * u_vertDeform.noiseSpeed + u_vertDeform.noiseSeed
  )) * u_vertDeform.noiseAmp;

  noise *= 1.0 - pow(abs(uvNorm.y), 2.0);
  noise  = max(0.0, noise);

  vec3 pos = vec3(
    position.x,
    position.y + tilt + incline + noise - offset,
    position.z
  );

  // Vertex color
  if (u_active_colors[0] == 1.) {
    v_color = u_baseColor;
  }

  for (int i = 0; i < u_waveLayers_length; i++) {
    if (u_active_colors[i + 1] == 1.) {
      WaveLayers layer = u_waveLayers[i];

      float noise = smoothstep(
        layer.noiseFloor,
        layer.noiseCeil,
        snoise(vec3(
          noiseCoord.x * layer.noiseFreq.x + time * layer.noiseFlow,
          noiseCoord.y * layer.noiseFreq.y,
          time * layer.noiseSpeed + layer.noiseSeed
        )) / 2.0 + 0.5
      );

      float bw;
      if (u_line_mode < 0.5) {
        bw = pow(noise, 4.);
      } else if (u_line_mode < 1.5) {
        float ln = fract(noise * u_line_count);
        float lm = 1.0 - smoothstep(0.0, u_line_width, ln)
                       * smoothstep(1.0, 1.0 - u_line_width, ln);
        bw = lm * noise;
      } else {
        bw = pow(noise, 4.);
      }
      v_color = blendNormal(v_color, layer.color, bw);
    }
  }

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;
// ============================================================
// RCT Vertex Shader FLAT (lineMode 3) — kein Aurora, nur Basisfarbe
// ============================================================
const RCT_VERTEX_SHADER_FLAT = `
varying vec3 v_color;

void main() {
  // Dieselbe Transformation wie der normale Shader — nur ohne Noise/Tilt
  float tilt    = resolution.y / 2.0 * uvNorm.y;
  float incline = resolution.x * uvNorm.x / 2.0 * u_vertDeform.incline;
  float offset  = resolution.x / 2.0 * u_vertDeform.incline
                  * mix(u_vertDeform.offsetBottom, u_vertDeform.offsetTop, uv.y);

  vec3 pos = vec3(
    position.x,
    position.y + tilt + incline - offset,
    position.z
  );

  // Hintergrundfarbe aus Theme — steuerbar per vertexShader_bgColor
  v_color = u_bg_color;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;



// ============================================================
// RCT Fragment Shader — direkt editierbar
// ============================================================
const RCT_FRAGMENT_SHADER = `
varying vec3 v_color;

// Hash-basiertes Value Noise — kein snoise nötig
float rct_hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float rct_vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rct_hash(i), rct_hash(i + vec2(1,0)), u.x),
             mix(rct_hash(i + vec2(0,1)), rct_hash(i + vec2(1,1)), u.x), u.y);
}
float rct_fbm(vec2 p) {
  float v = 0.0; float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * rct_vnoise(p);
    p  = p * 2.13 + vec2(1.3, 1.7);
    a *= 0.50;
  }
  return v;
}
// Pseudo-3D-Noise via z-Layer-Interpolation: zwei rct_vnoise(XY) mit
// asymmetrischen z-shifts, smoothstep-interpoliert in z. Range [-1, 1].
// Saubere Animation in z ohne Hash-Kollisionen die der 8-Corner-Variante hatte.
float rct_vnoise3(vec3 p) {
  float zf = fract(p.z);
  float zs = floor(p.z);
  float u  = zf * zf * (3.0 - 2.0 * zf);
  float a  = rct_vnoise(p.xy + vec2(zs       * 7.13, zs       * 3.71));
  float b  = rct_vnoise(p.xy + vec2((zs+1.0) * 7.13, (zs+1.0) * 3.71));
  return mix(a, b, u) * 2.0 - 1.0;
}

// 3×5 Pixel-Digit Bitmap (bit = row*3+col, row0=top)
// 0=31599 1=29850 2=29671 3=31207 4=18925 5=31183 6=31695 7=9511 8=31727 9=31215
float rct_tachoBit(float d, float bit) {
    float b;
    if      (d < 0.5) b = 31599.0;
    else if (d < 1.5) b = 29850.0;
    else if (d < 2.5) b = 29671.0;
    else if (d < 3.5) b = 31207.0;
    else if (d < 4.5) b = 18925.0;
    else if (d < 5.5) b = 31183.0;
    else if (d < 6.5) b = 31695.0;
    else if (d < 7.5) b = 9511.0;
    else if (d < 8.5) b = 31727.0;
    else              b = 31215.0;
    return mod(floor(b / pow(2.0, bit)), 2.0);
}

// Entgegenkommendes Auto (perspektivisch skaliert, von vorne)
void rct_traffic(vec2 uv, float tX, float tZ, float horiz, float ar, float camX, inout vec3 color) {
    if (tZ <= 0.02) return;
    float vF    = tZ * 0.42;
    float relZ  = 1.3 / vF;
    float tScrX = tX / (relZ * ar * 1.1) + 0.5 - camX;
    float tScrY = horiz - vF;
    float tSc   = 0.106 * vF;

    vec2  cp    = (uv - vec2(tScrX, tScrY + tSc * 0.45)) / tSc;
    cp          = floor(cp / 0.125 + 0.5) * 0.125;

    float fBody = step(cp.y, 0.52) * step(0.0,  cp.y) * step(-1.0, cp.x) * step(cp.x, 1.0);
    float fCab  = step(cp.y, 0.94) * step(0.52, cp.y) * step(-0.6, cp.x) * step(cp.x, 0.6);
    float fCar  = max(fBody, fCab);
    float fW1   = step(length(cp - vec2(-0.70, 0.0)), 0.30);
    float fW2   = step(length(cp - vec2( 0.70, 0.0)), 0.30);
    float fWhl  = max(fW1, fW2);
    float fWind = step(cp.y, 0.90) * step(0.54, cp.y) * step(-0.52, cp.x) * step(cp.x, 0.52);
    float fHL1  = step(length(cp - vec2(-0.55, 0.38)), 0.16);
    float fHL2  = step(length(cp - vec2( 0.55, 0.38)), 0.16);
    float fHL   = max(fHL1, fHL2);

    float fog   = smoothstep(0.0, 0.05, vF);
    vec3  cFinal = vec3(0.0);
    cFinal = mix(cFinal, vec3(0.03, 0.01, 0.01), fWhl);
    cFinal = mix(cFinal, vec3(0.65, 0.12, 0.05), fCar);
    cFinal = mix(cFinal, vec3(0.06, 0.18, 0.40) * 0.5, fWind);
    cFinal = mix(cFinal, vec3(1.0, 0.97, 0.80),  fHL);
    color  = mix(color, cFinal, max(fCar, fWhl) * fog);

    float glow = smoothstep(tSc * 2.2, 0.0, length((uv - vec2(tScrX, tScrY + tSc * 0.25)) * vec2(1.0, 1.4)));
    color += vec3(1.0, 0.97, 0.80) * glow * 0.35 * fog;
}

// Glasblase/Tropfen: Fresnel-Rim + Highlight + Caustic
// stretch > 1.0 = vertikal gestreckt (Tropfenform)
vec3 rct_bubble(vec2 p, vec2 c, float r, float stretch, vec3 col) {
  vec2 dp  = p - c;
  float d  = length(vec2(dp.x, dp.y / stretch));
  float rim   = smoothstep(r*1.14, r*0.93, d) - smoothstep(r*0.93, r*0.70, d);
  float inner = smoothstep(r*0.88, r*0.44, d) * 0.10;
  float hl    = smoothstep(r*0.21, 0.0, length(p - c - vec2(-r*0.27,  r*stretch*0.33))) * 0.98;
  float cst   = smoothstep(r*0.15, 0.0, length(p - c - vec2( r*0.09, -r*stretch*0.37))) * 0.40;
  return col * (rim + inner + cst) + vec3(hl * 0.9, hl * 1.0, hl * 0.85);
}

// rct_tanh4: WebGL1-Polyfill für tanh(vec4) — stabil auch für große Werte
vec4 rct_tanh4(vec4 x) {
  vec4 e = exp(-2.0 * abs(x));
  return sign(x) * (1.0 - e) / (1.0 + e);
}

// === Wave Theme (Mode 17) Helpers ===
mat2 rct_rot2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

vec3 rct_pal(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return a + b * cos(6.2831853 * (c * t + d));
}
vec3 rct_spc(float n, float bright) {
  return rct_pal(n, vec3(bright), vec3(0.5), vec3(1.0), vec3(0.0, 0.33, 0.67));
}

// Wave-Displacement (gestackte exp(sin)*cos-Wellen mit drag + rotation)
vec2 rct_wavedx(vec2 wavPos, int iters, float t) {
  vec2 dx = vec2(0.0);
  vec2 wavDir = vec2(1.0, 0.0);
  float wavWeight = 1.0;
  wavPos += t * 1.5 * vec2(1.0, 1.0);
  wavPos *= 1.1;
  float wavFreq = 0.5;
  float wavTime = 1.4 * t;
  for (int i = 0; i < 20; i++) {
    if (i >= iters) break;
    wavDir *= rct_rot2(1.21);
    float x = dot(wavDir, wavPos) * wavFreq + wavTime;
    float result = exp(sin(x) - 1.0) * cos(x);
    result *= wavWeight;
    dx += result * wavDir / pow(wavWeight, 0.65);
    wavFreq *= 1.2;
    wavTime *= 1.095;
    wavPos -= wavDir * result * 0.93;
    wavWeight *= 0.8;
  }
  float wavSum = -(pow(0.8, float(iters)) - 1.0) * 3.5;
  return dx / pow(wavSum, 0.35);
}

float rct_wave_h(vec2 wavPos, int iters, float t) {
  float wav = 0.0;
  vec2 wavDir = vec2(1.0, 0.0);
  float wavWeight = 1.0;
  wavPos += t * 1.5 * vec2(1.0, 1.0);
  wavPos *= 1.1;
  float wavFreq = 0.5;
  float wavTime = 1.4 * t;
  for (int i = 0; i < 20; i++) {
    if (i >= iters) break;
    wavDir *= rct_rot2(1.21);
    float x = dot(wavDir, wavPos) * wavFreq + wavTime;
    float wv = exp(sin(x) - 1.0) * wavWeight;
    wav += wv;
    wavFreq *= 1.2;
    wavTime *= 1.095;
    wavPos -= wavDir * wv * 0.93 * cos(x);
    wavWeight *= 0.8;
  }
  float wavSum = -(pow(0.8, float(iters)) - 1.0) * 3.5;
  return wav / wavSum;
}

float rct_wave_map(vec3 p, float t)  { return p.y - rct_wave_h(p.xz, 4, t); }
vec3  rct_wave_norm(vec3 p, float t) { vec2 w = -rct_wavedx(p.xz, 6, t); return normalize(vec3(w.x, 1.0, w.y)); }

// Sky mit Sonne + Wolken (variabler Loop-Bound auf WebGL1-fix mit break umgebaut)
vec3 rct_sky(vec3 rd, vec2 res, float t, float spec) {
  float px = 1.5 / min(res.x, res.y);
  vec3 rdo = rd;
  float rad = 0.05;  // Sonnen-Radius (kleiner)
  vec3 col = vec3(0.0);
  vec2 sunrot = vec2(-0.55, -0.25);  // weiter nach rechts
  rd.yz *= rct_rot2(sunrot.y);
  rd.xz *= rct_rot2(sunrot.x);
  float sFade = 2.5 / min(res.x, res.y);
  float zFade = rd.z * 0.5 + 0.5;
  vec3 sc = rct_spc(spec - 0.1, 0.6) * 0.85;
  float a = length(rd.xy);
  vec3 sun = smoothstep(a - px - sFade, a + px + sFade, rad) * sc * zFade * 2.0;
  col += sun;
  col += rad / (rad + pow(a, 1.7)) * sc * zFade;
  col = col + mix(col, rct_spc(spec + 0.1, 0.8), clamp(1.0 - length(col), 0.0, 1.0)) * 0.2;
  // Clouds — variable s-loop, WebGL1-fix
  float e = 0.0;
  vec3 p = rdo;
  p.xz *= 0.4;
  p.x += t * 0.003;
  float s = 200.0;
  for (int i = 0; i < 32; i++) {
    if (s <= 10.0) break;
    p.xz *= rct_rot2(s);
    p += vec3(s);
    e += abs(dot(sin(p * s + t * 0.008) / s, vec3(1.65)));
    s *= 0.8;
  }
  e *= smoothstep(0.5, 0.4, e - 0.095);
  col += e * smoothstep(-0.02, 0.3, rdo.y) * 0.8 * (1.0 - sun * 3.75) * mix(sc, vec3(1.0), 0.4);
  return col;
}

// rct_tanh2: gleiche Polyfill-Logik für vec2 (Inversion-Shader)
vec2 rct_tanh2(vec2 x) {
  vec2 e = exp(-2.0 * abs(x));
  return sign(x) * (1.0 - e) / (1.0 + e);
}

// === Datenmeer (Mode 20) Helpers – Wellenhöhe 0..1 und Heightfield ===
float rct_dm_wave(vec2 w, float t) {
  w += vec2(0.0, 0.6 * (rct_vnoise(w * vec2(0.35, 0.5) + t * 0.05) - 0.5));
  float h = 0.55 * sin(2.1 * w.y - t * 0.9 + 1.6 * sin(0.45 * w.x + 0.3 * w.y))
          + 0.30 * sin(0.9 * w.x + 2.9 * w.y - t * 1.1) + 0.22 * sin(-1.1 * w.x + 3.7 * w.y + t * 0.7)
          + 0.35 * (rct_vnoise(w * vec2(0.6, 1.4) + vec2(0.0, t * 0.25)) - 0.5);
  return clamp(h * 0.6 + 0.5, 0.0, 1.0);
}
float rct_dm_H(vec2 p, float t) { return (rct_dm_wave(p, t) - 0.5) * 0.41; } // Höhe -25 % (Ralph 10.11.)
// Delfin im Floß-Meer (Modus 21, Ralph 15.11.2026): Sheet 4×4 auf u_tex3; d0 = Drehpunkt (px), px je Sheet-px, Drehung · d1 = Spalte, Zeile, Richtung, Wasserlinie (px) · d2 = Helligkeit, Deckkraft, unter Wasser (1)
vec3 rct_delfin(vec3 cOut, vec2 cssP, float bt, vec4 d0, vec4 d1, vec4 d2) {
      float dca = cos(d0.w), dsa = sin(d0.w), dwy = d1.w;   // d0 = Drehpunkt (px), px je Sheet-px, Drehung · d1 = Spalte, Zeile, Richtung, Wasserlinie (px) · d2 = Helligkeit, Deckkraft, unter Wasser (1)
      for (int k = 0; k < 2; k++) {   // k = 0 Spiegelbild unter der Wasserlinie, k = 1 Delfin darüber
        vec2 Q = cssP; float ds = 1.0;
        bool unter = d2.z > 0.5;   // Ralph 15.11.: vor dem Floß unter Wasser vorbeischwimmen – kein Spiegelbild, keine Wasserlinie, Bild durch die Wellen verzerrt
        if (unter) { ds = k == 1 ? 1.0 : 0.0; Q = cssP + vec2(sin(cssP.y * 0.06 + bt * 1.9) * 3.0 + sin(cssP.x * 0.021 - bt * 1.3) * 2.0, sin(cssP.x * 0.045 + bt * 1.6) * 2.5); }
        else if (k == 0) { float below = cssP.y - dwy; ds = below > 0.0 ? 0.32 * (1.0 - smoothstep(0.0, 120.0 * d0.z, below)) : 0.0;
          Q = vec2(cssP.x + sin(cssP.y * 0.09 + bt * 2.3) * 2.0, 2.0 * dwy - cssP.y); }
        else ds = cssP.y < dwy ? 1.0 : 0.0;
        if (ds > 0.0) {
          vec2 v = Q - d0.xy; v = vec2(v.x * dca + v.y * dsa, -v.x * dsa + v.y * dca); v.x *= d1.z;
          vec2 fu = (v / d0.z + vec2(139.0, 120.0)) / 256.0;   // Drehpunkt im 256er-Bild (Schwerpunkt, Sheet v2)
          float inD = step(0.0, fu.x) * step(fu.x, 1.0) * step(0.0, fu.y) * step(fu.y, 1.0);
          vec4 D = texture2D(u_tex3, vec2((d1.x + clamp(fu.x, 0.0, 1.0)) / 4.0, 1.0 - (d1.y + clamp(fu.y, 0.0, 1.0)) / 4.0)) * inD;
          vec3 dc = mix(vec3(dot(D.rgb, vec3(0.299, 0.587, 0.114))), D.rgb, 0.8) * d2.x;
          if (unter) dc = mix(cOut, dc * vec3(0.3, 0.48, 0.6), 0.5 + 0.12 * sin(Q.x * 0.03 + Q.y * 0.05 - bt * 2.0) * sin(Q.x * 0.017 - bt * 1.1));   // unter Wasser: blaugrün, halb durchscheinend, Lichtflackern
          else if (k == 0) dc = mix(dc * 0.55, cOut, 0.25);
          cOut = mix(cOut, dc, D.a * d2.y * ds);
        }
      }
      return cOut;
}

// === Starry Planes Theme (Mode 18) Helpers ===
// Adapted from CC0 "Starry planes" by mrange (public domain).
// SDF + smin helpers MIT-licensed by Inigo Quilez.
// ACES tonemap approximation by Matt Taylor.
const float rct_starry_pi        = 3.14159265358979;
const float rct_starry_planeDist = 0.5;
const float rct_starry_furthest  = 16.0;
const float rct_starry_fadeFrom  = 8.0;
const vec2  rct_starry_pathA     = vec2(0.31, 0.41);
const vec2  rct_starry_pathB     = vec2(1.0, 0.70710678);  // sqrt(0.5)

vec3 rct_starry_aces(vec3 v) {
  v = max(v, 0.0) * 0.6;
  return clamp((v*(2.51*v+0.03))/(v*(2.43*v+0.59)+0.14), 0.0, 1.0);
}

vec3 rct_starry_offset(float z) {
  return vec3(rct_starry_pathB * sin(rct_starry_pathA * z), z);
}

vec3 rct_starry_doffset(float z) {
  return vec3(rct_starry_pathA * rct_starry_pathB * cos(rct_starry_pathA * z), 1.0);
}

vec3 rct_starry_ddoffset(float z) {
  return vec3(-rct_starry_pathA * rct_starry_pathA * rct_starry_pathB * sin(rct_starry_pathA * z), 0.0);
}

vec4 rct_starry_alphaBlend(vec4 back, vec4 front) {
  float w = front.w + back.w * (1.0 - front.w);
  vec3 xyz = (front.xyz * front.w + back.xyz * back.w * (1.0 - front.w)) / max(w, 1e-6);
  return w > 0.0 ? vec4(xyz, w) : vec4(0.0);
}

float rct_starry_pmin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float rct_starry_pabs(float a, float k) {
  return -rct_starry_pmin(a, -a, k);
}

float rct_starry_star5(vec2 p, float r, float rf, float sm) {
  p = -p;
  const vec2 k1 = vec2( 0.809016994375, -0.587785252292);
  const vec2 k2 = vec2(-0.809016994375, -0.587785252292);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = rct_starry_pabs(p.x, sm);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

vec3 rct_starry_palette(float n) {
  return 0.5 + 0.5 * sin(vec3(0.0, 1.0, 2.0) + n);
}

vec4 rct_starry_plane(vec3 pp, vec3 npp, float pd, float n) {
  float aa = 3.0 * pd * distance(pp.xy, npp.xy);
  vec2 p2 = pp.xy - rct_starry_offset(pp.z).xy;
  vec2 doff  = rct_starry_ddoffset(pp.z).xz;
  vec2 ddoff = rct_starry_doffset(pp.z).xz;
  float dd = dot(doff, ddoff);
  p2 = rct_rot2(dd * rct_starry_pi * 5.0) * p2;

  float d0 = rct_starry_star5(p2, 0.45, 1.6, 0.2) - 0.02;
  float d1 = d0 - 0.01;
  float d2 = length(p2);
  const float colp  = 314.159265;  // pi*100
  float colaa = aa * 200.0;

  vec4 col = vec4(0.0);
  col.xyz = rct_starry_palette(0.5 * n + 2.0 * d2)
          * mix(0.5 / (d2 * d2), 1.0, smoothstep(-0.5 + colaa, 0.5 + colaa, sin(d2 * colp)))
          / max(3.0 * d2 * d2, 0.1);
  col.xyz = mix(col.xyz, vec3(2.0), smoothstep(aa, -aa, d1));
  col.w   = smoothstep(aa, -aa, -d0);
  return col;
}

vec3 rct_starry_render(vec3 ww, vec3 uu, vec3 vv, vec3 ro, vec2 p, vec2 res) {
  vec2 np = p + 1.0 / res.xy;
  float rdd = 1.75;

  vec3 rd  = normalize(p.x  * uu + p.y  * vv + rdd * ww);
  vec3 nrd = normalize(np.x * uu + np.y * vv + rdd * ww);

  float nz = floor(ro.z / rct_starry_planeDist);
  vec4 acol = vec4(0.0);
  vec3 aro  = ro;
  float apd = 0.0;

  for (int i = 1; i <= 16; i++) {
    if (acol.w > 0.95) break;
    float fi = float(i);
    float pz = rct_starry_planeDist * (nz + fi);
    float lpd = (pz - aro.z) / rd.z;
    float npd = (pz - aro.z) / nrd.z;

    vec3 pp  = aro + rd  * lpd;
    vec3 npp = aro + nrd * npd;
    apd += lpd;

    float dz = pp.z - ro.z;
    float fadeIn  = smoothstep(rct_starry_planeDist * rct_starry_furthest,
                               rct_starry_planeDist * rct_starry_fadeFrom, dz);
    float fadeOut = smoothstep(0.0, rct_starry_planeDist * 0.1, dz);

    vec4 pcol = rct_starry_plane(pp, npp, apd, nz + fi);
    pcol.w *= fadeOut * fadeIn;
    acol = rct_starry_alphaBlend(pcol, acol);
    aro = pp;
  }

  return acol.xyz * acol.w;
}

// Wave-Renderer
vec3 rct_render_wave(vec2 fc, vec2 res, float t, float spec) {
  vec2 uv = (fc - 0.5 * res) / min(res.y, res.x);
  vec3 col = vec3(0.0);
  vec3 ro = vec3(0.0, 2.475, -3.3);
  vec3 lk = vec3(0.0, 2.0, 0.0);
  vec3 fwd = normalize(lk - ro);
  vec3 rgt = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 rd  = normalize(fwd * 0.9 + uv.x * rgt + uv.y * cross(fwd, rgt));

  float dO = 0.0;
  bool hit = false;
  vec3 p = ro;
  float tPln = -(ro.y - 1.86) / rd.y;
  if (tPln > 0.0) {
    dO += tPln;
    for (int i = 0; i < 32; i++) {
      p = ro + rd * dO;
      float d = rct_wave_map(p, t);
      dO += d;
      if (abs(d) < 0.005 || i > 30) { hit = true; break; }
      if (dO > 35.0) { dO = 35.0; break; }
    }
  }

  vec3 skyrd = rct_sky(rd, res, t, spec);
  if (hit) {
    vec3 n   = rct_wave_norm(p, t);
    vec3 rfl = reflect(rd, n); rfl.y = abs(rfl.y);
    vec3 rf  = refract(rd, n, 1.0 / 1.33);
    float fres = clamp(pow(1.0 - max(0.0, dot(-n, rd)), 5.0), 0.0, 1.0);
    vec2 sunrot = vec2(-0.55, -0.25);
    vec3 sunDir = vec3(0.0, 0.15, 1.0);
    sunDir.xz *= rct_rot2(-sunrot.x);
    col += rct_sky(rfl, res, t, spec) * fres * 0.9;
    float subRefract = pow(max(0.0, dot(rf, sunDir)), 35.0);
    col += pow(rct_spc(spec - 0.1, 0.5), vec3(2.2)) * subRefract * 2.5;
    vec3 rd2 = rd; rd2.xz *= rct_rot2(sunrot.x);
    vec3 waterCol = clamp(rct_spc(spec - 0.1, 0.4), 0.0, 1.0)
                    * (0.4 * pow(min(p.y * 0.7 + 0.9, 1.8), 4.0)
                       * length(skyrd) * (rd2.z * 0.15 + 0.85));
    col += waterCol * 0.17;
    col = mix(col, skyrd, dO / 35.0);
  } else {
    col += skyrd;
  }
  col = clamp(col, 0.0, 1.0);
  col = pow(col, vec3(0.87));
  col *= 1.0 - 0.8 * pow(length(uv * vec2(0.8, 1.0)), 2.7);
  return col;
}

void main() {
  vec3 color = v_color;

  if (u_darken_top == 1.0) {
    vec2 st = gl_FragCoord.xy / resolution.xy;
    color.g -= pow(st.y + sin(-12.0) * st.x, u_shadow_power) * 0.4;
  }

  // Modus 2 + 3: horizontale Sinuswellen
  if (u_line_mode > 1.5 && u_line_mode < 3.5) {
    float y           = gl_FragCoord.y;
    float x           = gl_FragCoord.x / resolution.x;
    float spacing     = resolution.y / u_line_count;
    float mouseDist   = distance(gl_FragCoord.xy / resolution.xy, u_mouse);
    float mouseEffect = 0.3 / (0.05 + mouseDist);
    float wave        = sin(x * 18.85 - u_time * u_line_speed * 0.05 + mouseEffect)
                        * spacing * u_line_width;
    float t           = mod(y + wave, spacing);
    float dist        = abs(t - spacing * 0.5);
    float line        = 1.0 - smoothstep(0.5, 1.5, dist);

    vec3 lineColor;
    if (u_line_mode > 2.5) {
      lineColor = u_line_color;
    } else {
      lineColor = clamp(v_color * 2.0 + 0.2, 0.0, 1.0);
    }
    color = mix(color, lineColor, line);
  }

  // Modus 4: radiale Strahlen vom Zentrum — Sonnenwind / Pulsar
  if (u_line_mode > 3.5 && u_line_mode < 4.5) {
    vec2 uv     = gl_FragCoord.xy / resolution.xy;
    vec2 center = vec2(0.5, 0.5);
    vec2 delta  = uv - center;

    // Winkel + langsame Rotation über Zeit
    float angle  = atan(delta.y, delta.x);
    float rot    = angle + u_time * u_line_speed * 0.02;

    // Radius — für Intensitätsverlauf
    float radius = length(delta * vec2(resolution.x / resolution.y, 1.0));

    // Strahlen: u_line_count Perioden über 2*PI
    float period = 6.2832 / u_line_count;
    float t      = mod(rot, period);
    float dist   = abs(t - period * 0.5);

    // Breite wächst nach außen — natürlicher Strahlenverlauf
    float hw     = period * u_line_width * 0.5 * (0.2 + radius) ;
    float ray    = 1.0 - smoothstep(0.0, hw, dist);

    // Maus zieht Strahlen leicht an
    float mouseDist   = distance(uv, u_mouse);
    float mouseEffect = 0.2 / (0.08 + mouseDist);
    float t2     = mod(rot + mouseEffect, period);
    float dist2  = abs(t2 - period * 0.5);
    float ray2   = 1.0 - smoothstep(0.0, hw, dist2);
    ray = max(ray, ray2 * 0.6);

    // Intensität nimmt nach außen ab — kommt aus dem Loch
    float intensity = ray * (1.25 - smoothstep(0.0, 0.75, radius));

    color = mix(color, u_line_color, intensity);
  }

  // Modus 5: Strahlen mit Lemniskate-Zentrum (liegende Acht) + Maus
  if (u_line_mode > 4.5 && u_line_mode < 5.5) {
    vec2 uv = gl_FragCoord.xy / resolution.xy;

    // Lemniskate (Bernoulli) — liegende Acht als Zentrum-Pfad
    float lemT     = u_time * u_line_speed * 0.15;
    float lemX     = 0.5 + sin(lemT) * u_line_width * 0.35;
    float lemY     = 0.5 + sin(lemT * 2.0) * u_line_width * 0.18;
    vec2 lemCenter = vec2(lemX, lemY);

    // Maus-Einfluss
    float mousePull = 0.0;
    vec2 center = mix(lemCenter, u_mouse, mousePull *
                  (1.0 - smoothstep(0.0, 0.15, distance(u_mouse, vec2(0.5, 0.5)))));

    vec2 delta  = uv - center;
    float angle  = atan(delta.y, delta.x);
    float rot    = angle + u_time * u_line_speed * 0.02;
    float radius = length(delta * vec2(resolution.x / resolution.y, 1.0));
    float period = 6.2832 / u_line_count;
    float t      = mod(rot, period);
    float dist   = abs(t - period * 0.5);
    float hw     = period * 0.3 * (0.15 + radius);
    float ray    = 1.0 - smoothstep(0.0, hw, dist);
    float intensity = ray * (1.3 - smoothstep(0.0, 0.8, radius));
    color = mix(color, u_line_color, intensity);
  }

  // Modus 6: Honig-Tropfen — von oben nach unten, versetzt, mit Lifecycle
  if (u_line_mode > 5.5 && u_line_mode < 6.5) {
    vec2 uv   = gl_FragCoord.xy / resolution.xy;
    float y   = 1.0 - uv.y;  // Y invertieren: 0=oben, 1=unten
    float ar  = resolution.x / resolution.y;
    float spd = u_line_speed;

    float honey     = 0.0;
    float alpha     = 0.0;
    float highlight = 0.0;
    float N      = u_line_count + 2.0;  // +2 Fäden

    // Cycle: Laufen (1.0) + Stehen (1s) + Fadeout (2.5s)
    // Bei spd=0.02 und cycleDur=12 → ca. 10s laufen, 1s stehen, 2.5s faden
    float cycleDur  = 17.5;  // Gesamtdauer in u_time Einheiten
    float runEnd    = 10.0 / cycleDur;   // Faden unten angekommen
    float holdEnd   = 11.0 / cycleDur;   // 1s stehen
    float fadeEnd   = 1.0;               // 2.5s faden bis Ende

    for (int i = 0; i < 14; i++) {
      if (float(i) >= N) break;
      float fi    = float(i);
      float phase = fi * 1.618;
      float delay = mod(phase, 5.0) / 5.0;

      float localT   = mod(u_time * spd + delay * cycleDur, cycleDur);
      float t        = localT / cycleDur;  // 0..1 über gesamten Cycle

      // Progress: nur während der Lauf-Phase 0→1
      float progress = clamp(t / runEnd, 0.0, 1.0);

      // Opacity: fadeIn am Start, Halten, dann 2.5s Fadeout
      float fadeIn   = smoothstep(0.0, 0.05, t);
      float fadeOut  = 1.0 - smoothstep(holdEnd, fadeEnd, t);
      float opacity  = fadeIn * fadeOut;

      // X-Position
      float cx = (fi + 0.5) / N
               + sin(u_time * spd * 0.04 + phase) * 0.025
               + sin(u_time * spd * 0.09 + phase * 1.7) * 0.012;

      // Welligkeit — skaliert mit u_wave_strength (Honig=0.2, Toxic=1.0)
      float indSpd  = u_slime_mode > 0.5 ? spd * (0.6 + mod(fi * 0.7391, 0.9)) : spd;
      float waveX = (sin(y * 8.0  + u_time * indSpd * 0.30 + phase) * 0.022
                  +  sin(y * 3.5  + u_time * indSpd * 0.14 + phase * 2.1) * 0.030
                  +  sin(y * 18.0 + u_time * indSpd * 0.52 + phase * 0.7) * 0.008
                  +  sin(y * 1.2  + u_time * indSpd * 0.04 + phase * 3.1) * 0.015)
                  * u_wave_strength;
      float dx = (uv.x - cx - waveX) * ar;

      // Fadenbreite
      float widthBase = u_line_width * 0.013;
      float waveAmp = u_slime_mode > 0.5 ? 1.8 : 1.0;
      float widthWave = 1.0
                      + 0.22 * sin(y * 5.0  + u_time * indSpd * 0.20 + phase) * waveAmp
                      + 0.13 * sin(y * 11.0 + u_time * indSpd * 0.38 + phase * 2.7) * waveAmp
                      + 0.09 * sin(y * 2.0  + u_time * indSpd * 0.06 + phase * 1.3) * waveAmp
                      + 0.05 * sin(y * 22.0 + u_time * indSpd * 0.60 + phase * 0.5) * waveAmp;
      float width = widthBase * widthWave * (1.0 + (1.0 - y) * 0.8);

      // Hauptfaden — Slime: ~80% solid+Glanz, ~20% Outline/Röhre
      float thinFade   = smoothstep(0.82, 1.18, widthWave);
      float outlineMode = u_slime_mode > 0.5 ? step(0.80, mod(phase, 1.0)) : 0.0;

      float solidStrand   = smoothstep(width, width * 0.2, abs(dx));
      float outerStrand   = smoothstep(width, width * 0.15, abs(dx));
      float innerCut      = mix(1.0, smoothstep(0.0, width * 0.18, abs(dx)), thinFade);
      float outlineStrand = outerStrand * innerCut;
      float strand        = mix(solidStrand, outlineStrand, outlineMode);

      float strandVisible = strand * smoothstep(progress + 0.01, progress - 0.005, y);

      // Glanzstreifen nur bei solid-Fäden
      if (u_slime_mode > 0.5) {
        float specLine = smoothstep(width * 0.12, 0.0, abs(dx))
                       * smoothstep(progress + 0.01, progress - 0.005, y)
                       * opacity * thinFade * (1.0 - outlineMode);
        highlight = max(highlight, specLine);
      }

      // Verzweigungen — 2 Abzweigungen pro Faden an fixen Y-Positionen
      float branchStr = 0.0;

      // Verzweigung 1: bei y=0.3, läuft schräg rechts
      float b1Y     = 0.30;
      float b1Active = smoothstep(b1Y + 0.01, b1Y - 0.005, y)   // nur unter b1Y
                     * smoothstep(b1Y - 0.25, b1Y, y);           // max 25% lang
      float b1X     = cx + waveX + (y - b1Y) * 0.18             // schräg rechts
                     + sin(y * 12.0 + phase * 3.1) * 0.008;     // leicht gewellt
      float b1dx    = (uv.x - b1X) * ar;
      float b1w     = width * 0.55;
      float b1strand = smoothstep(b1w, b1w * 0.2, abs(b1dx));
      branchStr = max(branchStr, b1strand * b1Active * opacity
                    * smoothstep(b1Y, b1Y - 0.02, y));           // fadeIn an Abzweigung

      // Verzweigung 2: bei y=0.62, läuft schräg links
      float b2Y     = 0.62;
      float b2Active = smoothstep(b2Y + 0.01, b2Y - 0.005, y)
                     * smoothstep(b2Y - 0.20, b2Y, y);
      float b2X     = cx + waveX - (y - b2Y) * 0.14
                     + sin(y * 9.0 + phase * 2.3) * 0.007;
      float b2dx    = (uv.x - b2X) * ar;
      float b2w     = width * 0.45;
      float b2strand = smoothstep(b2w, b2w * 0.2, abs(b2dx));
      branchStr = max(branchStr, b2strand * b2Active * opacity
                    * smoothstep(b2Y, b2Y - 0.02, y));

      // Tropfen-Spitze — oben rund (geht in Faden über), unten spitz
      float dropY    = progress;
      float dropDir  = step(0.0, y - dropY); // 0=oberhalb Spitze, 1=unterhalb
      float yScale   = mix(1.2, 5.0, dropDir); // oben weich, unten sehr spitz
      float dropDist = length(vec2(dx * 3.2, (y - dropY) * yScale));
      float drop     = smoothstep(width * 2.8, width * 0.5, dropDist) * opacity;

      // Tropfen an Verzweigungsenden
      float db1Dist = length(vec2(b1dx * 2.0, (y - (b1Y - 0.22)) * 1.2));
      float db1     = smoothstep(b1w * 2.5, b1w * 0.5, db1Dist) * b1Active * opacity;
      float db2Dist = length(vec2(b2dx * 2.0, (y - (b2Y - 0.18)) * 1.2));
      float db2     = smoothstep(b2w * 2.5, b2w * 0.5, db2Dist) * b2Active * opacity;

      // Branches entfernt — nur Hauptfaden + Tropfen
      float total = max(strandVisible * opacity, drop);
      honey = max(honey, total);
      alpha = max(alpha, total);
    }

    // Rand-Vignette: Mitte voll sichtbar, Ränder etwas transparenter
    float distCenter = abs(uv.x - 0.5) * 2.0;
    float vignette   = 1.0 - smoothstep(0.4, 1.0, distCenter) * 0.5;
    alpha *= vignette;

    float gloss      = honey * honey * 1.4;
    float innerDepth = smoothstep(0.6, 1.0, honey);

    vec3 strandColor;

    if (u_slime_mode > 0.5) {
      // Satter Slime: volle Deckkraft, nur 5-8% Dip im Kern
      vec3 slimeDark  = u_line_color * vec3(0.10, 0.45, 0.04);
      vec3 slimeMid   = u_line_color * vec3(0.22, 1.30, 0.08);
      vec3 slimeGlow  = u_line_color * vec3(0.50, 1.70, 0.25) + vec3(0.0, 0.05, 0.0);
      strandColor = mix(slimeDark, slimeMid, smoothstep(0.0, 0.5, honey));
      strandColor = mix(strandColor, slimeGlow, gloss * innerDepth * 0.6);

      // Glanzstreifen einmischen
      vec3 specColor = u_line_color * vec3(0.25, 1.40, 0.12) + vec3(0.0, 0.04, 0.0);
      strandColor = mix(strandColor, specColor, highlight * 0.65);

      float ap = 0.92 + 0.05 * sin(u_time * u_line_speed * 0.3);
      gl_FragColor = vec4(strandColor, alpha * ap);
    } else {
      // Honey Moon: unverändert
      vec3 honeyDark   = u_line_color * vec3(0.55, 0.30, 0.02);
      vec3 honeyMid    = u_line_color * vec3(0.90, 0.65, 0.10);
      vec3 honeyBright = u_line_color * vec3(1.60, 1.20, 0.60) + 0.05;
      strandColor = mix(honeyDark, honeyMid, honey);
      strandColor = mix(strandColor, honeyBright, gloss * innerDepth * 0.5);
      gl_FragColor = vec4(strandColor, alpha * (0.85 + 0.05 * sin(u_time * u_line_speed * 0.3)));
    }
    return;

  }

  // Modus 7: Rosenblätter — Rhodonea + Fibonacci-Spiralversatz, geschlossene Blüte
  if (u_line_mode > 6.5 && u_line_mode < 7.5) {
    // Elliptische Normierung — Rose füllt 16:9 natürlich ohne zu clippen
    vec2 pn      = (gl_FragCoord.xy - resolution.xy * 0.5) / resolution.y;
    float ax     = 0.92 * u_line_width;  // X-Halbachse (Breite)
    float ay     = 0.39 * u_line_width;  // Y-Halbachse (kein Clip auf großen Screens)
    vec2 ps      = vec2(pn.x * (ay / ax), pn.y);  // in Ellipsen-Raum
    float r      = length(ps);
    float theta  = atan(ps.y, ps.x);
    float k      = u_line_count;
    float maxR   = ay;
    float GA     = 2.39996323;           // Echter Goldener Winkel: 2π·(1−1/φ) = 137.5°
    float PHI    = 1.6180339887;

    float petals  = 0.0;
    float glow    = 0.0;
    float maxOpac = 0.0;

    for (int i = 0; i < 12; i++) {
      float fi     = float(i);
      float angOff = fi * GA;            // Fibonacci-Spiralversatz
      float tOff   = fi * PHI * 1.1;

      float cycLen  = 4.5;
      float tBase   = u_time * u_line_speed * 0.10 + tOff;
      float t       = mod(tBase, cycLen) / cycLen;
      float cycleN  = floor(tBase / cycLen);   // wievielter Zyklus dieser Welle
      float progress = smoothstep(0.0, 0.55, t);
      float opacity  = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.65, 1.0, t));
      maxOpac = max(maxOpac, opacity);

      // Spawnpunkt dreht pro Zyklus ~8° im Uhrzeigersinn weiter
      float rotPerCycle = -0.14;             // negativ = Uhrzeigersinn
      float angRot = angOff + cycleN * rotPerCycle;

      // Rhodonea — Mindestradius 15% damit Mitte nie komplett leer
      float roseR = max(abs(cos(k * (theta + angRot))), 0.15) * maxR * progress;

      // Blatt von innen nach außen füllen (kein offenes Zentrum)
      float inside  = smoothstep(roseR + 0.009, roseR - 0.003, r);
      // Helligkeitsverlauf: innen dunkel, Rand satt
      float radial  = smoothstep(0.0, roseR * 0.9, r);
      float layer   = inside * (0.25 + radial * 0.75) * opacity;
      petals = max(petals, layer);

      // Leuchtkontur
      float edge = smoothstep(0.014, 0.0, abs(r - roseR)) * step(0.02, maxR * 0.15) * opacity;
      glow = max(glow, edge);
    }

    // Immer geschlossener dunkler Kern — verhindert Lücken zur Mitte
    float core = smoothstep(maxR * 0.18, 0.0, r) * maxOpac;

    vec3 petalDark  = u_line_color * 0.08;
    vec3 petalMid   = u_line_color * 0.78;
    vec3 petalGlow  = u_line_color * 1.9 + vec3(0.18, 0.0, 0.06);
    vec3 coreColor  = vec3(0.015, 0.0, 0.005);

    vec3 petalColor = mix(petalDark, petalMid, petals);
    petalColor      = mix(petalColor, petalGlow, glow * 0.9);
    color = mix(color, petalColor, max(petals * 0.92, glow));
    color = mix(color, coreColor, core * 0.88);
  }

  // Modus 8: Claudy Sky — FBM-Wolken, honoris causa
  if (u_line_mode > 7.5 && u_line_mode < 8.5) {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    float t  = u_time * u_line_speed * 0.018;

    // Himmel-Gradient: tiefblau oben → warmem Cyan am Horizont
    vec3 skyTop     = vec3(0.10, 0.22, 0.58);
    vec3 skyHorizon = vec3(0.52, 0.78, 0.96);
    vec3 sky        = mix(skyHorizon, skyTop, pow(uv.y, 0.7));

    // Horizon-Dunst
    sky = mix(sky, vec3(0.82, 0.90, 0.98), smoothstep(0.35, 0.0, uv.y) * 0.45);

    // Mouse-Parallax: Maus von Mitte abweichend → Wolken verschieben sich (3D-Tiefe)
    vec2 mouse  = u_mouse - vec2(0.5, 0.5);  // -0.5..+0.5, zentriert
    vec2 pxFar  = mouse * vec2(-0.06, 0.04); // ferne Schicht: wenig Verschiebung
    vec2 pxNear = mouse * vec2(-0.14, 0.09); // nahe Schicht: mehr Verschiebung

    // Zwei Wolken-Schichten (nah + fern) für Tiefe
    vec2 pFar  = uv * vec2(3.5, 2.5) + vec2(t * 0.6, 0.0) + pxFar;
    vec2 pNear = uv * vec2(2.2, 1.8) + vec2(t, 0.12)       + pxNear;

    float cFar  = smoothstep(0.46, 0.72, rct_fbm(pFar));
    float cNear = smoothstep(0.50, 0.80, rct_fbm(pNear));

    // Wolken nur in oberer Bildhälfte → natürlicher Horizont
    float skyMask = smoothstep(0.0, 0.45, uv.y);
    cFar  *= skyMask;
    cNear *= skyMask;

    // Wolkenfarben: weiß mit blau-grauem Schatten
    vec3 cloudWhite  = vec3(0.97, 0.97, 1.00);
    vec3 cloudShadow = vec3(0.62, 0.70, 0.84);
    vec3 cloudFar    = mix(cloudShadow, cloudWhite, smoothstep(0.0, 1.0, cFar));
    vec3 cloudNear   = mix(cloudShadow * 0.95, cloudWhite, smoothstep(0.0, 1.0, cNear));

    // Sonne: dezentes Glühen oben rechts, leicht mouse-reaktiv
    vec2 sunPos   = vec2(0.78, 0.88) + mouse * 0.025;
    float sunDist = length(uv - sunPos);
    vec3 sunColor = vec3(1.0, 0.97, 0.88);
    float sunHalo = smoothstep(0.40, 0.0, sunDist) * 0.18;
    float sunDisc = smoothstep(0.025, 0.012, sunDist) * 0.55;

    color = sky;
    color = mix(color, cloudFar,  cFar  * 0.75);
    color = mix(color, cloudNear, cNear * 0.90);
    color += sunColor * sunHalo;
    color  = mix(color, sunColor, sunDisc);
    color  = clamp(color, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 9: Glass Tank — Glascontainer mit aufsteigenden Blasen + Caustics
  if (u_line_mode > 8.5 && u_line_mode < 9.5) {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    float sc = resolution.y;                      // normalisiert auf Höhe
    vec2 p   = gl_FragCoord.xy / sc;              // aspect-korrekte Koordinaten
    float ax = resolution.x / sc;                 // aspect ratio
    float t  = u_time * u_line_speed * 0.005;

    // Flüssigkeit: tiefdunkles Teal, heller nach oben
    vec3 deep    = vec3(0.0, 0.018, 0.012);
    vec3 shallow = u_line_color * 0.07;
    color = mix(deep, shallow, pow(uv.y, 0.6));

    // Caustic-Lichtmuster am Boden (animiert)
    vec2 cUV  = vec2(p.x * 3.2, p.y * 2.4);
    float caust = rct_fbm(cUV + vec2(t * 0.5, t * 0.35))
                + rct_fbm(cUV * 1.4 + vec2(-t * 0.3, t * 0.6)) * 0.5;
    caust = smoothstep(0.78, 1.05, caust);
    float floorFade = smoothstep(0.32, 0.0, uv.y);
    color += u_line_color * caust * floorFade * 0.35;

    // Glaswände: Fresnel-Schein links + rechts
    float wallL = smoothstep(0.10, 0.0, uv.x) * smoothstep(0.0, 0.15, uv.y);
    float wallR = smoothstep(0.90, 1.0, uv.x) * smoothstep(0.0, 0.15, uv.y);
    color += u_line_color * (wallL + wallR) * 0.22;

    // Oberfläche: Lichtreflexion oben
    float surf = smoothstep(0.96, 1.0, uv.y);
    color += u_line_color * surf * 0.55 + vec3(0.05) * surf;

    // Aufsteigende Glasblasen — 20 Stück
    for (int i = 0; i < 20; i++) {
      float fi    = float(i);
      float s1    = rct_hash(vec2(fi, 0.13));
      float s2    = rct_hash(vec2(fi, 2.77));
      float s3    = rct_hash(vec2(fi, 5.49));
      float s4    = rct_hash(vec2(fi, 8.31));

      float xBase = s1 * ax * 0.84 + ax * 0.08;  // im Behälter bleiben
      float speed = 0.10 + s2 * 0.25;
      float by    = fract(s3 - t * speed);         // 0=unten, 1=oben, wrapped
      float bSize = 0.009 + s4 * 0.020;

      // Horizontales Taumeln
      float wobble = sin(t * (1.8 + s1 * 2.5) + fi * 1.93) * bSize * 0.9;
      vec2 bc = vec2(xBase + wobble, by);

      if (by > 0.02 && by < 0.97) {
        color += rct_bubble(p, bc, bSize, 1.0, u_line_color);
      }
    }

    color = clamp(color, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 10: Magnetfeld — Dipol-Feldlinien + Lemniskaten-Pole, Maus-reaktiv
  if (u_line_mode > 9.5 && u_line_mode < 10.5) {
    vec2 uv  = gl_FragCoord.xy / resolution.xy;
    float ar = resolution.x / resolution.y;
    // Aspect-korrigierte Koordinaten, zentriert
    vec2 p   = (uv - 0.5) * vec2(ar, 1.0);
    float t  = u_time * u_line_speed * 0.04;

    // Pole tracen eine Lemniskate (liegende Acht), Maus kippt die Achse
    vec2 mouse  = (u_mouse - 0.5) * 0.55;
    float lx    = sin(t) * 0.26;
    float ly    = sin(t * 2.0) * 0.13;
    vec2 posN   = vec2(lx + mouse.x * 0.35,  ly + mouse.y * 0.35);
    vec2 posS   = vec2(-lx - mouse.x * 0.35, -ly - mouse.y * 0.35);

    // Stream-Funktion des 2D-Dipols: Feldlinien = Iso-Konturen von psi
    float psiN  = atan(p.y - posN.y, p.x - posN.x);
    float psiS  = atan(p.y - posS.y, p.x - posS.x);
    float psi   = psiN - psiS;

    // Feldlinien: u_line_count Konturlinien (sin-Streifen)
    float stripe = sin(psi * u_line_count * 0.5);
    float lw     = clamp(0.055 / u_line_width, 0.01, 0.3);
    float line   = 1.0 - smoothstep(0.0, lw, abs(stripe));

    // Lokale Feldstärke — treibt Helligkeit (stärker an den Polen)
    float rN    = length(p - posN);
    float rS    = length(p - posS);
    float B     = clamp(0.004 / (rN * rN + 0.004) + 0.004 / (rS * rS + 0.004), 0.0, 1.0);

    // Richtungsfeld für Farbkodierung: 0=Südpol-Seite, 1=Nordpol-Seite
    vec2 fieldN = (p - posN) / (rN * rN + 0.002);
    vec2 fieldS = -(p - posS) / (rS * rS + 0.002);
    vec2 field  = fieldN + fieldS;
    float len   = length(field);
    float dir   = len > 0.0001
                  ? dot(field / len, normalize(posN - posS)) * 0.5 + 0.5
                  : 0.5;

    // Farben: Nordpol = Theme-Accent, Südpol = Komplementär (warm-rot)
    vec3 colN    = u_line_color;
    vec3 colS    = vec3(u_line_color.b * 0.7 + 0.25,
                        u_line_color.g * 0.20,
                        u_line_color.r * 0.35);
    vec3 lineCol = mix(colS, colN, dir) * (0.55 + B * 2.2);

    // Pol-Glühen + Disc
    float haloN = smoothstep(0.12, 0.0, rN) * 1.8;
    float haloS = smoothstep(0.12, 0.0, rS) * 1.8;
    float discN = smoothstep(0.022, 0.008, rN);
    float discS = smoothstep(0.022, 0.008, rS);

    // Hintergrund: fast schwarz + schwacher Feldfarben-Schimmer
    vec3 bg = vec3(0.018, 0.018, 0.030) + u_line_color * B * 0.06;

    color  = bg;
    color  = mix(color, lineCol, line * 0.88);
    color += colN * haloN;
    color += colS * haloS;
    color  = mix(color, colN * 1.8, discN);
    color  = mix(color, colS * 1.8, discS);
    color  = clamp(color, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 11: Neon Grid — Retro-Perspektivgitter (Synthwave), Maus-reaktiv
  if (u_line_mode > 10.5 && u_line_mode < 11.5) {
    vec2 uv  = gl_FragCoord.xy / resolution.xy;
    float ar = resolution.x / resolution.y;
    float t  = (u_car_active > 0.5 ? u_car_offset : u_time) * u_line_speed * 0.035;

    // Maus: Horizont + Fluchtpunkt
    vec2 mouse    = u_mouse - 0.5;
    float boostN  = clamp(u_car_boost / 4.0, 0.0, 1.0) * step(0.5, u_car_active);
    float horiz   = 0.50 + mouse.y * 0.10 - boostN * 0.08;
    float camX    = mouse.x * 0.35 + u_car_tilt * 0.07;

    // ── HIMMEL ──────────────────────────────────────────────
    float skyT  = smoothstep(horiz, horiz + 0.45, uv.y);
    vec3 skyTop = vec3(0.012, 0.005, 0.035);
    vec3 skyMid = u_line_color * 0.25 + vec3(0.04, 0.0, 0.07);
    vec3 sky    = mix(skyMid, skyTop, skyT);

    // Sterne: pro Rasterzelle ein Punkt (nicht die ganze Zelle leuchten)
    vec2 starGrid = uv * vec2(90.0 * ar, 45.0);
    vec2 starCell = floor(starGrid);
    vec2 starFrac = fract(starGrid);
    float sHash   = rct_hash(starCell);
    // Zufällige Position des Sterns innerhalb der Zelle
    vec2 starPos  = vec2(rct_hash(starCell + 7.3), rct_hash(starCell + 13.1));
    float starDist = length(starFrac - starPos);
    float sTwink  = 0.4 + 0.6 * sin(u_time * u_line_speed * 0.25 + sHash * 23.7);
    sky += vec3(0.7, 0.85, 1.0)
         * step(0.972, sHash)
         * smoothstep(0.13, 0.0, starDist)
         * sTwink
         * step(horiz + 0.01, uv.y);

    // Sonne — halbe Ellipse (breiter als hoch), Synthwave-Style
    float sunCY = horiz + 0.002;
    float ax    = 0.33;   // X-Halbachse (breit, in res.y-Einheiten)
    float ay    = 0.085;  // Y-Halbachse (flach) → Verhältnis ~2.6:1
    float above = step(horiz, uv.y);
    // Ellipsen-Distanz: ex²+ey²<1 → halbe Ellipse über Horizont
    float ex    = (uv.x - 0.5 + camX * 0.25) * ar / ax;
    float ey    = (uv.y - sunCY) / ay;
    float eDist = sqrt(ex * ex + ey * ey);

    // Stripes: gleichmäßig in Y, ~5 Bänder, unten hell
    float fy    = clamp((uv.y - sunCY) / ay, 0.0, 1.0);
    float sStrp = step(0.45, fract(fy * 5.0 + 0.5));

    float sDisc = step(eDist, 1.0) * above * sStrp;
    float sEdge = smoothstep(0.09, 0.0, abs(eDist - 1.0)) * above;  // Ellipsen-Kontur
    float sHalo = smoothstep(2.6, 0.0, eDist) * above * 0.40;
    vec3 sunCol = u_line_color * 1.6 + vec3(0.15, 0.0, 0.05);
    sky  = mix(sky, sunCol * 0.85, sDisc);
    sky += sunCol * 1.8 * sEdge;
    sky += sunCol * sHalo;

    // Horizont-Glow
    sky += u_line_color * smoothstep(0.14, 0.0, abs(uv.y - horiz)) * 0.55;

    // ── BODEN-GRID ──────────────────────────────────────────
    vec3 floorColor = vec3(0.0);

    if (uv.y < horiz) {
      float vF   = max(horiz - uv.y, 0.0001);
      // Kamera-relativ (kein t-Offset) → Vertikallinien driften nicht seitwärts
      float relZ = min(1.3 / vF, 60.0);

      // ── Vertikale Linien (constant X, konvergieren zum Fluchtpunkt, statisch)
      float worldX = (uv.x - 0.5 + camX) * relZ * ar * 1.1;
      float fx     = min(fract(worldX), 1.0 - fract(worldX));
      float lw     = u_line_width * 0.026;
      float lineX  = 1.0 - smoothstep(0.0, lw,        fx);
      float glowX  = (1.0 - smoothstep(0.0, lw * 5.0, fx)) * 0.28;

      // ── Horizontale Linien: Screen-Space-Berechnung — kein Aliasing, kein Blitzen
      // Jede Linie i liegt bei vF_i = 1.3 / (i - scrollFrac)
      // → Position ist analytisch exakt, bewegt sich glatt durch den Screen
      float scrollFrac = fract(t * 3.5);
      float hw   = 0.0022 * u_line_width;  // feste Screen-Space-Breite (~1.5px)
      float hLine = 0.0;
      float hGlow = 0.0;

      for (int i = 1; i <= 26; i++) {
        float D    = float(i) - scrollFrac;
        float vF_l = 1.3 / max(D, 0.05);        // Screen-Position dieser Linie
        float ok   = step(vF_l, 0.54);           // nur innerhalb des sichtbaren Bodens
        float dist = abs(vF - vF_l);
        hLine = max(hLine, (1.0 - smoothstep(0.0, hw,       dist)) * ok);
        hGlow = max(hGlow, (1.0 - smoothstep(0.0, hw * 7.0, dist)) * 0.35 * ok);
      }

      vec3 colZ = u_line_color;
      vec3 colX = vec3(u_line_color.b * 0.6 + 0.35,
                       u_line_color.r * 0.10,
                       u_line_color.r * 0.90);

      // Fog: nur ~10px Einblendung am Horizont
      float fog    = smoothstep(0.0, 0.018, vF);
      float bright = clamp(vF * 3.5, 0.0, 1.0);

      vec3 ground  = vec3(0.008, 0.003, 0.018) + u_line_color * 0.022 * fog;
      floorColor   = ground;
      floorColor  += colZ * (hLine + hGlow) * fog * (0.65 + bright * 0.55);
      floorColor  += colX * (lineX  + glowX) * fog * (0.65 + bright * 0.55);
      // Horizont-Glow auf Boden-Seite — überbrückt den Schnitt zu Himmel
      floorColor  += u_line_color * smoothstep(0.07, 0.0, vF) * 0.30;
    }

    // Compositing
    color = uv.y >= horiz ? sky : floorColor;
    // Horizont-Naht überbrücken: heller Glow-Streifen über beide Seiten
    color += u_line_color * smoothstep(0.012, 0.0, abs(uv.y - horiz)) * 1.4;

    // ── EASTER EGG: 8-Bit Auto ──────────────────────────────────────────────
    if (u_car_active > 0.5) {
      float carDepth = 0.34;
      float carSX    = u_car_x * carDepth / (1.3 * ar * 1.1) + 0.5 - mouse.x * 0.35;
      float n        = clamp(u_car_boost / 4.0, 0.0, 1.0);
      float boostFwd = 1.0 - cos(n * 1.5708);  // Sinus Ease-In: flach → dramatisch
      float carSY    = horiz - carDepth + boostFwd * 0.110;
      float carScale = 0.036;  // halbe Karosserie-Breite im Screen (~50% kleiner)

      vec2  cp = uv - vec2(carSX, carSY + carScale * 0.45);
      cp.x    -= u_car_tilt * cp.y * 0.09;   // Lean beim Lenken
      cp       = cp / carScale;              // normiert: x∈[-1,1]

      // Pixel-Snap: 1/8 Einheit = 1 Pixel → 16px breit
      float px = 0.125;
      cp       = floor(cp / px + 0.5) * px;

      // Shapes (harte Kanten = Pixel-Art)
      float fBody = step(cp.y, 0.52) * step(0.0,  cp.y) * step(-1.0, cp.x) * step(cp.x, 1.0);
      float fCab  = step(cp.y, 0.94) * step(0.52, cp.y) * step(-0.6, cp.x) * step(cp.x, 0.6);
      float fCar  = max(fBody, fCab);
      float fW1   = step(length(cp - vec2(-0.70, 0.0)), 0.30);
      float fW2   = step(length(cp - vec2( 0.70, 0.0)), 0.30);
      float fWhl  = max(fW1, fW2);
      float fWind = step(cp.y, 0.90) * step(0.54, cp.y) * step(-0.52, cp.x) * step(cp.x, 0.52);
      // Rücklichter: beide Seiten (von hinten gesehen)
      float fHL1  = step(length(cp - vec2( 1.04, 0.17)), 0.15);
      float fHL2  = step(length(cp - vec2( 1.04, 0.40)), 0.15);
      float fHL3  = step(length(cp - vec2(-1.04, 0.17)), 0.15);
      float fHL4  = step(length(cp - vec2(-1.04, 0.40)), 0.15);
      float fHL   = max(max(fHL1, fHL2), max(fHL3, fHL4));

      vec3 cBody  = vec3(0.06, 0.18, 0.92);  // blau
      vec3 cWhl   = vec3(0.02, 0.03, 0.06);
      vec3 cWind  = vec3(0.10, 0.40, 0.85) * 0.55;
      vec3 cRL    = mix(vec3(0.28, 0.01, 0.01), vec3(1.0, 0.03, 0.03), u_car_brake);

      vec3 cFinal = vec3(0.0);
      cFinal      = mix(cFinal, cWhl,  fWhl);
      cFinal      = mix(cFinal, cBody, fCar);
      cFinal      = mix(cFinal, cWind, fWind);
      cFinal      = mix(cFinal, cRL,   fHL);
      color       = mix(color, cFinal, max(fCar, fWhl));

      // Rücklicht-Glow (immer leicht rot, beim Bremsen intensiv)
      float glowBase  = 0.10 + u_car_brake * 0.50;
      vec2  glPR = vec2(carSX + carScale * 1.12, carSY + carScale * 0.26);
      vec2  glPL = vec2(carSX - carScale * 1.12, carSY + carScale * 0.26);
      float glowR = smoothstep(0.08, 0.0, length((uv - glPR) * vec2(1.0, 1.3)));
      float glowL = smoothstep(0.08, 0.0, length((uv - glPL) * vec2(1.0, 1.3)));
      color      += vec3(1.0, 0.03, 0.03) * (glowR + glowL) * glowBase;

      // Glow bei Höchstgeschwindigkeit (erst ab 95%)
      color += u_line_color * smoothstep(3.8, 4.0, u_car_boost) * 0.22;
    }

    // ── GEGENVERKEHR ─────────────────────────────────────────────────────────
    if (u_car_active > 0.5) {
      rct_traffic(uv, u_traffic_x.x, u_traffic_z.x, horiz, ar, camX, color);
      rct_traffic(uv, u_traffic_x.y, u_traffic_z.y, horiz, ar, camX, color);
      rct_traffic(uv, u_traffic_x.z, u_traffic_z.z, horiz, ar, camX, color);
      rct_traffic(uv, u_traffic_x.w, u_traffic_z.w, horiz, ar, camX, color);
    }

    // ── TACHO ────────────────────────────────────────────────────────────────
    if (u_car_active > 0.5) {
      float spd = floor(clamp(u_car_boost / 4.0, 0.0, 1.0) * 199.0);
      float dH  = floor(spd / 100.0);
      float dT  = floor(mod(spd, 100.0) / 10.0);
      float dO  = mod(spd, 10.0);

      float dpx  = 0.007;
      float dpy  = dpx * ar;
      float dWid = 4.0 * dpx;
      vec2  tb   = vec2(0.82, 0.058);  // rechts unten

      float tach = 0.0;
      // Y-Flip: lp.y=0 = Boden der Zelle, Bitmap row0=top
      vec2 lpH = (uv - tb)                       / vec2(dpx, dpy);
      if (lpH.x >= 0.0 && lpH.x < 3.0 && lpH.y >= 0.0 && lpH.y < 5.0)
          tach = max(tach, rct_tachoBit(dH, (4.0 - floor(lpH.y)) * 3.0 + floor(lpH.x)));
      vec2 lpT = (uv - (tb + vec2(dWid, 0.0)))   / vec2(dpx, dpy);
      if (lpT.x >= 0.0 && lpT.x < 3.0 && lpT.y >= 0.0 && lpT.y < 5.0)
          tach = max(tach, rct_tachoBit(dT, (4.0 - floor(lpT.y)) * 3.0 + floor(lpT.x)));
      vec2 lpO = (uv - (tb + vec2(2.0*dWid, 0.0)))/ vec2(dpx, dpy);
      if (lpO.x >= 0.0 && lpO.x < 3.0 && lpO.y >= 0.0 && lpO.y < 5.0)
          tach = max(tach, rct_tachoBit(dO, (4.0 - floor(lpO.y)) * 3.0 + floor(lpO.x)));

      vec3  tCol = u_line_color * 2.2 + vec3(0.08, 0.0, 0.12);
      color = mix(color, tCol, tach);
      // Hintergrund-Halo um die Digits
      float halo = step(tb.x - dpx*1.5, uv.x) * step(uv.x, tb.x + 3.0*dWid + dpx*1.5)
                 * step(tb.y - dpy,      uv.y) * step(uv.y, tb.y + 5.5*dpy);
      color += u_line_color * halo * 0.07;

      // Speed-Bar unter den Digits
      float barW = 3.0 * dWid - dpx;
      float barH = dpy * 0.65;
      vec2  blp  = uv - (tb - vec2(0.0, dpy * 1.8));
      if (blp.x >= 0.0 && blp.x <= barW && blp.y >= 0.0 && blp.y <= barH) {
          float fill    = abs(clamp(u_car_boost, -0.3, 4.0)) / 4.0;
          float onBar   = step(blp.x / barW, fill);
          vec3  barCol  = u_car_boost >= 0.0 ? u_line_color * 2.0 : vec3(0.9, 0.08, 0.08);
          color = mix(color, barCol, onBar * 0.9);
          // Bar-Rand (immer sichtbar)
          float barEdge = step(barW - dpx * 0.5, blp.x) + step(blp.y, dpy * 0.08);
          color += u_line_color * barEdge * 0.15;
      }
    }

    // Crash-Flash
    color = mix(color, vec3(1.0, 0.04, 0.04), u_car_crash * 0.60);

    // CRT Scanlines
    color *= 0.90 + 0.10 * step(1.5, mod(gl_FragCoord.y, 3.0));

    // Vignette
    vec2 vUV  = (uv - 0.5) * 2.0;
    color    *= 1.0 - dot(vUV * vec2(0.65, 0.45), vUV * vec2(0.65, 0.45)) * 0.22;

    color = clamp(color, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 12: Lotus — Polar-Vortex/Kaleidoskop, lizenzfreier Code-Golf-Shader
  // Original: Shadertoy Polar Domain Distortion (6-Zeilen Image-Pass, lizenzfrei)
  // RCT-Adaption: WebGL1-tauglich (tanh-Polyfill, scalar atan), Theme-Tint via u_line_color
  if (u_line_mode > 11.5 && u_line_mode < 12.5) {
    vec2 res = resolution.xy;
    // Mode-7-Pattern (Baccara-Rose): u.x mit Aspect-Ratio stauchen damit u quadratisch
    // wird (Landscape: u.x-Range = u.y-Range). Damit operiert die mat2-Twist-Math auf
    // einem visuell symmetrischen u-Frame, der Vortex ist auf jedem Aspect echt rund.
    vec2 u   = (gl_FragCoord.xy + gl_FragCoord.xy - res) / res.y;
    u.x     /= max(res.x / res.y, 1.0);
    u *= 1.7;  // Zoom-in (~10% größer als 1.87)
    float c  = length(u + u);
    // Polar-Twist: Radius + Winkel via Magic-Matrix verschraubt (Spirale)
    vec2 polar = vec2(c, atan(u.y, u.x));
    u = polar * mat2(9.0, 0.0, 7.0, 3.0);
    float t = u_time * u_line_speed * 0.18;
    // Vortex: tan-Singularitäten geben scharfe Blütenblatt-Streifen,
    // sin(c+phase) mischt 3 phasenversetzte RGB-Werte zum sanften Verlauf
    vec4 O = rct_tanh4(
      sin(c + vec4(1.0, 2.0, 0.0, 0.0)) /
      length(tan(u - t) / (c * c * c) - c * c)
    );
    // Theme-Tint: u_line_color als multiplikativer Akzent über die Blüte
    vec3 lotus = O.rgb * (vec3(0.55) + u_line_color * 0.55);
    color = lotus;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    return;
  }

  // Modus 13: Plasma — iterative Domain-Warping (40 Loops, GLSL-Folklore-Pattern)
  // Eigene Implementierung des klassischen iquilezles-Pattern: pro Iteration wird
  // p durch sin-Modulation der jeweils anderen Achse verschoben. Resultat ist ein
  // chaotisch-fließendes Vektorfeld (Lavalampen-Optik). 4 cos-Range-Oszillatoren
  // halten die Distortion permanent organisch. Theme-Tint via u_line_color.
  if (u_line_mode > 12.5 && u_line_mode < 13.5) {
    vec2 res = resolution.xy;
    vec2 p   = (gl_FragCoord.xy * 2.0 - res) / res.y;
    p.x     /= max(res.x / res.y, 1.0);  // Mode-7-Aspect-Pattern: u quadratisch
    float t = u_time * u_line_speed * 0.15;

    // Langsame globale Drift VOR der Loop (sonst akkumuliert sie 40× = Gitter-Look)
    float ct     = 0.50 + 0.30 * cos(t * 0.13);
    float fScale = 1.05 + 0.20 * cos(t * 0.21);
    p += 0.25 * vec2(cos(t * 0.31), sin(t * 0.27));  // sin/cos-Mix: keine Diagonal-Bias

    // Iteratives Domain-Warping (40 Loops). Asymmetrische Frequenz + Phase
    // brechen die Diagonal-Invariante: ohne den 1.13-Faktor und +1.7-Offset wären
    // Pixel mit p.x == p.y mathematisch invariant → sichtbarer 45°-Trennstrich.
    for (int i = 1; i < 40; i++) {
      float fi  = float(i);
      vec2 newp = p;
      newp.x   += 0.25 / fi * sin(fi * p.y        + t * ct       ) * fScale;
      newp.y   += 0.25 / fi * sin(fi * p.x * 1.13 + t * ct + 1.7 ) * fScale;
      p = newp;
    }

    // Color aus warped position: asymmetrische Achsenmischung im B-Channel
    // (sin(p.x+p.y) hätte Diagonal-Bias gehabt, daher 1.3/0.7-Mix + Phase)
    vec3 plasma = vec3(
      0.5 * sin(3.0 * p.x                        ) + 0.5,
      0.5 * sin(3.0 * p.y + 1.0                  ) + 0.5,
      0.5 * sin(p.x * 1.3 + p.y * 0.7 + 0.8      ) + 0.5
    );

    // Theme-Tint: sanft multiplikativ
    plasma *= vec3(0.5) + u_line_color * 0.5;

    // Sanfte Vignette für Tiefenwirkung
    vec2 vUV = (gl_FragCoord.xy / res - 0.5) * 2.0;
    plasma *= 1.0 - dot(vUV, vUV) * 0.25;

    color = plasma;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    return;
  }

  // Modus 14: Inversion — Möbius-Inversion + Mat2-Rotation (lizenzfrei, "golfers welcome")
  // 19-Loop Fragment-Shader. Schlüssel-Trick: 1.5*u/(.5-dot(u,u)) stülpt das Innere
  // nach außen (Möbius-Inversion). Pro Iteration: Mat2-Rotation + tanh-Modulation +
  // fraktale Color-Akkumulation. Reinhard-Tonemap am Ende. WebGL1 via rct_tanh2.
  if (u_line_mode > 13.5 && u_line_mode < 14.5) {
    vec2 res = resolution.xy;
    vec2 u = 0.2 * (gl_FragCoord.xy + gl_FragCoord.xy - res) / res.y;
    u.x /= max(res.x / res.y, 1.0);  // Mode-7-Aspect-Pattern

    vec4 z = vec4(1.0, 2.0, 3.0, 0.0);
    vec4 o = z;                        // Akkumulator startet bei z
    vec2 v = vec2(0.0);
    float t = u_time * u_line_speed * 0.5;
    float a = 0.5;

    for (int i = 1; i < 19; i++) {
      float fi = float(i);

      // Body: v + u updates
      a += 0.03;
      t += 1.0;
      v = cos(t - 7.0 * u * pow(a, fi)) - 5.0 * u;

      // Mat2-Rotation auf u (vec4 → mat2 Konstruktor)
      vec4 cosArg = cos(fi + 0.02 * t - z.wxzw * 11.0);
      mat2 rot = mat2(cosArg.x, cosArg.y, cosArg.z, cosArg.w);
      u = u * rot;

      // tanh-modulierte Verschiebung (clamp + rct_tanh2 gegen Mobile-NaN-Artefakte)
      float du = dot(u, u);
      vec2 tanhArg = clamp(40.0 * du * cos(100.0 * u.yx + t), -40.0, 40.0);
      vec2 tanhRes = rct_tanh2(tanhArg);
      float scalarT = cos(4.0 / exp(dot(o, o) / 100.0) + t) / 300.0;
      u += tanhRes / 200.0 + 0.2 * a * u + vec2(scalarT);

      // Möbius-Inversion mit Singularitäts-Safety (denom kann 0 werden)
      float denom = 0.5 - dot(u, u);
      vec2 mobius = 1.5 * u / (sign(denom) * max(abs(denom), 1e-3));
      vec2 inner  = (1.0 + fi * dot(v, v)) * sin(mobius - 9.0 * u.yx + t);
      float lenInv = 1.0 / max(length(inner), 1e-6);
      o += (1.0 + cos(z + t)) * lenInv;
    }

    // Reinhard-style Tonemap + Vignette
    o = 25.6 / (min(o, vec4(13.0)) + 164.0 / max(o, vec4(1e-3))) - dot(u, u) / 250.0;

    // Theme-Tint
    vec3 inv = clamp(o.rgb, 0.0, 1.0);
    inv *= vec3(0.5) + u_line_color * 0.5;

    color = inv;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    return;
  }

  // Modus 16: Fire — Original-Pattern adaptiert (cinematischer Bodenflammen-Look)
  // Klassische Math: ypartClipped × Noise als flames, pow(1 - flames^3, 8) für
  // scharfe Spitzen, ypartClippedFalloff für vertikalen Fade. Smoke prominent
  // in oberer Hälfte. Sparks selektiv mit rotierender Cell-Position. 2D-fbm.
  if (u_line_mode > 15.5 && u_line_mode < 16.5) {
    vec2 res = resolution.xy;
    vec2 fc  = gl_FragCoord.xy;
    float t  = u_time * u_line_speed;

    // Footer-Cutoff: untersten 25px schwarz (Feuer-Math beginnt 25px ueber Display-Boden)
    float footerH = 25.0;
    if (fc.y < footerH) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }
    fc.y -= footerH;
    res.y -= footerH;

    float xpart = fc.x / res.x;
    float ypart = fc.y / res.y;

    // Aspect-aware Clip: 30% der kürzeren Dim (klassisch wie Original)
    float clip = min(res.x, res.y) * 0.3;
    float ypartClip = fc.y / clip;
    float ypartClippedFalloff = clamp(2.0 - ypartClip, 0.0, 1.0);
    float ypartClipped  = min(ypartClip, 1.0);
    float ypartClippedn = 1.0 - ypartClipped;

    // Fuel-Glocke linear (sanfter Übergang nach außen, keine smoothstep)
    float xfuel = 1.0 - abs(2.0 * xpart - 1.0);

    // Coordinates für Noise (kleine Magic-Offsets für num. Stabilität)
    vec2 pos = 0.012 * fc + vec2(12.23, 64.34);

    // Flow: seitlicher Drift + vertikales Aufsteigen unten in der Mitte
    vec2 flow = vec2(4.1 * (0.5 - xpart) * pow(ypartClippedn, 4.0),
                     -2.0 * xfuel * pow(ypartClippedn, 64.0));
    vec2 timing = t * vec2(0.0, -1.7) + flow;

    // Domain-Distortion: 2 Layer fbm-Noise als Verschiebungs-Vektor
    vec2 dPos  = pos * 2.4 + t * vec2(0.01, -0.7);
    vec2 dPosB = dPos + vec2(39.84, 4.23);
    float dA0 = rct_vnoise(dPos);
    float dA1 = rct_vnoise(dPos * 2.0);
    float dispA = mix(dA0, dA1, 0.4);
    float dB0 = rct_vnoise(dPosB);
    float dB1 = rct_vnoise(dPosB * 2.0);
    float dispB = mix(dB0, dB1, 0.4);

    // Fire-Noise: 3-octave fbm
    vec2 nCoord = pos * vec2(2.0, 1.0) + timing + 0.4 * vec2(dispA, dispB);
    float n0 = rct_vnoise(nCoord);
    float n1 = rct_vnoise(nCoord * 2.0);
    float n2 = rct_vnoise(nCoord * 4.0);
    float noise = mix(mix(n0, n1, 0.4), n2, 0.16);

    // Original-Flame-Math: scharfe Spitzen via pow(1 - flames^3, 8)
    float flames = pow(ypartClipped, 0.3 * xfuel) * pow(noise, 0.3 * xfuel);
    float f      = ypartClippedFalloff * pow(1.0 - flames * flames * flames, 8.0);
    float fff    = f * f * f;
    vec3 fire    = 1.5 * vec3(f, fff, fff * fff);

    // Smoke: prominent in oberer Hälfte (ypart^2 als Maske)
    float smokeN = rct_vnoise(0.4 * pos + timing);
    vec3 smoke = vec3(0.35 * pow(xfuel, 1.5) * pow(ypart, 2.0)
                      * (smokeN + 0.4 * (1.0 - noise)));

    // Sparks: hexagonales Grid, ~40% Cells aktiv, rotierende Cell-Position
    float gridSize = min(res.x, res.y) * 0.05;
    vec2  sparkCoord = fc - vec2(0.0, 280.0 * t);
    sparkCoord -= 25.0 * vec2(dispA, dispB);
    if (mod(sparkCoord.y / gridSize, 2.0) < 1.0) sparkCoord.x += 0.5 * gridSize;
    vec2  gridIdx = floor(sparkCoord / gridSize);
    float sRand   = rct_hash(gridIdx);

    vec3 sparks = vec3(0.0);
    if (sRand > 0.6 && xfuel > 0.1) {
      float sRadians = 999.0 * sRand + 2.0 * t;
      vec2  sCirc    = vec2(sin(sRadians), cos(sRadians));
      vec2  sOffset  = (0.5 - 0.08) * gridSize * sCirc;
      vec2  sMod     = mod(sparkCoord + sOffset, gridSize) - 0.5 * vec2(gridSize);
      float sSize    = xfuel * xfuel * sRand * 0.08;
      float sLen     = length(sMod);
      float sGray    = max(0.0, 1.0 - sLen / max(sSize * gridSize, 0.5));
      float sLife    = clamp(1.0 - (gridIdx.y + 280.0 * t / gridSize)
                             / (24.0 - 20.0 * sRand), 0.0, 1.0);
      sparks = sLife * sGray * u_line_color * 1.5;
    }

    color = clamp(max(fire, sparks) + smoke, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 17: Wave — prozeduraler Ozean (light variant, ohne Supersampling)
  if (u_line_mode > 16.5 && u_line_mode < 17.5) {
    vec2 res = resolution.xy;
    vec2 fc  = gl_FragCoord.xy;
    float t  = u_time * u_line_speed;
    float spec = 0.45;
    vec3 col = rct_render_wave(fc + vec2(0.5, 0.5), res, t, spec);
    col = mix(col, col * (vec3(0.5) + u_line_color * 0.5), 0.25);
    color = clamp(col, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 18: Starry Planes — fliegende Sternen-Ebenen auf gekruemmtem Kamerapfad
  // Adapted from CC0 "Starry planes" by mrange. 16-Step Plane-March mit early-exit,
  // star5-SDF + alphaBlend pro Plane, ACES-Tonemap + sqrt-Gamma am Ende.
  if (u_line_mode > 17.5 && u_line_mode < 18.5) {
    vec2 res = resolution.xy;
    vec2 fc  = gl_FragCoord.xy;
    float t  = u_time * u_line_speed;

    vec2 q  = fc / res;
    vec2 p  = -1.0 + 2.0 * q;
    p.x *= res.x / res.y;

    float tm   = rct_starry_planeDist * t;
    vec3 ro    = rct_starry_offset(tm);
    vec3 dro   = rct_starry_doffset(tm);
    vec3 ddro  = rct_starry_ddoffset(tm);

    vec3 ww = normalize(dro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0) + ddro, ww));
    vec3 vv = cross(ww, uu);

    vec3 col = rct_starry_render(ww, uu, vv, ro, p, res);
    col = rct_starry_aces(col);
    col = sqrt(col);

    // Theme-Tint sanft via u_line_color (Default: neutral)
    col = mix(col, col * (vec3(0.5) + u_line_color * 0.5), 0.18);

    color = clamp(col, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 19: Aquarell-Wolken — sanftes FBM-Noise mit Salbei-Palette,
  // sehr langsame Drift, Default-Maske, max 0.4 Opacity-Blend mit Cream-BG.
  // WebGL-Krone der Soft Edition (für soft-sage).
  if (u_line_mode > 18.5 && u_line_mode < 19.5) {
    vec2 res = resolution.xy;
    vec2 fc  = gl_FragCoord.xy;
    float t  = u_time * u_line_speed;

    // UV mit Aspect-Korrektur
    vec2 uv = fc / res;
    uv.x *= res.x / res.y;

    // Drei FBM-Layer mit Pan + verschiedenen Scales — Aquarell-Texture
    float n1 = rct_fbm(uv * 1.4 + vec2(t * 0.80, t * 0.50));
    float n2 = rct_fbm(uv * 2.8 + vec2(-t * 0.40, t * 0.60) + 12.3);
    float n3 = rct_fbm(uv * 5.5 - vec2(t * 0.20, t * 0.30) + 7.7);
    float n  = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;

    // Sage-Palette (3 Stops aus Spec — Salbei + Cream + Off-White, niedrige Sättigung)
    vec3 white = vec3(0.980, 0.980, 0.965);   // #fafaf6 Off-White
    vec3 cream = vec3(0.961, 0.969, 0.941);   // #f5f7f0 Cream (= soft-sage BG-Tint)
    vec3 sage  = vec3(0.420, 0.545, 0.370);   // kräftigeres Salbei (~#6b8b5e statt #7a9070)

    // 3-Stop-Mix entlang FBM-Wert — Sage-Anteil verstärkt damit Wolken sichtbar sind
    vec3 col = mix(white, cream, smoothstep(0.20, 0.50, n));
    col = mix(col, sage, smoothstep(0.45, 0.80, n));

    // Theme-Tint via u_line_color (subtle)
    col = mix(col, col * (vec3(0.5) + u_line_color * 0.5), 0.18);

    // sqrt-Gamma für sanfte Mid-Tones (kein ACES — zu kontrastreich für Aquarell-Look)
    col = sqrt(col);

    // Default-Maske: zentrum sichtbar, am Rand ausfaden — sanft, nicht hart
    vec2 maskUV = (fc - 0.5 * res) / min(res.y, res.x);
    float mask = 1.0 - smoothstep(0.6, 1.3, length(maskUV));

    // Max-Opacity-Blend mit Cream-BG — auf 0.85 hochgezogen (war 0.4 = zu unsichtbar)
    col = mix(cream, col, mask * 0.85);

    color = clamp(col, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Modus 20: Datenmeer (Ralph 10.11.2026, a-web-service.de, nach Astras Floß-Entwurf) — nächtliches Meer per Raymarching-Heightfield:
  // Kamera hoch und geneigt (Horizont 72 %), auf den Kämmen feine Cyan-Punkte (Größe nach Wellenhöhe, Zufallsversatz/-lücken),
  // in den Tälern zerfranste Mond-Reflexe #9ad2df (selten Magenta #734074), Himmel Petrol mit Wolken (Türkis/Lila, am Mond heller).
  // Mond = Bild per CSS ([data-theme="datenmeer"] body::after), nicht im Shader. fwidth gibt es in WebGL1 nicht → Pixelgröße analytisch.
  if (u_line_mode > 19.5 && u_line_mode < 20.5) {
    // Canvas ist 128vh hoch und scrollt die Himmelshöhe (28vh) mit dem Inhalt mit (Ralph 11.11.: Floß bleibt auf dem Wasser) – rechnen in Bildschirm-Koordinaten
    float dmX = 0.28;
    vec2 res = vec2(resolution.x, resolution.y / (1.0 + dmX));
    vec2 uv  = vec2(gl_FragCoord.x / resolution.x, gl_FragCoord.y / res.y - dmX);
    float t  = u_time * u_line_speed;
    float horizon = 0.72;
    vec3 skyTop = vec3(0.0, 0.137, 0.204), skyLow = vec3(0.0, 0.161, 0.224);
    vec3 seaFar = vec3(0.0, 0.17, 0.245), seaNear = vec3(0.0, 0.2, 0.29);
    vec3 cyan = vec3(0.063, 0.68, 0.80);
    float aspect = res.x / res.y; float sy = uv.y - horizon;
    float pitch = atan((horizon - 0.5) / 1.1);
    vec3 rd0 = normalize(vec3((uv.x - 0.5) * aspect, uv.y - 0.5, 1.1));
    vec3 rd = vec3(rd0.x, rd0.y * cos(pitch) - rd0.z * sin(pitch), rd0.y * sin(pitch) + rd0.z * cos(pitch));
    vec3 ro = vec3(0.0, 2.6, 0.0);
    vec3 haze = skyLow + cyan * 0.07;

    // Mond-Textur VOR der Himmel/Meer-Verzweigung lesen: in Verzweigungen verschätzt sich die GPU am Rand mit der Mipmap (feine Linie am Horizont)
    vec2 mcUv = u_moon.w > 0.0 ? vec2(u_moon.x / (resolution.x * 1.02), 1.0 - u_moon.y / u_moon.w) : vec2(0.89, 0.856);
    vec2 mp = (vec2(uv.x * resolution.x * 1.02, (1.0 - uv.y) * u_moon.w) - u_moon.xy) / max(u_moon.z, 1.0);
    vec4 moonT = texture2D(u_tex0, clamp(vec2(0.5 + mp.x, 0.5 - mp.y), 0.0, 1.0));
    float moonA = u_tex0_ready * moonT.a * (1.0 - smoothstep(0.44, 0.5, max(abs(mp.x), abs(mp.y))));   // außerhalb des Mondbilds 0, zum Rand weich aus

    if (rd.y > -0.002) {
      vec3 c = mix(skyLow, skyTop, smoothstep(0.0, 1.0 - horizon, sy)); c += cyan * 0.06 * exp(-sy * 28.0);
      // Mond als Textur (Ralph 12.11.): erst der Mond, danach ziehen die Wolken DARÜBER – Lage in CSS-px wie der alte CSS-Mond (u_moon)
      c = mix(c, moonT.rgb, moonA);
      vec2 q = vec2(uv.x * aspect * 2.4 + t * 0.012, uv.y * 11.0); float n = rct_fbm(q);
      float band = smoothstep(horizon + 0.03, horizon + 0.09, uv.y) * (1.0 - smoothstep(0.95, 1.0, uv.y));
      float moonLit = exp(-length((uv - mcUv) * vec2(aspect, 1.0)) * 2.6);
      float cl = smoothstep(0.5 - 0.08 * moonLit, 0.66, n) * band; float edge = smoothstep(0.6, 0.76, n);
      vec3 lilaC = mix(vec3(0.369, 0.333, 0.569), vec3(0.467, 0.392, 0.651), edge), tuerC = mix(vec3(0.157, 0.361, 0.486), vec3(0.25, 0.56, 0.66), edge);
      vec3 cc = mix(tuerC, lilaC, smoothstep(0.42, 0.62, rct_vnoise(q * vec2(0.35, 0.5) + 5.0)));
      c = mix(c, cc * (0.8 + 1.0 * moonLit), cl * 0.92 * (1.0 - 0.5 * moonA));   // Mond schimmert durch die Wolken
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      return;
    }

    float tt = 0.5, lastT = 0.5; bool hit = false;
    for (int i = 0; i < 90; i++) {
      vec3 q = ro + rd * tt;
      if (q.y - rct_dm_H(q.xz, t) > 0.0) { lastT = tt; tt += 0.04 + tt * 0.065; if (tt > 260.0) break; } else { hit = true; break; }
    }
    if (!hit) { gl_FragColor = vec4(haze, 1.0); return; }
    float a0 = lastT, b0 = tt;
    for (int k = 0; k < 6; k++) { float m = 0.5 * (a0 + b0); vec3 q = ro + rd * m; if (q.y - rct_dm_H(q.xz, t) > 0.0) a0 = m; else b0 = m; }
    tt = b0;
    vec3 p = ro + rd * tt; float z = max(p.z, 0.3); float fog = exp(-z * 0.014);
    float e = 0.04;
    vec3 n = normalize(vec3(rct_dm_H(p.xz - vec2(e, 0.0), t) - rct_dm_H(p.xz + vec2(e, 0.0), t), 2.0 * e, rct_dm_H(p.xz - vec2(0.0, e), t) - rct_dm_H(p.xz + vec2(0.0, e), t)));
    vec3 L = normalize(vec3(0.55, 0.42, 1.0));
    float dif = max(dot(n, L), 0.0); float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float spec = pow(max(dot(reflect(rd, n), L), 0.0), 60.0);
    float hgt = rct_dm_wave(p.xz, t);
    vec3 c = mix(seaFar, seaNear, fog) * (0.45 + 0.75 * dif);
    c += cyan * (0.10 * rim + 0.5 * spec) * (0.4 + 0.6 * fog);
    // Mond-Reflexe in den Tälern: hell #9ad2df, selten Magenta #734074, zerfranst, gesammelt unter dem Mond
    float valley = 1.0 - smoothstep(0.38, 0.55, hgt);
    float nn = rct_vnoise(vec2(p.x * 2.2, p.z * 11.0 + t * 0.6)) * 0.65 + rct_vnoise(vec2(p.x * 4.5, p.z * 20.0 - t * 0.9)) * 0.35;
    vec3 hell = vec3(0.604, 0.824, 0.875), magenta = vec3(0.451, 0.251, 0.455);
    float fray = rct_vnoise(vec2(p.x * 9.0, p.z * 28.0) + hgt * 5.0 + vec2(0.0, t * 0.4));
    float path = 0.45 + 1.3 * exp(-pow((uv.x - 0.88) * 3.2, 2.0));
    vec3 glint = mix(hell, magenta, smoothstep(0.62, 0.78, rct_vnoise(vec2(p.x * 0.07 + 3.0, p.z * 0.3))));
    c += glint * smoothstep(0.6, 0.85, nn) * smoothstep(0.3, 0.6, fray) * valley * path * (1.4 * fog + 0.25);
    // Punkte auf den Kämmen: Gitter wächst nach vorn, Zufallsversatz/-größe/-lücken; Pixelgröße analytisch statt fwidth
    vec2 g = vec2(p.x / pow(z, 0.55) * 62.0, pow(z, 0.45) * 30.0);
    vec2 id = floor(g);
    float pxW = tt / (1.1 * res.y);
    vec2 fw = vec2(62.0 / pow(z, 0.55) * pxW, 13.5 * pow(z, -0.55) * pxW / max(-rd.y, 0.02));
    // Punkt rund in Bildschirm-Pixeln (Ralph 10.11.: Wellen sollen die Punkte nicht verzerren): Zellmitte auf die Welle setzen und projizieren
    vec2 gc = id + 0.5 + (vec2(rct_hash(id), rct_hash(id + 7.3)) - 0.5) * 0.55;
    float zc = pow(gc.y / 30.0, 1.0 / 0.45); float xc = gc.x / 62.0 * pow(zc, 0.55);
    vec3 v = vec3(xc, rct_dm_H(vec2(xc, zc), t), zc) - ro;
    vec3 dc = vec3(v.x, v.y * cos(pitch) + v.z * sin(pitch), -v.y * sin(pitch) + v.z * cos(pitch));
    vec2 scr = vec2(0.5 + dc.x / dc.z * 1.1 / aspect, 0.5 + dc.y / dc.z * 1.1);
    vec2 pxc = (uv - scr) * res * vec2(1.0, u_px_stretch);
    float keep = step(0.27, rct_hash(id + 3.1)); float vary = 0.65 + 0.7 * rct_hash(id + 11.7);
    float rise = smoothstep(0.38, 1.0, hgt); float rad = mix(0.12, 0.72, rise * rise) * (0.5 + 0.5 * fog);
    float dotm = keep * (1.0 - smoothstep(rad * vary - 0.35, rad * vary + 0.35, length(pxc)));
    float lod = 1.0 - smoothstep(0.3, 0.55, max(fw.x, fw.y));
    c += cyan * dotm * smoothstep(0.36, 0.5, hgt) * (0.35 + 0.9 * rise) * lod * (0.35 + 0.65 * fog);
    c += cyan * rise * 0.06 * (1.0 - lod) * fog;
    c = mix(haze, c, smoothstep(0.0, 0.25, fog + 0.02));
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    return;
  }

  // Modus 21 „Floß im Datenmeer“ (aus Shader-Labor Exp. 32, Ralph 12.11.2026) – Datenmeer aus Exp. 31, darüber Floß + Sofa (u_tex1) und Missis Kopf (u_tex2, Blick per u_x1.xy), Spiegelbild im Wasser
  // u_x0 = Floß-Kasten (x, y, w, h in Mond-Einheiten wie u_moon), u_x1 = (Spalte, Zeile, Schaukel-Winkel, Schaukel-Hub)
  if (u_line_mode > 20.5 && u_line_mode < 21.5) {
    // Canvas ist 128vh hoch und scrollt die Himmelshöhe (28vh) mit dem Inhalt mit (Ralph 11.11.: Floß bleibt auf dem Wasser) – rechnen in Bildschirm-Koordinaten
    float dmX = 0.28;
    vec2 res = vec2(resolution.x, resolution.y / (1.0 + dmX));
    vec2 uv  = vec2(gl_FragCoord.x / resolution.x, gl_FragCoord.y / res.y - dmX);
    float t  = u_time * u_line_speed;
    float horizon = u_p0 + u_x2.y, wh = u_p1, dens = max(u_p3, 0.05);   // p0 Horizont (+ Scroll-Neigung u_x2.y), p1 Wellenhöhe, p3 Punktdichte
    vec3 skyTop = u_bg_color, skyLow = u_bg_color + vec3(0.0, 0.024, 0.02);   // Grundfarbe = Petrol des Himmels, Abstufungen wie im Original
    vec3 seaFar = u_bg_color + vec3(0.0, 0.033, 0.041), seaNear = u_bg_color + vec3(0.0, 0.063, 0.086);
    vec3 cyan = u_line_color;   // Effektfarbe = Lichtpunkte + Glanz
    float aspect = res.x / res.y; float sy = uv.y - horizon;
    float pitch = atan((horizon - 0.5) / 1.1);
    vec3 rd0 = normalize(vec3((uv.x - 0.5) * aspect, uv.y - 0.5, 1.1));
    vec3 rd = vec3(rd0.x, rd0.y * cos(pitch) - rd0.z * sin(pitch), rd0.y * sin(pitch) + rd0.z * cos(pitch));
    vec3 ro = vec3(u_x2.w, max(u_p2 + u_x2.x, 0.3), u_p11 + u_x2.z);   // p11 Kamera-Fahrt vor/zurück (+ Scroll/Intro u_x2.z), u_x2.w Kamera seitlich (Stationen je Breite) – Ralph 13.11.
    float zo = min(ro.z, 0.0);   // Punkt-Gitter: weltfest beim Vorfahren, Ursprung wandert nur beim Zurückfahren mit   // p2 Kamerahöhe (+ Scroll-Versatz u_x2.x)
    vec3 haze = skyLow + cyan * 0.07;

    // Mond-Textur VOR der Himmel/Meer-Verzweigung lesen: in Verzweigungen verschätzt sich die GPU am Rand mit der Mipmap (feine Linie am Horizont)
    vec2 mPos = u_moon.xy - vec2(0.0, u_x2.y * u_moon.w);   // Mond hängt am Himmel (Ralph 13.11.): wandert bei Kamera-Neigung mit dem Horizont
    vec2 mcUv = u_moon.w > 0.0 ? vec2(mPos.x / (resolution.x * 1.02), 1.0 - mPos.y / u_moon.w) : vec2(0.89, 0.856 + u_x2.y);
    vec2 mp = (vec2(uv.x * resolution.x * 1.02, (1.0 - uv.y) * u_moon.w) - mPos) / max(u_moon.z, 1.0);
    vec4 moonT = texture2D(u_tex0, clamp(vec2(0.5 + mp.x, 0.5 - mp.y), 0.0, 1.0));
    float moonA = u_tex0_ready * moonT.a * (1.0 - smoothstep(0.44, 0.5, max(abs(mp.x), abs(mp.y))));   // außerhalb des Mondbilds 0, zum Rand weich aus

    vec3 cOut = vec3(0.0); bool water = rd.y <= -0.002;
    if (!water) {
      vec3 c = mix(skyLow, skyTop, smoothstep(0.0, 1.0 - horizon, sy)); c += cyan * 0.06 * exp(-sy * 28.0);
      // Mond als Textur (Ralph 12.11.): erst der Mond, danach ziehen die Wolken DARÜBER – Lage in CSS-px wie der alte CSS-Mond (u_moon)
      c = mix(c, moonT.rgb, moonA);
      vec2 q = vec2(uv.x * aspect * 2.4 + t * 0.012, (uv.y - u_x2.y) * 11.0); float n = rct_fbm(q);   // Wolken hängen am Himmel wie der Mond
      float band = smoothstep(horizon + 0.03, horizon + 0.09, uv.y) * (1.0 - smoothstep(0.95, 1.0, uv.y));
      float moonLit = exp(-length((uv - mcUv) * vec2(aspect, 1.0)) * 2.6);
      float cl = smoothstep(0.5 - 0.08 * moonLit - 0.12 * (u_p6 - 1.0), 0.66, n) * band * clamp(u_p6, 0.0, 1.0); float edge = smoothstep(0.6, 0.76, n);   // p6 Wolkenmenge
      vec3 lilaC = mix(u_c3, u_c3 + vec3(0.098, 0.059, 0.082), edge), tuerC = mix(u_c2, u_c2 + vec3(0.093, 0.199, 0.174), edge);   // c2 Wolke Türkis, c3 Wolke Lila
      vec3 cc = mix(tuerC, lilaC, smoothstep(0.42, 0.62, rct_vnoise(q * vec2(0.35, 0.5) + 5.0)));
      c = mix(c, cc * (0.8 + 1.0 * moonLit), cl * 0.92 * (1.0 - 0.5 * moonA));   // Mond schimmert durch die Wolken
      cOut = c;
    } else {

    float tt = 0.5, lastT = 0.5; bool hit = false;
    for (int i = 0; i < 90; i++) {
      vec3 q = ro + rd * tt;
      if (q.y - (rct_dm_wave(q.xz, t) - 0.5) * wh > 0.0) { lastT = tt; tt += 0.04 + tt * 0.065; if (tt > 260.0) break; } else { hit = true; break; }
    }
    if (!hit) { cOut = haze; } else {
    float a0 = lastT, b0 = tt;
    for (int k = 0; k < 6; k++) { float m = 0.5 * (a0 + b0); vec3 q = ro + rd * m; if (q.y - (rct_dm_wave(q.xz, t) - 0.5) * wh > 0.0) a0 = m; else b0 = m; }
    tt = b0;
    vec3 p = ro + rd * tt; float z = max(p.z - zo, 0.3); float fog = exp(-max(p.z - ro.z, 0.3) * u_p7);   // Dunst nach Abstand zur Kamera   // p7 Sichtweite (Dunst)
    float e = 0.04;
    vec3 n = normalize(vec3((rct_dm_wave(p.xz - vec2(e, 0.0), t) - 0.5) * wh - (rct_dm_wave(p.xz + vec2(e, 0.0), t) - 0.5) * wh, 2.0 * e, (rct_dm_wave(p.xz - vec2(0.0, e), t) - 0.5) * wh - (rct_dm_wave(p.xz + vec2(0.0, e), t) - 0.5) * wh));
    vec3 L = normalize(vec3(0.55, 0.42, 1.0));
    float dif = max(dot(n, L), 0.0); float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float spec = pow(max(dot(reflect(rd, n), L), 0.0), 60.0);
    float hgt = rct_dm_wave(p.xz, t);
    vec3 c = mix(seaFar, seaNear, fog) * (0.45 + 0.75 * dif);
    c += cyan * (0.10 * rim + 0.5 * spec) * (0.4 + 0.6 * fog);
    // Mond-Reflexe in den Tälern: hell #9ad2df, selten Magenta #734074, zerfranst, gesammelt unter dem Mond
    float valley = 1.0 - smoothstep(0.38, 0.55, hgt);
    float nn = rct_vnoise(vec2(p.x * 2.2, p.z * 11.0 + t * 0.6)) * 0.65 + rct_vnoise(vec2(p.x * 4.5, p.z * 20.0 - t * 0.9)) * 0.35;
    vec3 hell = u_c0, magenta = u_c1;   // c0 Reflex hell, c1 Reflex selten
    float fray = rct_vnoise(vec2(p.x * 9.0, p.z * 28.0) + hgt * 5.0 + vec2(0.0, t * 0.4));
    float path = 0.45 + 1.3 * exp(-pow((uv.x - 0.88) * 3.2, 2.0));
    vec3 glint = mix(hell, magenta, smoothstep(0.62, 0.78, rct_vnoise(vec2(p.x * 0.07 + 3.0, p.z * 0.3))));
    c += u_p5 * glint * smoothstep(0.6, 0.85, nn) * smoothstep(0.3, 0.6, fray) * valley * path * (1.4 * fog + 0.25);
    // Punkte auf den Kämmen: Gitter wächst nach vorn, Zufallsversatz/-größe/-lücken; Pixelgröße analytisch statt fwidth
    vec2 g = vec2(p.x / pow(z, 0.55) * 62.0 * dens, pow(z, 0.45) * 30.0 * dens);
    vec2 id = floor(g);
    float pxW = tt / (1.1 * res.y);
    vec2 fw = vec2(62.0 * dens / pow(z, 0.55) * pxW, 13.5 * dens * pow(z, -0.55) * pxW / max(-rd.y, 0.02));
    // Punkt rund in Bildschirm-Pixeln (Ralph 10.11.: Wellen sollen die Punkte nicht verzerren): Zellmitte auf die Welle setzen und projizieren
    vec2 gc = id + 0.5 + (vec2(rct_hash(id), rct_hash(id + 7.3)) - 0.5) * 0.55;
    float zc = pow(gc.y / (30.0 * dens), 1.0 / 0.45); float xc = gc.x / (62.0 * dens) * pow(zc, 0.55); zc += zo;   // zc in Weltkoordinaten
    // Hover-Leuchten (Ralph 12.11.): Maus (u_x3.xy) + Nachzügler (u_x3.zw) als Punkte auf dem Wasser, Leucht-Streifen dazwischen – p8 Stärke, p9 Radius, p10 Nachglühen, c4 Farbe
    float hov = 0.0;
    if (u_x3.x > -1.0 && u_p8 > 0.0) {
      vec3 h0 = normalize(vec3((u_x3.x - 0.5) * aspect, u_x3.y - 0.5, 1.1)), h1 = normalize(vec3((u_x3.z - 0.5) * aspect, u_x3.w - 0.5, 1.1));
      h0 = vec3(h0.x, h0.y * cos(pitch) - h0.z * sin(pitch), h0.y * sin(pitch) + h0.z * cos(pitch));
      h1 = vec3(h1.x, h1.y * cos(pitch) - h1.z * sin(pitch), h1.y * sin(pitch) + h1.z * cos(pitch));
      if (h0.y < -0.002 && h1.y < -0.002) {
        vec2 hm = (ro + h0 * (ro.y / -h0.y)).xz, ht = (ro + h1 * (ro.y / -h1.y)).xz, ab = hm - ht, cxz = vec2(xc, zc);
        float hs = clamp(dot(cxz - ht, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0), hd = length(cxz - (ht + ab * hs));
        float hR = 0.75 * max(u_p9, 0.05) * (1.0 + 0.08 * length(hm));   // in der Ferne etwas größer, damit es dort nicht verschwindet
        hov = u_p8 * exp(-hd * hd / (hR * hR)) * mix(clamp(u_p10, 0.0, 1.0), 1.0, hs);   // Nachglühen: Streifen-Ende beim Nachzügler
      }
    }
    vec3 v = vec3(xc, (rct_dm_wave(vec2(xc, zc), t) - 0.5) * wh, zc) - ro;
    vec3 dc = vec3(v.x, v.y * cos(pitch) + v.z * sin(pitch), -v.y * sin(pitch) + v.z * cos(pitch));
    vec2 scr = vec2(0.5 + dc.x / dc.z * 1.1 / aspect, 0.5 + dc.y / dc.z * 1.1);
    vec2 pxc = (uv - scr) * res * vec2(1.0, u_px_stretch);
    float keep = step(0.27, rct_hash(id + 3.1)); float vary = 0.65 + 0.7 * rct_hash(id + 11.7);
    float rise = smoothstep(0.38, 1.0, hgt); float rad = mix(0.12, 0.72, rise * rise) * (0.5 + 0.5 * fog) * u_p4;   // p4 Punktgröße
    rad *= 1.0 + 1.6 * min(hov, 1.5);   // beleuchtete Punkte werden deutlich größer
    float dotm = keep * (1.0 - smoothstep(rad * vary - 0.35, rad * vary + 0.35, length(pxc)));
    float lod = 1.0 - smoothstep(0.3, 0.55, max(fw.x, fw.y));
    c += cyan * dotm * smoothstep(0.36, 0.5, hgt) * (0.35 + 0.9 * rise) * lod * (0.35 + 0.65 * fog);
    c += cyan * rise * 0.06 * (1.0 - lod) * fog;
    c += u_c4 * hov * (dotm * 1.6 + keep * 0.35 * exp(-length(pxc) / (2.0 + 2.0 * rad)) + 0.10 * (0.3 + rise) * fog);   // Hover: Punkte (auch die im Tal) leuchten + Glüh-Hof + Hauch aufs Wasser
    c = mix(haze, c, smoothstep(0.0, 0.25, fog + 0.02));
    cOut = c;
    }
    }
    // ── Floß: Spiegelbild (k = 0, nur Wasser unter der Wasserlinie) und Floß selbst (k = 1) ──
    vec2 cssP = vec2(uv.x * resolution.x * 1.02, (1.0 - uv.y) * u_moon.w);
    float bt = u_time * u_line_speed;
    if (u_tex5_ready > 0.5 && u_g0.z > 0.0) {   // Geisterschiff (Ralph 16.11., 404-Seite): ganz hinten im Nebel, halb durchsichtig, Fenster/Laternen glühen grün, Spiegelbild – Lage/Bild aus rct-floss-geist.js
      // u_g0 = Drehpunkt (px, Wasserlinie Schiffsmitte), px je Sheet-px · u_g1 = Spalte, Zeile, Deckkraft, Glühen
      for (int k = 0; k < 2; k++) {   // k = 0 Spiegelbild, k = 1 Schiff
        vec2 Q = cssP; float gs = 1.0;
        if (k == 0) { float below = cssP.y - u_g0.y; gs = below > 0.0 ? 0.28 * (1.0 - smoothstep(0.0, 90.0 * u_g0.z, below)) : 0.0;
          Q = vec2(cssP.x + sin(cssP.y * 0.08 + bt * 2.1) * 2.5, 2.0 * u_g0.y - cssP.y); }
        else gs = cssP.y < u_g0.y + 6.0 * u_g0.z ? 1.0 : 0.0;   // Rumpf taucht ein Stück ein
        if (gs > 0.0) {
          vec2 gf = ((Q - u_g0.xy) / u_g0.z + vec2(271.0, 326.0)) / vec2(543.0, 362.0);   // Drehpunkt im Einzelbild: Rumpfmitte an der Wasserlinie
          float inB = step(-0.06, gf.x) * step(gf.x, 1.06) * step(-0.06, gf.y) * step(gf.y, 1.06);   // etwas größer als das Bild: Platz für den Lichthof
          if (inB > 0.0) {
            float inG = step(0.0, gf.x) * step(gf.x, 1.0) * step(0.0, gf.y) * step(gf.y, 1.0);
            vec2 gt = vec2(u_g1.x, u_g1.y);
            vec4 G = texture2D(u_tex5, vec2((gt.x + clamp(gf.x, 0.0, 1.0)) / 4.0, 1.0 - (gt.y + clamp(gf.y, 0.0, 1.0)) / 2.0)) * inG;
            float aura = 0.0;   // Ralph 16.11.: das ganze Schiff leuchtet grünlich – weicher Lichthof aus 8 Nachbar-Proben rund um die Silhouette
            for (int j = 0; j < 8; j++) { float wj = float(j) * 0.7854; vec2 o = gf + vec2(cos(wj), sin(wj) * 1.5) * 0.028;
              float inO = step(0.0, o.x) * step(o.x, 1.0) * step(0.0, o.y) * step(o.y, 1.0);
              aura += texture2D(u_tex5, vec2((gt.x + clamp(o.x, 0.0, 1.0)) / 4.0, 1.0 - (gt.y + clamp(o.y, 0.0, 1.0)) / 2.0)).a * inO; }
            aura = aura / 8.0 * (1.0 - G.a * 0.7);
            float glow = clamp((G.g - max(G.r, G.b * 0.8)) * 4.0, 0.0, 1.0);   // grün leuchtende Fenster/Laternen
            vec3 gc = mix(vec3(dot(G.rgb, vec3(0.3, 0.59, 0.11))), G.rgb, 0.4) * vec3(0.55, 0.92, 0.74) * 1.15;   // entsättigt + grünlicher Geisterschimmer
            gc = mix(cOut, gc, 0.84) + vec3(0.35, 1.0, 0.65) * glow * u_g1.w;   // Ralph 16.11.: weniger durchsichtig
            if (k == 0) gc = mix(gc * 0.6, cOut, 0.3);
            cOut = mix(cOut, gc, G.a * u_g1.z * gs);
            cOut += vec3(0.18, 0.75, 0.45) * (glow * G.a * 0.6 + aura * 0.35) * u_g1.w * u_g1.z * gs;   // Glühen + Lichthof
          }
        }
      }
    }
    if (u_tex5_ready > 0.5 && u_g0.z > 0.0) {   // Gischt am Bug des Geisterschiffs (Ralph 16.11.): Bug trifft die Wasserlinie 140 Sheet-px vor der Mitte, Schaum zieht am Rumpf nach hinten
      vec2 gp = (cssP - u_g0.xy) / u_g0.z, bw = gp - vec2(140.0, 0.0);
      float ex = bw.x / (bw.x < 0.0 ? 120.0 : 26.0), ey = bw.y / (bw.y < 0.0 ? 24.0 : 9.0);   // nach hinten lang, nach vorn kurz, nach oben spritzend
      float gm = 1.0 - smoothstep(0.55, 1.0, length(vec2(ex, ey)));
      if (gm > 0.0) {
        float n1 = rct_vnoise(gp * vec2(0.09, 0.2) + vec2(-bt * 2.6, bt * 0.8)), n2 = rct_vnoise(gp * 0.28 + vec2(bt * 4.2, -bt * 1.3));
        float foam = smoothstep(0.42, 0.78, n1 * 0.55 + n2 * 0.45) * gm;
        cOut = mix(cOut, vec3(0.8, 0.9, 0.92), foam * 0.6 * u_g1.z);
      }
    }
    if (u_tex3_ready > 0.5) {   // Delfine (Ralph 15.11.): bis zu 3 gleichzeitig (Schule), zwischen Meer und Floß – das Floß verdeckt sie von selbst
      if (u_d0.z > 0.0) cOut = rct_delfin(cOut, cssP, bt, u_d0, u_d1, u_d2);
      if (u_d3.z > 0.0) cOut = rct_delfin(cOut, cssP, bt, u_d3, u_d4, u_d5);
      if (u_d6.z > 0.0) cOut = rct_delfin(cOut, cssP, bt, u_d6, u_d7, u_d8);
    }
    if (u_tex4_ready > 0.5 && u_f1.z > 0.0) {   // Flaschenpost (Ralph 16.11.): treibt auf den echten Wellen, unter der Wasserlinie bläulich eingetaucht – Lage/Größe aus rct-floss-flasche.js
      vec2 flp = u_f0.xy; float flL = max(u_f0.z, 0.01), flH = flL * u_f1.w;   // u_f0 = Welt x, Welt z, Länge, Grund-Neigung · u_f1 = Helligkeit, Deckkraft, an (1), Bild-Seitenverhältnis h/b
      float flC = (rct_dm_wave(flp, t) - 0.5) * wh;
      float flA = (rct_dm_wave(flp - vec2(flL * 0.5, 0.0), t) - 0.5) * wh, flB = (rct_dm_wave(flp + vec2(flL * 0.5, 0.0), t) - 0.5) * wh;
      vec3 flv = vec3(flp.x, flC, flp.y) - ro;
      vec3 flq = vec3(flv.x, flv.y * cos(pitch) + flv.z * sin(pitch), -flv.y * sin(pitch) + flv.z * cos(pitch));
      if (flq.z > 0.1) {
        float flcw = resolution.x * 1.02, flmw = max(u_moon.w, 1.0);
        vec2 flS = vec2((0.5 + flq.x / flq.z * 1.1 / aspect) * flcw, (1.0 - (0.5 + flq.y / flq.z * 1.1)) * flmw);   // Wasserpunkt unter der Flaschenmitte (px)
        vec2 flk = vec2(1.1 / aspect * flcw, 1.1 * flmw) / flq.z;   // px je Welt-Einheit (x, y)
        float flW = -atan((flB - flA) / flL) * 0.8, flG = u_f0.w + flW;   // Wellenneigung → Kippen (träge)
        float flLift = flH * 0.02;   // Ralph 16.11.: Mitte etwa auf der Wasserlinie (0,12 zu hoch, −0,08 zu tief)
        for (int k = 0; k < 2; k++) {   // k = 0 unter Wasser (verzerrt, bläulich), k = 1 über Wasser
          vec2 flP = cssP;
          if (k == 0) flP += vec2(sin(cssP.y * 0.07 + bt * 1.9) * 2.0, sin(cssP.x * 0.05 + bt * 1.5) * 1.5);
          vec2 l = vec2((flP.x - flS.x) / flk.x, (flP.y - flS.y) / flk.y + flLift);   // Welt-Einheiten relativ zur Flaschenmitte (y nach unten)
          vec2 o = vec2(l.x * cos(flG) - l.y * sin(flG), l.x * sin(flG) + l.y * cos(flG));
          vec2 fu = vec2(o.x / flL + 0.5, o.y / flH + 0.5);
          float inF = step(0.0, fu.x) * step(fu.x, 1.0) * step(0.0, fu.y) * step(fu.y, 1.0);
          float wly = flLift - l.x * tan(flW);   // Wasserlinie an dieser Stelle (Welt, y nach unten)
          float unter = step(wly, l.y);
          if (float(k) != 1.0 - unter) continue;
          vec4 F = texture2D(u_tex4, vec2(clamp(fu.x, 0.0, 1.0), 1.0 - clamp(fu.y, 0.0, 1.0))) * inF;
          vec3 fc = F.rgb * u_f1.x;
          if (k == 0) fc = mix(cOut, F.rgb * vec3(0.32, 0.52, 0.64) * u_f1.x, 0.5);
          cOut = mix(cOut, fc, F.a * u_f1.y);
          if (k == 1) cOut += vec3(0.55, 0.75, 0.85) * 0.22 * F.a * u_f1.y * (1.0 - smoothstep(0.0, flH * 0.035, abs(l.y - wly)));   // heller Saum an der Wasserlinie
        }
      }
    }
    // Floß in der Welt verankert (Ralph 12.11.): u_x0 = Lage bei Standard-Kamera (Höhe 2.6, Horizont 0.72) → Wasserpunkt in der Welt → mit der aktuellen Kamera neu projiziert
    vec4 bx = u_x0; float wHub = 0.0, wAng = 0.0; bool onWave = false;   // onWave: Floß sitzt auf den echten Wellen (Hub/Kippen aus der Wellenhöhe statt Sinus-Takt)
    if (u_x0.z > 0.0) {
      float mw = max(u_moon.w, 1.0), cw = resolution.x * 1.02, rp0 = atan((0.72 - 0.5) / 1.1);
      vec2 fa = u_x0.xy + vec2(0.53, 0.88) * u_x0.zw; vec2 fu = vec2(fa.x / cw, 1.0 - fa.y / mw);
      vec3 fr = normalize(vec3((fu.x - 0.5) * aspect, fu.y - 0.5, 1.1));
      fr = vec3(fr.x, fr.y * cos(rp0) - fr.z * sin(rp0), fr.y * sin(rp0) + fr.z * cos(rp0));
      if (fr.y < -0.001) {
        vec3 fv0 = fr * (2.6 / -fr.y); float fz0 = -fv0.y * sin(rp0) + fv0.z * cos(rp0);
        vec3 fv1 = fv0 + vec3(0.0, 2.6, 0.0) - ro;
        vec3 fd = vec3(fv1.x, fv1.y * cos(pitch) + fv1.z * sin(pitch), -fv1.y * sin(pitch) + fv1.z * cos(pitch));
        if (fd.z > 0.05) {
          vec2 fs = vec2(0.5 + fd.x / fd.z * 1.1 / aspect, 0.5 + fd.y / fd.z * 1.1);
          vec2 fwh = u_x0.zw * (fz0 / fd.z);
          bx = vec4(vec2(fs.x * cw, (1.0 - fs.y) * mw) - vec2(0.53, 0.88) * fwh, fwh);
          // Wellen-Kopplung (Ralph 12.11.): Wellenhöhe unter der Floßmitte hebt/senkt, Höhenunterschied links/rechts kippt – je über 3 Stellen gemittelt (großes Floß glättet kleine Wellen)
          vec2 wp = vec2(fv0.x, fv0.z); float hw = fwh.x / cw * aspect * fd.z / 1.1 * 0.45;   // halbe Floßbreite in Welt-Einheiten
          float hc = 0.0, hl = 0.0, hr = 0.0;
          for (int j = -1; j <= 1; j++) { vec2 o = vec2(0.0, float(j) * hw * 0.35);
            hc += rct_dm_wave(wp + o, t); hl += rct_dm_wave(wp + o - vec2(hw, 0.0), t); hr += rct_dm_wave(wp + o + vec2(hw, 0.0), t); }
          hc = (hc / 3.0 - 0.5) * wh; hl = (hl / 3.0 - 0.5) * wh; hr = (hr / 3.0 - 0.5) * wh;
          wHub = -hc * 1.1 / fd.z * mw;   // Welt-Höhe → Bildschirm-px (nach oben = kleineres y)
          wAng = -atan((hr - hl) / (2.0 * hw)) * 0.7; onWave = true;   // rechts höher → im Bild rechts hoch (0,7: Floß liegt träge im Wasser)
        }
      }
    }
    float ang = onWave ? wAng : u_x1.z * sin(bt * 0.9), hub = onWave ? wHub : u_x1.w * sin(bt * 0.9 + 1.3) * bx.w;
    vec2 org = bx.xy + vec2(0.53, 0.88) * bx.zw;
    float wline = org.y + hub;
    for (int k = 0; k < 2; k++) {
      vec2 P = cssP; float s = 1.0;
      if (k == 0) {
        float below = cssP.y - wline;
        s = (water && below > 0.0 && bx.z > 0.0) ? 0.42 * (1.0 - smoothstep(0.0, 0.55 * bx.w, below)) : 0.0;
        P = vec2(cssP.x + sin(cssP.y * 0.09 + bt * 2.3) * (2.0 + below * 0.05), 2.0 * wline - cssP.y + sin(cssP.x * 0.05 + bt * 1.7) * 1.5);
      }
      if (s > 0.0) {
        vec2 d = P - org - vec2(0.0, hub);
        vec2 r = vec2(d.x * cos(ang) + d.y * sin(ang), -d.x * sin(ang) + d.y * cos(ang));
        vec2 rp = (r + org - bx.xy) / max(bx.zw, vec2(1.0));
        float inR = step(0.0, rp.x) * step(rp.x, 1.0) * step(0.0, rp.y) * step(rp.y, 1.0);
        vec4 R = texture2D(u_tex1, vec2(rp.x, 1.0 - rp.y)) * inR * u_tex1_ready;
        vec4 hb = vec4(0.7349, 0.10106, 0.12045, 0.12045 * bx.z / max(bx.w, 1.0));
        vec2 hp = (rp - hb.xy) / hb.zw;
        float inH = step(0.0, hp.x) * step(hp.x, 1.0) * step(0.0, hp.y) * step(hp.y, 1.0);
        vec2 suv = (u_x1.xy + clamp(hp, 0.0, 1.0)) / 3.0;
        vec4 M = texture2D(u_tex2, vec2(suv.x, 1.0 - suv.y)) * inH * u_tex2_ready;
        vec3 col = mix(R.rgb, M.rgb, M.a); float a = R.a + M.a * (1.0 - R.a);
        if (k == 0) col = mix(col * 0.55, cOut, 0.25);
        cOut = mix(cOut, col, a * s);
      }
    }
    gl_FragColor = vec4(clamp(cOut, 0.0, 1.0), 1.0);
    return;
  }
  // Modus 22 „Wald“ (aus Shader-Labor Exp. 37 „Viriditas-Wald“, Ralph 06.12.2026, BI Ginsterbusch) – Buchenwald/Eichen in 3 Tiefenreihen, Heightmap-Waldboden mit Weg, Lichtflecken/-strahlen, Schwebeteilchen
  // params: p0 Waldboden (Horizont), p1 Grünkraft, p2 Wind, p3 Stammdichte, p4 Tempo, p5 Dunst, p6 Lichtflecken, p7 Lichtstrahlen, p8 Licht klettert, p9 Schwebeteilchen, p10 Hügel, p11 Waldweg
  // cparams: c0 Himmel/Licht, c1 Dunst, c2 Laub, c3 Waldboden, c4 Rinde, c5 Sonne
  if (u_line_mode > 21.5 && u_line_mode < 22.5) {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    float asp = resolution.x * 1.02 / max(resolution.y * u_px_stretch, 1.0);
    float t = u_time * 0.001 * u_p4;
    float x = (uv.x - 0.5) * asp, y = uv.y;
    float hor = u_p0, g = clamp(u_p1, 0.0, 1.0), wind = u_p2, hill = u_p10;
    vec3 sunC = u_c5, hazeC = mix(u_c1, u_c0, 0.35);
    vec2 sunP = vec2(-0.35 * asp, 0.98);
    vec3 col = mix(u_c1, u_c0, smoothstep(hor - 0.1, 1.0, y));
    float sd = length(vec2(x, y) - sunP);
    col += sunC * (0.35 * exp(-sd * 3.0) + 0.25 * exp(-sd * 9.0)) * (0.6 + 0.4 * g);
    float fc = rct_fbm(vec2(x * 2.2 + t * 0.05 * wind, y * 2.5));   // ferne Kronen, weich im Dunst
    col = mix(col, mix(hazeC, u_c2 * 0.9, 0.45), smoothstep(0.45, 0.7, fc + (y - 0.5) * 1.1) * g * 0.75);
    vec3 rd = normalize(vec3(x, y - hor, 1.15));
    float gz = 1000.0;   // Bodentiefe an diesem Pixel – Stämme dahinter werden verdeckt
    if (rd.y < 0.0) {   // Gelände: Strahl in wachsenden Schritten abtasten, dann 4× halbieren
      float tt = 0.5, hit = 0.0;
      for (int i = 0; i < 32; i++) {
        vec3 P = rd * tt;
        if (P.y < (-1.0 + hill * 0.9 * (rct_vnoise((P.xz) * 0.11) + 0.5 * rct_vnoise((P.xz) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((P.xz).x - (1.3 * sin(((P.xz).y) * 0.16) + 0.6 * sin(((P.xz).y) * 0.07 + 0.5)))))) { hit = 1.0; break; }
        tt *= 1.15;
      }
      if (hit > 0.5) {
        float a = tt / 1.15, b = tt;
        for (int i = 0; i < 7; i++) { float m = 0.5 * (a + b); vec3 Pm = rd * m; if (Pm.y < (-1.0 + hill * 0.9 * (rct_vnoise((Pm.xz) * 0.11) + 0.5 * rct_vnoise((Pm.xz) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((Pm.xz).x - (1.3 * sin(((Pm.xz).y) * 0.16) + 0.6 * sin(((Pm.xz).y) * 0.07 + 0.5)))))) b = m; else a = m; }   // 7× halbieren statt 4× (Ralph 06.12.: Treppenkanten)
        vec3 Pa = rd * a, Pb = rd * b; float da = Pa.y - (-1.0 + hill * 0.9 * (rct_vnoise((Pa.xz) * 0.11) + 0.5 * rct_vnoise((Pa.xz) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((Pa.xz).x - (1.3 * sin(((Pa.xz).y) * 0.16) + 0.6 * sin(((Pa.xz).y) * 0.07 + 0.5))))), db = Pb.y - (-1.0 + hill * 0.9 * (rct_vnoise((Pb.xz) * 0.11) + 0.5 * rct_vnoise((Pb.xz) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((Pb.xz).x - (1.3 * sin(((Pb.xz).y) * 0.16) + 0.6 * sin(((Pb.xz).y) * 0.07 + 0.5)))));
        b = mix(a, b, clamp(da / max(da - db, 1e-5), 0.0, 1.0));   // letzter Schritt: linear interpolieren → Treffpunkt sub-pixel-genau
        vec3 P = rd * b; gz = P.z;
        float e = 0.06, h0 = (-1.0 + hill * 0.9 * (rct_vnoise((P.xz) * 0.11) + 0.5 * rct_vnoise((P.xz) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((P.xz).x - (1.3 * sin(((P.xz).y) * 0.16) + 0.6 * sin(((P.xz).y) * 0.07 + 0.5))))), hx = (-1.0 + hill * 0.9 * (rct_vnoise((P.xz + vec2(e, 0.0)) * 0.11) + 0.5 * rct_vnoise((P.xz + vec2(e, 0.0)) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((P.xz + vec2(e, 0.0)).x - (1.3 * sin(((P.xz + vec2(e, 0.0)).y) * 0.16) + 0.6 * sin(((P.xz + vec2(e, 0.0)).y) * 0.07 + 0.5))))), hz = (-1.0 + hill * 0.9 * (rct_vnoise((P.xz + vec2(0.0, e)) * 0.11) + 0.5 * rct_vnoise((P.xz + vec2(0.0, e)) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((P.xz + vec2(0.0, e)).x - (1.3 * sin(((P.xz + vec2(0.0, e)).y) * 0.16) + 0.6 * sin(((P.xz + vec2(0.0, e)).y) * 0.07 + 0.5)))));
        vec3 n = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
        float lam = clamp(dot(n, normalize(vec3(-0.5, 0.6, 0.6))), 0.0, 1.0);   // Gegenlicht von links hinten: Kuppen leuchten, Mulden liegen im Schatten
        vec2 gp = P.xz * 1.3;
        vec3 gr = u_c3 * (0.55 + 0.45 * rct_fbm(gp * 0.8)) * (0.85 + 0.3 * rct_vnoise(gp * 6.0));   // Laubstreu
        gr = mix(gr, u_c2 * 0.55, g * 0.35 * smoothstep(0.4, 0.7, rct_fbm(gp * 0.35 + 4.0)));   // Moos
        float wd = abs(P.x - (1.3 * sin((P.z) * 0.16) + 0.6 * sin((P.z) * 0.07 + 0.5))) + (rct_vnoise(gp * 3.0) - 0.5) * 0.35;   // Abstand zum Weg, Rand ausgefranst
        float pm = smoothstep(0.95, 0.55, wd) * u_p11;
        vec3 wegC = mix(u_c3 * 1.8, vec3(0.62, 0.55, 0.44), 0.35) * (0.85 + 0.3 * rct_vnoise(gp * 9.0));   // festgetretene Erde, etwas Sand
        wegC *= 1.0 - 0.25 * step(0.8, rct_vnoise(gp * 5.0 + 2.0));   // vereinzelt Laub auf dem Weg
        gr = mix(gr, wegC, pm);
        gr *= 0.5 + 0.8 * lam;
        float ao = 1.0;   // Kontaktschatten: dunkler Hof um jeden Stammfuß (Ralph 06.12.) – gleiche Stamm-Würfel wie unten bei den Reihen
        for (int k = 0; k < 3; k++) {
          float fk = float(k), sc = mix(2.6, 0.9, fk * 0.5), Zk = fk < 0.5 ? 30.0 : (fk < 1.5 ? 11.0 : 4.5);
          if (abs(P.z - Zk) > 2.5) continue;
          float sp = 0.55 / max(u_p3, 0.3), cq = P.x * 1.15 / Zk * sc + fk * 3.7, cell = floor(cq / sp);
          for (int j = -1; j <= 1; j++) {
            float id = cell + float(j);
            float h1 = rct_hash(vec2(id, fk * 7.1)), h2 = rct_hash(vec2(id * 1.3, fk + 2.2));
            if (h2 < 0.25) continue;
            float fx = ((id + 0.2 + 0.6 * h1) * sp - fk * 3.7) / sc * Zk / 1.15;
            if (abs(fx - (1.3 * sin((Zk) * 0.16) + 0.6 * sin((Zk) * 0.07 + 0.5))) < 1.25 * u_p11) continue;
            float oak = step(rct_hash(vec2(id * 4.3, fk + 11.0)), 0.4);
            float rw = (0.05 + 0.035 * h2) * 1.6 * (1.0 + 0.22 * oak) / sc * Zk / 1.15;   // Stammradius am Fuß in Welt-Einheiten
            float dd = max(length(vec2(P.x - fx, (P.z - Zk) * 1.0)) - rw, 0.0);
            ao *= 1.0 - 0.75 * exp(-dd / (rw * 1.8 + 0.2));
          }
        }
        gr *= ao;
        float fl = rct_fbm(gp * 1.7 + vec2(t * 0.25 * wind, t * 0.08));   // Sonnentupfer, zittern im Wind
        float fw = 0.065 + b * 0.004;   // Fleckenkante mit der Entfernung weicher (gegen Flimmern)
        gr += sunC * smoothstep(0.635 - fw, 0.635 + fw, fl) * smoothstep(0.3, 0.6, rct_fbm(gp * 0.4 + 9.0)) * 2.0 * u_p6 * g * (0.4 + 0.8 * lam);
        col = mix(gr, hazeC, clamp(1.0 - exp(-b * 0.05 * u_p5), 0.0, 0.88));
      } else {
        col = mix(col, hazeC, 0.75);
      }
    }
    for (int k = 0; k < 3; k++) {   // Stammreihen hinten → vorne
      float fk = float(k);
      float sc = mix(2.6, 0.9, fk * 0.5), Zk = fk < 0.5 ? 30.0 : (fk < 1.5 ? 11.0 : 4.5);
      float haze = clamp(mix(0.62, 0.0, fk * 0.5) * u_p5, 0.0, 0.9);
      float sp = 0.55 / max(u_p3, 0.3);
      float cx0 = x * sc + fk * 3.7, cell = floor(cx0 / sp);
      if (gz < Zk - 0.3) continue;   // Hügel davor verdeckt diese Reihe
      for (int j = -1; j <= 1; j++) {
        float id = cell + float(j);
        float h1 = rct_hash(vec2(id, fk * 7.1)), h2 = rct_hash(vec2(id * 1.3, fk + 2.2));
        if (h2 < 0.25) continue;   // Lücke im Bestand
        float cx = (id + 0.2 + 0.6 * h1) * sp;
        vec2 foot = vec2((cx - fk * 3.7) / sc * Zk / 1.15, Zk);
        if (abs(foot.x - (1.3 * sin((foot.y) * 0.16) + 0.6 * sin((foot.y) * 0.07 + 0.5))) < 1.25 * u_p11) continue;   // auf dem Weg steht kein Baum
        float base = hor + (-1.0 + hill * 0.9 * (rct_vnoise((foot) * 0.11) + 0.5 * rct_vnoise((foot) * 0.27 + 3.1) - 0.75) - 0.07 * u_p11 * smoothstep(1.1, 0.3, abs((foot).x - (1.3 * sin(((foot).y) * 0.16) + 0.6 * sin(((foot).y) * 0.07 + 0.5))))) * 1.15 / Zk - 0.004;   // Stammfuß auf Geländehöhe
        if (y < base) continue;
        float yr = y - base;
        float h3 = rct_hash(vec2(id * 2.7, fk + 5.3)), px1 = asp / resolution.x;   // px1 = ein Pixel in Bildschirm-Einheiten
        float oak = step(rct_hash(vec2(id * 4.3, fk + 11.0)), 0.4);   // Baumart: ~40 % Eichen, ~60 % Buchen (Ralph 06.12.: Buchen und Eichen sind gefallen)
        float bend = (h3 - 0.5) * 0.06 * yr * yr + (0.006 + 0.012 * oak) * sin(yr * (4.0 + 4.0 * oak) + h1 * 6.3);   // jede Buche eigen: Schräglage + leichte Krümmung (fest, kein Wind); Eiche knorriger
        float cxs = cx + bend * sc;
        float w = (0.05 + 0.035 * h2) * (1.0 - 0.18 * clamp(yr, 0.0, 1.0)) * (1.0 + 0.6 * exp(-yr * 25.0)) * (1.0 + (0.07 + 0.06 * oak) * sin(yr * 6.0 + h2 * 9.0)) * (1.0 + 0.22 * oak);   // oben schlanker, Wurzelanlauf, leichte Wülste; Eiche kräftiger
        for (int bi = 0; bi < 2; bi++) {   // zwei Äste je Buche, Bauplan wie dendrite: Ast (flach raus, dann hoch) → Zweige im festen Winkel → Laub an den Spitzen
          float fb = float(bi), hb = rct_hash(vec2(id + fb * 3.3, fk * 1.7 + 9.0));
          float by = 0.30 + 0.20 * hb + fb * 0.14 - 0.08 * oak;
          float side = (fb < 0.5 ? 1.0 : -1.0) * (h3 > 0.5 ? 1.0 : -1.0);
          float bendB = (h3 - 0.5) * 0.06 * by * by + 0.006 * sin(by * 4.0 + h1 * 6.3);
          float bl = max((0.20 + 0.12 * hb) / sc, 0.05);   // Mindestlänge – keine Stummel
          vec2 p = vec2(x, y), S = vec2((cx - fk * 3.7) / sc + bendB, base + by);
          vec2 M = S + mix(vec2(side * 0.55, 0.35), vec2(side * 0.85, 0.08), oak) * bl * 0.55, E = M + mix(vec2(side * 0.30, 0.75), vec2(side * 0.55, 0.5), oak) * bl * 0.6;   // Buche: erst flach, dann aufwärts · Eiche: weit waagerecht, dann geknickt
          float bw = w / sc * 0.30;
          vec2 pa = p - S, ba = M - S; float hq = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          float d = length(pa - ba * hq) - bw * (1.0 - 0.35 * hq);
          pa = p - M; ba = E - M; hq = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          d = min(d, length(pa - ba * hq) - bw * (0.65 - 0.4 * hq));
          float leafD = length(p - E);
          if (fk > 0.5) {   // Zweige nur in den vorderen Reihen (hinten verschluckt sie der Dunst)
            vec2 bdir = normalize(E - S), nrm = vec2(-bdir.y, bdir.x);
            for (int ti = 0; ti < 3; ti++) {
              float ft = float(ti), ht = rct_hash(vec2(id * 3.1 + ft, fb + fk * 4.0));
              float at = 0.35 + 0.25 * ft;
              vec2 A = at < 0.5 ? mix(S, M, at * 2.0) : mix(M, E, at * 2.0 - 1.0);
              float ts = mod(ft, 2.0) < 0.5 ? 1.0 : -1.0;   // abwechselnd oben/unten
              vec2 T = A + normalize(bdir * 0.9 + nrm * ts * 0.45 + vec2(0.0, 0.55)) * bl * (0.30 - 0.06 * ft) * (0.8 + 0.4 * ht);   // Zweige streben nach oben, nach außen kürzer   // nach außen kürzer (Farnform)
              pa = p - A; ba = T - A; hq = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
              d = min(d, length(pa - ba * hq) - bw * 0.32 * (1.0 - 0.6 * hq));
              leafD = min(leafD, length(p - T));
            }
          }
          vec3 brk = mix(u_c4, u_c4 * vec3(0.62, 0.56, 0.5), oak) * (0.45 + 0.35 * clamp(-side * 0.5 + 0.5, 0.0, 1.0));   // Sonnenseite heller; Eiche dunkler, bräunlich
          col = mix(col, mix(brk, hazeC, haze), smoothstep(px1, -px1, d));
          float lr = bl * 0.2;   // Laubbüschel an Ast- und Zweigspitzen, Menge = Grünkraft
          float lw = rct_vnoise((p - S) / lr * 1.6 + vec2(sin(t * 1.2 + id) * 0.4 * wind, 0.0));
          float lm = smoothstep(lr, lr * 0.25, leafD + (lw - 0.5) * lr * 0.9) * g;
          col = mix(col, mix(mix(u_c2 * 0.5, u_c2 * 1.05, lw) * (1.0 - 0.22 * oak), hazeC, haze), lm * 0.92);   // Eichenlaub etwas dunkler
        }
        float u = (cx0 - cxs) / w;   // Stämme stehen still (Ralph 06.12.: Wind-Versatz gab Pixelspringen an den Kanten)
        float aa = sc * px1 / w;   // ein Pixel in Stamm-Einheiten → weiche Kante
        if (abs(u) < 1.0 + aa) {
          float nz = sqrt(max(1.0 - u * u, 0.0));
          float lam = clamp(-u * 0.6 + nz * 0.55, 0.0, 1.0);   // Licht von links (Sonnenseite)
          vec3 bark = u_c4 * (0.9 + 0.2 * rct_vnoise(vec2(u * 1.2 + id * 5.0, y * 9.0 * sc)));   // Buchenrinde: glatt
          float furche = abs(sin(u * 6.0 + id * 2.0 + (rct_fbm(vec2(u * 2.0 + id, yr * sc * 9.0)) - 0.5) * 5.0 + (rct_vnoise(vec2(u * 5.0, yr * sc * 30.0)) - 0.5) * 1.5));   // Eichenrinde: Längsfurchen, unregelmäßig verlaufend (Ralph 06.12.)
          float platte = rct_vnoise(vec2(u * 4.0 + id * 1.7, yr * sc * 12.0));   // Borke in Platten gebrochen
          bark = mix(bark, u_c4 * vec3(0.6, 0.55, 0.48) * (0.72 + 0.33 * smoothstep(0.1, 0.65, furche) * (0.6 + 0.4 * platte)), oak);   // Kontrast gedämpft
          bark *= (0.35 + 0.9 * lam) * (0.55 + 0.45 * nz);
          vec2 ec = vec2(u * 0.7 + id * 3.1, yr * sc * 5.0);   // Buchen-Augen: dunkle Astnarben, quer liegend
          vec2 ei = floor(ec), ef = fract(ec) - 0.5;
          float eh = rct_hash(ei + id);
          bark *= 1.0 - 0.4 * (1.0 - oak) * step(0.88, eh) * smoothstep(0.3, 0.08, length((ef - vec2((eh - 0.94) * 4.0, 0.0)) * vec2(0.8, 3.2)));   // seltener, länglich, versetzt
          float ly = base - 0.1 + fract(t * 0.05 * u_p8 + h1) * 1.3;   // Licht klettert den Stamm hoch (Viriditas)
          bark += sunC * exp(-abs(y - ly) * 9.0) * clamp(0.3 - u, 0.0, 1.0) * 0.6 * u_p8 * (0.4 + 0.6 * g);
          bark = mix(bark, u_c2 * 0.5, g * 0.5 * exp(-yr * 12.0) * smoothstep(0.2, -0.6, u));   // Moos am Fuß
          float hw = yr * Zk / 1.15;   // Höhe am Stamm in Welt-Einheiten (1 = Augenhöhe ≈ 1,60 m)
          bark *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.29, hw));   // Stammfuß dunkler, Verlauf ~45 cm hoch (Ralph 06.12.)
          col = mix(col, mix(bark, hazeC, haze), smoothstep(1.0 + aa, 1.0 - aa, abs(u)));   // Kante geglättet
        }
      }
    }
    float lc = rct_fbm(vec2(x * 4.0 + sin(t * 0.4 + y * 3.0) * 0.06 * wind, y * 4.0 - t * 0.02));   // Laubdach vorne
    float bu = rct_vnoise(vec2(x * 16.0 + sin(t * 0.6 + y * 5.0) * 0.3 * wind, y * 20.0));   // Blattbüschel: ausgefranste Ränder
    float cm = smoothstep(0.42, 0.6, lc + (y - 0.74) * 1.6 + (bu - 0.5) * 0.3);
    vec3 leaf = mix(u_c2 * 0.45, u_c2 * 1.15, smoothstep(0.3, 0.8, bu) * 0.7 + 0.3 * rct_vnoise(vec2(x, y) * 40.0 + t * 0.3 * wind));
    leaf += sunC * 0.25 * smoothstep(0.6, 0.9, rct_vnoise(vec2(x, y) * 25.0 + t * 0.5 * wind));
    col = mix(col, leaf, cm * g);
    col = mix(col, u_c4 * 0.35, cm * (1.0 - g) * 0.25);   // kahl: graues Geäst-Schimmern
    vec2 pd = vec2(x, y) - sunP;   // Lichtstrahlen schräg von der Sonne
    float shafts = pow(rct_vnoise(vec2(dot(pd, vec2(0.91, 0.41)) * 9.0 + t * 0.1, 0.5)), 3.0);
    col += sunC * shafts * 0.22 * u_p7 * g * exp(-sd * 0.8);
    float pt = 0.0;   // Schwebeteilchen (Pollen, Staub): leuchten nur, wo ein Sonnenstrahl sie trifft
    for (int L = 0; L < 2; L++) {
      float fl2 = float(L), dens = mix(14.0, 6.0, fl2);
      vec2 q = vec2(x, y) * dens + vec2(-t * 0.3 * wind * (0.6 + fl2), t * 0.08) + fl2 * 31.7;
      vec2 cid = floor(q), f = fract(q) - 0.5;
      float hh = rct_hash(cid + fl2 * 17.0);
      if (hh > 0.5) continue;
      vec2 off = (vec2(rct_hash(cid + 3.1), rct_hash(cid + 7.7)) - 0.5) * 0.5 + 0.12 * vec2(sin(t * 1.3 + hh * 40.0), cos(t * 1.1 + hh * 30.0));
      float r = mix(0.06, 0.13, fl2);
      pt += smoothstep(r, r * 0.2, length(f - off)) * (0.6 + 0.4 * sin(t * 3.0 + hh * 60.0)) * mix(0.8, 0.45, fl2);
    }
    col += sunC * pt * (0.08 + 2.4 * shafts) * g * u_p9;
    col = col / (1.0 + col * 0.25);
    col += (rct_hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

// Nur den benötigten Modus kompilieren (gemessen 2026-10-13 mit html-stage/tools/shader-bench.html):
// Der komplette Shader (alle Modi) braucht ~2,2 s zum Kompilieren und ruckelt in Firefox (~330 ms Hänger),
// nur ein Modus ~120 ms und läuft glatt. Alle `if (u_line_mode > a && u_line_mode < b) {…}`-Blöcke, die
// nicht zum Modus passen, werden vor dem Kompilieren herausgeschnitten. Der Modus wird nie live
// umgeschaltet (Theme-Wechsel in rct.js baut einen neuen Gradient) — sonst hier den kompletten Shader nehmen.
function rctWithExtraModes(src) {   // Shader-Labor: window.RCT_EXTRA_MODES (Modus-Blöcke im bekannten if-Muster) vor die letzte Standard-Zeile setzen – ohne Labor unverändert
  const extra = typeof window !== 'undefined' && window.RCT_EXTRA_MODES; if (!extra) return src;
  const tail = '  gl_FragColor = vec4(color, 1.0);', i = src.lastIndexOf(tail); if (i < 0) return src;
  return src.slice(0, i) + extra + String.fromCharCode(10) + src.slice(i);
}
function rctShaderForMode(src, mode) {
  const re = /if\s*\(\s*u_line_mode\s*>\s*([\d.]+)\s*&&\s*u_line_mode\s*<\s*([\d.]+)\s*\)\s*\{/g;
  let out = '', last = 0, m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, depth = 1;
    while (i < src.length && depth) { const c = src[i++]; if (c === '{') depth++; else if (c === '}') depth--; }
    if (mode > parseFloat(m[1]) && mode < parseFloat(m[2])) continue;
    out += src.slice(last, m.index);
    last = i; re.lastIndex = i;
  }
  return out + src.slice(last);
}

/*   Stripe WebGl Gradient Animation
*   All Credits to Stripe.com
*   ScrollObserver functionality to disable animation when not scrolled into view has been disabled and 
*   commented out for now.
*   https://kevinhufnagl.com
*/


//Converting colors to proper format
function normalizeColor(hexCode) {
  return [(hexCode >> 16 & 255) / 255, (hexCode >> 8 & 255) / 255, (255 & hexCode) / 255]
} ["SCREEN", "LINEAR_LIGHT"].reduce((hexCode, t, n) => Object.assign(hexCode, {
  [t]: n
}), {});

//Essential functionality of WebGl
//t = width
//n = height
class MiniGl {
  constructor(canvas, width, height, debug = false) {
      const _miniGl = this,
          debug_output = -1 !== document.location.search.toLowerCase().indexOf("debug=webgl");
      _miniGl.canvas = canvas, _miniGl.gl = _miniGl.canvas.getContext("webgl", {
          antialias: true,
          alpha: true,
          premultipliedAlpha: false
      }), _miniGl.meshes = [];
      const context = _miniGl.gl;
      width && height && this.setSize(width, height), _miniGl.lastDebugMsg, _miniGl.debug = debug && debug_output ? function(e) {
          const t = new Date;
          t - _miniGl.lastDebugMsg > 1e3 && console.log("---"), console.log(t.toLocaleTimeString() + Array(Math.max(0, 32 - e.length)).join(" ") + e + ": ", ...Array.from(arguments).slice(1)), _miniGl.lastDebugMsg = t
      } : () => {}, Object.defineProperties(_miniGl, {
          Material: {
              enumerable: false,
              value: class {
                  constructor(vertexShaders, fragments, uniforms = {}) {
                      const material = this;
                      function getShaderByType(type, source) {
                          const shader = context.createShader(type);
                          return context.shaderSource(shader, source), context.compileShader(shader), context.getShaderParameter(shader, context.COMPILE_STATUS) || console.error(context.getShaderInfoLog(shader)), _miniGl.debug("Material.compileShaderSource", {
                              source: source
                          }), shader
                      }
                      function getUniformVariableDeclarations(uniforms, type) {
                          return Object.entries(uniforms).map(([uniform, value]) => value.getDeclaration(uniform, type)).join("\n")
                      }
                      material.uniforms = uniforms, material.uniformInstances = [];

                      const prefix = "\n              precision highp float;\n            ";
                      material.vertexSource = `\n              ${prefix}\n              attribute vec4 position;\n              attribute vec2 uv;\n              attribute vec2 uvNorm;\n              ${getUniformVariableDeclarations(_miniGl.commonUniforms,"vertex")}\n              ${getUniformVariableDeclarations(uniforms,"vertex")}\n              ${vertexShaders}\n            `,
                      material.Source = `\n              ${prefix}\n              ${getUniformVariableDeclarations(_miniGl.commonUniforms,"fragment")}\n              ${getUniformVariableDeclarations(uniforms,"fragment")}\n              ${fragments}\n            `,
                      material.vertexShader = getShaderByType(context.VERTEX_SHADER, material.vertexSource),
                      material.fragmentShader = getShaderByType(context.FRAGMENT_SHADER, material.Source),
                      material.program = context.createProgram(),
                      context.attachShader(material.program, material.vertexShader),
                      context.attachShader(material.program, material.fragmentShader),
                      context.linkProgram(material.program),
                      context.getProgramParameter(material.program, context.LINK_STATUS) || console.error(context.getProgramInfoLog(material.program)),
                      context.useProgram(material.program),
                      material.attachUniforms(void 0, _miniGl.commonUniforms),
                      material.attachUniforms(void 0, material.uniforms)
                  }
                  //t = uniform
                  attachUniforms(name, uniforms) {
                      //n  = material
                      const material = this;
                      void 0 === name ? Object.entries(uniforms).forEach(([name, uniform]) => {
                          material.attachUniforms(name, uniform)
                      }) : "array" == uniforms.type ? uniforms.value.forEach((uniform, i) => material.attachUniforms(`${name}[${i}]`, uniform)) : "struct" == uniforms.type ? Object.entries(uniforms.value).forEach(([uniform, i]) => material.attachUniforms(`${name}.${uniform}`, i)) : (_miniGl.debug("Material.attachUniforms", {
                          name: name,
                          uniform: uniforms
                      }), material.uniformInstances.push({
                          uniform: uniforms,
                          location: context.getUniformLocation(material.program, name)
                      }))
                  }
              }
          },
          Uniform: {
              enumerable: !1,
              value: class {
                  constructor(e) {
                      this.type = "float", Object.assign(this, e);
                      this.typeFn = {
                          float: "1f",
                          int: "1i",
                          sampler2D: "1i",
                          vec2: "2fv",
                          vec3: "3fv",
                          vec4: "4fv",
                          mat4: "Matrix4fv"
                      } [this.type] || "1f", this.update()
                  }
                  update(value) {
                      void 0 !== this.value && context[`uniform${this.typeFn}`](value, 0 === this.typeFn.indexOf("Matrix") ? this.transpose : this.value, 0 === this.typeFn.indexOf("Matrix") ? this.value : null)
                  }
                  //e - name
                  //t - type
                  //n - length
                  getDeclaration(name, type, length) {
                      const uniform = this;
                      if (uniform.excludeFrom !== type) {
                          if ("array" === uniform.type) return uniform.value[0].getDeclaration(name, type, uniform.value.length) + `\nconst int ${name}_length = ${uniform.value.length};`;
                          if ("struct" === uniform.type) {
                              let name_no_prefix = name.replace("u_", "");
                              return name_no_prefix = 
                                name_no_prefix.charAt(0).toUpperCase() + 
                                name_no_prefix.slice(1), 
                                `uniform struct ${name_no_prefix} 
                                {\n` + 
                                Object.entries(uniform.value).map(([name, uniform]) => 
                                uniform.getDeclaration(name, type)
                                .replace(/^uniform/, ""))
                                .join("") 
                                + `\n} ${name}${length>0?`[${length}]`:""};`
                          }
                          return `uniform ${uniform.type} ${name}${length>0?`[${length}]`:""};`
                      }
                  }
              }
          },
          PlaneGeometry: {
              enumerable: !1,
              value: class {
                  constructor(width, height, n, i, orientation) {
                    context.createBuffer(), this.attributes = {
                          position: new _miniGl.Attribute({
                              target: context.ARRAY_BUFFER,
                              size: 3
                          }),
                          uv: new _miniGl.Attribute({
                              target: context.ARRAY_BUFFER,
                              size: 2
                          }),
                          uvNorm: new _miniGl.Attribute({
                              target: context.ARRAY_BUFFER,
                              size: 2
                          }),
                          index: new _miniGl.Attribute({
                              target: context.ELEMENT_ARRAY_BUFFER,
                              size: 3,
                              type: context.UNSIGNED_SHORT
                          })
                      }, this.setTopology(n, i), this.setSize(width, height, orientation)
                  }
                  setTopology(e = 1, t = 1) {
                      const n = this;
                      n.xSegCount = e, n.ySegCount = t, n.vertexCount = (n.xSegCount + 1) * (n.ySegCount + 1), n.quadCount = n.xSegCount * n.ySegCount * 2, n.attributes.uv.values = new Float32Array(2 * n.vertexCount), n.attributes.uvNorm.values = new Float32Array(2 * n.vertexCount), n.attributes.index.values = new Uint16Array(3 * n.quadCount);
                      for (let e = 0; e <= n.ySegCount; e++)
                          for (let t = 0; t <= n.xSegCount; t++) {
                              const i = e * (n.xSegCount + 1) + t;
                              if (n.attributes.uv.values[2 * i] = t / n.xSegCount, n.attributes.uv.values[2 * i + 1] = 1 - e / n.ySegCount, n.attributes.uvNorm.values[2 * i] = t / n.xSegCount * 2 - 1, n.attributes.uvNorm.values[2 * i + 1] = 1 - e / n.ySegCount * 2, t < n.xSegCount && e < n.ySegCount) {
                                  const s = e * n.xSegCount + t;
                                  n.attributes.index.values[6 * s] = i, n.attributes.index.values[6 * s + 1] = i + 1 + n.xSegCount, n.attributes.index.values[6 * s + 2] = i + 1, n.attributes.index.values[6 * s + 3] = i + 1, n.attributes.index.values[6 * s + 4] = i + 1 + n.xSegCount, n.attributes.index.values[6 * s + 5] = i + 2 + n.xSegCount
                              }
                          }
                      n.attributes.uv.update(), n.attributes.uvNorm.update(), n.attributes.index.update(), _miniGl.debug("Geometry.setTopology", {
                          uv: n.attributes.uv,
                          uvNorm: n.attributes.uvNorm,
                          index: n.attributes.index
                      })
                  }
                  setSize(width = 1, height = 1, orientation = "xz") {
                      const geometry = this;
                      geometry.width = width,
                      geometry.height = height,
                      geometry.orientation = orientation,
                      geometry.attributes.position.values && geometry.attributes.position.values.length === 3 * geometry.vertexCount 
                      || (geometry.attributes.position.values = new Float32Array(3 * geometry.vertexCount));
                      const o = width / -2,
                          r = height / -2,
                          segment_width = width / geometry.xSegCount,
                          segment_height = height / geometry.ySegCount;
                      for (let yIndex= 0; yIndex <= geometry.ySegCount; yIndex++) {
                          const t = r + yIndex * segment_height;
                          for (let xIndex = 0; xIndex <= geometry.xSegCount; xIndex++) {
                              const r = o + xIndex * segment_width,
                                  l = yIndex * (geometry.xSegCount + 1) + xIndex;
                              geometry.attributes.position.values[3 * l + "xyz".indexOf(orientation[0])] = r, 
                              geometry.attributes.position.values[3 * l + "xyz".indexOf(orientation[1])] = -t
                          }
                      }
                      geometry.attributes.position.update(), _miniGl.debug("Geometry.setSize", {
                          position: geometry.attributes.position
                      })
                  }
              }
          },
          Mesh: {
              enumerable: !1,
              value: class {
                  constructor(geometry, material) {
                      const mesh = this;
                      mesh.geometry = geometry, mesh.material = material, mesh.wireframe = !1, mesh.attributeInstances = [], Object.entries(mesh.geometry.attributes).forEach(([e, attribute]) => {
                          mesh.attributeInstances.push({
                              attribute: attribute,
                              location: attribute.attach(e, mesh.material.program)
                          })
                      }), _miniGl.meshes.push(mesh), _miniGl.debug("Mesh.constructor", {
                          mesh: mesh
                      })
                  }
                  draw() {
                    context.useProgram(this.material.program), this.material.uniformInstances.forEach(({
                          uniform: e,
                          location: t
                      }) => e.update(t)), this.attributeInstances.forEach(({
                          attribute: e,
                          location: t
                      }) => e.use(t)), context.drawElements(this.wireframe ? context.LINES : context.TRIANGLES, this.geometry.attributes.index.values.length, context.UNSIGNED_SHORT, 0)
                  }
                  remove() {
                      _miniGl.meshes = _miniGl.meshes.filter(e => e != this)
                  }
              }
          },
          Attribute: {
              enumerable: !1,
              value: class {
                  constructor(e) {
                      this.type = context.FLOAT, this.normalized = !1, this.buffer = context.createBuffer(), Object.assign(this, e), this.update()
                  }
                  update() {
                      void 0 !== this.values && (context.bindBuffer(this.target, this.buffer), context.bufferData(this.target, this.values, context.STATIC_DRAW))
                  }
                  attach(e, t) {
                      const n = context.getAttribLocation(t, e);
                      return this.target === context.ARRAY_BUFFER && (context.enableVertexAttribArray(n), context.vertexAttribPointer(n, this.size, this.type, this.normalized, 0, 0)), n
                  }
                  use(e) {
                    context.bindBuffer(this.target, this.buffer), this.target === context.ARRAY_BUFFER && (context.enableVertexAttribArray(e), context.vertexAttribPointer(e, this.size, this.type, this.normalized, 0, 0))
                  }
              }
          }
      });
      const a = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      _miniGl.commonUniforms = {
          projectionMatrix: new _miniGl.Uniform({
              type: "mat4",
              value: a
          }),
          modelViewMatrix: new _miniGl.Uniform({
              type: "mat4",
              value: a
          }),
          resolution: new _miniGl.Uniform({
              type: "vec2",
              value: [1, 1]
          }),
          aspectRatio: new _miniGl.Uniform({
              type: "float",
              value: 1
          })
      }
  }
  setSize(e = 480, t = 270) {
      this.width = e, this.height = t, this.canvas.width = e, this.canvas.height = t, this.gl.viewport(0, 0, e, t), this.commonUniforms.resolution.value = [e, t], this.commonUniforms.aspectRatio.value = e / t, this.debug("MiniGL.setSize", {
          width: e,
          height: t
      })
  }
  //left, right, top, bottom, near, far
  setOrthographicCamera(e = 0, t = 0, n = 0, i = -2e3, s = 2e3) {
      this.commonUniforms.projectionMatrix.value = [2 / this.width, 0, 0, 0, 0, 2 / this.height, 0, 0, 0, 0, 2 / (i - s), 0, e, t, n, 1], this.debug("setOrthographicCamera", this.commonUniforms.projectionMatrix.value)
  }
  render() {
      this.gl.clearColor(0, 0, 0, 0), this.gl.clearDepth(1), this.meshes.forEach(e => e.draw())
  }
}



//Sets initial properties
function e(object, propertyName, val) {
  return propertyName in object ? Object.defineProperty(object, propertyName, {
      value: val,
      enumerable: !0,
      configurable: !0,
      writable: !0
  }) : object[propertyName] = val, object
}

//Gradient object
class Gradient {
  constructor(...t) {
      e(this, "el", void 0), e(this, "cssVarRetries", 0), e(this, "maxCssVarRetries", 200), e(this, "angle", 0), e(this, "isLoadedClass", !1), e(this, "isScrolling", !1), /*e(this, "isStatic", o.disableAmbientAnimations()),*/ e(this, "scrollingTimeout", void 0), e(this, "scrollingRefreshDelay", 200), e(this, "isIntersecting", !1), e(this, "shaderFiles", void 0), e(this, "vertexShader", void 0), e(this, "sectionColors", void 0), e(this, "computedCanvasStyle", void 0), e(this, "conf", void 0), e(this, "uniforms", void 0), e(this, "t", 1253106), e(this, "last", 0), e(this, "width", void 0), e(this, "minWidth", 1111), e(this, "height", 600), e(this, "xSegCount", void 0), e(this, "ySegCount", void 0), e(this, "mesh", void 0), e(this, "material", void 0), e(this, "geometry", void 0), e(this, "minigl", void 0), e(this, "scrollObserver", void 0), e(this, "amp", 320), e(this, "seed", 5), e(this, "freqX", 14e-5), e(this, "freqY", 29e-5), e(this, "freqDelta", 1e-5), e(this, "activeColors", [1, 1, 1, 1]), e(this, "isMetaKey", !1), e(this, "isGradientLegendVisible", !1), e(this, "isMouseDown", !1), e(this, "handleScroll", () => {
          clearTimeout(this.scrollingTimeout), this.scrollingTimeout = setTimeout(this.handleScrollEnd, this.scrollingRefreshDelay), this.isGradientLegendVisible && this.hideGradientLegend(), this.conf.playing && (this.isScrolling = !0, this.pause())
      }), 
      
      // Im constructor bei den anderen e(this, "handle...", ...) hinzufügen:
e(this, "handleMouseMove", (event) => {
    if (this.mesh && this.mesh.material) {
        // Normalisierte Koordinaten (0.0 bis 1.0)
        const rect = this.el.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = 1.0 - (event.clientY - rect.top) / rect.height; // Y ist in WebGL umgedreht
        this.mesh.material.uniforms.u_mouse.value = [x, y];
    }
}),
      e(this, "handleScrollEnd", () => {
          this.isScrolling = !1, this.isIntersecting && this.play()
      }), e(this, "resize", () => {
          const nw = Math.round((this.viewW || window.innerWidth) * (this.resScale || 1)), nh = Math.round((this.renderH || 600) * (this.resScale || 1)), U = this.mesh.material.uniforms;   // Handy: Adressleiste ein/aus = resize ohne neue Auflösung
          if (this._sized && nw === this.width && nh === this.height) { this.setMoon(); if (U.u_px_stretch) U.u_px_stretch.value = (this.el.getBoundingClientRect().height || window.innerHeight) / this.height; return; }   // → kein Mesh-Neubau, nur Streckung/Mond nachführen
          this._sized = true;
          this.width = Math.round((this.viewW || window.innerWidth) * (this.resScale || 1)), this.height = Math.round((this.renderH || 600) * (this.resScale || 1)), this.minigl.setSize(this.width, this.height), this.minigl.setOrthographicCamera(), this.xSegCount = Math.ceil(this.width * this.conf.density[0]), this.ySegCount = Math.ceil(this.height * this.conf.density[1]), this.mesh.geometry.setTopology(this.xSegCount, this.ySegCount), this.mesh.geometry.setSize(this.width, this.height), this.mesh.material.uniforms.u_shadow_power.value = (this.viewW || window.innerWidth) < 600 ? 5 : 6, this.setMoon(), this.mesh.material.uniforms.u_px_stretch && (this.mesh.material.uniforms.u_px_stretch.value = (this.el.getBoundingClientRect().height || window.innerHeight) / this.height),
        // Responsive: auf Mobile Tropfen/Linien halbieren
        this.lineCount !== undefined && (
          this.mesh.material.uniforms.u_line_count.value = (this.viewW || window.innerWidth) < 768
            ? Math.ceil(this.lineCount / 2)
            : this.lineCount
        )
      }),
      // Easter Egg: 8-Bit Auto State
      e(this, "_carX", 0.0),
      e(this, "_carBoost", 1.0),
      e(this, "_carTilt", 0.0),
      e(this, "_carActive", 0.0),
      e(this, "_carKeys", {}),
      e(this, "_carOffset", 0.0),
      e(this, "_carLastT", 0.0),
      e(this, "_carCrash", 0.0),
      e(this, "_traffic", [
          { worldX: -2.8, phase:  0.05 },
          { worldX:  3.1, phase: -1.5 },
          { worldX:  0.0, phase: -2.5 },
          { worldX:  0.0, phase: -3.2 },
      ]),
      e(this, "handleKeyDown", (ev) => {
          if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(ev.key)) return;
          if (this.lineMode !== 11) return;
          this._carKeys[ev.key] = true;
          if (!this._carActive) {
              this._carActive  = 1.0;
              this._carBoost   = 0.0;
              this._carOffset  = this.t;   // nahtloser Übergang: Grid steht still
              this._carLastT   = this.t;
              if (this.mesh && this.mesh.material) {
                  this.mesh.material.uniforms.u_car_active.value = 1.0;
                  this.mesh.material.uniforms.u_car_boost.value  = 0.0;
                  this.mesh.material.uniforms.u_car_offset.value = this.t;
              }
          }
          ev.preventDefault();
      }),
      e(this, "handleKeyUp", (ev) => {
          delete this._carKeys[ev.key];
      }),
      e(this, "handleMouseDown", e => {
          this.isGradientLegendVisible && (this.isMetaKey = e.metaKey, this.isMouseDown = !0, !1 === this.conf.playing && requestAnimationFrame(this.animate))
      }), e(this, "handleMouseUp", () => {
          this.isMouseDown = !1
      }), e(this, "animate", e => {
          if (!this.shouldSkipFrame(e) || this.isMouseDown) {
              if (this.t += Math.min(e - this.last, 1e3 / 15), this.last = e, this.isMouseDown) {
                  let e = 160;
                  this.isMetaKey && (e = -160), this.t += e
              }
              //this.mesh.material.uniforms.u_time.value = this.t, this.minigl.render()
              //this.mesh.material.uniforms.u_time.value = this.t * 10, this.minigl.render()
              this.mesh.material.uniforms.u_time.value = this.t * (this.timeSpeed || 1);
              // Auto-Physics (nur wenn aktiv)
              if (this._carActive && this.mesh && this.mesh.material) {
                  const steer = 0.055 + Math.abs(this._carBoost) * 0.007;
                  if (this._carKeys['ArrowLeft'])  this._carX -= steer;
                  if (this._carKeys['ArrowRight']) this._carX += steer;
                  this._carX = Math.max(-3.2, Math.min(3.2, this._carX));
                  if (this._carKeys['ArrowUp']) {
                      this._carBoost = Math.min(4.0, this._carBoost + 0.022);
                  } else if (this._carKeys['ArrowDown']) {
                      if (this._carBoost > 0) this._carBoost = Math.max(0,    this._carBoost - 0.040); // schnell bremsen
                      else                    this._carBoost = Math.max(-0.3, this._carBoost - 0.006); // langsam rückwärts
                  } else if (this._carBoost > 0) {
                      this._carBoost = Math.max(0, this._carBoost - 0.010);
                  } else if (this._carBoost < 0) {
                      this._carBoost = Math.min(0, this._carBoost + 0.006); // ausrollen rückwärts
                  }
                  const tgt = this._carKeys['ArrowLeft'] ? -1.0 : this._carKeys['ArrowRight'] ? 1.0 : 0.0;
                  this._carTilt += (tgt - this._carTilt) * 0.12;
                  // Offset akkumulieren: dt = Zuwachs von this.t seit letztem Frame
                  const dt = this.t - this._carLastT;
                  this._carLastT   = this.t;
                  this._carOffset += this._carBoost * dt;
                  this.mesh.material.uniforms.u_car_x.value      = this._carX;
                  this.mesh.material.uniforms.u_car_boost.value   = this._carBoost;
                  this.mesh.material.uniforms.u_car_tilt.value    = this._carTilt;
                  this.mesh.material.uniforms.u_car_brake.value   = this._carKeys['ArrowDown'] ? 1.0 : 0.0;
                  this.mesh.material.uniforms.u_car_offset.value  = this._carOffset;

                  // ── Gegenverkehr ─────────────────────────────────────────
                  const AR     = (this.el.width / this.el.height) || 1.78;
                  const TSCALE = 0.00011;
                  this._traffic.forEach(car => {
                      car.phase += (Math.max(this._carBoost, 0) + 0.8) * dt * TSCALE;
                      if (car.phase > 1.05) {
                          car.phase  = -(1.2 + Math.random() * 1.8);
                          car.worldX = (Math.random() * 2 - 1) * 4.5;
                      }
                  });
                  this.mesh.material.uniforms.u_traffic_x.value = this._traffic.map(c => c.worldX);
                  this.mesh.material.uniforms.u_traffic_z.value = this._traffic.map(c => Math.max(c.phase, 0));

                  // ── Collision Detection ──────────────────────────────────
                  const CAR_DEPTH = 0.34, CAR_SCALE = 0.036;
                  const carRelZ   = 1.3 / CAR_DEPTH;
                  const carScrX   = this._carX / (carRelZ * AR * 1.1) + 0.5;
                  this._traffic.forEach(car => {
                      if (car.phase < 0.05 || car.phase > 0.98) return;
                      const vF    = car.phase * 0.42;
                      const relZ  = 1.3 / vF;
                      const tScrX = car.worldX / (relZ * AR * 1.1) + 0.5;
                      const tSc   = 0.106 * vF;
                      if (Math.abs(tScrX - carScrX) < (tSc + CAR_SCALE) * 0.85
                       && Math.abs(vF - CAR_DEPTH)  < (tSc + CAR_SCALE) * 0.65
                       && this._carCrash < 0.1) {
                          this._carCrash = 1.0;
                          this._carBoost *= 0.15;
                          car.phase  = -(1.2 + Math.random() * 1.8);
                          car.worldX = (Math.random() * 2 - 1) * 4.5;
                      }
                  });
                  if (this._carCrash > 0) this._carCrash = Math.max(0, this._carCrash - 0.025);
                  this.mesh.material.uniforms.u_car_crash.value = this._carCrash;
              }
              this.minigl.render();

          }
          if (0 !== this.last && this.isStatic) return this.minigl.render(), void this.disconnect();
          (/*this.isIntersecting && */this.conf.playing || this.isMouseDown) && requestAnimationFrame(this.animate)
      }), e(this, "addIsLoadedClass", () => {
          /*this.isIntersecting && */!this.isLoadedClass && (this.isLoadedClass = !0, this.el.classList.add("isLoaded"), setTimeout(() => {
              this.el.parentElement.classList.add("isLoaded")
          }, 3e3))
      }), e(this, "pause", () => {
          this.conf.playing = false
      }), e(this, "play", () => {
          requestAnimationFrame(this.animate), this.conf.playing = true
      }), e(this,"initGradient", (selector) => {
        this.el = document.querySelector(selector);
        this.connect();
        return this;
      })
  }
  async connect() {
    window.addEventListener("mousemove", this.handleMouseMove);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup",   this.handleKeyUp);
      this.shaderFiles = {
          vertex: this.fragmentWithVertex ? RCT_VERTEX_SHADER : RCT_VERTEX_SHADER_FLAT,
          noise: "//\n// Description : Array and textureless GLSL 2D/3D/4D simplex\n//               noise functions.\n//      Author : Ian McEwan, Ashima Arts.\n//  Maintainer : stegu\n//     Lastmod : 20110822 (ijm)\n//     License : Copyright (C) 2011 Ashima Arts. All rights reserved.\n//               Distributed under the MIT License. See LICENSE file.\n//               https://github.com/ashima/webgl-noise\n//               https://github.com/stegu/webgl-noise\n//\n\nvec3 mod289(vec3 x) {\n  return x - floor(x * (1.0 / 289.0)) * 289.0;\n}\n\nvec4 mod289(vec4 x) {\n  return x - floor(x * (1.0 / 289.0)) * 289.0;\n}\n\nvec4 permute(vec4 x) {\n    return mod289(((x*34.0)+1.0)*x);\n}\n\nvec4 taylorInvSqrt(vec4 r)\n{\n  return 1.79284291400159 - 0.85373472095314 * r;\n}\n\nfloat snoise(vec3 v)\n{\n  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;\n  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);\n\n// First corner\n  vec3 i  = floor(v + dot(v, C.yyy) );\n  vec3 x0 =   v - i + dot(i, C.xxx) ;\n\n// Other corners\n  vec3 g = step(x0.yzx, x0.xyz);\n  vec3 l = 1.0 - g;\n  vec3 i1 = min( g.xyz, l.zxy );\n  vec3 i2 = max( g.xyz, l.zxy );\n\n  //   x0 = x0 - 0.0 + 0.0 * C.xxx;\n  //   x1 = x0 - i1  + 1.0 * C.xxx;\n  //   x2 = x0 - i2  + 2.0 * C.xxx;\n  //   x3 = x0 - 1.0 + 3.0 * C.xxx;\n  vec3 x1 = x0 - i1 + C.xxx;\n  vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y\n  vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y\n\n// Permutations\n  i = mod289(i);\n  vec4 p = permute( permute( permute(\n            i.z + vec4(0.0, i1.z, i2.z, 1.0 ))\n          + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))\n          + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));\n\n// Gradients: 7x7 points over a square, mapped onto an octahedron.\n// The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)\n  float n_ = 0.142857142857; // 1.0/7.0\n  vec3  ns = n_ * D.wyz - D.xzx;\n\n  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)\n\n  vec4 x_ = floor(j * ns.z);\n  vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)\n\n  vec4 x = x_ *ns.x + ns.yyyy;\n  vec4 y = y_ *ns.x + ns.yyyy;\n  vec4 h = 1.0 - abs(x) - abs(y);\n\n  vec4 b0 = vec4( x.xy, y.xy );\n  vec4 b1 = vec4( x.zw, y.zw );\n\n  //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;\n  //vec4 s1 = vec4(lessThan(b1,0.0))*2.0 - 1.0;\n  vec4 s0 = floor(b0)*2.0 + 1.0;\n  vec4 s1 = floor(b1)*2.0 + 1.0;\n  vec4 sh = -step(h, vec4(0.0));\n\n  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;\n  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;\n\n  vec3 p0 = vec3(a0.xy,h.x);\n  vec3 p1 = vec3(a0.zw,h.y);\n  vec3 p2 = vec3(a1.xy,h.z);\n  vec3 p3 = vec3(a1.zw,h.w);\n\n//Normalise gradients\n  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));\n  p0 *= norm.x;\n  p1 *= norm.y;\n  p2 *= norm.z;\n  p3 *= norm.w;\n\n// Mix final noise value\n  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);\n  m = m * m;\n  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),\n                                dot(p2,x2), dot(p3,x3) ) );\n}",
          blend: "//\n// https://github.com/jamieowen/glsl-blend\n//\n\n// Normal\n\nvec3 blendNormal(vec3 base, vec3 blend) {\n\treturn blend;\n}\n\nvec3 blendNormal(vec3 base, vec3 blend, float opacity) {\n\treturn (blendNormal(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Screen\n\nfloat blendScreen(float base, float blend) {\n\treturn 1.0-((1.0-base)*(1.0-blend));\n}\n\nvec3 blendScreen(vec3 base, vec3 blend) {\n\treturn vec3(blendScreen(base.r,blend.r),blendScreen(base.g,blend.g),blendScreen(base.b,blend.b));\n}\n\nvec3 blendScreen(vec3 base, vec3 blend, float opacity) {\n\treturn (blendScreen(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Multiply\n\nvec3 blendMultiply(vec3 base, vec3 blend) {\n\treturn base*blend;\n}\n\nvec3 blendMultiply(vec3 base, vec3 blend, float opacity) {\n\treturn (blendMultiply(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Overlay\n\nfloat blendOverlay(float base, float blend) {\n\treturn base<0.5?(2.0*base*blend):(1.0-2.0*(1.0-base)*(1.0-blend));\n}\n\nvec3 blendOverlay(vec3 base, vec3 blend) {\n\treturn vec3(blendOverlay(base.r,blend.r),blendOverlay(base.g,blend.g),blendOverlay(base.b,blend.b));\n}\n\nvec3 blendOverlay(vec3 base, vec3 blend, float opacity) {\n\treturn (blendOverlay(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Hard light\n\nvec3 blendHardLight(vec3 base, vec3 blend) {\n\treturn blendOverlay(blend,base);\n}\n\nvec3 blendHardLight(vec3 base, vec3 blend, float opacity) {\n\treturn (blendHardLight(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Soft light\n\nfloat blendSoftLight(float base, float blend) {\n\treturn (blend<0.5)?(2.0*base*blend+base*base*(1.0-2.0*blend)):(sqrt(base)*(2.0*blend-1.0)+2.0*base*(1.0-blend));\n}\n\nvec3 blendSoftLight(vec3 base, vec3 blend) {\n\treturn vec3(blendSoftLight(base.r,blend.r),blendSoftLight(base.g,blend.g),blendSoftLight(base.b,blend.b));\n}\n\nvec3 blendSoftLight(vec3 base, vec3 blend, float opacity) {\n\treturn (blendSoftLight(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Color dodge\n\nfloat blendColorDodge(float base, float blend) {\n\treturn (blend==1.0)?blend:min(base/(1.0-blend),1.0);\n}\n\nvec3 blendColorDodge(vec3 base, vec3 blend) {\n\treturn vec3(blendColorDodge(base.r,blend.r),blendColorDodge(base.g,blend.g),blendColorDodge(base.b,blend.b));\n}\n\nvec3 blendColorDodge(vec3 base, vec3 blend, float opacity) {\n\treturn (blendColorDodge(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Color burn\n\nfloat blendColorBurn(float base, float blend) {\n\treturn (blend==0.0)?blend:max((1.0-((1.0-base)/blend)),0.0);\n}\n\nvec3 blendColorBurn(vec3 base, vec3 blend) {\n\treturn vec3(blendColorBurn(base.r,blend.r),blendColorBurn(base.g,blend.g),blendColorBurn(base.b,blend.b));\n}\n\nvec3 blendColorBurn(vec3 base, vec3 blend, float opacity) {\n\treturn (blendColorBurn(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Vivid Light\n\nfloat blendVividLight(float base, float blend) {\n\treturn (blend<0.5)?blendColorBurn(base,(2.0*blend)):blendColorDodge(base,(2.0*(blend-0.5)));\n}\n\nvec3 blendVividLight(vec3 base, vec3 blend) {\n\treturn vec3(blendVividLight(base.r,blend.r),blendVividLight(base.g,blend.g),blendVividLight(base.b,blend.b));\n}\n\nvec3 blendVividLight(vec3 base, vec3 blend, float opacity) {\n\treturn (blendVividLight(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Lighten\n\nfloat blendLighten(float base, float blend) {\n\treturn max(blend,base);\n}\n\nvec3 blendLighten(vec3 base, vec3 blend) {\n\treturn vec3(blendLighten(base.r,blend.r),blendLighten(base.g,blend.g),blendLighten(base.b,blend.b));\n}\n\nvec3 blendLighten(vec3 base, vec3 blend, float opacity) {\n\treturn (blendLighten(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Linear burn\n\nfloat blendLinearBurn(float base, float blend) {\n\t// Note : Same implementation as BlendSubtractf\n\treturn max(base+blend-1.0,0.0);\n}\n\nvec3 blendLinearBurn(vec3 base, vec3 blend) {\n\t// Note : Same implementation as BlendSubtract\n\treturn max(base+blend-vec3(1.0),vec3(0.0));\n}\n\nvec3 blendLinearBurn(vec3 base, vec3 blend, float opacity) {\n\treturn (blendLinearBurn(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Linear dodge\n\nfloat blendLinearDodge(float base, float blend) {\n\t// Note : Same implementation as BlendAddf\n\treturn min(base+blend,1.0);\n}\n\nvec3 blendLinearDodge(vec3 base, vec3 blend) {\n\t// Note : Same implementation as BlendAdd\n\treturn min(base+blend,vec3(1.0));\n}\n\nvec3 blendLinearDodge(vec3 base, vec3 blend, float opacity) {\n\treturn (blendLinearDodge(base, blend) * opacity + base * (1.0 - opacity));\n}\n\n// Linear light\n\nfloat blendLinearLight(float base, float blend) {\n\treturn blend<0.5?blendLinearBurn(base,(2.0*blend)):blendLinearDodge(base,(2.0*(blend-0.5)));\n}\n\nvec3 blendLinearLight(vec3 base, vec3 blend) {\n\treturn vec3(blendLinearLight(base.r,blend.r),blendLinearLight(base.g,blend.g),blendLinearLight(base.b,blend.b));\n}\n\nvec3 blendLinearLight(vec3 base, vec3 blend, float opacity) {\n\treturn (blendLinearLight(base, blend) * opacity + base * (1.0 - opacity));\n}",
          fragment: rctShaderForMode(rctWithExtraModes(RCT_FRAGMENT_SHADER), this.lineMode || 0)
      },
      this.conf = {
          presetName: "",
          wireframe: false,
          density: [.06, .16],
          zoom: 1,
          rotation: 0,
          playing: true
      }, 
      document.querySelectorAll("canvas").length < 1 ? console.log("DID NOT LOAD HERO STRIPE CANVAS") : (
        
        this.minigl = new MiniGl(this.el, null, null, !0), 
        requestAnimationFrame(() => {
            this.el && (this.computedCanvasStyle = getComputedStyle(this.el), this.waitForCssVars())
        })
        /*
        this.scrollObserver = await s.create(.1, !1),
        this.scrollObserver.observe(this.el),
        this.scrollObserver.onSeparate(() => {
            window.removeEventListener("scroll", this.handleScroll), window.removeEventListener("mousedown", this.handleMouseDown), window.removeEventListener("mouseup", this.handleMouseUp), window.removeEventListener("keydown", this.handleKeyDown), this.isIntersecting = !1, this.conf.playing && this.pause()
        }), 
        this.scrollObserver.onIntersect(() => {
            window.addEventListener("scroll", this.handleScroll), window.addEventListener("mousedown", this.handleMouseDown), window.addEventListener("mouseup", this.handleMouseUp), window.addEventListener("keydown", this.handleKeyDown), this.isIntersecting = !0, this.addIsLoadedClass(), this.play()
        })*/

      )
  }
  disconnect() {
      this.scrollObserver && (window.removeEventListener("scroll", this.handleScroll), window.removeEventListener("mousedown", this.handleMouseDown), window.removeEventListener("mouseup", this.handleMouseUp), window.removeEventListener("keydown", this.handleKeyDown), this.scrollObserver.disconnect()), window.removeEventListener("resize", this.resize), window.removeEventListener("keydown", this.handleKeyDown), window.removeEventListener("keyup", this.handleKeyUp)
  }
  initMaterial() {
      this.uniforms = {
          u_time: new this.minigl.Uniform({
              value: 0
          }),
// In initMaterial() unter u_line_speed hinzufügen:
u_mouse: new this.minigl.Uniform({ 
  type: "vec2", 
  value: [0, 0] 
}),
          u_shadow_power: new this.minigl.Uniform({
              value: 5
          }),
          u_darken_top: new this.minigl.Uniform({
              value: "" === this.el.dataset.jsDarkenTop ? 1 : 0
          }),
          u_line_mode: new this.minigl.Uniform({ value: this.lineMode || 0.0 }),
          u_line_count: new this.minigl.Uniform({ value: this.lineCount || 20.0 }),
          u_line_width: new this.minigl.Uniform({ value: this.lineWidth || 0.15 }),
          u_line_speed: new this.minigl.Uniform({ value: this.lineSpeed || 0.0 }),
          u_px_stretch: new this.minigl.Uniform({ value: 1.0 }), // CSS-Höhe / Canvas-Höhe (fest 600) – Datenmeer-Punkte bleiben rund
          ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => ["u_p" + i, new this.minigl.Uniform({ value: +((this.params || [])[i] || 0), excludeFrom: "vertex" })])),
          ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => ["u_c" + i, new this.minigl.Uniform({ type: "vec3", value: (this.cparams || [])[i] || [0, 0, 0], excludeFrom: "vertex" })])),   // Farb-Regler für Experimente (Preset-Feld cparams: [Hex …], Shader-Labor 12.11.)   // Regler-Plätze für neue Modi (Shader-Labor, Preset-Feld params: [..])
          u_tex0: new this.minigl.Uniform({ type: "sampler2D", value: 0, excludeFrom: "vertex" }), // Bild im Shader (Textur-Einheit 0, Ralph 12.11.) – geladen per loadTexture()
          u_tex0_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }), // 1 = Bild ist da (vorher zeichnet der Shader ohne)
          u_tex1: new this.minigl.Uniform({ type: "sampler2D", value: 1, excludeFrom: "vertex" }), u_tex1_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }),   // weitere Bild-Plätze (Shader-Labor): Einheit 1 und 2, geladen per loadTextureUnit()
          u_tex2: new this.minigl.Uniform({ type: "sampler2D", value: 2, excludeFrom: "vertex" }), u_tex2_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }),
          u_tex3: new this.minigl.Uniform({ type: "sampler2D", value: 3, excludeFrom: "vertex" }), u_tex3_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }),   // Delfin-Sheet (Floß-Meer, Ralph 15.11.)
          u_tex4: new this.minigl.Uniform({ type: "sampler2D", value: 4, excludeFrom: "vertex" }), u_tex4_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }),   // Flaschenpost (Floß-Meer, Ralph 16.11.)
          u_tex5: new this.minigl.Uniform({ type: "sampler2D", value: 5, excludeFrom: "vertex" }), u_tex5_ready: new this.minigl.Uniform({ value: 0.0, excludeFrom: "vertex" }),   // Geisterschiff (Floß-Meer 404, Ralph 16.11.)
          u_g0: new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" }), u_g1: new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" }),   // Geisterschiff: Lage/Bild (u_g0.z = 0 → aus)
          u_f0: new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" }), u_f1: new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" }),   // Flaschenpost: Lage/Größe/Helligkeit (u_f1.z = 0 → aus)
          ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ["u_d" + i, new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" })])),   // Delfin: Lage/Bild/Helligkeit (u_d0.z = 0 → kein Delfin)
          ...Object.fromEntries([0, 1, 2, 3].map(i => ["u_x" + i, new this.minigl.Uniform({ type: "vec4", value: (this.extra || [])[i] || [0, 0, 0, 0], excludeFrom: "vertex" })])),   // freie Datenkanäle für Experimente (JS → Shader, z. B. Lage/Blick einer Figur)
          u_moon: new this.minigl.Uniform({ type: "vec4", value: [0, 0, 0, 0], excludeFrom: "vertex" }), // Datenmeer-Mond in CSS-px: Mitte x, Mitte y von oben, Durchmesser, Fensterhöhe (wie der alte CSS-Mond)
          u_line_color: new this.minigl.Uniform({ value: this.lineColor || [0.8, 0.7, 0.4], type: "vec3" }),
          u_bg_color:   new this.minigl.Uniform({ value: this.bgColor   || [0.06, 0.06, 0.08], type: "vec3" }),
          u_wave_strength: new this.minigl.Uniform({ value: this.waveStrength || 1.0 }),
          u_slime_mode:   new this.minigl.Uniform({ value: this.slimeMode   || 0.0 }),
          u_car_x:        new this.minigl.Uniform({ value: 0.0 }),
          u_car_boost:    new this.minigl.Uniform({ value: 1.0 }),
          u_car_tilt:     new this.minigl.Uniform({ value: 0.0 }),
          u_car_active:   new this.minigl.Uniform({ value: 0.0 }),
          u_car_brake:    new this.minigl.Uniform({ value: 0.0 }),
          u_car_offset:   new this.minigl.Uniform({ value: 0.0 }),
          u_traffic_x:    new this.minigl.Uniform({ value: [0.0, 0.0, 0.0, 0.0], type: "vec4" }),
          u_traffic_z:    new this.minigl.Uniform({ value: [0.0, 0.0, 0.0, 0.0], type: "vec4" }),
          u_car_crash:    new this.minigl.Uniform({ value: 0.0 }),
          u_active_colors: new this.minigl.Uniform({
              value: this.activeColors,
              type: "vec4"
          }),
          u_global: new this.minigl.Uniform({
              value: {
                  noiseFreq: new this.minigl.Uniform({
                      value: [this.freqX, this.freqY],
                      type: "vec2"
                  }),
                  noiseSpeed: new this.minigl.Uniform({
                      value: 5e-6
                  })
              },
              type: "struct"
          }),
          u_vertDeform: new this.minigl.Uniform({
              value: {
                  incline: new this.minigl.Uniform({
                      value: Math.sin(this.angle) / Math.cos(this.angle)
                  }),
                  offsetTop: new this.minigl.Uniform({
                      value: -.5
                  }),
                  offsetBottom: new this.minigl.Uniform({
                      value: -.5
                  }),
                  noiseFreq: new this.minigl.Uniform({
                      value: [3, 4],
                      type: "vec2"
                  }),
                  noiseAmp: new this.minigl.Uniform({
                      value: this.amp
                  }),
                  noiseSpeed: new this.minigl.Uniform({
                      value: 10
                  }),
                  noiseFlow: new this.minigl.Uniform({
                      value: 3
                  }),
                  noiseSeed: new this.minigl.Uniform({
                      value: this.seed
                  })
              },
              type: "struct",
              excludeFrom: "fragment"
          }),
          u_baseColor: new this.minigl.Uniform({
              value: this.sectionColors[0],
              type: "vec3",
              excludeFrom: "fragment"
          }),
          u_waveLayers: new this.minigl.Uniform({
              value: [],
              excludeFrom: "fragment",
              type: "array"
          })
      };
      for (let e = 1; e < this.sectionColors.length; e += 1) this.uniforms.u_waveLayers.value.push(new this.minigl.Uniform({
          value: {
              color: new this.minigl.Uniform({
                  value: this.sectionColors[e],
                  type: "vec3"
              }),
              noiseFreq: new this.minigl.Uniform({
                  value: [2 + e / this.sectionColors.length, 3 + e / this.sectionColors.length],
                  type: "vec2"
              }),
              noiseSpeed: new this.minigl.Uniform({
                  value: 11 + .3 * e
              }),
              noiseFlow: new this.minigl.Uniform({
                  value: 6.5 + .3 * e
              }),
              noiseSeed: new this.minigl.Uniform({
                  value: this.seed + 10 * e
              }),
              noiseFloor: new this.minigl.Uniform({
                  value: .1
              }),
              noiseCeil: new this.minigl.Uniform({
                  value: .63 + .07 * e
              })
          },
          type: "struct"
      }));
      return this.vertexShader = [this.shaderFiles.noise, this.shaderFiles.blend, this.shaderFiles.vertex].join("\n\n"), new this.minigl.Material(this.vertexShader, this.shaderFiles.fragment, this.uniforms)
  }
  initMesh() {
      this.material = this.initMaterial(), this.geometry = new this.minigl.PlaneGeometry, this.mesh = new this.minigl.Mesh(this.geometry, this.material)
  }
  shouldSkipFrame(e) {
      if (!!window.document.hidden || !this.conf.playing) return true;
      this._fc = ((this._fc || 0) + 1) % (this.frameSkip || 2);
      return this._fc !== 0;
  }
  updateFrequency(e) {
      this.freqX += e, this.freqY += e
  }
  toggleColor(index) {
      this.activeColors[index] = 0 === this.activeColors[index] ? 1 : 0
  }
  showGradientLegend() {
      this.width > this.minWidth && (this.isGradientLegendVisible = !0, document.body.classList.add("isGradientLegendVisible"))
  }
  hideGradientLegend() {
      this.isGradientLegendVisible = !1, document.body.classList.remove("isGradientLegendVisible")
  }
  // Bild als Textur in den Shader (Ralph 12.11.: „können wir Grafiken IM Shader nutzen?“) – beim Laden auf ~Anzeigegröße verkleinert, OHNE Mipmaps
  // (Mipmaps: an Verzweigungen im Shader verschätzt sich die GPU mit der Stufe → feine helle Linie am Horizont, gemessen 12.11.)
  loadTextureUnit(unit, src, w, h) {   // Bild/Canvas auf Bild-Platz unit (1, 2 …) legen, auf w×h verkleinert, ohne Mipmaps (Shader-Labor) – setzt u_tex<unit>_ready
      const gl = this.minigl.gl, cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(src, 0, 0, w, h);
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
      const r = this.mesh && this.mesh.material.uniforms["u_tex" + unit + "_ready"]; if (r) r.value = 1;
  }
  loadTexture(url, size = 256) {
      const gl = this.minigl.gl, img = new Image(), root = document.documentElement;
      root.classList.remove("rct-shader-moon");
      img.onload = () => {
          if (!this.mesh) return;
          const cv = document.createElement("canvas"); cv.width = cv.height = size; cv.getContext("2d").drawImage(img, 0, 0, size, size);
          const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          this.mesh.material.uniforms.u_tex0_ready.value = 1; root.classList.add("rct-shader-moon");   // CSS-Mond (Rückfall ohne WebGL) ausblenden
      };
      const name = url.split("/").pop(); img.src = (window.RCT_TEX_URLS && window.RCT_TEX_URLS[name]) || url;   // RCT_TEX_URLS: Ersatz-URL je Dateiname (Shader-Labor unter file:// mit Data-URIs)
  }
  setMoon() {   // gleiche Lage/Größe wie der CSS-Mond (rct-layout.css body[data-theme=datenmeer]::after)
      const u = this.mesh && this.mesh.material.uniforms.u_moon; if (!u) return;
      const w = this.viewW || window.innerWidth, h = window.innerHeight, d = w <= 800 ? 0.22 * w : Math.min(0.12 * w, 200);
      const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rct-header-height")) || 64;
      const k = this.resScale || 1; u.value = [w - 0.04 * w - d / 2, hh + 26 + d / 2, d, h].map(v => v * k);   // resScale (Shader-Labor, halbe Auflösung): Mond-Lage mitskalieren, sonst liegt er außerhalb des Bildes – ohne Labor ×1
  }
  init() {
      this.initGradientColors(), this.initMesh(), this.resize(), requestAnimationFrame(this.animate), window.addEventListener("resize", this.resize);
      if (this.lineMode > 19.5 && this.lineMode < 21.5) this.loadTexture("/bundles/rct/img/theme-datenmeer-mond.avif", (this.viewW || window.innerWidth) <= 800 ? 128 : 256);   // Datenmeer: Mond im Shader, hinter den Wolken
  }
  /*
  * Waiting for the css variables to become available, usually on page load before we can continue.
  * Using default colors assigned below if no variables have been found after maxCssVarRetries
  */
  waitForCssVars() {
      if (this.computedCanvasStyle && -1 !== this.computedCanvasStyle.getPropertyValue("--gradient-color-1").indexOf("#")) this.init(), this.addIsLoadedClass();
      else {
          if (this.cssVarRetries += 1, this.cssVarRetries > this.maxCssVarRetries) {
              return this.sectionColors = [16711680, 16711680, 16711935, 65280, 255],void this.init();
          }
          requestAnimationFrame(() => this.waitForCssVars())
      }
  }
  /*
  * Initializes the four section colors by retrieving them from css variables.
  */
  initGradientColors() {
      this.sectionColors = ["--gradient-color-1", "--gradient-color-2", "--gradient-color-3", "--gradient-color-4"].map(cssPropertyName => {
          let hex = this.computedCanvasStyle.getPropertyValue(cssPropertyName).trim();
          //Check if shorthand hex value was used and double the length so the conversion in normalizeColor will work.
          if (4 === hex.length) {
              const hexTemp = hex.substr(1).split("").map(hexTemp => hexTemp + hexTemp).join("");
              hex = `#${hexTemp}`
          }
          return hex && `0x${hex.substr(1)}`
      }).filter(Boolean).map(normalizeColor)
  }
}