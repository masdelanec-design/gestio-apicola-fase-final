import { Capacitor } from '@capacitor/core';

export type RuntimePlatform = 'android' | 'ios' | 'web';

/**
 * Únic punt on l'app pregunta «on s'executa?». Les capacitats natives (càmera, GPS, fitxers, notificacions)
 * s'afegiran a aquesta carpeta a les Fases 8-10 amb una interfície comuna i dues implementacions (web i Capacitor).
 */
export const getPlatform = (): RuntimePlatform => Capacitor.getPlatform() as RuntimePlatform;
export const isNative = (): boolean => Capacitor.isNativePlatform();
