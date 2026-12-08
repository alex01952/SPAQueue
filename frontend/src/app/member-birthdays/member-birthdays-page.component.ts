import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { getApiBaseUrl } from '../api-base-url';
import { MemberProfileFrameComponent } from '../member-profile/member-profile-frame.component';

interface MemberBirthday {
  memberId: string;
  name: string;
  profileImageUrl: string;
  birthDay: number;
}

@Component({
  selector: 'app-member-birthdays-page',
  imports: [RouterLink, MemberProfileFrameComponent],
  templateUrl: './member-birthdays-page.component.html',
  styleUrl: './member-birthdays-page.component.scss',
})
export class MemberBirthdaysPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  protected readonly months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  protected readonly selectedMonth = signal(new Date().getMonth() + 1);
  protected readonly members = signal<MemberBirthday[]>([]);
  protected readonly profileMember = signal<MemberBirthday | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  ngOnInit() {
    this.loadBirthdays(this.selectedMonth());
  }

  protected loadBirthdays(month: number) {
    this.request?.unsubscribe();
    this.selectedMonth.set(month);
    this.members.set([]);
    this.profileMember.set(null);
    this.error.set('');
    this.loading.set(true);
    this.request = this.http.get<MemberBirthday[]>(`${getApiBaseUrl()}/admin/member-birthdays`, {
      params: { month },
      withCredentials: true,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (members) => {
        this.members.set(members);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(error.status === 401
          ? 'Your session has expired. Sign in again.'
          : error.status === 403
            ? 'Only admins can view member birthdays.'
            : 'Unable to load member birthdays. Please try again.');
      },
    });
  }
}
