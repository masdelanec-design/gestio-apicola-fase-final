# Canvis

## 0.13.0 — Fase 10: aplicació Android (APK de proves)
- **Aplicació Android** amb Capacitor 8 (`android/`): la mateixa app i les mateixes funcions, sense connexió i sense servidor, amb icona adaptativa, pantalla d'inici i barres del sistema amb els colors de l'app. La versió de l'APK surt de `package.json`.
- **GPS natiu** (`@capacitor/geolocation`): permís d'ubicació d'Android i una lectura per segon d'alta precisió per a la captura amb mitjana de la v0.12.0.
- **Fotografies amb la càmera nativa**, «Fer una fotografia» i «Triar de la galeria» (`@capacitor/camera`), amb la mateixa compressió.
- **Còpies, intercanvi, CSV i Excel funcionen a Android**: abans hi estaven desactivats. Ara s'obren al menú «Compartir» (desar a Drive o a Fitxers, correu, WhatsApp…), amb avís si es tanca sense desar. L'informe per imprimir es comparteix com a pàgina web.
- **«Navegar-hi»** amb `geo:`: obre l'app de mapes o navegació que es triï. **Botó «Enrere»** d'Android: pantalla anterior o minimitzar.
- **Compilació per a Android** sense Service Worker (`npm run build:android`, `dist-android/`); `npm run android:sync` i `npm run android:apk`.
- **GitHub Actions** (`.github/workflows/android.yml`): proves + APK de proves com a artifact. Opcionalment es pot signar sempre amb la mateixa clau (secret `ANDROID_DEBUG_KEYSTORE_BASE64`) perquè cada APK nou s'instal·li damunt de l'anterior conservant les dades.
- Dependències: connectors oficials de Capacitor 8 (`android`, `app`, `camera`, `filesystem`, `geolocation`, `share` i `splash-screen`); `@capacitor/core` i `@capacitor/cli` 8.6.3. 0 vulnerabilitats. Sense canvis d'esquema (v9).
- Verificació: comprovació de tipus, **272 proves** (19 noves), compilacions PWA, embedded i Android, i APK compilat a GitHub Actions. Detall a `ACTUALITZACIO-0.13.0.md`.

