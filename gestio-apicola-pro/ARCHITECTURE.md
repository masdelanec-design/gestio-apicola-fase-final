# Gestió Apícola Pro — Arquitectura (Fases 1 a 10)

Aplicació web professional, offline-first i preparada per empaquetar-se a Android amb Capacitor.
Les dades viuen al dispositiu (IndexedDB); no hi ha cap dependència d'un servidor ni de cap servei al núvol.

## 1. Capes i regla de dependències

```
 UI (React)  ──►  Serveis (lògica de negoci)  ──►  Dades (Dexie / IndexedDB)
 app/ features/       services/ domain/                  data/
 ui/                                                     platform/ (càmera, GPS, fitxers: Fases 8-10)
```

- `domain/`: tipus i regles pures (sense React ni base de dades). Es prova sense navegador.
- `data/`: l'únic lloc que coneix Dexie i l'esquema. Les migracions són versions successives.
- `services/`: casos d'ús (resum del tauler, emmagatzematge). La UI **mai** accedeix directament a `db`.
- `features/`: una carpeta per mòdul funcional. `ui/`: components reutilitzables sense lògica de negoci.
- `platform/`: aïlla el que depèn d'on s'executa (web o Capacitor).

## 2. Estructura de carpetes

```
gestio-apicola-pro/
├─ ARCHITECTURE.md · CHANGELOG.md · README.md
├─ capacitor.config.ts          Configuració Android (Fase 10): webDir dist-android, pantalla d'inici, barres del sistema
├─ vite.config.ts               Vite + PWA (Service Worker, manifest) + proves; mode «android» sense Service Worker
├─ android/                     Projecte natiu de Capacitor (Fase 10): manifest amb permisos, icones, versió des de package.json
├─ scripts/android-resources.py Icones i pantalla d'inici d'Android a partir de favicon.svg
├─ public/                      Icones PWA i favicon
└─ src/
   ├─ main.tsx                  Arrencada: obre la BD, identitat del dispositiu, errors d'inici
   ├─ app/                      Shell, rutes, registre de mòduls (modules.ts), context del dispositiu
   │  └─ layout/                Menú lateral (ordinador), barra inferior (mòbil), avisos del Service Worker
   ├─ features/                 dashboard · apiaries · hives · field (revisions i incidències) · queens · husbandry (tractaments, alimentació, reproducció i collites) · workers (perfils, permisos i traçabilitat) · exchange (còpies i intercanvi entre dispositius) · search · trash · settings · modules (pàgina «Més», mòduls planificats)
   ├─ domain/                   types · errors · validation · colony · history · text · upgrades · ids (UUID) · permissions (rols i permisos)
   ├─ data/                     db.ts (esquema v8 + migracions) · repository(ies) · backup · exchange · integrity · operationLog · meta
   ├─ services/                 catalogService (apiaris, ruscos, reines, cerca global, historial d'apiari i de rusc) · husbandryService (tractaments, alimentació, reproducció, collites) · workersService (perfils, usuari actiu, traçabilitat) · exchangeService (fitxers d'intercanvi) · dashboardService · fieldService · storageService · safetyService
   ├─ platform/                 runtime.ts (web / Android / iOS) · files.ts (descàrrega o menú «Compartir») · geolocation.ts · camera.ts / nativeCamera.ts · nativeShell.ts («Enrere», pantalla d'inici) · navigation.ts · zip.ts (ZIP sense dependències) · encryption.ts (PBKDF2 + AES-GCM)
   ├─ ui/                       Icon · StrengthHex · PageHeader · Field · Segmented · ConfirmPanel · HistoryList
   ├─ styles/global.css         Sistema de disseny (variables, mòbil primer)
   └─ test/                     setup (IndexedDB simulat) i factories
```

## 3. Decisions tècniques

