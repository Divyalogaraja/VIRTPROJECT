import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AdminDashboardPage } from './modules/admin/AdminDashboardPage';
import { ForgotPasswordPage } from './modules/authentication/ForgotPasswordPage';
import { LoginPage } from './modules/authentication/LoginPage';
import { ProfilePage } from './modules/authentication/ProfilePage';
import { RegisterPage } from './modules/authentication/RegisterPage';
import { BookingFlowPage } from './modules/bookings/BookingFlowPage';
import { MyBookingsPage } from './modules/bookings/MyBookingsPage';
import { HotelDetailPage } from './modules/hotels/HotelDetailPage';
import { HotelsPage } from './modules/hotels/HotelsPage';
import { LoyaltyPage } from './modules/loyalty/LoyaltyPage';
import { StaffDashboardPage } from './modules/staff/StaffDashboardPage';
import { HomePage } from './pages/HomePage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/hotels" element={<HotelsPage />} />
            <Route path="/hotels/:id" element={<HotelDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ForgotPasswordPage initialStep="reset" />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/book"
              element={
                <ProtectedRoute>
                  <BookingFlowPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bookings"
              element={
                <ProtectedRoute>
                  <MyBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/loyalty"
              element={
                <ProtectedRoute>
                  <LoyaltyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff"
              element={
                <ProtectedRoute allowedRoles={['staff', 'revenue_manager', 'loyalty_admin', 'property_admin']}>
                  <StaffDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['revenue_manager', 'loyalty_admin', 'property_admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
