import React, { useState } from "react";
import axios from "../../redux/slice/axiosInstance";

// Lets a driver who is held for review start Everee setup again (super admin only; the server checks the role, the city and the driver again).
// It asks once before doing it, because the driver is only released: if the cause is not fixed, they are held again.

const BUTTON = "min-h-11 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-brand disabled:opacity-50";

export default function ResetSetupButton({ driver, cityId, onReset }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const reset = async () => {
    setBusy(true); setError(null);
    try {
      await axios.post("/admin/payroll/everee/workers/reset", { cityId: Number(cityId), driverId: driver.driverId });
      onReset(driver);
    } catch (err) {
      setError(err.response?.data?.message ?? "The setup could not be reset. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      {!asking && <button type="button" className={BUTTON} onClick={() => setAsking(true)}>Reset setup</button>}
      {asking && (
        <div role="group" aria-label="Confirm reset" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <p>Fix the cause first, for example a phone number or email shared with another driver, or {driver.name} will be held again. Nothing is changed in Everee.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} onClick={reset} disabled={busy}>{busy ? "Resetting…" : "Yes, reset"}</button>
            <button type="button" className={BUTTON} onClick={() => { setAsking(false); setError(null); }} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