| Decisió | Motiu |
|---|---|
| **UUID v4** a totes les entitats, amb pla B sense `crypto.randomUUID` | Funciona també en proves de camp per http a la xarxa local. |
| **Dates ISO 8601 UTC** com a text | Ordenables, serialitzables a JSON/ZIP i sense ambigüitat de zona horària. |
| **Esborrat lògic** (`deletedAt`), mai físic des de la UI | Protecció davant d'eliminacions accidentals i base de la traçabilitat. |
| `BaseEntity` amb `createdBy/updatedBy/originDeviceId` | Autor i dispositiu de cada operació; des de la Fase 6 l'autor és el treballador actiu del dispositiu. |
| Taula `changeLog` ja a l'esquema v1 | El registre de canvis de l'intercanvi incremental no requerirà reestructurar res. |
| **Dexie amb versions** (`version(n+1)`) | Migracions controlades; cada fase afegeix les seves taules. |
| **HashRouter** | Funciona igual en servidor estàtic, fitxer local i Capacitor, i sense connexió. |
| **PWA amb actualització «prompt»** | L'app no es recarrega mai sola mentre algú omple un formulari. |
| Tipografia **Atkinson Hyperlegible** empaquetada (no des d'internet) | Pensada per a màxima llegibilitat a ple sol; es precarrega i funciona offline. |
| **CSS propi** amb variables, sense Tailwind | Menys dependències i un sistema de disseny controlat; objectius tàctils ≥ 48 px per treballar amb guants. |
| **Repositoris amb transacció única** (validar + escriure + registre de canvis) | O es guarda tot o no es guarda res; cap canvi queda sense historial. |
| **Número de versió per registre** + `expectedVersion` opcional | Control de concurrència: una edició sobre dades ja canviades es rebutja en lloc de sobreescriure-les. L'intercanvi (Fase 7) fa el mateix entre dispositius: per cada registre guanya la versió més alta, mai el rellotge. |
| **ZIP propi** (escriptor i lector sense dependències; DEFLATE via `CompressionStream`, emmagatzematge sense comprimir si no hi és) | Els fitxers d'intercanvi i les còpies comprimides sense afegir cap dependència; el ZIP continua sent vàlid per a qualsevol eina. |
| **Xifrat opcional PBKDF2-SHA256 + AES-GCM** | Les dades d'un fitxer d'intercanvi es protegeixen amb contrasenya; el manifest queda en clar per identificar el fitxer abans d'obrir-lo. |
| **Validació al domini** (funcions pures) | Les mateixes regles serveixen per a formularis, escriptures i per validar còpies importades. |
| **Regles entre entitats als repositoris** | Un rusc no pot anar a un apiari inexistent o a la paperera; un apiari amb ruscos actius no es pot eliminar. |
| **Còpia JSON amb SHA-256** i restauració atòmica | Una còpia malmesa o invàlida es rebutja abans de tocar res; si la restauració falla, no canvia res. |
| **Còpia automàtica abans de restaurar** (les últimes 3) | Una restauració equivocada es pot desfer. |
| **Comprovació d'integritat només informativa** | No «arregla» dades en silenci; mostra els problemes perquè una persona decideixi. |
| Migracions amb `upgrade` transaccional i entrada al registre d'operacions | Si una migració falla, la base de dades queda a la versió anterior. |
| **Codi de rusc únic a tota l'explotació** (sense mirar majúscules) i **nom d'apiari únic** | El codi és el que es llegeix al camp; si es repetís, l'historial i la cerca serien ambigus. |
| **Un rusc es trasllada canviant `apiaryId`**, no creant-ne un de nou | Conserva l'identificador i tot l'historial; el trasllat queda al registre de canvis. |
| **Historial llegible reconstruït del registre de canvis** (reproduint cada registre en ordre de versió) | Mostra «Força: Forta → Fluixa» sense duplicar dades ni afegir una segona font de veritat. |
| **Alta múltiple en una sola transacció** (fins a 500, amb prefix i numeració) | Una explotació de milers de ruscos no es pot donar d'alta un a un; si un codi falla, no se'n crea cap. |
| **Només les colònies actives compten al tauler** (estat Actiu / Mort / Venut) | Mortalitat i vendes no inflen els totals, però es conserven. |
| Opcions grans (botons de ràdio) per a tipus, força i estat | Es toquen fàcilment amb guants, sense desplegables. |
| `isNative()` només a `platform/` | Evita dependències exclusives del navegador. |
| Codi en anglès, interfície i documentació en català | Convenció estàndard d'eines; textos preparats per canviar-los a un sistema d'idiomes si cal. |
| Estat de força amb **forma + color** (cel·la hexagonal plena) | No depèn només del color (daltonisme, sol directe). |

## 4. Riscos i punts a decidir (detectats en dissenyar)

1. **Els permisos sense servidor no són seguretat real.** Qui tingui accés al dispositiu pot llegir o modificar IndexedDB. Els rols de la Fase 6 serveixen per a traçabilitat i ordre de treball, no per protegir dades; per protegir-les, els fitxers d'intercanvi s'hi poden xifrar amb contrasenya (fet a la Fase 7), però les dades locals continuen en clar al dispositiu.
2. **Els conflictes d'intercanvi no es detecten amb el rellotge.** Els rellotges dels mòbils no són fiables. Des de la Fase 2 cada registre té un número de versió i cada canvi desa la versió base; la resolució de conflictes entre dispositius (Fase 7) compara versions: per cada registre guanya la més alta.
3. **Fotografies.** S'emmagatzemaran com a Blob comprimit en una taula pròpia. Safari pot esborrar dades de llocs no instal·lats després de dies sense ús, i la quota varia segons el dispositiu. A la Fase 10 es valorarà passar-les al sistema de fitxers de Capacitor.
4. **Còpies de seguretat.** Un navegador no pot escriure en una carpeta arbitrària: s'exportaran com a descàrrega / full de compartir i, a Android, amb el plugin de fitxers de Capacitor.
5. **Rendiment.** El tauler llegeix tots els ruscos a memòria; correcte per a alguns milers, però a la Fase 10 es canviarà per recomptes sobre índexs.
6. **Persistència.** A l'arrencada es demana emmagatzematge persistent; Firefox pot mostrar un avís d'autorització.
7. **Les còpies sense contrasenya van en clar.** El fitxer ZIP (o JSON antic) conté les dades sense xifrar: cal guardar-lo en un lloc de confiança. Des de la Fase 7 els fitxers d'intercanvi es poden xifrar amb contrasenya; les còpies de seguretat de Configuració, de moment, van sempre en clar.
8. **La suma SHA-256 i el xifrat requereixen un context segur** (https, localhost o Capacitor). En una prova per http a la xarxa local, la còpia i el xifrat mostren un error clar.
9. **La descàrrega de fitxers no funciona a Android ni a la versió allotjada** (Fases 7 i 10, amb el plugin de fitxers de Capacitor). Les pantalles d'intercanvi i còpies ho avisen. Importar des d'un fitxer sí que està preparat.
10. **Dependències.** `npm audit` informa de 4 avisos moderats, tots a `workbox-build` (eina de compilació, no s'inclou a l'app). Es resolen en actualitzar `vite-plugin-pwa`.

## 5. Pla per fases

| Fase | Contingut | Estat |
|---|---|---|
| 1 | Arquitectura, estructura i interfície principal | **Completada** |
| 2 | Persistència: repositoris, registre de canvis, validació, migracions, còpies i integritat | **Completada** |
| 3 | Apiaris i ruscos (inclou cerca global, paperera i filtre del tauler per apiari) | **Completada** |
| 4 | Revisions de camp, historial i incidències generals d'apiari | **Completada** |
| 5.1 | Gestió de reines i historial per rusc | **Completada i validada (92 proves)** |
| 5.2 | Tractaments, alimentació, reproducció, nuclis i collites | **Completada i validada (115 proves)** |
| 6 | Treballadors i permisos | **Completada i validada (144 proves)** |
| 7 | Intercanvi complet (ZIP) i incremental | **Completada i validada (175 proves)** |
| 8 | GPS, fotografies i mapes | **Completada i validada (204 proves)** |
| 9 | Estadístiques i informes (PDF, Excel) | **Completada (v0.11.0)** |
| 10 | Aplicació Android: Capacitor, connectors natius i APK a GitHub Actions | **Completada (v0.13.0, 272 proves)** |

## 6. Què fa la Fase 1 (i què no)

**Funciona de debò:** base de dades local amb identitat de dispositiu persistent; tauler que llegeix la base de dades i es refresca sol; configuració amb estat real de l'emmagatzematge, de la connexió i del Service Worker; sol·licitud d'emmagatzematge persistent; navegació responsive; PWA instal·lable amb funcionament sense connexió; pantalla d'error si la base de dades no s'obre.

**No hi és (i no es simula):** crear o editar apiaris i ruscos (Fase 3), cerca global, filtres del tauler i tractaments/alimentacions pendents. Els mòduls futurs indiquen la fase en què arriben i no tenen botons d'acció.

## 7. Fase 2: persistència i seguretat de dades

**Escriure dades (per als mòduls de la Fase 3 en endavant):**

```ts
const { apiaries, hives } = createRepositories(db, { deviceId, actorId: null });
const apiary = await apiaries.create({ name: 'Apiari Nord', latitude: null, longitude: null, notes: '' });
await hives.update(hiveId, { strength: 'weak' }, { expectedVersion: 3 });  // ConflictError si ja no és la versió 3
await apiaries.remove(id);   // eliminació lògica (paperera); BlockedError si té ruscos actius
await apiaries.restore(id);
```

Errors previstos (`domain/errors.ts`): `ValidationError` (amb la llista de camps), `ConflictError`, `BlockedError`, `RecordNotFoundError`, `BackupError`. `describeError()` en dóna el missatge per a l'usuari.

**Què es guarda en cada escriptura:** el registre (amb `version`, `updatedAt`, `updatedBy`, `originDeviceId`) i una entrada a `changeLog` amb l'operació (`create`, `update`, `delete`, `restore`), la versió resultant, la versió base i només els camps modificats.

**A Configuració** hi ha ara: recomptes de registres, crear còpia (descàrrega JSON), restaurar des d'un fitxer amb previsualització i confirmació, còpies automàtiques amb restauració, comprovació d'integritat i registre d'operacions.

**Format de la còpia (`formatVersion` 1):** `format`, `schemaVersion`, `appVersion`, `createdAt`, `deviceId`, `counts`, `checksum` (SHA-256 de `data`) i `data` (`apiaries`, `hives`, `changeLog`, `inspections`, `incidents`, `queens`, `treatments`, `feedings`, `harvests`, `reproductions`, `workers`, `photos`). No inclou la identitat del dispositiu. Des de la Fase 7 la còpia viatja comprimida dins d'un ZIP (entrada `copia.json`); els JSON antics s'accepten en importar; des de la Fase 8 hi viatgen les fotografies (el Blob serialitzat com a base64 dins del JSON).

**Nova migració:** afegeix `this.version(n+1).stores({...}).upgrade(...)` a `data/db.ts`, una prova a `db.migration.test.ts` i, si canvia el format de les dades, la conversió de còpies antigues a `parseBackup`.

**Estat:** la vinculació amb fotografies va arribar a la Fase 8 (taula pròpia amb Blob comprimit, a còpies i intercanvis). L'intercanvi entre dispositius ja és al mòdul «Còpies i intercanvi» (Fase 7); els perfils de treballador van arribar a la Fase 6 i l'`actorId` de cada escriptura és el treballador actiu quan se n'ha triat cap.

## 8. Fase 3: apiaris i ruscos

**Pantalles:** llistat i fitxa d'apiaris (dades, ruscos, historial d'activitat), formulari de creació i edició, llistat de ruscos amb filtres (text, apiari, tipus, força, estat) i paginació de 50, fitxa de rusc (dades, trasllat, historial complet amb reines, tractaments, alimentacions i divisions), alta única o múltiple, cerca global a la barra superior (apiaris, ruscos, reines, tractaments i alimentacions), paperera amb restauració i filtre del tauler per apiari.

