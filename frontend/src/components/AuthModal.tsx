'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { AccountDialog } from './AccountDialog';


function PasswordField({ confirm = false, signup }: { confirm?: boolean; signup: boolean }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? 'confirmation' : 'password';
  return <div>
    <label htmlFor={name}>{confirm ? 'Confirm password' : 'Password'}</label>
    <div className="account-field">
      <LockKeyhole size={17} aria-hidden/>
      <input id={name} name={name} type={visible ? 'text' : 'password'} required
        autoComplete={signup ? 'new-password' : 'current-password'}
        placeholder={confirm ? 'Repeat your password' : signup ? 'At least 6 characters' : 'Enter your password'}/>
      <button type="button" onClick={() => setVisible(!visible)}
        aria-label={`${visible ? 'Hide' : 'Show'} ${confirm ? 'confirmed password' : 'password'}`}>
        {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
      </button>
    </div>
  </div>;
}

function AccountForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { login, signup, openAuthModal } = useAuthStore();
  const [error, setError] = useState('');
  const registering = mode === 'signup';

  function authenticate(username: string, password: string) {
    const result = (registering ? signup : login)(username.trim(), password);
    if (result.success) router.push('/projects');
    else setError(result.error || 'Please try again.');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password'));
    if (registering && password !== data.get('confirmation')) {
      setError('Passwords do not match.');
      return;
    }
    authenticate(String(data.get('username')), password);
  }

  return <div className="account-formPanel">
    <h2 className="account-title">{registering ? 'Create an account' : 'Welcome back'}</h2>
    <p className="account-sub">{registering
      ? 'Projects stay in this browser. Use a unique demo password.'
      : 'Sign in to pick up where you left off.'}</p>
    <form className="account-form" onSubmit={submit} onChange={() => setError('')}>
      <div>
        <label htmlFor="username">Username</label>
        <div className="account-field">
          <UserRound size={17} aria-hidden/>
          <input id="username" name="username" autoComplete="username" required
            placeholder={registering ? 'Choose a username' : 'Enter your username'}/>
        </div>
      </div>
      <PasswordField signup={registering}/>
      {registering && <PasswordField confirm signup/>}
      {error && <p role="alert" className="text-status-red-700 text-sm flex items-center gap-2"><AlertCircle size={16}/>{error}</p>}
      <button type="submit" className="account-primary">{registering ? 'Create Account' : 'Sign In'} <ArrowRight size={18}/></button>
    </form>
    {!registering && <button type="button" className="account-secondary" onClick={() => authenticate('test','test123')}>
      Try the demo
    </button>}
    <p className="account-switch">
      {registering ? 'Already have an account?' : 'New to RoomWise?'}{' '}
      <button onClick={() => openAuthModal(registering ? 'login' : 'signup')}>{registering ? 'Sign in' : 'Sign up'}</button>
    </p>
  </div>;
}

export default function AuthModal() {
  const { isAuthModalOpen, authModalMode, currentUser, initAuth, closeAuthModal } = useAuthStore();
  useEffect(() => { initAuth(); }, [initAuth]);
  useEffect(() => {
    if (isAuthModalOpen && currentUser) closeAuthModal();
  }, [isAuthModalOpen, currentUser, closeAuthModal]);

  if (!isAuthModalOpen || currentUser) return null;
  return <AccountDialog mode={authModalMode} onDismiss={closeAuthModal}>
    <AccountForm key={authModalMode} mode={authModalMode}/>
  </AccountDialog>;
}
