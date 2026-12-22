// Atelier IA : préparer une requête, la copier dans l'IA de son choix, rapporter la réponse.

import * as store from '../store.js';
import { profils, profilActif } from '../etat.js';
import { TYPES_REQUETE, construireRequete, taille, lireReponse, journaliser, importerPistes, consigne, enregistrerConsigne } from '../ia.js';
import { NOM_ANALYSE_PHOTO } from '../ia-assiette.js';
import { TYPE_PROFIL } from '../data/referentiels.js';
import { esc, today, addDays, copier, telecharger, toast, fmtDate, fmtNum } from '../util.js';
import { confirmer } from './commun.js';

let F = null;          // formulaire
let requete = '';      // dernière requête préparée
let reponse = '';
let derniereEntree = null;

function init(app) {
  const p = profilActif();
  F = { type: 'rapport', profilIds: p ? [p.id] : [], debut: addDays(today(), -13), fin: today(), detail: false, detailEnfants: false, contexte: false, question: '', extrait: '' };
  if (app.intention?.requete) { Object.assign(F, app.intention.requete); app.intention = null; }
}

const HORIZON = { court: 'Court terme', moyen: 'Moyen terme', long: 'Long terme' };
const STATUT_PISTE = { proposee: 'Proposée', adoptee: 'En cours', ecartee: 'Écartée', faite: 'Acquise' };

