(() => {
  'use strict';

  function loadScript(source, getExport) {
    const existing = getExport();
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = source;
      const onError = () => {
        script.remove();
        reject(new Error(`Fichier requis pour l’export PDF introuvable : ${source}`));
      };
      script.onerror = onError;
      script.onload = () => {
        const exported = getExport();
        if (exported) resolve(exported);
        else onError();
      };
      document.head.append(script);
    });
  }

  async function getArtwork(serviceId, source) {
    // En ouverture directe, le navigateur ne laisse pas relire les pixels d’une image file:.
    if (window.location.protocol === 'file:') {
      const localArtwork = await loadScript('assets/illustrations/results/certificate-artwork.js',
        () => window.QUIZ_LOCAL_CERTIFICATE_ARTWORK);
      source = localArtwork[serviceId];
    }
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/png');
  }

  window.downloadQuizCertificate = async (result, artworkSource) => {
    const [Pdf, artwork] = await Promise.all([
      loadScript('js/vendor/jspdf.umd.min.js', () => window.jspdf?.jsPDF),
      getArtwork(result.id, artworkSource),
    ]);
    const pdf = new Pdf({ format: 'a4', unit: 'mm', compress: true });
    const red = '#E44022';
    const navy = '#172133';
    const line = '#D7D9D1';
    const { headline, profile } = result;
    const pageWidth = pdf.internal.pageSize.getWidth();
    const center = pageWidth / 2;
    const margin = 18;
    const width = pageWidth - 2 * margin;
    const left = margin + 12;
    const contentWidth = width - 24;
    const top = profile ? 18 : 48;
    const pointsPerMm = pdf.internal.scaleFactor;

    const titleSize = 31;
    const titleLineHeight = 1.08;
    const titleY = top + 93;
    pdf.setFont('times', 'bold');
    pdf.setFontSize(titleSize);
    const title = pdf.splitTextToSize(headline, contentWidth);
    const headerBottom = titleY + (title.length - 1) * titleSize / pointsPerMm * titleLineHeight + 12;

    pdf.setProperties({ title: `Certificat Séné Quiz - ${result.name}`, creator: 'Séné Quiz' });
    pdf.setFillColor('#FEF7F5');
    pdf.rect(margin, top, width, headerBottom - top, 'F');

    pdf.setTextColor(navy);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text('Mairie de Séné', center, top + 13, { align: 'center' });

    const portraitY = top + 49;
    pdf.setDrawColor(red);
    pdf.setLineWidth(.25);
    pdf.setFillColor('#FFFFFF');
    pdf.circle(center, portraitY, 24, 'FD');
    pdf.setLineDashPattern([1, 1.3]);
    pdf.circle(center, portraitY, 27, 'S');
    pdf.setLineDashPattern([]);
    pdf.addImage(artwork, 'PNG', center - 28, portraitY - 28, 56, 56);

    pdf.setFont('times', 'bold');
    pdf.setFontSize(titleSize);
    pdf.text(title, center, titleY, { align: 'center', lineHeightFactor: titleLineHeight });

    pdf.setDrawColor(line);
    let rankingTop = headerBottom;
    if (profile) {
      const details = [
        ['Tu aimes', profile.likes],
        ['Tu n’aimes pas', profile.dislikes],
        ['Ton petit talent', profile.talent],
      ];

      const labelWidth = 38;
      const bodySize = 11;
      const bodyLineHeight = 1.28;
      const bodyLineStep = bodySize / pointsPerMm * bodyLineHeight;
      let y = headerBottom + 12;
      pdf.line(margin, headerBottom, margin + width, headerBottom);
      pdf.setFontSize(bodySize);
      for (const [label, value] of details) {
        pdf.setFont('helvetica', 'bold');
        pdf.text(label, left, y);
        pdf.setFont('helvetica', 'normal');
        const lines = pdf.splitTextToSize(value, contentWidth - labelWidth);
        pdf.text(lines, left + labelWidth, y, { lineHeightFactor: bodyLineHeight });
        y += lines.length * bodyLineStep + 5;
      }

      if (profile.placement) {
        pdf.line(left, y - 3, left + contentWidth, y - 3);
        y += 4;
        pdf.setFont('helvetica', 'bold');
        pdf.text('On n’attend plus que toi…', left, y);
        pdf.setFont('helvetica', 'normal');
        const lines = pdf.splitTextToSize(profile.placement, contentWidth);
        y += 6;
        pdf.text(lines, left, y, { lineHeightFactor: bodyLineHeight });
        y += lines.length * bodyLineStep + 5;
      }

      rankingTop = y;
    }

    pdf.line(margin, rankingTop, margin + width, rankingTop);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('Ton top 3', center, rankingTop + 9, { align: 'center' });

    const ranking = [result.name, ...result.runnersUp];
    const gap = 3;
    const rankWidth = (contentWidth - (ranking.length - 1) * gap) / ranking.length;
    const rankTop = rankingTop + 14;
    const rankHeight = 16;
    const rankSize = 10.5;
    const rankLineHeight = 1.2;
    pdf.setFontSize(rankSize);
    ranking.forEach((name, index) => {
      const x = left + index * (rankWidth + gap);
      pdf.setFillColor(index === 0 ? navy : '#F6F5F0');
      pdf.roundedRect(x, rankTop, rankWidth, rankHeight, 1, 1, 'F');
      pdf.setTextColor(index === 0 ? '#FFFFFF' : navy);
      pdf.setFont('helvetica', index === 0 ? 'bold' : 'normal');
      const lines = pdf.splitTextToSize(`${index + 1}. ${name}`, rankWidth - 6);
      const y = rankTop + 9.3 - (lines.length - 1) * rankSize / pointsPerMm * rankLineHeight / 2;
      pdf.text(lines, x + rankWidth / 2, y, { align: 'center', lineHeightFactor: rankLineHeight });
    });

    const bottom = rankTop + rankHeight + 10;
    pdf.rect(margin, top, width, bottom - top);
    pdf.setTextColor('#525957');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`Résultat du quiz du ${result.date}`, center, bottom + 10, { align: 'center' });
    pdf.save(`certificat-sene-${result.id}.pdf`);
  };
})();
