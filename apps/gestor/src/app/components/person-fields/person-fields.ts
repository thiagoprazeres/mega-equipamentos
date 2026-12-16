import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MaskitoDirective } from '@maskito/angular';
import { ButtonModule } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { RadioButton } from 'primeng/radiobutton';
import { Select } from 'primeng/select';
import { startWith } from 'rxjs';

import type { Customer } from '../../interfaces/customer';
import { findPersonMatches, type PersonMatch } from '../../utils/person-match';
import {
  BRAZILIAN_STATES,
  DOCUMENT_MASK,
  PERSON_TYPE_OPTIONS,
  PHONE_MASK,
  ZIP_CODE_MASK,
} from '../../utils/person-masks';

/**
 * Campos de cadastro de pessoa (PF/PJ), os mesmos em Clientes e em Atendimento.
 * Enquanto se digita, avisa sobre cadastros parecidos (mesmo CPF/CNPJ, telefone
 * ou nome) para evitar duplicados. O grupo de formulário vem do pai e precisa
 * ter personType, nome, document, email, phone e whatsapp; com `showAddress`,
 * também zipCode, address, city e state.
 */
@Component({
  selector: 'app-person-fields',
  standalone: true,
  imports: [ReactiveFormsModule, MaskitoDirective, ButtonModule, InputText, RadioButton, Select],
  templateUrl: './person-fields.html',
  styleUrl: './person-fields.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonFields implements OnInit {
  readonly group = input.required<FormGroup>();
  /** Cadastros existentes (clientes e prospects) para a busca de duplicados. */
  readonly people = input<Customer[]>([]);
  /** Desligue ao editar um cadastro que já existe. */
  readonly searchDuplicates = input(true);
  readonly showAddress = input(false);
  /** Prefixo dos ids, para não repetir ids com dois formulários na página. */
  readonly idPrefix = input('person');
  readonly useExisting = output<Customer>();

  protected readonly matches = signal<PersonMatch[]>([]);
  protected readonly personTypes = PERSON_TYPE_OPTIONS;
  protected readonly brazilianStates = [...BRAZILIAN_STATES];
  protected readonly documentMask = DOCUMENT_MASK;
  protected readonly phoneMask = PHONE_MASK;
  protected readonly zipCodeMask = ZIP_CODE_MASK;
  protected readonly matchReason = { documento: 'mesmo CPF/CNPJ', telefone: 'mesmo telefone', nome: 'mesmo nome' } as const;

  private readonly destroyRef = inject(DestroyRef);

  ngOnInit() {
    const group = this.group();
    group.valueChanges.pipe(startWith(group.value), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshMatches());
  }

  /** Recalcula os parecidos, por exemplo depois que a lista de pessoas chega. */
  refreshMatches() {
    this.matches.set(this.searchDuplicates() ? findPersonMatches(this.people(), this.group().getRawValue()) : []);
  }

  protected personTypeValue(): string | null {
    return this.group().get('personType')?.value ?? null;
  }

  protected pick(person: Customer) {
    this.matches.set([]);
    this.useExisting.emit(person);
  }
}
