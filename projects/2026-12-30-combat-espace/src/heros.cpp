// heros.cpp — le héros (énergie cyan). Volumes en SDF, cheveux / écharpe en maillages, visage et détails « dessinés » par-dessus.
#include "scene.hpp"

// ───────────────────────── petits outils de dessin 2D ─────────────────────────
// Forme : aplat à contour lissé (Catmull-Rom fermé). Plume : trait à pression variable. Unités libres (cm sur le visage, px sur le corps).
struct Forme {
  std::vector<V2> v; V2 mn{1e9f, 1e9f}, mx{-1e9f, -1e9f};
  Forme() {}
  Forme(std::vector<V2> p, bool lisse = true, int n = 6) {
    int m = (int)p.size(); if (!lisse) v = p; else for (int i = 0; i < m; i++) { V2 a = p[(i + m - 1) % m], b = p[i], c = p[(i + 1) % m], d = p[(i + 2) % m]; for (int k = 0; k < n; k++) { float f = k / (float)n; v.push_back((b * 2 + (c - a) * f + (a * 2 - b * 5 + c * 4 - d) * (f * f) + (b * 3 - a - c * 3 + d) * (f * f * f)) * .5f); } }
    for (auto &q : v) mn = V2(std::min(mn.x, q.x), std::min(mn.y, q.y)), mx = V2(std::max(mx.x, q.x), std::max(mx.y, q.y));
  }
  float sd(V2 p) const { float bx = std::max(std::max(mn.x - p.x, p.x - mx.x), std::max(mn.y - p.y, p.y - mx.y)); if (bx > 2.f) return bx; return sdPoly2(p, v.data(), (int)v.size()); }
  bool in(V2 p) const { if (p.x < mn.x || p.y < mn.y || p.x > mx.x || p.y > mx.y) return false; return sdPoly2(p, v.data(), (int)v.size()) < 0; }
};
struct Plume {
  std::vector<V2> q; std::vector<float> w; V2 mn{1e9f, 1e9f}, mx{-1e9f, -1e9f};
  Plume() {}
  Plume(std::vector<V2> p, std::vector<float> l, int n = 28) {
    int m = (int)p.size() - 1; for (int i = 0; i <= n; i++) {
      float f = i / (float)n * m; int k = std::min((int)f, m - 1); f -= k; V2 b = p[k], c = p[k + 1], a = k > 0 ? p[k - 1] : b * 2 - c, d = k + 2 <= m ? p[k + 2] : c * 2 - b;
      q.push_back((b * 2 + (c - a) * f + (a * 2 - b * 5 + c * 4 - d) * (f * f) + (b * 3 - a - c * 3 + d) * (f * f * f)) * .5f);
      float g = i / (float)n * (l.size() - 1); int j = std::min((int)g, (int)l.size() - 2); w.push_back(mix(l[j], l[j + 1], g - j) * .5f);
    }
    float W = 0; for (float x : w) W = std::max(W, x); for (auto &r : q) mn = V2(std::min(mn.x, r.x - W), std::min(mn.y, r.y - W)), mx = V2(std::max(mx.x, r.x + W), std::max(mx.y, r.y + W));
  }
  float sd(V2 p) const { // négatif dans le trait
    float bx = std::max(std::max(mn.x - p.x, p.x - mx.x), std::max(mn.y - p.y, p.y - mx.y)); if (bx > .5f) return bx; float d = 1e9f;
    for (size_t i = 0; i + 1 < q.size(); i++) { V2 e = q[i + 1] - q[i], r = p - q[i]; float t = sat(dot(r, e) / std::max(1e-9f, dot(e, e))); d = std::min(d, len(r - e * t) - mix(w[i], w[i + 1], t)); } return d;
  }
};
struct Grille2 { // distance 2D précalculée (contour du visage)
  float x0, y0, pas; int n; std::vector<float> d;
  void cuire(const Forme &f, float a, float b, float taille, int N) { x0 = a; y0 = b; n = N; pas = taille / (N - 1); d.resize(N * N);
#pragma omp parallel for
    for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) d[j * N + i] = sdPoly2(V2(x0 + i * pas, y0 + j * pas), f.v.data(), (int)f.v.size()); }
  float at(V2 p) const { float x = clampf((p.x - x0) / pas, 0, n - 1.001f), y = clampf((p.y - y0) / pas, 0, n - 1.001f); int i = (int)x, j = (int)y; x -= i; y -= j; const float *q = &d[j * n + i]; return mix(mix(q[0], q[1], x), mix(q[n], q[n + 1], x), y); }
};

enum { M_PEAU = 1, M_VISAGE, M_CHEV, M_BLANC, M_OR, M_NUIT, M_NOYAU, M_BANDE, M_ECH, M_ECHD, M_CUIR, M_BLANC2, M_CHEVM, M_CHEVA };
enum { P_TETE = 1, P_OREILLE, P_COU, P_CALOTTE, P_BUSTE, P_PLASTRON, P_CEINT, P_BG = 20, P_BD = 30, P_JG = 40, P_JD = 50, P_ECH = 60, P_EPAUL = 70, P_BOUCLE = 80, P_PAN = 84, P_COL = 88, P_PLAQ = 90, P_PEC = 93, P_GORGE = 95, P_ETOILE = 96, P_COEUR = 97, P_VOLE = 99, P_MECHE = 100 };

// Segment de membre : w = axe a→b, v = « devant », u = côté
struct Os { V3 a, u, v, w; float L = 0; V3 loc(V3 p) const { V3 q = p - a; return {dot(q, u), dot(q, v), dot(q, w)}; } V3 mon(V3 q) const { return a + u * q.x + v * q.y + w * q.z; } };
inline Os os(V3 a, V3 b, V3 devant) { Os o; o.a = a; o.w = norm(b - a); o.L = len(b - a); o.v = norm(devant - o.w * dot(devant, o.w)); o.u = cross(o.v, o.w); return o; }
// tronc de cône à n pans (gantelets, bottes) : pans francs, arêtes légèrement cassées
inline float pans(V3 l, int n, float rot, float w0, float w1, float r0, float r1, float k) {
  float d = -1e9f, t = (l.z - w0) / (w1 - w0), r = mix(r0, r1, clampf(t, -.2f, 1.2f)), c = 1 / std::sqrt(1 + (r1 - r0) * (r1 - r0) / ((w1 - w0) * (w1 - w0)));
  for (int i = 0; i < n; i++) { float a = rot + 2 * PI * i / n; float e = (l.x * std::cos(a) + l.y * std::sin(a) - r) * c; d = d < -1e8f ? e : smax(d, e, k); }
  return smax(d, std::max(w0 - l.z, l.z - w1), k);
}
inline float phal(V3 p, V3 a, V3 b, V3 x, float hw, float hd, float r) { V3 w = norm(b - a), y = norm(cross(w, x)), c = (a + b) * .5f, q = p - c; V3 xx = cross(y, w); return sdRBox(V3(dot(q, xx), dot(q, y), dot(q, w)), V3(hw, hd, len(b - a) * .5f + r * .9f), r); }

struct Heros : Perso {
  Squelette S; Camera C; Os oG1, oG2, oD1, oD2, oJG1, oJG2, oJD1, oJD2; Repere rEp, rEch; float aBG = 0, aBG2 = 0; V3 T_epD, T_epG; V2 o2, ux, uy; float k2; float zT; Grille2 gVis; V3 Lw, Lt; // Lt : lumière dans le repère de la tête
  Forme fVis, fOrbite, fOrbiteL, fOeilP, fOeilL, fBouche, fDentsH, fLangue, fDentsB, fOmbreVis, fOmbreNez, fOmbreMenton; std::vector<Plume> traitsVis, sourcils, cils; Plume cernP, cernL;

  // ── toile du visage : a vers la droite, b vers le haut de la tête, en cm, telle que VUE par la caméra de la scène
  V2 toile(V3 p) const { V3 q = C.proj(p); V2 d(q.x - o2.x, q.y - o2.y); return V2(dot(d, ux) / k2, dot(d, uy) / k2); }
  V3 pt(float a, float b, float prof) const { V2 q = o2 + ux * (a * k2) + uy * (b * k2); V3 r = C.rayon(q.x, q.y); return C.pos + r * ((zT - prof * .01f) / dot(r, C.Z)); } // prof en cm vers la caméra

  // Pose retouchée : ligne d'action en arc (poing gauche → épaule → flanc étiré → jambe arrière), épaule gauche haute, droite basse.
  static Squelette pose() {
    Squelette s = poseHeros(); V3 poing = s.bG.d; s.cou = V3(-.458f, -.604f, .128f); s.rTorse = repere(s.cou, V3(.40f, -.02f, .92f), V3(-.14f, .985f, .08f));
    s.tete = V3(-.428f, -.408f, .195f); s.rTete.o = s.tete;
    s.bG = bras(V3(-.270f, -.590f, .088f), poing, V3(.75f, -.45f, .25f), V3(-.40f, .06f, -.86f)); s.bD = bras(V3(-.658f, -.656f, .225f), V3(-.455f, -.925f, .72f), V3(-.42f, -.76f, -.25f), V3(-.30f, .92f, .25f));
    s.bassin = V3(-.478f, -1.085f, .000f); s.rBassin = repere(s.bassin, V3(.22f, -.08f, .97f), V3(.10f, .985f, .10f)); s.taille = V3(-.416f, -.920f, .070f);
    V3 haG = s.bassin + s.rBassin.x * .092f - s.rBassin.y * .03f, haD = s.bassin - s.rBassin.x * .092f - s.rBassin.y * .03f;
    s.jG = jambe(haG, V3(-.09f, -1.44f, -.14f), V3(.75f, .45f, .75f), V3(-.10f, -.95f, -.30f)); s.jD = jambe(haD, V3(-.72f, -1.92f, -.34f), V3(-.2f, .3f, .9f), V3(-.2f, -.95f, -.2f)); return s;
  }

  Heros() : S(pose()), C(cameraScene()) {
    oG1 = os(S.bG.a, S.bG.b, S.bG.d - S.bG.b); oG2 = os(S.bG.b, S.bG.d, S.bG.a - S.bG.b + V3(-.2f, 0, .35f)); oD1 = os(S.bD.a, S.bD.b, S.bD.d - S.bD.b); oD2 = os(S.bD.b, S.bD.d, V3(0, 1, .2f));
    oJG1 = os(S.jG.a, S.jG.b, S.jG.a - S.jG.c + V3(0, .3f, .6f)); oJG2 = os(S.jG.b, S.jG.c, (S.jG.b - (S.jG.a + S.jG.c) * .5f)); oJD1 = os(S.jD.a, S.jD.b, V3(.2f, .2f, 1)); oJD2 = os(S.jD.b, S.jD.c, V3(.1f, .1f, 1));
    rEp = repere(V3(), V3(.30f, .14f, .94f), V3(-.55f, .80f, .1f)); rEp.o = S.bG.a + V3(.010f, .016f, .030f) + rEp.z * .030f;
    rEch = repere(S.cou + V3(.010f, .030f, .012f), V3(.38f, -.18f, .90f), S.tete - S.cou); T_epD = S.rTorse.loc(S.bD.a); T_epG = S.rTorse.loc(S.bG.a);
    { V3 v = norm(C.pos - oG1.mon(V3(0, 0, .15f))); aBG = std::atan2(dot(v, oG1.u), dot(v, oG1.v)); v = norm(C.pos - oG2.mon(V3(0, 0, .14f))); aBG2 = std::atan2(dot(v, oG2.u), dot(v, oG2.v)); }
    ecl = lumiereHeros(); bmin = V3(-1.7f, -2.3f, -1.4f); bmax = V3(.9f, .35f, 1.15f);
    V3 a = C.proj(S.tete), b = C.proj(S.tete + S.rTete.y * .1f); o2 = V2(a.x, a.y); uy = norm(V2(b.x - a.x, b.y - a.y)); ux = V2(-uy.y, uy.x); zT = a.z; k2 = C.pxParMetre(a.z) * .01f;
    Lw = norm(ecl.cle - S.tete); Lt = S.rTete.dirLoc(Lw);
    dessinerVisage(); cheveux(); tissus(); retouches(); mesh.construire();
  }

