import type { ApiariDatabase } from '../data/db';
import { createRepositories } from '../data/repositories';
import type { EditableFields, WriteContext } from '../data/repository';
import type { Photo, PhotoKind, UUID } from '../domain/types';

/**
 * Casos d'ús de les fotografies (Fase 8), enllaçades a apiaris o ruscos. La interfície només
 * parla amb aquest servei, mai amb `db`. La imatge es desa comprimida (la comprimeix
 * `platform/camera` abans d'arribar aquí) i un cop creada no es pot canviar: només es
 * editen la data i les observacions.
 */
export function createPhotoService(database: ApiariDatabase, ctx: WriteContext) {
  const repos = createRepositories(database, ctx);

  return {
    /** Fotografies actives d'un apiari o d'un rusc, de la més recent a la més antiga. */
    async listPhotos(kind: PhotoKind, targetId: UUID): Promise<Photo[]> {
      const rows = await database.photos.where('[kind+targetId]').equals([kind, targetId]).filter((p) => !p.deletedAt).toArray();
      return rows.sort((a, b) => b.capturedOn.localeCompare(a.capturedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    /**
     * Desa una fotografia comprimida. La mida en bytes surt del Blob; les mides en píxels i el
     * tipus, del pas de compressió (o del qui l'ha produïda): res no s'inventa aquí.
     */
    async addPhoto(input: {
      kind: PhotoKind;
      targetId: UUID;
      capturedOn: string;
      notes: string;
      blob: Blob;
      width: number;
      height: number;
    }): Promise<Photo> {
      return repos.photos.create({
        kind: input.kind,
        targetId: input.targetId,
        mimeType: input.blob.type || 'image/jpeg',
        width: input.width,
        height: input.height,
        sizeBytes: input.blob.size,
        capturedOn: input.capturedOn,
        notes: input.notes,
        blob: input.blob,
      });
    },

    /** Només la data i les observacions s'editen: la imatge roman com és. */
    updatePhoto: (id: UUID, patch: Partial<Pick<EditableFields<Photo>, 'capturedOn' | 'notes'>>, expectedVersion?: number) =>
      repos.photos.update(id, patch, { expectedVersion }),
    removePhoto: (id: UUID, expectedVersion?: number) => repos.photos.remove(id, { expectedVersion }),
    restorePhoto: (id: UUID) => repos.photos.restore(id),
    getPhoto: (id: UUID) => repos.photos.get(id),

    /** Fotografies de la paperera, amb el nom de l'apiari o el codi del rusc al qual pertanyen. */
    async listTrashPhotos(): Promise<Array<{ photo: Photo; targetLabel: string | null }>> {
      const rows = await database.photos.filter((p) => !!p.deletedAt).toArray();
      const [apiaries, hives] = await Promise.all([
        database.apiaries.toArray(),
        database.hives.toArray(),
      ]);
      const labels = new Map<string, string>([
        ...apiaries.map((a) => [a.id, `Apiari ${a.name}`] as [string, string]),
        ...hives.map((h) => [h.id, `Rusc ${h.code}`] as [string, string]),
      ]);
      return rows
        .map((photo) => ({ photo, targetLabel: labels.get(photo.targetId) ?? null }))
        .sort((a, b) => b.photo.capturedOn.localeCompare(a.photo.capturedOn));
    },
  };
}

export type PhotoService = ReturnType<typeof createPhotoService>;
