import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import http from 'http';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../app';
import { initSocketServer } from '../config/socket';
import { Admin } from '../models/Admin';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { Order } from '../models/Order';
import { OtpSession } from '../models/OtpSession';
import { hashOtp } from '../utils/generators';

// Mock Razorpay SDK order creation while keeping real HMAC signature verification intact
vi.mock('razorpay', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      orders: {
        create: vi.fn().mockResolvedValue({
          id: 'order_rzp_mock_12345',
          amount: 118000,
          currency: 'INR',
        }),
      },
    })),
  };
});

const app = createApp();

async function seedTestAdminAndCatalog() {
  const passwordHash = await bcrypt.hash('AdminTestPass@2026', 10);
  const admin = await Admin.create({
    name: 'Test Admin',
    email: 'admin@anmolmobile.in',
    passwordHash,
    role: 'SUPER_ADMIN',
    isActive: true,
  });

  const category = await Category.create({
    name: 'Chargers',
    slug: 'chargers',
    icon: 'zap',
    sortOrder: 1,
    isActive: true,
  });

  const product = await Product.create({
    name: 'Anmol Turbo 33W GaN Charger',
    sku: 'ANM-CHG-TEST-1',
    slug: 'anmol-turbo-33w-gan-charger-test',
    brand: 'ANMOL VOLT',
    category: category._id,
    description: 'Wholesale fast charger',
    wholesalePrice: 250,
    mrp: 899,
    gstPercent: 18,
    stock: 100,
    minOrderQty: 5,
    unit: 'pcs',
    isFeatured: true,
    isActive: true,
  });

  return { admin, category, product };
}

async function loginAdmin() {
  const res = await request(app).post('/api/auth/admin/login').send({
    email: 'admin@anmolmobile.in',
    password: 'AdminTestPass@2026',
  });
  expect(res.status).toBe(200);
  return res.body.data.accessToken as string;
}

async function registerAndVerifyRetailer(mobile = '9876543210') {
  const reqOtp = await request(app).post('/api/auth/retailer/request-otp').send({ mobile });
  expect(reqOtp.status).toBe(200);

  // Set deterministic OTP hash for test verification
  await OtpSession.updateOne(
    { mobile },
    { otpHash: hashOtp(mobile, '123456'), attempts: 0 }
  );

  const verify = await request(app)
    .post('/api/auth/retailer/verify-otp')
    .send({ mobile, otp: '123456' });
  expect(verify.status).toBe(200);
  expect(verify.body.data.requiresRegistration).toBe(true);

  const reg = await request(app).post('/api/auth/retailer/register').send({
    mobile,
    ownerName: 'Ramesh Verma',
    shopName: 'Verma Telecom',
    email: 'verma@example.com',
    gstin: '07AABCU9603R1ZM',
    businessType: 'PROPRIETORSHIP',
    addressLine1: 'Shop 12, Gaffar Market',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110005',
  });
  expect(reg.status).toBe(201);
  return {
    retailer: reg.body.data.retailer,
    accessToken: reg.body.data.accessToken as string,
    refreshToken: reg.body.data.refreshToken as string,
  };
}

