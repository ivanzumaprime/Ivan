// energie.cpp — tout ce qui brille : choc, auras, traînées, éclairs, orbes, ondes, étincelles, lignes de vitesse.
// Lit heros.lay et rival.lay (silhouettes) dans le dossier de couches et y écrit fx_arriere.lay, fx_milieu.lay, fx_avant.lay
// (RGBA linéaire prémultiplié : sortie = dessous * (1 - A) + RGB).
// Usage : energie -d dossier -w largeur
#include "espace.hpp"
#include "points.hpp"

static const V2 C0(541, 973), AXE = norm(V2(.42f, -.91f)), PERP(.91f, .42f); // choc ; axe des poings (vers le rival) ; plan de l'onde
static float ECH = 1; static int W, H;

// ── champ de distance signé à une silhouette (px de référence, négatif dedans), calculé en 1080 x 1920 ──
struct Champ {
  static const int CW = 1080, CH = 1920; std::vector<float> d;
  static void edt1(const float *f, float *o, int n, std::vector<int> &v, std::vector<float> &z) { int k = 0; v[0] = 0; z[0] = -1e20f; z[1] = 1e20f; for (int q = 1; q < n; q++) { float s; while (true) { int p = v[k]; s = ((f[q] + (float)q * q) - (f[p] + (float)p * p)) / (2.f * (q - p)); if (s <= z[k] && k > 0) k--; else break; } if (s <= z[k]) { v[k] = q; z[k] = -1e20f; z[k + 1] = 1e20f; } else { k++; v[k] = q; z[k] = s; z[k + 1] = 1e20f; } } k = 0; for (int q = 0; q < n; q++) { while (z[k + 1] < q) k++; float a = (float)(q - v[k]); o[q] = a * a + f[v[k]]; } }
  static void edt(std::vector<float> &g) {
#pragma omp parallel
    { std::vector<int> v(CH + 2); std::vector<float> z(CH + 3), a(CH), b(CH);
#pragma omp for
      for (int x = 0; x < CW; x++) { for (int y = 0; y < CH; y++) a[y] = g[(size_t)y * CW + x]; edt1(a.data(), b.data(), CH, v, z); for (int y = 0; y < CH; y++) g[(size_t)y * CW + x] = b[y]; }
#pragma omp for
      for (int y = 0; y < CH; y++) { edt1(&g[(size_t)y * CW], b.data(), CW, v, z); std::memcpy(&g[(size_t)y * CW], b.data(), CW * 4); } }
  }
  void depuis(const Couche &c) { std::vector<float> o((size_t)CW * CH, 1e10f), i((size_t)CW * CH, 1e10f); d.assign((size_t)CW * CH, 1e4f); if (!c.W) return;
    for (int y = 0; y < CH; y++) for (int x = 0; x < CW; x++) { float q[8]; c.lin((x + .5f) * c.W / CW, (y + .5f) * c.H / CH, q); if (q[3] > .5f) o[(size_t)y * CW + x] = 0; else i[(size_t)y * CW + x] = 0; }
    edt(o); edt(i); for (size_t k = 0; k < d.size(); k++) d[k] = std::sqrt(std::min(o[k], 1e8f)) - std::sqrt(std::min(i[k], 1e8f)); }
  // copie lissée (deux passes binomiales 3x3) : le contour suit une courbe propre au lieu de l'escalier de la grille
  Champ lisse() const { Champ r = *this; std::vector<float> t(d.size()); for (int n = 0; n < 2; n++) {
#pragma omp parallel for
    for (int y = 0; y < CH; y++) for (int x = 0; x < CW; x++) { const float *a = &r.d[(size_t)y * CW]; t[(size_t)y * CW + x] = .25f * a[std::max(0, x - 1)] + .5f * a[x] + .25f * a[std::min(CW - 1, x + 1)]; }
#pragma omp parallel for
    for (int y = 0; y < CH; y++) for (int x = 0; x < CW; x++) r.d[(size_t)y * CW + x] = .25f * t[(size_t)std::max(0, y - 1) * CW + x] + .5f * t[(size_t)y * CW + x] + .25f * t[(size_t)std::min(CH - 1, y + 1) * CW + x]; }
    return r; }
  float lire(V2 p) const { float ex = 0; if (p.x < 0) ex += -p.x, p.x = 0; if (p.x > CW) ex += p.x - CW, p.x = CW; if (p.y < 0) ex += -p.y, p.y = 0; if (p.y > CH) ex += p.y - CH, p.y = CH; float x = clampf(p.x - .5f, 0, CW - 1.001f), y = clampf(p.y - .5f, 0, CH - 1.001f); int X = (int)x, Y = (int)y; float fx = x - X, fy = y - Y; const float *a = &d[(size_t)Y * CW + X]; return mix(mix(a[0], a[1], fx), mix(a[CW], a[CW + 1], fx), fy) + ex; }
};

// ── pose dans une couche ──
static inline void sur(float *o, V3 c, float a) { a = sat(a); o[0] = o[0] * (1 - a) + c.x * a; o[1] = o[1] * (1 - a) + c.y * a; o[2] = o[2] * (1 - a) + c.z * a; o[3] = 1 - (1 - o[3]) * (1 - a); }
static inline void plus(float *o, V3 c) { o[0] += c.x; o[1] += c.y; o[2] += c.z; }
template <class F> static void partout(F f) {
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) f(V2((x + .5f) / ECH, (y + .5f) / ECH), x, y);
}
template <class F> static void zone(V2 a, V2 b, F f) { int x0 = std::max(0, (int)(a.x * ECH)), y0 = std::max(0, (int)(a.y * ECH)), x1 = std::min(W, (int)(b.x * ECH) + 2), y1 = std::min(H, (int)(b.y * ECH) + 2); for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) f(V2((x + .5f) / ECH, (y + .5f) / ECH), x, y); }

