import assert from 'node:assert/strict';
import test from 'node:test';
import {
  downloadBookingOrdersExcel,
  fetchLiveChannels,
  fetchTikTokSellerCreatorInvitations, fetchActiveTikTokApps, fetchBookingById, fetchBookingProductPerformance, fetchBookingTargetKocDetail, fetchBookings, fetchChannelReport, fetchChannelReportMemberDetail, fetchDashboardVideos, fetchTikTokSellerAffiliateOrderOverview, fetchTikTokSellerAffiliateOrders, fetchTikTokSellerMarketplaceCreator, fetchTikTokSellerMarketplaceCreators, fetchTikTokShopAnalytics, fetchTikTokShopVideoAnalytics, fetchTikTokShopVideoPerformance, fetchTikTokShopVideoThumbnail, fetchUsers, startTikTokPartnerOauth, startTikTokShopOauth, syncChannelVideos, syncTikTokShopAnalytics, syncTikTokShopVideoPerformance,
  deleteUser, fetchTikTokApps, createTikTokApp, updateTikTokApp, deleteTikTokApp, toggleTikTokAppStatus, fetchTikTokAppSecret,
} from '../src/lib/api.js';
import { getStoredSession, saveStoredSession } from '../src/lib/session.js';

function createStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

function createSession(id) {
  const payload = Buffer.from(JSON.stringify({
    role: 'admin',
    exp: Date.now() + 60_000,
  })).toString('base64url');
  return { token: `${payload}.${id}`, user: { id } };
}

