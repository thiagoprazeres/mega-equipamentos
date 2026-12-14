import { LEAD_STAGES, isClosedLead, leadStageLabel } from './lead';

describe('etapas do atendimento', () => {
  it('usa quatro etapas no funil', () => {
    expect(LEAD_STAGES.map(leadStageLabel)).toEqual(['Entrada', 'Proposta enviada', 'Ganho', 'Perdido']);
  });

  it('mantém os nomes das etapas antigas no histórico', () => {
    expect(leadStageLabel('Em contato')).toBe('Qualificação');
    expect(leadStageLabel('Sem retorno')).toBe('Aguardando retorno');
    expect(isClosedLead('Fechado')).toBeTrue();
    expect(isClosedLead('Orçamento enviado')).toBeFalse();
  });
});
