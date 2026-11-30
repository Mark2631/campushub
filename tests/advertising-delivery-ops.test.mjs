import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('marketplace home gives suppliers a direct WhatsApp advertising path', async () => {
  const [home, advert] = await Promise.all([
    read('../app/page.tsx'),
    read('../components/AdvertiseWithUs.tsx'),
  ]);

  assert.ok(home.includes("import AdvertiseWithUs from '../components/AdvertiseWithUs';"));
  assert.ok(home.includes('<AdvertiseWithUs />'));
  assert.ok(advert.includes("const publicWhatsAppNumber = '07457066087';"));
  assert.ok(advert.includes('WhatsApp link pending number confirmation'));
  assert.ok(!advert.includes('wa.me/254745706087'));
  assert.ok(advert.includes('Send us the details and photos.'));
  assert.ok(advert.includes('const advertisingWhatsAppUrl: string | null = null;'));
  assert.ok(advert.includes('publish selected listings'));
});

test('D-Delivery admin queue prioritizes open work and supports useful search filters', async () => {
  const desk = await read('../components/AdminTransactionDesk.tsx');

  assert.ok(desk.includes("const [deliveryFilter, setDeliveryFilter] = useState('open')"));
  assert.ok(desk.includes('function deliveryQueueGroup(state: string)'));
  assert.ok(desk.includes('const visibleDeliveries = [...deliveries]'));
  assert.ok(desk.includes('Order number, item, buyer or seller'));
  assert.ok(desk.includes('<option value="awaiting_rider">Awaiting rider</option>'));
  assert.ok(desk.includes('<option value="in_progress">In progress</option>'));
  assert.ok(desk.includes('return aOpen ? difference : -difference;'));
});

test('D-Delivery admin view offers normalized receiver and rider contact actions', async () => {
  const desk = await read('../components/AdminTransactionDesk.tsx');

  assert.ok(desk.includes('normalizeKenyanPhone(fulfillmentDetails?.receiver_phone'));
  assert.ok(desk.includes('normalizeKenyanPhone(fulfillmentDetails?.buyer_phone'));
  assert.ok(desk.includes('WhatsApp receiver'));
  assert.ok(desk.includes('WhatsApp rider'));
  assert.ok(desk.includes('encodeURIComponent(receiverWhatsAppText)'));
  assert.ok(desk.includes('encodeURIComponent(riderWhatsAppText)'));
  assert.ok(desk.includes('adminUpdateManualDelivery('));
});

test('service delivery queue supports open/all status views and validated WhatsApp contact', async () => {
  const requests = await read('../components/ManualDeliveryRequests.tsx');

  assert.ok(requests.includes("const [statusFilter, setStatusFilter] = useState('open')"));
  assert.ok(requests.includes('const visibleRequests = requests.filter'));
  assert.ok(requests.includes('Product, contact, phone or route'));
  assert.ok(requests.includes('normalizeKenyanPhone(request.contact_phone)'));
  assert.ok(requests.includes('Phone number needs verification'));
  assert.ok(requests.includes('https://wa.me/${normalizedContactPhone}?text=${encodeURIComponent(contactMessage)}'));
});
