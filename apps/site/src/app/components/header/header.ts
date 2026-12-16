import { Component, ElementRef, ViewChild, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideDynamicIcon, LucidePhoneCall as PhoneCall } from "@lucide/angular";

import { CarrinhoService } from '../../features/orcamento/carrinho.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, LucideDynamicIcon],
  templateUrl: './header.html',
  styleUrls: ['./header.css'],
})
export class Header {
  readonly PhoneCall = PhoneCall;
  protected readonly carrinho = inject(CarrinhoService);
  @ViewChild('summary') summary!: ElementRef<HTMLElement>;

  handleClick() {
    this.summary.nativeElement.click();
  }
}
