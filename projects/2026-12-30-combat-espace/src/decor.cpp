// decor.cpp — l'espace : nébuleuse peinte à deux camps, étoiles, planète, lune qui se brise, ceinture de rochers.
// Usage : decor -w largeur -o decor.lay [-seul nebuleuse|etoiles|planete|lune|roches]
#include "espace.hpp"

static const V2 C0(541, 973);                       // le choc, en pixels de référence
static const V2 AXE = norm(V2(.42f, -.91f));        // axe des poings, vers le rival (haut droite)

// ───────── nébuleuse ─────────
struct Pal { V3 noir, sombre, moyen, clair, vif; };
static const Pal FROID = {hexl(0x050a1a), hexl(0x0a1a3c), hexl(0x0f3a66), hexl(0x1f7fa8), hexl(0x7fe6f2)};
static const Pal VIOLET = {hexl(0x0d0722), hexl(0x1f1048), hexl(0x43207c), hexl(0x7d48c0), hexl(0xd2aaff)};
static const Pal CHAUD = {hexl(0x1c0524), hexl(0x4a0d48), hexl(0x96195f), hexl(0xe8467c), hexl(0xffb3bd)};
static Pal pal(float c) { auto m = [&](V3 a, V3 b, V3 d) { return c < .5f ? mix(a, b, c * 2) : mix(b, d, c * 2 - 1); }; return {m(FROID.noir, VIOLET.noir, CHAUD.noir), m(FROID.sombre, VIOLET.sombre, CHAUD.sombre), m(FROID.moyen, VIOLET.moyen, CHAUD.moyen), m(FROID.clair, VIOLET.clair, CHAUD.clair), m(FROID.vif, VIOLET.vif, CHAUD.vif)}; }
static float bosse(V2 p, V2 c, V2 r) { V2 q((p.x - c.x) / r.x, (p.y - c.y) / r.y); return std::exp(-dot(q, q)); }

// bosses rondes (contours festonnés, comme des nuages peints) : maximum de dômes tirés au hasard
static float domes(V2 p, int g) { int X = (int)std::floor(p.x), Y = (int)std::floor(p.y); float b = 0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int cx = X + i, cy = Y + j; V2 q(cx + hach(cx, cy, g), cy + hach(cx, cy, g + 1)); float R = .62f + .42f * hach(cx, cy, g + 2); V2 d = p - q; float h = 1 - dot(d, d) / (R * R); if (h > -.4f) { h *= .70f + .30f * hach(cx, cy, g + 3); b = smax(b, h, .34f); } } return b; }
static float moutons(V2 p, int g) { float s = domes(p, g); p = V2(p.x * 1.9f - p.y * 1.0f + 3.3f, p.x * 1.0f + p.y * 1.9f + 1.9f); s += .30f * domes(p, g + 10); p = V2(p.x * 1.8f - p.y * 1.2f + 7.7f, p.x * 1.2f + p.y * 1.8f + 4.4f); s += .11f * domes(p, g + 20); return s / 1.41f; }
// bras de spirale (sens horaire vers le choc) : 1 au centre du bras, 0 entre deux bras
static float bras2(V2 d, float phase, float tour) { float r = std::max(20.f, len(d)), t = std::atan2(d.y, d.x); return .5f + .5f * std::cos(2 * (t + tour * std::log(r / 500.f) - phase)); }

struct Banc { float ech; int g; float seuil, pas, op; int niv; };
static float densite(V2 p, const Banc &b, float masque) { V2 q = p * (1 / b.ech) + V2(b.g * 1.7f, b.g * 2.9f); V2 w(fbm2(q * .7f + V2(3.1f, 8.4f), 3), fbm2(q * .7f + V2(9.7f, 1.2f), 3)); q = q + (w - V2(.5f, .5f)) * .55f; return masque + .62f * (moutons(q, b.g * 40) - .5f) + .55f * (fbm2(q * .55f + V2(5, 5), 3) - .5f); }

