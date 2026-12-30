// espace.hpp — outils communs au décor et à l'énergie : bruits 2D, mini-rendu encré, rochers à facettes, tirages aléatoires.
#pragma once
#include "scene.hpp"

inline float lin1(float c) { return c <= .04045f ? c / 12.92f : std::pow((c + .055f) / 1.055f, 2.4f); }
inline V3 lin(V3 c) { return V3(lin1(c.x), lin1(c.y), lin1(c.z)); }
inline V3 hexl(uint32_t c) { return lin(hex(c)); } // couleur 0xRRGGBB → linéaire
inline float lum(V3 c) { return c.x * .2126f + c.y * .7152f + c.z * .0722f; }

// ── tirages reproductibles ──
struct Alea { uint32_t s; Alea(uint32_t g) : s(hachu(g * 2654435761u + 12345u) | 1u) {} float r() { s = hachu(s + 0x9e3779b9u); return (s & 0xffffff) / 16777216.f; } float e(float a, float b) { return a + (b - a) * r(); } float g() { return (r() + r() + r() + r() - 2) * 1.732f * .57735f * 1.0f; } V3 dir() { float z = e(-1, 1), a = e(0, 2 * PI), q = std::sqrt(std::max(0.f, 1 - z * z)); return V3(q * std::cos(a), q * std::sin(a), z); } };

// ── bruits 2D ──
inline float bruit2(V2 p) { float fx = std::floor(p.x), fy = std::floor(p.y); int X = (int)fx, Y = (int)fy; float x = p.x - fx, y = p.y - fy; x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); return mix(mix(hach(X, Y), hach(X + 1, Y), x), mix(hach(X, Y + 1), hach(X + 1, Y + 1), x), y); }
inline float fbm2(V2 p, int oct = 5, float gain = .5f) { float s = 0, a = 1, n = 0; for (int i = 0; i < oct; i++) { s += a * bruit2(p); n += a; a *= gain; p = V2(p.x * 1.62f - p.y * 1.21f + 11.3f, p.x * 1.21f + p.y * 1.62f + 5.7f); } return s / n; }
inline float worley(V2 p, V2 *cel = nullptr) { // distance au germe le plus proche (0..~1)
  int X = (int)std::floor(p.x), Y = (int)std::floor(p.y); float b = 9; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { V2 g(X + i + hach(X + i, Y + j, 11), Y + j + hach(X + i, Y + j, 23)); V2 d = g - p; float q = dot(d, d); if (q < b) { b = q; if (cel) *cel = V2((float)(X + i), (float)(Y + j)); } } return std::sqrt(b);
}
inline float bouffes(V2 p, int oct = 3) { float s = 0, a = 1, n = 0; for (int i = 0; i < oct; i++) { s += a * (1 - std::min(1.f, worley(p))); n += a; a *= .5f; p = V2(p.x * 1.7f - p.y * 1.1f + 4.1f, p.x * 1.1f + p.y * 1.7f + 8.3f); } return s / n; } // bosses de nuage

