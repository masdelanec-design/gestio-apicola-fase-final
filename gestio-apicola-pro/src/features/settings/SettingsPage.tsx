import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useDevice } from '../../app/DeviceContext';
import { useSession } from '../../app/useSession';
import { useWorkers } from '../../app/useWorkers';
import { useOnlineStatus } from '../../app/useOnlineStatus';
import { db } from '../../data/db';
import { describeError } from '../../domain/errors';
import { WORKER_ROLE_LABELS } from '../../domain/permissions';
import { getPlatform, type RuntimePlatform } from '../../platform/runtime';
import { formatBytes, getStorageStatus, requestPersistentStorage, type StorageStatus } from '../../services/storageService';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { DataSafetySection } from './DataSafetySection';

const PLATFORM_LABELS: Record<RuntimePlatform, string> = {
  web: 'Navegador',
  android: 'Android (aplicació nativa)',
  ios: 'iOS (aplicació nativa)',
};
const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'long', timeStyle: 'short' });

type WorkerState = 'checking' | 'active' | 'inactive';
const EMBEDDED = import.meta.env.VITE_EMBEDDED === 'true';

export function SettingsPage() {
  const device = useDevice();
  const online = useOnlineStatus();
  const session = useSession();
  const workersService = useWorkers();
  const selectableWorkers = useLiveQuery(() => workersService.listWorkers(), [workersService]);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [worker, setWorker] = useState<WorkerState>('checking');
  const [message, setMessage] = useState('');
  const [userNotice, setUserNotice] = useState('');

  const refreshStorage = useCallback(() => { void getStorageStatus().then(setStorage); }, []);
  useEffect(refreshStorage, [refreshStorage]);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) { setWorker('inactive'); return; }
    void navigator.serviceWorker.getRegistration().then((reg) => setWorker(reg?.active ? 'active' : 'inactive'));
  }, []);

  async function onRequestPersistence() {
    const granted = await requestPersistentStorage();
    setMessage(granted
      ? 'Emmagatzematge persistent activat: el navegador no esborrarà les dades per falta d\'espai.'
      : 'El navegador no ha concedit la persistència. Els navegadors solen concedir-la a les aplicacions instal·lades; torna-ho a provar després d\'instal·lar-la.');
    refreshStorage();
  }

  async function onSetActiveWorker(value: string) {
    setUserNotice('');
    try {
      await workersService.setActiveWorker(value || null);
    } catch (error) {
      setUserNotice(describeError(error));
    }
  }

  const persistedLabel = storage === null ? 'Comprovant…'
    : !storage.supported ? 'No disponible en aquest navegador'
    : storage.persisted ? 'Sí, garantit' : 'No garantit';

  return (
    <>
      <PageHeader title="Configuració" subtitle="Estat d'aquest dispositiu i de l'emmagatzematge de dades." />

      <section className="section" aria-labelledby="h-device">
        <h2 id="h-device">Dispositiu</h2>
        <dl className="panel facts">
          <div><dt>Identificador</dt><dd>{device.deviceId}</dd></div>
          <div><dt>Primer ús</dt><dd>{dateTime.format(new Date(device.installedAt))}</dd></div>
          <div><dt>Plataforma</dt><dd>{PLATFORM_LABELS[getPlatform()]}</dd></div>
          <div><dt>Versió de l'aplicació</dt><dd>{__APP_VERSION__}</dd></div>
          <div><dt>Esquema de la base de dades</dt><dd>Versió {db.verno}</dd></div>
        </dl>
      </section>

      <section className="section" aria-labelledby="h-user">
        <h2 id="h-user">Usuari actiu</h2>
        <dl className="panel facts">
          <div>
            <dt>Treballador</dt>
            <dd>{session.worker ? `${session.worker.name} (${WORKER_ROLE_LABELS[session.worker.role]})` : 'Cap: els registres es guarden sense autoria'}</dd>
          </div>
        </dl>
        <Field label="Qui fa servir ara el dispositiu?" hint="Tria qui firma els registres des d'ara.">
          {(p) => (
            <select {...p} value={session.worker?.id ?? ''} onChange={(e) => void onSetActiveWorker(e.target.value)}>
              <option value="">— Cap usuari —</option>
              {selectableWorkers?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          )}
        </Field>
        {userNotice && <p className="form__alert" role="alert">{userNotice}</p>}
        <p className="muted">Els perfils, els rols i els permisos es gestionen al mòdul <Link to="/treballadors">Treballadors</Link>.</p>
      </section>

      <section className="section" aria-labelledby="h-storage">
        <h2 id="h-storage">Emmagatzematge</h2>
        <dl className="panel facts">
          <div><dt>Dades protegides contra esborrat automàtic</dt><dd>{persistedLabel}</dd></div>
          <div><dt>Espai utilitzat</dt><dd>{formatBytes(storage?.usageBytes ?? null)} de {formatBytes(storage?.quotaBytes ?? null)}</dd></div>
        </dl>
        {storage?.supported && !storage.persisted && (
          <p className="status">
            <button type="button" className="btn" onClick={onRequestPersistence}>Protegir les dades al dispositiu</button>
          </p>
        )}
        {message && <p className="status" role="status">{message}</p>}
      </section>

      <DataSafetySection />

      <section className="section" aria-labelledby="h-offline">
        <h2 id="h-offline">Sense connexió</h2>
        <dl className="panel facts">
          <div><dt>Connexió ara</dt><dd>{online ? 'En línia' : 'Sense connexió'}</dd></div>
          <div>
            <dt>Aplicació guardada al dispositiu</dt>
            <dd>{EMBEDDED ? 'No disponible en aquesta versió allotjada' : worker === 'checking' ? 'Comprovant…' : worker === 'active' ? 'Sí, funciona sense internet' : 'Encara no (es guarda després de la primera càrrega amb connexió)'}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
