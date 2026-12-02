import { FormEvent, useEffect, useState } from 'react';
import api from '@/utils/api';
import { getSupabaseClient } from '@/auth/supabase';
import {
    clearAuthSession,
    getAuthSession,
    installAuthSession,
    restoreAuthSession,
    revokeRefreshSession,
    subscribeAuthSession,
    type AuthSession,
} from '@/auth/session';

export type AuthMode = 'login' | 'register';

export function useAuth() {
    const [session, setSession] = useState<AuthSession | null>(getAuthSession());
    const [authResolved, setAuthResolved] = useState(false);
    const [authMode, setAuthMode] = useState<AuthMode>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [authLoading , setAuthLoading ] = useState(false);
    const [authNotice, setAuthNotice] = useState('');

    // Strip OAuth tokens that Supabase may leave in the URL fragment.
    useEffect(() => {
        if (window.location.hash.includes('access_token=')) {
            window.history.replaceState(
                window.history.state,
                '',
                `${window.location.pathname}${window.location.search}`
            );
        }
    }, []);

    useEffect(() => {
        const unsubscribe = subscribeAuthSession(setSession);
        void restoreAuthSession()
            .catch(() => clearAuthSession())
            .finally(() => setAuthResolved(true));
        return unsubscribe;
    }, []);

    useEffect(() => {
        const handleUnauthorized = () => clearAuthSession();
        window.addEventListener('unauthorized', handleUnauthorized);
        return () => window.removeEventListener('unauthorized', handleUnauthorized);
    }, []);

    const handleAuth = async (event: FormEvent) => {
        event.preventDefault();
        if (!email.trim() || !password) return;
        setAuthLoading (true);
        setAuthNotice('');
        try {
            const supabase = getSupabaseClient();
            const result =
                authMode === 'login'
                    ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
                    : await supabase.auth.signUp({
                          email: email.trim(),
                          password,
                          options: { emailRedirectTo: window.location.origin },
                      });
            if (result.error) throw result.error;
            if (!result.data.session) {
                setPassword('');
                setAuthNotice('RegistrationSuccess，Check it out.Email. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .。');
                return;
            }
            const response = await api.post<AuthSession>('/auth/supabase/exchange', {
                access_token: result.data.session.access_token,
            });
            const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
            if (signOutError) throw signOutError;
            installAuthSession(response.data);
            setPassword('');
        } catch (error: unknown) {
            setAuthNotice(error instanceof Error ? error.message : 'AuthenticationFailed，Check it out.EmailandPassword');
        } finally {
            setAuthLoading (false);
        }
    };

    /** Revokes the refresh token and clears the session. Chat state is reset by the caller. */
    const signOut = async () => {
        setAuthLoading (true);
        await revokeRefreshSession().catch(() => undefined);
        clearAuthSession();
        setAuthLoading (false);
    };

    return {
        session,
        authResolved,
        authMode,
        setAuthMode,
        email,
        setEmail,
        password,
        setPassword,
        authLoading ,
        authNotice,
        handleAuth,
        signOut,
    };
}
