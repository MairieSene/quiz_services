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
    const center = pdf.internal.pageSize.getWidth() / 2;

    pdf.setProperties({ title: `Certificat Séné Quiz - ${result.name}`, creator: 'Séné Quiz' });
    pdf.setFillColor('#FEF7F5');
    pdf.rect(17, 18, 176, 261, 'F');
    pdf.setDrawColor(red);
    pdf.setLineWidth(.25);
    pdf.rect(22, 23, 166, 251);

    pdf.setTextColor(navy);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text('Mairie de Séné', center, 53, { align: 'center' });

    pdf.setFillColor('#FFFFFF');
    pdf.circle(center, 109, 29, 'FD');
    pdf.setLineDashPattern([1, 1.3]);
    pdf.circle(center, 109, 33, 'S');
    pdf.setLineDashPattern([]);
    pdf.addImage(artwork, 'PNG', center - 34, 75, 68, 68);

    pdf.setFontSize(10);
    pdf.text('TON RÉSULTAT', center, 159, { align: 'center' });
    pdf.line(center - 33, 158, center - 23, 158);
    pdf.line(center + 23, 158, center + 33, 158);

    pdf.setFont('times', 'bold');
    pdf.setFontSize(39);
    const title = pdf.splitTextToSize(result.name, 145);
    pdf.text(title, center, 181, { align: 'center', lineHeightFactor: 1.04 });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(14);
    const runnerUpLabels = result.runnersUp.map((name, index) => `${index + 2}. ${name}`);
    pdf.text(runnerUpLabels, center, 207 + (title.length - 1) * 14, { align: 'center', lineHeightFactor: 1.6 });

    pdf.setFontSize(12);
    pdf.text(`Résultat du quiz du ${result.date}`, center, 246, { align: 'center' });
    pdf.save(`certificat-sene-${result.id}.pdf`);
  };
})();
