import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, HostListener, PLATFORM_ID, computed, inject, signal } from '@angular/core';

interface Photograph {
  src: string;
  alt: string;
}

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly photographs: Photograph[] = [
    { src: '/images/optimized/DSCF8796_VF', alt: 'Portrait dans une lumière chaude' },
    { src: '/images/optimized/000053880007modif', alt: 'Portrait au soleil parmi la verdure' },
    { src: '/images/optimized/DSCF8885_VF', alt: 'Portrait dans une lumière ambrée' },
    { src: '/images/optimized/000053880019modif', alt: 'Portrait sur des marches' },
    { src: '/images/optimized/DSCF8822_VF', alt: 'Portrait dans une pièce aux couleurs chaudes' },
    { src: '/images/optimized/Photo09_9', alt: 'Cheval et cavalier sur une piste éclairée la nuit' },
    { src: '/images/optimized/000053880005modif', alt: 'Portrait en extérieur au soleil' },
    { src: '/images/optimized/1497-12', alt: 'Lumières dans la nuit' },
    { src: '/images/optimized/DSCF8645_VF', alt: 'Portrait devant des panneaux de bois' },
    { src: '/images/optimized/000053890037modif', alt: 'Portrait de profil en extérieur' }
  ];

  protected readonly position = signal(0);
  protected readonly opened = signal(false);
  protected readonly zoomIndex = signal<number | null>(null);
  protected readonly openScale = signal(1);
  protected readonly openX = signal(0);
  protected readonly cursorVisible = signal(false);
  protected readonly cursorTransform = signal('translate3d(-100px, -100px, 0)');
  private readonly target = signal(0);
  protected readonly activeIndex = computed(() => this.wrapIndex(Math.round(this.target())));
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private reducedMotion = false;
  private animationFrame: number | null = null;
  private settleTimer: number | null = null;
  private closeTimer: number | null = null;
  private pointerStart: number | null = null;
  private pointerStartTarget = 0;
  private pointerLastX = 0;
  private pointerLastTime = 0;
  private pointerVelocity = 0;
  private dragged = false;
  private dragResetTimer: number | null = null;
  private animationSmoothing = 0.3;
  private animationLastTime: number | null = null;

  constructor() {
    if (this.isBrowser) {
      this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    }

    this.destroyRef.onDestroy(() => {
      if (!this.isBrowser) return;
      if (this.animationFrame !== null) window.cancelAnimationFrame(this.animationFrame);
      if (this.settleTimer !== null) window.clearTimeout(this.settleTimer);
      if (this.closeTimer !== null) window.clearTimeout(this.closeTimer);
      if (this.dragResetTimer !== null) window.clearTimeout(this.dragResetTimer);
    });
  }

  protected offset(index: number): number {
    const count = this.photographs.length;
    const difference = index - this.position();
    return ((difference + count / 2) % count + count) % count - count / 2;
  }

  protected distance(index: number): number {
    return Math.abs(this.offset(index));
  }

  protected trajectory(index: number): number {
    return Math.sin(this.offset(index) * Math.PI / 4);
  }

  protected move(direction: number): void {
    if (this.opened() || this.zoomIndex() !== null) return;
    this.target.set(Math.round(this.target()) + direction);
    this.animateToTarget(0.3);
  }

  protected onWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (this.opened() || this.zoomIndex() !== null) return;

    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (delta === 0) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? window.innerHeight
        : 1;

    this.target.update(position => position + delta * unit / 100);
    this.animateToTarget(0.3);
    this.scheduleSettle();
  }

  protected select(index: number): void {
    if (this.dragged) {
      this.dragged = false;
      return;
    }
    if (this.opened()) {
      if (this.zoomIndex() === index) this.close();
      return;
    }

    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
      this.zoomIndex.set(null);
    }

    if (this.settleTimer !== null) {
      window.clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    this.cancelAnimation();

    this.target.set(this.position());
    this.zoomIndex.set(index);
    const { scale, x } = this.calculateOpenTransform(index);
    this.openScale.set(scale);
    this.openX.set(x);
    this.opened.set(true);
    if (this.isBrowser) document.querySelectorAll<HTMLElement>('.photograph')[index]?.focus();
  }

  protected close(): void {
    if (!this.opened()) return;
    const selectedIndex = this.zoomIndex();
    this.opened.set(false);
    if (this.isBrowser && selectedIndex !== null) {
      this.closeTimer = window.setTimeout(() => {
        this.zoomIndex.set(null);
        this.closeTimer = null;
      }, this.reducedMotion ? 0 : 700);
    } else {
      this.zoomIndex.set(null);
    }
    if (selectedIndex !== null && this.isBrowser) {
      window.setTimeout(() => document.querySelectorAll<HTMLElement>('.photograph')[selectedIndex]?.focus(), 0);
    }
  }

  protected pointerDown(event: PointerEvent): void {
    if (this.opened() || this.zoomIndex() !== null || event.button > 0) return;
    this.pointerStart = event.clientX;
    this.pointerStartTarget = this.target();
    this.pointerLastX = event.clientX;
    this.pointerLastTime = event.timeStamp;
    this.pointerVelocity = 0;
    this.dragged = false;
    if (this.settleTimer !== null) {
      window.clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
  }

  protected pointerMove(event: PointerEvent): void {
    if (this.pointerStart === null) return;
    const distance = event.clientX - this.pointerStart;
    const elapsed = event.timeStamp - this.pointerLastTime;
    if (elapsed > 0) {
      if (elapsed > 80) this.pointerVelocity = 0;
      const speed = -(event.clientX - this.pointerLastX) / this.stepPx() * 1.25 / elapsed;
      this.pointerVelocity = this.pointerVelocity === 0 ? speed : this.pointerVelocity * 0.65 + speed * 0.35;
    }
    this.pointerLastX = event.clientX;
    this.pointerLastTime = event.timeStamp;

    if (Math.abs(distance) <= 8) return;
    this.dragged = true;
    this.target.set(this.pointerStartTarget - distance / this.stepPx() * 1.25);
    this.animateToTarget(0.5);
  }

  protected pointerUp(event: PointerEvent): void {
    if (this.pointerStart === null) return;
    const distance = event.clientX - this.pointerStart;
    this.pointerStart = null;
    const moved = this.dragged || Math.abs(distance) > 40;
    if (moved) {
      this.dragged = true;
      const recentVelocity = event.timeStamp - this.pointerLastTime <= 80 ? this.pointerVelocity : 0;
      const projectedDelta = Math.max(-5, Math.min(5, recentVelocity * 180));
      let destination = Math.round(this.target() + projectedDelta);
      const startIndex = Math.round(this.pointerStartTarget);
      if (Math.abs(distance) > 40 && destination === startIndex) {
        destination = startIndex + (distance < 0 ? 1 : -1);
      }
      this.target.set(destination);
      this.animateToTarget(0.16);
      if (this.isBrowser) {
        if (this.dragResetTimer !== null) window.clearTimeout(this.dragResetTimer);
        this.dragResetTimer = window.setTimeout(() => this.dragged = false, 0);
      }
    }
    this.pointerVelocity = 0;
  }

  protected pointerCancel(): void {
    this.pointerStart = null;
    this.pointerVelocity = 0;
    this.dragged = false;
  }

  @HostListener('document:pointermove', ['$event'])
  protected onCursorMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') {
      this.cursorVisible.set(false);
      return;
    }
    this.cursorTransform.set(`translate3d(${event.clientX}px, ${event.clientY}px, 0)`);
    this.cursorVisible.set(true);
  }

  @HostListener('document:mouseleave')
  protected onCursorLeave(): void {
    this.cursorVisible.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (this.opened()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
      }
      return;
    }
    if (this.zoomIndex() !== null) return;

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      this.move(event.key === 'ArrowRight' ? 1 : -1);
      if ((event.target as HTMLElement | null)?.closest?.('.photograph')) {
        document.querySelectorAll<HTMLElement>('.photograph')[this.activeIndex()]?.focus();
      }
    }
  }

  private scheduleSettle(): void {
    if (!this.isBrowser) return;
    if (this.settleTimer !== null) window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      this.settleTimer = null;
      if (this.opened()) return;
      this.target.set(Math.round(this.target()));
      this.animateToTarget(0.3);
    }, 140);
  }

  private animateToTarget(smoothing: number): void {
    if (this.opened()) return;
    this.animationSmoothing = smoothing;
    if (!this.isBrowser || this.reducedMotion || typeof window.requestAnimationFrame !== 'function') {
      this.position.set(this.target());
      this.animationLastTime = null;
      return;
    }
    if (this.animationFrame !== null) return;

    const animate = (time: number) => {
      this.animationFrame = null;
      if (this.opened()) return;
      const current = this.position();
      const destination = this.target();
      const difference = destination - current;
      if (Math.abs(difference) < 0.002) {
        this.position.set(destination);
        this.animationLastTime = null;
        return;
      }
      const elapsed = this.animationLastTime === null ? 16.67 : Math.min(64, time - this.animationLastTime);
      const smoothing = 1 - Math.pow(1 - this.animationSmoothing, elapsed / 16.67);
      this.animationLastTime = time;
      this.position.set(current + difference * smoothing);
      this.animationFrame = window.requestAnimationFrame(animate);
    };

    this.animationFrame = window.requestAnimationFrame(animate);
  }

  private cancelAnimation(): void {
    if (!this.isBrowser || this.animationFrame === null) return;
    window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.animationLastTime = null;
  }

  private stepPx(): number {
    const width = document.querySelector<HTMLElement>('.photograph')?.offsetWidth ?? 0;
    if (width <= 0) return 200;
    return Math.max(width * (window.innerWidth <= 700 ? 0.85 : 0.75), (window.innerWidth + width * 1.3) / 10);
  }

  private calculateOpenTransform(index: number): { scale: number; x: number } {
    if (!this.isBrowser) return { scale: 1, x: 0 };
    const width = window.innerWidth;
    const height = window.innerHeight;
    const cardWidth = this.cardWidthForViewport(width, height);
    const card = document.querySelectorAll<HTMLElement>('.photograph')[index];
    const photoWidth = card?.offsetWidth || cardWidth;
    const photoHeight = card?.offsetHeight || cardWidth * 1.25;
    const scale = Math.min(2.5, width * 0.9 / photoWidth, height * 0.82 / photoHeight);
    const x = width <= 700 ? 0 : width * 0.45 - photoWidth * scale / 2;
    return { scale, x };
  }

  private cardWidthForViewport(width: number, height: number): number {
    return height <= 420
      ? Math.min(155, Math.max(90, height * 0.35))
      : width <= 700
        ? Math.min(190, Math.max(105, Math.min(width * 0.32, height * 0.33)))
        : Math.min(250, Math.max(110, Math.min(width * 0.12, height * 0.33)));
  }

  private wrapIndex(index: number): number {
    const count = this.photographs.length;
    return (index % count + count) % count;
  }
}