// ── palettes d'énergie (linéaire, > 1 = éblouissant) ──
struct Feu { V3 fond, corps, vif, blanc; };
static Feu FCYAN, FROUGE;
static float cote(V2 p) { V2 d = p - C0; float r = len(d); return dot(d, AXE) + (bruit2(p * .02f) - .5f) * std::min(60.f, r * .35f); } // > 0 côté rival
static float ovale(V2 p, V2 c, float rx, float ry) { V2 q((p.x - c.x) / rx, (p.y - c.y) / ry); return 1 - sstep(.80f, 1.25f, len(q)); }
static float visage(V2 p) { return std::max(ovale(p, V2(268, 1262), 112, 122), ovale(p, V2(780, 486), 108, 128)); } // 1 sur les visages
static float libre(V2 p) { return std::max(visage(p), std::max(ovale(p, V2(255, 1500), 150, 112), ovale(p, V2(800, 680), 95, 110))); } // visages + plastrons : ni étincelle ni filament
static float calmePlanete(V2 p) { return ovale(p, V2(860, 1640), 300, 250); } // la planète reste une zone calme
static float hautLune(V2 p) { return ovale(p, V2(400, 640), 190, 150); }
static float cassure(V2 p) { return ovale(p, V2(265, 880), 215, 195); } // 1 sur la partie de la lune qui éclate

// ── courant qui étire les flammes : vers l'extérieur, à rebours de la spirale ──
static V2 courant(V2 p, float g) { V2 d = p - C0; float r = std::max(30.f, len(d)); V2 u = d * (1 / r), t(u.y, -u.x); float a = (fbm2(p * .0065f + V2(g, g * 1.7f), 3) - .5f) * 2.4f; V2 f = norm(u * .78f + t * .52f); float c = std::cos(a), s = std::sin(a); return V2(f.x * c - f.y * s, f.x * s + f.y * c); }

// lissage gaussien d'un champ (sigma en pixels)
static void lisserChamp(std::vector<float> &a, float sig) {
  int R = std::max(1, (int)std::ceil(sig * 2.6f)); std::vector<float> k(R + 1), t(a.size()); float som = 0; for (int i = 0; i <= R; i++) { k[i] = std::exp(-.5f * i * i / (sig * sig)); som += i ? 2 * k[i] : k[i]; } for (float &c : k) c /= som;
#pragma omp parallel for
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { const float *l = &a[(size_t)y * W]; float s = k[0] * l[x]; for (int i = 1; i <= R; i++) s += k[i] * (l[std::max(0, x - i)] + l[std::min(W - 1, x + i)]); t[(size_t)y * W + x] = s; }
#pragma omp parallel for
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float s = k[0] * t[(size_t)y * W + x]; for (int i = 1; i <= R; i++) s += k[i] * (t[(size_t)std::max(0, y - i) * W + x] + t[(size_t)std::min(H - 1, y + i) * W + x]); a[(size_t)y * W + x] = s; }
}

// aura : on remonte le courant jusqu'à la silhouette ; la distance parcourue, comparée à la longueur de la langue
// partie de ce point de la silhouette, donne la place dans la flamme → langues effilées à bords nets
static void aura(Couche &L, const Champ &S, const Feu &K, float g, float Lbase, float force) {
  const size_t N = (size_t)W * H; std::vector<float> place(N, -.25f), bord(N, 40.f), fondu(N, .55f); // place dans la flamme ; distance bruitée à la silhouette ; fondu vers la pointe
  partout([&](V2 p, int x, int y) {
    float d0 = S.lire(p); if (d0 > 420 || d0 < -6) return;
    if (d0 < 1.6f) { V2 gr(S.lire(p + V2(1.5f, 0)) - S.lire(p - V2(1.5f, 0)), S.lire(p + V2(0, 1.5f)) - S.lire(p - V2(0, 1.5f))); float gl = len(gr); if (gl > 1e-3f) p = p + gr * ((1.6f - d0) / gl), d0 = S.lire(p); }
    V2 q = p; float s = 0, d = d0; bool ok = false; for (int i = 0; i < 60 && !ok && s < 460; i++) { float pas = clampf(d * .7f, 2.f, 24.f); q = q - courant(q, g) * pas; s += pas; d = S.lire(q); if (d < .5f) ok = true; } if (!ok) return;
    float prox = std::exp(-len(p - C0) / 240.f), n1 = bruit2(q * .050f + V2(g * 3, 1)), n2 = bruit2(q * .017f + V2(g, 8)); float lg = Lbase * (.10f + 2.85f * std::pow(n1 * .62f + n2 * .38f, 2.6f)) * (1 + .6f * prox) * (1 - .62f * std::max(hautLune(p), cassure(p))); float n = fbm2(V2(q.x * .045f + s * .004f, q.y * .045f - s * .007f) + V2(g, 9), 3) - .5f;
    size_t k = (size_t)y * W + x; place[k] = clampf(1 - s / std::max(8.f, lg) + n * .42f * sat(s / 40.f), -.25f, 1.3f); bord[k] = d0 + 16 * n; fondu[k] = 1 - .45f * sat(s / 260.f);
  });
  // Là où le courant frôle la silhouette, un pixel la touche et son voisin la manque : sans ce lissage d'à peine un
  // pixel de référence, le bord des flammes se couvrait de pointillés.
  for (auto *c : {&place, &bord, &fondu}) lisserChamp(*c, 1.1f * ECH);
  partout([&](V2 p, int x, int y) {
    float dc = S.lire(p); if (dc > 420 || dc < -6) return; float *o = L.at(x, y), calme = 1 - visage(p); size_t k = (size_t)y * W + x; float v = place[k];
    float gx = place[(size_t)y * W + std::min(W - 1, x + 1)] - place[(size_t)y * W + std::max(0, x - 1)], gy = place[(size_t)std::min(H - 1, y + 1) * W + x] - place[(size_t)std::max(0, y - 1) * W + x], w = std::max(.004f, .3f * std::sqrt(gx * gx + gy * gy)); // bord adouci sur un pixel
    float a1 = sstep(.06f - w, .06f + w, v) * fondu[k], a2 = sstep(.38f - w, .38f + w, v), a3 = sstep(.80f - w, .80f + w, v) * sstep(9.f, 6.f, bord[k]), f = force * calme;
    plus(o, K.corps * (.035f * std::exp(-std::max(0.f, dc) / 34.f) * f)); sur(o, K.fond, a1 * .50f * f); sur(o, K.corps, a2 * .74f * f); sur(o, K.vif * .85f, a3 * .88f * f);
  });
}