static int FOND = 1; // derrière la cape : 0 = clair et chaud (contre-jour), 1 = violet-bleu profond
static V3 nebuleuse(V2 p, float &voile) {
  V2 d = p - C0; float s = dot(d, AXE) / 1000, r = len(d); float camp = sstep(-.40f, .42f, s + .30f * (fbm2(p * .0022f, 3) - .5f)); Pal P = pal(camp); float cape = bosse(p, V2(560, 130), V2(680, 330));
  if (FOND == 0) { Pal Q = {hexl(0x5a1238), hexl(0xa8325a), hexl(0xf0707c), hexl(0xffb49a), hexl(0xffe6cc)}; float k = sat(cape * 1.25f); P = {mix(P.noir, Q.noir, k), mix(P.sombre, Q.sombre, k), mix(P.moyen, Q.moyen, k), mix(P.clair, Q.clair, k), mix(P.vif, Q.vif, k)}; }
  else { Pal Q = {hexl(0x080622), hexl(0x14124a), hexl(0x2b2c86), hexl(0x5a62cf), hexl(0xb4b8ff)}; float k = sat(cape * 1.35f); P = {mix(P.noir, Q.noir, k), mix(P.sombre, Q.sombre, k), mix(P.moyen, Q.moyen, k), mix(P.clair, Q.clair, k), mix(P.vif, Q.vif, k)}; }
  float cr = bosse(p, V2(830, 420), V2(400, 400)), ch = bosse(p, V2(200, 1420), V2(420, 430)), lune = bosse(p, V2(230, 640), V2(420, 400)); // clair derrière le rival, sombre derrière le héros
  float lueur = std::exp(-r / 300.f), air = fbm2(p * .0026f + V2(7, 2), 4); V2 L = d * (-1 / std::max(1.f, r));
  // fond à l'aérographe
  V3 c = mix(P.noir, P.sombre, sat(.25f + 1.1f * (air - .42f) * 2 + .5f * cr - .6f * ch)); c = mix(c, P.moyen, sat(.95f * cr * (.55f + air * .9f))); c = mix(c, P.clair, sat(.42f * bosse(p, V2(880, 380), V2(250, 270)))); c = mix(c, VIOLET.moyen, .45f * lueur);
  c = mix(c, FROID.moyen, .5f * bosse(p, V2(930, 1330), V2(330, 230)) * (.4f + air)); voile = .25f * cr;
  // filaments étirés le long de la spirale (cirrus d'énergie), très doux
  { float u = std::atan2(d.y, d.x) + 1.15f * std::log(std::max(30.f, r) / 500.f), v = std::log(std::max(30.f, r)); V2 q(std::cos(u) * 5.5f, std::sin(u) * 5.5f); float f = fbm2(V2(q.x + v * .8f, q.y - v * .5f) * 1.6f + V2(20, 20), 5, .62f); float fil = sstep(.50f, .72f, f) * sstep(140, 420, r) * (1 - .75f * ch) * (1 - .6f * lune); c = mix(c, mix(P.moyen, P.clair, .35f + .4f * cr), .42f * fil); }
  // bancs de nuages : contour net et lumineux du côté du choc, fondu vers l'intérieur
  const Banc B[2] = {{300, 1, .52f, .075f, .92f, 3}, {190, 2, .60f, .070f, .95f, 3}};
  for (int k = 0; k < 2; k++) {
    float br = bras2(d, k ? .55f : .25f, 1.15f); float m = .34f + .36f * br * sstep(120, 420, r) - .30f * ch - .22f * lune + .10f * cr - .25f * sstep(260, 90, r) + (k ? -.02f : 0.f);
    float h = densite(p, B[k], m); if (h < B[k].seuil) continue; const float E = 16; V2 g(densite(p + V2(E, 0), B[k], m) - densite(p - V2(E, 0), B[k], m), densite(p + V2(0, E), B[k], m) - densite(p - V2(0, E), B[k], m)); float gl = len(g); V2 n = gl > 1e-6f ? g * (-1 / gl) : V2(0, 0); float lit = sat(.40f + .66f * dot(n, L) * sstep(.0f, .05f, gl)); lit *= lit;
    for (int i = 0; i < B[k].niv; i++) {
      float x = h - B[k].seuil - i * B[k].pas; if (x <= 0) break; float cov = sstep(0, .006f, x), bord = std::exp(-x / .060f), fil = std::exp(-x / .010f);
      V3 corps = mix(P.sombre, P.moyen, sat(.22f + .24f * i + .35f * cr - .4f * ch)); V3 e = mix(P.moyen, P.clair, sat(.30f + .25f * i + .35f * cr)); V3 col = mix(corps, e, sat(bord * lit * 1.5f * (1 - .55f * ch))); col = mix(col, mix(P.clair, P.vif, sat(.35f + .8f * lueur + .3f * cr)), sat(fil * lit * 1.1f * (1 - .7f * ch)));
      c = mix(c, col, cov * B[k].op * mix(.30f, 1.f, sat(1.2f * lit + .25f * i))); voile = std::max(voile, cov * (.5f + .25f * i));
    }
  }
  // poussière sombre au premier plan de la nébuleuse, en contre-jour, sur les bords
  { Banc b{210, 5, .60f, .1f, 1.f, 1}; float bordX = std::fabs(p.x - 540) / 540, bordY = std::fabs(p.y - 960) / 960; float m = .02f + .36f * sstep(.45f, 1.05f, bordX) + .30f * sstep(.60f, 1.05f, bordY) - .16f * cr; float h = densite(p, b, m), x = h - b.seuil; if (x > 0) { const float E = 5; V2 g(densite(p + V2(E, 0), b, m) - h, densite(p + V2(0, E), b, m) - h); float gl = len(g); V2 n = gl > 1e-6f ? g * (-1 / gl) : V2(0, 0); float lit = sat(.35f + .75f * dot(n, L)); V3 col = mix(P.noir * .8f, P.clair, .8f * lit * lit * std::exp(-x / .018f)); col = mix(col, P.sombre, .55f * std::exp(-x / .10f)); float a = sstep(0, .007f, x); c = mix(c, col, a); voile = std::max(voile, a); } }
  return c;
}

