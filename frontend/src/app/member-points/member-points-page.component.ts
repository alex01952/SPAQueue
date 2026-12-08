import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, forkJoin } from 'rxjs';
import { getApiBaseUrl } from '../api-base-url';
import { isGoldMembershipActive } from '../gold-membership';
import { parseParticipants } from '../open-play/open-play-players';
import { matchParticipantsToMembers } from '../open-play/participant-import';

type PointSource = 'OpenPlayParticipation' | 'CourtRental' | 'CustomAward';
interface PointMember {
  memberId: string;
  name: string;
  goldMembershipExpiresOn?: string | null;
}
interface PointAward {
  awardId: string;
  source: PointSource;
  activityDate: string;
  points: number;
  scheduleName: string;
  startHour: number | null;
  courtNumber: number | null;
  reason: string;
  createdByName: string;
  createdAt: string;
  convertedPoints: number;
  used: boolean;
}
interface History {
  balance: number;
  tokens: number;
  awards: PointAward[];
  continuationToken: string | null;
}
interface ListMember {
  memberId: string;
  name: string;
  reClubId?: string;
  goldMembershipExpiresOn?: string | null;
}
interface ListReview {
  source: string;
  nameCount: number;
  candidates: ListMember[];
  notGold: string[];
  unmatched: string[];
}
type ListAwardStatus = 'awarded' | 'duplicate';

