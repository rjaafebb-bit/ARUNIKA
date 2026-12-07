
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 5500;

// =====================================
// PENGATURAN SERVER
// =====================================

app.use(express.json({ limit: "100kb" }));

app.get("/", (req, res) => {
    res.redirect("/register-user.html");
});

// Lindungi file database agar tidak dibuka langsung
app.use((req, res, next) => {
    if (req.path.toLowerCase() === "/data.json") {
        return res.status(404).send("File tidak ditemukan.");
    }
    next();
});

app.use(express.static(__dirname));


// =====================================
// DATABASE JSON
// =====================================

const dataFile = path.join(__dirname, "data.json");

function bacaData() {
    if (!fs.existsSync(dataFile)) {
        const dataAwal = {
            pengguna: [],
            konsultasi: [],
            cerita: []
        };

        fs.writeFileSync(dataFile, JSON.stringify(dataAwal, null, 2));
        return dataAwal;
    }

    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));

    if (!Array.isArray(data.pengguna)) data.pengguna = [];
    if (!Array.isArray(data.konsultasi)) data.konsultasi = [];
    if (!Array.isArray(data.cerita)) data.cerita = [];

    return data;
}

function simpanData(data) {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}


// =====================================
// FUNGSI BANTUAN
// =====================================

function buatHash(password, salt) {
    return crypto.scryptSync(password, salt, 64);
}

function bersihkanEmail(email) {
    return String(email || "").trim().toLowerCase();
}

function cariKonselor(nama) {
    return daftarKonselor.find(
        item => item.nama.toLowerCase() === String(nama || "").trim().toLowerCase()
    );
}


// =====================================
// AKUN KONSELOR
// =====================================

const daftarKonselor = [
    {
        nama: "Safira",
        email: "safira@arunika.local",
        password: "Safira123!"
    },
    {
        nama: "Citra",
        email: "citra@arunika.local",
        password: "Citra123!"
    },
    {
        nama: "Yuni",
        email: "yuni@arunika.local",
        password: "Yuni123!"
    }
].map(konselor => {
    const salt = crypto.randomBytes(16).toString("hex");

    return {
        nama: konselor.nama,
        email: konselor.email,
        salt,
        passwordHash: buatHash(konselor.password, salt).toString("hex")
    };
});


// =====================================
// LOGIN KONSELOR
// =====================================

app.post("/api/login-dokter", (req, res) => {
    try {
        const email = bersihkanEmail(req.body.email);
        const password = req.body.password;

        if (!email || typeof password !== "string" || !password) {
            return res.status(400).json({
                pesan: "Email dan password wajib diisi."
            });
        }

        const konselor = daftarKonselor.find(
            item => item.email === email
        );

        if (!konselor) {
            return res.status(401).json({
                pesan: "Email atau password salah."
            });
        }

        const hashMasuk = buatHash(password, konselor.salt);
        const hashAsli = Buffer.from(konselor.passwordHash, "hex");

        if (
            hashMasuk.length !== hashAsli.length ||
            !crypto.timingSafeEqual(hashMasuk, hashAsli)
        ) {
            return res.status(401).json({
                pesan: "Email atau password salah."
            });
        }

        res.json({
            pesan: "Login konselor berhasil.",
            konselor: {
                nama: konselor.nama,
                email: konselor.email
            }
        });

    } catch (error) {
        console.error("Kesalahan login konselor:", error);

        res.status(500).json({
            pesan: "Terjadi kesalahan pada server."
        });
    }
});


// =====================================
// PENDAFTARAN PENGGUNA
// =====================================

app.post("/api/register-user", (req, res) => {
    try {
        const { nama, email, password } = req.body;

        if (
            typeof nama !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                pesan: "Data pendaftaran tidak valid."
            });
        }

        const namaBersih = nama.trim();
        const emailBersih = bersihkanEmail(email);

        if (!namaBersih || !emailBersih || !password) {
            return res.status(400).json({
                pesan: "Semua kolom wajib diisi."
            });
        }

        if (namaBersih.length < 2 || namaBersih.length > 80) {
            return res.status(400).json({
                pesan: "Nama harus terdiri dari 2 sampai 80 karakter."
            });
        }

        if (password.length < 8 || password.length > 200) {
            return res.status(400).json({
                pesan: "Password harus terdiri dari 8 sampai 200 karakter."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailBersih)) {
            return res.status(400).json({
                pesan: "Format email tidak valid."
            });
        }

        const data = bacaData();

        const sudahAda = data.pengguna.some(
            user => user.email === emailBersih
        );

        if (sudahAda) {
            return res.status(409).json({
                pesan: "Email sudah terdaftar. Silakan login."
            });
        }

        const salt = crypto.randomBytes(16).toString("hex");
        const passwordHash = buatHash(password, salt).toString("hex");

        const penggunaBaru = {
            id: Date.now(),
            nama: namaBersih,
            email: emailBersih,
            salt,
            passwordHash,
            tanggalDaftar: new Date().toISOString()
        };

        data.pengguna.push(penggunaBaru);
        simpanData(data);

        res.status(201).json({
            pesan: "Pendaftaran berhasil! Silakan login.",
            pengguna: {
                id: penggunaBaru.id,
                nama: penggunaBaru.nama,
                email: penggunaBaru.email
            }
        });

    } catch (error) {
        console.error("Kesalahan pendaftaran:", error);

        res.status(500).json({
            pesan: "Terjadi kesalahan pada server."
        });
    }
});


