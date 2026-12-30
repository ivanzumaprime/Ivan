// rival.cpp — le RIVAL : seigneur de guerre démoniaque, armure d'obsidienne, énergie cramoisie.
// Tout est calculé : la tête est une surface paramétrique dont les traits sont peints en 2D dans matiere().
#include "scene.hpp"
#include <array>

// ───────────────────────────── outils ─────────────────────────────
struct Table { // courbe lisse passant par des points (x croissant) — profils de la tête, des membres, de la cape
  std::vector<V2> p;
  Table(std::initializer_list<V2> l) : p(l) {}
  float operator()(float x) const {
    int n = (int)p.size(); if (x <= p[0].x) return p[0].y; if (x >= p[n - 1].x) return p[n - 1].y;
    int i = 0; while (i < n - 2 && x > p[i + 1].x) i++;
    float h = p[i + 1].x - p[i].x, t = (x - p[i].x) / h, d = (p[i + 1].y - p[i].y) / h;
    auto pente = [&](int k) { if (k == 0) return (p[1].y - p[0].y) / (p[1].x - p[0].x); if (k == n - 1) return (p[n - 1].y - p[n - 2].y) / (p[n - 1].x - p[n - 2].x);
      float a = (p[k].y - p[k - 1].y) / (p[k].x - p[k - 1].x), b = (p[k + 1].y - p[k].y) / (p[k + 1].x - p[k].x); return a * b <= 0 ? 0.f : 2 * a * b / (a + b); }; // monotone
    float m0 = pente(i), m1 = pente(i + 1); (void)d; float t2 = t * t, t3 = t2 * t;
    return p[i].y * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + p[i + 1].y * (-2 * t3 + 3 * t2) + m1 * h * (t3 - t2);
  }
};
inline float gauss(float x, float y, float cx, float cy, float rx, float ry) { float a = (x - cx) / rx, b = (y - cy) / ry; return std::exp(-(a * a + b * b)); }
inline float spow(float x, float e) { return sgn(x) * std::pow(std::fabs(x), e); }

// matières
enum { M_PEAU = 1, M_CHEVEU, M_CHEVEU_FOND, M_CORNE, M_OREILLE, M_COMBI, M_OBSI, M_OBSI2, M_GRIFFE, M_CAPE, M_DOUBLURE, M_TISSU, M_ACIER, M_COEUR, M_COL };
// pièces
enum { P_TETE = 1, P_OREILLE = 2, P_COU = 4, P_CORNE = 6, P_CORPS = 10, P_CAPE = 14, P_CHEV = 100, P_ARM = 300 };

// ───────────────────────────── tête ─────────────────────────────
// repère local (m) : x = gauche du personnage, y = haut, z = avant. Menton y = -0.136, sommet y = +0.136.
static const Table tA{{-.1360f, .003f}, {-.1325f, .0105f}, {-.1250f, .0175f}, {-.1100f, .0295f}, {-.0920f, .0430f}, {-.0780f, .0540f}, {-.0700f, .0580f}, {-.0450f, .0640f}, {-.0150f, .0700f}, {.0150f, .0715f}, {.0500f, .0742f}, {.0850f, .0705f}, {.1150f, .0520f}, {.1300f, .0300f}, {.1360f, .003f}};
static const Table tF{{-.1360f, .0740f}, {-.1325f, .0830f}, {-.1250f, .0878f}, {-.1100f, .0878f}, {-.0920f, .0880f}, {-.0720f, .0890f}, {-.0450f, .0885f}, {-.0150f, .0875f}, {.0150f, .0915f}, {.0500f, .0880f}, {.0850f, .0720f}, {.1150f, .0400f}, {.1300f, .0100f}, {.1360f, -.018f}};
static const Table tB{{-.1360f, .0640f}, {-.1325f, .0500f}, {-.1250f, .0360f}, {-.1100f, .0140f}, {-.0920f, -.0080f}, {-.0720f, -.0400f}, {-.0450f, -.0850f}, {-.0150f, -.1050f}, {.0150f, -.1150f}, {.0500f, -.1200f}, {.0850f, -.1120f}, {.1150f, -.0850f}, {.1300f, -.0550f}, {.1360f, -.026f}};
static const Table tC{{-.1360f, .0690f}, {-.1325f, .0600f}, {-.1250f, .0500f}, {-.1100f, .0370f}, {-.0920f, .0220f}, {-.0720f, .0080f}, {-.0450f, .0000f}, {-.0150f, -.0050f}, {.0150f, -.0100f}, {.0500f, -.0150f}, {.0850f, -.0200f}, {.1360f, -.022f}};

inline float reliefVisage(float x, float y) { // relief avant (m) ajouté en z
  float u = std::fabs(x), r = 0;
  // arête du nez : fine, droite, base nette
  if (y < .016f && y > -.066f) { float t = sat((.014f - y) / .068f), h = mix(.0030f, .0170f, std::pow(t, 1.15f)), w = mix(.0065f, .0130f, t * t); if (y < -.054f) h *= sstep(-.066f, -.054f, y); r += h * std::pow(std::max(0.f, 1 - u / w), 1.15f); }
  r += .0045f * gauss(u, y, .036f, mix(.010f, .024f, sat(u / .06f)), .030f, .008f);  // arcades
  r -= .0065f * gauss(u, y, .035f, -.008f, .022f, .012f);                            // orbites
  r += .0045f * gauss(u, y, .050f, -.033f, .018f, .013f);                            // pommettes
  r -= .0050f * gauss(u, y, .046f, -.069f, .016f, .018f);                            // joues creuses
  r += .0030f * gauss(u, y, .0f, -.086f, .030f, .020f) + .0045f * gauss(u, y, 0, -.126f, .014f, .010f); // bouche, menton
  return r;
}
inline V3 pointTete(float th, float y) {
  float a = tA(y), zf = tF(y), zb = tB(y), zc = tC(y), s = std::sin(th), c = std::cos(th);
  float x = a * spow(s, .86f), z = c >= 0 ? zc + (zf - zc) * std::pow(c, .62f) : zc - (zc - zb) * std::pow(-c, .9f);
  if (c > 0) z += reliefVisage(x, y) * sstep(0, .45f, c);
  return V3(x, y, z);
}

// ligne d'implantation des cheveux : hauteur y selon l'angle autour de la tête (0 = front, + = gauche du personnage)
static const Table tImpl{{0, .066f}, {.16f, .078f}, {.42f, .096f}, {.75f, .088f}, {1.02f, .052f}, {1.20f, .010f}, {1.36f, -.030f}, {1.62f, -.012f}, {2.0f, -.050f}, {3.15f, -.085f}};

struct RepereT : Repere { float e = 1; // repère local avec échelle
  RepereT &operator=(const Repere &r) { static_cast<Repere &>(*this) = r; return *this; }
  V3 mon(V3 q) const { return Repere::mon(q * e); } V3 loc(V3 p) const { return Repere::loc(p) * (1 / e); } };

