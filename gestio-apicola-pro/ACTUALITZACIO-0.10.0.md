# Actualització 0.10.0 — Fase 8: mapa, GPS, fotografies i lectura del QR

## Novetats

- **Mòdul «Mapa»** (menú lateral, secció Gestió): tots els apiaris amb coordenades, sobre un llenç que **funciona sense connexió** — cap tessel·la ni mapa extern: les posicions surten de les coordenades guardades de cada apiari, amb la correcció de latitud i una escala comuna perquè **les proporcions del terreny es respectin**.
  - Els marcadors són clicables i obren la fitxa de l'apiari; la llista de sota enllaça cada apiari amb el seu botó «Navegar-hi» (obre el navegador de mapes del dispositiu — això sí que cal connexió).
  - Des de la fitxa de l'apiari, «Veure al mapa» el **destaca** i indica quin és el **més proper i a quina distància** (en metres o quilòmetres).
  - Els apiaris sense coordenades queden en una llista a part amb l'accés directe per afegir-les.
- **Ubicació amb GPS**: al formulari de l'apiari, el botó «Capturar la ubicació amb el GPS» omple la latitud i la longitud del dispositiu i n'informa de la precisió (± metres) abans de desar; també es poden escriure a mà. Si el dispositiu no té geolocalització, el botó no surt (res no es simula).
- **Fotografies** a la fitxa de cada apiari i de cada rusc:
  - Es trien amb la càmera o la galeria del dispositiu i es **redueixen i comprimeixen** en desar-les: com a màxim 1.600 px de costat i JPEG al 85 % de qualitat — la base de dades no creix sense control.
  - Galeria amb miniatures; el visor gran mostra la imatge amb la seva mida en píxels i kB, i permet editar **la data i les observacions** (la imatge mai no es canvia), enviar-la a la paperera i restaurar-la des de la paperera com tots els registres.
  - Cada fotografia queda enllaçada a l'apiari o al rusc al qual pertany, amb data, observacions i mides reals del Blob desat (la mida declarada es valida contra el Blob real).
- **Les fotografies viatgen amb les dades**: dins les còpies de seguretat i els fitxers d'intercanvi (complets i incrementals), serialitzades com a base64; en restaurar o combinar es tornen a convertir en imatges. Les còpies antigues s'importen amb la taula buida, sense tocar res més.
- **Lectura del codi QR del rusc**: des de «Ruscos», el botó «Llegir el codi QR» encén la càmera del darrere, llegeix el codi i obre la fitxa del rusc que el té assignat; si cap rusc no el té, s'explica com assignar-lo. El panell es pot cancel·lar en qualsevol moment i el vídeo s'atura sempre. Només surt als navegadors amb lector de codis (Chrome/Android); als altres, res.

## Com funciona (i què no fa)

- El **mapa és esquemàtic**: una grael·la amb els apiaris a les seves posicions relatives exactes, no cartografia amb carrers ni imatges. La navegació per arribar-hi s'obre amb el navegador extern del dispositiu.
- Les **fotografies es vinculen a apiaris i ruscos**, no a revisions ni reines: la fotografia d'una placa o d'una reina es fa des de la fitxa del rusc corresponent.
- Afegir i gestionar fotografies requereix el **permís de gestió** (`manage_inventory`: propietari i encarregat); el treballador de camp les pot veure però no afegir-les.
- La comprovació d'integritat, la paperera, les còpies i l'intercanvi cobreixen les fotografies des del primer moment; l'esquema passa a la **v9** amb una migració que només afegeix la taula buida (cap altra dada no es toca).
- Límit conegut: Safari pot esborrar dades de llocs no instal·lats després de dies sense ús (com abans); passar les fotos al sistema de fitxers de Capacitor es valora a la Fase 10.

## Correccions

- Visor de fotografies: després de desar una edició, el visor passa a la versió actualitzada; abans, esborrar-ne una de seguida toparia amb una versió obsoleta i calia tancar i tornar a obrir.

## Dades i compatibilitat

- **Migració v8 → v9** (taula `photos` amb índexs per objecte enllaçat i data de captura; el registre de canvis admet l'entitat `photo`): es fa sola en obrir l'app i queda apuntada al registre d'operacions.
- Les còpies de seguretat i intercanvis fets amb versions anteriors s'importen sense les fotos (taula buida); cap dada anterior no es perd.
- La base de dades de la versió de prova embedded passa a `gestio-apicola-pro-test-v09`; l'estable continua sent `gestio-apicola-pro`.

## Compilació
```bash
npm ci
npm test
npm run build
npm run build:embedded
```

Per a la versió de prova en HTML únic: `dist-embedded/index.html` (base de dades de prova `gestio-apicola-pro-test-v09`).

## Verificació

- Comprovació de tipus (`tsc --noEmit`) sense errors.
- **204 proves** (29 noves respecte a les 175 de la 0.9.0): servei de fotografies, serialització Blob↔base64, còpies i intercanvis amb fotografies (viatge complet i combinació), migració v9, projecció del mapa i distàncies, i interfície del mapa i de les fotografies.
- Compilació de producció (Service Worker) i compilació embedded d'un sol fitxer.
