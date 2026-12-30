// scene.hpp — ce que tout le monde partage : caméra, point d'impact, poses (squelettes), lumières, palette.
// Toute modification ici déplace les deux personnages, le décor et les effets (voir aussi points.hpp).
#pragma once
#include "moteur.hpp"

// ── caméra ──
inline Camera cameraScene() { Camera c; c.pos = V3(0.00f, -0.34f, 2.75f); c.cible = V3(0.00f, 0.02f, 0); c.haut = norm(V3(0.05f, 1, 0)); c.fov = 56; c.prep(); return c; }

// ── impact ── (les deux poings se percutent ici)
const V3 CHOC(0, 0, 0);

// ── squelettes ── G = gauche DU personnage, D = droite DU personnage
struct Membre { V3 a, b, c, d; Repere r; }; // bras : épaule, coude, poignet, centre du poing + repère de la main (z = axe des doigts/avant, y = dos de la main) ; jambe : hanche, genou, cheville, pointe du pied
struct Squelette { V3 bassin, taille, cou, tete; Repere rBassin, rTorse, rTete; Membre bG, bD, jG, jD; };

inline V3 coude(V3 a, V3 c, float l1, float l2, V3 pole) { // IK à deux os : position de l'articulation du milieu
  V3 d = c - a; float D = clampf(len(d), std::fabs(l1 - l2) + 1e-3f, l1 + l2 - 1e-3f); V3 u = norm(d); float x = (D * D + l1 * l1 - l2 * l2) / (2 * D), h = std::sqrt(std::max(0.f, l1 * l1 - x * x)); V3 q = norm(pole - u * dot(pole, u)); return a + u * x + q * h;
}
const float L_BRAS = .30f, L_AVBRAS = .27f, L_MAIN = .085f, L_CUISSE = .45f, L_TIBIA = .44f, L_PIED = .17f, L_BUSTE = .50f;

inline Membre bras(V3 ep, V3 main, V3 pole, V3 dosMain) { Membre m; m.a = ep; V3 dir = norm(main - ep); (void)dir; float tot = L_AVBRAS + L_MAIN; m.b = coude(ep, main, L_BRAS, tot, pole); V3 u = norm(main - m.b); m.d = m.b + u * tot; m.c = m.b + u * L_AVBRAS; m.r = repere(m.d, u, dosMain); return m; }
inline Membre jambe(V3 ha, V3 cheville, V3 pole, V3 pointe) { Membre m; m.a = ha; m.b = coude(ha, cheville, L_CUISSE, L_TIBIA, pole); m.c = m.b + norm(cheville - m.b) * L_TIBIA; m.d = m.c + norm(pointe) * L_PIED; m.r = repere(m.c, pointe, m.b - m.c); return m; }

inline Squelette poseHeros() {
  Squelette s; s.rTorse = repere(V3(), V3(.40f, .02f, .91f), V3(.26f, .95f, -.14f)); const Repere &T = s.rTorse;
  V3 poing = CHOC + V3(-.010f, -.066f, .01f); V3 epG = poing - norm(V3(.40f, .90f, -.16f)) * .60f; s.cou = epG - T.x * .185f - T.y * .03f - T.z * .06f; s.rTorse.o = s.cou;
  s.bG = bras(epG, poing, V3(.55f, -.6f, .3f), V3(-.5f, .4f, .75f));
  V3 epD = s.cou - T.x * .205f - T.y * .055f - T.z * .03f; s.bD = bras(epD, V3(-.46f, -.84f, .66f), V3(-.55f, -.75f, -.1f), V3(-.35f, .9f, .25f));
  s.rBassin = repere(V3(), V3(.10f, -.10f, .99f), V3(-.10f, .98f, .10f)); s.bassin = s.cou + V3(-.02f, -.48f, -.12f); s.rBassin.o = s.bassin; s.taille = mix(s.bassin, s.cou, .38f) + V3(-.02f, 0, .02f);
  V3 haG = s.bassin + s.rBassin.x * .095f - s.rBassin.y * .03f, haD = s.bassin - s.rBassin.x * .095f - s.rBassin.y * .03f;
  s.jD = jambe(haD, V3(-.16f, -1.30f, -.02f), V3(.55f, .45f, .80f), V3(.10f, -.95f, -.25f));
  s.jG = jambe(haG, V3(.34f, -1.66f, -.62f), V3(.75f, .45f, .35f), V3(.55f, -.75f, -.45f));
  s.rTete = repere(V3(), V3(.60f, .36f, .72f), V3(-.22f, .93f, -.28f)); s.tete = s.cou + V3(.030f, .215f, .050f); s.rTete.o = s.tete; return s;
}