export function rendre(el, app) {
  if (!F || app.intention?.requete) init(app);
  const ps = profils(); const p = profilActif();
  const t = taille(requete || '');
  const journal = store.all('journal_ia').sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const pistes = p ? store.all('pistes').filter(x => x.profil_id === p.id) : [];

  el.innerHTML = `<section class="vue">
    <div class="vue-titre"><h1>Atelier IA</h1></div>
    <p class="discret" style="max-width:68ch">L’application ne se connecte à aucune IA. Elle prépare une requête complète, que tu colles dans l’IA de ton choix (par exemple dans ton projet Claude « Nutrition »). Tu rapportes ensuite la réponse ici : elle est enregistrée, et rien n’est appliqué sans ta validation.</p>

    <div class="carte">
      <h2>1 · Préparer la requête</h2>
      <div class="puces" role="group" aria-label="Type de requête">${Object.entries(TYPES_REQUETE).map(([k, v]) => `<button type="button" class="puce" data-type="${k}" aria-pressed="${F.type === k}">${esc(v.nom)}</button>`).join('')}</div>
      <p class="petit discret">${esc(TYPES_REQUETE[F.type].aide)}</p>
      <div class="champ"><span>Profils concernés</span><div class="puces">${ps.map(x => `<label class="case puce" style="padding:5px 10px"><input type="checkbox" data-profil="${x.id}" ${F.profilIds.includes(x.id) ? 'checked' : ''}> ${esc(x.nom)} <span class="discret petit">${esc(TYPE_PROFIL[x.type]?.court)}</span></label>`).join('')}</div></div>
      <div class="champs">
        <label class="champ"><span>Du</span><input type="date" id="ia-debut" value="${F.debut}" max="${today()}"></label>
        <label class="champ"><span>Au</span><input type="date" id="ia-fin" value="${F.fin}" max="${today()}"></label>
        <div class="champ"><span>Raccourcis</span><div class="puces">${[7, 14, 30, 90].map(n => `<button type="button" class="puce" data-periode="${n}">${n} j</button>`).join('')}</div></div>
      </div>
      <div class="champ"><span>Niveau de détail</span><div class="segments" role="group">
        <button type="button" data-detail="0" aria-pressed="${!F.detail}">Agrégé</button><button type="button" data-detail="1" aria-pressed="${F.detail}">Détaillé, repas par repas</button></div></div>
      <div class="rangee" style="gap:16px">
        <label class="case"><input type="checkbox" id="ia-contexte" ${F.contexte ? 'checked' : ''} ${F.detail ? '' : 'disabled'}> Inclure le contexte des repas (faim, humeur, notes)</label>
        <label class="case"><input type="checkbox" id="ia-enfants" ${F.detailEnfants ? 'checked' : ''} ${F.detail ? '' : 'disabled'}> Détailler aussi les profils enfants</label>
      </div>
      ${F.extrait ? `<div class="bandeau"><div class="contenu"><b>Bilan joint à la requête</b><span class="petit">${esc(F.extrait.split('\n')[0])}</span></div><button class="btn btn-petit" type="button" id="ia-sans-extrait">Retirer</button></div>` : ''}
      <label class="champ"><span>Précision ou question (facultatif)</span><textarea id="ia-question" style="min-height:70px" placeholder="Par exemple : je grignote surtout en fin d’après-midi au travail, que proposes-tu ?">${esc(F.question)}</textarea></label>
      <p class="petit discret">Par défaut, les profils sont pseudonymisés (« Profil A ») et les profils enfants transmis sous forme agrégée.</p>
      <div class="rangee"><button class="btn btn-primaire" type="button" id="ia-preparer" ${F.profilIds.length ? '' : 'disabled'}>Préparer la requête</button></div>
      ${requete ? `<div style="display:grid;gap:8px" class="separe">
        <div class="rangee" style="justify-content:space-between"><span class="petit ${t.lourd ? '' : 'discret'}">${fmtNum(t.caracteres)} caractères, environ ${fmtNum(t.jetons)} jetons${t.lourd ? ' · requête longue : préfère le fichier à joindre' : ''}</span>
          <div class="rangee"><button class="btn btn-petit btn-primaire" type="button" id="ia-copier">Copier</button><button class="btn btn-petit" type="button" id="ia-telecharger">Télécharger (.md)</button><a class="btn btn-petit" href="https://claude.ai/new" target="_blank" rel="noopener">Ouvrir Claude</a></div></div>
        <textarea class="code" id="ia-requete" style="min-height:260px" aria-label="Requête modifiable">${esc(requete)}</textarea></div>` : ''}
    </div>

    <div class="carte">
      <h2>2 · Rapporter la réponse</h2>
      <textarea id="ia-reponse" placeholder="Colle ici la réponse complète de l’IA, y compris le bloc de code json final." style="min-height:140px">${esc(reponse)}</textarea>
      <div class="rangee"><button class="btn btn-primaire" type="button" id="ia-enregistrer" ${reponse.trim() ? '' : 'disabled'}>Enregistrer dans le journal</button></div>
      ${derniereEntree ? resultat(derniereEntree) : ''}
    </div>

    ${p ? `<div class="carte">
      <div class="carte-titre"><h2>Pistes de ${esc(p.nom)}</h2><span class="petit discret">adopte celles qui te parlent</span></div>
      ${pistes.length ? ['court', 'moyen', 'long'].map(h => { const l = pistes.filter(x => x.horizon === h && x.statut !== 'ecartee'); return l.length ? `<div style="display:grid;gap:4px"><span class="label">${HORIZON[h]}</span><ul class="liste-simple">${l.map(x => `<li><div style="min-width:0;flex:1"><b>${esc(x.titre)}</b>${x.detail ? `<div class="petit discret">${esc(x.detail)}</div>` : ''}</div>
        <div class="rangee"><span class="etiquette ${x.statut === 'adoptee' ? 'verte' : ''}">${STATUT_PISTE[x.statut]}</span>
        ${x.statut === 'proposee' ? `<button class="btn btn-petit" type="button" data-piste="${x.id}" data-statut="adoptee">Adopter</button>` : ''}
        ${x.statut === 'adoptee' ? `<button class="btn btn-petit" type="button" data-piste="${x.id}" data-statut="faite">Acquise</button>` : ''}
        <button class="btn btn-petit btn-discret" type="button" data-piste="${x.id}" data-statut="ecartee">Écarter</button></div></li>`).join('')}</ul></div>` : ''; }).join('') : '<p class="discret petit">Aucune piste pour l’instant. Prépare une requête « Pistes d’amélioration » pour en recevoir.</p>'}
    </div>` : ''}

    <div class="carte">
      <div class="carte-titre"><h2>Journal IA</h2><span class="petit discret">${journal.length} échange${journal.length > 1 ? 's' : ''}</span></div>
      ${journal.length ? `<div style="display:grid;gap:8px">${journal.map(j => `<details class="repli" style="border-top:1px solid var(--line);padding-top:8px"><summary>${esc(TYPES_REQUETE[j.type]?.nom || (j.type === 'assiette' ? NOM_ANALYSE_PHOTO : j.type))} <span class="petit discret" style="font-weight:400">· ${esc(fmtDate((j.created_at || '').slice(0, 10)))} · période du ${esc(j.debut)} au ${esc(j.fin)} · ${j.statut === 'applique' ? 'appliqué' : 'enregistré'}</span></summary><div>
        <div class="texte-ia">${esc(j.reponse)}</div>
        ${j.bloc ? `<details class="repli"><summary class="petit">Données structurées</summary><div><pre class="json">${esc(JSON.stringify(j.bloc, null, 2))}</pre></div></details>` : ''}
        <details class="repli"><summary class="petit">Requête envoyée</summary><div><pre class="json">${esc(j.requete || '')}</pre></div></details>
        <div class="rangee">${j.bloc?.type === 'pistes' && j.statut !== 'applique' ? `<button class="btn btn-petit btn-primaire" type="button" data-importer="${j.id}">Ajouter ${j.bloc.pistes?.length || 0} pistes</button>` : ''}
        <button class="btn btn-petit btn-discret btn-danger" type="button" data-suppr-journal="${j.id}">Supprimer</button></div>
      </div></details>`).join('')}</div>` : '<p class="discret petit">Les réponses enregistrées apparaîtront ici, avec la requête qui les a produites.</p>'}
    </div>

    <details class="repli carte"><summary>Modèles de requêtes</summary><div>
      <p class="petit discret">La consigne de chaque type de requête est modifiable. Le cadre de prudence et le format de réponse restent ajoutés automatiquement.</p>
      ${Object.entries(TYPES_REQUETE).map(([k, v]) => `<label class="champ"><span>${esc(v.nom)}${consigne(k) !== v.consigne ? ' · personnalisée' : ''}</span><textarea data-modele="${k}" style="min-height:90px">${esc(consigne(k))}</textarea></label>
        <div class="rangee"><button class="btn btn-petit" type="button" data-sauver-modele="${k}">Enregistrer</button><button class="btn btn-petit btn-discret" type="button" data-reset-modele="${k}">Revenir au texte d’origine</button></div>`).join('')}
    </div></details>
  </section>`;

  const $ = s => el.querySelector(s);
  const lireForm = () => { F.debut = $('#ia-debut').value || F.debut; F.fin = $('#ia-fin').value || F.fin; F.question = $('#ia-question').value; };
  el.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => { lireForm(); F.type = b.dataset.type; requete = ''; app.rerendre(); }));
  el.querySelectorAll('[data-profil]').forEach(c => c.addEventListener('change', () => { lireForm(); F.profilIds = [...el.querySelectorAll('[data-profil]:checked')].map(x => x.dataset.profil); app.rerendre(); }));
  el.querySelectorAll('[data-periode]').forEach(b => b.addEventListener('click', () => { lireForm(); F.fin = today(); F.debut = addDays(today(), -Number(b.dataset.periode) + 1); app.rerendre(); }));
  el.querySelectorAll('[data-detail]').forEach(b => b.addEventListener('click', () => { lireForm(); F.detail = b.dataset.detail === '1'; if (!F.detail) { F.contexte = false; F.detailEnfants = false; } app.rerendre(); }));
  $('#ia-contexte').addEventListener('change', e => { F.contexte = e.target.checked; });
  $('#ia-enfants').addEventListener('change', e => { F.detailEnfants = e.target.checked; });
  $('#ia-sans-extrait')?.addEventListener('click', () => { lireForm(); F.extrait = ''; app.rerendre(); });
  $('#ia-preparer').addEventListener('click', () => {
    lireForm();
    if (F.debut > F.fin) { toast('La date de début doit précéder la date de fin'); return; }
    const choisis = ps.filter(x => F.profilIds.includes(x.id));
    requete = construireRequete({ ...F, profils: choisis });
    app.rerendre();
    setTimeout(() => $('#ia-requete')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  });
  $('#ia-requete')?.addEventListener('input', e => { requete = e.target.value; });
  $('#ia-copier')?.addEventListener('click', () => copier($('#ia-requete').value, $('#ia-requete')));
  $('#ia-telecharger')?.addEventListener('click', () => {
    const ok = telecharger(`requete-${F.type}-${F.fin}.md`, $('#ia-requete').value, 'text/markdown');
    if (!ok) toast('Téléchargement impossible ici : utilise Copier');
  });
  $('#ia-reponse').addEventListener('input', e => { reponse = e.target.value; $('#ia-enregistrer').disabled = !reponse.trim(); });
  $('#ia-enregistrer').addEventListener('click', async () => {
    lireForm();
    const choisis = ps.filter(x => F.profilIds.includes(x.id));
    derniereEntree = await journaliser({ type: F.type, profils: choisis, debut: F.debut, fin: F.fin, detail: F.detail, contexte: F.contexte, requete, reponse });
    reponse = ''; toast('Réponse enregistrée dans le journal'); app.rerendre();
  });
  el.querySelectorAll('[data-importer]').forEach(b => b.addEventListener('click', async () => {
    const j = store.get('journal_ia', b.dataset.importer);
    const cible = j.profil_ids?.length === 1 ? j.profil_ids[0] : profilActif()?.id;
    const n = await importerPistes(j, cible);
    if (derniereEntree?.id === j.id) derniereEntree = store.get('journal_ia', j.id);
    toast(`${n} piste${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}`); app.rerendre();
  }));
  el.querySelectorAll('[data-piste]').forEach(b => b.addEventListener('click', async () => {
    const x = store.get('pistes', b.dataset.piste); await store.put('pistes', { ...x, statut: b.dataset.statut }); app.rerendre();
  }));
  el.querySelectorAll('[data-suppr-journal]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmer({ titre: 'Supprimer cet échange ?', texte: 'La réponse et la requête associée seront retirées du journal.', bouton: 'Supprimer' })) return;
    await store.remove('journal_ia', b.dataset.supprJournal); if (derniereEntree?.id === b.dataset.supprJournal) derniereEntree = null; app.rerendre();
  }));
  el.querySelectorAll('[data-sauver-modele]').forEach(b => b.addEventListener('click', async () => {
    await enregistrerConsigne(b.dataset.sauverModele, el.querySelector(`[data-modele="${b.dataset.sauverModele}"]`).value); toast('Modèle enregistré'); app.rerendre();
  }));
  el.querySelectorAll('[data-reset-modele]').forEach(b => b.addEventListener('click', async () => {
    await enregistrerConsigne(b.dataset.resetModele, ''); toast('Texte d’origine rétabli'); app.rerendre();
  }));
}

