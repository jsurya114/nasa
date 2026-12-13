import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import SignIn from "./components/auth/SignIn.jsx";
import Launch from "./routes/Launch.jsx";
import NotFound from "./components/Admin/NotFound.jsx";
import Loader from "./components/Loader.jsx";

// Lazy-loaded Admin pages
const Dashboard = lazy(() => import("./components/Admin/Dashboard"));
const Jobs = lazy(() => import("./components/Admin/Jobs"));
const RoutesForm = lazy(() => import("./components/Admin/routes-form.jsx"));
const AddUsers = lazy(() => import("./components/Admin/AddUsers.jsx"));
const DoubleStop = lazy(() => import("./components/Admin/DoubleStop.jsx"));
const AddAccessCodePage = lazy(() => import("./components/Admin/AccessCode.jsx"));
const AdminJourney = lazy(() => import("./components/Admin/AdminJorney.jsx"));
const AdminDriverAvailability = lazy(() => import("./components/Admin/AdminDriverAvailability.jsx"));
const AdminDriverAgreements = lazy(() => import("./components/Admin/AdminDriverAgreements.jsx"));
const AdminPaymentSetupOverview = lazy(() => import("./components/Admin/PaymentSetupOverview.jsx"));
const AdminPayroll = lazy(() => import("./components/Admin/Payroll.jsx"));
const AdminPayRuns = lazy(() => import("./components/Admin/PayRuns.jsx"));
const AdminInsights = lazy(() => import("./components/Admin/Insights.jsx"));
const AdminCarrierStatements = lazy(() => import("./components/Admin/CarrierStatements.jsx"));
const AdminInvoices = lazy(() => import("./components/Admin/Invoices.jsx"));
const AdminClaims = lazy(() => import("./components/Admin/Claims.jsx"));
const DailyMatching = lazy(() => import("./components/Admin/dailyMatching/DailyMatching.jsx"));
const Support = lazy(() => import("./components/auth/Support.jsx"));
const DeleteAccount = lazy(() => import("./components/account/DeleteAccount.jsx"));
const DeletionRequests = lazy(() => import("./components/account/DeletionRequests.jsx"));
const AdminProfile = lazy(() => import("./components/Admin/Profile.jsx"));

import ProtectedRoutes from "./routes/admin/ProtectedRoute.jsx";
import AdminPublicOnlyRoute from "./routes/admin/PublicOnlyRoute.jsx";
import SuperAdminRoute from "./routes/admin/SuperAdminRoute.jsx";
import InvoiceRoute from "./routes/admin/InvoiceRoute.jsx";
import PayrollRoute from "./routes/admin/PayrollRoute.jsx";

// Lazy-loaded Driver pages
const Journey = lazy(() => import("./components/Drivers/Journey.jsx"));
const Devlivery = lazy(() => import("./components/Drivers/Delivery.jsx"));
const DriverAccessCodePage = lazy(() => import("./components/Drivers/accessCode.jsx"));
const DriverAvailability = lazy(() => import("./components/Drivers/DriverAvailability.jsx"));
const DriverAgreement = lazy(() => import("./components/Drivers/DriverAgreement.jsx"));
const DriverViewAgreement = lazy(() => import("./components/Drivers/DriverViewAgreement.jsx"));
const DriverPay = lazy(() => import("./components/Drivers/Pay.jsx"));
const DriverPaymentSetup = lazy(() => import("./components/Drivers/PaymentSetup.jsx"));
const DriverQuickbooksSetup = lazy(() => import("./components/Drivers/QuickbooksSetup.jsx"));

import DPublicRoutes from "./routes/driver/DPublicRoutes.jsx";
import DProtectRoutes from "./routes/driver/DProtectedRoutes.jsx";
import AppToaster from "./reuse/AppToaster.jsx";
import "react-toastify/dist/ReactToastify.css";
import UpdatePassword from "./components/Drivers/UpdatePassword.jsx";
import DriverProfile from "./components/Drivers/Profile.jsx";
import useInactivityLogout from "./hooks/useInactivityLogout";
import PushTapRouter from "./native/PushTapRouter.jsx";

function App() {
  useInactivityLogout();
  return (
    <>
      <Router>
        <PushTapRouter />
        <Suspense fallback={<Loader />}>
          <Routes>
            {/* Where the app opens: on to the signed-in area, or to sign-in */}
            <Route path="/" element={<Launch />} />
            {/* One sign-in page for everyone. The old addresses show the same page. */}
            <Route path="/login" element={<SignIn />} />
            <Route path="/support" element={<Support />} />
            <Route element={<AdminPublicOnlyRoute />}>
              <Route path="/admin/login" element={<SignIn />} />
            </Route>

            {/* Admin Protected Routes */}
            <Route element={<ProtectedRoutes />}>
              <Route path="/admin/dashboard" element={<Dashboard />} />
              <Route path="/admin/jobs" element={<Jobs />} />
              <Route path="/admin/routes" element={<RoutesForm />} />
              <Route path="/admin/create-users" element={<AddUsers />} />
              <Route path="/admin/agreements" element={<AdminDriverAgreements />} />
              <Route path="/admin/double-stop" element={<DoubleStop />} />
              <Route path="/admin/manage-access-codes" element={<AddAccessCodePage />} />
              <Route path="/admin/journeys" element={<AdminJourney />} />
              <Route path="/admin/driver-availability" element={<AdminDriverAvailability />} />
              <Route path="/admin/claims" element={<AdminClaims />} />
              <Route path="/admin/profile" element={<AdminProfile />} />
              <Route path="/admin/delete-account" element={<DeleteAccount area="admin" />} />
              <Route element={<SuperAdminRoute />}>
                <Route path="/admin/daily-matching" element={<DailyMatching />} />
                <Route path="/admin/payment-setup" element={<AdminPaymentSetupOverview />} />
                <Route path="/admin/pay-runs" element={<AdminPayRuns />} />
                <Route path="/admin/insights" element={<AdminInsights />} />
                <Route path="/admin/carrier-statements" element={<AdminCarrierStatements />} />
                <Route path="/admin/deletion-requests" element={<DeletionRequests />} />
              </Route>
              <Route element={<PayrollRoute />}>
                <Route path="/admin/payroll" element={<AdminPayroll />} />
              </Route>
              <Route element={<InvoiceRoute />}>
                <Route path="/admin/invoices" element={<AdminInvoices />} />
              </Route>
            </Route>

            {/* Driver Public Routes */}
            <Route element={<DPublicRoutes />}>
              <Route path="/driver/login" element={<SignIn />} />
            </Route>

            {/* Driver Protected Routes */}
            <Route element={<DProtectRoutes />}>
              <Route path="/driver/agreement" element={<DriverAgreement />} />
              <Route path="/driver/view-agreement" element={<DriverViewAgreement />} />
              <Route path="/driver/dashboard" element={<Journey />} />
              <Route path="/driver/access-codes" element={<DriverAccessCodePage />} />
              <Route path="/driver/delivery" element={<Devlivery />} />
              <Route path="/driver/availability" element={<DriverAvailability />} />
              <Route path="/driver/pay" element={<DriverPay />} />
              <Route path="/driver/payment-setup" element={<DriverPaymentSetup />} />
              <Route path="/driver/quickbooks-setup" element={<DriverQuickbooksSetup />} />
              <Route path="/driver/update-password" element={<UpdatePassword />} />
              <Route path="/driver/profile" element={<DriverProfile />} />
              <Route path="/driver/delete-account" element={<DeleteAccount area="driver" />} />
            </Route>

            {/* Catch-all 404 route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <AppToaster />
      </Router>
    </>
  );
}

export default App;