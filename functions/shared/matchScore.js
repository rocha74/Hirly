"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/utils/matchScore.ts
var matchScore_exports = {};
__export(matchScore_exports, {
  computeMatchScore: () => computeMatchScore,
  matchDataCoverageLabel: () => matchDataCoverageLabel
});
module.exports = __toCommonJS(matchScore_exports);

// src/constants/taxonomy.ts
var normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
var AREAS = [
  {
    id: "technology_engineering",
    label: "Tech & Engenharia",
    aliases: ["tecnologia", "tech", "engenharia", "ti", "sistemas de informa\xE7\xE3o"]
  },
  { id: "design_creative", label: "Design & Criativo", aliases: ["design", "criativo"] },
  {
    id: "business_sales",
    label: "Neg\xF3cios & Vendas",
    aliases: ["neg\xF3cios", "vendas", "administra\xE7\xE3o", "comercial"]
  },
  {
    id: "marketing_advertising",
    label: "Marketing & Publicidade",
    aliases: ["marketing", "publicidade", "comunica\xE7\xE3o"]
  },
  {
    id: "data_analytics",
    label: "Dados & Analytics",
    aliases: ["dados", "analytics", "bi", "business intelligence"]
  },
  {
    id: "finance_accounting",
    label: "Finan\xE7as & Contabilidade",
    aliases: ["finan\xE7as", "financeiro", "contabilidade", "economia", "controladoria", "riscos"]
  },
  {
    id: "operations_strategy",
    label: "Opera\xE7\xF5es, Estrat\xE9gia & Projetos",
    aliases: ["opera\xE7\xF5es", "estrat\xE9gia", "projetos"]
  },
  {
    id: "legal_compliance",
    label: "Direito & Compliance",
    aliases: ["jur\xEDdico", "direito", "compliance"]
  },
  { id: "health_medicine", label: "Sa\xFAde & Medicina", aliases: ["sa\xFAde", "medicina"] },
  { id: "education", label: "Educa\xE7\xE3o", aliases: ["educa\xE7\xE3o", "pedagogia"] },
  { id: "human_resources", label: "RH & Pessoas", aliases: ["rh", "pessoas", "recursos humanos"] },
  { id: "other", label: "Outra \xE1rea", aliases: ["outra", "outros"] }
];
var canonicalAreaId = (value) => {
  const n = normalize(value);
  if (!n) return null;
  return AREAS.find(
    (area) => [area.id, area.label, ...area.aliases].some((alias) => normalize(alias) === n)
  )?.id || null;
};
var canonicalWorkModeId = (value) => ({
  remoto: "remote",
  remote: "remote",
  hibrido: "hybrid",
  hybrid: "hybrid",
  presencial: "onsite",
  onsite: "onsite"
})[normalize(value)] || null;
var canonicalOpportunityTypeId = (value) => ({
  internship: "internship",
  estagio: "internship",
  trainee: "trainee",
  firstjob: "first_job",
  "first job": "first_job",
  "first emprego": "first_job",
  "primeiro emprego": "first_job",
  first_job: "first_job",
  clt: "first_job",
  employment: "first_job"
})[normalize(value)] || null;
var canonicalCompetencyId = (value) => {
  const n = normalize(value);
  if (!n) return null;
  const aliases = [
    [/\bexcel\b/, "excel"],
    [/\bpower bi\b/, "power_bi"],
    [/\bjavascript\b|\bjs\b/, "javascript"],
    [/\btypescript\b/, "typescript"],
    [/\breact native\b/, "react_native"],
    [/\breact\b/, "react"],
    [/\bjava\b/, "java"],
    [/\bpython\b/, "python"],
    [/\bsql\b/, "sql"],
    [/\bcomunicacao\b/, "communication"]
  ];
  return `skill:${aliases.find(([regex]) => regex.test(n))?.[1] || n.replace(/ /g, "_")}`;
};
var normalizeTaxonomyText = normalize;

// src/utils/salary.ts
var parseSalaryRange = (input) => {
  if (typeof input !== "string" || /combinar|informad|aux[ií]lio$/i.test(input.trim())) return null;
  const matches = input.match(/\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d{3,}(?:[,.]\d{2})?/g);
  if (!matches) return null;
  const values = matches.map(
    (value) => Number(
      value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value.replace(/\.(?=\d{3}(?:\D|$))/g, "")
    )
  ).filter((value) => value > 0 && value < 1e6);
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
};

