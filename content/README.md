# Contenu

| Fichier | Jeu | Contenu |
| --- | --- | --- |
| `quiz.json` | Quiz | Questions à choix, par catégorie et niveau ; certaines ont des `clues` (variante « indices progressifs ») |
| `famille-en-or.json` | Une famille en or | Questions de sondage : réponses, points (part estimée sur 100) et variantes acceptées |

## Niveaux

Chaque question a un `difficulty` : `facile`, `moyen` ou `difficile`. Au lancement d’une partie, les questions du niveau choisi sont tirées en premier ; s’il n’y en a pas assez, la partie se complète avec le niveau voisin.

## Statut de relecture

| `review.status` | Effet |
| --- | --- |
| `approved` | Validé. Contenu religieux : validé par la CIMG (`reviewedBy: "CIMG"`) |
| `proposed` | Ajout récent, jouable, à relire quand l’occasion se présente |
| `rejected` | Retiré du jeu sans être supprimé du fichier |

Le contenu religieux d’origine (15 questions de sondage et 8 hadiths) est validé. Les hadiths sont tirés de Sahih al-Bukhari et Sahih Muslim, avec le texte arabe, la traduction française et le lien sunnah.com.

Questions religieuses ajoutées depuis, à relire quand l’occasion se présente : catégorie `islam` du quiz (questions de base, sans texte de hadith) et, pour Une famille en or, `ff-religion-16` à `ff-religion-19`.

## Ajouter une question

- **Quiz** : la bonne réponse est l’index `correct` dans `choices` ; 2 à 4 choix distincts ; intitulé de 70 caractères au plus, facile à lire à voix haute.
- **Une famille en or** : les points totalisent 100 ; `variants` liste les autres formulations acceptées (les fautes de frappe légères sont tolérées automatiquement).

Lancer `npm test` après chaque modification.
