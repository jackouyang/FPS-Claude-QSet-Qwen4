import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* GPU texture generator: one full-screen GLSL3 pass -> MRT (albedo,  */
/* normal, ORM).  Every set covers 3 m x 3 m, all noise tiles on [0,1]*/
/* ------------------------------------------------------------------ */

const VERT = `
precision highp float;
in vec3 position;
void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
precision highp int;

uniform int kind;
uniform vec3 tint;
uniform vec2 res;

layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;

const float TAU = 6.28318530718;

float h21(vec2 p){
  vec3 q = fract(p.xyx * vec3(443.8975, 441.4233, 437.1951));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}

float vn(vec2 p, vec2 per){
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = h21(mod(i, per));
  float b = h21(mod(i + vec2(1.0, 0.0), per));
  float c = h21(mod(i + vec2(0.0, 1.0), per));
  float d = h21(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p, vec2 per){
  float s = 0.0, a = 0.5, n = 0.0;
  for(int i = 0; i < 6; i++){
    s += a * vn(p, per);
    n += a;
    p *= 2.0; per *= 2.0; a *= 0.5;
  }
  return s / n;
}

float ridged(vec2 p, vec2 per){
  float s = 0.0, a = 0.5, n = 0.0;
  for(int i = 0; i < 6; i++){
    float v = vn(p, per);
    v = 1.0 - abs(2.0 * v - 1.0);
    s += a * v * v;
    n += a;
    p *= 2.0; per *= 2.0; a *= 0.5;
  }
  return s / n;
}

float worley(vec2 p, vec2 per){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d = 4.0;
  for(int y = -1; y <= 1; y++){
    for(int x = -1; x <= 1; x++){
      vec2 g = vec2(float(x), float(y));
      vec2 c = mod(i + g, per);
      vec2 o = vec2(h21(c), h21(c + 41.7));
      vec2 r = g + o - f;
      d = min(d, length(r));
    }
  }
  return d;
}

/* ---- 0 / 1 : concrete, concreteDark ------------------------------- */
void concreteS(vec2 uv, float dk, out vec3 alb, out float h, out float rough, out float metal){
  float n1 = fbm(uv * 6.0, vec2(6.0));
  float n2 = fbm(uv * 22.0, vec2(22.0));
  float base = mix(0.325, 0.175, dk);
  float g = base + (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.035;
  vec3 c = vec3(g * 1.05, g, g * 0.93);

  float fy = fract(uv.y * 2.0);
  float seam = smoothstep(0.014, 0.0, min(fy, 1.0 - fy));
  float fx = fract(uv.x);
  float vj = smoothstep(0.010, 0.0, min(fx, 1.0 - fx));

  vec2 tg = fract(uv * 2.0 + 0.5) - 0.5;
  float hole = smoothstep(0.013, 0.006, length(tg));

  float pore = smoothstep(0.16, 0.02, worley(uv * 80.0, vec2(80.0)));
  float cr = smoothstep(0.010, 0.0, abs(fbm(uv * 3.0, vec2(3.0)) - 0.5))
           * smoothstep(0.45, 0.70, fbm(uv * 2.0 + 7.0, vec2(2.0)));
  float st = smoothstep(0.52, 0.82, fbm(vec2(uv.x * 26.0, uv.y * 2.0), vec2(26.0, 2.0)));
  st *= 0.45 + 0.55 * fbm(uv * 1.5 + 3.0, vec2(1.5));
  float ef = smoothstep(0.60, 0.80, fbm(uv * 3.0 + 11.0, vec2(3.0)));
  float moss = smoothstep(0.58, 0.80, fbm(uv * 4.0 + 23.0, vec2(4.0))) * dk;

  c *= 1.0 - 0.32 * st;
  c = mix(c, vec3(0.50, 0.49, 0.46), 0.40 * ef * (1.0 - dk * 0.6));
  c = mix(c, vec3(0.09, 0.12, 0.06), 0.60 * moss);
  c *= 1.0 - 0.45 * cr;
  c *= 1.0 - 0.30 * seam - 0.22 * vj;
  c *= 1.0 - 0.45 * hole - 0.22 * pore;
  alb = clamp(c, 0.0, 1.0);

  h = 0.030 * n2 + 0.050 * (n1 - 0.5)
    - 0.55 * seam - 0.35 * vj - 0.70 * hole - 0.30 * cr - 0.12 * pore;

  rough = clamp(mix(0.70, 0.94, 0.55 * n1 + 0.45 * n2)
                - 0.16 * st - 0.10 * moss - 0.08 * ef, 0.55, 0.97);
  metal = 0.0;
}

/* ---- 2 : brick ----------------------------------------------------- */
void brickS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  vec2 p = uv * 3.0;
  float bw = 0.20, bh = 0.075;
  float row = floor(p.y / bh);
  float off = mod(row, 2.0) * bw * 0.5;
  float col = floor((p.x + off) / bw);
  float cx = mod(p.x + off, bw);
  float cy = mod(p.y, bh);
  float e = min(min(cx, bw - cx), min(cy, bh - cy));
  float mortar = 1.0 - smoothstep(0.004, 0.012, e);
  float bid = h21(vec2(mod(col, 15.0), mod(row, 40.0)));
  float bid2 = h21(vec2(mod(col, 15.0) + 5.0, mod(row, 40.0) + 9.0));

  vec3 bc = mix(vec3(0.300, 0.125, 0.085), vec3(0.360, 0.200, 0.120), bid);
  bc = mix(bc, vec3(0.200, 0.090, 0.070), bid2 * 0.55);
  bc *= 0.85 + 0.30 * fbm(uv * 40.0, vec2(40.0));
  vec3 mc = vec3(0.400, 0.385, 0.360) * (0.80 + 0.40 * fbm(uv * 60.0, vec2(60.0)));

  float soot = smoothstep(0.45, 0.85, fbm(uv * vec2(3.0, 2.0), vec2(3.0, 2.0)));
  float chip = smoothstep(0.62, 0.80, fbm(uv * 55.0, vec2(55.0))) * smoothstep(0.030, 0.0, e);

  vec3 c = mix(mc, bc, 1.0 - mortar);
  c *= 1.0 - 0.45 * soot;
  c = mix(c, mc * 0.90, chip);
  alb = clamp(c, 0.0, 1.0);

  h = mix(0.0, 0.35, 1.0 - mortar) - 0.10 * chip + 0.02 * fbm(uv * 90.0, vec2(90.0));
  rough = clamp(mix(0.95, 0.82, 1.0 - mortar) + 0.10 * soot, 0.60, 1.0);
  metal = 0.0;
}

/* ---- 3 : plaster over brick --------------------------------------- */
void plasterS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float pm = (fbm(uv * 2.5, vec2(2.5)) + 0.30 * fbm(uv * 8.0, vec2(8.0))) * 0.77;
  float peel = smoothstep(0.60, 0.66, pm);
  float lip = smoothstep(0.56, 0.60, pm) * (1.0 - smoothstep(0.60, 0.66, pm));

  vec3 pc = vec3(0.520, 0.505, 0.475) * (0.88 + 0.24 * fbm(uv * 12.0, vec2(12.0)));
  pc *= 1.0 - 0.25 * smoothstep(0.50, 0.90, fbm(uv * vec2(4.0, 2.0), vec2(4.0, 2.0)));
  float cr = smoothstep(0.008, 0.0, abs(fbm(uv * 4.0 + 3.0, vec2(4.0)) - 0.5));
  pc *= 1.0 - 0.35 * cr;

  vec3 ba; float bh, br, bm;
  brickS(uv, ba, bh, br, bm);

  alb = mix(pc, ba, peel);
  h = mix(0.25 + 0.05 * fbm(uv * 20.0, vec2(20.0)) - 0.20 * cr, bh * 0.60 - 0.05, peel) + 0.12 * lip;
  rough = mix(0.88, br, peel);
  metal = 0.0;
}

/* ---- 4 : corrugated cladding -------------------------------------- */
void corrugatedS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  vec2 m = uv * 3.0;
  float t = fract(uv.x * 20.0);
  float prof = pow(0.5 - 0.5 * cos(t * TAU), 0.65);

  vec2 cell = floor(m * 20.0);
  float facet = mix(.5, h21(cell), .22);
  float fedge = smoothstep(0.10, 0.0, worley(m * 20.0, vec2(20.0)));

  vec2 sm = vec2(mod(m.x, 0.30), mod(m.y, 1.50));
  sm = min(sm, vec2(0.30, 1.50) - sm);
  float screw = smoothstep(0.020, 0.007, length(sm));

  float below = mod(1.50 - m.y, 1.50);
  float colw = min(mod(m.x, 0.30), 0.30 - mod(m.x, 0.30));
  float bleed = smoothstep(0.75, 0.0, below)
              * smoothstep(0.090, 0.0, colw)
              * (0.35 + 0.65 * fbm(vec2(m.x * 9.0, m.y * 2.0), vec2(27.0, 6.0)));

  float rust = clamp(bleed * 1.20 + screw * 0.80
                   + smoothstep(0.72, 0.90, fbm(uv * 7.0, vec2(7.0))) * 0.50, 0.0, 1.0);

  vec3 galv = vec3(0.46, 0.47, 0.48) * (0.78 + 0.44 * facet);
  galv *= 1.0 - 0.18 * fedge;
  vec3 rc = mix(vec3(0.24, 0.09, 0.035), vec3(0.36, 0.16, 0.06), fbm(uv * 18.0, vec2(18.0)));

  alb = clamp(mix(galv, rc, rust), 0.0, 1.0);
  h = prof * 0.55 - 0.10 * screw - 0.03 * rust + 0.02 * facet;
  rough = clamp(mix(0.34 + 0.22 * facet, 0.88, rust), 0.20, 1.0);
  metal = 1.0 - rust;
}

/* ---- 5 : rust ------------------------------------------------------ */
void rustS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float n1 = fbm(uv * 6.0, vec2(6.0));
  float n2 = fbm(uv * 17.0, vec2(17.0));
  float fl = fbm(uv * 9.0, vec2(9.0));
  float stp = floor(fl * 5.0) / 5.0;

  vec3 c = mix(vec3(0.22, 0.08, 0.03), vec3(0.35, 0.15, 0.06), smoothstep(0.25, 0.75, n1));
  c = mix(c, vec3(0.40, 0.20, 0.09), smoothstep(0.55, 0.90, n2) * 0.60);
  c *= 0.78 + 0.44 * stp;
  c *= 1.0 - 0.45 * smoothstep(0.55, 0.90, fbm(uv * 3.0 + 5.0, vec2(3.0)));
  c *= 0.85 + 0.30 * n2;

  alb = clamp(c, 0.0, 1.0);
  h = 0.25 * stp + 0.12 * n2 - 0.10 * smoothstep(0.60, 0.90, fbm(uv * 12.0, vec2(12.0)));
  rough = clamp(0.80 + 0.20 * n2, 0.78, 1.0);
  metal = 0.04 + 0.08 * (1.0 - n1);
}

/* ---- 6 : painted metal (tinted) ----------------------------------- */
float chipAt(vec2 uv){
  float cm = fbm(uv * 7.0, vec2(7.0)) + 0.45 * fbm(uv * 21.0, vec2(21.0));
  return smoothstep(0.70, 0.76, cm);
}

void paintS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float t = fract(uv.x * 10.0);
  float prof = pow(0.5 - 0.5 * cos(t * TAU), 0.60);

  float chip = chipAt(uv);
  float drip = 0.0;
  for(int i = 1; i <= 4; i++){
    float fi = float(i);
    drip += chipAt(uv + vec2(0.0, fi * 0.012)) * (1.0 - 0.22 * fi);
  }
  drip = clamp(drip * 0.55, 0.0, 1.0);
  float wear = max(chip, drip);

  float grime = smoothstep(0.45, 0.85, fbm(uv * vec2(5.0, 3.0), vec2(5.0, 3.0)));
  vec3 pc = tint * (0.72 + 0.28 * fbm(uv * 4.0, vec2(4.0)));
  pc *= 1.0 - 0.30 * grime;
  vec3 rc = mix(vec3(0.26, 0.10, 0.04), vec3(0.36, 0.16, 0.06), fbm(uv * 16.0, vec2(16.0)));

  alb = clamp(mix(pc, rc, wear), 0.0, 1.0);
  h = prof * 0.45 - 0.06 * wear + 0.02 * fbm(uv * 30.0, vec2(30.0));
  rough = clamp(mix(0.38 + 0.18 * grime, 0.88, wear), 0.20, 1.0);
  metal = mix(0.06, 0.30, wear);
}

/* ---- 7 : steel ----------------------------------------------------- */
void steelS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float brush = fbm(vec2(uv.x * 5.0, uv.y * 260.0), vec2(5.0, 260.0));
  float fine = fbm(vec2(uv.x * 12.0, uv.y * 520.0), vec2(12.0, 520.0));
  float scr = smoothstep(0.012, 0.0, abs(fbm(uv * vec2(2.0, 26.0), vec2(2.0, 26.0)) - 0.5));
  float oil = smoothstep(0.52, 0.80, fbm(uv * 3.0 + 9.0, vec2(3.0)));
  float grime = smoothstep(0.45, 0.85, fbm(uv * 5.0 + 21.0, vec2(5.0)));

  float g = 0.45 + (brush - 0.5) * 0.10 + (fine - 0.5) * 0.05;
  vec3 c = vec3(g * 0.99, g, g * 1.03);
  c *= 1.0 - 0.35 * oil;
  c *= 1.0 - 0.30 * grime;
  c += 0.10 * scr;

  alb = clamp(c, 0.0, 1.0);
  h = 0.020 * (brush - 0.5) + 0.010 * (fine - 0.5) - 0.05 * scr;
  rough = clamp(0.30 + 0.22 * grime + 0.10 * (1.0 - brush) - 0.12 * oil + 0.15 * scr, 0.24, 0.62);
  metal = 1.0;
}

/* ---- 8 : dark steel, diamond plate -------------------------------- */
void steelDarkS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  vec2 p = uv * 3.0;
  vec2 r = vec2(p.x + p.y, p.x - p.y) / 0.06;
  vec2 f = abs(fract(r) - 0.5);
  float d = length(f * vec2(1.0, 2.4));
  float tread = smoothstep(0.46, 0.30, d);

  float wear = smoothstep(0.55, 0.85, fbm(uv * 6.0, vec2(6.0))) * tread
             + smoothstep(0.75, 0.95, fbm(uv * 40.0, vec2(40.0))) * 0.60;
  wear = clamp(wear, 0.0, 1.0);
  float grime = smoothstep(0.40, 0.80, fbm(uv * 4.0 + 13.0, vec2(4.0)));

  vec3 c = mix(vec3(0.075, 0.075, 0.080), vec3(0.340, 0.340, 0.350), wear);
  c *= 1.0 - 0.35 * grime;

  alb = clamp(c, 0.0, 1.0);
  h = 0.45 * tread + 0.02 * fbm(uv * 60.0, vec2(60.0));
  rough = clamp(mix(0.55, 0.30, wear) + 0.20 * grime, 0.25, 0.85);
  metal = 1.0;
}

/* ---- 9 : dirt / wet mud ------------------------------------------- */
void dirtS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float peb = smoothstep(0.30, 0.10, worley(uv * 60.0, vec2(60.0)));
  float peb2 = smoothstep(0.22, 0.06, worley(uv * 140.0, vec2(140.0)));
  float mud = fbm(uv * 5.0, vec2(5.0));
  float wet = smoothstep(0.45, 0.75, fbm(uv * 2.5 + 17.0, vec2(2.5)));

  vec3 c = mix(vec3(0.115, 0.088, 0.065), vec3(0.175, 0.140, 0.105), mud);
  vec3 pc = mix(vec3(0.200, 0.190, 0.175), vec3(0.300, 0.285, 0.260), h21(floor(uv * 60.0)));
  c = mix(c, pc, peb * 0.85);
  c = mix(c, pc * 0.80, peb2 * 0.50);
  c *= 1.0 - 0.35 * wet;

  alb = clamp(c, 0.0, 1.0);
  h = 0.30 * peb + 0.12 * peb2 + 0.05 * mud;
  rough = clamp(mix(0.92, 0.35, wet) - 0.10 * peb, 0.25, 0.98);
  metal = 0.0;
}

/* ---- 10 : wood planks --------------------------------------------- */
void woodS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  vec2 m = uv * 3.0;
  float pw = 0.25;
  float pi = floor(m.y / pw);
  float py = mod(m.y, pw);
  float gap = smoothstep(0.006, 0.0, min(py, pw - py));
  float pv = h21(vec2(pi, 3.0));

  float grain = fbm(vec2(m.x * 2.0, m.y * 24.0), vec2(6.0, 72.0));
  float rings = 0.5 + 0.5 * sin(m.y * TAU * 3.0 + grain * 5.0);
  float knot = smoothstep(0.18, 0.0, worley(m * 3.0, vec2(9.0, 9.0)) * 0.5);

  vec3 c = mix(vec3(0.235, 0.185, 0.135), vec3(0.330, 0.270, 0.200), pv);
  c *= 0.80 + 0.35 * grain;
  c *= 0.90 + 0.18 * rings;
  c = mix(c, c * 0.55, knot * 0.70);
  c *= 1.0 - 0.30 * smoothstep(0.50, 0.90, fbm(uv * 3.0 + 5.0, vec2(3.0)));
  c = mix(c, vec3(0.060), gap);

  alb = clamp(c, 0.0, 1.0);
  h = 0.25 + 0.06 * grain - 0.60 * gap - 0.05 * knot;
  rough = clamp(0.72 + 0.22 * grain - 0.15 * gap, 0.45, 0.98);
  metal = 0.0;
}

/* ---- 11 : cloth ---------------------------------------------------- */
void clothS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  vec2 g = uv * 150.0;
  vec2 gi = floor(g);
  vec2 gf = fract(g);
  float over = mod(gi.x + gi.y, 2.0);
  float weave = mix(0.5 + 0.5 * sin(gf.x * TAU), 0.5 + 0.5 * sin(gf.y * TAU), over);

  float grime = smoothstep(0.40, 0.85, fbm(uv * 4.0, vec2(4.0)));
  float stain = smoothstep(0.55, 0.85, fbm(uv * 2.0 + 11.0, vec2(2.0)));
  float fray = smoothstep(0.70, 0.90, fbm(uv * 30.0, vec2(30.0)));

  vec3 c = mix(vec3(0.340, 0.325, 0.300), vec3(0.460, 0.440, 0.400), weave);
  c *= 0.80 + 0.35 * grime;
  c = mix(c, c * vec3(0.75, 0.70, 0.60), stain * 0.60);
  c *= 1.0 - 0.25 * fray;

  alb = clamp(c, 0.0, 1.0);
  h = 0.10 * weave + 0.03 * fray;
  rough = clamp(0.86 + 0.10 * grime - 0.05 * fray, 0.70, 1.0);
  metal = 0.0;
}

/* ---- 12 : rubber --------------------------------------------------- */
void rubberS(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  float g1 = fbm(uv * 40.0, vec2(40.0));
  float g2 = fbm(uv * 120.0, vec2(120.0));
  float cr = smoothstep(0.010, 0.0, abs(fbm(uv * 5.0 + 4.0, vec2(5.0)) - 0.5));
  float cr2 = smoothstep(0.014, 0.0, abs(ridged(uv * 3.0, vec2(3.0)) - 0.55));

  float g = 0.055 + 0.030 * g1 + 0.015 * g2;
  vec3 c = vec3(g, g, g * 1.05);
  c *= 1.0 - 0.55 * cr - 0.35 * cr2;

  alb = clamp(c, 0.0, 1.0);
  h = 0.020 * g2 - 0.25 * cr - 0.15 * cr2;
  rough = clamp(0.62 + 0.28 * g1 - 0.15 * cr, 0.45, 0.95);
  metal = 0.0;
}

void surf(vec2 uv, out vec3 alb, out float h, out float rough, out float metal){
  if(kind == 0) concreteS(uv, 0.0, alb, h, rough, metal);
  else if(kind == 1) concreteS(uv, 1.0, alb, h, rough, metal);
  else if(kind == 2) brickS(uv, alb, h, rough, metal);
  else if(kind == 3) plasterS(uv, alb, h, rough, metal);
  else if(kind == 4) corrugatedS(uv, alb, h, rough, metal);
  else if(kind == 5) rustS(uv, alb, h, rough, metal);
  else if(kind == 6) paintS(uv, alb, h, rough, metal);
  else if(kind == 7) steelS(uv, alb, h, rough, metal);
  else if(kind == 8) steelDarkS(uv, alb, h, rough, metal);
  else if(kind == 9) dirtS(uv, alb, h, rough, metal);
  else if(kind == 10) woodS(uv, alb, h, rough, metal);
  else if(kind == 11) clothS(uv, alb, h, rough, metal);
  else rubberS(uv, alb, h, rough, metal);
}

void main(){
  vec3 alb; float h0, r0, m0; surf(gl_FragCoord.xy / res, alb, h0, r0, m0);
  oAlb = vec4(clamp(alb, 0.0, 1.0), 1.0); oNrm = vec4(h0, r0, m0, 1.0);
}
`;
const FRAG2 = `precision highp float;uniform sampler2D tA,tH;uniform vec2 res;layout(location=0) out vec4 oAlb;layout(location=1) out vec4 oNrm;layout(location=2) out vec4 oOrm;
float H(vec2 u){return texture(tH,fract(u)).r;}
void main(){vec2 uv=gl_FragCoord.xy/res,p=1./res;vec4 h=texture(tH,uv);float s=res.x/1024.;
vec2 g=vec2(H(uv-vec2(p.x,0.))-H(uv+vec2(p.x,0.)),H(uv-vec2(0.,p.y))-H(uv+vec2(0.,p.y)))*s;
float lo=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=sqrt(float(i)+1.)*.0045;lo+=H(uv+vec2(cos(a),sin(a))*r);}lo/=16.;
float ao=clamp(1.-max(0.,lo-h.r)*2.6,.25,1.);
oAlb=vec4(texture(tA,uv).rgb*mix(.7,1.,ao),1.);oNrm=vec4(normalize(vec3(g*4.5,1.))*.5+.5,1.);oOrm=vec4(ao,clamp(h.g,.04,1.),clamp(h.b,0.,1.),1.);}`;


/* ------------------------------------------------------------------ */

const SETS = [
  ['concrete', 0, null],
  ['concreteDark', 1, null],
  ['brick', 2, null],
  ['plaster', 3, null],
  ['corrugated', 4, null],
  ['rust', 5, null],
  ['paintRed', 6, [0.33, 0.045, 0.03]],
  ['paintBlue', 6, [0.04, 0.10, 0.17]],
  ['paintYellow', 6, [0.50, 0.27, 0.04]],
  ['paintGreen', 6, [0.07, 0.13, 0.09]],
  ['steel', 7, null],
  ['steelDark', 8, null],
  ['dirt', 9, null],
  ['wood', 10, null],
  ['cloth', 11, null],
  ['rubber', 12, null]
];

const V_HEAD = 'varying vec3 vWP;\n';
const V_BODY = [
  '#include <begin_vertex>',
  'vec4 bwp = vec4( transformed, 1.0 );',
  '#ifdef USE_INSTANCING',
  'bwp = instanceMatrix * bwp;',
  '#endif',
  'vWP = ( modelMatrix * bwp ).xyz;'
].join('\n');

const F_HEAD = V_HEAD + `
float bHash( vec3 p ){
  p = fract( p * 0.3183099 + vec3( 0.11, 0.17, 0.23 ) );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float bNoise( vec3 p ){
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( bHash( i ), bHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
         mix( bHash( i + vec3( 0.0, 1.0, 0.0 ) ), bHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
    mix( mix( bHash( i + vec3( 0.0, 0.0, 1.0 ) ), bHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
         mix( bHash( i + vec3( 0.0, 1.0, 1.0 ) ), bHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ),
    f.z );
}
`;

const F_COLOR = [
  '#include <color_fragment>',
  'float bN = bNoise( vWP * 0.13 ) * 0.62 + bNoise( vWP * 0.47 ) * 0.38;',
  'diffuseColor.rgb *= mix( 0.72, 1.12, bN );',
  'float bWet = smoothstep( 0.9, 0.0, vWP.y );',
  'diffuseColor.rgb *= mix( 1.0, 0.62, bWet );'
].join('\n');

const F_ROUGH = [
  '#include <roughnessmap_fragment>',
  'roughnessFactor *= mix( 1.0, 0.45, bWet );'
].join('\n');

function breakup(mat){
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = V_HEAD + shader.vertexShader.replace('#include <begin_vertex>', V_BODY);
    shader.fragmentShader = F_HEAD + shader.fragmentShader
      .replace('#include <color_fragment>', F_COLOR)
      .replace('#include <roughnessmap_fragment>', F_ROUGH);
  };
}

