import { clearStoredSessionIfTokenMatches, getStoredSession, saveStoredSession } from './session.js';

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

async function apiRequest(path, options = {}) {
  const body = options.body && typeof options.body !== 'string'
    ? JSON.stringify(options.body)
    : options.body;

  const sessionToken = getStoredSession()?.token || null;
  const { signal, ...restOptions } = options;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      ...(restOptions.headers || {}),
    },
    ...restOptions,
    body,
    ...(signal ? { signal } : {}),
  });

  const accessHeader = response.headers?.get('X-Session-Access');
  if (accessHeader && sessionToken) {
    const currentSession = getStoredSession();
    if (currentSession?.token === sessionToken) {
      const access = JSON.parse(accessHeader);
      saveStoredSession({
        ...currentSession,
        user: { ...currentSession.user, role: access.role, permissions: access.permissions },
      });
    }
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    let payload = null;

    try {
      payload = await response.json();
      if (payload?.message) {
        message = payload.message;
      }
    } catch {
      // Ignore JSON parse failures and keep the generic error.
    }

    if (response.status === 401 && path !== '/auth/login') {
      clearStoredSessionIfTokenMatches(sessionToken);
    }

    const error = new Error(message);
    error.status = response.status;
    error.tiktokCode = payload?.tiktok_code ?? null;
    error.requestId = payload?.request_id ?? null;
    throw error;
  }

  return response.json();
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function fetchUsers(signal) {
  return apiRequest('/users', { signal });
}

export function fetchLiveChannels(signal) {
  return apiRequest('/tiktok-shop/live-channels', { signal });
}

export function fetchLiveShops(signal) {
  return apiRequest('/tiktok-shop/live-shops', { signal });
}

export function fetchLiveHosts(shopId, signal) {
  const params = new URLSearchParams();
  if (shopId && shopId !== 'all') params.set('shop_id', shopId);
  return apiRequest(`/tiktok-shop/live-hosts?${params}`, { signal });
}

export function fetchLiveHostUsers(signal) {
  return apiRequest('/tiktok-shop/live-host-users', { signal });
}