// ───────── lune qui se brise ───────── (repère local : rayon 1, x droite, y haut, z vers nous)
static const V2 LUNE(212, 632); static const float RLUNE = 330;
struct Bloc { V3 c, o, ax; float cs, sn, r, q, e; int id; std::vector<V3> n; std::vector<float> d; // c = centre, o = déplacement, q = force de l'éclatement (0 = intact)
  V3 loc(V3 x) const { V3 v = x - o - c; return v * cs + cross(ax, v) * (-sn) + ax * (dot(ax, v) * (1 - cs)) + c; } V3 dirMon(V3 v) const { return v * cs + cross(ax, v) * sn + ax * (dot(ax, v) * (1 - cs)); } };
struct Cratere { V3 c; float r, p; };
struct Lune {
  std::vector<Bloc> B; std::vector<Cratere> K; V3 I = norm(V3(.66f, -.70f, .34f)); // I = point de rupture, face au choc
  static V3 foyer() { return V3(.28f, -.39f, .877f); } // cœur en fusion, face à nous
  Lune() {
    Alea a(77); std::vector<V3> g; for (int i = 0; i < 26; i++) g.push_back(a.dir() * std::cbrt(a.e(.15f, 1.f))); while (g.size() < 62) { V3 p = I * .80f + V3(a.g(), a.g(), a.g()) * .56f; if (len(p) < 1.02f && len(p) > .55f) g.push_back(p); }
    int N = (int)g.size(); std::vector<V3> ce(N); std::vector<int> nb(N, 0); std::vector<V3> ech; for (int i = 0; i < 90000; i++) ech.push_back(a.dir() * std::cbrt(a.r())); std::vector<int> ap(ech.size());
    for (size_t i = 0; i < ech.size(); i++) { float m = 9; for (int j = 0; j < N; j++) { float d = len2(ech[i] - g[j]); if (d < m) m = d, ap[i] = j; } ce[ap[i]] += ech[i]; nb[ap[i]]++; }
    B.resize(N); for (int i = 0; i < N; i++) { Bloc &b = B[i]; b.c = nb[i] ? ce[i] / (float)nb[i] : g[i]; b.r = 0; b.id = i + 1; }
    for (size_t i = 0; i < ech.size(); i++) B[ap[i]].r = std::max(B[ap[i]].r, len(ech[i] - B[ap[i]].c));
    for (int i = 0; i < N; i++) {
      Bloc &b = B[i]; b.r += .10f; std::vector<std::pair<float, int>> v; for (int j = 0; j < N; j++) if (j != i) v.push_back({len2(g[j] - g[i]), j}); std::sort(v.begin(), v.end()); for (int k = 0; k < std::min(N - 1, 30); k++) { V3 q = g[v[k].second]; V3 n = norm(q - g[i]); b.n.push_back(n); b.d.push_back(dot(n, (q + g[i]) * .5f)); }
      float ds = len(b.c - I * .92f); b.q = std::exp(-std::pow(ds / .66f, 2.6f)); if (b.q < .03f) b.q = 0; b.e = .003f + .010f * b.q + .034f * std::exp(-len2(b.c - foyer() * .85f) / .15f); float f = b.q * a.e(.55f, 1.25f); V3 u = norm(b.c - I * .30f + a.dir() * .16f); V3 lat = b.c - I * dot(b.c, I); // s'écarte vers l'extérieur, un peu en corolle
      b.o = (u * .50f + norm(lat + V3(1e-4f)) * .52f * sat(len(lat) * 2.f) + V3(0, 0, .10f)) * f * (b.r < .36f ? 1.35f : .95f); b.ax = a.dir(); float an = a.e(-.55f, .55f) * b.q; b.cs = std::cos(an); b.sn = std::sin(an); if (b.q == 0) { b.id = 1000; b.o = V3(0); b.cs = 1; b.sn = 0; }
    }
    // le bloc qui couvrait le cœur est éclaté en cinq dalles écartées, près du noyau : la matière en fusion se voit entre elles
    { const Bloc m = B[30]; V3 w = norm(m.c), ex = norm(V3(w.z, 0, -w.x)), ey = cross(w, ex); const float P[5][4] = {{.20f, .13f, .10f, .10f}, {-.07f, .20f, .04f, -.12f}, {-.25f, .02f, .02f, .14f}, {-.05f, -.10f, .13f, -.09f}, {.20f, -.14f, .05f, .12f}}; auto germe = [&](int k) { return w * .84f + ex * P[k][0] + ey * P[k][1]; };
      for (int k = 0; k < 5; k++) { Bloc b = m; b.c = germe(k); b.r = .44f; b.id = 101 + k; for (int j = 0; j < 5; j++) if (j != k) { V3 n = norm(germe(j) - b.c); b.n.push_back(n); b.d.push_back(dot(n, (germe(j) + b.c) * .5f)); } b.e = .026f; b.o = V3(m.o.x, m.o.y, .10f) + (b.c - w * .84f) * .42f + w * P[k][2]; b.cs = std::cos(P[k][3]); b.sn = std::sin(P[k][3]); if (k) B.push_back(b); else B[30] = b; } }
    // rien derrière les poings ni derrière la tête du héros : on retire les morceaux qui s'y projettent
    std::vector<Bloc> V; for (const Bloc &b : B) { V3 m = b.c + b.o; float k = RLUNE * 5.2f / (5.2f - m.z); V2 s(LUNE.x + m.x * k, LUNE.y - m.y * k); if (b.q > 0 && (len(s - C0) < 205 || s.x > 610 || len(s - V2(250, 1220)) < 215)) continue; V.push_back(b); } B.swap(V);
    for (int i = 0; i < 95; i++) { float r = .028f + .20f * std::pow(a.r(), 3.6f); K.push_back({a.dir(), r, r * a.e(.42f, .62f)}); }
    K.push_back({norm(V3(-.42f, .30f, .85f)), .27f, .13f}); K.push_back({norm(V3(-.12f, .72f, .68f)), .17f, .09f}); K.push_back({norm(V3(-.80f, -.10f, .58f)), .19f, .10f});
  }
  static V3 gauchi(V3 p) { V3 q = p * 5.2f, r = p * 15.f; return p + V3(bruit(q) - .5f, bruit(q + V3(31, 7, 3)) - .5f, bruit(q + V3(5, 17, 41)) - .5f) * .085f + V3(bruit(r + V3(9, 1, 4)) - .5f, bruit(r + V3(2, 27, 3)) - .5f, bruit(r + V3(15, 7, 11)) - .5f) * .030f; }
  float bloc(const Bloc &b, V3 x, float *bord = nullptr, V3 *lo = nullptr) const { // SDF d'un bloc
    V3 p = b.loc(x); float s = len(p) - 1; if (lo) *lo = p; float m = -9; for (size_t i = 0; i < b.n.size(); i++) m = std::max(m, dot(b.n[i], p) - b.d[i]); if (std::max(s, m) > .16f && !bord) return std::max(s, m - .075f); V3 w = gauchi(p); m = -9; for (size_t i = 0; i < b.n.size(); i++) m = std::max(m, dot(b.n[i], w) - b.d[i]); if (bord) *bord = -m; return std::max(s, (m + (b.q > 0 ? b.e : -.006f)) * .8f);
  }
  static float noyau(V3 p) { return len(p) - .74f - .19f * std::exp(-len2(p - foyer() * .85f) / .20f) - .05f * bruit(p * 4.f); }
  static float worley3(V3 p, float &f2) { int X = (int)std::floor(p.x), Y = (int)std::floor(p.y), Z = (int)std::floor(p.z); float a = 9, b = 9; for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { V3 g(X + i + hach(X + i, Y + j, Z + k), Y + j + hach(X + i + 57, Y + j, Z + k), Z + k + hach(X + i, Y + j + 91, Z + k)); float d = len2(g - p); if (d < a) b = a, a = d; else if (d < b) b = d; } f2 = std::sqrt(b); return std::sqrt(a); }
  // rayon caméra → tache
  bool rayon(float px, float py, Tache &t) const {
    V3 o(0, 0, 5.2f), d = norm(V3((px - LUNE.x) / RLUNE, -(py - LUNE.y) / RLUNE, 0) - o); const Bloc *L[64]; int n = 0; float t0 = 1e9f, t1 = 0;
    for (const Bloc &b : B) { V3 q = o - b.c - b.o; float bb = dot(q, d), c = dot(q, q) - b.r * b.r, h = bb * bb - c; if (h <= 0 || n >= 64) continue; h = std::sqrt(h); L[n++] = &b; t0 = std::min(t0, -bb - h); t1 = std::max(t1, -bb + h); }
    if (!n) return false; float x = t0; const Bloc *hit = nullptr; bool coeur = false; for (int i = 0; i < 110 && x < t1; i++) { V3 p = o + d * x; float m = noyau(p); const Bloc *h = nullptr; for (int k = 0; k < n; k++) { float s = bloc(*L[k], p); if (s < m) m = s, h = L[k]; } if (m < .0012f) { hit = h; coeur = !h; break; } x += std::max(m * .8f, .0015f); }
    if (!hit && !coeur) return false; V3 p = o + d * x; t.z = x; t.enc = hexl(0x140a2c);
    if (coeur) { t.id = 2000; t.n = norm(p); t.ep = 0; float v = 1.02f * std::exp(-len2(p - foyer() * .88f) / .075f) + .40f * std::exp(-len2(p - I * .8f) / .40f) + .95f * (fbm(p * 7.f, 4) - .5f); t.col = V3(0); t.emi = (v < .22f ? hexl(0x6e0b38) * .8f : v < .44f ? hexl(0xc91c3c) * 1.10f : v < .70f ? hexl(0xf6482c) * 1.35f : v < .97f ? hexl(0xff9a3a) * 1.6f : hexl(0xffecc0) * 1.9f) * mix(.35f, 1.f, sstep(170, 430, len(V2(px, py) - C0))); return true; }
    auto sd = [&](V3 q) { return bloc(*hit, q); }; const float e = .0035f; V3 N = norm(V3(1, -1, -1) * sd(p + V3(e, -e, -e)) + V3(-1, -1, 1) * sd(p + V3(-e, -e, e)) + V3(-1, 1, -1) * sd(p + V3(-e, e, -e)) + V3(1, 1, 1) * sd(p + V3(e, e, e)));
    float bord; V3 q; bloc(*hit, p, &bord, &q); bool croute = len(q) > .988f; if (croute && (bord > -.004f || hit->q == 0)) N = hit->dirMon(norm(q)); else { const float E = .045f; V3 Nl = norm(V3(1, -1, -1) * sd(p + V3(E, -E, -E)) + V3(-1, -1, 1) * sd(p + V3(-E, -E, E)) + V3(-1, 1, -1) * sd(p + V3(-E, E, -E)) + V3(1, 1, 1) * sd(p + V3(E, E, E))); N = norm(N * .25f + Nl); } t.id = hit->id; t.n = N; V3 u = norm(q), Nc = N; float mare = 0; const bool dalle = hit->id > 100 && hit->id < 200;
    if (croute) { V3 g; for (const Cratere &k : K) { if (dalle && k.r < .10f) continue; V3 v = u - k.c; float D = len(v), r = D / k.r; if (r > 1.5f || D < 1e-4f) continue; float h1 = r < 1 ? 2 * k.p * r * sstep(1.02f, .8f, r) : 0, rm = .42f * k.p * std::exp(-(r - 1) * (r - 1) / .022f); h1 += -2 * (r - 1) / .022f * rm; g += v * (h1 / (k.r * D)); } g += (V3(bruit(u * 11.f), bruit(u * 11.f + V3(9, 0, 0)), bruit(u * 11.f + V3(0, 9, 0))) - V3(.5f)) * .12f; g = g - u * dot(g, u); Nc = norm(hit->dirMon(norm(u - g))); mare = sstep(.52f, .56f, fbm(u * 1.9f + V3(4, 4, 4), 4)); }
    // lumière du soleil : en haut à gauche, un peu plus frontale sur les morceaux arrachés (faces claires lisibles)
    const V3 Ls = norm(mix(V3(-.74f, .56f, .30f), V3(-.56f, .52f, .64f), sat(hit->q * 1.7f))); V3 vc = V3(.95f, -1.02f, .95f) - p; float dc = len(vc); V3 Lc = vc / dc; float s1 = dot(Nc, Ls), s0 = dot(croute ? norm(p - hit->o) : N, Ls);
    // ombre portée des blocs entre eux
    if (hit->q > 0 && s1 > 0 && !(dalle && croute)) { float y = .03f; for (int i = 0; i < 26 && y < 1.2f; i++) { float m = 9; V3 r = p + Ls * y; for (int k = 0; k < n; k++) if (L[k] != hit) m = std::min(m, bloc(*L[k], r)); if (m < .004f) { s1 = -.2f; break; } y += std::max(m, .02f); } }
    float ton = s1 * .8f + s0 * .2f; V3 c; float chaleur = std::max(std::exp(-len2(p - I * .95f) / .42f), std::exp(-len2(p - foyer()) / .13f));
    if (croute) { V3 a = hexl(0xb0b9ec), b = hexl(0x757dc4), f = hexl(0x333882), g = hexl(0x171a46); if (mare > 0) a = mix(a, hexl(0x939cd8), mare), b = mix(b, hexl(0x5f67ae), mare), f = mix(f, hexl(0x2a2e72), mare), g = mix(g, hexl(0x13153c), mare); c = ton > .46f ? a : ton > .14f ? b : ton > -.12f ? f : g; }
    else { c = ton > .44f ? hexl(0x99a2de) : ton > .10f ? hexl(0x5a62b0) : ton > -.28f ? hexl(0x292c6a) : hexl(0x131238); }
    if (ton < .16f) { float k = dot(Nc, Lc) * std::exp(-dc * dc / 3.2f); if (k > .62f && croute && !dalle) c = mix(c, hexl(0xd77bb0), .45f); } // éclairé par le choc
    if (hit->q > 0) { if (!croute) { float hc = std::exp(-std::max(0.f, noyau(p)) / .085f) * (.35f + .65f * chaleur) * 1.25f; if (hc > .22f) { t.emi = hc > .70f ? hexl(0xff9444) * 1.35f : hc > .44f ? hexl(0xe8343c) * 1.0f : hexl(0x8c1440) * .75f; c = c * .25f; } }
      float w = .008f + .022f * chaleur, k = std::exp(-std::max(0.f, bord) / w) * sat(-.05f + 1.45f * chaleur); if (croute) { V3 h = k > .62f ? hexl(0xfff0cc) * 2.3f : k > .34f ? hexl(0xff7238) * 1.7f : k > .15f ? hexl(0xc41e40) * .9f : V3(0); if (h.x > 0) t.emi = h, c = V3(0); } }
    if (croute && t.emi.x <= 0) { float loin = len(q - I), portee = sat(1.28f - loin); if (portee > 0) { float f2, f1 = worley3(gauchi(q * 1.15f) * 2.0f, f2), e = (f2 - f1) / (.016f + .050f * portee * portee), pr = bruit(q * 2.3f + V3(8, 8, 8)); if (pr < .22f + .55f * portee) { V3 h = e < .30f ? hexl(0xfff0cc) * 2.0f : e < .62f ? hexl(0xff6e44) * 1.45f : e < 1.f ? hexl(0xac1a44) * .8f : V3(0); if (h.x > 0) t.emi = h * (.35f + .65f * portee), c = V3(0); } } }
    t.emi = t.emi * mix(.30f, 1.f, sstep(170, 430, len(V2(px, py) - C0))); t.col = c * mix(.70f, .84f, sat(hit->q * 1.5f)); t.ep = hit->q > 0 ? 1.f : 1.1f; return true;
  }
};

