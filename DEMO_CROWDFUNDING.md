# Demo audiovisual — GESTIÓ APÍCOLA PRO

Aquesta branca prepara una demo web temporal per a la campanya de crowdfunding.

## Aïllament i dades

- Base de dades IndexedDB exclusiva: `gestio-apicola-pro-demo-crowdfunding`.
- Dades generades automàticament i fictícies, identificades amb el sufix `DEMO`.
- No importa dades de la versió estable ni modifica cap base de dades existent.
- La interfície mostra un avís persistent «DEMO AUDIOVISUAL».
- Aquesta demo no s'ha d'utilitzar per a treball real.

## Compilació local

Des de `gestio-apicola-pro/`:

```bash
npm ci
npm run build:demo
npm run preview
```

La compilació queda a `dist-embedded/index.html`.

## Publicació

El workflow `.github/workflows/demo-crowdfunding.yml` executa typecheck, proves, construeix l'HTML d'un sol fitxer i el publica a GitHub Pages quan hi ha canvis en aquesta branca. La publicació necessita que GitHub Pages estiga configurat amb «GitHub Actions» com a font. El workflow de PR només valida; la publicació s'executa amb pushes a aquesta branca.

## Important

No fusionar aquesta branca a `main` com a part de la versió comercial. És un escenari temporal de producció audiovisual.