export function saveLiveHost(shopId, sessionId, userId) {
  const body = {};
  if (userId !== undefined) body.user_id = userId;
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/live-sessions/${encodeURIComponent(sessionId)}/host`, {
    method: 'PUT', body,
  });
}

export async function exportLiveHostLeaderboardExcel({
  shopName,
  startDate,
  endDate,
  currency,
  hosts,
  signal,
} = {}) {
  const sessionToken = getStoredSession()?.token || null;
  const response = await fetch(`${API_BASE_URL}/tiktok-shop/live-hosts/export`, {
    method: 'POST',
    headers: {
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ shopName, startDate, endDate, currency, hosts }),
    signal,
  });

  if (!response.ok) {
    let msg = `Tải file thất bại (${response.status})`;
    try {
      const err = await response.json();
      if (err?.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const periodLabel = [startDate, endDate].filter(Boolean).join('_') || 'all';
  const filename = match ? match[1] : `xep_hang_host_${periodLabel}.xlsx`;

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
  return true;
}

export function fetchTikTokAdsStatus(signal) {
  return apiRequest('/ads/status', { signal });
}

export function fetchTikTokAdsAuthorizations(signal) {
  return apiRequest('/ads/authorizations', { signal });
}

export function deleteTikTokAdsAuthorization(id) {
  return apiRequest(`/ads/authorizations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function removeTikTokAdvertiser(authId, advertiserId) {
  return apiRequest(`/ads/authorizations/${encodeURIComponent(authId)}/advertisers/${encodeURIComponent(advertiserId)}`, {
    method: 'DELETE',
  });
}

export function syncTikTokAdsAuthorization(authId) {
  return apiRequest(`/ads/authorizations/${encodeURIComponent(authId)}/sync`, { method: 'POST' });
}

export function fetchTikTokAdsAuthUrl(state, signal) {
  const params = state ? `?state=${encodeURIComponent(state)}` : '';
  return apiRequest(`/ads/oauth/url${params}`, { signal });
}

export function fetchLiveSessionAds(shopId, optionsOrSignal) {
  const isSignal = optionsOrSignal && typeof optionsOrSignal.aborted === 'boolean';
  const signal = isSignal ? optionsOrSignal : optionsOrSignal?.signal;
  const sessions = (!isSignal && Array.isArray(optionsOrSignal?.sessions)) ? optionsOrSignal.sessions : null;

  if (sessions && sessions.length > 0) {
    return apiRequest('/ads/live-sessions', {
      method: 'POST',
      body: {
        shop_id: shopId && shopId !== 'all' ? shopId : null,
        sessions,
      },
      signal,
    });
  }

  const params = new URLSearchParams();
  if (shopId && shopId !== 'all') params.set('shop_id', shopId);
  return apiRequest(`/ads/live-sessions?${params}`, { signal });
}

export function saveLiveSessionAds(shopId, sessionId, payload) {
  return apiRequest(`/ads/shops/${encodeURIComponent(shopId)}/live-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PUT',
    body: payload,
  });
}

export function fetchUser(userId, signal) {
  return apiRequest(`/users/${encodeURIComponent(userId)}`, { signal });
}

export function fetchUserBookings(userId, signal) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/bookings`, { signal });
}

export function unassignUserBookings(userId, { bookingIds, targetStaffId } = {}) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/unassign-bookings`, {
    method: 'POST',
    body: {
      ...(Array.isArray(bookingIds) ? { booking_ids: bookingIds } : {}),
      ...(targetStaffId ? { target_staff_id: targetStaffId } : {}),
    },
  });
}

export function fetchRoles(signal) {
  return apiRequest('/roles', { signal });
}

export function fetchRoleLiveMarkets(signal) {
  return apiRequest('/roles/live-markets', { signal });
}

export function fetchContentTeams(signal) {
  return apiRequest('/content-teams', { signal });
}

export function fetchBookings(signal, {
  windowType,
  startDate,
  endDate,
  startTime,
  endTime,
  month,
  creatorUsername,
  creatorOpenId,
  staffId,
  includeProductPerformance,
  hashtagFilter,
} = {}) {
  const params = new URLSearchParams();
  if (hashtagFilter) params.set('hashtag_filter', 'true');
  if (windowType) params.set('window_type', windowType);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (startTime) params.set('start_time', String(startTime));
  if (endTime) params.set('end_time', String(endTime));
  if (month && month !== 'all') params.set('month', month);
  if (creatorUsername) params.set('creator_username', creatorUsername);
  if (creatorOpenId) params.set('creator_open_id', creatorOpenId);
  if (staffId) params.set('staff_id', String(staffId));
  if (includeProductPerformance !== undefined) {
    params.set('include_product_performance', String(Boolean(includeProductPerformance)));
  }
  const query = params.toString();
  return apiRequest(`/bookings${query ? `?${query}` : ''}`, { signal });
}

export async function downloadBookingOrdersCsv({
  month,
  startDate,
  endDate,
  startTime,
  endTime,
  staffId,
  staffIds,
  shopId,
  videoIds,
  displayCurrency,
  hashtagFilter,
  format = 'xlsx',
  signal,
} = {}) {
  const sessionToken = getStoredSession()?.token || null;
  const usePost = Array.isArray(videoIds) || Array.isArray(staffIds);
  const method = usePost ? 'POST' : 'GET';
  const headers = {
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    ...(usePost ? { 'Content-Type': 'application/json' } : {}),
  };

  const bodyPayload = usePost ? JSON.stringify({
    month: month && month !== 'all' ? month : undefined,
    startDate,
    endDate,
    startTime,
    endTime,
    staffId,
    staffIds,
    shopId,
    videoIds,
    displayCurrency,
    hashtagFilter,
    format,
  }) : undefined;

  const params = new URLSearchParams();
  if (month && month !== 'all') params.set('month', month);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (startTime) params.set('start_time', String(startTime));
  if (endTime) params.set('end_time', String(endTime));
  if (staffId) params.set('staff_id', String(staffId));
  if (shopId) params.set('shop_id', String(shopId));
  if (hashtagFilter) params.set('hashtag_filter', 'true');
  if (displayCurrency) params.set('display_currency', String(displayCurrency));
  if (format) params.set('format', format);

  const query = usePost ? '' : `?${params.toString()}`;
  const url = `${API_BASE_URL}/bookings/export-orders${query}`;
  const response = await fetch(url, {
    method,
    headers,
    body: bodyPayload,
    signal,
  });

  if (!response.ok) {
    let msg = `Tải file thất bại (${response.status})`;
    try {
      const err = await response.json();
      if (err?.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const periodLabel = month && month !== 'all' ? month : (startDate && endDate ? `${startDate}_${endDate}` : 'all');
  const ext = format === 'csv' ? 'csv' : 'xlsx';
  const filename = match ? match[1] : `don_hang_booking_${periodLabel}.${ext}`;

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
  return true;
}

export const downloadBookingOrdersExcel = downloadBookingOrdersCsv;

export async function fetchBookingOrdersJson({
  month,
  startDate,
  endDate,
  startTime,
  endTime,
  staffId,
  videoIds,
  signal,
} = {}) {
  const sessionToken = getStoredSession()?.token || null;
  const hasVideoIds = Array.isArray(videoIds);
  const method = hasVideoIds ? 'POST' : 'GET';
  const headers = {
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    ...(hasVideoIds ? { 'Content-Type': 'application/json' } : {}),
  };

  const bodyPayload = hasVideoIds ? JSON.stringify({
    month: month && month !== 'all' ? month : undefined,
    startDate,
    endDate,
    startTime,
    endTime,
    staffId,
    videoIds,
    format: 'json',
  }) : undefined;

  const params = new URLSearchParams();
  if (month && month !== 'all') params.set('month', month);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (startTime) params.set('start_time', String(startTime));
  if (endTime) params.set('end_time', String(endTime));
  if (staffId) params.set('staff_id', String(staffId));
  params.set('format', 'json');

  const query = hasVideoIds ? '' : `?${params.toString()}`;
  const url = `${API_BASE_URL}/bookings/export-orders${query}`;
  const response = await fetch(url, {
    method,
    headers,
    body: bodyPayload,
    signal,
  });

  if (!response.ok) {
    let msg = `Tải danh sách đơn hàng thất bại (${response.status})`;
    try {
      const err = await response.json();
      if (err?.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }

  return response.json();
}

export function fetchBookingById(bookingId, signal) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingId)}`, { signal });
}

