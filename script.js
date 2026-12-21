/* =========================================
   1. GEOSERVER CONFIGURATION
========================================= */

const GEOSERVER_URL = 'http://localhost/geoserver';
const WORKSPACE = 'pgweb';

const WFS_URL = `${GEOSERVER_URL}/${WORKSPACE}/ows`;
const WMS_URL = `${GEOSERVER_URL}/${WORKSPACE}/wms`;

const LAYERS = {
    kecamatan: 'pgweb:administrasi_kecamatan_skh',
    jalan: 'pgweb:jaringan_jalan',
    wisata: 'pgweb:objek_wisata',
    penginapan: 'pgweb:penginapan_new',
    rute: 'pgweb:rute_jarak'
};

const MAP_CENTER = [-7.68, 110.83];
const MAP_ZOOM = 11;
const ITEMS_PER_PAGE = 10;


/* =========================================
   2. GLOBAL VARIABLES
========================================= */

let map = null;

let wisataData = [];
let accommodationData = [];
let routeData = [];

let wisataMarkers = new Map();
let accommodationMarkers = new Map();

let routeLayer = null;

let selectedAccommodationId = null;
let currentDestinationId = null;
let currentFilter = 'Semua';

let exploreInitialized = false;
let exploreLoading = false;

let currentDataTable = 'wisata';
let currentDataPage = 1;

let dataCache = {
    wisata: [],
    penginapan: []
};

let dataLoaded = false;
let dataLoading = false;


/* =========================================
   3. DOM ELEMENTS
========================================= */

const destinationSelect = document.getElementById('destinationSelect');

const accommodationList = document.getElementById('accommodationList');
const resultSubtitle = document.getElementById('resultSubtitle');
const resultCount = document.getElementById('resultCount');

const dataSearch = document.getElementById('dataSearch');
const dataTableHead = document.getElementById('dataTableHead');
const dataTableBody = document.getElementById('dataTableBody');

const dataTableTitle = document.getElementById('dataTableTitle');
const dataTableDescription = document.getElementById('dataTableDescription');
const dataTableCount = document.getElementById('dataTableCount');

const paginationInfo = document.getElementById('paginationInfo');
const paginationControls = document.getElementById('paginationControls');


/* =========================================
   4. HELPER FUNCTIONS
========================================= */

function escapeHTML(value) {
    if (value === null || value === undefined || value === '') {
        return '-';
    }

    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}


// Membaca atribut dengan toleransi perbedaan
// huruf besar-kecil dan nama field.

function getProperty(feature, ...names) {
    const properties = feature?.properties || feature || {};
    const keys = Object.keys(properties);

    for (const name of names) {
        const normalizedName = name.toLowerCase().replace(/_/g, '');

        const matchedKey = keys.find(key => {
            return key.toLowerCase().replace(/_/g, '') === normalizedName;
        });

        if (
            matchedKey &&
            properties[matchedKey] !== null &&
            properties[matchedKey] !== undefined &&
            properties[matchedKey] !== ''
        ) {
            return properties[matchedKey];
        }
    }

    return null;
}


function getFeatureId(feature) {
    return getProperty(feature, 'ogc_fid', 'no', 'id');
}


// Mengambil koordinat dari geometry.
// Jika geometry tidak tersedia, gunakan field latitude dan longitude.

function getFeatureCoordinates(feature) {
    if (feature?.geometry?.type === 'Point') {
        const coordinates = feature.geometry.coordinates;

        if (coordinates && coordinates.length >= 2) {
            const longitude = Number(coordinates[0]);
            const latitude = Number(coordinates[1]);

            if (
                Number.isFinite(latitude) &&
                Number.isFinite(longitude)
            ) {
                return [latitude, longitude];
            }
        }
    }

    const latitude = Number(
        getProperty(feature, 'latitude', 'lat')
    );

    const longitude = Number(
        getProperty(feature, 'longitude', 'long', 'lon')
    );

    if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude !== 0 &&
        longitude !== 0
    ) {
        return [latitude, longitude];
    }

    return null;
}


