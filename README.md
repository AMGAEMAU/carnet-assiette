# Carnet d'Assiette — V1

Application web familiale de suivi alimentaire : saisie en une dizaine de secondes (portions estimées avec la main), saisie précise (code-barres, Open Food Facts, grammes), tableau de bord avec scores et tendances, bilans jour / semaine / mois, et un Atelier IA qui prépare des requêtes à coller dans l'IA de ton choix.

Tout fonctionne d'abord sur l'appareil, même hors ligne. La synchronisation entre téléphone, ordinateur et membres du foyer passe par Supabase (offre gratuite), sans aucune étape de compilation : ce sont de simples fichiers à héberger.

## Essayer tout de suite, sans serveur

```bash
cd carnet-assiette
python3 -m http.server 8000
```

Ouvre <http://localhost:8000>, puis « Charger l'exemple » pour découvrir l'appli avec deux profils fictifs et un mois de repas. Sans serveur configuré, les données restent dans ce navigateur.

## Mise en service complète (environ 20 minutes)

### 1. Créer le projet Supabase

1. Crée un compte sur [supabase.com](https://supabase.com), puis **New project**. Choisis une **région en Europe** (Paris ou Francfort) et note le mot de passe de la base.
2. Ouvre **SQL Editor**, colle tout le contenu de `supabase/schema.sql`, puis **Run**. Le script crée les tables, les règles d'accès (RLS), le temps réel et l'espace privé des photos. Il peut être relancé sans risque.
3. Dans **Authentication > Sign In / Providers**, laisse **Email** activé. Si tu gardes la confirmation par e-mail, renseigne l'adresse de l'appli dans **Authentication > URL Configuration > Site URL** (étape 2 ci-dessous).
4. Dans **Project Settings > API Keys** (ou **API**), copie l'**URL du projet** et la **clé publique** (*anon* / *publishable*). Ne copie jamais la clé *service_role* / *secret* dans l'appli.

### 2. Héberger l'appli (gratuit, HTTPS inclus)

L'HTTPS est indispensable : la caméra (scan) et le fonctionnement hors ligne en ont besoin.

- **Cloudflare Pages** : *Workers & Pages > Create > Pages > Upload assets*, puis dépose le dossier `carnet-assiette`. Une adresse `https://…pages.dev` est attribuée.
- **ou GitHub Pages** : dépose le dossier dans un dépôt, puis *Settings > Pages > Deploy from a branch*, dossier racine.

### 3. Configurer l'appli

1. Ouvre l'adresse sur ton téléphone. Dans Chrome : menu ⋮ > **Ajouter à l'écran d'accueil** pour l'installer comme une appli.
2. **Réglages > Synchronisation** : colle l'URL et la clé publique, puis **Créer un compte**.
3. Choisis **Créer le foyer sur le serveur**. Les données déjà saisies sur l'appareil y partent (les données d'exemple restent locales).
4. Note le **code d'invitation** affiché. Un autre adulte crée son compte sur son appareil, puis utilise **Rejoindre un autre foyer avec un code**.
5. Sur l'ordinateur, ouvre la même adresse et connecte-toi avec le même compte : tout se synchronise en temps réel.

Les profils enfants sont visibles par tous les adultes du foyer. Un profil adulte est privé, sauf si la case « Visible par les autres adultes du foyer » est cochée.

## Sauvegardes

L'offre gratuite de Supabase ne sauvegarde pas automatiquement. Trois niveaux sont prévus :

| Niveau | Comment |
| --- | --- |
| Export à la demande | Réglages > Sauvegarde et export : JSON complet (avec ou sans photos), CSV par table. L'appli rappelle l'export après 7 jours. |
| Sauvegarde nocturne | `outils/sauvegarde.py` (Python seul, sans dépendance) produit un fichier au même format que l'export, compressé, avec rotation. |
| Copie hors de la maison | Dépose les sauvegardes dans un dossier synchronisé avec OneDrive, ou laisse les sauvegardes Home Assistant les emporter. |