async function withBrowser(callback) {
  const descriptors = new Map(
    ['window', 'localStorage', 'fetch'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  const browserWindow = new EventTarget();
  browserWindow.setTimeout = (handler, delay) => setTimeout(handler, delay);
  browserWindow.clearTimeout = (timeoutId) => clearTimeout(timeoutId);

  Object.defineProperty(globalThis, 'window', { configurable: true, value: browserWindow });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createStorage() });

  try {
    await callback();
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function errorResponse(status, message) {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('LIVE loads TikTok channel names through the LIVE endpoint', async () => {
  await withBrowser(async () => {
    const controller = new AbortController();
    globalThis.fetch = async (url, options) => {
      assert.equal(url, '/api/tiktok-shop/live-channels');
      assert.equal(options.signal, controller.signal);
      return Response.json([{ username: 'shop.internal' }]);
    };
    assert.deepEqual(await fetchLiveChannels(controller.signal), [{ username: 'shop.internal' }]);
  });
});

test('booking hashtag mode is forwarded to both report and Excel export', async () => {
  await withBrowser(async () => {
    let reportUrl;
    globalThis.fetch = async (url) => {
      reportUrl = url;
      return new Response('[]', { headers: { 'Content-Type': 'application/json' } });
    };
    await fetchBookings(undefined, { month: '2026-10', hashtagFilter: true });
    assert.equal(new URL(reportUrl, 'https://example.test').searchParams.get('hashtag_filter'), 'true');
    let exportBody;
    globalThis.fetch = async (_url, options) => {
      exportBody = JSON.parse(options.body);
      return errorResponse(500, 'Export unavailable');
    };
    await assert.rejects(downloadBookingOrdersExcel({
      month: '2026-10', hashtagFilter: true, staffIds: [21], shopId: 1, videoIds: ['7696845877435960596'],
    }), /Export unavailable/);
    assert.equal(exportBody.hashtagFilter, true);
    assert.deepEqual(exportBody.staffIds, [21]);
    assert.equal(exportBody.shopId, 1);
  });
});

test('booking Excel export posts selected staff, shop and video IDs with the current period', async () => {
  await withBrowser(async () => {
    let request;
    globalThis.fetch = async (url, options) => {
      request = { url, ...options };
      return errorResponse(500, 'Export unavailable');
    };
    await assert.rejects(downloadBookingOrdersExcel({
      month: '2026-11', staffIds: ['2', '3'], shopId: '5', videoIds: ['video-2', 'video-3'],
    }), /Export unavailable/);
    assert.ok(request.url.endsWith('/bookings/export-orders'));
    assert.equal(request.method, 'POST');
    assert.deepEqual(JSON.parse(request.body), {
      month: '2026-11', staffIds: ['2', '3'], shopId: '5', videoIds: ['video-2', 'video-3'], format: 'xlsx',
    });
  });
});

test('a delayed 401 from an old request does not remove the new login', async () => {
  await withBrowser(async () => {
    const oldSession = createSession('old');
    const newSession = createSession('new');
    let resolveFetch;
    globalThis.fetch = () => new Promise((resolve) => { resolveFetch = resolve; });

    saveStoredSession(oldSession);
    const request = fetchUsers();
    saveStoredSession(newSession);
    resolveFetch(errorResponse(401, 'Session expired'));

    await assert.rejects(request, /Session expired/);
    assert.equal(getStoredSession()?.token, newSession.token);
  });
});

test('a current admin 401 clears the session while a platform 428 does not', async () => {
  await withBrowser(async () => {
    const session = createSession('current');
    saveStoredSession(session);
    globalThis.fetch = async () => errorResponse(428, 'TikTok authorization is required');

    await assert.rejects(syncChannelVideos(1), /TikTok authorization is required/);
    assert.equal(getStoredSession()?.token, session.token);

    globalThis.fetch = async () => errorResponse(401, 'Session expired');
    await assert.rejects(fetchUsers(), /Session expired/);
    assert.equal(getStoredSession(), null);
  });
});

test('TikTok Shop API helpers preserve analytics filters, sync payload and abort signal', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('shop-admin'));
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ authorizeUrl: 'https://services.example.test/authorize', snapshots: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await startTikTokShopOauth();
    await startTikTokShopOauth(undefined, 'partner', 'VN');
    await startTikTokShopOauth(undefined, 'partner', 'US');
    await fetchTikTokShopAnalytics(7, { startDate: '2026-06-01', endDate: '2026-07-01', currency: 'LOCAL' });
    await fetchTikTokShopVideoAnalytics(7, {
      startDate: '2026-06-01', endDate: '2026-07-01', currency: 'LOCAL', accountType: 'ALL', sortField: 'gmv', sortOrder: 'DESC', pageSize: 100,
    });
    await fetchTikTokShopVideoPerformance(7, {
      startDate: '2026-06-01', endDate: '2026-07-01', currency: 'LOCAL', exportId: 12, page: 2, pageSize: 100,
    });
    await syncTikTokShopVideoPerformance(7, {
      start_date: '2026-06-01', end_date: '2026-07-01', currency: 'LOCAL',
    });
    const controller = new AbortController();
    await syncTikTokShopAnalytics(7, { start_date: '2026-06-01', end_date: '2026-07-01', currency: 'LOCAL' }, controller.signal);

    assert.equal(calls[0].url, '/api/tiktok-shop/oauth/start');
    assert.equal(calls[1].url, '/api/tiktok-shop/oauth/start?app_type=partner_vn&region=VN');
    assert.equal(calls[2].url, '/api/tiktok-shop/oauth/start?app_type=partner_us&region=US');
    assert.equal(calls[3].url, '/api/tiktok-shop/shops/7/analytics?start_date=2026-06-01&end_date=2026-07-01&currency=LOCAL');
    assert.equal(calls[4].url, '/api/tiktok-shop/shops/7/video-analytics?start_date=2026-06-01&end_date=2026-07-01&currency=LOCAL&account_type=ALL&sort_field=gmv&sort_order=DESC&page_size=100');
    assert.equal(calls[5].url, '/api/tiktok-shop/shops/7/video-performance?start_date=2026-06-01&end_date=2026-07-01&currency=LOCAL&export_id=12&page=2&page_size=100');
    assert.equal(calls[6].url, '/api/tiktok-shop/shops/7/video-performance/sync');
    assert.equal(calls[6].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[6].options.body), {
      start_date: '2026-06-01', end_date: '2026-07-01', currency: 'LOCAL',
    });
    assert.equal(calls[7].url, '/api/tiktok-shop/shops/7/analytics/sync');
    assert.equal(calls[7].options.method, 'POST');
    assert.equal(calls[7].options.signal, controller.signal);
    assert.deepEqual(JSON.parse(calls[7].options.body), {
      start_date: '2026-06-01', end_date: '2026-07-01', currency: 'LOCAL',
    });
  });
});

