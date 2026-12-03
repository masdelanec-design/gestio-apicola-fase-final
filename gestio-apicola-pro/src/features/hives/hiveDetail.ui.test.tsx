// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../app/App';
import { DeviceProvider } from '../../app/DeviceContext';
import { db } from '../../data/db';
import { createCatalogService } from '../../services/catalogService';
import { createHusbandryService } from '../../services/husbandryService';
import { createFieldService } from '../../services/fieldService';
import { apiaryInput, feedingInput, hiveInput, treatmentInput } from '../../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const ctx = { deviceId: identity.deviceId, actorId: null };
const service = () => createCatalogService(db, ctx);

function renderAt(hash: string) {
  cleanup();
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

/** Registra una reina des de la pantalla «Gestió de reines», com ho faria l'usuari. */
async function registerQueen(hiveId: string, optionName: string, identifier: string, color: string) {
  renderAt(`#/reines?rusc=${hiveId}`);
  await screen.findByRole('heading', { name: 'Gestió de reines' });
  await screen.findByRole('option', { name: optionName });
  fireEvent.change(await screen.findByLabelText('Identificació / marcatge'), { target: { value: identifier } });
  fireEvent.change(screen.getByLabelText('Color de marcatge'), { target: { value: color } });
  fireEvent.click(screen.getByRole('button', { name: 'Registrar reina' }));
  expect(await screen.findByText('Reina registrada correctament.')).toBeTruthy();
}

/** Obre l'edició de l'única reina del rusc, aplica els canvis i la guarda. */
async function editQueen(hiveId: string, optionName: string, changes: Record<string, string>) {
  renderAt(`#/reines?rusc=${hiveId}`);
  await screen.findByRole('option', { name: optionName });
  fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
  await screen.findByRole('heading', { name: 'Editar la reina' });
  for (const [label, value] of Object.entries(changes)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar canvis' }));
  expect(await screen.findByText(/Reina (traslladada i )?actualitzada correctament\./)).toBeTruthy();
}

const stateSection = async () => (await screen.findByRole('heading', { name: 'Estat i reina' })).closest('section') as HTMLElement;

describe('v0.12.0 · color de la reina i historial d\'activitat (interfície)', () => {
  beforeEach(async () => {
    await Promise.all([
      db.apiaries.clear(), db.hives.clear(), db.queens.clear(), db.treatments.clear(), db.feedings.clear(),
      db.reproductions.clear(), db.inspections.clear(), db.incidents.clear(), db.changeLog.clear(),
    ]);
  });
  afterEach(cleanup);

  it('reina blava → groga → traslladada → substituïda: l\'indicador segueix sempre el registre', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const r1 = await service().createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    const r2 = await service().createHive(hiveInput({ code: 'R-2', apiaryId: apiary.id }));

    // 1-2. Crear una reina blava: l'indicador apareix a la fitxa, al llistat de ruscos i a l'apiari.
    await registerQueen(r1.id, 'R-1 · Nord', 'Blau-26', 'blue');
    renderAt(`#/ruscos/${r1.id}`);
    expect(await within(await stateSection()).findByLabelText('Reina de color blau')).toBeTruthy();
    renderAt('#/ruscos');
    expect(await screen.findByLabelText('Reina de color blau')).toBeTruthy();
    renderAt(`#/apiaris/${apiary.id}`);
    expect(await screen.findByLabelText('Reina de color blau')).toBeTruthy();

    // 3-4. Canviar el color a groc: s'actualitza a tots els llocs i el blau desapareix.
    await editQueen(r1.id, 'R-1 · Nord', { 'Color de marcatge': 'yellow' });
    renderAt(`#/ruscos/${r1.id}`);
    expect(await within(await stateSection()).findByLabelText('Reina de color groc')).toBeTruthy();
    expect(screen.queryByLabelText('Reina de color blau')).toBeNull();
    renderAt('#/ruscos');
    expect(await screen.findByLabelText('Reina de color groc')).toBeTruthy();
    expect(screen.queryByLabelText('Reina de color blau')).toBeNull();

    // 5-6. Traslladar la reina a R-2: desapareix de R-1 i apareix a R-2.
    await editQueen(r1.id, 'R-1 · Nord', { 'Rusc o nucli': r2.id });
    expect((await db.queens.toArray())[0].hiveId).toBe(r2.id);
    renderAt(`#/ruscos/${r1.id}`);
    const s1 = await stateSection();
    expect(await within(s1).findByText('Sense reina activa')).toBeTruthy();
    expect(within(s1).queryByLabelText(/Reina de color/)).toBeNull();
    renderAt(`#/ruscos/${r2.id}`);
    expect(await within(await stateSection()).findByLabelText('Reina de color groc')).toBeTruthy();

    // 7-8. Donar-la per substituïda: ja no és la reina activa i no es mostra cap color.
    renderAt(`#/reines?rusc=${r2.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Substituïda' }));
    expect(await screen.findByText('Estat actualitzat: substituïda.')).toBeTruthy();
    renderAt(`#/ruscos/${r2.id}`);
    const s2 = await stateSection();
    expect(await within(s2).findByText('Sense reina activa')).toBeTruthy();
    expect(screen.queryByLabelText(/Reina de color/)).toBeNull();
    renderAt('#/ruscos');
    await screen.findByText('R-2');
    expect(screen.queryByLabelText(/Reina de color/)).toBeNull();
    // No s'ha creat cap registre duplicat: continua havent-hi una sola reina, ara substituïda.
    expect(await db.queens.count()).toBe(1);
  });

  it('repeteix el cicle amb un nucli', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const n1 = await service().createHive(hiveInput({ code: 'N-1', apiaryId: apiary.id, kind: 'nucleus' }));
    await registerQueen(n1.id, 'N-1 · Nord', 'Verd-24', 'green');
    renderAt(`#/ruscos/${n1.id}`);
    expect(await screen.findByRole('heading', { name: /Nucli N-1/ })).toBeTruthy();
    expect(await within(await stateSection()).findByLabelText('Reina de color verd')).toBeTruthy();
    renderAt(`#/apiaris/${apiary.id}`);
    expect(await screen.findByLabelText('Reina de color verd')).toBeTruthy();

    await editQueen(n1.id, 'N-1 · Nord', { 'Color de marcatge': 'white' });
    renderAt(`#/ruscos/${n1.id}`);
    const dot = await within(await stateSection()).findByLabelText('Reina de color blanc');
    // Els colors clars porten contorn perquè siguen visibles.
    expect(dot.className).toContain('queen-color__dot--light');

    renderAt(`#/reines?rusc=${n1.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Morta' }));
    expect(await screen.findByText('Estat actualitzat: morta.')).toBeTruthy();
    renderAt(`#/ruscos/${n1.id}`);
    expect(await within(await stateSection()).findByText('Sense reina activa')).toBeTruthy();
    expect(screen.queryByLabelText(/Reina de color/)).toBeNull();
  });

  it('un rusc sense reina no mostra cap indicador i l\'historial buit ho indica', async () => {
    const hive = await service().createHive(hiveInput({ code: 'R-1', apiaryId: null }));
    await db.changeLog.clear(); // rusc antic sense cap activitat registrada
    renderAt(`#/ruscos/${hive.id}`);
    expect(await within(await stateSection()).findByText('Sense reina activa')).toBeTruthy();
    expect(screen.queryByLabelText(/Reina de color/)).toBeNull();
    expect(await screen.findByText('Encara no hi ha activitats registrades.')).toBeTruthy();
  });

  it('l\'historial d\'activitat va just després de l\'estat i abans de la fitxa, amb les dades reals del rusc', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await service().createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id, registeredOn: '2026-01-01' }));
    const other = await service().createHive(hiveInput({ code: 'R-9', apiaryId: apiary.id }));
    const husbandry = createHusbandryService(db, ctx);
    await husbandry.createFeeding(feedingInput({ hiveId: hive.id, fedOn: '2026-11-24', amount: 2, unit: 'l' }));
    await husbandry.createTreatment(treatmentInput({ hiveId: hive.id, product: 'Àcid oxàlic', appliedOn: '2026-11-15' }));
    await husbandry.createTreatment(treatmentInput({ hiveId: other.id, product: 'Apivar', appliedOn: '2026-11-30' }));
    // Una revisió general de l'apiari no pertany a cap rusc concret.
    await createFieldService(db, ctx).addInspection({ apiaryId: apiary.id, inspectedAt: '2026-12-01T10:00:00.000Z', workPerformed: 'Revisió general', observations: 'Accés en bon estat', nextVisitOn: null });

    renderAt(`#/ruscos/${hive.id}`);
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent);
    const order = ['Estat i reina', 'Historial d\'activitat', 'Fitxa', 'Informació de la reina', 'Població i fortalesa', 'Fotografies'];
    expect(headings.filter((h) => order.includes(h ?? ''))).toEqual(order);

    const region = await screen.findByRole('region', { name: 'Activitats del rusc (es pot desplaçar)' });
    await within(region).findByText(/Àcid oxàlic/);
    const items = within(region).getAllByRole('listitem').map((li) => li.textContent ?? '');
    // De més recent a més antiga per data de realització: alimentació (24/11), tractament (15/11), alta (01/01).
    expect(items[0]).toContain('Alimentació del rusc R-1');
    expect(items[1]).toContain('Tractament del rusc R-1');
    expect(items[2]).toContain('Rusc R-1');
    expect(items).toHaveLength(3);
    // Ni activitats d'altres ruscos ni revisions generals de l'apiari.
    expect(within(region).queryByText(/Apivar/)).toBeNull();
    expect(within(region).queryByText(/Revisió general/)).toBeNull();
  });
});
