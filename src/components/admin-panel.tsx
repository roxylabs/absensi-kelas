"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";
import { Users, QrCode, Download, StopCircle, Plus, ShieldCheck, ChevronDown, Check, School, Trash2 } from "lucide-react";

type ClassRow = { id:string; class_name:string };
type Member = { id:string; class_id:string; user_id:string; role:string; membership_status:string; profile?:{full_name:string|null;email:string|null} };
type Session = { id:string; title:string; starts_at:string; ends_at:string; status:string; class_id:string };

export default function AdminPanel() {
  const supabase = createClient();
  const [classes,setClasses]=useState<ClassRow[]>([]);
  const [classId,setClassId]=useState("");
  const [members,setMembers]=useState<Member[]>([]);
  const [sessions,setSessions]=useState<Session[]>([]);
  const [title,setTitle]=useState("Absensi kelas");
  const [duration,setDuration]=useState(60);
  const [qr,setQr]=useState<{sessionId:string;dataUrl:string;expiresAt:string}|null>(null);
  const [notice,setNotice]=useState("");
  const [loading,setLoading]=useState(true);
  const [classMenuOpen,setClassMenuOpen]=useState(false);
  const classMenuRef=useRef<HTMLDivElement>(null);

  async function load() {
    const [{data:c,error:classError},{data:m,error:memberError},{data:s,error:sessionError}] = await Promise.all([
      supabase.from("classes").select("id,class_name").eq("is_active",true).order("class_name"),
      supabase.from("class_members").select("id,class_id,user_id,role,membership_status").order("joined_at",{ascending:false}),
      supabase.from("attendance_sessions").select("id,title,starts_at,ends_at,status,class_id").order("created_at",{ascending:false}).limit(50)
    ]);
    if (classError) {
      setNotice("Gagal memuat daftar kelas: " + classError.message + ". Periksa GRANT dan RLS tabel classes.");
      setClasses([]);
    } else {
      setClasses(c||[]);
      if (!classId && c?.[0]) setClassId(c[0].id);
      if (!(c||[]).length) setNotice("Belum ada kelas aktif. Tambahkan kelas dari pengelolaan kelas Super Admin.");
    }
    if (memberError) setNotice("Gagal memuat anggota: "+memberError.message);
    if (sessionError) setNotice("Gagal memuat sesi: "+sessionError.message);
    const userIds=[...new Set((m||[]).map(x=>x.user_id))];
    const {data:profiles,error:profileError}=userIds.length ? await supabase.from("profiles").select("id,full_name,email").in("id",userIds) : {data:[],error:null};
    if(profileError) setNotice("Gagal memuat profil anggota: "+profileError.message);
    const profileMap=new Map((profiles||[]).map(p=>[p.id,p]));
    setMembers((m||[]).map(x=>({...x,profile:profileMap.get(x.user_id)})) as Member[]);
    setSessions(s||[]);
    setLoading(false);
  }
  useEffect(()=>{
    void load();
    const timer=window.setInterval(()=>{ if(document.visibilityState==="visible") void load(); },15000);
    const refresh=()=>{ if(document.visibilityState==="visible") void load(); };
    window.addEventListener("focus",refresh);
    return ()=>{ window.clearInterval(timer); window.removeEventListener("focus",refresh); };
  },[]);
  useEffect(()=>{
    function closeMenu(event:PointerEvent){ if(classMenuRef.current && !classMenuRef.current.contains(event.target as Node)) setClassMenuOpen(false); }
    document.addEventListener("pointerdown",closeMenu);
    return ()=>document.removeEventListener("pointerdown",closeMenu);
  },[]);
  const selectedMembers=members.filter(m=>m.class_id===classId);
  async function createSession() {
    if(!classId) return setNotice("Pilih kelas terlebih dahulu.");
    const {data,error}=await supabase.rpc("create_attendance_session",{target_class:classId,session_title:title,duration_minutes:duration});
    if(error) return setNotice(error.message);
    const row=Array.isArray(data)?data[0]:data;
    if(!row?.qr_token) return setNotice("Sesi dibuat, tetapi token QR tidak diterima.");
    const dataUrl=await QRCode.toDataURL(JSON.stringify({token:row.qr_token}),{width:480,margin:2,errorCorrectionLevel:"H",color:{dark:"#101a32",light:"#ffffff"}});
    setQr({sessionId:row.session_id,dataUrl,expiresAt:row.expires_at}); setNotice("Sesi QR berhasil dibuat."); await load();
  }
  async function updateMember(id:string, status:"active"|"rejected", role?:string) {
    const {error}=await supabase.from("class_members").update({membership_status:status,...(role?{role}:{})}).eq("id",id);
    setNotice(error?.message || "Status anggota diperbarui."); await load();
  }
  async function deleteSession(id:string) {
    if(!window.confirm("Hapus sesi ini beserta seluruh data absensinya? Tindakan ini tidak dapat dibatalkan.")) return;
    const {error}=await supabase.rpc("delete_attendance_session",{target_session:id});
    setNotice(error?.message || "Sesi dan rekap absensinya berhasil dihapus.");
    await load();
  }
  async function endSession(id:string) {
    const {error}=await supabase.rpc("end_attendance_session",{target_session:id});
    setNotice(error?.message || "Sesi absensi diakhiri."); await load();
  }
  async function exportCsv(sessionId?:string) {
    let query=supabase.from("attendances").select("scanned_at,status,description,user_id,session_id,class_id").eq("class_id",classId).order("scanned_at",{ascending:false}).limit(5000);
    if(sessionId) query=query.eq("session_id",sessionId);
    const {data,error}=await query;
    if(error) return setNotice(error.message);
    const XLSX=await import("xlsx");
    const names=new Map(members.map(m=>[m.user_id,m.profile?.full_name||m.profile?.email||"Nama tidak tersedia"]));
    const rows=(data||[]).map(x=>({
      "Nama Siswa":names.get(x.user_id)||"Nama tidak tersedia",
      "Email":members.find(m=>m.user_id===x.user_id)?.profile?.email||"",
      "Waktu":new Date(x.scanned_at).toLocaleString("id-ID"),
      "Status":x.status==="present"?"Hadir":x.status==="permission"?"Izin":"Sakit",
      "Keterangan":x.description||"",
      "Sesi":sessions.find(s=>s.id===x.session_id)?.title||"",
    }));
    const worksheet=XLSX.utils.json_to_sheet(rows);
    const workbook=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook,worksheet,"Rekap Absensi");
    XLSX.writeFile(workbook,sessionId?`rekap-${(sessions.find(s=>s.id===sessionId)?.title||"sesi").replace(/[^a-z0-9-_]/gi,"-")}.xlsx`:"rekap-absensi.xlsx");
  }
  if(loading) return <section className="glass content-card">Memuat panel administrasi...</section>;
  return <div className="admin-stack">
    <section className="glass content-card">
      <div className="admin-heading"><div className="icon-tile"><ShieldCheck/></div><div style={{flex:1}}><h2>Panel Administrasi</h2><p className="muted">Kelola kelas, verifikasi anggota, dan sesi absensi.</p></div><button type="button" className="mini-action" onClick={()=>void load()}>Muat ulang</button></div>
      <label className="field-label">Pilih kelas</label>
      <div className="class-picker" ref={classMenuRef}>
        <button type="button" className={"class-picker-trigger"+(classMenuOpen?" is-open":"")} onClick={()=>setClassMenuOpen(v=>!v)} disabled={!classes.length} aria-haspopup="listbox" aria-expanded={classMenuOpen}>
          <span className="class-picker-icon"><School size={19}/></span>
          <span className="class-picker-copy"><small>KELAS AKTIF</small><strong>{classes.find(item=>item.id===classId)?.class_name||"Belum ada kelas aktif"}</strong></span>
          <ChevronDown className={"class-picker-chevron"+(classMenuOpen?" rotated":"")} size={19}/>
        </button>
        {classMenuOpen&&<div className="class-picker-menu" role="listbox" aria-label="Pilih kelas">
          <div className="class-picker-caption">PILIH KELAS ABSENSI</div>
          {classes.map(item=><button type="button" role="option" aria-selected={classId===item.id} key={item.id} className={"class-picker-option"+(classId===item.id?" selected":"")} onClick={()=>{setClassId(item.id);setClassMenuOpen(false);setQr(null);}}>
            <span className="class-picker-option-icon"><School size={17}/></span><span>{item.class_name}</span>{classId===item.id&&<Check size={17}/>}
          </button>)}
        </div>}
      </div>
      <div className="admin-form-grid">
        <label><span className="field-label">Nama sesi</span><input className="glass-input" value={title} onChange={e=>setTitle(e.target.value)} maxLength={100}/></label>
        <label><span className="field-label">Durasi (maks. 180 menit)</span><select className="glass-input" value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={15}>15 menit</option><option value={30}>30 menit</option><option value={60}>1 jam</option><option value={90}>1,5 jam</option><option value={120}>2 jam</option><option value={180}>3 jam</option></select></label>
      </div>
      <button className="primary-action" onClick={createSession}><Plus size={18}/> Buat Sesi & QR</button>
      {qr && <div className="qr-result"><img src={qr.dataUrl} alt="QR absensi"/><p className="muted">Berlaku sampai {new Date(qr.expiresAt).toLocaleString("id-ID")}</p><a className="card-action" href={qr.dataUrl} download="qr-absensi.png"><Download size={16}/> Unduh QR</a></div>}
      {notice && <p className="notice">{notice}</p>}
    </section>
    <section className="glass content-card">
      <div className="admin-heading"><Users/><div><h2>Verifikasi Anggota</h2><p className="muted">Terima atau tolak permintaan bergabung.</p></div></div>
      {selectedMembers.filter(m=>m.membership_status==="pending").length===0 ? <p className="empty-state">Belum ada permintaan verifikasi pada kelas ini. Panel memperbarui otomatis setiap 15 detik.</p> : selectedMembers.filter(m=>m.membership_status==="pending").map(m=><div className="member-row" key={m.id}><div><strong>{m.profile?.full_name||m.profile?.email||m.user_id.slice(0,8)}</strong><small>{m.profile?.email||m.role} · {classes.find(c=>c.id===m.class_id)?.class_name||"Kelas"}</small></div><div className="row-actions"><button className="mini-action" onClick={()=>updateMember(m.id,"active")}>Terima</button><button className="mini-action danger" onClick={()=>updateMember(m.id,"rejected")}>Tolak</button></div></div>)}
      <h3>Anggota aktif</h3>
      {selectedMembers.filter(m=>m.membership_status==="active").map(m=><div className="member-row" key={m.id}><div><strong>{m.profile?.full_name||m.profile?.email||m.user_id.slice(0,8)}</strong><small>{m.profile?.email||m.role} · {m.role==="class_admin"?"Admin kelas":"Siswa"}</small></div>{m.role==="student"&&<button className="mini-action" onClick={()=>updateMember(m.id,"active","class_admin")}>Jadikan admin</button>}{m.role==="class_admin"&&<button className="mini-action danger" onClick={()=>updateMember(m.id,"active","student")}>Jadikan siswa</button>}</div>)}
    </section>
    <section className="glass content-card">
      <div className="admin-heading"><QrCode/><div><h2>Sesi Absensi</h2><p className="muted">Pantau dan akhiri sesi yang aktif.</p></div></div>
      {sessions.map(s=><div className="member-row" key={s.id}><div><strong>{s.title}</strong><small>{new Date(s.starts_at).toLocaleString("id-ID")} · {s.status}</small></div>{<div className="row-actions"><button className="mini-action" onClick={()=>void exportCsv(s.id)}><Download size={14}/> Rekap sesi</button>{s.status==="active"&&<button className="mini-action danger" onClick={()=>endSession(s.id)}><StopCircle size={14}/> Akhiri</button>}<button className="mini-action danger" onClick={()=>void deleteSession(s.id)}><Trash2 size={14}/> Hapus</button></div>}</div>)}
      <button className="secondary-action" onClick={()=>void exportCsv()}><Download size={16}/> Ekspor seluruh rekap Excel (.xlsx)</button>
    </section>
  </div>;
}
