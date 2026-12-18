import mongoose from 'mongoose';

// fn(session) may run more than once (driver retries transient errors): keep it free of
// side effects outside the DB and pass `session` to every operation.
export async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session));
  } finally {
    await session.endSession();
  }
}
