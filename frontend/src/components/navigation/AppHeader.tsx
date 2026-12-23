'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import GlobalVoiceControl from './GlobalVoiceControl';
import ThemeSwitch from '../ThemeSwitch';
import { SignOutDialog } from '../AccountDialog';
import {
  FolderKanban,
  Settings,
  HelpCircle,
  Menu,
  X,
  ArrowRight,
  LogOut,
} from 'lucide-react';

interface AppHeaderProps {
  className?: string;
  transparentOnTop?: boolean;
}

const NAV_LINKS = [
  { name: 'Projects', href: '/projects', icon: FolderKanban },
  { name: 'Help', href: '/help', icon: HelpCircle },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function AppHeader({ className = '', transparentOnTop = false }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const {
    checkBackend,
    settings,
  } = useRoomStore();

  const { currentUser, initAuth, logout } = useAuthStore();

  useEffect(() => {
    initAuth();
    checkBackend();
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [checkBackend, initAuth]);

  const handleLogout = () => {
    setConfirmLogout(false);
    logout();
    router.push('/');
  };

  const displayUserName = currentUser?.displayName || currentUser?.username || settings.designerName;

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full transition-all duration-300 ${
          transparentOnTop && !scrolled
            ? 'bg-transparent border-b border-transparent'
            : 'bg-canvas/90 backdrop-blur-md border-b border-ink/10 shadow-[0_4px_20px_-10px_rgba(22,21,19,0.06)]'
        } ${className}`}
      >
        <div className="max-w-[1360px] mx-auto px-2 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-1 sm:gap-4">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-1.5 text-decoration-none group select-none"
              aria-label="RoomWise Home"
            >
              <span className="font-display font-medium text-lg sm:text-[22px] tracking-tight text-ink group-hover:opacity-90 transition-opacity">
                RoomWise
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C] animate-pulse" />
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          <nav
            aria-label="Application Navigation"
            className="hidden lg:flex items-center gap-1 bg-ink/5 p-1 rounded-full border border-ink/10"
          >
            {NAV_LINKS.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));

              return (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-sans font-medium transition-all duration-200 flex items-center gap-1.5 text-decoration-none ${
                    isActive
                      ? 'text-[#F4F1EA] shadow-sm'
                      : 'text-muted hover:text-ink hover:bg-ink/5'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeNavIndicator"
                      className="absolute inset-0 bg-solid rounded-full z-0"
                      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{link.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Action buttons */}
          <div className="flex items-center gap-1 sm:gap-2.5">
            <ThemeSwitch />
            <GlobalVoiceControl key={pathname} />

            {/* User profile pill */}
            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/settings"
                  className="max-[365px]:hidden flex items-center gap-2 p-1.5 sm:pr-3 rounded-full bg-surface/70 hover:bg-surface border border-ink/10 text-xs text-ink transition-all text-decoration-none"
                  title="Open Workspace Settings"
                >
                  <div className="w-7 h-7 rounded-full bg-[#596034] text-[#F4F1EA] flex items-center justify-center font-display font-medium text-xs uppercase">
                    {displayUserName.charAt(0)}
                  </div>
                  <span className="hidden xl:inline font-medium text-xs text-ink max-w-[100px] truncate">
                    {displayUserName}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="p-2 rounded-full bg-surface/70 hover:bg-status-red-50 hover:text-status-red-700 hover:border-red-200 border border-ink/10 text-ink/70 transition-all cursor-pointer"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/"
                className="px-4 py-2 rounded-full bg-solid text-[#F4F1EA] text-xs font-sans font-medium hover:bg-[#B5744C] transition-colors text-decoration-none"
              >
                Sign In
              </Link>
            )}

            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center text-ink hover:bg-ink/5 transition-colors cursor-pointer"
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>
      {confirmLogout && currentUser && (
        <SignOutDialog onDismiss={() => setConfirmLogout(false)} onConfirm={handleLogout}/>
      )}

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden fixed top-18 inset-x-0 z-30 bg-canvas border-b border-ink/15 shadow-2xl px-6 py-6 overflow-hidden"
          >
            <div className="flex flex-col gap-2">
              {NAV_LINKS.map((link) => {
                const Icon = link.icon;
                const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between p-3.5 rounded-xl text-sm font-sans font-medium text-decoration-none transition-colors ${
                      isActive
                        ? 'bg-solid text-[#F4F1EA]'
                        : 'text-ink hover:bg-ink/5'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 text-clay" />
                      <span>{link.name}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 opacity-50" />
                  </Link>
                );
              })}

              <div className="pt-4 border-t border-ink/10 mt-2">
                <Link
                  href="/projects"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 px-4 rounded-xl bg-solid text-[#F4F1EA] font-sans font-medium text-sm flex items-center justify-center gap-2 text-decoration-none"
                >
                  <FolderKanban className="w-4 h-4 text-[#DEC8A8]" />
                  <span>Go to Projects</span>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
