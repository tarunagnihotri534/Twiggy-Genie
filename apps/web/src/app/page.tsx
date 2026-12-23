'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AppBootSkeleton } from '@/components/ui/Skeletons';
import { LandingScreen } from '@/components/landing/LandingScreen';
import { UserProfile } from '@/components/auth/AuthPanel';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiUrl } from '@/lib/api';

const ChatWorkspace = dynamic(
  () => import('@/components/workspace/ChatWorkspace').then((m) => m.ChatWorkspace),
  { loading: () => <AppBootSkeleton />, ssr: false },
);

const API_URL = getApiUrl();

export default function HomePage() {
  const { showToast } = useToast();
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      const savedToken = localStorage.getItem('twiggy_token');
      const savedProfileRaw = localStorage.getItem('twiggy_profile');
      if (!savedToken) {
        if (active) setBooting(false);
        return;
      }

      try {
        const res = await fetch(`${API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (!res.ok) {
          localStorage.removeItem('twiggy_token');
          localStorage.removeItem('twiggy_profile');
          if (active) setBooting(false);
          return;
        }
        const data = await res.json();
        let savedName: string | undefined;
        if (savedProfileRaw) {
          try {
            savedName = JSON.parse(savedProfileRaw)?.name;
          } catch {
            // ignore
          }
        }
        if (active) {
          const restored: UserProfile = {
            ...data.user,
            name:
              savedName ||
              (data.user?.email ? data.user.email.split('@')[0] : 'Guest'),
          };
          setToken(savedToken);
          setProfile(restored);
          localStorage.setItem('twiggy_profile', JSON.stringify(restored));
          setBooting(false);
        }
      } catch {
        // If backend is waking up (Render cold start), fall back to cached profile if available
        if (active && savedProfileRaw) {
          try {
            setToken(savedToken);
            setProfile(JSON.parse(savedProfileRaw));
          } catch {
            localStorage.removeItem('twiggy_token');
            localStorage.removeItem('twiggy_profile');
          }
        }
        if (active) setBooting(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (newToken: string, newProfile: UserProfile) => {
    setToken(newToken);
    setProfile(newProfile);
    localStorage.setItem('twiggy_token', newToken);
    localStorage.setItem('twiggy_profile', JSON.stringify(newProfile));
    showToast(`Welcome, ${newProfile.name ?? 'Guest'}!`, 'success');
  };

  const handleProfileUpdated = (updated: UserProfile) => {
    setProfile(updated);
    localStorage.setItem('twiggy_profile', JSON.stringify(updated));
  };

  const handleLogout = () => {
    localStorage.removeItem('twiggy_token');
    localStorage.removeItem('twiggy_profile');
    setToken(null);
    setProfile(null);
    showToast('Logged out', 'info');
  };

  if (booting) {
    return <AppBootSkeleton />;
  }

  if (!token || !profile) {
    return (
      <LandingScreen
        apiUrl={API_URL}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <ChatWorkspace
      apiUrl={API_URL}
      token={token}
      profile={profile}
      onProfileUpdated={handleProfileUpdated}
      onLogout={handleLogout}
    />
  );
}
