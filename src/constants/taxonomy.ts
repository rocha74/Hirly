const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
export const AREAS = [
  {
    id: 'technology_engineering',
    label: 'Tech & Engenharia',
    aliases: ['tecnologia', 'tech', 'engenharia', 'ti', 'sistemas de informação'],
  },
  { id: 'design_creative', label: 'Design & Criativo', aliases: ['design', 'criativo'] },
  {
    id: 'business_sales',
    label: 'Negócios & Vendas',
    aliases: ['negócios', 'vendas', 'administração', 'comercial'],
  },
  {
    id: 'marketing_advertising',
    label: 'Marketing & Publicidade',
    aliases: ['marketing', 'publicidade', 'comunicação'],
  },
  {
    id: 'data_analytics',
    label: 'Dados & Analytics',
    aliases: ['dados', 'analytics', 'bi', 'business intelligence'],
  },
  {
    id: 'finance_accounting',
    label: 'Finanças & Contabilidade',
    aliases: ['finanças', 'financeiro', 'contabilidade', 'economia', 'controladoria', 'riscos'],
  },
  {
    id: 'operations_strategy',
    label: 'Operações, Estratégia & Projetos',
    aliases: ['operações', 'estratégia', 'projetos'],
  },
  {
    id: 'legal_compliance',
    label: 'Direito & Compliance',
    aliases: ['jurídico', 'direito', 'compliance'],
  },
  { id: 'health_medicine', label: 'Saúde & Medicina', aliases: ['saúde', 'medicina'] },
  { id: 'education', label: 'Educação', aliases: ['educação', 'pedagogia'] },
  { id: 'human_resources', label: 'RH & Pessoas', aliases: ['rh', 'pessoas', 'recursos humanos'] },
  { id: 'other', label: 'Outra área', aliases: ['outra', 'outros'] },
];
export const canonicalAreaId = (value: unknown): string | null => {
  const n = normalize(value);
  if (!n) return null;
  return (
    AREAS.find((area) =>
      [area.id, area.label, ...area.aliases].some((alias) => normalize(alias) === n),
    )?.id || null
  );
};
export const canonicalWorkModeId = (value: unknown): string | null =>
  ({
    remoto: 'remote',
    remote: 'remote',
    hibrido: 'hybrid',
    hybrid: 'hybrid',
    presencial: 'onsite',
    onsite: 'onsite',
  })[normalize(value)] || null;
export const canonicalOpportunityTypeId = (value: unknown): string | null =>
  ({
    internship: 'internship',
    estagio: 'internship',
    trainee: 'trainee',
    firstjob: 'first_job',
    'first job': 'first_job',
    'first emprego': 'first_job',
    'primeiro emprego': 'first_job',
    first_job: 'first_job',
    clt: 'first_job',
    employment: 'first_job',
  })[normalize(value)] || null;
export const canonicalCompetencyId = (value: unknown): string | null => {
  const n = normalize(value);
  if (!n) return null;
  const aliases: [RegExp, string][] = [
    [/\bexcel\b/, 'excel'],
    [/\bpower bi\b/, 'power_bi'],
    [/\bjavascript\b|\bjs\b/, 'javascript'],
    [/\btypescript\b/, 'typescript'],
    [/\breact native\b/, 'react_native'],
    [/\breact\b/, 'react'],
    [/\bjava\b/, 'java'],
    [/\bpython\b/, 'python'],
    [/\bsql\b/, 'sql'],
    [/\bcomunicacao\b/, 'communication'],
  ];
  return `skill:${aliases.find(([regex]) => regex.test(n))?.[1] || n.replace(/ /g, '_')}`;
};
export const normalizeTaxonomyText = normalize;
export const OPPORTUNITIES = [
  { id: 'Internship', label: 'Estágio' },
  { id: 'Trainee', label: 'Trainee' },
  { id: 'FirstJob', label: 'Primeiro emprego' },
];
export const WORK_MODES = ['Remoto', 'Híbrido', 'Presencial'];
