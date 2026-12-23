// Creates the database tables. Runs by itself each time the site is built on Vercel.
import { database, setUp } from '../lib/db.mjs';

if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
  console.log('No database yet, so sign-in, the Claude box and photos will stay off.');
} else {
  const pool = await database();
  await setUp(pool);
  await pool.end();
  console.log('The database is ready.');
}
