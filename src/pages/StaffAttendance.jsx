import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  User,
  Building2,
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

  const formatClockHHMM = (date) => {
    return date
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace(/\./g, ':');
  };

  const formatTime = (date) => {
    return date
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      .replace(/\./g, ':');
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const handleSelectStaff = (staff) => {
    setSelectedStaffId(staff.id);
    setIsPickerOpen(false);
    setSearchQuery('');
    if (submittedStatus) setSubmittedStatus(null);
    if (submitError) setSubmitError('');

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

  const maxRadiusLabel = geofence?.radius_meters ?? 50;
  const locationStatusText = isInGeofence
    ? `Kamu di dalam area SPPG (maks. ${maxRadiusLabel} m)`
    : geoError || `Di luar area SPPG (maks. ${maxRadiusLabel} m)`;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-white text-[#1C2420] font-sans overflow-x-hidden">

      {/* =========================================================
          PANEL KIRI (Desktop ~36% / Mobile: Header Ramping di Atas)
         ========================================================= */}
      <aside className="relative overflow-hidden w-full lg:w-[36%] lg:min-h-screen bg-[#071E49] text-white px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-11 xl:px-12 xl:py-12 flex flex-col justify-between shrink-0">

        {/* Tekstur titik-titik halus agar panel navy tidak terlihat polos */}
        <div
          className="pointer-events-none absolute inset-0 opacity-5"
          style={{
            backgroundImage: 'radial-gradient(circle, #FFFFFF 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />

        {/* 1. Bagian ATAS: Logo Resmi SPPG + Judul Instansi + Garis Pemisah Tipis */}
        <div className="relative z-10 border-b border-white/15 pb-4 lg:pb-6 flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-white p-1 shadow-sm flex items-center justify-center shrink-0">
            <img
              src="/logo-sppg.png"
              alt="Logo SPPG Badan Gizi Nasional"
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="text-base sm:text-lg lg:text-xl font-bold tracking-tight text-white leading-snug">
            SPPG Ciomas Pagelaran 2
          </h1>
        </div>

        {/* 2. Bagian TENGAH: Jam Digital Besar, Tanggal, Info Lokasi, & Badge Status */}
        <div className="relative z-10 mt-4 lg:mt-0 lg:flex-1 lg:flex lg:flex-col lg:justify-center lg:py-8">
          <div className="flex flex-wrap items-end justify-between gap-3 lg:flex-col lg:items-start lg:gap-0">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-4xl sm:text-5xl lg:text-[74px] xl:text-[84px] font-bold tracking-tight leading-none text-white tabular-nums"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatClockHHMM(currentTime)}
                </span>
                <span className="text-xs sm:text-sm lg:text-lg font-semibold text-white/75 tracking-wide">
                  WIB
                </span>
              </div>
              <p className="text-xs sm:text-sm lg:text-base text-white/85 font-normal mt-1.5 lg:mt-3">
                {formatDate(currentTime)}
              </p>
              <p className="text-xs sm:text-sm text-white/70 font-normal mt-1 lg:mt-2">
                Ciomas, Pagelaran, Bogor • Radius maks. {maxRadiusLabel} m
              </p>
            </div>

            {/* Badge Compact Status Geofencing */}
            <div className="shrink-0 lg:mt-5">
              {isInGeofence ? (
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-medium text-white">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#92D05D] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#92D05D]" />
                  </span>
                  <span>Radius Valid</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-300/35 text-xs font-medium text-white">
                  <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                  <span>Di Luar Radius</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3. Bagian BAWAH: Teks Kecil Redup */}
        <div className="relative z-10 mt-4 lg:mt-0">
          <p className="text-xs text-white/40 font-normal">
            Sistem Presensi Geofence
          </p>
        </div>
      </aside>

      {/* =========================================================
          PANEL KANAN (Desktop ~64% / Mobile: Form Penuh di Bawah)
         ========================================================= */}
      <main className="w-full lg:w-[64%] flex-1 bg-white flex flex-col justify-start lg:justify-center px-5 py-7 sm:px-8 sm:py-10 lg:px-14 xl:px-20 lg:py-12">
        <div className="w-full max-w-[440px] mx-auto">

          {/* Heading & Sub-heading */}
          <header className="mb-6 sm:mb-7">
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#1C2420] leading-tight">
              Selamat datang
            </h2>
            <p className="text-sm text-[#5A6560] font-normal mt-1.5">
              Cari namamu, lalu catat kehadiran.
            </p>
          </header>

          {/* Notifikasi Error API Presensi */}
          {submitError && (
            <div className="mb-5 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" strokeWidth={2} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Notifikasi Sukses Presensi */}
          {submittedStatus && (
            <div className="mb-5 bg-[#071E49] text-white px-4 py-3.5 rounded-xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0 text-[#92D05D] mt-0.5">
                <CheckCircle2 className="w-4 h-4" strokeWidth={2.2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-xs sm:text-sm text-white">Presensi Berhasil</p>
                  <span className="text-[11px] font-semibold text-[#071E49] bg-[#D1B06C] px-2 py-0.5 rounded-md">
                    {submittedStatus.tipe}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-white/95 font-medium truncate mt-0.5">
                  {submittedStatus.nama}
                </p>
                <p className="text-xs text-white/75 mt-0.5 tabular-nums">
                  {submittedStatus.waktu}
                </p>
              </div>
            </div>
          )}

          {/* Formulir Presensi */}
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Field 1: Nama */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-[#1C2420]">
                  Nama
                </label>
                {selectedStaff && (
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="text-xs font-medium text-[#071E49] hover:underline cursor-pointer"
                  >
                    Ubah nama
                  </button>
                )}
              </div>

              {selectedStaff ? (
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="w-full bg-white hover:bg-[#F8FAFC] border border-[#D5DDD8] focus:border-[#071E49] focus:outline-none focus:ring-2 focus:ring-[#071E49]/15 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#071E49]/10 text-[#071E49] font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(selectedStaff.nama)}
                    </div>
                    <span className="font-semibold text-sm text-[#1C2420] truncate">
                      {selectedStaff.nama}
                    </span>
                  </div>
                  <Search className="w-4 h-4 text-[#74827B] shrink-0" strokeWidth={2} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="w-full bg-white hover:bg-[#F8FAFC] border border-[#D5DDD8] focus:border-[#071E49] focus:outline-none focus:ring-2 focus:ring-[#071E49]/15 rounded-xl pl-10 pr-4 py-3 text-sm text-left text-[#7D8A83] transition-colors cursor-pointer relative flex items-center"
                >
                  <Search
                    className="w-4 h-4 text-[#7D8A83] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2}
                  />
                  <span className="truncate">Ketik nama kamu</span>
                </button>
              )}

              {/* Checkbox: Ingat saya di perangkat ini */}
              <div className="mt-2.5 flex items-center justify-between">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D5DDD8] accent-[#071E49] cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm text-[#4A5650] font-normal">
                    Ingat saya di perangkat ini
                  </span>
                </label>
                {rememberMe && selectedStaff && (
                  <span className="text-[11px] text-[#2E7D32] font-medium flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" />
                    Tersimpan
                  </span>
                )}
              </div>
            </div>

            {/* Field 2: Unit Kerja (Read-Only Auto-Fill) */}
            <div>
              <label className="block text-sm font-semibold text-[#1C2420] mb-1.5">
                Unit Kerja
              </label>
              <div className="relative">
                <Building2
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                    selectedStaff && selectedStaff.unit ? 'text-[#071E49]' : 'text-[#8B9791]'
                  }`}
                  strokeWidth={2}
                />
                <input
                  type="text"
                  readOnly
                  value={selectedStaff ? (selectedStaff.unit || '') : ''}
                  placeholder="Otomatis terisi setelah nama dipilih"
                  className={`w-full rounded-xl border border-[#D5DDD8] pl-10 pr-4 py-3 text-sm transition-colors focus:outline-none ${
                    selectedStaff && selectedStaff.unit
                      ? 'bg-[#F8FAFC] text-[#1C2420] font-medium'
                      : 'bg-[#F8FAFC] text-[#1C2420] placeholder:text-[#8B9791]'
                  }`}
                />
              </div>
            </div>

            {/* Field 3: Segmented Toggle Masuk / Pulang (Single clean container border) */}
            <div>
              <div className="grid grid-cols-2 p-1 rounded-xl border border-[#D5DDD8] bg-[#F8FAFC]">
                <button
                  type="button"
                  onClick={() => setAttendanceType('Masuk')}
                  className={`py-2.5 px-4 text-sm rounded-[9px] transition-all cursor-pointer border-0 focus:outline-none ${
                    attendanceType === 'Masuk'
                      ? 'bg-[#071E49] text-white font-semibold'
                      : 'bg-transparent text-[#5A6560] hover:text-[#1C2420] font-medium'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => setAttendanceType('Pulang')}
                  className={`py-2.5 px-4 text-sm rounded-[9px] transition-all cursor-pointer border-0 focus:outline-none ${
                    attendanceType === 'Pulang'
                      ? 'bg-[#071E49] text-white font-semibold'
                      : 'bg-transparent text-[#5A6560] hover:text-[#1C2420] font-medium'
                  }`}
                >
                  Pulang
                </button>
              </div>
            </div>

            {/* Status Lokasi + Tombol Aksi Utama */}
            <div className="pt-1 space-y-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#4A5650]">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isInGeofence ? 'bg-[#2E7D32]' : 'bg-rose-500'
                  }`}
                />
                <span className={isInGeofence ? 'text-[#2E7D32] font-medium' : 'text-rose-600 font-medium'}>
                  {locationStatusText}
                </span>
              </div>

              <button
                type="submit"
                disabled={!selectedStaff || !isInGeofence || isSubmitting || isLoadingBootstrap}
                className={`w-full py-3.5 px-5 rounded-xl text-sm sm:text-[15px] font-bold transition-all min-h-[50px] flex items-center justify-center ${
                  selectedStaff && isInGeofence && !isSubmitting && !isLoadingBootstrap
                    ? 'bg-[#D1B06C] hover:bg-[#C29E56] active:bg-[#B38E46] text-[#071E49] active:scale-[0.99] cursor-pointer'
                    : 'bg-[#E9ECEA] text-[#8B9590] cursor-not-allowed'
                }`}
              >
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : attendanceType === 'Masuk'
                      ? 'Catat jam masuk'
                      : 'Catat jam pulang'}
                </span>
              </button>
            </div>

          </form>
        </div>
      </main>

      {/* =========================================================
          SEARCHABLE MODAL / BOTTOM SHEET PICKER NAMA PEGAWAI
         ========================================================= */}
      {isPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">

          {/* Backdrop Overlay */}
          <div
            onClick={() => setIsPickerOpen(false)}
            className="fixed inset-0 bg-[#1C2420]/45 backdrop-blur-sm transition-opacity cursor-pointer"
            aria-label="Tutup pencarian"
          />

          {/* Modal / Bottom Sheet Container */}
          <div className="relative w-full sm:max-w-md max-h-[85dvh] sm:max-h-[80vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#D5DDD8] flex flex-col overflow-hidden z-10">

            {/* Grab Handle bar (khusus tampilan mobile) */}
            <div className="pt-3 pb-1 sm:hidden flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#D5DDD8]" />
            </div>

            {/* Header Modal */}
            <div className="p-4 sm:p-5 border-b border-[#E8EEEA] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1C2420]">
                  Cari & Pilih Nama
                </h3>
                <p className="text-xs text-[#64726B] font-normal mt-0.5">
                  Pilih namamu dari daftar pegawai
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                className="p-1.5 rounded-xl text-[#64726B] hover:text-[#1C2420] hover:bg-[#F4F7F5] transition-colors cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Bar Input */}
            <div className="p-3.5 sm:p-4 border-b border-[#E8EEEA] bg-[#F8FAF9]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#74827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik nama kamu..."
                  className="w-full bg-white border border-[#D5DDD8] rounded-xl pl-10 pr-9 py-2.5 text-sm font-normal text-[#1C2420] placeholder:text-[#8B9791] focus:outline-none focus:ring-2 focus:ring-[#071E49]/15 focus:border-[#071E49] transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#74827B] hover:text-[#1C2420] p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Tab Filter Cepat Unit Kerja */}
            <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[#E8EEEA] overflow-x-auto bg-white">
              {unitFilterCategories.map((category) => {
                const isActive = selectedUnitFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedUnitFilter(category)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#071E49] text-white'
                        : 'bg-[#F8FAFC] text-[#5A6560] hover:text-[#1C2420] border border-[#D5DDD8]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Daftar Pegawai */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {filteredStaffList.length > 0 ? (
                <div className="space-y-1">
                  {filteredStaffList.map((staff) => {
                    const isSelected = selectedStaffId === staff.id;
                    return (
                      <button
                        key={staff.id}
                        type="button"
                        onClick={() => handleSelectStaff(staff)}
                        className={`w-full p-3 rounded-xl flex items-center justify-between gap-3 transition-colors text-left cursor-pointer ${
                          isSelected
                            ? 'bg-[#071E49]/10 border border-[#071E49]/25'
                            : 'hover:bg-[#F8FAFC] border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-full font-semibold text-xs flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#071E49] text-[#D1B06C]'
                                : 'bg-[#071E49]/10 text-[#071E49]'
                            }`}
                          >
                            {getInitials(staff.nama)}
                          </div>

                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#1C2420] truncate">
                              {staff.nama}
                            </p>
                            {staff.unit && (
                              <p className="text-xs text-[#64726B] truncate mt-0.5">
                                {staff.unit}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {isSelected ? (
                            <div className="w-5 h-5 rounded-full bg-[#071E49] text-white flex items-center justify-center">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#D1B06C]" />
                            </div>
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#8B9791]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-[#64726B]">
                  <User className="w-10 h-10 mx-auto mb-2 text-[#B8C4BE]" />
                  <p className="font-semibold text-[#1C2420] text-sm">Nama tidak ditemukan</p>
                  <p className="text-xs text-[#64726B] mt-1 max-w-xs mx-auto">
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
                    className="mt-3 text-xs font-semibold text-[#071E49] hover:underline cursor-pointer"
                  >
                    Reset Filter & Pencarian
                  </button>
                </div>
              )}
            </div>

            {/* Footer Modal Ringkas */}
            <div className="p-3 bg-[#F8FAF9] border-t border-[#E8EEEA] text-center">
              <span className="text-[11px] text-[#64726B]">
                Menampilkan {filteredStaffList.length} dari {staffList.length} staf terdaftar
              </span>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
