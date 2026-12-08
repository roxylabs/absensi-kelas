import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth";
import { signOut } from "@/app/login/actions";
import {
  CalendarDays, ClipboardCheck, Users, ShieldCheck,
  Clock3, CircleHelp, GraduationCap
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const auth = await getVerifiedUser();
  if (!auth) redirect("/login");

  const { user, supabase } = auth;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  const { data: membership } = await supabase
    .from("class_members")
    .select("role, classes(class_name)")
    .eq("user_id", user.id)
    .maybeSingle();

  const { data: superRole } = await supabase
    .from("app_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "super_admin")
    .maybeSingle();

  const role = superRole?.role ?? membership?.role ?? "pending";
  const classInfo = membership?.classes as unknown as { class_name: string } | null;
  const displayName = profile?.full_name || user.user_metadata?.full_name || "Pengguna";

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar glass">
        <div className="brand-inline">
          <div className="brand-mark small"><GraduationCap size={20} /></div>
          <div><strong>Absensi Kelas</strong><small>SMKN 11 GARUT</small></div>
        </div>
        <form action={signOut}><button className="ghost-button" type="submit">Keluar</button></form>
      </header>

      <section className="welcome">
        <p className="eyebrow">DASHBOARD</p>
        <h1>Halo, {displayName.split(" ")[0]}.</h1>
        <p className="muted">Selamat datang di ruang absensi kelas.</p>
      </section>

      {role === "pending" ? (
        <section className="glass pending-card">
          <div className="icon-tile"><Clock3 /></div>
          <h2>Akun menunggu verifikasi</h2>
          <p className="muted">
            Akun Google berhasil masuk. Administrasi kelas perlu memverifikasi
            keanggotaan XI TKJ 1 sebelum fitur absensi dapat digunakan.
          </p>
          <p className="small-muted">Email: {user.email}</p>
        </section>
      ) : (
        <>
          <section className="status-card glass">
            <div>
              <span className="eyebrow">AKUN AKTIF</span>
              <h2>{role === "super_admin" ? "Super Admin" : role === "class_admin" ? "Administrasi Kelas" : "Siswa"}</h2>
              <p className="muted">{classInfo?.class_name ?? "Seluruh kelas"}</p>
            </div>
            <div className="status-orb"><ShieldCheck size={27} /></div>
          </section>

          <section className="quick-grid">
            <article className="glass quick-card">
              <div className="icon-tile"><ClipboardCheck /></div>
              <h3>Absensi</h3>
              <p className="muted">Sistem scan QR akan tersedia setelah modul sesi diaktifkan.</p>
            </article>
            <article className="glass quick-card">
              <div className="icon-tile"><CalendarDays /></div>
              <h3>Jadwal</h3>
              <p className="muted">Ringkasan kegiatan dan sesi kelas.</p>
            </article>
            <article className="glass quick-card">
              <div className="icon-tile"><Users /></div>
              <h3>Anggota kelas</h3>
              <p className="muted">XI TKJ 1</p>
            </article>
            <article className="glass quick-card">
              <div className="icon-tile"><CircleHelp /></div>
              <h3>Pusat bantuan</h3>
              <p className="muted">Informasi penggunaan aplikasi.</p>
            </article>
          </section>
        </>
      )}

      <nav className="bottom-nav glass" aria-label="Navigasi utama">
        <a className="nav-item active" href="/dashboard"><span>⌂</span>Home</a>
        <a className="nav-item" href="/dashboard"><CalendarDays size={19} />Jadwal</a>
        <a className="nav-item scan-nav" href="/dashboard"><ClipboardCheck size={20} />Absensi</a>
        <a className="nav-item" href="/dashboard"><span>♧</span>Notifikasi</a>
        <a className="nav-item" href="/dashboard"><span>◎</span>Profil</a>
      </nav>
    </main>
  );
}
