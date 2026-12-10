import React from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import Navbar from './components/common/Navbar';
import ProtectedRoute from './components/common/ProtectedRoute';
import SiteFooter from './components/common/SiteFooter';
import PrivacyConsentGate from './components/common/PrivacyConsentGate';
import ExplorePage from './pages/customer/ExplorePage';
import PackageLandingPage from './pages/customer/PackageLandingPage';
import PayInstallmentPage from './pages/customer/PayInstallmentPage';
import DemoWalletPage from './pages/customer/DemoWalletPage';
import CheckoutPage from './pages/customer/CheckoutPage';
import EditBookingPage from './pages/customer/EditBookingPage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import TripMatcherPage from './pages/customer/TripMatcherPage';
import SkyBotPage from './pages/customer/SkyBotPage';
import AdminSidebar from './components/admin/AdminSideBar';
import AdminDashboard from './pages/admin/AdminDashBoard';
import AdminPackagesPage from './pages/admin/AdminPackagesPage';
import AdminPackageFormPage from './pages/admin/AdminPackageFormPage';
import AdminBookingsPage from './pages/admin/AdminBookingsPage';
import AdminPromotionsPage from './pages/admin/AdminPromotionsPage';
import AdminPromotionFormPage from './pages/admin/AdminPromotionFormPage';
import AdminInquiriesPage from './pages/admin/AdminInquiriesPage';
import AdminFollowUpsPage from './pages/admin/AdminFollowUpsPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import CustomerAccountsPage from './pages/admin/CustomerAccountsPage';
import ManageStaffPage from './pages/admin/ManageStaffPage';
import MyToursPage from './pages/admin/MyToursPage';
import LoginPage from './pages/auth/LoginPage';
import StaffLoginPage from './pages/auth/StaffLoginPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import ChangePasswordPage from './pages/auth/ChangePasswordPage';
import ProfileSettingsPage from './pages/common/ProfileSettingsPage';
import PrivacyPolicyPage from './pages/common/PrivacyPolicyPage';



// Only 3 roles exist now: customer, csr, admin. Staff = csr and admin.
const STAFF_ROLES = ['csr', 'admin'];



function CustomerLayout() {
  const { pathname } = useLocation();

  // Explore and package pages are full-width (Klook-style); other pages keep the padded container
  const fullWidth = pathname === '/' || pathname === '/packages' || pathname.startsWith('/packages/');

  return (
    <div className={`min-h-screen flex flex-col ${fullWidth ? 'bg-white' : 'bg-gray-50'}`}>
      <a href="#customer-content" className="skip-link">Skip to content</a>
      <Navbar />
      <main id="customer-content" className={`flex-1 ${fullWidth ? '' : 'customer-shell mx-auto w-full px-4 py-6'}`}>
        <Outlet />
      </main>
      <SiteFooter />
      <PrivacyConsentGate />
    </div>
  );
}



function AdminLayout() {
  return (
    <div className="staff-layout min-h-screen">
      <a href="#staff-content" className="skip-link">Skip to content</a>
      <AdminSidebar />
      <main id="staff-content" className="staff-main min-w-0">
        <Outlet />
      </main>
    </div>
  );
}



export default function App() {
  return (
    <AuthProvider>
      <CurrencyProvider>
      <Router>
        <Routes>

          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/login" element={<StaffLoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="/demo-wallet" element={<DemoWalletPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />

          <Route element={<CustomerLayout />}>
            <Route path="/" element={<ExplorePage />} />
            <Route path="/packages" element={<ExplorePage />} />
            <Route path="/packages/:id" element={<PackageLandingPage />} />
            <Route path="/trip-matcher" element={<TripMatcherPage />} />
            <Route path="/chat" element={<SkyBotPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<CustomerDashboard />} />
              <Route path="/pay/:installmentId" element={<PayInstallmentPage />} />
              <Route path="/checkout/:packageId" element={<CheckoutPage />} />
              <Route path="/bookings/:bookingId/edit" element={<EditBookingPage />} />

              <Route path="/profile" element={<ProfileSettingsPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={STAFF_ROLES} />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/admin/packages" element={<AdminPackagesPage />} />
              <Route path="/admin/packages/new" element={<AdminPackageFormPage />} />
              <Route path="/admin/packages/:id/edit" element={<AdminPackageFormPage />} />
              <Route path="/admin/bookings" element={<AdminBookingsPage />} />
              <Route path="/admin/promotions" element={<AdminPromotionsPage />} />
              <Route path="/admin/promotions/new" element={<AdminPromotionFormPage />} />
              <Route path="/admin/promotions/:id/edit" element={<AdminPromotionFormPage />} />
              <Route path="/admin/inquiries" element={<AdminInquiriesPage />} />
              <Route path="/admin/follow-ups" element={<AdminFollowUpsPage />} />
              <Route path="/admin/reports" element={<AdminReportsPage />} />
              <Route path="/admin/my-tours" element={<MyToursPage />} />
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/admin/staff" element={<ManageStaffPage />} />
                <Route path="/admin/customers" element={<CustomerAccountsPage />} />
              </Route>
              <Route path="/admin/profile" element={<ProfileSettingsPage />} />
            </Route>
          </Route>

        </Routes>
      </Router>
      </CurrencyProvider>
    </AuthProvider>
  );
}
