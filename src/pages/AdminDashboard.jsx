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

  // State untuk Modal Konfirmasi Logout
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Menutup sidebar / modal logout saat tombol Escape ditekan
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isLogoutModalOpen && !isLoggingOut) {
          setIsLogoutModalOpen(false);
        } else if (isSidebarOpen) {
          setIsSidebarOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen, isLogoutModalOpen, isLoggingOut]);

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
      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[#F8FAFC] border border-[#D5DDD8] text-[#5C6963]">
        <IconComp className="w-4 h-4" strokeWidth={1.8} />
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

  const handleLogoutClick = () => {
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setIsSidebarOpen(false);
    try {
      if (onLogout) {
        await onLogout();
      }
    } finally {
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
      navigate('/login', { replace: true });
    }
  };

  if (isInvalidMenu) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="min-h-screen h-screen bg-[#F8FAFC] flex text-[#1C2420] font-sans overflow-hidden print:h-auto print:overflow-visible print:bg-white">

      {/* =========================================
          BACKDROP OVERLAY (Mobile / Tablet di bawah lg)
         ========================================= */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-[#071E49]/45 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-200 print:hidden"
          aria-label="Tutup sidebar"
        />
      )}

      {/* =========================================
          SIDEBAR KIRI (Biru Dongker / Navy Gelap BGN #071E49)
         ========================================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex-shrink-0 bg-[#071E49] text-white border-r border-white/10 flex flex-col justify-between transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 print:hidden ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >

        <div>
          {/* Header Identitas Admin dengan Logo Resmi SPPG */}
          <div className="px-5 py-5 border-b border-white/15 flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
                <img
                  src="/logo-sppg.png"
                  alt="Logo SPPG"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h2
                  className="text-sm font-bold text-white leading-snug"
                  title="SPPG Ciomas Pagelaran 2"
                >
                  SPPG Ciomas Pagelaran 2
                </h2>
                <p className="text-xs text-white/65 mt-0.5">Panel Admin</p>
              </div>
            </div>

            {/* Tombol Tutup Silang (Hanya tampil di bawah breakpoint lg) */}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Tutup Menu"
              aria-label="Tutup menu navigasi"
            >
              <X className="w-5 h-5" strokeWidth={2} />
            </button>
          </div>

          {/* List Menu Navigasi */}
          <nav className="p-3 space-y-1">
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50">
              Menu Utama
            </p>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectMenu(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs transition-colors cursor-pointer border-l-[3px] ${isActive
                    ? 'bg-white/10 border-[#D1B06C] text-white font-semibold'
                    : 'border-transparent text-white/75 hover:bg-white/5 hover:text-white font-medium'
                    }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D1B06C]' : 'text-white/60'}`} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Sidebar (Buka Layar HP Staf & Keluar Sesi) */}
        <div className="p-3 border-t border-white/15 space-y-2">
          <Link
            to="/"
            target="_blank"
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-white border border-white/20 hover:bg-white/10 transition-colors"
          >
            <span>Buka Layar HP Staf</span>
            <ExternalLink className="w-3.5 h-3.5 text-white/80" strokeWidth={2} />
          </Link>
          <button
            type="button"
            onClick={handleLogoutClick}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-rose-200 hover:bg-rose-500/15 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={2} />
            <span>Logout</span>
          </button>
        </div>

      </aside>

      {/* =========================================
          KONTAINER KONTEN UTAMA (Kanan)
         ========================================= */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden print:overflow-visible print:w-full">

        {/* Topbar / Header Atas */}
        <header className="w-full bg-white border-b border-[#D5DDD8] px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between shrink-0 print:hidden">
          {/* Sisi Kiri: Hamburger Menu Button (Mobile/Tablet) & Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 text-[#5C6963] hover:text-[#1C2420] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer shrink-0"
              title="Buka Menu"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" strokeWidth={2} />
            </button>

            {/* Breadcrumb (Tidak Dobel) */}
            <div className="flex items-center gap-1.5 text-xs overflow-hidden">
              {activeMenu === 'monitoring' ? (
                <span className="text-[#1C2420] font-semibold truncate">
                  Monitoring
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectMenu('monitoring')}
                    className="text-[#5C6963] hover:text-[#071E49] font-medium whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Monitoring
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-[#8A9690] shrink-0" strokeWidth={2} />
                  <span className="text-[#1C2420] font-semibold truncate">
                    {menuItems.find(m => m.id === activeMenu)?.label || 'Monitoring'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Sisi Kanan: Tanggal Hari Ini & Profil Admin Ringkas */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#5C6963] font-medium border-r border-[#D5DDD8] pr-4 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#071E49]" strokeWidth={2} />
              <span>{todayDisplayDate}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#071E49] text-[#D1B06C] font-bold text-xs flex items-center justify-center shrink-0">
                {getInitials(adminDisplayName)}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <span className="text-xs font-bold text-[#1C2420] block">{adminDisplayName}</span>
                <span className="text-[11px] text-[#2E7D32] font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" />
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
            <div className="mb-5 px-4 py-3 bg-emerald-50 border border-emerald-200 text-[#2E7D32] rounded-lg flex items-center gap-2.5 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#2E7D32] shrink-0" strokeWidth={2} />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {/* Banner Error API */}
          {errorMsg && (
            <div className="mb-5 px-4 py-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center gap-2.5 text-xs font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={2} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* KONTEN MENU 1: MONITORING */}
          {activeMenu === 'monitoring' && (
            <>
              {/* Header Title */}
              <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-[#1C2420] tracking-tight">
                    Dashboard Monitoring Presensi
                  </h1>
                  <p className="text-xs text-[#5C6963] mt-0.5">
                    Satuan Pelayanan Pemenuhan Gizi Ciomas Pagelaran 2
                  </p>
                </div>
              </div>

              {/* 4 Summary Cards (Putih Polos #FFFFFF, border #D5DDD8, rounded-lg) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">

                {/* Card 1: Total Pegawai Tetap */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                      Pegawai Tetap
                    </p>
                    <span className="w-2 h-2 rounded-full bg-[#071E49]" />
                  </div>
                  <div className="flex items-baseline gap-1.5 my-1">
                    <span className="text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                      {totalPegawaiTetap}
                    </span>
                    <span className="text-xs font-medium text-[#5C6963]">Pegawai</span>
                  </div>
                  <p className="text-xs text-[#5C6963] mt-1">Aktif</p>
                </div>

                {/* Card 2: Hadir Tepat Waktu */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                      Tepat Waktu
                    </p>
                    <span className="w-2 h-2 rounded-full bg-[#2E7D32]" />
                  </div>
                  <div className="my-1">
                    <span className="text-3xl font-bold text-[#2E7D32] tracking-tight tabular-nums">
                      {hadirTepatWaktu}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6963] mt-1">Sesuai shift operasional</p>
                </div>

                {/* Card 3: Terlambat */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                      Terlambat
                    </p>
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                  </div>
                  <div className="my-1">
                    <span className="text-3xl font-bold text-amber-700 tracking-tight tabular-nums">
                      {terlambat}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6963] mt-1">Di atas jam masuk</p>
                </div>

                {/* Card 4: Backup / Izin */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                      Backup / Izin
                    </p>
                    <span className="w-2 h-2 rounded-full bg-[#D1B06C]" />
                  </div>
                  <div className="flex items-baseline gap-1.5 my-1">
                    <span className="text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                      {totalBackupPengecualian}
                    </span>
                    <span className="text-xs font-medium text-[#5C6963]">Orang</span>
                  </div>
                  <p className="text-xs text-[#5C6963] mt-1 tabular-nums">
                    Backup: {totalBackup} • Izin/Sakit: {totalIzinSakit}
                  </p>
                </div>

              </div>

              {/* TABEL LOG RIWAYAT PRESENSI HARI INI */}
              <div className="bg-white rounded-lg border border-[#D5DDD8] overflow-hidden">

                {/* Header Tabel & Filter Bar */}
                <div className="p-5 border-b border-[#D5DDD8] flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#1C2420] tracking-tight">
                      Log Riwayat Presensi Hari Ini
                    </h3>
                    <p className="text-xs text-[#5C6963] mt-0.5">
                      Real-time sinkronisasi presensi mandiri & pengecualian koordinator
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Search input */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#5C6963] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                      <input
                        type="text"
                        placeholder="Cari nama..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 pr-3 py-2 text-xs bg-white border border-[#D5DDD8] rounded-lg focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] w-44 lg:w-56 transition-colors font-sans text-[#1C2420] placeholder:text-[#8A9690]"
                      />
                    </div>

                    {/* Filter Unit Kerja */}
                    <div className="relative">
                      <select
                        value={selectedUnitFilter}
                        onChange={(e) => setSelectedUnitFilter(e.target.value)}
                        className="appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3 pr-8 py-2 text-xs font-medium text-[#1C2420] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] cursor-pointer transition-colors"
                      >
                        <option value="Semua">Semua Unit Kerja</option>
                        {unitList.map((u) => (
                          <option key={u.id} value={u.nama}>{u.nama}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[#5C6963] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                    </div>

                    {/* Tombol Export CSV (Sekunder) */}
                    <button
                      onClick={handleExportCSV}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1C2420] bg-white hover:bg-[#F8FAFC] border border-[#D5DDD8] rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#071E49]" strokeWidth={2} /> Export CSV
                    </button>
                  </div>
                </div>

                {/* Tabel Konten: 7 Kolom */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#D5DDD8] text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                        <th className="py-3 px-5">Pegawai</th>
                        <th className="py-3 px-5">Unit Penempatan</th>
                        <th className="py-3 px-5">Jam Masuk</th>
                        <th className="py-3 px-5">Jam Pulang</th>
                        <th className="py-3 px-5">Deviasi GPS</th>
                        <th className="py-3 px-5 text-center">Status</th>
                        <th className="py-3 px-5 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECE9]">
                      {filteredLogs.map((item) => {
                        return (
                          <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">

                            {/* Kolom Pegawai */}
                            <td className="py-3.5 px-5">
                              <div className="font-semibold text-[#1C2420] text-xs">{item.nama}</div>
                              {item.keterangan && (
                                <div className="text-[11px] text-[#5C6963] mt-0.5">{item.keterangan}</div>
                              )}
                            </td>

                            {/* Kolom Unit Penempatan */}
                            <td className="py-3.5 px-5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#F8FAFC] text-[#1C2420] border border-[#E3E8E5]">
                                <Building2 className="w-3 h-3 text-[#5C6963]" strokeWidth={1.8} />
                                {item.unit}
                              </span>
                            </td>

                            {/* Kolom Jam Masuk */}
                            <td className="py-3.5 px-5">
                              <span className="text-xs font-semibold text-[#1C2420] tabular-nums">
                                {item.jamMasuk}
                              </span>
                            </td>

                            {/* Kolom Jam Pulang */}
                            <td className="py-3.5 px-5">
                              <span className={`text-xs tabular-nums ${item.jamPulang.includes('Belum') ? 'text-[#5C6963]' : 'text-[#1C2420] font-semibold'
                                }`}>
                                {item.jamPulang}
                              </span>
                            </td>

                            {/* Kolom Deviasi GPS */}
                            <td className="py-3.5 px-5 text-xs text-[#5C6963] tabular-nums">
                              {item.deviasiGps}
                            </td>

                            {/* Kolom STATUS (Ringkas & Lembut) */}
                            <td className="py-3.5 px-5 text-center">
                              <div className="flex items-center justify-center">
                                {(() => {
                                  const rawStatus = (item.statusKategori || '').toUpperCase();
                                  let label = item.statusKategori || '-';
                                  let badgeClass = 'bg-[#F8FAFC] text-[#1C2420]';
                                  let dotClass = 'bg-[#5C6963]';

                                  if (
                                    rawStatus === 'BACKUP' ||
                                    item.kategori === 'Backup' ||
                                    item.kategori === 'Pocokan'
                                  ) {
                                    label = 'Backup';
                                    badgeClass = 'bg-[#F8FAFC] text-[#1C2420]';
                                    dotClass = 'bg-[#071E49]';
                                  } else if (rawStatus === 'IZIN') {
                                    label = 'Izin';
                                    badgeClass = 'bg-rose-50 text-rose-700';
                                    dotClass = 'bg-rose-500';
                                  } else if (
                                    rawStatus === 'SAKIT' ||
                                    item.kategori === 'Pengecualian'
                                  ) {
                                    label = 'Sakit';
                                    badgeClass = 'bg-rose-50 text-rose-700';
                                    dotClass = 'bg-rose-500';
                                  } else if (rawStatus === 'TEPAT WAKTU') {
                                    label = 'Tepat Waktu';
                                    badgeClass = 'bg-emerald-50 text-[#2E7D32]';
                                    dotClass = 'bg-[#2E7D32]';
                                  } else if (rawStatus === 'TERLAMBAT') {
                                    label = 'Terlambat';
                                    badgeClass = 'bg-amber-50 text-amber-800';
                                    dotClass = 'bg-amber-500';
                                  } else if (label && label === label.toUpperCase()) {
                                    label = label
                                      .toLowerCase()
                                      .replace(/\b\w/g, (c) => c.toUpperCase());
                                  }

                                  return (
                                    <span className={`inline-flex items-center gap-1.5 rounded-md text-xs font-medium px-2.5 py-1 whitespace-nowrap ${badgeClass}`}>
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
                                className="text-[#5C6963] hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                              </button>
                            </td>

                          </tr>
                        );
                      })}

                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={7} className="text-center py-10 text-[#5C6963] font-medium">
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
                <h1 className="text-xl font-bold text-[#1C2420] tracking-tight">
                  Kelola Staff Backup & Pengecualian
                </h1>
                <p className="text-xs text-[#5C6963] mt-1">
                  Catat kehadiran staf pengganti & staf tetap yang berhalangan hadir (Sakit/Izin resmi).
                </p>
              </div>

              {/* Two equal-width form cards side by side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full items-stretch">

                {/* LEFT CARD: + Input Backup (Pengganti) */}
                <div className="bg-white rounded-lg border border-[#D5DDD8] overflow-hidden flex flex-col justify-between">
                  <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#D5DDD8] flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1C2420] tracking-tight">
                      Input Backup
                    </h2>
                    <span className="text-[11px] font-medium text-[#071E49] bg-[#D1B06C]/25 px-2.5 py-0.5 rounded-md">
                      Staf Pengganti
                    </span>
                  </div>

                  <form onSubmit={handleSimpanBackup} className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      {/* Field 1: Nama Staf Backup */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Nama Staf Backup
                        </label>
                        <input
                          type="text"
                          value={backupNama}
                          onChange={(e) => setBackupNama(e.target.value)}
                          placeholder="Masukkan nama staf pengganti"
                          className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors font-sans text-[#1C2420] placeholder:text-[#8A9690]"
                          required
                        />
                      </div>

                      {/* Field 2: Menggantikan Siapa? */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Menggantikan Siapa?
                        </label>
                        <div className="relative">
                          <select
                            value={replacedStaffId}
                            onChange={(e) => setReplacedStaffId(e.target.value)}
                            className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 pr-10 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors cursor-pointer font-sans text-[#1C2420]"
                            required
                          >
                            <option value="">-- Pilih Staf yang Digantikan --</option>
                            {staffList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.unit ? `${s.nama} — ${s.unit}` : s.nama}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-[#5C6963] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 3: Unit Penempatan */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Unit Penempatan
                        </label>
                        <div className="relative">
                          <select
                            value={backupUnitId}
                            onChange={(e) => setBackupUnitId(e.target.value)}
                            className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 pr-10 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors cursor-pointer font-sans text-[#1C2420]"
                          >
                            {unitList.map((u) => (
                              <option key={u.id} value={u.id}>{u.nama}</option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-[#5C6963] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-[#D1B06C] hover:bg-[#C29E56] text-[#071E49] font-bold rounded-lg text-xs transition-colors cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                </div>

                {/* RIGHT CARD: Input Sakit / Izin */}
                <div className="bg-white rounded-lg border border-[#D5DDD8] overflow-hidden flex flex-col justify-between">
                  <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#D5DDD8] flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1C2420] tracking-tight">
                      Input Sakit / Izin
                    </h2>
                    <span className="text-[11px] font-medium text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-md">
                      Pengecualian
                    </span>
                  </div>

                  <form onSubmit={handleSimpanSakit} className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      {/* Field 1: Nama Staf (Sakit / Izin) */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Nama Staf (Sakit / Izin)
                        </label>
                        <div className="relative">
                          <select
                            value={sakitStaffId}
                            onChange={(e) => setSakitStaffId(e.target.value)}
                            className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 pr-10 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors cursor-pointer font-sans text-[#1C2420]"
                            required
                          >
                            <option value="">-- Pilih Staf --</option>
                            {staffList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.unit ? `${s.nama} — ${s.unit}` : s.nama}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-[#5C6963] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 2: Kategori Pengecualian */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Kategori Pengecualian
                        </label>
                        <div className="relative">
                          <select
                            value={sakitKategori}
                            onChange={(e) => setSakitKategori(e.target.value)}
                            className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 pr-10 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors cursor-pointer font-sans text-[#1C2420]"
                            required
                          >
                            <option value="">-- Pilih Sakit / Izin --</option>
                            <option value="Sakit">Sakit</option>
                            <option value="Izin / Dinas">Izin / Dinas</option>
                            <option value="Cuti Alasan Penting">Cuti Alasan Penting</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-[#5C6963] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                        </div>
                      </div>

                      {/* Field 3: Keterangan / Alasan */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                          Keterangan / Alasan
                        </label>
                        <input
                          type="text"
                          value={sakitAlasan}
                          onChange={(e) => setSakitAlasan(e.target.value)}
                          placeholder="Sakit dengan surat dokter, dll."
                          className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] focus:outline-none transition-colors font-sans text-[#1C2420] placeholder:text-[#8A9690]"
                          required
                        />
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-[#071E49] hover:bg-[#051636] text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer"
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
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Total Pegawai Terdaftar
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                        {staffSummary.total_registered_staff ?? staffList.length}
                      </span>
                      <span className="text-xs font-medium text-[#5C6963]">Pegawai</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

                {/* Card 2: Pegawai Hadir / Shift Aktif Hari Ini */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Pegawai Hadir / Shift Aktif
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#2E7D32] tracking-tight tabular-nums">
                        {staffSummary.active_shift_today ?? staffList.length}
                      </span>
                      <span className="text-xs font-medium text-[#5C6963]">Pegawai</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#2E7D32] flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

                {/* Card 3: Total Unit Penempatan */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Total Unit Penempatan
                    </p>
                    <div className="flex items-baseline gap-1.5 my-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                        {unitList.length}
                      </span>
                      <span className="text-xs font-medium text-[#5C6963]">Unit</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

              </div>

              {/* Container Tabel Putih Solid */}
              <div className="bg-white rounded-lg border border-[#D5DDD8] overflow-hidden">

                {/* Toolbar Kontrol Tabel */}
                <div className="p-5 border-b border-[#D5DDD8] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#1C2420] tracking-tight">
                      Master Data Pegawai
                    </h2>
                    <p className="text-xs text-[#5C6963] mt-0.5">
                      Manajemen data staf tetap, unit penempatan kerja, dan status aktif kepegawaian.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Search Bar */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#5C6963] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                      <input
                        type="text"
                        placeholder="Cari nama..."
                        value={masterSearchQuery}
                        onChange={(e) => {
                          setMasterSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="pl-9 pr-3 py-2 text-xs bg-white border border-[#D5DDD8] rounded-lg text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors w-48 sm:w-56 font-sans"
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
                        className="appearance-none bg-white border border-[#D5DDD8] rounded-lg pl-3 pr-8 py-2 text-xs font-medium text-[#1C2420] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors cursor-pointer font-sans"
                      >
                        <option value="Semua">Semua Unit</option>
                        {unitList.map((u) => (
                          <option key={u.id} value={u.nama}>{u.nama}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[#5C6963] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
                    </div>

                    {/* Tombol Utama: Tambah Pegawai */}
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="bg-[#D1B06C] hover:bg-[#C29E56] text-[#071E49] font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer font-sans"
                    >
                      <Plus className="w-4 h-4 text-[#071E49]" strokeWidth={2.2} />
                      <span>Tambah Pegawai</span>
                    </button>
                  </div>
                </div>

                {/* Tabel Data Pegawai */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#D5DDD8] text-[11px] font-semibold uppercase tracking-wider text-[#5C6963]">
                        <th className="py-3 px-5 w-16 text-center">No</th>
                        <th className="py-3 px-5">Pegawai</th>
                        <th className="py-3 px-5">Unit Penempatan</th>
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-5 text-center w-28">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECE9]">
                      {displayedStaff.map((staff, index) => (
                        <tr key={staff.id} className="hover:bg-[#F8FAFC] transition-colors">
                          {/* 1. NO */}
                          <td className="py-3.5 px-5 text-center text-[#5C6963] font-medium tabular-nums">
                            {startIndex + index + 1}
                          </td>

                          {/* 2. PEGAWAI */}
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#071E49]/10 text-[#071E49] font-bold text-xs flex items-center justify-center shrink-0">
                                {getInitials(staff.nama)}
                              </div>
                              <span className="font-semibold text-[#1C2420] text-xs">
                                {staff.nama}
                              </span>
                            </div>
                          </td>

                          {/* 3. UNIT PENEMPATAN */}
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-1.5 text-xs text-[#1C2420] font-medium">
                              <Building2 className="w-3.5 h-3.5 text-[#5C6963] shrink-0" strokeWidth={1.8} />
                              <span>{staff.unit || '-'}</span>
                            </div>
                          </td>

                          {/* 4. STATUS */}
                          <td className="py-3.5 px-5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-[#2E7D32] text-xs font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32] shrink-0" />
                              <span>Aktif</span>
                            </span>
                          </td>

                          {/* 5. AKSI */}
                          <td className="py-3.5 px-5 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(staff)}
                                className="p-1.5 rounded-lg text-[#5C6963] hover:text-[#071E49] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                                title="Edit data pegawai"
                              >
                                <Pencil className="w-4 h-4" strokeWidth={1.9} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStaffClick(staff)}
                                className="p-1.5 rounded-lg text-[#5C6963] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Hapus pegawai"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {filteredMasterStaff.length === 0 && (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-[#5C6963] font-medium">
                            Tidak ada data pegawai yang sesuai dengan filter pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer Tabel: Pagination */}
                <div className="px-5 py-3.5 border-t border-[#D5DDD8] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFC]">
                  <span className="text-xs text-[#5C6963] font-medium tabular-nums">
                    Menampilkan {filteredMasterStaff.length === 0 ? 0 : startIndex + 1}–{endIndex} dari {filteredMasterStaff.length} data pegawai
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={safeCurrentPage === 1}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D5DDD8] bg-white text-[#1C2420] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={safeCurrentPage === totalPages || totalPages === 0}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D5DDD8] bg-white text-[#1C2420] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                  <h1 className="text-xl font-bold text-[#1C2420] tracking-tight">
                    Master Data Unit & Jam Kerja
                  </h1>
                  <p className="text-xs text-[#5C6963] mt-1">
                    Daftar unit operasional tim dan peran kerja mandiri beserta jadwal jam presensi pegawai SPPG.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAddUnitModal}
                  className="bg-[#D1B06C] hover:bg-[#C29E56] text-[#071E49] font-bold text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shrink-0 font-sans self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-[#071E49]" strokeWidth={2.2} />
                  <span>Tambah Unit Kerja</span>
                </button>
              </div>

              {/* 2. Quick Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

                {/* Card 1: Total Unit Kerja */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Total Unit Kerja
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                        {totalUnitsCount}
                      </span>
                      <span className="text-xs font-medium text-[#5C6963]">Unit Terdaftar</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

                {/* Card 2: Total Staf Terdaftar */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Total Staf Terdaftar
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#1C2420] tracking-tight tabular-nums">
                        {totalStafCount}
                      </span>
                      <span className="text-xs font-medium text-[#5C6963]">Pegawai</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

                {/* Card 3: Model Jam Pulang */}
                <div className="bg-white rounded-lg p-5 border border-[#D5DDD8] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6963] mb-1">
                      Jam Pulang
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-[#2E7D32]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" />
                        Fleksibel / Selesai Tugas
                      </span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#2E7D32] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                </div>

              </div>

              {/* 3. Container Tabel Data Unit Kerja */}
              <div className="bg-white rounded-lg border border-[#D5DDD8] overflow-hidden">

                {/* Toolbar Kontrol Tabel */}
                <div className="p-5 border-b border-[#D5DDD8] flex flex-col md:flex-row md:items-center justify-between gap-4">

                  {/* Search Bar di kiri */}
                  <div className="relative w-full md:w-72">
                    <Search className="w-4 h-4 text-[#5C6963] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={unitSearchQuery}
                      onChange={(e) => {
                        setUnitSearchQuery(e.target.value);
                        setUnitCurrentPage(1);
                      }}
                      placeholder="Cari Nama Unit Kerja..."
                      className="w-full bg-white border border-[#D5DDD8] rounded-lg pl-9 pr-8 py-2 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors font-sans"
                    />
                    {unitSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnitSearchQuery('');
                          setUnitCurrentPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6963] hover:text-[#1C2420] p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filter Kategori (Segmented Tabs) */}
                  <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#D5DDD8] rounded-lg shrink-0 self-start md:self-auto overflow-x-auto max-w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setUnitCategoryFilter('Semua');
                        setUnitCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${unitCategoryFilter === 'Semua'
                        ? 'bg-[#071E49] text-white'
                        : 'text-[#5C6963] hover:text-[#1C2420]'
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
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${unitCategoryFilter === 'Operasional Tim'
                        ? 'bg-[#071E49] text-white'
                        : 'text-[#5C6963] hover:text-[#1C2420]'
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
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${unitCategoryFilter === 'Mandiri'
                        ? 'bg-[#071E49] text-white'
                        : 'text-[#5C6963] hover:text-[#1C2420]'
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
                      <tr className="border-b border-[#D5DDD8] bg-[#F8FAFC] text-[11px] font-semibold text-[#5C6963] uppercase tracking-wider">
                        <th className="py-3 px-4 text-center w-12">No</th>
                        <th className="py-3 px-4">Nama Unit</th>
                        <th className="py-3 px-4">Kategori</th>
                        <th className="py-3 px-4">Jam Masuk</th>
                        <th className="py-3 px-4">Jam Pulang</th>
                        <th className="py-3 px-4 text-center">Total Staf</th>
                        <th className="py-3 px-4 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECE9] text-xs text-[#1C2420]">
                      {displayedUnits.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-[#5C6963]">
                            <Building2 className="w-8 h-8 text-[#B8C4BE] mx-auto mb-2" />
                            <p className="font-semibold text-[#1C2420] text-xs">Tidak ada unit kerja ditemukan</p>
                            <p className="text-[11px] text-[#5C6963] mt-0.5">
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
                              className="hover:bg-[#F8FAFC] transition-colors"
                            >
                              {/* 1. NO */}
                              <td className="py-3.5 px-4 text-center text-[#5C6963] font-medium tabular-nums">
                                {rowNumber}
                              </td>

                              {/* 2. NAMA UNIT */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  {renderUnitIconSmall(unit.icon)}
                                  <span className="font-semibold text-[#1C2420] text-xs">
                                    {unit.nama}
                                  </span>
                                </div>
                              </td>

                              {/* 3. KATEGORI */}
                              <td className="py-3.5 px-4">
                                <span className={`inline-flex items-center gap-1.5 rounded-md text-xs font-medium px-2.5 py-1 whitespace-nowrap ${isTim ? 'bg-[#F8FAFC] text-[#1C2420]' : 'bg-[#D1B06C]/20 text-[#071E49]'}`}>
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${isTim ? 'bg-[#071E49]' : 'bg-[#B38E46]'}`}
                                  />
                                  <span>{unit.kategori}</span>
                                </span>
                              </td>

                              {/* 4. JAM MASUK */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-1.5 font-semibold text-[#1C2420] tabular-nums">
                                  <Clock className="w-3.5 h-3.5 text-[#5C6963] shrink-0" />
                                  <span>{unit.jamMasuk}</span>
                                </div>
                              </td>

                              {/* 5. JAM PULANG */}
                              <td className="py-3.5 px-4">
                                <span className="inline-flex items-center gap-1.5 text-[#1C2420] text-xs font-medium whitespace-nowrap">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32] shrink-0" />
                                  <span>Selesai Tugas</span>
                                </span>
                              </td>

                              {/* 6. TOTAL STAF */}
                              <td className="py-3.5 px-4 text-center tabular-nums">
                                <span className="text-[#1C2420] font-medium">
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
                                    className="p-1.5 text-[#5C6963] hover:text-[#071E49] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
                                    title="Edit unit kerja"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUnitClick(unit)}
                                    className="p-1.5 text-[#5C6963] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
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
                <div className="p-4 border-t border-[#D5DDD8] flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#F8FAFC]">
                  <span className="text-xs text-[#5C6963] tabular-nums">
                    Menampilkan{' '}
                    <span className="font-semibold text-[#1C2420]">
                      {filteredUnits.length === 0 ? 0 : unitStartIndex + 1}-{unitEndIndex}
                    </span>{' '}
                    dari{' '}
                    <span className="font-semibold text-[#1C2420]">{filteredUnits.length}</span>{' '}
                    unit kerja
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUnitCurrentPage(p => Math.max(1, p - 1))}
                      disabled={safeUnitCurrentPage === 1}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D5DDD8] bg-white text-[#1C2420] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="text-xs font-semibold text-[#1C2420] px-2 tabular-nums">
                      {safeUnitCurrentPage} / {unitTotalPages || 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUnitCurrentPage(p => Math.min(unitTotalPages, p + 1))}
                      disabled={safeUnitCurrentPage === unitTotalPages || unitTotalPages === 0}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D5DDD8] bg-white text-[#1C2420] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>

              </div>

              {/* 4. Info Banner / Catatan Kebijakan di Bawah Tabel */}
              <div className="bg-white border border-[#D5DDD8] rounded-lg p-4 text-xs text-[#1C2420] flex items-start gap-3">
                <Info className="w-4 h-4 text-[#071E49] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1C2420] mb-0.5">
                    Catatan Kebijakan Jam Kerja SPPG
                  </p>
                  <p className="text-[#5C6963] leading-relaxed">
                    Seluruh unit kerja SPPG menggunakan kebijakan jam pulang fleksibel (open-ended). Presensi pulang dapat dicatatkan kapan saja setelah tugas operasional harian selesai tanpa pemotongan sanksi jam pulang kaku.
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
        <div className="fixed inset-0 bg-[#071E49]/45 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-lg border border-[#D5DDD8] w-full max-w-md p-6 relative">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#D5DDD8] mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center">
                  {editingStaff ? <Pencil className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1C2420]">
                    {editingStaff ? 'Edit Data Pegawai' : 'Tambah Pegawai Baru'}
                  </h3>
                  <p className="text-xs text-[#5C6963]">
                    {editingStaff ? `Perbarui data untuk ${editingStaff.nama}` : 'Daftarkan pegawai tetap baru ke sistem SPPG'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#5C6963] hover:text-[#1C2420] p-1.5 rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveStaff} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                  Nama Lengkap Pegawai
                </label>
                <input
                  type="text"
                  value={staffFormNama}
                  onChange={(e) => setStaffFormNama(e.target.value)}
                  placeholder="Contoh: Dedi Kurniawan"
                  className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors font-sans"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                  Unit Penempatan Kerja
                </label>
                <div className="relative">
                  <select
                    value={staffFormUnitId}
                    onChange={(e) => setStaffFormUnitId(e.target.value)}
                    className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 pr-10 py-2.5 text-xs text-[#1C2420] font-medium focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors cursor-pointer font-sans"
                    required
                  >
                    {unitList.length === 0 && (
                      <option value="">-- Memuat Unit Kerja --</option>
                    )}
                    {unitList.map((u) => (
                      <option key={u.id} value={u.id}>{u.nama}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#5C6963] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#D5DDD8]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-[#1C2420] bg-white border border-[#D5DDD8] hover:bg-[#F8FAFC] transition-colors cursor-pointer font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold text-[#071E49] bg-[#D1B06C] hover:bg-[#C29E56] transition-colors cursor-pointer font-sans"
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
        <div className="fixed inset-0 bg-[#071E49]/45 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-lg border border-[#D5DDD8] w-full max-w-md p-6 relative">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#D5DDD8] mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] border border-[#D5DDD8] text-[#071E49] flex items-center justify-center">
                  {editingUnit ? <Pencil className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1C2420]">
                    {editingUnit ? 'Edit Aturan Unit Kerja' : 'Tambah Unit Kerja Baru'}
                  </h3>
                  <p className="text-xs text-[#5C6963]">
                    {editingUnit ? `Pengaturan jam dan jadwal ${editingUnit.nama}` : 'Daftarkan divisi operasional atau peran fungsional baru'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUnitModalOpen(false)}
                className="text-[#5C6963] hover:text-[#1C2420] p-1.5 rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveUnit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                  Nama Unit Kerja
                </label>
                <input
                  type="text"
                  value={unitFormNama}
                  onChange={(e) => setUnitFormNama(e.target.value)}
                  placeholder="Contoh: Unit Pengemasan"
                  className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors font-sans"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                  Kategori Unit
                </label>
                <div className="relative">
                  <select
                    value={unitFormKategori}
                    onChange={(e) => setUnitFormKategori(e.target.value)}
                    className="w-full appearance-none bg-white border border-[#D5DDD8] rounded-lg px-3.5 pr-8 py-2.5 text-xs text-[#1C2420] font-medium focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors cursor-pointer font-sans"
                  >
                    <option value="Operasional Tim">Operasional Tim</option>
                    <option value="Fungsional / Mandiri">Fungsional / Mandiri</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#5C6963] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                    Jam Masuk Wajib
                  </label>
                  <input
                    type="text"
                    value={unitFormJamMasuk}
                    onChange={(e) => setUnitFormJamMasuk(e.target.value)}
                    placeholder="Contoh: 07:00 WIB"
                    className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors font-sans tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C2420] mb-1.5">
                    Total Staf Terdaftar
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={unitFormStaf}
                    onChange={(e) => setUnitFormStaf(e.target.value)}
                    placeholder="Contoh: 2"
                    className="w-full bg-white border border-[#D5DDD8] rounded-lg px-3.5 py-2.5 text-xs text-[#1C2420] placeholder:text-[#8A9690] focus:outline-none focus:border-[#071E49] focus:ring-1 focus:ring-[#071E49] transition-colors font-sans tabular-nums"
                    required
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#D5DDD8]">
                <button
                  type="button"
                  onClick={() => setIsUnitModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-[#1C2420] bg-white border border-[#D5DDD8] hover:bg-[#F8FAFC] transition-colors cursor-pointer font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold text-[#071E49] bg-[#D1B06C] hover:bg-[#C29E56] transition-colors cursor-pointer font-sans"
                >
                  {editingUnit ? 'Simpan Aturan Unit' : 'Tambah Unit Kerja'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* =========================================
          CUSTOM MODAL KONFIRMASI LOGOUT
         ========================================= */}
      {isLogoutModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-[70] print:hidden animate-[modalBackdropIn_180ms_ease-out]"
          onClick={() => {
            if (!isLoggingOut) setIsLogoutModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-xl border border-[#D5DDD8]/80 w-full max-w-sm p-6 sm:p-7 text-center relative animate-[modalPopIn_200ms_cubic-bezier(0.16,1,0.3,1)]"
          >
            {/* Aksen tipis Gold di bagian atas modal */}
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mb-4">
              <LogOut className="w-5 h-5" strokeWidth={2} />
            </div>

            <h3
              id="logout-modal-title"
              className="text-base sm:text-lg font-bold text-[#071E49] tracking-tight"
            >
              Konfirmasi Logout
            </h3>

            <p className="text-xs sm:text-sm text-[#5C6963] mt-2 leading-relaxed">
              Apakah Anda yakin ingin keluar dari sesi admin?
            </p>

            {/* Dua Tombol Sejajar */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setIsLogoutModalOpen(false)}
                className="py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold text-[#1C2420] bg-white hover:bg-[#F8FAFC] border border-[#D5DDD8] disabled:opacity-50 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleConfirmLogout}
                className="py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#071E49] hover:bg-[#051636] focus:outline-none focus:ring-2 focus:ring-[#D1B06C] focus:ring-offset-1 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isLoggingOut ? 'Keluar...' : 'Ya, Logout'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
