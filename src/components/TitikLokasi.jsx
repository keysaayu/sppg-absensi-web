import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Navigation,
  Crosshair,
  Building2,
  Layers,
  Info,
  Compass,
  AlertCircle,
  Save,
  RotateCcw,
  Sparkles,
  ChevronRight
} from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  fetchGeofenceConfig,
  updateGeofenceConfig,
  resetGeofenceConfig,
} from '../services/api';

export default function TitikLokasi() {
  const [namaLokasi, setNamaLokasi] = useState('SPPG Ciomas Pagelaran 2 (Gedung Utama)');
  const [alamat, setAlamat] = useState(
    'Jl. Raya Pagelaran No. 42, RT 02 / RW 07, Kel. Pagelaran, Kec. Ciomas, Kabupaten Bogor, Jawa Barat 16610'
  );
  const [lat, setLat] = useState(-6.598123);
  const [lng, setLng] = useState(106.75689);
  const [radius, setRadius] = useState(50);
  const [isGeofenceActive, setIsGeofenceActive] = useState(true);

  const [isDetecting, setIsDetecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [geoError, setGeoError] = useState('');

  // Muat konfigurasi geofence aktif dari backend API
  useEffect(() => {
    let isMounted = true;

    const loadGeofence = async () => {
      try {
        const res = await fetchGeofenceConfig();
        if (!isMounted || !res?.data) return;
        const cfg = res.data;
        setNamaLokasi(cfg.location_name || '');
        setAlamat(cfg.office_address || '');
        setLat(Number(cfg.latitude));
        setLng(Number(cfg.longitude));
        setRadius(Number(cfg.radius_meters));
        setIsGeofenceActive(Boolean(cfg.is_geofence_active));
      } catch (err) {
        if (!isMounted || err?.status === 401) return;
        setGeoError(err?.message || 'Gagal memuat konfigurasi titik lokasi dari server.');
      }
    };

    loadGeofence();
    return () => {
      isMounted = false;
    };
  }, []);

  // Refs untuk objek Leaflet Map
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);

  // Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Buat Map Instance
    const map = L.map(mapContainerRef.current, {
      center: [lat, lng],
      zoom: 17,
      zoomControl: false,
      attributionControl: false,
    });

    // Pasang tile OpenStreetMap
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    // Zoom control di pojok kanan atas
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Custom Icon Marker Pin
    const customPin = L.divIcon({
      className: 'sppg-custom-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; cursor: grab;">
          <div style="position: absolute; width: 36px; height: 36px; border-radius: 9999px; background: rgba(31, 77, 54, 0.25); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="position: relative; z-index: 10; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; background: #1F4D36; border: 2.5px solid #F2B632; border-radius: 9999px;">
            <svg style="width: 18px; height: 18px; color: #F2B632;" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 21s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 7.2c0 7.3-8 11.8-8 11.8z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>
          <div style="position: absolute; bottom: 1px; width: 6px; height: 6px; background: #1F4D36; transform: rotate(45deg); z-index: 9;"></div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 42],
      popupAnchor: [0, -42]
    });

    // Pasang Marker Pin
    const marker = L.marker([lat, lng], {
      icon: customPin,
      draggable: true,
      title: 'Titik Pusat SPPG (Geser pin untuk memindahkan)'
    }).addTo(map);

    marker.bindPopup(`
      <div style="font-family: inherit; font-size: 12px; padding: 2px;">
        <strong style="color: #1C2420; font-size: 13px;">SPPG Ciomas Pagelaran 2</strong><br/>
        <span style="color: #5C6963; font-size: 11px;">Pusat Validasi Geofence Presensi</span>
      </div>
    `);

    // Pasang Geofence Circle
    const circle = L.circle([lat, lng], {
      radius: radius,
      color: isGeofenceActive ? '#1F4D36' : '#94a3b8',
      fillColor: isGeofenceActive ? '#1F4D36' : '#94a3b8',
      fillOpacity: isGeofenceActive ? 0.16 : 0.08,
      weight: 2,
      dashArray: isGeofenceActive ? '4, 6' : '3, 3'
    }).addTo(map);

    // Event saat pin digeser (dragend)
    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      setLat(Number(pos.lat.toFixed(6)));
      setLng(Number(pos.lng.toFixed(6)));
    });

    // Event saat area peta diklik langsung
    map.on('click', (e) => {
      const pos = e.latlng;
      setLat(Number(pos.lat.toFixed(6)));
      setLng(Number(pos.lng.toFixed(6)));
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    // Timeout untuk render size yang optimal
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  // Update dinamis saat koordinat, radius, atau status toggle berubah
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current || !circleRef.current) return;
    if (lat === '' || lng === '' || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) return;

    const newLatLng = [Number(lat), Number(lng)];

    markerRef.current.setLatLng(newLatLng);
    circleRef.current.setLatLng(newLatLng);
    circleRef.current.setRadius(radius);

    if (isGeofenceActive) {
      circleRef.current.setStyle({
        color: '#1F4D36',
        fillColor: '#1F4D36',
        fillOpacity: 0.16,
        dashArray: '4, 6',
        weight: 2
      });
    } else {
      circleRef.current.setStyle({
        color: '#94a3b8',
        fillColor: '#94a3b8',
        fillOpacity: 0.08,
        dashArray: '3, 3',
        weight: 1.5
      });
    }

    mapInstanceRef.current.panTo(newLatLng, { animate: true, duration: 0.4 });
  }, [lat, lng, radius, isGeofenceActive]);

  // Handler: Ambil lokasi GPS perangkat saat ini
  const handleDetectDeviceLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Perangkat Anda tidak mendukung fitur Geolocation.');
      return;
    }

    setIsDetecting(true);
    setGeoError('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const detectedLat = Number(pos.coords.latitude.toFixed(6));
        const detectedLng = Number(pos.coords.longitude.toFixed(6));
        setLat(detectedLat);
        setLng(detectedLng);
        setIsDetecting(false);
        setSuccessMsg('Koordinat berhasil disinkronkan dari GPS perangkat Anda!');

        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([detectedLat, detectedLng], 18, { duration: 1.2 });
        }
        setTimeout(() => setSuccessMsg(''), 4000);
      },
      (err) => {
        setIsDetecting(false);
        let msg = 'Gagal mendeteksi lokasi perangkat.';
        if (err.code === 1) msg = 'Akses lokasi ditolak. Silakan izinkan browser mengakses GPS.';
        if (err.code === 2) msg = 'Sinyal GPS perangkat tidak dapat ditemukan.';
        if (err.code === 3) msg = 'Waktu permintaan lokasi GPS habis (timeout).';
        setGeoError(msg);
        setTimeout(() => setGeoError(''), 5000);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  // Handler: Simpan konfigurasi ke backend API
  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    setGeoError('');
    setSuccessMsg('');

    try {
      const res = await updateGeofenceConfig({
        location_name: namaLokasi.trim(),
        office_address: alamat.trim(),
        latitude: Number(lat),
        longitude: Number(lng),
        radius_meters: Math.round(Number(radius)),
        is_geofence_active: Boolean(isGeofenceActive),
      });

      if (res?.data) {
        const cfg = res.data;
        setNamaLokasi(cfg.location_name);
        setAlamat(cfg.office_address);
        setLat(Number(cfg.latitude));
        setLng(Number(cfg.longitude));
        setRadius(Number(cfg.radius_meters));
        setIsGeofenceActive(Boolean(cfg.is_geofence_active));
      }

      setSuccessMsg(
        res?.message || 'Pengaturan titik lokasi kantor & batas geofence berhasil disimpan!'
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setGeoError(err?.message || 'Gagal menyimpan pengaturan titik lokasi.');
      setTimeout(() => setGeoError(''), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  // Handler: Kembalikan ke titik bawaan SPPG Ciomas lewat backend API
  const handleResetDefault = async () => {
    if (!confirm('Kembalikan titik koordinat dan radius ke default SPPG Ciomas Pagelaran 2?')) {
      return;
    }

    setIsSaving(true);
    setGeoError('');
    setSuccessMsg('');

    try {
      const res = await resetGeofenceConfig();
      if (res?.data) {
        const cfg = res.data;
        setNamaLokasi(cfg.location_name);
        setAlamat(cfg.office_address);
        setLat(Number(cfg.latitude));
        setLng(Number(cfg.longitude));
        setRadius(Number(cfg.radius_meters));
        setIsGeofenceActive(Boolean(cfg.is_geofence_active));

        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([Number(cfg.latitude), Number(cfg.longitude)], 17);
        }
      }

      setSuccessMsg(
        res?.message || 'Pengaturan lokasi berhasil dikembalikan ke default.'
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setGeoError(err?.message || 'Gagal mereset konfigurasi lokasi.');
      setTimeout(() => setGeoError(''), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  // Helper untuk keterangan badge slider radius
  const getRadiusDescription = (r) => {
    if (r <= 35) {
      return {
        badge: 'Sangat Ketat',
        desc: 'Hanya di dalam ruangan dapur / meja kerja',
        badgeColor: 'bg-amber-50 text-amber-800'
      };
    }
    if (r <= 80) {
      return {
        badge: 'Rekomendasi Utama',
        desc: 'Rekomendasi area indoor/dapur & lobi utama',
        badgeColor: 'bg-emerald-50 text-emerald-800'
      };
    }
    if (r <= 160) {
      return {
        badge: 'Area Sedang',
        desc: 'Mencakup area parkir & gerbang operasional',
        badgeColor: 'bg-[#F6F7F5] text-[#1C2420]'
      };
    }
    return {
      badge: 'Area Luas',
      desc: 'Mencakup jalan dan perumahan sekitar SPPG',
      badgeColor: 'bg-[#F2B632]/20 text-[#1C2420]'
    };
  };

  const radiusInfo = getRadiusDescription(radius);

  return (
    <div className="space-y-6 font-sans text-[#1C2420]">

      {/* 1. Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#1C2420] tracking-tight">
            Titik Lokasi Kantor & Batas Geofence
          </h1>
          <p className="text-xs text-[#5C6963] mt-1">
            Tentukan koordinat pusat SPPG Ciomas Pagelaran 2 dan radius validasi presensi mandiri pegawai.
          </p>
        </div>

        {/* Tombol Reset ke Default (Sekunder) */}
        <button
          type="button"
          onClick={handleResetDefault}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1C2420] bg-white hover:bg-[#F6F7F5] border border-[#D5DDD8] rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
          title="Kembalikan koordinat bawaan"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#5C6963]" />
          <span>Reset Default</span>
        </button>
      </div>

      {/* Banner Pesan Sukses / Error */}
      {successMsg && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg flex items-center gap-2.5 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {geoError && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center gap-2.5 text-xs font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{geoError}</span>
        </div>
      )}

      {/* Layout Split Screen: 2 Kolom Berdampingan di Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* ========================================================
            KOLOM KIRI: FORM PENGATURAN TITIK (lg:col-span-5)
           ======================================================== */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-[#D5DDD8] p-5 sm:p-6 space-y-5">

          <div className="border-b border-[#D5DDD8] pb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F6F7F5] border border-[#D5DDD8] text-[#1F4D36] flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-[#1C2420]">Form Koordinat & Radius</h2>
            </div>
            <span className="text-[11px] font-medium text-[#1C2420] bg-[#F6F7F5] border border-[#D5DDD8] px-2.5 py-0.5 rounded-md">
              Presisi GPS
            </span>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-4">

            {/* Field 1: Nama Titik Lokasi */}
            <div>
              <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                Nama Titik Lokasi
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5C6963]">
                  <Building2 className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={namaLokasi}
                  onChange={(e) => setNamaLokasi(e.target.value)}
                  placeholder="Contoh: SPPG Ciomas Pagelaran 2 (Gedung Utama)"
                  className="w-full bg-white border border-[#D5DDD8] rounded-lg pl-10 pr-3.5 py-2.5 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#1F4D36] focus:ring-1 focus:ring-[#1F4D36] transition-colors"
                  required
                />
              </div>
            </div>

            {/* Field 2: Alamat Kantor */}
            <div>
              <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                Alamat Kantor Lengkap
              </label>
              <textarea
                rows={3}
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Alamat lengkap operasional SPPG Ciomas Pagelaran..."
                className="w-full bg-white border border-[#D5DDD8] rounded-lg p-3 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#1F4D36] focus:ring-1 focus:ring-[#1F4D36] transition-colors resize-none leading-relaxed"
                required
              />
            </div>

            {/* Field 3: Titik Koordinat GPS (Latitude & Longitude) */}
            <div>
              <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                Titik Koordinat GPS Pusat
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[11px] font-medium text-[#5C6963] block mb-1">
                    Latitude (Lintang)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={lat}
                    onChange={(e) => setLat(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3 py-2 text-xs text-[#1C2420] font-semibold tabular-nums focus:outline-none focus:border-[#1F4D36] focus:ring-1 focus:ring-[#1F4D36] transition-colors"
                    required
                  />
                </div>
                <div>
                  <span className="text-[11px] font-medium text-[#5C6963] block mb-1">
                    Longitude (Bujur)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={lng}
                    onChange={(e) => setLng(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3 py-2 text-xs text-[#1C2420] font-semibold tabular-nums focus:outline-none focus:border-[#1F4D36] focus:ring-1 focus:ring-[#1F4D36] transition-colors"
                    required
                  />
                </div>
              </div>

              {/* Tombol Sekunder: Gunakan Lokasi Perangkat Saya Saat Ini */}
              <button
                type="button"
                onClick={handleDetectDeviceLocation}
                disabled={isDetecting}
                className={`mt-2.5 w-full py-2.5 px-3 text-xs font-semibold rounded-lg border border-[#D5DDD8] transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                  isDetecting
                    ? 'bg-[#F6F7F5] text-[#8A9690] cursor-wait'
                    : 'bg-white hover:bg-[#F6F7F5] text-[#1C2420]'
                }`}
              >
                <Crosshair className={`w-3.5 h-3.5 text-[#1F4D36] ${isDetecting ? 'animate-spin' : ''}`} />
                <span>{isDetecting ? 'Mendeteksi sinyal GPS...' : 'Gunakan Lokasi Perangkat Saya Saat Ini'}</span>
              </button>
            </div>

            {/* Field 4: Batas Radius Presensi (Geofence Slider) */}
            <div className="pt-3 border-t border-[#D5DDD8]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1C2420]">
                    Batas Radius Presensi (Geofence)
                  </label>
                  <p className="text-[11px] text-[#5C6963]">
                    Jarak maksimal HP staf dari titik pusat
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                    {radius} <span className="text-xs font-medium text-[#5C6963]">Meter</span>
                  </span>
                </div>
              </div>

              {/* Range Slider */}
              <input
                type="range"
                min="10"
                max="300"
                step="5"
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="w-full h-2 bg-[#E3E8E5] rounded-lg appearance-none cursor-pointer accent-[#1F4D36]"
              />

              <div className="flex items-center justify-between text-[11px] text-[#5C6963] font-medium mt-1 tabular-nums">
                <span>10 m</span>
                <span>150 m</span>
                <span>300 m</span>
              </div>

              {/* Badge Keterangan Radius */}
              <div className="mt-2.5 p-2.5 bg-[#F6F7F5] rounded-lg border border-[#E3E8E5] flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${radiusInfo.badgeColor}`}>
                    {radiusInfo.badge}
                  </span>
                  <span className="text-[11px] text-[#5C6963] font-medium">
                    {radiusInfo.desc}
                  </span>
                </div>
              </div>
            </div>

            {/* Field 5: Validasi Geofence (Toggle Switch) */}
            <div className="pt-3 border-t border-[#D5DDD8] flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1C2420]">
                  Validasi Geofence Aktif
                </p>
                <p className="text-[11px] text-[#5C6963]">
                  {isGeofenceActive
                    ? 'Kunci presensi jika staf berada di luar radius.'
                    : 'Bypass geofence aktif (presensi dari mana saja).'}
                </p>
              </div>

              {/* Custom Toggle Switch */}
              <button
                type="button"
                onClick={() => setIsGeofenceActive(!isGeofenceActive)}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                  isGeofenceActive ? 'bg-[#1F4D36]' : 'bg-[#D5DDD8]'
                }`}
                aria-label="Toggle validasi geofence"
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full transform transition-transform ${
                    isGeofenceActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Tombol Utama Simpan */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2.5 px-4 bg-[#F2B632] hover:bg-[#E5A924] disabled:opacity-60 text-[#1C2420] font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4 text-[#1C2420]" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>

          </form>

        </div>

        {/* ========================================================
            KOLOM KANAN: PETA INTERAKTIF & VISUAL GEOFENCE (lg:col-span-7)
           ======================================================== */}
        <div className="lg:col-span-7 bg-white rounded-lg border border-[#D5DDD8] p-4 sm:p-5 flex flex-col space-y-3.5">

          {/* Header Peta */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#D5DDD8]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#1C2420]">
                  Peta Lokasi & Area Geofence
                </span>
                <span className="text-[11px] font-medium text-[#5C6963] bg-[#F6F7F5] border border-[#D5DDD8] px-2 py-0.5 rounded-md">
                  OpenStreetMap
                </span>
              </div>
              <p className="text-xs text-[#5C6963] mt-0.5 tabular-nums">
                Koordinat Terpilih: <strong className="text-[#1C2420] font-semibold">{lat}, {lng}</strong>
              </p>
            </div>

            {/* Status Badge */}
            <div className="shrink-0">
              {isGeofenceActive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  <span>Sistem Geofence Aktif</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#F6F7F5] text-[#5C6963]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8A9690]" />
                  <span>Geofence Nonaktif</span>
                </span>
              )}
            </div>
          </div>

          {/* Container Peta (Leaflet OpenStreetMap) */}
          <div className="h-[480px] rounded-lg overflow-hidden relative border border-[#D5DDD8]">

            {/* Div Target Peta Leaflet */}
            <div
              ref={mapContainerRef}
              className="w-full h-full z-0 cursor-crosshair"
              style={{ minHeight: '480px' }}
            />

            {/* Floating Quick Action Overlay di Peta */}
            <div className="absolute top-3 left-3 z-[400] flex flex-col gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  if (mapInstanceRef.current) {
                    mapInstanceRef.current.flyTo([lat, lng], 17);
                  }
                }}
                className="bg-white hover:bg-[#F6F7F5] text-[#1C2420] px-3 py-2 rounded-lg border border-[#D5DDD8] flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
                title="Pusatkan kembali ke Pin SPPG"
              >
                <Compass className="w-3.5 h-3.5 text-[#1F4D36]" />
                <span className="hidden sm:inline">Pusatkan Peta</span>
              </button>
            </div>

            {/* Floating Info Pill di Bagian Bawah Peta */}
            <div className="absolute bottom-3 left-3 right-3 z-[400] pointer-events-none flex justify-center">
              <div className="bg-[#1F4D36] text-white text-xs font-medium px-3.5 py-1.5 rounded-lg border border-white/15 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#F2B632]" />
                <span>Klik di peta atau geser pin untuk memperbarui koordinat secara interaktif</span>
              </div>
            </div>

          </div>

          {/* Footer Info Peta */}
          <div className="bg-[#F6F7F5] border border-[#D5DDD8] rounded-lg p-3.5 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white border border-[#D5DDD8] text-[#1F4D36] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4 text-[#1F4D36]" />
            </div>
            <div className="text-xs">
              <p className="font-semibold text-[#1C2420] mb-0.5">
                Proteksi Kehadiran Terverifikasi
              </p>
              <p className="text-[#5C6963] leading-relaxed tabular-nums">
                Staf hanya dapat mencatat presensi jika posisi GPS HP berada di dalam lingkaran radius <strong className="text-[#1C2420]">{radius} meter</strong> ini. Di luar area lingkaran, tombol presensi pada layar staf akan otomatis terkunci.
              </p>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}