test('affiliate order helper preserves date range and cursor pagination filters', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ orders: [], next_page_token: '' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchTikTokSellerAffiliateOrders(7, {
      startTime: 1788195600,
      endTime: 1790874000,
      pageSize: 20,
      pageToken: 'next-page',
      keyword: 'serum',
      dateField: 'update_time',
      orderStatus: 'IN_TRANSIT',
      shippingType: 'TIKTOK',
      warehouse: 'WH-01',
      buyerCancellation: 'no',
      refundStatus: 'yes',
      carrier: 'J&T',
      productSku: 'SKU-9',
      settlementAmountMin: '10',
      settlementAmountMax: '50',
      deliveryIssue: 'yes',
      attentionOnly: 'yes',
      creatorUsername: 'creator_one',
      contentType: 'VIDEO',
      settlementStatus: 'SETTLED',
      source: 'db',
    });

    assert.equal(requestUrl, '/api/tiktok-shop/shops/7/affiliate/orders?page_token=next-page&page_size=20&keyword=serum&create_time_ge=1788195600&create_time_lt=1790874000&date_field=update_time&order_status=IN_TRANSIT&shipping_type=TIKTOK&warehouse=WH-01&buyer_cancellation=no&refund_status=yes&carrier=J%26T&product_sku=SKU-9&settlement_amount_min=10&settlement_amount_max=50&delivery_issue=yes&attention_only=yes&creator_username=creator_one&content_type=VIDEO&settlement_status=SETTLED&source=db');
  });
});

test('affiliate order overview helper preserves the active order filters', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ kpis: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchTikTokSellerAffiliateOrderOverview(7, {
      startTime: 1788195600,
      endTime: 1790874000,
      keyword: 'serum',
      dateField: 'update_time',
      orderStatus: 'COMPLETED',
      refundStatus: 'no',
      contentType: 'VIDEO',
      settlementStatus: 'SETTLED',
    });

    assert.equal(requestUrl, '/api/tiktok-shop/shops/7/affiliate/order-overview?keyword=serum&create_time_ge=1788195600&create_time_lt=1790874000&date_field=update_time&order_status=COMPLETED&refund_status=no&content_type=VIDEO&settlement_status=SETTLED');
  });
});

test('Channel report helper supports month presets and custom date ranges', async () => {
  await withBrowser(async () => {
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(url);
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchChannelReport({ month: '2026-07', teamId: '4', userId: '9', channelId: '3', view: 'comparison' });
    await fetchChannelReport({ startDate: '2026-07-05', endDate: '2026-07-12' });
    await fetchChannelReportMemberDetail(9, { month: '2026-07', teamId: '4', channelId: '3', page: 2, pageSize: 10 });

    assert.equal(calls[0], '/api/reports/channel?page=1&page_size=20&month=2026-07&team_id=4&user_id=9&channel_ids=3&view=comparison');
    assert.equal(calls[1], '/api/reports/channel?page=1&page_size=20&start_date=2026-07-05&end_date=2026-07-12');
    assert.equal(calls[2], '/api/reports/channel/members/9?page=2&page_size=10&month=2026-07&team_id=4&channel_ids=3');
  });
});

test('Booking KOC detail helper sends the selected performance period', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookingTargetKocDetail({
      shopId: 3,
      creatorOpenId: 'creator-open-id',
      username: 'demo.creator',
      windowType: 'PAST_30_DAYS',
    });

    assert.equal(requestUrl, '/api/bookings/target-kocs/detail?shop_id=3&creator_open_id=creator-open-id&username=demo.creator&window_type=PAST_30_DAYS');
  });
});

test('Booking list helper sends the table reference period', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookings(undefined, { windowType: 'PAST_7_DAYS' });

    assert.equal(requestUrl, '/api/bookings?window_type=PAST_7_DAYS');
  });
});

test('Booking detail helper loads one booking lazily', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ id: 42 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const booking = await fetchBookingById(42);

    assert.equal(requestUrl, '/api/bookings/42');
    assert.equal(booking.id, 42);
  });
});

test('Booking list helper can skip product performance for the video view', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookings(undefined, { includeProductPerformance: false });

    assert.equal(requestUrl, '/api/bookings?include_product_performance=false');
  });
});

test('Booking list helper scopes creator history to one staff member', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookings(undefined, {
      creatorUsername: 'zahra.shop89',
      staffId: 22,
    });

    assert.equal(requestUrl, '/api/bookings?creator_username=zahra.shop89&staff_id=22');
  });
});

