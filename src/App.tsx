import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardList,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  Filter,
  History,
  LogOut,
  Pencil,
  PlusCircle,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import * as XLSX from 'xlsx';
import { InstallAppButton } from './components/InstallAppButton';
import { OfflineBanner } from './components/OfflineBanner';
import { SearchableMultiSelect } from './components/SearchableMultiSelect';
import { VehicleNumberSelect } from './components/VehicleNumberSelect';
import {
  CITIES,
  DEFAULT_ISSUES,
  DEFAULT_LOCATIONS,
  DEFAULT_SCRIPT_TOKEN,
  DEFAULT_SCRIPT_URL,
  DEFAULT_SPARES,
  INITIAL_RECORDS,
  LocationMaster,
  SERVICE_TYPES,
  STORAGE_KEYS,
  ServiceRecord,
  VehicleMaster,
} from './data/seedData';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function compressImageToDataUrl(file: File, maxSize = 1024, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, WEBP).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to initialize canvas image processor.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to load selected image.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function cityToDefaultState(city: string): string {
  const c = city.trim().toLowerCase();
  if (c === 'bangalore') return 'Karnataka';
  if (c === 'chennai') return 'Tamil Nadu';
  if (c === 'hyderabad') return 'Telangana';
  return '';
}

function buildMergedVehicles(
  sheetVehicles: VehicleMaster[],
  records: ServiceRecord[]
): VehicleMaster[] {
  const map = new Map<string, VehicleMaster>();
  sheetVehicles.forEach((v) => {
    const vn = String(v.vehicleNumber || '').toUpperCase().replace(/\s+/g, '');
    if (vn) {
      map.set(vn, { vehicleNumber: vn, state: String(v.state || '').trim() });
    }
  });
  records.forEach((r) => {
    const vn = String(r.vehicleNumber || '').toUpperCase().replace(/\s+/g, '');
    if (vn && !map.has(vn)) {
      map.set(vn, { vehicleNumber: vn, state: cityToDefaultState(r.city || '') });
    }
  });
  return Array.from(map.values()).sort((a, b) =>
    a.vehicleNumber.localeCompare(b.vehicleNumber)
  );
}