function formatDistance(distance) {
    if (
        distance === null ||
        distance === undefined ||
        distance === ''
    ) {
        return '-';
    }

    const value = Number(distance);

    if (!Number.isFinite(value)) {
        return '-';
    }

    return `${(value / 1000).toFixed(2)} km`;
}


function getCategoryLabel(category) {
    if (!category) return 'Tidak tersedia';

    const value = String(category).trim().toLowerCase();

    if (value.includes('dekat')) return 'Dekat';
    if (value.includes('sedang')) return 'Sedang';
    if (value.includes('jauh')) return 'Jauh';

    return 'Tidak tersedia';
}


function getCategoryClass(category) {
    const label = getCategoryLabel(category);

    if (label === 'Dekat') return 'dekat';
    if (label === 'Sedang') return 'sedang';
    if (label === 'Jauh') return 'jauh';

    return '';
}


function showAccommodationMessage(
    message,
    className = 'table-empty'
) {
    if (!accommodationList) return;

    accommodationList.innerHTML = `
        <tr>
            <td colspan="5" class="${className}">
                ${message}
            </td>
        </tr>
    `;
}


/* =========================================
   5. WFS REQUEST
========================================= */

async function getWFSData(typeName, options = {}) {
    const params = new URLSearchParams({
        service: 'WFS',
        version: '1.0.0',
        request: 'GetFeature',
        typeName,
        outputFormat: 'application/json',
        srsName: 'EPSG:4326'
    });

    if (options.cqlFilter) {
        params.set('CQL_FILTER', options.cqlFilter);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
        const response = await fetch(
            `${WFS_URL}?${params.toString()}`,
            { signal: controller.signal }
        );

        if (!response.ok) {
            throw new Error(`GeoServer error: ${response.status}`);
        }

        const result = await response.json();

        if (result.type !== 'FeatureCollection') {
            throw new Error(
                'Respons GeoServer bukan GeoJSON FeatureCollection.'
            );
        }

        return result.features || [];

    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error(
                'Permintaan data GeoServer melewati batas waktu.'
            );
        }

        throw error;

    } finally {
        clearTimeout(timeout);
    }
}


/* =========================================
   6. NAVIGATION
========================================= */

function showPage(pageName) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });

    const targetPage = document.getElementById(`${pageName}Page`);

    if (!targetPage) return;

    targetPage.classList.add('active');

    document.querySelectorAll('.nav-link[data-page]').forEach(link => {
        link.classList.toggle(
            'active',
            link.dataset.page === pageName
        );
    });

    window.scrollTo({
        top: 0,
        behavior: 'smooth'
    });

    if (pageName === 'explore') {
        initializeExplore();

        setTimeout(() => {
            if (map) map.invalidateSize();
        }, 200);
    }

    if (pageName === 'data') {
        loadDataPage();
    }
}


document.querySelectorAll('[data-page]').forEach(element => {
    element.addEventListener('click', event => {
        event.preventDefault();
        showPage(element.dataset.page);
    });
});


document.querySelectorAll('[data-scroll]').forEach(element => {
    element.addEventListener('click', event => {
        event.preventDefault();

        const targetId = element.dataset.scroll;

        showPage('home');

        setTimeout(() => {
            document.getElementById(targetId)?.scrollIntoView({
                behavior: 'smooth'
            });
        }, 150);
    });
});


/* =========================================
   7. INITIALIZE MAP
========================================= */

