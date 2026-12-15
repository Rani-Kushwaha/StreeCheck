const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    questionId: { type: String, required: true },
    questionText: { type: String, required: true },
    answer: { type: Boolean, default: true },
    weight: { type: Number, default: 1 },
    relevance: { type: String, enum: ['L', 'M', 'H'], default: 'L' },
  },
  { _id: false }
);

const assessmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    answers: {
      type: [answerSchema],
      default: [],
    },
    additionalNotes: {
      type: String,
      trim: true,
    },
    riskScore: {
      type: Number,
      required: true,
      default: 0,
    },
    riskLevel: {
      type: String,
      enum: ['Low', 'Moderate', 'High', 'Urgent'],
      required: true,
      default: 'Low',
    },
    patientDetails: {
      patientName: { type: String, trim: true, default: '' },
      subjectId: { type: String, trim: true, default: '' },
      institutionName: { type: String, trim: true, default: '' },
      age: { type: Number },
      gender: { type: String, trim: true, default: 'Female' },
      phone: { type: String, trim: true, default: '' },
      height: { type: Number },
      heightNotSure: { type: Boolean, default: false },
      weight: { type: Number },
      weightNotSure: { type: Boolean, default: false },
    },
    consent: {
      agreed18Plus: { type: Boolean, default: false },
      agreedVoluntary: { type: Boolean, default: false },
      consentImage: { type: String, default: '' },
    },
    baselineProfile: {
      ageGroup: { type: String, trim: true, default: '' },
      age: { type: Number },
      familyHistory: { type: String, trim: true, default: '' },
      breastfeedingHistory: { type: String, trim: true, default: '' },
      hormonalContraceptives: { type: String, trim: true, default: '' },
      firstChildbirth: { type: String, trim: true, default: '' },
      smokingHistory: { type: String, trim: true, default: '' },
    },
    selectedSide: {
      type: String,
      trim: true,
      default: '',
    },
    phaseBreakdown: {
      brmScore: { type: Number, default: 0 },
      phase1Raw: { type: Number, default: 0 },
      phase1Multiplier: { type: Number, default: 1 },
      phase1Weighted: { type: Number, default: 0 },
      phase2Raw: { type: Number, default: 0 },
      phase2Multiplier: { type: Number, default: 1 },
      phase2Weighted: { type: Number, default: 0 },
      phase3Raw: { type: Number, default: 0 },
      phase3Multiplier: { type: Number, default: 1 },
      phase3Weighted: { type: Number, default: 0 },
      overrides: {
        type: [
          {
            id: { type: String, default: '' },
            title: { type: String, default: '' },
            description: { type: String, default: '' },
          },
        ],
        default: [],
      },
    },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'update_requested'],
      default: 'pending',
    },
    doctorNotes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Assessment', assessmentSchema);
