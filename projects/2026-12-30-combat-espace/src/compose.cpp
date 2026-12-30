// compose.cpp — assemblage : décor, énergie, personnages, puis post-traitement (halo, étalonnage, vignette, grain).
// Usage : compose -d dossier_couches -o sortie.png -w largeur [-crop x y l h] [-brut] [-sans couche,couche…] [réglages]
// Couches : decor.lay (RGB linéaire), fx_*.lay (RGBA linéaire prémultiplié), heros.lay / rival.lay (8 canaux, voir moteur.hpp).
// Une couche absente est ignorée. Toutes les tailles sont en pixels de référence (image 1080 x 1920).
#include "points.hpp"

static inline float lin1(float c) { return c <= .04045f ? c / 12.92f : std::pow((c + .055f) / 1.055f, 2.4f); }
static inline float srgb1(float c) { return c <= .0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - .055f; }
static inline V3 lin(V3 c) { return V3(lin1(c.x), lin1(c.y), lin1(c.z)); }
static inline float lum(V3 c) { return c.x * .2126f + c.y * .7152f + c.z * .0722f; }

struct Img { // image RGB flottante
  int W = 0, H = 0; std::vector<V3> v; Img() {} Img(int w, int h) : W(w), H(h), v((size_t)w * h) {}
  V3 &at(int x, int y) { return v[(size_t)y * W + x]; } const V3 &at(int x, int y) const { return v[(size_t)y * W + x]; }
  V3 bil(float x, float y) const { x = clampf(x - .5f, 0, W - 1.001f); y = clampf(y - .5f, 0, H - 1.001f); int X = (int)x, Y = (int)y; float fx = x - X, fy = y - Y; int X1 = std::min(W - 1, X + 1), Y1 = std::min(H - 1, Y + 1); return mix(mix(at(X, Y), at(X1, Y), fx), mix(at(X, Y1), at(X1, Y1), fx), fy); }
};
static Img reduire(const Img &a, int f) { // moyenne par blocs f x f
  if (f <= 1) return a; Img b((a.W + f - 1) / f, (a.H + f - 1) / f);
#pragma omp parallel for
  for (int y = 0; y < b.H; y++) for (int x = 0; x < b.W; x++) { V3 s; int n = 0; for (int j = y * f; j < std::min(a.H, (y + 1) * f); j++) for (int i = x * f; i < std::min(a.W, (x + 1) * f); i++) s += a.at(i, j), n++; b.at(x, y) = s / (float)n; }
  return b;
}
static void gauss(Img &a, float sig) {
  int R = std::max(1, (int)std::ceil(sig * 2.8f)); std::vector<float> k(R + 1); float s = 0; for (int i = 0; i <= R; i++) k[i] = std::exp(-.5f * i * i / (sig * sig)), s += i ? 2 * k[i] : k[i]; for (auto &q : k) q /= s; Img b(a.W, a.H);
#pragma omp parallel for
  for (int y = 0; y < a.H; y++) for (int x = 0; x < a.W; x++) { V3 c = a.at(x, y) * k[0]; for (int i = 1; i <= R; i++) c += (a.at(std::max(0, x - i), y) + a.at(std::min(a.W - 1, x + i), y)) * k[i]; b.at(x, y) = c; }
#pragma omp parallel for
  for (int y = 0; y < a.H; y++) for (int x = 0; x < a.W; x++) { V3 c = b.at(x, y) * k[0]; for (int i = 1; i <= R; i++) c += (b.at(x, std::max(0, y - i)) + b.at(x, std::min(a.H - 1, y + i))) * k[i]; a.at(x, y) = c; }
}
// flou gaussien de sigma « sig » (px de référence), calculé à résolution réduite puis relu en bilinéaire
struct Flou { Img im; float f; V3 lire(float x, float y) const { return im.bil(x / f, y / f); } };
static Flou flou(const Img &a, float sig, float ech) { int f = std::max(1, (int)std::floor(sig * ech / 3.2f)); Flou q; q.im = reduire(a, f); q.f = (float)f; gauss(q.im, sig * ech / f); return q; }