// ── mini-rendu encré ── f(px,py,ech&) → vrai si touché ; dessine dans dst (C=3 ou 4, linéaire prémultiplié)
struct Tache { V3 col, emi, enc, n; float z = 1e9f; int id = -1; float ep = 1; };
template <class F> void peindre(Couche &dst, float x0, float y0, float x1, float y1, int ss, float tSil, float tInt, float cosPli, F f, bool par = true) {
  float ech = dst.W / 1080.f; int X0 = std::max(0, (int)std::floor(x0 * ech) - 3), Y0 = std::max(0, (int)std::floor(y0 * ech) - 3), X1 = std::min(dst.W, (int)std::ceil(x1 * ech) + 3), Y1 = std::min(dst.H, (int)std::ceil(y1 * ech) + 3); int w = (X1 - X0) * ss, h = (Y1 - Y0) * ss; if (w <= 0 || h <= 0) return;
  float e = ech * ss; std::vector<Tache> T((size_t)w * h); std::vector<float> enc((size_t)w * h, 0); std::vector<V3> ce((size_t)w * h);
#pragma omp parallel for schedule(dynamic, 4) if (par)
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { Tache t; if (f((X0 * ss + x + .5f) / e, (Y0 * ss + y + .5f) / e, t)) { if (t.id < 0) t.id = 0; T[(size_t)y * w + x] = t; } else T[(size_t)y * w + x].id = -1; }
  auto spl = [&](int x, int y, float r, V3 c) { int R = (int)std::ceil(r + .5f); for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { int X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; float k = sat(r + .5f - std::sqrt((float)(i * i + j * j))); size_t q = (size_t)Y * w + X; if (k > enc[q]) enc[q] = k, ce[q] = c; } };
  for (int y = 0; y < h - 1; y++) for (int x = 0; x < w - 1; x++) { const Tache &a = T[(size_t)y * w + x]; const Tache *v[2] = {&T[(size_t)y * w + x + 1], &T[(size_t)(y + 1) * w + x]}; float q = 0; const Tache *cz = &a; for (int k = 0; k < 2; k++) { const Tache &b = *v[k]; if (a.id < 0 && b.id < 0) continue; const Tache *pr = a.z < b.z ? &a : &b; float g = 0; if (a.id < 0 || b.id < 0) g = tSil; else if (a.id != b.id) g = tSil * .85f; else if (dot(a.n, b.n) < cosPli) g = tInt; g *= pr->ep; if (g > q) q = g, cz = pr; } if (q > 0) { float px = (X0 * ss + x) / e, py = (Y0 * ss + y) / e; q *= mix(.6f, 1.35f, bruit2(V2(px * .06f, py * .06f))); spl(x, y, q * e * .5f, cz->enc); } }
#pragma omp parallel for if (par)
  for (int y = 0; y < Y1 - Y0; y++) for (int x = 0; x < X1 - X0; x++) { V3 c, em; float A = 0; for (int j = 0; j < ss; j++) for (int i = 0; i < ss; i++) { size_t k = (size_t)(y * ss + j) * w + x * ss + i; const Tache &t = T[k]; float a = t.id >= 0 ? 1 : 0; V3 q = t.col; float n = enc[k]; if (n > 0) { q = a > 0 ? mix(q, ce[k], n) : ce[k]; a = std::max(a, n); } c += q * a; A += a; if (t.id >= 0) em += t.emi * (1 - n); } float n = 1.f / (ss * ss); A *= n; if (A <= 0) continue; float *o = dst.at(x + X0, y + Y0); V3 r = V3(o[0], o[1], o[2]) * (1 - A) + (c + em) * n; o[0] = r.x; o[1] = r.y; o[2] = r.z; if (dst.C > 3) o[3] = 1 - (1 - o[3]) * (1 - A); }
}

