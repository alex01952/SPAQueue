import {
  BadGatewayException, BadRequestException, ConflictException, ForbiddenException,
  HttpException, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { DefaultAzureCredential } from '@azure/identity';
import { TableClient } from '@azure/data-tables';
import { randomUUID } from 'node:crypto';
import { AppService } from './app.service';
import { isMissingTableEntity } from './azure-table-errors';

export const workshopSkillKeys = [
  'serve', 'return', 'drive', 'drop', 'dink', 'volley', 'lob', 'overhead', 'reset', 'block',
  'speedUp', 'counter', 'flick', 'roll', 'attack', 'defense', 'footwork', 'positioning',
  'courtCoverage', 'consistency', 'accuracy', 'shotPlacement', 'shotSelection', 'courtAwareness',
  'communication',
] as const;
export const workshopLevels = ['Novice', 'Low Intermediate', 'Intermediate', 'High Intermediate', 'Advanced'] as const;

export type WorkshopStatus = 'Active' | 'Completed';
export type WorkshopEnrollmentStatus = 'Pending' | 'Approved' | 'Declined';
export type WorkshopLevel = typeof workshopLevels[number];

export interface Workshop {
  workshopId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  status: WorkshopStatus;
  createdAt: string;
}

export interface WorkshopAssessment {
  skills: Record<string, number | null>;
  generalFeedback: string;
  areasOfImprovement: string;
  level: WorkshopLevel | '';
  ratedAt: string | null;
}

export interface WorkshopParticipant extends WorkshopAssessment {
  workshopId: string;
  memberId: string;
  name: string;
  reClubId: string;
  status: WorkshopEnrollmentStatus;
  requestedAt: string;
  reviewedAt: string | null;
}

type Entity = Record<string, unknown> & { partitionKey?: string; rowKey?: string; etag?: string };

const workshopIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const memberIdPattern = /^[A-Za-z0-9_-]{1,200}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const workshopPartition = 'workshop';
const enrollmentPartition = 'enrollment';

@Injectable()
export class WorkshopsService {
  private readonly logger = new Logger(WorkshopsService.name);
  private tableClient?: TableClient;

  constructor(private readonly app: AppService) {}

  private table(): TableClient {
    if (!this.tableClient) {
      const account = process.env.MEMBERS_AZURE_STORAGE_ACCOUNT;
      if (!account) throw new Error('Workshop storage is not configured.');
      this.tableClient = new TableClient(
        `https://${account}.table.core.windows.net`,
        process.env.WORKSHOPS_AZURE_TABLE ?? 'Workshops',
        new DefaultAzureCredential(),
      );
    }
    return this.tableClient;
  }

  private failure(error: unknown): HttpException {
    if (error instanceof HttpException) return error;
    this.logger.error('Workshop storage operation failed.', error);
    return new BadGatewayException('Unable to complete the workshop request. Refresh before retrying.');
  }

  private async admin(token: string) {
    const session = await this.app.getMemberSession(token);
    if (session.member.role !== 'admin') throw new ForbiddenException('Only admins can manage workshops.');
    return session.member;
  }

  private validateWorkshopId(workshopId: string) {
    if (!workshopIdPattern.test(workshopId ?? '')) throw new BadRequestException('Invalid workshop identifier.');
  }

  private validateMemberId(memberId: string) {
    if (!memberIdPattern.test(memberId ?? '')) throw new BadRequestException('Invalid member identifier.');
  }

  private text(value: unknown, field: string, max: number, required = false) {
    if (value === undefined || value === null) value = '';
    if (typeof value !== 'string') throw new BadRequestException(`${field} must be text.`);
    const trimmed = value.trim();
    if (required && !trimmed) throw new BadRequestException(`${field} is required.`);
    if (trimmed.length > max) throw new BadRequestException(`${field} must be ${max} characters or fewer.`);
    return trimmed;
  }

  private toWorkshop(entity: Entity): Workshop {
    return {
      workshopId: String(entity.rowKey ?? ''),
      name: String(entity.Name ?? ''),
      description: String(entity.Description ?? ''),
      startDate: String(entity.StartDate ?? ''),
      endDate: String(entity.EndDate ?? ''),
      status: entity.Status === 'Completed' ? 'Completed' : 'Active',
      createdAt: String(entity.CreatedAt ?? ''),
    };
  }

  private parseSkills(value: unknown): Record<string, number | null> {
    let parsed: unknown = {};
    try { parsed = JSON.parse(String(value || '{}')); } catch { parsed = {}; }
    const source = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    return Object.fromEntries(workshopSkillKeys.map((key) => {
      const rating = source[key];
      return [key, typeof rating === 'number' && Number.isInteger(rating) && rating >= 0 && rating <= 10 ? rating : null];
    }));
  }

  private toParticipant(entity: Entity): WorkshopParticipant {
    const level = workshopLevels.find((item) => item === entity.Level) ?? '';
    const status = ['Pending', 'Approved', 'Declined'].includes(String(entity.Status))
      ? entity.Status as WorkshopEnrollmentStatus : 'Pending';
    return {
      workshopId: String(entity.WorkshopId ?? ''),
      memberId: String(entity.MemberId ?? ''),
      name: String(entity.MemberName ?? ''),
      reClubId: String(entity.ReclubId ?? ''),
      status,
      requestedAt: String(entity.RequestedAt ?? ''),
      reviewedAt: entity.ReviewedAt ? String(entity.ReviewedAt) : null,
      skills: this.parseSkills(entity.Skills),
      generalFeedback: String(entity.GeneralFeedback ?? ''),
      areasOfImprovement: String(entity.AreasOfImprovement ?? ''),
      level,
      ratedAt: entity.RatedAt ? String(entity.RatedAt) : null,
    };
  }

  private enrollmentKey(workshopId: string, memberId: string) {
    return `${workshopId}:${memberId}`;
  }

  private async getWorkshopEntity(workshopId: string): Promise<Entity> {
    this.validateWorkshopId(workshopId);
    try {
      return await this.table().getEntity<Record<string, unknown>>(workshopPartition, workshopId);
    } catch (error) {
      if (isMissingTableEntity(error)) throw new NotFoundException('Workshop was not found.');
      throw error;
    }
  }

  private async getEnrollmentEntity(workshopId: string, memberId: string): Promise<Entity | null> {
    try {
      return await this.table().getEntity<Record<string, unknown>>(enrollmentPartition, this.enrollmentKey(workshopId, memberId));
    } catch (error) {
      if (isMissingTableEntity(error)) return null;
      throw error;
    }
  }

  private async listWorkshopEntities(): Promise<Entity[]> {
    const entities: Entity[] = [];
    for await (const entity of this.table().listEntities<Record<string, unknown>>({
      queryOptions: { filter: `PartitionKey eq '${workshopPartition}'` },
    })) entities.push(entity);
    return entities;
  }

  private async listEnrollments(field: 'WorkshopId' | 'MemberId', value: string): Promise<WorkshopParticipant[]> {
    const participants: WorkshopParticipant[] = [];
    // Values are pre-validated against strict patterns, so they cannot contain quotes.
    for await (const entity of this.table().listEntities<Record<string, unknown>>({
      queryOptions: { filter: `PartitionKey eq '${enrollmentPartition}' and ${field} eq '${value}'` },
    })) participants.push(this.toParticipant(entity));
    return participants;
  }

  private sortWorkshops(workshops: Workshop[]) {
    return workshops.sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));
  }

  async listForAdmin(token: string) {
    await this.admin(token);
    try {
      const [workshops, enrollments] = await Promise.all([
        this.listWorkshopEntities(),
        (async () => {
          const items: Entity[] = [];
          for await (const entity of this.table().listEntities<Record<string, unknown>>({
            queryOptions: { filter: `PartitionKey eq '${enrollmentPartition}'`, select: ['WorkshopId', 'Status'] },
          })) items.push(entity);
          return items;
        })(),
      ]);
      return this.sortWorkshops(workshops.map((entity) => this.toWorkshop(entity))).map((workshop) => {
        const own = enrollments.filter((item) => item.WorkshopId === workshop.workshopId);
        return {
          ...workshop,
          participantCount: own.filter((item) => item.Status === 'Approved').length,
          pendingCount: own.filter((item) => item.Status === 'Pending').length,
        };
      });
    } catch (error) { throw this.failure(error); }
  }

  private validateDetails(body: Record<string, unknown> | undefined) {
    const name = this.text(body?.name, 'Workshop name', 120, true);
    const description = this.text(body?.description, 'Description', 2000);
    const startDate = this.text(body?.startDate, 'Start date', 10, true);
    const endDate = this.text(body?.endDate, 'End date', 10);
    for (const date of [startDate, endDate].filter(Boolean)) {
      const parsed = new Date(`${date}T00:00:00Z`);
      if (!datePattern.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        throw new BadRequestException('Enter a valid date in YYYY-MM-DD format.');
      }
    }
    if (endDate && endDate < startDate) throw new BadRequestException('End date cannot be before the start date.');
    return { name, description, startDate, endDate };
  }

  async create(token: string, body: Record<string, unknown> | undefined) {
    const admin = await this.admin(token);
    const { name, description, startDate, endDate } = this.validateDetails(body);
    const workshopId = randomUUID();
    const now = new Date().toISOString();
    try {
      await this.table().createEntity({
        partitionKey: workshopPartition, rowKey: workshopId, Name: name, Description: description,
        StartDate: startDate, EndDate: endDate, Status: 'Active', CreatedAt: now, CreatedBy: admin.memberId, UpdatedAt: now,
      });
      return { workshopId, name, description, startDate, endDate, status: 'Active' as const, createdAt: now, participantCount: 0, pendingCount: 0 };
    } catch (error) { throw this.failure(error); }
  }

  async updateDetails(token: string, workshopId: string, body: Record<string, unknown> | undefined): Promise<Workshop> {
    await this.admin(token);
    const { name, description, startDate, endDate } = this.validateDetails(body);
    try {
      const entity = await this.getWorkshopEntity(workshopId);
      const update = {
        partitionKey: workshopPartition, rowKey: workshopId, Name: name, Description: description,
        StartDate: startDate, EndDate: endDate, UpdatedAt: new Date().toISOString(),
      };
      await this.table().updateEntity(update, 'Merge', { etag: entity.etag });
      return this.toWorkshop({ ...entity, ...update });
    } catch (error) {
      if (isMissingTableEntity(error)) throw new NotFoundException('Workshop was not found.');
      if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 412) {
        throw new ConflictException('The workshop changed. Refresh before editing again.');
      }
      throw this.failure(error);
    }
  }

  async updateStatus(token: string, workshopId: string, status: unknown) {
    await this.admin(token);
    if (status !== 'Active' && status !== 'Completed') throw new BadRequestException('Status must be Active or Completed.');
    try {
      const entity = await this.getWorkshopEntity(workshopId);
      await this.table().updateEntity({
        partitionKey: workshopPartition, rowKey: workshopId, Status: status, UpdatedAt: new Date().toISOString(),
      }, 'Merge');
      return { ...this.toWorkshop(entity), status };
    } catch (error) { throw this.failure(error); }
  }

  async participants(token: string, workshopId: string) {
    await this.admin(token);
    this.validateWorkshopId(workshopId);
    try {
      await this.getWorkshopEntity(workshopId);
      const statusOrder = { Pending: 0, Approved: 1, Declined: 2 };
      return (await this.listEnrollments('WorkshopId', workshopId))
        .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.name.localeCompare(b.name));
    } catch (error) { throw this.failure(error); }
  }

  async addParticipant(token: string, workshopId: string, memberId: unknown) {
    const admin = await this.admin(token);
    if (typeof memberId !== 'string') throw new BadRequestException('Invalid member identifier.');
    this.validateMemberId(memberId);
    try {
      const workshop = this.toWorkshop(await this.getWorkshopEntity(workshopId));
      if (workshop.status !== 'Active') throw new ConflictException('Members can only be added to active workshops.');
      const member = await this.app.getMemberAccount(memberId);
      const existing = await this.getEnrollmentEntity(workshopId, memberId);
      if (existing?.Status === 'Approved') return this.toParticipant(existing);
      const now = new Date().toISOString();
      const entity = {
        partitionKey: enrollmentPartition, rowKey: this.enrollmentKey(workshopId, memberId),
        WorkshopId: workshopId, MemberId: memberId, MemberName: member.name, ReclubId: member.reClubId,
        Status: 'Approved', RequestedAt: String(existing?.RequestedAt ?? now), ReviewedAt: now, ReviewedBy: admin.memberId,
      };
      await this.table().upsertEntity(entity, 'Merge');
      return this.toParticipant({ ...existing, ...entity });
    } catch (error) { throw this.failure(error); }
  }

  async reviewEnrollment(token: string, workshopId: string, memberId: string, decision: 'Approved' | 'Declined') {
    const admin = await this.admin(token);
    this.validateWorkshopId(workshopId);
    this.validateMemberId(memberId);
    try {
      const existing = await this.getEnrollmentEntity(workshopId, memberId);
      if (!existing) throw new NotFoundException('Enrollment was not found. Refresh the list.');
      if (existing.Status === decision) return this.toParticipant(existing);
      if (existing.Status !== 'Pending') throw new ConflictException('This enrollment has already been reviewed.');
      const update = {
        partitionKey: enrollmentPartition, rowKey: this.enrollmentKey(workshopId, memberId),
        Status: decision, ReviewedAt: new Date().toISOString(), ReviewedBy: admin.memberId,
      };
      await this.table().updateEntity(update, 'Merge', { etag: existing.etag });
      return this.toParticipant({ ...existing, ...update });
    } catch (error) {
      if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 412) {
        throw new ConflictException('The enrollment changed. Refresh before reviewing again.');
      }
      throw this.failure(error);
    }
  }

  async saveAssessment(token: string, workshopId: string, memberId: string, body: Record<string, unknown> | undefined) {
    const admin = await this.admin(token);
    this.validateWorkshopId(workshopId);
    this.validateMemberId(memberId);
    const rawSkills = body?.skills;
    if (!rawSkills || typeof rawSkills !== 'object' || Array.isArray(rawSkills)) {
      throw new BadRequestException('Skill ratings are required.');
    }
    const skills: Record<string, number | null> = {};
    for (const [key, value] of Object.entries(rawSkills as Record<string, unknown>)) {
      if (!(workshopSkillKeys as readonly string[]).includes(key)) throw new BadRequestException(`Unknown skill: ${key}.`);
      if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10)) {
        throw new BadRequestException('Skill ratings must be whole numbers from 0 to 10.');
      }
      skills[key] = value as number | null;
    }
    const level = body?.level ?? '';
    if (level !== '' && !(workshopLevels as readonly unknown[]).includes(level)) {
      throw new BadRequestException(`Level must be one of: ${workshopLevels.join(', ')}.`);
    }
    const generalFeedback = this.text(body?.generalFeedback, 'General feedback', 4000);
    const areasOfImprovement = this.text(body?.areasOfImprovement, 'Areas of improvement', 4000);
    try {
      const existing = await this.getEnrollmentEntity(workshopId, memberId);
      if (!existing || existing.Status !== 'Approved') {
        throw new ConflictException('Only approved workshop participants can be rated.');
      }
      const update = {
        partitionKey: enrollmentPartition, rowKey: this.enrollmentKey(workshopId, memberId),
        Skills: JSON.stringify(this.parseSkills(JSON.stringify(skills))), GeneralFeedback: generalFeedback,
        AreasOfImprovement: areasOfImprovement, Level: level, RatedAt: new Date().toISOString(), RatedBy: admin.memberId,
      };
      await this.table().updateEntity(update, 'Merge');
      return this.toParticipant({ ...existing, ...update });
    } catch (error) { throw this.failure(error); }
  }

  async memberOverview(token: string) {
    const session = await this.app.getMemberSession(token);
    try {
      const [workshopEntities, enrollments] = await Promise.all([
        this.listWorkshopEntities(),
        this.listEnrollments('MemberId', session.member.memberId),
      ]);
      const workshops = this.sortWorkshops(workshopEntities.map((entity) => this.toWorkshop(entity)));
      const byId = new Map(workshops.map((workshop) => [workshop.workshopId, workshop]));
      return {
        activeWorkshops: workshops.filter((workshop) => workshop.status === 'Active').map((workshop) => ({
          ...workshop,
          enrollmentStatus: enrollments.find((item) => item.workshopId === workshop.workshopId)?.status ?? null,
        })),
        myWorkshops: enrollments
          .filter((item) => item.status === 'Approved' && byId.has(item.workshopId))
          .map((item) => {
            const workshop = byId.get(item.workshopId)!;
            return {
              workshop, skills: item.skills, generalFeedback: item.generalFeedback,
              areasOfImprovement: item.areasOfImprovement, level: item.level, ratedAt: item.ratedAt,
            };
          })
          .sort((a, b) => b.workshop.startDate.localeCompare(a.workshop.startDate)),
      };
    } catch (error) { throw this.failure(error); }
  }

  async memberRatingSummary(token: string, memberId: string) {
    await this.app.getMemberSession(token);
    this.validateMemberId(memberId);
    try {
      const [workshopEntities, enrollments] = await Promise.all([
        this.listWorkshopEntities(),
        this.listEnrollments('MemberId', memberId),
      ]);
      const byId = new Map(workshopEntities.map((entity) => [String(entity.rowKey ?? ''), this.toWorkshop(entity)]));
      const assessed = enrollments
        .filter((item) => item.status === 'Approved' && item.ratedAt && byId.has(item.workshopId))
        .map((item) => ({ item, workshop: byId.get(item.workshopId)! }))
        // Newest workshop first, so the first rating found for each skill is the latest one.
        .sort((a, b) => b.workshop.createdAt.localeCompare(a.workshop.createdAt)
          || b.workshop.startDate.localeCompare(a.workshop.startDate));
      const skills = Object.fromEntries(workshopSkillKeys.map((key) => [
        key, assessed.map(({ item }) => item.skills[key]).find((value) => typeof value === 'number') ?? 0,
      ])) as Record<string, number>;
      return { skills, assessedWorkshopCount: assessed.length };
    } catch (error) { throw this.failure(error); }
  }

  async enroll(token: string, workshopId: string) {
    const session = await this.app.getMemberSession(token);
    const memberId = session.member.memberId;
    try {
      const workshop = this.toWorkshop(await this.getWorkshopEntity(workshopId));
      if (workshop.status !== 'Active') throw new ConflictException('Enrollment is only open for active workshops.');
      const existing = await this.getEnrollmentEntity(workshopId, memberId);
      if (existing && existing.Status !== 'Declined') return { workshopId, enrollmentStatus: this.toParticipant(existing).status };
      await this.table().upsertEntity({
        partitionKey: enrollmentPartition, rowKey: this.enrollmentKey(workshopId, memberId),
        WorkshopId: workshopId, MemberId: memberId, MemberName: session.member.name, ReclubId: session.member.reClubId,
        Status: 'Pending', RequestedAt: new Date().toISOString(), ReviewedAt: '', ReviewedBy: '',
      }, 'Merge');
      return { workshopId, enrollmentStatus: 'Pending' as const };
    } catch (error) { throw this.failure(error); }
  }
}
