'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Image from 'next/image';
import { LogOut, X } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useRoomStore } from '@/store/roomStore';
import './account-dialog.css';

type Mode = 'login' | 'signup' | 'logout';

export function AccountDialog({ mode, onDismiss, children }: {
  mode: Mode;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduce = useRoomStore(s => s.settings.reducedMotion);
  const leaving = mode === 'logout';

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <dialog ref={ref} data-mode={mode} data-reduce={reduce}
      className="account-dialog"
      aria-label={leaving ? 'Sign out of RoomWise' : mode === 'login' ? 'Sign in to RoomWise' : 'Create a RoomWise account'}
      onCancel={onDismiss}
      onClick={e => { if (e.target === e.currentTarget) onDismiss(); }}>
      <div className="account-frame">
        <div className="account-photo" aria-hidden="true">
          <Image src={mode === 'login' ? '/story/suite.jpg' : '/story/bedroom.jpg'}
            alt="" fill unoptimized loading="eager" className="object-cover" />
          <div className="account-brand">RoomWise<span>.</span></div>
          {!leaving && <div className="account-caption">
            <div className="account-palette">
              {(mode === 'login' ? ['#eee2ca','#bba288','#806751','#474633'] : ['#ddd5c9','#aa9080','#696b70','#443329'])
                .map(color => <span key={color} style={{background:color}}/>)}
            </div>
            {mode === 'login' ? 'Warm minimalism' : 'Soft contemporary'}
          </div>}
        </div>
        <div className="account-content">{children}</div>
        <button className="account-close" aria-label="Close" onClick={onDismiss}><X size={18}/></button>
      </div>
    </dialog>
  );
}

export function SignOutDialog({ onDismiss, onConfirm }: { onDismiss: () => void; onConfirm: () => void }) {
  const name = useAuthStore(s => s.currentUser?.username);
  return <AccountDialog mode="logout" onDismiss={onDismiss}>
    <h2 className="account-title">Sign out?</h2>
    <p className="account-sub">Your saved projects stay in this browser. Sign back in
      {name && <> as <strong className="break-all">{name}</strong></>} to open them again.</p>
    <div className="flex gap-3 mt-7">
      <button className="account-secondary" onClick={onDismiss}>Cancel</button>
      <button className="account-primary" onClick={onConfirm}>Sign out <LogOut size={16}/></button>
    </div>
  </AccountDialog>;
}
