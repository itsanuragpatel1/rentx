import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { scheduleOverdueChecks } from './services/overdue.js';

if (env.NODE_ENV === 'production' && env.JWT_SECRET === 'local-development-secret-change-before-deploy') {
  throw new Error('Set a unique JWT_SECRET before starting in production.');
}

await connectDatabase();
scheduleOverdueChecks();
app.listen(env.PORT, () => console.log(`Rental House API listening on http://localhost:${env.PORT}`));