// =====================================
// LOGIN PENGGUNA
// =====================================

app.post("/api/login-user", (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                pesan: "Email dan password wajib diisi."
            });
        }

        const emailBersih = bersihkanEmail(email);
        const data = bacaData();

        const pengguna = data.pengguna.find(
            user => user.email === emailBersih
        );

        if (!pengguna || !pengguna.salt || !pengguna.passwordHash) {
            return res.status(401).json({
                pesan: "Email atau password salah."
            });
        }

        const hashMasuk = buatHash(password, pengguna.salt);
        const hashAsli = Buffer.from(pengguna.passwordHash, "hex");

        if (
            hashMasuk.length !== hashAsli.length ||
            !crypto.timingSafeEqual(hashMasuk, hashAsli)
        ) {
            return res.status(401).json({
                pesan: "Email atau password salah."
            });
        }

        res.json({
            pesan: "Login berhasil!",
            pengguna: {
                id: pengguna.id,
                nama: pengguna.nama,
                email: pengguna.email
            }
        });

    } catch (error) {
        console.error("Kesalahan login:", error);

        res.status(500).json({
            pesan: "Terjadi kesalahan pada server."
        });
    }
});


// =====================================
// FITUR KONSULTASI
// =====================================

// Mengambil konsultasi.
// Jika nama konselor dikirim, hanya konsultasi milik konselor itu yang dikirim.
app.get("/api/konsultasi", (req, res) => {
    try {
        const data = bacaData();
        const namaKonselor = String(req.query.konselor || "").trim();

        if (namaKonselor && !cariKonselor(namaKonselor)) {
            return res.status(400).json({
                pesan: "Nama konselor tidak valid."
            });
        }

        const hasil = namaKonselor
            ? data.konsultasi.filter(
                item => item.konselor === namaKonselor
            )
            : data.konsultasi;

        res.json(hasil);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal mengambil data konsultasi."
        });
    }
});


// Menambahkan konsultasi
app.post("/api/konsultasi", (req, res) => {
    try {
        const {
            nama,
            email,
            konselor,
            tanggal,
            metode
        } = req.body;

        if (
            typeof nama !== "string" ||
            typeof email !== "string" ||
            typeof konselor !== "string" ||
            typeof tanggal !== "string" ||
            typeof metode !== "string" ||
            !nama.trim() ||
            !email.trim() ||
            !tanggal.trim() ||
            !metode.trim()
        ) {
            return res.status(400).json({
                pesan: "Semua data harus diisi."
            });
        }

        const konselorTerpilih = cariKonselor(konselor);

        if (!konselorTerpilih) {
            return res.status(400).json({
                pesan: "Konselor yang dipilih tidak tersedia."
            });
        }

        const data = bacaData();

        const emailBersih = bersihkanEmail(email);
        const pengguna = data.pengguna.find(
            user => user.email === emailBersih
        );

        if (!pengguna) {
            return res.status(404).json({
                pesan: "Akun pengguna tidak ditemukan."
            });
        }

        const konsultasiBaru = {
            id: Date.now(),
            nama: nama.trim(),
            email: emailBersih,
            konselor: konselorTerpilih.nama,
            tanggal: tanggal.trim(),
            metode: metode.trim(),
            status: "Menunggu",
            tanggalDibuat: new Date().toISOString()
        };

        data.konsultasi.push(konsultasiBaru);
        simpanData(data);

        res.status(201).json({
            pesan: "Permintaan konsultasi berhasil dikirim.",
            data: konsultasiBaru
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal menyimpan konsultasi."
        });
    }
});


