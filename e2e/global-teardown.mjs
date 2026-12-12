import { dbSchema } from './db.mjs';

/** Drop the throwaway PostgreSQL schema, if the run used one. */
export default function globalTeardown() {
  dbSchema('drop-schema');
}
