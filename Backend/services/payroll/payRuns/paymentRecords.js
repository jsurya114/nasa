// Records an admin's confirmation of an external payment. Never calls a bank or provider.
// Call inside a transaction. Frozen statements and immutable earning-line IDs define what is paid.
import { assertCityAllowed, isSuperAdmin, PayrollError } from "./payRunStore.js";
import { lockCityPayroll } from "../claims/claimsStore.js";
import { blockersFor, reviewRunAsBatch } from "./payBatchReview.js";
import { fromCents, MIN_PAY_FOR_INSURANCE_CENTS, toCents } from "./payCalculator.js";
import { parseDate } from "../ledger/ledgerRules.js";
import { CASH, CHECK, methodAllowed, typeBlockers } from "./driverPaymentRules.js";
import { quickbooksPaymentsOn } from "../../payments/quickbooks/quickbooksConfig.js";
import { blockedDriverIds, ONBOARDING_REQUIRED } from "../../payments/everee/onboardingGate.js";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const paymentId = (v) =>
  /^\d{1,12}$/.test(String(v ?? "")) && Number(v) > 0 ? Number(v) : null;
export const parsePaymentRecord = (body = {}) => {
  const errors = {};
  const requestId =
    typeof body.requestId === "string" ? body.requestId.toLowerCase() : "";
  const paidOn = parseDate(body.paidOn);
  const reference =
    typeof body.reference === "string" ? body.reference.trim() : "";
  if (!UUID.test(requestId))
    errors.requestId = "Refresh the payment form and try again.";
  if (!paidOn) errors.paidOn = "Choose the date the drivers were paid.";
  // Recording by hand is for Cash in Hand (Local) or a check (Desi). Local drivers can also be paid through Everee (its own route); nothing else is offered.
  if (body.method !== CASH && body.method !== CHECK) errors.method = "Choose how the drivers were paid.";
  if (reference.length < 3 || reference.length > 200)
    errors.reference = "Add a payment reference or note (3–200 characters).";
  if (body.confirmed !== true)
    errors.confirmed =
      "Confirm that the selected drivers have received any amounts due.";
  let statementIds = null;
  if (body.statementIds !== undefined && body.statementIds !== null) {
    if (
      !Array.isArray(body.statementIds) ||
      body.statementIds.length === 0 ||
      body.statementIds.length > 2000 ||
      body.statementIds.some((v) => !paymentId(v))
    )
      errors.statementIds = "Choose valid statements from this run.";
    else
      statementIds = [...new Set(body.statementIds.map(Number))].sort(
        (a, b) => a - b,
      );
  }
  return Object.keys(errors).length
    ? { errors }
    : {
        request: {
          requestId,
          paidOn,
          method: body.method,
          reference,
          statementIds,
        },
      };
};

// "Force mark as paid": a super admin records that a driver IS paid although the system cannot confirm it (a payment that is processing, unconfirmed,
// failed or held, or one paid outside NASA). It always records the method "other", needs a written reason (kept on the receipt as "Forced: ...") and an explicit
// confirmation, and names the statements to mark. Nothing is sent to Everee or QuickBooks.
export const FORCE_REASON_MIN = 10;
export const FORCE_REASON_MAX = 180;
export const parseForcePayment = (body = {}) => {
  const errors = {};
  const requestId = typeof body.requestId === "string" ? body.requestId.toLowerCase() : "";
  const paidOn = parseDate(body.paidOn);
  const reason = typeof body.reason === "string" ? body.reason.trim().replace(/\s+/g, " ") : "";
  if (!UUID.test(requestId)) errors.requestId = "Refresh the payment form and try again.";
  if (!paidOn) errors.paidOn = "Choose the date the driver was paid.";
  if (reason.length < FORCE_REASON_MIN || reason.length > FORCE_REASON_MAX)
    errors.reason = `Say why this driver is marked paid (${FORCE_REASON_MIN}–${FORCE_REASON_MAX} characters).`;
  if (body.confirmed !== true) errors.confirmed = "Confirm that you want to mark this payment as paid.";
  const ids = Array.isArray(body.statementIds) ? body.statementIds : [];
  if (ids.length === 0 || ids.length > 50 || ids.some((v) => !paymentId(v))) errors.statementIds = "Choose the driver to mark as paid.";
  return Object.keys(errors).length
    ? { errors }
    : { request: { requestId, paidOn, method: "other", reference: `Forced: ${reason}`, statementIds: [...new Set(ids.map(Number))].sort((a, b) => a - b) } };
};

