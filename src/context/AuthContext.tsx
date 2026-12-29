import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  handleFirestoreError,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from '../lib/firebase';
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

interface AuthContextValue {
  authReady: boolean;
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
  refreshUserData: () => Promise<void>;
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
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [activeSubscription, setActiveSubscription] = useState<SubscriptionRecord | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [features, setFeatures] = useState<SubscriptionFeature[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [plansLoading, setPlansLoading] = useState(true);
  const [isSuperAdminDoc, setIsSuperAdminDoc] = useState(false);

  const isSuperAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (isSuperAdminDoc) return true;
    return (
      (firebaseUser.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
    );
  }, [firebaseUser, isSuperAdminDoc]);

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
      console.error('Failed loading plans:', err);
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
      // keep defaults silently on public view before admin initializes
    }
  }, []);

  const loadUserContext = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      setProfile(null);
      setWorkspace(null);
      setActiveSubscription(null);
      setIsSuperAdminDoc(false);
      return;
    }

    // Check super_admins doc or verified admin owner email
    let adminFlag =
      (user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified;
    try {
      const adminSnap = await getDoc(doc(db, 'super_admins', user.uid));
      if (adminSnap.exists()) adminFlag = true;
    } catch {
      // ignore if doc doesn't exist
    }
    setIsSuperAdminDoc(adminFlag);

    // Load or create user profile
    const userRef = doc(db, 'users', user.uid);
    let loadedProfile: UserProfile | null = null;
    try {
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        loadedProfile = userSnap.data() as UserProfile;
        if (adminFlag && loadedProfile.role !== 'super_admin') {
          await setDoc(
            userRef,
            { role: 'super_admin', status: 'active', updatedAt: serverTimestamp() },
            { merge: true }
          );
          loadedProfile = { ...loadedProfile, role: 'super_admin', status: 'active' };
        }
      } else {
        const newProfile: UserProfile = {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna',
          photoURL: user.photoURL || '',
          role: adminFlag ? 'super_admin' : 'business_owner',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        loadedProfile = newProfile;
      }
      setProfile(loadedProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }

    // Load active workspace
    try {
      let ws: Workspace | null = null;
      if (loadedProfile?.activeWorkspaceId) {
        const wsSnap = await getDoc(doc(db, 'workspaces', loadedProfile.activeWorkspaceId));
        if (wsSnap.exists()) {
          ws = { id: wsSnap.id, ...(wsSnap.data() as Omit<Workspace, 'id'>) };
        }
      }
      if (!ws) {
        const wsList = await getDocs(
          query(collection(db, 'workspaces'), where('ownerId', '==', user.uid), limit(5))
        );
        if (!wsList.empty) {
          const first = wsList.docs[0];
          ws = { id: first.id, ...(first.data() as Omit<Workspace, 'id'>) };
        }
      }
      setWorkspace(ws);

      if (ws) {
        const subSnap = await getDocs(
          query(collection(db, 'subscriptions'), where('userId', '==', user.uid), limit(10))
        );
        const wsSubs = subSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionRecord, 'id'>) }))
          .filter((s) => s.workspaceId === ws!.id);
        const active =
          wsSubs.find((s) => s.subscriptionStatus === 'active') ||
          wsSubs.find((s) => s.subscriptionStatus === 'free') ||
          wsSubs[0] ||
          null;
        setActiveSubscription(active);
      } else {
        setActiveSubscription(null);
      }
    } catch (err) {
      console.error('Failed loading workspace context:', err);
    }
  }, []);

  useEffect(() => {
    refreshPlatformSettings();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        await loadUserContext(user);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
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
      // Free core guarantees
      if (
        featureKey === 'pos_basic' ||
        featureKey === 'website_builder' ||
        featureKey === 'unlimited_products' ||
        featureKey === 'basic_stock' ||
        featureKey === 'basic_reports'
      ) {
        return true;
      }
      // Check immutable snapshot first if paid subscription is active
      if (activeSubscription && activeSubscription.subscriptionStatus === 'active' && activeSubscription.packageSnapshot) {
        if (activeSubscription.packageSnapshot.featureKeys.includes(featureKey)) return true;
      }
      // Check live plan mapping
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

  const refreshUserData = useCallback(async () => {
    await loadUserContext(auth.currentUser);
  }, [loadUserContext]);

  const logout = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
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
