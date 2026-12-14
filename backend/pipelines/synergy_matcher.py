"""Croisement spatial entre les usines BITD et les bassins industriels énergétiques UE."""

from __future__ import annotations

import math
from typing import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import IS_POSTGIS
from app.models import EnergyBasin, Facility
from app.schemas import SynergyMatch


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calcule la distance orthodromique en kilomètres entre deux points WGS84."""
    earth_radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * earth_radius_km * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_spatial_synergies(
    db: Session,
    max_distance_km: float = 150.0,
    regulation_code: str | None = None,
) -> list[SynergyMatch]:
    """
    Identifie les synergies territoriales entre sites BITD et bassins énergétiques européens.
    Utilise PostGIS (ST_Distance sur géographie) lorsque PostgreSQL/PostGIS est actif,
    et bascule sur un calcul Haversine précis en mode SQLite local.
    """
    if IS_POSTGIS:
        return _compute_postgis_synergies(db, max_distance_km, regulation_code)
    return _compute_haversine_synergies(db, max_distance_km, regulation_code)


def _compute_postgis_synergies(
    db: Session,
    max_distance_km: float,
    regulation_code: str | None,
) -> list[SynergyMatch]:
    """Requête spatiale native PostGIS."""
    distance_m = func.ST_Distance(
        func.Geography(Facility.geom),
        func.Geography(EnergyBasin.geom),
    ).label("distance_m")

    stmt = (
        select(Facility, EnergyBasin, distance_m)
        .join(
            EnergyBasin,
            func.ST_DWithin(
                func.Geography(Facility.geom),
                func.Geography(EnergyBasin.geom),
                max_distance_km * 1000.0,
            ),
        )
        .order_by(distance_m.asc())
    )

    rows = db.execute(stmt).all()
    matches: list[SynergyMatch] = []
    for facility, basin, dist_m in rows:
        if regulation_code and regulation_code not in basin.regulation_codes:
            continue
        matches.append(
            SynergyMatch(
                facility_id=facility.facility_id,
                facility_name=facility.facility_name,
                company_parent=facility.company_parent,
                country_iso2=facility.country_iso2,
                basin_id=basin.basin_id,
                basin_name=basin.name,
                distance_km=round(float(dist_m) / 1000.0, 1),
                regulation_codes=list(basin.regulation_codes),
                shared_infrastructure_focus=basin.infrastructure_focus,
            )
        )
    return matches


def _compute_haversine_synergies(
    db: Session,
    max_distance_km: float,
    regulation_code: str | None,
) -> list[SynergyMatch]:
    """Fallback de croisement spatial Haversine pour le mode SQLite local."""
    facilities: Sequence[Facility] = db.scalars(select(Facility)).all()
    basins: Sequence[EnergyBasin] = db.scalars(select(EnergyBasin)).all()

    matches: list[SynergyMatch] = []
    for facility in facilities:
        for basin in basins:
            if regulation_code and regulation_code not in basin.regulation_codes:
                continue
            dist = haversine_km(
                facility.latitude,
                facility.longitude,
                basin.latitude,
                basin.longitude,
            )
            if dist <= max_distance_km:
                matches.append(
                    SynergyMatch(
                        facility_id=facility.facility_id,
                        facility_name=facility.facility_name,
                        company_parent=facility.company_parent,
                        country_iso2=facility.country_iso2,
                        basin_id=basin.basin_id,
                        basin_name=basin.name,
                        distance_km=round(dist, 1),
                        regulation_codes=list(basin.regulation_codes),
                        shared_infrastructure_focus=basin.infrastructure_focus,
                    )
                )

    matches.sort(key=lambda m: m.distance_km)
    return matches
