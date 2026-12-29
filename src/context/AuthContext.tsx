import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  SUPER_ADMIN_EMAIL,
} from '../lib/firebase';
import { clearPendingWebsiteDraft } from '../lib/draftStore';
import {
  DEFAULT_FEATURES,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
} from '../lib/defaultCatalog';
import {
  PlanLimits,
  PlatformSettings,
  SubscriptionFeature,
  SubscriptionPlan,
  SubscriptionRecord,
  UserProfile,
  Workspace,
} from '../types';

export interface UserContextResult {
  profile: UserProfile | null;
  workspace: Workspace | null;
  isSuperAdmin: boolean;
  suspended: boolean;
}

interface AuthContextValue {
  authReady: boolean;
  profileLoading: boolean;
  authError: string | null;
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  workspace: Workspace | null;
  activeSubscription: SubscriptionRecord | null;
  activePlan: SubscriptionPlan | null;
  plans: SubscriptionPlan[];
  features: SubscriptionFeature[];
  platformSettings: PlatformSettings;
  plansLoading: boolean;
  isSuperAdmin: boolean;
  hasFeature: (featureKey: string) => boolean;
  getLimits: () => PlanLimits;
  refreshPlans: () => Promise<void>;
  refreshPlatformSettings: () => Promise<void>;
  refreshUserData: () => Promise<UserContextResult>;
  ensureUserProfile: (user: FirebaseUser, preferredFullName?: string) => Promise<UserContextResult>;
  clearAuthError: () => void;
  bootstrapDefaultCatalog: () => Promise<void>;
  logout: () => Promise<void>;
}

