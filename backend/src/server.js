// Trigger restart for config changes
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const app = require('./app');
const config = require('./config');
const connectDB = require('./config/db');
const logger = require('./utils/logger');
const { socketHandler } = require('./sockets');

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('UNCAUGHT EXCEPTION! 💥 Shutting down...', {
    name: err?.name,
    message: err?.message || String(err),
    stack: err?.stack,
  });
  process.exit(1);
});

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: {
    origin: config.corsOrigins === '*' ? true : config.corsOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Set io to app for access in controllers
app.set('io', io);

// Setup sockets
socketHandler(io);

// Connect to Database and start server
connectDB().then(() => {
  server.listen(config.port, () => {
    logger.info(`Server running in ${config.env} mode on port ${config.port}`);
  });
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error('UNHANDLED REJECTION! 💥 Shutting down...', {
    name: err?.name,
    message: err?.message || String(err),
    stack: err?.stack,
  });
  server.close(() => {
    process.exit(1);
  });
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  logger.info('👋 SIGTERM RECEIVED. Shutting down gracefully');
  server.close(async () => {
    try {
      await mongoose.connection.close();
      logger.info('💥 Process terminated!');
      process.exit(0);
    } catch (err) {
      logger.error('Error closing MongoDB connection during shutdown', {
        name: err?.name,
        message: err?.message || String(err),
        stack: err?.stack,
      });
      process.exit(1);
    }
  });
});

