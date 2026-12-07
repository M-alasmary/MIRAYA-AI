# MIRAYA Saudi Open Data

This directory holds immutable acquired source publications and explicitly labeled statistical extracts for the Saudi Data Observatory. No training or fine-tuning reads this directory automatically. MIM-1 can retrieve normalized rows read-only through the existing knowledge tool.

## Layout

- `raw/` original files as downloaded (do not edit)
- `processed/` UTF-8 BOM CSV extracts with row-level units, denominators, periods and geography
- `metadata/` per-source notes and retrieval records
- `snapshots/` archived copies of manifests/reports for reproducible releases
- `manifests/dataset_manifest.json` machine-readable dataset catalog and SHA-256 provenance
- `validation/` per-dataset quality reports

Run `python scripts/ingest_saudi_open_data.py` with the project Python environment to reproducibly rebuild processed CSVs and the manifest. Missing values are not imputed. A publication extract only contains values explicitly stated by its source.

The current acquisition contains 10 normalized topic tables from eight distinct official statistical source products. Three downloadable official GASTAT publications are preserved as raw PDF files. Several target URLs expose rendered reports or summary tables rather than direct data files. The CX scores are transcribed from CST’s official indexed report content; its source PDF could not be retrieved through direct HTTP. Operator-level/regional Meqyas performance remains unavailable in the acquired extract. The CST violations URL delivered a generic service-list page to direct HTTP retrieval; its processed extract is limited to the indexed official summary/table and the fallback HTML is labeled as such. Household information-and-communication spending is a broad published category, not telecom-only expenditure or provider revenue.

## Source and interpretation rules

The official GASTAT Hajj publication is the primary authority for 2025 pilgrim totals. A secondary DataSaudi display was found to have inconsistent counts; conflicting values are excluded and documented in the manifest. No region-level, operator-level, or customer-experience scores are inferred from national indicators. MIM-1 retrieval must retain each row's source, period, unit and denominator.

This evidence is aggregate and does not describe identified individuals. Simulated customer societies remain synthetic. Public household spending is not internal accounting data. All reuse remains subject to publisher terms.

## Current integration and boundaries

- The Saudi Data Observatory is available at `/data/saudi-open-data/` in the existing application. It reads processed CSVs, shows source/period/denominator/limitations, validated rows and source department destinations, and exports the selected CSV.
- Read-only authenticated API endpoints are `GET /saudi-data/catalog` and `GET /saudi-data/{DS01..DS10}`. The persistent route registry records the manifest-selected destinations without adding new Opportunity Passport assessment slots.
- The existing `saudi_general_consumers` simulation preset uses only the explicitly published GASTAT 2025 digital-use marginal rates (ages 15–74), sampled independently with seed and cohort hash. It makes no individual-level or cross-indicator correlation claims. Remaining behavioral, regional, group, language and economic parameters are illustrative.
- The existing Decision Lab and Node simulation engine remain the authority. MIM-1 retrieval is read-only and cites each row's original source URL, publisher, reporting period and denominator. No training process reads this data directory.

Rebuild extracts with `python scripts/ingest_saudi_open_data.py` and validate with `python scripts/validate_saudi_open_data.py`.
