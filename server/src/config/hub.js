export const SKYPPY_PICKUP_HUB = Object.freeze({
  name: process.env.HUB_NAME || 'Skyppy Central Kitchen & Pharmacy Hub',
  address: process.env.HUB_ADDRESS || '100 Feet Road, Indiranagar, Bengaluru 560038',
  lat: Number.isFinite(Number(process.env.HUB_LAT)) ? Number(process.env.HUB_LAT) : 12.9784,
  lng: Number.isFinite(Number(process.env.HUB_LNG)) ? Number(process.env.HUB_LNG) : 77.6408
});

export function getPickupHub() {
  return { ...SKYPPY_PICKUP_HUB };
}
