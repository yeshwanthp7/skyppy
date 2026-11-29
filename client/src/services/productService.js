import { apiRequest } from '../lib/api.js';

export function fetchProducts({ category, availability, search } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  if (availability !== undefined && availability !== '') params.set('availability', String(availability));
  if (search && search.trim()) params.set('search', search.trim());

  const query = params.toString();
  return apiRequest(`/products${query ? `?${query}` : ''}`);
}

export function fetchProductById(id) {
  return apiRequest(`/products/${id}`);
}
