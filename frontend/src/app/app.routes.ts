import { Routes } from '@angular/router';
import { ClubsPageComponent } from './clubs/clubs-page.component';
import { ClubAdminPageComponent } from './club-admin/club-admin-page.component';
import { ClubMembershipAdminPageComponent } from './club-membership-admin-page.component';
import { ClubJoinRequestsPageComponent } from './club-join-requests-page.component';
import { ClubPlayerValidationsPageComponent } from './club-player-validations-page.component';
import { EditProfilePageComponent } from './edit-profile/edit-profile-page.component';
import { HomePageComponent } from './home/home-page.component';
import { MemberProfilePageComponent } from './member-profile/member-profile-page.component';
import { MemberBalancesPageComponent } from './member-balances/member-balances-page.component';
import { MyBalancesPageComponent } from './my-balances/my-balances-page.component';
import { memberAuthGuard } from './member-auth.guard';
import { memberRoleGuard } from './member-role.guard';
import { MemberLoginPageComponent } from './member-login/member-login-page.component';
import { LandingPageComponent } from './landing-page.component';
import { MembersPageComponent } from './members/members-page.component';
import { MonthlyParticipationPageComponent } from './monthly-participation/monthly-participation-page.component';
import { MemberRegistrationPageComponent } from './member-registration/member-registration-page.component';
import { MemberRegistrationApprovalsPageComponent } from './member-registration-approvals/member-registration-approvals-page.component';
import { ParticipationUploadPageComponent } from './participation-upload/participation-upload-page.component';
import { TeamMatchingPageComponent } from './team-matching/team-matching-page.component';
import { VerifyEmailPageComponent } from './verify-email/verify-email-page.component';
import { ResetPasswordPageComponent } from './reset-password/reset-password-page.component';
import { TournamentsPageComponent } from './tournaments/tournaments-page.component';
import { TournamentManagementPageComponent } from './tournaments/tournament-management-page.component';
import { TournamentRegistrationsPageComponent } from './tournaments/tournament-registrations-page.component';
import { TournamentRosterPageComponent } from './tournaments/tournament-roster-page.component';
import { TournamentProtestsPageComponent } from './tournaments/tournament-protests-page.component';
import { TournamentPlanningPageComponent } from './tournaments/tournament-planning-page.component';
import { TournamentArchivePageComponent } from './tournaments/tournament-archive-page.component';
import { TournamentLiveDrawPageComponent } from './tournaments/tournament-live-draw-page.component';
import type { OpenPlayPageComponent } from './open-play/open-play-page.component';