export function fetchBookingProductPerformance(signal, {
  month, startDate, endDate, startTime, endTime, videoIdsByBooking,
} = {}) {
  const params = new URLSearchParams();
  if (month && month !== 'all') params.set('month', month);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (startTime) params.set('start_time', String(startTime));
  if (endTime) params.set('end_time', String(endTime));
  const query = params.toString();
  return apiRequest(`/bookings/product-performance${query ? `?${query}` : ''}`, {
    signal,
    ...(videoIdsByBooking ? {
      method: 'POST',
      body: { video_ids_by_booking: videoIdsByBooking },
    } : {}),
  });
}

export function fetchBookingTargetKocs({ keyword, page = 1, pageSize = 20, signal } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (keyword) params.set('keyword', keyword);
  return apiRequest(`/bookings/target-kocs?${params.toString()}`, { signal });
}

export function fetchBookingTargetKocDetail({
  shopId, creatorOpenId, username, collaborationId, windowType, signal,
} = {}) {
  const params = new URLSearchParams({ shop_id: String(shopId) });
  if (creatorOpenId) params.set('creator_open_id', creatorOpenId);
  if (username) params.set('username', username);
  if (collaborationId) params.set('collaboration_id', collaborationId);
  if (windowType) params.set('window_type', windowType);
  return apiRequest(`/bookings/target-kocs/detail?${params.toString()}`, { signal });
}

export function fetchTikTokPartnerCollaborations({ creatorId, signal, pageToken, keyword } = {}) {
  const params = new URLSearchParams();
  params.set('creator_id', creatorId);
  if (pageToken) params.set('page_token', pageToken);
  if (keyword) params.set('keyword', keyword);
  const query = params.toString();
  return apiRequest(`/bookings/tiktok-partner/collaborations${query ? `?${query}` : ''}`, { signal });
}

export function fetchTikTokPartnerStatuses(signal) {
  return apiRequest('/bookings/tiktok-partner/status', { signal });
}

export function startTikTokPartnerOauth(returnPath = '/shop/bookings', { creatorId, createKoc = false } = {}) {
  const params = new URLSearchParams({ return_path: returnPath });
  if (creatorId) params.set('creator_id', creatorId);
  if (createKoc) params.set('create_koc', 'true');
  return apiRequest(`/bookings/tiktok-partner/oauth/start?${params.toString()}`);
}

export function startTikTokShopOauth(returnPath, appType = 'partner', region, extraOptions = {}) {
  const options = (typeof appType === 'object' && appType !== null)
    ? appType
    : { appType, region, ...extraOptions };
  const params = new URLSearchParams();
  if (returnPath) params.set('return_path', returnPath);
  const targetAppType = options.appType || 'partner';
  const targetRegion = String(options.region || '').toUpperCase();
  let resolvedAppType = targetAppType;
  if (targetAppType !== 'custom') {
    if (targetRegion === 'VN' || targetAppType === 'partner_vn') {
      resolvedAppType = 'partner_vn';
    } else if (targetRegion === 'US' || targetAppType === 'partner_us') {
      resolvedAppType = 'partner_us';
    } else if (targetRegion === 'MY' || targetAppType === 'partner') {
      resolvedAppType = 'partner';
    }
  }
  if (resolvedAppType && resolvedAppType !== 'partner') params.set('app_type', resolvedAppType);
  if (targetRegion) params.set('region', targetRegion);
  if (options.appId) params.set('app_id', options.appId);
  if (options.serviceType) params.set('service_type', options.serviceType);
  const query = params.toString();
  return apiRequest(`/tiktok-shop/oauth/start${query ? `?${query}` : ''}`);
}