  void dessinerVisage() {
    // contour du visage vu de trois quarts, mâchoire ouverte par le cri
    fVis = Forme({{2, 13}, {7.0f, 9.6f}, {8.85f, 6.4f}, {9.15f, 4.2f}, {8.65f, 2.2f}, {9.1f, .3f}, {9.2f, -1.6f}, {8.65f, -5.0f}, {7.5f, -8.9f}, {6.1f, -11.9f}, {4.75f, -13.15f}, {3.05f, -13.2f}, {.9f, -11.9f}, {-2.3f, -9.3f}, {-4.7f, -6.2f}, {-5.9f, -2.8f}, {-8.5f, 0}, {-12.5f, 4}, {-11, 10}, {-5, 14}});
    gVis.cuire(fVis, -16, -18, 34, 341);
    // yeux : paupière du haut qui plonge vers le nez (colère)
    fOeilP = Forme({{-1.55f, 2.05f}, {-.75f, 2.95f}, {.6f, 3.05f}, {2.3f, 2.1f}, {3.7f, .72f}, {2.7f, .12f}, {1.2f, -.12f}, {-.35f, .35f}, {-1.25f, 1.15f}});
    fOeilL = Forme({{6.55f, .85f}, {7.2f, 1.85f}, {8.05f, 2.6f}, {8.62f, 2.4f}, {8.6f, 1.05f}, {7.95f, .18f}, {7.1f, .2f}});
    cils = {Plume({{4.05f, .5f}, {2.7f, 1.95f}, {1.0f, 3.05f}, {-.8f, 3.05f}, {-2.25f, 1.75f}}, {.22f, .62f, .78f, .80f, .08f}), Plume({{-1.3f, 2.75f}, {-2.1f, 2.75f}, {-2.75f, 3.05f}}, {.45f, .3f, .03f}),
            Plume({{6.25f, .65f}, {7.05f, 1.85f}, {8.0f, 2.68f}, {8.95f, 2.55f}}, {.20f, .55f, .66f, .15f})};
    cernP = Plume({{-1.15f, .95f}, {.2f, .05f}, {1.6f, -.18f}, {3.1f, .25f}}, {.06f, .26f, .24f, .05f}); cernL = Plume({{6.85f, .3f}, {7.7f, .02f}, {8.5f, .8f}}, {.06f, .22f, .06f});
    fOrbite = Forme({{4.4f, .9f}, {3.9f, 2.6f}, {1.6f, 4.0f}, {-1.4f, 4.5f}, {-2.2f, 3.2f}, {-.6f, 3.2f}, {1.2f, 3.0f}, {2.9f, 1.8f}}); fOrbiteL = Forme({{6.1f, .9f}, {6.5f, 2.6f}, {7.8f, 3.8f}, {8.9f, 4.0f}, {8.8f, 2.8f}, {7.9f, 2.5f}, {7.0f, 1.7f}});
    sourcils = {Plume({{4.75f, 1.75f}, {3.6f, 3.0f}, {1.5f, 4.25f}, {-.9f, 5.0f}, {-3.1f, 4.85f}}, {.70f, 1.45f, 1.30f, .85f, .06f}), Plume({{6.0f, 1.8f}, {6.8f, 3.1f}, {7.9f, 4.15f}, {9.25f, 4.45f}}, {.60f, 1.25f, 1.05f, .12f})};
    // bouche : cri de rage, coins tirés, deux rangées de dents
    fBouche = Forme({{2.0f, -4.75f}, {3.4f, -3.85f}, {5.5f, -3.35f}, {7.25f, -3.75f}, {8.05f, -4.6f}, {8.15f, -6.4f}, {7.35f, -8.9f}, {5.9f, -10.15f}, {4.1f, -10.2f}, {2.6f, -9.0f}, {1.6f, -6.9f}});
    fDentsH = Forme({{1.9f, -4.8f}, {3.4f, -3.8f}, {5.5f, -3.3f}, {7.3f, -3.7f}, {8.2f, -4.7f}, {7.75f, -5.5f}, {7.1f, -5.35f}, {5.3f, -5.05f}, {3.7f, -5.45f}, {3.05f, -6.25f}, {2.35f, -5.7f}});
    fDentsB = Forme({{2.7f, -9.2f}, {3.6f, -9.05f}, {5.1f, -9.5f}, {6.5f, -9.05f}, {7.35f, -8.3f}, {7.4f, -9.4f}, {5.9f, -10.6f}, {4.0f, -10.6f}});
    fLangue = Forme({{2.7f, -9.6f}, {3.3f, -8.1f}, {4.5f, -7.5f}, {5.5f, -7.75f}, {6.6f, -7.6f}, {7.2f, -8.6f}, {6.3f, -9.9f}, {4.3f, -10.4f}});
    traitsVis = {Plume({{6.75f, .55f}, {7.05f, -.1f}, {7.5f, -.8f}, {7.15f, -1.45f}}, {.03f, .10f, .22f, .22f}), Plume({{7.15f, -1.45f}, {6.4f, -1.8f}, {5.85f, -1.5f}}, {.20f, .22f, .05f}), // nez
                 Plume({{3.1f, -2.35f}, {1.75f, -3.3f}, {1.05f, -4.7f}, {.95f, -6.4f}}, {.03f, .22f, .22f, .03f}), Plume({{4.1f, -11.3f}, {4.9f, -11.55f}, {5.6f, -11.25f}}, {.03f, .16f, .03f})}; // pli de joue, menton
    fOmbreNez = Forme({{5.55f, -1.5f}, {7.3f, -1.35f}, {6.9f, -2.5f}, {6.0f, -2.75f}});
    fOmbreVis = Forme({{-14, 14}, {-3.4f, 12}, {-2.8f, 7}, {-3.4f, 4.2f}, {-2.5f, 1.6f}, {-1.9f, -.2f}, {-2.9f, -2.2f}, {-1.5f, -4.9f}, {.1f, -7.6f}, {1.9f, -10.6f}, {3.0f, -12.0f}, {5.2f, -12.4f}, {5.4f, -15}, {-14, -15}});
  }

  // ── cheveux : grandes pointes posées à la main (coordonnées de la toile, cm), puis mèches filles qui s'en détachent
  struct Lock { V2 A, B, C, D; float w, dA, dD, ar; int filles; int mat = M_CHEV; bool fille = false; };
  static float profFront(float t) { return (0.15f + 0.85f * sstep(0, .38f, t)) * std::pow(std::max(0.f, 1 - t), .86f); }
  static float profPointe(float t) { return (0.55f + 0.45f * sstep(0, .20f, t)) * std::pow(std::max(0.f, 1 - t), .98f) + .05f * std::sin(t * PI); }
  static float profFille(float t) { return (0.02f + 0.98f * sstep(0, .34f, t)) * std::pow(std::max(0.f, 1 - t), .92f); }
  void poseMeche(const Lock &l, int part) {
    V3 A = pt(l.A.x, l.A.y, l.dA), B = pt(l.B.x, l.B.y, mix(l.dA, l.dD, .33f)), Cc = pt(l.C.x, l.C.y, mix(l.dA, l.dD, .66f)), D = pt(l.D.x, l.D.y, l.dD);
    V3 V = norm(C.pos - A); mesh.meche(A, B, Cc, D, l.w * .01f, l.w * .0088f, norm(cross(V, norm(B - A))), l.mat, part, l.ar, l.fille ? profFille : l.ar < 0 ? profFront : profPointe, 0, 36);
  }
  void cheveux() {
    std::vector<Lock> L = {
      // arrière-plan : couronne de grandes pointes
      {{1, 6}, {-1, 14}, {-5, 21}, {-14, 29.5f}, 3.6f, -1, -4, .3f, 2}, {{-2, 6}, {-8, 13}, {-14, 18.5f}, {-24.5f, 23.5f}, 3.7f, -1, -5, .3f, 2}, {{-4, 3}, {-12, 8}, {-20, 11}, {-31, 11.5f}, 3.8f, -1, -6, .3f, 2}, {{-5, 0}, {-13, 2.5f}, {-20, 2.5f}, {-30, -1.5f}, 3.4f, -1, -6, .3f, 2}, {{-5, -3}, {-11, -2.5f}, {-17, -5}, {-23.5f, -11.5f}, 2.9f, -1, -5, .3f, 1},
      {{3, 8}, {3.5f, 14}, {2, 20.5f}, {-3.5f, 28}, 3.0f, 2, -1, .3f, 1},
      // milieu
      {{0, 8}, {-5, 14.5f}, {-10.5f, 17.5f}, {-19.5f, 18.5f}, 2.9f, 5, 1, .35f, 2}, {{-3, 6}, {-10, 9.5f}, {-16.5f, 9}, {-25.5f, 4.5f}, 2.9f, 6, 1, .35f, 2}, {{-4.5f, 2}, {-10.5f, 3}, {-15.5f, .5f}, {-21.5f, -6}, 2.7f, 7, 1, .35f, 0}, {{-6, -1}, {-9.5f, -2}, {-12.5f, -5.5f}, {-15, -12.5f}, 2.1f, 5, 1, .3f, 1}, {{3.5f, 9}, {5.5f, 14}, {5, 18.5f}, {1.5f, 24}, 2.5f, 5, 3, .3f, 1},
      // devant
      {{5, 9}, {8, 12.5f}, {9, 15.5f}, {7.6f, 20}, 2.0f, 8, 6, .25f, 1}, {{2, 9}, {1, 14}, {-3, 17.5f}, {-10, 21.5f}, 2.5f, 9, 5, .35f, 2}, {{-1, 8.5f}, {-5, 11.5f}, {-10, 12.5f}, {-17.5f, 11.5f}, 2.3f, 10, 5, .35f, 1}, {{-3.5f, 7}, {-7.5f, 7.5f}, {-11.5f, 5.5f}, {-16.5f, .5f}, 2.2f, 10, 6, .35f, 0},
      // front : quatre mèches qui tombent, dont une entre les yeux
      {{3.4f, 11}, {6.2f, 10.5f}, {7.2f, 7}, {5.3f, 2.4f}, 1.55f, 9.6f, 11.8f, -.2f, 1}, {{4.6f, 11}, {8.8f, 11}, {10.9f, 8}, {10.4f, 3.4f}, 1.4f, 8.5f, 9.5f, -.2f, 0}, {{1.6f, 11}, {3.0f, 9.5f}, {2.9f, 7}, {.6f, 4.6f}, 1.25f, 10.6f, 11.6f, -.2f, 0}, {{-.6f, 10.5f}, {-.2f, 8}, {-1.4f, 5}, {-4.4f, 2.0f}, 1.6f, 10.4f, 9.8f, -.15f, 0}, {{-3.0f, 8.5f}, {-3.4f, 4}, {-5.0f, -.5f}, {-3.5f, -7.2f}, 1.75f, 10.0f, 9.0f, -.15f, 0}, {{-5.2f, 6.5f}, {-6.4f, 2.5f}, {-7.6f, -1}, {-7.4f, -5.0f}, 1.5f, 9.4f, 8.4f, -.1f, 0}};
    int part = P_MECHE; int n = (int)L.size();
    for (int i = 0; i < n; i++) { Lock l = L[i]; l.mat = i < 6 ? M_CHEVA : i < 11 ? M_CHEVM : M_CHEV; poseMeche(l, part++);
      for (int f = 0; f < l.filles; f++) { // mèche fille : naît sur le flanc, part de travers, plus courte et plus fine
        float s = (f + i) % 2 ? 1.f : -1.f, h1 = hach(i, f, 1), h2 = hach(i, f, 2), t0 = .10f + .16f * h1, lg = .62f + .22f * h2; auto P = [&](float t) { float u = 1 - t; return l.A * (u * u * u) + l.B * (3 * u * u * t) + l.C * (3 * u * t * t) + l.D * (t * t * t); };
        V2 a = P(t0), e = P(std::min(1.f, t0 + .5f)), z = P(lg), dir = norm(z - a), nn(-dir.y * s, dir.x * s); float w = l.w * (.34f + .20f * h2), ec = l.w * (.62f + .7f * h1);
        Lock g{a + nn * (l.w * .35f), mix2(a, e, .5f) + nn * (ec * .95f), mix2(e, z, .5f) + nn * (ec * 1.25f), z + nn * (ec * (1.5f + h1)), w, mix(l.dA, l.dD, t0) + .9f, mix(l.dA, l.dD, lg) + .3f, l.ar, 0, l.mat, true}; poseMeche(g, part++); } }
  }
  static V2 mix2(V2 a, V2 b, float t) { return a + (b - a) * t; }

