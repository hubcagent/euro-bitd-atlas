# Euro-BITD & Energy Atlas

Application web interactive et pipeline de données permettant de cartographier les implantations industrielles de la **Base Industrielle et Technologique de Défense (BITD)** sur **8 pays européens** (`FR`, `GB`, `ES`, `IT`, `DE`, `PL`, `SE`, `NO`) et de croiser ces actifs avec les **nouvelles filières énergétiques poussées par l'Union européenne** (NZIA, RED III, EED, CRMA) issues d'EUR-Lex.

## Architecture

```text
euro-bitd-atlas/
├── backend/
│   ├── app/
│   │   ├── main.py              # API FastAPI (GeoJSON, filtres, EUR-Lex, synergies)
│   │   ├── models.py            # Modèles SQLAlchemy + support PostGIS / SQLite fallback
│   │   ├── schemas.py           # Validation Pydantic stricte
│   │   └── database.py          # Connexion PostgreSQL/PostGIS avec fallback SQLite auto
│   ├── pipelines/
│   │   ├── bitd_scraper.py      # Normalisation OSINT des sites BITD
│   │   ├── geocoder.py          # Géocodage hybride (API BAN / Nominatim) + score de confiance
│   │   ├── eurlex_extractor.py  # Requêtage SPARQL EUR-Lex & extraction structurée
│   │   └── synergy_matcher.py   # Croisement spatial PostGIS / Haversine (BITD <-> bassins énergie UE)
│   ├── seed/
│   │   └── initial_bitd_data.json
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── MapCanvas.tsx        # Carte MapLibre GL JS (CartoDB Positron)
│   │   │   ├── FilterSidebar.tsx    # Filtrage multi-entreprises/pays/rôles + export GeoJSON/CSV
│   │   │   ├── FacilityDrawer.tsx   # Fiche détaillée usine au clic
│   │   │   └── EuRegulationTab.tsx  # Veille réglementaire EUR-Lex & besoins d'infrastructures
│   │   ├── types/atlas.ts
│   │   └── App.tsx
│   └── package.json
├── docker-compose.yml
├── start.sh
└── README.md
```

## Démarrage rapide

### Option 1 : Lancement local immédiat (sans Docker, fallback SQLite automatique)

```bash
chmod +x start.sh
./start.sh
```

- **Frontend** : http://localhost:5173
- **API Backend** : http://localhost:8000
- **Documentation OpenAPI (Swagger)** : http://localhost:8000/docs

### Option 2 : Orchestration Docker (PostgreSQL 16 + PostGIS + FastAPI + React)

```bash
docker compose up --build
```

## Endpoints principaux

| Méthode | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | État de l'API et moteur de base de données actif (`postgis` ou `sqlite`) |
| `GET` | `/api/v1/facilities/geojson` | GeoJSON FeatureCollection filtrable par `companies`, `countries`, `roles`, `search` |
| `GET` | `/api/v1/facilities/export/csv` | Export CSV de la sélection filtrée |
| `GET` | `/api/v1/regulations/industries` | Filières énergétiques UE issues d'EUR-Lex (filtrables par `regulation`) |
| `GET` | `/api/v1/regulations/basins/geojson` | Bassins industriels énergétiques UE superposables sur la carte |
| `POST` | `/api/v1/regulations/refresh` | Rafraîchissement à la demande via l'endpoint SPARQL EUR-Lex |
| `GET` | `/api/v1/synergies` | Croisement spatial entre sites BITD et bassins énergétiques UE |