// Whether this admin is an active super admin in the database now: a forced payment never relies on the role in the session token.
const assertSuperAdminNow = async (db, admin) => {
  const { rows: [row] } = await db.query("SELECT role,is_active FROM admin WHERE id=$1", [Number(admin?.id)]);
  if (!row || row.is_active !== true || row.role !== "superadmin")
    throw new PayrollError(403, "Only a super admin can mark a payment as paid by force.");
};

const receipt = async (db, id) => {
  const { rows } = await db.query(
    `SELECT p.id, p.pay_run_id, p.recorded_by, a.name AS recorded_by_name,
            to_char(p.paid_on, 'YYYY-MM-DD') AS paid_on, p.method, p.reference, p.created_at,
            count(i.statement_id)::int AS drivers, sum(i.amount)::text AS total
       FROM pay_run_payment_records p JOIN admin a ON a.id=p.recorded_by
       JOIN pay_run_payment_items i ON i.payment_record_id=p.id
      WHERE p.id=$1 GROUP BY p.id,a.name`,
    [id],
  );
  return rows[0];
};

export const approvedWork = async (db, ids, lock = false) =>
  (
    await db.query(
      `SELECT pd.id,pd.dashboard_data_id,pd.paid,pd.closed,pd.driver_payment::text AS gross,pd.insurance_deduction::text AS insurance,
          (pd.driver_id=s.driver_id AND dd.driver_id=pd.driver_id AND dd.route_id=pd.route_id AND dd.journey_date=pd.journey_date) AS same_work,
          l.statement_id,l.amount::text AS frozen_gross,
          -- a statement drafted with no insurance because the driver's pay was under the minimum (see payCalculator): its source rows still carry insurance
          (s.insurance=0 AND s.gross*100<${MIN_PAY_FOR_INSURANCE_CENTS}) AS insurance_waived,
          COALESCE((SELECT -SUM(i.amount) FROM pay_statement_lines i WHERE i.statement_id=l.statement_id AND i.payment_dashboard_id=pd.id AND i.active AND i.line_type='insurance'),0)::text AS frozen_insurance
     FROM pay_statement_lines l JOIN payment_dashboard pd ON pd.id=l.payment_dashboard_id
     JOIN dashboard_data dd ON dd.id=pd.dashboard_data_id JOIN pay_statements s ON s.id=l.statement_id
    WHERE l.statement_id=ANY($1::bigint[]) AND l.active AND l.line_type='earning' ORDER BY pd.id ${lock ? "FOR UPDATE OF pd" : ""}`,
      [ids],
    )
  ).rows;
export const invalidWork = (statements, earnings) => {
  const byStatement = new Map();
  for (const row of earnings) {
    const key = String(row.statement_id);
    if (!byStatement.has(key)) byStatement.set(key, []);
    byStatement.get(key).push(row);
  }
  return new Set(
    statements
      .filter((s) => {
        const rows = byStatement.get(String(s.id)) ?? [];
        return (
          rows.length === 0 ||
          rows.length !== s.earning_lines ||
          rows.some(
            (e) =>
              !e.same_work ||
              !e.closed ||
              e.paid ||
              toCents(e.gross ?? "0") !== toCents(e.frozen_gross) ||
              (e.insurance_waived ? toCents(e.frozen_insurance) !== 0 : toCents(e.insurance ?? "0") !== toCents(e.frozen_insurance)),
          )
        );
      })
      .map((s) => String(s.id)),
  );
};
const priorRecord = async (db, requestId) =>
  (
    await db.query(
      "SELECT p.*,to_char(p.paid_on,'YYYY-MM-DD') AS paid_on FROM pay_run_payment_records p WHERE request_id=$1",
      [requestId],
    )
  ).rows[0];

