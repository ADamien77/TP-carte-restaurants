// Création de la carte Leaflet centrée sur la France (46.5, 2.5) zoom 6
const map = L.map('map').setView([46.5, 2.5], 6);

// Fond de carte OpenStreetMap
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap contributors'
}).addTo(map);

// Regroupe les marqueurs dans une couche pour pouvoir les vider facilement
let markersLayer = L.layerGroup().addTo(map);


//  Sélecteurs du DOM
const form = document.getElementById('searchForm');
const cuisineInput = document.getElementById('cuisine');
const depInput = document.getElementById('departement');
const message = document.getElementById('message');
const resultsDiv = document.getElementById('results');


//  Fonction : construire une adresse lisible
function buildAddress(f) {
  if (f.addr_full) return f.addr_full; // Si une adresse complète est fournie

  let parts = [];
  if (f.addr_housenumber) parts.push(f.addr_housenumber);
  if (f.addr_street) parts.push(f.addr_street);

  let line1 = parts.join(" ");
  let line2 = [f.addr_postcode, f.addr_city].filter(Boolean).join(" ");

  return (line1 + " " + line2).trim() || "Adresse non précisée";
}


//  Soumission du formulaire
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  // Nettoyage de la carte et des messages
  markersLayer.clearLayers();
  message.textContent = "";
  resultsDiv.innerHTML = "";

  const cuisine = cuisineInput.value;
  const dep = depInput.value;

  // Vérification des champs obligatoires
  if (!cuisine || !dep) {
    message.textContent = "⚠️ Veuillez renseigner le type de cuisine ET le département.";
    message.className = "error";
    return;
  }

  // Construction de l’URL API (20 résultats max)
  const url = `https://public.opendatasoft.com/api/records/1.0/search/?dataset=osm-france-food-service&refine.cuisine=${encodeURIComponent(cuisine)}&refine.meta_code_dep=${encodeURIComponent(dep)}&rows=20`;

  message.textContent = "⏳ Recherche en cours...";
  message.className = "loading";

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Erreur API (${response.status})`);

    const data = await response.json();
    const results = (data.records || []).slice(0, 20); // sécurité : max 20 résultats

    // Aucun résultat
    if (results.length === 0) {
      message.textContent = "Aucun résultat trouvé pour ce filtre.";
      message.className = "error";
      return;
    }

    // Pour chaque restaurant trouvé
    results.forEach(r => {
      const f = r.fields;

      // Récupération des coordonnées GPS (soit [lat, lon], soit {lat, lon})
      let lat, lon;
      if (Array.isArray(f.meta_geo_point)) {
        [lat, lon] = f.meta_geo_point;
      } else if (f.meta_geo_point && typeof f.meta_geo_point === "object") {
        lat = f.meta_geo_point.lat;
        lon = f.meta_geo_point.lon;
      }
      if (!lat || !lon) return; // si pas de coordonnées → on ignore

      const name = f.name || f.nom || "Nom inconnu";
      const addr = buildAddress(f);
      const cuisineType = f.cuisine || "Non précisée";

      // Création du marqueur Leaflet
      const marker = L.marker([lat, lon]).addTo(markersLayer)
        .bindPopup(`
          <b>${name}</b><br>
          📍 ${addr}<br>
          🍽️ Cuisine : ${cuisineType}
        `);

      // Carte des résultats (sous la carte)
      const card = document.createElement('div');
      card.className = "card";
      card.innerHTML = `
        <h3>${name}</h3>
        <p>📍 ${addr}</p>
        <p>🍽️ Cuisine : ${cuisineType}</p>
      `;

      // Lorsqu'on clique sur la carte → zoom sur le restaurant
      card.addEventListener('click', () => {
        map.setView([lat, lon], 16);
        marker.openPopup();
      });

      resultsDiv.appendChild(card);

      // Debug : log des coordonnées
      console.log(`Restaurant : ${name}`, { lat, lon });
    });

    message.textContent = `${results.length} résultat(s) affiché(s).`;
    message.className = "";

  } catch (err) {
    message.textContent = "❌ Erreur : " + err.message;
    message.className = "error";
  }
});


//  Chargement dynamique des types de cuisine
async function loadCuisines() {
  const url = "https://public.opendatasoft.com/api/records/1.0/search/?dataset=osm-france-food-service&facet=cuisine&rows=0";

  try {
    const response = await fetch(url);
    const data = await response.json();

    const cuisines = data.facet_groups[0].facets;
    const select = document.getElementById('cuisine');

    cuisines.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name;
      select.appendChild(opt);
    });

  } catch (err) {
    console.error("Erreur lors du chargement des cuisines :", err);
  }
}

// Charger les cuisines au démarrage
loadCuisines();
