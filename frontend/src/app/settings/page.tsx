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
  Settings,
  User,
  Sliders,
  FolderKanban,
  Database,
  Download,
  Upload,
  Trash2,
  Check,
  AlertTriangle,
  Info,
  CheckCircle2,
  X,
  Compass,
} from 'lucide-react';

const TABS = [
  { id: 'profile', label: 'Designer Profile', icon: User },
  { id: 'preferences', label: 'Preferences & Units', icon: Sliders },
  { id: 'workspace', label: 'Default Workspace', icon: FolderKanban },
  { id: 'data', label: 'Storage & Backup', icon: Database },
];

export default function SettingsPage() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    projects,
    exportAllProjectsJSON,
    importProjectsJSON,
    clearAllLocalData,
    initFromStorage,
  } = useRoomStore();

  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'workspace' | 'data'>('profile');
  const [saveBanner, setSaveBanner] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form states
  const [designerName, setDesignerName] = useState(settings.designerName);
  const [designerRole, setDesignerRole] = useState(settings.designerRole);
  const [bio, setBio] = useState(settings.bio);
  const [units, setUnits] = useState(settings.units);
  const [reducedMotion, setReducedMotion] = useState(settings.reducedMotion);
  const [gridSnapping, setGridSnapping] = useState(settings.gridSnapping);
  const [showDimensionLabels, setShowDimensionLabels] = useState(settings.showDimensionLabels);
  const [defaultCurrency, setDefaultCurrency] = useState(settings.defaultCurrency);

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    initFromStorage();
  }, [initFromStorage, router]);

  useEffect(() => {
    setDesignerName(settings.designerName);
    setDesignerRole(settings.designerRole);
    setBio(settings.bio);
    setUnits(settings.units);
    setReducedMotion(settings.reducedMotion);
    setGridSnapping(settings.gridSnapping);
    setShowDimensionLabels(settings.showDimensionLabels);
    setDefaultCurrency(settings.defaultCurrency);
  }, [settings]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      designerName,
      designerRole,
      bio,
    });
    triggerSaveBanner();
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
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonStr);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `roomwise-backup-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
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
              <form onSubmit={handleSaveProfile} className="space-y-6">
                <div>
                  <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                    Designer Profile
                  </h2>
                  <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                    Personalize your interior designer workspace identity.
                  </p>
                </div>

                {/* Honest guest notice */}
                <div className="bg-amber-50/70 border border-amber-200/80 p-3.5 rounded-2xl text-xs text-amber-900 flex items-start gap-3">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="leading-relaxed font-light">
                    <strong>Guest Local Workspace:</strong> RoomWise runs client-side with no cloud account required. Your profile and projects persist in your browser's private local storage.
                  </div>
                </div>

                {/* Avatar Preview */}
                <div className="flex items-center gap-4 pt-2">
                  <div className="w-16 h-16 rounded-full bg-[#596034] text-[#F4F1EA] flex items-center justify-center font-display font-medium text-2xl shadow-md border-2 border-white">
                    {designerName ? designerName.charAt(0) : 'A'}
                  </div>
                  <div>
                    <div className="font-display font-medium text-base text-[#161513]">
                      {designerName || 'Designer'}
                    </div>
                    <div className="text-xs text-[#596034] font-mono">
                      {designerRole || 'Lead Planner'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                      Designer Name
                    </label>
                    <input
                      type="text"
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

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                    Design Philosophy / Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none leading-relaxed"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="py-2.5 px-6 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors shadow-sm"
                  >
                    Save Profile Changes
                  </button>
                </div>
              </form>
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

            {/* Tab 3: Workspace */}
            {activeTab === 'workspace' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                    Default Workspace Specs
                  </h2>
                  <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                    Default dimensions applied when generating new rooms or launching empty templates.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white p-4 rounded-2xl border border-[#161513]/10">
                    <span className="text-[11px] uppercase tracking-wider text-[#596034] font-semibold block mb-1">
                      Standard Width
                    </span>
                    <span className="font-display font-medium text-xl text-[#161513]">5.5 Metres</span>
                    <span className="text-[11px] text-[#4A453D] block mt-1">East-West axis</span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-[#161513]/10">
                    <span className="text-[11px] uppercase tracking-wider text-[#596034] font-semibold block mb-1">
                      Standard Length
                    </span>
                    <span className="font-display font-medium text-xl text-[#161513]">6.0 Metres</span>
                    <span className="text-[11px] text-[#4A453D] block mt-1">North-South axis</span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-[#161513]/10">
                    <span className="text-[11px] uppercase tracking-wider text-[#596034] font-semibold block mb-1">
                      Ceiling Height
                    </span>
                    <span className="font-display font-medium text-xl text-[#161513]">2.8 Metres</span>
                    <span className="text-[11px] text-[#4A453D] block mt-1">Vertical clearance</span>
                  </div>
                </div>

                <div className="bg-white/90 p-4 rounded-2xl border border-[#161513]/10 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display font-medium text-base text-[#161513] m-0">
                      You currently have {projects.length} room project(s)
                    </h3>
                    <p className="text-xs text-[#4A453D] mt-0.5 m-0 font-light">
                      Each project maintains its own furniture layout, door clearances, and color palettes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (window.location.href = '/projects')}
                    className="py-2 px-4 rounded-full bg-[#161513] text-[#F4F1EA] text-xs font-medium hover:bg-[#B5744C] cursor-pointer shrink-0"
                  >
                    View Projects
                  </button>
                </div>
              </div>
            )}

            {/* Tab 4: Data & Backup */}
            {activeTab === 'data' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display font-medium text-2xl text-[#161513] m-0">
                    Storage & Backup
                  </h2>
                  <p className="text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                    Export your designs as standalone JSON files to back up or transfer to another device.
                  </p>
                </div>

                {importStatus && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{importStatus}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Export Backup Card */}
                  <div className="bg-white p-5 rounded-2xl border border-[#161513]/10 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#596034] uppercase tracking-wider mb-1">
                        <Download className="w-4 h-4" />
                        <span>Export Backup</span>
                      </div>
                      <h3 className="font-display font-medium text-lg text-[#161513] m-0 mb-1">
                        Download All Projects
                      </h3>
                      <p className="text-xs text-[#4A453D] font-light leading-relaxed m-0">
                        Bundles all {projects.length} room layouts, furniture coordinates, and designer preferences into a single JSON file.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleExportBackup}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#DEC8A8]" />
                      <span>Download .roomwise JSON</span>
                    </button>
                  </div>

                  {/* Restore Backup Card */}
                  <div className="bg-white p-5 rounded-2xl border border-[#161513]/10 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#596034] uppercase tracking-wider mb-1">
                        <Upload className="w-4 h-4" />
                        <span>Restore Backup</span>
                      </div>
                      <h3 className="font-display font-medium text-lg text-[#161513] m-0 mb-1">
                        Import Backup File
                      </h3>
                      <p className="text-xs text-[#4A453D] font-light leading-relaxed m-0">
                        Load a previously exported RoomWise JSON file into your browser. Existing projects will be updated.
                      </p>
                    </div>

                    <label className="w-full py-2.5 px-4 rounded-xl border border-[#161513]/20 bg-white hover:bg-black/5 text-xs font-medium text-[#161513] flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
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
                </div>

                {/* Danger Zone: Clear Local Data */}
                <div className="pt-6 border-t border-[#161513]/10">
                  <div className="bg-red-50/60 border border-red-200/80 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display font-medium text-base text-red-950 m-0">
                        Reset Local Workspace
                      </h3>
                      <p className="text-xs text-red-800/80 mt-1 font-light leading-relaxed m-0">
                        Clears all projects, activity logs, and preferences from local storage and restores default room configurations.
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
