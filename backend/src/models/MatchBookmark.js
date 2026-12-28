const mongoose = require('mongoose');

const matchBookmarkSchema = new mongoose.Schema(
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

matchBookmarkSchema.index({ matchId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('MatchBookmark', matchBookmarkSchema);
