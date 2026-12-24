import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import StaffAttendance from './pages/StaffAttendance';
import AdminDashboard from './pages/AdminDashboard';
import AdminLogin from './pages/AdminLogin';
import {
  AUTH_EXPIRED_EVENT,
  hasActiveAdminSession,
  persistAdminSession,
  clearAdminSessionStorage,
  logoutAdmin,
} from './services/api';

function ProtectedAdminRoute({ isAuthenticated, children }) {
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnlyLoginRoute({ isAuthenticated, children }) {
  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  return children;
}

export default function App() {
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(hasActiveAdminSession);

  // Jika token JWT kedaluwarsa / tidak valid (401), sinkronkan state login ke false
  useEffect(() => {
    const handleAuthExpired = () => {
      clearAdminSessionStorage();
      setIsAdminAuthenticated(false);
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, []);

  const handleAdminLogin = ({ token, admin, rememberMe = false }) => {
    persistAdminSession({ token, admin, rememberMe });
    setIsAdminAuthenticated(true);
  };

  const handleAdminLogout = async () => {
    try {
      await logoutAdmin();
    } catch {
      // Tetap lanjutkan pembersihan sesi lokal meski request logout gagal
    } finally {
      clearAdminSessionStorage();
      setIsAdminAuthenticated(false);
    }
  };

  return (
    <Routes>
      <Route path="/" element={<StaffAttendance />} />
      <Route
        path="/login"
        element={
          <PublicOnlyLoginRoute isAuthenticated={isAdminAuthenticated}>
            <AdminLogin onLoginSuccess={handleAdminLogin} />
          </PublicOnlyLoginRoute>
        }
      />
      <Route
        path="/admin/dashboard/:menu?"
        element={
          <ProtectedAdminRoute isAuthenticated={isAdminAuthenticated}>
            <AdminDashboard onLogout={handleAdminLogout} />
          </ProtectedAdminRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <Navigate
            to={isAdminAuthenticated ? '/admin/dashboard' : '/login'}
            replace
          />
        }
      />
      <Route
        path="/admin/*"
        element={
          <Navigate
            to={isAdminAuthenticated ? '/admin/dashboard' : '/login'}
            replace
          />
        }
      />
    </Routes>
  );
}