function initializeMap() {
    if (map) {
        setTimeout(() => map.invalidateSize(), 150);
        return;
    }

    // BASEMAP OPENSTREETMAP

    const osmLayer = L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19
        }
    );

    // BASEMAP IMAGERY

    const imageryLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
            attribution: 'Tiles &copy; Esri',
            maxZoom: 19
        }
    );

    // INITIALIZE LEAFLET

    map = L.map('map', {
        center: MAP_CENTER,
        zoom: MAP_ZOOM,
        layers: [osmLayer]
    });

    // BATAS KECAMATAN

    const kecamatanLayer = L.tileLayer.wms(WMS_URL, {
        layers: LAYERS.kecamatan,
        format: 'image/png',
        transparent: true,
        version: '1.1.0',
        opacity: 0.45
    }).addTo(map);

    // JARINGAN JALAN

    const jalanLayer = L.tileLayer.wms(WMS_URL, {
        layers: LAYERS.jalan,
        format: 'image/png',
        transparent: true,
        version: '1.1.0',
        opacity: 0.65
    }).addTo(map);

    // BASEMAP OPTIONS

    const baseMaps = {
        'OpenStreetMap': osmLayer,
        'Imagery (Satelit)': imageryLayer
    };

    // OVERLAY OPTIONS

    const overlays = {
        'Batas Kecamatan': kecamatanLayer,
        'Jaringan Jalan': jalanLayer
    };

    L.control.layers(
        baseMaps,
        overlays,
        {
            collapsed: false,
            position: 'topright'
        }
    ).addTo(map);

    // SCALE CONTROL

    L.control.scale({
        imperial: false,
        metric: true
    }).addTo(map);

    // FULLSCREEN CONTROL

    if (L.control.fullscreen) {
        L.control.fullscreen({
            position: 'topleft'
        }).addTo(map);
    }

    // ROUTE LAYER

    routeLayer = L.geoJSON(null, {
        style: {
            color: '#D49A42',
            weight: 4,
            opacity: 0.9
        }
    }).addTo(map);
}


/* =========================================
   8. INITIALIZE EXPLORE
========================================= */

async function initializeExplore() {
    initializeMap();

    if (exploreInitialized || exploreLoading) return;

    exploreLoading = true;

    showAccommodationMessage(
        'Memuat data objek wisata dan penginapan...',
        'table-loading'
    );

    try {
        // Memuat data wisata dan penginapan bersamaan.

        const [wisata, penginapan] = await Promise.all([
            getWFSData(LAYERS.wisata),
            getWFSData(LAYERS.penginapan)
        ]);

        wisataData = wisata;
        accommodationData = penginapan;

        // Mengisi dropdown destinasi.

        renderDestinationOptions();

        // LANGSUNG MENAMPILKAN SEMUA TITIK WISATA.

        renderWisataMarkers();

        // LANGSUNG MENAMPILKAN SEMUA TITIK PENGINAPAN.

        renderAccommodationMarkers();

        // Tampilan awal tabel.

        showAccommodationMessage(
            'Pilih destinasi wisata untuk melihat informasi aksesibilitas penginapan.'
        );

        resultSubtitle.textContent =
            'Pilih destinasi untuk melihat hasil.';

        resultCount.textContent = '0';

        exploreInitialized = true;

        console.log('Data wisata:', wisataData.length);
        console.log('Data penginapan:', accommodationData.length);

        console.log(
            'Marker wisata:',
            wisataMarkers.size
        );

        console.log(
            'Marker penginapan:',
            accommodationMarkers.size
        );

    } catch (error) {
        console.error('Gagal memuat data peta:', error);

        showAccommodationMessage(
            'Data gagal dimuat. Periksa koneksi GeoServer.'
        );

        exploreInitialized = false;

    } finally {
        exploreLoading = false;
    }
}


/* =========================================
   9. DESTINATION OPTIONS
========================================= */

function renderDestinationOptions() {
    if (!destinationSelect) return;

    destinationSelect.innerHTML = `
        <option value="">Pilih objek wisata...</option>
    `;

    const sortedData = [...wisataData].sort((a, b) => {
        const nameA = String(getProperty(a, 'namobj') || '');
        const nameB = String(getProperty(b, 'namobj') || '');

        return nameA.localeCompare(nameB, 'id');
    });

    sortedData.forEach(feature => {
        const id = getFeatureId(feature);
        const name = getProperty(feature, 'namobj');

        if (id === null || !name) return;

        const option = document.createElement('option');

        option.value = id;
        option.textContent = name;

        destinationSelect.appendChild(option);
    });
}


