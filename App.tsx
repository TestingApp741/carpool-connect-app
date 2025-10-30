import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { SafeAreaView, StatusBar, Platform, ActivityIndicator, View, Text, Alert } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, useNavigationContainerRef } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { enableScreens } from 'react-native-screens';
import { useColorScheme } from 'react-native';
import { backendApi, websocketConnect } from './backend';
import { styles, themeLight, themeDark } from './styles';
import AuthScreen from './screens/AuthScreen';
import RoleSelectionScreen from './screens/RoleSelectionScreen';
import DriverRideCreationScreen from './screens/DriverRideCreationScreen';
import PassengerRideSearchScreen from './screens/PassengerRideSearchScreen';
import RideDetailsScreen from './screens/RideDetailsScreen';
import ChatScreen from './screens/ChatScreen';
import ProfileScreen from './screens/ProfileScreen';
import AdminDashboardScreen from './screens/AdminDashboardScreen';
import { UserContext, UserProvider } from './contexts/UserContext';
import { RideContext, RideProvider } from './contexts/RideContext';
import { ChatContext, ChatProvider } from './contexts/ChatContext';
import { PaymentContext, PaymentProvider } from './contexts/PaymentContext';
import { GPSContext, GPSProvider } from './contexts/GPSContext';

enableScreens();

const Stack = createStackNavigator();

function AppNavigator() {
  const { user, isLoading: userLoading } = React.useContext(UserContext);
  const { ridesLoading } = React.useContext(RideContext);
  const [initialRoute, setInitialRoute] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      setInitialRoute('Auth');
    } else if (!user.role) {
      setInitialRoute('RoleSelection');
    } else if (user.role === 'driver') {
      setInitialRoute('DriverRideCreation');
    } else if (user.role === 'passenger') {
      setInitialRoute('PassengerRideSearch');
    } else if (user.isAdmin) {
      setInitialRoute('AdminDashboard');
    } else {
      setInitialRoute('PassengerRideSearch');
    }
  }, [user, userLoading]);

  if (!initialRoute || userLoading || ridesLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={styles.colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{
        headerShown: true,
        animationEnabled: true,
      }}
    >
      {!user && <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false }} />}
      {user && !user.role && <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} options={{ title: 'Select Role' }} />}
      {user && user.role === 'driver' && (
        <>
          <Stack.Screen name="DriverRideCreation" component={DriverRideCreationScreen} options={{ title: 'Create Ride Offer' }} />
          <Stack.Screen name="RideDetails" component={RideDetailsScreen} options={{ title: 'Ride Details' }} />
          <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'Chat' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
        </>
      )}
      {user && user.role === 'passenger' && (
        <>
          <Stack.Screen name="PassengerRideSearch" component={PassengerRideSearchScreen} options={{ title: 'Search Rides' }} />
          <Stack.Screen name="RideDetails" component={RideDetailsScreen} options={{ title: 'Ride Details' }} />
          <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'Chat' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
        </>
      )}
      {user && user.isAdmin && (
        <>
          <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} options={{ title: 'Admin Dashboard' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

function App() {
  const scheme = useColorScheme();
  const navigationRef = useNavigationContainerRef();
  const [wsConnected, setWsConnected] = useState(false);

  // Initialize WebSocket connection for real-time updates (chat, ride status)
  useEffect(() => {
    let ws: WebSocket | null = null;
    async function connectWebSocket() {
      try {
        ws = await websocketConnect();
        setWsConnected(true);

        ws.onclose = () => {
          setWsConnected(false);
          // Attempt reconnection with exponential backoff
          setTimeout(connectWebSocket, 5000);
        };

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          ws?.close();
        };
      } catch (error) {
        console.error('WebSocket connection failed:', error);
        setWsConnected(false);
        setTimeout(connectWebSocket, 5000);
      }
    }
    connectWebSocket();

    return () => {
      ws?.close();
    };
  }, []);

  // Global error boundary fallback UI
  const [hasError, setHasError] = useState(false);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  const onError = useCallback((error: Error, info: React.ErrorInfo) => {
    setHasError(true);
    setErrorInfo(`${error.toString()}\n${info.componentStack}`);
    // Log error to backend or monitoring service here
  }, []);

  if (hasError) {
    return (
      <SafeAreaView style={styles.errorContainer}>
        <Text style={styles.errorTitle}>Something went wrong.</Text>
        <Text style={styles.errorMessage}>{errorInfo}</Text>
        <Text style={styles.errorHint}>Please restart the app or contact support.</Text>
      </SafeAreaView>
    );
  }

  return (
    <UserProvider>
      <RideProvider>
        <ChatProvider>
          <PaymentProvider>
            <GPSProvider>
              <SafeAreaView style={styles.safeArea}>
                <StatusBar
                  barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
                  backgroundColor={scheme === 'dark' ? styles.colors.backgroundDark : styles.colors.backgroundLight}
                />
                <NavigationContainer
                  ref={navigationRef}
                  theme={scheme === 'dark' ? themeDark : themeLight}
                  onUnhandledAction={(action) => {
                    console.warn('Unhandled navigation action:', action);
                  }}
                >
                  <AppNavigator />
                </NavigationContainer>
                {!wsConnected && (
                  <View style={styles.wsDisconnectedBanner}>
                    <Text style={styles.wsDisconnectedText}>Reconnecting to server...</Text>
                  </View>
                )}
              </SafeAreaView>
            </GPSProvider>
          </PaymentProvider>
        </ChatProvider>
      </RideProvider>
    </UserProvider>
  );
}

export default App;