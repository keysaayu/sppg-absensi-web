import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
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

  const todayIndonesian = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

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
    <div className="min-h-[100dvh] min-[900px]:h-[100dvh] w-full flex flex-col min-[900px]:flex-row bg-white text-[#1C2420] font-sans overflow-x-hidden min-[900px]:overflow-hidden">

      {/* Panel Kiri (Desktop ~36%, full tinggi layar): Latar Navy Gelap BGN #071E49 */}
      <aside className="w-full min-[900px]:w-[36%] min-[900px]:h-screen bg-[#071E49] text-white px-6 py-6 sm:px-8 sm:py-7 min-[900px]:px-10 min-[900px]:py-11 xl:px-12 xl:py-12 flex flex-col justify-between text-left shrink-0">
        {/* 1. Bagian ATAS: Logo Resmi SPPG + Judul */}
        <div className="border-b border-white/15 pb-4 min-[900px]:pb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
            <img
              src="/logo-sppg.png"
              alt="Logo SPPG"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wider uppercase text-white/60">
              SISTEM PRESENSI
            </p>
            <h1 className="text-lg sm:text-xl font-bold leading-snug tracking-tight text-white mt-0.5">
              SPPG Ciomas Pagelaran 2
            </h1>
          </div>
        </div>

        {/* 2. Bagian TENGAH (Pas di tengah secara vertikal di desktop) */}
        <div className="mt-5 min-[900px]:mt-0 min-[900px]:flex-1 min-[900px]:flex min-[900px]:flex-col min-[900px]:justify-center min-[900px]:py-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Panel Admin
          </h2>
          <p className="text-sm text-white/75 leading-relaxed max-w-xs mt-2.5">
            Kelola data pegawai, unit kerja, titik lokasi, dan rekap kehadiran.
          </p>
        </div>

        {/* 3. Bagian BAWAH */}
        <div className="mt-5 min-[900px]:mt-0">
          <p className="text-xs text-white/50 font-normal">
            {todayIndonesian}
          </p>
        </div>
      </aside>

      {/* Panel Kanan (Desktop ~64%, latar putih polos tanpa kartu atau bayangan) */}
      <main className="w-full min-[900px]:w-[64%] flex-1 bg-white flex flex-col px-6 py-6 sm:px-10 sm:py-8 min-[900px]:px-12 min-[900px]:py-9">

        {/* Pojok Kiri Atas Panel Kanan: Tautan Kembali */}
        <div className="shrink-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#55625B] hover:text-[#071E49] transition-colors"
          >
            <span>← Kembali ke presensi staf</span>
          </Link>
        </div>

        {/* Form di Tengah Panel Kanan (max-w-[400px], tanpa border card / shadow) */}
        <div className="flex-1 flex items-center justify-center py-7 min-[900px]:py-0">
          <div className="w-full max-w-[400px] mx-auto">
            <h2 className="text-2xl sm:text-[28px] font-bold text-[#1C2420] tracking-tight mb-6">
              Masuk sebagai admin
            </h2>

            {/* Alert Error jika login gagal */}
            {errorMessage && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-[12px] text-sm font-medium flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" strokeWidth={2} />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              {/* Field: Nama pengguna */}
              <div>
                <label
                  htmlFor="admin_username"
                  className="block text-sm font-semibold text-[#1C2420] mb-1.5"
                >
                  Nama pengguna
                </label>
                <input
                  id="admin_username"
                  type="text"
                  name="admin_username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nama pengguna"
                  autoComplete="off"
                  className="w-full h-[50px] bg-white border border-[#D5DDD8] rounded-[12px] px-4 text-sm sm:text-[15px] font-normal text-[#1C2420] placeholder:text-[#7D8A83] focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-[#071E49] focus:border-[#071E49] transition-colors"
                  required
                  autoFocus
                />
              </div>

              {/* Field: Kata sandi */}
              <div>
                <label
                  htmlFor="admin_password"
                  className="block text-sm font-semibold text-[#1C2420] mb-1.5"
                >
                  Kata sandi
                </label>
                <div className="relative">
                  <input
                    id="admin_password"
                    type={showPassword ? 'text' : 'password'}
                    name="admin_password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Kata sandi"
                    autoComplete="new-password"
                    className="w-full h-[50px] bg-white border border-[#D5DDD8] rounded-[12px] pl-4 pr-12 text-sm sm:text-[15px] font-normal text-[#1C2420] placeholder:text-[#7D8A83] focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-[#071E49] focus:border-[#071E49] transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-4 text-[#55625B] hover:text-[#1C2420] transition-colors cursor-pointer"
                    tabIndex={-1}
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" strokeWidth={1.8} />
                    ) : (
                      <Eye className="w-5 h-5" strokeWidth={1.8} />
                    )}
                  </button>
                </div>
              </div>

              {/* Checkbox: Ingat saya */}
              <div className="pt-0.5">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D5DDD8] accent-[#071E49] cursor-pointer"
                  />
                  <span className="text-sm font-medium text-[#55625B]">
                    Ingat saya
                  </span>
                </label>
              </div>

              {/* Tombol Utama: Masuk */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-[52px] rounded-[12px] bg-[#D1B06C] hover:bg-[#C29E56] active:bg-[#B38E46] disabled:opacity-65 disabled:cursor-wait text-[#071E49] text-[15px] font-bold flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span>{isLoading ? 'Memverifikasi...' : 'Masuk'}</span>
                </button>
              </div>
            </form>

            {/* Kotak Ringkas Kredensial Akses Demo */}
            {IS_DEMO_MODE && (
              <div className="mt-4 px-3.5 py-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#D5DDD8] flex items-center justify-between gap-3">
                <div className="min-w-0 text-xs">
                  <span className="text-[#55625B]">Kredensial Akses Demo: </span>
                  <span className="font-semibold text-[#1C2420]">admin / admin123</span>
                </div>
                <button
                  type="button"
                  onClick={handleUseDemoCredentials}
                  className="shrink-0 px-3 py-1.5 rounded-[8px] text-xs font-semibold bg-white hover:bg-[#071E49] text-[#1C2420] hover:text-white border border-[#D5DDD8] hover:border-[#071E49] transition-colors cursor-pointer"
                >
                  Gunakan
                </button>
              </div>
            )}
          </div>
        </div>

      </main>
    </div>
  );
}
