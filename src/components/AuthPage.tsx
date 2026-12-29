import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Loader2, Lock, Mail, User } from 'lucide-react';
import { useAuth, UserContextResult } from '../context/AuthContext';
import { auth, googleProvider, SOULERA_LOGO_URL } from '../lib/firebase';
import { getFirebaseFriendlyError } from '../lib/utils';
import { useToast } from './Toast';

interface AuthPageProps {
  initialMode: 'login' | 'register';
  onBack: () => void;
  onSuccess: (result: UserContextResult) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode, onBack, onSuccess }) => {
  const { ensureUserProfile, authError, clearAuthError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const { showToast } = useToast();

  const displayedError = errorMsg || authError || '';

  const resetErrors = () => {
    setErrorMsg('');
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    resetErrors();
    setLoading(true);
    try {
      if (mode === 'forgot') {
        setLoadingStep('Mengirim email reset...');
        await sendPasswordResetEmail(auth, email.trim());
        setResetSent(true);
        showToast('Tautan reset password telah dikirim ke email Anda.');
      } else if (mode === 'register') {
        const cleanName = displayName.trim();
        const cleanEmail = email.trim();
        if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
        if (password.length < 6) throw new Error('Password minimal 6 karakter.');

        setLoadingStep('Membuat akun...');
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);

        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // non-blocking, fullName still saved directly to Firestore below
        }

        // Send verification email without blocking account initialization
        sendEmailVerification(cred.user).catch(() => {});

        setLoadingStep('Menyiapkan profil akun...');
        const result = await ensureUserProfile(cred.user, cleanName);
        if (result.suspended) {
          setErrorMsg('Akun Anda sedang dinonaktifkan (suspended). Silakan hubungi admin SOULERA.');
          return;
        }
        showToast('Akun berhasil dibuat! Lanjutkan ke pengaturan bisnis Anda.');
        onSuccess(result);
      } else {
        setLoadingStep('Memverifikasi login...');
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        setLoadingStep('Memuat profil & workspace...');
        const result = await ensureUserProfile(cred.user);
        if (result.suspended) {
          setErrorMsg('Akun Anda sedang dinonaktifkan (suspended). Silakan hubungi admin SOULERA.');
          return;
        }
        showToast('Berhasil masuk ke SOULERA.');
        onSuccess(result);
      }
    } catch (err) {
      setErrorMsg(getFirebaseFriendlyError(err));
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  const handleGoogle = async () => {
    if (loading) return;
    resetErrors();
    setLoading(true);
    try {
      setLoadingStep('Menghubungkan akun Google...');
      const cred = await signInWithPopup(auth, googleProvider);
      setLoadingStep('Memuat profil & workspace...');
      const result = await ensureUserProfile(cred.user);
      if (result.suspended) {
        setErrorMsg('Akun Anda sedang dinonaktifkan (suspended). Silakan hubungi admin SOULERA.');
        return;
      }
      showToast('Berhasil masuk dengan Google.');
      onSuccess(result);
    } catch (err) {
      setErrorMsg(getFirebaseFriendlyError(err));
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] grid lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#0B2B20] text-white relative overflow-hidden">
        <div className="inline-flex bg-white px-4 py-2 rounded-xl self-start">
          <img
            src={SOULERA_LOGO_URL}
            alt="SOULERA"
            className="h-9 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="max-w-md space-y-4">
          <h1 className="text-4xl font-extrabold leading-tight">
            Kelola Bisnis dan Bangun Website dalam Satu Platform.
          </h1>
          <p className="text-white/80 leading-relaxed">
            Bisnis lebih mudah, berkembang lebih cepat. Satu akun untuk kasir POS, stok, katalog produk tanpa batas, laporan, dan toko online.
          </p>
        </div>
        <p className="text-xs text-white/55">Keamanan akun & workspace terisolasi penuh dengan Firebase Authentication dan Firestore Security Rules.</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center p-6 sm:p-10">
        <div className="w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D54] hover:text-[#0F1F18] mb-8 disabled:opacity-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </button>

          <div className="lg:hidden mb-6">
            <img
              src={SOULERA_LOGO_URL}
              alt="SOULERA"
              className="h-10 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-2xl p-7">
            <h2 className="text-2xl font-bold text-[#0B2B20]">
              {mode === 'login' ? 'Masuk ke Akun' : mode === 'register' ? 'Daftar Akun Gratis' : 'Reset Password'}
            </h2>
            <p className="mt-1 text-sm text-[#4A5D54]">
              {mode === 'login'
                ? 'Lanjutkan pengelolaan bisnis Anda bersama SOULERA.'
                : mode === 'register'
                ? 'Mulai dengan paket Free — POS dan Website Builder langsung aktif.'
                : 'Masukkan email terdaftar untuk menerima tautan reset.'}
            </p>

            {displayedError && (
              <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                {displayedError}
              </div>
            )}

            {resetSent && mode === 'forgot' && (
              <div className="mt-4 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]">
                Email reset password telah dikirim. Periksa kotak masuk atau folder spam Anda.
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Nama Lengkap</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#7B8E85] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      className="w-full rounded-xl border border-[#DCE3DF] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Alamat Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7B8E85] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@bisnisanda.com"
                    className="w-full rounded-xl border border-[#DCE3DF] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#0F1F18]">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg('');
                        }}
                        className="text-xs font-medium text-[#0D4A35] hover:underline cursor-pointer"
                      >
                        Lupa password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#7B8E85] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full rounded-xl border border-[#DCE3DF] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading
                  ? loadingStep || 'Memproses...'
                  : mode === 'login'
                  ? 'Masuk'
                  : mode === 'register'
                  ? 'Buat Akun Sekarang'
                  : 'Kirim Tautan Reset'}
              </button>
            </form>

            {mode !== 'forgot' && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-[#7B8E85]">
                  <span className="h-px bg-[#EEF2F0] flex-1" />
                  <span>atau</span>
                  <span className="h-px bg-[#EEF2F0] flex-1" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogle}
                  className="w-full py-2.5 rounded-xl border border-[#DCE3DF] bg-white text-sm font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  Lanjutkan dengan Google
                </button>
              </>
            )}

            <div className="mt-6 text-center text-xs text-[#4A5D54]">
              {mode === 'login' ? (
                <>
                  Belum punya akun?{' '}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setMode('register');
                      resetErrors();
                    }}
                    className="font-semibold text-[#0D4A35] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Daftar Gratis
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?{' '}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setMode('login');
                      resetErrors();
                      setResetSent(false);
                    }}
                    className="font-semibold text-[#0D4A35] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Masuk di sini
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
