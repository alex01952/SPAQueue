import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { getApiBaseUrl } from '../api-base-url';
import { AuthenticatedMember, MemberAuthService } from '../member-auth.service';
import { calculatePlayerRpgStats } from './player-rpg-stats';
import { isGoldMembershipActive } from '../gold-membership';

type RatingSource = 'self' | 'workshops';

interface WorkshopRatingSummary {
  skills: Record<string, number>;
  assessedWorkshopCount: number;
}

interface MemberSkill {
  name: string;
  rating: number;
}

interface PlayerProfileValidation {
  officerName: string;
  clubName: string;
  validatedAt: string;
}

@Component({
  selector: 'app-member-profile-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './member-profile-page.component.html',
  styleUrl: './member-profile-page.component.scss',
})
export class MemberProfilePageComponent implements OnInit {
  private readonly auth = inject(MemberAuthService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly member = signal<AuthenticatedMember | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly isAdmin = computed(() => this.auth.member()?.role === 'admin');
  protected readonly adminToolsEnabled = signal(true);
  protected readonly showAdminTools = computed(() => this.isAdmin() && this.adminToolsEnabled());
  protected readonly isGoldMembershipActive = isGoldMembershipActive;
  protected readonly membershipTerm = signal('year');
  protected readonly customExpiry = signal('');
  protected readonly isSavingMembership = signal(false);
  protected readonly membershipError = signal('');
  protected readonly membershipMessage = signal('');
  protected readonly emailTemplates = signal<{ name: string; displayName: string }[]>([]);
  protected readonly selectedEmailTemplate = signal('');
  protected readonly isLoadingEmailTemplates = signal(false);
  protected readonly emailTemplatesError = signal('');
  protected readonly identifiersReclub = signal('');
  protected readonly identifiersDupr = signal('');
  protected readonly isSavingIdentifiers = signal(false);
  protected readonly identifiersError = signal('');
  protected readonly identifiersMessage = signal('');
  protected get today() { return new Date().toISOString().slice(0, 10); }
  protected readonly profileValidations = signal<PlayerProfileValidation[]>([]);
  protected readonly profileValidationsError = signal('');
  private readonly selectedMemberId = signal<string | null>(null);
  protected readonly isOwnProfile = computed(() => !this.selectedMemberId());
  protected readonly ratingSource = signal<RatingSource>('self');
  protected readonly workshopRatings = signal<WorkshopRatingSummary | null>(null);
  protected readonly isLoadingWorkshopRatings = signal(false);
  protected readonly workshopRatingsError = signal('');
  private workshopRatingsRequest?: Subscription;
  private readonly activeSkillRatings = computed<Record<string, number | null>>(() =>
    this.ratingSource() === 'workshops'
      ? this.workshopRatings()?.skills ?? {}
      : this.member()?.skills ?? {},
  );
  protected readonly skills = computed<MemberSkill[]>(() =>
    Object.entries(this.activeSkillRatings())
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
      .map(([name, rating]) => ({
        name: name
          .replace(/([a-z])([A-Z])/g, '$1 $2')
          .replace(/^./, (letter) => letter.toUpperCase()),
        rating,
      })),
  );
  protected readonly memberSince = computed(() => {
    const createdAt = this.member()?.createdAt;
    const date = createdAt ? new Date(createdAt) : null;

    return date && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat(undefined, { year: 'numeric' }).format(date)
      : 'Not available';
  });
  protected readonly initials = computed(() =>
    (this.member()?.name ?? 'Member')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(''),
  );

  protected readonly averageSkill = computed(() => {
    const skills = this.skills();
    const rawAverage = skills.length
      ? skills.reduce((sum, skill) => sum + skill.rating, 0) / skills.length
      : 0;
    const normalizedAverage = Math.min(Math.max(rawAverage, 0), 10);

    return (2 + normalizedAverage * 0.3).toFixed(1);
  });
  protected readonly rpgStats = computed(() =>
    calculatePlayerRpgStats(this.activeSkillRatings()),
  );
  protected readonly skillCategory = computed(() => {
    if (!this.skills().length) return null;
    if (this.ratingSource() === 'workshops' && !this.workshopRatings()?.assessedWorkshopCount) return null;

    const total = this.skills().reduce(
      (sum, skill) => sum + Math.min(Math.max(skill.rating, 0), 10),
      0,
    );
    const categories = ['Beginner', 'Novice', 'Low Intermediate', 'High Intermediate', 'Advanced'];
    return categories[Math.min(Math.max(Math.ceil(total / 50) - 1, 0), categories.length - 1)];
  });

  ngOnInit() {
    if (this.isAdmin()) this.loadEmailTemplates();
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const memberId = params.get('memberId');
        this.selectedMemberId.set(memberId);
        this.membershipTerm.set('year');
        this.customExpiry.set('');
        this.membershipError.set('');
        this.membershipMessage.set('');
        this.selectedEmailTemplate.set('');
        this.identifiersError.set('');
        this.identifiersMessage.set('');

        if (memberId) {
          this.loadMemberProfile(memberId);
          return;
        }

        this.setMember(this.auth.member());
        this.loadProfileValidations(this.auth.member()?.memberId ?? '');
        this.errorMessage.set('');
        this.isLoading.set(false);
      });
  }

  protected retryLoadingProfile() {
    const memberId = this.selectedMemberId();
    if (memberId) {
      this.loadMemberProfile(memberId);
    }
  }

  protected loadEmailTemplates() {
    if (!this.isAdmin() || this.isLoadingEmailTemplates()) return;
    this.isLoadingEmailTemplates.set(true);
    this.emailTemplatesError.set('');
    this.http.get<{ name: string; displayName: string }[]>(
      `${getApiBaseUrl()}/admin/gold-membership/email-templates`,
      { withCredentials: true },
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (templates) => {
        this.emailTemplates.set(templates);
        if (!templates.some((template) => template.name === this.selectedEmailTemplate())) {
          this.selectedEmailTemplate.set('');
        }
        this.isLoadingEmailTemplates.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.emailTemplatesError.set(typeof error.error?.message === 'string'
          ? error.error.message : 'Unable to load email templates. Please try again.');
        this.isLoadingEmailTemplates.set(false);
      },
    });
  }

  protected saveGoldMembership(remove = false) {
    const member = this.member();
    if (!member || !this.isAdmin() || this.isSavingMembership()) return;
    this.membershipError.set('');
    this.membershipMessage.set('');
    if (!remove && this.membershipTerm() === 'custom' && !this.customExpiry()) {
      this.membershipError.set('Choose an expiry date.');
      return;
    }
    const input = remove ? { expiresOn: null } : {
      ...(this.membershipTerm() === 'custom' ? { expiresOn: this.customExpiry() } : {}),
      ...(this.selectedEmailTemplate() ? { emailTemplate: this.selectedEmailTemplate() } : {}),
    };
    this.isSavingMembership.set(true);
    this.http.patch<{ memberId: string; goldMembershipExpiresOn: string | null; emailStatus?: 'accepted' | 'unconfirmed' }>(
      `${getApiBaseUrl()}/members/${encodeURIComponent(member.memberId)}/gold-membership`,
      input,
      { withCredentials: true },
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        const updatedMember = { ...member, goldMembershipExpiresOn: result.goldMembershipExpiresOn };
        if (this.member()?.memberId === member.memberId) {
          this.member.set(updatedMember);
          this.membershipMessage.set(remove ? 'Gold membership removed.' : 'Gold membership saved.');
          if (result.emailStatus === 'accepted') {
            this.membershipMessage.set('Gold membership saved. Email accepted by the email provider.');
          } else if (result.emailStatus === 'unconfirmed') {
            this.membershipError.set('Gold membership was saved, but the email failed or could not be confirmed. Check Mailgun logs before sending again to avoid duplicate emails.');
          }
        }
        const authenticatedMember = this.auth.member();
        if (authenticatedMember?.memberId === member.memberId) {
          this.auth.updateAuthenticatedMember({ ...authenticatedMember, goldMembershipExpiresOn: result.goldMembershipExpiresOn });
        }
        this.isSavingMembership.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.member()?.memberId === member.memberId) {
          this.membershipError.set(
            typeof error.error?.message === 'string' ? error.error.message
              : 'Unable to save Gold membership. Please try again.',
          );
        }
        this.isSavingMembership.set(false);
      },
    });
  }

  protected saveIdentifiers() {
    const member = this.member();
    if (!member || !this.isAdmin() || this.isSavingIdentifiers()) return;
    const reClubId = this.identifiersReclub().trim();
    const duprId = this.identifiersDupr().trim();
    this.identifiersError.set('');
    this.identifiersMessage.set('');
    this.isSavingIdentifiers.set(true);
    this.http.patch<{ memberId: string; reClubId: string; duprId: string }>(
      `${getApiBaseUrl()}/members/${encodeURIComponent(member.memberId)}/profile`,
      { reClubId, duprId },
      { withCredentials: true },
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (this.member()?.memberId === member.memberId) {
          this.setMember({ ...member, reClubId: result.reClubId, duprId: result.duprId });
          this.identifiersMessage.set('Reclub Name and DUPR ID saved.');
        }
        const authenticatedMember = this.auth.member();
        if (authenticatedMember?.memberId === member.memberId) {
          this.auth.updateAuthenticatedMember({ ...authenticatedMember, reClubId: result.reClubId, duprId: result.duprId });
        }
        this.isSavingIdentifiers.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.member()?.memberId === member.memberId) {
          this.identifiersError.set(
            typeof error.error?.message === 'string' ? error.error.message
              : 'Unable to save Reclub Name and DUPR ID. Please try again.',
          );
        }
        this.isSavingIdentifiers.set(false);
      },
    });
  }

  private setMember(member: AuthenticatedMember | null) {
    if (member?.memberId !== this.member()?.memberId) this.resetWorkshopRatings();
    this.member.set(member);
    this.identifiersReclub.set(member?.reClubId ?? '');
    this.identifiersDupr.set(member?.duprId ?? '');
  }

  private resetWorkshopRatings() {
    this.workshopRatingsRequest?.unsubscribe();
    this.ratingSource.set('self');
    this.workshopRatings.set(null);
    this.workshopRatingsError.set('');
    this.isLoadingWorkshopRatings.set(false);
  }

  protected selectRatingSource(source: RatingSource) {
    this.ratingSource.set(source);
    if (source === 'workshops' && !this.workshopRatings() && !this.isLoadingWorkshopRatings()) {
      this.loadWorkshopRatings();
    }
  }

  protected loadWorkshopRatings() {
    const memberId = this.member()?.memberId;
    if (!memberId) return;
    this.workshopRatingsRequest?.unsubscribe();
    this.isLoadingWorkshopRatings.set(true);
    this.workshopRatingsError.set('');
    this.workshopRatingsRequest = this.http
      .get<WorkshopRatingSummary>(
        `${getApiBaseUrl()}/workshops/members/${encodeURIComponent(memberId)}/ratings`,
        { withCredentials: true },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.workshopRatings.set(summary);
          this.isLoadingWorkshopRatings.set(false);
        },
        error: () => {
          this.workshopRatingsError.set('Unable to load workshop ratings. Please try again.');
          this.isLoadingWorkshopRatings.set(false);
        },
      });
  }

  private loadMemberProfile(memberId: string) {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.member.set(null);

    this.http
      .get<AuthenticatedMember>(
        `${getApiBaseUrl()}/members/${encodeURIComponent(memberId)}`,
        { withCredentials: true },
      )
      .subscribe({
        next: (member) => {
          this.setMember(member);
          this.loadProfileValidations(member.memberId);
          this.isLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            error.status === 404
              ? 'This member profile could not be found.'
              : 'Unable to load this member profile. Please try again.',
          );
        },
      });
  }

  private loadProfileValidations(memberId: string) {
    this.profileValidations.set([]);
    this.profileValidationsError.set('');
    if (!memberId) return;

    this.http
      .get<PlayerProfileValidation[]>(
        `${getApiBaseUrl()}/members/${encodeURIComponent(memberId)}/profile-validations`,
        { withCredentials: true },
      )
      .subscribe({
        next: (validations) => this.profileValidations.set(validations),
        error: () => {
          this.profileValidations.set([]);
          this.profileValidationsError.set(
            'Club validations are temporarily unavailable. Please try again.',
          );
        },
      });
  }

  protected publicDetail(value: string | number | null) {
    return value === null || value === '' ? 'Not provided' : String(value);
  }

  protected skillProgress(rating: number) {
    return Math.min(Math.max(rating, 0), 10) * 10;
  }
}