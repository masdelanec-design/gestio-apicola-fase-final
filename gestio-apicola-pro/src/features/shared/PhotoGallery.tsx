import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { usePhotos } from '../../app/usePhotos';
import { describeError } from '../../domain/errors';
import type { Photo, PhotoKind, UUID } from '../../domain/types';
import { formatDay, todayLocal } from '../../domain/text';
import { compressImage } from '../../platform/camera';
import { hasNativeCamera, pickNativePhoto } from '../../platform/nativeCamera';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';

/**
 * Galeria de fotografies d'un apiari o d'un rusc (Fase 8). Les imatges es redueixen i comprimeixen
 * abans de desar-les; un cop creades, només es poden editar la data i les observacions, enviar a la
 * paperera i restaurar (com tots els registres). `canManage` amaga les accions d'escriptura.
 */
export function PhotoGallery({ kind, targetId, canManage }: { kind: PhotoKind; targetId: UUID; canManage: boolean }) {
  const photos = usePhotos();
  const fileInput = useRef<HTMLInputElement>(null);
  const list = useLiveQuery(() => photos.listPhotos(kind, targetId), [photos, kind, targetId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState<Photo | null>(null);

  /** Obté la imatge (fitxer del navegador o càmera nativa), la comprimeix i la desa. */
  const addFrom = (source: () => Promise<Blob | null>) => {
    setBusy(true); setError('');
    void (async () => {
      try {
        const file = await source();
        if (!file) return;
        const { blob, width, height } = await compressImage(file);
        await photos.addPhoto({ kind, targetId, capturedOn: todayLocal(), notes: '', blob, width, height });
      } catch (e) {
        setError(describeError(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) addFrom(async () => file);
  };

  if (list === undefined) return <p className="muted" role="status">Carregant…</p>;

  return (
    <>
      {canManage && (hasNativeCamera() ? (
        <div className="actions">
          <button type="button" className="btn" onClick={() => addFrom(() => pickNativePhoto('camera'))} disabled={busy}>
            {busy ? 'Processant…' : 'Fer una fotografia'}
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => addFrom(() => pickNativePhoto('gallery'))} disabled={busy}>
            Triar de la galeria
          </button>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="btn" onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? 'Processant…' : 'Afegir fotografia'}
          </button>
          <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden aria-label="Triar una fotografia" onChange={onFile} />
        </div>
      ))}
      {error && <p className="form__alert" role="alert">{error}</p>}
      {list.length === 0 ? (
        <p className="muted">{canManage ? 'Encara no hi ha fotografies. Afegiu-ne amb el botó «' + (hasNativeCamera() ? 'Fer una fotografia' : 'Afegir fotografia') + '».' : 'Encara no hi ha fotografies.'}</p>
      ) : (
        <ul className="photo-grid">
          {list.map((photo) => (
            <li key={photo.id}>
              <PhotoThumb photo={photo} onOpen={() => setViewer(photo)} />
            </li>
          ))}
        </ul>
      )}
      {viewer && <PhotoViewer photo={viewer} canManage={canManage} onClose={() => setViewer(null)} onUpdated={(updated) => setViewer(updated)} />}
    </>
  );
}

/** Miniatura amb el cicle de vida del seu objecte URL (es crea al muntar i s'allibera en desmuntar). */
function PhotoThumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);
  if (!url) return null;
  return (
    <button type="button" className="photo-thumb" onClick={onOpen} aria-label={`Obrir la fotografia del ${formatDay(photo.capturedOn)}`}>
      <img src={url} alt={`Fotografia del ${formatDay(photo.capturedOn)}`} />
    </button>
  );
}

/** Visualitzador: imatge gran, data i observacions (editables), i enviada a la paperera. */
function PhotoViewer({ photo, canManage, onClose, onUpdated }: { photo: Photo; canManage: boolean; onClose: () => void; onUpdated: (photo: Photo) => void }) {
  const photos = usePhotos();
  const [url, setUrl] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ capturedOn: photo.capturedOn, notes: photo.notes });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);
  useEffect(() => {
    setForm({ capturedOn: photo.capturedOn, notes: photo.notes });
  }, [photo]);

  const onSave = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    void photos.updatePhoto(photo.id, { capturedOn: form.capturedOn, notes: form.notes }, photo.version)
      .then((updated) => {
        // La fotografia actualitzada substitueix la instantània oberta: si es continua
        // actuant dins el visor, la versió ja és l'última (mai no es desa amb una versió vella).
        onUpdated(updated);
        setBusy(false); setNotice('Fotografia actualitzada.');
      })
      .catch((e) => { setBusy(false); setError(describeError(e)); });
  };

  const onDelete = () => {
    setBusy(true); setError('');
    void photos.removePhoto(photo.id, photo.version)
      .then(() => onClose())
      .catch((e) => { setBusy(false); setError(describeError(e)); });
  };

  return (
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label="Fotografia ampliada">
      <div className="photo-viewer__inner panel">
        {url && <img className="photo-viewer__image" src={url} alt={`Fotografia del ${formatDay(photo.capturedOn)}`} />}
        {canManage && (
          <form className="form" onSubmit={onSave}>
            {error && <p className="form__alert" role="alert">{error}</p>}
            {notice && <p className="status status--ok" role="status">{notice}</p>}
            <p className="muted">{photo.width} × {photo.height} px · {(photo.sizeBytes / 1024).toFixed(0)} kB · {photo.mimeType}. La imatge no es pot canviar.</p>
            <Field label="Data de la fotografia">
              {(p) => <input {...p} type="date" value={form.capturedOn} onChange={(e) => setForm((f) => ({ ...f, capturedOn: e.target.value }))} />}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Desar els canvis</button>
            </div>
          </form>
        )}
        <div className="actions">
          <button type="button" className="btn btn--quiet" onClick={onClose}>Tancar</button>
          {canManage && (
            <button type="button" className="btn btn--danger" onClick={() => setConfirming(true)} disabled={busy}>Enviar a la paperera</button>
          )}
        </div>
        {confirming && (
          <ConfirmPanel title="Enviar la fotografia a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDelete} onCancel={() => setConfirming(false)}>
            Es pot restaurar des de la paperera, com tots els registres.
          </ConfirmPanel>
        )}
      </div>
    </div>
  );
}