// Locks the source rows before the derived pay rows (the upload's lock order) and returns the earning rows the statements froze.
// Shared by recording a payment by hand and by completing one that a provider confirmed, so both take locks in the same order.
export const lockApprovedEarnings = async (db, statementIds) => {
  await db.query(
    `SELECT dd.id FROM dashboard_data dd WHERE dd.id IN (
    SELECT pd.dashboard_data_id FROM payment_dashboard pd JOIN pay_statement_lines l ON l.payment_dashboard_id=pd.id
     WHERE l.statement_id=ANY($1::bigint[]) AND l.active AND l.line_type='earning') ORDER BY dd.id FOR UPDATE`,
    [statementIds],
  );
  return approvedWork(db, statementIds, true);
};

// THE one place that marks approved statements paid: each statement, and the source and pay rows it included, in the caller's transaction.
// Frozen amounts, deductions and remaining debt are never touched. Used by manual recording and by a provider payment confirmed as landed.
// earnings: the rows from lockApprovedEarnings for these statements (empty when they must not be touched: see the Everee completion).
export const settlePaidStatements = async (db, { statementIds, earnings, paidOn, reference }) => {
  await db.query(
    "UPDATE dashboard_data SET paid=true WHERE id=ANY($1::int[])",
    [earnings.map((e) => e.dashboard_data_id).filter(Boolean)],
  );
  await db.query(
    "UPDATE payment_dashboard SET paid=true,payment_date=$2 WHERE id=ANY($1::int[])",
    [earnings.map((e) => e.id), paidOn],
  );
  await db.query(
    "UPDATE pay_statements SET payout_status='paid',payout_reference=$2,paid_at=now() WHERE id=ANY($1::bigint[])",
    [statementIds, reference],
  );
};

