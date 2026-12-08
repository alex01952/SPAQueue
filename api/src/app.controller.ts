import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { AppService } from './app.service';
import type {
  DashboardAuthResult,
  ImportParticipantsResult,
  MemberRegistrationInput,
  MemberRegistrationResult,
  MemberSessionResult,
  MemberProfileImageUploadInput,
  MemberDirectoryEntry,
  MemberAccountDetails,
  MemberContact,
  MemberBirthday,
  MemberProfileUpdateInput,
  MemberRoleUpdateResult,
  MemberIdentifiersUpdateResult,
  PendingMemberRegistration,
  MemberRegistrationApprovalResult,
  MemberBalance,
  MemberBalanceInput,
  ClubSummary,
  ClubCreateResult,
  ClubMemberAssignment,
  ClubJoinRequest,
  ClubMemberProfileValidation,
  ClubChatMessage,
  EmailVerificationRequestResult,
  EmailVerificationResult,
  MonthlyParticipationUploadConfig,
  MonthlyParticipationUploadResult,
  MonthlyParticipationSummaryResponse,
  TournamentCreateInput,
  Tournament,
  TournamentRegistration,
  TournamentPrintingState,
  TournamentExperienceDetails,
  TournamentPaymentProofUploadInput,
  TournamentDocumentUploadInput,
  TournamentPartnerSearchResult,
  TournamentRoster,
  TournamentRosterPlayer,
  TournamentRosterTeam,
  TournamentPlanningState,
  TournamentLiveDrawState,
  ArchivedTournament,
  TournamentArchiveDetails,
  TournamentProtest,
  TournamentProtestInput,
  PlayerProfileValidation,
} from './app.service';
import { GameScore } from './queue.types';
import type { QueueSelectionMode, TeamMatchingMode } from './queue.types';

@Controller()
export class AppController {
  private readonly memberSessionCookieName = 'spaqueue_member_session';

  constructor(private readonly appService: AppService) {}

  @Get('admin/member-birthdays')
  @Header('Cache-Control', 'private, no-store')
  getMemberBirthdays(
    @Headers('cookie') cookieHeader = '',
    @Query('month') month: unknown = '',
  ): Promise<MemberBirthday[]> {
    return this.appService.getMemberBirthdays(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      month,
    );
  }

  @Get('admin/member-contacts')
  @Header('Cache-Control', 'private, no-store')
  searchMemberContacts(
    @Headers('cookie') cookieHeader = '',
    @Query('search') search: unknown = '',
  ): Promise<MemberContact[]> {
    return this.appService.searchMemberContacts(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      search,
    );
  }

