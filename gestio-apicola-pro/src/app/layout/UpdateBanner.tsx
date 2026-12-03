import { useRegisterSW } from 'virtual:pwa-register/react';

/** Avisos del Service Worker. L'actualització mai no es fa sola: l'usuari decideix quan recarregar. */
export function UpdateBanner() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!offlineReady && !needRefresh) return null;

  return (
    <div className="banner" role="status">
      {needRefresh ? (
        <>
          <p>Hi ha una versió nova de l'aplicació. Les teves dades no es modifiquen.</p>
          <button type="button" className="btn" onClick={() => updateServiceWorker(true)}>Actualitza ara</button>
          <button type="button" className="btn btn--quiet" onClick={() => setNeedRefresh(false)}>Més tard</button>
        </>
      ) : (
        <>
          <p>L'aplicació ja funciona sense connexió.</p>
          <button type="button" className="btn btn--quiet" onClick={() => setOfflineReady(false)}>Entesos</button>
        </>
      )}
    </div>
  );
}
