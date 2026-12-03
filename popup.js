const depInput = document.getElementById("dep-icao");
const arrInput = document.getElementById("arr-icao");
const rwyInput = document.getElementById("rwy");
const wdirInput = document.getElementById("wdir");
const wspdInput = document.getElementById("wspd");
const metarBox = document.getElementById("metar-box");
const xwindVal = document.getElementById("xwind-val");
const hwindVal = document.getElementById("hwind-val");
const safetyBanner = document.getElementById("safety-banner");
const routeStats = document.getElementById("route-stats");
const clockBox = document.getElementById("clock-box");
const mapCanvas = document.getElementById("route-map");
const mctx = mapCanvas.getContext("2d");

function updateClocks() {
  const now = new Date();
  const time12 = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  const time24 = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const zuluH = String(now.getUTCHours()).padStart(2, "0");
  const zuluM = String(now.getUTCMinutes()).padStart(2, "0");
  const zuluS = String(now.getUTCSeconds()).padStart(2, "0");
  clockBox.innerHTML = `12h: ${time12}<br>24h: ${time24} | ${zuluH}:${zuluM}:${zuluS}Z`;
}
updateClocks();
setInterval(updateClocks, 1000);

function normalizeICAO(raw) {
  const clean = raw.trim().toUpperCase();
  if (clean.length === 3) return "K" + clean;
  return clean;
}