// ── rochers : polyèdres convexes à facettes irrégulières ──
struct Roche { std::vector<V3> n; std::vector<float> d; };
inline Roche roche(uint32_t g, int np, V3 etire) {
  Roche r; Alea a(g); for (int i = 0; i < np; i++) { float z = 1 - 2 * (i + .5f) / np, q = std::sqrt(1 - z * z), t = i * 2.39996f + a.e(-.5f, .5f); V3 n = norm(V3(q * std::cos(t), q * std::sin(t), z) + a.dir() * .45f); V3 m = n / etire; float l = len(m); r.n.push_back(m / l); r.d.push_back(a.e(.70f, 1.f) / l); } return r;
}
// rayon parallèle à -z passant par (x,y) ; rend la facette, la profondeur et la proximité d'une arête
inline bool rayonRoche(const Roche &r, float x, float y, float &z, int &face, float &arete) {
  float lo = -1e9f, lo2 = -1e9f, hi = 1e9f; int f = -1; V3 o(x, y, 0); for (size_t i = 0; i < r.n.size(); i++) { float dn = r.n[i].z, q = r.d[i] - dot(r.n[i], o); if (std::fabs(dn) < 1e-5f) { if (q < 0) return false; continue; } float zz = q / dn; if (dn > 0) { if (zz < hi) { hi = zz; } } else if (zz > lo) lo = zz; }
  if (hi <= lo) return false; float b1 = 1e9f, b2 = 1e9f; for (size_t i = 0; i < r.n.size(); i++) if (r.n[i].z > 1e-5f) { float zz = (r.d[i] - dot(r.n[i], o)) / r.n[i].z; if (zz < b1) b2 = b1, b1 = zz, f = (int)i; else if (zz < b2) b2 = zz; } (void)lo2; z = b1; face = f; arete = b2 - b1; return true;
}
// Rocher éclairé par le choc (ton clair), avec un liseré coloré côté héros (cyan) et côté rival (cramoisi).
// pal : 0 = lune (lavande), 1 = basalte (bleu-violet sombre)
inline void dessinerRoche(Couche &D, V2 c, float r, uint32_t g, V2 choc, float zLum = .45f, int pal = 1, float encreK = 1, bool par = false) {
  Alea b(g); Roche R = roche(g, r > 45 ? 24 : r > 18 ? 17 : 11, V3(b.e(.62f, 1.15f), b.e(.55f, .95f), b.e(.6f, 1.f))); V2 vc = norm(choc - c); V3 Lc = norm(V3(vc.x, -vc.y, zLum)), Lh = norm(V3(-.70f, -.62f, .15f)), Lr = norm(V3(.62f, .74f, .15f)); float an = b.e(0, 6.28f), cs = std::cos(an), sn = std::sin(an), prox = std::exp(-len(choc - c) / 520.f), camp = sstep(-160, 160, (c.x - choc.x) * .42f - (c.y - choc.y) * .91f);
  V3 t0 = pal ? hexl(0x0f0a24) : hexl(0x171a46), t1 = pal ? hexl(0x201a44) : hexl(0x2c3074), t2 = pal ? hexl(0x3e3872) : hexl(0x5d65b0), t3 = pal ? hexl(0x7f79b8) : hexl(0x9ca5e0); V3 teinte = mix(hexl(0xb8f2ff), hexl(0xffc4d0), camp);
  peindre(D, c.x - r * 1.35f, c.y - r * 1.35f, c.x + r * 1.35f, c.y + r * 1.35f, 2, std::min(2.6f, .5f + r * .07f) * encreK, r > 22 ? .9f * encreK : 0.f, .93f, [&](float x, float y, Tache &t) {
    float X = (x - c.x) / r, Y = -(y - c.y) / r, z, ar; int f; if (!rayonRoche(R, X * cs - Y * sn, X * sn + Y * cs, z, f, ar)) return false; V3 n0 = R.n[f], n(n0.x * cs + n0.y * sn, -n0.x * sn + n0.y * cs, n0.z);
    float gr = bruit(V3(X * 5.f + g % 97, Y * 5.f, z * 5.f)) - .5f; float k = dot(n, Lc) + (r > 60 ? gr * .30f : 0.f) + .10f * (hach(f, g) - .5f); /* facettes franches ; le grain est réservé aux gros blocs */ V3 q = k > .66f ? mix(t3, teinte, .30f + .5f * prox) : k > .26f ? t2 : k > -.15f ? t1 : t0; float h = dot(n, Lh), rr = dot(n, Lr); if (k < .26f) { if (h > .52f) q = mix(q, hexl(0x1fa9d6), .55f * (1 - .6f * camp)); else if (rr > .52f) q = mix(q, hexl(0xd8306a), .60f * (.4f + .6f * camp)); }
    if (ar < .045f && k > .1f) q = mix(q, t3, .55f); q = q * (1 + 1.3f * prox * (k > .26f ? 1.f : .25f)); t.col = q; t.enc = hexl(0x0b0618); t.id = 0; t.n = n; t.z = -z; return true; }, par);
}
