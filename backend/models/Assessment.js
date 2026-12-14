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
      required: true,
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
      subjectId: { type: String, trim: true, default: '' },
      institutionName: { type: String, trim: true, default: '' },
      age: { type: Number },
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
    status: {
      type: String,
      enum: ['pending', 'reviewed'],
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
