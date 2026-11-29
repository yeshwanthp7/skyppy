import L from 'leaflet';

/**
 * Custom Blinkit/Zomato-inspired overhead-angled delivery motorcycle + helmeted rider
 * + branded Skyppy Track delivery box SVG icon with transparent background.
 */
export function createMotorcycleIcon({ heading = 0, isStale = false, isSimulated = false } = {}) {
  const safeHeading = typeof heading === 'number' && Number.isFinite(heading) ? Math.round(heading) : 0;
  const primary = isStale ? '#64748B' : '#173F35'; // Skyppy Forest Green (or slate when stale)
  const secondary = isStale ? '#94A3B8' : isSimulated ? '#D97706' : '#3F8068'; // Accent (sage green or amber badge for demo)
  const boxFill = isStale ? '#475569' : '#173F35';
  const fairingFill = isStale ? '#CBD5E1' : '#DCE8DF';

  return L.divIcon({
    className: 'skyppy-motorcycle-marker',
    html: `
      <div style="width:52px;height:52px;background:transparent;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 8px rgba(23,63,53,0.42));">
        <div style="transform:rotate(${safeHeading}deg);transition:transform 0.35s linear;width:48px;height:48px;display:flex;align-items:center;justify-content:center;">
          <svg width="48" height="48" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <!-- Ground contact shadow -->
            <ellipse cx="32" cy="34" rx="12" ry="22" fill="rgba(17,24,39,0.14)"/>
            <!-- Rear tire -->
            <rect x="28.5" y="45" width="7" height="13" rx="3.5" fill="#1F2937" stroke="#111827" stroke-width="1"/>
            <!-- Front tire -->
            <rect x="29" y="5" width="6" height="12" rx="3" fill="#1F2937" stroke="#111827" stroke-width="1"/>
            <!-- Front fender & fork -->
            <path d="M27 14C27 11.5 29.2 9.5 32 9.5C34.8 9.5 37 11.5 37 14L35.5 20H28.5L27 14Z" fill="${primary}"/>
            <!-- Headlight -->
            <ellipse cx="32" cy="10.2" rx="2.6" ry="1.4" fill="#FEF08A"/>
            <!-- Handlebars & mirrors -->
            <path d="M18.5 18.5L27 17.2H37L45.5 18.5" stroke="#1F2937" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="17.5" cy="18.2" r="1.8" fill="#374151"/>
            <circle cx="46.5" cy="18.2" r="1.8" fill="#374151"/>
            <!-- Motorcycle frame / fairing -->
            <path d="M24 20.5C24 18.5 27.5 17 32 17C36.5 17 40 18.5 40 20.5L39 43C39 45.8 36 48 32 48C28 48 25 45.8 25 43L24 20.5Z" fill="${fairingFill}" stroke="${primary}" stroke-width="1.5"/>
            <!-- Dual exhaust pipe accent -->
            <rect x="39.5" y="34" width="2.4" height="11" rx="1.2" fill="#4B5563"/>
            <!-- Rider jacket / arms reaching handlebars -->
            <path d="M21 20.5L26 27.5H38L43 20.5" stroke="${secondary}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="23" y="25" width="18" height="11" rx="5.5" fill="${secondary}"/>
            <!-- Branded Skyppy Delivery Box mounted behind rider -->
            <rect x="22" y="35" width="20" height="15" rx="3.2" fill="${boxFill}" stroke="#F7F6F0" stroke-width="1.5"/>
            <rect x="25.5" y="38.5" width="13" height="8" rx="1.6" fill="${secondary}"/>
            <path d="M28.5 42.5H35.5" stroke="#F7F6F0" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M32 39.5V45.5" stroke="#F7F6F0" stroke-width="1.8" stroke-linecap="round"/>
            <!-- Rider helmet (top-down angled) -->
            <circle cx="32" cy="27.5" r="6.8" fill="${primary}" stroke="#F7F6F0" stroke-width="1.5"/>
            <!-- Helmet visor pointing forward -->
            <path d="M27.2 24.4C28.3 22.3 30.1 21.3 32 21.3C33.9 21.3 35.7 22.3 36.8 24.4L35.2 26.2H28.8L27.2 24.4Z" fill="#0F172A"/>
            <!-- Helmet stripe -->
            <rect x="31.1" y="26.5" width="1.8" height="6.2" rx="0.9" fill="#DCE8DF"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [52, 52],
    iconAnchor: [26, 26]
  });
}

export function createPinIcon({ bg = '#3F8068', label = 'H', title = '' } = {}) {
  return L.divIcon({
    className: 'skyppy-pin-marker',
    html: `
      <div title="${title}" style="width:32px;height:32px;border-radius:9999px;background:${bg};color:#FFFFFF;border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:system-ui,sans-serif;">
        ${label}
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });
}
