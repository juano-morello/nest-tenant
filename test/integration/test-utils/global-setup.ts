import { startPostgres, stopPostgres } from './postgres-container';

beforeAll(async () => {
  await startPostgres();
}, 120_000); // 2min timeout for container pull + start

afterAll(async () => {
  await stopPostgres();
});

