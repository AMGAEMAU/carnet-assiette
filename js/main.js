// Point d'entrée : ouverture de la base locale, routage par l'ancre de l'adresse (#aujourdhui, #ajouter…),
// en-tête (profils, état de synchronisation) et service worker.

import * as store from './store.js';
import { foyer, profils, profilActif, choisirProfil } from './etat.js';
import { demarrer as demarrerSync, onSync, etat as etatSync } from './sync.js';
import { esc, debounce, today, toast } from './util.js';
import { pastille } from './views/commun.js';
import { appliquerApparence } from './visuels.js';

const VUES = {
  accueil: () => import('./views/accueil.js'),
  aujourdhui: () => import('./views/aujourdhui.js'),
  ajouter: () => import('./views/ajouter.js'),
  photo: () => import('./views/photo.js'),
  tendances: () => import('./views/tendances.js'),
  bilans: () => import('./views/bilans.js'),
  ia: () => import('./views/ia.js'),
  profils: () => import('./views/profils.js'),
  reglages: () => import('./views/reglages.js'),
  apparence: () => import('./views/apparence.js'),
  plus: () => import('./views/plus.js'),
};
const SANS_PROFIL = ['accueil', 'reglages', 'profils'];
const TITRES = { accueil: 'Bienvenue', aujourdhui: 'Aujourd’hui', ajouter: 'Ajouter un repas', photo: 'Photo d’un repas', tendances: 'Tendances', bilans: 'Bilans', ia: 'Atelier IA', profils: 'Profils', reglages: 'Réglages', apparence: 'Apparence', plus: 'Plus' };

const conteneur = document.getElementById('vue');
let vueCourante = null;

const app = {
  ctx: { date: today() },
  intention: null,
  naviguer(vue, intention = null) {
    app.intention = intention;
    if (location.hash === '#' + vue) rendre(); else location.hash = vue;
  },
  rerendre: () => rendre({ garderDefilement: true }),
};

function vueDemandee() {
  let v = location.hash.replace('#', '') || 'aujourdhui';
  if (!VUES[v]) v = 'aujourdhui';
  if (!profils().length && !SANS_PROFIL.includes(v)) v = 'accueil';
  if (v === 'accueil' && profils().length) v = 'aujourdhui';
  return v;
}

let jeton = 0;
async function rendre({ garderDefilement = false } = {}) {
  const v = vueDemandee(); const n = ++jeton;
  const y = window.scrollY;
  const mod = await VUES[v]();
  if (n !== jeton) return;
  const changement = v !== vueCourante;
  vueCourante = v;
  document.title = `${TITRES[v]} · Carnet d'Assiette`;
  try {
    mod.rendre(conteneur, app);
    if (window.CARNET_DEMO && v !== 'accueil') conteneur.insertAdjacentHTML('afterbegin', `<div class="bandeau no-print" style="margin-bottom:18px"><div class="contenu"><b>Version de démonstration</b><span class="petit">Ici, les données restent dans ce navigateur. La synchronisation, le scan par la caméra, Open Food Facts et les téléchargements fonctionnent sur ta version hébergée (voir le guide d’installation).</span></div></div>`);
  }
  catch (e) { console.error(e); conteneur.innerHTML = `<div class="carte"><h2>Cet écran n’a pas pu s’afficher</h2><p class="petit discret">${esc(e.message)}</p></div>`; }
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', false));
  document.querySelectorAll(`#nav a[data-vue="${v}"]`).forEach(a => a.setAttribute('aria-current', 'page'));
  if (['ia', 'profils', 'reglages', 'apparence'].includes(v)) document.querySelector('#nav a[data-vue="plus"]')?.setAttribute('aria-current', 'page');
  rendreEntete();
  if (changement && !garderDefilement) { window.scrollTo(0, 0); }
  else if (garderDefilement) window.scrollTo(0, y);
}

function rendreEntete() {
  appliquerApparence(); // le visuel suit le profil affiché
  const ps = profils(); const actif = profilActif();
  const zone = document.getElementById('profils-choix');
  zone.innerHTML = ps.map(p => `<button type="button" class="puce-profil" data-profil="${p.id}" aria-pressed="${p.id === actif?.id}" title="Afficher ${esc(p.nom)}">${pastille(p)}<span>${esc(p.nom.split(' ')[0])}</span></button>`).join('');
  zone.querySelectorAll('[data-profil]').forEach(b => b.addEventListener('click', async () => { await choisirProfil(b.dataset.profil); rendre({ garderDefilement: true }); }));
  majSynchro();
}

function majSynchro() {
  const b = document.getElementById('etat-synchro');
  const libelles = { local: 'Local', connexion: 'À connecter', hors_ligne: 'Hors ligne', synchro: 'Synchro…', a_jour: 'Synchronisé', erreur: 'Erreur' };
  b.dataset.statut = etatSync.statut;
  b.querySelector('.texte').textContent = libelles[etatSync.statut] || '';
  b.title = etatSync.message;
}

async function demarrer() {
  const { persistant } = await store.ouvrir();
  appliquerApparence();
  window.addEventListener('carnet-apparence', () => { if (vueCourante === 'apparence') rendre({ garderDefilement: true }); });
  if (!persistant) toast('Stockage local indisponible : les données seront perdues à la fermeture', { duree: 6000 });
  window.addEventListener('hashchange', () => rendre());
  document.getElementById('etat-synchro').addEventListener('click', () => app.naviguer('reglages'));
  store.onChange(debounce(({ origine } = {}) => {
    rendreEntete();
    // L'écran de saisie garde son état : on ne le redessine pas pendant qu'on y écrit.
    const a = document.activeElement;
    const enSaisie = a && conteneur.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if (vueCourante !== 'ajouter' && !enSaisie && !document.querySelector('dialog[open]')) rendre({ garderDefilement: true });
  }, 120));
  onSync(majSynchro);
  await rendre();
  demarrerSync().catch(e => console.warn(e));
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window) {
    // Nouvelle version installée : on recharge pour utiliser des fichiers tous de la même version.
    const avaitControleur = !!navigator.serviceWorker.controller;
    let rechargee = false;
    const recharger = () => { if (!rechargee) { rechargee = true; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!avaitControleur) return;
      const a = document.activeElement;
      const occupe = vueCourante === 'ajouter' || document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
      if (occupe) toast('Une nouvelle version de l’appli est prête', { action: 'Recharger', onAction: recharger, duree: 15000 });
      else recharger();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => { /* cadre intégré ou navigateur restrictif */ });
  }
  // Demande au navigateur de ne pas effacer la base locale en cas de manque de place.
  navigator.storage?.persist?.().catch(() => {});
}

demarrer();
