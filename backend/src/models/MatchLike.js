const mongoose = require('mongoose');

const matchLikeSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

matchLikeSchema.index({ matchId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('MatchLike', matchLikeSchema);