  @Get('admin/email-announcements/recipients')
  @Header('Cache-Control', 'private, no-store')
  getAnnouncementRecipients(@Headers('cookie') cookieHeader = '') {
    return this.appService.getAnnouncementRecipients(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('admin/email-announcements/preview')
  @Header('Cache-Control', 'private, no-store')
  previewAnnouncement(
    @Headers('cookie') cookieHeader = '',
    @Body() body: unknown,
  ) {
    return this.appService.previewAnnouncement(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      body,
    );
  }

  @Post('admin/email-announcements/send')
  @Header('Cache-Control', 'private, no-store')
  sendAnnouncement(
    @Headers('cookie') cookieHeader = '',
    @Body() body: unknown,
  ) {
    return this.appService.sendAnnouncement(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      body,
    );
  }

  @Get('admin/email-announcements/:requestId')
  @Header('Cache-Control', 'private, no-store')
  getAnnouncementStatus(
    @Headers('cookie') cookieHeader = '',
    @Param('requestId') requestId: string,
  ) {
    return this.appService.getAnnouncementStatus(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      requestId,
    );
  }

  @Post('dashboard-auth')
  validateDashboardPassword(
    @Body('password') password?: string,
  ): DashboardAuthResult {
    return this.appService.validateDashboardPassword(password ?? '');
  }

  @Get('members/reclub-name-availability')
  @Header('Cache-Control', 'private, no-store')
  getReclubNameAvailability(@Query('name') name: unknown) {
    return this.appService.getReclubNameAvailability(name);
  }

  @Get('members/me/reclub-name-availability')
  @Header('Cache-Control', 'private, no-store')
  async getMyReclubNameAvailability(
    @Query('name') name: unknown,
    @Headers('cookie') cookieHeader = '',
  ) {
    const session = await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
    return this.appService.getReclubNameAvailability(name, session.member.memberId);
  }

  @Post('members/register')
  @UseInterceptors(
    FileInterceptor('profileImage', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  async registerMember(
    @Body() body: Record<string, unknown>,
    @UploadedFile() profileImage?: MemberProfileImageUploadInput,
  ): Promise<MemberRegistrationResult> {
    const member: MemberRegistrationInput = {
      name: String(body.name ?? ''),
      email: String(body.email ?? ''),
      contactNo: String(body.contactNo ?? ''),
      emergencyContact: String(body.emergencyContact ?? ''),
      birthday: String(body.birthday ?? ''),
      age: body.age === undefined ? undefined : Number(body.age),
      showAge: String(body.showAge).toLowerCase() === 'true',
      locationType: String(
        body.locationType ?? '',
      ) as MemberRegistrationInput['locationType'],
      location: String(body.location ?? ''),
      gender: String(body.gender ?? ''),
      duprId: String(body.duprId ?? ''),
      reClubId: String(body.reClubId ?? ''),
      profileImageUrl: String(body.profileImageUrl ?? ''),
      password: String(body.password ?? ''),
      skills: this.parseMemberSkills(body.skills),
    };

    return this.appService.registerMember(member, profileImage);
  }

  @Post('members/login')
  async loginMember(
    @Body('email') email = '',
    @Body('password') password = '',
    @Res({ passthrough: true }) response: Response,
  ): Promise<MemberSessionResult> {
    const login = await this.appService.loginMember(email, password);
    response.cookie(this.memberSessionCookieName, login.sessionToken, {
      httpOnly: true,
      maxAge: Math.max(0, Date.parse(login.expiresAt) - Date.now()),
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });

    return { authenticated: true, member: login.member };
  }

  @Get('members/session')
  getMemberSession(
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberSessionResult> {
    return this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('members/session/refresh')
  async refreshMemberSession(
    @Headers('cookie') cookieHeader = '',
    @Res({ passthrough: true }) response: Response,
  ): Promise<MemberSessionResult> {
    const session = await this.appService.refreshMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
    response.cookie(this.memberSessionCookieName, session.sessionToken, {
      httpOnly: true,
      maxAge: Math.max(0, Date.parse(session.expiresAt) - Date.now()),
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
    return { authenticated: true, member: session.member };
  }

  @Get('chat/messages')
  getClubChatMessages(
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubChatMessage[]> {
    return this.appService.getClubChatMessages(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('chat/messages')
  sendClubChatMessage(
    @Body('text') text = '',
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubChatMessage> {
    return this.appService.sendClubChatMessage(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      text,
    );
  }

  @Get('members')
  async getMemberDirectory(
    @Headers('cookie') cookieHeader = '',
    @Query('location') location = '',
    @Query('clubId') clubId = '',
  ): Promise<MemberDirectoryEntry[]> {
    return this.appService.getMemberDirectory(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      location,
      clubId,
    );
  }

  @Get('clubs/options')
  getClubOptions(@Headers('cookie') cookieHeader = ''): Promise<ClubSummary[]> {
    return this.appService.getClubs(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Get('tournaments')
  getTournaments(
    @Headers('cookie') cookieHeader = '',
  ): Promise<Tournament[]> {
    return this.appService.getTournaments(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Get('tournaments/:tournamentId/eligible-partners')
  getEligibleTournamentPartners(
    @Param('tournamentId') tournamentId: string,
    @Query('search') search: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPartnerSearchResult[]> {
    return this.appService.getEligibleTournamentPartners(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      search,
    );
  }

  @Get('members/me/tournament-registrations')
  getMyTournamentRegistrations(
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRegistration[]> {
    return this.appService.getMyTournamentRegistrations(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('tournaments/:tournamentId/registrations')
  @UseInterceptors(FileInterceptor('idFile', { limits: { fileSize: 10 * 1024 * 1024 } }))
  registerTournamentTeam(
    @Param('tournamentId') tournamentId: string,
    @Body('partnerId') partnerId: string,
    @Body('memberExperience') memberExperience: TournamentExperienceDetails,
    @Body('teamMemberIds') teamMemberIds: string[] | undefined,
    @Headers('cookie') cookieHeader = '',
    @Body('termsAccepted') termsAccepted?: boolean,
    @UploadedFile() idFile?: TournamentDocumentUploadInput,
    @Body('clubDetails') clubDetails?: string,
    @Body('tshirtSize') tshirtSize?: string,
  ): Promise<TournamentRegistration> {
    return this.appService.registerTournamentTeam(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      partnerId,
      this.parseTournamentFormValue(memberExperience),
      this.parseTournamentFormValue(teamMemberIds),
      this.parseTournamentFormValue(termsAccepted),
      idFile,
      clubDetails,
      tshirtSize,
    );
  }

  @Delete('tournaments/:tournamentId/registrations/:registrationId')
  cancelTournamentRegistration(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.cancelTournamentRegistration(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
    );
  }

  @Post('tournaments/:tournamentId/registrations/:registrationId/respond')
  @UseInterceptors(FileInterceptor('idFile', { limits: { fileSize: 10 * 1024 * 1024 } }))
  respondToTournamentInvitation(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Body('decision') decision: 'Accepted' | 'Declined',
    @Body('partnerExperience') partnerExperience: TournamentExperienceDetails,
    @Headers('cookie') cookieHeader = '',
    @Body('termsAccepted') termsAccepted?: boolean,
    @UploadedFile() idFile?: TournamentDocumentUploadInput,
    @Body('clubDetails') clubDetails?: string,
    @Body('tshirtSize') tshirtSize?: string,
  ): Promise<TournamentRegistration> {
    return this.appService.respondToTournamentInvitation(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
      decision,
      this.parseTournamentFormValue(partnerExperience),
      this.parseTournamentFormValue(termsAccepted),
      idFile,
      clubDetails,
      tshirtSize,
    );
  }

  @Post('admin/tournaments')
  @UseInterceptors(FileInterceptor('termsFile', { limits: { fileSize: 10 * 1024 * 1024 } }))
  createTournament(
    @Body() body: TournamentCreateInput,
    @Headers('cookie') cookieHeader = '',
    @UploadedFile() termsFile?: TournamentDocumentUploadInput,
  ): Promise<Tournament> {
    return this.appService.createTournament(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      body,
      termsFile,
    );
  }

  @Patch('admin/tournaments/:tournamentId')
  @UseInterceptors(FileInterceptor('termsFile', { limits: { fileSize: 10 * 1024 * 1024 } }))
  updateTournamentDetails(
    @Param('tournamentId') tournamentId: string,
    @Body() body: Partial<TournamentCreateInput> & { removeTerms?: boolean | string; version?: string },
    @Headers('cookie') cookieHeader = '',
    @UploadedFile() termsFile?: TournamentDocumentUploadInput,
  ): Promise<Tournament> {
    return this.appService.updateTournamentDetails(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, body, termsFile,
    );
  }

  @Patch('admin/tournaments/:tournamentId/pricing')
  setTournamentPricing(
    @Param('tournamentId') tournamentId: string,
    @Body('pricing') pricing: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<Tournament> {
    return this.appService.setTournamentPricing(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, pricing,
    );
  }

  @Patch('admin/tournaments/:tournamentId/tshirt-sizes')
  setTournamentTshirtSizes(
    @Param('tournamentId') tournamentId: string,
    @Body('tshirtSizes') tshirtSizes: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<Tournament> {
    return this.appService.setTournamentTshirtSizes(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      tshirtSizes,
    );
  }

  @Get('admin/tournaments/:tournamentId/printing-players')
  @Header('Cache-Control', 'private, no-store')
  getTournamentPrintingPlayers(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPrintingState> {
    return this.appService.getTournamentPrintingPlayers(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
  }

  @Patch('admin/tournaments/:tournamentId/printing-tags')
  @Header('Cache-Control', 'private, no-store')
  setTournamentPrintingTags(
    @Param('tournamentId') tournamentId: string,
    @Body('exportedForPrinting') exportedForPrinting: unknown,
    @Body('players') players: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ updated: true }> {
    return this.appService.setTournamentPrintingTags(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, exportedForPrinting, players,
    );
  }

  @Get('tournaments/:tournamentId/terms')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getTournamentTerms(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    const buffer = await this.appService.getTournamentTerms(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
    return new StreamableFile(buffer, { type: 'application/pdf', disposition: 'inline' });
  }

  @Get('admin/tournament-registrations')
  @Header('Cache-Control', 'private, no-store')
  getTournamentRegistrationsForAdmin(
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRegistration[]> {
    return this.appService.getTournamentRegistrationsForAdmin(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('admin/tournaments/:tournamentId/archive')
  archiveTournament(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ archived: true }> {
    return this.appService.archiveTournament(this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId);
  }

  @Delete('admin/tournaments/:tournamentId')
  deleteTournament(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.deleteTournament(this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId);
  }

  @Get('admin/tournament-archive')
  getArchivedTournaments(@Headers('cookie') cookieHeader = ''): Promise<ArchivedTournament[]> {
    return this.appService.getArchivedTournaments(this.readCookie(cookieHeader, this.memberSessionCookieName));
  }

  @Get('admin/tournament-archive/:tournamentId')
  @Header('Cache-Control', 'private, no-store')
  getTournamentArchiveDetails(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentArchiveDetails> {
    return this.appService.getTournamentArchiveDetails(this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId);
  }

  @Delete('admin/tournament-archive/:tournamentId')
  deleteArchivedTournament(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.deleteTournament(this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, true);
  }

  @Get('admin/tournament-archive/:tournamentId/terms')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getArchivedTournamentTerms(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    return new StreamableFile(
      await this.appService.getTournamentTerms(this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, true),
      { type: 'application/pdf', disposition: 'inline' },
    );
  }

  @Get('admin/tournament-archive/:tournamentId/registrations/:registrationId/payment-proofs/:memberId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getArchivedTournamentPaymentProof(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    const proof = await this.appService.getTournamentPaymentProof(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId, memberId, true,
    );
    return new StreamableFile(proof.buffer, { type: proof.contentType, disposition: 'inline' });
  }

  @Get('admin/tournament-archive/:tournamentId/protests/:protestId/evidence/:index')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getArchivedTournamentProtestEvidence(
    @Param('tournamentId') tournamentId: string,
    @Param('protestId') protestId: string,
    @Param('index', ParseIntPipe) index: number,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    const evidence = await this.appService.getTournamentProtestEvidence(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, protestId, index, true,
    );
    return new StreamableFile(evidence.buffer, { type: evidence.contentType, disposition: 'inline' });
  }

  @Patch('admin/tournaments/:tournamentId/registrations/:registrationId/decline')
  @Header('Cache-Control', 'private, no-store')
  declineTournamentRegistration(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Body('reason') reason: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true; failedRecipients: string[] }> {
    return this.appService.declineTournamentRegistration(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId, reason,
    );
  }

  @Patch('admin/tournaments/:tournamentId/registrations/:registrationId/approve')
  @Header('Cache-Control', 'private, no-store')
  approveTournamentRegistration(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRegistration & { approvalEmailFailedRecipients: string[] }> {
    return this.appService.approveTournamentRegistration(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
    );
  }

  @Post('tournaments/:tournamentId/registrations/:registrationId/payment-proof')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadTournamentPaymentProof(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @UploadedFile() file: TournamentPaymentProofUploadInput,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRegistration> {
    if (!file) throw new BadRequestException('Select a payment-proof file to upload.');
    return this.appService.uploadTournamentPaymentProof(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
      file,
    );
  }

  @Patch('admin/tournaments/:tournamentId/registrations/:registrationId/paid')
  markTournamentRegistrationPaid(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRegistration> {
    return this.appService.markTournamentRegistrationPaid(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId,
    );
  }

  @Delete('admin/tournaments/:tournamentId/registrations/:registrationId')
  removeTournamentRegistration(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.removeTournamentRegistration(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId,
    );
  }

  @Get('tournaments/:tournamentId/registrations/:registrationId/payment-proofs/:memberId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getTournamentPaymentProof(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    const proof = await this.appService.getTournamentPaymentProof(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId, memberId,
    );
    return new StreamableFile(proof.buffer, { type: proof.contentType, disposition: 'inline' });
  }

  @Get([
    'admin/tournaments/:tournamentId/registrations/:registrationId/player-ids/:memberId',
    'admin/tournament-archive/:tournamentId/registrations/:registrationId/player-ids/:memberId',
  ])
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getTournamentPlayerId(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
    @Req() request?: Request,
  ): Promise<StreamableFile> {
    const document = await this.appService.getTournamentPlayerId(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, registrationId, memberId,
      request?.url.startsWith('/admin/tournament-archive/') ?? false,
    );
    return new StreamableFile(document.buffer, { type: document.contentType, disposition: 'inline' });
  }

  private parseTournamentFormValue(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw new BadRequestException('Tournament registration form contains invalid JSON.');
    }
  }

  @Patch('admin/tournaments/:tournamentId/registration-status')
  setTournamentRegistrationStatus(
    @Param('tournamentId') tournamentId: string,
    @Body('closed') closed: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<Tournament> {
    return this.appService.setTournamentRegistrationClosed(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, closed,
    );
  }

  @Get('tournaments/:tournamentId/roster')
  getTournamentRoster(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRoster> {
    return this.appService.getTournamentRoster(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
  }

  @Post('admin/tournaments/:tournamentId/roster/teams')
  addTournamentRosterTeam(
    @Param('tournamentId') tournamentId: string,
    @Body('names') names: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRosterTeam> {
    return this.appService.addTournamentRosterTeam(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      names,
    );
  }

  @Get('admin/tournaments/:tournamentId/roster/:registrationId/players/:memberId/replacement-candidates')
  getTournamentRosterReplacementCandidates(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Param('memberId') memberId: string,
    @Query('search') search = '',
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPartnerSearchResult[]> {
    return this.appService.getTournamentRosterReplacementCandidates(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
      memberId,
      search,
    );
  }

  @Get('tournaments/:tournamentId/live-draw')
  @Header('Cache-Control', 'private, no-store')
  getTournamentLiveDraw(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentLiveDrawState> {
    return this.appService.getTournamentLiveDraw(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
  }

  @Post('tournaments/:tournamentId/live-draw/presence')
  @Header('Cache-Control', 'private, no-store')
  attendTournamentLiveDraw(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentLiveDrawState> {
    return this.appService.getTournamentLiveDraw(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, 'presence',
    );
  }

  @Post('tournaments/:tournamentId/live-draw/vote')
  @Header('Cache-Control', 'private, no-store')
  voteTournamentLiveDraw(
    @Param('tournamentId') tournamentId: string,
    @Body('eventId') eventId: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentLiveDrawState> {
    return this.appService.getTournamentLiveDraw(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, 'vote', eventId,
    );
  }

  @Post('admin/tournaments/:tournamentId/live-draw')
  @Header('Cache-Control', 'private, no-store')
  scheduleTournamentLiveDraw(
    @Param('tournamentId') tournamentId: string,
    @Body() body: { scheduledAt?: unknown; poolCount?: unknown; rosterFinalized?: unknown; expectedEventId?: unknown },
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentLiveDrawState> {
    return this.appService.scheduleTournamentLiveDraw(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, body,
    );
  }

  @Get('admin/tournaments/:tournamentId/planning')
  getTournamentPlanning(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPlanningState> {
    return this.appService.getTournamentPlanning(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
  }

  @Post('admin/tournaments/:tournamentId/planning/pools')
  randomizeTournamentPools(
    @Param('tournamentId') tournamentId: string,
    @Body('poolCount') poolCount: unknown,
    @Body('version') version: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPlanningState> {
    return this.appService.updateTournamentPlanning(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId, 'pools', poolCount, version,
    );
  }

  @Post('admin/tournaments/:tournamentId/planning/schedule')
  generateTournamentSchedule(
    @Param('tournamentId') tournamentId: string,
    @Body('courtCount') courtCount: unknown,
    @Body('version') version: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentPlanningState> {
    return this.appService.updateTournamentPlanning(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId, 'schedule', courtCount, version,
    );
  }

  @Patch('admin/tournaments/:tournamentId/roster/:registrationId/players/:memberId')
  replaceTournamentRosterPlayer(
    @Param('tournamentId') tournamentId: string,
    @Param('registrationId') registrationId: string,
    @Param('memberId') memberId: string,
    @Body('replacementMemberId') replacementMemberId: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentRosterPlayer> {
    return this.appService.replaceTournamentRosterPlayer(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      tournamentId,
      registrationId,
      memberId,
      replacementMemberId,
    );
  }

  @Post('tournaments/:tournamentId/protests')
  @UseInterceptors(FilesInterceptor('evidence', 5, { limits: { fileSize: 10 * 1024 * 1024, files: 5 } }))
  createTournamentProtest(
    @Param('tournamentId') tournamentId: string,
    @Body() body: TournamentProtestInput,
    @UploadedFiles() evidence: TournamentDocumentUploadInput[] | undefined,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentProtest> {
    return this.appService.createTournamentProtest(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, body, evidence,
    );
  }

  @Get('tournaments/:tournamentId/protests/mine')
  getMyTournamentProtests(
    @Param('tournamentId') tournamentId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentProtest[]> {
    return this.appService.getMyTournamentProtests(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId,
    );
  }

  @Get('tournaments/:tournamentId/protests/:protestId/evidence/:index')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getTournamentProtestEvidence(
    @Param('tournamentId') tournamentId: string,
    @Param('protestId') protestId: string,
    @Param('index', ParseIntPipe) index: number,
    @Headers('cookie') cookieHeader = '',
  ): Promise<StreamableFile> {
    const evidence = await this.appService.getTournamentProtestEvidence(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, protestId, index,
    );
    const inline = ['application/pdf', 'image/jpeg', 'image/png'].includes(evidence.contentType);
    const fileName = evidence.fileName.replace(/[^\w.\- ]/g, '_');
    return new StreamableFile(evidence.buffer, {
      type: evidence.contentType,
      disposition: `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`,
    });
  }

  @Get('admin/tournament-protests')
  getTournamentProtestsForAdmin(
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentProtest[]> {
    return this.appService.getTournamentProtestsForAdmin(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Patch('admin/tournaments/:tournamentId/protests/:protestId')
  reviewTournamentProtest(
    @Param('tournamentId') tournamentId: string,
    @Param('protestId') protestId: string,
    @Body('status') status: unknown,
    @Body('note') note: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<TournamentProtest> {
    return this.appService.reviewTournamentProtest(
      this.readCookie(cookieHeader, this.memberSessionCookieName), tournamentId, protestId, status, note,
    );
  }

  @Get('clubs/me/join-requests')
  getMyClubJoinRequests(
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubJoinRequest[]> {
    return this.appService.getMyClubJoinRequests(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('clubs/:clubId/join-requests')
  requestToJoinClub(
    @Param('clubId') clubId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubJoinRequest> {
    return this.appService.requestToJoinClub(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
    );
  }

  @Get('clubs/:clubId/join-requests/pending')
  getPendingClubJoinRequests(
    @Param('clubId') clubId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubJoinRequest[]> {
    return this.appService.getPendingClubJoinRequests(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
    );
  }

  @Patch('clubs/:clubId/join-requests/:memberId')
  reviewClubJoinRequest(
    @Param('clubId') clubId: string,
    @Param('memberId') memberId: string,
    @Body('decision') decision: 'Approved' | 'Rejected',
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubJoinRequest> {
    return this.appService.reviewClubJoinRequest(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
      memberId,
      decision,
    );
  }

  @Get('clubs/me/officer-memberships')
  getOfficerClubs(
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubSummary[]> {
    return this.appService.getOfficerClubs(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Get('clubs/:clubId/members/profile-validations')
  getClubMembersForProfileValidation(
    @Param('clubId') clubId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubMemberProfileValidation[]> {
    return this.appService.getClubMembersForProfileValidation(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
    );
  }

  @Post('clubs/:clubId/members/:memberId/profile-validations')
  validateClubMemberProfile(
    @Param('clubId') clubId: string,
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<PlayerProfileValidation> {
    return this.appService.validateClubMemberProfile(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
      memberId,
    );
  }

  @Get('admin/club-members')
  getClubAssignments(
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubMemberAssignment[]> {
    return this.appService.getClubAssignments(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Post('admin/clubs')
  createClub(
    @Body('name') name = '',
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubCreateResult> {
    return this.appService.createClub(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      name,
    );
  }

  @Post('admin/club-members')
  assignMemberToClub(
    @Body('clubId') clubId = '',
    @Body('memberId') memberId = '',
    @Body('role') role = 'Member',
    @Headers('cookie') cookieHeader = '',
  ): Promise<ClubMemberAssignment> {
    return this.appService.assignMemberToClub(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
      memberId,
      role,
    );
  }

  @Delete('admin/club-members/:clubId/:memberId')
  removeMemberFromClub(
    @Param('clubId') clubId: string,
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.removeMemberFromClub(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      clubId,
      memberId,
    );
  }

  @Get('members/me')
  async getMyMemberAccount(
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberAccountDetails> {
    const session = await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );

    return this.appService.getMemberAccount(session.member.memberId);
  }

  @Get('admin/gold-membership/email-templates')
  @Header('Cache-Control', 'private, no-store')
  getGoldMembershipEmailTemplates(@Headers('cookie') cookieHeader = '') {
    return this.appService.getGoldMembershipEmailTemplates(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Patch('members/:memberId/gold-membership')
  @Header('Cache-Control', 'private, no-store')
  updateMemberGoldMembership(
    @Param('memberId') memberId: string,
    @Body() input: unknown,
    @Headers('cookie') cookieHeader = '',
  ) {
    return this.appService.updateMemberGoldMembership(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      input,
    );
  }

  @Patch('members/:memberId/role')
  updateMemberRole(
    @Param('memberId') memberId: string,
    @Body('role') role = '',
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberRoleUpdateResult> {
    return this.appService.updateMemberRole(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      role,
    );
  }

  @Patch('members/:memberId/profile')
  @Header('Cache-Control', 'private, no-store')
  updateMemberIdentifiers(
    @Param('memberId') memberId: string,
    @Body() input: unknown,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberIdentifiersUpdateResult> {
    return this.appService.updateMemberIdentifiersByAdmin(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      input,
    );
  }

  @Get('admin/member-registrations/pending')
  getPendingMemberRegistrations(
    @Headers('cookie') cookieHeader = '',
  ): Promise<PendingMemberRegistration[]> {
    return this.appService.getPendingMemberRegistrations(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Patch('admin/member-registrations/:memberId/approve')
  approveMemberRegistration(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberRegistrationApprovalResult> {
    return this.appService.approveMemberRegistration(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
    );
  }

  @Get('balance-types')
  getBalanceTypes(@Headers('cookie') cookieHeader = ''): Promise<string[]> {
    return this.appService.getBalanceTypes(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Get('members/me/balances')
  getMyMemberBalances(
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberBalance[]> {
    return this.appService.getMyMemberBalances(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
  }

  @Get('members/:memberId/balances')
  getMemberBalances(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberBalance[]> {
    return this.appService.getMemberBalances(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
    );
  }

  @Post('members/:memberId/balances')
  createMemberBalance(
    @Param('memberId') memberId: string,
    @Body() body: Partial<MemberBalanceInput>,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberBalance> {
    return this.appService.createMemberBalance(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      {
        balanceType: String(body.balanceType ?? ''),
        balanceDate: String(body.balanceDate ?? ''),
        amount: Number(body.amount),
      },
    );
  }

  @Get('members/:memberId/balance-reminder')
  @Header('Cache-Control', 'private, no-store')
  getMemberBalanceReminderStatus(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ nextAllowedAt: string | null }> {
    return this.appService.getMemberBalanceReminderStatus(
      this.readCookie(cookieHeader, this.memberSessionCookieName), memberId,
    );
  }

  @Post('members/:memberId/balance-reminder')
  @Header('Cache-Control', 'private, no-store')
  remindMemberBalances(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ sent: true; nextAllowedAt: string }> {
    return this.appService.remindMemberBalances(
      this.readCookie(cookieHeader, this.memberSessionCookieName), memberId,
    );
  }

  @Patch('members/:memberId/balances/:balanceId')
  updateMemberBalance(
    @Param('memberId') memberId: string,
    @Param('balanceId') balanceId: string,
    @Body() body: Partial<MemberBalanceInput>,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberBalance> {
    return this.appService.updateMemberBalance(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      balanceId,
      {
        balanceType: String(body.balanceType ?? ''),
        balanceDate: String(body.balanceDate ?? ''),
        amount: Number(body.amount),
      },
    );
  }

  @Delete('members/:memberId/balances/:balanceId')
  deleteMemberBalance(
    @Param('memberId') memberId: string,
    @Param('balanceId') balanceId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<{ deleted: true }> {
    return this.appService.deleteMemberBalance(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
      balanceId,
    );
  }

  @Patch('members/me')
  @UseInterceptors(
    FileInterceptor('profileImage', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  async updateMyMemberAccount(
    @Body() body: Record<string, unknown>,
    @UploadedFile() profileImage: MemberProfileImageUploadInput | undefined,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberAccountDetails> {
    const session = await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
    const member: MemberProfileUpdateInput = {
      name: String(body.name ?? ''),
      contactNo: String(body.contactNo ?? ''),
      emergencyContact: String(body.emergencyContact ?? ''),
      birthday: String(body.birthday ?? ''),
      age: body.age === undefined ? undefined : Number(body.age),
      showAge: String(body.showAge).toLowerCase() === 'true',
      locationType: String(
        body.locationType ?? '',
      ) as MemberProfileUpdateInput['locationType'],
      location: String(body.location ?? ''),
      gender: String(body.gender ?? ''),
      duprId: String(body.duprId ?? ''),
      reClubId: String(body.reClubId ?? ''),
      skills: this.parseMemberSkills(body.skills),
    };

    return this.appService.updateMemberAccount(
      session.member.memberId,
      member,
      profileImage,
    );
  }

  @Post('members/password-reset/request')
  requestPasswordReset(@Body('email') email = ''): Promise<{ sent: true }> {
    return this.appService.requestPasswordReset(email);
  }

  @Post('members/password-reset/confirm')
  confirmPasswordReset(
    @Body('token') token = '',
    @Body('password') password = '',
  ): Promise<{ reset: true }> {
    return this.appService.confirmPasswordReset(token, password);
  }

  @Post('members/email-verification/request')
  async requestEmailVerification(
    @Headers('cookie') cookieHeader = '',
  ): Promise<EmailVerificationRequestResult> {
    const session = await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );

    return this.appService.requestEmailVerification(session.member.memberId);
  }

  @Post('members/email-verification/resend')
  resendEmailVerification(
    @Body('email') email = '',
  ): Promise<EmailVerificationRequestResult> {
    return this.appService.resendEmailVerification(email);
  }

  @Post('members/email-verification/confirm')
  confirmEmailVerification(
    @Body('token') token = '',
  ): Promise<EmailVerificationResult> {
    return this.appService.confirmEmailVerification(token);
  }

  @Get('members/:memberId/profile-validations')
  getMemberProfileValidations(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<PlayerProfileValidation[]> {
    return this.appService.getMemberProfileValidations(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
      memberId,
    );
  }

  @Get('members/:memberId')
  async getMemberProfile(
    @Param('memberId') memberId: string,
    @Headers('cookie') cookieHeader = '',
  ): Promise<MemberSessionResult['member']> {
    await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );

    return this.appService.getMemberProfile(memberId);
  }

  @Post('members/logout')
  async logoutMember(
    @Headers('cookie') cookieHeader = '',
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ authenticated: false }> {
    await this.appService.logoutMember(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
    response.clearCookie(this.memberSessionCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });

    return { authenticated: false };
  }

  private readCookie(cookieHeader: string, name: string): string {
    const cookie = cookieHeader
      .split(';')
      .map((entry) => entry.trim())
      .find((entry) => entry.startsWith(`${name}=`));

    if (!cookie) {
      return '';
    }

    try {
      return decodeURIComponent(cookie.slice(name.length + 1));
    } catch {
      return '';
    }
  }

  private parseMemberSkills(value?: unknown): Record<string, number | null> {
    if (!value) {
      return {};
    }

    if (typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, number | null>;
    }

    try {
      const skills: unknown = JSON.parse(String(value));

      if (
        typeof skills !== 'object' ||
        skills === null ||
        Array.isArray(skills)
      ) {
        throw new Error('Invalid skills payload.');
      }

      return skills as Record<string, number | null>;
    } catch {
      throw new BadRequestException('Skill ratings must be valid JSON.');
    }
  }

  @Get('participation/monthly')
  async getMonthlyParticipationSummary(): Promise<MonthlyParticipationSummaryResponse> {
    return this.appService.getMonthlyParticipationSummary();
  }

  @Get('participation/monthly/upload-config')
  async getMonthlyParticipationUploadConfig(
    @Headers('cookie') cookieHeader = '',
  ): Promise<MonthlyParticipationUploadConfig> {
    await this.requireAdminMember(cookieHeader);
    return this.appService.getMonthlyParticipationUploadConfig();
  }

  @Post('participation/monthly/uploads')
  @UseInterceptors(
    FilesInterceptor('files', 25, {
      limits: {
        fileSize: 1024 * 1024,
      },
    }),
  )
  async uploadMonthlyParticipationFiles(
    @Body('month') month: string,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      buffer: Buffer;
      mimetype?: string;
      size: number;
    }> = [],
    @Headers('cookie') cookieHeader = '',
  ): Promise<MonthlyParticipationUploadResult> {
    await this.requireAdminMember(cookieHeader);

    return this.appService.uploadMonthlyParticipationFiles(month ?? '', files);
  }

  private async requireAdminMember(cookieHeader: string): Promise<void> {
    const session = await this.appService.getMemberSession(
      this.readCookie(cookieHeader, this.memberSessionCookieName),
    );
    if (session.member.role !== 'admin') {
      throw new ForbiddenException('Administrator access is required.');
    }
  }

  @Get('queue')
  getQueueSnapshot(
    @Query('courtCount', new DefaultValuePipe(1), ParseIntPipe)
    courtCount: number,
    @Query('selectionMode', new DefaultValuePipe('queue-line'))
    selectionMode: QueueSelectionMode,
    @Query('matchingMode', new DefaultValuePipe('dupr-balance'))
    matchingMode: TeamMatchingMode,
    @Headers('x-dashboard-password') dashboardPassword = '',
  ) {
    this.appService.validateDashboardPassword(dashboardPassword);

    return this.appService.getQueueSnapshot(
      courtCount,
      selectionMode,
      matchingMode,
    );
  }

  @Patch('players/:id/ready')
  updatePlayerReadyState(
    @Param('id', ParseIntPipe) id: number,
    @Body('isReady', ParseBoolPipe) isReady: boolean,
    @Headers('x-dashboard-password') dashboardPassword = '',
  ) {
    this.appService.validateDashboardPassword(dashboardPassword);

    return this.appService.updatePlayerReadyState(id, isReady);
  }

  @Post('games')
  createGame(
    @Body('playerIds') playerIds: number[],
    @Headers('x-dashboard-password') dashboardPassword = '',
  ) {
    this.appService.validateDashboardPassword(dashboardPassword);

    return this.appService.createGame(playerIds ?? []);
  }

  @Post('games/batch')
  createGames(
    @Body('gameAssignments')
    gameAssignments?: Array<{ courtNumber: number; playerIds: number[] }>,
    @Body('playerGroups') playerGroups?: number[][],
    @Headers('x-dashboard-password') dashboardPassword = '',
  ) {
    this.appService.validateDashboardPassword(dashboardPassword);

    const normalizedAssignments =
      gameAssignments ??
      (playerGroups ?? []).map((group, index) => ({
        courtNumber: index + 1,
        playerIds: group,
      }));

    return this.appService.createGames(normalizedAssignments);
  }

  @Post('queue/import-participants')
  async importParticipantsFromText(
    @Body('sourceText') sourceText?: string,
    @Headers('x-dashboard-password') dashboardPassword = '',
  ): Promise<ImportParticipantsResult> {
    this.appService.validateDashboardPassword(dashboardPassword);

    return this.appService.importParticipantsFromText(sourceText ?? '');
  }

  @Patch('games/:id/complete')
  completeGame(
    @Param('id', ParseIntPipe) id: number,
    @Body() score: Partial<GameScore>,
    @Headers('x-dashboard-password') dashboardPassword = '',
  ) {
    this.appService.validateDashboardPassword(dashboardPassword);

    return this.appService.completeGame(id, score);
  }
}
