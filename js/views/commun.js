// Éléments d'interface partagés entre les écrans.

import { esc, html, raw, initiales, uuid, today, heureStr, toast } from '../util.js';
import * as store from '../store.js';
import { ACTIVITES, INTENSITES } from '../data/referentiels.js';
import { foyer } from '../etat.js';

export function badgeNs(ns) { return ns ? `<span class="ns ns-${esc(ns)}" title="Nutri-Score ${esc(ns.toUpperCase())}">${esc(ns.toUpperCase())}</span>` : ''; }
export function badgeNova(n) { return n ? `<span class="nova" title="Groupe NOVA ${n} (niveau de transformation)">N${n}</span>` : ''; }

export function delta(v, { unite = '' } = {}) {
  if (v == null) return '';
  const r = Math.round(v);
  if (Math.abs(r) < 2) return `<span class="delta stable" title="Stable par rapport à la période précédente">stable</span>`;
  return `<span class="delta ${r > 0 ? 'hausse' : 'baisse'}" title="Par rapport à la période précédente">${r > 0 ? '▲ +' : '▼ '}${r}${unite}</span>`;
}

export function pastille(p, taille = 26) {
  return `<span class="pastille" style="background:${esc(p.couleur || '#2F7D5B')};width:${taille}px;height:${taille}px">${esc(initiales(p.nom))}</span>`;
}

/**
 * Ouvre une boîte de dialogue. contenu = HTML du formulaire (sans balise form).
 * onValider(form) peut renvoyer false pour garder la boîte ouverte.
 */
export function dialogue({ titre, contenu, valider = 'Enregistrer', annuler = 'Annuler', onValider, onOuvrir, danger = false }) {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h2>${esc(titre)}</h2>${contenu}<div class="actions">
    <button type="button" class="btn" data-annuler>${esc(annuler)}</button>
    ${valider ? `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primaire'}">${esc(valider)}</button>` : ''}</div></form>`;
  document.body.appendChild(d);
  const form = d.querySelector('form');
  d.querySelector('[data-annuler]').addEventListener('click', () => d.close());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const r = await onValider?.(form, d);
    if (r !== false) d.close();
  });
  d.addEventListener('close', () => d.remove());
  d.showModal();
  onOuvrir?.(form, d);
  return d;
}

export function confirmer({ titre, texte, bouton = 'Confirmer', danger = true }) {
  return new Promise(ok => {
    let res = false;
    const d = dialogue({ titre, contenu: `<p>${esc(texte)}</p>`, valider: bouton, danger, onValider: () => { res = true; } });
    d.addEventListener('close', () => ok(res));
  });
}

/** Saisie d'une activité ou d'un nombre de pas. */
export function dialogueActivite(profil, date = today(), existante = null) {
  const a = existante || {};
  dialogue({
    titre: existante ? 'Modifier l’activité' : 'Ajouter une activité',
    contenu: `
      <div class="champs">
        <label class="champ"><span>Date</span><input type="date" name="date" id="act-date" value="${esc(a.date || date)}" required></label>
        <label class="champ"><span>Activité</span><select name="type" id="act-type">${ACTIVITES.map(x => `<option value="${x.id}" ${x.id === (a.type || 'marche') ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></label>
        <label class="champ"><span>Durée (minutes)</span><input type="number" name="duree_min" id="act-duree" min="0" max="900" step="5" value="${esc(a.duree_min ?? '')}" inputmode="numeric"></label>
        <label class="champ"><span>Intensité ressentie</span><select name="intensite" id="act-intensite">${INTENSITES.map(x => `<option value="${x.id}" ${x.id === (a.intensite || 'moderee') ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></label>
        <label class="champ"><span>Nombre de pas (si connu)</span><input type="number" name="pas" id="act-pas" min="0" max="100000" step="100" value="${esc(a.pas ?? '')}" inputmode="numeric"></label>
      </div>
      <p class="petit discret">Renseigne une durée, un nombre de pas, ou les deux. Sans aucune activité saisie, la journée est estimée à partir de ton niveau d’activité habituel.</p>`,
    onValider: async f => {
      const v = Object.fromEntries(new FormData(f));
      const duree = Number(v.duree_min) || null, pas = Number(v.pas) || null;
      if (!duree && !pas) { toast('Indique une durée ou un nombre de pas'); return false; }
      await store.put('activites', { ...a, id: a.id || uuid(), foyer_id: foyer().id, profil_id: profil.id, date: v.date, type: v.type, duree_min: duree, intensite: v.intensite, pas });
      toast('Activité enregistrée');
    },
  });
}

export function dialoguePesee(profil, date = today()) {
  dialogue({
    titre: 'Noter mon poids',
    contenu: `<div class="champs">
      <label class="champ"><span>Date</span><input type="date" name="date" id="pes-date" value="${esc(date)}" required></label>
      <label class="champ"><span>Poids (kg)</span><input type="number" name="poids" id="pes-poids" min="20" max="350" step="0.1" required inputmode="decimal" autofocus></label></div>
      <p class="petit discret">Le poids varie naturellement d’un jour à l’autre ; c’est la tendance sur plusieurs semaines qui compte.</p>`,
    onValider: async f => {
      const v = Object.fromEntries(new FormData(f));
      const ex = store.all('pesees').find(p => p.profil_id === profil.id && p.date === v.date);
      await store.put('pesees', { ...(ex || {}), foyer_id: foyer().id, profil_id: profil.id, date: v.date, poids_kg: Number(String(v.poids).replace(',', '.')) });
      toast('Poids enregistré');
    },
  });
}

export function vide(titre, texte, action = '') {
  return `<div class="carte" style="text-align:center;justify-items:center;padding:28px 16px"><h2>${esc(titre)}</h2><p class="discret" style="max-width:46ch">${esc(texte)}</p>${action}</div>`;
}

export { html, raw };
