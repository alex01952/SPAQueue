import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppService, type MemberRole } from './app.service';
import { WorkshopsController } from './workshops.controller';
import { WorkshopsService } from './workshops.service';

describe('Workshops', () => {
  let service: WorkshopsService;
  let actor: string;
  let role: MemberRole;
  const rows = new Map<string, Record<string, unknown>>();
  const missing = () => Object.assign(new Error('Missing entity'), { statusCode: 404, code: 'ResourceNotFound' });
  const key = (partitionKey: unknown, rowKey: unknown) => `${String(partitionKey)}|${String(rowKey)}`;
  const table = {
    getEntity: jest.fn(async (partitionKey: string, rowKey: string) => {
      const row = rows.get(key(partitionKey, rowKey));
      if (!row) throw missing();
      return { ...row, etag: 'v1' };
    }),
    createEntity: jest.fn(async (entity: Record<string, unknown>) => {
      rows.set(key(entity.partitionKey, entity.rowKey), { ...entity });
    }),
    upsertEntity: jest.fn(async (entity: Record<string, unknown>) => {
      const id = key(entity.partitionKey, entity.rowKey);
      rows.set(id, { ...rows.get(id), ...entity });
    }),
    updateEntity: jest.fn(async (entity: Record<string, unknown>) => {
      const id = key(entity.partitionKey, entity.rowKey);
      if (!rows.has(id)) throw missing();
      rows.set(id, { ...rows.get(id), ...entity });
    }),
    listEntities: jest.fn(({ queryOptions }: { queryOptions: { filter: string } }) => {
      const conditions = [...queryOptions.filter.matchAll(/(\w+) eq '([^']*)'/g)];
      const matches = [...rows.values()].filter((row) => conditions.every(([, field, value]) =>
        String(field === 'PartitionKey' ? row.partitionKey : row[field]) === value));
      return (async function* () { yield* matches; })();
    }),
  };

  beforeEach(() => {
    actor = 'admin-1';
    role = 'admin';
    rows.clear();
    const app = new AppService();
    jest.spyOn(app, 'getMemberSession').mockImplementation(async () => ({
      authenticated: true, member: {
        memberId: actor, role, name: actor === 'player' ? 'Player One' : 'Admin', age: null, gender: '', duprId: '',
        reClubId: actor === 'player' ? 'Ace' : '', profileImageUrl: '', skills: {}, createdAt: '', emailValidated: true,
      },
    }));
    jest.spyOn(app, 'getMemberAccount').mockImplementation(async (memberId) => ({
      memberId, name: 'Added Player', reClubId: 'Added', role: 'member', age: null, gender: '', duprId: '',
      profileImageUrl: '', skills: {}, createdAt: '', emailValidated: true, email: '', contactNo: '', emergencyContact: '',
    }));
    service = new WorkshopsService(app);
    Object.defineProperty(service, 'table', { value: () => table });
  });

  const createWorkshop = () => service.create('token', {
    name: ' Dinking clinic ', description: 'Soft game', startDate: '2026-12-01', endDate: '2026-12-15',
  });

  it('runs enrollment approval and assessment through to the member view', async () => {
    const workshop = await createWorkshop();
    expect(workshop).toMatchObject({ name: 'Dinking clinic', status: 'Active' });

    actor = 'player';
    role = 'member';
    await expect(service.enroll('token', workshop.workshopId)).resolves.toEqual({ workshopId: workshop.workshopId, enrollmentStatus: 'Pending' });
    expect((await service.memberOverview('token')).activeWorkshops[0].enrollmentStatus).toBe('Pending');
    await expect(service.participants('token', workshop.workshopId)).rejects.toBeInstanceOf(ForbiddenException);

    actor = 'admin-1';
    role = 'admin';
    expect(await service.listForAdmin('token')).toEqual([expect.objectContaining({ pendingCount: 1, participantCount: 0 })]);
    await expect(service.saveAssessment('token', workshop.workshopId, 'player', { skills: {} }))
      .rejects.toBeInstanceOf(ConflictException);
    await service.reviewEnrollment('token', workshop.workshopId, 'player', 'Approved');
    await service.saveAssessment('token', workshop.workshopId, 'player', {
      skills: { dink: 7, serve: null }, level: 'Intermediate', generalFeedback: ' Great hands ', areasOfImprovement: 'Footwork',
    });
    await service.updateStatus('token', workshop.workshopId, 'Completed');

    actor = 'player';
    role = 'member';
    const overview = await service.memberOverview('token');
    expect(overview.activeWorkshops).toEqual([]);
    expect(overview.myWorkshops).toEqual([expect.objectContaining({
      workshop: expect.objectContaining({ status: 'Completed' }),
      level: 'Intermediate', generalFeedback: 'Great hands', areasOfImprovement: 'Footwork',
      skills: expect.objectContaining({ dink: 7, serve: null, drive: null }),
    })]);
    await expect(service.enroll('token', workshop.workshopId)).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets admins add members directly as approved participants', async () => {
    const workshop = await createWorkshop();
    await expect(service.addParticipant('token', workshop.workshopId, 'member-2'))
      .resolves.toMatchObject({ memberId: 'member-2', name: 'Added Player', status: 'Approved' });
    expect(await service.participants('token', workshop.workshopId)).toHaveLength(1);
  });

  it('saves edited details through the admin endpoint without changing status or enrollment records', async () => {
    const workshop = await createWorkshop();
    await service.addParticipant('token', workshop.workshopId, 'member-2');
    await service.saveAssessment('token', workshop.workshopId, 'member-2', { skills: { dink: 8 } });
    actor = 'player';
    role = 'member';
    await service.enroll('token', workshop.workshopId);
    actor = 'admin-1';
    role = 'admin';
    await service.updateStatus('token', workshop.workshopId, 'Completed');

    const details = { name: ' Soft game clinic ', description: ' Updated program ', startDate: '2026-12-20', endDate: '' };
    const expected = { ...details, name: 'Soft game clinic', description: 'Updated program' };
    const module = await Test.createTestingModule({
      controllers: [WorkshopsController],
      providers: [{ provide: WorkshopsService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    try {
      await app.init();
      await request(app.getHttpServer())
        .put(`/workshops/admin/${workshop.workshopId}`)
        .set('Cookie', 'spaqueue_member_session=token')
        .send({ ...details, status: 'Active' })
        .expect(200)
        .expect({ ...expected, workshopId: workshop.workshopId, status: 'Completed', createdAt: workshop.createdAt });
    } finally {
      await app.close();
    }

    expect(await service.listForAdmin('token')).toEqual([
      { ...workshop, ...expected, status: 'Completed', participantCount: 1, pendingCount: 1 },
    ]);
    expect(await service.participants('token', workshop.workshopId)).toEqual([
      expect.objectContaining({ memberId: 'player', status: 'Pending' }),
      expect.objectContaining({ memberId: 'member-2', status: 'Approved', skills: expect.objectContaining({ dink: 8 }) }),
    ]);
  });

  it('rejects unauthorized edits, invalid dates, and missing workshops without changing details', async () => {
    const workshop = await createWorkshop();
    const details = { name: 'New name', startDate: '2026-12-10' };
    role = 'member';
    await expect(service.updateDetails('token', workshop.workshopId, details)).rejects.toBeInstanceOf(ForbiddenException);
    role = 'admin';
    await expect(service.updateDetails('token', workshop.workshopId, { ...details, name: ' ' }))
      .rejects.toThrow('Workshop name is required.');
    await expect(service.updateDetails('token', workshop.workshopId, { ...details, startDate: '2026-02-30' }))
      .rejects.toThrow('Enter a valid date in YYYY-MM-DD format.');
    await expect(service.updateDetails('token', workshop.workshopId, { ...details, endDate: '2026-12-09' }))
      .rejects.toThrow('End date cannot be before the start date.');
    await expect(service.updateDetails('token', '12345678-1234-4234-8234-123456789abc', details))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(await service.listForAdmin('token')).toEqual([workshop]);
  });

  it('reports a workshop edit conflict if the stored row changes during the update', async () => {
    const workshop = await createWorkshop();
    table.updateEntity.mockRejectedValueOnce(Object.assign(new Error('ETag mismatch'), { statusCode: 412 }));
    await expect(service.updateDetails('token', workshop.workshopId, { name: 'New name', startDate: workshop.startDate }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(await service.listForAdmin('token')).toEqual([workshop]);
  });

  it('summarizes each skill from the latest workshop that rated it, defaulting to 0', async () => {
    const older = await createWorkshop();
    rows.set(key('workshop', older.workshopId), { ...rows.get(key('workshop', older.workshopId)), CreatedAt: '2026-11-01T00:00:00Z' });
    const newer = await createWorkshop();
    const unrated = await createWorkshop();
    for (const workshop of [older, newer, unrated]) await service.addParticipant('token', workshop.workshopId, 'member-2');
    await service.saveAssessment('token', newer.workshopId, 'member-2', { skills: { drive: 8, dink: null } });
    // The older workshop is rated last, but the newer workshop still wins for shared skills.
    await service.saveAssessment('token', older.workshopId, 'member-2', { skills: { drive: 3, dink: 6 } });

    actor = 'player';
    role = 'member';
    const summary = await service.memberRatingSummary('token', 'member-2');
    expect(summary.assessedWorkshopCount).toBe(2);
    expect(summary.skills).toMatchObject({ drive: 8, dink: 6, serve: 0 });
    await expect(service.memberRatingSummary('token', "x' or 'a")).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects invalid workshop input and assessments', async () => {
    await expect(service.create('token', { name: '', startDate: '2026-12-01' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create('token', { name: 'Clinic', startDate: '2026-12-10', endDate: '2026-12-01' }))
      .rejects.toBeInstanceOf(BadRequestException);
    const workshop = await createWorkshop();
    await service.addParticipant('token', workshop.workshopId, 'member-2');
    for (const body of [
      { skills: { dink: 11 } }, { skills: { smash: 5 } }, { skills: {}, level: 'Expert' }, { skills: 'bad' },
    ]) {
      await expect(service.saveAssessment('token', workshop.workshopId, 'member-2', body)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(service.updateStatus('token', workshop.workshopId, 'Archived')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.enroll('token', "x' or 'a' eq 'a")).rejects.toBeInstanceOf(BadRequestException);
  });
});
