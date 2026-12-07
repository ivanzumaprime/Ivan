// Preset unique du style de sous-titres Ivanzuma (valeurs pour 1080x1920,
// mises à l'échelle automatiquement). Modifier ici = modifier tous les montages.
window.IVZ_PRESET = {
  font: '77px "IVZ"',
  fontSize: 77,          // calé pour Milker (hauteur d'encre 55 px comme la référence)
  letterSpacing: -1.5,
  lineHeight: 76,
  maxWidth: 0.72,          // fraction de la largeur
  centerX: 0.522,
  centerY: 0.61,
  stroke: 10,              // trait centré, remplissage redessiné par-dessus => ~5 px visibles à l'extérieur
  shadow: { dy: 3, blur: 9, alpha: 0.65 },
  halo: [{ blur: 22, alpha: 0.30 }, { blur: 60, alpha: 0.32 }],
  colors: {
    blanc: '#FFFFFF', vert: '#26FA0B', cyan: '#2CF0F5',
    menthe: '#39EDBB', jaune: '#F9EE00', magenta: '#FD3BF8',
    // palette étendue (labo sous-titres, officielle depuis le 2026-12-08)
    rouge: '#FF3B30', or: '#FFB627', orange: '#FF7A1A', violet: '#A66BFF', bleuciel: '#5AB4FF'
  },
  haloColor: '#000000',   // halo NOIR sur TOUS les mots, blancs et en couleur (demande d'Ivan 2026-12-02)
  haloWhite: '#000000',
  enterMs: 60,             // entrée : compression X + flou horizontal
  exitMs: 100,              // sortie : étirement X / écrasement Y + flou
  line2Ms: 100,            // 2e ligne : descend de ~16 px avec léger fondu
  line2Drop: 16,
  blurPx: 22,
  exitStretchX: 1.18,     // mesuré sur la référence (plus fort que la consigne écrite)
  exitSquashY: 0.72,
  exitBlurPx: 45,
  // animation « labo » (officielle depuis le 2026-12-08) : mots qui rebondissent l'un après l'autre,
  // groupes « punch » qui arrivent en grand (≈ ×1,9) puis se posent avec un rebond et une petite secousse
  wordStagger: 0.045,      // s entre deux mots d'une même ligne
  springFreq: 24, springZeta: 0.38,
  punchFrom: 1.9, punchMs: 110,
  breathe: 0.035           // le groupe grossit de 3,5 % pendant qu'il est affiché
};