**Dades afegides (esquema v3):** apiari → responsable i data d'alta; rusc → estat (actiu, mort, venut), origen, data d'alta i codi QR opcional. La migració completa els registres existents i les còpies de l'esquema 2 s'actualitzen en importar-les. (El responsable era text lliure fins que la Fase 6 l'ha enllaçat a un treballador.)

**Pendent de fases posteriors (no s'ha simulat):**
- Estat de la cria, reserves de mel i pol·len → quedaran en el seguiment individual de les colònies, no en les revisions generals de l'apiari.
- Informació de la reina → Fase 5. Fotografies, ubicació sobre el mapa, GPS i lectura del QR amb càmera → van arribar a la Fase 8.
- El tauler reflecteix l'estat actual de les colònies (no l'activitat): els filtres per període i per treballador s'hi han deixat per a les estadístiques de la Fase 9, que ja parteixen del registre de canvis amb autoria.
- Des de la Fase 6, «Responsable» de l'apiari és un treballador enllaçat (el text lliure antic es conserva com a opció «fora dels perfils»).

**Rendiment:** els llistats carreguen tots els ruscos a memòria i filtren allà; correcte per a alguns milers. L'historial d'un apiari llegeix els canvis de tots els ruscos. Ambdós es canviaran per consultes indexades a la Fase 10.

## 9. Fase 4: revisions i incidències generals d'apiari

**Esquema v5:** taules `inspections` i `incidents`, vinculades a l'apiari i ordenables per data. Les revisions registren la data de visita, els treballs realitzats, les observacions generals i la pròxima visita prevista. Les incidències registren l'apiari afectat, categoria general (meteorologia, incendi, inundació, robatori, vandalisme, danys, accés, equipament, plagues, problemes sanitaris generals o altres), gravetat, descripció, actuació i estat (oberta, en curs o resolta).

**Pantalles:** registre cronològic de revisions i incidències; resum del seguiment dins la fitxa de cada apiari. Les fitxes individuals dels ruscos no contenen aquests registres generals. Tot el funcionament és local i offline.

**Edició (0.7.1):** les revisions s'editen completament (data de visita, treballs, observacions, pròxima visita) i les incidències també (tipus, gravetat, títol, descripció, actuació i data i hora). L'alta d'una incidència admet una data i hora anteriors —quan va passar, no quan s'enregistra— i l'edició valida els mateixos rangs que l'alta amb control de versió.

**Migració v5:** les revisions i incidències de l'esquema v4 es vinculen a l'apiari al qual pertanyia el rusc. Les dades específiques de colònia de les revisions antigues es conserven en les observacions; les tipologies antigues no aplicables a l'apiari es preserven en la descripció. Les còpies de seguretat v4 també es converteixen en importar-les. Els registres antics sense apiari assignat es conserven com a registres històrics sense apiari.

**Límits explícits:** les fotografies es vinculen a apiaris i ruscos (Fase 8), no a revisions ni reines: la foto d'una placa o d'una reina es fa al rusc corresponent. El registre de revisions i incidències queda firmat per l'usuari actiu des de la Fase 6.

## 10. Fase 5.1: gestió de reines

**Esquema v6:** taula `queens`, vinculada a un rusc, amb identificació/marcatge, data d'introducció, procedència, línia genètica, qualitat de posta, estat i observacions. Cada reina conserva el seu historial; només es permet una reina activa per rusc. La reina anterior s'ha de marcar com a substituïda, perduda o morta abans de registrar-ne una nova.

Les còpies de seguretat i restauracions inclouen la taula de reines. Les còpies anteriors a v6 es converteixen afegint una taula buida de reines. La migració v5 → v6 no modifica ruscos, apiaris, revisions ni incidències.

**Pantalla:** menú «Reines», selecció de rusc, alta de reina, edició completa (identificació, dates, procedència, línia genètica, qualitat de posta i observacions), historial i paperera amb restauració. La fitxa del rusc enllaça directament amb la gestió de les seues reines.

## 10-bis. Fase 5.2: cures de les colònies i collites

**Esquema v7:** quatre taules noves. `treatments` i `feedings` es vinculen a un rusc; `harvests`, a un apiari; `reproductions`, enllaça el rusc d'origen amb el de destinació.

- **Tractaments:** producte, contra què (varroa, nosema, loques, altres), via d'aplicació (sublimació, degoteig, tires, polsvorització), dosi, data d'inici i de finalització i dies de retirada. Es poden registrar per rusc o aplicar **a tots els ruscos actius d'un apiari d'una sola vegada**: cada rusc rep el seu registre amb el seu historial, dins d'UNA transacció (si un falla, no se'n desa cap).
- **Alimentació:** tipus (síropa, fondant, pasta de pol·len, altra), quantitat amb unitat (kg o l) i data; àmbit individual o massiu com els tractaments.
- **Reproducció i nuclis:** una divisió registra el rusc d'origen, la data, els quadres de cria traslladats i la destinació. Si la destinació és un rusc o nucli nou, **es crea dins de la mateixa transacció** que el registre: o es guarda tot, o no es guarda res. L'origen del rusc nou indica «Divisió del rusc X». Els nuclis actius es llisten i es poden **promocionar a rusc** (canvia `kind`, conserva identificador i historial).
- **Collites:** producte (mel, cera, pol·len, pròpolis, gelea reial), quantitat amb unitat i data per apiari, amb **total acumulat per producte**.

