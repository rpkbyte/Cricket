const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

const serviceAccountPath = path.join(__dirname, '../../cricket-494410-firebase-adminsdk-fbsvc-f4a7379d18.json');

if (fs.existsSync(serviceAccountPath)) {
  try {
    if (!admin.apps.length) {
      const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      logger.info('Firebase Admin initialized successfully');
    }
  } catch (error) {
    logger.error('Error initializing Firebase Admin:', error);
  }
} else {
  logger.warn(`Firebase service account file not found at ${serviceAccountPath}. FCM push notifications disabled.`);
}

admin.isFirebaseReady = () => admin.apps.length > 0;

module.exports = admin;