// Mengubah status konsultasi
app.patch("/api/konsultasi/:id", (req, res) => {
    try {
        const data = bacaData();

        const konsultasi = data.konsultasi.find(
            item => item.id === Number(req.params.id)
        );

        if (!konsultasi) {
            return res.status(404).json({
                pesan: "Data konsultasi tidak ditemukan."
            });
        }

        const { status, namaKonselor } = req.body;

        if (
            !["Dikonfirmasi", "Ditolak", "Selesai"].includes(status)
        ) {
            return res.status(400).json({
                pesan: "Status tidak valid."
            });
        }

        if (
            namaKonselor &&
            konsultasi.konselor !== String(namaKonselor).trim()
        ) {
            return res.status(403).json({
                pesan: "Konsultasi ini bukan milik konselor tersebut."
            });
        }

        konsultasi.status = status;
        simpanData(data);

        res.json({
            pesan: "Status berhasil diperbarui.",
            data: konsultasi
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal memperbarui status konsultasi."
        });
    }
});


// =====================================
// FITUR RUANG CERITA
// =====================================

// Mengambil cerita.
// Konselor dapat melihat cerita yang belum diambil dan cerita miliknya.
app.get("/api/cerita", (req, res) => {
    try {
        const data = bacaData();
        const namaKonselor = String(req.query.konselor || "").trim();

        if (namaKonselor && !cariKonselor(namaKonselor)) {
            return res.status(400).json({
                pesan: "Nama konselor tidak valid."
            });
        }

        let hasil = data.cerita;

        if (namaKonselor) {
            hasil = data.cerita.filter(item =>
                item.status === "Menunggu" ||
                item.konselorPenanggungJawab === namaKonselor
            );
        }

        res.json(hasil);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal mengambil data cerita."
        });
    }
});


// =====================================
// MENGIRIM CERITA DARI PENGGUNA
// =====================================

app.post("/api/cerita", (req, res) => {
    try {
        const {
            nama,
            emailPengguna,
            anonim,
            kategori,
            cerita
        } = req.body;

        const emailBersih = bersihkanEmail(emailPengguna);

        if (
            typeof kategori !== "string" ||
            typeof cerita !== "string" ||
            !kategori.trim() ||
            !cerita.trim()
        ) {
            return res.status(400).json({
                pesan: "Kategori dan isi cerita wajib diisi."
            });
        }

        if (
            !anonim &&
            (typeof nama !== "string" || !nama.trim())
        ) {
            return res.status(400).json({
                pesan: "Nama wajib diisi atau pilih opsi anonim."
            });
        }

        if (!emailBersih) {
            return res.status(400).json({
                pesan: "Identitas akun tidak ditemukan. Silakan login kembali."
            });
        }

        const data = bacaData();

        const pengguna = data.pengguna.find(
            user => user.email === emailBersih
        );

        if (!pengguna) {
            return res.status(404).json({
                pesan: "Akun pengguna tidak ditemukan."
            });
        }

        const waktuSekarang = new Date().toISOString();

        const ceritaBaru = {
            id: Date.now(),
            nama: anonim ? "Anonim" : nama.trim(),
            emailPengguna: emailBersih,
            anonim: Boolean(anonim),
            kategori: kategori.trim(),
            cerita: cerita.trim(),
            status: "Menunggu",
            konselorPenanggungJawab: null,
            balasan: null,
            namaKonselor: null,
            tanggalBalasan: null,
            tanggalDibuat: waktuSekarang,
            createdAt: waktuSekarang
        };

        data.cerita.push(ceritaBaru);
        simpanData(data);

        res.status(201).json({
            pesan: "Cerita berhasil dikirim. Konselor akan meninjau ceritamu.",
            data: ceritaBaru
        });

    } catch (error) {
        console.error("Kesalahan mengirim cerita:", error);

        res.status(500).json({
            pesan: "Gagal menyimpan cerita."
        });
    }
});


// =====================================
// MENGAMBIL CERITA MILIK PENGGUNA
// =====================================

app.get("/api/cerita/pengguna", (req, res) => {
    try {
        const email = bersihkanEmail(req.query.email);

        if (!email) {
            return res.status(400).json({
                pesan: "Email pengguna tidak ditemukan."
            });
        }

        const data = bacaData();

        const pengguna = data.pengguna.find(
            user => user.email === email
        );

        if (!pengguna) {
            return res.status(404).json({
                pesan: "Akun pengguna tidak ditemukan."
            });
        }

        const ceritaPengguna = data.cerita
            .filter(item => item.emailPengguna === email)
            .map(item => {
                const { emailPengguna, ...dataCerita } = item;
                return dataCerita;
            });

        res.json({
            pesan: "Data cerita berhasil diambil.",
            cerita: ceritaPengguna
        });

    } catch (error) {
        console.error("Kesalahan mengambil cerita pengguna:", error);

        res.status(500).json({
            pesan: "Gagal mengambil cerita pengguna."
        });
    }
});


