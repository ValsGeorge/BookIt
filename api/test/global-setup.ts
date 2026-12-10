import { execSync } from 'node:child_process';

// Runs once before all e2e tests.
export default function setup() {
  const url = process.env.DATABASE_URL ?? '';
  const dbName = url ? new URL(url).pathname.slice(1) : '';

  // Safety net: never run e2e tests against the dev or a real database.
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `e2e tests must use a *_test database, got: ${url || '(not set)'}`,
    );
  }

  // Bring the test database up to date with the committed migrations.
  execSync('npx prisma migrate deploy', { stdio: 'inherit' });
}
