import mongoose, { Schema } from 'mongoose'

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  goalMinutes: { type: Number, required: true, min: 240, max: 720, default: 480 },
  remindersEnabled: { type: Boolean, default: true },
  reminderMinute: { type: Number, min: 0, max: 1439, default: 720 },
  trackingStart: { type: String },
}, { timestamps: true })
export default mongoose.models.SleepPreference || mongoose.model('SleepPreference', schema)
