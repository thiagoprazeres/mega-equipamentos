import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-user-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 font-bold text-primary select-none',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.42',
  },
  template: `
    @if (src() && !failed()) {
      <img class="h-full w-full object-cover" [src]="src()" [width]="size()" [height]="size()" alt=""
        referrerpolicy="no-referrer" loading="lazy" (error)="failed.set(true)" />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
    }`,
})
export class UserAvatarComponent {
  readonly src = input<string | null | undefined>();
  readonly name = input('');
  readonly size = input(32);
  protected readonly failed = signal(false);
  protected readonly initials = computed(() => {
    const parts = this.name().trim().split(/[\s@.]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '?') + (parts.length > 1 && !this.name().includes('@') ? parts[parts.length - 1][0] : '')).toUpperCase();
  });
}
