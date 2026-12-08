"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Camera, CheckCircle2, Loader2 } from "lucide-react";

type ScanResult = { token: string };

export default function QrScanner() {
  const mountId = "attendance-qr-reader";
  const scannerRef = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"present"|"permission"|"sick">("present");
  const [note, setNote] = useState("");

  useEffect(() => () => { scannerRef.current?.stop().catch(() => {}); }, []);

  async function stopCamera() {
    const scanner = scannerRef.current;
    if (scanner) { await scanner.stop().catch(() => {}); await scanner.clear().catch(() => {}); scannerRef.current = null; }
    setCameraOn(false);
  }

  async function startCamera() {
    setMessage("");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (scannerRef.current) await stopCamera();
      const scanner = new Html5Qrcode(mountId);
      scannerRef.current = scanner;
      await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 230, height: 230 } },
        async (decoded: string) => {
          await scanner.stop().catch(() => {});
          setCameraOn(false);
          let token = decoded;
          try { const parsed = JSON.parse(decoded) as ScanResult; token = parsed.token || decoded; } catch {}
          await submit(token);
        }, () => {});
      setCameraOn(true);
    } catch (error) {
      setCameraOn(false);
      setMessage(error instanceof Error ? error.message : "Kamera tidak dapat dibuka. Periksa izin kamera dan gunakan HTTPS.");
    }
  }

  async function submit(token: string) {
    setBusy(true);
    try {
      let lat: number | null = null, lon: number | null = null;
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 })
        );
        lat = pos.coords.latitude; lon = pos.coords.longitude;
      } catch {}
      const supabase = createClient();
      const { error } = await supabase.rpc("submit_qr_attendance", {
        qr_token: token, attendance_status: status, attendance_note: note || null,
        student_lat: lat, student_lon: lon,
      });
      if (error) throw error;
      setMessage("Absensi berhasil dikirim. Terima kasih!");
    } catch (error) {
      const detail = error as { message?: string; details?: string; hint?: string; code?: string } | null;
      setMessage([detail?.message, detail?.details, detail?.hint ? `Petunjuk: ${detail.hint}` : null, detail?.code ? `Kode: ${detail.code}` : null].filter(Boolean).join(" · ") || (error instanceof Error ? error.message : String(error) !== "[object Object]" ? String(error) : "Terjadi kesalahan yang belum memiliki pesan. Coba muat ulang halaman."));
    } finally { setBusy(false); }
  }

  return <section className="glass content-card">
    <div className="icon-tile"><Camera /></div>
    <h2>Scan QR Kehadiran</h2>
    <p className="muted">Izinkan akses kamera, lalu arahkan kamera belakang ke QR sesi dari admin kelas.</p>
    <label className="field-label">Status kehadiran</label>
    <select className="glass-input" value={status} onChange={e=>setStatus(e.target.value as typeof status)}>
      <option value="present">Hadir</option><option value="permission">Izin</option><option value="sick">Sakit</option>
    </select>
    {status !== "present" && <textarea className="glass-input" placeholder="Tuliskan alasan izin/sakit..." maxLength={500} value={note} onChange={e=>setNote(e.target.value)} />}
    <button type="button" className="primary-action" onClick={startCamera} disabled={busy || cameraOn || (status !== "present" && !note.trim())}>
      {busy ? <Loader2 className="spin" /> : <Camera size={18}/>} {cameraOn ? "Kamera Aktif" : "Mulai Scan Kamera"}
    </button>
    {cameraOn && <button type="button" className="secondary-action" onClick={() => void stopCamera()}>Matikan Kamera</button>}
    <div id={mountId} className="qr-reader" />
    {message && <p className="notice">{message}</p>}
  </section>;
}
