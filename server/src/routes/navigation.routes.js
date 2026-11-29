import { Router } from 'express';
import { getPickupHub } from '../config/hub.js';
import { authenticate } from '../middleware/auth.js';
import {
  fetchDrivingRoute,
  geocodeAddress,
  isValidCoordinatePair,
  reverseGeocodePoint
} from '../services/navigation.service.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/hub', (_req, res) => {
  sendSuccess(res, { hub: getPickupHub() }, 'Pickup hub coordinates retrieved');
});

router.post(
  '/geocode',
  authenticate,
  asyncHandler(async (req, res) => {
    const { query, street, city, postalCode } = req.body || {};
    const result = await geocodeAddress({ query, street, city, postalCode });
    sendSuccess(
      res,
      result,
      result.found ? 'Address geocoded successfully' : result.reason || 'Address not resolved'
    );
  })
);

router.post(
  '/reverse',
  authenticate,
  asyncHandler(async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!isValidCoordinatePair({ lat, lng })) {
      throw new AppError('Valid numeric lat and lng are required', 400, 'VALIDATION_ERROR');
    }
    const result = await reverseGeocodePoint({ lat, lng });
    sendSuccess(
      res,
      result,
      result.found ? 'Location reverse-geocoded successfully' : result.reason || 'Location not resolved'
    );
  })
);

router.post(
  '/route',
  authenticate,
  asyncHandler(async (req, res) => {
    const origin = {
      lat: Number(req.body?.origin?.lat),
      lng: Number(req.body?.origin?.lng)
    };
    const destination = {
      lat: Number(req.body?.destination?.lat),
      lng: Number(req.body?.destination?.lng)
    };

    if (!isValidCoordinatePair(origin) || !isValidCoordinatePair(destination)) {
      throw new AppError('Valid origin and destination coordinates are required', 400, 'VALIDATION_ERROR');
    }

    const route = await fetchDrivingRoute({ origin, destination });
    if (!route.available) {
      throw new AppError(route.reason || 'Routing service is unavailable', 503, 'ROUTING_UNAVAILABLE');
    }

    sendSuccess(res, { route }, 'Road route calculated');
  })
);

export default router;
