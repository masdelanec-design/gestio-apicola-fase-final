import { afterEach, describe, expect, it } from 'vitest';
import { ValidationError } from '../domain/errors';
import { createPhotoService } from './photoService';
import { photoInput, seed, setup } from '../test/helpers';

const blobOf = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

describe('photoService (Fase 8)', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => (current = setup());
  const service = () => createPhotoService(current.database, { deviceId: 'test-device', actorId: null });

  it('desa una fotografia d\'un rusc i la llista de la més recent a la més antiga', async () => {
    const { repos } = init();
    const { hive } = await seed(repos);
    const svc = service();
    await svc.addPhoto({ kind: 'hive', targetId: hive.id, capturedOn: '2026-11-01', notes: 'fons amb cria', blob: blobOf(), width: 640, height: 480 });
    await wait();
    const second = await svc.addPhoto({ kind: 'hive', targetId: hive.id, capturedOn: '2026-11-10', notes: 'reina vista', blob: blobOf(), width: 640, height: 480 });

    const list = await svc.listPhotos('hive', hive.id);
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(second.id);
    expect(list[0].sizeBytes).toBe(3);
    expect(list[0].mimeType).toBe('image/jpeg');
    expect(list[0].blob).toBeInstanceOf(Blob);
    expect(list[0].createdBy).toBeNull();
    // Només les fotos d'aquell rusc (ni les d'un altre objectiu ni les eliminades).
    expect(await svc.listPhotos('apiary', hive.id)).toHaveLength(0);
  });

  it('no permet enllaçar una fotografia a un rusc que no existeix', async () => {
    const { repos } = init();
    await seed(repos);
    await expect(service().addPhoto({ kind: 'hive', targetId: '00000000-0000-4000-8000-000000000000', capturedOn: '2026-11-01', notes: '', blob: blobOf(), width: 640, height: 480 }))
      .rejects.toBeInstanceOf(ValidationError);
    expect(await current.database.photos.count()).toBe(0);
  });

  it('edita data i observacions (no la imatge), envia a la paperera i restaura', async () => {
    const { repos } = init();
    const { hive } = await seed(repos);
    const svc = service();
    const photo = await svc.addPhoto({ kind: 'hive', targetId: hive.id, capturedOn: '2026-11-01', notes: 'fons', blob: blobOf(), width: 640, height: 480 });

    const edited = await svc.updatePhoto(photo.id, { capturedOn: '2026-11-02', notes: 'fons amb cria operculada' });
    expect(edited.version).toBe(2);
    expect((await current.database.photos.get(photo.id))?.capturedOn).toBe('2026-11-02');

    await svc.removePhoto(photo.id);
    expect(await svc.listPhotos('hive', hive.id)).toHaveLength(0);
    await svc.restorePhoto(photo.id);
    expect(await svc.listPhotos('hive', hive.id)).toHaveLength(1);
  });

  it('la paperera de fotografies mostra l\'apiari o el rusc al qual pertanyen', async () => {
    const { repos } = init();
    const { apiary, hive } = await seed(repos);
    const svc = service();
    const ofHive = await svc.addPhoto({ kind: 'hive', targetId: hive.id, capturedOn: '2026-11-01', notes: '', blob: blobOf(), width: 640, height: 480 });
    const ofApiary = await svc.addPhoto({ kind: 'apiary', targetId: apiary.id, capturedOn: '2026-11-02', notes: '', blob: blobOf(), width: 640, height: 480 });
    await svc.removePhoto(ofHive.id);
    await svc.removePhoto(ofApiary.id);

    const trash = await svc.listTrashPhotos();
    expect(trash.map(({ photo }) => photo.id).sort()).toEqual([ofApiary.id, ofHive.id].sort());
    expect(trash.find(({ photo }) => photo.id === ofHive.id)?.targetLabel).toBe('Rusc R-1');
    expect(trash.find(({ photo }) => photo.id === ofApiary.id)?.targetLabel).toBe('Apiari Apiari Nord');
  });

  it('els repositoris validen la mida declarada i el formulari de proves serveix fotos coherents', async () => {
    const { repos } = init();
    const { hive } = await seed(repos);
    const photo = await repos.photos.create(photoInput({ targetId: hive.id }));
    expect(photo.sizeBytes).toBe(photo.blob.size);
    expect(photo.id).toBeDefined();
  });
});
