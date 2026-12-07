"""Build reproducible, provenance-preserving Saudi official-data extracts.

Original publications live in data/saudi-open-data/raw. Extracts are limited to
published values; this script does not impute missing values or infer statistics.
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "data/saudi-open-data"


def sha(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def write_csv(name: str, rows: list[dict]) -> tuple[Path, list[str]]:
    path = BASE / "processed" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    columns = list(rows[0])
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    return path, columns


def measure(dataset: str, title: str, value, unit: str, population: str,
            period: str, geography: str = "Kingdom of Saudi Arabia", **extra) -> dict:
    return {"dataset_id": dataset, "indicator": title, "value": value,
            "unit": unit, "population_denominator": population,
            "reporting_period": period, "geography": geography,
            "source_table": extra.pop("source_table", "Published indicator"),
            "notes": extra.pop("notes", ""), **extra}


def main() -> None:
    (BASE / "processed").mkdir(parents=True, exist_ok=True)
    records: list[dict] = []

    ict = [
        measure("DS03", "Individuals aged 15–74 using internet", 99.0, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Internet use among males", 99.0, "% of male individuals", "Male individuals aged 15–74", "2025"),
        measure("DS03", "Internet use among females", 98.9, "% of female individuals", "Female individuals aged 15–74", "2025"),
        measure("DS03", "Internet use among Saudis", 99.3, "% of Saudi individuals", "Saudi individuals aged 15–74", "2025"),
        measure("DS03", "Internet use among non-Saudis", 98.6, "% of non-Saudi individuals", "Non-Saudi individuals aged 15–74", "2025"),
        measure("DS03", "Internet used at home", 98.7, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Internet used while traveling or on the move", 48.7, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Internet use at least once daily", 96.8, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Mobile phone used to access internet", 98.4, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Tablet used to access internet", 9.9, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Laptop used to access internet", 8.6, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Watch online video content", 79.4, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Listen to online audio content", 32.0, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Use internet for gaming", 11.5, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Participate in social media networks", 96.2, "% of internet users", "Internet users aged 15–74", "2025"),
        measure("DS03", "Purchase goods and services online", 71.0, "% of individuals", "Individuals aged 15–74", "2025"),
        measure("DS03", "Saudi individuals purchasing online", 80.2, "% of Saudi individuals", "Saudi individuals aged 15–74", "2025"),
    ]
    p, cols = write_csv("03_ict_behavior.csv", ict)
    records.append({"id": "DS03", "title": "ICT Access and Usage Statistics by Households and Individuals 2025",
        "title_ar": "إحصاءات النفاذ إلى تقنية المعلومات والاتصالات واستخدامها للأسر والأفراد 2025",
        "publisher": "General Authority for Statistics (GASTAT)",
        "source_url": "https://www.stats.gov.sa/documents/20117/2435267/ICT%2BAccess%2Band%2BUsage%2B2025-EN.pdf/d91fc7dd-2f2e-ee1a-248c-c8f38102ef01?t=1767603674645",
        "direct_download_url": "https://www.stats.gov.sa/documents/20117/2435267/ICT%2BAccess%2Band%2BUsage%2B2025-EN.pdf/d91fc7dd-2f2e-ee1a-248c-c8f38102ef01?t=1767603674645",
        "publication_date": "2026-01-05", "reporting_period": "2025", "retrieval_date": date.today().isoformat(),
        "license": "GASTAT terms of use; confirm reuse terms for redistribution", "file_format": "PDF source; CSV extract",
        "record_count": len(ict), "column_definitions": {c: c.replace("_", " ") for c in cols},
        "measurement_units": sorted({x["unit"] for x in ict}), "population_denominator": "Varies by indicator; explicitly recorded per row",
        "geographic_coverage": "Kingdom of Saudi Arabia; national aggregates in the extracted publication summary",
        "sha256": sha(BASE / "raw/gastat_ict_access_usage_2025.pdf"), "raw_file":"gastat_ict_access_usage_2025.pdf", "missing_values": [],
        "data_quality_assessment": "Values transcribed from official GASTAT 2025 publication text; denominator preserved by indicator.",
        "limitations": "This extract represents only values explicitly stated in the publication summary; it is not the full downloadable tables workbook. Percentages have different denominators as indicated.",
        "assigned_departments": ["customer_experience", "product", "marketing", "data_science", "network"],
        "supported_simulation_configurations": ["saudi_general_consumers", "heavy_mobile_internet_users", "gamers", "digital_shoppers"] , "normalized_file": "03_ict_behavior.csv", "language": "en"})

    internet = [
        measure("DS02", "Internet penetration", 99.6, "% of population", "Kingdom population", "2025", source_table="Internet Penetration"),
        measure("DS02", "Internet penetration age 10–19", 99.8, "% of age group", "Population aged 10–19", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet penetration age 20–29", 99.9, "% of age group", "Population aged 20–29", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet penetration age 30–39", 100.0, "% of age group", "Population aged 30–39", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet penetration age 40–49", 99.9, "% of age group", "Population aged 40–49", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet penetration age 50–59", 99.8, "% of age group", "Population aged 50–59", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet penetration age 60–74", 92.8, "% of age group", "Population aged 60–74", "2025", source_table="Internet Penetration by Age Group"),
        measure("DS02", "Internet users online 7+ hours daily", 61.3, "% of internet users", "Internet users", "2025", source_table="Daily Internet Usage"),
        measure("DS02", "Internet users online 3–6 hours daily", 34.1, "% of internet users", "Internet users", "2025", source_table="Daily Internet Usage"),
        measure("DS02", "Internet users online under 3 hours daily", 4.6, "% of internet users", "Internet users", "2025", source_table="Daily Internet Usage"),
        measure("DS02", "Average mobile data consumption per person", 53, "GB / person / month", "Population using mobile internet (CST report definition)", "2025", source_table="Mobile Internet Consumption"),
        measure("DS02", "Mobile median download speed", 216, "Mbps", "Ookla Speedtest Intelligence measurements", "2025", source_table="Mobile Internet Speeds"),
        measure("DS02", "Mobile median upload speed", 18, "Mbps", "Ookla Speedtest Intelligence measurements", "2025", source_table="Mobile Internet Speeds"),
        measure("DS02", "Mobile median latency", 24, "ms", "Ookla Speedtest Intelligence measurements", "2025", source_table="Mobile Internet Speeds"),
        measure("DS02", "Fixed median download speed", 151, "Mbps", "Ookla Speedtest Intelligence measurements", "2025", source_table="Fixed Internet Speeds"),
        measure("DS02", "Fixed median upload speed", 73, "Mbps", "Ookla Speedtest Intelligence measurements", "2025", source_table="Fixed Internet Speeds"),
        measure("DS02", "Fixed median latency", 8, "ms", "Ookla Speedtest Intelligence measurements", "2025", source_table="Fixed Internet Speeds"),
        measure("DS02", "AI tools adoption", 45.2, "% of internet users", "Internet users in Kingdom", "2025", source_table="Digital Activities"),
        measure("DS02", "Online shopping adoption", 76.9, "% of internet users", "Internet users in Kingdom", "2025", source_table="Digital Activities"),
    ]
    p, cols = write_csv("02_internet_usage.csv", internet)
    records.append({"id":"DS02","title":"Saudi Internet Report 2025","title_ar":"إنترنت السعودية 2025","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/en/knowledge-center/reports/saudi-internet-report-25-dashboard","direct_download_url":None,
        "publication_date":"2026","reporting_period":"2025","retrieval_date":date.today().isoformat(),"license":"CST website terms; verify reuse terms","file_format":"Official dashboard and report statistical extract; CSV",
        "record_count":len(internet),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in internet}),"population_denominator":"Varies; stated per indicator. Speed measures based on Ookla Speedtest Intelligence data.","geographic_coverage":"Kingdom of Saudi Arabia; regional table available in source for specified indicators",
        "sha256":None,"missing_values":[],"data_quality_assessment":"Values transcribed from CST 2025 report/dashboard; exact periods and units are preserved. Internal arithmetic for daily-use groups sums to 100%.",
        "limitations":"The dashboard source page is JS-rendered. Aggregate values are not individual-level behavior. The 53GB definition is CST's reported per-person monthly average; do not infer a user-level distribution.","assigned_departments":["customer_experience","network","product","marketing","data_science","executive"],"supported_simulation_configurations":["saudi_general_consumers","heavy_mobile_internet_users","digital_shoppers"],"normalized_file":"02_internet_usage.csv","language":"en"})

    cx = []
    providers = ["stc", "Mobily", "Zain", "Salam", "GO Telecom", "Beyond ONE", "Lebara", "Red Bull Mobile", "Salam Mobile"]
    core = {
        "CSAT": ([83,80,79,79,72,87,85,73,78], "%", "provider survey respondents in applicable service classes"),
        "NPS": ([71,64,68,44,39,69,71,40,58], "points", "provider survey respondents in applicable service classes"),
        "CES": ([87,85,87,78,77,86,87,81,84], "%", "provider survey respondents in applicable service classes"),
        "Escalated complaints to CST": ([5,10,27,231,21,3,2,18,33], "complaints / 100,000 subscriptions", "subscriptions for each provider as defined by CST"),
        "Branch satisfaction": ([82,81,84,71,68,74,77,73,73], "%", "respondents using applicable provider branch channel"),
        "Call-center satisfaction": ([77,79,77,65,70,81,77,66,71], "%", "respondents using applicable provider call-center channel"),
        "Digital-channel satisfaction": ([81,79,80,73,73,81,79,67,75], "%", "respondents using applicable provider digital channel"),
    }
    for indicator, (values, unit, denominator) in core.items():
        for provider, value in zip(providers, values):
            cx.append(measure("DS01", indicator, value, unit, denominator, "2025",
                              source_table="Official CST CX Index 2025 indexed report content", provider=provider))
    service_quality = {
        "stc": [81,76,82,71], "Mobily": [80,79,81,79], "Zain": [79,80,79,73],
        "Salam": [None,None,70,68], "GO Telecom": [None,None,None,58],
        "Beyond ONE": [79,79,77,None], "Lebara": [None,None,75,None],
        "Red Bull Mobile": [None,None,65,None], "Salam Mobile": [73,60,70,None],
    }
    value_for_money = {
        "stc": [75,72,78,71], "Mobily": [78,78,80,71], "Zain": [78,80,82,78],
        "Salam": [None,None,85,69], "GO Telecom": [None,None,None,71],
        "Beyond ONE": [81,83,82,None], "Lebara": [None,None,82,None],
        "Red Bull Mobile": [None,None,81,None], "Salam Mobile": [88,87,88,None],
    }
    categories = ["Mobile voice", "Dedicated data", "Bundled services", "Fixed broadband"]
    for indicator, matrix in (("Service quality",service_quality),("Value for money",value_for_money)):
        for provider, values in matrix.items():
            for category, value in zip(categories, values):
                if value is not None:
                    cx.append(measure("DS01", f"{indicator} — {category}", value, "%", "provider survey respondents in applicable service class", "2025",
                                      source_table="Official CST CX Index 2025 indexed report content", provider=provider))
    p, cols = write_csv("01_customer_experience.csv", cx)
    records.append({"id":"DS01","title":"Telecommunications User Experience Indicators CX Index 2025","title_ar":"تقرير مؤشرات تجربة المستخدمين في قطاع الاتصالات CX Index 2025","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/knowledge-center/reports/cx-index-2025","direct_download_url":None,"publication_date":"2026-07-12","reporting_period":"Field surveys during 2025","retrieval_date":date.today().isoformat(),"license":"CST website terms; verify reuse terms",
        "file_format":"Official indexed report content; normalized CSV extract","record_count":len(cx),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in cx}),"population_denominator":"Indicator- and service-specific survey respondents or subscriptions, stated per row","geographic_coverage":"Kingdom of Saudi Arabia; nine providers stated by CST",
        "sha256":None,"missing_values":["Channel and service-class figures shown as NA by the report are omitted, not imputed"],"data_quality_assessment":"Provider-level core indicators, channels, service quality and value-for-money values transcribed from CST official indexed report content; provider and service-class labels retained.",
        "limitations":"The official page's underlying downloadable file was not retrievable through direct HTTP and the saved generic shell is not the report. This extract uses content indexed from CST's official report page. Provider aggregates may cover different applicable service classes; do not treat channel/user denominators as identical. Missing NA cells are not imputed.","assigned_departments":["customer_experience","product","marketing","compliance","executive","data_science"],"supported_simulation_configurations":["customer_experience_benchmarking"],"normalized_file":"01_customer_experience.csv","language":"en"})

    hajj_pop = [
        measure("DS07", "Total pilgrims", 1673230, "pilgrims", "All pilgrims recorded for Hajj 1446H/2025", "2025 / 1446H"),
        measure("DS07", "External pilgrims", 1506576, "pilgrims", "All pilgrims recorded for Hajj 1446H/2025", "2025 / 1446H"),
        measure("DS07", "Internal pilgrims", 166654, "pilgrims", "All pilgrims recorded for Hajj 1446H/2025", "2025 / 1446H"),
        measure("DS07", "Male pilgrims", 877841, "pilgrims", "All pilgrims recorded for Hajj 1446H/2025", "2025 / 1446H"),
        measure("DS07", "Female pilgrims", 795389, "pilgrims", "All pilgrims recorded for Hajj 1446H/2025", "2025 / 1446H"),
        measure("DS07", "Nationalities represented", 171, "nationalities (approximately)", "External pilgrims recorded", "2025 / 1446H", notes="Publication says approximately 171."),
        measure("DS07", "Workers in Hajj season", 420070, "workers", "Public, private and security sectors in holy sites", "2025 / 1446H"),
    ]
    p, cols = write_csv("07_pilgrim_population.csv", hajj_pop)
    records.append({"id":"DS07","title":"Hajj Statistics Publication 2025","title_ar":"نشرة إحصاءات الحج 2025","publisher":"General Authority for Statistics (GASTAT)",
        "source_url":"https://www.stats.gov.sa/documents/20117/2435281/Hajj%2BStatistics%2BPublication%2B2025EN%2B%281%29.pdf/cd9c6a52-fe82-4f4e-69ed-edb60f6ea11c","direct_download_url":"https://www.stats.gov.sa/documents/20117/2435281/Hajj%2BStatistics%2BPublication%2B2025EN%2B%281%29.pdf/cd9c6a52-fe82-4f4e-69ed-edb60f6ea11c",
        "publication_date":"2025","reporting_period":"2025 / 1446H","retrieval_date":date.today().isoformat(),"license":"GASTAT terms of use; confirm reuse terms for redistribution","file_format":"PDF source; CSV extract","record_count":len(hajj_pop),
        "column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in hajj_pop}),"population_denominator":"Administrative counts; denominator stated per indicator","geographic_coverage":"Hajj within the Kingdom; arrival via all entry points",
        "sha256":sha(BASE/"raw/gastat_hajj_statistics_2025.pdf"),"raw_file":"gastat_hajj_statistics_2025.pdf","missing_values":[],"data_quality_assessment":"Official administrative statistics from Ministry of Interior records, as described by GASTAT.","limitations":"Annual snapshot; no individual-level records. Secondary DataSaudi page showed conflicting figures; not merged. The published text has an internal inconsistency in Makkah Route figures; those values are excluded.",
        "assigned_departments":["hajj_umrah","finance","network","product","marketing","executive","data_science"],"supported_simulation_configurations":["international_pilgrims","domestic_pilgrims","pilgrim_arrivals"],"normalized_file":"07_pilgrim_population.csv","language":"en"})

    arrivals = [
        measure("DS08", "International pilgrims arriving by air", 1435017, "pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
        measure("DS08", "International pilgrims arriving by land", 66465, "pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
        measure("DS08", "International pilgrims arriving by sea", 5094, "pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
        measure("DS08", "Air arrival share", 95.3, "% of external pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
        measure("DS08", "Land arrival share", 4.4, "% of external pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
        measure("DS08", "Sea arrival share", 0.3, "% of external pilgrims", "External pilgrims", "2025 / 1446H", source_table="External pilgrims by method of arrival"),
    ]
    p, cols = write_csv("08_pilgrim_arrivals.csv", arrivals)
    records.append({"id":"DS08","title":"International Pilgrims by Method of Arrival (from Hajj Statistics Publication 2025)","title_ar":"الحجاج القادمون من الخارج حسب منفذ الوصول","publisher":"General Authority for Statistics (GASTAT)",
        "source_url":"https://www.stats.gov.sa/documents/20117/2435281/Hajj%2BStatistics%2BPublication%2B2025EN%2B%281%29.pdf/cd9c6a52-fe82-4f4e-69ed-edb60f6ea11c","direct_download_url":"https://www.stats.gov.sa/documents/20117/2435281/Hajj%2BStatistics%2BPublication%2B2025EN%2B%281%29.pdf/cd9c6a52-fe82-4f4e-69ed-edb60f6ea11c",
        "publication_date":"2025","reporting_period":"2025 / 1446H","retrieval_date":date.today().isoformat(),"license":"GASTAT terms of use; confirm reuse terms for redistribution","file_format":"PDF source; CSV extract","record_count":len(arrivals),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in arrivals}),
        "population_denominator":"External pilgrims only","geographic_coverage":"Entry ports to the Kingdom","sha256":sha(BASE/"raw/gastat_hajj_statistics_2025.pdf"),"raw_file":"gastat_hajj_statistics_2025.pdf","missing_values":[],"data_quality_assessment":"Counts and percentages are published in the same official GASTAT publication; counts sum to 1,506,576.",
        "limitations":"A distinct statistical table within the same publication, not counted as another original downloaded file. Annual; no origin-country breakdown in this extract.","assigned_departments":["hajj_umrah","network","product","marketing","finance"],"supported_simulation_configurations":["international_pilgrims","pilgrim_arrivals"],"normalized_file":"08_pilgrim_arrivals.csv","language":"en"})

    hajj_telecom = [
        measure("DS06", "Voice calls during Hajj season", 181.2, "million calls", "Local and international calls in Makkah and Holy Sites", "2025 / 1446H", source_table="CST Hajj season telecom indicators", notes="CST source reports over 181.2 million; value stored as the published lower-bound figure."),
        measure("DS06", "Average daily mobile data consumption per user", 1259, "MB / user / day", "Users during Hajj season; CST source denominator", "2025 / 1446H", source_table="CST Hajj season telecom indicators"),
        measure("DS06", "Mobile internet speed during Hajj season", 297, "Mbps", "CST network performance measure during Hajj season", "2025 / 1446H", source_table="CST Hajj season telecom indicators"),
        measure("DS06", "Mobile internet speed increase versus previous Hajj", 32, "%", "CST network performance measure versus previous Hajj season", "2025 / 1446H", source_table="CST Hajj season telecom indicators"),
        measure("DS06", "Local calls on Eid al-Adha", 19.1, "million calls", "Calls in Makkah and Holy Sites on 7 June 2025", "2025-06-07", source_table="CST Eid al-Adha Hajj indicators"),
        measure("DS06", "International calls on Eid al-Adha", 3.2, "million calls", "Calls in Makkah and Holy Sites on 7 June 2025", "2025-06-07", source_table="CST Eid al-Adha Hajj indicators"),
        measure("DS06", "Mobile internet download speed on Eid al-Adha", 299, "Mbps", "CST measure in Makkah and Holy Sites", "2025-06-07", source_table="CST Eid al-Adha Hajj indicators"),
        measure("DS06", "Daily data consumption per capita on Eid al-Adha", 1229, "MB / person / day", "CST measure in Makkah and Holy Sites", "2025-06-07", source_table="CST Eid al-Adha Hajj indicators"),
        measure("DS06", "5G coverage in Makkah, Madinah and Holy Sites", 99, "% coverage", "CST reported coverage in named locations", "2025 Hajj preparations", source_table="CST Hajj preparations", notes="Preparation-period reported indicator."),
        measure("DS06", "4G coverage in Makkah, Madinah and Holy Sites", ">99", "% coverage", "CST reported coverage in named locations", "2025 Hajj preparations", source_table="CST Hajj preparations", notes="CST wording is exceeded 99%; preserved as string lower-bound, not converted to exactly 99%."),
        measure("DS06", "Wi-Fi access points across Makkah, Madinah and Holy Sites", 10500, "access points (more than)", "CST preparations across named locations", "2025 Hajj preparations", source_table="CST Hajj preparations", notes="CST reports more than 10,500; preserved as lower-bound description."),
    ]
    p, cols = write_csv("06_hajj_telecommunications.csv", hajj_telecom)
    records.append({"id":"DS06","title":"Hajj Season Telecommunications Indicators 2025","title_ar":"مؤشرات الاتصالات خلال موسم الحج 2025","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/en/media-center/news/N2025060801","direct_download_url":None,"publication_date":"2025-06-08","reporting_period":"Hajj 1446H / 2025 and Eid al-Adha date-specific measures","retrieval_date":date.today().isoformat(),"license":"CST website terms; verify reuse terms",
        "file_format":"Official CST statistical news releases; CSV extract","record_count":len(hajj_telecom),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in hajj_telecom}),"population_denominator":"Different event scopes; stated per row","geographic_coverage":"Makkah, Madinah and Holy Sites where specified",
        "sha256":None,"missing_values":[],"data_quality_assessment":"Direct source records include season-wide, Eid date-specific, and pre-event readiness measures. Distinct periods/scopes kept separate.",
        "limitations":"Do not sum overlapping call or data indicators across measures. The Eid subset and seasonal whole-period numbers are different scopes. User average and coverage denominators are source-defined.","assigned_departments":["hajj_umrah","network","finance","product","executive"],"supported_simulation_configurations":["international_pilgrims","domestic_pilgrims","hajj_peak_demand"],"normalized_file":"06_hajj_telecommunications.csv","language":"en"})

    econ = [
        measure("DS09", "Average monthly household disposable income", 11839, "SAR / household / month", "Households in 2023 survey", "2023"),
        measure("DS09", "Average monthly household consumption expenditure", 10884, "SAR / household / month", "Households in 2023 survey", "2023"),
        measure("DS09", "Average monthly household final monetary consumption expenditure", 9426, "SAR / household / month", "Households in 2023 survey", "2023"),
        measure("DS09", "Saudi average monthly household disposable income", 18056, "SAR / household / month", "Saudi households in 2023 survey", "2023"),
        measure("DS09", "Non-Saudi average monthly household disposable income", 5428, "SAR / household / month", "Non-Saudi households in 2023 survey", "2023"),
        measure("DS09", "Information and communication share of household final monetary consumption expenditure", 5.1, "% of household final monetary consumption expenditure", "Households in 2023 survey", "2023", notes="Published COICOP category; not telecom-only spend."),
        measure("DS09", "Household survey sample size", 122325, "households", "Households sampled from Saudi Census 2022 frame", "2023"),
    ]
    p, cols = write_csv("09_household_expenditure.csv", econ)
    records.append({"id":"DS09","title":"Household Income and Consumption Expenditure Survey Publication 2023","title_ar":"نشرة إحصاءات دخل وإنفاق الأسرة 2023","publisher":"General Authority for Statistics (GASTAT)",
        "source_url":"https://www.stats.gov.sa/documents/20117/0/Household%2BIncome%2Band%2BConsumption%2BExpenditure%2BSurvey23%2BEN.pdf/c289343c-4af7-7f49-a8c5-9d8c56a91586","direct_download_url":"https://www.stats.gov.sa/documents/20117/0/Household%2BIncome%2Band%2BConsumption%2BExpenditure%2BSurvey23%2BEN.pdf/c289343c-4af7-7f49-a8c5-9d8c56a91586",
        "publication_date":"2024","reporting_period":"2023","retrieval_date":date.today().isoformat(),"license":"GASTAT terms of use; confirm reuse terms for redistribution","file_format":"PDF source; CSV extract","record_count":len(econ),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in econ}),
        "population_denominator":"Households in the 2023 survey unless otherwise stated","geographic_coverage":"Kingdom of Saudi Arabia","sha256":sha(BASE/"raw/gastat_household_income_expenditure_2023.pdf"),"raw_file":"gastat_household_income_expenditure_2023.pdf","missing_values":[],"data_quality_assessment":"Published national-level survey estimates; sample size and economic concepts documented by GASTAT.",
        "limitations":"Not provider revenues or costs. Information and communication category is broader than telecom. Regional income/expenditure breakdown not included in this extract.","assigned_departments":["finance","accounting","product","data_science","executive"],"supported_simulation_configurations":["affordability_constrained","saudi_general_consumers"],"normalized_file":"09_household_expenditure.csv","language":"en"})

    violations = [
        measure("DS10", "Reports referred to committees", 1219, "cases", "Reports referred in 2025", "2025", source_table="Executive summary"),
        measure("DS10", "Cases concerning service providers", 626, "cases", "Reports referred in 2025", "2025", source_table="Reports by party reported against"),
        measure("DS10", "Cases concerning others", 593, "cases", "Reports referred in 2025", "2025", source_table="Reports by party reported against"),
        measure("DS10", "Decisions issued", 1050, "decisions", "Committee decisions issued since start of 2025", "2025", source_table="Executive summary"),
        measure("DS10", "Decisions against service providers", 494, "decisions", "Committee decisions issued in 2025", "2025", source_table="Decisions by party"),
        measure("DS10", "Decisions against others", 556, "decisions", "Committee decisions issued in 2025", "2025", source_table="Decisions by party"),
        measure("DS10", "Total fines imposed", 148750855, "SAR", "All fines imposed by committees in 2025", "2025", source_table="Executive summary"),
        measure("DS10", "Cable cuts violations", 385, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Other Act-provision violations", 186, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Number portability violations", 137, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Failure to provide information violations", 123, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Infrastructure violations", 66, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Complaint violations", 63, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
        measure("DS10", "Promotional offer violations", 42, "decisions", "Decisions issued by violation type in 2025", "2025", source_table="Decisions by type"),
    ]
    p, cols = write_csv("10_regulatory_violations.csv", violations)
    records.append({"id":"DS10","title":"Telecom Act Violations Committee Annual Report 2025","title_ar":"التقرير السنوي للجان النظر في مخالفات نظام الاتصالات 2025","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/en/knowledge-center/reports/telecom-violations-committee-report-25","direct_download_url":None,"publication_date":"2026-05-17","reporting_period":"2025","retrieval_date":date.today().isoformat(),"license":"CST website terms of use; verify reuse terms","file_format":"Official HTML report summary; CSV extract",
        "record_count":len(violations),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in violations}),"population_denominator":"Committee cases/decisions; denominator stated per row","geographic_coverage":"Kingdom of Saudi Arabia","sha256":None,"missing_values":[],
        "data_quality_assessment":"Values transcribed from CST's official report summary including category table.","limitations":"The CST report URL serves a generic page shell to direct HTTP retrieval in this environment; source was verified via the official CST indexed report page. Fine totals and published-decision subsets have different scopes. This extract is summary-level.",
        "assigned_departments":["compliance","customer_experience","network","executive","data_science"],"supported_simulation_configurations":[],"normalized_file":"10_regulatory_violations.csv","language":"en"})

    regional = [
        measure("DS04", "Internet penetration", v, "% of population", "Regional population, CST report indicator", "2025", geography=region, source_table="Internet Penetration by Region")
        for region, v in [("Al Madinah",100.0),("Eastern",100.0),("Hail",100.0),("Makkah",100.0),("Riyadh",100.0),
                          ("Al Jawf",99.8),("Tabuk",99.7),("Al Qassim",99.6),("Northern Borders",99.6),
                          ("Najran",99.3),("Al Baha",99.1),("Jazan",98.8),("Aseer",98.5)]
    ]
    p, cols = write_csv("04_regional_ict.csv", regional)
    records.append({"id":"DS04","title":"Saudi Internet Report 2025 Regional Internet Penetration Indicators","title_ar":"مؤشرات انتشار استخدام الإنترنت حسب المنطقة 2025","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/en/knowledge-center/reports/saudi-internet-report-25-dashboard","direct_download_url":"https://www.cst.gov.sa/en/knowledge-center/reports/saudi-internet-report-25-dashboard","publication_date":"2026","reporting_period":"2025","retrieval_date":date.today().isoformat(),"license":"CST website terms; verify reuse terms","file_format":"Official dashboard statistical extract; CSV","record_count":len(regional),
        "column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":["% of population"],"population_denominator":"Region-specific population denominator as defined in CST report","geographic_coverage":"13 Saudi administrative regions","sha256":None,"missing_values":[],
        "data_quality_assessment":"13 regional values directly reported on CST Saudi Internet Report 2025 page; values kept as reported.","limitations":"The CST dashboard is JS-rendered to this retrieval client; regional indicator is internet penetration only, not household access or coverage. Some reported values show exactly 100% and should be read as rounded source statistics.",
        "assigned_departments":["customer_experience","network","marketing","data_science","executive"],"supported_simulation_configurations":["regional_customer_populations","saudi_general_consumers"],"normalized_file":"04_regional_ict.csv","language":"en"})

    network = [
        measure("DS05", "Mobile median download speed",216,"Mbps","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Mobile median upload speed",18,"Mbps","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Mobile median latency",24,"ms","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Fixed median download speed",151,"Mbps","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Fixed median upload speed",73,"Mbps","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Fixed median latency",8,"ms","Ookla Speedtest Intelligence measurements","2025",source_table="Saudi Internet Report 2025"),
        measure("DS05", "Median download speed for fiber-optic home internet",185,"Mbps","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median download speed for home 5G",104,"Mbps","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median download speed for copper DSL",9,"Mbps","DSL subscribers; under 3% of fixed wired subscribers","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median upload speed for fiber-optic home internet",95,"Mbps","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median upload speed for home 5G",20,"Mbps","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median upload speed for copper DSL",1,"Mbps","DSL subscribers; under 3% of fixed wired subscribers","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median latency for fiber-optic home internet",6,"ms","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median latency for home 5G",24,"ms","Meqyas/Ookla fixed service measures","First half of 2026",source_table="Meqyas dashboard"),
        measure("DS05", "Median latency for copper DSL",30,"ms","DSL subscribers; under 3% of fixed wired subscribers","First half of 2026",source_table="Meqyas dashboard"),
    ]
    p, cols = write_csv("05_network_performance.csv", network)
    records.append({"id":"DS05","title":"Meqyas and Saudi Internet Report Network Performance Indicators","title_ar":"مؤشرات أداء الشبكات من مقياس وإنترنت السعودية","publisher":"Communications, Space and Technology Commission (CST)",
        "source_url":"https://www.cst.gov.sa/en/knowledge-center/reports/meqyas-dashboard","direct_download_url":"https://www.cst.gov.sa/en/knowledge-center/reports/meqyas-dashboard","publication_date":"2026","reporting_period":"2025 mobile/fixed national values and First Half 2026 service values; period recorded per row","retrieval_date":date.today().isoformat(),"license":"CST and Ookla source terms; verify reuse terms","file_format":"Official report/dashboard statistical extracts; CSV","record_count":len(network),"column_definitions":{c:c.replace("_"," ") for c in cols},"measurement_units":sorted({x["unit"] for x in network}),"population_denominator":"Speedtest/Meqyas measurement observations; scope noted per row","geographic_coverage":"Kingdom of Saudi Arabia; national values only",
        "sha256":None,"missing_values":[],"data_quality_assessment":"Official CST report and Meqyas dashboard figures; 2025 and 2026 periods retained separately.",
        "limitations":"This snapshot mixes separately labeled periods and cannot be treated as a single time-series point. No operator-specific results or region-level performance were available in captured text. Ookla methodology was adjusted in 2025; source specifies Speedtest Intelligence.",
        "assigned_departments":["network","customer_experience","product","data_science","executive"],"supported_simulation_configurations":["fixed_broadband_customers","regional_customer_populations","hajj_peak_demand"],"normalized_file":"05_network_performance.csv","language":"en"})

    # Archive the exact user-requested/CST source page URL and captured evidence
    # summary, not the site's generic HTML fallback as if it were a report.
    (BASE / "raw/cst_telecom_violations_2025_source.txt").write_text(
        "Official source: https://www.cst.gov.sa/en/knowledge-center/reports/telecom-violations-committee-report-25\n"
        "Officially indexed report title: Telecom Act Violations Committees Annual Report 2025\n"
        "Publication date: 17 May 2026\n"
        "The report page summary and category table were retrieved from the CST page indexed at retrieval time.\n"
        "Note: direct HTTP navigation served the generic CST Service Listing page; this text records provenance and the source URL, not a full report copy.\n",
        encoding="utf-8")
    # DS04 is a regional indicator extract from the same CST Internet Report
    # source page as DS02, not an independent acquired publication.
    manifest = {"schema_version":"1.0","project":"MIRAYA Saudi Open Data","retrieval_date":date.today().isoformat(),"datasets":records,
        "acquisition_status":{"normalized_tables":len(records),"distinct_official_source_products":8,"target_minimum":8,"target_maximum":10,"verified_downloadable_publications":3,"statistical_extract_products":7,
            "not_yet_acquired":[],
            "notes":"Ten normalized topic tables represent eight distinct official source products. DS07/DS08 are distinct tables from one GASTAT Hajj publication. DS02 and DS04 are topic tables from the Saudi Internet Report source; DS05 is the distinct Meqyas product. Three downloadable GASTAT publications are retained as raw PDF assets. The CST CX Index is extracted from indexed content of its official report page; the underlying file was not retrievable and its generic page shell is retained only as a failed file request. The Hajj source is an official-page extract. The violations URL returned a generic page shell; its processed values reflect the official indexed report summary. No unsupported values are fabricated."}}
    for record in records:
        processed_path = BASE / "processed" / record["normalized_file"]
        record["normalized_sha256"] = sha(processed_path)
        if record.get("sha256"):
            record["raw_sha256"] = record.pop("sha256")
        else:
            record.pop("sha256", None)
    path = BASE / "manifests/dataset_manifest.json"
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for record in records:
        (BASE / "metadata" / f"{record['id']}.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (BASE / "snapshots" / f"dataset_manifest_{date.today().isoformat()}.json").write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
    print(json.dumps({"dataset_products":len(records),"manifest":str(path),"files":[r["normalized_file"] for r in records]},indent=2))


if __name__ == "__main__":
    main()