function haversineNM(lat1, lon1, lat2, lon2) {
  const R = 3440.065;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function drawRouteMap(dep, arr, distNM, distKM) {
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  mctx.clearRect(0, 0, w, h);

  mctx.strokeStyle = "#131c31";
  mctx.lineWidth = 1;
  for (let x = 25; x < w; x += 35) {
    mctx.beginPath(); mctx.moveTo(x, 0); mctx.lineTo(x, h); mctx.stroke();
  }
  for (let y = 25; y < h; y += 35) {
    mctx.beginPath(); mctx.moveTo(0, y); mctx.lineTo(w, y); mctx.stroke();
  }

  mctx.fillStyle = "#475569";
  mctx.font = "bold 10px sans-serif";
  mctx.fillText("N ↑", w - 26, 15);

  const minLat = Math.min(dep.lat, arr.lat);
  const maxLat = Math.max(dep.lat, arr.lat);
  const minLon = Math.min(dep.lon, arr.lon);
  const maxLon = Math.max(dep.lon, arr.lon);

  const pad = 44;
  const latSpan = Math.max(maxLat - minLat, 0.25);
  const lonSpan = Math.max(maxLon - minLon, 0.25);

  const toX = (lon) => pad + ((lon - minLon) / lonSpan) * (w - pad * 2);
  const toY = (lat) => h - pad - ((lat - minLat) / latSpan) * (h - pad * 2);

  const x1 = toX(dep.lon), y1 = toY(dep.lat);
  const x2 = toX(arr.lon), y2 = toY(arr.lat);

  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const arcLift = Math.min(34, Math.max(8, (distNM / 2200) * 34));
  const ctrlX = midX;
  const ctrlY = Math.max(14, midY - arcLift);

  mctx.save();
  mctx.strokeStyle = "#38bdf8";
  mctx.lineWidth = 2.5;
  mctx.setLineDash([6, 4]);
  mctx.beginPath();
  mctx.moveTo(x1, y1);
  mctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
  mctx.stroke();
  mctx.restore();

  const peakX = 0.25 * x1 + 0.5 * ctrlX + 0.25 * x2;
  const peakY = 0.25 * y1 + 0.5 * ctrlY + 0.25 * y2;

  mctx.fillStyle = "#0f172a";
  mctx.fillRect(peakX - 46, peakY - 9, 92, 16);
  mctx.fillStyle = "#facc15";
  mctx.font = "bold 9.5px sans-serif";
  mctx.textAlign = "center";
  mctx.fillText(`${Math.round(distNM)} NM (${Math.round(distKM)} km)`, peakX, peakY + 3);

  mctx.fillStyle = "#22c55e";
  mctx.beginPath(); mctx.arc(x1, y1, 5.5, 0, Math.PI * 2); mctx.fill();
  mctx.fillStyle = "#f8fafc";
  mctx.font = "bold 11px sans-serif";
  mctx.fillText(`START: ${dep.icao}`, x1, y1 + 17);

  mctx.fillStyle = "#f43f5e";
  mctx.beginPath(); mctx.arc(x2, y2, 5.5, 0, Math.PI * 2); mctx.fill();
  mctx.fillStyle = "#f8fafc";
  mctx.fillText(`END: ${arr.icao}`, x2, y2 + 17);
  mctx.textAlign = "left";
}

function calculateWinds() {
  const rwy = parseInt(rwyInput.value, 10);
  const wdir = parseInt(wdirInput.value, 10);
  const wspd = parseInt(wspdInput.value, 10);

  if (isNaN(rwy) || rwy < 1 || rwy > 36 || isNaN(wdir) || isNaN(wspd)) return;

  const rwyHeading = rwy * 10;
  let angleDiff = Math.abs(wdir - rwyHeading);
  if (angleDiff > 180) angleDiff = 360 - angleDiff;

  const radians = (angleDiff * Math.PI) / 180;
  const crosswind = Math.round(Math.abs(wspd * Math.sin(radians)));
  const headwind = Math.round(wspd * Math.cos(radians));

  xwindVal.textContent = `${crosswind} kt`;
  hwindVal.textContent = headwind >= 0 ? `${headwind} kt Headwind` : `${Math.abs(headwind)} kt Tailwind`;

  if (headwind < -5) {
    safetyBanner.textContent = "⚠️ CAUTION: Strong Tailwind — Use Opposite Runway";
    safetyBanner.style.background = "#7f1d1d";
  } else if (crosswind > 15) {
    safetyBanner.textContent = "⚠️ EXCEEDS Cessna 172 Max Crosswind (15 kt)";
    safetyBanner.style.background = "#7f1d1d";
  } else if (crosswind >= 10) {
    safetyBanner.textContent = "🟡 MODERATE Crosswind (10–15 kt) — Solo Caution";
    safetyBanner.style.background = "#78350f";
  } else {
    safetyBanner.textContent = "✅ GO: Within Student Pilot & Cessna 172 Limits";
    safetyBanner.style.background = "#14532d";
  }
}

async function plotRouteAndWeather() {
  const depCode = normalizeICAO(depInput.value);
  const arrCode = normalizeICAO(arrInput.value);
  depInput.value = depCode;
  arrInput.value = arrCode;

  if (depCode.length !== 4 || arrCode.length !== 4) {
    routeStats.textContent = "Enter valid 3- or 4-letter airport codes (e.g. HEF & JYO)";
    return;
  }

  routeStats.textContent = `Fetching FAA data for ${depCode} → ${arrCode}...`;
  try {
    const host = "https://" + "aviationweather.gov";
    const path = "/api/data/metar";
    const query = `?ids=${encodeURIComponent(depCode)},${encodeURIComponent(arrCode)}&format=json`;
    const res = await fetch(host + path + query);
    const data = await res.json();

    const depObj = data.find((d) => d.icaoId === depCode);
    const arrObj = data.find((d) => d.icaoId === arrCode);

    if (!depObj || !arrObj) {
      routeStats.textContent = "Could not find one of those airports in FAA feed.";
      return;
    }

    const cat = depObj.fltCat || "VFR";
    const tempC = typeof depObj.temp === "number" ? `${depObj.temp}°C` : "--°C";
    metarBox.textContent = `[${cat} | ${tempC}] ${depObj.rawOb || "METAR loaded."}`;

    if (typeof depObj.wdir === "number") wdirInput.value = depObj.wdir;
    if (typeof depObj.wspd === "number") wspdInput.value = depObj.wspd;
    calculateWinds();

    const distNM = haversineNM(depObj.lat, depObj.lon, arrObj.lat, arrObj.lon);
    const distKM = distNM * 1.852;
    const estMinutes = Math.round((distNM / 110) * 60);
    const estGal = ((estMinutes / 60) * 8.5).toFixed(1);

    const toRad = (deg) => (deg * Math.PI) / 180;
    const y = Math.sin(toRad(arrObj.lon - depObj.lon)) * Math.cos(toRad(arrObj.lat));
    const x =
      Math.cos(toRad(depObj.lat)) * Math.sin(toRad(arrObj.lat)) -
      Math.sin(toRad(depObj.lat)) * Math.cos(toRad(arrObj.lat)) * Math.cos(toRad(arrObj.lon - depObj.lon));
    const bearing = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);

    drawRouteMap(
      { icao: depCode, lat: depObj.lat, lon: depObj.lon },
      { icao: arrCode, lat: arrObj.lat, lon: arrObj.lon },
      distNM,
      distKM
    );
    routeStats.textContent = `${depCode}→${arrCode}: ${Math.round(distNM)}NM (${Math.round(distKM)}km) | ${bearing}° | ~${estMinutes}m | ${estGal}gal`;
  } catch (err) {
    routeStats.textContent = "Network error loading FAA route & weather.";
  }
}

document.querySelectorAll(".preset").forEach((btn) => {
  btn.addEventListener("click", () => {
    depInput.value = btn.dataset.dep;
    arrInput.value = btn.dataset.arr;
    rwyInput.value = btn.dataset.rwy;
    plotRouteAndWeather();
  });
});

document.getElementById("btn-route").addEventListener("click", plotRouteAndWeather);
document.getElementById("btn-calc").addEventListener("click", calculateWinds);
plotRouteAndWeather();