// src/utils/matchScore.ts
var matchDataCoverageLabel = (value) => `Dados: ${Math.max(0, Math.min(100, Number.isFinite(value) ? Math.round(value) : 0))}%`;
var computeMatchScore = (job, p) => {
  const reasons = [];
  const missingData = [];
  const breakdown = [];
  const add = (dimension, weight2, available, ratio, reason, missing) => {
    if (!available) {
      missingData.push(missing);
      return;
    }
    breakdown.push({ dimension, weight: weight2, matched: ratio * weight2 });
    if (ratio > 0 && reason) reasons.push(reason);
  };
  const profileAreas = [p.areaId, p.area, ...p.areaIds || [], ...p.areas || []].map(canonicalAreaId).filter(Boolean);
  const jobAreas = [job.areaId, job.area, ...job.areaIds || []].map(canonicalAreaId).filter(Boolean);
  add(
    "area",
    25,
    !!profileAreas.length && !!jobAreas.length,
    jobAreas.some((id) => profileAreas.includes(id)) ? 1 : 0,
    "\xC1rea profissional compat\xEDvel",
    !profileAreas.length ? "\xC1rea do perfil" : "\xC1rea da vaga"
  );
  const required = job.requiredSkills?.length ? job.requiredSkills : job.skills || [];
  const skills = (p.skills || []).map(canonicalCompetencyId);
  const matchedSkills = required.filter((skill) => skills.includes(canonicalCompetencyId(skill)));
  const missingRequiredSkills = required.filter((skill) => !matchedSkills.includes(skill));
  add(
    "skills",
    25,
    !!required.length && !!skills.length,
    matchedSkills.length / Math.max(1, required.length),
    "Compet\xEAncias declaradas compat\xEDveis",
    !skills.length ? "Compet\xEAncias do perfil" : "Requisitos da vaga"
  );
  const mode = canonicalWorkModeId(job.workModeId || job.workMode || job.type);
  const preferred = (p.preferredModes || p.preferredModeIds || []).map(canonicalWorkModeId);
  add(
    "work_mode",
    20,
    !!mode && !!preferred.length,
    preferred.includes(mode) ? 1 : 0,
    "Modalidade de trabalho compat\xEDvel",
    "Modalidade do perfil ou da vaga"
  );
  const objectives = [...p.opportunityTypes || [], p.opportunityType].map(canonicalOpportunityTypeId).filter(Boolean);
  const objective = canonicalOpportunityTypeId(job.contractTypeId || job.contractType);
  add(
    "opportunity",
    15,
    !!objective && !!objectives.length,
    objectives.includes(objective) ? 1 : 0,
    "Vaga alinhada aos seus objetivos",
    "Objetivo do perfil ou contrato da vaga"
  );
  const location = normalizeTaxonomyText(job.location);
  const city = normalizeTaxonomyText(job.city || job.location?.split(",")[0]);
  const state = normalizeTaxonomyText(job.state || job.location?.split(",")[1]);
  const pCity = normalizeTaxonomyText(p.preferredCity || p.preferredLocation);
  const pState = normalizeTaxonomyText(p.preferredState);
  const remote = mode === "remote" || location === "remoto";
  add(
    "location",
    15,
    !!pCity && !!(city || remote),
    remote ? 1 : city === pCity ? 1 : state && state === pState ? 0.5 : p.willingToRelocate ? 0.5 : 0,
    remote ? "Vaga remota dispon\xEDvel" : "Cidade ou regi\xE3o compat\xEDvel",
    "Localiza\xE7\xE3o do perfil ou da vaga"
  );
  const weight = breakdown.reduce((sum, item) => sum + item.weight, 0);
  let score = weight ? breakdown.reduce((sum, item) => sum + item.matched, 0) / weight * 100 : 0;
  const salary = job.salaryDisclosed !== false && (job.salaryMin ? { min: job.salaryMin, max: job.salaryMax || job.salaryMin } : parseSalaryRange(job.salary));
  if (!salary) missingData.push("Faixa salarial da vaga");
  else if (p.preferredMinSalary && salary.max < p.preferredMinSalary && weight) score -= 5;
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    confidence: weight >= 75 ? "high" : weight >= 45 ? "medium" : "low",
    dataCompleteness: weight,
    reasons,
    missingData,
    matchedSkills,
    missingRequiredSkills,
    breakdown
  };
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  computeMatchScore,
  matchDataCoverageLabel
});
