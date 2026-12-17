// Implémentation Supabase de l'adaptateur serveur.
// Chaque table a quelques colonnes typées (utiles aux droits d'accès et aux requêtes)
// et une colonne « contenu » (JSON) pour le reste : le schéma reste simple et portable.

const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

/** Colonnes typées par table ; tout le reste va dans « contenu ». */
export const COLONNES = {
  foyers: ['id', 'nom', 'code_invitation', 'created_at', 'updated_at', 'deleted_at'],
  profils: ['id', 'foyer_id', 'type', 'proprietaire', 'partage', 'created_at', 'updated_at', 'deleted_at'],
  aliments: ['id', 'foyer_id', 'code_barres', 'created_at', 'updated_at', 'deleted_at'],
  repas_types: ['id', 'foyer_id', 'profil_id', 'created_at', 'updated_at', 'deleted_at'],
  saisies: ['id', 'foyer_id', 'profil_id', 'date', 'created_at', 'updated_at', 'deleted_at'],
  activites: ['id', 'foyer_id', 'profil_id', 'date', 'created_at', 'updated_at', 'deleted_at'],
  pesees: ['id', 'foyer_id', 'profil_id', 'date', 'created_at', 'updated_at', 'deleted_at'],
  params_algo: ['id', 'foyer_id', 'created_at', 'updated_at', 'deleted_at'],
  modeles_ia: ['id', 'foyer_id', 'created_at', 'updated_at', 'deleted_at'],
  journal_ia: ['id', 'foyer_id', 'auteur', 'created_at', 'updated_at', 'deleted_at'],
  pistes: ['id', 'foyer_id', 'profil_id', 'created_at', 'updated_at', 'deleted_at'],
};
const LOCAUX = ['_dirty', '_photo_locale', 'srv_updated_at', 'contenu'];

export function versLigne(table, rec) {
  const cols = COLONNES[table]; const ligne = {}; const contenu = {};
  for (const [k, v] of Object.entries(rec)) {
    if (LOCAUX.includes(k)) continue;
    if (cols.includes(k)) ligne[k] = v ?? null; else contenu[k] = v;
  }
  for (const c of cols) if (!(c in ligne)) ligne[c] = null;
  if (table !== 'foyers') ligne.contenu = contenu;
  return ligne;
}
export function depuisLigne(table, ligne) {
  const { contenu, srv_updated_at, ...cols } = ligne;
  return { ...(contenu || {}), ...cols };
}

export async function creer(cfg) {
  const { createClient } = await import(SDK);
  const sb = createClient(cfg.url, cfg.cle, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'carnet-assiette-auth' } });
  let session = (await sb.auth.getSession()).data.session;
  sb.auth.onAuthStateChange((_e, s) => { session = s; });
  const uid = () => session?.user?.id;
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  return {
    session: () => session ? { userId: session.user.id, email: session.user.email } : null,
    async inscription(email, mdp) {
      const d = ok(await sb.auth.signUp({ email, password: mdp }));
      session = d.session; return { userId: d.user?.id, email, confirmationRequise: !d.session };
    },
    async connexion(email, mdp) { const d = ok(await sb.auth.signInWithPassword({ email, password: mdp })); session = d.session; return { userId: d.user.id, email }; },
    async deconnexion() { await sb.auth.signOut(); session = null; },

    async monFoyer() {
      const d = ok(await sb.from('membres').select('foyer_id, foyers(id, nom, code_invitation)').eq('user_id', uid()).limit(1).maybeSingle());
      return d?.foyers || null;
    },
    async creerFoyer({ id, nom }) { return ok(await sb.rpc('creer_foyer', { p_id: id, p_nom: nom })); },
    async rejoindreFoyer(code) { return ok(await sb.rpc('rejoindre_foyer', { p_code: code.trim().toUpperCase() })); },

    async envoyer(table, recs) {
      if (!recs.length) return [];
      const lignes = recs.map(r => versLigne(table, r));
      if (table === 'foyers') {
        for (const l of lignes) ok(await sb.from('foyers').update({ nom: l.nom, updated_at: l.updated_at, deleted_at: l.deleted_at }).eq('id', l.id));
        return recs;
      }
      for (let i = 0; i < lignes.length; i += 200) ok(await sb.from(table).upsert(lignes.slice(i, i + 200), { onConflict: 'id' }));
      return recs;
    },

    async recevoir(table, depuis) {
      const out = []; let curseur = depuis || '1970-01-01T00:00:00Z';
      // Marge de 30 s : rattrape une écriture validée juste après la précédente lecture (l'application est idempotente).
      let borne = depuis ? new Date(Date.parse(depuis) - 30000).toISOString() : curseur;
      for (let tour = 0; tour < 50; tour++) {
        const d = ok(await sb.from(table).select('*').gte('srv_updated_at', borne).order('srv_updated_at').limit(1000));
        out.push(...d);
        const dernier = d[d.length - 1]?.srv_updated_at;
        if (d.length < 1000 || !dernier || dernier === borne) { if (dernier) curseur = dernier; break; }
        curseur = borne = dernier;
      }
      return { lignes: out.map(l => depuisLigne(table, l)), curseur };
    },

    abonner(foyerId, rappel) {
      const canal = sb.channel('foyer-' + foyerId);
      for (const t of Object.keys(COLONNES)) {
        canal.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: t === 'foyers' ? `id=eq.${foyerId}` : `foyer_id=eq.${foyerId}` }, () => rappel(t));
      }
      canal.subscribe();
      return () => sb.removeChannel(canal);
    },

    async envoyerPhoto(chemin, blob) { ok(await sb.storage.from('photos').upload(chemin, blob, { upsert: true, contentType: blob.type || 'image/webp' })); return chemin; },
    async lirePhoto(chemin) { return ok(await sb.storage.from('photos').download(chemin)); },

    async sante() {
      const d = ok(await sb.rpc('sante_installation'));
      return { ...d, limites: { base_octets: 500 * 1024 ** 2, fichiers_octets: 1024 ** 3 } };
    },
  };
}
