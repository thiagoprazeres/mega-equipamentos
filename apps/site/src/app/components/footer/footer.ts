import { DOCUMENT, afterNextRender, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideBuilding2 as Building2,
  LucideClock as Clock,
  LucideLockKeyhole as LockKeyhole,
  LucideDynamicIcon,
  LucideMail as Mail,
  LucideMapPin as MapPin,
  LucidePhoneCall as PhoneCall,
} from "@lucide/angular";

import { APP_VERSION } from '../../app-version';

const ADVERTISING_PREFERENCE = 'mega:advertising';
const TAG_MANAGER_ID = 'mega-tag-manager';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink, LucideDynamicIcon],
  templateUrl: './footer.html',
  styleUrls: ['./footer.css'],
})
export class Footer {
  private readonly document = inject(DOCUMENT);
  protected readonly advertisingEnabled = signal(false);
  readonly PhoneCall = PhoneCall;
  readonly Mail = Mail;
  readonly MapPin = MapPin;
  readonly Clock = Clock;
  readonly Building2 = Building2;
  readonly LockKeyhole = LockKeyhole;
  readonly year = new Date().getFullYear();
  readonly appVersion = APP_VERSION;

  constructor() {
    afterNextRender(() => {
      try {
        if (this.document.defaultView?.localStorage.getItem(ADVERTISING_PREFERENCE) === 'yes') {
          this.enableAdvertising();
        }
      } catch {
        // Keep tracking disabled if the browser blocks storage.
      }
    });
  }

  protected toggleAdvertising(): void {
    const browser = this.document.defaultView;
    if (!browser) return;

    try {
      if (this.advertisingEnabled()) {
        browser.localStorage.removeItem(ADVERTISING_PREFERENCE);
        browser.location.reload();
      } else {
        browser.localStorage.setItem(ADVERTISING_PREFERENCE, 'yes');
        this.enableAdvertising();
      }
    } catch {
      return;
    }
  }

  private enableAdvertising(): void {
    const browser = this.document.defaultView as (Window & { dataLayer?: unknown[] }) | null;
    if (!browser) return;

    this.advertisingEnabled.set(true);
    if (this.document.getElementById(TAG_MANAGER_ID)) return;

    (browser.dataLayer ??= []).push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = this.document.createElement('script');
    script.id = TAG_MANAGER_ID;
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-5BXKRC65';
    this.document.head.append(script);
  }
}
