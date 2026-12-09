import mongoose, { Schema } from 'mongoose'

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  goalMinutes: { type: Number, required: true, min: 240, max: 720, default: 480 },
}, { timestamps: true })
export default mongoose.models.SleepPreference || mongoose.model('SleepPreference', schema)
