import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { COLORS } from '../theme/colors';

import { SplashScreen } from '../screens/SplashScreen';
import { AuthStackParamList, LoginScreen } from '../screens/LoginScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { ApprovalPendingScreen } from '../screens/ApprovalPendingScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { CategoryScreen } from '../screens/CategoryScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { WishlistScreen } from '../screens/WishlistScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { SchemesScreen } from '../screens/SchemesScreen';
import { CartScreen } from '../screens/CartScreen';
import { ProductListScreen } from '../screens/ProductListScreen';
import { ProductDetailScreen } from '../screens/ProductDetailScreen';
import { CheckoutScreen } from '../screens/CheckoutScreen';
import { OrderDetailScreen } from '../screens/OrderDetailScreen';
import { CreditDashboardScreen } from '../screens/CreditDashboardScreen';
import { PaymentsScreen } from '../screens/PaymentsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { items: wishlistItems } = useWishlist();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.orange,
        tabBarInactiveTintColor: '#64748B',
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: '#E2E8F0',
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 9,
          paddingTop: 7,
          elevation: 12,
          shadowColor: COLORS.navyDark,
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -4 },
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, size, focused }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Categories') iconName = focused ? 'grid' : 'grid-outline';
          else if (route.name === 'Orders') iconName = focused ? 'receipt' : 'receipt-outline';
          else if (route.name === 'Wishlist') iconName = focused ? 'heart' : 'heart-outline';
          else if (route.name === 'Account') iconName = focused ? 'person-circle' : 'person-circle-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Categories" component={CategoryScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen
        name="Wishlist"
        component={WishlistScreen}
        options={{
          tabBarBadge: wishlistItems.length > 0 ? wishlistItems.length : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.orange, color: COLORS.white },
        }}
      />
      <Tab.Screen name="Account" component={MoreScreen} />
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
            name="OrderDetail"
            component={OrderDetailScreen}
            options={{ title: 'Order Details' }}
          />
          <AppStack.Screen
            name="Schemes"
            component={SchemesScreen}
            options={{ title: 'Target Schemes' }}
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
            options={{ title: 'My Business Profile' }}
          />
        </AppStack.Navigator>
      )}
    </NavigationContainer>
  );
}
