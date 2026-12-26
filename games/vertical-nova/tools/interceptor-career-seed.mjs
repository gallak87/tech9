import { specialistMode } from '../src/levels/access.js';
import { seedVerificationCareer } from './verification-career.mjs';

export async function seedInterceptorCareer(page, levelId = 'interceptor') {
  if (!specialistMode('interceptor').levelIds.includes(levelId))
    throw new Error(`Unknown Interceptor course: ${levelId}`);
  await seedVerificationCareer(page);
}
