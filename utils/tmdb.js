// Recherche d'affiches sur TMDB (The Movie Database)
//
// Pour éviter de prendre l'affiche d'un homonyme (remake, film du même nom...), on ne
// prend plus aveuglément le premier résultat : chaque candidat reçoit un score selon
// toutes les infos connues du film (titre, année de sortie, réalisateur, acteurs, origine).
const TMDB_BASE = 'https://api.themoviedb.org/3';
// On ne fait jamais attendre une requête de l'app plus longtemps que ça (par étape)
const SEARCH_TIMEOUT_MS = 4000;
const DETAILS_TIMEOUT_MS = 3000;
// Nombre de candidats dont on récupère le casting pour départager
const MAX_DETAILED_CANDIDATES = 3;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
// Libellés d'origine utilisés en base qui ne correspondent pas au nom anglais officiel
const ORIGIN_ALIASES = { usa: 'US', 'etats-unis': 'US', uk: 'GB', 'royaume-uni': 'GB' };

// "Les Évadés !" → "les evades"
const normalize = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const tmdbGet = async (endpoint, params, timeoutMs) => {
  const query = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language: 'fr-FR', ...params });
  const response = await fetch(`${TMDB_BASE}${endpoint}?${query}`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    throw new Error(`TMDB ${response.status} : ${response.statusText}`);
  }
  return response.json();
};

// Recherche par titre ; si l'année est connue, on cherche aussi avec l'année (résultats
// prioritaires) tout en gardant la recherche sans année, au cas où l'année saisie serait décalée.
const searchCandidates = async (title, year) => {
  const searches = [tmdbGet('/search/movie', { query: title }, SEARCH_TIMEOUT_MS)];
  if (year) searches.unshift(tmdbGet('/search/movie', { query: title, primary_release_year: year }, SEARCH_TIMEOUT_MS));

  const results = (await Promise.all(searches)).flatMap((data) => data.results || []);
  const seen = new Set();
  return results.filter((movie) => movie.poster_path && !seen.has(movie.id) && seen.add(movie.id));
};

// Score à partir des infos présentes dans les résultats de recherche (titre, année)
const baseScore = (movie, film, index) => {
  let score = 0;
  // Comparaison sans espaces : "Old Boy" et "Oldboy" sont le même titre
  const compact = (text) => normalize(text).replace(/ /g, '');
  const wanted = compact(film.title);
  const titles = [compact(movie.title), compact(movie.original_title)];

  if (titles.includes(wanted)) score += 3;
  else if (titles.some((t) => t && (t.includes(wanted) || wanted.includes(t)))) score += 1;

  const year = Number(film.releaseYear);
  const movieYear = Number(movie.release_date?.slice(0, 4));
  if (year && movieYear) {
    const diff = Math.abs(year - movieYear);
    if (diff === 0) score += 3;
    else if (diff === 1) score += 1.5;
    else score -= 2;
  }

  // Léger bonus selon le classement TMDB (pertinence + popularité) pour départager
  return score + Math.max(0, 1 - index * 0.1);
};

// Score à partir du casting et des pays de production (nécessite un appel détail par candidat)
const detailsScore = (details, film) => {
  let score = 0;
  const crew = details.credits?.crew || [];
  const cast = (details.credits?.cast || []).map((a) => normalize(a.name));

  if (film.director) {
    const directors = crew.filter((c) => c.job === 'Director').map((c) => normalize(c.name));
    if (directors.includes(normalize(film.director))) score += 5;
  }

  const actors = (film.actors || []).map(normalize).filter(Boolean);
  score += Math.min(3, actors.filter((a) => cast.includes(a)).length) * 2;

  const origin = normalize(film.origin);
  if (origin) {
    const codes = [
      ...(details.origin_country || []),
      ...(details.production_countries || []).map((c) => c.iso_3166_1),
    ];
    const names = codes.map((code) => normalize(regionNames.of(code)));
    if (codes.includes(ORIGIN_ALIASES[origin]) || names.includes(origin)) score += 2;
  }

  return score;
};

// Renvoie le film TMDB qui correspond le mieux, ou null.
// `film` : { title, releaseYear?, director?, actors?, origin? } (un document Film convient).
const findBestMatch = async (film) => {
  const candidates = await searchCandidates(film.title, film.releaseYear);
  if (!candidates.length) return null;

  const scored = candidates
    .map((movie, index) => ({ movie, score: baseScore(movie, film, index) }))
    .sort((a, b) => b.score - a.score);

  const hasPeopleInfo = film.director || film.actors?.length || film.origin;
  if (hasPeopleInfo && scored.length > 1) {
    // Les infos de casting départagent les meilleurs candidats ; un échec ici n'est pas bloquant
    const top = scored.slice(0, MAX_DETAILED_CANDIDATES);
    const details = await Promise.allSettled(
      top.map(({ movie }) => tmdbGet(`/movie/${movie.id}`, { append_to_response: 'credits' }, DETAILS_TIMEOUT_MS))
    );
    details.forEach((result, i) => {
      if (result.status === 'fulfilled') top[i].score += detailsScore(result.value, film);
    });
    scored.sort((a, b) => b.score - a.score);
  }

  return scored[0].movie;
};

// Renvoie le poster_path TMDB le plus probable pour ce film, ou null.
// Accepte un titre seul (ancien usage) ou un objet film avec ses infos.
// Lève une erreur si TMDB répond mal ou ne répond pas à temps lors de la recherche.
const fetchPosterPath = async (filmOrTitle) => {
  const film = typeof filmOrTitle === 'string' ? { title: filmOrTitle } : filmOrTitle;
  if (!process.env.TMDB_API_KEY || !film?.title) return null;

  const match = await findBestMatch(film);
  return match?.poster_path ?? null;
};

module.exports = { fetchPosterPath, findBestMatch };
