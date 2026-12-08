import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth";
import { signOut } from "@/app/login/actions";
import { Bell, CalendarDays, ClipboardCheck, Clock3, House, School, ShieldCheck, UserRound, Settings } from "lucide-react";
import QrScanner from "@/components/qr-scanner";
import AdminPanel from "@/components/admin-panel";

export const dynamic = "force-dynamic";
type Tab = "home" | "jadwal" | "absensi" | "notifikasi" | "profil" | "admin";
const tabs: { id: Tab; label: string; href: string; icon: typeof House }[] = [
  { id:"home",label:"Home",href:"/dashboard",icon:House },
  { id:"jadwal",label:"Jadwal",href:"/dashboard?tab=jadwal",icon:CalendarDays },
  { id:"absensi",label:"Absensi",href:"/dashboard?tab=absensi",icon:ClipboardCheck },
  { id:"notifikasi",label:"Notifikasi",href:"/dashboard?tab=notifikasi",icon:Bell },
  { id:"profil",label:"Profil",href:"/dashboard?tab=profil",icon:UserRound },
  { id:"admin",label:"Admin",href:"/dashboard?tab=admin",icon:Settings },
];

export default async function DashboardPage({searchParams}:{searchParams:Promise<{tab?:string}>}) {
  const auth=await getVerifiedUser();
  if(!auth) redirect("/login");
  const {user,supabase}=auth;
  const params=await searchParams;
  const requested=params.tab as Tab;
  const tab:Tab=tabs.some(t=>t.id===requested)?requested:"home";
  const [{data:profile},{data:membership},{data:isSuperRpc,error:rpcError},{data:superRole}] = await Promise.all([
    supabase.from("profiles").select("full_name,avatar_url").eq("id",user.id).maybeSingle(),
    supabase.from("class_members").select("role,membership_status,classes(class_name)").eq("user_id",user.id).maybeSingle(),
    supabase.rpc("is_super_admin"),
    supabase.from("app_roles").select("role").eq("user_id",user.id).eq("role","super_admin").maybeSingle(),
  ]);
  const isSuper=isSuperRpc===true||(!rpcError&&superRole?.role==="super_admin");
  const isActive=membership?.membership_status==="active";
  const canAdmin=isSuper||(isActive&&membership?.role==="class_admin");
  const isStudent=isActive&&membership?.role==="student";
  const roleLabel=isSuper?"Super Admin":membership?.role==="class_admin"&&isActive?"Admin Kelas":isStudent?"Siswa":"Menunggu verifikasi";
  const classInfo=membership?.classes as unknown as {class_name:string}|null;
  const displayName=profile?.full_name||user.user_metadata?.full_name||user.user_metadata?.name||"Pengguna";
  if(tab==="admin"&&!canAdmin) redirect("/dashboard");
  const visibleTabs=tabs.filter(t=>t.id!=="admin"||canAdmin);

  return <main className="app-shell">
    <div className="ambient ambient-one" aria-hidden="true"/><div className="ambient ambient-two" aria-hidden="true"/>
    <header className="topbar glass">
      <Link className="brand-inline brand-link" href="/dashboard" aria-label="Absensi Kelas - Beranda">
        <div className="brand-mark small"><School size={21}/></div><div><strong>Absensi Kelas</strong><small>SMKN 11 GARUT</small></div>
      </Link>
      <form action={signOut}><button className="ghost-button" type="submit">Keluar</button></form>
    </header>
    <section className="welcome">
      <p className="eyebrow">{tab==="home"?"DASHBOARD":visibleTabs.find(t=>t.id===tab)?.label.toUpperCase()}</p>
      <h1>{tab==="home"?"Halo, "+displayName.split(" ")[0]+".":visibleTabs.find(t=>t.id===tab)?.label}</h1>
      <p className="muted">{tab==="home"?"Selamat datang di ruang absensi kelas.":"Kelola informasi kelas dari satu tempat."}</p>
    </section>

    {tab==="home"&&<>
      <section className="status-card glass"><div><span className="eyebrow">STATUS AKUN</span><h2>{roleLabel}</h2><p className="muted">{isSuper?"Akses seluruh kelas":classInfo?.class_name||"XI TKJ 1"}</p></div><div className="status-orb"><ShieldCheck size={27}/></div></section>
      {!isActive&&!isSuper ? <section className="glass pending-card"><div className="icon-tile"><Clock3/></div><h2>Akun menunggu verifikasi</h2><p className="muted">Permintaan bergabung ke kelas XI TKJ 1 sedang menunggu persetujuan admin kelas.</p><p className="small-muted">Email: {user.email}</p></section> :
      <section className="quick-grid">
        <Link className="glass quick-card quick-link" href="/dashboard?tab=absensi"><div className="icon-tile"><ClipboardCheck/></div><h3>Absensi</h3><p className="muted">Scan QR dan lihat kehadiran.</p><span className="card-action">Buka halaman →</span></Link>
        <Link className="glass quick-card quick-link" href="/dashboard?tab=jadwal"><div className="icon-tile"><CalendarDays/></div><h3>Jadwal</h3><p className="muted">Informasi jadwal pelajaran.</p><span className="card-action">Buka halaman →</span></Link>
        <Link className="glass quick-card quick-link" href="/dashboard?tab=notifikasi"><div className="icon-tile"><Bell/></div><h3>Notifikasi</h3><p className="muted">Pemberitahuan akun dan kelas.</p><span className="card-action">Buka halaman →</span></Link>
        <Link className="glass quick-card quick-link" href="/dashboard?tab=profil"><div className="icon-tile"><UserRound/></div><h3>Profil</h3><p className="muted">Informasi akun kamu.</p><span className="card-action">Buka halaman →</span></Link>
        {canAdmin&&<Link className="glass quick-card quick-link" href="/dashboard?tab=admin"><div className="icon-tile"><Settings/></div><h3>Panel Admin</h3><p className="muted">Kelola kelas dan sesi QR.</p><span className="card-action">Buka panel →</span></Link>}
      </section>}
    </>}

    {tab==="jadwal"&&<section className="glass content-card"><div className="icon-tile"><CalendarDays/></div><h2>Jadwal Pelajaran</h2><p className="muted">Jadwal kelas akan ditampilkan di sini setelah admin mengisi data jadwal.</p><div className="empty-state"><Clock3 size={20}/> Belum ada jadwal tersedia</div></section>}
    {tab==="absensi"&&<>{isStudent?<QrScanner/>:<section className="glass content-card"><div className="icon-tile"><ClipboardCheck/></div><h2>Absensi Kelas</h2><p className="muted">{canAdmin?"Sebagai admin, buat sesi QR melalui Panel Admin.":"Keanggotaan kelas harus aktif sebelum melakukan absensi."}</p></section>}</>}
    {tab==="notifikasi"&&<section className="glass content-card"><div className="icon-tile"><Bell/></div><h2>Notifikasi</h2><p className="muted">Pemberitahuan verifikasi, jadwal, dan informasi absensi akan muncul di sini.</p><div className="empty-state"><Bell size={20}/> Belum ada notifikasi baru</div></section>}
    {tab==="profil"&&<section className="glass content-card profile-card"><div className="profile-avatar">{profile?.avatar_url?<img src={profile.avatar_url} alt=""/>:<UserRound size={30}/>}</div><h2>{displayName}</h2><p className="muted">{user.email}</p><div className="profile-details"><div><span>Status akun</span><strong>{roleLabel}</strong></div><div><span>Kelas</span><strong>{isSuper?"Semua kelas":classInfo?.class_name||"XI TKJ 1"}</strong></div><div><span>Metode masuk</span><strong>Google</strong></div></div></section>}
    {tab==="admin"&&canAdmin&&<AdminPanel/>}

    <nav className="bottom-nav glass" aria-label="Navigasi utama">
      {visibleTabs.map(({id,label,href,icon:Icon})=><Link key={id} prefetch={true} scroll={false} className={"nav-item "+(tab===id?"active":"")} href={href} aria-current={tab===id?"page":undefined}><Icon size={20} strokeWidth={1.9}/><span className="nav-label">{label}</span></Link>)}
    </nav>
  </main>;
}