function resultat(j) {
  const { erreur } = lireReponse(j.reponse || '');
  const b = j.bloc;
  let action = '';
  if (b?.type === 'pistes') action = j.statut === 'applique' ? `<p class="petit">Les ${b.pistes?.length || 0} pistes ont été ajoutées.</p>` : `<button class="btn btn-petit btn-primaire" type="button" data-importer="${j.id}">Ajouter ${b.pistes?.length || 0} pistes à la liste</button>`;
  else if (b?.type === 'parametres_algorithme') action = `<p class="petit">${b.modifications?.length || 0} modification(s) de l’algorithme proposée(s). L’application de nouvelles versions, avec comparaison avant/après, arrive dans la prochaine version ; la proposition est conservée dans le journal.</p>`;
  else if (b?.type === 'verification') action = `<p class="petit">Verdict : <b>${b.verdict === 'coherent' ? 'analyse cohérente' : 'analyse à revoir'}</b>${b.ecarts?.length ? `, ${b.ecarts.length} écart(s) relevé(s)` : ''}.</p>`;
  return `<div class="bandeau"><div class="contenu"><b>Enregistré dans le journal</b><span class="petit">${b ? 'Bloc de données reconnu : ' + esc(b.type) + '.' : esc(erreur || '')}</span>${action}</div></div>`;
}