Les còpies de seguretat i restauracions inclouen les quatre taules; les còpies anteriors a v7 s'importen amb aquestes taules buides. La comprovació d'integritat revisa validesa, ruscos i apiaris associats, i coherència amb el registre de canvis. La migració v6 → v7 no modifica cap dada anterior.

**Pantalles:** menús «Tractaments», «Alimentació», «Reproducció i nuclis» i «Collites», amb filtre per rusc o apiari, formulari d'alta, edició completa, paperera amb restauració i historials. La fitxa del rusc enllaça amb els tractaments, l'alimentació i les divisions d'aquell rusc, i des de la 0.7.1 el seu historial complet també inclou aquests esdeveniments i els de les seves reines, llegits del registre de canvis.

**Límits explícits:** els tractaments no tenen estat «programat» (registren aplicacions fetes); la data de fi no pot precedir la d'inici; les quantitats són numèriques amb unitat (kg/l) perquè la Fase 9 en pugui fer estadístiques; la traçabilitat per treballador ha arribat amb els perfils de la Fase 6.

## 11. Fase 6: treballadors i permisos

**Esquema v8:** taula `workers` (nom, telèfon, rol, estat actiu o de baixa, observacions), índex d'autoria (`authorId`) al registre de canvis i camp `responsibleWorkerId` a l'apiari. La migració v7 → v8 només completa l'enllaç dels apiaris amb `null`; cap altra dada es toca.