// `viaQuickbooks`: the QuickBooks batch (a Desi driver's cash payment, recorded in QuickBooks for the 1099) is the one caller allowed to record Desi cash while QuickBooks payments are on.
// `force`: a super admin's forced mark (see parseForcePayment). It skips what only stops the SYSTEM from paying (a payment in progress, a failed attempt, a driver
// type or onboarding hold, the QuickBooks rule, earnings that changed) but never what makes the statement unpayable: the run must be approved, a statement already paid
// is left alone, a statement below zero is refused, and a Desi driver with money to be paid is refused while QuickBooks payments are on (the QuickBooks flow keeps their 1099 record; it takes no $0 payment, so a $0 statement can be forced). Source earnings that changed are not touched (as when Everee completes a payment).
export const recordRunPayment = async (db, admin, runId, request, { viaQuickbooks = false, force = false } = {}) => {
  if (force) await assertSuperAdminNow(db, admin);
  const found = (
    await db.query("SELECT id,city_id FROM pay_runs WHERE id=$1", [runId])
  ).rows[0];
  if (!found) throw new PayrollError(404, "Pay run not found.");
  await assertCityAllowed(db, admin, found.city_id);
  const run = (
    await db.query(
      "SELECT id,city_id,status FROM pay_runs WHERE id=$1 FOR UPDATE",
      [runId],
    )
  ).rows[0];
  await lockCityPayroll(db, run.city_id);
  const prior = await priorRecord(db, request.requestId);
  const selection = request.statementIds ?? "all";
  const replay = async (row) => {
    if (
      String(row.pay_run_id) !== String(runId) ||
      row.recorded_by !== Number(admin.id) ||
      String(row.paid_on) !== request.paidOn ||
      row.method !== request.method ||
      row.reference !== request.reference ||
      JSON.stringify(row.selection) !== JSON.stringify(selection)
    )
      throw new PayrollError(
        409,
        "This confirmation was already used with different details. Reopen the form.",
      );
    return {
      receipt: await receipt(db, row.id),
      replay: true,
      driverNames: [],
    };
  };
  if (prior) return replay(prior);
  if (run.status !== "finalized")
    throw new PayrollError(
      409,
      "Approve this pay run before recording payments.",
    );
  const today = (
    await db.query("SELECT to_char(CURRENT_DATE,'YYYY-MM-DD') AS d")
  ).rows[0].d;
  if (request.paidOn > today)
    throw new PayrollError(400, "Payment date cannot be in the future.");
  // The driver rows are share-locked, so a driver's type cannot be changed by another admin between this check and the record below.
  const { rows: selected } = await db.query(
    `SELECT s.*,d.driver_type,(SELECT count(*) FROM pay_statement_lines l WHERE l.statement_id=s.id AND l.active AND l.line_type='earning')::int AS earning_lines
       FROM pay_statements s JOIN drivers d ON d.id=s.driver_id WHERE s.pay_run_id=$1 AND ($2::bigint[] IS NULL OR s.id=ANY($2)) ORDER BY s.id FOR UPDATE OF s FOR SHARE OF d`,
    [runId, request.statementIds],
  );
  if (request.statementIds && selected.length !== request.statementIds.length)
    throw new PayrollError(
      400,
      "Some selected drivers do not belong to this run. Refresh the list.",
    );
  const targets = selected.filter((s) => s.payout_status !== "paid");
  if (!targets.length)
    return { receipt: null, replay: false, alreadyPaid: true, driverNames: [] };
  if (force) {
    // With QuickBooks payments on, a Desi driver's payment is their 1099 record and must go through QuickBooks (a $0 one has nothing to record). A forced mark would pay the statement
    // with no accounting entry to follow up, so it is refused here until the QuickBooks flow itself can be forced.
    if (quickbooksPaymentsOn() && targets.some((s) => s.driver_type === "DESI" && toCents(s.net) !== 0))
      throw new PayrollError(409, "A Desi driver's payment is recorded with QuickBooks, so it cannot be marked paid by force here. Use Pay to drivers on the Desi tab.");
    if (targets.some((s) => toCents(s.net) < 0))
      throw new PayrollError(409, "A selected statement is below zero, so it cannot be marked paid.");
  } else if (
    targets.some((s) =>
      blockersFor({ statement: s, runStatus: run.status }).some(
        (b) => b.severity === "blocking",
      ),
    )
  )
    throw new PayrollError(
      409,
      "A selected payment is processing, unconfirmed or needs review. Resolve it before marking these drivers paid.",
    );
  // The type rules are checked here too, not only on the screen: a driver with no type is never paid, and the method must suit the type.
  if (!force && targets.some((s) => typeBlockers(s.driver_type).length > 0))
    throw new PayrollError(
      409,
      "Some selected drivers have no driver type. Set Local or Desi for them on the Drivers page, then pay.",
    );
  // A Local driver who has not finished Everee onboarding cannot be paid by any method. The whole selection is refused, never a part of it, and the
  // drivers and their links are share-locked, so nothing changes between this check and the record below.
  const held = force ? new Set() : await blockedDriverIds(db, targets.map((s) => s.driver_id), { lock: true });
  if (held.size > 0) throw Object.assign(new PayrollError(409, ONBOARDING_REQUIRED.message), { code: ONBOARDING_REQUIRED.code });
  // Recording by hand is Cash in Hand or a check (Everee has its own route), and the type must allow it.
  if (!force && ((request.method !== CASH && request.method !== CHECK) || targets.some((s) => !methodAllowed(s.driver_type, request.method))))
    throw new PayrollError(409, "This payment method is not allowed for a selected driver.");
  // With QuickBooks payments on, a Desi driver's payment must be recorded in QuickBooks (it is their 1099 record), never by hand as cash.
  if (!force && quickbooksPaymentsOn() && !viaQuickbooks && targets.some((s) => s.driver_type === "DESI"))
    throw new PayrollError(409, "Desi cash payments are recorded with QuickBooks. Use Pay to drivers on the Desi tab, so the payment also reaches QuickBooks for the 1099.");
  const ids = targets.map((s) => s.id);
  // Lock source rows before derived pay rows, matching the upload's lock order.
  const earnings = await lockApprovedEarnings(db, ids);
  const changedWork = invalidWork(targets, earnings);
  if (changedWork.size && !force)
    throw new PayrollError(
      409,
      "Some included earnings changed or are already marked paid. Review this run before recording payment.",
    );
  const inserted = (
    await db.query(
      `INSERT INTO pay_run_payment_records(request_id,pay_run_id,recorded_by,paid_on,method,reference,selection)
     VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(request_id) DO NOTHING RETURNING id`,
      [
        request.requestId,
        runId,
        admin.id,
        request.paidOn,
        request.method,
        request.reference,
        JSON.stringify(selection),
      ],
    )
  ).rows[0];
  if (!inserted) return replay(await priorRecord(db, request.requestId));
  // One row per driver, with the driver and the type they had at this moment (history is never rewritten when a type changes later).
  await db.query(
    `INSERT INTO pay_run_payment_items(payment_record_id,statement_id,amount,driver_id,driver_type)
    SELECT $1,s.id,s.net,s.driver_id,d.driver_type FROM pay_statements s JOIN drivers d ON d.id=s.driver_id WHERE s.id=ANY($2::bigint[])`,
    [inserted.id, ids],
  );
  // A forced mark never touches source earnings that changed or were already marked paid; the statement itself is still marked paid.
  const settleEarnings = force ? earnings.filter((e) => !changedWork.has(String(e.statement_id))) : earnings;
  await settlePaidStatements(db, { statementIds: ids, earnings: settleEarnings, paidOn: request.paidOn, reference: request.reference });
  const driverNames = (
    await db.query("SELECT name FROM drivers WHERE id=ANY($1::int[])", [
      targets.map((s) => s.driver_id),
    ])
  ).rows.map((r) => r.name);
  return {
    receipt: await receipt(db, inserted.id),
    replay: false,
    driverNames,
  };
};

