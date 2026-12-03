# Gestió Apícola Pro

Gestió apícola professional, offline-first.

**Versió 0.13.0 — Fase 10:** aplicació Android (APK) amb GPS, càmera i fitxers natius: còpies, intercanvi i informes es desen o s'envien amb el menú «Compartir» del mòbil. L'APK de proves el compila GitHub Actions.

**Versió 0.12.0:** color de la reina visible a ruscos i nuclis (vinculat a la reina activa) i historial d'activitat a la part superior de la fitxa del rusc.

**Versió 0.11.0 — Fase 9:** informes i estadístiques offline amb filtres per dates, apiari, treballador i activitat; resums d'inventari, força, sanitat, alimentació, collites i divisions; exportació CSV i Excel (.xlsx), i impressió a PDF.

**Versió 0.10.0 — Fase 8:** mapa dels apiaris fora de línia, ubicació amb GPS, fotografies comprimides enllaçades a apiaris i ruscos (viatgen a còpies i intercanvis) i lectura del codi QR del rusc amb la càmera.

## Funcionalitats incloses

- Gestió d'apiaris i ruscos.
- Fitxa individual de cada apiari i de cada rusc.
- Revisions generals d'apiari: data, treballs, observacions i pròxima visita, **editables**.
- Incidències generals d'apiari: tipus, gravetat, descripció, actuació i estat, **editables i amb data i hora emplenables** (incidències ocorregudes abans).
- Historial de revisions i incidències dins de la fitxa de l'apiari.
- **Historial del rusc ampliat**: canvis del rusc i esdeveniments de les seves reines, tractaments, alimentacions i divisions.
- **Cerca global** a la barra superior: apiaris, ruscos, **reines, tractaments i alimentacions**.
- Historial de reines per rusc: identificació, data d'introducció, procedència, línia genètica, qualitat de posta i estat.
- **Tractaments sanitaris per rusc** (producte, contra què, via, dosi, dates i dies de retirada) amb aplicació massiva a tot un apiari en una sola operació.
- **Alimentació per rusc** (síropa, fondant, pasta de pol·len) amb quantitat i unitat, individual o per apiari.
- **Reproducció: divisions** que creen el rusc o nucli de destinació dins de la mateixa transacció; nuclis actius i promoció a rusc.
- **Collites per apiari** (mel, cera, pol·len, pròpolis, gelea reial) amb total acumulat per producte i unitat.
- Tots els registres s'editen, s'eliminen lògicament i es restauren des de la paperera.
- **Treballadors i permisos (Fase 6)**: perfils de les persones (propietari, encarregat, treballador de camp), usuari actiu del dispositiu que firma cada registre (`— per {nom}` a l'historial) i botons amagats segons el rol. L'apiari enllaça el seu treballador responsable.
- **Còpies i intercanvi (Fase 7)**: fitxers ZIP per passar dades entre dispositius — complets o només amb els canvis des de l'últim — que es **combinnen** amb el que ja hi ha: per cada registre guanya la versió més nova i mai no s'esborra res (informe de què s'ha aplicat i de les edicions divergents). Xifrat opcional amb contrasenya (el manifest es pot llegir sempre); les còpies de seguretat de Configuració ara es desen en ZIP i s'accepten també els JSON antics.
- **Mapa, GPS i QR (Fase 8)**: mapa dels apiaris **sense connexió** (projecció amb les proporcions del terreny, l'apiari destacat amb el més proper i la distància, enllaç de navegació extern); captura de la ubicació de l'apiari amb el GPS i lectura del codi QR del rusc amb la càmera (només si el navegador ho admet).
- **Informes (Fase 9)**: estadístiques locals amb filtres, comparativa mensual, producció, activitat, incidències i exportacions CSV/Excel (.xlsx)/PDF.
- **Fotografies (Fase 8)**: galeries a la fitxa de cada apiari i de cada rusc; es **comprimeixen** en desar-les (1.600 px, JPEG 85 %), es veuen en gran amb data i observacions editables, van a la paperera i es restauren; **viatgen dins les còpies i els intercanvis** (base64) i tornen a ser imatges en restaurar o combinar.
- Migració de la base de dades v8 a **v9** (taula de fotografies), conservant totes les dades anteriors. Les còpies antigues s'importen amb la taula buida.
- **Aplicació Android (Fase 10)**: GPS natiu, fotos amb la càmera o la galeria, fitxers al menú «Compartir», «Navegar-hi» amb l'app de mapes del mòbil i botó «Enrere».
- Emmagatzematge local amb Dexie / IndexedDB.

## Preparar el projecte

Requereix Node.js 22 o superior (les ordres de Capacitor ho necessiten).

```bash
npm ci
npm run dev
npm test
npm run build
```

## Generar l'HTML d'un sol fitxer

```bash
npm run build:embedded
```

Aquesta és la compilació **de prova**. Utilitza una base de dades independent anomenada `gestio-apicola-pro-test-v09`, per no modificar les dades de la versió estable.

Quan la versió de prova estiga validada, es pot generar la compilació de producció:

```bash
npm run build:embedded:release
```

Aquesta compilació utilitza el nom de base de dades estable `gestio-apicola-pro` i executa la migració v9 sobre les dades existents. **Abans d'obrir-la amb dades reals, exporta una còpia de seguretat des de Configuració.**

Els HTML resultants es creen a `dist-embedded/index.html`.

## Aplicació Android (Fase 10)

**APK de proves sense instal·lar res:** cada canvi de la PR o de `main` el compila GitHub Actions («APK Android»). Es descarrega a la pestanya *Actions* → execució → *Artifacts*. Instruccions completes i signatura estable a `ACTUALITZACIO-0.13.0.md`.

**Amb Android Studio** (JDK 21 i SDK d'Android):

```bash
npm ci
npm run android:sync     # compila la web sense Service Worker (dist-android) i la copia a android/
npx cap open android     # obre Android Studio
npm run android:apk      # o bé: APK de proves a android/app/build/outputs/apk/debug/
```

Les icones es tornen a generar amb `python3 scripts/android-resources.py` (cal Pillow).

## Notes

- El ZIP conté el codi font del projecte; no és encara l'HTML compilat.
- La compilació i les proves s'han d'executar en un entorn amb les dependències instal·lades.
- Mantín una còpia de l'HTML estable i de les còpies de seguretat abans de qualsevol migració.