int main(int ac, char **av) {
  std::string dir = ".", out = "image.png", sans; int W = 1080; bool brut = false; float cx = 0, cy = 0, cw = 1080, ch = 1920;
  // ── réglages ──
  float bloom = 1.f, seuilBloom = 1.f, expo = 1.f, satur = 1.08f, vignette = .34f, grain = .016f, aberr = 1.5f, enveloppe = .38f, brume = .30f, noir = .055f, contraste = .40f, lampes = 1.f;
  for (int i = 1; i < ac; i++) {
    std::string a = av[i]; auto f = [&]() { return (float)atof(av[++i]); };
    if (a == "-d") dir = av[++i]; else if (a == "-o") out = av[++i]; else if (a == "-w") W = atoi(av[++i]); else if (a == "-brut") brut = true; else if (a == "-sans") sans = av[++i];
    else if (a == "-crop") { cx = f(); cy = f(); cw = f(); ch = f(); } else if (a == "-bloom") bloom = f(); else if (a == "-seuil") seuilBloom = f(); else if (a == "-expo") expo = f(); else if (a == "-satur") satur = f();
    else if (a == "-vignette") vignette = f(); else if (a == "-grain") grain = f(); else if (a == "-aberr") aberr = f(); else if (a == "-enveloppe") enveloppe = f(); else if (a == "-brume") brume = f(); else if (a == "-noir") noir = f(); else if (a == "-contraste") contraste = f(); else if (a == "-lampes") lampes = f(); else { fprintf(stderr, "option inconnue : %s\n", a.c_str()); return 1; }
  }
  double t0 = omp_get_wtime(); int H = (int)std::lround(W * 16 / 9.f); float ech = W / 1080.f; Img im(W, H); const Points P = points();
  auto charge = [&](const char *n, Couche &c) { return sans.find(n) == std::string::npos && c.lire(dir + "/" + n + ".lay"); };
  auto lit = [&](const Couche &c, int x, int y, float *o) { if (c.W == W) std::memcpy(o, c.at(x, y), c.C * 4); else c.lin((x + .5f) * c.W / W, (y + .5f) * c.H / H, o); };
  { Couche c; if (charge("decor", c)) {
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float o[8]; lit(c, x, y, o); im.at(x, y) = V3(o[0], o[1], o[2]); } } }
  auto fx = [&](const char *n) { Couche c; if (!charge(n, c)) return;
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float o[8]; lit(c, x, y, o); im.at(x, y) = im.at(x, y) * (1 - sat(o[3])) + V3(o[0], o[1], o[2]); } };
  // Personnage : aplats peints + émission, brume sur ce qui est loin, lumière du fond qui « mord » sur les bords
  // « lampes » : orbes et choc éclairent les corps ; la teinte multiplie les zones claires et s'ajoute aux zones sombres (les aplats restent nets)
  struct Lampe { V2 c; float r; V3 mult, plus; float f; V3 encre = V3(0); }; // encre : teinte que prennent les traits noirs tout près de la lampe
  auto eclairer = [&](V3 q, V2 p, const std::vector<Lampe> &ls) { for (const Lampe &l : ls) { float r = len(p - l.c) / l.r, k = lampes * l.f * std::exp(-r * r), y = sat(lum(q)); q = q * mix(V3(1), l.mult, k) + l.plus * (k * (.05f + .50f * y) * (1 - y)); if (l.encre.x + l.encre.z > 0) q = mix(q, l.encre, lampes * .85f * std::exp(-(l.r * r) * (l.r * r) / (105.f * 105.f)) * sstep(.09f, .012f, y)); } return q; };
  auto perso = [&](const char *n, float zBrume0, float zBrume1, const std::vector<Lampe> &ls) { Couche c; if (!charge(n, c)) return; Img m(W, H);
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float o[8]; lit(c, x, y, o); m.at(x, y) = V3(1 - sat(o[3])); }
    Flou fond = flou(im, 26, ech), loin = flou(im, 110, ech), trou = flou(m, 5, ech);
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      float o[8]; lit(c, x, y, o); float A = sat(o[3]); if (A <= 0 && o[4] + o[5] + o[6] <= 0) continue; V3 col = lin(V3(sat(o[0]), sat(o[1]), sat(o[2]))); V3 F = fond.lire(x + .5f, y + .5f);
      if (o[7] < 1e8f) { float b = brume * sstep(zBrume0, zBrume1, o[7]); V3 Fb = loin.lire(x + .5f, y + .5f); Fb = Fb * (.16f / std::max(.16f, lum(Fb))); col = mix(col, Fb, b); }
      col = eclairer(col, V2((x + .5f) / ech, (y + .5f) / ech), ls);
      V3 Fe = F * (.9f / std::max(.9f, lum(F))) * sstep(.05f, .5f, lum(F)); float w = trou.lire(x + .5f, y + .5f).x; col += Fe * (enveloppe * w * w * 1.6f) * (V3(.35f) + col);
      im.at(x, y) = im.at(x, y) * (1 - A) + col * A + V3(o[4], o[5], o[6]);
    } };
  const V3 cyan = lin(hex(0x2fd4ff)), rouge = lin(hex(0xff3560)), mCyan(.42f, .92f, 1.06f), mRouge(1.06f, .46f, .58f), mBlancC(.86f, 1.02f, 1.06f), mBlancR(1.06f, .90f, .93f);
  fx("fx_arriere"); perso("rival", 3.15f, 4.7f, {{P.orbeR, 215, mRouge, rouge, .62f}, {P.choc, 300, mBlancR, V3(1.f, .62f, .66f), .55f, lin(hex(0x8e1745))}});
  fx("fx_milieu"); perso("heros", 2.9f, 4.2f, {{P.orbeH, 250, mCyan, cyan, .62f}, {P.choc, 300, mBlancC, V3(.62f, .92f, 1.f), .55f, lin(hex(0x1c5fb4))}}); fx("fx_avant");
  Img fin(W, H);
  if (brut) fin = im; else {
    // halo : ce qui dépasse le seuil se diffuse à plusieurs échelles
    Img br(W, H);
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { V3 c = im.at(x, y); float m = std::max(c.x, std::max(c.y, c.z)), k = std::max(0.f, m - seuilBloom); k = k * k / (k + .35f); float cap = std::min(k, 6.f); br.at(x, y) = m > 1e-5f ? c * (cap / m) : V3(0); }
    const float sg[5] = {3.f, 8.f, 20.f, 52.f, 130.f}, pd[5] = {.15f, .13f, .10f, .055f, .025f}; std::vector<Flou> fl; for (int i = 0; i < 5; i++) fl.push_back(flou(br, sg[i], ech));
#pragma omp parallel for
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      float rx = (x + .5f) / W * 2 - 1, ry = ((y + .5f) / H * 2 - 1) * (16 / 9.f), r2 = (rx * rx + ry * ry) / (1 + 256 / 81.f); V3 c; float k = aberr * ech * r2;
      if (k > .02f) { float l = std::sqrt(rx * rx + ry * ry) + 1e-6f, dx = rx / l * k, dy = ry / l * k; c = V3(im.bil(x + .5f + dx, y + .5f + dy).x, im.at(x, y).y, im.bil(x + .5f - dx, y + .5f - dy).z); } else c = im.at(x, y);
      for (int i = 0; i < 5; i++) c += fl[i].lire(x + .5f, y + .5f) * (pd[i] * bloom); fin.at(x, y) = c;
    }
  }
  std::vector<uint8_t> px((size_t)W * H * 3);
