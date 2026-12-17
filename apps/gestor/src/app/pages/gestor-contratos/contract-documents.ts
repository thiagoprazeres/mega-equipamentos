import { Injectable, inject } from '@angular/core';

import type { CompanyProfile } from '../../interfaces/company-profile';
import type { RentalContract } from '../../interfaces/rental-contract';
import { CompanyProfileService } from '../../services/company-profile.service';
import { InvoicePixChargeService } from '../../services/invoice-pix-charge.service';
import { StaffAccessService } from '../../services/staff-access.service';
import {
  exportDeliveryReceiptPdf,
  exportQuotePdf,
  exportRentalContractPdf,
  exportReturnReceiptPdf,
} from '../../utils/rental-contract-pdf';

export type ContractDocument = 'contract' | 'delivery' | 'return' | 'quote';

/** Gera os PDFs de um contrato. O perfil da empresa é buscado uma vez por sessão. */
@Injectable({ providedIn: 'root' })
export class ContractDocuments {
  private readonly companyService = inject(CompanyProfileService);
  private readonly pix = inject(InvoicePixChargeService);
  private readonly access = inject(StaffAccessService);
  private company?: Promise<CompanyProfile | undefined>;

  companyProfile(): Promise<CompanyProfile | undefined> {
    this.company ??= this.companyService.getCompanyProfile().catch((error) => {
      console.error('company profile for pdf failed', error);
      this.company = undefined;
      return undefined;
    });
    return this.company;
  }

  async export(kind: ContractDocument, contract: RentalContract): Promise<void> {
    const company = await this.companyProfile();
    switch (kind) {
      case 'contract': {
        const charge = this.access.can('finance.read') ? await this.pix.getCurrentCharge(contract.id) : null;
        return exportRentalContractPdf(contract, company, charge ?? undefined);
      }
      case 'delivery': return exportDeliveryReceiptPdf(contract, company);
      case 'return': return exportReturnReceiptPdf(contract, company);
      case 'quote': return exportQuotePdf(contract, company);
    }
  }
}
