import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppController } from './app.controller';
import { AppService, MemberRole } from './app.service';

describe('Member birthdays', () => {
  let service: AppService;
  let role: MemberRole;
  const member = (rowKey: string, Name: string, Birthday: string) => ({
    rowKey, Name, Birthday, Status: 'Approved', EmailValidated: true,
  });
  const result = (memberId: string, name: string, birthDay: number, profileImageUrl = '') => ({
    memberId, name, profileImageUrl, birthDay,
  });
  const rows = [
    member('late', 'Late birthday', '1970-02-28'),
    member('zoe', 'Zoe', '1980-02-03'),
    { ...member('amy', 'Amy', '2000-02-03'), ProfileImageUrl: 'https://images.example/amy.png' },
    member('leap', 'Leap birthday', '2000-02-29'),
    member('march', 'March birthday', '1990-03-01'),
    member('missing', 'Missing birthday', ''),
    member('invalid', 'Invalid birthday', '1990-02-30'),
    { ...member('pending', 'Pending', '1990-02-01'), Status: 'Pending' },
    { ...member('unverified', 'Unverified', '1990-02-01'), EmailValidated: false },
  ];
  const listEntities = jest.fn(() => rows);

  beforeEach(() => {
    role = 'admin';
    listEntities.mockClear();
    service = new AppService();
    Object.defineProperty(service, 'getMembersTableClient', { value: () => ({ listEntities }) });
    jest.spyOn(service, 'getMemberSession').mockImplementation((token) => {
      if (!token) throw new UnauthorizedException();
      return Promise.resolve({
        authenticated: true,
        member: { memberId: 'admin', name: 'Admin', role, age: null, gender: '', duprId: '', reClubId: '', profileImageUrl: '', skills: {}, createdAt: '', emailValidated: true },
      });
    });
  });

  it('filters by birth month and orders by day, not birth year, including leap-day birthdays', async () => {
    expect(await service.getMemberBirthdays('session', '2')).toEqual([
      result('amy', 'Amy', 3, 'https://images.example/amy.png'),
      result('zoe', 'Zoe', 3),
      result('late', 'Late birthday', 28),
      result('leap', 'Leap birthday', 29),
    ]);
    expect(await service.getMemberBirthdays('session', '3')).toEqual([
      result('march', 'March birthday', 1),
    ]);
    expect(await service.getMemberBirthdays('session', '12')).toEqual([]);
    expect(await service.getMemberBirthdays('session', '1')).toEqual([]);
  });

  it.each<MemberRole>(['member', 'club-owner', 'balance-staff'])('denies %s before reading birthdays', async (denied) => {
    role = denied;
    await expect(service.getMemberBirthdays('session', '2')).rejects.toBeInstanceOf(ForbiddenException);
    expect(listEntities).not.toHaveBeenCalled();
  });

  it('requires an authenticated session', async () => {
    await expect(service.getMemberBirthdays('', '2')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(listEntities).not.toHaveBeenCalled();
  });

  it.each([undefined, '', '0', '13', '-1', '2.5', '2junk', ['2', '3']])('rejects invalid month %p before reading members', async (month) => {
    await expect(service.getMemberBirthdays('session', month)).rejects.toBeInstanceOf(BadRequestException);
    expect(listEntities).not.toHaveBeenCalled();
  });

  it('propagates storage failures instead of returning an empty list', async () => {
    listEntities.mockImplementationOnce(() => { throw new Error('Storage unavailable'); });
    await expect(service.getMemberBirthdays('session', '2')).rejects.toThrow();
  });

  it('forwards the session cookie and month over HTTP and prevents caching', async () => {
    const getMemberBirthdays = jest.fn().mockResolvedValue([result('amy', 'Amy', 3)]);
    const module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: AppService, useValue: { getMemberBirthdays } }],
    }).compile();
    const app = module.createNestApplication();
    await app.init();
    try {
      await request(app.getHttpServer()).get('/admin/member-birthdays?month=2')
        .set('Cookie', 'spaqueue_member_session=admin-session')
        .expect('Cache-Control', 'private, no-store')
        .expect(200, [result('amy', 'Amy', 3)]);
      expect(getMemberBirthdays).toHaveBeenCalledWith('admin-session', '2');
    } finally {
      await app.close();
    }
  });
});