export default function App() {
  const [authUser, setAuthUser] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.AUTH_USER) || '';
    } catch {
      return '';
    }
  });
  const [emailInput, setEmailInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [scriptUrl, setScriptUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SCRIPT_URL) || DEFAULT_SCRIPT_URL;
    } catch {
      return DEFAULT_SCRIPT_URL;
    }
  });
  const [scriptToken, setScriptToken] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SCRIPT_TOKEN) || DEFAULT_SCRIPT_TOKEN;
    } catch {
      return DEFAULT_SCRIPT_TOKEN;
    }
  });

  const [activeTab, setActiveTab] = useState<'entry' | 'dashboard' | 'masters'>('entry');

  const [records, setRecords] = useState<ServiceRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RECORDS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return INITIAL_RECORDS;
  });

  const [sheetVehicles, setSheetVehicles] = useState<VehicleMaster[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VEHICLES);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [issues, setIssues] = useState<string[]>(DEFAULT_ISSUES);
  const [spares, setSpares] = useState<string[]>(DEFAULT_SPARES);
  const [locations, setLocations] = useState<LocationMaster[]>(DEFAULT_LOCATIONS);

  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'connected' | 'error' | 'disconnected'>('idle');
  const [syncMessage, setSyncMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [dateOfService, setDateOfService] = useState(todayIsoDate);
  const [city, setCity] = useState('Bangalore');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [serviceType, setServiceType] = useState('Hub');
  const [selectedIssues, setSelectedIssues] = useState<string[]>([]);
  const [selectedSpares, setSelectedSpares] = useState<string[]>([]);
  const [odoMeter, setOdoMeter] = useState('');
  const [location, setLocation] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [formBanner, setFormBanner] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [showAddLocationInline, setShowAddLocationInline] = useState(false);
  const [inlineLocationName, setInlineLocationName] = useState('');

  const [historyVehicle, setHistoryVehicle] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [editingRecord, setEditingRecord] = useState<ServiceRecord | null>(null);

  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');
  const [filterCity, setFilterCity] = useState('All');
  const [filterType, setFilterType] = useState('All');
  const [filterVehicle, setFilterVehicle] = useState('');
  const [filterIssue, setFilterIssue] = useState('');
  const [filterSpare, setFilterSpare] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterUser, setFilterUser] = useState('');

  const [newIssueMaster, setNewIssueMaster] = useState('');
  const [newSpareMaster, setNewSpareMaster] = useState('');
  const [newLocCity, setNewLocCity] = useState('Bangalore');
  const [newLocName, setNewLocName] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
    } catch {
      // ignore storage errors
    }
  }, [records]);

  useEffect(() => {
    try {
      if (sheetVehicles.length > 0) {
        localStorage.setItem(STORAGE_KEYS.VEHICLES, JSON.stringify(sheetVehicles));
      }
    } catch {
      // ignore storage errors
    }
  }, [sheetVehicles]);

  const allVehicles = useMemo(
    () => buildMergedVehicles(sheetVehicles, records),
    [sheetVehicles, records]
  );

  const cityLocations = useMemo(
    () => locations.filter((l) => l.city === city).map((l) => l.location),
    [locations, city]
  );

  const nextSNo = useMemo(
    () => records.reduce((max, r) => Math.max(max, Number(r.sNo) || 0), 0) + 1,
    [records]
  );

  const postToSheet = async (
    payload: Record<string, unknown>,
    url = scriptUrl,
    token = scriptToken
  ) => {
    const trimmedUrl = (url || '').trim();
    if (!trimmedUrl) {
      return { ok: false, localOnly: true, error: 'Google Apps Script URL not configured.' };
    }
    const res = await fetch(trimmedUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, token }),
    });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Apps Script returned an error.');
    }
    return data;
  };

  const syncFromSheet = async (url = scriptUrl, silent = false) => {
    const trimmedUrl = (url || '').trim();
    if (!trimmedUrl) {
      setSyncState('disconnected');
      if (!silent) {
        setSyncMessage('No Google Apps Script URL configured. Running in local mode.');
      }
      return;
    }

    if (!silent) {
      setSyncState('syncing');
      setSyncMessage('Syncing with Google Sheet...');
    }

    try {
      const res = await fetch(`${trimmedUrl}?t=${Date.now()}`, { method: 'GET' });
      const data = await res.json();
      if (!data.ok) {
        throw new Error(data.error || 'Failed to read from Google Sheet.');
      }

      if (Array.isArray(data.records) && data.records.length > 0) {
        const normalized: ServiceRecord[] = data.records.map((r: Record<string, unknown>, idx: number) => ({
          sNo: Number(r.sNo) || idx + 1,
          dateOfService: String(r.dateOfService || ''),
          city: String(r.city || 'Bangalore'),
          vehicleNumber: String(r.vehicleNumber || '').toUpperCase().trim(),
          serviceType: String(r.serviceType || 'Hub'),
          issueDetails: String(r.issueDetails || ''),
          sparesUsed: String(r.sparesUsed || ''),
          odoMeter: String(r.odoMeter ?? ''),
          location: String(r.location || ''),
          loggedInUser: String(r.loggedInUser || r.logged_in_user || ''),
          imageUrl: String(r.imageUrl || r.image_url || r.image || ''),
        }));
        setRecords(normalized);
      }

      if (Array.isArray(data.vehicles) && data.vehicles.length > 0) {
        const normalizedVehicles: VehicleMaster[] = data.vehicles
          .map((v: Record<string, unknown>) => ({
            vehicleNumber: String(v.vehicleNumber || '').toUpperCase().replace(/\s+/g, ''),
            state: String(v.state || '').trim(),
          }))
          .filter((v: VehicleMaster) => Boolean(v.vehicleNumber));
        setSheetVehicles(normalizedVehicles);
      }

      if (Array.isArray(data.issues) && data.issues.length > 0) {
        setIssues((prev) => Array.from(new Set([...prev, ...data.issues])));
      }

      if (Array.isArray(data.spares) && data.spares.length > 0) {
        setSpares((prev) => Array.from(new Set([...prev, ...data.spares])));
      }

      if (Array.isArray(data.locations) && data.locations.length > 0) {
        setLocations((prev) => {
          const map = new Map<string, LocationMaster>();
          [...prev, ...data.locations].forEach((loc: LocationMaster) => {
            if (loc.city && loc.location) {
              map.set(`${loc.city.toLowerCase()}::${loc.location.toLowerCase()}`, {
                city: loc.city,
                location: loc.location,
              });
            }
          });
          return Array.from(map.values());
        });
      }

      setLastSyncedAt(new Date().toLocaleTimeString());
      setSyncState('connected');
      setSyncMessage('Connected to EV91 Vehicle Service DB');
    } catch (err) {
      setSyncState('error');
      setSyncMessage(err instanceof Error ? err.message : 'Could not reach Google Sheet.');
    }
  };

  useEffect(() => {
    if (authUser && scriptUrl) {
      syncFromSheet(scriptUrl, true);
    }
  }, [authUser]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      setLoginError('Please enter a valid Email ID to sign in.');
      return;
    }
    setLoginError('');
    setAuthUser(cleaned);
    try {
      localStorage.setItem(STORAGE_KEYS.AUTH_USER, cleaned);
    } catch {
      // ignore storage errors
    }
  };

  const handleLogout = () => {
    setAuthUser('');
    setEmailInput('');
    try {
      localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    } catch {
      // ignore storage errors
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setFormBanner(null);
      const compressed = await compressImageToDataUrl(file, 1024, 0.78);
      setImageDataUrl(compressed);
      setImageFileName(file.name);
    } catch (err) {
      setFormBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to process image.',
      });
    }
  };

  const clearImage = () => {
    setImageDataUrl('');
    setImageFileName('');
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  const handleAddIssue = async (customVal?: string) => {
    const val = (typeof customVal === 'string' ? customVal : newIssueMaster).trim();
    if (!val) return;
    if (!issues.some((item) => item.toLowerCase() === val.toLowerCase())) {
      setIssues((prev) => [...prev, val].sort((a, b) => a.localeCompare(b)));
    }
    if (typeof customVal !== 'string') {
      setNewIssueMaster('');
    }
    try {
      await postToSheet({ action: 'ADD_MASTER', type: 'issue', value: val });
    } catch {
      // keep local addition
    }
  };

  const handleAddSpare = async (customVal?: string) => {
    const val = (typeof customVal === 'string' ? customVal : newSpareMaster).trim();
    if (!val) return;
    if (!spares.some((item) => item.toLowerCase() === val.toLowerCase())) {
      setSpares((prev) => [...prev, val].sort((a, b) => a.localeCompare(b)));
    }
    if (typeof customVal !== 'string') {
      setNewSpareMaster('');
    }
    try {
      await postToSheet({ action: 'ADD_MASTER', type: 'spare', value: val });
    } catch {
      // keep local addition
    }
  };

  const handleAddLocation = async (targetCity?: string, targetLoc?: string) => {
    const locVal = (targetLoc ?? inlineLocationName).trim();
    const cityVal = targetCity || city;
    if (!locVal || !cityVal) return;

    if (
      !locations.some(
        (l) =>
          l.city.toLowerCase() === cityVal.toLowerCase() &&
          l.location.toLowerCase() === locVal.toLowerCase()
      )
    ) {
      setLocations((prev) => [...prev, { city: cityVal, location: locVal }]);
    }
    if (cityVal === city) {
      setLocation(locVal);
    }
    setInlineLocationName('');
    setShowAddLocationInline(false);

    try {
      await postToSheet({ action: 'ADD_MASTER', type: 'location', city: cityVal, value: locVal });
    } catch {
      // keep local addition
    }
  };

  const handleSubmitRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormBanner(null);

    const cleanedVeh = vehicleNumber.toUpperCase().replace(/\s+/g, '');
    if (!dateOfService || !city || !cleanedVeh || !serviceType || !String(odoMeter).trim() || !location) {
      setFormBanner({
        type: 'error',
        text: 'Please fill all required fields (*), including Vehicle Number, ODO Meter, and Location.',
      });
      return;
    }

    if (selectedIssues.length === 0) {
      setFormBanner({
        type: 'error',
        text: 'Please select or enter at least one Issue Detail.',
      });
      return;
    }

    setSubmitting(true);
    const newRecord: ServiceRecord = {
      sNo: nextSNo,
      dateOfService,
      city,
      vehicleNumber: cleanedVeh,
      serviceType,
      issueDetails: selectedIssues.join(', '),
      sparesUsed: selectedSpares.join(', '),
      odoMeter: String(odoMeter).trim(),
      location,
      loggedInUser: authUser || '',
      imageUrl: imageDataUrl || '',
    };

    try {
      const res = await postToSheet({
        action: 'ADD_RECORD',
        record: newRecord,
        imageDataUrl: imageDataUrl || '',
        imageFileName: imageFileName || `${cleanedVeh}_${nextSNo}.jpg`,
      });
      const savedRecord: ServiceRecord = {
        ...newRecord,
        sNo: res.sNo || newRecord.sNo,
        imageUrl: res.imageUrl || newRecord.imageUrl,
      };
      setRecords((prev) => [savedRecord, ...prev]);
      setVehicleNumber('');
      setSelectedIssues([]);
      setSelectedSpares([]);
      setOdoMeter('');
      setLocation('');
      clearImage();
      setFormBanner({
        type: 'success',
        text: `Service Record #${savedRecord.sNo} (${savedRecord.vehicleNumber}) saved successfully!`,
      });
    } catch (err) {
      setRecords((prev) => [newRecord, ...prev]);
      setVehicleNumber('');
      setSelectedIssues([]);
      setSelectedSpares([]);
      setOdoMeter('');
      setLocation('');
      clearImage();
      setFormBanner({
        type: 'warning',
        text: `Saved locally (#${newRecord.sNo}), but Google Sheet sync failed: ${
          err instanceof Error ? err.message : 'Network unavailable'
        }`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async (record: ServiceRecord) => {
    setRecords((prev) => prev.filter((r) => r.sNo !== record.sNo));
    try {
      await postToSheet({ action: 'DELETE_RECORD', sNo: record.sNo });
    } catch {
      // ignore error
    }
  };

  const handleUpdateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    const updated: ServiceRecord = {
      ...editingRecord,
      vehicleNumber: String(editingRecord.vehicleNumber || '').toUpperCase().trim(),
      loggedInUser: editingRecord.loggedInUser || authUser || '',
      imageUrl: editingRecord.imageUrl || '',
    };
    setRecords((prev) => prev.map((r) => (r.sNo === updated.sNo ? updated : r)));
    setEditingRecord(null);
    try {
      await postToSheet({ action: 'UPDATE_RECORD', record: updated });
    } catch {
      // ignore error
    }
  };

  const handleSaveSheetConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = scriptUrl.trim();
    const cleanedToken = scriptToken.trim() || DEFAULT_SCRIPT_TOKEN;
    try {
      localStorage.setItem(STORAGE_KEYS.SCRIPT_URL, cleanedUrl);
      localStorage.setItem(STORAGE_KEYS.SCRIPT_TOKEN, cleanedToken);
    } catch {
      // ignore storage errors
    }
    await syncFromSheet(cleanedUrl, false);
  };

  const handleSeedAll = async () => {
    setSyncState('syncing');
    setSyncMessage('Seeding 138 Bangalore records & masters to Google Sheet...');
    try {
      await postToSheet({
        action: 'SEED_ALL',
        records: INITIAL_RECORDS,
        issues,
        spares,
        locations,
      });
      await syncFromSheet(scriptUrl, false);
      setSyncMessage('Seeded initial records & masters to Google Sheet successfully!');
    } catch (err) {
      setSyncState('error');
      setSyncMessage(`Seed failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const filteredRecords = useMemo(
    () =>
      records.filter((r) => {
        if (filterFromDate && r.dateOfService && r.dateOfService < filterFromDate) return false;
        if (filterToDate && r.dateOfService && r.dateOfService > filterToDate) return false;
        if (filterCity !== 'All' && r.city !== filterCity) return false;
        if (filterType !== 'All' && r.serviceType !== filterType) return false;
        if (
          filterVehicle.trim() &&
          !String(r.vehicleNumber || '').toLowerCase().includes(filterVehicle.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filterIssue.trim() &&
          !String(r.issueDetails || '').toLowerCase().includes(filterIssue.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filterSpare.trim() &&
          !String(r.sparesUsed || '').toLowerCase().includes(filterSpare.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filterLocation.trim() &&
          !String(r.location || '').toLowerCase().includes(filterLocation.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filterUser.trim() &&
          !String(r.loggedInUser || '').toLowerCase().includes(filterUser.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [
      records,
      filterFromDate,
      filterToDate,
      filterCity,
      filterType,
      filterVehicle,
      filterIssue,
      filterSpare,
      filterLocation,
      filterUser,
    ]
  );

  const stats = useMemo(
    () => ({
      total: filteredRecords.length,
      hubCount: filteredRecords.filter((r) => r.serviceType === 'Hub').length,
      onroadCount: filteredRecords.filter((r) => r.serviceType === 'Onroad').length,
      uniqueVehicles: new Set(filteredRecords.map((r) => r.vehicleNumber).filter(Boolean)).size,
    }),
    [filteredRecords]
  );

  const topIssuesChart = useMemo(() => {
    const counts = new Map<string, number>();
    filteredRecords.forEach((r) => {
      String(r.issueDetails || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((issue) => {
          counts.set(issue, (counts.get(issue) || 0) + 1);
        });
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filteredRecords]);

  const vehicleHistoryRecords = useMemo(
    () =>
      historyVehicle
        ? records.filter(
            (r) => String(r.vehicleNumber || '').toUpperCase() === String(historyVehicle).toUpperCase()
          )
        : [],
    [records, historyVehicle]
  );

  if (!authUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="w-full rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-orange-600 to-orange-500 px-6 py-6 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/icon-192.png"
                    alt="EV91 Logo"
                    className="w-11 h-11 rounded-xl bg-white object-contain p-0.5 shrink-0"
                  />
                  <div>
                    <h1 className="text-xl font-bold leading-tight">Vehicle Service Management</h1>
                    <p className="text-xs text-orange-100 mt-0.5">
                      Centralized Fleet Maintenance &amp; Google Sheets Portal
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleLogin} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Email ID</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@ev91riderz.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
                {loginError && <p className="mt-1.5 text-xs text-red-600 font-medium">{loginError}</p>}
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold py-2.5 text-sm transition shadow-sm cursor-pointer"
              >
                Sign in to EV91 Service Portal
              </button>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Database: Central Google Sheet</span>
                <span className="font-semibold text-emerald-600">
                  {records.length} BLR Records Loaded
                </span>
              </div>
            </form>
          </div>

          <InstallAppButton variant="card" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 sm:pb-0">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 shadow-xs pt-safe">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icon-192.png"
              alt="EV91 Logo"
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 object-contain p-0.5 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  Vehicle Service Management
                </h1>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncState === 'connected'
                      ? 'bg-emerald-500'
                      : syncState === 'syncing'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-orange-500'
                  }`}
                />
                <span className="text-slate-600">
                  {syncState === 'connected'
                    ? `Google Sheet Connected${lastSyncedAt ? ` (${lastSyncedAt})` : ''}`
                    : syncMessage || 'Local Session (Connect Google Sheet in Masters tab)'}
                </span>
              </div>
            </div>
          </div>

          <nav className="hidden sm:flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'entry'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Service Entry</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Dashboard &amp; Records</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('masters')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'masters'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>Google Sheets &amp; Masters</span>
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <InstallAppButton variant="compact" />
            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-slate-800">{authUser}</div>
              <span className="inline-block rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold px-2 py-0.5">
                Active Session
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {activeTab === 'entry' && (
          <div className="max-w-3xl mx-auto rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-orange-600 to-orange-500 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">New Vehicle Service Entry</h2>
                <p className="text-xs text-orange-100">
                  Submit daily Hub or Onroad service details directly to the central Google Sheet
                </p>
              </div>
              <span className="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold shrink-0">
                Next S.No: #{nextSNo}
              </span>
            </div>

            <form onSubmit={handleSubmitRecord} className="p-6 space-y-5">
              {formBanner && (
                <div
                  className={`rounded-xl p-3.5 text-sm flex items-start gap-2.5 border ${
                    formBanner.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : formBanner.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {formBanner.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  )}
                  <span>{formBanner.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    1. Date of Service <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={dateOfService}
                    onChange={(e) => setDateOfService(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    2. City <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      setLocation('');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <VehicleNumberSelect
                  value={vehicleNumber}
                  onChange={setVehicleNumber}
                  vehicles={allVehicles}
                  selectedCity={city}
                  required
                  placeholder="E.G. KA01AT5416 or last 4 digits"
                />
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    4. Service Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  >
                    {SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <SearchableMultiSelect
                label="5. Issue Details"
                required
                placeholder="Type a letter or enter custom issue..."
                options={issues}
                selected={selectedIssues}
                onChange={setSelectedIssues}
                onAddNewOption={(val) => handleAddIssue(val)}
                addNewLabel="+ Add custom issue"
              />

              <SearchableMultiSelect
                label="6. Spares Used"
                placeholder="Type a letter or enter custom spare part..."
                options={spares}
                selected={selectedSpares}
                onChange={setSelectedSpares}
                onAddNewOption={(val) => handleAddSpare(val)}
                addNewLabel="+ Add custom spare"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    7. ODO Meter (KM) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={odoMeter}
                    onChange={(e) => setOdoMeter(e.target.value)}
                    placeholder="e.g. 13614"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-semibold text-slate-700">
                      8. Location ({city}) <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddLocationInline((prev) => !prev)}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
                    >
                      + Add new location
                    </button>
                  </div>
                  <select
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  >
                    <option value="">Select {city} location...</option>
                    {cityLocations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  {showAddLocationInline && (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="text"
                        value={inlineLocationName}
                        onChange={(e) => setInlineLocationName(e.target.value)}
                        placeholder={`New ${city} location...`}
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddLocation(city, inlineLocationName)}
                        className="rounded-lg bg-slate-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  9. Upload Vehicle / Service Image
                </label>
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="hidden"
                        id="service-image-upload"
                      />
                      <label
                        htmlFor="service-image-upload"
                        className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-300 hover:border-orange-500 hover:text-orange-700 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer transition shadow-2xs"
                      >
                        <Camera className="w-4 h-4 text-orange-600" />
                        <span>{imageDataUrl ? 'Change Photo' : 'Take / Choose Photo'}</span>
                      </label>
                      <span className="text-xs text-slate-500">
                        {imageFileName || 'JPG, PNG, WEBP (auto-compressed for fast upload)'}
                      </span>
                    </div>
                    {imageDataUrl && (
                      <button
                        type="button"
                        onClick={clearImage}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  {imageDataUrl && (
                    <div className="mt-3 flex items-center gap-3">
                      <img
                        src={imageDataUrl}
                        alt="Uploaded vehicle preview"
                        onClick={() =>
                          setPreviewImage({
                            src: imageDataUrl,
                            title: vehicleNumber || 'Service Photo Preview',
                          })
                        }
                        className="w-24 h-24 rounded-xl object-cover border border-slate-200 cursor-pointer shadow-2xs"
                      />
                      <div className="text-xs text-slate-600">
                        Click thumbnail to view full size. Saved into the{' '}
                        <strong>IMAGE</strong> column next to{' '}
                        <strong>LOGGED IN USER</strong>.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-semibold py-3 text-sm transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : '10. Submit Service Record'}</span>
              </button>
            </form>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="text-xs font-semibold text-slate-500">Total Service Records</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="text-xs font-semibold text-slate-500">Hub Services</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.hubCount}</div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="text-xs font-semibold text-slate-500">Onroad Services</div>
                <div className="text-2xl font-bold text-amber-700 mt-1">{stats.onroadCount}</div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="text-xs font-semibold text-slate-500">Unique Vehicles</div>
                <div className="text-2xl font-bold text-orange-600 mt-1">{stats.uniqueVehicles}</div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Top Reported Issues</h3>
                  <p className="text-xs text-slate-500">Based on current filtered records</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const rows = filteredRecords.map((r) => ({
                      'S.No': r.sNo,
                      'Date of Service': r.dateOfService,
                      City: r.city,
                      'Vehicle Number': r.vehicleNumber,
                      'Service Type': r.serviceType,
                      'Issue Details': r.issueDetails,
                      'Spares Used': r.sparesUsed,
                      'ODO Meter': r.odoMeter,
                      Location: r.location,
                      'Logged In User': r.loggedInUser || '',
                      Image: r.imageUrl || '',
                    }));
                    const sheet = XLSX.utils.json_to_sheet(rows);
                    const wb = XLSX.utils.book_new();
                    XLSX.utils.book_append_sheet(wb, sheet, 'Service Records');
                    XLSX.writeFile(wb, `EV91_Service_Records_${todayIsoDate()}.xlsx`);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Excel</span>
                </button>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topIssuesChart} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {topIssuesChart.map((_, idx) => (
                        <Cell key={idx} fill={idx % 2 === 0 ? '#ea580c' : '#f97316'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <Filter className="w-3.5 h-3.5 text-orange-600" />
                  <span>Filters</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFilterFromDate('');
                    setFilterToDate('');
                    setFilterCity('All');
                    setFilterType('All');
                    setFilterVehicle('');
                    setFilterIssue('');
                    setFilterSpare('');
                    setFilterLocation('');
                    setFilterUser('');
                  }}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="date"
                  value={filterFromDate}
                  onChange={(e) => setFilterFromDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <input
                  type="date"
                  value={filterToDate}
                  onChange={(e) => setFilterToDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <select
                  value={filterCity}
                  onChange={(e) => setFilterCity(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
                >
                  <option value="All">All Cities</option>
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
                >
                  <option value="All">All Types</option>
                  {SERVICE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={filterVehicle}
                  onChange={(e) => setFilterVehicle(e.target.value)}
                  placeholder="Search vehicle..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <input
                  type="text"
                  value={filterIssue}
                  onChange={(e) => setFilterIssue(e.target.value)}
                  placeholder="Search issue..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <input
                  type="text"
                  value={filterSpare}
                  onChange={(e) => setFilterSpare(e.target.value)}
                  placeholder="Search spare..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <input
                  type="text"
                  value={filterLocation}
                  onChange={(e) => setFilterLocation(e.target.value)}
                  placeholder="Search location..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <input
                  type="text"
                  value={filterUser}
                  onChange={(e) => setFilterUser(e.target.value)}
                  placeholder="Search logged-in user..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      <th className="py-3 px-3.5">S.NO</th>
                      <th className="py-3 px-3.5">DATE</th>
                      <th className="py-3 px-3.5">CITY</th>
                      <th className="py-3 px-3.5">VEHICLE NUMBER</th>
                      <th className="py-3 px-3.5">TYPE</th>
                      <th className="py-3 px-3.5">ISSUE DETAILS</th>
                      <th className="py-3 px-3.5">SPARES USED</th>
                      <th className="py-3 px-3.5">ODO</th>
                      <th className="py-3 px-3.5">LOCATION</th>
                      <th className="py-3 px-3.5">LOGGED IN USER</th>
                      <th className="py-3 px-3.5">IMAGE</th>
                      <th className="py-3 px-3.5 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {filteredRecords.map((r) => (
                      <tr key={r.sNo} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-3.5 font-semibold text-slate-900">{r.sNo}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap">{r.dateOfService}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap">{r.city}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setHistoryVehicle(r.vehicleNumber)}
                            className="inline-flex items-center gap-1 font-bold text-orange-700 hover:underline cursor-pointer"
                            title="View full vehicle service history"
                          >
                            <span>{r.vehicleNumber}</span>
                            <History className="w-3.5 h-3.5" />
                          </button>
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              r.serviceType === 'Hub'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.serviceType}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 max-w-xs">{r.issueDetails}</td>
                        <td className="py-3 px-3.5 max-w-xs">
                          {r.sparesUsed ? r.sparesUsed : <span className="italic text-slate-400">None</span>}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">{r.odoMeter}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap">{r.location}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap text-slate-600">
                          {r.loggedInUser || '—'}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {r.imageUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  src: r.imageUrl,
                                  title: `${r.vehicleNumber} (#${r.sNo})`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 group cursor-pointer"
                              title="View uploaded image"
                            >
                              <img
                                src={r.imageUrl}
                                alt={`${r.vehicleNumber} service`}
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 group-hover:ring-2 group-hover:ring-orange-500"
                              />
                            </button>
                          ) : (
                            <span className="italic text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingRecord({ ...r })}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              title="Edit record"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(r)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="Delete record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredRecords.length === 0 && (
                      <tr>
                        <td colSpan={12} className="py-8 text-center text-sm text-slate-500">
                          No matching service records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'masters' && (
          <div className="space-y-6">
            <InstallAppButton variant="card" />

            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Google Sheet Connection (EV91 Vehicle Service DB)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tabs: Service Records, Issue Master, Spare Master, Location Master, Dashboard Data
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => syncFromSheet(scriptUrl, false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sync Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedAll}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>Seed 138 BLR Records &amp; Masters to Sheet</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveSheetConfig} className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <input
                  type="url"
                  value={scriptUrl}
                  onChange={(e) => setScriptUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="lg:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs outline-none focus:border-orange-500"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={scriptToken}
                    onChange={(e) => setScriptToken(e.target.value)}
                    placeholder="API Token"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs outline-none focus:border-orange-500"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Save &amp; Sync
                  </button>
                </div>
              </form>

              {syncMessage && (
                <div className="text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  {syncMessage}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Issue Master ({issues.length})</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newIssueMaster}
                    onChange={(e) => setNewIssueMaster(e.target.value)}
                    placeholder="Add new issue..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddIssue()}
                    className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {issues.map((issue) => (
                    <div key={issue} className="py-1.5 text-slate-700">
                      {issue}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Spare Master ({spares.length})</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSpareMaster}
                    onChange={(e) => setNewSpareMaster(e.target.value)}
                    placeholder="Add new spare..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSpare()}
                    className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {spares.map((spare) => (
                    <div key={spare} className="py-1.5 text-slate-700">
                      {spare}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Location Master ({locations.length})</h3>
                <div className="flex gap-2">
                  <select
                    value={newLocCity}
                    onChange={(e) => setNewLocCity(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-orange-500"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newLocName}
                    onChange={(e) => setNewLocName(e.target.value)}
                    placeholder="Location name..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      handleAddLocation(newLocCity, newLocName);
                      setNewLocName('');
                    }}
                    className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {locations.map((loc, idx) => (
                    <div key={`${loc.city}-${loc.location}-${idx}`} className="py-1.5 flex justify-between">
                      <span className="text-slate-800 font-medium">{loc.location}</span>
                      <span className="text-slate-400">{loc.city}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav
        aria-label="Mobile Navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-3 items-center h-14">
          <button
            type="button"
            onClick={() => setActiveTab('entry')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              activeTab === 'entry' ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>Service Entry</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              activeTab === 'dashboard' ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('masters')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              activeTab === 'masters' ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Masters</span>
          </button>
        </div>
      </nav>

      <OfflineBanner pendingCount={0} />

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold truncate">{previewImage.title}</h3>
              <div className="flex items-center gap-2">
                {previewImage.src.startsWith('http') && (
                  <a
                    href={previewImage.src}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-semibold"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewImage.src}
                alt={previewImage.title}
                className="max-h-[68vh] w-auto rounded-xl object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {historyVehicle && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Service History — {historyVehicle}</h3>
                <p className="text-xs text-slate-300">
                  {vehicleHistoryRecords.length} total visits recorded
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryVehicle(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              {vehicleHistoryRecords.map((r) => (
                <div
                  key={r.sNo}
                  className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5 bg-slate-50/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      #{r.sNo} • {r.dateOfService} • {r.city} ({r.location})
                    </span>
                    <span className="font-semibold text-orange-700">
                      {r.serviceType} | ODO: {r.odoMeter || '—'} | User: {r.loggedInUser || '—'}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    <strong>Issues:</strong> {r.issueDetails || '—'}
                  </div>
                  <div className="text-slate-600">
                    <strong>Spares:</strong> {r.sparesUsed || 'None'}
                  </div>
                  {r.imageUrl && (
                    <div className="pt-1">
                      <img
                        src={r.imageUrl}
                        alt={`${r.vehicleNumber} visit`}
                        onClick={() =>
                          setPreviewImage({
                            src: r.imageUrl,
                            title: `${r.vehicleNumber} (#${r.sNo})`,
                          })
                        }
                        className="w-20 h-20 rounded-lg object-cover border border-slate-200 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {editingRecord && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateRecord}
            className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 bg-orange-600 text-white flex items-center justify-between">
              <h3 className="text-base font-bold">Edit Service Record #{editingRecord.sNo}</h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Service</label>
                  <input
                    type="date"
                    value={editingRecord.dateOfService || ''}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, dateOfService: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vehicle Number</label>
                  <input
                    type="text"
                    value={editingRecord.vehicleNumber || ''}
                    onChange={(e) =>
                      setEditingRecord({
                        ...editingRecord,
                        vehicleNumber: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <select
                    value={editingRecord.city || 'Bangalore'}
                    onChange={(e) => setEditingRecord({ ...editingRecord, city: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Service Type</label>
                  <select
                    value={editingRecord.serviceType || 'Hub'}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, serviceType: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                  >
                    {SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ODO Meter</label>
                  <input
                    type="text"
                    value={editingRecord.odoMeter || ''}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, odoMeter: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={editingRecord.location || ''}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, location: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Logged In User</label>
                  <input
                    type="text"
                    value={editingRecord.loggedInUser || ''}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, loggedInUser: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Image URL</label>
                <input
                  type="text"
                  value={editingRecord.imageUrl || ''}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, imageUrl: e.target.value })
                  }
                  placeholder="https://... or image link"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Issue Details</label>
                <input
                  type="text"
                  value={editingRecord.issueDetails || ''}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, issueDetails: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Spares Used</label>
                <input
                  type="text"
                  value={editingRecord.sparesUsed || ''}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, sparesUsed: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-orange-600 hover:bg-orange-700 px-4 py-2 font-semibold text-white cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
