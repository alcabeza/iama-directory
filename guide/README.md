# Guides utilisateur ES et IT

Les guides espagnol et italien sont produits à partir du guide portugais (`guides/<nom>-pt.pdf` sur le CDN des guides) :
le texte est remplacé en place, avec la même mise en page et les mêmes captures.

```
python3 extract.py <nom>-pt.pdf units.json          # unités de texte du guide PT
python3 apply.py <nom>-pt.pdf units.json <nom>-es.json <nom>-es.pdf
```

Les fichiers `<nom>-es.json` et `<nom>-it.json` contiennent la traduction de chaque unité (identifiant → HTML ; `""` efface
une ligne recollée au bloc précédent ; `_delete_pages` supprime une page devenue vide). Après une mise à jour du guide PT,
relancer `extract.py` puis vérifier que les identifiants n'ont pas changé. Publier ensuite dans `guides/` du bucket des
guides et invalider la distribution CloudFront.