#pragma omp parallel for
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    V3 c = fin.at(x, y) * expo; if (!brut) {
      float rx = (x + .5f) / W * 2 - 1, ry = (y + .5f) / H * 2 - 1; float v = 1 - vignette * sstep(.55f, 1.55f, std::sqrt(rx * rx * .9f + ry * ry)); c = c * v;
      // débordement : une lumière très forte tire vers le blanc, comme sur un film
      float m = std::max(c.x, std::max(c.y, c.z)); if (m > 1) { float t = 1 - std::exp(-(m - 1) * .42f); c = mix(c, V3(m), t * .85f); }
      auto ep = [](float q) { return q < .72f ? q : .72f + .28f * (1 - std::exp(-(q - .72f) / .28f)); }; c = V3(ep(c.x), ep(c.y), ep(c.z));
      float l = lum(c); c = V3(l) + (c - V3(l)) * satur; c = vmax(c, V3(0));
    }
    V3 s(srgb1(sat(c.x)), srgb1(sat(c.y)), srgb1(sat(c.z)));
    if (!brut) { // courbe douce + ombres légèrement violettes, puis grain (taille fixe en px de référence)
      auto cb = [&](float q) { q = std::max(0.f, q - noir * (1 - q)) ; return mix(q, q * q * (3 - 2 * q), contraste); }; s = V3(cb(s.x), cb(s.y), cb(s.z)); float l = lum(s); s += V3(.012f, .004f, .026f) * (1 - sstep(0, .30f, l));
      float gx = (x + .5f) / ech, gy = (y + .5f) / ech; float g = bruit(V3(gx * .9f, gy * .9f, 1.7f)) + bruit(V3(gx * .47f + 31, gy * .47f, 5.1f)) - 1.f; s += V3(g * grain * (1.15f - .7f * l)); float dz = (hach(x, y, 7) - .5f) / 255.f; s += V3(dz);
    }
    uint8_t *o = &px[((size_t)y * W + x) * 3]; o[0] = (uint8_t)std::lround(255 * sat(s.x)); o[1] = (uint8_t)std::lround(255 * sat(s.y)); o[2] = (uint8_t)std::lround(255 * sat(s.z));
  }
  if (cw < 1080 || ch < 1920) { int X = (int)std::lround(cx * ech), Y = (int)std::lround(cy * ech), w = std::min(W - X, (int)std::lround(cw * ech)), h = std::min(H - Y, (int)std::lround(ch * ech)); std::vector<uint8_t> q((size_t)w * h * 3); for (int y = 0; y < h; y++) std::memcpy(&q[(size_t)y * w * 3], &px[((size_t)(y + Y) * W + X) * 3], w * 3); ecrirePNG(out, w, h, q, 3); }
  else ecrirePNG(out, W, H, px, 3);
  fprintf(stderr, "%s  %dx%d  %.1f s\n", out.c_str(), W, H, omp_get_wtime() - t0); return 0;
}
