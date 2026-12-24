import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  UserCheck,
  Users,
  Clock,
  MapPin,
  Printer,
  LogOut,
  Search,
  Download,
  Trash2,
  CheckCircle2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Building2,
  AlertCircle,
  Calendar,
  UserPlus,
  Pencil,
  Menu,
  X,
  Plus,
  Info,
  UtensilsCrossed,
  Flame,
  Truck,
  Sparkles,
  HeartPulse,
  Wrench,
  Layers,
  Package
} from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import TitikLokasi from '../components/TitikLokasi';
import PelaporanRekap from '../components/PelaporanRekap';
import {
  getStoredAdminProfile,
  fetchMonitoringDashboard,
  createBackupAttendance,
  createExceptionAttendance,
  deleteAttendanceLog,
  fetchStaffList,
  createStaffMember,
  updateStaffMember,
  deleteStaffMember,
  fetchUnitList,
  createWorkUnit,
  updateWorkUnit,
  deleteWorkUnit,
} from '../services/api';

const VALID_MENU_IDS = [
  'monitoring',
  'pengecualian',
  'master',
  'unit_jam',
  'titik_lokasi',
  'laporan'
];

const normalizeScheduleForApi = (value) => {
  const cleaned = String(value || '').replace(/wib/gi, '').trim();
  const match = cleaned.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/);
  if (!match) return cleaned;
  const hh = match[1].padStart(2, '0');
  const mm = match[2];
  return match[3] ? `${hh}:${mm}:${match[3]}` : `${hh}:${mm}`;
};

const mapMonitoringLog = (row) => ({
  id: Number(row.id),
  recordCode: row.record_code,
  nama: row.staff_name,
  nip: '',
  unitId: row.unit_id,
  unit: row.unit_name,
  jamMasuk: row.check_in_at || '-',
  jamPulang: row.check_out_at || 'Belum Pulang',
  deviasiGps: row.gps_deviation_label || '-',
  kategori: row.record_category,
  statusKategori: row.attendance_status,
  keterangan: row.notes || '',
});

const mapStaffItem = (row) => ({
  id: Number(row.id),
  nama: row.full_name,
  nip: '',
  unitId: row.unit_id !== null ? Number(row.unit_id) : null,
  unit: row.unit_label,
  status: row.employment_status || 'Aktif',
});

const mapUnitItem = (row) => ({
  id: Number(row.id),
  nama: row.unit_name,
  shortName: row.unit_short_name,
  kategori: row.category_type,
  jamMasuk: row.check_in_schedule,
  jamPulang: row.check_out_policy || 'Fleksibel (Selesai Tugas)',
  jumlahStaf: Number(row.planned_staff_count || 1),
  registeredStaffCount: Number(row.registered_staff_count || 0),
  icon: row.icon_name || 'Building2',
});