// Bounded, city-scoped cards for the Dashboard. Delivery-date filters do not hide approved payments.
export const listPaymentRuns = async (
  db,
  admin,
  { view = "ready", cityId = null, beforeId = null } = {},
) => {
  if (cityId) await assertCityAllowed(db, admin, cityId);
  const { rows } = await db.query(
    `SELECT r.id,r.city_id,c.job AS city,r.data_type,to_char(r.period_start,'YYYY-MM-DD') AS period_start,
            to_char(r.period_end,'YYYY-MM-DD') AS period_end,count(*)::int AS drivers,
            count(*) FILTER(WHERE s.payout_status='paid')::int AS paid,
            count(*) FILTER(WHERE s.payout_status IN ('submitted','unconfirmed'))::int AS processing,
            -- What is still to be paid leaves out the drivers whose payment is already with Everee (processing): they are shown apart, so the
            -- same money is not asked for twice. It leaves the remaining amount for good only when Everee confirms the deposit (paid).
            COALESCE(sum(s.net) FILTER(WHERE s.payout_status NOT IN ('paid','submitted','unconfirmed')),0)::text AS remaining,
            COALESCE(sum(s.net) FILTER(WHERE s.payout_status IN ('submitted','unconfirmed')),0)::text AS processing_total,
            COALESCE(sum(s.net) FILTER(WHERE s.payout_status='paid'),0)::text AS paid_total,
            sum(s.net)::text AS total
       FROM pay_runs r JOIN city c ON c.id=r.city_id JOIN pay_statements s ON s.pay_run_id=r.id
      WHERE r.status='finalized' AND ($1::int IS NULL OR r.city_id=$1)
        AND ($2::boolean OR EXISTS(SELECT 1 FROM admin_city_ref a WHERE a.admin_id=$3 AND a.city_id=r.city_id))
        AND ($4::bigint IS NULL OR r.id<$4) GROUP BY r.id,c.job
      -- ready: nothing paid yet. partly: some drivers paid, some not. history: every payment made so far, so a partly paid run is listed here too
      -- (its card shows only what was paid). A run is never in both ready and another view.
      HAVING CASE WHEN $5='history' THEN count(*) FILTER(WHERE s.payout_status='paid')>0
                  WHEN $5='partly' THEN count(*) FILTER(WHERE s.payout_status='paid') BETWEEN 1 AND count(*)-1
                  ELSE count(*) FILTER(WHERE s.payout_status='paid')=0 END
      ORDER BY r.id DESC LIMIT 11`,
    [cityId, admin?.role === "superadmin", admin?.id, beforeId, view],
  );
  return {
    runs: rows.slice(0, 10),
    nextBeforeId: rows.length > 10 ? rows[9].id : null,
  };
};

