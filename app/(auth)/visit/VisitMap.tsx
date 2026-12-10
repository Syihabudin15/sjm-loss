"use client";

import "leaflet/dist/leaflet.css";
import { EnvironmentOutlined } from "@ant-design/icons";
import { Empty } from "antd";
import { useEffect, useMemo } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";

interface VisitMapDetail {
  id: string;
  type: string;
  time: Date | string;
  geo_in: string;
  address_name: string | null;
  desc: string | null;
  file: string | null;
  files: unknown;
  OTSDetail?: {
    Debitur: {
      fullname: string;
      nopen: string;
    };
  } | null;
}

interface VisitMapRecord {
  id: string;
  date: Date | string;
  User: {
    fullname: string;
    username: string;
    Cabang: {
      name: string;
      Area: { name: string };
    };
  };
  AbsenceDetails: VisitMapDetail[];
}

interface VisitPoint {
  key: string;
  detail: VisitMapDetail;
  record: VisitMapRecord;
  position: [number, number];
}

interface VisitLocation {
  key: string;
  position: [number, number];
  visits: VisitPoint[];
}

function parseCoordinates(value: string): [number, number] | null {
  const coordinates = value.split(",");
  if (
    coordinates.length !== 2 ||
    !coordinates[0].trim() ||
    !coordinates[1].trim()
  ) {
    return null;
  }
  const [latitudeValue, longitudeValue] = coordinates;
  const latitude = Number(latitudeValue?.trim());
  const longitude = Number(longitudeValue?.trim());
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return [latitude, longitude];
}

function getPhotoUrls(value: unknown): string[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );
}

function FitMapToVisits({ positions }: { positions: [number, number][] }) {
  const map = useMap();

  useEffect(() => {
    if (positions.length === 1) {
      map.setView(positions[0], 14);
    } else if (positions.length > 1) {
      map.fitBounds(positions, { padding: [32, 32], maxZoom: 15 });
    }
  }, [map, positions]);

  return null;
}

export default function VisitMap({ records }: { records: VisitMapRecord[] }) {
  const points = useMemo(
    () =>
      records.flatMap((record) =>
        record.AbsenceDetails.flatMap((detail) => {
          if (detail.type !== "VISIT") return [];
          const position = parseCoordinates(detail.geo_in);
          return position
            ? [{ key: detail.id, detail, record, position }]
            : [];
        }),
      ),
    [records],
  );
  const positions = useMemo(
    () => {
      const locationMap = new Map<string, VisitLocation>();
      for (const point of points) {
        const key = `${point.position[0].toFixed(5)},${point.position[1].toFixed(5)}`;
        const location = locationMap.get(key);
        if (location) {
          location.visits.push(point);
        } else {
          locationMap.set(key, {
            key,
            position: point.position,
            visits: [point],
          });
        }
      }
      return [...locationMap.values()];
    },
    [points],
  );
  const mapCoordinates = useMemo(
    () => positions.map((location) => location.position),
    [positions],
  );
  const totalVisits = records.reduce(
    (total, record) =>
      total +
      record.AbsenceDetails.filter((detail) => detail.type === "VISIT").length,
    0,
  );

  if (!points.length) {
    return (
      <Empty
        className="py-8"
        description={
          totalVisits
            ? "Koordinat visit tidak valid atau belum tersedia."
            : "Tidak ada data visit pada rentang tanggal ini."
        }
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      {points.length < totalVisits && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          {totalVisits - points.length} visit tidak ditampilkan karena
          koordinatnya tidak valid.
        </p>
      )}
      <p className="border-b border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
        {points.length} visit pada {positions.length} titik. Titik yang
        berdekatan dapat berisi beberapa visit.
      </p>
      <MapContainer
        center={positions[0].position}
        zoom={12}
        scrollWheelZoom={false}
        className="h-[360px] w-full sm:h-[480px]"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitMapToVisits positions={mapCoordinates} />
        {positions.map(({ key, position, visits }) => (
          <CircleMarker
            key={key}
            center={position}
            radius={visits.length > 1 ? 11 : 9}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: visits.length > 1 ? "#ea580c" : "#2563eb",
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <div className="max-h-80 min-w-52 space-y-3 overflow-y-auto text-sm">
                {visits.map(({ detail, record }) => {
                  const photoUrls = [
                    ...(detail.file ? [detail.file] : []),
                    ...getPhotoUrls(detail.files),
                  ];
                  return (
                    <div
                      key={detail.id}
                      className="space-y-1 border-b border-slate-200 pb-3 last:border-0 last:pb-0"
                    >
                      <p className="font-semibold">{record.User.fullname}</p>
                      <p className="text-xs text-slate-500">
                        {record.User.username} · {record.User.Cabang.Area.name}{" "}
                        / {record.User.Cabang.name}
                      </p>
                      <p>
                        {new Intl.DateTimeFormat("id-ID", {
                          timeZone: "Asia/Jakarta",
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(detail.time))}
                      </p>
                      {detail.desc && <p>{detail.desc}</p>}
                      {detail.OTSDetail && (
                        <p>
                          Debitur: {detail.OTSDetail.Debitur.fullname} (
                          {detail.OTSDetail.Debitur.nopen})
                        </p>
                      )}
                      <p className="flex items-start gap-1 text-xs">
                        <EnvironmentOutlined className="mt-0.5 shrink-0" />
                        <span>{detail.address_name || detail.geo_in}</span>
                      </p>
                      {!!photoUrls.length && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {photoUrls.map((url, index) => (
                            <a
                              key={`${detail.id}-${index}`}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 underline"
                            >
                              Foto {index + 1}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
