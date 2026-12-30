// moteur.hpp — petit moteur de rendu « anime » écrit de zéro.
// Volumes en SDF (fonctions de distance) + maillages paramétriques, ombrage par aplats (cel-shading),
// liseré d'aura et encrage automatique. Aucune image, aucun modèle 3D importé : tout est calculé.
//
// Repère monde : x = droite de l'image, y = haut, z = VERS la caméra. Unité = 1 mètre.
// Coordonnées image « de référence » : 1080 x 1920 (origine en haut à gauche), quelle que soit la taille rendue.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <vector>
#include <omp.h>
#include <zlib.h>

// ───────────────────────────── maths ─────────────────────────────
constexpr float PI = 3.14159265f;
struct V2 { float x = 0, y = 0; V2() {} V2(float a, float b) : x(a), y(b) {} };
struct V3 {
  float x = 0, y = 0, z = 0;
  V3() {}
  V3(float a) : x(a), y(a), z(a) {}
  V3(float a, float b, float c) : x(a), y(b), z(c) {}
};
inline V2 operator+(V2 a, V2 b) { return {a.x + b.x, a.y + b.y}; }
inline V2 operator-(V2 a, V2 b) { return {a.x - b.x, a.y - b.y}; }
inline V2 operator*(V2 a, float s) { return {a.x * s, a.y * s}; }
inline float dot(V2 a, V2 b) { return a.x * b.x + a.y * b.y; }
inline float len(V2 a) { return std::sqrt(dot(a, a)); }
inline V2 norm(V2 a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V2(1, 0); }
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator-(V3 a) { return {-a.x, -a.y, -a.z}; }
inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline V3 operator*(float s, V3 a) { return a * s; }
inline V3 operator/(V3 a, float s) { return a * (1.f / s); }
inline V3 operator/(V3 a, V3 b) { return {a.x / b.x, a.y / b.y, a.z / b.z}; }
inline V3 &operator+=(V3 &a, V3 b) { a = a + b; return a; }
inline V3 &operator*=(V3 &a, float s) { a = a * s; return a; }
inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len2(V3 a) { return dot(a, a); }
inline float len(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 norm(V3 a) { float l = len(a); return l > 1e-12f ? a / l : V3(0, 1, 0); }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline V3 mix(V3 a, V3 b, float t) { return a + (b - a) * t; }
inline float clampf(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
inline float sat(float x) { return clampf(x, 0, 1); }
inline float sstep(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float sgn(float x) { return x < 0 ? -1.f : 1.f; }
inline V3 vabs(V3 a) { return {std::fabs(a.x), std::fabs(a.y), std::fabs(a.z)}; }
inline V3 vmax(V3 a, V3 b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
inline V3 vmin(V3 a, V3 b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
// couleur « peinte » (sRGB 0..1) depuis 0xRRGGBB
inline V3 hex(uint32_t c) { return V3(((c >> 16) & 255) / 255.f, ((c >> 8) & 255) / 255.f, (c & 255) / 255.f); }
inline V3 rotAxe(V3 p, V3 a, float ang) { // rotation de p autour de l'axe unitaire a
  float c = std::cos(ang), s = std::sin(ang);
  return p * c + cross(a, p) * s + a * (dot(a, p) * (1 - c));
}

// Repère orthonormé local. Pour une tête : z = avant (regard), y = haut, x = gauche DU personnage.
struct Repere {
  V3 o, x{1, 0, 0}, y{0, 1, 0}, z{0, 0, 1};
  V3 loc(V3 p) const { V3 q = p - o; return {dot(q, x), dot(q, y), dot(q, z)}; }   // monde → local
  V3 dirLoc(V3 d) const { return {dot(d, x), dot(d, y), dot(d, z)}; }
  V3 mon(V3 q) const { return o + x * q.x + y * q.y + z * q.z; }                   // local → monde
  V3 dirMon(V3 d) const { return x * d.x + y * d.y + z * d.z; }
};
inline Repere repere(V3 o, V3 avant, V3 haut) { // z = avant exact, y ≈ haut
  Repere r; r.o = o; r.z = norm(avant); r.x = norm(cross(haut, r.z)); r.y = cross(r.z, r.x); return r;
}

// ───────────────────────────── bruit ─────────────────────────────
inline uint32_t hachu(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
inline float hach(int a, int b = 0, int c = 0) { return (hachu((uint32_t)a * 73856093u ^ (uint32_t)b * 19349663u ^ (uint32_t)c * 83492791u) & 0xffffff) / 16777216.f; }
inline float bruit(V3 p) { // bruit de valeur 3D, 0..1
  float fx = std::floor(p.x), fy = std::floor(p.y), fz = std::floor(p.z);
  int X = (int)fx, Y = (int)fy, Z = (int)fz;
  float x = p.x - fx, y = p.y - fy, z = p.z - fz;
  x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); z = z * z * z * (z * (z * 6 - 15) + 10);
  float a = mix(mix(hach(X, Y, Z), hach(X + 1, Y, Z), x), mix(hach(X, Y + 1, Z), hach(X + 1, Y + 1, Z), x), y);
  float b = mix(mix(hach(X, Y, Z + 1), hach(X + 1, Y, Z + 1), x), mix(hach(X, Y + 1, Z + 1), hach(X + 1, Y + 1, Z + 1), x), y);
  return mix(a, b, z);
}
inline float fbm(V3 p, int oct = 5, float gain = 0.5f, float lac = 2.03f) { // 0..1
  float s = 0, a = 1, n = 0;
  for (int i = 0; i < oct; i++) { s += a * bruit(p); n += a; a *= gain; p = p * lac + V3(17.1f, 3.7f, 9.2f); }
  return s / n;
}

// ───────────────────────────── SDF 3D ─────────────────────────────
inline float smin(float a, float b, float k) { float h = std::max(k - std::fabs(a - b), 0.f) / k; return std::min(a, b) - h * h * k * 0.25f; }
inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
inline float sdSph(V3 p, V3 c, float r) { return len(p - c) - r; }
inline float sdEll(V3 q, V3 r) { // q déjà en local (centre à l'origine), r = demi-axes
  float k0 = len(q / r), k1 = len(q / (r * r));
  return k1 > 1e-9f ? k0 * (k0 - 1) / k1 : -std::min(r.x, std::min(r.y, r.z));
}
inline float sdCaps(V3 p, V3 a, V3 b, float r) { V3 pa = p - a, ba = b - a; float h = sat(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * h) - r; }
inline float sdCone2(V3 p, V3 a, V3 b, float r1, float r2) { // capsule à deux rayons (membre)
  V3 ba = b - a; float l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  V3 pa = p - a; float y = dot(pa, ba), z = y - l2; float x2 = len2(pa * l2 - ba * y), y2 = y * y * l2, z2 = z * z * l2;
  float k = sgn(rr) * rr * rr * x2;
  if (sgn(z) * a2 * z2 > k) return std::sqrt(x2 + z2) * il2 - r2;
  if (sgn(y) * a2 * y2 < k) return std::sqrt(x2 + y2) * il2 - r1;
  return (std::sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
inline float sdMembre(V3 p, V3 a, V3 b, float r1, float r2, V3 cote, float plat) { // idem, section ovale : aplati selon « cote » (plat<1 = plus fin)
  V3 ax = norm(b - a), c = norm(cote - ax * dot(cote, ax)); float u = dot(p - a, c);
  V3 q = p + c * (u * (1 / plat - 1)); return sdCone2(q, a, b, r1, r2) * std::min(1.f, plat);
}
inline float sdBox(V3 q, V3 b) { V3 d = vabs(q) - b; return len(vmax(d, V3(0))) + std::min(std::max(d.x, std::max(d.y, d.z)), 0.f); }
inline float sdRBox(V3 q, V3 b, float r) { return sdBox(q, b - V3(r)) - r; }
inline float sdTore(V3 q, float R, float r) { float l = std::sqrt(q.x * q.x + q.z * q.z) - R; return std::sqrt(l * l + q.y * q.y) - r; } // axe y
inline float sdCyl(V3 p, V3 a, V3 b, float r) {
  V3 ba = b - a, pa = p - a; float baba = dot(ba, ba), paba = dot(pa, ba);
  float x = len(pa * baba - ba * paba) - r * baba, y = std::fabs(paba - baba * .5f) - baba * .5f, x2 = x * x, y2 = y * y * baba;
  float d = (std::max(x, y) < 0) ? -std::min(x2, y2) : ((x > 0 ? x2 : 0) + (y > 0 ? y2 : 0));
  return sgn(d) * std::sqrt(std::fabs(d)) / baba;
}
inline float sdPlan(V3 p, V3 o, V3 n) { return dot(p - o, n); } // négatif du côté opposé à n
inline float coque(float d, float ep) { return std::fabs(d) - ep; }

// ───────────────────────────── SDF 2D (yeux, bouche, motifs peints) ─────────────────────────────
inline float sdPoly2(V2 p, const V2 *v, int n) { // polygone quelconque, négatif à l'intérieur
  float d = dot(p - v[0], p - v[0]), s = 1;
  for (int i = 0, j = n - 1; i < n; j = i, i++) {
    V2 e = v[j] - v[i], w = p - v[i]; V2 b = w - e * sat(dot(w, e) / dot(e, e)); d = std::min(d, dot(b, b));
    bool c1 = p.y >= v[i].y, c2 = p.y < v[j].y, c3 = e.x * w.y > e.y * w.x;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * std::sqrt(d);
}
inline float sdPoly2(V2 p, const std::vector<V2> &v) { return sdPoly2(p, v.data(), (int)v.size()); }
inline V2 bez2(V2 A, V2 B, V2 C, float t) { return A * ((1 - t) * (1 - t)) + B * (2 * t * (1 - t)) + C * (t * t); }
inline float sdBez2(V2 p, V2 A, V2 B, V2 C, float &tm) { // distance à une courbe quadratique + paramètre
  float best = 1e9f; tm = 0;
  for (int i = 0; i <= 12; i++) { float t = i / 12.f; V2 q = bez2(A, B, C, t) - p; float d = dot(q, q); if (d < best) best = d, tm = t; }
  for (int k = 0; k < 3; k++) { // Newton
    V2 q = bez2(A, B, C, tm) - p, d1 = (B - A) * (2 * (1 - tm)) + (C - B) * (2 * tm), d2 = (C - B * 2 + A) * 2;
    float g = dot(q, d1), h = dot(d1, d1) + dot(q, d2); if (std::fabs(h) < 1e-12f) break; tm = sat(tm - g / h);
  }
  return len(bez2(A, B, C, tm) - p);
}
// trait à la plume : épaisseur w0 → w1 → w2 le long de la courbe ; négatif à l'intérieur
inline float trait2(V2 p, V2 A, V2 B, V2 C, float w0, float w1, float w2) {
  float t, d = sdBez2(p, A, B, C, t); return d - 0.5f * (w0 * (1 - t) * (1 - t) + w1 * 2 * t * (1 - t) + w2 * t * t);
}
inline float sdEll2(V2 p, V2 c, V2 r) { V2 q = p - c; float k0 = std::sqrt(q.x * q.x / (r.x * r.x) + q.y * q.y / (r.y * r.y)), k1 = std::sqrt(q.x * q.x / (r.x * r.x * r.x * r.x) + q.y * q.y / (r.y * r.y * r.y * r.y)); return k1 > 1e-9f ? k0 * (k0 - 1) / k1 : -std::min(r.x, r.y); }
inline float dans(float d, float flou = 0.0004f) { return sat(0.5f - d / flou); } // SDF → couverture 0..1

// ───────────────────────────── courbes ─────────────────────────────
inline V3 bez(V3 A, V3 B, V3 C, V3 D, float t) { float s = 1 - t; return A * (s * s * s) + B * (3 * s * s * t) + C * (3 * s * t * t) + D * (t * t * t); }
struct Courbe { // Catmull-Rom passant par tous les points, t ∈ [0,1]
  std::vector<V3> p;
  Courbe() {}
  Courbe(std::initializer_list<V3> l) : p(l) {}
  Courbe(std::vector<V3> l) : p(std::move(l)) {}
  V3 at(float t) const {
    int n = (int)p.size() - 1; if (n < 1) return p.empty() ? V3() : p[0];
    float f = sat(t) * n; int i = std::min((int)f, n - 1); f -= i;
    V3 b = p[i], c = p[i + 1], a = i > 0 ? p[i - 1] : b * 2 - c, d = i + 2 <= n ? p[i + 2] : c * 2 - b;
    return (b * 2 + (c - a) * f + (a * 2 - b * 5 + c * 4 - d) * (f * f) + (b * 3 - a - c * 3 + d) * (f * f * f)) * .5f;
  }
  V3 tan(float t) const { float e = 0.002f; return norm(at(std::min(1.f, t + e)) - at(std::max(0.f, t - e))); }
};

// ───────────────────────────── maillages + BVH ─────────────────────────────
struct Maillage {
  struct T { int a, b, c; short mat, part, dos; }; // dos = matière de la face arrière (-1 = même matière)
  struct Nd { V3 mn, mx; int g, d; };              // feuille : g = ~début, d = nombre ; sinon enfants g et d
  std::vector<V3> P, N; std::vector<V2> UV; std::vector<T> tri; std::vector<Nd> nd; std::vector<int> ord;

  int som(V3 p, V3 n, V2 uv) { P.push_back(p); N.push_back(n); UV.push_back(uv); return (int)P.size() - 1; }
  // Surface paramétrique S(u,v), u,v ∈ [0,1]. L'endroit est le côté de dS/du × dS/dv.
  void surface(const std::function<V3(float, float)> &S, int nu, int nv, int mat, int part, int matDos = -1) {
    int b = (int)P.size();
    for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) {
      float u = i / (float)nu, v = j / (float)nv, e = 1e-3f;
      V3 du = S(std::min(1.f, u + e), v) - S(std::max(0.f, u - e), v), dv = S(u, std::min(1.f, v + e)) - S(u, std::max(0.f, v - e));
      som(S(u, v), norm(cross(du, dv)), V2(u, v));
    }
    for (int j = 0; j < nv; j++) for (int i = 0; i < nu; i++) {
      int a = b + j * (nu + 1) + i, c = a + nu + 1;
      tri.push_back({a, a + 1, c + 1, (short)mat, (short)part, (short)matDos}); tri.push_back({a, c + 1, c, (short)mat, (short)part, (short)matDos});
    }
  }
  // Tube le long d'une courbe, rayon(t). uv = (tour, longueur)
  void tuyau(const Courbe &c, const std::function<float(float)> &rayon, int n, int m, int mat, int part) {
    int b = (int)P.size(); V3 X = norm(cross(c.tan(0), std::fabs(c.tan(0).y) < .9f ? V3(0, 1, 0) : V3(1, 0, 0)));
    for (int j = 0; j <= m; j++) {
      float t = j / (float)m; V3 T = c.tan(t); X = norm(X - T * dot(X, T)); V3 Y = cross(T, X); V3 o = c.at(t); float r = rayon(t);
      float dr = (rayon(std::min(1.f, t + .01f)) - rayon(std::max(0.f, t - .01f))) / std::max(1e-5f, len(c.at(std::min(1.f, t + .01f)) - c.at(std::max(0.f, t - .01f))));
      for (int i = 0; i <= n; i++) { float a = 2 * PI * i / n; V3 d = X * std::cos(a) + Y * std::sin(a); som(o + d * r, norm(d - T * dr), V2(i / (float)n, t)); }
    }
    for (int j = 0; j < m; j++) for (int i = 0; i < n; i++) {
      int a = b + j * (n + 1) + i, k = a + n + 1;
      tri.push_back({a, a + 1, k + 1, (short)mat, (short)part, -1}); tri.push_back({a, k + 1, k, (short)mat, (short)part, -1});
    }
  }
  // Mèche de cheveux (ou pointe, flamme, lame) : section en losange, arête vive au milieu → deux tons par mèche.
  // cote = direction de la largeur à la racine ; arete ∈ [-1,1] décale l'arête ; profil(t) = largeur relative.
  // uv.x = 0..1 en travers de la face avant (0.5 = arête) ; uv.y = 0 racine → 1 pointe.
  void meche(V3 A, V3 B, V3 C, V3 D, float larg, float ep, V3 cote, int mat, int part, float arete = 0.f,
             std::function<float(float)> profil = nullptr, float vrille = 0.f, int m = 28) {
    if (!profil) profil = [](float t) { return (0.72f + 0.28f * sstep(0, .22f, t)) * std::pow(std::max(0.f, 1 - t), 0.72f); };
    V3 X = cote; std::vector<V3> g(m + 1), a(m + 1), d(m + 1), r(m + 1);
    for (int j = 0; j <= m; j++) {
      float t = j / (float)m, e = .004f; V3 o = bez(A, B, C, D, t), T = norm(bez(A, B, C, D, std::min(1.f, t + e)) - bez(A, B, C, D, std::max(0.f, t - e)));
      X = norm(X - T * dot(X, T)); V3 Xr = rotAxe(X, T, vrille * t), Y = cross(T, Xr); float w = larg * profil(t), h = ep * profil(t);
      g[j] = o - Xr * w; d[j] = o + Xr * w; a[j] = o + Xr * (w * arete) + Y * h; r[j] = o - Y * (h * .7f);
    }
    auto bande = [&](std::vector<V3> &p, std::vector<V3> &q, float u0, float u1) {
      int b = (int)P.size();
      for (int j = 0; j <= m; j++) {
        int j0 = std::max(0, j - 1), j1 = std::min(m, j + 1); if (j == m) j0 = m - 2, j1 = m - 1;
        V3 n = norm(cross(q[std::min(j, m - 1)] - p[std::min(j, m - 1)], p[j1] - p[j0])); som(p[j], n, V2(u0, j / (float)m)); som(q[j], n, V2(u1, j / (float)m));
      }
      for (int j = 0; j < m; j++) { int k = b + 2 * j; tri.push_back({k, k + 1, k + 3, (short)mat, (short)part, -1}); tri.push_back({k, k + 3, k + 2, (short)mat, (short)part, -1}); }
    };
    bande(g, a, 0, .5f); bande(a, d, .5f, 1); bande(d, r, 1, .5f); bande(r, g, .5f, 0);
  }
  // Plaque : polygone 2D (dans le plan x,y du repère, sens trigo) extrudé vers z avec biseau. Normales franches.
  void plaque(const Repere &R, const std::vector<V2> &poly, float ep, float biseau, int mat, int part, int matBiseau = -1) {
    int n = (int)poly.size(); V2 c; for (auto &q : poly) c = c + q * (1.f / n);
    std::vector<V2> in(n);
    for (int i = 0; i < n; i++) { // décalage intérieur
      V2 a = poly[(i + n - 1) % n], b = poly[i], d = poly[(i + 1) % n]; V2 e1 = norm(b - a), e2 = norm(d - b); V2 n1(-e1.y, e1.x), n2(-e2.y, e2.x);
      V2 m = norm(n1 + n2); float k = biseau / std::max(.35f, dot(m, n1)); in[i] = b + m * k;
    }
    auto pt = [&](V2 q, float z) { return R.mon(V3(q.x, q.y, z)); };
    auto quad = [&](V3 a, V3 b, V3 e, V3 f, int mt) { V3 nn = norm(cross(b - a, e - a)); int k = som(a, nn, V2(0, 0)); som(b, nn, V2(1, 0)); som(e, nn, V2(1, 1)); som(f, nn, V2(0, 1)); tri.push_back({k, k + 1, k + 2, (short)mt, (short)part, -1}); tri.push_back({k, k + 2, k + 3, (short)mt, (short)part, -1}); };
    int mb = matBiseau < 0 ? mat : matBiseau;
    for (int i = 0; i < n; i++) {
      int j = (i + 1) % n; quad(pt(poly[i], 0), pt(poly[j], 0), pt(poly[j], ep - biseau), pt(poly[i], ep - biseau), mb);
      quad(pt(poly[i], ep - biseau), pt(poly[j], ep - biseau), pt(in[j], ep), pt(in[i], ep), mb);
      V3 a = pt(c, ep), b = pt(in[i], ep), d = pt(in[j], ep); int k = som(a, R.z, V2(c.x, c.y)); som(b, R.z, V2(in[i].x, in[i].y)); som(d, R.z, V2(in[j].x, in[j].y)); tri.push_back({k, k + 1, k + 2, (short)mat, (short)part, -1});
      a = pt(c, 0); b = pt(poly[j], 0); d = pt(poly[i], 0); k = som(a, -R.z, V2()); som(b, -R.z, V2()); som(d, -R.z, V2()); tri.push_back({k, k + 1, k + 2, (short)mb, (short)part, -1});
    }
  }
  void construire() {
    nd.clear(); int n = (int)tri.size(); ord.resize(n); for (int i = 0; i < n; i++) ord[i] = i; if (!n) return;
    std::vector<V3> mn(n), mx(n), ce(n);
    for (int i = 0; i < n; i++) { V3 a = P[tri[i].a], b = P[tri[i].b], c = P[tri[i].c]; mn[i] = vmin(a, vmin(b, c)); mx[i] = vmax(a, vmax(b, c)); ce[i] = (mn[i] + mx[i]) * .5f; }
    std::function<int(int, int)> rec = [&](int s, int e) -> int {
      int id = (int)nd.size(); nd.push_back({}); V3 a(1e9f), b(-1e9f), ca(1e9f), cb(-1e9f);
      for (int i = s; i < e; i++) { int k = ord[i]; a = vmin(a, mn[k]); b = vmax(b, mx[k]); ca = vmin(ca, ce[k]); cb = vmax(cb, ce[k]); }
      nd[id].mn = a - V3(1e-5f); nd[id].mx = b + V3(1e-5f); V3 ext = cb - ca; int ax = ext.x > ext.y ? (ext.x > ext.z ? 0 : 2) : (ext.y > ext.z ? 1 : 2);
      auto comp = [&](V3 v) { return ax == 0 ? v.x : (ax == 1 ? v.y : v.z); };
      if (e - s <= 4 || comp(ext) < 1e-9f) { nd[id].g = ~s; nd[id].d = e - s; return id; }
      const int B = 12; int cnt[B] = {0}; V3 bmn[B], bmx[B]; for (int i = 0; i < B; i++) bmn[i] = V3(1e9f), bmx[i] = V3(-1e9f);
      float o = comp(ca), k = B * .9999f / comp(ext); auto bin = [&](int t) { return std::min(B - 1, std::max(0, (int)((comp(ce[t]) - o) * k))); };
      for (int i = s; i < e; i++) { int t = ord[i], q = bin(t); cnt[q]++; bmn[q] = vmin(bmn[q], mn[t]); bmx[q] = vmax(bmx[q], mx[t]); }
      auto aire = [](V3 a, V3 b) { V3 d = b - a; return d.x < 0 ? 0.f : d.x * d.y + d.y * d.z + d.z * d.x; };
      float best = 1e30f; int bs = -1;
      for (int c = 1; c < B; c++) { V3 l0(1e9f), l1(-1e9f), r0(1e9f), r1(-1e9f); int nl = 0, nr = 0; for (int i = 0; i < c; i++) nl += cnt[i], l0 = vmin(l0, bmn[i]), l1 = vmax(l1, bmx[i]); for (int i = c; i < B; i++) nr += cnt[i], r0 = vmin(r0, bmn[i]), r1 = vmax(r1, bmx[i]); if (!nl || !nr) continue; float co = nl * aire(l0, l1) + nr * aire(r0, r1); if (co < best) best = co, bs = c; }
      int m = bs < 0 ? (s + e) / 2 : (int)(std::partition(ord.begin() + s, ord.begin() + e, [&](int t) { return bin(t) < bs; }) - ord.begin());
      if (m <= s || m >= e) m = (s + e) / 2;
      int g = rec(s, m), d = rec(m, e); nd[id].g = g; nd[id].d = d; return id;
    };
    rec(0, n);
  }
  static bool boite(const Nd &n, V3 o, V3 inv, float tmax, float &t0) {
    float a = (n.mn.x - o.x) * inv.x, b = (n.mx.x - o.x) * inv.x; float lo = std::min(a, b), hi = std::max(a, b);
    a = (n.mn.y - o.y) * inv.y; b = (n.mx.y - o.y) * inv.y; lo = std::max(lo, std::min(a, b)); hi = std::min(hi, std::max(a, b));
    a = (n.mn.z - o.z) * inv.z; b = (n.mx.z - o.z) * inv.z; lo = std::max(lo, std::min(a, b)); hi = std::min(hi, std::max(a, b));
    t0 = lo; return hi >= std::max(lo, 0.f) && lo < tmax;
  }
  // rayon le plus proche ; si « ignore » est fourni, saute les triangles pour lesquels ignore(part) est vrai
  bool rayon(V3 o, V3 d, float &tmax, int &id, float &bu, float &bv, bool nimporte = false, const std::function<bool(int)> *ignore = nullptr) const {
    if (nd.empty()) return false; auto iv = [](float x) { return 1.f / (std::fabs(x) < 1e-9f ? (x < 0 ? -1e-9f : 1e-9f) : x); };
    V3 inv(iv(d.x), iv(d.y), iv(d.z)); int pile[64], sp = 0; float t0; bool ok = false; if (!boite(nd[0], o, inv, tmax, t0)) return false; pile[sp++] = 0;
    while (sp) {
      const Nd &n = nd[pile[--sp]]; float q; if (!boite(n, o, inv, tmax, q)) continue;
      if (n.g < 0) {
        for (int i = ~n.g, e = i + n.d; i < e; i++) {
          const T &t = tri[ord[i]]; V3 A = P[t.a], e1 = P[t.b] - A, e2 = P[t.c] - A, h = cross(d, e2); float a = dot(e1, h); if (std::fabs(a) < 1e-14f) continue;
          float f = 1 / a; V3 s = o - A; float u = f * dot(s, h); if (u < -1e-4f || u > 1.0001f) continue; V3 qq = cross(s, e1); float v = f * dot(d, qq); if (v < -1e-4f || u + v > 1.0001f) continue;
          float tt = f * dot(e2, qq); if (tt > 1e-5f && tt < tmax) { if (ignore && (*ignore)(t.part)) continue; tmax = tt; id = ord[i]; bu = u; bv = v; ok = true; if (nimporte) return true; }
        }
      } else { float a, b; bool ha = boite(nd[n.g], o, inv, tmax, a), hb = boite(nd[n.d], o, inv, tmax, b); if (ha && hb) { if (a < b) pile[sp++] = n.d, pile[sp++] = n.g; else pile[sp++] = n.g, pile[sp++] = n.d; } else if (ha) pile[sp++] = n.g; else if (hb) pile[sp++] = n.d; }
    }
    return ok;
  }
};

// ───────────────────────────── caméra ─────────────────────────────
struct Camera {
  V3 pos, cible, haut{0, 1, 0}; float fov = 50; // fov vertical en degrés, image 9:16
  V3 X, Y, Z; float k = 1;
  void prep() { Z = norm(cible - pos); X = norm(cross(Z, haut)); Y = cross(X, Z); k = std::tan(fov * PI / 360); }
  V3 rayon(float px, float py) const { return norm(Z + X * ((px - 540) / 960 * k) + Y * ((960 - py) / 960 * k)); } // px,py en référence 1080x1920
  V3 proj(V3 p) const { V3 q = p - pos; float z = dot(q, Z); return V3(540 + dot(q, X) / (z * k) * 960, 960 - dot(q, Y) / (z * k) * 960, z); }
  float pxParMetre(float z) const { return 960 / (z * k); } // px de référence par mètre à la profondeur z
};

// ───────────────────────────── matière, éclairage, personnage ─────────────────────────────
struct Mat {
  V3 base{.8f, .8f, .8f};      // ton éclairé
  V3 ombre{.45f, .42f, .55f};  // ton d'ombre
  V3 ombre2{.25f, .22f, .36f}; // ombre profonde (creux, dos)
  V3 reflet{1, 1, 1};          // couleur du reflet
  V3 encre{.07f, .05f, .12f};  // couleur du trait
  V3 emission{0, 0, 0};        // lumière propre (yeux, veines d'énergie…), en linéaire, peut dépasser 1
  float seuil = .10f;          // bascule lumière/ombre (N·L)
  float seuil2 = -.10f;        // bascule ombre/ombre profonde (N·remplissage)
  float spec = 0;              // taille du reflet net (0 = aucun, .02 petit, .2 large)
  float metal = 0;             // 1 = métal : bandes de réflexion franches
  float rim = 1;               // force du liseré d'aura
  float trait = 0;             // 1 = encre peinte directement ici (rides, coutures, bouche…)
  float epais = 1;             // épaisseur des traits autour de cette matière
  float eclat = 1;             // sensibilité à la surexposition près de l'impact
  bool sansPortee = false;     // vrai = ignore les ombres portées
};
inline Mat matiere3(uint32_t base, uint32_t ombre, uint32_t ombre2, uint32_t encre = 0x140d20) { Mat m; m.base = hex(base); m.ombre = hex(ombre); m.ombre2 = hex(ombre2); m.encre = hex(encre); return m; }

struct Res { float d = 1e9f; int mat = 0, part = 0; bool ombre = false; // ombre = vrai quand on lance un rayon d'ombre
  void u(float dd, int m, int p) { if (dd < d) d = dd, mat = m, part = p; } };

struct Impact { V3 p, n, v; float t = 0; int mat = 0, part = 0; V2 uv; bool maille = false, dos = false; V3 nOmb; }; // nOmb = normale utilisée pour l'ombrage (modifiable dans matiere())

struct Eclairage {
  V3 cle;                              // position de la lumière principale (l'impact)
  V3 teinteCle{1, 1, 1};               // multiplie le ton éclairé
  V3 teinteOmbre{1, 1, 1};             // multiplie les tons d'ombre
  V3 dirRemplissage{-.3f, .5f, .8f};   // direction vers la lumière douce qui sépare ombre et ombre profonde
  V3 dirAura{-.6f, -.3f, -.6f};        // direction d'où vient le liseré (aura derrière le personnage)
  V3 aura{.3f, .9f, 1};                // couleur du liseré
  float rimPx = 6;                     // largeur du liseré (px de référence)
  V3 centreEclat; float rEclat = .35f, forceEclat = .8f; V3 teinteEclat{1, 1, 1}; // surexposition autour du choc
  float traitSil = 3.0f, traitPart = 1.8f, traitPli = 1.2f; // épaisseur des traits (px de référence)
};

struct Perso {
  Maillage mesh; Eclairage ecl; V3 bmin{-3, -3, -3}, bmax{3, 3, 3}; // boîte englobante
  float pas = .85f;       // facteur de prudence de la marche (baisser si trous ou artefacts)
  float pliAngle = 38;    // angle (degrés) au-delà duquel une arête vive est encrée
  float pliProf = .012f;  // saut de profondeur (m) au-delà duquel on encre une occlusion dans une même pièce
  virtual void sdf(V3 p, Res &r) const = 0;             // r.u(distance, matière, pièce)
  virtual void matiere(Impact &h, Mat &m) const = 0;    // couleurs peintes au point touché
  virtual bool sansOmbrePortee(int part) const { (void)part; return false; } // pièces (maillage) qui ne projettent pas d'ombre
  virtual ~Perso() {}
};

// ───────────────────────────── images et couches ─────────────────────────────
inline void ecrirePNG(const std::string &f, int W, int H, const std::vector<uint8_t> &px, int nc) { // nc = 3 ou 4
  std::vector<uint8_t> raw((size_t)H * (W * nc + 1)); for (int y = 0; y < H; y++) { raw[(size_t)y * (W * nc + 1)] = 0; std::memcpy(&raw[(size_t)y * (W * nc + 1) + 1], &px[(size_t)y * W * nc], W * nc); }
  uLongf n = compressBound(raw.size()); std::vector<uint8_t> z(n); compress2(z.data(), &n, raw.data(), raw.size(), 4);
  FILE *o = fopen(f.c_str(), "wb"); if (!o) { fprintf(stderr, "impossible d'écrire %s\n", f.c_str()); exit(1); }
  auto u32 = [](uint8_t *b, uint32_t v) { b[0] = v >> 24; b[1] = v >> 16; b[2] = v >> 8; b[3] = v; };
  auto chunk = [&](const char *t, const uint8_t *d, size_t l) { uint8_t b[4]; u32(b, l); fwrite(b, 1, 4, o); std::vector<uint8_t> c(4 + l); std::memcpy(c.data(), t, 4); if (l) std::memcpy(c.data() + 4, d, l); fwrite(c.data(), 1, c.size(), o); u32(b, crc32(0, c.data(), c.size())); fwrite(b, 1, 4, o); };
  const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10}; fwrite(sig, 1, 8, o); uint8_t h[13]; u32(h, W); u32(h + 4, H); h[8] = 8; h[9] = nc == 4 ? 6 : 2; h[10] = h[11] = h[12] = 0;
  chunk("IHDR", h, 13); chunk("IDAT", z.data(), n); chunk("IEND", nullptr, 0); fclose(o);
}
// Couche flottante (.lay) : W,H,C puis W*H*C float32 entrelacés. Personnages : C=8 → R,G,B (peint sRGB, NON prémultiplié), A, émission R,G,B (linéaire, prémultipliée), profondeur (m, 1e9 = vide)
struct Couche {
  int W = 0, H = 0, C = 0; std::vector<float> v;
  Couche() {}
  Couche(int w, int h, int c, float x = 0) : W(w), H(h), C(c), v((size_t)w * h * c, x) {}
  float *at(int x, int y) { return &v[((size_t)y * W + x) * C]; }
  const float *at(int x, int y) const { return &v[((size_t)y * W + x) * C]; }
  void lin(float x, float y, float *o) const { // lecture bilinéaire, en pixels de la couche
    x = clampf(x - .5f, 0, W - 1.001f); y = clampf(y - .5f, 0, H - 1.001f); int X = (int)x, Y = (int)y; float fx = x - X, fy = y - Y; int X1 = std::min(W - 1, X + 1), Y1 = std::min(H - 1, Y + 1);
    const float *a = at(X, Y), *b = at(X1, Y), *c = at(X, Y1), *d = at(X1, Y1); for (int i = 0; i < C; i++) o[i] = mix(mix(a[i], b[i], fx), mix(c[i], d[i], fx), fy);
  }
  bool sauver(const std::string &f) const { FILE *o = fopen(f.c_str(), "wb"); if (!o) return false; int h[4] = {0x3159414c, W, H, C}; fwrite(h, 4, 4, o); fwrite(v.data(), 4, v.size(), o); fclose(o); return true; }
  bool lire(const std::string &f) { FILE *o = fopen(f.c_str(), "rb"); if (!o) return false; int h[4]; if (fread(h, 4, 4, o) != 4 || h[0] != 0x3159414c) { fclose(o); return false; } W = h[1]; H = h[2]; C = h[3]; v.resize((size_t)W * H * C); size_t n = fread(v.data(), 4, v.size(), o); fclose(o); return n == v.size(); }
};

// ───────────────────────────── rendu d'un personnage ─────────────────────────────
struct Options { int w = 540, ss = 2; float cx = 0, cy = 0, cw = 1080, ch = 1920; bool ombres = true; std::string mode = "final"; };
struct Ech { float t = 1e9f; V3 n; V3 col, emi, enc; float rimF = 0, seuilAura = 0; short part = -1, mat = 0; float trait = 0, epais = 1, lum = 0; };

struct Rendu {
  const Perso &P; const Camera &C; Options o; int W, H, SW, SH; float ech; std::vector<Ech> e;
  Rendu(const Perso &p, const Camera &c, Options op) : P(p), C(c), o(op) {
    float s = o.w / o.cw; W = o.w; H = (int)std::lround(o.ch * s); SW = W * o.ss; SH = H * o.ss; ech = s * o.ss;
  }
  float carte(V3 p) const { Res r; P.sdf(p, r); return r.d; }
  V3 normale(V3 p, float h) const {
    const V3 a(1, -1, -1), b(-1, -1, 1), c(-1, 1, -1), d(1, 1, 1);
    return norm(a * carte(p + a * h) + b * carte(p + b * h) + c * carte(p + c * h) + d * carte(p + d * h));
  }
  bool boite(V3 q, V3 d, float &t0, float &t1) const {
    t0 = 0; t1 = 1e9f; const float *Q = &q.x, *D = &d.x, *A = &P.bmin.x, *B = &P.bmax.x;
    for (int i = 0; i < 3; i++) { float iv = 1 / (std::fabs(D[i]) < 1e-9f ? 1e-9f : D[i]), a = (A[i] - Q[i]) * iv, b = (B[i] - Q[i]) * iv; t0 = std::max(t0, std::min(a, b)); t1 = std::min(t1, std::max(a, b)); }
    return t1 > t0;
  }
  bool lancer(V3 q, V3 d, Impact &h) const {
    float t0, t1; float tm = 1e9f; int id = -1; float bu = 0, bv = 0; if (boite(q, d, t0, t1)) { tm = t1; }
    else return false;
    float tMesh = tm; bool hm = P.mesh.rayon(q, d, tMesh, id, bu, bv); float t = t0, lim = hm ? tMesh : t1; bool hs = false; Res r; float px = C.k / 960 / ech; // taille d'un échantillon à 1 m
    for (int i = 0; i < 220 && t < lim; i++) { r = Res(); P.sdf(q + d * t, r); float eps = std::max(1.5e-4f, px * t * .35f); if (r.d < eps) { hs = true; break; } t += std::max(r.d * P.pas, eps * .5f); }
    if (hs) { h.t = t; h.p = q + d * t; h.n = normale(h.p, std::max(4e-4f, px * t * .7f)); h.mat = r.mat; h.part = r.part; h.maille = false; h.dos = false; }
    else if (hm) {
      const auto &T = P.mesh.tri[id]; float w = 1 - bu - bv; h.t = tMesh; h.p = q + d * tMesh; h.n = norm(P.mesh.N[T.a] * w + P.mesh.N[T.b] * bu + P.mesh.N[T.c] * bv);
      V2 a = P.mesh.UV[T.a], b = P.mesh.UV[T.b], c = P.mesh.UV[T.c]; h.uv = a * w + b * bu + c * bv; V3 g = cross(P.mesh.P[T.b] - P.mesh.P[T.a], P.mesh.P[T.c] - P.mesh.P[T.a]);
      h.dos = dot(g, d) > 0; h.mat = (h.dos && T.dos >= 0) ? T.dos : T.mat; h.part = T.part; h.maille = true; if (h.dos) h.n = -h.n;
    } else return false;
    h.v = -d; if (dot(h.n, h.v) < 0.02f) h.n = norm(h.n + h.v * (0.02f - dot(h.n, h.v))); h.nOmb = h.n; return true;
  }
  bool ombre(V3 p, V3 L, float dist) const {
    std::function<bool(int)> ig = [&](int part) { return P.sansOmbrePortee(part); }; float tm = dist; int id; float a, b; if (P.mesh.rayon(p, L, tm, id, a, b, true, &ig)) return true;
    float t = .012f; for (int i = 0; i < 70 && t < dist; i++) { Res r; r.ombre = true; P.sdf(p + L * t, r); if (r.d < 6e-4f) return true; t += std::max(r.d * P.pas, .003f); } return false;
  }
  float occlusion(V3 p, V3 n) const { float s = 0, w = 1; for (int i = 1; i <= 4; i++) { float h = .012f * i * i * .55f + .006f; Res r; P.sdf(p + n * h, r); s += w * sat((h - r.d) / h); w *= .72f; } return sat(1 - s * .42f); }

  void tracer() {
    e.assign((size_t)SW * SH, Ech()); const Eclairage &K = P.ecl; V3 fill = norm(K.dirRemplissage), dA = norm(K.dirAura);
#pragma omp parallel for schedule(dynamic, 4)
    for (int y = 0; y < SH; y++) for (int x = 0; x < SW; x++) {
      float px = o.cx + (x + .5f) / ech, py = o.cy + (y + .5f) / ech; V3 d = C.rayon(px, py); Impact h; if (!lancer(C.pos, d, h)) continue;
      Ech &s = e[(size_t)y * SW + x]; Mat m; P.matiere(h, m); s.t = h.t; s.n = h.n; s.part = h.part; s.mat = h.mat; s.enc = m.encre; s.epais = m.epais; s.trait = m.trait; s.emi = m.emission;
      if (o.mode == "parts") { int q = h.part * 37 + h.mat * 11; V3 c(.35f + .6f * hach(q, 1), .35f + .6f * hach(q, 2), .35f + .6f * hach(q, 3)); s.col = c * (.6f + .4f * sat(dot(h.n, norm(V3(-.3f, .6f, .7f))))); s.emi = V3(0); continue; }
      if (o.mode == "normales") { s.col = h.nOmb * .5f + V3(.5f); s.emi = V3(0); s.trait = 0; continue; }
      if (o.mode == "argile") { float l = sat(dot(h.n, norm(V3(-.4f, .7f, .6f)))) * .75f + .2f * sat(h.n.z) + .1f; s.col = V3(l) * mix(.6f, 1.f, occlusion(h.p, h.n)); s.emi = V3(0); s.trait = 0; continue; }
      V3 L = K.cle - h.p; float D = len(L); L = L / D; float nl = dot(h.nOmb, L); bool lit = nl > m.seuil; if (lit && o.ombres && !m.sansPortee) lit = !ombre(h.p + h.n * .004f, L, D);
      float ao = occlusion(h.p, h.n); bool prof = dot(h.nOmb, fill) < m.seuil2 || ao < .42f; if (ao < .22f) lit = false;
      V3 c = lit ? m.base * K.teinteCle : (prof ? m.ombre2 : m.ombre) * K.teinteOmbre;
      if (m.metal > 0) { // métal anime : bandes franches selon la réflexion
        V3 R = h.nOmb * (2 * dot(h.nOmb, h.v)) - h.v; float q = R.y * .8f + R.x * .25f; V3 mc = q > .62f ? m.reflet : q > .18f ? m.base : q > -.12f ? m.ombre : q > -.5f ? m.ombre2 : m.ombre; if (!lit) mc = mc * V3(.62f, .6f, .72f); c = mix(c, mc * (lit ? K.teinteCle : K.teinteOmbre), m.metal);
      }
      if (m.spec > 0 && lit) { V3 Hh = norm(L + h.v); if (dot(h.nOmb, Hh) > 1 - m.spec * .25f) c = m.reflet; }
      float ec = K.forceEclat * m.eclat * std::exp(-len2(h.p - K.centreEclat) / (K.rEclat * K.rEclat)); if (nl < -.2f) ec *= .35f; c = mix(c, K.teinteEclat, sat(ec));
      s.col = c; s.lum = lit ? 1 : 0; s.rimF = m.rim; s.seuilAura = dot(h.n, dA);
    }
    if (o.mode == "final") { // liseré d'aura, largeur constante à l'écran
      float r = K.rimPx * ech; std::vector<V3> add((size_t)SW * SH);
#pragma omp parallel for schedule(dynamic, 8)
      for (int y = 0; y < SH; y++) for (int x = 0; x < SW; x++) {
        const Ech &s = e[(size_t)y * SW + x]; if (s.part < 0 || s.rimF <= 0) continue; V2 q(dot(s.n, C.X), -dot(s.n, C.Y)); float l = len(q); if (l < .15f) continue; q = q * (1 / l);
        float w = sstep(-.05f, .35f, s.seuilAura); if (w <= 0) continue; bool bord = false; for (int k = 1; k <= 3 && !bord; k++) { int X = x + (int)std::lround(q.x * r * w * k / 3), Y = y + (int)std::lround(q.y * r * w * k / 3); if (X < 0 || Y < 0 || X >= SW || Y >= SH) break; const Ech &b = e[(size_t)Y * SW + X]; if (b.part < 0 || b.t > s.t + .10f) bord = true; }
        if (bord) add[(size_t)y * SW + x] = V3(s.rimF);
      }
      for (size_t i = 0; i < e.size(); i++) if (add[i].x > 0) e[i].col = mix(e[i].col, K.aura, sat(add[i].x * .92f));
    }
  }
  // renvoie la couche finale W x H x 8
  Couche encrer() {
    const Eclairage &K = P.ecl; size_t N = (size_t)SW * SH; std::vector<float> encre(N, 0); std::vector<V3> cenc(N); float cosPli = std::cos(P.pliAngle * PI / 180);
    struct Pt { int x, y; float w; V3 c; }; std::vector<Pt> pts; bool traits = o.mode != "normales" && o.mode != "sanstrait";
    if (traits)
#pragma omp parallel
    {
      std::vector<Pt> loc;
#pragma omp for schedule(dynamic, 16) nowait
      for (int y = 0; y < SH - 1; y++) for (int x = 0; x < SW - 1; x++) {
        size_t i = (size_t)y * SW + x; const Ech &a = e[i]; const size_t vo[3] = {i + 1, i + SW, i + SW + 1}; float w = 0; const Ech *cz = &a; bool interne = true;
        for (int k = 0; k < 3; k++) {
          const Ech &b = e[vo[k]]; if (a.part < 0 && b.part < 0) continue; const Ech *pr = a.t < b.t ? &a : &b; float q = 0;
          if (a.part < 0 || b.part < 0) q = K.traitSil, interne = false;
          else if (a.part != b.part) { float dz = std::fabs(a.t - b.t); q = mix(K.traitPart, K.traitSil * .9f, sat(dz / .12f)); }
          else {
            float px = C.k / 960 / ech * a.t, dz = std::fabs(a.t - b.t); float pente = std::max(std::fabs(dot(a.n, C.Z)), .12f); if (dz > P.pliProf + px * 3 / pente) q = K.traitPart; else if (dot(a.n, b.n) < cosPli) q = K.traitPli;
          }
          q *= pr->epais; if (q > w) w = q, cz = pr;
        }
        if (w > 0) { float px = o.cx + x / ech, py = o.cy + y / ech; w *= mix(.72f, 1.28f, bruit(V3(px * .035f, py * .035f, 3.3f))) * (interne && cz->lum > .5f ? .82f : 1.08f); loc.push_back({x, y, w * ech * .5f, cz->enc}); }
      }
#pragma omp critical
      pts.insert(pts.end(), loc.begin(), loc.end());
    }
    { // supprime les points d'encre isolés (bruit numérique) : on ne garde que les groupes assez longs pour être un vrai trait
      std::vector<int> ou(N, -1), pile; std::vector<char> vu(pts.size(), 0), garde(pts.size(), 0); for (size_t i = 0; i < pts.size(); i++) ou[(size_t)pts[i].y * SW + pts[i].x] = (int)i; size_t mini = (size_t)std::max(3.f, 3.f * ech);
      for (size_t i = 0; i < pts.size(); i++) { if (vu[i]) continue; pile.assign(1, (int)i); vu[i] = 1; for (size_t k = 0; k < pile.size(); k++) for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) { int X = pts[pile[k]].x + dx, Y = pts[pile[k]].y + dy; if (X < 0 || Y < 0 || X >= SW || Y >= SH) continue; int j = ou[(size_t)Y * SW + X]; if (j >= 0 && !vu[j]) vu[j] = 1, pile.push_back(j); } if (pile.size() >= mini) for (int k : pile) garde[k] = 1; }
      size_t n = 0; for (size_t i = 0; i < pts.size(); i++) if (garde[i]) pts[n++] = pts[i]; pts.resize(n);
    }
    for (auto &p : pts) { int R = (int)std::ceil(p.w + .5f); for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) { int X = p.x + dx, Y = p.y + dy; if (X < 0 || Y < 0 || X >= SW || Y >= SH) continue; float c = sat(p.w + .5f - std::sqrt((float)(dx * dx + dy * dy))); size_t k = (size_t)Y * SW + X; if (c > encre[k]) encre[k] = c, cenc[k] = p.c; } }
    Couche L(W, H, 8);
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      V3 c, em; float A = 0, z = 1e9f; for (int j = 0; j < o.ss; j++) for (int i = 0; i < o.ss; i++) {
        size_t k = (size_t)(y * o.ss + j) * SW + x * o.ss + i; const Ech &s = e[k]; float a = s.part >= 0 ? 1 : 0; V3 q = s.col; if (a > 0 && s.trait > 0) q = mix(q, s.enc, sat(s.trait)); float t = encre[k]; if (t > 0) { q = a > 0 ? mix(q, cenc[k], t) : cenc[k]; a = std::max(a, t); }
        c += q * a; A += a; em += s.emi * (1 - t) * (s.part >= 0 ? 1.f : 0.f); z = std::min(z, s.t);
      }
      float n = 1.f / (o.ss * o.ss); float *p = L.at(x, y); V3 q = A > 0 ? c / A : V3(0); p[0] = q.x; p[1] = q.y; p[2] = q.z; p[3] = A * n; p[4] = em.x * n; p[5] = em.y * n; p[6] = em.z * n; p[7] = z;
    }
    return L;
  }
};

// Aperçu PNG d'une couche personnage. fond : "damier", "scene" (dégradé espace) ou RRGGBB ; "" = transparent
inline void apercu(const Couche &L, const std::string &f, const std::string &fond) {
  bool tr = fond.empty(); int nc = tr ? 4 : 3; std::vector<uint8_t> px((size_t)L.W * L.H * nc); V3 uni = (!tr && fond != "damier" && fond != "scene") ? hex((uint32_t)strtoul(fond.c_str(), nullptr, 16)) : V3(.1f);
  for (int y = 0; y < L.H; y++) for (int x = 0; x < L.W; x++) {
    const float *p = L.at(x, y); V3 c(p[0], p[1], p[2]), em(p[4], p[5], p[6]); float a = p[3]; V3 b = uni; if (fond == "damier") b = V3(((x / 12 + y / 12) & 1) ? .32f : .38f); if (fond == "scene") b = mix(hex(0x3a1140), hex(0x0d2a52), y / (float)L.H);
    auto k = [&](float q, float e) { return (uint8_t)std::lround(255 * sat(std::pow(std::pow(std::max(q, 0.f), 2.2f) + e, 1 / 2.2f))); };
    uint8_t *o = &px[((size_t)y * L.W + x) * nc]; if (tr) { o[0] = k(c.x, em.x); o[1] = k(c.y, em.y); o[2] = k(c.z, em.z); o[3] = (uint8_t)std::lround(255 * sat(a)); } else { V3 q = mix(b, c, a); o[0] = k(q.x, em.x); o[1] = k(q.y, em.y); o[2] = k(q.z, em.z); }
  }
  ecrirePNG(f, L.W, L.H, px, nc);
}

// Ligne de commande commune à tous les personnages :
//   -o sortie.png   -w largeur (px pour la zone cadrée)   -crop x y l h (en référence 1080x1920)   -ss n   -lay couche.lay
//   -mode final|argile|parts|normales|sanstrait   -fond damier|scene|RRGGBB|"" (transparent)   -sansombre
//   -orbite az el  -cible x y z  -dist d  -fov f  (vue libre pour vérifier le modelé ; l'image finale n'utilise QUE la caméra de la scène)
//   -sonde x y  (affiche position monde, pièce, matière sous un point de l'image de référence)
inline int lancer(int ac, char **av, const Perso &P, Camera C) {
  Options o; std::string out = "sortie.png", lay, fond = "scene"; bool orb = false, sonde = false; float az = 0, el = 0, dist = 1, fov = 30, sx = 0, sy = 0; V3 cible;
  for (int i = 1; i < ac; i++) {
    std::string a = av[i]; auto f = [&]() { return (float)atof(av[++i]); };
    if (a == "-o") out = av[++i]; else if (a == "-w") o.w = atoi(av[++i]); else if (a == "-ss") o.ss = atoi(av[++i]); else if (a == "-lay") lay = av[++i]; else if (a == "-mode") o.mode = av[++i]; else if (a == "-fond") fond = av[++i]; else if (a == "-sansombre") o.ombres = false;
    else if (a == "-crop") { o.cx = f(); o.cy = f(); o.cw = f(); o.ch = f(); } else if (a == "-orbite") { orb = true; az = f(); el = f(); } else if (a == "-cible") { cible.x = f(); cible.y = f(); cible.z = f(); } else if (a == "-dist") dist = f(); else if (a == "-fov") fov = f(); else if (a == "-sonde") { sonde = true; sx = f(); sy = f(); }
    else { fprintf(stderr, "option inconnue : %s\n", a.c_str()); return 1; }
  }
  if (orb) { float a = az * PI / 180, b = el * PI / 180; C.cible = cible; C.pos = cible + V3(std::sin(a) * std::cos(b), std::sin(b), std::cos(a) * std::cos(b)) * dist; C.haut = V3(0, 1, 0); C.fov = fov; }
  C.prep(); double t0 = omp_get_wtime(); Rendu R(P, C, o);
  if (sonde) { Impact h; if (R.lancer(C.pos, C.rayon(sx, sy), h)) printf("(%.0f,%.0f) p=(%.3f,%.3f,%.3f) n=(%.2f,%.2f,%.2f) piece=%d matiere=%d uv=(%.2f,%.2f) t=%.3f%s\n", sx, sy, h.p.x, h.p.y, h.p.z, h.n.x, h.n.y, h.n.z, h.part, h.mat, h.uv.x, h.uv.y, h.t, h.maille ? " maillage" : " sdf"); else printf("(%.0f,%.0f) vide\n", sx, sy); return 0; }
  R.tracer(); Couche L = R.encrer(); apercu(L, out, fond); if (!lay.empty()) L.sauver(lay); fprintf(stderr, "%s  %dx%d  %zu triangles  %.1f s\n", out.c_str(), R.W, R.H, P.mesh.tri.size(), omp_get_wtime() - t0); return 0;
}
