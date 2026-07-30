"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { allStops, baseCamp, days, type Stop, type StopKind } from "./data";

const kindLabel: Record<StopKind, string> = {
  lunch: "점심",
  cafe: "카페",
  dinner: "저녁",
  side: "보너스",
};

const kindIcon: Record<StopKind, string> = {
  lunch: "🍜",
  cafe: "☕",
  dinner: "🍽️",
  side: "✨",
};

const haversine = (a: Stop, b: Stop) => {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earth = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const firstLat = toRad(a.lat);
  const secondLat = toRad(b.lat);
  const inner =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(firstLat) * Math.cos(secondLat) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.atan2(Math.sqrt(inner), Math.sqrt(1 - inner));
};

const routeKm = (stops: Stop[]) =>
  stops.slice(1).reduce((sum, item, index) => sum + haversine(stops[index], item), 0);

export default function Home() {
  const [activeDay, setActiveDay] = useState("all");
  const [playing, setPlaying] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [modalDay, setModalDay] = useState<string | null>(null);
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const routeLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const carRef = useRef<Leaflet.Marker | null>(null);
  const animationRef = useRef<number | null>(null);

  const selectedPlan = useMemo(
    () => (activeDay === "all" ? null : days.find((day) => day.id === activeDay) ?? null),
    [activeDay],
  );
  const modalPlan = useMemo(
    () => days.find((day) => day.id === modalDay) ?? null,
    [modalDay],
  );

  const visibleStops = useMemo(
    () =>
      selectedPlan
        ? [...selectedPlan.stops, ...(selectedPlan.sideQuests ?? [])]
        : allStops,
    [selectedPlan],
  );

  useEffect(() => {
    let cancelled = false;
    const setup = async () => {
      if (!mapNode.current || mapRef.current) return;
      const L = await import("leaflet");
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapNode.current) return;
      const map = L.map(mapNode.current, {
        center: [35.82, 127.14],
        zoom: 12,
        zoomControl: false,
        scrollWheelZoom: true,
      });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);
      mapRef.current = map;
      routeLayerRef.current = L.layerGroup().addTo(map);
      setMapReady(true);
    };
    setup();
    return () => {
      cancelled = true;
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, []);

  useEffect(() => {
    const renderRoute = async () => {
      const map = mapRef.current;
      const layerGroup = routeLayerRef.current;
      if (!map || !layerGroup) return;
      const L = await import("leaflet");
      layerGroup.clearLayers();
      if (carRef.current) {
        carRef.current.remove();
        carRef.current = null;
      }
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }

      const hotelMarker = L.marker([baseCamp.lat, baseCamp.lng], {
        zIndexOffset: 900,
          icon: L.divIcon({
          className: "basecamp-marker-shell",
          html: `<div class="basecamp-marker"><span>🏨</span><div><small>${baseCamp.label}</small><b>${baseCamp.name}</b></div></div>`,
          iconSize: [112, 74],
          iconAnchor: [56, 70],
        }),
      });
      hotelMarker.bindPopup(
        `<div class="map-popup hotel-popup"><img src="${baseCamp.image}" alt=""><b>${baseCamp.name}</b><span>🏨 ${baseCamp.label}</span><small>${baseCamp.address}</small><a href="${baseCamp.mapUrl}" target="_blank" rel="noreferrer">지도 상세 열기 ↗</a></div>`,
      );
      hotelMarker.addTo(layerGroup);

      const drawDay = (day: (typeof days)[number], dimmed = false) => {
        const routeStops = day.stops;
        const path = routeStops.map((item) => [item.lat, item.lng] as [number, number]);
        L.polyline(path, {
          color: day.color,
          weight: dimmed ? 3 : 6,
          opacity: dimmed ? 0.45 : 0.92,
          dashArray: dimmed ? "7 8" : undefined,
          lineCap: "round",
        }).addTo(layerGroup);

        if (!dimmed && routeStops.length) {
          L.polyline(
            [
              [baseCamp.lat, baseCamp.lng],
              [routeStops[0].lat, routeStops[0].lng],
            ],
            {
              color: "#d8f15a",
              weight: 3,
              opacity: 0.85,
              dashArray: "4 7",
              lineCap: "round",
            },
          ).addTo(layerGroup);
          L.polyline(
            [
              [routeStops[routeStops.length - 1].lat, routeStops[routeStops.length - 1].lng],
              [baseCamp.lat, baseCamp.lng],
            ],
            {
              color: "#d8f15a",
              weight: 3,
              opacity: 0.7,
              dashArray: "4 7",
              lineCap: "round",
            },
          ).addTo(layerGroup);
        }

        [...routeStops, ...(day.sideQuests ?? [])].forEach((item, index) => {
          const detailed = !dimmed && Boolean(selectedPlan);
          const markerHtml = detailed
            ? `<div class="map-place-marker" style="--pin:${day.color}"><div class="map-place-photo" style="background-image:url('${item.image}')"><span>${item.kind === "side" ? "★" : index + 1}</span></div><b>${item.shortName ?? item.name}</b></div>`
            : `<div class="route-pin ${item.kind === "side" ? "side-pin" : ""}" style="--pin:${day.color}"><span>${item.kind === "side" ? "★" : index + 1}</span></div>`;
          const marker = L.marker([item.lat, item.lng], {
            icon: L.divIcon({
              className: "route-pin-shell",
              html: markerHtml,
              iconSize: detailed ? [110, 72] : [36, 42],
              iconAnchor: detailed ? [55, 66] : [18, 38],
            }),
          });
          marker.bindPopup(
            `<div class="map-popup"><img src="${item.image}" alt=""><b>${item.name}</b><span>${kindLabel[item.kind]} · ${item.time}</span><small>${item.menu}</small><a href="${item.mapUrl}" target="_blank" rel="noreferrer">지도 상세 열기 ↗</a></div>`,
          );
          marker.addTo(layerGroup);
        });
      };

      if (selectedPlan) {
        drawDay(selectedPlan);
      } else {
        days.forEach((day) => drawDay(day, true));
      }

      const bounds = L.latLngBounds(
        [
          ...visibleStops.map((item) => [item.lat, item.lng] as [number, number]),
          [baseCamp.lat, baseCamp.lng] as [number, number],
        ],
      );
      map.fitBounds(bounds, {
        padding: playing ? [76, 76] : [48, 48],
        maxZoom: selectedPlan ? (playing ? 15 : 14) : 10,
        animate: true,
      });

      if (playing) {
        const animationStops = selectedPlan
          ? [
              { ...baseCamp, id: "basecamp-start" },
              ...selectedPlan.stops,
              { ...baseCamp, id: "basecamp-finish" },
            ]
          : days.flatMap((day) => day.stops);
        if (animationStops.length > 1) {
          const car = L.marker([animationStops[0].lat, animationStops[0].lng], {
            zIndexOffset: 1000,
            icon: L.divIcon({
              className: "car-marker-shell",
              html: '<div class="car-marker">🚙<span>BSD</span></div>',
              iconSize: [56, 44],
              iconAnchor: [28, 22],
            }),
          }).addTo(map);
          carRef.current = car;
          const segmentDuration = selectedPlan ? 1600 : 560;
          const startedAt = performance.now();
          const totalSegments = animationStops.length - 1;
          const tick = (now: number) => {
            const elapsed = now - startedAt;
            const rawSegment = elapsed / segmentDuration;
            const boundedSegment = Math.max(0, Math.min(rawSegment, totalSegments));
            const segment = Math.min(Math.floor(boundedSegment), totalSegments - 1);
            const progress = Math.max(0, Math.min(boundedSegment - segment, 1));
            const from = animationStops[segment];
            const to = animationStops[segment + 1];
            if (!from || !to) {
              setPlaying(false);
              return;
            }
            car.setLatLng([
              from.lat + (to.lat - from.lat) * progress,
              from.lng + (to.lng - from.lng) * progress,
            ]);
            if (rawSegment < totalSegments) {
              animationRef.current = requestAnimationFrame(tick);
            } else {
              setPlaying(false);
            }
          };
          animationRef.current = requestAnimationFrame(tick);
        }
      }
    };
    renderRoute();
  }, [activeDay, mapReady, playing, selectedPlan, visibleStops]);

  useEffect(() => {
    if (!modalPlan) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalDay(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [modalPlan]);

  const toggleDrive = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (activeDay === "all") setActiveDay(days[0].id);
    setPlaying(true);
  };

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="BSD 로컬푸드파이터 홈">
          <img className="brand-logo brand-logo-color" src="/brand/bsd-color.png" alt="BSD Business System Development" />
        </a>
        <nav>
          <a href="#route-map">전체 지도</a>
          <a href="#route-map">날짜별 퀘스트</a>
          <a className="nav-cta" href="#notice">출발 전 체크</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span>8 DAYS</span> JEONJU ↔ IMSIL ROAD TRIP</div>
          <h1>퍼널띵이 추천하는<br /><em>로컬 푸드파이터!</em></h1>
          <p>
            7월 10일 점심부터 7월 17일 점심까지. 전주 골목의 노포와
            임실 치즈, 식후 카페를 한 번에 클리어하는 미식 로드맵입니다.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="#route-map">지도에서 출발하기 <span>→</span></a>
            <div className="hero-stat"><strong>8</strong><span>일간</span></div>
            <div className="hero-stat"><strong>{allStops.length}</strong><span>스팟</span></div>
          </div>
        </div>
        <div className="hero-game-card" aria-label="여행 미션 요약">
          <div className="game-card-top">
            <span>MISSION 01</span>
            <span>READY</span>
          </div>
          <div className="game-road">
            <div className="road-line" />
            {days.map((day, index) => (
              <div
                className={`road-stop ${index === 0 ? "active" : ""} ${index === days.length - 1 ? "finish" : ""}`}
                key={day.id}
              >
                {day.date.replace("월 ", ".")}
              </div>
            ))}
            <div className="road-car" aria-label="7월 10일부터 17일까지 반복 주행하는 흰색 벤츠">
              <img src="/brand/white-benz.svg?v=2" alt="" />
            </div>
          </div>
          <div className="mission-title">
            <span>오늘의 퀘스트</span>
            <strong>점심 → 카페 → 저녁</strong>
          </div>
          <div className="xp-bar"><span /></div>
          <small>CAFE STAMP EVERY DAY · +100 XP</small>
        </div>
      </section>

      <section className="map-section" id="route-map">
        <div className="map-intro">
          <div>
            <span className="section-kicker">ROUTE OVERVIEW</span>
            <h2>한눈에 보는 8일 동선</h2>
            <p>날짜를 누르면 그날의 경로만 강조됩니다. 번호 순서대로 이동하세요.</p>
          </div>
          <button
            className={`play-button ${playing ? "is-playing" : ""}`}
            onClick={toggleDrive}
            type="button"
          >
            <span>{playing ? "■" : "▶"}</span>
            {playing ? "주행 멈추기" : activeDay === "all" ? "DAY 01 경로 주행" : "오늘 경로 주행"}
          </button>
        </div>

        <div className="date-tabs" role="tablist" aria-label="날짜별 지도">
          <button
            className={activeDay === "all" ? "active" : ""}
            onClick={() => { setPlaying(false); setActiveDay("all"); setModalDay(null); }}
            type="button"
          >
            <b>ALL</b><span>전체 경로</span>
          </button>
          {days.map((day) => (
            <button
              className={activeDay === day.id ? "active" : ""}
              key={day.id}
              onClick={() => { setPlaying(false); setActiveDay(day.id); setModalDay(day.id); }}
              style={{ "--day-color": day.color } as React.CSSProperties}
              type="button"
            >
              <b>{day.date.replace("월 ", ".")}</b>
              <span>{day.weekday} · {day.area.split(" · ")[0]}</span>
            </button>
          ))}
        </div>

        <div className="map-frame">
          <div ref={mapNode} className="leaflet-map" aria-label="전주 임실 로컬푸드 일정 지도" />
          <aside className="map-hud">
            <div className="hud-head">
              <span>{selectedPlan ? selectedPlan.date : "7.10 — 7.17"}</span>
              <b>{selectedPlan ? selectedPlan.title : "FULL JOURNEY"}</b>
            </div>
            <div className="hud-stats">
              <div><strong>{selectedPlan ? selectedPlan.stops.length : allStops.length}</strong><span>정류장</span></div>
              <div><strong>{Math.round(routeKm(selectedPlan ? selectedPlan.stops : days.flatMap((day) => day.stops)))}</strong><span>직선 km</span></div>
              <div><strong>{selectedPlan?.sideQuests?.length ?? (selectedPlan ? 0 : days.reduce((sum, day) => sum + (day.sideQuests?.length ?? 0), 0))}</strong><span>보너스</span></div>
            </div>
            <div className="hud-route">
              <div className="basecamp-summary">
                <span>🏨</span>
                <p><b>{baseCamp.name}</b><small>{baseCamp.label} · 출발/복귀</small></p>
              </div>
              {(selectedPlan?.stops ?? days[0].stops).map((item, index) => (
                <div key={item.id}>
                  <span>{index + 1}</span>
                  <p><b>{item.shortName ?? item.name}</b><small>{item.time} · {kindLabel[item.kind]}</small></p>
                </div>
              ))}
            </div>
            <small className="distance-note">※ km는 지도 좌표 간 직선거리 합계입니다. 실제 도로 거리는 지도 앱에서 확인하세요.</small>
          </aside>
        </div>
      </section>

      {modalPlan && (
        <div className="quest-modal-backdrop" onMouseDown={() => setModalDay(null)}>
          <section
            aria-labelledby="quest-modal-title"
            aria-modal="true"
            className="quest-modal"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            style={{ "--day-color": modalPlan.color } as React.CSSProperties}
          >
            <header className="quest-modal-head">
              <div className="level-badge">
                <span>DAY</span>
                <strong>{String(days.findIndex((day) => day.id === modalPlan.id) + 1).padStart(2, "0")}</strong>
              </div>
              <div>
                <p>{modalPlan.date} · {modalPlan.weekday}요일 · {modalPlan.area}</p>
                <h2 id="quest-modal-title">{modalPlan.title}</h2>
                <span>점심 → 카페 → 저녁 순서로 클리어하세요.</span>
              </div>
              <button aria-label="일정 닫기" className="modal-close" onClick={() => setModalDay(null)} type="button">×</button>
            </header>

            <div className="modal-stop-grid">
              {modalPlan.stops.map((item, index) => (
                <div className="stop-wrap" key={item.id}>
                  <div className="route-connector" aria-hidden="true">
                    <span>{index + 1}</span>
                    {index < modalPlan.stops.length - 1 && <i />}
                  </div>
                  <PlaceCard stop={item} />
                </div>
              ))}
            </div>

            {!!modalPlan.sideQuests?.length && (
              <div className="modal-side-quest">
                <div className="side-title"><span>★</span><div><b>SIDE QUEST</b><small>시간이 남으면 추가 스탬프</small></div></div>
                {modalPlan.sideQuests.map((item) => <PlaceCard stop={item} compact key={item.id} />)}
              </div>
            )}
          </section>
        </div>
      )}

      <section className="notice-section" id="notice">
        <div className="notice-card">
          <span className="section-kicker">BEFORE YOU GO</span>
          <h2>출발 전 3가지만 체크!</h2>
          <div className="notice-grid">
            <div><span>01</span><b>전화 한 통</b><p>개인 매장은 임시휴무와 재료 소진이 있을 수 있어요.</p></div>
            <div><span>02</span><b>월요일 휴무</b><p>동창갈비는 일요일 저녁, 치즈테마파크는 화요일로 배치했어요.</p></div>
            <div><span>03</span><b>대게 주의</b><p>기존 무한리필 매장은 확인되지 않아 킹스대게로 교체했어요. 가격과 재고는 전화로 확인하세요.</p></div>
          </div>
        </div>
        <div className="stamp-card">
          <span>MISSION COMPLETE</span>
          <div className="stamp-ring"><b>BSD</b><small>LOCAL FOOD<br />FIGHTER</small></div>
          <p>8일 모두 클리어하면<br /><strong>전주·임실 미식 마스터!</strong></p>
        </div>
      </section>

      <footer>
        <div className="brand footer-brand"><img className="brand-logo brand-logo-white" src="/brand/bsd-white.png" alt="BSD Business System Development" /></div>
        <p>장소 정보는 2026년 7월 공개 출처 기준이며 방문 직전 지도·전화 재확인을 권장합니다.</p>
        <small>BSD 공식 브랜드 로고를 적용했습니다.</small>
      </footer>
    </main>
  );
}