struct Rival : Perso {
  Squelette S; RepereT H; Repere T; Camera Cam = cameraScene();
  Rival() {
    S = poseRival(); poser(); H = S.rTete; H.e = 1.09f; T = S.rTorse; ecl = lumiereRival(); bmin = V3(-1.6f, -.4f, -2.2f); bmax = V3(1.8f, 2.4f, 1.5f); pas = .8f; pliAngle = 80; pliProf = .045f;
    tete(); cornes(); chevelure(); buste(); brasDroit(); brasGauche(); jambes(); cape(); tissus(); fissures(); mesh.construire();
  }
  // pose : buste cambré (le bassin passe derrière les côtes), jambes projetées en arrière, bras gauche fléchi
  void poser() {
    { V3 q = Cam.proj(S.cou); dec = V2(q.x - 804, q.y - 591); }
    const Repere &T = S.rTorse; S.bassin = S.cou + T.x * -.02f + T.y * -.42f + T.z * -.15f; S.rBassin = repere(S.bassin, norm(V3(-.30f, -.80f, .20f)), norm(V3(-.12f, .20f, .97f)));
    S.taille = S.cou + T.y * -.30f + T.z * -.035f; const Repere &B = S.rBassin; V3 haG = S.bassin + B.x * .095f - B.y * .03f, haD = S.bassin - B.x * .095f - B.y * .03f;
    S.jD = jambe(haD, V3(-.22f, .78f, -.90f), V3(-.5f, .1f, .6f), V3(-.80f, .42f, -.40f)); S.jG = jambe(haG, V3(.86f, .95f, -.92f), V3(.9f, -.35f, .3f), V3(.10f, .75f, -.60f));
    S.tete = S.tete - S.rTete.y * .026f + S.rTete.z * .010f; S.rTete.o = S.tete;
    S.bG = bras(S.bG.a, img(1006, 220, 2.56f), V3(.70f, -.30f, -.50f), V3(.35f, .2f, -.9f));
  }
  // ── armure d'obsidienne ── uv.x = distance au bord de la facette (m) ; uv.y = hasard de la facette, +10 si ce bord est un bord de plaque
  int graine = 0;
  void facette(const std::vector<V3> &v, int mat, int part, unsigned bords = 0) {
    int n = (int)v.size(); V3 c, N; for (auto &q : v) c += q * (1.f / n); for (int i = 0; i < n; i++) N += cross(v[i] - c, v[(i + 1) % n] - c); N = norm(N); float hz = hach(graine++, 5) * .98f;
    for (int i = 0; i < n; i++) { V3 a = v[i], b = v[(i + 1) % n]; float d = len(cross(b - a, c - a)) / std::max(1e-6f, len(b - a)), y = hz + ((bords >> i) & 1 ? 10.f : 0.f); int k = mesh.som(c, N, V2(d, y)); mesh.som(a, N, V2(0, y)); mesh.som(b, N, V2(0, y)); mesh.tri.push_back({k, k + 1, k + 2, (short)mat, (short)part, -1}); }
  }
  // plaque « gemme » : contour 3D → chanfreins → table centrale surélevée ; tranche épaissie vers « ce » (centre du volume)
  void gemme(const std::vector<V3> &v, float h, float retrait, float ep, int mat, int part, V3 ce, V3 decal = V3(0)) {
    int n = (int)v.size(); V3 c, N; for (auto &q : v) c += q * (1.f / n); for (int i = 0; i < n; i++) N += cross(v[i] - c, v[(i + 1) % n] - c); N = norm(N); if (dot(N, c - ce) < 0) N = -N;
    std::vector<V3> in(n); for (int i = 0; i < n; i++) in[i] = mix(v[i], c + decal, retrait) + N * h;
    for (int i = 0; i < n; i++) { int j = (i + 1) % n; facette({v[i], v[j], in[j], in[i]}, mat, part, 1); V3 a = v[i], b = v[j]; facette({a, a + norm(ce - a) * ep, b + norm(ce - b) * ep, b}, M_ACIER, part); }
    facette(in, mat, part);
  }
  // fourreau facetté autour d'un membre : anneaux {position, rayon avant, rayon côté, avancée en pointe sur l'avant}
  struct An { float t, a, b, p; };
  void fourreau(V3 A, V3 B, V3 avant, const std::vector<An> &an, int n, float phase, int mat, int part) {
    V3 Z = norm(B - A), X = norm(avant - Z * dot(avant, Z)), Y = cross(Z, X); float L = len(B - A); std::vector<V3> v; int m = (int)an.size();
    for (int j = 0; j < m; j++) for (int i = 0; i < n; i++) { float a = phase + 2 * PI * i / n, c = std::cos(a); v.push_back(A + Z * ((an[j].t + an[j].p * (c > 0 ? c * c : 0)) * L) + X * (c * an[j].a) + Y * (std::sin(a) * an[j].b)); }
    for (int j = 0; j + 1 < m; j++) for (int i = 0; i < n; i++) { int k = (i + 1) % n; unsigned bd = (j == 0 ? 1u : 0u) | (j == m - 2 ? 4u : 0u); facette({v[j * n + i], v[j * n + k], v[(j + 1) * n + k], v[(j + 1) * n + i]}, mat, part, bd); }
    for (int j : {0, m - 1}) for (int i = 0; i < n; i++) { int k = (i + 1) % n; V3 a = v[j * n + i], b = v[j * n + k], o = A + Z * (an[j].t * L); facette({a, mix(a, o, .16f), mix(b, o, .16f), b}, M_ACIER, part); }
  }
  void pique(V3 a, V3 b, V3 c, float w, float e, V3 cote, int mat, int part) { mesh.meche(a, mix(a, b, .66f), mix(b, c, .33f), c, w, e, cote, mat, part, .15f, [](float t) { return std::pow(std::max(0.f, 1 - t), .85f); }, 0, 18); }
  // ── fissures de lave ── segments ramifiés dessinés en coordonnées IMAGE, limités à un intervalle de pièces
  struct Seg { V2 a, b; float wa, wb; int p0, p1; }; std::vector<Seg> fis;
  void fendre(V2 o, float deg, float L, float w, int gr, int p0, int p1, int prof = 0) { // deg : 0 = droite, 90 = bas ; trait effilé aux deux bouts
    const int n = prof == 0 ? 8 : 4; auto pr = [&](int i) { float t = i / (float)n; return w * (prof ? 1 : std::min(1.f, .10f + t * 5.f)) * std::pow(std::max(0.f, 1 - t), .85f); }; V2 q = o; for (int i = 0; i < n; i++) {
      float an = (deg + ((i & 1) ? 1 : -1) * (7 + 27 * hach(gr, i, 1))) * PI / 180, l = L / n * (.55f + .9f * hach(gr, i, 2)); V2 r = q + V2(std::cos(an), std::sin(an)) * l; fis.push_back({q, r, pr(i), pr(i + 1), p0, p1});
      if ((prof == 0 && (i == 1 || i == 3 || i == 5)) || (prof == 1 && i == 1 && hach(gr, 9) > .45f)) fendre(r, deg + (((i >> 1) + gr) & 1 ? 1 : -1) * (32 + 26 * hach(gr, i, 4)), L * (.46f - .05f * i), pr(i + 1) * .72f, gr * 13 + i + 1, p0, p1, prof + 1); q = r; }
  }
  bool lave(const Impact &h, Mat &m) const { // peint la fissure : cœur clair, rouge autour, bord brûlé
    float best = 9, dn = 9; V3 s = Cam.proj(h.p); V2 p(s.x, s.y); for (auto &g : fis) { if (h.part < g.p0 || h.part > g.p1) continue; V2 e = g.b - g.a, w = p - g.a; float t = sat(dot(w, e) / std::max(1e-6f, dot(e, e))), d = len(w - e * t), r = mix(g.wa, g.wb, t); if (d / std::max(.2f, r) < best) best = d / std::max(.2f, r); dn = std::min(dn, d - r); }
    if (best < 1) { bool c = best < .42f; m.base = m.ombre = m.ombre2 = c ? hex(0xffd49a) : hex(0xff2c48); m.emission = c ? V3(1.7f, .62f, .22f) : V3(1.1f, .03f, .07f); return true; }
    if (dn < 1.2f) { m.base = m.ombre = m.ombre2 = hex(0x2a0616); return true; } return false;
  }
  V3 Tm(float x, float y, float z) const { return T.mon(V3(x, y, z)); }
  void buste() {
    int p = P_ARM; V3 ce = Tm(0, -.17f, -.04f);
    auto miroir = [&](std::initializer_list<V3> l, float s) { std::vector<V3> v; for (V3 q : l) v.push_back(Tm(q.x * s, q.y, q.z)); return v; };
    for (float s : {-1.f, 1.f}) {
      gemme(miroir({{.010f, -.036f, .094f}, {.046f, .030f, .078f}, {.128f, .036f, .036f}, {.172f, .000f, .040f}, {.124f, -.034f, .080f}, {.020f, -.074f, .108f}}, s), .010f, .34f, .02f, M_OBSI, p, ce); // clavicule
      gemme(miroir({{.022f, -.082f, .110f}, {.120f, -.040f, .084f}, {.186f, -.044f, .044f}, {.204f, -.104f, .034f}, {.184f, -.170f, .056f}, {.104f, -.212f, .112f}, {.018f, -.176f, .118f}}, s), .026f, .36f, .03f, M_OBSI, p + 1, ce, T.dirMon(V3(s * .010f, .004f, 0))); // pectoral
      gemme(miroir({{.014f, -.200f, .110f}, {.102f, -.226f, .108f}, {.190f, -.182f, .046f}, {.182f, -.224f, .036f}, {.100f, -.270f, .098f}, {.014f, -.240f, .106f}}, s), .010f, .30f, .02f, M_OBSI2, p + 2, ce); // côtes
      gemme(miroir({{.016f, -.248f, .102f}, {.096f, -.278f, .096f}, {.176f, -.234f, .032f}, {.160f, -.276f, .020f}, {.088f, -.318f, .080f}, {.016f, -.288f, .092f}}, s), .009f, .30f, .02f, M_OBSI2, p + 3, ce);
      for (int k = 0; k < 3; k++) { float y = -.292f - .046f * k, z = .096f - .030f * k - .010f * k * k, w = 1.08f - .07f * k; // abdominaux + obliques
        gemme(miroir({{.007f, y, z}, {.058f * w, y - .012f, z - .006f}, {.074f * w, y - .030f, z - .018f}, {.054f * w, y - .057f, z - .028f}, {.007f, y - .046f, z - .026f}}, s), .009f, .34f, .02f, M_OBSI2, p + 4 + k, ce);
        gemme(miroir({{.080f * w, y - .024f, z - .014f}, {.140f * w, y - .002f, z - .066f}, {.132f * w, y - .042f, z - .080f}, {.070f * w, y - .062f, z - .038f}}, s), .007f, .30f, .02f, M_OBSI, p + 8 + k, ce); }
      p += 12;
    }
    { float w = .024f; gemme({Tm(0, -.066f, .124f), Tm(w, -.128f, .128f), Tm(w * .72f, -.164f, .128f), Tm(0, -.206f, .128f), Tm(-w * .72f, -.164f, .128f), Tm(-w, -.128f, .128f)}, .016f, .45f, .02f, M_COEUR, p, ce); } // cœur de lave
    p++;
    // haut col évasé, serré contre la mâchoire (ouvert devant)
    { const int n = 9; std::vector<V3> v; for (int i = 0; i <= n; i++) { float a = PI * (.27f + 1.46f * i / n), si = std::sin(a), co = std::cos(a), m = 1 - std::fabs(2.f * i / n - 1); v.push_back(Tm(si * .084f, .014f, co * .074f - .004f)); v.push_back(Tm(si * (.134f + .020f * m), .112f + .050f * m, co * .112f - .030f)); }
      for (int i = 0; i < n; i++) { V3 a = v[2 * i], b = v[2 * i + 2], c = v[2 * i + 3], d = v[2 * i + 1], pt = mix(c, d, .5f) + T.y * .040f; facette({a, b, c, pt, d}, M_COL, p + (i & 1), 4 | 8); } }
    for (float s : {-1.f, 1.f}) gemme(miroir({{.034f, -.006f, .096f}, {.080f, .012f, .074f}, {.116f, .066f, .040f}, {.126f, .142f, .006f}, {.092f, .096f, .050f}, {.058f, .044f, .086f}}, s), .006f, .36f, .014f, M_OBSI, p + 2 + (s > 0), Tm(0, .05f, 0));
    p += 4; for (float s : {-1.f, 1.f}) { epauliere(s, s > 0 ? S.bG.a : S.bD.a, p); p += 8; }
    // ceinture et tassettes (repère du bassin : z = avant, y = vers le buste)
    const Repere &B = S.rBassin; auto Bm = [&](float a, float r, float y) { return B.mon(V3(std::sin(a) * .158f * r, y, std::cos(a) * .120f * r)); };
    fourreau(S.bassin + B.y * .020f, S.bassin + B.y * .080f, B.z, {{0, .126f, .166f, 0}, {.5f, .136f, .176f, 0}, {1, .122f, .160f, 0}}, 12, .26f, M_OBSI, p);
p += 2; { V3 c = B.mon(V3(0, .094f, .146f)), ax = B.dirMon(V3(0, -.42f, .91f)); auto K = [&](float x, float y) { return c + B.x * (x * .84f) + ax * (y * .84f); }; // boucle : écusson + cristal
      gemme({K(-.052f, -.026f), K(0, -.044f), K(.052f, -.026f), K(.040f, .030f), K(0, .078f), K(-.040f, .030f)}, .008f, .30f, .02f, M_OBSI, p, S.bassin); { V3 nb = norm(cross(ax, B.x)); c += nb * (dot(nb, c - S.bassin) > 0 ? .010f : -.010f); } gemme({K(0, -.026f), K(.018f, .004f), K(0, .048f), K(-.018f, .004f)}, .010f, .42f, .012f, M_COEUR, p + 1, S.bassin); }
  }
  void epauliere(float s, V3 o, int p) { // trois lames superposées pointées vers l'extérieur + pointes
    V3 X = norm(T.x * s + T.y * .22f), Y = norm(T.y - X * dot(T.y, X)), Z = cross(X, Y); if (dot(Z, T.z) < 0) Z = -Z;
    auto P = [&](float x, float y, float z) { return o + (X * x + Y * y + Z * z) * 1.06f; };
    gemme({P(.012f, -.052f, .082f), P(.086f, -.044f, .070f), P(.144f, -.004f, .026f), P(.196f, -.012f, -.014f), P(.134f, -.080f, .024f), P(.076f, -.116f, .052f), P(.012f, -.112f, .064f)}, .014f, .32f, .02f, M_OBSI, p, o);
    gemme({P(.012f, .010f, .084f), P(.068f, .022f, .084f), P(.132f, .066f, .032f), P(.206f, .078f, -.014f), P(.146f, -.010f, .032f), P(.082f, -.056f, .078f), P(.018f, -.052f, .078f)}, .016f, .32f, .02f, M_OBSI, p + 1, o);
    gemme({P(-.092f, .040f, .070f), P(-.080f, .104f, .022f), P(.014f, .134f, .010f), P(.094f, .142f, .000f), P(.190f, .196f, -.030f), P(.142f, .072f, .032f), P(.070f, .012f, .094f), P(-.030f, -.004f, .102f)}, .024f, .34f, .03f, M_OBSI, p + 2, o, X * .010f);
    pique(P(.022f, .070f, -.010f), P(.068f, .186f, .060f), P(.052f, .318f, .030f), .038f, .032f, X, M_OBSI, p + 3); pique(P(.080f, .090f, -.020f), P(.140f, .188f, .030f), P(.166f, .276f, .006f), .026f, .022f, X, M_OBSI, p + 4);
  }
  void brasArme(const Membre &m, V3 av, int p, float s) { // brassard, cubitière, gantelet ; s = côté des ailerons
    fourreau(m.a, m.b, av, {{.22f, .060f, .064f, .06f}, {.50f, .070f, .074f, .08f}, {.62f, .060f, .062f, .10f}}, 6, .35f, M_OBSI2, p); fourreau(m.a, m.b, av, {{.55f, .054f, .056f, .08f}, {.80f, .064f, .066f, .08f}, {.90f, .052f, .054f, .10f}}, 6, .35f, M_OBSI2, p + 1);
    fourreau(m.b, m.c, av, {{-.12f, .046f, .050f, -.18f}, {.08f, .074f, .078f, -.10f}, {.46f, .062f, .064f, .10f}, {.58f, .054f, .056f, .14f}}, 6, .35f, M_OBSI, p + 2); fourreau(m.b, m.c, av, {{.44f, .052f, .052f, .10f}, {.90f, .043f, .047f, .02f}, {1.02f, .054f, .058f, .04f}}, 6, .35f, M_OBSI, p + 3);
    V3 u = norm(m.c - m.b), l = norm(cross(u, av)) * s; for (int k = 0; k < 2; k++) { V3 a = mix(m.b, m.c, .24f + .24f * k) + l * (.046f - .004f * k); pique(a, a + l * .066f + u * .004f, a + l * (.142f - .034f * k) - u * (.092f - .022f * k), .034f - .008f * k, .016f, u, M_OBSI, p + 4 + k); }
  }
  void brasDroit() { brasArme(S.bD, V3(-.2f, .1f, 1), P_ARM + 60, 1); poing(S.bD.r, 1.f, P_ARM + 66); }
  void poing(const Repere &R, float s, int p) { // dos de la main en deux pans, doigts repliés articulés, crampons aux jointures, pouce griffu ; s = côté du pouce (+x : main droite)
    const float e = 1.18f; auto P = [&](float x, float y, float z) { return R.mon(V3(x * s, y, z) * e); };
    for (float c : {-1.f, 1.f}) gemme({P(.002f * c, .034f, -.066f), P(.034f * c, .022f, -.050f), P(.052f * c, .018f, .004f), P(.050f * c, .029f, .022f), P(.026f * c, .036f, .034f), P(.013f * c, .037f, .026f), P(.002f * c, .038f, .034f)}, .008f, .34f, .03f, M_OBSI, p + (c > 0), R.o);
    for (int i = 0; i < 4; i++) { float x = -.0390f + .0260f * i, q = i == 0 ? .006f : (i == 3 ? .003f : 0), r = .0150f * e; V3 a = P(x, .020f, .020f), b = P(x * 1.02f, .010f, .064f - q), c = P(x * .98f, -.030f, .056f - q), d = P(x * .96f, -.030f, .020f);
      fourreau(a, b, R.y, {{0, r, r, 0}, {.40f, r * 1.12f, r * 1.02f, 0}, {1.02f, r * .92f, r * .92f, 0}}, 6, .5f, M_OBSI2, p + 2 + 2 * i); fourreau(b, c, R.z, {{-.10f, r * .84f, r * .90f, 0}, {.40f, r * 1.00f, r * .96f, 0}, {1.0f, r * .80f, r * .84f, 0}}, 6, .5f, M_OBSI, p + 3 + 2 * i); fourreau(c, d, -R.y, {{-.1f, r * .8f, r * .8f, 0}, {1.f, r * .7f, r * .7f, 0}}, 6, .5f, M_OBSI2, p + 2 + 2 * i);
      { const float w = .0125f, z1 = .064f - q; gemme({P(x - w, .0345f, .020f), P(x + w, .0345f, .020f), P(x + w, .0290f, .044f), P(x, .0240f, z1 + .006f), P(x - w, .0290f, .044f)}, .0060f, .36f, .010f, M_OBSI, p + 3 + 2 * i, P(x, 0, .040f)); // plaque en écu sur la première phalange
        pique(P(x, .016f, z1 - .004f), P(x, .024f, z1 + .016f), P(x, .016f, z1 + .040f), .0100f * e, .0095f * e, R.x, M_GRIFFE, p + 14); } } // une pointe par phalange, tournée vers le choc
    { V3 a = P(.046f, -.006f, -.036f), b = P(.062f, -.012f, .012f), c = P(.044f, -.030f, .052f), d = P(.018f, -.040f, .070f); float r = .0165f * e; V3 ex = R.dirMon(V3(s, .4f, .1f)); // pouce
      fourreau(a, b, ex, {{0, r, r, 0}, {.5f, r * 1.12f, r * 1.06f, 0}, {1.02f, r * .94f, r * .94f, 0}}, 6, .5f, M_OBSI, p + 11); fourreau(b, c, ex, {{-.06f, r * .90f, r * .92f, 0}, {.5f, r * 1.0f, r * .98f, 0}, {1.f, r * .78f, r * .80f, 0}}, 6, .5f, M_OBSI2, p + 12); pique(mix(b, c, .82f), c + norm(c - b) * .010f, d, r * 1.05f, r * .95f, R.y, M_GRIFFE, p + 13); }
  }
  V3 paume; // centre de l'orbe dans la main gauche
  void brasGauche() {
    int p = P_ARM + 80; const Membre &m = S.bG; V3 av(-.6f, .2f, 1); brasArme(m, av, p, 1); V3 u = norm(m.c - m.b);
    // main ouverte : paume vers le héros et la caméra, doigts en serre
    V3 Np = norm(norm(Cam.pos - m.d) + V3(-.24f, -.16f, 0)), Fd = norm(V3(-.10f, .97f, .20f)); Repere R = repere(m.c + u * .058f, Fd, -Np); const float e = 1.16f; auto P = [&](float x, float y, float z) { return R.mon(V3(x, y, z) * e); };
    gemme({P(-.036f, .010f, -.048f), P(.036f, .010f, -.048f), P(.050f, .014f, .010f), P(.040f, .012f, .050f), P(-.040f, .012f, .050f), P(-.050f, .014f, .005f)}, .012f, .34f, .01f, M_OBSI, p + 8, R.o); // dos
    gemme({P(-.036f, -.010f, -.050f), P(.036f, -.010f, -.050f), P(.050f, -.014f, .008f), P(.042f, -.014f, .050f), P(-.042f, -.014f, .050f), P(-.050f, -.014f, .004f)}, .001f, .20f, .02f, M_COMBI, p + 9, R.o); // paume : cuir sombre
    { auto pad = [&](std::initializer_list<V2> l, int k) { std::vector<V3> v; for (V2 q : l) v.push_back(P(q.x, -.0165f, q.y)); gemme(v, .0065f, .30f, .012f, M_OBSI2, p + 30 + k, P(0, .02f, 0)); }; // coussinets : pouce, tranche, base des doigts
      pad({{-.036f, -.049f}, {-.008f, -.049f}, {.004f, -.026f}, {-.004f, -.002f}, {-.026f, .012f}, {-.051f, .006f}, {-.052f, -.020f}}, 0); pad({{.036f, -.049f}, {.000f, -.049f}, {.012f, -.026f}, {.016f, .002f}, {.050f, .014f}, {.052f, -.016f}}, 1);
      for (int i = 0; i < 4; i++) { float x = -.0360f + .0240f * i, z = i == 0 ? .016f : (i == 3 ? .018f : .013f); pad({{x - .0108f, z + .004f}, {x, z}, {x + .0108f, z + .004f}, {x + .0104f, .048f}, {x - .0104f, .048f}}, 2 + i); } }
    // l'axe R.y passe par le centre de l'orbe : chaque doigt se replie dans un plan qui contient cet axe
    paume = R.mon(V3(0, -.105f, .006f)); struct D { float az, r, l; }; const D ds[4] = {{-48, .066f, 1.20f}, {-16, .065f, 1.31f}, {15, .064f, 1.27f}, {46, .066f, 1.18f}};
    auto radial = [&](float az) { az *= PI / 180; return R.z * std::cos(az) + R.x * std::sin(az); };
    for (int i = 0; i < 4; i++) doigt(R.o + radial(ds[i].az) * ds[i].r - R.y * .003f, radial(ds[i].az), -R.y, ds[i].l, {10, 46, 90}, .0172f, p + 10 + 4 * i);
    doigt(R.o + radial(-112) * .050f - R.y * .008f, radial(-98), -R.y, 1.26f, {12, 48, 90}, .0190f, p + 26);
  }
  void doigt(V3 o, V3 dir, V3 pli, float L, std::array<float, 3> ang, float r, int p) { // trois phalanges cuirassées + griffe
    const float lg[3] = {.046f, .034f, .026f}; V3 ax = norm(cross(dir, pli)); V3 a = o; for (int k = 0; k < 3; k++) { V3 d = rotAxe(dir, ax, ang[k] * PI / 180); V3 b = a + d * (lg[k] * L); float q = r * (1 - .13f * k); fourreau(a - d * .004f, k == 2 ? mix(a, b, .74f) : b, -pli, {{0, q * .92f, q * .92f, 0}, {.35f, q * 1.10f, q * 1.04f, 0}, {1.04f, q * (k == 2 ? .60f : .84f), q * (k == 2 ? .60f : .84f), 0}}, 6, .5f, k == 1 ? M_OBSI : M_OBSI2, p + k); a = b;
      if (k == 2) { V3 e = rotAxe(dir, ax, (ang[2] + 30) * PI / 180), f = rotAxe(dir, ax, (ang[2] + 70) * PI / 180); mesh.meche(a - d * .015f, a + d * .014f, a + e * .046f, a + e * .046f + f * .046f, q * 1.30f, q * 1.26f, ax, M_GRIFFE, p + 3, .06f, [](float t) { return std::pow(std::max(0.f, 1 - t), .80f); }, 0, 20); } }
  }
  void jambes() {
    int p = P_ARM + 130; V3 av(0, -.2f, 1); int k = 0;
    for (const Membre *m : {&S.jD, &S.jG}) {
      const V3 A = m->a, B = m->b, C = m->c; // tassettes en trois lames depuis la hanche, genouillère, jambière
      fourreau(A, B, av, {{.40f, .078f, .082f, .06f}, {.62f, .080f, .082f, .10f}, {.74f, .070f, .072f, .12f}}, 6, .35f, M_OBSI2, p + k);
      fourreau(A, B, av, {{.24f, .086f, .090f, .04f}, {.38f, .094f, .098f, .06f}, {.50f, .088f, .092f, .12f}}, 6, .35f, M_OBSI, p + k + 1); fourreau(A, B, av, {{.06f, .094f, .098f, .04f}, {.20f, .104f, .108f, .06f}, {.32f, .098f, .102f, .12f}}, 6, .35f, M_OBSI, p + k + 2); fourreau(A, B, av, {{-.14f, .098f, .102f, 0}, {.02f, .112f, .118f, .04f}, {.13f, .108f, .114f, .12f}}, 6, .35f, M_OBSI, p + k + 3);
      fourreau(A, B, av, {{.70f, .068f, .072f, .10f}, {.88f, .088f, .088f, .06f}, {1.00f, .066f, .068f, .10f}}, 6, .35f, M_OBSI, p + k + 4);
      fourreau(B, C, av, {{-.08f, .058f, .060f, -.12f}, {.08f, .086f, .082f, -.06f}, {.40f, .074f, .074f, .10f}, {.54f, .062f, .064f, .16f}}, 6, .35f, M_OBSI, p + k + 5); fourreau(B, C, av, {{.46f, .056f, .058f, .10f}, {.88f, .046f, .048f, .0f}, {1.00f, .056f, .058f, .02f}}, 6, .35f, M_OBSI2, p + k + 6);
      V3 g = B + norm(B - mix(A, C, .5f)) * .060f, w = norm(g - A); if (m == &S.jG) pique(g - w * .03f, g + w * .05f + V3(0, .02f, 0), g + w * .15f - V3(0, .01f, 0), .040f, .034f, norm(cross(norm(B - A), av)), M_OBSI, p + k + 7);
      V3 u = norm(m->d - C), d = norm(C - B); V3 h = C + d * .016f - u * .060f, q = C + d * .046f + u * .215f, up = norm(cross(cross(u, d), u)) * -1.f; // soleret : talon, deux lames, pointe, ergot
      fourreau(h, q, up, {{0, .030f, .030f, 0}, {.10f, .050f, .042f, 0}, {.44f, .046f, .044f, .05f}}, 6, .35f, M_OBSI2, p + k + 8); fourreau(h, q, up, {{.34f, .046f, .046f, .02f}, {.52f, .044f, .046f, .03f}, {.64f, .036f, .040f, .06f}}, 6, .35f, M_OBSI, p + k + 9); fourreau(h, q, up, {{.58f, .036f, .040f, .02f}, {.76f, .032f, .034f, 0}, {1.f, .004f, .006f, 0}}, 6, .35f, M_OBSI, p + k + 10);
      pique(h + u * .012f, h - u * .040f + d * .030f, h - u * .100f + d * .020f, .024f, .020f, cross(u, d), M_OBSI, p + k + 11); pique(C - up * .020f + d * .010f, C + up * .040f - u * .010f, C + up * .110f - u * .060f, .026f, .018f, u, M_OBSI, p + k + 12); k += 14;
    }
  }
  // ── pans de tissu ── bandes déchirées accrochées à la ceinture ; points en coordonnées IMAGE + distance caméra
  void pan(std::initializer_list<V3> pts, float l0, float l1, float plis, int part, int gr, bool rouge) {
    Courbe c; for (V3 q : pts) c.p.push_back(img(q.x, q.y, q.z)); V3 Zv = -Cam.Z;
    mesh.surface([=](float u, float w) { float dent = .10f + .26f * hach(gr, (int)(u * 5)) , f = u * 5 - std::floor(u * 5), v = w * (1 - dent * std::pow(std::fabs(2 * f - 1), .8f)); V3 o = c.at(v), t = c.tan(v), s = norm(cross(Zv, t)); float L = mix(l0, l1, v), x = u - .5f;
      return o + s * (x * L * 2) + Zv * (.030f * std::sin(u * plis * 6.28f + v * 5 + gr) * sstep(0, .3f, v) + .035f * std::sin(v * 8 + u * 2.4f + gr)) + s * (.018f * std::sin(v * 9 + gr)); }, 90, 70, rouge ? M_CAPE : M_TISSU, part, rouge ? M_TISSU : M_CAPE);
  }
  void tissus() {
    pan({V3(850, 806, 3.08f), V3(910, 868, 3.10f), V3(990, 874, 3.18f), V3(1066, 820, 3.28f), V3(1140, 716, 3.38f)}, .055f, .120f, 1.7f, P_CAPE + 1, 3, true);
    pan({V3(812, 800, 3.16f), V3(838, 896, 3.12f), V3(906, 962, 3.18f), V3(1000, 968, 3.30f), V3(1096, 912, 3.42f)}, .050f, .125f, 1.6f, P_CAPE + 2, 7, false);
  }
  // ── cape ── nappe tendue entre des courbes guides données en coordonnées IMAGE (px, py) + distance caméra
  V2 dec; // glissement du squelette (px réf.) depuis la pose de mise au point
  V3 img(float px, float py, float z) const { V3 d = Cam.rayon(px + dec.x, py + dec.y); return Cam.pos + d * (z / dot(d, Cam.Z)); }
  void cape() {
    static const float G[8][6][3] = { // u : 0 = bord rabattu (envers noir), 1 = ligne de pli, puis de gauche à droite
      {{700, 560, 2.96f}, {640, 490, 2.98f}, {520, 372, 3.05f}, {390, 300, 3.14f}, {262, 262, 3.22f}, {150, 246, 3.30f}},
      {{662, 588, 2.98f}, {590, 528, 3.04f}, {466, 452, 3.16f}, {330, 418, 3.28f}, {200, 404, 3.38f}, {70, 372, 3.46f}},
      {{684, 572, 3.02f}, {600, 458, 3.16f}, {490, 350, 3.32f}, {360, 270, 3.44f}, {220, 214, 3.54f}, {74, 190, 3.62f}},
      {{724, 560, 3.05f}, {664, 412, 3.22f}, {576, 268, 3.40f}, {462, 160, 3.54f}, {330, 84, 3.64f}, {190, 40, 3.72f}},
      {{790, 552, 3.08f}, {766, 392, 3.26f}, {716, 224, 3.46f}, {630, 100, 3.60f}, {520, 10, 3.70f}, {390, -60, 3.80f}},
      {{860, 552, 3.08f}, {876, 400, 3.26f}, {866, 230, 3.44f}, {812, 90, 3.58f}, {740, -20, 3.70f}, {660, -110, 3.80f}},
      {{930, 560, 3.05f}, {976, 420, 3.18f}, {996, 260, 3.34f}, {990, 110, 3.48f}, {970, -20, 3.60f}, {940, -140, 3.70f}},
      {{975, 590, 3.00f}, {1046, 480, 3.08f}, {1100, 340, 3.20f}, {1130, 190, 3.32f}, {1160, 40, 3.44f}, {1190, -100, 3.54f}}};
    std::vector<Courbe> g; for (auto &l : G) { Courbe c; for (auto &q : l) c.p.push_back(img(q[0], q[1], q[2])); g.push_back(c); }
    static const float ku[8] = {0, .11f, .22f, .36f, .51f, .66f, .83f, 1};
    auto hem = [](float u) { float f = u * 13.f, i = std::floor(f), t = f - i; float pr = .16f + .22f * hach((int)i, 41), pic = .30f + .4f * hach((int)i, 42); float d = t < pic ? t / pic : (1 - t) / (1 - pic); return 1 - pr * (1 - std::pow(d, .8f)) - .05f * hach((int)std::floor(u * 47), 43); };
    auto S0 = [=](float u, float v) { // interpolation Catmull-Rom entre guides
      int i = 0; while (i < 6 && u > ku[i + 1]) i++; float t = (u - ku[i]) / (ku[i + 1] - ku[i]); auto at = [&](int k) { return g[std::max(0, std::min(7, k))].at(v); };
      if (i == 0) return mix(at(0), at(1), t) + (at(1) - at(2)) * (.10f * std::sin(PI * t)); // rabat
      V3 b = at(i), c = at(i + 1), a = i > 1 ? at(i - 1) : b * 2 - c, d = i < 6 ? at(i + 2) : c * 2 - b; return (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * (t * t) + (b * 3 - a - c * 3 + d) * (t * t * t)) * .5f;
    };
    V3 Zv = -Cam.Z; auto nappe = [=](float u, float w) {
      float v = w * hem(u); V3 p = S0(u, v); float am = sstep(0, .5f, v); float x = u * 9.2f + .55f * std::sin(v * 3.2f + u * 5); float tri = std::sin(2 * PI * x) + .32f * std::sin(4 * PI * x + 1.1f) + .22f * std::sin(2 * PI * x * 2.6f + v * 4); // plis profonds
      p += Zv * (tri * mix(.012f, .058f, am) * (u < .11f ? .35f : 1.f)); return p + Zv * (.03f * std::sin(v * 7 + u * 9) * am); };
    mesh.surface(nappe, 520, 110, M_DOUBLURE, P_CAPE, M_CAPE); const V3 oeil = Cam.pos;
    mesh.surface([=](float u, float w) { V3 p = nappe(.004f + .992f * u, w * .984f); return p + norm(p - oeil) * .006f; }, 389, 83, M_DOUBLURE, P_CAPE, M_CAPE); // doublure de sécurité : bouche les interstices entre triangles
  }
  void tete() {
    const RepereT R = H;
    mesh.surface([=](float u, float v) { float y = -.136f + .272f * (.5f - .5f * std::cos(PI * v)); return R.mon(pointTete(PI * (2 * u - 1), y)); }, 220, 170, M_PEAU, P_TETE);
    for (float s : {-1.f, 1.f}) { // oreilles pointues
      const bool vue = s > 0; V3 a(s * .062f, -.026f, vue ? .002f : -.004f), b = vue ? V3(.094f, -.016f, .022f) : V3(-.082f, -.006f, -.010f), c = vue ? V3(.130f, .006f, .030f) : V3(-.104f, .022f, -.028f), d = vue ? V3(.174f, .050f, .016f) : V3(-.122f, .064f, -.052f);
      mesh.meche(R.mon(a), R.mon(b), R.mon(c), R.mon(d), vue ? .027f : .024f, .010f, R.dirMon(vue ? norm(V3(-.50f, .74f, .18f)) : norm(V3(.55f, .55f, .55f))), M_OREILLE, P_OREILLE + vue, vue ? -.10f : -.35f, [](float t) { return (0.62f + .38f * sstep(0, .3f, t)) * std::pow(std::max(0.f, 1 - t), .80f); });
    }
  }
  void fissures() { // origines choisies sur l'image ; intervalle de pièces concerné
    auto F = [&](V2 o, float an, float L, float w, int g, int p0, int p1) { fendre(o + dec, an, L, w, g, p0, p1); };
    const int B0 = P_ARM, B1 = P_ARM + 23, EG = P_ARM + 29, ED = P_ARM + 37;
    F({779, 688}, 196, 96, 4.4f, 3, B0, B1); F({781, 716}, 148, 84, 3.6f, 5, B0, B1); F({807, 688}, -20, 118, 4.6f, 8, B0, B1); F({805, 716}, 34, 96, 3.6f, 12, B0, B1); // autour du cœur
    F({706, 560}, 186, 118, 4.2f, 15, EG, EG + 4); F({640, 622}, 262, 86, 3.4f, 18, EG, EG + 4); F({884, 566}, -8, 120, 4.2f, 21, ED, ED + 4); F({960, 632}, -96, 92, 3.4f, 25, ED, ED + 4); // épaulières
    F({722, 398}, 208, 84, 3.4f, 31, P_CORNE, P_CORNE); F({676, 344}, 246, 92, 2.8f, 35, P_CORNE, P_CORNE); F({800, 396}, -34, 84, 3.4f, 37, P_CORNE + 1, P_CORNE + 1); F({858, 326}, -72, 88, 2.8f, 41, P_CORNE + 1, P_CORNE + 1); // cornes
    F({578, 868}, -104, 130, 4.4f, 45, P_ARM + 60, P_ARM + 63); F({534, 826}, -72, 84, 3.4f, 48, P_ARM + 60, P_ARM + 63); F({1004, 296}, 70, 120, 4.2f, 52, P_ARM + 80, P_ARM + 83); // gantelets
  }
  // ── cornes ── s = -1 droite (à gauche de l'image), +1 gauche (ébréchée)
  void cornes() {
    const RepereT R = H;
    for (float s : {-1.f, 1.f}) {
      Courbe c({R.mon(V3(s * .040f, .086f, .040f)), R.mon(V3(s * .078f, .122f, .066f)), R.mon(V3(s * .136f, .172f, .062f)), R.mon(V3(s * .176f, .252f, .040f)), R.mon(V3(s * .168f, .340f, .036f)), R.mon(V3(s * .112f, .410f, .072f))});
      float fin = s > 0 ? .80f : 1.f;
      auto ray = [=](float t) { float q = t * fin, f = q * 15.f - std::floor(q * 15.f); float r = .0265f * std::pow(std::max(0.f, 1 - q), .78f); return r * (1 + .075f * std::sin(2 * PI * f) * (1 - sstep(.70f, .95f, q))) * (t > .995f && s > 0 ? .02f : 1.f) + .0002f; };
      Courbe d; for (int i = 0; i <= 40; i++) d.p.push_back(c.at(fin * i / 40.f));
      mesh.tuyau(d, ray, 26, 300, M_CORNE, P_CORNE + (s > 0));
    }
  }
  // ── chevelure ── chaque mèche part du crâne (th, y) et file en S : phiR = tangente à la racine, phi = direction de la pointe,
  // phiT = tangente à la pointe (degrés depuis la verticale de l'image, + = droite), L = longueur (m), w = demi-largeur, dz = recul
  struct Mc { float th, y, phiR, phi, phiT, L, w, dz, gonfle; };
  struct AttrM { bool inv; float h; }; std::vector<AttrM> am; // inv : le bord éclairé est le côté u = 1
  void noter(int part, V3 A, V3 E) { V3 d = E - A; float dx = dot(d, Cam.X), dy = dot(d, Cam.Y); int i = part - P_CHEV; if ((int)am.size() <= i) am.resize(i + 1); am[i] = {(-dy * -.42f + dx * -.90f) > 0, hach(part, 77)}; }
  V3 dirImg(float deg) const { float f = deg * PI / 180; return Cam.X * std::sin(f) + Cam.Y * std::cos(f); }
  void meche1(const Mc &k, int part, int mat, float arete = .25f) {
    float th = k.th * PI / 180; V3 a = pointTete(th, k.y); V3 n = norm(V3(a.x / (.075f * .075f), (a.y - .02f) / (.115f * .115f), (a.z + .02f) / (.10f * .10f))); a = a - n * .010f;
    V3 A = H.mon(a), N = H.dirMon(n), Zv = -Cam.Z, E = A + dirImg(k.phi) * k.L - Zv * k.dz;
    V3 B = A + dirImg(k.phiR) * (.30f * k.L) + N * k.gonfle, C = E - dirImg(k.phiT) * (.42f * k.L) + Zv * (k.dz * .35f);
    noter(part, A, E); mesh.meche(A, B, C, E, k.w, k.w * .45f, cross(Zv, norm(B - A)), mat, part, arete, [](float t) { return (.04f + .96f * sstep(-.02f, .26f, t)) * std::pow(std::max(0.f, 1 - t), .66f) * 1.15f; }, 0, 48);
  }
  void mecheLoc(V3 a, V3 b, V3 c, V3 d, float w, int part, int mat = M_CHEVEU, float arete = .25f) { // points en coordonnées de la tête
    V3 A = H.mon(a), B = H.mon(b); noter(part, A, H.mon(d)); mesh.meche(A, B, H.mon(c), H.mon(d), w, w * .45f, cross(-Cam.Z, norm(B - A)), mat, part, arete, [](float t) { return (.05f + .95f * sstep(-.02f, .30f, t)) * std::pow(std::max(0.f, 1 - t), .62f) * 1.12f; }, 0, 36);
  }
  void chevelure() {
    int p = P_CHEV;
    static const Mc ar[] = { // masse arrière, dans l'ombre
      {-120, .040f, -84, -66, -36, .44f, .050f, .06f, .05f}, {-140, .080f, -60, -52, -18, .56f, .054f, .12f, .05f}, {-165, .105f, -34, -38, -4, .62f, .058f, .18f, .03f}, {180, .110f, -16, -24, -50, .62f, .060f, .22f, .02f}, {165, .100f, 0, -12, -34, .58f, .060f, .24f, .02f},
      {145, .080f, 18, 0, -24, .52f, .056f, .22f, .03f}, {128, .045f, 44, 12, -14, .43f, .050f, .18f, .04f}, {115, .005f, 70, 26, -8, .33f, .044f, .14f, .05f}, {-112, -.010f, -104, -80, -50, .34f, .040f, .04f, .06f}};
    for (auto &k : ar) meche1(k, p++, M_CHEVEU_FOND);
    static const Mc mi[] = { // grandes mèches de devant : du bord du front vers l'arrière, en S
      {-88, .030f, -88, -68, -34, .40f, .030f, .02f, .06f}, {-76, .064f, -70, -56, -24, .50f, .036f, .05f, .06f}, {-58, .094f, -50, -45, -10, .57f, .038f, .08f, .05f}, {-38, .100f, -30, -34, -58, .60f, .036f, .10f, .05f}, {-16, .086f, -12, -24, -48, .60f, .040f, .12f, .05f},
      {4, .072f, 2, -14, -38, .59f, .042f, .13f, .05f}, {22, .092f, 12, -5, -30, .56f, .042f, .13f, .05f}, {42, .102f, 26, 3, -22, .51f, .040f, .12f, .05f}, {60, .092f, 42, 11, -16, .44f, .036f, .10f, .05f}, {76, .062f, 62, 19, -12, .37f, .032f, .07f, .06f}, {90, .024f, 86, 28, -8, .30f, .028f, .04f, .06f},
      {100, -.020f, 108, 40, -4, .23f, .022f, .02f, .06f}, {-30, .122f, -22, -40, -8, .46f, .028f, .12f, .03f}, {14, .124f, 0, -18, 6, .48f, .030f, .15f, .03f}, {48, .122f, 22, -4, -44, .46f, .030f, .15f, .03f}, {-66, .110f, -52, -52, -76, .44f, .024f, .10f, .03f}};
    int q = 0; for (auto &k : mi) {
      meche1(k, p++, M_CHEVEU, (q & 1) ? .32f : -.28f); // mèche mère + deux pointes qui s'en détachent
      Mc f = k; f.phi += 6 + 4 * hach(q, 11); f.phiT += 16 + 14 * hach(q, 12); f.L *= .74f + .12f * hach(q, 13); f.w *= .55f; f.dz += .012f; meche1(f, p++, M_CHEVEU, .2f);
      f = k; f.phi -= 5 + 4 * hach(q, 14); f.phiT -= 14 + 16 * hach(q, 15); f.L *= .62f + .16f * hach(q, 16); f.w *= .50f; f.dz -= .010f; meche1(f, p++, M_CHEVEU, -.2f); q++;
    }
    static const Mc fi[] = { // mèches fines qui s'échappent
      {-80, .080f, -76, -60, -14, .56f, .0060f, .02f, .07f}, {-50, .112f, -40, -38, -70, .66f, .0070f, .06f, .05f}, {-8, .100f, -6, -20, 6, .64f, .0075f, .08f, .06f}, {34, .112f, 16, -8, -44, .60f, .0080f, .10f, .06f}, {72, .080f, 60, 17, -20, .32f, .0070f, .05f, .07f}, {-96, .000f, -100, -84, -40, .40f, .0060f, .00f, .06f}};
    for (auto &k : fi) meche1(k, p++, M_CHEVEU);
    // encadrement du visage
    mecheLoc(V3(.020f, .092f, .062f), V3(.040f, .074f, .110f), V3(.060f, .036f, .104f), V3(.0600f, -.0030f, .098f), .0120f, p++); mecheLoc(V3(-.012f, .092f, .064f), V3(-.036f, .078f, .110f), V3(-.056f, .042f, .102f), V3(-.0560f, .0080f, .094f), .0100f, p++, M_CHEVEU, -.25f);
    mecheLoc(V3(.004f, .084f, .072f), V3(.012f, .060f, .116f), V3(.004f, .034f, .116f), V3(-.0120f, .0100f, .112f), .0045f, p++);
    mecheLoc(V3(.060f, .070f, .030f), V3(.092f, .024f, .062f), V3(.078f, -.052f, .070f), V3(.118f, -.118f, .036f), .0175f, p++); mecheLoc(V3(.064f, .050f, .024f), V3(.104f, .010f, .046f), V3(.098f, -.030f, .050f), V3(.150f, -.070f, .020f), .0110f, p++, M_CHEVEU, -.2f);
    mecheLoc(V3(-.060f, .070f, .030f), V3(-.092f, .030f, .058f), V3(-.076f, -.044f, .066f), V3(-.106f, -.112f, .040f), .0165f, p++, M_CHEVEU, -.25f); mecheLoc(V3(-.064f, .050f, .024f), V3(-.104f, .014f, .040f), V3(-.092f, -.020f, .046f), V3(-.134f, -.058f, .020f), .0100f, p++);
  }
  void sdf(V3 p, Res &r) const override {
    float c = sdCone2(p, S.cou - T.y * .03f, H.mon(V3(0, -.055f, -.025f)), .056f, .048f); for (float s : {-1.f, 1.f}) c = smin(c, sdCone2(p, H.mon(V3(s * .050f, -.050f, -.006f)), S.cou + T.x * (s * .014f) + T.y * -.030f + T.z * .066f, .015f, .010f), .012f); r.u(c, M_PEAU, P_COU);
    static const bool orbe = std::getenv("ORBE") != nullptr; if (orbe) r.u(len(p - paume) - .075f, M_COEUR, 990); // contrôle : sphère de 7,5 cm au creux de la main
    // combinaison sous l'armure
    V3 b = T.loc(p); float d = sdEll(b - V3(0, -.145f, -.018f), V3(.165f, .160f, .092f)); d = smin(d, sdEll(b - V3(0, -.020f, -.024f), V3(.160f, .050f, .062f)), .05f); d = smin(d, sdCaps(p, S.cou + T.y * -.22f - T.z * .03f, S.bassin, .080f), .08f); d = smin(d, sdEll(S.rBassin.loc(p), V3(.135f, .090f, .095f)), .05f); r.u(d, M_COMBI, P_CORPS);
    auto br = [&](const Membre &m, int k) { float a = std::min(sdCone2(p, m.a, m.b, .056f, .044f), sdCone2(p, m.b, m.c, .046f, .034f)); r.u(a, M_COMBI, k); }; br(S.bG, P_CORPS + 1); br(S.bD, P_CORPS + 2);
    auto ja = [&](const Membre &m, int k) { float a = std::min(sdCone2(p, m.a, m.b, .084f, .058f), sdCone2(p, m.b, m.c, .058f, .040f)); r.u(a, M_COMBI, k); }; ja(S.jG, P_CORPS); ja(S.jD, P_CORPS);
  }

