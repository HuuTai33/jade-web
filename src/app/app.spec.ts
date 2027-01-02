import { TestBed } from '@angular/core/testing';
import { App } from './app';

function pointerEvent(type: string, clientX: number, timeStamp: number): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, clientX });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  return event;
}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('displays the ten photographs without visible navigation controls or extra text', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelectorAll('.photograph').length).toBe(10);
    expect(page.querySelector('.identity')?.textContent?.trim()).toBe('JODY');
    expect(page.querySelector('.photo-image img')).not.toBeNull();
    expect(page.querySelector('.print-caption')).toBeNull();
    expect(page.querySelector('nav')).toBeNull();
    expect(page.querySelector('.gallery-intro')).toBeNull();
    expect(page.querySelector('.gallery-footer')).toBeNull();
    expect(page.querySelector('.play-toggle')).toBeNull();
    expect(page.querySelector('.arrow')).toBeNull();
    expect(page.querySelector('.photograph')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('moves photographs along a continuous wave spanning several cards', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const photos = page.querySelectorAll<HTMLElement>('.photograph');
    const trajectory = (index: number) => Number(photos[index].style.getPropertyValue('--trajectory'));

    expect(trajectory(0)).toBeCloseTo(0);
    expect(trajectory(1)).toBeCloseTo(Math.SQRT1_2);
    expect(trajectory(2)).toBeCloseTo(1);
    expect(trajectory(9)).toBeCloseTo(-Math.SQRT1_2);
    expect(photos[4].classList.contains('is-hidden')).toBe(false);
    expect(photos[5].classList.contains('is-hidden')).toBe(false);
    expect(photos[4].style.opacity).toBe('');
    expect(photos[0].tabIndex).toBe(0);
    expect(photos[5].tabIndex).toBe(-1);

    page.querySelector<HTMLElement>('.gallery-stage')!.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 })
    );
    fixture.detectChanges();
    expect(trajectory(0)).toBeCloseTo(-Math.sin(Math.PI / 8));
    expect(trajectory(1)).toBeCloseTo(Math.sin(Math.PI / 8));
    expect(trajectory(2)).toBeCloseTo(Math.sin(3 * Math.PI / 8));

    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('navigates with the keyboard, including wrapping', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[9]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[0]);

    const app = fixture.componentInstance as unknown as { target: () => number };
    page.querySelector<HTMLElement>('.gallery-stage')!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(app.target()).toBe(1);
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[1]);
  });

  it('selects a photograph and supports swiping', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const photos = page.querySelectorAll<HTMLButtonElement>('.photograph');
    const stage = page.querySelector('.gallery-stage')!;
    stage.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 200 }));
    stage.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 100 }));
    fixture.detectChanges();
    expect(photos[1].getAttribute('aria-pressed')).toBe('true');
    await new Promise(resolve => window.setTimeout(resolve, 0));
    photos[2].click();
    fixture.detectChanges();
    expect(photos[2].classList.contains('is-zoom')).toBe(true);
    page.querySelector<HTMLButtonElement>('.photo-backdrop')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.gallery')!.classList.contains('is-open')).toBe(false);
  });

  it('updates the gallery target while the pointer is moving', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const stage = (fixture.nativeElement as HTMLElement).querySelector('.gallery-stage')!;
    const app = fixture.componentInstance as unknown as { target: () => number };

    stage.dispatchEvent(pointerEvent('pointerdown', 300, 1000));
    stage.dispatchEvent(pointerEvent('pointermove', 200, 1020));

    expect(app.target()).toBeGreaterThan(0);
    fixture.destroy();
  });

  it('projects a quick drag into several photographs on release', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const stage = (fixture.nativeElement as HTMLElement).querySelector('.gallery-stage')!;
    const app = fixture.componentInstance as unknown as { target: () => number };

    stage.dispatchEvent(pointerEvent('pointerdown', 300, 2000));
    stage.dispatchEvent(pointerEvent('pointermove', 100, 2020));
    stage.dispatchEvent(pointerEvent('pointerup', 100, 2040));

    expect(app.target()).toBe(6);
    fixture.destroy();
  });

  it('shows the inverting cursor circle for a mouse only', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const cursor = page.querySelector<HTMLElement>('.cursor')!;
    const move = (pointerType: string) => {
      const event = new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 80 });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      document.dispatchEvent(event);
      fixture.detectChanges();
    };

    expect(cursor.classList.contains('is-visible')).toBe(false);
    move('mouse');
    expect(cursor.classList.contains('is-visible')).toBe(true);
    expect(cursor.style.transform).toBe('translate3d(120px, 80px, 0)');
    expect(page.querySelector('.gallery')!.classList.contains('has-cursor')).toBe(true);
    move('touch');
    expect(cursor.classList.contains('is-visible')).toBe(false);
    fixture.destroy();
  });

  it('smoothly moves with either wheel axis and wraps at both ends', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const stage = page.querySelector<HTMLElement>('.gallery-stage')!;
    const app = fixture.componentInstance as unknown as { position: () => number; target: () => number };

    vi.useFakeTimers();
    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 80 }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[1]);
    expect(app.position()).toBe(0);
    expect(app.target()).toBeCloseTo(0.8);

    vi.advanceTimersByTime(16);
    fixture.detectChanges();
    expect(app.position()).toBeGreaterThan(0);
    expect(app.position()).toBeLessThan(0.8);

    vi.advanceTimersByTime(124);
    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: -80 }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[0]);

    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -80 }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[9]);
    fixture.destroy();
  });

  it('opens a photograph, closes it with Escape, and ignores wheel navigation while open', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const photos = page.querySelectorAll<HTMLButtonElement>('.photograph');
    const stage = page.querySelector<HTMLElement>('.gallery-stage')!;

    photos[3].click();
    fixture.detectChanges();
    expect(photos[3].classList.contains('is-zoom')).toBe(true);
    expect(page.querySelector('.photo-backdrop')!.getAttribute('aria-hidden')).toBeNull();
    expect(photos[0].getAttribute('aria-hidden')).toBe('true');
    expect(photos[0].classList.contains('is-hidden')).toBe(false);
    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }));
    fixture.detectChanges();
    expect(photos[3].classList.contains('is-zoom')).toBe(true);
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(photos[0]);

    photos[3].click();
    fixture.detectChanges();
    expect(page.querySelector('.photo-backdrop')!.getAttribute('aria-hidden')).toBe('true');
    photos[3].click();
    fixture.detectChanges();
    expect(page.querySelector('.photo-backdrop')!.getAttribute('aria-hidden')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(page.querySelector('.photo-backdrop')!.getAttribute('aria-hidden')).toBe('true');
    expect(photos[3].classList.contains('is-zoom')).toBe(true);
    fixture.destroy();
  });

  it('returns the enlarged photo to its original place without moving the gallery', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const photos = page.querySelectorAll<HTMLButtonElement>('.photograph');
    const app = fixture.componentInstance as unknown as { position: () => number };

    photos[3].click();
    fixture.detectChanges();
    expect(app.position()).toBe(0);
    expect(photos[3].style.getPropertyValue('--open-scale')).not.toBe('');
    expect(photos[3].style.getPropertyValue('--open-x')).not.toBe('');
    page.querySelector<HTMLButtonElement>('.photo-backdrop')!.click();
    fixture.detectChanges();
    expect(app.position()).toBe(0);
    expect(photos[3].classList.contains('is-zoom')).toBe(true);

    vi.advanceTimersByTime(700);
    fixture.detectChanges();
    expect(photos[3].classList.contains('is-zoom')).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(app.position()).toBe(0);
    fixture.destroy();
  });

  it('centers the opened photo on mobile and aligns it right on desktop', () => {
    const innerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')!;
    const setViewportWidth = (width: number) =>
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });

    try {
      setViewportWidth(390);
      const mobileFixture = TestBed.createComponent(App);
      mobileFixture.detectChanges();
      const mobileApp = mobileFixture.componentInstance as unknown as { openX: () => number };
      (mobileFixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.photograph')!.click();
      mobileFixture.detectChanges();
      expect(mobileApp.openX()).toBe(0);
      mobileFixture.destroy();

      setViewportWidth(1024);
      const desktopFixture = TestBed.createComponent(App);
      desktopFixture.detectChanges();
      const desktopApp = desktopFixture.componentInstance as unknown as { openX: () => number };
      (desktopFixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.photograph')!.click();
      desktopFixture.detectChanges();
      expect(desktopApp.openX()).toBeGreaterThan(0);
      desktopFixture.destroy();
    } finally {
      Object.defineProperty(window, 'innerWidth', innerWidth);
    }
  });

  it('does not auto-advance', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    vi.advanceTimersByTime(10000);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[0]);
    fixture.destroy();
  });

  it('accumulates small wheel movements and ignores browser zoom gestures', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const stage = page.querySelector<HTMLElement>('.gallery-stage')!;

    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 25 }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[0]);
    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 30 }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[1]);

    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100, ctrlKey: true }));
    fixture.detectChanges();
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[1]);
    fixture.destroy();
  });

  it('settles wheel movement to the nearest photograph after input stops', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const stage = page.querySelector<HTMLElement>('.gallery-stage')!;
    const app = fixture.componentInstance as unknown as { target: () => number };

    stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 62 }));
    expect(app.target()).toBeCloseTo(0.62);
    vi.advanceTimersByTime(140);
    fixture.detectChanges();
    expect(app.target()).toBe(1);
    expect(page.querySelectorAll('.photograph[aria-pressed="true"]')[0]).toBe(page.querySelectorAll('.photograph')[1]);
    fixture.destroy();
  });

  it('updates the gallery position immediately when reduced motion is requested', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const app = fixture.componentInstance as unknown as { position: () => number };

    page.querySelector<HTMLElement>('.gallery-stage')!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 }));
    fixture.detectChanges();
    expect(app.position()).toBe(0.5);
    fixture.destroy();
    vi.unstubAllGlobals();
  });
});