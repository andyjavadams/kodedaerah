// Fungsi pembantu untuk mengambil data agar tidak menulis ulang fetch di setiap fungsi
async function getCSVData() {
    const scriptEl = document.currentScript || document.querySelector('script[src$="script.js"]');
    const scriptUrl = scriptEl && scriptEl.src ? scriptEl.src : window.location.href;
    const csvUrl = new URL('../wilayah.csv', scriptUrl).href;

    try {
        const response = await fetch(csvUrl);
        if (response.ok) {
            const text = await response.text();
            return text.split("\n");
        }
    } catch (err) {
        console.debug("CSV path gagal:", csvUrl, err);
    }

    console.error("CSV path gagal", csvUrl);
    return [];
}

// Tema gelap / terang: simpan di localStorage
const themeToggleText = {
    light: "Mode Gelap",
    dark: "Mode Terang"
};

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const buttons = document.querySelectorAll(".theme-switch");
    buttons.forEach(button => {
        if (button) button.textContent = themeToggleText[theme];
    });
}

function initTheme() {
    const savedTheme = localStorage.getItem("theme") || "light";
    applyTheme(savedTheme);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTheme);
} else {
    initTheme();
}

function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "light" ? "dark" : "light";
    localStorage.setItem("theme", next);
    applyTheme(next);
}

async function geocodePlace(query) {
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
        const response = await fetch(url, {
            headers: {
                'Accept': 'application/json'
            }
        });
        const data = await response.json();
        if (!data || !data.length) return null;
        return {
            lat: data[0].lat,
            lon: data[0].lon,
            display_name: data[0].display_name
        };
    } catch (err) {
        console.error('Geocode error:', err);
        return null;
    }
}

