import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Users,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  Calendar,
  Filter,
  ChevronDown,
  Building2,
  Search,
  AlertCircle
} from 'lucide-react';
import {
  fetchAttendanceReport,
  fetchAttendanceReportCsv,
} from '../services/api';

function getDefaultDateRange() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return {
    start: `${yyyy}-${mm}-01`,
    end: `${yyyy}-${mm}-${dd}`,
  };
}

export default function PelaporanRekap({ unitList = [] }) {
  const defaultRange = useMemo(() => getDefaultDateRange(), []);

  // State Filter
  const [selectedPeriod, setSelectedPeriod] = useState('bulan_ini');
  const [customStartDate, setCustomStartDate] = useState(defaultRange.start);
  const [customEndDate, setCustomEndDate] = useState(defaultRange.end);
  const [selectedUnit, setSelectedUnit] = useState('Semua');
  const [selectedStatus, setSelectedStatus] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // State Data Laporan dari Backend API
  const [reportRows, setReportRows] = useState([]);
  const [periodeLabel, setPeriodeLabel] = useState('Semua Periode');
  const [metrics, setMetrics] = useState({
    total: 0,
    tepatWaktu: 0,
    persentaseTepat: 0,
    terlambat: 0,
    backup: 0,
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Debounce pencarian nama agar tidak memicu request setiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const buildReportParams = useCallback(() => {
    const params = {
      period: selectedPeriod,
      unit: selectedUnit,
      status: selectedStatus,
      search: debouncedSearch || undefined,
    };
    if (selectedPeriod === 'custom') {
      params.start_date = customStartDate;
      params.end_date = customEndDate;
    }
    return params;
  }, [selectedPeriod, customStartDate, customEndDate, selectedUnit, selectedStatus, debouncedSearch]);

  // Ambil data rekapitulasi langsung dari Backend API
  useEffect(() => {
    let isMounted = true;

    const loadReport = async () => {
      setErrorMsg('');
      try {
        const res = await fetchAttendanceReport({
          ...buildReportParams(),
          all: true,
        });
        if (!isMounted) return;
        const data = res?.data || {};
        const summary = data.summary || {};

        setPeriodeLabel(data.period_label || 'Semua Periode');
        setMetrics({
          total: Number(summary.total_attendance || 0),
          tepatWaktu: Number(summary.on_time_count || 0),
          persentaseTepat: Number(summary.on_time_percentage || 0),
          terlambat: Number(summary.late_count || 0),
          backup: Number(summary.backup_count || 0),
        });
        setReportRows(
          (data.rows || []).map((row) => ({
            id: row.id,
            tanggal: row.attendance_date_label,
            nama: row.staff_name,
            isBackup: Boolean(row.is_backup),
            unit: row.unit_short_name || '-',
            masukPulang: row.check_in_out_label || '-',
          }))
        );
      } catch (err) {
        if (!isMounted || err?.status === 401) return;
        setErrorMsg(err?.message || 'Gagal memuat data laporan presensi dari server.');
      }
    };

    loadReport();
    return () => {
      isMounted = false;
    };
  }, [buildReportParams]);

  // Pagination Data untuk Tampilan Layar
  const filteredData = reportRows;
  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const displayedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, safeCurrentPage]);

  // Handler: Cetak Dokumen Resmi
  const handlePrint = () => {
    window.print();
  };

  // Handler: Ekspor CSV / Excel 5 Kolom Inti langsung dari endpoint Backend
  const handleExportCSV = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorMsg('');
    try {
      const csvText = await fetchAttendanceReportCsv(buildReportParams());
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Rekap_Presensi_5Kolom_SPPG_Ciomas_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal mengekspor CSV laporan presensi.');
    } finally {
      setIsExporting(false);
    }
  };

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return (
    <div className="space-y-6">

      {/* ========================================================
          KOP SURAT RESMI CETAK (Hanya Muncul Saat Print / PDF)
         ======================================================== */}
      <div className="hidden print:block mb-5 border-b-2 border-black pb-3 text-center">
        <div className="flex items-center justify-between pb-1">
          {/* Logo / Singkatan Lembaga */}
          <div className="w-14 h-14 border border-black rounded-lg flex items-center justify-center font-black text-xs tracking-widest text-black">
            BGN
          </div>

          <div className="flex-1 px-4 text-center">
            <h1 className="text-sm font-extrabold tracking-wider uppercase text-black leading-tight">
              BADAN GIZI NASIONAL REPUBLIK INDONESIA
            </h1>
            <h2 className="text-xs font-bold tracking-tight text-black mt-0.5">
              SATUAN PELAYANAN PEMENUHAN GIZI (SPPG) CIOMAS PAGELARAN 2
            </h2>
            <p className="text-[10px] text-gray-700 mt-0.5">
              Jl. Raya Pagelaran No. 42, RT 02 / RW 07, Kel. Pagelaran, Kec. Ciomas, Kabupaten Bogor, Jawa Barat 16610
            </p>
          </div>

          <div className="w-14 h-14 border border-black rounded-lg flex items-center justify-center font-black text-xs tracking-widest text-black">
            SPPG
          </div>
        </div>

        <div className="border-t border-black mt-1.5 pt-1.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-black">
            LAPORAN REKAPITULASI PRESENSI PEGAWAI
          </h3>
          <p className="text-[11px] text-gray-800 font-semibold mt-0.5">
            Periode: {periodeLabel}
          </p>
        </div>
      </div>

      {/* ========================================================
          1. HEADER HALAMAN & BREADCRUMB (Layar Saja)
         ======================================================== */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1E2238] tracking-tight font-sans">
            Rekapitulasi & Pelaporan Presensi
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-sans">
            Filter, tinjau ringkasan log kehadiran pegawai, dan cetak dokumen resmi operasional SPPG Ciomas Pagelaran 2.
          </p>
        </div>
      </div>

      {/* Banner Error API (Layar Saja) */}
      {errorMsg && (
        <div className="print:hidden p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-center gap-2.5 text-xs font-semibold shadow-xs font-sans">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ========================================================
          2. FILTER TOOLBAR & TOMBOL CETAK (Layar Saja - print:hidden)
         ======================================================== */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* Sisi Kiri: Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-3">
            
            {/* Filter 1: Pemilih Rentang Tanggal */}
            <div className="relative min-w-[200px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                Periode Laporan
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedPeriod}
                  onChange={(e) => {
                    setSelectedPeriod(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] pl-9 pr-8 py-2 text-xs font-semibold text-[#1E2238] focus:outline-none focus:ring-2 focus:ring-[#1E2238]/15 cursor-pointer font-sans"
                >
                  <option value="bulan_ini">Bulan Ini</option>
                  <option value="minggu_ini">Minggu Ini</option>
                  <option value="bulan_lalu">Bulan Lalu</option>
                  <option value="custom">Kustom Tanggal...</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Filter 2: Filter Unit Kerja */}
            <div className="relative min-w-[170px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                Unit Kerja
              </label>
              <div className="relative">
                <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedUnit}
                  onChange={(e) => {
                    setSelectedUnit(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] pl-9 pr-8 py-2 text-xs font-semibold text-[#1E2238] focus:outline-none focus:ring-2 focus:ring-[#1E2238]/15 cursor-pointer font-sans"
                >
                  <option value="Semua">Semua Unit Kerja</option>
                  {unitList.map((u) => (
                    <option key={u.id} value={u.id}>{u.nama}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Filter 3: Filter Status */}
            <div className="relative min-w-[150px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                Status Kehadiran
              </label>
              <div className="relative">
                <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] pl-9 pr-8 py-2 text-xs font-semibold text-[#1E2238] focus:outline-none focus:ring-2 focus:ring-[#1E2238]/15 cursor-pointer font-sans"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Tepat Waktu">Tepat Waktu</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Backup / Izin">Backup / Izin</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Filter 4: Pencarian Cepat Nama */}
            <div className="relative min-w-[180px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                Cari Pegawai
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari nama..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full bg-[#F3F4F6] border-0 rounded-[8px] pl-9 pr-3 py-2 text-xs font-medium text-[#1E2238] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E2238]/15 font-sans"
                />
              </div>
            </div>

          </div>

          {/* Sisi Kanan: Grup Tombol Aksi Cetak & Ekspor */}
          <div className="flex items-center gap-2.5 shrink-0 self-end lg:self-auto pt-2 lg:pt-0">
            {/* Tombol Ekspor Excel / CSV */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-[#1E2238] bg-[#F3F4F6] hover:bg-slate-200/80 rounded-[8px] transition-all shadow-2xs cursor-pointer active:scale-95 font-sans"
              title="Unduh format spreadsheet CSV 5 kolom"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#D5B45B]" />
              <span>Ekspor CSV</span>
            </button>

            {/* Tombol Utama Cetak Laporan / PDF */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 bg-[#1E2238] hover:bg-[#181C32] active:bg-[#15172b] text-white font-medium text-xs px-4 py-2.5 rounded-[8px] shadow-sm transition-all cursor-pointer active:scale-95 font-sans"
            >
              <Printer className="w-4 h-4 text-[#D5B45B]" />
              <span>Cetak Laporan / PDF</span>
            </button>
          </div>

        </div>

        {/* Custom Date Input jika user memilih custom */}
        {selectedPeriod === 'custom' && (
          <div className="pt-3 border-t border-slate-100 flex items-center gap-3 text-xs font-sans">
            <span className="font-semibold text-slate-600">Rentang Tanggal:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-[#F3F4F6] border-0 rounded-[8px] px-2.5 py-1 text-xs text-[#1E2238] font-medium font-sans"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-[#F3F4F6] border-0 rounded-[8px] px-2.5 py-1 text-xs text-[#1E2238] font-medium font-sans"
            />
          </div>
        )}

      </div>

      {/* ========================================================
          3. RINGKASAN METRIK AKUMULATIF (Layar Saja - print:hidden)
         ======================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        
        {/* Kartu 1: Total Kehadiran */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
              Total Kehadiran
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#1E2238] tracking-tight font-sans">
                {metrics.total}
              </span>
              <span className="text-xs font-semibold text-slate-500 font-sans">Presensi</span>
            </div>
            <p className="text-[11px] text-[#1E2238]/70 font-medium mt-0.5 font-sans">
              Akumulatif periode terpilih
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#1E2238]/10 text-[#1E2238] border border-[#1E2238]/20 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* Kartu 2: Kehadiran Tepat Waktu */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
              Kehadiran Tepat Waktu
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#4e6a1a] tracking-tight font-sans">
                {metrics.tepatWaktu}
              </span>
              <span className="text-xs font-bold text-[#4e6a1a] font-sans">
                ({metrics.persentaseTepat}%)
              </span>
            </div>
            <p className="text-[11px] text-[#4e6a1a] font-medium mt-0.5 font-sans">
              Sesuai jam operasional
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#91B85A]/20 text-[#4e6a1a] border border-[#91B85A]/35 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Kartu 3: Keterlambatan */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
              Keterlambatan
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#b88a2e] tracking-tight font-sans">
                {metrics.terlambat}
              </span>
              <span className="text-xs font-semibold text-[#b88a2e] font-sans">Kasus</span>
            </div>
            <p className="text-[11px] text-[#b88a2e] font-medium mt-0.5 font-sans">
              Di atas toleransi masuk
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#D5B45B]/20 text-[#b88a2e] border border-[#D5B45B]/35 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* Kartu 4: Kehadiran Backup */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
              Kehadiran Backup
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#1E2238] tracking-tight font-sans">
                {metrics.backup}
              </span>
              <span className="text-xs font-semibold text-slate-500 font-sans">Kasus</span>
            </div>
            <p className="text-[11px] text-[#1E2238]/70 font-medium mt-0.5 font-sans">
              Pengganti luar harian
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 border border-purple-200/80 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

      </div>

      {/* ========================================================
          4. TABEL REKAP 5 KOLOM INTI (RINGKAS & SIAP CETAK A4)
         ======================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden print:border print:border-slate-300 print:rounded-none print:shadow-none">
        
        {/* Header Tabel di Layar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between print:hidden">
          <div>
            <h3 className="text-sm font-bold text-[#1E2238] font-sans">
              Daftar Rekapitulasi Presensi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-sans">
              Menampilkan {filteredData.length} data presensi pada {periodeLabel}
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-[8px] font-sans">
            Format Ringkas A4
          </span>
        </div>

        {/* Tabel Konten: 5 Kolom Saja */}
        <div className="w-full overflow-x-auto print:overflow-visible">
          <table className="w-full text-left border-collapse text-xs print:w-full print:border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-600 print:bg-slate-100 print:text-black print:border-b print:border-slate-400">
                <th className="py-2.5 px-3 text-center w-12 border border-slate-200 print:border-slate-300">
                  NO
                </th>
                <th className="py-2.5 px-4 border border-slate-200 print:border-slate-300">
                  NAMA PEGAWAI
                </th>
                <th className="py-2.5 px-4 border border-slate-200 print:border-slate-300 whitespace-nowrap w-28">
                  TANGGAL
                </th>
                <th className="py-2.5 px-4 border border-slate-200 print:border-slate-300 w-36">
                  UNIT
                </th>
                <th className="py-2.5 px-4 border border-slate-200 print:border-slate-300 whitespace-nowrap w-48">
                  MASUK - PULANG
                </th>
              </tr>
            </thead>

            {/* TBODY 1: TAMPILAN LAYAR (DENGAN PAGINATION) */}
            <tbody className="divide-y divide-slate-100 text-slate-700 print:hidden font-sans">
              {displayedData.map((item, index) => {
                const rowNo = (safeCurrentPage - 1) * itemsPerPage + index + 1;
                return (
                  <tr key={`screen-${item.id}`} className="hover:bg-slate-50/60 transition-colors">
                    {/* 1. NO */}
                    <td className="py-2.5 px-3 text-center text-slate-400 font-medium border border-slate-200 font-sans">
                      {rowNo}
                    </td>

                    {/* 2. NAMA PEGAWAI */}
                    <td className="py-2.5 px-4 font-semibold text-[#1E2238] border border-slate-200 font-sans">
                      <div>{item.nama}</div>
                      {item.isBackup && (
                        <div className="text-[10px] text-slate-500 font-medium font-sans">
                          (Backup)
                        </div>
                      )}
                    </td>

                    {/* 3. TANGGAL */}
                    <td className="py-2.5 px-4 font-medium text-slate-700 whitespace-nowrap border border-slate-200 font-sans">
                      {item.tanggal}
                    </td>

                    {/* 4. UNIT */}
                    <td className="py-2.5 px-4 font-medium text-slate-700 border border-slate-200 font-sans">
                      {item.unit.replace(/^Unit\s+/i, '')}
                    </td>

                    {/* 5. MASUK - PULANG */}
                    <td className="py-2.5 px-4 font-semibold text-[#1E2238] whitespace-nowrap border border-slate-200 font-sans">
                      {item.masukPulang}
                    </td>
                  </tr>
                );
              })}

              {filteredData.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-slate-400 font-medium border border-slate-200 font-sans">
                    Tidak ditemukan data presensi yang sesuai dengan kriteria filter.
                  </td>
                </tr>
              )}
            </tbody>

            {/* TBODY 2: TAMPILAN CETAK / PRINT (MENAMPILKAN SELURUH DATA FILTERED) */}
            <tbody className="hidden print:table-row-group divide-y divide-slate-300 text-black">
              {filteredData.map((item, index) => {
                const rowNo = index + 1;
                return (
                  <tr key={`print-${item.id}`} className="print:border-b print:border-slate-300">
                    {/* 1. NO */}
                    <td className="py-1.5 px-2.5 text-center text-black font-medium border border-slate-300">
                      {rowNo}
                    </td>

                    {/* 2. NAMA PEGAWAI */}
                    <td className="py-1.5 px-3 text-black font-semibold border border-slate-300">
                      <div>{item.nama}</div>
                      {item.isBackup && (
                        <div className="text-[10px] text-gray-600 font-normal">
                          (Backup)
                        </div>
                      )}
                    </td>

                    {/* 3. TANGGAL */}
                    <td className="py-1.5 px-3 text-black whitespace-nowrap border border-slate-300">
                      {item.tanggal}
                    </td>

                    {/* 4. UNIT */}
                    <td className="py-1.5 px-3 text-black border border-slate-300">
                      {item.unit.replace(/^Unit\s+/i, '')}
                    </td>

                    {/* 5. MASUK - PULANG */}
                    <td className="py-1.5 px-3 text-black font-medium whitespace-nowrap border border-slate-300">
                      {item.masukPulang}
                    </td>
                  </tr>
                );
              })}

              {filteredData.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-black border border-slate-300">
                    Tidak ada data presensi untuk periode ini.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

        {/* Footer Tabel: Pagination (Layar Saja - print:hidden) */}
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white print:hidden">
          <span className="text-xs text-slate-500 font-medium">
            Menampilkan{' '}
            <span className="font-semibold text-slate-800">
              {filteredData.length === 0 ? 0 : (safeCurrentPage - 1) * itemsPerPage + 1}-
              {Math.min(safeCurrentPage * itemsPerPage, filteredData.length)}
            </span>{' '}
            dari{' '}
            <span className="font-semibold text-slate-800">{filteredData.length}</span> data presensi
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safeCurrentPage === 1}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
            >
              Previous
            </button>
            <span className="text-xs font-semibold text-slate-700 px-2">
              {safeCurrentPage} / {totalPages || 1}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safeCurrentPage === totalPages || totalPages === 0}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>

      </div>

      {/* ========================================================
          5. FOOTER TANDA TANGAN SEDERHANA (Hanya Muncul Saat Print / PDF)
         ======================================================== */}
      <div className="hidden print:flex justify-end mt-10 pt-4 break-inside-avoid">
        <div className="text-center w-72">
          <p className="text-xs text-black">Bogor, {todayFormatted}</p>
          <p className="text-xs font-semibold text-black mt-1">
            Penanggung Jawab SPPG Ciomas Pagelaran 2
          </p>
          <div className="h-20"></div>
          <p className="text-xs text-black font-medium tracking-widest">
            ( ........................................ )
          </p>
        </div>
      </div>

    </div>
  );
}
