import { afterEach, describe, expect, it } from 'vitest';
import { newUuid } from '../domain/ids';
import { createCatalogService } from './catalogService';
import { createHusbandryService } from './husbandryService';
import { createWorkersService } from './workersService';
import { getDashboardStats } from './dashboardService';
import { apiaryInput, hiveInput, queenInput, treatmentInput, feedingInput, newTestDb } from '../test/helpers';

const dbs: ReturnType<typeof newTestDb>[] = [];
afterEach(async () => { await Promise.all(dbs.splice(0).map((d) => d.delete())); });

function init() {
  const database = newTestDb(); dbs.push(database);
  return { database, catalog: createCatalogService(database, { deviceId: newUuid(), actorId: null }) };
}

describe('catalogService', () => {
  it('compta ruscos i nuclis actius per apiari i ordena de manera natural', async () => {
    const { catalog } = init();
    const b = await catalog.createApiary(apiaryInput({ name: 'Apiari 10' }));
    const a = await catalog.createApiary(apiaryInput({ name: 'Apiari 2' }));
    await catalog.createHives([hiveInput({ code: 'R-1', apiaryId: a.id }), hiveInput({ code: 'N-1', apiaryId: a.id, kind: 'nucleus' }), hiveInput({ code: 'R-2', apiaryId: a.id, status: 'dead' })]);
    const rows = await catalog.listApiaries();
    expect(rows.map((r) => r.apiary.name)).toEqual(['Apiari 2', 'Apiari 10']);
    expect(rows[0]).toMatchObject({ hives: 1, nuclei: 1 });
    expect(rows[1]).toMatchObject({ hives: 0, nuclei: 0, apiary: { id: b.id } });
  });

  it('la cerca global ignora accents i majúscules i exigeix tots els mots', async () => {
    const { catalog } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Gràcia', manager: 'Marta' }));
    await catalog.createHive(hiveInput({ code: 'R-12', apiaryId: a.id, origin: 'Captura de bruixa', notes: 'Reina jove' }));
    await catalog.createHive(hiveInput({ code: 'R-13' }));
    expect((await catalog.search('gracia')).apiaries).toHaveLength(1);
    expect((await catalog.search('GRACIA r-12')).hives.map((h) => h.hive.code)).toEqual(['R-12']);
    expect((await catalog.search('reina jove')).hives).toHaveLength(1);
    expect((await catalog.search('r-12 inexistent')).hives).toHaveLength(0);
    expect(await catalog.search('   ')).toEqual({ apiaries: [], hives: [], queens: [], treatments: [], feedings: [], workers: [] });
  });

  it('la cerca global troba treballadors i la paperera els restaura (Fase 6)', async () => {
    const { database, catalog } = init();
    const workers = createWorkersService(database, { deviceId: newUuid(), actorId: null });
    const marc = await workers.createWorker({ name: 'Marc Puig', phone: '600123456', role: 'manager', active: true, notes: 'Apicultor' });
    const trobats = (await catalog.search('marc')).workers;
    expect(trobats.map((w) => w.name)).toEqual(['Marc Puig']);
    expect((await catalog.search('600123456')).workers).toHaveLength(1);
    expect((await catalog.search('apicultor')).workers).toHaveLength(1);
    expect((await catalog.search('marc inexistent')).workers).toHaveLength(0);

    await workers.removeWorker(marc.id);
    expect((await catalog.search('marc')).workers).toHaveLength(0);
    expect((await catalog.listTrash()).workers.map((w) => w.id)).toEqual([marc.id]);
    await catalog.restoreWorker(marc.id);
    expect((await catalog.search('marc')).workers).toHaveLength(1);
  });

  it('la cerca global troba reines, tractaments i alimentacions, i no els registres de la paperera', async () => {
    const { database, catalog } = init();
    const husbandry = createHusbandryService(database, { deviceId: newUuid(), actorId: null });
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-12', apiaryId: a.id }));
    await catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Blau-26', geneticLine: 'Buckfast' }));
    const treatment = await husbandry.createTreatment(treatmentInput({ hiveId: h.id, product: 'VarroMed' }));
    await husbandry.createFeeding(feedingInput({ hiveId: h.id, kind: 'syrup' }));

    const queens = (await catalog.search('blau')).queens;
    expect(queens.map((r) => r.queen.identifier)).toEqual(['Blau-26']);
    expect(queens[0].hiveCode).toBe('R-12');
    expect((await catalog.search('buckfast')).queens).toHaveLength(1);
    expect((await catalog.search('varromed')).treatments.map((r) => r.treatment.product)).toEqual(['VarroMed']);
    // Cerca per etiqueta del tipus (en català) i pel rusc.
    expect((await catalog.search('varroa R-12')).treatments).toHaveLength(1);
    expect((await catalog.search('siropa')).feedings).toHaveLength(1);
    // Tots els mots han de coincidir.
    expect((await catalog.search('blau groc')).queens).toHaveLength(0);
    // Els registres de la paperera no surten a la cerca.
    await husbandry.removeTreatment(treatment.id, treatment.version);
    expect((await catalog.search('varromed')).treatments).toHaveLength(0);
    expect((await catalog.search('varroa')).treatments).toHaveLength(0);
  });

  it('la cerca no troba registres de la paperera', async () => {
    const { catalog } = init();
    const h = await catalog.createHive(hiveInput({ code: 'R-1' }));
    await catalog.removeHive(h.id);
    expect((await catalog.search('R-1')).hives).toHaveLength(0);
    expect((await catalog.listTrash()).hives.map((r) => r.hive.code)).toEqual(['R-1']);
    await catalog.restoreHive(h.id);
    expect((await catalog.listTrash()).hives).toHaveLength(0);
  });

  it('l\'historial d\'un rusc explica els canvis amb el valor anterior i el trasllat', async () => {
    const { catalog } = init();
    const nord = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const sud = await catalog.createApiary(apiaryInput({ name: 'Sud' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: nord.id, strength: 'strong' }));
    // Les operacions han de tenir marques de temps diferents: amb la mateixa data exacta
    // l'ordre de l'historial (que ordena per data) no seria estable.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await catalog.updateHive(h.id, { strength: 'weak' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await catalog.moveHive(h.id, sud.id);
    const texts = (await catalog.hiveHistory(h.id)).map((i) => i.text);
    expect(texts).toEqual(['Traslladat de «Nord» a «Sud»', 'Força: Forta → Fluixa', 'Creat a l\'apiari «Nord»']);
  });

  it('la reina activa s\'obté per rusc amb el seu color real i es manté al mapa de llistats', async () => {
    const { catalog } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const blue = await catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Blau-26', color: 'blue' }));
    // La reina activa retorna el color real del registre.
    const active = await catalog.getActiveQueen(h.id);
    expect(active?.id).toBe(blue.id);
    expect(active?.color).toBe('blue');
    // El mapa de llistats conté la reina del rusc amb el seu color.
    const map = await catalog.activeQueensByHive();
    expect(map.get(h.id)?.color).toBe('blue');
    // En substituir-la, la reina activa passa a ser la nova i l'antiga ja no apareix.
    await catalog.updateQueen(blue.id, { status: 'superseded' });
    const yellow = await catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Groc-26', color: 'yellow' }));
    const active2 = await catalog.getActiveQueen(h.id);
    expect(active2?.id).toBe(yellow.id);
    expect(active2?.color).toBe('yellow');
    // Una reina a la paperera no es compta com a activa.
    await catalog.removeQueen(yellow.id);
    expect(await catalog.getActiveQueen(h.id)).toBeNull();
  });

  it('el color de la reina queda a l\'historial quan es canvia', async () => {
    const { catalog } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const queen = await catalog.createQueen(queenInput({ hiveId: h.id, color: 'blue' }));
    await catalog.updateQueen(queen.id, { color: 'yellow' });
    const texts = (await catalog.hiveHistory(h.id)).map((i) => i.text);
    expect(texts.some((t) => t.includes('Color: Blau → Groc'))).toBe(true);
  });

  it('l\'historial d\'un rusc inclou reines, tractaments, alimentacions i divisions', async () => {
    const { database, catalog } = init();
    const husbandry = createHusbandryService(database, { deviceId: newUuid(), actorId: null });
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const queen = await catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Blau-26' }));
    await husbandry.createTreatment(treatmentInput({ hiveId: h.id, product: 'Àcid oxàlic' }));
    await husbandry.createFeeding(feedingInput({ hiveId: h.id }));
    const { reproduction } = await husbandry.registerDivision({
      sourceHiveId: h.id, performedOn: '2026-04-15', broodFrames: 3, queenNote: 'Cel·la madura', notes: '',
      destination: { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: a.id },
    });

    const texts = (await catalog.hiveHistory(h.id)).map((i) => `${i.subject}: ${i.text}`);
    expect(texts).toContain('Reina Blau-26: Creat');
    expect(texts).toContain('Tractament del rusc R-1: Creat');
    expect(texts).toContain('Alimentació del rusc R-1: Creat');
    expect(texts).toContain('Divisió del rusc R-1: Creat');
    // El rusc de destinació també veu la divisió que el va crear.
    expect((await catalog.hiveHistory(reproduction.destinationHiveId)).map((i) => i.text)).toContain('Creat');

    // Els canvis d'estat de la reina queden reflectits a l'historial del seu rusc.
    await catalog.updateQueen(queen.id, { status: 'lost' }, queen.version);
    expect((await catalog.hiveHistory(h.id)).map((i) => i.text)).toContain('Estat: Activa → Perduda');
  });

  it('l\'historial d\'un apiari inclou l\'arribada i la sortida de ruscos', async () => {
    const { catalog } = init();
    const nord = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const sud = await catalog.createApiary(apiaryInput({ name: 'Sud' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    // Marques de temps diferents perquè l'ordre de l'historial sigui estable (vegeu safetyService.test).
    await new Promise((resolve) => setTimeout(resolve, 5));
    await catalog.moveHive(h.id, sud.id);
    const nordTexts = (await catalog.apiaryHistory(nord.id)).map((i) => `${i.subject}: ${i.text}`);
    expect(nordTexts).toEqual(['Rusc R-1: Traslladat de «Nord» a «Sud»', 'Rusc R-1: Creat a l\'apiari «Nord»', 'Apiari Nord: Creat']);
    expect((await catalog.apiaryHistory(sud.id)).map((i) => i.text)).toContain('Traslladat de «Nord» a «Sud»');
  });

  it('el tauler es pot filtrar per apiari i només compta colònies actives', async () => {
    const { database, catalog } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const b = await catalog.createApiary(apiaryInput({ name: 'Sud' }));
    await catalog.createHives([
      hiveInput({ code: 'R-1', apiaryId: a.id, strength: 'strong' }),
      hiveInput({ code: 'R-2', apiaryId: a.id, status: 'dead' }),
      hiveInput({ code: 'R-3', apiaryId: b.id, strength: 'weak' }),
    ]);
    expect(await getDashboardStats(database)).toMatchObject({ apiaries: 2, hives: 2 });
    const nord = await getDashboardStats(database, a.id);
    expect(nord).toMatchObject({ apiaries: 1, hives: 1 });
    expect(nord.byStrength.strong).toBe(1);
    expect((await getDashboardStats(database, b.id)).byStrength.weak).toBe(1);
  });

  it('gestiona les reines: alta, edició, paperera i restauració', async () => {
    const { catalog } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const h = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const queen = await catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Blau-26' }));
    expect((await catalog.listQueens(h.id)).map((q) => q.identifier)).toEqual(['Blau-26']);
    // Una sola reina activa per rusc.
    await expect(catalog.createQueen(queenInput({ hiveId: h.id, identifier: 'Groc-26' }))).rejects.toThrow();
    await catalog.updateQueen(queen.id, { layingQuality: 'excellent' }, queen.version);
    expect((await catalog.getQueen(queen.id))?.layingQuality).toBe('excellent');
    // Paperera i restauració.
    await catalog.removeQueen(queen.id);
    expect(await catalog.listQueens(h.id)).toHaveLength(0);
    expect((await catalog.listTrash()).queens.map((r) => r.queen.id)).toEqual([queen.id]);
    await catalog.restoreQueen(queen.id);
    expect(await catalog.listQueens(h.id)).toHaveLength(1);
  });
});
