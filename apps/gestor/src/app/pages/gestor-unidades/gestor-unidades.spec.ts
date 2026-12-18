import { type EquipmentUnit, unitMatches } from './gestor-unidades';

const unit: EquipmentUnit = {
  id: 1, equipmentId: 20, equipmentName: 'Betoneira 400 L', category: 'Concretagem', assetTag: '5.001-02',
  serialNumber: 'CSM-998', status: 'available', situation: 'rented', acquiredOn: null, assetValueCents: 650000, notes: '',
  contract: { id: 9, number: 'CT-0901', customer: 'Construtora Alfa', outAt: '2026-12-10', endDate: '2026-12-20' },
};

describe('unitMatches', () => {
  it('acha por patrimônio, série, equipamento e cliente do contrato', () => {
    for (const q of ['5.001-02', 'csm', 'betoneira', 'alfa', 'CT-0901', '  ']) expect(unitMatches(unit, q)).withContext(q).toBeTrue();
  });

  it('não acha o que não está na unidade', () => {
    expect(unitMatches(unit, 'martelete')).toBeFalse();
    expect(unitMatches({ ...unit, contract: null }, 'alfa')).toBeFalse();
  });
});