// lueur générale du choc + rayons
static void ambiance(Couche &L) { partout([&](V2 p, int x, int y) { V2 d = p - C0; float r = len(d), c = sstep(-120, 120, cote(p)); V3 t = mix(FCYAN.corps, FROUGE.corps, c); float a = std::atan2(d.y, d.x); float ray = fbm2(V2(std::cos(a) * 7 + 3, std::sin(a) * 7 + 5), 4, .6f); ray = sstep(.50f, .72f, ray) * std::exp(-r / 420.f) * sstep(60, 200, r); float g = .34f * std::exp(-r * r / (150.f * 150.f)) + .012f * std::exp(-r / 260.f); plus(L.at(x, y), t * (g + .055f * ray * sstep(520, 160, r)) + V3(1) * (.25f * std::exp(-r / 55.f))); }); }

// étoile d'impact : pointes effilées irrégulières, longues autour de l'angle t0, courtes en travers ; rend R(angle)
struct Etoile { std::vector<V3> p; float r0; Etoile(uint32_t g, int n, float r0_, float lmin, float lmax, float aplat, float larg, float t0 = std::atan2(PERP.y, PERP.x), float serre = 1.4f) : r0(r0_) { Alea a(g); for (int i = 0; i < n; i++) { float t = (i + a.e(-.38f, .38f)) * 2 * PI / n; float l = mix(lmin, lmax, std::pow(a.r(), 2.1f)) * mix(aplat, 1.f, std::pow(std::fabs(std::cos(t - t0)), serre)); p.push_back(V3(t, l, larg * a.e(.55f, 1.35f))); } }
  float R(float t) const { float m = r0; for (const V3 &q : p) { float d = std::fabs(std::remainder(t - q.x, 2 * PI)); if (d < q.z) { float k = 1 - d / q.z; m = std::max(m, r0 + (q.y - r0) * std::pow(k, 3.2f)); } } return m; } };
static void choc(Couche &L, const Etoile &E, float k, float op, float q1 = .80f, float q2 = .60f) { partout([&](V2 p, int x, int y) { V2 d = p - C0; float r = len(d); if (r > 900 * k) return; float t = std::atan2(d.y, d.x), R = E.R(t) * k, c = sstep(-22, 22, cote(p)); Feu F{mix(FCYAN.fond, FROUGE.fond, c), mix(FCYAN.corps, FROUGE.corps, c), mix(FCYAN.vif, FROUGE.vif, c), V3(2.6f)}; float *o = L.at(x, y); float w = .8f / ECH + .4f; auto dans1 = [&](float q) { return sstep(-w, w, R * q - r); }; sur(o, F.corps, dans1(1.f) * op * .9f); sur(o, F.vif, dans1(q1) * op); sur(o, F.blanc, dans1(q2) * op); }); }

// éclat au point de contact : losange très effilé dans le plan de l'onde + petite croix le long des poings
// (-99 hors du losange : sans cela, un trait fin apparaît le long de l'axe) ; mince entre les poings, elle s'ouvre sur les côtés
static void contact(Couche &L) { zone(C0 - V2(430, 260), C0 + V2(430, 260), [&](V2 p, int x, int y) { V2 d = p - C0; float u = std::fabs(dot(d, PERP)), v = dot(d, AXE), av = std::fabs(v); float w = .7f / ECH + .3f, fente = mix(.34f, 1.f, sstep(34, 96, u)); auto los = [&](float l, float h) { float k = 1 - u / l; return k <= 0 ? -99.f : (h * k * k * k + h * .35f * k) * fente; }; auto cro = [&](float l, float h) { float k = 1 - av / l; return k <= 0 ? -99.f : h * k * k * k; }; Feu F = v > 0 ? FROUGE : FCYAN; float *o = L.at(x, y);
  float kc = v > 0 ? .62f : 1.f, e1 = std::max(los(430, 15) - av, cro(70 * kc, 13 * kc) - u), e2 = std::max(los(360, 7.5f) - av, cro(46 * kc, 6.5f * kc) - u); sur(o, F.corps, sstep(-w, w, e1) * .9f); sur(o, V3(3.f), sstep(-w, w, e2)); }); }

// lumière du choc qui déborde sur les poings et les avant-bras : bord mangé par le blanc, puis teinté, puis dégradé doux
// m = force de la morsure (1 = pleine) : plus faible côté rival, dont les plaques de phalanges sont plus fines
static void mordre(Couche &L, const Champ &S, const Feu &K, float g, float m = 1) {
  zone(C0 - V2(340, 340), C0 + V2(340, 340), [&](V2 p, int x, int y) {
    float d = -S.lire(p); if (d < -2 || d > 70) return;
    float r = len(p - C0), pr = std::exp(-std::pow(r / 190.f, 2.f)); if (pr < .05f) return;
    float n = fbm2(p * .040f + V2(g, 3), 3) - .5f, w = .6f / ECH + .35f, dans = sstep(-w, w, d + .6f); float *o = L.at(x, y);
    float l1 = (11.f + 30.f * n) * pr * m, l2 = (5.f + 18.f * n) * pr * m; // largeur du liseré teinté / du blanc
    sur(o, K.corps, .30f * m * pr * std::exp(-d / 13.f) * dans);
    sur(o, K.corps * 1.05f, sstep(l1 + w, l1 - w, d) * dans * .88f * sstep(.6f, 3.f, l1));
    sur(o, V3(2.8f), sstep(l2 + w, l2 - w, d) * dans * sstep(.4f, 2.f, l2));
  });
}

