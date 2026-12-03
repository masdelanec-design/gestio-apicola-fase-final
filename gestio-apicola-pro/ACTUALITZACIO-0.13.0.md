# GESTIÓ APÍCOLA PRO — VERSIÓ 0.13.0 (FASE 10: APLICACIÓ ANDROID)

L'aplicació ja es pot instal·lar al mòbil Android com una aplicació nativa (APK). És la mateixa aplicació, amb les mateixes dades i funcions, però el GPS, la càmera i els fitxers fan servir les funcions natives del mòbil. Funciona sense connexió i sense cap servidor, com fins ara.

## 1. Com obtenir i instal·lar l'APK
1. A GitHub, obriu la pestanya **Actions** del repositori i entreu a l'última execució correcta de **«APK Android»** (es fa sola a cada canvi de la PR o de `main`; també es pot llançar a mà amb «Run workflow» quan el fitxer ja sigui a `main`).
2. A baix de tot, a **Artifacts**, descarregueu `gestio-apicola-pro-0.13.0-proves.apk`. GitHub el dona dins d'un ZIP: descomprimiu-lo. Es conserva 30 dies.
3. Passeu l'APK al mòbil (cable, Drive, correu…) i obriu-lo. Android demanarà permetre **«instal·lar aplicacions desconegudes»** per a l'app amb què l'obriu (Fitxers, Chrome o Drive). Requereix Android 7 o superior.
4. La primera vegada que feu servir el GPS o la càmera, Android en demanarà el permís. Per al GPS, trieu **«Precisa»**.

**Important: les dades del navegador no passen soles a l'aplicació.** L'APK té la seva pròpia base de dades. Per portar-hi les dades que ja teniu: al navegador, *Configuració → Crear còpia de seguretat*; a l'aplicació Android, *Configuració → Restaurar* amb aquell fitxer (o *Còpies i intercanvi* per combinar-les).

