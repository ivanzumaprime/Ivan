// points.hpp — repères communs à l'énergie et à l'assemblage, projetés par la caméra de la scène :
// point de choc, bras qui frappent, orbes tenus en main (mêmes poses que heros.cpp et rival.cpp).
#pragma once
#include "scene.hpp"

struct Points { V2 choc, coudeH, poingH, coudeR, poingR, orbeH, orbeR; float zOrbeH, zOrbeR; };
inline Points points() {
  Camera cam = cameraScene(); Points P; auto ecran = [&](V3 p, float *z = nullptr) { V3 q = cam.proj(p); if (z) *z = len(p - cam.pos); return V2(q.x, q.y); }; // z : longueur du rayon, comme dans les couches
  P.choc = ecran(CHOC);
  // héros : bras gauche qui frappe, poing droit chargé à la hanche
  Membre hG = bras(V3(-.270f, -.590f, .088f), CHOC + V3(-.010f, -.066f, .01f), V3(.75f, -.45f, .25f), V3(.62f, .10f, -.62f)), hD = bras(V3(-.658f, -.656f, .225f), V3(-.455f, -.925f, .72f), V3(-.42f, -.76f, -.25f), V3(-.30f, .92f, .25f));
  P.coudeH = ecran(hG.b); P.poingH = ecran(hG.d); P.orbeH = ecran(hD.d, &P.zOrbeH);
  // rival : bras droit qui frappe, main gauche ouverte en serre (l'orbe flotte devant la paume)
  Squelette r = poseRival(); P.coudeR = ecran(r.bD.b); P.poingR = ecran(r.bD.d); V3 d = cam.rayon(1006, 220); Membre g = bras(r.bG.a, cam.pos + d * (2.56f / dot(d, cam.Z)), V3(.70f, -.30f, -.50f), V3(.35f, .2f, -.9f));
  Repere R = repere(g.c + norm(g.c - g.b) * .058f, norm(V3(-.10f, .97f, .20f)), -norm(norm(cam.pos - g.d) + V3(-.24f, -.16f, 0))); P.orbeR = ecran(R.mon(V3(0, -.105f, .006f)), &P.zOrbeR); // = « paume » dans rival.cpp
  return P;
}
