"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notice = { id:string; title:string; message:string; is_read:boolean; created_at:string };

export default function NotificationList({userId}:{userId:string}) {
  const [items,setItems]=useState<Notice[]>([]);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    const supabase=createClient();
    const {data,error}=await supabase.from("notifications").select("id,title,message,is_read,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(50);
    if(error){setError(error.message);return;}
    setError("");setItems(data||[]);
  },[userId]);
  useEffect(()=>{
    void load();
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},12000);
    return ()=>window.clearInterval(timer);
  },[load]);
  async function markAllRead(){
    const supabase=createClient();
    const {error}=await supabase.from("notifications").update({is_read:true}).eq("user_id",userId).eq("is_read",false);
    if(error){setError(error.message);return;}
    await load();
  }
  return <section className="glass content-card">
    <div className="admin-heading"><Bell/><div><h2>Notifikasi</h2><p className="muted">Pemberitahuan absensi dan aktivitas kelas.</p></div>
      {items.some(x=>!x.is_read)&&<button className="mini-action" onClick={()=>void markAllRead()}><CheckCheck size={15}/> Tandai dibaca</button>}
    </div>
    {error&&<p className="notice">{error}</p>}
    {!items.length&&!error?<div className="empty-state"><Bell size={20}/> Belum ada notifikasi baru.</div>:items.map(item=><article className="member-row" key={item.id} style={{opacity:item.is_read ? 0.7 : 1}}>
      <div><strong>{item.title}</strong><small>{item.message}</small><small>{new Date(item.created_at).toLocaleString("id-ID")}</small></div>
      {!item.is_read&&<span className="eyebrow">BARU</span>}
    </article>)}
  </section>;
}
