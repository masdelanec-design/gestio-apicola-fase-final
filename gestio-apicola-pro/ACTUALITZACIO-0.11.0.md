# Actualització 0.11.0 — Fase 9: informes i estadístiques

## Novetats

- Mòdul **Informes i estadístiques** (`/informes`), disponible des de «Més» i la navegació de Gestió.
- Inventari actual: apiaris, ruscos actius, nuclis actius, colònies mortes i venudes.
- Estat de força de les colònies actives: fortes, mitjanes, fluixes i en revisió.
- Activitat del període: revisions, incidències totals/obertes/resoltes, tractaments, alimentacions, collites i divisions.
- Producció agrupada per producte i unitat, per apiari i per any; evolució mensual de revisions, incidències i mel (kg).
- Incidències agrupades per tipus i detall de tots els registres que coincideixen amb els filtres.
- Filtres combinables per data inicial/final, apiari, treballador (incloent treballadors inactius que conserven autoria històrica) i tipus d'activitat.
- Exportació CSV amb BOM i separador `;`, llibre Excel `.xlsx` creat localment en format OOXML dins d'un ZIP, i vista d'impressió que permet guardar el detall i el resum com a PDF des del navegador.
- Les dades s'actualitzen reactivament quan canvia IndexedDB. El servei d'informes només llegeix dades i exclou registres eliminats lògicament.
- La descàrrega CSV/XLSX segueix la limitació de la plataforma: està habilitada al navegador web estàndard, però queda desactivada en la versió incrustada i Android fins al suport de fitxers de la fase 10. La impressió/PDF depén de les opcions del navegador.

## Criteris i limitacions de traçabilitat

- Les revisions i incidències són generals de l'apiari i s'atribueixen al `apiaryId` del registre. Les collites també es vinculen directament a l'apiari.
- Els tractaments i les alimentacions estan vinculats a un rusc, no a un apiari. Com que el model no guarda l'historial temporal dels trasllats, els informes els atribueixen a l'apiari actual del rusc i ho indiquen a la pantalla. No s'inventa una ubicació històrica.
- Les quantitats d'alimentació es desglossen per unitat; no se sumen kg i litres. La producció es desglossa per producte i unitat per evitar conversions no justificades.
- La comparativa anual agrupa per any natural, ja que el model no té un camp explícit de temporada apícola.
- Les estadístiques d'inventari i força representen l'estat actual; els filtres de dates afecten l'activitat i les collites, no reescriuen l'historial d'estats.
- La generació d'informes no modifica cap dada.

## Compatibilitat i dades

- **No hi ha migració d'esquema**: la base de dades continua a v9. La fase 9 no afegeix taules ni índexs.
- Les còpies completes, els intercanvis incrementals i les dades existents continuen sent compatibles.
- El mòdul funciona sense connexió i no incorpora dependències externes.
- Versió de l'aplicació: `0.11.0`.

## Compilació i proves

Executar en l'entorn de desenvolupament:

```bash
npm ci
npm test
npm run build
npm run build:embedded
```

S'han afegit proves del servei d'informes per comprovar inventari, exclusió de registres eliminats i filtres combinats. En la preparació d'aquest paquet no s'ha pogut completar `npm ci` perquè la instal·lació de dependències ha excedit el temps disponible; per tant, no es declara com a superada la suite completa ni la compilació. La sintaxi dels tres fitxers nous/modificats de codi i proves s'ha validat amb el compilador TypeScript en mode de transpilació.