// Dropdown hanya mengarahkan peta ke titik wisata
// dan membuka popup. Marker wisata lainnya tetap terlihat.

if (destinationSelect) {
    destinationSelect.addEventListener('change', async () => {
        const destinationId = destinationSelect.value;

        currentDestinationId = destinationId || null;

        selectedAccommodationId = null;

        clearSelectedRoute();

        if (!destinationId) {
            routeData = [];

            // Semua marker tetap ditampilkan.

            renderWisataMarkers();
            renderAccommodationMarkers();

            showAccommodationMessage(
                'Pilih destinasi wisata untuk menampilkan alternatif penginapan.'
            );

            resultSubtitle.textContent =
                'Pilih destinasi untuk melihat hasil.';

            resultCount.textContent = '0';

            return;
        }

        // Cari marker wisata yang dipilih.

        const destinationMarker = wisataMarkers.get(
            String(destinationId)
        );

        // Buka popup dan arahkan peta terlebih dahulu,
        // tanpa menunggu data rute selesai dimuat.

        if (destinationMarker) {
            map.flyTo(destinationMarker.getLatLng(), 14, {
                animate: true,
                duration: 1
            });

            setTimeout(() => {
                destinationMarker.openPopup();
            }, 500);
        }

        // Setelah itu, muat data aksesibilitas.

        await loadDestinationRoutes(destinationId);
    });
}


/* =========================================
   10. WISATA MARKERS
========================================= */

function renderWisataMarkers() {
    // Hapus marker lama sebelum menggambar ulang.

    wisataMarkers.forEach(marker => {
        map.removeLayer(marker);
    });

    wisataMarkers.clear();

    wisataData.forEach(feature => {
        const coordinates = getFeatureCoordinates(feature);

        if (!coordinates) {
            console.warn(
                'Koordinat wisata tidak ditemukan:',
                feature.properties
            );

            return;
        }

        const id = getFeatureId(feature);
        const name = getProperty(feature, 'namobj');
        const address = getProperty(feature, 'alamat');
        const district = getProperty(feature, 'wadmkc');

        const marker = L.circleMarker(coordinates, {
            radius: 7,
            color: '#FFFFFF',
            weight: 2,
            fillColor: '#C77B55',
            fillOpacity: 1
        }).addTo(map);

        marker.bindPopup(`
            <div class="popup-title">
                ${escapeHTML(name)}
            </div>

            <div class="popup-info">
                ${escapeHTML(address)}<br>
                Kecamatan: ${escapeHTML(district)}
            </div>
        `);

        wisataMarkers.set(String(id), marker);
    });
}


/* =========================================
   11. LOAD ROUTES BY DESTINATION
========================================= */

async function loadDestinationRoutes(destinationId) {
    showAccommodationMessage(
        'Memuat alternatif penginapan...',
        'table-loading'
    );

    resultSubtitle.textContent =
        'Sedang mengambil data aksesibilitas...';

    resultCount.textContent = '...';

    clearSelectedRoute();

    try {
        // Mengambil rute berdasarkan destinasi.

        routeData = await getWFSData(LAYERS.rute, {
            cqlFilter: `destinatio=${destinationId}`
        });

        const destination = wisataData.find(feature => {
            return String(getFeatureId(feature)) === String(destinationId);
        });

        const destinationName = destination
            ? getProperty(destination, 'namobj')
            : 'Destinasi terpilih';

        resultSubtitle.textContent =
            `Alternatif penginapan dari ${destinationName}.`;

        // Menampilkan hasil aksesibilitas pada tabel.

        renderAccommodationResults();

        // PENTING:
        // Seluruh marker wisata dan penginapan tetap ditampilkan.
        // Tidak ada marker yang dihapus ketika dropdown dipilih.

        renderAccommodationMarkers();

        console.log('Jumlah rute:', routeData.length);

        if (routeData.length > 0) {
            console.log(
                'Atribut layer rute:',
                Object.keys(routeData[0].properties || {})
            );
        }

    } catch (error) {
        console.error('Gagal memuat data rute:', error);

        showAccommodationMessage(
            'Data aksesibilitas gagal dimuat. Periksa koneksi GeoServer.'
        );

        resultSubtitle.textContent =
            'Terjadi kesalahan saat memuat data.';

        resultCount.textContent = '0';

        // Marker tetap ditampilkan meskipun rute gagal dimuat.

        renderWisataMarkers();
        renderAccommodationMarkers();
    }
}