let activeTikTokAppsRequest = null;

export function fetchActiveTikTokApps(signal) {
  if (!signal && activeTikTokAppsRequest) return activeTikTokAppsRequest;
  const request = apiRequest('/tiktok-apps/active', { signal });
  if (signal) return request;
  activeTikTokAppsRequest = request.finally(() => {
    activeTikTokAppsRequest = null;
  });
  return activeTikTokAppsRequest;
}

export function fetchTikTokShopConnections(signal) {
  return apiRequest('/tiktok-shop/connections', { signal });
}

export function fetchTikTokShops(signal) {
  return apiRequest('/tiktok-shop/shops', { signal });
}

export function updateTikTokShopAvatarChannel(shopId, channelId) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/avatar-channel`, {
    method: 'PATCH',
    body: { channel_id: channelId },
  });
}

export function fetchExchangeRates(signal) {
  return apiRequest('/exchange-rates', { signal }).catch(() => apiRequest('/tiktok-shop/exchange-rates', { signal }));
}

function fetchShopAnalyticsResource(shopId, resource, { signal, startDate, endDate, currency } = {}) {
  const params = new URLSearchParams();
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (currency) params.set('currency', currency);
  const query = params.toString();
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/${resource}${query ? `?${query}` : ''}`, { signal });
}

export const fetchTikTokShopAnalytics = (shopId, filters) => fetchShopAnalyticsResource(shopId, 'analytics', filters);
export const fetchTikTokShopLiveAnalytics = (shopId, filters) => fetchShopAnalyticsResource(shopId, 'live-analytics', filters);
export const fetchTikTokShopLivePerformance = (shopId, filters) => fetchShopAnalyticsResource(shopId, 'live-performance', filters);

export function syncTikTokShopAnalytics(shopId, payload, signal) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/analytics/sync`, { method: 'POST', body: payload, signal });
}

export function fetchTikTokShopVideoAnalytics(shopId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  if (filters.currency) params.set('currency', filters.currency);
  if (filters.accountType) params.set('account_type', filters.accountType);
  if (filters.sortField) params.set('sort_field', filters.sortField);
  if (filters.sortOrder) params.set('sort_order', filters.sortOrder);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  if (filters.pageToken) params.set('page_token', filters.pageToken);
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-analytics?${params.toString()}`, {
    signal: filters.signal,
  });
}

export function syncTikTokShopVideoPerformance(shopId, payload = {}, signal) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-performance/sync`, {
    method: 'POST',
    body: payload,
    signal,
  });
}

export function fetchTikTokShopVideoPerformance(shopId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  if (filters.currency) params.set('currency', filters.currency);
  if (filters.exportId) params.set('export_id', filters.exportId);
  if (filters.page) params.set('page', filters.page);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-performance?${params.toString()}`, {
    signal: filters.signal,
  });
}

export function importTikTokShopVideoExport(shopId, payload = {}) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-export/import`, {
    method: 'POST',
    body: payload,
  });
}

export function fetchTikTokShopVideoExport(shopId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.exportId) params.set('export_id', filters.exportId);
  if (filters.page) params.set('page', filters.page);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  const query = params.toString();
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-export${query ? `?${query}` : ''}`, {
    signal: filters.signal,
  });
}

