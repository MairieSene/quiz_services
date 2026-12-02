const fs = require('node:fs');
const path = require('node:path');

const directory = path.resolve(__dirname, '../assets/illustrations/results');
const artwork = Object.fromEntries(fs.readdirSync(directory)
  .filter(filename => filename.endsWith('.webp'))
  .sort()
  .map(filename => {
    const bytes = fs.readFileSync(path.join(directory, filename));
    return [path.basename(filename, '.webp'), `data:image/webp;base64,${bytes.toString('base64')}`];
  }));

const content = `// Généré avec npm run build:certificate-artwork.
window.QUIZ_LOCAL_CERTIFICATE_ARTWORK = Object.freeze(${JSON.stringify(artwork, null, 2)});
`;
fs.writeFileSync(path.join(directory, 'certificate-artwork.js'), content);