/* =========================================
   12. JOIN ROUTE AND ACCOMMODATION
========================================= */

function getAccommodationResults() {
    const accommodationMap = new Map();

    accommodationData.forEach(feature => {
        const id = getProperty(feature, 'no', 'ogc_fid', 'id');

        if (id !== null) {
            accommodationMap.set(String(id), feature);
        }
    });

    const results = [];

    routeData.forEach(route => {
        const accommodationId = getProperty(route, 'origin_id');

        const accommodation = accommodationMap.get(
            String(accommodationId)
        );

        if (!accommodation) return;

        const rawDistance = getProperty(
            route,
            'total_cost',
            'total_cos'
        );

        const rawCategory = getProperty(
            route,
            'kls_jarak',
            'kelas_jarak'
        );

        if (
            rawDistance === null ||
            rawDistance === undefined ||
            rawDistance === ''
        ) {
            return;
        }

        const distance = Number(rawDistance);

        if (!Number.isFinite(distance) || distance <= 0) {
            return;
        }

        results.push({
            id: accommodationId,
            accommodation,
            route,
            totalCost: distance,
            category: rawCategory
        });
    });

    return results;
}


/* =========================================
   13. FILTER ACCOMMODATION
========================================= */

function getFilteredAccommodations() {
    let results = getAccommodationResults();

    if (currentFilter !== 'Semua') {
        results = results.filter(item => {
            return getCategoryLabel(item.category) === currentFilter;
        });
    }

    return results.sort((a, b) => {
        return a.totalCost - b.totalCost;
    });
}


/* =========================================
   14. RENDER ACCOMMODATION TABLE
========================================= */

function renderAccommodationResults() {
    const results = getFilteredAccommodations();

    resultCount.textContent = results.length;

    if (results.length === 0) {
        showAccommodationMessage(
            currentFilter === 'Semua'
                ? 'Tidak ditemukan penginapan dengan data jarak yang valid untuk destinasi ini.'
                : `Tidak ditemukan penginapan dengan kategori jarak ${currentFilter.toLowerCase()}.`
        );

        return;
    }

    accommodationList.innerHTML = results.map((item, index) => {
        const name = getProperty(
            item.accommodation,
            'nama_hotel',
            'namobj',
            'nama_penginapan'
        );

        const address = getProperty(
            item.accommodation,
            'alamat'
        );

        const category = getCategoryLabel(item.category);
        const categoryClass = getCategoryClass(item.category);

        const selectedClass =
            String(selectedAccommodationId) === String(item.id)
                ? 'selected'
                : '';

        return `
            <tr
                data-accommodation-id="${escapeHTML(item.id)}"
                class="${selectedClass}"
                tabindex="0"
                role="button"
            >
                <td class="table-number">${index + 1}</td>

                <td class="table-name">
                    ${escapeHTML(name)}
                </td>

                <td class="table-address">
                    ${escapeHTML(address)}
                </td>

                <td class="table-category">
                    <span class="distance-badge ${categoryClass}">
                        ${escapeHTML(category)}
                    </span>
                </td>

                <td class="table-distance">
                    ${formatDistance(item.totalCost)}
                </td>
            </tr>
        `;
    }).join('');
}


