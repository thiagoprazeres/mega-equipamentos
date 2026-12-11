import { Equipamento } from '../../../../../packages/catalogo/equipamento';
import { EquipamentosCategoriasId } from '../enums/equipamentos-categorias-id';
import { equipamentosCategoriasData } from './equipamentos-categorias-data';

export const equipamentosData: Equipamento[] = [
  {
    id: 1,
    nome: 'Guincho de Coluna 400 kg',
    slug: 'guincho-de-coluna-400-kg',
    avatar: '/imagens/equipamentos/catalogo/acesso-e-elevacao/guincho-de-coluna-400-kg.webp',
    descricao:
      'Guincho elétrico de coluna para içamento vertical de materiais até 400 kg. Leve, resistente e de fácil montagem em lajes e estruturas.',
    aplicacao: 'Construção civil, reformas, estruturas metálicas.',
    tipoDeServico: 'Içamento de materiais, alvenaria, concretagem.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Instalação rápida • Baixo consumo • Operação segura',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Acesso_e_Elevacao
    )!,
  },
  {
    id: 2,
    nome: 'Escada de Extensão',
    slug: 'escada-de-extensao',
    avatar: '/imagens/equipamentos/catalogo/acesso-e-elevacao/escada-de-extensao.webp',
    descricao:
      'Escada telescópica de alumínio para acesso em altura, com travas de segurança e pés antiderrapantes.',
    aplicacao: 'Pintura, elétrica, manutenção predial, instalações em fachada.',
    tipoDeServico: 'Acesso e mobilidade vertical.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Leve e durável • Altura ajustável • Transporte fácil',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Acesso_e_Elevacao
    )!,
  },
  {
    id: 3,
    nome: 'Talha Manual 1T',
    slug: 'talha-manual-1t',
    avatar: '/imagens/equipamentos/catalogo/acesso-e-elevacao/talha-manual-1t.webp',
    descricao: 'Talha de corrente com capacidade de 1 tonelada para elevação precisa de cargas.',
    aplicacao: 'Serralheria, estruturas metálicas, montagens industriais.',
    tipoDeServico: 'Elevação e posicionamento de cargas.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Robustez • Baixa manutenção • Operação simples',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Acesso_e_Elevacao
    )!,
  },
  {
    id: 4,
    nome: 'Painel de Andaime 1,00 × 1,50 m',
    nomeTecnico: 'Andaime tubular - 1,5 m x 1,5 m',
    slug: 'painel-de-andaime-1-00-x-1-50-m',
    avatar: '/imagens/equipamentos/catalogo/andaimes/painel-de-andaime-1-00-x-1-50-m.webp',
    descricao:
      'Painel tubular em aço para montagem de torres e fachadas; pintura protetiva e encaixe rápido.',
    aplicacao: 'Fachadas, pintura, reboco, manutenção.',
    tipoDeServico: 'Acesso e plataformas de trabalho.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta resistência • Padrão Mega • Montagem ágil',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 5,
    nome: 'Painel de Andaime 1,00 × 1,00 m',
    nomeTecnico: 'Andaime tubular - 1,0 m x 1,5 m',
    slug: 'painel-de-andaime-1-00-x-1-00-m',
    avatar: '/imagens/equipamentos/catalogo/andaimes/painel-de-andaime-1-00-x-1-00-m.webp',
    descricao:
      'Painel modular compacto para áreas com restrição de espaço/altura, compatível com toda a linha.',
    aplicacao: 'Obras internas, corredores, fachadas menores.',
    tipoDeServico: 'Acesso em espaços reduzidos.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Versátil • Leve • Compatível com plataformas e barras',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 6,
    nome: 'Plataforma Metálica',
    nomeTecnico: 'Piso para andaime 1,5 m',
    slug: 'plataforma-metalica',
    avatar: '/imagens/equipamentos/catalogo/andaimes/plataforma-metalica.webp',
    descricao: 'Piso metálico antiderrapante para circulação segura nas torres de andaime.',
    aplicacao: 'Serviços em altura, pintura, acabamento.',
    tipoDeServico: 'Apoio e circulação.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Antiderrapante • Encaixe firme • Alta durabilidade',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 7,
    nome: 'Barra Diagonal',
    nomeTecnico: 'Barra diagonal p/ andaime 1,5 m',
    slug: 'barra-diagonal',
    avatar: '/imagens/equipamentos/catalogo/andaimes/barra-diagonal.webp',
    descricao: 'Travamento estrutural para garantir rigidez e segurança das torres.',
    aplicacao: 'Torres e fachadas de andaime.',
    tipoDeServico: 'Reforço estrutural.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Galvanizada • Instalação rápida • Estabilidade',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 8,
    nome: 'Sapata Fixa',
    nomeTecnico: 'Sapatas fixas p/ andaime',
    slug: 'sapata-fixa',
    avatar: '/imagens/equipamentos/catalogo/andaimes/sapata-fixa.webp',
    descricao: 'Base de apoio para pisos nivelados, garantindo estabilidade do conjunto.',
    aplicacao: 'Pisos regulares e ambientes internos.',
    tipoDeServico: 'Apoio e sustentação.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Apoio firme • Proteção anticorrosiva • Compatibilidade total',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 9,
    nome: 'Sapata Ajustável',
    nomeTecnico: 'Sapatas ajustáveis p/ andaime',
    slug: 'sapata-ajustavel',
    avatar: '/imagens/equipamentos/catalogo/andaimes/sapata-ajustavel.webp',
    descricao: 'Base com rosca para nivelamento em pisos irregulares.',
    aplicacao: 'Externas e terrenos desnivelados.',
    tipoDeServico: 'Apoio nivelador.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Ajuste preciso • Rosca reforçada • Produção própria',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 10,
    nome: 'Guarda-Corpo (com/sem porta)',
    nomeTecnico: 'Guarda corpo c/ porta / Guarda corpo s/ porta',
    slug: 'guarda-corpo-com-sem-porta',
    avatar: '/imagens/equipamentos/catalogo/andaimes/guarda-corpo-com-sem-porta.webp',
    descricao: 'Proteção lateral para plataformas; opção com porta de acesso.',
    aplicacao: 'Fachadas e serviços verticais.',
    tipoDeServico: 'Proteção coletiva NR-18.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Travamento reforçado • Instalação fácil • Segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 11,
    nome: 'Rodízio para Andaime',
    nomeTecnico: 'Rodízio de borracha para andaime',
    slug: 'rodizio-para-andaime',
    avatar: '/imagens/equipamentos/catalogo/andaimes/rodizio-para-andaime.webp',
    descricao: 'Roda com trava dupla acoplada à base para movimentação segura.',
    aplicacao: 'Obras internas, manutenção e pintura.',
    tipoDeServico: 'Mobilidade de torres.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Rodas reforçadas • Travamento eficiente • Para pisos lisos',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 12,
    nome: 'Escada de Andaime',
    nomeTecnico: 'Escada p/ andaime',
    slug: 'escada-de-andaime',
    avatar: '/imagens/equipamentos/catalogo/andaimes/escada-de-andaime.webp',
    descricao:
      'Módulo de acesso com degraus antiderrapantes; opção com alçapão para passagem entre níveis.',
    aplicacao: 'Montagens de fachada, manutenção e pintura.',
    tipoDeServico: 'Acesso entre plataformas.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Compatível 1,00×1,50 e 1,00×1,00 • Alto grip • Estrutura robusta',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Andaimes
    )!,
  },
  {
    id: 13,
    nome: 'Escora Metálica 3,20 m',
    nomeTecnico: 'Escora metálica 2,10 m a 3,10 m - média',
    slug: 'escora-metalica-3-20-m',
    avatar: '/imagens/equipamentos/catalogo/escoramento-de-estruturas/escora-metalica-3-20-m.webp',
    descricao:
      'Escora regulável até 3,20 m, com rosca de ajuste e trava de segurança, para lajes e vigas de pequeno/médio porte.',
    aplicacao: 'Concretagem e reformas estruturais.',
    tipoDeServico: 'Escoramento temporário.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Ajuste preciso • Alta capacidade • Produção própria',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Escoramento_de_Estruturas
    )!,
  },
  {
    id: 14,
    nome: 'Escora Metálica 4,50 m',
    slug: 'escora-metalica-4-50-m',
    avatar:
      '/imagens/equipamentos/catalogo/escoramento-de-estruturas/escora-metalica-4-50-m.webp',
    descricao: 'Escora regulável para grandes alturas (até 4,50 m) com reforço estrutural.',
    aplicacao: 'Galpões, mezaninos, edifícios com pé-direito alto.',
    tipoDeServico: 'Escoramento em grande altura.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Estrutura reforçada • Ampla regulagem • Pintura protetiva',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Escoramento_de_Estruturas
    )!,
  },
  {
    id: 15,
    nome: 'Forcado Simples/Duplo',
    slug: 'forcado-simples-duplo',
    avatar: '/imagens/equipamentos/catalogo/escoramento-de-estruturas/forcado-simples-duplo.webp',
    descricao: 'Apoio superior para escoras, garantindo encaixe seguro de vigas.',
    aplicacao: 'Lajes, formas e vigas metálicas.',
    tipoDeServico: 'Apoio e sustentação de formas.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Encaixe rápido • Aço de alta resistência • Compatível com toda a linha',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Escoramento_de_Estruturas
    )!,
  },
  {
    id: 16,
    nome: 'Vigas Metálicas 1,3 m / 2 m / 3 m',
    slug: 'vigas-metalicas-1-3-m-2-m-3-m',
    avatar: '/imagens/equipamentos/catalogo/escoramento-de-estruturas/vigas-metalicas-1-3-m-2-m-3-m.webp',
    descricao: 'Vigas de apoio para formas e lajes, em comprimentos variados.',
    aplicacao: 'Concretagem e estruturas temporárias.',
    tipoDeServico: 'Apoio estrutural e travamento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rigidez • Acabamento protetivo • Modularidade',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Escoramento_de_Estruturas
    )!,
  },
  {
    id: 17,
    nome: 'Barra de Ancoragem e Travamento',
    slug: 'barra-de-ancoragem-e-travamento',
    avatar: '/imagens/equipamentos/catalogo/escoramento-de-estruturas/barra-de-ancoragem-e-travamento.webp',
    descricao: 'Sistema de barras/porcas para fixação e travamento de formas em vigas e pilares.',
    aplicacao: 'Concreto armado, pilares e painéis de forma.',
    tipoDeServico: 'Travamento e fixação estrutural.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Resistência à pressão • Alinhamento preciso • Montagem rápida',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Escoramento_de_Estruturas
    )!,
  },
  {
    id: 18,
    nome: 'Compactador de Solo (Sapo)',
    nomeTecnico: 'Compactador de percussão RAM75M com motor Menegotti 165 CB',
    slug: 'compactador-de-solo-sapo',
    avatar: '/imagens/equipamentos/catalogo/compactacao-e-solo/compactador-de-solo-sapo.webp',
    video: 'videos/compactador-de-solo-sapo.mp4',
    descricao:
      'Compactador de percussão para valas, fundações e áreas confinadas; motor de alto rendimento.',
    aplicacao: 'Solo argiloso, bases de calçadas e fundações.',
    tipoDeServico: 'Preparação e nivelamento de solo.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta densidade • Robusto • Ideal para áreas de difícil acesso',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Compactacao_e_Solo
    )!,
  },
  {
    id: 19,
    nome: 'Placa vibratória',
    nomeTecnico: 'Placa vibratória com motor Branco',
    slug: 'placa-vibratoria',
    avatar: '/imagens/equipamentos/catalogo/compactacao-e-solo/placa-vibratoria.webp',
    descricao: 'Compactação de solos granulares, areia e brita, com acabamento uniforme.',
    aplicacao: 'Bases de pisos, calçadas, lajes e pavers.',
    tipoDeServico: 'Acabamento e nivelamento de superfícies.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Compactação homogênea • Operação simples • Baixo consumo',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Compactacao_e_Solo
    )!,
  },
  {
    id: 20,
    nome: 'Betoneira (200–400 L)',
    nomeTecnico: 'Betoneira 400 L Rental - 2CV - 220 V',
    slug: 'betoneira-200-400-l',
    avatar: '/imagens/equipamentos/catalogo/concretagem/betoneira-200-400-l.webp',
    descricao:
      'Betoneira de mistura de concreto, argamassa e reboco; tambor basculante resistente e motor potente.',
    aplicacao: 'Obras de pequeno a grande porte.',
    tipoDeServico: 'Mistura e adensamento do concreto.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta capacidade • Robusto • Produção rápida',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Concretagem
    )!,
  },
  {
    id: 21,
    nome: 'Vibrador de Concreto',
    nomeTecnico: 'Vibrador de concreto com mangote',
    slug: 'vibrador-de-concreto',
    avatar: '/imagens/equipamentos/catalogo/concretagem/vibrador-de-concreto.webp',
    descricao:
      'Vibrador de concreto para adensamento do concreto recém-lançado, eliminando bolhas de ar e aumentando a resistência.',
    aplicacao: 'Lajes, pilares, vigas, sapatas.',
    tipoDeServico: 'Adensamento e estruturação de fundações.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta eficiência • Reduz falhas • Modelos elétrico/combustão',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Concretagem
    )!,
  },
  {
    id: 26,
    nome: 'Máquina de Cortar Piso',
    nomeTecnico: 'Riscadeira de piso - 1,20 m / Riscadeira de piso - 0,9 m',
    slug: 'maquina-de-cortar-piso',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/maquina-de-cortar-piso.webp',
    descricao: 'Corte linear em concreto/asfalto com disco diamantado.',
    aplicacao: 'Obras civis e serralheria.',
    tipoDeServico: 'Corte, desbaste e polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Corte limpo • Alta rotação • Fácil de operar',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 22,
    nome: 'Martelete Demolidor 30 kg',
    nomeTecnico: 'Martelete 30 kg',
    slug: 'martelete-demolidor-30-kg',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/martelete-demolidor-30-kg.webp',
    descricao: 'Martelete de alto impacto para demolições pesadas de concreto e pavimentos.',
    aplicacao: 'Fundações, blocos e pisos industriais.',
    tipoDeServico: 'Demolição pesada.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Potência elevada • Punhos antivibração • Alta confiabilidade',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 29,
    nome: 'Martelete 16 kg',
    slug: 'martelete-16-kg',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/martelete-16-kg.webp',
    descricao: 'Potente e resistente para concreto espesso e fundações.',
    aplicacao: 'Lajes espessas e bases de concreto.',
    tipoDeServico: 'Demolição estrutural.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Durabilidade • Alta força • Desempenho superior',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 28,
    nome: 'Martelete 11 kg',
    slug: 'martelete-11-kg',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/martelete-11-kg.webp',
    descricao: 'Alto poder de impacto para demolições médias/pesadas em concreto.',
    aplicacao: 'Fundações, blocos e pisos industriais.',
    tipoDeServico: 'Demolição pesada.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Potência equilibrada • Ergonômico • Confiável',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 23,
    nome: 'Martelete 6 kg',
    slug: 'martelete-6-kg',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/martelete-6-kg.webp',
    descricao: 'Martelete para perfurações e demolições leves/médias; leve e versátil.',
    aplicacao: 'Paredes, pisos e revestimentos.',
    tipoDeServico: 'Reforma e perfuração.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Compacto • Precisão • Menor fadiga do operador',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 27,
    nome: 'Martelete 2,5 kg',
    nomeTecnico: 'Martelete 900W - 2,5 kg',
    slug: 'martelete-2-5-kg',
    avatar: '/imagens/equipamentos/catalogo/corte-e-demolicao/martelete-2-5-kg.webp',
    descricao: 'Leve e versátil para pequenos serviços e perfurações em alvenaria.',
    aplicacao: 'Reparos e demolições leves.',
    tipoDeServico: 'Reforma e acabamento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Leveza • Precisão • Fácil operação',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Corte_e_Demolicao
    )!,
  },
  {
    id: 24,
    nome: 'Serra Mármore',
    nomeTecnico: 'Serra mármore Bosch / Serra mármore Makita / Serra mármore Skil',
    slug: 'serra-marme',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/serra-marme.webp',
    descricao: 'Corte, desbaste e acabamento em metal, concreto e pedra.',
    aplicacao: 'Obras civis e serralheria.',
    tipoDeServico: 'Corte, desbaste e polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Corte limpo • Alta rotação • Fácil de operar',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 25,
    nome: 'Esmerilhadeira',
    nomeTecnico: 'Esmerilhadeira 4"',
    slug: 'esmerilhadeira',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/esmerilhadeira.webp',
    descricao: 'Corte, desbaste e acabamento em metal, concreto e pedra.',
    aplicacao: 'Obras civis e serralheria.',
    tipoDeServico: 'Corte, desbaste e polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Corte limpo • Alta rotação • Fácil de operar',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 30,
    nome: 'Pistola Finca-Pinos',
    nomeTecnico: 'Pistola finca-pinos - Artengo',
    slug: 'pistola-fincapinos',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/pistola-fincapinos.webp',
    descricao: 'Fixação rápida de pinos em concreto e aço com cartuchos de pólvora.',
    aplicacao: 'Instalações elétricas, hidráulicas e estruturas.',
    tipoDeServico: 'Montagem e fixação.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Produtividade • Fixação instantânea • Sistema antirrecúo',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 31,
    nome: 'Serra Circular',
    nomeTecnico: 'Serra circular Skil - 1200 W',
    slug: 'serra-circular',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/serra-circular.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 32,
    nome: 'Policorte',
    slug: 'policorte',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/policorte.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 33,
    nome: 'Perfuratriz',
    slug: 'perfuratriz',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/perfuratriz.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 34,
    nome: 'Politriz',
    nomeTecnico: "Politriz 7'' - verificar especificação",
    slug: 'politriz',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/politriz.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 35,
    nome: 'Nível a Laser',
    nomeTecnico: 'Nível à laser - Bosch',
    slug: 'nivel-a-laser',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/nivel-a-laser.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 36,
    nome: 'Lixadeira de Parede',
    nomeTecnico: 'Lixadeira de parede e teto - Menegotti',
    slug: 'lixadeira-de-parede',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/lixadeira-de-parede.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 37,
    nome: 'Pistola de Pintura Elétrica',
    slug: 'pistola-de-pintura-eletrica',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/pistola-de-pintura-eletrica.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 38,
    nome: 'Scanner de Parede',
    slug: 'scanner-de-parede',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/scanner-de-parede.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 39,
    nome: 'Furadeira e Parafusadeira',
    nomeTecnico: 'Parafusadeira / Furadeira 400W',
    slug: 'furadeira-e-parafusadeira',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/furadeira-e-parafusadeira.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 40,
    nome: 'Plaina Elétrica',
    slug: 'plaina-eletrica',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/plaina-eletrica.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 41,
    nome: 'Soprador Térmico',
    nomeTecnico: 'Soprador térmico',
    slug: 'soprador-thermal',
    avatar: '/imagens/equipamentos/catalogo/ferramentas-eletricas/soprador-thermal.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Ferramentas_Eletricas
    )!,
  },
  {
    id: 42,
    nome: 'Compressor de Ar 25 L',
    nomeTecnico: 'Compressor de ar - 20 L - 220V',
    slug: 'compressor-de-ar-25-l',
    avatar: '/imagens/equipamentos/catalogo/motores-e-geradores/compressor-de-ar-25-l.webp',
    descricao: 'Corte, desbaste e acabamento em metais, concreto e pedra.',
    aplicacao: 'Serralheria e obras civis.',
    tipoDeServico: 'Corte/desbaste/polimento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta rotação • Ergonomia • Trava de segurança',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Motores_e_Geradores
    )!,
  },
  {
    id: 43,
    nome: 'Compressor de Ar 50 L',
    slug: 'compressor-de-ar-50-l',
    avatar: '/imagens/equipamentos/catalogo/motores-e-geradores/compressor-de-ar-50-l.webp',
    descricao: 'Maior reservatório e pressão estável para uso contínuo em obras e serralherias.',
    aplicacao: 'Pistolas de pintura, ferramentas pneumáticas.',
    tipoDeServico: 'Pressurização e alimentação de ar.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Tanque reforçado • Válvula de segurança • Durável',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Motores_e_Geradores
    )!,
  },
  {
    id: 48,
    nome: 'Gerador 5 kVA Monofásico',
    slug: 'gerador-5-kva-monofasico',
    avatar: '/imagens/equipamentos/catalogo/motores-e-geradores/gerador-5-kva-monofasico.webp',
    descricao: 'Fornecimento de energia portátil para obras, eventos e emergências; baixo ruído.',
    aplicacao: 'Abastecimento temporário de equipamentos/iluminação.',
    tipoDeServico: 'Geração monofásica.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Energia estável • Autonomia prolongada • Operação simples',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Motores_e_Geradores
    )!,
  },
  {
    id: 49,
    nome: 'Bomba Submersa de Água Suja (com Mangotes)',
    nomeTecnico: 'Bomba submersa com mangueira - água suja/limpa',
    slug: 'bomba-submersa-de-agua-suja-com-mangotes',
    avatar: '/imagens/equipamentos/catalogo/motores-e-geradores/bomba-submersa-de-agua-suja-com-mangotes.webp',
    descricao: 'Drenagem e esgotamento de água suja; desligamento automático por pressão.',
    aplicacao: 'Concretagem, obras civis e serviços gerais.',
    tipoDeServico: 'Drenagem e esgotamento.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Auto-limpeza • Baixo consumo • Baixo ruído',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Motores_e_Geradores
    )!,
  },
  {
    id: 50,
    nome: 'Bomba Airless (Pintura)',
    slug: 'bomba-airless-pintura',
    avatar: '/imagens/equipamentos/catalogo/motores-e-geradores/bomba-airless-pintura.webp',
    descricao: 'Pintura pressurizada sem ar, com alto rendimento e acabamento uniforme.',
    aplicacao: 'Paredes, estruturas metálicas e fachadas.',
    tipoDeServico: 'Pintura profissional.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Alta pressão • Baixo consumo • Baixo ruído',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Motores_e_Geradores
    )!,
  },
  {
    id: 51,
    nome: 'Reboque 1,20 × 1,80 m (1 eixo)',
    nomeTecnico: 'Reboque médio - 1,80 x 1,20 m',
    slug: 'reboque-1-20-x-1-80-m-1-eixo',
    avatar: '/imagens/equipamentos/catalogo/reboque-e-transporte/reboque-1-20-x-1-80-m-1-eixo.webp',
    descricao:
      'Estrutura metálica reforçada para transporte leve; engate padrão e iluminação traseira.',
    aplicacao: 'Ferramentas, materiais e pequenos equipamentos.',
    tipoDeServico: 'Logística de pequeno porte.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Aço tubular • ~500 kg de carga • Ideal para utilitários',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Reboque_e_Transporte
    )!,
  },
  {
    id: 52,
    nome: 'Reboque 1,60 × 3,00 m (1 eixo)',
    nomeTecnico: 'Reboque grande - 3,10 x 1,65 m',
    slug: 'reboque-1-60-x-3-00-m-1-eixo',
    avatar: '/imagens/equipamentos/catalogo/reboque-e-transporte/reboque-1-60-x-3-00-m-1-eixo.webp',
    descricao: 'Plataforma ampla para máquinas e materiais maiores; piso com chapa antiderrapante.',
    aplicacao: 'Betoneiras, compactadores e cargas médias.',
    tipoDeServico: 'Logística de médio porte.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Reforço estrutural • Até ~800 kg • Travamento seguro',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Reboque_e_Transporte
    )!,
  },
  {
    id: 53,
    nome: 'Banheiro de Obra (Módulo Sanitário)',
    nomeTecnico: 'Banheiro provisório',
    slug: 'banheiro-de-obra-modulo-sanitario',
    avatar: '/imagens/equipamentos/catalogo/diversos/banheiro-de-obra-modulo-sanitario.webp',
    descricao: 'Unidade sanitária móvel com ventilação e acabamento de fácil higienização.',
    aplicacao: 'Obras, eventos e áreas sem infraestrutura fixa.',
    tipoDeServico: 'Apoio de canteiro.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Leve • Instalação rápida • Atende NR-18',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Diversos
    )!,
  },
  {
    id: 54,
    nome: 'Container Almoxarifado 1,50 × 3,00 × 2,00 m',
    nomeTecnico: 'Container almoxarife 3,0 x 1,5 m',
    slug: 'container-almoxarifado-1-50-x-3-00-x-2-00-m',
    avatar: '/imagens/equipamentos/catalogo/diversos/container-almoxarifado-1-50-x-3-00-x-2-00-m.webp',
    descricao: 'Armazenamento seguro de ferramentas/insumos com porta e ventilação.',
    aplicacao: 'Logística e apoio em obras.',
    tipoDeServico: 'Guarda de materiais e suporte ao canteiro.',
    periodoDeLocacao: 'Diária, Semanal, Quinzenal e Mensal.',
    diferenciais: 'Estrutura soldada • Tranca de segurança • Piso reforçado',
    equipamentoCategoria: equipamentosCategoriasData.find(
      (e) => e.id === EquipamentosCategoriasId.Diversos
    )!,
  },
];