## 0.12.0 — Color de la reina i historial d'activitat del rusc
- **Color de la reina** (`Queen.color`: blanc, groc, roig, verd, blau o sense color) triat al registre i a l'edició de la reina. Indicador circular amb contorn, etiqueta i atribut accessible als llistats de ruscos i nuclis, a la fitxa de l'apiari, a la fitxa del rusc/nucli i a «Gestió de reines». Sempre llegit de la reina activa a la base de dades: apareix, canvia, segueix els trasllats i desapareix quan la reina deixa de ser activa.
- **Trasllat de la reina** a un altre rusc o nucli des de l'edició (camp «Rusc o nucli»), amb la regla existent d'una sola reina activa per rusc.
- **Historial d'activitat a la part superior de la fitxa del rusc** (just després de l'estat i la reina): línia temporal amb icona i etiqueta per tipus, data de realització, resum del registre i autoria; de més recent a més antiga; desplaçable i paginada. Nova secció «Població i fortalesa». Les revisions i incidències generals d'apiari continuen a l'apiari.
- **Apiaris**: el llistat i la fitxa de cada apiari mostren, a més dels ruscos i nuclis, l'últim tractament (producte i data), l'última alimentació (tipus i data) i l'última visita (revisió general). Només lectura, sense canvis d'esquema.
- **Ruscos**: el llistat indica, al costat de «Rusc · Finca» i la reina, si s'ha fet una divisió del rusc (o de quina divisió prové el nucli) i mostra les observacions del rusc.
- **GPS més precís a la ubicació de l'apiari**: la captura escolta el GPS diverses lectures (sense posicions guardades), mostra la precisió en directe, descarta les lectures de xarxa i fa la mitjana ponderada; acaba sola a ±5 m amb 5 lectures o als 90 s, i avisa si la precisió és baixa. Nou camp per **enganxar coordenades d'altres aplicacions de GPS** (enllaços de Google Maps, `geo:` d'Organic Maps/OsmAnd, graus-minuts-segons i decimals).
- **Dependències**: `npm audit` passa de 6 vulnerabilitats (4 moderades, 1 alta, 1 crítica) a 0, totes d'eines de desenvolupament: `cross-spawn` 7.1.2 (`npm audit fix`) i, amb `overrides`, `tar` 8.1.0 per a `@capacitor/cli` i `glob` 14 per a `workbox-build`. Les ordres de Capacitor requereixen Node.js 22 o superior.
- Sense migració: camp no indexat, esquema v9. Les reines antigues sense color es llegeixen com a «sense color»; les còpies de la v0.11.0 es restauren igual.
- Verificació: comprovació de tipus, **253 proves** (47 noves), compilació de producció i compilació embedded. Detall a `ACTUALITZACIO-0.12.0.md`.

## 0.11.0 — Fase 9: informes i estadístiques
- Mòdul **Informes i estadístiques** (`/informes`): inventari actual (apiaris, ruscos, nuclis, estat de les colònies i força), activitat del període, producció per producte/unitat i apiari, comparativa anual, incidències per tipus i evolució mensual.
- Filtres combinables per dates, apiari, treballador i activitat; el detall mostra data, tipus d'activitat, apiari, descripció, quantitat i autoria. Les dades s'actualitzen automàticament quan canvia IndexedDB.
- Exportació **CSV** amb BOM i separador compatible amb fulls de càlcul; exportació **Excel (.xlsx)** sense dependències externes; impressió del detall i opció «Guardar com a PDF» del navegador.
- Els informes són només de lectura: no creen ni modifiquen registres i no afegeixen cap migració d'esquema. Es mantenen offline. La descàrrega CSV/XLSX està habilitada al navegador estàndard i queda desactivada en embedded/Android fins a la Fase 10.
- Nota de traçabilitat: revisions, incidències i collites usen l'apiari registrat en cada esdeveniment; tractaments i alimentacions s'atribueixen a l'apiari actual del rusc perquè el model no conserva l'historial temporal de trasllats. Les quantitats d'alimentació es desglossen per unitat, sense sumar kg i litres.
- Afegides proves del servei d'informes per a inventari, registres eliminats i filtres combinats.

## 0.10.0 — Fase 8: mapa, GPS, fotografies i lectura del codi QR
- Mòdul **«Mapa»**: els apiaris amb coordenades es dibuixen sobre un llenç **totalment fora de línia** (cap tessel·la ni connexió; projecció rectangular amb el cosinus de la latitud i escala comuna, de manera que les proporcions del terreny es respecten). Els marcadors obren la fitxa de l'apiari, l'enllaç «Navegar-hi» obra el navegador extern amb les coordenades, i es destaca l'apiari de la URL (`/mapa?apiari=`) amb el seu **més proper i la distància** (haversine).
- **Ubicació amb GPS**: el formulari de l'apiari té el botó «Capturar la ubicació amb el GPS», que omple latitud i longitud amb la precisió indicada (± metres); si el dispositiu no ofereix geolocalització, el botó no surt (mai no es simula). Les coordenades també es poden escriure a mà.
- **Fotografies** en una taula pròpia amb **Blob comprimit** (màxim 1.600 px de costat i JPEG al 85 %, via llenç): enllaçades a **apiaris i ruscos** des de la seva fitxa (galeria amb miniatures, visor gran amb data i observacions editables —la imatge mai no es canvia—, paperera i restauració). Cada foto recorda mides en píxels, MIME, bytes i data; la mida declarada es valida contra el Blob real.
- **Les fotos viatgen amb les dades**: dins la còpia i dels fitxers d'intercanvi (complets i incrementals) com a base64 dins del JSON; en restaurar o combinar es tornen a convertir a Blob. Les còpies i intercanvis anteriors a l'esquema v9 s'importen amb la taula buida.
- **Lectura del codi QR del rusc amb la càmera** (BarcodeDetector + càmera del darrere): des de «Ruscos», el botó «Llegir el codi QR» busca el rusc que té el codi assignat i n'obra la fitxa; si cap no el té, s'avisa. Als navegadors sense lector, el botó no surt.
- Esquema v9 (taula `photos` amb índexs per objecte enllaçat i data de captura; l'entitat del registre de canvis s'estén a `photo`); migració v8 → v9 sense tocar cap altra dada. La comprovació d'integritat, la paperera, les còpies i l'intercanvi cobreixen les fotografies; crear-les i gestionar-les requereix permís de gestió (`manage_inventory`).
- Correcció del visor de fotografies: després de desar l'edició, el visor passa a la versió actualitzada (abans, esborrar-ne una de seguida toparia amb una versió obsoleta).
- Verificació: comprovació de tipus, **204 proves** (29 noves: foto servei, serialització Blob↔base64, còpies i intercanvis amb fotos, migració v9, projecció i distàncies del mapa, interfície del mapa i de les fotografies), compilació de producció i compilació embedded d'un sol fitxer.

## 0.9.0 — Fase 7: intercanvi entre dispositius (complet ZIP i incremental)
- Mòdul **«Còpies i intercanvi»**: moure les dades entre dispositius amb un fitxer, sense connexió ni servidor — **fitxer complet** (tot l'estat) o **incremental** (només el canviat des de l'últim fitxer creat en aquell dispositiu).
- **Combinar mai no esborra**: el dispositiu que rep fusiona el fitxer amb les seves dades. Per cada registre guanya la versió més alta (es comparen **versions, mai rellotges**); els locals més nous es conserven; si hi ha dues edicions divergents amb la mateixa versió, es conserva el local i l'informe ho avisa.
- **Registre de canvis fusionat sense duplicats**: les entrades es dedueixen per identificador i conserven l'autoria i el dispositiu d'origen; l'historial reconstruït continua sent coherent. Tot dins d'UNA transacció: si alguna cosa falla, no canvia res.
- **Xifrat opcional amb contrasenya** (PBKDF2-SHA256 de 150.000 iteracions + AES-GCM): el manifest del ZIP queda llegible (quin dispositiu, quan, quants registres) i el contingut només s'hi obre amb la contrasenya. Sense contrasenya, el fitxer és en clar.
- **Còpies de seguretat en ZIP comprimit** des de Configuració (el JSON de sempre dins del ZIP); els JSON antics s'accepten igual i també es poden combinar des del mòdul d'intercanvi.
- El fitxer incremental marca a `meta` l'últim intercanvi exportat — l'hora del canvi més recent inclòs: mai més enllà del que s'ha exportat, i cap escriptura posterior no es perd (la frontera es repeteix i els duplicats es descarten en importar).
- **Cap migració d'esquema**: totes les taules ja tenen índex per `updatedAt` i el registre de canvis per `at`; la Fase 7 no afegeix taules (l'esquema continua v8).
- Validacions en combinar: cada registre amb les mateixes regles del domini; referències creuades comprovades contra el dispositiu i el fitxer alhora (un rusc amb apiari inexistent als dos llocs es rebutja); el manifest ha de coincidir amb el contingut; ZIPs malmesos detectats per CRC.
- Mòdul registrat com a fase 7 (ruta `/intercanvi`, icona pròpia); crear i combinar fitxers requereix permís de còpies (propietari i encarregat).
- Verificació: comprovació de tipus, 175 proves (31 noves: ZIP, xifrat, intercanvi complet i incremental, conflictes de versions, fitxers antics), compilació de producció (21 entrades SW) i compilació embedded d'un sol fitxer.

