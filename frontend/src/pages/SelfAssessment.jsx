import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import symptomsData from '../data/symptoms_questions.json';
import { calculateClinicalRiskAnalysis } from '../utils/assessmentEngine';

const DEMO_INSTITUTIONS = [
  'IIT Indore – Charak Center for Digital Healthcare',
  'AIIMS / District Medical Hospital',
  'Community Health Screening Camp',
  'Other Clinical Partner',
];

function createDemoConsentDataUrl(name, subjectId) {
  const safeName = (name || 'Participant').replace(/[<>&"]/g, '');
  const safeSub = (subjectId || 'SUB-DEMO').replace(/[<>&"]/g, '');
  const dateStr = new Date().toLocaleDateString();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="220" viewBox="0 0 520 220">
    <rect width="520" height="220" rx="12" fill="#f8fafc" stroke="#0f766e" stroke-width="2"/>
    <rect width="520" height="44" rx="12" fill="#0f766e"/>
    <text x="20" y="28" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#ffffff">DEMO SIGNED CONSENT RECORD</text>
    <text x="20" y="76" font-family="Arial, sans-serif" font-size="13" fill="#334155">Participant: ${safeName}</text>
    <text x="20" y="100" font-family="Arial, sans-serif" font-size="13" fill="#334155">Patient ID: ${safeSub}</text>
    <text x="20" y="124" font-family="Arial, sans-serif" font-size="13" fill="#334155">Date: ${dateStr}</text>
    <text x="20" y="156" font-family="Arial, sans-serif" font-size="12" fill="#0f766e" font-weight="bold">✓ Voluntary Participation &amp; 18+ Eligibility Confirmed (Demo)</text>
    <line x1="20" y1="186" x2="220" y2="186" stroke="#94a3b8" stroke-width="1"/>
    <text x="20" y="202" font-family="Arial, sans-serif" font-size="11" fill="#64748b">Digital Demo Signature</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

export default function SelfAssessment() {
  const navigate = useNavigate();

  const [intakeStep, setIntakeStep] = useState('details'); // 'details' | 'consent' | 'assessment'
  const [patientDetails, setPatientDetails] = useState({
    patientName: '',
    subjectId: `PT-${Math.floor(100000 + Math.random() * 900000)}`,
    institutionName: '',
    age: '',
    gender: 'Female',
    phone: '',
    height: '',
    heightNotSure: false,
    weight: '',
    weightNotSure: false,
  });
  const firstName = patientDetails.patientName.trim().split(' ')[0] || 'Patient';
  const [consent, setConsent] = useState({
    agreed18Plus: false,
    agreedVoluntary: false,
    consentImage: '',
  });
  const [showDemoForm, setShowDemoForm] = useState(true);
  const [completedAnalysis, setCompletedAnalysis] = useState(null);

  const [phase, setPhase] = useState('p0_age');
  const [profile, setProfile] = useState({
    ageGroup: '',
    age: '',
    breastfeedingHistory: '',
    hormonalContraceptives: '',
    firstChildbirth: '',
    familyHistory: '',
    smokingHistory: '',
  });
  const [selectedSide, setSelectedSide] = useState('both');
  const [collectedResponses, setCollectedResponses] = useState({});
  const [activeCategory, setActiveCategory] = useState(null);
  const [tempSelections, setTempSelections] = useState({});
  const [suggestions, setSuggestions] = useState([
    '< 30 years',
    '30–40 years',
    '41–50 years',
    '> 50 years',
  ]);
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [messages, setMessages] = useState([
    {
      id: 'p0-age',
      sender: 'bot',
      text: `Hello ${firstName}! Let's begin your clinical screening.\n\nPhase 0 · Risk Profile Intake\nWhat is your current age group?`,
      type: 'text',
    },
  ]);

  const scrollRef = useRef(null);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, suggestions]);

  const addBotMessage = (text, type = 'text', extra = {}) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'bot',
        text,
        type,
        ...extra,
      },
    ]);
  };

  const addUserMessage = (text) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'user',
        text,
      },
    ]);
  };

  const startChecklist = (categoryMatch, nextPhase) => {
    const category = symptomsData.find((c) =>
      c.category.toLowerCase().includes(categoryMatch.toLowerCase())
    );
    if (!category) return false;

    setPhase(nextPhase);
    setActiveCategory(category);
    const init = {};
    category.options.forEach((opt) => {
      init[opt.label] = false;
    });
    setTempSelections(init);

    addBotMessage(
      `Please select any symptoms that apply for ${category.category}:`,
      'checklist',
      { category, submitted: false }
    );
    setSuggestions(['Submit Selection', 'None of these apply']);
    return true;
  };

  const finalizeReport = async (finalResponses, finalProfile) => {
    setPhase('p4_report');
    setSuggestions([]);
    const analysis = calculateClinicalRiskAnalysis(finalProfile, finalResponses);

    addBotMessage('Generating your clinical risk stratification...', 'text');
    setSubmitting(true);
    setSubmitError('');

    try {
      const formattedAnswers = analysis.phased.yesSymptoms.map((item) => ({
        category: item.category,
        questionId: item.label,
        questionText: item.converted_name,
        answer: true,
        weight: item.weight,
        relevance: item.relevance,
      }));

      const { data } = await api.post('/assessments', {
        answers: formattedAnswers,
        additionalNotes: '',
        patientDetails: {
          patientName: patientDetails.patientName,
          subjectId: patientDetails.subjectId,
          institutionName: patientDetails.institutionName,
          age: Number(patientDetails.age) || undefined,
          gender: patientDetails.gender || 'Female',
          phone: patientDetails.phone || '',
          heightNotSure: patientDetails.heightNotSure,
          height: patientDetails.heightNotSure ? undefined : Number(patientDetails.height) || undefined,
          weightNotSure: patientDetails.weightNotSure,
          weight: patientDetails.weightNotSure ? undefined : Number(patientDetails.weight) || undefined,
        },
        consent,
        baselineProfile: finalProfile,
        selectedSide,
        phaseBreakdown: {
          brmScore: analysis.brm.score,
          phase1Raw: analysis.phased.phaseRaw[1],
          phase1Multiplier: analysis.phased.multipliers[1],
          phase1Weighted: analysis.phased.phaseWeighted[1],
          phase2Raw: analysis.phased.phaseRaw[2],
          phase2Multiplier: analysis.phased.multipliers[2],
          phase2Weighted: analysis.phased.phaseWeighted[2],
          phase3Raw: analysis.phased.phaseRaw[3],
          phase3Multiplier: analysis.phased.multipliers[3],
          phase3Weighted: analysis.phased.phaseWeighted[3],
          overrides: analysis.override.rules,
        },
        riskScore: analysis.totalScore,
        riskLevel: analysis.riskTier,
      });

      setCompletedAnalysis(analysis);
      try {
        localStorage.setItem('streecheck_last_sync', String(Date.now()));
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('streecheck_assessments');
          ch.postMessage({ type: 'new_assessment', id: data._id });
          ch.close();
        }
      } catch {
        // Ignore storage/broadcast errors in restricted contexts
      }
      addBotMessage('Your assessment has been saved to the Doctor Workstation.', 'risk_report', {
        riskResult: analysis,
        reportStatus: data.status,
      });
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to save assessment to server.');
      setCompletedAnalysis(analysis);
      addBotMessage(
        'Here is your clinical risk analysis (note: saving to server failed).',
        'risk_report',
        { riskResult: analysis }
      );
    } finally {
      setSubmitting(false);
    }
  };

  const askSystemicCheck = () => {
    setPhase('p3_check');
    addBotMessage(
      'Phase 3: Systemic Screening\nAre you experiencing any general symptoms such as breathing difficulty, persistent headaches, dizziness, or unexplained back/joint pain?'
    );
    setSuggestions(['Yes, screen systemic symptoms', 'No systemic symptoms']);
  };

  const submitCurrentChecklist = (isNone = false) => {
    if (!activeCategory) return;

    setMessages((prev) =>
      prev.map((m) => (m.type === 'checklist' && !m.submitted ? { ...m, submitted: true } : m))
    );

    const updated = { ...collectedResponses };
    const selectedNames = [];

    activeCategory.options.forEach((opt) => {
      const isSelected = !isNone && Boolean(tempSelections[opt.label]);
      updated[opt.label] = isSelected ? 'Yes' : 'No';
      if (isSelected) {
        const shortName = opt.label.includes('–') ? opt.label.split('–')[1].trim() : opt.label;
        selectedNames.push(shortName);
      }
    });

    setCollectedResponses(updated);
    setActiveCategory(null);
    addUserMessage(selectedNames.length > 0 ? selectedNames.join(', ') : 'None of these apply');

    if (phase === 'p1_left') {
      if (selectedSide === 'both') {
        startChecklist('Symptoms on Right Breast', 'p1_right');
      } else {
        startChecklist('Symptoms on Neck', 'p2_neck');
      }
    } else if (phase === 'p1_right') {
      startChecklist('Symptoms on Neck', 'p2_neck');
    } else if (phase === 'p2_neck') {
      if (selectedSide === 'right') {
        startChecklist('Symptoms on Right Arm', 'p2_right_arm');
      } else {
        startChecklist('Symptoms on Left Arm', 'p2_left_arm');
      }
    } else if (phase === 'p2_left_arm') {
      if (selectedSide === 'both' || selectedSide === 'none') {
        startChecklist('Symptoms on Right Arm', 'p2_right_arm');
      } else {
        askSystemicCheck();
      }
    } else if (phase === 'p2_right_arm') {
      askSystemicCheck();
    } else if (phase === 'p3_resp') {
      startChecklist('CNS Symptoms', 'p3_cns');
    } else if (phase === 'p3_cns') {
      startChecklist('Under Muscular Skeleton', 'p3_muscular');
    } else if (phase === 'p3_muscular') {
      finalizeReport(updated, profile);
    }
  };

  const handleUserResponse = (text) => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;

    if (activeCategory) {
      submitCurrentChecklist(trimmed.toLowerCase().includes('none'));
      return;
    }

    addUserMessage(trimmed);
    setInput('');
    const lower = trimmed.toLowerCase();

    if (phase === 'p0_age') {
      let ageVal = 35;
      if (lower.includes('< 30')) ageVal = 25;
      else if (lower.includes('30–40') || lower.includes('30-40')) ageVal = 35;
      else if (lower.includes('41–50') || lower.includes('41-50')) ageVal = 45;
      else if (lower.includes('> 50')) ageVal = 55;
      else if (!Number.isNaN(Number(trimmed))) ageVal = Number(trimmed);

      setProfile((p) => ({ ...p, age: ageVal, ageGroup: trimmed }));
      setPhase('p0_family');
      addBotMessage('Do you have a family history of breast cancer (mother, sister, or daughter)?');
      setSuggestions(['No', 'Yes — Mother', 'Yes — Sister', 'Yes — Daughter']);
    } else if (phase === 'p0_family') {
      setProfile((p) => ({ ...p, familyHistory: lower }));
      setPhase('p0_breastfeeding');
      addBotMessage('Have you had a history of breastfeeding?');
      setSuggestions(['Yes', 'No']);
    } else if (phase === 'p0_breastfeeding') {
      setProfile((p) => ({ ...p, breastfeedingHistory: lower.includes('yes') ? 'yes' : 'no' }));
      setPhase('p0_contraceptives');
      addBotMessage('Have you used hormonal contraceptives for more than 5 years?');
      setSuggestions(['No', 'Yes (>5 years)']);
    } else if (phase === 'p0_contraceptives') {
      setProfile((p) => ({
        ...p,
        hormonalContraceptives: lower.includes('yes') ? 'yes' : 'no',
      }));
      setPhase('p0_childbirth');
      addBotMessage('What is your childbirth history?');
      setSuggestions(['First child < 30', 'First child > 30', 'No childbirth']);
    } else if (phase === 'p0_childbirth') {
      let cb = '<30';
      if (lower.includes('> 30')) cb = '>30';
      else if (lower.includes('no')) cb = 'nulliparity';
      setProfile((p) => ({ ...p, firstChildbirth: cb }));
      setPhase('p0_smoking');
      addBotMessage('What is your smoking history?');
      setSuggestions(['Never', 'Former Smoker', 'Current Smoker']);
    } else if (phase === 'p0_smoking') {
      let sm = 'no';
      if (lower.includes('current')) sm = 'current';
      else if (lower.includes('former')) sm = 'former';
      setProfile((p) => ({ ...p, smokingHistory: sm }));
      setPhase('p1_side');
      addBotMessage(
        'Phase 1: Primary Breast Screening\nWhich side are you experiencing breast symptoms on (or would you like to screen)?'
      );
      setSuggestions(['Left Breast', 'Right Breast', 'Both Breasts', 'No Breast Symptoms']);
    } else if (phase === 'p1_side') {
      if (lower.includes('left')) {
        setSelectedSide('left');
        startChecklist('Symptoms on Left Breast', 'p1_left');
      } else if (lower.includes('right')) {
        setSelectedSide('right');
        startChecklist('Symptoms on Right Breast', 'p1_right');
      } else if (lower.includes('both')) {
        setSelectedSide('both');
        startChecklist('Symptoms on Left Breast', 'p1_left');
      } else {
        setSelectedSide('none');
        startChecklist('Symptoms on Neck', 'p2_neck');
      }
    } else if (phase === 'p3_check') {
      if (lower.includes('yes')) {
        startChecklist('Respiratory Symptoms', 'p3_resp');
      } else {
        finalizeReport(collectedResponses, profile);
      }
    }
  };

  const resetChat = () => {
    setPhase('p0_age');
    setCompletedAnalysis(null);
    setProfile({
      ageGroup: '',
      age: '',
      breastfeedingHistory: '',
      hormonalContraceptives: '',
      firstChildbirth: '',
      familyHistory: '',
      smokingHistory: '',
    });
    setSelectedSide('both');
    setCollectedResponses({});
    setActiveCategory(null);
    setTempSelections({});
    setSubmitError('');
    setSuggestions(['< 30 years', '30–40 years', '41–50 years', '> 50 years']);
    setMessages([
      {
        id: 'p0-age',
        sender: 'bot',
        text: `Hello ${firstName}! Let's begin your clinical screening.\n\nPhase 0 · Risk Profile Intake\nWhat is your current age group?`,
        type: 'text',
      },
    ]);
  };

  const startNextPatient = () => {
    setPatientDetails({
      patientName: '',
      subjectId: `PT-${Math.floor(100000 + Math.random() * 900000)}`,
      institutionName: patientDetails.institutionName,
      age: '',
      gender: 'Female',
      phone: '',
      height: '',
      heightNotSure: false,
      weight: '',
      weightNotSure: false,
    });
    setConsent({
      agreed18Plus: false,
      agreedVoluntary: false,
      consentImage: '',
    });
    setIntakeStep('details');
    resetChat();
  };

  const handleImageFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setConsent((c) => ({ ...c, consentImage: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const activePhaseNum = phase.startsWith('p0')
    ? 0
    : phase.startsWith('p1')
      ? 1
      : phase.startsWith('p2')
        ? 2
        : phase.startsWith('p3')
          ? 3
          : 4;

  return (
    <div
      className={intakeStep === 'assessment' ? 'assessment-shell-chat' : ''}
      style={{
        minHeight: intakeStep === 'assessment' ? undefined : '100vh',
        background: 'linear-gradient(180deg, #f0fdfa 0%, #f8fafc 45%, #f1f5f9 100%)',
      }}
    >
      {/* Institutional Header */}
      <header
        className="topbar"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          boxShadow: '0 1px 8px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div className="topbar-brand">
          <div className="topbar-logos">
            <img
              src="/logos/drishti-logo.png"
              alt="DRISHTI CPS Foundation"
            />
            <img
              src="/logos/charak-logo.png"
              alt="Charak Center for Digital Healthcare"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <img
              src="/logos/streecheck-app-logo.svg"
              alt="StreeCheck App Logo"
              style={{ width: '28px', height: '28px', borderRadius: '7px', flexShrink: 0 }}
            />
            <strong style={{ color: '#0f172a', letterSpacing: '-0.01em' }}>
              Stree<span style={{ color: '#0f766e' }}>Check</span>
            </strong>
            <span className="role-pill">Clinical Intake</span>
          </div>
        </div>
        <div className="topbar-actions">
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {intakeStep === 'assessment' && !completedAnalysis && (
              <button onClick={resetChat} className="btn btn-outline btn-sm">
                Restart
              </button>
            )}
            <button onClick={() => navigate('/')} className="btn btn-outline btn-sm">
              ← Back to Workstation
            </button>
          </div>
        </div>
      </header>

      <main className={intakeStep === 'assessment' ? 'assessment-main-chat' : 'assessment-main'}>
        {/* Clinical Stepper (hidden only on phones during Step 3 via CSS) */}
        <div className="assessment-banner-header" style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <h1 style={{ margin: '0 0 0.25rem', color: '#0f172a', fontSize: 'clamp(1.35rem, 4vw, 1.75rem)', fontWeight: 700, lineHeight: 1.25 }}>
            Breast Cancer Risk Assessment
          </h1>
          <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: 'clamp(0.84rem, 2.5vw, 0.94rem)' }}>
            Smart Breast Health Screening &amp; Clinical Risk Stratification
          </p>
          <div className="stepper-pill">
            {[
              { key: 'details', num: 1, label: 'Details' },
              { key: 'consent', num: 2, label: 'Consent' },
              { key: 'assessment', num: 3, label: 'Assessment' },
            ].map((s, idx) => {
              const order = { details: 0, consent: 1, assessment: 2 };
              const isDone = order[intakeStep] > idx;
              const isCurrent = order[intakeStep] === idx;
              return (
                <div key={s.key} className="stepper-item">
                  {idx > 0 && (
                    <span
                      className="stepper-line"
                      style={{
                        background: isDone || isCurrent ? '#0f766e' : '#cbd5e1',
                      }}
                    />
                  )}
                  <span
                    className="stepper-item"
                    style={{
                      fontWeight: isCurrent ? 700 : 500,
                      color: isCurrent ? '#0f766e' : isDone ? '#0d9488' : '#94a3b8',
                    }}
                  >
                    <span
                      className="stepper-circle"
                      style={{
                        background: isCurrent || isDone ? '#0f766e' : '#e2e8f0',
                        color: isCurrent || isDone ? '#ffffff' : '#64748b',
                      }}
                    >
                      {isDone ? '✓' : s.num}
                    </span>
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* STEP 1: DIFFERENTIATED PATIENT DETAILS FORM */}
        {intakeStep === 'details' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setIntakeStep('consent');
            }}
            style={{ display: 'grid', gap: '1.15rem' }}
          >
            {/* Card A: Study & Participant Identification */}
            <div
              className="card intake-card"
              style={{
                borderTop: '4px solid #0f766e',
              }}
            >
              <div style={{ marginBottom: '1rem' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: '#0f766e',
                    fontWeight: 700,
                  }}
                >
                  Section A · Identification
                </span>
                <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.15rem', color: '#0f172a' }}>
                  Participant &amp; Clinical Site Details
                </h2>
              </div>

              <div className="grid-2">
                <label>
                  <span>
                    Patient Full Name <strong style={{ color: '#dc2626' }}>*</strong>
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Himanshi Sharma"
                    value={patientDetails.patientName}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, patientName: e.target.value })
                    }
                  />
                  <span className="muted-small">Displayed on Doctor Workstation</span>
                </label>

                <label>
                  <span>
                    Patient / Subject ID <strong style={{ color: '#dc2626' }}>*</strong>
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PT-851979"
                    value={patientDetails.subjectId}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, subjectId: e.target.value })
                    }
                  />
                  <span className="muted-small">Unique screening identifier</span>
                </label>

                <label>
                  <span>
                    Age (years) <strong style={{ color: '#dc2626' }}>*</strong>
                  </span>
                  <input
                    type="number"
                    required
                    min="18"
                    max="95"
                    placeholder="e.g. 32"
                    value={patientDetails.age}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, age: e.target.value })
                    }
                  />
                  <span className="muted-small">Eligible range: 18 to 95 years</span>
                </label>

                <label>
                  <span>Phone Number (optional)</span>
                  <input
                    type="tel"
                    placeholder="e.g. 7895642684"
                    value={patientDetails.phone}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, phone: e.target.value })
                    }
                  />
                  <span className="muted-small">For follow-up contact</span>
                </label>
              </div>

              <div className="grid-2" style={{ marginTop: '1rem' }}>
                <label>
                  <span>Gender</span>
                  <select
                    value={patientDetails.gender}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, gender: e.target.value })
                    }
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label>
                  <span>
                    Institution / Screening Center <strong style={{ color: '#dc2626' }}>*</strong>
                  </span>
                  <select
                    required
                    value={patientDetails.institutionName}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, institutionName: e.target.value })
                    }
                  >
                    <option value="">Select institution...</option>
                    {DEMO_INSTITUTIONS.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Card B: Physical Measurements (with "Not sure" option ONLY on Height and Weight) */}
            <div
              className="card intake-card"
              style={{
                borderTop: '4px solid #0284c7',
              }}
            >
              <div style={{ marginBottom: '1rem' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: '#0369a1',
                    fontWeight: 700,
                  }}
                >
                  Section B · Anthropometrics
                </span>
                <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.15rem', color: '#0f172a' }}>
                  Physical Measurements
                </h2>
                <p className="muted-small" style={{ margin: '0.25rem 0 0' }}>
                  If you do not know your exact height or weight, select &ldquo;Not sure&rdquo;.
                </p>
              </div>

              <div className="grid-2">
                {/* Height */}
                <div
                  style={{
                    padding: '1rem',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem' }}>
                      Height (cms) {!patientDetails.heightNotSure && <span style={{ color: '#dc2626' }}>*</span>}
                    </strong>
                    <label
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '0.4rem',
                        fontSize: '0.82rem',
                        color: '#0369a1',
                        cursor: 'pointer',
                        margin: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={patientDetails.heightNotSure}
                        onChange={(e) =>
                          setPatientDetails({
                            ...patientDetails,
                            heightNotSure: e.target.checked,
                            height: e.target.checked ? '' : patientDetails.height,
                          })
                        }
                        style={{ accentColor: '#0f766e', margin: 0 }}
                      />
                      Not sure
                    </label>
                  </div>
                  <input
                    type="number"
                    required={!patientDetails.heightNotSure}
                    disabled={patientDetails.heightNotSure}
                    min="130"
                    max="200"
                    placeholder={patientDetails.heightNotSure ? 'Marked as Not sure' : 'e.g. 158'}
                    value={patientDetails.height}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, height: e.target.value })
                    }
                    style={{ width: '100%', background: patientDetails.heightNotSure ? '#e2e8f0' : '#ffffff' }}
                  />
                  <div className="muted-small" style={{ marginTop: '0.35rem' }}>
                    Range: 130 – 200 cms
                  </div>
                </div>

                {/* Weight */}
                <div
                  style={{
                    padding: '1rem',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem' }}>
                      Weight (kgs) {!patientDetails.weightNotSure && <span style={{ color: '#dc2626' }}>*</span>}
                    </strong>
                    <label
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '0.4rem',
                        fontSize: '0.82rem',
                        color: '#0369a1',
                        cursor: 'pointer',
                        margin: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={patientDetails.weightNotSure}
                        onChange={(e) =>
                          setPatientDetails({
                            ...patientDetails,
                            weightNotSure: e.target.checked,
                            weight: e.target.checked ? '' : patientDetails.weight,
                          })
                        }
                        style={{ accentColor: '#0f766e', margin: 0 }}
                      />
                      Not sure
                    </label>
                  </div>
                  <input
                    type="number"
                    required={!patientDetails.weightNotSure}
                    disabled={patientDetails.weightNotSure}
                    min="30"
                    max="150"
                    placeholder={patientDetails.weightNotSure ? 'Marked as Not sure' : 'e.g. 62'}
                    value={patientDetails.weight}
                    onChange={(e) =>
                      setPatientDetails({ ...patientDetails, weight: e.target.value })
                    }
                    style={{ width: '100%', background: patientDetails.weightNotSure ? '#e2e8f0' : '#ffffff' }}
                  />
                  <div className="muted-small" style={{ marginTop: '0.35rem' }}>
                    Range: 30 – 150 kgs
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" style={{ padding: '0.7rem 1.75rem' }}>
                Continue to Participant Consent →
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: PARTICIPANT CONSENT + DEMO CONSENT FORM */}
        {intakeStep === 'consent' && (
          <div
            className="card intake-card"
            style={{
              borderTop: '4px solid #0f766e',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#0f766e', fontWeight: 700 }}>
                  Step 2 · Informed Consent
                </span>
                <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.25rem', color: '#0f172a' }}>
                  Participant Consent Agreement
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDemoForm((v) => !v)}
                className="btn btn-outline btn-sm"
              >
                {showDemoForm ? 'Hide Demo Consent Form' : 'View Demo Consent Form'}
              </button>
            </div>

            {/* Demo Consent Form Document */}
            {showDemoForm && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '1.15rem 1.25rem',
                  marginBottom: '1.25rem',
                  fontSize: '0.88rem',
                  color: '#334155',
                  lineHeight: 1.6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem', marginBottom: '0.75rem' }}>
                  <strong style={{ color: '#0f766e', fontSize: '0.95rem' }}>
                    DEMO PARTICIPANT INFORMATION &amp; CONSENT FORM
                  </strong>
                  <span style={{ fontSize: '0.75rem', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>
                    Sample Document
                  </span>
                </div>
                <p style={{ margin: '0 0 0.5rem' }}>
                  <strong>Study Title:</strong> StreeCheck Early Breast Health Screening &amp; Clinical Triage
                </p>
                <p style={{ margin: '0 0 0.5rem' }}>
                  <strong>Purpose:</strong> You are invited to participate in a clinical breast health risk assessment designed to prioritize timely medical review based on self-reported symptoms and baseline risk factors.
                </p>
                <p style={{ margin: '0 0 0.5rem' }}>
                  <strong>Confidentiality &amp; Voluntary Participation:</strong> All personal details, clinical responses, and consent photographs are kept strictly confidential and shared only with your reviewing physician. Your participation is completely voluntary, and you may withdraw at any time without affecting your medical care.
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Declaration:</strong> I confirm that I have read and understood the participant information sheet, had the opportunity to ask questions, and voluntarily consent to participate in this screening.
                </p>
              </div>
            )}

            {/* Required Consent Checkboxes */}
            <div style={{ display: 'grid', gap: '0.7rem', marginBottom: '1.25rem' }}>
              <label
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  background: consent.agreed18Plus ? '#f0fdfa' : '#ffffff',
                  border: consent.agreed18Plus ? '1px solid #0f766e' : '1px solid #e2e8f0',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  margin: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={consent.agreed18Plus}
                  onChange={(e) => setConsent({ ...consent, agreed18Plus: e.target.checked })}
                  style={{ width: '17px', height: '17px', accentColor: '#0f766e', margin: 0 }}
                />
                <span style={{ fontWeight: 500, color: '#0f172a' }}>
                  I confirm that I am <strong>18 years of age or older</strong>.
                </span>
              </label>

              <label
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  background: consent.agreedVoluntary ? '#f0fdfa' : '#ffffff',
                  border: consent.agreedVoluntary ? '1px solid #0f766e' : '1px solid #e2e8f0',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  margin: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={consent.agreedVoluntary}
                  onChange={(e) => setConsent({ ...consent, agreedVoluntary: e.target.checked })}
                  style={{ width: '17px', height: '17px', accentColor: '#0f766e', margin: 0 }}
                />
                <span style={{ fontWeight: 500, color: '#0f172a' }}>
                  The information needed for this study is being provided <strong>voluntarily</strong>.
                </span>
              </label>
            </div>

            {/* Consent Photo / Image Upload */}
            <div
              style={{
                border: '1.5px dashed #cbd5e1',
                borderRadius: '12px',
                padding: '1.25rem',
                marginBottom: '1.5rem',
                background: '#f8fafc',
                textAlign: 'center',
              }}
            >
              <strong style={{ display: 'block', marginBottom: '0.35rem', color: '#0f172a' }}>
                Consent Verification Image / Photo <span style={{ color: '#dc2626' }}>*</span>
              </strong>
              <p className="muted-small" style={{ margin: '0 0 1rem' }}>
                Capture a live photo, upload a signed consent image, or attach a demo consent record.
              </p>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <label className="btn btn-primary" style={{ flexDirection: 'row', cursor: 'pointer', margin: 0 }}>
                  Take Photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageFile(e.target.files?.[0])}
                  />
                </label>

                <label className="btn btn-outline" style={{ flexDirection: 'row', cursor: 'pointer', margin: 0 }}>
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageFile(e.target.files?.[0])}
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setConsent((c) => ({
                      ...c,
                      consentImage: createDemoConsentDataUrl(
                        patientDetails.patientName,
                        patientDetails.subjectId
                      ),
                    }))
                  }
                  className="btn btn-outline"
                  style={{ color: '#0f766e', borderColor: '#0f766e' }}
                >
                  Use Demo Consent Image
                </button>
              </div>

              {consent.consentImage && (
                <div style={{ marginTop: '1rem' }}>
                  <img
                    src={consent.consentImage}
                    alt="Patient consent verification"
                    style={{
                      maxHeight: '170px',
                      maxWidth: '100%',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                    }}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setIntakeStep('details')}
                className="btn btn-outline"
              >
                ← Back to Patient Details
              </button>
              <button
                type="button"
                disabled={!consent.agreed18Plus || !consent.agreedVoluntary || !consent.consentImage}
                onClick={() => {
                  resetChat();
                  setIntakeStep('assessment');
                }}
                className="btn btn-primary"
                style={{ padding: '0.7rem 1.75rem' }}
              >
                Accept &amp; Start Assessment →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3A: PATIENT CLINICAL ASSESSMENT REPORT (Screenshot 2 Layout) */}
        {intakeStep === 'assessment' && completedAnalysis && (
          <div style={{ overflowY: 'auto', flex: 1, padding: '0.75rem 0.5rem 2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
              <button
                type="button"
                onClick={resetChat}
                className="btn btn-outline btn-sm"
              >
                ← Modify Answers
              </button>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="btn btn-outline btn-sm"
                >
                  Workstation History
                </button>
                <button
                  type="button"
                  onClick={startNextPatient}
                  className="btn btn-primary btn-sm"
                >
                  + Start Next Patient
                </button>
              </div>
            </div>

            {/* Patient Banner Card */}
            <div className="rpt-card" style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <div className="ws-patient-avatar" style={{ width: '50px', height: '50px', fontSize: '1.05rem', background: '#1e293b', color: '#fff' }}>
                {getInitials(patientDetails.patientName)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: '1.08rem', color: '#0f172a', display: 'block' }}>
                  {patientDetails.patientName}
                </strong>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0369a1', marginTop: '2px' }}>
                  {patientDetails.subjectId}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                  <span className="ws-station-tag">{patientDetails.age} years</span>
                  <span className="ws-station-tag">{patientDetails.gender}</span>
                  {patientDetails.phone && <span className="ws-station-tag">{patientDetails.phone}</span>}
                </div>
              </div>
            </div>

            {/* Clinical Risk Stratification Card */}
            <div className="rpt-card" style={{ background: completedAnalysis.riskTier === 'Urgent' ? '#fff7f7' : '#ffffff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div className="cr-micro-label">CLINICAL RISK STRATIFICATION</div>
                  <h2 style={{ margin: '4px 0 0', fontSize: '1.35rem', color: '#0f172a' }}>
                    RISK: {completedAnalysis.riskTier.toUpperCase()}
                  </h2>
                </div>
                <span className={`risk-badge risk-${completedAnalysis.riskTier.toLowerCase()}`}>
                  • {completedAnalysis.riskTier} Risk
                </span>
              </div>

              <div className="rpt-metrics-3">
                <div className="rpt-metric-box">
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
                    {completedAnalysis.totalScore}
                  </div>
                  <div className="muted-small">Score</div>
                </div>
                <div className="rpt-metric-box">
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
                    {completedAnalysis.phased.yesSymptoms.length}
                  </div>
                  <div className="muted-small">Positive Indicators</div>
                </div>
                <div className="rpt-metric-box">
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
                    +{completedAnalysis.brm.score}
                  </div>
                  <div className="muted-small">Baseline Modifiers</div>
                </div>
              </div>

              {completedAnalysis.override.triggered && (
                <div className="cr-override-alert" style={{ marginTop: '12px' }}>
                  <strong>Safety Escalation Override:</strong>{' '}
                  {completedAnalysis.override.rules.map((r) => `${r.title} (${r.description})`).join(' · ')}
                </div>
              )}
            </div>

            {/* Risk Factor Breakdown Card */}
            <div className="rpt-card">
              <strong style={{ fontSize: '1rem', color: '#0f172a' }}>Risk Factor Breakdown</strong>
              <div className="rpt-breakdown-grid">
                <div className="rpt-breakdown-item">
                  <div className="muted-small" style={{ fontWeight: 700 }}>Baseline Risk Modifiers</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0369a1', marginTop: '4px' }}>
                    +{completedAnalysis.brm.score} pts
                  </div>
                  <div className="muted-small">Age, Family History, Reproductive &amp; Lifestyle</div>
                </div>
                <div className="rpt-breakdown-item">
                  <div className="muted-small" style={{ fontWeight: 700 }}>Clinical Symptoms (Phase 1)</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0369a1', marginTop: '4px' }}>
                    {completedAnalysis.phased.phaseWeighted[1]} pts
                  </div>
                  <div className="muted-small">Multiplier ×{completedAnalysis.phased.multipliers[1]}</div>
                </div>
                <div className="rpt-breakdown-item">
                  <div className="muted-small" style={{ fontWeight: 700 }}>Regional Findings (Phase 2)</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0369a1', marginTop: '4px' }}>
                    {completedAnalysis.phased.phaseWeighted[2]} pts
                  </div>
                  <div className="muted-small">Neck &amp; Axillary territories (×{completedAnalysis.phased.multipliers[2]})</div>
                </div>
                <div className="rpt-breakdown-item">
                  <div className="muted-small" style={{ fontWeight: 700 }}>Systemic Findings (Phase 3)</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0369a1', marginTop: '4px' }}>
                    {completedAnalysis.phased.phaseWeighted[3]} pts
                  </div>
                  <div className="muted-small">Respiratory, CNS &amp; Musculoskeletal (×{completedAnalysis.phased.multipliers[3]})</div>
                </div>
                <div className="rpt-breakdown-item">
                  <div className="muted-small" style={{ fontWeight: 700 }}>Safety Escalations</div>
                  <div
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      color: completedAnalysis.override.triggered ? '#b91c1c' : '#15803d',
                      marginTop: '4px',
                    }}
                  >
                    {completedAnalysis.override.triggered ? 'TRIGGERED' : 'NONE'}
                  </div>
                  <div className="muted-small">
                    {completedAnalysis.override.triggered
                      ? completedAnalysis.override.rules.map((r) => r.title).join(', ')
                      : 'No escalation rule triggered'}
                  </div>
                </div>
              </div>
            </div>

            {/* Clinical Indicators Card */}
            <div className="rpt-card">
              <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                Clinical Indicators ({completedAnalysis.phased.yesSymptoms.length})
              </strong>
              {completedAnalysis.phased.yesSymptoms.length === 0 ? (
                <p className="muted-small" style={{ marginTop: '8px' }}>
                  No positive clinical indicators reported.
                </p>
              ) : (
                <div className="rpt-indicators-grid">
                  {completedAnalysis.phased.yesSymptoms.map((item) => (
                    <div key={item.label} className="rpt-indicator-pill">
                      <span>{item.converted_name}</span>
                      <span className="cr-yn-pill yes">Yes</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {submitError && (
              <div className="alert alert-error" style={{ marginBottom: '12px' }}>
                {submitError}
              </div>
            )}

            <div className="rpt-footer-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn btn-outline"
              >
                ← Back to Doctor Workstation
              </button>
              <button
                type="button"
                onClick={startNextPatient}
                className="btn btn-primary"
              >
                + Start Next Patient
              </button>
            </div>
          </div>
        )}

        {/* STEP 3B: GUIDED CLINICAL ASSESSMENT CHAT */}
        {intakeStep === 'assessment' && !completedAnalysis && (
          <div className="card chat-card">
            {/* Chat Header */}
            <div
              style={{
                padding: '0.75rem 1rem',
                borderBottom: '1px solid #e2e8f0',
                background: 'linear-gradient(90deg, #0f766e 0%, #115e59 100%)',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <strong style={{ fontSize: '0.98rem', display: 'block', lineHeight: 1.2 }}>
                  Guided Clinical Assessment
                </strong>
                <span style={{ fontSize: '0.76rem', opacity: 0.9, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Subject: {patientDetails.subjectId} · Adaptive 4-Phase Triage
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                <span
                  style={{
                    background: 'rgba(255,255,255,0.18)',
                    color: '#ffffff',
                    padding: '0.28rem 0.65rem',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activePhaseNum === 0
                    ? 'Phase 0 · Profile'
                    : activePhaseNum === 1
                      ? 'Phase 1 · Primary'
                      : activePhaseNum === 2
                        ? 'Phase 2 · Regional'
                        : activePhaseNum === 3
                          ? 'Phase 3 · Systemic'
                          : 'Phase 4 · Report'}
                </span>
                <div className="chat-mobile-actions">
                  <button
                    type="button"
                    onClick={resetChat}
                    style={{
                      background: 'rgba(255,255,255,0.16)',
                      color: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.3)',
                      borderRadius: '6px',
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    style={{
                      background: 'rgba(255,255,255,0.16)',
                      color: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.3)',
                      borderRadius: '6px',
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Workstation
                  </button>
                </div>
              </div>
            </div>

            {/* Subtle Phase Progress Bar */}
            <div style={{ height: '4px', background: '#e2e8f0', flexShrink: 0 }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, ((activePhaseNum + 1) / 5) * 100)}%`,
                  background: '#14b8a6',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                background: '#f8fafc',
              }}
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: msg.type === 'checklist' || msg.type === 'risk_report' ? '96%' : '86%',
                    background: msg.sender === 'user' ? '#0f766e' : '#ffffff',
                    color: msg.sender === 'user' ? '#ffffff' : '#0f172a',
                    padding: '0.75rem 0.95rem',
                    borderRadius: msg.sender === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                    border: msg.sender === 'user' ? 'none' : '1px solid #e2e8f0',
                    boxShadow: '0 1px 4px rgba(15, 23, 42, 0.04)',
                    whiteSpace: 'pre-line',
                    fontSize: '0.92rem',
                    lineHeight: 1.45,
                  }}
                >
                  <div>{msg.text}</div>

                  {msg.type === 'checklist' && msg.category && (
                    <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {msg.category.options.map((opt) => {
                        const shortLabel = opt.label.includes('–')
                          ? opt.label.split('–')[1].trim()
                          : opt.label;
                        const checked = Boolean(tempSelections[opt.label]);

                        return (
                          <label
                            key={opt.label}
                            style={{
                              display: 'flex',
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: '0.65rem',
                              padding: '0.6rem 0.85rem',
                              background: checked ? '#f0fdfa' : '#ffffff',
                              borderRadius: '8px',
                              border: checked ? '1px solid #0f766e' : '1px solid #e2e8f0',
                              cursor: msg.submitted ? 'default' : 'pointer',
                              opacity: msg.submitted ? 0.75 : 1,
                              margin: 0,
                            }}
                          >
                            <input
                              type="checkbox"
                              disabled={msg.submitted}
                              checked={checked}
                              onChange={(e) =>
                                setTempSelections((prev) => ({
                                  ...prev,
                                  [opt.label]: e.target.checked,
                                }))
                              }
                              style={{ width: '16px', height: '16px', accentColor: '#0f766e', margin: 0 }}
                            />
                            <span style={{ fontSize: '0.9rem', fontWeight: 500, color: '#1e293b' }}>
                              {shortLabel}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {msg.type === 'risk_report' && msg.riskResult && (
                    <div
                      style={{
                        marginTop: '0.85rem',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '1.1rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '0.85rem',
                        }}
                      >
                        <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                          Clinical Risk Stratification
                        </strong>
                        <span className={`risk-badge risk-${msg.riskResult.riskTier.toLowerCase()}`}>
                          {msg.riskResult.riskTier}
                        </span>
                      </div>

                      {msg.riskResult.override.triggered && (
                        <div
                          style={{
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            color: '#991b1b',
                            padding: '0.65rem 0.8rem',
                            borderRadius: '8px',
                            marginBottom: '0.85rem',
                            fontSize: '0.85rem',
                          }}
                        >
                          <strong>Clinical Escalation Override:</strong>{' '}
                          {msg.riskResult.override.rules.map((r) => r.title).join(', ')}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(2, 1fr)',
                          gap: '0.5rem',
                          fontSize: '0.86rem',
                          background: '#ffffff',
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <div><strong>Total Score:</strong> {msg.riskResult.totalScore}</div>
                        <div><strong>Phase 0 (Baseline):</strong> +{msg.riskResult.brm.score} pts</div>
                        <div><strong>Phase 1 (Primary):</strong> {msg.riskResult.phased.phaseWeighted[1]} pts</div>
                        <div><strong>Phase 2 (Regional):</strong> {msg.riskResult.phased.phaseWeighted[2]} pts</div>
                        <div><strong>Phase 3 (Systemic):</strong> {msg.riskResult.phased.phaseWeighted[3]} pts</div>
                      </div>

                      {submitError && (
                        <div style={{ color: '#dc2626', fontSize: '0.82rem', marginTop: '0.6rem' }}>
                          {submitError}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={resetChat}
                        className="btn btn-primary"
                        style={{ marginTop: '1rem', width: '100%' }}
                      >
                        Start New Assessment
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Quick-Reply Suggestion Chips */}
            {suggestions.length > 0 && (
              <div className="chat-options-bar">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleUserResponse(s)}
                    className="chat-option-btn"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Text Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleUserResponse(input);
              }}
              style={{
                display: 'flex',
                gap: '0.5rem',
                padding: '0.65rem 0.9rem',
                borderTop: '1px solid #e2e8f0',
                background: '#ffffff',
                flexShrink: 0,
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your response or tap an option..."
                disabled={phase === 'p4_report' || submitting}
                style={{ flex: 1, padding: '0.55rem 0.8rem' }}
              />
              <button
                type="submit"
                disabled={!input.trim() || phase === 'p4_report' || submitting}
                className="btn btn-primary"
                style={{ width: 'auto', flexShrink: 0, padding: '0.55rem 1rem' }}
              >
                Send
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
