import { useMemo, useState } from 'react';
import symptomsData from '../data/symptoms_questions.json';
import {
  calculateBaselineRiskModifier,
  calculatePhasedSymptomScore,
  checkEscalationOverrides,
} from '../utils/assessmentEngine';

const CATEGORY_MAP = Object.fromEntries(symptomsData.map((g) => [g.category, g]));

const PRIORITY_META = {
  Low: {
    label: 'LOW PRIORITY (Low Risk)',
    badgeClass: 'cr-priority-low',
    interpretation: (score) =>
      `No high-risk breast symptom clusters identified (Total score: ${score} pts). Maintain routine preventive monitoring.`,
    action:
      'Continue routine breast self-awareness, periodic clinical screening, and age-appropriate mammography as recommended by your physician.',
  },
  Moderate: {
    label: 'MODERATE PRIORITY (Moderate Risk)',
    badgeClass: 'cr-priority-moderate',
    interpretation: (score, positiveCount) =>
      `${positiveCount} symptom(s) or elevated baseline risk factors identified (Total score: ${score} pts). Clinical correlation advised.`,
    action:
      'Schedule a targeted outpatient breast clinical exam within 2–4 weeks and review baseline risk factors with the patient.',
  },
  High: {
    label: 'HIGH PRIORITY (High Risk)',
    badgeClass: 'cr-priority-high',
    interpretation: (score, positiveCount) =>
      `Significant high-weight symptom burden detected (${positiveCount} positive finding(s), Total score: ${score} pts).`,
    action:
      'Prioritize prompt diagnostic workup (diagnostic mammography / breast ultrasound and physical examination) within 7 days.',
  },
  Urgent: {
    label: 'URGENT PRIORITY (Urgent Escalation)',
    badgeClass: 'cr-priority-urgent',
    interpretation: (score, positiveCount, overrides) =>
      overrides.length > 0
        ? `Critical clinical escalation rule triggered (${overrides.map((o) => o.title).join(', ')}). Total score: ${score} pts across ${positiveCount} positive finding(s).`
        : `Critical composite triage threshold exceeded (Total score: ${score} pts across ${positiveCount} positive finding(s)).`,
    action:
      'Immediate oncology / surgical breast clinic referral, expedited diagnostic imaging, and biopsy evaluation as clinically indicated.',
  },
};

function shortSymptomLabel(label) {
  const parts = String(label || '').split('–');
  return parts.length > 1 ? parts.slice(1).join('–').trim() : label;
}

function relevanceBadge(relevance, weight) {
  if (relevance === 'H') return { text: `High (W${weight})`, cls: 'cr-sev-high' };
  if (relevance === 'M') return { text: `Med (W${weight})`, cls: 'cr-sev-med' };
  return { text: `Low (W${weight})`, cls: 'cr-sev-low' };
}

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatProfileValue(key, profile = {}, details = {}) {
  switch (key) {
    case 'ageGroup':
      if (profile.ageGroup) return profile.ageGroup;
      if (profile.age) return `${profile.age} years`;
      if (details.age) return `${details.age} years`;
      return 'Not recorded';
    case 'familyHistory': {
      const v = String(profile.familyHistory || '').trim();
      if (!v) return 'Not recorded';
      if (v === 'no') return 'No family history reported';
      return v.replace(/^yes\s*[—-]?\s*/i, 'Yes — ');
    }
    case 'breastfeedingHistory':
      if (!profile.breastfeedingHistory) return 'Not recorded';
      return profile.breastfeedingHistory === 'yes' ? 'Yes (History of breastfeeding)' : 'Never breastfed / N/A';
    case 'hormonalContraceptives':
      if (!profile.hormonalContraceptives) return 'Not recorded';
      return profile.hormonalContraceptives === 'yes' ? 'Yes (>5 years)' : 'No / ≤5 years';
    case 'firstChildbirth':
      if (!profile.firstChildbirth) return 'Not recorded';
      if (profile.firstChildbirth === 'nulliparity') return 'No childbirth (Nulliparity)';
      if (profile.firstChildbirth === '>30') return 'First childbirth > 30 years';
      if (profile.firstChildbirth === '<30') return 'First childbirth < 30 years';
      return profile.firstChildbirth;
    case 'smokingHistory':
      if (!profile.smokingHistory) return 'Not recorded';
      if (profile.smokingHistory === 'current') return 'Current smoker';
      if (profile.smokingHistory === 'former') return 'Former smoker';
      return 'Never smoked';
    default:
      return 'Not recorded';
  }
}

