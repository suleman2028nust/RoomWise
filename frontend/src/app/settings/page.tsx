'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  User,
  Sliders,
  Database,
  Download,
  Upload,
  AlertTriangle,
  Info,
  CheckCircle2,
  Lock,
  Square,
  CheckSquare,
} from 'lucide-react';

const TABS = [
  { id: 'profile', label: 'Designer Profile', icon: User },
  { id: 'preferences', label: 'Preferences & Units', icon: Sliders },
  { id: 'data', label: 'Storage & Backup', icon: Database },
];

export default function SettingsPage() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    projects,
    exportAllProjectsJSON,
    exportSelectedProjectsJSON,
    importProjectsJSON,
    clearAllLocalData,
    initFromStorage,
  } = useRoomStore();

  const { currentUser, updateProfile, changePassword } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'data'>(() => typeof window === 'undefined' ? 'profile' : (window as Window & { __roomwisePendingSettingsTab?: 'profile' | 'preferences' | 'data' }).__roomwisePendingSettingsTab ?? 'profile');
  const [saveBanner, setSaveBanner] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Export selection state
  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(new Set());

  // Form states
  const resolvedName = currentUser?.displayName || currentUser?.username || settings.designerName;
  const [designerName, setDesignerName] = useState(resolvedName);
  const [designerRole, setDesignerRole] = useState(settings.designerRole);
  const [units, setUnits] = useState(settings.units);
  const [reducedMotion, setReducedMotion] = useState(settings.reducedMotion);
  const [gridSnapping, setGridSnapping] = useState(settings.gridSnapping);
  const [showDimensionLabels, setShowDimensionLabels] = useState(settings.showDimensionLabels);
  const [defaultCurrency, setDefaultCurrency] = useState(settings.defaultCurrency);

  // Password change states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const win = window as unknown as { __roomwisePendingSettingsTab?: 'profile' | 'preferences' | 'data' };
    if (win.__roomwisePendingSettingsTab) {
      delete win.__roomwisePendingSettingsTab;
    }
    const handler = (e: Event) => {
      const tab = (e as CustomEvent<'profile' | 'preferences' | 'data'>).detail;
      if (tab) setActiveTab(tab);
    };
    window.addEventListener('roomwise:settings-tab', handler);
    return () => window.removeEventListener('roomwise:settings-tab', handler);
  }, []);

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    initFromStorage();
  }, [initFromStorage, router]);

  const [formSource, setFormSource] = useState({ settings, currentUser });
  if (formSource.settings !== settings || formSource.currentUser !== currentUser) {
    setFormSource({ settings, currentUser });
    setDesignerName(currentUser?.displayName || currentUser?.username || settings.designerName);
    setDesignerRole(settings.designerRole);
    setUnits(settings.units);
    setReducedMotion(settings.reducedMotion);
    setGridSnapping(settings.gridSnapping);
    setShowDimensionLabels(settings.showDimensionLabels);
    setDefaultCurrency(settings.defaultCurrency);
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = designerName.trim() || currentUser?.username || 'Designer';
    setDesignerName(cleanName);
    updateSettings({
      designerName: cleanName,
      designerRole: designerRole.trim() || 'Interior Planner',
    });
    updateProfile({ displayName: cleanName });
    triggerSaveBanner();
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    const res = changePassword(currentPassword, newPassword);
    if (res.success) {
      setPasswordMessage({ type: 'success', text: 'Password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMessage({ type: 'error', text: res.error || 'Could not update password.' });
    }
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      units,
      reducedMotion,
      gridSnapping,
      showDimensionLabels,
      defaultCurrency,
    });
    triggerSaveBanner();
  };

  const triggerSaveBanner = () => {
    setSaveBanner(true);
    setTimeout(() => setSaveBanner(false), 2500);
  };

  const handleExportBackup = () => {
    const jsonStr = exportAllProjectsJSON();
    triggerDownload(jsonStr, `roomwise-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const handleExportSelected = () => {
    if (selectedExportIds.size === 0) return;
    const jsonStr = exportSelectedProjectsJSON(Array.from(selectedExportIds));
    const names = projects
      .filter((p) => selectedExportIds.has(p.id))
      .map((p) => p.name.toLowerCase().replace(/\s+/g, '-').slice(0, 20))
      .join('_');
    triggerDownload(jsonStr, `roomwise-${names}-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const triggerDownload = (jsonStr: string, filename: string) => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonStr);
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', filename);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const toggleExportId = (id: string) => {
    setSelectedExportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedExportIds.size === projects.length) {
      setSelectedExportIds(new Set());
    } else {
      setSelectedExportIds(new Set(projects.map((p) => p.id)));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = importProjectsJSON(content);
      if (success) {
        setImportStatus('Backup restored successfully! All room projects loaded.');
      } else {
        setImportStatus('Failed to import backup: invalid file format.');
      }
      setTimeout(() => setImportStatus(null), 4000);
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmClear = () => {
    clearAllLocalData();
    setIsClearModalOpen(false);
    triggerSaveBanner();
  };

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header Block */}
        <section className="pb-8 border-b border-[#161513]/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#B5744C]" />
              <span className="font-sans text-xs uppercase tracking-widest text-[#596034] font-semibold">
                Workspace Configuration
              </span>
            </div>
            <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#161513] m-0">
              Settings & Preferences
            </h1>
            <p className="font-sans text-sm sm:text-base text-[#4A453D] mt-2 max-w-xl font-light leading-relaxed">
              Customize units, profile identity, interface preferences, and manage your local project backups.
            </p>
          </div>

          <AnimatePresence>
            {saveBanner && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Changes saved to local storage</span>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Tabbed Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 py-8 items-start">
          {/* Left Tab Navigation */}
          <nav
            aria-label="Settings Categories"
            className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-sans font-medium transition-all flex items-center gap-3 shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#161513] text-[#F4F1EA] shadow-sm'
                      : 'bg-white/60 hover:bg-white text-[#4A453D] hover:text-[#161513] border border-[#161513]/10'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#DEC8A8]' : 'text-[#596034]'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Content Panel */}
          <div className="lg:col-span-9 bg-white/80 p-6 sm:p-9 rounded-3xl border border-[#161513]/10 shadow-xs">
            {/* Tab 1: Profile */}
            {activeTab === 'profile' && (
              <div className="space-y-8">
                <form onSubmit={handleSaveProfile} className="space-y-6">
                  <div>
                    <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                      Designer Profile
                    </h2>
                    <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                      Personalize your RoomWise account identity and workspace role.
                    </p>
                  </div>

                  {/* Signed-in account notice */}
                  <div className="bg-[#596034]/8 border border-[#596034]/20 p-3.5 rounded-2xl text-xs text-[#161513] flex items-start gap-3">
                    <Info className="w-4 h-4 text-[#596034] shrink-0 mt-0.5" />
                    <div className="leading-relaxed font-light">
                      <strong>Signed in as @{currentUser?.username || 'designer'}:</strong> Your profile, room projects, and workspace preferences are saved privately to your account on this browser.
                    </div>
                  </div>

                  {/* Avatar Preview */}
                  <div className="flex items-center gap-4 pt-2">
                    <div className="w-16 h-16 rounded-full bg-[#596034] text-[#F4F1EA] flex items-center justify-center font-display font-medium text-2xl shadow-md border-2 border-white uppercase">
                      {designerName ? designerName.charAt(0) : 'D'}
                    </div>
                    <div>
                      <div className="font-display font-medium text-base text-[#161513]">
                        {designerName || currentUser?.username || 'Designer'}
                      </div>
                      <div className="text-xs text-[#596034] font-mono">
                        {designerRole || 'Lead Planner'} · @{currentUser?.username || 'designer'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        value={designerName}
                        onChange={(e) => setDesignerName(e.target.value)}
                        className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                        Role / Title
                      </label>
                      <input
                        type="text"
                        value={designerRole}
                        onChange={(e) => setDesignerRole(e.target.value)}
                        className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      className="py-2.5 px-6 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors shadow-sm"
                    >
                      Save Profile Changes
                    </button>
                  </div>
                </form>

                {/* Change Password Section */}
                <form
                  onSubmit={handleChangePassword}
                  className="pt-6 border-t border-[#161513]/10 space-y-5"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#161513]/5 border border-[#161513]/10 flex items-center justify-center">
                      <Lock className="w-4 h-4 text-[#596034]" />
                    </div>
                    <div>
                      <h3 className="font-display font-medium text-lg text-[#161513] m-0">
                        Change Password
                      </h3>
                      <p className="text-xs text-[#4A453D] m-0 font-light">
                        Update your account password (minimum 6 characters).
                      </p>
                    </div>
                  </div>

                  {passwordMessage && (
                    <div
                      className={`p-3 rounded-2xl text-xs font-medium flex items-center gap-2 border ${
                        passwordMessage.type === 'success'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-900'
                      }`}
                    >
                      {passwordMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span>{passwordMessage.text}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <button
                      type="submit"
                      className="py-2.5 px-6 rounded-full bg-white border border-[#161513]/20 hover:border-[#161513] hover:bg-[#161513] hover:text-[#F4F1EA] text-[#161513] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Update Password
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Tab 2: Preferences */}
            {activeTab === 'preferences' && (
              <form onSubmit={handleSavePreferences} className="space-y-6">
                <div>
                  <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                    Preferences & Units
                  </h2>
                  <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                    Adjust measurement systems, animation speeds, and display conventions.
                  </p>
                </div>

                {/* Units Switcher */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034]">
                    Measurement Units
                  </label>
                  <div className="grid grid-cols-2 gap-3 max-w-md">
                    <button
                      type="button"
                      onClick={() => setUnits('metric')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        units === 'metric'
                          ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                          : 'bg-white text-[#161513] border-[#161513]/15'
                      }`}
                    >
                      <div className="font-display font-medium text-sm">Metric (Metres)</div>
                      <div className="text-[11px] opacity-75 mt-0.5">m, cm, square metres (m²)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUnits('imperial')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        units === 'imperial'
                          ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                          : 'bg-white text-[#161513] border-[#161513]/15'
                      }`}
                    >
                      <div className="font-display font-medium text-sm">Imperial (Feet)</div>
                      <div className="text-[11px] opacity-75 mt-0.5">ft, in, square feet (sq ft)</div>
                    </button>
                  </div>
                </div>

                {/* Currency */}
                <div className="max-w-xs">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                    Default Currency Symbol
                  </label>
                  <select
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value)}
                    className="w-full bg-white border border-[#161513]/20 rounded-xl p-2.5 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="PKR">PKR (Rs)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="NGN">NGN (₦)</option>
                  </select>
                </div>

                {/* Toggles */}
                <div className="space-y-3 pt-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gridSnapping}
                      onChange={(e) => setGridSnapping(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#161513]"
                    />
                    <div>
                      <span className="text-xs font-medium text-[#161513] block">
                        Snap to 1m Floor Grid
                      </span>
                      <span className="text-[11px] text-[#4A453D] block font-light">
                        Gently snaps furniture centers to 0.1m increments for neat alignment.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showDimensionLabels}
                      onChange={(e) => setShowDimensionLabels(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#161513]"
                    />
                    <div>
                      <span className="text-xs font-medium text-[#161513] block">
                        Show Architectural Wall Measurements
                      </span>
                      <span className="text-[11px] text-[#4A453D] block font-light">
                        Displays boundary dimension lines along the South and West walls in 2D view.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reducedMotion}
                      onChange={(e) => setReducedMotion(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#161513]"
                    />
                    <div>
                      <span className="text-xs font-medium text-[#161513] block">
                        Respect Reduced Motion
                      </span>
                      <span className="text-[11px] text-[#4A453D] block font-light">
                        Minimizes non-essential transitions and view rotation animations.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="py-2.5 px-6 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors shadow-sm"
                  >
                    Save Preferences
                  </button>
                </div>
              </form>
            )}

            {/* Tab 3: Data & Backup */}
            {activeTab === 'data' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                    Storage & Backup
                  </h2>
                  <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                    Export selected or all designs as JSON files. Import a backup to restore a previous workspace.
                  </p>
                </div>

                {importStatus && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{importStatus}</span>
                  </div>
                )}

                {/* Project Selection for Export */}
                <div className="bg-white rounded-2xl border border-[#161513]/10 overflow-hidden">
                  {/* Header row */}
                  <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#161513]/10 bg-[#F4F1EA]/60">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="flex items-center gap-2 cursor-pointer group"
                      >
                        {selectedExportIds.size === projects.length && projects.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-[#596034]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#161513]/40 group-hover:text-[#596034]" />
                        )}
                        <span className="text-xs font-semibold text-[#161513] uppercase tracking-wider">
                          {selectedExportIds.size === projects.length && projects.length > 0
                            ? 'Deselect All'
                            : 'Select All'}
                        </span>
                      </button>
                      {selectedExportIds.size > 0 && (
                        <span className="text-[11px] text-[#596034] font-mono bg-[#596034]/10 px-2 py-0.5 rounded-full">
                          {selectedExportIds.size} selected
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedExportIds.size > 0 && selectedExportIds.size < projects.length && (
                        <button
                          type="button"
                          onClick={handleExportSelected}
                          className="flex items-center gap-1.5 py-1.5 px-3.5 rounded-full bg-[#596034] text-[#F4F1EA] hover:bg-[#4a5230] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Selected ({selectedExportIds.size})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleExportBackup}
                        className="flex items-center gap-1.5 py-1.5 px-3.5 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-[#DEC8A8]" />
                        <span>Download All</span>
                      </button>
                    </div>
                  </div>

                  {/* Project list */}
                  <div className="divide-y divide-[#161513]/8">
                    {projects.map((project) => {
                      const isSelected = selectedExportIds.has(project.id);
                      const area = (project.room.width * project.room.length).toFixed(1);
                      return (
                        <label
                          key={project.id}
                          className={`flex items-center gap-4 px-5 py-3.5 cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#596034]/6' : 'hover:bg-black/3'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleExportId(project.id)}
                            className="w-4 h-4 rounded accent-[#596034] shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-[#161513] truncate font-display">
                                {project.name}
                              </span>
                              <span className="text-[11px] text-[#596034] bg-[#596034]/10 px-2 py-0.5 rounded-full font-sans">
                                {project.preferences.roomType}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#4A453D]/70 font-mono mt-0.5">
                              {project.room.width}m × {project.room.length}m · {area} m² ·{' '}
                              {project.furniture.length} items · {project.preferences.style}
                            </div>
                          </div>
                          <div className="text-[11px] text-[#4A453D]/50 font-mono shrink-0">
                            {new Date(project.updatedAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Restore Backup */}
                <div className="bg-white p-5 rounded-2xl border border-[#161513]/10 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#596034] uppercase tracking-wider">
                    <Upload className="w-4 h-4" />
                    <span>Restore Backup</span>
                  </div>
                  <div>
                    <h3 className="font-display font-medium text-base text-[#161513] m-0 mb-0.5">Import Backup File</h3>
                    <p className="text-xs text-[#4A453D] font-light leading-relaxed m-0">
                      Load a previously exported RoomWise JSON file into your browser. Projects in the file will be merged in.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 py-2.5 px-5 rounded-xl border border-[#161513]/20 bg-white hover:bg-black/5 text-xs font-medium text-[#161513] cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#596034]" />
                    <span>Select JSON File</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Danger Zone */}
                <div className="pt-2 border-t border-[#161513]/10">
                  <div className="bg-red-50/60 border border-red-200/80 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display font-medium text-base text-red-950 m-0">
                        Reset Local Workspace
                      </h3>
                      <p className="text-xs text-red-800/80 mt-1 font-light leading-relaxed m-0">
                        Clears all projects and preferences from local storage and restores default room configurations.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsClearModalOpen(true)}
                      className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
                    >
                      Clear All Data
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Confirmation Modal for Clearing Data */}
      <AnimatePresence>
        {isClearModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#F4F1EA] text-[#161513] w-full max-w-sm p-6 rounded-3xl border border-red-200 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-display font-medium text-lg m-0">
                  Reset Everything?
                </h3>
              </div>
              <p className="text-xs text-[#4A453D] leading-relaxed m-0 font-light">
                This will delete your custom projects and revert RoomWise to initial factory defaults. This action cannot be undone unless you have downloaded a JSON backup.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsClearModalOpen(false)}
                  className="py-2 px-4 rounded-xl border border-[#161513]/20 text-xs font-medium hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Confirm Reset
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}
