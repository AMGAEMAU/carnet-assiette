# Format d'export — `suivi-alim/export`, version 1

Le fichier d'export est la sauvegarde complète d'un foyer. Il sert aussi de passerelle de migration
(Supabase → PocketBase ou tout autre outil) et de base pour des analyses a posteriori.
Il est produit par l'application (Réglages > Sauvegarde et export) et par `outils/sauvegarde.py`.

## Enveloppe

```json
{
  "format": "suivi-alim/export",
  "version_format": 1,
  "application": "Carnet d’Assiette",
  "version_application": "1.0.0",
  "exporte_le": "2026-11-12T14:00:00.000Z",
  "foyer_id": "uuid",
  "tables": { "profils": [ … ], "saisies": [ … ], … },
  "photos": { "uuid-de-la-photo": "data:image/webp;base64,…" }
}
```

`photos` n'est présent que pour un export « avec les photos ».

## Règles communes à toutes les tables

| Champ | Type | Rôle |
| --- | --- | --- |
| `id` | texte (UUID) | Identifiant généré par l'application, stable d'un hébergement à l'autre |
| `foyer_id` | UUID | Foyer de rattachement (absent de la table `foyers`) |
| `created_at`, `updated_at` | date ISO 8601 | Création et dernière modification, horloge de l'appareil |
| `deleted_at` | date ISO ou `null` | Suppression « douce » : l'enregistrement est conservé pour propager l'effacement |

Les dates de calendrier (`date`) sont au format `AAAA-MM-JJ`, les heures (`heure`) au format `HH:MM`, heure locale.

## Tables

| Table | Champs principaux |
| --- | --- |
| `foyers` | `nom`, `code_invitation` |
| `profils` | `nom`, `type` (`adulte_poids`, `adulte_equilibre`, `enfant`), `objectif` (`perdre`, `maintenir`, `prendre`, `equilibre`), `annee_naissance`, `sexe` (`h`, `f`, `null`), `taille_cm`, `activite_habituelle` (`faible`, `moderee`, `elevee`), `contraintes` (liste de textes), `couleur`, `partage`, `proprietaire` |
| `aliments` | `source` (`off`, `perso`), `code_barres`, `nom`, `famille`, `portion_g`, `kcal_100`, `proteines_100`, `glucides_100`, `sucres_100`, `lipides_100`, `ags_100`, `fibres_100`, `sel_100`, `nutriscore` (`a`–`e`), `nova` (1–4), `en_attente` |
| `saisies` | `profil_id`, `date`, `heure`, `moment` (`petit_dej`, `dejeuner`, `gouter`, `diner`, `encas`), `items` (liste, voir plus bas), `contexte`, `photo` (`{ id, chemin }`) |
| `repas_types` | `profil_id`, `nom`, `moment`, `items`, `utilisations` |
| `activites` | `profil_id`, `date`, `type`, `duree_min`, `intensite` (`legere`, `moderee`, `soutenue`), `pas` |
| `pesees` | `profil_id`, `date`, `poids_kg` |
| `params_algo` | `version`, `params` (même forme que `PARAMS_DEFAUT` dans `js/scoring.js`), `actif` |
| `modeles_ia` | `type`, `consigne`, `version` |
| `journal_ia` | `type`, `profil_ids`, `debut`, `fin`, `detail`, `contexte`, `algo_version`, `requete`, `reponse`, `bloc`, `statut`, `auteur` |
| `pistes` | `profil_id`, `horizon` (`court`, `moyen`, `long`), `titre`, `detail`, `statut` (`proposee`, `adoptee`, `faite`, `ecartee`), `source`, `journal_id` |

## Éléments d'une saisie (`items`)

```json
{ "type": "famille", "famille": "legumes", "nb": 2, "taille": "normal", "libelle": "haricots verts" }
{ "type": "aliment", "grammes": 125, "aliment": { "id": "…", "nom": "Yaourt nature", "famille": "laitiers", "kcal_100": 60, "nutriscore": "a", "nova": 1, … } }
{ "type": "boisson", "boisson": "eau", "contenant": "verre", "nb": 2 }
```

- `famille` : `legumes`, `fruits`, `feculents`, `pain`, `proteines`, `laitiers`, `fromage`, `gras`, `sucre`, `sale`, `plats`.
  Une unité correspond au repère de la main de la famille (poing, paume, pouce, poignée, pot, assiette) ; grammes de référence dans `js/data/referentiels.js`.
- `taille` : `peu` (× 0,5), `normal` (× 1), `beaucoup` (× 1,75).
- `aliment` est une copie figée de la fiche au moment de la saisie : la saisie reste lisible même si la fiche change ou disparaît.
- `boisson` : `eau`, `cafe_the`, `lait`, `jus`, `soda`, `zero`, `biere`, `vin`, `alcool_fort` ; `contenant` : `verre` (200 ml), `tasse` (150), `canette` (330), `verre_vin` (120), `dose` (40), `bouteille` (500).

## Contexte d'un repas (`contexte`, facultatif)

`faim`, `humeur`, `lieu`, `situation`, `apres` (valeurs listées dans `CONTEXTE`, `js/data/referentiels.js`) et `note` (texte libre).

## Correspondance avec Supabase

Côté serveur, chaque table garde quelques colonnes typées (`id`, `foyer_id`, `profil_id`, `date`, `type`, `proprietaire`, `partage`, `code_barres`, `auteur`, dates) et range le reste dans la colonne JSON `contenu`. L'export « déplie » `contenu` : le fichier ne dépend pas de l'hébergement.
