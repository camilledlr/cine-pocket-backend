// Export en LECTURE SEULE des données d'une année, pour écrire le récap « La Séance ».
// Usage : npm run export:year            → année précédente… ou l'année en cours le 31 décembre
//         npm run export:year -- 2026    → année choisie
// Écrit exports/<année>.json (dossier ignoré par Git : tes données ne partent jamais sur GitHub).
// N'affiche que des chiffres, jamais de titres ni de textes : la surprise est gardée.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();
const Film = require('../models/Film');
const List = require('../models/List');

const now = new Date();
const defaultYear = now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
const year = Number(process.argv[2]) || defaultYear;

async function exportYear() {
  await mongoose.connect(process.env.MONGODB_URI);
  // Uniquement des lectures (find + lean) : rien n'est modifié en base
  const films = await Film.find({}).lean();
  const lists = await List.find({}).lean();
  await mongoose.disconnect();

  const inYear = (d) => new Date(d).getFullYear() === year;
  const watchedThisYear = films.filter((f) => (f.watchedDates || []).some(inYear));
  const addedThisYear = films.filter((f) => f.createdAt && inYear(f.createdAt));

  const data = { year, exportedAt: new Date().toISOString(), films, lists };
  const dir = path.join(__dirname, '..', 'exports');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${year}.json`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));

  console.log(`✅ Export ${year} écrit dans exports/${year}.json`);
  console.log(`   ${films.length} films en tout, ${watchedThisYear.length} vus en ${year}, ${addedThisYear.length} ajoutés en ${year}, ${lists.length} listes`);
}

exportYear().catch((error) => {
  console.error('❌ Export impossible :', error.message);
  process.exit(1);
});
