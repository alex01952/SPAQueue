import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WorkshopsAdminPageComponent } from './workshops-admin-page.component';
import { WorkshopsPageComponent } from './workshops-page.component';

describe('Workshop pages', () => {
  const workshop = {
    workshopId: '12345678-1234-4234-8234-123456789abc', name: 'Dinking clinic', description: 'Soft game',
    startDate: '2026-12-01', endDate: '', status: 'Active', createdAt: '2026-11-25T08:00:00Z',
  };
  const participant = {
    workshopId: workshop.workshopId, memberId: 'player', name: 'Player One', reClubId: 'Ace', status: 'Pending',
    requestedAt: '2026-11-25T08:00:00Z', skills: {}, generalFeedback: '', areasOfImprovement: '', level: '', ratedAt: null,
  };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('lets a member enroll in active workshops and see workshop ratings', () => {
    const fixture = TestBed.createComponent(WorkshopsPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/workshops').flush({
      activeWorkshops: [{ ...workshop, enrollmentStatus: null }],
      myWorkshops: [{
        workshop: { ...workshop, name: 'Serve camp', status: 'Completed' },
        skills: { serve: 8, dink: null }, level: 'Intermediate', generalFeedback: 'Strong serve',
        areasOfImprovement: 'Third shot', ratedAt: '2026-11-30T08:00:00Z',
      }],
    });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Intermediate');
    expect(element.textContent).toContain('Strong serve');
    expect(element.textContent).toContain('Third shot');
    expect(Array.from(element.querySelectorAll('.skill-list li')).map((item) => item.textContent?.trim()))
      .toEqual(['Serve8/10']);

    (Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.includes('Enroll')) as HTMLButtonElement).click();
    http.expectOne({ method: 'POST', url: `/workshops/${workshop.workshopId}/enrollments` })
      .flush({ workshopId: workshop.workshopId, enrollmentStatus: 'Pending' });
    fixture.detectChanges();
    expect(element.textContent).toContain('Awaiting approval');
  });

  it('prefills workshop details and shows saved changes without dropping participants or counts', async () => {
    const fixture = TestBed.createComponent(WorkshopsAdminPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const original = { ...workshop, endDate: '2026-12-03' };
    http.expectOne('/workshops/admin').flush([{ ...original, participantCount: 1, pendingCount: 0 }]);
    http.expectOne('/members').flush([]);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('.workshop-card')!.click();
    http.expectOne(`/workshops/admin/${workshop.workshopId}/participants`).flush([{ ...participant, status: 'Approved' }]);
    fixture.detectChanges();
    const detail = element.querySelector<HTMLElement>('section[aria-labelledby="detail-title"]')!;
    Array.from(detail.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Edit details')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const editor = detail.querySelector<HTMLFormElement>('form[aria-label="Workshop details"]')!;
    const fields = {
      name: editor.querySelector<HTMLInputElement>('input[name="name"]')!,
      description: editor.querySelector<HTMLTextAreaElement>('textarea[name="description"]')!,
      startDate: editor.querySelector<HTMLInputElement>('input[name="startDate"]')!,
      endDate: editor.querySelector<HTMLInputElement>('input[name="endDate"]')!,
    };
    const updated = { name: 'Dinking and resets', description: 'Updated session plan', startDate: '2026-12-04', endDate: '' };
    for (const key of ['name', 'description', 'startDate', 'endDate'] as const) {
      expect(fields[key].value).toBe(original[key]);
      fields[key].value = updated[key];
      fields[key].dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    editor.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const save = http.expectOne({ method: 'PUT', url: `/workshops/admin/${workshop.workshopId}` });
    expect(save.request.withCredentials).toBe(true);
    expect(save.request.body).toEqual(updated);
    save.flush({ ...original, ...updated });
    fixture.detectChanges();
    const card = element.querySelector('.workshop-card')!;
    expect(card.textContent).toContain(updated.name);
    expect(card.textContent).toContain(updated.startDate);
    expect(card.textContent).not.toContain(original.endDate);
    expect(card.textContent).toContain('1 participant(s) · 0 pending');
    expect(detail.querySelector('#detail-title')?.textContent).toContain(updated.name);
    expect(detail.textContent).toContain(updated.description);
    expect(detail.textContent).toContain('Player One');
    expect(detail.querySelector('form[aria-label="Workshop details"]')).toBeNull();
  });

  it('keeps the draft after validation or save errors and can cancel an edit on a completed workshop', async () => {
    const fixture = TestBed.createComponent(WorkshopsAdminPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const completed = { ...workshop, status: 'Completed' };
    http.expectOne('/workshops/admin').flush([{ ...completed, participantCount: 0, pendingCount: 0 }]);
    http.expectOne('/members').flush([]);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('.workshop-card')!.click();
    http.expectOne(`/workshops/admin/${workshop.workshopId}/participants`).flush([]);
    fixture.detectChanges();
    const button = (label: string) =>
      Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.trim() === label)!;
    button('Edit details').click();
    fixture.detectChanges();
    await fixture.whenStable();

    const editor = element.querySelector<HTMLFormElement>('form[aria-label="Workshop details"]')!;
    const name = editor.querySelector<HTMLInputElement>('input[name="name"]')!;
    const endDate = editor.querySelector<HTMLInputElement>('input[name="endDate"]')!;
    const updateInput = (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    updateInput(name, 'Unsaved name');
    updateInput(endDate, '2026-11-30');
    expect(button('Save changes').disabled).toBe(true);
    expect(editor.textContent).toContain('End date cannot be before the start date.');

    updateInput(endDate, '');
    button('Save changes').click();
    http.expectOne({ method: 'PUT', url: `/workshops/admin/${workshop.workshopId}` })
      .flush({ message: 'Unable to save right now.' }, { status: 502, statusText: 'Bad Gateway' });
    fixture.detectChanges();
    expect(editor.querySelector('[role="alert"]')?.textContent).toContain('Unable to save right now.');
    expect(name.value).toBe('Unsaved name');
    button('Cancel').click();
    fixture.detectChanges();
    expect(element.querySelector('#detail-title')?.textContent).toContain(workshop.name);
    expect(element.querySelector('form[aria-label="Workshop details"]')).toBeNull();
    expect(button('Reopen workshop')).toBeDefined();
  });

  it('lets admins approve enrollment requests and save assessments', () => {
    const fixture = TestBed.createComponent(WorkshopsAdminPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/workshops/admin').flush([{ ...workshop, participantCount: 0, pendingCount: 1 }]);
    http.expectOne('/members').flush([{ memberId: 'player', name: 'Player One' }]);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.includes(label)) as HTMLButtonElement;

    button('Dinking clinic').click();
    http.expectOne(`/workshops/admin/${workshop.workshopId}/participants`).flush([participant]);
    fixture.detectChanges();
    button('Approve').click();
    http.expectOne({ method: 'PATCH', url: `/workshops/admin/${workshop.workshopId}/participants/player/approve` })
      .flush({ ...participant, status: 'Approved' });
    http.expectOne('/workshops/admin').flush([{ ...workshop, participantCount: 1, pendingCount: 0 }]);
    fixture.detectChanges();

    button('Rate').click();
    fixture.detectChanges();
    const dinkSlider = element.querySelector('input[type="range"]#skill-dink') as HTMLInputElement;
    expect(dinkSlider.closest('.skill-slider')?.querySelector('output')?.textContent?.trim()).toBe('Not rated');
    dinkSlider.value = '7';
    dinkSlider.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(dinkSlider.closest('.skill-slider')?.querySelector('output')?.textContent?.trim()).toBe('7');
    const component = fixture.componentInstance as unknown as { draft: { level: string; generalFeedback: string } };
    component.draft.level = 'Advanced';
    component.draft.generalFeedback = 'Great hands';
    button('Save assessment').click();
    const save = http.expectOne({ method: 'PUT', url: `/workshops/admin/${workshop.workshopId}/participants/player/assessment` });
    expect(save.request.body).toMatchObject({ level: 'Advanced', generalFeedback: 'Great hands', skills: { dink: 7, serve: null } });
    save.flush({ ...participant, status: 'Approved', level: 'Advanced', ratedAt: '2026-12-02T08:00:00Z' });
    fixture.detectChanges();
    expect(element.textContent).toContain('Saved the assessment for Player One.');
  });

  it('lets admins search for a member to add to a workshop', () => {
    const fixture = TestBed.createComponent(WorkshopsAdminPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/workshops/admin').flush([{ ...workshop, participantCount: 0, pendingCount: 0 }]);
    http.expectOne('/members').flush([
      { memberId: 'alice', name: 'Alice Smith', clubName: 'North' },
      { memberId: 'bob', name: 'Bob Jones', clubName: 'South' },
    ]);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.includes(label)) as HTMLButtonElement;

    button('Dinking clinic').click();
    http.expectOne(`/workshops/admin/${workshop.workshopId}/participants`).flush([]);
    fixture.detectChanges();
    expect(element.querySelector('select[name="addMember"]')).toBeNull();
    expect(element.querySelector('.member-results')).toBeNull();

    const search = element.querySelector('input[name="memberSearch"]') as HTMLInputElement;
    search.value = 'ali';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(Array.from(element.querySelectorAll('.member-results button')).map((item) => item.textContent?.trim()))
      .toEqual(['Alice Smith  · North']);

    button('Alice Smith').click();
    fixture.detectChanges();
    button('Add to workshop').click();
    const add = http.expectOne({ method: 'POST', url: `/workshops/admin/${workshop.workshopId}/participants` });
    expect(add.request.body).toEqual({ memberId: 'alice' });
    add.flush({ ...participant, memberId: 'alice', name: 'Alice Smith', status: 'Approved' });
    http.expectOne('/workshops/admin').flush([{ ...workshop, participantCount: 1, pendingCount: 0 }]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Alice Smith added to Dinking clinic.');
    expect((element.querySelector('input[name="memberSearch"]') as HTMLInputElement).value).toBe('');
  });
});