  // ── retouches à la plume, en coordonnées image (px de référence), posées sur les volumes comme sur une planche
  // E = encre, O = ombre, P = ombre profonde, D = demi-teinte (couleur éclairée), C = aplat, G = énergie cyan
  struct Ret { char t; int p0, p1; bool pl; Plume plume; Forme forme; V3 c; };
  std::vector<Ret> rets; std::vector<Forme> gommes; // gommes : moignons de trait effacés aux racines des mèches (coordonnées image)
  void E(int p0, int p1, std::vector<V2> p, std::vector<float> w, uint32_t c = 0) { rets.push_back({'E', p0, p1, true, Plume(p, w, 20), Forme(), c ? hex(c) : V3(-1)}); }
  void F(char t, int p0, int p1, std::vector<V2> p, uint32_t c = 0, bool lisse = true) { rets.push_back({t, p0, p1, false, Plume(), Forme(p, lisse, 5), hex(c)}); }
  void Gl(int p0, int p1, std::vector<V2> p, float w) { rets.push_back({'E', p0, p1, true, Plume(p, {w + 2.2f, w + 2.2f}, 8), Forme(), V3(-1)}); rets.push_back({'G', p0, p1, true, Plume(p, {w, w}, 8), Forme(), CYAN_CLAIR}); }
  void retouches() {
    for (auto &g : std::vector<std::vector<V2>>{{{224.8f, 1196.4f}, {228.2f, 1196.4f}, {228.2f, 1201.8f}, {224.8f, 1201.8f}}, {{194.6f, 1201}, {198.8f, 1201}, {198.8f, 1204.0f}, {194.6f, 1203.6f}}, {{216.8f, 1208.6f}, {222.3f, 1208.6f}, {222.6f, 1214}, {221.8f, 1222}, {217.6f, 1216.4f}}, {{205.0f, 1228.4f}, {210.4f, 1228.4f}, {210.0f, 1232.6f}, {207.2f, 1239.2f}, {204.6f, 1238.4f}},
        {{189.4f, 1236.6f}, {195.0f, 1236.6f}, {195.0f, 1243.4f}, {189.4f, 1243.4f}}, {{157.4f, 1147.0f}, {161.6f, 1147.0f}, {161.6f, 1151.4f}, {157.4f, 1151.4f}}, {{161.6f, 1282.4f}, {164.6f, 1282.4f}, {164.6f, 1284.5f}, {161.6f, 1284.5f}}, {{221.8f, 1174.4f}, {226.4f, 1174.4f}, {226.4f, 1179.9f}, {221.8f, 1179.9f}}, {{174.4f, 1281.4f}, {180.0f, 1281.4f}, {180.0f, 1286.8f}, {174.4f, 1286.8f}}, {{118.6f, 1254.2f}, {137.4f, 1250.6f}, {137.6f, 1263.2f}, {118.6f, 1264.0f}}, {{133.6f, 1287.8f}, {136.6f, 1287.8f}, {136.6f, 1291.0f}, {133.6f, 1291.0f}}, {{143.4f, 1241.6f}, {148.8f, 1241.6f}, {148.8f, 1245.2f}, {143.4f, 1245.2f}}, {{147.6f, 1263.0f}, {150.6f, 1263.0f}, {150.6f, 1266.4f}, {147.6f, 1266.4f}}}) gommes.push_back(Forme(g, false));
    F('R', P_EPAUL, P_EPAUL, {{312, 1328}, {325, 1328}, {325, 1348}, {312, 1348}}, 0, false); F('R', P_COL, P_COL, {{160, 1340}, {240, 1340}, {240, 1420}, {160, 1420}}, 0, false);
    F('R', P_JG, P_JG, {{468, 1808}, {512, 1808}, {512, 1836}, {468, 1836}}, 0, false); F('R', P_BUSTE, P_JD + 1, {{224, 1798}, {262, 1798}, {262, 1816}, {224, 1816}}, 0, false);
    // bras droit nu : ombre portée de la manche, biceps / triceps, éraflures
    F('O', P_BD, P_BD, {{44, 1545}, {52, 1530}, {61, 1521}, {74, 1517}, {97, 1540}, {118, 1531}, {119, 1541}, {98, 1552}, {74, 1530}, {61, 1534}, {52, 1549}});
    F('O', P_BD, P_BD, {{56, 1556}, {68, 1566}, {76, 1590}, {73, 1614}, {60, 1634}, {40, 1640}, {40, 1560}}); E(P_BD, P_BD, {{71, 1561}, {80, 1588}, {75, 1616}}, {.3f, 1.9f, .3f}); E(P_BD, P_BD, {{109, 1598}, {97, 1621}, {80, 1632}}, {.3f, 1.6f, .3f});
    E(P_BD, P_BD, {{92, 1568}, {108, 1561}}, {.3f, 1.8f, .3f}, 0xb03040); E(P_BD, P_BD, {{95, 1577}, {106, 1572}}, {.3f, 1.4f, .3f}, 0xb03040); E(P_BD, P_BD, {{86, 1602}, {94, 1596}}, {.3f, 1.2f, .2f}, 0xb03040);
    // manche droite : plis qui partent de l'aisselle, reflet sur le deltoïde
    F('D', P_BD + 1, P_BD + 1, {{66, 1421}, {90, 1425}, {112, 1446}, {122, 1470}, {112, 1462}, {96, 1441}, {68, 1430}}, 0x4c69c2); F('O', P_BD + 1, P_BD + 1, {{132, 1474}, {110, 1490}, {82, 1493}, {104, 1501}, {130, 1492}}); E(P_BD + 1, P_BD + 1, {{131, 1472}, {110, 1489}, {80, 1493}}, {2.4f, 1.8f, .2f});
    F('O', P_BD + 1, P_BD + 1, {{128, 1497}, {112, 1513}, {88, 1514}, {106, 1523}, {124, 1512}}); E(P_BD + 1, P_BD + 1, {{127, 1496}, {112, 1512}, {88, 1514}}, {2.2f, 1.7f, .2f}); E(P_BD + 1, P_BD + 1, {{36, 1470}, {46, 1494}, {48, 1520}}, {.2f, 1.7f, .3f});
    // haut du buste (combinaison)
    E(P_BUSTE, P_BUSTE, {{134, 1458}, {152, 1450}, {176, 1456}}, {2.0f, 1.6f, .2f}); F('O', P_BUSTE, P_BUSTE, {{132, 1460}, {152, 1453}, {176, 1457}, {158, 1466}, {134, 1474}}); E(P_BUSTE, P_BUSTE, {{120, 1420}, {146, 1418}, {166, 1428}}, {.3f, 1.6f, .3f});
    F('R', P_BUSTE, P_BUSTE, {{122, 1484}, {156, 1484}, {156, 1506}, {122, 1506}}, 0, false);
    // ventre : ligne médiane, abdominaux, obliques
    E(P_BUSTE, P_BUSTE, {{289, 1618}, {286, 1650}, {277, 1690}}, {.8f, 2.0f, .4f}); E(P_BUSTE, P_BUSTE, {{232, 1650}, {258, 1658}, {283, 1653}}, {.2f, 1.8f, .4f}); E(P_BUSTE, P_BUSTE, {{287, 1652}, {305, 1645}, {320, 1632}}, {.4f, 1.8f, .2f}); E(P_BUSTE, P_BUSTE, {{226, 1614}, {222, 1640}, {232, 1672}}, {.3f, 1.8f, .2f}); E(P_BUSTE, P_BUSTE, {{324, 1622}, {322, 1645}, {310, 1672}}, {.3f, 1.8f, .2f});
    F('D', P_BUSTE, P_BUSTE, {{291, 1622}, {318, 1606}, {316, 1630}, {300, 1642}, {289, 1645}}, 0x4c69c2); F('D', P_BUSTE, P_BUSTE, {{289, 1658}, {308, 1651}, {304, 1676}, {282, 1686}}, 0x4562b8);
    // épaulière : ouïes, rivets, éraflures
    E(P_EPAUL, P_EPAUL, {{402, 1404}, {418, 1392}}, {.3f, 1.5f, .3f}, 0x7a87bd); E(P_EPAUL, P_EPAUL, {{404, 1411}, {426, 1395}}, {.3f, 1.3f, .3f}, 0x7a87bd);
    E(P_EPAUL + 1, P_EPAUL + 1, {{418, 1448}, {440, 1440}, {462, 1408}}, {.4f, 1.3f, .4f}, 0x5a669c);
    // bras gauche : plis du coude, ombre du dessous
    F('O', P_BG, P_BG, {{410, 1376}, {462, 1352}, {512, 1314}, {548, 1276}, {562, 1284}, {520, 1334}, {470, 1368}, {420, 1384}}); E(P_BG, P_BG, {{551, 1262}, {536, 1276}, {516, 1284}}, {2.2f, 1.6f, .2f}); E(P_BG, P_BG, {{540, 1287}, {522, 1296}, {500, 1298}}, {2.0f, 1.5f, .2f}); E(P_BG, P_BG, {{492, 1254}, {500, 1268}, {514, 1274}}, {2.0f, 1.5f, .2f});
    // cuisse levée : grands plis de tension, plis serrés au genou, entaille
    F('O', P_JG, P_JG, {{350, 1703}, {400, 1725}, {456, 1729}, {506, 1722}, {456, 1739}, {396, 1737}}); E(P_JG, P_JG, {{346, 1700}, {400, 1724}, {456, 1728}, {508, 1721}}, {2.6f, 2.4f, 1.8f, .2f});
    F('P', P_JG, P_JG, {{326, 1796}, {380, 1777}, {440, 1775}, {500, 1787}, {440, 1786}, {384, 1790}}); E(P_JG, P_JG, {{326, 1794}, {380, 1776}, {440, 1774}, {502, 1787}}, {2.4f, 2.2f, 1.7f, .2f});
    F('O', P_JG, P_JG, {{514, 1722}, {500, 1746}, {476, 1757}, {500, 1757}, {516, 1746}}); E(P_JG, P_JG, {{514, 1720}, {502, 1743}, {474, 1756}}, {2.8f, 2.0f, .2f});
    F('O', P_JG, P_JG, {{536, 1724}, {528, 1756}, {540, 1794}, {543, 1762}}); E(P_JG, P_JG, {{535, 1722}, {527, 1748}, {529, 1776}, {541, 1800}}, {2.8f, 2.0f, 1.6f, .2f});
    F('O', P_JG, P_JG, {{563, 1729}, {556, 1762}, {572, 1812}, {572, 1768}}); E(P_JG, P_JG, {{562, 1727}, {554, 1756}, {558, 1790}, {574, 1818}}, {2.8f, 2.1f, 1.7f, .3f});
    F('O', P_JG, P_JG, {{588, 1741}, {582, 1768}, {592, 1796}, {596, 1766}}); E(P_JG, P_JG, {{587, 1739}, {581, 1764}, {590, 1794}}, {2.4f, 1.9f, .2f});
    E(P_JG, P_JG, {{520, 1826}, {540, 1812}, {556, 1816}}, {2.2f, 1.6f, .2f}); E(P_JG, P_JG, {{596, 1816}, {580, 1826}, {566, 1838}}, {.3f, 1.8f, 2.2f}); E(P_JG, P_JG, {{470, 1832}, {484, 1812}, {512, 1802}}, {2.4f, 1.8f, .2f}); F('P', P_JG, P_JG, {{470, 1832}, {486, 1811}, {514, 1802}, {496, 1818}, {484, 1834}});
    F('C', P_JG, P_JG, {{394, 1757}, {422, 1748}, {446, 1751}, {426, 1758}, {406, 1764}}, 0xd98a78); E(P_JG, P_JG, {{388, 1758}, {420, 1747}, {450, 1751}}, {.4f, 2.0f, .4f}); E(P_JG, P_JG, {{390, 1759}, {410, 1765}, {450, 1752}}, {.4f, 1.8f, .4f});
    // jambe arrière
    E(P_JD, P_JD, {{236, 1816}, {214, 1850}, {204, 1900}}, {2.2f, 1.8f, .4f}); E(P_JD, P_JD, {{228, 1870}, {214, 1896}, {212, 1920}}, {.4f, 1.8f, 1.0f});
  }

