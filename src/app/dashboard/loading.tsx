export default function DashboardLoading() {
  return (
    <main className="app-shell dashboard-loading" aria-label="Memuat halaman">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="topbar glass">
        <div className="brand-inline"><div className="brand-mark small" /><div><strong>Absensi Kelas</strong><small>SMKN 11 GARUT</small></div></div>
        <div className="loading-pill" />
      </header>
      <section className="welcome">
        <div className="loading-line short" />
        <div className="loading-title" />
        <div className="loading-line long" />
      </section>
      <section className="glass content-card loading-card">
        <div className="loading-line medium" />
        <div className="loading-line long" />
        <div className="loading-line short" />
      </section>
      <nav className="bottom-nav glass" aria-hidden="true">
        {["","","","",""].map((_,i)=><div className="nav-item" key={i}><div className="loading-dot" /></div>)}
      </nav>
    </main>
  );
}
