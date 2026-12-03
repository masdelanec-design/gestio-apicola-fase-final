# GESTIÓ APÍCOLA PRO — VERSIÓ 0.12.0

Color de la reina visible a ruscos i nuclis, i historial d'activitat a la part superior de la fitxa del rusc.

## 1. Anàlisi prèvia (noms reals del projecte)

| Concepte del requeriment | Implementació real trobada |
|---|---|
| Rusc i nucli | Una sola entitat `Hive` (taula `hives`) amb `kind: 'hive' \| 'nucleus'`. La fitxa és `HiveDetailPage` (`/ruscos/:id`) per a tots dos; el llistat general és `HivesPage` (`/ruscos`, amb filtre «Tipus» per veure només nuclis) i la fitxa de l'apiari (`ApiaryDetailPage`) llista els ruscos i nuclis de l'apiari. |
| Reina | `Queen` (taula `queens`) amb `hiveId`, `identifier`, `introducedOn`, `status: active \| superseded \| lost \| dead`, sense camp de color a la v0.11.0 (el color només s'escrivia en text lliure dins de l'identificador, p. ex. «Blau-26»). |
| Vinculació reina ↔ rusc | `Queen.hiveId`. El repositori ja garanteix **una sola reina activa per rusc** (`checkWrite` a `data/repositories.ts`), i la comprovació d'integritat i la restauració de còpies ho tornen a verificar. |
| Historial | Registre de canvis (`changeLog`) a cada escriptura del repositori, reconstruït per `buildHistory` (`domain/history.ts`). `catalogService.hiveHistory(id)` reunia els canvis del rusc i dels seus registres vinculats (reines, tractaments, alimentacions, divisions, fotografies). |
| Revisions i incidències | `ApiaryInspection` i `ApiaryIncident`: **generals de l'apiari** des de l'esquema v5 (els antics registres de rusc es van convertir en registres d'apiari). No tenen `hiveId`. |
| Alimentació d'apiari | `husbandry.createFeedingsForApiary` crea una alimentació per rusc actiu (comportament existent, no modificat). |
| Tractaments | `Treatment.hiveId`, amb `appliedOn`. |
| Divisions | `Reproduction` (`sourceHiveId` → `destinationHiveId`, `performedOn`). |

## 2. Canvis implementats

### 2.1 Color de la reina
- Camp nou **`Queen.color: QueenColor`** (`'white' | 'yellow' | 'red' | 'green' | 'blue' | 'none'`), amb etiquetes en català (`QUEEN_COLOR_LABELS`). Es tria al formulari de registre i d'edició de «Gestió de reines» («Color de marcatge»).
- Component nou **`QueenColorDot`**: cercle de color amb els valors hex reals (blanc `#FFFFFF`, groc `#FFFF00`, roig `#FF0000`, verd `#008000`, blau `#0000FF`), **contorn** (més marcat als colors clars), `role="img"` + `aria-label` i `title` «Reina de color …» i etiqueta textual: el color mai no és l'única informació.
- L'indicador surt a: llistat general de ruscos/nuclis, llistat de ruscos i nuclis de la fitxa de l'apiari, fitxa del rusc o nucli («Estat i reina» i «Informació de la reina») i llistat de «Gestió de reines».
- **Vinculació real**: totes les pantalles llegeixen la reina activa de la base de dades (`catalogService.getActiveQueen` / `activeQueensByHive`, consultes reactives amb `useLiveQuery`). Per això, el color apareix en registrar la reina, canvia a tot arreu en editar-lo, segueix la reina si es trasllada i desapareix si la reina deixa de ser activa (substituïda, perduda, morta) o s'envia a la paperera. Sense reina activa, no hi ha cap indicador («Sense reina activa»).
- **Trasllat de la reina**: l'edició de la reina té el camp «Rusc o nucli». En canviar-lo, la reina passa al rusc/nucli triat; el repositori continua rebutjant el trasllat si el destí ja té una reina activa.
- No es guarda cap color fora del registre de la reina: no hi ha duplicats ni colors «de la interfície».

### 2.2 Historial d'activitat a la fitxa del rusc
- Nou ordre de la fitxa: (1) identificació (capçalera i accions), (2) **Estat i reina** (estat, força i indicador de la reina), (3) **Historial d'activitat**, (4) Fitxa (dades generals), (5) Informació de la reina, (6) Població i fortalesa, (7) Fotografies. No s'ha eliminat cap dada ni cap opció de gestió.
- Component nou **`ActivityTimeline`**: línia temporal amb icona i etiqueta per tipus (rusc, reina, tractament, alimentació, divisió, fotografia), data, descripció, resum del registre i autoria. Es pot desplaçar dins del seu requadre i carrega 50 elements cada vegada («Mostra'n més»).
- Servei nou **`catalogService.hiveActivity(id)`**: fa servir el mateix historial del rusc (sense inventar ni duplicar esdeveniments) i hi afegeix la **data de realització** (`appliedOn`, `fedOn`, `introducedOn`, `performedOn`, `capturedOn`, `registeredOn`) i un resum (producte i dosi, tipus i quantitat, marcatge, color i estat de la reina, quadres de cria…). Ordena de més recent a més antiga per data de realització i, a igualtat de dia, per la marca temporal del registre (`buildActivity`, funció pura a `domain/history.ts`).
- Missatge sense activitat: «Encara no hi ha activitats registrades.»
- **Coherència rusc/nucli/apiari**: les revisions i incidències generals d'apiari no s'assignen a cap rusc; la fitxa del rusc ho indica i enllaça la fitxa de l'apiari, on es continuen consultant. Les divisions surten al rusc d'origen i al de destinació (és el mateix esdeveniment, una vegada a cada fitxa).

### 2.3 Darreres actuacions de cada apiari
- El llistat **Apiaris** mostra, a més dels ruscos i nuclis, l'**últim tractament** (producte, patologia i data), l'**última alimentació** (tipus d'aliment i data) i l'**última visita** (data de la darrera revisió general de l'apiari). Si el tractament o l'alimentació es van aplicar a diversos ruscos el mateix dia (p. ex. a tot l'apiari), s'indica quants. Sense registres: «Cap tractament registrat», «Cap alimentació registrada», «Cap visita registrada».
- La fitxa de l'apiari mostra les mateixes dades a «Dades».
- Servei nou `catalogService.latestActivityByApiary()` (només lectura; consulta reactiva: s'actualitza en registrar una actuació). Exclou registres i ruscos de la paperera. A igualtat de data, guanya el registre creat més tard.
- Els tractaments i les alimentacions són de rusc: s'atribueixen a l'apiari on és **ara** el rusc (mateix criteri que els informes, perquè el model no guarda l'historial de trasllats). La «visita» és la revisió general d'apiari (`inspections`).

### 2.4 Llistat de ruscos: divisions i observacions
- Al costat de «Rusc · Finca» (i de l'indicador de la reina), cada rusc o nucli indica les **divisions**: «Dividit el 15 d’abr. 2026 → N-1» (o «Dividit 2 vegades, l’última …») si se n'han fet a partir d'ell, i «Prové de la divisió de R-1 (15 d’abr. 2026)» si ha rebut una divisió. Les divisions a la paperera no compten. Servei `catalogService.divisionsByHive()` (només lectura, reactiu).
- Les **observacions** del rusc es mostren a sota («Observacions: …»), retallades a dues línies; el text complet surt en passar-hi per sobre. Sense observacions no es mostra res.

### 2.5 Ubicació de l'apiari: GPS més precís
Una aplicació web no pot anar més enllà del xip GPS del mòbil, però sí que pot aprofitar-lo millor. Abans es feia **una sola lectura** i s'acceptava una posició guardada de fins a 30 s abans, que sovint era la ubicació aproximada per xarxa (wifi o antena), amb errors de centenars de metres.
- **Captura precisa** (botó «Capturar la ubicació amb el GPS»): el GPS queda escoltant (`watchPosition`, alta precisió, `maximumAge: 0`, és a dir, sense posicions guardades). Es mostra **en directe** la precisió (±m, amb la qualitat excel·lent / bona / acceptable / baixa), les lectures rebudes i el temps.
  - Les lectures molt pitjors que la millor obtinguda (per exemple, les de xarxa) **es descarten**. Amb la resta es calcula una **mitjana ponderada** (cada lectura pesa 1/precisió²).
  - La captura acaba sola quan té **5 lectures a ±5 m o millor**, o als **90 s** amb la millor posició aconseguida. També es pot acabar abans («Fer servir aquesta ubicació») o cancel·lar-la sense tocar els camps.
  - La precisió declarada és la de la millor lectura (estimació prudent). Si el resultat és pitjor de ±50 m, s'avisa que probablement és ubicació per xarxa i es recomana activar la «ubicació precisa» i sortir a cel obert.
- **Coordenades d'una altra aplicació de GPS** («Enganxar coordenades d'una altra aplicació de GPS»): s'hi pot enganxar el que copien les aplicacions més habituals, i s'omplen la latitud i la longitud:
  - enllaços de **Google Maps** (`@lat,lon`, `?q=`, `query=`, `ll=`, `daddr=`, `!3d…!4d…`);
  - URI `geo:` (Organic Maps, OsmAnd, la funció «compartir ubicació» d'Android);
  - graus, minuts i segons (`41°23'6.4"N 2°10'24.2"E`, amb N/S/E/W/O), graus i minuts decimals;
  - parells decimals (`41.3851, 2.1734` o `41,3851; 2,1734`).
  Si el text no es reconeix, s'avisa i no es toca res.
- **Aplicacions recomanades per a la màxima precisió**: *GPS Status & Toolbox* (mostra els satèl·lits i la precisió real, i permet copiar les coordenades), *Organic Maps* o *OsmAnd* (funcionen sense connexió i comparteixen `geo:`), i *Google Maps* (mantenir premut el punt → copiar coordenades).
- Sense dependències noves ni canvis d'esquema. Codi: `src/domain/gpsCapture.ts` (mitjana, qualitat i lectura de coordenades), `src/platform/geolocation.ts` (`watchPrecisePosition`) i `src/features/apiaries/GpsCapture.tsx`.

## 3. Esquema de dades i migració
- **No cal migració ni canvi de versió de l'esquema**: `color` és un camp nou **no indexat** dins de la taula `queens`; Dexie no requereix canviar l'esquema (continua a v9).
- **Compatibilitat amb dades antigues**: les reines guardades amb la v0.11.0 (o restaurades d'una còpia antiga) no tenen `color`. No es reescriuen: en llegir-les es tracten com a «sense color» (`normalizeQueenColor` / `withQueenColor`), i el component també és robust davant valors desconeguts. La validació accepta el camp absent i rebutja colors desconeguts.
- Les còpies de seguretat i els fitxers d'intercanvi inclouen el color sense cap canvi de format; les còpies de la v0.11.0 es restauren igual (provat).

## 4. Proves executades (resultats reals)
- `npm run typecheck`: sense errors.
- `npm test`: **43 fitxers, 253 proves superades** (206 de la v0.11.0 + 47 noves), sense avisos a la consola.
- `npm run build`: correcte (PWA, 21 entrades precarregades). Avís existent de mida del fragment JS (> 500 kB), no bloquejant.
- `npm run build:embedded`: correcte (`dist-embedded/index.html`).

Proves noves:
- `src/domain/gpsCapture.test.ts` i `src/features/apiaries/gpsCapture.ui.test.tsx`: mitjana ponderada i descart de lectures de xarxa, qualitat de la precisió, criteri de final; lectura de coordenades de Google Maps, `geo:`, graus-minuts-segons i decimals amb coma, i rebuig de textos no vàlids o fora de rang; a la interfície, GPS simulat (lectura de xarxa i després 5 lectures a ±4 m → acaba sola, omple els camps i es desa), final anticipat amb avís de precisió baixa, cancel·lació sense tocar els camps, límit de 90 s amb rellotge simulat, enganxar un enllaç i dispositiu sense GPS.
- `src/services/hiveDivisions.test.ts` i `src/features/hives/hivesList.ui.test.tsx`: divisions com a origen (una i diverses) i com a destí (nucli nou i rusc existent), paperera exclosa, apostrofació de la data; observacions al llistat, buides no es mostren i s'actualitzen soles.
- `src/services/apiaryLatest.test.ts` i `src/features/apiaries/apiaries.ui.test.tsx`: darrer tractament, alimentació i visita per apiari; tractament i alimentació de tot l'apiari (recompte de ruscos); sense barrejar apiaris; paperera exclosa; desempat per creació; trasllat del rusc; textos «Cap … registrat»; actualització automàtica del llistat; fitxa de l'apiari.
- `src/features/hives/hiveDetail.ui.test.tsx` (interfície completa): reina blava → indicador a la fitxa, al llistat de ruscos i a l'apiari; canvi a groc a tots els llocs; trasllat a un altre rusc (desapareix de l'anterior i apareix al nou); substituïda → sense indicador; el mateix cicle amb un nucli (inclou contorn del blanc i reina morta); rusc sense reina; ordre de les seccions i historial amb les dades reals, sense activitats d'altres ruscos ni revisions d'apiari.
- `src/services/hiveActivity.test.ts`: revisió i incidència (generals d'apiari, no apareixen al rusc), alimentació, tractament, registre i canvi de reina; ordre cronològic i desempat per marca temporal; cap activitat d'un altre rusc; edició (data i dosi actualitzades, canvi anotat) i eliminació (desapareix dels registres vigents i l'historial anota l'enviament a la paperera una sola vegada); **tancar i tornar a obrir la base de dades** conserva historial i colors; trasllat rusc → nucli; dues reines actives rebutjades; dades antigues sense color.
- `src/domain/history.test.ts`, `src/domain/validation.test.ts`, `src/services/catalogService.test.ts`, `src/data/backup.test.ts`: ordenació de l'activitat, normalització del color, validació, reina activa per rusc, color a l'historial i viatge del color dins la còpia (també des d'una còpia de la v0.11.0).
- Regressió: la resta de la suite (CRUD d'apiaris, ruscos, nuclis i reines; revisions, incidències i alimentació d'apiari; divisions i trasllats; còpies, restauració, intercanvi; navegació i interfície) continua superada.

Les proves s'executen amb IndexedDB simulada (`fake-indexeddb`), jsdom i un GPS simulat. No s'ha fet una prova manual en un navegador o mòbil real des d'aquest entorn (la precisió real depèn del mòbil i del lloc).

## 5. Problemes pendents i notes
- **APK**: no s'ha generat. L'entorn no té Java ni l'SDK d'Android (i no té accés als servidors de Google per instal·lar-los). El projecte ja inclou `capacitor.config.ts`: `npm run build && npx cap add android && npx cap sync`, i després Android Studio/Gradle.
- **Eliminar una activitat**: el registre va a la paperera (es pot restaurar) i deixa de constar com a vigent; l'historial, que és un registre d'auditoria, conserva l'alta i hi afegeix «Enviat a la paperera» (comportament existent del projecte, ara provat).
- **Historial d'una reina traslladada**: els esdeveniments de la reina es mostren al rusc on es troba ara (el model no guarda l'historial temporal del vincle reina-rusc). El trasllat queda anotat a l'historial de la reina.
- El model no té camps de cria i reserves per rusc (les revisions són d'apiari): la secció «Cria i reserves» no s'ha creat per no inventar dades.
- **Vulnerabilitats de dependències resoltes (0 vulnerabilitats a `npm audit`)**. Totes eren d'eines de desenvolupament, no del codi que s'executa al navegador:
  - `cross-spawn` 7.0.6 → 7.1.2 (crítica; via `@capacitor/cli` i `workbox-build`), amb `npm audit fix`.
  - `tar` 7.5.23 → 8.1.0 (alta; via `@capacitor/cli`), amb `overrides` a `package.json`. Capacitor només en fa servir `tar.extract({ file, cwd })`, que no canvia a la v8. Provat amb `npx cap add android` en una còpia temporal: la plantilla Android s'extreu i els fitxers web es copien correctament. **`tar` 8 requereix Node.js 22 o superior** per a les ordres de Capacitor (`npx cap …`).
  - `glob` 11.1.0 → 14.0.7 i `minimatch` 10.2.6 → 11.0.9 (moderades; via `vite-plugin-pwa` → `workbox-build`), amb `overrides`. Workbox només en fa servir `globSync(pattern, opcions)`. El service worker generat precarrega els mateixos 21 fitxers. Desapareix també l'avís «npm warn deprecated glob@11.1.0».
  - No s'ha fet servir `npm audit fix --force`, que hauria baixat `vite-plugin-pwa` a la 1.1.0.
- **GPS a l'APK d'Android**: dins de Capacitor es fa servir la geolocalització del WebView, que demana el permís de la mateixa manera. Si calgués el GPS natiu (per exemple, en segon pla), s'hauria d'afegir el connector `@capacitor/geolocation`; no s'ha afegit per no incorporar dependències sense necessitat.
- Avís de mida del fragment JS en compilar (ja existent).
