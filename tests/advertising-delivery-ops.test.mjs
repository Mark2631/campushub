import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('marketplace home routes supplier enquiries through the private management WhatsApp contact', async () => {
  const [home, advert, contact] = await Promise.all([
    read('../app/page.tsx'),
    read('../app/sell/page.tsx'),
    read('../components/WhatsAppButton.tsx'),
  ]);

  assert.ok(home.includes("import WhatsAppButton from '../components/WhatsAppButton';"));
  assert.ok(home.includes('listingId="supplier-enquiry"'));
  assert.ok(home.includes('label="Chat with me"'));
  assert.ok(advert.includes('review every submission before it appears'));
  assert.ok(contact.includes("rpc('get_campustrader_whatsapp')"));
  assert.ok(!contact.includes('+254745706087'));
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