/* =========================================
   15. ACCOMMODATION TABLE INTERACTION
========================================= */

if (accommodationList) {
    accommodationList.addEventListener('click', event => {
        const row = event.target.closest('tr[data-accommodation-id]');

        if (!row) return;

        selectAccommodation(row.dataset.accommodationId);
    });

    accommodationList.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;

        const row = event.target.closest('tr[data-accommodation-id]');

        if (!row) return;

        event.preventDefault();

        selectAccommodation(row.dataset.accommodationId);
    });
}


function updateSelectedAccommodationRow() {
    if (!accommodationList) return;

    accommodationList
        .querySelectorAll('tr[data-accommodation-id]')
        .forEach(row => {
            row.classList.toggle(
                'selected',
                String(row.dataset.accommodationId) ===
                String(selectedAccommodationId)
            );
        });
}


/* =========================================
   16. SELECT ACCOMMODATION
========================================= */

function selectAccommodation(accommodationId, zoomToRoute = true) {
    selectedAccommodationId = accommodationId;

    updateSelectedAccommodationRow();

    const selected = getAccommodationResults().find(item => {
        return String(item.id) === String(accommodationId);
    });

    if (!selected) return;

    // Menggambar rute penginapan menuju destinasi terpilih.

    drawSelectedRoute(selected.route);

    const marker = accommodationMarkers.get(
        String(accommodationId)
    );

    if (marker) {
        marker.openPopup();

        if (zoomToRoute) {
            map.panTo(marker.getLatLng(), {
                animate: true
            });
        }
    }
}


/* =========================================
   17. ACCOMMODATION MARKERS
========================================= */

// Seluruh marker penginapan selalu ditampilkan.
// Informasi jarak ditambahkan setelah destinasi dipilih.

function clearAccommodationMarkers() {
    accommodationMarkers.forEach(marker => {
        map.removeLayer(marker);
    });

    accommodationMarkers.clear();
}


function renderAccommodationMarkers() {
    clearAccommodationMarkers();

    // Membuat daftar rute berdasarkan ID penginapan.

    const routeMap = new Map();

    getAccommodationResults().forEach(item => {
        routeMap.set(String(item.id), item);
    });

    // Loop seluruh data penginapan, bukan hanya
    // penginapan yang memiliki rute.

    accommodationData.forEach(feature => {
        const coordinates = getFeatureCoordinates(feature);

        if (!coordinates) {
            console.warn(
                'Koordinat penginapan tidak ditemukan:',
                feature.properties
            );

            return;
        }

        const id = getProperty(feature, 'no', 'ogc_fid', 'id');

        const name = getProperty(
            feature,
            'nama_hotel',
            'namobj',
            'nama_penginapan'
        );

        const address = getProperty(feature, 'alamat');
        const stars = getProperty(feature, 'bintang');

        const routeInfo = routeMap.get(String(id));

        const marker = L.circleMarker(coordinates, {
            radius: 7,
            color: '#FFFFFF',
            weight: 2,
            fillColor: '#527A65',
            fillOpacity: 1
        }).addTo(map);

        let popupContent = `
            <div class="popup-title">
                ${escapeHTML(name)}
            </div>

            <div class="popup-info">
                ${escapeHTML(address)}
                ${stars ? `<br>Kategori: ${escapeHTML(stars)} bintang` : ''}
        `;

        if (routeInfo) {
            popupContent += `
                <br>Kategori jarak:
                ${escapeHTML(getCategoryLabel(routeInfo.category))}

                <br>Jarak:
                ${formatDistance(routeInfo.totalCost)}
            `;
        } else if (currentDestinationId) {
            popupContent += `
                <br>
                <span>Rute menuju destinasi ini tidak tersedia.</span>
            `;
        }

        popupContent += `</div>`;

        if (routeInfo) {
            popupContent += `
                <button
                    class="popup-button"
                    onclick="selectAccommodation('${escapeHTML(id)}')"
                >
                    Lihat rute
                </button>
            `;
        }

        marker.bindPopup(popupContent);

        // Klik marker penginapan akan memilih penginapan
        // dan menampilkan rute jika tersedia.

        if (routeInfo) {
            marker.on('click', () => {
                selectAccommodation(id, false);
            });
        }

        accommodationMarkers.set(String(id), marker);
    });
}