// onde de choc : anneau en perspective, trait brisé d'épaisseur variable ; moitie = +1 (devant, bas) ou -1 (derrière, haut)
static void anneau(Couche &L, float R, float plat, float ep, uint32_t g, int moitie, float force) {
  partout([&](V2 p, int x, int y) { V2 d = p - C0; float u = dot(d, PERP) / R, v = -dot(d, AXE) / (R * plat); if (moitie * v < -.02f) return; float q = std::sqrt(u * u + v * v); if (q < .55f || q > 1.3f) return; float t = std::atan2(v, u); V2 gr(u / std::max(q, 1e-3f) / R, v / std::max(q, 1e-3f) / (R * plat)); float dist = (q - 1) / len(gr); // ≈ px
    float n = fbm2(V2(std::cos(t) * 3.1f + g, std::sin(t) * 3.1f), 4, .55f), e = ep * (.25f + 1.9f * sstep(.40f, .70f, n)) * (.55f + .75f * std::fabs(v)); if (n < .36f) e *= sstep(.28f, .36f, n); float c = sstep(-60, 60, dot(d, AXE) + 40 * (n - .5f)); V3 vif = mix(FCYAN.vif, FROUGE.vif, c), corps = mix(FCYAN.corps, FROUGE.corps, c); float *o = L.at(x, y); float w = .7f / ECH + .3f; if (R > 500) { float ef = 1 - cassure(p); if (ef <= .01f) return; e *= ef; }
    if (dist < 0) plus(o, corps * (.20f * force * std::exp(dist / (R * .09f)))); float a = sstep(e + w, e - w, std::fabs(dist)); sur(o, corps, a * .85f * force); float b = sstep(e * .5f + w, e * .5f - w, std::fabs(dist + e * .15f)); sur(o, mix(vif, V3(2.2f), .4f), b * force); float f2 = std::fabs(dist - ep * 2.6f), e2 = ep * .16f * sstep(.45f, .6f, bruit2(V2(t * 6 + g, 3))); sur(o, vif, sstep(e2 + w, e2 - w, f2) * (e2 > .1f ? .8f : 0) * force); });
}

// ── éclairs : lignes brisées fractales + ramifications ──
struct Seg { V2 a, b; float wa, wb; };
static void fractale(std::vector<Seg> &S, V2 a, V2 b, float wa, float wb, float amp, Alea &r, int prof) { if (prof == 0) { S.push_back({a, b, wa, wb}); return; } V2 d = b - a, n(-d.y, d.x); V2 m = (a + b) * .5f + n * (r.e(-1, 1) * amp); float wm = (wa + wb) * .5f; fractale(S, a, m, wa, wm, amp * .92f, r, prof - 1); fractale(S, m, b, wm, wb, amp * .92f, r, prof - 1); if (prof >= 3 && r.r() < .42f) { V2 u = norm(d); float t = r.e(-.8f, .8f), c = std::cos(t), s = std::sin(t); V2 q(u.x * c - u.y * s, u.x * s + u.y * c); fractale(S, m, m + q * (len(d) * r.e(.35f, .75f)), wm * .55f, .2f, amp, r, prof - 1); } }
struct Buf { std::vector<float> c, t, h; Buf() : c((size_t)W * H, 0), t((size_t)W * H, 0), h((size_t)W * H, 0) {} };
static void graver(Buf &B, const std::vector<Seg> &S, float halo) { for (const Seg &s : S) { float m = halo * 3.2f + 6; V2 lo(std::min(s.a.x, s.b.x) - m, std::min(s.a.y, s.b.y) - m), hi(std::max(s.a.x, s.b.x) + m, std::max(s.a.y, s.b.y) + m); V2 e = s.b - s.a; float l2 = std::max(1e-6f, dot(e, e)); zone(lo, hi, [&](V2 p, int x, int y) { float k = sat(dot(p - s.a, e) / l2), d = len(p - s.a - e * k), w = mix(s.wa, s.wb, k) * .5f; size_t i = (size_t)y * W + x; float q = .5f / ECH + .25f; B.c[i] = std::max(B.c[i], sstep(w + q, w - q, d)); float w2 = w * 2.1f + 1.1f; B.t[i] = std::max(B.t[i], sstep(w2 + q, w2 - q, d) * sat(w * 1.4f)); B.h[i] = std::max(B.h[i], std::exp(-d / halo) * sat(w * 1.1f)); }); } }
static void allumer(Couche &L, const Buf &B, const Feu &K, float force) {
#pragma omp parallel for
  for (int i = 0; i < W * H; i++) { if (B.h[i] < .004f) continue; float *o = &L.v[(size_t)i * 4]; plus(o, K.corps * (.42f * force * B.h[i])); sur(o, K.corps * 1.25f, B.t[i] * .9f * force); sur(o, V3(2.8f), B.c[i] * force); }
}

// ── traits d'énergie : toute courbe devient une suite de segments à épaisseur variable ──
struct Chemin { std::vector<V2> p; std::vector<V2> n; int N; Chemin(const std::vector<V2> &c, int N_ = 200) : N(N_) { std::vector<V3> q; for (V2 a : c) q.push_back(V3(a.x, a.y, 0)); Courbe k(q); for (int i = 0; i <= N; i++) { V3 a = k.at(i / (float)N); p.push_back(V2(a.x, a.y)); } for (int i = 0; i <= N; i++) { V2 d = norm(p[std::min(N, i + 1)] - p[std::max(0, i - 1)]); n.push_back(V2(-d.y, d.x)); } }
  V2 at(float t) const { float f = sat(t) * N; int i = std::min((int)f, N - 1); f -= i; return p[i] * (1 - f) + p[i + 1] * f; } V2 nor(float t) const { return n[std::min(N, (int)(sat(t) * N))]; } };
