// Menu « Plus » sur téléphone : les écrans secondaires.

export function rendre(el) {
  const liens = [
    ['ia', 'Atelier IA', 'Préparer une requête pour l’IA, rapporter sa réponse, suivre tes pistes.'],
    ['profils', 'Profils', 'Les membres de la famille, leur type et leur objectif.'],
    ['apparence', 'Apparence', 'Choisir le visuel de ton profil, clair ou sombre.'],
    ['reglages', 'Réglages', 'Synchronisation, sauvegardes, export, données d’exemple.'],
  ];
  el.innerHTML = `<section class="vue"><h1>Plus</h1><div class="carte"><ul class="liste-simple">${liens.map(([h, t, d]) =>
    `<li><a href="#${h}" style="text-decoration:none;color:inherit;display:grid;gap:2px;flex:1"><b>${t}</b><span class="petit discret">${d}</span></a><span aria-hidden="true" class="discret">›</span></li>`).join('')}</ul></div></section>`;
}