export function fetchTikTokShopVideoThumbnail(shopId, videoId, username, signal, options = {}) {
  const params = new URLSearchParams({ username });
  if (options.includePostDate === false) params.set('include_post_date', 'false');
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/video-thumbnails/${encodeURIComponent(videoId)}?${params.toString()}`, {
    signal,
  });
}

export function fetchSchedules(signal) {
  return apiRequest('/schedules', { signal });
}

export function fetchScheduleRunEvents(runId, filters = {}, signal) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null));
  return apiRequest(`/schedules/runs/${encodeURIComponent(runId)}/events?${query}`, { signal });
}

export function fetchScheduleRunVideos(runId, filters = {}, signal) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null));
  return apiRequest(`/schedules/runs/${encodeURIComponent(runId)}/videos?${query}`, { signal });
}

export function fetchScheduleRunEvent(runId, eventId, signal) {
  return apiRequest(`/schedules/runs/${encodeURIComponent(runId)}/events/${encodeURIComponent(eventId)}`, { signal });
}

export function updateSchedule(jobKey, payload) {
  return apiRequest(`/schedules/${encodeURIComponent(jobKey)}`, { method: 'PUT', body: payload });
}

export function runScheduleNow(jobKey, payload = {}) {
  return apiRequest(`/schedules/${encodeURIComponent(jobKey)}/run`, {
    method: 'POST',
    ...(payload && Object.keys(payload).length > 0 ? { body: payload } : {}),
  });
}

export function stopScheduleNow(jobKey) {
  return apiRequest(`/schedules/${encodeURIComponent(jobKey)}/stop`, { method: 'POST' });
}

function buildTikTokSellerAffiliateParams(filters = {}) {
  const params = new URLSearchParams();
  if (filters.pageToken) params.set('page_token', filters.pageToken);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.searchKey) params.set('search_key', filters.searchKey);
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.status) params.set('status', filters.status);
  if (filters.startTime) params.set('create_time_ge', filters.startTime);
  if (filters.endTime) params.set('create_time_lt', filters.endTime);
  if (filters.dateField) params.set('date_field', filters.dateField);
  if (filters.orderStatus) params.set('order_status', filters.orderStatus);
  if (filters.shippingType) params.set('shipping_type', filters.shippingType);
  if (filters.warehouse) params.set('warehouse', filters.warehouse);
  if (filters.buyerCancellation) params.set('buyer_cancellation', filters.buyerCancellation);
  if (filters.refundStatus) params.set('refund_status', filters.refundStatus);
  if (filters.carrier) params.set('carrier', filters.carrier);
  if (filters.productSku) params.set('product_sku', filters.productSku);
  if (filters.settlementAmountMin !== '' && filters.settlementAmountMin != null) params.set('settlement_amount_min', filters.settlementAmountMin);
  if (filters.settlementAmountMax !== '' && filters.settlementAmountMax != null) params.set('settlement_amount_max', filters.settlementAmountMax);
  if (filters.deliveryIssue) params.set('delivery_issue', filters.deliveryIssue);
  if (filters.attentionOnly) params.set('attention_only', filters.attentionOnly);
  if (filters.programId) params.set('program_id', filters.programId);
  if (filters.orderId) params.set('order_id', filters.orderId);
  if (filters.productId) params.set('product_id', filters.productId);
  if (filters.creatorUsername) params.set('creator_username', filters.creatorUsername);
  if (filters.contentType) params.set('content_type', filters.contentType);
  if (filters.settlementStatus) params.set('settlement_status', filters.settlementStatus);
  if (filters.source) params.set('source', filters.source);
  return params;
}

function fetchTikTokSellerAffiliate(shopId, resource, filters = {}) {
  const params = buildTikTokSellerAffiliateParams(filters);
  const query = params.toString();
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/${resource}${query ? `?${query}` : ''}`, { signal: filters.signal });
}

export async function exportTikTokSellerAffiliateOrders(shopId, filters = {}, fallbackFilename = 'orders.xlsx') {
  const params = buildTikTokSellerAffiliateParams(filters);
  const query = params.toString();
  const sessionToken = getStoredSession()?.token || null;
  const response = await fetch(
    `${API_BASE_URL}/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/orders/export${query ? `?${query}` : ''}`,
    {
      method: 'GET',
      headers: {
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      signal: filters.signal,
    },
  );

  if (!response.ok) {
    let msg = `Xuất đơn hàng thất bại (${response.status})`;
    try {
      const err = await response.json();
      if (err?.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match ? match[1] : fallbackFilename;

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
  return true;
}

export const fetchTikTokSellerOpenCollaborations = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'open-collaborations', filters);
export const fetchTikTokSellerCreatorInvitations = (shopId) => fetchTikTokSellerAffiliate(shopId, 'creator-invitations');
export const fetchTikTokSellerAffiliateOrders = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'orders', filters);
export function fetchTikTokShopLiveOrders(shopId, filters = {}) {
  const query = buildTikTokSellerAffiliateParams(filters).toString();
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/live-orders${query ? `?${query}` : ''}`, { signal: filters.signal });
}
export const fetchTikTokSellerAffiliateOrderOverview = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'order-overview', filters);
export const fetchTikTokSellerAffiliateCreators = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'creators', filters);
export function fetchTikTokSellerSampleApplicationFulfillments(shopId, applicationId, signal) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/creators/${encodeURIComponent(applicationId)}/fulfillments`, { signal });
}
export function fetchShopOrderTracking(shopId, orderId, signal) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/orders/${encodeURIComponent(orderId)}/tracking`, { signal });
}
export const fetchTikTokSellerMarketplaceCreators = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'marketplace-creators', filters);
export function fetchTikTokSellerMarketplaceCreator(shopId, creatorId, signal) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/marketplace-creators/${encodeURIComponent(creatorId)}`, { signal });
}
export function inviteTikTokSellerMarketplaceCreator(shopId, creatorId, payload) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/marketplace-creators/${encodeURIComponent(creatorId)}/invitations`, {
    method: 'POST',
    body: payload,
  });
}
export function addTikTokSellerCreatorToInvitation(shopId, creatorId, collaborationId) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/marketplace-creators/${encodeURIComponent(creatorId)}/invitations/${encodeURIComponent(collaborationId)}/creators`, {
    method: 'POST',
  });
}
export function fetchTikTokSellerCreatorConversation(shopId, creatorId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.pageToken) params.set('page_token', filters.pageToken);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  const query = params.toString();
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/marketplace-creators/${encodeURIComponent(creatorId)}/conversation${query ? `?${query}` : ''}`, {
    signal: filters.signal,
  });
}
export function sendTikTokSellerCreatorMessage(shopId, creatorId, text) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/affiliate/marketplace-creators/${encodeURIComponent(creatorId)}/conversation/messages`, {
    method: 'POST',
    body: { text },
  });
}
export const fetchTikTokSellerCreatorContentDetails = (shopId, filters) => fetchTikTokSellerAffiliate(shopId, 'creator-content-details', filters);
export const fetchTikTokSellerOpenCollaborationSettings = (shopId, signal) => fetchTikTokSellerAffiliate(shopId, 'open-collaboration-settings', { signal });

