# Actualització 0.6.0 — Fase 5.1

## Novetats
- Nou mòdul **Gestió de reines**.
- Registre de marcatge/identificació, data d'introducció, procedència, línia genètica, qualitat de posta i observacions.
- Historial de reines per rusc.
- Estats: activa, substituïda, perduda i morta.
- Una sola reina activa per rusc. Per introduir-ne una de nova, primer cal tancar l'estat de l'anterior.
- Accés directe a les reines des de la fitxa de cada rusc.

## Dades i compatibilitat
- Base de dades actualitzada de v5 a v6.
- Les dades existents d'apiaris, ruscos, revisions i incidències no es modifiquen.
- Les còpies de seguretat ara inclouen les reines i les restauracions recuperen també el seu historial.
- Les còpies anteriors a v6 continuen sent importables; simplement no contenen registres de reines.
- La compilació de prova utilitza `gestio-apicola-pro-test-v06`.
- La compilació de producció manté `gestio-apicola-pro` i executa la migració v6 en obrir-se.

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