template <class P, class E> static void tracer(std::vector<Seg> &S, int n, P pos, E ep) { V2 a = pos(0.f); for (int i = 1; i <= n; i++) { float t0 = (i - 1) / (float)n, t1 = i / (float)n; V2 b = pos(t1); S.push_back({a, b, ep(t0), ep(t1)}); a = b; } }
static float fuseau(float t, float k = 1.f) { return std::pow(std::max(0.f, std::sin(PI * std::pow(sat(t), k))), .8f); } // 0 → 1 → 0

// traînée : grand ruban au pinceau (bords effilochés, 3 tons) + brins clairs
static void trainee(Couche &L, Buf &B, const Chemin &C, float larg, const Feu &K, float g, float force) {
  V2 lo(1e9f, 1e9f), hi(-1e9f, -1e9f); for (V2 q : C.p) lo = V2(std::min(lo.x, q.x), std::min(lo.y, q.y)), hi = V2(std::max(hi.x, q.x), std::max(hi.y, q.y)); float m = larg * 1.3f; int y0 = std::max(0, (int)((lo.y - m) * ECH)), y1 = std::min(H, (int)((hi.y + m) * ECH)), x0 = std::max(0, (int)((lo.x - m) * ECH)), x1 = std::min(W, (int)((hi.x + m) * ECH));
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
    V2 p((x + .5f) / ECH, (y + .5f) / ECH); float b = 1e18f, t = 0, v = 0; for (int i = 0; i < C.N; i++) { V2 e = C.p[i + 1] - C.p[i], q = p - C.p[i]; float k = sat(dot(q, e) / dot(e, e)); V2 r = q - e * k; float d = dot(r, r); if (d < b) b = d, t = (i + k) / C.N, v = dot(r, C.n[i]); }
    float w = larg * (.18f + .82f * fuseau(t, .8f)), u = std::sqrt(b) / w; if (u > 1.25f) continue; float sg = v < 0 ? -u : u; float env = sstep(0, .14f, t) * (1 - sstep(.78f, 1.f, t)); float n = fbm2(V2(sg * 4.2f + g, t * 7.f + g * 2), 4, .6f) - .5f; float q = (1 - std::pow(u, 2.4f)) * env + n * 1.25f * sat(env * 2) - .10f; if (q <= .25f) continue; float z = .03f; float *o = L.at(x, y);
    sur(o, K.fond, sstep(.30f - z, .30f + z, q) * .50f * force); sur(o, K.corps, sstep(.68f - z, .68f + z, q) * .62f * force); sur(o, K.vif * .8f, sstep(1.02f - z, 1.02f + z, q) * .80f * force);
  }
  Alea a((uint32_t)(g * 100)); for (int i = 0; i < 15; i++) { float o = a.e(-1.15f, 1.15f), t0 = a.e(0, .55f), t1 = std::min(1.f, t0 + a.e(.22f, .5f)), ep = a.e(1.2f, 4.6f) * (i % 4 ? 1 : 1.6f), ph = a.e(0, 6.f); std::vector<Seg> S; tracer(S, 60, [&](float u) { float t = mix(t0, t1, u); return C.at(t) + C.nor(t) * (larg * (.18f + .82f * fuseau(t, .8f)) * (o + .10f * std::sin(t * 9 + ph))); }, [&](float u) { return ep * fuseau(u, .7f); }); graver(B, S, 7); }
}

// brins de spirale : ils relient les deux camps en tournant vers le choc
static void spirale(Buf &BH, Buf &BR, uint32_t g) { Alea a(g); int devantLune = 0; for (int i = 0; i < 22; i++) { float bras = (i & 1) ? 0 : PI, th = bras + 2.30f + a.g() * .34f, r1 = a.e(640, 1180), r2 = r1 * a.e(.36f, .52f), ep = a.e(.9f, 3.4f) * (i % 7 ? 1 : 1.7f); auto pos = [&](float u) { float r = r1 * std::pow(r2 / r1, u), t = th - 1.15f * std::log(r / 500.f); return C0 + V2(std::cos(t), std::sin(t) * 1.06f) * r; }; std::vector<Seg> S; tracer(S, 70, pos, [&](float u) { return ep * fuseau(u, .75f); }); int q = 0; for (const Seg &s : S) q += cassure(s.a) > .2f; if (q > 12 && devantLune++ % 2 == 0) continue; for (const Seg &s : S) { std::vector<Seg> un{s}; graver(cote(s.a) > 0 ? BR : BH, un, 6); } } }