**Perfils:** menú «Treballadors» amb alta, edició completa, paperera i restauració. El nom és únic entre els no eliminats (dues persones amb el mateix nom farien ambigua la traçabilitat). Un treballador de baixa no es pot triar com a usuari actiu però conserva el seu historial i els canvis que havia firmat.

**Usuari actiu:** qui fa servir el dispositiu es tria al mòdul Treballadors o a Configuració i es pot canviar o treure sempre; es mostra a la barra superior. Des d'aleshores, totes les escriptures queden firmades (`createdBy`/`updatedBy` i l'autor de cada entrada del registre de canvis), i l'historial del rusc i el de l'apiari mostren «— per {nom}». Sense usuari actiu, l'app funciona com abans (escriptures sense autoria) i cap pantalla canvia.

**Permisos:** propietari → tot; encarregat → tot excepte gestionar treballadors; treballador de camp → registres de camp i cures (revisions, incidències, reines, tractaments, alimentació, reproducció, collites), sense gestionar apiaris, ruscos, perfils ni còpies. Els botons i formularis corresponents s'amaguen segons el rol; sense usuari actiu tot és permès.

**Aclariment de seguretat:** els rols són traçabilitat i ordre de treball, NO seguretat: qui tingui accés al dispositiu pot llegir o modificar IndexedDB. El xifrat de les còpies per protegir les dades arriba a la Fase 7. La selecció d'usuari actiu viu a `meta` (és del dispositiu, no de les dades): si es restaura una còpia sense perfils, queda sense efecte i no es perd res.

