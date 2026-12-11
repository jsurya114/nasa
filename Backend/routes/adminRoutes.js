import express from 'express'
import { sanitizeRouterParams } from '../middlewares/sanitize.js';
import { upload, uploadAccessCodeImages } from "../middlewares/multerConfig.js"
const router = express.Router()
sanitizeRouterParams(router)
import adminController from '../controllers/admin/adminController.js'
import jobController from '../controllers/admin/jobController.js';
import { createRoute, getRouteById, updateRoute, resetWeeklyCompanyPrices, deleteRoute, toggleRouteStatus, fetchPaginatedRoutes, getAdminRoutes, getRoutesByDriver } from "../controllers/admin/routeController.js"
import { changeStatusUser, createUsers, getUsers, updateUser } from '../controllers/admin/addUserController.js';
import { changeDriverTypes } from '../controllers/admin/driverTypeController.js';
import { createAccessCode, deleteAccessCode } from '../controllers/admin/accessCodeControllers.js';
import { DailyExcelUpload, getUpdatedTempDashboardData } from '../controllers/admin/fileUploadsController.js';
import { deleteDailyChoice, getDailyChoices, putNameMatch, putSubRouteChoice } from '../controllers/admin/dailyMatchController.js';
import { getAccessCodes, updateAccessCode, } from '../controllers/admin/accessCodeControllers.js';
import { changeRoleAdmin, changeStatusAdmin, createAdmins, getAdmins, updateAdmin, getAdminCities, toggleAdminInvoices, toggleAdminPayroll } from '../controllers/admin/addAdminController.js';
import { getPaymentDashboardData, getAllPaymentDashboardData, updatePaymentData, updateWeeklyTempDataToDashboard, payDriver, getSummaryData } from '../controllers/admin/dashboardController.js';
import { getClaims } from '../controllers/admin/claimsController.js';
import adminJourneyController from '../controllers/admin/adminJourneyController.js';
import adminAuth from '../middlewares/adminAuth.js';
import superAdminAuth from '../middlewares/superAdminAuth.js';
import { adminDeletion, deletionReview } from '../controllers/accountDeletionController.js';
import { getAllData, getFilteredDriversByCity, getFilteredRoutesByCity } from '../controllers/admin/dashController.js';
import { getWeeklyTempData, weeklyExcelUpload } from '../controllers/admin/weeklyUploadsController.js';
import { getAnalyticsData } from '../controllers/admin/analyticsController.js';
import adminAvailabilityController from '../controllers/admin/adminavailabilityController.js';
import { loginRateLimit } from '../middlewares/loginRateLimit.js';
import { adminPushTokens } from '../controllers/pushTokenController.js';


router.post('/login', loginRateLimit('admin'), adminController.Login);
router.post('/refresh-token', adminController.RefreshToken);

router.use(adminAuth);

// Account deletion: an admin's own request, and the super admin's list of open requests to complete
router.get('/account-deletion', adminDeletion.status);
router.post('/account-deletion', adminDeletion.request);
router.delete('/account-deletion', adminDeletion.cancel);
router.get('/account-deletions', superAdminAuth, deletionReview.list);
router.post('/account-deletions/:id/complete', superAdminAuth, deletionReview.complete);

router.post('/addjob', superAdminAuth, jobController.addJob);
router.put('/updatejob/:id', superAdminAuth, jobController.updateJob);
router.patch('/:id/status', superAdminAuth, jobController.jobStatus);

router.get('/jobs', jobController.fetchPaginatedJobs)

router.post("/routes", superAdminAuth, createRoute);
router.get("/routes", fetchPaginatedRoutes);
router.get("/routes-list", getAdminRoutes)
router.get("/routes/:id", getRouteById);
router.post("/routes/reset-company-prices", superAdminAuth, resetWeeklyCompanyPrices);
router.put("/routes/:id", updateRoute);
router.patch("/routes/:id/status", toggleRouteStatus);
router.delete("/routes/:id", deleteRoute);
router.get("/routes-by-driver/:driverId", getRoutesByDriver);

router.post('/create-users', createUsers);
router.get('/get-users', getUsers);
router.patch('/toggle-user/:id', changeStatusUser);
router.put('/update-user/:id', updateUser);
// Local or Desi for one or many drivers at once, all in one transaction (any admin, own cities only).
router.patch('/drivers/type', changeDriverTypes);

