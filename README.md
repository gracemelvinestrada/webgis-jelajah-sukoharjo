# Jelajah Sukoharjo

### WebGIS Eksplorasi Pariwisata Kabupaten Sukoharjo

## 1. Nama dan Deskripsi Produk

**Jelajah Sukoharjo** merupakan aplikasi WebGIS yang dikembangkan untuk membantu pengguna mengeksplorasi informasi pariwisata di Kabupaten Sukoharjo. Aplikasi ini menyajikan persebaran objek wisata dan penginapan dalam bentuk peta interaktif sehingga pengguna dapat mengetahui lokasi serta informasi dari setiap objek yang tersedia.



Jelajah Sukoharjo dilengkapi dengan beberapa fitur utama, yaitu:

- **Peta Interaktif:** Menampilkan persebaran objek wisata dan penginapan di Kabupaten Sukoharjo.
- **Informasi Objek:** Menyediakan informasi detail melalui popup pada setiap titik lokasi.
- **Pencarian Objek Wisata:** Memudahkan pengguna menemukan lokasi objek wisata yang dipilih.
- **Filter Jarak Penginapan:** Membantu pengguna melihat pilihan penginapan berdasarkan jarak terhadap objek wisata.
- **Informasi Data:** Menampilkan tabel data objek wisata dan penginapan.

## 2. Teknologi Pembangun Produk

Pengembangan Jelajah Sukoharjo memanfaatkan beberapa teknologi berikut:

| Teknologi        | Kegunaan                                                               |
| ---------------- | ---------------------------------------------------------------------- |
| HTML5            | Menyusun struktur halaman website.                                     |
| CSS3             | Mengatur tampilan dan desain antarmuka.                                |
| JavaScript       | Mengembangkan fungsi dan interaksi pada aplikasi.                      |
| Bootstrap 5.3.3  | Membantu membangun tata letak dan komponen antarmuka responsif.        |
| Leaflet.js 1.9.4 | Menampilkan peta interaktif dan persebaran objek geografis.            |
| GeoServer 2.26.0 | Mengelola dan menyediakan layanan data geospasial melalui WMS dan WFS. |
| MySQL            | Menyimpan dan mengelola data spasial maupun atribut.                   |
| XAMPP            | Menjalankan server lokal dan layanan basis data selama pengembangan.   |

## 3. Sumber Data

Seluruh data yang digunakan dalam pengembangan Jelajah Sukoharjo diperoleh dari Pusat Informasi Sumber Daya Air (PISDA) Kabupaten Sukoharjo. Data yang dimanfaatkan mencakup data spasial dan atribut yang berkaitan dengan wilayah administrasi, jaringan jalan, serta fasilitas pariwisata di Kabupaten Sukoharjo.

Data yang digunakan meliputi:
- Batas Administrasi Kecamatan: Menampilkan pembagian wilayah administrasi kecamatan di Kabupaten Sukoharjo.
- Jaringan Jalan: Menampilkan persebaran jaringan jalan sebagai pendukung orientasi lokasi.
- Objek Wisata: Menampilkan lokasi dan informasi objek wisata di Kabupaten Sukoharjo.
- Penginapan: Menampilkan persebaran lokasi penginapan sebagai fasilitas pendukung pariwisata.

Data tersebut selanjutnya diolah dan dikelola menggunakan GeoServer serta basis data MySQL untuk ditampilkan dalam aplikasi WebGIS.

## 4. Tangkapan Layar Komponen Penting Produk

### 4.1 Halaman Beranda
![Halaman Beranda](image/beranda.png)
Menampilkan halaman utama sebagai pengenalan aplikasi Jelajah Sukoharjo.



### 4.2 Halaman Eksplorasi
![Jelajahi](image/jelajahi.png)
Menampilkan peta interaktif yang memuat persebaran objek wisata dan penginapan di Kabupaten Sukoharjo.



### 4.3 Informasi Objek Wisata
![Objek Wisata](image/wisata.png)
Menampilkan informasi objek wisata melalui popup yang muncul ketika titik lokasi dipilih pada peta.



### 4.4 Filter Jarak Penginapan
![Tabel Penginapan](image/tabel.png)
![Rute](image/rute.png)
Menampilkan fitur penyaringan data penginapan berdasarkan jarak terhadap objek wisata yang dipilih.



### 4.5 Halaman Data
![Halaman Data](image/data.png)
Menampilkan tabel informasi objek wisata dan penginapan yang tersedia dalam aplikasi.



---

**Jelajah Sukoharjo — Explore More.**