// petits éclats de lune projetés depuis la cassure (facettes à deux tons), triés du plus loin au plus proche
static void eclatsLune(Couche &D) {
  Alea a(4242); struct Q { V2 c; float r, z; uint32_t g; }; std::vector<Q> L; V2 I(LUNE.x + RLUNE * .66f, LUNE.y + RLUNE * .70f);
  for (int i = 0; i < 130; i++) { float t = a.e(-1.95f, 1.95f), k = std::pow(a.r(), 1.25f); V2 u = norm(V2(.69f, .72f)); V2 w(u.x * std::cos(t) - u.y * std::sin(t), u.x * std::sin(t) + u.y * std::cos(t)); float R = 90 + 470 * k; V2 c = I + w * R + V2(a.g() * 40, a.g() * 40); V2 h = c - V2(245, 1200); if (len(h) < 175) continue; if (len(c - C0) < 235 ) continue; L.push_back({c, (2.6f + 27.f * std::pow(a.r(), 4.2f)) * (1.15f - .6f * k), a.r(), (uint32_t)(i * 7 + 3)}); }
  std::sort(L.begin(), L.end(), [](const Q &x, const Q &y) { return x.r < y.r; });
  for (const Q &q : L) dessinerRoche(D, q.c, q.r, q.g, C0, .35f, 0);
}