## 0.8.0 — Fase 6: treballadors i permisos
- Mòdul **Treballadors**: perfils de les persones de l'explotació (nom, telèfon, rol, estat actiu o de baixa, observacions) amb edició completa, eliminació lògica i restauració des de la paperera; nom únic entre els no eliminats per no confondre la traçabilitat.
- **Usuari actiu del dispositiu**: qui fa servir l'app firma totes les escriptures (`createdBy`/`updatedBy` i l'autoria del registre de canvis); es tria al mòdul Treballadors o a Configuració, es canvia sempre i es mostra a la barra superior. Sense usuari actiu, l'app funciona com fins ara (registres sense autoria).
- **Rols i permisos** (propietari, encarregat, treballador de camp): el treballador de camp registra revisions, incidències i cures però no gestiona apiaris, ruscos, perfils ni còpies; els botons corresponents s'amaguen al seu rol. És traçabilitat i ordre de treball, no seguretat real (qui tingui el dispositiu pot llegir les dades).
- **Traçabilitat**: l'historial del rusc i el de l'apiari mostren qui ha fet cada canvi («— per Marc Puig»); el mòdul Treballadors compta i llista els últims canvis firmats per cada persona.
- **Responsable de l'apiari enllaçat a un treballador**: el formulari de l'apiari substitueix el text lliure per un selector de perfils; el nom es desnormalitza per compatibilitat i el text antic es conserva com a opció «fora dels perfils».
- Esquema v8 (taula `workers`, índex d'autoria al registre de canvis, enllaç de responsable a l'apiari); migració sense tocar cap altra dada. Les còpies inclouen els treballadors; les anteriors a v8 s'importen amb la taula buida i l'enllaç a null.
- Cerca global ampliada: també troba **treballadors** (nom, telèfon, observacions). La paperera i la comprovació d'integritat cobreixen els registres nous.
- Verificació: comprovació de tipus, 144 proves (21 noves), compilació de producció (21 entrades SW) i compilació embedded d'un sol fitxer.

