import { geoUri, navigationUrl, type GeoPoint } from '../domain/geo';
import { isNative } from './runtime';

/**
 * Enllaç «Navegar-hi»: al navegador, Google Maps al web; a Android (Fase 10), un `geo:` que obre
 * l'app de mapes o navegació instal·lada que triï l'usuari (també les que funcionen sense connexió).
 */
export function navigationHref(point: GeoPoint, label = ''): string {
  return isNative() ? geoUri(point, label) : navigationUrl(point);
}
