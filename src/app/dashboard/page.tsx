import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth";
import { signOut } from "@/app/login/actions";
import {
  Bell, CalendarDays, CheckCircle2, ClipboardCheck, Clock3,
  GraduationCap, House, School, ShieldCheck, UserRound, Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

type Tab = "home" | "jadwal" | "absensi" | "notifikasi" | "profil" | "admin";

const tabs: { id: Tab; label: string; href: string; icon: typeof House }[] = [
  { id: "home", label: "Home", href: "/dashboard", icon: House },
  { id: "jadwal", label: "Jadwal", href: "/dashboard?tab=jadwal", icon: CalendarDays },
  { id: "absensi", label: "Absensi", href: "/dashboard?tab=absensi", icon: ClipboardCheck },
  { id: "notifikasi", label: "Notifikasi", href: "/dashboard?tab=notifikasi", icon: Bell },
  { id: "profil", label: "Profil", href: "/dashboard?tab=profil", icon: UserRound },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const auth = await getVerifiedUser();
  if (!auth) redirect("/login");

  const { user, supabase } = auth;
  const params = await searchParams;
  const requestedTab = tabs.some((item) => item.id === params.tab) ? (params.tab as Tab) : "home";\n  const tab: Tab = requestedTab;

  const [{ data: profile }, { data: membership }, { data: superAdminRpc, error: superAdminRpcError }, { data: superRole }] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle(),
    supabase.from("class_members").select("role, membership_status, classes(class_name)").eq("user_id", user.id).maybeSingle(),
    // SECURITY DEFINER RPC checks the role without depending on app_roles table RLS.
    supabase.rpc("is_super_admin"),
    // Fallback for projects where the RPC migration has not been applied.
    supabase.from("app_roles").select("role").eq("user_id", user.id).eq("role", "super_admin").maybeSingle(),
  ]);

  const isSuper = superAdminRpc === true || (!superAdminRpcError && superRole?.role === "super_admin");
  const classInfo = membership?.classes as unknown as { class_name: string } | null;
  const role = isSuper
    ? "super_admin"
    : membership?.membership_status === "active"
      ? membership.role
      : "pending";
  const displayName = profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "Pengguna";
  const roleLabel = isSuper ? "Super Admin" : role === "class_admin" ? "Admin Kelas" : role === "student" ? "Siswa" : "Menunggu verifikasi";
  const canAdmin = isSuper || (membership?.role === "class_admin" && membership?.membership_status === "active");
  const visibleTabs = tabs.filter(item => item.id !== "admin" || canAdmin);

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <header className="topbar glass">
        <Link className="brand-inline brand-link" href="/dashboard" aria-label="Absensi Kelas - Beranda">
          <div className="brand-mark small"><School size={21} strokeWidth={2.2} /></div>
          <div><strong>Absensi Kelas</strong><small>SMKN 11 GARUT</small></div>
        </Link>
        <form action={signOut}><button className="ghost-button" type="submit">Keluar</button></form>
      </header>

      <section className="welcome">
        <p className="eyebrow">{tab === "home" ? "DASHBOARD" : visibleTabs.find((item) => item.id === tab)?.label.toUpperCase()}</p>
        <h1>{tab === "home" ? `Halo, ${displayName.split(" ")[0]}.` : visibleTabs.find((item) => item.id === tab)?.label}</h1>
        <p className="muted">{tab === "home" ? "Selamat datang di ruang absensi kelas." : "Kelola informasi kelas dari satu tempat."}</p>
      </section>

      {tab === "home" && (
        <>
          <section className="status-card glass">
            <div>
              <span className="eyebrow">STATUS AKUN</span>
              <h2>{roleLabel}</h2>
              <p className="muted">{isSuper ? "Akses seluruh kelas" : classInfo?.class_name ?? "XI TKJ 1"}</p>
            </div>
            <div className="status-orb"><ShieldCheck size={27} /></div>
          </section>
          {role === "pending" ? (
            <section className="glass pending-card">
              <div className="icon-tile"><Clock3 /></div>
              <h2>Akun menunggu verifikasi</h2>
              <p className="muted">Akun Google berhasil masuk. Administrasi kelas perlu memverifikasi keanggotaan XI TKJ 1 sebelum fitur absensi dapat digunakan.</p>
              <p className="small-muted">Email: {user.email}</p>
            </section>
          ) : (
            <section className="quick-grid">
              <Link className="glass quick-card quick-link" href="/dashboard?tab=absensi">
                <div className="icon-tile"><ClipboardCheck /></div><h3>Absensi</h3>
                <p className="muted">Buka halaman kehadiran kelas.</p><span className="card-action">Buka halaman →</span>
              </Link>
              <Link className="glass quick-card quick-link" href="/dashboard?tab=jadwal">
                <div className="icon-tile"><CalendarDays /></div><h3>Jadwal</h3>
                <p className="muted">Lihat informasi jadwal pelajaran.</p><span className="card-action">Buka halaman →</span>
              </Link>
              <Link className="glass quick-card quick-link" href="/dashboard?tab=notifikasi">
                <div className="icon-tile"><Bell /></div><h3>Notifikasi</h3>
                <p className="muted">Lihat pemberitahuan akun dan kelas.</p><span className="card-action">Buka halaman →</span>
              </Link>
              <Link className="glass quick-card quick-link" href="/dashboard?tab=profil">
                <div className="icon-tile"><UserRound /></div><h3>Profil</h3>
                <p className="muted">Lihat informasi akun kamu.</p><span className="card-action">Buka halaman →</span>
              </Link>
              {isSuper && <Link className="glass quick-card quick-link" href="/dashboard?tab=profil">
                <div className="icon-tile"><Users /></div><h3>Super Admin</h3>
                <p className="muted">Akun ini memiliki akses pengelolaan seluruh kelas.</p><span className="card-action">Akun administrator ✓</span>
              </Link>}
            </section>
          )}
        </>
      )}

      {tab === "jadwal" && <section className="glass content-card">
        <div className="icon-tile"><CalendarDays /></div><h2>Jadwal Pelajaran</h2>
        <p className="muted">Belum ada jadwal yang ditambahkan. Jadwal akan muncul di sini setelah data pelajaran kelas XI TKJ 1 dimasukkan oleh administrator.</p>
        <div className="empty-state"><Clock3 size={20} /> Belum ada jadwal tersedia</div>
      </section>}

      {tab === "absensi" && <section className="glass content-card">
        <div className="icon-tile"><ClipboardCheck /></div><h2>Absensi Kelas</h2>
        <p className="muted">Halaman absensi siap menjadi tempat scan QR dan melihat riwayat kehadiran. Sesi absensi belum tersedia saat ini.</p>
        <div className="empty-state"><CheckCircle2 size={20} /> Belum ada sesi absensi aktif</div>
      </section>}

      {tab === "notifikasi" && <section className="glass content-card">
        <div className="icon-tile"><Bell /></div><h2>Notifikasi</h2>
        <p className="muted">Pemberitahuan verifikasi akun, jadwal, dan informasi absensi akan ditampilkan di halaman ini.</p>
        <div className="empty-state"><Bell size={20} /> Belum ada notifikasi baru</div>
      </section>}

      {tab === "profil" && <section className="glass content-card profile-card">
        <div className="profile-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : <UserRound size={30} />}</div>
        <h2>{displayName}</h2>
        <p className="muted">{user.email}</p>
        <div className="profile-details">
          <div><span>Status akun</span><strong>{roleLabel}</strong></div>
          <div><span>Kelas</span><strong>{isSuper ? "Semua kelas" : classInfo?.class_name ?? "XI TKJ 1"}</strong></div>
          <div><span>Metode masuk</span><strong>Google</strong></div>
        </div>
      </section>}

      <nav className="bottom-nav glass" aria-label="Navigasi utama">
        {tabs.map(({ id, label, href, icon: Icon }) => (
          <Link key={id} className={`nav-item ${tab === id ? "active" : ""}`} href={href} aria-current={tab === id ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.9} /><span className="nav-label">{label}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}