// What a payment provider (Everee) did for each statement of the run, to be shown beside the manual receipts. Additive: `payment` (the manual
// receipt) keeps its shape. `status` is the item's: only "paid" means the provider confirmed the deposit, and that confirmation is made by the
// system from the provider's own records, not typed in by an admin. Empty when the provider tables are not installed.
// The batch view of Everee payments is for a super admin, so the history gives the same detail only to one. Any other admin who may see the
// run's payment history gets the outcome alone (no IDs, references, requester names or notes).
const providerPaymentsFor = async (db, admin, runId) => {
  const { rows: [installed] } = await db.query("SELECT to_regclass('everee_payment_items') IS NOT NULL AS yes");
  if (!installed.yes) return new Map();
  const { rows } = await db.query(
    `SELECT i.pay_statement_id, i.id AS item_id, i.batch_id, b.environment, i.status, i.everee_payment_id, to_char(i.everee_pay_date,'YYYY-MM-DD') AS pay_date,
            i.paid_at, a.name AS requested_by_name, b.created_at AS initiated_at, i.last_checked_at, i.deposit_returned, i.check_note, i.error_message,
            (i.status<>'paid' AND s.payout_status='paid') AS marked_paid_by_admin
       FROM everee_payment_items i JOIN everee_payment_batches b ON b.id=i.batch_id JOIN pay_statements s ON s.id=i.pay_statement_id LEFT JOIN admin a ON a.id=b.created_by
      WHERE b.pay_run_id=$1 ORDER BY i.id`,
    [runId],
  );
  const full = isSuperAdmin(admin);
  return new Map(
    rows.map((r) => [
      String(r.pay_statement_id),
      full ? {
        provider: "everee",
        systemVerified: r.status === "paid",
        batchId: r.batch_id,
        itemId: r.item_id,
        environment: r.environment,
        status: r.status,
        providerReference: r.everee_payment_id,
        paidOn: r.pay_date,
        confirmedAt: r.paid_at,
        requestedByName: r.requested_by_name,
        initiatedAt: r.initiated_at,
        lastCheckedAt: r.last_checked_at,
        returned: r.deposit_returned,
        ...(r.marked_paid_by_admin && { markedPaidByAdmin: true }),
        needsReview: !r.marked_paid_by_admin && (r.deposit_returned || r.status === "unconfirmed" || r.status === "failed"),
        note: r.status === "paid" ? r.check_note : (r.error_message ?? r.check_note),
      } : {
        provider: "everee",
        systemVerified: r.status === "paid",
        environment: r.environment,
        status: r.status,
        paidOn: r.pay_date,
        returned: r.deposit_returned,
        ...(r.marked_paid_by_admin && { markedPaidByAdmin: true }),
        needsReview: !r.marked_paid_by_admin && (r.deposit_returned || r.status === "unconfirmed" || r.status === "failed"),
      },
    ]),
  );
};

