import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../services/supabaseClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    // Fetch full profile including custom RBAC role
    const fetchProfile = async (userId) => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .single();

            if (error) throw error;
            setProfile(data);
        } catch (err) {
            console.error('[AuthContext] Error fetching profile:', err.message);
            setProfile(null);
        }
    };

    useEffect(() => {
        // This part Check initial auth session
        const getInitialSession = async () => {
            try {
                const { data, error } = await supabase.auth.getSession();
                if (error) throw error;

                if (data?.session?.user) {
                    setUser(data.session.user);
                    await fetchProfile(data.session.user.id);
                }
            } catch (err) {
                console.error('[AuthContext] Error getting initial session:', err.message);
            } finally {
                setLoading(false);
            }
        };

        getInitialSession();

        // This is a Safe real-time auth listener setup
        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (session?.user) {
                setUser(session.user);
                await fetchProfile(session.user.id);
            } else {
                setUser(null);
                setProfile(null);
            }
            setLoading(false);
        });

        // This is a Safe cleanup preventing undefined subscription crashes
        return () => {
            if (authListener?.subscription) {
                authListener.subscription.unsubscribe();
            }
        };
    }, []);

    /*
      Standard Email/Password SignUp.
      The name is sent as three parts. The database builds full_name from them.
      privacyVersion is the version of the Privacy Policy that the person
      accepted (the sign up page only calls this after the box is ticked).
    */
    const signUp = async (email, password, firstName, middleName, lastName, contactNumber, privacyVersion) => {
        let fullName = firstName + ' ' + lastName;

        if (middleName !== '') {
            fullName = firstName + ' ' + middleName + ' ' + lastName;
        }

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName,
                    first_name: firstName,
                    middle_name: middleName,
                    last_name: lastName,
                    contact_number: contactNumber,
                    privacy_accepted: 'true',
                    privacy_version: privacyVersion,
                },
            },
        });

        if (error) throw error;
        return data;
    };

    /*
      Email/Password Login.
      The password is checked by OUR server (Express /auth/login), not by
      the browser, so the server can count wrong passwords and lock the
      account after 5 tries (UC-1.1).

      Steps:
        1. Send the email and password to the server.
        2. If the server says no, show its message (wrong password, locked...).
        3. If the server says yes, it gives us a session. We give that
           session to Supabase, so the website is logged in as before.

      If the server cannot be reached, the login FAILS. We do not go around
      the server on purpose, because that would skip the lockout.
    */
    const signIn = async (email, password) => {
        let response = null;

        /* Step 1: send the email and password to our server */
        try {
            response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email, password: password }),
            });
        } catch (networkError) {
            throw new Error('Cannot reach the server. Please check your connection and try again.');
        }

        /* Step 2: read the answer of the server */
        let body = null;

        try {
            body = await response.json();
        } catch (parseError) {
            body = null;
        }

        /* Step 3: if the server said no, show its message */
        let loginWorked = false;

        if (response.ok && body && body.session) {
            loginWorked = true;
        }

        if (loginWorked === false) {
            let message = 'Could not sign in right now. Please try again.';

            if (body && body.error) {
                message = body.error;
            }

            const loginError = new Error(message);
            loginError.status = response.status;

            if (body) {
                loginError.code = body.code;
            }

            throw loginError;
        }

        /* Step 4: give the session to Supabase, so the website is logged in */
        const result = await supabase.auth.setSession({
            access_token: body.session.access_token,
            refresh_token: body.session.refresh_token,
        });

        if (result.error) {
            throw result.error;
        }

        return result.data;
    };

    // This is the par where Google OAuth Login
    const signInWithGoogle = async () => {
        const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin,
            },
        });

        if (error) throw error;
        return data;
    };

    // Read the profile again (used after the person accepts the Privacy Policy)
    const refreshProfile = async () => {
        if (user) {
            await fetchProfile(user.id);
        }
    };

    // User SignOut
    const signOut = async () => {
        const { error } = await supabase.auth.signOut();
        if (error) console.error('[AuthContext] Error during signout:', error.message);
        setUser(null);
        setProfile(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                profile,
                loading,
                signUp,
                signIn,
                signInWithGoogle,
                refreshProfile,
                signOut,
            }}
        >
            {!loading && children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);