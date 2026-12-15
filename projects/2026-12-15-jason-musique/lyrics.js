// Paroles « Jason » — style karaoké musique (2026-12-15).
// Une page = une phrase chantée (1 ou 2 lignes) : toute la phrase s'affiche, chaque mot se remplit de couleur
// pendant qu'il est chanté. Temps en secondes sur la musique (transcription Parakeet, calée sur la grille du kick).
// w = [mot, début, fin, couleur?, échelle?] · couleurs : 'jaune' (défaut des mots chantés), 'cyan', 'rose'
// big = échelle de la ligne entière.
window.LYRICS = [
  {end: 5.56, rows: [{big: 1.45, w: [['JASON', 4.72, 5.28, 'cyan']]}]},
  {end: 7.00, rows: [{w: [['DANS', 5.60, 5.72], ['SON', 5.84, 5.96]]},
                     {w: [['GROS', 6.08, 6.32], ['CRÂNE', 6.48, 6.88]]}]},
  {end: 7.96, rows: [{big: 1.2, w: [['ÇA', 7.04, 7.16], ['RÉSONNE', 7.28, 7.92, 'rose']]}]},
  {end: 10.36, rows: [{w: [['DÈS', 8.00, 8.24], ["QU'IL", 8.32, 8.48], ['SORT', 8.64, 8.88]]},
                      {w: [['UNE', 9.20, 9.32], ['VIDÉO', 9.44, 10.08, 'cyan']]}]},
  {end: 12.86, rows: [{w: [['POUR', 10.40, 10.64], ['LA', 10.72, 10.84], ['REGARDER', 10.96, 11.44]]},
                      {big: 1.15, w: [["Y'A", 11.60, 12.00], ['PERSONNE', 12.08, 12.70, 'rose']]}]},
  {end: 15.24, rows: [{big: 1.3, w: [['HO', 14.00, 14.12], ['JASON', 14.40, 14.96, 'cyan']]}]},
  {end: 17.46, rows: [{w: [['IL', 15.28, 15.40], ['A', 15.52, 15.64], ['PEUR', 15.68, 15.92]]},
                      {w: [['DES', 16.00, 16.12], ["P'TITES", 16.32, 16.62], ['BESTIOLES', 16.64, 17.36, 'rose']]}]},
  {end: 20.30, rows: [{w: [['MÊME', 17.52, 17.68], ['SA', 17.84, 17.96], ['SŒUR', 18.16, 18.40, 'cyan']]},
                      {w: [['DIT', 18.45, 18.62], ["QU'IL", 18.72, 18.96], ['DÉCONNE', 19.20, 19.92, 'rose']]}]},
  {end: 22.60, rows: [{w: [['SA', 20.48, 20.60], ['TÊTE', 20.72, 21.12], ['DE', 21.20, 21.32]]},
                      {big: 1.55, w: [['BACON', 21.52, 22.08, 'rose']]}]}
];
// kicks mesurés sur la musique (≈ 101 BPM) : le bloc de paroles « tape » dessus
window.KICKS = [0.14, 0.74, 1.34, 1.93, 4.89, 5.49, 6.10, 6.68, 7.28, 7.87, 8.46, 9.06, 9.65, 10.24, 10.85, 11.43,
  12.03, 12.62, 13.22, 13.81, 14.40, 15.00, 15.59, 16.18, 16.78, 17.37, 17.97, 18.56, 19.15, 19.75, 20.36, 20.94,
  21.53, 22.13, 22.72, 23.32, 23.97, 24.50, 25.13];