function PlaceCard({ stop, compact = false }: { stop: Stop; compact?: boolean }) {
  return (
    <div className={`place-card ${compact ? "compact" : ""}`}>
      <div className="place-image" style={{ backgroundImage: `url("${stop.image}")` }}>
        <span className={`kind-badge ${stop.kind}`}>{kindIcon[stop.kind]} {kindLabel[stop.kind]}</span>
        <span className="time-badge">{stop.time}</span>
      </div>
      <div className="place-content">
        <div className="place-heading">
          <div><small>MAIN MENU</small><h4>{stop.name}</h4></div>
          <span className={stop.verified === "confirmed" ? "verified" : "verify"}>{stop.verified === "confirmed" ? "확인" : "재확인"}</span>
        </div>
        <p className="menu-line">{stop.menu}</p>
        <dl>
          <div><dt>영업</dt><dd>{stop.hours}</dd></div>
          <div><dt>주소</dt><dd>{stop.address}</dd></div>
          <div><dt>전화</dt><dd>{stop.phone}</dd></div>
        </dl>
        {stop.warning && <p className="warning">⚠ {stop.warning}</p>}
        {stop.note && <p className="place-note">{stop.note}</p>}
        <div className="card-actions">
          <a href={stop.mapUrl} target="_blank" rel="noreferrer">지도 상세 <span>↗</span></a>
          {stop.phone.match(/^\d/) && <a href={`tel:${stop.phone.replace(/[^0-9]/g, "")}`}>전화하기 <span>☎</span></a>}
          {stop.source && <a href={stop.source} target="_blank" rel="noreferrer">정보 출처 <span>↗</span></a>}
        </div>
      </div>
    </div>
  );
}
