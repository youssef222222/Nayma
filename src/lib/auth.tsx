import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  isSuspended: boolean;
  suspensionChecked: boolean;
  needsProfileCompletion: boolean;
  themePreference: 'dark' | 'light' | 'system' | null;
  signUp: (email: string, password: string, profile?: { displayName: string; phone?: string; userType: string }) => Promise<{ error: string | null }>; 
  createProfile: (userType: string, displayName?: string, phone?: string) => Promise<{ error: string | null }>;
  setPassword: (password: string) => Promise<{ error: string | null }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  verifyOtp: (email: string, token: string) => Promise<{ error: string | null }>;
  resendOtp: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSuspended, setIsSuspended] = useState(false);
  const [suspensionChecked, setSuspensionChecked] = useState(false);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);
  const [themePreference, setThemePreference] = useState<'dark' | 'light' | 'system' | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('type=recovery')) {
      setIsPasswordRecovery(true);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (!newSession && event !== 'PASSWORD_RECOVERY') {
        setIsSuspended(false);
        setSuspensionChecked(false);
        setNeedsProfileCompletion(false);
        setThemePreference(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setIsSuspended(false);
      setSuspensionChecked(false);
      setNeedsProfileCompletion(false);
      return;
    }

    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('is_suspended, user_type, display_name, phone, theme_preference')
        .eq('id', session.user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        setSuspensionChecked(true);
        return;
      }

      if (!data) {
        const metadata = session.user.user_metadata ?? {};
        const onboardingDisplayName = typeof metadata.onboarding_display_name === 'string' ? metadata.onboarding_display_name : '';
        const onboardingPhone = typeof metadata.onboarding_phone === 'string' ? metadata.onboarding_phone : undefined;
        const onboardingUserType = typeof metadata.onboarding_user_type === 'string' ? metadata.onboarding_user_type : '';
        const isGoogleUser = session.user.identities?.some((identity) => identity.provider === 'google') ?? false;

        if (onboardingDisplayName && onboardingUserType) {
          const { error: profileError } = await supabase.rpc('create_my_profile', {
            p_user_type: onboardingUserType,
            p_display_name: onboardingDisplayName,
            p_phone: onboardingPhone || null,
          });
          if (!cancelled && !profileError) {
            setNeedsProfileCompletion(false);
            setSuspensionChecked(true);
            return;
          }
        }

        setNeedsProfileCompletion(isGoogleUser || Boolean(onboardingDisplayName && onboardingUserType));
        setSuspensionChecked(true);
        return;
      }

      const isGoogleUser = session.user.identities?.some((identity) => identity.provider === 'google') ?? false;
      const profileIsIncomplete = isGoogleUser && (!data.display_name?.trim() || !data.phone?.trim());
      setNeedsProfileCompletion(profileIsIncomplete);

      if (data?.is_suspended) {
        await supabase.auth.signOut();
        setIsSuspended(true);
      } else {
        setIsSuspended(false);
      }
      if (data?.theme_preference) {
        setThemePreference(data.theme_preference as 'dark' | 'light' | 'system');
      }
      setSuspensionChecked(true);
    })();
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user || isSuspended) return;

    supabase.rpc('admin_update_last_seen').then(() => {});
    const interval = setInterval(() => {
      supabase.rpc('admin_update_last_seen').then(() => {});
    }, 60000);

    return () => clearInterval(interval);
  }, [session?.user?.id, isSuspended]);

  const signUp: AuthContextValue['signUp'] = async (email, password, profile) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: profile ? {
        data: {
          onboarding_display_name: profile.displayName,
          onboarding_phone: profile.phone ?? null,
          onboarding_user_type: profile.userType,
        },
      } : undefined,
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const createProfile: AuthContextValue['createProfile'] = async (userType, displayName, phone) => {
    const { error } = await supabase.rpc('create_my_profile', {
      p_user_type: userType,
      p_display_name: displayName || null,
      p_phone: phone || null,
    });
    if (error) return { error: 'Unable to create your profile. Please try again.' };
    setNeedsProfileCompletion(false);
    return { error: null };
  };

  const setPassword: AuthContextValue['setPassword'] = async (password) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signIn: AuthContextValue['signIn'] = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const signInWithGoogle: AuthContextValue['signInWithGoogle'] = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const verifyOtp: AuthContextValue['verifyOtp'] = async (email, token) => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'signup',
    });
    if (error) return { error: error.message };
    await supabase.auth.refreshSession();
    return { error: null };
  };

  const resendOtp: AuthContextValue['resendOtp'] = async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const resetPassword: AuthContextValue['resetPassword'] = async (email) => {
    const { data: exists, error: rpcError } = await supabase.rpc('check_email_exists', { p_email: email });
    if (rpcError) return { error: rpcError.message };
    if (!exists) return { error: 'EMAIL_NOT_FOUND' };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/#type=recovery`,
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const updatePassword: AuthContextValue['updatePassword'] = async (password) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, loading, isSuspended, suspensionChecked, needsProfileCompletion, themePreference, isPasswordRecovery, clearPasswordRecovery, signUp, createProfile, setPassword, signIn, signInWithGoogle, verifyOtp, resendOtp, resetPassword, updatePassword, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