## 0.7.1 — Pantalles pendents, historial del rusc ampliat i cerca global ampliada
- **Edició de revisions**: cada revisió de l'historial té botó «Editar» (data de visita, treballs, observacions i pròxima visita) amb control de concurrència per versió; `fieldService.updateInspection` ara valida també data i pròxima visita com l'alta.
- **Edició completa d'incidències**: es pot editar tipus, gravetat, títol, descripció, actuació i **data i hora**; l'alta admet una data anterior emplenable (la data ja no queda fixada al moment present). El servei valida tots els camps editats.
- **Historial del rusc ampliat**: la fitxa del rusc ara mostra, a més dels seus canvis, els esdeveniments de les seves reines (amb identificació de reina), tractaments, alimentacions i divisions (com a origen o destinació), extrets del registre de canvis.
- **Cerca global ampliada**: a més d'apiaris i ruscos, troba **reines** (identificació, procedència, línia genètica), **tractaments** (producte, dosi, etiquetes de tipus i via, rusc) i **alimentacions** (tipus, quantitat, rusc); enllaça directament al mòdul filtrat per rusc. Els registres de la paperera queden exclosos.
- Etiquetes de tractament (contra què i via) unificades al domini, compartides per l'historial, la cerca i la pantalla de tractaments.
- Convenció de dates de revisió: mitjanit local del dia triat (mai futura, sempre es mostra amb el dia correcte); la data del formulari s'obté del valor emmagatzemat sense perdre el dia.
- Verificació: comprovació de tipus, 123 proves (8 noves), compilació de producció i compilació embedded d'un sol fitxer.

