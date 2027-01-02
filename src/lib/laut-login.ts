/**
 * Latar form login: permukaan laut yang hidup, digambar di satu <canvas> tanpa pustaka.
 *  - Garis ombak menggelembung di sekitar kursor dan beriak saat diklik/diketuk.
 *  - Perahu layar (tampak atas) memutari form; bila kursor bergerak di latar, perahu
 *    mendatanginya sambil menghindari form. Haluannya tertinggal sebagai titik-titik,
 *    seperti rute di peta laut.
 * Hanya hiasan: kanvas tidak menangkap klik. Bila perangkat meminta gerakan dikurangi,
 * hanya satu gambar diam. Perilakunya berasal dari latar login Belanjaku.
 */
interface Titik { x: number; y: number }
interface Kotak { kiri: number; atas: number; kanan: number; bawah: number }

/** Jarak antar garis ombak & antar titik di satu garis (px). */
const JARAK = 30;
const LANGKAH = 8;
/** Jari-jari pengaruh kursor & perahu pada garis ombak (px). */
const SIGMA = 92;
const SIGMA_PERAHU = 24;
/** Umur riak (detik) & laju lebarnya (px/detik). */
const UMUR_RIAK = 2.4;
const LAJU_RIAK = 170;
/** Detik tanpa gerakan kursor sebelum perahu kembali memutari form. */
const TUNGGU = 3.5;
/** Umur buih di buritan & titik haluan (detik). */
const UMUR_BUIH = 2.2;
const UMUR_HALUAN = 10;
/** Ruang kosong minimum di tiap sisi form agar perahu muat (di HP tidak). */
const RUANG_MIN = 64;
/** Jarak terdekat badan perahu ke form & tepi layar (px). */
const TEPI = 16;

const WARNA = {
  terang: {
    garis: '39,95,106', dasar: 0.14, aksen: '56,128,141', haluan: '47,116,129',
    buih: '255,255,255', tebalBuih: 0.95, lambung: '#0f2452', dek: '#fce8d6', layarDepan: '#86b7c0',
  },
  gelap: {
    garis: '134,183,192', dasar: 0.13, aksen: '134,207,218', haluan: '134,183,192',
    buih: '215,230,232', tebalBuih: 0.36, lambung: '#d7e6e8', dek: '#1a3063', layarDepan: '#86b7c0',
  },
};

const batasi = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const jarak = (a: Titik, b: Titik) => Math.hypot(a.x - b.x, a.y - b.y);
const didalam = (p: Titik, k: Kotak) => p.x > k.kiri && p.x < k.kanan && p.y > k.atas && p.y < k.bawah;

/** Apakah garis lurus a → b melewati kotak (form)? */
function terhalang(a: Titik, b: Titik, k: Kotak): boolean {
  let awal = 0;
  let akhir = 1;
  for (const [mulai, arah, min, maks] of [
    [a.x, b.x - a.x, k.kiri, k.kanan],
    [a.y, b.y - a.y, k.atas, k.bawah],
  ]) {
    if (arah === 0) {
      if (mulai <= min || mulai >= maks) return false;
      continue;
    }
    const t1 = (min - mulai) / arah;
    const t2 = (maks - mulai) / arah;
    awal = Math.max(awal, Math.min(t1, t2));
    akhir = Math.min(akhir, Math.max(t1, t2));
  }
  return awal < akhir;
}

/** Tujuan antara supaya perahu memutari form: sudut pertama di jalan terpendek. */
function lewatMana(perahu: Titik, tujuan: Titik, sudut: Titik[], form: Kotak): Titik {
  if (!terhalang(perahu, tujuan, form)) return tujuan;
  const n = sudut.length;
  // Sisa jalan dari tiap sudut ke tujuan; yang tertutup form lewat sudut di sebelahnya.
  const sisa = sudut.map((s) => (terhalang(s, tujuan, form) ? Infinity : jarak(s, tujuan)));
  for (let ulang = 0; ulang < 2; ulang++) {
    sudut.forEach((s, i) => {
      for (const j of [(i + 1) % n, (i + n - 1) % n]) sisa[i] = Math.min(sisa[i], jarak(s, sudut[j]) + sisa[j]);
    });
  }
  const total = (i: number) => jarak(perahu, sudut[i]) + sisa[i] + (terhalang(perahu, sudut[i], form) ? 1e4 : 0);
  return sudut[sudut.reduce((a, _, i) => (total(i) < total(a) ? i : a), 0)];
}