// =====================================
// KONSELOR MENGAMBIL CERITA
// =====================================

app.patch("/api/cerita/:id/ambil", (req, res) => {
    try {
        const { namaKonselor } = req.body;
        const konselor = cariKonselor(namaKonselor);

        if (!konselor) {
            return res.status(400).json({
                pesan: "Nama konselor tidak valid."
            });
        }

        const data = bacaData();

        const cerita = data.cerita.find(
            item => item.id === Number(req.params.id)
        );

        if (!cerita) {
            return res.status(404).json({
                pesan: "Cerita tidak ditemukan."
            });
        }

        if (cerita.status !== "Menunggu") {
            return res.status(409).json({
                pesan: "Cerita sudah diambil atau sedang ditangani."
            });
        }

        cerita.status = "Sedang Ditangani";
        cerita.konselorPenanggungJawab = konselor.nama;
        cerita.tanggalDiambil = new Date().toISOString();

        simpanData(data);

        res.json({
            pesan: "Cerita berhasil diambil.",
            data: cerita
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal mengambil cerita."
        });
    }
});


// =====================================
// KONSELOR MEMBERIKAN BALASAN
// =====================================

app.patch("/api/cerita/:id/balas", (req, res) => {
    try {
        const { namaKonselor, balasan } = req.body;
        const konselor = cariKonselor(namaKonselor);

        if (
            !konselor ||
            typeof balasan !== "string" ||
            !balasan.trim()
        ) {
            return res.status(400).json({
                pesan: "Nama konselor dan isi balasan wajib diisi."
            });
        }

        if (balasan.trim().length > 5000) {
            return res.status(400).json({
                pesan: "Balasan maksimal 5.000 karakter."
            });
        }

        const data = bacaData();

        const cerita = data.cerita.find(
            item => item.id === Number(req.params.id)
        );

        if (!cerita) {
            return res.status(404).json({
                pesan: "Cerita tidak ditemukan."
            });
        }

        if (cerita.status !== "Sedang Ditangani") {
            return res.status(400).json({
                pesan: "Ambil cerita terlebih dahulu sebelum membalas."
            });
        }

        if (cerita.konselorPenanggungJawab !== konselor.nama) {
            return res.status(403).json({
                pesan: "Cerita ini ditangani oleh konselor lain."
            });
        }

        if (cerita.balasan && cerita.balasan.trim()) {
            return res.status(409).json({
                pesan: "Cerita ini sudah mendapatkan balasan."
            });
        }

        cerita.balasan = balasan.trim();
        cerita.namaKonselor = konselor.nama;
        cerita.tanggalBalasan = new Date().toISOString();

        simpanData(data);

        res.json({
            pesan: "Balasan berhasil dikirim kepada pengguna.",
            data: cerita
        });

    } catch (error) {
        console.error("Kesalahan mengirim balasan:", error);

        res.status(500).json({
            pesan: "Gagal mengirim balasan."
        });
    }
});


// =====================================
// KONSELOR MENYELESAIKAN CERITA
// =====================================

app.patch("/api/cerita/:id/selesai", (req, res) => {
    try {
        const { namaKonselor } = req.body;
        const konselor = cariKonselor(namaKonselor);

        if (!konselor) {
            return res.status(400).json({
                pesan: "Nama konselor tidak valid."
            });
        }

        const data = bacaData();

        const cerita = data.cerita.find(
            item => item.id === Number(req.params.id)
        );

        if (!cerita) {
            return res.status(404).json({
                pesan: "Cerita tidak ditemukan."
            });
        }

        if (cerita.konselorPenanggungJawab !== konselor.nama) {
            return res.status(403).json({
                pesan: "Cerita ini bukan tanggung jawab konselor tersebut."
            });
        }

        if (cerita.status !== "Sedang Ditangani") {
            return res.status(400).json({
                pesan: "Cerita belum sedang ditangani."
            });
        }

        cerita.status = "Selesai";
        cerita.tanggalSelesai = new Date().toISOString();

        simpanData(data);

        res.json({
            pesan: "Penanganan cerita selesai.",
            data: cerita
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            pesan: "Gagal menyelesaikan cerita."
        });
    }
});


// =====================================
// MENJALANKAN SERVER
// =====================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("=================================");
    console.log("ARUNIKA BERHASIL DIJALANKAN");
    console.log("Halaman awal: Pendaftaran");
    console.log("Alamat: http://localhost:" + PORT);
    console.log("Akun konselor: Safira, Citra, Yuni");
    console.log("=================================");
});
