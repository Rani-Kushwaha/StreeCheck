import symptomsData from '../data/symptoms_questions.json';

/**
 * Phase 0: Baseline Risk Modifier (BRM)
 * Calculates baseline risk points from patient demographic & history profile.
 */
export function calculateBaselineRiskModifier(profile = {}) {
  let score = 0;
  const factors = [];

  const familyHistory = String(profile.familyHistory || '').toLowerCase();
  if (
    familyHistory === 'yes' ||
    familyHistory.includes('mother') ||
    familyHistory.includes('sister') ||
    familyHistory.includes('daughter')
  ) {
    score += 3;
    factors.push({ label: 'Family history of breast cancer', points: 3 });
  }

  const age = Number(profile.age);
  if (!Number.isNaN(age) && age > 40) {
    score += 2;
    factors.push({ label: 'Age > 40 years', points: 2 });
  }

  if (profile.breastfeedingHistory === 'no' || profile.breastfeedingHistory === false) {
    score += 1;
    factors.push({ label: 'No breastfeeding history', points: 1 });
  }

  if (
    profile.hormonalContraceptives === 'yes' ||
    profile.hormonalContraceptives === '>5 years' ||
    profile.hormonalContraceptives === true
  ) {
    score += 1;
    factors.push({ label: 'Long-term hormonal contraceptives (>5 years)', points: 1 });
  }

  if (
    profile.firstChildbirth === 'nulliparity' ||
    profile.firstChildbirth === '>30' ||
    profile.nulliparityOrLateFirstBirth === true
  ) {
    score += 1;
    factors.push({ label: 'Nulliparity or first childbirth > 30', points: 1 });
  }

  const smoking = String(profile.smokingHistory || '').toLowerCase();
  if (smoking === 'current' || smoking === 'former' || smoking === 'yes') {
    score += 1;
    factors.push({ label: 'Smoking history', points: 1 });
  }

  return { score, factors };
}

/**
 * Phased Symptom Score
 * Sums "Yes" answers per phase and applies dynamic clinical multipliers.
 */
export function calculatePhasedSymptomScore(answers = {}) {
  const phaseRaw = { 1: 0, 2: 0, 3: 0 };
  const phaseHasYes = { 1: false, 2: false, 3: false };
  const phaseHasHighRisk = { 1: false, 2: false, 3: false };
  const yesSymptoms = [];

  for (const group of symptomsData) {
    const phase = group.phase;
    for (const opt of group.options) {
      if (answers[opt.label] === 'Yes') {
        phaseRaw[phase] += opt.weight;
        phaseHasYes[phase] = true;
        if (opt.weight >= 3 || opt.relevance === 'H') {
          phaseHasHighRisk[phase] = true;
        }
        yesSymptoms.push({
          category: group.category,
          phase,
          label: opt.label,
          converted_name: opt.converted_name || opt.label,
          weight: opt.weight,
          relevance: opt.relevance,
        });
      }
    }
  }

  const phase1Multiplier = phaseHasHighRisk[1] ? 1.5 : 1.0;
  const phase2Multiplier = phaseHasHighRisk[1] ? 1.5 : phaseHasYes[2] ? 1.1 : 1.0;
  const phase3Multiplier =
    phaseHasHighRisk[1] || phaseHasHighRisk[2] ? 1.5 : phaseHasYes[3] ? 1.1 : 1.0;

  const phase1Weighted = Number((phaseRaw[1] * phase1Multiplier).toFixed(2));
  const phase2Weighted = Number((phaseRaw[2] * phase2Multiplier).toFixed(2));
  const phase3Weighted = Number((phaseRaw[3] * phase3Multiplier).toFixed(2));

  return {
    phaseRaw,
    phaseHasYes,
    phaseHasHighRisk,
    multipliers: {
      1: phase1Multiplier,
      2: phase2Multiplier,
      3: phase3Multiplier,
    },
    phaseWeighted: {
      1: phase1Weighted,
      2: phase2Weighted,
      3: phase3Weighted,
    },
    symptomScoreTotal: Number((phase1Weighted + phase2Weighted + phase3Weighted).toFixed(2)),
    yesSymptoms,
  };
}

/**
 * Clinical Escalation Overrides
 * Forces Urgent regardless of score if any critical pattern triggers.
 */
export function checkEscalationOverrides(answers = {}) {
  const triggeredRules = [];

  // 1. Metastatic Pattern Alert: Any Phase 1 (Breast) "Yes" AND any Phase 3 (Systemic) "Yes"
  let hasPhase1Yes = false;
  let hasPhase3Yes = false;
  for (const group of symptomsData) {
    for (const opt of group.options) {
      if (answers[opt.label] === 'Yes') {
        if (group.phase === 1) hasPhase1Yes = true;
        if (group.phase === 3) hasPhase3Yes = true;
      }
    }
  }
  if (hasPhase1Yes && hasPhase3Yes) {
    triggeredRules.push({
      id: 'metastatic_pattern',
      title: 'Metastatic Pattern Alert',
      description: 'Primary breast symptom combined with systemic (Phase 3) symptom.',
    });
  }

  // 2. Classic Malignancy Triad: Retraction + Discharge + Dimpling all "Yes" on same breast
  const checkTriad = (side) => {
    const prefix = `Symptoms on ${side} Breast – `;
    const retraction = answers[`${prefix}Nipple Retraction / Inversion`] === 'Yes';
    const discharge = answers[`${prefix}Nipple Discharge`] === 'Yes';
    const dimpling = answers[`${prefix}Skin Dimpling`] === 'Yes';
    return retraction && discharge && dimpling;
  };
  if (checkTriad('Left') || checkTriad('Right')) {
    triggeredRules.push({
      id: 'malignancy_triad',
      title: 'Classic Malignancy Triad',
      description: 'Nipple retraction, nipple discharge, and skin dimpling present on the same breast.',
    });
  }

  // 3. Ulcerative / Open Skin Lesion Alert
  const ulcerKeys = [
    'Symptoms on Left Breast – Ulcer / Open Sore',
    'Symptoms on Right Breast – Ulcer / Open Sore',
    'Symptoms on Neck – Bleeding',
    'Symptoms on Neck – Ulcer / Open Sore',
    'Symptoms on Neck – Wound',
  ];
  const hasUlcer = ulcerKeys.some((key) => answers[key] === 'Yes');
  if (hasUlcer) {
    triggeredRules.push({
      id: 'ulcerative_lesion',
      title: 'Ulcerative / Open Skin Lesion Alert',
      description: 'Open sore, ulcer, or bleeding lesion reported on breast or neck.',
    });
  }

  return {
    triggered: triggeredRules.length > 0,
    rules: triggeredRules,
  };
}

/**
 * Full Clinical Risk Analysis
 */
export function calculateClinicalRiskAnalysis(profile = {}, answers = {}) {
  const brm = calculateBaselineRiskModifier(profile);
  const phased = calculatePhasedSymptomScore(answers);
  const override = checkEscalationOverrides(answers);

  const totalScore = Number((phased.symptomScoreTotal + brm.score).toFixed(2));

  let riskTier = 'Low';
  if (override.triggered || totalScore >= 24.1) {
    riskTier = 'Urgent';
  } else if (totalScore >= 16.1) {
    riskTier = 'High';
  } else if (totalScore >= 8.1) {
    riskTier = 'Moderate';
  }

  return {
    riskTier,
    totalScore,
    brm,
    phased,
    override,
  };
}