@Component({
  selector: 'app-member-points-page',
  imports: [FormsModule, DatePipe],
  templateUrl: './member-points-page.component.html',
  styleUrl: './member-points-page.component.scss',
})
export class MemberPointsPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly members = signal<PointMember[]>([]);
  protected readonly search = signal('');
  protected readonly selected = signal<PointMember | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadingHistory = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly historyError = signal('');
  protected readonly message = signal('');
  protected readonly history = signal<History | null>(null);
  protected readonly config = signal<{ openPlayPoints: number | null; courtRentalPoints: number | null } | null>(null);
  protected readonly isGoldMembershipActive = isGoldMembershipActive;
  protected readonly filteredMembers = computed(() => this.members().filter((member) =>
    member.name.toLowerCase().includes(this.search().trim().toLowerCase())));
  protected readonly slots = Array.from({ length: 24 }, (_, hour) => ({ hour, label: this.slotLabel(hour) }));
  protected readonly sources: Record<PointSource, string> = {
    OpenPlayParticipation: 'Open Play Participation', CourtRental: 'Court Rental', CustomAward: 'Custom Award',
  };
  protected form = this.emptyForm();
  protected readonly listReview = signal<ListReview | null>(null);
  protected readonly listSelectedIds = signal<string[]>([]);
  protected readonly listStatus = signal<Record<string, ListAwardStatus>>({});
  protected readonly listActivityDate = signal(this.today);
  protected readonly listScheduleName = signal('');
  protected readonly listBusy = signal(false);
  protected readonly listAttempted = signal(false);
  protected readonly listError = signal('');
  protected readonly listMessage = signal('');
  protected readonly listPendingIds = computed(() =>
    this.listSelectedIds().filter((memberId) => !this.listStatus()[memberId]));
  private readonly listRequestIds = new Map<string, string>();
  private listReadVersion = 0;
  private pendingRequest: { fingerprint: string; requestId: string } | null = null;
  private historyVersion = 0;

  protected get today() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  }

  ngOnInit() { this.load(); }

  private emptyForm() {
    return {
      source: 'OpenPlayParticipation' as PointSource,
      activityDate: this.today, scheduleName: '', startHour: 16,
      courtNumber: 1, points: null as number | null, reason: '',
    };
  }

  protected slotLabel(hour: number) {
    const label = (value: number) => `${value % 12 || 12}${value < 12 ? 'AM' : 'PM'}`;
    return `${label(hour)} - ${label((hour + 1) % 24)}${hour === 23 ? ' (next day)' : ''}`;
  }

  protected load() {
    if (this.loading() || this.saving()) return;
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      members: this.http.get<PointMember[]>(`${getApiBaseUrl()}/members`, { withCredentials: true }),
      config: this.http.get<{ openPlayPoints: number | null; courtRentalPoints: number | null }>(
        `${getApiBaseUrl()}/member-points/config`, { withCredentials: true }),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ members, config }) => {
        this.members.set(members);
        this.config.set(config);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.apiError(error, 'Unable to load members and point settings.'));
        this.loading.set(false);
      },
    });
  }

  protected selectMember(memberId: string) {
    if (this.saving()) return;
    if (this.pendingRequest) {
      this.error.set('Retry the unconfirmed award with its original details before changing members, or check history before reloading this page.');
      return;
    }
    this.historyVersion++;
    this.selected.set(this.members().find((member) => member.memberId === memberId) ?? null);
    this.history.set(null);
    this.loadingHistory.set(false);
    this.historyError.set('');
    this.error.set('');
    this.message.set('');
    this.form = this.emptyForm();
    this.pendingRequest = null;
    if (this.selected()) this.loadHistory();
  }

  protected loadHistory(more = false) {
    const member = this.selected();
    if (!member || this.loadingHistory()) return;
    const continuation = more ? this.history()?.continuationToken : null;
    if (more && !continuation) return;
    this.loadingHistory.set(true);
    const version = ++this.historyVersion;
    this.historyError.set('');
    this.http.get<History>(
      `${getApiBaseUrl()}/member-points/${encodeURIComponent(member.memberId)}`,
      { withCredentials: true, params: continuation ? { continuation } : {} },
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (history) => {
        if (version !== this.historyVersion) return;
        this.history.set({
          ...history,
          awards: more ? [...(this.history()?.awards ?? []), ...history.awards] : history.awards,
        });
        this.loadingHistory.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (version !== this.historyVersion) return;
        this.historyError.set(this.apiError(error, 'Unable to load points history.'));
        this.loadingHistory.set(false);
      },
    });
  }

  protected save() {
    const member = this.selected();
    if (!member || this.saving() || this.loadingHistory() || this.listBusy()) return;
    this.error.set('');
    this.message.set('');
    if (!isGoldMembershipActive(member.goldMembershipExpiresOn)) {
      this.error.set('Only members with an active Gold membership can receive points.');
      return;
    }
    const payload = {
      source: this.form.source, activityDate: this.form.activityDate,
      ...(this.form.source === 'OpenPlayParticipation' ? { scheduleName: this.form.scheduleName } : {}),
      ...(this.form.source === 'CourtRental' ? { startHour: this.form.startHour, courtNumber: this.form.courtNumber } : {}),
      ...(this.form.source === 'CustomAward' ? { points: this.form.points, reason: this.form.reason } : {}),
    };
    const fingerprint = JSON.stringify({ memberId: member.memberId, ...payload });
    if (this.pendingRequest && this.pendingRequest.fingerprint !== fingerprint) {
      this.error.set('A previous award is unconfirmed. Restore its original details and retry it, or check history before reloading this page to start another award.');
      return;
    }
    this.pendingRequest ??= { fingerprint, requestId: crypto.randomUUID() };
    this.saving.set(true);
    this.http.post<PointAward>(
      `${getApiBaseUrl()}/member-points/${encodeURIComponent(member.memberId)}`,
      { ...payload, requestId: this.pendingRequest.requestId }, { withCredentials: true },
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (award) => {
        this.saving.set(false);
        this.pendingRequest = null;
        this.message.set(`${award.points} points awarded. Activity recorded in history.`);
        this.form = this.emptyForm();
        this.loadHistory();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const uncertain = error.status === 0 || error.status >= 500;
        if (!uncertain) this.pendingRequest = null;
        this.error.set(this.apiError(error, 'Unable to award points.') +
          (uncertain ? ' The award may have been recorded. Retry with unchanged details; the same request ID prevents a duplicate. Check history before starting another award.' : ''));
      },
    });
  }

  protected async readParticipantList(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.listBusy() || this.saving()) return;
    const version = ++this.listReadVersion;
    this.clearParticipantList();
    let text: string;
    try {
      text = await file.text();
    } catch {
      if (version === this.listReadVersion) this.listError.set('Unable to read this file. Choose a text file and try again.');
      return;
    }
    if (version !== this.listReadVersion) return;
    const names = parseParticipants(text);
    if (!names.length) {
      this.listError.set('No numbered players were found under a Participants section.');
      return;
    }
    this.listBusy.set(true);
    try {
      const members = await firstValueFrom(this.http.get<ListMember[]>(
        `${getApiBaseUrl()}/open-play/members`, { withCredentials: true },
      ).pipe(takeUntilDestroyed(this.destroyRef)));
      if (version !== this.listReadVersion) return;
      if (!Array.isArray(members)) throw new Error('Invalid member directory');
      const candidates = new Map<string, ListMember>();
      const notGold: string[] = [];
      const unmatched: string[] = [];
      for (const { name, matches } of matchParticipantsToMembers(names, members)) {
        if (!matches.length) unmatched.push(name);
        for (const member of matches) {
          if (isGoldMembershipActive(member.goldMembershipExpiresOn)) candidates.set(member.memberId, member);
          else notGold.push(member.name === name ? name : `${name} (${member.name})`);
        }
      }
      const review = { source: file.name, nameCount: names.length, candidates: [...candidates.values()], notGold, unmatched };
      this.listReview.set(review);
      this.listSelectedIds.set(review.candidates.map((member) => member.memberId));
    } catch (error) {
      if (version === this.listReadVersion) {
        this.listError.set(error instanceof HttpErrorResponse
          ? this.apiError(error, 'Unable to load members to match the list. Try uploading the file again.')
          : 'Unable to load members to match the list. Try uploading the file again.');
      }
    } finally {
      if (version === this.listReadVersion) this.listBusy.set(false);
    }
  }

  protected clearParticipantList() {
    if (this.listBusy()) return;
    this.listReview.set(null);
    this.listSelectedIds.set([]);
    this.listStatus.set({});
    this.listAttempted.set(false);
    this.listError.set('');
    this.listMessage.set('');
    this.listRequestIds.clear();
  }

  protected isListMemberSelected(memberId: string) {
    return this.listSelectedIds().includes(memberId);
  }

  protected toggleListMember(memberId: string, selected: boolean) {
    if (this.listBusy() || this.listStatus()[memberId]) return;
    this.listSelectedIds.update((ids) => selected
      ? ids.includes(memberId) ? ids : [...ids, memberId]
      : ids.filter((id) => id !== memberId));
  }

  protected async awardParticipantList() {
    const review = this.listReview();
    const activityDate = this.listActivityDate();
    const scheduleName = this.listScheduleName().trim();
    const memberIds = this.listPendingIds();
    if (!review || this.listBusy() || this.saving() || !memberIds.length) return;
    this.listError.set('');
    this.listMessage.set('');
    if (!activityDate || !scheduleName) {
      this.listError.set('Enter the date earned and the Open Play schedule name.');
      return;
    }
    this.listBusy.set(true);
    this.listAttempted.set(true);
    let awarded = 0;
    let duplicates = 0;
    try {
      for (const memberId of memberIds) {
        const key = `${memberId}|${activityDate}|${scheduleName}`;
        const requestId = this.listRequestIds.get(key) ?? crypto.randomUUID();
        this.listRequestIds.set(key, requestId);
        let status: ListAwardStatus;
        try {
          await firstValueFrom(this.http.post<PointAward>(
            `${getApiBaseUrl()}/member-points/${encodeURIComponent(memberId)}`,
            {
              requestId, source: 'CustomAward', activityDate, scheduleName, points: 1,
              reason: `Open Play participation list: ${scheduleName}`,
            },
            { withCredentials: true },
          ).pipe(takeUntilDestroyed(this.destroyRef)));
          status = 'awarded';
          awarded++;
        } catch (error) {
          if (!(error instanceof HttpErrorResponse) || error.status !== 409 ||
            !this.apiError(error, '').includes('already been awarded')) throw error;
          status = 'duplicate';
          duplicates++;
        }
        this.listStatus.update((current) => ({ ...current, [memberId]: status }));
      }
      this.listMessage.set(this.listSummary(awarded, duplicates));
    } catch (error) {
      const uncertain = !(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500;
      const summary = awarded || duplicates ? `${this.listSummary(awarded, duplicates)} ` : '';
      this.listError.set(`${summary}${error instanceof HttpErrorResponse ? this.apiError(error, 'Unable to award points.') : 'Unable to award points.'}` +
        (uncertain ? ' The last award may have been recorded. Retry safely; the same request IDs prevent duplicates.' : ' Remaining selected members were not awarded.'));
    } finally {
      this.listBusy.set(false);
      const selected = this.selected();
      if (selected && memberIds.includes(selected.memberId)) this.loadHistory();
    }
  }

  private listSummary(awarded: number, duplicates: number) {
    return `Awarded 1 point to ${awarded} member${awarded === 1 ? '' : 's'}.` +
      (duplicates ? ` ${duplicates} member${duplicates === 1 ? ' was' : 's were'} already awarded for this date and schedule.` : '');
  }

  private apiError(error: HttpErrorResponse, fallback: string) {
    return typeof error.error?.message === 'string' ? error.error.message : fallback;
  }
}
