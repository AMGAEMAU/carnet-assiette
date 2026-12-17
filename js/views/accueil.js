// Premier lancement : créer son premier profil, ou découvrir l'appli avec des données d'exemple.

import { foyer, creerFoyer } from '../etat.js';
import { chargerExemples } from '../data/exemple.js';
import { MAINS } from '../data/referentiels.js';
import { formulaireProfil, brancherFormulaire, lireEtEnregistrer } from './profils.js';
import { esc, toast } from '../util.js';

export function rendre(el, app) {
  el.innerHTML = `<section class="accueil">
    <div style="display:grid;gap:10px">
      <span class="label">Bienvenue</span>
      <h1>Le carnet d’alimentation de toute la famille</h1>
      <p class="discret" style="max-width:60ch">Une saisie en une dizaine de secondes après chaque repas, sans balance : les portions s’estiment avec la main. Le tableau de bord montre ce qui va bien et ce qu’il est utile d’ajouter, sans compter chaque calorie.</p>
    </div>
    <div class="repere-mains" aria-label="Repères de portions">
      ${['poing', 'paume', 'pouce', 'poignée'].map(k => `<div><b>${esc(k[0].toUpperCase() + k.slice(1))}</b>${esc(MAINS[k].split(': ')[1])}</div>`).join('')}
    </div>
    <div class="bandeau">
      <div class="contenu"><b>Tu as déjà un compte sur un autre appareil ?</b>
        <span class="petit">Ne crée pas de nouveau profil : connecte-toi pour retrouver tes profils et ton historique. Garde sous la main l’adresse et la clé publique du projet Supabase.</span></div>
      <a class="btn btn-primaire btn-petit" href="#reglages">Me connecter</a>
    </div>
    <div class="choix">
      <form class="carte" id="acc-form">
        <h2>Créer mon profil</h2>
        ${formulaireProfil({})}
        <button class="btn btn-primaire" type="submit">Commencer</button>
      </form>
      <div class="pile">
        <div class="carte">
          <h2>Découvrir avec un exemple</h2>
          <p class="discret petit">Deux profils fictifs (un adulte, un enfant) et un mois de repas. Ces données restent sur cet appareil et se suppriment en un geste depuis les réglages.</p>
          <button class="btn" type="button" id="acc-exemple">Charger l’exemple</button>
        </div>
      </div>
    </div>
  </section>`;
  const form = el.querySelector('#acc-form');
  brancherFormulaire(form);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!foyer()) await creerFoyer();
    const p = await lireEtEnregistrer(form);
    toast(`Bienvenue, ${p.nom} !`);
    app.naviguer('aujourdhui');
  });
  el.querySelector('#acc-exemple').addEventListener('click', async e => {
    e.target.disabled = true; e.target.textContent = 'Chargement…';
    await chargerExemples();
    app.naviguer('aujourdhui');
  });
}
