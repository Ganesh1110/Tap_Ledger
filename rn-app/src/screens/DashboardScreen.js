import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';

// Using default imports to resolve the "undefined" component error
import AppText from '../ui/AppText';
import Card from '../ui/Card';
import { NotificationManager } from '../utils/NotificationManager';

// Fallback components in case the imports are still problematic
const SafeAppText = AppText || (() => (props => <Text {...props} style={[styles.fallbackText, props.style]}>{props.children}</Text>));
const SafeCard = Card || (() => (props => <View {...props} style={[styles.fallbackCard, props.style]}><View>{props.children}</View></View>));

const DashboardScreen = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const data = await NotificationManager.getLatestNotifications();
      if (data && Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      } else {
        setNotifications([]);
      }
    } catch (e) {
      console.error('Error fetching notifications:', e);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <SafeAppText style={styles.title}>Dashboard</SafeAppText>
        
        {/* Notification Summary Widget */}
        <SafeCard style={styles.widget}>
          <View style={styles.widgetHeader}>
            <SafeAppText style={styles.widgetTitle}>Recent Notifications</SafeAppText>
          </View>
          {loading ? (
            <ActivityIndicator size="small" color="#000" />
          ) : notifications && notifications.length > 0 ? (
            <View style={styles.notificationList}>
              {notifications.slice(0, 3).map((n, index) => (
                <View key={n.id || index} style={styles.notificationItem}>
                  <Text style={styles.notificationText} numberOfLines={1}>
                    {n.title || 'No Title'}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <SafeAppText style={styles.emptyText}>No recent activity</SafeAppText>
          )}
        </SafeCard>

        {/* Other existing dashboard widgets would go here */}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 20 },
  widget: {
    padding: 15,
    borderRadius: 12,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginBottom: 20,
  },
  widgetHeader: { marginBottom: 10 },
  widgetTitle: { fontSize: 16, fontWeight: 'bold', color: '#495057' },
  notificationList: { marginTop: 5 },
  notificationItem: {
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: '#dee2e6',
    marginBottom: 5,
  },
  notificationText: { fontSize: 13, color: '#495057' },
  emptyText: { color: '#adb5bd', textAlign: 'center', marginTop: 10 },
  fallbackText: { fontSize: 16 },
  fallbackCard: { padding: 10, backgroundColor: '#eee', marginBottom: 10 }
});

export default DashboardScreen;