  // ── tissus : rubans le long d'une courbe, largeur variable, plis en long, bout et bords déchiquetés
  // centre(t) en monde, cote(t) = direction de la largeur ; plis = nombre, amp = profondeur (m) ; dents = longueur de la déchirure du bout
  struct Pli { float n = 0, g = 0; std::vector<V3> X; }; Pli plisP[8];
  bool sansOmbrePortee(int part) const override { return part == P_ECH || part == P_ECH + 1 || part == P_PAN || part == P_PAN + 1 || part == P_VOLE; }
  void ruban(const Courbe &c, const std::function<V3(float)> &cote, const std::function<float(float)> &larg, float plis, float amp, float dents, int mat, int matDos, int part, int graine, int nu = 170, int nv = 56) {
    int ip = part == P_VOLE ? 7 : part >= P_PAN ? part - P_PAN + 4 : part - P_ECH; plisP[ip].n = plis; plisP[ip].g = (float)graine; plisP[ip].X.clear(); for (int i = 0; i <= 64; i++) { float t = i / 64.f; V3 T = c.tan(t), X = cote(t); plisP[ip].X.push_back(norm(X - T * dot(X, T))); }
    bool pan = part >= P_PAN; auto forme = [=](float u, float v) {
      float x = v * 2 - 1, d = std::fabs(std::fmod(v * 5.5f + graine * .37f, 1.f) * 2 - 1); float dech = dents * (.35f + .65f * hach((int)std::floor(v * 5.5f + graine * .37f), graine)) * std::max(1 - d, .16f) + dents * .25f * std::fabs(std::fmod(v * 13.f, 1.f) * 2 - 1);
      float t = u - dech * std::pow(sstep(.45f, 1, u), 1.5f), bruitB = 1 - .09f * sat((bruit(V3(t * 11 + graine, x > 0 ? 3.f : 9.f, graine * 1.f)) - .50f) / .5f) * sstep(.25f, .8f, t) * sstep(.72f, 1, std::fabs(x));
      if (!pan && part != P_VOLE) for (int i = 0; i < (part == P_ECH ? 2 : 1); i++) { float t0 = .52f + .24f * i + .10f * hach(graine, i, 3); if ((hach(graine, i, 4) > .5f) == (x > 0)) bruitB *= 1 - .34f * std::max(0.f, 1 - std::fabs(t - t0) / .020f) * sstep(.30f, 1, std::fabs(x)); } // accrocs en V sur les bords
      V3 o = c.at(t), T = c.tan(t), X = cote(t); X = norm(X - T * dot(X, T)); V3 Y = cross(T, X); float w = larg(t) * bruitB, plat = 1 - (pan ? .85f : .45f) * sstep(.62f, 1, std::fabs(x)) - (pan ? 0.f : .40f) * sstep(.72f, 1, u);
      float ph = (x * plis + .8f * std::sin(t * 5 + graine)) * PI, si = std::sin(ph), pl = (si > 0 ? std::pow(si, .75f) : -std::pow(-si, 1.6f)) * .8f + std::sin((x * plis * 1.9f + t * 4 + graine) * PI) * .2f; return o + X * (x * w) + Y * (pl * amp * std::max(plat, .1f) * (.35f + .65f * sat(t * 3)));
    };
    V3 oeil = C.pos; mesh.surface(forme, nu, nv, mat, part, matDos); mesh.surface([=](float u, float v) { V3 p = forme(u, v); return p + norm(p - oeil) * .0025f; }, nu + 7, nv + 5, mat, part, matDos); // doublure juste derrière : aucun trou d'un pixel entre deux triangles
  }
  void tissus() {
    V3 n = S.cou;
    // grand pan : par-dessus l'épaule droite, gonfle à gauche puis claque vers le bas (zone libre x 0-400, y 1350-1900)
    ruban(Courbe({n + V3(-.02f, .04f, -.08f), n + V3(-.16f, .07f, -.12f), n + V3(-.33f, .00f, -.16f), n + V3(-.37f, -.20f, -.16f), n + V3(-.27f, -.40f, -.24f), n + V3(-.26f, -.62f, -.30f), n + V3(-.40f, -.86f, -.34f)}), [](float t) { return mix(V3(0, .9f, .5f), V3(.85f, .25f, .45f), sstep(.12f, .5f, t)); }, [](float t) { return mix(.05f, .17f, sstep(0, .5f, t)); }, 3.1f, .030f, .12f, M_ECH, M_ECHD, P_ECH, 8);
    // second pan, plus étroit : file derrière le dos et ressort sous l'épaulière
    ruban(Courbe({n + V3(.02f, .03f, -.09f), n + V3(.14f, -.10f, -.18f), n + V3(.26f, -.27f, -.22f), n + V3(.40f, -.33f, -.24f), n + V3(.53f, -.47f, -.28f)}), [](float t) { return mix(V3(.25f, .8f, .5f), V3(.3f, .75f, -.55f), sstep(0, 1, t)); }, [](float t) { return mix(.05f, .085f, sstep(0, .55f, t)); }, 2.3f, .022f, .16f, M_ECH, M_ECHD, P_ECH + 1, 3);
    // col montant, derrière et sur les côtés du cou
    { Repere E = rEch; mesh.surface([=](float u, float v) { float a = mix(-2.55f, 2.55f, u) + PI, ou = std::fabs(u * 2 - 1); float r = mix(.080f, .112f, v) + .006f * std::cos(a * 2), h = mix(-.050f, .058f - .050f * std::pow(ou, 3.f), v); return E.mon(V3(std::sin(a) * r, h, std::cos(a) * r - .006f)); }, 70, 10, M_BLANC, P_COL, M_NUIT); }
    // plaque d'avant-bras à énergie, tournée vers la caméra
    { V3 cam = norm(C.pos - oG2.mon(V3(0, 0, .08f))); V3 z = norm(cam - oG2.w * dot(cam, oG2.w)); Repere R; R.z = z; R.y = oG2.w; R.x = cross(R.y, R.z); R.o = oG2.mon(V3(0, 0, .075f)) + z * .054f; mesh.plaque(R, {{-.012f, -.058f}, {.012f, -.058f}, {.026f, -.036f}, {.021f, .040f}, {0, .064f}, {-.021f, .040f}, {-.026f, -.036f}}, .010f, .005f, M_BLANC, P_PLAQ, M_OR);
      R.o = R.o + z * .008f; mesh.plaque(R, {{-.0045f, -.040f}, {.0045f, -.040f}, {.007f, .020f}, {0, .040f}, {-.007f, .020f}}, .005f, .002f, M_NOYAU, P_PLAQ + 1, M_NOYAU);
      R.o = oG2.mon(V3(0, 0, .200f)) + z * .043f; mesh.plaque(R, {{-.010f, -.040f}, {.010f, -.040f}, {.019f, .010f}, {0, .044f}, {-.019f, .010f}}, .008f, .004f, M_NUIT, P_PLAQ + 2, M_OR); }
    { V3 w = S.bD.c + oD2.u * -.030f + V3(-.004f, -.006f, .010f); ruban(Courbe({w, w + V3(-.055f, .030f, .006f), w + V3(-.115f, -.012f, -.010f), w + V3(-.175f, .034f, -.020f), w + V3(-.245f, .004f, -.040f)}), [](float t) { return norm(V3(.15f, .90f, .35f + .5f * std::sin(t * 7))); }, [](float t) { return mix(.0115f, .0095f, t); }, .8f, .004f, .05f, M_BANDE, M_BANDE, P_VOLE, 7, 90, 10); }
    // boucle de ceinture
    Repere B = S.rBassin; V3 nz = norm(B.z + B.x * .18f); Repere rb = repere(B.mon(V3(.018f, .070f, .108f)), nz, B.y + B.x * .1f); mesh.plaque(rb, {{-.046f, -.012f}, {-.030f, -.034f}, {.030f, -.034f}, {.046f, -.012f}, {.046f, .014f}, {.030f, .034f}, {-.030f, .034f}, {-.046f, .014f}}, .016f, .007f, M_OR, P_BOUCLE, M_OR);
    Repere rg = rb; rg.o = rb.o + rb.z * .012f; mesh.plaque(rg, {{0, -.019f}, {.022f, 0}, {0, .019f}, {-.022f, 0}}, .010f, .005f, M_NOYAU, P_BOUCLE + 1, M_NOYAU);
    // pans de la ceinture, tirés vers la gauche et le bas par la vitesse
    V3 c0 = B.mon(V3(.040f, .050f, .106f)); ruban(Courbe({c0, c0 + V3(.01f, -.10f, .035f), c0 + V3(-.03f, -.22f, .03f), c0 + V3(-.10f, -.33f, .06f), c0 + V3(-.12f, -.47f, .02f)}), [=](float) { return B.x; }, [](float t) { return mix(.040f, .074f, t); }, 2.1f, .017f, .10f, M_ECH, M_ECHD, P_PAN, 5, 80, 30);
    V3 c1 = B.mon(V3(-.075f, .050f, .085f)); ruban(Courbe({c1, c1 + V3(-.03f, -.09f, .04f), c1 + V3(-.09f, -.20f, .02f), c1 + V3(-.13f, -.36f, .05f)}), [=](float) { return norm(B.x + B.z * .5f); }, [](float t) { return mix(.034f, .060f, t); }, 1.9f, .015f, .12f, M_ECH, M_ECHD, P_PAN + 1, 6, 80, 30);
  }