export function fetchTikTokCreatorPerformance(shopId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.windowType) params.set('window_type', filters.windowType);
  if (filters.endDay) params.set('end_day', filters.endDay.replaceAll('-', ''));
  if (filters.planType) params.set('plan_type', filters.planType);
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.page) params.set('page', filters.page);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/creator-performance?${params.toString()}`, { signal: filters.signal });
}

export function syncTikTokCreatorPerformance(shopId, payload) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}/creator-performance/sync`, {
    method: 'POST',
    body: {
      window_type: payload.windowType,
      ...(payload.endDay ? { end_day: payload.endDay.replaceAll('-', '') } : {}),
      plan_type: payload.planType || 'ALL',
    },
  });
}

export function disconnectTikTokShopAuthorization(authorizationId) {
  return apiRequest(`/tiktok-shop/connections/${encodeURIComponent(authorizationId)}`, { method: 'DELETE' });
}

export function disconnectTikTokShop(shopId) {
  return apiRequest(`/tiktok-shop/shops/${encodeURIComponent(shopId)}`, { method: 'DELETE' });
}

export function disconnectTikTokPartner(creatorId) {
  return apiRequest(`/bookings/tiktok-partner/${encodeURIComponent(creatorId)}`, { method: 'DELETE' });
}

export function fetchTikTokPartnerCreatorOverview(creatorId, signal) {
  return apiRequest(`/bookings/tiktok-partner/creators/${encodeURIComponent(creatorId)}/overview`, { signal });
}

const videoQuery = (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', filters.page);
  if (filters.pageSize) params.set('page_size', filters.pageSize);
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  if (filters.channelId) params.set('channel_id', filters.channelId);
  const query = params.toString();
  return `/videos${query ? `?${query}` : ''}`;
};

export function fetchVideoPage(filters = {}) {
  return apiRequest(videoQuery(filters), { signal: filters.signal });
}

export async function fetchVideos(signalOrFilters) {
  const filters = signalOrFilters && typeof signalOrFilters === 'object' && 'aborted' in signalOrFilters
    ? { signal: signalOrFilters }
    : (signalOrFilters || {});
  const payload = await fetchVideoPage({ pageSize: 100, ...filters });
  return Array.isArray(payload) ? payload : payload.items || [];
}

function buildChannelReportParams({
  month, startDate, endDate, teamId, teamIds, userId, channelId, metric, view, page, pageSize,
} = {}) {
  const params = new URLSearchParams();
  if (page !== undefined) params.set('page', String(page));
  if (pageSize !== undefined) params.set('page_size', String(pageSize));
  if (startDate || endDate) {
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
  } else if (month) {
    params.set('month', month);
  }
  if (teamId && teamId !== 'all') params.set('team_id', teamId);
  if (teamIds && teamIds !== 'all') {
    const serialized = Array.isArray(teamIds) ? teamIds.join(',') : teamIds;
    if (serialized) params.set('team_ids', serialized);
  }
  if (userId && userId !== 'all') params.set('user_id', userId);
  if (channelId && channelId !== 'all') params.set('channel_ids', channelId);
  if (metric) params.set('metric', metric);
  if (view) params.set('view', view);
  return params;
}

