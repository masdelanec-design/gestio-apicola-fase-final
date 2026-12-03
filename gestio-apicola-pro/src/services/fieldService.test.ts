import { afterEach, describe, expect, it } from 'vitest';
import { createFieldService } from './fieldService';
import { setup } from '../test/helpers';
import { newUuid } from '../domain/ids';
import type { ApiariDatabase } from '../data/db';
import type { ApiaryIncidentType } from '../domain/types';

const opened: ApiariDatabase[] = [];
afterEach(async () => { await Promise.all(opened.splice(0).map(db => db.delete())); });

describe('Fase 4: revisions i incidències generals d’apiari', () => {
  it('registra una revisió vinculada a l’apiari, sense modificar cap rusc', async () => {
    const app = setup(); opened.push(app.database);
    const apiary = await app.repos.apiaries.create({ name:'Apiari de prova', latitude:null, longitude:null, manager:'', responsibleWorkerId:null, registeredOn:'2026-01-01', notes:'' });
    const hive = await app.repos.hives.create({ code:'R-4', apiaryId:apiary.id, kind:'hive', strength:'weak', status:'active', origin:'', registeredOn:'2026-01-01', qrCode:null, notes:'' });
    const field = createFieldService(app.database,{deviceId:newUuid(),actorId:null});
    await field.addInspection({apiaryId:apiary.id,inspectedAt:'2026-05-01T10:00:00.000Z',workPerformed:'Desbrossament i neteja',observations:'Accés en bon estat',nextVisitOn:null});
    expect(await field.listInspections(apiary.id)).toHaveLength(1);
    expect((await app.repos.hives.get(hive.id))?.strength).toBe('weak');
  });
  it('registra incidències generals i conserva l’historial dels canvis d’estat', async () => {
    const app=setup(); opened.push(app.database);
    const apiary=await app.repos.apiaries.create({name:'Apiari',latitude:null,longitude:null,manager:'',responsibleWorkerId:null,registeredOn:'2026-01-01',notes:''});
    const field=createFieldService(app.database,{deviceId:newUuid(),actorId:null});
    const incident=await field.addIncident({apiaryId:apiary.id,occurredAt:'2026-05-01T10:00:00.000Z',type:'damage',severity:'high',status:'open',title:'Tanca trencada',description:'S’ha detectat un tram de tanca caigut',actionTaken:'',resolvedAt:null});
    const updated=await field.updateIncident(incident.id,{status:'resolved'},incident.version);
    expect(updated.statusHistory.map(x=>x.status)).toEqual(['open','resolved']);
  });
  it('edita una revisió amb control de concurrència i validació', async () => {
    const app=setup(); opened.push(app.database);
    const apiary=await app.repos.apiaries.create({name:'Apiari',latitude:null,longitude:null,manager:'',responsibleWorkerId:null,registeredOn:'2026-01-01',notes:''});
    const field=createFieldService(app.database,{deviceId:newUuid(),actorId:null});
    const inspection=await field.addInspection({apiaryId:apiary.id,inspectedAt:'2026-05-01T10:00:00.000Z',workPerformed:'Desbrossament',observations:'Accés en bon estat',nextVisitOn:null});
    const updated=await field.updateInspection(inspection.id,{workPerformed:'Desbrossament i neteja',nextVisitOn:'2026-06-01'},inspection.version);
    expect(updated).toMatchObject({workPerformed:'Desbrossament i neteja',nextVisitOn:'2026-06-01',version:2});
    // La versió antiga ja no serveix: la revisió ha canviat en un altre procés.
    await expect(field.updateInspection(inspection.id,{observations:'x'},inspection.version)).rejects.toThrow(/canviat/);
    // No es pot buidar tot el text de la revisió.
    await expect(field.updateInspection(updated.id,{workPerformed:'',observations:'   '},updated.version)).rejects.toThrow();
    // Ni posar-hi una data futura.
    await expect(field.updateInspection(updated.id,{inspectedAt:'2999-01-01T00:00:00.000Z'},updated.version)).rejects.toThrow();
  });
  it('edita una incidència: data, text, gravetat i actuació', async () => {
    const app=setup(); opened.push(app.database);
    const apiary=await app.repos.apiaries.create({name:'Apiari',latitude:null,longitude:null,manager:'',responsibleWorkerId:null,registeredOn:'2026-01-01',notes:''});
    const field=createFieldService(app.database,{deviceId:newUuid(),actorId:null});
    const incident=await field.addIncident({apiaryId:apiary.id,occurredAt:'2026-05-01T10:00:00.000Z',type:'damage',severity:'high',status:'open',title:'Tanca trencada',description:'S’ha detectat un tram de tanca caigut',actionTaken:'',resolvedAt:null});
    const updated=await field.updateIncident(incident.id,{occurredAt:'2026-04-02T09:30:00.000Z',title:'Tanca trencada al nord',description:'Tram caigut i oxat',severity:'medium',actionTaken:'Reparada'},incident.version);
    expect(updated).toMatchObject({occurredAt:'2026-04-02T09:30:00.000Z',title:'Tanca trencada al nord',severity:'medium',actionTaken:'Reparada',version:2});
    // La versió antiga ja no serveix.
    await expect(field.updateIncident(incident.id,{title:'x'},incident.version)).rejects.toThrow(/canviat/);
    // Els valors editats han de ser vàlids.
    await expect(field.updateIncident(updated.id,{type:'no-existeix' as ApiaryIncidentType},updated.version)).rejects.toThrow();
    await expect(field.updateIncident(updated.id,{title:'   '},updated.version)).rejects.toThrow();
    await expect(field.updateIncident(updated.id,{occurredAt:'no és una data'},updated.version)).rejects.toThrow();
  });
});
