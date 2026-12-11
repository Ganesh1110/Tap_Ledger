import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';

// Using default imports to resolve the "undefined" component error
import AppText from '../ui/AppText';
import Card from '../ui/Card';
import { NotificationManager } from '../utils/NotificationManager';

// Fallback components in case the imports are still problematic
const SafeAppText = AppText || (() => (props => <Text {...props} style={[styles.fallbackText, props.style]}>{props.children}</Text>));
const SafeCard = Card || (() => (props => <View {...props} style={[styles.fallbackCard, props.style]}><View>{props.children}</View></View>));

const NotificationScreen = () => {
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
        <SafeAppText style={styles.title}>Notifications</SafeAppText>
        
        {loading ? (
          <ActivityIndicator size="large" color="#000" />
        ) : notifications.length > 0 ? (
          <View style={styles.notificationList}>
            {notifications.map((n, index) => (
              <SafeCard key={n.id || index} style={styles.notificationCard}>
                <SafeAppText style={styles.notificationText}>{n.title || 'No Title'}</SafeAppText>
                {n.timestamp && <Text style={styles.notificationTime}>{n.timestamp}</Text>}
              </SafeCard>
            ))}
          </View>
        ) : (
          <SafeAppText style={styles.emptyText}>No recent notifications</SafeAppText>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 20 },
  notificationList: { marginTop: 10 },
  notificationCard: {
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginBottom: 12,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  notificationText: { fontSize: 16, fontWeight: '600', color: '#333' },
  notificationTime: { fontSize: 12, color: '#888', marginTop: 5 },
  emptyText: { color: '#adb5bd', textAlign: 'center', marginTop: 40 },
  fallbackText: { fontSize: 16 },
  fallbackCard: { padding: 10, backgroundColor: '#eee', marginBottom: 10 }
});

export default NotificationScreen;
