import { Link, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/admin/AdminLayout.jsx';
import { AdminProtectedRoute } from './components/admin/AdminProtectedRoute.jsx';
import { RiderLayout } from './components/rider/RiderLayout.jsx';
import { RiderProtectedRoute } from './components/rider/RiderProtectedRoute.jsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx';
import { ProtectedRoute } from './components/common/ProtectedRoute.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { Button } from './components/ui/Button.jsx';
import { Card } from './components/ui/Card.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import AdminActivities from './pages/admin/AdminActivities.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminLogin from './pages/admin/AdminLogin.jsx';
import AdminOrderDetails from './pages/admin/AdminOrderDetails.jsx';
import AdminOrders from './pages/admin/AdminOrders.jsx';
import AdminProducts from './pages/admin/AdminProducts.jsx';
import AdminRiderApplications from './pages/admin/AdminRiderApplications.jsx';
import AdminRiders from './pages/admin/AdminRiders.jsx';
import AdminTracking from './pages/admin/AdminTracking.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import MyOrders from './pages/MyOrders.jsx';
import OrderDetails from './pages/OrderDetails.jsx';
import OrderSuccess from './pages/OrderSuccess.jsx';
import ProductDetails from './pages/ProductDetails.jsx';
import Products from './pages/Products.jsx';
import Profile from './pages/Profile.jsx';
import Register from './pages/Register.jsx';
import ActiveDelivery from './pages/rider/ActiveDelivery.jsx';
import RiderAssignments from './pages/rider/RiderAssignments.jsx';
import RiderDashboard from './pages/rider/RiderDashboard.jsx';
import RiderHistory from './pages/rider/RiderHistory.jsx';
import RiderLogin from './pages/rider/RiderLogin.jsx';
import RiderProfile from './pages/rider/RiderProfile.jsx';
import RiderRegister from './pages/rider/RiderRegister.jsx';

function NotFoundPage() {
  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="text-center space-y-4">
        <h1 className="text-2xl font-bold text-forest">Page not found</h1>
        <p className="text-sm text-ink/75">The page you requested does not exist.</p>
        <Link to="/">
          <Button>Back to Home</Button>
        </Link>
      </Card>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CartProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/products" element={<Products />} />
              <Route path="/products/:id" element={<ProductDetails />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute requireCustomer>
                    <Checkout />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/success/:id"
                element={
                  <ProtectedRoute requireCustomer>
                    <OrderSuccess />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute requireCustomer>
                    <MyOrders />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/:id"
                element={
                  <ProtectedRoute requireCustomer>
                    <OrderDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin"
              element={
                <AdminProtectedRoute>
                  <AdminLayout />
                </AdminProtectedRoute>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="orders/:id" element={<AdminOrderDetails />} />
              <Route path="riders" element={<AdminRiders />} />
              <Route path="rider-applications" element={<AdminRiderApplications />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="tracking" element={<AdminTracking />} />
              <Route path="activities" element={<AdminActivities />} />
            </Route>

            <Route path="/rider/login" element={<RiderLogin />} />
            <Route path="/rider/register" element={<RiderRegister />} />
            <Route
              path="/rider"
              element={
                <RiderProtectedRoute>
                  <RiderLayout />
                </RiderProtectedRoute>
              }
            >
              <Route index element={<RiderDashboard />} />
              <Route path="assignments" element={<RiderAssignments />} />
              <Route path="assignments/:id" element={<ActiveDelivery />} />
              <Route path="active" element={<ActiveDelivery />} />
              <Route path="history" element={<RiderHistory />} />
              <Route path="profile" element={<RiderProfile />} />
            </Route>
          </Routes>
        </CartProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
