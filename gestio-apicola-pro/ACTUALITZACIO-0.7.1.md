# Actualització 0.7.1 — Fase 5.2 (continuació)

## Novetats
- **Edició de revisions**: totes les revisions de l'historial tenen botó «Editar». S'hi poden corregir la data de visita, els treballs, les observacions i la pròxima visita prevista, amb el mateix control de concurrència per versió que la resta de l'aplicació (si la revisió ha canviat en un altre procés, l'edició es rebutja).
- **Edició completa d'incidències**: tipus, gravetat, títol, descripció, actuació realitzada i data i hora. La data de les incidències noves es pot **emplaenar amb una data anterior** (abans quedava fixada al moment present) i es pot triar hora exacta, útil per a robatoris, incendis o danys ocorreguts hores o dies abans.
- **Historial del rusc ampliat**: la fitxa de cada rusc ara reuneix, en un sol llistat cronològic, els canvis del rusc mateix i els esdeveniments de les seves reines (amb l'identificador, p. ex. «Reina Blau-26: Estat: Activa → Perduda»), els tractaments, les alimentacions i les divisions en què participa com a origen o destinació.
- **Cerca global ampliada**: la barra de cerca superior ara troba, a més d'apiaris i ruscos, **reines** (per identificació, procedència o línia genètica), **tractaments** (per producte, dosi, tipus com «varroa», via com «tires» o rusc) i **alimentacions** (per tipus com «síropa», quantitat o rusc). Cada resultat enllaça directament al mòdul corresponent ja filtrat per aquell rusc.

## Comprovacions de qualitat
- El servei de revisions i incidències valida en editar els mateixos rangs que en l'alta (dates vàlides i no futures per a revisions, tipus i gravetat permesos, títol i descripció obligatoris, límits de longitud), i continua exigint la versió esperada del registre.
- Les dates de revisió es desen com a mitjanit local del dia triat: mai no queden «futures» en registrar-les al matí, i sempre es mostren amb el dia correcte independentment del fus horari.
- Els registres de la paperera no surt a la cerca, com abans.

## Dades i compatibilitat
- **No hi ha canvi d'esquema**: aprofita les taules i els índexos de la v7 (reines, tractaments, alimentacions, divisions). Les dades existents no es toquen.
- L'historial ampliat del rusc es construeix sobre el registre de canvis ja existent: no hi ha res a migrar.

## Compilació
```bash
npm ci
npm test
npm run build
npm run build:embedded
```

Per a la versió de prova en HTML únic: `dist-embedded/index.html`.
