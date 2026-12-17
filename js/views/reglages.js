// Réglages : synchronisation, sauvegardes, santé de l'installation, algorithme, données d'exemple, affichage.

import * as store from '../store.js';
import { foyer, paramsActifs, versionsAlgo, VERSION_APPLI, marqueExport } from '../etat.js';
import { serveur, configuration, configurer, oublier } from '../server/adapter.js';
import { etat as etatSync, synchroniser, rapprocher, lier, delier, connecterAuFoyer } from '../sync.js';
import { exporterJSON, exporterCSV, importer, verifier, compter } from '../export.js';
import { chargerExemples, supprimerExemples, exemplesPresents } from '../data/exemple.js';
import { barres } from '../charts.js';
import { esc, toast, telecharger, copier, fmtDate, fmtNum, daysBetween, today, nowIso } from '../util.js';
import { confirmer } from './commun.js';

let rapprochement = null; // résultat de rapprocher() en attente d'un choix
let santeServeur = null;
let apercuExport = '';
let resultatImport = ''; // HTML du dernier import, gardé entre deux rendus

const NOMS_TABLES = { foyers: 'Foyer', profils: 'Profils', aliments: 'Aliments du foyer', repas_types: 'Repas types', saisies: 'Repas saisis', activites: 'Activités', pesees: 'Pesées', params_algo: 'Versions de l’algorithme', modeles_ia: 'Modèles de requêtes', journal_ia: 'Journal IA', pistes: 'Pistes' };
const mo = o => o == null ? '–' : o > 1024 ** 2 ? fmtNum(o / 1024 ** 2, 1) + ' Mo' : fmtNum(o / 1024, 0) + ' Ko';

export function appliquerTheme() {
  const t = store.meta('theme', 'systeme');
  if (t === 'systeme') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
}

