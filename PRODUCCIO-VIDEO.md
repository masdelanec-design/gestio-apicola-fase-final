# Producció del vídeo promocional (90 s)

Guia completa per gravar, muntar i exportar el vídeo de **Gestió Apícola Pro**.
Tot el que es mostra ha de ser **real**: l'app de veritat, dades pròpies i
gravacions de camp fetes per tu. Res d'interfícies inventades ni de xifres
inventades presentades com a reals.

---

## 1. On està l'app i com es compila

Estat verificat en aquesta branca:

| Comprovació | Resultat |
|---|---|
| `npm ci` | ✅ depèndencies instal·lades (Node 22) |
| `npm run typecheck` | ✅ cap error de tipus |
| `npm test` | ✅ **272 proves** (45 fitxers) passen |
| `npm run build` / `build:android` | ✅ `dist/` i `dist-android/` generats |
| `npm run dev` | ✅ servidor de desenvolupament en marxa |

### APK (compilada des del codi del repositori)

L'APK de proves la compila **GitHub Actions** des del codi d'aquest mateix
repositori (no cal Android Studio per obtenir-la):

1. Obre **Actions → «APK Android»** a GitHub.
2. Baixa l'artefacte `gestio-apicola-pro-0.13.0-proves.apk` de l'execució
   de la branca o de `main` (dura ~3 minuts; els artefactes viuen 30 dies).
   Des de línia de comandes:

   ```bash
   gh run list --workflow="APK Android" --limit 1
   gh run download <ID> -n "gestio-apicola-pro-0.13.0-proves.apk" -D .
   ```

3. Instal·la **només** APK que tu has vist sortir d'aquest codi:

   ```bash
   adb install -r gestio-apicola-pro-0.13.0-proves.apk
   ```

   > L'APK de proves és *debug*; si cada execució signa amb una clau nova,
   > no s'instal·la damunt d'una altra execució (cal desinstal·lar i es
   > perdrien les dades). Fes una còpia de seguretat des de Configuració
   > abans de canviar d'APK. **No instal·lis APK descarregats de llocs que
   > no siguen aquest repositori.**

### Amb Android Studio (per desenvolupar)

```bash
npm ci
npm run android:sync     # web de l'APK (sense Service Worker) + cap sync
npx cap open android     # obre Android Studio → JDK 21 i SDK d'Android
npm run android:apk      # o bé APK de proves a android/app/build/outputs/apk/debug/
```

Prova en mòbil real: activa **Opcions de desenvolupador → Depuració USB**,
connecta el telèfon i prem **Run** a Android Studio (o `adb install -r`).

---

## 2. Gravació de les pantalles reals (al mòbil)

