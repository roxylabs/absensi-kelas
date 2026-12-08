import { signInWithGoogle } from "./actions";
import { ShieldCheck, GraduationCap } from "lucide-react";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="login-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <section className="login-card glass">
        <div className="brand-mark"><GraduationCap size={28} /></div>
        <p className="eyebrow">SMKN 11 GARUT</p>
        <h1>Absensi Kelas</h1>
        <p className="muted">Satu ruang digital untuk kehadiran kelas XI TKJ 1.</p>

        {params.error && (
          <div className="notice error">
            Login belum berhasil. Periksa konfigurasi OAuth lalu coba lagi.
          </div>
        )}

        <form action={signInWithGoogle}>
          <button className="google-button" type="submit">
            <span className="google-g">G</span>
            Lanjutkan dengan Google
          </button>
        </form>

        <div className="security-note">
          <ShieldCheck size={17} />
          <span>Autentikasi aman melalui Supabase</span>
        </div>
        <p className="footer-note">Dikembangkan oleh <strong>Kiki Parel</strong></p>
      </section>
    </main>
  );
}
