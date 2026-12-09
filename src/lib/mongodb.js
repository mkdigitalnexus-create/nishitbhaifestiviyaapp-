"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mongoose = void 0;
exports.connectToDatabase = connectToDatabase;
const server_require_1 = require("@/lib/server-require");
const mongooseModule = (0, server_require_1.loadServerPackage)("mongoose");
exports.mongoose = mongooseModule;
const globalForMongoose = globalThis;
const cached = globalForMongoose.__mongooseCache ?? {
    conn: null,
    promise: null,
};
globalForMongoose.__mongooseCache = cached;
/**
 * Returns a cached Mongoose connection using `process.env.MONGODB_URI`.
 * Reuses the connection across Next.js hot reloads and serverless invocations.
 */
async function connectToDatabase() {
    if (cached.conn) {
        return cached.conn;
    }
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
        throw new Error("Please define the MONGODB_URI environment variable inside .env.local");
    }
    if (!cached.promise) {
        cached.promise = mongooseModule
            .connect(mongoUri, {
            bufferCommands: false,
            maxPoolSize: 5,
            serverSelectionTimeoutMS: 8000,
            connectTimeoutMS: 8000,
        })
            .catch((error) => {
            cached.promise = null;
            throw error;
        });
    }
    cached.conn = await cached.promise;
    return cached.conn;
}
exports.default = connectToDatabase;