// orbe d'énergie tenu dans une main : corps derrière la main (masqué par la profondeur du personnage), arcs devant
static float devant(const Couche &P, V2 p, float zs) { if (!P.W) return 0; float s = 0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int x = (int)(p.x * P.W / 1080) + i, y = (int)(p.y * P.H / 1920) + j; if (x < 0 || y < 0 || x >= P.W || y >= P.H) continue; const float *q = P.at(x, y); if (q[3] > .5f && q[7] < zs) s += 1.f / 9; } return s; }
// zBoule : ce qui est plus proche passe devant la boule ; zFlammes : ce qui est plus proche passe devant ses flammes
static void orbe(Couche &L, Buf &B, const Couche &P, V2 c, float R, float zBoule, float zFlammes, const Feu &K, uint32_t g) {
  Etoile E(g + 5, 30, 1.02f, 1.10f, 1.85f, 1.f, .16f); float m = R * 2.4f; zone(c - V2(m, m), c + V2(m, m), [&](V2 p, int x, int y) {
    V2 d = p - c; float r = len(d) / R; if (r > 2.4f) return; float cache = devant(P, p, zBoule), cacheF = zFlammes == zBoule ? cache : devant(P, p, zFlammes), t = std::atan2(d.y, d.x); float *o = L.at(x, y); plus(o, K.corps * (.30f * std::exp(-std::max(0.f, r - .9f) * 3.2f) * (1 - .6f * cacheF))); float vis = 1 - cache, visF = 1 - cacheF, w = .8f / ECH / R + .008f; if (vis <= .01f) return; float ro = E.R(t); V3 fond = K.fond * .55f;
    if (r > .9f) sur(o, K.fond * .30f, .80f * std::exp(-std::max(0.f, r - 1.f) / .24f) * visF);
    sur(o, K.fond, sstep(ro + w, ro - w, r) * .80f * visF); sur(o, K.corps, sstep(ro * .90f + w, ro * .90f - w, r) * .85f * visF);
    if (r < 1) { float z = std::sqrt(1 - r * r); V3 n = rotAxe(V3(d.x / R, -d.y / R, z), norm(V3(.5f, .3f, .8f)), g * .7f); V3 m(n.x * 1.2f, n.y * 3.4f, n.z * 1.2f); float wv = fbm(m + V3((float)g, 0, 0), 3); float b = std::sin(n.y * 7.f + wv * 10.f + n.x * 2.5f) * .5f + .5f; float h = b * .66f + std::pow(1 - r, .8f) * 1.12f; V3 q = h > 1.10f ? K.blanc : h > .78f ? K.vif : h > .42f ? K.corps : fond; sur(o, q, sstep(1.f + w, 1.f - w, r) * .92f * vis); }
    float br = fbm2(V2(std::cos(t) * 1.9f + g, std::sin(t) * 1.9f), 3, .55f), e = .012f + .052f * sat((br - .36f) / .28f); if (e > .004f) sur(o, K.blanc, sstep(e + w, e - w, std::fabs(r - .985f)) * vis); });
  Alea a(g * 31 + 7); for (int i = 0; i < 5; i++) { V3 u, v; float nz; do { u = a.dir(); v = norm(cross(u, a.dir())); nz = std::fabs(cross(u, v).z); } while (nz < .30f || nz > .85f); float f0 = a.e(0, 6.28f), f1 = f0 + a.e(1.5f, 2.9f), rr = R * a.e(1.04f, 1.28f), ep = a.e(2.2f, 5.f) * std::min(1.f, R / 80.f); std::vector<Seg> S; tracer(S, 44, [&](float k) { float f = mix(f0, f1, k); V3 q = u * std::cos(f) + v * std::sin(f); return c + V2(q.x, -q.y) * rr; }, [&](float k) { return ep * fuseau(k, .8f); }); graver(B, S, 8); }
  for (int i = 0, faits = 0; i < 40 && faits < 5; i++) { float t = a.e(0, 6.28f), l = R * a.e(1.5f, 2.2f); V2 u(std::cos(t), std::sin(t)); if (libre(c + u * l) > .02f || libre(c + u * (l * .8f)) > .02f) continue; std::vector<Seg> S; fractale(S, c + u * (R * .85f), c + u * l, 3.2f, .5f, .26f, a, 5); graver(B, S, 8); faits++; }
}

// anneaux d'air comprimé autour de l'avant-bras qui frappe (moitié devant ou derrière)
static void bracelets(Buf &B, V2 coude, V2 poing, int devantK, uint32_t g) { V2 u = norm(poing - coude), n(-u.y, u.x); Alea a(g); const float T[3] = {.08f, .40f, .70f}, R[3] = {102, 86, 72}; for (int i = 0; i < 3; i++) { V2 c = coude + (poing - coude) * T[i]; float r = R[i], ap = .30f, ph = a.e(-.4f, .4f), ep = 4.6f - i * .8f; std::vector<Seg> S; tracer(S, 48, [&](float k) { float f = ph + PI * k * 1.04f; return c + n * (std::cos(f) * r) + u * (-std::sin(f) * r * ap * devantK + std::cos(f) * r * .16f); }, [&](float k) { return ep * fuseau(k, .9f); }); graver(B, S, 7); } }

// langues fines devant le corps : elles naissent juste dans le bord de la silhouette et suivent le courant de l'aura
static void langues(Buf &B, const Champ &S, const Couche &P, float zMax, float g, int n, uint32_t graine) { // zMax : pas sur ce qui flotte au loin (cape)
  Alea a(graine); int faites = 0; for (int essai = 0; essai < n * 400 && faites < n; essai++) {
    V2 p(a.e(0, 1080), a.e(0, 1920)); float d = S.lire(p); if (d > -5 || d < -34) continue; if (P.at(std::min(P.W - 1, (int)(p.x * P.W / 1080)), std::min(P.H - 1, (int)(p.y * P.H / 1920)))[7] > zMax) continue; if (libre(p) > .01f || len(p - C0) < 130) continue; V2 u = courant(p, g); if (S.lire(p + u * 40.f) < d + 14) continue; // le courant doit sortir du corps
    float l = a.e(60, 140), ep = a.e(1.8f, 4.4f); std::vector<Seg> T; V2 q = p; bool ok = true; const int N = 22; for (int i = 0; i < N; i++) { V2 r = q + courant(q, g) * (l / N); if (libre(r) > .02f) { ok = false; break; } float k0 = i / (float)N, k1 = (i + 1) / (float)N; auto e = [&](float k) { return ep * std::pow(std::sin(PI * std::pow(sat(k * .97f + .02f), .55f)), 1.1f); }; T.push_back({q, r, e(k0), e(k1)}); q = r; }
    if (ok) graver(B, T, 7), faites++; }
}

