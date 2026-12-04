# ANMOL MOBILE — B2B Wholesale Mobile Accessories Platform

**ANMOL MOBILE** is a single-seller B2B wholesale platform built exclusively for registered and admin-approved mobile accessory retailers and shopkeepers. It is **not** a multi-vendor marketplace and **not** a consumer shopping app.

## Project Structure

```text
.
├── backend/                 # Node.js + Express + TypeScript + MongoDB (Mongoose) API
│   ├── src/
│   │   ├── config/          # Environment validation, MongoDB, Cloudinary, Razorpay
│   │   ├── middleware/      # JWT auth, RBAC, approved-retailer guard, rate limits, Zod, Multer
│   │   ├── models/          # Admin, Retailer, Address, Category, Product, Cart, Order, Payment,
│   │   │                    # CreditAccount, CreditTransaction, OtpSession, AuditLog
│   │   ├── routes/          # authRoutes, retailerRoutes, catalogRoutes, cartRoutes,
│   │   │                    # orderRoutes, webhookRoutes, adminRoutes
│   │   ├── seed/            # Initial 11 categories, sample SKUs, and env-configured Admin setup
│   │   ├── services/        # OTP verification, server-side pricing/orders, Udhaar credit ledger
│   │   └── tests/           # Vitest + Supertest + mongodb-memory-server integration tests
│   └── .env.example
│
├── admin-web/               # Responsive React + TypeScript + Vite Admin Dashboard
│   └── src/
│       ├── api/             # Authenticated fetch client with automatic refresh-token rotation
│       ├── context/         # Admin auth state
│       └── pages/           # Login, Dashboard, Retailers & Approval, Products & Categories,
│                            # Orders, Payments & Udhaar, Reports & Analytics
│
└── mobile-app/              # React Native + Expo + TypeScript Retailer Android Application
    ├── app.json             # Expo Android configuration (com.anmolmobile.b2b)
    ├── eas.json             # EAS Build profiles (development, preview APK, production AAB)
    └── src/
        ├── api/             # SecureStore-backed JWT client with automatic refresh
        ├── context/         # AuthContext & CartContext
        ├── navigation/      # Splash -> Auth -> Approval Pending -> Approved Wholesale Tabs
        └── screens/         # All 14 retailer screens (Login OTP, Registration, Pending,
                             # Home, Catalog, Product Detail, Cart, Checkout + Razorpay WebView,
                             # Order Tracking, Orders, Udhaar Dashboard, Payment Receipts, Profile)
```

---

## Key Security & Business Rules Implemented

- **Single-Seller Exclusive Access:** Only **ANMOL MOBILE** sells products. Retailers with `PENDING`, `REJECTED`, or `SUSPENDED` status are blocked at the API layer (`403 RETAILER_NOT_APPROVED`) from viewing wholesale prices, browsing products, or placing orders.
- **Zero Client Trust:** Cart and Order totals (wholesale price, GST %, freight, MOQ, stock deduction) are computed exclusively on the backend from MongoDB `Product` documents.
- **Server-Verified Payments:** Razorpay payments are verified via server-side HMAC-SHA256 signatures (`/api/orders/verify-razorpay`) and raw-body Razorpay webhooks (`/api/webhooks/razorpay`).
- **Atomic Udhaar Credit Limits:** Udhaar checkout is permitted only when admin enables it for a retailer and uses an atomic MongoDB conditional update (`usedCredit + amount <= creditLimit`) to prevent concurrent orders from exceeding the limit.
- **No Hardcoded Secrets:** All secrets, admin seed credentials, Cloudinary keys, and Razorpay secrets are loaded from environment variables.

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your values:

| Variable | Description |
| --- | --- |
| `PORT` | Backend HTTP port (default `5000`) |
| `MONGODB_URI` | MongoDB connection string (local or MongoDB Atlas) |
| `JWT_ACCESS_SECRET` | Strong random secret (16+ chars) for access tokens |
| `JWT_REFRESH_SECRET` | Strong random secret (16+ chars) for refresh tokens |
| `SMS_PROVIDER` | `console` (dev OTP logging) or `msg91` (production SMS) |
| `MSG91_AUTH_KEY` / `MSG91_TEMPLATE_ID` | Required when `SMS_PROVIDER=msg91` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary image storage (falls back to local `/uploads` in dev if omitted) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay API credentials |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signing secret |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Initial Super Admin credentials used by `npm run seed` |

Copy `mobile-app/.env.example` to `mobile-app/.env`:
- `EXPO_PUBLIC_API_URL=http://10.0.2.2:5000` (for Android Emulator) or your machine LAN IP / HTTPS production API URL.

---

## Setup & Running Locally

### 1. Backend API
```bash
cd backend
cp .env.example .env
# Edit .env with your MongoDB URI, JWT secrets, and SEED_ADMIN_PASSWORD
npm install
npm run seed          # Seeds Super Admin, 11 mobile accessory categories, and 15 sample SKUs
npm run dev           # Starts API on http://localhost:5000
# Or run without local MongoDB installed (auto-seeds an in-memory MongoDB instance):
npm run dev:memory
```

Run backend typecheck, build, and automated integration tests (uses `mongodb-memory-server`):
```bash
cd backend
npm run typecheck
npm run build
npm test
```

### 2. Admin Web Dashboard
```bash
cd admin-web
npm install
npm run dev           # Starts Admin Portal on http://localhost:5173 (proxied to :5000)
```

Production build:
```bash
cd admin-web
npm run typecheck
npm run build
```

### 3. Retailer Mobile App (React Native + Expo)
```bash
cd mobile-app
cp .env.example .env
npm install
npx expo start        # Press 'a' for Android Emulator or scan QR with Expo Go
```

---

## Building the Android APK (EAS Build)

`mobile-app/eas.json` is preconfigured with `preview` (`.apk` for direct Android sideloading/testing) and `production` (`.aab` for Google Play Store).

1. Install EAS CLI and authenticate:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Link the Expo project inside `mobile-app/`:
   ```bash
   cd mobile-app
   eas init
   ```
3. Update `EXPO_PUBLIC_API_URL` in `mobile-app/eas.json` to your deployed HTTPS backend URL.
4. Build an installable **Android APK**:
   ```bash
   eas build -p android --profile preview
   ```
5. Build a **Production Android App Bundle (AAB)**:
   ```bash
   eas build -p android --profile production
   ```
