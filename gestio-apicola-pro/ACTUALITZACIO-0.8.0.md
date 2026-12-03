# Actualització 0.8.0 — Fase 6: treballadors i permisos

## Novetats

- **Mòdul «Treballadors»**: alta de perfils de les persones de l'explotació (nom, telèfon, rol, estat actiu o de baixa i observacions), edició completa amb control de concurrència per versió, eliminació lògica i restauració des de la paperera. El nom és únic entre els no eliminats: dues persones amb el mateix nom faria ambigua la traçabilitat.
- **Usuari actiu**: qui fa servir el dispositiu es tria al mateix mòdul o a Configuració (i es pot canviar o treure sempre). Des d'aleshores, totes les escriptures queden firmades: el registre guarda `createdBy`/`updatedBy` i cada entrada del registre de canvis porta l'autor. Sense usuari actiu, l'aplicació funciona exactament com abans de la Fase 6.
- **Rols i permisos**: propietari (tot), encarregat (tot excepte gestionar treballadors) i treballador de camp (revisions, incidències, tractaments, alimentació, collites i divisions; ni apiaris ni ruscos ni còpies). Els botons i formularis corresponents s'amaguen segons el rol actiu. La barra superior mostra sempre qui és l'usuari actiu.
- **Traçabilitat visible**: l'historial del rusc i el de l'apiari afegixen «— per {nom}» a cada canvi firmat, i la fitxa de cada treballador compta i llista els últims canvis que ha firmat (amb data i entitat).
- **Responsable de l'apiari**: el formulari substitueix el text lliure per un selector de treballadors; el nom del responsable es desa també com a text per compatibilitat amb versions anteriors, i els responsables antics amb text lliure es conserven com a opció «fora dels perfils».
- **Cerca global**: a més d'apiaris, ruscos, reines, tractaments i alimentacions, troba treballadors per nom, telèfon o observacions.
- Paperera i comprovació d'integritat actualitzades amb els treballadors i l'enllaç de responsable (un apiari amb un responsable inexistent es detecta com a problema informatiu).

## Un aclariment important

Els rols serveixen per a la **traçabilitat i l'ordre de treball**: decideixen quines accions mostra la interfície i qui firma cada registre. No són seguretat real: qui tingui accés al dispositiu pot llegir o modificar la base de dades local. El xifrat de les còpies per protegir-les arriba a la Fase 7.

## Dades i compatibilitat

- **Esquema v8**: taula nova `workers`, índex d'autoria (`authorId`) al registre de canvis i camp `responsibleWorkerId` a l'apiari. La migració v7 → v8 només completa l'enllaç dels apiaris existents amb `null`; cap altra dada es toca.
- **Còpies de seguretat**: inclouen els treballadors i el seu contingut complet. Les còpies anteriors a la v8 s'importen amb la taula de treballadors buida i els apiaris sense enllaç de responsable.
- Si es restaura una còpia sense els perfils, l'usuari actiu queda sense efecte (no es perd res: la selecció és del dispositiu, no de les dades).

## Compilació
```bash
npm ci
npm test
npm run build
npm run build:embedded
```

Per a la versió de prova en HTML únic: `dist-embedded/index.html` (base de dades de prova `gestio-apicola-pro-test-v08`).