/* =========================================
   18. DRAW ROUTE
========================================= */

function drawSelectedRoute(routeFeature) {
    if (!routeLayer || !routeFeature) return;

    routeLayer.clearLayers();
    routeLayer.addData(routeFeature);

    const bounds = routeLayer.getBounds();

    if (bounds.isValid()) {
        map.fitBounds(bounds, {
            padding: [45, 45],
            maxZoom: 15,
            animate: true
        });
    }
}


function clearSelectedRoute() {
    if (routeLayer) {
        routeLayer.clearLayers();
    }

    selectedAccommodationId = null;

    updateSelectedAccommodationRow();
}


/* =========================================
   19. DISTANCE FILTER
========================================= */

document.querySelectorAll('.filter-btn').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(item => {
            item.classList.remove('active');
        });

        button.classList.add('active');

        currentFilter = button.dataset.filter;

        selectedAccommodationId = null;

        clearSelectedRoute();

        if (!currentDestinationId) {
            showAccommodationMessage(
                'Pilih destinasi wisata terlebih dahulu untuk menggunakan filter jarak.'
            );

            return;
        }

        // Filter hanya mengubah tabel.
        // Marker pada peta tetap ditampilkan seluruhnya.

        renderAccommodationResults();
    });
});


/* =========================================
   20. DATA PAGE CONFIGURATION
========================================= */

const DATA_TABLE_CONFIG = {
    wisata: {
        title: 'Data Objek Wisata',
        description: 'Informasi lokasi dan karakteristik destinasi wisata.',
        columns: [
            { label: 'No.', field: 'ogc_fid' },
            { label: 'Nama Objek Wisata', field: 'namobj' },
            { label: 'Alamat', field: 'alamat' },
            { label: 'Kecamatan', field: 'wadmkc' }
        ]
    },

    penginapan: {
        title: 'Data Penginapan',
        description: 'Informasi lokasi dan karakteristik penginapan.',
        columns: [
            { label: 'No.', field: 'no' },
            { label: 'Nama Penginapan', field: 'nama_hotel' },
            { label: 'Alamat', field: 'alamat' },
            { label: 'Bintang', field: 'bintang' },
            { label: 'Latitude', field: 'latitude' },
            { label: 'Longitude', field: 'longitude' }
        ]
    }
};


/* =========================================
   21. LOAD DATA PAGE
========================================= */

async function loadDataPage() {
    if (dataLoaded) {
        renderDataSummary();
        renderDataTable();
        return;
    }

    if (dataLoading) return;

    dataLoading = true;

    dataTableBody.innerHTML = `
        <tr>
            <td colspan="6" class="table-empty">
                Memuat data...
            </td>
        </tr>
    `;

    try {
        const [wisata, penginapan] = await Promise.all([
            getWFSData(LAYERS.wisata),
            getWFSData(LAYERS.penginapan)
        ]);

        dataCache.wisata = wisata;
        dataCache.penginapan = penginapan;

        dataLoaded = true;

        renderDataSummary();
        renderDataTable();

    } catch (error) {
        console.error('Gagal memuat data:', error);

        dataTableBody.innerHTML = `
            <tr>
                <td colspan="6" class="table-empty">
                    Data gagal dimuat. Periksa koneksi GeoServer.
                </td>
            </tr>
        `;

        dataTableCount.textContent = 'Gagal memuat data';

    } finally {
        dataLoading = false;
    }
}


/* =========================================
   22. DATA SUMMARY
========================================= */

function renderDataSummary() {
    document.getElementById('totalWisata').textContent =
        dataCache.wisata.length;

    document.getElementById('totalPenginapan').textContent =
        dataCache.penginapan.length;
}