// ───────── étoiles ─────────
static void etoiles(Couche &D, const std::vector<float> &voile) {
  float e = D.W / 1080.f; const V2 v1(245, 1232), v2(788, 446); auto aj = [&](V2 c, float ray, V3 col, float I) { int R = (int)std::ceil(ray * e * 1.6f + 1), X = (int)(c.x * e), Y = (int)(c.y * e); for (int y = Y - R; y <= Y + R; y++) for (int x = X - R; x <= X + R; x++) { if (x < 0 || y < 0 || x >= D.W || y >= D.H) continue; float d = len(V2((x + .5f) / e, (y + .5f) / e) - c); float k = sat((ray - d) * e + .5f) * I; if (k <= 0) continue; float *o = D.at(x, y); k *= 1 - .9f * voile[(size_t)y * D.W + x]; o[0] += col.x * k; o[1] += col.y * k; o[2] += col.z * k; } };
  const float C = 19; for (int j = 0; j < (int)(1920 / C); j++) for (int i = 0; i < (int)(1080 / C) + 1; i++) { V2 p((i + hach(i, j, 1)) * C, (j + hach(i, j, 2)) * C); float dens = .16f + .62f * sstep(.42f, .66f, fbm2(p * .005f + V2(40, 3), 4)); if (hach(i, j, 3) > dens) continue; float t = std::pow(hach(i, j, 4), 6.f), q = hach(i, j, 5); float pr = std::min(len(p - v1), len(p - v2)); if (pr < 150) t *= .2f; V3 col = q < .45f ? hexl(0xdfeaff) : q < .7f ? hexl(0xaed8ff) : q < .86f ? hexl(0xffc9e4) : hexl(0xffe6c0); aj(p, .55f + 1.25f * t, col, .16f + 1.5f * t + .25f * hach(i, j, 6)); }
  // quelques étoiles à quatre branches
  const float F[][4] = {{94, 92, 30, 1.f}, {468, 118, 20, .7f}, {612, 60, 15, .6f}, {1010, 716, 26, .9f}, {876, 884, 18, .7f}, {684, 1118, 22, .8f}, {1030, 1106, 15, .6f}, {60, 1010, 16, .6f}, {446, 1520, 14, .5f}, {960, 1290, 13, .5f}, {330, 210, 15, .6f}, {742, 1330, 12, .5f}};
  for (auto &f : F) { V2 c(f[0], f[1]); float L = f[2], I = f[3]; int R = (int)(L * e * 1.1f + 2), X = (int)(c.x * e), Y = (int)(c.y * e); for (int y = Y - R; y <= Y + R; y++) for (int x = X - R; x <= X + R; x++) { if (x < 0 || y < 0 || x >= D.W || y >= D.H) continue; V2 d = V2((x + .5f) / e, (y + .5f) / e) - c; float ax = std::fabs(d.x), ay = std::fabs(d.y); auto br = [&](float l, float t, float Lm) { float w = 1.5f * std::pow(std::max(0.f, 1 - l / Lm), 1.6f); return sat((w - t) * e + .5f) * (l < Lm ? 1.f : 0.f); }; float k = std::max(br(ax, ay, L * .72f), br(ay, ax, L)); k = std::max(k, sat((2.1f - len(d)) * e + .5f)); float h = .20f * std::exp(-dot(d, d) / (L * L * .05f)); k = (k * 2.2f + h) * I; float *o = D.at(x, y); k *= 1 - .6f * voile[(size_t)y * D.W + x]; o[0] += .92f * k; o[1] += .95f * k; o[2] += 1.05f * k; } }
}

