import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { getApiBaseUrl } from '../api-base-url';
import {
  type Workshop, type WorkshopAssessment, type WorkshopEnrollmentStatus, type WorkshopStatus,
  workshopLevels, workshopSkillFields,
} from './workshop-options';

interface AdminWorkshop extends Workshop {
  participantCount: number;
  pendingCount: number;
}
interface Participant extends WorkshopAssessment {
  workshopId: string;
  memberId: string;
  name: string;
  reClubId: string;
  status: WorkshopEnrollmentStatus;
  requestedAt: string;
}
interface DirectoryMember {
  memberId: string;
  name: string;
  clubName?: string;
}
type WorkshopDetails = Pick<Workshop, 'name' | 'description' | 'startDate' | 'endDate'>;

interface AssessmentDraft {
  skills: Record<string, number | null>;
  level: string;
  generalFeedback: string;
  areasOfImprovement: string;
}

@Component({
  selector: 'app-workshops-admin-page',
  imports: [FormsModule],
  templateUrl: './workshops-admin-page.component.html',
  styleUrl: './workshops.scss',
})
export class WorkshopsAdminPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = `${getApiBaseUrl()}/workshops/admin`;

  protected readonly skillFields = workshopSkillFields;
  protected readonly levels = workshopLevels;
  protected readonly workshops = signal<AdminWorkshop[]>([]);
  protected readonly activeWorkshops = computed(() => this.workshops().filter((item) => item.status === 'Active'));
  protected readonly completedWorkshops = computed(() => this.workshops().filter((item) => item.status === 'Completed'));
  protected readonly members = signal<DirectoryMember[]>([]);
  protected readonly selected = signal<AdminWorkshop | null>(null);
  protected readonly participants = signal<Participant[]>([]);
  protected readonly pending = computed(() => this.participants().filter((item) => item.status === 'Pending'));
  protected readonly approved = computed(() => this.participants().filter((item) => item.status === 'Approved'));
  protected readonly addableMembers = computed(() => {
    const enrolled = new Set(this.participants().filter((item) => item.status !== 'Declined').map((item) => item.memberId));
    return this.members().filter((member) => !enrolled.has(member.memberId));
  });
  protected readonly memberSearch = signal('');
  protected readonly selectedMember = signal<DirectoryMember | null>(null);
  protected readonly memberResults = computed(() => {
    const query = this.memberSearch().trim().toLowerCase();
    if (!query) return [];
    return this.addableMembers()
      .filter((member) => member.name.toLowerCase().includes(query) || (member.clubName ?? '').toLowerCase().includes(query))
      .slice(0, 8);
  });
  protected readonly ratingMemberId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly editForm = signal<WorkshopDetails | null>(null);
  protected readonly editError = signal('');

  protected form: WorkshopDetails = { name: '', description: '', startDate: '', endDate: '' };
  protected draft: AssessmentDraft = this.emptyDraft();

  ngOnInit() {
    this.loadWorkshops();
    this.http.get<DirectoryMember[]>(`${getApiBaseUrl()}/members`, { withCredentials: true }).subscribe({
      next: (members) => this.members.set([...members].sort((a, b) => a.name.localeCompare(b.name))),
      error: (error: HttpErrorResponse) => this.reportError(error, 'Unable to load members.'),
    });
  }

  private emptyDraft(): AssessmentDraft {
    return {
      skills: Object.fromEntries(workshopSkillFields.map(([key]) => [key, null])),
      level: '', generalFeedback: '', areasOfImprovement: '',
    };
  }

  private reportError(error: HttpErrorResponse, fallback: string) {
    this.error.set(error.error?.message ?? fallback);
  }

  private fail(error: HttpErrorResponse, fallback: string) {
    this.reportError(error, fallback);
    this.busy.set(false);
  }

  private start() {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
  }

  protected loadWorkshops() {
    this.http.get<AdminWorkshop[]>(this.api, { withCredentials: true }).subscribe({
      next: (workshops) => {
        this.workshops.set(workshops);
        const selected = this.selected();
        if (selected) this.selected.set(workshops.find((item) => item.workshopId === selected.workshopId) ?? null);
      },
      error: (error: HttpErrorResponse) => this.reportError(error, 'Unable to load workshops.'),
    });
  }

  protected createWorkshop() {
    if (this.busy() || !this.form.name.trim() || !this.form.startDate) return;
    this.start();
    this.http.post<AdminWorkshop>(this.api, this.form, { withCredentials: true }).subscribe({
      next: (workshop) => {
        this.workshops.update((items) => [workshop, ...items]);
        this.form = { name: '', description: '', startDate: '', endDate: '' };
        this.message.set(`Created ${workshop.name}.`);
        this.busy.set(false);
      },
      error: (error: HttpErrorResponse) => this.fail(error, 'Unable to create the workshop.'),
    });
  }

  protected select(workshop: AdminWorkshop) {
    if (this.editForm()) return;
    this.selected.set(workshop);
    this.ratingMemberId.set(null);
    this.participants.set([]);
    this.clearMemberSearch();
    this.loadParticipants();
  }

  protected editWorkshopDetails(workshop: Workshop) {
    const { name, description, startDate, endDate } = workshop;
    this.editError.set('');
    this.editForm.set({ name, description, startDate, endDate });
  }

  protected cancelWorkshopEdit() {
    if (!this.busy()) this.editForm.set(null);
  }

  protected saveWorkshopDetails() {
    const workshop = this.selected();
    const details = this.editForm();
    if (!workshop || !details || this.busy()) return;
    this.start();
    this.editError.set('');
    this.http.put<Workshop>(`${this.api}/${workshop.workshopId}`, details, { withCredentials: true }).subscribe({
      next: (updated) => {
        const workshops = this.workshops().map((item) =>
          item.workshopId === updated.workshopId ? { ...item, ...updated } : item,
        ).sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));
        this.workshops.set(workshops);
        this.selected.set(workshops.find((item) => item.workshopId === updated.workshopId) ?? null);
        this.editForm.set(null);
        this.message.set(`Saved changes to ${updated.name}.`);
        this.busy.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.editError.set(error.error?.message ?? 'Unable to save the workshop details.');
        this.busy.set(false);
      },
    });
  }

  private loadParticipants() {
    const workshop = this.selected();
    if (!workshop) return;
    this.http.get<Participant[]>(`${this.api}/${workshop.workshopId}/participants`, { withCredentials: true }).subscribe({
      next: (participants) => this.participants.set(participants),
      error: (error: HttpErrorResponse) => this.reportError(error, 'Unable to load participants.'),
    });
  }

  protected setStatus(status: WorkshopStatus) {
    const workshop = this.selected();
    if (!workshop || this.busy()) return;
    this.start();
    this.http.patch<Workshop>(`${this.api}/${workshop.workshopId}/status`, { status }, { withCredentials: true }).subscribe({
      next: () => {
        this.message.set(status === 'Completed' ? `${workshop.name} marked as completed.` : `${workshop.name} reopened.`);
        this.busy.set(false);
        this.loadWorkshops();
      },
      error: (error: HttpErrorResponse) => this.fail(error, 'Unable to update the workshop status.'),
    });
  }

  private replaceParticipant(participant: Participant) {
    this.participants.update((items) => [
      ...items.filter((item) => item.memberId !== participant.memberId), participant,
    ].sort((a, b) => a.name.localeCompare(b.name)));
  }

  protected searchMembers(value: string) {
    this.memberSearch.set(value);
    this.selectedMember.set(null);
  }

  protected chooseMember(member: DirectoryMember) {
    this.selectedMember.set(member);
    this.memberSearch.set('');
  }

  protected clearMemberSearch() {
    this.memberSearch.set('');
    this.selectedMember.set(null);
  }

  protected addMember() {
    const workshop = this.selected();
    const member = this.selectedMember();
    if (!workshop || !member || this.busy()) return;
    this.start();
    this.http.post<Participant>(`${this.api}/${workshop.workshopId}/participants`, { memberId: member.memberId }, { withCredentials: true }).subscribe({
      next: (participant) => {
        this.replaceParticipant(participant);
        this.clearMemberSearch();
        this.message.set(`${participant.name} added to ${workshop.name}.`);
        this.busy.set(false);
        this.loadWorkshops();
      },
      error: (error: HttpErrorResponse) => this.fail(error, 'Unable to add the member.'),
    });
  }

  protected review(participant: Participant, decision: 'approve' | 'decline') {
    const workshop = this.selected();
    if (!workshop || this.busy()) return;
    this.start();
    this.http.patch<Participant>(
      `${this.api}/${workshop.workshopId}/participants/${encodeURIComponent(participant.memberId)}/${decision}`, {}, { withCredentials: true },
    ).subscribe({
      next: (updated) => {
        this.replaceParticipant(updated);
        this.message.set(`${updated.name} ${decision === 'approve' ? 'approved' : 'declined'}.`);
        this.busy.set(false);
        this.loadWorkshops();
      },
      error: (error: HttpErrorResponse) => this.fail(error, 'Unable to review the enrollment.'),
    });
  }

  protected openRating(participant: Participant) {
    this.ratingMemberId.set(participant.memberId);
    this.draft = {
      skills: Object.fromEntries(workshopSkillFields.map(([key]) => [key, participant.skills[key] ?? null])),
      level: participant.level, generalFeedback: participant.generalFeedback, areasOfImprovement: participant.areasOfImprovement,
    };
  }

  protected setSkill(key: string, value: string) {
    this.draft.skills[key] = Number(value);
  }

  protected saveRating(participant: Participant) {
    const workshop = this.selected();
    if (!workshop || this.busy()) return;
    this.start();
    this.http.put<Participant>(
      `${this.api}/${workshop.workshopId}/participants/${encodeURIComponent(participant.memberId)}/assessment`,
      this.draft, { withCredentials: true },
    ).subscribe({
      next: (updated) => {
        this.replaceParticipant(updated);
        this.ratingMemberId.set(null);
        this.message.set(`Saved the assessment for ${updated.name}.`);
        this.busy.set(false);
      },
      error: (error: HttpErrorResponse) => this.fail(error, 'Unable to save the assessment.'),
    });
  }
}
