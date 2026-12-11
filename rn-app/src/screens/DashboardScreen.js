import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';

// Using default imports to resolve the "undefined" component error
import AppText from '../ui/AppText';
import Card from '../ui/Card';

// Fallback components in case the imports are still problematic
const SafeAppText = AppText || (() => (props => <Text {...props} style={[styles.fallbackText, props.style]}>{props.children}</Text>));
const SafeCard = Card || (() => (props => <View {...props} style={[styles.fallbackCard, props.style]}><View>{props.children}</View></View>));

const DashboardScreen = () => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate initial loading of dashboard data
    const timer = setTimeout(() => setLoading(false), 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <SafeAppText style={styles.title}>Dashboard</SafeAppText>
        
        {loading ? (
          <ActivityIndicator size="large" color="#000" />
        ) : (
          <View style={styles.placeholderContainer}>
            <SafeAppText style={styles.placeholderText}>
              Welcome back! Your summary will appear here.
            </SafeAppText>
          </View>
        )}

        {/* Dashboard widgets (Balance, Recent Transactions, etc.) will be integrated here */}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 20 },
  placeholderContainer: {
    padding: 30,
    borderRadius: 15,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { color: '#888', textAlign: 'center' },
  fallbackText: { fontSize: 16 },
  fallbackCard: { padding: 10, backgroundColor: '#eee', marginBottom: 10 }
});

export default DashboardScreen;