**Responsable de l'apiari:** el formulari de l'apiari enllaça el responsable a un treballador (el nom es desa també com a text per compatibilitat amb versions anteriors; el text lliure antic es conserva com a opció «fora dels perfils»). La cerca global també troba treballadors per nom, telèfon o observacions.

**Límits explícits:** no hi ha contrasenyes ni xifrat del que viu al dispositiu (els fitxers d'intercanvi sí que es poden xifrar, Fase 7); l'activitat es consulta per treballador al mòdul i als historials, però els informes per treballador ja es consulten al mòdul Informes (Fase 9).

## 12. Fase 7: intercanvi entre dispositius

**Fitxer d'intercanvi (ZIP, `gestio-apicola-intercanvi-{complet|canvis}-DATA-HORA.zip`):** una entrada `manifest.json` llegible sempre (tipus, dispositiu creador, data, recomptes i suma) i el contingut: `payload.json` en clar o `payload.bin` xifrat amb contrasenya (PBKDF2-SHA256 de 150.000 iteracions + AES-GCM). Cap esquema nou ni migració: l'esquema continua v8 i totes les taules ja tenen índex per `updatedAt` (el registre de canvis, per `at`).

- **Complet:** tot l'estat del dispositiu (el mateix contingut que una còpia de seguretat). Es crea des del mòdul «Còpies i intercanvi».
- **Incremental:** només els registres amb `updatedAt ≥ marca` i les entrades del registre de canvis amb `at ≥ marca`. La marca (clau `lastExchangeAt` de `meta`) és l'hora del canvi més recent inclòs a l'últim fitxer creat en aquest dispositiu: no s'avança mai més enllà del que s'ha exportat (cap escriptura no es perd) i la frontera es repeteix al fitxer següent (els duplicats es descarten en importar).

**Combinar (importar) mai no substitueix ni esborra.** Per cada registre: sense registre local, s'hi afegeix; si l'entrant té versió més alta, guanya; si la local és més alta, es conserva el local; mateixa versió i contingut diferent (edició divergent), es conserva el local i l'informe ho avisa. El registre de canvis es fusiona per identificador d'entrada, sense repetir-ne cap, i conservant l'autoria i el dispositiu d'origen. Tot dins d'UNA transacció amb el registre d'operacions: si alguna cosa falla, no canvia res.

**Validacions en combinar:** cada registre amb les regles del domini; les referències (rusc→apiari, reina→rusc, tractament→rusc, collita→apiari, divisió→ruscos, responsable→treballador, revisió/incidència→apiari) contra el dispositiu i el fitxer alhora — un rusc amb un apiari inexistent als dos llocs es rebutja; el manifest ha de coincidir amb el contingut; els ZIPs malmesos es detecten pel CRC de cada entrada.

**Accepta també:** còpies de seguretat antigues en JSON en clar i còpies en ZIP de Configuració, que es combinen com un fitxer complet. Restaurar (substituir-ho tot) segueix essent a Configuració: combinació i restauració són coses diferents.

**Límits explícits:** les anomalies creuades entre dispositius (p. ex. dues reines actives al mateix rusc, una de cada dispositiu) no es detecten en combinar — la comprovació d'integritat les mostra; l'historial pot repetir una mateixa versió si dos dispositius van editar el mateix registre (cada entrada és certa); les còpies de Configuració no s'hi poden xifrar (només els fitxers d'intercanvi); i cal un context segur per al xifrat. La descàrrega no funciona a la versió allotjada ni a Android: les pantalles ho avisen (plugin de fitxers a la Fase 10).

