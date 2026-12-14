const express = require('express');
const Assessment = require('../models/Assessment');
const { protect, authorizeRole } = require('../middleware/auth');

const router = express.Router();

const computeRisk = (answers = []) => {
  const selected = answers.filter((a) => a.answer !== false);
  const riskScore = selected.reduce((sum, item) => sum + (Number(item.weight) || 1), 0);
  const hasHighRelevance = selected.some((item) => item.relevance === 'H');

  let riskLevel = 'Low';
  if (riskScore >= 6 || (hasHighRelevance && riskScore >= 4)) {
    riskLevel = 'High';
  } else if (riskScore >= 2 || hasHighRelevance) {
    riskLevel = 'Moderate';
  }

  return { riskScore, riskLevel };
};

// POST /api/assessments (Protected: Patient)
router.post('/', protect, authorizeRole('patient'), async (req, res) => {
  try {
    const {
      answers = [],
      additionalNotes = '',
      patientDetails = {},
      consent = {},
      baselineProfile = {},
      selectedSide = '',
      phaseBreakdown = {},
      riskScore: clientRiskScore,
      riskLevel: clientRiskLevel,
    } = req.body;
    const computed = computeRisk(answers);
    const riskScore = typeof clientRiskScore === 'number' ? clientRiskScore : computed.riskScore;
    const riskLevel = clientRiskLevel || computed.riskLevel;

    const cleanPatientDetails = {
      subjectId: patientDetails.subjectId || '',
      institutionName: patientDetails.institutionName || '',
      age: patientDetails.age ? Number(patientDetails.age) : undefined,
      heightNotSure: Boolean(patientDetails.heightNotSure),
      height: patientDetails.heightNotSure || !patientDetails.height ? undefined : Number(patientDetails.height),
      weightNotSure: Boolean(patientDetails.weightNotSure),
      weight: patientDetails.weightNotSure || !patientDetails.weight ? undefined : Number(patientDetails.weight),
    };

    const cleanBaselineProfile = {
      ageGroup: baselineProfile.ageGroup || '',
      age: baselineProfile.age ? Number(baselineProfile.age) : undefined,
      familyHistory: baselineProfile.familyHistory || '',
      breastfeedingHistory: baselineProfile.breastfeedingHistory || '',
      hormonalContraceptives: baselineProfile.hormonalContraceptives || '',
      firstChildbirth: baselineProfile.firstChildbirth || '',
      smokingHistory: baselineProfile.smokingHistory || '',
    };

    const assessment = await Assessment.create({
      patient: req.user._id,
      answers,
      additionalNotes,
      patientDetails: cleanPatientDetails,
      consent,
      baselineProfile: cleanBaselineProfile,
      selectedSide: String(selectedSide || ''),
      phaseBreakdown,
      riskScore,
      riskLevel,
      status: 'pending',
    });

    res.status(201).json(assessment);
  } catch (error) {
    res.status(500).json({ message: 'Failed to submit assessment', error: error.message });
  }
});

// GET /api/assessments/my (Protected: Patient - view own history)
router.get('/my', protect, authorizeRole('patient'), async (req, res) => {
  try {
    const assessments = await Assessment.find({ patient: req.user._id }).sort({ createdAt: -1 });
    res.json(assessments);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch your assessments', error: error.message });
  }
});

// GET /api/assessments (Protected: Doctor)
router.get('/', protect, authorizeRole('doctor'), async (req, res) => {
  try {
    const assessments = await Assessment.find()
      .populate('patient', 'name email age phone')
      .sort({ createdAt: -1 });
    res.json(assessments);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch assessments', error: error.message });
  }
});

// PATCH /api/assessments/:id (Protected: Doctor)
router.patch('/:id', protect, authorizeRole('doctor'), async (req, res) => {
  try {
    const { status, doctorNotes } = req.body;
    const assessment = await Assessment.findById(req.params.id);

    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found' });
    }

    if (status && ['pending', 'reviewed', 'update_requested'].includes(status)) {
      assessment.status = status;
    } else {
      assessment.status = 'reviewed';
    }

    if (typeof doctorNotes === 'string') {
      assessment.doctorNotes = doctorNotes;
    }

    await assessment.save();
    await assessment.populate('patient', 'name email age phone');

    res.json(assessment);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update assessment', error: error.message });
  }
});

module.exports = router;