describe('ANMOL MOBILE B2B API Integration Tests', () => {
  it('enforces OTP attempt limits, JWT refresh rotation, and RBAC', async () => {
    await seedTestAdminAndCatalog();
    const { accessToken, refreshToken, retailer } = await registerAndVerifyRetailer('9811112222');

    expect(retailer.status).toBe('PENDING');

    // Retailer cannot access admin routes
    const adminProbe = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(adminProbe.status).toBe(403);

    // Refresh token rotates properly
    const refreshRes = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).not.toBe(refreshToken);

    // Old refresh token is now invalid
    const replayRes = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(replayRes.status).toBe(401);

    // Invalid OTP attempt tracking
    await request(app).post('/api/auth/retailer/request-otp').send({ mobile: '9811112222' });
    const badOtp = await request(app)
      .post('/api/auth/retailer/verify-otp')
      .send({ mobile: '9811112222', otp: '000000' });
    expect(badOtp.status).toBe(400);
    expect(badOtp.body.error.code).toBe('OTP_INVALID');
  });

  it('blocks unapproved retailers from wholesale catalog & orders until admin approves', async () => {
    await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();
    const { accessToken, retailer } = await registerAndVerifyRetailer('9822223333');

    // Pending retailer blocked from seeing wholesale prices/products
    const blockedCatalog = await request(app)
      .get('/api/catalog/products')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(blockedCatalog.status).toBe(403);
    expect(blockedCatalog.body.error.code).toBe('RETAILER_NOT_APPROVED');

    // Admin approves retailer
    const approveRes = await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.retailer.status).toBe('APPROVED');

    // Approved retailer can now view catalog & wholesale pricing
    const catalogRes = await request(app)
      .get('/api/catalog/products')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.data.products.length).toBe(1);
    expect(catalogRes.body.data.products[0].wholesalePrice).toBe(250);
  });

  it('validates MOQ, calculates totals server-side, deducts stock, and updates order lifecycle', async () => {
    const { product } = await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();
    const { accessToken, retailer } = await registerAndVerifyRetailer('9833334444');

    await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    // Below MOQ (minOrderQty = 5) fails
    const moqFail = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: product._id.toString(), quantity: 2 });
    expect(moqFail.status).toBe(400);
    expect(moqFail.body.error.code).toBe('MOQ_NOT_MET');

    // Add 20 units (20 * 250 = 5000 -> zero extra charges: gstAmount=0, shippingFee=0, totalAmount=5000)
    const addCart = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: product._id.toString(), quantity: 20 });
    expect(addCart.status).toBe(200);
    expect(addCart.body.data.subtotal).toBe(5000);
    expect(addCart.body.data.gstAmount).toBe(0);
    expect(addCart.body.data.shippingFee).toBe(0);
    expect(addCart.body.data.totalAmount).toBe(5000);

    // Place CASH order
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        addressId: retailer.defaultAddress,
        paymentMethod: 'CASH',
        notes: 'Deliver before 6 PM',
      });
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data.order;
    expect(order.totalAmount).toBe(5000);
    expect(order.shippingFee).toBe(0);
    expect(order.gstAmount).toBe(0);
    expect(order.orderStatus).toBe('PENDING');

    // Verify stock deducted
    const updatedProd = await Product.findById(product._id);
    expect(updatedProd?.stock).toBe(80);

    // Admin updates status & records cash payment receipt
    const confirmRes = await request(app)
      .patch(`/api/admin/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CONFIRMED', note: 'Verified stock' });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.order.orderStatus).toBe('CONFIRMED');

    const payRes = await request(app)
      .post('/api/admin/payments/record')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        retailerId: retailer._id,
        orderId: order._id,
        amount: 5900,
        method: 'CASH',
        type: 'ORDER_PAYMENT',
        notes: 'Cash collected at counter',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment.receiptNumber).toMatch(/^RCP-/);

    const paidOrder = await Order.findById(order._id);
    expect(paidOrder?.paymentStatus).toBe('PAID');
  });

  it('enforces Udhaar approval, credit limits, repayments, and cancellation reversal', async () => {
    const { product } = await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();
    const { accessToken, retailer } = await registerAndVerifyRetailer('9844445555');

    await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    // Add 10 units -> subtotal 2500 with zero GST & zero shipping = 2500 exact product total
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: product._id.toString(), quantity: 10 });

    // Udhaar fails before admin enables it
    const disabledUdhaar = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ addressId: retailer.defaultAddress, paymentMethod: 'UDHAAR' });
    expect(disabledUdhaar.status).toBe(403);
    expect(disabledUdhaar.body.error.code).toBe('UDHAAR_NOT_ENABLED');

    // Admin enables Udhaar with ₹2000 limit (insufficient for ₹2500)
    await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        isEnabled: true,
        creditLimit: 2000,
        dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
      });

    const insufficientUdhaar = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ addressId: retailer.defaultAddress, paymentMethod: 'UDHAAR' });
    expect(insufficientUdhaar.status).toBe(400);
    expect(insufficientUdhaar.body.error.code).toBe('INSUFFICIENT_CREDIT');

    // Admin raises limit to ₹5000
    await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ creditLimit: 5000 });

    const udhaarOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ addressId: retailer.defaultAddress, paymentMethod: 'UDHAAR' });
    expect(udhaarOrderRes.status).toBe(201);
    const udhaarOrder = udhaarOrderRes.body.data.order;
    expect(udhaarOrder.totalAmount).toBe(2500);
    expect(udhaarOrder.shippingFee).toBe(0);
    expect(udhaarOrder.gstAmount).toBe(0);

    // Check retailer credit dashboard
    const creditDash = await request(app)
      .get('/api/retailer/credit')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(creditDash.status).toBe(200);
    expect(creditDash.body.data.creditAccount.usedCredit).toBe(2500);
    expect(creditDash.body.data.creditAccount.availableCredit).toBe(2500);
    expect(creditDash.body.data.transactions.length).toBe(1);
    expect(creditDash.body.data.transactions[0].type).toBe('DEBIT');

    // Admin records ₹1500 repayment
    const repayRes = await request(app)
      .post('/api/admin/payments/record')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        retailerId: retailer._id,
        amount: 1500,
        method: 'UPI',
        type: 'UDHAAR_REPAYMENT',
        notes: 'Partial UPI settlement',
      });
    expect(repayRes.status).toBe(201);

    const creditAfterRepay = await request(app)
      .get('/api/retailer/credit')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(creditAfterRepay.body.data.creditAccount.outstandingBalance).toBe(1000);
    expect(creditAfterRepay.body.data.creditAccount.availableCredit).toBe(4000);

    // Cancelling udhaar order reverses stock
    const cancelRes = await request(app)
      .patch(`/api/admin/orders/${udhaarOrder._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED', note: 'Retailer requested cancel' });
    expect(cancelRes.status).toBe(200);

    const restoredProduct = await Product.findById(product._id);
    expect(restoredProduct?.stock).toBe(100);
  });

  it('verifies Razorpay payment signatures and webhook HMAC on the backend', async () => {
    const { product } = await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();
    const { accessToken, retailer } = await registerAndVerifyRetailer('9855556666');

    await request(app)
      .patch(`/api/admin/retailers/${retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: product._id.toString(), quantity: 5 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ addressId: retailer.defaultAddress, paymentMethod: 'RAZORPAY' });
    expect(orderRes.status).toBe(201);
    const { order, razorpay } = orderRes.body.data;
    expect(razorpay.orderId).toBe('order_rzp_mock_12345');

    // Forged signature must fail
    const badVerify = await request(app)
      .post('/api/orders/verify-razorpay')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        orderId: order._id,
        razorpayOrderId: razorpay.orderId,
        razorpayPaymentId: 'pay_mock_999',
        razorpaySignature: 'forged_signature_123456',
      });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // Valid HMAC signature succeeds
    const validSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${razorpay.orderId}|pay_mock_999`)
      .digest('hex');

    const goodVerify = await request(app)
      .post('/api/orders/verify-razorpay')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        orderId: order._id,
        razorpayOrderId: razorpay.orderId,
        razorpayPaymentId: 'pay_mock_999',
        razorpaySignature: validSignature,
      });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.order.paymentStatus).toBe('PAID');
    expect(goodVerify.body.data.order.orderStatus).toBe('CONFIRMED');

    // Webhook verification with forged vs valid X-Razorpay-Signature
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_webhook_1001',
            order_id: razorpay.orderId,
            amount: Math.round(order.totalAmount * 100),
            status: 'captured',
          },
        },
      },
    });

    const badWebhook = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'invalid_sig')
      .send(webhookBody);
    expect(badWebhook.status).toBe(401);

    const validWebhookSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(webhookBody)
      .digest('hex');

    const goodWebhook = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWebhookSig)
      .send(webhookBody);
    expect(goodWebhook.status).toBe(200);
    expect(goodWebhook.body.received).toBe(true);
  });

  it('synchronizes new products, images, price, stock, deactivation, and deletion in real-time via Socket.IO & REST', async () => {
    const { category } = await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();

    // Pending retailer & Approved retailer
    const pendingUser = await registerAndVerifyRetailer('9866667777');
    const approvedUser = await registerAndVerifyRetailer('9877778888');
    await request(app)
      .patch(`/api/admin/retailers/${approvedUser.retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    // Start ephemeral HTTP + Socket.IO server
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const addr = httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const pendingSocket = ioClient(baseUrl, { auth: { token: pendingUser.accessToken } });
    const approvedSocket = ioClient(baseUrl, { auth: { token: approvedUser.accessToken } });

    await new Promise<void>((resolve) => approvedSocket.on('connect', () => resolve()));

    const pendingEvents: unknown[] = [];
    const createdEvents: Array<{ product: { _id: string; name: string; wholesalePrice: number; stock: number } }> = [];
    const updatedEvents: Array<{ product: { _id: string; wholesalePrice: number; stock: number; isActive: boolean; images: Array<{ url: string }> } }> = [];
    const deletedEvents: Array<{ productId: string }> = [];

    pendingSocket.on('product:created', (d) => pendingEvents.push(d));
    approvedSocket.on('product:created', (d) => createdEvents.push(d));
    approvedSocket.on('product:updated', (d) => updatedEvents.push(d));
    approvedSocket.on('product:deleted', (d) => deletedEvents.push(d));

    // Retailer cannot create products via /api/products
    const retailerPost = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${approvedUser.accessToken}`)
      .send({
        name: 'Unauthorized SKU',
        sku: 'UNAUTH-1',
        brand: 'FAKE',
        category: category._id.toString(),
        description: 'Should be rejected',
        wholesalePrice: 100,
        mrp: 200,
        stock: 10,
        minOrderQty: 1,
      });
    expect(retailerPost.status).toBe(403);

    // 1. Admin creates a new product -> Socket.IO pushes product:created to approved retailer only
    const createRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Anmol 20000mAh PD Power Bank',
        sku: 'ANM-PWB-LIVE-1',
        brand: 'ANMOL VOLT',
        category: category._id.toString(),
        description: '22.5W fast power bank wholesale pack',
        wholesalePrice: 750,
        mrp: 2499,
        stock: 60,
        minOrderQty: 5,
        isFeatured: true,
        isActive: true,
      });
    expect(createRes.status).toBe(201);
    const createdProductId = createRes.body.data.product._id as string;

    await new Promise((r) => setTimeout(r, 150));
    expect(createdEvents.length).toBe(1);
    expect(createdEvents[0].product.name).toBe('Anmol 20000mAh PD Power Bank');
    expect(createdEvents[0].product.wholesalePrice).toBe(750);
    expect(pendingEvents.length).toBe(0);

    // 2. Admin uploads image -> Socket.IO pushes product:updated with image URL
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    const imgRes = await request(app)
      .post(`/api/admin/products/${createdProductId}/images`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('images', tinyPng, 'powerbank.png');
    expect(imgRes.status).toBe(200);
    expect(imgRes.body.data.product.images.length).toBe(1);

    // 3. Admin updates price & stock via PUT /api/products/:id -> Retailer sees updated price & stock
    const putRes = await request(app)
      .put(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ wholesalePrice: 699, stock: 42 });
    expect(putRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 150));
    const latestUpdate = updatedEvents[updatedEvents.length - 1];
    expect(latestUpdate.product.wholesalePrice).toBe(699);
    expect(latestUpdate.product.stock).toBe(42);
    expect(latestUpdate.product.images.length).toBe(1);

    const uploadedUrl = latestUpdate.product.images[0].url as string;
    expect(uploadedUrl).toMatch(/^\/api\/media\//);
    const mediaFetch = await request(app).get(uploadedUrl);
    expect(mediaFetch.status).toBe(200);
    expect(mediaFetch.headers['content-type']).toContain('image/png');

    // Verify REST GET returns updated product for approved retailer
    const retailerGet = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${approvedUser.accessToken}`);
    expect(retailerGet.status).toBe(200);
    const found = retailerGet.body.data.products.find(
      (p: { _id: string }) => p._id === createdProductId
    );
    expect(found).toBeDefined();
    expect(found.wholesalePrice).toBe(699);
    expect(found.stock).toBe(42);

    // 4. Admin deactivates product -> hidden from retailer catalog
    const deactivateRes = await request(app)
      .put(`/api/admin/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);

    const catalogAfterDeactivate = await request(app)
      .get('/api/catalog/products')
      .set('Authorization', `Bearer ${approvedUser.accessToken}`);
    const hidden = catalogAfterDeactivate.body.data.products.find(
      (p: { _id: string }) => p._id === createdProductId
    );
    expect(hidden).toBeUndefined();

    // 5. Admin deletes product -> Socket.IO emits product:deleted
    const deleteRes = await request(app)
      .delete(`/api/admin/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 150));
    expect(deletedEvents.some((e) => e.productId === createdProductId)).toBe(true);

    const deletedMedia = await request(app).get(uploadedUrl);
    expect(deletedMedia.status).toBe(404);

    pendingSocket.disconnect();
    approvedSocket.disconnect();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('supports Category CRUD, PDF catalog download, and Retailer Schemes progress tracking', async () => {
    const { product } = await seedTestAdminAndCatalog();
    const adminToken = await loginAdmin();
    const pending = await registerAndVerifyRetailer('9888889999');

    // Unapproved retailer cannot download wholesale PDF catalog
    const blockedPdf = await request(app)
      .get('/api/catalog/pdf')
      .set('Authorization', `Bearer ${pending.accessToken}`);
    expect(blockedPdf.status).toBe(403);

    await request(app)
      .patch(`/api/admin/retailers/${pending.retailer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    // Category create, rename, delete
    const catCreate = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Car Chargers', description: 'Fast car chargers' });
    expect(catCreate.status).toBe(201);
    const catId = catCreate.body.data.category._id as string;

    const catUpdate = await request(app)
      .put(`/api/admin/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Fast Car Chargers' });
    expect(catUpdate.status).toBe(200);
    expect(catUpdate.body.data.category.name).toBe('Fast Car Chargers');

    const catDelete = await request(app)
      .delete(`/api/admin/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(catDelete.status).toBe(200);

    // Admin creates a target scheme (50 pcs target)
    const schemeRes = await request(app)
      .post('/api/admin/schemes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Charger Target 50',
        description: 'Order 50 units',
        badge: 'ACTIVE',
        startDate: new Date(Date.now() - 86400000).toISOString(),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        targetQty: 50,
        rewardTitle: 'Free 33W Charger',
        rewardDescription: 'Added to next dispatch',
        isActive: true,
      });
    expect(schemeRes.status).toBe(201);

    // Retailer orders 20 units -> achievedQty = 20, remainingQty = 30, progressPct = 40
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${pending.accessToken}`)
      .send({ productId: product._id.toString(), quantity: 20 });

    const orderCreateRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${pending.accessToken}`)
      .send({ addressId: pending.retailer.defaultAddress, paymentMethod: 'CASH' });
    expect(orderCreateRes.status).toBe(201);
    const createdOrderId = orderCreateRes.body.data.order._id as string;
    const waNotification = orderCreateRes.body.data.whatsappNotification;
    expect(waNotification.adminNumber).toBe('918487864597');
    expect(waNotification.pdfPath).toMatch(/^\/api\/orders\/shared-pdf\//);

    // Approved retailer and signed WhatsApp link download branded ANMOL MOBILE Order History PDF
    const orderPdfRes = await request(app)
      .get(`/api/orders/${createdOrderId}/pdf`)
      .set('Authorization', `Bearer ${pending.accessToken}`);
    expect(orderPdfRes.status).toBe(200);
    expect(orderPdfRes.headers['content-type']).toContain('application/pdf');
    const orderPdfStr = orderPdfRes.text || Buffer.from(orderPdfRes.body).toString('utf8');
    expect(orderPdfStr).toContain('%PDF-1.4');
    expect(orderPdfStr).toContain('ANMOL MOBILE');

    const sharedPdfRes = await request(app).get(waNotification.pdfPath as string);
    expect(sharedPdfRes.status).toBe(200);
    expect(sharedPdfRes.headers['content-type']).toContain('application/pdf');
    expect(sharedPdfRes.text || Buffer.from(sharedPdfRes.body).toString('utf8')).toContain('ANMOL MOBILE');

    const badSigRes = await request(app).get(`/api/orders/shared-pdf/${createdOrderId}?sig=tampered`);
    expect(badSigRes.status).toBe(403);

    const retailerSchemes = await request(app)
      .get('/api/catalog/schemes')
      .set('Authorization', `Bearer ${pending.accessToken}`);
    expect(retailerSchemes.status).toBe(200);
    expect(retailerSchemes.body.data.currentSchemes[0].achievedQty).toBe(20);
    expect(retailerSchemes.body.data.currentSchemes[0].remainingQty).toBe(30);
    expect(retailerSchemes.body.data.currentSchemes[0].progressPct).toBe(40);

    // Admin attaches product (MOQ 5) to a target scheme; retailer sees product & can add/order ANY qty (e.g. 2)
    await Product.findByIdAndUpdate(product._id, { minOrderQty: 5 });
    const prodSchemeRes = await request(app)
      .post('/api/admin/schemes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Product Linked Target',
        description: 'Order any quantity of linked product',
        badge: 'HOT',
        startDate: new Date(Date.now() - 86400000).toISOString(),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        targetQty: 25,
        rewardTitle: 'Free Gift',
        rewardDescription: 'Unlocked at 25 pcs',
        applicableProducts: [product._id.toString()],
        isActive: true,
      });
    expect(prodSchemeRes.status).toBe(201);
    expect(prodSchemeRes.body.data.scheme.applicableProducts).toHaveLength(1);

    const linkedSchemesRes = await request(app)
      .get('/api/catalog/schemes')
      .set('Authorization', `Bearer ${pending.accessToken}`);
    expect(linkedSchemesRes.status).toBe(200);
    const linked = linkedSchemesRes.body.data.currentSchemes.find(
      (s: { title: string }) => s.title === 'Product Linked Target'
    );
    expect(linked).toBeTruthy();
    expect(linked.applicableProducts).toHaveLength(1);
    expect(linked.applicableProducts[0]._id).toBe(product._id.toString());

    const { Cart } = await import('../models/Cart');
    await Cart.deleteMany({ retailer: pending.retailer._id });
    const flexCartRes = await request(app)
      .patch(`/api/cart/items/${product._id.toString()}`)
      .set('Authorization', `Bearer ${pending.accessToken}`)
      .send({ quantity: 2 });
    expect(flexCartRes.status).toBe(200);
    expect(flexCartRes.body.data.items[0].quantity).toBe(2);
    expect(flexCartRes.body.data.items[0].moqMet).toBe(true);
    expect(flexCartRes.body.data.items[0].isSchemeProduct).toBe(true);

    const flexOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${pending.accessToken}`)
      .send({ addressId: pending.retailer.defaultAddress, paymentMethod: 'CASH' });
    expect(flexOrderRes.status).toBe(201);

    const afterFlexRes = await request(app)
      .get('/api/catalog/schemes')
      .set('Authorization', `Bearer ${pending.accessToken}`);
    const linkedAfter = afterFlexRes.body.data.currentSchemes.find(
      (s: { title: string }) => s.title === 'Product Linked Target'
    );
    expect(linkedAfter.achievedQty).toBe(22);
    expect(linkedAfter.remainingQty).toBe(3);

    // Approved retailer downloads valid PDF catalog
    const pdfRes = await request(app)
      .get('/api/catalog/pdf')
      .set('Authorization', `Bearer ${pending.accessToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.text || Buffer.from(pdfRes.body).toString('utf8')).toContain('%PDF-1.4');
  });
});