inline Squelette poseRival() {
  Squelette s; s.rTorse = repere(V3(), V3(-.42f, -.52f, .74f), V3(-.22f, .74f, .63f)); const Repere &T = s.rTorse;
  V3 poing = CHOC + V3(.010f, .066f, .01f); V3 epD = poing + norm(V3(.36f, .92f, -.16f)) * .60f; s.cou = epD + T.x * .20f - T.y * .03f - T.z * .06f; s.rTorse.o = s.cou;
  s.bD = bras(epD, poing, V3(-.6f, .3f, -.4f), V3(-.3f, .3f, .9f));
  V3 epG = s.cou + T.x * .215f - T.y * .02f - T.z * .05f; s.bG = bras(epG, V3(.66f, 1.06f, .58f), V3(.95f, -.25f, -.1f), V3(.35f, .2f, -.9f));
  s.rBassin = repere(V3(), V3(-.25f, -.70f, .60f), V3(-.30f, .55f, .75f)); s.bassin = s.cou + V3(.06f, .30f, -.42f); s.rBassin.o = s.bassin; s.taille = mix(s.bassin, s.cou, .38f) + V3(0, -.02f, 0);
  V3 haG = s.bassin + s.rBassin.x * .095f - s.rBassin.y * .03f, haD = s.bassin - s.rBassin.x * .095f - s.rBassin.y * .03f;
  s.jG = jambe(haG, V3(.66f, 1.62f, -.95f), V3(.8f, .1f, .6f), V3(.1f, .8f, -.6f));
  s.jD = jambe(haD, V3(-.34f, 1.40f, -.95f), V3(-.6f, -.2f, .75f), V3(-.7f, .45f, -.5f));
  s.rTete = repere(V3(), V3(-.52f, -.40f, .76f), V3(-.10f, .90f, .42f)); s.tete = s.cou + V3(-.03f, .19f, .13f); s.rTete.o = s.tete; return s;
}

// ── palette ── (sRGB)
// Héros : énergie CYAN électrique ; Rival : énergie CRAMOISIE / magenta. Chacun est éclairé de face par le choc (blanc) et cerné par sa propre aura.
const V3 CYAN = hex(0x35e6ff), CYAN_CLAIR = hex(0xc9fbff), CYAN_PROFOND = hex(0x0a5cff);
const V3 ROUGE = hex(0xff2d55), ROUGE_CLAIR = hex(0xffd0c4), ROUGE_PROFOND = hex(0xb3006e);

// ── lumières ──
inline Eclairage lumiereHeros() { Eclairage e; e.cle = V3(.30f, .28f, .85f); e.teinteCle = V3(1.f, .985f, .97f); e.teinteOmbre = V3(.92f, .95f, 1.06f); e.dirRemplissage = V3(-.35f, .55f, .75f); e.dirAura = V3(-.62f, -.52f, -.58f); e.aura = CYAN; e.centreEclat = CHOC; e.teinteEclat = CYAN_CLAIR; return e; }
inline Eclairage lumiereRival() { Eclairage e; e.cle = V3(-.25f, -.20f, .85f); e.teinteCle = V3(1.f, .97f, .98f); e.teinteOmbre = V3(1.05f, .92f, 1.02f); e.dirRemplissage = V3(-.35f, .55f, .75f); e.dirAura = V3(.55f, .62f, -.56f); e.aura = ROUGE; e.centreEclat = CHOC; e.teinteEclat = ROUGE_CLAIR; return e; }