Aquesta és la gravació que es farà servir al vídeo final. Les gravacions de
`video/gravacions/` són **esbós de referència** (app real, però dades de
demostració i enregistrades des d'un navegador): útils per assajar el muntatge,
no per ensenyar-les com a dades teves.

### Preparació del mòbil

- Mode avió + Wi‑Fi (l'app funciona sense connexió) i notificacions amagades.
- Bateria neta i sense icones brutes a la barra d'estat.
- Dades **reals teves** a l'app (apiaris, ruscos, revisions pròpies). Si una
  dada és de mostra, no la ensenyis com a real.

### Enregistrament

- Gravació de pantalla **nativa** del mòbil (vertical,1080 o més), o bé des
  de l'ordinador amb el mòbil connectat:

  ```bash
  scrcpy --record pantalla-ruscos.mp4
  ```

- 4–6 clips **curts, lents i nets** (10–20 s cadascun), un gest per clip:

  | # | Clip | Què s'ha de veure | Ruta de l'app |
  |---|------|-------------------|---------------|
  | 1 | Llista d'apiaris | Llistat amb targetes, scroll lent | `Apiaris` |
  | 2 | Fitxa d'un rusc | Dades, color de reina, historial | `Ruscus` → un rusc |
  | 3 | Acció real | Registrar una revisió i veure-la aparèixer | `Revisions` |
  | 4 | Tauler | Comptes i força de les colònies | `Tauler` |
  | 5 | Informes o mapa | Filtres, estadístiques o mapa offline | `Més → Informes / Mapa` |
  | 6 | Cerca global | Cerar un rusc o una reina | barra superior |

- Mou els dits a ritme lent; deixa que cada pantalla s'assenti1–2 s abans de
  tocar res. Res de mans tremolades ni salts bruscos.

---

## 3. Gravació de camp (apicultura)

Amb mòbil o càmera, **en horitzontal**, **4K si pots**. Sense cartells, logos
ni xifres dins la imatge.

| Pla | Què | Durada |
|-----|-----|--------|
| Macro | Abelles treballant al quadre (focus net, poca profunditat de camp) | 6–8 s |
| Inspecció | Vel, guants i fumador en ús; mans obrint el rusc | 10–12 s |
| Pla ampli | Tot l'apiari amb les arnes i l'entorn | 8–10 s |
| Mòbil al camp | Mans sostenint el mòbil; **pantalla apagada o d'un color neutre** (després hi anirà la captura real de l'app) | 5 s |
| Posta de sol | Sobre les arnes, **pla quiet de15 s**, sense text ni moviment | 15 s |

Consells: llum de sol de costat o daurada per a la macro,1/50 s de
shutter per a moviment natural, foc manual perquè no piqui l'exposició, i
tripode (o braços recolzats) per al pla quiet de la posta de sol.

---

## 4. Muntatge a DaVinci Resolve (gratis)

### Configuració del projecte

- **1920×1080**, **25 fps** (o30, tria'n un i mantén-lo), timeline
  **Individual Clip** o **Timeline30 fps** segons prefereixis; el mateix per a
  tot el projecte.
- Deixa **lliure el terç inferior** (≈35 % de l'alçada) per a títol,
  subtítol i crida a l'accació: no situis cares ni detalls importants a baix.

### Escaleta de90 segons

| Temps | Pla | Origen | Títol al terç inferior |
|-------|-----|--------|------------------------|
| 0:00–0:07 | Macro d'abelles al quadre | Gravació de camp | **Gestió Apícola Pro** |
| 0:07–0:18 | Inspecció amb vel, guants i fumador | Gravació de camp | Tot el que passa a l'apiari, al teu mòbil |
| 0:18–0:27 | Pla ampli de l'apiari | Gravació de camp | *(sense text)* |
| 0:27–0:32 | Mans amb el mòbil, pantalla neutra | Gravació de camp | *(sentit: aquí hi cau la captura real)* |
| 0:32–0:44 | **Tall a la gravació real**: tauler i filtre d'apiari | Gravació de pantalla | Dades al dispositiu, sense connexió |
| 0:44–0:55 | Llista d'apiaris → fitxa d'un rusc | Gravació de pantalla | Apiaris, ruscos i reines |
| 0:55–1:08 | Acció real: registrar una revisió | Gravació de pantalla | Revisions, tractaments i alimentacions |
| 1:08–1:16 | Detall d'eines (fumador, quadre) | Gravació de camp | *(sense text)* |
| 1:16–1:30 | Posta de sol, pla quiet | Gravació de camp | **Informes CSV, Excel i PDF** · CTA: «Disponible per a Android» |

- **On surt el telèfon amb pantalla buida**, substitueix-la per la gravació
  real (màscara o retall seguint els límits de la pantalla). Si no encaixa,
  talla a **pantalla completa** de l'app (les gravacions de
  `video/gravacions/` ja són verticals1080×2400 i serveixen d'esbós).
- Escriu **només el que l'app fa de veritat**: sense promeses de funcions que
  no existeixen. Frases segures: «sense connexió», «dades al dispositiu»,
  «mapa i GPS offline», «informes CSV, Excel i PDF», «còpies i intercanvi
  entre dispositius».

### So

- Música **lliure de drets** (p. ex. YouTube Audio Library, Pixabay Audio).
- Ambient d'abelles **baix** per sota de la música (−20 dB aprox.).
- Sense veu que prometi funcions que no existeixen; si no hi ha locució,
  millor.

### Formats finals:16:9 i9:16

1. Exporta el **màster16:9** (1920×1080).
2. **Duplica** la línia de temps a **1080×1920**, centra el subjecte de cada
   pla (les gravacions de pantalla verticals ja hi encaixen; els plans de camp
   horitzontals es recorden **centrant el subjecte** al mig). **No estiris**
   la imatge: retalla o emplena amb difuminat del mateix pla.
3. Deixa el terç inferior lliure també al9:16 (hi cap el mateix text).

### Exportació

| Sortida | Códec | Resolució | Bitrate |
|---------|-------|-----------|---------|
| Màster16:9 | H.264 (o ProRes422 si vols màster) |1920×1080@25 |15–20 Mbps |
| Tall9:16 | H.264 |1080×1920@25 |12–15 Mbps |

---

## Annex A — Gravacions de referència (`video/gravacions/`)

Generades amb `gestio-apicola-pro/scripts/record-video.mjs`: obren **l'app de
veritat** en un navegador sense interfície (headless) amb **dades de
demostració** («Apiari de prova», textos amb «demostració») i n'enregistren
les pantalles.

| Arxiu | Durada | Contingut |
|-------|--------|-----------|
| `01-tauler.mp4` |12 s | Tauler: filtre d'apiari canvia els comptes |
| `02-llista-apiaris.mp4` |14 s | Llista d'apiaris → fitxa de l'apiari |
| `03-fitxa-rusc.mp4` |17 s | Fitxa del rusc P‑04: reina verd, tractament, historial |
| `04-revisio.mp4` |19 s | Acció real: escriure i desar una revisió, aparèixer a l'historial |
| `05-informes.mp4` |17 s | Informes: filtres, resum, producció i detall |
| `06-mapa.mp4` |14 s | Mapa offline dels dos apiaris |

Especificacions: **1080×2400 (9:20),25 fps, H.264/MP4**.
**Disclaimer**: dades de demostració i captura des d'escriptori; per al vídeo
final, grava al mòbil amb les teves dades reals (secció2).

### Regenerar-les

```bash
cd gestio-apicola-pro
npm i -D puppeteer-core @sparticuz/chromium @ffmpeg-installer/ffmpeg
npm run dev &                # servidor a l'atzar5173
node scripts/record-video.mjs
# KEEP_FRAMES=1 per conservar els frames intermedis (debug)
```

## Annex B — On queda cada cosa

- `video/gravacions/*.mp4` — gravacions de referència (no entren a Git).
- `gestio-apicola-pro/scripts/record-video.mjs` — script que les genera.
- `.github/workflows/android.yml` — compilació de l'APK a Actions.
