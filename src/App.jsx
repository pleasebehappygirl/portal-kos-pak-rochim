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

  const resident = residents.find(
    (resident) => resident.name === form.name
  );

  if (!resident) {
    alert("Nama penghuni tidak ditemukan. Silakan pilih kembali. 💗");
    return;
  }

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
    alert("Screenshot Speedtest gagal diupload. Coba lagi ya bestie. 💗");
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
  });

  if (error) {
    console.error(error);
    alert("Laporan gagal dikirim. Coba lagi ya bestie. 😭");
    return;
  }

  alert(
    `Laporan Wi-Fi dari ${form.name} berhasil dikirim. 💗\n\nTerima kasih sudah melapor!`
  );

  setForm({
    name: "",
    area: "",
    issue: "",
    description: "",
    screenshot: null,
  });

  setPage("home");
};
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