test('Booking list helper sends an inclusive custom date range', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookings(undefined, {
      windowType: 'CUSTOM',
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      startTime: 1782835200,
      endTime: 1785513600,
    });

    assert.equal(requestUrl, '/api/bookings?window_type=CUSTOM&start_date=2026-07-01&end_date=2026-07-31&start_time=1782835200&end_time=1785513600');
  });
});

test('Booking product performance helper sends date range and month filters', async () => {
  await withBrowser(async () => {
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ performance: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchBookingProductPerformance(undefined, {
      month: '2026-08',
      startDate: '2026-08-01',
      endDate: '2026-08-31',
    });

    assert.equal(requestUrl, '/api/bookings/product-performance?month=2026-08&start_date=2026-08-01&end_date=2026-08-31');
  });
});

test('Creator OAuth helper sends either creator_id or the explicit create_koc intent', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('creator-admin'));
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(url);
      return new Response(JSON.stringify({ authorizeUrl: 'https://services.example.test/authorize' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await startTikTokPartnerOauth('/manage/koc-performance', { creatorId: 42 });
    await startTikTokPartnerOauth('/manage/koc-performance', { createKoc: true });

    assert.equal(calls[0], '/api/bookings/tiktok-partner/oauth/start?return_path=%2Fmanage%2Fkoc-performance&creator_id=42');
    assert.equal(calls[1], '/api/bookings/tiktok-partner/oauth/start?return_path=%2Fmanage%2Fkoc-performance&create_koc=true');
  });
});

test('Video thumbnail helper encodes the TikTok identity and preserves abort signal', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('thumbnail-admin'));
    let request;
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ thumbnail_url: 'https://example.test/cover.webp' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const controller = new AbortController();
    await fetchTikTokShopVideoThumbnail(7, '7657874522896436487', 'creator.name', controller.signal);
    assert.equal(request.url, '/api/tiktok-shop/shops/7/video-thumbnails/7657874522896436487?username=creator.name');
    assert.equal(request.options.signal, controller.signal);
  });
});

test('Video thumbnail helper can skip the unused post-date lookup', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('thumbnail-summary-admin'));
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ thumbnail_url: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchTikTokShopVideoThumbnail(
      7,
      '7657874522896436487',
      'creator.name',
      undefined,
      { includePostDate: false },
    );
    assert.equal(
      requestUrl,
      '/api/tiktok-shop/shops/7/video-thumbnails/7657874522896436487?username=creator.name&include_post_date=false',
    );
  });
});

test('Active TikTok app helper deduplicates concurrent header requests', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('active-app-admin'));
    let calls = 0;
    let resolveFetch;
    globalThis.fetch = async () => {
      calls += 1;
      await new Promise((resolve) => { resolveFetch = resolve; });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const first = fetchActiveTikTokApps();
    const second = fetchActiveTikTokApps();
    assert.equal(calls, 1);
    resolveFetch();
    await Promise.all([first, second]);
    assert.equal(calls, 1);
  });
});

test('Creator Marketplace helper sends the discovery keyword and pagination', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('marketplace-admin'));
    let request;
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ creators: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const controller = new AbortController();
    await fetchTikTokSellerMarketplaceCreators(7, {
      keyword: '@demo.creator', pageToken: 'next-page', pageSize: 20, searchKey: 'stable-search', signal: controller.signal,
    });

    assert.equal(request.url, '/api/tiktok-shop/shops/7/affiliate/marketplace-creators?page_token=next-page&page_size=20&keyword=%40demo.creator&search_key=stable-search');
    assert.equal(request.options.signal, controller.signal);
  });
});

test('Creator Marketplace detail helper encodes the creator id', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('marketplace-detail-admin'));
    let requestUrl;
    globalThis.fetch = async (url) => {
      requestUrl = url;
      return new Response(JSON.stringify({ creator: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchTikTokSellerMarketplaceCreator(7, 'creator/open id');

    assert.equal(requestUrl, '/api/tiktok-shop/shops/7/affiliate/marketplace-creators/creator%2Fopen%20id');
  });
});

test('fetchDashboardVideos helper formats query parameters correctly', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('dashboard-admin'));
    let request;
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ videos: [], video_pagination: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const controller = new AbortController();
    await fetchDashboardVideos({
      channelId: '10',
      userId: '5',
      startDate: '2026-08-01',
      endDate: '2026-08-31',
      date: '2026-08-15',
      page: 3,
      pageSize: 25,
      signal: controller.signal,
    });

    assert.equal(
      request.url,
      '/api/reports/dashboard/videos?channel_id=10&start_date=2026-08-01&end_date=2026-08-31&user_id=5&date=2026-08-15&page=3&page_size=25',
    );
    assert.equal(request.options.signal, controller.signal);
  });
});

