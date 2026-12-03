// Versió allotjada dins d'una pàgina publicada i aplicació Android (Fase 10): no hi ha Service Worker, així que no hi ha avisos d'actualització.
const noop = () => undefined;

export function useRegisterSW() {
  return {
    offlineReady: [false, noop] as [boolean, (value: boolean) => void],
    needRefresh: [false, noop] as [boolean, (value: boolean) => void],
    updateServiceWorker: async () => undefined,
  };
}