export default function AdminDashboard({ onLogout }) {
  const { menu } = useParams();
  const navigate = useNavigate();

  const isInvalidMenu = Boolean(menu) && !VALID_MENU_IDS.includes(menu);
  const activeMenu = menu && VALID_MENU_IDS.includes(menu) ? menu : 'monitoring';

  const adminProfile = getStoredAdminProfile();
  const adminDisplayName = adminProfile?.full_name || 'Admin SPPG';
  const todayDisplayDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState('Semua');

  // Data live dari Backend API (MySQL)
  const [logs, setLogs] = useState([]);
  const [monitoringSummary, setMonitoringSummary] = useState({
    total_permanent_staff: 0,
    on_time_count: 0,
    late_count: 0,
    backup_exception_total: 0,
    backup_count: 0,
    exception_count: 0,
  });

  const [staffList, setStaffList] = useState([]);
  const [staffSummary, setStaffSummary] = useState({
    total_registered_staff: 0,
    active_shift_today: 0,
    total_placement_units: 0,
  });

  const [unitList, setUnitList] = useState([]);

  // Menutup sidebar otomatis saat ukuran layar membesar ke desktop (>= 1024px / lg)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Menutup sidebar saat tombol Escape ditekan
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isSidebarOpen) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  // State untuk Master Pegawai
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffFormNama, setStaffFormNama] = useState('');
  const [staffFormUnitId, setStaffFormUnitId] = useState('');
  const [masterSearchQuery, setMasterSearchQuery] = useState('');
  const [masterUnitFilter, setMasterUnitFilter] = useState('Semua');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // State untuk Unit & Jam Kerja
  const [unitSearchQuery, setUnitSearchQuery] = useState('');
  const [unitCategoryFilter, setUnitCategoryFilter] = useState('Semua');
  const [unitCurrentPage, setUnitCurrentPage] = useState(1);
  const unitItemsPerPage = 10;

  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);
  const [unitFormNama, setUnitFormNama] = useState('');
  const [unitFormKategori, setUnitFormKategori] = useState('Operasional Tim');
  const [unitFormJamMasuk, setUnitFormJamMasuk] = useState('06:30 WIB');
  const [unitFormStaf, setUnitFormStaf] = useState(1);

  // Form Pengecualian / Sakit / Backup
  const [backupNama, setBackupNama] = useState('');
  const [replacedStaffId, setReplacedStaffId] = useState('');
  const [backupUnitId, setBackupUnitId] = useState('');
  const [sakitStaffId, setSakitStaffId] = useState('');
  const [sakitKategori, setSakitKategori] = useState('');
  const [sakitAlasan, setSakitAlasan] = useState('');

  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showFeedback = useCallback((message) => {
    setErrorMsg('');
    setFeedbackMsg(message);
    setTimeout(() => setFeedbackMsg(''), 4000);
  }, []);

  const showError = useCallback((message) => {
    setFeedbackMsg('');
    setErrorMsg(message);
    setTimeout(() => setErrorMsg(''), 5000);
  }, []);

  const loadMonitoring = useCallback(async () => {
    try {
      const res = await fetchMonitoringDashboard();
      const data = res?.data || {};
      setMonitoringSummary(
        data.summary || {
          total_permanent_staff: 0,
          on_time_count: 0,
          late_count: 0,
          backup_exception_total: 0,
          backup_count: 0,
          exception_count: 0,
        }
      );
      setLogs((data.logs || []).map(mapMonitoringLog));
    } catch (err) {
      if (err?.status !== 401) {
        showError(err?.message || 'Gagal memuat data monitoring dari server.');
      }
    }
  }, [showError]);

  const loadStaff = useCallback(async () => {
    try {
      const res = await fetchStaffList({ limit: 100 });
      const data = res?.data || {};
      const mapped = (data.items || []).map(mapStaffItem);
      setStaffList(mapped);
      if (data.summary) {
        setStaffSummary(data.summary);
      }
    } catch (err) {
      if (err?.status !== 401) {
        showError(err?.message || 'Gagal memuat data master pegawai dari server.');
      }
    }
  }, [showError]);

  const loadUnits = useCallback(async () => {
    try {
      const res = await fetchUnitList({ limit: 100 });
      const data = res?.data || {};
      const mapped = (data.items || []).map(mapUnitItem);
      setUnitList(mapped);
      setBackupUnitId((prev) => {
        if (prev && mapped.some((u) => String(u.id) === String(prev))) {
          return prev;
        }
        return mapped[0]?.id ? String(mapped[0].id) : '';
      });
      setMasterUnitFilter((prev) =>
        prev === 'Semua' || mapped.some((u) => u.nama === prev) ? prev : 'Semua'
      );
      setSelectedUnitFilter((prev) =>
        prev === 'Semua' || mapped.some((u) => u.nama === prev) ? prev : 'Semua'
      );
    } catch (err) {
      if (err?.status !== 401) {
        showError(err?.message || 'Gagal memuat data unit kerja dari server.');
      }
    }
  }, [showError]);

  // Sinkronisasi awal saat dashboard dimuat
  useEffect(() => {
    Promise.all([loadMonitoring(), loadStaff(), loadUnits()]);
  }, [loadMonitoring, loadStaff, loadUnits]);

  // Segarkan data terbaru setiap berpindah menu relevan
  useEffect(() => {
    if (activeMenu === 'monitoring') {
      loadMonitoring();
    } else if (activeMenu === 'master') {
      loadStaff();
      loadUnits();
    } else if (activeMenu === 'unit_jam') {
      loadUnits();
      loadStaff();
    } else if (activeMenu === 'pengecualian') {
      loadStaff();
      loadUnits();
    }
  }, [activeMenu, loadMonitoring, loadStaff, loadUnits]);

  // Perhitungan KPI Card dari ringkasan backend
  const totalPegawaiTetap = monitoringSummary.total_permanent_staff;
  const hadirTepatWaktu = monitoringSummary.on_time_count;
  const terlambat = monitoringSummary.late_count;
  const totalBackup = monitoringSummary.backup_count;
  const totalIzinSakit = monitoringSummary.exception_count;
  const totalBackupPengecualian = monitoringSummary.backup_exception_total;

  // Filter Tabel Log (Hanya Nama tanpa NIP)
  const selectedMonitoringUnit = unitList.find((u) => u.nama === selectedUnitFilter);
  const filteredLogs = logs.filter((log) => {
    const matchesSearch = log.nama.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesUnit =
      selectedUnitFilter === 'Semua' ||
      (selectedMonitoringUnit && log.unitId === selectedMonitoringUnit.id) ||
      log.unit.toLowerCase().includes(selectedUnitFilter.toLowerCase());
    return matchesSearch && matchesUnit;
  });

  const handleExportCSV = () => {
    const header = ["Pegawai", "Unit Penempatan", "Jam Masuk", "Jam Pulang", "Deviasi GPS", "Status", "Keterangan"];
    const rows = filteredLogs.map(l => [
      `"${l.nama}"`,
      `"${l.unit}"`,
      `"${l.jamMasuk}"`,
      `"${l.jamPulang}"`,
      `"${l.deviasiGps}"`,
      `"${l.statusKategori}"`,
      `"${l.keterangan || ''}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [header.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Rekap_Presensi_SPPG_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteAttendanceClick = async (item) => {
    if (!confirm(`Hapus presensi untuk ${item.nama}?`)) return;
    try {
      const res = await deleteAttendanceLog(item.id);
      await loadMonitoring();
      showFeedback(res?.message || `Log presensi ${item.nama} berhasil dihapus.`);
    } catch (err) {
      showError(err?.message || 'Gagal menghapus data log presensi.');
    }
  };

  const handleSimpanBackup = async (e) => {
    e.preventDefault();
    const replaced = staffList.find(s => s.id === Number(replacedStaffId));
    if (!backupNama.trim() || !replaced || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const selectedUnitObj = unitList.find((u) => String(u.id) === String(backupUnitId));
      const payload = {
        backup_name: backupNama.trim(),
        replaced_staff_id: replaced.id,
      };
      if (selectedUnitObj) {
        payload.unit_id = selectedUnitObj.id;
        payload.unit_name = selectedUnitObj.nama;
      }

      const res = await createBackupAttendance(payload);
      await loadMonitoring();
      showFeedback(res?.message || `Staf backup ${backupNama.trim()} berhasil dicatat.`);
      setBackupNama('');
      setReplacedStaffId('');
    } catch (err) {
      showError(err?.message || 'Gagal menyimpan data staf backup.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSimpanSakit = async (e) => {
    e.preventDefault();
    const staff = staffList.find(s => s.id === Number(sakitStaffId));
    if (!staff || !sakitKategori || !sakitAlasan.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const exceptionType = sakitKategori === 'Sakit' ? 'Sakit' : 'Izin';
      const res = await createExceptionAttendance({
        staff_id: staff.id,
        exception_type: exceptionType,
        exception_reason: sakitAlasan.trim(),
      });
      await loadMonitoring();
      showFeedback(
        res?.message || `Catatan ${sakitKategori} untuk ${staff.nama} berhasil dicatat.`
      );
      setSakitStaffId('');
      setSakitKategori('');
      setSakitAlasan('');
    } catch (err) {
      showError(err?.message || 'Gagal menyimpan data pengecualian (Sakit/Izin).');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter & Handlers untuk Master Pegawai
  const filteredMasterStaff = staffList.filter((s) => {
    const matchesSearch = s.nama.toLowerCase().includes(masterSearchQuery.toLowerCase());
    const matchesUnit = masterUnitFilter === 'Semua' || s.unit.toLowerCase() === masterUnitFilter.toLowerCase();
    return matchesSearch && matchesUnit;
  });

  const totalPages = Math.ceil(filteredMasterStaff.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredMasterStaff.length);
  const displayedStaff = filteredMasterStaff.slice(startIndex, endIndex);

  const getInitials = (name) => {
    if (!name) return 'SP';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  };

  const handleOpenAddModal = () => {
    setEditingStaff(null);
    setStaffFormNama('');
    setStaffFormUnitId(unitList[0]?.id ? String(unitList[0].id) : '');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (staff) => {
    setEditingStaff(staff);
    setStaffFormNama(staff.nama);
    const matchedUnit =
      unitList.find((u) => u.id === staff.unitId) ||
      unitList.find((u) => u.nama.toLowerCase() === (staff.unit || '').toLowerCase());
    setStaffFormUnitId(matchedUnit ? String(matchedUnit.id) : (unitList[0]?.id ? String(unitList[0].id) : ''));
    setIsModalOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (!staffFormNama.trim() || !staffFormUnitId || isSubmitting) return;

    const selectedUnitObj = unitList.find((u) => String(u.id) === String(staffFormUnitId));
    setIsSubmitting(true);
    try {
      const payload = {
        full_name: staffFormNama.trim(),
        unit_id: Number(staffFormUnitId),
        unit_label: selectedUnitObj?.nama,
      };

      let res;
      if (editingStaff) {
        res = await updateStaffMember(editingStaff.id, payload);
      } else {
        res = await createStaffMember(payload);
      }

      await Promise.all([loadStaff(), loadUnits(), loadMonitoring()]);
      setIsModalOpen(false);
      showFeedback(
        res?.message ||
          (editingStaff
            ? `Data pegawai "${staffFormNama.trim()}" berhasil diperbarui.`
            : `Pegawai baru "${staffFormNama.trim()}" berhasil ditambahkan.`)
      );
    } catch (err) {
      showError(err?.message || 'Gagal menyimpan data pegawai.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteStaffClick = async (staff) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus pegawai "${staff.nama}"?\nPegawai ini tidak akan muncul lagi di formulir presensi.`)) {
      return;
    }

    try {
      const res = await deleteStaffMember(staff.id);
      await Promise.all([loadStaff(), loadUnits(), loadMonitoring()]);
      showFeedback(res?.message || `Pegawai "${staff.nama}" berhasil dihapus.`);
    } catch (err) {
      showError(err?.message || `Gagal menghapus pegawai "${staff.nama}".`);
    }
  };

  // Filter & Handlers untuk Unit & Jam Kerja
  const filteredUnits = unitList.filter((u) => {
    const matchesSearch = u.nama.toLowerCase().includes(unitSearchQuery.toLowerCase());
    const matchesCategory =
      unitCategoryFilter === 'Semua' ||
      u.kategori === unitCategoryFilter ||
      (unitCategoryFilter === 'Mandiri' && (u.kategori === 'Fungsional / Mandiri' || u.kategori.includes('Mandiri')));
    return matchesSearch && matchesCategory;
  });

  const unitTotalPages = Math.ceil(filteredUnits.length / unitItemsPerPage) || 1;
  const safeUnitCurrentPage = Math.min(unitCurrentPage, unitTotalPages);
  const unitStartIndex = (safeUnitCurrentPage - 1) * unitItemsPerPage;
  const unitEndIndex = Math.min(unitStartIndex + unitItemsPerPage, filteredUnits.length);
  const displayedUnits = filteredUnits.slice(unitStartIndex, unitEndIndex);

  const totalUnitsCount = unitList.length;
  const timCount = unitList.filter(u => u.kategori === 'Operasional Tim').length;
  const mandiriCount = unitList.filter(u => u.kategori === 'Fungsional / Mandiri').length;
  const totalStafCount = unitList.reduce((acc, u) => acc + (Number(u.jumlahStaf) || 1), 0);

  const handleOpenAddUnitModal = () => {
    setEditingUnit(null);
    setUnitFormNama('');
    setUnitFormKategori('Operasional Tim');
    setUnitFormJamMasuk('06:30 WIB');
    setUnitFormStaf(1);
    setIsUnitModalOpen(true);
  };

  const handleOpenEditUnitModal = (unit) => {
    setEditingUnit(unit);
    setUnitFormNama(unit.nama);
    setUnitFormKategori(unit.kategori);
    setUnitFormJamMasuk(unit.jamMasuk);
    setUnitFormStaf(unit.jumlahStaf || 1);
    setIsUnitModalOpen(true);
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (!unitFormNama.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        unit_name: unitFormNama.trim(),
        category_type: unitFormKategori,
        check_in_schedule: normalizeScheduleForApi(unitFormJamMasuk),
        check_out_policy: 'Fleksibel (Selesai Tugas)',
        planned_staff_count: Number(unitFormStaf) || 1,
        icon_name:
          editingUnit?.icon ||
          (unitFormKategori === 'Operasional Tim' ? 'Building2' : 'Users'),
      };

      let res;
      if (editingUnit) {
        res = await updateWorkUnit(editingUnit.id, payload);
      } else {
        res = await createWorkUnit(payload);
      }

      await Promise.all([loadUnits(), loadStaff(), loadMonitoring()]);
      setIsUnitModalOpen(false);
      showFeedback(
        res?.message ||
          (editingUnit
            ? `Aturan unit "${unitFormNama.trim()}" berhasil diperbarui.`
            : `Unit kerja baru "${unitFormNama.trim()}" berhasil ditambahkan.`)
      );
    } catch (err) {
      showError(err?.message || 'Gagal menyimpan data unit kerja.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUnitClick = async (unit) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus unit kerja "${unit.nama}"?`)) {
      return;
    }

    try {
      const res = await deleteWorkUnit(unit.id);
      await Promise.all([loadUnits(), loadStaff(), loadMonitoring()]);
      showFeedback(res?.message || `Unit kerja "${unit.nama}" berhasil dihapus.`);
    } catch (err) {
      showError(err?.message || `Gagal menghapus unit kerja "${unit.nama}".`);
    }
  };

  const renderUnitIconSmall = (iconName) => {
    let IconComp = Building2;
    if (iconName === 'UtensilsCrossed') IconComp = UtensilsCrossed;
    else if (iconName === 'Flame') IconComp = Flame;
    else if (iconName === 'Truck') IconComp = Truck;
    else if (iconName === 'Sparkles') IconComp = Sparkles;
    else if (iconName === 'HeartPulse') IconComp = HeartPulse;
    else if (iconName === 'Wrench') IconComp = Wrench;
    else if (iconName === 'Layers') IconComp = Layers;
    else if (iconName === 'Package') IconComp = Package;
    else if (iconName === 'Users') IconComp = Users;

    return (
      <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-slate-100 text-slate-600">
        <IconComp className="w-4 h-4" />
      </div>
    );
  };

  const menuItems = [
    { id: 'monitoring', label: 'Monitoring', icon: BarChart3 },
    { id: 'pengecualian', label: 'Backup', icon: UserCheck },
    { id: 'master', label: 'Data Pegawai', icon: Users },
    { id: 'unit_jam', label: 'Unit & Jam Kerja', icon: Clock },
    { id: 'titik_lokasi', label: 'Titik Lokasi', icon: MapPin },
    { id: 'laporan', label: 'Pelaporan & Rekap', icon: Printer },
  ];

  const handleSelectMenu = (menuId) => {
    setIsSidebarOpen(false);
    if (menuId === activeMenu) return;
    const targetPath =
      menuId === 'monitoring'
        ? '/admin/dashboard'
        : `/admin/dashboard/${menuId}`;
    navigate(targetPath);
  };

  const handleLogout = async () => {
    if (confirm("Apakah Anda yakin ingin keluar dari sesi admin?")) {
      setIsSidebarOpen(false);
      if (onLogout) {
        await onLogout();
      }
      navigate('/login', { replace: true });
    }
  };

  if (isInvalidMenu) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="min-h-screen h-screen bg-[#F7F7F3] flex text-[#252849] font-sans overflow-hidden print:h-auto print:overflow-visible print:bg-white">

      {/* =========================================
          BACKDROP OVERLAY (Mobile / Tablet di bawah lg)
         ========================================= */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-[#252849]/50 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300 print:hidden"
          aria-label="Tutup sidebar"
        />
      )}

      {/* =========================================
          SIDEBAR KIRI (Deep Navy-Blue #181C32)
         ========================================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex-shrink-0 bg-[#181C32] text-white border-r border-[#222846] flex flex-col justify-between transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 print:hidden ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >

        <div>
          {/* Header Identitas Admin */}
          <div className="p-5 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-white/10 text-[#D5B45B] border border-[#D5B45B]/30 flex items-center justify-center font-bold text-xs tracking-wider shrink-0 shadow-sm">
                <ShieldCheck className="w-5 h-5 text-[#D5B45B]" strokeWidth={2} />
              </div>
              <div className="overflow-hidden">
                <h2 className="text-sm font-bold text-white leading-snug truncate" title="Administrator SPPG Ciomas Pagelaran 2">
                  Administrator SPPG
                </h2>
                <p className="text-[11px] text-slate-400 truncate">Ciomas Pagelaran 2</p>
              </div>
            </div>

            {/* Tombol Tutup Silang (Hanya tampil di bawah breakpoint lg) */}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Tutup Menu"
              aria-label="Tutup menu navigasi"
            >
              <X className="w-5 h-5" strokeWidth={2} />
            </button>
          </div>

          {/* List Menu Navigasi */}
          <nav className="p-3 space-y-1">
            <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              MENU UTAMA
            </p>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectMenu(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-xs font-semibold transition-all cursor-pointer ${isActive
                    ? 'bg-white/15 text-white font-bold shadow-xs'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#D5B45B]' : 'text-slate-400'}`} strokeWidth={2} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Sidebar (Keluar & Tombol Cek Halaman HP) */}
        <div className="p-3 border-t border-white/10 space-y-2 bg-[#14172B]">
          <Link
            to="/"
            target="_blank"
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-[10px] text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/10 transition-all shadow-xs"
          >
            <span>Buka Layar HP Staf</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-300" strokeWidth={2} />
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] text-xs font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-rose-400" strokeWidth={2} />
            <span>Keluar Sesi</span>
          </button>
        </div>

      </aside>

      {/* =========================================
          KONTAINER KONTEN UTAMA (Kanan)
         ========================================= */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden print:overflow-visible print:w-full">

        {/* Topbar / Header Atas */}
        <header className="w-full bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between shrink-0 print:hidden">
          {/* Sisi Kiri: Hamburger Menu Button (Mobile/Tablet) & Breadcrumb */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
              title="Buka Menu"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" strokeWidth={2} />
            </button>

            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs overflow-hidden">
              <span className="text-slate-400 font-medium whitespace-nowrap">
                Monitoring
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
              <span className="text-[#252849] font-bold truncate">
                {activeMenu === 'monitoring'
                  ? 'Monitoring'
                  : (menuItems.find(m => m.id === activeMenu)?.label || 'Monitoring')}
              </span>
            </div>
          </div>

          {/* Sisi Kanan: Tanggal Hari Ini & Profil Admin Ringkas */}
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 font-medium border-r border-slate-200 pr-4">
              <Calendar className="w-3.5 h-3.5 text-[#D5B45B]" strokeWidth={2} />
              <span>{todayDisplayDate}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#252849] text-[#D5B45B] border border-[#D5B45B]/30 font-bold text-xs flex items-center justify-center shadow-xs">
                {getInitials(adminDisplayName)}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <span className="text-xs font-bold text-[#252849] block">{adminDisplayName}</span>
                <span className="text-[10px] text-[#4e6a1a] font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#91B85A]" />
                  Aktif
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Area Konten Halaman (Main) */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 print:p-0 print:m-0 print:overflow-visible">

          {/* Banner Feedback */}
          {feedbackMsg && (
            <div className="mb-6 p-4 bg-[#91B85A]/15 border border-[#91B85A]/35 text-[#2e4210] rounded-xl flex items-center gap-2.5 text-xs font-semibold shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-[#4e6a1a] shrink-0" strokeWidth={2} />
              {feedbackMsg}
            </div>
          )}

          {/* Banner Error API */}
          {errorMsg && (
            <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2.5 text-xs font-semibold shadow-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={2} />
              {errorMsg}
            </div>
          )}

          {/* KONTEN MENU 1: MONITORING */}
          {activeMenu === 'monitoring' && (
            <>
              {/* Topbar Info & Title */}
              <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-extrabold text-[#252849] tracking-tight">
                    Dashboard Monitoring Presensi
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Satuan Pelayanan Pemenuhan Gizi Ciomas Pagelaran 2
                  </p>
                </div>
              </div>

              {/* 4 Summary Cards dengan Subtle Border & Soft Pastel Tint */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-7">

                {/* Card 1: Total Pegawai Tetap */}
                <div className="bg-[#F8FAFC] rounded-2xl p-5 border border-slate-200/90 shadow-xs hover:shadow-card transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">PEGAWAI TETAP</p>
                    <div className="w-8 h-8 rounded-lg bg-blue-100/60 text-[#252849] border border-blue-200/50 flex items-center justify-center">
                      <Users className="w-4 h-4 text-[#252849]" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 my-1">
                    <span className="text-3xl font-extrabold text-[#252849] tracking-tight">{totalPegawaiTetap}</span>
                    <span className="text-xs font-semibold text-slate-500">Pegawai</span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-semibold mt-1">(Aktif)</p>
                </div>

                {/* Card 2: Hadir Tepat Waktu */}
                <div className="bg-emerald-50/40 rounded-2xl p-5 border border-emerald-200/60 shadow-xs hover:shadow-card transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">TEPAT WAKTU</p>
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="my-1">
                    <span className="text-3xl font-extrabold text-emerald-700 tracking-tight">{hadirTepatWaktu}</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 font-semibold mt-1">(Sesuai shift operasional)</p>
                </div>

                {/* Card 3: Terlambat */}
                <div className="bg-amber-50/40 rounded-2xl p-5 border border-amber-200/60 shadow-xs hover:shadow-card transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">TERLAMBAT</p>
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center">
                      <Clock className="w-4 h-4 text-amber-800" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="my-1">
                    <span className="text-3xl font-extrabold text-amber-800 tracking-tight">{terlambat}</span>
                  </div>
                  <p className="text-[11px] text-amber-800 font-semibold mt-1">(Di atas jam masuk)</p>
                </div>

                {/* Card 4: Backup / Izin */}
                <div className="bg-purple-50/30 rounded-2xl p-5 border border-purple-200/60 shadow-xs hover:shadow-card transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">BACKUP / IZIN</p>
                    <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center">
                      <UserCheck className="w-4 h-4 text-purple-700" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 my-1">
                    <span className="text-3xl font-extrabold text-[#252849] tracking-tight">{totalBackupPengecualian}</span>
                    <span className="text-xs font-semibold text-slate-600">Orang</span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-semibold mt-1">
                    (Backup: {totalBackup} • Izin/Sakit: {totalIzinSakit})
                  </p>
                </div>

              </div>

              {/* TABEL LOG RIWAYAT PRESENSI HARI INI */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">

                {/* Header Tabel & Filter Bar */}
                <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#252849] tracking-tight">Log Riwayat Presensi Hari Ini</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Real-time sinkronisasi presensi mandiri & pengecualian koordinator</p>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Search input: Borderless soft light-grey input */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
                      <input
                        type="text"
                        placeholder="Cari nama..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 pr-3 py-2 text-xs bg-[#F1F5F9] border-0 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#252849]/15 w-44 lg:w-56 transition-all font-sans font-medium text-slate-800 placeholder:text-slate-400"
                      />
                    </div>

                    {/* Filter Unit Kerja */}
                    <div className="relative">
                      <select
                        value={selectedUnitFilter}
                        onChange={(e) => setSelectedUnitFilter(e.target.value)}
                        className="appearance-none bg-[#F1F5F9] border-0 rounded-[10px] px-3 pr-8 py-2 text-xs font-medium text-[#252849] focus:outline-none focus:ring-2 focus:ring-[#252849]/15 cursor-pointer"
                      >
                        <option value="Semua">Semua Unit Kerja</option>
                        {unitList.map((u) => (
                          <option key={u.id} value={u.nama}>{u.nama}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                    </div>

                    {/* Tombol Export CSV */}
                    <button
                      onClick={handleExportCSV}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#252849] bg-[#F1F5F9] hover:bg-slate-200/80 rounded-[10px] transition-colors shadow-2xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#D5B45B]" strokeWidth={2} /> Export CSV
                    </button>
                  </div>
                </div>

                {/* Tabel Konten: 7 Kolom */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[10px] font-bold uppercase tracking-wider text-[#252849]/70">
                        <th className="py-3.5 px-5">PEGAWAI</th>
                        <th className="py-3.5 px-5">UNIT PENEMPATAN</th>
                        <th className="py-3.5 px-5">JAM MASUK</th>
                        <th className="py-3.5 px-5">JAM PULANG</th>
                        <th className="py-3.5 px-5">DEVIASI GPS</th>
                        <th className="py-3.5 px-5 text-center">STATUS</th>
                        <th className="py-3.5 px-5 text-center">AKSI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogs.map((item) => {
                        return (
                          <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">

                            {/* Kolom Pegawai (Hanya Nama Lengkap tanpa NIP) */}
                            <td className="py-3.5 px-5">
                              <div className="font-semibold text-[#252849] text-xs">{item.nama}</div>
                              {item.keterangan && (
                                <div className="text-[11px] text-slate-400 mt-0.5">{item.keterangan}</div>
                              )}
                            </td>

                            {/* Kolom Unit Penempatan */}
                            <td className="py-3.5 px-5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#F1F5F9] text-[#252849]">
                                <Building2 className="w-3 h-3 text-slate-400" strokeWidth={2} />
                                {item.unit}
                              </span>
                            </td>

                            {/* Kolom Jam Masuk */}
                            <td className="py-3.5 px-5">
                              <span className="font-sans text-xs font-semibold text-[#252849]">
                                {item.jamMasuk}
                              </span>
                            </td>

                            {/* Kolom Jam Pulang */}
                            <td className="py-3.5 px-5">
                              <span className={`font-sans text-xs ${item.jamPulang.includes('Belum') ? 'text-slate-400 italic' : 'text-slate-700 font-semibold'
                                }`}>
                                {item.jamPulang}
                              </span>
                            </td>

                            {/* Kolom Deviasi GPS */}
                            <td className="py-3.5 px-5 font-sans text-xs text-slate-600 font-normal">
                              {item.deviasiGps}
                            </td>

                            {/* Kolom STATUS (Kotak Putih Tipis + Titik Indikator Minimalis, Rata Tengah) */}
                            <td className="py-3.5 px-5 text-center">
                              <div className="flex items-center justify-center">
                                {(() => {
                                  const rawStatus = (item.statusKategori || '').toUpperCase();
                                  let label = item.statusKategori || '-';
                                  let dotClass = 'bg-slate-400';

                                  if (
                                    rawStatus === 'BACKUP' ||
                                    item.kategori === 'Backup' ||
                                    item.kategori === 'Pocokan'
                                  ) {
                                    label = 'Backup';
                                    dotClass = 'bg-indigo-600';
                                  } else if (rawStatus === 'IZIN') {
                                    label = 'Izin';
                                    dotClass = 'bg-rose-600';
                                  } else if (
                                    rawStatus === 'SAKIT' ||
                                    item.kategori === 'Pengecualian'
                                  ) {
                                    label = 'Sakit';
                                    dotClass = 'bg-rose-600';
                                  } else if (rawStatus === 'TEPAT WAKTU') {
                                    label = 'Tepat Waktu';
                                    dotClass = 'bg-emerald-600';
                                  } else if (rawStatus === 'TERLAMBAT') {
                                    label = 'Terlambat';
                                    dotClass = 'bg-amber-500';
                                  } else if (label && label === label.toUpperCase()) {
                                    label = label
                                      .toLowerCase()
                                      .replace(/\b\w/g, (c) => c.toUpperCase());
                                  }

                                  return (
                                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 text-slate-800 text-xs font-medium px-2.5 py-1 whitespace-nowrap">
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                                      <span>{label}</span>
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>

                            {/* Kolom Aksi (Hapus Data) */}
                            <td className="py-3.5 px-5 text-center">
                              <button
                                onClick={() => handleDeleteAttendanceClick(item)}
                                className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={2} />
                              </button>
                            </td>

                          </tr>
                        );
                      })}

                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={7} className="text-center py-10 text-slate-400 font-medium">
                            Tidak ditemukan data log presensi yang cocok.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

              </div>
            </>
          )}

          {/* KONTEN MENU 2: FORM PENGECUALIAN & BACKUP (2-COLUMN BALANCED LAYOUT) */}
          {activeMenu === 'pengecualian' && (
            <div className="space-y-6">
              {/* Header Title & Subtitle */}
              <div>
                <h1 className="text-xl font-extrabold text-[#252849] tracking-tight">
                  Kelola Staff Backup & Pengecualian
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Catat kehadiran staf pengganti & staf tetap yang berhalangan hadir (Sakit/Izin resmi).
                </p>
              </div>

              {/* Two equal-width form cards side by side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full items-stretch">

                {/* LEFT CARD: + Input Backup (Pengganti) */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col justify-between">
                  {/* Soft warm-cream top accent */}
                  <div className="px-6 py-4 bg-[#FAF8F5] border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#252849] tracking-tight">
                      + Input Backup
                    </h2>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D5B45B] bg-[#D5B45B]/15 px-2 py-0.5 rounded-md border border-[#D5B45B]/30">
                      Staf Pengganti
                    </span>
                  </div>

                  <form onSubmit={handleSimpanBackup} className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      {/* Field 1: Nama Staf Backup */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Nama Staf Backup
                        </label>
                        <input
                          type="text"
                          value={backupNama}
                          onChange={(e) => setBackupNama(e.target.value)}
                          className="w-full bg-[#F3F4F6] border-0 rounded-[8px] p-3 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all font-sans font-medium text-slate-800"
                          required
                        />
                      </div>

                      {/* Field 2: Menggantikan Siapa? */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Menggantikan Siapa?
                        </label>
                        <div className="relative">
                          <select
                            value={replacedStaffId}
                            onChange={(e) => setReplacedStaffId(e.target.value)}
                            className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] p-3 pr-10 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all cursor-pointer font-sans font-medium text-slate-800"
                            required
                          >
                            <option value="">-- Pilih Staf yang Digantikan --</option>
                            {staffList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.unit ? `${s.nama} — ${s.unit}` : s.nama}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 3: Unit Penempatan */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Unit Penempatan
                        </label>
                        <div className="relative">
                          <select
                            value={backupUnitId}
                            onChange={(e) => setBackupUnitId(e.target.value)}
                            className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] p-3 pr-10 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all cursor-pointer font-sans font-medium text-slate-800"
                          >
                            {unitList.map((u) => (
                              <option key={u.id} value={u.id}>{u.nama}</option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-3 bg-[#1E2238] hover:bg-[#181C32] text-white font-semibold rounded-[8px] text-xs transition-all shadow-xs cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                </div>

                {/* RIGHT CARD: Input Sakit / Izin */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col justify-between">
                  {/* Soft warm-cream top accent */}
                  <div className="px-6 py-4 bg-[#FAF8F5] border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#252849] tracking-tight">
                      Input Sakit / Izin
                    </h2>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                      Pengecualian
                    </span>
                  </div>

                  <form onSubmit={handleSimpanSakit} className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      {/* Field 1: Nama Staf (Sakit / Izin) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Nama Staf (Sakit / Izin)
                        </label>
                        <div className="relative">
                          <select
                            value={sakitStaffId}
                            onChange={(e) => setSakitStaffId(e.target.value)}
                            className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] p-3 pr-10 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all cursor-pointer font-sans font-medium text-slate-800"
                            required
                          >
                            <option value="">-- Pilih Staf --</option>
                            {staffList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.unit ? `${s.nama} — ${s.unit}` : s.nama}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 2: Kategori Pengecualian */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Kategori Pengecualian
                        </label>
                        <div className="relative">
                          <select
                            value={sakitKategori}
                            onChange={(e) => setSakitKategori(e.target.value)}
                            className="w-full appearance-none bg-[#F3F4F6] border-0 rounded-[8px] p-3 pr-10 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all cursor-pointer font-sans font-medium text-slate-800"
                            required
                          >
                            <option value="">-- Pilih Sakit / Izin --</option>
                            <option value="Sakit">Sakit</option>
                            <option value="Izin / Dinas">Izin / Dinas</option>
                            <option value="Cuti Alasan Penting">Cuti Alasan Penting</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 3: Keterangan / Alasan */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Keterangan / Alasan
                        </label>
                        <input
                          type="text"
                          value={sakitAlasan}
                          onChange={(e) => setSakitAlasan(e.target.value)}
                          placeholder="Sakit dengan surat dokter, dll."
                          className="w-full bg-[#F3F4F6] border-0 rounded-[8px] p-3 text-xs focus:ring-2 focus:ring-[#1E2238]/15 focus:outline-none transition-all font-sans font-medium text-slate-800 placeholder:text-slate-400"
                          required
                        />
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-3 bg-[#1E2238] hover:bg-[#181C32] text-white font-semibold rounded-[8px] text-xs transition-all shadow-xs cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                </div>

              </div>
            </div>
          )}

          {/* KONTEN MENU 3: MASTER DATA PEGAWAI */}
          {activeMenu === 'master' && (
            <div className="space-y-6">

              {/* Quick Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

                {/* Card 1: Total Pegawai Terdaftar */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      TOTAL PEGAWAI TERDAFTAR
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#252849] tracking-tight">
                        {staffSummary.total_registered_staff ?? staffList.length}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">Pegawai</span>
                    </div>

                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#252849]/10 border border-[#252849]/20 text-[#252849] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                {/* Card 2: Pegawai Hadir / Shift Aktif Hari Ini */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      PEGAWAI HADIR / SHIFT AKTIF
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#252849] tracking-tight">
                        {staffSummary.active_shift_today ?? staffList.length}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">Pegawai</span>
                    </div>

                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#91B85A]/20 border border-[#91B85A]/40 text-[#252849] flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>

                {/* Card 3: Total Unit Penempatan */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      TOTAL UNIT PENEMPATAN
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#252849] tracking-tight">
                        {unitList.length}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">Unit</span>
                    </div>

                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#D5B45B]/20 border border-[#D5B45B]/40 text-[#735109] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                </div>

              </div>

              {/* Container Tabel Putih Solid */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">

                {/* Toolbar Kontrol Tabel */}
                <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#252849] tracking-tight">
                      Master Data Pegawai
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manajemen data staf tetap, unit penempatan kerja, dan status aktif kepegawaian.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Search Bar Modern */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
                      <input
                        type="text"
                        placeholder="Cari nama..."
                        value={masterSearchQuery}
                        onChange={(e) => {
                          setMasterSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="pl-9 pr-3 py-2 text-xs bg-[#F1F5F9] border-0 rounded-[8px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all w-48 sm:w-56 font-sans font-medium"
                      />
                    </div>

                    {/* Filter Dropdown Unit */}
                    <div className="relative">
                      <select
                        value={masterUnitFilter}
                        onChange={(e) => {
                          setMasterUnitFilter(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="appearance-none bg-[#F1F5F9] border-0 rounded-[8px] pl-3 pr-8 py-2 text-xs font-medium text-[#252849] focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all cursor-pointer font-sans"
                      >
                        <option value="Semua">Semua Unit</option>
                        {unitList.map((u) => (
                          <option key={u.id} value={u.nama}>{u.nama}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                    </div>

                    {/* Tombol Utama: + Tambah Pegawai */}
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="bg-[#1E2238] hover:bg-[#181C32] active:bg-[#15172b] text-white font-medium text-xs px-4 py-2 rounded-[8px] shadow-sm flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer font-sans"
                    >
                      <Plus className="w-4 h-4 text-[#D5B45B]" strokeWidth={2} />
                      <span>+ Tambah Pegawai</span>
                    </button>
                  </div>
                </div>

                {/* Tabel Data Pegawai (Tanpa Kolom NIP) */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[10px] font-bold uppercase tracking-wider text-[#252849]/70">
                        <th className="py-3.5 px-5 w-16 text-center">NO</th>
                        <th className="py-3.5 px-5">PEGAWAI</th>
                        <th className="py-3.5 px-5">UNIT PENEMPATAN</th>
                        <th className="py-3.5 px-5">STATUS</th>
                        <th className="py-3.5 px-5 text-center w-28">AKSI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedStaff.map((staff, index) => (
                        <tr key={staff.id} className="hover:bg-slate-50/60 transition-colors">
                          {/* 1. NO */}
                          <td className="py-3.5 px-5 text-center text-slate-400 font-medium">
                            {startIndex + index + 1}
                          </td>

                          {/* 2. PEGAWAI (Avatar Inisial + Nama Lengkap font-semibold) */}
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#252849]/10 text-[#252849] font-bold text-xs flex items-center justify-center shrink-0 border border-[#252849]/20">
                                {getInitials(staff.nama)}
                              </div>
                              <span className="font-semibold text-[#252849] text-xs">
                                {staff.nama}
                              </span>
                            </div>
                          </td>

                          {/* 3. UNIT PENEMPATAN (Ikon outline gedung) */}
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                              <span>{staff.unit || '-'}</span>
                            </div>
                          </td>

                          {/* 4. STATUS (Minimalis tanpa kotak: titik hijau + teks Aktif) */}
                          <td className="py-3.5 px-5">
                            <span className="inline-flex items-center gap-2 text-slate-700 text-sm font-medium">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              <span>Aktif</span>
                            </span>
                          </td>

                          {/* 5. AKSI (Edit & Hapus Icon Button) */}
                          <td className="py-3.5 px-5 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(staff)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#252849] hover:bg-slate-100 transition-colors cursor-pointer"
                                title="Edit data pegawai"
                              >
                                <Pencil className="w-4 h-4" strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStaffClick(staff)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Hapus pegawai"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={2} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {filteredMasterStaff.length === 0 && (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-slate-400 font-medium">
                            Tidak ada data pegawai yang sesuai dengan filter pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer Tabel: Pagination */}
                <div className="px-5 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFC]/50">
                  <span className="text-xs text-slate-500 font-medium">
                    Menampilkan {filteredMasterStaff.length === 0 ? 0 : startIndex + 1}–{endIndex} dari {filteredMasterStaff.length} data pegawai
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={safeCurrentPage === 1}
                      className="px-3 py-1.5 text-xs font-medium rounded-[8px] border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#252849] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={safeCurrentPage === totalPages || totalPages === 0}
                      className="px-3 py-1.5 text-xs font-medium rounded-[8px] border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#252849] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* KONTEN MENU 4: UNIT & JAM KERJA */}
          {activeMenu === 'unit_jam' && (
            <div className="space-y-6">

              {/* 1. Header Halaman */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-[#252849] tracking-tight">
                    Master Data Unit & Jam Kerja
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Daftar unit operasional tim dan peran kerja mandiri beserta jadwal jam presensi pegawai SPPG.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAddUnitModal}
                  className="bg-[#1E2238] hover:bg-[#181C32] active:bg-[#15172b] text-white font-medium text-xs px-4 py-2.5 rounded-[8px] shadow-sm flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer shrink-0 font-sans"
                >
                  <Plus className="w-4 h-4 text-[#D5B45B]" />
                  <span>Tambah Unit Kerja</span>
                </button>
              </div>

              {/* 2. Quick Stats Cards (3 Kartu Metrik di Atas Tabel) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

                {/* Card 1: Total Unit Kerja */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                      Total Unit Kerja
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#1E2238] tracking-tight font-sans">
                        {totalUnitsCount}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 font-sans">Unit Terdaftar</span>
                    </div>

                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#1E2238]/10 border border-[#1E2238]/20 text-[#1E2238] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                </div>

                {/* Card 2: Total Staf Terdaftar */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                      Total Staf Terdaftar
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#1E2238] tracking-tight font-sans">
                        {totalStafCount}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 font-sans">Pegawai</span>
                    </div>

                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#D5B45B]/20 border border-[#D5B45B]/40 text-[#735109] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                {/* Card 3: Model Jam Pulang */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-sans">
                      Jam Pulang
                    </p>
                    <div className="flex items-center gap-1.5 my-1">
                      <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold bg-[#91B85A]/15 text-[#2e4210] border border-[#91B85A]/35 font-sans">
                        Fleksibel / Selesai Tugas
                      </span>
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#91B85A]/20 border border-[#91B85A]/40 text-[#1E2238] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </div>

              </div>

              {/* 3. Container Tabel Data Unit Kerja */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">

                {/* Toolbar Kontrol Tabel */}
                <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">

                  {/* Search Bar di kiri: cari Nama Unit */}
                  <div className="relative w-full md:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={unitSearchQuery}
                      onChange={(e) => {
                        setUnitSearchQuery(e.target.value);
                        setUnitCurrentPage(1);
                      }}
                      placeholder="Cari Nama Unit Kerja..."
                      className="w-full bg-[#F1F5F9] border-0 rounded-[8px] pl-9 pr-3.5 py-2 text-xs text-[#1E2238] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E2238]/15 transition-all font-medium font-sans"
                    />
                    {unitSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnitSearchQuery('');
                          setUnitCurrentPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filter Kategori (Pill Buttons / Tabs Filter) */}
                  <div className="flex items-center gap-1.5 p-1 bg-[#F1F5F9] rounded-[8px] shrink-0 self-start md:self-auto overflow-x-auto max-w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setUnitCategoryFilter('Semua');
                        setUnitCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold font-sans transition-all cursor-pointer whitespace-nowrap ${unitCategoryFilter === 'Semua'
                        ? 'bg-[#1E2238] text-white shadow-2xs'
                        : 'text-slate-500 hover:text-[#1E2238] hover:bg-slate-200/50'
                        }`}
                    >
                      Semua Unit ({totalUnitsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUnitCategoryFilter('Operasional Tim');
                        setUnitCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold font-sans transition-all cursor-pointer whitespace-nowrap ${unitCategoryFilter === 'Operasional Tim'
                        ? 'bg-[#1E2238] text-white shadow-2xs'
                        : 'text-slate-500 hover:text-[#1E2238] hover:bg-slate-200/50'
                        }`}
                    >
                      Operasional Tim ({timCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUnitCategoryFilter('Mandiri');
                        setUnitCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold font-sans transition-all cursor-pointer whitespace-nowrap ${unitCategoryFilter === 'Mandiri'
                        ? 'bg-[#1E2238] text-white shadow-2xs'
                        : 'text-slate-500 hover:text-[#1E2238] hover:bg-slate-200/50'
                        }`}
                    >
                      Mandiri ({mandiriCount})
                    </button>
                  </div>

                </div>

                {/* Tabel */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-sans">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-bold text-[#1E2238]/70 uppercase tracking-wider font-sans">
                        <th className="py-3 px-4 text-center w-12">No</th>
                        <th className="py-3 px-4">Nama Unit</th>
                        <th className="py-3 px-4">Kategori</th>
                        <th className="py-3 px-4">Jam Masuk</th>
                        <th className="py-3 px-4">Jam Pulang</th>
                        <th className="py-3 px-4 text-center">Total Staf</th>
                        <th className="py-3 px-4 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-700 font-sans">
                      {displayedUnits.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="font-semibold text-slate-600 text-xs">Tidak ada unit kerja ditemukan</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Coba sesuaikan kata kunci pencarian atau filter kategori Anda.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        displayedUnits.map((unit, index) => {
                          const rowNumber = unitStartIndex + index + 1;
                          const isTim = unit.kategori === 'Operasional Tim';

                          return (
                            <tr
                              key={unit.id}
                              className="hover:bg-slate-50/75 transition-colors group"
                            >
                              {/* 1. NO */}
                              <td className="py-3.5 px-4 text-center text-slate-400 font-medium text-xs font-sans">
                                {rowNumber}
                              </td>

                              {/* 2. NAMA UNIT (Ikon Netral Seragam + Nama) */}
                              <td className="py-3.5 px-4 font-sans">
                                <div className="flex items-center gap-3">
                                  {renderUnitIconSmall(unit.icon)}
                                  <span className="font-semibold text-[#1E2238] text-xs">
                                    {unit.nama}
                                  </span>
                                </div>
                              </td>

                              {/* 3. KATEGORI (Kotak Putih Tipis + Titik Indikator) */}
                              <td className="py-3.5 px-4 font-sans">
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 text-slate-800 text-xs font-medium px-2.5 py-1 whitespace-nowrap">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${isTim ? 'bg-slate-500' : 'bg-indigo-600'}`}
                                  />
                                  <span>{unit.kategori}</span>
                                </span>
                              </td>

                              {/* 4. JAM MASUK (Teks jelas + ikon Clock, TANPA badge toleransi) */}
                              <td className="py-3.5 px-4 font-sans">
                                <div className="flex items-center gap-1.5 font-semibold text-[#1E2238]">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{unit.jamMasuk}</span>
                                </div>
                              </td>

                              {/* 5. JAM PULANG (Minimalis Tanpa Kotak) */}
                              <td className="py-3.5 px-4 font-sans">
                                <span className="inline-flex items-center gap-2 text-slate-700 text-sm font-medium whitespace-nowrap">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                  <span>Selesai Tugas</span>
                                </span>
                              </td>

                              {/* 6. TOTAL STAF (Teks Polos Bersih) */}
                              <td className="py-3.5 px-4 text-center font-sans">
                                <span className="text-slate-700 font-medium">
                                  {unit.registeredStaffCount > 0
                                    ? `${unit.registeredStaffCount} Staf`
                                    : `${unit.jumlahStaf || 1} Staf`}
                                </span>
                              </td>

                              {/* 7. AKSI */}
                              <td className="py-3.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditUnitModal(unit)}
                                    className="p-1.5 text-slate-400 hover:text-[#252849] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                    title="Edit unit kerja"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUnitClick(unit)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Hapus unit kerja"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>

                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer Tabel: Pagination */}
                <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
                  <span className="text-xs text-slate-500">
                    Menampilkan{' '}
                    <span className="font-semibold text-[#252849]">
                      {filteredUnits.length === 0 ? 0 : unitStartIndex + 1}-{unitEndIndex}
                    </span>{' '}
                    dari{' '}
                    <span className="font-semibold text-[#252849]">{filteredUnits.length}</span>{' '}
                    unit kerja
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUnitCurrentPage(p => Math.max(1, p - 1))}
                      disabled={safeUnitCurrentPage === 1}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#252849] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="text-xs font-semibold text-[#252849] px-2">
                      {safeUnitCurrentPage} / {unitTotalPages || 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUnitCurrentPage(p => Math.min(unitTotalPages, p + 1))}
                      disabled={safeUnitCurrentPage === unitTotalPages || unitTotalPages === 0}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#252849] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>

              </div>

              {/* 4. Info Banner / Catatan Kebijakan di Bawah Tabel */}
              <div className="bg-[#D9A943]/10 border border-[#D9A943]/30 rounded-2xl p-4 text-xs sm:text-sm text-[#604207] flex items-start gap-3 shadow-2xs">
                <Info className="w-5 h-5 text-[#D9A943] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#604207] text-xs sm:text-sm mb-0.5">
                    Catatan Kebijakan Jam Kerja SPPG:
                  </p>
                  <p className="text-[#604207]/90 leading-relaxed text-xs">
                    Catatan Sistem: Seluruh unit kerja SPPG menggunakan kebijakan jam pulang fleksibel (open-ended). Presensi pulang dapat dicatatkan kapan saja setelah tugas operasional harian selesai tanpa pemotongan sanksi jam pulang kaku.
                  </p>
                </div>
              </div>

            </div>
          )}

          {/* KONTEN MENU 5: TITIK LOKASI KANTOR & GEOFENCE */}
          {activeMenu === 'titik_lokasi' && (
            <TitikLokasi />
          )}

          {/* KONTEN MENU 6: PELAPORAN & REKAP */}
          {activeMenu === 'laporan' && (
            <PelaporanRekap unitList={unitList} />
          )}

        </main>

      </div>

      {/* =========================================
          MODAL TAMBAH / EDIT PEGAWAI
         ========================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-[60] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-md p-6 relative">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${editingStaff ? 'bg-[#D9A943]/20 text-[#735109]' : 'bg-[#252849]/10 text-[#252849]'
                  }`}>
                  {editingStaff ? <Pencil className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#252849]">
                    {editingStaff ? 'Edit Data Pegawai' : 'Tambah Pegawai Baru'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {editingStaff ? `Perbarui data untuk ${editingStaff.nama}` : 'Daftarkan pegawai tetap baru ke sistem SPPG'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveStaff} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#252849] mb-1.5">
                  Nama Lengkap Pegawai
                </label>
                <input
                  type="text"
                  value={staffFormNama}
                  onChange={(e) => setStaffFormNama(e.target.value)}
                  placeholder="Contoh: Dedi Kurniawan"
                  className="w-full bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 py-2.5 text-xs text-[#252849] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all font-medium font-sans"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252849] mb-1.5">
                  Unit Penempatan Kerja
                </label>
                <div className="relative">
                  <select
                    value={staffFormUnitId}
                    onChange={(e) => setStaffFormUnitId(e.target.value)}
                    className="w-full appearance-none bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 pr-10 py-2.5 text-xs text-[#252849] font-medium focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all cursor-pointer font-sans"
                    required
                  >
                    {unitList.length === 0 && (
                      <option value="">-- Memuat Unit Kerja --</option>
                    )}
                    {unitList.map((u) => (
                      <option key={u.id} value={u.id}>{u.nama}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-[8px] text-xs font-semibold text-slate-600 bg-[#F1F5F9] hover:bg-slate-200 transition-all cursor-pointer font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-[8px] text-xs font-bold text-white bg-[#1E2238] hover:bg-[#181C32] active:bg-[#15172b] shadow-md shadow-[#1E2238]/20 transition-all cursor-pointer font-sans"
                >
                  {editingStaff ? 'Simpan Perubahan' : 'Tambah Pegawai'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* =========================================
          MODAL TAMBAH / EDIT UNIT KERJA
         ========================================= */}
      {isUnitModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-[60] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-md p-6 relative">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${editingUnit ? 'bg-[#D5B45B]/20 text-[#735109]' : 'bg-[#252849]/10 text-[#252849]'
                  }`}>
                  {editingUnit ? <Pencil className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#252849]">
                    {editingUnit ? 'Edit Aturan Unit Kerja' : 'Tambah Unit Kerja Baru'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {editingUnit ? `Pengaturan jam dan jadwal ${editingUnit.nama}` : 'Daftarkan divisi operasional atau peran fungsional baru'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUnitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveUnit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#252849] mb-1.5">
                  Nama Unit Kerja
                </label>
                <input
                  type="text"
                  value={unitFormNama}
                  onChange={(e) => setUnitFormNama(e.target.value)}
                  placeholder="Contoh: Unit Pengemasan"
                  className="w-full bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 py-2.5 text-xs text-[#252849] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all font-medium font-sans"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252849] mb-1.5">
                  Kategori Unit
                </label>
                <div className="relative">
                  <select
                    value={unitFormKategori}
                    onChange={(e) => setUnitFormKategori(e.target.value)}
                    className="w-full appearance-none bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 pr-8 py-2.5 text-xs text-[#252849] font-medium focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all cursor-pointer font-sans"
                  >
                    <option value="Operasional Tim">Operasional Tim</option>
                    <option value="Fungsional / Mandiri">Fungsional / Mandiri</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#252849] mb-1.5">
                    Jam Masuk Wajib
                  </label>
                  <input
                    type="text"
                    value={unitFormJamMasuk}
                    onChange={(e) => setUnitFormJamMasuk(e.target.value)}
                    placeholder="Contoh: 07:00 WIB"
                    className="w-full bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 py-2.5 text-xs text-[#252849] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all font-medium font-sans"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#252849] mb-1.5">
                    Total Staf Terdaftar
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={unitFormStaf}
                    onChange={(e) => setUnitFormStaf(e.target.value)}
                    placeholder="Contoh: 2"
                    className="w-full bg-[#F1F5F9] border-0 rounded-[8px] px-3.5 py-2.5 text-xs text-[#252849] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#252849]/15 transition-all font-medium font-sans"
                    required
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUnitModalOpen(false)}
                  className="px-4 py-2.5 rounded-[8px] text-xs font-semibold text-slate-600 bg-[#F1F5F9] hover:bg-slate-200 transition-all cursor-pointer font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-[8px] text-xs font-bold text-white bg-[#1E2238] hover:bg-[#181C32] active:bg-[#15172b] shadow-md shadow-[#1E2238]/20 transition-all cursor-pointer font-sans"
                >
                  {editingUnit ? 'Simpan Aturan Unit' : 'Tambah Unit Kerja'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
