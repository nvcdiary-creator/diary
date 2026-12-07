import React, { useEffect, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import { ComplaintLog, WorkloadEntry } from '../types/nvc';
import { getNepalData, normalizeDistrictForCoords, toNepaliDigits } from '../utils/nepaliBridge';
import {
  DistrictGeoFeature,
  GeoPosition,
  loadNepalDistrictsGeoJson,
  NepalGeoJsonCollection,
} from '../utils/nepalDistrictGeoJson';

type MapMetric = 'pending' | 'received' | 'disposed' | 'hours';

interface NepalChoroplethMapProps {
  workloads: WorkloadEntry[];
  complaints: ComplaintLog[];
}

interface DistrictStats {
  district: string;
  province: number;
  tasks: number;
  minutes: number;
  received: number;
  disposed: number;
  pending: number;
}

const SVG_W = 860;
const SVG_H = 440;
const MAP_PADDING = 16;

function createProjector(features: DistrictGeoFeature[]): (point: GeoPosition) => GeoPosition {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  features.forEach((feature) => {
    feature.geometry.coordinates.forEach((ring) => {
      ring.forEach(([lng, lat]) => {
        minLng = Math.min(minLng, lng);
        maxLng = Math.max(maxLng, lng);
        minLat = Math.min(minLat, lat);
        maxLat = Math.max(maxLat, lat);
      });
    });
  });

  const longitudeScale = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const minX = minLng * longitudeScale;
  const maxX = maxLng * longitudeScale;
  const mapWidth = maxX - minX;
  const mapHeight = maxLat - minLat;
  const scale = Math.min(
    (SVG_W - MAP_PADDING * 2) / mapWidth,
    (SVG_H - MAP_PADDING * 2) / mapHeight
  );
  const offsetX = (SVG_W - mapWidth * scale) / 2;
  const offsetY = (SVG_H - mapHeight * scale) / 2;

  return ([lng, lat]) => [
    offsetX + (lng * longitudeScale - minX) * scale,
    SVG_H - (offsetY + (lat - minLat) * scale),
  ];
}

function polygonToSvgPath(
  rings: GeoPosition[][],
  project: (point: GeoPosition) => GeoPosition
): string {
  return rings
    .map(
      (ring) =>
        ring
          .map((point, index) => {
            const [x, y] = project(point);
            return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
          })
          .join(' ') + ' Z'
    )
    .join(' ');
}

export const NepalChoroplethMap: React.FC<NepalChoroplethMapProps> = ({
  workloads,
  complaints,
}) => {
  const nepalData = getNepalData();
  const [geoJson, setGeoJson] = useState<NepalGeoJsonCollection | null>(null);
  const [geoJsonError, setGeoJsonError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadNepalDistrictsGeoJson(controller.signal)
      .then(setGeoJson)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          error instanceof Error ? error.message : 'नेपालको नक्सा लोड गर्न सकिएन।';
        console.error('Failed to load Nepal district GeoJSON:', error);
        setGeoJsonError(message);
      });

    return () => controller.abort();
  }, []);

  const project = useMemo(
    () => (geoJson ? createProjector(geoJson.features) : null),
    [geoJson]
  );
  const projectedFeatures = useMemo(
    () =>
      geoJson && project
        ? geoJson.features.map((feature) => ({
            feature,
            path: polygonToSvgPath(feature.geometry.coordinates, project),
          }))
        : [],
    [geoJson, project]
  );

  const [metric, setMetric] = useState<MapMetric>('pending');
  const [selectedProvince, setSelectedProvince] = useState<number>(0);
  const [hoveredDistrict, setHoveredDistrict] = useState<string | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);

  const districtStatsMap = useMemo(() => {
    const map = new Map<string, DistrictStats>();

    const ensure = (district: string, province: number) => {
      const key = normalizeDistrictForCoords(district);
      if (!map.has(key)) {
        map.set(key, {
          district,
          province,
          tasks: 0,
          minutes: 0,
          received: 0,
          disposed: 0,
          pending: 0,
        });
      }
      return map.get(key)!;
    };

    workloads.forEach((w) => {
      if (!w.district) return;
      const st = ensure(w.district, w.province);
      st.tasks += w.taskCount || 0;
      st.minutes += w.durationMinutes || 0;
    });

    complaints.forEach((c) => {
      if (!c.district) return;
      const st = ensure(c.district, c.province);
      st.received += c.receivedCount || 0;
      st.disposed += c.disposedCount || 0;
      st.pending = Math.max(0, st.received - st.disposed);
    });

    return map;
  }, [workloads, complaints]);

  const getMetricValue = (st?: DistrictStats): number => {
    if (!st) return 0;
    if (metric === 'pending') return st.pending;
    if (metric === 'received') return st.received;
    if (metric === 'disposed') return st.disposed;
    return Math.round((st.minutes / 60) * 10) / 10;
  };

  const maxVal = useMemo(() => {
    let m = 0;
    geoJson?.features.forEach((f) => {
      const key = normalizeDistrictForCoords(f.properties.district);
      const val = getMetricValue(districtStatsMap.get(key));
      if (val > m) m = val;
    });
    return m || 1;
  }, [geoJson, districtStatsMap, metric]);

  const getFillColor = (val: number, dimmed: boolean): string => {
    if (dimmed) return '#F1F5F9';
    if (val <= 0) return '#F8FAFC';
    const ratio = Math.min(1, val / maxVal);
    if (metric === 'pending') {
      if (ratio > 0.75) return '#991B1B';
      if (ratio > 0.5) return '#DC2626';
      if (ratio > 0.25) return '#F87171';
      return '#FEE2E2';
    }
    if (metric === 'disposed') {
      if (ratio > 0.75) return '#065F46';
      if (ratio > 0.5) return '#059669';
      if (ratio > 0.25) return '#34D399';
      return '#D1FAE5';
    }
    if (ratio > 0.75) return '#0F2942';
    if (ratio > 0.5) return '#1D4ED8';
    if (ratio > 0.25) return '#60A5FA';
    return '#DBEAFE';
  };

  const activeDistrictName = hoveredDistrict || selectedDistrict;
  const activeFeature = activeDistrictName && geoJson
    ? geoJson.features.find((f) => f.properties.district === activeDistrictName)
    : null;
  const activeStats = activeFeature
    ? districtStatsMap.get(normalizeDistrictForCoords(activeFeature.properties.district))
    : undefined;

  const topDistricts = useMemo(() => {
    return Array.from(districtStatsMap.values())
      .filter((s) => (selectedProvince === 0 ? true : s.province === selectedProvince))
      .sort((a, b) => getMetricValue(b) - getMetricValue(a))
      .slice(0, 6);
  }, [districtStatsMap, selectedProvince, metric]);

  const metricLabels: Record<MapMetric, string> = {
    pending: 'बाँकी उजुरी',
    received: 'प्राप्त उजुरी',
    disposed: 'फर्छ्यौट उजुरी',
    hours: 'कार्य समय (घण्टा)',
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            नेपाल जिल्लागत कार्यबोझ तथा उजुरी नक्सा (GeoJSON Choropleth Map)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            ७७ जिल्लाको भौगोलिक घनत्व र प्रदेशगत कार्यसम्पादन अवस्था (जिल्लामा क्लिक गरी विस्तृत हेर्नुहोस्)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['pending', 'received', 'disposed', 'hours'] as MapMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                metric === m
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {metricLabels[m]}
            </button>
          ))}
        </div>
      </div>

      {/* Province Filter Strip */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedProvince(0)}
          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
            selectedProvince === 0
              ? 'bg-[#0F2942] text-white'
              : 'text-slate-600 hover:bg-slate-200/70'
          }`}
        >
          सबै ७७ जिल्ला
        </button>
        {Object.entries(nepalData.PROVINCE).map(([num, name]) => (
          <button
            key={num}
            type="button"
            onClick={() => setSelectedProvince(Number(num))}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              selectedProvince === Number(num)
                ? 'bg-[#0F2942] text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Choropleth SVG Viewport */}
        <div className="lg:col-span-8 p-4 relative bg-white">
          {geoJsonError ? (
            <div
              className="flex items-center justify-center text-sm text-red-700 bg-red-50 rounded"
              role="alert"
              style={{ minHeight: SVG_H }}
            >
              नेपालको जिल्ला नक्सा लोड भएन: {geoJsonError}
            </div>
          ) : !geoJson ? (
            <div
              className="flex items-center justify-center text-sm text-slate-500"
              role="status"
              style={{ minHeight: SVG_H }}
            >
              नेपालको जिल्ला नक्सा लोड हुँदैछ…
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label="नेपालको ७७ जिल्लागत कार्यबोझ नक्सा"
            >
              {projectedFeatures.map(({ feature, path }) => {
                const dist = feature.properties.district;
                const prov = feature.properties.province;
                const dimmed = selectedProvince !== 0 && prov !== selectedProvince;
                const stats = districtStatsMap.get(normalizeDistrictForCoords(dist));
                const val = getMetricValue(stats);
                const isSelected = selectedDistrict === dist;
                const isHovered = hoveredDistrict === dist;

                return (
                  <path
                    key={dist}
                    d={path}
                    fill={getFillColor(val, dimmed)}
                    fillRule="evenodd"
                    stroke={isSelected || isHovered ? '#0F2942' : '#CBD5E1'}
                    strokeWidth={isSelected || isHovered ? 1.8 : 0.65}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    className="transition-colors duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredDistrict(dist)}
                    onMouseLeave={() => setHoveredDistrict(null)}
                    onClick={() =>
                      setSelectedDistrict((prev) => (prev === dist ? null : dist))
                    }
                  />
                );
              })}
            </svg>
          )}

          {/* Scale Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span>कम</span>
              <div className="flex items-center gap-0.5">
                {[0, 0.2, 0.45, 0.7, 0.9].map((r, i) => (
                  <span
                    key={i}
                    className="w-5 h-2.5 inline-block border border-slate-200"
                    style={{ backgroundColor: getFillColor(r * maxVal, false) }}
                  />
                ))}
              </div>
              <span>उच्च ({toNepaliDigits(maxVal)})</span>
            </div>
            <span>GeoJSON ७७ जिल्ला · अक्षांश/देशान्तर आधारित</span>
          </div>
        </div>

        {/* Right Side Inspector */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 p-5 bg-slate-50/50 space-y-5">
          {activeFeature ? (
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">
                    {nepalData.PROVINCE[activeFeature.properties.province]}
                  </p>
                  <h4 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-red-700" />
                    {activeFeature.properties.district} जिल्ला
                  </h4>
                </div>
                {selectedDistrict && (
                  <button
                    type="button"
                    onClick={() => setSelectedDistrict(null)}
                    className="text-xs text-[#0F2942] hover:underline"
                  >
                    रिसेट
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <span className="text-slate-500 block">सम्पादित कार्य</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {toNepaliDigits(activeStats?.tasks || 0)}
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <span className="text-slate-500 block">कार्य समय</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {toNepaliDigits(Math.round(((activeStats?.minutes || 0) / 60) * 10) / 10)} घण्टा
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <span className="text-slate-500 block">प्राप्त / फर्छ्यौट</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {toNepaliDigits(activeStats?.received || 0)} / {toNepaliDigits(activeStats?.disposed || 0)}
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <span className="text-slate-500 block">बाँकी उजुरी</span>
                  <span className="text-sm font-bold text-red-700 tabular-nums">
                    {toNepaliDigits(activeStats?.pending || 0)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="pb-4 border-b border-slate-200 text-xs text-slate-500">
              नक्साको कुनै जिल्लामा माउस लैजानुहोस् वा क्लिक गरी विस्तृत कार्यबोझ हेर्नुहोस्।
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-700">
              प्रमुख जिल्लागत विवरण ({metricLabels[metric]})
            </h4>
            {topDistricts.length === 0 ? (
              <p className="text-xs text-slate-500">यस प्रदेशमा अझै तथ्याङ्क प्रविष्ट भएको छैन।</p>
            ) : (
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-md">
                {topDistricts.map((row) => {
                  const val = getMetricValue(row);
                  return (
                    <button
                      key={row.district}
                      type="button"
                      onClick={() => setSelectedDistrict(row.district)}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50 text-left"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">{row.district}</span>
                        <span className="text-slate-400 ml-1.5">
                          · {nepalData.PROVINCE[row.province]}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {toNepaliDigits(val)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
