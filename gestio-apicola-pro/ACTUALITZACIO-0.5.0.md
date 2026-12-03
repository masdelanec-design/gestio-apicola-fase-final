# Actualització 0.5.0 — Fase 4 millorada: seguiment general d'apiaris

## Canvi funcional

Les revisions i les incidències pertanyen ara a l'apiari, no a un rusc individual.

### Revisions generals
- Apiari i data de visita.
- Treballs realitzats.
- Observacions generals de l'emplaçament.
- Pròxima visita prevista.

### Incidències generals
- Apiari, data, tipus i gravetat.
- Títol i descripció.
- Actuació realitzada.
- Estat de resolució i historial dels canvis d'estat.

### Organització
- La fitxa de cada apiari mostra el resum i els últims registres.
- Les fitxes individuals dels ruscos ja no mostren revisions ni incidències generals.
- Els camps específics de colònia de les revisions antigues es conserven com a informació històrica dins de les observacions.
- Les incidències antigues s'assignen a l'apiari del rusc i conserven el tipus anterior en la descripció quan cal.

## Migració i protecció de dades

La base de dades passa de l'esquema v4 a l'esquema v5.

- Els registres v4 es converteixen durant la migració.
- Els registres antics sense apiari assignable no s'esborren: queden com a històrics sense apiari.
- Les còpies de seguretat d'esquemes anteriors es converteixen en importar-les.
- La compilació embedded de prova utilitza una base de dades independent (`gestio-apicola-pro-test-v05`).
- La compilació embedded de producció utilitza la base de dades estable (`gestio-apicola-pro`).

**Abans d'utilitzar la compilació de producció, exporta una còpia de seguretat des de Configuració.**

## Compilació local

```bash
npm ci
npm run build:embedded
```

Això genera l'HTML de prova a `dist-embedded/index.html`.

Quan la prova estiga validada:

```bash
npm run build:embedded:release
```

Això genera l'HTML de producció al mateix directori.