// étincelles et braises
static void etincelles(Buf &BH, Buf &BR, int n, float r0, float r1, float ep, uint32_t g, bool partoutK) {
  Alea a(g); for (int i = 0; i < n; i++) {
    float t = a.e(0, 2 * PI), k = std::pow(a.r(), partoutK ? .8f : 1.7f), r = mix(r0, r1, k); V2 u(std::cos(t), std::sin(t)), p = C0 + u * r; float l = (10 + r * .17f * a.r()) * (a.r() < .2f ? 2.f : 1.f), e = ep * a.e(.35f, 1.3f) * (1.1f - .5f * k), cb0 = a.e(-.10f, .10f); V2 cb = V2(u.y, -u.x) * (l * cb0);
    if (std::max(libre(p), std::max(libre(p + u * (l * .5f)), libre(p + u * l))) > .01f) continue;
    if ((cassure(p) > .1f && hach(i, g) < .6f) || (calmePlanete(p) > .1f && hach(i, g) < .78f)) continue;
    std::vector<Seg> S; tracer(S, 6, [&](float q) { return p + u * (l * q) + cb * (4 * q * (1 - q)); }, [&](float q) { return e * std::pow(q, .6f) * (q > .92f ? .6f : 1.f); }); graver(dot(u, AXE) > 0 ? BR : BH, S, 5);
  }
}
static void braises(Buf &BH, Buf &BR, int n, uint32_t g) {
  Alea a(g); for (int i = 0; i < n; i++) { V2 p(a.e(0, 1080), a.e(0, 1920)); float r = .9f + 3.6f * std::pow(a.r(), 4.f); if (libre(p) > .01f || len(p - C0) < 75 || (cassure(p) > .1f && hach(i, g) < .6f)) continue; std::vector<Seg> S{{p, p + V2(.01f, .01f), r, r}}; graver(cote(p) > 0 ? BR : BH, S, 6); }
}

// lignes de vitesse : coins effilés qui visent le choc, plus denses vers les bords
static void lignes(Couche &L, uint32_t g, float densite, float force, const Champ *SA, const Champ *SB) {
  const int N = 420; std::vector<V3> K(N); Alea a(g); for (int i = 0; i < N; i++) { K[i] = a.r() < densite ? V3((i + a.e(-.4f, .4f)) * 2 * PI / N, a.e(.0016f, .0062f) * (a.r() < .12f ? 2.f : 1.f), a.e(.62f, .95f)) : V3(-9, 0, 0); if (K[i].x < -5) K[i].y = 0; }
  partout([&](V2 p, int x, int y) { V2 d = p - C0; float r = len(d); if (r < 330) return; float t = std::atan2(d.y, d.x), tx = d.x > 0 ? (1080 - C0.x) / std::max(1e-3f, d.x) : -C0.x / std::min(-1e-3f, d.x), ty = d.y > 0 ? (1920 - C0.y) / std::max(1e-3f, d.y) : -C0.y / std::min(-1e-3f, d.y); float bord = 1 / std::min(tx, ty); // 0 au choc, 1 au bord de l'image
    int c = (int)std::lround((t < 0 ? t + 2 * PI : t) * N / (2 * PI)); float m = 0; for (int k = -2; k <= 2; k++) { const V3 &q = K[((c + k) % N + N) % N]; if (q.y <= 0) continue; float dt = std::fabs(std::remainder(t - q.x, 2 * PI)), av = (bord - q.z) / std::max(.05f, 1.02f - q.z); if (av <= 0) continue; float w = q.y * std::pow(av, .8f), e = .6f / (r * ECH); m = std::max(m, sstep(w + e, w - e, dt) * (.45f + .55f * sat(av))); }
    if (m <= 0) return; float f = force * m * (1 - .92f * visage(p)); if (SA && SA->lire(p) < 0) f *= .25f; if (SB && SB->lire(p) < 0) f *= .25f; float cc = sstep(-160, 160, cote(p)); sur(L.at(x, y), mix(FCYAN.corps, FROUGE.corps, cc) * .80f, f); });
}

// rochers flous au tout premier plan, dans les coins
static void premierPlan(Couche &L) {
  Couche R(W, H, 4); dessinerRoche(R, V2(1010, 1886), 168, 4477, C0, .45f, 1, 1.8f, true); dessinerRoche(R, V2(16, 26), 104, 4442, C0, .45f, 1, 1.6f, true); dessinerRoche(R, V2(1080, 1640), 40, 4505, C0, .45f, 1, 1.2f, true);
  float sig = 2.6f * ECH; int q = (int)std::ceil(sig * 2.6f); std::vector<float> k(q + 1); float s = 0; for (int i = 0; i <= q; i++) k[i] = std::exp(-.5f * i * i / (sig * sig)), s += i ? 2 * k[i] : k[i]; for (auto &v : k) v /= s; Couche T(W, H, 4);
  for (int pas = 0; pas < 2; pas++) { const Couche &A = pas ? T : R; Couche &Z = pas ? R : T;
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float c[4] = {0, 0, 0, 0}; for (int i = -q; i <= q; i++) { const float *a = A.at(pas ? x : std::min(W - 1, std::max(0, x + i)), pas ? std::min(H - 1, std::max(0, y + i)) : y); float w = k[std::abs(i)]; for (int j = 0; j < 4; j++) c[j] += a[j] * w; } std::memcpy(Z.at(x, y), c, 16); } }
#pragma omp parallel for
  for (int i = 0; i < W * H; i++) { const float *a = &R.v[(size_t)i * 4]; float *o = &L.v[(size_t)i * 4]; for (int j = 0; j < 3; j++) o[j] = o[j] * (1 - a[3]) + a[j] * .52f; o[3] = 1 - (1 - o[3]) * (1 - a[3]); }
}

