// Profils de la famille : un profil par personne, avec son type et son objectif.

import * as store from '../store.js';
import { profils, enregistrerProfil, choisirProfil, profilActif, dernierePesee } from '../etat.js';
import { TYPES_PROFIL, TYPE_PROFIL, OBJECTIFS, NIVEAUX_ACTIVITE, COULEURS_PROFIL } from '../data/referentiels.js';
import { esc, toast, age, uuid, today } from '../util.js';
import { pastille, confirmer } from './commun.js';
import { serveur } from '../server/adapter.js';

export function formulaireProfil(p = {}) {
  const type = p.type || 'adulte_poids';
  const objectifs = type === 'adulte_poids' ? ['perdre', 'maintenir', 'prendre'] : ['equilibre'];
  return `
  <div class="champs">
    <label class="champ"><span>Prénom ou pseudonyme</span><input type="text" name="nom" id="pf-nom" value="${esc(p.nom || '')}" required maxlength="40" autocomplete="off"></label>
    <label class="champ"><span>Type de profil</span><select name="type" id="pf-type">${TYPES_PROFIL.map(t => `<option value="${t.id}" ${t.id === type ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select></label>
    <label class="champ"><span>Objectif</span><select name="objectif" id="pf-objectif">${objectifs.map(o => `<option value="${o}" ${o === p.objectif ? 'selected' : ''}>${esc(OBJECTIFS[o])}</option>`).join('')}</select></label>
    <label class="champ"><span>Année de naissance</span><input type="number" name="annee_naissance" id="pf-annee" min="1920" max="${new Date().getFullYear()}" value="${esc(p.annee_naissance || '')}" inputmode="numeric"></label>
  </div>
  <div class="champs" data-adulte ${type === 'enfant' ? 'hidden' : ''}>
    <label class="champ"><span>Sexe (pour estimer la dépense)</span><select name="sexe" id="pf-sexe">
      <option value="" ${!p.sexe ? 'selected' : ''}>Non précisé</option><option value="f" ${p.sexe === 'f' ? 'selected' : ''}>Femme</option><option value="h" ${p.sexe === 'h' ? 'selected' : ''}>Homme</option></select></label>
    <label class="champ"><span>Taille (cm)</span><input type="number" name="taille_cm" id="pf-taille" min="80" max="230" value="${esc(p.taille_cm || '')}" inputmode="numeric"></label>
    <label class="champ" data-poids ${type !== 'adulte_poids' || p.id ? 'hidden' : ''}><span>Poids actuel (kg)</span><input type="number" name="poids" id="pf-poids" min="20" max="350" step="0.1" inputmode="decimal"></label>
    <label class="champ"><span>Activité habituelle</span><select name="activite_habituelle" id="pf-activite">${NIVEAUX_ACTIVITE.map(n => `<option value="${n.id}" ${n.id === (p.activite_habituelle || 'moderee') ? 'selected' : ''}>${esc(n.nom)}</option>`).join('')}</select></label>
    <label class="case" style="grid-column:1/-1"><input type="checkbox" name="jauge_energie" id="pf-jauge" ${(p.jauge_energie ?? type === 'adulte_poids') ? 'checked' : ''}> Afficher la jauge d’énergie du jour (calories consommées face au repère de maintien)</label>
  </div>
  <label class="champ"><span>Contraintes et préférences (séparées par des virgules)</span><input type="text" name="contraintes" id="pf-contraintes" value="${esc((p.contraintes || []).join(', '))}" placeholder="végétarien, allergie aux arachides, pas de poisson…"></label>
  <div class="champ"><span>Couleur</span><div class="puces" role="radiogroup" aria-label="Couleur du profil">${COULEURS_PROFIL.map(c => `<label class="case" style="gap:4px"><input type="radio" name="couleur" value="${c}" ${c === (p.couleur || COULEURS_PROFIL[profils().length % COULEURS_PROFIL.length]) ? 'checked' : ''}><span style="width:20px;height:20px;border-radius:50%;background:${c};display:block"></span></label>`).join('')}</div></div>
  ${serveur.actif && type !== 'enfant' ? `<label class="case"><input type="checkbox" name="partage" id="pf-partage" ${p.partage ? 'checked' : ''}> Visible par les autres adultes du foyer</label>` : ''}
  `;
}

/** Rend le formulaire réactif au changement de type. */
export function brancherFormulaire(form) {
  const type = form.querySelector('[name=type]');
  type.addEventListener('change', () => {
    const t = type.value;
    form.querySelector('[data-adulte]').hidden = t === 'enfant';
    const poids = form.querySelector('[data-poids]'); if (poids && !form.dataset.id) poids.hidden = t !== 'adulte_poids';
    const obj = form.querySelector('[name=objectif]');
    const opts = t === 'adulte_poids' ? ['perdre', 'maintenir', 'prendre'] : ['equilibre'];
    obj.innerHTML = opts.map(o => `<option value="${o}">${esc(OBJECTIFS[o])}</option>`).join('');
  });
}

export async function lireEtEnregistrer(form, existant = null) {
  const v = Object.fromEntries(new FormData(form));
  const rec = {
    ...(existant || {}),
    nom: v.nom.trim(), type: v.type, objectif: v.objectif,
    annee_naissance: Number(v.annee_naissance) || null,
    sexe: v.type === 'enfant' ? null : (v.sexe || null),
    taille_cm: v.type === 'enfant' ? null : (Number(v.taille_cm) || null),
    activite_habituelle: v.activite_habituelle || 'moderee',
    contraintes: (v.contraintes || '').split(',').map(s => s.trim()).filter(Boolean),
    couleur: v.couleur || existant?.couleur,
    partage: v.type === 'enfant' ? true : !!v.partage,
    jauge_energie: v.type === 'enfant' ? false : !!v.jauge_energie,
  };
  const p = existant ? await store.put('profils', rec) : await enregistrerProfil(rec);
  const poids = Number(String(v.poids || '').replace(',', '.'));
  if (!existant && poids) await store.put('pesees', { foyer_id: p.foyer_id, profil_id: p.id, date: today(), poids_kg: poids });
  return p;
}

export function rendre(el, app) {
  const ps = profils(); const actif = profilActif();
  const edition = app.intention?.profil;
  el.innerHTML = `<section class="vue">
    <div class="vue-titre"><h1>Profils</h1><button class="btn btn-primaire" id="pf-nouveau" type="button">Ajouter un profil</button></div>
    <p class="discret" style="max-width:65ch">Chaque membre de la famille a son profil. Le type de profil choisit les indicateurs affichés : un profil enfant ne montre ni poids, ni calories, ni balance, seulement l’équilibre, la variété, la régularité et la qualité.</p>
    <div class="carte"><ul class="liste-simple">${ps.map(p => `<li>
      <div class="rangee" style="flex-wrap:nowrap;min-width:0">${pastille(p, 34)}<div style="min-width:0"><b>${esc(p.nom)}</b>
        <div class="petit discret">${esc(TYPE_PROFIL[p.type]?.nom)} · ${esc(OBJECTIFS[p.objectif] || '')}${p.annee_naissance ? ' · ' + age(p.annee_naissance) + ' ans' : ''}${p.exemple ? ' · <span class="etiquette orange">exemple</span>' : ''}</div></div></div>
      <div class="rangee">${p.id === actif?.id ? '<span class="etiquette verte">Affiché</span>' : `<button class="btn btn-petit" data-afficher="${p.id}" type="button">Afficher</button>`}
        <button class="btn btn-petit" data-modifier="${p.id}" type="button">Modifier</button></div></li>`).join('')}</ul></div>
    <form class="carte" id="pf-form" ${edition !== undefined ? '' : 'hidden'} data-id="${esc(edition?.id || '')}">
      <h2>${edition?.id ? 'Modifier ' + esc(edition.nom) : 'Nouveau profil'}</h2>
      ${formulaireProfil(edition || {})}
      <div class="rangee" style="justify-content:space-between">
        <div>${edition?.id ? '<button class="btn btn-discret btn-danger" type="button" id="pf-suppr">Supprimer ce profil</button>' : ''}</div>
        <div class="rangee"><button class="btn" type="button" id="pf-annuler">Annuler</button><button class="btn btn-primaire" type="submit">Enregistrer</button></div>
      </div>
    </form>
  </section>`;
  const form = el.querySelector('#pf-form');
  brancherFormulaire(form);
  el.querySelector('#pf-nouveau').addEventListener('click', () => { app.intention = { profil: null }; app.rerendre(); setTimeout(() => el.querySelector('#pf-nom')?.focus(), 30); });
  el.querySelectorAll('[data-modifier]').forEach(b => b.addEventListener('click', () => { app.intention = { profil: store.get('profils', b.dataset.modifier) }; app.rerendre(); el.querySelector('#pf-form')?.scrollIntoView({ behavior: 'smooth' }); }));
  el.querySelectorAll('[data-afficher]').forEach(b => b.addEventListener('click', async () => { await choisirProfil(b.dataset.afficher); app.rerendre(); }));
  el.querySelector('#pf-annuler').addEventListener('click', () => { app.intention = null; app.rerendre(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const p = await lireEtEnregistrer(form, edition?.id ? edition : null);
    app.intention = null; toast(`Profil « ${p.nom} » enregistré`); app.rerendre();
  });
  el.querySelector('#pf-suppr')?.addEventListener('click', async () => {
    const ok = await confirmer({ titre: 'Supprimer ce profil ?', texte: `Le profil « ${edition.nom} » et toutes ses saisies seront supprimés sur tous les appareils. Pense à faire un export avant si tu veux garder une trace.`, bouton: 'Supprimer' });
    if (!ok) return;
    for (const t of ['saisies', 'activites', 'pesees', 'repas_types', 'pistes']) for (const r of store.all(t).filter(r => r.profil_id === edition.id)) await store.remove(t, r.id);
    await store.remove('profils', edition.id);
    if (actif?.id === edition.id) await store.setMeta('profil_actif', null);
    app.intention = null; toast('Profil supprimé'); app.rerendre();
  });
}