/** Titik terdekat dari `p` yang berada di air: di dalam layar dan di luar form. */
function keAir(p: Titik, form: Kotak, lebar: number, tinggi: number): Titik {
  const q = { x: batasi(p.x, TEPI, lebar - TEPI), y: batasi(p.y, TEPI, tinggi - TEPI) };
  if (!didalam(q, form)) return q;
  const tepi: [number, Titik][] = [
    [q.x - form.kiri, { x: form.kiri, y: q.y }],
    [form.kanan - q.x, { x: form.kanan, y: q.y }],
    [q.y - form.atas, { x: q.x, y: form.atas }],
    [form.bawah - q.y, { x: q.x, y: form.bawah }],
  ];
  return tepi.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
}

/** Jalankan latar di `kanvas` yang mengisi `wadah`; mengembalikan fungsi penghentinya. */
export function jalankanLaut(kanvas: HTMLCanvasElement, wadah: HTMLElement, kartu: HTMLElement): () => void {
  const c = kanvas.getContext('2d');
  if (!c) return () => {};
  const diam = window.matchMedia('(prefers-reduced-motion: reduce)');

  let lebar = 0;
  let tinggi = 0;
  let warna = WARNA.terang;
  let form: Kotak = { kiri: 0, atas: 0, kanan: 0, bawah: 0 };
  /** Form ditambah jarak aman untuk badan perahu. */
  let pantai = form;
  /** Titik belok di tengah ruang kosong keempat sudut form, searah jarum jam dari kiri atas. */
  let sudut: Titik[] = [];
  let adaPerahu = false;

  const kursor = { x: 0, y: 0, tx: 0, ty: 0, kuat: 0, di: false, terakhir: -99 };
  let riak: { x: number; y: number; mulai: number; kuat: number }[] = [];
  const perahu = { x: 0, y: 0, arah: 0, laju: 0, belok: 1, layar: 0.6, siap: false };
  let jejak: { x: number; y: number; arah: number; waktu: number; titik: boolean }[] = [];
  let waktu = 8; // mulai di tengah gerakan supaya gambar diamnya juga berombak
  let sebelum = 0;
  let bingkai = 0;

  const ukur = () => {
    const rapat = Math.min(window.devicePixelRatio || 1, 2);
    lebar = wadah.clientWidth;
    tinggi = wadah.clientHeight;
    kanvas.width = Math.round(lebar * rapat);
    kanvas.height = Math.round(tinggi * rapat);
    c.setTransform(rapat, 0, 0, rapat, 0, 0);
    // offset, bukan getBoundingClientRect: tidak terpengaruh animasi munculnya form.
    form = {
      kiri: kartu.offsetLeft,
      atas: kartu.offsetTop,
      kanan: kartu.offsetLeft + kartu.offsetWidth,
      bawah: kartu.offsetTop + kartu.offsetHeight,
    };
    pantai = { kiri: form.kiri - TEPI, atas: form.atas - TEPI, kanan: form.kanan + TEPI, bawah: form.bawah + TEPI };
    const [ki, ka, at, ba] = [form.kiri / 2, (form.kanan + lebar) / 2, form.atas / 2, (form.bawah + tinggi) / 2];
    sudut = [{ x: ki, y: at }, { x: ka, y: at }, { x: ka, y: ba }, { x: ki, y: ba }];
    adaPerahu = Math.min(form.kiri, lebar - form.kanan, form.atas, tinggi - form.bawah) >= RUANG_MIN;
    // Mulai (lagi) di sisi kiri bila belum ada, di luar layar, atau tertimpa form yang berubah ukuran.
    if (adaPerahu && (!perahu.siap || perahu.x > lebar || perahu.y > tinggi || didalam(perahu, form))) {
      Object.assign(perahu, { x: ki, y: (at + ba) / 2, arah: -Math.PI / 2, laju: 30, belok: 0, siap: true });
      jejak = [];
    }
  };

  /** Geser tegak satu titik garis ombak. */
  const geser = (x: number, y: number, i: number) => {
    let g = 4.6 * Math.sin(x * 0.0085 + waktu * 0.6 + i * 0.55) + 2.8 * Math.sin(x * 0.019 - waktu * 0.45 + i * 1.3);
    if (kursor.kuat > 0.01) {
      const dy = y - kursor.y;
      const q = ((x - kursor.x) ** 2 + dy * dy) / (2 * SIGMA * SIGMA);
      if (q < 7) g += kursor.kuat * Math.exp(-q) * (36 * (dy / SIGMA) + 3.4 * Math.sin(Math.sqrt(q) * 9 - waktu * 4));
    }
    if (adaPerahu) {
      const dy = y - perahu.y;
      const q = ((x - perahu.x) ** 2 + dy * dy) / (2 * SIGMA_PERAHU * SIGMA_PERAHU);
      if (q < 7) g += Math.exp(-q) * 15 * (dy / SIGMA_PERAHU);
    }
    for (const r of riak) {
      const umur = waktu - r.mulai;
      const s = Math.hypot(x - r.x, y - r.y) - umur * LAJU_RIAK;
      if (s > -90 && s < 90) g += r.kuat * 12 * (1 - umur / UMUR_RIAK) ** 2 * Math.sin(s * 0.1) * Math.exp(-((s / 38) ** 2));
    }
    return g;
  };

  const gambarOmbak = () => {
    const dasar = `rgba(${warna.garis},${warna.dasar})`;
    c.strokeStyle = dasar;
    if (kursor.kuat > 0.01) {
      const g = c.createRadialGradient(kursor.x, kursor.y, 0, kursor.x, kursor.y, SIGMA * 2.5);
      g.addColorStop(0, `rgba(${warna.aksen},${warna.dasar + 0.55 * kursor.kuat})`);
      g.addColorStop(0.45, `rgba(${warna.aksen},${warna.dasar + 0.22 * kursor.kuat})`);
      g.addColorStop(1, dasar);
      c.strokeStyle = g;
    }
    c.lineWidth = 1.4;
    c.beginPath();
    for (let i = 0, y = JARAK / 2; y < tinggi + JARAK; i++, y += JARAK) {
      c.moveTo(-LANGKAH, y + geser(-LANGKAH, y, i));
      for (let x = 0; x <= lebar + LANGKAH; x += LANGKAH) c.lineTo(x, y + geser(x, y, i));
    }
    c.stroke();
    for (const r of riak) {
      if (r.kuat < 1) continue; // riak kecil di belakang kursor cukup lewat garis ombaknya
      const umur = waktu - r.mulai;
      for (const beda of [0, 16]) {
        const jari = umur * LAJU_RIAK * 0.62 - beda;
        if (jari <= 2) continue;
        c.strokeStyle = `rgba(${warna.aksen},${(beda ? 0.25 : 0.5) * (1 - umur / UMUR_RIAK) ** 2})`;
        c.beginPath();
        c.arc(r.x, r.y, jari, 0, Math.PI * 2);
        c.stroke();
      }
    }
  };

  const gambarJejak = () => {
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    jejak.forEach((b, i) => {
      const umur = waktu - b.waktu;
      if (b.titik) {
        c.fillStyle = `rgba(${warna.haluan},${0.6 * (1 - umur / UMUR_HALUAN)})`;
        c.beginPath();
        c.arc(b.x, b.y, 1.5, 0, Math.PI * 2);
        c.fill();
      }
      const a = jejak[i - 1];
      if (!a || waktu - a.waktu > UMUR_BUIH) return;
      c.strokeStyle = `rgba(${warna.buih},${warna.tebalBuih * (1 - (waktu - a.waktu) / UMUR_BUIH) ** 1.5})`;
      c.beginPath();
      for (const sisi of [-1, 1]) {
        const la = (3 + (waktu - a.waktu) * 9) * sisi;
        const lb = (3 + umur * 9) * sisi;
        c.moveTo(a.x - Math.sin(a.arah) * la, a.y + Math.cos(a.arah) * la);
        c.lineTo(b.x - Math.sin(b.arah) * lb, b.y + Math.cos(b.arah) * lb);
      }
      c.stroke();
    });
  };

  /** Layar tampak atas: bulan sabit dari `a` ke `b` yang menggembung sejauh `kembung`. */
  const gambarLayar = (a: Titik, b: Titik, kembung: number, isi: string) => {
    const p = jarak(a, b);
    const tx = (a.x + b.x) / 2 + ((b.y - a.y) / p) * kembung;
    const ty = (a.y + b.y) / 2 - ((b.x - a.x) / p) * kembung;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(tx, ty, b.x, b.y);
    c.closePath();
    c.fillStyle = isi;
    c.fill();
  };

  /** Perahu layar tampak atas, haluan ke kanan sebelum diputar. */
  const gambarPerahu = () => {
    c.save();
    c.translate(perahu.x, perahu.y);
    c.rotate(perahu.arah + Math.sin(waktu * 1.3) * 0.035);
    const lambung = (p: number, l: number) => {
      c.beginPath();
      c.moveTo(p, 0);
      c.quadraticCurveTo(p * 0.35, -l * 1.25, -p * 0.9, -l * 0.72);
      c.quadraticCurveTo(-p * 1.02, 0, -p * 0.9, l * 0.72);
      c.quadraticCurveTo(p * 0.35, l * 1.25, p, 0);
      c.closePath();
    };
    c.shadowColor = 'rgba(7,18,41,0.32)';
    c.shadowBlur = 9;
    c.shadowOffsetY = 4;
    lambung(27, 9.5);
    c.fillStyle = warna.lambung;
    c.fill();
    c.shadowColor = 'transparent';
    lambung(23.5, 7);
    c.fillStyle = warna.dek;
    c.fill();
    c.fillStyle = warna.lambung; // kokpit
    c.fillRect(-16, -3, 8, 6);

    // Kedua layar terdorong ke sisi yang sama, menjauhi arah datangnya angin.
    const tiang = { x: 6, y: 0 };
    const sisi = perahu.layar < 0 ? -1 : 1;
    const ujung = { x: tiang.x - 25 * Math.cos(perahu.layar), y: 25 * Math.sin(perahu.layar) };
    gambarLayar({ x: 26, y: 0 }, { x: 5, y: 7 * sisi }, 7 * sisi, warna.layarDepan);
    gambarLayar(tiang, ujung, 13 * sisi * Math.min(1, Math.abs(perahu.layar) * 3), '#f2b077');
    c.strokeStyle = '#7a4212';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(tiang.x, tiang.y);
    c.lineTo(ujung.x, ujung.y);
    c.stroke();
    c.fillStyle = '#7a4212';
    c.beginPath();
    c.arc(tiang.x, tiang.y, 1.9, 0, Math.PI * 2);
    c.fill();
    c.restore();
  };

  const gambar = () => {
    c.clearRect(0, 0, lebar, tinggi);
    gambarOmbak();
    if (adaPerahu) {
      gambarJejak();
      gambarPerahu();
    }
  };

  const layarkan = (dt: number) => {
    const ikut = kursor.di && waktu - kursor.terakhir < TUNGGU;
    if (!ikut && jarak(perahu, sudut[perahu.belok]) < 50) perahu.belok = (perahu.belok + 1) % 4;
    const akhir = ikut ? keAir({ x: kursor.tx, y: kursor.ty }, pantai, lebar, tinggi) : sudut[perahu.belok];
    const tujuan = lewatMana(perahu, akhir, sudut, pantai);
    const sisa = ikut ? jarak(perahu, akhir) : Infinity;

    const mau = Math.atan2(tujuan.y - perahu.y, tujuan.x - perahu.x) - perahu.arah;
    // Melambat saat harus berbelok tajam supaya lingkar beloknya muat di jalur sempit.
    const lurus = batasi(Math.cos(mau), 0.3, 1);
    const laju = !ikut ? 36 : sisa < 50 ? 7 : batasi(sisa * 0.7, 42, 135) * lurus;
    perahu.laju += (laju - perahu.laju) * Math.min(1, dt * (laju < perahu.laju ? 3.5 : 1.6));
    const putar = (0.75 + perahu.laju / 65) * dt;
    if (sisa > 20) perahu.arah += batasi(Math.atan2(Math.sin(mau), Math.cos(mau)), -putar, putar);
    Object.assign(perahu, keAir({
      x: perahu.x + Math.cos(perahu.arah) * perahu.laju * dt,
      y: perahu.y + Math.sin(perahu.arah) * perahu.laju * dt,
    }, pantai, lebar, tinggi));

    // Angin bertiup ke kanan bawah dan bergeser pelan; makin searah, makin lebar layar dibuka.
    const angin = 0.7 + 0.35 * Math.sin(waktu * 0.11) - perahu.arah;
    const buka = (Math.sin(angin) < 0 ? -1 : 1) * (0.28 + 0.42 * (1 + Math.cos(angin)));
    perahu.layar += (buka - perahu.layar) * Math.min(1, dt * 2.2);

    const buritan = { x: perahu.x - Math.cos(perahu.arah) * 24, y: perahu.y - Math.sin(perahu.arah) * 24 };
    const akhirJejak = jejak[jejak.length - 1];
    if (!akhirJejak || jarak(akhirJejak, buritan) > 5.5) {
      jejak.push({ ...buritan, arah: perahu.arah, waktu, titik: !akhirJejak?.titik });
    }
    while (jejak.length && waktu - jejak[0].waktu > UMUR_HALUAN) jejak.shift();
  };

  const putaran = (kini: number) => {
    const dt = batasi((kini - sebelum) / 1000, 0, 0.05);
    sebelum = kini;
    waktu += dt;
    kursor.x += (kursor.tx - kursor.x) * Math.min(1, dt * 9);
    kursor.y += (kursor.ty - kursor.y) * Math.min(1, dt * 9);
    kursor.kuat += ((kursor.di ? 1 : 0) - kursor.kuat) * Math.min(1, dt * 4);
    riak = riak.filter((r) => waktu - r.mulai < UMUR_RIAK);
    if (adaPerahu) layarkan(dt);
    gambar();
    bingkai = requestAnimationFrame(putaran);
  };

  const beriak = (p: Titik, kuat: number) => {
    riak.push({ ...p, mulai: waktu, kuat });
    if (riak.length > 12) riak.shift();
  };
  let titikRiak: Titik = { x: -999, y: -999 };
  const keluar = () => { kursor.di = false; };
  /** Catat posisi kursor; null bila di atas form (latar tidak bereaksi di sana). */
  const ikuti = (e: PointerEvent): Titik | null => {
    const w = wadah.getBoundingClientRect();
    const p = { x: e.clientX - w.left, y: e.clientY - w.top };
    if (diam.matches || didalam(p, form)) {
      keluar();
      return null;
    }
    if (!kursor.di && kursor.kuat < 0.05) Object.assign(kursor, p); // muncul di tempatnya, tidak meluncur dari titik lama
    Object.assign(kursor, { tx: p.x, ty: p.y, di: true, terakhir: waktu });
    return p;
  };
  const bergerak = (e: PointerEvent) => {
    const p = ikuti(e);
    if (!p || jarak(p, titikRiak) < 110) return;
    titikRiak = p;
    beriak(p, 0.4);
  };
  const ditekan = (e: PointerEvent) => {
    const p = ikuti(e);
    if (p) beriak(p, 1);
  };
  // Jari diangkat dari layar sentuh: tidak ada kursor yang tertinggal.
  const diangkat = (e: PointerEvent) => { if (e.pointerType !== 'mouse') keluar(); };

  const gantiTema = () => {
    warna = document.documentElement.classList.contains('dark') ? WARNA.gelap : WARNA.terang;
    gambar();
  };
  const mulai = () => {
    cancelAnimationFrame(bingkai);
    if (diam.matches) {
      Object.assign(kursor, { di: false, kuat: 0 });
      riak = [];
      gambar();
      return;
    }
    sebelum = performance.now();
    bingkai = requestAnimationFrame(putaran);
  };

  const ukuran = new ResizeObserver(() => { ukur(); gambar(); });
  ukuran.observe(wadah);
  ukuran.observe(kartu);
  const tema = new MutationObserver(gantiTema);
  tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  wadah.addEventListener('pointermove', bergerak);
  wadah.addEventListener('pointerdown', ditekan);
  wadah.addEventListener('pointerup', diangkat);
  wadah.addEventListener('pointercancel', keluar);
  wadah.addEventListener('pointerleave', keluar);
  diam.addEventListener('change', mulai);
  ukur();
  gantiTema();
  mulai();

  return () => {
    cancelAnimationFrame(bingkai);
    ukuran.disconnect();
    tema.disconnect();
    wadah.removeEventListener('pointermove', bergerak);
    wadah.removeEventListener('pointerdown', ditekan);
    wadah.removeEventListener('pointerup', diangkat);
    wadah.removeEventListener('pointercancel', keluar);
    wadah.removeEventListener('pointerleave', keluar);
    diam.removeEventListener('change', mulai);
  };
}
