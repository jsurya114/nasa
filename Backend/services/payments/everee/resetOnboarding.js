import logger from '../../../utils/logger.js';
import { PayrollError, assertCityAllowed, isSuperAdmin } from '../../payroll/payRuns/payRunStore.js';
import { readEvereeConfig } from './evereeConfig.js';
import { withDriverLock } from './driverLock.js';
import { UNCERTAIN_COOLDOWN_MINUTES } from './driverOnboarding.js';

// A driver whose Everee setup was held for review (for example because their phone number matched another worker) cannot start again by themselves,
// even after the cause is fixed. A super admin resets it here: the held setup record is removed and the driver starts from the beginning, with every
// check run again. Nothing is sent to Everee and no link or payment is touched.
//
// A linked driver is never reset (their pay goes to that worker), and neither is one an admin unlinked: that decision stands until a super admin
// links them again.
export const resetOnboarding = async (db, admin, { cityId, driverId }, { env = process.env } = {}) => {
  if (!isSuperAdmin(admin)) throw new PayrollError(403, 'only a super admin can reset a driver\'s Everee setup');
  await assertCityAllowed(db, admin, cityId);
  const config = readEvereeConfig(env);
  if (!config.configured) throw new PayrollError(409, 'Everee is not set up on this server');

  await withDriverLock(db, driverId, async (tx) => {
    if (!(await tx.query('SELECT 1 FROM drivers WHERE id = $1 AND city_id = $2', [driverId, cityId])).rowCount) {
      throw new PayrollError(404, 'driver not found in this city');
    }
    const { rows: links } = await tx.query('SELECT unlinked_at FROM everee_workers WHERE driver_id = $1 AND environment = $2', [driverId, config.environment]);
    if (links.some((l) => !l.unlinked_at)) throw new PayrollError(409, 'this driver is linked to an Everee worker, so the setup cannot be reset');
    if (links.length > 0) throw new PayrollError(409, 'an admin unlinked this driver; use Look up in Everee to link them again');

    const { rows: [held] } = await tx.query(
      `SELECT id, review_reason, COALESCE(post_uncertain_at > now() - make_interval(mins => $4), false) AS creating
         FROM everee_onboarding WHERE driver_id = $1 AND environment = $2 AND tenant_id = $3 AND state = 'needs_review' FOR UPDATE`,
      [driverId, config.environment, config.tenantId, UNCERTAIN_COOLDOWN_MINUTES]);
    if (!held) throw new PayrollError(409, 'there is nothing to reset for this driver; reload the page');
    // Everee was asked to create a worker moments ago and it may not be visible yet. Resetting now could ask for a second one.
    if (held.creating) throw new PayrollError(409, `Everee may still be creating this worker; try again in ${UNCERTAIN_COOLDOWN_MINUTES} minutes`);

    await tx.query('DELETE FROM everee_onboarding WHERE id = $1', [held.id]);
    await tx.query('INSERT INTO everee_onboarding_events (driver_id, event, detail) VALUES ($1, $2, $3)',
      [driverId, 'reset', `by admin ${admin.id}; was held for ${held.review_reason ?? 'review'}`.slice(0, 200)]);
  });
  logger.info('Everee onboarding reset', { driverId, adminId: admin.id });
  return { reset: true };
};