/* =========================================
   23. DATA TABLE TABS
========================================= */

document.querySelectorAll('.data-tab').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelectorAll('.data-tab').forEach(tab => {
            tab.classList.remove('active');
        });

        button.classList.add('active');

        currentDataTable = button.dataset.table;
        currentDataPage = 1;

        dataSearch.value = '';

        renderDataTable();
    });
});


/* =========================================
   24. DATA SEARCH
========================================= */

dataSearch.addEventListener('input', () => {
    currentDataPage = 1;
    renderDataTable();
});


function getFilteredData() {
    const data = dataCache[currentDataTable] || [];

    const keyword = dataSearch.value.trim().toLowerCase();

    if (!keyword) return data;

    return data.filter(feature => {
        const properties = feature.properties || {};

        return Object.values(properties).some(value => {
            return String(value ?? '').toLowerCase().includes(keyword);
        });
    });
}


/* =========================================
   25. RENDER DATA TABLE
========================================= */

function renderDataTable() {
    const config = DATA_TABLE_CONFIG[currentDataTable];

    if (!config) return;

    const data = getFilteredData();

    const totalData = data.length;

    const totalPages = Math.max(
        1,
        Math.ceil(totalData / ITEMS_PER_PAGE)
    );

    currentDataPage = Math.min(currentDataPage, totalPages);

    const startIndex = (currentDataPage - 1) * ITEMS_PER_PAGE;

    const endIndex = Math.min(
        startIndex + ITEMS_PER_PAGE,
        totalData
    );

    const pageData = data.slice(startIndex, endIndex);

    dataTableTitle.textContent = config.title;
    dataTableDescription.textContent = config.description;
    dataTableCount.textContent = `${totalData} data`;

    dataTableHead.innerHTML = `
        <tr>
            ${config.columns.map(column => `
                <th>${escapeHTML(column.label)}</th>
            `).join('')}
        </tr>
    `;

    if (pageData.length === 0) {
        dataTableBody.innerHTML = `
            <tr>
                <td colspan="${config.columns.length}" class="table-empty">
                    Tidak ada data yang ditemukan.
                </td>
            </tr>
        `;
    } else {
        dataTableBody.innerHTML = pageData.map(feature => {
            const properties = feature.properties || {};

            return `
                <tr>
                    ${config.columns.map(column => `
                        <td>${escapeHTML(properties[column.field])}</td>
                    `).join('')}
                </tr>
            `;
        }).join('');
    }

    paginationInfo.textContent = totalData === 0
        ? 'Tidak ada data untuk ditampilkan'
        : `Menampilkan ${startIndex + 1}–${endIndex} dari ${totalData} data`;

    renderPagination(totalPages);
}


/* =========================================
   26. PAGINATION
========================================= */

function renderPagination(totalPages) {
    if (totalPages <= 1) {
        paginationControls.innerHTML = '';
        return;
    }

    let html = `
        <button
            class="pagination-btn"
            data-page-number="${currentDataPage - 1}"
            ${currentDataPage === 1 ? 'disabled' : ''}
        >‹</button>
    `;

    for (let page = 1; page <= totalPages; page++) {
        html += `
            <button
                class="pagination-btn ${page === currentDataPage ? 'active' : ''}"
                data-page-number="${page}"
            >${page}</button>
        `;
    }

    html += `
        <button
            class="pagination-btn"
            data-page-number="${currentDataPage + 1}"
            ${currentDataPage === totalPages ? 'disabled' : ''}
        >›</button>
    `;

    paginationControls.innerHTML = html;
}


paginationControls.addEventListener('click', event => {
    const button = event.target.closest('[data-page-number]');

    if (!button || button.disabled) return;

    currentDataPage = Number(button.dataset.pageNumber);

    renderDataTable();
});


/* =========================================
   27. INITIAL PAGE
========================================= */

document.addEventListener('DOMContentLoaded', () => {
    showPage('home');
});