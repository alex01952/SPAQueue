import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MemberBirthdaysPageComponent } from './member-birthdays-page.component';

describe('MemberBirthdaysPageComponent', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
    await TestBed.configureTestingModule({
      imports: [MemberBirthdaysPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.useRealTimers();
  });

  it('defaults to the current month, displays birthdays with profile links, and loads another month', () => {
    const fixture = TestBed.createComponent(MemberBirthdaysPageComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Loading birthdays');
    const request = http.expectOne((req) => req.url.endsWith('/admin/member-birthdays'));
    expect(request.request.params.get('month')).toBe('12');
    expect(request.request.withCredentials).toBe(true);
    request.flush([
      { memberId: 'amy', name: 'Amy', profileImageUrl: 'https://images.example/amy.png', birthDay: 3 },
      { memberId: 'zoe', name: 'Zoe', profileImageUrl: '', birthDay: 28 },
    ]);
    fixture.detectChanges();
    const select = root.querySelector<HTMLSelectElement>('#birthday-month')!;
    expect(select.value).toBe('12');
    expect(select.options.length).toBe(12);
    expect(root.querySelector('.birthday-list a')).toBeNull();
    const profiles = root.querySelectorAll<HTMLButtonElement>('.birthday-list button.profile');
    expect(profiles[0].querySelector('img')?.getAttribute('src')).toBe('https://images.example/amy.png');
    expect(profiles[1].querySelector('img')).toBeNull();
    expect(profiles[1].querySelector('.avatar')?.textContent).toBe('Z');
    expect(root.textContent).toContain('December 3');
    expect(root.textContent).toContain('December 28');

    profiles[1].click();
    fixture.detectChanges();
    expect(root.querySelector('app-member-profile-frame iframe')?.getAttribute('src')).toBe('/member-profile/zoe?embedded=true');
    root.querySelector<HTMLButtonElement>('app-member-profile-frame button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-member-profile-frame')).toBeNull();

    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.birthday-list li').length).toBe(0);
    http.expectOne((req) => req.params.get('month') === '2').flush([
      { memberId: 'leap', name: 'Leap member', profileImageUrl: '', birthDay: 29 },
    ]);
    fixture.detectChanges();
    expect(root.textContent).toContain('February 29');
    expect(root.textContent).not.toContain('December 28');

    select.value = '1';
    select.dispatchEvent(new Event('change'));
    http.expectOne((req) => req.params.get('month') === '1').flush([]);
    fixture.detectChanges();
    expect(root.textContent).toContain('No members have a birthday in January.');
  });

  it('cancels the previous request when the month changes', () => {
    const fixture = TestBed.createComponent(MemberBirthdaysPageComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const previous = http.expectOne((req) => req.params.get('month') === '12');
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select')!;
    select.value = '3';
    select.dispatchEvent(new Event('change'));
    expect(previous.cancelled).toBe(true);
    http.expectOne((req) => req.params.get('month') === '3').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No members have a birthday in March.');
  });

  it.each([
    [401, 'Your session has expired. Sign in again.'],
    [403, 'Only admins can view member birthdays.'],
    [500, 'Unable to load member birthdays. Please try again.'],
  ])('shows an explicit error for HTTP %s and allows retrying', (status, message) => {
    const fixture = TestBed.createComponent(MemberBirthdaysPageComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((req) => req.params.get('month') === '12')
      .flush({}, { status: Number(status), statusText: 'Error' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(String(message));
    expect(root.textContent).not.toContain('No members have a birthday');
    root.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne((req) => req.params.get('month') === '12').flush([]);
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain('No members have a birthday in December.');
  });
});