  // ── peinture du visage, coordonnées locales de la tête ──
  void visage(const Impact &h, Mat &m, V3 q) const {
    float x = q.x, y = q.y, u = std::fabs(x); V2 p(x, y), k(u, y);
    const V3 encre = hex(0x1a0d2a);
    // normale lissée : un seul bord d'ombre propre
    V3 e = norm((q - V3(0, -.012f, -.03f)) / V3(.092f * .092f, .150f * .150f, .125f * .125f)); m.sansPortee = false;
    (void)h; V3 nl = norm(mix(H.dirLoc(h.n), e, .82f)); const_cast<Impact &>(h).nOmb = H.dirMon(nl);
    auto ombrer = [&](float c) { m.base = mix(m.base, m.ombre, c); };
    if (x > 0 && q.z < .035f && y < .12f) ombrer(1);
    if (q.z < .02f) return;
    // ombre dessinée : côté droit de l'image (joue, tempe), avec facette de pommette
    static const V2 om[] = {{.036f, .130f}, {.049f, .030f}, {.060f, .006f}, {.0575f, -.018f}, {.0405f, -.052f}, {.0330f, -.078f}, {.0245f, -.104f}, {.0150f, -.127f}, {.030f, -.150f}, {.10f, -.12f}, {.10f, .130f}};
    ombrer(dans(sdPoly2(p, om, 11)));
    { V3 L = norm(CHOC + V3(-.02f, -.10f, .16f) - h.p); if (y < -.040f && dot(H.dirMon(nl), L) > .70f) m.base = hex(0xfff0f0), m.ombre = hex(0xf0cfe6), m.ombre2 = m.ombre; } // menton et mâchoire léchés par l'explosion
    // orbites : ombre anguleuse sous l'arcade
    static const V2 ob[] = {{.0040f, .0060f}, {.0230f, .0085f}, {.0480f, .0210f}, {.0660f, .0230f}, {.0640f, .0040f}, {.0520f, -.0040f}, {.0200f, -.0070f}, {.0080f, -.0180f}, {.0045f, -.0120f}};
    ombrer(dans(sdPoly2(k, ob, 9)));
    // nez : flanc et ombre triangulaire sous la pointe
    static const V2 nz[] = {{-.0010f, -.0520f}, {.0095f, -.0555f}, {.0115f, -.0600f}, {.0010f, -.0655f}, {-.0060f, -.0590f}}; ombrer(dans(sdPoly2(p, nz, 5)));
    static const V2 nf[] = {{.0015f, .0040f}, {.0040f, -.0150f}, {.0050f, -.0350f}, {.0095f, -.0555f}, {.0020f, -.0480f}, {.0005f, -.0200f}}; ombrer(dans(sdPoly2(p, nf, 6)));
    // fissures de lave dans la peau : pommettes + front (même motif que l'armure)
    static const struct { V2 a, b; float ra, rb; } fl[] = {
      {{.0465f, -.0135f}, {.0530f, -.0265f}, .0012f, .0027f}, {{.0530f, -.0265f}, {.0468f, -.0385f}, .0027f, .0024f}, {{.0468f, -.0385f}, {.0540f, -.0515f}, .0024f, .0016f}, {{.0540f, -.0515f}, {.0505f, -.0625f}, .0016f, .0003f},
      {{.0530f, -.0265f}, {.0610f, -.0330f}, .0018f, .0013f}, {{.0610f, -.0330f}, {.0615f, -.0450f}, .0013f, .0002f}, {{.0468f, -.0385f}, {.0385f, -.0425f}, .0017f, .0011f}, {{.0385f, -.0425f}, {.0350f, -.0520f}, .0011f, .0002f},
      {{-.0500f, -.0130f}, {-.0555f, -.0260f}, .0010f, .0022f}, {{-.0555f, -.0260f}, {-.0490f, -.0370f}, .0022f, .0014f}, {{-.0490f, -.0370f}, {-.0520f, -.0490f}, .0014f, .0002f},
      {{.0010f, .0740f}, {-.0035f, .0570f}, .0022f, .0026f}, {{-.0035f, .0570f}, {.0032f, .0430f}, .0026f, .0020f}, {{.0032f, .0430f}, {-.0008f, .0250f}, .0020f, .0002f}, {{-.0035f, .0570f}, {-.0125f, .0480f}, .0016f, .0002f}};
    { float best = 9, dn = 9; for (auto &g : fl) { V2 e2 = g.b - g.a, w = p - g.a; float t = sat(dot(w, e2) / dot(e2, e2)), d = len(w - e2 * t), r = mix(g.ra, g.rb, t); best = std::min(best, d / r); dn = std::min(dn, d - r); }
      if (best < 1) { bool c = best < .40f; m.base = m.ombre = m.ombre2 = c ? hex(0xffd49a) : hex(0xff2c48); m.emission = c ? V3(1.1f, .40f, .14f) : V3(.62f, .02f, .05f); } else if (dn < .0011f) m.base = m.ombre = m.ombre2 = hex(0x4a1030); }

    // ── yeux ──
    V2 I(.0130f, -.0175f), O(.0600f, .0050f), hC(.0310f, .0045f), bC(.0370f, -.0270f); // coin interne, externe, contrôles haut/bas
    std::vector<V2> oe; for (int i = 0; i <= 10; i++) oe.push_back(bez2(I, bC, O, i / 10.f)); for (int i = 1; i < 10; i++) oe.push_back(bez2(O, hC, I, i / 10.f));
    float dO = sdPoly2(k, oe); if (dO < .012f) {
      float in = dans(dO); V3 scl = hex(0x160a1c); m.base = mix(m.base, scl, in); m.ombre = mix(m.ombre, scl, in); m.ombre2 = mix(m.ombre2, scl, in);
      V2 ci(x > 0 ? .0305f : .0400f, -.0100f); float di = len(k - ci); // regard vers le bas à gauche de l'image
      if (in > .5f && di < .0098f) {
        float pu = sdEll2(k, ci, V2(.0018f, .0085f)); V3 ir = di < .0038f ? hex(0xffb04a) : di < .0082f ? hex(0xf5143c) : hex(0x7a0424);
        m.base = m.ombre = m.ombre2 = ir; m.emission = di < .0038f ? V3(.9f, .25f, .04f) : di < .0082f ? V3(.75f, .02f, .05f) : V3(.10f, 0, .01f);
        if (pu < 0) m.base = m.ombre = m.ombre2 = hex(0x12030c), m.emission = V3(0);
        if (len(k - ci - V2(x > 0 ? .0030f : .0030f, .0035f)) < .0019f) m.base = m.ombre = m.ombre2 = V3(1), m.emission = V3(1, .8f, .8f);
      }
    }
    float tr = trait2(k, V2(.0095f, -.0195f), hC + V2(0, .0008f), V2(.0670f, .0095f), .0022f, .0066f, .0008f);      // paupière du haut
    tr = std::min(tr, trait2(k, V2(.0170f, -.0195f), bC, V2(.0600f, .0045f), .0006f, .0018f, .0014f));                // bas de l'œil
    tr = std::min(tr, trait2(k, V2(.0180f, -.0040f), V2(.0360f, .0100f), V2(.0600f, .0135f), .0004f, .0014f, .0004f)); // pli de la paupière
    tr = std::min(tr, trait2(k, V2(.0070f, .0010f), V2(.0330f, .0125f), V2(.0735f, .0345f), .0070f, .0088f, .0004f));  // sourcil
    tr = std::min(tr, trait2(k, V2(.0030f, .0100f), V2(.0040f, .0030f), V2(.0062f, -.0050f), .0004f, .0014f, .0004f)); // froncement
    // nez
    tr = std::min(tr, trait2(p, V2(-.0050f, -.0020f), V2(-.0012f, -.0300f), V2(-.0052f, -.0560f), .0002f, .0012f, .0022f));
    tr = std::min(tr, trait2(p, V2(-.0055f, -.0560f), V2(-.0035f, -.0665f), V2(.0085f, -.0595f), .0018f, .0020f, .0006f));
    tr = std::min(tr, trait2(p, V2(.0105f, -.0500f), V2(.0140f, -.0560f), V2(.0110f, -.0605f), .0003f, .0012f, .0005f));

    // ── sourire carnassier ──
    V2 G(-.0370f, -.0800f), D(.0480f, -.0680f); // coins
    std::vector<V2> bo; const V2 h1(-.010f, -.0900f), h2(.020f, -.0890f), b1(-.018f, -.1100f), b2(.030f, -.1110f);
    auto cub = [](V2 A, V2 B, V2 C, V2 E, float t) { float s = 1 - t; return A * (s * s * s) + B * (3 * s * s * t) + C * (3 * s * t * t) + E * (t * t * t); };
    for (int i = 0; i <= 14; i++) bo.push_back(cub(G, b1, b2, D, i / 14.f)); for (int i = 1; i < 14; i++) bo.push_back(cub(D, h2, h1, G, i / 14.f));
    float dB = sdPoly2(p, bo); if (dB < .006f) {
      float in = dans(dB); if (in > 0) {
        float t = sat((x - G.x) / (D.x - G.x)), yh = cub(G, h1, h2, D, t).y, yb = cub(G, b1, b2, D, t).y, v = sat((yh - y) / std::max(1e-4f, yh - yb));
        V3 de = hex(0xf4effa), deo = hex(0xb9a8d2); if (v < .20f) de = deo; // ombre de la lèvre
        m.base = mix(m.base, de, in); m.ombre = mix(m.ombre, deo, in); m.ombre2 = mix(m.ombre2, hex(0x7a689c), in);
        float ink = 1e9f, pasD = .0088f, xx = x - .002f; float fx = xx / pasD - std::floor(xx / pasD + .5f); ink = std::min(ink, std::fabs(fx) * pasD - .00045f); // séparations
        float mi = v - (.56f + .02f * std::sin(x * 300)); ink = std::min(ink, std::fabs(mi) * (yh - yb) - .0006f);                                              // jonction des mâchoires
        for (float cx : {-.0205f, .0245f}) { V2 f[3] = {{cx - .0048f, yh}, {cx + .0048f, yh}, {cx + .0004f, yh - (yh - yb) * .93f}}; float df = sdPoly2(p, f, 3); if (df < 0) ink = 1e9f, m.base = mix(m.base, hex(0xffffff), in); ink = std::min(ink, std::fabs(df) - .0006f); } // canines
        if (ink < 0) m.trait = std::max(m.trait, .85f * in);
      }
      tr = std::min(tr, std::fabs(dB) - mix(.0009f, .0016f, sat((y + .11f) / .03f)));
    }
    tr = std::min(tr, trait2(p, V2(.0460f, -.0560f), V2(.0535f, -.0640f), V2(.0500f, -.0760f), .0004f, .0018f, .0006f));  // pli de la joue (coin relevé)
    tr = std::min(tr, trait2(p, V2(-.0370f, -.0680f), V2(-.0430f, -.0740f), V2(-.0400f, -.0850f), .0004f, .0016f, .0006f));
    tr = std::min(tr, trait2(p, V2(.0185f, -.0540f), V2(.0330f, -.0580f), V2(.0390f, -.0660f), .0003f, .0012f, .0003f));  // sillon
    tr = std::min(tr, trait2(p, V2(-.0060f, -.1180f), V2(.0020f, -.1205f), V2(.0110f, -.1175f), .0003f, .0012f, .0003f)); // menton
    m.encre = encre; if (tr < 0) m.trait = 1;
  }