Avec Home Assistant : suis `outils/home-assistant.yaml` (commande shell + automatisation à 3 h 17, notification en cas d'échec). Cette requête quotidienne évite aussi la **mise en pause** du projet gratuit après 7 jours sans activité.

Pour restaurer : Réglages > Restaurer ou importer, fichier `.json` ou `.json.gz`, en mode « ajouter » ou « remplacer ».

## Atelier IA

L'appli ne se connecte à aucune IA. Elle prépare une requête complète (cadre de prudence, données pseudonymisées, consigne, format de réponse attendu), que tu copies dans Claude ou une autre IA. Tu colles ensuite la réponse : elle est rangée dans le journal, et ses données structurées (pistes, vérification, proposition de réglages) sont reconnues. Rien n'est appliqué sans ta validation.

Conseil : dans ton projet Claude « Nutrition », ajoute `docs/FORMAT_EXPORT.md` aux documents du projet, pour que Claude comprenne les données sans explication.

## Ce qui tient dans l'offre gratuite

| Limite gratuite | Mesure prise |
| --- | --- |
| Base de 500 Mo | Saisies légères, fiches Open Food Facts réduites aux champs utiles |
| Fichiers 1 Go | Photos facultatives, compressées sur l'appareil (environ 100 Ko) |
| Trafic 5 Go / mois | Base locale : seules les modifications transitent |
| Pause après 7 jours d'inactivité | Usage quotidien ou sauvegarde nocturne ; l'appli continue hors ligne pendant une pause |
| Pas de sauvegarde automatique | Export, sauvegarde nocturne, copie OneDrive |

L'écran **Réglages > Santé de l'installation** affiche l'occupation du serveur.

## Compatibilité

- **Scan de code-barres par la caméra** : Chrome et Edge sur Android, Chrome sur macOS. Sur iPhone (Safari), la lecture par caméra n'est pas disponible : saisis les chiffres du code-barres, la fiche Open Food Facts est récupérée de la même façon.
- **Hors ligne** : l'appli et les saisies fonctionnent sans réseau ; un produit scanné hors ligne est complété au retour du réseau.

## Structure

```
index.html, manifest.webmanifest, sw.js   application installable, hors ligne
css/app.css                               thème clair et sombre
js/store.js                               base locale (IndexedDB)
js/server/adapter.js                      SEUL point de contact avec l'hébergement
js/server/supabase.js                     implémentation Supabase
js/sync.js                                synchronisation hors ligne d'abord + temps réel
js/scoring.js                             scores (fonctions pures, paramètres versionnés)
js/coach.js, js/bilans.js                 mot du coach, suggestions, bilans
js/ia.js                                  préparation des requêtes et lecture des réponses
js/export.js                              export / import (format pivot)
js/off.js, js/scan.js, js/photo.js        Open Food Facts, code-barres, compression photo
js/views/*.js                             écrans
js/data/*.js                              référentiels, aliments courants, données d'exemple
supabase/schema.sql                       tables, RLS, temps réel, stockage photos
outils/                                   sauvegarde nocturne, automatisation Home Assistant
docs/FORMAT_EXPORT.md                     description du format d'export
```

## Migrer plus tard vers PocketBase

1. Installer PocketBase et créer les collections (mêmes noms de tables : colonnes typées + champ JSON `contenu`).
2. Écrire `js/server/pocketbase.js` avec les fonctions du contrat décrit en tête de `js/server/adapter.js`, et l'activer dans `initialiser()`.
3. Exporter depuis l'appli (Supabase), importer sur un appareil relié à PocketBase, vérifier les volumes affichés par l'import.

Les scores, bilans et requêtes IA sont calculés dans l'appli : ils restent identiques.

## Mettre à jour l'appli

Après une modification des fichiers, change la constante `VERSION` en tête de `sw.js` : les appareils chargent la nouvelle version au lancement suivant.

## Prochaines versions

- **V2** : notifications (saisie manquante, pesée, rééquilibrage), application des réglages d'algorithme proposés par l'IA avec comparaison avant/après, photo d'assiette et menus familiaux dans l'Atelier IA.
- **V3** : données de la montre via Samsung Health et Health Connect (petite passerelle Android).

Les estimations « à la main » donnent des tendances, pas des mesures exactes. Pour un objectif de poids, le rythme visé gagne à être validé avec un médecin.
