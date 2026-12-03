export function StartupError({ error }: { error: unknown }) {
  const detail = error instanceof Error ? error.message : String(error);
  return (
    <main className="fatal">
      <h1>No s'ha pogut obrir la base de dades del dispositiu</h1>
      <p>Les dades no s'han modificat. Les causes habituals són una finestra de navegació privada, el magatzem del navegador bloquejat o el dispositiu sense espai.</p>
      <p className="muted">Detall tècnic: {detail}</p>
      <p><button type="button" className="btn" onClick={() => window.location.reload()}>Tornar-ho a provar</button></p>
    </main>
  );
}
