
import csv
import time
import re
from pathlib import Path
from collections import OrderedDict

from geopy.geocoders import Nominatim
from geopy.extra.rate_limiter import RateLimiter

from db import connect


CSV_FILE = Path("data/bbmp_fix_my_street_aggregated.csv")

DATA_SOURCE = "BBMP_FixMyStreet_2022_Ward"

geolocator = Nominatim(
    user_agent="SmartRoadAI_BBMP_Student_Project"
)

geocode = RateLimiter(
    geolocator.geocode,
    min_delay_seconds=1
)


def clean_name(value):
    return re.sub(r"\s+", " ", value.strip())


def main():

    if not CSV_FILE.exists():
        print("CSV file not found:", CSV_FILE)
        return

    wards = OrderedDict()

    # Read BBMP CSV
    with open(CSV_FILE, "r", encoding="utf-8-sig", newline="") as file:

        reader = csv.DictReader(file)

        required = {"Ward #", "Ward Name", "Complaints"}

        if not required.issubset(reader.fieldnames or []):
            print("CSV columns do not match the expected format.")
            print("Found:", reader.fieldnames)
            return

        for row in reader:

            ward_number = int(row["Ward #"])
            ward_name = clean_name(row["Ward Name"])
            complaints = int(row["Complaints"])

            wards[ward_number] = {
                "ward_number": ward_number,
                "ward_name": ward_name,
                "complaints": complaints
            }

    print("Total wards:", len(wards))
    print(
        "Total complaints:",
        sum(w["complaints"] for w in wards.values())
    )

    print("\nFinding approximate ward map locations...")

    mapped_wards = []

    for ward in wards.values():

        query = (
            f"{ward['ward_name']} ward, "
            "Bengaluru, Karnataka, India"
        )

        try:
            location = geocode(query)

            if location is None:
                print("Could not locate:", ward["ward_name"])
                continue

            lat = location.latitude
            lon = location.longitude

            # Broad Bengaluru coordinate check
            if not (12.5 <= lat <= 13.5 and 77.0 <= lon <= 78.0):
                print("Outside Bengaluru bounds:", ward["ward_name"])
                continue

            mapped_wards.append({
                **ward,
                "lat": lat,
                "lon": lon
            })

            print(
                ward["ward_number"],
                ward["ward_name"],
                "->",
                lat,
                lon,
                "| Complaints:",
                ward["complaints"]
            )

        except Exception as error:
            print("Geocoding error:", ward["ward_name"], error)

    print("\nSuccessfully mapped wards:", len(mapped_wards))

    if not mapped_wards:
        print("No wards mapped. Nothing imported.")
        return

    confirm = input(
        "\nImport these ward-level records into PostgreSQL? (yes/no): "
    )

    if confirm.lower() != "yes":
        print("Import cancelled.")
        return

    now = time.time()

    with connect() as conn:

        # Replace only the earlier import from this dataset.
        conn.execute(
            "DELETE FROM damage WHERE source = ?",
            (DATA_SOURCE,)
        )

        for ward in mapped_wards:

            conn.execute(
                """
                INSERT INTO damage
                (
                    type, lat, lon, severity, confidence,
                    source, status, count, created, updated, lane
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "Pothole",
                    ward["lat"],
                    ward["lon"],
                    "Unknown",
                    None,
                    DATA_SOURCE,
                    "Reported",
                    ward["complaints"],
                    now,
                    now,
                    f"Ward {ward['ward_number']} - {ward['ward_name']}"
                )
            )

    print("\nBBMP ward data imported successfully!")
    print("Imported wards:", len(mapped_wards))
    print(
        "Complaints represented:",
        sum(w["complaints"] for w in mapped_wards)
    )


if __name__ == "__main__":
    main()