// ───────── planète (limbe en bas à droite) ─────────
static void planete(Couche &D) {
  const V2 c(1185, 2262); const float R = 905; float e = D.W / 1080.f; const V3 Lc = norm(V3(-.50f, .82f, .30f)), Lh = norm(V3(-.55f, .80f, -.10f));
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = (int)(1180 * e); y < D.H; y++) for (int x = 0; x < D.W; x++) {
    V2 p((x + .5f) / e, (y + .5f) / e), d = p - c; float r = len(d), h = r - R; if (h > 260) continue; float *o = D.at(x, y); V3 dst(o[0], o[1], o[2]); V2 u = d * (1 / r); float vers = sat(dot(u, norm(C0 - c)) * 3.2f - 2.1f); // 1 face au choc
    if (h > -1) { float cov = sat(h * e + .5f); V3 halo = hexl(0x5ee6ff) * (.95f * std::exp(-h / 7.f)) + hexl(0x3f7dff) * (.42f * std::exp(-h / 24.f)) + hexl(0x7a4dff) * (.20f * std::exp(-h / 75.f)); dst += halo * ((.25f + .95f * vers) * cov); if (cov >= 1) { o[0] = dst.x; o[1] = dst.y; o[2] = dst.z; continue; } }
    float z = std::sqrt(std::max(0.f, 1 - r * r / (R * R))); V3 N(d.x / R, -d.y / R, z); float cov = sat(-h * e + .5f); float nl = dot(N, Lc), fr = 1 - z;
    V3 q = rotAxe(N, norm(V3(.3f, .2f, .9f)), .5f) * 4.2f; float w = fbm(q * .8f + V3(2, 5, 1), 4); V3 qq = V3(q.x * .7f + w * 2.2f, q.y * 2.1f + w * 1.4f, q.z * .7f); float nu = fbm(qq * 1.3f, 5, .5f), mer = fbm(q * 1.1f + V3(20, 0, 4), 5);
    float t = nl + .10f * (mer - .5f); V3 oc = t > .86f ? hexl(0x17548c) : t > .72f ? hexl(0x0f3565) : t > .54f ? hexl(0x0a2148) : hexl(0x071430); if (mer > .54f) oc = mix(oc, t > .72f ? hexl(0x1f7486) : t > .54f ? hexl(0x0f3d55) : hexl(0x0a2238), .8f);
    float cl = sstep(.52f, .535f, nu), cl2 = sstep(.60f, .615f, nu); V3 cn = t > .84f ? hexl(0x8fd6ea) : t > .68f ? hexl(0x3a78ae) : t > .5f ? hexl(0x1d437a) : hexl(0x122a55); V3 b = mix(oc, cn, .70f * cl); b = mix(b, t > .84f ? hexl(0xd6f6ff) : cn * 1.35f, .60f * cl2);
    b = b * mix(.50f, .95f, sstep(.40f, .95f, nl)); b = mix(b, hexl(0x49d8ff), sat(std::pow(fr, 2.6f) * 1.25f * (.30f + .9f * vers))); b += hexl(0xbdf6ff) * (1.5f * std::exp(h / 2.4f) * (.12f + vers)); (void)Lh;
    if (nl < .74f && cl < .5f && mer > .52f) { V2 g(p.x / 7.f, p.y / 7.f); int gx = (int)std::floor(g.x), gy = (int)std::floor(g.y); float am = fbm2(p * .022f, 3); if (hach(gx, gy, 9) < sstep(.52f, .72f, am) * .8f) { V2 f(gx + .2f + .6f * hach(gx, gy, 10), gy + .2f + .6f * hach(gx, gy, 12)); float dd = len(g - f) * 7; b += hexl(0xffd08a) * (sat(1.5f - dd) * .8f * hach(gx, gy, 13)); } }
    b = b * mix(.72f, 1.f, sat(fr * 1.6f)); dst = dst * (1 - cov) + b * cov; o[0] = dst.x; o[1] = dst.y; o[2] = dst.z;
  }
}

