import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Calendar,
  Clock,
  MapPin,
  User,
  Building2,
  LogIn,
  LogOut,
  Sparkles,
  ShieldCheck,
  Search,
  X,
  ChevronRight
} from 'lucide-react';

import {
  fetchPublicAttendanceBootstrap,
  submitStaffAttendance,
} from '../services/api';

const EARTH_RADIUS_METERS = 6371000;

function calculateHaversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const radLat1 = toRad(lat1);
  const radLat2 = toRad(lat2);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10;
}

export default function StaffAttendance() {
  const [staffList, setStaffList] = useState([]);
  const [geofence, setGeofence] = useState(null);
  const [userCoords, setUserCoords] = useState(null);
  const [geoError, setGeoError] = useState('');
  const [isLoadingBootstrap, setIsLoadingBootstrap] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Fitur Ingat Saya di Perangkat Ini (LocalStorage preferensi perangkat staf)
  const [rememberMe, setRememberMe] = useState(() => {
    return localStorage.getItem('sppg_remember_staff') === 'true';
  });

  const [selectedStaffId, setSelectedStaffId] = useState(() => {
    const isRemembered = localStorage.getItem('sppg_remember_staff') === 'true';
    if (isRemembered) {
      const savedId = localStorage.getItem('sppg_saved_staff_id');
      return savedId ? Number(savedId) : '';
    }
    return '';
  });

  const [attendanceType, setAttendanceType] = useState('Masuk');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [submittedStatus, setSubmittedStatus] = useState(null);

  // State untuk Searchable Modal Picker
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState('Semua');

  // Muat daftar pegawai aktif & konfigurasi geofence dari backend
  useEffect(() => {
    let isMounted = true;

    const loadBootstrap = async () => {
      setIsLoadingBootstrap(true);
      try {
        const res = await fetchPublicAttendanceBootstrap();
        if (!isMounted) return;
        const data = res?.data || {};
        const mappedStaff = (data.staff_list || []).map((s) => ({
          id: Number(s.id),
          nama: s.full_name,
          unit_id: s.unit_id,
          unit: s.unit_label,
        }));
        setStaffList(mappedStaff);
        setGeofence(data.geofence || null);
      } catch (err) {
        if (!isMounted) return;
        setSubmitError(err?.message || 'Gagal memuat data presensi dari server.');
      } finally {
        if (isMounted) setIsLoadingBootstrap(false);
      }
    };

    loadBootstrap();
    return () => {
      isMounted = false;
    };
  }, []);

  // Pantau posisi GPS perangkat secara real-time untuk validasi geofence
  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoError('Perangkat tidak mendukung Geolocation.');
      return;
    }

    const onSuccess = (pos) => {
      setUserCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      });
      setGeoError('');
    };

    const onError = (err) => {
      let msg = 'Gagal mendeteksi lokasi GPS perangkat.';
      if (err.code === 1) msg = 'Izin akses lokasi ditolak oleh browser.';
      if (err.code === 2) msg = 'Sinyal GPS tidak tersedia.';
      if (err.code === 3) msg = 'Permintaan lokasi GPS melebihi batas waktu.';
      setGeoError(msg);
    };

    const watchId = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const isInGeofence = useMemo(() => {
    if (!geofence) return true;
    if (!geofence.is_geofence_active) return true;
    if (!userCoords) return false;
    const distance = calculateHaversineMeters(
      userCoords.lat,
      userCoords.lng,
      geofence.latitude,
      geofence.longitude
    );
    return distance <= geofence.radius_meters;
  }, [geofence, userCoords]);

  // Real-time clock timer
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Simpan / Hapus pilihan staf ke localStorage sesuai status rememberMe
  useEffect(() => {
    if (rememberMe && selectedStaffId) {
      localStorage.setItem('sppg_remember_staff', 'true');
      localStorage.setItem('sppg_saved_staff_id', String(selectedStaffId));
    } else if (!rememberMe) {
      localStorage.removeItem('sppg_remember_staff');
      localStorage.removeItem('sppg_saved_staff_id');
    }
  }, [rememberMe, selectedStaffId]);

  // Listener tombol keyboard Esc untuk menutup modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isPickerOpen) {
        setIsPickerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPickerOpen]);

  // Staf yang sedang aktif terpilih
  const selectedStaff = useMemo(() => {
    return staffList.find((s) => s.id === Number(selectedStaffId)) || null;
  }, [staffList, selectedStaffId]);

  const unitFilterCategories = [
    'Semua',
    'Pemorsian',
    'Pengolahan',
    'Distribusi',
    'Kebersihan',
    'Lainnya'
  ];

  // Filter daftar pegawai real-time berdasarkan teks nama dan unit kerja
  const filteredStaffList = useMemo(() => {
    return staffList.filter((staff) => {
      // 1. Pencarian teks nama (case-insensitive)
      const matchesSearch = staff.nama
        .toLowerCase()
        .includes(searchQuery.toLowerCase().trim());
      if (!matchesSearch) return false;

      // 2. Filter Kategori Unit Kerja
      if (selectedUnitFilter === 'Semua') return true;

      const unitLower = (staff.unit || '').toLowerCase();
      if (selectedUnitFilter === 'Pemorsian') {
        return unitLower.includes('pemorsian');
      }
      if (selectedUnitFilter === 'Pengolahan') {
        return unitLower.includes('pengolahan') || unitLower.includes('dapur') || unitLower.includes('masak');
      }
      if (selectedUnitFilter === 'Distribusi') {
        return unitLower.includes('distribusi') || unitLower.includes('logistik') || unitLower.includes('gudang');
      }
      if (selectedUnitFilter === 'Kebersihan') {
        return unitLower.includes('kebersihan') || unitLower.includes('cuci') || unitLower.includes('sanitasi');
      }
      if (selectedUnitFilter === 'Lainnya') {
        const isStandard =
          unitLower.includes('pemorsian') ||
          unitLower.includes('pengolahan') ||
          unitLower.includes('dapur') ||
          unitLower.includes('masak') ||
          unitLower.includes('distribusi') ||
          unitLower.includes('logistik') ||
          unitLower.includes('gudang') ||
          unitLower.includes('kebersihan') ||
          unitLower.includes('cuci') ||
          unitLower.includes('sanitasi');
        return !isStandard;
      }
      return true;
    });
  }, [staffList, searchQuery, selectedUnitFilter]);

  const getInitials = (name) => {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const formatTime = (date) => {
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).replace(/\./g, ':');
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const handleSelectStaff = (staff) => {
    setSelectedStaffId(staff.id);
    setIsPickerOpen(false);
    setSearchQuery('');
    if (submittedStatus) setSubmittedStatus(null);

    if (rememberMe) {
      localStorage.setItem('sppg_remember_staff', 'true');
      localStorage.setItem('sppg_saved_staff_id', String(staff.id));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStaff || !isInGeofence || isSubmitting) return;

    setSubmitError('');
    setSubmittedStatus(null);
    setIsSubmitting(true);

    const latitude = userCoords ? userCoords.lat : geofence?.latitude;
    const longitude = userCoords ? userCoords.lng : geofence?.longitude;

    if (latitude === undefined || longitude === undefined) {
      setSubmitError('Koordinat GPS belum tersedia. Pastikan izin lokasi browser aktif.');
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await submitStaffAttendance({
        staff_id: selectedStaff.id,
        attendance_type: attendanceType,
        latitude,
        longitude,
      });

      const record = response?.data || {};
      const rawTime =
        attendanceType === 'Masuk' ? record.check_in_at : record.check_out_at;
      const timeStr = rawTime ? `${rawTime} WIB` : `${formatTime(currentTime)} WIB`;

      setSubmittedStatus({
        nama: record.staff_name || selectedStaff.nama,
        tipe: attendanceType,
        waktu: timeStr,
      });

      // Jika pegawai memilih untuk tidak diingat di perangkat, kosongkan field
      if (!rememberMe) {
        setSelectedStaffId('');
      }
    } catch (err) {
      setSubmitError(err?.message || 'Gagal mencatat presensi. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F5] text-[#252747] flex flex-col justify-between items-center px-4 py-5 sm:py-8 relative overflow-x-hidden font-sans">

      {/* Top subtle government accent bar */}
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#252747] via-[#D5B45B] to-[#252747] opacity-80" />

      {/* Dekorasi Abstrak Geometris Sudut (Lengkungan & Gelombang Elegan Navy & Gold) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none -z-0" aria-hidden="true">
        {/* Sudut Kanan Atas: Gelombang & Lengkungan Konsentris */}
        <svg
          className="absolute -top-10 -right-10 w-72 h-72 sm:w-96 sm:h-96"
          viewBox="0 0 360 360"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Soft tinted geometric wave */}
          <path
            d="M360 0V260C260 260 180 180 180 0H360Z"
            fill="#D5B45B"
            fillOpacity="0.05"
          />
          {/* Main Gold Wave Stroke */}
          <path
            d="M360 80C240 80 140 180 140 360"
            stroke="#D5B45B"
            strokeWidth="1.8"
            strokeOpacity="0.45"
          />
          {/* Secondary Gold Dashed Line */}
          <path
            d="M360 130C270 130 190 210 190 360"
            stroke="#D5B45B"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            strokeOpacity="0.35"
          />
          {/* Navy Concentric Arc 1 */}
          <circle
            cx="360"
            cy="0"
            r="320"
            stroke="#252747"
            strokeWidth="1.8"
            strokeOpacity="0.22"
          />
          {/* Navy Concentric Arc 2 (Dashed) */}
          <circle
            cx="360"
            cy="0"
            r="240"
            stroke="#252747"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            strokeOpacity="0.18"
          />
          {/* Navy Concentric Arc 3 */}
          <circle
            cx="360"
            cy="0"
            r="160"
            stroke="#252747"
            strokeWidth="1.8"
            strokeOpacity="0.20"
          />
          {/* Tiny Geometric Accent Dots */}
          <circle cx="200" cy="160" r="3" fill="#D5B45B" fillOpacity="0.5" />
          <circle cx="280" cy="80" r="2.5" fill="#252747" fillOpacity="0.3" />
          <circle cx="120" cy="240" r="2" fill="#D5B45B" fillOpacity="0.4" />
        </svg>

        {/* Sudut Kiri Bawah: Gelombang & Lengkungan Geometris */}
        <svg
          className="absolute -bottom-12 -left-12 w-80 h-80 sm:w-96 sm:h-96"
          viewBox="0 0 380 380"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Soft tinted navy curve */}
          <path
            d="M0 380V120C120 120 200 200 200 380H0Z"
            fill="#252747"
            fillOpacity="0.04"
          />
          {/* Navy Sweeping Wave Stroke */}
          <path
            d="M0 160C160 160 260 260 260 380"
            stroke="#252747"
            strokeWidth="1.8"
            strokeOpacity="0.22"
          />
          {/* Gold Concentric Wave Stroke */}
          <path
            d="M0 210C130 210 210 290 210 380"
            stroke="#D5B45B"
            strokeWidth="1.8"
            strokeOpacity="0.45"
          />
          {/* Gold Dashed Accent Line */}
          <path
            d="M0 260C90 260 150 320 150 380"
            stroke="#D5B45B"
            strokeWidth="1.5"
            strokeDasharray="5 5"
            strokeOpacity="0.35"
          />
          {/* Navy Outer Ring */}
          <circle
            cx="0"
            cy="380"
            r="340"
            stroke="#252747"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            strokeOpacity="0.18"
          />
          {/* Tiny Accent Dots */}
          <circle cx="160" cy="220" r="3" fill="#D5B45B" fillOpacity="0.5" />
          <circle cx="80" cy="300" r="2.5" fill="#252747" fillOpacity="0.35" />
        </svg>

        {/* Sudut Kiri Atas: Lengkungan Minimalis Gold */}
        <svg
          className="absolute top-12 -left-8 w-48 h-48 sm:w-56 sm:h-56"
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0 30C60 30 110 80 110 140"
            stroke="#D5B45B"
            strokeWidth="1.6"
            strokeOpacity="0.35"
          />
          <path
            d="M0 70C40 70 70 100 70 140"
            stroke="#252747"
            strokeWidth="1.4"
            strokeDasharray="4 4"
            strokeOpacity="0.2"
          />
          <circle cx="90" cy="110" r="2.5" fill="#D5B45B" fillOpacity="0.45" />
        </svg>

        {/* Sudut Kanan Bawah: Lengkungan Minimalis Navy & Gold */}
        <svg
          className="absolute bottom-16 -right-6 w-52 h-52 sm:w-64 sm:h-64"
          viewBox="0 0 220 220"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M220 80C150 80 100 130 100 200"
            stroke="#252747"
            strokeWidth="1.6"
            strokeOpacity="0.2"
          />
          <path
            d="M220 120C170 120 140 150 140 200"
            stroke="#D5B45B"
            strokeWidth="1.5"
            strokeDasharray="5 5"
            strokeOpacity="0.35"
          />
          <circle cx="130" cy="170" r="2.5" fill="#252747" fillOpacity="0.3" />
        </svg>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-md mx-auto my-auto relative z-10">

        {/* 1. Header Compact & Elegan (Presensi Staff - SPPG Ciomas Pagelaran 2) */}
        <header className="text-center mb-4 sm:mb-5">
          {/* Badge PRESENSI STAFF */}
          <div className="inline-flex items-center px-3 py-1 bg-white border border-slate-200 rounded-full shadow-2xs mb-2">
            <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-600">
              PRESENSI STAFF
            </span>
          </div>

          {/* Judul Utama */}
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#252747]">
            SPPG CIOMAS PAGELARAN 2
          </h1>
        </header>

        {/* 2. Attendance Card (border-radius: 12px, Soft Shadows) */}
        <div className="bg-white rounded-[12px] border border-slate-200/80 shadow-[0_4px_20px_-2px_rgba(37,39,71,0.06),0_2px_6px_-1px_rgba(37,39,71,0.02)] p-5 sm:p-6 transition-all">

          {/* Bagian Waktu Presensi & Status Geofence */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <Clock className="w-3.5 h-3.5 text-[#D5B45B]" strokeWidth={2} />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  WAKTU PRESENSI
                </span>
              </div>
              <div className="flex items-baseline">
                <span className="text-3xl sm:text-4xl font-mono font-bold text-[#252747] tracking-tight tabular-nums">
                  {formatTime(currentTime)}
                </span>
                <span className="text-xs font-semibold text-[#D5B45B] ml-1.5">WIB</span>
              </div>
              <div className="text-xs text-slate-500 font-normal mt-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#D5B45B] shrink-0" strokeWidth={2} />
                <span>{formatDate(currentTime)}</span>
              </div>
            </div>

            {/* Indikator Radius Geofence (Pill-shaped badge: Radius Valid & Area SPPG) */}
            <div className="shrink-0">
              {isInGeofence ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#91B85A]/10 text-[#4c6922] border border-[#91B85A]/30 rounded-full shadow-2xs">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#91B85A] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#91B85A]" />
                  </span>
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[11px] sm:text-xs font-semibold text-[#4c6922]">
                      Radius Valid
                    </span>
                    <span className="text-[10px] font-medium text-[#4c6922]/80">
                      Area SPPG
                    </span>
                  </div>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200/80 rounded-full shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[11px] sm:text-xs font-semibold text-rose-700">
                      Di Luar Radius
                    </span>
                    <span className="text-[10px] font-medium text-rose-600/80">
                      Area SPPG
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Thin horizontal divider line below this section */}
          <div className="border-b border-slate-100 my-4" />

          {/* Notifikasi Error API Presensi */}
          {submitError && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-[10px] text-xs font-semibold flex items-start gap-2.5 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" strokeWidth={2} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Notifikasi Pop-up Sukses */}
          {submittedStatus && (
            <div className="mb-4 bg-[#252747] text-white p-3.5 rounded-[10px] border border-[#252747] shadow-sm flex items-start gap-3 animate-in fade-in duration-200">
              <div className="w-8 h-8 rounded-lg bg-[#91B85A]/20 flex items-center justify-center shrink-0 text-[#91B85A] mt-0.5">
                <CheckCircle2 className="w-4 h-4" strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-xs text-white">Presensi Berhasil</p>
                  <span className="text-[10px] font-medium text-[#D5B45B] bg-[#D5B45B]/15 px-2 py-0.5 rounded-md">
                    {submittedStatus.tipe}
                  </span>
                </div>
                <p className="text-xs text-white/90 font-medium truncate mt-0.5">
                  {submittedStatus.nama}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {submittedStatus.waktu}
                </p>
              </div>
            </div>
          )}

          {/* 3. Formulir Presensi */}
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Field: Nama Pegawai (Borderless soft light grey input box with medium-rounded corners) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  Nama Pegawai
                </label>
                {selectedStaff && (
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="text-[11px] font-medium text-slate-500 hover:text-[#252747] transition-colors cursor-pointer"
                  >
                    Ganti Nama
                  </button>
                )}
              </div>

              {selectedStaff ? (
                /* Tampilan ketika nama sudah dipilih */
                <div
                  onClick={() => setIsPickerOpen(true)}
                  className="w-full bg-[#F1F3F5] hover:bg-[#E9ECEF] rounded-[10px] px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-all shadow-2xs group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#252747]/8 text-[#252747] font-semibold text-xs flex items-center justify-center shrink-0 border border-[#252747]/10">
                      {getInitials(selectedStaff.nama)}
                    </div>
                    <div className="min-w-0 text-left">
                      <p className="font-semibold text-sm text-[#252747] truncate">
                        {selectedStaff.nama}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-medium text-slate-500 group-hover:text-[#252747] transition-colors shrink-0">
                    Ubah
                  </span>
                </div>
              ) : (
                /* Tampilan input trigger ketika belum memilih nama: soft light grey input box */
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="w-full bg-[#F1F3F5] hover:bg-[#E9ECEF] rounded-[10px] pl-10 pr-4 py-3 text-xs sm:text-sm text-left font-normal text-slate-400 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#252747]/10 transition-all cursor-pointer shadow-2xs flex items-center justify-between relative group"
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 group-hover:text-[#252747] transition-colors">
                    <Search className="w-4 h-4" strokeWidth={2} />
                  </div>
                  <span className="truncate">Cari nama...</span>
                </button>
              )}

              {/* Checkbox Ingat Saya di Perangkat Ini */}
              <div className="mt-2.5 flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-[#252747] border-slate-300 focus:ring-[#252747]/20 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600 font-normal">
                    Ingat saya di perangkat ini
                  </span>
                </label>
                {rememberMe && selectedStaff && (
                  <span className="text-[10px] text-[#4c6922] font-medium flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#91B85A]" />
                    Tersimpan
                  </span>
                )}
              </div>
            </div>

            {/* Field: Unit Kerja (Borderless, soft light grey non-editable input box) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  Unit Kerja
                </label>
                {selectedStaff && (
                  <span className="text-[10px] font-medium text-[#D5B45B] flex items-center gap-1 bg-[#D5B45B]/10 px-2 py-0.5 rounded-md border border-[#D5B45B]/20">
                    <Sparkles className="w-3 h-3 text-[#D5B45B]" strokeWidth={2} /> Terdeteksi
                  </span>
                )}
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Building2 className={`w-4 h-4 transition-colors ${selectedStaff ? 'text-[#252747]' : 'text-slate-400'}`} strokeWidth={2} />
                </div>
                <input
                  type="text"
                  readOnly
                  value={selectedStaff ? selectedStaff.unit : 'Otomatis'}
                  className={`w-full rounded-[10px] pl-10 pr-3.5 py-3 text-xs sm:text-sm transition-all shadow-2xs ${selectedStaff
                    ? 'bg-[#91B85A]/10 text-[#252747] font-medium'
                    : 'bg-[#F1F3F5] text-slate-400 italic font-normal'
                    }`}
                />
              </div>
            </div>

            {/* Action Area: Tipe Presensi (Borderless soft grey tray with two toggle buttons side-by-side) */}
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Tipe Presensi
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1F3F5] rounded-[10px]">
                {/* Button Masuk */}
                <button
                  type="button"
                  onClick={() => setAttendanceType('Masuk')}
                  className={`py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${attendanceType === 'Masuk'
                    ? 'bg-[#252747] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-white/60 active:scale-[0.99]'
                    }`}
                >
                  <LogIn className={`w-4 h-4 shrink-0 ${attendanceType === 'Masuk' ? 'text-[#91B85A]' : 'text-slate-400'}`} strokeWidth={2} />
                  <span>Masuk</span>
                </button>

                {/* Button Pulang */}
                <button
                  type="button"
                  onClick={() => setAttendanceType('Pulang')}
                  className={`py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${attendanceType === 'Pulang'
                    ? 'bg-[#252747] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-white/60 active:scale-[0.99]'
                    }`}
                >
                  <LogOut className={`w-4 h-4 shrink-0 ${attendanceType === 'Pulang' ? 'text-[#D5B45B]' : 'text-slate-400'}`} strokeWidth={2} />
                  <span>Pulang</span>
                </button>
              </div>
            </div>

            {/* Tombol: Full-width "✓ Presensi" submit button with medium-rounded corners */}
            <button
              type="submit"
              disabled={!selectedStaff || !isInGeofence || isSubmitting || isLoadingBootstrap}
              className={`w-full py-3.5 px-4 rounded-[10px] text-sm font-medium flex items-center justify-center gap-2 transition-all min-h-[48px] ${selectedStaff && isInGeofence && !isSubmitting && !isLoadingBootstrap
                ? 'bg-[#252747] hover:bg-[#1e203a] active:bg-[#17182c] text-white shadow-md shadow-[#252747]/15 active:scale-[0.99] cursor-pointer'
                : 'bg-[#E2E5E9] text-slate-400 cursor-not-allowed shadow-none'
                }`}
            >
              <CheckCircle2 className={`w-4 h-4 sm:w-5 sm:h-5 ${selectedStaff && isInGeofence && !isSubmitting ? 'text-[#D5B45B]' : 'text-slate-400'}`} strokeWidth={2} />
              <span>{isSubmitting ? 'Menyimpan...' : 'Presensi'}</span>
            </button>
          </form>

          {!isInGeofence && (
            <p className="mt-3 text-center text-xs text-rose-500 font-medium flex items-center justify-center gap-1.5">
              <AlertCircle className="w-4 h-4" strokeWidth={2} /> {geoError || 'Di luar radius kantor SPPG. Presensi dikunci.'}
            </p>
          )}
        </div>

        {/* 4. Footer Area: Outside the bottom of the card, centered small dark grey text */}
        <footer className="text-center mt-5 sm:mt-6 space-y-1">
          <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D5B45B]" strokeWidth={2} />
            <span>Sistem Presensi Geofence Terverifikasi</span>
          </div>
          <p className="text-[11px] text-slate-400 font-normal">
            © 2026 • Hak Cipta Dilindungi
          </p>
        </footer>

      </div>

      {/* =========================================================
          SEARCHABLE MODAL / BOTTOM SHEET PICKER NAMA PEGAWAI
         ========================================================= */}
      {isPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center animate-in fade-in duration-200">

          {/* Backdrop Blur Overlay */}
          <div
            onClick={() => setIsPickerOpen(false)}
            className="fixed inset-0 bg-[#252747]/40 backdrop-blur-xs transition-opacity cursor-pointer"
            aria-label="Tutup pencarian"
          />

          {/* Modal / Bottom Sheet Container */}
          <div className="relative w-full sm:max-w-md max-h-[85vh] sm:max-h-[80vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E5E9EE] flex flex-col overflow-hidden z-10 animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">

            {/* Grab Handle bar (khusus tampilan mobile) */}
            <div className="pt-3 pb-1 sm:hidden flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-200" />
            </div>

            {/* Header Modal */}
            <div className="p-4 sm:p-5 border-b border-[#F0F2F5] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#252747]">
                  Cari & Pilih Nama
                </h3>
                <p className="text-xs text-[#8792A3] font-normal mt-0.5">
                  Sentuh nama untuk presensi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                className="p-1.5 rounded-xl text-[#8792A3] hover:text-[#252747] hover:bg-[#F7F8F5] transition-colors cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Bar Input */}
            <div className="p-3.5 sm:p-4 border-b border-[#F0F2F5] bg-[#F7F8F5]/60">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8792A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama pegawai..."
                  className="w-full bg-white border border-[#E5E9EE] rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm font-normal text-[#252747] placeholder:text-[#8792A3] focus:outline-none focus:ring-2 focus:ring-[#252747]/10 focus:border-[#252747] transition-all shadow-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8792A3] hover:text-[#252747] p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Tab Filter Cepat Unit Kerja */}
            <div className="flex items-center gap-1.5 px-4 py-2 border-b border-[#F0F2F5] overflow-x-auto bg-[#F7F8F5]/40 scrollbar-none">
              {unitFilterCategories.map((category) => {
                const isActive = selectedUnitFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedUnitFilter(category)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${isActive
                      ? 'bg-[#252747] text-white shadow-2xs'
                      : 'bg-white text-[#8792A3] hover:text-[#252747] hover:bg-slate-50 border border-[#E5E9EE]'
                      }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Daftar Pegawai (Bersih tanpa NIP) */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 divide-y divide-[#F0F2F5]">
              {filteredStaffList.length > 0 ? (
                <div className="space-y-1">
                  {filteredStaffList.map((staff) => {
                    const isSelected = selectedStaffId === staff.id;
                    return (
                      <button
                        key={staff.id}
                        type="button"
                        onClick={() => handleSelectStaff(staff)}
                        className={`w-full p-3 rounded-xl flex items-center justify-between gap-3 transition-all text-left cursor-pointer ${isSelected
                          ? 'bg-[#252747]/5 border border-[#252747]/15'
                          : 'hover:bg-[#F7F8F5] border border-transparent'
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Avatar Inisial Lingkaran Warna Soft */}
                          <div className={`w-9 h-9 rounded-full font-semibold text-xs flex items-center justify-center shrink-0 border ${isSelected
                            ? 'bg-[#252747] text-[#D5B45B] border-[#D5B45B]/40'
                            : 'bg-[#252747]/8 text-[#252747] border-[#252747]/10'
                            }`}>
                            {getInitials(staff.nama)}
                          </div>

                          {/* Nama Lengkap & Badge Unit */}
                          <div className="min-w-0">
                            <p className="font-medium text-sm text-[#252747] truncate">
                              {staff.nama}
                            </p>
                            <div className="mt-0.5">
                              <span className="inline-block px-2 py-0.5 text-[10px] font-normal rounded-md bg-[#F7F8F5] text-[#8792A3] border border-[#E5E9EE]">
                                {staff.unit}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Indikator Terpilih */}
                        <div className="shrink-0">
                          {isSelected ? (
                            <div className="w-5 h-5 rounded-full bg-[#252747] text-[#91B85A] flex items-center justify-center shadow-xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#91B85A]" />
                            </div>
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#8792A3]/60" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* State Kosong jika tidak ditemukan */
                <div className="py-12 text-center text-[#8792A3]">
                  <User className="w-10 h-10 mx-auto mb-2 text-[#8792A3]/50" />
                  <p className="font-semibold text-[#252747] text-xs">Nama tidak ditemukan</p>
                  <p className="text-[11px] text-[#8792A3] mt-1 max-w-xs mx-auto font-normal">
                    {searchQuery
                      ? `Tidak ada pegawai dengan nama "${searchQuery}" pada filter "${selectedUnitFilter}".`
                      : `Belum ada pegawai pada kategori unit "${selectedUnitFilter}".`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedUnitFilter('Semua');
                    }}
                    className="mt-3 text-xs font-medium text-[#252747] hover:text-[#D5B45B] underline cursor-pointer"
                  >
                    Reset Filter & Pencarian
                  </button>
                </div>
              )}
            </div>

            {/* Footer Modal Ringkas */}
            <div className="p-3 bg-[#F7F8F5] border-t border-[#F0F2F5] text-center">
              <span className="text-[11px] text-[#8792A3] font-normal">
                Menampilkan {filteredStaffList.length} dari {staffList.length} staf terdaftar
              </span>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
