// SIPPT — perapian XML dokumen TOR (murni, tanpa peramban).

/**
 * Template menaruh pengaturan halaman di dalam paragraf terakhir. Word membacanya
 * sebagai "ganti bagian" sehingga selalu muncul satu halaman kosong di akhir.
 * Pengaturan itu dipindah ke ujung dokumen; paragraf mungil disisakan karena
 * Word mewajibkan sebuah paragraf setelah tabel tanda tangan.
 */
export function buangHalamanKosongAkhir(xml: string): string {
  return xml.replace(
    /<w:p(?: [^>]*)?><w:pPr>(<w:sectPr\b(?:(?!<\/w:sectPr>)[\s\S])*<\/w:sectPr>)<\/w:pPr><\/w:p>\s*<\/w:body>/,
    '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>$1</w:body>',
  );
}