test('TikTok App API helpers dispatch correct paths, methods, and payloads', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('apps-admin'));
    const requests = [];
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return new Response(JSON.stringify({ success: true, id: 10 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const controller = new AbortController();
    await fetchTikTokApps(controller.signal);
    assert.equal(requests[0].url, '/api/tiktok-apps');
    assert.equal(requests[0].options.signal, controller.signal);

    await createTikTokApp({ name: 'App 1', app_type: 'partner', region: 'VN' });
    assert.equal(requests[1].url, '/api/tiktok-apps');
    assert.equal(requests[1].options.method, 'POST');
    assert.deepEqual(JSON.parse(requests[1].options.body), { name: 'App 1', app_type: 'partner', region: 'VN' });

    await updateTikTokApp(10, { name: 'App 1 Updated' });
    assert.equal(requests[2].url, '/api/tiktok-apps/10');
    assert.equal(requests[2].options.method, 'PUT');
    assert.deepEqual(JSON.parse(requests[2].options.body), { name: 'App 1 Updated' });

    await toggleTikTokAppStatus(10, false);
    assert.equal(requests[3].url, '/api/tiktok-apps/10/status');
    assert.equal(requests[3].options.method, 'PATCH');
    assert.deepEqual(JSON.parse(requests[3].options.body), { is_active: false });

    await deleteTikTokApp(10);
    assert.equal(requests[4].url, '/api/tiktok-apps/10');
    assert.equal(requests[4].options.method, 'DELETE');

    await fetchTikTokAppSecret(10);
    assert.equal(requests[5].url, '/api/tiktok-apps/10/secret');
  });
});

test('API responses refresh current permissions even when a revoked action returns 403', async () => {
  await withBrowser(async () => {
    const session = createSession('current');
    saveStoredSession({ ...session, user: { ...session.user, role: 'admin', permissions: ['app.manage'] } });
    globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Forbidden' }), {
      status: 403,
      headers: { 'X-Session-Access': JSON.stringify({ role: 'member', permissions: [] }) },
    });
    await assert.rejects(fetchUsers(), /Forbidden/);
    assert.equal(getStoredSession().user.role, 'member');
    assert.deepEqual(getStoredSession().user.permissions, []);
  });
});

test('a delayed permission response cannot overwrite a newer login', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('old'));
    let resolveFetch;
    globalThis.fetch = () => new Promise((resolve) => { resolveFetch = resolve; });
    const request = fetchUsers();
    const newSession = createSession('new');
    saveStoredSession(newSession);
    resolveFetch(new Response('[]', {
      headers: { 'X-Session-Access': JSON.stringify({ role: 'member', permissions: [] }) },
    }));
    await request;
    assert.deepEqual(getStoredSession(), newSession);
  });
});


test('creator invite picker uses its own endpoint after campaign management is retired', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('invite-picker'));
    globalThis.fetch = async (url) => {
      assert.equal(url, '/api/tiktok-shop/shops/7/affiliate/creator-invitations');
      return new Response(JSON.stringify({ invitations: [{ id: 'invitation-1' }] }), { status: 200 });
    };
    const result = await fetchTikTokSellerCreatorInvitations(7);
    assert.equal(result.invitations[0].id, 'invitation-1');
  });
});


test('deleteUser preserves booking history by default and sends an explicit deletion choice', async () => {
  await withBrowser(async () => {
    saveStoredSession(createSession('admin'));
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ message: 'User deleted successfully' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    await deleteUser(7);
    await deleteUser(8, { bookingAction: 'delete' });
    assert.ok(calls[0].url.endsWith('/users/7'));
    assert.ok(calls[1].url.endsWith('/users/8'));
    assert.equal(calls[0].options.method, 'DELETE');
    assert.equal(calls[1].options.method, 'DELETE');
    assert.deepEqual(JSON.parse(calls[0].options.body), { booking_action: 'keep' });
    assert.deepEqual(JSON.parse(calls[1].options.body), { booking_action: 'delete' });
  });
});
