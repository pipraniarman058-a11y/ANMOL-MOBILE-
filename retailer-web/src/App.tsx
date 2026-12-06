import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { PwaInstallProvider } from './context/PwaInstallContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ApprovalPendingPage } from './pages/ApprovalPendingPage';
import { HomePage } from './pages/HomePage';
import { SchemesPage } from './pages/SchemesPage';
import { CategoryPage } from './pages/CategoryPage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { MorePage } from './pages/MorePage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { WishlistPage } from './pages/WishlistPage';
import { CreditPage } from './pages/CreditPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ProfilePage } from './pages/ProfilePage';

function ApprovedRetailerGuard({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, isApproved } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#061326',
          color: '#fff',
          fontWeight: 800,
          fontSize: 18,
        }}
      >
        ANMOL MOBILE...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isApproved) {
    return <ApprovalPendingPage />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <PwaInstallProvider>
      <AuthProvider>
        <SocketProvider>
          <WishlistProvider>
            <CartProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  <Route
                    path="/"
                    element={
                      <ApprovedRetailerGuard>
                        <Layout />
                      </ApprovedRetailerGuard>
                    }
                  >
                    <Route index element={<HomePage />} />
                    <Route path="schemes" element={<SchemesPage />} />
                    <Route path="categories" element={<CategoryPage />} />
                    <Route path="products" element={<ProductsPage />} />
                    <Route path="products/:id" element={<ProductDetailPage />} />
                    <Route path="wishlist" element={<WishlistPage />} />
                    <Route path="cart" element={<CartPage />} />
                    <Route path="checkout" element={<CheckoutPage />} />
                    <Route path="more" element={<MorePage />} />
                    <Route path="account" element={<MorePage />} />
                    <Route path="orders" element={<OrdersPage />} />
                    <Route path="orders/:id" element={<OrderDetailPage />} />
                    <Route path="credit" element={<CreditPage />} />
                    <Route path="payments" element={<PaymentsPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </CartProvider>
          </WishlistProvider>
        </SocketProvider>
      </AuthProvider>
    </PwaInstallProvider>
  );
}

export default App;