function updateDesaMap(latOrQuery, lonOrLabel, labelOrCoords) {
    const frame = document.getElementById('desa-map');
    const labelEl = document.getElementById('desa-map-label');
    const coordsEl = document.getElementById('desa-coordinates');
    const linkEl = document.getElementById('desa-map-link');
    if (!frame || !labelEl || !coordsEl || !linkEl) return;
    if (typeof lonOrLabel === 'string' && typeof labelOrCoords === 'string') {
        const query = latOrQuery;
        const label = lonOrLabel;
        const coordsText = labelOrCoords;
        frame.src = `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
        labelEl.textContent = `Lokasi: ${label}`;
        coordsEl.textContent = `Koordinat: ${coordsText}`;
        linkEl.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
        return;
    }
    const lat = latOrQuery;
    const lon = lonOrLabel;
    const label = labelOrCoords;
    frame.src = `https://www.google.com/maps?q=${lat},${lon}&z=15&output=embed`;
    labelEl.textContent = `Lokasi: ${label}`;
    coordsEl.textContent = `Koordinat: ${parseFloat(lat).toFixed(6)}, ${parseFloat(lon).toFixed(6)}`;
    linkEl.href = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
}

function getParentCodes(kode) {
    const parts = kode.split('.');
    return {
        desa: kode,
        kec: parts.length >= 3 ? parts.slice(0, 3).join('.') : null,
        kab: parts.length >= 2 ? parts.slice(0, 2).join('.') : null,
        prov: parts.length >= 1 ? parts[0] : null
    };
}

async function findNameByCode(code) {
    if (!code) return null;
    const rows = await getCSVData();
    for (const row of rows) {
        const trimmed = row.trim();
        if (!trimmed) continue;
        const cols = trimmed.includes(',') ? trimmed.split(',') : trimmed.split(';');
        if (cols.length < 2) continue;
        if (cols[0].trim() === code) {
            return cols[1].trim();
        }
    }
    return null;
}

function buildGoogleMapsQuery(desaName, kecName, kabName, provName) {
    const parts = [];
    if (desaName) parts.push(`Desa ${desaName}`);
    if (kecName) parts.push(`Kecamatan ${kecName}`);
    if (kabName) parts.push(kabName);
    if (provName) parts.push(`Provinsi ${provName}`);
    parts.push('Indonesia');
    return parts.filter(Boolean).join(', ');
}

async function showDesaLocation(kode, nama) {
    const parents = getParentCodes(kode);
    const kecName = await findNameByCode(parents.kec);
    const kabName = await findNameByCode(parents.kab);
    const provName = await findNameByCode(parents.prov);
    const query = buildGoogleMapsQuery(nama, kecName, kabName, provName);
    updateDesaMap(query, `${nama}${kecName ? ', ' + kecName : ''}${kabName ? ', ' + kabName : ''}${provName ? ', ' + provName : ''}`, '-');

    const location = await geocodePlace(query);
    const coords = location ? `${parseFloat(location.lat).toFixed(6)}, ${parseFloat(location.lon).toFixed(6)}` : 'tidak ditemukan';
    document.getElementById('desa-coordinates').textContent = `Koordinat: ${coords}`;
}

// 1. Memuat Daftar Provinsi
async function loadProvinsi() {
    const rows = await getCSVData();
    const table = document.getElementById("data");
    table.innerHTML = ""; // Bersihkan tabel

    rows.forEach(row => {
        row = row.trim();
        if (!row) return;

        // Mendukung pemisah koma atau titik koma
        let cols = row.includes(",") ? row.split(",") : row.split(";");
        if (cols.length < 2) return;

        let kode = cols[0].trim();
        let nama = cols[1].trim();

        // Level 1: Provinsi (contoh kode: "32")
        // Bagian di dalam loadProvinsi() pada script.js
        if (kode.split(".").length === 1) {
            let tr = document.createElement("tr");
            tr.innerHTML = `
        <td style="color: #94a3b8; font-family: monospace; font-weight: bold;">${kode}</td>
        <td>
            <a href="../kabkota/?prov=${kode}">
                ${nama}
            </a>
        </td>
    `;
            table.appendChild(tr);
        }
    });
}

// 2. Memuat Kabupaten/Kota berdasarkan Provinsi
async function loadKabKota() {
    const params = new URLSearchParams(window.location.search);
    const prov = params.get("prov"); // Ambil id provinsi dari URL

    if (!prov) return;

    const rows = await getCSVData();
    const table = document.getElementById("data");
    table.innerHTML = "";

    rows.forEach(row => {
        let cols = row.includes(",") ? row.split(",") : row.split(";");
        if (cols.length < 2) return;

        let kode = cols[0].trim();
        let nama = cols[1].trim();

        // Level 2: Kab/Kota (contoh kode: "32.01")
        if (kode.startsWith(prov + ".") && kode.split(".").length === 2) {
            let tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${kode}</td>
                <td><a href="../kecamatan/?kab=${kode}">${nama}</a></td>
            `;
            table.appendChild(tr);
        }
    });
}

// 3. Memuat Kecamatan berdasarkan Kabupaten
async function loadKecamatan() {
    const params = new URLSearchParams(window.location.search);
    const kab = params.get("kab");

    if (!kab) return;

    const rows = await getCSVData();
    const table = document.getElementById("data");
    table.innerHTML = "";

    rows.forEach(row => {
        let cols = row.includes(",") ? row.split(",") : row.split(";");
        if (cols.length < 2) return;

        let kode = cols[0].trim();
        let nama = cols[1].trim();

        // Level 3: Kecamatan (contoh kode: "32.01.01")
        if (kode.startsWith(kab + ".") && kode.split(".").length === 3) {
            let tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${kode}</td>
                <td><a href="../desa/?kec=${kode}">${nama}</a></td>
            `;
            table.appendChild(tr);
        }
    });
}

// 4. Memuat Desa berdasarkan Kecamatan
async function loadDesa() {
    const params = new URLSearchParams(window.location.search);
    const kec = params.get("kec");

    if (!kec) return;

    const rows = await getCSVData();
    const table = document.getElementById("data");
    table.innerHTML = "";

    rows.forEach(row => {
        let cols = row.includes(",") ? row.split(",") : row.split(";");
        if (cols.length < 2) return;

        let kode = cols[0].trim();
        let nama = cols[1].trim();

        // Level 4: Desa (contoh kode: "32.01.01.2001")
        if (kode.startsWith(kec + ".") && kode.split(".").length === 4) {
            let tr = document.createElement("tr");
            tr.classList.add("selectable");
            tr.innerHTML = `
                <td>${kode}</td>
                <td>${nama}</td>
            `;
            tr.addEventListener("click", async () => {
                document.querySelectorAll("tr.selected").forEach(r => r.classList.remove("selected"));
                tr.classList.add("selected");
                await showDesaLocation(kode, nama);
            });
            table.appendChild(tr);
        }
    });
}
// Expose all critical functions to global scope after they're defined
window.toggleTheme = toggleTheme;
window.showDesaLocation = showDesaLocation;
window.loadProvinsi = loadProvinsi;
window.loadKabKota = loadKabKota;
window.loadKecamatan = loadKecamatan;
window.loadDesa = loadDesa;
