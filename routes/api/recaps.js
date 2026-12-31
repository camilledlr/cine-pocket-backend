const express = require('express');
const Recap = require('../../models/Recap');

const router = express.Router();

// La séance d'une année ouvre le 1er janvier de l'année suivante (heure de Paris)
const opensAt = (year) => new Date(`${year + 1}-01-01T00:00:00+01:00`);

// GET /api/recaps/:year → le récap, seulement une fois la salle ouverte
router.get('/:year', async (req, res) => {
  const year = Number(req.params.year);
  if (!Number.isInteger(year)) return res.status(400).json({ message: 'Année invalide' });
  if (new Date() < opensAt(year)) return res.status(403).json({ message: 'La salle est encore fermée' });
  try {
    const recap = await Recap.findOne({ year }).lean();
    if (!recap) return res.status(404).json({ message: 'Pas de récap pour cette année' });
    res.json({ ...recap.data, year });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

module.exports = router;
