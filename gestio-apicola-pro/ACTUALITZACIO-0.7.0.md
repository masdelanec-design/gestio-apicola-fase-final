# Actualització 0.7.0 — Fase 5.2

## Novetats
- Nou mòdul **Tractaments**: registre sanitari per rusc amb producte, contra què s'aplica, via (sublimació, degoteig, tires, polsvorització), dosi, data d'aplicació i de finalització, i dies de retirada.
- Tractaments a **tot l'apiari de cop**: es crea un registre per cada rusc actiu dins d'una sola transacció; si un falla, no se'n desa cap.
- Nou mòdul **Alimentació**: síropa, fondant o pasta de pol·len amb quantitat i unitat, per rusc o per a tot l'apiari.
- Nou mòdul **Reproducció i nuclis**: les divisions poden **crear el rusc o nucli de destinació en el mateix moment**, tot dins d'UNA transacció (o es guarda tot o no es guarda res). La destinació es pot emplenar amb quadres de cria i l'origen de la reina.
- Llistat de **nuclis actius** amb **promoció a rusc** conservant identificador i historial.
- Nou mòdul **Collites**: mel, cera, pol·len, pròpolis o gelea reial per apiari, amb **total acumulat** per producte i unitat.
- Tots els registres nous s'editen, van a la paperera i es restauren, igual que apiaris, ruscos i reines.
- La fitxa del rusc enllaça directament amb els tractaments, l'alimentació i les divisions d'aquell rusc.

## Dades i compatibilitat
- Base de dades actualitzada de v6 a v7: s'afegeixen les taules de tractaments, alimentacions, collites i divisions.
- Les dades existents d'apiaris, ruscos, reines, revisions i incidències **no es modifiquen**.
- Les còpies de seguretat ara inclouen les 4 taules noves i el seu historial. Les còpies anteriors a v7 **continuen sent importables**: hi constaran amb les taules noves buides.
- La comprovació d'integritat revisa també els registres nous i mostra els comptatges actualitzats a Configuració.
- La compilació de prova utilitza `gestio-apicola-pro-test-v07`.
- La compilació de producció manté `gestio-apicola-pro` i executa la migració v7 en obrir-se.

## Compilació
```bash
npm ci
npm test
npm run build
npm run build:embedded
```

Per a la versió de prova en HTML únic:
`dist-embedded/index.html`

Abans de generar o obrir la compilació de producció amb dades reals, exporta una còpia de seguretat des de Configuració.
