'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Eye, EyeOff, User, Lock, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

export default function AuthModal() {
  const router = useRouter();
  const {
    isAuthModalOpen,
    authModalMode,
    currentUser,
    initAuth,
    login,
    signup,
    closeAuthModal,
    openAuthModal,
  } = useAuthStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const [mode, setMode] = useState<'login' | 'signup'>(authModalMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);

  // Sync local mode with store
  useEffect(() => {
    setMode(authModalMode);
  }, [authModalMode]);

  // Focus input when opened
  useEffect(() => {
    if (isAuthModalOpen) {
      setError(null);
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => usernameRef.current?.focus(), 120);
    }
  }, [isAuthModalOpen]);

  // If already logged in and modal opens, close it
  useEffect(() => {
    if (isAuthModalOpen && currentUser) {
      closeAuthModal();
    }
  }, [isAuthModalOpen, currentUser, closeAuthModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    await new Promise((r) => setTimeout(r, 300)); // small UX delay

    if (mode === 'login') {
      const result = login(username, password);
      if (result.success) {
        router.push('/projects');
      } else {
        setError(result.error ?? 'Login failed.');
      }
    } else {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        setLoading(false);
        return;
      }
      const result = signup(username, password);
      if (result.success) {
        router.push('/projects');
      } else {
        setError(result.error ?? 'Sign up failed.');
      }
    }
    setLoading(false);
  };

  const switchMode = (m: 'login' | 'signup') => {
    setMode(m);
    setError(null);
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    openAuthModal(m);
  };

  if (!isAuthModalOpen) return null;

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="auth-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeAuthModal}
            className="fixed inset-0 z-[200] bg-[#161513]/70 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Modal panel */}
          <motion.div
            key="auth-panel"
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-[201] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={mode === 'login' ? 'Sign in to RoomWise' : 'Create a RoomWise account'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[420px] bg-[#F4F1EA] rounded-2xl shadow-2xl border border-[#161513]/10 overflow-hidden"
            >
              {/* Decorative top bar */}
              <div className="h-1 w-full bg-gradient-to-r from-[#B5744C] via-[#DEC8A8] to-[#596034]" />

              <div className="px-8 pt-7 pb-8">
                {/* Header */}
                <div className="flex items-start justify-between mb-6">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="font-display font-medium text-[20px] tracking-tight text-[#161513]">
                        RoomWise
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C] animate-pulse" />
                    </div>
                    <h2 className="font-display font-medium text-[26px] leading-tight tracking-tight text-[#161513]">
                      {mode === 'login' ? 'Welcome back' : 'Create account'}
                    </h2>
                    <p className="font-sans text-sm text-[#161513]/60 mt-0.5">
                      {mode === 'login'
                        ? 'Sign in to access your designs'
                        : 'Start designing your dream space'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeAuthModal}
                    className="mt-1 w-8 h-8 rounded-full border border-[#161513]/15 flex items-center justify-center text-[#161513]/50 hover:text-[#161513] hover:bg-black/5 transition-all cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Mode toggle tabs */}
                <div className="flex gap-1 p-1 bg-[#161513]/6 rounded-xl mb-6">
                  {(['login', 'signup'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => switchMode(m)}
                      className={`flex-1 py-2 text-sm font-sans font-medium rounded-lg transition-all duration-200 cursor-pointer ${
                        mode === m
                          ? 'bg-[#161513] text-[#F4F1EA] shadow-sm'
                          : 'text-[#161513]/60 hover:text-[#161513]'
                      }`}
                    >
                      {m === 'login' ? 'Sign In' : 'Sign Up'}
                    </button>
                  ))}
                </div>

                {/* Error banner */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                      className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-3 text-sm font-sans overflow-hidden"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {/* Username */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="auth-username"
                      className="font-sans text-xs font-medium text-[#161513]/70 uppercase tracking-wide"
                    >
                      Username
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#161513]/40" />
                      <input
                        id="auth-username"
                        ref={usernameRef}
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. test"
                        required
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#161513]/15 bg-white/70 font-sans text-sm text-[#161513] placeholder:text-[#161513]/35 focus:outline-none focus:ring-2 focus:ring-[#B5744C]/40 focus:border-[#B5744C] transition-all"
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="auth-password"
                      className="font-sans text-xs font-medium text-[#161513]/70 uppercase tracking-wide"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#161513]/40" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'login' ? 'Your password' : 'Min. 6 characters'}
                        required
                        className="w-full pl-10 pr-11 py-3 rounded-xl border border-[#161513]/15 bg-white/70 font-sans text-sm text-[#161513] placeholder:text-[#161513]/35 focus:outline-none focus:ring-2 focus:ring-[#B5744C]/40 focus:border-[#B5744C] transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#161513]/40 hover:text-[#161513]/70 transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password (signup only) */}
                  <AnimatePresence>
                    {mode === 'signup' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="flex flex-col gap-1.5 overflow-hidden"
                      >
                        <label
                          htmlFor="auth-confirm"
                          className="font-sans text-xs font-medium text-[#161513]/70 uppercase tracking-wide"
                        >
                          Confirm Password
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#161513]/40" />
                          <input
                            id="auth-confirm"
                            type={showConfirm ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Repeat password"
                            required={mode === 'signup'}
                            className="w-full pl-10 pr-11 py-3 rounded-xl border border-[#161513]/15 bg-white/70 font-sans text-sm text-[#161513] placeholder:text-[#161513]/35 focus:outline-none focus:ring-2 focus:ring-[#B5744C]/40 focus:border-[#B5744C] transition-all"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirm(!showConfirm)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#161513]/40 hover:text-[#161513]/70 transition-colors cursor-pointer"
                            aria-label={showConfirm ? 'Hide password' : 'Show password'}
                          >
                            {showConfirm ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Submit */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-1 w-full py-3.5 rounded-xl bg-[#161513] text-[#F4F1EA] font-sans font-medium text-sm flex items-center justify-center gap-2 hover:bg-[#2a2824] active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-2"
                  >
                    {loading ? (
                      <svg
                        className="animate-spin w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          d="M12 3a9 9 0 1 0 9 9"
                          className="opacity-25"
                        />
                        <path strokeLinecap="round" d="M12 3a9 9 0 0 1 9 9" />
                      </svg>
                    ) : (
                      <>
                        <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Footer note */}
                {mode === 'login' && (
                  <p className="font-sans text-xs text-[#161513]/45 text-center mt-5">
                    Demo credentials: <span className="font-medium text-[#161513]/65">test</span> /{' '}
                    <span className="font-medium text-[#161513]/65">test123</span>
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
