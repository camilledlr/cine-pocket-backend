// Enregistre le récap « La Séance » d'une année en base (remplace l'éventuelle version précédente).
// Usage : npm run save:recap -- 2026
// Lit exports/recap-<année>.json (dossier ignoré par Git). N'affiche que des chiffres.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();
const Recap = require('../models/Recap');

const year = Number(process.argv[2]);

async function saveRecap() {
  if (!Number.isInteger(year)) throw new Error('précise l’année, par exemple : npm run save:recap -- 2026');
  const file = path.join(__dirname, '..', 'exports', `recap-${year}.json`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(data.scenes) || data.scenes.length === 0) throw new Error('le fichier ne contient aucune scène');

  await mongoose.connect(process.env.MONGODB_URI);
  // On ne touche qu'à la collection des récaps : films et listes restent intacts
  await Recap.findOneAndUpdate({ year }, { year, data }, { upsert: true });
  await mongoose.disconnect();
  console.log(`✅ Séance ${year} enregistrée : ${data.scenes.length} scènes, ${(data.credits || []).length} rubriques au générique`);
}

saveRecap().catch((error) => {
  console.error('❌ Enregistrement impossible :', error.message);
  process.exit(1);
});
