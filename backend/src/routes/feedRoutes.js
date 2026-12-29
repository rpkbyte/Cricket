const express = require('express');
const feedController = require('../controllers/feedController');
const { optionalProtect } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalProtect, feedController.getFeed);

module.exports = router;
