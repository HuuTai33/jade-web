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
  private dragged = false;
  private dragResetTimer: number | null = null;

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

  protected move(direction: number): void {
    if (this.opened() || this.zoomIndex() !== null) return;
    this.target.set(Math.round(this.target()) + direction);
    this.animateToTarget();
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
    this.animateToTarget();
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

    const selectedPosition = Math.round(this.position() + this.offset(index));
    this.target.set(selectedPosition);
    this.zoomIndex.set(index);
    this.openScale.set(this.calculateOpenScale());
    this.opened.set(true);
  }

  protected close(): void {
    if (!this.opened()) return;
    const selectedIndex = this.zoomIndex();
    this.position.set(this.target());
    this.opened.set(false);
    if (this.isBrowser && selectedIndex !== null) {
      this.closeTimer = window.setTimeout(() => {
        this.zoomIndex.set(null);
        this.closeTimer = null;
      }, 480);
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
    this.dragged = false;
  }

  protected pointerUp(event: PointerEvent): void {
    if (this.pointerStart === null) return;
    const distance = event.clientX - this.pointerStart;
    this.pointerStart = null;
    if (Math.abs(distance) > 40) {
      this.dragged = true;
      this.move(distance < 0 ? 1 : -1);
      if (this.isBrowser) {
        if (this.dragResetTimer !== null) window.clearTimeout(this.dragResetTimer);
        this.dragResetTimer = window.setTimeout(() => this.dragged = false, 0);
      }
    }
  }

  protected pointerCancel(): void {
    this.pointerStart = null;
    this.dragged = false;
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
      this.animateToTarget();
    }, 140);
  }

  private animateToTarget(): void {
    if (this.opened()) return;
    if (!this.isBrowser || this.reducedMotion || typeof window.requestAnimationFrame !== 'function') {
      this.position.set(this.target());
      return;
    }
    if (this.animationFrame !== null) return;

    const animate = () => {
      this.animationFrame = null;
      if (this.opened()) return;
      const current = this.position();
      const destination = this.target();
      const difference = destination - current;
      if (Math.abs(difference) < 0.002) {
        this.position.set(destination);
        return;
      }
      this.position.set(current + difference * 0.3);
      this.animationFrame = window.requestAnimationFrame(animate);
    };

    this.animationFrame = window.requestAnimationFrame(animate);
  }

  private cancelAnimation(): void {
    if (!this.isBrowser || this.animationFrame === null) return;
    window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
  }

  private calculateOpenScale(): number {
    if (!this.isBrowser) return 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const cardWidth = height <= 420
      ? Math.min(200, Math.max(110, height * 0.46))
      : width <= 700
        ? Math.min(300, Math.max(150, Math.min(width * 0.52, height * 0.42)))
        : Math.min(420, Math.max(150, Math.min(width * 0.22, height * 0.42)));
    return Math.min(1.75, width * 0.9 / cardWidth, height * 0.82 / (cardWidth * 1.3));
  }

  private wrapIndex(index: number): number {
    const count = this.photographs.length;
    return (index % count + count) % count;
  }
}