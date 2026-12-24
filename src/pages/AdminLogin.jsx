import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  User,
  Lock,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { loginAdmin } from '../services/api';

// Sakelar fitur bantuan kredensial demo sementara (ubah ke false atau hapus setelah presentasi)
const IS_DEMO_MODE = true;

export default function AdminLogin({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Pastikan kolom input & checkbox selalu dalam kondisi default bersih saat dimuat / dipulihkan dari bfcache
  useEffect(() => {
    const resetFormFields = () => {
      setUsername('');
      setPassword('');
      setShowPassword(false);
      setRememberMe(false);
      setErrorMessage('');
      setIsLoading(false);
    };

    resetFormFields();

    const handlePageShow = (event) => {
      if (event.persisted) {
        resetFormFields();
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleUseDemoCredentials = () => {
    setUsername('admin');
    setPassword('admin123');
    setErrorMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    const shouldRemember = rememberMe;

    try {
      const response = await loginAdmin({
        username: username.trim(),
        password: password.trim(),
        remember_me: shouldRemember,
      });

      const authData = response?.data || {};
      if (!authData.token) {
        throw new Error('Token autentikasi tidak diterima dari server.');
      }

      setUsername('');
      setPassword('');
      setIsLoading(false);
      onLoginSuccess({
        token: authData.token,
        admin: authData.admin || null,
        rememberMe: shouldRemember,
      });
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setErrorMessage(
        err?.message || 'Username atau kata sandi tidak sesuai. Silakan periksa kembali.'
      );
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F5] text-[#252747] flex flex-col justify-center items-center px-4 py-8 relative overflow-x-hidden font-sans">

      {/* Top subtle government accent bar */}
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#252747] via-[#D5B45B] to-[#252747] opacity-80" />

      {/* Dekorasi Abstrak Geometris Sudut (Lengkungan & Gelombang Elegan Navy & Gold) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none -z-0" aria-hidden="true">
        {/* Sudut Kanan Atas */}
        <svg
          className="absolute -top-10 -right-10 w-72 h-72 sm:w-96 sm:h-96"
          viewBox="0 0 360 360"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M360 0V260C260 260 180 180 180 0H360Z"
            fill="#D5B45B"
            fillOpacity="0.05"
          />
          <path
            d="M360 80C240 80 140 180 140 360"
            stroke="#D5B45B"
            strokeWidth="1.8"
            strokeOpacity="0.45"
          />
          <path
            d="M360 130C270 130 190 210 190 360"
            stroke="#D5B45B"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            strokeOpacity="0.35"
          />
          <circle
            cx="360"
            cy="0"
            r="320"
            stroke="#252747"
            strokeWidth="1.8"
            strokeOpacity="0.22"
          />
          <circle
            cx="360"
            cy="0"
            r="240"
            stroke="#252747"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            strokeOpacity="0.18"
          />
          <circle cx="200" cy="160" r="3" fill="#D5B45B" fillOpacity="0.5" />
          <circle cx="280" cy="80" r="2.5" fill="#252747" fillOpacity="0.3" />
        </svg>

        {/* Sudut Kiri Bawah */}
        <svg
          className="absolute -bottom-12 -left-12 w-80 h-80 sm:w-96 sm:h-96"
          viewBox="0 0 380 380"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0 380V120C120 120 200 200 200 380H0Z"
            fill="#252747"
            fillOpacity="0.04"
          />
          <path
            d="M0 160C160 160 260 260 260 380"
            stroke="#252747"
            strokeWidth="1.8"
            strokeOpacity="0.22"
          />
          <path
            d="M0 210C130 210 210 290 210 380"
            stroke="#D5B45B"
            strokeWidth="1.8"
            strokeOpacity="0.45"
          />
          <circle
            cx="0"
            cy="380"
            r="340"
            stroke="#252747"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            strokeOpacity="0.18"
          />
          <circle cx="160" cy="220" r="3" fill="#D5B45B" fillOpacity="0.5" />
        </svg>
      </div>

      <div className="w-full max-w-md relative z-10">

        {/* Card Utama Login Admin (border-radius: 12px, soft shadows) */}
        <div className="bg-white rounded-[12px] border border-slate-200/80 shadow-[0_4px_20px_-2px_rgba(37,39,71,0.06),0_2px_6px_-1px_rgba(37,39,71,0.02)] p-6 sm:p-8 transition-all">

          {/* Top Brand Area */}
          <div className="text-center mb-6">
            {/* Small dark blue shield icon with a gold border inside a rounded square badge */}
            <div className="w-12 h-12 rounded-xl bg-[#252747] text-[#D5B45B] border border-[#D5B45B]/40 flex items-center justify-center mx-auto mb-3 shadow-sm">
              <ShieldCheck className="w-6 h-6 text-[#D5B45B]" strokeWidth={2} />
            </div>

            {/* "ADMIN" in bold, large navy-blue typography */}
            <h1 className="text-xl sm:text-2xl font-bold text-[#252747] tracking-tight">
              ADMIN
            </h1>

            {/* "SPPG Ciomas Pagelaran 2" in a smaller, regular font */}
            <p className="text-xs text-slate-500 mt-1 font-normal">
              SPPG Ciomas Pagelaran 2
            </p>
          </div>

          {/* Alert Error jika login gagal */}
          {errorMessage && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-[10px] text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" strokeWidth={2} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form Area */}
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">

            {/* Field: Username */}
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Username
              </label>
              <div className="relative group">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 group-focus-within:text-[#252747] transition-colors">
                  <User className="w-4 h-4" strokeWidth={2} />
                </div>
                <input
                  type="text"
                  name="admin_username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  autoComplete="off"
                  className="w-full bg-[#F1F3F5] hover:bg-[#E9ECEF] rounded-[10px] pl-10 pr-3.5 py-3 text-xs sm:text-sm font-normal text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252747]/10 transition-all shadow-2xs"
                  required
                  autoFocus
                />
              </div>
            </div>

            {/* Field: Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Password
              </label>
              <div className="relative group">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 group-focus-within:text-[#252747] transition-colors">
                  <Lock className="w-4 h-4" strokeWidth={2} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="admin_password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="new-password"
                  className="w-full bg-[#F1F3F5] hover:bg-[#E9ECEF] rounded-[10px] pl-10 pr-10 py-3 text-xs sm:text-sm font-normal text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252747]/10 transition-all shadow-2xs"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-[#252747] transition-colors cursor-pointer"
                  tabIndex={-1}
                  title={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={2} /> : <Eye className="w-4 h-4" strokeWidth={2} />}
                </button>
              </div>
            </div>

            {/* Checkbox: Ingat sesi di perangkat ini (Default: false) */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-[#252747] border-slate-300 focus:ring-[#252747]/20 cursor-pointer"
                />
                <span className="text-xs text-slate-600 font-normal">
                  Remember Me
                </span>
              </label>
            </div>

            {/* Button & Action Area: Full-width solid deep navy-blue button */}
            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-4 rounded-[10px] text-sm font-bold text-white flex items-center justify-center transition-all min-h-[48px] ${isLoading
                  ? 'bg-slate-400 cursor-wait'
                  : 'bg-[#252747] hover:bg-[#1e203a] active:bg-[#17182c] shadow-md shadow-[#252747]/15 active:scale-[0.99] cursor-pointer'
                }`}
            >
              <span>{isLoading ? 'Verifying...' : 'Login'}</span>
            </button>
          </form>

          {/* Kartu Kredensial Akses Demo Sementara (Dikendalikan oleh IS_DEMO_MODE) */}
          {IS_DEMO_MODE && (
            <div className="mt-4 p-3 rounded-[10px] bg-[#F7F8F5] border border-slate-200/80 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#252747] leading-tight">
                  Kredensial Akses Demo
                </p>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                  User: <span className="font-semibold text-[#252747]">admin</span> • Sandi:{' '}
                  <span className="font-semibold text-[#252747]">admin123</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseDemoCredentials}
                className="shrink-0 px-3 py-1.5 rounded-[8px] text-[11px] font-semibold bg-white hover:bg-[#252747] text-[#252747] hover:text-white border border-slate-200 hover:border-[#252747] shadow-2xs transition-all cursor-pointer active:scale-[0.98]"
              >
                Gunakan
              </button>
            </div>
          )}

        </div>

        {/* Tautan Kembali ke Presensi Staf */}
        <div className="text-center mt-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-normal text-slate-500 hover:text-[#252747] transition-colors"
          >
            <span>← Kembali ke Layar Presensi Staf</span>
          </Link>
        </div>

      </div>
    </div>
  );
}