  float brasier(V3 p, V3 n, V3 &c, float gain = 1) const { // renvoie l'intensité reçue de l'explosion
    V3 L = CHOC + V3(-.02f, -.10f, .16f) - p; float d = len(L), e = dot(n, L) / d, R = .17f / d, I = gain * std::pow(sat((e + R) / (1 + R)), 3.f) * std::exp(-d * d / (1.1f * 1.1f)) + .85f * std::exp(-len2(p - CHOC) / (.056f * .056f)) * sat(.35f + e);
    if (I > .80f) c = hex(0xfff4ec); else if (I > .55f) c = hex(0xffd3e2); else if (I > .36f) c = hex(0xc79ee6); else if (I > .22f) c = hex(0x7a58ae); else c = c * mix(V3(.56f, .50f, .62f), V3(.86f, .82f, .90f), sstep(-.3f, .5f, e));
    return I;
  }
  void galon(const Impact &h, Mat &m) const { // pans : liseré doré sur les bords, deux ou trois plis dessinés
    float u = h.uv.x, v = h.uv.y; for (int k = 0; k < 5; k++) { float c = .14f + .18f * k + .03f * std::sin(v * 5 + k * 2.1f), a = .06f + .2f * hach(k, 81), b = a + .35f + .4f * hach(k, 82); if (v > a && v < b && std::fabs(u - c) < .0085f * std::sin(PI * std::pow((v - a) / (b - a), .7f))) m.trait = 1; }
    float d = std::min(u, 1 - u); if (d > .025f && d < .050f) m.base = hex(0xd9ac6c), m.ombre = hex(0x7a4a38), m.ombre2 = hex(0x4a2430); }
  void plisDessines(const Impact &h, Mat &m) const { // cape : ombre portée du corps près de l'attache, traits de plis effilés, galon le long de l'ourlet
    float u = h.uv.x, v = h.uv.y; if (v < .16f + .07f * std::sin(u * 40) + .05f * std::sin(u * 17 + 1)) m.base = m.ombre, m.ombre = m.ombre2;
    float W = mix(.45f, 1.9f, v); for (int k = 0; k < 15; k++) { float a = .02f + .28f * hach(k, 61), b = a + .24f + .40f * hach(k, 62), c = .13f + .87f * (k + .5f) / 15 + .010f * std::sin(v * (5 + 3 * hach(k, 63)) + k); if (v < a || v > b) continue; float t = (v - a) / (b - a), w = .0032f * std::sin(PI * std::pow(t, .7f)); if (std::fabs(u - c) * W < w) { m.trait = 1; return; } }
    if (u > .50f && v > .16f) for (int k = 0; k < 9; k++) { float a = .16f + .30f * hach(k, 91), b = a + .30f + .40f * hach(k, 92), c = .53f + .052f * k + .012f * std::sin(v * 4 + k * 2.3f); if (v < a || v > b) continue; float t = (v - a) / (b - a), w = (.0075f + .0085f * hach(k, 93)) * std::sin(PI * std::pow(t, .8f)), x = u - c; if (x > -w && x < w * .55f) m.ombre = m.ombre2 = hex(0x8c1737), m.base = hex(0xc42546); }
    if (v > .955f && v < .972f) m.base = hex(0xd9ac6c), m.ombre = hex(0x7a4a38), m.ombre2 = hex(0x4a2430);
  }
  void matiere(Impact &h, Mat &m) const override {
    const V3 n0 = h.n; if (h.mat == M_CAPE || h.mat == M_DOUBLURE || h.mat == M_TISSU) h.n = norm(h.n + h.v * 1.5f); // pli : encre adoucie
    if (h.mat == M_PEAU) {
      m = matiere3(0xdcd2e6, 0x9883b6, 0x584678, 0x1a0d2a); m.seuil = .02f;
      V3 q = H.loc(h.p); float an = std::fabs(std::atan2(q.x, q.z + .02f));
      if (h.part == P_TETE && q.y > tImpl(an)) { m = matiere3(0xa79fcb, 0x7d72ab, 0x4a3f7a, 0x241a40); return; }
      if (h.part == P_TETE) visage(h, m, q);
      else { m.rim = .8f; V3 n = H.loc(h.p); if (n.y > -.168f + .10f * std::fabs(n.x + .01f) || n.x > .022f) m.base = m.ombre, m.ombre = m.ombre2; } // ombre du menton sur le cou
    } else if (h.mat == M_OREILLE) {
      m = matiere3(0xdcd2e6, 0x9883b6, 0x584678, 0x1a0d2a); m.seuil = -2; float u = h.uv.x, v = h.uv.y; // pavillon creusé, anneau d'or
      if (u > .30f && u < .30f + .52f * (1 - .6f * v) && v > .08f && v < .80f) m.base = hex(0x9883b6); if (u > .40f && u < .40f + .26f * (1 - .7f * v) && v > .14f && v < .62f) m.base = hex(0x5e4a80);
      if (v > .60f && v < .665f) m.base = hex(0xe9b75e); else if ((v > .585f && v <= .60f) || (v >= .665f && v < .68f)) m.base = hex(0x3a1c30); m.ombre = m.ombre2 = m.base * V3(.72f, .66f, .84f);
    } else if (h.mat == M_CHEVEU || h.mat == M_CHEVEU_FOND) {
      m = h.mat == M_CHEVEU ? matiere3(0xf3f1fa, 0xaaa1cf, 0x6a5d9c, 0x241a40) : matiere3(0xd3cde6, 0x8d82b8, 0x54478a, 0x241a40);
      // ombrage peint le long de la mèche : bord éclairé côté choc, bord sombre de l'autre, reflet effilé, filets
      const AttrM &a = am[h.part - P_CHEV]; float v = h.uv.y, w = a.inv ? 1 - h.uv.x : h.uv.x; bool fond = h.mat == M_CHEVEU_FOND;
      V3 clair = fond ? hex(0xb9afd8) : hex(0xe9e5f5), som = fond ? hex(0x7f73ad) : hex(0xa196ca), deep = fond ? hex(0x53468a) : hex(0x6c5fa2), blanc = fond ? hex(0xd2cbe8) : hex(0xffffff);
      float b = mix(.30f, .60f, sstep(.02f, .42f, v)) + .07f * std::sin(v * 11 + a.h * 6.3f) + .10f * sstep(.6f, 1.f, v); V3 c = w > b ? som : clair;
      if (w > b + .27f + .05f * std::sin(v * 9 + a.h * 9)) c = deep; if (v < .10f + .05f * a.h) c = v < .055f ? deep : som;
      float re = std::fabs(w - .20f - .05f * a.h) - .085f * std::sqrt(std::max(0.f, 1 - std::pow((v - .36f - .12f * a.h) / .17f, 2.f))); if (re < 0 && std::fabs(v - .36f - .12f * a.h) < .17f) c = blanc;
      float fi = std::fabs(w - .47f - .06f * std::sin(v * 5 + a.h * 20)) - .012f; if (fi < 0 && v > .12f && v < .74f && a.h > .35f) c = som * .86f;
      m.base = c; m.ombre = c * V3(.74f, .70f, .84f); m.ombre2 = m.ombre; m.seuil = -2; m.seuil2 = -2; m.epais = h.part >= P_CHEV + 57 && h.part < P_CHEV + 63 ? .40f * (1 - sstep(.72f, .94f, v)) : .75f * (1 - .85f * sstep(.90f, 1.f, v)); m.eclat = .4f;
    } else if (h.mat == M_CORNE) {
      float t = h.uv.y * (h.part > P_CORNE ? .80f : 1.f), f = t * 15 - std::floor(t * 15), q = dot(h.n, norm(V3(-.55f, .30f, .78f))); // quatre aplats + anneaux dessinés
      V3 c = q > .93f ? hex(0xa294b8) : q > .55f ? hex(0x67587a) : q > .05f ? hex(0x3f3252) : hex(0x1f1730); c = mix(c, c * V3(.42f, .36f, .50f), sstep(.42f, .95f, t)); if (t < .86f && f > .60f && f < .80f) c = c * V3(.58f, .54f, .66f); if (t < .86f && f > .80f && f < .90f && q > .3f) c = mix(c, hex(0xc4b8dc), .45f);
      m.base = c; m.ombre = c * V3(.60f, .55f, .70f); m.ombre2 = m.ombre; m.seuil = -2; m.encre = hex(0x0e0716); lave(h, m);
    } else if (h.mat == M_OBSI || h.mat == M_OBSI2 || h.mat == M_ACIER || h.mat == M_COL) { // aplats : une teinte par facette selon son orientation
      const V3 La = norm(V3(-.50f, .42f, .76f)); bool bord = h.uv.y >= 9.9f, o2 = h.mat == M_OBSI2; float z = bord ? h.uv.y - 10 : h.uv.y, q = dot(h.n, La) + (z - .5f) * .10f;
      static const V3 R1[5] = {hex(0x140e24), hex(0x241b3c), hex(0x3b2f5e), hex(0x5a4b88), hex(0x9a8bd0)}; int k = q > .955f ? 4 : q > .74f ? 3 : q > .42f ? 2 : q > .05f ? 1 : 0; if (o2 && k > 0) k--; V3 c = R1[k]; if (o2) c = c * 1.12f;
      V3 sc = Cam.proj(h.p); if (h.mat == M_OBSI && k >= 2 && h.uv.x > .007f) { float f = (sc.x * .86f + sc.y * .52f) / 92 + z * 3; f -= std::floor(f); if ((f > .30f && f < .43f) || (f > .47f && f < .50f)) c = mix(c, R1[std::min(4, k + 1)], .75f); } // éclat vitreux en biais
      if (h.mat == M_ACIER) c = hex(0x6d5f96) * (.55f + .45f * sat(q + .3f)); float I = 0; if (h.part >= P_ARM + 62 && h.part < P_ARM + 68) { // gantelet droit : la lumière grimpe le long de l'avant-bras, par paliers francs ; dos de la main en deux tons
        float k = (h.part >= P_ARM + 66 ? .37f - 2.35f * len(h.p - CHOC) : (.41f - len(h.p - CHOC)) / .30f - .42f) + .85f * dot(h.n, norm(V3(-.62f, -.30f, .72f))) + .10f * (z - .5f); I = k > 1.16f ? .85f : k > .86f ? .60f : k > .60f ? .40f : k > .38f ? .25f : 0;
        if (I > .8f) c = hex(0xfff0ec); else if (I > .55f) c = hex(0xffd0e2); else if (I > .36f) c = hex(0xc398e4); else if (I > .2f) c = hex(0x7a58ae); else c = c * V3(.72f, .66f, .78f);
      } else if (h.mat != M_COL) I = brasier(h.p, h.n, c, o2 ? .94f : 1.f);
      m.encre = hex(0x07040d); m.eclat = h.part >= P_ARM + 60 && h.part < P_ARM + 80 ? .12f : .5f; float d = h.uv.x;
      if (h.mat == M_COL) { c = bord ? hex(0x4a3d70) : hex(0x5a1030); if (bord && d < .012f) c = hex(0xb98a5a); else if (bord && d < .020f) c = hex(0x2a2042); }
      else if (h.mat == M_OBSI && bord && d < .0046f) c = I > .36f ? hex(0xffe9b0) : q > .4f ? hex(0xd9ac6c) : hex(0x8a5c40); else if (o2 && bord && d < .0026f) c = I > .36f ? hex(0xffffff) : mix(c, hex(0xb5a7e6), .55f);
      if (h.part >= P_ARM + 80 && h.part < P_ARM + 120) { float g = std::exp(-len2(h.p - paume) / (.19f * .19f)) * sat(.12f + dot(h.n, norm(paume - h.p))); c = g > .66f ? hex(0xff9aa6) : g > .50f ? hex(0xdb3a5e) : g > .34f ? hex(0x86204c) : g > .20f ? mix(c, hex(0x4a1338), .75f) : c * .85f; } // lumière de l'orbe
      m.base = c; m.ombre = c * V3(.52f, .46f, .62f); m.ombre2 = c * V3(.36f, .32f, .46f); m.seuil = -2; lave(h, m);
    } else if (h.mat == M_COEUR) { // table incandescente, chanfreins cramoisis
      bool bord = h.uv.y >= 9.9f; float q = dot(h.n, norm(V3(-.5f, .4f, .76f))); V3 c = bord ? (q > .75f ? hex(0xff8a6a) : q > .45f ? hex(0xf0264a) : hex(0xa00a34)) : mix(hex(0xff9a5a), hex(0xfff4dc), sstep(.002f, .009f, h.uv.x));
      m.base = m.ombre = m.ombre2 = c; m.emission = bord ? V3(1.0f, .04f, .08f) : V3(2.4f, 1.1f, .55f); m.epais = .8f; m.encre = hex(0x3a0418);
    } else if (h.mat == M_TISSU) { m = matiere3(0x9c1838, 0x5c0d32, 0x300720, 0x16030f); m.seuil = .30f; galon(h, m);
    } else if (h.mat == M_GRIFFE) { m = matiere3(0xd9cff2, 0x7e6fae, 0x3d3258, 0x07040d); m.reflet = hex(0xffffff); m.spec = .12f; m.seuil = .35f; m.epais = .55f; }
    else if (h.mat == M_DOUBLURE) { m = matiere3(0xa81b3c, 0x5e0d33, 0x300720, 0x16030f); m.seuil = .36f; plisDessines(h, m); }
    else if (h.mat == M_CAPE) { m = matiere3(0x463c66, 0x251c3c, 0x120c20, 0x07040d); m.seuil = .42f; if (h.part > P_CAPE) galon(h, m); else if (h.uv.x < .11f) { float v = h.uv.y; for (int k = 0; k < 4; k++) { float c = .018f + .024f * k + .004f * std::sin(v * 7 + k), a = .10f + .15f * hach(k, 71), b = a + .5f + .2f * hach(k, 72); if (v > a && v < b && std::fabs(h.uv.x - c) < .0016f * std::sin(PI * (v - a) / (b - a))) m.trait = 1; } if (v > .955f && v < .972f) m.base = hex(0xd9ac6c), m.ombre = hex(0x7a4a38); } }
    else { m = matiere3(0x3a3150, 0x211a34, 0x110b1e, 0x07040d); V3 c = m.base; if (brasier(h.p, h.n, c, .72f) > .22f) m.base = m.ombre = m.ombre2 = c, m.seuil = -2; } // combinaison
    if ((h.mat == M_TISSU || h.mat == M_CAPE) && h.part > P_CAPE) { V3 c = m.base; float I = brasier(h.p, n0, c, .90f); if (I > .36f) m.base = m.ombre = m.ombre2 = mix(m.base, c, .62f); } // pans éclairés par dessous
    if (h.mat == M_GRIFFE && h.part >= P_ARM + 80) { float g = dot(h.n, norm(paume - h.p)); m.seuil = -2; m.base = m.ombre = m.ombre2 = g > .55f ? hex(0xff8f98) : g > .05f ? hex(0xb0486c) : dot(h.n, norm(V3(-.5f, .6f, .62f))) > .45f ? hex(0xf1ebfb) : hex(0x9485c4); }
    if (h.mat == M_GRIFFE && h.part < P_ARM + 80) { V3 c = m.base; if (brasier(h.p, h.n, c, 1.f) > .36f) m.base = m.ombre = m.ombre2 = c, m.seuil = -2; m.eclat = .12f; }
  }
};
int main(int ac, char **av) { return lancer(ac, av, Rival(), cameraScene()); }