// ───────── ceinture de rochers ───────── ellipse inclinée comme l'onde de choc, centrée sur le choc
static void ceinture(Couche &D) {
  Alea a(909); struct Q { V2 c; float r; float z; uint32_t g; }; std::vector<Q> L; V2 M = norm(V2(.93f, .36f)), P(-M.y, M.x);
  for (int i = 0; i < 190; i++) { float t = a.e(0, 2 * PI), k = 1 + .17f * a.g() + .10f * a.e(-1, 1), z = std::sin(t); V2 c = C0 + M * (std::cos(t) * 830 * k) + P * (z * 300 * k + a.g() * 26); if (z > .2f) c = c + V2(0, 60); float s = (z > 0 ? 1.f + 1.5f * z : .75f + .25f * z); float r = (2.4f + 21.f * std::pow(a.r(), 5.f)) * s; if (len(c - V2(245, 1210)) < 190 || len(c - C0) < 240 || (c.x > 290 && c.x < 660 && c.y > 1000 && c.y < 1500)) continue; if (len(c - LUNE) < RLUNE + 30 && z < .2f) continue; L.push_back({c, r, z, (uint32_t)(i * 13 + 5)}); }
  const float G[][3] = {{958, 1196, 56}, {1046, 1338, 30}, {792, 1262, 21}, {1050, 1036, 24}, {846, 1068, 13}, {34, 1066, 27}, {664, 1392, 15}, {886, 1306, 11}}; for (auto &g : G) L.push_back({V2(g[0], g[1]), g[2], .9f, (uint32_t)(g[0] * 3 + g[1])});
  std::sort(L.begin(), L.end(), [](const Q &x, const Q &y) { return x.r < y.r; }); for (const Q &q : L) dessinerRoche(D, q.c, q.r, q.g, C0, .42f, 1);
}

