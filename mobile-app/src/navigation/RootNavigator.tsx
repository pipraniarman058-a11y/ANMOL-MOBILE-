import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

import { SplashScreen } from '../screens/SplashScreen';
import { AuthStackParamList, LoginScreen } from '../screens/LoginScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { ApprovalPendingScreen } from '../screens/ApprovalPendingScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ProductListScreen } from '../screens/ProductListScreen';
import { ProductDetailScreen } from '../screens/ProductDetailScreen';
import { CartScreen } from '../screens/CartScreen';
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
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.orange,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
          if (route.name === 'Home') iconName = 'home-outline';
          else if (route.name === 'Catalog') iconName = 'grid-outline';
          else if (route.name === 'Orders') iconName = 'receipt-outline';
          else if (route.name === 'Udhaar') iconName = 'wallet-outline';
          else if (route.name === 'Profile') iconName = 'person-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Catalog" component={ProductListScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Udhaar" component={CreditDashboardScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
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
            name="Payments"
            component={PaymentsScreen}
            options={{ title: 'Payment Receipts' }}
          />
        </AppStack.Navigator>
      )}
    </NavigationContainer>
  );
}
