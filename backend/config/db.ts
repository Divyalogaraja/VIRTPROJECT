import mongoose from 'mongoose';

let isMongoConnected = false;

export async function connectDB(): Promise<{ mode: 'mongodb' | 'memory'; message: string }> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    return {
      mode: 'memory',
      message: 'MONGODB_URI not configured; running on seeded in-memory relational engine with identical UC-17 rules.',
    };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    isMongoConnected = true;
    return { mode: 'mongodb', message: 'Connected to MongoDB Atlas via Mongoose.' };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown connection error';
    console.warn(`[InnReservaa DB] MongoDB Atlas connection failed (${reason}). Using seeded demo store.`);
    return {
      mode: 'memory',
      message: `MongoDB unavailable (${reason}); running on seeded in-memory relational engine.`,
    };
  }
}

export function getDbStatus(): { connected: boolean; mode: 'mongodb' | 'memory' } {
  return {
    connected: isMongoConnected && mongoose.connection.readyState === 1,
    mode: isMongoConnected && mongoose.connection.readyState === 1 ? 'mongodb' : 'memory',
  };
}
