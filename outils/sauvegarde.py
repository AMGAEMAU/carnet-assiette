#!/usr/bin/env python3
"""
Sauvegarde nocturne du Carnet d'Assiette depuis Supabase.

Produit un fichier au MÊME format que l'export de l'application (suivi-alim/export),
donc réimportable tel quel dans l'appli (Réglages > Restaurer), sur Supabase comme sur PocketBase.

Aucune dépendance : Python 3.8+ suffit (fonctionne dans Home Assistant, sur un NAS, un Raspberry Pi…).
Les droits d'accès s'appliquent : utilise le compte d'un adulte du foyer. Les profils adultes
privés d'un autre membre ne sont pas visibles par ce compte (coche « visible par les autres adultes »
dans ces profils, ou lance une sauvegarde par compte).

Utilisation :
  python3 sauvegarde.py --config sauvegarde.ini
Fichier sauvegarde.ini :
  [supabase]
  url = https://xxxx.supabase.co
  cle = <clé publique anon>
  email = adresse@exemple.fr
  mot_de_passe = ********
  [sauvegarde]
  dossier = /config/carnet-assiette-sauvegardes
  garder_jours = 30
"""
import argparse, configparser, datetime as dt, gzip, json, os, sys, urllib.request, urllib.error

TABLES = ['foyers', 'profils', 'aliments', 'repas_types', 'saisies', 'activites', 'pesees',
          'params_algo', 'modeles_ia', 'journal_ia', 'pistes']


def requete(url, cle, jeton=None, donnees=None, entetes=None):
    h = {'apikey': cle, 'Content-Type': 'application/json'}
    if jeton:
        h['Authorization'] = 'Bearer ' + jeton
    h.update(entetes or {})
    corps = json.dumps(donnees).encode() if donnees is not None else None
    req = urllib.request.Request(url, data=corps, headers=h, method='POST' if corps else 'GET')
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


def depuis_ligne(ligne):
    """Même logique que js/server/supabase.js : les colonnes typées + le contenu JSON."""
    contenu = ligne.pop('contenu', None) or {}
    ligne.pop('srv_updated_at', None)
    return {**contenu, **ligne}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--config', required=True)
    a = ap.parse_args()
    c = configparser.ConfigParser(); c.read(a.config, encoding='utf-8')
    url, cle = c['supabase']['url'].rstrip('/'), c['supabase']['cle']
    dossier = c['sauvegarde'].get('dossier', './sauvegardes'); garder = c['sauvegarde'].getint('garder_jours', 30)

    jeton = requete(f'{url}/auth/v1/token?grant_type=password', cle,
                    donnees={'email': c['supabase']['email'], 'password': c['supabase']['mot_de_passe']})['access_token']

    tables, foyer = {}, None
    for t in TABLES:
        lignes, debut, pas = [], 0, 1000
        while True:
            lot = requete(f'{url}/rest/v1/{t}?select=*&order=id', cle, jeton, entetes={'Range': f'{debut}-{debut + pas - 1}'})
            lignes += lot
            if len(lot) < pas:
                break
            debut += pas
        tables[t] = [depuis_ligne(l) for l in lignes]
        if t == 'foyers' and lignes:
            foyer = lignes[0]['id']

    export = {'format': 'suivi-alim/export', 'version_format': 1, 'application': "Carnet d'Assiette",
              'version_application': 'sauvegarde-serveur', 'exporte_le': dt.datetime.now(dt.timezone.utc).isoformat(),
              'foyer_id': foyer, 'tables': tables}

    os.makedirs(dossier, exist_ok=True)
    nom = os.path.join(dossier, f"carnet-assiette-{dt.date.today().isoformat()}.json.gz")
    with gzip.open(nom, 'wt', encoding='utf-8') as f:
        json.dump(export, f, ensure_ascii=False)

    # Rotation : on garde les N derniers jours.
    limite = dt.date.today() - dt.timedelta(days=garder)
    for fichier in os.listdir(dossier):
        if fichier.startswith('carnet-assiette-') and fichier.endswith('.json.gz'):
            try:
                if dt.date.fromisoformat(fichier[16:26]) < limite:
                    os.remove(os.path.join(dossier, fichier))
            except ValueError:
                pass

    total = sum(len(v) for v in tables.values())
    print(f'Sauvegarde écrite : {nom} ({total} enregistrements)')


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        print('Erreur du serveur :', e.code, e.read().decode()[:300], file=sys.stderr); sys.exit(1)
    except Exception as e:
        print('Échec de la sauvegarde :', e, file=sys.stderr); sys.exit(1)