const DEFAULT_LIMITS: PlanLimits = {
  maxStaff: 1,
  maxOutlets: 1,
  maxBranches: 1,
  maxWebsites: 1,
  productsUnlimited: true,
  categoriesUnlimited: true,
  variantsUnlimited: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [activeSubscription, setActiveSubscription] = useState<SubscriptionRecord | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [features, setFeatures] = useState<SubscriptionFeature[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [plansLoading, setPlansLoading] = useState(true);
  const [isSuperAdminDoc, setIsSuperAdminDoc] = useState(false);

  // Prevents stale async loads from overwriting newer auth state
  const loadSeqRef = useRef(0);

  const isSuperAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (isSuperAdminDoc) return true;
    return (
      (firebaseUser.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
    );
  }, [firebaseUser, isSuperAdminDoc]);

  const clearSessionState = useCallback(() => {
    setFirebaseUser(null);
    setProfile(null);
    setWorkspace(null);
    setActiveSubscription(null);
    setIsSuperAdminDoc(false);
    setAuthError(null);
    setProfileLoading(false);
  }, []);

  const refreshPlans = useCallback(async () => {
    setPlansLoading(true);
    try {
      const plansQuery = isSuperAdmin
        ? query(collection(db, 'subscription_plans'), limit(50))
        : query(collection(db, 'subscription_plans'), where('status', '==', 'active'), limit(50));
      const [planSnap, featSnap] = await Promise.all([
        getDocs(plansQuery),
        getDocs(query(collection(db, 'subscription_features'), limit(120))),
      ]);
      const loadedPlans = planSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlan, 'id'>) }))
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
      const loadedFeats = featSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionFeature, 'id'>) }))
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
      setPlans(loadedPlans);
      setFeatures(loadedFeats);
    } catch (err) {
      console.error('Failed loading plans:', err instanceof Error ? err.message : 'unknown');
    } finally {
      setPlansLoading(false);
    }
  }, [isSuperAdmin]);

  const refreshPlatformSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'platform_settings', 'landing'));
      if (snap.exists()) {
        setPlatformSettings({ ...DEFAULT_PLATFORM_SETTINGS, ...(snap.data() as Partial<PlatformSettings>) });
      }
    } catch {
      // Keep default landing content before admin initializes
    }
  }, []);

  const loadUserContext = useCallback(
    async (user: FirebaseUser | null, preferredFullName?: string): Promise<UserContextResult> => {
      const seq = ++loadSeqRef.current;

      if (!user) {
        clearSessionState();
        return { profile: null, workspace: null, isSuperAdmin: false, suspended: false };
      }

      setProfileLoading(true);
      setAuthError(null);

      try {
        // 1. Check super_admin registry or verified owner email
        let adminFlag =
          (user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
          user.emailVerified;
        try {
          const adminSnap = await getDoc(doc(db, 'super_admins', user.uid));
          if (adminSnap.exists()) adminFlag = true;
        } catch {
          // non-admin or doc absent
        }

        // 2. Load or idempotently initialize Firestore profile using UID as document ID
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        const fallbackName =
          preferredFullName?.trim() ||
          user.displayName?.trim() ||
          user.email?.split('@')[0] ||
          'Pengguna';

        let loadedProfile: UserProfile;

        if (userSnap.exists()) {
          const existingData = userSnap.data() as UserProfile;
          const currentStatus = existingData.accountStatus || existingData.status || 'active';

          // Block suspended accounts from accessing dashboards
          if (existingData.status === 'suspended' || existingData.accountStatus === 'suspended') {
            await firebaseSignOut(auth);
            if (seq === loadSeqRef.current) {
              clearSessionState();
              setAuthError('Akun Anda sedang dinonaktifkan (suspended). Silakan hubungi admin SOULERA.');
            }
            return { profile: null, workspace: null, isSuperAdmin: false, suspended: true };
          }

          loadedProfile = { ...existingData };

          // Only backfill genuinely missing fields (or email-prefix fallback right after registration) without overwriting existing records
          const emailPrefix = (existingData.email || user.email || '').split('@')[0];
          const patch: Record<string, unknown> = {};
          if (
            preferredFullName?.trim() &&
            (!existingData.fullName || existingData.fullName === emailPrefix)
          ) {
            patch.fullName = preferredFullName.trim();
            if (!existingData.displayName || existingData.displayName === emailPrefix) {
              patch.displayName = preferredFullName.trim();
            }
          } else if (!existingData.fullName && existingData.displayName) {
            patch.fullName = existingData.displayName;
          }
          if (!existingData.accountStatus) {
            patch.accountStatus = currentStatus;
          }
          if (typeof existingData.onboardingCompleted !== 'boolean') {
            patch.onboardingCompleted = Boolean(existingData.activeWorkspaceId);
          }
          if (adminFlag && existingData.role !== 'super_admin') {
            patch.role = 'super_admin';
            patch.status = 'active';
            patch.accountStatus = 'active';
          }

          if (Object.keys(patch).length > 0) {
            patch.updatedAt = serverTimestamp();
            await setDoc(userRef, patch, { merge: true });
            loadedProfile = { ...loadedProfile, ...(patch as Partial<UserProfile>) };
          }
        } else {
          // Safe creation of new user profile — regular users can never assign admin role
          const newProfileData: UserProfile = {
            uid: user.uid,
            email: user.email || '',
            displayName: fallbackName,
            fullName: fallbackName,
            photoURL: user.photoURL || '',
            role: adminFlag ? 'super_admin' : 'user',
            status: 'active',
            accountStatus: 'active',
            onboardingCompleted: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfileData);
          loadedProfile = newProfileData;
        }

        // 3. Load active workspace without duplicating records
        let ws: Workspace | null = null;
        if (loadedProfile.activeWorkspaceId) {
          try {
            const wsSnap = await getDoc(doc(db, 'workspaces', loadedProfile.activeWorkspaceId));
            if (wsSnap.exists()) {
              ws = { id: wsSnap.id, ...(wsSnap.data() as Omit<Workspace, 'id'>) };
            }
          } catch {
            // fallback to query below
          }
        }
        if (!ws) {
          try {
            const wsList = await getDocs(
              query(collection(db, 'workspaces'), where('ownerId', '==', user.uid), limit(5))
            );
            if (!wsList.empty) {
              const first = wsList.docs[0];
              ws = { id: first.id, ...(first.data() as Omit<Workspace, 'id'>) };
              // Sync missing activeWorkspaceId / onboardingCompleted once
              if (!loadedProfile.activeWorkspaceId || !loadedProfile.onboardingCompleted) {
                try {
                  await setDoc(
                    userRef,
                    { activeWorkspaceId: ws.id, onboardingCompleted: true, updatedAt: serverTimestamp() },
                    { merge: true }
                  );
                  loadedProfile = { ...loadedProfile, activeWorkspaceId: ws.id, onboardingCompleted: true };
                } catch {
                  // non-blocking
                }
              }
            }
          } catch {
            // ignore workspace lookup error if user has none yet
          }
        }

        // 4. Load active subscription for workspace
        let activeSub: SubscriptionRecord | null = null;
        if (ws) {
          try {
            const subSnap = await getDocs(
              query(collection(db, 'subscriptions'), where('userId', '==', user.uid), limit(10))
            );
            const wsSubs = subSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionRecord, 'id'>) }))
              .filter((s) => s.workspaceId === ws!.id);
            activeSub =
              wsSubs.find((s) => s.subscriptionStatus === 'active') ||
              wsSubs.find((s) => s.subscriptionStatus === 'free') ||
              wsSubs[0] ||
              null;
          } catch {
            // non-blocking
          }
        }

        if (seq === loadSeqRef.current) {
          setIsSuperAdminDoc(adminFlag);
          setFirebaseUser(user);
          setProfile(loadedProfile);
          setWorkspace(ws);
          setActiveSubscription(activeSub);
          setAuthError(null);
        }

        return { profile: loadedProfile, workspace: ws, isSuperAdmin: adminFlag, suspended: false };
      } catch (err) {
        const message =
          err instanceof Error && err.message.includes('permission')
            ? 'Gagal memuat profil karena izin akses database ditolak. Silakan coba muat ulang atau login kembali.'
            : 'Gagal memuat data akun dari server. Periksa koneksi internet Anda lalu coba lagi.';
        console.error('Auth context load error:', err instanceof Error ? err.message : 'unknown');
        if (seq === loadSeqRef.current) {
          setAuthError(message);
        }
        throw new Error(message);
      } finally {
        if (seq === loadSeqRef.current) {
          setProfileLoading(false);
        }
      }
    },
    [clearSessionState]
  );

  useEffect(() => {
    refreshPlatformSettings();
    let mounted = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      setFirebaseUser(user);
      try {
        await loadUserContext(user);
      } catch {
        // Error captured in authError state so UI can show retry instead of hanging
      } finally {
        if (mounted) setAuthReady(true);
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [loadUserContext, refreshPlatformSettings]);

  useEffect(() => {
    if (!authReady) return;
    refreshPlans();
  }, [authReady, isSuperAdmin, refreshPlans]);

  const activePlan = useMemo(() => {
    if (!workspace) return null;
    const byId = plans.find((p) => p.id === workspace.currentPlanId);
    if (byId) return byId;
    const bySlug = plans.find((p) => p.slug === (workspace.currentPlanSlug || 'free'));
    return bySlug || null;
  }, [plans, workspace]);

  const hasFeature = useCallback(
    (featureKey: string): boolean => {
      if (isSuperAdmin) return true;
      if (
        featureKey === 'pos_basic' ||
        featureKey === 'website_builder' ||
        featureKey === 'unlimited_products' ||
        featureKey === 'basic_stock' ||
        featureKey === 'basic_reports'
      ) {
        return true;
      }
      if (activeSubscription && activeSubscription.subscriptionStatus === 'active' && activeSubscription.packageSnapshot) {
        if (activeSubscription.packageSnapshot.featureKeys.includes(featureKey)) return true;
      }
      if (activePlan && activePlan.featureIds && activePlan.featureIds.length > 0) {
        const feat = features.find((f) => f.key === featureKey);
        if (feat && activePlan.featureIds.includes(feat.id)) return true;
      }
      return false;
    },
    [isSuperAdmin, activeSubscription, activePlan, features]
  );

  const getLimits = useCallback((): PlanLimits => {
    if (activeSubscription?.subscriptionStatus === 'active' && activeSubscription.packageSnapshot?.limits) {
      return activeSubscription.packageSnapshot.limits;
    }
    if (activePlan?.limits) return activePlan.limits;
    return DEFAULT_LIMITS;
  }, [activeSubscription, activePlan]);

  const bootstrapDefaultCatalog = useCallback(async () => {
    if (!isSuperAdmin) throw new Error('Hanya Super Admin yang dapat menginisialisasi paket bawaan.');
    const batch = writeBatch(db);
    for (const feat of DEFAULT_FEATURES) {
      batch.set(
        doc(db, 'subscription_features', feat.id),
        { ...feat, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
    for (const plan of DEFAULT_PLANS) {
      batch.set(
        doc(db, 'subscription_plans', plan.id),
        { ...plan, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
    batch.set(
      doc(db, 'payment_settings', 'default'),
      { ...DEFAULT_PAYMENT_SETTINGS, updatedAt: serverTimestamp() },
      { merge: true }
    );
    batch.set(
      doc(db, 'platform_settings', 'landing'),
      { ...DEFAULT_PLATFORM_SETTINGS, updatedAt: serverTimestamp() },
      { merge: true }
    );
    await batch.commit();
    await refreshPlans();
    await refreshPlatformSettings();
  }, [isSuperAdmin, refreshPlans, refreshPlatformSettings]);

  const ensureUserProfile = useCallback(
    async (user: FirebaseUser, preferredFullName?: string) => {
      return await loadUserContext(user, preferredFullName);
    },
    [loadUserContext]
  );

  const refreshUserData = useCallback(async () => {
    return await loadUserContext(auth.currentUser);
  }, [loadUserContext]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const logout = useCallback(async () => {
    // Advance load sequence so any in-flight context load cannot restore state after signOut
    loadSeqRef.current += 1;
    await firebaseSignOut(auth);
    clearPendingWebsiteDraft();
    clearSessionState();
    // Replace current history entry so browser back button doesn't revisit protected route URL
    if (window.location.pathname !== '/' && window.location.pathname !== '/login') {
      window.history.replaceState({ loggedOut: true }, '', '/');
    }
  }, [clearSessionState]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        profileLoading,
        authError,
        firebaseUser,
        profile,
        workspace,
        activeSubscription,
        activePlan,
        plans,
        features,
        platformSettings,
        plansLoading,
        isSuperAdmin,
        hasFeature,
        getLimits,
        refreshPlans,
        refreshPlatformSettings,
        refreshUserData,
        ensureUserProfile,
        clearAuthError,
        bootstrapDefaultCatalog,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
