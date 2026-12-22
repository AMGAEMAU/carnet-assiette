// Saisie d'un repas : voie rapide (familles et repères de la main), précise (scan, recherche, grammes), boissons.

import * as store from '../store.js';
import { profilActif, foyer, aliments, repasTypes, habitudes, saisiesDuJour } from '../etat.js';
import { FAMILLES, FAMILLE, TAILLES, MOMENTS, MOMENT, BOISSONS, BOISSON, CONTENANTS, CONTENANT, CONTEXTE, MAINS, momentPourHeure, PIECES_COURANTES, MESURES, poidsPiece } from '../data/referentiels.js';
import { itemLibelle, itemFamille, itemGrammes } from '../scoring.js';
import { couleurFamille } from '../coach.js';
import { esc, today, heureStr, minutes, uuid, toast, debounce, fmtNum } from '../util.js';
import { badgeNs, badgeNova, dialogue, vide } from './commun.js';
import { parCodeBarres, rechercher, instantane } from '../off.js';
import { scanDisponible, demarrerScan, lireDepuisImage, codeValide } from '../scan.js';
import { compresser } from '../photo.js';
import { photo as lirePhotoSaisie } from '../sync.js';
import { demandeAssiette, lireAssiette, journaliserAssiette } from '../ia-assiette.js';

let B = null; // brouillon en cours
let raccourciPose = false;

// Historique des modifications du contenu du repas, pour « Annuler » (dernier geste d'abord).
const HISTO_MAX = 40;
function memoriser() { (B.historique ||= []).push(structuredClone(B.items)); if (B.historique.length > HISTO_MAX) B.historique.shift(); }

function nouveau(profilId, date) {
  const h = heureStr();
  return { profilId, id: null, date: date || today(), heure: h, moment: momentPourHeure(minutes(h)), items: [], contexte: {}, photoBlob: null, photo: null, retirerPhoto: false, enType: false, nomType: '', onglet: 'rapide', recherche: '', off: null, boisson: 'eau', contenant: 'verre', nbBoisson: 1 };
}

function charger(s) {
  return { ...nouveau(s.profil_id, s.date), id: s.id, heure: s.heure || heureStr(), moment: s.moment, items: structuredClone(s.items || []), contexte: { ...(s.contexte || {}) }, photo: s.photo || null, created_at: s.created_at, foyer_id: s.foyer_id };
}