### Actualitzacions i signatura (llegiu-ho abans de posar-hi dades reals)
Android només instal·la un APK nou damunt de l'anterior (conservant-ne les dades) si tots dos estan signats amb **la mateixa clau**.
- **Sense configurar res**, cada compilació de GitHub fa servir una clau nova: per instal·lar-ne una altra, caldria desinstal·lar l'app, **i això esborra les seves dades**. L'execució ho avisa i el resum diu «Signatura: temporal». Serveix per provar l'app.
- **Per fer-la servir amb dades reals**, creeu una clau de proves fixa i deseu-la com a secret del repositori (només ho pot fer el propietari; el repositori és públic i la clau **no** s'ha de pujar mai al codi):
  1. En un ordinador amb Java (o Android Studio), executeu
     `keytool -genkeypair -v -keystore debug.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"`.
     Si ja teniu Android Studio, també serveix el fitxer `~/.android/debug.keystore`.
  2. Convertiu-lo a text: `base64 -w0 debug.keystore` (a macOS, `base64 -i debug.keystore`).
  3. A GitHub, aneu a *Settings → Secrets and variables → Actions → New repository secret*. Poseu-hi el nom `ANDROID_DEBUG_KEYSTORE_BASE64` i, com a valor, el text del pas anterior. Guardeu el fitxer `debug.keystore` en un lloc segur.
  A partir d'aquí, el resum de cada compilació diu «Signatura: estable» i cada APK s'instal·la damunt de l'anterior sense perdre res.
- En tots els casos: **feu una còpia de seguretat abans d'instal·lar una versió nova.**
- Per publicar-la a Google Play caldrà una clau de publicació diferent (i, possiblement, un identificador de paquet definitiu). Com que Android la considerarà una altra signatura, el pas de l'APK de proves a la versió de Google Play es farà amb còpia de seguretat i restauració.

## 2. Què canvia dins de l'aplicació Android
| Funció | Navegador (com fins ara) | Aplicació Android (nou) |
|---|---|---|
| **GPS** (ubicació de l'apiari) | `navigator.geolocation` | Connector natiu (`@capacitor/geolocation`): demana el permís, una lectura per segon d'alta precisió amb Google Play Services, i la mateixa captura precisa amb mitjana de la v0.12.0. Si només es permet la ubicació aproximada, l'app ho indica amb l'avís de precisió baixa. |
| **Fotografies** | Selector de fitxers del navegador | Botons **«Fer una fotografia»** (càmera nativa) i **«Triar de la galeria»** (selector de fotos d'Android). Mateixa compressió: 1.600 px, JPEG 85 %. Cancel·lar no dona cap error. |
| **Còpies de seguretat, intercanvi, CSV i Excel** | Descàrrega | El fitxer es prepara al mòbil i s'obre el menú **«Compartir»** d'Android: desar-lo a Drive o a Fitxers, o enviar-lo per correu, WhatsApp, Quick Share… Si es tanca el menú sense triar, l'app avisa que el fitxer no s'ha desat. Abans, a Android aquests botons estaven desactivats. |
| **Informe per imprimir / PDF** | Finestra d'impressió | **«Compartir l'informe»** com a pàgina web: s'obre amb el navegador i s'imprimeix o es desa com a PDF. (El WebView d'Android no pot imprimir directament.) |
| **«Navegar-hi»** (mapa i fitxa de l'apiari) | Google Maps al web | Enllaç `geo:` amb el nom de l'apiari: Android obre l'app de mapes o navegació que es triï (Google Maps, Organic Maps, OsmAnd, Waze…), també les que funcionen sense connexió. |
| **Botó «Enrere» d'Android** | — | Torna a la pantalla anterior; a la primera, minimitza l'app (no la tanca, perquè un formulari a mitges no es perdi). |
| **Icona i pantalla d'inici** | Icona PWA | Icona adaptativa (hexàgon de mel sobre propòlis, la mateixa de la PWA) i pantalla d'inici amb els colors de l'app. Barres del sistema amb el color de l'app. |
| **Lectura del QR** | `BarcodeDetector` + càmera | El mateix, dins del WebView, amb el permís de càmera d'Android. Si el WebView del mòbil no té `BarcodeDetector`, el botó no surt (com als navegadors que no el tenen). |
| **Actualitzacions** | Service Worker amb avís «Actualitza ara» | Sense Service Worker: els fitxers ja són dins de l'APK i les versions noves arriben amb un APK nou. |

**Permisos que demana l'APK:** ubicació (precisa i aproximada) per al GPS, càmera per al QR (les fotos les fa l'app de càmera del sistema) i Internet. Aquest últim és necessari perquè el WebView carregui l'app; l'app no es connecta a cap servidor. El GPS i la càmera no són obligatoris: l'app s'instal·la igual en dispositius que no en tenen.

## 3. Canvis tècnics
- **Projecte Android** (`android/`, Capacitor 8.6): identificador `cat.gestioapicola.pro` (provisional, com ja deia `capacitor.config.ts`), Android 7+ (minSdk 24), targetSdk 36.
  - La versió de l'APK surt de `package.json` (versionName 0.13.0, versionCode 1300 = major·10000 + minor·100 + pegat, sempre creixent).
  - Permisos i `uses-feature` no obligatoris al manifest.
  - Colors i pantalla d'inici a `res/values`.
  - Icones generades amb `scripts/android-resources.py` a partir de la geometria de `public/favicon.svg`.
- **Web de l'APK**: `npm run build:android` (mode `android` de Vite) genera `dist-android/` sense Service Worker ni manifest PWA; el registre del Service Worker es substitueix pel mateix stub de la versió allotjada. `npm run build` (PWA) i `npm run build:embedded` no canvien.
- **Capa de plataforma** (`src/platform/`), amb una implementació web i una de nativa a cada fitxer; la resta de l'app no sap on s'executa:
  - `files.ts`: a Android, memòria cau de l'app + `@capacitor/share`. Base64 per trossos per a fitxers grans, noms segurs, i només es guarda l'última exportació a la memòria cau. Ara és asíncron i els errors es mostren a la pantalla.
  - `geolocation.ts`: `@capacitor/geolocation` amb permís, `interval`/`minimumUpdateInterval` d'1 s (sense aquests valors, el connector espera 30 s entre lectures) i missatges per codi d'error. Aturar abans que respongui el permís no deixa el GPS encès.
  - `nativeCamera.ts` (nou): `Camera.takePhoto` i `Camera.chooseFromGallery` (API actual del connector, no la `getPhoto` obsoleta).
  - `nativeShell.ts` (nou): botó «Enrere» (`@capacitor/app`) i pantalla d'inici (`@capacitor/splash-screen`; es tanca en quant l'app s'ha dibuixat, amb 3 s de límit de seguretat).
  - `navigation.ts` (nou) i `geoUri()` a `domain/geo.ts`.
- **Dependències noves** (connectors oficials de Capacitor, versió 8, la mateixa que el `@capacitor/core` que ja hi havia): `@capacitor/android`, `app`, `camera`, `filesystem`, `geolocation`, `share` i `splash-screen`. `@capacitor/core` i `@capacitor/cli` passen de 8.6.2 a 8.6.3. `npm audit`: 0 vulnerabilitats.
- **GitHub Actions** (`.github/workflows/android.yml`): `npm ci`, comprovació de tipus, totes les proves, compilació Android (falla si hi hagués Service Worker), `cap sync`, JDK 21, `./gradlew assembleDebug`. Publica l'APK com a artifact, amb la mida, el tipus de signatura i el SHA-256 al resum.
- Sense canvis a la base de dades (esquema v9) ni a les còpies o els intercanvis.

## 4. Proves executades (resultats reals)
- `npm run typecheck`: sense errors.
- `npm test`: **45 fitxers, 272 proves superades** (253 de la v0.12.0 + 19 noves), sense avisos a la consola.
- `npm run build` (PWA), `npm run build:embedded` i `npm run build:android` (sense `sw.js`): correctes. La PWA ara precarrega 26 entrades: les 21 d'abans més 5 fragments petits (11 kB en total) amb les implementacions web dels connectors, que al navegador no s'arriben a fer servir.
- `npx cap sync android`: correcte, amb els 6 connectors detectats.
- **Compilació de l'APK a GitHub Actions** (execucions reals de la PR #5): totes les passes correctes, unes 2,5 min.
  - La comprovació automàtica de l'APK amb `aapt2` dona: paquet `cat.gestioapicola.pro`, versionCode 1300, versionName 0.13.0 i targetSdk 36.
  - Permisos: `INTERNET`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` i `CAMERA`, més `ACCESS_NETWORK_STATE` (l'afegeix el connector de geolocalització) i el permís intern que AndroidX afegeix a totes les apps.
  - 22 fitxers web dins de l'APK, sense Service Worker. Mida: 8,8 MB (7,8 MB l'artifact comprimit).
  - Com que encara no hi ha el secret de la clau estable, l'execució avisa que la signatura és temporal.

Proves noves:
- `src/platform/native.test.ts` (13), amb els connectors simulats:
  - **Fitxers**: base64 exacte (també amb 300 kB, comparat amb Node); CSV amb BOM en UTF-8; menú de compartir amb l'URI del fitxer; cancel·lació i falta d'espai amb missatge clar; al navegador, descàrrega normal sense connectors.
  - **GPS**: permís, opcions (interval d'1 s), lectures, temps esgotat ignorat, ubicació desactivada, només aproximada, denegat; aturar abans del permís o abans que el GPS respongui no deixa cap captura activa.
  - **Càmera**: càmera i galeria, tipus d'imatge, cancel·lació i permís denegat.
  - **Sistema**: botó «Enrere» i pantalla d'inici; `geo:` amb el nom.
- `src/app/android.ui.test.tsx` (6), l'app sencera en mode Android:
  - **Foto**: es fa amb la càmera i queda desada a la galeria de l'apiari; cancel·lar no mostra cap error.
  - **Navegació**: «Navegar-hi» amb `geo:`.
  - **Còpia de seguretat**: es comparteix, és un ZIP real i es mostra l'avís si es tanca el menú.
  - **Informes**: el CSV i l'informe HTML es comparteixen.
  - **GPS**: captura nativa encara que el WebView no tingui `navigator.geolocation`.
- **Regressió**: les proves de fotografies, intercanvi, mapa, GPS i informes del navegador continuen passant sense modificar-les.

## 5. Limitacions i notes
- **Prova en un mòbil real**: des d'aquest entorn no es pot instal·lar l'APK en un mòbil. Recomano provar, com a mínim: permís i captura del GPS a cel obert, foto amb la càmera i de la galeria, còpia de seguretat desada a Drive o Fitxers i restaurada, informe compartit, botó «Enrere», i el QR.
- **QR a Android**: depèn que el WebView del mòbil tingui `BarcodeDetector`. El lector natiu oficial (`@capacitor/barcode-scanner`) requereix Capacitor 9; si el botó no surt en algun mòbil, el pas següent seria actualitzar a Capacitor 9 i afegir-lo.
- **Fotografies dins de la base de dades**: continuen a IndexedDB, que a l'APK és dins de l'emmagatzematge privat de l'app; Android no l'esborra per falta d'ús, com pot fer Safari amb les webs. Passar-les a fitxers del sistema no és necessari ara.
- **iPhone**: no inclòs (cal un Mac amb Xcode i un compte d'Apple Developer). El codi de plataforma ja està preparat per afegir-lo.
- Avís existent de mida del fragment JS en compilar (> 500 kB), no bloquejant.