**Permisos:** crear fitxers i combinar-los requereix el permís de còpies (`data_safety`: propietari i encarregat).

## 13. Fase 8: mapa, GPS, fotografies i lectura del QR

**Esquema v9:** taula `photos` — el Blob comprimit de la imatge, el tipus MIME, les mides en píxels, els bytes, la data de captura, les observacions i l'enllaç (`kind` + `targetId`) a un **apiari o un rusc** — amb índexs per objecte enllaçat i data de captura. El registre de canvis admet l'entitat `photo`. La migració v8 → v9 només afegeix la taula buida i ho deixa al registre d'operacions: no toca cap altra dada.

**Fotografies:** es pengen des de la fitxa de l'apiari o del rusc (botó que obre la càmera o la galeria del dispositiu) i es **redueixen abans de desar-les**: com a màxim 1.600 px de costat i JPEG al 85 % de qualitat, amb un llenç — la base de dades no creix sense control. La galeria mostra miniatures i el visor gran permet editar **només data i observacions** (la imatge mai no es canvia), enviar a la paperera i restaurar. Cada foto desa mimes, mides i bytes reals del Blob comprimit, i la mida declarada es valida contra el Blob. Afegir-les i gestionar-les requereix el permís de gestió (`manage_inventory`).

**Mapa (mòdul «Mapa», ruta `/mapa`):** un llenç **totalment fora de línia** — cap tessel·la ni connexió; les posicions surten de les coordenades guardades. La projecció és rectangular amb correcció de latitud: els graus de longitud es ponderen pel cosinus de la latitud mitjana (graus equivalents) i s'hi aplica una escala comuna a tots dos eixos, de manera que les **proporcions del terreny es respecten** i el conjunt queda centrat. Els marcadors obren la fitxa de l'apiari; la fitxa enllaça «Veure al mapa», que destaca aquell apiari i n'indica el **més proper amb la distància** (haversine, en metres o quilòmetres). La «Navegar-hi» és l'enllaç extern al navegador de mapes (cal connexió). Els apiaris sense coordenades queden a la llista inferior amb l'accés directe per afegir-les.

**GPS:** el formulari de l'apiari té «Capturar la ubicació amb el GPS», que omple latitud i longitud amb la precisió indicada (± metres) perquè es comprovi abans de desar; també es poden escriure a mà. Si el dispositiu no ofereix geolocalització, el botó no surt (no es simula res).

**Lectura del codi QR:** des de «Ruscos», el botó «Llegir el codi QR» (només si el navegador té `BarcodeDetector`, típicament Chrome/Android) encén la càmera del darrere, llegeix el codi i obre la fitxa del rusc que el té assignat; si cap rusc no el té, s'avisa de quina és la manera d'assignar-lo. El panell es pot cancel·lar sempre i el flux de vídeo s'atura en tancar.

**Còpies i intercanvi:** les fotografies viatgen dins la còpia i dels fitxers d'intercanvi (complets i incrementals) serialitzades com a **base64 dins del JSON**; en restaurar o combinar es reconverteixen a Blob. Les còpies anteriors a l'esquema v9 s'importen amb la taula buida (la resta de dades no es toca) i les validacions comproven que la foto apunti a un apiari o rusc presents.

