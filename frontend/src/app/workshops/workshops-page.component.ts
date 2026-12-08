import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { getApiBaseUrl } from '../api-base-url';
import { ratedSkills, type Workshop, type WorkshopAssessment, type WorkshopEnrollmentStatus } from './workshop-options';

interface ActiveWorkshop extends Workshop {
  enrollmentStatus: WorkshopEnrollmentStatus | null;
}
interface MyWorkshop extends WorkshopAssessment {
  workshop: Workshop;
}
interface Overview {
  activeWorkshops: ActiveWorkshop[];
  myWorkshops: MyWorkshop[];
}

@Component({
  selector: 'app-workshops-page',
  templateUrl: './workshops-page.component.html',
  styleUrl: './workshops.scss',
})
export class WorkshopsPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = `${getApiBaseUrl()}/workshops`;

  protected readonly ratedSkills = ratedSkills;
  protected readonly activeWorkshops = signal<ActiveWorkshop[]>([]);
  protected readonly myWorkshops = signal<MyWorkshop[]>([]);
  protected readonly loading = signal(true);
  protected readonly enrollingId = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly message = signal('');

  ngOnInit() {
    this.load();
  }

  private load() {
    this.http.get<Overview>(this.api, { withCredentials: true }).subscribe({
      next: (overview) => {
        this.activeWorkshops.set(overview.activeWorkshops);
        this.myWorkshops.set(overview.myWorkshops);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(error.error?.message ?? 'Unable to load workshops.');
        this.loading.set(false);
      },
    });
  }

  protected enroll(workshop: ActiveWorkshop) {
    if (this.enrollingId()) return;
    this.enrollingId.set(workshop.workshopId);
    this.error.set('');
    this.message.set('');
    this.http.post<{ workshopId: string; enrollmentStatus: WorkshopEnrollmentStatus }>(
      `${this.api}/${workshop.workshopId}/enrollments`, {}, { withCredentials: true },
    ).subscribe({
      next: (result) => {
        this.activeWorkshops.update((items) => items.map((item) =>
          item.workshopId === result.workshopId ? { ...item, enrollmentStatus: result.enrollmentStatus } : item));
        this.message.set(result.enrollmentStatus === 'Approved'
          ? `You are already enrolled in ${workshop.name}.`
          : `Enrollment requested for ${workshop.name}. An admin will review it.`);
        this.enrollingId.set(null);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(error.error?.message ?? 'Unable to enroll in the workshop.');
        this.enrollingId.set(null);
      },
    });
  }
}