int main(int ac, char **av) {
  std::string dir = ".", ref; W = 540; std::string sans; // -ref : silhouettes de référence à 1080 px, pour que flammes et langues soient identiques à toutes les tailles
  for (int i = 1; i < ac; i++) { std::string a = av[i]; if (a == "-w") W = atoi(av[++i]); else if (a == "-d") dir = av[++i]; else if (a == "-ref") ref = av[++i]; else if (a == "-sans") sans = av[++i]; else { fprintf(stderr, "option inconnue : %s\n", a.c_str()); return 1; } }
  auto fait = [&](const char *n) { return sans.find(n) == std::string::npos; }; double t0 = omp_get_wtime(); H = (int)std::lround(W * 16 / 9.f); ECH = W / 1080.f;
  FCYAN = {hexl(0x0b4fd6) * .9f, hexl(0x18c8ff) * 1.05f, hexl(0xa6f6ff) * 1.7f, V3(2.6f)}; FROUGE = {hexl(0x9c0a62) * .95f, hexl(0xff2a5c) * 1.10f, hexl(0xffb0c4) * 1.7f, V3(2.6f)};
  Couche ch, cr; ch.lire(dir + "/heros.lay"); cr.lire(dir + "/rival.lay"); Couche rh, rr; if (!ref.empty() && ref != dir) rh.lire(ref + "/heros.lay"), rr.lire(ref + "/rival.lay"); const Couche &sh = rh.W ? rh : ch, &sr = rr.W ? rr : cr; Champ SH, SR; SH.depuis(sh); SR.depuis(sr); Couche ar(W, H, 4), mi(W, H, 4), avt(W, H, 4);
  const Points P = points();
  Buf aH, aR, vH, vR; // traits derrière / devant, par camp
  if (fait("lignes")) lignes(ar, 12, .42f, .17f, nullptr, nullptr);
  if (fait("ambiance")) ambiance(ar);
  if (fait("trainees")) {
    trainee(ar, aH, Chemin({{1420, 1420}, {1130, 1700}, {800, 1862}, {470, 1850}, {190, 1690}, {110, 1420}, {250, 1180}, {500, 1030}}), 105, FCYAN, 3.f, .9f);
    trainee(ar, aR, Chemin({{-260, 640}, {-60, 250}, {250, 40}, {620, -20}, {950, 130}, {1040, 440}, {890, 720}, {600, 920}}), 115, FROUGE, 7.f, .95f); spirale(aH, aR, 21);
  }
  if (fait("onde")) { anneau(ar, 640, .30f, 5.f, 3, -1, .55f); anneau(ar, 420, .32f, 8.f, 9, -1, .9f); }
  if (fait("bracelets")) { bracelets(aH, P.coudeH, P.poingH, -1, 4); bracelets(aR, P.coudeR, P.poingR, -1, 6); }
  if (fait("etincelles")) { etincelles(aH, aR, 120, 200, 1150, 2.8f, 25, true); braises(aH, aR, 180, 35); }
  allumer(ar, aH, FCYAN, .85f); allumer(ar, aR, FROUGE, .85f);
  if (fait("aura")) { aura(ar, SR, FROUGE, 5, 150, 1.f); aura(ar, SH, FCYAN, 2, 150, 1.f); }
  if (fait("choc")) choc(ar, Etoile(31, 40, 92, 150, 600, .55f, .19f), 1.f, 1.f);
  if (fait("orbes")) { orbe(mi, vR, cr, P.orbeR, 52, P.zOrbeR + .012f, 2.95f, FROUGE, 3); orbe(avt, vH, ch, P.orbeH + V2(2, 2), 118, 2.60f, 2.60f, FCYAN, 8); }
  if (fait("bracelets")) { bracelets(vH, P.coudeH, P.poingH, 1, 4); bracelets(vR, P.coudeR, P.poingR, 1, 6); }
  if (fait("onde")) { anneau(avt, 640, .30f, 5.f, 3, 1, .55f); anneau(avt, 420, .32f, 8.f, 9, 1, .9f); }
  if (fait("choc")) { mordre(mi, SR.lisse(), FROUGE, 4, .68f); mordre(avt, SH.lisse(), FCYAN, 9); choc(avt, Etoile(77, 12, 20, 46, 150, .16f, .20f, .10f, 2.6f), 1.f, 1.f, .88f, .74f); contact(avt); }
  if (fait("eclairs")) { Alea a(5); std::vector<Seg> S, Q; const float AN[] = {-.78f, -.18f, .62f, 1.08f}; for (float an : AN) { float t = an + a.e(-.06f, .06f); V2 u(std::cos(t), std::sin(t)); V2 p = C0 + u * 120, q = C0 + u * a.e(330, 520); fractale(dot(u, AXE) > 0 ? Q : S, p, q, 4.4f, .8f, .20f, a, 6); } graver(vH, S, 10); graver(vR, Q, 10); }
  if (fait("langues")) { Buf lH, lR; if (sh.W) langues(lH, SH, sh, 2.95f, 2, 15, 71); if (sr.W) langues(lR, SR, sr, 3.30f, 5, 13, 72); allumer(avt, lH, FCYAN, .72f); allumer(avt, lR, FROUGE, .72f); }
  if (fait("etincelles")) { etincelles(vH, vR, 120, 170, 640, 3.4f, 15, false); braises(vH, vR, 50, 45); }
  allumer(avt, vH, FCYAN, 1); allumer(avt, vR, FROUGE, 1);
  if (fait("lignes")) lignes(avt, 44, .13f, .15f, &SH, &SR);
  if (fait("rochers")) premierPlan(avt);
  ar.sauver(dir + "/fx_arriere.lay"); mi.sauver(dir + "/fx_milieu.lay"); avt.sauver(dir + "/fx_avant.lay"); fprintf(stderr, "energie %dx%d  %.1f s\n", W, H, omp_get_wtime() - t0); return 0;
}