**Límits explícits:** el mapa és esquemàtic (grael·la de fons), no cartografia: les posicions relatives són exactes però no hi ha carrers ni imatges; les fotos es vinculen a apiaris i ruscos, no a revisions ni reines (la foto d'una placa es fa al rusc corresponent); Safari pot esborrar dades de llocs no instal·lats (vegeu els riscos) i la quota varia segons el dispositiu — passar les fotos al sistema de fitxers de Capacitor es valora a la Fase 10; la descàrrega de fitxers continua sense funcionar a la versió allotjada ni a Android (Fase 10).


## 14. Fase 9: informes i estadístiques

**Mòdul «Informes i estadístiques» (`/informes`):** consulta exclusivament de lectura sobre IndexedDB, sense migració ni escriptura de dades. Els filtres combinables són interval de dates, apiari, treballador (`createdBy`) i tipus d'activitat. La pantalla resumeix inventari actual, força de colònies, activitat registrada, collites per producte/unitat, incidències per tipus i evolució mensual, a més d'un detall de registres.

**Exportacions:** CSV amb BOM i separador `;`, llibre `.xlsx` creat en local amb OOXML i el ZIP nadiu de l'aplicació, i vista d'impressió del detall que permet «Guardar com a PDF» des del navegador. No s'incorporen dependències externes i les exportacions es generen al dispositiu.

**Criteris d'atribució:** revisions i incidències són generals de l'apiari i s'atribueixen al `apiaryId` del registre; les collites també tenen `apiaryId`. Tractaments i alimentacions s'enllacen a un rusc, i el model no registra l'historial temporal dels seus trasllats: per això l'informe usa l'apiari actual del rusc i ho adverteix. No s'infereix una ubicació històrica que no existeix a les dades. Les quantitats d'alimentació es desglossen per unitat; no se sumen ni es converteixen kg i litres.

**Esquema:** continua a v9. La fase no afegeix taules ni índexs; no cal migració i les còpies/intercanvis continuen sent compatibles. El mòdul és offline i respecta l'eliminació lògica excloent `deletedAt` no nul.

## 14-bis. Fase 10: aplicació Android

**Una sola app, dues implementacions a `platform/`:** cada fitxer de plataforma pregunta `isNative()` i fa servir el navegador o el connector de Capacitor. Les pantalles no saben on s'executen; només canvien els textos dels botons on la manera de fer és diferent («Fer una fotografia» / «Triar de la galeria», «Compartir l'informe»).
- **Fitxers**: a Android no hi ha descàrregues. El fitxer s'escriu a la memòria cau de l'app (`@capacitor/filesystem`) i s'obre el menú «Compartir» (`@capacitor/share`, `FileProvider` de la plantilla). Les funcions de desar ara són asíncrones perquè la cancel·lació o la falta d'espai arribin a la pantalla.
- **GPS**: `@capacitor/geolocation`, amb lectures cada segon per a la mitjana de `domain/gpsCapture.ts`.
- **Càmera**: `@capacitor/camera`, amb la compressió comuna de `camera.ts`.
- **Sistema**: «Enrere» i pantalla d'inici a `nativeShell.ts`, instal·lats a `main.tsx`.

**Sense Service Worker a l'APK:** els fitxers ja són a l'APK i les actualitzacions arriben amb un APK nou. Un Service Worker podria servir una versió antiga desada a la memòria cau. El mode `android` de Vite treu el plugin PWA i substitueix el registre pel stub de la versió allotjada.

**Signatura:** el repositori és públic, així que cap clau no és al codi. GitHub Actions fa servir el secret `ANDROID_DEBUG_KEYSTORE_BASE64` si existeix (clau estable: cada APK nou s'actualitza damunt de l'anterior i conserva les dades). Si no hi és, fa servir una clau temporal i ho avisa.

**Límits explícits:** el QR depèn del `BarcodeDetector` del WebView (el lector natiu oficial requereix Capacitor 9). L'iPhone no s'inclou. La publicació a Google Play requereix una clau de publicació i un identificador de paquet definitiu.

## 15. Com executar-ho

```
npm install
npm run dev        # desenvolupament
npm test           # proves
npm run build      # comprova tipus + compila + genera el Service Worker
npm run preview    # serveix la versió compilada (el mode sense connexió només funciona amb aquesta)
npm run android:sync  # web de l'APK (dist-android) + cap sync android
npm run android:apk   # APK de proves (cal JDK 21 i SDK d'Android)
```