export function createMaterials(renderer, quality){
  const size = quality > 0 ? 1024 : 512;

  const rts = SETS.map(() => new THREE.WebGLRenderTarget(size, size, {
    count: 3, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    stencilBuffer: false,
    samples: 0
  }));

  const gen = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      kind: { value: 0 },
      tint: { value: new THREE.Vector3(1, 1, 1) },
      res: { value: new THREE.Vector2(size, size) }
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo, gen);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const cam = new THREE.Camera();

  const prevRT = renderer.getRenderTarget();
  const tmp = new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, depthBuffer: false });
  const gen2 = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG2, depthTest: false, depthWrite: false, uniforms: { tA: { value: tmp.textures[0] }, tH: { value: tmp.textures[1] }, res: gen.uniforms.res } });
  for(let i = 0; i < SETS.length; i++){
    mesh.material = gen; renderer.setRenderTarget(tmp);
    gen.uniforms.kind.value = SETS[i][1];
    const t = SETS[i][2];
    gen.uniforms.tint.value.set(t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1);
    renderer.render(scene, cam);
    mesh.material = gen2; renderer.setRenderTarget(rts[i]); renderer.render(scene, cam);
  }
  renderer.setRenderTarget(prevRT);
  scene.remove(mesh);
  geo.dispose();
  gen.dispose(); gen2.dispose(); tmp.dispose();

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const src = rts.flatMap(r => r.textures);
  const allTex = [];

  function cfg(t){
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / 3, 1 / 3);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    t.colorSpace = THREE.NoColorSpace;

    allTex.push(t);
    return t;
  }

  const mats = {};

  function mk(name, kind){
    const m = new THREE.MeshStandardMaterial({
      map: cfg(src[kind * 3]),
      normalMap: cfg(src[kind * 3 + 1]),
      roughnessMap: cfg(src[kind * 3 + 2]),
      metalnessMap: cfg(src[kind * 3 + 2]),
      aoMap: cfg(src[kind * 3 + 2]),
      vertexColors: true,
      roughness: 1.0,
      metalness: 1.0,
      aoMapIntensity: 1.0,
      envMapIntensity: 1.0
    });
    m.normalScale = new THREE.Vector2(1, 1);
    m.name = name;
    breakup(m);
    mats[name] = m;
    return m;
  }

  for(let i = 0; i < SETS.length; i++) mk(SETS[i][0], i);

  mats.glass = new THREE.MeshStandardMaterial({
    name: 'glass',
    color: 0x8fa3a8,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.1,
    envMapIntensity: 1.6,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  mats.lampOn = new THREE.MeshStandardMaterial({
    name: 'lampOn',
    color: 0x241a12,
    emissive: 0xffc078,
    emissiveIntensity: 9,
    roughness: 0.35,
    metalness: 0.0
  });

  mats.lampRed = new THREE.MeshStandardMaterial({
    name: 'lampRed',
    color: 0x24100c,
    emissive: 0xff2a12,
    emissiveIntensity: 6,
    roughness: 0.35,
    metalness: 0.0
  });

  mats.dispose = () => {
    for(const k in mats){
      const v = mats[k];
      if(v && v.isMaterial) v.dispose();
    }
    for(let i = 0; i < allTex.length; i++) allTex[i].dispose();
    rts.forEach(r => r.dispose());
  };

  return mats;
}