export const routes: Routes = [
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-page.component').then((module) => module.AdminPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'] },
    title: 'Admin',
  },
  {
    path: 'member-contacts',
    loadComponent: () => import('./member-contacts/member-contacts-page.component').then((module) => module.MemberContactsPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Member Contacts',
  },
  {
    path: 'member-birthdays',
    loadComponent: () => import('./member-birthdays/member-birthdays-page.component').then((module) => module.MemberBirthdaysPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Member Birthdays',
  },
  {
    path: 'member-role-management',
    loadComponent: () => import('./member-role-management/member-role-management-page.component').then((module) => module.MemberRoleManagementPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Manage Member Roles',
  },
  {
    path: 'gold-membership',
    loadComponent: () => import('./gold-membership/gold-membership-page.component').then((module) => module.GoldMembershipPageComponent),
    canActivate: [memberAuthGuard],
    title: 'Gold Membership',
  },
  {
    path: 'workshops',
    loadComponent: () => import('./workshops/workshops-page.component').then((module) => module.WorkshopsPageComponent),
    canActivate: [memberAuthGuard],
    title: 'Workshops',
  },
  {
    path: 'workshop-management',
    loadComponent: () => import('./workshops/workshops-admin-page.component').then((module) => module.WorkshopsAdminPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Manage Workshops',
  },
  {
    path: 'gold-membership-applications',
    loadComponent: () => import('./gold-membership/gold-membership-page.component').then((module) => module.GoldMembershipPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], adminApplications: true, breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Gold Membership Applications',
  },
  {
    path: 'my-rewards',
    loadComponent: () => import('./rewards/my-rewards-page.component').then((module) => module.MyRewardsPageComponent),
    canActivate: [memberAuthGuard],
    title: 'My Points & Rewards',
  },
  {
    path: 'store-admin',
    loadComponent: () => import('./rewards/store-admin-page.component').then((module) => module.StoreAdminPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Rewards Store Administration',
  },
  {
    path: 'redemptions',
    loadComponent: () => import('./rewards/redemptions-page.component').then((module) => module.RedemptionsPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin', 'balance-staff'] },
    title: 'Reward Redemptions',
  },
  {
    path: 'member-points',
    loadComponent: () => import('./member-points/member-points-page.component').then((module) => module.MemberPointsPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin', 'balance-staff'] },
    title: 'Member Points',
  },
  {
    path: '',
    pathMatch: 'full',
    component: LandingPageComponent,
    title: 'Sorsogon Pickleball Club',
  },
  {
    path: 'home',
    component: HomePageComponent,
    canActivate: [memberAuthGuard],
    title: 'Member Home',
  },
  {
    path: 'open-play-board',
    loadComponent: () => import('./open-play/open-play-board-page.component').then((module) => module.OpenPlayBoardPageComponent),
    canActivate: [memberAuthGuard],
    title: 'Open Play Board',
  },
  {
    path: 'open-play-leaderboard',
    loadComponent: () => import('./open-play/open-play-leaderboard.component').then((module) => module.OpenPlayLeaderboardPageComponent),
    title: 'Open Play Leaderboard',
  },
  {
    path: 'masters-of-the-arena',
    component: MonthlyParticipationPageComponent,
    canActivate: [memberAuthGuard],
    data: { arenaMastersOnly: true },
    title: 'Masters of the Arena',
  },
  {
    path: 'open-play-participation',
    component: MonthlyParticipationPageComponent,
    title: 'Open Play Participation',
  },
  {
    path: 'open-play-matching',
    loadComponent: () => import('./open-play/open-play-page.component').then((module) => module.OpenPlayPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    canDeactivate: [(component: OpenPlayPageComponent) => component.confirmLeave()],
    data: { allowedRoles: ['admin', 'balance-staff'], breadcrumbParent: { label: 'Member Home', route: '/home' } },
    title: 'Open Play Matching',
  },
  {
    path: 'open-play-import-presets',
    loadComponent: () => import('./open-play/open-play-import-presets-page.component').then((module) => module.OpenPlayImportPresetsPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin', 'balance-staff'], breadcrumbParent: { label: 'Member Home', route: '/home' } },
    title: 'Open Play Import Presets',
  },
  {
    path: 'open-play-participation/upload',
    component: ParticipationUploadPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Upload Participation Files',
  },
  {
    path: 'team-matching',
    component: TeamMatchingPageComponent,
    title: 'Team Matching',
  },
  {
    path: 'login',
    component: MemberLoginPageComponent,
    title: 'Member Login',
  },
  {
    path: 'register',
    component: MemberRegistrationPageComponent,
    title: 'Member Registration',
  },
  {
    path: 'verify-email',
    component: VerifyEmailPageComponent,
    title: 'Verify Email',
  },
  {
    path: 'reset-password',
    component: ResetPasswordPageComponent,
    title: 'Reset Password',
  },
  {
    path: 'member-profile',
    component: MemberProfilePageComponent,
    canActivate: [memberAuthGuard],
    title: 'Member Profile',
  },
  {
    path: 'member-profile/edit',
    component: EditProfilePageComponent,
    canActivate: [memberAuthGuard],
    data: {
      breadcrumbParent: { label: 'Member Profile', route: '/member-profile' },
    },
    title: 'Edit Profile',
  },
  {
    path: 'member-profile/:memberId',
    component: MemberProfilePageComponent,
    canActivate: [memberAuthGuard],
    data: {
      breadcrumbParent: { label: 'Members', route: '/members' },
    },
    title: 'Member Profile',
  },
  {
    path: 'members',
    component: MembersPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Members',
  },
  {
    path: 'my-balances',
    component: MyBalancesPageComponent,
    canActivate: [memberAuthGuard],
    title: 'My Balances',
  },
  {
    path: 'member-balances',
    component: MemberBalancesPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin', 'balance-staff'] },
    title: 'Member Balances',
  },
  {
    path: 'email-announcements',
    loadComponent: () => import('./email-announcements/email-announcements-page.component').then(
      (module) => module.EmailAnnouncementsPageComponent,
    ),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Email Announcements',
  },
  {
    path: 'member-registration-approvals',
    component: MemberRegistrationApprovalsPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Registration Approvals',
  },
  {
    path: 'club-memberships',
    component: ClubMembershipAdminPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Club Memberships',
  },
  {
    path: 'club-management',
    component: ClubAdminPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Manage Clubs',
  },
  {
    path: 'club-join-requests',
    component: ClubJoinRequestsPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Club Join Requests',
  },
  {
    path: 'club-player-validations',
    component: ClubPlayerValidationsPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Player Validations',
  },
  {
    path: 'club-join-requests',
    component: ClubJoinRequestsPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Club Join Requests',
  },
  {
    path: 'clubs',
    component: ClubsPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Clubs',
  },
  {
    path: 'tournaments',
    component: TournamentsPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Tournaments',
  },
  {
    path: 'tournament-management',
    component: TournamentManagementPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Admin', route: '/admin' } },
    title: 'Tournament Management',
  },
  {
    path: 'tournament-archive',
    component: TournamentArchivePageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'] },
    title: 'Archived Tournaments',
  },
  {
    path: 'tournament-registrations',
    component: TournamentRegistrationsPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'] },
    title: 'Tournament Registrations',
  },
  {
    path: 'tournaments/:tournamentId/printing',
    loadComponent: () => import('./tournaments/tournament-printing-page.component').then((module) => module.TournamentPrintingPageComponent),
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'], breadcrumbParent: { label: 'Tournament management', route: '/tournament-management' } },
    title: 'Tournament T-shirt Printing',
  },
  {
    path: 'tournaments/:tournamentId/roster',
    component: TournamentRosterPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Tournament Roster',
  },
  {
    path: 'tournaments/:tournamentId/live-draw',
    component: TournamentLiveDrawPageComponent,
    canActivate: [memberAuthGuard],
    title: 'Live Tournament Pool Draw',
  },
  {
    path: 'tournaments/:tournamentId/planning',
    component: TournamentPlanningPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'] },
    title: 'Tournament Pools and Schedule',
  },
  {
    path: 'tournament-protests',
    component: TournamentProtestsPageComponent,
    canActivate: [memberAuthGuard, memberRoleGuard],
    data: { allowedRoles: ['admin'] },
    title: 'Tournament Protests',
  },
  {
    path: '**',
    redirectTo: 'home',
  },
];
