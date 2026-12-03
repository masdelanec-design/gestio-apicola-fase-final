# Actualització 0.9.0 — Fase 7: intercanvi entre dispositius

## Novetats

- **Mòdul «Còpies i intercanvi»** (menú lateral, secció Gestió): moure les dades entre dispositius amb un fitxer, sense connexió ni servidor. Dues menes de fitxer:
  - **Complet**: tot l'estat del dispositiu — per a un dispositiu nou o per referar-ne un de buit.
  - **Incremental**: només el canviat des de l'últim fitxer creat en aquest dispositiu — el fitxer és petit i l'altre dispositiu hi afegeix el que li falta. La pantalla sempre diu des de quan.
- **Combinar no és restaurar**: restaurar (Configuració) substitueix-ho tot; combinar (aquest mòdul) fusiona. Res no s'esborra mai: per cada registre guanya la versió més nova (**versions, no rellotges**), els locals més nous es conserven i l'informe diu què s'ha aplicat, què ja hi era i si s'han trobat dues edicions divergents amb la mateixa versió (es conserva el valor local i s'avisa).
- **Xifrat opcional amb contrasenya** en crear el fitxer: PBKDF2-SHA256 (150.000 iteracions) + AES-GCM. El manifest del ZIP continua sent llegible sense contrasenya (quin dispositiu el va crear, quan, quants registres porta); el contingut, no. Sense la contrasenya no hi ha manera de recuperar-lo.
- **Còpies de seguretat en ZIP**: «Crear còpia de seguretat» (Configuració) ara desa un ZIP amb el JSON comprimit; «Restaurar des d'un fitxer» accepta ZIP i també els JSON antics.
- El registre de canvis es fusionen sense duplicats (es dedueixen per identificador), conservant l'autoria i el dispositiu d'origen: l'historial de cada rusc i apiari segueix sent complet després de combinar.

## Com funciona la combinació (i què no fa)

- Validació abans de tocar res: cada registre amb les regles del domini, les referències (rusc→apiari, reina→rusc, responsable→treballador…) comprovades contra el dispositiu i el fitxer alhora, i el manifest ha de coincidir amb el contingut. Si alguna cosa falla, no canvia res (una sola transacció).
- **Límits coneguts i avisats**: si dos dispositius canvien el mateix registre de forma divergent, es conserva el de la versió més alta (o el local si empaten versió) i l'informe ho diu; anomalies creuades (p. ex. dues reines actives al mateix rusc, una de cada dispositiu) no es detecten en combinar — la comprovació d'integritat de Configuració les mostra; i les dades locals del dispositiu mai no van xifrades (només els fitxers).
- Cal un context segur (https, localhost o Capacitor) per al xifrat; la descàrrega de fitxers no funciona a la versió allotjada ni a Android (s'avisa a la pantalla).

## Dades i compatibilitat

- **Cap migració**: l'esquema continua a la v8. Totes les taules ja tenien índex per `updatedAt` i el registre de canvis per `at`, que és el que fa servir l'incremental.
- La marca de l'últim intercanvi viu a `meta` (clau `lastExchangeAt`): és del dispositiu, no de les dades — restaurar una còpia no la fa perdre ni la corromp.
- Els fitxers d'intercanvi antics (JSON de còpia) i els ZIP de Configuració es poden combinar igualment des del mòdul.

## Compilació
```bash
npm ci
npm test
npm run build
npm run build:embedded
```

Per a la versió de prova en HTML únic: `dist-embedded/index.html` (base de dades de prova `gestio-apicola-pro-test-v08`).