// The carrier's claims for the admin's own cities (all for a super admin): matched to a driver, or not yet. Read only.
router.get('/claims', getClaims);

router.get('/get-cities', jobController.getCities);
router.get('/get-admin-cities', getAdminCities);

router.post("/create-admin", superAdminAuth, createAdmins);
router.get('/get-admins', superAdminAuth, getAdmins);
router.patch('/toggle-admin/:id', superAdminAuth, changeStatusAdmin);
router.patch('/toggle-admin-role/:id', superAdminAuth, changeRoleAdmin);
router.patch('/toggle-admin-invoices/:id', superAdminAuth, toggleAdminInvoices);
router.patch('/toggle-admin-payroll/:id', superAdminAuth, toggleAdminPayroll);
router.put('/update-admin/:id', superAdminAuth, updateAdmin);

router.post('/doubleStop/dailyFileUpload', upload.single('file'), DailyExcelUpload)

// Remembered choices of the daily upload that finds drivers by name (super admin only)
router.get('/daily-matching', superAdminAuth, getDailyChoices);
router.put('/daily-matching/names', superAdminAuth, putNameMatch);
router.put('/daily-matching/subroutes', superAdminAuth, putSubRouteChoice);
router.delete('/daily-matching/:kind/:id', superAdminAuth, deleteDailyChoice);

router.get("/journeys/paginated", adminJourneyController.fetchPaginatedJourneys);
router.get("/journeys", adminJourneyController.fetchAllJourneys)
router.post("/journey", adminJourneyController.addJourney);
router.put("/journey/:journey_id", adminJourneyController.updateJourney)
router.delete("/journey/:journey_id", adminJourneyController.deleteJourney);

router.get("/drivers", adminJourneyController.fetchAllDrivers)

router.get('/dashboard/data', getAllData)
router.get('/dashboard/drivers-by-city', getFilteredDriversByCity)
router.get('/dashboard/routes-by-city', getFilteredRoutesByCity) // ✅ NEW: Route filter endpoint
router.get('/dashboard/paymentTable', getPaymentDashboardData)
router.get('/dashboard/paymentTableAll', getAllPaymentDashboardData)

// Summary endpoint for total counts
router.get('/dashboard/summary', getSummaryData)

router.post('/dashboard/payDriver', payDriver)

router.post('/doubleStop/weekly-upload', upload.single('file'), weeklyExcelUpload);
router.get('/doubleStop/fetchWeeklyTempData', getWeeklyTempData);
router.post('/doubleStop/update-weekly-excel-to-dashboard', updateWeeklyTempDataToDashboard);

router.get('/doubleStop/tempDashboardData', getUpdatedTempDashboardData);
router.get('/doubleStop/calculatePayment', updatePaymentData);
router.get('/analytics', getAnalyticsData)

// ============================================
// Driver Availability Management (Admin View)
// ============================================

// Get all drivers availability with filters
router.get("/drivers/availability", adminAvailabilityController.getAllDriversAvailability);

// Get available cities for filter dropdown
router.get("/drivers/availability/cities", adminAvailabilityController.getAvailableCities);

// NEW: Get global availability counts (across all pages)
router.get("/drivers/availability/counts", adminAvailabilityController.getGlobalAvailabilityCounts);

// Update specific driver's availability (Admin/Superadmin)
router.put(
  "/drivers/availability/:driverId",
  adminAvailabilityController.updateDriverAvailability
);

// Manual reset all drivers availability (Superadmin only)
router.post(
  "/drivers/availability/reset-all",
  superAdminAuth,
  adminAvailabilityController.manualResetAllDriversAvailability
);

import agreementController from '../controllers/admin/agreementController.js';


router.get('/drivers/agreements', agreementController.getAllAgreements);
router.put('/drivers/:id/agreement/toggle', agreementController.toggleAgreement);
router.post('/logout', adminController.Logout);

// Push notifications: this admin's own phones only (the id comes from the token)
router.post('/push-token', adminPushTokens.register);
router.post('/push-token/remove', adminPushTokens.remove);

router.get('/access-admin', adminController.getUser);

// Access Codes Routes - Available for both admin and superadmin
router.post("/access-codes", uploadAccessCodeImages.array('images', 3), createAccessCode)
router.get("/access-codes/list", getAccessCodes)
router.put("/access-codes/:id", uploadAccessCodeImages.array('images', 3), updateAccessCode)
router.delete("/access-codes/:id", deleteAccessCode) // Delete route added

export default router;