## 0.7.0 — Fase 5.2: tractaments, alimentació, reproducció i collites
- Mòdul **Tractaments**: registre sanitari per rusc (producte, contra què, via d'aplicació, dosi, dates i dies de retirada) i aplicació de cop a tots els ruscos actius d'un apiari, en una sola transacció.
- Mòdul **Alimentació**: subministraments per rusc (tipus, quantitat i unitat, data) amb el mateix àmbit individual o massiu per apiari.
- Mòdul **Reproducció i nuclis**: registre de divisions que, si cal, crea el rusc o nucli de destinació dins de la mateixa transacció (o es guarda tot o no es guarda res); llistat de nuclis actius i promoció de nucli a rusc conservant identificador i historial.
- Mòdul **Collites**: registre per apiari (mel, cera, pol·len, pròpolis, gelea reial) amb total acumulat per producte i unitat.
- Tots els registres nous admeten edició, eliminació lògica i restauració des de la paperera; queden al registre de canvis i es reflecteixen a l'historial llegible («Dies de retirada: 0 → 14»).
- Esquema v7 (migració sense tocar les dades existents); les còpies de seguretat inclouen les 4 taules noves i les còpies anteriors a v7 s'importen amb aquestes taules buides.
- La comprovació d'integritat revisa els registres nous (validesa, ruscos i apiaris associats, coherència amb el registre de canvis) i els comptatges es mostren a Configuració.
- La fitxa del rusc enllaça directament amb tractaments, alimentació i divisions del rusc (com ja feia amb les reines).
- El registre de mòduls marca tractaments, alimentació, reproducció i collites com a fase 5.2 (abans figuraven a la fase 6, en desacord amb el pla d'ARCHITECTURE).
- Estabilitzades dues proves d'historial que depenien de marques de temps idèntiques (mateix remei que la 0.6.1 aplicà a safetyService).
- Verificació: comprovació de tipus, 115 proves, compilació de producció (21 entrades SW) i compilació embedded d'un sol fitxer.

## 0.6.1 — Correccions i tancament de la Fase 5.1
- Corregits els errors de tipus que impedien compilar el projecte (`npm run build`): clau «origin» duplicada a l'historial, transaccions Dexie amb massa arguments (lectura de còpies i comprovació d'integritat), indexacions sense tipar a la migració v5 i tipatge del component Field.
- Corregides les 5 proves que fallaven: la de reines dels repositoris (col·locada fora del bloc i amb una suposició d'ordre falsa), la de còpies modificades (esquema de referència endarrerit), la del títol de «Revisions» i la de la versió de l'esquema a la configuració.
- Les reines es poden editar completament (identificació, data d'introducció, procedència, línia genètica, qualitat de posta i observacions).
- Les reines admeten eliminació lògica: apareixen a la paperera i es poden restaurar, com els apiaris i els ruscos.
- L'historial llegible distingeix «Origen» del rusc de «Procedència» de la reina, i tradueix els estats de reina.
- Afegides proves de reines (servei i interfície). Verificació: comprovació de tipus, compilació de producció, compilació embedded i 92 proves.

## 0.6.0 — Fase 5.1: gestió de reines
- Afegit historial de reines associat als ruscos.
- Control d'una única reina activa per rusc.
- Registre de marcatge, introducció, procedència, línia genètica, qualitat de posta i estat.
- Còpies i restauracions inclouen les reines.
- Migració de l'esquema v5 a v6 sense alterar les dades anteriors.

## 0.5.0 — Fase 4.1: seguiment general d'apiaris
- Les revisions passen a registrar visites generals de l'apiari: treballs, observacions i pròxima visita.
- Les incidències queden vinculades a l'apiari i cobreixen l'entorn, instal·lacions, accessos i equipament.
- El seguiment es mostra a la fitxa de l'apiari; s'elimina de les fitxes individuals dels ruscos.
- Migració Dexie v5: converteix els registres anteriors vinculats als ruscos en registres d'apiari i conserva les dades específiques antigues dins les observacions/descripcions.
- La importació de còpies de seguretat de l'esquema v4 també converteix els registres antics.

# Canvis

## 0.3.0 — Fase 3: apiaris i ruscos
- Esquema v3: responsable i data d'alta a l'apiari; estat, origen, data d'alta i QR al rusc; índex per codi. Migració i actualització de còpies antigues.
- Gestió d'apiaris i ruscos: llistats, fitxes, formularis, alta múltiple, trasllat entre apiaris, filtres i paginació.
- Historial llegible d'apiaris i ruscos, reconstruït del registre de canvis.
- Cerca global (sense accents ni majúscules), paperera amb restauració i tauler filtrable per apiari.
- Regles: codi de rusc i nom d'apiari únics; un apiari amb ruscos actius no es pot eliminar.
- Verificació: comprovació de tipus, compilació de producció i 85 proves.

## 0.2.0 — Fase 2: persistència i seguretat de dades
- Migració de la base de dades a l'esquema v2: número de versió per registre, registre d'operacions i còpies automàtiques.
- Repositoris amb transacció única (validació + escriptura + registre de canvis), control de concurrència, eliminació lògica i restauració.
- Validació de dades i regles entre apiaris i ruscos.
- Còpia de seguretat JSON amb suma SHA-256, restauració atòmica i còpia automàtica de l'estat anterior.
- Comprovació d'integritat i registre d'operacions, visibles a Configuració.
- Verificació: comprovació de tipus, compilació de producció i 54 proves.

## 0.1.0 — Fase 1: arquitectura i interfície principal
- Projecte React + TypeScript + Vite, PWA amb Service Worker i configuració de Capacitor.
- Base de dades local Dexie (esquema v1: `meta`, `apiaries`, `hives`, `changeLog`) i identitat de dispositiu amb UUID.
- Shell responsive: menú lateral (ordinador) i barra inferior (mòbil), amb registre únic de mòduls.
- Tauler amb dades reals de la base de dades, i pàgines de Configuració i «Més».
- Emmagatzematge persistent, avís d'actualització de l'app i pantalla d'error d'inici.
- Verificació: comprovació de tipus, compilació de producció i 18 proves (domini, dades, serveis i renderitzat de la interfície).


## 0.4.0 — Fase 4

- Afegida migració Dexie v4 amb taules de revisions i incidències.
- Registre de força, cria, ous, observació de reina, reserves, cria ratllada, observacions i pròxima visita.
- Registre d'incidències amb tipologia, gravetat, actuació i estat editable.
- Seguiment resumit a la fitxa de rusc i navegació de la Fase 4.
- Dades locals, sense dependències de xarxa.