// What was recorded in QuickBooks for each statement of the run (super admin only: it carries QuickBooks IDs). Empty when the tables are not installed.
const quickbooksPaymentsFor = async (db, admin, runId) => {
  if (!isSuperAdmin(admin)) return new Map();
  const { rows: [installed] } = await db.query("SELECT to_regclass('quickbooks_payment_items') IS NOT NULL AS yes");
  if (!installed.yes) return new Map();
  const { rows } = await db.query(
    `SELECT i.pay_statement_id, i.status, i.bill_id, i.bill_payment_id, i.error_message, i.paid_at, to_char(b.paid_on,'YYYY-MM-DD') AS paid_on, b.environment
       FROM quickbooks_payment_items i JOIN quickbooks_payment_batches b ON b.id=i.batch_id WHERE b.pay_run_id=$1 ORDER BY i.id`, [runId]);
  return new Map(rows.map((r) => [String(r.pay_statement_id), {
    provider: "quickbooks", status: r.status, billId: r.bill_id, billPaymentId: r.bill_payment_id, paidOn: r.paid_on, confirmedAt: r.paid_at, environment: r.environment,
    needsReview: r.status === "unconfirmed" || r.status === "failed", note: r.error_message,
  }]));
};

export const reviewRunPayments = async (db, admin, runId) => {
  const review = await reviewRunAsBatch(db, admin, runId);
  const history = (
    await db.query(
      `SELECT i.statement_id,i.driver_type,p.id,to_char(p.paid_on,'YYYY-MM-DD') AS paid_on,p.method,p.reference,p.created_at,a.name AS recorded_by_name
       FROM pay_run_payment_records p JOIN pay_run_payment_items i ON i.payment_record_id=p.id
       JOIN admin a ON a.id=p.recorded_by WHERE p.pay_run_id=$1 ORDER BY p.id`,
      [runId],
    )
  ).rows;
  const providerPayments = await providerPaymentsFor(db, admin, runId);
  const quickbooksPayments = await quickbooksPaymentsFor(db, admin, runId);
  // A legacy mark must be reconciled, never silently treated as a fresh payment confirmation.
  const unpaid = (
    await db.query(
      `SELECT s.id,count(l.id)::int AS earning_lines FROM pay_statements s
    LEFT JOIN pay_statement_lines l ON l.statement_id=s.id AND l.active AND l.line_type='earning'
    WHERE s.pay_run_id=$1 AND s.payout_status<>'paid' GROUP BY s.id`,
      [runId],
    )
  ).rows;
  const changed = invalidWork(
    unpaid,
    await approvedWork(
      db,
      unpaid.map((s) => s.id),
    ),
  );
  const drivers = review.drivers.map((d) => ({
    ...d,
    ...(changed.has(String(d.statementId))
      ? {
          eligible: false,
          blockers: [
            ...d.blockers,
            {
              code: "earnings_changed",
              severity: "blocking",
              message:
                "Included earnings changed or are already marked paid. Review payment history before continuing.",
            },
          ],
        }
      : {}),
    payment:
      history.find((p) => String(p.statement_id) === String(d.statementId)) ??
      null,
    providerPayment: providerPayments.get(String(d.statementId)) ?? null,
    quickbooksPayment: quickbooksPayments.get(String(d.statementId)) ?? null,
  }));
  const eligible = drivers.filter((d) => d.eligible);
  const eligibleTotals = Object.fromEntries(
    Object.keys(review.summary.eligibleTotals).map((key) => [
      key,
      fromCents(eligible.reduce((n, d) => n + toCents(d.amounts[key]), 0)),
    ]),
  );
  return {
    ...review,
    drivers,
    summary: {
      ...review.summary,
      eligible: eligible.length,
      blocked: drivers.length - eligible.length,
      eligibleTotals,
    },
  };
};