int main(int ac, char **av) {
  int W = 540; std::string out = "decor.lay", seul; for (int i = 1; i < ac; i++) { std::string a = av[i]; if (a == "-w") W = atoi(av[++i]); else if (a == "-o") out = av[++i]; else if (a == "-seul") seul = av[++i]; else if (a == "-fond") FOND = atoi(av[++i]); else { fprintf(stderr, "option inconnue : %s\n", a.c_str()); return 1; } }
  auto fait = [&](const char *n) { return seul.empty() || seul == n; }; double t0 = omp_get_wtime(); int H = (int)std::lround(W * 16 / 9.f); float e = W / 1080.f; Couche D(W, H, 3); std::vector<float> voile((size_t)W * H, 0);
  if (fait("nebuleuse"))
#pragma omp parallel for schedule(dynamic, 8)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float v; V3 c = nebuleuse(V2((x + .5f) / e, (y + .5f) / e), v); float *o = D.at(x, y); o[0] = c.x; o[1] = c.y; o[2] = c.z; voile[(size_t)y * W + x] = v; }
  if (fait("etoiles")) etoiles(D, voile);
  if (fait("planete")) planete(D);
  // zone calme autour du choc : tout s'assombrit pour laisser l'étoile d'impact dominer (fond d'abord, lune et rochers ensuite, moins fort)
  auto calme = [&](float force, float rayon) {
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float r = len(V2((x + .5f) / e, (y + .5f) / e) - C0) / rayon, k = 1 - force * std::exp(-r * r * r); float *o = D.at(x, y); for (int i = 0; i < 3; i++) o[i] *= k; } };
  calme(.62f, 270);
  if (fait("lune")) { Lune L; eclatsLune(D); peindre(D, LUNE.x - 480, LUNE.y - 460, LUNE.x + 500, LUNE.y + 600, 2, 2.4f, 1.0f, std::cos(42 * PI / 180), [&](float x, float y, Tache &t) { return L.rayon(x, y, t); }); }
  if (fait("roches")) ceinture(D);
  calme(.42f, 185);
  D.sauver(out); fprintf(stderr, "%s  %dx%d  %.1f s\n", out.c_str(), W, H, omp_get_wtime() - t0); return 0;
}