  // ───────────────────────── volumes ─────────────────────────
  void tete(V3 p, Res &r) const {
    float b = len(p - S.tete) - .19f; if (b > r.d || b > .06f) { r.u(std::max(b, .02f), M_VISAGE, P_TETE); return; }
    V3 q = S.rTete.loc(p); float d = sdEll(q - V3(0, .028f, -.012f), V3(.088f, .100f, .106f)); d = smin(d, sdEll(q - V3(0, -.040f, .030f), V3(.072f, .098f, .074f)), .03f);
    d = smin(d, sdCone2(q, V3(0, -.095f, .046f), V3(0, -.146f, .070f), .050f, .026f), .03f); for (float s : {-1.f, 1.f}) d = smin(d, sdCaps(q, V3(s * .058f, -.070f, .000f), V3(s * .010f, -.150f, .070f), .020f), .025f);
    d = smax(d, gVis.at(toile(p)) * .01f, .004f);
    r.u(d, M_VISAGE, P_TETE);
    V3 e = q - V3(-.083f, -.012f, -.010f); e = rotAxe(e, V3(1, 0, 0), .25f); r.u(smax(sdEll(e, V3(.014f, .036f, .023f)), -sdEll(e - V3(-.014f, .002f, .004f), V3(.010f, .024f, .013f)), .004f), M_PEAU, P_OREILLE);
    // calotte de cheveux sous les mèches
    float c = sdEll(q - V3(0, .034f, -.018f), V3(.095f, .106f, .114f)); c = smax(c, dot(q - V3(0, .062f, .074f), V3(0, -.70f, .714f)), .006f); r.u(c, M_CHEVM, P_CALOTTE);
  }
  // ── poing fermé, coordonnées main : x = côté du pouce, y = dos de la main, z = vers l'avant (phalanges)
  float doigts(V3 q) const { // q déjà mis à l'échelle
    float d = 1e9f; const float ar[4] = {.000f, .0045f, .0025f, -.0035f}; V3 X(1, 0, 0);
    for (int i = 0; i < 4; i++) { float x = .0305f - i * .0203f, e = i == 3 ? .88f : 1.f; V3 m(x, .013f + ar[i], .026f + ar[i]), k(x * .97f, -.026f * e, .0385f + ar[i]), t(x * .92f, -.031f * e, .004f); d = std::min(d, smin(phal(q, m, k, X, .0094f * e, .0105f, .0045f), phal(q, k, t, X, .0090f * e, .0090f, .0045f), .004f)); }
    return d;
  }
  float pouce(V3 q) const { V3 X(0, 1, 0); return smin(phal(q, V3(.040f, -.010f, -.022f), V3(.047f, -.026f, .010f), X, .012f, .012f, .006f), phal(q, V3(.047f, -.027f, .012f), V3(.016f, -.044f, .034f), X, .0112f, .0100f, .0055f), .006f); }
  float paume(V3 q) const { float d = sdRBox(q - V3(0, -.004f, -.010f), V3(.041f, .022f, .036f), .011f); return smin(d, sdCone2(q, V3(0, -.002f, -.080f), V3(0, -.003f, -.040f), .029f, .031f), .02f); }

  // ── cuirasse en pièces superposées, coordonnées buste : lames du ventre, deux pectoraux, gorgerin, étoile centrale. Les fonctions « bord » donnent la distance (négative) au contour → liseré doré et tranche.
  static float plan(V3 q, float x, float y, float z, float d) { return (q.x * x + q.y * y + q.z * z) / std::sqrt(x * x + y * y + z * z) - d; }
  static V3 sym(V3 b) { return V3(std::fabs(b.x), b.y + .150f, b.z); }
  float trous(V3 b, float m) const { return std::max(.086f + m - len(b - T_epD), .080f + m - len(b - T_epG)); } // emmanchures
  float bordLames(V3 b) const { return std::max(plan(sym(b), .40f, -.92f, 0, .140f), trous(b, 0)); }
  float lames(V3 b) const { V3 q = sym(b); float d = smax(plan(q, .40f, .20f, .90f, .125f), plan(q, .26f, -.27f, .93f, .1285f), .004f); d = smax(d, plan(q, .95f, .02f, .32f, .151f), .008f); d = smax(d, plan(q, 0, 0, -1, .112f), .01f); return smax(d, std::max(b.y + .110f, plan(q, .45f, .88f, .16f, .145f)), .006f); }
  float bordPec(V3 b) const { static const V2 v[8] = {{.002f, -.070f}, {.055f, -.050f}, {.104f, -.034f}, {.134f, -.076f}, {.137f, -.150f}, {.106f, -.226f}, {.056f, -.194f}, {.002f, -.178f}}; return std::max(sdPoly2(V2(std::fabs(b.x), b.y), v, 8), trous(b, .003f)); }
  static float ligne(V2 q, const V2 *v, int n) { float d = 1e9f; for (int i = 0; i + 1 < n; i++) { V2 e = v[i + 1] - v[i], w = q - v[i]; d = std::min(d, len(w - e * sat(dot(w, e) / dot(e, e)))); } return d; }
  float orPec(V3 b) const { static const V2 v[5] = {{.134f, -.076f}, {.137f, -.150f}, {.106f, -.226f}, {.056f, -.194f}, {-.02f, -.1715f}}; return -ligne(V2(std::fabs(b.x), b.y), v, 5); }
  float pec(V3 b) const { V3 q = sym(b); float d = smax(plan(q, .34f, .10f, .93f, .1405f), plan(q, .30f, .62f, .73f, .1340f), .0025f); d = smax(d, plan(q, .28f, -.40f, .87f, .1380f), .0025f); d = smax(d, plan(q, .90f, .06f, .43f, .1475f), .003f); d = smax(d, plan(q, -.50f, 0, .87f, .1120f), .0025f); return smax(d, -b.z, .01f); }
  float bordGorge(V3 b) const { static const V2 v[6] = {{-.040f, -.128f}, {.030f, -.080f}, {.082f, -.056f}, {.122f, -.026f}, {.106f, .012f}, {-.040f, .020f}}; return std::max(sdPoly2(V2(std::fabs(b.x), b.y), v, 6), trous(b, .002f)); }
  float gorge(V3 b) const { V3 q = sym(b); return smax(smax(plan(q, .22f, .60f, .77f, .1435f), plan(q, .30f, .10f, .95f, .147f), .003f), -b.z, .01f); }
  float bordEtoile(V3 b) const { static const V2 v[8] = {{0, -.060f}, {.0130f, -.117f}, {.060f, -.136f}, {.0130f, -.155f}, {0, -.272f}, {-.0130f, -.155f}, {-.060f, -.136f}, {-.0130f, -.117f}}; return sdPoly2(V2(b.x, b.y), v, 8); }
  float etoile(V3 b, float e) const { V3 q = sym(b); return smax(smax(plan(q, .34f, .10f, .93f, .1475f + e), plan(q, .26f, -.27f, .93f, .1400f + e), .004f), -b.z, .01f); }
  void cuirasse(V3 b, Res &r) const {
    r.u(smax(lames(b), bordLames(b), .003f), M_BLANC, P_PLASTRON);
    r.u(smax(pec(b), bordPec(b), .003f), M_BLANC, b.x < 0 ? P_PEC : P_PEC + 1);
    r.u(smax(gorge(b), bordGorge(b), .003f), M_NUIT, P_GORGE);
    if (std::fabs(b.x) < .09f) { r.u(smax(etoile(b, 0), bordEtoile(b), .002f), M_OR, P_ETOILE); static const V2 g[6] = {{0, -.108f}, {.0185f, -.124f}, {.0185f, -.148f}, {0, -.164f}, {-.0185f, -.148f}, {-.0185f, -.124f}}; float e = sdPoly2(V2(b.x, b.y), g, 6); r.u(smax(etoile(b, .005f), e, .002f), M_OR, P_COEUR + 1); r.u(smax(etoile(b, .009f), e + .0065f, .003f), M_NOYAU, P_COEUR); }
  }
  void buste(V3 p, Res &r) const {
    const Repere &T = S.rTorse; V3 b = T.loc(p); float g = len(b - V3(0, -.25f, 0)) - .46f; if (g > r.d) return; if (g > .05f) { r.u(g, M_NUIT, P_BUSTE); return; }
    V3 h = S.rBassin.loc(p);
    float c = sdEll(b - V3(0, -.165f, -.008f), V3(.142f, .185f, .102f)); // cage thoracique
    float ab = sdMembre(p, T.mon(V3(0, -.24f, .012f)), S.rBassin.mon(V3(0, .055f, .012f)), .104f, .104f, T.z, .80f); c = smin(c, ab, .035f); // taille
    c = smin(c, sdCone2(p, T.mon(V3(.105f, -.215f, -.02f)), S.bG.a - T.y * .030f - T.z * .015f, .062f, .050f), .045f); // grand dorsal étiré vers le bras levé
    c = smin(c, sdCone2(p, T.mon(V3(.050f, -.085f, .026f)), S.bG.a - T.z * .01f, .056f, .060f), .03f); c = smin(c, sdCone2(p, T.mon(V3(-.050f, -.085f, .026f)), S.bD.a + T.x * .02f, .056f, .052f), .03f); // pectoraux → épaules
    for (float s : {-1.f, 1.f}) c = smin(c, sdCone2(p, T.mon(V3(s * .030f, .045f, -.030f)), s > 0 ? S.bG.a : S.bD.a, .040f, .034f), .03f); // trapèzes
    float hb = sdEll(h - V3(0, -.012f, -.004f), V3(.142f, .098f, .108f)); r.u(smin(c, hb, .03f), M_NUIT, P_BUSTE);
    cuirasse(b, r);
    { V3 e = h - V3(0, .068f, .004f); e = rotAxe(e, V3(0, 0, 1), .10f); float ra = std::sqrt(e.x * e.x / (.122f * .122f) + e.z * e.z / (.103f * .103f)); V2 w((ra - 1) * .104f, e.y); V2 dd(std::fabs(w.x) - .010f, std::fabs(w.y) - .024f); r.u(len(V2(std::max(dd.x, 0.f), std::max(dd.y, 0.f))) + std::min(std::max(dd.x, dd.y), 0.f) - .003f, M_CUIR, P_CEINT); } // ceinture
  }
  void brasGauche(V3 p, Res &r) const {
    float g = std::min(sdCaps(p, S.bG.a, S.bG.b, .15f), sdCaps(p, S.bG.b, S.bG.d, .13f)); if (g > r.d) return; if (g > .04f) { r.u(g, M_NUIT, P_BG); return; }
    V3 l = oG1.loc(p); float d = sdCone2(p, S.bG.a, S.bG.b, .046f, .038f); d = smin(d, sdEll(l - V3(0, .004f, .050f), V3(.066f, .064f, .090f)), .02f); d = smin(d, sdEll(l - V3(.004f, .022f, .175f), V3(.040f, .036f, .085f)), .014f); d = smin(d, sdEll(l - V3(-.004f, -.024f, .165f), V3(.040f, .036f, .095f)), .014f); r.u(d, M_NUIT, P_BG);
    // gantelet à pans, évasé vers le coude, en deux étages + lame de coude
    V3 f = oG2.loc(p); float a = pans(f, 8, .2f, -.005f, .150f, .064f, .050f, .008f); float a2 = pans(f, 8, .2f, .140f, .258f, .053f, .043f, .006f), a3 = pans(f, 8, .2f, .250f, .290f, .043f, .054f, .004f);
    static const V2 ail[6] = {{-.040f, .150f}, {-.078f, .060f}, {-.108f, -.030f}, {-.128f, -.112f}, {-.070f, -.040f}, {-.030f, .000f}}; float lame = std::max(sdPoly2(V2(f.y, f.z), ail, 6), std::fabs(f.x) - .011f);
    r.u(sdCone2(p, S.bG.b, S.bG.c, .046f, .034f), M_NUIT, P_BG + 1); r.u(a, M_BLANC, P_BG + 2); r.u(a2, M_BLANC, P_BG + 3); r.u(a3, M_OR, P_BG + 10); r.u(lame, M_BLANC, P_BG + 9);
    const float E = 1.20f; V3 m = S.bG.r.loc(p) / E; m.x = -m.x; r.u(paume(m) * E, M_NUIT, P_BG + 4); r.u(doigts(m) * E, M_BLANC, P_BG + 5); r.u(pouce(m) * E, M_BLANC, P_BG + 6);
    r.u(sdRBox(m - V3(0, .022f, -.006f), V3(.040f, .009f, .036f), .005f) * E, M_BLANC, P_BG + 7); // dos de la main
    { V3 k = m - V3(0, .010f, .046f); float w = std::fabs(std::fmod(m.x + .2f, .0203f) - .01015f); r.u((sdRBox(k, V3(.042f, .013f, .006f), .004f) + (.0101f - w) * .10f) * E, M_OR, P_BG + 8); } // barre de phalanges
  }
  // plaques de l'épaulière (repère rEp : z = vers l'extérieur) ; dessus à facettes, contour polygonal, « bord » pour le liseré
  static float contour(V2 q, const std::vector<V2> &v) { return sdPoly2(q, v.data(), (int)v.size()); }
  float epaul1(V3 q, float &bord) const {
    static const std::vector<V2> v = {{-.098f, .040f}, {-.040f, .094f}, {.060f, .086f}, {.128f, .020f}, {.104f, -.050f}, {.030f, -.100f}, {-.062f, -.082f}, {-.108f, -.022f}};
    auto P = [&](V3 n, float d) { return dot(q, norm(n)) - d; }; bord = contour(V2(q.x, q.y), v); float d = smax(P(V3(.10f, .06f, 1), .050f), P(V3(.62f, .12f, .77f), .068f), .004f); d = smax(d, P(V3(-.60f, .20f, .77f), .064f), .004f); d = smax(d, P(V3(.05f, .74f, .67f), .072f), .004f); d = smax(d, P(V3(.06f, -.70f, .71f), .072f), .004f);
    return smax(smax(d, bord, .005f), -q.z - .030f, .004f);
  }
  float epaul2(V3 q, float &bord) const {
    static const std::vector<V2> v = {{-.070f, -.050f}, {.050f, -.020f}, {.120f, -.030f}, {.176f, -.092f}, {.098f, -.122f}, {.052f, -.176f}, {-.020f, -.140f}, {-.082f, -.110f}};
    V3 e = q + V3(0, 0, .022f); auto P = [&](V3 n, float d) { return dot(e, norm(n)) - d; }; bord = contour(V2(q.x, q.y), v); float d = smax(P(V3(.30f, -.20f, .93f), .062f), P(V3(-.20f, -.45f, .87f), .078f), .004f); return smax(smax(d, bord, .005f), -e.z - .035f, .004f);
  }
  void epauliere(V3 p, Res &r) const {
    V3 q = rEp.loc(p); float g = len(q - V3(.02f, -.03f, 0)) - .20f; if (g > r.d) return; if (g > .04f) { r.u(g, M_BLANC, P_EPAUL); return; }
    float bd; r.u(epaul1(q, bd), M_BLANC, P_EPAUL); r.u(epaul2(q, bd), M_BLANC, P_EPAUL + 1);
    // noyau d'énergie serti
    V3 n = q - V3(0, .004f, .052f); float R = std::sqrt(n.x * n.x + n.y * n.y); r.u(std::max(std::fabs(R - .030f) - .006f, std::fabs(n.z) - .009f), M_OR, P_EPAUL + 2); r.u(sdEll(n, V3(.026f, .026f, .013f)), M_NOYAU, P_EPAUL + 3);
  }
  void brasDroit(V3 p, Res &r) const {
    float g = std::min(sdCaps(p, S.bD.a, S.bD.b, .11f), sdCaps(p, S.bD.b, S.bD.d, .12f)); if (g > r.d) return; if (g > .04f) { r.u(g, M_PEAU, P_BD); return; }
    V3 l = oD1.loc(p); float d = sdCone2(p, S.bD.a, S.bD.b, .044f, .036f); d = smin(d, sdEll(l - V3(-.006f, .002f, .040f), V3(.068f, .066f, .088f)), .014f); d = smin(d, sdEll(l - V3(.004f, .024f, .178f), V3(.040f, .038f, .082f)), .010f); d = smin(d, sdEll(l - V3(-.004f, -.022f, .165f), V3(.042f, .038f, .098f)), .010f);
    V3 f = oD2.loc(p); float a = sdCone2(p, S.bD.b, S.bD.c, .044f, .031f); a = smin(a, sdEll(f - V3(.004f, .004f, .080f), V3(.050f, .047f, .100f)), .015f); bool bande = f.z > .055f; r.u(bande ? d : smin(d, a, .014f), M_PEAU, P_BD); if (bande) r.u(a, M_BANDE, P_BD + 3);
    float ang = std::atan2(l.x, l.y), dent = .128f + .016f * std::sin(ang * 3 + 1) + .020f * std::fabs(std::fmod(ang * 2.1f + 20, 2.f) - 1); r.u(smax(d - .006f, l.z - dent, .003f), M_NUIT, P_BD + 1); // manche arrachée
    const float E = 1.28f; V3 m = S.bD.r.loc(p) / E; r.u(paume(m) * E, M_BANDE, P_BD + 4); r.u(doigts(m) * E, M_BANDE, P_BD + 5); r.u(pouce(m) * E, M_BANDE, P_BD + 6);
  }
  static float genou(V3 f, float &bord, float &face) { // repère tibia : y = devant, z = vers la cheville
    static const std::vector<V2> v = {{-.030f, -.088f}, {.030f, -.088f}, {.066f, -.040f}, {.060f, .030f}, {.034f, .066f}, {0, .112f}, {-.034f, .066f}, {-.060f, .030f}, {-.066f, -.040f}};
    V3 q = f - V3(0, .030f, .004f); auto P = [&](V3 n, float dd) { return dot(q, norm(n)) - dd; }; bord = sdPoly2(V2(q.x, q.z), v.data(), 9); float e = smax(P(V3(.50f, .86f, .02f), .052f), P(V3(-.50f, .86f, .02f), .052f), .004f); e = smax(e, P(V3(0, .72f, -.69f), .072f), .004f); e = smax(e, P(V3(0, .86f, .50f), .064f), .004f); face = e; return smax(smax(e, bord, .004f), -q.y - .004f, .004f);
  }
  void jambe1(V3 p, Res &r, const Membre &m, const Os &o1, const Os &o2, int k) const {
    float g = std::min(sdCaps(p, m.a, m.b, .14f), sdCaps(p, m.b, m.d, .13f)); if (g > r.d) return; if (g > .04f) { r.u(g, M_NUIT, k); return; }
    V3 l = o1.loc(p); float d = sdCone2(p, m.a, m.b, .084f, .058f); d = smin(d, sdEll(l - V3(0, .026f, .190f), V3(.080f, .072f, .19f)), .025f); d = smin(d, sdEll(l - V3(0, -.034f, .15f), V3(.070f, .060f, .17f)), .025f); d = smin(d, sdEll(l - V3(0, .004f, .375f), V3(.074f, .072f, .070f)), .02f);
    { float an = std::atan2(l.x, l.y), w1 = sstep(.25f, .34f, l.z) * sstep(.45f, .38f, l.z), w0 = sstep(.15f, .03f, l.z); d -= w1 * .0045f * std::sin(l.z * 170 + 1.6f * std::sin(an + 1)) + w0 * .0035f * std::sin(l.z * 130 + an * 2); } // bouffant : silhouette seulement, les plis sont peints
    r.u(d, M_NUIT, k);
    V3 f = o2.loc(p); r.u(sdCone2(p, m.b, m.c, .052f, .040f), M_NUIT, k);
    float b = pans(f, 8, .39f, .085f, .40f, .076f, .052f, .010f); r.u(b, M_BLANC, k + 2); // jambière
    float bd, fa; r.u(genou(f, bd, fa), M_BLANC, k + 3); // genouillère
    V3 t = m.r.loc(p); r.u(smin(sdCone2(p, m.c, m.d, .046f, .032f), sdRBox(t - V3(0, -.035f, .05f), V3(.036f, .014f, .11f), .010f), .02f), M_BLANC, k + 4);
  }
  void sdf(V3 p, Res &r) const override {
    tete(p, r); const Repere &T = S.rTorse;
    { float g = len(p - S.cou) - .30f; if (g < r.d) { // cou : colonne + sterno-cléido-mastoïdiens tendus
        V3 h0 = S.rTete.mon(V3(0, -.055f, -.012f)); float d = sdCone2(p, S.cou - T.y * .03f, h0, .050f, .046f);
        V3 cl = T.mon(V3(.004f, -.010f, .062f)); for (float s : {-1.f, 1.f}) d = smin(d, sdCone2(p, cl + T.x * (s * .012f), S.rTete.mon(V3(s * .062f, -.050f, -.020f)), .0125f, .017f), .008f);
        d = smin(d, sdSph(p, mix(cl, h0, .50f) + T.z * .012f, .020f), .015f); r.u(d, M_PEAU, P_COU); } }
    { V3 q = rEch.loc(p); float g = len(q) - .17f; if (g < r.d) { if (g > .05f) r.u(g, M_ECH, P_ECH + 2); else for (int i = 0; i < 2; i++) {
        V3 e = i ? rotAxe(q - V3(.002f, .018f, -.010f), V3(0, 0, 1), -.22f) : rotAxe(q + V3(0, .020f, 0), V3(.6f, 0, .8f), .14f); float an = std::atan2(e.x, e.z), R = i ? .070f : .086f; float l = len(V2(e.x, e.z * 1.04f)) - R - .010f * std::sin(an * 2 + i);
        float pl = std::sin(an * (i ? 4.f : 5.f) + e.y * (i ? 70.f : -55.f) + i * 2); V2 w(l - .004f * pl, e.y - .006f * std::sin(an * 3 + i * 4)); r.u((len(V2(w.x / .021f, w.y / (i ? .026f : .034f))) - 1) * .019f * .8f, M_ECH, P_ECH + 2 + i); } } }
    buste(p, r); brasGauche(p, r); epauliere(p, r); brasDroit(p, r); jambe1(p, r, S.jG, oJG1, oJG2, P_JG); jambe1(p, r, S.jD, oJD1, oJD2, P_JD);
  }

