import { Body, Controller, Get, Header, Headers, Param, Patch, Post, Put } from '@nestjs/common';
import { WorkshopsService } from './workshops.service';

@Controller('workshops')
export class WorkshopsController {
  constructor(private readonly workshops: WorkshopsService) {}

  private token(cookie: string) {
    const value = cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('spaqueue_member_session='));
    return value ? value.slice('spaqueue_member_session='.length) : '';
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  overview(@Headers('cookie') cookie = '') { return this.workshops.memberOverview(this.token(cookie)); }

  @Get('members/:memberId/ratings')
  @Header('Cache-Control', 'private, no-store')
  memberRatings(@Headers('cookie') cookie = '', @Param('memberId') memberId: string) {
    return this.workshops.memberRatingSummary(this.token(cookie), memberId);
  }

  @Post(':workshopId/enrollments')
  @Header('Cache-Control', 'private, no-store')
  enroll(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string) {
    return this.workshops.enroll(this.token(cookie), workshopId);
  }

  @Get('admin')
  @Header('Cache-Control', 'private, no-store')
  list(@Headers('cookie') cookie = '') { return this.workshops.listForAdmin(this.token(cookie)); }

  @Post('admin')
  @Header('Cache-Control', 'private, no-store')
  create(@Headers('cookie') cookie = '', @Body() body?: Record<string, unknown>) {
    return this.workshops.create(this.token(cookie), body);
  }

  @Put('admin/:workshopId')
  @Header('Cache-Control', 'private, no-store')
  updateDetails(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string, @Body() body?: Record<string, unknown>) {
    return this.workshops.updateDetails(this.token(cookie), workshopId, body);
  }

  @Patch('admin/:workshopId/status')
  @Header('Cache-Control', 'private, no-store')
  status(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string, @Body('status') status: unknown) {
    return this.workshops.updateStatus(this.token(cookie), workshopId, status);
  }

  @Get('admin/:workshopId/participants')
  @Header('Cache-Control', 'private, no-store')
  participants(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string) {
    return this.workshops.participants(this.token(cookie), workshopId);
  }

  @Post('admin/:workshopId/participants')
  @Header('Cache-Control', 'private, no-store')
  addParticipant(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string, @Body('memberId') memberId: unknown) {
    return this.workshops.addParticipant(this.token(cookie), workshopId, memberId);
  }

  @Patch('admin/:workshopId/participants/:memberId/approve')
  @Header('Cache-Control', 'private, no-store')
  approve(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string, @Param('memberId') memberId: string) {
    return this.workshops.reviewEnrollment(this.token(cookie), workshopId, memberId, 'Approved');
  }

  @Patch('admin/:workshopId/participants/:memberId/decline')
  @Header('Cache-Control', 'private, no-store')
  decline(@Headers('cookie') cookie = '', @Param('workshopId') workshopId: string, @Param('memberId') memberId: string) {
    return this.workshops.reviewEnrollment(this.token(cookie), workshopId, memberId, 'Declined');
  }

  @Put('admin/:workshopId/participants/:memberId/assessment')
  @Header('Cache-Control', 'private, no-store')
  assess(
    @Headers('cookie') cookie = '', @Param('workshopId') workshopId: string,
    @Param('memberId') memberId: string, @Body() body?: Record<string, unknown>,
  ) {
    return this.workshops.saveAssessment(this.token(cookie), workshopId, memberId, body);
  }
}