function SymptomDomainCard({ title, categoryKey, positiveSet, showPositiveOnly }) {
  const group = CATEGORY_MAP[categoryKey];
  if (!group) return null;

  const positiveCount = group.options.filter((opt) => positiveSet.has(opt.label)).length;
  const visibleOptions = showPositiveOnly
    ? group.options.filter((opt) => positiveSet.has(opt.label))
    : group.options;

  return (
    <div className="cr-domain-card">
      <div className="cr-domain-head">
        <strong>{title}</strong>
        <span className={`cr-count-pill ${positiveCount > 0 ? 'cr-count-pos' : ''}`}>
          {positiveCount} Positive
        </span>
      </div>
      {visibleOptions.length === 0 ? (
        <div className="cr-empty-domain">No positive findings in this territory.</div>
      ) : (
        <ul className="cr-symptom-rows">
          {visibleOptions.map((opt) => {
            const isYes = positiveSet.has(opt.label);
            const sev = relevanceBadge(opt.relevance, opt.weight);
            return (
              <li key={opt.label} className={`cr-symptom-row ${isYes ? 'is-positive' : ''}`}>
                <span className="cr-symptom-name">
                  <span className="cr-dot" aria-hidden="true" />
                  {shortSymptomLabel(opt.label)}
                </span>
                <span className="cr-symptom-tags">
                  <span className={`cr-sev-pill ${sev.cls}`}>{sev.text}</span>
                  <span className={`cr-yn-pill ${isYes ? 'yes' : 'no'}`}>
                    {isYes ? 'Yes' : 'No'}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function ClinicalRecordModal({
  assessment,
  doctorNotes,
  setDoctorNotes,
  saving,
  onSaveStatus,
  onClose,
}) {
  const [showPositiveOnly, setShowPositiveOnly] = useState(false);

  const computed = useMemo(() => {
    const positiveSet = new Set();
    const answerMap = {};
    for (const ans of assessment.answers || []) {
      if (ans.answer !== false) {
        const key = ans.questionId || ans.questionText;
        if (key) {
          positiveSet.add(key);
          answerMap[key] = 'Yes';
        }
      }
    }

    const phased = calculatePhasedSymptomScore(answerMap);
    const fallbackOverrides = checkEscalationOverrides(answerMap);
    const storedBreakdown = assessment.phaseBreakdown || {};
    const hasStoredBreakdown =
      typeof storedBreakdown.phase1Weighted === 'number' &&
      (storedBreakdown.phase1Weighted > 0 ||
        storedBreakdown.phase2Weighted > 0 ||
        storedBreakdown.phase3Weighted > 0 ||
        storedBreakdown.brmScore > 0);

    const brmResult = calculateBaselineRiskModifier(assessment.baselineProfile || {});
    const brmScore =
      typeof storedBreakdown.brmScore === 'number' && storedBreakdown.brmScore > 0
        ? storedBreakdown.brmScore
        : brmResult.score > 0
          ? brmResult.score
          : Math.max(0, Number(((assessment.riskScore || 0) - phased.symptomScoreTotal).toFixed(2)));

    const phase1Mult = hasStoredBreakdown ? storedBreakdown.phase1Multiplier : phased.multipliers[1];
    const phase2Mult = hasStoredBreakdown ? storedBreakdown.phase2Multiplier : phased.multipliers[2];
    const phase3Mult = hasStoredBreakdown ? storedBreakdown.phase3Multiplier : phased.multipliers[3];

    const phase1Pts = hasStoredBreakdown ? storedBreakdown.phase1Weighted : phased.phaseWeighted[1];
    const phase2Pts = hasStoredBreakdown ? storedBreakdown.phase2Weighted : phased.phaseWeighted[2];
    const phase3Pts = hasStoredBreakdown ? storedBreakdown.phase3Weighted : phased.phaseWeighted[3];

    const overrides =
      Array.isArray(storedBreakdown.overrides) && storedBreakdown.overrides.length > 0
        ? storedBreakdown.overrides
        : fallbackOverrides.rules;

    const totalScore = Number((assessment.riskScore ?? (brmScore + phase1Pts + phase2Pts + phase3Pts)).toFixed(2));
    const phase3PositiveCount = ['Respiratory Symptoms', 'CNS Symptoms', 'Under Muscular Skeleton'].reduce(
      (sum, cat) =>
        sum + (CATEGORY_MAP[cat]?.options.filter((opt) => positiveSet.has(opt.label)).length || 0),
      0
    );

    return {
      positiveSet,
      positiveCount: positiveSet.size,
      brmScore,
      brmFactors: brmResult.factors,
      phase1Mult,
      phase2Mult,
      phase3Mult,
      phase1Pts,
      phase2Pts,
      phase3Pts,
      overrides,
      totalScore,
      phase3PositiveCount,
    };
  }, [assessment]);

  const tier = assessment.riskLevel || 'Low';
  const meta = PRIORITY_META[tier] || PRIORITY_META.Low;
  const details = assessment.patientDetails || {};
  const profile = assessment.baselineProfile || {};
  const displayName = details.patientName || assessment.patient?.name || 'Patient';
  const displayAge = details.age || assessment.patient?.age || profile.age;
  const displayPhone = details.phone || assessment.patient?.phone;
  const sideLabel = (assessment.selectedSide || 'both').toUpperCase();
  const totalQuestions = symptomsData.reduce((sum, g) => sum + g.options.length, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal-card cr-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="cr-header">
          <div>
            <div className="cr-badges-row">
              <span className="cr-tag-record">CLINICAL RECORD</span>
              <span className="cr-tag-protocol">AI Phased Triage Intake</span>
              <span className={`status-badge status-${assessment.status}`}>
                {assessment.status === 'update_requested' ? 'Update Requested' : assessment.status}
              </span>
            </div>
            <h2 className="cr-title">Patient-Reported Breast Health &amp; Risk Triage Intake</h2>
            <p className="cr-meta-line">
              Patient: <strong>{displayName}</strong>
              {displayAge ? ` (Age ${displayAge})` : ''}
              {details.gender ? ` • ${details.gender}` : ''}
              {' • '}ID: <strong>{details.subjectId || assessment._id.slice(-8)}</strong>
              {details.institutionName ? ` • Institution: ${details.institutionName}` : ''}
              {' • '}Protocol: <strong>Clinical Oncology Triage Algorithm</strong>
            </p>
          </div>
          <div className="cr-header-right">
            <div className="cr-date-block">
              <span className="cr-micro-label">DATE SUBMITTED</span>
              <strong>{formatDateTime(assessment.createdAt)}</strong>
            </div>
            <div className="cr-header-actions no-print">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                Print / PDF
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>

        {/* Triage Summary Box */}
        <div className="cr-summary-panel">
          <div className="cr-summary-top">
            <div>
              <div className="cr-micro-label">AI CARE PRIORITY &amp; RISK CLASSIFICATION</div>
              <div className="cr-priority-line">
                <span className={`cr-priority-pill ${meta.badgeClass}`}>{meta.label}</span>
                <span className="cr-composite-score">
                  Total Composite Score: <strong>{computed.totalScore} pts</strong>
                </span>
              </div>
            </div>

            <div className="cr-phase-boxes">
              <div className="cr-phase-box">
                <span className="cr-micro-label">Phase 0 BRM</span>
                <strong>+{computed.brmScore} pts</strong>
              </div>
              <div className="cr-phase-box">
                <span className="cr-micro-label">Phase 1 (×{computed.phase1Mult})</span>
                <strong>{computed.phase1Pts} pts</strong>
              </div>
              <div className="cr-phase-box">
                <span className="cr-micro-label">Phase 2 (×{computed.phase2Mult})</span>
                <strong>{computed.phase2Pts} pts</strong>
              </div>
              <div className="cr-phase-box">
                <span className="cr-micro-label">Phase 3 (×{computed.phase3Mult})</span>
                <strong>{computed.phase3Pts} pts</strong>
              </div>
            </div>
          </div>

          {computed.overrides.length > 0 && (
            <div className="cr-override-alert">
              <strong>Clinical Escalation Override Triggered:</strong>{' '}
              {computed.overrides.map((rule) => `${rule.title} (${rule.description})`).join(' · ')}
            </div>
          )}

          <div className="cr-interp-grid">
            <div className="cr-interp-card">
              <div className="cr-micro-label">CLINICAL INTERPRETATION</div>
              <p>{meta.interpretation(computed.totalScore, computed.positiveCount, computed.overrides)}</p>
            </div>
            <div className="cr-interp-card">
              <div className="cr-micro-label">RECOMMENDED ACTION</div>
              <p><strong>{meta.action}</strong></p>
            </div>
          </div>
        </div>

        {/* Study Details & Consent */}
        <div className="cr-section">
          <div className="cr-section-head">
            <div className="cr-section-title">
              <span className="cr-step-dot">ID</span>
              <span>PATIENT STUDY CONTEXT &amp; INFORMED CONSENT</span>
            </div>
            <span className="cr-section-sub">
              {assessment.consent?.agreed18Plus && assessment.consent?.agreedVoluntary
                ? 'Consent Verified'
                : 'Demographics & Contact'}
            </span>
          </div>
          <div className="cr-context-grid">
            <div className="cr-kv-card">
              <span className="cr-micro-label">PATIENT CONTACT</span>
              <strong>{displayPhone || assessment.patient?.email || 'Walk-in / Tablet Intake'}</strong>
              {displayPhone && assessment.patient?.email && (
                <span className="muted-small">{assessment.patient.email}</span>
              )}
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">INSTITUTION &amp; SUBJECT ID</span>
              <strong>{details.institutionName || '—'}</strong>
              <span className="muted-small">ID: {details.subjectId || '—'}</span>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">HEIGHT / WEIGHT</span>
              <strong>
                {details.heightNotSure ? 'Not sure' : details.height ? `${details.height} cm` : '—'}
                {' / '}
                {details.weightNotSure ? 'Not sure' : details.weight ? `${details.weight} kg` : '—'}
              </strong>
            </div>
            <div className="cr-kv-card cr-consent-kv">
              <span className="cr-micro-label">PARTICIPANT CONSENT</span>
              {assessment.consent?.consentImage ? (
                <a
                  href={assessment.consent.consentImage}
                  target="_blank"
                  rel="noreferrer"
                  className="cr-consent-link"
                >
                  <img
                    src={assessment.consent.consentImage}
                    alt="Patient consent verification"
                    className="cr-consent-thumb"
                  />
                  <span>View full consent image</span>
                </a>
              ) : (
                <strong>No image attached</strong>
              )}
            </div>
          </div>
        </div>

        {/* Phase 0 */}
        <div className="cr-section">
          <div className="cr-section-head">
            <div className="cr-section-title">
              <span className="cr-step-dot">0</span>
              <span>PHASE 0: BASELINE RISK PROFILE &amp; REPRODUCTIVE CONTEXT</span>
            </div>
            <span className="cr-section-sub">6 Baseline Risk Modifier Factors</span>
          </div>
          <div className="cr-phase0-grid">
            <div className="cr-kv-card">
              <span className="cr-micro-label">PATIENT AGE / GROUP</span>
              <strong>{formatProfileValue('ageGroup', profile, details)}</strong>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">FAMILY HISTORY OF BREAST CANCER</span>
              <strong>{formatProfileValue('familyHistory', profile, details)}</strong>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">BREASTFEEDING HISTORY</span>
              <strong>{formatProfileValue('breastfeedingHistory', profile, details)}</strong>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">HORMONAL CONTRACEPTIVE USE (&gt;5 YRS)</span>
              <strong>{formatProfileValue('hormonalContraceptives', profile, details)}</strong>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">CHILDBIRTH HISTORY</span>
              <strong>{formatProfileValue('firstChildbirth', profile, details)}</strong>
            </div>
            <div className="cr-kv-card">
              <span className="cr-micro-label">SMOKING STATUS</span>
              <strong>{formatProfileValue('smokingHistory', profile, details)}</strong>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="cr-filter-bar no-print">
          <div className="muted-small">
            Showing {showPositiveOnly ? `${computed.positiveCount} positive` : `all ${totalQuestions}`} structured screening questions ({computed.positiveCount} Yes, {totalQuestions - computed.positiveCount} No)
          </div>
          <div className="cr-filter-pills">
            <button
              type="button"
              className={`btn btn-sm ${!showPositiveOnly ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setShowPositiveOnly(false)}
            >
              All Findings ({totalQuestions})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showPositiveOnly ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setShowPositiveOnly(true)}
            >
              Positive Only ({computed.positiveCount})
            </button>
          </div>
        </div>

        {/* Phase 1 */}
        <div className="cr-section">
          <div className="cr-section-head">
            <div className="cr-section-title">
              <span className="cr-step-dot">1</span>
              <span>PHASE 1: PRIMARY BREAST SCREENING FINDINGS (DIAGNOSTIC MULTIPLIER ×{computed.phase1Mult})</span>
            </div>
            <span className="cr-side-pill">Side: {sideLabel}</span>
          </div>
          <div className="cr-grid-2">
            <SymptomDomainCard
              title="Left Breast Symptoms"
              categoryKey="Symptoms on Left Breast"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
            <SymptomDomainCard
              title="Right Breast Symptoms"
              categoryKey="Symptoms on Right Breast"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
          </div>
        </div>

        {/* Phase 2 */}
        <div className="cr-section">
          <div className="cr-section-head">
            <div className="cr-section-title">
              <span className="cr-step-dot">2</span>
              <span>PHASE 2: REGIONAL SPREAD SCREENING (NECK &amp; AXILLARY LYMPH NODES)</span>
            </div>
            <span className="cr-section-sub">No hidden scroll · All territories visible</span>
          </div>
          <div className="cr-grid-3">
            <SymptomDomainCard
              title="Neck & Supraclavicular Territory"
              categoryKey="Symptoms on Neck"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
            <SymptomDomainCard
              title="Left Arm & Axillary Territory"
              categoryKey="Symptoms on Left Arm"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
            <SymptomDomainCard
              title="Right Arm & Axillary Territory"
              categoryKey="Symptoms on Right Arm"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
          </div>
        </div>

        {/* Phase 3 */}
        <div className="cr-section">
          <div className="cr-section-head">
            <div className="cr-section-title">
              <span className="cr-step-dot">3</span>
              <span>PHASE 3: SYSTEMIC &amp; DISTANT SCREENING (METASTATIC DOMAINS)</span>
            </div>
            <span className={`cr-systemic-pill ${computed.phase3PositiveCount > 0 ? 'has-pos' : ''}`}>
              {computed.phase3PositiveCount === 0
                ? 'All Systemic Domains Clean'
                : `${computed.phase3PositiveCount} Systemic Finding(s)`}
            </span>
          </div>
          <div className="cr-grid-3">
            <SymptomDomainCard
              title="Respiratory"
              categoryKey="Respiratory Symptoms"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
            <SymptomDomainCard
              title="CNS / Neurological"
              categoryKey="CNS Symptoms"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
            <SymptomDomainCard
              title="Musculoskeletal"
              categoryKey="Under Muscular Skeleton"
              positiveSet={computed.positiveSet}
              showPositiveOnly={showPositiveOnly}
            />
          </div>
        </div>

        {/* Patient Narrative */}
        <div className="cr-narrative-box">
          <div className="cr-micro-label">PATIENT NARRATIVE NOTE &amp; SESSION RECORD</div>
          <p className="cr-narrative-text">
            {assessment.additionalNotes?.trim()
              ? `"${assessment.additionalNotes}"`
              : 'No additional free-text patient narrative recorded during this intake session.'}
          </p>
        </div>

        {/* Doctor Review Actions */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveStatus('reviewed');
          }}
          className="cr-doctor-form no-print"
        >
          <label>
            Physician Clinical Notes &amp; Follow-Up Plan
            <textarea
              rows={3}
              value={doctorNotes}
              onChange={(e) => setDoctorNotes(e.target.value)}
              placeholder="Add clinical examination observations, imaging orders, or follow-up plan..."
            />
          </label>
          <div className="cr-action-bar">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Mark Intake Reviewed'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={saving}
              onClick={() => onSaveStatus('update_requested')}
            >
              Request Patient Update
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