  // ───────────────────────── couleurs ─────────────────────────
  static Mat mPeau() { Mat m = matiere3(0xffd9b8, 0xd98a78, 0x8f4a58, 0x4a1526); return m; }
  void visage(Impact &h, Mat &m) const {
    m = mPeau(); V2 q = toile(h.p); m.sansPortee = false; m.seuil2 = -2; m.epais = .9f;
    bool omb = fOmbreVis.in(q) || fOmbreNez.in(q) || fOrbite.in(q) || fOrbiteL.in(q); h.nOmb = omb ? -Lw : Lw;
    { float dc = gVis.at(q); if (q.x > 4.2f && dc > -.55f - .25f * std::sin(q.y * .9f) && !omb) m.base = hex(0xfff6ee); } // lumière du choc sur le profil
    auto plat = [&](V3 c) { m.base = c; m.ombre = c; m.ombre2 = c; h.nOmb = Lw; m.sansPortee = true; };
    // yeux
    auto oeil = [&](const Forme &f, V2 c, V2 r, V2 reg) {
      if (!f.in(q)) return; V3 col = hex(0xf4f8ff); if (q.y > c.y + r.y * .62f - .10f * (q.x - c.x)) col = hex(0xa9b4d6); plat(col); V2 ir = c + reg; float d = sdEll2(q, ir, r); if (d < 0) {
        float t = sat((q.y - (ir.y - r.y)) / (2 * r.y)); V3 i = mix(hex(0x7dfcff), hex(0x0a7fd8), sstep(.25f, .85f, t)); m.emission = V3(.05f, .55f, .75f) * (1 - t) * .9f; if (d > -.16f) i = hex(0x06335e), m.emission = V3(0); if (sdEll2(q, ir + V2(0, .05f), V2(r.x * .38f, r.y * .46f)) < 0) i = hex(0x031428), m.emission = V3(0);
        if (sdEll2(q, ir + V2(-r.x * .38f, r.y * .42f), V2(r.x * .30f, r.y * .26f)) < 0) i = V3(1), m.emission = V3(.3f); if (sdEll2(q, ir + V2(r.x * .42f, -r.y * .45f), V2(r.x * .17f, r.y * .15f)) < 0) i = V3(1); plat(i);
      }
    };
    oeil(fOeilP, V2(1.3f, 1.35f), V2(1.02f, 1.28f), V2(.42f, .12f)); oeil(fOeilL, V2(7.75f, 1.3f), V2(.70f, 1.18f), V2(.18f, .12f));
    // bouche
    if (fBouche.in(q)) { V3 c = mix(hex(0x3a0716), hex(0x7a1626), sstep(-6, -10, q.y)); if (fLangue.in(q)) c = q.y > -8.3f ? hex(0xd9566a) : hex(0xb93a55); if (fDentsB.in(q)) c = hex(0xc4c8de); if (fDentsH.in(q)) c = q.x < 3.4f ? hex(0xb9c1de) : hex(0xffffff); plat(c); if (fBouche.sd(q) > -.24f) m.trait = 1; }
    V3 enc = hex(0x3c1020); m.encre = enc; for (auto &t : traitsVis) if (t.sd(q) < 0) m.trait = 1;
    { // pansement sur la pommette
      const V2 d = norm(V2(.90f, -.40f)); V2 w = q - V2(.10f, -3.05f), l(dot(w, d), dot(w, V2(-d.y, d.x))); float x = std::fabs(l.x) - 1.12f, y = std::fabs(l.y) - .27f, sd = len(V2(std::max(x, 0.f), std::max(y, 0.f))) + std::min(std::max(x, y), 0.f) - .27f;
      if (sd < 0) { bool omb2 = fOmbreVis.in(q); plat(omb2 ? hex(0xcdbfd8) : hex(0xfffaf0)); if (std::fabs(l.x) < .46f) plat(omb2 ? hex(0xb9a8c8) : hex(0xeadfd6)); if (l.y < -.22f && !omb2) plat(hex(0xd8cbd6)); m.encre = hex(0x3c1020); if (sd > -.15f || std::fabs(std::fabs(l.x) - .46f) < .055f) m.trait = 1; }
    }
    { const V2 d = norm(V2(.42f, 1.f)); V2 w = q - V2(-.35f, 4.75f); bool balafre = std::fabs(w.x * d.y - w.y * d.x) < .20f && std::fabs(w.y) < 1.6f; // cicatrice qui coupe le sourcil
      for (auto &t : sourcils) if (t.sd(q) < 0 && !balafre) { m.trait = 1; m.encre = hex(0x8a2a16); } }
    for (auto &t : cils) if (t.sd(q) < 0) { m.trait = 1; m.encre = hex(0x1c0a16); }
    if (cernP.sd(q) < 0 || cernL.sd(q) < 0) m.trait = 1, m.encre = enc;
  }
  void matiere(Impact &h, Mat &m) const override {
    peindre(h, m); if (h.part >= P_MECHE || h.part <= P_CALOTTE) { V3 e = C.proj(h.p); for (const Forme &g : gommes) if (g.in(V2(e.x, e.y))) { m.epais = 0; m.trait = 0; m.rim = 0; if (h.part <= P_CALOTTE) m.base = m.ombre = m.ombre2 = hex(0xc9472c); } return; }
    if ((h.part > P_BG + 2 && h.part < P_BD) || h.part == P_PLAQ + 2) { V3 d = CHOC + V3(.004f, .012f, .030f) - h.p; float D = len(d), k = .62f * dot(h.n, d / D) + 1.02f - D / .115f; if (h.part == P_BG + 4) k -= .8f; if (h.part >= P_BG + 4 && h.part <= P_BG + 8) m.eclat = .10f;
      if (k > .62f) { m.base = m.ombre = m.ombre2 = hex(0xffffff); m.emission = V3(.30f, .55f, .62f); } else if (k > .30f) { m.base = mix(m.base, hex(0xe2fdff), .72f); m.ombre = mix(m.ombre, hex(0xa8ecfa), .60f); m.ombre2 = mix(m.ombre2, hex(0x6fc4e6), .50f); } if (k > .05f) m.encre = mix(m.encre, hex(0x1f6f9e), sat((k - .05f) * 1.1f)), m.epais = mix(1.f, .62f, sat(k)); }
 V3 pr = C.proj(h.p); V2 q(pr.x, pr.y);
    for (const Ret &r : rets) { if (h.part < r.p0 || h.part > r.p1 || !(r.pl ? r.plume.sd(q) < 0 : r.forme.in(q))) continue;
      switch (r.t) { case 'E': m.trait = 1; if (r.c.x >= 0) m.encre = r.c; break; case 'O': m.base = m.ombre; break; case 'P': m.base = m.ombre = m.ombre2; break; case 'D': m.base = r.c; break; case 'R': m.rim = 0; break; case 'C': m.base = m.ombre = m.ombre2 = r.c; m.trait = 0; break; case 'G': m.base = m.ombre = m.ombre2 = r.c; m.trait = 0; m.emission = V3(.05f, .6f, .9f); break; } }
  }
  void peindre(Impact &h, Mat &m) const {
    switch (h.mat) {
      case M_VISAGE: visage(h, m); break;
      case M_PEAU: m = mPeau(); break;
      case M_CHEV: case M_CHEVM: case M_CHEVA: {
        if (h.mat == M_CHEV) m = matiere3(0xff9038, 0xdb4a2a, 0x96243a, 0x45101c); else if (h.mat == M_CHEVM) m = matiere3(0xf77a2c, 0xc23a28, 0x801c34, 0x3e0e1c); else m = matiere3(0xe25f28, 0xa02a2c, 0x68163a, 0x360c1e);
        m.seuil = .10f; if (h.maille) {
          float t = h.uv.y; m.epais = t < .16f ? 0 : sstep(.06f, .42f, t) * (1 - .72f * sstep(.62f, 1, t)); V2 q = toile(h.p); float hz = bruit(V3(h.part * 7.7f, h.uv.x * 7, 0));
          if (h.mat != M_CHEVA) { float rr = len(q - V2(-1.5f, .5f)) + 1.5f * (hz - .5f) + .8f * std::fabs(h.uv.x - .5f); if (rr > 12.4f && rr < 13.7f && q.y > 2) m.base = hex(0xffc476); } // reflet en bande brisée
          if (t > .70f) m.base = mix(m.base, hex(0xffd063), sstep(.70f, 1, t) * .9f);
          float l1 = std::fabs(h.uv.x - (.24f + .07f * std::sin(t * 5 + h.part))), l2 = std::fabs(h.uv.x - (.74f + .06f * std::sin(t * 4 + h.part * 2.f))); if (h.part % 3 != 0 && t > .16f && t < .66f && std::min(l1, l2 + (h.part % 2) * 1.f) < .022f * std::sin((t - .16f) / .5f * PI)) m.trait = .75f; // stries
          V3 V = h.v; h.n = norm(V + (h.n - V) * .3f); } break; }
      case M_BLANC: {
        m = matiere3(0xedf0fb, 0x93a3d6, 0x4d5a9c, 0x1a1c3a); float bd = -1, W = .011f, cout = 1; V3 g, ce = h.p; bool cy = false, pointe = false, glace = false; m.eclat = .42f; // bd : distance au bord, g : direction du bord vers l'extérieur
        auto gr = [&](auto &&f, V3 q, const V3 &X, const V3 &Y, const V3 &Z) { const float e = 6e-4f; float d = f(q); return norm(X * (f(q + V3(e, 0, 0)) - d) + Y * (f(q + V3(0, e, 0)) - d) + Z * (f(q + V3(0, 0, e)) - d) + V3(1e-7f)); };
        const Repere &T = S.rTorse;
        if (h.part == P_PLASTRON) { V3 b = T.loc(h.p); auto f = [&](V3 q) { return bordLames(q); }; bd = f(b); g = gr(f, b, T.x, T.y, T.z); W = .013f; ce = T.mon(V3(0, -.2f, .1f)); float v = (b.y + .36f * std::fabs(b.x) + .204f) / .038f; v -= std::floor(v); cout = b.y < -.150f + .36f * std::max(0.f, .10f - std::fabs(b.x)) ? std::min(v, 1 - v) * .038f : 1; if (bd < -W) { if (v > .74f) h.nOmb = norm(h.nOmb - T.y * .55f); else if (v < .13f) glace = true; } }
        else if (h.part == P_PEC || h.part == P_PEC + 1) { V3 b = T.loc(h.p); auto f = [&](V3 q) { return orPec(q); }; bd = f(b); g = gr(f, b, T.x, T.y, T.z); W = .0115f; ce = T.mon(V3(0, -.14f, .1f));
          static const V2 en[4] = {{.050f, -.136f}, {.076f, -.128f}, {.096f, -.096f}, {.112f, -.050f}}; float l = ligne(V2(std::fabs(b.x), b.y), en, 4); if (l < .0021f) cy = true; else if (l < .0036f) cout = 0; // veine d'énergie, du cœur vers l'épaule
          float s = .80f * b.x - .60f * b.y - (b.x < 0 ? .022f : .139f), cx = b.y + .150f; glace = bd < -W - .006f && cx < .034f && cx > -.050f && ((s > 0 && s < .0095f) || (s > .0135f && s < .0165f)); }
        else if (h.part == P_EPAUL || h.part == P_EPAUL + 1) { V3 q = rEp.loc(h.p); bool un = h.part == P_EPAUL; auto f = [&](V3 e) { float x; if (un) epaul1(e, x); else epaul2(e, x); return x; }; bd = f(q); g = gr(f, q, rEp.x, rEp.y, rEp.z); ce = rEp.o; if (std::fabs(bd + .021f) < .0008f && un) m.base = V3(-1); if (un) { static const V2 en[3] = {{.028f, -.014f}, {.056f, -.010f}, {.125f, -.004f}}; float l = ligne(V2(q.x, q.y), en, 3); if (l < .0024f) cy = true; else if (l < .0040f) cout = 0; } }
        else if (h.part == P_BG + 2 || h.part == P_BG + 3) { V3 f = oG2.loc(h.p); bool x = h.part == P_BG + 2; float w0 = x ? -.005f : .140f, w1 = x ? .150f : .262f; bd = std::max(w0 - f.z, f.z - w1); g = f.z - w0 < w1 - f.z ? -oG2.w : oG2.w; ce = oG2.mon(V3(0, 0, .14f)); float an = std::atan2(f.x, f.y) - aBG2; an -= 2 * PI * std::round(an / (2 * PI)); cy = std::fabs(an) * .05f < .0032f && !x; }
        else if (h.part == P_BG + 9) { V3 f = oG2.loc(h.p); static const V2 bo[4] = {{-.040f, .150f}, {-.078f, .060f}, {-.108f, -.030f}, {-.128f, -.112f}}; float d = 1; for (int i = 0; i < 3; i++) { V2 e = bo[i + 1] - bo[i], w = V2(f.y, f.z) - bo[i]; d = std::min(d, len(w - e * sat(dot(w, e) / dot(e, e)))); } bd = -d; g = -oG2.v; W = .012f; pointe = f.z < -.050f; ce = oG2.mon(V3(0, 0, 0)); }
        else if (h.part == P_BG + 7) { V3 q = S.bG.r.loc(h.p) / 1.20f; bd = std::max(std::fabs(q.x) - .040f, std::fabs(q.z + .006f) - .036f); g = std::fabs(q.x) - .040f > std::fabs(q.z + .006f) - .036f ? S.bG.r.x * (q.x > 0 ? 1.f : -1.f) : S.bG.r.z * (q.z > -.006f ? 1.f : -1.f); W = .007f; ce = S.bG.d; }
        else if (h.part == P_BG + 5 || h.part == P_BG + 6) { ce = S.bG.d; V3 q = S.bG.r.loc(h.p) / 1.20f; q.x = -q.x; if (h.part == P_BG + 5) cout = std::min(std::fabs(q.y + .004f), std::fabs(q.y - .0005f)) * 1.2f; else { V3 a(.047f, -.0265f, .011f), w = norm(V3(-.031f, -.017f, .022f)); float k = dot(q - a, w); cout = std::min(std::fabs(k), std::fabs(k - .020f)) * 1.2f; } }
        else if (h.part % 10 == 2 && h.part >= P_JG && h.part < P_ECH) { const Os &o = h.part < P_JD ? oJG2 : oJD2; V3 f = o.loc(h.p); bd = std::max(.085f - f.z, f.z - .40f); g = f.z < .24f ? -o.w : o.w; cout = std::fabs(f.z - .24f); ce = o.mon(V3(0, 0, .2f)); }
        else if (h.part % 10 == 3 && h.part >= P_JG && h.part < P_ECH) { const Os &o = h.part < P_JD ? oJG2 : oJD2; V3 f = o.loc(h.p); float fa; auto fb = [&](V3 e) { float x, y; genou(e, x, y); return x; }; genou(f, bd, fa); g = gr(fb, f, o.u, o.v, o.w); W = .012f; ce = o.a; if (fa < -.010f) bd = -1, cout = fa > -.0115f ? 0 : 1; }
        else if (h.part == P_COL) { bd = (h.uv.y - 1) * .10f; g = h.v; W = .014f; }
        else if (h.maille) ce = h.p;
        bool filet = m.base.x < 0; float nl = dot(h.nOmb, norm(ecl.cle - ce)) + (h.part >= P_EPAUL && h.part < P_BOUCLE ? .10f : 0); bool omb = nl < .26f;
        if (bd > -W || pointe) { // liseré : plat doré, puis tranche claire ou sombre selon l'orientation du bord
          bool tr = bd > -W * .40f; float e = dot(g, norm(ecl.cle - ce)); m = matiere3(nl > .80f ? 0xffd970 : nl > .45f ? 0xf4bf4a : 0xdb9c36, 0xad6a24, 0x633a1c, 0x2c140c); m.eclat = .42f;
          if (tr) { if (e > .12f) m.base = hex(0xfff0b8), m.ombre = hex(0xd9a04a); else m.base = hex(0xb06a22), m.ombre = hex(0x7a4218), m.ombre2 = hex(0x4a2412); }
        } else { m.base = nl > .84f ? hex(0xffffff) : nl > .60f ? hex(0xedf0fb) : hex(0xc4cfee); m.ombre = nl < -.06f ? hex(0x7584c4) : hex(0x93a3d6); if (glace) m.base = nl > .60f ? hex(0xffffff) : hex(0xe9eefc), m.ombre = hex(0xaebbe8); if (cy) { m.base = m.ombre = m.ombre2 = hex(0x74efff); m.emission = V3(0, .20f, .32f); } }
        if (filet && !cy && cout > 0) m.base = hex(0x8b98cd), m.ombre = hex(0x5e6cb0); if (std::fabs(bd + W) < .0010f || (cout < .0010f && bd < -W)) m.trait = .85f;
        h.nOmb = omb ? V3(-.9f, -.1f, .2f) : Lw; m.seuil = .05f; break; }
      case M_NUIT: {
        m = matiere3(0x354d9c, 0x1d2c6a, 0x111a48, 0x080a20); m.eclat = .50f;
        if (h.part >= P_BG + 4 && h.part < P_BD) { m = matiere3(0x3f58ac, 0x22347a, 0x131c50, 0x080a20); m.eclat = .15f; m.seuil = .25f; }
        if (h.part == P_GORGE) { V3 b = S.rTorse.loc(h.p); float bd = bordGorge(b); m = matiere3(0x3d57ad, 0x22347a, 0x131c50, 0x080a20); m.seuil = .30f; if (bd > -.011f) { m = matiere3(0xf4bf4a, 0xad6a24, 0x633a1c, 0x2c140c); if (bd > -.0042f) m.base = hex(0xb06a22), m.ombre = hex(0x7a4218); } else if (bd > -.0165f) m.base = hex(0x6f8ae6); if (std::fabs(bd + .011f) < .0010f) m.trait = .85f; break; }
        if (h.part == P_BG) { V3 l = oG1.loc(h.p); float an = std::atan2(l.x, l.y) - aBG, t = l.z; an -= 2 * PI * std::round(an / (2 * PI)); float c1 = std::fabs(an - (t > .13f ? .35f : -.15f)), c2 = std::fabs(t - .13f); if ((c1 * .045f < .0035f && t > .02f) || (c2 < .0035f && an > -.23f && an < .43f)) { m.base = m.ombre = m.ombre2 = hex(0x74efff); m.emission = V3(0, .22f, .36f); } }
        break; }
      case M_ECH: case M_ECHD: {
        m = h.mat == M_ECH ? matiere3(0xfbfbff, 0xa3b1e0, 0x5c69ac, 0x1f2244) : matiere3(0xc4d4fa, 0x7f92d2, 0x46549a, 0x181a3a); m.seuil = .16f;
        m.sansPortee = h.part == P_ECH || h.part == P_ECH + 1; if (h.maille) {
          const Pli &P = plisP[h.part >= P_PAN ? h.part - P_PAN + 4 : h.part - P_ECH]; float t = h.uv.x, x = h.uv.y * 2 - 1, ph = x * P.n + .8f * std::sin(t * 5 + P.g) + .5f, f = ph * .5f - std::floor(ph * .5f); int k = (int)std::floor(ph * .5f) + 40; // f = 0 au creux
          float a = hach(k, (int)P.g, 5) * .30f, b = a + .60f + .45f * hach(k, (int)P.g, 6), pr = sat((t - a) / .16f) * sat((b - t) / .38f), larg = std::sqrt(pr) * (.86f + .14f * std::sin(t * 17 + k * 2.3f));
          bool grand = h.part == P_ECH, dos = h.mat == M_ECHD; bool omb = f < .40f * larg, prof = f < .13f * larg && pr > .1f, lum = f > .62f && f < .62f + .30f * larg; float bordX = std::fabs(x);
          if (grand) { m.base = hex(dos ? 0xb9c8f6 : 0xf3f5ff); m.ombre = hex(dos ? 0x7f92d2 : 0x9cabe6); m.ombre2 = hex(dos ? 0x55649f : 0x6474bd); h.nOmb = lum && t > .10f ? Lw : prof ? V3(.2f, -.9f, -.5f) : V3(-.9f, -.1f, .2f); }
          else { m.ombre = hex(dos ? 0x7f92d2 : 0xa9b6e8); m.ombre2 = hex(0x6b7ac2); h.nOmb = prof ? V3(.2f, -.9f, -.5f) : omb || dos ? V3(-.9f, -.1f, .2f) : Lw; }
          m.epais = mix(1.f, .58f, sstep(.70f, .90f, t)); m.seuil = .05f; float e = std::min(f, 1 - f) * 2 / P.n; if (pr > .30f && e < .019f * pr && bordX < .97f && dot(h.n, h.v) > .10f) m.trait = .85f;
          if (h.part >= P_PAN && bordX > .84f) { m = matiere3(omb ? 0xdb9c36 : 0xf6c552, 0xad6a24, 0x633a1c, 0x2c140c); h.nOmb = Lw; m.seuil = .05f; if (bordX < .87f) m.trait = .8f; }
          V3 X = P.X[(int)(sat(t) * 64)] * (x > 0 ? 1.f : -1.f); float w = sstep(.80f, .98f, bordX); h.n = norm(h.v * (1 - .75f * w) + X * (1.1f * w)); // normale lisse : pas d'encre parasite, liseré d'aura sur les bords
        } else { V3 q = rEch.loc(h.p); int i = h.part - P_ECH - 2; if (i >= 0 && i < 2) { V3 e = i ? rotAxe(q - V3(.002f, .018f, -.010f), V3(0, 0, 1), -.22f) : rotAxe(q + V3(0, .020f, 0), V3(.6f, 0, .8f), .14f); float an = std::atan2(e.x, e.z), ph = (an * (i ? 4.f : 5.f) + e.y * (i ? 70.f : -55.f) + i * 2) / (2 * PI) + .25f, f = ph - std::floor(ph); if (std::min(f, 1 - f) < .035f * (1 - std::fabs(e.y) / .034f) + .008f) m.trait = .8f; } }
        break; }
      case M_BANDE: {
        m = matiere3(0xf7f1e2, 0xb4a7b4, 0x6c6182, 0x2a2030); if (h.maille) { h.nOmb = std::sin(h.uv.x * 13.5f + .9f) > .15f ? Lw : V3(-.9f, -.1f, .2f); h.n = h.v; m.seuil = .05f; m.epais = .62f; if (std::fabs(h.uv.y - .5f) < .05f && h.uv.x < .8f) m.base = hex(0xd9cdd2); break; } float s, pas; if (h.part == P_BD + 3) { V3 f = oD2.loc(h.p); s = f.z + .010f * std::sin(std::atan2(f.x, f.y) * 1.f + 1) + .22f * f.x; pas = .0235f; } else { V3 q = S.bD.r.loc(h.p) / 1.28f; if (h.part == P_BD + 5) { s = q.y + .10f * q.x; pas = .0150f; if (s < -.013f) { m = mPeau(); break; } } else if (h.part == P_BD + 6) { s = -(q.z * .85f + (.047f - q.x) * .8f) ; pas = .0150f; if (s < -.020f) { m = mPeau(); break; } } else { s = q.z * .8f + q.x * .5f + .1f * q.y; pas = .0185f; } }
        float f = s / pas; int k = (int)std::floor(f); f -= k; float li = .10f + .05f * hach(k, 9); if (f < li) m.trait = .8f; else if (f > .80f) m.base = hex(0xd9cdd2); break; }
      case M_OR: {
        m = matiere3(0xf4c04a, 0xb06c22, 0x5c3216, 0x2c140c); if (h.part == P_ETOILE) { V3 b = S.rTorse.loc(h.p); float y = b.y + .136f; bool vert = std::fabs(y) * .0130f > std::fabs(b.x) * .019f, clair = vert ? b.x > 0 : y > 0; m.base = clair ? hex(0xffe28c) : hex(0xcf8f34); m.ombre = clair ? hex(0xc4873a) : hex(0x8f5220); h.nOmb = Lw; }
        else if (h.part == P_COEUR + 1) { h.nOmb = Lw; m.base = dot(h.n, norm(ecl.cle - h.p)) > .72f ? hex(0xffe9a4) : hex(0xb87428); }
        else if (h.part == P_BG + 10 || h.part == P_BG + 8) { float nl = dot(h.nOmb, norm(ecl.cle - oG2.mon(V3(0, 0, .27f)))); m.base = nl > .80f ? hex(0xffdf80) : nl > .5f ? hex(0xf4bf4a) : hex(0xd8962f); if (h.part == P_BG + 10) { V3 f = oG2.loc(h.p); if (f.z > .2835f) m.base = hex(0xfff0b8); else if (f.z < .2585f) m.base = hex(0xb06a22); } h.nOmb = nl > .22f ? Lw : V3(-.9f, -.1f, .2f); m.eclat = .30f; }
        break; }
      case M_CUIR: { m = matiere3(0x413860, 0x261f40, 0x140f26, 0x08060f); V3 e = S.rBassin.loc(h.p) - V3(0, .068f, .004f); e = rotAxe(e, V3(0, 0, 1), .10f); float y = std::fabs(e.y); if (y > .0155f && y < .0205f) m = matiere3(0xf6c552, 0xb8762a, 0x633a1c, 0x2c140c); else if (std::fabs(y - .0148f) < .0009f || std::fabs(y - .0212f) < .0009f) m.trait = .8f; break; }
      case M_NOYAU: { // cœur presque blanc, couronne cyan saturée : la couleur tient même sous le halo du montage
        h.nOmb = Lw; float k; if (h.part == P_EPAUL + 3) { V3 n = rEp.loc(h.p) - V3(0, .004f, .052f); k = len(V2(n.x, n.y)) / .0245f; }
        else if (h.part == P_COEUR) { static const V2 g[6] = {{0, -.108f}, {.0185f, -.124f}, {.0185f, -.148f}, {0, -.164f}, {-.0185f, -.148f}, {-.0185f, -.124f}}; V3 b = S.rTorse.loc(h.p); k = 1 + (sdPoly2(V2(b.x, b.y), g, 6) + .0065f) / .0112f; }
        else { float nl = dot(h.n, norm(ecl.cle - h.p)); k = nl > .86f ? .2f : nl > .62f ? .5f : .9f; }
        m = matiere3(0x19bff2, 0x19bff2, 0x19bff2, 0x0a3a66); m.emission = V3(0, .06f, .14f); if (k < .74f) m.base = m.ombre = m.ombre2 = hex(0x6feeff), m.emission = V3(0, .16f, .24f); if (k < .40f) m.base = m.ombre = m.ombre2 = hex(0xeaffff), m.emission = V3(.06f, .25f, .30f); break; }
      default: break;
    }
  }
};
int main(int ac, char **av) { static Heros H; return lancer(ac, av, H, cameraScene()); }
