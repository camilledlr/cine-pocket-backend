const mongoose = require('mongoose');

// Récap annuel « La Séance » : le contenu complet (scènes, générique…) d'une année.
// Il est rangé en base, et non dans le code, car les dépôts GitHub sont publics.
const recapSchema = new mongoose.Schema({
  year: { type: Number, required: true, unique: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

module.exports = mongoose.model('Recap', recapSchema);