export function rendre(el, app) {
  const cfg = configuration(); const sess = serveur.actif ? serveur.session() : null;
  const f = foyer(); const dernierExport = store.meta('dernier_export');
  const P = paramsActifs();

  el.innerHTML = `<section class="vue">
    <h1>Réglages</h1>

    <div class="carte" id="r-synchro">
      <div class="carte-titre"><h2>Synchronisation</h2><span class="etiquette ${etatSync.statut === 'a_jour' ? 'verte' : ['erreur', 'connexion'].includes(etatSync.statut) ? 'orange' : ''}">${esc(etatSync.message)}</span></div>
      ${!cfg ? `<p class="petit discret">Sans serveur, les données restent sur cet appareil. Pour partager le carnet entre téléphone et ordinateur, et entre les membres du foyer, crée un projet Supabase gratuit (voir le guide d’installation), puis renseigne son adresse et sa clé publique.</p>
        <form id="r-cfg" class="champs">
          <label class="champ"><span>Adresse du projet Supabase</span><input type="url" name="url" id="r-url" placeholder="https://xxxx.supabase.co" required></label>
          <label class="champ"><span>Clé publique (anon / publishable)</span><input type="text" name="cle" id="r-cle" required autocomplete="off" spellcheck="false"></label>
          <div class="champ" style="align-self:end"><button class="btn btn-primaire" type="submit">Enregistrer</button></div>
        </form>`
      : !serveur.actif ? `<p class="petit">Le serveur configuré (${esc(cfg.url)}) n’a pas pu être chargé : vérifie la connexion internet, puis recharge la page.</p><div class="rangee"><button class="btn btn-petit" type="button" id="r-oublier">Retirer cette configuration</button></div>`
      : !sess ? `<p class="petit discret">Serveur : ${esc(cfg.url)}</p>
        <form id="r-auth" class="champs">
          <label class="champ"><span>Adresse e-mail</span><input type="email" name="email" id="r-email" required autocomplete="email"></label>
          <label class="champ"><span>Mot de passe</span><input type="password" name="mdp" id="r-mdp" required minlength="8" autocomplete="current-password"></label>
          <div class="champ" style="align-self:end"><div class="rangee"><button class="btn btn-primaire" type="submit" data-action="connexion">Se connecter</button><button class="btn" type="submit" data-action="inscription">Créer un compte</button></div></div>
        </form>
        <div class="rangee"><button class="btn btn-petit btn-discret" type="button" id="r-oublier">Retirer la configuration du serveur</button></div>`
      : `<p class="petit">Connecté en tant que <b>${esc(sess.email)}</b>.</p>
        ${rapprochement ? blocRapprochement(rapprochement) : store.meta('foyer_lie') === f?.id ? `
          <div class="rangee" style="justify-content:space-between"><span class="petit">Foyer <b>${esc(f.nom)}</b>${f.code_invitation ? ` · code d’invitation : <b class="num" style="letter-spacing:.1em">${esc(f.code_invitation)}</b>` : ''}</span>
          <div class="rangee"><button class="btn btn-petit btn-primaire" type="button" id="r-sync">Synchroniser maintenant</button></div></div>
          <p class="petit discret">${etatSync.dernier ? 'Dernière synchronisation : ' + new Date(etatSync.dernier).toLocaleString('fr-FR') : ''}${etatSync.aEnvoyer ? ` · ${etatSync.aEnvoyer} modification(s) en attente d’envoi` : ''}</p>`
        : `<div class="rangee"><button class="btn btn-primaire btn-petit" type="button" id="r-rapprocher">Relier cet appareil au foyer</button></div>`}
        <details class="repli"><summary class="petit">Rejoindre un autre foyer avec un code d’invitation</summary><div><form id="r-rejoindre" class="rangee"><input type="text" name="code" id="r-code" placeholder="Code à 8 caractères" maxlength="12" style="max-width:220px;text-transform:uppercase" required><button class="btn btn-petit" type="submit">Rejoindre</button></form></div></details>
        <div class="rangee"><button class="btn btn-petit btn-discret" type="button" id="r-deco">Se déconnecter</button></div>`}
    </div>

    <div class="carte">
      <div class="carte-titre"><h2>Sauvegarde et export</h2><span class="petit ${!dernierExport || daysBetween(dernierExport.slice(0, 10), today()) >= 7 ? '' : 'discret'}">${dernierExport ? 'Dernier export : ' + esc(fmtDate(dernierExport.slice(0, 10))) : 'Aucun export pour l’instant'}</span></div>
      <p class="petit discret">L’export JSON contient tout l’historique du foyer, dans un format documenté : il sert de sauvegarde, de passerelle vers un autre hébergement et de base pour de nouvelles analyses.</p>
      <div class="rangee">
        <button class="btn btn-primaire btn-petit" type="button" id="r-export">Exporter tout (JSON)</button>
        <button class="btn btn-petit" type="button" id="r-export-photos">Exporter avec les photos</button>
        <button class="btn btn-petit btn-discret" type="button" id="r-export-voir">Afficher pour copier</button>
      </div>
      ${apercuExport ? `<textarea class="code" id="r-apercu" style="min-height:160px" readonly aria-label="Export JSON">${esc(apercuExport)}</textarea><div class="rangee"><button class="btn btn-petit" type="button" id="r-apercu-copier">Copier le JSON</button></div>` : ''}
      <div class="rangee separe">
        <select id="r-csv-table" style="width:auto" aria-label="Table à exporter en CSV">${store.TABLES.map(t => `<option value="${t}">${esc(NOMS_TABLES[t])}</option>`).join('')}</select>
        <button class="btn btn-petit" type="button" id="r-csv">Exporter en CSV</button>
      </div>
      <div class="separe" style="display:grid;gap:8px">
        <h3>Restaurer ou importer</h3>
        <div class="rangee">
          <select id="r-import-mode" style="width:auto" aria-label="Mode d’import"><option value="fusion">Ajouter aux données actuelles</option><option value="remplacer">Remplacer toutes les données de cet appareil</option></select>
          <label class="btn btn-petit" for="r-import">Choisir un fichier (.json ou .json.gz)</label><input type="file" id="r-import" accept="application/json,.json,.gz,application/gzip" hidden>
        </div>
        <div id="r-import-res">${resultatImport}</div>
      </div>
    </div>

    <div class="carte">
      <div class="carte-titre"><h2>Santé de l’installation</h2>${serveur.actif && sess ? '<button class="btn btn-petit" type="button" id="r-sante">Interroger le serveur</button>' : ''}</div>
      <div class="tableau-wrap"><table><thead><tr><th>Données</th><th class="num">Sur cet appareil</th></tr></thead><tbody>
        ${store.TABLES.map(t => `<tr><td>${esc(NOMS_TABLES[t])}</td><td class="num">${fmtNum(store.count(t))}</td></tr>`).join('')}
        <tr><td><b>Volume estimé</b></td><td class="num"><b>${mo(store.tailleLocale())}</b></td></tr></tbody></table></div>
      ${santeServeur ? `<div style="display:grid;gap:6px"><span class="label">Serveur (offre gratuite)</span>${barres([
        { nom: 'Base de données', valeur: santeServeur.base_octets, max: santeServeur.limites.base_octets, couleur: santeServeur.base_octets / santeServeur.limites.base_octets > 0.8 ? 'var(--warn)' : 'var(--accent)', texte: mo(santeServeur.base_octets) },
        { nom: 'Photos', valeur: santeServeur.fichiers_octets, max: santeServeur.limites.fichiers_octets, couleur: santeServeur.fichiers_octets / santeServeur.limites.fichiers_octets > 0.8 ? 'var(--warn)' : 'var(--accent)', texte: mo(santeServeur.fichiers_octets) },
      ])}<p class="petit discret">Limites : 500 Mo de base et 1 Go de fichiers. Une alerte apparaît au-delà de 80 %.</p></div>` : ''}
    </div>

    <div class="carte">
      <div class="carte-titre"><h2>Algorithme des scores</h2><span class="etiquette verte">${esc(P.version)}</span></div>
      <p class="petit discret">Les pondérations et seuils sont des paramètres versionnés. Les propositions de l’IA sont conservées dans le journal ; leur application avec comparaison avant/après arrive dans la prochaine version.</p>
      <details class="repli"><summary class="petit">Voir les paramètres</summary><div><pre class="json">${esc(JSON.stringify(P, null, 2))}</pre>
      ${versionsAlgo().length ? `<p class="petit">${versionsAlgo().length} version(s) enregistrée(s).</p>` : ''}</div></details>
    </div>

    <div class="carte">
      <h2>Affichage</h2>
      <div class="segments" role="group" aria-label="Thème">${[['systeme', 'Comme le système'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, n]) => `<button type="button" data-theme-choix="${k}" aria-pressed="${store.meta('theme', 'systeme') === k}">${n}</button>`).join('')}</div>
      <label class="champ" style="max-width:360px"><span>Nom du foyer</span><input type="text" id="r-nom-foyer" value="${esc(f?.nom || '')}" maxlength="40"></label>
    </div>

    <div class="carte">
      <h2>Données d’exemple</h2>
      ${exemplesPresents() ? `<p class="petit">Des profils et repas fictifs sont chargés. Ils ne sont ni synchronisés ni exportés.</p><div class="rangee"><button class="btn btn-petit btn-danger" type="button" id="r-ex-suppr">Supprimer les données d’exemple</button></div>`
        : `<p class="petit discret">Charge deux profils fictifs et un mois de repas pour explorer l’application.</p><div class="rangee"><button class="btn btn-petit" type="button" id="r-ex-charger">Charger l’exemple</button></div>`}
    </div>

    <div class="carte">
      <h2>Zone sensible</h2>
      <p class="petit discret">Efface toutes les données de cet appareil. Si la synchronisation est active, les données du serveur ne sont pas touchées.</p>
      <div class="rangee"><button class="btn btn-petit btn-danger" type="button" id="r-raz">Effacer cet appareil</button></div>
    </div>

    <p class="petit discret">Carnet d’Assiette ${VERSION_APPLI} · données ${serveur.actif ? 'synchronisées via Supabase' : 'locales'} · aucune donnée envoyée à une IA sans action de ta part.</p>
  </section>`;

  const $ = s => el.querySelector(s);
  // --- Synchronisation
  $('#r-cfg')?.addEventListener('submit', async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
    try { await configurer({ type: 'supabase', url: v.url.trim().replace(/\/$/, ''), cle: v.cle.trim() }); toast('Serveur configuré : connecte-toi'); }
    catch (err) { toast('Impossible de charger le serveur : ' + err.message); }
    app.rerendre();
  });
  $('#r-oublier')?.addEventListener('click', async () => { await oublier(); await delier(); app.rerendre(); });
  $('#r-auth')?.addEventListener('submit', async e => {
    e.preventDefault(); const action = e.submitter?.dataset.action || 'connexion';
    const v = Object.fromEntries(new FormData(e.target));
    try {
      if (action === 'inscription') { const r = await serveur.inscription(v.email.trim(), v.mdp); if (r.confirmationRequise) { toast('Compte créé : confirme ton adresse depuis l’e-mail reçu, puis connecte-toi', { duree: 7000 }); return; } }
      else await serveur.connexion(v.email.trim(), v.mdp);
      if (await relier()) return;
    } catch (err) { toast(err.message.includes('Invalid login') ? 'E-mail ou mot de passe incorrect' : 'Échec : ' + err.message); }
    app.rerendre();
  });
  /** Relie l'appareil au foyer ; vrai si l'on a changé d'écran. */
  async function relier(distant = null) {
    const r = await connecterAuFoyer(distant);
    if (!r.fait) { rapprochement = r; return false; }
    rapprochement = null;
    if (r.recupere) {
      toast('Données du foyer récupérées sur cet appareil');
      if (store.all('profils').length) { app.naviguer('aujourdhui'); return true; }
    }
    return false;
  }
  $('#r-rapprocher')?.addEventListener('click', async () => { try { if (await relier()) return; } catch (e) { toast(e.message); } app.rerendre(); });
  el.querySelectorAll('[data-lier]').forEach(b => b.addEventListener('click', async () => {
    const choix = b.dataset.lier;
    if (choix === 'remplacer' && !await confirmer({ titre: 'Remplacer les données de cet appareil ?', texte: 'Les données locales seront effacées puis remplacées par celles du foyer sur le serveur.', bouton: 'Remplacer' })) return;
    b.disabled = true;
    try { await lier(choix, rapprochement.distant); rapprochement = null; toast('Appareil relié au foyer'); } catch (e) { toast('Échec : ' + e.message); }
    app.rerendre();
  }));
  $('#r-sync')?.addEventListener('click', async () => { await synchroniser(); app.rerendre(); });
  $('#r-deco')?.addEventListener('click', async () => { await serveur.deconnexion(); await delier(); rapprochement = null; app.rerendre(); });
  $('#r-rejoindre')?.addEventListener('submit', async e => {
    e.preventDefault(); const code = new FormData(e.target).get('code');
    try { const distant = await serveur.rejoindreFoyer(code); toast(`Tu as rejoint le foyer « ${distant.nom} »`); if (await relier(distant)) return; }
    catch (err) { toast('Code invalide ou expiré'); }
    app.rerendre();
  });
  // --- Export
  const exporter = async avecPhotos => {
    const exp = await exporterJSON({ avecPhotos });
    const ok = telecharger(`carnet-assiette-${today()}.json`, JSON.stringify(exp, null, 1));
    await marqueExport();
    toast(ok ? 'Export prêt : vérifie tes téléchargements' : 'Téléchargement bloqué : utilise « Afficher pour copier »');
    app.rerendre();
  };
  $('#r-export').addEventListener('click', () => exporter(false));
  $('#r-export-photos').addEventListener('click', () => exporter(true));
  $('#r-export-voir').addEventListener('click', async () => { apercuExport = JSON.stringify(await exporterJSON(), null, 1); app.rerendre(); });
  $('#r-apercu-copier')?.addEventListener('click', async () => { if (await copier(apercuExport, $('#r-apercu'))) await marqueExport(); });
  $('#r-csv').addEventListener('click', () => { const t = $('#r-csv-table').value; telecharger(`carnet-assiette-${t}-${today()}.csv`, exporterCSV(t), 'text/csv'); });
  $('#r-import').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    const afficher = h => { resultatImport = h; app.rerendre(); };
    try {
      const texte = file.name.endsWith('.gz') ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await file.text();
      const obj = JSON.parse(texte);
      const err = verifier(obj); if (err.length) { afficher(`<p class="petit" style="color:var(--crit)">${esc(err.join(' '))}</p>`); return; }
      const mode = $('#r-import-mode').value;
      if (mode === 'remplacer' && !await confirmer({ titre: 'Remplacer toutes les données ?', texte: 'Les données actuelles de cet appareil seront effacées avant l’import.', bouton: 'Remplacer' })) return;
      const r = await importer(obj, { mode });
      afficher(`<p class="petit"><b>Import terminé.</b> Vérifie que les nombres « Après » correspondent au fichier.</p><div class="tableau-wrap"><table><thead><tr><th>Données</th><th class="num">Dans le fichier</th><th class="num">Avant</th><th class="num">Après</th></tr></thead><tbody>${store.TABLES.map(t => `<tr><td>${esc(NOMS_TABLES[t])}</td><td class="num">${r.attendu[t] ?? 0}</td><td class="num">${r.avant[t]}</td><td class="num">${r.apres[t]}</td></tr>`).join('')}</tbody></table></div>`);
      toast('Import terminé');
    } catch (err) { afficher(`<p class="petit" style="color:var(--crit)">Fichier illisible : ${esc(err.message)}</p>`); }
  });
  // --- Santé
  $('#r-sante')?.addEventListener('click', async () => { try { santeServeur = await serveur.sante(); } catch (e) { toast('Le serveur ne répond pas : ' + e.message); } app.rerendre(); });
  // --- Affichage
  el.querySelectorAll('[data-theme-choix]').forEach(b => b.addEventListener('click', async () => { await store.setMeta('theme', b.dataset.themeChoix); appliquerTheme(); app.rerendre(); }));
  $('#r-nom-foyer').addEventListener('change', async e => { if (f && e.target.value.trim()) { await store.put('foyers', { ...f, nom: e.target.value.trim() }); toast('Nom du foyer enregistré'); } });
  // --- Exemples
  $('#r-ex-suppr')?.addEventListener('click', async () => { await supprimerExemples(); toast('Données d’exemple supprimées'); app.naviguer(store.all('profils').length ? 'aujourdhui' : 'accueil'); });
  $('#r-ex-charger')?.addEventListener('click', async () => { await chargerExemples(); toast('Exemple chargé'); app.naviguer('aujourdhui'); });
  // --- Remise à zéro
  $('#r-raz').addEventListener('click', async () => {
    if (!await confirmer({ titre: 'Effacer toutes les données de cet appareil ?', texte: 'Profils, repas, réglages et photos locales seront supprimés. Fais un export avant si tu n’as pas de synchronisation.', bouton: 'Tout effacer' })) return;
    await store.toutEffacer(); await oublier(); location.hash = '#accueil'; location.reload();
  });
}

function blocRapprochement(r) {
  if (r.cas === 'nouveau') return `<div class="bandeau"><div class="contenu"><b>Aucun foyer sur ce compte</b><span class="petit">Le foyer de cet appareil (${esc(r.local?.nom || '')}) va être créé sur le serveur, avec toutes ses données (hors exemples).</span>
    <div class="rangee"><button class="btn btn-petit btn-primaire" type="button" data-lier="creer">Créer le foyer sur le serveur</button></div></div></div>`;
  return `<div class="bandeau"><div class="contenu"><b>Ce compte appartient au foyer « ${esc(r.distant.nom)} »</b>
    <span class="petit">Cet appareil contient déjà des données. Que veux-tu en faire ?</span>
    <div class="rangee"><button class="btn btn-petit btn-primaire" type="button" data-lier="fusionner">Les ajouter au foyer</button><button class="btn btn-petit" type="button" data-lier="remplacer">Les remplacer par celles du foyer</button></div></div></div>`;
}
