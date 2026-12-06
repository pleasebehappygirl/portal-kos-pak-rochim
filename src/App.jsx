import { useEffect, useState } from 'react'
import './App.css'
import { supabase } from './supabaseClient'

function App() {
  const [page, setPage] = useState('home')
  const [residents, setResidents] = useState([])
  const [appliances, setAppliances] = useState([])
const [activePower, setActivePower] = useState(null)
const [powerForm, setPowerForm] = useState({
  resident_id: "",
  appliance_id: "",
  duration: "15",
})
const [powerLoading, setPowerLoading] = useState(false)
const [adminEmail, setAdminEmail] = useState("")
const [adminPassword, setAdminPassword] = useState("")
const [adminUser, setAdminUser] = useState(null)
const [adminLoading, setAdminLoading] = useState(false)
const [adminTab, setAdminTab] = useState("overview")
const [adminResidents, setAdminResidents] = useState([])
const [wifiReports, setWifiReports] = useState([])
const [powerRecords, setPowerRecords] = useState([])
const [adminBusy, setAdminBusy] = useState(false)
const [newResidentName, setNewResidentName] = useState("")
const [editingResident, setEditingResident] = useState(null)
const [adminError, setAdminError] = useState("")

  const [form, setForm] = useState({
    name: "",
    area: "",
    issue: "",
    description: "",
    screenshot: null,
  });

  useEffect(() => {
  const loadResidents = async () => {
    const { data, error } = await supabase.rpc('get_resident_options')

    if (error) {
      console.error('Gagal mengambil data penghuni:', error)
      return
    }

    setResidents(data ?? [])
  }

  loadResidents()
}, [])
// Daftar penggunaan listrik aktif untuk dilihat semua penghuni.
useEffect(() => {
  if (page !== "home") return

  let cancelled = false
  const loadActivePower = async () => {
    const { data, error } = await supabase.rpc("get_active_power_usage")
    if (error) {
      console.error("Gagal memuat penggunaan listrik aktif:", error)
      return
    }
    if (!cancelled) setActivePower(data || [])
  }

  loadActivePower()
  const refreshId = window.setInterval(loadActivePower, 15000)
  return () => {
    cancelled = true
    window.clearInterval(refreshId)
  }
}, [page])

useEffect(() => {
  const loadAppliances = async () => {
    const { data, error } = await supabase
      .from("appliances")
      .select("id, name, estimated_watt")
      .eq("active", true)
      .order("name")

    if (error) {
      console.error("Gagal mengambil daftar alat:", error)
      return
    }

    setAppliances(data ?? [])
  }

  loadAppliances()
}, [])
const handleAdminLogin = async (e) => {
  e.preventDefault()
  setAdminLoading(true)

  const { data, error } = await supabase.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  })

  if (error) {
    alert("Login gagal. Periksa email dan password.")
    setAdminLoading(false)
    return
  }

  if (data.user.app_metadata?.role !== "admin") {
    await supabase.auth.signOut()
    alert("Akses ditolak. Akun bukan admin.")
    setAdminLoading(false)
    return
  }

  setAdminUser(data.user)
  setPage("admin")
  setAdminLoading(false)
}

  const loadAdminData = async () => {
    setAdminBusy(true)
    setAdminError("")
    const [r, w, pwr] = await Promise.all([
      supabase.from("residents").select("id, name, active, created_at").order("name"),
      supabase.from("wifi_reports").select("id, resident_id, area, issue_type, description, speedtest_screenshot_url, status, created_at, residents(name)").order("created_at", { ascending: false }),
      supabase.from("power_usage").select("id, resident_id, appliance_id, started_at, estimated_end_at, ended_at, status, duration_minutes, residents(name), appliances(name, estimated_watt)").order("started_at", { ascending: false }).limit(100)
    ])
    const errors = [r.error, w.error, pwr.error].filter(Boolean)
    if (errors.length) setAdminError(errors.map(x => x.message).join(" | "))
    if (!r.error) setAdminResidents(r.data || [])
    if (!w.error) {
      const reportsWithLinks = await Promise.all((w.data || []).map(async (report) => {
        if (!report.speedtest_screenshot_url) return { ...report, screenshot_signed_url: null, screenshot_error: null }
        // Database normally stores only the object path. Normalize older rows
        // that may contain a bucket prefix or a full Supabase Storage URL.
        let objectPath = String(report.speedtest_screenshot_url).trim()
        objectPath = objectPath.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/(?:public|sign)\/speedtest-screenshots\//, "")
        objectPath = objectPath.replace(/^speedtest-screenshots\//, "")
        const { data: signedData, error: signedError } = await supabase.storage
          .from("speedtest-screenshots")
          .createSignedUrl(objectPath, 60 * 60)
        return {
          ...report,
          screenshot_signed_url: signedData?.signedUrl || null,
          screenshot_error: signedError?.message || `Gagal membuat tautan untuk file: ${objectPath}`,
        }
      }))
      setWifiReports(reportsWithLinks)
    }
    if (!pwr.error) setPowerRecords(pwr.data || [])
    setAdminBusy(false)
  }

  useEffect(() => {
    if (page === "admin" && adminUser) loadAdminData()
  }, [page, adminUser])

  const saveResident = async (e) => {
    e.preventDefault()
    const name = (editingResident?.name ?? newResidentName).trim()
    if (!name) return
    setAdminBusy(true)
    const result = editingResident
      ? await supabase.from("residents").update({ name }).eq("id", editingResident.id)
      : await supabase.from("residents").insert({ name, active: true })
    setAdminBusy(false)
    if (result.error) { alert("Gagal menyimpan penghuni: " + result.error.message); return }
    setNewResidentName(""); setEditingResident(null)
    await loadAdminData()
    const { data } = await supabase.rpc("get_resident_options")
    setResidents(data || [])
  }

  const toggleResident = async (resident) => {
    const next = !resident.active
    if (!window.confirm(`${next ? "Aktifkan kembali" : "Nonaktifkan"} ${resident.name}?`)) return
    const { error } = await supabase.from("residents").update({ active: next }).eq("id", resident.id)
    if (error) { alert("Gagal mengubah status: " + error.message); return }
    await loadAdminData()
    const { data } = await supabase.rpc("get_resident_options")
    setResidents(data || [])
  }

  const updateReportStatus = async (reportId, status) => {
    const { error } = await supabase.from("wifi_reports").update({ status }).eq("id", reportId)
    if (error) { alert("Gagal memperbarui laporan: " + error.message); return }
    await loadAdminData()
  }

  const signOutAdmin = async () => {
    await supabase.auth.signOut()
    setAdminUser(null); setPage("home"); setAdminTab("overview")
  }

  const formatDate = (value) => value ? new Date(value).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "—"

  const handleChange = (e) => {
    const { name, value, files } = e.target;

    setForm({
      ...form,
      [name]: files ? files[0] : value,
    });
  };

 const handleSubmit = async (e) => {
  e.preventDefault();

  if (!form.name || !form.area || !form.issue) {
    alert("Mohon lengkapi nama, area, dan masalah Wi-Fi terlebih dahulu. 🎀");
    return;
  }

  const resident = residents.find((item) => item.name === form.name);
  if (!resident) {
    alert("Nama penghuni tidak ditemukan. Silakan pilih kembali. 💗");
    return;
  }

  try {
    let screenshotPath = null;

    if (form.screenshot) {
      const file = form.screenshot;
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "-");
      const filePath = `${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("speedtest-screenshots")
        .upload(filePath, file);

      if (uploadError) {
        console.error("Upload screenshot gagal:", uploadError);
        alert(`Upload screenshot gagal: ${uploadError.message}`);
        return;
      }
      screenshotPath = filePath;
    }

    const { error } = await supabase
      .from("wifi_reports")
      .insert({
        resident_id: resident.id,
        area: form.area,
        issue_type: form.issue,
        description: form.description || null,
        speedtest_screenshot_url: screenshotPath,
        status: "baru",
      });

    if (error) {
      console.error("Insert laporan Wi-Fi gagal:", error);
      alert(`Laporan gagal dikirim.\nKode: ${error.code || "-"}\nPesan: ${error.message}\nDetail: ${error.details || "-"}\nHint: ${error.hint || "-"}`);
      return;
    }

    alert(`Laporan Wi-Fi dari ${form.name} berhasil dikirim. 💗\n\nTerima kasih sudah melapor!`);
    setForm({
      name: "",
      area: "",
      issue: "",
      description: "",
      screenshot: null,
    });
    setPage("home");
  } catch (err) {
    console.error("Kesalahan tak terduga saat mengirim laporan:", err);
    alert(`Terjadi kesalahan: ${err?.message || String(err)}`);
  }
};
if (page === "admin") {
  const activeResidents = adminResidents.filter(x => x.active)
  const activeSessions = powerRecords.filter(x => x.status === "active")
  const openReports = wifiReports.filter(x => x.status !== "selesai" && x.status !== "completed")
  return (
    <main className="app admin-dashboard">
      <header className="admin-dash-header">
        <div><p className="eyebrow">🎀 AREA KHUSUS ADMIN</p><h1>Admin <span>Dashboard</span></h1><p className="admin-welcome">Kos Putri Pak Rochim · {adminUser?.email}</p></div>
        <button className="admin-logout" onClick={signOutAdmin}>Keluar</button>
      </header>
      <nav className="admin-tabs">
        {[ ["overview","Ringkasan"],["wifi","Laporan Wi-Fi"],["power","Penggunaan Listrik"],["residents","Data Penghuni"] ].map(([key,label]) => <button key={key} className={adminTab===key?"active":""} onClick={()=>setAdminTab(key)}>{label}</button>)}
      </nav>
      {adminError && <div className="admin-alert">Gagal memuat sebagian data: {adminError}. Periksa kebijakan RLS Supabase untuk akses admin.</div>}
      {adminBusy && <p className="admin-muted">Memuat data…</p>}
      {adminTab === "overview" && <>
        <section className="admin-stat-grid">
          <article className="admin-stat"><span>Penghuni aktif</span><strong>{activeResidents.length}</strong></article>
          <article className="admin-stat"><span>Laporan belum selesai</span><strong>{openReports.length}</strong></article>
          <article className="admin-stat"><span>Sesi listrik aktif</span><strong>{activeSessions.length}</strong></article>
        </section>
        <section className="admin-panel"><h2>Penggunaan listrik saat ini ⚡</h2>{activeSessions.length ? activeSessions.map(x=><div className="admin-list-row" key={x.id}><div><strong>{x.residents?.name || "Penghuni"}</strong><p>{x.appliances?.name || "Peralatan"} · {x.appliances?.estimated_watt ?? "—"} W</p><small>Mulai {formatDate(x.started_at)} · Perkiraan selesai {formatDate(x.estimated_end_at)}</small></div><span className="admin-pill">Aktif</span></div>) : <p className="admin-muted">Tidak ada sesi listrik aktif.</p>}</section>
        <section className="admin-panel"><h2>Laporan Wi-Fi terbaru</h2>{wifiReports.slice(0,5).map(x=><div className="admin-list-row" key={x.id}><div><strong>{x.residents?.name || "Penghuni"} · {x.issue_type}</strong><p>{x.area} · {x.description || "Tanpa keterangan"}</p><small>{formatDate(x.created_at)}</small></div><span className="admin-pill">{x.status || "Baru"}</span></div>)}{!wifiReports.length && <p className="admin-muted">Belum ada laporan.</p>}</section>
      </>}
      {adminTab === "wifi" && <section className="admin-panel"><h2>Semua laporan Wi-Fi</h2>{wifiReports.map(x=><article className="admin-report" key={x.id}><div className="admin-row-between"><strong>{x.residents?.name || "Penghuni"}</strong><small>{formatDate(x.created_at)}</small></div><p><b>{x.issue_type}</b> · {x.area}</p><p>{x.description || "Tidak ada keterangan."}</p>{x.speedtest_screenshot_url && <div className="admin-attachment">{x.screenshot_signed_url ? <><a href={x.screenshot_signed_url} target="_blank" rel="noreferrer">Buka foto Speedtest ↗</a><a href={x.screenshot_signed_url} target="_blank" rel="noreferrer"><img src={x.screenshot_signed_url} alt="Lampiran Speedtest" /></a></> : <p className="admin-muted">Lampiran tersimpan, tetapi tautan foto gagal dibuat. {x.screenshot_error || "Periksa izin Storage bucket speedtest-screenshots."}</p>}</div>}<label>Status laporan<select value={x.status || "baru"} onChange={e=>updateReportStatus(x.id,e.target.value)}><option value="baru">Baru</option><option value="diproses">Diproses</option><option value="selesai">Selesai</option></select></label></article>)}{!wifiReports.length && <p className="admin-muted">Belum ada laporan Wi-Fi.</p>}</section>}
      {adminTab === "power" && <section className="admin-panel"><h2>Riwayat penggunaan listrik</h2>{powerRecords.map(x=><div className="admin-list-row" key={x.id}><div><strong>{x.residents?.name || "Penghuni"} · {x.appliances?.name || "Peralatan"}</strong><p>{x.appliances?.estimated_watt ?? "—"} W · {x.duration_minutes ?? "—"} menit</p><small>Mulai {formatDate(x.started_at)} · Selesai {formatDate(x.ended_at || x.estimated_end_at)}</small></div><span className={`admin-pill ${x.status === "active" ? "is-active" : ""}`}>{x.status}</span></div>)}{!powerRecords.length && <p className="admin-muted">Belum ada riwayat penggunaan.</p>}</section>}
      {adminTab === "residents" && <section className="admin-panel"><h2>Data penghuni ♡</h2><form className="resident-add-form" onSubmit={saveResident}><input value={editingResident ? editingResident.name : newResidentName} onChange={e=>editingResident?setEditingResident({...editingResident,name:e.target.value}):setNewResidentName(e.target.value)} placeholder="Nama penghuni baru" required/><button type="submit">{editingResident?"Simpan perubahan":"+ Tambah penghuni"}</button>{editingResident && <button type="button" className="admin-secondary" onClick={()=>setEditingResident(null)}>Batal</button>}</form>{adminResidents.map(x=><div className="admin-list-row" key={x.id}><div><strong>{x.name}</strong><p>{x.active?"Penghuni aktif":"Sudah dinonaktifkan"}</p></div><div className="resident-actions"><button onClick={()=>{setEditingResident(x);setNewResidentName("")}}>Edit</button><button className="admin-secondary" onClick={()=>toggleResident(x)}>{x.active?"Nonaktifkan":"Aktifkan"}</button></div></div>)}</section>}
      <button className="admin-refresh" onClick={loadAdminData}>↻ Muat ulang data</button>
    </main>
  )
}

if (page === "admin-login") {
  return (
    
<main className="app admin-login-page">
  <div className="admin-login-card">

    <div className="login-floral-corner top-left">❀</div>
    <div className="login-floral-corner top-right">❀</div>

    <div className="login-lace">
      ✧ ─────── ୨୧ ─────── ✧
    </div>

    <div className="admin-bow">🎀</div>

    <p className="eyebrow">KHUSUS ADMIN</p>

    <h1>Welcome Back</h1>

    <p className="login-subtitle">
      Masuk untuk mengelola Kos Pak Rochim.
    </p>

    <div className="login-divider">
      <span>❀</span>
      <span>♡</span>
      <span>❀</span>
    </div>

    <form onSubmit={handleAdminLogin}>
      <label>Email Admin</label>
      <input
        type="email"
        value={adminEmail}
        onChange={(e) => setAdminEmail(e.target.value)}
        placeholder="Email admin"
        required
      />

      <label>Password</label>
      <input
        type="password"
        value={adminPassword}
        onChange={(e) => setAdminPassword(e.target.value)}
        placeholder="Password"
        required
      />

      <button type="submit" disabled={adminLoading}>
        {adminLoading ? "Memproses..." : "୨୧ Masuk Dashboard"}
      </button>
    </form>

    <button
      className="back-button"
      onClick={() => setPage("home")}
    >
      ← Kembali
    </button>

    <div className="login-bottom-decoration">
      ♡ ───────── ❀ ───────── ♡
    </div>

    <div className="login-floral-corner bottom-left">❀</div>
    <div className="login-floral-corner bottom-right">❀</div>

  </div>
</main>

  );
}
  if (page === "wifi") {
    return (
      <main className="app">
        <div className="ribbon-top">🎀</div>

        <section className="form-page">
          <button
            className="back-button"
            onClick={() => setPage("home")}
          >
            ← Kembali
          </button>

          <div className="form-header">
            <p className="eyebrow">♡ WI-FI ♡</p>

            <h1>
              Lapor Masalah
              <span>Wi-Fi</span>
            </h1>

            <p className="subtitle">
              Ceritakan kendala internet yang sedang
              kamu alami supaya bisa segera dicek.
            </p>
          </div>

          <form className="report-form" onSubmit={handleSubmit}>
            <label>
              Nama penghuni
              <select
  name="name"
  value={form.name}
  onChange={handleChange}
  required
>
  <option value="">Pilih nama kamu</option>

  {residents.map((resident) => (
    <option key={resident.id} value={resident.name}>
      {resident.name}
    </option>
  ))}
</select>
            </label>

            <label>
              Area
              <select
                name="area"
                value={form.area}
                onChange={handleChange}
                required
              >
                <option value="">Pilih area</option>
                <option>Lantai Atas</option>
                <option>Lantai Bawah</option>
              </select>
            </label>

            <label>
              Masalah yang dialami
              <select
                name="issue"
                value={form.issue}
                onChange={handleChange}
                required
              >
                <option value="">Pilih masalah</option>
                <option>Internet lambat</option>
                <option>Tidak bisa internet</option>
                <option>Wi-Fi putus-putus</option>
                <option>Tidak bisa terhubung</option>
                <option>Lainnya</option>
              </select>
            </label>

            <label>
              Keterangan
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Contoh: sejak sekitar jam 7 malam internet sangat lambat..."
                rows="4"
              />
            </label>

            <label>
              Screenshot Speedtest
              <span className="optional">opsional</span>

              <input
                type="file"
                name="screenshot"
                accept="image/*"
                onChange={handleChange}
              />

              <small>
                Kamu bisa lampirkan hasil Speedtest kalau ada.
              </small>
            </label>

            <div className="form-note">
              ♡ Laporan ini hanya dapat dilihat oleh admin.
            </div>

            <button className="submit-button" type="submit">
              Kirim Laporan ♡
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (page === "electricity") {
  const selectedAppliance = appliances.find(
    (item) => String(item.id) === String(powerForm.appliance_id)
  )

  const handlePowerSubmit = async (e) => {
    e.preventDefault()

    if (!powerForm.resident_id || !powerForm.appliance_id) {
      alert("Pilih nama penghuni dan peralatan terlebih dahulu. 💗")
      return
    }

    setPowerLoading(true)

    const { data, error } = await supabase.rpc("start_power_usage_v2", {
  p_resident_id: powerForm.resident_id,
  p_appliance_id: Number(powerForm.appliance_id),
  p_duration_minutes: Number(powerForm.duration),
})

setPowerLoading(false)

if (error) {
  console.error(error)
  alert(error.message || "Gagal memulai penggunaan listrik. Coba lagi ya bestie. ❤️")
  return
}

const result = Array.isArray(data) ? data[0] : data

if (!result?.success) {
  alert(result?.message || "Penggunaan listrik gagal dimulai. ❤️")
  return
}

alert(
  `Sesi listrik berhasil dimulai! ⚡\n\n` +
  `${selectedAppliance.name} — ${powerForm.duration} menit`
)

setPowerForm({
  resident_id: "",
  appliance_id: "",
  duration: "15",
})
  }

  return (
    <main className="page electricity-page">
      <button
        className="back-button"
        onClick={() => setPage("home")}
      >
        ← Kembali
      </button>

      <div className="page-heading">
        <div className="mini-label">⚡ LISTRIK ⚡</div>

        <h1>
          Atur Penggunaan
          <br />
          <span>Listrik</span>
        </h1>

        <p>
          Satu penghuni menggunakan listrik berdaya tinggi
          dalam satu waktu.
        </p>
      </div>

      <section className="form-card">
        <form onSubmit={handlePowerSubmit}>

          <label>Nama penghuni</label>
          <select
            value={powerForm.resident_id}
            onChange={(e) =>
              setPowerForm({
                ...powerForm,
                resident_id: e.target.value,
              })
            }
          >
            <option value="">Pilih nama kamu</option>

            {residents.map((resident) => (
              <option key={resident.id} value={resident.id}>
                {resident.name}
              </option>
            ))}
          </select>

          <label>Peralatan listrik</label>
          <select
            value={powerForm.appliance_id}
            onChange={(e) =>
              setPowerForm({
                ...powerForm,
                appliance_id: e.target.value,
              })
            }
          >
            <option value="">Pilih peralatan</option>

            {appliances.map((appliance) => (
              <option key={appliance.id} value={appliance.id}>
                {appliance.name} — {appliance.estimated_watt} W
              </option>
            ))}
          </select>

          <label>Durasi penggunaan</label>
          <select
            value={powerForm.duration}
            onChange={(e) =>
              setPowerForm({
                ...powerForm,
                duration: e.target.value,
              })
            }
          >
            <option value="15">15 menit</option>
            <option value="30">30 menit</option>
            <option value="45">45 menit</option>
            <option value="60">1 jam</option>
          </select>

          {selectedAppliance && (
            <div className="power-info">
              <strong>{selectedAppliance.name}</strong>
              <span>
                Perkiraan daya: {selectedAppliance.estimated_watt} W
              </span>
            </div>
          )}

          <div className="privacy-note">
            ♡ Hanya satu penghuni yang dapat menggunakan listrik
            berdaya tinggi dalam satu waktu.
          </div>

          <button
            type="submit"
            className="submit-button"
            disabled={powerLoading}
          >
            {powerLoading
              ? "Memproses..."
              : "Mulai Penggunaan ⚡"}
          </button>

        </form>
      </section>

      <p className="page-note">
        Pastikan penggunaan selesai sebelum penghuni lain
        memulai sesi berikutnya. ♡
      </p>
    </main>
  )
}

  return (
    <main className="app">
      <div className="ribbon-top">🎀</div>
<button
  className="admin-top-button"
  onClick={() => setPage("admin-login")}
>
  Admin ↗
</button>
      <section className="hero">
        <p className="eyebrow">✦ SELAMAT DATANG ✦</p>

        <h1>
          Portal Kos
          <span>Pak Rochim</span>
        </h1>

        <p className="subtitle">
          Satu tempat untuk membantu urusan kos
          <br />
          jadi lebih mudah dan tertata.
        </p>

        <div className="bow">୨୧</div>
      </section>

      <section className="menu">
        <button
          className="menu-card wifi-card"
          onClick={() => setPage("wifi")}
        >
          <div className="menu-icon">⌁</div>

          <div className="menu-text">
            <h2>Wi-Fi</h2>
            <p>Laporkan masalah internet</p>
          </div>

          <span className="arrow">›</span>
        </button>

        <button
          className="menu-card electricity-card"
          onClick={() => setPage("electricity")}
        >
         <div className="menu-icon">
  <span className="electricity-icon">⚡︎</span>
</div>
          <div className="menu-text">
            <h2>Listrik</h2>
            <p>Koordinasi penggunaan listrik</p>
          </div>

          <span className="arrow">›</span>
        </button>
      </section>

      <section className="public-power-card">
        <div className="public-power-heading">
          <div>
            <p className="eyebrow">⚡ INFORMASI PENGHUNI</p>
            <h2>Penggunaan Listrik <span>Saat Ini</span></h2>
          </div>
          <span className="live-indicator"><i /> Live</span>
        </div>
        {(() => {
          const sessions = Array.isArray(activePower) ? activePower : []
          const totalWatt = sessions.reduce((sum, item) => {
            const watt = Number(item.estimated_watt ?? item.appliance_watt ?? item.wattage ?? 0)
            return sum + (Number.isFinite(watt) ? watt : 0)
          }, 0)
          const getTime = (value) => value
            ? new Date(value).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
            : "—"
          const getResident = (item) => item.resident_name || item.name || item.residents?.name || "Penghuni kos"
          const getAppliance = (item) => item.appliance_name || item.appliances?.name || item.name_appliance || "Peralatan listrik"
          return (
            <>
              <div className="public-power-summary">
                <strong>{sessions.length} sesi aktif</strong>
                <span>Total daya tercatat: {totalWatt.toLocaleString("id-ID")} W</span>
              </div>
              {sessions.length > 0 ? (
                <div className="public-power-list">
                  {sessions.map((item, index) => (
                    <article className="public-power-item" key={item.id || `${getResident(item)}-${index}`}>
                      <div className="public-power-avatar">⚡</div>
                      <div className="public-power-details">
                        <strong>{getResident(item)}</strong>
                        <span>{getAppliance(item)} · {Number(item.estimated_watt ?? item.appliance_watt ?? item.wattage ?? 0).toLocaleString("id-ID")} W</span>
                        <small>Mulai {getTime(item.started_at)} · Selesai sekitar {getTime(item.estimated_end_at)}</small>
                      </div>
                      <span className="public-power-active">Aktif</span>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="public-power-empty">
                  <span>♡</span>
                  <strong>Belum ada penghuni yang menggunakan listrik.</strong>
                  <small>Daftar ini diperbarui otomatis setiap 15 detik.</small>
                </div>
              )}
              <p className="public-power-footnote">Informasi penggunaan listrik diperbarui otomatis setiap 15 detik.</p>
            </>
          )
        })()}
      </section>

      <section className="info-card">
        <div className="info-bow">🎀</div>

        <h3>Halo, penghuni kos ♡</h3>

        <p>
          Gunakan menu di atas untuk melaporkan
          kendala Wi-Fi atau mengatur penggunaan
          peralatan listrik bersama.
        </p>

        <div className="divider">♡ ───────── ♡</div>

        <small>
          Portal Kos Pak Rochim
        </small>
      </section>
      
      <footer>
        <span>♡</span>
        <span>Dengan tertib, kos jadi nyaman.</span>
        <span>♡</span>
      </footer>
    </main>
  );
}

export default App;