const normaliser = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function rendre(el, app) {
  const p = profilActif();
  if (!p) { el.innerHTML = vide('Aucun profil', 'Crée un profil pour saisir un repas.', '<a class="btn btn-primaire" href="#profils">Créer un profil</a>'); return; }
  const mod = app.intention?.modifier;
  if (mod) { const s = store.get('saisies', mod); if (s) B = charger(s); app.intention = null; }
  const prise = app.intention?.photo ? app.intention : null;
  if (prise) {
    app.intention = null;
    if (!B || B.profilId !== p.id || B.id) B = nouveau(p.id, app.ctx.date);
    B.photoBlob = prise.photo; B.retirerPhoto = false;
    if (prise.code) B.onglet = 'precis';
  }
  if (!B || B.profilId !== p.id) B = nouveau(p.id, app.ctx.date);

  const dessiner = () => {
    const favs = repasTypes(p.id);
    el.innerHTML = `<section class="vue saisie">
      <div class="vue-titre"><div style="display:grid;gap:2px"><span class="label">${esc(p.nom)}</span><h1>${B.id ? 'Modifier le repas' : 'Ajouter un repas'}</h1></div>
        <div class="rangee"><input type="date" id="s-date" value="${B.date}" max="${today()}" aria-label="Date" style="width:auto"><input type="time" id="s-heure" value="${B.heure}" aria-label="Heure" style="width:auto"></div></div>
      <div class="puces" role="group" aria-label="Moment">${MOMENTS.map(m => `<button type="button" class="puce" data-moment="${m.id}" aria-pressed="${B.moment === m.id}">${esc(m.nom)}</button>`).join('')}</div>

      ${favs.length && !B.id ? `<div style="display:grid;gap:6px"><span class="label">Repas types · un geste et c’est enregistré</span>
        <div class="favoris">${favs.map(f => `<button type="button" class="favori" data-fav="${f.id}"><b>${esc(f.nom)}</b><small>${esc((f.items || []).map(itemLibelle).join(', '))}</small></button>`).join('')}</div></div>` : ''}

      ${aPhoto() && !B.items.length ? `<div class="carte ia-photo">
        <div style="display:grid;gap:4px"><b>Faire analyser la photo par l’IA</b><span class="petit discret">L’IA propose les aliments et leurs quantités ; tu vérifies avant de les ajouter.</span></div>
        <div class="rangee"><button type="button" class="btn btn-primaire btn-petit" data-ia-envoyer>1. Envoyer à l’IA</button><button type="button" class="btn btn-petit" data-ia-coller>2. Coller sa réponse</button></div>
      </div>` : ''}

      <div class="segments" role="group" aria-label="Mode de saisie">
        ${[['rapide', 'Rapide'], ['precis', 'Précis'], ['boisson', 'Boissons']].map(([k, n]) => `<button type="button" data-onglet="${k}" aria-pressed="${B.onglet === k}">${n}</button>`).join('')}
      </div>
      <div id="s-onglet">${onglet()}</div>

      <div class="carte">
        <div class="carte-titre"><h2>Dans ce repas</h2><span class="petit discret">${B.items.length} élément${B.items.length > 1 ? 's' : ''}</span></div>
        ${B.items.length ? `<div class="panier">${B.items.map((it, i) => lignePanier(it, i)).join('')}</div>` : '<p class="discret petit">Touche une famille, cherche un aliment ou ajoute une boisson.</p>'}
        <datalist id="s-libelles">${[...new Set(store.all('saisies').filter(s => s.profil_id === p.id).flatMap(s => (s.items || []).map(i => i.libelle)).filter(Boolean))].slice(0, 80).map(l => `<option value="${esc(l)}">`).join('')}</datalist>
      </div>

      <details class="repli carte" id="s-contexte" ${Object.keys(B.contexte).length ? 'open' : ''}><summary>Contexte du repas <span class="petit discret" style="font-weight:400">facultatif</span></summary><div>
        <div class="champ"><span>Faim avant de manger</span><div class="echelle">${CONTEXTE.faim.map(v => `<button type="button" class="puce" data-ctx="faim" data-val="${esc(v)}" aria-pressed="${B.contexte.faim === v}">${esc(v)}</button>`).join('')}</div></div>
        ${['humeur', 'lieu', 'situation', 'apres'].map(k => `<div class="champ"><span>${{ humeur: 'Humeur', lieu: 'Lieu', situation: 'Situation', apres: 'Après le repas' }[k]}</span><div class="puces">${CONTEXTE[k].map(v => `<button type="button" class="puce" data-ctx="${k}" data-val="${esc(v)}" aria-pressed="${B.contexte[k] === v}">${esc(v)}</button>`).join('')}</div></div>`).join('')}
        <label class="champ"><span>Note libre</span><input type="text" id="s-note" value="${esc(B.contexte.note || '')}" maxlength="280" placeholder="Ce qui a influencé ce repas…"></label>
      </div></details>

      <div class="carte" style="gap:10px">
        <div class="rangee" style="justify-content:space-between">
          <label class="btn btn-petit" for="s-photo">${B.photoBlob || (B.photo && !B.retirerPhoto) ? 'Changer la photo' : 'Ajouter une photo'}</label>
          <input type="file" id="s-photo" accept="image/*" capture="environment" hidden>
          ${B.photoBlob || (B.photo && !B.retirerPhoto) ? '<button class="btn btn-discret btn-petit btn-danger" type="button" id="s-photo-suppr">Retirer la photo</button>' : '<span class="petit discret">Compressée sur l’appareil avant l’envoi</span>'}
        </div>
        ${aPhoto() ? `<img id="s-apercu" alt="Aperçu de la photo" style="max-height:180px;border-radius:8px;object-fit:cover;justify-self:start">
        <div class="rangee"><span class="petit discret">Analyse par l’IA :</span><button type="button" class="btn btn-petit" data-ia-envoyer>Envoyer à l’IA</button><button type="button" class="btn btn-petit" data-ia-coller>Coller sa réponse</button></div>` : ''}
        ${!B.id ? `<label class="case"><input type="checkbox" id="s-entype" ${B.enType ? 'checked' : ''}> Enregistrer aussi comme repas type</label>
        <input type="text" id="s-nomtype" placeholder="Nom du repas type, par exemple « Petit-déj habituel »" value="${esc(B.nomType)}" ${B.enType ? '' : 'hidden'}>` : ''}
      </div>

      <div class="barre-action">
        <button class="btn btn-discret" type="button" id="s-annuler">${B.id ? 'Abandonner' : 'Vider'}</button>
        <button class="btn btn-petit" type="button" id="s-defaire" ${B.historique?.length ? '' : 'disabled'} title="Annuler le dernier changement (Ctrl+Z)" aria-label="Annuler le dernier changement">↶ Annuler</button>
        <button class="btn btn-primaire" type="button" id="s-enregistrer" ${B.items.length || photoSeule() ? '' : 'disabled'}>${B.items.length ? 'Enregistrer · ' + B.items.length : photoSeule() ? 'Garder la photo' : 'Enregistrer'}</button>
      </div>
    </section>`;
    brancher();
  };

  function onglet() {
    if (B.onglet === 'rapide') return `<div class="tuiles">${FAMILLES.map(f => {
      const n = B.items.filter(i => i.type === 'famille' && i.famille === f.id && (i.mesure || 'main') === 'main').reduce((s, i) => s + (i.nb || 1), 0);
      return `<button type="button" class="tuile" data-famille="${f.id}" title="${esc(f.exemples)}"><span class="bande" style="background:var(--f-${f.couleur})"></span><b>${esc(f.nom)}</b><small>1 ${esc(f.unite)}</small>${n ? `<span class="compte">${n}</span>` : ''}</button>`;
    }).join('')}</div>
    <div style="display:grid;gap:6px;margin-top:12px"><span class="label">À la pièce</span>
      <div class="puces">${PIECES_COURANTES.map((x, k) => { const n = B.items.filter(i => i.type === 'famille' && i.mesure === 'piece' && i.famille === x.famille && i.libelle === x.libelle).reduce((s, i) => s + (i.nb || 1), 0);
        return `<button type="button" class="puce" data-piece="${k}">${esc(x.nom)}${n ? ` <b>× ${n}</b>` : ''}</button>`; }).join('')}</div></div>
    <p class="petit discret" style="margin-top:8px">${esc(MAINS.poing)}. ${esc(MAINS.paume)}. Pour être plus précis, choisis « Pièces » ou « Grammes » sur la ligne de l’aliment, dans le repas.</p>`;
    if (B.onglet === 'boisson') return `<div class="carte">
      <div class="puces" role="group" aria-label="Boisson">${BOISSONS.map(b => `<button type="button" class="puce" data-boisson="${b.id}" aria-pressed="${B.boisson === b.id}">${esc(b.nom)}</button>`).join('')}</div>
      <div class="puces" role="group" aria-label="Contenant">${CONTENANTS.map(c => `<button type="button" class="puce" data-contenant="${c.id}" aria-pressed="${B.contenant === c.id}">${esc(c.nom)} <span class="discret">${c.ml} ml</span></button>`).join('')}</div>
      <div class="rangee" style="justify-content:space-between"><div class="stepper"><button type="button" data-nbb="-1" aria-label="Moins">−</button><span>${B.nbBoisson}</span><button type="button" data-nbb="1" aria-label="Plus">+</button></div>
      <button class="btn btn-primaire" type="button" id="s-ajout-boisson">Ajouter la boisson</button></div></div>`;
    return `<div class="carte">
      <div class="rangee" style="flex-wrap:nowrap"><input type="search" id="s-recherche" placeholder="Chercher un aliment : yaourt, pomme, pâtes…" value="${esc(B.recherche)}" autocomplete="off" aria-label="Chercher un aliment">
        <button class="btn" type="button" id="s-scan" title="Scanner un code-barres">Scanner</button></div>
      <div class="resultats" id="s-resultats">${resultats()}</div>
      <div class="rangee"><button class="btn btn-petit" type="button" id="s-off" ${B.recherche.trim().length > 1 ? '' : 'disabled'}>Chercher « ${esc(B.recherche.trim() || '…')} » sur Open Food Facts</button>
      <button class="btn btn-petit btn-discret" type="button" id="s-creer">Créer un aliment</button></div></div>`;
  }

  function resultats() {
    const q = normaliser(B.recherche.trim());
    if (B.off) return B.off.length ? B.off.map((a, i) => ligneAliment(a, `data-offres="${i}"`)).join('') : '<p class="petit discret">Aucun produit trouvé sur Open Food Facts.</p>';
    if (!q) {
      const h = habitudes(p.id, 8);
      return h.length ? `<span class="label">Tes habituels</span>${h.map((x, i) => `<button type="button" class="resultat" data-habitude="${i}"><span>${esc(x.type === 'aliment' ? x.aliment.nom : x.libelle)}<br><small>${esc(FAMILLE[x.type === 'aliment' ? x.aliment.famille : x.famille]?.nom || '')} · ${x.frequence} fois</small></span><span class="rangee">${x.type === 'aliment' ? badgeNs(x.aliment.nutriscore) : ''}</span></button>`).join('')}` : '<p class="petit discret">Tape le nom d’un aliment ou scanne un code-barres.</p>';
    }
    const res = aliments().filter(a => normaliser(a.nom).includes(q)).slice(0, 25);
    return res.length ? res.map(a => ligneAliment(a, `data-aliment="${esc(a.id)}"`)).join('') : '<p class="petit discret">Aucun aliment connu sous ce nom. Cherche sur Open Food Facts ou crée-le.</p>';
  }

  function ligneAliment(a, attr) {
    return `<button type="button" class="resultat" ${attr}><span>${esc(a.nom)}<br><small>${esc(FAMILLE[a.famille]?.nom || '')}${a.kcal_100 != null ? ' · ' + Math.round(a.kcal_100) + ' kcal/100 g' : ''}${a.source === 'generique' ? ' · valeurs moyennes' : ''}</small></span><span class="rangee" style="gap:4px">${badgeNs(a.nutriscore)}${badgeNova(a.nova)}</span></button>`;
  }

  function lignePanier(it, i) {
    const f = itemFamille(it);
    const retirer = `<button type="button" class="btn btn-discret btn-petit btn-danger retirer" data-retirer="${i}" aria-label="Retirer cet élément" title="Retirer">✕</button>`;
    const pastille = f ? `<span class="pastille-fam" style="background:${couleurFamille(f)}"></span>` : '';
    if (it.type === 'famille') {
      const mes = it.mesure || 'main';
      const f = FAMILLE[it.famille];
      const stepper = `<div class="stepper"><button type="button" data-nb="${i}" data-d="-1" aria-label="Moins">−</button><span>${it.nb || 1}</span><button type="button" data-nb="${i}" data-d="1" aria-label="Plus">+</button></div>`;
      const champ = (attr, val, max, larg = 76) => `<input type="number" ${attr}="${i}" value="${Math.round(val || 0) || ''}" min="1" max="${max}" inputmode="numeric" style="width:${larg}px;min-height:32px;padding:4px 8px" aria-label="Grammes">`;
      const reglage = mes === 'g'
        ? `<label class="rangee petit discret" style="flex-wrap:nowrap;gap:6px">${champ('data-g-total', it.grammes, 3000, 90)} g</label>${retirer}`
        : mes === 'piece'
          ? `${stepper}<label class="rangee petit discret" style="flex-wrap:nowrap;gap:6px">× ${champ('data-g-piece', it.g_piece, 1000)} g</label>${retirer}`
          : `<select data-taille="${i}" aria-label="Taille de portion" style="width:auto;min-height:32px;padding:4px 8px;font-size:.88rem">${TAILLES.map(t => `<option value="${t.id}" ${t.id === (it.taille || 'normal') ? 'selected' : ''}>${t.nom}</option>`).join('')}</select>${stepper}${retirer}`;
      return `<div class="panier-ligne panier-famille"><div class="nom">
        <div class="rangee" style="justify-content:space-between"><span>${pastille}<b>${esc(f?.nom)}</b> <span class="petit discret">${mes === 'main' ? esc(f?.unite) : '≈ ' + Math.round(itemGrammes(it)) + ' g'}</span></span>
          <div class="segments segments-petits" role="group" aria-label="Façon de mesurer">${MESURES.map(m => `<button type="button" data-mesure="${i}" data-val="${m.id}" aria-pressed="${mes === m.id}">${m.nom}</button>`).join('')}</div></div>
        <input type="text" data-libelle="${i}" value="${esc(it.libelle || '')}" placeholder="Précision : œufs, haricots verts…" list="s-libelles" aria-label="Précision">
        <div class="rangee">${reglage}</div></div></div>`;
    }
    if (it.type === 'aliment') return `<div class="panier-ligne"><div class="nom"><span>${pastille}<b>${esc(it.aliment?.nom)}</b> ${badgeNs(it.aliment?.nutriscore)}</span>
        <label class="rangee petit discret" style="flex-wrap:nowrap">Quantité <input type="number" data-grammes="${i}" value="${Math.round(it.grammes)}" min="1" max="3000" inputmode="numeric" style="width:90px;min-height:32px;padding:4px 8px"> g</label></div>
      <button type="button" class="btn btn-discret btn-petit btn-danger" data-retirer="${i}" aria-label="Retirer">✕</button></div>`;
    return `<div class="panier-ligne"><div class="nom"><span><b>${esc(BOISSON[it.boisson]?.nom)}</b> <span class="petit discret">${esc(CONTENANT[it.contenant]?.nom.toLowerCase())}, ${CONTENANT[it.contenant]?.ml} ml</span></span></div>
      <div class="rangee" style="flex-wrap:nowrap"><div class="stepper"><button type="button" data-nb="${i}" data-d="-1" aria-label="Moins">−</button><span>${it.nb || 1}</span><button type="button" data-nb="${i}" data-d="1" aria-label="Plus">+</button></div>${retirer}</div></div>`;
  }

  const aPhoto = () => !!(B.photoBlob || (B.photo && !B.retirerPhoto));
  const blobPhoto = async () => B.photoBlob || (B.photo && !B.retirerPhoto ? await lirePhotoSaisie({ photo: B.photo }) : null);

  // ---------- Analyse de la photo par l'IA (sans API : partage ou copier-coller) ----------
  function envoyerIA() {
    dialogue({
      titre: 'Envoyer la photo à l’IA',
      valider: null, annuler: 'Fermer',
      contenu: `<p class="petit">L’appli prépare la demande ; tu l’envoies avec la photo à Claude (ou à l’IA de ton choix), puis tu reviens coller sa réponse.</p>
        <label class="champ"><span>Précision pour l’IA (facultatif)</span><input type="text" id="ia-precision" maxlength="200" placeholder="Ex. : j’ai mangé la moitié, sauce au roquefort…"></label>
        <div style="display:grid;gap:8px">
          <button type="button" class="btn btn-primaire" id="ia-partager">Partager la photo et la demande</button>
          <div class="rangee"><button type="button" class="btn btn-petit" id="ia-copier">Copier la demande</button><a class="btn btn-petit" id="ia-telecharger" download="repas.jpg">Enregistrer la photo</a></div>
        </div>
        <p class="petit discret" id="ia-aide">Avec « Partager », choisis l’appli Claude. La demande est aussi copiée : si elle n’apparaît pas dans le message, colle-la. Sans partage possible, copie la demande et joins la photo enregistrée.</p>`,
      onOuvrir: async (f, d) => {
        const b = await blobPhoto();
        if (!b) { f.querySelector('#ia-aide').textContent = 'La photo n’est pas disponible sur cet appareil (pas encore téléchargée).'; return; }
        const fichier = new File([b], `repas-${B.date}.jpg`, { type: b.type || 'image/jpeg' });
        const lien = f.querySelector('#ia-telecharger'); lien.href = URL.createObjectURL(b); lien.download = fichier.name;
        const texte = () => demandeAssiette({ precision: f.querySelector('#ia-precision').value, moment: MOMENT[B.moment]?.nom });
        const copier = async () => { try { await navigator.clipboard.writeText(texte()); return true; } catch { return false; } };
        f.querySelector('#ia-copier').addEventListener('click', async () => toast(await copier() ? 'Demande copiée : colle-la dans l’IA avec la photo' : 'La copie a échoué'));
        const partage = f.querySelector('#ia-partager');
        if (!navigator.canShare?.({ files: [fichier] })) { partage.hidden = true; return; }
        partage.addEventListener('click', async () => {
          await copier();
          try { await navigator.share({ files: [fichier], text: texte(), title: 'Analyse de mon repas' }); d.close(); toast('Une fois la réponse obtenue, touche « Coller sa réponse »', { duree: 5000 }); }
          catch (e) { if (e.name !== 'AbortError') toast('Le partage a échoué : copie la demande et enregistre la photo'); }
        });
      },
    });
  }

  function collerIA() {
    let lu = { propositions: [] };
    dialogue({
      titre: 'Réponse de l’IA',
      valider: 'Ajouter au repas',
      contenu: `<p class="petit">Copie toute la réponse de l’IA (ou au moins son bloc de code final) et colle-la ici.</p>
        <textarea id="ia-reponse" style="min-height:120px" placeholder="Colle la réponse ici"></textarea>
        <button type="button" class="btn btn-petit" id="ia-lire-pp" style="justify-self:start">Coller depuis le presse-papiers</button>
        <div id="ia-propositions" aria-live="polite"></div>`,
      onOuvrir: f => {
        const zone = f.querySelector('#ia-reponse'); const sortie = f.querySelector('#ia-propositions');
        const afficher = () => {
          lu = lireAssiette(zone.value);
          if (!zone.value.trim()) { sortie.innerHTML = ''; return; }
          if (lu.erreur && !lu.propositions.length) { sortie.innerHTML = `<p class="petit" style="color:var(--warn)">${esc(lu.erreur)}</p>`; return; }
          sortie.innerHTML = `<div style="display:grid;gap:6px"><span class="label">Coche ce qui est juste et corrige les grammes</span>
            ${lu.propositions.map((x, i) => `<div class="ia-prop"><label class="case"><input type="checkbox" data-ia-garder="${i}" checked><span class="pastille-fam" style="background:${couleurFamille(x.famille)}"></span>${esc(x.libelle)}${x.exact ? ' <span class="etiquette verte">valeurs de l’emballage</span>' : ''}${x.confiance === 'faible' ? ' <span class="etiquette orange">incertain</span>' : ''}</label>
              <label class="rangee petit discret" style="flex-wrap:nowrap;gap:6px"><input type="number" data-ia-g="${i}" value="${x.grammes}" min="1" max="3000" inputmode="numeric" style="width:80px;min-height:32px;padding:4px 8px" aria-label="Grammes de ${esc(x.libelle)}"> g</label></div>`).join('')}
            ${lu.remarque ? `<p class="petit discret">IA : « ${esc(lu.remarque)} »</p>` : ''}</div>`;
        };
        zone.addEventListener('input', afficher);
        f.querySelector('#ia-lire-pp').addEventListener('click', async () => {
          try { zone.value = await navigator.clipboard.readText(); afficher(); }
          catch { toast('Accès au presse-papiers refusé : colle la réponse dans la zone de texte'); zone.focus(); }
        });
      },
      onValider: async f => {
        const garder = lu.propositions.filter((x, i) => f.querySelector(`[data-ia-garder="${i}"]`)?.checked).map(x => {
          const i = lu.propositions.indexOf(x); const g = Math.round(Number(f.querySelector(`[data-ia-g="${i}"]`)?.value) || x.grammes);
          return { ...structuredClone(x.item), grammes: Math.min(3000, Math.max(1, g)) };
        });
        if (!garder.length) { toast(lu.propositions.length ? 'Coche au moins un aliment' : 'Colle d’abord la réponse de l’IA'); return false; }
        memoriser(); B.items.push(...garder); dessiner();
        toast(`${garder.length} aliment${garder.length > 1 ? 's' : ''} ajouté${garder.length > 1 ? 's' : ''} depuis la photo`, { action: 'Annuler', onAction: defaire, duree: 5000 });
        journaliserAssiette({ profilId: B.profilId, date: B.date, requete: demandeAssiette({ moment: MOMENT[B.moment]?.nom }), reponse: f.querySelector('#ia-reponse').value, applique: true }).catch(() => {});
      },
    });
  }

  // Une photo sans aliment peut être gardée pour compléter le repas plus tard (elle ne compte pas dans les calculs).
  function photoSeule() { return !B.items.length && aPhoto(); }

  const ajouterItem = it => { memoriser(); B.items.push(it); dessiner(); signalerAjout(itemLibelle(it)); };

  function defaire() {
    const prec = B?.historique?.pop();
    if (!prec) return;
    B.items = prec; dessiner(); toast('Dernier changement annulé');
  }
  // Sur téléphone, le repas est plus bas que les tuiles : on confirme chaque ajout, avec un retour arrière.
  function signalerAjout(nom) { toast(`Ajouté : ${nom}`, { action: 'Annuler', onAction: defaire, duree: 4000 }); }
  if (!raccourciPose) {
    raccourciPose = true;
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
      if (!document.querySelector('.vue.saisie') || document.querySelector('dialog[open]')) return;
      const t = e.target; if (t.matches?.('input, textarea, select') && t.type !== 'checkbox') return; // laisser l'annulation de frappe native
      e.preventDefault(); document.getElementById('s-defaire')?.click();
    });
  }

  function choisirQuantite(a) {
    const portion = a.portion_g || FAMILLE[a.famille]?.g || 100;
    dialogue({
      titre: a.nom,
      valider: 'Ajouter',
      contenu: `<div class="rangee">${badgeNs(a.nutriscore)}${badgeNova(a.nova)}<span class="petit discret">${a.kcal_100 != null ? Math.round(a.kcal_100) + ' kcal pour 100 g' : 'Valeurs nutritionnelles non renseignées'}</span></div>
        ${a.en_attente ? '<p class="petit">Produit scanné hors ligne : sa fiche sera complétée automatiquement au retour du réseau.</p>' : ''}
        <div class="puces">${[0.5, 1, 1.5, 2].map(k => `<button type="button" class="puce" data-g="${Math.round(portion * k)}">${k === 1 ? '1 portion' : k + ' portion' + (k > 1 ? 's' : '')} · ${Math.round(portion * k)} g</button>`).join('')}</div>
        <label class="champ"><span>Quantité (g ou ml)</span><input type="number" name="g" id="q-g" value="${portion}" min="1" max="3000" inputmode="numeric" required></label>
        ${a.famille_devinee || !a.famille ? `<label class="champ"><span>Famille de l’aliment</span><select name="famille" id="q-famille">${FAMILLES.map(f => `<option value="${f.id}" ${f.id === a.famille ? 'selected' : ''}>${esc(f.nom)}</option>`).join('')}</select></label>` : ''}`,
      onOuvrir: f => f.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { f.querySelector('#q-g').value = b.dataset.g; })),
      onValider: async f => {
        let al = a;
        const fam = f.querySelector('#q-famille')?.value;
        if (!al.id) {
          const ex = al.code_barres && store.all('aliments').find(x => x.code_barres === al.code_barres);
          al = ex || await store.put('aliments', { ...al, famille: fam || al.famille, famille_devinee: false, foyer_id: foyer().id });
        }
        else if (fam && fam !== al.famille && al.source !== 'generique') al = await store.put('aliments', { ...al, famille: fam, famille_devinee: false });
        B.off = null;
        ajouterItem({ type: 'aliment', aliment: instantane({ ...al, famille: fam || al.famille }), grammes: Number(f.querySelector('#q-g').value) || portion });
      },
    });
  }

  function creerAliment() {
    dialogue({
      titre: 'Créer un aliment',
      contenu: `<label class="champ"><span>Nom</span><input type="text" name="nom" id="ca-nom" required value="${esc(B.recherche)}"></label>
        <div class="champs"><label class="champ"><span>Famille</span><select name="famille" id="ca-famille">${FAMILLES.map(f => `<option value="${f.id}">${esc(f.nom)}</option>`).join('')}</select></label>
        <label class="champ"><span>Portion habituelle (g)</span><input type="number" name="portion_g" id="ca-portion" value="100" min="1" inputmode="numeric"></label>
        <label class="champ"><span>kcal pour 100 g (facultatif)</span><input type="number" name="kcal_100" id="ca-kcal" min="0" max="950" inputmode="numeric"></label>
        <label class="champ"><span>Nutri-Score</span><select name="nutriscore" id="ca-ns"><option value="">Inconnu</option>${'abcde'.split('').map(x => `<option value="${x}">${x.toUpperCase()}</option>`).join('')}</select></label>
        <label class="champ"><span>Groupe NOVA</span><select name="nova" id="ca-nova"><option value="">Inconnu</option>${[1, 2, 3, 4].map(x => `<option value="${x}">${x}</option>`).join('')}</select></label></div>`,
      onValider: async f => {
        const v = Object.fromEntries(new FormData(f));
        const a = await store.put('aliments', { source: 'perso', foyer_id: foyer().id, nom: v.nom.trim(), famille: v.famille, portion_g: Number(v.portion_g) || 100, kcal_100: v.kcal_100 === '' ? null : Number(v.kcal_100), nutriscore: v.nutriscore || null, nova: v.nova ? Number(v.nova) : null });
        setTimeout(() => choisirQuantite(a), 50);
      },
    });
  }

  async function traiterCode(code) {
    if (!codeValide(code)) { toast('Ce code-barres ne semble pas valide'); return; }
    toast('Recherche du produit…', { duree: 1500 });
    const r = await parCodeBarres(code);
    if (r.statut === 'introuvable') { toast('Produit inconnu d’Open Food Facts : tu peux le créer'); B.recherche = ''; creerAliment(); return; }
    if (r.statut === 'en_attente') toast('Hors ligne : produit mémorisé, sa fiche sera complétée plus tard');
    choisirQuantite(r.aliment);
  }

  function scanner() {
    const dispo = scanDisponible();
    let arreter = null;
    dialogue({
      titre: 'Scanner un code-barres',
      valider: 'Valider le code',
      contenu: `${dispo ? '<video class="video-scan" id="sc-video" muted playsinline></video><p class="petit discret" id="sc-etat">Vise le code-barres du produit.</p>' : '<p class="petit discret">La lecture par la caméra n’est pas prise en charge par ce navigateur. Saisis les chiffres sous le code-barres.</p>'}
        <label class="champ"><span>Ou saisis le code</span><input type="text" name="code" id="sc-code" inputmode="numeric" pattern="[0-9]*" placeholder="3017620422003"></label>
        ${dispo ? '<label class="btn btn-petit" for="sc-photo" style="justify-self:start">Lire depuis une photo</label><input type="file" id="sc-photo" accept="image/*" capture="environment" hidden>' : ''}`,
      onOuvrir: async (f, d) => {
        d.addEventListener('close', () => arreter?.());
        f.querySelector('#sc-photo')?.addEventListener('change', async e => {
          const file = e.target.files[0]; if (!file) return;
          try { const c = await lireDepuisImage(file); if (c) { d.close(); traiterCode(c); } else toast('Aucun code-barres lisible sur cette photo'); } catch { toast('Lecture impossible sur cette photo'); }
        });
        if (!dispo) return;
        try { arreter = await demarrerScan(f.querySelector('#sc-video'), code => { d.close(); traiterCode(code); }); }
        catch { const e = f.querySelector('#sc-etat'); if (e) e.textContent = 'Caméra indisponible (autorisation refusée ou absente) : saisis le code ci-dessous.'; f.querySelector('#sc-video')?.remove(); }
      },
      onValider: f => { const c = f.querySelector('#sc-code').value.trim(); if (!c) return false; traiterCode(c); },
    });
  }

  async function enregistrer(items = B.items, depuisFavori = null) {
    items = items.map(({ g_piece_manuel, ...it }) => it);
    const f = foyer();
    let photoInfo = B.retirerPhoto ? null : B.photo;
    if (B.photoBlob && !depuisFavori) { const id = uuid(); await store.putPhoto(id, B.photoBlob); photoInfo = { id, chemin: null }; }
    const rec = {
      id: depuisFavori ? uuid() : (B.id || uuid()), foyer_id: B.foyer_id || f.id, profil_id: p.id, date: B.date, heure: B.heure,
      moment: depuisFavori && !B.momentChoisi && depuisFavori.moment ? depuisFavori.moment : B.moment,
      items, contexte: depuisFavori ? null : (Object.keys(B.contexte).length ? B.contexte : null), photo: depuisFavori ? null : photoInfo,
    };
    if (!depuisFavori && B.created_at) rec.created_at = B.created_at;
    const saved = await store.put('saisies', rec);
    if (B.enType && B.nomType.trim() && !depuisFavori) await store.put('repas_types', { foyer_id: f.id, profil_id: p.id, nom: B.nomType.trim(), moment: B.moment, items: structuredClone(items), utilisations: 1 });
    if (depuisFavori) await store.put('repas_types', { ...depuisFavori, utilisations: (depuisFavori.utilisations || 0) + 1 });
    return saved;
  }

  function actualiserDefaire() { const b = el.querySelector('#s-defaire'); if (b) b.disabled = !B.historique?.length; }

  function brancher() {
    const $ = s => el.querySelector(s);
    $('#s-date').addEventListener('change', e => { B.date = e.target.value || today(); });
    $('#s-heure').addEventListener('change', e => { B.heure = e.target.value; if (!B.id) { B.moment = momentPourHeure(minutes(B.heure)); dessiner(); } });
    el.querySelectorAll('[data-moment]').forEach(b => b.addEventListener('click', () => { B.moment = b.dataset.moment; B.momentChoisi = true; dessiner(); }));
    el.querySelectorAll('[data-onglet]').forEach(b => b.addEventListener('click', () => { B.onglet = b.dataset.onglet; B.off = null; dessiner(); if (B.onglet === 'precis') $('#s-recherche')?.focus(); }));
    el.querySelectorAll('[data-famille]').forEach(b => b.addEventListener('click', () => {
      memoriser();
      const ex = B.items.find(i => i.type === 'famille' && i.famille === b.dataset.famille && !i.libelle && (i.mesure || 'main') === 'main' && (i.taille || 'normal') === 'normal');
      if (ex) ex.nb = (ex.nb || 1) + 1; else B.items.push({ type: 'famille', famille: b.dataset.famille, nb: 1, taille: 'normal', libelle: '' });
      dessiner(); signalerAjout(`${FAMILLE[b.dataset.famille].nom.toLowerCase()} (${(ex?.nb) || 1} ${FAMILLE[b.dataset.famille].unite})`);
    }));
    el.querySelectorAll('[data-piece]').forEach(b => b.addEventListener('click', () => {
      const x = PIECES_COURANTES[b.dataset.piece];
      memoriser();
      const ex = B.items.find(i => i.type === 'famille' && i.mesure === 'piece' && i.famille === x.famille && i.libelle === x.libelle);
      if (ex) ex.nb = (ex.nb || 1) + 1; else B.items.push({ type: 'famille', famille: x.famille, libelle: x.libelle, mesure: 'piece', nb: 1, g_piece: x.g });
      dessiner(); signalerAjout(`${x.nom.toLowerCase()} × ${(ex?.nb) || 1}`);
    }));
    el.querySelectorAll('[data-fav]').forEach(b => b.addEventListener('click', async () => {
      const fav = store.get('repas_types', b.dataset.fav);
      if (B.items.length) { memoriser(); B.items.push(...structuredClone(fav.items)); dessiner(); signalerAjout(fav.nom); return; }
      const s = await enregistrer(structuredClone(fav.items), fav);
      toast(`« ${fav.nom} » enregistré`, { action: 'Annuler', onAction: () => store.remove('saisies', s.id) });
      B = null; app.naviguer('aujourdhui');
    }));
    // Panier
    el.querySelectorAll('[data-nb]').forEach(b => b.addEventListener('click', () => {
      memoriser();
      const it = B.items[b.dataset.nb]; it.nb = (it.nb || 1) + Number(b.dataset.d);
      if (it.nb <= 0) B.items.splice(Number(b.dataset.nb), 1);
      dessiner();
    }));
    el.querySelectorAll('[data-retirer]').forEach(b => b.addEventListener('click', () => {
      memoriser(); const [it] = B.items.splice(Number(b.dataset.retirer), 1); dessiner();
      toast(`Retiré : ${itemLibelle(it)}`, { action: 'Annuler', onAction: defaire, duree: 4000 });
    }));
    el.querySelectorAll('[data-libelle]').forEach(i => i.addEventListener('input', () => {
      const it = B.items[i.dataset.libelle]; it.libelle = i.value;
      // Le poids d'une pièce suit la précision tant qu'il n'a pas été corrigé à la main.
      if (it.mesure === 'piece' && !it.g_piece_manuel) {
        it.g_piece = poidsPiece(it.famille, it.libelle);
        const c = el.querySelector(`[data-g-piece="${i.dataset.libelle}"]`); if (c) c.value = it.g_piece;
      }
    }));
    el.querySelectorAll('[data-mesure]').forEach(b => b.addEventListener('click', () => {
      const it = B.items[b.dataset.mesure]; const avant = it.mesure || 'main'; const apres = b.dataset.val;
      if (avant === apres) return;
      memoriser();
      const g = Math.round(itemGrammes(it));
      if (apres === 'g') { it.grammes = g || FAMILLE[it.famille]?.g; }
      if (apres === 'piece') { it.g_piece = poidsPiece(it.famille, it.libelle); it.g_piece_manuel = false; it.nb = Math.max(1, Math.round(g / it.g_piece)) || 1; }
      if (apres === 'main') { it.nb = Math.max(1, Math.round(g / (FAMILLE[it.famille]?.g || g || 1))); it.taille = 'normal'; }
      it.mesure = apres;
      dessiner();
    }));
    el.querySelectorAll('[data-g-total]').forEach(c => c.addEventListener('input', () => { B.items[c.dataset.gTotal].grammes = Number(c.value) || 0; }));
    el.querySelectorAll('[data-g-piece]').forEach(c => c.addEventListener('input', () => { const it = B.items[c.dataset.gPiece]; it.g_piece = Number(c.value) || 0; it.g_piece_manuel = true; }));
    el.querySelectorAll('[data-taille]').forEach(s => s.addEventListener('change', () => { memoriser(); B.items[s.dataset.taille].taille = s.value; actualiserDefaire(); }));
    el.querySelectorAll('[data-grammes]').forEach(i => i.addEventListener('input', () => { B.items[i.dataset.grammes].grammes = Number(i.value) || 0; }));
    // Boissons
    el.querySelectorAll('[data-boisson]').forEach(b => b.addEventListener('click', () => {
      B.boisson = b.dataset.boisson;
      if (['vin'].includes(B.boisson)) B.contenant = 'verre_vin'; else if (B.boisson === 'alcool_fort') B.contenant = 'dose'; else if (B.boisson === 'cafe_the') B.contenant = 'tasse'; else if (['verre_vin', 'dose'].includes(B.contenant)) B.contenant = 'verre';
      dessiner();
    }));
    el.querySelectorAll('[data-contenant]').forEach(b => b.addEventListener('click', () => { B.contenant = b.dataset.contenant; dessiner(); }));
    el.querySelectorAll('[data-nbb]').forEach(b => b.addEventListener('click', () => { B.nbBoisson = Math.max(1, B.nbBoisson + Number(b.dataset.nbb)); dessiner(); }));
    $('#s-ajout-boisson')?.addEventListener('click', () => { ajouterItem({ type: 'boisson', boisson: B.boisson, contenant: B.contenant, nb: B.nbBoisson }); B.nbBoisson = 1; });
    // Précis
    const rech = $('#s-recherche');
    if (rech) {
      const majRes = debounce(() => { const r = $('#s-resultats'); if (r) { r.innerHTML = resultats(); brancherResultats(); } const off = $('#s-off'); if (off) { off.disabled = B.recherche.trim().length < 2; off.textContent = `Chercher « ${B.recherche.trim() || '…'} » sur Open Food Facts`; } }, 120);
      rech.addEventListener('input', () => { B.recherche = rech.value; B.off = null; majRes(); });
      brancherResultats();
      $('#s-scan').addEventListener('click', scanner);
      $('#s-creer').addEventListener('click', creerAliment);
      $('#s-off').addEventListener('click', async e => {
        e.target.disabled = true; e.target.textContent = 'Recherche en cours…';
        try { B.off = await rechercher(B.recherche.trim()); }
        catch { toast('Open Food Facts ne répond pas (réseau indisponible ?)'); B.off = null; }
        const r = $('#s-resultats'); if (r) { r.innerHTML = resultats(); brancherResultats(); }
        e.target.disabled = false; e.target.textContent = `Chercher « ${B.recherche.trim()} » sur Open Food Facts`;
      });
    }
    // Contexte
    el.querySelectorAll('[data-ctx]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.ctx; B.contexte[k] = B.contexte[k] === b.dataset.val ? undefined : b.dataset.val;
      if (!B.contexte[k]) delete B.contexte[k];
      el.querySelectorAll(`[data-ctx="${k}"]`).forEach(x => x.setAttribute('aria-pressed', String(B.contexte[k] === x.dataset.val)));
    }));
    $('#s-note').addEventListener('input', e => { if (e.target.value) B.contexte.note = e.target.value; else delete B.contexte.note; });
    // Photo
    $('#s-photo').addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return;
      try { B.photoBlob = await compresser(file); B.retirerPhoto = false; dessiner(); } catch { toast('Cette image n’a pas pu être lue'); }
    });
    if (B.photoBlob) $('#s-apercu').src = URL.createObjectURL(B.photoBlob);
    else if (aPhoto()) blobPhoto().then(b => { const i = el.querySelector('#s-apercu'); if (b && i) i.src = URL.createObjectURL(b); });
    el.querySelectorAll('[data-ia-envoyer]').forEach(b => b.addEventListener('click', envoyerIA));
    el.querySelectorAll('[data-ia-coller]').forEach(b => b.addEventListener('click', collerIA));
    $('#s-photo-suppr')?.addEventListener('click', () => { B.photoBlob = null; B.retirerPhoto = true; dessiner(); });
    $('#s-entype')?.addEventListener('change', e => { B.enType = e.target.checked; $('#s-nomtype').hidden = !B.enType; if (B.enType) $('#s-nomtype').focus(); });
    $('#s-nomtype')?.addEventListener('input', e => { B.nomType = e.target.value; });
    // Actions
    $('#s-defaire').addEventListener('click', defaire);
    $('#s-annuler').addEventListener('click', () => {
      const etaitModif = !!B.id; const avant = B; B = nouveau(p.id, app.ctx.date);
      if (etaitModif) { app.naviguer('aujourdhui'); return; }
      dessiner();
      if (avant.items.length || Object.keys(avant.contexte).length || avant.photoBlob) toast('Repas vidé', { action: 'Annuler', onAction: () => { B = avant; dessiner(); }, duree: 5000 });
    });
    $('#s-enregistrer').addEventListener('click', async () => {
      const seule = photoSeule();
      if (!B.items.length && !seule) return;
      if (seule) B.enType = false;
      if (B.enType && !B.nomType.trim()) { toast('Donne un nom au repas type'); $('#s-nomtype').focus(); return; }
      const modif = !!B.id; const date = B.date;
      await enregistrer();
      toast(seule ? 'Photo gardée : le repas sera à compléter' : modif ? 'Repas modifié' : 'Repas enregistré');
      B = null; app.ctx.date = date; app.naviguer('aujourdhui');
    });
  }

  function brancherResultats() {
    el.querySelectorAll('[data-aliment]').forEach(b => b.addEventListener('click', () => { const a = aliments().find(x => x.id === b.dataset.aliment); if (a) choisirQuantite(a); }));
    el.querySelectorAll('[data-offres]').forEach(b => b.addEventListener('click', () => choisirQuantite(B.off[b.dataset.offres])));
    el.querySelectorAll('[data-habitude]').forEach(b => b.addEventListener('click', () => {
      const h = habitudes(p.id, 8)[b.dataset.habitude];
      if (h.type === 'aliment') ajouterItem({ type: 'aliment', aliment: h.aliment, grammes: h.grammes });
      else { const { frequence, ...it } = h; ajouterItem(it); }
    }));
  }

  dessiner();
  if (prise?.code) traiterCode(prise.code);
  else if (prise) toast('Photo ajoutée : fais-la analyser par l’IA, indique les aliments toi-même, ou garde-la pour plus tard.', { duree: 5000 });
}
