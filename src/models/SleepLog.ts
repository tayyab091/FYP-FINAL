import mongoose, { Schema } from 'mongoose'

const SleepLogSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
  bedtime: { type: Date, required: true },
  wakeTime: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, min: 1, max: 1440 },
  timezoneOffset: { type: Number, required: true },
  quality: { type: String, enum: ['restless', 'fair', 'good', 'great'], required: true },
  notes: { type: String, default: '', maxlength: 500 },
}, { timestamps: true })
SleepLogSchema.index({ userId: 1, day: -1 }, { unique: true })
export default mongoose.models.SleepLog || mongoose.model('SleepLog', SleepLogSchema)
