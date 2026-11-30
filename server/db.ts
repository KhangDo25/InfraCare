import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer | null = null;
let connectionPromise: Promise<typeof mongoose> | null = null;
let connectionMode: 'atlas' | 'local' | 'disconnected' = 'disconnected';
let connectionNotice: string | null = null;

export function getDbConnectionInfo() {
  return {
    mode: connectionMode,
    notice: connectionNotice,
    database: mongoose.connection.name || 'infracare',
  };
}

function normalizeMongoUri(raw?: string): string {
  if (!raw) return '';
  return raw.trim().replace(/^['"]|['"]$/g, '');
}

export async function ensureDbConnected(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    const configuredUri = normalizeMongoUri(process.env.MONGODB_URI);
    if (configuredUri) {
      try {
        await mongoose.connect(configuredUri, {
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
        });
        connectionMode = 'atlas';
        connectionNotice = null;
        console.log('[InfraCare] Connected to external MongoDB via MONGODB_URI');
        return mongoose;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isAuthError = /auth/i.test(msg);
        connectionNotice = isAuthError
          ? 'MONGODB_URI authentication failed on MongoDB Atlas; verify username/password in AI Studio Secrets.'
          : 'External MONGODB_URI is unreachable from current network; using local MongoDB instance.';
        console.log(`[InfraCare] ${connectionNotice} Falling back to local MongoDB.`);
        try {
          if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
          }
        } catch {
          // Ignore disconnect cleanup error
        }
      }
    }

    mongoServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'infracare',
      },
    });
    const localUri = mongoServer.getUri('infracare');
    await mongoose.connect(localUri);
    connectionMode = 'local';
    console.log('[InfraCare] Connected to local MongoDB instance');
    return mongoose;
  })().catch((err) => {
    connectionPromise = null;
    throw err;
  });

  return connectionPromise;
}

export async function closeDbConnection(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
  connectionMode = 'disconnected';
  connectionPromise = null;
}
