// Kod dikongsi: panggilan API + penjanaan PDF laporan kehadiran bulanan
(function () {
  const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

  async function api(payload) {
    const url = (window.KONFIG && window.KONFIG.API_URL) || '';
    if (!/^https:\/\//.test(url)) throw new Error('URL sistem belum ditetapkan dalam config.js.');
    let res;
    try {
      res = await fetch(url, { method: 'POST', body: JSON.stringify(payload) }); // text/plain: tiada preflight CORS
    } catch (e) {
      throw new Error('Tiada sambungan ke pelayan. Semak internet anda dan cuba lagi.');
    }
    if (!res.ok) throw new Error('Pelayan tidak dapat dihubungi (' + res.status + ').');
    return res.json();
  }

  function namaBulan(month) {
    const [y, m] = month.split('-');
    return BULAN[Number(m) - 1] + ' ' + y;
  }

  function tarikhMY(t) {
    const [y, m, d] = t.split('-');
    return d + '/' + m + '/' + y;
  }

  function janaPDF(rep) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const teal = [31, 63, 168];

    doc.setFillColor(...teal);
    doc.rect(0, 0, W, 22, 'F');
    doc.setFillColor(242, 194, 48); doc.rect(0, 22, W, 1, 'F');
    doc.setTextColor(255);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
    doc.text('LAPORAN KEHADIRAN PEGAWAI', 14, 11);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    doc.text('Kementerian Kesihatan Malaysia', W - 14, 11, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    doc.text(rep.namaSistem || 'Sistem Rekod Kehadiran', 14, 17);

    doc.setTextColor(20, 36, 33);
    const s = rep.staf;
    const info = [
      ['Nama Pegawai', s.nama],
      ['Jawatan / Gred', [s.jawatan, s.gred].filter(Boolean).join(' / ')],
      ['Bahagian / Cawangan / Sektor', [rep.bahagian, s.cawangan, s.sektor].filter(Boolean).join(' / ').toUpperCase()],
      ['Bulan dan Tahun', namaBulan(rep.bulan)]
    ];
    doc.autoTable({
      startY: 27, body: info, theme: 'plain',
      styles: { fontSize: 9, cellPadding: { top: 1, bottom: 1, left: 0, right: 2 } },
      columnStyles: { 0: { cellWidth: 52, fontStyle: 'bold' }, 1: { cellWidth: W - 28 - 52 } },
      margin: { left: 14, right: 14 }
    });

    const rows = rep.hari.map((h, i) => {
      let isu = h.isu || '';
      let cat = h.catatan || '';
      if (h.jenis === 'akan_datang') { isu = ''; cat = ''; }
      return [i + 1, tarikhMY(h.tarikh), h.hari, h.masuk || '-', h.lokasiMasuk || '', h.keluar || '-', h.lokasiKeluar || '', [isu, cat].filter(Boolean).join('\n')];
    });

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 4,
      head: [['Bil', 'Tarikh', 'Hari', 'Masuk', 'Lokasi', 'Keluar', 'Lokasi', 'Isu Kehadiran / Catatan']],
      body: rows,
      theme: 'grid',
      styles: { fontSize: 7.6, cellPadding: 1.4, valign: 'middle', lineColor: [213, 222, 220], lineWidth: .2 },
      headStyles: { fillColor: teal, textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 19 }, 2: { cellWidth: 15 },
        3: { cellWidth: 13, halign: 'center' }, 4: { cellWidth: 27 },
        5: { cellWidth: 13, halign: 'center' }, 6: { cellWidth: 27 }, 7: { cellWidth: 'auto' }
      },
      margin: { left: 14, right: 14 },
      didParseCell: (d) => {
        if (d.section !== 'body') return;
        const h = rep.hari[d.row.index];
        if (h.jenis === 'hujung_minggu' || h.jenis === 'cuti_umum' || h.jenis === 'tiada_data') {
          d.cell.styles.fillColor = [238, 242, 251]; d.cell.styles.textColor = [86, 97, 126];
        } else if (h.jenis === 'cuti') {
          d.cell.styles.fillColor = [232, 236, 250];
        }
        if (d.column.index === 7 && h.isu && h.jenis !== 'akan_datang') {
          d.cell.styles.textColor = [161, 30, 20]; d.cell.styles.fontStyle = 'bold';
        }
      }
    });

    const R = rep.ringkasan;
    let y = doc.lastAutoTable.finalY + 6;
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text('Ringkasan', 14, y);
    doc.autoTable({
      startY: y + 2,
      head: [['Hari bekerja', 'Hadir', 'Lewat masuk', 'Balik awal', 'Tiada rekod keluar', 'Luar pejabat', 'Cuti', 'Tidak hadir']],
      body: [[R.hariBekerja, R.hadir, R.lewat, R.balikAwal, R.tiadaKeluar, R.tugasLuar, R.cuti, R.tidakHadir]],
      theme: 'grid', styles: { fontSize: 8.5, halign: 'center', lineColor: [213, 222, 220], lineWidth: .2 },
      headStyles: { fillColor: [238, 242, 251], textColor: [14, 26, 58] },
      margin: { left: 14, right: 14 }
    });

    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(91, 107, 104);
      doc.text('Dijana pada ' + rep.dijana + '. Rekod sementara sepanjang gangguan sistem ETAMS.', 14, 290);
      doc.text('Muka ' + p + ' / ' + pages, W - 14, 290, { align: 'right' });
    }
    const fname = 'Kehadiran_' + rep.bulan.replace('-', '') + '_' + s.nama.replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '_') + '.pdf';
    doc.save(fname);
    return fname;
  }

  window.Kehadiran = { api, janaPDF, namaBulan, tarikhMY };
})();
