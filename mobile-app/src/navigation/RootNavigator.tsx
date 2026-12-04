import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { COLORS } from '../theme/colors';

import { SplashScreen } from '../screens/SplashScreen';
import { AuthStackParamList, LoginScreen } from '../screens/LoginScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { ApprovalPendingScreen } from '../screens/ApprovalPendingScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { SchemesScreen } from '../screens/SchemesScreen';
import { CategoryScreen } from '../screens/CategoryScreen';
import { CartScreen } from '../screens/CartScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { ProductListScreen } from '../screens/ProductListScreen';
import { ProductDetailScreen } from '../screens/ProductDetailScreen';
import { CheckoutScreen } from '../screens/CheckoutScreen';
import { OrderTrackingScreen } from '../screens/OrderTrackingScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { CreditDashboardScreen } from '../screens/CreditDashboardScreen';
import { PaymentsScreen } from '../screens/PaymentsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { cart } = useCart();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.orange,
        tabBarInactiveTintColor: '#475569',
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: '#E2E8F0',
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, size, focused }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Schemes') iconName = focused ? 'gift' : 'gift-outline';
          else if (route.name === 'Category') iconName = focused ? 'cube' : 'cube-outline';
          else if (route.name === 'Cart') iconName = focused ? 'cart' : 'cart-outline';
          else if (route.name === 'More') iconName = focused ? 'list' : 'list-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Schemes" component={SchemesScreen} />
      <Tab.Screen name="Category" component={CategoryScreen} />
      <Tab.Screen
        name="Cart"
        component={CartScreen}
        options={{
          headerShown: true,
          headerTitle: 'Wholesale Cart',
          headerStyle: { backgroundColor: COLORS.navy },
          headerTintColor: COLORS.white,
          tabBarBadge: cart.items.length > 0 ? cart.items.length : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.orange, color: COLORS.white },
        }}
      />
      <Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { retailer, bootstrapped, bootstrapSession } = useAuth();

  useEffect(() => {
    bootstrapSession();
  }, []);

  if (!bootstrapped) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer>
      {!retailer ? (
        <AuthStack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.navy },
            headerTintColor: COLORS.white,
          }}
        >
          <AuthStack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
          <AuthStack.Screen
            name="Register"
            component={RegisterScreen}
            options={{ title: 'Retailer Registration' }}
          />
        </AuthStack.Navigator>
      ) : retailer.status !== 'APPROVED' ? (
        <AppStack.Navigator screenOptions={{ headerShown: false }}>
          <AppStack.Screen name="ApprovalPending" component={ApprovalPendingScreen} />
        </AppStack.Navigator>
      ) : (
        <AppStack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.navy },
            headerTintColor: COLORS.white,
            headerTitleStyle: { fontWeight: '800' },
          }}
        >
          <AppStack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{ headerShown: false }}
          />
          <AppStack.Screen
            name="ProductList"
            component={ProductListScreen}
            options={{ headerShown: false }}
          />
          <AppStack.Screen
            name="ProductDetail"
            component={ProductDetailScreen}
            options={{ title: 'Wholesale Product' }}
          />
          <AppStack.Screen
            name="Cart"
            component={CartScreen}
            options={{ title: 'Wholesale Cart' }}
          />
          <AppStack.Screen
            name="Checkout"
            component={CheckoutScreen}
            options={{ title: 'Checkout & Payment' }}
          />
          <AppStack.Screen
            name="OrderTracking"
            component={OrderTrackingScreen}
            options={{ title: 'Order Details & Tracking' }}
          />
          <AppStack.Screen
            name="Orders"
            component={OrdersScreen}
            options={{ headerShown: false }}
          />
          <AppStack.Screen
            name="CreditDashboard"
            component={CreditDashboardScreen}
            options={{ headerShown: false }}
          />
          <AppStack.Screen
            name="Payments"
            component={PaymentsScreen}
            options={{ title: 'Payment Receipts' }}
          />
          <AppStack.Screen
            name="Profile"
            component={ProfileScreen}
            options={{ title: 'My Account & Support' }}
          />
        </AppStack.Navigator>
      )}
    </NavigationContainer>
  );
}