export function fetchChannelReport({
  month, startDate, endDate, teamId, teamIds, userId, channelId, metric, view, page = 1, pageSize = 20, signal,
} = {}) {
  const params = buildChannelReportParams({
    month, startDate, endDate, teamId, teamIds, userId, channelId, metric, view, page, pageSize,
  });
  return apiRequest(`/reports/channel?${params.toString()}`, { signal });
}

export async function exportChannelReport({
  month, startDate, endDate, teamId, teamIds, userId, channelId, metric = 'content', signal,
} = {}) {
  const params = buildChannelReportParams({
    month, startDate, endDate, teamId, teamIds, userId, channelId, metric,
  });
  const sessionToken = getStoredSession()?.token || null;
  const response = await fetch(`${API_BASE_URL}/reports/channel/export?${params.toString()}`, {
    method: 'GET',
    headers: {
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
    signal,
  });

  if (!response.ok) {
    let msg = `Xuất Excel thất bại (${response.status})`;
    try {
      const err = await response.json();
      if (err?.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const periodLabel = month || [startDate, endDate].filter(Boolean).join('_') || 'all';
  const filename = match ? match[1] : `bao_cao_video_thanh_vien_${periodLabel}.xlsx`;

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
  return true;
}

export function fetchChannelReportMemberDetail(userId, {
  month, startDate, endDate, teamId, teamIds, channelId, metric, page = 1, pageSize = 20, signal,
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (startDate || endDate) {
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
  } else if (month) {
    params.set('month', month);
  }
  if (teamId && teamId !== 'all') params.set('team_id', teamId);
  if (teamIds && teamIds !== 'all') {
    const serialized = Array.isArray(teamIds) ? teamIds.join(',') : teamIds;
    if (serialized) params.set('team_ids', serialized);
  }
  if (channelId && channelId !== 'all') params.set('channel_ids', channelId);
  if (metric) params.set('metric', metric);
  return apiRequest(`/reports/channel/members/${encodeURIComponent(userId)}?${params.toString()}`, { signal });
}

export function fetchChannelReportVideoDailyRevenue(platformVideoId, {
  month, startDate, endDate, signal,
} = {}) {
  const params = new URLSearchParams();
  if (startDate || endDate) {
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
  } else if (month) {
    params.set('month', month);
  }
  return apiRequest(`/reports/channel/videos/${encodeURIComponent(platformVideoId)}/revenue-daily?${params.toString()}`, { signal });
}

export function fetchVideoOptions(signal) {
  return apiRequest('/videos/options', { signal });
}

export function fetchKpis(signal, role, filters = {}) {
  const params = new URLSearchParams();
  if (role) params.set('role', role);
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  const query = params.toString();
  return apiRequest(`/reports/kpis${query ? `?${query}` : ''}`, { signal });
}

export function fetchDashboard({
  signal,
  channelId,
  startDate,
  endDate,
  userId,
  metric,
  topMetric,
  page,
  pageSize,
} = {}) {
  const params = new URLSearchParams();
  if (channelId) params.set('channel_id', channelId);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (userId) params.set('user_id', userId);
  if (metric) params.set('metric', metric);
  if (topMetric) params.set('top_metric', topMetric);
  if (page) params.set('page', page);
  if (pageSize) params.set('page_size', pageSize);
  const query = params.toString();
  return apiRequest(`/reports/dashboard${query ? `?${query}` : ''}`, { signal });
}

export function fetchDashboardVideos({
  signal,
  channelId,
  startDate,
  endDate,
  userId,
  date,
  page,
  pageSize,
  search,
  sortBy,
  sortDirection,
} = {}) {
  const params = new URLSearchParams();
  if (channelId) params.set('channel_id', channelId);
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  if (userId) params.set('user_id', userId);
  if (date) params.set('date', date);
  if (page) params.set('page', page);
  if (pageSize) params.set('page_size', pageSize);
  if (search) params.set('search', search);
  if (sortBy) params.set('sort_by', sortBy);
  if (sortDirection) params.set('sort_direction', sortDirection);
  const query = params.toString();
  return apiRequest(`/reports/dashboard/videos${query ? `?${query}` : ''}`, { signal });
}

export function fetchKocDetail(creatorId, { signal, startDate, endDate } = {}) {
  const params = new URLSearchParams();
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  const query = params.toString();
  return apiRequest(`/reports/koc/${encodeURIComponent(creatorId)}/detail${query ? `?${query}` : ''}`, { signal });
}


export function fetchChannels(signal) {
  return apiRequest('/channels', { signal });
}

export function deleteChannel(channelId) {
  return apiRequest(`/channels/${channelId}`, {
    method: 'DELETE',
  });
}

export function syncChannelVideos(channelId) {
  return apiRequest(`/channels/${channelId}/sync-videos`, {
    method: 'POST',
  });
}

export function revokeChannelAuthorization(channelId) {
  return apiRequest(`/channels/${channelId}/revoke`, {
    method: 'POST',
  });
}

export function createUser(payload) {
  return apiRequest('/users', {
    method: 'POST',
    body: payload,
  });
}

export function createRole(payload) {
  return apiRequest('/roles', { method: 'POST', body: payload });
}

export function createContentTeam(payload) {
  return apiRequest('/content-teams', {
    method: 'POST',
    body: payload,
  });
}

export function updateContentTeam(teamId, payload) {
  return apiRequest(`/content-teams/${encodeURIComponent(teamId)}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteContentTeam(teamId) {
  return apiRequest(`/content-teams/${encodeURIComponent(teamId)}`, {
    method: 'DELETE',
  });
}

export function updateRole(roleKey, payload) {
  return apiRequest(`/roles/${encodeURIComponent(roleKey)}`, { method: 'PATCH', body: payload });
}

export function deleteRole(roleKey) {
  return apiRequest(`/roles/${encodeURIComponent(roleKey)}`, { method: 'DELETE' });
}

export function createBooking(payload) {
  return apiRequest('/bookings', {
    method: 'POST',
    body: payload,
  });
}

export function updateBooking(bookingId, payload) {
  return apiRequest(`/bookings/${bookingId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function matchBookingVideo(bookingId, { videoId, videoUrl } = {}) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingId)}/video-match`, {
    method: 'POST',
    body: {
      ...(videoId ? { video_id: videoId } : {}),
      ...(videoUrl ? { video_url: videoUrl } : {}),
    },
  });
}

export function deleteBooking(bookingId) {
  return apiRequest(`/bookings/${bookingId}`, {
    method: 'DELETE',
  });
}

export function updateUser(userId, payload) {
  return apiRequest(`/users/${userId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteUser(userId, { bookingAction = 'keep' } = {}) {
  return apiRequest(`/users/${userId}`, {
    method: 'DELETE',
    body: { booking_action: bookingAction },
  });
}

export function createChannel(payload) {
  return apiRequest('/channels', {
    method: 'POST',
    body: payload,
  });
}

export function updateChannel(channelId, payload) {
  return apiRequest(`/channels/${encodeURIComponent(channelId)}`, {
    method: 'PUT',
    body: payload,
  });
}

export function createVideo(payload) {
  return apiRequest('/videos', {
    method: 'POST',
    body: payload,
  });
}

export function loginAdmin(payload) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function getTikTokOauthUrl() {
  return apiRequest('/channels/oauth/tiktok/start').then((response) => response.authorizeUrl);
}

export function fetchQueues({ status = 'ALL', queueName = 'tiktok-sync', limit = 50 } = {}, signal) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.set('status', status);
  if (queueName) params.set('queueName', queueName);
  if (limit) params.set('limit', String(limit));
  return apiRequest(`/queues?${params.toString()}`, { signal });
}

export function triggerQueueTestJob(queueName = 'tiktok-sync', payload = {}) {
  return apiRequest(`/queues/${encodeURIComponent(queueName)}/test-job`, {
    method: 'POST',
    body: payload,
  });
}

export function retryAllFailedQueueJobs(queueName = 'tiktok-sync') {
  return apiRequest(`/queues/${encodeURIComponent(queueName)}/retry-all-failed`, {
    method: 'POST',
  });
}

export function cleanQueueJobs(queueName = 'tiktok-sync', type = 'completed') {
  return apiRequest(`/queues/${encodeURIComponent(queueName)}/clean`, {
    method: 'POST',
    body: { type },
  });
}

export function retryQueueJob(queueName = 'tiktok-sync', jobId) {
  return apiRequest(`/queues/${encodeURIComponent(queueName)}/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST',
  });
}

export function deleteQueueJob(queueName = 'tiktok-sync', jobId) {
  return apiRequest(`/queues/${encodeURIComponent(queueName)}/jobs/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
  });
}

export function fetchTikTokApps(signal) {
  return apiRequest('/tiktok-apps', { signal });
}

export function createTikTokApp(data) {
  return apiRequest('/tiktok-apps', {
    method: 'POST',
    body: data,
  });
}

export function updateTikTokApp(id, data) {
  return apiRequest(`/tiktok-apps/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: data,
  });
}

export function deleteTikTokApp(id) {
  return apiRequest(`/tiktok-apps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function toggleTikTokAppStatus(id, isActive) {
  return apiRequest(`/tiktok-apps/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { is_active: isActive },
  });
}

export function fetchTikTokAppSecret(id) {
  return apiRequest(`/tiktok-apps/${encodeURIComponent(id)}/secret`);
}
